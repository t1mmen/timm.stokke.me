/**
 * Three rooms, each on a screen in the next. They are laid out around their screen, so they
 * fill a phone standing up as well as a wide window.
 */
import { back, chair, indy, legs, rider, timm, type Arms } from './people';
import { Pen } from './pen';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** What is going on: seconds since someone came to look, or -1, and the seconds of the clock. */
interface Moment {
  seen: number;
  time: number;
}
export interface Scene {
  /** The screen, in drawn pixels from the middle of the room. */
  hole: Rect;
  behind: Pen;
  /** What stands between you and the screen. */
  before: Pen;
  /** Counts up when it is drawn anew. */
  drawn: number;
  /** Where words come from, and which ones, some seconds after you came to look. */
  mouth?: { x: number; y: number };
  says?(seen: number): string | undefined;
  paint(moment: Moment): void;
}
export interface Size {
  /** What fills the window. */
  vw: number;
  vh: number;
  /** All there is, when the frame it hangs in has another shape. */
  wide: number;
  tall: number;
}

const OUTLINE = '#15131c';

function screen({ vw, vh }: Size, share: number, x: number, y: number): Rect {
  const [w, h] = [Math.round(vw * share), Math.round(vh * share)];
  return { x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h };
}

function monitor(p: Pen, { x, y, w, h }: Rect, foot = 0) {
  if (foot) {
    p.box('#0f0e15', x + w / 2 - 6, y + h, 12, foot + 3);
    p.box('#0f0e15', x + w / 2 - 16, y + h + foot + 1, 32, 3);
    p.box('#2f2c3a', x + w / 2 - 16, y + h + foot + 1, 32, 1);
  }
  p.box(OUTLINE, x - 4, y - 3, w + 8, h + 8);
  p.box(OUTLINE, x - 3, y - 4, w + 6, h + 10);
  p.box('#3a3746', x - 3, y - 4, w + 6, 1);
  p.box('#26232f', x - 3, y + h + 1, w + 6, 4);
  p.box('#7dff9a', x + w - 2, y + h + 3, 2, 1);
}

/** Bands of colour from top to bottom. */
function bands(p: Pen, colors: string[], x: number, y: number, w: number, h: number) {
  colors.forEach((color, i) => {
    const [a, b] = [i, i + 1].map(n => Math.round((h * n) / colors.length));
    p.box(color, x, y + a, w, b - a);
  });
}

function mug(p: Pen, x: number, y: number, color: string) {
  p.box(color, x - 4, y - 8, 8, 8);
  p.box('#0004', x + 1, y - 8, 3, 8);
  p.box(color, x + 4, y - 6, 3, 1);
  p.box(color, x + 6, y - 6, 1, 4);
  p.box(color, x + 4, y - 3, 3, 1);
  p.box('#2b1710', x - 3, y - 8, 6, 1);
}
function steam(p: Pen, x: number, y: number, time: number) {
  for (let i = 0; i < 9; i++) {
    const up = (time * 5 + i * 1.6) % 14;
    p.box(
      `rgb(255 255 255/${0.32 * (1 - up / 14)})`,
      x + Math.sin(up * 0.7 + i) * 2,
      y - 9 - up,
      1,
      2
    );
  }
}
function zucchini(p: Pen, x: number, y: number) {
  p.limb('#23491f', x - 12, y - 3, x + 10, y - 4, 3.5);
  p.limb('#3b7a2e', x - 11, y - 5, x + 9, y - 6, 1.5);
  p.limb('#7fae5a', x - 8, y - 5, x + 6, y - 6, 0.6);
  p.box('#8c9a55', x + 13, y - 6, 4, 3);
}
function plant(p: Pen, x: number, y: number, tall: number) {
  for (const [dx, dy] of [
    [-9, -0.7],
    [-5, -1],
    [0, -1.15],
    [5, -0.95],
    [9, -0.6],
  ]) {
    p.limb('#1f4a35', x, y - 8, x + dx, y - 8 + dy * tall, 1.4);
    p.limb('#3c8057', x + dx * 0.4, y - 8 + dy * tall * 0.5, x + dx, y - 8 + dy * tall, 0.6);
  }
  p.slope('#b5603f', y - 9, x - 6, x + 6, 9, x - 4, x + 4);
  p.box('#d98560', x - 6, y - 9, 12, 2);
}
/** Books, and what else ends up on a shelf in 28 years. */
function shelf(p: Pen, x: number, y: number, w: number) {
  p.box('#0004', x, y + 3, w, 2);
  p.box('#6d4434', x - 2, y, w + 4, 3);
  p.box('#94604a', x - 2, y, w + 4, 1);
  const spines = ['#b8433f', '#d99a3c', '#38618c', '#e4d9c1', '#4b7a57', '#7b4a86', '#c96f4a'];
  let at = x;
  for (let i = 0; at < x + w - 22; i++) {
    const [thick, high] = [3 + ((i * 5) % 3), 12 + ((i * 7) % 6)];
    p.box(spines[i % 7], at, y - high, thick, high);
    p.box('#0003', at + thick - 1, y - high, 1, high);
    p.box('#fff5', at + 1, y - high + 3, thick - 2, 1);
    at += thick;
  }
  // The computer that needed 46 hours.
  p.box('#cfc6ae', x + w - 17, y - 14, 16, 11);
  p.box('#1b2a22', x + w - 15, y - 12, 12, 7);
  p.box('#6fd08c', x + w - 14, y - 11, 5, 1);
  p.box('#6fd08c', x + w - 14, y - 9, 3, 1);
  p.box('#b5ab92', x + w - 14, y - 3, 10, 3);
}
function bulbs(p: Pen, { wide, tall }: Size, time: number) {
  const y = -Math.round(tall / 2) + 3;
  const colors = ['#ffd27a', '#ff9d7a', '#ffe9b0', '#8fd0ff'];
  for (let x = -Math.round(wide / 2), i = 0; x < wide / 2; x += 13, i++) {
    const sag = (k: number) => y + 5 + Math.sin((k / 52) * Math.PI) ** 2 * 6;
    p.limb('#0d0b18', x, sag(x), x + 13, sag(x + 13), 0.5);
    const on = 0.55 + 0.45 * Math.sin(time * 1.3 + i * 2.1);
    p.box(colors[i % 4], x, sag(x) + 1, 2, 3);
    p.glow(colors[i % 4], x + 1, sag(x) + 3, 7, 7, 0.4 * on, 3);
  }
}

