/**
 * "Zoom out", from the page to whoever is behind it, and to whoever is behind that. It ends
 * where it began, on the page, with the picture on it.
 */
import type { Room } from '.';
import { clamp, inOut } from '../lib/math';
import { openView, PLACES } from './2026/view';

const style = /* css */ `
/* Over the time strip, which is in the picture. */
html .stage {
  z-index: 21;
}
html .leave {
  z-index: 22;
}
.stage canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: zoom-out;
}
.stage :is(button, .hint) {
  position: absolute;
  bottom: max(1.5rem, env(safe-area-inset-bottom));
  left: 50%;
  translate: -50%;
  padding: 0.625rem 1.25rem;
  border: 0;
  border-radius: 0.625rem;
  background: #fff;
  color: #111;
  font: inherit;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.stage .hint {
  background: #000c;
  color: #fff;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.6s;
}
.stage .hint[data-on] {
  opacity: 1;
}
`;

/** What is read out on arrival, and how many seconds to stay before going on. */
const places: [said: string, stay: number][] = [
  ['The page again, with the same picture on it.', 0],
  [
    'The page is on a screen, on the desk of a man in a grey beanie. He turns round, shrugs and says: don’t look at me, ask him. He points further out.',
    3.9,
  ],
  [
    'That room is one of many screens on a wall. The same man watches them all with a headset on, and waves without looking: one sec. A sign counts the days without “you’re absolutely right”. It says 0.',
    3.1,
  ],
  [
    'That wall is on the only screen in a quiet room. In the chair sits a French bulldog with the headset on. A note says: gone outside, ask Indy. Through the window, someone rides off over a hill on a horse.',
    4.4,
  ],
];
/** Left alone, it takes this many seconds from one to the next. */
const RIDE = 2.7;
/** Hands off for this many seconds, and it goes on by itself. */
const IDLE = 1.4;

const OUT = new Set(['ArrowDown', 'ArrowRight', 'PageDown', '-', '_']);
const IN = new Set(['ArrowUp', 'ArrowLeft', 'PageUp', '+', '=']);
/** 1 for a key that zooms out, -1 for one that zooms in. */
const wayOf = ({ key, metaKey, ctrlKey, altKey }: KeyboardEvent) =>
  metaKey || ctrlKey || altKey ? 0 : OUT.has(key) ? 1 : IN.has(key) ? -1 : 0;

const placeOf = (n: number) => ((n % PLACES) + PLACES) % PLACES;
const clock = () => performance.now() / 1000;

