import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { files, frontmatter, WRITING_DIR } from './posts.ts';
import { BOOKS_DIR } from './books.ts';

const HOME = 'https://saeed.cool/';
const BLOG = 'https://blog.saeed.cool/';
const BOOKS = 'https://books.saeed.cool/';
const WORK = 'https://github.com/saeeedhany';
const COURSE = 'https://seorg.saeed.cool';

const LESSONS = [
  'what-is-seo', 'how-search-works', 'search-results', 'ranking-signals', 'crawling', 'indexing',
  'site-structure', 'javascript-seo', 'page-experience', 'structured-data', 'international-seo',
  'keyword-research', 'search-intent', 'helpful-content', 'on-page', 'content-maintenance',
  'how-links-work', 'earning-links', 'link-risks', 'local-ranking', 'reviews-and-citations',
  'measuring', 'traffic-drops', 'seo-audit',
];

const COURSE_MOVED: Record<string, string> = {
  '': '/',
  overview: '/learn/how-search-works/',
  'chapters/technical-seo': '/learn/crawling/',
  'chapters/content-writing': '/learn/keyword-research/',
  'chapters/link-building': '/learn/how-links-work/',
  'chapters/local-seo': '/learn/local-ranking/',
  'chapters/quick-answers': '/learn/ranking-signals/',
  glossary: '/glossary/',
  checklists: '/checklists/',
  'algorithm-updates': '/algorithm-updates/',
  blog: '/learn/search-intent/',
  'blog/2025/06/08/how-to-think-about-search-intent': '/learn/search-intent/',
  downloads: '/',
  ar: '/',
  ...Object.fromEntries(LESSONS.map((s) => [`learn/${s}`, `/learn/${s}/`])),
};

function slugs(dir: string): string[] {
  return files(dir)
    .filter((p) => frontmatter(readFileSync(p, 'utf8')).draft !== 'true')
    .map((p) => basename(p, '.md'));
}

export function oldRedirects(writingDir = WRITING_DIR, booksDir = BOOKS_DIR): Record<string, string> {
  const out: Record<string, string> = {};
  for (const lang of ['', 'ar/']) {
    out[`${lang}writing`] = BLOG;
    out[`${lang}books`] = BOOKS;
    out[`${lang}about`] = HOME;
    out[`${lang}work`] = WORK;
    out[`${lang}talks`] = HOME;
    out[`${lang}talks/introduction`] = HOME;
    out[`${lang}gallery`] = HOME;
    for (const s of slugs(writingDir)) out[`${lang}writing/${s}`] = `${BLOG}${s}/`;
    for (const s of slugs(booksDir)) out[`${lang}books/${s}`] = `${BOOKS}${s}/`;
  }
  out.ar = HOME;
  for (const [from, to] of Object.entries(COURSE_MOVED)) out[from ? `SEO-RG/${from}` : 'SEO-RG'] = COURSE + to;
  return out;
}
