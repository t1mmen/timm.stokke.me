import type { Look } from '../look';
import { boxes } from './2018/boxes';
import { notes } from './2018/notes';

/** @todo everything. Grey blocks with a ruler painted on, and notes about the rest. */
export default {
  samples: 4,
  pixels: 3_400_000,
  hide: ['leaves', 'trunk'],
  shared: /* glsl */ `const vec3 AIR = vec3(0.90);`,
  sky: /* glsl */ `vec3 sky(vec3 d) { return mix(AIR, vec3(0.82), smoothstep(0.0, 0.5, d.y)); }`,
  surface: /* glsl */ `${ruled()}
vec3 surface(Surface s) {
  vec3 dye = s.material == GRASS ? vec3(0.66) : s.material == CLIFF ? vec3(0.50) : vec3(0.80);
  return ruled(s.position, s.normal, dye);
}`,
  setup(kit) {
    return {
      layers: [
        ...boxes(
          kit,
          `${ruled()}\nvoid main() { oColor = vec4(ruled(vAt, normalize(vSide), vec3(0.86)), 1.0); }`
        ),
        ...notes(kit),
      ],
    };
  },
} satisfies Look;

/** Squares of 64 units with a finer line every 16, and a cross where four of them meet. */
function ruled() {
  return /* glsl */ `
float line(vec2 p, float wide) {
  vec2 each = max(fwidth(p), vec2(1e-5)), near = abs(fract(p - 0.5) - 0.5) / each;
  return clamp(wide - min(near.x, near.y), 0.0, 1.0) * smoothstep(0.35, 0.08, max(each.x, each.y));
}
vec3 ruled(vec3 at, vec3 n, vec3 dye) {
  vec3 a = abs(n);
  vec2 p = a.y > 0.7 ? at.xz : a.x > a.z ? at.zy : at.xy;
  float far = distance(at, uEye);
  vec2 box = floor(p / 64.0);
  float even = mod(box.x + box.y, 2.0);
  float calm_ = smoothstep(2200.0, 500.0, far);
  vec3 color = dye * (1.0 + (even - 0.5) * 0.14 * calm_);
  color = mix(color, color * 0.88, line(p / 16.0, 1.0) * 0.7);
  color = mix(color, vec3(0.97), line(p / 64.0, 1.4) * 0.75);
  vec2 cross_ = abs(fract(p / 256.0 - 0.5) - 0.5) * 256.0;
  if (min(cross_.x, cross_.y) < 1.2 && max(cross_.x, cross_.y) < 10.0) color = mix(color, vec3(0.2), calm_);
  // Only a lamp above the shoulder: shadows are on the list too.
  float light = 0.74 + 0.30 * n.y + 0.16 * dot(n, uSun);
  return mix(color * light * 1.12, AIR, smoothstep(300.0, 3600.0, far));
}`;
}
