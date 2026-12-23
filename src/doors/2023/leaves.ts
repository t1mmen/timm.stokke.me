/**
 * The plants, painted once each. What a brush stroke looks like is up to the caller:
 * on the white page it's a green, in the jungle it's numbers for the light to work with.
 */

/** `shade` 0 dark to 1 bright, `side` -1 to 1 for which way that half of the leaf faces. */
export type Dye = (shade: number, side: number) => string;
type Pen = CanvasRenderingContext2D;

const wild = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** One blade in two halves, so a light from the side catches only one of them. */
function blade(
  pen: Pen,
  dye: Dye,
  { x, y, angle, long, wide, droop = 0, shade = 1, turn = 0 }: Blade
) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  const tipX = droop * long;
  for (const side of [-1, 1]) {
    const fill = pen.createLinearGradient(0, 0, tipX, -long);
    fill.addColorStop(0, dye(0.16 * shade, side * 0.8 + turn));
    fill.addColorStop(0.5, dye(0.55 * shade, side * 0.8 + turn));
    fill.addColorStop(1, dye(shade, side * 0.5 + turn));
    pen.fillStyle = fill;
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.bezierCurveTo(
      side * wide * 1.25,
      -long * 0.2,
      tipX * 0.45 + side * wide * 1.1,
      -long * 0.7,
      tipX,
      -long
    );
    pen.quadraticCurveTo(tipX * 0.15 - side * 0.0012, -long * 0.5, 0, 0);
    pen.fill();
  }
  pen.restore();
}
interface Blade {
  x: number;
  y: number;
  angle: number;
  long: number;
  wide: number;
  droop?: number;
  shade?: number;
  turn?: number;
}

function rib(pen: Pen, dye: Dye, at: (t: number) => [number, number], thick: number) {
  pen.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    pen.strokeStyle = dye(0.95 - i * 0.008, 0);
    pen.lineWidth = thick * (1 - i / 31);
    pen.beginPath();
    pen.moveTo(...at(i / 30));
    pen.lineTo(...at((i + 1) / 30));
    pen.stroke();
  }
}

