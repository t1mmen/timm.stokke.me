/**
 * Eleven ways to lay out one page in space. Each says where a piece goes and
 * where the camera is. The browser does the moving in between. The twelfth is a canyon.
 */
import type { Piece } from './pieces';

export interface Room3d {
  /** The part of the screen that is free, and how far the eye is from it. */
  W: number;
  H: number;
  eye: number;
  /** Phones are narrow. 1 is a laptop. */
  u: number;
  /** How far the page scrolls. */
  length: number;
  /** Where the green starts, or as low as it can be and still be seen. */
  brim: number;
  pieces: Piece[];
}

/** Where the camera is and which way it looks. `back` steps away from what it looks at. */
export interface View {
  x: number;
  y: number;
  z: number;
  back: number;
  pitch: number;
  yaw: number;
  roll: number;
  /** Near things slide this much more than far ones. */
  sx: number;
  sy: number;
}
export const FIELDS = ['x', 'y', 'z', 'back', 'pitch', 'yaw', 'roll', 'sx', 'sy'] as const;

export const NAMES = [
  'Flat design.',
  'Tasteful.',
  'Slightly less tasteful.',
  'Let the icons go.',
  'One scroll speed per letter.',
  'Also sideways.',
  'position: fixed, until now',
  'z-index: 9999',
  'Inspect element.',
  'There had to be a carousel.',
  'Scrolling down now goes forward.',
  'More parallax.',
];
export const TOP = 11;

const px = (n: number) => `${n.toFixed(1)}px`;
const turn = (n: number) => `${n.toFixed(2)}deg`;
const move = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) =>
  `translate3d(${px(x)},${px(y)},${px(z)}) rotateY(${turn(ry)}) rotateX(${turn(rx)}) rotateZ(${turn(rz)}) scale(${s.toFixed(3)})`;

const isRelief = (p: Piece) => p.kind === 'part' || p.kind === 'icon' || p.kind === 'letter';

// ── Poses ──────────────────────────────────────────────────────────────────

/** Bands in front and bands behind, alternating, the hero deepest. */
const BANDS: Record<string, number> = {
  intro: -420,
  skills: 70,
  tldr: 70,
  photos: -190,
  writing: 90,
  philosophy: -170,
  contact: -170,
  'about-line': -170,
};
export const isFront = (about: string) => BANDS[about] > 0;
/** The one that gets the z-index. */
export const isFruit = (p: Piece) => p.kind === 'card' && p.about === 'photos' && p.i === 2;

/** Where a letter sits along its own heading, and along all of them end to end. */
export interface Lettering {
  own: Map<Piece, number>;
  ring: Map<Piece, number>;
  around: number;
}
export function lettering(pieces: Piece[]): Lettering {
  const own = new Map<Piece, number>();
  const ring = new Map<Piece, number>();
  let around = 0;
  const letters = pieces.filter(p => p.kind === 'letter');
  for (let row = 0; row < 8; row++) {
    const line = letters.filter(p => p.row === row);
    let at = 0;
    line.forEach((p, i) => {
      if (i && p.el.parentElement !== line[i - 1].el.parentElement) at += p.h * 0.28;
      own.set(p, at + p.w / 2);
      at += p.w;
    });
    for (const p of line) {
      ring.set(p, around + own.get(p)!);
      own.set(p, own.get(p)! - at / 2);
    }
    if (line.length) around += at + line[0].h * 1.1;
  }
  return { own, ring, around };
}

