/**
 * What Timm says about himself, acted out by people who weren't there. They have read the page, and
 * they are 97% sure.
 */
import { clamp, dice, mix, soft } from '../lib/math';
import {
  bring,
  call,
  carry,
  comeOver,
  enlist,
  inside,
  inView,
  judge,
  label,
  lineOf,
  over,
  pick,
  say,
  share,
  show,
  squeeze,
  wordsIn,
  type Act,
  type Cue,
} from './cue';
import { everyday, hats, type HatName } from './hats';
import type { Word } from './read';
import { TALL, type Timm } from './stage';
import {
  DARK,
  drawBadge,
  drawEntry,
  drawHat,
  drawMonitor,
  hatTall,
  monitorTall,
  type,
  type Screen,
} from './things';

const root = document.documentElement;
const topOf = (word: Word) => ({ x: word.x + word.width / 2, y: word.top });

// ── Hi, I'm Timm ───────────────────────────────────────────────────────────

async function name(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { words } = lineOf(stage, el);
  const own = topOf(words[0]);
  await comeOver(cue, own.x, own.y);
  lead.pose = 'wave';
  await say(cue, lead, "hi! I'm Timm.", 1.3);
  lead.pose = undefined;
  const near = inView(stage).filter(
    ({ y, x, text }) => Math.abs(y - own.y) < 330 && Math.abs(x - own.x) > 40 && text.length > 3
  );
  const lines = ["no, I'm Timm.", "I'm Timm.", 'also Timm.', "I'm Timm!", 'Timm. hi.', 'me too.'];
  const others = lines.map((text, i) => {
    const word = near[Math.floor(((i * 0.38 + 0.1) % 1) * near.length)] ?? words[0];
    return { text, ...topOf(word) };
  });
  for (const [i, { text, x, y }] of others.entries()) {
    const timm = stage.hire({ x, y: y + TALL, behind: y, scene, hat: pick(everyday), busy: true });
    timm.pose = 'wave';
    timm.facing = x > own.x ? -1 : 1;
    await over(scene, 0.22, t => (timm.y = y + TALL * (1 - soft(t))));
    timm.behind = undefined;
    timm.busy = false;
    stage.say(timm, text, 2.4 - i * 0.12, i === 3);
    await scene.wait(0.5 - i * 0.03);
  }
  await scene.wait(1.6);
  await say(cue, lead, "we're all very Timm.", 2);
}

// ── since 1997 ─────────────────────────────────────────────────────────────

async function since(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { page, view } = stage;
  const text = el.closest('p')!;
  const box = stage.boxOf(text);
  const words = wordsIn(stage, text);
  const wide = clamp((page.right - page.left) * 0.76, 210, 330);
  const tall = monitorTall(wide);
  // Over the sentence, and all of it on the screen.
  const feet = clamp(
    (box.top + box.bottom + tall) / 2 + TALL,
    view.top + tall + TALL + 8,
    view.bottom - 5
  );
  const middle = (page.left + page.right) / 2;
  const at = lineOf(stage, el);
  await comeOver(cue, at.left - 4 > 24 ? at.left - 10 : at.right + 10, at.y);
  await say(cue, lead, '1997. we remember it well.', 1.9);
  const screen: Screen = { loaded: 0, text: text.textContent!.replace(/\s+/g, ' ').trim() };
  const load = carry(cue, {
    wide,
    hands: 5,
    y: feet,
    middle,
    draw: (on, clock) => drawMonitor(on, wide, screen, clock),
  });
  await scene.wait(0.6);
  stage.go(lead, inside(stage, middle - wide / 2 - 16), feet);
  const { team, out } = await load;
  await scene.wait(0.2);
  await squeeze(cue, words, { x: middle, y: feet - TALL - tall * 0.55 }, true, 0.8);
  const loading = over(scene, 4.2, t => (screen.loaded = t));
  await scene.wait(0.7);
  await say(cue, lead, 'a mobile device from 1997.', 2);
  await say(cue, team[2], 'it takes five of us.', 1.7);
  await loading;
  lead.facing = 1;
  await say(cue, lead, "that's him. that's the whole internet.", 2.6);
  // One line for the phone, and the same one for this.
  screen.isLost = true;
  await scene.wait(0.5);
  await say(cue, team[4], 'who picked up the phone?', 2);
  await Promise.all([
    out(),
    scene
      .wait(0.35)
      .then(() => squeeze(cue, words, { x: middle, y: feet - TALL - tall / 2 }, false, 0.9)),
  ]);
  for (const word of words) stage.drop(word);
}

// ── a multitude of hats ────────────────────────────────────────────────────

