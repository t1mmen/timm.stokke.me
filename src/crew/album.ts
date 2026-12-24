/** What is in his photos, as told by those who weren't there. Marley's is left alone. */
import { clamp, dice, mix } from '../lib/math';
import { floorUnder, tumble } from './life';
import {
  bring,
  call,
  carry,
  comeOver,
  enlist,
  inside,
  label,
  lineOf,
  over,
  pick,
  say,
  show,
  type Act,
  type Cue,
} from './cue';
import type { HatName } from './hats';
import { TALL, type Stage, type Timm } from './stage';
import { drawTag } from './tag';
import { drawHorse, drawZucchini, type } from './things';

// ── What they see in them ──────────────────────────────────────────────────

interface Sight {
  photo: number;
  /** As parts of the photo. */
  at: [left: number, top: number, right: number, bottom: number];
  name: string;
  sure: number;
}
/** He is very sure. Nothing on Marley's, which is the second. */
const sights: Sight[] = [
  { photo: 0, at: [0.28, 0.29, 0.6, 0.43], name: 'sunglasses', sure: 99 },
  { photo: 2, at: [0.08, 0.18, 0.55, 0.65], name: 'phone', sure: 97 },
  { photo: 3, at: [0.5, 0.1, 0.98, 0.7], name: 'dog', sure: 99 },
  { photo: 3, at: [0.02, 0.1, 0.5, 0.7], name: 'also dog', sure: 81 },
  { photo: 4, at: [0.1, 0.58, 0.42, 0.99], name: "doesn't hate him", sure: 94 },
  { photo: 5, at: [0.03, 0.03, 0.97, 0.5], name: 'curtains', sure: 88 },
];
let labels: { sight: Sight; since: number; asked: number }[] = [];
/** Seconds they wait for someone to disagree. */
let patience = 0;

