import { KEY, doorMarks, localDay, merge, news, readSeen, type Seen } from './welcome';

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
  const marks = prev ? doorMarks(news(prev, now)) : null;
  if (marks) {
    for (const [k, text] of Object.entries(marks)) {
      const w = document.querySelector(`.door[data-k="${k}"] .w`);
      if (!w) continue;
      const nb = document.createElement('span');
      nb.className = 'nb mono';
      nb.textContent = text;
      w.append(nb);
    }
    const wb = document.createElement('span');
    wb.className = 'wb';
    wb.textContent = ' · welcome back';
    el.append(wb);
  }
  try {
    store?.setItem(KEY, JSON.stringify(merge(prev, now)));
  } catch {
    return;
  }
}

const el = document.getElementById('clock');
if (el) run(el);
