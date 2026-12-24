/** The same two as in 2003, seen from closer by. */
import type { Pen } from './pen';

const SKIN = '#f2bd93';
const SHADE = '#dc9f76';
const NAVY = '#2c4a82';
const DEEP = '#1f3664';

export type Arms = 'type' | 'shrug' | 'point' | 'wave' | 'wave1';

/** `x` is his middle and `y` his shoulders. */
export function timm(p: Pen, x: number, y: number, front: boolean, arms: Arms, calls = false) {
  const lift = arms === 'shrug' ? -3 : 0;
  const top = y + lift;
  const sleeve = (points: number[]) => {
    for (let i = 0; i + 3 < points.length; i += 2)
      p.limb(
        i ? NAVY : DEEP,
        x + points[i],
        top + points[i + 1],
        x + points[i + 2],
        top + points[i + 3],
        5
      );
  };
  const hand = (hx: number, hy: number) => p.oval(SKIN, x + hx, top + hy, 4, 4);

  // The far side of him first.
  if (arms === 'type')
    for (const side of [-1, 1]) p.limb(DEEP, x + 19 * side, top + 8, x + 24 * side, top + 22, 5);
  if (arms === 'shrug')
    for (const side of [-1, 1]) {
      sleeve([18 * side, 7, 25 * side, 21, 34 * side, 11]);
      hand(38 * side, 7);
      p.limb(SKIN, x + 38 * side, top + 6, x + 43 * side, top + 5, 1.5);
      p.limb(SKIN, x + 39 * side, top + 4, x + 36 * side, top + 1, 1.5);
    }
  if (arms === 'point') {
    sleeve([-19, 8, -24, 22]);
    sleeve([18, 7, 29, 2, 32, -15]);
    hand(33, -20);
    p.limb(SKIN, x + 33, top - 22, x + 33, top - 29, 1.5);
  }
  if (arms.startsWith('wave')) {
    const out = arms === 'wave' ? 31 : 37;
    sleeve([-19, 8, -24, 22]);
    sleeve([18, 7, 30, 3, out, -14]);
    hand(out + 1, -19);
    for (const finger of [-3, 0, 3])
      p.limb(SKIN, x + out + 1 + finger, top - 21, x + out + 1 + finger * 1.3, top - 26, 1);
  }

  // Jacket, quilted.
  p.slope(NAVY, top, x - 9, x + 9, 8, x - 20, x + 20);
  p.slope(NAVY, top + 8, x - 21, x + 21, 40, x - 20, x + 20);
  for (let row = 9; row < 46; row += 7) p.box(DEEP, x - 20, top + row, 40, 1);
  p.box('#3d62a3', x - 13, top + 3, 26, 1);
  p.box(front ? SKIN : SHADE, x - 5, top - 5, 10, 7);
  if (front) {
    p.slope('#e9e6de', top - 1, x - 5, x + 5, 7, x - 1, x + 1);
    p.box(DEEP, x - 1, top + 6, 2, 42);
  }
  p.box(DEEP, x - 9, top - 1, front ? 4 : 18, 5);
  if (front) p.box(DEEP, x + 5, top - 1, 4, 5);

  // Head.
  for (const side of [-1, 1]) p.oval(SHADE, x + 12 * side, top - 14, 2, 4);
  if (front) {
    p.oval(SKIN, x, top - 14, 11, 13);
    p.oval('#8a5f45', x, top - 14, 11, 13, 0.32);
    p.oval(SKIN, x, top - 11, 5, 3);
    p.box('#fff', x - 3, top - 8, 7, 2);
    p.box(SHADE, x - 1, top - 14, 2, 4);
    // Aviators, with the room in them.
    for (const side of [-1, 1]) {
      p.oval('#fff', x + 6 * side, top - 16, 6, 5);
      p.oval('#2b2a33', x + 6 * side, top - 16, 5, 4);
      p.limb('#7f86a8', x + 6 * side - 2, top - 15, x + 6 * side, top - 18, 0.6);
    }
    p.box('#fff', x - 1, top - 18, 2, 1);
  } else {
    p.oval('#3a261a', x, top - 14, 11, 13);
    p.box('#2b1b13', x - 7, top - 5, 14, 2);
  }
  // Beanie: knitted, folded, with the little red label.
  p.oval('#8b8d8c', x, top - 21, 13, 14, -1, 0.1);
  for (let rib = -10; rib <= 10; rib += 4)
    p.limb('#747675', x + rib * 0.55, top - 32 + Math.abs(rib) * 0.35, x + rib, top - 24, 0.6);
  p.box('#a9aba9', x - 13, top - 24, 26, 5);
  for (let rib = -11; rib < 13; rib += 3) p.box('#8b8d8c', x + rib, top - 24, 1, 5);
  p.box('#d3202a', x + (front ? -10 : 7), top - 23, 4, 3);
  if (calls) {
    p.limb('#17131a', x - 13, top - 24, x - 8, top - 33, 1);
    p.limb('#17131a', x - 8, top - 33, x + 8, top - 33, 1);
    p.limb('#17131a', x + 8, top - 33, x + 13, top - 24, 1);
    for (const side of [-1, 1]) {
      p.oval('#17131a', x + 13 * side, top - 15, 4, 6);
      p.oval('#3b3846', x + 14 * side, top - 15, 2, 4);
    }
    p.box('#ff3a4f', x + 13, top - 16, 1, 1);
  }
}

