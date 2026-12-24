import type { Look } from '../look';
import { balls } from './2001/ball';

const dark = matchMedia('(prefers-color-scheme: dark)');

/** Black and white and nothing in between. It follows the visitor's light or dark mode. */
export default {
  samples: 4,
  pixels: 4_000_000,
  shadow: 4096,
  hide: ['leaves'],
  shared: /* glsl */ `
uniform float uDark;
/** Everything is said with two inks. finish() picks which is which. */
const float WHITE = 1.0;
const float BLACK = 0.0;`,
  sky: /* glsl */ `
vec3 sky(vec3 d) {
  float off = acos(clamp(dot(d, uSun), -1.0, 1.0));
  return vec3(smoothstep(-0.0012, 0.0012, off - 0.085));
}`,
  surface: /* glsl */ `
/** A thin line at every so many units of height, as on a good map. */
float contour(float y, float each) {
  y /= each;
  float wide = max(fwidth(y), 1e-5);
  return clamp(1.1 - abs(fract(y - 0.5) - 0.5) / wide, 0.0, 1.0) * smoothstep(0.35, 0.12, wide);
}
vec3 surface(Surface s) {
  float facing = dot(s.normal, uSun);
  float sun = smoothstep(0.42, 0.58, sunlight(s.position, s.normal)) * smoothstep(0.0, 0.02, facing);
  float lines = s.normal.y < 0.995 ? contour(s.position.y, s.material == GRASS ? 16.0 : 8.0) : 0.0;
  float near = smoothstep(2600.0, 200.0, s.distance);
  float tone = mix(BLACK, WHITE, sun);
  return vec3(mix(tone, 1.0 - tone, lines * near * (sun > 0.5 ? 0.30 : 0.55)));
}`,
  finish: /* glsl */ `
vec3 finish(vec2 uv, vec2 pixel) {
  vec3 color = texture(uScene, uv).rgb;
  // An edge is where the nearness bends: next to nothing on flat ground, a lot on a rim.
  vec2 o = uSize.zw * max(1.0, uSize.y / 900.0);
  float here = 1.0 - texture(uDepth, uv).r;
  float a = 1.0 - texture(uDepth, uv + vec2(o.x, 0)).r, b = 1.0 - texture(uDepth, uv - vec2(o.x, 0)).r;
  float c = 1.0 - texture(uDepth, uv + vec2(0, o.y)).r, d = 1.0 - texture(uDepth, uv - vec2(0, o.y)).r;
  float bend = (abs(a + b - 2.0 * here) + abs(c + d - 2.0 * here)) / max(here, 1e-6);
  float edge = smoothstep(0.010, 0.030, bend);
  // Where black already meets white, a line would only double it.
  vec4 around = vec4(
    texture(uScene, uv + vec2(o.x * 2.0, 0)).r, texture(uScene, uv - vec2(o.x * 2.0, 0)).r,
    texture(uScene, uv + vec2(0, o.y * 2.0)).r, texture(uScene, uv - vec2(0, o.y * 2.0)).r
  );
  vec2 most = max(around.xy, around.zw), least = min(around.xy, around.zw);
  edge *= 1.0 - smoothstep(0.6, 0.8, max(most.x, most.y) - min(least.x, least.y));
  float tone = mix(color.r, color.r > 0.5 ? 0.0 : 1.0, edge);
  vec3 light = mix(vec3(0.09), vec3(1.0), tone), night = mix(vec3(0.96), vec3(0.04), tone);
  return mix(light, night, uDark);
}`,
  setup(kit) {
    return {
      values: { uDark: () => Number(dark.matches) },
      layers: [
        balls(
          kit,
          1.2,
          /* glsl */ `
void main() {
  float facing = dot(normalize(vNormal), uSun);
  oColor = vec4(vec3(smoothstep(-fwidth(facing), fwidth(facing), facing - 0.05)), 1.0);
}`
        ),
      ],
    };
  },
} satisfies Look;
