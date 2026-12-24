/** Wakes the crew on the 2026 front page, once the page itself is out of the way. */
import type { EraId } from '../data/eras';

const root = document.documentElement;
/** They belong to this design, also when a newer one comes along. */
const ERA = '2026' satisfies EraId;
/** The page shows one of them by itself on a first visit, and that is no visit. */
const STAY = 5000;
const form = document.querySelector<HTMLFormElement>('.ask')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** They move words by asking the browser to hide them, which it has to be able to. */
const able = 'highlights' in CSS && 'checkVisibility' in root;

let shift: AbortController | undefined;
/** The year someone was in, if they stayed long enough to see it. */
let from: string | undefined;
let left = 0;
let allowed = !calm.matches;

/** Asked for before anyone was up to hear it. */
let order: string | undefined;
let isUp = false;

async function wake() {
  if (shift || !able || root.dataset.era !== ERA) return;
  const { signal } = (shift = new AbortController());
  const crew = await import('../crew').catch(() => {});
  if (signal.aborted) return;
  if (!crew) {
    rest();
    // Nobody has to know, unless they are waiting for something.
    if (order) tell("They didn't turn up. It may be the connection. ", 'Try again');
    return;
  }
  const { start, onReturn } = crew;
  onReturn(said => {
    rest();
    order = said;
    wake();
  });
  isUp = true;
  start(signal, order, from);
  order = from = undefined;
}
function rest() {
  shift?.abort();
  shift = undefined;
  isUp = false;
}

/** Under the box, for as long as there is nobody else to say it. */
function tell(text: string, press: string) {
  const line = document.createElement('p');
  line.role = 'status';
  line.textContent = text;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = press;
  button.addEventListener('click', () => {
    allowed = true;
    wake();
  });
  line.append(button);
  form.querySelector('.slot')!.replaceChildren(line);
}

form.hidden = !able;
// Asked before they are up, or by someone who would rather that nothing moved.
form.addEventListener('submit', event => {
  event.preventDefault();
  if (isUp) return;
  order = form.querySelector('input')!.value.trim();
  if (allowed) return void wake();
  tell('It takes a lot of running about, and your device asks for less motion. ', 'Do it anyway');
});

const later = window.requestIdleCallback ?? ((then: () => void) => setTimeout(then, 600));
const wakeSoon = () => allowed && later(() => wake());
root.addEventListener('erachange', () => {
  if (root.dataset.era === ERA) {
    if (performance.now() - left < STAY) from = undefined;
    wakeSoon();
    return;
  }
  if (!from) left = performance.now();
  from = root.dataset.era;
  rest();
});
if (document.readyState === 'complete') wakeSoon();
else addEventListener('load', wakeSoon, { once: true });
