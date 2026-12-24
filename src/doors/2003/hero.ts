/** How he moves. Nothing in here knows what he looks like. */
import type { Ledge, Level, Picture, Word } from './level';

export interface Input {
  /** -1, 0 or 1. */
  run: number;
  up: boolean;
  down: boolean;
  /** Seconds since down was pressed. */
  dive: number;
  jump: boolean;
  /** Seconds since jump was pressed. */
  pressed: number;
  /** How far up he would like to get, if he knows. */
  high: number;
}

export interface Hero {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  mode: 'ground' | 'air' | 'climb';
  /** What he stands on. On the ground without one, he is on the hills at the bottom. */
  ledge?: Ledge;
  word?: Word;
  photo?: Picture;
  /** The line he stood on when he decided to go through it. */
  through?: Ledge;
  /** Lines he has gone through without stopping, or 0 when he isn't at it. */
  stomp: number;
  /** Knees up, or already on the way down. */
  diving: boolean;
  /** The line under him is about to give, for this long. */
  stuck: number;
  /** Seconds he has been asked down, and seconds since he landed. */
  asked: number;
  landed: number;
  /** Next to the page, running on nothing to get back to it. */
  paddling: boolean;
  /** Seconds since his feet left the ground. */
  aloft: number;
  /** Seconds since he let go of a photo. */
  free: number;
  /** Seconds without anything to do. */
  still: number;
  /** Pixels run, for the legs. */
  stride: number;
  /** He pushed off, so letting go of the button cuts it short. */
  rising: boolean;
  /** Seconds in which he has no say, after something threw him. */
  flung: number;
  /** How high he last had something under his feet. */
  leftAt: number;
  skidding: boolean;
  sliding: boolean;
}

export interface Told {
  jumped(hero: Hero): void;
  landed(hero: Hero, speed: number): void;
  grabbed(hero: Hero): void;
  /** Straight through a line. */
  broke(hero: Hero, ledge: Ledge): void;
  slid(hero: Hero): void;
  /** The top of the window. */
  bonked(hero: Hero): void;
  /** The side of it. */
  bounced(hero: Hero): void;
}

const RUN = 235;
const PUSH = 1500;
const BRAKE = 2300;
const TURN = 3400;
const STEER = 1150;
const LIFT = 592;
/** With somewhere to be, he can do this. */
const HIGHEST = 860;
const GRAVITY = 1480;
const HEAVY = 2150;
const TERMINAL = 720;
/** Forgiveness: jump a little after the edge, or a little before the ground. */
const COYOTE = 0.1;
const BUFFER = 0.13;
const TOES = 5;
const CLIMB = 128;
/** From his soles to the top of his hat, and a bit. */
const HEADROOM = 56;
/** The first line takes a run-up. After that every line goes faster than the one before. */
const KNEES = 190;
const dash = (stomp: number) => Math.min(780, 270 + 60 * stomp);
/** Every line holds for a moment before it gives. */
const GIVES = 0.05;
/** Further down than this is another paragraph. He lands on it, and has to start over. */
const PARAGRAPH = 52;
/** Down for longer than this is more than one line. */
const ONWARD = 0.27;
/** How fast he gets back to the page, and how slowly he falls while he is at it. */
const PADDLE = 330;
const FLOAT = 170;
/** Next to the text there is nothing to stand on for longer than this. */
const MARGIN = 126;

export const newHero = (x: number, y: number): Hero => ({
  x,
  y,
  vx: 0,
  vy: 0,
  facing: 1,
  mode: 'air',
  aloft: 1,
  free: 1,
  still: 0,
  stride: 0,
  rising: false,
  flung: 0,
  leftAt: y,
  stomp: 0,
  diving: false,
  stuck: 0,
  asked: 0,
  landed: 0,
  paddling: false,
  skidding: false,
  sliding: false,
});

const toward = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

