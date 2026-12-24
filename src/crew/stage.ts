/**
 * Where the crew lives: one canvas over the page, and everyone on it.
 *
 * What they do is written as a play. `await go(timm, x, y)` resolves when he is there, and a
 * play that is called off simply never hears back, so there is nothing to clean up in it.
 */
import { drawWearing, PRINT, type Frame } from '../doors/2003/sprites';
import { clamp, mix } from '../lib/math';
import { hats, type HatName } from './hats';
import { peek } from './peek';
import { boxOf, readPage, type Word } from './read';

/** How large one of his pixels is on the page. He is a line and a half of text tall. */
const UNIT = 1.5;
/** He is printed this much finer, so he is sharp on most screens. */
const FINE = 3;
/** The canvas is this much taller than the window, both ways, so scrolling stays glued. */
const SPARE = 260;
const GRAVITY = 1700;
export const TALL = 24 * UNIT;

export type Pose = Exclude<Frame, `dog${string}`>;

/** Of a bubble. The tail comes out at the bottom, or on the side he is on. */
interface Spot {
  left: number;
  top: number;
  tail: 'down' | 'left' | 'right';
}

export interface Timm {
  kind: 'timm' | 'dog';
  scene?: Scene;
  x: number;
  y: number;
  facing: number;
  speed: number;
  hat?: HatName;
  /** An emoji he has borrowed from the page, and wears instead. */
  borrowed?: string;
  /** What he holds: a brush in this colour. */
  brush?: string;
  mode: 'stand' | 'run' | 'hop' | 'fly' | 'held';
  pose?: Frame;
  /** Seconds since he last changed what he does. */
  since: number;
  stride: number;
  goal?: { x: number; y: number };
  arrived?: () => void;
  hop: { x0: number; y0: number; x1: number; y1: number; high: number; long: number; t: number };
  vx: number;
  vy: number;
  load?: Word;
  /** Held up over his head, with this on it. */
  sign?: string;
  /** Only what is above this line is seen of him: he is behind the text. */
  behind?: number;
  bubble?: {
    text: string;
    until: number;
    shout?: boolean;
    /** Where it hangs, and where he stood when it was put there. */
    spot?: Spot & { x: number; y: number };
  };
  /** Can't be picked up. */
  busy?: boolean;
  offset: number;
}

/** One thing that is going on. Calling it off frees everybody who was in it. */
export interface Scene {
  alive: boolean;
  wait(seconds: number): Promise<void>;
  /** Runs every frame for as long as the scene does, or until it says it is finished. */
  each(step: (dt: number, clock: number) => boolean | void): Promise<void>;
  stop(): void;
}

/** Something that isn't anyone: a zucchini, a label on a photo, the dark. */
export type Prop = (ctx: CanvasRenderingContext2D, clock: number) => void;

const root = document.documentElement;
const TOOK = 'crew-took';
const INK = 'crew-ink';
const WAS = 'crew-was';
const INKS = ['--crew-ink', '--crew-was'];

export type Stage = ReturnType<typeof makeStage>;

