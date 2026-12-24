/** Keys, thumbs and the mouse, all turned into the same few wishes. */
import type { Hero, Input } from './hero';

const TAP = 220;
/** How far a thumb goes before it means up or down. */
const SWIPE = 26;
/** Seconds after a tap in which he holds on to a photo: around the top of that jump. */
const GRIP = [0.3, 0.55] as const;
/** A click is a jump. Held for longer, the mouse is a place to be. */
const MEANT = 0.15;

export interface Hands extends Input {
  /** The last time any of it was used, for whoever is waiting. */
  used: number;
  /** What was used last, for whoever explains it. */
  kind: 'keys' | 'mouse' | 'thumbs';
  /** For when he is busy. A key held down still counts as held afterwards. */
  still(): void;
  tick(dt: number): void;
}

interface Finger {
  x: number;
  y: number;
  /** The mouse points at the page, so this stays put when the page moves under it. */
  aim: number;
  startX: number;
  startY: number;
  at: number;
  held: number;
  /** Only the first finger runs. The others jump. */
  runs: boolean;
  /** -1 for up, 1 for down, as last asked. */
  way: number;
  acted: boolean;
}

export function readHands(hero: Hero, pad: HTMLElement | undefined, signal: AbortSignal): Hands {
  const keys = new Set<string>();
  const fingers = new Map<number, Finger>();
  let hold = 0;
  let tapped = Infinity;
  let again = 0;
  const strip = document.querySelector('.strip')!;
  const hands: Hands = {
    run: 0,
    up: false,
    down: false,
    dive: Infinity,
    jump: false,
    pressed: Infinity,
    high: 0,
    used: 0,
    kind: pad ? 'thumbs' : 'keys',
    still() {
      hands.run = 0;
      hands.jump = hands.up = hands.down = false;
      hands.pressed = hands.dive = Infinity;
    },
    tick(dt) {
      hands.pressed += dt;
      hands.high = 0;
      hands.dive += dt;
      hold = Math.max(0, hold - dt);
      tapped += dt;
      again = Math.max(0, again - dt);
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      hands.run = Number(right) - Number(left);
      hands.up = keys.has('ArrowUp') || keys.has('KeyW');
      hands.jump = hands.up || keys.has('Space') || hold > 0;
      let down = keys.has('ArrowDown') || keys.has('KeyS');
      for (const finger of fingers.values()) {
        finger.held += dt;
        if (!finger.runs) hands.jump = true;
        else if (pad) {
          if (finger.way > 0) down = true;
          else hands.run = finger.x < innerWidth / 2 ? -1 : 1;
          if (finger.way < 0) hands.up = hands.jump = true;
        } else down = point(finger) || down;
      }
      // A thumb that only taps gets up a wall of photos too, one jump at a time.
      if (!hands.run && !down && tapped > GRIP[0] && tapped < GRIP[1]) hands.up = true;
      if (down && !hands.down) hands.dive = 0;
      hands.down = down;
      if (hands.run || hands.jump || down) hands.used = performance.now();
    },
  };
  const jump = () => {
    hands.pressed = 0;
    hands.used = performance.now();
  };

  /** He goes where the mouse is: along, up to it, or straight down through whatever is between. */
  function point(finger: Finger) {
    const bottom = strip.getBoundingClientRect().top;
    // Near the edge of the window it means further on.
    if (finger.y < bottom * 0.15 || finger.y > bottom * 0.8) finger.aim = finger.y + scrollY;
    const across = finger.x - hero.x;
    const drop = finger.aim - hero.y;
    hands.run = Math.abs(across) < 10 ? 0 : Math.sign(across);
    if (finger.held < MEANT) return false;
    // On the hills he is where he should be, unless it is really something up there.
    if (drop < (hero.ledge || hero.mode !== 'ground' ? -26 : -110) && Math.abs(across) < 70) {
      finger.acted = hands.up = hands.jump = true;
      hands.high = 12 - drop;
      if (hero.mode === 'ground' && !again) {
        jump();
        again = 0.5;
      }
    }
    const down = drop > 14 && Math.abs(across) < (hands.down ? 60 : 24);
    if (down) finger.acted = true;
    return down;
  }

  const mine = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return false;
    const target = event.target as Element;
    if (target.closest?.('.marker, input, textarea')) return false;
    if (event.code === 'Space') return !target.closest?.('a, button, summary');
    return /^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(event.code);
  };
  addEventListener(
    'keydown',
    event => {
      if (!mine(event)) return;
      event.preventDefault();
      if (keys.has(event.code)) return;
      // Its first press may have come before the door was open. Then a repeat is news.
      keys.add(event.code);
      hands.kind = 'keys';
      if (event.repeat) return;
      const up = event.code === 'ArrowUp' || event.code === 'KeyW';
      if (event.code === 'Space' || (up && hero.mode !== 'climb')) jump();
      if (event.code === 'ArrowDown' || event.code === 'KeyS') hands.dive = 0;
    },
    { signal }
  );
  addEventListener('keyup', event => void keys.delete(event.code), { signal });
  addEventListener(
    'blur',
    () => {
      keys.clear();
      fingers.clear();
    },
    { signal }
  );

  const free = (event: Event) =>
    !(event.target as Element).closest?.('a, button, summary, aside, input');
  const surface: HTMLElement | Window = pad ?? window;
  surface.addEventListener(
    'pointerdown',
    e => {
      const event = e as PointerEvent;
      if (event.button || !free(event)) return;
      hands.kind = pad ? 'thumbs' : 'mouse';
      const runs = ![...fingers.values()].some(finger => finger.runs);
      if (!runs) jump();
      fingers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        aim: event.clientY + scrollY,
        startX: event.clientX,
        startY: event.clientY,
        at: event.timeStamp,
        held: 0,
        runs,
        way: 0,
        acted: false,
      });
    },
    { signal }
  );
  addEventListener(
    'pointermove',
    event => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      finger.x = event.clientX;
      finger.y = event.clientY;
      finger.aim = event.clientY + scrollY;
      if (!pad || !finger.runs) return;
      const fallen = finger.y - finger.startY;
      if (Math.abs(fallen) < SWIPE) return;
      const way = Math.sign(fallen);
      // The start follows, so the thumb can change its mind without letting go.
      finger.startY = finger.y - way * SWIPE;
      finger.acted = true;
      if (finger.way === way) return;
      finger.way = way;
      if (way > 0) hands.dive = 0;
      else if (hero.mode !== 'climb') jump();
    },
    { signal }
  );
  const let_go = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    fingers.delete(event.pointerId);
    const moved = Math.hypot(finger.x - finger.startX, finger.y - finger.startY);
    if (finger.way < 0) hold = 0.15;
    if (!finger.runs || finger.acted || event.type !== 'pointerup') return;
    if (event.timeStamp - finger.at > TAP || moved > 14) return;
    jump();
    hold = 0.3;
    if (pad) tapped = 0;
  };
  addEventListener('pointerup', let_go, { signal });
  addEventListener('pointercancel', let_go, { signal });
  // Holding the mouse to run would otherwise select the page.
  if (!pad)
    addEventListener('mousedown', event => free(event) && event.preventDefault(), { signal });
  else pad.addEventListener('contextmenu', event => event.preventDefault(), { signal });
  return hands;
}
