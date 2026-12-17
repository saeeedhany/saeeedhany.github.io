export type Kind = 'page' | 'post' | 'book' | 'site' | 'made' | 'link';
export type Entry = { t: string; u: string; k: Kind; s?: string; w?: string; l?: 'ar' };

export const INDEX_URL: string = (import.meta as { env?: Record<string, string> }).env?.PUBLIC_SEARCH_URL || 'https://saeed.cool/search.json';
const LIMIT = 8;
const KIND: Record<Kind, string> = { page: 'page', post: 'post', book: 'book', site: 'subdomain', made: 'made', link: 'link' };

export function fold(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function rank(entries: Entry[], query: string, limit = LIMIT): Entry[] {
  const q = fold(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const scored: { e: Entry; s: number; i: number }[] = [];
  entries.forEach((e, i) => {
    const title = fold(e.t);
    const rest = fold(`${e.s ?? ''} ${e.w ?? ''} ${KIND[e.k]}`);
    const words = title.split(' ');
    let s = 0;
    for (const tok of tokens) {
      if (words.some((w) => w.startsWith(tok))) s += 20;
      else if (title.includes(tok)) s += 10;
      else if (rest.includes(tok)) s += 3;
      else return;
    }
    if (title.startsWith(q)) s += 100;
    if (title === q) s += 50;
    scored.push({ e, s, i });
  });
  return scored.sort((a, b) => b.s - a.s || a.i - b.i).slice(0, limit).map((x) => x.e);
}

export function suggestions(entries: Entry[]): Entry[] {
  return [...entries.filter((e) => e.k === 'page'), ...entries.filter((e) => e.k === 'post').slice(0, 3)].slice(0, LIMIT);
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

const slugOf = (u: string) => {
  try {
    return new URL(u).pathname.split('/').filter(Boolean).pop() ?? '';
  } catch {
    return '';
  }
};

export function closest(entries: Entry[], host: string, path: string): Entry | null {
  const want = fold(decodeURIComponent(path).split('/').filter(Boolean).pop()?.replace(/\.html?$/, '') ?? '');
  if (want.length < 3) return null;
  let best: { e: Entry; r: number } | null = null;
  for (const e of entries) {
    if (e.k === 'link' || e.k === 'made') continue;
    let h = '';
    try {
      h = new URL(e.u).host;
    } catch {
      continue;
    }
    for (const c of [fold(slugOf(e.u)), fold(e.t)]) {
      if (!c) continue;
      const near = 1 - distance(want, c) / Math.max(want.length, c.length);
      const part = Math.min(want.length, c.length) >= 4 && (want.includes(c) || c.includes(want)) ? 0.7 + 0.2 * (Math.min(want.length, c.length) / Math.max(want.length, c.length)) : 0;
      const r = Math.max(near, part) + (h === host ? 0.05 : 0);
      if (!best || r > best.r) best = { e, r };
    }
  }
  return best && best.r >= 0.6 ? best.e : null;
}

let cache: Promise<Entry[]> | null = null;

export function loadIndex(url = INDEX_URL): Promise<Entry[]> {
  cache ??= fetch(url)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: unknown) => (Array.isArray(d) ? (d as Entry[]).filter((e) => e && typeof e.t === 'string' && typeof e.u === 'string') : []))
    .catch((err) => {
      cache = null;
      throw err;
    });
  return cache;
}

function go(e: Entry, fresh: boolean): void {
  if (fresh && !e.u.startsWith('mailto:')) {
    open(e.u, '_blank', 'noopener');
    return;
  }
  const u = new URL(e.u, location.href);
  if (u.origin === location.origin && u.pathname === location.pathname && u.hash) location.hash = u.hash;
  else location.href = e.u;
}

export function initFind(): void {
  const dlg = document.getElementById('find') as HTMLDialogElement | null;
  const input = document.getElementById('find-q') as HTMLInputElement | null;
  const list = document.getElementById('find-list');
  const note = document.getElementById('find-note');
  if (!dlg || !input || !list || !note) return;
  let shown: Entry[] = [];
  let at = 0;
  let all: Entry[] = [];

  const paint = () => {
    list.replaceChildren(
      ...shown.map((e, i) => {
        const li = document.createElement('li');
        li.id = `find-${i}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === at));
        const k = document.createElement('span');
        k.className = 'k mono';
        k.textContent = KIND[e.k];
        const t = document.createElement('span');
        t.className = 't';
        t.textContent = e.t;
        if (e.l === 'ar') {
          t.lang = 'ar';
          t.dir = 'rtl';
        }
        const s = document.createElement('span');
        s.className = 's mono';
        s.textContent = e.s ?? '';
        li.append(k, t, s);
        li.addEventListener('mousemove', () => {
          if (at !== i) move(i - at);
        });
        li.addEventListener('click', (ev) => go(e, ev.ctrlKey || ev.metaKey));
        return li;
      }),
    );
    if (shown.length) input.setAttribute('aria-activedescendant', `find-${at}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const move = (d: number) => {
    if (!shown.length) return;
    at = (at + d + shown.length) % shown.length;
    for (const li of list.children) li.setAttribute('aria-selected', String(li.id === `find-${at}`));
    input.setAttribute('aria-activedescendant', `find-${at}`);
    list.children[at]?.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const q = input.value;
    shown = q.trim() ? rank(all, q) : suggestions(all);
    at = 0;
    if (q.trim() && !shown.length) {
      const ar = document.createElement('span');
      ar.className = 'arn';
      ar.lang = 'ar';
      ar.setAttribute('aria-hidden', 'true');
      ar.textContent = 'لا شيء بهذا الاسم';
      note.replaceChildren('nothing by that name', ar);
    } else note.textContent = '';
    paint();
  };
  const show = () => {
    if (dlg.open) return;
    input.value = '';
    shown = [];
    note.textContent = '';
    paint();
    dlg.showModal();
    input.focus();
    loadIndex()
      .then((d) => {
        all = d;
        update();
      })
      .catch(() => {
        note.textContent = 'search is resting, try again in a moment';
      });
  };

  input.addEventListener('input', update);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'Enter' && !e.isComposing && shown[at]) {
      e.preventDefault();
      const target = shown[at];
      dlg.close();
      go(target, e.ctrlKey || e.metaKey);
    }
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
  addEventListener('keydown', (e) => {
    const typing = (e.target as Element).closest?.('input, textarea, select, [contenteditable]');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dlg.open) dlg.close();
      else show();
    } else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      show();
    }
  });
  for (const b of document.querySelectorAll('[data-find]')) b.addEventListener('click', show);
}
