/**
 * 2026. The page looks after itself, more or less: there is a crew in it, and a list of things to
 * do. Loaded when the page has nothing better to do, and gone without a trace in any other year.
 */
import { how, type Thing } from '../data/todo';
import { clamp, mix } from '../lib/math';
import { better, boat, keys, travel, unicorn } from './almost';
import { carriers, fixAt, floorFor, forget, plays, skills, type Cue, type Play } from './orders';
import { argue, popUp, rounds, type Tally } from './rounds';
import { makeSlot, type Press, type Receipt } from './slot';
import { makeStage, type Scene } from './stage';
import type { Section } from './read';

const root = document.documentElement;
const form = document.querySelector<HTMLFormElement>('.todo')!;
const boxes = [...form.querySelectorAll('input')];
const boxOf = (thing: Thing) => boxes.find(({ value }) => value === thing)!;
const turn = form.querySelector<HTMLButtonElement>('.turn button')!;
const crew = Number(form.dataset.hands);
const HOW = how(crew);

/** Kept while you go to another year and back. */
const tally: Tally = { began: Date.now(), orders: 0, worked: 0, thrown: 0 };
const met = new Set<string>();
/** What has been done at least once. */
const seen = new Set<HTMLInputElement>();
let sentHome = false;

interface Job {
  play: Play;
  /** Where it is on the list. The skills and the TLDR are pressed on the page itself. */
  box?: HTMLInputElement;
  undo: (() => void)[];
  /** It goes on until the next one. */
  passing?: boolean;
}

const SMALL = ['no', 'not again', "I'm fine", 'put me down', 'wheee'];

/** `is` for as long as it isn't done: the one they are at, or one that has to wait. */
function mark(box: HTMLInputElement | undefined, is?: 'now' | 'next') {
  const line = box?.closest('label');
  if (is) line?.setAttribute('data-is', is);
  else line?.removeAttribute('data-is');
}
function untick(box?: HTMLInputElement) {
  mark(box);
  if (box) box.checked = false;
}

