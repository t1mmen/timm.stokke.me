/**
 * Tiny Timm and Indy, a pixel at a time. Nobody draws eight run frames by hand
 * twice: a pose says where the hands, feet and head are, and the limbs follow.
 */

/** One drawn pixel is this many on the page, which makes him two lines of text tall. */
export const PIXEL = 2;
const SIZE = 30;
/** The point between the feet, in drawn pixels. */
const ORIGIN = { x: 15, y: 25 };

const INK: Record<string, string> = {
  '#': '#17131a', // the line around everyone
  '+': '#fff', // and around that
  g: '#8b8d8c', // beanie
  G: '#747675',
  l: '#a9aba9',
  R: '#d3202a', // the little red label on it
  h: '#3a261a',
  s: '#f2bd93',
  S: '#dc9f76',
  b: '#8a5f45', // stubble
  m: '#fff',
  W: '#fff', // the white aviators
  D: '#2b2a33',
  n: '#2c4a82', // jacket
  N: '#1f3664',
  j: '#4a6a8a',
  J: '#38536f',
  w: '#e9e6de', // shoes
  // Indy
  a: '#90725a',
  A: '#5e4636',
  p: '#c08f82',
  c: '#dcc7a6',
  u: '#4a3b38', // muzzle
  k: '#1c1618',
};

type Point = readonly [x: number, y: number];
interface Pose {
  /** Where the jacket is, from its place in a standing figure. */
  body?: Point;
  head?: Point;
  /** Near foot and far foot, then near hand and far hand, from the point between the feet. */
  feet: readonly [Point, Point];
  hands: readonly [Point, Point];
  face?: keyof typeof HEADS;
}

const HEADS = {
  front: [
    '...lgggg..',
    '..lgGgGgg.',
    '.lgGgGgGgg',
    '.GGGGGGGGG',
    '.RsWWWWWWW',
    '.hsDDDWDDD',
    '.hssDDsDDs',
    '.hbbsmmmb.',
    '..bbbbbbb.',
  ],
  up: [
    '..lgggg...',
    '.lgGgGgg..',
    'lgGgGgGggg',
    'GGGGGWWWWW',
    '.RssDDDWDD',
    '.hsssDDsDD',
    '.hssssmmm.',
    '..bbbbbbb.',
    '...bbbbb..',
  ],
  effort: [
    '...lgggg..',
    '..lgGgGgg.',
    '.lgGgGgGgg',
    '.GGGGGGGGG',
    '.RsWWWWWWW',
    '.hsDDDWDDD',
    '.hssDDsDDs',
    '.hbbskkkb.',
    '..bbbbbbb.',
  ],
  /** Over the edge of whatever he stands on. */
  down: [
    '...lgggg..',
    '..lgGgGgg.',
    '.lgGgGgGgg',
    '.gGgGgGgGg',
    '.GGGGGGGGG',
    '.RhWWWWWWW',
    '.hsDDDWDDD',
    '..bbsmmmb.',
  ],
  back: [
    '..lgggg...',
    '.lgGgGgg..',
    'lgGgGgGgg.',
    'GGGGGGGGG.',
    '.hhhhhhhR.',
    '.hhhhhhhs.',
    '.shhhhhhs.',
    '..shhhhs..',
    '...ssss...',
  ],
} as const;

const JACKET = ['.nnnnnn.', 'nnnnnnnN', 'NNNNNNNN', 'nnnnnnnN', '.NNNNNN.'];

const run = (near: Point, far: Point, bob: number): Pose => ({
  body: [1, bob],
  head: [2, bob],
  feet: [near, far],
  // Arms go against the legs.
  hands: [
    [far[0] * 0.9 + 1, -7 + bob - Math.max(0, far[0]) * 0.4],
    [near[0] * 0.9 + 1, -7 + bob - Math.max(0, near[0]) * 0.4],
  ],
});
/** One leg through a stride: planted and carried back, then lifted and thrown forward. */
const STRIDE: Point[] = [
  [5, -1],
  [3, 0],
  [0, 0],
  [-3, 0],
  [-6, -1],
  [-6, -3],
  [-2, -4],
  [3, -3],
];
const BOB = [0, 1, 0, -1, 0, 1, 0, -1];

