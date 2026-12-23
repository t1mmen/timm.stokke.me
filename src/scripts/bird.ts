/**
 * The door stands open and there are parrots in the jungle behind it. So now and then,
 * rarely, one of them flies out, crosses the page and is gone.
 */
import type { EraId } from '../data/eras';

const root = document.documentElement;
/** Belongs to this design, also when a newer one comes along. */
const ERA = '2026' satisfies EraId;
const door = document.querySelector<HTMLElement>('.door span')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const FIRST = 9_000;
const AGAIN = 50_000;

/** Seen from the side, heading right, 60 wide. */
const drawing = `<svg viewBox="-30 -30 60 60" width="60" height="60" style="display:block;overflow:visible">
<g data-wing><path fill="#1c4f9c" d="M6-1C2-14-6-24-17-27-15-14-10-4-4 1z"/></g>
<path fill="#2a63b8" d="M-9-1-34 5-11 4z"/>
<path fill="#d3222a" d="M-28 4C-16-2-6-6 6-5 12-9 20-8 22-2 20 3 12 5 4 5-6 6-16 4-28 4z"/>
<path fill="#fff" d="M15-5c3-1 6 0 6 3l-4 2z"/><path fill="#222" d="M21-4c4 0 5 4 2 7-1-3-2-4-4-4z"/>
<g data-wing><path fill="#d3222a" d="M8-2C6-14 0-22-8-26-11-14-9-4-5 1z"/><path fill="#f2b632" d="M1-20C-2-23-5-25-8-26-10-18-9-12-8-7-4-10-1-14 1-20z"/><path fill="#2a63b8" d="M-3-23.500C-8-28-16-30-21-29-18-18-12-8-7-4-9-12-8-18-3-23.500z"/></g>
</svg>`;

function fly() {
  const { left, width, top, height } = door.getBoundingClientRect();
  const from = { x: left + width * 3, y: top + height * 0.3 };
  const far = innerWidth - from.x + 40;
  const bird = document.createElement('div');
  bird.setAttribute('aria-hidden', 'true');
  bird.style.cssText =
    'position:absolute;z-index:4;width:60px;height:60px;margin:-30px;pointer-events:none;will-change:transform;' +
    `left:${from.x + scrollX}px;top:${from.y + scrollY}px`;
  bird.innerHTML = drawing;
  // Clipped here, so that leaving the page to the right does not make it wider.
  const air = document.createElement('div');
  air.style.cssText = `position:absolute;inset:0 0 auto;height:${from.y + scrollY + 60}px;overflow:clip;pointer-events:none;z-index:4`;
  air.append(bird);
  document.body.append(air);

  const ms = 2600 + far * 2.4;
  const steps = 24;
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    // It comes towards you first, and only then along the page.
    const x = far * (0.12 * t + 0.88 * t * t);
    const y = -70 * t + Math.sin(t * 9) * 9 * t;
    const size = 0.1 + 0.55 * Math.min(1, t * 1.6) ** 1.3;
    const tilt = -8 + Math.cos(t * 9) * 6;
    return { transform: `translate(${x}px,${y}px) rotate(${tilt}deg) scale(${size})` };
  });
  const flight = bird.animate(frames, { duration: ms, easing: 'linear' });
  for (const wing of bird.querySelectorAll('[data-wing]'))
    wing.animate(
      { transform: ['scaleY(1)', 'scaleY(-0.75)', 'scaleY(1)'] },
      { duration: 330, iterations: Infinity, easing: 'ease-in-out' }
    );
  const watch = new MutationObserver(() => flight.cancel());
  watch.observe(root, { attributeFilter: ['data-room', 'data-era', 'data-travelling'] });
  const gone = () => {
    watch.disconnect();
    air.remove();
  };
  flight.finished.then(gone, gone);
}

function wait(ms: number) {
  setTimeout(() => {
    const { top, bottom } = door.getBoundingClientRect();
    const isSeen = top > 80 && bottom < innerHeight - 120;
    const isQuiet = !document.hidden && !root.dataset.room && !('travelling' in root.dataset);
    if (root.dataset.era === ERA && isSeen && isQuiet && !calm.matches) {
      fly();
      wait(AGAIN);
    } else wait(FIRST);
  }, ms);
}
wait(FIRST);
