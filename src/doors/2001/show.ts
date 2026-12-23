import { PHOTO } from './cutout';
import { BLACK, RED, WHITE, type Studio } from './gl';
import type { Ink } from './ink';
import { ROW, WHOLE, type typesetter, type Word } from './letters';
import { CUE, ERASE, SHOTS } from './score';
import { CROWD, VICTIMS } from './shaders';

/** Where the photo was on the page when the door opened, or is now: left, top, width. */
export interface Home {
  x: number;
  y: number;
  w: number;
  /** Where the red marker stands on the time strip. */
  mark: number;
}
interface Props {
  gl: Studio;
  ink: Ink;
  set: Awaited<ReturnType<typeof typesetter>>['set'];
  photo: HTMLImageElement;
  /** The photo before it says for whom. */
  boast: HTMLCanvasElement;
  sticker: HTMLCanvasElement;
  home: () => Home;
  calm: boolean;
}

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 until `from`, 1 from `to` on, and slowest where it lands. */
const land = (beat: number, from: number, to: number) =>
  1 - (1 - clamp((beat - from) / (to - from))) ** 3;
const both = (t: number) => t * t * (3 - 2 * t);
/** 1 on the beat it happens, gone soon after. */
const ring = (beat: number, at: number, speed = 5) =>
  beat < at ? 0 : Math.exp((at - beat) * speed);
/** Whole steps, taken quickly on the beat. */
const stepped = (beat: number, hold = 0.7) =>
  Math.floor(beat) + mix(beat % 1, 1 - (1 - (beat % 1)) ** 4, hold);

/** The words are the ones that were on the picture all along. */
const SENTENCE = 'CLICK TO CONTINUE TO THE MILLENNIUMS BIGGEST EGO BOOST'.split(' ');

/** What the crosshair is checking, in the photo's own pixels. */
const CHECKS = [
  { at: 4, word: 'SWEATER', x: 385, y: 74, w: 122, h: 178, verdict: 'OK', known: 5 },
  { at: 6, word: 'HAIRCUT', x: 398, y: 1, w: 66, h: 38, verdict: 'OK', known: 7 },
  { at: 8, word: 'MODESTY', x: 0, y: 0, w: 44, h: 44, verdict: 'NOT FOUND', known: 10.5 },
  { at: 12, word: 'EGO', x: 343, y: 1, w: 226, h: 311, verdict: '', known: 99 },
];
/** Everywhere it looks for modesty. */
const LOOKS = [430, 30, 470, 130, 520, 90, 400, 200, 350, 60, 180, 120];
const PERCENT = [0, 0, 1, 4, 11, 18, 26, 31, 40, 41, 41, 62, 97, 98, 99, 99];

/** When the letters of EGO come down. */
export const LANDINGS = [50, 52, 54];
/** Beats at which the camera steps back from the planet, and how far away that is. */
const DISTANCES = [32, 5, 36, 9, 38, 14, 40, 24, 44, 28, 48, 30];
/**
 * How big the biggest word is when it arrives, and after every beat from the shove on.
 * Parts of the screen: its width, its height, and what is left under it.
 */
const GROWTH = {
  wide: [0.5, 0.3, 0.05, 0.64, 0.4, 0.05, 0.78, 0.54, 0.04, 0.91, 0.72, 0.03, 0.97, 0.95, 0.025],
  tall: [0.86, 0.15, 0.29, 0.88, 0.24, 0.25, 0.9, 0.38, 0.19, 0.93, 0.54, 0.14, 0.96, 0.78, 0.11],
};
const STEPS = GROWTH.wide.length / 3;
/** Beats at which it grows. */
const SHOVES = Array.from({ length: STEPS - 1 }, (_, i) => CUE.shove + i);

