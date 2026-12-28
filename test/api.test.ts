import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiError, GuestState, OrgaState } from '../src/shared/api.ts';
import { mergeOrder, orderText } from '../src/shared/merge.ts';
import { waitAfter } from '../src/worker/auth.ts';

const HOST = 'https://essen.example';
let ip = 0;

/** A phone: keeps its cookies and has its own address. */
class Phone {
  cookies = new Map<string, string>();
  address = `198.51.100.${++ip % 250}`;
  /** Whose page is open. Sent along with every order. */
  id = 0;
  async ask<T = GuestState>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: T & ApiError; cookie: string | null }> {
    const res = await exports.default.fetch(`${HOST}/api/${path}`, {
      method,
      headers: {
        'CF-Connecting-IP': this.address, Origin: HOST, Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }), ...headers,
      },
      ...(method === 'GET' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(path === 'order' ? { id: this.id, ...(body as object) } : body ?? {}) }),
    });
    const cookie = res.headers.get('Set-Cookie');
    const data = await res.json<T & ApiError>();
    if (['login', 'join', 'switch'].includes(path) && res.ok) this.id = (data as unknown as GuestState).id;
    if (cookie) { const [pair] = cookie.split(';'); const at = pair!.indexOf('='); this.cookies.set(pair!.slice(0, at), pair!.slice(at + 1)); }
    return { status: res.status, data, cookie };
  }
}

const FRIES = { nr: 170, size: 'klein' };
const HUNDRED = { nr: 81, size: 'gross' };
let orga: Phone;

beforeEach(async () => {
  await env.DB.batch(['DELETE FROM people', 'DELETE FROM wrong_codes', "UPDATE settings SET open = 1, title = 'Test', closes_at = NULL, expected = 0"].map((q) => env.DB.prepare(q)));
  orga = new Phone();
  await orga.ask('POST', 'orga/login', { code: env.ORGA_SECRET });
});

const state = async (): Promise<OrgaState> => (await orga.ask<OrgaState>('GET', 'orga/state')).data;
/** What the organiser page makes of it. */
const merged = (s: OrgaState) => mergeOrder(s.people.flatMap((p) => p.items));
async function invite(name: string): Promise<{ phone: Phone; code: string; id: number }> {
  const { data } = await orga.ask<OrgaState>('POST', 'orga/people', { names: [name] });
  const { code, id } = data.people.find((p) => p.name === name)!;
  const phone = new Phone();
  await phone.ask('POST', 'login', { code });
  return { phone, code, id };
}

