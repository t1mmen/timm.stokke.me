import type { World } from '..';
import type { Room } from '../../doors';
import { tower, type Things } from './things';

/** What the licence asks for: "AS LONG AS YOU GIVE ME CREDITS". */
const roll = [
  ['built by', 'timm'],
  ['trees placed by', 'timm'],
  ['learning WC', 'timm'],
  ['making it too bright', 'timm'],
  ['waiting 46 hours', 'timm'],
  ['not adding the river', 'timm'],
  ['adding the river', '28 years later'],
];

/** Climb to the tower and they roll across the sky, once, in complete seriousness. */
export function credits(
  { stage, signal, calm }: Room,
  { player, onFrame }: World,
  { greeting }: Things
) {
  let rolled = false;
  let rolling = false;
  onFrame(({ lapse }) => {
    // Two lots of big letters across one sky is one too many.
    greeting.shown = Math.min(1, Math.max(0, greeting.shown + (rolling ? -lapse : lapse) / 0.8));
    if (rolled || !player.grounded) return;
    const [x, y, z] = player.point;
    if (y < 180 || Math.hypot(x - tower.x, z - tower.z) > 120) return;
    rolled = rolling = true;
    const box = document.createElement('div');
    box.className = 'credits';
    const list = document.createElement('div');
    const add = (tag: string, text: string) => {
      const el = document.createElement(tag);
      el.textContent = text;
      return el;
    };
    list.append(add('h2', 'jungle1'), add('p', 'Welcome to the Jungle'));
    const table = document.createElement('dl');
    for (const [what, who] of roll) table.append(add('dt', what), add('dd', who));
    list.append(table, add('p', 'released August 23, 1998'), add('p', 'by timm'));
    box.append(list);
    stage.append(box);
    const high = stage.clientHeight;
    const moves = calm
      ? { opacity: [0, 1, 1, 1, 0] }
      : { transform: [`translateY(${high}px)`, `translateY(${-list.offsetHeight - 20}px)`] };
    const show = list.animate(moves, { duration: calm ? 14e3 : 26e3, fill: 'both' });
    show.finished.then(
      () => {
        rolling = false;
        box.remove();
      },
      () => {}
    );
    signal.addEventListener('abort', () => show.cancel());
  });
}
