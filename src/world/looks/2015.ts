import type { Look } from '../look';
import { trees } from './2015/trees';

/** Flat design: paper cut-outs in the colours of the page, and everything made of triangles. */
export default {
  samples: 4,
  pixels: 3_400_000,
  shadow: 4096,
  hide: ['leaves'],
  shared: /* glsl */ `
const vec3 GREEN = vec3(0.18, 0.80, 0.25);
const vec3 TEAL = vec3(0.0, 0.52, 0.63);
const vec3 YELLOW = vec3(1.0, 0.86, 0.0);
const vec3 RED = vec3(1.0, 0.25, 0.21);
const vec3 HAZE = vec3(0.86, 0.96, 0.97);
/** Light comes in three flat steps. */
vec3 cut(vec3 color, float light, vec3 p) {
  vec3 shade = mix(color * vec3(0.42, 0.62, 0.78), TEAL, 0.22);
  vec3 lit = light > 0.62 ? mix(color, vec3(1), 0.14) : light > 0.3 ? color : light > 0.02 ? mix(shade, color, 0.55) : shade;
  return mix(lit, HAZE, smoothstep(300.0, 3800.0, distance(p, uEye)) * 0.85);
}`,
  sky: /* glsl */ `
/** Every other corner is a peak, the ones between are valleys. */
float corner_(float i, float peaks, float seed) {
  i = mod(i, peaks);
  return hash(vec2(i, seed)) * 0.45 + 0.5 * step(0.5, mod(i, 2.0));
}
float ridge(float turn, float peaks, float seed, out float side) {
  float at = turn * peaks, a = corner_(floor(at), peaks, seed), b = corner_(floor(at) + 1.0, peaks, seed);
  side = step(b, a);
  return mix(a, b, fract(at));
}
vec3 sky(vec3 d) {
  float turn = atan(d.z, d.x) / 6.28318 + 0.5, up = d.y;
  vec3 color = mix(HAZE, vec3(0.56, 0.86, 0.90), floor(clamp(up * 1.7, 0.0, 1.0) * 5.0) / 5.0);
  float off = acos(clamp(dot(d, uSun), -1.0, 1.0));
  color = mix(color, vec3(1), 0.35 * step(off, 0.25) + 0.35 * step(off, 0.17));
  if (off < 0.10) color = YELLOW;
  for (int i = 0; i < 9; i++) {
    float seed = float(i);
    float middle = fract(hash(vec2(seed, 1.0)) * 0.35 + seed / 9.0 + uTime * 0.0006 * uWind.z);
    vec2 at = vec2((fract(turn - middle + 0.5) - 0.5) * 6.28318, up - 0.26 - 0.34 * hash(vec2(seed, 2.0))) / (0.10 + 0.09 * hash(vec2(seed, 3.0)));
    float puff = min(min(length(at) - 0.55, length(at - vec2(0.62, -0.17)) - 0.38), min(length(at + vec2(0.64, 0.2)) - 0.35, length(at - vec2(1.05, -0.36)) - 0.2));
    if (puff < 0.0 && at.y > -0.5) color = at.y > -0.24 ? vec3(1) : vec3(0.88, 0.95, 0.97);
  }
  float side;
  float far = 0.06 + 0.24 * ridge(turn, 34.0, 5.0, side);
  if (up < far) color = up > far - 0.03 && up > 0.17 + 0.02 * abs(fract(turn * 170.0) - 0.5) ? mix(vec3(1), vec3(0.85, 0.93, 0.96), side) : mix(vec3(0.55, 0.80, 0.84), vec3(0.44, 0.71, 0.77), side);
  float near = 0.01 + 0.13 * ridge(turn, 46.0, 9.0, side);
  if (up < near) color = mix(vec3(0.40, 0.78, 0.62), vec3(0.30, 0.68, 0.56), side);
  return color;
}`,
  surface: /* glsl */ `
float beside(vec2 p, vec2 a, vec2 b) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
bool within(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec3 q = vec3(beside(p, a, b), beside(p, b, c), beside(p, c, a));
  return all(greaterThanEqual(q, vec3(0))) || all(lessThanEqual(q, vec3(0)));
}
vec2 post(vec2 i) { return i + 0.16 + 0.68 * vec2(hash(i), hash(i + 31.7)); }
/** Which crooked triangle p is in: a number of its own, 0…1. */
float facet(vec2 p) {
  vec2 i = floor(p);
  for (int k = 0; k < 9; k++) {
    // The likeliest one first.
    vec2 at = i + vec2(float[](0.0, -1.0, 0.0, -1.0, 1.0, 1.0, 0.0, 1.0, -1.0)[k], float[](0.0, 0.0, -1.0, -1.0, 0.0, -1.0, 1.0, 1.0, 1.0)[k]);
    vec2 a = post(at), b = post(at + vec2(1, 0)), c = post(at + vec2(0, 1)), d = post(at + 1.0);
    if (within(p, a, b, c)) return hash(at + 0.3);
    if (within(p, b, d, c)) return hash(at + 60.7);
  }
  return 0.5;
}
vec3 surface(Surface s) {
  vec3 color = vec3[](GREEN, vec3(0.97, 0.93, 0.84), vec3(0.42, 0.30, 0.38), GREEN, RED, vec3(0.98, 0.72, 0.36), vec3(0.62, 0.36, 0.38))[min(s.material, BEAM)];
  vec3 a = abs(s.normal);
  vec2 flat_ = a.y > 0.6 ? s.position.xz : a.x > a.z ? s.position.zy : s.position.xy;
  float tone = s.material <= CLIFF ? facet(flat_ / (s.material == GRASS ? 130.0 : 95.0)) - 0.5 : 0.0;
  if (s.material == GRASS) color = mix(color, tone > 0.0 ? vec3(0.55, 0.88, 0.20) : vec3(0.08, 0.70, 0.36), abs(tone) * 0.55);
  if (s.material == CLIFF) color = mix(color, tone > 0.0 ? vec3(1.0, 0.98, 0.93) : vec3(0.90, 0.80, 0.70), abs(tone) * 1.3);
  float shadow = smoothstep(0.4, 0.6, sunlight(s.position, s.normal));
  float light = (dot(s.normal, uSun) * 1.05 + tone * 0.22) * shadow;
  vec3 lit = cut(color, light, s.position);
  return light <= 0.02 ? lit * (1.0 + tone * 0.13) : lit;
}`,
  setup(kit) {
    return {
      layers: trees(
        kit,
        /* glsl */ `
void main() {
  if (uShadowPass) { oColor = vec4(0); return; }
  vec3 color = KIND == 1 ? vec3(0.0, 0.62, 0.52) : vDye < 0.4 ? YELLOW : vDye < 0.7 ? RED : vec3(0.62, 0.85, 0.12);
  vec3 n = normalize(vFace);
  float light = dot(n, uSun) * 0.75 + 0.18 + 0.12 * n.y;
  oColor = vec4(cut(color, light, vAt), 1.0);
}`
      ),
    };
  },
} satisfies Look;
