import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ base: './content', pattern: '**/*.mdx' }),
  schema: z.object({
    title: z.string(),
    // Written as "2024-12-31 14:44" in the posts; read as UTC so every build agrees.
    publishedAt: z.string().transform(s => new Date(s.replace(' ', 'T') + 'Z')),
    summary: z.string(),
    image: z.string().optional(),
  }),
});

export const collections = { blog };
