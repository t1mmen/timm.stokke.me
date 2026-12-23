/**
 * Through the i in "step inside". The doorway opens until it is the whole screen, and pushes
 * the page out of its way as it does. On the way out the word closes around the world again.
 */
import type { Room } from '..';
import type { World } from '../../world';
import { halfAngle } from '../../world/lens';
import { fromTheSky, type Way } from '../../world/play/arrive';

const root = document.documentElement;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

/** The picture in src/styles/2026.css: how much larger than the doorway, and half its height as a slope. */
const PICTURE = 1.14;
const SLOPE = Math.tan(0.6);

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where the doorway stands now. The stylesheet draws it, so this follows its measures. */
function doorway() {
  const slit = $('.door span');
  const { left, bottom } = slit.getBoundingClientRect();
  const style = getComputedStyle(slit);
  const em = parseFloat(style.fontSize);
  const open = Number(style.getPropertyValue('--open'));
  const floor = bottom - 0.215 * em;
  const box: Box = {
    left,
    top: floor - 1.75 * em * (0.32 + 0.68 * open),
    right: left + 1.2 * em * (0.133 + 0.867 * open),
    bottom: floor,
  };
  return { box, look: Number(style.getPropertyValue('--look')) };
}

const isHere = () => {
  if (root.dataset.era !== '2026') return false;
  const { top, bottom } = $('.door span').getBoundingClientRect();
  return top > 0 && bottom < innerHeight;
};

type Parting = ReturnType<typeof part>;
let parted: Parting | undefined;
function parting(...along: HTMLElement[]) {
  parted?.undo();
  return (parted = part(along));
}
/** Everything the doorway has to push aside. */
function part(along: HTMLElement[]) {
  const door = $('.door');
  const intro = $('.intro');
  const above = [$('.brand'), $('.menu'), intro, ...along];
  const below: HTMLElement[] = [];
  for (let next = door.nextElementSibling; next; next = next.nextElementSibling)
    if (next !== intro && next.getBoundingClientRect().top < innerHeight * 1.2)
      below.push(next as HTMLElement);
  const ceiling = intro.getBoundingClientRect().bottom;
  const ground = below[0]?.getBoundingClientRect().top ?? innerHeight;
  const light = document.createElement('div');
  light.style.cssText =
    'position:absolute;left:0;top:0;width:200px;height:60px;transform-origin:0 0;pointer-events:none;background:linear-gradient(#f0b860cc,#f0b86000);clip-path:polygon(20% 0,80% 0,100% 100%,0 100%)';
  // The ring around the word would hold on to what is leaving.
  door.style.outlineColor = 'transparent';
  // And a phone would zoom out, to go on showing the end of a word that is pushed off its screen.
  // Set on the body alone, this would go to the window, and the body would clip nothing.
  const clipped = [root, document.body];
  for (const el of clipped) el.style.overflow = 'clip';
  return {
    light,
    move(hole: Box, was: Box, far: number) {
      const wide = hole.right - hole.left;
      const long = (hole.bottom - hole.top) * 0.343;
      const up = Math.min(0, hole.top - 16 - ceiling);
      const down = Math.max(0, hole.bottom + Math.min(long, 90) - ground);
      for (const el of above) el.style.translate = `0 ${up}px`;
      for (const el of below) el.style.translate = `0 ${down}px`;
      door.style.setProperty('--left', `${hole.left - was.left}px`);
      door.style.setProperty('--right', `${hole.right - was.right}px`);
      light.style.transform = `translate(${hole.left - wide / 3}px,${hole.bottom}px) scale(${wide / 120},${long / 60})`;
      light.style.opacity = String(1 - far);
    },
    undo() {
      parted = undefined;
      light.remove();
      for (const el of [...clipped, ...above, ...below]) {
        el.style.overflow = el.style.translate = '';
        if (!el.getAttribute('style')) el.removeAttribute('style');
      }
      for (const name of ['--left', '--right', 'outline-color']) door.style.removeProperty(name);
      if (!door.getAttribute('style')) door.removeAttribute('style');
    },
  };
}