/** Knees and all, once he has turned round. `y` is the seat. */
export function legs(p: Pen, x: number, y: number) {
  for (const side of [-1, 1]) {
    p.limb('#38536f', x + 9 * side, y + 2, x + 13 * side, y + 6, 6);
    p.limb('#4a6a8a', x + 13 * side, y + 7, x + 14 * side, y + 30, 5);
    p.oval('#e9e6de', x + 16 * side, y + 36, 7, 4);
    p.box('#8b8d8c', x + 16 * side - 7, y + 38, 14, 2);
  }
}

/** What he sits on: the seat and the foot, and the back that hides him from behind. */
export function chair(p: Pen, x: number, y: number) {
  p.box('#121018', x - 2, y + 44, 4, 20);
  for (const side of [-1, 1]) {
    p.limb('#121018', x, y + 62, x + 20 * side, y + 68, 1.5);
    p.oval('#2a2733', x + 21 * side, y + 70, 2.5, 2.5);
  }
  p.oval('#2a2733', x, y + 71, 2.5, 2.5);
  p.box('#1a1722', x - 20, y + 38, 40, 7);
  p.box('#2a2733', x - 20, y + 38, 40, 1);
}
export function back(p: Pen, x: number, y: number) {
  p.box('#1a1722', x - 16, y, 32, 30);
  p.box('#1a1722', x - 17, y + 2, 34, 26);
  p.box('#35313f', x - 15, y, 30, 1);
  for (let row = 5; row < 27; row += 4) p.box('#242030', x - 13, y + row, 26, 2);
  p.box('#121018', x - 3, y + 29, 6, 12);
}

const FUR = '#90725a';
const DARK = '#5e4636';

