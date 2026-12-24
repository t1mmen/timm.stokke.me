/** Somebody is always half hidden behind a line a bit further down. */
import { mix, soft } from '../lib/math';
import { lineOf, pick } from './cue';
import { everyday } from './hats';
import { TALL, type Scene, type Stage, type Timm } from './stage';

/** How much of him sticks out, from the top of his head. */
const [NONE, HAT, EYES, WAVING] = [-4, 8, 19, 28];
/** His hat ends a little above that. */
const HEAD = TALL - 3;

let ruler: CanvasRenderingContext2D;
/** Where he hides: behind the last word of it, or the edge of the photo. */
export function nookOf(stage: Stage, el: Element) {
  const { left, right, y, words } = lineOf(stage, el);
  const word = words.at(-1);
  if (!word)
    return { x: el.matches('li') ? mix(left, right, 0.72) : (left + right) / 2, edge: y, y };
  // Behind the letters as they are. Some of them are taller than others.
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = word.font;
  const edge = word.baseline - ruler.measureText(word.text).actualBoundingBoxAscent + 2;
  return { x: word.x + word.width / 2, edge, y: word.top };
}

function rise(scene: Scene, timm: Timm, edge: () => number, to: number, seconds: number) {
  const from = edge() + HEAD - timm.y;
  let t = 0;
  return scene.each(dt => {
    t = Math.min(1, t + dt / seconds);
    timm.behind = edge();
    timm.y = timm.behind + HEAD - mix(from, to, soft(t));
    return t === 1;
  });
}

/**
 * Someone with a mouse sees a hat come up behind whatever they point at, if there is something to
 * see there. It goes down again when they don't look any more.
 */
export async function popUp(stage: Stage, scene: Scene, el: Element) {
  const nook = nookOf(stage, el);
  const timm = stage.hire({
    x: nook.x,
    y: nook.edge + HEAD,
    behind: nook.edge,
    busy: true,
    scene,
    hat: pick(everyday),
  });
  await rise(scene, timm, () => nook.edge, EYES, 0.16);
  return () => {
    const last = stage.scene();
    timm.scene = last;
    timm.behind = nook.edge;
    rise(last, timm, () => nook.edge, NONE, 0.12).then(() => stage.fire(timm));
  };
}

export type Hideout = ReturnType<typeof makeHideout>;
export function makeHideout(stage: Stage, lead: Timm, caught: () => void, signal: AbortSignal) {
  /** For a finger, and for whoever goes through the page with a keyboard or by ear. */
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hideout';
  button.addEventListener('click', caught);
  let el: HTMLElement | undefined;
  let nook = { x: 0, edge: 0, y: 0 };
  let scene: Scene | undefined;
  let isShy = false;
  let hasCalled = false;

  function place() {
    if (!el) return;
    nook = nookOf(stage, el);
    if (lead.behind !== undefined) lead.x = nook.x;
    const base = button.offsetParent?.getBoundingClientRect() ?? { left: 0, top: -scrollY };
    // What can be pressed already stays that way.
    button.style.left = `${nook.x - 18 - base.left}px`;
    button.style.top = `${nook.edge - 30 - base.top - scrollY}px`;
  }
  const edge = () => nook.edge;
  const isHere = () => !!scene?.alive && lead.behind !== undefined;

  /** Up, a look around, down again. */
  async function peek(first: boolean) {
    scene?.stop();
    const own = (scene = stage.scene());
    own.calm = true;
    lead.scene = undefined;
    lead.busy = true;
    lead.behind = nook.edge;
    if (first) {
      await rise(own, lead, edge, HAT, 0.2);
      await own.wait(0.5);
    }
    for (let i = 1; ; i++) {
      await rise(own, lead, edge, EYES, 0.25);
      lead.facing = -1;
      await own.wait(0.9);
      lead.facing = 1;
      await own.wait(1.1);
      if (i % 3 === 2) {
        await rise(own, lead, edge, WAVING, 0.25);
        lead.pose = 'wave';
        if (!hasCalled) stage.say(lead, 'psst.', 1.5);
        hasCalled = true;
        await own.wait(1.5);
        lead.pose = undefined;
      }
      await rise(own, lead, edge, HAT, 0.16);
      await own.wait(1.3 + Math.random() * 1.5);
    }
  }
  /** Seen. Only his hat is left, until they look the other way. */
  async function duck() {
    scene?.stop();
    const own = (scene = stage.scene());
    own.calm = true;
    lead.busy = true;
    lead.behind = nook.edge;
    await rise(own, lead, edge, HAT, 0.1);
  }
  addEventListener(
    'pointermove',
    event => {
      if (event.pointerType !== 'mouse' || !isHere()) return;
      const far = Math.hypot(event.pageX - nook.x, event.pageY - nook.edge);
      if (far < 90 === isShy) return;
      isShy = !isShy;
      if (isShy) duck();
      else peek(true);
    },
    { signal }
  );
  signal.addEventListener('abort', () => button.remove());

  return {
    get at() {
      return el;
    },
    place,
    /** He goes there, and out of sight. `name` is what somebody else would call the place. */
    async hide(to: HTMLElement, name: string) {
      scene?.stop();
      const own = (scene = stage.scene());
      el = to;
      isShy = false;
      const hadFocus = document.activeElement === button;
      to.closest('section')!.append(button);
      button.setAttribute('aria-label', `Someone small is hiding behind “${name}”`);
      button.hidden = false;
      place();
      if (hadFocus) button.focus({ preventScroll: true });
      const isAround = lead.behind === undefined && stage.seen(lead.y, 0) && lead.x > -70;
      if (isAround) {
        lead.pose = undefined;
        lead.busy = true;
        lead.speed = 300;
        await stage.go(lead, nook.x, nook.y);
        lead.speed = 240;
        if (!own.alive) return;
        await own.wait(0.12);
        // In behind it.
        lead.behind = nook.edge;
        await rise(own, lead, edge, NONE, 0.2);
        await own.wait(0.7);
      } else Object.assign(lead, { x: nook.x, y: nook.edge + HEAD, behind: nook.edge });
      lead.mode = 'stand';
      peek(true);
    },
    /** Out he comes, or he has gone somewhere else. */
    leave() {
      scene?.stop();
      scene = undefined;
      el = undefined;
      button.hidden = true;
      lead.busy = false;
    },
  };
}