/** Every plant stands on its stalk at 0,0 and ends near 0,-1. */
const plants: ((pen: Pen, dye: Dye) => void)[] = [
  function palm(pen, dye) {
    const at = (t: number): [number, number] => [Math.sin(t * 1.9) * 0.075, -t * 0.93];
    const pairs = 38;
    for (let i = pairs; i > 1; i--) {
      const t = i / pairs;
      const [x, y] = at(t);
      const long = 0.45 * (1 - t ** 2.6) * Math.min(1, 0.45 + t * 2.2) + 0.02;
      for (const side of [-1, 1])
        blade(pen, dye, {
          x,
          y,
          angle: side * (1.42 - t * 1.05) + t * 0.12,
          long: long * (0.9 + 0.16 * wild(i * 2 + side)),
          wide: 0.0155 * (1 - t * 0.45),
          droop: side * -0.16,
          shade: 0.7 + 0.3 * wild(i + side * 9),
          turn: side * 0.25,
        });
    }
    rib(pen, dye, at, 0.014);
  },
  function banana(pen, dye) {
    const at = (t: number): [number, number] => [Math.sin(t * 2.2) * 0.05, -t * 0.88];
    const wide = (t: number) => 0.21 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)) ** 0.62;
    const strips = 30;
    for (const side of [-1, 1])
      for (let i = 3; i < strips; i++) {
        const [x0, y0] = at(i / strips);
        const [x1, y1] = at((i + 1) / strips);
        const tear = wild(i * 3 + side) > 0.68 ? 0.022 : 0;
        const rise = 0.05 + 0.03 * wild(i + 40);
        const out0 = side * wide(i / strips);
        const out1 = side * wide((i + 1) / strips);
        const fill = pen.createLinearGradient(x0, y0, x0 + out0, y0 - rise);
        const tone = 0.82 + 0.18 * wild(i * 7 + side);
        fill.addColorStop(0, dye(0.3 * tone, side * 0.75));
        fill.addColorStop(0.6, dye(0.62 * tone, side * 0.45));
        fill.addColorStop(1, dye(0.95 * tone, side * 0.2));
        pen.fillStyle = fill;
        pen.beginPath();
        pen.moveTo(x0, y0 + 0.002);
        pen.quadraticCurveTo(x0 + out0 * 0.6, y0 - rise * 0.3, x0 + out0, y0 - rise);
        pen.lineTo(x1 + out1, y1 - rise + tear);
        pen.quadraticCurveTo(x1 + out1 * 0.6, y1 - rise * 0.3 + tear * 0.3, x1, y1);
        pen.fill();
      }
    const [x, y] = at(0.93);
    blade(pen, dye, { x, y, angle: 0.1, long: 0.12, wide: 0.06, shade: 0.9 });
    rib(pen, dye, at, 0.017);
  },
  function monstera(pen, dye) {
    const slits = 6;
    for (const side of [-1, 1]) {
      const fill = pen.createLinearGradient(0, -0.4, side * 0.44, -0.62);
      fill.addColorStop(0, dye(0.24, side * 0.7));
      fill.addColorStop(0.45, dye(0.62, side * 0.6));
      fill.addColorStop(1, dye(0.98, side * 0.3));
      pen.fillStyle = fill;
      pen.beginPath();
      pen.moveTo(0, -0.24);
      pen.bezierCurveTo(side * 0.1, -0.02, side * 0.46, -0.1, side * 0.47, -0.42);
      pen.bezierCurveTo(side * 0.47, -0.72, side * 0.2, -0.9, 0, -0.985);
      pen.fill();
      pen.globalCompositeOperation = 'source-atop';
      // Between the veins the light side of one rib meets the dark side of the next.
      for (let i = 0; i < slits; i++) {
        const y = -0.27 - i * 0.105;
        const vein = pen.createLinearGradient(0, y, 0, y - 0.075);
        vein.addColorStop(0, dye(0.95, side * 0.2));
        vein.addColorStop(0.25, dye(0.32, side * 0.8));
        vein.addColorStop(1, dye(0.7, side * 0.5));
        pen.fillStyle = vein;
        pen.globalAlpha = 0.45;
        pen.beginPath();
        pen.moveTo(0, y);
        pen.quadraticCurveTo(side * 0.2, y - 0.02, side * 0.4, y - 0.1 + i * 0.012);
        pen.quadraticCurveTo(side * 0.16, y - 0.06, 0, y - 0.07);
        pen.fill();
        pen.globalAlpha = 1;
      }
      pen.globalCompositeOperation = 'source-over';
    }
    pen.globalCompositeOperation = 'destination-out';
    for (const side of [-1, 1])
      for (let i = 0; i < slits; i++) {
        const y = -0.2 - i * 0.115;
        const from = 0.1 + 0.05 * wild(i + side);
        const lift = 0.03 + i * 0.02;
        pen.beginPath();
        pen.moveTo(side * from, y - 0.012);
        pen.quadraticCurveTo(side * 0.3, y - 0.045, side * 0.52, y - lift - 0.04);
        pen.lineTo(side * 0.52, y - lift + 0.022);
        pen.quadraticCurveTo(side * 0.28, y - 0.006, side * from, y - 0.012);
        pen.fill();
        if (i > 3) continue;
        pen.beginPath();
        pen.ellipse(side * 0.075, y - 0.075, 0.024, 0.009, side * -0.3, 0, 7);
        pen.fill();
      }
    pen.globalCompositeOperation = 'source-over';
    rib(pen, dye, t => [Math.sin(t * 2) * 0.004, -t * 0.96], 0.014);
  },
  function fern(pen, dye) {
    const at = (t: number): [number, number] => [Math.sin(t * 2.3) * 0.06, -t * 0.96];
    for (let i = 25; i > 1; i--) {
      const t = i / 25;
      const [x, y] = at(t);
      const long = 0.36 * (1 - t ** 1.5) * Math.min(1, 0.5 + t * 3) + 0.015;
      for (const side of [-1, 1]) {
        const angle = side * (1.5 - t * 0.75) + t * 0.1;
        const teeth = Math.max(3, Math.round(long * 46));
        for (let k = teeth; k >= 0; k--) {
          const u = k / teeth;
          const along = u * long;
          for (const edge of [-1, 1])
            blade(pen, dye, {
              x: x + Math.sin(angle) * along,
              y: y - Math.cos(angle) * along + u * u * long * 0.18,
              angle: angle + edge * (1.05 - u * 0.5),
              long: 0.056 * (1 - u ** 2 * 0.8) * (0.5 + long * 1.6),
              wide: 0.0105,
              shade: 0.62 + 0.38 * u,
              turn: side * 0.2,
            });
        }
      }
    }
    rib(pen, dye, at, 0.009);
  },
  function reeds(pen, dye) {
    for (let i = 0; i < 15; i++) {
      const spread = ((i * 7) % 15) / 7 - 1;
      blade(pen, dye, {
        x: spread * 0.03,
        y: 0,
        angle: spread * 0.42,
        long: 0.94 - Math.abs(spread) * 0.34 - 0.12 * wild(i),
        wide: 0.017 + 0.008 * wild(i + 3),
        droop: spread * 0.34,
        shade: 0.6 + 0.4 * wild(i + 11),
        turn: spread * 0.4,
      });
    }
  },
  function liana(pen, dye) {
    const at = (t: number): [number, number] => [
      Math.sin(t * 9) * 0.02 + Math.sin(t * 3) * 0.03,
      -t * 0.95,
    ];
    rib(pen, dye, at, 0.009);
    for (let i = 0; i < 27; i++) {
      const t = 0.03 + (i / 27) * 0.95;
      const [x, y] = at(t);
      const side = i % 2 ? 1 : -1;
      blade(pen, dye, {
        x,
        y,
        angle: side * (0.75 + 0.9 * wild(i)),
        long: 0.12 * (1.05 - t * 0.55) * (0.75 + 0.5 * wild(i + 60)),
        wide: 0.036 * (1.05 - t * 0.5),
        droop: side * 0.15,
        shade: 0.65 + 0.35 * wild(i + 20),
        turn: side * 0.3,
      });
    }
  },
  function trunk(pen, dye) {
    for (let i = 0; i < 60; i++) {
      const [x, y] = leanOf(i / 60);
      const wide = 0.026 - (i / 60) * 0.009;
      for (const side of [-1, 1]) {
        pen.fillStyle = dye(0.22 + 0.16 * wild(i), side * 0.9);
        pen.fillRect(side < 0 ? x - wide : x - 0.001, -y - 0.018, wide + 0.001, 0.0185);
      }
      pen.fillStyle = dye(0.14, 0);
      pen.fillRect(x - wide * 1.05, -y - 0.002, wide * 2.1, 0.003);
    }
  },
];
/** How a palm leans: where its trunk is, this far up. */
export const leanOf = (t: number): [x: number, y: number] => [0.1 * t * t, t * 0.97];
export const PALM = 0;
export const BANANA = 1;
export const MONSTERA = 2;
export const FERN = 3;
export const REEDS = 4;
export const LIANA = 5;
export const TRUNK = 6;
export const KINDS = plants.length;

/** A square picture of one plant, its stalk at the middle of the lower edge. */
export function paint(kind: number, size: number, dye: Dye) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  pen.translate(size / 2, size);
  pen.scale(size, size);
  plants[kind](pen, dye);
  return canvas;
}

/** Leaves for a white page, from a dark green to a bright one. */
export const greens =
  (dark: [number, number, number], bright: [number, number, number]): Dye =>
  (shade, side) => {
    const t = Math.min(1, Math.max(0, shade * 0.85 + side * 0.16));
    return `rgb(${dark.map((from, i) => Math.round(from + (bright[i] - from) * t)).join(' ')})`;
  };
