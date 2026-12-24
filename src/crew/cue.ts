/** What every scene is made of. */
import { clamp, soft } from '../lib/math';
import { everyday, type HatName } from './hats';
import type { Ledge, Word } from './read';
import { TALL, type Prop, type Scene, type Stage, type Timm } from './stage';
import { drawTag, type Spot } from './tag';

export interface Cue {
  stage: Stage;
  scene: Scene;
  /** The one who hides, and who does the talking. */
  lead: Timm;
  /** How many of them there are: one for each day something got made this year. */
  crew: number;
  /** What was touched. */
  el: HTMLElement;
  /** Things done to the page, undone when the scene is over or called off. */
  undo(how: () => void): void;
}
/** Something Timm says about himself, as they understand it. */
export interface Act {
  play(cue: Cue): Promise<void>;
  /** What there is to see, for whoever can't. */
  told: string;
}

export const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
export const say = (cue: Cue, timm: Timm, text: string, seconds?: number, shout?: boolean) =>
  cue.scene.wait(cue.stage.say(timm, text, seconds, shout) + 0.2);

/** Puts something on the page, until the scene is over or the answer is called. */
export function show({ stage, undo }: Cue, draw: Prop, isInFront = false) {
  const on = isInFront ? stage.fronts : stage.props;
  on.add(draw);
  const away = () => void on.delete(draw);
  undo(away);
  return away;
}
/** Puts a name on something, and how sure they are. */
export function label(cue: Cue, where: () => Spot, name: string) {
  const { stage, undo } = cue;
  let since = stage.clock;
  let now = name;
  const away = show(
    cue,
    (on, clock) => drawTag(on, where(), now, clamp((clock - since) * 4), stage.page.width),
    true
  );
  const sign = () => {
    const { x, y, w, h } = where();
    return { x, y: y - 17, w: Math.max(w, 80), h: h + 17 };
  };
  stage.signs.add(sign);
  const forget = () => void stage.signs.delete(sign);
  undo(forget);
  return {
    say(name: string) {
      now = name;
      since = stage.clock;
    },
    away() {
      away();
      forget();
    },
  };
}
/** `step` gets a number that goes from 0 to 1 in this many seconds. */
export function over(scene: Scene, seconds: number, step: (part: number) => void) {
  let t = 0;
  return scene.each(dt => {
    t = Math.min(1, t + dt / seconds);
    step(t);
    return t === 1;
  });
}

// ── Where things are ───────────────────────────────────────────────────────

export const wordsIn = ({ page }: Stage, el: Element) =>
  page.words.filter(({ range }) => el.contains(range.startContainer));

export interface Line extends Ledge {
  words: Word[];
}
/** The edge of what was touched: of the photo, the name of the skill, or the last line of the words. */
export function lineOf(stage: Stage, el: Element): Line {
  const photo = el.querySelector('.photos figure > img');
  const on = photo ?? el.querySelector('h3') ?? el;
  const all = photo ? [] : wordsIn(stage, on);
  const last = all.at(-1);
  if (!last) {
    const { left, right, top } = stage.boxOf(on);
    return { left, right, y: photo ? top : top + 5, words: [] };
  }
  const words = all.filter(({ baseline }) => Math.abs(baseline - last.baseline) < 3);
  return {
    left: Math.min(...words.map(({ x }) => x)),
    right: Math.max(...words.map(({ x, width }) => x + width)),
    y: last.top,
    words,
  };
}
export const inside = ({ page }: Stage, x: number, margin = 16) =>
  clamp(x, margin, page.width - margin);

/** What there is to read. On a phone on its side that may be all just above. */
export function inView({ page, view }: Stage) {
  const from = (top: number) =>
    page.words.filter(({ y, height }) => y + height > top && y + height < view.bottom - 10);
  const near = from(view.top + 10);
  return near.length > 12 ? near : from(view.top - innerHeight);
}
/** Somewhere to stand: on the text, and on the bottom of the screen when there is little of it. */
export function linesInView({ page, view }: Stage): Ledge[] {
  const lines = page.ledges.filter(({ y }) => y > view.top + TALL && y < view.bottom - 4);
  if (lines.length < 3) lines.push({ left: page.left, right: page.right, y: view.bottom - 5 });
  return lines;
}
/** Asked for, so it may be brought into view. */
export async function bring({ stage, scene }: Cue, el: Element, margin = 60) {
  const { top, bottom } = stage.boxOf(el);
  const { view } = stage;
  const up = top - view.top - margin;
  // As little as it takes, and never past the top of it.
  const by = up < 0 ? up : Math.min(up, Math.max(0, bottom - view.bottom + 12));
  if (Math.abs(by) < 4) return;
  scrollBy({ top: by, behavior: 'smooth' });
  await scene.wait(0.8);
}

// ── Who is in it ───────────────────────────────────────────────────────────

