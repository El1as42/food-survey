import type { ApiError, GuestState, OrgaState, Person, Status } from '../shared/api.ts';
import { newCode } from '../shared/codes.ts';
import { describe, mergeOrder, orderText, titleOf } from '../shared/merge.ts';
import { checkItem, checkOrder, tidy, totalOf, type Item } from '../shared/order.ts';
import {
  countWrong, currentGuest, findByCode, guestCookie, isOrga, isOrgaSecret, mustWait, orgaCookie, type GuestRow,
} from './auth.ts';

const MAX_BODY = 20_000;

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const fail = (status: number, error: string, reason?: ApiError['reason']): Response => json({ error, reason } satisfies ApiError, status);

const WRONG_CODE = 'Den Code kenne ich nicht. Schau nochmal in WhatsApp nach.';
const WAIT = 'Das waren zu viele falsche Codes. Warte kurz und versuch es dann nochmal.';
const CLOSED = 'Die Bestellung ist schon raus. Ändern geht leider nicht mehr.';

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

interface SettingsRow { title: string; deadline: string; open: number }
interface OrderRow { eating: number; items: string; rev: number }

const settings = async (env: Env): Promise<SettingsRow> =>
  (await env.DB.prepare('SELECT title, deadline, open FROM settings WHERE id = 1').first<SettingsRow>())!;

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

async function guestState(env: Env, p: GuestRow): Promise<GuestState> {
  const [s, o] = await Promise.all([
    settings(env),
    env.DB.prepare('SELECT eating, items, rev FROM orders WHERE person_id = ?').bind(p.id).first<OrderRow>(),
  ]);
  const items = o ? readItems(o.items) : null;
  return {
    id: p.id, name: p.name, title: s.title, deadline: s.deadline, open: s.open === 1,
    order: o && items ? { eating: o.eating === 1, items } : null,
    rev: o?.rev ?? 0,
  };
}

async function saveOrder(env: Env, p: GuestRow, body: Body): Promise<Response> {
  // The page says whose order it shows. If another code was opened in a second
  // tab, the cookie belongs to somebody else by now and nothing may be saved.
  if (body.id !== p.id) return fail(409, `Hier ist inzwischen ${p.name} angemeldet. Schau nochmal drüber.`, 'other');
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
    SELECT p.id, ?2, ?3 FROM people p, settings s WHERE p.id = ?1 AND p.code = ?4 AND s.open = 1
    ON CONFLICT (person_id) DO UPDATE SET eating = excluded.eating, items = excluded.items, rev = rev + 1`)
    .bind(p.id, eating ? 1 : 0, JSON.stringify(items), p.code).run();
  if (done.meta.changes !== 1) {
    return (await settings(env)).open ? fail(401, WRONG_CODE, 'login') : fail(409, CLOSED, 'closed');
  }
  return json(await guestState(env, p));
}

async function orgaState(env: Env): Promise<OrgaState> {
  const [s, rows] = await Promise.all([
    settings(env),
    env.DB.prepare('SELECT p.id, p.name, p.code, o.eating, o.items FROM people p LEFT JOIN orders o ON o.person_id = p.id')
      .all<GuestRow & { eating: number | null; items: string | null }>(),
  ]);
  const all: Item[] = [];
  const people = rows.results.map((r): Person => {
    const items = r.items === null ? [] : readItems(r.items);
    const status: Status = r.eating === null ? 'missing' : !items ? 'broken' : r.eating ? 'order' : 'none';
    all.push(...(items ?? []));
    return {
      id: r.id, name: r.name, code: r.code, status, total: totalOf(items ?? []),
      dishes: (items ?? []).map((i) => [titleOf(i.nr, i.size), describe(i)].filter(Boolean).join(', ')),
    };
  });
  people.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const merged = mergeOrder(all);
  return { title: s.title, deadline: s.deadline, open: s.open === 1, people, merged, text: orderText(merged) };
}

const NAME_MAX = 40;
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
      const title = typeof body.title === 'string' ? tidy(body.title) : '', deadline = typeof body.deadline === 'string' ? tidy(body.deadline) : '';
      if (!title) return fail(422, 'Ohne Titel geht es nicht.', 'invalid');
      if (title.length > 60 || deadline.length > 120) return fail(422, 'Das ist zu lang.', 'invalid');
      await env.DB.prepare('UPDATE settings SET title = ?, deadline = ? WHERE id = 1').bind(title, deadline).run();
      break;
    }
    case 'PUT open':
      if (typeof body.open !== 'boolean') return fail(400, 'Das hat nicht geklappt.');
      await env.DB.prepare('UPDATE settings SET open = ? WHERE id = 1').bind(body.open ? 1 : 0).run();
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
      if (p) return json(await guestState(env, p), 200, { 'Set-Cookie': await guestCookie(req, env, p) });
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

  const guest = await currentGuest(req, env);
  if (!guest) return fail(401, 'Gib erst deinen Code ein.', 'login');
  if (path === 'me' && req.method === 'GET') return json(await guestState(env, guest));
  if (path === 'order' && req.method === 'PUT') return saveOrder(env, guest, body);
  return fail(404, 'Das gibt es hier nicht.');
}

export default {
  async fetch(req, env): Promise<Response> {
    if (!new URL(req.url).pathname.startsWith('/api/')) return new Response('Diese Seite gibt es nicht.', { status: 404 });
    try {
      if (!env.ORGA_SECRET || env.ORGA_SECRET.length < 20) throw new Error('ORGA_SECRET is missing or shorter than 20 characters');
      return await api(req, env);
    } catch (e) {
      console.error(e);
      return fail(500, 'Da ist was schiefgegangen. Versuch es gleich nochmal.');
    }
  },
} satisfies ExportedHandler<Env>;
