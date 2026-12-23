import type { Look } from '../look';
import { tiled, tiles } from './1998/paint';
import { things } from './1998/things';
import { crowns } from './2000/crowns';

/** The first 3D card: everything smeared soft, 16 bits of colour, and fog to hide the end of the world. */
export default {
  lines: 480,
  soft: true,
  shared: /* glsl */ `
${tiled}
const vec3 FOG = vec3(0.36, 0.60, 0.74);
vec3 fogged(vec3 color, vec3 p) {
  // Thicker down in the valley.
  float thick = distance(p, uEye) * mix(1.0, 0.45, smoothstep(-100.0, 260.0, p.y));
  return mix(color, FOG, 1.0 - exp(-pow(thick / 900.0, 1.6)));
}`,
  sky: /* glsl */ `
vec3 sky(vec3 d) {
  vec2 p = d.xz / (max(d.y, 0.0) + 0.22);
  float cloud = smoothstep(0.35, 0.8, fbm(p * 1.1 + uTime * 0.012));
  vec3 color = mix(vec3(0.0, 0.36, 0.60), vec3(0.62, 0.80, 0.90), cloud * 0.75);
  return mix(FOG, color, smoothstep(0.02, 0.55, d.y));
}`,
  surface: /* glsl */ `
vec3 surface(Surface s) {
  vec3 color = tile(s).rgb * vec3(0.86, 1.0, 1.12);
  return fogged(color * (baked(s) * vec3(1.7, 1.8, 2.0) + vec3(0.02, 0.06, 0.09)), s.position);
}`,
  // 65 536 colours, and a pattern of dots to pretend there are more. The screen smears both.
  finish: /* glsl */ `
vec3 dithered(ivec2 p) {
  const int order[16] = int[](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  ivec2 q = p & 3;
  vec3 steps = vec3(31, 63, 31) * 0.6;
  return floor(texelFetch(uScene, p, 0).rgb * steps + (float(order[q.y * 4 + q.x]) + 0.5) / 16.0) / steps;
}
vec3 finish(vec2 uv, vec2 pixel) {
  vec2 p = uv * uSize.xy - 0.5, part = fract(p);
  ivec2 a = ivec2(floor(p));
  return mix(
    mix(dithered(a), dithered(a + ivec2(1, 0)), part.x),
    mix(dithered(a + ivec2(0, 1)), dithered(a + ivec2(1, 1)), part.x),
    part.y
  );
}`,
  setup(kit) {
    return {
      textures: { uTiles: kit.texture({ from: tiles(), mips: true }) },
      layers: [
        crowns(
          kit,
          2,
          /* glsl */ `
void main() {
  vec4 leaf = texture(uTreetop, vUv);
  if (leaf.a < 0.45) discard;
  oColor = vec4(fogged(leaf.rgb * vec3(0.8, 1.05, 1.15) * mix(0.6, 1.55, 1.0 - vUv.y), vAt), 1.0);
}`
        ),
        ...things(
          kit,
          /* glsl */ `
void main() {
  vec3 color = vMade == 0 ? vec3(0.25, 0.27, 0.30) : vMade == 1 ? vec3(0.75) : vec3(0.63, 0.20, 0.20);
  oColor = vec4(fogged(color * (0.7 + 0.8 * max(0.0, dot(normalize(vSide), uSun))), vAt), 1.0);
}`
        ),
        {
          // Everything worth picking up had to glow.
          kind: 'glass',
          blend: 'add',
          both: true,
          attributes: {
            aCorner: { data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 },
            aSpot: {
              data: new Float32Array(kit.map.things.flatMap(({ at }) => at)),
              size: 3,
              each: 1,
            },
          },
          mode: 'strip',
          vertex: /* glsl */ `
in vec2 aCorner;
in vec3 aSpot;
out vec2 vUv;
void main() {
  vUv = aCorner;
  vec4 at = uViewProjection * vec4(aSpot + vec3(0, 6, 0), 1.0);
  at.xy += aCorner * vec2(uSize.y * uSize.z, 1.0) * 95.0;
  gl_Position = at;
}`,
          fragment: /* glsl */ `
in vec2 vUv;
void main() {
  float glow = pow(max(0.0, 1.0 - length(vUv)), 2.2);
  oColor = vec4(vec3(0.85, 0.16, 0.12) * glow * (0.75 + 0.15 * sin(uTime * 3.0)), 1.0);
}`,
        },
      ],
    };
  },
  hide: ['leaves'],
} satisfies Look;
