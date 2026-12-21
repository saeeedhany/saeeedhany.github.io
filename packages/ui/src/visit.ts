import { readHere } from './here';

export const API: string = import.meta.env.PUBLIC_API_URL || 'https://api.saeed.cool';

export function afterLoad(fn: () => void): void {
  if (document.readyState === 'complete') setTimeout(fn);
  else addEventListener('load', () => setTimeout(fn), { once: true });
}

async function post(api: string, path: string, ms: number): Promise<unknown> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`${api}${path}`, {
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

export const sendVisit = (api: string = API, ms = 5000): Promise<unknown> => post(api, '/visit', ms);

export const HERE_EVERY = 30000;

export function stayHere(api: string = API): void {
  const root = document.documentElement;
  if ('here' in root.dataset) return;
  root.dataset.here = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  const beat = async () => {
    clearTimeout(timer);
    if (document.hidden || busy) return;
    busy = true;
    const n = readHere(await post(api, '/here', 5000));
    busy = false;
    if (n) {
      root.dataset.here = String(n);
      dispatchEvent(new CustomEvent('here', { detail: n }));
    }
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(beat, HERE_EVERY);
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? clearTimeout(timer) : beat()));
  beat();
}
