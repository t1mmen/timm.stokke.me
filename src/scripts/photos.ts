/**
 * On the 2026 homepage the photos make room for the one you pick. Everything
 * here is taken down again when the page moves to another year.
 */
import type { EraId } from '../data/eras';
import { hush } from './time-machine';

const root = document.documentElement;
/** Belongs to this design, also when a newer one comes along. */
const ERA = '2026' satisfies EraId;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wall = document.querySelector<HTMLElement>('.photos ul')!;
const strip = document.querySelector<HTMLElement>('.strip')!;

/** What the line under the wall needs, with the space above it. */
const LINE = 42;

const GLIDE = 'glide';
function stop(el: Element) {
  for (const moving of el.getAnimations()) if (moving.id === GLIDE) moving.cancel();
}

/** Swap in the file that fits the picked size, once it is ready to be drawn. */
function sharpen(picture: HTMLImageElement) {
  if ('sharp' in picture.dataset) return;
  picture.dataset.sharp = '';
  const large = new Image();
  large.sizes = '(min-width: 43rem) 42rem, 92vw';
  large.srcset = picture.srcset;
  large.decode().then(
    () => {
      picture.decoding = 'sync';
      picture.sizes = large.sizes;
    },
    () => delete picture.dataset.sharp
  );
}

/** From where it was to where it is. */
function glide(el: Element, was: DOMRect, delay: number) {
  const is = el.getBoundingClientRect();
  const x = was.left - is.left;
  const y = was.top - is.top;
  const sx = was.width / is.width;
  const sy = was.height / is.height;
  if (Math.abs(x) + Math.abs(y) + Math.abs(sx - 1) * 99 < 0.5) return;
  const radius = parseFloat(getComputedStyle(el).borderRadius) || 0;
  return {
    frames: {
      transform: [`translate(${x}px, ${y}px) scale(${sx}, ${sy})`, 'none'],
      // Stretched with the picture, the corners would not stay round.
      ...(radius && { borderRadius: [`${radius / sx}px / ${radius / sy}px`, `${radius}px`] }),
    },
    timing: {
      id: GLIDE,
      duration: 700,
      delay,
      easing: 'cubic-bezier(0.3, 0.05, 0.1, 1)',
      fill: 'backwards',
    } as const,
  };
}

function hang() {
  const tiles = [...wall.children] as HTMLElement[];
  const pictures = tiles.map(tile => tile.querySelector('img')!);
  const captions = tiles.map(tile => tile.querySelector('figcaption')!);
  const below: Element[] = [...captions];
  for (let next = wall.closest('section')!.nextElementSibling; next; next = next.nextElementSibling)
    below.push(next);
  const moving = [...pictures, ...below];

  const buttons = tiles.map((_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', captions[i].textContent!.trim());
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      // Safari leaves the focus where it was, and the arrow keys start from it.
      button.focus({ preventScroll: true });
      open(i === shown ? -1 : i);
    });
    // Asked for on approach, so the large file is there by the time it is needed.
    for (const near of ['pointerenter', 'pointerdown', 'focus'])
      button.addEventListener(near, () => sharpen(pictures[i]), { once: true });
    for (const near of ['pointerenter', 'focus']) button.addEventListener(near, place);
    pictures[i].after(button);
    return button;
  });

  let shown = -1;
  /** The line under the wall can be below the window, and then it is said above the wall. */
  function place() {
    if (shown >= 0) return;
    const end = wall.getBoundingClientRect().bottom + LINE;
    wall.toggleAttribute('data-above', end > strip.getBoundingClientRect().top);
  }
  addEventListener('scroll', place, { passive: true });

  function open(index: number) {
    // An open photo has its line below, and that is where it should come from.
    wall.removeAttribute('data-above');
    const before = moving.map(el => el.getBoundingClientRect());
    const lead = index < 0 ? shown : index;
    shown = index;
    tiles.forEach((tile, i) => {
      tile.toggleAttribute('data-open', i === index);
      buttons[i].setAttribute('aria-expanded', String(i === index));
    });
    wall.toggleAttribute('data-shown', index >= 0);
    moving.forEach(stop);
    if (index >= 0) {
      sharpen(pictures[index]);
      reveal(captions[index]);
    } else hush(0);
    if (calm.matches) return;
    // The picked photo goes first and the rest follow, nearest first.
    const moves = moving.map((el, i) =>
      glide(el, before[i], i < tiles.length ? 22 * Math.abs(i - lead) : 0)
    );
    moves.forEach((move, i) => move && moving[i].animate(move.frames, move.timing));
  }

  /** All of it in view, above the strip. When it cannot all fit, the top of it. */
  function reveal(caption: Element) {
    const top = wall.getBoundingClientRect().top - 16;
    const over = caption.getBoundingClientRect().bottom + 16 - strip.getBoundingClientRect().top;
    const by = top < 0 ? top : Math.min(top, Math.max(0, over));
    if (by) scrollBy({ top: by, behavior: calm.matches ? 'auto' : 'smooth' });
  }

  const keys = (event: KeyboardEvent) => {
    if (shown < 0 || event.defaultPrevented || root.dataset.room) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === 'Escape') open(-1);
    else if (step && wall.contains(document.activeElement)) {
      event.preventDefault();
      const next = (shown + step + tiles.length) % tiles.length;
      open(next);
      buttons[next].focus({ preventScroll: true });
    }
  };
  // Ahead of the door's own Escape, so one press never does both.
  addEventListener('keydown', keys, true);

  return () => {
    removeEventListener('keydown', keys, true);
    removeEventListener('scroll', place);
    wall.removeAttribute('data-above');
    for (const tile of tiles) tile.removeAttribute('data-open');
    wall.removeAttribute('data-shown');
    moving.forEach(stop);
    for (const button of buttons) button.remove();
  };
}

/** The other years have the way in up in the header. This one has it on the picture of the place. */
function moveDoor() {
  const door = document.querySelector('.door')!;
  const home = door.nextElementSibling!;
  document.querySelector('.place .jungle1')!.after(door);
  return () => home.before(door);
}

/** The line between now and 1998 goes where the pointer is. */
function followHand() {
  const place = document.querySelector<HTMLElement>('.place .jungle1')!;
  const follow = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || root.dataset.room) return;
    const { left, width } = place.getBoundingClientRect();
    place.style.setProperty('--split', `${((event.clientX - left) / width) * 100}%`);
  };
  const drop = () => place.removeAttribute('style');
  const leaving = ['pointerleave', 'click'] as const;
  place.addEventListener('pointermove', follow);
  for (const type of leaving) place.addEventListener(type, drop);
  return () => {
    place.removeEventListener('pointermove', follow);
    for (const type of leaving) place.removeEventListener(type, drop);
    drop();
  };
}

let undo: (() => void)[] | undefined;
function dress() {
  if (root.dataset.era === ERA) undo ??= [hang(), moveDoor(), followHand()];
  else undo = void undo?.forEach(put => put());
}
dress();
root.addEventListener('erachange', dress);