describe('logging in', () => {
  it('takes the code in any spelling and sets a safe cookie', async () => {
    const { code } = await invite('Anna');
    const phone = new Phone();
    const r = await phone.ask('POST', 'login', { code: ` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)} ` });
    expect(r.status).toBe(200);
    expect(r.data.name).toBe('Anna');
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax']) expect(r.cookie).toContain(flag);
    expect((await phone.ask('GET', 'me')).data.name).toBe('Anna');
  });
  it('works again and again with the same code, and the newest code wins', async () => {
    const a = await invite('Anna'), b = await invite('Ben');
    const phone = new Phone();
    for (const [code, name] of [[a.code, 'Anna'], [a.code, 'Anna'], [b.code, 'Ben']]) expect((await phone.ask('POST', 'login', { code })).data.name).toBe(name);
    expect((await phone.ask('GET', 'me')).data.name).toBe('Ben');
  });
  it('refuses a forged or foreign cookie', async () => {
    const a = await invite('Anna'), b = await invite('Ben');
    const [, until, mac] = a.phone.cookies.get('gast')!.split('.');
    const thief = new Phone();
    thief.cookies.set('gast', `${b.id}.${until}.${mac}`);
    expect((await thief.ask('GET', 'me')).status).toBe(401);
    thief.cookies.set('gast', `${a.id}.${Number(until) + 1}.${mac}`);
    expect((await thief.ask('GET', 'me')).status).toBe(401);
  });
  it('ends old sessions when somebody gets a new code', async () => {
    const { phone, code, id } = await invite('Anna');
    await orga.ask('POST', `orga/people/${id}/code`);
    const fresh = (await state()).people[0]!.code;
    expect(fresh).not.toBe(code);
    expect((await phone.ask('GET', 'me')).status).toBe(401);
    expect((await phone.ask('PUT', 'order', { items: [FRIES] })).status).toBe(401);
    expect((await phone.ask('POST', 'login', { code })).status).toBe(401);
    expect((await phone.ask('POST', 'login', { code: fresh })).status).toBe(200);
  });
  it('slows down after a few wrong codes, but only for that sender', async () => {
    const { code } = await invite('Anna');
    const guesser = new Phone();
    const tries = [];
    for (let i = 0; i < 7; i++) tries.push((await guesser.ask('POST', 'login', { code: 'WRONGX' })).status);
    expect(tries).toEqual([401, 401, 401, 401, 401, 429, 429]);
    expect((await guesser.ask('POST', 'login', { code })).data.reason).toBe('wait');
    expect((await new Phone().ask('POST', 'login', { code })).status).toBe(200);
    // After the pause the right code works again.
    await env.DB.prepare('UPDATE wrong_codes SET last_at = last_at - 6000').run();
    expect((await guesser.ask('POST', 'login', { code })).status).toBe(200);
    expect([4, 5, 6, 7, 20].map(waitAfter)).toEqual([0, 5, 10, 20, 300]);
  });
  it('lets a whole party in through one WiFi', async () => {
    const guests = [];
    for (let i = 0; i < 20; i++) guests.push(await invite(`Gast ${i}`));
    const all = await Promise.all(guests.map(({ code }) => { const p = new Phone(); p.address = '203.0.113.9'; return p.ask('POST', 'login', { code }); }));
    expect(all.every((r) => r.status === 200)).toBe(true);
  });
  it('protects the organiser page', async () => {
    const { phone } = await invite('Anna');
    for (const [m, p] of [['GET', 'state'], ['POST', 'people'], ['PUT', 'open'], ['PUT', 'settings'], ['DELETE', 'people/1'], ['PATCH', 'people/1'], ['POST', 'people/1/code']] as const) {
      expect((await phone.ask(m, `orga/${p}`, {})).status, p).toBe(401);
    }
    expect((await phone.ask('POST', 'orga/login', { code: 'nope' })).status).toBe(401);
    phone.cookies.set('orga', phone.cookies.get('gast')!);
    expect((await phone.ask('GET', 'orga/state')).status).toBe(401);
  });
});

