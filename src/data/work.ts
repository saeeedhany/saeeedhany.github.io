import { getCollection, type CollectionEntry } from 'astro:content';
import { getPosts } from './posts';
import { sectionHref, slugOf, type Lang } from './site';

export type Project = CollectionEntry<'work'>;

export const WORK_CATEGORIES = ['systems', 'tools', 'web'] as const;

export async function getWork(): Promise<Project[]> {
  const [entries, posts] = await Promise.all([getCollection('work', (e) => !e.data.draft), getPosts()]);
  const slugs = new Set(posts.map((p) => slugOf(p.id)));
  for (const e of entries) {
    if (e.data.post && !slugs.has(e.data.post)) throw new Error(`work/${e.id}: no post ${e.data.post}`);
  }
  const rank = (p: Project) => WORK_CATEGORIES.indexOf(p.data.category);
  return entries.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      Number(b.data.featured) - Number(a.data.featured) ||
      b.data.year - a.data.year ||
      a.data.title.localeCompare(b.data.title),
  );
}

export const projectHref = (p: Project) => p.data.site ?? p.data.repo;

export const storyHref = (p: Project, lang: Lang) =>
  p.data.post ? `${sectionHref(lang, 'writing')}${p.data.post}/` : null;