/** Drawn once, and kept. */
const once = <T>(make: (key: string) => T) => {
  const kept = new Map<string, T>();
  return (key: string) => {
    if (!kept.has(key)) kept.set(key, make(key));
    return kept.get(key)!;
  };
};

/** A room from what stands still in it, what moves behind the screen's glass and what moves before it. */
function scene(
  { wide, tall }: Size,
  hole: Rect,
  still: (p: Pen) => void,
  moving: (p: Pen, moment: Moment) => void,
  before: (p: Pen, moment: Moment) => void,
  words?: Pick<Scene, 'mouth' | 'says'>
): Scene {
  const ground = new Pen(wide, tall);
  still(ground);
  const it: Scene = {
    ...words,
    hole,
    behind: new Pen(wide, tall),
    before: new Pen(wide, tall),
    drawn: 0,
    paint(moment) {
      it.drawn++;
      it.behind.ctx.drawImage(ground.canvas, -(wide >> 1), -(tall >> 1));
      moving(it.behind, moment);
      it.before.clear();
      before(it.before, moment);
    },
  };
  return it;
}

/** The first: a desk at night, and the page on it. `light` is how bright the page is. */
export function desk(size: Size, light: number): Scene {
  const { vw, vh, wide, tall } = size;
  const standing = vh > vw;
  const hole = screen(size, 0.4, 0, -vh * 0.12);
  const under = hole.y + hole.h;
  const top = under + 13;
  const [left, right] = [hole.x, hole.x + hole.w];
  const lamp = standing ? { x: 0, y: -999 } : { x: right + 34, y: top };

  const body = once(key => {
    const who = new Pen(130, 160);
    const [arms, front] = key.split(' ') as [Arms, string];
    if (front) {
      back(who, 0, -8);
      chair(who, 0, -8);
    }
    timm(who, 0, -20, !!front, arms);
    if (front) legs(who, 0, 28);
    else {
      back(who, 0, -8);
      chair(who, 0, -8);
    }
    const lit = new Pen(130, 160);
    lit.lit(who, light > 0.5 ? '#e8edff' : '#8f9be0', front ? '#1a144033' : '#130f3070');
    return lit;
  });

  return scene(
    size,
    hole,
    p => {
      bands(
        p,
        ['#15132e', '#191636', '#1e1a3e', '#241e47', '#2b2250', '#322658', '#392a5e', '#402e64'],
        -wide / 2,
        -tall / 2,
        wide,
        top + tall / 2
      );
      if (!standing) {
        // The last light on the mountains.
        const [x, y, w, h] = [left - 72, -vh * 0.36, 48, 56];
        p.box('#0f0d1f', x - 3, y - 3, w + 6, h + 6);
        bands(p, ['#1d2352', '#33306b', '#5b3f80', '#94557f', '#cf7871', '#f0a868'], x, y, w, h);
        for (const [sx, sy] of [
          [6, 5],
          [17, 11],
          [29, 4],
          [38, 14],
          [11, 19],
          [43, 7],
        ])
          p.box('#fff', x + sx, y + sy, 1, 1);
        p.slope('#2b2350', y + h - 22, x + 8, x + 12, 22, x, x + 34);
        p.slope('#1f1a40', y + h - 15, x + 32, x + 36, 15, x + 14, x + w);
        p.box('#ffd27a', x + 27, y + h - 5, 1, 1);
        p.box('#ffd27a', x + 34, y + h - 3, 1, 1);
        p.box('#0f0d1f', x + w / 2 - 1, y, 2, h);
        p.box('#0f0d1f', x, y + h / 2 - 1, w, 2);
        p.box('#4a3a6b', x - 5, y + h + 3, w + 10, 3);
        plant(p, x + 8, y + h + 3, 10);
        shelf(p, right + 18, -vh * 0.2, Math.min(66, vw / 2 - right - 24));
      } else shelf(p, -vw / 2 + 18, hole.y - 13, vw - 36);
      // The floor, for a window that is taller than it is wide.
      p.box('#1a1430', -wide / 2, top + 46, wide, tall);
      for (let y = top + 52; y < tall / 2; y += 9) p.box('#221a3b', -wide / 2, y, wide, 1);
      p.oval('#3b2350', 0, top + 92, vw * 0.42, 16);
      p.oval('#4d2d60', 0, top + 92, vw * 0.42 - 5, 12);
      p.oval('#3b2350', 0, top + 92, vw * 0.42 - 9, 9);
      p.box('#0d0a1c', -wide / 2, top + 8, wide, 38);
      p.box('#55312c', -wide / 2, top, wide, 8);
      p.box('#7a4a3b', -wide / 2, top, wide, 2);
      for (let x = -wide / 2; x < wide / 2; x += 37) p.box('#472824', x, top + 4, 21, 1);
      monitor(p, hole, 6);
      p.box('#201d2a', -27, top + 1, 54, 5);
      for (let x = -25; x < 25; x += 4) p.box('#474357', x, top + 2, 3, 1);
      for (let x = -23; x < 23; x += 4) p.box('#474357', x, top + 4, 3, 1);
      mug(p, left - (standing ? 12 : 18), top + 3, '#d8503f');
      zucchini(p, standing ? right + 18 : lamp.x + 34, top + 4);
      for (const [x, color] of [
        [left - 4, '#ffe066'],
        [right - 6, '#ff9db0'],
      ] as const) {
        p.box(color, x, under - 1, 10, 9);
        p.box('#0005', x + 2, under + 2, 6, 1);
        p.box('#0005', x + 2, under + 4, 4, 1);
      }
      p.limb('#0f0d1f', lamp.x + 4, lamp.y, lamp.x + 12, lamp.y - 20, 1);
      p.limb('#0f0d1f', lamp.x + 12, lamp.y - 20, lamp.x - 1, lamp.y - 32, 1);
      p.box('#0f0d1f', lamp.x - 3, lamp.y, 14, 3);
      p.slope('#d8503f', lamp.y - 37, lamp.x - 5, lamp.x + 1, 9, lamp.x - 11, lamp.x + 4);
      p.box('#fff2c4', lamp.x - 10, lamp.y - 28, 13, 2);
      p.glow('#ffb35a', lamp.x - 4, lamp.y - 24, 40, 30, 0.45);
      p.glow('#ffc47a', lamp.x - 4, lamp.y + 4, 38, 5, 0.7, 4);
      const glow = light > 0.5 ? '#c3d0ff' : '#5560b8';
      p.glow(glow, 0, hole.y + hole.h / 2, hole.w * 0.95, hole.h * 0.95, 0.55, 9);
      p.glow(glow, 0, top + 4, hole.w * 0.7, 9, 0.6, 5);
    },
    (p, { time }) => {
      bulbs(p, size, time);
      steam(p, left - (standing ? 12 : 18), top + 2, time);
    },
    (p, { seen, time }) => {
      const front = seen > 0.9;
      const arms = !front ? 'type' : seen > 2.3 ? 'point' : 'shrug';
      const who = body(front ? `${arms} front` : arms);
      // He types with his shoulders, and then he hears something.
      const bob =
        front || seen > 0.35 ? (seen > 0.35 && seen < 0.6 ? -2 : 0) : Math.floor(time * 6) % 2;
      p.ctx.drawImage(who.canvas, -65, top + 6 - 60 + bob);
    },
    {
      mouth: { x: -30, y: top - 30 },
      says: seen => (seen < 1 ? undefined : seen < 2.3 ? "don't look at me." : 'ask him.'),
    }
  );
}