describe('ordering', () => {
  it('saves, replaces and shows only the own order', async () => {
    const a = await invite('Anna'), b = await invite('Ben');
    expect((await a.phone.ask('GET', 'me')).data).toMatchObject({ order: null, rev: 0, open: true });
    const first = await a.phone.ask('PUT', 'order', { items: [FRIES, FRIES] });
    expect(first.data).toMatchObject({ rev: 1, order: { eating: true } });
    const second = await a.phone.ask('PUT', 'order', { items: [HUNDRED] });
    expect(second.data.rev).toBe(2);
    expect(second.data.order!.items.map((i) => i.nr)).toEqual([81]);
    expect((await b.phone.ask('GET', 'me')).data.order).toBeNull();
    expect(JSON.stringify((await b.phone.ask('GET', 'me')).data)).not.toContain('Anna');
    expect((await env.DB.prepare('SELECT count(*) AS n FROM orders').first<{ n: number }>())!.n).toBe(1);
  });
  it('enforces both limits and keeps the old order', async () => {
    const { phone } = await invite('Anna');
    expect((await phone.ask('PUT', 'order', { items: [HUNDRED, HUNDRED] })).status).toBe(200);
    const third = await phone.ask('PUT', 'order', { items: [FRIES, FRIES, FRIES] });
    expect([third.status, third.data.error]).toEqual([422, 'Mehr als zwei Sachen gehen leider nicht.']);
    const dear = await phone.ask('PUT', 'order', { items: [HUNDRED, { ...HUNDRED, choices: { extra_belag: ['Mais'] } }] });
    expect([dear.status, dear.data.error]).toEqual([422, 'Damit wärst du über 20 €. Nimm lieber was Kleineres.']);
    expect((await phone.ask('GET', 'me')).data.order!.items).toHaveLength(2);
    expect((await state()).people[0]!.total).toBe(2000);
  });
  it('refuses rubbish', async () => {
    const { phone } = await invite('Anna');
    for (const body of [{}, { items: [] }, { items: 'x' }, { items: [{ nr: 3 }] }, { items: [null] }]) expect((await phone.ask('PUT', 'order', body)).status).toBe(422);
    for (const body of ['', '[]', '{', 'x'.repeat(30_000)]) expect((await phone.ask('PUT', 'order', body)).status).toBe(400);
    expect((await phone.ask('PUT', 'order', { items: [FRIES] }, { Origin: 'https://evil.example' })).status).toBe(403);
    expect((await phone.ask('PUT', 'order', { items: [FRIES] }, { 'Content-Type': 'text/plain' })).status).toBe(400);
    expect((await phone.ask('GET', 'me')).data.order).toBeNull();
  });
  it('knows the difference between not eating and not answered', async () => {
    const { phone } = await invite('Anna');
    await invite('Ben');
    await phone.ask('PUT', 'order', { items: [FRIES] });
    await phone.ask('PUT', 'order', { eating: false });
    const s = await state();
    expect(s.people.map((p) => p.status)).toEqual(['none', 'missing']);
    expect(merged(s).count).toBe(0);
    await phone.ask('PUT', 'order', { items: [FRIES] });
    expect((await state()).people[0]!.status).toBe('order');
  });
  it('is refused after closing and possible again after reopening', async () => {
    const { phone } = await invite('Anna');
    await phone.ask('PUT', 'order', { items: [FRIES] });
    await orga.ask('PUT', 'orga/open', { open: false });
    for (const body of [{ items: [HUNDRED] }, { eating: false }]) {
      const r = await phone.ask('PUT', 'order', body);
      expect([r.status, r.data.reason]).toEqual([409, 'closed']);
    }
    expect((await phone.ask('GET', 'me')).data).toMatchObject({ open: false, order: { items: [{ nr: 170 }] } });
    await orga.ask('PUT', 'orga/open', { open: true });
    expect((await phone.ask('PUT', 'order', { items: [HUNDRED] })).status).toBe(200);
  });
  it('allows one order per person in the database itself', async () => {
    const { id } = await invite('Anna');
    const insert = () => env.DB.prepare("INSERT INTO orders (person_id, eating, items) VALUES (?, 1, '[]')").bind(id).run();
    await insert();
    await expect(insert()).rejects.toThrow(/UNIQUE/);
  });
  it('saves for the person the page shows, also when a second code was opened meanwhile', async () => {
    const a = await invite('Anna'), b = await invite('Ben'), c = await invite('Carla');
    await a.phone.ask('POST', 'login', { code: b.code });
    expect((await a.phone.ask('PUT', 'order', { id: a.id, items: [FRIES] })).data.name).toBe('Anna');
    expect((await state()).people.map((p) => p.status)).toEqual(['order', 'missing', 'missing']);
    const r = await a.phone.ask('PUT', 'order', { id: c.id, items: [FRIES] });
    expect([r.status, r.data.reason]).toEqual([409, 'other']);
    expect(merged(await state()).count).toBe(1);
  });
  it('ends up with one complete order when two arrive at once', async () => {
    const { phone } = await invite('Anna');
    await Promise.all(Array.from({ length: 10 }, (_, i) => phone.ask('PUT', 'order', { items: i % 2 ? [FRIES, FRIES] : [HUNDRED] })));
    const { order, rev } = (await phone.ask('GET', 'me')).data;
    expect(rev).toBe(10);
    expect(['[81]', '[170,170]']).toContain(JSON.stringify(order!.items.map((i) => i.nr)));
  });
});

