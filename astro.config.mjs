import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';

const font = (cssVariable, name, weight) => ({
  provider: fontProviders.fontsource(),
  name,
  cssVariable,
  weights: [weight],
  styles: ['normal'],
  subsets: ['latin'],
});

export default defineConfig({
  site: 'https://timm.stokke.me',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [mdx()],
  markdown: { shikiConfig: { theme: 'css-variables' } },
  // Era graphics stay separate files, so a reader only downloads the eras they visit.
  vite: { build: { assetsInlineLimit: 512 } },
  // Declared for every page, but only fetched by the era that sets text in them.
  fonts: [
    font('--font-now', 'Schibsted Grotesk', '400 900'),
    font('--font-2001', 'Silkscreen', 400),
    font('--font-2015', 'Raleway', 700),
    font('--font-2023', 'Inter', '100 900'),
  ],
});
