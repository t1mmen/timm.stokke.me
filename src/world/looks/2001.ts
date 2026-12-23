import type { Look } from '../look';
import { balls, spheres } from './2001/ball';
import { flare } from './2001/flare';

const mirror = /* glsl */ `
/** Thin lines every so many units, as wide as one pixel. */
float grid(vec2 p, float cell) {
  p /= cell;
  vec2 wide = max(abs(dFdx(p)), abs(dFdy(p))) + 1e-5;
  vec2 near = abs(fract(p - 0.5) - 0.5) / wide;
  return (1.0 - min(min(near.x, near.y), 1.0)) * smoothstep(0.6, 0.15, max(wide.x, wide.y));
}
/** What a mirror at p sees: treetops, sky, or the floor with its grid. */
vec3 mirrored(vec3 p, vec3 r) {
  float best = 1e5, pole = 1e5, off = 0.0, flat_ = dot(r.xz, r.xz);
  vec3 hit = vec3(0);
  for (int i = 0; i < 24; i++) {
    vec3 to = uBalls[i].xyz - p;
    float along = dot(to, r), miss = dot(to, to) - along * along, size = uBalls[i].w * uBalls[i].w;
    if (along > 30.0 && miss < size) {
      float at = along - sqrt(size - miss);
      if (at < best && at > 8.0) { best = at; hit = (p + r * at - uBalls[i].xyz) / uBalls[i].w; }
    }
    // Their trunks too, or the treetops would hang in the air.
    along = dot(to.xz, r.xz) / flat_;
    miss = dot(to.xz, to.xz) - along * along * flat_;
    if (along < 24.0 || miss > 144.0) continue;
    float y = r.y * along - to.y;
    if (y > -150.0 && y < 0.0 && along < min(best, pole)) { pole = along; off = max(miss, 0.0); }
  }
  if (pole < best) return mix(vec3(0.93), vec3(0.03, 0.08, 0.12), smoothstep(0.35, 0.6, fract(sqrt(off) / 12.0 + 0.15)));
  if (best < 1e5) {
    vec3 second = reflect(r, hit);
    return second.y > 0.0 ? sky(second) * 0.92 : mix(vec3(0.05, 0.10, 0.14), vec3(0.8), smoothstep(0.0, 0.9, -second.y));
  }
  if (r.y > 0.0) return sky(r);
  float far = (p.y + 200.0) / max(-r.y, 0.001);
  // The dark band under the horizon is what makes chrome look like chrome.
  vec3 ground_ = mix(vec3(0.02, 0.07, 0.11), vec3(0.90, 0.93, 0.95), smoothstep(0.0, 0.75, -r.y));
  return ground_ - grid(p.xz + r.xz * far, 32.0) * 0.35 * smoothstep(0.1, 0.5, -r.y);
}`;

/** Everything is chrome. The white room and the thin grid come from the page of that year. */
export default {
  samples: 4,
  pixels: 2_300_000,
  shadow: 2048,
  hide: ['leaves'],
  shared: /* glsl */ `
const vec3 BLUE = vec3(0.0, 0.40, 0.60);
uniform vec4 uBalls[24];`,
  sky: /* glsl */ `
vec3 sky(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 color = mix(vec3(0.99), vec3(0.36, 0.68, 0.84), smoothstep(0.03, 0.40, up));
  color = mix(color, BLUE * 0.75, smoothstep(0.35, 1.0, up));
  vec2 p = d.xz / (up + 0.3);
  color = mix(color, vec3(1), smoothstep(0.42, 0.75, fbm(p * 1.6 + 3.0)) * 0.75 * smoothstep(0.02, 0.2, up));
  float sun = max(dot(d, uSun), 0.0);
  return color + pow(sun, 700.0) * 3.0 + pow(sun, 40.0) * 0.35;
}`,
  surface: /* glsl */ `${mirror}
vec3 floorAt(vec3 p, float far) {
  vec3 color = mix(vec3(0.97), vec3(0.78, 0.86, 0.90), grid(p.xz, 32.0) * 0.9);
  color = mix(color, BLUE * 0.9, grid(p.xz, 256.0) * 0.55);
  return mix(color, vec3(1), smoothstep(600.0, 2600.0, far));
}
vec3 surface(Surface s) {
  vec3 view = normalize(s.position - uEye), n = s.normal;
  float sun = sunlight(s.position, n);
  if (s.material == GRASS) {
    vec3 color = floorAt(s.position, s.distance) * mix(vec3(0.50, 0.62, 0.70), vec3(1), 0.25 + 0.75 * sun * smoothstep(0.0, 0.3, dot(n, uSun)));
    vec3 r = reflect(view, n);
    float fresnel = 0.10 + 0.75 * pow(1.0 - max(-dot(view, n), 0.0), 4.0);
    return mix(color, mirrored(s.position, r), fresnel);
  }
  if (s.material == TRUNK) {
    // The trunks have eight sides. Look past that.
    float best = 1e9; vec2 middle = s.position.xz;
    for (int i = 0; i < 24; i++) { vec2 to = s.position.xz - uBalls[i].xz; float far = dot(to, to); if (far < best) { best = far; middle = uBalls[i].xz; } }
    n = normalize(vec3(s.position.x - middle.x, 0.0, s.position.z - middle.y));
  }
  vec3 p = s.position * 0.011;
  if (s.material == CLIFF) {
    vec3 swell = vec3(sin(p.y * 3.1 + sin(p.z * 1.7) * 1.6), sin(p.x * 2.3 + sin(p.z * 2.9) * 1.4), sin(p.y * 2.7 + sin(p.x * 1.9) * 1.6));
    n = normalize(n + swell * 0.20 + 0.10 * sin(p.zxy * 7.0 + swell * 2.0));
  }
  vec3 tint = s.material == CLIFF ? vec3(0.86, 0.93, 0.97) : s.material == TRUNK ? vec3(0.95) : vec3(0.30, 0.66, 0.84);
  vec3 r = reflect(view, n);
  vec3 color = mirrored(s.position, r) * tint * mix(0.62, 1.0, sun);
  color += pow(max(dot(r, uSun), 0.0), 60.0) * sun * 1.2;
  color = mix(color, vec3(1), pow(1.0 - max(-dot(view, n), 0.0), 5.0) * 0.5);
  return mix(color, vec3(0.99), smoothstep(900.0, 4200.0, s.distance) * 0.8);
}`,
  setup(kit) {
    return {
      values: { uBalls: spheres(kit.map, 1.45) },
      layers: [
        balls(
          kit,
          1.45,
          /* glsl */ `${mirror}
void main() {
  vec3 view = normalize(vAt - uEye), n = normalize(vNormal), r = reflect(view, n);
  vec3 color = mirrored(vAt, r) * vec3(0.93, 0.97, 1.0);
  color += pow(max(dot(r, uSun), 0.0), 120.0) * 2.0;
  oColor = vec4(mix(color, vec3(1), pow(1.0 - max(-dot(view, n), 0.0), 4.0) * 0.7), 1.0);
}`
        ),
        flare,
      ],
    };
  },
} satisfies Look;
