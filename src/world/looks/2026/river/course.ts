/**
 * Where the river runs. He left the whole way open in 1998: the step in the cliff where
 * the plateau meets the grey rock, the gap between the rocks, the flat valley behind them.
 * All that was missing is the water.
 */

/** Middle of the stream: x, z, half its width, how deep it is. */
type Reach = [x: number, z: number, half: number, deep: number];

/** From the foot of the fall, past where you come in, to the lake under the tower. */
// prettier-ignore
const valley: Reach[] = [
  [338, -738, 78, 40], [440, -722, 56, 30], [590, -690, 44, 20], [735, -662, 44, 22], [826, -578, 45, 26],
  [800, -470, 45, 27], [690, -418, 42, 18], [566, -372, 42, 16], [490, -282, 42, 24], [428, -176, 42, 27],
  [402, -60, 40, 26], [446, 52, 42, 25], [560, 108, 42, 22], [650, 190, 43, 25], [656, 300, 42, 21],
  [610, 420, 47, 16], [604, 520, 50, 14], [716, 602, 46, 23], [900, 600, 45, 26], [1040, 578, 48, 20],
  [1160, 640, 52, 24], [1290, 740, 74, 30], [1430, 830, 148, 33], [1492, 950, 104, 30],
];
/** A short brook from a spring on the plateau to the edge. */
// prettier-ignore
const brook: Reach[] = [[-70, -724, 30, 18], [20, -738, 20, 12], [110, -748, 19, 12], [190, -738, 21, 12], [262, -735, 25, 10]];

/** How high the water stands, down here and up there. */
export const LOW = -199;
export const HIGH = 166;
/** The edge it falls over. */
export const lip = { x: 256, z: -735, half: 27 };

const FLOOR = -192;
/** His plateau leans to the north. The brook needs to know how much to take away. */
const plateau = (z: number) => 169 + (Math.min(-640, Math.max(-860, z)) + 780) * 0.4625;

// These trees were here first. In the water they get an island, next to it a bay.
// prettier-ignore
const trees = [
  [1580, 972], [1548, 636], [1332, 852], [1236, 1108], [492, -68], [708, -540], [436, -372], [716, 492], [756, 180],
];

const CELL = 8;
const [WEST, NORTH] = [-992, -1184];
const [WIDTH, HEIGHT] = [412, 296];
const REACH = 150;

