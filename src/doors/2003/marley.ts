/**
 * Marley, the way she was: dark over the eyes and ears, and white from the top of
 * her head, over her whole muzzle, down her chest. Drawn as one shape, whatever she does.
 * Up in the sky she is smooth. Down here she is made of the same pixels as everyone else.
 */
import { PIXEL } from './sprites';

export type Point = readonly [x: number, y: number];

/** How she stands right now, for whoever is drawing her. */
export interface Dog {
  /** Between her paws, in the window. */
  x: number;
  y: number;
  /** How large one unit of her is. She is 116 of them, from ears to paws. */
  unit: number;
  /** 0 sitting, 1 on her feet. */
  up: number;
  /** 1 to the right, -1 to the left, and through 0 when she turns. */
  facing: number;
  tilt: number;
  /** How far she has come, in radians of leg. */
  stride: number;
  /** 0 standing, 1 running. */
  pace: number;
  /** 1 while her eyes are shut. */
  blink: number;
  /** She has something in her mouth. */
  holds: boolean;
}

/** Nobody yet. */
export const STILL: Dog = {
  x: 0,
  y: 0,
  unit: 1,
  up: 0,
  facing: 1,
  tilt: 0,
  stride: 0,
  pace: 0,
  blink: 0,
  holds: false,
};
/** The middle of her is 0 and the ground is this. */
export const GROUND = 111;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Her neck, shoulders and seat, clockwise from under her left ear. Sitting, then standing. */
const TORSO: readonly (readonly [sit: Point, stand: Point])[] = [
  [
    [-20, 48],
    [8, 56],
  ],
  [
    [-29, 64],
    [-14, 57],
  ],
  [
    [-33, 79],
    [-32, 58],
  ],
  [
    [-31, 93],
    [-41, 70],
  ],
  [
    [-20, 101],
    [-34, 86],
  ],
  [
    [0, 99],
    [-8, 87],
  ],
  [
    [20, 101],
    [12, 94],
  ],
  [
    [31, 93],
    [31, 95],
  ],
  [
    [33, 79],
    [43, 81],
  ],
  [
    [29, 64],
    [46, 65],
  ],
  [
    [20, 48],
    [38, 50],
  ],
  [
    [0, 44],
    [22, 47],
  ],
];
interface Leg {
  hip: readonly [Point, Point];
  knee: readonly [Point, Point];
  paw: readonly [Point, Point];
  /** How thick at each of the three. */
  thick: readonly [Point, Point, Point];
  /** When in the stride it lifts. */
  phase: number;
  far: boolean;
}
const LEGS: Leg[] = [
  {
    hip: [
      [29, 89],
      [-22, 74],
    ],
    knee: [
      [34, 97],
      [-27, 91],
    ],
    paw: [
      [36, 106],
      [-21, 106],
    ],
    thick: [
      [12, 13],
      [10, 7],
      [5, 5],
    ],
    phase: Math.PI + 0.3,
    far: true,
  },
  {
    hip: [
      [16, 76],
      [31, 80],
    ],
    knee: [
      [16.5, 92],
      [33, 94],
    ],
    paw: [
      [16, 105],
      [34, 106],
    ],
    thick: [
      [9.5, 11],
      [7.5, 7],
      [5, 5.5],
    ],
    phase: 0.3,
    far: true,
  },
  {
    hip: [
      [-29, 89],
      [-29, 74],
    ],
    knee: [
      [-34, 97],
      [-36, 91],
    ],
    paw: [
      [-36, 106],
      [-31, 106],
    ],
    thick: [
      [12, 15],
      [10, 7.5],
      [5, 5.5],
    ],
    phase: 0,
    far: false,
  },
  {
    hip: [
      [-16, 76],
      [16, 80],
    ],
    knee: [
      [-16.5, 92],
      [17, 94],
    ],
    paw: [
      [-16, 105],
      [18, 106],
    ],
    thick: [
      [9.5, 12],
      [7.5, 7.5],
      [5, 6],
    ],
    phase: Math.PI,
    far: false,
  },
];

