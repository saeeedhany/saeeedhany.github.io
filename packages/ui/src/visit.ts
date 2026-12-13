export const API: string = import.meta.env.PUBLIC_API_URL || 'https://api.saeed.cool';

export function afterLoad(fn: () => void): void {
  if (document.readyState === 'complete') setTimeout(fn);
  else addEventListener('load', () => setTimeout(fn), { once: true });
}

export async function sendVisit(api: string = API, ms = 5000): Promise<unknown> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`${api}/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: c.signal,
    });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
