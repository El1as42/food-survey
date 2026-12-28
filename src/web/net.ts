import type { ApiError, Evening } from '../shared/api.ts';

export type Answer<T> = { ok: true; data: T } | { ok: false; error: string; reason?: ApiError['reason'] | 'offline'; evening?: Evening };

export async function ask<T>(method: string, path: string, body?: unknown): Promise<Answer<T>> {
  let res: Response;
  // Looking something up must never hang. Saving may take its time, it could have worked already.
  const patience = new AbortController();
  const timer = method === 'GET' ? setTimeout(() => patience.abort(), 8000) : 0;
  try {
    res = await fetch(`/api/${path}`, {
      method, signal: patience.signal,
      ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
  } catch {
    clearTimeout(timer);
    return { ok: false, error: 'Kein Netz. Versuch es gleich nochmal.', reason: 'offline' };
  }
  const data = (await res.json().catch(() => null)) as (T & ApiError) | null;
  clearTimeout(timer);
  if (res.ok && data) return { ok: true, data };
  return { ok: false, error: data?.error ?? 'Da ist was schiefgegangen. Versuch es gleich nochmal.', reason: data?.reason, evening: data?.evening };
}

/** The code behind the # in the address. */
export function codeFromAddress(): string {
  const raw = location.hash.slice(1);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export const cleanAddress = (): void => history.replaceState(null, '', location.pathname);
