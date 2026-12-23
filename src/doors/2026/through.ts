/**
 * Through the picture of the place on the front page. It grows until it is the whole screen,
 * and on the way out it goes back into its frame.
 */
import type { Room } from '..';
import type { World } from '../../world';
import { soft } from '../../lib/math';
import { fromTheSky, over, type Way } from '../../world/play/arrive';

const root = document.documentElement;
const frame = () => document.querySelector<HTMLElement>('.place .jungle1')!;

const isHere = () => {
  if (root.dataset.era !== '2026') return false;
  const { top, bottom } = frame().getBoundingClientRect();
  return bottom > 80 && top < innerHeight - 80;
};

/** Stand `far` of the way through, 0…1, looking at `view`, which is the size of the screen. */
function stand(view: HTMLElement, far: number) {
  const { left, top, width, height } = frame().getBoundingClientRect();
  const [W, H] = [innerWidth, innerHeight];
  // Evenly: each step makes it so many times larger.
  const [wide, high] = [width * (W / width) ** far, height * (H / height) ** far];
  const x = left * (1 - (wide - width) / (W - width));
  const y = top * (1 - (high - height) / (H - height));
  const scale = Math.max(wide / W, high / H);
  // What sticks out of the frame is cut off, as much on either side.
  const [sides, ends] = [(W - wide / scale) / 2, (H - high / scale) / 2];
  const round = (parseFloat(getComputedStyle(frame()).borderRadius) * (1 - far)) / scale;
  view.style.transform = `translate(${x - sides * scale}px,${y - ends * scale}px) scale(${scale})`;
  view.style.clipPath = `inset(${ends}px ${sides}px round ${round}px)`;
}

/** How far through they are, also when they turn round half way. */
let far = 0;
/** Ends a closing that is still going on. */
let finish = () => {};

export function throughThePicture(room: Room): Way {
  finish();
  far = 0;
  if (room.calm || !isHere()) return fromTheSky(room);
  return {
    wait() {},
    async open(world: World) {
      const view = world.engine.element;
      view.style.cssText = 'transform-origin:0 0;will-change:transform,clip-path;opacity:0';
      await over(world, 1050, t => {
        far = soft(t);
        stand(view, far);
        view.style.opacity = String(Math.min(1, t * 5));
      });
      view.removeAttribute('style');
    },
  };
}

/** The last picture of the world goes back into the frame. False when that isn't there to take it. */
export function backThroughThePicture(still: HTMLElement): boolean {
  if (!isHere()) return false;
  const from = far || 1;
  let step = 0;
  let start = 0;
  const end = () => {
    finish = () => {};
    cancelAnimationFrame(step);
    root.removeEventListener('erachange', end);
    still.remove();
    far = 0;
  };
  finish = end;
  const draw = (now: number) => {
    start ||= now;
    const t = Math.min(1, (now - start) / (300 + 550 * from));
    if (t === 1) return end();
    stand(still, from * (1 - soft(t)));
    still.style.opacity = String(Math.min(1, (1 - t) * 6));
    step = requestAnimationFrame(draw);
  };
  stand(still, from);
  root.addEventListener('erachange', end);
  step = requestAnimationFrame(draw);
  return true;
}
