import { afterLoad } from '@saeed/ui/visit';
import { API_URL } from '../data/api';
import { readShift, SHIFT_KEY } from './clock';
import { nowLine, readNow } from './now';

async function load(): Promise<void> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 5000);
  try {
    const r = await fetch(`${API_URL}/now`, { signal: c.signal });
    if (!r.ok) return;
    const body = await r.json();
    const shift = readShift(body && typeof body === 'object' ? (body as { hijri?: unknown }).hijri : 0);
    try {
      if (shift) localStorage.setItem(SHIFT_KEY, String(shift));
      else localStorage.removeItem(SHIFT_KEY);
    } catch {}
    dispatchEvent(new CustomEvent('hijri', { detail: shift }));
    const text = readNow(body);
    if (!text) return;
    const line = nowLine(text);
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