/** `lost` is for when the page has other words than before, and nobody knows who had which. */
export function makeStage(signal: AbortSignal, lost: () => void) {
  const canvas = document.createElement('canvas');
  canvas.className = 'crew';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const strip = document.querySelector('.strip')!;

  /** The canvas hangs out below a page that got shorter, and would keep it long. */
  function bare<T>(measure: () => T): T {
    canvas.style.display = 'none';
    const got = measure();
    canvas.style.display = '';
    return got;
  }
  let page = bare(() => readPage());
  const everyone: Timm[] = [];
  const props = new Set<Prop>();
  const waits = new Set<{ scene: Scene; at: number; then: () => void }>();
  const steps = new Set<{
    scene: Scene;
    step: (dt: number, clock: number) => boolean | void;
    then: () => void;
  }>();
  let clock = 0;

  // ── The window ───────────────────────────────────────────────────────────

  let scale = 1;
  let canvasTop = 0;
  let canvasTall = 0;
  /** From the top of the window to the time strip, on the page. */
  const view = { top: 0, bottom: 0, line: 0 };
  function look() {
    view.top = scrollY;
    view.bottom = scrollY + strip.getBoundingClientRect().top;
    const marker = document.querySelector('.marker')!.getBoundingClientRect();
    view.line = Math.min(page.width - 16, marker.left + marker.width / 2);
  }
  function fit() {
    canvasTall = Math.min(page.height, innerHeight + SPARE * 2);
    scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(page.width * scale);
    canvas.height = Math.round(canvasTall * scale);
    canvas.style.width = `${page.width}px`;
    canvas.style.height = `${canvasTall}px`;
    canvasTop = -1;
  }
  const seen = (y: number, margin = 0) => y > view.top - margin && y < view.bottom + margin;

  // ── The words ────────────────────────────────────────────────────────────

  const took = new Highlight();
  const ink = new Highlight();
  const was = new Highlight();
  ink.priority = 1;
  took.priority = 2;
  CSS.highlights.set(TOOK, took);
  CSS.highlights.set(INK, ink);
  CSS.highlights.set(WAS, was);
  let inkNow = '';
  let inkWas = '';
  /** What to make of it in another light. */
  let remix: (() => string) | undefined;

  /** Take a word off the page. From here on it is drawn wherever it has got to. */
  function lift(word: Word) {
    if (word.loose) return;
    word.loose = true;
    took.add(word.range);
  }
  function drop(word: Word) {
    if (!word.loose) return;
    word.loose = word.away = false;
    word.dx = word.dy = word.turn = 0;
    word.size = 1;
    word.says = undefined;
    took.delete(word.range);
  }
  function paint(word: Word) {
    word.painted = true;
    ink.add(word.range);
  }
  /** The next pot of paint. What is on the words already stays until someone gets to it. */
  function openPot(color: string, inThisLight: () => string) {
    remix = inThisLight;
    was.clear();
    inkWas = inkNow;
    for (const word of page.words) {
      if (word.painted) was.add(word.range);
      word.painted = false;
    }
    ink.clear();
    inkNow = color;
    root.style.setProperty('--crew-was', inkWas || 'currentColor');
    root.style.setProperty('--crew-ink', color);
    peek.ink = undefined;
  }
  /** Same pot, but somebody has stirred something into it. */
  function mixPot(color: string) {
    inkNow = color;
    if (peek.ink) peek.ink = color;
    root.style.setProperty('--crew-ink', color);
  }
  function scrub() {
    for (const word of page.words) word.painted = false;
    for (const set of [ink, was]) set.clear();
    inkNow = inkWas = '';
    remix = peek.ink = undefined;
    for (const name of INKS) root.style.removeProperty(name);
  }

  // ── Who is where ─────────────────────────────────────────────────────────

  function hire(from: Partial<Timm> & { x: number; y: number }): Timm {
    const timm: Timm = {
      kind: 'timm',
      facing: 1,
      speed: 210 + Math.random() * 90,
      mode: 'stand',
      since: 0,
      stride: Math.random() * 40,
      hop: { x0: 0, y0: 0, x1: 0, y1: 0, high: 0, long: 1, t: 0 },
      vx: 0,
      vy: 0,
      offset: Math.random(),
      ...from,
    };
    everyone.push(timm);
    return timm;
  }
  function fire(timm: Timm) {
    const i = everyone.indexOf(timm);
    if (i >= 0) everyone.splice(i, 1);
  }

  /** Whatever he was on his way to do, he isn't any more. */
  function halt(timm: Timm) {
    timm.goal = timm.arrived = timm.load = timm.behind = timm.pose = undefined;
    timm.busy = false;
    if (timm.mode === 'run') timm.mode = 'stand';
  }

  function scene(): Scene {
    const self: Scene = {
      alive: true,
      wait: seconds =>
        new Promise(then => {
          if (self.alive) waits.add({ scene: self, at: clock + seconds, then });
        }),
      each: step =>
        new Promise(then => {
          if (self.alive) steps.add({ scene: self, step, then });
        }),
      stop() {
        self.alive = false;
        for (const wait of waits) if (wait.scene === self) waits.delete(wait);
        for (const step of steps) if (step.scene === self) steps.delete(step);
        for (const timm of everyone)
          if (timm.scene === self) {
            timm.scene = timm.bubble = undefined;
            halt(timm);
          }
      },
    };
    return self;
  }

  const go = (timm: Timm, x: number, y: number) =>
    new Promise<void>(then => {
      timm.goal = { x: clamp(x, 10, page.width - 10), y };
      timm.arrived = then;
      timm.pose = undefined;
      if (timm.mode === 'stand') timm.mode = 'run';
    });
  /** Off the page by the nearest way out, and gone. */
  async function leave(timm: Timm) {
    timm.load = timm.brush = undefined;
    if (seen(timm.y, 60) && view.bottom - timm.y < 420) {
      await go(
        timm,
        clamp(timm.x + (timm.offset - 0.5) * 160, 20, page.width - 20),
        view.bottom + 30
      );
    } else {
      const side = timm.x < page.width / 2 ? -30 : page.width + 30;
      timm.goal = { x: side, y: timm.y };
      timm.pose = undefined;
      timm.mode = timm.mode === 'stand' ? 'run' : timm.mode;
      await new Promise<void>(then => (timm.arrived = then));
    }
    fire(timm);
  }
  function say(timm: Timm, text: string, seconds = 1.2 + text.length * 0.05, shout = false) {
    timm.bubble = { text, until: clock + seconds, shout };
    return seconds;
  }

  /** Where to put the next foot: along this line, or over to a better one. */
  function plan(timm: Timm) {
    const { x: gx, y: gy } = timm.goal!;
    const { x, y } = timm;
    const far = Math.hypot(gx - x, gy - y);
    if (far < 5) return arrive(timm);
    const here = page.ledges.find(
      ledge => Math.abs(ledge.y - y) < 4 && x > ledge.left - 12 && x < ledge.right + 12
    );
    if (Math.abs(gy - y) < 5) {
      // Out through the side there is nothing to stand on, and nobody to see it.
      const outside = gx < 0 || gx > page.width;
      if (outside && (x < page.left - 40 || x > page.right + 40 || !here)) {
        timm.mode = 'run';
        return;
      }
      if (here && gx > here.left - 12 && gx < here.right + 12) {
        timm.mode = 'run';
        return;
      }
    }
    if (far < 170) return leap(timm, gx, gy);
    let best: { x: number; y: number } | undefined;
    let score = far - 14;
    for (const ledge of page.ledges) {
      if (ledge.y < y - 330) continue;
      if (ledge.y > y + 380) break;
      const reach = 200 - Math.min(90, Math.abs(ledge.y - y) * 0.25);
      const at = clamp(clamp(gx, x - reach, x + reach), ledge.left + 5, ledge.right - 5);
      if (Math.abs(at - x) > reach) continue;
      const left = Math.hypot(gx - at, gy - ledge.y) + timm.offset * 26;
      if (left < score) [best, score] = [{ x: at, y: ledge.y }, left];
    }
    if (best) leap(timm, best.x, best.y);
    else {
      const part = Math.min(1, 280 / far);
      leap(timm, part > 0.75 ? gx : mix(x, gx, part), part > 0.75 ? gy : mix(y, gy, part));
    }
  }
  function leap(timm: Timm, x1: number, y1: number) {
    const { x: x0, y: y0 } = timm;
    const far = Math.hypot(x1 - x0, y1 - y0);
    timm.mode = 'hop';
    timm.since = 0;
    if (Math.abs(x1 - x0) > 3) timm.facing = Math.sign(x1 - x0);
    timm.hop = {
      x0,
      y0,
      x1,
      y1,
      t: 0,
      high: 12 + far * 0.14 + Math.max(0, y0 - y1) * 0.12,
      long: 0.18 + far / 820,
    };
  }
  function arrive(timm: Timm) {
    const { arrived } = timm;
    timm.mode = 'stand';
    timm.goal = timm.arrived = undefined;
    timm.since = 0;
    arrived?.();
  }

  function move(timm: Timm, dt: number) {
    timm.since += dt;
    if (timm.mode === 'held') return;
    if (timm.mode === 'fly') {
      const from = timm.y;
      timm.vy += GRAVITY * dt;
      timm.x += timm.vx * dt;
      timm.y += timm.vy * dt;
      if (timm.x < 12 || timm.x > page.width - 12) {
        timm.x = clamp(timm.x, 12, page.width - 12);
        timm.vx *= -0.6;
      }
      if (timm.vy < 0) return;
      const floor =
        page.ledges.find(
          ({ y, left, right }) =>
            y >= from && y <= timm.y && timm.x > left - 4 && timm.x < right + 4
        )?.y ?? (timm.y > view.bottom ? view.bottom : undefined);
      if (floor === undefined) return;
      timm.y = floor;
      if (timm.vy > 700) {
        timm.vy *= -0.32;
        timm.vx *= 0.5;
        return;
      }
      timm.since = 0;
      timm.mode = 'stand';
      if (timm.goal) timm.mode = 'run';
      return;
    }
    // Nobody waits for what they can't see.
    let left = seen(timm.y, 80) ? dt : dt * 3;
    if (timm.mode === 'hop') {
      const { hop } = timm;
      hop.t += left / hop.long;
      const t = Math.min(1, hop.t);
      timm.x = mix(hop.x0, hop.x1, t);
      timm.y = mix(hop.y0, hop.y1, t) - hop.high * 4 * t * (1 - t);
      if (t < 1) return;
      left = 0;
      timm.mode = timm.goal ? 'run' : 'stand';
      timm.since = 0;
    }
    if (!timm.goal) return;
    if (timm.mode === 'run') {
      plan(timm);
      if (timm.mode !== 'run' || !timm.goal) return;
      const far = timm.goal.x - timm.x;
      const step = Math.min(Math.abs(far), timm.speed * left);
      if (far) timm.facing = Math.sign(far);
      timm.x += Math.sign(far) * step;
      timm.stride += step;
      if (Math.abs(far) - step < 1) {
        timm.y = timm.goal.y;
        arrive(timm);
      }
    }
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  const prints = new Map<string, HTMLCanvasElement>();
  function printOf(frame: Frame, hat?: HatName) {
    const key = `${frame} ${hat}`;
    let print = prints.get(key);
    if (!print) {
      const small = drawWearing(frame, hat && hats[hat]);
      print = document.createElement('canvas');
      print.width = print.height = PRINT.size * FINE;
      const big = print.getContext('2d')!;
      big.imageSmoothingEnabled = false;
      big.drawImage(small, 0, 0, print.width, print.height);
      prints.set(key, print);
    }
    return print;
  }

  function frameOf(timm: Timm): Frame {
    const { mode, kind, since, stride } = timm;
    if (kind === 'dog') {
      if (mode === 'run') return `dog${(Math.floor(stride / 7) % 4) as 0 | 1 | 2 | 3}`;
      if (mode === 'hop' || mode === 'fly' || mode === 'held') return 'dogLeap';
      return timm.pose ?? 'dog';
    }
    if (mode === 'held') return Math.floor(clock * 9) % 2 ? 'fall' : 'rise';
    if (mode === 'fly') return timm.vy < 0 ? 'tuck' : 'fall';
    if (mode === 'hop') return timm.hop.t < 0.45 ? 'rise' : timm.hop.t < 0.65 ? 'apex' : 'fall';
    if (mode === 'run')
      return `run${(Math.floor(stride / 5.5) % 8) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;
    if (timm.pose) return timm.pose;
    if (since < 0.09) return 'land';
    return (clock + timm.offset * 9) % 1.6 < 0.8 ? 'idle' : 'breathe';
  }

  function drawTimm(on: CanvasRenderingContext2D, timm: Timm) {
    const { x, y, facing, load, brush, borrowed, behind } = timm;
    const size = PRINT.size * UNIT;
    on.save();
    if (behind !== undefined) {
      on.beginPath();
      on.rect(x - 60, behind - 200, 120, 200);
      on.clip();
    }
    on.translate(Math.round(x * scale) / scale, Math.round(y * scale) / scale);
    if (facing < 0) on.scale(-1, 1);
    on.drawImage(printOf(frameOf(timm), timm.hat), -PRINT.x * UNIT, -PRINT.y * UNIT, size, size);
    if (borrowed) {
      on.font = `${15 * UNIT * 0.75}px sans-serif`;
      on.textAlign = 'center';
      on.textBaseline = 'alphabetic';
      on.fillText(borrowed, 0, -17 * UNIT);
    }
    if (brush) {
      const up = Math.sin(clock * 22 + timm.offset * 6) * 3;
      on.fillStyle = '#17131a';
      on.fillRect(6 * UNIT, -10 * UNIT + up, 2 * UNIT, 7 * UNIT);
      on.fillStyle = brush;
      on.fillRect(5 * UNIT, -13 * UNIT + up, 4 * UNIT, 4 * UNIT);
    }
    on.restore();
    if (timm.sign) {
      on.fillStyle = '#7a5638';
      on.fillRect(x + 8, y - 52, 3, 40);
      on.fillStyle = '#f2b61d';
      on.fillRect(x - 9, y - 72, 37, 24);
      on.fillStyle = '#17131a';
      on.font = `800 13px sans-serif`;
      on.textAlign = 'center';
      on.textBaseline = 'middle';
      on.fillText(timm.sign, x + 9.5, y - 59.5);
    }
    if (load) {
      load.dx = x - load.x - load.width / 2;
      load.dy = y - TALL - 7 - load.baseline;
    }
  }

  const colorOf = (word: Word) =>
    word.painted ? inkNow : was.has(word.range) ? inkWas : word.color;
  function drawWord(on: CanvasRenderingContext2D, word: Word) {
    const { x, width, baseline, dx, dy, turn, size, height, says } = word;
    on.save();
    on.font = word.font;
    if ('letterSpacing' in on) on.letterSpacing = word.spacing;
    on.fillStyle = colorOf(word);
    on.textBaseline = 'alphabetic';
    // It turns around its middle, not its baseline.
    const middle = height * 0.24;
    on.translate(x + width / 2 + dx, baseline + dy - middle);
    if (turn) on.rotate(turn);
    if (size !== 1) on.scale(size, size);
    if (says) {
      // It starts where the right one did, so the gap is where a gap would be.
      on.translate(-width / 2, 0);
      const wide = on.measureText(says).width;
      if (wide > width) on.scale(width / wide, 1);
      on.fillText(says, 0, middle);
    } else on.fillText(word.text, -width / 2, middle);
    on.restore();
  }

  let voice = '';
  const DEEP = 25;
  /** Drawn things that are there to be read, too. */
  const signs = new Set<() => { x: number; y: number; w: number; h: number }>();
  /** What is there to read apart from the words they may carry. */
  const print = () =>
    [
      ...document.querySelectorAll(
        '.todo :is(legend, label), .turn, .todo .shown > *, .tally, .photos figcaption'
      ),
    ]
      .filter(el => el.checkVisibility({ opacityProperty: true }))
      .map(boxOf);
  /** Over his head, or next to it if that leaves more of the page to read. */
  function placeBubble(timm: Timm, wide: number): Spot {
    const { x, y, load, mode } = timm;
    const most = page.width - wide - 6;
    const top = Math.max(view.top + 6, y - TALL - 34 - (load ? 24 : 0));
    const over = (left: number): Spot => ({ left: clamp(left, 6, most), top, tail: 'down' });
    const above = over(x - wide / 2);
    if (mode !== 'stand') return above;
    const beside = Math.max(view.top + 6, y - TALL * 0.62 - DEEP / 2);
    const spots = [
      above,
      over(x - 18),
      over(x + 18 - wide),
      { left: x + 24, top: beside, tail: 'left' as const },
      { left: x - 24 - wide, top: beside, tail: 'right' as const },
    ].filter(({ left }) => left >= 6 && left <= most);
    const printed = print();
    const marked = [...signs].map(where => where());
    /** How much of it is on top of something. */
    const covers = ({ left, top }: Spot) => {
      const under = (l: number, t: number, r: number, b: number) =>
        Math.max(0, Math.min(r, left + wide + 3) - Math.max(l, left - 3)) *
        Math.max(0, Math.min(b, top + DEEP + 2) - Math.max(t, top - 2));
      let sum = 0;
      for (const { x: l, y: t, width, height, loose } of page.words)
        if (!loose) sum += under(l, t, l + width, t + height);
      for (const { left, top, right, bottom } of printed) sum += under(left, top, right, bottom);
      for (const { x, y, w, h } of marked) sum += 2 * under(x, y, x + w, y + h);
      for (const other of everyone) {
        const spot = other !== timm && other.bubble?.spot;
        if (spot) sum += 3 * under(spot.left, spot.top, spot.left + wide, spot.top + DEEP);
        if (other !== timm) sum += 3 * under(other.x - 10, other.y - TALL, other.x + 10, other.y);
      }
      return sum;
    };
    let best = above;
    let least = Infinity;
    for (const [i, spot] of spots.entries()) {
      const sum = covers(spot) + i * 40;
      if (sum < least) [best, least] = [spot, sum];
    }
    return best;
  }
  function drawBubble(on: CanvasRenderingContext2D, timm: Timm) {
    const { x, y, bubble } = timm;
    if (!bubble) return;
    const { text, shout } = bubble;
    on.font = voice;
    if ('letterSpacing' in on) on.letterSpacing = '0px';
    on.textAlign = 'left';
    on.textBaseline = 'middle';
    const wide = on.measureText(text).width + 18;
    if (bubble.spot?.x !== x || bubble.spot.y !== y)
      bubble.spot = { ...placeBubble(timm, wide), x, y };
    const { left, top, tail } = bubble.spot;
    on.fillStyle = shout ? colors.mark : colors.ink;
    on.beginPath();
    on.roundRect(left, top, wide, DEEP, 7);
    if (tail === 'down') {
      const tip = clamp(x, left + 12, left + wide - 12);
      on.moveTo(tip - 5, top + DEEP);
      on.lineTo(tip, top + DEEP + 5);
      on.lineTo(tip + 5, top + DEEP);
    } else {
      const edge = tail === 'left' ? left : left + wide;
      const middle = top + DEEP / 2;
      on.moveTo(edge, middle - 5);
      on.lineTo(edge + (tail === 'left' ? -5 : 5), middle);
      on.lineTo(edge, middle + 5);
    }
    on.fill();
    on.fillStyle = shout ? '#fff' : colors.ground;
    on.fillText(text, left + 9, top + 13);
  }

  const colors = { ink: '#111', ground: '#fff', mark: '#e8002d' };
  /** The colours of the page, which follow the light in the room. */
  function match() {
    const probe = document.createElement('i');
    probe.hidden = true;
    document.body.append(probe);
    const read = (color: string) => {
      probe.style.color = color;
      return getComputedStyle(probe).color;
    };
    colors.ink = read('var(--ink)');
    colors.ground = read('var(--ground)');
    colors.mark = read('var(--mark)');
    voice = `600 13px ${getComputedStyle(document.body).fontFamily}`;
    probe.remove();
  }

  function draw(on: CanvasRenderingContext2D, top: number, bottom: number) {
    for (const word of page.words) {
      if (!word.loose || word.away) continue;
      const y = word.y + word.dy;
      if (y < bottom + 40 && y + word.height > top - 40) drawWord(on, word);
    }
    for (const prop of props) prop(on, clock);
    for (const timm of everyone)
      if (timm.y > top - 10 && timm.y - TALL * 2 < bottom) drawTimm(on, timm);
  }

  // ── The loop ─────────────────────────────────────────────────────────────

  let last = performance.now();
  let pace = 1;
  let frame = 0;
  let drawn = 0;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    // When everyone rests, a breath now and then is enough.
    const busy =
      waits.size + steps.size + props.size > 0 ||
      everyone.some(({ mode, bubble }) => mode !== 'stand' || bubble);
    look();
    const from = clamp(view.top - SPARE, 0, Math.max(0, page.height - canvasTall));
    const drifts =
      canvasTop < 0 ||
      view.top < canvasTop + (canvasTop ? SPARE * 0.4 : 0) ||
      view.top + innerHeight > canvasTop + canvasTall - SPARE * 0.4;
    if (!busy && !drifts && now - drawn < 200) return;
    const dt = Math.min(0.05, ((now - last) / 1000) * pace);
    last = drawn = now;
    clock += dt;
    if (drifts && from !== canvasTop) {
      canvasTop = Math.round(from);
      canvas.style.transform = `translateY(${canvasTop}px)`;
    }
    for (const wait of waits)
      if (wait.at <= clock) {
        waits.delete(wait);
        wait.then();
      }
    for (const step of steps)
      if (step.step(dt, clock)) {
        steps.delete(step);
        step.then();
      }
    for (const timm of [...everyone]) {
      move(timm, dt);
      if (timm.bubble && timm.bubble.until < clock) timm.bubble = undefined;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, page.width, canvasTall);
    ctx.translate(0, -canvasTop);
    draw(ctx, canvasTop, canvasTop + canvasTall);
    for (const timm of everyone) drawBubble(ctx, timm);
  }

  // ── Picking them up ──────────────────────────────────────────────────────

  let grip:
    { timm: Timm; id: number; x: number; y: number; t: number; vx: number; vy: number } | undefined;
  const under = (event: PointerEvent) => {
    // Someone is in the picture, with the page behind it.
    if (root.dataset.room) return;
    // Whatever can be pressed comes first, however many of them walk in front of it.
    if ((event.target as Element).closest?.('a, button, input, label, summary, .strip')) return;
    const x = event.pageX;
    const y = event.pageY;
    const room = event.pointerType === 'touch' ? 20 : 13;
    return everyone.findLast(
      timm =>
        !timm.busy &&
        timm.behind === undefined &&
        Math.abs(timm.x - x) < room &&
        y < timm.y + 6 &&
        y > timm.y - TALL - 8
    );
  };
  addEventListener(
    'pointerdown',
    event => {
      if (event.button) return;
      const timm = under(event);
      if (!timm) return;
      event.preventDefault();
      event.stopPropagation();
      grip = {
        timm,
        id: event.pointerId,
        x: event.pageX,
        y: event.pageY,
        t: event.timeStamp,
        vx: 0,
        vy: 0,
      };
      timm.mode = 'held';
      timm.pose = undefined;
      root.toggleAttribute('data-holding', true);
      picked?.(timm);
    },
    { capture: true, signal }
  );
  // A finger on one of them moves him, not the page. And it is no click on what is under him.
  addEventListener('touchmove', event => grip && event.preventDefault(), {
    passive: false,
    signal,
  });
  let letGo = 0;
  addEventListener(
    'click',
    event => {
      if (event.timeStamp - letGo > 60) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal }
  );
  addEventListener(
    'pointermove',
    event => {
      if (!grip) {
        if (event.pointerType === 'mouse') root.toggleAttribute('data-over-timm', !!under(event));
        return;
      }
      if (event.pointerId !== grip.id) return;
      const dt = Math.max(1, event.timeStamp - grip.t) / 1000;
      grip.vx = mix(grip.vx, (event.pageX - grip.x) / dt, 0.4);
      grip.vy = mix(grip.vy, (event.pageY - grip.y) / dt, 0.4);
      Object.assign(grip, { x: event.pageX, y: event.pageY, t: event.timeStamp });
      grip.timm.x = event.pageX;
      grip.timm.y = event.pageY + TALL * 0.6;
    },
    { signal }
  );
  const release = (event: PointerEvent) => {
    if (event.pointerId !== grip?.id) return;
    const { timm, vx, vy, t } = grip;
    const thrown = event.timeStamp - t < 80;
    grip = undefined;
    letGo = event.timeStamp;
    root.removeAttribute('data-holding');
    timm.mode = 'fly';
    timm.vx = thrown ? clamp(vx, -1400, 1400) : 0;
    timm.vy = thrown ? clamp(vy, -1500, 900) : 0;
    dropped?.(timm, Math.hypot(timm.vx, timm.vy));
  };
  addEventListener('pointerup', release, { signal });
  addEventListener('pointercancel', release, { signal });
  let picked: ((timm: Timm) => void) | undefined;
  let dropped: ((timm: Timm, speed: number) => void) | undefined;

  // ── When the page changes under them ─────────────────────────────────────

  let measured = '';
  let settling = 0;
  const sizes = () => bare(() => `${root.clientWidth} ${innerHeight} ${root.scrollHeight}`);
  function remeasure() {
    const now = sizes();
    if (signal.aborted || now === measured) return;
    // The photos are still making room for one of them.
    if (document.getAnimations().some(({ id }) => id === 'glide')) return later();
    measured = now;
    const old = page;
    page = bare(() => readPage(old));
    fit();
    look();
    // Whoever stood on something still does.
    for (const timm of everyone) {
      if (timm.mode !== 'stand') continue;
      const line = old.ledges.findIndex(
        ({ y, left, right }) =>
          Math.abs(y - timm.y) < 4 && timm.x > left - 12 && timm.x < right + 12
      );
      const next = page.ledges[line];
      if (!next || old.ledges.length !== page.ledges.length) continue;
      timm.y = next.y;
      timm.x = clamp(timm.x, next.left, next.right);
      if (timm.behind !== undefined) timm.behind = next.y;
    }
    if (page.words === old.words) return;
    took.clear();
    lost();
  }
  const later = () => {
    clearTimeout(settling);
    settling = window.setTimeout(remeasure, 100);
  };
  const watch = new ResizeObserver(later);
  watch.observe(document.body);
  addEventListener('resize', later, { signal });
  const dark = matchMedia('(prefers-color-scheme: dark)');
  dark.addEventListener('change', relight, { signal });
  function relight() {
    match();
    if (remix) mixPot(remix());
    measured = '';
    remeasure();
  }

  match();
  fit();
  look();
  /** For when something moved, and the page is as long as it was. */
  function recheck() {
    measured = '';
    later();
  }
  measured = sizes();
  document.fonts.ready.then(recheck);
  frame = requestAnimationFrame(tick);
  peek.draw = on => draw(on, view.top, view.bottom);

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    clearTimeout(settling);
    watch.disconnect();
    canvas.remove();
    for (const name of [TOOK, INK, WAS]) CSS.highlights.delete(name);
    for (const name of INKS) root.style.removeProperty(name);
    for (const name of ['data-holding', 'data-over-timm']) root.removeAttribute(name);
    peek.draw = peek.ink = undefined;
  });

  return {
    get page() {
      return page;
    },
    get clock() {
      return clock;
    },
    view,
    colors,
    everyone,
    props,
    seen,
    scene,
    hire,
    fire,
    go,
    leave,
    say,
    lift,
    drop,
    paint,
    openPot,
    mixPot,
    scrub,
    relight,
    recheck,
    halt,
    /** There is more to do after this. */
    hurry: (isOn: boolean) => (pace = isOn ? 3 : 1),
    signs,
    boxOf,
    /** Everything on the page is this colour now, so the picture of the page may be too. */
    dry: () => (peek.ink = inkNow || undefined),
    /** Someone's hand is on one of them, or has just let go. */
    onPick(pick: (timm: Timm) => void, drop: (timm: Timm, speed: number) => void) {
      picked = pick;
      dropped = drop;
    },
  };
}