export async function enter({ era, stage, signal, calm, leave }: Room) {
  const root = document.documentElement;
  const strip = document.querySelector<HTMLElement>('aside')!;
  strip.inert = true;
  signal.addEventListener('abort', () => (strip.inert = false));
  // The page below listens for clicks too, and these are not for it.
  stage.addEventListener('click', event => event.stopPropagation());

  const sheet = document.createElement('style');
  sheet.textContent = style;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const voice = document.createElement('p');
  voice.className = 'spoken';
  voice.setAttribute('aria-live', 'polite');

  // Straight from the address bar, the page may not look like itself yet.
  await document.fonts.ready;
  signal.throwIfAborted();

  const ctx = canvas.getContext('2d', { alpha: false })!;
  let view = openView();
  /** Where the page is scrolled to when it has the picture in view. */
  function best() {
    const { frame, height } = view.page;
    const clear = document.querySelector('.strip')!.getBoundingClientRect().top;
    if (frame.y >= scrollY && frame.y + frame.h <= scrollY + clear) return scrollY;
    return Math.round(clamp(frame.y + (frame.h - clear) / 2, 0, height - view.h));
  }
  let scroll = scrollY;
  let goal = best();

  /** How far out. Whole numbers are places, and 4 is 0 again. */
  let far = 0;
  function draw(now: number) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    view.show(ctx, placeOf(far), scroll, now);
  }
  function fit() {
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
  }
  fit();

  let at = 0;
  function arrive(place: number, since: number) {
    if (place === at) return;
    view.visit(at);
    view.visit(place, since);
    at = place;
    voice.textContent = places[place][0];
  }
  signal.addEventListener('abort', () => view.visit(at));

  /** The page itself takes over from the drawing of it. */
  function land() {
    const top = scroll;
    const put = () => scrollTo({ top, behavior: 'instant' });
    put();
    // Going back in history, the browser would like to scroll as well.
    addEventListener('popstate', () => (put(), requestAnimationFrame(put)), { once: true });
    leave();
  }

  // Everything is drawn before it is shown, or the page would blink.
  const still = clock();
  draw(still);
  stage.append(sheet, canvas, voice);
  if (calm) step();
  else drive();

  /** One place at a time, and nothing moves by itself. */
  function step() {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Zoom out';
    stage.append(button);
    function go(by: number) {
      const before = document.createElement('canvas');
      before.width = canvas.width;
      before.height = canvas.height;
      before.getContext('2d')!.drawImage(canvas, 0, 0);
      far = placeOf(far + by);
      if (!far) {
        scroll = goal;
        return land();
      }
      // As if they had already turned round.
      arrive(far, still - 1.5);
      draw(still);
      canvas.after(before);
      const gone = () => before.remove();
      before.animate({ opacity: [1, 0] }, 250).finished.then(gone, gone);
    }
    button.addEventListener('click', () => go(1));
    const keys = (event: KeyboardEvent) => {
      const way = wayOf(event);
      if (!way) return;
      event.preventDefault();
      go(way);
    };
    addEventListener('keydown', keys, { signal });
    const resize = () => {
      view = openView();
      goal = best();
      fit();
      view.visit(at, still - 1.5);
      draw(still);
    };
    addEventListener('resize', resize, { signal });
    go(1);
  }

  function drive() {
    const hint = document.createElement('p');
    hint.className = 'hint';
    const isTouch = matchMedia('(hover: none)').matches;
    hint.textContent = isTouch ? 'pinch or drag to zoom' : 'scroll to zoom';
    stage.append(hint);
    const start = clock();

    /** On its own: from here to there, and then a pause. */
    let ride: { from: number; to: number; t: number; long: number } | undefined;
    let stay = 0;
    let rest = 0;
    let way = 1;
    /** What a hand has asked for and hasn't got yet: how many times smaller, as a logarithm. */
    let asked = 0;
    // Straight from the address bar, there is a page to look at first.
    let idle = history.state ? IDLE : 0;
    const held = new Map<string, number>();

    function push(by: number) {
      if (!by) return;
      asked = clamp(asked + by, -2.5, 2.5);
      way = Math.sign(by);
      idle = stay = 0;
      ride = undefined;
      hint.hidden = true;
    }
    /** As much smaller as asked, through as many places as that takes. */
    function travel(by: number) {
      let left = Math.abs(by);
      while (left > 1e-6) {
        const level = by > 0 ? Math.floor(far) : Math.ceil(far) - 1;
        const next = by > 0 ? level + 1 : level;
        const size = Math.log(view.ratio(placeOf(level), goal));
        const room = Math.abs(next - far) * size;
        far = left < room ? far + (Math.sign(by) * left) / size : next;
        left -= Math.min(left, room);
      }
    }
    function go() {
      const to = way > 0 ? Math.floor(far) + 1 : Math.ceil(far) - 1;
      ride = { from: far, to, t: 0, long: RIDE * Math.max(0.35, Math.abs(to - far)) };
      stay = 0;
    }

    let last = start;
    let frame = 0;
    /** True once they are back on the page. */
    function move(dt: number) {
      for (const by of held.values()) push(by * dt * 1.5);
      // Into the page there is only one way, and that is through its picture. So that comes into view first.
      const isInward = asked ? asked < 0 : way < 0;
      if (!placeOf(far) && isInward && scroll !== goal) {
        scroll += (goal - scroll) * (1 - Math.exp(-dt * 9));
        if (Math.abs(scroll - goal) < 1) scroll = goal;
        return false;
      }
      if (Math.abs(asked) > 0.0005) {
        const by = asked * (1 - Math.exp(-dt * 9));
        asked -= by;
        travel(by);
        return false;
      }
      asked = 0;
      idle += dt;
      if (ride) {
        const { from, to, long } = ride;
        ride.t = Math.min(1, ride.t + dt / long);
        far = from + (to - from) * inOut(ride.t);
        if (ride.t < 1) return false;
        far = to;
        ride = undefined;
        rest = 0;
        stay = places[placeOf(far)][1];
        return !stay;
      }
      if (stay > 0) {
        // It never quite stands still.
        rest += dt;
        far = Math.round(far) + way * 0.022 * inOut(clamp(rest / 4));
        if ((stay -= dt) <= 0) go();
      } else if (idle > IDLE) go();
      return false;
    }
    function tick() {
      frame = requestAnimationFrame(tick);
      const now = clock();
      const isBack = move(Math.min(0.05, now - last));
      last = now;
      // By now the page they came from is a few pixels wide.
      if (placeOf(far) >= 3) scroll = goal;
      const near = Math.round(far);
      if (Math.abs(far - near) < 0.3) arrive(placeOf(near), now);
      hint.toggleAttribute('data-on', now - start > 3.4 && now - start < 9);
      draw(now);
      if (isBack) land();
    }

    signal.addEventListener('abort', () => {
      cancelAnimationFrame(frame);
      if (!placeOf(far) || root.dataset.era !== era) return;
      // Turned round on the way, the page fades in instead of cutting in.
      canvas.style.cssText = 'position:fixed;inset:0;z-index:21;pointer-events:none';
      document.body.append(canvas);
      const gone = () => canvas.remove();
      canvas
        .animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out' })
        .finished.then(gone, gone);
    });

    const resize = () => {
      view = openView();
      goal = best();
      fit();
      view.visit(at, clock());
    };
    addEventListener('resize', resize, { signal });
    const press = (event: KeyboardEvent) => {
      const by = wayOf(event);
      if (!by) return;
      event.preventDefault();
      if (!event.repeat) push(by * 0.12);
      held.set(event.key, by);
    };
    addEventListener('keydown', press, { signal });
    addEventListener('keyup', event => held.delete(event.key), { signal });
    addEventListener('blur', () => held.clear(), { signal });
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const line = event.deltaMode ? 16 : 1;
      // A pinch on a trackpad arrives as a wheel with this key, in smaller steps.
      push(event.deltaY * line * (event.ctrlKey ? 0.012 : 0.0022));
    };
    stage.addEventListener('wheel', wheel, { signal, passive: false });

    const fingers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = fingers.values();
      return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    let moved = 0;
    canvas.addEventListener('pointerdown', ({ pointerId, clientX: x, clientY: y }) => {
      canvas.setPointerCapture(pointerId);
      if (!fingers.size) moved = 0;
      fingers.set(pointerId, { x, y });
    });
    canvas.addEventListener('pointermove', ({ pointerId, clientX: x, clientY: y }) => {
      const finger = fingers.get(pointerId);
      if (!finger) return;
      const [up, before] = [finger.y - y, spread()];
      Object.assign(finger, { x, y });
      moved += Math.abs(up);
      if (before) push(Math.log(before / Math.max(1, spread())));
      // Half the window, and you are in the next room.
      else if (moved > 6)
        push((up / view.h) * 2 * Math.log(view.ratio(placeOf(Math.floor(far)), goal)));
    });
    canvas.addEventListener('pointerup', ({ pointerId }) => {
      // A tap: seen enough of this one.
      if (fingers.delete(pointerId) && moved <= 6 && stay > 0) go();
    });
    canvas.addEventListener('pointercancel', ({ pointerId }) => fingers.delete(pointerId));

    tick();
  }
}
