/**
 * The way through the canyon: how it winds, twists, narrows and drops.
 * Same axes as CSS, so x is right, y is down and z comes toward you.
 */

/** The eye is this far from the flat page, and starts there. */
export const EYE = 1100;
/** Where the last photo hangs, and how far from it the flight stops. */
export const PICTURE = 17200;
export const STOP = 1480;
export const WAY = PICTURE - STOP;
/** Before this the canyon is squeezed, and after it the ground is gone. */
export const EDGE = 10100;
/** In the middle of the narrow part, across the gap. */
export const FRUIT = 7850;

/** Along the way: heading, downward pitch and twist in degrees, and half the width of the gap. */
const KEYS: [at: number, yaw: number, pitch: number, twist: number, half: number][] = [
  [0, 0, 0, 0, 400],
  [1100, 0, 0, 0, 370],
  [2500, 24, -3, 7, 350],
  [4100, -22, 3, -9, 350],
  [5500, 8, 0, 4, 410],
  [6250, 6, 0, 8, 410],
  [7050, 0, 0, 48, 165],
  [7800, -10, 2, 30, 330],
  [8500, 4, 0, -46, 150],
  [9300, 10, -5, 0, 560],
  [10000, 0, 2, 0, 560],
  [11000, -6, 70, 0, 470],
  [13000, 10, 66, 24, 430],
  [14300, 0, 0, 0, 400],
  [15000, -9, -2, -5, 385],
  // From where it stops it is straight on to the picture.
  [15700, 0, 0, 0, 370],
  [16700, 0, 0, 0, 350],
  [PICTURE + 1500, 0, 0, 0, 350],
];

const STEP = 20;
const COUNT = Math.ceil((PICTURE + 1500) / STEP) + 1;
/** Twelve numbers a step: right, down, back and the place itself. */
const table = new Float32Array(COUNT * 12);
const halves = new Float32Array(COUNT);

function key(s: number, field: 1 | 2 | 3 | 4) {
  const i = Math.max(
    1,
    KEYS.findIndex(([at]) => at >= s)
  );
  const [a, b] = [KEYS[i - 1], KEYS[i]];
  const t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0])));
  return a[field] + (b[field] - a[field]) * t * t * (3 - 2 * t);
}

/** Phones are narrow, so for them it winds a little less. */
export function lay(u: number) {
  const { sin, cos, PI } = Math;
  const wind = Math.min(1, 0.3 + 0.7 * u);
  let [x, y, z] = [0, 0, EYE];
  for (let i = 0; i < COUNT; i++) {
    const s = i * STEP;
    const yaw = (key(s, 1) * wind * PI) / 180;
    const pitch = (key(s, 2) * PI) / 180;
    const twist = (key(s, 3) * PI) / 180;
    const right = [cos(yaw), 0, sin(yaw)];
    const down = [-sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch)];
    const back = [-sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)];
    for (let k = 0; k < 3; k++) {
      table[i * 12 + k] = right[k] * cos(twist) + down[k] * sin(twist);
      table[i * 12 + 3 + k] = down[k] * cos(twist) - right[k] * sin(twist);
      table[i * 12 + 6 + k] = back[k];
    }
    table.set([x, y, z], i * 12 + 9);
    x -= back[0] * STEP;
    y -= back[1] * STEP;
    z -= back[2] * STEP;
    halves[i] = key(s, 4);
  }
}

/** Half the gap this far in. */
export const half = (s: number) => halves[Math.min(COUNT - 1, Math.max(0, Math.round(s / STEP)))];

/** The place and its axes this far in, written as a matrix. Straight on past either end. */
export function frameAt(out: Float32Array, s: number) {
  const n = Math.min(COUNT - 1.001, Math.max(0, s / STEP));
  const i = Math.floor(n);
  const t = n - i;
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 3; k++) {
      const a = table[i * 12 + row * 3 + k];
      out[row * 4 + k] = a + (table[i * 12 + 12 + row * 3 + k] - a) * t;
    }
    out[row * 4 + 3] = row === 3 ? 1 : 0;
  }
  const past = s - n * STEP;
  if (past) for (let k = 0; k < 3; k++) out[12 + k] -= out[8 + k] * past;
  return out;
}
