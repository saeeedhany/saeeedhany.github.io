import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { files, frontmatter } from './posts.ts';

export const BOOKS_DIR = resolve(process.cwd(), '../books/src/content/books');

export function readingNow(dir: string): { title: string; slug: string } | null {
  if (!existsSync(dir)) return null;
  const hit = files(dir)
    .map((p) => ({ slug: basename(p, '.md'), fm: frontmatter(readFileSync(p, 'utf8')) }))
    .filter(({ fm }) => fm.title && fm.status === 'reading' && fm.draft !== 'true')
    .sort((a, b) => a.fm.title.localeCompare(b.fm.title))[0];
  return hit ? { title: hit.fm.title, slug: hit.slug } : null;
}
