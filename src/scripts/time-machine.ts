/**
 * Drag the marker, or swipe the page, and the site changes era.
 *
 * Between two eras a view transition holds both versions of the page, paused,
 * and a vertical seam cuts across them: the newer one shows to its left, the
 * older one to its right. The seam sits under the finger. Moving it only moves
 * a clip, so it costs the same however long the page is.
 */
import type { EraId } from '../data/eras';
import { urlIn } from '../lib/image';
import { clamp, inOut, mix } from '../lib/math';

const root = document.documentElement;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const strip = $('.strip');
const plot = $('.plot');
const marker = $('.marker');
const seamLine = $('.seam');
const readout = $('.readout');
const status = $('[role=status]');
const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-stop]')];

export const stops = links.map(link => ({
  era: link.dataset.stop as EraId,
  name: link.dataset.name!,
  at: Number(link.style.getPropertyValue('--at')),
}));
const last = stops.length - 1;
const digits = plot.dataset.digits!;
const knots: [number, number][] = JSON.parse(plot.dataset.knots!);

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Something that draws the eras itself, instead of the page. `seam` is how far
 * across the screen `left` gives way to `right`. Between trips they are the same.
 */
export type Scenery = (left: EraId, right: EraId, seam: number) => void;
let scenery: Scenery | undefined;
/** What the readout calls the years in there. */
let captions: Record<EraId, string> | undefined;
export function setScenery(next?: Scenery, names?: Record<EraId, string>) {
  if (trip) arrive(current);
  ride = undefined;
  wish = { rest: current };
  put(stops[current].at);
  scenery = next;
  captions = names;
  scenery?.(stops[current].era, stops[current].era, 1);
}
const canCut = () => !calm.matches && (!!scenery || 'startViewTransition' in document);

/** The stop whose era the document is in now, and where the marker is. */
let current = Math.max(
  0,
  stops.findIndex(stop => stop.era === root.dataset.era)
);
let position = stops[current].at;

// ── Era ────────────────────────────────────────────────────────────────────

function wear(index: number) {
  current = index;
  root.dataset.era = stops[index].era;
  scenery?.(stops[index].era, stops[index].era, 1);
  speak();
  root.dispatchEvent(new Event('erachange'));
}

/** Swap the site's own labels for the ones this era used. */
export function translate(page: HTMLElement, era: string) {
  for (const el of page.querySelectorAll<HTMLElement>('[data-word]'))
    el.textContent = el.getAttribute(`data-${era}`) ?? el.dataset.word!;
}

function speak() {
  const { era, name } = stops[current];
  translate(root, era);
  for (const link of links)
    link.dataset.stop === era
      ? link.setAttribute('aria-current', 'true')
      : link.removeAttribute('aria-current');
  marker.setAttribute('aria-valuenow', era);
  marker.setAttribute('aria-valuetext', `${era}, ${name}`);
}

/** The address says which era is showing, and links carry it to the next page. */
function remember(asNewStep = false) {
  const { era } = stops[current];
  const url = new URL(location.href);
  if (current === last) url.searchParams.delete('era');
  else url.searchParams.set('era', era);
  // Inside the world the years are one place, and Back is the way out of it.
  const step = asNewStep && root.dataset.room !== 'world';
  if (url.href !== location.href)
    history[step ? 'pushState' : 'replaceState'](history.state, '', url);
  try {
    sessionStorage.setItem('era', era);
  } catch {}
}

/** Eras differ in length, so hold on to the words being read, not the pixel offset. */
function holdPlace() {
  if (scrollY < 4) return () => scrollTo(0, 0);
  const eye = innerHeight * 0.35;
  let held: Element | undefined;
  let nearest = Infinity;
  for (const el of document.querySelectorAll('main :is(h1, h2, h3, p, li, pre, figure)')) {
    const { top, bottom, height } = el.getBoundingClientRect();
    if (!height) continue;
    const distance = top > eye ? top - eye : bottom < eye ? eye - bottom : 0;
    // Later matches are nested deeper, so they are the more exact place.
    if (distance <= nearest) [held, nearest] = [el, distance];
  }
  if (!held) return () => {};
  const before = held.getBoundingClientRect();
  const into = clamp((eye - before.top) / before.height);
  const offset = before.top + into * before.height;
  return () => {
    const after = held.getBoundingClientRect();
    scrollBy(0, after.top + into * after.height - offset);
  };
}

