/** What he gets up to in each part of the page, when nobody has asked for anything. */
import { clamp } from '../lib/math';
import { enlist, ghostwrite, judge, type Cue } from './orders';
import type { Ledge, Section } from './read';
import { TALL, type Stage, type Timm } from './stage';
import { drawTag } from './tag';

/** How the visit has gone, for the ones who keep count. */
export interface Tally {
  began: number;
  orders: number;
  /** Seconds, all of them together. */
  worked: number;
  thrown: number;
}
export interface Round extends Cue {
  section: Section;
  /** Where he stands. */
  line: Ledge;
  tally: Tally;
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const wait = (cue: Cue, text: string, seconds?: number) =>
  cue.scene.wait(cue.stage.say(cue.lead, text, seconds) + 0.25);

// ── What is in the photos ──────────────────────────────────────────────────

interface Sight {
  photo: number;
  /** As parts of the photo. */
  at: [left: number, top: number, right: number, bottom: number];
  name: string;
  sure: number;
}
/** He is very sure. */
const sights: Sight[] = [
  { photo: 0, at: [0.3, 0.2, 0.62, 0.35], name: 'sunglasses', sure: 99 },
  { photo: 1, at: [0.2, 0.4, 0.8, 0.95], name: 'good girl', sure: 100 },
  { photo: 2, at: [0.08, 0.18, 0.55, 0.65], name: 'phone', sure: 97 },
  { photo: 3, at: [0.5, 0.1, 0.98, 0.7], name: 'dog', sure: 99 },
  { photo: 3, at: [0.1, 0.1, 0.5, 0.7], name: 'also dog', sure: 81 },
  { photo: 4, at: [0.1, 0.58, 0.42, 0.99], name: "doesn't hate him", sure: 94 },
  { photo: 5, at: [0.03, 0.03, 0.97, 0.5], name: 'curtains', sure: 88 },
];
let labels: { sight: Sight; since: number; asked: number }[] = [];
/** When a photo was last picked, on the clock of the stage. */
let lastShown = -9;

function placeOf(stage: Stage, { photo, at }: Sight) {
  const { left, right, top, bottom } = stage.page.photos[photo];
  const [l, t, r, b] = at;
  const wide = right - left;
  const tall = bottom - top;
  return { x: left + l * wide, y: top + t * tall, w: (r - l) * wide, h: (b - t) * tall };
}
const drawLabels = (stage: Stage) => (on: CanvasRenderingContext2D, clock: number) => {
  // Someone picked one to look at, and wants to see it. Afterwards they glide back to their places.
  const wall = stage.page.photos[0].el.closest('ul')!;
  if (wall.matches('[data-shown]')) lastShown = clock;
  if (clock - lastShown < 1) return;
  for (const { sight, since } of labels) {
    const part = clamp((clock - since) * 4);
    drawTag(on, placeOf(stage, sight), `${sight.name} ${sight.sure}%`, part, stage.page.width);
  }
};
/** Tell him he is wrong, and he will tell you how sure he is. */
export function argue(stage: Stage, lead: Timm, x: number, y: number) {
  const isOn = (left: number, top: number, right: number, bottom: number) =>
    x > left && x < right && y > top && y < bottom;
  // The label itself, or a photo he hasn't been asked about yet. After that it opens as usual.
  const label =
    labels.findLast(({ sight }) => {
      const box = placeOf(stage, sight);
      return isOn(box.x, box.y - 18, box.x + box.w, box.y + 20);
    }) ??
    labels.findLast(({ sight, asked }) => {
      const { left, top, right, bottom } = stage.page.photos[sight.photo];
      return !asked && isOn(left, top, right, bottom);
    });
  if (!label) return false;
  const { sight } = label;
  label.asked++;
  label.since = stage.clock;
  const wrong = { phone: 'zucchini', 'also dog': 'man', curtains: 'canyon' }[sight.name];
  if (!wrong)
    stage.say(
      lead,
      sight.name === 'good girl'
        ? 'no questions about this one.'
        : pick(["that's what it says.", 'I stand by it.', `it's ${sight.sure}%. look.`]),
      1.8
    );
  else if (label.asked === 1) {
    sight.sure = 99;
    stage.say(
      lead,
      `it's ${sight.name === 'phone' ? 'a phone. he is on the phone' : sight.name}.`,
      1.8
    );
  } else if (label.asked === 2) {
    sight.sure = 100;
    stage.say(lead, 'I checked again.', 1.6);
  } else {
    sight.name = wrong;
    sight.sure = 51;
    stage.say(lead, "you're absolutely right!", 2.2);
  }
  return true;
}

async function lookAtPhotos(cue: Round) {
  const { stage, scene, lead, undo } = cue;
  const draw = drawLabels(stage);
  stage.props.add(draw);
  undo(() => {
    stage.props.delete(draw);
    labels = [];
  });
  await wait(cue, 'let me see what we have here.', 1.8);
  for (const sight of sights) {
    const { x, y, w } = placeOf(stage, sight);
    if (!stage.seen(y, -10)) continue;
    const top = stage.page.photos[sight.photo].top;
    await stage.go(lead, x + w / 2, top);
    lead.pose = 'peer';
    await scene.wait(0.35);
    labels.push({ sight, since: stage.clock, asked: 0 });
    await scene.wait(0.55);
    lead.pose = undefined;
    if (sight.name === 'also dog') stage.say(lead, 'two dogs.', 1.2);
  }
  await scene.wait(0.4);
  await wait(cue, 'nailed it. tap one if you disagree.', 3);
  await scene.wait(14);
  stage.props.delete(draw);
  labels = [];
}

// ── The rest of the page ───────────────────────────────────────────────────

async function wakeUp(cue: Round) {
  const { stage, scene, lead } = cue;
  await scene.wait(1.6);
  lead.pose = 'wave';
  await wait(cue, 'psst.', 1.1);
  lead.pose = undefined;
  await wait(cue, 'anything you want changed?', 2.6);
  lead.pose = 'sit';
  await scene.wait(9);
  stage.say(lead, "I'm not busy.", 1.8);
}

async function showSkills(cue: Round) {
  const { scene, lead, section, stage, undo } = cue;
  await wait(cue, "he can't wear all of these at once.", 2.2);
  const cards = [...section.el.querySelectorAll<HTMLElement>('li')].filter(li =>
    stage.seen(stage.boxOf(li).top, -30)
  );
  const li = cards[1] ?? cards[0];
  const emoji = li?.querySelector<HTMLElement>('.emoji');
  if (!emoji) return;
  const { left, top } = stage.boxOf(li);
  await stage.go(lead, left + 9, top + 8);
  emoji.style.visibility = 'hidden';
  lead.borrowed = emoji.textContent!.trim();
  const back = () => {
    emoji.style.visibility = '';
    lead.borrowed = undefined;
  };
  undo(back);
  lead.pose = 'reach';
  await scene.wait(0.8);
  lead.pose = undefined;
  await wait(cue, 'press one. somebody will come and do it.', 3.4);
  await scene.wait(4);
  back();
}

async function offerSummary(cue: Round) {
  await wait(cue, 'I can make the whole page shorter.', 2.2);
  await wait(cue, 'press TLDR. nothing can go wrong.', 3);
}

async function helpWithWriting(cue: Round) {
  const { stage, scene, lead } = cue;
  await wait(cue, 'he wrote these himself.', 1.8);
  await scene.wait(0.6);
  await ghostwrite(cue);
  lead.pose = 'reach';
  await scene.wait(0.5);
  lead.pose = undefined;
  stage.say(lead, 'every week.', 1.6);
}

/** "Something better, without making something else worse." Somebody has to check. */
async function review(cue: Round) {
  const { stage, scene, lead, line, tally } = cue;
  const wig = await judge(cue, line.right + 34, line.y);
  wig.facing = -1;
  await scene.wait(0.3);
  await scene.wait(stage.say(wig, 'anything to report?', 1.6));
  const { orders } = tally;
  if (!orders) {
    await wait(cue, 'nobody has asked us for anything.', 2.2);
    await scene.wait(stage.say(wig, 'then nothing got worse.', 2));
  } else {
    await wait(cue, orders === 1 ? 'one order.' : `${orders} orders.`, 1.4);
    await scene.wait(stage.say(wig, 'better or worse?', 1.5));
    await wait(cue, '…different.', 1.6);
  }
  wig.pose = 'stomp';
  await scene.wait(0.35);
  wig.pose = undefined;
  await scene.wait(stage.say(wig, 'net positive. barely.', 2));
  await stage.leave(wig);
}

async function pointAtHim(cue: Round) {
  const { stage, scene, lead, section } = cue;
  const mail = section.el.querySelector('a')!;
  const { left, right, top } = stage.boxOf(mail);
  await stage.go(lead, (left + right) / 2, top + 14);
  lead.pose = 'wave';
  await wait(cue, 'this one goes to the real Timm.', 2.4);
  lead.pose = undefined;
  await wait(cue, 'he answers. slower than us, but he means it.', 3.2);
  await scene.wait(1);
}

async function seeHimself(cue: Round) {
  const { scene, lead } = cue;
  lead.pose = 'peer';
  await scene.wait(1);
  await wait(cue, 'is that… me?', 2);
  lead.pose = undefined;
  await wait(cue, "don't zoom out.", 2.4);
}

async function ownUp(cue: Round) {
  const { stage, scene, lead, crew } = cue;
  await wait(cue, 'see where it goes up at the end?', 2);
  await wait(cue, `that's us. ${crew} days of it.`, 2.4);
  const { view } = stage;
  const other = await enlist(cue, 0, { x: view.line - 40, y: view.bottom - 2 }, 'builder');
  await stage.go(other, view.line - 60, view.bottom - 1);
  other.pose = 'wave';
  await scene.wait(stage.say(other, "we're not done.", 2));
  lead.pose = 'sit';
  await stage.leave(other);
}

export const rounds: Record<string, (cue: Round) => Promise<void>> = {
  intro: wakeUp,
  photos: lookAtPhotos,
  skills: showSkills,
  tldr: offerSummary,
  writing: helpWithWriting,
  philosophy: review,
  contact: pointAtHim,
  charge: seeHimself,
  'about-line': ownUp,
};

/** Up from behind the line he is going to stand on. */
export async function popUp({ stage, scene }: Cue, lead: Timm, x: number, line: Ledge) {
  Object.assign(lead, { x, behind: line.y, mode: 'stand', goal: undefined, arrived: undefined });
  let t = 0;
  await scene.each(dt => {
    t = Math.min(1, t + dt * 2.2);
    lead.y = line.y + (1 - t) * TALL * 1.15;
    lead.pose = Math.floor(t * 6) % 2 ? 'climb0' : 'climb1';
    return t === 1;
  });
  lead.y = line.y;
  lead.pose = lead.behind = undefined;
  lead.since = 0;
}
