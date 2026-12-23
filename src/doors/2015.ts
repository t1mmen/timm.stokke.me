/**
 * 2015 loved parallax, so here is more. Up to 10 the dial pulls the page apart in
 * real depth: the same elements, still selectable and clickable, each with a place in
 * space, and the browser moves them. At 11 it is a canyon, drawn, with the page hung in it.
 */
import type { Room } from '.';
import { mix, smooth } from '../lib/math';
import { digCanyon, survey, SCRAPS, type Canyon, type Shown } from './2015/canyon';
import { WALLS } from './2015/cut';
import { makeDial } from './2015/dial';
import { framed, hang, placeOf, type Flight, type Flyer } from './2015/flight';
import {
  FIELDS,
  HALL,
  TOP,
  isFruit,
  isFront,
  lettering,
  look,
  pose,
  whereIs,
  type Room3d,
  type View,
} from './2015/levels';
import { blend, mat } from './2015/matrix';
import { EDGE, EYE, FRUIT, PICTURE, STOP, WAY, frameAt, lay } from './2015/path';
import { takeApart, type Piece } from './2015/pieces';
import { buildHall, facing, pace, riding } from './2015/ride';
import { tune, type Tune } from './2015/sound';
import './2015/room.css';

/** The canyon is longer than the page. */
const LONG = 5600;
const REWIND = 1300;
const HUSH = 150;
/** With less motion, flying is a row of pictures. */
const STILLS = 16;
/** Navy, green, olive, red, teal, orange, blue, yellow: everyone's palette that year. */
const FLAT: [number, number, number][] = [
  [0, 0.12, 0.25],
  [0.18, 0.8, 0.25],
  [0.24, 0.6, 0.44],
  [1, 0.25, 0.21],
  [0.22, 0.8, 0.8],
  [1, 0.52, 0.11],
  [0, 0.45, 0.85],
  [1, 0.86, 0],
];
/** How long each level has before the next one, and how briskly that one comes. */
const CLIMB = [1300, 1300, 1200, 650, 600, 550, 500, 1100, 800, 800, 2700];
const BRISK = [1, 1, 1, 0.75, 0.65, 0.6, 0.55, 0.5, 0.5, 0.5, 0.6, 1];
/** It waits this long after a touch, and longer for someone who has turned the dial. */
const PAUSE = 1400;
const LOOKING = 3500;
const nothing = (): View => ({
  x: 0,
  y: 0,
  z: 0,
  back: 0,
  pitch: 0,
  yaw: 0,
  roll: 0,
  sx: 0,
  sy: 0,
});

