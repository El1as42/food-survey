import { cleanCode } from '../shared/codes.ts';

const enc = new TextEncoder();
const DAYS = 60;

const b64 = (buf: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sign(env: Env, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.ORGA_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

/** Compares without giving away how many characters were right. */
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x!, y!);
}

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

function cookie(req: Request, name: string, value: string): string {
  const secure = new URL(req.url).protocol === 'https:' ? ' Secure;' : '';
  return `${name}=${value}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${DAYS * 86400}`;
}

export interface GuestRow { id: number; name: string; code: string }

// The code is part of the signature. A new code therefore ends all old sessions
// of that person, and changing ORGA_SECRET ends all sessions.
const guestText = (p: { id: number; code: string }, until: number): string => `guest|${p.id}|${p.code}|${until}`;

// One browser can order for a few people. The cookie holds one signed entry for
// each of them, the one in use comes first.
const MOST = 6;

export async function guestCookie(req: Request, env: Env, guests: GuestRow[]): Promise<string> {
  const until = Date.now() + DAYS * 86400_000;
  const parts = await Promise.all(guests.slice(0, MOST).map(async (p) => `${p.id}.${until}.${await sign(env, guestText(p, until))}`));
  return cookie(req, 'gast', parts.join('~'));
}

/** Everybody this browser is logged in as. */
export async function currentGuests(req: Request, env: Env): Promise<GuestRow[]> {
  const parts = (readCookie(req, 'gast') ?? '').split('~').slice(0, MOST).map((x) => x.split('.'))
    .filter(([id, until, mac]) => id && until && mac && /^\d+$/.test(id) && Number(until) > Date.now());
  if (!parts.length) return [];
  const rows = await env.DB.prepare(`SELECT id, name, code FROM people WHERE id IN (${parts.map(() => '?').join()})`)
    .bind(...parts.map(([id]) => Number(id))).all<GuestRow>();
  const found = await Promise.all(parts.map(async ([id, until, mac]) => {
    const p = rows.results.find((r) => r.id === Number(id));
    return p && (await same(mac!, await sign(env, guestText(p, Number(until))))) ? p : null;
  }));
  return found.filter((p) => p !== null);
}

export const inFront = (p: GuestRow, guests: GuestRow[]): GuestRow[] => [p, ...guests.filter((g) => g.id !== p.id)];

export async function orgaCookie(req: Request, env: Env): Promise<string> {
  const until = Date.now() + DAYS * 86400_000;
  return cookie(req, 'orga', `${until}.${await sign(env, `orga|${until}`)}`);
}

export async function isOrga(req: Request, env: Env): Promise<boolean> {
  const [until, mac] = (readCookie(req, 'orga') ?? '').split('.');
  return !!until && !!mac && Number(until) > Date.now() && (await same(mac, await sign(env, `orga|${Number(until)}`)));
}

export const isOrgaSecret = (env: Env, typed: string): Promise<boolean> => same(typed.trim(), env.ORGA_SECRET);

export const findByCode = (env: Env, typed: string): Promise<GuestRow | null> =>
  env.DB.prepare('SELECT id, name, code FROM people WHERE code = ?').bind(cleanCode(typed)).first<GuestRow>();

// Slowing down wrong codes. Only wrong ones count, so a whole party on one
// WiFi can log in at the same time. Cloudflare's rate limit binding can't tell
// right from wrong and counts per location, that's why this lives in D1.
const FREE_TRIES = 5;
const FORGET_AFTER = 3600_000;

/** Seconds to wait after this many wrong codes: 5, 10, 20 and so on, at most 5 minutes. */
export const waitAfter = (fails: number): number => (fails < FREE_TRIES ? 0 : Math.min(300, 5 * 2 ** (fails - FREE_TRIES)));

async function client(req: Request, env: Env): Promise<string> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
  // One household gets a whole /64 in IPv6.
  const net = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
  return sign(env, `client|${net}`);
}

export async function mustWait(req: Request, env: Env): Promise<boolean> {
  const row = await env.DB.prepare('SELECT fails, last_at FROM wrong_codes WHERE client = ?')
    .bind(await client(req, env)).first<{ fails: number; last_at: number }>();
  if (!row) return false;
  const ago = Date.now() - row.last_at;
  return ago < FORGET_AFTER && ago < waitAfter(row.fails) * 1000;
}

export async function countWrong(req: Request, env: Env): Promise<void> {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM wrong_codes WHERE last_at < ?').bind(now - FORGET_AFTER),
    env.DB.prepare(`INSERT INTO wrong_codes (client, fails, last_at) VALUES (?1, 1, ?2)
      ON CONFLICT (client) DO UPDATE SET fails = fails + 1, last_at = ?2`).bind(await client(req, env), now),
  ]);
}
