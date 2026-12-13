import { getCollection } from 'astro:content';
import { readingMinutes, slugOf, type Lang } from './posts';

export interface Post {
  id: string;
  slug: string;
  title: string;
  date: Date;
  lang: Lang;
  tags: string[];
  description?: string;
  minutes: number;
}

export async function getPosts(): Promise<Post[]> {
  const entries = await getCollection('writing', (e) => !e.data.draft);
  return entries
    .map((e) => ({
      id: e.id,
      slug: slugOf(e.id),
      title: e.data.title,
      date: e.data.date,
      lang: e.data.lang,
      tags: e.data.tags,
      description: e.data.description,
      minutes: readingMinutes(e.body ?? '', e.data.lang),
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