const POSES = {
  idle: {
    feet: [
      [-2, 0],
      [2, 0],
    ],
    hands: [
      [-3, -5],
      [5, -5],
    ],
  },
  breathe: {
    head: [0, 1],
    feet: [
      [-2, 0],
      [2, 0],
    ],
    hands: [
      [-3, -4],
      [5, -4],
    ],
  },
  ...(Object.fromEntries(
    STRIDE.map((near, i) => [`run${i}`, run(near, STRIDE[(i + 4) % 8], BOB[i])])
  ) as Record<`run${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`, Pose>),
  rise: {
    body: [0, -1],
    head: [1, -1],
    feet: [
      [-3, 1],
      [3, -3],
    ],
    hands: [
      [5, -13],
      [-5, -7],
    ],
    face: 'up',
  },
  apex: {
    body: [0, -1],
    head: [1, -1],
    feet: [
      [-4, -2],
      [4, -3],
    ],
    hands: [
      [6, -10],
      [-6, -9],
    ],
  },
  fall: {
    body: [0, -1],
    head: [0, -1],
    feet: [
      [-3, -1],
      [4, 0],
    ],
    hands: [
      [6, -14],
      [-7, -13],
    ],
    face: 'effort',
  },
  /** Knees up. */
  tuck: {
    body: [0, -3],
    head: [1, -2],
    feet: [
      [-2, -4],
      [3, -4],
    ],
    hands: [
      [5, -12],
      [-5, -12],
    ],
    face: 'effort',
  },
  /** Both feet first. */
  stomp: {
    body: [0, -2],
    head: [0, -2],
    feet: [
      [-2, 1],
      [1, 1],
    ],
    hands: [
      [5, -17],
      [-7, -17],
    ],
    face: 'effort',
  },
  peer: {
    head: [2, 2],
    feet: [
      [-2, 0],
      [2, 0],
    ],
    hands: [
      [-4, -6],
      [6, -5],
    ],
    face: 'down',
  },
  land: {
    body: [0, 2],
    head: [1, 3],
    feet: [
      [-4, 0],
      [4, 0],
    ],
    hands: [
      [-6, -3],
      [7, -3],
    ],
  },
  skid: {
    body: [-2, 1],
    head: [-3, 1],
    feet: [
      [4, 0],
      [6, 0],
    ],
    hands: [
      [4, -9],
      [-7, -8],
    ],
    face: 'effort',
  },
  surf: {
    body: [-1, 2],
    head: [-1, 2],
    feet: [
      [-5, 0],
      [5, 0],
    ],
    hands: [
      [7, -7],
      [-8, -8],
    ],
  },
  climb0: {
    feet: [
      [-3, -3],
      [3, 0],
    ],
    hands: [
      [-5, -10],
      [5, -16],
    ],
    face: 'back',
  },
  climb1: {
    feet: [
      [-3, 0],
      [3, -3],
    ],
    hands: [
      [-5, -16],
      [5, -10],
    ],
    face: 'back',
  },
  sit: {
    body: [-1, 3],
    head: [-1, 3],
    feet: [
      [5, 0],
      [7, 0],
    ],
    hands: [
      [-6, -1],
      [4, -2],
    ],
  },
  gaze: {
    body: [-1, 3],
    head: [-1, 3],
    feet: [
      [5, 0],
      [7, 0],
    ],
    hands: [
      [-6, -1],
      [4, -2],
    ],
    face: 'up',
  },
  nap: {
    body: [-1, 3],
    head: [1, 5],
    feet: [
      [5, 0],
      [7, 0],
    ],
    hands: [
      [2, -2],
      [4, -2],
    ],
  },
  wave: {
    feet: [
      [-2, 0],
      [2, 0],
    ],
    hands: [
      [7, -15],
      [-4, -5],
    ],
  },
  wave1: {
    feet: [
      [-2, 0],
      [2, 0],
    ],
    hands: [
      [9, -13],
      [-4, -5],
    ],
  },
  reach: {
    feet: [
      [-2, 0],
      [2, 0],
    ],
    hands: [
      [0, -18],
      [-4, -5],
    ],
    face: 'up',
  },
} satisfies Record<string, Pose>;