/** Stand `far` of the way through, 0…1, looking at `view`, which is the size of the screen. */
function stand(view: HTMLElement, page: Parting, far: number) {
  const { box, look } = doorway();
  const [W, H] = [innerWidth, innerHeight];
  const [wide, high] = [box.right - box.left, box.bottom - box.top];
  // Evenly, the way a door grows on you: each step makes it so many times larger.
  const grow = (from: number, to: number) => (from * (to / from) ** far - from) / (to - from);
  const [x, y] = [grow(wide, W), grow(high, H)];
  const hole: Box = {
    left: box.left * (1 - x),
    top: box.top * (1 - y),
    right: box.right + (W - box.right) * x,
    bottom: box.bottom + (H - box.bottom) * y,
  };
  // It starts as large as the picture in the doorway, so that one can become the other.
  const lens = Math.tan(halfAngle(W / H));
  const small = (high * PICTURE * lens) / SLOPE / H;
  const scale = small ** ((1 - far) ** 1.5);
  const turned = (1 - x) * look * -0.5 * (PICTURE - 1) * wide;
  const left = (hole.left + hole.right) / 2 + turned - (W / 2) * scale;
  const top = (hole.top + hole.bottom) / 2 - (H / 2) * scale;
  view.style.transform = `translate(${left}px,${top}px) scale(${scale})`;
  view.style.clipPath = `inset(${(hole.top - top) / scale}px ${W - (hole.right - left) / scale}px ${H - (hole.bottom - top) / scale}px ${(hole.left - left) / scale}px)`;
  page.move(hole, box, far);
}

const VIEW =
  'position:absolute;inset:0;width:100%;height:100%;transform-origin:0 0;will-change:transform,clip-path;';

/** How far through they are, also when they turn round half way. */
let far = 0;
/** Ends a closing that is still going on. */
let finish = () => {};

export function throughTheDoor(room: Room): Way {
  finish();
  far = 0;
  if (room.calm || !isHere()) return fromTheSky(room);
  return {
    wait() {},
    async open(world: World) {
      const view = world.engine.element;
      const { exit } = room;
      // It goes up with the menu, or the text would pass under it. It is back once they are in.
      const page = parting(exit);
      // Unless the word is already closing again, and has taken over.
      room.signal.addEventListener('abort', () => parted === page && page.undo());
      room.stage.prepend(page.light);
      view.style.cssText = `${VIEW}opacity:0`;
      // If the way out isn't there yet, this is no moment to appear.
      exit.style.animationPlayState = 'paused';
      let gone = 0;
      await new Promise<void>(done =>
        world.onFrame(({ lapse }) => {
          if (gone >= 1) return;
          gone = Math.min(1, gone + lapse / 1.05);
          far = gone * gone * (3 - 2 * gone);
          stand(view, page, far);
          view.style.opacity = String(Math.min(1, gone * 5));
          if (gone === 1) done();
        })
      );
      view.removeAttribute('style');
      page.undo();
    },
  };
}

/** The last picture of the world goes back into the word. False when the word isn't there to take it. */
export function backThroughTheDoor(still: HTMLElement): boolean {
  if (!isHere()) return false;
  const page = parting();
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:5;overflow:clip;pointer-events:none';
  box.setAttribute('aria-hidden', 'true');
  still.style.cssText = VIEW;
  box.append(page.light, still);
  document.body.append(box);
  const from = far || 1;
  let frame = 0;
  let start = 0;
  const end = () => {
    finish = () => {};
    cancelAnimationFrame(frame);
    root.removeEventListener('erachange', end);
    box.remove();
    page.undo();
    far = 0;
  };
  finish = end;
  const step = (now: number) => {
    start ||= now;
    const t = Math.min(1, (now - start) / (300 + 550 * from));
    if (t === 1) return end();
    far = from * (1 - t * t * (3 - 2 * t));
    stand(still, page, far);
    still.style.opacity = String(Math.min(1, (1 - t) * 6));
    frame = requestAnimationFrame(step);
  };
  stand(still, page, from);
  root.addEventListener('erachange', end);
  frame = requestAnimationFrame(step);
  return true;
}
