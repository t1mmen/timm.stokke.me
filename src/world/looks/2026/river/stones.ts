import type { Kit, Layer } from '../../../look';
import { matter } from '../light/matter';
import { dice, smooth } from '../../../../lib/math';
import { HIGH, LOW, river } from './course';

interface Stone {
  x: number;
  y: number;
  z: number;
  wide: number;
  high: number;
  seed: number;
}

/** Where you can cross without getting wet: five stones, a stride apart. */
// prettier-ignore
const crossing = [[557, 484], [581, 477], [605, 483], [629, 475], [652, 480]];

/** Stones where a river leaves them: along the banks, in the rapids, around the pool. */
export function stones({ map, small }: Kit): Stone[] {
  const random = dice(1998);
  const list: Stone[] = [];
  const { line, edge } = river();
  const put = (x: number, z: number, wide: number, high: number, level = LOW) => {
    // As low as the lowest ground under it, or it hangs over the bank.
    const reach = wide * 0.8;
    const ground = Math.min(
      map.ground.at(x, z),
      map.ground.at(x + reach, z),
      map.ground.at(x - reach, z),
      map.ground.at(x, z + reach),
      map.ground.at(x, z - reach)
    );
    // Nothing on a ledge or up a wall.
    const here = map.ground.at(x, z);
    if (Math.abs(ground - level) > 48 || Math.abs(here - level) > 48) return;
    list.push({
      x,
      y: Math.max(ground + high * 0.35, here - high * 0.35),
      z,
      wide,
      high,
      seed: random() * 60,
    });
  };
  crossing.forEach(([x, z], i) =>
    list.push({ x, y: LOW - 1, z, wide: 10.5 + (i % 2) * 1.5, high: 9, seed: i * 7.3 + 1 })
  );
  for (const [x, z, half, deep] of line) {
    const shallow = smooth(26, 12, deep);
    const amount = (small ? 1.2 : 3.2) + shallow * 4;
    for (let i = 0; i < amount; i++) {
      const turn = random() * Math.PI * 2;
      const lie = i % 3 === 0 && shallow > 0.3 ? random() * 0.8 : 0.86 + random() * 0.3;
      const [px, pz] = [x + Math.cos(turn) * half * lie, z + Math.sin(turn) * half * lie];
      const off = edge(px, pz);
      if (off > 12 || (off < -half * 0.5 && shallow < 0.3)) continue;
      if (Math.hypot(px - 604, pz - 480) < 38) continue;
      const wide = 3 + random() ** 3 * 13;
      put(px, pz, wide, wide * (0.5 + random() * 0.35));
    }
  }
  // Pieces of the cliff, round after 28 years under a waterfall.
  // prettier-ignore
  for (const [x, z, wide, high] of [
    [292, -792, 30, 30], [330, -812, 21, 17], [276, -672, 26, 24], [306, -660, 15, 13], [268, -702, 19, 22],
    [272, -772, 21, 25], [388, -782, 17, 12], [402, -668, 14, 10], [350, -806, 12, 9], [318, -748, 11, 12], [312, -722, 9, 9],
  ])
    put(x, z, wide, high);
  for (const [x, z, wide] of [
    [-96, -716, 11],
    [-90, -738, 8],
    [-62, -756, 7],
    [236, -760, 9],
    [246, -712, 10],
    [-74, -700, 9],
  ])
    // prettier-ignore
    put(x, z, wide, wide * 0.8, HIGH);
  return list;
}

/** A ball of triangles, each corner a direction. */
function ball(splits: number) {
  const g = (1 + Math.sqrt(5)) / 2;
  // prettier-ignore
  let faces = [
    0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11, 1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8,
    3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9, 4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1,
  ].map(i =>
    [[-1,g,0],[1,g,0],[-1,-g,0],[1,-g,0],[0,-1,g],[0,1,g],[0,-1,-g],[0,1,-g],[g,0,-1],[g,0,1],[-g,0,-1],[-g,0,1]][i]
  );
  const between = (a: number[], b: number[]) => a.map((n, k) => (n + b[k]) / 2);
  const round = (v: number[]) => v.map(n => n / Math.hypot(...v));
  faces = faces.map(round);
  for (let n = 0; n < splits; n++) {
    const out: number[][] = [];
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = faces.slice(i, i + 3);
      const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)].map(round);
      out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    faces = out;
  }
  return new Float32Array(faces.flat());
}