function change(index: number) {
  const restore = holdPlace();
  wear(index);
  restore();
}

// ── Seam ───────────────────────────────────────────────────────────────────

/** Two eras on screen at once. `seam` runs from 0, all older, to 1, all newer. */
interface Trip {
  older: number;
  newer: number;
  from: number;
  seam: number;
  scroll: number;
  transition?: ViewTransition;
  cuts?: Animation[];
}
let trip: Trip | undefined;

const CUT = 1000;
const HIDDEN_LEFT = 'inset(0 0 0 100%)';
const HIDDEN_RIGHT = 'inset(0 100% 0 0)';
const WHOLE = 'inset(0 0 0 0)';

// The transition shows a still of the old page, so scrolling under it would tear.
const holdStill = (event: Event) => event.preventDefault();

function depart(to: number) {
  const from = current;
  const scroll = scrollY;
  if (scenery) {
    const [older, newer] = [Math.min(from, to), Math.max(from, to)];
    trip = { older, newer, from, seam: from > to ? 1 : 0, scroll, cuts: [] };
    root.toggleAttribute('data-travelling', true);
    change(to);
    return slide(trip.seam);
  }
  const transition = document.startViewTransition(() => change(to));
  const mine: Trip = (trip = {
    older: Math.min(from, to),
    newer: Math.max(from, to),
    from,
    seam: from > to ? 1 : 0,
    scroll,
    transition,
  });
  root.toggleAttribute('data-travelling', true);
  addEventListener('wheel', holdStill, { passive: false });

  transition.ready.then(
    () => {
      if (trip !== mine) return;
      const newer = to > from ? 'new' : 'old';
      const older = to > from ? 'old' : 'new';
      const cut = (which: string, name: string, clipPath: string[]) => {
        const animation = root.animate(
          { clipPath },
          { duration: CUT, fill: 'both', pseudoElement: `::view-transition-${which}(${name})` }
        );
        animation.pause();
        return animation;
      };
      mine.cuts = ['root', 'strip'].flatMap(name => [
        cut(older, name, [WHOLE, HIDDEN_LEFT]),
        cut(newer, name, [HIDDEN_RIGHT, WHOLE]),
      ]);
      slide(mine.seam);
    },
    () => {
      if (trip === mine) arrive(to);
    }
  );
  transition.finished.catch(() => {});
}

function slide(seam: number) {
  trip!.seam = seam;
  for (const cut of trip!.cuts!) cut.currentTime = seam * CUT;
  scenery?.(stops[trip!.newer].era, stops[trip!.older].era, seam);
  seamLine.style.transform = `translateX(${seam * innerWidth}px)`;
}

function arrive(index: number) {
  const { from, scroll, transition, cuts } = trip!;
  trip = undefined;
  if (index !== current) {
    wear(index);
    if (index === from) scrollTo(0, scroll);
  }
  transition?.skipTransition();
  scenery?.(stops[current].era, stops[current].era, 1);
  cuts?.forEach(cut => cut.cancel());
  root.removeAttribute('data-travelling');
  removeEventListener('wheel', holdStill);
}

// ── Motion ─────────────────────────────────────────────────────────────────

/** What the hand asks for: one era, or a cut between `older` and the one after it. */
type Wish = { rest: number } | { older: number; seam: number };
let wish: Wish = { rest: current };

/** A move with a fixed length, once the hand has let go. */
interface Ride {
  to: number;
  ms: number;
  start?: number;
  /** How much of the way to go. Less than all of it leaves the page half open. */
  far: number;
  position: number;
  seam: number;
  done?: () => void;
}
let ride: Ride | undefined;

function put(p: number) {
  position = clamp(p, stops[0].at, stops[last].at);
  marker.style.setProperty('--at', String(position));
  readout.style.setProperty('--at', String(position));
}

