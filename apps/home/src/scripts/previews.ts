import type { PostRef } from '../data/posts';
import { isArabic } from './answers.ts';

export type Line = { k: string; v: string; lang?: 'ar' };
export type DoorKey = 'blog' | 'books' | 'about' | 'ask' | 'work';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const FALLBACK: Record<DoorKey, string> = {
  blog: 'systems, C, learning in public',
  books: 'what I read and what stayed',
  about: 'background, skills, current work',
  ask: 'anything, I answer here',
  work: 'my projects, and sites I made for friends',
};

export function shortDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[3]}` : '';
}

export function askLine(question: string | null | undefined): Line {
  if (!question) return { k: '', v: FALLBACK.ask };
  return isArabic(question) ? { k: 'answered', v: question, lang: 'ar' } : { k: 'answered', v: question };
}

export function doorLines(x: {
  post: PostRef | null;
  book: { title: string } | null;
  answer: { question: string } | null;
  now: string;
}): Record<DoorKey, Line> {
  const blog: Line = x.post ? { k: shortDay(x.post.date), v: x.post.title } : { k: '', v: FALLBACK.blog };
  if (x.post?.lang === 'ar') blog.lang = 'ar';
  return {
    blog,
    books: x.book ? { k: 'reading', v: x.book.title } : { k: '', v: FALLBACK.books },
    about: x.now ? { k: 'now', v: x.now } : { k: '', v: FALLBACK.about },
    ask: askLine(x.answer?.question),
    work: { k: '', v: FALLBACK.work },
  };
}

export function paintLine(el: HTMLElement, line: Line): void {
  const k = el.querySelector<HTMLElement>('.k');
  const v = el.querySelector<HTMLElement>('.v');
  if (!k || !v) return;
  k.textContent = line.k;
  v.textContent = line.v;
  if (line.lang) {
    v.lang = line.lang;
    v.dir = 'rtl';
  } else {
    v.removeAttribute('lang');
    v.removeAttribute('dir');
  }
}
