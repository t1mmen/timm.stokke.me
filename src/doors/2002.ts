/**
 * "do not shake". So you shake it, and every letter on the page falls off,
 * except the two on my face. Whatever you spell with the rest ends in "me",
 * and some of it is an order. Keep shaking and nothing is stuck after all.
 */
import type { Room } from '.';
import {
  findLogo,
  placeLogo,
  readButtons,
  readLetters,
  readMarks,
  readMe,
  readPhotos,
  readTiles,
  readYears,
  type Piece,
} from './2002/page';
import { createMe } from './2002/me';
import { ANSWERS, createOrders, orders as every, understand, type Order } from './2002/orders';
import { createPainter } from './2002/painter';
import { createRack } from './2002/rack';
import { createSheet } from './2002/sheet';
import { createSound } from './2002/sound';
import { confess, lack } from './2002/spelling';
import { BOUNCE, createWorld, Mode } from './2002/world';

const root = document.documentElement;
const STEP = 1 / 60;
/** How long a year is in the air, and then once more, a little. */
const HOP = { high: 0.95, low: 0.16 };
/** The letters rattle for this long before the first one lets go. */
const RATTLE = 0.55;
/** How fast the letting go spreads from the thing you touched, in pixels a second. */
const SPREAD = 2300;
/** How fast the rest of the page comes down after it. */
const POUR = 1150;
/** Set like a page of type: line by line, then the logo, a breath, and the tile that said so. */
const TIDY = { lines: 1.35, across: 0.16, logo: 1.25, tile: 0.042, each: 0.55, breath: 0.45 };
/** It slides in crooked, waits until somebody has seen it, and straightens up. */
const LAST = { slide: 0.4, wait: 0.34, straighten: 0.16, tilt: -0.17 };
/** How many hard shakes it takes before each of these gives. */
const GIVES = { rattle: 2, years: 3, sag: 5, fall: 7 };
/** Spelled out in front of me, this is where the page came from. */
const ADDRESS = 'timm.stokke.';
const HINT = 'type a word. some of them work. ';
const TOUCH_HINT = 'throw a letter, or tap abc and type a word. some of them work. ';