export const stoneLayer = (list: Stone[], small: boolean): Layer => ({
  casts: true,
  attributes: {
    aDirection: { data: ball(small ? 1 : 2), size: 3 },
    aStone: {
      data: new Float32Array(list.flatMap(s => [s.x, s.y, s.z, s.seed])),
      size: 4,
      each: 1,
    },
    aSize: { data: new Float32Array(list.flatMap(s => [s.wide, s.high])), size: 2, each: 1 },
  },
  vertex: /* glsl */ `
in vec3 aDirection;
in vec4 aStone;
in vec2 aSize;
out vec3 vPoint, vNormal;
vec3 worn(vec3 d) {
  vec3 q = d * 1.25 + aStone.w;
  float r = 0.78 + 0.34 * noise(q.xy + q.z * 0.7) + 0.16 * noise(q.zx * 2.3 + q.y * 1.9);
  // Rivers make them flat.
  vec3 p = d * r;
  p.y = p.y > 0.0 ? pow(p.y, 0.82) : p.y;
  float a = aStone.w * 5.0, c = cos(a), s = sin(a);
  p.x *= 1.22;
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) * aSize.xyx;
}
void main() {
  vec3 d = normalize(aDirection), side = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), up = cross(side, d);
  vec3 p = worn(d);
  vNormal = normalize(cross(worn(normalize(d + side * 0.12)) - p, worn(normalize(d + up * 0.12)) - p));
  if (dot(vNormal, p) < 0.0) vNormal = -vNormal;
  vPoint = p + aStone.xyz;
  gl_Position = uViewProjection * vec4(vPoint, 1.0);
}`,
  fragment: /* glsl */ `
${matter}
in vec3 vPoint, vNormal;
void main() {
  if (uShadowPass) { oColor = vec4(1); return; }
  vec3 p = vPoint, n = normalize(vNormal);
  Skin s = wrapped(ROCK, p / 58.0, n);
  float level = p.y > 0.0 ? ${HIGH}.0 : ${LOW}.0, above = p.y - level + (s.high - 0.5) * 3.0;
  vec3 color = s.color * mix(vec3(0.62, 0.70, 0.76), vec3(1.05, 0.98, 0.9), hash(floor(p.xz / 40.0)));
  // Moss where it is damp but never under water.
  float moss = smoothstep(0.45, 0.8, s.normal.y + (0.5 - s.high) * 0.5) * smoothstep(5.0, 9.0, above) * smoothstep(0.35, 0.6, noise(p.xz * 0.09));
  color = mix(color, turf(p.xz) * (0.5 + s.high), moss * 0.85);
  float wet = smoothstep(5.0, 1.0, above);
  color *= mix(1.0, 0.36, wet) * mix(0.4, 1.0, s.open);
  vec3 light = lit(color, p, s.normal) + color * SUN * glimmer(p, n);
  if (wet > 0.01) {
    vec3 view = normalize(p - uEye), skin = normalize(mix(s.normal, n, 0.6));
    float facing = max(dot(-view, skin), 0.0);
    // Under water nothing shines: that is the surface's job.
    light += wet * smoothstep(-1.0, 0.8, above) * (heaven(reflect(view, skin)) * (0.03 + 0.5 * pow(1.0 - facing, 5.0)) + SUN * pow(max(dot(skin, normalize(uSun - view)), 0.0), 90.0) * 1.2 * sunlight(p, n));
  }
  oColor = vec4(air(light, p), 1.0);
}`,
});

/** How far the feet go down here, in units under the ground of 1998. */
export function footing(list: Stone[]) {
  const map = river();
  // Only stones worth a step; the small ones are gravel.
  const big = list.filter(s => s.wide > 8);
  return (x: number, z: number) => {
    let floor = map.dig(x, z);
    if (floor < 0.5) return 0;
    if (x > 262 || z > -640)
      for (const s of big) {
        const off = Math.hypot(s.x - x, s.z - z) / s.wide;
        if (off > 1.25) continue;
        const top = -192 - (s.y + s.high * 0.72);
        floor = Math.min(floor, floor + (top - floor) * smooth(1.25, 0.8, off));
      }
    return floor;
  };
}
