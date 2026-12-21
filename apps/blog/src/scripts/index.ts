import { initFilter } from '@saeed/ui/filter';
import { API, afterLoad } from '@saeed/ui/visit';
import { readStars } from '../lib/stars';

const list = document.getElementById('list')!;
const rows = [...list.querySelectorAll<HTMLElement>('.row')];
const years = [...list.querySelectorAll<HTMLElement>('.year')];

function apply(f: string): void {
  rows.forEach((r) => r.classList.add('fade'));
  setTimeout(() => {
    rows.forEach((r) => r.classList.toggle('gone', f !== 'all' && r.dataset.l !== f));
    for (const y of years) {
      const group = list.querySelectorAll<HTMLElement>(`.row[data-y="${y.dataset.y}"]`);
      y.hidden = [...group].every((r) => r.classList.contains('gone'));
    }
    requestAnimationFrame(() => rows.forEach((r) => r.classList.remove('fade')));
  }, 260);
}

initFilter(document.getElementById('filter')!, apply);

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.78 5.98 6.55.71-4.88 4.43 1.35 6.45L12 17.12l-5.8 3.25 1.35-6.45-4.88-4.43 6.55-.71z"/></svg>';

afterLoad(async () => {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 5000);
  let got: unknown;
  try {
    const r = await fetch(`${API}/stars`, { signal: c.signal });
    got = r.ok ? await r.json() : null;
  } catch {
    return;
  } finally {
    clearTimeout(t);
  }
  const stars = readStars(got);
  for (const r of rows) {
    const n = stars[r.getAttribute('href')!.replace(/\//g, '')];
    if (!n) continue;
    const s = document.createElement('span');
    s.className = 'stars';
    s.innerHTML = STAR;
    s.append(r.lang === 'ar' ? n.toLocaleString('ar-EG') : String(n));
    s.setAttribute('aria-label', r.lang === 'ar' ? `${n.toLocaleString('ar-EG')} نجمة` : n === 1 ? '1 star' : `${n} stars`);
    r.querySelector('.min')?.append(s);
  }
});