export function show({ gl, ink, set, photo, boast, sticker, home, calm }: Props) {
  const word = (text: string) => {
    const made = set(text);
    gl.ready(made);
    return made;
  };
  const [CLICK, TO, CONTINUE, , THE, , BIGGEST, EGO, BOOST] = SENTENCE.map(word);
  const MILLENNIUMS = word('MILLENNIUMS');
  const STACKED = word('MILLEN\nNIUMS');
  const recap = [CLICK, TO, CONTINUE, TO, THE, MILLENNIUMS, BIGGEST, EGO, BOOST];
  const flown: { word: Word; at: number; until: number; from: [number, number, number] }[] = [
    { word: CLICK, at: 18, until: 19.7, from: [0, 0, -75] },
    { word: TO, at: 20, until: 20.7, from: [-40, 0, 0] },
    { word: CONTINUE, at: 21, until: 23.4, from: [0, 0, -75] },
    { word: TO, at: 26, until: 26.7, from: [40, 0, 0] },
    { word: THE, at: 27, until: 27.6, from: [0, 30, 0] },
  ];

  const size = ink.size;
  const tall = () => size.h > size.w;
  const kicked = { x: 0, y: 0 };
  const numbers = new Intl.NumberFormat('en-US');

  // ── The sheet of paper, before anything is loaded ─────────────────────────

  /** A camera over the photo: which of its pixels is mid-screen, and how big one is. */
  const over = { x: 0, y: 0, scale: 1 };
  const px = (x: number) => size.w / 2 + (x - over.x) * over.scale;
  const py = (y: number) => size.h / 2 + (y - over.y) * over.scale;

  function aim(beat: number) {
    const { x, w } = home();
    // Opened with the page scrolled? His head comes down into view first.
    const y = mix(home().y, Math.max(home().y, 12), land(beat, 0, 1.5));
    const s0 = w / PHOTO.wide;
    const s1 = tall()
      ? Math.min(size.w / 285, (size.h * 0.52) / PHOTO.ground)
      : Math.min((size.w * 0.94) / PHOTO.wide, (size.h * 0.86) / PHOTO.tall);
    const t = both(clamp((beat - 3) / 1));
    const push = 1 + 0.1 * both(clamp((beat - 12) / 4));
    over.scale = Math.exp(mix(Math.log(s0), Math.log(s1), t)) * push;
    const x1 = tall() ? 443 : 286;
    const y1 = tall() ? (size.h / 2 - 76) / s1 : 160;
    over.x = mix((size.w / 2 - x) / s0, mix(x1, 432, push * 4 - 4), t);
    over.y = mix((size.h / 2 - y) / s0, y1, t);
  }

  function sheet(beat: number) {
    const { ctx } = ink;
    aim(beat);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-50, -50, size.w + 100, size.h + 100);

    // The paper spreads from his feet until there is nothing else.
    const step = PHOTO.grid.step * over.scale;
    const reach = land(beat, 0, 3) * Math.hypot(size.w, size.h);
    const ox = px(PHOTO.grid.x);
    const oy = py(PHOTO.grid.y);
    for (let x = ox - Math.ceil(ox / step) * step; x < size.w; x += step) {
      const half = Math.sqrt(Math.max(0, reach ** 2 - (x - ox) ** 2));
      if (half) ink.line(x, Math.max(0, oy - half), x, Math.min(size.h, oy + half), '#d6d6d6');
    }
    for (let y = oy - Math.ceil(oy / step) * step; y < size.h; y += step) {
      const half = Math.sqrt(Math.max(0, reach ** 2 - (y - oy) ** 2));
      if (half) ink.line(Math.max(0, ox - half), y, Math.min(size.w, ox + half), y, '#d6d6d6');
    }
    ctx.globalCompositeOperation = 'multiply';
    // Once it moves, the caption stays behind. So does the name, where it wouldn't fit.
    if (beat < 3) caption(beat);
    else if (!tall()) piece(0, 0, PHOTO.wide, PHOTO.ground + 1);
    else {
      piece(0, 0, PHOTO.wide, 278);
      piece(384, 278, PHOTO.wide - 384, PHOTO.ground + 1 - 278);
    }
    ctx.globalCompositeOperation = 'source-over';
    // Holes in the paper. Never in him.
    for (const { u, v, at } of extras)
      if (at > 0 && at < CUE.drop && beat >= at && u < PHOTO.him.x) ink.hole(px(u), py(v), at);

    // His line is the loading bar.
    const ground = py(PHOTO.ground);
    const out = land(beat, 0, 1) * size.w;
    ink.line(px(3) - out, ground, px(543) + out, ground, '#000');
    const percent = PERCENT[Math.min(15, Math.floor(beat))];
    if (percent) ink.line(0, ground - 1, (size.w * percent) / 100, ground, '#f00', 3);
    if (beat < 15) checklist(beat, percent);
  }

  /** First thing it does is take back "for me". */
  function caption(beat: number) {
    const { punchline, letters: starts, wide } = PHOTO;
    const key = Math.floor((beat - ERASE.from) / ERASE.every);
    const cut = key < 0 ? wide : starts[Math.min(key, starts.length - 1)];
    piece(0, 0, wide, punchline.y);
    piece(0, punchline.y, cut, PHOTO.tall - punchline.y);
    if (key < 0 || (key >= starts.length && Math.floor(beat * 4) % 2)) return;
    const { ctx } = ink;
    ctx.fillStyle = '#f00';
    const tallest = Math.max(10, 9 * over.scale);
    ctx.fillRect(px(cut + 2), py(punchline.base + 1) - tallest, tallest * 0.55, tallest);
  }

  /** Part of the photo, where the camera has it. */
  function piece(x: number, y: number, w: number, h: number) {
    const s = over.scale;
    ink.ctx.drawImage(photo, x, y, w, h, px(x), py(y), w * s, h * s);
  }

  function checklist(beat: number, percent: number) {
    const narrow = tall();
    const left = narrow ? 24 : Math.max(28, px(16));
    let y = narrow ? py(PHOTO.ground) + 40 : Math.max(96, py(48));
    const small = narrow || size.h < 560 ? 16 : 24;
    if (beat < 3.5) {
      ink.text('LOADING..', Math.max(16, home().x), py(PHOTO.tall) + 24, 16, '#000');
      return;
    }
    for (const check of CHECKS) {
      if (beat < check.at) break;
      ink.text(check.word, left, y, small, '#000');
      const right = left + small * 13;
      if (beat >= check.known)
        ink.text(check.verdict, right, y, small, check.verdict === 'OK' ? '#000' : '#f00');
      else if (check.word === 'EGO') ink.text('LOADING', right, y, small, '#000');
      else ink.text('.'.repeat(1 + (Math.floor(beat * 4) % 3)), right, y, small, '#000');
      y += small * 1.75;
    }
    const big = narrow ? 48 : clamp(size.h * 0.13, 48, 112);
    ink.outlined(`${percent}%`, left, narrow ? py(PHOTO.ground) + 196 : py(PHOTO.ground - 56), big);

    let now = CHECKS[0];
    let last = CHECKS[0];
    for (const check of CHECKS) if (beat >= check.at - 0.4) [last, now] = [now, check];
    const t = land(beat, now.at - 0.4, now.at);
    let { x, y: top, w, h } = now;
    if (now.word === 'MODESTY') {
      if (beat > 10.5) return;
      const look = Math.min(LOOKS.length / 2 - 1, Math.max(0, Math.floor((beat - 7.6) * 2)));
      x = LOOKS[look * 2] - 22;
      top = LOOKS[look * 2 + 1] - 22;
    }
    // His ego doesn't fit the frame.
    const swell = now.word === 'EGO' ? 1 + Math.max(0, beat - 12.5) ** 2 * 0.35 : 1;
    x = mix(last.x, x - (w * (swell - 1)) / 2, t);
    top = mix(last.y, top - (h * (swell - 1)) / 2, t);
    w = mix(last.w, w * swell, t);
    h = mix(last.h, h * swell, t);
    ink.sight(px(x), py(top), w * over.scale, h * over.scale, '#f008', '#f00');
    const tag = `X ${Math.round(x + w / 2)}  Y ${Math.round(top + h / 2)}`;
    ink.text(tag, px(x) + 6, py(top + h) + 16, 8, '#f00');
  }

  /** How words are built: how far they roll, how slim a pixel is, how much of the height is theirs. */
  /** `low` is how far under the middle they hang, and `curl` how much they bend round what is behind. */
  const PLAIN = { lean: 0, slim: 1.9, tallest: 0.62, thick: 1.3, low: 0, curl: 0 };
  const ROLLED = { ...PLAIN, lean: 0.36 };
  const HUGE = { ...PLAIN, tallest: 0.86, thick: 0.7 };
  const GROWN = { ...PLAIN, tallest: 1 };
  const STAY = [0, 0, 0] as const;

  // ── Three dimensions ──────────────────────────────────────────────────────

  /**
   * Letters at rest `far` away fill `fit` of the screen's width, counting how thick
   * they are and how far they lean: their faces are nearer than their middles.
   */
  function letters(
    made: Word,
    far: number,
    fit: number,
    zoom: number,
    at: number,
    until: number,
    from: readonly [number, number, number],
    between = 0,
    { lean, slim, tallest, thick, low, curl } = PLAIN
  ) {
    const short = Math.min(size.w, size.h);
    const wide = ((2 * far) / zoom) * (size.w / short);
    const high = ((2 * far) / zoom) * (size.h / short);
    const room = wide * fit;
    const reach = made.wide * Math.cos(lean) + made.tall * slim * Math.sin(lean);
    const cell = Math.min(
      room / (reach + ((thick / 2) * room) / far),
      (high * tallest) / (made.tall * slim)
    );
    const y = (-low * high) / 2;
    // The bend is made for the planet, and hangs 17 in front of its middle.
    gl.set('uWrap', curl && 1 / curl);
    gl.set('uAt', 0, y, curl ? -far - 17 : -far);
    gl.set('uSize', cell, cell * slim, cell * thick);
    gl.set('uFrom', from[0], from[1], from[2]);
    gl.set('uTime', at, between, until, 1);
    gl.word(made);
    if (!curl && shown >= at && shown < until) aimable(made, y, -far, cell, cell * slim);
  }

  /** Words that hang still enough to be shot at, as they were last drawn. */
  const targets = Array.from({ length: 3 }, () => ({ word: CLICK, y: 0, z: 0, sx: 0, sy: 0 }));
  let standing = 0;
  /** The beat on screen, which with less motion is not the beat in the music. */
  let shown = 0;
  function aimable(word: Word, y: number, z: number, sx: number, sy: number) {
    if (standing < targets.length) Object.assign(targets[standing++], { word, y, z, sx, sy });
  }

  /** Black outlines, whatever is behind. */
  function lettering(side: typeof RED | typeof BLACK, fill = WHITE) {
    gl.use('blocks');
    gl.set('uFill', fill);
    gl.set('uSide', side);
    gl.set('uInk', BLACK);
    gl.set('uWidth', 1.6 * density());
    gl.set('uTilt', 0, 0);
    gl.set('uGrow', 1);
    gl.set('uWrap', 0);
    gl.set('uFlat', 0);
  }
  const density = () => ink.ctx.getTransform().a;

  function tunnel(beat: number) {
    const black = beat < CUE.flip;
    const back = black ? BLACK : WHITE;
    const front = black ? WHITE : BLACK;
    gl.begin(beat, back);
    const roll = Math.sin(beat * 0.5) * 0.25 + (Math.floor(beat / 2) % 2 ? 0.12 : -0.12);
    gl.look(kicked.x, kicked.y, 0, 0, 0, -10, roll * (calm ? 0 : 1), 1);
    const bend = 0.6 * clamp((beat - 17) / 3);
    const twist = 0.03 * Math.sin((beat - 18) * 0.4);
    const round = both(clamp((beat - 20.5) / 0.5)) * (1 - both(clamp((beat - 28) / 0.5)));
    const flown_ = stepped(beat) * 4.5;
    for (const layer of ['tiles', 'lines'] as const) {
      gl.use(layer);
      gl.set('uTunnel', bend, twist, round, flown_);
      gl.set('uInk', front);
      gl.set('uPaper', back);
      if (layer === 'tiles') {
        gl.set('uLit', 0.1 + 0.012 * (beat - 16));
        gl.squares(20 * 58);
      } else {
        gl.set('uHot', RED);
        gl.set('uFog', 85);
        gl.set('uWidth', 1.1 * density());
        gl.lines('tunnel');
      }
    }

    gl.front();
    lettering(black ? RED : BLACK);
    // Narrow screens have no room for what the roll swings out.
    const shape = tall() && !calm ? ROLLED : PLAIN;
    for (const { word, at, until, from } of flown)
      if (beat > at - 0.5 && beat < until + 0.8)
        letters(word, 9, tall() ? 0.94 : 0.84, 1, at, until, from, 0, shape);
    if (beat > 27.5)
      letters(tall() ? STACKED : MILLENNIUMS, 9, 0.95, 1, 28, 31.4, [0, 0, 11], 0.25, shape);

    if (beat < 18) burst(beat);
    if (beat >= 24 && beat < 26) hero(beat, 24, 0.9);
  }

  /** The first two shots go through the paper. */
  function burst(beat: number) {
    aim(16);
    const d = density();
    const step = PHOTO.grid.step * over.scale * d;
    const ox = ((px(PHOTO.grid.x) * d) % step) - step;
    const oy = ((py(PHOTO.grid.y) * d) % step) - step;
    const columns = Math.ceil((size.w * d - ox) / step) + 1;
    const rows = Math.ceil((size.h * d - oy) / step) + 1;
    if (!calm) {
      gl.use('paper');
      gl.set('uGrid', ox, oy, step, columns);
      const [high, low] = PHOTO.guns;
      gl.set('uHoles', px(high.x) * d, py(high.y) * d, px(low.x) * d, py(low.y) * d);
      gl.set('uSince', (beat - 16) * 0.8);
      gl.squares(columns * rows);
    }
    const grow = 1 + (beat - 16) * 0.035;
    const { x: left, w } = PHOTO.him;
    const foot = py(PHOTO.ground);
    const tallness = PHOTO.ground * over.scale * grow;
    // From here on he stands in nothing, so he needs somewhere to be cut off.
    const sink = land(beat, 16, 16.2) * Math.max(0, size.h + 20 - foot);
    stand(beat, px(left + w / 2), foot + sink, tallness + sink);
  }

  function hero(beat: number, since: number, height: number) {
    const x = size.w * (tall() ? 0.5 : beat % 1 < 0.5 ? 0.42 : 0.58);
    const grow = 1.08 + (beat - since) * 0.05;
    stand(beat, x, size.h + 20, size.h * height * grow * (tall() ? 0.72 : 1));
  }

  /** Him, his pistols, and everything that comes out of them. */
  function stand(beat: number, x: number, y: number, height: number) {
    let kick = 0;
    for (const [at, gun] of SHOTS) kick += ring(beat, at, 7) * (gun === 1 ? -1 : 1);
    ink.him(sticker, x, y, height, kick * 0.045 * (calm ? 0 : 1));
    const scale = height / PHOTO.ground;
    for (const [at, gun] of SHOTS)
      for (let i = 0; i < 2; i++) {
        if (gun !== 2 && gun !== i) continue;
        const age = (beat - at) / 0.42;
        if (age < 0 || age >= 1) continue;
        const { him, flashes } = PHOTO;
        const gx = x + (flashes[i].x - him.x - him.w / 2) * scale;
        const gy = y + (flashes[i].y - him.h) * scale;
        ink.bang(gx, gy, flashes[i].r * scale, age, at * 5 + i);
        ink.flare(gx, gy, 0.3 * (1 - age));
      }
  }

  const GLOBE = { radius: 10, height: 3.1 };
  /** How far the planet has turned, and how far it has tipped over. */
  const whirled = { spin: 0, wobble: 0 };
  function whirl(beat: number) {
    whirled.spin = stepped(beat - 32, 0.5) * 0.16;
    for (const at of SHOVES) whirled.spin += 0.5 * land(beat, at, at + 1);
    whirled.wobble = 0.5 * clamp((beat - 36) / 8);
    return whirled;
  }

  /** Who was shot, when, when he is back, and how many already stood on him. */
  const victims = new Float32Array(VICTIMS * 4);
  for (let i = 0; i < VICTIMS; i++) victims.set([-1, 1e9, 1e9, 0], i * 4);
  let fallen = 0;

  /** The Timm nearest to the camera at a point of the screen, or nearly. */
  function whoIsAt(x: number, y: number, beat: number) {
    orbit(shown);
    gl.shift(shoved(shown));
    const { spin, wobble } = whirl(shown);
    const n = 2 ** Math.min(9, Math.floor(shown - 32));
    let found = -1;
    let best = Infinity;
    for (let id = 0; id < n; id++) {
      if (missing(id, beat)) continue;
      const up = 1 - (2 * id) / CROWD;
      const flat = Math.sqrt(1 - up * up);
      const [a, c] = [Math.cos(id * 2.39996323) * flat, Math.sin(id * 2.39996323) * flat];
      const ux = a * Math.cos(spin) + c * Math.sin(spin);
      const z = c * Math.cos(spin) - a * Math.sin(spin);
      const uy = up * Math.cos(wobble) - z * Math.sin(wobble);
      const uz = up * Math.sin(wobble) + z * Math.cos(wobble);
      const foot = project(ux * GLOBE.radius, uy * GLOBE.radius, uz * GLOBE.radius);
      const [fx, fy, depth] = foot;
      const reach = GLOBE.radius + GLOBE.height;
      const [hx, hy] = project(ux * reach, uy * reach, uz * reach);
      const [dx, dy] = [hx - fx, hy - fy];
      const along = clamp(((x - fx) * dx + (y - fy) * dy) / (dx * dx + dy * dy || 1));
      const off = Math.hypot(x - fx - dx * along, y - fy - dy * along);
      const body = (GLOBE.height * gl.lens * size.h) / 2 / depth;
      // The far side of the planet is further away than its middle.
      if (off > body * 0.6 || depth > gl.depth) continue;
      const score = depth + (off / body) * 6;
      if (score < best) [found, best] = [id, score];
    }
    return found;
  }
  /** Every step of the word knocks one in four off. */
  const flung = (id: number, beat: number) => beat >= CUE.shove + (id % 4);
  const missing = (id: number, beat: number) => {
    if (flung(id, beat)) return true;
    for (let i = 0; i < VICTIMS; i++)
      if (victims[i * 4] === id && beat < victims[i * 4 + 2]) return true;
    return false;
  };

  /** Where a point of the world last was on screen, and how far away. */
  function project(x: number, y: number, z: number) {
    const { view } = gl;
    const w = view[3] * x + view[7] * y + view[11] * z + view[15];
    return [
      (((view[0] * x + view[4] * y + view[8] * z + view[12]) / w + 1) / 2) * size.w,
      ((1 - (view[1] * x + view[5] * y + view[9] * z + view[13]) / w) / 2) * size.h,
      w,
    ];
  }

  /** The block of a word under a point of the screen. */
  function knock(x: number, y: number, at: number) {
    for (let t = 0; t < standing; t++) {
      const { word, y: up, z, sx, sy } = targets[t];
      const { blocks } = word;
      let found = -1;
      let best = 1;
      for (let i = 0; i < word.count; i++) {
        const row = i * ROW;
        if (blocks[row + 5] < WHOLE) continue;
        const [bx, by] = [blocks[row] * sx, blocks[row + 1] * sy + up];
        const [left, bottom] = project(bx - sx / 2, by - sy / 2, z);
        const [right, top] = project(bx + sx / 2, by + sy / 2, z);
        const wide = Math.abs(right - left) + Math.abs(top - bottom);
        const off = Math.hypot(x - (left + right) / 2, y - (top + bottom) / 2) / (wide * 0.5);
        if (off < best) [found, best] = [i, off];
      }
      if (found < 0) continue;
      gl.knock(word, found, at);
      return true;
    }
    return false;
  }

  /** The camera around the planet. Says which way it came. */
  function orbit(beat: number) {
    let far = DISTANCES[1];
    for (let i = 2; i < DISTANCES.length; i += 2)
      far = mix(far, DISTANCES[i + 1], land(beat, DISTANCES[i] - 0.35, DISTANCES[i] + 0.9));
    const away = clamp((far - 5) / 18);
    if (tall()) far *= 1 + 0.12 * away;
    const swing = 0.5 + (beat - 32) * 0.035;
    const tx = 0;
    const ty = mix(11.7, 0, away);
    const ey = mix(12.2, 11, away);
    gl.look(
      Math.sin(swing) * far + kicked.x,
      ey + kicked.y,
      Math.cos(swing) * far,
      tx,
      ty,
      0,
      mix(0.14, -0.16, away) * (calm ? 0 : 1),
      1.25
    );
    return swing;
  }

  /** The biggest word at this moment, in parts of the screen: `GROWTH`, a hard step at a time. */
  const grown = { wide: 0, high: 0, under: 0 };
  function growth(beat: number) {
    const steps = tall() ? GROWTH.tall : GROWTH.wide;
    [grown.wide, grown.high, grown.under] = steps;
    for (let i = 1; i < STEPS; i++) {
      const at = CUE.shove - 1 + i;
      // It goes a little too far every time.
      const t = land(beat, at - 0.06, at + 0.2) + (calm ? 0 : 0.35 * ring(beat, at + 0.1, 7));
      const j = i * 3;
      if (beat < at - 0.06) break;
      grown.wide = mix(steps[j - 3], steps[j], Math.min(1, t));
      grown.high = mix(steps[j - 2], steps[j + 1], i === STEPS - 1 ? Math.min(1, t) : t);
      grown.under = mix(steps[j - 1], steps[j + 2], Math.min(1, t));
    }
    return grown;
  }
  /** How far up the word has pushed the planet, in half screens. It bounces once a beat, like any ball. */
  function shoved(beat: number) {
    if (beat < CUE.shove - 0.06) return 0;
    const { high, under } = growth(beat);
    const radius = ((GLOBE.radius + GLOBE.height) * gl.lens) / gl.depth;
    const step = Math.min(STEPS - 2, Math.max(0, Math.floor(beat - CUE.shove)));
    const rest = 2 * (under + high) - 1 + radius * mix(0.45, 1, step / (STEPS - 2));
    const hop = calm ? 0 : 0.3 * Math.sin(Math.PI * clamp(beat - CUE.shove - step));
    // The last one is not coming back.
    const last = step === STEPS - 2 ? 3 * (beat - CUE.shove - step) : 0;
    return Math.max(0, rest) + (last || hop);
  }

  function planet(beat: number) {
    gl.begin(beat, BLACK);
    const swing = orbit(beat);
    const { spin, wobble } = whirl(beat);

    gl.use('lines');
    gl.set('uInk', 0.6, 0.6, 0.6);
    gl.set('uPaper', BLACK);
    gl.set('uHot', RED);
    gl.set('uFog', 400);
    gl.set('uWidth', density());
    gl.lines('stars');

    // The sun comes round the edge of him.
    const dx = Math.sin(swing + 2.85) * 200;
    const dz = Math.cos(swing + 2.85) * 200;
    const dy = mix(20, 62, clamp((beat - 33) / 13));
    const { view } = gl;
    const w = view[3] * dx + view[7] * dy + view[11] * dz + view[15];
    if (w > 0) {
      const sx = ((view[0] * dx + view[4] * dy + view[8] * dz + view[12]) / w + 1) / 2;
      const sy = (1 - (view[1] * dx + view[5] * dy + view[9] * dz + view[13]) / w) / 2;
      const pulse = 0.75 + 0.25 * ring(beat % 1, 0, 3);
      ink.flare(sx * size.w, sy * size.h, pulse * land(beat, 32, 33));
    }

    // Only the planet is pushed. The sky stays where it is.
    gl.shift(shoved(beat));
    gl.use('ball');
    gl.set('uRadius', 9.97);
    gl.set('uInk', BLACK);
    gl.ball();
    gl.use('lines');
    gl.set('uInk', WHITE);
    gl.set('uPaper', 0.25, 0.25, 0.25);
    gl.set('uFog', 60);
    gl.set('uSpin', spin, 0, wobble);
    gl.lines('globe');

    gl.use('people');
    gl.set('uSpin', spin, 0, wobble);
    gl.set('uRadius', GLOBE.radius);
    gl.set('uHeight', GLOBE.height);
    gl.set('uSince', beat - 32);
    gl.set('uFire', beat < 34 ? 0 : 0.16);
    gl.set('uCalm', +calm);
    gl.people(CROWD + VICTIMS, victims);

    if (beat > 39.5) biggest(beat);
  }

  function biggest(beat: number) {
    const FAR = 9;
    const { wide, high, under } = growth(beat);
    // Straight by the time it starts to grow, so that it can be shot to pieces.
    const round = 1 - clamp(beat - 43);
    gl.front();
    gl.look(kicked.x, kicked.y, 0, 0, 0, -10, calm ? 0 : -0.1 * round, 1);
    lettering(RED);
    gl.set('uTilt', 0, 0.12 * round);
    // The front of a letter is nearer than its middle, so it has to be laid out smaller.
    const short = Math.min(size.w, size.h);
    const room = 2 * FAR * (size.w / short) * wide;
    const cell = room / (BIGGEST.wide + (GROWN.thick * room) / 2 / FAR);
    const near = 1 - (GROWN.thick * cell) / 2 / FAR;
    GROWN.slim = (2 * FAR * (size.h / short) * high * near) / (BIGGEST.tall * cell);
    GROWN.low = (1 - 2 * under - high) * near;
    GROWN.curl = round / 22;
    letters(BIGGEST, FAR, wide, 1, CUE.biggest, 99, [0, 0, 11], 0.25, GROWN);
  }

  /** Letters as tall as the website. They stand upright however close you are to their feet. */
  const FAR = 12;
  const block = { sx: 0, sy: 0, sz: 0, y: 0 };
  function plaza(grow: number) {
    const high = size.h / Math.min(size.w, size.h);
    const wide = size.w / Math.min(size.w, size.h);
    gl.look(kicked.x, 1.6 + kicked.y, FAR, 0, 1.6, 0, 0, 1);
    const ground = -0.76;
    gl.shift(ground + 1.6 / FAR / high);
    block.sx = (2 * FAR * wide * 0.94) / (EGO.wide + 1);
    block.sy = Math.min((FAR * high * (0.93 - ground)) / EGO.tall, block.sx * 4.6);
    block.sz = block.sx * 1.1;
    block.y = (EGO.tall * block.sy * grow) / 2;
    return block;
  }
  function ego(grow: number, breaks: number) {
    const { sx, sy, sz, y } = plaza(grow);
    lettering(RED, BLACK);
    gl.set('uAt', 0, y, -sz / 2);
    gl.set('uSize', sx, sy, sz);
    gl.set('uFrom', 0, 60, 0);
    gl.set('uTime', 50, 2, breaks, 1.4);
    gl.set('uGrow', grow);
    gl.word(EGO);
    return sy * grow;
  }

  function monument(beat: number) {
    gl.begin(beat, WHITE);
    // On the drum roll they go on growing, past the top of the browser.
    const grow = beat < 56 ? 1 : 1 + 2.6 * (stepped((beat - 56) * 2, 0.9) / 8) ** 1.6;
    const { sx, y } = plaza(grow);
    const landed = beat < 50 ? 48 : Math.min(54, Math.floor(beat / 2) * 2);
    gl.use('lines');
    gl.set('uInk', 0.62, 0.62, 0.62);
    gl.set('uPaper', WHITE);
    gl.set('uFog', 62);
    gl.set('uWidth', density());
    gl.set('uWave', (landed - 52) * 2.5 * sx, 0, beat - landed, 1.3 * ring(beat, landed, 1.1));
    if (calm) gl.set('uWave', 0, 0, 0, 0);
    gl.lines('floor');
    const sy = ego(grow, 99);
    if (beat >= 54) aimable(EGO, y, 0, sx, sy);

    // He stands behind the time strip, which is why nobody can see where he was cut off.
    const height = size.h * (tall() ? 0.24 : 0.32);
    const hop = calm ? 0 : film.hop(beat) * 18;
    // The floor sinks under him. He doesn't stretch with it.
    ink.him(sticker, size.w / 2, size.h + 24 - hop, height + 24, 0, film.stretch);
    // Squashed flat, the strip's own border is too thin to see.
    if (film.stretch !== 1) ink.line(0, size.h - 1, size.w, size.h - 1, '#000');
    if (film.weight(beat) > 0.97 && !calm) flattened();
  }

  /** All of the time there is, as one line, with its marker lying on top. */
  function flattened() {
    const { ctx } = ink;
    const x = home().mark;
    const line = size.h - 3;
    ink.line(0, line, size.w, line, '#000', 3);
    ink.line(x + 10, line - 8, x + 84, line - 6, '#f00', 2);
    ctx.fillStyle = '#f00';
    ctx.beginPath();
    ctx.moveTo(x, line);
    ctx.lineTo(x, line - 14);
    ctx.lineTo(x + 12, line - 7);
    ctx.fill();
  }

  const DEPARTS = CUE.blast + 0.4;
  /** How many times 64 the zoom has gone. Five by the end. */
  const depth = (beat: number) => {
    const t = clamp((stepped(beat, 0.35) - DEPARTS) / (CUE.hush - DEPARTS));
    return Math.min(4.99999, 5 * t ** 1.8);
  };
  /** The big photo of the climax: left, top, width. At the end it is the one on the page. */
  const frame = { x: 0, y: 0, w: 0 };
  /** The photo's place on the page. If that is half out of sight he stays in view until the page is back. */
  const place = { x: 0, y: 0, w: 1 };
  function rest(beat: number) {
    const { x, y, w } = home();
    place.x = x;
    place.w = w;
    place.y = mix(Math.max(y, 12), y, both(clamp(beat - (CUE.home - 1))));
    return place;
  }
  function framed(beat: number) {
    const w = tall() ? size.w * 1.5 : Math.min(size.w * 0.96, (size.h * 0.94 * 573) / 334);
    const x = tall() ? size.w * 0.52 - (47 / 63) * w : (size.w - w) / 2;
    const y = (size.h - (w * PHOTO.tall) / PHOTO.wide) / 2;
    rest(beat);
    const t = both(clamp(beat - (CUE.hush - 1)));
    frame.x = mix(x, place.x, t);
    frame.y = mix(y, place.y, t);
    frame.w = Math.exp(mix(Math.log(w), Math.log(place.w), t));
    return frame;
  }
  /** Red on nothing, from edge to edge. The word stands alone until he shoots it. */
  function boost(beat: number) {
    gl.front();
    gl.look(kicked.x, kicked.y, 0, 0, 0, -10, 0, 1);
    lettering(BLACK, RED);
    // It comes in too big for the screen and settles, then swells once more on the second kick.
    const over = calm ? 0 : 0.5 * (1 - land(beat, 60, 60.35)) + 0.05 * ring(beat, 61, 4);
    const push = calm ? 0 : 0.02 * (beat - 60);
    HUGE.slim = clamp((0.8 * size.h * BOOST.wide) / (0.86 * size.w * BOOST.tall), 1.9, 7);
    letters(BOOST, 9, 0.9 + push + over, 1, 60, CUE.blast, STAY, 0, HUGE);
  }
  function forever(real: number) {
    // The music stops and so does the zoom, on the last picture of all.
    const over = real >= CUE.hush;
    const beat = Math.min(real, CUE.hush - 0.0001);
    gl.begin(beat, WHITE);
    if (beat < CUE.blast) return boost(beat);
    const d = density();
    const { x: left, y: top, w: wide } = framed(beat);
    const x = left + (47 / 63) * wide;
    const y = top + (11 / 63) * wide * (PHOTO.tall / PHOTO.wide);
    const bump = 1 + 0.03 * ring(beat % 1, 0, 5) * (calm || beat > CUE.hush - 1 ? 0 : 1);
    gl.use('mosaic');
    gl.set('uFrame', (x + kicked.x * 30) * d, (y + kicked.y * 30) * d, wide * d * bump);
    gl.set('uZoom', depth(beat));
    // Neighbours arrive a ring at a time, on the shots.
    gl.set('uSpread', beat < 63 ? 0 : 2 ** Math.floor((beat - 63) * 2));
    gl.set('uDeep', +(depth(beat) > 0.6));
    gl.set('uLast', clamp(beat - (CUE.hush - 1)));
    gl.set('uWaveOn', calm ? 0 : clamp((beat - 64.5) / 2) * clamp((CUE.hush - 0.5 - beat) * 2));
    const shot = extras[(latest + extras.length - 1) % extras.length];
    gl.set('uShot', shot.x * d, shot.y * d, shot.at > 64 && real >= shot.at ? real - shot.at : 99);
    gl.set('uRatio', PHOTO.wide / PHOTO.tall);
    gl.mosaic();

    if (over) return;
    if (beat < CUE.blast + 0.8 && !calm) boost(beat);
    gl.front();
    gl.look(0, 0, 0, 0, 0, -10, 0, 1);
    lettering(BLACK);
    if (beat >= CUE.recap) {
      const i = Math.min(8, Math.floor(beat - CUE.recap));
      const at = CUE.recap + i;
      const made = i === 5 && tall() ? STACKED : recap[i];
      const closer = calm ? 0 : 0.08 * (beat - at);
      // The last one gets out of the way of what it was all for.
      letters(made, 9, 0.86 + closer, 1, at - 1, i === 8 && !calm ? 83.3 : 99, STAY);
    }
  }

  // ── The flat layer ────────────────────────────────────────────────────────

  let counted = -1;
  let count = '';
  function census(beat: number, now: number) {
    let n = 1;
    if (beat >= CUE.globe && beat < CUE.ego) {
      n = 2 ** Math.min(9, Math.floor(beat - 32));
      n -= (CROWD / 4) * clamp(Math.floor(beat - CUE.shove + 1), 0, 4);
      for (let i = 0; i < VICTIMS * 4; i += 4)
        if (!flung(victims[i], beat))
          n += now >= victims[i + 2] ? 1 : now >= victims[i + 1] ? -1 : 0;
    }
    if (beat >= CUE.hush && beat < CUE.one) n = 64 ** 10;
    else if (beat >= 61 && beat < CUE.hush) {
      const zoom = depth(beat);
      const each = framed(beat).w * 64 ** -zoom;
      // Everyone on screen, also the ones who only got an elbow in.
      const seen = (size.w / each + 1) * ((size.h / each) * (PHOTO.wide / PHOTO.tall) + 1);
      n = Math.floor(mix(seen, 64 ** (2 * zoom), clamp(zoom - 4)));
    }
    if (n !== counted) {
      counted = n;
      count = `${numbers.format(BigInt(n))} ${n === 1 ? 'TIMM' : 'TIMMS'}`;
    }
    const loud = beat >= CUE.boost;
    // From one on it is a sentence, and `after` finishes it.
    if (beat >= CUE.one || (loud && beat < CUE.blast + 1)) return;
    const px = tall() ? 16 : loud ? 32 : 24;
    const x = loud ? size.w / 2 : size.w - 12;
    const y = loud ? size.h - (tall() ? 76 : 40) : 12 + px * 0.95;
    ink.chip(count, x, y, px, loud ? 'center' : 'right');
  }

  /** Shots fired by whoever is watching. */
  const extras = Array.from({ length: 12 }, () => ({ x: 0, y: 0, u: 0, v: 0, at: -9 }));
  let latest = 0;

  function shake(beat: number) {
    kicked.x = kicked.y = 0;
    if (calm) return;
    let force = 0.7 * ring(beat, CUE.boost, 5) + 0.3 * ring(beat, CUE.boost + 1, 6);
    for (const [at, gun] of SHOTS) force += ring(beat, at, 6) * (gun === 2 ? 0.5 : 0.22);
    for (const { at, until } of flown) force += ring(beat, at, 7) * 0.35 * +(until > at);
    for (const at of SHOVES) force += ring(beat, at, 6) * 0.3;
    for (const at of LANDINGS) force += ring(beat, at, 5) * 0.45;
    if (beat >= CUE.recap && beat < CUE.hush) force += 0.25 * ring(beat % 1, 0, 5);
    kicked.x = Math.sin(beat * 47) * force;
    kicked.y = Math.cos(beat * 61) * force;
  }

  /** With less motion, the same story in stills. */
  const STILLS = [
    16, 16.99, 18, 19, 21, 22.6, 26, 27.3, 28, 31.2, 32, 34, 37, 43, 44, 45.9, 46, 47.9, 48, 55, 60,
    61.2,
  ];
  const still = (beat: number) => {
    if (beat < 16 || beat >= CUE.hush) return beat;
    if (beat >= 62) return beat < 69 ? 71 : beat < 76 ? 74 : 83;
    let pose = beat;
    for (let i = 0; i < STILLS.length; i += 2) if (beat >= STILLS[i]) pose = STILLS[i + 1];
    return pose;
  };

  /** Draw any moment of the show. Nothing is remembered from the one before. */
  function draw(real: number, seen: HTMLCanvasElement) {
    const beat = calm ? still(real) : real;
    shown = beat;
    standing = 0;
    gl.tick(real);
    const solid = beat >= CUE.drop && beat < CUE.one;
    seen.style.visibility = solid ? '' : 'hidden';
    shake(beat);
    ink.clear();
    if (beat < CUE.drop) {
      sheet(beat);
      return bangs(real);
    }
    if (beat < CUE.globe) tunnel(beat);
    else if (beat < CUE.ego) planet(beat);
    else if (beat < CUE.boost) monument(beat);
    else if (beat < CUE.one) forever(beat);
    else after(beat);
    census(beat, real);
    const hint = say(real);
    if (hint) ink.chip(hint, size.w / 2, size.h - (tall() ? 84 : 24), 16);
    if (beat >= CUE.blast && beat < CUE.blast + 2) {
      // Both barrels, from where they are in the photo.
      const { x, y, w } = framed(beat);
      const scale = w / PHOTO.wide;
      for (const [at, gun] of SHOTS)
        for (let i = 0; i < 2; i++)
          if (at >= CUE.blast && (gun === 2 || gun === i))
            ink.bang(
              x + PHOTO.flashes[i].x * scale,
              y + PHOTO.flashes[i].y * scale,
              PHOTO.flashes[i].r * scale,
              (beat - at) / 0.42,
              at + i
            );
    }
    bangs(real);
  }
  function say(beat: number) {
    if (beat >= 19 && beat < 24) return 'YOU CAN SHOOT TOO';
    if (beat < 35 || beat >= CUE.shove) return '';
    if (!fallen) return beat < 39 ? 'GO ON, SHOOT ONE' : '';
    const back = victims[2];
    return beat >= back && beat < back + 4 ? 'SHOOT ONE, GET TWO' : '';
  }
  const bangs = (beat: number) => {
    for (const { x, y, at } of extras) ink.bang(x, y, 90, (beat - at) / 0.4, at * 3);
  };

  const COUNT = '1 TIMM';
  const LAST = '.. FOR ME.';
  /** Silence, and the photo exactly where it is on the page. Then the page, at the speed pages had. */
  function after(beat: number) {
    const { ctx } = ink;
    const { x, y, w } = rest(beat);
    const s = w / PHOTO.wide;
    const chunk = beat < CUE.home ? 0 : Math.floor(land(beat, CUE.home, CUE.end) ** 1.6 * 26) / 26;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, chunk * size.h, size.w, size.h);
    ctx.clip();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.drawImage(beat < CUE.rest ? boast : photo, x, y, w, PHOTO.tall * s);

    // The count stays where it was, and the sentence it interrupted is finished right behind it.
    const px = size.w < 900 ? 32 : 48;
    const base = size.h - (tall() ? 76 : 48);
    const count = ink.measure(COUNT, px);
    const last = ink.measure(LAST, px);
    const left = Math.round((size.w - count - last) / 2);
    const typed = beat < CUE.wink ? Math.max(0, Math.floor((beat - CUE.one) * 2 - 1)) : LAST.length;
    const said = beat < CUE.lift ? LAST.slice(0, typed) : '';
    // Nobody is counting any more, so the count goes too.
    const eaten = Math.max(0, Math.ceil((beat - CUE.rest) * 4));
    const kept = COUNT.slice(0, Math.max(0, COUNT.length - eaten));
    ink.text(kept, left, base, px, '#000');
    ink.text(said, left + count, base, px, '#000');
    const flying = beat >= CUE.lift && beat < CUE.rest;
    if (kept && !flying && (eaten || Math.floor(beat * 2) % 2 === 0)) {
      const end = left + ink.measure(kept + said, px) + px * 0.1;
      ctx.fillStyle = '#f00';
      ctx.fillRect(Math.round(end), base - px * 0.8, px / 2, px * 0.9);
    }
    if (flying) {
      // Then it goes home, to the end of a caption that has been waiting for it since the first bar.
      const { x: u, w: wide, base: v } = PHOTO.punchline;
      const t = both(clamp((beat - CUE.lift) / (CUE.rest - CUE.lift)));
      const small = (wide * s) / last;
      const scale = Math.exp(mix(0, Math.log(small), t));
      ctx.translate(mix(left + count, x + u * s, t), mix(base, y + v * s, t));
      ctx.scale(scale, scale);
      ink.text(LAST, 0, 0, px, '#000');
    }
    ctx.restore();
  }

  const film = {
    draw,
    /** How much longer the picture is than it was drawn, while it leans on the time strip. */
    stretch: 1,
    /** How much of the time strip has given way under the letters. On the drop it springs back. */
    weight(beat: number) {
      if (beat < 56 || beat > CUE.boost + 2) return 0;
      // The last step leaves nothing, and then nobody moves for half a beat.
      if (beat < 59.5) return 0.11 * stepped((beat - 56) * 2, 0.9);
      if (beat < CUE.boost) return mix(0.77, 1, land(beat, 59.5, 59.62));
      const since = beat - CUE.boost;
      return Math.exp(since * -1.4) * Math.cos(since * 7.2) * (1 - since / 2) ** 2;
    },
    /** How far things jump when a letter of EGO comes down: 1 at most, and back within a beat. */
    hop(beat: number) {
      let up = 0;
      for (const at of LANDINGS) up += Math.sin(Math.PI * clamp((beat - at) / 0.6));
      return up;
    },
    /** The crosshair closes in on the one thing left that isn't about him. */
    lockOn(link: HTMLElement, beat: number) {
      const { x, y, width, height } = link.getBoundingClientRect();
      const wide = 1 + 7 * (1 - land(beat, 46, 47.5));
      const w = width * wide;
      const h = height * wide;
      ink.sight(x + (width - w) / 2, y + (height - h) / 2, w, h, '#f00', '#f00');
    },
    shoot(x: number, onScreen: number, at: number) {
      const y = onScreen / film.stretch;
      const u = (x - size.w / 2) / over.scale + over.x;
      const v = (y - size.h / 2) / over.scale + over.y;
      Object.assign(extras[latest++ % extras.length], { x, y, u, v, at });
      if (knock(x, y, at) || at < CUE.globe || at >= CUE.ego) return;
      const who = fallen < VICTIMS ? whoIsAt(x, y, at) : -1;
      if (who < 0) return;
      let above = 1;
      for (let i = 0; i < fallen; i++) above += +(victims[i * 4] === who);
      victims.set([who, at, Math.floor(at) + 2, above], fallen++ * 4);
    },
  };
  return film;
}