interface Bit {
  name: HatName;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  /** Where it comes to rest. */
  floor: number;
}
/** Hats, on their way down. Resolves when the last one lies still. */
export async function tumble(cue: Cue, bits: Bit[]) {
  const { scene } = cue;
  show(cue, on => {
    for (const { name, x, y, turn } of bits) drawHat(on, name, x, y, turn);
  });
  await scene.each(dt => {
    for (const bit of bits) {
      if (!bit.vy && !bit.vx) continue;
      bit.vy += 1500 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.turn += bit.spin * dt;
      if (bit.y < bit.floor || bit.vy < 0) continue;
      bit.y = bit.floor;
      bit.vx *= 0.5;
      bit.spin *= 0.4;
      bit.vy = bit.vy > 90 ? -bit.vy * 0.34 : 0;
      if (!bit.vy) bit.vx = 0;
    }
    return bits.every(({ vx, vy }) => !vx && !vy);
  });
}
/** What something that falls from here lands on. */
export const floorUnder = ({ page, view }: Cue['stage'], x: number, y: number) =>
  Math.min(
    page.ledges.find(ledge => ledge.y > y && x > ledge.left && x < ledge.right)?.y ?? Infinity,
    view.bottom - 2
  );

/** The top of his head. */
const CROWN = 20 * 1.5;
async function wearing(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { words, y } = lineOf(stage, el);
  const x = clamp(topOf(words.at(-1)!).x, 70, stage.page.width - 70);
  await comeOver(cue, x, y);
  lead.busy = true;
  lead.facing = 1;
  await say(cue, lead, "a multitude of hats. let's see.", 2);
  const sides = await Promise.all(
    [-1, 1].map(side => call(cue, side + 1, x + side * 50, y, side < 0 ? 'builder' : 'chef'))
  );
  const kinds = (Object.keys(hats) as HatName[]).filter(name => name !== 'headset');
  const room = y - TALL - stage.view.top - 30;
  const pile: { name: HatName; from: { x: number; y: number }; t: number }[] = [];
  let high = 0;
  /** Where each of them is, from the head up. */
  const places = (clock: number) => {
    let up = lead.y - CROWN;
    return pile.map(({ name, from, t }, i) => {
      const sway = Math.sin(clock * 2.1 - i * 0.16) * i ** 1.7 * 0.22;
      const [toX, toY] = [lead.x + sway, up];
      up -= hatTall(name);
      const part = soft(t);
      return {
        name,
        x: mix(from.x, toX, part),
        y: mix(from.y, toY, part) - Math.sin(part * Math.PI) * 34,
        turn: (sway * 0.02 + (1 - part) * 6) * (i ? 1 : 0.4),
      };
    });
  };
  const away = show(
    cue,
    (on, clock) => {
      for (const { name, x, y, turn } of places(clock)) drawHat(on, name, x, y, turn);
    },
    true
  );
  const words2: Record<number, () => void> = {
    2: () => stage.say(lead, 'I can wear more than one.', 1.8),
    6: () => stage.say(sides[0], 'one more.', 1.1),
    9: () => stage.say(sides[1], 'one more.', 1.1),
    11: () => stage.say(lead, "I'm fine.", 1.3),
    13: () => stage.say(sides[0], 'one more.', 1.1),
    16: () => stage.say(sides[1], 'last one.', 1.1),
  };
  for (let i = 0; i < 18 && high < room; i++) {
    const name = kinds[(i * 5 + 2) % kinds.length];
    const side = sides[i % 2];
    side.pose = 'reach';
    const hat = { name, from: { x: side.x, y: side.y - TALL }, t: 0 };
    pile.push(hat);
    high += hatTall(name);
    over(scene, 0.34, t => (hat.t = t));
    words2[i]?.();
    lead.pose = i > 8 ? (i % 2 ? 'skid' : 'surf') : undefined;
    await scene.wait(Math.max(0.2, 0.5 - i * 0.025));
    side.pose = undefined;
  }
  await scene.wait(0.9);
  stage.say(lead, 'which one am I n—', 1.1);
  await scene.wait(0.9);
  const bits = places(stage.clock).map(({ name, x, y, turn }, i) => {
    const vx = (30 + i * 11) * (i % 5 ? 1 : -0.7) * (0.7 + Math.random() * 0.6);
    const lands = inside(stage, x + vx * 0.8);
    return {
      name,
      x,
      y,
      vx,
      vy: -Math.random() * 90,
      turn,
      spin: (Math.random() - 0.3) * 9,
      floor: floorUnder(stage, lands, lead.y - 8) + 2,
    };
  });
  away();
  lead.pose = 'nap';
  for (const side of sides) side.pose = 'peer';
  await tumble(cue, bits);
  await scene.wait(0.5);
  lead.pose = 'sit';
  await say(cue, lead, 'how does he do this?', 1.8);
  const years = new Date().getFullYear() - 2016;
  await say(cue, sides[1], `${years} years. every day.`, 1.9);
  await say(cue, lead, 'respect.', 1.3);
}

