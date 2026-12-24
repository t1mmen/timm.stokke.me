/** The end: evening comes down over the page, and the dots go up. This is where to. */
import { onBody, onHead, onPaw, type Dog, type Point } from './marley';

interface Spot {
  x: number;
  y: number;
}
type Place = (dog: Dog, into: Spot) => void;

const head =
  (x: number, y: number): Place =>
  (dog, into) =>
    onHead([x, y], dog, into);
const body =
  (sit: Point, stand: Point): Place =>
  (dog, into) =>
    onBody(sit, stand, dog, into);
const paw =
  (leg: number, x: number): Place =>
  (dog, into) =>
    onPaw(leg, [x, 109], dog, into);

/** Her stars. All of them sit on the edge of her, or of what is white, and stay there when she moves. */
const SPOTS: Place[] = [
  // Round her head, from the tip of one ear: 0 to 12.
  head(-48, 9),
  head(-37, -3),
  head(-14, 11),
  head(14, 11),
  head(37, -3),
  head(48, 9),
  head(35, 31),
  head(38, 43),
  head(27, 57),
  head(0, 63),
  head(-27, 57),
  head(-38, 43),
  head(-35, 31),
  // Down one side, along her paws and up the other: 13 to 25.
  body([30, 64], [46, 65]),
  body([33, 79], [43, 81]),
  body([41, 91], [31, 96]),
  paw(0, 44),
  paw(1, 24),
  paw(1, 12),
  body([0, 99], [-8, 87]),
  paw(3, -12),
  paw(3, -24),
  paw(2, -44),
  body([-41, 91], [-41, 71]),
  body([-33, 79], [-32, 58]),
  body([-30, 64], [-14, 57]),
  // The light in her eyes: 26 and 27.
  head(-18.8, 26.6),
  head(23.2, 26.6),
  // The white of her face: 28 to 31.
  head(-11, 24),
  head(11, 24),
  head(-29, 46),
  head(29, 46),
  // Her nose, and what she has in her mouth.
  head(0, 34),
];
/** The dot off his hat. */
export const NOSE = SPOTS.length - 1;
export const STARS = SPOTS.length;
const MOUTH = head(0, 50);

const HEAD_LINE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0];
const LINES = [
  HEAD_LINE,
  [8, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 10],
  [2, 28, 30, 10],
  [3, 29, 31, 8],
];
const OUTER = LINES.slice(0, 2);

/** The order the dots go up in: her ears first, then the rest of her face, then her paws. */
export const ORDER = [
  ...HEAD_LINE.slice(0, -1),
  26,
  27,
  28,
  29,
  30,
  31,
  ...SPOTS.map((_, i) => i).slice(13, 26),
];
/** This many and she has a face. */
export const FACE = 19;

export const starAt = (i: number, dog: Dog, into: Spot) => SPOTS[i](dog, into);
/** His dot, somewhere between where it is a nose and where it is a ball. */
export function ballAt(dog: Dog, held: number, into: Spot) {
  MOUTH(dog, into);
  const { x, y } = into;
  starAt(NOSE, dog, into);
  into.x += (x - into.x) * held;
  into.y += (y - into.y) * held;
}

/** From star to star, where both are lit. */
export function drawLines(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  lit: Float32Array,
  alpha: number,
  /** Too small to join up what is inside her face. */
  all = true
) {
  if (alpha < 0.01) return;
  for (const line of all ? LINES : OUTER)
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const both = Math.min(lit[a], lit[b]);
      if (both < 0.01) continue;
      ctx.globalAlpha = alpha * both;
      ctx.beginPath();
      ctx.moveTo(xs[a], ys[a]);
      ctx.lineTo(xs[b], ys[b]);
      ctx.stroke();
    }
}

const GLOW = 48;
/** One soft light, drawn once and stamped everywhere. */
export function glow(rgb: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GLOW;
  const ctx = canvas.getContext('2d')!;
  const half = GLOW / 2;
  const light = ctx.createRadialGradient(half, half, 0, half, half, half);
  light.addColorStop(0, `rgb(${rgb})`);
  light.addColorStop(0.18, `rgb(${rgb} / 0.4)`);
  light.addColorStop(1, `rgb(${rgb} / 0)`);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, GLOW, GLOW);
  return canvas;
}

/** The stars nobody fetched, a whole sky of them, drawn once. */
export function farStars(width: number, height: number, scale: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  // Pretend chance, so the sky is the same one every time.
  let seed = 2003;
  const chance = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < (width * height) / 4200; i++) {
    const [x, y, size] = [chance() * width, chance() ** 1.4 * height, chance()];
    ctx.globalAlpha = 0.2 + size * 0.5;
    ctx.fillStyle = chance() > 0.8 ? '#ffd9a8' : '#dfe6ff';
    ctx.beginPath();
    ctx.arc(x, y, 0.4 + size ** 4 * 0.9, 0, 7);
    ctx.fill();
  }
  return canvas;
}
