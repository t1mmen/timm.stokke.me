/**
 * 2026. A homepage, and that is all it looks like. But some very small people have read it, and
 * whatever Timm says about himself they act out, badly, for anyone who touches the words. One of
 * them is always hiding behind a line, and that is all there is to tell. Loaded when the page has
 * nothing better to do, and gone without a trace in any other year.
 */
import { clamp, mix } from '../lib/math';
import { album, argue } from './album';
import type { Act, Cue } from './cue';
import { makeHideout, nookOf, popUp } from './hide';
import { life } from './life';
import { hang, pose } from './portrait';
import { skills } from './skills';
import { makeStage, type Scene } from './stage';

const root = document.documentElement;
const acts: Record<string, Act> = { ...life, ...album, ...skills };
const lines = [...document.querySelectorAll<HTMLElement>('main [data-act]')];
const bill = document.querySelector<HTMLElement>('.charge .tally')!;
const wall = document.querySelector<HTMLElement>('.photos ul')!;
const crew = Number(bill.dataset.hands);

/** He hides behind these first. When they have all been found, there is a photo. */
const MAIN = [
  'since',
  'hats',
  'time',
  'photos',
  'horses',
  'manager',
  'titles',
  'swearing',
  'places',
];

// Kept while you go to another year, or to another page, and back.
const KEPT = 'found';
const found = new Set<string>();
try {
  for (const name of JSON.parse(sessionStorage.getItem(KEPT) ?? '[]')) found.add(name);
} catch {}
const hasAll = () => MAIN.every(name => found.has(name));
const tally = { acts: 0, worked: 0, thrown: 0 };

const SMALL = ['no', 'not again', "I'm fine", 'put me down', 'wheee'];