const HEAD = new Path2D(
  'M-32 24C-33 15-22 9-11 9Q0 7 11 9C22 9 33 15 32 24C39 31 40 42 36 49C34 60 18 63 0 63S-34 60-36 49C-40 42-39 31-32 24Z'
);
/** Her right one, from where it grows. The other is its mirror image. */
const EAR = new Path2D(
  'M13 14C17 5 27-3 37-3C48-3 51 7 46 17C43 24 39 29 34 33C26 31 17 24 13 14Z'
);
const EAR_IN = new Path2D(
  'M23 13C26 6 32 2 37.500 2C44 2 45.500 9 41.500 16C39 21 37 24 34 27C28 24 25 19 23 13Z'
);
const EAR_ROOT: Point = [26, 24];
/** One white shape, from the narrow stripe on top to both cheeks. */
const WHITE = new Path2D(
  'M-7 8Q0 6.500 7 8C8 14 7 20 11 26C22 28 30 38 29 49C28 59 16 62 0 62S-28 59-29 49C-30 38-22 28-11 26C-7 20-8 14-7 8Z'
);
const NOSE_SHAPE = new Path2D(
  'M0 30C5 28.500 9.500 31 9.500 34.500C9.500 38.500 4 40 0 40S-9.500 38.500-9.500 34.500C-9.500 31-5 28.500 0 30Z'
);
/** Both cheeks hang over it, and it still looks pleased. */
const MOUTH = new Path2D('M0 40V46C-3 51-10 53-17.500 49.500M0 46C3 51 10 53 17.500 49.500');
const TONGUE = new Path2D(
  'M-5 49.600C-5.500 57-3.500 60 0 60S5.500 57 5 49.600Q2 49.500 0 47Q-2 49.500-5 49.600Z'
);
/** Why she always looks like she is thinking about it. */
const WRINKLES = new Path2D('M-9 27Q0 21 9 27M-5 22Q0 19 5 22');
const FRECKLES: Point[] = [
  [-19, 41],
  [-15, 45],
  [-21, 46],
  [19, 41],
  [15, 45],
  [21, 46],
];
const EYE: Point = [21, 29];

/** Sitting, her face is over her paws. Standing, it is in front of them, and she looks at us. */
const NECK: Point = [0, 56];
const STAND = { x: 30, y: 9, size: 0.9 };

const FUR = '#454466';
const FUR_FAR = '#33335a';
const CREAM = '#efe2cf';
const CREAM_FAR = '#b9a8a6';
const DARK = '#12142e';
const RIM = '#ffe6bd';
const PINK = '#80637c';
const TONGUE_PINK = '#d98391';