// ── hate and/or suck at time tracking ──────────────────────────────────────

const spell = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return [minutes && `${minutes} min`, (rest || !minutes) && `${rest} s`].filter(Boolean).join(' ');
};
async function timing(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { words, y } = lineOf(stage, el);
  const middle = topOf(words.at(-1)!).x;
  const x = clamp(middle, 122, Math.max(122, stage.page.width - 122));
  await comeOver(cue, x, y);
  const been = performance.now() / 1000;
  await say(cue, lead, `you've been here for ${spell(been)}.`, 2);
  await say(cue, lead, "I'll log that.", 1.2);
  lead.busy = true;
  lead.pose = 'reach';
  const entry = { what: 'Visit', on: 'timm.stokke.me', time: spell(been), color: '#378add' };
  let shown = 0;
  let stamped = 0;
  show(
    cue,
    on => {
      on.save();
      on.translate(lead.x, lead.y - TALL - 5);
      on.scale(shown, shown);
      drawEntry(on, 0, 0, entry, stamped);
      on.restore();
    },
    true
  );
  const where = () => ({ x: lead.x - 113, y: lead.y - TALL - 71, w: 226, h: 66 });
  stage.signs.add(where);
  cue.undo(() => stage.signs.delete(where));
  const flick = async (to: Partial<typeof entry>) => {
    await over(scene, 0.1, t => (shown = 1 - t * 0.12));
    Object.assign(entry, to);
    await over(scene, 0.14, t => (shown = 0.88 + t * 0.12));
  };
  await over(scene, 0.25, t => (shown = t + Math.sin(t * Math.PI) * 0.15));
  await scene.wait(0.9);
  const minutes = Math.max(1, Math.round(been / 60));
  await flick({ what: 'Deep work', time: `${minutes} h`, color: '#5b45c9' });
  const side = x > stage.page.width / 2 ? -1 : 1;
  const other = await call(cue, 0, inside(stage, x + side * 40), y, 'headset');
  await say(cue, other, minutes > 1 ? 'it was minutes.' : 'it was a minute.', 1.5);
  await say(cue, lead, 'I rounded.', 1.1);
  await flick({ what: 'Strategy offsite', time: `${minutes + 6} h 30`, color: '#e19800' });
  await say(cue, other, 'for which client?', 1.4);
  await flick({ on: 'Zucchini Ltd.', color: '#3b7a35' });
  await scene.wait(0.8);
  const wig = await judge(cue, inside(stage, x - side * 44), y);
  wig.pose = 'stomp';
  await over(scene, 0.16, t => (stamped = t));
  await say(cue, wig, 'looks right to me.', 1.7);
  wig.pose = undefined;
  await over(scene, 0.2, t => (shown = 1 - t));
  lead.pose = undefined;
  await say(cue, lead, 'see? this is why he builds one.', 2.4);
}

// ── picked up a thing or two ───────────────────────────────────────────────

async function things(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { left, right, y } = lineOf(stage, el);
  const x = inside(stage, (left + right) / 2, 60);
  await comeOver(cue, x, y);
  const first = await enlist(cue, 0, { x, y }, 'builder');
  first.bears = '📦';
  await stage.go(first, x - 44, y);
  first.facing = 1;
  await say(cue, first, 'I picked up a thing.', 1.6);
  const second = await enlist(cue, 0, { x, y }, 'cap');
  second.bears = '📦';
  await stage.go(second, x + 44, y);
  second.facing = -1;
  await say(cue, second, 'or two.', 1.3);
  await say(cue, lead, "what's in them?", 1.4);
  await say(cue, first, `${new Date().getFullYear() - 2001} years.`, 1.6);
  first.bears = '🗃️';
  await scene.wait(0.5);
  await say(cue, lead, 'careful with that.', 1.6);
}

// ── Just don't call me a manager ───────────────────────────────────────────

