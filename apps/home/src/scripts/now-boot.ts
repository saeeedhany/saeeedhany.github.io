import { afterLoad } from '@saeed/ui/visit';
import { API_URL } from '../data/api';
import { nowLine, readNow } from './now';
import { paintLine } from './previews';

async function load(): Promise<void> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 5000);
  try {
    const r = await fetch(`${API_URL}/now`, { signal: c.signal });
    if (!r.ok) return;
    const text = readNow(await r.json());
    if (!text) return;
    const line = nowLine(text);
    const door = document.getElementById('d-about');
    if (door) paintLine(door, line);
    const v = document.getElementById('now-v');
    if (v) {
      v.textContent = text;
      if (line.lang) {
        v.lang = line.lang;
        v.dir = 'rtl';
      } else {
        v.removeAttribute('lang');
        v.removeAttribute('dir');
      }
    }
  } catch {
  } finally {
    clearTimeout(t);
  }
}

afterLoad(load);