export function start(signal: AbortSignal, first: HTMLInputElement[], from?: string) {
  const slot = makeSlot(form.querySelector('.slot')!, () =>
    boxes.find(box => box.checkVisibility())!
  );
  form.addEventListener('change', event => onTick(event.target as HTMLInputElement), { signal });
  if (first.length) wakeUp();
  if (sentHome) return slot.receipt({ text: GONE }, [{ text: 'come back', then: comeBack }]);
  slot.rest(HOW, false);
  const stage = makeStage(signal, allBack);
  const lead = stage.hire({ x: -60, y: 0, speed: 240, facing: -1 });

  /** The one they are at, the ones that wait, and what is still to be seen of the others. */
  let now: Job | undefined;
  let queue: Job[] = [];
  let kept: Job[] = [];
  /** What the one they are at happens in, or the breath after it. */
  let order: Scene | undefined;
  let round: Scene | undefined;
  const roundUndo: (() => void)[] = [];

  const undo = (list: (() => void)[]) => {
    for (const how of list.splice(0).reverse()) how();
  };
  const cue = (scene: Scene, list: (() => void)[]): Cue => ({
    stage,
    scene,
    slot,
    lead,
    crew,
    undo: how => list.push(how),
  });
  const todo: Record<Thing, Play> = {
    ...plays,
    unicorn,
    better,
    keys,
    boat,
    travel,
    manager: walkOut,
    home: goHome,
  };

  // ── The list ─────────────────────────────────────────────────────────────

  function onTick(box: HTMLInputElement) {
    if (sentHome) return comeBack(box);
    if (box.checked) return add({ play: todo[box.value as Thing], box, undo: [] });
    const isThis = (job?: Job) => job?.box === box;
    if (isThis(now)) {
      stop();
      tell('Never mind, then.');
      return next();
    }
    if (queue.some(isThis)) {
      queue = queue.filter(job => !isThis(job));
      stage.hurry(queue.length > 0);
      return mark(box);
    }
    const job = kept.find(isThis);
    if (!job) return;
    putBack(job);
    if (!order) tell('Back the way it was.');
  }

  const isOnStrike = () => [now, ...kept].some(job => job?.play === walkOut);
  function add(job: Job) {
    if (isOnStrike()) {
      untick(job.box);
      stage.say(lead, 'no.', 1.6);
      return;
    }
    if (!order) return void run(job);
    mark(job.box, 'next');
    queue.push(job);
    stage.hurry(true);
  }
  function next() {
    const job = queue.shift();
    stage.hurry(queue.length > 0);
    if (job) run(job);
  }

  async function run(job: Job) {
    stopRound();
    now = job;
    mark(job.box, 'now');
    // A word can only be in one place, and what is on the list has to be true.
    if (carriers.has(job.play))
      for (const old of kept.filter(({ play }) => carriers.has(play))) putBack(old);
    const scene = (order = stage.scene());
    const act = cue(scene, job.undo);
    tally.orders++;
    // Nobody has to be shown the list after using it.
    met.add('intro');
    let receipt: Receipt;
    try {
      await comeOver(act);
      // Called off before he took a step.
      if (!scene.alive) return;
      receipt = await job.play(act);
    } catch (error) {
      reportError(error);
      if (!scene.alive) return;
      // Whatever it was, it doesn't hold up the rest.
      stop();
      tell("That didn't work, and nobody knows why. It's back on the list.");
      return next();
    }
    if (!scene.alive) return;
    now = undefined;
    mark(job.box);
    if (receipt.undone) untick(job.box);
    else if (job.box) seen.add(job.box);
    if (receipt.clean) undo(job.undo);
    else {
      job.passing = receipt.passing;
      kept.push(job);
    }
    lead.busy = false;
    stage.recheck();
    settle(6);
    report(receipt, job.box);
    receipt.after?.();
    // Long enough to see what it says.
    if (queue.length) await scene.wait(3);
    if (!scene.alive) return;
    order = undefined;
    next();
  }

  /** For as long as there is something to put back. */
  function wayBack(): Press[] {
    if (!kept.length) return [];
    const text = kept.length > 1 ? 'put it all back' : 'put it back';
    return [{ text, then: allBack }];
  }
  function allBack() {
    putAllBack();
    slot.rest('Everything is the way it was.');
  }
  const tell = (text: string) => slot.receipt({ text }, wayBack());
  function report(receipt: Receipt, box?: HTMLInputElement) {
    const presses: Press[] = [];
    if (receipt.press) presses.push(receipt.press);
    else presses.push(...wayBack());
    const list = [...(box?.closest('fieldset')?.querySelectorAll('input') ?? [])];
    if (seen.size === boxes.length)
      receipt.text += " That was the last of them. We've never got this far.";
    else if (list.length && list.every(other => seen.has(other)))
      presses.push({ text: 'next list', then: () => turn.click() });
    slot.receipt(receipt, presses);
  }

  /** Off the list, and off the page. */
  function putBack(job: Job) {
    kept = kept.filter(other => other !== job);
    untick(job.box);
    undo(job.undo);
    if (carriers.has(job.play)) tidy();
    stage.recheck();
  }
  function tidy() {
    forget();
    for (const word of stage.page.words) stage.drop(word);
  }
  function stopRound() {
    round?.stop();
    round = undefined;
    undo(roundUndo);
    // It has been done, so it stays ticked.
    for (const job of kept.filter(({ passing }) => passing)) {
      kept = kept.filter(other => other !== job);
      undo(job.undo);
    }
    stage.halt(lead);
    lead.borrowed = undefined;
  }
  /** Whatever they are at, not done after all. */
  function stop() {
    stopRound();
    const cast = stage.everyone.filter(({ scene }) => scene && scene === order);
    order?.stop();
    order = undefined;
    stage.halt(lead);
    for (const timm of cast) if (timm !== lead) stage.leave(timm);
    if (!now) return;
    const job = now;
    now = undefined;
    putBack(job);
  }
  /** Everything the way it was, whatever they were in the middle of. */
  function putAllBack() {
    for (const { box } of queue.splice(0)) untick(box);
    stage.hurry(false);
    stop();
    for (const job of kept) putBack(job);
    stage.props.clear();
    stage.scrub();
    tidy();
    for (const timm of [...stage.everyone]) {
      timm.sign = timm.borrowed = timm.brush = timm.pose = undefined;
      if (timm !== lead) stage.leave(timm);
    }
    stage.recheck();
  }

  /** He sees to it in person. */
  async function comeOver({ scene }: Cue) {
    lead.pose = undefined;
    if (!stage.seen(lead.y, -20)) {
      const spot = spotIn(sectionInView());
      if (spot) await popUp(cue(scene, []), lead, spot.x, spot.line);
    }
    // Next to what the list is called, or on top of that where there is no room. Asked from further
    // down, he stays there.
    const name = [...form.querySelectorAll('legend')].find(legend => legend.checkVisibility())!;
    const { right, top, bottom } = stage.boxOf(name);
    if (!stage.seen(top, -10)) return;
    const hasRoom = right + 48 < stage.boxOf(turn.parentElement!.firstElementChild!).left;
    await (hasRoom ? stage.go(lead, right + 34, bottom - 4) : stage.go(lead, right - 14, top + 3));
  }

  // ── The word he can't stand ──────────────────────────────────────────────

  async function walkOut(act: Cue): Promise<Receipt> {
    const { scene } = act;
    for (const { box } of queue.splice(0)) untick(box);
    stage.hurry(false);
    const { left, right } = stage.page;
    const y = floorFor(stage, 90);
    const line = slot.plan(['read it again']);
    await scene.wait(stage.say(lead, 'make you a what?', 1.7));
    line.say('no');
    stage.say(lead, "DON'T CALL ME A MANAGER", 2.4, true);
    const many = clamp(Math.round((right - left) / 34), 8, 20);
    const cast = [lead];
    act.undo(() => {
      for (const timm of cast) timm.sign = timm.pose = undefined;
      for (const timm of cast) if (timm !== lead) stage.leave(timm);
      stage.say(lead, 'fine.', 1.4);
    });
    stage.go(lead, (left + right) / 2, y);
    await Promise.all(
      Array.from({ length: many }, async (_, i) => {
        const x = left + ((i + 0.5) / many) * (right - left);
        await scene.wait(i * 0.05);
        const timm = stage.hire({ x: stage.view.line - i * 6, y: stage.view.bottom + 44, scene });
        cast.push(timm);
        await stage.go(timm, x, y);
        timm.pose = 'sit';
        if (i % 3 === 1) timm.sign = ['no', 'NO', 'nope'][i % 2];
      })
    );
    lead.pose = 'sit';
    return {
      text: 'They are on strike. It says further down not to call him that.',
      press: { text: 'say sorry', then: makePeace },
    };
  }
  function makePeace() {
    putBack(kept.find(({ play }) => play === walkOut)!);
    tell('They are back at work.');
  }

  async function goHome({ scene }: Cue): Promise<Receipt> {
    slot.plan(['switch everything off']);
    await scene.wait(stage.say(lead, 'ok. shout if you need us.', 2));
    for (const job of kept) putBack(job);
    await stage.leave(lead);
    for (const { box } of queue.splice(0)) untick(box);
    sentHome = true;
    return { text: GONE, clean: true, press: { text: 'come back', then: comeBack } };
  }

  // ── His rounds ───────────────────────────────────────────────────────────

  /** The part of the page someone is reading. The eye ends up lower as the page runs out. */
  function sectionInView(): Section | undefined {
    const { page, view } = stage;
    const tall = view.bottom - view.top;
    const left = page.height - innerHeight - view.top;
    const eye = view.top + tall * mix(0.92, 0.42, clamp(left / tall));
    return page.sections.findLast(({ top, bottom }) => top < eye && bottom > view.top);
  }
  /** Next to its heading, where he is not in the way. */
  function spotIn(section?: Section) {
    if (!section) return;
    const { top, bottom } = section;
    const line =
      stage.page.ledges.find(
        ({ y }) =>
          y > Math.max(top - 12, stage.view.top + 44) && y < Math.min(bottom + 4, stage.view.bottom)
      ) ?? stage.page.ledges.find(({ y }) => stage.seen(y, -50));
    return line && { line, x: Math.min(line.right + 12, stage.page.width - 14) };
  }

  /** Seconds before he turns up. The marker shows what it does first, on a first visit. */
  let quiet = 2;
  try {
    if (!sessionStorage.getItem('teased')) quiet = 9;
  } catch {}
  function settle(seconds: number) {
    quiet = Math.max(quiet, seconds);
  }
  const nameOf = ({ name }: Section) => name.split(' ')[0];
  let scrolled = scrollY;
  let reading = '';
  /** Something to say to someone who has been away. */
  let greeting = from && `how was ${from}?`;
  if (from) met.add('intro');
  let isAway = false;
  const beat = setInterval(() => {
    quiet -= 0.25;
    if (Math.abs(scrollY - scrolled) > 2) {
      scrolled = scrollY;
      settle(0.7);
    }
    const inRoom = root.matches('[data-room]');
    if (isAway && !inRoom) greeting = 'so. who is it?';
    isAway = inRoom;
    const elsewhere =
      document.hidden || root.matches('[data-travelling], [data-dragging], [data-holding]');
    if (inRoom || elsewhere || sentHome || quiet > 0 || order || isOnStrike()) return;
    const here = sectionInView();
    if (!here) return;
    // He keeps the reader company. With nothing to do for a while, he sees to the next part.
    const moved = greeting || nameOf(here) !== reading || !stage.seen(lead.y);
    const later =
      !round && quiet < -7
        ? stage.page.sections.find(
            section => !met.has(nameOf(section)) && stage.seen(section.top + 20, -60)
          )
        : undefined;
    const to = moved ? here : later;
    if (!to) return;
    reading = nameOf(here);
    stopRound();
    for (const timm of [...stage.everyone])
      if (timm !== lead && timm.kind === 'timm' && !timm.goal) stage.leave(timm);
    makeRound(to, nameOf(to));
  }, 250);

  async function makeRound(section: Section, name: string) {
    const spot = spotIn(section);
    if (!spot) return;
    const scene = (round = stage.scene());
    const act = { ...cue(scene, roundUndo), section, line: spot.line, tally };
    if (stage.seen(lead.y, 0) && lead.x > 0) await stage.go(lead, spot.x, spot.line.y);
    else await popUp(act, lead, spot.x, spot.line);
    lead.facing = -1;
    if (greeting) {
      const line = greeting;
      greeting = undefined;
      await scene.wait(0.4);
      await scene.wait(stage.say(lead, line, 2.4) + 0.4);
    }
    if (met.has(name)) return void (round = undefined);
    await scene.wait(0.5);
    met.add(name);
    await rounds[name]?.(act);
    undo(roundUndo);
    lead.pose = 'sit';
    round = undefined;
    quiet = Math.max(quiet, 0);
  }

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
      const on = target as HTMLElement;
      if (fixAt(stage, pageX, pageY) || argue(stage, lead, pageX, pageY)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (sentHome || on.closest('a, button, input, label')) return;
      // On the list as well, so it is ticked there.
      if (on.closest('.tldr b')) return boxOf('shorter').click();
      const skill = on.closest('.skills li');
      if (!skill || getSelection()?.toString()) return;
      add({ play: skills[[...skill.parentElement!.children].indexOf(skill)], undo: [] });
    },
    { capture: true, signal }
  );

  // ── The bill ─────────────────────────────────────────────────────────────

  const bill = document.querySelector<HTMLElement>('.charge .tally');
  function clockIn() {
    tally.worked += stage.everyone.filter(
      ({ mode, kind }) => kind === 'timm' && mode !== 'stand'
    ).length;
    if (!bill) return;
    const { top } = bill.getBoundingClientRect();
    if (bill.textContent && (top > innerHeight || top < 0)) return;
    const span = (seconds: number) => {
      const minutes = Math.floor(seconds / 60);
      const rest = Math.floor(seconds % 60);
      return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} s`]
        .filter(Boolean)
        .join(' ');
    };
    const { orders: given, worked } = tally;
    const text = given
      ? `So far you've had ${given === 1 ? 'one thing' : `${given} things`} done. All of them added up, they worked ${span(worked)} on it. You owe them nothing.`
      : "So far you haven't had anything done. They've been sitting here the whole time.";
    if (bill.textContent !== text) bill.textContent = text;
  }
  clockIn();
  const clock = setInterval(clockIn, 1000);

  signal.addEventListener('abort', () => {
    clearInterval(beat);
    clearInterval(clock);
    putAllBack();
    slot.rest(HOW, false);
  });

  for (const box of first) if (box.checked) onTick(box);
}

const GONE = "They've gone home. The page is only a page now.";
function wakeUp() {
  if (sentHome) untick(boxOf('home'));
  sentHome = false;
}
function comeBack(box?: HTMLInputElement | Event) {
  wakeUp();
  const isTicked = box instanceof HTMLInputElement && box.checked;
  if (isTicked) mark(box, 'next');
  again?.(isTicked ? [box] : []);
}
/** How the page wakes them again. */
let again: ((boxes: HTMLInputElement[]) => void) | undefined;
export const onReturn = (wake: (boxes: HTMLInputElement[]) => void) => (again = wake);
