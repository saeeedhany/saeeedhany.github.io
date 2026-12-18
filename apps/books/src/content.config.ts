import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const books = defineCollection({
  loader: glob({ base: './src/content/books', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    author: z.string(),
    year: z.number().optional(),
    status: z.enum(['read', 'reading', 'want']).default('read'),
    rating: z.number().min(1).max(5).optional(),
    category: z.enum(['technical', 'non-fiction', 'fiction', 'garbage']).default('technical'),
    lang: z.enum(['en', 'ar']).default('en'),
    tags: z.array(z.string()).default([]),
    description: z.string().optional(),
    recommended: z.boolean().default(false),
    recommendNote: z.string().optional(),
    takeaway: z.string().optional(),
    cover: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { books };
