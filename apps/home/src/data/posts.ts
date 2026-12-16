import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

export interface PostRef {
  title: string;
  date: string;
  lang: 'en' | 'ar';
}

export const WRITING_DIR = resolve(process.cwd(), '../blog/src/content/writing');

export function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.md') ? [p] : [];
  });
}

export function frontmatter(text: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const out: Record<string, string> = {};
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    out[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return out;
}

function published(dir: string, n: number): (PostRef & { slug: string })[] {
  return files(dir)
    .map((p) => ({ slug: basename(p, '.md'), fm: frontmatter(readFileSync(p, 'utf8')) }))
    .filter(({ fm }) => fm.title && fm.date && fm.draft !== 'true')
    .map(({ slug, fm }) => ({ slug, title: fm.title, date: fm.date, lang: (fm.lang === 'ar' ? 'ar' : 'en') as PostRef['lang'] }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n);
}

export function latestPosts(dir: string, n: number): PostRef[] {
  return published(dir, n).map(({ title, date, lang }) => ({ title, date, lang }));
}

export function recentPosts(dir: string, n: number): { slug: string; title: string; lang: PostRef['lang'] }[] {
  return published(dir, n).map(({ slug, title, lang }) => ({ slug, title, lang }));
}
