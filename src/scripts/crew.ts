/** Wakes the crew on the 2026 front page, once the page itself is out of the way. */
import type { EraId } from '../data/eras';

const root = document.documentElement;
/** They belong to this design, also when a newer one comes along. */
const ERA = '2026' satisfies EraId;
/** The page shows one of them by itself on a first visit, and that is no visit. */
const STAY = 5000;
/** They are nothing but motion. Whoever wants less of it has a homepage, and nothing is missing. */
const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** They move words by asking the browser to hide them, which it has to be able to. */
const able = 'highlights' in CSS && 'checkVisibility' in root;

let shift: AbortController | undefined;
/** The year someone was in, if they stayed long enough to see it. */
let from: string | undefined;
let left = 0;

async function wake() {
  if (shift || root.dataset.era !== ERA) return;
  const { signal } = (shift = new AbortController());
  // When they don't turn up, nobody has to know.
  const crew = await import('../crew').catch(() => {});
  if (signal.aborted) return;
  crew?.start(signal, from);
  from = undefined;
}

const later = window.requestIdleCallback ?? ((then: () => void) => setTimeout(then, 600));
const wakeSoon = () => later(() => wake());
if (able && !isCalm) {
  root.addEventListener('erachange', () => {
    if (root.dataset.era === ERA) {
      if (performance.now() - left < STAY) from = undefined;
      wakeSoon();
      return;
    }
    if (!from) left = performance.now();
    from = root.dataset.era;
    shift?.abort();
    shift = undefined;
  });
  if (document.readyState === 'complete') wakeSoon();
  else addEventListener('load', wakeSoon, { once: true });
}
