import { signs } from '../../../play/things';
import { matter } from '../light/matter';

/** Where people stand to read his signs, x and z. Nothing tall may grow there. */
export const readers = signs.map(({ at: [x, z], yaw }) => [
  x + Math.sin(yaw) * 26,
  z - Math.cos(yaw) * 26,
]);
/** The view he wakes up to: across the ford to the meadow behind it. */
export const ford = (x: number, z: number) => x > 440 && x < 705 && z > 435 && z < 565;
/** Where the fall comes down. Big leaves in the spray look cut off. */
export const pool = (x: number, z: number) => Math.hypot(x - 330, z + 735) < 150;

/** What everything alive has in common. Goes in front of our vertex shaders. */
export const alive = /* glsl */ `
uniform sampler2D uPlaces;
vec4 place() { return texelFetch(uPlaces, ivec2(gl_InstanceID, 0), 0); }

/** Life goes slower for whoever asked for less motion. */
#define uPace (uWind.w > 0.5 ? 0.3 : 1.0)

const vec4 AWAY = vec4(2, 2, 2, 1);

vec2 turned(vec2 v, float angle) { float c = cos(angle), s = sin(angle); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }

/**
 * Is there sun here? sunlight() looks sixteen times for every pixel. This looks three times
 * for every leaf, each somewhere else, and thousands of leaves make the soft edge together.
 */
float sunAt(vec3 p) {
  vec2 sway = (vec2(noise(p.xz * 0.012 + uTime * 0.45), noise(p.zx * 0.012 - uTime * 0.38 + 7.0)) - 0.5) * uWind.z * 9.0;
  float turn = hash(p.xz * 3.1 + p.y) * 6.283, sum = 0.0;
  for (float i = 0.0; i < 3.0; i++) {
    float a = turn + i * 2.4;
    // Across the sun's direction, so nothing ends up in front of its own shade.
    vec3 q = p + vec3(cos(a) * uSun.y, 0, sin(a) * uSun.y) * (2.0 + i * 2.5) + vec3(sway.x, 0, sway.y);
    vec3 at = (uSunMatrix * vec4(q, 1.0)).xyz * 0.5 + 0.5;
    sum += textureLod(uSunMap, vec3(at.xy, at.z - 0.0022), 0.0);
  }
  return sum / 3.0 * passing(p);
}

/**
 * A leaf in the light. Seen from the side the sun is on it is green and a little waxy, from
 * the other side it glows. leaf normal, the normal of the bush it belongs to, how much sun.
 */
vec3 foliage(vec3 color, vec3 p, vec3 n, vec3 bush, float sun, float open) {
  vec3 view = normalize(uEye - p);
  float s = dot(n, uSun), v = dot(n, view), toSun = max(dot(-view, uSun), 0.0);
  float broad = max(dot(bush, uSun) * 0.65 + 0.35, 0.0);
  float direct = abs(s) * 0.65 + 0.35;
  vec3 seen = s * v > 0.0
    ? color * 0.95 + vec3(0.10) * pow(max(dot(n * sign(s), normalize(view + uSun)), 0.0), 24.0)
    : color * vec3(1.30, 1.50, 0.34) * (0.72 + 1.25 * toSun * toSun * toSun);
  return color * ambient(p, bush) * open + SUN * sun * direct * mix(1.0, broad, 0.75) * seen;
}
${/float bare\(vec2 xz\) \{[^}]*\}/.exec(matter)![0]}
`;

/** Triangles with whatever each corner has to know. */
export class Shape {
  readonly numbers: number[] = [];
  readonly index: number[] = [];
  constructor(readonly sizes: Record<string, 1 | 2 | 3 | 4>) {}
  /** Adds a corner and says which one it is. */
  corner(...numbers: number[]) {
    return this.numbers.push(...numbers) / this.stride - 1;
  }
  face(...corners: number[]) {
    this.index.push(...corners);
  }
  get stride() {
    return Object.values(this.sizes).reduce((sum: number, size) => sum + size, 0);
  }
  /** Ready for a layer. Leave out the last so many triangles by drawing a smaller `count`. */
  get layer() {
    const { numbers, sizes, index, stride } = this;
    const count = numbers.length / stride;
    let from = 0;
    const attributes = Object.fromEntries(
      Object.entries(sizes).map(([name, size]) => {
        const data = new Float32Array(count * size);
        for (let i = 0; i < count; i++)
          for (let k = 0; k < size; k++) data[i * size + k] = numbers[i * stride + from + k];
        from += size;
        return [name, { data, size }];
      })
    );
    return { attributes, index: count > 65535 ? new Uint32Array(index) : new Uint16Array(index) };
  }
}

export type V = [number, number, number];
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: V): V => {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};
