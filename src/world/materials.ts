/** What a surface is made of. The compiler writes these numbers, shaders get them as GRASS, CLIFF and so on. */
export const materials = [
  'grass',
  'cliff',
  'trunk',
  'leaves',
  'roof',
  'planks',
  'beam',
  'sand',
  'stone',
  'concrete',
  'metal',
  'tank',
  'cloth',
  'crate',
  'paper',
  'grate',
  'sky',
] as const;

export type Material = (typeof materials)[number];
