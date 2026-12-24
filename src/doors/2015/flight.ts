/**
 * Where everything hangs in the canyon, how it gets there from the page, and how it
 * gets back. The page's own elements wait unseen meanwhile, and take over again after.
 */
import type { Canyon, Card } from './canyon';
import { blend, grow, identity, mat, shift, times, turn, type Mat } from './matrix';
import { develop, shoot } from './paper';
import { EDGE, FRUIT, PICTURE, frameAt } from './path';
import type { Piece } from './pieces';
import { smooth } from '../../lib/math';
import { isFruit, type Lettering, type Room3d } from './levels';

export interface Flyer extends Card {
  p: Piece;
  /** Looser type on a slip of paper, for reading in the air. */
  loose: boolean;
  /** Its place along the way, then beside and above it, how it faces and its size there. */
  s: number;
  x: number;
  y: number;
  ry: number;
  tilt: number;
  size: number;
  /** Swinging on its thread. */
  angle: number;
  push: number;
  /** Falls along with you, so you have time to read it. */
  falls: boolean;
  from: Mat;
  to: Mat;
  late: number;
  landed: boolean;
  /** What color it has on the page. */
  ink: [number, number, number];
}

const side = (i: number) => (i % 2 ? 1 : -1);
const PHOTOS: [s: number, x: number, y: number][] = [
  [5920, -285, -50],
  [6230, 285, -20],
  [FRUIT, 0, -40],
  [9060, -400, 10],
  [9420, 400, -40],
  [PICTURE, 0, 0],
];
const SIGNS: Record<string, number> = {
  intro: 1720,
  skills: 3200,
  photos: 5680,
  writing: 9900,
  philosophy: 11350,
  contact: 12650,
  'about-line': 14500,
};
/** How wide the last one hangs. */
export const framed = (u: number) => 660 * Math.max(u, 0.5);

/** In the order of the page: how far in, how far to the side and down, which way it faces, its size. */
function spot(p: Piece): [s: number, x: number, y: number, ry: number, size: number] {
  const { kind, about, i } = p;
  const s = side(i);
  if (kind === 'face') return [2000, -330, 20, 16, 1.15];
  switch (about) {
    case 'intro':
      return i ? [3000, -320, 130, 22, 0.95] : [2550, 330, 40, -20, 0.95];
    case 'skills':
      if (kind === 'text') return [3480, 300, 150, -20, 0.9];
      return [3800 + i * 270, s * (320 + p.luck * 40), -110 + (i % 3) * 110, -s * 26, 0.95];
    case 'tldr':
      return [5480, -40, 190, 0, 0.95];
    case 'photos':
      return [...PHOTOS[i], i === 2 || i === 5 ? 0 : -s * 24, 1.15];
    case 'writing':
      return [10700 + i * 420, s * 290, 20 - i * 40, -s * 18, 0.8];
    case 'philosophy':
      return [11700 + i * 280, s * 290, [-60, 70, 0][i % 3], -s * 18, 1];
    case 'contact':
      return [12850 + i * 230, s * 280, [-40, 50, 130, -110][i % 4], -s * 20, 1];
    default:
      return [14850, -300, 60, 20, 0.95];
  }
}
export const placeOf = (p: Piece) => (p.kind === 'letter' ? SIGNS[p.about] : spot(p)[0]);

const DROP = 105;
/** How long after the walls start folding the page has its floor back. */
const FLOOR = 250;

