import type { Kit } from '../../../look';
import { survey, type Ground, type WorldMap } from '../../../map';

export interface Land {
  position: Float32Array;
  normal: Float32Array;
  /** 0 is meadow, 255 is rock, and it goes over from one to the other. */
  rock: Uint8Array;
  index: Uint32Array;
  ground: Ground;
}

const fract = (n: number) => n - Math.floor(n);
const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const smooth = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const hash = (x: number, y: number, z: number) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1103515245);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number, z: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(0, 1, x - i), smooth(0, 1, y - j), smooth(0, 1, z - k)];
  const row = (b: number, c: number) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
const fbm = (x: number, y: number, z: number) =>
  noise(x, y, z) * 0.55 +
  noise(x * 2.1 + 9, y * 2.1, z * 2.1) * 0.3 +
  noise(x * 4.3, y * 4.3 + 5, z * 4.3) * 0.15;

const LAND = ['grass', 'cliff'];

/** Hands the page back for a moment whenever we have kept it for longer than half a frame. */
function breather(rest: () => Promise<void>) {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < 8) return;
    await rest();
    since = performance.now();
  };
}

/** Finds a corner that lies on an edge without being part of it. */
function seams(map: WorldMap, corner: (i: number) => number, points: number[]) {
  const key = (a: number, b: number) => a * 65536 + b;
  const edges = new Map<number, [number, number]>();
  for (const { material, first, count } of map.parts)
    if (LAND.includes(material))
      for (let i = first; i < first + count; i += 3)
        for (let k = 0; k < 3; k++) {
          const [a, b] = [corner(map.index[i + k]), corner(map.index[i + ((k + 1) % 3)])];
          if (!edges.delete(key(b, a))) edges.set(key(a, b), [a, b]);
        }
  const loose = [...new Set([...edges.values()].flat())];
  return (a: number, b: number) => {
    const [ax, ay, az] = [points[a * 3], points[a * 3 + 1], points[a * 3 + 2]];
    const [x, y, z] = [points[b * 3] - ax, points[b * 3 + 1] - ay, points[b * 3 + 2] - az];
    const size = x * x + y * y + z * z;
    return loose.find(n => {
      if (n === a || n === b) return false;
      const [px, py, pz] = [points[n * 3] - ax, points[n * 3 + 1] - ay, points[n * 3 + 2] - az];
      const t = (px * x + py * y + pz * z) / size;
      return (
        t > 0.001 && t < 0.999 && (px - x * t) ** 2 + (py - y * t) ** 2 + (pz - z * t) ** 2 < 0.09
      );
    });
  };
}

/** Loops of open edges at the very top of the map, small enough to be one rock. */
function rings(map: WorldMap, corner: (i: number) => number) {
  const next = new Map<number, number>();
  const at = new Map<number, number>();
  const high = map.high[1] * 8 - 4;
  for (const part of map.parts) {
    if (part.material !== 'cliff') continue;
    for (let i = part.first; i < part.first + part.count; i += 3)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [map.index[i + k], map.index[i + ((k + 1) % 3)]];
        if (map.position[a * 4 + 1] < high || map.position[b * 4 + 1] < high) continue;
        next.set(corner(a), corner(b));
        at.set(corner(a), a);
      }
  }
  const found: [number, number][][] = [];
  while (next.size) {
    const ring: [number, number][] = [];
    let [a] = next.keys();
    let [left, right, near, far] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let b = next.get(a); b !== undefined; b = next.get(a)) {
      next.delete(a);
      ring.push([a, b]);
      const i = at.get(a)! * 4;
      left = Math.min(left, map.position[i] / 8);
      right = Math.max(right, map.position[i] / 8);
      near = Math.min(near, map.position[i + 2] / 8);
      far = Math.max(far, map.position[i + 2] / 8);
      a = b;
    }
    if (ring.length > 2 && a === ring[0][0] && right - left < 900 && far - near < 900)
      found.push(ring);
  }
  return found;
}

/**
 * His ground and cliffs are a few hundred big flat triangles. This cuts them into small
 * ones, wears their edges round and pushes ledges out of the rock. Where people walk it
 * stays within a hand of the original, because that is what they stand on.
 * It takes a while, and someone may be walking around in 1998 meanwhile: `rest` lets them.
 */