/** The front pages of the eight years before this one, in 36 by 22. The first colour is the paper. */
const PAGES: [string, ...[color: string, x: number, y: number, w: number, h: number][]][] = [
  [
    '#000',
    ['#3f9fd8', 19, 1, 9, 3],
    ['#e08a1e', 5, 4, 6, 1],
    ['#777', 5, 6, 7, 9],
    ['#6c8fae', 14, 9, 4, 4],
    ['#8a6d5b', 21, 9, 4, 4],
    ['#5d7a55', 28, 9, 4, 4],
  ],
  [
    '#fff',
    ['#0a5f8f', 0, 0, 5, 22],
    ['#c8443f', 1, 1, 3, 2],
    ['#c8443f', 1, 5, 3, 2],
    ['#c8443f', 1, 9, 3, 2],
    ['#3a4a6b', 10, 1, 14, 2],
    ['#6c8fae', 9, 8, 5, 7],
    ['#8a6d5b', 16, 8, 5, 7],
    ['#5d7a55', 23, 8, 5, 7],
  ],
  [
    '#fff',
    ['#e8e8e8', 10, 0, 18, 8],
    ['#2c4a2c', 19, 0, 7, 8],
    ['#111', 10, 7, 9, 1],
    ['#999', 10, 11, 11, 1],
    ['#999', 10, 13, 9, 1],
    ['#2a8fa8', 10, 15, 11, 1],
    ['#999', 25, 11, 4, 4],
  ],
  [
    '#6b6b6b',
    ['#111', 3, 2, 19, 4],
    ['#ff9c1a', 4, 3, 17, 2],
    ['#ff9c1a', 3, 8, 8, 1],
    ['#222', 3, 10, 11, 4],
    ['#222', 17, 8, 7, 7],
    ['#6c8fae', 3, 16, 5, 3],
    ['#8a6d5b', 9, 16, 5, 3],
  ],
  [
    '#fff',
    ['#ff9838', 0, 0, 36, 4],
    ['#111', 26, 1, 9, 2],
    ['#ff9838', 6, 6, 6, 1],
    ['#999', 6, 8, 14, 8],
    ['#c0392b', 23, 8, 6, 1],
    ['#777', 23, 10, 7, 5],
  ],
  [
    '#fff',
    ['#777', 4, 4, 5, 5],
    ['#333', 11, 4, 9, 2],
    ['#999', 11, 7, 17, 2],
    ['#35c84a', 0, 11, 36, 8],
    ['#fff', 4, 13, 12, 2],
  ],
  [
    '#fff',
    ['#777', 16, 3, 5, 5],
    ['#222', 14, 10, 9, 1],
    ['#4a55d8', 16, 13, 5, 1],
    ['#222', 12, 17, 12, 2],
  ],
  [
    '#fff',
    ['#111', 9, 2, 8, 2],
    ['#777', 9, 5, 17, 2],
    ['#a98a6e', 9, 10, 5, 4],
    ['#3f6b35', 15, 10, 5, 7],
    ['#8a6d5b', 21, 10, 5, 4],
    ['#b5603f', 9, 15, 5, 4],
  ],
];
const FOLDERS = ['#f2b61d', '#d3202a', '#1d9e75', '#7f4fc9', '#d4537e', '#378add'];

