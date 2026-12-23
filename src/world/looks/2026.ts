import type { Extras, Kit, Look } from '../look';
import type { Part } from './2026/light/part';
import { bake } from './2026/light/bake';
import { grade } from './2026/light/grade';
import { shapeLand } from './2026/light/land';
import { light, shafts } from './2026/light/light';
import { landscape, matter } from './2026/light/matter';
import { sky } from './2026/light/sky';
import river from './2026/river';
import life from './2026/life';
import { straw } from './2026/light/straw';

const parts: Part[] = [river, life];
/** A phone gets the same evening with fewer brush strokes. */
const small = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 500;

/** The same place, 28 years on: a low sun, wind, grass and the river. */
export default {
  samples: small ? 2 : 4,
  pixels: small ? 1e6 : 2.1e6,
  hdr: true,
  blurs: true,
  shadow: 2048,
  hide: ['grass', 'cliff', ...parts.flatMap(part => part.hide ?? [])],
  shared: [
    small ? '#define SMALL' : '',
    river.river,
    sky,
    light,
    ...parts.map(part => part.shared ?? ''),
  ].join('\n'),
  sky: '',
  surface: matter,
  finish: grade,
  async setup(kit: Kit): Promise<Extras> {
    // The river works out its course the first time it is asked for anything.
    river.dig(0, 0);
    await kit.rest();
    const land = await shapeLand(kit, small ? 44 : 24, river.dig);
    const baked = await bake(kit, land);
    const here = { ...kit, map: { ...kit.map, ground: land.ground } };
    const extras: Extras[] = [];
    for (const part of parts) {
      await kit.rest();
      extras.push((await part.setup?.(here)) ?? {});
    }
    await kit.rest();
    return {
      layers: [
        {
          attributes: {
            aPoint: { data: land.position, size: 3 },
            aNormal: { data: land.normal, size: 3 },
            aRock: { data: land.rock, size: 1, unit: true },
          },
          index: land.index,
          casts: true,
          vertex: landscape.vertex,
          fragment: `${matter}${landscape.fragment}`,
        },
        straw(kit.map, small ? 90 : 26),
        ...extras.flatMap(({ layers = [] }) => layers),
        {
          kind: 'glass',
          blend: 'add',
          attributes: { aCorner: { data: new Int8Array([-1, -1, 3, -1, -1, 3]), size: 2 } },
          ...shafts,
        },
      ],
      textures: Object.assign(baked.textures, ...extras.map(({ textures }) => textures)),
      values: Object.assign(baked.values, ...extras.map(({ values }) => values)),
    };
  },
} satisfies Look;