const height = ({ hills }: Level, x: number) =>
  hills[Math.min(hills.length - 1, Math.max(0, Math.round(x)))];

function wordAt({ words }: Ledge, x: number) {
  for (const word of words) if (x < word.x + word.width + 4) return word;
  return words.at(-1);
}

/** Thrown up at `lift`, to come down around `x` after about `long` seconds. */
export function fling(hero: Hero, x: number, lift: number, long: number) {
  hero.mode = 'air';
  hero.vy = -lift;
  hero.vx = (x - hero.x) / long;
  hero.facing = Math.sign(hero.vx) || 1;
  hero.flung = long;
  hero.ledge = hero.word = hero.photo = hero.through = undefined;
  hero.aloft = 1;
  hero.rising = hero.skidding = hero.sliding = hero.diving = false;
  hero.stomp = 0;
}

export function move(hero: Hero, input: Input, level: Level, told: Told, dt: number) {
  hero.flung = hero.mode === 'air' ? Math.max(0, hero.flung - dt) : 0;
  const run = hero.flung ? 0 : input.run;
  hero.aloft = hero.mode === 'air' ? hero.aloft + dt : 0;
  hero.free += dt;
  hero.landed = hero.mode === 'ground' ? hero.landed + dt : 0;
  hero.asked = input.down ? hero.asked + dt : 0;
  if (hero.mode !== 'air') hero.paddling = false;
  if (hero.mode !== 'air') hero.leftAt = hero.y;
  hero.still =
    run || input.up || input.down || input.jump || hero.mode !== 'ground' ? 0 : hero.still + dt;
  if (hero.mode === 'climb') climb(hero, input, level, told, dt);
  else {
    if (run) hero.facing = run;
    if (hero.mode === 'ground') walk(hero, input, level, told, dt);
    if (hero.mode === 'air') fly(hero, input, level, told, dt);
    if (hero.free > 0.25 && !hero.flung) reach(hero, input, level, told);
  }
  const edge = 12;
  if (hero.x < edge || hero.x > level.width - edge) {
    hero.x = Math.min(level.width - edge, Math.max(edge, hero.x));
    // The window is a box. Its sides throw him back to the text, so the way down is through it.
    const inside = hero.x > edge ? level.right - 90 : level.left + 90;
    const aside = Math.abs(inside - hero.x) > MARGIN && hero.y < level.foot;
    if (hero.mode === 'air' && aside) {
      // Most of the way back up, too, or the margin is a lift to the bottom.
      const lift = Math.sqrt(2 * GRAVITY * 0.75 * Math.max(0, hero.y - hero.leftAt));
      const kick = Math.min(1000, Math.max(480, lift));
      fling(hero, inside, kick, kick / GRAVITY + 0.24);
      told.bounced(hero);
    } else hero.vx = 0;
  }
  if (hero.mode === 'air' && hero.vy < 0 && hero.y < HEADROOM) {
    hero.y = HEADROOM;
    hero.vy = 0;
    hero.rising = false;
    told.bonked(hero);
  }
}

function leap(hero: Hero, input: Input, told: Told, lift = LIFT) {
  input.pressed = Infinity;
  hero.vy = -Math.max(lift, Math.min(HIGHEST, Math.sqrt(2 * GRAVITY * input.high)));
  hero.mode = 'air';
  hero.ledge = hero.word = hero.photo = hero.through = undefined;
  hero.aloft = COYOTE;
  hero.rising = true;
  hero.skidding = hero.sliding = hero.diving = false;
  hero.stomp = 0;
  told.jumped(hero);
}