let frame = 0;
let then = 0;
function run() {
  if (frame) return;
  then = performance.now();
  frame = requestAnimationFrame(tick);
}
function tick(now: number) {
  const lapse = Math.min(50, now - then);
  then = now;
  const busy = ride ? riding(now) : chase(lapse);
  frame = busy ? requestAnimationFrame(tick) : 0;
}
/** For scenery with a loop of its own: the marker first, or the cut is a frame behind the line. */
export function moveMarker(now: number) {
  if (!frame) return;
  cancelAnimationFrame(frame);
  tick(now);
}

/** Bring the page in line with the hand. The seam closes on it, never jumps. */
function chase(lapse: number): boolean {
  if (!canCut()) {
    const index = 'seam' in wish ? wish.older + Math.round(wish.seam) : wish.rest;
    if (index !== current) change(index);
    return false;
  }
  if (!trip) {
    if ('rest' in wish) {
      if (wish.rest === current) return false;
      depart(wish.rest);
    } else {
      const { older } = wish;
      const near = current <= older ? older : older + 1;
      depart(current === near ? older * 2 + 1 - near : near);
    }
    return true;
  }
  if (!trip.cuts) return true; // Still taking the pictures.

  const { older, newer, seam } = trip;
  const same = 'seam' in wish && wish.older === older && newer === older + 1;
  const toward = 'seam' in wish ? wish.older + 0.5 : wish.rest;
  const goal =
    same && 'seam' in wish
      ? wish.seam
      : toward >= newer
        ? 1
        : toward <= older
          ? 0
          : seam > 0.5
            ? 1
            : 0;
  // Close most of the gap at once, then finish at a steady pace instead of trailing off.
  const gap = goal - seam;
  const step = Math.max(Math.abs(gap) * (1 - Math.exp(-lapse / 50)), lapse / (same ? 420 : 240));
  const there = step >= Math.abs(gap);
  slide(there ? goal : seam + Math.sign(gap) * step);
  if (there && !same) arrive(goal ? newer : older);
  return !(there && same);
}

const glideOut = (t: number) => 1 - (1 - t) ** 3;

function riding(now: number): boolean {
  const { to, ms, far, position: from, seam, done } = ride!;
  if (trip && !trip.cuts) return true;
  ride!.start ??= now;
  const t = clamp((now - ride!.start) / ms);
  const eased = (ms > 600 ? inOut : glideOut)(t) * far;
  put(mix(from, stops[to].at, eased));
  // Half open, the cut is at the marker, as it is under a hand.
  if (trip) slide(far < 1 ? cutAt(position) : mix(seam, to >= trip.newer ? 1 : 0, eased));
  if (t < 1) return true;
  if (far < 1) {
    ride = undefined;
    return false;
  }
  if (trip) arrive(to);
  else if (current !== to) change(to);
  ride = undefined;
  wish = { rest: to };
  done?.();
  return false;
}

interface Going {
  ms?: number;
  /** Going back with the browser's button undoes it. Dragging would leave a trail of steps. */
  asNewStep?: boolean;
}
/** Go to one era in a single cut, however many lie in between. */
export function travel(index: number, { ms = 1000, asNewStep }: Going = {}) {
  stopTeasing();
  demo = undefined;
  glide(index, ms, asNewStep);
}
let explained = false;
function glide(index: number, ms: number, asNewStep?: boolean) {
  const to = clamp(index, 0, last);
  if (trip && to !== trip.older && to !== trip.newer) arrive(current);
  const done = () => {
    remember(asNewStep);
    // The marker reads out its own value. A year picked anywhere else is silent without this.
    if (asNewStep) status.textContent = `Now showing ${label(to)}`;
    if (to < last && !explained) {
      explained = true;
      say(captions ? caption(to) : `${label(to)}, with today's words`);
      hush(4000);
    } else hush();
  };
  wish = { rest: to };
  say(caption(to));
  if (!canCut()) {
    if (to !== current) change(to);
    put(stops[to].at);
    return done();
  }
  if (!trip && to !== current) depart(to);
  ride = { to, ms, far: 1, position, seam: trip?.seam ?? (to > current ? 0 : 1), done };
  run();
}

// ── Readout ────────────────────────────────────────────────────────────────

