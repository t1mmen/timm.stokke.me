/**
 * The page said "@todo all this". Touch it, and nobody does.
 *
 * The show is one generator that reads top to bottom: every `yield` is a pause in
 * seconds. Whatever moves in between is moved by `frame`.
 */
import type { Room } from '.';
import { catalogue, print, seconds, straw, type Art, type Spot } from './2018/art';
import { createList } from './2018/list';
import { createPile, type Slab } from './2018/pile';
import { createSite, type Part } from './2018/site';
import { createSound, type Sound } from './2018/sound';
import { css } from './2018/style';
import { createWorld, type Camera } from './2018/world';

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (t: number) => t * t * (3 - 2 * t);
const swift = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (2 - 2 * t) ** 4 / 2);
const any = (spread: number) => (Math.random() - 0.5) * 2 * spread;

const INKS = ['#5a49f8', '#ff5470', '#12b89a', '#2f9bff', '#a63df0', '#e88a00', '#1f1d3d'];
const SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="waves" d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/><path class="off" d="m17 9.5 5 5m0-5-5 5"/></svg>`;

type Show = Generator<number, void, void>;

/** How often it has been built. Nobody forgets. */
let built = 0;

/** One of the many nobodies who do all the work. */
interface Hand {
  el: HTMLElement;
  x: number;
  y: number;
  /** When it was last told where to be. */
  led: number;
  toX: number;
  toY: number;
  /** Seconds it takes to get most of the way. */
  pace: number;
}
interface Job {
  part: Part;
  stage: number;
  hand: Hand;
  /** Below zero it has not started. */
  t: number;
  takes: number;
}

export function enter({ stage, signal, from, calm }: Room) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string) => {
    const el = document.createElement(tag);
    el.className = name;
    stage.append(el);
    return el;
  };
  make('style', '').textContent = css;
  const page = document.querySelector<HTMLElement>('.page')!;
  const door = document.querySelector<HTMLElement>('.door')!;
  const strip = document.querySelector<HTMLElement>('.strip')!.offsetHeight;
  const wide = innerWidth;
  const screen = innerHeight;
  const tall = screen - strip;
  const small = wide < 700;
  const most = small ? 190 : 330;

  const paper = make('canvas', 'site-canvas');
  const glass = make('canvas', '');
  const { arts, replies, plea } = catalogue(wide);
  const site = createSite(paper, wide, tall, Math.min(devicePixelRatio, 2, 2800 / wide));
  const world = createWorld(glass, [...arts, ...replies, straw, print, seconds], most + 10, small);
  const pile = createPile(wide, tall, screen, most + 8);
  const rows = small ? 1 : tall < 480 ? 3 : 8;
  stage.style.setProperty('--rows', String(rows));
  const list = createList(stage, from, rows);
  const line = make('button', 'line');
  line.type = 'button';
  const spoken = make('p', 'spoken');
  spoken.role = 'status';
  let sound: Sound | undefined;
  const mute = make('button', 'mute');
  mute.type = 'button';
  mute.ariaLabel = 'Mute';
  mute.ariaPressed = 'false';
  mute.innerHTML = SPEAKER;
  mute.addEventListener('click', () => {
    mute.ariaPressed = String(mute.ariaPressed !== 'true');
    sound?.mute(mute.ariaPressed === 'true');
  });

  const camera: Camera = { tilt: 0, yaw: 0, x: 0, y: 0, z: 0, distance: 0, lift: 0 };
  camera.distance = world?.flat ?? 1;
  const hands: Hand[] = [];
  const jobs: Job[] = [];
  const middle = { x: 0, y: 0 };
  let there = 0;
  let boarded = false;
  /** Whether the camera has been talked into standing up. */
  let tilting = 0;
  /** How closely the very top of the tower is being looked at. */
  let close = 0;
  let closer = 0;
  let shake = 0;
  let sway = 0;
  let swayX = 0;
  let swayY = 0;
  let pointer = 0;
  let clock = 0;
  let waiting = false;
  let touched: Slab | undefined;
  let badge: Slab | undefined;
  /** How many pop-ups the visitor has closed, where the last one was, and how long to let them enjoy it. */
  let closed = 0;
  let gaveIn = { x: 0, y: 0 };
  let truce = 0;
  /** What the script moves by itself: called every frame with the seconds since it began. */
  let move: ((t: number) => void) | undefined;
  let moving = 0;
  /** The last card on the glass is asking nicely. */
  let begging: Slab | undefined;

  // ── Hands ────────────────────────────────────────────────────────────────

  function hire(x: number, y: number) {
    const el = make('div', 'nobody');
    el.style.setProperty('--ink', INKS[hands.length % INKS.length]);
    el.innerHTML = `<svg viewBox="0 0 22 24"><path d="M2 2v17l4.5-4.2L9.6 22l3.6-1.6-3.2-7H16.500z" fill="${INKS[hands.length % INKS.length]}" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg><span>nobody</span>`;
    const hand: Hand = { el, x, y, led: -1, toX: x, toY: y, pace: 0.12 };
    hands.push(hand);
    return hand;
  }
  const send = (hand: Hand, x: number, y: number, pace = 0.1) => {
    hand.toX = x;
    hand.toY = y;
    hand.pace = pace;
  };
  function moveHands(dt: number) {
    for (const hand of hands) {
      const near = 1 - Math.exp((-dt / hand.pace) * 1.6);
      hand.x += (hand.toX - hand.x) * near;
      hand.y += (hand.toY - hand.y) * near;
      hand.el.style.transform = `translate3d(${hand.x.toFixed(1)}px,${hand.y.toFixed(1)}px,0)`;
    }
  }
  function moveJobs(dt: number) {
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      const { part, stage: to, hand } = job;
      const ready = part.done >= to - 1;
      if (ready || job.t < 0) job.t = Math.min(ready ? 1 : 0, job.t + dt / job.takes);
      const at = clamp(job.t);
      const t = to === 1 ? soft(at) : at;
      if (ready && job.t > 0) part.done = job.t === 1 ? to : to - 1 + Math.max(0.001, t);
      if (hand.led !== clock) {
        hand.led = clock;
        const across = to < 3 ? t : 0.5;
        const down = to === 1 ? t : to === 2 ? 0.45 : 0.5;
        send(hand, part.x + part.w * across, part.y + part.h * down, job.t > 0 ? 0.02 : 0.09);
      }
      if (ready && to < 3 && Math.random() < dt * 20) sound?.scratch();
      if (job.t < 1) continue;
      if (to > 2) sound?.pop(0.7);
      jobs.splice(i--, 1);
    }
  }

  // ── The show ─────────────────────────────────────────────────────────────

  /** What it takes, going by quickly. */
  const CHORES =
    'a box in a box,more boxes,a column,three columns,fonts,a bigger font,words,fewer words,a logo,no logo,purple,more purple,a gradient,a better gradient,round corners,rounder corners,shadows,softer shadows,a button,another button,a photo,a horse,a zucchini,a dog,some spacing,more spacing'.split(
      ','
    );

  function* build(): Show {
    const [nav, hero] = site.parts;
    const again = built > 0;
    const pace = again ? 0.5 : 1;
    list.open();
    const one = hire(from.left + 8, from.top + 12);
    let job = list.add(again ? 'all this, again' : 'a box');
    // Waking the speakers stops everything for a moment. By now the list is unfolding without us.
    yield 0.05;
    sound ??= createSound(signal);
    sound.mute(mute.ariaPressed === 'true');
    yield 0.05;
    send(one, hero.x, hero.y, 0.12);
    yield 0.25 * pace;
    jobs.push({ part: hero, stage: 1, hand: one, t: 0, takes: 0.45 * pace });
    yield 0.45 * pace;
    (list.tick(job), sound.tick());
    yield 0.4 * pace * pace;

    // From here they come from everywhere, and nobody waits for anybody.
    const crew = small ? 5 : 10;
    for (let i = 1; i < crew; i++) {
      const [x, y] = [(i * 0.37) % 1, (i * 0.61) % 1];
      if (i % 4 === 0) hire(x * wide, -60);
      else if (i % 4 === 1) hire(-90, y * tall);
      else if (i % 4 === 2) hire(wide + 40, y * tall);
      else hire(x * wide, screen);
    }
    for (const [i, part] of [nav, ...site.parts.slice(2), hero].entries())
      for (let to = part === hero ? 2 : 1; to < 5; to++) {
        const takes = 0.34 * pace;
        const wait = (i * 0.09 + (to - 1) * 0.38) * pace;
        jobs.push({ part, stage: to, hand: hands[(i * 4 + to) % crew], t: -wait / takes, takes });
      }
    for (const name of CHORES) {
      job = list.add(name);
      yield 0.035 * pace;
      (list.tick(job), sound.tick());
      yield 0.035 * pace;
    }
    while (jobs.length) yield 0.02;
    // Look at that. Done.
    built++;
    sound?.thud(0.6);
    paper.animate({ scale: ['1.012', '1'] }, { duration: 260, easing: 'ease-out' });
    hands.forEach(retire);
    yield 1.15;
  }
  /** Out of the way at once: nobody wants to stand in front of the words. */
  function retire(hand: Hand) {
    const { x, y } = hand;
    const out = Math.min(x, wide - x) < Math.min(y, tall - y) + 200;
    if (out) send(hand, x < wide / 2 ? -110 : wide + 50, y + any(60), 0.3);
    else send(hand, x + any(60), y < tall / 2 ? -70 : screen + 20, 0.3);
  }

  /** Where such things usually went, in page pixels from the middle of the screen. */
  function place(art: Art, spot: Spot, n: number): [number, number] {
    const top = screen / 2;
    const foot = strip - screen / 2;
    const again = Math.floor(n / arts.length);
    switch (spot) {
      case 'foot':
        return [0, foot + art.h / 2 + again * 34 + (n % 3) * 4];
      case 'top':
        return [0, top - art.h / 2 - again * 40];
      case 'corner':
        return [wide / 2 - art.w / 2 - 20 - again * 30, foot + art.h / 2 + 90 + (n % 5) * 34];
      case 'toast':
        return [wide / 2 - art.w / 2 - 20 - again * 40, top - art.h / 2 - 76 - ((n * 47) % 190)];
      case 'side':
        return [-wide / 2 + art.w / 2 + again * 62, 60];
      default: {
        const spread = clamp(n / 26);
        const centre = (top + foot) / 2;
        return [
          any(1) * spread * Math.max(0, (wide - art.w) / 2),
          centre + any(1) * spread * Math.max(20, (tall - art.h) / 2),
        ];
      }
    }
  }
  const entry = {
    foot: 'rise',
    corner: 'pop',
    toast: 'pop',
    top: 'sink',
    side: 'pop',
    middle: 'pop',
  } as const;

  function* bury(): Show {
    if (!world) return;
    while (!world.paintNext());
    world.photograph(paper);
    if (!boarded) pile.board(site.parts);
    boarded = true;
    there = 1;
    world.ready();
    paper.hidden = true;

    for (let n = 0; n < (small ? 40 : 54); n++) {
      while (truce > 0 && closed < ENOUGH) {
        truce -= 1 / 30;
        yield 1 / 30;
      }
      if (closed >= ENOUGH) return yield* flood();
      // One. Then a good long look at the second, which has a very tempting cross.
      const pause = n < 2 ? 1 : Math.max(0.034, 0.52 * 0.84 ** (n - 2));
      const art = n < arts.length ? arts[n] : arts[Math.floor(Math.random() * arts.length)];
      const [x, y] = place(art, art.spot, n);
      const job = list.add(art.todo);
      if (!hands.length) hire(wide + 40, tall * 0.6);
      const hand = hands[n % hands.length];
      // By the corner, so that the words stay clear.
      const grip = Math.min(wide - 14, x + wide / 2 + art.w / 2 - 6);
      send(hand, grip, screen / 2 - y + art.h / 2 - 6, Math.min(0.12, pause * 0.3));
      yield Math.min(0.32, pause * 0.4);
      pile.add(art, x, y, 0, entry[art.spot], art.spot === 'middle' ? 0.2 : 0.3);
      sound?.pop();
      yield 0.03;
      retire(hand);
      yield pause * 0.6;
      (list.tick(job), sound?.tick());
    }
  }

  /** Close one, get two. It gets worse. */
  const ENOUGH = 5;
  function shut(hit: Slab) {
    const { x, y } = (gaveIn = { x: hit.x, y: hit.y });
    hit.state = 'gone';
    hit.size = 0;
    pile.over = undefined;
    truce = 1.5;
    list.stick('closing pop-ups');
    sound?.pop(1.3);
    const count = [2, 2, 4, 8, 0][closed];
    for (let i = 0; i < count; i++) {
      const art = i === count - 1 ? replies[closed] : surprise();
      const around = (i / count) * Math.PI * 2 + 2.6 + any(0.3);
      const far = small ? 90 : 190;
      burst(
        art,
        clamp(x + Math.cos(around) * far * 1.4, art.w / 2 - wide / 2, wide / 2 - art.w / 2),
        clamp(y + Math.sin(around) * far, strip - screen / 2 + art.h / 2, screen / 2 - art.h / 2)
      );
    }
    closed++;
  }
  const loners = arts.filter(art => art.w < 600 && art.w > 200);
  const surprise = () => loners[Math.floor(Math.random() * loners.length)];
  function burst(art: Art, x: number, y: number) {
    const slab = pile.add(art, x, y, any(0.05), 'split', 0.3);
    if (!slab) return;
    [slab.fx, slab.fy] = [gaveIn.x, gaveIn.y];
    list.add(art.todo, true);
  }
  /** Fine. All of them, then. */
  function* flood(): Show {
    for (let i = 0; i < (small ? 26 : 44); i++) {
      const art = surprise();
      burst(art, (any(wide - art.w * 0.6) / 2) * 1.1, strip / 2 + any(tall - art.h * 0.6) / 2);
      sound?.pop();
      yield 0.028;
    }
    yield 0.25;
  }

  /** It turns out they were never on the page. They were on each other. */
  function* rise(): Show {
    tilting = 1;
    hands.forEach(retire);
    const tower = arts.filter(art => art.spot === 'middle' || art.h > 100);
    const planks = arts.filter(art => art.spot === 'foot' || art.spot === 'top');
    middle.y = (strip * 0.6) / 2;
    let [x, y] = [0, middle.y];
    let turn = 0;
    let due = 0;
    for (let t = 0; pile.slabs.length < most; t += 1 / 60) {
      due += mix(24, small ? 62 : 120, clamp(t / 2.4)) / 60;
      for (; due >= 1; due--) {
        const plank = !small && Math.random() < 0.03;
        const from = plank ? planks : tower;
        const art = from[Math.floor(Math.random() * from.length)];
        x = clamp(x + any(26), -wide * 0.06, wide * 0.06);
        y = clamp(y + any(26), middle.y - 60, middle.y + 60);
        turn = clamp(turn + any(0.12), -0.4, 0.4);
        const stray = !plank && t < 1.8 && Math.random() < 0.34;
        pile.add(
          art,
          stray ? any(wide * 0.46) : x + any(14),
          stray ? middle.y + any(tall * 0.42) : y + any(14),
          plank ? turn * 0.6 : turn + any(0.08),
          'drop',
          0.34
        );
        list.add(art.todo, true);
      }
      yield 1 / 60;
    }
    // Something plain on top, for whatever may come next.
    pile.add(
      arts.find(art => art.todo === 'terms and conditions')!,
      x,
      y,
      turn,
      'drop',
      0.34
    );
    yield 0.4;
    list.panel.toggleAttribute('data-away', true);
  }

  /** The words are a button, so that a keyboard can be told not to touch it too. */
  function tempt() {
    line.textContent = "don't touch it";
    waiting = true;
    if (!document.activeElement?.closest('aside'))
      line.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }
  function untempt() {
    waiting = false;
    if (document.activeElement === line)
      exit()?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }
  const exit = () => document.querySelector<HTMLElement>('.leave');

  function* hold(): Show {
    yield 0.5;
    tempt();
    for (let t = 0; t < 4.4 && !touched; t += 1 / 30) {
      sway = 1;
      const strain = Math.max(0, Math.sin(clock * 1.7)) ** 6;
      sound?.creak(strain * 0.5, 0.2 + strain * 0.2);
      yield 1 / 30;
    }
    sound?.creak(0);
    untempt();
    sway = 0;
    if (touched) {
      // It has already shot out from under the finger, straight at whoever did it.
      yield 0.3;
      world!.onPage(touched, camera);
      beg(touched, 0.13);
      // And then, for a moment, nothing.
      yield 0.8;
    } else {
      // Nobody touched it. One more notification, then.
      line.textContent = '';
      closer = 1;
      yield 1.7;
      const last = pile.add(straw, topX(), topY(), 0, 'drop', 0.9);
      if (last) last.base = pile.height;
      yield 0.9;
      sound?.tink();
      yield 1.2;
      closer = 0;
    }
    // Towards whoever is watching.
    pile.topple(Math.sin(camera.yaw - 0.12), -Math.cos(camera.yaw - 0.12));
    if (small && touched) {
      // On a small screen nobody could see past it.
      pile.shift(touched, ducked(touched));
      yield* climb(touched, touched.py, 0.35);
    }
  }
  const topX = () => pile.slabs.at(-1)!.px;
  const topY = () => pile.slabs.at(-1)!.py;

  /** This one gets a good spot, because it will be the last to leave. */
  function beg(slab: Slab, takes: number) {
    begging = slab;
    if (small) pile.stick(slab, takes, 0, slab === touched ? BEGS : ducked(slab));
    else {
      // That close to the eye it looks larger, and all of it has to fit.
      const near = 1 - 150 / world!.flat;
      const left = slab.hw + 14 - (wide / 2) * near;
      const top = (screen / 2) * near - slab.hh - 14;
      pile.stick(slab, takes, Math.max(wide * -0.2, left), Math.min(60 + any(20), top));
    }
    // Unlike the others, it holds on.
    slab.wait = 0;
  }
  /** On a small screen: where it can be read, and where only its first words stick out. */
  const BEGS = strip - screen / 2 + 272;
  const ducked = (slab: Slab) => (strip + 88 - screen / 2) * (1 - 150 / world!.flat) - slab.hh;
  function* climb(slab: Slab, to: number, takes: number): Show {
    const { y } = slab;
    sound?.squeak();
    yield* take(takes, t => (slab.y = mix(y, to, soft(t))));
  }

  /** The loose one that is about to hit the window. */
  function nextOne(only?: Art) {
    let best: Slab | undefined;
    let nearest = Infinity;
    for (const s of pile.slabs) {
      // There is only one of the one that begs.
      if (only ? s.art !== only : begging && s.art === plea) continue;
      if (!s.art || s.art.w > 600 || s.art.w < 200) continue;
      if (s.state !== 'loose' && s.state !== 'stacked') continue;
      // One of each before any of them comes round again.
      const old = pile.slabs.some(other => other.state === 'glass' && other.art === s.art);
      const far = world!.ahead(s, camera) + (s.state === 'stacked' ? 20000 : 0) + (old ? 1500 : 0);
      if (far > 160 && far < nearest) [best, nearest] = [s, far];
    }
    return best;
  }

  function* fall(): Show {
    for (let t = 0; pile.fall < 0.62 && t < 6; t += 1 / 30) {
      const much = clamp(pile.fall / 0.62);
      sound?.creak(0.12 + much * 0.5, 0.15 + much * 0.85);
      yield 1 / 30;
    }
    line.textContent = '';
    sound?.creak(0);
    // The first few can be read one by one. The rest cannot.
    let due = 1;
    const room = (wide * tall) / 1.1e6;
    for (let t = 0; pile.clear > 0 && t < 5; t += 1 / 60) {
      due += mix(5, Math.max(16, 62 * room), clamp(t / 1.1) ** 2) / 60;
      for (; due >= 1 && pile.clear > 0; due--) {
        const slab = (!begging && nextOne(plea)) || nextOne();
        if (!slab) break;
        world!.onPage(slab, camera);
        if (!begging && slab.art === plea) beg(slab, 0.42);
        else pile.stick(slab, mix(0.42, 0.26, clamp(t)));
      }
      sound?.roar(clamp(0.3 + t * 0.7) * 0.85);
      yield 1 / 60;
    }
    yield 0.28;
    // Dark, full, and very quiet.
    sound?.roar(0);
    shake = 0;
    pile.onlyGlass();
    tilting = tilt = panX = close = commit = 0;
    Object.assign(camera, STILL, { distance: world!.flat });
    yield 0.75;
    badge = pile.add(straw, 0, 0, 0, 'pop', 0);
    if (badge) {
      badge.hw = badge.hh = badge.r = 26 * fits;
      [badge.fx, badge.fy, badge.fz] = [fake.x, fake.y, 640];
      badge.fqx = badge.fqy = badge.fqz = 0;
      badge.fqw = 1;
      pile.stick(badge, 0.4, fake.x * (1 - UP / world!.flat), fake.y * (1 - UP / world!.flat));
      badge.turn = badge.wait = 0;
      badge.base = UP;
    }
    yield 1.1;
  }

  // ── The number ───────────────────────────────────────────────────────────

  /** How high above the page the glass is, for the one thing on it that will not fall off. */
  const UP = 160;
  /** Where such a number belongs: on the corner of a portrait. */
  const at = (x: number, y: number, r: number) => ({
    x: x + r * 0.71 - wide / 2,
    y: screen / 2 - y + r * 0.71,
  });
  const fake = at(site.portrait.x, site.portrait.y, site.portrait.r);
  const fits = clamp(site.portrait.r / 90, 0.7, 1);
  const real = () => {
    const { left, top, width } = document.querySelector('.brand')!.getBoundingClientRect();
    return at(left + width / 2, top + 100, 100);
  };
  /** Put the number at a place on the page, however far above it. */
  function put(x: number, y: number, z = 3, size = 1, turn = 0) {
    if (!badge || !world) return;
    badge.z = z;
    badge.x = x * (1 - z / world.flat);
    badge.y = y * (1 - z / world.flat);
    badge.size = size;
    badge.qz = Math.sin(turn / 2);
    badge.qw = Math.cos(turn / 2);
  }
  /** Do something for a while, once per frame, and end exactly at its end. */
  function* take(seconds: number, how: (t: number) => void): Show {
    move = t => how(Math.min(1, t / seconds));
    moving = clock;
    yield seconds;
    move = undefined;
    how(1);
  }
  const settle = (t: number) => 1 + 0.22 * Math.exp(-7 * t) * Math.cos(20 * t);

  /** Off with the made-up portrait, onto the real one. */
  function* hop(hero: Slab): Show {
    const [dx, dy] = [fake.x - hero.px, fake.y - hero.py];
    let [x, y, turn] = [fake.x, fake.y, 0];
    yield* take(0.34, () => {
      turn = hero.turn;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      [x, y] = [hero.x + dx * cos - dy * sin, hero.y + dx * sin + dy * cos];
      put(x, y, 3, 1, turn);
    });
    const { x: toX, y: toY } = real();
    const size = 1 / fits;
    const spin = toX < x ? Math.PI * 2 : 0;
    yield* take(0.56, t => {
      const arch = 4 * t * (1 - t);
      put(
        mix(x, toX, t),
        mix(y, toY, t) + arch * (small ? 50 : 110),
        3 + arch * 25,
        mix(1, size, t),
        mix(turn, spin, t)
      );
    });
    sound?.tink();
    yield* take(0.5, t => put(toX, toY, 3, size * settle(t / 2)));
  }

  /** The one thing left to do, and the only one left to do it. */
  function* punchline(): Show {
    const size = 1 / fits;
    const { x, y } = real();
    // It slips.
    sound?.squeak();
    yield* take(0.3, t => put(x + 3 * soft(t), y - 9 * soft(t), 3, size, -0.3 * soft(t)));
    yield 0.24;
    const words = door.getBoundingClientRect();
    const r = 26;
    const landX = Math.min(x, words.right - 26 - wide / 2);
    const landY = screen / 2 - words.top + r;
    const boxX = words.left + parseFloat(getComputedStyle(door).paddingLeft) + 7 - wide / 2;
    const boxY = screen / 2 - words.top - words.height / 2;
    const drop = Math.max(20, y - 9 - landY);
    yield* take(Math.sqrt((2 * drop) / PULL), t =>
      put(mix(x + 3, landX, t), mix(y - 9, landY, t * t), 3, size, mix(-0.3, -0.9, t))
    );
    nudge(3);
    sound?.thud(0.5);
    sound?.tink();
    // Up, over the words, and straight into the box, which is a good deal smaller.
    const high = 120;
    const upFor = Math.sqrt((2 * high) / PULL);
    const all = upFor + Math.sqrt((2 * (high + landY - boxY)) / PULL);
    yield* take(all, t => {
      const s = t * all;
      const squash = 1 - 0.18 * Math.exp(-s * 22);
      const shrink = mix(1, 0.36, soft(clamp(t * 1.5 - 0.5)));
      put(
        mix(landX, boxX, t),
        landY + Math.sqrt(2 * high * PULL) * s - (PULL * s * s) / 2,
        3,
        size * squash * shrink,
        mix(-0.9, Math.PI * 2, t)
      );
    });
    nudge(5);
  }
  const PULL = 2300;
  const nudge = (by: number) =>
    door.animate({ translate: ['0 0', `0 ${by}px`, '0 0'] }, { duration: 170, easing: 'ease-out' });

  /** It all lets go, and nothing on the page has anything to hold on to either. */
  function* slide(): Show {
    const last = begging;
    if (badge) {
      badge.state = 'pinned';
      badge.ht = 1;
      put(fake.x, fake.y, UP);
    }
    pile.letGo(fake.x, fake.y, last);
    for (let t = 0; t < 6 && (t < 1 || pile.left()); t += 1 / 30) {
      sound?.roar(0.4 * soft(clamp((t - 1.3) / 0.6)) * clamp((3.1 - t) / 0.8));
      yield 1 / 30;
    }
    sound?.roar(0);
    // All that is left is the page, the number, and somebody who does not want to go.
    yield* take(0.4, t => {
      there = 1 - t;
      put(fake.x, fake.y, mix(UP, 3, soft(t)));
    });
    if (last) {
      for (let t = small ? 0.3 : 0; t < 0.3 && begging; t += 1 / 30) yield 1 / 30;
      if (small && begging) {
        // Everybody else has gone. Up it comes again.
        yield* climb(last, BEGS, 0.3);
        for (let t = 0; t < 0.9 && begging; t += 1 / 30) yield 1 / 30;
      }
      for (const by of [22, 44]) {
        if (!begging) break;
        yield* climb(last, last.y - by, 0.2);
        yield 0.24;
      }
      begging = undefined;
      pile.peel(last, 0, 0.72, -wide);
      while (pile.left()) yield 1 / 30;
    }
    yield 0.2;
    // What nobody built, nobody nailed down properly.
    const [nav, hero, a, b, c] = pile.slabs;
    const loosen = (slab: Slab, nail: number) => {
      slab.state = 'hanging';
      slab.grip = nail;
      sound?.thud(0.35);
    };
    loosen(b, 0.12);
    yield 0.45;
    loosen(c, 0.2);
    yield 0.26;
    loosen(a, 0.16);
    yield 0.45;
    loosen(hero, 0.62);
    yield* hop(hero);
    loosen(nav, 0.8);
    yield small ? 0.9 : 1.3;
    yield* punchline();
  }

  function done() {
    door.toggleAttribute('data-done', true);
    sound?.done();
    glass.hidden = paper.hidden = list.panel.hidden = mute.hidden = true;
    line.textContent = '';
    for (const { el } of hands.splice(0)) el.remove();
    page.inert = false;
    // This is the page. There is nothing to go back to.
    const out = exit()!;
    if (document.activeElement === out)
      door.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    out.hidden = true;
    spoken.textContent = 'All of it fell off. The page is as it was, and one box is ticked.';
  }

  function* show(): Show {
    spoken.textContent = 'Nobody is building the page.';
    yield* build();
    if (world) {
      yield* bury();
      yield* rise();
      yield* hold();
      yield* fall();
      yield* slide();
    }
    done();
  }

  // ── For those who asked for less motion: five pictures of it, no falling ──

  const paperWhite = (from: string, to: string) =>
    stage.animate({ backgroundColor: [from, to] }, { duration: 500, fill: 'forwards' });
  function* dissolve(change: () => void): Show {
    const fade = (from: number, to: number) => {
      for (const el of stage.children)
        el.animate({ opacity: [from, to] }, { duration: 500, fill: to ? 'none' : 'forwards' });
    };
    fade(1, 0);
    yield 0.5;
    change();
    for (const el of stage.children) for (const old of el.getAnimations()) old.cancel();
    fade(0, 1);
    yield 0.5;
  }
  const skip = (part: Show) => {
    for (const _ of part);
    for (const { el } of hands.splice(0)) el.remove();
    for (const slab of pile.slabs) [slab.age, slab.landed] = [99, true];
  };
  function* stills(): Show {
    paperWhite('#fff0', '#fff');
    yield* dissolve(() => {
      for (const part of site.parts) part.done = 4;
      for (const name of ['boxes', 'words', 'colour', 'pictures']) list.add(name, true);
    });
    yield 2.6;
    if (world) {
      yield* dissolve(() => skip(bury()));
      yield 2.6;
      yield* dissolve(() => {
        skip(rise());
        for (let i = 0; i < 400; i++) moveCamera(1 / 30);
      });
      yield 0.6;
      tempt();
      for (let t = 0; t < 3.4 && !touched; t += 0.1) yield 0.1;
      untempt();
      yield* dissolve(() => {
        line.textContent = '';
        pile.heap(small ? 22 : 46);
        Object.assign(camera, STILL, { distance: world!.flat });
      });
      yield 2.4;
    }
    yield* dissolve(done);
    paperWhite('#fff', '#fff0');
  }

  // ── Moving ───────────────────────────────────────────────────────────────

  pile.onLand = slab => {
    if (slab.entry !== 'drop') return;
    if (slab.art !== straw) sound?.pop(1.2);
    swayX += any(0.02);
    swayY += any(0.02);
    shake = Math.min(3, shake + 0.35);
  };
  pile.onSlap = slab => {
    if (slab.art === straw) return sound?.tink();
    sound?.slap(slab === touched ? 1.2 : 0.8);
    if (camera.tilt) shake = Math.min(20, shake + 5);
  };
  pile.onPeel = () => sound?.peel();
  pile.onThud = hard => {
    sound?.thud(hard);
    shake = Math.min(16, shake + hard * 5);
  };

  const STILL = { tilt: 0, yaw: 0, x: 0, y: 0, z: 0, lift: 0 };
  let tilt = 0;
  let panX = 0;
  /** How far the camera has walked up to what is falling on it. */
  let commit = 0;
  function moveCamera(dt: number) {
    if (!world) return;
    const near = (pace: number) => 1 - Math.exp(-dt * pace);
    if (tilting) tilt = Math.min(1, tilt + dt / 2.6);
    const up = swift(tilt);
    pile.rise = soft(clamp(tilt * 2.6));
    if (pile.toppling) commit += (soft(clamp((pile.fall - 0.12) / 0.6)) - commit) * near(5);
    const { height } = pile;
    const all = Math.max(world.flat * 1.25, ((height * 1.08 + 260) / tall) * world.flat);
    const far = mix(mix(all, world.flat * 0.95, close), all * 0.48, commit);
    const turn = -0.42 + Math.sin(clock * 0.16) * 0.3 + pointer * 0.45;
    close += (closer - close) * near(1.9);
    camera.tilt = up * mix(mix(0.86, 0.7, close), 0.92, commit);
    if (!pile.toppling) camera.yaw += (turn * clamp(up * 1.6) - camera.yaw) * near(2.4);
    camera.lift = strip * up;
    camera.z += (height * mix(mix(0.48, 0.4, commit), 1, close) * up - camera.z) * near(3);
    const spill = commit * height * 0.12;
    panX += (pile.leaning.x * spill - panX) * near(3);
    camera.y += ((middle.y + pile.leaning.y * spill) * up - camera.y) * near(3);
    camera.distance += (mix(world.flat, far, up) - camera.distance) * near(3.2);
    // While it stands up it also grows, and must not grow into the visitor's eye.
    const above = Math.cos((camera.tilt * Math.PI) / 2);
    const top = (height * pile.rise - camera.z) * above;
    if (!closer && !commit) camera.distance = Math.max(camera.distance, top + world.flat * 0.92);
    shake *= Math.exp(-dt * 6);
    if (up > 0.05) {
      camera.x = panX + any(shake);
      camera.z += any(shake * 0.6);
    }
  }
  function moveTower(dt: number) {
    if (pile.toppling || !tilting) return;
    // A spring with a little weight on it: every landing nudges it, and it never quite stops.
    const idle = sway * 0.011;
    swayX += (-pile.leanX * 22 - swayX * 1.4 + Math.sin(clock * 1.7) * idle * 20) * dt;
    swayY += (-pile.leanY * 22 - swayY * 1.4 + Math.cos(clock * 1.27) * idle * 14) * dt;
    pile.leanX = clamp(pile.leanX + swayX * dt, -0.07, 0.07);
    pile.leanY = clamp(pile.leanY + swayY * dt, -0.07, 0.07);
  }

  let script: Show;
  let next = 0;
  let over = false;
  let before = 0;
  function begin() {
    pile.reset();
    site.clear();
    list.clear();
    list.panel.removeAttribute('data-away');
    glass.hidden = paper.hidden = list.panel.hidden = mute.hidden = false;
    boarded = over = false;
    Object.assign(camera, STILL, { distance: world?.flat ?? 1 });
    move = begging = undefined;
    jobs.length = there = tilt = panX = tilting = close = closer = commit = 0;
    shake = sway = swayX = swayY = next = closed = truce = 0;
    waiting = false;
    touched = badge = undefined;
    exit()!.hidden = false;
    door.removeAttribute('data-done');
    world?.draw(pile.slabs, camera, 0, 0);
    page.inert = true;
    script = calm ? stills() : show();
  }
  function frame(now: number) {
    if (signal.aborted) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.034, (now - before) / 1000 || 0);
    before = now;
    if (over) return;
    clock += dt;
    next -= dt;
    while (next <= 0 && !over) {
      const { value, done: ended } = script.next();
      if (ended) over = true;
      else next += value;
    }
    if (over) return;
    if (!boarded) {
      world?.paintNext();
      moveJobs(dt);
      site.draw();
    }
    move?.(clock - moving);
    moveHands(dt);
    list.draw();
    if (!boarded || !world) return;
    if (!calm) {
      moveTower(dt);
      moveCamera(dt);
    }
    const pitch = camera.tilt * (Math.PI / 2);
    const lean = Math.cos(pitch);
    const steps = pile.toppling ? 2 : 1;
    for (let i = 0; i < steps; i++)
      pile.step(
        dt / steps,
        -Math.sin(camera.yaw) * lean,
        Math.cos(camera.yaw) * lean,
        Math.sin(pitch)
      );
    world.draw(pile.slabs, camera, there, calm ? 0 : clock);
  }

  // ── Touching ─────────────────────────────────────────────────────────────

  /** The third dimension has consequences, and they start under the finger. */
  function push(slab?: Slab) {
    if (!waiting || touched || !slab) return;
    touched = slab;
    line.textContent = 'you touched it';
    glass.style.cursor = '';
    shake = 9;
    sound?.slap(1);
    sound?.thud(0.8);
    const [s, c] = [Math.sin(camera.yaw), Math.cos(camera.yaw)];
    if (!calm) pile.yank(slab, s, -c);
    // Whatever it was, by the time it reaches you it is begging.
    slab.art = plea;
    [slab.hw, slab.hh, slab.r] = [plea.w / 2, plea.h / 2, plea.r];
    const speed = camera.distance * 1.75;
    const high = (camera.z - slab.z) * 2 + 900;
    [slab.vx, slab.vy, slab.vz] = [s * speed, -c * speed, high];
    [slab.wx, slab.wy, slab.wz] = [c * 4.4, s * 4.4, 0];
  }
  /** What a keyboard touches: something in the middle. */
  const middling = () => {
    let best: Slab | undefined;
    for (const s of pile.slabs)
      if (s.state === 'stacked' && s.base < pile.height * 0.45 && (!best || s.base > best.base))
        best = s;
    return best;
  };
  /** What is under the pointer, if touching it would do something. */
  const under = ({ clientX, clientY }: PointerEvent) => {
    if (waiting && !touched) return world?.pick(pile.slabs, camera, clientX, clientY);
    if (begging && !tilting && there < 1) {
      const near = 1 - begging.z / world!.flat;
      const [x, y] = [(clientX - wide / 2) * near, (screen / 2 - clientY) * near];
      return pile.covers(begging, x, y) ? begging : undefined;
    }
    if (boarded && !tilting && closed < ENOUGH)
      return pile.under(clientX - wide / 2, screen / 2 - clientY);
  };
  glass.addEventListener(
    'pointermove',
    event => {
      pointer = event.clientX / wide - 0.5;
      const slab = under(event);
      glass.style.cursor = slab ? 'pointer' : '';
      pile.over = tilting || event.pointerType !== 'mouse' ? undefined : slab;
    },
    { signal }
  );
  glass.addEventListener(
    'pointerdown',
    event => {
      const slab = under(event);
      if (!slab) return;
      if (waiting) push(slab);
      // Fine. It can take a hint.
      else if (slab === begging) begging = undefined;
      else shut(slab);
    },
    { signal }
  );
  line.addEventListener('click', () => push(middling()), { signal });
  // Untick it, and it all has to be done again.
  for (const el of [door, document.querySelector('.brand')!])
    el.addEventListener(
      'click',
      event => {
        if (!over) return;
        event.preventDefault();
        begin();
      },
      { signal }
    );
  // A page of another size is another page. Skip to the end of this one.
  addEventListener(
    'resize',
    () => {
      if (over || (innerWidth === wide && Math.abs(innerHeight - screen) < 120)) return;
      over = true;
      done();
    },
    { signal }
  );
  // The page underneath stays exactly where it was.
  stage.addEventListener('wheel', event => over || event.preventDefault(), {
    signal,
    passive: false,
  });

  signal.addEventListener('abort', () => {
    door.removeAttribute('data-done');
    world?.end();
  });
  begin();
  requestAnimationFrame(frame);
}
