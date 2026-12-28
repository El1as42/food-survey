import type { ApiError, Evening, GuestState, OrgaState, Person, Status } from '../shared/api.ts';
import { newCode } from '../shared/codes.ts';
import { LIMITS, tooManyNames, tooManyPeople } from '../shared/limits.ts';
import { checkItem, checkOrder, tidy, totalOf, type Item } from '../shared/order.ts';
import {
  countWrong, currentGuests, findByCode, guestCookie, inFront, isOrga, isOrgaSecret, mustWait, orgaCookie, type GuestRow,
} from './auth.ts';

const MAX_BODY = 20_000;

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const fail = (status: number, error: string, reason?: ApiError['reason']): Response => json({ error, reason } satisfies ApiError, status);

const WRONG_CODE = 'Den Code kenne ich nicht. Schau nochmal genau hin oder schreib mir kurz.';
const WAIT = 'Das waren zu viele falsche Codes. Warte kurz und versuch es dann nochmal.';
const CLOSED = 'Die Bestellung ist schon raus. Hier geht leider nichts mehr.';
const LATE = 'Die Zeit ist um. Hier geht leider nichts mehr.';
const NAME_MAX = 40;

type Body = Record<string, unknown>;

async function readBody(req: Request): Promise<Body | null> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const text = await req.text();
  if (text.length > MAX_BODY) return null;
  try {
    const data: unknown = JSON.parse(text);
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Body) : null;
  } catch {
    return null;
  }
}

interface SettingsRow { title: string; open: number; closes_at: number | null; expected: number }
interface OrderRow { eating: number; items: string; rev: number }

const settings = async (env: Env): Promise<SettingsRow> =>
  (await env.DB.prepare('SELECT title, open, closes_at, expected FROM settings WHERE id = 1').first<SettingsRow>())!;

function evening(s: SettingsRow): Evening {
  const passed = s.closes_at !== null && s.closes_at <= Date.now();
  return { title: s.title, open: s.open === 1 && !passed, late: s.open === 1 && passed, closesAt: s.closes_at };
}
const closed = (e: Evening): Response => fail(409, e.late ? LATE : CLOSED, 'closed');

/** Saved items, checked again. Null when the menu has changed and something no longer fits. */
function readItems(raw: string): Item[] | null {
  const items: Item[] = [];
  for (const one of JSON.parse(raw) as unknown[]) {
    const item = checkItem(one);
    if (!item.ok) return null;
    items.push(item.value);
  }
  return items;
}

async function guestState(env: Env, p: GuestRow, guests: GuestRow[]): Promise<GuestState> {
  const [s, o] = await Promise.all([
    settings(env),
    env.DB.prepare('SELECT eating, items, rev FROM orders WHERE person_id = ?').bind(p.id).first<OrderRow>(),
  ]);
  const items = o ? readItems(o.items) : null;
  return {
    ...evening(s), id: p.id, name: p.name, code: p.code,
    order: o && items ? { eating: o.eating === 1, items } : null,
    rev: o?.rev ?? 0,
    mine: guests.map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.id - b.id),
  };
}

/** Logs the browser in as `p` and keeps the others it already knows. */
async function welcome(req: Request, env: Env, p: GuestRow, guests: GuestRow[]): Promise<Response> {
  const all = inFront(p, guests);
  return json(await guestState(env, p, all), 200, { 'Set-Cookie': await guestCookie(req, env, all) });
}