export async function shapeLand(
  { map, rest: pause }: Kit,
  finest: number,
  dig = (_x: number, _z: number) => 0
): Promise<Land> {
  const rest = breather(pause);
  const points: number[] = [];
  const known = new Map<string, number>();
  const corner = (i: number) => {
    const at = [0, 1, 2].map(k => map.position[i * 4 + k] / 8);
    const key = at.join();
    let n = known.get(key);
    if (n === undefined) {
      known.set(key, (n = points.length / 3));
      points.push(...at);
    }
    return n;
  };

  // Edges are always split in the middle, so neighbours agree and no cracks open.
  const middles = new Map<number, number>();
  const middle = (a: number, b: number) => {
    const key = Math.min(a, b) * 4194304 + Math.max(a, b);
    let n = middles.get(key);
    if (n === undefined) {
      middles.set(key, (n = points.length / 3));
      for (let k = 0; k < 3; k++) points.push((points[a * 3 + k] + points[b * 3 + k]) / 2);
    }
    return n;
  };
  const length = (a: number, b: number) =>
    Math.hypot(
      points[a * 3] - points[b * 3],
      points[a * 3 + 1] - points[b * 3 + 1],
      points[a * 3 + 2] - points[b * 3 + 2]
    );
  const cut = (out: number[], a: number, b: number, c: number) => {
    const [ab, bc, ca] = [length(a, b), length(b, c), length(c, a)];
    const most = Math.max(ab, bc, ca);
    if (most <= finest) out.push(a, b, c);
    else if (most === ab) {
      const m = middle(a, b);
      cut(out, a, m, c);
      cut(out, m, b, c);
    } else if (most === bc) {
      const m = middle(b, c);
      cut(out, a, b, m);
      cut(out, a, m, c);
    } else {
      const m = middle(c, a);
      cut(out, a, b, m);
      cut(out, m, b, c);
    }
  };
  const between = seams(map, corner, points);
  /** Where a long edge meets two short ones, the long one is cut in two as well. */
  const mend = (out: number[], a: number, b: number, c: number) => {
    for (const [p, q, r] of [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ]) {
      const m = between(p, q);
      if (m === undefined) continue;
      mend(out, p, m, r);
      mend(out, m, q, r);
      return;
    }
    cut(out, a, b, c);
  };
  const lists: number[][] = [];
  for (const material of LAND) {
    const out: number[] = [];
    lists.push(out);
    // Rock that ran into his sky has no top: nobody could see it. Now they can.
    if (material === 'cliff')
      for (const ring of rings(map, corner)) {
        const top = points.length / 3;
        const middle = [0, 0, 0];
        for (const [a] of ring)
          for (let k = 0; k < 3; k++) middle[k] += points[a * 3 + k] / ring.length;
        points.push(middle[0], middle[1] + 90, middle[2]);
        for (const [a, b] of ring) cut(out, b, a, top);
      }
    for (const part of map.parts)
      if (part.material === material)
        for (let i = part.first; i < part.first + part.count; i += 3) {
          const [a, b, c] = [0, 1, 2].map(k => corner(map.index[i + k]));
          if (a !== b && b !== c && c !== a) mend(out, a, b, c);
          await rest();
        }
  }
  const meadow = lists[0].length;
  const index = new Uint32Array(meadow + lists[1].length);
  index.set(lists[0]);
  index.set(lists[1], meadow);

  const position = new Float32Array(points);
  const from = position.slice();
  const count = position.length / 3;
  const normal = new Float32Array(position.length);
  const stone = new Float32Array(count);
  const area = new Float32Array(count);
  const turn = new Float64Array(count);
  const near = new Float32Array(count);

  const face = () => {
    const p = position;
    normal.fill(0);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3;
      const b = index[i + 1] * 3;
      const c = index[i + 2] * 3;
      const ux = p[b] - p[a];
      const uy = p[b + 1] - p[a + 1];
      const uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a];
      const vy = p[c + 1] - p[a + 1];
      const vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) {
        const at = index[i + k] * 3;
        normal[at] += x;
        normal[at + 1] += y;
        normal[at + 2] += z;
      }
    }
    for (let i = 0; i < normal.length; i += 3) {
      const size = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
      for (let k = 0; k < 3; k++) normal[i + k] /= size;
    }
  };

  // Around an inner corner the neighbours form a ring, and what goes in comes out again.
  // Where it does not, the mesh ends, and there it must stay exactly where it was.
  const tag = (n: number) => fract(n * 0.754877666) + 1;
  for (let i = 0; i < index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [index[i + k], index[i + ((k + 1) % 3)], index[i + ((k + 2) % 3)]];
      turn[a] += tag(b) - tag(c);
      near[a] += 2;
      area[a] += 1;
      if (i >= meadow) stone[a] += 1;
    }
  const end = new Uint8Array(count);
  for (let n = 0; n < count; n++) {
    end[n] = Number(Math.abs(turn[n]) > 1e-9);
    stone[n] /= area[n];
  }

  const average = (values: Float32Array, size: number, amount: number, hold?: Uint8Array) => {
    const sum = new Float32Array(values.length);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * size, index[i + 1] * size, index[i + 2] * size];
      for (let k = 0; k < size; k++) {
        const all = values[a + k] + values[b + k] + values[c + k];
        sum[a + k] += all - values[a + k];
        sum[b + k] += all - values[b + k];
        sum[c + k] += all - values[c + k];
      }
    }
    for (let n = 0; n < count; n++)
      if (!hold?.[n])
        for (let k = 0; k < size; k++)
          values[n * size + k] = mix(values[n * size + k], sum[n * size + k] / near[n], amount);
  };
  face();
  await rest();
  const walk = new Float32Array(count);
  for (let n = 0; n < count; n++) walk[n] = smooth(0.45, 0.75, normal[n * 3 + 1]);
  const rounds = Math.round((9 * 18) / finest);
  for (let i = 0; i < rounds; i++) {
    average(position, 3, 0.6, end);
    await rest();
  }
  average(stone, 1, 0.5);
  average(stone, 1, 0.5);
  for (let n = 0; n < count; n++)
    for (let k = 0; k < 3; k++) {
      const most = mix(20, 6, walk[n]);
      const i = n * 3 + k;
      position[i] = from[i] + clamp(position[i] - from[i], -most, most);
    }
  face();
  await rest();

  for (let n = 0; n < count; n++) {
    if (n % 1024 === 0) await rest();
    // The walls around the map all end at one height. A skyline does not.
    const tall = smooth(190, 320, from[n * 3 + 1]) * stone[n];
    if (tall > 0) {
      const [x, z] = [from[n * 3], from[n * 3 + 2]];
      const peaks = fbm(x / 300, 1.5, z / 300) - 0.47;
      position[n * 3 + 1] += tall * (peaks * 330 + 40 * (fbm(x / 70, 7.5, z / 70) - 0.5));
    }
    if (end[n]) continue;
    const [x, y, z] = position.subarray(n * 3, n * 3 + 3);
    const [nx, ny, nz] = normal.subarray(n * 3, n * 3 + 3);
    const wall = stone[n] * (1 - smooth(0.5, 0.85, ny));
    if (wall > 0.01) {
      // Out of reach the rock may do what it likes. Down here a nose would bump into it.
      const free = smooth(80, 170, y - map.ground.at(x + nx * 44, z + nz * 44));
      const dip = y + 34 * noise(x / 330, 0.5, z / 330) + x * 0.05 - z * 0.03;
      let ledges = 0;
      for (const [high, part] of [
        [74, 0.62],
        [31, 0.38],
      ]) {
        const layer = Math.floor(dip / high);
        const up = dip / high - layer;
        const [here, next] = [hash(layer, high, 1), hash(layer + 1, high, 1)];
        ledges += part * mix(here, next, smooth(0.72, 1, up)) * (1 - 0.25 * up);
      }
      const lumps = fbm(x / 150, y / 210, z / 150) - 0.5;
      const out = mix(44, 74, free) * (ledges - 0.5) + mix(26, 64, free) * lumps * 1.6;
      const push = wall * clamp(out, mix(-26, -46, free), mix(8, 44, free));
      position[n * 3] += nx * push;
      position[n * 3 + 1] += ny * push * 0.5;
      position[n * 3 + 2] += nz * push;
    }
    const flat = smooth(0.4, 0.8, ny);
    position[n * 3 + 1] +=
      flat * ((fbm(x / 95, 3.5, z / 95) - 0.5) * 9 * (1 - 0.5 * stone[n]) - dig(x, z));
  }
  face();
  await rest();

  const eighths = new Int16Array(count * 4);
  for (let n = 0; n < count; n++)
    for (let k = 0; k < 3; k++) eighths[n * 4 + k] = Math.round(position[n * 3 + k] * 8);
  const ground = survey({
    ...map,
    position: eighths,
    index,
    parts: [
      { material: 'grass', first: 0, count: meadow },
      { material: 'cliff', first: meadow, count: index.length - meadow },
    ],
  });
  return { position, normal, rock: Uint8Array.from(stone, n => n * 255), index, ground };
}