/** Square, with bat ears and a big black muzzle. */
const DOG_HEAD = [
  '..AA.....AA',
  '.AppA...AppA',
  '.AppA...AppA',
  '.AapaaaaapaA',
  'aaaaAaaaAaaa',
  'aaawkaaawkaa',
  'aaauuukuuuaa',
  'AauuukkkuuuA',
  '.AuuuuuuuuA.',
  '..uukkkkuu..',
];
const DOG_SHUT = DOG_HEAD.with(5, 'aaAAAaaAAAaa');
interface DogPose {
  head: Point;
  body: readonly string[];
  at: Point;
  legs: Point[];
  shut?: boolean;
}
const LOAF = ['.aaaaaaaaa', 'aaAaaAaaaa', 'aAaaAaaAcc', 'aaaAaaAacc', 'AAaaaaaac.', '.AAAAAAA..'];
const SEAT = [
  '...aaaaa..',
  '..aAaaaac.',
  '.aaaAaacc.',
  'aaAaaaacc.',
  'aAaaAaacc.',
  'aaaaaaacc.',
  'AAAaAAaca.',
];
const trot = (i: number): DogPose => {
  const legs = [0, 3, 5, 2].map((phase, k): Point => {
    const [x, y] = STRIDE[(i * 2 + phase) % 8];
    return [(k < 2 ? -5 : 2) + x * 0.4, Math.round(y * 0.6)];
  });
  return { head: [-2, -15 - (i % 2)], body: LOAF, at: [-9, -9 - (i % 2)], legs };
};
const DOG_POSES = {
  dog: {
    head: [-2, -15],
    body: LOAF,
    at: [-9, -9],
    legs: [
      [-5, 0],
      [-3, 0],
      [1, 0],
      [3, 0],
    ],
  },
  dog0: trot(0),
  dog1: trot(1),
  dog2: trot(2),
  dog3: trot(3),
  dogLeap: {
    head: [-1, -17],
    body: LOAF,
    at: [-9, -10],
    legs: [
      [-8, -1],
      [-6, -1],
      [4, -3],
      [5, -2],
    ],
  },
  dogSit: { head: [-3, -16], body: SEAT, at: [-8, -7], legs: [[1, 0]] },
  dogGaze: { head: [-4, -17], body: SEAT, at: [-8, -7], legs: [[1, 0]] },
  dogNap: { head: [0, -9], body: LOAF, at: [-10, -5], legs: [], shut: true },
  dogNap1: { head: [0, -9], body: LOAF, at: [-10, -6], legs: [], shut: true },
} satisfies Record<string, DogPose>;

export type Frame = keyof typeof POSES | keyof typeof DOG_POSES;
export type Sprites = Record<Frame, { right: HTMLCanvasElement; left: HTMLCanvasElement }>;

/** Where the dot of the i sits: on top of his hat, in pixels from his feet. */
export function crown(frame: Frame): Point {
  const { head = [0, 0] } = (POSES as Record<string, Pose>)[frame] ?? {};
  return [(head[0] + 0.5) * PIXEL, (head[1] - 21) * PIXEL];
}

type Grid = (string | undefined)[];

function dab(grid: Grid, x: number, y: number, ink: string) {
  const px = Math.round(x) + ORIGIN.x;
  const py = Math.round(y) + ORIGIN.y;
  if (px >= 0 && px < SIZE && py >= 0 && py < SIZE) grid[py * SIZE + px] = ink;
}
function stamp(grid: Grid, art: readonly string[], x: number, y: number) {
  art.forEach((row, j) =>
    [...row].forEach((ink, i) => ink !== '.' && dab(grid, x + i, y + j, ink))
  );
}
function limb(grid: Grid, from: Point, to: Point, ink: string, thick = 2) {
  const steps = Math.max(
    1,
    Math.round(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])))
  );
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t;
    for (let k = 0; k < thick; k++) dab(grid, x + k, y, ink);
  }
}