function walk(hero: Hero, input: Input, level: Level, told: Told, dt: number) {
  const { run } = input;
  const { ledge } = hero;
  hero.word = ledge && wordAt(ledge, hero.x);
  const slick = !!hero.word?.link && Math.abs(hero.vx) > 60;
  if (slick && !hero.sliding) told.slid(hero);
  hero.sliding = slick;
  hero.skidding = !slick && run * hero.vx < 0 && Math.abs(hero.vx) > 60;
  if (slick) hero.vx = toward(hero.vx, Math.sign(run || hero.vx) * RUN * 1.4, 900 * dt);
  else if (!run) hero.vx = toward(hero.vx, 0, BRAKE * dt);
  else {
    const over = Math.abs(hero.vx) > RUN && run * hero.vx > 0;
    hero.vx = toward(hero.vx, run * RUN, (hero.skidding ? TURN : over ? 500 : PUSH) * dt);
  }
  let step = hero.vx * dt;
  if (!ledge) {
    const slope = (height(level, hero.x + 5) - height(level, hero.x - 5)) / 10;
    step /= Math.sqrt(1 + slope * slope * 0.35);
  }
  hero.x += step;
  hero.stride += Math.abs(hero.vx * dt);

  if (input.pressed < BUFFER) return leap(hero, input, told);
  if (!ledge) {
    hero.y = height(level, hero.x);
    return;
  }
  if (!input.down) hero.stomp = 0;
  const breath = hero.stomp ? 0.11 - 0.03 * hero.stomp : 0.2;
  if (input.dive < BUFFER || (input.down && hero.landed > breath)) return dive(hero, input);
  if (hero.x < ledge.left - TOES || hero.x > ledge.right + TOES) {
    hero.vy = 0;
    hero.mode = 'air';
    hero.ledge = hero.word = undefined;
    hero.rising = hero.sliding = hero.skidding = false;
  }
}

/** Down is a stomp. He pulls his knees up, and the line he stands on is not there for long. */
function dive(hero: Hero, input: Input) {
  input.dive = Infinity;
  hero.through = hero.ledge;
  hero.mode = 'air';
  hero.vy = hero.stomp ? dash(hero.stomp) : -KNEES;
  hero.aloft = COYOTE;
  hero.diving = true;
  hero.stomp++;
  hero.ledge = hero.word = undefined;
  hero.rising = hero.sliding = hero.skidding = false;
}

function fly(hero: Hero, input: Input, level: Level, told: Told, dt: number) {
  const run = hero.flung ? 0 : input.run;
  if (hero.aloft < COYOTE && input.pressed < BUFFER) leap(hero, input, told);
  if (hero.rising && !input.jump && hero.vy < 0) {
    hero.vy *= 0.45;
    hero.rising = false;
  }
  if (input.dive < BUFFER && !hero.diving && !hero.flung && hero.aloft > COYOTE) dive(hero, input);
  if (hero.stuck > 0) return void (hero.stuck -= dt);
  const over = Math.abs(hero.vx) > RUN && run * hero.vx > 0;
  const back = astray(hero, level);
  hero.paddling = back !== 0;
  if (back) {
    hero.facing = back;
    hero.diving = false;
    hero.vx = toward(hero.vx, back * PADDLE, 2600 * dt);
    hero.vy = Math.min(hero.vy, FLOAT);
    hero.stride += PADDLE * 1.6 * dt;
  } else if (hero.diving) hero.vx = toward(hero.vx, run * RUN * 0.4, BRAKE * dt);
  else if (run) hero.vx = toward(hero.vx, run * RUN, (over ? 160 : STEER) * dt);
  else if (!hero.flung) hero.vx = toward(hero.vx, 0, 420 * dt);

  // Light on the way up, a breath at the top, heavy on the way down.
  const pull = Math.abs(hero.vy) < 70 && input.jump ? GRAVITY * 0.5 : hero.vy < 0 ? GRAVITY : HEAVY;
  hero.vy += pull * dt;
  if (hero.diving) hero.vy = hero.vy < 0 ? hero.vy + pull * 0.5 * dt : dash(hero.stomp);
  else hero.vy = Math.min(TERMINAL, hero.vy);
  const from = hero.y;
  hero.x += hero.vx * dt;
  hero.y += hero.vy * dt;
  if (hero.vy < 0) return;

  const floor = height(level, hero.x);
  for (const ledge of level.ledges) {
    if (ledge.y < from - 0.5) continue;
    if (ledge.y > hero.y || ledge.y > floor) break;
    if (hero.x < ledge.left - TOES || hero.x > ledge.right + TOES) continue;
    const next = hero.asked > ONWARD && ledge.y - hero.leftAt < PARAGRAPH;
    if (hero.diving && (ledge === hero.through || next)) {
      hero.through = undefined;
      hero.y = hero.leftAt = ledge.y + 1;
      hero.stuck = GIVES / Math.sqrt(hero.stomp);
      told.broke(hero, ledge);
      hero.stomp++;
      return;
    }
    if (ledge.y - hero.leftAt >= PARAGRAPH) hero.stomp = 0;
    return land(hero, told, ledge.y, ledge);
  }
  if (hero.y >= floor) land(hero, told, floor);
}

