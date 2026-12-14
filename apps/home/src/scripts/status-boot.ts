import { afterLoad } from '@saeed/ui/visit';
import { API_URL } from '../data/api';
import { paintStatus, readSince, readStatus } from './status';

async function load(): Promise<void> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 5000);
  try {
    const r = await fetch(`${API_URL}/status`, { signal: c.signal });
    if (r.ok) {
      const body = await r.json();
      paintStatus([...document.querySelectorAll<HTMLAnchorElement>('.subs a')], readStatus(body), readSince(body));
    }
  } catch {
  } finally {
    clearTimeout(t);
  }
}

afterLoad(load);