export const smooth = (from: number, to: number, n: number) => {
  const t = Math.min(1, Math.max(0, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** The same numbers on every visit. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/** Catmull-Rom through the reaches, a point every few steps. */
function trace(reaches: Reach[]) {
  const line: number[][] = [];
  for (let i = 0; i < reaches.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      n => reaches[Math.min(reaches.length - 1, Math.max(0, i + n))]
    );
    for (let t = 0; t < 1; t += 1 / 8)
      line.push(
        b.map(
          (_, k) =>
            b[k] +
            ((c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - 3 * c[k] + d[k] - a[k]) * t ** 3) /
              2
        )
      );
  }
  line.push([...reaches[reaches.length - 1]]);
  return line;
}

export interface River {
  cell: number;
  width: number;
  height: number;
  west: number;
  north: number;
  /** Four a cell: units to the edge (negative in the water), flow along x and z, how wild it is. */
  cells: Float32Array;
  line: number[][];
  /** Units to the water's edge. */
  edge(x: number, z: number): number;
  /** Which way it pushes, and how hard, into `out`. */
  flow(x: number, z: number, out: Float32Array): void;
  dig(x: number, z: number): number;
}

/** Made at most once. The land is cut with it before anything is drawn. */
let made: River | undefined;
export const river = () => (made ??= survey());

function survey(): River {
  const count = WIDTH * HEIGHT;
  const edge = new Float32Array(count).fill(REACH);
  const deep = new Float32Array(count);
  const weight = new Float32Array(count);
  const push = new Float32Array(count * 2);
  const line = trace(valley);
  for (const path of [line, trace(brook)])
    for (let n = 1; n < path.length; n++) {
      const [ax, az, aw, ad] = path[n - 1];
      const [bx, bz, bw, bd] = path[n];
      const [sx, sz] = [bx - ax, bz - az];
      const size = Math.hypot(sx, sz) || 1;
      // The same water through a narrower gap goes faster.
      const speed = Math.min(1.5, 900 / (aw * ad + 60)) / size;
      const far = Math.max(aw, bw) + REACH;
      const [x0, x1] = [Math.min(ax, bx) - far, Math.max(ax, bx) + far];
      const [z0, z1] = [Math.min(az, bz) - far, Math.max(az, bz) + far];
      for (let j = Math.max(0, Math.floor((z0 - NORTH) / CELL)); j < HEIGHT; j++) {
        const z = NORTH + (j + 0.5) * CELL;
        if (z > z1) break;
        for (let i = Math.max(0, Math.floor((x0 - WEST) / CELL)); i < WIDTH; i++) {
          const x = WEST + (i + 0.5) * CELL;
          if (x > x1) break;
          const t = Math.min(1, Math.max(0, ((x - ax) * sx + (z - az) * sz) / (size * size)));
          const off = Math.hypot(x - ax - sx * t, z - az - sz * t);
          const cell = j * WIDTH + i;
          const here = off - (aw + (bw - aw) * t);
          if (here < edge[cell]) {
            edge[cell] = here;
            deep[cell] = ad + (bd - ad) * t;
          }
          const say = 1 / (1 + (off / 26) ** 2) ** 2;
          weight[cell] += say;
          push[cell * 2] += sx * speed * say;
          push[cell * 2 + 1] += sz * speed * say;
        }
      }
    }

  const cells = new Float32Array(count * 4);
  const cut = new Float32Array(count);
  for (let j = 0; j < HEIGHT; j++)
    for (let i = 0; i < WIDTH; i++) {
      const cell = j * WIDTH + i;
      if (edge[cell] >= REACH) {
        cells[cell * 4] = REACH;
        continue;
      }
      const [x, z] = [WEST + (i + 0.5) * CELL, NORTH + (j + 0.5) * CELL];
      const up = x < 300 && z < -640;
      // Banks that were drawn with a ruler look like it.
      const wobble =
        Math.sin(x * 0.031 + z * 0.012) * 4 +
        Math.sin(z * 0.043 - x * 0.021 + 2) * 4 +
        Math.sin(x * 0.083 + z * 0.071) * 2;
      let d = edge[cell] + wobble * (up ? 0.35 : 1);
      for (const [tx, tz] of trees) {
        const island = 38 - Math.hypot(x - tx, z - tz);
        if (island > d - 30) d = Math.log(Math.exp(d / 10) + Math.exp(island / 10)) * 10;
      }
      const inside = smooth(0, -30, d);
      cells[cell * 4] = d;
      for (const k of [0, 1])
        cells[cell * 4 + 1 + k] = (push[cell * 2 + k] / weight[cell]) * (0.25 + 0.75 * inside);
      const boil = 1 - smooth(30, 120, Math.hypot(x - 300, z + 738));
      cells[cell * 4 + 3] = up ? 0.35 : Math.max(smooth(23, 12, deep[cell]) * 0.75, boil);
      if (d > 40) continue;
      const bank = up ? Math.max(0, plateau(z) - HIGH) : FLOOR - LOW;
      cut[cell] = bank * smooth(up ? 40 : 20, 0, d) + deep[cell] * smooth(3, up ? -18 : -34, d);
    }

  const read = (from: Float32Array, size: number, k: number, x: number, z: number) => {
    const u = Math.min(WIDTH - 1.001, Math.max(0, (x - WEST) / CELL - 0.5));
    const v = Math.min(HEIGHT - 1.001, Math.max(0, (z - NORTH) / CELL - 0.5));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const n = (j * WIDTH + i) * size + k;
    const below = n + WIDTH * size;
    return (
      (from[n] * (1 - s) + from[n + size] * s) * (1 - t) +
      (from[below] * (1 - s) + from[below + size] * s) * t
    );
  };
  return {
    cell: CELL,
    width: WIDTH,
    height: HEIGHT,
    west: WEST,
    north: NORTH,
    cells,
    line,
    edge: (x, z) => read(cells, 4, 0, x, z),
    flow(x, z, out) {
      out[0] = read(cells, 4, 1, x, z);
      out[1] = read(cells, 4, 2, x, z);
    },
    dig: (x, z) => read(cut, 1, 0, x, z),
  };
}
