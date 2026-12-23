// Giscus is someone else's code, so it loads only when a reader gets near it.
import type { EraId } from '../data/eras';

const box = document.querySelector<HTMLElement>('.comments')!;
const root = document.documentElement;

const THEMES: Partial<Record<EraId, string>> = {
  '1998': 'transparent_dark',
  '2002': 'transparent_dark',
  '2023': 'preferred_color_scheme',
  '2026': 'preferred_color_scheme',
};
const theme = () => THEMES[root.dataset.era as EraId] ?? 'light';

new IntersectionObserver(
  ([entry], observer) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    const script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    Object.assign(script.dataset, {
      repo: 't1mmen/timm.stokke.me',
      repoId: 'MDEwOlJlcG9zaXRvcnkxNTE3Nzk5Ng==',
      category: 'Announcements',
      categoryId: 'DIC_kwDOAOeZDM4CaOZ8',
      mapping: 'pathname',
      strict: '0',
      reactionsEnabled: '1',
      emitMetadata: '0',
      inputPosition: 'bottom',
      theme: theme(),
      lang: 'en',
    });
    box.append(script);
  },
  { rootMargin: '600px' }
).observe(box);

root.addEventListener('erachange', () => {
  box
    .querySelector<HTMLIFrameElement>('iframe.giscus-frame')
    ?.contentWindow?.postMessage(
      { giscus: { setConfig: { theme: theme() } } },
      'https://giscus.app'
    );
});
