import type { Look } from '../look';
import { tiled, tiles } from './1998/paint';
import { crowns } from './2000/crowns';

/** Somebody found the bloom button. Low sun, shadows like knives, and everything glows. */
export default {
  samples: 4,
  hdr: true,
  blurs: true,
  past: 160,
  pixels: 2_000_000,
  shadow: 2048,
  sun: [0.8, 0.27, 0.53],
  hide: ['leaves'],
  shared: /* glsl */ `
${tiled}
const vec3 SUN = vec3(5.2, 2.5, 0.85);
const vec3 DUSK = vec3(0.48, 0.30, 0.62);
/** The air itself catches light, most of all looking into the sun. */
vec3 hazy(vec3 color, vec3 p) {
  vec3 to = p - uEye;
  float far = length(to), into = max(dot(to / far, uSun), 0.0);
  vec3 glow = mix(vec3(0.46, 0.22, 0.32), vec3(2.6, 1.15, 0.36), pow(into, 5.0));
  return mix(color, glow, 1.0 - exp(-far / 2300.0));
}`,
  sky: /* glsl */ `
vec3 sky(vec3 d) {
  float up = max(d.y, 0.0), into = max(dot(d, uSun), 0.0);
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSun.xz));
  vec3 color = mix(vec3(1.55, 0.72, 0.26), vec3(0.95, 0.30, 0.20), smoothstep(0.0, 0.14, up));
  color = mix(color, vec3(0.42, 0.14, 0.28), smoothstep(0.08, 0.30, up));
  color = mix(color, vec3(0.085, 0.07, 0.22), smoothstep(0.22, 0.55, up));
  color = mix(color, vec3(0.012, 0.022, 0.08), smoothstep(0.45, 1.0, up));
  color *= mix(0.45, 1.25, side);
  vec2 p = d.xz / (up + 0.16);
  float cloud = smoothstep(0.48, 0.78, fbm(vec2(atan(d.z, d.x) * 2.2 + up * 1.5, up * 13.0 + 0.8 * fbm(p)) + uTime * 0.01));
  color = mix(color, mix(vec3(0.55, 0.16, 0.24), vec3(3.4, 1.35, 0.42), pow(into, 2.0)) * (0.5 + side), cloud * smoothstep(0.02, 0.2, up) * 0.85);
  return color + vec3(30.0, 17.0, 7.0) * smoothstep(0.9975, 0.9985, into) + vec3(2.6, 1.0, 0.25) * pow(into, 24.0);
}`,
  surface: /* glsl */ `
vec3 surface(Surface s) {
  vec4 paint = tile(s);
  vec3 color = pow(paint.rgb, vec3(1.7)) * (s.material == GRASS ? 2.6 : 1.6);
  // One hard edge, no penumbra: that was the whole point of having shadows.
  float sun = smoothstep(0.42, 0.58, sunlight(s.position, s.normal));
  float facing = max(dot(s.normal, uSun), 0.0);
  vec3 view = normalize(uEye - s.position);
  float gloss = pow(max(dot(s.normal, normalize(view + uSun)), 0.0), 18.0) * paint.a;
  vec3 light = DUSK * (0.75 + 0.45 * s.normal.y) + SUN * sun * min(facing * 1.5 + 0.08, 1.0);
  light += baked(s) * vec3(0.10, 0.09, 0.16);
  return hazy(color * light + SUN * gloss * sun * 0.30, s.position);
}`,
  finish: /* glsl */ `
vec3 finish(vec2 uv, vec2 pixel) {
  vec3 color = texture(uScene, uv).rgb;
  vec3 near = textureLod(uScene, uv, 2.5).rgb, wide = textureLod(uScene, uv, 4.5).rgb, veil = textureLod(uScene, uv, 6.2).rgb;
  vec3 bloom = near * 0.30 + wide * 0.42 + veil * 0.40;
  color = color * 0.62 + bloom * bloom / (0.55 + bloom) * 1.05;
  color *= vec3(1.12, 1.0, 0.94);
  color = 1.0 - exp(-color * 1.35);
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.35);
  float edge = length(uv - 0.5);
  return pow(color, vec3(0.80)) * (1.0 - 0.45 * edge * edge) + (hash(pixel) - 0.5) / 128.0;
}`,
  setup(kit) {
    return {
      textures: { uTiles: kit.texture({ from: tiles(), mips: true }) },
      layers: [
        {
          ...crowns(
            kit,
            4,
            /* glsl */ `
void main() {
  vec4 leaf = texture(uTreetop, vUv);
  if (leaf.a < 0.45) discard;
  if (uShadowPass) { oColor = vec4(0); return; }
  vec3 n = normalize(vAt - vMiddle + vec3(0, 10, 0)), color = pow(leaf.rgb, vec3(1.7)) * vec3(2.3, 1.35, 1.2);
  float through = pow(max(dot(normalize(vAt - uEye), uSun), 0.0), 3.0);
  float sun = sunlight(vMiddle + n * 72.0, vec3(0));
  oColor = vec4(hazy(color * (DUSK * (1.0 + 0.5 * n.y) + SUN * sun * (max(dot(n, uSun), 0.0) + 0.9 * through)), vAt), 1.0);
}`
          ),
          casts: true,
        },
      ],
    };
  },
} satisfies Look;
