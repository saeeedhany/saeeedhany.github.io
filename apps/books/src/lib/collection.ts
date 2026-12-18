import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getCollection } from 'astro:content';
import { order, type Status } from './books';
import { jpegSize } from './jpeg';

export interface Book {
  id: string;
  slug: string;
  title: string;
  author: string;
  year?: number;
  status: Status;
  rating?: number;
  category: string;
  lang: 'en' | 'ar';
  tags: string[];
  description?: string;
  recommended: boolean;
  recommendNote?: string;
  takeaway?: string;
  cover: { src: string; webp?: string; width: number; height: number } | null;
}

const COVERS = resolve(process.cwd(), 'public/covers');

function cover(slug: string): Book['cover'] {
  const file = resolve(COVERS, `${slug}.jpg`);
  if (!existsSync(file)) return null;
  const size = jpegSize(readFileSync(file));
  if (!size) return null;
  const webp = existsSync(resolve(COVERS, `${slug}.webp`)) ? `/covers/${slug}.webp` : undefined;
  return { src: `/covers/${slug}.jpg`, ...(webp ? { webp } : {}), ...size };
}

export async function getBooks(): Promise<Book[]> {
  const entries = await getCollection('books', (e) => !e.data.draft);
  return order(
    entries.map((e) => {
      const slug = e.id.split('/').pop()!;
      return {
        id: e.id,
        slug,
        title: e.data.title,
        author: e.data.author,
        year: e.data.year,
        status: e.data.status,
        rating: e.data.rating,
        category: e.data.category,
        lang: e.data.lang,
        tags: e.data.tags,
        description: e.data.description,
        recommended: e.data.recommended,
        recommendNote: e.data.recommendNote,
        takeaway: e.data.takeaway,
        cover: cover(slug),
      };
    }),
  );
}
