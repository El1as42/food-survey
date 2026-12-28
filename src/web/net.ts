import type { ApiError, Evening } from '../shared/api.ts';

export type Answer<T> = { ok: true; data: T } | { ok: false; error: string; reason?: ApiError['reason'] | 'offline'; evening?: Evening };

export async function ask<T>(method: string, path: string, body?: unknown): Promise<Answer<T>> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
  } catch {
    return { ok: false, error: 'Kein Netz. Versuch es gleich nochmal.', reason: 'offline' };
  }
  const data = (await res.json().catch(() => null)) as (T & ApiError) | null;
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
