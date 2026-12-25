import type { Kit } from '../../../look';
import { CELL, HEIGHT, LOW, NORTH, river, WEST, WIDTH } from './course';
import { fall, spray } from './fall';
import { fish } from './fish';
import { lace } from './lace';
import { Ripples } from './ripples';
import { footing, stoneLayer, stones } from './stones';
import { water } from './water';

/** "Yeah, yeah, I know I should have added the river." Readme, August 1998. */
export default {
  /** GLSL for every shader of this look: `river` is negative in the water. */
  river: /* glsl */ `
uniform sampler2D uRiver, uLace;
/** Units to the water's edge, which way it flows (x and z), and how wild it is, 0 to 1. */
vec4 riverAt(vec2 xz) { return textureLod(uRiver, (xz - vec2(${WEST}, ${NORTH})) / vec2(${WIDTH * CELL}, ${HEIGHT * CELL}), 0.0); }
float river(vec2 xz) { return riverAt(xz).x; }
/** Sunlight thrown back up by the waves, crawling over whatever stands at the water. Times SUN, on top of its own light. */
float glimmer(vec3 p, vec3 n) {
  float up = p.y + ${-LOW}.0, off = river(p.xz);
  if (up < 0.0 || up > 110.0 || off > 45.0) return 0.0;
  vec2 q = p.xz * 0.011 + p.y * vec2(0.013, -0.009);
  float a = texture(uLace, q + uTime * vec2(0.020, 0.011)).a, b = texture(uLace, q.yx * 1.13 - uTime * vec2(0.013, 0.019)).a;
  float both = min(a, b);
  return both * both * both * 1.5 * (1.0 - up / 110.0) * smoothstep(45.0, 5.0, off) * clamp(0.75 - n.y, 0.0, 1.0);
}`,
  /** How deep the ground is cut away here, in units. Asked once for every corner of it. */
  dig: (x: number, z: number) => river().dig(x, z),
  async setup(kit: Kit) {
    const ripples = new Ripples(kit);
    const rocks = stones(kit);
    await kit.rest();
    const uLace = kit.texture(lace());
    await kit.rest();
    return {
      textures: {
        uRiver: kit.texture({
          from: river().cells,
          width: WIDTH,
          height: HEIGHT,
          format: 'rgba16f',
          clamp: true,
        }),
        uLace,
      },
      layers: [
        stoneLayer(rocks, kit.small),
        fish(kit, ripples),
        water(ripples, footing(rocks)),
        ...fall(kit),
        spray(kit, ripples),
      ],
    };
  },
};