export async function enter({ stage, signal, calm }: Room) {
  // Getting hold of the speakers can take a fifth of a second, so do it while all is still.
  let sound: Tune | undefined;
  try {
    sound = tune(signal);
  } catch {}
  await document.fonts.ready;
  await new Promise(resolve => setTimeout(resolve));
  if (signal.aborted) return;
  const root = document.documentElement;
  const { body } = document;
  const page = document.querySelector<HTMLElement>('.page')!;
  const main = page.querySelector('main')!;
  const strip = document.querySelector<HTMLElement>('.strip')!;
  const button = page.querySelector<HTMLElement>('.door')!;
  const startedAt = scrollY;

  // ── Take the page off its scroll and hang it in front of a camera ────────

  let room!: Room3d;
  let pieces: Piece[] = [];
  let putBack = () => {};
  let canyon: Canyon | undefined;
  let flight!: Flight;
  let text!: ReturnType<typeof lettering>;
  let top = 0;
  let fruit: Piece | undefined;
  /** The last photo in its card: its size, and how far below the middle it sits. */
  let lastOne = { w: 1, h: 1, low: 0 };
  let sideways: Piece[] = [];
  let hanging: Piece[] = [];

  function build() {
    body.style.removeProperty('height');
    tall = body.offsetHeight;
    // Measured as if the page were at its top, which is where the camera counts from.
    const length = Math.max(1, root.scrollHeight - innerHeight);
    root.dataset.level = '0';
    const taken = takeApart(main);
    pieces = taken.pieces;
    putBack = taken.putBack;
    top = main.offsetTop;
    const H = innerHeight - strip.offsetHeight - top;
    const W = root.clientWidth;
    const green = pieces.find(p => p.kind === 'sheet' && p.row === 1)!;
    const brim = Math.min(green.y - green.h / 2, H * 0.62);
    const u = Math.min(1.15, Math.max(0.42, W / 1280));
    room = { W, H, eye: EYE, u, length, brim, pieces };
    text = lettering(pieces);
    fruit = pieces.find(isFruit);
    const card = pieces.find(p => p.about === 'photos' && p.kind === 'card' && p.i === p.n - 1);
    const photo = card?.el.querySelector<HTMLElement>('figure > img');
    if (card && photo) {
      const { top, height } = photo.getBoundingClientRect();
      const middle = top - card.el.getBoundingClientRect().top + height / 2;
      lastOne = { w: card.w, h: height, low: middle - card.h / 2 };
    }
    sideways = pieces.filter(
      p => ['card', 'text', 'head'].includes(p.kind) && p.about !== 'intro' && !isFruit(p)
    );
    hanging = pieces.filter(p => ['card', 'text', 'head', 'face'].includes(p.kind));
    // Every line goes its own way, but the things on it go together.
    const lines = [...new Set(sideways.map(p => Math.round(p.y / 40)))].sort((a, b) => a - b);
    for (const p of sideways) p.way = lines.indexOf(Math.round(p.y / 40)) % 2 ? 1 : -1;
    for (const p of pieces) {
      p.el.dataset.piece = p.prop ? (p.el.dataset.piece ?? '') : p.kind;
      if (p.kind === 'sheet') p.el.toggleAttribute('data-front', isFront(p.about));
    }
    root.dataset.level = String(level);
    flight = hang(() => canyon, room, text);
    lay(u);
    canyon?.cut(Math.max(0.55, u));
    fit();
    body.style.height = `${level === TOP ? innerHeight + LONG : tall}px`;
  }
  function unbuild() {
    flight.toss();
    root.removeAttribute('data-apart');
    for (const { el } of pieces) {
      delete el.dataset.piece;
    }
    putBack();
    for (const name of ['transform', '--ms', '--ease']) main.style.removeProperty(name);
    body.style.removeProperty('height');
    if (!root.getAttribute('style')) root.removeAttribute('style');
    if (!body.getAttribute('style')) body.removeAttribute('style');
    if (!main.getAttribute('style')) main.removeAttribute('style');
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'canyon';
  // Before the stylesheet knows about it, so that the page is measured without it.
  canvas.style.position = 'absolute';
  canvas.setAttribute('aria-hidden', 'true');
  let fine = 1;
  function fit() {
    const [w, h] = [root.clientWidth, innerHeight - strip.offsetHeight];
    const dots = Math.min(devicePixelRatio, 2, Math.sqrt(3.4e6 / (w * h))) * fine;
    canyon?.size(w, h, top + room.H / 2, dots);
  }
  let level = 0;
  let tall = 0;
  page.prepend(canvas);
  build();

  // ── The dial ─────────────────────────────────────────────────────────────

  let changedAt = 0;
  let took = 1;

  const dial = makeDial(stage, signal, {
    turn: next => turnTo(next, true),
    more,
    mute: quiet => sound?.mute(quiet),
  });
  /** `sure` things happen whatever the visitor does. */
  const timers = new Map<number, boolean>();
  const later = (ms: number, then: () => void, sure = false) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      then();
    }, ms);
    timers.set(id, sure);
  };
  const forget = (all = false) =>
    timers.forEach((sure, id) => {
      if (sure && !all) return;
      clearTimeout(id);
      timers.delete(id);
    });

  function arrange(ms: number, ease: string, spread: number) {
    main.style.setProperty('--ms', `${ms}ms`);
    main.style.setProperty('--ease', ease);
    for (const p of pieces) {
      const place = pose(p, level, room, text);
      // From the middle of the screen outward, with a little disorder.
      const off = Math.min(1, Math.abs(p.y - view.y) / 1600) * 0.6 + p.luck * 0.4;
      p.el.style.setProperty('--late', `${Math.round(off * spread)}ms`);
      if (p.prop) p.el.style.setProperty(p.prop, place);
      else p.el.style.transform = place;
    }
  }

  /**
   * `page`: the elements themselves. Everything else is drawn: up into the canyon and
   * flying, or on the way out of it, by the dial or by the slam.
   */
  let mode: 'page' | 'fly' | 'ease' | 'rewind' | 'hush' | 'fall' = 'page';
  let since = 0;
  const go = (next: typeof mode) => {
    mode = next;
    since = clock;
    root.toggleAttribute('data-flying', next !== 'page');
  };
  /** The elements take over where the drawing left off. */
  let wanted: number | undefined;
  /** Asked for 11 before there was one. */
  let eager = false;
  function handOver() {
    arrange(0, 'linear', 0);
    void main.offsetWidth;
    go('page');
    const next = wanted;
    wanted = undefined;
    if (next !== undefined) turnTo(next);
  }
  const jolt = (hard: number, ms = 260) => {
    if (calm) return;
    page.animate(
      {
        translate: ['0 0', `${hard * 0.4}px ${-hard}px`, `${-hard * 0.3}px ${hard * 0.5}px`, '0 0'],
      },
      { duration: ms, easing: 'ease-out' }
    );
  };

  // ── The climb ────────────────────────────────────────────────────────────

  /** When the next level comes by itself, until 11 has been seen. */
  let due = Infinity;
  let seen = calm;
  /** The dial has been turned by hand, so scrolling is for looking around. */
  let taken = false;
  let pulled = 0;
  /** How far the show before 11 has come. */
  let beat = 0;
  let wasAt = 0;
  function wait(ms: number) {
    if (seen) return;
    due = clock + ms;
    if (beat) dial.strain(false);
    beat = 0;
  }
  function takeOver() {
    forget();
    taken = true;
    wait(LOOKING);
  }
  function climb() {
    if (seen || falling) return;
    // Scrolling down is asking for more.
    if (scrollY > wasAt + 1) {
      if (taken) wait(LOOKING);
      else pulled = clock + 400;
    }
    wasAt = scrollY;
    if (pulled > clock) due = Math.min(due, changedAt + took * 0.8);
    const left = due - clock;
    if (left > 0) {
      if (level === 10 && beat < 1 && left < 2000) {
        beat = 1;
        dial.show(10, 'It goes to 11.');
        sound?.hush();
      }
      if (level === 10 && beat < 2 && left < 1000) {
        beat = 2;
        dial.strain(true);
        sound?.strain(1);
      }
      return;
    }
    const next = level + 1;
    taken = false;
    beat = 0;
    pulled = 0;
    turnTo(next, false, BRISK[next]);
    // Not dug yet: it goes on by itself once it is.
    if (eager) due = Infinity;
    if (next === TOP) return;
    jolt(1 + next * 1.5);
    due = clock + CLIMB[next];
    // The hall is walked from its beginning.
    if (next === 10) scrollTo(0, (wasAt = 0));
  }

  function turnTo(next: number, byHand = false, brisk = 1) {
    if (byHand) takeOver();
    dial.strain(false);
    if (!['page', 'fly'].includes(mode)) wanted = next;
    if (next === level || !['page', 'fly'].includes(mode)) return;
    if (next === 0) return slam();
    if (next === TOP && !canyon) {
      // Still being dug. The hall is on the way there anyway.
      eager = true;
      next = TOP - 1;
      if (next === level) return;
    } else eager = false;
    const before = level;
    level = next;
    Object.assign(left, view);
    changedAt = clock;
    const big = next >= 8 || before >= 8;
    took = calm ? 1 : (big ? 1500 : 900) * brisk;
    dial.show(next);
    sound?.turnTo(next);
    if (!byHand) sound?.knock(next / TOP);
    ended = 0;
    flying = next === TOP && !calm;
    body.style.height = `${next === TOP ? innerHeight + LONG : tall}px`;
    if (next === TOP) {
      seen = true;
      flight.prepare(true);
      flight.leaveFrom(standing);
      wasLoose = before >= 9;
      if (before < 10) rock.fill(0);
      scrollTo(0, 0);
      at = 0;
      idleSince = clock + 1900;
      root.dataset.level = String(next);
      go('fly');
      jolt(16, 420);
      later(calm ? 0 : 3000, () => dial.show(TOP, 'Scroll to fly, move to steer.'));
      return;
    }
    if (before === TOP) {
      forget();
      flight.leaveFrom();
      leftView.set(eye);
      flight.headFor(p => pose(p, next, room, text));
      root.dataset.level = String(next);
      scrollTo(0, 0);
      at = 0;
      Object.assign(left, view, nothing());
      took = calm ? 1 : 1000;
      return go('ease');
    }
    root.dataset.level = String(next);
    arrange(
      (big ? 1500 : 950) * brisk,
      big ? 'cubic-bezier(.3,0,.1,1)' : 'cubic-bezier(.2,1.3,.35,1)',
      (next >= 8 ? 420 : 180) * brisk
    );
  }
  /** Where an element is right now, also halfway to somewhere. */
  function standing({ el, kind }: Piece) {
    const { transform, translate } = getComputedStyle(el, kind === 'face' ? '::before' : null);
    const [x, y = '0px', z = '0px'] = translate.split(' ');
    return translate === 'none' ? transform : `translate3d(${x},${y},${z}) ${transform}`;
  }

  function more() {
    if (!['page', 'fly'].includes(mode) || falling) return;
    takeOver();
    if (level < (canyon ? TOP : TOP - 1)) turnTo(level + 1);
    else slam();
  }

  /** Everything back where it was, at once, and you hear it land. */
  let falling = false;
  let backFrom = 0;
  let hits = 0;
  function slam() {
    if (falling || level === 0) return;
    flying = false;
    forget();
    if (level < TOP || calm) return drop();
    // From the bottom of the canyon it is a long way back, and you should feel all of it.
    backFrom = at;
    if (at < LONG * 0.05) return hush();
    dial.show(TOP, '');
    sound?.rewind();
    go('rewind');
  }
  function hush() {
    flight.leaveFrom();
    leftView.set(eye);
    sound?.hush();
    go('hush');
  }
  function letGo() {
    root.dataset.falling = '';
    dial.show(0, '');
    sound?.fall();
    hits = 0;
    go('fall');
  }
  /** One more piece is back. The big ones shake the floor and raise some dust. */
  function hit({ p, w, h }: Flyer) {
    const floor = p.kind === 'sheet';
    if (floor && p.row > 2) return;
    sound?.hit(floor || p.kind === 'face', hits++);
    shake = Math.max(shake, floor ? 15 : p.kind === 'letter' ? 1.5 : 5);
    const chips = floor ? 60 : p.kind === 'letter' ? 1 : 9;
    for (let i = 0; i < chips; i++) {
      const side = Math.random();
      const along = Math.random() - 0.5;
      const edge = Math.random() < 0.5 ? -0.5 : 0.5;
      // From under the edges, outward.
      const [x, y] = side < 0.4 && !floor ? [edge * w, along * h] : [along * w, edge * h];
      const n = puff++ % SCRAPS;
      dust.set(
        [p.x - room.W / 2 + x, p.y + y, 0, 5 + Math.random() * 9, Math.random() * 6, 0.9],
        n * 6
      );
      drifting.set(
        [
          x * 0.5 + (Math.random() - 0.5) * 260,
          y * 0.7 - 120 - Math.random() * 200,
          420 + Math.random() * 500,
          1,
        ],
        n * 4
      );
    }
  }
  function drop() {
    falling = true;
    ended = 0;
    Object.assign(left, view);
    const flew = level === TOP;
    level = 0;
    changedAt = clock;
    took = calm ? 1 : 430;
    sound?.fall();
    root.dataset.falling = '';
    body.style.height = `${tall}px`;
    scrollTo(0, 0);
    at = scrollY;
    if (flew) handOver();
    arrange(calm ? 0 : 430, 'cubic-bezier(.75,0,.9,.55)', 0);
    dial.show(0, '');
  }
  function land() {
    falling = false;
    // Things keep their looks in the air. Only the floor makes them a page again.
    delete root.dataset.falling;
    root.dataset.level = '0';
    sound?.land();
    later(calm ? 0 : 420, () => dial.show(0));
    if (calm) return;
    page.animate(
      { translate: ['0 0', '0 12px', '0 -5px', '0 2px', '0 0'] },
      { duration: 300, easing: 'ease-out' }
    );
    strip.animate(
      { translate: ['0 0', '0 -16px', '0 0', '0 -4px', '0 0'] },
      { duration: 420, easing: 'ease-out' }
    );
  }

  // ── The camera ───────────────────────────────────────────────────────────

  const view = nothing();
  const left = nothing();
  const goal = nothing();
  let clock = 0;
  let at = scrollY;
  let mx = 0;
  let my = 0;
  let handX = 0;
  let handY = 0;
  let bank = 0;
  let flying = false;
  let idleSince = 0;
  let ended = 0;
  let speed = 0;
  let shake = 0;
  let last = 0;
  let handle = 0;
  let carry = 0;
  let push = 0;
  let low = 0;
  let slid = 0;
  let held = 0;
  let hung = 0;
  let slow = 0;

  const eye = mat();
  const leftView = mat();
  const glow = mat();
  const rock = new Float32Array(WALLS);
  const hall = Array.from({ length: WALLS }, mat);
  let away = 5000;
  let wasLoose = false;
  const shown: Shown = {
    ...{ view: eye, focal: EYE, rock, alpha: 0, day: 0, hall },
    ...{ glow: new Float32Array(3), vista: 0 },
  };
  const dust = new Float32Array(SCRAPS * 6);
  const drifting = new Float32Array(SCRAPS * 4);
  let puff = 0;

  /** Scraps fly up, slow down and settle. True while any still do. */
  function settle(lapse: number) {
    let any = false;
    const drag = Math.exp(-lapse / 260);
    for (let i = 0; i < SCRAPS; i++) {
      const life = drifting[i * 4 + 3];
      if (life <= 0) continue;
      any = true;
      drifting[i * 4 + 3] = life - lapse / 900;
      for (let k = 0; k < 3; k++) {
        dust[i * 6 + k] += (drifting[i * 4 + k] * lapse) / 1000;
        drifting[i * 4 + k] *= drag;
      }
      drifting[i * 4 + 1] += lapse * 0.5;
      dust[i * 6 + 4] += lapse / 160;
      dust[i * 6 + 5] = Math.max(0, Math.min(1, life * 2));
    }
    return any;
  }

  function frame(now: number) {
    handle = requestAnimationFrame(frame);
    const lapse = last ? Math.min(50, Math.max(1, now - last)) : 16;
    // A machine that cannot keep up gets a slightly coarser picture, not a slower one.
    if (canyon && last && mode === 'fly' && clock - since > 2500) {
      slow = slow * 0.96 + (now - last) * 0.04;
      if (slow > 24 && fine > 0.55) {
        fine *= 0.8;
        slow = 12;
        fit();
      }
    }
    last = now;
    clock += lapse;

    // Still air is dull, so it drifts a little on its own.
    const drift = calm ? 0 : 0.22;
    const ease = 1 - Math.exp(-lapse / 180);
    const lean = (handX + Math.sin(clock / 2300) * drift - mx) * ease;
    mx += lean;
    my += (handY + Math.cos(clock / 3100) * drift - my) * ease;
    // It leans into the turn while the hand is still moving.
    bank +=
      (Math.max(-26, Math.min(26, (lean / lapse) * 5200)) - bank) * (1 - Math.exp(-lapse / 140));

    climb();
    if (mode === 'page') flat(lapse);
    else if (canyon) drawn(lapse);
    if (canyon && (level === 10 || canvas.style.visibility || mode !== 'page'))
      paint(lapse, canyon);
    if (mode === 'page' && level > 0 && level !== TOP) flight.prepare();
  }

  /** Up to 10, the page itself in front of a camera. */
  function flat(lapse: number) {
    const { length, W, H } = room;
    if (calm)
      at = level > 8 ? (Math.round((scrollY / length) * STILLS) / STILLS) * length : scrollY;
    else at += (scrollY - at) * (1 - Math.exp(-lapse / (level > 8 ? 220 : 70)));
    if (!calm && Math.abs(scrollY - at) < 0.05) at = scrollY;
    if (falling && clock - changedAt > took) land();

    look(goal, level, room, at, mx, my, calm ? 0 : clock / 1000);
    const t = Math.min(1, (clock - changedAt) / took);
    const k = falling ? t ** 3 : 1 - (1 - t) ** 4;
    for (const f of FIELDS) view[f] = t < 1 ? mix(left[f], goal[f], k) : goal[f];

    main.style.transform = `translate(${W / 2}px,${H / 2}px) perspective(${room.eye}px) translateZ(${(-view.back).toFixed(2)}px) rotateX(${view.pitch.toFixed(3)}deg) rotateY(${view.yaw.toFixed(3)}deg) rotateZ(${view.roll.toFixed(3)}deg) matrix3d(1,0,0,0,0,1,0,0,${view.sx.toFixed(4)},${view.sy.toFixed(4)},1,0,0,0,0,1) translate3d(${(-view.x).toFixed(2)}px,${(-view.y).toFixed(2)}px,${(-view.z).toFixed(2)}px)`;

    const slide =
      level >= 5 && level < 8
        ? Math.min(1, slid + lapse / 700)
        : Math.max(0, slid - lapse / (falling ? 300 : 700));
    if (slide || slid)
      for (const p of sideways) {
        // Exactly in place when it is in the middle of the screen, and nowhere else.
        const off = Math.max(-1, Math.min(1, (p.y - view.y) / (H * 0.62)));
        const x = Math.sign(off) * Math.max(0, Math.abs(off) - 0.18) ** 1.4 * W * 0.8;
        p.el.style.translate = slide ? `${(x * slide * p.way).toFixed(1)}px` : '';
      }
    slid = slide;

    // In the hall you pass between things, not through the letters on them.
    for (const p of hanging) {
      const far = EYE + view.z + p.row * HALL;
      const want = level === 10 && t === 1 ? smooth(1000, 380, far) : 0;
      const aside = calm ? want : mix(p.aside, want, 1 - Math.exp(-lapse / 90));
      if (!aside && !p.aside) continue;
      p.aside = aside < 0.001 ? 0 : aside;
      const off = p.x - W / 2;
      const beside = Math.abs(off) > W * 0.08 && p.kind !== 'head';
      const go = p.aside * (beside ? W * 0.6 * Math.sign(off) : H * (p.i % 2 ? 0.9 : -0.9));
      const place = p.aside ? (beside ? `${go.toFixed(1)}px` : `0 ${go.toFixed(1)}px`) : '';
      if (p.prop) p.el.style.setProperty('--face-aside', place || 'none');
      else if (p.aside || !slide) p.el.style.translate = place;
    }

    if (!fruit) return;
    const want = level === 7 ? 1 : 0;
    held += (want - held) * (1 - Math.exp(-lapse / (falling ? 60 : want ? 150 : 260)));
    if (held < 0.002 && !want) held = 0;
    if (held || hung) {
      const x = W / 2 + W * 0.2 + mx * W * 0.1 - fruit.x;
      const y = view.y + (calm ? 0 : Math.sin(clock / 900) * 10) + my * 40 - fruit.y;
      fruit.el.style.translate = held
        ? `${(x * held).toFixed(1)}px ${(y * held).toFixed(1)}px ${(330 * held).toFixed(1)}px`
        : '';
    }
    hung = held;
  }

  /** At 11, and on the way out of it. */
  function drawn(lapse: number) {
    const t = clock - since;
    const { W, H, u } = room;
    if (mode === 'fly' || mode === 'rewind') {
      const was = at;
      if (flying && clock > idleSince && !ended) {
        carry += (pace((at / LONG) * WAY) * lapse * LONG) / WAY / 1000;
        const step = Math.floor(carry);
        carry -= step;
        if (step) scrollBy({ top: step, behavior: 'instant' });
      }
      const back = Math.min(1, t / REWIND);
      // It has to get going, and then it just stops.
      if (mode === 'rewind') at = backFrom * (1 - back ** 2.2 * (1.9 - 0.9 * back));
      else if (calm) at = (Math.round((scrollY / LONG) * STILLS) / STILLS) * LONG;
      else at += (scrollY - at) * (1 - Math.exp(-lapse / 240));
      if (Math.abs(scrollY - at) < 0.05) at = scrollY;
      const s = (at / LONG) * WAY;
      const quick = (Math.abs(at - was) / lapse / LONG) * WAY * 1000;
      speed = mix(speed, smooth(350, 4200, quick), 1 - Math.exp(-lapse / 160));
      sound?.blow(Math.min(1, speed * 1.6 + 0.12));
      const s0 = (was / LONG) * WAY;
      if (mode === 'fly') {
        if (s0 < EDGE + 250 && s >= EDGE + 250) sound?.drop();
        if (s0 < FRUIT - 700 && s >= FRUIT - 700) sound?.whoosh();
      }

      // The end of the canyon: a good look at the picture, then into it, then the floor.
      if (mode === 'rewind') {
        push *= Math.exp(-lapse / 90);
        low *= Math.exp(-lapse / 90);
      } else if (at > LONG - 6 && !calm) {
        ended ||= clock;
        const since = clock - ended;
        // Into the photo itself, which hangs a little lower than its frame.
        const width = framed(u);
        const size = width / lastOne.w;
        const fill = Math.max(W / width, (H + top * 2) / (lastOne.h * size)) * 1.08;
        const near = smooth(1500, 3600, since) ** 2;
        push = near * (STOP - EYE / fill);
        low = near * lastOne.low * size;
        if (since > 4300) return slam();
      } else {
        ended = 0;
        push *= Math.exp(-lapse / 200);
        low *= Math.exp(-lapse / 200);
      }
      riding(eye, s, mx, my, bank, calm ? 0 : speed, clock, room, push, low);
      // From wherever the page was being looked at, into the canyon.
      const up = calm ? 1 : Math.min(1, t / 1500);
      if (mode === 'fly' && up < 1) {
        facing(leftView, left, room);
        blend(eye, leftView, eye, up * up * (3 - 2 * up));
      }
      for (let i = 0; i < WALLS; i++) rock[i] = calm ? 1 : buckle((t - 60 - i * 16) / 950);
      if (mode === 'rewind') rock.fill(1);
      flight.fly(s, mode === 'rewind' || calm ? 1e6 : t, clock, lapse, calm ? 0 : speed, wasLoose);
      if (mode === 'rewind' && t > REWIND) hush();
      return;
    }
    speed *= Math.exp(-lapse / 60);
    if (mode === 'hush') {
      if (t > HUSH) letGo();
      return;
    }
    if (mode === 'ease') {
      look(goal, level, room, 0, mx, my, clock / 1000);
      const k = Math.min(1, t / took);
      const e = k * k * (3 - 2 * k);
      blend(eye, leftView, facing(eye, goal, room), e);
      Object.assign(view, goal);
      flight.ease(e, level >= 9);
      for (let i = 0; i < WALLS; i++) rock[i] = level === 10 ? 1 - smooth(0.1, 0.8, k) : 1;
      if (k === 1) handOver();
      return;
    }
    look(goal, 0, room, 0, 0, 0, 0);
    blend(eye, leftView, facing(eye, goal, room), smooth(0, 240, t));
    flight.fall(t, hit);
    if (t < flight.fallTime) return;
    level = 0;
    body.style.height = `${tall}px`;
    scrollTo(0, 0);
    at = 0;
    Object.assign(view, goal);
    Object.assign(left, goal);
    changedAt = clock;
    root.dataset.level = '0';
    handOver();
    land();
  }
  /** Goes too far, comes back, and settles. */
  const buckle = (t: number) =>
    t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-5.5 * t) * Math.cos(t * 9) * (1 - t);

  function paint(lapse: number, canyon: Canyon) {
    const inHall = level === 10 && mode === 'page';
    if (inHall) facing(eye, view, room);
    const walls =
      mode === 'fall' ? (clock - since < 250 ? 1 : 0) : level >= 10 || mode === 'rewind' ? 1 : 0;
    shown.alpha =
      mode === 'fall' || calm
        ? walls
        : Math.max(0, Math.min(1, shown.alpha + (walls ? lapse : -lapse) / 320));
    away = level >= 10 ? away * Math.exp(-lapse / 200) : 5000;
    buildHall(hall, away);
    if (inHall) rock.fill(0);
    shown.day = mix(shown.day, level === 10 ? 0 : 1, calm ? 1 : 1 - Math.exp(-lapse / 200));
    shown.focal = EYE * (1 - 0.28 * speed * (mode === 'page' ? 0 : 1));
    if (mode === 'page') speed *= 0.9;
    frameAt(glow, inHall ? PICTURE : Math.min(PICTURE + 1200, (at / LONG) * WAY + 5200));
    for (let k = 0; k < 3; k++) shown.glow[k] = inHall ? (k === 2 ? -9000 : 0) : glow[12 + k];
    // Out on the edge the light is where the ground would have gone on.
    const s = (at / LONG) * WAY;
    shown.vista = inHall ? 0 : smooth(7600, 8800, s) * (1 - smooth(EDGE + 500, EDGE + 1100, s));
    const open = shown.vista * (1 - smooth(EDGE - 200, EDGE + 700, s));
    if (open) {
      frameAt(glow, EDGE - 700);
      for (let k = 0; k < 3; k++) {
        const out = glow[12 + k] - (k === 1 ? 700 : glow[8 + k] * 9000);
        shown.glow[k] = mix(shown.glow[k], out, open);
      }
    }
    shake = shake < 0.2 ? 0 : shake * Math.exp(-lapse / 70);
    if (shake) {
      eye[12] += Math.sin(clock * 0.9) * shake * 0.5;
      eye[13] += Math.cos(clock * 1.1) * shake;
    }
    const moving = settle(lapse);
    canvas.style.visibility = shown.alpha > 0 || mode !== 'page' || moving ? 'visible' : '';
    canyon.draw(shown, inHall || mode === 'page' ? none : flight.list, dust, moving);
  }
  const none: Flyer[] = [];

  // ── Hands ────────────────────────────────────────────────────────────────

  addEventListener(
    'pointermove',
    event => {
      if (calm || event.pointerType === 'touch') return;
      handX = (event.clientX / innerWidth) * 2 - 1;
      handY = (event.clientY / innerHeight) * 2 - 1;
    },
    { signal }
  );
  const mine = (event: Event) => {
    idleSince = clock + PAUSE;
    if (event instanceof KeyboardEvent && event.key === 'Tab') taken = true;
    if (taken) wait(LOOKING);
    else if (event.type === 'keydown' || event.type === 'pointerdown') wait(PAUSE);
    if (calm) hint();
  };
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const)
    addEventListener(type, mine, { signal, passive: true });
  // A finger steers with where it goes, since it has to be put down somewhere first.
  let finger = 0;
  addEventListener('touchstart', ({ touches }) => (finger = touches[0].clientX), {
    signal,
    passive: true,
  });
  addEventListener(
    'touchmove',
    ({ touches }) => {
      if (calm || level < TOP) return;
      handX = Math.max(-1, Math.min(1, (touches[0].clientX - finger) / (innerWidth * 0.3)));
    },
    { signal, passive: true }
  );
  for (const type of ['touchend', 'touchcancel'] as const)
    addEventListener(type, () => (handX = 0), { signal });

  // What hangs in the canyon is still a page: its links work.
  const under = (event: MouseEvent) => {
    if (mode !== 'fly' || !canyon) return;
    const { left, top } = canvas.getBoundingClientRect();
    const f = canyon.pick(flight.list, event.clientX - left, event.clientY - top);
    return f && (f as Flyer).p.el.querySelector('a');
  };
  canvas.addEventListener('click', event => under(event)?.click(), { signal });
  canvas.addEventListener(
    'pointermove',
    event => canvas.toggleAttribute('data-link', !!under(event)),
    { signal }
  );
  // The words that opened this do what they say, again.
  button.addEventListener('click', more, { signal });
  page.addEventListener(
    'focusin',
    ({ target }) => {
      const p = pieces.find(p => !p.prop && p.kind !== 'part' && p.el.contains(target as Node));
      if (p && (target as Element).matches(':focus-visible')) {
        const top = level === TOP ? ((placeOf(p) - 700) / WAY) * LONG : whereIs(p, level, room);
        scrollTo(0, top);
      }
    },
    { signal }
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      cancelAnimationFrame(handle);
      last = 0;
      if (!document.hidden) handle = requestAnimationFrame(frame);
    },
    { signal }
  );
  let resizing = 0;
  let wide = innerWidth;
  addEventListener(
    'resize',
    () => {
      // Phones resize when their address bar hides. Only a new width moves things.
      if (innerWidth === wide) return;
      wide = innerWidth;
      clearTimeout(resizing);
      resizing = window.setTimeout(leaveAndReturn, 200);
    },
    { signal }
  );
  function leaveAndReturn() {
    unbuild();
    build();
    if (mode === 'fly') {
      flight.prepare(true);
      flight.leaveFrom(p => pose(p, level, room, text));
    } else if (mode !== 'page') {
      // Whatever was on its way down has landed.
      if (level === TOP) {
        level = 0;
        root.dataset.level = '0';
        body.style.height = `${tall}px`;
        dial.show(0);
      }
      delete root.dataset.falling;
      wanted = undefined;
      go('page');
    }
    arrange(0, 'linear', 0);
  }

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(handle);
    clearTimeout(resizing);
    forget(true);
    unbuild();
    canvas.remove();
    // It may still be on its way.
    if (canyon) canyon.close();
    else site?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    for (const name of ['level', 'falling', 'flying']) delete root.dataset[name];
    for (const el of [page, strip]) el.getAnimations().forEach(animation => animation.cancel());
    const back = () => scrollTo(0, startedAt);
    back();
    // Stepping back in history brings along a scroll position of its own.
    const settled = new AbortController();
    addEventListener('popstate', () => requestAnimationFrame(back), {
      once: true,
      signal: settled.signal,
    });
    setTimeout(() => settled.abort(), 300);
  });

  // ── And go ───────────────────────────────────────────────────────────────

  let hinted = false;
  const hint = () => {
    if (hinted) return;
    hinted = true;
    if (level < TOP) later(6000, () => dial.show(level, 'It goes to 11.'));
  };
  root.dataset.level = '0';
  arrange(0, 'linear', 0);
  look(view, 0, room, at, 0, 0, 0);
  handle = requestAnimationFrame(frame);
  scrollTo(0, 0);
  void main.offsetWidth;
  turnTo(1);
  // Built a bit at a time while the first steps are being tasteful.
  let site: ReturnType<typeof survey>;
  const dig = () => {
    if (!site?.ready()) return site && later(80, dig, true);
    canyon = digCanyon(
      canvas,
      site,
      Array.from({ length: WALLS }, (_, i) => FLAT[Math.min(7, Math.floor((i + 1.5) / 5.4))])
    );
    canyon.cut(Math.max(0.55, room.u));
    fit();
    if (eager) turnTo(TOP);
  };
  later(
    100,
    () => {
      site = survey(canvas);
      later(700, dig, true);
    },
    true
  );
  // It gets carried away, faster and faster.
  wait(CLIMB[1]);
}
