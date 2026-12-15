import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const writing = defineCollection({
  loader: glob({ base: process.env.BLOG_CONTENT ?? './src/content/writing', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    lang: z.enum(['ar', 'en']),
    tags: z.array(z.string()).default([]),
    description: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

const shelf = defineCollection({
  loader: glob({ base: process.env.BOOKS_CONTENT ?? '../books/src/content/books', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    author: z.string(),
    status: z.string(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { writing, shelf };
