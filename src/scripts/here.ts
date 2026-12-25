import type { EraId } from '../data/eras';

const root = document.documentElement;
/** These belong to this design, also when a newer one comes along. */
export const ERA = '2026' satisfies EraId;

/** Has something on the page for as long as it is in that year. `hang` gives back what takes it down. */
export function whileHere(hang: () => () => void) {
  let undo: (() => void) | undefined;
  const dress = () => {
    if (root.dataset.era === ERA) undo ??= hang();
    else undo = void undo?.();
  };
  dress();
  root.addEventListener('erachange', dress);
}
