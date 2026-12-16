export type Seen = { at: string; posts: string[]; answers: number[] | null; book: string | null };
export type News = { posts: string[]; answers: number; book: string | null };
export type Marks = { blog?: string; books?: string; ask?: string };

export const KEY = 'seen';
const KEEP_POSTS = 100;
const KEEP_ANSWERS = 300;

const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === 'string');
const ids = (x: unknown): x is number[] => Array.isArray(x) && x.every((n) => Number.isFinite(n));

export function readSeen(raw: string | null): Seen | null {
  if (!raw) return null;
  let x: unknown;
  try {
    x = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const s = x as Record<string, unknown>;
  if (typeof s.at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.at)) return null;
  if (!strings(s.posts) || !('answers' in s) || (s.answers !== null && !ids(s.answers))) return null;
  if (!('book' in s) || (s.book !== null && typeof s.book !== 'string')) return null;
  return { at: s.at, posts: s.posts, answers: s.answers, book: s.book };
}

export function news(prev: Seen, now: Seen): News {
  const seenPosts = new Set(prev.posts);
  const seenAnswers = new Set(prev.answers);
  return {
    posts: now.posts.filter((slug) => !seenPosts.has(slug)),
    answers: prev.answers && now.answers ? now.answers.filter((id) => !seenAnswers.has(id)).length : 0,
    book: now.book && now.book !== prev.book ? now.book : null,
  };
}

const union = <T>(a: T[], b: T[], keep: number): T[] => [...new Set([...a, ...b])].slice(0, Math.max(keep, a.length));

export function merge(prev: Seen | null, now: Seen): Seen {
  if (!prev) return now;
  const answers = now.answers && prev.answers ? union(now.answers, prev.answers, KEEP_ANSWERS) : now.answers ?? prev.answers;
  return { at: now.at, posts: union(now.posts, prev.posts, KEEP_POSTS), answers, book: now.book };
}

const mark = (n: number) => (n === 1 ? 'new' : `${n} new`);

export function doorMarks(n: News): Marks | null {
  const out: Marks = {};
  if (n.posts.length) out.blog = mark(n.posts.length);
  if (n.answers > 0) out.ask = mark(n.answers);
  if (n.book) out.books = 'new';
  return Object.keys(out).length ? out : null;
}

export function localDay(d: Date): string {
  const two = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
