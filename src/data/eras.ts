/**
 * An era is a stylesheet in src/styles, its original graphics in
 * src/assets/eras, and the words below. Pages never know which one is showing.
 */
export const eras = [
  { id: '1998', name: 'Metropolis', date: '1998-12-02' },
  { id: '2000', name: "Timm's Homepage", date: '2000-08-31' },
  { id: '2001', name: 'timmstokke.com', date: '2001-06-02' },
  { id: '2002', name: 'juvik.org', date: '2002-10-14' },
  { id: '2003', name: 'tinytimm.com', date: '2003-08-02' },
  { id: '2015', name: 'timm.stokke.me', date: '2015-11-26' },
  { id: '2018', name: '@todo all this', date: '2018-03-28' },
  { id: '2023', name: 'timm.stokke.me', date: '2023-10-17' },
  { id: '2026', name: 'now', date: '2026-12-31' },
] as const;

export type EraId = (typeof eras)[number]['id'];
/** The newest one. `.hail` in time-machine.css names it too. */
export const NOW = '2026' satisfies EraId;

type Words = Record<typeof NOW, string> & Partial<Record<EraId, string>>;

/** The site's own labels, in the vocabulary of the time. */
export const words: Record<'brand' | 'home' | 'blog' | 'note' | 'door', Words> = {
  brand: {
    '2000': "Timm's Homepage",
    '2001': 'timm.stokke.me',
    '2002': 'timm.stokke.me',
    '2003': 'timm.stokke.me',
    '2018': 'timm.stokke.me',
    '2026': 'Timm Stokke',
  },
  home: {
    '1998': 'main interface',
    '2000': 'myself',
    '2001': 'main page',
    '2002': 'news',
    '2003': 'my media home',
    '2015': 'Hi',
    '2026': 'home',
  },
  blog: {
    '1998': 'news',
    '2000': 'rants',
    '2001': 'stories',
    '2002': 'rants',
    '2003': 'weblog',
    '2015': 'Words',
    '2026': 'blog',
  },
  /** What the hidden way in calls itself. In 2026 the stylesheet draws these words, so change them there too. */
  door: {
    '1998': 'enter jungle1',
    '2000': 'cs_desert',
    '2001': 'click to continue',
    '2002': 'do not shake',
    '2003': 'where is tiny timm?',
    '2015': 'more parallax',
    '2018': '@todo all this',
    '2023': 'my line is wide open',
    '2026': 'step inside',
  },
  note: {
    '1998':
      'best viewed in Internet Explorer 4.0 in 1024x768 high color. webdesign by Timm Stokke, © 1998, all rights reserved.',
    '2026': '',
  },
};
