import type { Layer } from '../../../look';
import type { WorldMap } from '../../../map';

/** Loose straw on the roofs, hanging over their edges, so a hut has no straight lines. */
export function straw({ parts, position, index }: WorldMap, apart: number): Layer {
  const spots: number[] = [];
  const falls: number[] = [];
  for (const { material, first, count } of parts) {
    if (material !== 'roof') continue;
    for (let i = first; i < first + count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(n => [0, 1, 2].map(k => position[index[i + n] * 4 + k] / 8));
      const u = b.map((n, k) => n - a[k]);
      const v = c.map((n, k) => n - a[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const size = Math.hypot(...n);
      const [x, y, z] = n.map(k => k / size);
      if (y < 0.3) continue;
      // Down the roof. On a flat one, wherever the wind left it.
      const flat = Math.hypot(x, z);
      const fall = flat > 0.05 ? [x * y, -flat * flat, z * y].map(k => k / flat) : [0.8, 0, 0.6];
      const many = size / 2 / apart;
      for (let k = 0; k < Math.floor(many + Math.random()); k++) {
        let [s, t] = [Math.random(), Math.random()];
        if (s + t > 1) [s, t] = [1 - s, 1 - t];
        spots.push(...a.map((from, j) => from + u[j] * s + v[j] * t), Math.random());
        falls.push(...fall, Math.random());
      }
    }
  }
  const stalks = 6;
  const corners = new Float32Array(stalks * 6 * 3);
  for (let i = 0; i < stalks; i++)
    // prettier-ignore
    corners.set([-1, 0, i, 1, 0, i, 0.6, 0.7, i, -1, 0, i, 0.6, 0.7, i, 0, 1, i], i * 18);
  return {
    both: true,
    attributes: {
      aStalk: { data: corners, size: 3 },
      aSpot: { data: new Float32Array(spots), size: 4, each: 1 },
      aFall: { data: new Float32Array(falls), size: 4, each: 1 },
    },
    vertex: /* glsl */ `
in vec3 aStalk;
in vec4 aSpot, aFall;
out vec3 vPoint, vUp;
out vec2 vTone;
void main() {
  float own = hash(aSpot.wz * 91.0 + aStalk.z * 7.1), other = hash(aSpot.zw * 37.0 + aStalk.z * 3.3);
  vec3 down = aFall.xyz, across = normalize(cross(down, vec3(0, 1, 0)) + vec3(1e-4, 0, 0)), up = cross(across, down);
  if (up.y < 0.0) up = -up;
  float along = aStalk.y, tall = mix(13.0, 27.0, own);
  vec3 way = normalize(down + across * (other - 0.5) * 0.55 + up * (own - 0.35) * 0.32);
  vec3 p = aSpot.xyz + up * (0.6 + own) + across * (other - 0.5) * 9.0;
  p += way * along * tall + across * aStalk.x * 0.55 * (1.2 - along);
  // Straw has weight, and what sticks out moves.
  p.y -= along * along * tall * 0.16 * own;
  p += wind(p) * along * along * 1.6;
  vPoint = p; vUp = up; vTone = vec2(own, along);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
    fragment: /* glsl */ `
in vec3 vPoint, vUp;
in vec2 vTone;
void main() {
  vec3 color = mix(vec3(0.26, 0.18, 0.08), vec3(0.66, 0.50, 0.25), vTone.x) * mix(0.45, 1.05, vTone.y);
  color = mix(color, vec3(0.33, 0.31, 0.24), smoothstep(0.45, 0.7, mottle(vPoint.xz * 0.05)) * 0.6);
  oColor = vec4(air(leaf(color, vPoint, normalize(vUp)), vPoint), 1.0);
}`,
  };
}