/** Somebody types their name on the first page. */
async function join(req: Request, env: Env, body: Body): Promise<Response> {
  const name = typeof body.name === 'string' ? tidy(body.name) : '';
  if (!name) return fail(422, 'Schreib erst deinen Namen rein.', 'invalid');
  if (name.length > NAME_MAX) return fail(422, 'Der Name ist zu lang.', 'invalid');
  const guests = await currentGuests(req, env);
  const again = guests.find((g) => nameKey(g.name) === nameKey(name));
  if (again) return welcome(req, env, again, guests);
  if (guests.length >= LIMITS.names) return fail(422, tooManyNames(), 'invalid');
  const now = evening(await settings(env));
  if (!now.open) return closed(now);

  // A name the organiser has put on the list and nobody has used yet.
  const waiting = await env.DB.prepare('UPDATE people SET claimed = 1 WHERE name_key = ? AND claimed = 0 RETURNING id, name, code').bind(nameKey(name)).first<GuestRow>();
  if (waiting) return welcome(req, env, waiting, guests);
  try {
    const p = await withNewCode(() => env.DB.prepare(`
      INSERT INTO people (name, name_key, code, claimed) SELECT ?1, ?2, ?3, 1 WHERE (SELECT count(*) FROM people) < ?4 RETURNING id, name, code`)
      .bind(name, nameKey(name), newCode(), LIMITS.people).first<GuestRow>());
    return p ? welcome(req, env, p, guests) : fail(422, 'Die Liste ist voll. Schreib mir kurz, dann finden wir was.', 'invalid');
  } catch (e) {
    if (!isUnique(e, 'people.name_key')) throw e;
    return fail(422, `${name} gibt es schon. Bist du das? Dann gib deinen Code ein. Bist du jemand anders? Dann schreib deinen Nachnamen dazu, damit legst du eine neue Bestellung an.`, 'taken');
  }
}

async function saveOrder(req: Request, env: Env, guests: GuestRow[], body: Body): Promise<Response> {
  // The page says whose order it shows. That way two tabs with two names can't
  // mix up their orders.
  const p = guests.find((g) => g.id === body.id);
  if (!p) return fail(409, `Hier ist inzwischen ${guests[0]!.name} angemeldet. Schau nochmal drüber.`, 'other');
  let items: Item[] = [];
  const eating = body.eating !== false;
  if (eating) {
    const order = checkOrder(body.items);
    if (!order.ok) return fail(422, order.message, 'invalid');
    items = order.value;
  }
  // One statement: it replaces the whole order or does nothing, and it can't
  // slip in after ordering was closed or the person got a new code.
  const done = await env.DB.prepare(`
    INSERT INTO orders (person_id, eating, items)
    SELECT p.id, ?2, ?3 FROM people p, settings s WHERE p.id = ?1 AND p.code = ?4 AND s.open = 1 AND (s.closes_at IS NULL OR s.closes_at > ?5)
    ON CONFLICT (person_id) DO UPDATE SET eating = excluded.eating, items = excluded.items, rev = rev + 1`)
    .bind(p.id, eating ? 1 : 0, JSON.stringify(items), p.code, Date.now()).run();
  if (done.meta.changes !== 1) {
    const now = evening(await settings(env));
    return now.open ? fail(401, WRONG_CODE, 'login') : closed(now);
  }
  return welcome(req, env, p, guests);
}

async function orgaState(env: Env): Promise<OrgaState> {
  const [s, rows] = await Promise.all([
    settings(env),
    env.DB.prepare('SELECT p.id, p.name, p.code, o.eating, o.items FROM people p LEFT JOIN orders o ON o.person_id = p.id')
      .all<GuestRow & { eating: number | null; items: string | null }>(),
  ]);
  const people = rows.results.map((r): Person => {
    const items = r.items === null ? [] : readItems(r.items);
    const status: Status = r.eating === null ? 'missing' : !items ? 'broken' : r.eating ? 'order' : 'none';
    return { id: r.id, name: r.name, code: r.code, status, total: totalOf(items ?? []), items: items ?? [] };
  });
  people.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { ...evening(s), expected: s.expected, people };
}

const nameKey = (name: string): string => name.toLocaleLowerCase('de');
const taken = (name: string): string => `${name} steht schon auf der Liste. Nimm einen anderen Namen, damit ihr euch nicht verwechselt.`;
const isUnique = (e: unknown, what: string): boolean => e instanceof Error && e.message.includes('UNIQUE') && e.message.includes(what);

/** Runs `write` with a fresh code and tries again in the rare case that somebody already has it. */
async function withNewCode<T>(write: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await write();
    } catch (e) {
      if (i >= 5 || !isUnique(e, 'people.code')) throw e;
    }
  }
}