describe('the organiser', () => {
  it('adds, renames and removes people', async () => {
    const added = await orga.ask<OrgaState>('POST', 'orga/people', { names: ['  Zoe ', 'Änne', '', 'Ben'] });
    expect(added.data.people.map((p) => p.name)).toEqual(['Änne', 'Ben', 'Zoe']);
    expect(new Set(added.data.people.map((p) => p.code)).size).toBe(3);
    expect((await orga.ask('POST', 'orga/people', { names: ['Carla', 'ben'] })).data.error).toContain('ben steht schon');
    expect((await state()).people).toHaveLength(3);
    const zoe = added.data.people[2]!;
    expect((await orga.ask('PATCH', `orga/people/${zoe.id}`, { name: 'BEN' })).status).toBe(422);
    expect((await orga.ask<OrgaState>('PATCH', `orga/people/${zoe.id}`, { name: 'Zoë' })).data.people[2]).toMatchObject({ name: 'Zoë', code: zoe.code });
  });
  it('removes the order together with the person', async () => {
    const { phone, id } = await invite('Anna');
    await phone.ask('PUT', 'order', { items: [FRIES] });
    const left = (await orga.ask<OrgaState>('DELETE', `orga/people/${id}`)).data;
    expect([left.people.length, merged(left).count]).toEqual([0, 0]);
    expect((await env.DB.prepare('SELECT count(*) AS n FROM orders').first<{ n: number }>())!.n).toBe(0);
    expect((await phone.ask('GET', 'me')).status).toBe(401);
  });
  it('sees both lists with matching sums', async () => {
    const a = await invite('Anna'), b = await invite('Ben');
    await a.phone.ask('PUT', 'order', { items: [{ nr: 3, choices: { fleisch: ['Kalb'], sosse: ['Knoblauch', 'Kräuter'] }, note: '<b>fett</b>' }, FRIES] });
    await b.phone.ask('PUT', 'order', { items: [FRIES] });
    const s = await state();
    expect(orderText(merged(s))).toBe('DÖNER\n1x Nr. 3 Döner, Kalb, Soße: Kräuter + Knoblauch, „<b>fett</b>“\n\nFAST FOOD\n2x Nr. 170 Pommes, klein\n\n3 Teile, zusammen 15,00 €');
    expect(orderText(merged(s))).not.toMatch(/Anna|Ben/);
    expect(s.people.map((p) => [p.name, p.total, p.items.length])).toEqual([['Anna', 1100, 2], ['Ben', 400, 1]]);
    expect(s.people.reduce((n, p) => n + p.total, 0)).toBe(merged(s).total);
  });
  it('sets title, deadline and how many are coming', async () => {
    const { phone } = await invite('Anna');
    const closesAt = Date.now() + 3600_000;
    const s = await orga.ask<OrgaState>('PUT', 'orga/settings', { title: ' Spieleabend ', closesAt, expected: 20 });
    expect(s.data).toMatchObject({ title: 'Spieleabend', closesAt, expected: 20, open: true, late: false });
    expect((await phone.ask('GET', 'me')).data).toMatchObject({ title: 'Spieleabend', closesAt, open: true });
    for (const wrong of [{ title: ' ' }, { title: 'x', closesAt: Date.now() - 1000 }, { title: 'x', closesAt: 'morgen' }, { title: 'x', expected: 31 }, { title: 'x', expected: -1 }]) {
      expect((await orga.ask('PUT', 'orga/settings', wrong)).status).toBe(422);
    }
  });
  it('is told when a saved order no longer fits the menu', async () => {
    const { id, phone } = await invite('Anna');
    await env.DB.prepare('INSERT INTO orders (person_id, eating, items) VALUES (?, 1, ?)').bind(id, JSON.stringify([{ nr: 999 }])).run();
    const s = await state();
    expect([s.people[0]!.status, merged(s).count]).toEqual(['broken', 0]);
    expect((await phone.ask('GET', 'me')).data.order).toBeNull();
  });
});

