/** Keeps the picture at the end of the 2026 front page alive, and puts the way in on it. */
import type { EraId } from '../data/eras';
import type { View } from '../doors/2026/view';

const root = document.documentElement;
/** Belongs to this design, also when a newer one comes along. */
const ERA = '2026' satisfies EraId;
/** Frames per second. It is drawn in large pixels, and a finer motion would not fit them. */
const PACE = 12;
const picture = document.querySelector<HTMLCanvasElement>('.charge canvas')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');

function hang() {
  const gone = new AbortController();
  const { signal } = gone;
  // The other years have the way in up in the header.
  const door = document.querySelector('.door')!;
  const home = door.nextElementSibling!;
  picture.after(door);

  let view: View | undefined;
  let beat = 0;
  /** The page has another shape or colour, so it has to be read again. */
  let isStale = true;
  async function show() {
    const { openView } = await import('../doors/2026/view');
    await document.fonts.ready;
    if (signal.aborted) return;
    clearInterval(beat);
    const draw = () => {
      // In there the same rooms are being drawn at another size.
      if (root.dataset.room && view) return;
      if (isStale || !view) {
        isStale = false;
        view = openView();
        const { frame } = view.page;
        picture.width = Math.round(frame.w * devicePixelRatio);
        picture.height = Math.round(frame.h * devicePixelRatio);
      }
      const ctx = picture.getContext('2d', { alpha: false })!;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      view.hang(ctx, scrollY, performance.now() / 1000);
    };
    draw();
    if (!calm.matches) beat = window.setInterval(draw, 1000 / PACE);
    else beat = window.setInterval(() => isStale && draw(), 400);
  }

  const near = new IntersectionObserver(
    ([{ isIntersecting }]) => {
      clearInterval(beat);
      if (isIntersecting) show();
    },
    { rootMargin: '300px' }
  );
  near.observe(picture);
  const size = new ResizeObserver(() => (isStale = true));
  size.observe(picture);
  dark.addEventListener('change', () => (isStale = true), { signal });

  return () => {
    gone.abort();
    near.disconnect();
    size.disconnect();
    clearInterval(beat);
    home.before(door);
  };
}

let undo: (() => void) | undefined;
function dress() {
  if (root.dataset.era === ERA) undo ??= hang();
  else undo = void undo?.();
}
dress();
root.addEventListener('erachange', dress);
