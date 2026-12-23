import type { Part } from '../light/part';
import { river } from './course';
import { fall, spray } from './fall';
import { fish } from './fish';
import { lace } from './lace';
import { Ripples } from './ripples';
import { footing, stoneLayer, stones } from './stones';
import { water } from './water';

/** "Yeah, yeah, I know I should have added the river." Readme, August 1998. */
export default {
  river: /* glsl */ `
uniform sampler2D uRiver, uLace;
/** Units to the water's edge, which way it flows (x and z), and how wild it is, 0 to 1. */
vec4 riverAt(vec2 xz) { return textureLod(uRiver, (xz - vec2(-992, -1184)) / vec2(3296, 2368), 0.0); }
float river(vec2 xz) { return riverAt(xz).x; }
/** Sunlight thrown back up by the waves, crawling over whatever stands at the water. Times SUN, on top of its own light. */
float glimmer(vec3 p, vec3 n) {
  float up = p.y + 199.0, off = river(p.xz);
  if (up < 0.0 || up > 110.0 || off > 45.0) return 0.0;
  vec2 q = p.xz * 0.011 + p.y * vec2(0.013, -0.009);
  float a = texture(uLace, q + uTime * vec2(0.020, 0.011)).a, b = texture(uLace, q.yx * 1.13 - uTime * vec2(0.013, 0.019)).a;
  float both = min(a, b);
  return both * both * both * 1.5 * (1.0 - up / 110.0) * smoothstep(45.0, 5.0, off) * clamp(0.75 - n.y, 0.0, 1.0);
}`,
  dig: (x, z) => river().dig(x, z),
  async setup(kit) {
    const { cells, width, height } = river();
    const ripples = new Ripples(kit);
    const rocks = stones(kit);
    await kit.rest();
    const uLace = kit.texture(lace());
    await kit.rest();
    return {
      textures: {
        uRiver: kit.texture({ from: cells, width, height, format: 'rgba16f', clamp: true }),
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
} satisfies Part;