function person({ body = [0, 0], head = [0, 0], feet, hands, face = 'front' }: Pose) {
  const grid: Grid = [];
  const hip = -5 + body[1];
  const shoulder = -9 + body[1];
  const leg = ([x, y]: Point, side: number, ink: string) => {
    limb(grid, [side + body[0], hip], [x, y - 2], ink);
    stamp(grid, face === 'back' ? ['ww'] : ['www'], Math.round(x), Math.round(y) - 1);
  };
  const arm = ([x, y]: Point, side: number, ink: string) => {
    limb(grid, [side + body[0], shoulder], [x, y], ink);
    stamp(grid, ['ss'], x, y);
  };
  arm(hands[1], face === 'back' ? 3 : 2, 'N');
  leg(feet[1], 1, 'J');
  leg(feet[0], -2, 'j');
  stamp(grid, JACKET, -4 + body[0], -10 + body[1]);
  stamp(grid, HEADS[face], -5 + head[0], -19 + head[1]);
  arm(hands[0], face === 'back' ? -5 : -3, 'n');
  return grid;
}

function dog({ head, body, at, legs, shut }: DogPose) {
  const grid: Grid = [];
  legs.forEach(([x, y], i) => limb(grid, [x, -4], [x, y - 1], i % 2 ? 'A' : 'a'));
  stamp(grid, body, ...at);
  stamp(grid, shut ? DOG_SHUT : DOG_HEAD, ...head);
  return grid;
}

/** A dark line around him and a white one around that, like a sticker, so he reads on text. */
function edge(grid: Grid, ink: string): Grid {
  const out = grid.slice();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      if (grid[i]) continue;
      if (
        (x && grid[i - 1]) ||
        (x < SIZE - 1 && grid[i + 1]) ||
        (y && grid[i - SIZE]) ||
        (y < SIZE - 1 && grid[i + SIZE])
      )
        out[i] = ink;
    }
  return out;
}

function print(grid: Grid, flip: boolean, inks = INK) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  edge(edge(grid, '#'), '+').forEach((ink, i) => {
    if (!ink) return;
    const x = i % SIZE;
    ctx.fillStyle = inks[ink];
    ctx.fillRect(flip ? SIZE - 1 - x : x, Math.floor(i / SIZE), 1, 1);
  });
  return canvas;
}

export function drawSprites(): Sprites {
  const grids = [
    ...Object.entries(POSES).map(([name, pose]) => [name, person(pose)] as const),
    ...Object.entries(DOG_POSES).map(([name, pose]) => [name, dog(pose)] as const),
  ];
  return Object.fromEntries(
    grids.map(([name, grid]) => [name, { right: print(grid, false), left: print(grid, true) }])
  ) as Sprites;
}

/** Something to wear, from the top left of the beanie. Its inks are digits, so they don't mix with his. */
export interface Hat {
  art: readonly string[];
  x: number;
  y: number;
  inks: Record<string, string>;
}
/** One frame of him, looking right, in someone else's hat. */
export function drawWearing(name: Frame, hat?: Hat) {
  if (!(name in POSES)) return print(dog((DOG_POSES as Record<string, DogPose>)[name]), false);
  const pose = (POSES as Record<string, Pose>)[name];
  const [x, y] = pose.head ?? [0, 0];
  const grid = person(pose);
  if (hat) stamp(grid, hat.art, -5 + x + hat.x, -19 + y + hat.y);
  return print(grid, false, { ...INK, ...hat?.inks });
}
/** How it is printed: squares this wide, with his feet this far in and down. */
export const PRINT = { size: SIZE, x: ORIGIN.x + 0.5, y: ORIGIN.y };

/** Feet at `x`, `y`. Stretching keeps them there. */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: Sprites[Frame],
  x: number,
  y: number,
  facing: number,
  wide = 1,
  tall = 1
) {
  const w = PIXEL * wide;
  const h = PIXEL * tall;
  const left = facing > 0 ? ORIGIN.x : SIZE - 1 - ORIGIN.x;
  ctx.drawImage(
    facing > 0 ? sprite.right : sprite.left,
    x - (left + 0.5) * w,
    y - ORIGIN.y * h,
    SIZE * w,
    SIZE * h
  );
}