export function pose(p: Piece, level: number, room: Room3d, text: Lettering): string {
  const { W, H, eye, u } = room;
  const { kind, about, i, luck } = p;
  // The same size on screen, only slower or faster. That is what made it tasteful.
  // And what is on the first screen starts out where it always was.
  const first = p.row < 2 && kind !== 'sheet' ? 1 : 0;
  const at = (z: number, x = 0, y = 0, ry = 0, rx = 0, rz = 0) =>
    move(x, y + ((first * (H / 2 - p.y)) / eye) * z, z, ry, rx, rz, (eye - z) / eye);
  const to = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) =>
    move(W / 2 + x - p.x, y - p.y, z, ry, rx, rz, s);
  const deep = 1 + Math.max(0, level - 2) * 0.22;

  if (level === 0) return move(0, 0, 0);

  if (level < 8) {
    if (about === 'intro' && !isRelief(p)) {
      if (kind === 'sheet') return at(-420);
      if (kind === 'face') return at(-110 * deep);
      if (kind === 'head') return at(90 * deep);
      return at((i ? 20 : 50) * deep);
    }
    if (level === 1) return move(0, 0, 0);
    if (kind === 'sheet') return at(BANDS[about]);
    const near = BANDS[about];
    if (kind === 'part') {
      if (level < 3) return move(0, 0, 0);
      if (about === 'photos') return p.el.tagName === 'IMG' ? at(95, 0, 6) : at(20);
      return move(0, 0, about === 'contact' ? 0 : 15);
    }
    if (kind === 'icon') {
      if (level < 3) return move(0, 0, 0);
      // Up and over the edge of the hero, where you can see them go.
      const away = room.brim - p.y - (i < 3 ? 150 : 40) * u + (luck - 0.5) * 130 * u;
      const z = 190 + luck * 240;
      return move((luck - 0.5) * 150 * u, away, z, (luck - 0.5) * 50, 10, (luck - 0.5) * 40, 1.1);
    }
    if (kind === 'letter') {
      if (level < 4) return move(0, 0, 0);
      const z = -150 + luck * 330;
      return at(z, 0, 0, 0, 0, (luck - 0.5) * 8);
    }
    if (kind === 'head') return at(near + 60 * deep);
    if (kind === 'card') return at(near + (90 + ((i * 2) % 3) * 55) * deep);
    return at(near + 110 * deep);
  }

  if (level === 8) {
    if (kind === 'sheet') return move(0, 0, p.row * -30);
    if (kind === 'face') return move(0, 0, 200);
    if (kind === 'icon') return move(0, 0, 150);
    if (kind === 'letter') return move(0, 0, 40 + (i % 5) * 26);
    if (kind === 'part') return move(0, 0, p.el.tagName === 'IMG' ? 110 : 60);
    return move(0, 0, kind === 'card' ? 190 : 130);
  }

  if (level === 9) {
    const small = Math.max(u, 0.55);
    const ring = (count: number, k: number, r: number, y: number, s: number, tip = 0) => {
      const a = (k / count) * Math.PI * 2;
      return to(Math.sin(a) * r, y, Math.cos(a) * r, (a * 180) / Math.PI, tip, 0, s);
    };
    if (kind === 'sheet') return to(0, 1500, 0, 0, 90, 0, 0.2);
    if (kind === 'face') return to(0, -10, 0, 0, 0, 0, 1.5);
    if (kind === 'head') return move(0, 0, 0);
    if (kind === 'letter') {
      const r = text.around / Math.PI / 2;
      const a = (text.ring.get(p)! / text.around) * Math.PI * 2;
      const tilt = Math.cos(a - 0.5) * 0.1;
      return to(
        Math.sin(a) * r,
        205 * small + tilt * r,
        Math.cos(a) * r,
        (a * 180) / Math.PI,
        0,
        0,
        1
      );
    }
    if (kind === 'icon') return move(0, 0, 70);
    if (kind === 'part') return move(0, 0, 25);
    if (about === 'skills' && kind === 'card')
      return ring(6, i + 0.5, 520 * small, -300 * small, 0.74, -10);
    if (about === 'photos') return ring(6, i, 500 * small, -30 * small, 1);
    if (about === 'writing') return ring(6, i * 3, 540 * small, 335 * small, 0.62, 10);
    if (about === 'contact') return ring(6, [1, 2, 4, 5][i], 540 * small, 335 * small, 1.15, 10);
    // Long lines of text make a good crown.
    const lines = room.pieces.filter(q => q.kind === 'text');
    return ring(lines.length, lines.indexOf(p), 700 * small, -520 * small, 0.6, -14);
  }

  const z = -p.row * HALL;
  if (isRelief(p))
    return kind === 'letter' ? move(0, 0, 30 + luck * 36) : move(0, 0, kind === 'icon' ? 150 : 40);
  const { y, h } = room.pieces.find(q => q.kind === 'sheet' && q.row === p.row)!;
  // A whole section fits through the frame it belongs to.
  const fit = Math.min(1, (H * 0.72) / h, (W * 0.8) / Math.min(W, 1140));
  const lift = { sheet: 0, face: 130, head: 60, card: 90 + (i % 3) * 110, text: 60 }[
    kind as 'sheet'
  ];
  if (about === 'intro' && kind !== 'sheet') {
    // You stand still here for a while, so it hangs around the view and not in it.
    const spots = u < 0.6 ? NARROW : WIDE;
    const [x, y] = kind === 'text' ? spots.text[i] : spots[kind as 'face' | 'head'];
    const line = room.pieces.filter(q => q.kind === 'letter' && q.row === p.row);
    const middle = kind === 'head' ? (line[0].x + line.at(-1)!.x) / 2 - p.x : 0;
    return to(x * W - middle * fit, y * H, z + lift, 0, 0, 0, fit);
  }
  return to((p.x - W / 2) * fit, (p.y - y) * fit, z + lift, 0, 0, 0, fit);
}

