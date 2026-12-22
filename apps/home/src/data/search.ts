import { readFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { files, frontmatter } from './posts.ts';
import { shortDay } from '../scripts/previews.ts';
import type { Entry } from '@saeed/ui/find';

const HOME = 'https://saeed.cool';
const BLOG = 'https://blog.saeed.cool';
const BOOKS = 'https://books.saeed.cool';

export function listOf(raw: string | undefined): string[] {
  const m = /^\[(.*)\]$/.exec((raw ?? '').trim());
  return m ? m[1].split(',').map((t) => t.trim().replace(/^(["'])(.*)\1$/, '$2')).filter(Boolean) : [];
}

function read(dir: string): { slug: string; fm: Record<string, string> }[] {
  if (!existsSync(dir)) return [];
  return files(dir)
    .map((p) => ({ slug: basename(p, '.md'), fm: frontmatter(readFileSync(p, 'utf8')) }))
    .filter((x) => x.fm.title && x.fm.draft !== 'true');
}

export function buildIndex(x: {
  writing: string;
  books: string;
  subdomains: readonly { name: string; href: string; line: string }[];
  made: readonly { title: string; items: readonly { name: string; href: string; line: string }[] }[];
  links: { github: string; x: string; email: string };
}): Entry[] {
  const pages: Entry[] = [
    { t: 'Front door', u: `${HOME}/`, k: 'page', s: 'saeed.cool', w: 'home' },
    { t: 'Writing', u: `${BLOG}/`, k: 'page', s: 'every post', w: 'blog posts' },
    { t: 'Books', u: `${BOOKS}/`, k: 'page', s: 'the shelf', w: 'reading library' },
    { t: 'About', u: `${HOME}/#about`, k: 'page', s: 'who I am and what I work on', w: 'me skills now seo specialist timeline experience degree freelance' },
    { t: 'Ask', u: `${HOME}/#ask`, k: 'page', s: 'ask me anything', w: 'question answers' },
    { t: 'Work', u: `${HOME}/#work`, k: 'page', s: 'projects, and sites made for friends', w: 'projects made' },
  ];
  const posts = read(x.writing)
    .sort((a, b) => (b.fm.date ?? '').localeCompare(a.fm.date ?? ''))
    .map(({ slug, fm }): Entry => ({ t: fm.title, u: `${BLOG}/${slug}/`, k: 'post', s: shortDay(fm.date ?? ''), w: [...listOf(fm.tags), fm.description ?? ''].join(' '), ...(fm.lang === 'ar' ? { l: 'ar' as const } : {}) }));
  const books = read(x.books)
    .sort((a, b) => a.fm.title.localeCompare(b.fm.title))
    .map(({ slug, fm }): Entry => ({ t: fm.title, u: `${BOOKS}/${slug}/`, k: 'book', s: fm.author ?? '', w: [...listOf(fm.tags), fm.status ?? ''].join(' ') }));
  const subs = x.subdomains.map((s): Entry => ({ t: s.name, u: s.href, k: 'site', s: s.line }));
  const made = x.made.flatMap((g) => g.items.map((m): Entry => ({ t: m.name, u: m.href, k: 'made', s: m.line, w: g.title })));
  const elsewhere: Entry[] = [
    { t: 'GitHub', u: x.links.github, k: 'link', s: 'all my code' },
    { t: 'X', u: x.links.x, k: 'link', s: 'short notes', w: 'twitter' },
    { t: 'Email', u: `mailto:${x.links.email}`, k: 'link', s: 'write to me', w: 'mail contact' },
  ];
  return [...pages, ...posts, ...books, ...subs, ...made, ...elsewhere];
}