/** One small screen on the wall: a year, or something else someone has to keep an eye on. */
function feed(p: Pen, x: number, y: number, index: number, time: number) {
  const kind = index % 13;
  const page = PAGES[[0, 4, 1, 5, -1, 2, 7, 3, -2, 6, -3, 7, -4][kind]];
  if (page) {
    const [paper, ...marks] = page;
    p.box(paper, x, y, 36, 22);
    for (const [color, mx, my, mw, mh] of marks) p.box(color, x + mx, y + my, mw, mh);
    // Every one of them has its own crew, and its own red marker.
    p.box(kind ? '#bbb' : '#a86a14', x + 1, y + 19, 34, 1);
    p.box('#e8002d', x + 3 + ((index * 11) % 29), y + 18, 1, 4);
    for (let i = 0; i < 4; i++) {
      const at = (time * (5 + i * 2) + i * 13 + index * 7) % 68;
      const dx = at < 34 ? at : 68 - at;
      const dy = 5 + ((i * 5 + index * 3) % 13);
      p.box('#2c4a82', x + 1 + dx, y + dy, 1, 2);
      p.box(FOLDERS[(i + index) % 6], x + 1 + dx, y + dy - 1, 1, 1);
    }
    return;
  }
  p.box('#10131f', x, y, 36, 22);
  if (kind === 4) {
    // Someone else, at another desk.
    bands(p, ['#241e47', '#2b2250', '#392a5e'], x, y, 36, 15);
    p.box('#55312c', x, y + 15, 36, 2);
    p.box('#fff', x + 11, y + 4, 14, 9);
    p.oval('#8b8d8c', x + 18, y + 14, 3, 3);
    p.box('#2c4a82', x + 14, y + 16 + (Math.floor(time * 6) % 2), 8, 6);
  } else if (kind === 8) {
    // Snow, and nobody has noticed.
    for (let i = 0; i < 150; i++) {
      const n = Math.abs(Math.sin(i * 91.7 + Math.floor(time * 12) * 7.3)) * 792;
      p.box(
        i % 3 ? '#556' : '#ccd',
        x + (Math.floor(n) % 36),
        y + (Math.floor(n * 7.7) % 22),
        1,
        1
      );
    }
  } else if (kind === 10) {
    for (let i = 0; i < 8; i++) {
      const high = 3 + i * 1.8 + Math.sin(time * 2 + i) * 1.5;
      p.box(i > 6 ? '#ff3a4f' : '#3fd07c', x + 3 + i * 4, y + 20 - high, 3, high);
    }
  } else {
    // The zucchini's line is still open.
    p.box('#2b2140', x, y, 36, 22);
    const ring = Math.floor(time * 10) % 20 < 8 ? Math.floor(time * 20) % 2 : 0;
    zucchini(p, x + 16 + ring, y + 15);
  }
}

