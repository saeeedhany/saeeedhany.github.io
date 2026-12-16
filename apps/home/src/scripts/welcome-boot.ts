import { KEY, localDay, merge, news, readSeen, welcomeParts, type Part, type Seen } from './welcome';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readPosts(raw: string | undefined): string[] {
  try {
    const x: unknown = JSON.parse(raw || '[]');
    return Array.isArray(x) ? x.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

function piece(p: Part): Node {
  if (!p.href && !p.ask) return document.createTextNode(p.text);
  const a = document.createElement('a');
  a.href = p.ask ? '#ask' : p.href!;
  if (p.pre) a.append(p.pre);
  if (p.lang) {
    const s = document.createElement('span');
    s.lang = p.lang;
    s.dir = 'rtl';
    s.textContent = p.text;
    a.append(s);
  } else {
    a.append(p.text);
  }
  return a;
}

function run(el: HTMLElement): void {
  const posts = readPosts(el.dataset.posts);
  const qa = document.getElementById('qa');
  const answers = qa?.hasAttribute('data-known') ? [...qa.querySelectorAll<HTMLElement>('li[data-id]')].map((li) => Number(li.dataset.id)).filter(Number.isFinite) : null;
  const now: Seen = { at: localDay(new Date()), posts, answers, book: el.dataset.book || null };
  const store = storage();
  let raw: string | null = null;
  try {
    raw = store?.getItem(KEY) ?? null;
  } catch {
    raw = null;
  }
  const prev = readSeen(raw);
  const parts = prev ? welcomeParts(news(prev, now), prev.at, now.at) : null;
  if (parts) {
    el.replaceChildren(...parts.map(piece));
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  }
  try {
    store?.setItem(KEY, JSON.stringify(merge(prev, now)));
  } catch {
    return;
  }
}

const el = document.getElementById('welcome');
if (el) run(el);
