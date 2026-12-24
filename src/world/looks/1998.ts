import type { Look } from '../look';
import { palette } from './1998/palette';
import { things } from './1998/things';
import { tiled, tiles } from './1998/paint';

/** No 3D card: 240 lines, 256 colours, hard texels and the light he waited 46 hours for. */
export default {
  lines: 240,
  shared: /* glsl */ `
${tiled}
uniform sampler2DArray uPalette;
vec3 printed(vec3 color) { return texelFetch(uPalette, ivec3(clamp(color, 0.0, 1.0) * 31.0 + 0.5), 0).rgb; }`,
  sky: /* glsl */ `
vec3 sky(vec3 d) {
  // Six pictures on the inside of a box, 160 pixels wide each.
  vec3 a = abs(d);
  d = normalize((floor(d / max(a.x, max(a.y, a.z)) * 80.0) + 0.5) / 80.0);
  vec2 around = normalize(d.xz + 1e-4);
  float peak = 0.01 + 0.26 * noise(around * 2.6 + 7.0) + 0.12 * noise(around * 8.0) + 0.05 * noise(around * 22.0);
  if (d.y < peak) {
    vec2 at = around * 16.0 + d.y * vec2(21.0, -17.0);
    float slope = noise(at) * 0.6 + noise(at * 2.7) * 0.4;
    float snow = step(peak - d.y, 0.03 + 0.14 * slope);
    float lit = step(0.5, slope) * 0.5 + 0.5;
    return printed(mix(vec3(0.27, 0.32, 0.40) * (0.45 + 0.55 * lit), vec3(0.88, 0.92, 0.96) * (0.45 + 0.5 * lit), snow));
  }
  vec2 p = d.xz / (d.y + 0.12);
  float cloud = smoothstep(0.42, 0.72, fbm(p * 1.4 + fbm(p * 0.7) * 1.2));
  vec3 blue = mix(vec3(0.50, 0.66, 0.78), vec3(0.17, 0.36, 0.56), smoothstep(0.0, 0.8, d.y));
  return printed(mix(blue, vec3(0.88, 0.90, 0.92) * (0.72 + 0.32 * fbm(p * 3.0)), cloud));
}`,
  surface: /* glsl */ `vec3 surface(Surface s) { return printed(tile(s).rgb * baked(s) * 2.1); }`,
  setup(kit) {
    return {
      textures: {
        uTiles: kit.texture({ from: tiles(), nearest: true, mips: true }),
        uPalette: kit.texture({ from: palette(), nearest: true }),
      },
      layers: things(
        kit,
        /* glsl */ `
void main() {
  vec3 color = vMade == 0 ? vec3(0.22, 0.23, 0.25) : vMade == 1 ? vec3(0.55, 0.55, 0.52) : vec3(0.36, 0.38, 0.18);
  oColor = vec4(printed(color * (0.75 + 0.6 * max(0.0, dot(normalize(vSide), uSun)) + 0.25 * vSide.y)), 1.0);
}`
      ),
    };
  },
} satisfies Look;