async function strike(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { left: from, y: up } = lineOf(stage, el);
  await comeOver(cue, inside(stage, from + 20), up);
  lead.pose = 'peer';
  await scene.wait(0.7);
  lead.pose = undefined;
  await say(cue, lead, 'call him a what?', 1.6);
  stage.say(lead, "DON'T CALL HIM A MANAGER", 2.4, true);
  const { left, right } = stage.page;
  const y = stage.view.bottom - 5;
  // With room for him in the middle.
  const many = clamp(Math.round((right - left) / 34), 9, 19) | 1;
  stage.go(lead, (left + right) / 2, y).then(() => (lead.pose = 'sit'));
  const team = await Promise.all(
    Array.from({ length: many - 1 }, async (_, i) => {
      const x = left + ((i + (i < many >> 1 ? 0.5 : 1.5)) / many) * (right - left);
      await scene.wait(i * 0.05);
      const timm = stage.hire({ x: stage.view.line - i * 6, y: stage.view.bottom + 44, scene });
      await stage.go(timm, x, y);
      timm.pose = 'sit';
      if (i % 3 === 1) timm.sign = ['no', 'NO', 'nope'][i % 2];
      return timm;
    })
  );
  await scene.wait(1.6);
  const suit = await enlist(cue, 0, { x: right, y: y - 60 }, 'top');
  await stage.go(suit, inside(stage, right - 20), y);
  suit.facing = -1;
  await say(cue, suit, 'would you accept “boss”?', 1.9);
  await say(cue, team[1], 'NO', 0.8, true);
  await say(cue, suit, '“chief of anything”?', 1.6);
  await say(cue, team[4], 'nope.', 0.9);
  await say(cue, suit, '“Timm”?', 1.4);
  await scene.wait(0.7);
  for (const timm of team) timm.sign = undefined;
  await say(cue, lead, 'fine.', 1.2);
}

// ── many, many titles ──────────────────────────────────────────────────────

const titles = [
  'webmaster',
  'web designer',
  'Flash person',
  'the computer guy',
  'developer',
  'designer',
  'product person',
  'zucchini operator',
  'not a manager',
];
async function untitled(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { words, y } = lineOf(stage, el);
  const x = clamp(topOf(words.at(-1)!).x, 84, stage.page.width - 84);
  await comeOver(cue, x, y);
  lead.busy = true;
  lead.facing = 1;
  await say(cue, lead, 'so what do we call him?', 1.7);
  const roll = dice(31);
  const badges: { text: string; dx: number; dy: number; turn: number; t: number }[] = [];
  let fallen = 0;
  show(
    cue,
    on => {
      for (const [i, { text, dx, dy, turn, t }] of badges.entries())
        drawBadge(
          on,
          lead.x + dx + fallen * dx * 9,
          lead.y + 20 + dy + fallen ** 2 * (260 + i * 30),
          text,
          turn + fallen * turn * 9,
          2 - t
        );
    },
    true
  );
  const stick = async (text: string, turn = (roll() - 0.5) * 0.3) => {
    const badge = { text, dx: (roll() - 0.5) * 14, dy: (roll() - 0.5) * 10, turn, t: 0 };
    badges.push(badge);
    await over(scene, 0.13, t => (badge.t = t));
  };
  const team = titles.map(async (text, i) => {
    await scene.wait(i * 0.5);
    const side = i % 2 ? -1 : 1;
    const timm = await enlist(cue, 0, { x, y });
    timm.speed = 380;
    await stage.go(timm, inside(stage, x + side * 62), y);
    timm.facing = -side;
    timm.pose = 'reach';
    await stick(text);
    if (i === 3) stage.say(timm, 'he can fix the printer.', 1.5);
    await scene.wait(0.25);
    if (i < titles.length - 1) stage.leave(timm);
    return timm;
  });
  const last = (await Promise.all(team)).at(-1)!;
  await scene.wait(0.5);
  await say(cue, lead, 'who am I?', 1.4);
  last.pose = undefined;
  await say(cue, last, 'yes.', 1.2);
  await over(scene, 0.7, t => (fallen = t));
  badges.length = fallen = 0;
  await scene.wait(0.35);
  last.pose = 'reach';
  await stick('wildcard', -0.04);
  await scene.wait(0.3);
  last.pose = undefined;
  await say(cue, last, 'that one fits.', 1.8);
}

// ── TLDR ───────────────────────────────────────────────────────────────────