/** Resolves once the screen has shown what was asked for so far. */
const painted = () => new Promise<void>(done => requestAnimationFrame(() => setTimeout(done)));

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export async function enter({ stage, signal, from, calm, leave }: Room) {
  const page = document.querySelector<HTMLElement>('.page')!;
  const brand = page.querySelector<HTMLElement>('.brand')!;
  const strip = document.querySelector<HTMLElement>('.strip')!;
  const cursor = document.querySelector<HTMLElement>('.cursor')!;
  const touch = matchMedia('(pointer: coarse)').matches;

  // Opening the speakers takes longer than everything else together. The tile trembles meanwhile.
  await painted();
  if (signal.aborted) return;
  const sound = createSound(signal);
  await painted();

  const wasAt = scrollY;
  scrollTo(0, 0);
  const dpr = Math.min(3, devicePixelRatio);
  const logo = await findLogo(brand);
  if (signal.aborted) return;

  // ── What there is ──────────────────────────────────────────────────────────

  // On a tablet the photos alone would nearly fill the usual sheet.
  let photos = 0;
  for (const { width, height } of page.querySelectorAll<HTMLImageElement>('.photos img'))
    photos += width * height * dpr * dpr;
  const sheet = createSheet(dpr, photos > 1.8e6 ? 4096 : 2048);
  const cast: Piece[] = [
    readMe(logo, sheet),
    ...readPhotos(page, sheet, signal),
    ...readTiles(logo, sheet),
    ...readButtons(page, sheet),
    ...readMarks(page, sheet),
    ...readLetters(page, sheet, dpr),
    ...readYears(strip, sheet),
  ];
  const everHad = new Set(cast.map(({ char }) => char.toLowerCase()));
  const pieces = [undefined, ...cast];
  const world = createWorld(pieces.length + 40);
  const { x, y, vx, vy, spin, angle, scale, mode, wasX, wasY, wasAngle, state } = world;
  const homeX = new Float32Array(pieces.length);
  const homeY = new Float32Array(pieces.length);
  /** When it lets go, and later when it sets off for home. */
  const due = new Float32Array(pieces.length);
  cast.forEach((piece, n) => {
    world.add(piece.w, piece.h, piece.x, piece.y);
    homeX[n + 1] = piece.x;
    homeY[n + 1] = piece.y;
    // Where photos are half the page wide, they would bury the letters. Those shrink as they fall.
    if (piece.kind === 'photo')
      world.goal[n + 1] = Math.min(1, Math.max(107, innerWidth * 0.2) / (piece.w * 2));
  });

  const { k } = logo;
  const me = createMe({ world, logo, id: 1 });

  // ── The ground is the line ─────────────────────────────────────────────────

  let width = innerWidth;
  let height = innerHeight;
  let top = 0;
  /** Letters come to rest on the hills of the graph at the bottom of the page. */
  function survey() {
    width = root.clientWidth;
    height = innerHeight;
    top = strip.getBoundingClientRect().top;
    const trace = document.querySelector<SVGPathElement>('.plot .trace')!;
    const onScreen = trace.getScreenCTM()!;
    const box = trace.ownerSVGElement!.getBoundingClientRect();
    const points = [...trace.getAttribute('d')!.matchAll(/([\d.]+)[ ,]([\d.]+)/g)].map(
      ([, px, py]) => new DOMPoint(+px, +py).matrixTransform(onScreen)
    );
    const line = new Float32Array(Math.ceil(width) + 1);
    const base = box.height ? box.bottom : strip.getBoundingClientRect().top;
    let n = 0;
    for (let at = 0; at < line.length; at++) {
      while (n < points.length - 1 && points[n + 1].x < at) n++;
      const [a, b] = [points[n], points[Math.min(n + 1, points.length - 1)]];
      const inside = a && at >= points[0].x && at <= points.at(-1)!.x;
      const t = inside && b.x > a.x ? (at - a.x) / (b.x - a.x) : 0;
      line[at] = inside && box.height ? mix(a.y, b.y, t) : base;
    }
    world.shape(width, line);
  }
  survey();

  // ── Drawing ────────────────────────────────────────────────────────────────

  const canvas = document.createElement('canvas');
  canvas.className = 'letters-loose';
  canvas.tabIndex = -1;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'Every letter on this page, in a pile. Type to spell with them.'
  );
  const toys = document.createElement('div');
  toys.className = 'toys';
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.setAttribute('role', 'status');
  stage.append(canvas, toys, hint);

  const painter = createPainter(canvas, sheet, pieces.length + 160);
  painter.fit(width, height, dpr);
  const rack = createRack({
    ...{ world, pieces, sheet, sound, logo, calm },
    onFull: () => say("that's all the room there is. the first word had to go."),
  });
  const quietly = addToys();
  const exit = document.querySelector<HTMLElement>('.leave')!;
  exit.textContent = 'tidy up';
  const buttons = [exit, quietly].map(el => el.getBoundingClientRect());
  // There is always room for a word to try.
  hint.append(document.createElement('b'));
  const sign = {
    left: buttons[0].left,
    top: buttons[0].top,
    right: buttons[1].right,
    bottom: hint.getBoundingClientRect().bottom + 4,
  };
  hint.replaceChildren();
  /** The buttons are tiles too: what comes up to the ceiling has to go around them. */
  const dock = world.add(1, 1, 0, 0);
  function fitDock() {
    const spare = 8;
    world.fullW[dock] = (sign.right - sign.left) / 2 + spare;
    world.fullH[dock] = (sign.bottom - sign.top) / 2 + spare;
    world.size(dock, 1);
    world.place(dock, (sign.left + sign.right) / 2, (sign.top + sign.bottom) / 2);
  }
  fitDock();
  const orders = createOrders({
    ...{ world, pieces, rack, sound, logo, me, sign, say },
    room: {
      get width() {
        return width;
      },
      get height() {
        return height;
      },
    },
  });

  signal.addEventListener('abort', () => {
    for (const mark of ['loose', 'tidying', 'rattle', 'yearless', 'turning'])
      root.removeAttribute(`data-${mark}`);
    page.inert = false;
    for (const { from: link } of cast) link?.removeAttribute('data-out');
    for (const el of [strip, cursor]) {
      el.style.transform = el.style.transformOrigin = '';
      if (!el.getAttribute('style')) el.removeAttribute('style');
    }
    painter.release();
    scrollTo(0, wasAt);
  });

  let clock = 0;
  let phase: 'falling' | 'tidying' = 'falling';
  let between = 0;
  const hands: Hand[] = [];

  function put(i: number, lift = 0) {
    const turn = mix(wasAngle[i], angle[i], between);
    const px = mix(wasX[i], x[i], between);
    const py = mix(wasY[i], y[i], between);
    const large = rack.picture(i);
    const size = large ? scale[i] / rack.ratio[i] : scale[i];
    const sprite = large ?? pieces[i]!.sprite;
    if (lift)
      painter.put(
        sprite,
        px + lift * 0.3,
        py + lift,
        Math.cos(turn),
        Math.sin(turn),
        size,
        0.4,
        lift * 0.8
      );
    else painter.put(sprite, px, py, Math.cos(turn), Math.sin(turn), size, 1);
  }

  /** While something is said on the ceiling, the pile makes room for all of it. */
  function makeRoom() {
    if (!isDocked) return;
    const { right, bottom } = hint.getBoundingClientRect();
    if (right <= sign.right && bottom <= sign.bottom) return;
    sign.right = Math.max(sign.right, right);
    sign.bottom = Math.max(sign.bottom, bottom);
    fitDock();
    world.wakeAll();
  }

  function draw() {
    const shiver = phase === 'falling' ? Math.min(1, clock / RATTLE) ** 2 * 1.7 : 0;
    for (let i = 1; i < pieces.length; i++) {
      if (mode[i] === Mode.Away || rack.taken[i]) continue;
      if (rack.carrier[i] || lastly[i] || i === orders.front) continue;
      // Until they come loose, the page itself still has these.
      if (mode[i] === Mode.Home && pieces[i]!.kind === 'year') continue;
      if (mode[i] === Mode.Home && shiver && i !== me.id) {
        // Any two numbers that don't divide into each other look like trembling.
        const a = Math.sin(clock * 91 + i * 2.1) * shiver;
        const b = Math.sin(clock * 77 + i * 5.3) * shiver;
        const { sprite } = pieces[i]!;
        painter.put(sprite, x[i] + a, y[i] + b, Math.cos(a * 0.06), Math.sin(a * 0.06), 1, 1);
        continue;
      }
      put(i);
      if (rack.rider[i]) put(rack.rider[i]);
    }
    for (const slot of rack.slots)
      if (slot.ghost) painter.put(rack.slotSprite, slot.x, slot.y, 1, 0, 1, 0.8);
    const lift = 5 * Math.max(0.6, k);
    for (const { tile, letter } of rack.slots) {
      if (tile) put(tile, lift);
      else if (letter) put(letter, lift);
    }
    for (const { tile } of rack.slots) if (tile) put(tile);
    for (const { tile, letter } of rack.slots) {
      const on = letter || rack.rider[tile];
      if (on) put(on);
    }
    if (orders.front) (put(orders.front, 9), put(orders.front));
    for (const { id } of hands) {
      if (!id) continue;
      put(id, 9);
      put(id);
      if (rack.rider[id]) put(rack.rider[id]);
    }
    for (let i = 1; i < pieces.length; i++) if (lastly[i]) put(i);
    painter.flush();
  }

  // ── Letting go ─────────────────────────────────────────────────────────────

  const middle = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  /** On a phone the whole page would fill the screen, so the end of it stays where it is. */
  function schedule() {
    let room = width * (top - homeY[me.id]) * 0.62;
    const below: number[] = [];
    for (let i = 1; i < pieces.length; i++) {
      const { w, h, kind } = pieces[i]!;
      if (kind === 'year' || kind === 'me') {
        world.set(i, Mode.Home);
        due[i] = Infinity;
      } else if (homeY[i] - h < top) {
        world.set(i, Mode.Home);
        due[i] = RATTLE + Math.hypot(homeX[i] - middle.x, homeY[i] - middle.y) / SPREAD;
        if (kind !== 'photo') due[i] += Math.random() * 0.05;
        room -= w * h * 6 * world.goal[i] ** 2;
      } else {
        due[i] = Infinity;
        below.push(i);
      }
    }
    below.sort((a, b) => homeY[a] - homeY[b]);
    let end = 0;
    while (end < below.length && room > 0) {
      const { w, h } = pieces[below[end++]]!;
      room -= w * h * 6 * world.goal[below[end - 1]] ** 2;
    }
    // It falls as it was set: the last line first, in one piece.
    const last = below[end - 1];
    for (const i of below.slice(0, end)) due[i] = RATTLE + 0.75 + (homeY[last] - homeY[i]) / POUR;
  }

  function release(i: number) {
    if (mode[i] === Mode.Away) {
      world.place(i, homeX[i], -world.reach[i] - 4, 0);
      vy[i] = POUR;
    } else {
      const far = Math.hypot(homeX[i] - middle.x, homeY[i] - middle.y) + 40;
      const much = pieces[i]!.kind === 'letter' ? 1 : 0.4;
      vx[i] = (((homeX[i] - middle.x) / far) * 130 + Math.random() * 160 - 80) * much;
      vy[i] = -Math.random() * 230 * much;
    }
    spin[i] = (Math.random() * 6 - 3) * (pieces[i]!.kind === 'letter' ? 1 : 0.25);
    world.set(i, Mode.Loose);
  }

  // ── Hands ──────────────────────────────────────────────────────────────────

  /** A pointer: holding a box, or holding the page itself. */
  interface Hand {
    pointer: number;
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    wasX: number;
    wasY: number;
    vx: number;
    vy: number;
    /** Where on the box it is held, seen from the box. */
    gripX: number;
    gripY: number;
    over: boolean;
  }
  let shiftX = 0;
  let shiftY = 0;
  let shiftVX = 0;
  let shiftVY = 0;

  const isMovable = (i: number) => !!pieces[i] && mode[i] !== Mode.Home;

  function steer(hand: Hand) {
    const { id } = hand;
    if (!id) return;
    const c = Math.cos(angle[id]);
    const s = Math.sin(angle[id]);
    const armX = hand.gripX * c - hand.gripY * s;
    const armY = hand.gripX * s + hand.gripY * c;
    world.wake(id);
    if (mode[id] !== Mode.Loose) return;
    vx[id] = (hand.x - armX - x[id]) * 24;
    vy[id] = (hand.y - armY - y[id]) * 24 - 38;
    // Hangs from the finger, and swings with it.
    const weight = Math.max(40, armX * armX + armY * armY);
    spin[id] = (spin[id] + ((armX * 38 - armY * vx[id] * 0.02) / weight) * -1) * 0.9;
    world.lightness[id] = 0.02;
  }

  /** Anything more than this brings the tower down. */
  const NUDGE = 250;
  function jolt(byX: number, byY: number) {
    if (Math.hypot(byX, byY) > NUDGE) orders.topple();
    world.jolt(byX, byY);
  }

  /** Holding the page and shaking it: the letters stay behind, then come along. */
  function drag(hand: Hand) {
    const nowX = (hand.x - hand.wasX) / STEP;
    const nowY = (hand.y - hand.wasY) / STEP;
    const byX = nowX - hand.vx;
    const byY = nowY - hand.vy;
    hand.wasX = hand.x;
    hand.wasY = hand.y;
    hand.vx = nowX;
    hand.vy = nowY;
    const hard = Math.hypot(byX, byY);
    if (hard < 90) return;
    jolt(-byX * 0.4, -byY * 0.4);
    if (hard < 1500) return;
    rack.drop();
    strained();
  }

  canvas.addEventListener(
    'pointerdown',
    event => {
      if (event.button || phase === 'tidying' || root.hasAttribute('data-turning')) return;
      event.preventDefault();
      if (frozen) return thaw();
      canvas.setPointerCapture(event.pointerId);
      const { clientX, clientY } = event;
      const slack = event.pointerType === 'touch' ? 16 : 5;
      let id = world.at(clientX, clientY, slack, isMovable);
      id = rack.carrier[id] || id;
      if (id) {
        rack.lift(id);
        world.wakeNear(x[id], y[id], 14);
        world.set(id, Mode.Loose);
        rack.taken[id] = 1;
        sound.tick(0.25);
      } else if (
        me.state !== 'gone' &&
        Math.abs(clientX - x[me.id]) < world.w[me.id] &&
        Math.abs(clientY - y[me.id]) < world.h[me.id]
      )
        poke();
      const c = Math.cos(angle[id]);
      const s = Math.sin(angle[id]);
      const dx = clientX - x[id];
      const dy = clientY - y[id];
      hands.push({
        ...{
          pointer: event.pointerId,
          id,
          x: clientX,
          y: clientY,
          startX: clientX,
          startY: clientY,
        },
        ...{ wasX: clientX, wasY: clientY, vx: 0, vy: 0, over: false },
        gripX: Math.max(-world.w[id], Math.min(world.w[id], dx * c + dy * s)),
        gripY: Math.max(-world.h[id], Math.min(world.h[id], dy * c - dx * s)),
      });
      canvas.dataset.grip = id ? 'letter' : 'page';
    },
    { signal }
  );
  canvas.addEventListener(
    'pointermove',
    event => {
      const hand = hands.find(hand => hand.pointer === event.pointerId);
      if (!hand) {
        if (event.pointerType !== 'mouse' || phase === 'tidying') return;
        const over = world.at(event.clientX, event.clientY, 5, isMovable);
        canvas.dataset.over = over ? 'letter' : 'page';
        orders.stir(event.clientX, event.clientY, event.movementX, event.movementY);
        return;
      }
      hand.x = event.clientX;
      hand.y = event.clientY;
      if (hand.id && rack.says(hand.id)) hand.over = rack.hover(hand.x, hand.y);
    },
    { signal }
  );
  const letGo = (event: PointerEvent) => {
    const at = hands.findIndex(hand => hand.pointer === event.pointerId);
    if (at < 0) return;
    const [{ id, over, startX, startY }] = hands.splice(at, 1);
    delete canvas.dataset.grip;
    if (!id) return;
    rack.taken[id] = 0;
    world.size(id, scale[id]);
    if (over && rack.settle(id)) return checkWord();
    // A year still leads where it says, even lying on its back.
    const { kind, from: link } = pieces[id]!;
    if (kind === 'year' && Math.hypot(event.clientX - startX, event.clientY - startY) < 5)
      return link!.click();
    const speed = Math.hypot(vx[id], vy[id]);
    if (speed > 700) sound.tick(0.2);
  };
  canvas.addEventListener('pointerup', letGo, { signal });
  canvas.addEventListener('pointercancel', letGo, { signal });
  let swept = 0;
  let sweptAt = -Infinity;
  /** One sweep of the wheel comes in many small steps, and it is the sweep that counts. */
  function sweep({ deltaX, deltaY, timeStamp }: WheelEvent) {
    if (Math.abs(deltaY) <= 4) return;
    const isNew = timeStamp - sweptAt > 250;
    sweptAt = timeStamp;
    if (calm) {
      if (isNew && !settling && !hands.length && phase === 'falling')
        settle(() => (orders.rest(), world.jolt(0, -Math.sign(deltaY) * 900)));
      return;
    }
    swept = (isNew ? 0 : swept) + Math.hypot(deltaX, deltaY) * 1.5;
    if (swept > NUDGE) orders.topple();
    jolt(-deltaX * 1.5, -deltaY * 1.5);
  }
  for (const type of ['wheel', 'touchmove'] as const)
    canvas.addEventListener(
      type,
      event => {
        event.preventDefault();
        if (event instanceof WheelEvent) sweep(event);
      },
      { signal, passive: false }
    );

  let jerks = 0;
  let jerkAt = 0;
  /** Up and to one side, then back the other way. The lid sends it all round the window. */
  function kick(times = 2) {
    if (calm) {
      strained();
      return void settle(() => (orders.rest(), world.jolt(Math.random() * 500 - 250, -900)));
    }
    jerks = times;
    jerkAt = clock;
    strained();
  }
  function jerk() {
    if (!jerks || clock < jerkAt) return;
    const side = jerks % 2 ? 1 : -1;
    jolt(side * 620, jerks % 2 ? -650 : -1350);
    state.bounce = 0.75;
    shiftVX -= side * 640;
    shiftVY += 420;
    sound.thud();
    jerkAt = clock + 0.13;
    jerks--;
  }

  // ── What was stuck ─────────────────────────────────────────────────────────

  let strain = 0;
  let strainAt = 0;
  let pokes = 0;
  /** Every hard shake counts, however it was done. */
  function strained() {
    if (clock - strainAt < 0.35 || clock < 4) return;
    strainAt = clock;
    strain++;
    me.nudge(strain < GIVES.years ? 0.25 : 0.9);
    root.toggleAttribute('data-rattle', strain === GIVES.rattle);
    if (strain === GIVES.years) loosenYears();
    else if (strain === GIVES.sag) me.sag();
    else if (strain === GIVES.fall) letMeFall();
  }
  function loosenYears() {
    root.toggleAttribute('data-yearless', true);
    for (let i = 1; i < pieces.length; i++) {
      if (pieces[i]!.kind !== 'year') continue;
      world.set(i, Mode.Loose);
      vx[i] = Math.random() * 300 - 150;
      vy[i] = -900 - Math.random() * 500;
      spin[i] = Math.random() * 12 - 6;
    }
  }
  function letMeFall() {
    if (me.state === 'gone' || me.state === 'coming') return;
    me.fall();
    sound.clack(0.8);
    tellAt = clock + 1.6;
  }
  let tellAt = Infinity;
  function poke() {
    me.nudge(0.35);
    if (me.state === 'hanging') return say('less stuck.');
    say(pokes++ ? 'still stuck. you would have to shake a lot harder.' : 'that part is stuck.');
  }

  // ── Words ──────────────────────────────────────────────────────────────────

  /** The room spells one word itself, to show what a word can do. */
  let mine = false;
  let script = [...'shake'];
  let scriptAt = 3.3;
  /** When the word last changed, and whether it has had its say. */
  let wordAt = 0;
  let spent = false;
  let mineAt = Infinity;

  let quiet = 0;
  /** What to try next, for whoever is out of ideas. It stays until something else is said. */
  let offer: Order | undefined;
  const tried = new Set<Order>();
  function say(text: string, ms = 5000) {
    clearTimeout(quiet);
    hint.textContent = text;
    hint.toggleAttribute('data-on', true);
    makeRoom();
    quiet = window.setTimeout(() => (offer ? suggest() : hint.removeAttribute('data-on')), ms);
  }
  signal.addEventListener('abort', () => clearTimeout(quiet));

  /** One word at a time. Pressing it spells it, so nobody needs a keyboard. */
  function suggest(before = '') {
    const next = every.find(order => !tried.has(order));
    if (!next) return;
    const isLast = next === 'shake' || next === 'tidy';
    offer = isLast ? undefined : next;
    if (isLast) return say("that's all the words that work. now shake harder.", 12000);
    clearTimeout(quiet);
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', next);
    for (const letter of next) {
      const tile = document.createElement('b');
      tile.textContent = letter;
      button.append(tile);
    }
    button.addEventListener('click', () => spell(next), { signal });
    hint.replaceChildren(before, 'try ', button);
    hint.toggleAttribute('data-on', true);
    makeRoom();
  }
  function spell(word: string) {
    if (phase === 'tidying') return;
    clear();
    spent = isHeard = isAnswered = false;
    script = [...word];
    scriptAt = clock;
  }

  function clear() {
    rack.drop();
    if (frozen) thaw();
  }

  /** A word that is an order gets a moment to turn out longer. */
  function listen() {
    if (
      spent ||
      isHeard ||
      script.length ||
      rack.busy ||
      clock - wordAt < 0.7 ||
      phase === 'tidying'
    )
      return;
    const order = understand(rack.text);
    if (!order) return answer();
    spent = true;
    if (order === 'nothing') return say('ok.');
    obey(order);
  }
  /** Answering leaves the word open: "timm" can still turn into the whole address. */
  let isHeard = false;
  let isAnswered = false;
  function answer() {
    isHeard = true;
    const { text } = rack;
    const word = text.slice(text.lastIndexOf(' ') + 1);
    if (Object.hasOwn(ANSWERS, word)) {
      isAnswered = true;
      me.nudge(0.3);
      return say(ANSWERS[word]);
    }
    const year = pieces.findIndex(piece => piece?.kind === 'year' && piece.says === word);
    if (year < 0) return;
    isAnswered = true;
    hop(year);
    say(
      pieces[year]!.from!.hasAttribute('aria-current')
        ? 'you are here.'
        : 'that one is down there. press it.'
    );
  }

  let hopper = 0;
  let hopAt = 0;
  /** A year that is called out jumps up from its place on the line, and lands in it again. */
  function hop(i: number) {
    if (calm || hopper) return;
    if (mode[i] === Mode.Loose) {
      world.wake(i);
      world.wakeNear(x[i], y[i], 20);
      [vx[i], vy[i], spin[i]] = [0, -1300, 9];
      return;
    }
    hopper = i;
    hopAt = clock;
    world.set(i, Mode.Flying);
    pieces[i]!.from!.toggleAttribute('data-out', true);
    sound.tick(0.5);
  }
  function hopping() {
    if (!hopper) return;
    const i = hopper;
    const t = clock - hopAt;
    const isOver = t >= HOP.high + HOP.low;
    if (mode[i] === Mode.Flying && !isOver) {
      const isHigh = t < HOP.high;
      const u = isHigh ? t / HOP.high : (t - HOP.high) / HOP.low;
      if (!isHigh && t - STEP < HOP.high) sound.clack(0.8);
      [wasX[i], wasY[i], wasAngle[i]] = [x[i], y[i], angle[i]];
      y[i] = homeY[i] - 4 * u * (1 - u) * (isHigh ? height * 0.36 : 14);
      angle[i] = isHigh ? -2 * Math.PI * u * u * (3 - 2 * u) : 0;
      if (!isHigh) wasAngle[i] = 0;
      return;
    }
    if (isOver) {
      sound.clack(0.4);
      world.place(i, homeX[i], homeY[i], 0);
      world.set(i, Mode.Home);
    }
    pieces[i]!.from!.removeAttribute('data-out');
    hopper = 0;
  }

  function obey(order: Order) {
    const isMine = order === 'shake' && !mine;
    tried.add(order);
    offer = undefined;
    hint.removeAttribute('data-on');
    clearTimeout(quiet);
    rack.pop();
    sound.clack(0.6);
    if (order === 'tidy') {
      const isSorry = rack.text.endsWith('sorry') && !calm;
      if (isSorry) {
        say('hm.');
        setTimeout(() => signal.aborted || phase === 'tidying' || say('fine.'), 1500);
      }
      return void setTimeout(() => signal.aborted || tidy(isSorry), isSorry ? 2600 : 350);
    }
    // With nothing in the air left to drop, there is still me.
    const isDown = order === 'drop' && !orders.isUp;
    orders.begin(order);
    if (isDown) letMeFall();
    mineAt = clock + (isMine ? 1.6 : 0.6);
    if (order !== 'shake') {
      if (calm) settle().then(() => order === 'stack' && frozen && say('do not shake.'));
      return;
    }
    if (isMine) strainAt = clock;
    kick(isMine ? 4 : 5);
  }
  /** Once whatever they asked for is over, there is another one. */
  function carryOn() {
    if (clock > tellAt) {
      tellAt = Infinity;
      say(understand(rack.text) === 'drop' ? 'you did ask.' : 'it did say do not shake.', 7000);
    }
    if (clock < mineAt || (orders.doing && orders.doing !== 'lift' && !frozen) || jerks) return;
    mineAt = Infinity;
    if (hint.hasAttribute('data-on')) return void (offer = every[0]);
    suggest(tried.size > 1 ? '' : touch ? TOUCH_HINT : HINT);
  }

  /** After a while, or an answer, the next letter begins a new word. A space or a full stop doesn't. */
  function isOver(char: string) {
    if (!/[a-z\d]/i.test(char) || rack.slots.at(-1)?.char === ' ') return false;
    if (ADDRESS.startsWith(rack.text + char)) return false;
    return clock - wordAt > (isAnswered ? 1.5 : 4);
  }

  const confessed = new Set<string>();
  function type(char: string) {
    if (phase === 'tidying') return;
    if (!mine || spent || isOver(char)) clear();
    mine = true;
    if (me.state === 'gone') {
      me.fetch();
      strain = GIVES.years;
      say("you can't spell it without me.");
    }
    script.length = 0;
    const found = rack.type(char);
    if (!found) return say(lack(char, everHad.has(char.toLowerCase())));
    const excuse = confess(char, found);
    if (excuse && !confessed.has(excuse)) {
      confessed.add(excuse);
      say(excuse);
    }
    checkWord();
  }
  function rub() {
    rack.rub();
    checkWord();
  }
  /** Spelled the way it was, there is nothing left to do but put the rest back. */
  function checkWord() {
    mine = true;
    spent = isHeard = isAnswered = false;
    wordAt = clock;
    if (rack.text === ADDRESS) setTimeout(() => signal.aborted || tidy(), 700);
  }

  addEventListener(
    'keydown',
    event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.target === field) return;
      const control = (event.target as Element).closest?.('button, a, [role=slider]');
      if (control && (event.key.length > 1 || event.key === ' ')) return;
      if (event.key === 'Backspace') rub();
      else if (event.key === 'Enter') clear();
      else if (event.key.length === 1) type(event.key);
      else if (!/^(Arrow|Page|Home|End)/.test(event.key)) return;
      event.preventDefault();
    },
    { signal }
  );

  // Phones only bring up their keyboard for a field, and only tell the field what was typed.
  const field = document.createElement('input');
  field.className = 'field';
  field.setAttribute('aria-label', 'Spell something');
  Object.assign(field, { autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  field.setAttribute('autocorrect', 'off');
  field.addEventListener(
    'beforeinput',
    event => {
      if (event.inputType.startsWith('delete')) rub();
      else if (event.inputType === 'insertLineBreak') clear();
    },
    { signal }
  );
  field.addEventListener(
    'input',
    event => {
      const { data, inputType } = event as InputEvent;
      if (data && inputType.startsWith('insert')) {
        // While composing, the phone sends the whole word again with every letter.
        const text = inputType === 'insertCompositionText' ? data.slice(composed) : data;
        composed = inputType === 'insertCompositionText' ? data.length : 0;
        for (const char of text) type(char);
      }
      // Never empty, or there would be nothing for backspace to delete.
      if (inputType !== 'insertCompositionText') field.value = '  ';
    },
    { signal }
  );
  field.addEventListener('compositionend', () => (composed = 0), { signal });
  let composed = 0;
  field.value = '  ';

  // ── Buttons ────────────────────────────────────────────────────────────────

  function toy(text: string, use: (button: HTMLButtonElement) => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener(
      'click',
      event => {
        use(button);
        // Space and Enter belong to the word again, unless the keyboard brought them here.
        if (event.detail && document.activeElement === button)
          canvas.focus({ preventScroll: true });
      },
      { signal }
    );
    toys.append(button);
    return button;
  }
  function addToys() {
    toy('shake', () => {
      feelPhone();
      kick();
    });
    if (touch) toy('abc', () => field.focus({ preventScroll: true }));
    const last = toy('sound', button => {
      sound.muted = !sound.muted;
      button.setAttribute('aria-pressed', String(!sound.muted));
    });
    last.setAttribute('aria-pressed', 'true');
    return last;
  }
  stage.append(field);

  addEventListener(
    'click',
    event => {
      // Asking twice is asking to skip the show.
      if (event.target !== exit || phase === 'tidying' || !root.hasAttribute('data-loose')) return;
      event.stopImmediatePropagation();
      tidy();
    },
    { signal, capture: true }
  );

  // ── Shaking for real ───────────────────────────────────────────────────────

  let screenAt = [screenX, screenY];
  let screenV = [0, 0];
  /** Taking hold of the whole browser window and shaking that works too. */
  function feelWindow() {
    const [dx, dy] = [screenX - screenAt[0], screenY - screenAt[1]];
    screenAt = [screenX, screenY];
    const now = [dx / STEP, dy / STEP];
    const [byX, byY] = [now[0] - screenV[0], now[1] - screenV[1]];
    screenV = now;
    // Going full screen moves the window too, in one leap.
    if (Math.hypot(byX, byY) < 60 || Math.hypot(dx, dy) > 400) return;
    if (Math.hypot(byX, byY) > 900) strained();
    state.bounce = 0.6;
    jolt(Math.max(-900, Math.min(900, -byX * 0.45)), Math.max(-900, Math.min(900, -byY * 0.45)));
  }

  let feeling = false;
  /** These ask before they tell a page how they are held, so that waits for the shake button. */
  const isApple = navigator.vendor.startsWith('Apple');
  type Asking = { requestPermission?: () => Promise<string> };
  async function feelPhone() {
    if (feeling || calm || !touch || !('DeviceMotionEvent' in window)) return;
    const ask = (DeviceMotionEvent as unknown as Asking).requestPermission;
    if (ask && (await ask().catch(() => '')) !== 'granted') return;
    if (feeling || signal.aborted) return;
    feeling = true;
    // iPhones measure the pull, everything else measures the push back.
    const sign = isApple ? 1 : -1;
    let [lastX, lastY] = [0, 1];
    addEventListener(
      'devicemotion',
      ({ accelerationIncludingGravity: g }) => {
        if (g?.x == null || g.y == null || phase === 'tidying') return;
        if (orders.isUp || orders.doing) return;
        const gx = (g.x * sign) / 9.8;
        const gy = (-g.y * sign) / 9.8;
        // Flat on a table there is no down, so the bottom of the page still pulls a little.
        const flat = Math.max(0, 1 - Math.hypot(gx, gy));
        state.gravityX = Math.max(-3, Math.min(3, gx));
        state.gravityY = Math.max(-3, Math.min(3, gy + flat * 0.6));
        if (Math.hypot(gx - lastX, gy - lastY) < 0.12) return;
        if (Math.hypot(gx - lastX, gy - lastY) > 1.6) {
          rack.drop();
          orders.topple();
          strained();
        }
        [lastX, lastY] = [gx, gy];
        world.wakeAll();
      },
      { signal }
    );
  }
  if (!isApple) feelPhone();

  // ── Tidying up ─────────────────────────────────────────────────────────────

  const awayX = new Float32Array(pieces.length);
  const awayY = new Float32Array(pieces.length);
  const awayTurn = new Float32Array(pieces.length);
  const awayScale = new Float32Array(pieces.length);
  /** The tile this began with, and the words on it. They come last. */
  const lastly = new Uint8Array(pieces.length);
  const slot = page.querySelector('.door')!.getBoundingClientRect();
  const slotX = slot.x + slot.width / 2;
  const slotY = slot.y + slot.height / 2;
  let slideAt = Infinity;
  let lines = 0;
  let linesSet = 0;
  let tilesSet = 0;
  let tidyAt = 0;
  /** After an apology everything comes back in its own time. */
  let isReluctant = false;
  /** Seconds in a step. Less of them while nobody is sure yet. */
  let beat = STEP;

  function tidy(reluctantly = false) {
    if (phase === 'tidying') return;
    phase = 'tidying';
    isReluctant = reluctantly;
    hands.length = 0;
    clearTimeout(quiet);
    hint.removeAttribute('data-on');
    toys.inert = true;
    if (calm) {
      if (old) reveal();
      canvas.style.opacity = '0';
      root.removeAttribute('data-loose');
      setTimeout(() => signal.aborted || leave(), 320);
      return;
    }
    orders.begin('tidy');
    rack.drop();
    rack.rider.fill(0);
    rack.carrier.fill(0);
    stage.toggleAttribute('data-tidy', true);
    tidyAt = clock;

    const isLogo = (i: number) => pieces[i]!.kind === 'tile';
    const isLine = (i: number) => !isLogo(i) && homeY[i] - pieces[i]!.h < height;
    const order = Array.from({ length: pieces.length - 1 }, (_, n) => n + 1)
      .filter(i => pieces[i]!.kind !== 'year')
      .sort((a, b) => homeY[a] - homeY[b] || homeX[a] - homeX[b]);
    let line = 0;
    let lineY = -Infinity;
    const lineOf = new Map<number, number>();
    for (const i of order) {
      if (!isLine(i)) continue;
      if (homeY[i] - lineY > 7) (line++, (lineY = homeY[i]));
      lineOf.set(i, line);
    }
    lines = line;
    const tiles = order
      .filter(isLogo)
      .sort((a, b) => Math.round((homeY[b] - homeY[a]) / 9) || homeX[a] - homeX[b]);
    slideAt = tidyAt + TIDY.logo + tiles.length * TIDY.tile + TIDY.each + TIDY.breath;

    for (let i = 1; i < pieces.length; i++) {
      const { kind } = pieces[i]!;
      const at = lineOf.get(i);
      // What nobody can see on the page goes first, and clears the pile.
      due[i] = tidyAt + Math.random() * 0.3;
      if (at) due[i] = tidyAt + (at / lines) * TIDY.lines + (homeX[i] / width) * TIDY.across;
      if (isLogo(i)) due[i] = tidyAt + TIDY.logo + tiles.indexOf(i) * TIDY.tile;
      if (
        Math.abs(homeX[i] - slotX) < slot.width / 2 &&
        Math.abs(homeY[i] - slotY) < slot.height / 2
      )
        if (kind === 'letter' || kind === 'tile') lastly[i] = 1;
      awayX[i] = x[i];
      awayY[i] = y[i];
      awayTurn[i] = angle[i] - 2 * Math.PI * Math.round(angle[i] / (2 * Math.PI));
      awayScale[i] = scale[i];
      if (mode[i] !== Mode.Away && !(kind === 'year' && mode[i] === Mode.Home))
        world.set(i, Mode.Flying);
    }
  }

  function flyHome() {
    let isClear = true;
    let landed = 0;
    for (let i = 1; i < pieces.length; i++) {
      wasX[i] = x[i];
      wasY[i] = y[i];
      wasAngle[i] = angle[i];
      const t = Math.min(1, Math.max(0, (clock - due[i]) / TIDY.each));
      if (t === 1 && pieces[i]!.kind === 'tile') landed++;
      if (t < 0.8 && mode[i] !== Mode.Away && awayY[i] + awayScale[i] * pieces[i]!.h > top)
        isClear = false;
      if (!t) continue;
      // Slow to leave the pile, quick across, and a touch too far before it sits.
      const back = t * t * (3 - 2 * t) - 1;
      const go = 1 + 2.1 * back ** 3 + 1.1 * back ** 2;
      const bend = Math.sin(Math.PI * t) * 46 * ((i % 5) - 2) * 0.5;
      // The last tile waits outside the window, put together already.
      const out = lastly[i] ? slotY + slot.height : 0;
      x[i] = mix(awayX[i], homeX[i], go) + bend;
      y[i] = mix(awayY[i], homeY[i] - out, go);
      angle[i] = awayTurn[i] * (1 - Math.min(1, go));
      world.size(i, mix(awayScale[i], 1, Math.min(1, go)));
    }
    // The strip gets its ground back once nothing is lying on it.
    if (isClear) root.toggleAttribute('data-tidying', true);
    const set = Math.floor(((clock - tidyAt - TIDY.each) / TIDY.lines) * lines);
    if (set >= linesSet + 3 && set <= lines) sound.note(Math.floor((linesSet = set) / 3), 0.22);
    if (landed > tilesSet) sound.note(5 + ((tilesSet = landed) % 6), 0.3);
    if (clock > slideAt) slideIn(clock - slideAt);
  }

  function slideIn(t: number) {
    const { slide, wait, straighten, tilt } = LAST;
    const left = (1 - Math.min(1, t / slide)) ** 3;
    const up = Math.min(1, Math.max(0, (t - slide - wait) / straighten));
    const turn = tilt * (1 + left) * (1 - up * up * (3 - 2 * up));
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    if (t >= slide && t - beat < slide) sound.clack(0.7);
    if (up === 1 && t - beat < slide + wait + straighten) sound.snap('e');
    for (let i = 1; i < pieces.length; i++) {
      if (!lastly[i]) continue;
      const dx = homeX[i] - slotX;
      const dy = homeY[i] - slotY;
      x[i] = slotX + dx * c - dy * s;
      y[i] = slotY + dx * s + dy * c - left * (slotY + slot.height);
      angle[i] = turn;
    }
    if (t > slide + wait + straighten + 0.12) leave();
  }

  // ── Running ────────────────────────────────────────────────────────────────

  function step() {
    if (isReluctant) beat = STEP * Math.max(0.12, 0.6 - 0.5 * Math.cos((clock - tidyAt) * 5));
    clock += beat;
    if (phase === 'tidying') return flyHome();
    if (frozen) return rack.step();
    jerk();
    state.bounce = mix(state.bounce, BOUNCE, 0.02);
    // The lid goes on once everything has come in underneath it.
    if (clock > 3.2) state.roof = true;
    for (let i = 1; i < pieces.length; i++) if (due[i] <= clock) ((due[i] = Infinity), release(i));
    for (const hand of hands) hand.id ? steer(hand) : drag(hand);
    hopping();
    simulate();
    sound.pile(state.hits, state.hitCount);
    if (state.hits[2] > 500 && !calm) shiftVY += 55;
    if (clock < RATTLE && Math.random() < clock) sound.tick(0.12 * (clock / RATTLE));

    const held = hands.find(hand => !hand.id);
    const pullX = held && !calm ? Math.max(-26, Math.min(26, (held.x - held.startX) * 0.16)) : 0;
    const pullY = held && !calm ? Math.max(-26, Math.min(26, (held.y - held.startY) * 0.16)) : 0;
    shiftVX += ((pullX - shiftX) * 420 - shiftVX * 17) * STEP;
    shiftVY += ((pullY - shiftY) * 420 - shiftVY * 17) * STEP;
    shiftX += shiftVX * STEP;
    shiftY += shiftVY * STEP;
  }

  let isDocked = false;
  function simulate() {
    orders.step();
    const isUp = state.gravityY < 0.5 && (!orders.doing || orders.doing === 'lift');
    if (isUp !== isDocked) world.set(dock, (isDocked = isUp) ? Mode.Fixed : Mode.Away);
    rack.by.x = me.by.x;
    rack.by.y = me.by.y;
    rack.by.isGoingHome = me.isGoingHome;
    world.step();
    rack.step();
    if (me.step(rack.spring)) sound.clack(0.8);
  }

  function perform() {
    if (!script.length || hands.length || phase === 'tidying' || clock < scriptAt) return;
    if (me.state === 'gone') me.fetch();
    rack.type(script.shift()!);
    wordAt = clock;
    scriptAt = clock + 0.13;
  }

  /** The gentle way: whatever happens has already happened when you look. */
  let frozen = false;
  /** Counts up, so that a newer one can take over. */
  let settling = 0;
  let uprightAt = Infinity;
  let old: HTMLCanvasElement | undefined;
  function settle(before?: () => void) {
    // What there was stays up until there is something new to look at.
    if (!old && root.hasAttribute('data-loose')) {
      draw();
      old = canvas.cloneNode() as HTMLCanvasElement;
      old.removeAttribute('role');
      old.getContext('2d')!.drawImage(canvas, 0, 0);
      canvas.after(old);
      Object.assign(canvas.style, { transition: 'none', opacity: '0' });
    }
    const mine = ++settling;
    frozen = false;
    uprightAt = Infinity;
    before?.();
    return new Promise<void>(done => {
      let t = 0;
      const least = root.hasAttribute('data-loose') ? 1.5 : 4;
      const isOver = () =>
        orders.isPosed ||
        t > 14 ||
        (t > least && !orders.doing && (!state.awake || state.restless));
      const later = () => {
        if (signal.aborted || settling !== mine || phase === 'tidying') return done();
        const until = performance.now() + 11;
        while (performance.now() < until && !isOver()) {
          simulate();
          t += STEP;
          if (root.hasAttribute('data-loose')) continue;
          clock += STEP;
          for (let i = 1; i < pieces.length; i++)
            if (due[i] <= clock) ((due[i] = Infinity), release(i));
        }
        if (!isOver()) return void setTimeout(later);
        // Hanging in the air, or hugging: as in a photo of it.
        frozen = !!orders.doing || state.restless;
        // Nobody can reach for anything on a page that hangs at an angle.
        if (orders.view.turn) uprightAt = clock + 5;
        settling = 0;
        state.roof = true;
        between = 1;
        reveal();
        done();
      };
      later();
    });
  }
  function reveal() {
    show();
    draw();
    canvas.style.transition = canvas.style.opacity = '';
    const last = old;
    old = undefined;
    if (!last) return;
    last.style.opacity = '0';
    setTimeout(() => last.remove(), 320);
  }
  const thaw = () => void settle(orders.rest);

  let shown = '';
  let hugged = 1;
  function show() {
    const { turn, size, squeeze } = orders.view;
    const isTurned = size !== 1 || turn !== 0;
    let next = '';
    if (Math.abs(shiftX) + Math.abs(shiftY) >= 0.3)
      next = `translate(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px)`;
    if (isTurned) next += ` rotate(${turn.toFixed(4)}rad) scale(${size.toFixed(4)})`;
    if (next === shown && squeeze === hugged) return;
    hugged = squeeze;
    canvas.style.transform = squeeze === 1 ? next : `${next} scale(${squeeze.toFixed(4)})`;
    if (next === shown) return;
    shown = next;
    root.toggleAttribute('data-turning', isTurned);
    for (const el of [strip, cursor]) el.style.transform = next;
    // The strip only covers the bottom, and has to turn around the middle of the window too.
    strip.style.transformOrigin = isTurned ? `50% ${height / 2 - top}px` : '';
  }

  let then = 0;
  let spare = 0;
  let slow = 0;
  let still = false;
  function frame(now: number) {
    if (signal.aborted) return;
    requestAnimationFrame(frame);
    const lapse = Math.min(0.05, (now - then) / 1000);
    then = now;
    if (!calm) feelWindow();
    perform();
    listen();
    carryOn();
    if (clock > uprightAt) thaw();
    // Time goes by, but there is nothing to see yet.
    if (settling) return void (clock += lapse);
    const idle =
      clock > 3 &&
      phase === 'falling' &&
      (!state.awake || frozen) &&
      !hands.length &&
      !rack.busy &&
      !me.busy &&
      !jerks &&
      (!orders.doing || frozen) &&
      !shown &&
      !sheet.fresh.length;
    if (idle) {
      clock += lapse;
      if (still) return;
      still = true;
    } else {
      still = false;
      spare += lapse;
      const began = performance.now();
      let steps = 0;
      while (spare >= STEP && steps < 2) {
        step();
        if (signal.aborted) return;
        spare -= STEP;
        steps++;
      }
      if (spare > STEP) spare = 0;
      // Phones that can't keep up get a slightly softer pile.
      if (steps) slow = mix(slow, (performance.now() - began) / steps, 0.1);
      state.iterations = slow > 9 ? 4 : slow > 6 ? 6 : 8;
      between = spare / STEP;
    }
    show();
    draw();
  }

  /** The page keeps its layout underneath, so homes can be found again after a resize. */
  function refit() {
    const now = placeLogo(brand);
    if (Math.abs(now.k - logo.k) > 0.001 || Math.abs(now.x - logo.x) > 0.5) return leave();
    const was = top;
    survey();
    // The strip has moved with the edge of the window, and the years with it.
    for (let i = 1; i < pieces.length; i++) {
      if (pieces[i]!.kind !== 'year') continue;
      homeY[i] += top - was;
      if (mode[i] === Mode.Home) world.place(i, homeX[i], homeY[i], 0);
    }
    painter.fit(width, height, dpr);
    world.wakeAll();
    still = false;
  }
  addEventListener(
    'resize',
    () => {
      // Only the height changes when a phone's toolbar slides away.
      if (root.clientWidth !== width || innerHeight !== height) refit();
    },
    { signal }
  );
  canvas.addEventListener('webglcontextlost', leave, { signal });

  schedule();
  page.inert = true;
  if (calm) {
    await settle();
    if (signal.aborted) return;
  } else draw();
  root.toggleAttribute('data-loose', true);
  canvas.focus({ preventScroll: true });
  if (from.width) sound.clack(0.4);
  then = performance.now();
  requestAnimationFrame(frame);
}
