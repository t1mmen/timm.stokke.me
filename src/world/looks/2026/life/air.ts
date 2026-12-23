import type { Kit, Layer } from '../../../look';
import { dice } from '../../../../lib/math';
import { alive } from './shared';

/** How big a thing at a distance is on the screen, for round points. */
const point = /* glsl */ `
float pixels(float size, float w) { return size * uSize.y * (uSize.x < uSize.y ? 1.01 : 1.46) * 0.5 / max(w, 1.0); }
/** Every speck keeps to its own spot in a box that travels with the eye. */
vec3 speck(vec3 seed, vec3 drift, vec3 box) { return uEye + mod(seed * box + drift - uEye, box) - box * 0.5; }
`;

/** Pollen in the sunbeams, and fireflies where no sunbeam comes. */
export function air({ small }: Kit): Layer[] {
  const roll = dice(88);
  const seeds = (count: number) => ({
    aSeed: { data: new Float32Array(count * 4).map(() => roll()), size: 4 as const },
  });
  return [
    {
      kind: 'glass',
      blend: 'add',
      mode: 'points',
      attributes: seeds(small ? 260 : 900),
      vertex: /* glsl */ `
${alive}${point}
in vec4 aSeed;
out vec4 vColor;
void main() {
  vec3 box = vec3(460, 260, 460);
  float t = uTime * uPace;
  vec3 drift = vec3(uWind.x, 0.10, uWind.y) * t * mix(9.0, 20.0, aSeed.w);
  vec3 p = speck(aSeed.xyz, drift, box);
  p += vec3(sin(t * 0.7 + aSeed.x * 40.0), sin(t * 0.53 + aSeed.y * 40.0), cos(t * 0.61 + aSeed.z * 40.0)) * 7.0;
  gl_Position = AWAY; gl_PointSize = 1.0;
  float low = p.y - ground(p.xz).x;
  if (low < 2.0) return;
  float far = distance(p, uEye), toSun = max(dot(normalize(p - uEye), uSun), 0.0);
  vec4 q = uViewProjection * vec4(p, 1.0);
  bool fluff = aSeed.w > 0.94;
  float want = pixels(fluff ? 1.7 : 0.55, q.w), got = max(want, 2.0);
  float bright = sunAt(p) * (want * want) / (got * got) * (0.12 + 1.5 * pow(toSun, 5.0));
  bright *= smoothstep(228.0, 150.0, far) * smoothstep(8.0, 30.0, far) * exp(-low / 170.0);
  // They turn, and catch the light for a moment.
  bright *= fluff ? 0.7 : 0.35 + 1.3 * pow(0.5 + 0.5 * sin(t * mix(1.5, 4.0, aSeed.x) + aSeed.y * 40.0), 4.0);
  if (bright < 0.003) return;
  vColor = vec4(SUN * 0.8, bright);
  gl_PointSize = min(got, 22.0);
  gl_Position = q;
}`,
      fragment: /* glsl */ `
in vec4 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  oColor = vec4(vColor.rgb, vColor.a * smoothstep(1.0, 0.35, r));
}`,
    },
    {
      kind: 'glass',
      blend: 'add',
      mode: 'points',
      attributes: seeds(small ? 160 : 420),
      vertex: /* glsl */ `
${alive}${point}
in vec4 aSeed;
out vec4 vColor;
void main() {
  float t = uTime * uPace, own = aSeed.w * 40.0;
  vec3 p = speck(aSeed.xyz, vec3(0), vec3(1100));
  p.xz += vec2(sin(t * 0.31 + own) + 0.5 * sin(t * 0.83 + own * 2.0), cos(t * 0.27 + own * 3.0) + 0.5 * cos(t * 0.71 + own)) * 26.0;
  gl_Position = AWAY; gl_PointSize = 1.0;
  if (river(p.xz) < -12.0) return;
  p.y = ground(p.xz).x + 9.0 + 48.0 * aSeed.y * aSeed.y + sin(t * 0.9 + own) * 5.0;
  // On for a moment, off for longer.
  float glow = pow(max(sin(t * mix(0.8, 1.5, aSeed.x) + own), 0.0), 2.5);
  float far = distance(p, uEye);
  glow *= smoothstep(540.0, 380.0, far) * smoothstep(12.0, 40.0, far);
  if (glow < 0.01) return;
  // Only in real shade, away from its edges.
  float sun = max(max(sunAt(p + vec3(0, 6, 0)), sunAt(p + vec3(34, 6, 0))), max(sunAt(p + vec3(-17, 6, 29)), sunAt(p + vec3(-17, 6, -29))));
  glow *= 1.0 - smoothstep(0.0, 0.4, sun);
  if (glow < 0.01) return;
  vec4 q = uViewProjection * vec4(p, 1.0);
  gl_PointSize = clamp(pixels(15.0, q.w), 6.0, 90.0);
  gl_Position = q;
  vColor = vec4(1.9, 2.5, 0.42, glow);
}`,
      fragment: /* glsl */ `
in vec4 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(0.17, 0.06, r), halo = pow(max(1.0 - r, 0.0), 3.0);
  oColor = vec4(vColor.rgb * (core * 4.0 + halo * 0.42), vColor.a);
}`,
    },
  ];
}