/** What is left of a word once it has been through a summary. */
const recalled: Record<string, string> = {
  Timm: 'Tim',
  Stokke: 'Stoke',
  '1997': '1897',
  hats: 'dogs',
  hate: 'love',
  manager: 'zucchini',
  Backend: 'Weekend',
  Leadership: 'Readership',
  words: 'birds',
  earth: 'Mars',
  Wildcard: 'Wildlife',
  napkin: 'napping',
  titles: 'turtles',
  Philosophy: 'Philately',
};
/** The whole page, on a note, and then the whole page again. More or less. */
async function shorten(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { x: near, y } = topOf(lineOf(stage, el).words[0]);
  const x = clamp(near, 112, stage.page.width - 112);
  await comeOver(cue, x, y);
  lead.busy = true;
  await say(cue, lead, 'too long. one moment.', 1.6);
  const { words, photos } = stage.page;
  const seen = inView(stage);
  const point = { x: lead.x, y: lead.y - TALL - 34 };
  for (const word of words) {
    stage.lift(word);
    if (!seen.includes(word)) word.away = true;
  }
  root.toggleAttribute('data-bare', true);
  const hung = photos.map(({ el, left, right, top, bottom }) => ({
    tile: el.closest('li') ?? el,
    x: point.x - (left + right) / 2,
    y: point.y - (top + bottom) / 2,
  }));
  const back = () => {
    root.removeAttribute('data-bare');
    for (const { tile } of hung) tile.style.translate = tile.style.scale = '';
  };
  cue.undo(back);
  const pull = (part: number) => {
    for (const { tile, x, y } of hung) {
      tile.style.translate = `${x * part}px ${y * part}px`;
      tile.style.scale = String(1 - part);
    }
  };
  await squeeze(cue, seen, point, true, 1.5, pull);
  const short = ['timm. builds things.', 'two dogs, one zucchini.', 'since 1997.'];
  let shown = 0;
  const away = show(cue, on => {
    shown = Math.min(1, shown + 0.06);
    const size = (1 + Math.sin(shown * Math.PI) * 0.12) * shown;
    on.save();
    on.translate(lead.x, lead.y - TALL - 14);
    on.scale(size, size);
    on.rotate(-0.02);
    on.fillStyle = '#ffe98a';
    on.fillRect(-100, -84, 200, 84);
    on.fillStyle = '#332b10';
    on.font = type(15);
    on.textAlign = 'center';
    on.textBaseline = 'alphabetic';
    short.forEach((line, i) => on.fillText(line, 0, -58 + i * 22));
    on.restore();
  });
  lead.pose = 'reach';
  await scene.wait(3.4);
  away();
  lead.pose = undefined;
  stage.say(lead, "that's the gist.", 1.5);
  await scene.wait(0.8);
  // Out of memory, so some of it is only close.
  for (const word of words) word.says = recalled[word.text];
  root.removeAttribute('data-bare');
  await squeeze(cue, seen, point, false, 1.3, pull);
  back();
  for (const word of words)
    if (!word.says) stage.drop(word);
    else Object.assign(word, { away: false, dx: 0, dy: 0, turn: 0, size: 1 });
  await say(cue, lead, 'there. exactly as it was.', 2.2);
  const wrong = () => seen.filter(({ says }) => says);
  const first = wrong()[0];
  const wig = await judge(cue, first ? topOf(first).x : x + 40, first ? first.top : y);
  wig.pose = 'peer';
  await scene.wait(0.8);
  wig.pose = undefined;
  if (!first) return say(cue, wig, 'close enough.', 1.8);
  await say(cue, wig, `“${first.says}”?`, 1.6);
  await say(cue, lead, '…oh.', 1.2);
  lead.speed = 380;
  for (const word of wrong()) {
    await stage.go(lead, topOf(word).x, word.top);
    lead.pose = 'stomp';
    await scene.wait(0.16);
    stage.drop(word);
    lead.pose = undefined;
    await scene.wait(0.14);
  }
  lead.speed = 240;
  await say(cue, lead, 'as I said.', 1.4);
}

// ── Do whatever the 🤬 you want ─────────────────────────────────────────────

async function swearing(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const box = stage.boxOf(el);
  const x = inside(stage, (box.left + box.right) / 2);
  const y = box.top + 5;
  // On a phone it can be the first on its line.
  const side = x < 60 ? 1 : -1;
  await comeOver(cue, x + side * 34, y);
  lead.facing = -side;
  await say(cue, lead, '“do whatever the—”', 1.3);
  const bars: { x: number; y: number; w: number; h: number; t: number }[] = [];
  show(
    cue,
    on => {
      on.fillStyle = stage.colors.ink;
      for (const { x, y, w, h, t } of bars) on.fillRect(x, y, w * t, h);
    },
    true
  );
  const cover = (at: { x: number; y: number; w: number; h: number }) => {
    const bar = { ...at, t: 0 };
    bars.push(bar);
    return over(scene, 0.12, t => (bar.t = t));
  };
  const strip = (x: number, y: number, w: number, h: number) => ({
    x: x - 2,
    y: y + h * 0.1,
    w: w + 5,
    h: h * 0.85,
  });
  const other = await enlist(cue, 0, { x, y }, 'headset');
  other.speed = 520;
  stage.say(other, 'BEEEEEEP', 1.7, true);
  await stage.go(other, x, y);
  await cover(strip(box.left, box.top, box.right - box.left, box.bottom - box.top));
  await scene.wait(0.7);
  await say(cue, other, "you can't say that here.", 1.7);
  await say(cue, lead, 'is “hurt” ok?', 1.4);
  stage.say(other, 'better safe.', 1.4);
  const part = el.closest('section')!;
  const all = [...part.querySelectorAll('p')].flatMap(p => wordsIn(stage, p));
  // What is left says it better.
  const from = all.findIndex(({ text }) => text === 'keep');
  const kept = all.slice(from, from + 3);
  const words = all.filter(word => !kept.includes(word));
  await Promise.all(
    share(words, 14).map(async (batch, i) => {
      const timm = await enlist(cue, i * 3, topOf(batch[0]), 'headset');
      timm.speed = 340;
      for (const word of batch) {
        const at = topOf(word);
        await stage.go(timm, at.x, at.y);
        const { x, y, width, height } = word;
        await cover(strip(x, y, width, height));
      }
      stage.leave(timm);
    })
  );
  await scene.wait(1);
  const { x: end, y: on } = topOf(kept.at(-1)!);
  await stage.go(lead, inside(stage, end + 20), on);
  lead.pose = 'peer';
  await scene.wait(0.8);
  lead.pose = undefined;
  await say(cue, lead, "that's really all he said.", 2.4);
}

