import { get } from '@vercel/edge-config';
import type { VercelConfig } from '@vercel/config/v1';

// Short links live in Edge Config. If it is connected but unreachable, fail the
// build instead of deploying a site that has silently lost its redirects.
const redirects = process.env.EDGE_CONFIG
  ? ((await get<VercelConfig['redirects']>('redirects')) ?? [])
  : [];

export const config: VercelConfig = {
  framework: 'astro',
  cleanUrls: true,
  trailingSlash: false,
  redirects,
  // Link previews already shared point at the old generated image.
  rewrites: [{ source: '/og', destination: '/opengraph-image.jpg' }],
  headers: [
    {
      source: '/(.*)',
      headers: [
        {
          key: 'Content-Security-Policy',
          // Vercel checks this file before it runs it. A value that is put together here counts as missing.
          value:
            "default-src 'self' vercel.live; script-src 'self' 'unsafe-inline' vercel.live giscus.app; style-src 'self' 'unsafe-inline' giscus.app; frame-src 'self' giscus.app; img-src * blob: data:; media-src 'none'; connect-src * data:; font-src 'self' data:",
        },
        { key: 'Referrer-Policy', value: 'origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-DNS-Prefetch-Control', value: 'on' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
};