/** The second: all of the screens, and one who watches them. */
export function control(size: Size): Scene {
  const { vw, vh, wide, tall } = size;
  const standing = vh > vw;
  const hole = screen(size, 0.22, 0, -vh * (standing ? 0.1 : 0.12));
  const top = hole.y + hole.h + (standing ? 40 : 28);
  const sign: Rect = { x: -44, y: hole.y - (standing ? 38 : 34), w: 88, h: 25 };
  const middle = hole.y + hole.h / 2;

  const feeds: [x: number, y: number][] = [];
  const near = (a: Rect, x: number, y: number) =>
    x < a.x + a.w + 7 && x + 36 > a.x - 7 && y < a.y + a.h + 7 && y + 22 > a.y - 7;
  // Columns to both sides of the screen in the middle, and rows from it up and down.
  const first = hole.w / 2 + 12;
  for (let row = -6; row < 7; row++)
    for (let col = 0; col < 8; col++)
      for (const side of [-1, 1]) {
        const x = side > 0 ? first + col * 45 : -first - 36 - col * 45;
        const y = Math.round(middle - 11 + row * 31);
        if (Math.abs(x + 18) > wide / 2 + 18 || y < -tall / 2 - 22 || y + 26 > top) continue;
        if (!near(hole, x, y) && !near(sign, x, y)) feeds.push([x, y]);
      }
  // The ones by the screen in the middle say the most, so they are dealt first.
  feeds.sort(
    (a, b) => Math.hypot(a[0] + 18, a[1] + 11 - middle) - Math.hypot(b[0] + 18, b[1] + 11 - middle)
  );

  const body = once(arms => {
    const who = new Pen(130, 160);
    timm(who, 0, -20, false, arms as Arms, true);
    back(who, 0, -8);
    chair(who, 0, -8);
    const lit = new Pen(130, 160);
    lit.lit(who, '#9fe8ff', '#06142a80');
    return lit;
  });

  return scene(
    size,
    hole,
    p => {
      bands(
        p,
        ['#0a1220', '#0c1626', '#0e1a2c', '#101e32', '#122238'],
        -wide / 2,
        -tall / 2,
        wide,
        tall
      );
      for (let x = -Math.ceil(wide / 90) * 45; x < wide / 2; x += 45)
        p.box('#0a1019', x - 1, -tall / 2, 2, tall);
      for (const [x, y] of feeds) {
        p.box('#05080e', x - 3, y - 3, 42, 29);
        p.box('#2a3548', x - 3, y - 3, 42, 1);
        // Wires, all the way down.
        p.limb('#05080e', x + 18, y + 25, x + 14, y + 33, 0.6);
      }
      monitor(p, hole);
      p.glow('#bfe4ff', 0, middle, hole.w * 1.5, hole.h * 1.4, 0.3, 6);
      // Counted since the start.
      p.box('#05080e', sign.x - 1, sign.y - 1, sign.w + 2, sign.h + 2);
      p.box('#e9e6de', sign.x, sign.y, sign.w, sign.h);
      p.write('#23303f', 'DAYS WITHOUT', sign.x + 3, sign.y + 3);
      p.write('#23303f', '"YOU\'RE ABSOLUTELY', sign.x + 1, sign.y + 10);
      p.write('#23303f', 'RIGHT"', sign.x + 3, sign.y + 17);
      p.box('#2b0a10', sign.x + sign.w - 14, sign.y + 9, 11, 13);
      // The floor, then the console.
      p.box('#0b1119', -wide / 2, top + 40, wide, tall);
      for (let y = top + 48; y < tall / 2; y += 10) p.box('#121c29', -wide / 2, y, wide, 1);
      p.box('#0a0f17', -wide / 2, top + 12, wide, 30);
      p.box('#1c2737', -wide / 2, top, wide, 12);
      p.box('#34455c', -wide / 2, top, wide, 2);
      p.box('#121b28', -wide / 2, top + 11, wide, 1);
      p.box('#0a0f17', -28, top + 3, 56, 7);
      for (let row = 0; row < 3; row++)
        for (let x = -26; x < 25; x += 4) p.box('#43546d', x + row, top + 4 + row * 2, 3, 1);
      // It has been a long shift.
      const cups = ['#e9e6de', '#d8503f', '#e9e6de', '#f2b61d', '#5f8fd0'];
      const side = standing ? 40 : 52;
      cups.forEach((color, i) =>
        mug(p, -side - (i % 3) * 11 - (i > 2 ? 5 : 0), top + 5 - (i > 2 ? 8 : 0), color)
      );
      ['#ffe066', '#ff9db0', '#9be5a8', '#ffe066'].forEach((color, i) => {
        const [x, y] = [side - 8 + i * 13, top + 1 + (i % 2)];
        p.box(color, x, y, 10, 8);
        p.box('#0005', x + 2, y + 2, 6, 1);
        p.box('#0005', x + 2, y + 4, 3 + (i % 3), 1);
      });
      p.glow('#4aa8ff', 0, top + 2, vw * 0.5, 14, 0.35, 5);
    },
    (p, { time }) => {
      feeds.forEach(([x, y], i) => feed(p, x, y, i, time));
      p.box('#ff3a4f', sign.x + sign.w - 11, sign.y + 11, 5, 9);
      p.box('#2b0a10', sign.x + sign.w - 9, sign.y + 13, 1, 5);
      for (let x = -Math.ceil(wide / 16) * 8, i = 0; x < wide / 2; x += 8, i++)
        if (Math.sin(i * 12.9 + Math.floor(time * 2 + i * 0.37)) > 0.2)
          p.box(
            ['#3fd07c', '#ffd27a', '#ff3a4f', '#6fb6ff'][i % 4],
            x,
            top + 16 + (i % 3) * 5,
            2,
            1
          );
    },
    (p, { seen, time }) => {
      const waves = seen > 0.5 && seen < 2.8;
      const who = body(waves ? (Math.floor(seen * 5) % 2 ? 'wave' : 'wave1') : 'type');
      const bob = waves ? 0 : Math.floor(time * 6) % 2;
      p.ctx.drawImage(who.canvas, -65, top + 10 - 60 + bob);
    },
    {
      mouth: { x: -30, y: top - 26 },
      says: seen => (seen > 0.7 && seen < 3.2 ? 'one sec.' : undefined),
    }
  );
}