// ── make something better, without making something else worse ──────────────

async function better(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const words = wordsIn(stage, el);
  const good = words.find(({ text }) => text.startsWith('better'))!;
  const bad = words.find(({ text }) => text.startsWith('worse'))!;
  const [here, there] = [topOf(good), topOf(bad)];
  await comeOver(cue, here.x, here.y);
  await say(cue, lead, 'I can make this better.', 1.7);
  stage.lift(good);
  stage.lift(bad);
  /** One goes up, and the other goes down. */
  let now = 0;
  const tip = (to: number, seconds: number) => {
    const from = now;
    return over(scene, seconds, t => {
      now = mix(from, to, soft(t)) + Math.sin(t * Math.PI) * 0.15 * Math.sign(to - from);
      for (const [word, up] of [
        [good, now],
        [bad, -now],
      ] as const) {
        word.size = 1 + (up > 0 ? up * 0.45 : up * 0.18);
        word.turn = up < 0 ? -up * 0.5 : 0;
        word.dy = up < 0 ? -up * 9 : up * -3;
      }
    });
  };
  lead.pose = 'stomp';
  await tip(1, 0.35);
  lead.pose = undefined;
  await say(cue, lead, 'there.', 1);
  const other = await call(cue, 0, there.x, there.y, 'builder');
  await say(cue, other, 'hey. mine fell over.', 1.6);
  let seconds = 0.35;
  for (let i = 0; i < 6; i++) {
    const timm = i % 2 ? lead : other;
    timm.pose = 'stomp';
    await tip(i % 2 ? 1 : -1, (seconds *= 0.84));
    if (i === 1) stage.say(lead, 'hey!', 0.8);
    await scene.wait(0.22 - i * 0.02);
    timm.pose = undefined;
  }
  await tip(0, 0.5);
  for (const word of [good, bad]) stage.drop(word);
  await say(cue, lead, 'nobody touch anything.', 1.8);
  await say(cue, other, "it's harder than it sounds.", 2);
}

// ── net-positive for planet earth ──────────────────────────────────────────

async function earth(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { left, right, y } = lineOf(stage, el);
  const x = inside(stage, (left + right) / 2, 70);
  await comeOver(cue, inside(stage, x - 52), y);
  lead.facing = 1;
  const ball = { x: stage.page.width + 60, turn: 0 };
  const size = 52;
  show(cue, on => {
    on.save();
    on.translate(ball.x, y - size * 0.42);
    on.rotate(ball.turn);
    on.font = `${size}px sans-serif`;
    on.textAlign = 'center';
    on.textBaseline = 'middle';
    on.fillText('🌍', 0, size * 0.06);
    on.restore();
  });
  const team = [0, 1].map(i =>
    stage.hire({ x: ball.x + 34 + i * 20, y, scene, busy: true, facing: -1, hat: pick(everyday) })
  );
  const roll = (to: number, speed: number) =>
    scene.each(dt => {
      const step = Math.sign(to - ball.x) * Math.min(Math.abs(to - ball.x), speed * dt);
      ball.x += step;
      ball.turn += step / (size * 0.45);
      for (const [i, timm] of team.entries()) {
        timm.x = ball.x + 36 + i * 20;
        timm.stride += Math.abs(step);
        timm.mode = ball.x === to ? 'stand' : 'run';
      }
      return ball.x === to;
    });
  stage.say(team[1], 'coming through. planet.', 2);
  await roll(x, 200);
  lead.pose = 'reach';
  await say(cue, lead, 'somebody left coffee on it.', 1.8);
  lead.pose = undefined;
  const wig = await judge(cue, inside(stage, x - 92), y);
  wig.facing = 1;
  await say(cue, wig, 'better or worse than you found it?', 2.2);
  await say(cue, lead, '…different.', 1.5);
  wig.pose = 'stomp';
  await scene.wait(0.35);
  wig.pose = undefined;
  await say(cue, wig, 'net positive. barely.', 2);
}