async function addPeople(env: Env, body: Body): Promise<Response> {
  if (!Array.isArray(body.names) || body.names.length > 100 || !body.names.every((n) => typeof n === 'string')) return fail(400, 'Das hat nicht geklappt.');
  const names = (body.names as string[]).map(tidy).filter(Boolean);
  if (!names.length) return fail(422, 'Schreib erst einen Namen rein.', 'invalid');
  const long = names.find((n) => n.length > NAME_MAX);
  if (long) return fail(422, `${long.slice(0, 20)} ist zu lang.`, 'invalid');
  const seen = new Set((await env.DB.prepare('SELECT name_key FROM people').all<{ name_key: string }>()).results.map((r) => r.name_key));
  for (const n of names) {
    if (seen.has(nameKey(n))) return fail(422, taken(n), 'invalid');
    seen.add(nameKey(n));
  }
  if (seen.size > LIMITS.people) return fail(422, tooManyPeople(), 'invalid');
  await withNewCode(() => env.DB.batch(names.map((n) =>
    env.DB.prepare('INSERT INTO people (name, name_key, code) VALUES (?, ?, ?)').bind(n, nameKey(n), newCode()))));
  return json(await orgaState(env));
}

async function renamePerson(env: Env, id: number, body: Body): Promise<Response> {
  const name = typeof body.name === 'string' ? tidy(body.name) : '';
  if (!name || name.length > NAME_MAX) return fail(422, name ? 'Der Name ist zu lang.' : 'Schreib erst einen Namen rein.', 'invalid');
  try {
    await env.DB.prepare('UPDATE people SET name = ?, name_key = ? WHERE id = ?').bind(name, nameKey(name), id).run();
  } catch (e) {
    if (isUnique(e, 'people.name_key')) return fail(422, taken(name), 'invalid');
    throw e;
  }
  return json(await orgaState(env));
}

async function orga(req: Request, env: Env, path: string, body: Body): Promise<Response> {
  const person = /^people\/(\d+)(\/code)?$/.exec(path);
  const id = Number(person?.[1]);
  switch (`${req.method} ${person ? `people/:id${person[2] ?? ''}` : path}`) {
    case 'GET state':
      break;
    case 'POST people':
      return addPeople(env, body);
    case 'PATCH people/:id':
      return renamePerson(env, id, body);
    case 'DELETE people/:id':
      await env.DB.prepare('DELETE FROM people WHERE id = ?').bind(id).run();
      break;
    case 'POST people/:id/code':
      await withNewCode(() => env.DB.prepare('UPDATE people SET code = ? WHERE id = ?').bind(newCode(), id).run());
      break;
    case 'PUT settings': {
      const title = typeof body.title === 'string' ? tidy(body.title) : '';
      const closesAt = body.closesAt ?? null, expected = body.expected ?? 0;
      if (!title) return fail(422, 'Ohne Titel geht es nicht.', 'invalid');
      if (title.length > 60) return fail(422, 'Der Titel ist zu lang.', 'invalid');
      if (closesAt !== null && !Number.isSafeInteger(closesAt)) return fail(422, 'Den Zeitpunkt gibt es nicht.', 'invalid');
      if (!Number.isSafeInteger(expected) || (expected as number) < 0) return fail(422, 'Schreib eine Zahl rein, wie viele kommen.', 'invalid');
      if ((expected as number) > LIMITS.people) return fail(422, tooManyPeople(), 'invalid');
      // An old deadline may stay when only the title changes.
      if (closesAt !== null && (closesAt as number) <= Date.now() && closesAt !== (await settings(env)).closes_at) return fail(422, 'Der Zeitpunkt ist schon vorbei.', 'invalid');
      await env.DB.prepare('UPDATE settings SET title = ?, closes_at = ?, expected = ? WHERE id = 1').bind(title, closesAt, expected).run();
      break;
    }
    case 'PUT open':
      if (typeof body.open !== 'boolean') return fail(400, 'Das hat nicht geklappt.');
      // Opening again after the deadline takes the deadline away, otherwise nothing would happen.
      await env.DB.prepare('UPDATE settings SET open = ?1, closes_at = CASE WHEN ?1 = 1 AND closes_at <= ?2 THEN NULL ELSE closes_at END WHERE id = 1')
        .bind(body.open ? 1 : 0, Date.now()).run();
      break;
    default:
      return fail(404, 'Das gibt es hier nicht.');
  }
  return json(await orgaState(env));
}