describe('joining with a name', () => {
  const join = async (name: string, phone = new Phone()) => ({ phone, r: await phone.ask('POST', 'join', { name }) });
  const count = async (): Promise<number> => (await state()).people.length;

  it('puts somebody on the list and remembers them', async () => {
    const { phone, r } = await join('  Anna ');
    expect(r.data).toMatchObject({ name: 'Anna', order: null, mine: [{ name: 'Anna' }] });
    expect((await phone.ask('PUT', 'order', { items: [FRIES] })).status).toBe(200);
    expect((await phone.ask('GET', 'me')).data).toMatchObject({ name: 'Anna', order: { items: [{ nr: 170 }] } });
    // The organiser can still send a link of their own for another phone.
    const { code } = (await state()).people[0]!;
    expect((await new Phone().ask('POST', 'login', { code })).data.order!.items).toHaveLength(1);
  });
  it('shows title and deadline before anybody has typed a name', async () => {
    const r = await new Phone().ask('GET', 'me');
    expect([r.status, r.data.evening]).toEqual([401, { title: 'Test', open: true, late: false, closesAt: null }]);
  });
  it('never lets a second Anna into the order of the first', async () => {
    const first = await join('Anna');
    await first.phone.ask('PUT', 'order', { items: [FRIES] });
    const second = await join('ANNA');
    expect([second.r.status, second.r.data.error]).toEqual([422, expect.stringContaining('ANNA gibt es schon. Bist du das? Dann gib deinen Code ein.')]);
    expect(second.r.data.reason).toBe('taken');
    // With the last name it is a new entry, not a way into the first one.
    const other = await join('Anna Muster');
    expect(other.r.data).toMatchObject({ name: 'Anna Muster', order: null });
    expect(other.r.data.id).not.toBe(first.r.data.id);
    // Also not while the first one is still choosing.
    await join('Ben');
    expect((await join('ben')).r.status).toBe(422);
    expect(await count()).toBe(3);
  });
  it('tells everybody their own code, which leads back from another browser', async () => {
    const { phone, r } = await join('Anna');
    await phone.ask('PUT', 'order', { items: [FRIES] });
    const again = await new Phone().ask('POST', 'login', { code: r.data.code });
    expect(again.data).toMatchObject({ id: r.data.id, code: r.data.code, order: { items: [{ nr: 170 }] } });
    // The code of a second name only shows up while that name is active.
    const oma = (await phone.ask('POST', 'join', { name: 'Oma' })).data;
    expect(oma.code).not.toBe(r.data.code);
    expect(JSON.stringify(oma)).not.toContain(r.data.code);
    expect(JSON.stringify((await new Phone().ask('GET', 'me')).data)).not.toContain(r.data.code);
  });
  it('hands over a name the organiser has written down, but only once', async () => {
    await orga.ask('POST', 'orga/people', { names: ['Carla'] });
    const { r } = await join('carla');
    expect(r.data.name).toBe('Carla');
    expect(await count()).toBe(1);
    expect((await join('Carla')).r.status).toBe(422);
  });
  it('does not hand over a name that is used with its own link', async () => {
    await invite('Anna');
    expect((await join('Anna')).r.status).toBe(422);
  });
  it('allows three names in one browser and keeps their orders apart', async () => {
    const { phone, r } = await join('Anna');
    const anna = r.data.id;
    await phone.ask('PUT', 'order', { items: [FRIES] });
    expect((await phone.ask('POST', 'join', { name: 'Oma' })).data).toMatchObject({ name: 'Oma', order: null });
    await phone.ask('PUT', 'order', { items: [HUNDRED] });
    expect((await phone.ask('POST', 'join', { name: 'Opa' })).data.mine.map((p) => p.name)).toEqual(['Anna', 'Oma', 'Opa']);
    const fourth = await phone.ask('POST', 'join', { name: 'Hund' });
    expect([fourth.status, fourth.data.error]).toEqual([422, 'Mehr als drei Namen gehen von einem Handy aus nicht.']);
    // A name this browser already has just leads back to it.
    expect((await phone.ask('POST', 'join', { name: 'oma' })).data).toMatchObject({ name: 'Oma', order: { items: [{ nr: 81 }] } });
    expect((await phone.ask('POST', 'switch', { id: anna })).data).toMatchObject({ name: 'Anna', order: { items: [{ nr: 170 }] } });
    expect((await phone.ask('GET', 'me')).data.name).toBe('Anna');
    expect(await count()).toBe(3);
  });
  it('makes room again when the organiser removes a name', async () => {
    const { phone } = await join('Anna');
    await phone.ask('POST', 'join', { name: 'Oma' });
    await phone.ask('POST', 'join', { name: 'Opa' });
    const opa = (await state()).people.find((p) => p.name === 'Opa')!;
    await orga.ask('DELETE', `orga/people/${opa.id}`);
    expect((await phone.ask('GET', 'me')).data.mine).toHaveLength(2);
    expect((await phone.ask('POST', 'join', { name: 'Tante' })).status).toBe(200);
  });
  it('only switches to names of the same browser', async () => {
    const { phone } = await join('Anna'), other = await join('Ben');
    expect((await phone.ask('POST', 'switch', { id: other.r.data.id })).status).toBe(404);
    expect(JSON.stringify((await phone.ask('GET', 'me')).data)).not.toContain('Ben');
  });
  it('stops at thirty names, also when many come at once', async () => {
    await orga.ask('POST', 'orga/people', { names: Array.from({ length: 25 }, (_, i) => `Gast ${i}`) });
    const all = await Promise.all(Array.from({ length: 9 }, (_, i) => join(`Neu ${i}`)));
    expect(all.filter((x) => x.r.status === 200)).toHaveLength(5);
    expect(all.find((x) => x.r.status !== 200)!.r.data.error).toContain('Die Liste ist voll');
    expect(await count()).toBe(30);
    expect((await orga.ask('POST', 'orga/people', { names: ['Noch einer'] })).data.error).toBe('Mehr als 30 Namen passen nicht auf die Liste.');
    // A name that is already on the list still works.
    expect((await join('Gast 3')).r.status).toBe(200);
  });
  it('refuses empty and endless names', async () => {
    for (const name of ['', '   ', 'x'.repeat(41)]) expect((await join(name)).r.status).toBe(422);
    expect(await count()).toBe(0);
  });
});