// ── Find me places ─────────────────────────────────────────────────────────

async function places(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const section = el.closest('section')!;
  await bring(cue, section);
  const { y } = lineOf(stage, el);
  const { left, right: end } = stage.page;
  const many = stage.page.width < 360 ? 4 : 5;
  const gap = (end - left) / many;
  // Between where the second and the third will be.
  await comeOver(cue, left + gap * 2, y);
  await say(cue, lead, 'he wants us to find him places.', 2);
  stage.say(lead, 'GO', 1, true);
  const found = [
    ['🗼', 'place 97%'],
    ['🏝️', 'place 94%'],
    ['🏔️', 'Norway 88%'],
    ['🏰', 'place 91%'],
    ['🛋️', 'couch, also a place'],
  ].slice(0, many);
  const links = [...section.querySelectorAll('a')];
  const row = stage.boxOf(links[0]).top + 12;
  const tags: ReturnType<typeof label>[] = [];
  const team = await Promise.all(
    found.map(async ([thing, name], i) => {
      await scene.wait(i * 0.28);
      const at = { x: left + gap * (i + 0.5), y: row };
      const side = i % 2 ? stage.page.width + 24 : -24;
      const timm = stage.hire({ x: side, y: row, scene, hat: pick(everyday), bears: thing });
      timm.speed = 260;
      await stage.go(timm, at.x, at.y);
      timm.facing = i % 2 ? -1 : 1;
      timm.pose = 'reach';
      const where = () => ({ x: timm.x - 22, y: timm.y - TALL - 36, w: 44, h: 38 });
      if (i % 2 === 0 || gap > 110) tags.push(label(cue, where, name));
      return timm;
    })
  );
  await scene.wait(0.6);
  await say(cue, lead, `found him ${['four', 'five'][found.length - 4]}.`, 1.6);
  await say(cue, team[1], 'I think he means the links.', 2);
  await scene.wait(0.4);
  await say(cue, lead, 'oh.', 1);
  for (const tag of tags) tag.away();
  for (const timm of team) stage.leave(timm);
  const mail = stage.boxOf(links[0]);
  await stage.go(lead, (mail.left + mail.right) / 2, mail.top + 14);
  lead.pose = 'wave';
  await say(cue, lead, 'this one goes to the real Timm.', 2.2);
  lead.pose = undefined;
  await say(cue, lead, 'he answers. slower than us, but he means it.', 3);
}

// ── I wrote some words ─────────────────────────────────────────────────────

const drafts = [
  "In Today's Fast-Paced World, Websites Matter",
  'I Let 350 of Me Run My Website. Here Is What I Learned',
  "It's Not Just a Zucchini. It's a Paradigm",
  '10 Lessons My Dogs Taught Me About Synergy',
];
let draft = 0;
/** Someone would like to help with the writing. */
async function writing(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const line = lineOf(stage, el);
  await comeOver(cue, inside(stage, line.right + 14), line.y);
  await say(cue, lead, 'he wrote these himself.', 1.6);
  const list = el.closest('section')!.querySelector('ul')!;
  await bring(cue, el);
  const { left } = stage.boxOf(list);
  const title = drafts[draft++ % drafts.length].replace('350', String(cue.crew));
  // On top of the first real one, or it would be hard to compare.
  const y = line.y + TALL + 26;
  const { width, right } = stage.page;
  const font = getComputedStyle(list.querySelector('h3')!);
  const face = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
  let x = width + 30;
  let wide = 0;
  let stamped = 0;
  show(
    cue,
    on => {
      on.save();
      on.font = face;
      on.textAlign = 'left';
      on.textBaseline = 'alphabetic';
      wide = on.measureText(title).width;
      const fit = Math.min(1, (right - left - 30) / wide);
      on.translate(x, y);
      on.scale(fit, fit);
      on.fillStyle = '#ffe98a';
      on.fillRect(-8, -21, wide + 16, 30);
      on.fillStyle = DARK;
      on.fillText(title, 0, 0);
      if (stamped) {
        on.translate(wide * 0.5, -6);
        on.rotate(-0.08);
        on.scale(2 - stamped, 2 - stamped);
        on.globalAlpha = stamped;
        on.strokeStyle = '#e8002d';
        on.lineWidth = 2.5;
        on.fillStyle = '#fff';
        on.fillRect(-78, -17, 156, 32);
        on.strokeRect(-78, -17, 156, 32);
        on.fillStyle = '#e8002d';
        on.font = type(16, 800);
        on.textAlign = 'center';
        on.fillText('NOT BY TIMM', 0, 5);
      }
      wide *= fit;
      on.restore();
    },
    true
  );
  const sign = () => ({ x, y: y - 22, w: wide, h: 32 });
  stage.signs.add(sign);
  cue.undo(() => stage.signs.delete(sign));
  const writer = stage.hire({ x, y: y + 9, scene, hat: 'headset', facing: -1, busy: true });
  const slide = (timm: Timm, to: number, side: number, speed: number) =>
    scene.each(dt => {
      x += Math.sign(to - x) * Math.min(Math.abs(to - x), speed * dt);
      timm.x = side < 0 ? x - 18 : x + wide + 18;
      timm.y = y + 9;
      timm.mode = x === to ? 'stand' : 'run';
      timm.facing = Math.sign(to - x) || timm.facing;
      timm.stride += speed * dt;
      return x === to;
    });
  await slide(writer, left + 14, -1, 340);
  await say(cue, writer, 'I wrote this in four seconds.', 1.9);
  const wig = await judge(cue, Math.min(right - 6, left + wide + 32), y + 9);
  wig.facing = -1;
  wig.pose = 'peer';
  await scene.wait(1.1);
  wig.pose = undefined;
  await say(cue, wig, 'yes. it shows.', 1.4);
  wig.pose = 'stomp';
  await over(scene, 0.16, t => (stamped = t));
  await scene.wait(0.9);
  wig.pose = undefined;
  stage.say(writer, 'I can do it in three.', 1.8);
  writer.busy = false;
  stage.leave(writer);
  wig.busy = true;
  await slide(wig, -wide - 60, 1, 300);
  stage.fire(wig);
  lead.pose = 'reach';
  await scene.wait(0.4);
  lead.pose = undefined;
  await say(cue, lead, 'every week.', 1.6);
}

