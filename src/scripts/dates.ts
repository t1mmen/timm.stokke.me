/** On the 2026 pages, point at a photo or a post and the time strip shows the day it is from. */
import type { EraId } from '../data/eras';
import { hush, say } from './time-machine';

const root = document.documentElement;
/** Belongs to this design, also when a newer one comes along. */
const ERA = '2026' satisfies EraId;
const day = { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' } as const;
const items = 'main li[style*="--at"]';
const shows = new Map<Element, () => void>();
const byMouse = (event: PointerEvent) => event.pointerType === 'mouse';
const isHere = () => root.dataset.era === ERA && !root.dataset.room;

/** Back from behind the door, the page slides under a hand that has not moved yet. */
let resting = false;

for (const item of document.querySelectorAll<HTMLElement>(items)) {
  const at = Number(item.style.getPropertyValue('--at'));
  const date = new Date(item.querySelector('time')!.dateTime).toLocaleDateString('en-US', day);
  const isOpen = () => item.hasAttribute('data-open');
  // An open photo moves the others under a pointer that is standing still, so only that one counts.
  const counts = () => isHere() && (isOpen() || !item.parentElement!.querySelector('[data-open]'));
  shows.set(item, () => counts() && say(date, at));

  item.addEventListener('pointerenter', event => {
    if (counts() && byMouse(event) && !resting) say(date, at);
  });
  item.addEventListener('pointerleave', event => {
    if (counts() && byMouse(event) && !isOpen()) hush(0);
  });
  item.addEventListener('focusin', () => {
    if (!counts()) return;
    say(date, at);
    if (!isOpen()) hush(2500);
  });
  item.addEventListener('click', () => {
    if (counts() && isOpen()) say(date, at);
  });
}

addEventListener('pointermove', event => {
  if (!resting || !isHere() || !(event.movementX || event.movementY)) return;
  resting = false;
  const item = (event.target as Element).closest?.(items);
  if (item && byMouse(event)) shows.get(item)?.();
});

/** The room behind the door moves the readout to the marker, where a photo's date would be a lie. */
new MutationObserver(() => {
  if (root.dataset.era !== ERA) return;
  if (!root.dataset.room) return shows.get(document.querySelector('[data-open]')!)?.();
  resting = true;
  hush(0);
}).observe(root, { attributeFilter: ['data-room'] });