describe('the deadline', () => {
  const passed = () => env.DB.prepare('UPDATE settings SET closes_at = ?').bind(Date.now() - 1000).run();

  it('closes everything by itself', async () => {
    const { phone } = await invite('Anna');
    await phone.ask('PUT', 'order', { items: [FRIES] });
    await passed();
    for (const body of [{ items: [HUNDRED] }, { eating: false }]) {
      const r = await phone.ask('PUT', 'order', body);
      expect([r.status, r.data.reason, r.data.error]).toEqual([409, 'closed', 'Die Zeit ist um. Hier geht leider nichts mehr.']);
    }
    expect((await phone.ask('GET', 'me')).data).toMatchObject({ open: false, late: true, order: { items: [{ nr: 170 }] } });
    expect((await new Phone().ask('POST', 'join', { name: 'Spät' })).data.reason).toBe('closed');
    expect(await state()).toMatchObject({ open: false, late: true });
  });
  it('can be moved, and goes away when the organiser opens again', async () => {
    const { phone } = await invite('Anna');
    await passed();
    const old = (await state()).closesAt;
    // Changing only the title is fine although the deadline is over.
    expect((await orga.ask<OrgaState>('PUT', 'orga/settings', { title: 'Neu', closesAt: old })).data).toMatchObject({ title: 'Neu', late: true });
    expect((await orga.ask<OrgaState>('PUT', 'orga/settings', { title: 'Neu', closesAt: Date.now() + 60_000 })).data.open).toBe(true);
    expect((await phone.ask('PUT', 'order', { items: [FRIES] })).status).toBe(200);
    await passed();
    expect((await orga.ask<OrgaState>('PUT', 'orga/open', { open: true })).data).toMatchObject({ open: true, late: false, closesAt: null });
  });
  it('stays when the organiser closes early and opens again', async () => {
    const closesAt = Date.now() + 60_000;
    await orga.ask('PUT', 'orga/settings', { title: 'Test', closesAt });
    expect((await orga.ask<OrgaState>('PUT', 'orga/open', { open: false })).data).toMatchObject({ open: false, late: false, closesAt });
    expect((await orga.ask<OrgaState>('PUT', 'orga/open', { open: true })).data).toMatchObject({ open: true, closesAt });
  });
});