// ── Who's in charge here? About that line ──────────────────────────────────

async function charge(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const { right, y } = lineOf(stage, el);
  await comeOver(cue, inside(stage, right + 14), y);
  lead.facing = -1;
  await say(cue, lead, 'not me.', 1.2);
  const other = await call(cue, 0, inside(stage, right - 40), y);
  await say(cue, other, 'I thought it was you.', 1.6);
  lead.pose = other.pose = 'peer';
  await scene.wait(0.8);
  await say(cue, lead, 'is that… us, on the screen?', 2.2);
  await say(cue, other, "don't zoom out.", 2);
}
async function lineUp(cue: Cue) {
  const { stage, scene, lead, crew, el } = cue;
  const { right, y } = lineOf(stage, el);
  await comeOver(cue, inside(stage, right + 14), y);
  await say(cue, lead, 'see where it goes up at the end?', 2);
  await say(cue, lead, `that's us. ${crew} days of it.`, 2.4);
  const { view } = stage;
  const other = await enlist(cue, 0, { x: view.line - 40, y: view.bottom - 2 }, 'builder');
  await stage.go(other, view.line - 60, view.bottom - 1);
  other.pose = 'wave';
  await say(cue, other, "we're not done.", 2);
  await scene.wait(0.4);
}

// ───────────────────────────────────────────────────────────────────────────

export const life: Record<string, Act> = {
  name: {
    play: name,
    told: 'Six more of them come out from behind the text. All of them are Timm.',
  },
  since: {
    play: since,
    told: 'Five of them carry in a huge monitor from 1997. The sentence loads on it, slowly, until someone picks up the phone.',
  },
  hats: {
    play: wearing,
    told: 'One of them has to wear all the hats at once. The pile gets too tall, and falls over.',
  },
  time: {
    play: timing,
    told: 'One of them logs your visit as a strategy offsite of several hours. It gets approved.',
  },
  things: { play: things, told: 'Two of them turn up with a box each. There are years in them.' },
  manager: {
    play: strike,
    told: 'They go on strike, with signs, until somebody agrees to call him Timm instead.',
  },
  titles: {
    play: untitled,
    told: 'They put name badges on one of them, nine on top of each other. Only “wildcard” fits.',
  },
  short: {
    play: shorten,
    told: 'The whole page is crumpled into a note of three lines and put back, with a few words wrong. They fix them.',
  },
  swearing: {
    play: swearing,
    told: 'They bleep the swear word, and then black out everything else, except “keep it simple”.',
  },
  better: {
    play: better,
    told: 'Every time one of them makes “better” better, “worse” falls over, and the other way round.',
  },
  earth: {
    play: earth,
    told: 'They roll in the planet and have it checked. Net positive, barely.',
  },
  places: {
    play: places,
    told: 'They bring him places: a tower, an island, a mountain and a couch. Then someone sees the links.',
  },
  writing: {
    play: writing,
    told: 'One of them brings a blog post written in four seconds. It is stamped “Not by Timm”.',
  },
  charge: { play: charge, told: 'Two of them agree that it is the other one.' },
  'line-up': { play: lineUp, told: 'One of them says that the end of the line is their work.' },
};