export function hang(canyon: () => Canyon | undefined, room: Room3d, text: Lettering) {
  const { pieces, u, W } = room;
  const list: Flyer[] = [];
  const shots = new Map<string, WebGLTexture>();
  const work: (() => void)[] = [];

  const color = (value: string): [number, number, number] => {
    const [r, g, b] = value.match(/[\d.]+/g)!.map(Number);
    return [r / 255, g / 255, b / 255];
  };
  const add = (p: Piece, loose: boolean) => {
    const hangs = ['card', 'text', 'face'].includes(p.kind);
    const [s, x, y, ry, size] = hangs ? spot(p) : [0, 0, 0, 0, 1];
    const flyer: Flyer = {
      ...{
        p,
        loose,
        s,
        x: x * (u < 0.6 && p.about === 'photos' ? 0.36 : Math.max(u, 0.52)),
        y,
        ry,
        size,
        angle: 0,
        push: 0,
      },
      ...{ w: p.w, h: p.h, tint: [1, 1, 1, 0], bend: 0, shadow: 0, lift: 30, thread: 0, far: 0 },
      ...{ late: 0, landed: true, ink: [1, 1, 1], tilt: (p.luck - 0.5) * 5 },
      falls: s > EDGE + 300 && s < 13700,
      place: mat(),
      from: mat(),
      to: mat(),
    };
    list.push(flyer);
    if (p.kind === 'sheet') {
      flyer.w *= 1.1;
      flyer.ink = color(p.el.style.backgroundColor);
      return;
    }
    if (p.kind === 'letter') {
      flyer.ink = color(getComputedStyle(p.el.closest('h1, h2')!).color);
      const s = SIGNS[p.about];
      const big = (p.about === 'intro' ? 1.7 : 1.3) * Math.min(1, 0.45 + u);
      const along = text.own.get(p)! * big * 1.05;
      const sag = (along / (420 * u)) ** 2 * 46;
      flyer.s = s + p.luck * 150;
      flyer.x = along;
      flyer.y = -(p.about === 'intro' ? 300 : 235) + sag + (p.luck - 0.5) * 18;
      flyer.ry = -along * 0.03;
      flyer.tilt = (p.luck - 0.5) * 10 + along * 0.012;
      flyer.size = big;
      flyer.falls = s > EDGE && s < 13700;
    } else if (p.about === 'photos' && p.i === 5) {
      flyer.size = framed(u) / p.w;
      flyer.tilt = 0;
    } else if (u < 0.6) flyer.size = p.kind === 'text' ? 0.62 : Math.min(1.5, 175 / p.w);

    const name = p.kind === 'letter' ? `${p.el.textContent}${p.h}` : '';
    const shot = shoot(p, loose);
    if (p.kind !== 'letter') [flyer.w, flyer.h] = [shot.w, shot.h];
    const print = () => {
      const { paper } = flyer;
      flyer.paper = (name && shots.get(name)) || canyon()!.paper(develop(shot));
      shots.set(name || `${list.indexOf(flyer)}`, flyer.paper);
      if (paper && !name) canyon()!.gl.deleteTexture(paper);
    };
    if (shot.waits.length) void Promise.all(shot.waits).then(() => work.push(print));
    work.push(print);
  };
  // Text is measured twice: once as it is on the page, once on the slip it flies as.
  const root = document.documentElement;
  const { level } = root.dataset;
  root.dataset.level = '0';
  for (const kind of ['sheet', 'head', 'text', 'card', 'face', 'letter'] as const)
    for (const p of pieces.filter(p => p.kind === kind)) add(p, false);
  root.dataset.level = '9';
  // The numbers by year have no slip of their own, and would fly in the place of the one above.
  for (const p of pieces.filter(p => p.kind === 'text' && p.el.querySelector('.slip')))
    add(p, true);
  root.dataset.level = level;

  // The page comes down in reading order. Words tick, everything else thumps.
  const near = list
    .filter(f => f.p.kind !== 'sheet' && f.p.y - f.p.h / 2 < room.H + 60)
    .sort((a, b) => a.p.row - b.p.row || a.p.y - a.p.h / 2 - (b.p.y - b.p.h / 2) || a.p.x - b.p.x);
  let wait = FLOOR + 60;
  for (const f of near) {
    f.late = wait;
    if (!f.loose) wait += f.p.kind === 'letter' ? 5 : 26;
  }
  /** From letting go to the last thing landing. */
  const fallTime = wait + DROP + 20;
  for (const f of list)
    if (f.p.kind === 'sheet') f.late = Math.min(f.p.row, 3) * 45;
    else if (!near.includes(f)) f.late = FLOOR + 60;

  const two = mat();

  /** Its place in the canyon, with the eye at `s`. */
  function inCanyon(f: Flyer, s: number, clock: number, lapse: number, speed: number) {
    const { p } = f;
    const isLetter = p.kind === 'letter';
    let ahead = f.s - s;
    // Down there everything drops with you, only a little slower.
    if (f.falls && ahead > 620) {
      const down = smooth(EDGE - 300, EDGE + 500, s) * (1 - smooth(13000, 14300, s));
      ahead -= (ahead - 620) * 0.45 * down;
    }
    const m = frameAt(f.place, s + ahead);
    const rope = isLetter ? 300 : 640;
    let { angle } = f;
    let y = f.y;
    if (isFruit(p)) {
      // It comes across the gap just as you get there.
      angle =
        58 *
          Math.max(0.45, Math.min(1, u)) *
          Math.sin((Math.max(-1, Math.min(1, (ahead - 330) / 1250)) * Math.PI) / 2) +
        Math.sin(clock / 700) * 5;
      y -= 90;
    } else if (f.s < PICTURE) {
      const close = Math.exp(-(((ahead - 420) / 380) ** 2));
      const s = Math.sign(f.x) || 1;
      f.push +=
        ((-f.angle * 26 -
          f.push * 1.5 +
          s * close * speed * 260 +
          Math.sin(clock / 900 + p.luck * 40) * 9) *
          lapse) /
        1000;
      f.angle = Math.max(-34, Math.min(34, f.angle + (f.push * lapse) / 1000));
    }
    shift(m, f.x, y - rope, 0);
    turn(m, 2, angle);
    shift(m, 0, rope, 0);
    turn(m, 1, f.ry);
    if (f.falls) {
      const loose = smooth(EDGE, EDGE + 700, s) * (1 - smooth(13200, 14300, s));
      turn(m, 0, Math.sin(clock / 1300 + p.luck * 30) * 16 * loose);
      turn(m, 2, Math.sin(clock / 1700 + p.luck * 50) * (isLetter ? 30 : 9) * loose);
    }
    turn(m, 2, f.tilt);
    grow(m, f.size);
    f.bend = isLetter || f.s === PICTURE ? 0 : Math.min(26, 5 + speed * 26);
    f.thread = f.s === PICTURE ? 0 : isLetter ? 700 / f.size : 1500 / f.size;
    f.lift = 34;
    f.shadow = isLetter ? 0 : 0.34;
    return ahead;
  }
  const show = (f: Flyer, alpha: number, ink: number) => {
    for (let c = 0; c < 3; c++) f.tint[c] = 1 + (f.ink[c] - 1) * ink;
    f.tint[3] = alpha;
  };

  /** The slip turns over, and on its back is the line it was. One of them is seen at a time. */
  const flip = (f: Flyer, t: number) => {
    const front = t < 0.5;
    turn(f.place, 0, front ? t * 180 : (t - 1) * 180);
    return f.loose === front ? 1 : 0;
  };

  return {
    list,
    fallTime,
    /** One picture at a time, so nobody notices.  */
    prepare(hurry = false) {
      if (!canyon()) return;
      do work.shift()?.();
      while (hurry && work.length);
    },
    /** And this is where each of them will be. */
    headFor(where: (p: Piece) => string) {
      for (const f of list) placed(f.to, f.p, where);
    },
    /** Remember where each thing is now, to leave from there. */
    leaveFrom(where?: (p: Piece) => string) {
      for (const f of list) {
        f.landed = false;
        if (!where) {
          f.from.set(f.place);
          continue;
        }
        placed(f.from, f.p, where);
      }
    },
    toss() {
      for (const paper of shots.values()) canyon()?.gl.deleteTexture(paper);
    },
    /** Up from the page, or flying: `t` is the time since the dial was turned. */
    fly(s: number, t: number, clock: number, lapse: number, speed: number, wasLoose: boolean) {
      for (const f of list) {
        const { kind } = f.p;
        if (kind === 'sheet' || kind === 'head') {
          const k = Math.min(1, t / 260);
          f.place.set(f.from);
          f.shadow = 0;
          show(f, wasLoose ? 0 : (kind === 'sheet' ? 1 : 0) * (1 - k), 1);
          continue;
        }
        const ahead = inCanyon(f, s, clock, lapse, speed);
        const k = kind === 'text' && !f.loose ? 0 : 1;
        const wait = Math.min(700, Math.max(0, f.s - 1700) * 0.07) + f.p.luck * 120;
        const up = Math.min(1, Math.max(0, (t - 150 - wait) / 1150));
        if (up < 1) {
          const e = up < 0.5 ? 8 * up ** 4 : 1 - (-2 * up + 2) ** 4 / 2;
          blend(f.place, f.from, f.place, e);
          f.thread *= e > 0.6 ? 1 : 0;
          f.shadow *= e;
        }
        const nearby = f.s === PICTURE ? 1 : smooth(90, 260, ahead);
        show(f, k * nearby * (1 - smooth(5600, 7000, ahead)), 0);
      }
    },
    /** To another level, by the dial.  */
    ease(k: number, loose: boolean) {
      for (const f of list) {
        blend(f.place, f.from, f.to, k);
        const { kind } = f.p;
        const paper = kind === 'text' ? (loose ? +f.loose : flip(f, k)) : 1;
        const solid = kind === 'sheet' || kind === 'head' ? (loose ? 0 : k) : paper;
        show(f, solid, kind === 'sheet' ? 1 : 0);
        f.thread = 0;
        f.shadow = kind === 'card' ? 0.3 : 0;
        f.bend *= 0.9;
      }
    },
    /** Back onto the page, one after the other. `land` hears about each. */
    fall(t: number, land: (f: Flyer) => void) {
      for (const f of list) {
        const { kind, x, y, luck: any } = f.p;
        f.thread = 0;
        f.bend = 0;
        if (kind === 'sheet') {
          const k = Math.min(1, Math.max(0, (t - f.late) / (FLOOR - 45)));
          // Straight up from below, sweeping everything ahead of it.
          identity(f.place);
          shift(f.place, x - W / 2, y, -7000 * (1 - k ** 0.5));
          turn(f.place, 0, (1 - k) * 14);
          show(f, t > f.late ? 1 : 0, 1);
          f.shadow = 0;
          if (k === 1 && !f.landed) {
            f.landed = true;
            land(f);
          }
          continue;
        }
        const over = Math.min(1, t / FLOOR);
        const down = Math.min(1, Math.max(0, (t - f.late) / DROP));
        const up = (150 + any * 170) * (1 - down ** 2.6);
        identity(two);
        shift(two, (x - W / 2) * (1 + 0.1 * (1 - down)), y - 30 * (1 - down), up);
        turn(two, 2, (any - 0.5) * 16 * (1 - down));
        turn(two, 0, -14 * (1 - down));
        blend(f.place, f.from, two, over * over * (3 - 2 * over));
        const paper = kind === 'text' ? flip(f, over) : 1;
        show(f, kind === 'head' ? over ** 4 : paper, over);
        f.lift = 6 + up * 0.35;
        // Only what has paper throws a shadow, and a line of text has none.
        f.shadow = kind === 'card' || kind === 'face' ? 0.36 * Math.min(1, up / 60) : 0;
        if (down === 1 && !f.landed) {
          f.landed = true;
          if (!f.loose) land(f);
        }
      }
    },
  };

  /** The place an element has with these transforms, its parent's included. */
  function placed(out: Mat, p: Piece, where: (p: Piece) => string) {
    identity(out);
    if (p.kind === 'letter') {
      const head = pieces.find(q => q.kind === 'head' && q.el.contains(p.el))!;
      shift(out, head.x - W / 2, head.y, 0);
      times(out, out, new DOMMatrix(where(head)).toFloat32Array() as Mat);
      shift(out, W / 2 - head.x, -head.y, 0);
    }
    shift(out, p.x - W / 2, p.y, 0);
    return times(out, out, new DOMMatrix(where(p)).toFloat32Array() as Mat);
  }
}
export type Flight = ReturnType<typeof hang>;
