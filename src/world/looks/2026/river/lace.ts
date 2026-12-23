import { dice } from '../../../../lib/math';

const SIZE = 256;

/**
 * One tile of water for every purpose. Red and green: which way its small waves lean.
 * Blue: how high they are. Alpha: a net, dense where light gathers and foam collects.
 */
export function lace() {
  const random = dice(28);
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const turn = (Math.PI * 2) / SIZE;
  // Whole waves only, so the tile repeats without a seam.
  const waves = Array.from({ length: 22 }, () => {
    const angle = random() * Math.PI * 2;
    const often = 2 + random() ** 1.6 * 13;
    const [u, v] = [Math.round(Math.cos(angle) * often), Math.round(Math.sin(angle) * often)];
    const size = Math.max(1, Math.hypot(u, v));
    return { u, v, phase: random() * 7, high: 1 / size ** 1.15 };
  });
  const spots = Array.from({ length: 10 * 10 }, () => [random(), random()]);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      let [lx, ly, high] = [0, 0, 0];
      for (const { u, v, phase, high: a } of waves) {
        const at = (u * x + v * y) * turn + phase;
        const slope = Math.cos(at) * a;
        high += Math.sin(at) * a;
        lx += slope * u;
        ly += slope * v;
      }
      // Distance to the nearest spot against the second nearest: small on the walls between them.
      const [cx, cy] = [(x / SIZE) * 10, (y / SIZE) * 10];
      let [first, second] = [9, 9];
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const [col, row] = [Math.floor(cx) + i, Math.floor(cy) + j];
          const [sx, sy] = spots[((row + 10) % 10) * 10 + ((col + 10) % 10)];
          const far = Math.hypot(col + sx - cx, row + sy - cy);
          if (far < first) [first, second] = [far, first];
          else if (far < second) second = far;
        }
      const o = (y * SIZE + x) * 4;
      pixels[o] = 128 + Math.max(-127, Math.min(127, lx * 26));
      pixels[o + 1] = 128 + Math.max(-127, Math.min(127, ly * 26));
      pixels[o + 2] = 128 + Math.max(-127, Math.min(127, high * 46));
      pixels[o + 3] = 255 * Math.exp(-(second - first) * 3.6);
    }
  return { from: pixels, width: SIZE, height: SIZE, mips: true };
}
