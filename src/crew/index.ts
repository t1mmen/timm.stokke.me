/**
 * 2026. The page looks after itself, more or less: there is a crew in it, and it takes orders.
 * Loaded when the page has nothing better to do, and gone without a trace in any other year.
 */
import { clamp, mix } from '../lib/math';
import { grave, guess, listen, translate } from './guess';
import { find, fixAt, forget, orders, refuse, sorry, type Cue } from './orders';
import { argue, popUp, rounds, type Tally } from './rounds';
import { makeSlot } from './slot';
import { makeStage, type Scene } from './stage';
import type { Section } from './read';

const root = document.documentElement;
const form = document.querySelector<HTMLFormElement>('.ask')!;
const field = form.querySelector('input')!;
const crew = Number(form.dataset.hands);

/** Kept while you go to another year and back. */
const tally: Tally = { began: Date.now(), orders: 0, worked: 0, thrown: 0 };
const met = new Set<string>();
const tried = new Set<string>();
let sentHome = false;
const BACK = 'come back';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const SMALL = ['no', 'not again', "I'm fine", 'put me down', 'wheee'];

export function start(signal: AbortSignal, first?: string, from?: string) {
  const slot = makeSlot(form.querySelector('.slot')!, field, ask);
  form.addEventListener('submit', submit, { signal });
  if (sentHome) return offerReturn();
  const stage = makeStage(signal, () => putBack());
  const lead = stage.hire({ x: -60, y: 0, speed: 240, facing: -1 });
  /** How to undo what is going on now, what goes on until the next thing, and what was asked for. */
  const undoing = { now: [], passing: [], kept: [] } as Record<string, (() => void)[]>;
  const undo = (list: (() => void)[]) => {
    for (const how of list.splice(0).reverse()) how();
  };
  let order: Scene | undefined;
  let round: Scene | undefined;
  let strike: Scene | undefined;

  const more = () => {
    const fresh = orders.filter(({ chip }) => chip && !tried.has(chip)).map(({ chip }) => chip!);
    return (fresh.length > 2 ? fresh : orders.flatMap(({ chip }) => chip ?? [])).slice(0, 3);
  };
  const cue = (scene: Scene, said = ''): Cue => ({
    stage,
    scene,
    slot,
    lead,
    said,
    crew,
    undo: how => undoing.now.push(how),
  });

  /** One thing at a time. What earlier orders did to the page stays done. */
  function stop() {
    const wasBusy = order;
    for (const scene of [order, round, strike]) scene?.stop();
    order = round = strike = undefined;
    undo(undoing.now);
    undo(undoing.passing);
    stage.halt(lead);
    lead.borrowed = undefined;
    if (!wasBusy) return;
    forget();
    // Upside down is a place to be. Halfway there is not.
    for (const word of stage.page.words)
      if (word.dx || word.dy || word.away || word.turn !== Math.PI) stage.drop(word);
    for (const timm of [...stage.everyone]) if (timm !== lead) stage.leave(timm);
  }
  /** Everything the way it was, whatever they were in the middle of. */
  function reset() {
    stop();
    undo(undoing.kept);
    forget();
    stage.props.clear();
    stage.scrub();
    for (const word of stage.page.words) stage.drop(word);
    for (const timm of [...stage.everyone]) {
      timm.sign = timm.borrowed = timm.brush = timm.pose = undefined;
      if (timm !== lead) stage.leave(timm);
    }
    stage.recheck();
  }
  function putBack() {
    reset();
    slot.offer(more(), 'Everything is the way it was.');
  }
  /** Whether the page would look any different if it was all put back. */
  const isChanged = () =>
    undoing.kept.length + undoing.passing.length > 0 ||
    stage.page.words.some(({ painted, loose }) => painted || loose) ||
    stage.everyone.some(({ kind }) => kind === 'dog');

  // ── Orders ───────────────────────────────────────────────────────────────

  async function ask(typed: string) {
    field.value = '';
    const { text: said, isNorsk } = translate(typed);
    if (sentHome) {
      sentHome = false;
      return again?.(said === BACK ? undefined : typed);
    }
    if (slot.answer(said)) return;
    // On a phone the keyboard is in the way of the show.
    if (matchMedia('(pointer: coarse)').matches) field.blur();
    const isJoke = !grave.test(typed);
    if (isJoke) {
      if (/\b(undo|(put|bring|get|take) \w+ back|back to normal|reset|restore)\b/i.test(said))
        return putBack();
      if (/\b(stop|go home|go away|leave|quit|enough)\b/i.test(said)) {
        reset();
        return goHome();
      }
      if (strike) {
        if (sorry.test(said)) return makePeace();
        stage.say(lead, 'no.', 1.6);
        return;
      }
      if (refuse.test(said)) return walkOut();
    }
    const found = isJoke ? find(said) : undefined;
    if (found?.chip) tried.add(found.chip);
    stop();
    const scene = (order = stage.scene());
    const act = cue(scene, said);
    tally.orders++;
    // Nobody has to be asked for an order after giving one.
    met.add('intro');
    await comeOver(act);
    if (isNorsk) await scene.wait(stage.say(lead, 'ja ja. skal bli.', 1.3));
    const receipt = await (isJoke ? (found?.play ?? guess(said, tried)) : listen)(act);
    if (!scene.alive) return;
    order = undefined;
    if (receipt.clean) undo(undoing.now);
    else (receipt.passing ? undoing.passing : undoing.kept).push(...undoing.now.splice(0));
    slot.receipt({ ...receipt, clean: !isChanged() }, putBack, isJoke ? more() : []);
    lead.busy = false;
    stage.recheck();
    settle(6);
  }

  /** He takes the order in person. */
  async function comeOver({ scene }: Cue) {
    lead.pose = undefined;
    if (!stage.seen(lead.y, -20)) {
      const spot = spotIn(sectionInView());
      if (spot) await popUp(cue(scene), lead, spot.x, spot.line);
    }
    // On top of the box, where he can read it. Asked from further down, he takes it from there.
    const { right, top } = stage.boxOf(form.querySelector('div')!);
    const label = stage.boxOf(form.querySelector('label')!);
    const x = right - 84;
    // On a phone the question goes all the way across, and he would be standing in it.
    const y = label.right > x - 14 ? label.top + 4 : top;
    if (stage.seen(top, -10)) await stage.go(lead, x, y);
  }

  // ── The word he can't stand ──────────────────────────────────────────────

  async function walkOut() {
    reset();
    const scene = (strike = stage.scene());
    const act = cue(scene);
    const { left, right } = stage.page;
    const y = stage.view.bottom - 2;
    slot.plan(['no']);
    await scene.wait(stage.say(lead, 'what did you call me?', 1.7));
    stage.say(lead, "DON'T CALL ME A MANAGER", 2.4, true);
    const many = clamp(Math.round((right - left) / 34), 8, 20);
    stage.go(lead, (left + right) / 2, y);
    await Promise.all(
      Array.from({ length: many }, async (_, i) => {
        const x = left + ((i + 0.5) / many) * (right - left);
        await scene.wait(i * 0.05);
        const timm = stage.hire({ x: stage.view.line - i * 6, y: stage.view.bottom + 44, scene });
        await stage.go(timm, x, y);
        timm.pose = 'sit';
        if (i % 3 === 1) timm.sign = ['no', 'NO', 'nope'][i % 2];
      })
    );
    act.undo(() => {
      for (const timm of stage.everyone) timm.sign = undefined;
    });
    lead.pose = 'sit';
    slot.receipt(
      { text: 'They are on strike. It says on the page not to call him that.', clean: true },
      putBack,
      ['say sorry']
    );
  }
  async function makePeace() {
    const scene = strike!;
    await scene.wait(stage.say(lead, 'fine.', 1.2));
    stop();
    stage.say(lead, 'what needs doing?', 1.8);
    for (const timm of [...stage.everyone]) if (timm !== lead) stage.leave(timm);
    slot.offer(more(), 'They are back at work.');
  }

  function goHome() {
    sentHome = true;
    stage.say(lead, 'ok. shout if you need us.', 2);
    slot.offer([]);
    setTimeout(() => {
      if (signal.aborted) return;
      stage.leave(lead);
      offerReturn();
    }, 2000);
  }
  function offerReturn() {
    slot.receipt(
      { text: "They've gone home. The page is only a page now.", clean: true },
      () => {},
      ['come back']
    );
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
    if (inRoom || elsewhere || sentHome || quiet > 0 || order || strike) return;
    const now = sectionInView();
    if (!now) return;
    // He keeps the reader company. With nothing to do for a while, he sees to the next part.
    const moved = greeting || nameOf(now) !== reading || !stage.seen(lead.y);
    const next =
      !round && quiet < -7
        ? stage.page.sections.find(
            section => !met.has(nameOf(section)) && stage.seen(section.top + 20, -60)
          )
        : undefined;
    const to = moved ? now : next;
    if (!to) return;
    reading = nameOf(now);
    stop();
    for (const timm of [...stage.everyone])
      if (timm !== lead && timm.kind === 'timm' && !timm.goal) stage.leave(timm);
    makeRound(to, nameOf(to));
  }, 250);

  async function makeRound(section: Section, name: string) {
    const spot = spotIn(section);
    if (!spot) return;
    const scene = (round = stage.scene());
    const act = { ...cue(scene), section, line: spot.line, tally };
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
    undo(undoing.now);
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
      if (on.closest('a, button, input')) return;
      if (on.closest('.tldr b')) return void ask('the short version');
      const skill = on.closest('.skills li');
      if (!skill || getSelection()?.toString()) return;
      const chips = [
        'lead the way',
        'pass it on',
        'sketch it first',
        'move it one pixel',
        'one small fix',
        'touch production',
      ];
      ask(chips[[...skill.parentElement!.children].indexOf(skill)]);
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
      ? `So far you gave ${given === 1 ? 'one order' : `${given} orders`}. All of them added up, they worked ${span(worked)} on it. You owe them nothing.`
      : "So far you haven't asked for anything. They've been sitting here the whole time.";
    if (bill.textContent !== text) bill.textContent = text;
  }
  clockIn();
  const clock = setInterval(clockIn, 1000);

  signal.addEventListener('abort', () => {
    clearInterval(beat);
    clearInterval(clock);
    reset();
  });

  function submit(event: Event) {
    event.preventDefault();
    const said = field.value.trim();
    if (said) return void ask(said);
    field.focus();
    if (!sentHome && !order && !strike) stage.say(lead, pick(['go on.', 'yes?', 'anything.']), 1.6);
  }
  slot.offer(['make it pink', ...more()].slice(0, 4));
  if (first) ask(first);
}

/** How the page wakes them again. */
let again: ((said?: string) => void) | undefined;
export const onReturn = (wake: (said?: string) => void) => (again = wake);
