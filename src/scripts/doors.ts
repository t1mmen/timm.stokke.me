/**
 * Every era has a door: one thing on the page that opens onto something the page
 * itself never was. The page stays true, and the way out is Escape, Back or the button.
 */
import { doors, type Room } from '../doors';
import type { EraId } from '../data/eras';
import { stopTeasing } from './time-machine';

const root = document.documentElement;
const page = document.querySelector<HTMLElement>('.page')!;
const button = document.querySelector<HTMLButtonElement>('.door')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const era = () => root.dataset.era as EraId;

let open: { room: Room; close: AbortController; exit: HTMLElement; held?: Element } | undefined;

const here = () => new URL(location.href);
const isInside = () => here().searchParams.has('in');

async function enter(thing: Element, asNewStep = true) {
  if (open) return;
  stopTeasing();
  const id = era();
  const { kind, load } = doors[id];
  const close = new AbortController();
  const stage = document.createElement('div');
  stage.className = 'stage';
  const exit = document.createElement('button');
  exit.className = 'leave';
  exit.type = 'button';
  exit.textContent = 'back to the page';
  exit.addEventListener('click', leave);
  const room: Room = {
    era: id,
    stage,
    signal: close.signal,
    from: thing.getBoundingClientRect(),
    calm: calm.matches,
    leave,
  };
  // Safari does not focus a button that is clicked.
  const focused = document.activeElement;
  open = { room, close, exit, held: focused && focused !== document.body ? focused : thing };
  if (asNewStep) {
    const url = here();
    url.searchParams.set('in', '');
    history.pushState({ door: id }, '', url.href.replace(/([?&]in)=/, '$1'));
  }
  root.dataset.room = kind;
  root.toggleAttribute('data-opening', true);
  document.body.append(stage, exit);
  page.inert = kind !== 'page';
  exit.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  try {
    const { enter: play } = await load();
    if (!close.signal.aborted) await play(room);
  } catch (error) {
    // Someone who turned round at the threshold is no fault.
    if (!close.signal.aborted) console.error(error);
    if (open?.room === room) leave();
  } finally {
    root.removeAttribute('data-opening');
  }
}

/** Put everything back. The address follows, unless it already led here. */
function shut() {
  if (!open) return;
  const { room, close, exit, held } = open;
  open = undefined;
  close.abort();
  room.stage.remove();
  exit.remove();
  page.inert = false;
  delete root.dataset.room;
  root.removeAttribute('data-opening');
  if (held instanceof HTMLElement && held.isConnected) held.focus({ preventScroll: true });
}

function leave() {
  if (!open) return;
  const { era: id } = open.room;
  const mine = history.state?.door === id && era() === id;
  shut();
  // Straight back out undoes the step in. After travelling in there, just drop the word.
  if (mine) return history.back();
  forget();
}
function forget() {
  if (!isInside()) return;
  const url = here();
  url.searchParams.delete('in');
  history.replaceState(null, '', url);
}

button.addEventListener('click', () => enter(button));
page.addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const { also } = doors[era()];
  const thing = also && (event.target as Element).closest(also);
  if (!thing || open) return;
  event.preventDefault();
  enter(thing);
});
addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !open || event.defaultPrevented) return;
  leave();
});
addEventListener('popstate', () => {
  if (open && !isInside()) shut();
  else if (!open && isInside()) enter(button, false);
});
// Moving on in time leaves every room but the one that is the same place in every year.
root.addEventListener('erachange', () => {
  if (!open || open.room.stage.isConnected === false || root.dataset.room === 'world') return;
  shut();
  forget();
});
if (isInside()) enter(button, false);
