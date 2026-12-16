import { KEY, localDay, merge, news, readSeen, welcomeParts, type Part, type Post, type Seen } from './welcome';

const WAIT_MS = 4000;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readPosts(raw: string | undefined): Post[] {
  try {
    const x: unknown = JSON.parse(raw || '[]');
    return Array.isArray(x) ? x.filter((p): p is Post => !!p && typeof p.slug === 'string' && typeof p.title === 'string') : [];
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
  const answers = [...document.querySelectorAll<HTMLElement>('#qa li[data-id]')].map((li) => Number(li.dataset.id)).filter(Number.isFinite);
  const now: Seen = { at: localDay(new Date()), posts: posts.map((p) => p.slug), answers, book: el.dataset.book || null };
  const store = storage();
  let raw: string | null = null;
  try {
    raw = store?.getItem(KEY) ?? null;
  } catch {
    raw = null;
  }
  const prev = readSeen(raw);
  const parts = prev ? welcomeParts(news(prev, now, posts), prev.at) : null;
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
if (el) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    run(el);
  };
  if (document.getElementById('qa')?.dataset.ready) go();
  else {
    document.addEventListener('qa:ready', go, { once: true });
    setTimeout(go, WAIT_MS);
  }
}