async function api(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\//, '');
  let body: Body = {};
  if (req.method !== 'GET') {
    // Other websites can't trigger anything here, even with the cookie in place.
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) return fail(403, 'Das geht nur von der Seite selbst aus.');
    const read = await readBody(req);
    if (!read) return fail(400, 'Das hat nicht geklappt.');
    body = read;
  }

  if (path === 'login' || path === 'orga/login') {
    if (req.method !== 'POST' || typeof body.code !== 'string') return fail(400, 'Das hat nicht geklappt.');
    if (await mustWait(req, env)) return fail(429, WAIT, 'wait');
    if (path === 'login') {
      const p = await findByCode(env, body.code);
      if (p) {
        await env.DB.prepare('UPDATE people SET claimed = 1 WHERE id = ? AND claimed = 0').bind(p.id).run();
        return welcome(req, env, p, await currentGuests(req, env));
      }
    } else if (await isOrgaSecret(env, body.code)) {
      return json(await orgaState(env), 200, { 'Set-Cookie': await orgaCookie(req, env) });
    }
    await countWrong(req, env);
    return fail(401, path === 'login' ? WRONG_CODE : 'Das ist nicht der richtige Schlüssel.', 'login');
  }

  if (path.startsWith('orga/')) {
    if (!(await isOrga(req, env))) return fail(401, 'Melde dich erst an.', 'login');
    return orga(req, env, path.slice(5), body);
  }

  if (path === 'join' && req.method === 'POST') return join(req, env, body);
  const guests = await currentGuests(req, env), guest = guests[0];
  if (!guest) return json({ error: 'Schreib erst deinen Namen rein.', reason: 'login', evening: evening(await settings(env)) } satisfies ApiError, 401);
  if (path === 'me' && req.method === 'GET') return json(await guestState(env, guest, guests));
  if (path === 'order' && req.method === 'PUT') return saveOrder(req, env, guests, body);
  if (path === 'switch' && req.method === 'POST') {
    const p = guests.find((g) => g.id === body.id);
    return p ? welcome(req, env, p, guests) : fail(404, 'Den Namen gibt es hier nicht mehr.');
  }
  return fail(404, 'Das gibt es hier nicht.');
}

/**
 * For a while after a release, a browser can get the page of one version while
 * the other one answers for its script, which has a different name there. The
 * script it does have fits the page just as well.
 */
async function currentAsset(url: URL, env: Env): Promise<Response | null> {
  const [, kind, type] = /^\/a\/(guest|orga|style)\.[0-9a-f]+\.(js|css)$/.exec(url.pathname) ?? [];
  if (!kind) return null;
  const page = await env.ASSETS.fetch(new URL(kind === 'orga' ? '/orga' : '/', url));
  const name = new RegExp(`/a/${kind}\\.[0-9a-f]+\\.${type}`).exec(await page.text())?.[0];
  if (!name || name === url.pathname) return null;
  const file = await env.ASSETS.fetch(new URL(name, url));
  if (!file.ok) return null;
  const headers = new Headers(file.headers);
  // Under the wrong name it must not be kept.
  headers.set('Cache-Control', 'no-store');
  return new Response(file.body, { headers });
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return (await currentAsset(url, env)) ?? new Response('Diese Seite gibt es nicht.', { status: 404 });
    try {
      if (!env.ORGA_SECRET || env.ORGA_SECRET.length < 20) throw new Error('ORGA_SECRET is missing or shorter than 20 characters');
      return await api(req, env);
    } catch (e) {
      console.error(e);
      return fail(500, 'Da ist was schiefgegangen. Versuch es gleich nochmal.');
    }
  },
} satisfies ExportedHandler<Env>;
