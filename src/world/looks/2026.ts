import { isSmall, type Extras, type Kit, type Look } from '../look';
import { bake } from './2026/light/bake';
import { grade } from './2026/light/grade';
import { shapeLand } from './2026/light/land';
import { light, shafts } from './2026/light/light';
import { landscape, matter } from './2026/light/matter';
import { sky } from './2026/light/sky';
import river from './2026/river';
import life from './2026/life';
import { straw } from './2026/light/straw';

const small = isSmall();

/** The same place, 28 years on: a low sun, wind, grass and the river. */
export default {
  samples: small ? 2 : 4,
  pixels: small ? 1e6 : 2.1e6,
  hdr: true,
  blurs: true,
  shadow: 2048,
  hide: ['grass', 'cliff', 'trunk', 'leaves'],
  shared: [small ? '#define SMALL' : '', river.river, sky, light].join('\n'),
  sky: '',
  surface: matter,
  finish: grade,
  async setup(kit: Kit): Promise<Extras> {
    // The river works out its course the first time it is asked for anything.
    river.dig(0, 0);
    await kit.rest();
    const land = await shapeLand(kit, small ? 44 : 24, river.dig);
    const baked = await bake(kit, land);
    // From here on `map.ground`, like `ground()` in GLSL, is the 2026 ground, dug and rounded.
    const here = { ...kit, map: { ...kit.map, ground: land.ground } };
    await kit.rest();
    const water = await river.setup(here);
    await kit.rest();
    const alive = await life(here);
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
        ...water.layers,
        ...alive,
        {
          kind: 'glass',
          blend: 'add',
          attributes: { aCorner: { data: new Int8Array([-1, -1, 3, -1, -1, 3]), size: 2 } },
          ...shafts,
        },
      ],
      textures: { ...baked.textures, ...water.textures },
      values: baked.values,
    };
  },
} satisfies Look;