/** Out from behind the time line, or in from the side when that is nearer to the work. */
export async function enlist(
  { stage, scene }: Cue,
  i: number,
  to: { x?: number; y: number },
  hat: HatName | undefined = pick(everyday)
) {
  const { view, page } = stage;
  const near = stage.seen(to.y, 40);
  await scene.wait(near ? i * 0.018 : Math.random() * 0.6);
  const left = (to.x ?? i % 2) < page.width / 2;
  return stage.hire(
    near
      ? { x: view.line - Math.random() * 70, y: view.bottom + TALL + 6, hat, scene, facing: -1 }
      : { x: left ? -20 : page.width + 20, y: to.y, hat, scene }
  );
}
/** Someone comes along, and is there. */
export async function call(cue: Cue, i: number, x: number, y: number, hat?: HatName) {
  const timm = await enlist(cue, i, { x, y }, hat);
  await cue.stage.go(timm, x, y);
  timm.facing = timm.x > cue.lead.x ? -1 : 1;
  return timm;
}
/** The one with the wig. Nothing is done before he says so. */
export async function judge(cue: Cue, x: number, y: number) {
  const timm = await enlist(cue, 0, { x, y }, 'judge');
  timm.speed = 300;
  await cue.stage.go(timm, x, y);
  timm.facing = timm.x > cue.lead.x ? -1 : 1;
  return timm;
}
/** Out from where he hid, or from behind the time line when that is out of sight. */
export async function comeOver({ stage, lead }: Cue, x: number, y: number) {
  const isHidden = lead.behind !== undefined;
  lead.behind = lead.pose = undefined;
  if (!isHidden && (!stage.seen(lead.y, 10) || lead.x < 0 || lead.x > stage.page.width))
    Object.assign(lead, { x: stage.view.line - 30, y: stage.view.bottom + TALL, mode: 'stand' });
  await stage.go(lead, x, y);
}

/** Neighbours go to the same pair of hands. */
export function share<T>(things: T[], hands: number): T[][] {
  const size = Math.max(1, Math.ceil(things.length / hands));
  return Array.from({ length: Math.ceil(things.length / size) }, (_, i) =>
    things.slice(i * size, (i + 1) * size)
  );
}

interface Load {
  wide: number;
  hands: number;
  /** Where their feet are, and where they stop. */
  y: number;
  middle: number;
  /** Its bottom, or its middle, at 0, 0. */
  draw(on: CanvasRenderingContext2D, clock: number, isThere: boolean): void;
  speed?: number;
}
/** Something large comes in through the side, on as many shoulders as it takes. */
export async function carry(cue: Cue, { wide, hands, y, middle, draw, speed = 230 }: Load) {
  const { stage, scene } = cue;
  let x = stage.page.width + wide / 2 + 40;
  let isThere = false;
  const team = Array.from({ length: hands }, (_, i) => {
    const off = (i / (hands - 1) - 0.5) * wide * 0.8;
    const timm = stage.hire({ x: x + off, y, facing: -1, hat: pick(everyday), scene, busy: true });
    return { timm, off };
  });
  const away = show(cue, (on, clock) => {
    on.save();
    on.translate(x, y - TALL - (isThere ? 0 : Math.abs(Math.sin(x / 13)) * 3));
    draw(on, clock, isThere);
    on.restore();
  });
  const fire = () => team.forEach(({ timm }) => stage.fire(timm));
  cue.undo(fire);
  const walk = async (to: number) => {
    isThere = false;
    await scene.each(dt => {
      x += Math.sign(to - x) * Math.min(Math.abs(to - x), speed * dt);
      const has = x === to;
      for (const { timm, off } of team) {
        timm.x = x + off;
        timm.stride += speed * dt;
        timm.mode = has ? 'stand' : 'run';
        timm.pose = has ? 'reach' : undefined;
        timm.facing = -1;
      }
      return has;
    });
    isThere = true;
  };
  await Promise.all([
    walk(middle),
    scene.wait(0.5).then(() => stage.say(team[hands >> 1].timm, 'left. LEFT. your other left.', 2)),
  ]);
  return {
    team: team.map(({ timm }) => timm),
    async out() {
      await walk(-wide / 2 - 60);
      away();
      fire();
    },
  };
}

/** Everything goes into one point, or comes back out of it. */
export function squeeze(
  { stage, scene }: Cue,
  words: Word[],
  point: { x: number; y: number },
  isIn: boolean,
  seconds: number,
  also?: (part: number) => void
) {
  const far = ({ x, y }: Word) => Math.hypot(x - point.x, y - point.y);
  const most = Math.max(1, ...words.map(far));
  for (const word of words) {
    stage.lift(word);
    word.away = false;
  }
  return over(scene, seconds, t => {
    for (const word of words) {
      const late = (isIn ? 1 - far(word) / most : far(word) / most) * 0.45;
      const gone = clamp((t - late) / 0.55);
      const part = isIn ? gone ** 2.4 : 1 - soft(gone);
      word.dx = (point.x - word.x - word.width / 2) * part;
      word.dy = (point.y - word.baseline) * part;
      word.size = 1 - part * 0.95;
      word.turn = part * 5 * Math.sign(word.dx || 1);
      word.away = isIn && t === 1;
    }
    also?.(isIn ? clamp(t * 1.15) ** 2 : 1 - soft(t));
  });
}
