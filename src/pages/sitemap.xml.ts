import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async ({ site }) => {
  const today = new Date().toISOString().slice(0, 10);
  const posts = await getCollection('blog');
  const urls = [
    { path: '/', changed: today },
    { path: '/blog', changed: today },
    { path: '/play', changed: today },
    ...posts.map(post => ({
      path: `/blog/${post.id}`,
      changed: post.data.publishedAt.toISOString().slice(0, 10),
    })),
  ];
  const body = urls
    .map(
      ({ path, changed }) =>
        `<url><loc>${new URL(path, site)}</loc><lastmod>${changed}</lastmod></url>`
    )
    .join('');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`,
    { headers: { 'Content-Type': 'application/xml' } }
  );
};
