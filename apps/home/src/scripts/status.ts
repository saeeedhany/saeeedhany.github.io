import { afterLoad } from '@saeed/ui/visit';
import { API_URL } from '../data/api';

export type Status = Record<string, 'up' | 'down'>;

export function readStatus(v: unknown): Status {
  const sites = (v as { sites?: unknown } | null)?.sites;
  if (!sites || typeof sites !== 'object') return {};
  const out: Status = {};
  for (const [k, s] of Object.entries(sites)) if (s === 'up' || s === 'down') out[k] = s;
  return out;
}

export function paintStatus(links: HTMLAnchorElement[], status: Status): void {
  for (const a of links) {
    const s = status[a.dataset.n ?? ''];
    if (!s) continue;
    a.dataset.st = s;
    if (s === 'down') a.dataset.d = `${a.dataset.d ?? ''}, not answering right now`;
  }
}

async function load(): Promise<void> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 5000);
  try {
    const r = await fetch(`${API_URL}/status`, { signal: c.signal });
    if (r.ok) paintStatus([...document.querySelectorAll<HTMLAnchorElement>('.subs a')], readStatus(await r.json()));
  } catch {
  } finally {
    clearTimeout(t);
  }
}

afterLoad(load);
