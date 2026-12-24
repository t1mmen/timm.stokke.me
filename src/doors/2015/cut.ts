/**
 * The rock is paper: each wall is three cut-outs with a gap down the middle and some
 * water at the foot. Every point also knows where it would be on a plain square frame,
 * so the walls can start out flat and buckle.
 */
import { luck } from './pieces';

type Point = [x: number, y: number];
export const WALLS = 42;
export const ARCHES = 4;
const FAR = 2700;
const FLOOR = 1300;
/** Position on rock (2), on the frame (4), then how far in from the edge, how far to the next sheet, which sheet. */
export const STRIDE = 9;

/** A smooth line through the points, `steps` to each stretch. */
function through(points: Point[], steps: number) {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      k => points[Math.min(points.length - 1, Math.max(0, i + k))]
    );
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const at = (k: 0 | 1) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  out.push(points.at(-1)!);
  return out;
}

const SIDE = 9;
const RIM = 5;
const FINE = 6;
/** One side of one sheet, from its foot up the gap and then away along the top. */
function outline(seed: number, s: number, wide: number, half: number, arch: boolean) {
  const points: Point[] = [];
  const loose = Math.min(1.15, half / 340);
  for (let i = 0; i <= SIDE; i++) {
    // Two stretches of it are under water, so the foot is never seen.
    const up = (i - 2) / (SIDE - 2);
    const swell =
      Math.sin(up * 5.2 + seed * 2.1 + s) * 66 + (luck(seed * 31 + i * 7 + s) - 0.5) * 118;
    const lean = arch
      ? 130 * Math.sin(up * Math.PI) - half * 0.45 * up ** 4
      : 230 * Math.max(0, up) ** 1.6;
    points.push([
      s * Math.max(28, half + wide + lean * loose + swell * loose * (arch ? 0.35 : 1)),
      400 - up * (arch ? 860 : 1280) - wide * up * 0.6,
    ]);
  }
  const last = points.at(-1)!;
  if (!arch)
    for (let i = 1; i <= RIM; i++)
      points.push([
        last[0] + (s * FAR - last[0]) * (i / RIM),
        last[1] - 50 - luck(seed * 17 + i * 3 + s) * 300,
      ]);
  const line = through(points, FINE);
  line[0][1] = FLOOR;
  // Two halves of a vault, that meet at the top.
  const crown = -650 - wide * 0.8;
  if (arch)
    for (let i = 1; i <= RIM * FINE; i++) {
      const t = i / (RIM * FINE);
      line.push([last[0] * (1 - t ** 1.9) ** 0.75, last[1] + (crown - last[1]) * t]);
    }
  return line;
}

export interface Rock {
  data: Float32Array;
  index: Uint32Array;
  /** Where each wall's paper and its soft edge are in the index. */
  parts: { from: number; count: number; soft: number; softCount: number }[];
}

export function cutRock(halfOf: (wall: number) => number): Rock {
  const data: number[] = [];
  const index: number[] = [];
  const parts: Rock['parts'] = [];
  const put = (rock: Point, square: number[], e: number, gap: number, sheet: number) => {
    data.push(rock[0], rock[1], ...square, e, gap, sheet);
    return data.length / STRIDE - 1;
  };
  /** Rows of points side by side, stitched together. */
  const stitch = (rows: number[][]) => {
    for (let r = 0; r + 1 < rows.length; r++)
      for (let i = 0; i + 1 < rows[r].length; i++) {
        const [a, b, c, d] = [rows[r][i], rows[r][i + 1], rows[r + 1][i], rows[r + 1][i + 1]];
        index.push(a, b, c, c, b, d);
      }
  };
  const corner = SIDE * FINE;
  const end = corner + RIM * FINE;

  for (let wall = 0; wall < WALLS; wall++) {
    const arch = wall >= WALLS - ARCHES;
    const half = halfOf(wall);
    const from = index.length;
    const lines = [-1, 1].map(s =>
      [0, 1, 2].map(k =>
        outline(
          wall * 3.7 + k * 0.45,
          s,
          k * (58 + luck(wall + k) * 58) * Math.min(1, half / 300),
          half,
          arch
        )
      )
    );
    const softly: (() => void)[] = [];
    // Nearest first, so whatever it hides is never painted.
    for (const k of [2, 1, 0])
      [-1, 1].forEach((s, side) => {
        const line = lines[side][k];
        const next = lines[side][k + 1];
        const rim = 26 * k;
        const rows: number[][] = [[], [], [], [], []];
        line.forEach((at, i) => {
          const before = line[Math.max(0, i - 1)];
          const after = line[Math.min(end, i + 1)];
          const long = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
          // Straight into the paper from here. The halves of a vault share their last point.
          const n: Point =
            arch && i === end
              ? [0, -1]
              : [(-(after[1] - before[1]) / long) * s, ((after[0] - before[0]) / long) * s];
          const gap = next ? Math.hypot(next[i][0] - at[0], next[i][1] - at[1]) : 1e4;
          const up = Math.min(1, i / corner);
          const over = Math.max(0, (i - corner) / (end - corner));
          const upright = !over;
          /** The same point on a square frame, `off` in from its edge. */
          const square = (off: number) =>
            upright
              ? [s, s * (rim + off), 1 - 2 * up, (1 - up) * FLOOR - up * Math.min(rim + off, rim)]
              : [s * (1 - over), s * rim * (1 - over), -1, -rim - off];
          rows[0].push(put(at, square(0), 0, gap, k));
          rows[1].push(put([at[0] + n[0] * 60, at[1] + n[1] * 60], square(60), 60, gap, k));
          const out: Point = arch
            ? [
                s * FAR * (1 - over),
                upright
                  ? FLOOR - (FLOOR + 1150) * up
                  : -1150 - luck(wall + i) * 40 - Math.sin(over * 7 + wall) * 130,
              ]
            : [s * FAR, FLOOR + (line[end][1] - FLOOR) * Math.min(1, i / corner)];
          const far = upright
            ? [0, s * FAR, 0, FLOOR - (FLOOR + 2600) * up]
            : [0, s * FAR * (1 - over), 0, -2600];
          rows[2].push(put(out, far, 60 + Math.hypot(out[0] - at[0], out[1] - at[1]), gap, k));
          if (k) return;
          rows[3].push(put(at, square(0), 1, 0, 4));
          // Under a vault it stops where the other half's begins.
          const reach =
            arch && !upright && i < end ? Math.min(150, Math.abs(at[0] / (n[0] || 1))) : 150;
          rows[4].push(put([at[0] - n[0] * reach, at[1] - n[1] * reach], square(-150), 0, 0, 4));
        });
        stitch(rows.slice(0, 3));
        if (!k) softly.push(() => stitch(rows.slice(3)));
      });

    if (!arch) {
      const wave = through(
        Array.from({ length: 21 }, (_, i): Point => [
          -1500 + i * 150,
          322 + (i % 2 ? 13 : -13) + luck(wall * 9 + i) * 14,
        ]),
        4
      );
      stitch(
        [0, 60, 1000].map(deep =>
          wave.map(([x, y]) => put([x, y + deep], [0, x, 1, -34 + deep], deep, 1e4, 3))
        )
      );
    }
    const soft = index.length;
    softly.forEach(sew => sew());
    parts.push({ from, count: soft - from, soft, softCount: index.length - soft });
  }
  return { data: new Float32Array(data), index: new Uint32Array(index), parts };
}