function placeOf(stage: Stage, { photo, at }: Sight) {
  const { left, right, top, bottom } = stage.page.photos[photo];
  const [l, t, r, b] = at;
  const wide = right - left;
  const tall = bottom - top;
  return { x: left + l * wide, y: top + t * tall, w: (r - l) * wide, h: (b - t) * tall };
}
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
  patience = 7;
  const wrong = { phone: 'zucchini', 'also dog': 'man', curtains: 'canyon' }[sight.name];
  if (!wrong)
    stage.say(
      lead,
      pick(["that's what it says.", 'I stand by it.', `it's ${sight.sure}%. look.`]),
      1.8
    );
  else if (label.asked === 1) {
    sight.sure = 99;
    const what = sight.name === 'phone' ? 'a phone. he is on the phone' : sight.name;
    stage.say(lead, `it's ${what}.`, 1.8);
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

async function photos(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const wall = el.closest('section')!.querySelector('ul')!;
  // What he says about them would be under them.
  const isOpen = () => wall.matches('[data-shown]');
  await bring(cue, wall, 90);
  const { right, y } = lineOf(stage, el);
  await comeOver(cue, inside(stage, right + 14), y);
  await say(cue, lead, 'let me see what we have here.', 1.8);
  show(
    cue,
    (on, clock) => {
      if (isOpen()) return;
      for (const { sight, since } of labels) {
        const part = clamp((clock - since) * 4);
        drawTag(on, placeOf(stage, sight), `${sight.name} ${sight.sure}%`, part, stage.page.width);
      }
    },
    true
  );
  cue.undo(() => void (labels = []));
  for (const sight of sights) {
    const { x, y, w } = placeOf(stage, sight);
    if (!stage.seen(y, -10)) continue;
    await stage.go(lead, x + w / 2, stage.page.photos[sight.photo].top);
    lead.pose = 'peer';
    await scene.wait(0.35);
    labels.push({ sight, since: stage.clock, asked: 0 });
    await scene.wait(0.55);
    lead.pose = undefined;
    if (sight.name === 'also dog') stage.say(lead, 'two dogs.', 1.2);
  }
  await scene.wait(0.4);
  await say(cue, lead, 'nailed it. tap one if you disagree.', 3);
  patience = 7;
  await scene.each(dt => (patience -= dt) < 0 || isOpen());
}

// ── In front of one, when it is open ───────────────────────────────────────

/** Its bottom edge is the stage. */
async function floorOf(cue: Cue) {
  const { stage, scene, el } = cue;
  const photo = el.querySelector('img')!;
  // They wait until it hangs still, and until it has been looked at.
  await scene.each(() => !document.getAnimations().some(({ id }) => id === 'glide'));
  await scene.wait(0.5);
  stage.recheck();
  await scene.wait(0.3);
  const { left, right, bottom } = stage.boxOf(photo);
  const y = Math.min(bottom - 1, stage.view.bottom - 4);
  return { left, right, y, middle: (left + right) / 2, top: stage.boxOf(photo).top };
}

async function canada(cue: Cue) {
  const { stage, scene, lead } = cue;
  const { left, right, y, middle, top } = await floorOf(cue);
  await comeOver(cue, left + 22, y);
  await say(cue, lead, 'one Canada, coming up.', 1.6);
  const trees = [0.24, 0.5, 0.76, 0.93].map(async (part, i) => {
    const timm = await enlist(cue, i * 7, { x: middle, y }, i % 2 ? 'cap' : 'builder');
    timm.bears = i === 2 ? '🦫' : '🌲';
    await stage.go(timm, mix(left, right, part), y);
    timm.facing = i % 2 ? -1 : 1;
    return timm;
  });
  const team = await Promise.all(trees);
  // The lake comes in from below, and nobody has said when to stop.
  let level = 0;
  const wide = right - left;
  // Low enough that nobody in the photo gets a tree in the face.
  const deep = clamp((y - top) * 0.08, 26, 44);
  show(
    cue,
    (on, clock) => {
      if (level <= 0) return;
      const at = (x: number) => y - level + Math.sin(x * 0.05 + clock * 3) * 2;
      on.save();
      on.fillStyle = 'rgb(43 190 200 / 0.62)';
      on.beginPath();
      on.moveTo(left, y);
      for (let x = 0; x <= wide; x += 6) on.lineTo(left + x, at(x));
      on.lineTo(right, y);
      on.fill();
      on.fillStyle = 'rgb(255 255 255 / 0.75)';
      for (let x = 3; x < wide - 8; x += 26) on.fillRect(left + x, at(x) - 1, 12, 2);
      on.restore();
    },
    true
  );
  stage.say(lead, 'now the lake.', 1.4);
  const all = [lead, ...team];
  for (const timm of all) timm.busy = true;
  const float = () => {
    for (const [i, timm] of all.entries()) {
      timm.y = y - Math.max(0, level - 17) + Math.sin(stage.clock * 3 + i * 1.7) * 2;
      timm.pose = level > 17 ? (i % 2 ? 'surf' : 'sit') : undefined;
    }
  };
  await over(scene, 2.6, t => {
    level = deep * t;
    float();
  });
  const bob = async (seconds: number) => {
    let t = 0;
    await scene.each(dt => {
      float();
      return (t += dt) > seconds;
    });
  };
  stage.say(team[2], 'sorry.', 1.3);
  await bob(0.9);
  stage.say(team[0], 'no, sorry.', 1.3);
  await bob(0.9);
  stage.say(team[3], 'SORRY', 1.3, true);
  await bob(1);
  stage.say(lead, 'nailed the accent.', 1.9);
  await bob(2);
  stage.say(team[1], 'who pulled the plug?', 1.7);
  await over(scene, 1.3, t => {
    level = deep * (1 - t);
    float();
  });
  for (const timm of all) Object.assign(timm, { y, pose: undefined, busy: false });
  await say(cue, team[2], 'sorry.', 1.2);
}

/** Bigger than you remember. */
async function line(cue: Cue) {
  const { stage, scene, lead } = cue;
  const { left, right, y, middle } = await floorOf(cue);
  await comeOver(cue, inside(stage, left - 14 > 14 ? left - 14 : left + 16), y);
  stage.say(lead, 'his line is wide open? get the phone.', 2.2);
  const long = clamp((right - left) * 0.8, 180, 360);
  let rings = true;
  const { team, out } = await carry(cue, {
    wide: long,
    hands: 7,
    y,
    middle,
    draw(on, clock, isThere) {
      const isRinging = isThere && rings && clock % 1.8 < 0.95;
      const shake = isRinging ? Math.sin(clock * 70) * 3 : 0;
      on.translate(shake, -long * 0.095);
      on.rotate(-0.03 + shake * 0.004);
      drawZucchini(on, long);
      if (!isRinging) return;
      on.font = type(long * 0.075, 800);
      on.textAlign = 'center';
      on.textBaseline = 'alphabetic';
      on.lineWidth = 4;
      on.strokeStyle = '#fff';
      on.fillStyle = '#e8002d';
      for (const [x, y] of [
        [-0.33, -0.15],
        [0.3, -0.17],
      ]) {
        on.strokeText('BRRR', long * x, long * y);
        on.fillText('BRRR', long * x, long * y);
      }
    },
  });
  await scene.wait(2.4);
  rings = false;
  lead.pose = 'reach';
  await say(cue, lead, 'hello?', 1.2);
  await scene.wait(0.6);
  await say(cue, lead, "he can't come to the phone.", 1.9);
  await say(cue, lead, "he's on the phone.", 1.8);
  lead.pose = undefined;
  const tag = label(
    cue,
    () => ({ x: middle - long * 0.52, y: y - TALL - long * 0.21, w: long * 1.04, h: long * 0.23 }),
    'phone 97%'
  );
  await scene.wait(1.2);
  await say(cue, team[5], 'can we put it down?', 1.7);
  await say(cue, lead, 'no.', 0.9);
  tag.away();
  await out();
}

/** Everybody drops everything. */
async function indy(cue: Cue) {
  const { stage, scene, lead } = cue;
  const { left, right, y, middle } = await floorOf(cue);
  await comeOver(cue, left + 16, y);
  const dog = stage.hire({
    kind: 'dog',
    x: stage.page.width + 30,
    y,
    scene,
    speed: 120,
    busy: true,
  });
  const walk = stage.go(dog, middle, y);
  await scene.wait(0.7);
  await say(cue, lead, 'is that…', 1.1);
  stage.say(lead, 'INDY!', 1.2, true);
  await walk;
  dog.pose = 'dogSit';
  const many = clamp(Math.round((right - left) / 17), 12, 30);
  const team = await Promise.all(
    Array.from({ length: many }, async (_, i) => {
      const timm = await enlist(cue, i * 2, { x: middle, y });
      timm.speed = 380;
      const side = i % 2 ? 1 : -1;
      await stage.go(timm, middle + side * (30 + (i >> 1) * 11), y);
      timm.facing = -side;
      timm.pose = 'reach';
      if (i === 2) stage.say(timm, "who's a good girl?", 1.6);
      return timm;
    })
  );
  await scene.wait(0.8);
  await say(cue, team[3], "it's her!", 1.1);
  await say(cue, team[0], 'she is awesome. it says so.', 2);
  dog.pose = 'dogNap';
  await scene.wait(0.5);
  await say(cue, lead, 'shhh.', 1.2);
  await say(cue, lead, "she's chilling.", 1.5);
  // So is everyone, then.
  for (const [i, timm] of team.entries()) {
    timm.pose = i % 3 ? 'sit' : 'nap';
    if (i % 2) await scene.wait(0.06);
  }
  lead.pose = 'sit';
  const wakeUp = show(cue, (on, clock) => {
    on.textAlign = 'center';
    on.textBaseline = 'alphabetic';
    on.lineWidth = 3;
    on.strokeStyle = '#fff';
    on.fillStyle = '#17131a';
    for (let i = 0; i < 3; i++) {
      const t = (clock * 0.45 + i / 3) % 1;
      on.globalAlpha = Math.sin(t * Math.PI);
      on.font = type(10 + t * 9, 800);
      const [x, up] = [dog.x + 12 + t * 20 + Math.sin(t * 9) * 3, y - 20 - t * 46];
      on.strokeText('z', x, up);
      on.fillText('z', x, up);
    }
    on.globalAlpha = 1;
  });
  await scene.wait(4);
  wakeUp();
  dog.pose = undefined;
  dog.busy = false;
  await scene.wait(0.4);
  // Where she goes, they go.
  stage.leave(dog);
  await scene.wait(0.5);
}

/** They have no horse. */
async function horses(cue: Cue) {
  const { stage, scene, lead } = cue;
  const { left, y, middle } = await floorOf(cue);
  await comeOver(cue, left + 20, y);
  await say(cue, lead, 'a horse. easy.', 1.4);
  const { width } = stage.page;
  const [head, back] = [0, 1].map(i =>
    stage.hire({ x: width + 30 + i * 34, y, scene, busy: true, facing: -1 })
  );
  let slip = 0;
  const cloth = show(cue, (on, clock) => drawHorse(on, back, head, head.facing, clock, slip), true);
  const trot = (to: number, speed: number) =>
    scene.each(dt => {
      const step = Math.min(Math.abs(to - head.x), speed * dt) * Math.sign(to - head.x);
      const has = head.x + step === to;
      for (const timm of [head, back]) {
        timm.x += step;
        timm.y = y - (has ? 0 : Math.abs(Math.sin(timm.stride / 11)) * 2.5);
        timm.stride += Math.abs(step);
        timm.mode = has ? 'stand' : 'run';
      }
      return has;
    });
  await trot(middle - 14, 115);
  const tag = label(
    cue,
    () => ({ x: head.x - 40, y: y - TALL - 26, w: back.x - head.x + 66, h: TALL + 27 }),
    'horse 97%'
  );
  await scene.wait(0.7);
  await say(cue, head, 'neigh.', 1.2);
  await say(cue, lead, "see? doesn't hate him.", 1.8);
  await say(cue, back, 'I do.', 1.2);
  await say(cue, head, 'horses can’t talk.', 1.5);
  await say(cue, back, 'why am I always the back?', 1.8);
  // Each of them goes the way he thinks is forward.
  tag.away();
  back.facing = 1;
  const pull = async (timm: Timm, by: number) => {
    timm.mode = 'run';
    await over(scene, 0.7, t => {
      timm.x += (by * 0.016) / 0.7;
      timm.stride += 2 + t;
    });
    timm.mode = 'stand';
  };
  await Promise.all([pull(head, -26), pull(back, 26), over(scene, 0.75, t => (slip = t ** 3))]);
  await scene.wait(0.6);
  cloth();
  head.pose = back.pose = 'peer';
  await scene.wait(0.9);
  await say(cue, lead, 'they do that.', 1.5);
}

/** One after the other. */
async function canyon(cue: Cue) {
  const { stage, scene, lead } = cue;
  const { left, right, y } = await floorOf(cue);
  const { width } = stage.page;
  // It is a narrow one on the wall, and they are many.
  const from = Math.max(20, Math.min(left, right - 250) + 18);
  const many = Math.min(8, Math.floor((right - from) / 32));
  const kinds: HatName[] = [
    'top',
    'cowboy',
    'chef',
    'wizard',
    'party',
    'builder',
    'crown',
    'propeller',
  ];
  await comeOver(cue, from, y);
  const team = await Promise.all(
    Array.from({ length: many }, (_, i) =>
      call(cue, i * 5, from + 34 + (i * (right - from - 52)) / Math.max(1, many - 1), y, kinds[i])
    )
  );
  for (const timm of team) timm.pose = 'gaze';
  await scene.wait(0.6);
  await say(cue, lead, "it's only curtains.", 1.7);
  const roll = dice(5);
  const puffs: { x: number; y: number; t: number }[] = [];
  show(
    cue,
    on => {
      on.strokeStyle = '#ffb224';
      on.lineWidth = 3;
      for (const { x, y, t } of puffs) {
        if (t >= 1) continue;
        on.globalAlpha = 1 - t;
        on.beginPath();
        for (let i = 0; i < 7; i++) {
          const turn = -Math.PI * (0.08 + i * 0.14);
          const [a, b] = [6 + t * 16, 12 + t * 30];
          on.moveTo(x + Math.cos(turn) * a, y + Math.sin(turn) * a);
          on.lineTo(x + Math.cos(turn) * b, y + Math.sin(turn) * b);
        }
        on.stroke();
      }
      on.globalAlpha = 1;
    },
    true
  );
  const falls: Promise<void>[] = [];
  const blow = (timm: Timm, name: HatName, high: number) => {
    timm.hat = undefined;
    timm.pose = 'land';
    const puff = { x: timm.x, y: timm.y - TALL, t: 0 };
    puffs.push(puff);
    over(scene, 0.45, t => (puff.t = t));
    const vx = (roll() - 0.5) * 150;
    const lands = clamp(timm.x + vx * 1.1, 14, width - 14);
    const bit = {
      name,
      x: timm.x,
      y: timm.y - 30,
      vx,
      vy: -high,
      turn: 0,
      spin: (roll() - 0.5) * 16,
      floor: Math.min(y + 1, floorUnder(stage, lands, y - 6) + 1),
    };
    falls.push(tumble(cue, [bit]));
  };
  for (const [i, timm] of team.entries()) {
    blow(timm, kinds[i], 560 + roll() * 260);
    if (i % 2 === 0) stage.say(timm, ['whoa.', 'wow.', 'WHOA', 'oh.'][(i / 2) % 4], 1.4, i === 4);
    await scene.wait(0.34);
  }
  await scene.wait(0.7);
  lead.hat = 'judge';
  cue.undo(() => void (lead.hat = undefined));
  await say(cue, lead, 'I still think it’s curtains.', 2);
  lead.facing = 1;
  lead.pose = 'gaze';
  await scene.wait(1.1);
  blow(lead, 'judge', 900);
  await say(cue, lead, 'ok. canyon.', 1.6);
  await Promise.all(falls);
  await scene.wait(0.5);
}

export const album: Record<string, Act> = {
  photos: {
    play: photos,
    told: 'One of them puts labels on the photos: “phone 97%” on a zucchini, and “also dog 81%” on Timm.',
  },
  canada: {
    play: canada,
    told: 'They bring trees and a beaver, pour in a lake, and all say sorry.',
  },
  line: {
    play: line,
    told: 'Seven of them carry in an enormous zucchini. It rings. He is on the phone, they say.',
  },
  indy: {
    play: indy,
    told: 'Indy walks in, and everyone drops what they are doing. She takes a nap, and so do they.',
  },
  horses: {
    play: horses,
    told: 'They have no horse, so it is two of them under a blanket. The back half is not happy.',
  },
  canyon: { play: canyon, told: 'It blows their minds, one hat at a time.' },
};