/** The third: the only one with a real window, and nobody in the chair. Well. */
export function quiet(size: Size): Scene {
  const { vw, vh, wide, tall } = size;
  const standing = vh > vw;
  const hole = standing ? screen(size, 0.27, 24, 0) : screen(size, 0.26, vw * 0.19, -vh * 0.12);
  const top = hole.y + hole.h + 11;
  const view: Rect = standing
    ? { x: -vw / 2 + 8, y: -vh / 2 + 16, w: vw - 16, h: hole.y + vh / 2 - 40 }
    : { x: -vw / 2 + 12, y: -vh / 2 + 9, w: vw / 2 - 10, h: top + vh / 2 - 13 };
  const seat = { x: standing ? -22 : -6, y: top + (standing ? 12 : 6) };
  const far = view.y + view.h * 0.62;
  const sun = { x: view.x + view.w * 0.36, y: far - 5 };
  const ridge = (x: number) => {
    const t = (x - view.x) / view.w;
    return view.y + view.h * (0.86 - 0.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) ** 2);
  };

  return scene(
    size,
    hole,
    p => {
      bands(
        p,
        ['#4b2f4c', '#54344f', '#5d3a52', '#663f54', '#6f4556'],
        -wide / 2,
        -tall / 2,
        wide,
        tall
      );
      // A floor of planks, and the evening lying on it.
      const floor = top + 40;
      p.box('#4a2b2c', -wide / 2, floor, wide, tall);
      p.box('#2f1b22', -wide / 2, floor - 3, wide, 3);
      for (let y = floor + 6, i = 0; y < tall / 2; y += 9, i++) {
        p.box('#3d2328', -wide / 2, y, wide, 1);
        for (let x = -wide / 2 + ((i * 37) % 60); x < wide / 2; x += 60)
          p.box('#3d2328', x, y - 8, 1, 8);
      }

      p.box('#2b1a26', view.x - 4, view.y - 4, view.w + 8, view.h + 8);
      p.box('#8a5a55', view.x - 4, view.y - 4, view.w + 8, 1);
      p.ctx.save();
      p.ctx.beginPath();
      p.ctx.rect(Math.round(view.x), Math.round(view.y), Math.round(view.w), Math.round(view.h));
      p.ctx.clip();
      bands(
        p,
        [
          '#3a2d63',
          '#523570',
          '#713f79',
          '#96497a',
          '#bd5a70',
          '#dd7363',
          '#f1935c',
          '#fab765',
          '#ffd880',
        ],
        view.x,
        view.y,
        view.w,
        far - view.y + 3
      );
      for (const [cx, cy, cw] of [
        [0.72, 0.16, 26],
        [0.84, 0.2, 16],
        [0.2, 0.27, 20],
        [0.55, 0.4, 30],
      ]) {
        p.oval('#e0707a', view.x + view.w * cx, view.y + view.h * cy, cw, 2);
        p.oval('#ffb27e', view.x + view.w * cx + 3, view.y + view.h * cy + 1, cw - 6, 1);
      }
      p.glow('#ffcf70', sun.x, sun.y, view.w * 0.42, view.h * 0.4, 0.8, 7);
      p.oval('#fff3c0', sun.x, sun.y, 9, 9);
      // Mountains, one behind the other, and the water between them.
      const peaks = (color: string, base: number, high: number, step: number, from: number) => {
        for (let x = view.x; x < view.x + view.w; x++) {
          const n = (x - view.x + from) / step;
          const rise = Math.abs((((n % 2) + 2) % 2) - 1) ** 1.3 * high + Math.sin(n * 7) * 1.2;
          p.box(color, x, base - rise, 1, view.h);
        }
      };
      peaks('#9c4f74', far + 1, 15, 21, 9);
      peaks('#6b3a68', far + 3, 10, 13, 4);
      p.box('#f3a066', view.x, far + 2, view.w, 20);
      for (let i = 0; i < 16; i++)
        p.box(
          i % 3 ? '#ffd890' : '#c96c68',
          sun.x - 16 + ((i * 23) % 34),
          far + 3 + (i % 8) * 1.4,
          7 - (i % 4),
          1
        );
      p.box('#c96c68', view.x, far + 2, view.w, 1);
      for (let x = Math.floor(view.x); x < view.x + view.w; x++) {
        const y = ridge(x);
        p.box('#2f3d2c', x, y, 1, view.h);
        p.box('#ffcf70', x, y, 1, 1);
        if (x % 3) p.box('#5f6a35', x, y + 1, 1, 2 + (x % 4));
        if (!(x % 7)) p.box('#46532f', x, y + 7 + ((x * 5) % 9), 2, 1);
      }
      p.ctx.restore();

      // Its bars, its sill, and what it does to the wall.
      p.box('#2b1a26', view.x + view.w / 2 - 1, view.y, 3, view.h * 0.3);
      p.box('#2b1a26', view.x, view.y + view.h * 0.3, view.w, 2);
      p.box('#9b6a5c', view.x - 7, view.y + view.h + 4, view.w + 14, 3);
      p.box('#5a3440', view.x - 7, view.y + view.h + 7, view.w + 14, 2);
      p.glow(
        '#ff9a5a',
        view.x + view.w / 2,
        view.y + view.h / 2,
        view.w * 0.85,
        view.h * 0.9,
        0.35,
        7
      );

      // The desk, tidy for once.
      const from = standing ? -wide / 2 - 4 : view.x + view.w - 14;
      p.box('#2f1b22', from + 4, top + 7, wide + 4, 33);
      p.box('#3c232a', from + 4, top + 7, wide + 4, 4);
      p.box('#8a5340', from, top, wide + 4, 7);
      p.box('#c98a5e', from, top, wide + 4, 2);
      monitor(p, hole, 5);
      const right = hole.x + hole.w;
      if (standing) {
        mug(p, -vw / 2 + 12, top + 3, '#e9e6de');
      } else {
        plant(p, right + 24, top + 3, 20);
        shelf(p, right + 12, -vh * 0.24, Math.max(20, vw / 2 - right - 18));
        mug(p, right + 6, top + 4, '#e9e6de');
      }
      plant(p, view.x + 12, view.y + view.h + 4, 12);
      const light = standing ? '#ff9a5a' : '#ffb35a';
      p.ctx.globalCompositeOperation = 'screen';
      p.ctx.globalAlpha = 0.22;
      const [a, b] = [view.x + view.w * 0.2, view.x + view.w * 0.92];
      p.slope(light, floor + 4, a + 20, (a + b) / 2 + 14, 40, a + 42, (a + b) / 2 + 44);
      p.slope(light, floor + 4, (a + b) / 2 + 20, b + 14, 40, (a + b) / 2 + 52, b + 48);
      p.ctx.globalAlpha = 1;
      p.ctx.globalCompositeOperation = 'source-over';
      p.glow(
        '#bfe4ff',
        hole.x + hole.w / 2,
        hole.y + hole.h / 2,
        hole.w * 0.75,
        hole.h * 0.8,
        0.22,
        5
      );
    },
    (p, { time }) => {
      // He has all evening, and a while later there he goes again.
      const x = view.x - 5 + (view.w + 10) * ((time % 64) / 64);
      const y = ridge(x) + 1;
      p.ctx.save();
      p.ctx.beginPath();
      for (let k = 0; k < view.w; k++)
        p.ctx.rect(Math.round(view.x) + k, view.y, 1, ridge(view.x + k) + 1 - view.y);
      p.ctx.clip();
      rider(p, x, y, Math.floor(time * 3));
      p.ctx.restore();
      for (let i = 0; i < 3; i++) {
        const [bx, by] = [
          view.x + ((time * 2.2 + i * 6) % (view.w + 20)) - 6,
          view.y + view.h * 0.22 + i * 4 - (i % 2) * 7,
        ];
        if (bx < view.x || bx > view.x + view.w - 4) continue;
        const flap = Math.floor(time * 4 + i) % 2;
        p.box('#2b1a36', bx, by - flap, 1, 1);
        p.box('#2b1a36', bx + 1, by, 1, 1);
        p.box('#2b1a36', bx + 2, by - flap, 1, 1);
      }
      steam(p, standing ? -vw / 2 + 12 : hole.x + hole.w + 6, top + 3, time * 0.7);
      // Dust, where the light falls.
      for (let i = 0; i < 14; i++) {
        const [dx, dy] = [
          (i * 47 + time * 1.4) % (view.w + 30),
          (i * 31 + time * (0.8 + (i % 3) * 0.4)) % 70,
        ];
        p.box(
          `rgb(255 224 160/${0.2 + 0.2 * Math.sin(time + i)})`,
          view.x + dx,
          top - 24 + dy,
          1,
          1
        );
      }
    },
    (p, { seen, time }) => {
      back(p, seat.x, seat.y - 2);
      chair(p, seat.x, seat.y);
      const blinks = time % 4.3 < 0.16 || (time % 9.1 > 5 && time % 9.1 < 5.14);
      const hears = time % 6.7 < 0.25 || (seen > 0.3 && seen < 0.6);
      // Head on one side: she would like to help.
      const tilt = seen > 1 && seen < 2.6 ? 2 : 0;
      indy(p, seat.x, seat.y + 40, { shut: blinks, tilt, ear: hears ? 3 : 0 });
      const note = { x: hole.x + hole.w - 35, y: hole.y - 15 };
      p.box('#0003', note.x + 1, note.y + 1, 58, 19);
      p.box('#ffe89a', note.x, note.y, 58, 19);
      p.box('#f2d06b', note.x, note.y + 17, 58, 2);
      p.box('#fff9', note.x + 22, note.y - 3, 12, 5);
      p.write('#5a3a2c', 'GONE OUTSIDE.', note.x + 4, note.y + 3);
      p.write('#5a3a2c', 'ASK INDY.', note.x + 4, note.y + 10);
    }
  );
}