/** Which way the page is, for someone who ran off the side of it and would miss all the rest. */
function astray({ x, y, vy, leftAt, flung }: Hero, { left, right, foot }: Level) {
  if (flung || vy < 0 || y < leftAt + 8 || y > foot - 24) return 0;
  return x < left - 8 ? 1 : x > right + 8 ? -1 : 0;
}

function land(hero: Hero, told: Told, y: number, ledge?: Ledge) {
  const speed = hero.vy;
  hero.y = y;
  hero.vy = 0;
  hero.mode = 'ground';
  hero.ledge = ledge;
  hero.word = ledge && wordAt(ledge, hero.x);
  hero.through = undefined;
  hero.aloft = hero.landed = 0;
  hero.diving = hero.paddling = false;
  told.landed(hero, speed);
}

/** Photos are the only walls there are. He holds on when he is asked up, and falls past otherwise. */
function reach(hero: Hero, input: Input, { photos }: Level, told: Told) {
  if (!input.up || input.down) return;
  for (const photo of photos) {
    if (hero.x < photo.left + 2 || hero.x > photo.right - 2) continue;
    if (hero.y < photo.top + 14 || hero.y > photo.bottom + 34) continue;
    hero.mode = 'climb';
    hero.photo = photo;
    hero.ledge = hero.word = hero.through = undefined;
    hero.y = Math.min(hero.y, photo.bottom);
    hero.vx = hero.vy = 0;
    hero.rising = hero.skidding = hero.sliding = hero.diving = false;
    hero.stomp = 0;
    return told.grabbed(hero);
  }
}

function climb(hero: Hero, input: Input, level: Level, told: Told, dt: number) {
  const photo = hero.photo!;
  if (input.pressed < BUFFER) {
    hero.free = 0;
    hero.vx = input.run * RUN;
    return leap(hero, input, told, LIFT * 0.92);
  }
  const rise = Number(input.down) - Number(input.up);
  hero.vx = toward(hero.vx, input.run * CLIMB * (input.up ? 0.5 : 1), 1200 * dt);
  hero.vy = toward(hero.vy, rise * CLIMB, 1400 * dt);
  hero.x += hero.vx * dt;
  hero.y += hero.vy * dt;
  hero.stride += (Math.abs(hero.vy) + Math.abs(hero.vx)) * dt;
  if (hero.y <= photo.top) {
    hero.vx = input.run * CLIMB;
    hero.vy = 0;
    hero.photo = undefined;
    const top = level.ledges.find(
      ({ y, left, right }) => y === photo.top && left <= photo.left && right >= photo.right
    )!;
    return land(hero, told, photo.top, top);
  }
  if (hero.y > photo.bottom + 4 || hero.x < photo.left - 2 || hero.x > photo.right + 2) {
    hero.mode = 'air';
    hero.free = 0;
    hero.aloft = 0;
    hero.photo = undefined;
  }
}