type Spot = [x: number, y: number];
/** The first room of the hall, in screens from the middle. The dial has the corner. */
const WIDE = {
  head: [0, -0.4] as Spot,
  face: [-0.37, 0] as Spot,
  text: [
    [0.325, -0.07],
    [-0.17, 0.36],
  ] as Spot[],
};
/** With no room around the view, it is one pile in the middle. */
const NARROW: typeof WIDE = {
  head: [0, -0.43],
  face: [0, -0.28],
  text: [
    [0, -0.05],
    [0, 0.17],
  ],
};

/** From one section to the next when they stand in a row. */
export const HALL = 1250;

// ── Cameras ────────────────────────────────────────────────────────────────

/** `at` runs down the page, `mx` and `my` follow the hand from -1 to 1, `spin` never stops. */
export function look(
  out: View,
  level: number,
  room: Room3d,
  at: number,
  mx: number,
  my: number,
  spin: number
) {
  const { W, H, u, length } = room;
  const t = at / length;
  out.x = W / 2;
  out.y = at + H / 2;
  out.z = out.back = out.pitch = out.yaw = out.roll = 0;
  const reach = level === 0 ? 0 : 0.07 + level * 0.022;
  out.sx = -mx * reach;
  out.sy = -my * reach;
  if (level > 4 && level < 8) {
    out.yaw = mx * (level - 3) * 0.9;
    out.pitch = -my * (level - 3) * 0.7;
  }
  if (level === 8) {
    out.back = 1050;
    out.pitch = 52 - my * 10;
    out.roll = 34 + mx * 14;
    out.sx = out.sy = 0;
    out.y = at * 0.92 + H / 2;
  } else if (level === 9) {
    out.y = -25;
    out.back = 800 * Math.max(u, 0.8);
    out.pitch = -9 - my * 9;
    out.yaw = -(t * 720 + spin * 7 + mx * 26);
    out.sx = out.sy = 0;
  } else if (level === 10) {
    out.y = my * 40;
    out.x += mx * 90;
    out.z = -HALL * 7 * t + 120;
    out.sx = out.sy = 0;
    out.yaw = mx * 5;
    out.pitch = -my * 4;
  }
}
export const smooth = (a: number, b: number, n: number) => {
  const t = Math.min(1, Math.max(0, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Where on the page to be to see a piece, for those who tab through it. */
export function whereIs(p: Piece, level: number, room: Room3d) {
  const { H, length } = room;
  if (level === 10) return (p.row / 7) * length;
  if (level === 9) return room.length * 0.5;
  return p.y - H / 2;
}
