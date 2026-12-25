export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Slow at both ends. For a `t` that is already between 0 and 1. */
export const soft = (t: number) => t * t * (3 - 2 * t);
/** The same for any `t`: 0 below 0, 1 above 1. */
export const ease = (t: number) => soft(clamp(t));
/** 0 until `from`, 1 from `to` on, and soft in between. */
export const smooth = (from: number, to: number, n: number) => ease((n - from) / (to - from));
/** Softer still at the ends, and quicker in the middle. */
export const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/** "Random" numbers that are the same on every visit. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth line through the points, `steps` to each stretch. */
export function through<P extends number[]>(points: P[], steps: number) {
  const line: P[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => points[clamp(i + k, 0, points.length - 1)]);
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      line.push(
        b.map(
          (_, k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)
        ) as P
      );
    }
  }
  line.push(points.at(-1)!);
  return line;
}