let quiet = 0;
export function say(text: string, at = position) {
  clearTimeout(quiet);
  readout.textContent = text;
  readout.style.setProperty('--at', String(at));
  readout.toggleAttribute('data-on', true);
}
export function hush(ms = 1200) {
  clearTimeout(quiet);
  quiet = window.setTimeout(() => readout.removeAttribute('data-on'), ms);
}

const label = (index: number) => `${stops[index].era} · ${stops[index].name}`;
const caption = (index: number) => {
  const { era } = stops[index];
  return captions ? `${era} · ${captions[era]}` : label(index);
};

/** The year at a point on the axis, as a fraction. */
function yearAt(p: number) {
  const i = clamp(
    knots.findIndex(([, x]) => p <= x),
    1,
    knots.length - 1
  );
  const [y0, x0] = knots[i - 1];
  const [y1, x1] = knots[i];
  return mix(y0, y1, clamp((p - x0) / (x1 - x0)));
}
/** The line can end in the middle of a year, and that is the last one. */
const lastYear = Math.ceil(knots.at(-1)![0]) - 1;
const firstYear = knots[0][0];

function monthAt(p: number) {
  const month = Math.min(digits.length - 1, Math.floor((yearAt(p) - firstYear) * 12));
  const n = parseInt(digits[month], 32);
  const name = new Date(Date.UTC(firstYear, month)).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${name}: ${n} active ${n === 1 ? 'day' : 'days'}`;
}

// ── The marker ─────────────────────────────────────────────────────────────

const along = (event: PointerEvent) => {
  const { left, width } = plot.getBoundingClientRect();
  return (event.clientX - left) / width;
};
const nearestTo = (p: number) =>
  stops.reduce(
    (best, { at }, i) => (Math.abs(at - p) < Math.abs(stops[best].at - p) ? i : best),
    0
  );

/** Close to a stop the page is whole. Anywhere else the cut is at the marker. */
const REST = 0.13;
function wishAt(p: number): Wish {
  const room = (p - stops[0].at) / (stops[1].at - stops[0].at);
  const older = Math.min(last - 1, Math.floor(room));
  const into = room - older;
  if (into < REST) return { rest: older };
  if (into > 1 - REST) return { rest: older + 1 };
  return { older, seam: cutAt(p) };
}
/** Where the marker is, as a part of the window. */
function cutAt(p: number) {
  const { left, width } = plot.getBoundingClientRect();
  return (left + p * width) / innerWidth;
}

function pullTo(p: number) {
  ride = undefined;
  put(p);
  wish = wishAt(position);
  say(
    'rest' in wish ? caption(wish.rest) : String(Math.min(lastYear, Math.floor(yearAt(position))))
  );
  run();
}

let grip: { id: number; offset: number; x: number; moved: boolean; onMarker: boolean } | undefined;

function grab(event: PointerEvent) {
  if (event.button || (event.target as Element).closest('a')) return;
  stopTeasing();
  demo = undefined;
  const onMarker = marker.contains(event.target as Node);
  grip = {
    id: event.pointerId,
    offset: onMarker ? position - along(event) : 0,
    x: event.clientX,
    moved: false,
    onMarker,
  };
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
  root.toggleAttribute('data-dragging', true);
  warm();
}

function drag(event: PointerEvent) {
  if (event.pointerId !== grip?.id) return;
  if (!grip.moved && Math.abs(event.clientX - grip.x) < 3) return;
  grip.moved = true;
  pullTo(along(event) + grip.offset);
}

function drop(event: PointerEvent) {
  if (event.pointerId !== grip?.id) return;
  const { moved, onMarker } = grip;
  grip = undefined;
  root.removeAttribute('data-dragging');
  if (moved) travel(nearestTo(position), { ms: 380 });
  else if (!onMarker && event.type === 'pointerup')
    travel(nearestTo(along(event)), { asNewStep: true });
}

for (const el of [strip, marker]) {
  el.addEventListener('pointerdown', grab);
  el.addEventListener('pointerenter', warm);
}
addEventListener('pointermove', drag);
addEventListener('pointerup', drop);
addEventListener('pointercancel', drop);

strip.addEventListener('pointermove', event => {
  if (grip || trip || event.pointerType === 'touch') return;
  const p = along(event);
  if (p < 0 || p > 1) return hush(0);
  say(monthAt(p), p);
});
strip.addEventListener('pointerleave', () => grip || trip || hush(0));

marker.addEventListener('focus', warm);
marker.addEventListener('keydown', event => {
  const here = tugged ? last : 'rest' in wish ? wish.rest : current;
  const target = {
    ArrowLeft: here - 1,
    ArrowDown: here - 1,
    ArrowRight: here + 1,
    ArrowUp: here + 1,
    Home: 0,
    End: last,
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  travel(target);
});

links.forEach((link, index) =>
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    travel(index, { asNewStep: true });
  })
);

// While pages change places a press lands on whatever is behind, also one on a year.
addEventListener('click', event => {
  if (event.target !== root && event.target !== document.body) return;
  const { clientX: x, clientY: y } = event;
  const index = links.findIndex(link => {
    const { left, right, top, bottom } = link.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  });
  if (index >= 0) travel(index, { asNewStep: true });
});

// ── Swiping the page ───────────────────────────────────────────────────────

/** The browser's own back gesture starts at the edge. */
const EDGE = 24;
let swipe: { id: number; x: number; y: number; at: number; older?: number } | undefined;

const scrollsSideways = (el: Element | null): boolean =>
  !!el &&
  el !== document.body &&
  ((el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) ||
    scrollsSideways(el.parentElement));

addEventListener('pointerdown', event => {
  let el = event.target as Element;
  if (trip && trip === demo && !el.closest('aside')) {
    leaveDemo();
    // While pages change places, everything a finger lands on is the root.
    el = document.elementFromPoint(event.clientX, event.clientY) ?? el;
  }
  if (event.pointerType !== 'touch' || root.hasAttribute('data-zoomed')) return;
  // A second finger before the page moves means a pinch. After that it changes nothing.
  if (!event.isPrimary) {
    if (swipe?.older === undefined) swipe = undefined;
    return;
  }
  // Not every page is as wide as the screen. Next to it there is only the body.
  const isOnPage = el === root || el === document.body || el.closest('.page');
  if (grip || ride || trip || !canCut() || !isOnPage) return;
  if (event.clientX < EDGE || event.clientX > innerWidth - EDGE || scrollsSideways(el)) return;
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
});
addEventListener('pointermove', event => {
  if (event.pointerId !== swipe?.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  if (swipe.older === undefined) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (swipe = undefined);
    if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    const older = dx < 0 ? current - 1 : current;
    if (older < 0 || older >= last) return void (swipe = undefined);
    swipe.older = older;
    stopTeasing();
    warm();
  }
  const { older } = swipe;
  wish = { older, seam: event.clientX / innerWidth };
  put(mix(stops[older].at, stops[older + 1].at, trip?.seam ?? (dx < 0 ? 1 : 0)));
  say(caption(dx < 0 ? older : older + 1));
  run();
});
const release = (event: PointerEvent) => {
  if (event.pointerId !== swipe?.id) return;
  const { older, x, at } = swipe;
  swipe = undefined;
  if (older === undefined) return;
  const dx = event.clientX - x;
  const from = trip?.from ?? current;
  const quick = Math.abs(dx) / (event.timeStamp - at) > 0.45;
  const through = event.type === 'pointerup' && (quick || Math.abs(dx) > innerWidth * 0.3);
  // Turning back before letting go means staying.
  const forward = from === older ? dx > 0 : dx < 0;
  travel(through && forward ? older * 2 + 1 - from : from, { ms: 320 });
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

visualViewport?.addEventListener('resize', () =>
  root.toggleAttribute('data-zoomed', visualViewport!.scale > 1.01)
);

// ── Loading ────────────────────────────────────────────────────────────────

/** Fetch the graphics these stylesheets are going to ask for. */
function fetchGraphics(sheets: Iterable<CSSStyleSheet>) {
  const urls = new Set<string>();
  const visit = (rules: CSSRuleList, base: string) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule)
        for (const [, url] of rule.style.cssText.matchAll(/url\(["']?([^"')]+)["']?\)/g))
          if (!/^(data:|#)/.test(url)) urls.add(new URL(url, base).href);
      if ('cssRules' in rule) visit(rule.cssRules as CSSRuleList, base);
    }
  };
  for (const sheet of sheets) {
    try {
      visit(sheet.cssRules, sheet.href ?? location.href);
    } catch {}
  }
  for (const url of urls) new Image().src = url;
}

let warmed = false;
/** Get every other era ready once someone reaches for them. */
function warm() {
  if (warmed) return;
  warmed = true;
  dressUp();
  fetchGraphics(document.styleSheets);
  for (const figure of document.querySelectorAll<HTMLElement>('[style*="--gif"]'))
    new Image().src = urlIn(figure.style.getPropertyValue('--gif'));
}

/** Only the era on screen holds up the first paint. The other stylesheets wait here. */
function dressUp() {
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[data-skin]'))
    link.media = 'all';
}

addEventListener('popstate', () => {
  const era = new URLSearchParams(location.search).get('era');
  const index = stops.findIndex(stop => stop.era === era);
  const to = index < 0 ? last : index;
  if (to !== current || trip) travel(to);
});
// A page brought back whole is as it was left. Links from it should agree.
addEventListener('pageshow', event => event.persisted && remember());

// ── First visit ────────────────────────────────────────────────────────────

let teasing = 0;
let tugged = false;
/** The first visit's demo, until it has closed or someone makes it their own. */
let demo: Trip | undefined;
let known = false;
/** Whatever cancels the nudge also puts the page back, so it can never stay half open. */
export function stopTeasing() {
  clearTimeout(teasing);
  teasing = 0;
  if (tugged) {
    tugged = false;
    glide(last, 380);
  }
  if (known) return;
  known = true;
  removeEventListener('scroll', scrolledPast);
  try {
    sessionStorage.setItem('teased', '1');
  } catch {}
}

/**
 * Under the demo the page already is the other one. Put 2026 back at once, so a tap or a
 * swipe meets the page it was aimed at.
 */
function leaveDemo() {
  clearTimeout(teasing);
  teasing = 0;
  tugged = false;
  ride = undefined;
  arrive(last);
  wish = { rest: last };
  put(stops[last].at);
  hush();
}
function scrolledPast() {
  stopTeasing();
  hush(0);
}
/** Someone with something to do on this page doesn't want it pulled away from under them. */
addEventListener('click', event => {
  if (!teasing || !(event.target as Element).closest('.page')) return;
  stopTeasing();
  hush(3500);
});
/** The year the page opens onto by itself. */
const SHOWN = '2015' satisfies EraId;
/** Once, say what the marker does, then show it: the page opens onto that year and closes again. */
function tease() {
  let seen = true;
  try {
    seen = !!sessionStorage.getItem('teased');
  } catch {}
  if (seen || !canCut() || current !== last || document.body.dataset.page !== 'home') return;
  const to = stops.findIndex(stop => stop.era === SHOWN);
  const hint = matchMedia('(pointer: coarse)').matches
    ? 'Swipe to go back in time'
    : `Drag me to see this site in ${SHOWN}`;
  addEventListener('scroll', scrolledPast, { once: true });
  teasing = window.setTimeout(() => {
    say(hint);
    teasing = window.setTimeout(() => {
      stopTeasing();
      dressUp();
      const skin = document.querySelector<HTMLLinkElement>(`[data-skin="${SHOWN}"]`);
      if (skin?.sheet) fetchGraphics([skin.sheet]);
      tugged = true;
      depart(to);
      demo = trip;
      ride = { to, ms: 1100, far: 0.74, position, seam: 1 };
      run();
      teasing = window.setTimeout(() => {
        tugged = false;
        glide(last, 900);
        say(hint);
        teasing = window.setTimeout(() => {
          teasing = 0;
          hush(3500);
        }, 1500);
      }, 2100);
    }, 2200);
  }, 1000);
}

if (document.readyState === 'complete') dressUp();
else addEventListener('load', dressUp);
speak();
put(position);
remember();
tease();