/** Indy, facing you. `y` is where she sits. */
export function indy(p: Pen, x: number, y: number, { shut = false, tilt = 0, ear = 0 } = {}) {
  // Sitting: haunches, chest and two front legs.
  p.oval(DARK, x, y - 9, 17, 10);
  p.oval(FUR, x, y - 15, 13, 15);
  for (const [sx, sy] of [
    [-10, -14],
    [8, -18],
    [-9, -7],
    [9, -9],
  ])
    p.limb(DARK, x + sx, y + sy, x + sx + 3, y + sy + 2, 0.7);
  p.oval('#dcc7a6', x, y - 14, 6, 9);
  for (const side of [-1, 1]) {
    p.limb(FUR, x + 7 * side, y - 12, x + 7 * side, y - 3, 3);
    p.oval('#dcc7a6', x + 7 * side, y - 1, 4, 2.5);
  }
  const hx = x + tilt;
  const hy = y - 33;
  // Bat ears, one of which hears everything.
  for (const side of [-1, 1]) {
    const up = side > 0 ? ear : 0;
    p.slope(
      DARK,
      hy - 20 + up,
      hx + 9 * side - 2,
      hx + 9 * side + 2,
      14 - up,
      hx + 9 * side - 5,
      hx + 9 * side + 5
    );
    p.slope(
      '#c08f82',
      hy - 16 + up,
      hx + 9 * side - 1,
      hx + 9 * side + 1,
      9 - up,
      hx + 9 * side - 3,
      hx + 9 * side + 3
    );
  }
  p.oval(DARK, hx, hy + 1, 17, 13);
  p.oval(FUR, hx, hy, 16, 12);
  p.oval('#a98a6e', hx, hy - 7, 5, 4);
  for (const side of [-1, 1]) p.limb(DARK, hx + 3 * side, hy - 9, hx + 5 * side, hy - 5, 0.7);
  // Jowls, nose and the eyes far apart.
  p.oval('#4a3b38', hx - 5, hy + 7, 8, 6);
  p.oval('#4a3b38', hx + 5, hy + 7, 8, 6);
  p.oval('#6a5752', hx, hy + 3, 6, 3);
  p.oval('#1c1618', hx, hy + 2, 4, 2.5);
  p.box('#1c1618', hx, hy + 4, 1, 5);
  p.limb('#1c1618', hx - 7, hy + 11, hx + 7, hy + 11, 0.6);
  for (const side of [-1, 1]) {
    const ex = hx + 9 * side;
    if (shut) p.box('#1c1618', ex - 3, hy, 6, 1);
    else {
      p.oval('#1c1618', ex, hy - 1, 4, 4);
      p.box('#fff', ex - 2, hy - 4, 2, 2);
      p.box('#6b4a33', ex + 1, hy, 1, 1);
    }
  }
  // On duty.
  p.limb('#17131a', hx - 15, hy - 5, hx - 6, hy - 12, 1);
  p.limb('#17131a', hx - 6, hy - 12, hx + 6, hy - 12, 1);
  p.limb('#17131a', hx + 6, hy - 12, hx + 15, hy - 5, 1);
  p.oval('#17131a', hx - 16, hy, 3.5, 5.5);
  p.oval('#17131a', hx + 16, hy, 3.5, 5.5);
  p.oval('#3b3846', hx - 17, hy, 1.5, 3.5);
  p.oval('#3b3846', hx + 17, hy, 1.5, 3.5);
  p.limb('#17131a', hx - 15, hy + 5, hx - 7, hy + 13, 0.7);
  p.box('#ff3a4f', hx - 7, hy + 12, 2, 2);
}

/** Him, out there. Three pixels to the metre. */
export function rider(p: Pen, x: number, y: number, step: number) {
  const HORSE = '#5b3422';
  const legs = step % 2 ? [-4, -1, 3, 5] : [-5, -2, 2, 6];
  for (const leg of legs) p.box('#3d2217', x + leg, y - 4, 1, 4);
  p.box(HORSE, x - 5, y - 8, 11, 4);
  p.box(HORSE, x + 5, y - 11, 3, 5);
  p.box(HORSE, x + 7, y - 11, 3, 2);
  p.box('#2b1710', x + 4, y - 12, 2, 4);
  p.box('#2b1710', x - 7, y - 8 + (step % 2), 2, 4);
  p.box('#4a6a8a', x - 1, y - 9, 2, 4);
  p.box(NAVY, x - 2, y - 13, 4, 5);
  p.box(SKIN, x - 1, y - 16, 3, 3);
  p.box('#8b8d8c', x - 2, y - 18, 4, 2);
}