export function start(signal: AbortSignal, from?: string) {
  const stage = makeStage(signal, changed);
  const lead = stage.hire({ x: -60, y: 0, speed: 240, facing: -1 });
  const hideout = makeHideout(stage, lead, () => touch(hideout.at!), signal);
  /** For whoever can't see it. */
  const told = document.createElement('p');
  told.className = 'spoken';
  told.role = 'status';
  document.querySelector('main')!.append(told);

  /** What is being acted out, and by whom. */
  let now: { name: string; el: HTMLElement; scene: Scene; undo: (() => void)[] } | undefined;

  // ── Acting it out ────────────────────────────────────────────────────────

  function touch(el: HTMLElement) {
    // The photo is part of it, so it has to be open. What comes of that is below.
    const photo = el.querySelector<HTMLElement>('figure button');
    if (photo) photo.click();
    else perform(el);
  }

  async function perform(el: HTMLElement) {
    const name = el.dataset.act!;
    if (now?.name === name) return;
    stop();
    hideout.leave();
    lowerHat();
    const scene = stage.scene();
    const mine = (now = { name, el, scene, undo: [] as (() => void)[] });
    unseen = 0;
    const cue: Cue = { stage, scene, lead, crew, el, undo: how => mine.undo.push(how) };
    const isFirst = !found.size;
    tally.acts++;
    found.add(name);
    try {
      sessionStorage.setItem(KEPT, JSON.stringify([...found]));
    } catch {}
    told.textContent = acts[name].told;
    try {
      // Only when he was seen, and not when the words were touched before he got there.
      if (isFirst && lead.behind !== undefined) {
        lead.behind = undefined;
        await scene.wait(stage.say(lead, 'oh. hi.', 0.9));
      }
      await acts[name].play(cue);
      if (isFirst) await scene.wait(stage.say(lead, 'we have read this whole page.', 2.2) + 0.2);
      else if (MAIN.includes(name) && MAIN.filter(name => !found.has(name)).length === 1)
        await scene.wait(stage.say(lead, 'one more, and we have all of it.', 2.2) + 0.2);
      if (hasAll() && !document.querySelector('.everyone')) {
        clear(mine);
        told.textContent = `All ${crew} of them pose for a photo, with Indy. It hangs with the other photos of Timm now.`;
        await pose(cue, () => hang(stage, crew, signal));
      }
    } catch (error) {
      reportError(error);
    }
    if (scene.alive) stop(1.2);
  }

  /** Everything the way it was, and everybody off, whatever they were in the middle of. */
  function stop(then = 0) {
    quiet = Math.max(quiet, then);
    if (!now) return;
    const mine = now;
    now = undefined;
    // So that the same words are news the next time.
    told.textContent = '';
    const { scene } = mine;
    const cast = stage.everyone.filter(timm => timm.scene === scene);
    scene.stop();
    stage.halt(lead);
    lead.hat = lead.borrowed = lead.bubble = undefined;
    lead.speed = 240;
    clear(mine);
    for (const timm of cast) {
      if (!stage.everyone.includes(timm)) continue;
      timm.sign = timm.borrowed = timm.behind = undefined;
      stage.leave(timm);
    }
  }
  function clear({ undo }: { undo: (() => void)[] }) {
    for (const how of undo.splice(0).reverse()) how();
    stage.props.clear();
    stage.fronts.clear();
    stage.signs.clear();
    for (const word of stage.page.words) stage.drop(word);
  }
  function changed(isOther: boolean) {
    // Nobody knows where anything is any more.
    if (isOther) stop();
    hideout.place();
  }

  // ── Photos ───────────────────────────────────────────────────────────────

  // Opened by hand, with the arrows, or by whoever was found behind it.
  const watch = new MutationObserver(() => {
    const open = wall.querySelector<HTMLElement>('[data-open]');
    const isAbout = now && (album[now.name] || !open);
    if (open?.dataset.act) perform(open);
    else if (open || isAbout) stop();
    stage.recheck();
  });
  watch.observe(wall, { subtree: true, attributeFilter: ['data-open'] });

  // ── Hiding ───────────────────────────────────────────────────────────────

  /** Seconds before he does anything. The marker shows what it does first, on a first visit. */
  let quiet = 1.6;
  try {
    if (!sessionStorage.getItem('teased')) quiet = 9;
  } catch {}
  let scrolled = scrollY;
  /** Something to say to someone who has been away. */
  let greeting = from && `how was ${from}?`;
  let isAway = false;
  /** Seconds they have been at it with nobody watching. */
  let unseen = 0;

  /** A bit further down than where the eye is, and not where it has been. */
  function nextLine() {
    const { view } = stage;
    const tall = view.bottom - view.top;
    const rest = stage.page.height - innerHeight - view.top;
    // The eye ends up lower as the page runs out.
    const eye = view.top + tall * mix(0.8, 0.52, clamp(rest / tall));
    const near = lines.flatMap(el => {
      const name = el.dataset.act!;
      if (found.has(name) || !el.checkVisibility()) return [];
      const { edge } = nookOf(stage, el);
      if (edge < view.top + 48 || edge > view.bottom - 24) return [];
      return [{ el, far: Math.abs(edge - eye) + (MAIN.includes(name) ? 0 : 9999) }];
    });
    return near.sort((a, b) => a.far - b.far)[0]?.el;
  }
  const nameOf = (el: HTMLElement) => {
    const on = el.querySelector('figcaption, h3') ?? el;
    return on.textContent!.replace(/\s+/g, ' ').trim();
  };
  const isElsewhere = () =>
    document.hidden ||
    root.matches('[data-room], [data-travelling], [data-dragging], [data-holding]');

  const beat = setInterval(() => {
    quiet -= 0.25;
    if (Math.abs(scrollY - scrolled) > 2) {
      scrolled = scrollY;
      quiet = Math.max(quiet, 0.5);
    }
    // Some of them take the page apart, and whoever has scrolled on wants to read it.
    if (now) {
      const { el, scene } = now;
      const isSeen =
        stage.seen(nookOf(stage, el).edge) ||
        stage.everyone.some(timm => timm.scene === scene && stage.seen(timm.y));
      unseen = isSeen ? 0 : unseen + 0.25;
      if (unseen >= 1) stop();
    }
    const inRoom = root.matches('[data-room]');
    if (isAway && !inRoom) greeting = 'so. who is it?';
    isAway = inRoom;
    if (now || quiet > 0 || isElsewhere()) return;
    const { at } = hideout;
    // Found by other means, or no longer to be seen.
    if (at && !found.has(at.dataset.act!) && stage.seen(nookOf(stage, at).edge, -30)) return;
    const next = nextLine();
    if (next) {
      // From the side the first time, so there is something to notice.
      if (lead.x === -60) lead.y = nookOf(stage, next).y;
      hideout.hide(next, nameOf(next)).then(greet);
    } else if (at) hideout.leave();
    else if (!at && lead.behind === undefined && stage.seen(lead.y) && !lead.goal && lead.x > 0)
      lead.pose = 'sit';
  }, 250);
  function greet() {
    if (!greeting || now) return;
    stage.say(lead, greeting, 2.4);
    greeting = undefined;
  }

  // ── Whatever the mouse is on ─────────────────────────────────────────────

  let hat: { el: HTMLElement; scene: Scene; lower?: () => void } | undefined;
  function lowerHat() {
    if (!hat) return;
    const { lower, scene } = hat;
    hat = undefined;
    const half = stage.everyone.filter(timm => timm.scene === scene);
    scene.stop();
    if (lower) lower();
    else for (const timm of half) stage.fire(timm);
  }
  document.querySelector('main')!.addEventListener(
    'pointerover',
    event => {
      if (event.pointerType !== 'mouse') return;
      const el = (event.target as Element).closest<HTMLElement>('[data-act]') ?? undefined;
      if (el === hat?.el) return;
      lowerHat();
      if (!el || now || el === hideout.at || el.matches('li') || isElsewhere()) return;
      const mine = (hat = { el, scene: stage.scene() } as NonNullable<typeof hat>);
      popUp(stage, mine.scene, el).then(lower => {
        if (hat === mine) mine.lower = lower;
        else lower();
      });
    },
    { signal }
  );

  // ── Hands on ─────────────────────────────────────────────────────────────

  stage.onPick(
    timm => {
      if (timm.kind === 'timm') stage.say(timm, SMALL[tally.thrown % SMALL.length], 1);
    },
    (timm, speed) => {
      if (speed > 300) tally.thrown++;
      if (speed > 900) stage.say(timm, 'AAAAAAAA', 0.9, true);
    }
  );
  document.querySelector('.page')!.addEventListener(
    'click',
    event => {
      const { pageX, pageY, target } = event as PointerEvent;
      if (argue(stage, lead, pageX, pageY)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const on = target as HTMLElement;
      if (on.closest('a, button, input, label') || getSelection()?.toString()) return;
      const el = on.closest<HTMLElement>('main [data-act]');
      if (el) perform(el);
    },
    { capture: true, signal }
  );

  // ── The bill ─────────────────────────────────────────────────────────────

  function clockIn() {
    tally.worked += stage.everyone.filter(
      ({ mode, kind }) => kind === 'timm' && mode !== 'stand'
    ).length;
    const { top } = bill.getBoundingClientRect();
    if (bill.textContent && (top > innerHeight || top < 0)) return;
    const minutes = Math.floor(tally.worked / 60);
    const seconds = tally.worked % 60;
    const span = [minutes && `${minutes} min`, (seconds || !minutes) && `${seconds} s`];
    const { acts: many } = tally;
    const text = many
      ? `So far they've acted out ${many === 1 ? 'one thing' : `${many} things`} about me, and got ${many === 1 ? 'it' : 'all of them'} wrong. It took them ${span.filter(Boolean).join(' ')}, all of them added up.`
      : `There are ${crew} of them, one for every day I made something in the past year. They've read this page, and they're 97% sure they know me.`;
    if (bill.textContent !== text) bill.textContent = text;
  }
  clockIn();
  const clock = setInterval(clockIn, 1000);

  if (hasAll()) hang(stage, crew, signal);

  signal.addEventListener('abort', () => {
    clearInterval(beat);
    clearInterval(clock);
    watch.disconnect();
    stop();
    told.remove();
  });
}
