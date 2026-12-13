import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, basename, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PostRef {
  slug: string;
  title: string;
  date: string;
  lang: 'en' | 'ar';
}

export const WRITING_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../src/content/writing');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.md') ? [p] : [];
  });
}

function frontmatter(text: string): Record<string, string> {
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

export function latestPosts(dir: string, n: number): PostRef[] {
  return files(dir)
    .map((p) => ({ slug: basename(p, '.md'), fm: frontmatter(readFileSync(p, 'utf8')) }))
    .filter(({ fm }) => fm.title && fm.date && fm.draft !== 'true')
    .map(({ slug, fm }) => ({ slug, title: fm.title, date: fm.date, lang: (fm.lang === 'ar' ? 'ar' : 'en') as PostRef['lang'] }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n);
}
