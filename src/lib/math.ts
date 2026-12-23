export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Slow at both ends. For a `t` that is already between 0 and 1. */
export const soft = (t: number) => t * t * (3 - 2 * t);
/** 0 until `from`, 1 from `to` on, and soft in between. */
export const smooth = (from: number, to: number, n: number) =>
  soft(clamp((n - from) / (to - from)));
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