/** Little-endian, the way a canvas keeps them. */
const packed = (hex: string) => {
  const rgb = parseInt(hex.slice(1), 16);
  return ((255 << 24) | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0;
};
const INKS = [FUR, FUR_FAR, CREAM, CREAM_FAR, DARK, PINK, TONGUE_PINK].map(packed);
/** The same sticker's edge as his: dark, then white. */
const EDGES = ['#17131a', '#ffffff'].map(packed);

/** How far a leg is lifted and carried, and how the rest of her goes with it. */
const carried = (dog: Dog, phase: number) => Math.cos(dog.stride + phase) * 11 * dog.pace * dog.up;
const lifted = (dog: Dog, phase: number) =>
  Math.max(0, Math.sin(dog.stride + phase)) * 10 * dog.pace * dog.up;
const bob = (dog: Dog, late = 0) => -Math.abs(Math.sin(dog.stride + late)) * 5 * dog.pace * dog.up;

/** From a place on her head or body to one in the window. */
function put(x: number, y: number, dog: Dog, into: { x: number; y: number }) {
  into.x = dog.x + x * mix(1, dog.facing || 0.01, dog.up) * dog.unit;
  into.y = dog.y + (y - GROUND) * dog.unit;
}
export function onHead([x, y]: Point, dog: Dog, into: { x: number; y: number }) {
  const [cos, sin] = [Math.cos(dog.tilt), Math.sin(dog.tilt)];
  const [dx, dy] = [x - NECK[0], y - NECK[1]];
  const size = mix(1, STAND.size, dog.up);
  put(
    (NECK[0] + dx * cos - dy * sin) * size + STAND.x * dog.up,
    (NECK[1] + dx * sin + dy * cos) * size + STAND.y * dog.up + bob(dog, 0.5),
    dog,
    into
  );
}
export function onBody(sit: Point, stand: Point, dog: Dog, into: { x: number; y: number }) {
  put(mix(sit[0], stand[0], dog.up), mix(sit[1], stand[1], dog.up) + bob(dog), dog, into);
}
/** The tip of one of her paws. */
export function onPaw(leg: number, sit: Point, dog: Dog, into: { x: number; y: number }) {
  const { paw, phase } = LEGS[leg];
  put(
    mix(sit[0], paw[1][0] + 3 + carried(dog, phase), dog.up),
    mix(sit[1], GROUND - 1 - lifted(dog, phase), dog.up),
    dog,
    into
  );
}

export function marley() {
  const smooth = document.createElement('canvas').getContext('2d')!;
  /** For her in pixels, which are looked at one by one. */
  const coarse = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  let ctx = smooth;
  let inPixels = false;
  const light = { x: 0, y: 0 };
  /** Room for all of her in any direction, in units. */
  const [HALF, OVER, UNDER] = [84, 134, 8];
  let sharp = 1;
  /** How she was last drawn. She sits still a lot, and then the picture will do. */
  const was: Dog = { ...STILL, unit: 0 };
  const torso = TORSO.map(() => [0, 0] as [number, number]);

  function body() {
    ctx.beginPath();
    const long = torso.length;
    for (let i = 0; i < long; i++) {
      const [z, a, b, c] = [
        torso[(i + long - 1) % long],
        torso[i],
        torso[(i + 1) % long],
        torso[(i + 2) % long],
      ];
      if (!i) ctx.moveTo(a[0], a[1]);
      ctx.bezierCurveTo(
        a[0] + (b[0] - z[0]) / 6,
        a[1] + (b[1] - z[1]) / 6,
        b[0] - (c[0] - a[0]) / 6,
        b[1] - (c[1] - a[1]) / 6,
        b[0],
        b[1]
      );
    }
  }
  /** Two rounds and what is between them. */
  function bone(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const lean = Math.acos(Math.max(-1, Math.min(1, (r0 - r1) / Math.hypot(x1 - x0, y1 - y0))));
    ctx.arc(x0, y0, r0, angle + lean, angle - lean);
    ctx.arc(x1, y1, r1, angle - lean, angle + lean);
    ctx.closePath();
  }
  function leg({ hip, knee, paw, thick, phase }: Leg, dog: Dog) {
    const { up } = dog;
    const [dx, dy, sink] = [carried(dog, phase), lifted(dog, phase), bob(dog)];
    const hx = mix(hip[0][0], hip[1][0], up);
    const hy = mix(hip[0][1], hip[1][1], up) + sink;
    const kx = mix(knee[0][0], knee[1][0], up) + dx * 0.55 + dy * 0.25;
    const ky = mix(knee[0][1], knee[1][1], up) + sink * 0.5 - dy * 0.45;
    const px = mix(paw[0][0], paw[1][0], up) + dx;
    const py = mix(paw[0][1], paw[1][1], up) - dy;
    const [r0, r1, r2] = thick.map(([sit, stand]) => mix(sit, stand, up));
    ctx.beginPath();
    bone(hx, hy, r0, kx, ky, r1);
    ctx.moveTo(kx, ky);
    bone(kx, ky, r1, px, py, r2);
    const wide = mix(8.5, 7.5, up);
    ctx.moveTo(px + wide, py + 1);
    ctx.ellipse(px + 1.5 * up, py + 0.5, wide, 4.8, dy * -0.03, 0, 7);
  }
  function headSpace(dog: Dog) {
    const size = mix(1, STAND.size, dog.up);
    ctx.translate(STAND.x * dog.up, STAND.y * dog.up + bob(dog, 0.5));
    ctx.scale(size, size);
    ctx.translate(...NECK);
    ctx.rotate(dog.tilt);
    ctx.translate(-NECK[0], -NECK[1]);
  }
  /** Both ears, one after the other. They have their own idea of when to come down. */
  function ears(dog: Dog, draw: () => void) {
    const flap = Math.sin(dog.stride * 2 - 1) * 0.12 * dog.pace * dog.up;
    for (const side of [1, -1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(...EAR_ROOT);
      ctx.rotate(flap);
      ctx.translate(-EAR_ROOT[0], -EAR_ROOT[1]);
      draw();
      ctx.restore();
    }
  }
  /** Everything there is of her, in one colour, or a little larger in one. */
  function silhouette(dog: Dog, fat: number) {
    const paint = (path?: Path2D) => {
      if (fat) path ? ctx.stroke(path) : ctx.stroke();
      if (path) ctx.fill(path);
      else ctx.fill();
    };
    ctx.lineWidth = fat;
    ctx.lineJoin = 'round';
    for (const it of LEGS) {
      if (!fat) ctx.fillStyle = it.far && dog.up ? shade(dog.up) : FUR;
      leg(it, dog);
      if (it.far) paint();
    }
    if (!fat) ctx.fillStyle = FUR;
    if (dog.up > 0.6) {
      // What there is of a tail.
      ctx.beginPath();
      const wag = Math.sin(dog.stride * 1.7) * 2.5 * dog.pace;
      const [[x0, y0], [x1, y1]] = [torso[2], torso[3]];
      ctx.ellipse((x0 + x1) / 2 - 2, (y0 + y1) / 2 - 1 + wag, 5.5, 4, 0.6, 0, 7);
      paint();
    }
    body();
    paint();
    for (const it of LEGS) {
      if (it.far) continue;
      leg(it, dog);
      paint();
    }
    ctx.save();
    headSpace(dog);
    ears(dog, () => paint(EAR));
    paint(HEAD);
    ctx.restore();
  }
  const shade = (up: number) => (up > 0.5 ? FUR_FAR : FUR);

  return {
    fit(unit: number, scale: number) {
      sharp = unit * scale;
      smooth.canvas.width = Math.ceil(HALF * 2 * sharp);
      smooth.canvas.height = Math.ceil((OVER + UNDER) * sharp);
      coarse.canvas.width = Math.ceil((HALF * 2 * unit) / PIXEL);
      coarse.canvas.height = Math.ceil(((OVER + UNDER) * unit) / PIXEL);
      was.unit = 0;
    },
    draw(onto: CanvasRenderingContext2D, dog: Dog, scale: number, alpha: number, pixels: boolean) {
      const { unit } = dog;
      const s = pixels ? unit / PIXEL : Math.min(sharp, unit * scale);
      if (pixels !== inPixels) was.unit = 0;
      inPixels = pixels;
      ctx = pixels ? coarse : smooth;
      const [w, h] = [Math.ceil(HALF * 2 * s), Math.ceil((OVER + UNDER) * s)];
      if (moved(dog)) {
        Object.assign(was, dog);
        paint(dog, s, w, h);
      }
      onto.globalAlpha = alpha;
      const k = unit / s;
      onto.imageSmoothingEnabled = !pixels;
      const [x, y] = [dog.x - HALF * unit, dog.y - OVER * unit];
      onto.drawImage(ctx.canvas, 0, 0, w, h, x, y, w * k, h * k);
      onto.imageSmoothingEnabled = true;
    },
  };

  function moved(dog: Dog) {
    for (const key in dog)
      if (key !== 'x' && key !== 'y' && dog[key as keyof Dog] !== was[key as keyof Dog]) {
        // Legs that stand still don't mind how far they have come.
        if (key !== 'stride' || dog.pace) return true;
      }
    return false;
  }

  function paint(dog: Dog, s: number, w: number, h: number) {
    const { up, unit, facing, blink } = dog;
    TORSO.forEach(([sit, stand], i) => {
      torso[i][0] = mix(sit[0], stand[0], up);
      torso[i][1] = mix(sit[1], stand[1], up) + bob(dog);
    });
    const place = () => {
      ctx.setTransform(s, 0, 0, s, HALF * s, (OVER - GROUND) * s);
      ctx.scale(mix(1, facing || 0.01, up), 1);
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w + 2, h + 2);
    place();
    // One line of light around all of her, never around a part.
    ctx.fillStyle = ctx.strokeStyle = RIM;
    // Thinner up there, where she is large.
    if (!inPixels) silhouette(dog, Math.max(1.2, 2.3 - unit * 0.3));
    silhouette(dog, 0);

    ctx.globalCompositeOperation = 'source-atop';
    if (unit > 1 && !inPixels) specks((unit - 1) / 2);
    ctx.fillStyle = CREAM;
    // Her chest, and four white socks.
    ctx.beginPath();
    const cx = mix(0, 39, up);
    const cy = mix(74, 74, up) + bob(dog);
    ctx.ellipse(cx, cy, mix(18, 12, up), mix(27, 22, up), mix(0, -0.15, up), 0, 7);
    ctx.fill();
    for (const { paw, phase, far } of LEGS) {
      ctx.fillStyle = far && up > 0.5 ? CREAM_FAR : CREAM;
      ctx.beginPath();
      ctx.ellipse(
        mix(paw[0][0], paw[1][0] + 1.5, up) + carried(dog, phase),
        mix(paw[0][1], paw[1][1], up) - lifted(dog, phase) + 1,
        10,
        6,
        0,
        0,
        7
      );
      ctx.fill();
    }
    ctx.strokeStyle = DARK;
    ctx.lineCap = 'round';
    ctx.lineWidth = 1;
    ctx.globalAlpha = inPixels ? 0 : 0.35;
    ctx.beginPath();
    for (const { paw, phase } of LEGS) {
      const x = mix(paw[0][0], paw[1][0] + 3.5, up) + carried(dog, phase);
      const y = mix(paw[0][1], paw[1][1], up) - lifted(dog, phase);
      for (const toe of [-2.6, 2.6]) {
        ctx.moveTo(x + toe, y + 1);
        ctx.lineTo(x + toe, y + 3.8);
      }
    }
    ctx.stroke();
    if (up < 1) {
      // Where one front leg ends and the rest of her begins.
      ctx.globalAlpha = 0.32 * (1 - up);
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(side * 23.5, 80);
        ctx.quadraticCurveTo(side * 22, 90, side * 23, 99);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    headSpace(dog);
    // Her head throws a little shade on her chest.
    ctx.save();
    ctx.translate(0, 6);
    ctx.globalAlpha = inPixels ? 1 : 0.3;
    ctx.fillStyle = inPixels ? FUR_FAR : DARK;
    ctx.fill(HEAD);
    ctx.restore();
    ctx.fillStyle = FUR;
    ears(dog, () => ctx.fill(EAR));
    ctx.fillStyle = PINK;
    ears(dog, () => ctx.fill(EAR_IN));
    ctx.fillStyle = FUR;
    ctx.fill(HEAD);
    if (unit > 1 && !inPixels) specks((unit - 1) / 2);
    ctx.fillStyle = CREAM;
    ctx.fill(WHITE);
    face(dog);
    ctx.restore();
    if (inPixels) {
      harden(w, h);
      if (blink < 0.5) lights(dog);
    }

    // The last of the sun, from below. It is for whoever is up there.
    const high = inPixels ? Math.min(1, Math.max(0, unit - 1) / 1.5) : 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sun = ctx.createLinearGradient(0, h * 0.35, 0, h);
    sun.addColorStop(0, 'rgb(255 150 90 / 0)');
    sun.addColorStop(1, `rgb(255 150 90 / ${0.3 * high})`);
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
  }

  /** Every pixel is one colour or none, with the edge of a sticker around all of them. */
  function harden(w: number, h: number) {
    const image = ctx.getImageData(0, 0, w, h);
    const { data } = image;
    const dots = new Uint32Array(data.buffer);
    for (let i = 0; i < dots.length; i++) {
      const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
      if (a < 128) {
        dots[i] = 0;
        continue;
      }
      let least = Infinity;
      let ink = 0;
      for (const it of INKS) {
        const off =
          (r - (it & 255)) ** 2 + (g - ((it >> 8) & 255)) ** 2 + (b - ((it >> 16) & 255)) ** 2;
        if (off < least) [least, ink] = [off, it];
      }
      dots[i] = ink;
    }
    for (const edge of EDGES) {
      const by = (at: number) => !!dots[at] && dots[at] !== edge;
      for (let i = 0; i < dots.length; i++) {
        if (dots[i]) continue;
        const x = i % w;
        if ((x && by(i - 1)) || (x < w - 1 && by(i + 1)) || by(i - w) || by(i + w)) dots[i] = edge;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /** A light in each eye, a whole pixel of it, or she looks asleep. */
  function lights(dog: Dog) {
    const size = Math.max(1, Math.round((dog.unit * 2.6) / PIXEL));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#fff';
    for (const side of [-1, 1]) {
      onHead([side * EYE[0] + 1.5, EYE[1] - 2.5], dog, light);
      const x = (light.x - dog.x) / PIXEL + (HALF * dog.unit) / PIXEL;
      const y = (light.y - dog.y) / PIXEL + (OVER * dog.unit) / PIXEL;
      ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    }
  }

  /** What she is made of, up there. */
  function specks(alpha: number) {
    ctx.fillStyle = '#ffe9c8';
    for (let i = 0; i < 90; i++) {
      const x = ((i * 61.8034) % 104) - 52;
      const y = ((i * 37.7) % 116) - 4;
      ctx.globalAlpha = Math.min(1, alpha) * (0.12 + ((i * 7) % 10) * 0.05);
      ctx.beginPath();
      ctx.arc(x, y, 0.2 + ((i * 3) % 7) * 0.045, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function face({ blink, pace, up, holds }: Dog) {
    ctx.fillStyle = ctx.strokeStyle = DARK;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      if (blink > 0.5) {
        ctx.lineWidth = 1.6;
        ctx.arc(side * EYE[0], EYE[1] - 3, 5, 0.5, Math.PI - 0.5);
        ctx.stroke();
      } else {
        ctx.ellipse(side * EYE[0], EYE[1], 6, 6.2, 0, 0, 7);
        ctx.fill();
      }
    }
    const pant = holds ? 0 : pace * up;
    if (pant > 0.05) {
      ctx.save();
      ctx.translate(0, 48);
      ctx.scale(1, pant);
      ctx.translate(0, -48);
      ctx.fillStyle = TONGUE_PINK;
      ctx.fill(TONGUE);
      ctx.restore();
    }
    ctx.fillStyle = ctx.strokeStyle = DARK;
    if (!inPixels) {
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.3;
      ctx.stroke(WRINKLES);
      for (const [x, y] of FRECKLES) {
        ctx.beginPath();
        ctx.arc(x, y, 0.8, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.fill(NOSE_SHAPE);
    ctx.lineWidth = 1.5;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.8;
    ctx.stroke(MOUTH);
    ctx.globalAlpha = 1;
  }
}
