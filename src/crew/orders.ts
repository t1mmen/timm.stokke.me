/**
 * What the crew knows how to do. Nobody in here understands language: an order is a few
 * words to look for, and a play. The rest is confidence.
 */
import { clamp, dice, inOut, mix, soft } from '../lib/math';
import { everyday, type HatName } from './hats';
import type { Ledge, Word } from './read';
import type { Plan, Receipt, Slot } from './slot';
import { TALL, type Scene, type Stage, type Timm } from './stage';

export interface Cue {
  stage: Stage;
  scene: Scene;
  slot: Slot;
  /** The one who talks to you. He insists he isn't in charge. */
  lead: Timm;
  /** As they were typed. */
  said: string;
  /** How many of them there are: one for each day something got made this year. */
  crew: number;
  /** Undone when it is all put back. */
  undo(how: () => void): void;
}
export interface Order {
  /** What to ask for, to get it. */
  chip?: string;
  match: RegExp;
  play(cue: Cue): Promise<Receipt>;
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const root = document.documentElement;
const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;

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
const over = (word: Word) => ({ x: word.x + word.width / 2, y: word.top });
/** Neighbours go to the same pair of hands. */
function share<T>(things: T[], hands: number): T[][] {
  const size = Math.max(1, Math.ceil(things.length / hands));
  return Array.from({ length: Math.ceil(things.length / size) }, (_, i) =>
    things.slice(i * size, (i + 1) * size)
  );
}
const inView = (stage: Stage) =>
  stage.page.words.filter(({ y, height }) => stage.seen(y + height, -10));
const linesInView = (stage: Stage): Ledge[] =>
  stage.page.ledges.filter(({ y }) => y > stage.view.top + TALL && y < stage.view.bottom - 4);

/** The one with the wig. Nothing is done before he says so. */
export async function judge(cue: Cue, x: number, y: number) {
  const timm = await enlist(cue, 0, { x, y }, 'judge');
  timm.speed = 300;
  await cue.stage.go(timm, x, y);
  return timm;
}

// ── Paint ──────────────────────────────────────────────────────────────────

type Rgb = [number, number, number];
let palette: CanvasRenderingContext2D;
function rgb(color: string): Rgb {
  palette ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  palette.clearRect(0, 0, 1, 1);
  palette.fillStyle = color;
  palette.fillRect(0, 0, 1, 1);
  const [r, g, b] = palette.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}
const light = (color: Rgb) => {
  const [r, g, b] = color.map(n => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** The same colour, only as deep or as pale as it has to be before anyone can read it. */
function readable(color: string, ground: Rgb, ink: Rgb) {
  const from = rgb(color);
  if (contrast(from, ground) >= 4.6) return color;
  const [r, g, b] = from.map(n =>
    n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4
  );
  const [l, m, s] = [
    0.4122 * r + 0.5363 * g + 0.0515 * b,
    0.2119 * r + 0.6807 * g + 0.1074 * b,
    0.0883 * r + 0.2817 * g + 0.63 * b,
  ].map(Math.cbrt);
  const lightness = 0.2105 * l + 0.7936 * m - 0.0041 * s;
  const x = 1.978 * l - 2.4286 * m + 0.4506 * s;
  const y = 0.0259 * l + 0.7828 * m - 0.8087 * s;
  const chroma = Math.hypot(x, y);
  // A pale pink is still a pink further down, as long as it gets more of it. Grey stays grey.
  const rich = chroma < 0.02 ? chroma : Math.max(chroma, 0.19);
  const step = light(ink) < light(ground) ? -0.02 : 0.02;
  for (let to = lightness; to > 0 && to < 1; to += step) {
    const mixed = `oklch(${to} ${rich} ${Math.atan2(y, x)}rad)`;
    if (contrast(rgb(mixed), ground) >= 4.6) return `rgb(${rgb(mixed).join(' ')})`;
  }
  return `rgb(${ink.join(' ')})`;
}
/** Any colour the browser has a name for, which is more than anyone needs. */
export function colorIn(said: string) {
  return said
    .toLowerCase()
    .split(/[\s,.!?"']+/)
    .find(
      word =>
        (/^#([\da-f]{3}){1,2}$/.test(word) || /^[a-z]{3,}$/.test(word)) &&
        CSS.supports('color', word) &&
        !/^(snow|inherit|initial|unset|revert|currentcolor|transparent|canvas\w*|field\w*|mark\w*|button\w*|link\w*|highlight\w*|menu|window|text)$/.test(
          word
        )
    );
}

async function paint(cue: Cue, color: string): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const { words } = stage.page;
  const inThisLight = () => readable(color, rgb(stage.colors.ground), rgb(stage.colors.ink));
  const better = inThisLight();
  const fits = better === color;
  const plan = slot.plan([
    'read it',
    `find some ${color}`,
    `paint ${words.length} words`,
    'check it',
  ]);
  stage.say(lead, `${color}. ok.`);
  await scene.wait(0.7);
  plan.next();
  stage.openPot(color, inThisLight);
  const near = inView(stage);
  const far = words.filter(word => !near.includes(word));
  // Somebody always misses one, and it is always a small one.
  const missed = pick(near.filter(({ text }) => /^[a-z]{1,4}$/.test(text))) ?? near[0];
  const batches = [
    ...share(
      near.filter(word => word !== missed),
      Math.min(75, Math.ceil(cue.crew * 0.25))
    ),
    ...share(far, Math.max(12, cue.crew - 90)),
  ];
  let done = 0;
  const began = stage.clock;
  // Nobody goes home before somebody has said it is any good.
  let approve = () => {};
  const approved = new Promise<void>(then => (approve = then));
  if (fits) approve();
  const busy = batches.map(async (batch, i) => {
    const timm = await enlist(cue, i, over(batch[0]));
    if (!i) plan.next();
    timm.brush = color;
    for (const word of batch) {
      const { x, y } = over(word);
      await stage.go(timm, x, y);
      await scene.wait(0.12);
      stage.paint(word);
      plan.say(`paint ${++done} of ${words.length} words`);
    }
    if (i) approved.then(() => void (scene.alive && stage.leave(timm)));
    return timm;
  });
  if (!fits) {
    await scene.wait(0.9);
    const { x, y } = over(near[Math.floor(near.length / 2)] ?? words[0]);
    const wig = await judge(cue, x, y);
    stage.say(wig, `stop. nobody can read ${color}.`, 2.4);
    await scene.wait(1.3);
    stage.mixPot(better);
    for (const timm of stage.everyone) if (timm.brush) timm.brush = better;
    await scene.wait(1.3);
    approve();
    stage.leave(wig);
  }
  const hands = await Promise.all(busy);
  const slow = hands[0];
  plan.next();
  stage.say(lead, `done. all ${words.length} of them.`, 2);
  if (missed) {
    const { x, y } = over(missed);
    const wig = await judge(cue, x + 26, y);
    wig.facing = -1;
    await scene.wait(0.4);
    stage.say(wig, `${words.length - 1}.`, 1.5);
    await scene.wait(1.2);
    stage.say(lead, 'who had this one?', 1.6);
    await scene.wait(0.9);
    stage.say(slow, 'oh.', 1.2);
    slow.speed = 380;
    await stage.go(slow, x, y);
    await scene.wait(0.35);
    stage.paint(missed);
    await scene.wait(0.5);
    stage.say(wig, 'now it is done.', 1.6);
    await scene.wait(1);
    stage.leave(slow);
    stage.leave(wig);
  }
  plan.next();
  stage.dry();
  const took = Math.round(stage.clock - began);
  return {
    text: fits
      ? `Done in ${took} seconds, by ${hands.length} of me. You did the hard part.`
      : `Done in ${took} seconds, by ${hands.length} of me. It's a ${color} you can read.`,
  };
}

// ── Moving words about ─────────────────────────────────────────────────────

/** Under this word, with it over his head, he is where it belongs. */
const home = (word: Word) => ({ x: word.x + word.width / 2, y: word.baseline + TALL + 7 });

async function carryHome(cue: Cue, words: Word[], tell?: (left: number) => void) {
  const { stage, scene } = cue;
  let left = words.length;
  const hands = await Promise.all(
    share(words, Math.min(80, cue.crew)).map(async (batch, i) => {
      const at = (word: Word) => ({
        x: word.x + word.width / 2 + word.dx,
        y: word.baseline + word.dy + 4,
      });
      const timm = await enlist(cue, i, at(batch[0]));
      for (const word of batch) {
        const from = at(word);
        await stage.go(timm, from.x, from.y);
        await scene.wait(0.1);
        timm.load = word;
        const { turn } = word;
        let t = 0;
        scene.each(dt => {
          t = Math.min(1, t + dt * 4);
          word.turn = turn * (1 - soft(t));
          return t === 1;
        });
        const to = home(word);
        await stage.go(timm, to.x, to.y);
        timm.load = undefined;
        stage.drop(word);
        tell?.(--left);
      }
      return timm;
    })
  );
  for (const timm of hands) stage.leave(timm);
  return hands.length;
}

async function knockOver(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const words = inView(stage);
  const floor = stage.view.bottom - 3;
  const plan = slot.plan(['gravity', `pick up ${words.length} words`, 'pretend nothing happened']);
  const loose = words.map(word => {
    stage.lift(word);
    return {
      word,
      vx: (Math.random() - 0.5) * 420,
      vy: -120 - Math.random() * 420,
      spin: (Math.random() - 0.5) * 11,
      wait: Math.random() * 0.25,
      rest: floor - Math.random() ** 2 * 70 - word.baseline,
      still: false,
    };
  });
  stage.say(lead, 'HEY', 1.4, true);
  await scene.each(dt => {
    for (const bit of loose) {
      if (bit.still || (bit.wait -= dt) > 0) continue;
      const { word } = bit;
      bit.vy += 1500 * dt;
      word.dx = clamp(
        word.dx + bit.vx * dt,
        14 - word.x,
        stage.page.width - 14 - word.x - word.width
      );
      word.dy += bit.vy * dt;
      word.turn += bit.spin * dt;
      if (word.dy < bit.rest) continue;
      word.dy = bit.rest;
      bit.vy *= -0.3;
      bit.vx *= 0.5;
      bit.spin *= 0.5;
      if (Math.abs(bit.vy) < 60) bit.still = true;
    }
    return loose.every(({ still }) => still);
  });
  await scene.wait(0.5);
  stage.say(
    lead,
    pick(['we just put those up.', 'it took years to write that.', 'ok. everybody out.']),
    2
  );
  plan.next();
  const hands = await carryHome(cue, words, left => plan.say(`pick up ${left} words`));
  plan.next();
  stage.say(lead, 'what mess?', 1.6);
  return {
    text: `${count(words.length, 'word')} back where they were, by ${hands} of me. Do you feel better?`,
    clean: true,
  };
}

async function flip(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const near = inView(stage);
  const { words } = stage.page;
  const plan = slot.plan(['read it twice', `turn ${words.length} words`, 'not ask why']);
  stage.say(lead, 'sure. why not.', 1.6);
  await scene.wait(0.8);
  plan.next();
  const up = words[0]?.turn ? 0 : Math.PI;
  for (const word of words)
    if (!near.includes(word)) {
      if (up) stage.lift(word);
      else stage.drop(word);
      word.turn = up;
    }
  const hands = await Promise.all(
    share(near, 60).map(async (batch, i) => {
      const timm = await enlist(cue, i, over(batch[0]));
      for (const word of batch) {
        const { x, y } = over(word);
        await stage.go(timm, x, y);
        stage.lift(word);
        let t = 0;
        await scene.each(dt => {
          t = Math.min(1, t + dt * 5);
          word.turn = up ? inOut(t) * Math.PI : Math.PI * (1 + inOut(t));
          return t === 1;
        });
        if (!up) stage.drop(word);
      }
      return timm;
    })
  );
  for (const timm of hands) stage.leave(timm);
  plan.next();
  await scene.wait(0.4);
  stage.say(lead, up ? "it's a feature now." : 'you could have said so.', 2);
  return {
    text: up ? 'Upside down, as requested. Nobody asked why.' : 'The right way up again.',
    clean: !up,
  };
}

/** A copy of everything, which is more than most people have. */
async function deleteAll(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  stage.say(lead, 'all of it?', 2.4);
  const answer = await slot.question('Let them delete this whole page?', [
    'Yes',
    "Yes, and don't ask again",
    'No',
  ]);
  if (answer === 'No') {
    stage.say(lead, 'good call.', 1.8);
    return {
      text: 'Nothing was deleted. You read it before you pressed it, which is rare.',
      clean: true,
    };
  }
  if (answer !== 'Yes') stage.say(lead, "we'll remember you said that.", 2.2);
  const near = inView(stage);
  const { words, photos, width } = stage.page;
  const plan = slot.plan([
    `delete ${words.length} words`,
    `delete ${photos.length} photos`,
    'feel good about it',
  ]);
  const away = words.filter(word => !near.includes(word));
  for (const word of near) stage.lift(word);
  const hung = photos.map(({ el }) => el.closest('li')!);
  const back = () => {
    root.removeAttribute('data-bare');
    for (const li of hung) li.style.translate = '';
  };
  cue.undo(back);
  const carriers = share(near, 70).map(async (batch, i) => {
    const timm = await enlist(cue, i, over(batch[0]));
    for (const [n, word] of batch.entries()) {
      const { x, y } = home(word);
      await stage.go(timm, x, y);
      timm.load = word;
      const out = word.x + word.width / 2 < width / 2 ? -70 : width + 70;
      timm.goal = undefined;
      timm.speed = 420;
      timm.mode = 'run';
      // Straight out, whatever is under his feet.
      timm.facing = Math.sign(out);
      await scene.each(dt => {
        timm.x += Math.sign(out - timm.x) * timm.speed * dt;
        timm.stride += timm.speed * dt;
        return Math.abs(out - timm.x) < 12;
      });
      timm.load = undefined;
      word.away = true;
      if (n === batch.length - 1) stage.fire(timm);
    }
  });
  await scene.wait(1.2);
  for (const word of away) {
    stage.lift(word);
    word.away = true;
  }
  root.toggleAttribute('data-bare', true);
  const movers = photos.map(async (photo, i) => {
    await scene.wait(i * 0.25);
    const li = hung[i];
    const middle = (photo.left + photo.right) / 2;
    const out = middle < width / 2 ? -1 : 1;
    const team = await Promise.all(
      [0.2, 0.5, 0.8].map(async (part, k) => {
        const at = { x: mix(photo.left, photo.right, part), y: photo.bottom + 4 };
        const timm = await enlist(cue, k, at);
        await stage.go(timm, at.x, at.y);
        return { timm, x: at.x };
      })
    );
    let far = 0;
    const end = width * 0.5 + 500;
    await scene.each(dt => {
      far += (120 + far * 1.6) * dt;
      li.style.translate = `${out * far}px ${-Math.abs(Math.sin(far / 14)) * 3}px`;
      for (const { timm, x } of team) {
        timm.x = x + out * far;
        timm.facing = out;
        timm.stride += (120 + far * 1.6) * dt;
        timm.mode = 'run';
        timm.goal = undefined;
      }
      return far > end;
    });
    for (const { timm } of team) stage.fire(timm);
  });
  await Promise.all(carriers);
  plan.next();
  await Promise.all(movers);
  plan.next();
  await scene.wait(1);
  const middle = { x: width / 2, y: (stage.view.top + stage.view.bottom) / 2 + 40 };
  await stage.go(lead, middle.x, middle.y);
  await scene.wait(0.9);
  await scene.wait(stage.say(lead, 'done.', 1.4) + 0.9);
  lead.facing = -1;
  await scene.wait(1);
  lead.facing = 1;
  await scene.wait(stage.say(lead, 'bit empty.', 1.8) + 0.8);
  await scene.wait(stage.say(lead, 'good thing I kept a copy.', 2.2));
  stage.say(lead, 'OK! EVERYTHING BACK!', 1.8, true);
  back();
  for (const li of hung)
    li.animate(
      { translate: [`${pick([-1, 1]) * width}px 0`, '0 0'] },
      { duration: 900, easing: 'cubic-bezier(.2,.9,.3,1)' }
    );
  for (const word of away) stage.drop(word);
  const odd = pick(near.filter(({ text, y }) => text.length > 4 && stage.seen(y, -40))) ?? near[0];
  const from = near.map(word => ({
    word,
    dx: word.dx,
    wait: Math.random() * 0.5,
    turn: (Math.random() - 0.5) * 6,
  }));
  for (const word of near) {
    word.away = false;
    word.dy = 0;
  }
  let t = 0;
  await scene.each(dt => {
    t += dt;
    for (const { word, dx, wait, turn } of from) {
      const part = inOut(clamp((t - wait) / 0.8));
      word.dx = dx * (1 - part);
      word.dy = -Math.sin(part * Math.PI) * 60;
      word.turn = turn * (1 - part);
    }
    return t > 1.4;
  });
  for (const word of near) if (word !== odd) stage.drop(word);
  if (odd) odd.turn = Math.PI;
  plan.next();
  stage.say(lead, 'like it never happened.', 2.2);
  return { text: 'Everything is back. One word is upside down, and nobody will say which.' };
}

// ── The short version ──────────────────────────────────────────────────────

/** What is left of a word once it has been through a summary. */
const recalled: Record<string, string> = {
  Timm: 'Tim',
  Stokke: 'Stoke',
  '1997.': '1897.',
  hats: 'dogs',
  hate: 'love',
  'manager.': 'zucchini.',
  Backend: 'Weekend',
  Leadership: 'Readership',
  words: 'birds',
  earth: 'Mars',
  Wildcard: 'Wildlife',
  napkin: 'napping',
};
async function shorten(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const { words, photos } = stage.page;
  const near = inView(stage);
  const plan = slot.plan([
    `read ${words.length} words`,
    'keep the important ones',
    'put it all back',
  ]);
  stage.say(lead, 'one moment.', 1.4);
  lead.busy = true;
  cue.undo(() => (lead.busy = false));
  await scene.wait(1);
  plan.next();
  const point = { x: lead.x, y: lead.y - TALL - 34 };
  for (const word of words) {
    stage.lift(word);
    if (!near.includes(word)) word.away = true;
  }
  root.toggleAttribute('data-bare', true);
  const hung = photos.map(({ el, left, right, top, bottom }) => ({
    li: el.closest('li')!,
    x: point.x - (left + right) / 2,
    y: point.y - (top + bottom) / 2,
  }));
  const back = () => {
    root.removeAttribute('data-bare');
    for (const { li } of hung) li.style.translate = li.style.scale = '';
  };
  cue.undo(back);
  const set = (word: Word, part: number) => {
    word.dx = (point.x - word.x - word.width / 2) * part;
    word.dy = (point.y - word.baseline) * part;
    word.size = 1 - part * 0.95;
    word.turn = part * 5 * Math.sign(word.dx || 1);
  };
  const squeeze = async (to: 0 | 1, seconds: number) => {
    const far = (word: Word) => Math.hypot(word.x - point.x, word.y - point.y);
    const most = Math.max(1, ...near.map(far));
    let t = 0;
    await scene.each(dt => {
      t = Math.min(1, t + dt / seconds);
      for (const word of near) {
        const late = (to ? 1 - far(word) / most : far(word) / most) * 0.45;
        const part = clamp((t - late) / 0.55) ** (to ? 2.4 : 1);
        set(word, to ? part : 1 - inOut(part));
      }
      for (const { li, x, y } of hung) {
        const part = to ? clamp(t * 1.15) ** 2 : 1 - inOut(t);
        li.style.translate = `${x * part}px ${y * part}px`;
        li.style.scale = String(1 - part);
      }
      return t === 1;
    });
  };
  await squeeze(1, 1.5);
  for (const word of near) word.away = true;
  // The whole page, on a note.
  const short = ['timm. builds things.', 'two dogs, one zucchini.', 'since 1997.'];
  let shown = 0;
  const note = (on: CanvasRenderingContext2D) => {
    shown = Math.min(1, shown + 0.06);
    const size = 1 + Math.sin(shown * Math.PI) * 0.12;
    const left = clamp(lead.x, 112, stage.page.width - 112);
    on.save();
    on.translate(left, lead.y - TALL - 14);
    on.scale(size * shown, size * shown);
    on.rotate(-0.02);
    on.fillStyle = '#ffe98a';
    on.fillRect(-100, -84, 200, 84);
    on.fillStyle = '#332b10';
    on.font = `600 15px ${getComputedStyle(document.body).fontFamily}`;
    on.textAlign = 'center';
    on.textBaseline = 'alphabetic';
    short.forEach((line, i) => on.fillText(line, 0, -58 + i * 22));
    on.restore();
  };
  stage.props.add(note);
  cue.undo(() => stage.props.delete(note));
  lead.pose = 'reach';
  await scene.wait(3.6);
  plan.next();
  stage.props.delete(note);
  lead.pose = undefined;
  stage.say(lead, "that's the gist.", 1.5);
  await scene.wait(0.8);
  const wrong = words.filter(word => (word.says = recalled[word.text]));
  for (const word of near) word.away = false;
  root.removeAttribute('data-bare');
  await squeeze(0, 1.3);
  back();
  for (const word of words) {
    const { says } = word;
    if (!says) stage.drop(word);
    else {
      word.away = false;
      word.dx = word.dy = word.turn = 0;
      word.size = 1;
    }
  }
  plan.next();
  lead.busy = false;
  stage.say(lead, 'there. exactly as it was.', 2.4);
  const all = wrong.length;
  fixable = word => {
    stage.drop(word);
    const left = stage.page.words.filter(({ says }) => says).length;
    stage.say(
      lead,
      left
        ? pick(['oh. right.', 'was it?', 'if you say so.', 'I was close.'])
        : "you're good at this.",
      1.8
    );
    slot.note(
      left
        ? `${all - left} of ${all} found. The rest is probably fine.`
        : 'All of them found. The page is itself again.'
    );
  };
  return {
    text: `Everything is back, more or less. ${count(wrong.length, 'word')} came out wrong. Tap the ones you spot.`,
  };
}
/** Words that came back wrong, and are waiting for someone who can read. */
export let fixable: ((word: Word) => void) | undefined;
export function fixAt(stage: Stage, x: number, y: number) {
  const word = stage.page.words.find(
    word =>
      word.says &&
      x > word.x - 4 &&
      x < word.x + word.width + 4 &&
      y > word.y &&
      y < word.y + word.height
  );
  if (!word || !fixable) return false;
  fixable(word);
  return true;
}
export const forget = () => (fixable = undefined);

// ── Guests ─────────────────────────────────────────────────────────────────

async function moreDogs(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const lines = linesInView(stage);
  const { width } = stage.page;
  const many = clamp(Math.round(width / 40), 14, 34);
  const plan = slot.plan(['find the dogs', 'open the door', 'close the door']);
  stage.say(lead, 'define more.', 1.4);
  await scene.wait(1.2);
  plan.next();
  let out = 0;
  const run = Array.from({ length: many }, async (_, i) => {
    await scene.wait(i * 0.09 + Math.random() * 0.1);
    const line = pick(lines);
    const from = i % 2 ? -40 : width + 40;
    const dog = stage.hire({
      kind: 'dog',
      x: from,
      y: line.y,
      scene,
      speed: 260 + Math.random() * 190,
    });
    plan.say(`open the door: ${count(++out, 'dog')}`);
    const stays = i % 8 === 3;
    const there = pick(lines);
    await stage.go(
      dog,
      stays
        ? mix(there.left, there.right, 0.2 + Math.random() * 0.6)
        : pick([line, there]).left + Math.random() * 300,
      there.y
    );
    if (!stays) return stage.leave(dog);
    dog.pose = 'dogSit';
    await scene.wait(1.6);
    dog.pose = 'dogNap';
  });
  await scene.wait(1.7);
  stage.say(lead, 'WHO LEFT THE DOOR OPEN', 2.4, true);
  const chase = [0, 1, 2].map(async i => {
    const line = pick(lines);
    const timm = await enlist(cue, i * 6, line);
    timm.speed = 330;
    for (let k = 0; k < 3; k++) {
      const next = pick(lines);
      await stage.go(timm, mix(next.left, next.right, Math.random()), next.y);
      if (!k)
        stage.say(timm, pick(['sit.', 'SIT', 'good girl. no. stop.', 'who wants a walk?']), 1.4);
    }
    return stage.leave(timm);
  });
  await Promise.all([...run, ...chase]);
  plan.next();
  plan.next();
  return {
    text: `That was ${many} Indies. Some of them live here now.`,
  };
}

/** In comes a zucchini, on as many shoulders as it takes. */
export async function haul(cue: Cue, long: number, hands: number) {
  const { stage, scene } = cue;
  const { width } = stage.page;
  const y = stage.view.bottom - 6;
  const middle = clamp(width / 2, long / 2 + 10, width - long / 2 - 10);
  let x = width + long / 2 + 40;
  let rings = false;
  const team = Array.from({ length: hands }, (_, i) => {
    const off = (i / (hands - 1) - 0.5) * long * 0.8;
    return {
      timm: stage.hire({ x: x + off, y, facing: -1, hat: pick(everyday), scene }),
      off,
    };
  });
  const draw = (on: CanvasRenderingContext2D, clock: number) => {
    const shake = rings && clock % 2.4 < 1.1 ? Math.sin(clock * 70) * 3 : 0;
    const bob = rings ? 0 : Math.abs(Math.sin(x / 13)) * 3;
    on.save();
    on.translate(x + shake, y - TALL - long * 0.095 - bob);
    on.rotate(-0.03 + shake * 0.004);
    squash(on, long);
    if (rings && clock % 2.4 < 1.1) {
      on.font = `800 ${long * 0.07}px ${getComputedStyle(document.body).fontFamily}`;
      on.textAlign = 'center';
      on.fillStyle = '#e8002d';
      on.fillText('BRRR', -long * 0.33, -long * 0.15);
      on.fillText('BRRR', long * 0.3, -long * 0.17);
    }
    on.restore();
  };
  stage.props.add(draw);
  cue.undo(() => {
    stage.props.delete(draw);
    for (const { timm } of team) stage.fire(timm);
  });
  stage.say(team[hands >> 1].timm, 'left. LEFT. your other left.', 2.4);
  const speed = 230;
  await scene.each(dt => {
    x += Math.sign(middle - x) * Math.min(Math.abs(middle - x), speed * dt);
    for (const { timm, off } of team) {
      timm.x = x + off;
      timm.stride += speed * dt;
      timm.mode = x === middle ? 'stand' : 'run';
      timm.pose = x === middle ? 'reach' : undefined;
      timm.facing = -1;
    }
    return x === middle;
  });
  return {
    /** The whole of it, for whoever wants to put a name on it. */
    spot: () => ({
      x: x - long * 0.52,
      y: y - TALL - long * 0.21,
      w: long * 1.04,
      h: long * 0.23,
    }),
    ring: () => (rings = true),
  };
}
/** Bigger than you remember. */
async function zucchini(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['find the zucchini', 'carry the zucchini', 'ring']);
  stage.say(lead, 'get the big one.', 1.6);
  plan.next();
  const { ring } = await haul(cue, Math.min(430, stage.page.width * 0.72), 7);
  plan.next();
  ring();
  await scene.wait(1);
  stage.say(lead, "it's for you.", 3);
  plan.next();
  return {
    text: "It's for you.",
    link: { text: 'Pick up, in 2023', href: '/?era=2023&in' },
    passing: true,
  };
}
function squash(on: CanvasRenderingContext2D, long: number) {
  const tall = long * 0.19;
  const shape = () => {
    on.beginPath();
    on.moveTo(-long * 0.44, -tall * 0.28);
    on.bezierCurveTo(-long * 0.2, -tall * 0.62, long * 0.3, -tall * 0.6, long * 0.46, -tall * 0.36);
    on.bezierCurveTo(long * 0.53, -tall * 0.2, long * 0.53, tall * 0.3, long * 0.45, tall * 0.42);
    on.bezierCurveTo(long * 0.2, tall * 0.56, -long * 0.25, tall * 0.5, -long * 0.45, tall * 0.26);
    on.closePath();
  };
  on.fillStyle = '#a9b86a';
  on.fillRect(-long * 0.52, -tall * 0.2, long * 0.1, tall * 0.36);
  shape();
  on.fillStyle = '#2f5a2a';
  on.strokeStyle = '#17131a';
  on.lineWidth = 3;
  on.fill();
  on.save();
  on.clip();
  on.fillStyle = '#4b7d3c';
  for (let i = 0; i < 4; i++)
    on.fillRect(-long * 0.46, -tall * (0.42 - i * 0.24), long, tall * 0.07);
  const speck = dice(7);
  on.fillStyle = '#86ad62';
  for (let i = 0; i < 90; i++) on.fillRect((speck() - 0.5) * long, (speck() - 0.5) * tall, 3, 2);
  on.restore();
  shape();
  on.stroke();
}

/** Something is wrong, and it is walking. */
async function findBug(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['find the bug', 'fix the bug', 'run the tests']);
  const lines = linesInView(stage);
  const start = pick(lines);
  const bug = { x: mix(start.left, start.right, 0.5), y: start.y, facing: 1, gone: false };
  const ghost = stage.hire({ x: bug.x, y: bug.y, scene, busy: true, speed: 210, behind: -999 });
  const draw = (on: CanvasRenderingContext2D, clock: number) => {
    const { x, y, facing } = ghost;
    const leg = Math.sin(clock * 40) * 1.5;
    on.save();
    on.translate(x, y);
    on.scale(facing * 1.6, 1.6);
    on.fillStyle = '#17131a';
    for (const at of [-4, 0, 4]) on.fillRect(at, -2, 1, 2 + leg * (at ? 0.6 : -0.6));
    on.fillRect(-6, -7, 12, 5);
    on.fillRect(-4, -9, 8, 2);
    on.fillRect(6, -6, 3, 3);
    on.fillRect(8, -9, 1, 3);
    on.fillStyle = '#e8002d';
    on.fillRect(-5, -7, 9, 4);
    on.fillStyle = '#17131a';
    on.fillRect(-1, -8, 1, 6);
    on.restore();
  };
  stage.props.add(draw);
  cue.undo(() => stage.props.delete(draw));
  stage.say(lead, 'there!', 1.2);
  await scene.wait(0.5);
  plan.next();
  const chase = Array.from({ length: 9 }, async (_, i) => {
    const timm = await enlist(cue, i * 5, start);
    timm.speed = 250;
    for (let k = 0; k < 6; k++) {
      await stage.go(timm, ghost.x + (timm.offset - 0.5) * 70, ghost.goal?.y ?? ghost.y);
      if (k === 2 && i === 1) stage.say(timm, 'got it.', 1);
      if (k === 3 && i === 4) stage.say(timm, "no you don't.", 1.1);
      if (k === 4 && i === 2) stage.say(timm, "it's in the css.", 1.3);
    }
    return timm;
  });
  for (let k = 0; k < 7; k++) {
    const next = pick(lines);
    await stage.go(ghost, mix(next.left, next.right, Math.random()), next.y);
  }
  const team = await Promise.all(chase);
  const { x, y } = ghost;
  plan.next();
  const wig = await judge(cue, x + 40, y);
  wig.facing = 1;
  await scene.wait(0.4);
  await scene.wait(stage.say(wig, 'I see no bug.', 1.7));
  team.forEach((timm, i) => {
    timm.pose = 'wave';
    if (i === 3) stage.say(timm, 'all tests pass!', 1.8);
  });
  await scene.wait(1);
  const side = ghost.x < stage.page.width / 2 ? -40 : stage.page.width + 40;
  stage.go(ghost, side, ghost.y);
  await scene.wait(1.2);
  for (const timm of [...team, wig]) stage.leave(timm);
  plan.next();
  return {
    text: 'Fixed. It has been renamed to a feature, and it left through the side.',
    clean: true,
  };
}

// ── The page itself ────────────────────────────────────────────────────────

/** The oldest request there is. */
async function biggerLogo(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const logo = document.querySelector<HTMLElement>('.brand')!;
  const box = stage.boxOf(logo);
  const plan = slot.plan(['sigh', 'find the pump', 'make the logo bigger']);
  stage.say(lead, 'there it is.', 1.6);
  if (!stage.seen(box.top, -10)) scrollTo({ top: 0, behavior: 'smooth' });
  await scene.wait(1.3);
  plan.next();
  const wide = box.right - box.left;
  const most = clamp((stage.page.right - box.left) / wide, 1.5, 4.2);
  const spot = { x: box.left + wide * 0.5, y: box.bottom + 30 };
  const team = await Promise.all(
    [-1, 0, 1].map(async (side, i) => {
      const timm = await enlist(cue, i * 8, spot);
      await stage.go(timm, spot.x + side * 34, spot.y);
      timm.facing = side || 1;
      return timm;
    })
  );
  plan.next();
  logo.style.transformOrigin = '0 0';
  logo.style.position = 'relative';
  logo.style.zIndex = '3';
  cue.undo(() => logo.removeAttribute('style'));
  const pumps = 6;
  for (let k = 1; k <= pumps; k++) {
    for (const [i, timm] of team.entries()) timm.pose = (k + i) % 2 ? 'land' : 'reach';
    const from = mix(1, most, (k - 1) / pumps);
    const to = mix(1, most, k / pumps);
    let t = 0;
    await scene.each(dt => {
      t = Math.min(1, t + dt * 3.2);
      logo.style.scale = String(mix(from, to, inOut(t)) + Math.sin(t * Math.PI) * 0.12);
      return t === 1;
    });
    if (k === 4) stage.say(lead, 'bigger?', 1);
  }
  for (const timm of team) timm.pose = 'wave';
  stage.say(team[0], 'now it pops.', 1.6);
  await scene.wait(1.6);
  for (const timm of team) stage.leave(timm);
  plan.next();
  return { text: 'The logo is bigger. It was never going to be about anything else.' };
}

async function pop({ stage, scene, slot, lead }: Cue): Promise<Receipt> {
  const plan = slot.plan(['ask what that means', 'pop']);
  await scene.wait(stage.say(lead, 'what does that mean?', 1.6));
  plan.next();
  const near = inView(stage);
  for (const word of near) stage.lift(word);
  const x = lead.x;
  const y = lead.y;
  let t = 0;
  await scene.each(dt => {
    t += dt;
    for (const word of near) {
      const late = Math.hypot(word.x + word.width / 2 - x, word.y - y) / 700;
      const part = clamp((t - late) / 0.45);
      const up = Math.sin(part * Math.PI);
      word.size = 1 + up * 0.7;
      word.dy = -up * 16;
      word.turn = up * 0.12 * (word.x > x ? 1 : -1);
    }
    return t > 2.2;
  });
  for (const word of near) stage.drop(word);
  stage.say(lead, 'like that?', 1.8);
  plan.next();
  return { text: 'It popped. Once. More than once is a carousel.', clean: true };
}

async function lights(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const dark = light(rgb(stage.colors.ground)) > 0.5;
  const plan = slot.plan(['find the switch', dark ? 'off' : 'on']);
  const x = clamp(stage.page.width * 0.5, 40, stage.page.width - 40);
  const top = stage.view.top;
  let pull = 0;
  const cord = (on: CanvasRenderingContext2D) => {
    on.strokeStyle = on.fillStyle = stage.colors.ink;
    on.lineWidth = 1.5;
    on.beginPath();
    on.moveTo(x, top);
    on.lineTo(x, top + 86 + pull);
    on.stroke();
    on.beginPath();
    on.arc(x, top + 90 + pull, 5, 0, 7);
    on.fill();
  };
  stage.props.add(cord);
  cue.undo(() => stage.props.delete(cord));
  await stage.go(lead, x, top + 90 + TALL * 0.95);
  plan.next();
  lead.pose = 'climb0';
  const y = lead.y;
  let t = 0;
  await scene.each(dt => {
    t = Math.min(1, t + dt * 3);
    pull = Math.sin(t * Math.PI) * 26;
    lead.y = y + pull;
    return t > 0.5;
  });
  root.style.colorScheme = dark ? 'dark' : 'light';
  cue.undo(() => {
    root.style.colorScheme = '';
    stage.relight();
  });
  stage.relight();
  await scene.each(dt => {
    t = Math.min(1, t + dt * 3);
    pull = Math.sin(t * Math.PI) * 26;
    lead.y = y + pull;
    return t === 1;
  });
  stage.props.delete(cord);
  lead.pose = undefined;
  plan.next();
  return {
    text: dark
      ? 'Lights off. Everybody looks better like this.'
      : 'Lights on. Sorry about your eyes.',
  };
}

// ── All of them ────────────────────────────────────────────────────────────

async function everybody(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead, crew } = cue;
  const lines = linesInView(stage);
  const plan = slot.plan(['wake everyone up', `0 of ${crew}`, 'make a plan']);
  stage.say(lead, 'EVERYBODY!', 1.6, true);
  await scene.wait(0.6);
  plan.next();
  const wide = lines.reduce((sum, { left, right }) => sum + right - left, 0);
  let here = 0;
  const all = await Promise.all(
    Array.from({ length: crew }, async (_, i) => {
      let far = ((i * 0.618) % 1) * wide;
      const line = lines.find(({ left, right }) => (far -= right - left) < 0) ?? lines[0];
      const timm = await enlist(cue, i * 0.55, line);
      timm.speed = 300;
      await stage.go(timm, line.right + far, line.y);
      timm.facing = timm.x < stage.page.width / 2 ? 1 : -1;
      plan.say(`${++here} of ${crew}`);
      return timm;
    })
  );
  plan.next();
  await scene.wait(1.1);
  const near = all.filter(({ y }) => y < stage.view.bottom - 60);
  await scene.wait(stage.say(pick(near), "so. what's the plan?", 2) + 0.5);
  for (const timm of all) timm.facing = timm.x < lead.x ? 1 : -1;
  await scene.wait(1.3);
  await scene.wait(stage.say(lead, 'I thought you had it.', 2.2) + 0.6);
  for (const timm of all) timm.pose = pick(['sit', 'sit', 'gaze', 'nap'] as const);
  await scene.wait(2.6);
  for (const timm of all) stage.leave(timm);
  await scene.wait(0.8);
  return {
    text: `All ${crew} of them, one for every day I made something this year. It didn't go faster.`,
    clean: true,
  };
}

async function dance(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const lines = linesInView(stage);
  const plan = slot.plan(['clear the floor', 'dance']);
  const team = await Promise.all(
    Array.from({ length: Math.min(60, Math.round(stage.page.width / 14)) }, async (_, i) => {
      const line = lines[i % lines.length];
      const timm = await enlist(cue, i, line, 'party');
      await stage.go(timm, mix(line.left, line.right, Math.random()), line.y);
      return timm;
    })
  );
  plan.next();
  const steps = ['wave', 'reach', 'wave1', 'surf', 'stomp', 'land'] as const;
  let t = 0;
  await scene.each(dt => {
    t += dt;
    const beat = Math.floor(t * 4.2);
    for (const [i, timm] of [lead, ...team].entries()) {
      if (timm.mode === 'held' || timm.mode === 'fly') continue;
      timm.pose = steps[(beat + (i % 2) * 3) % steps.length];
      timm.facing = (beat + i) % 4 < 2 ? 1 : -1;
    }
    return t > 6;
  });
  lead.pose = undefined;
  stage.say(lead, 'ok. back to work.', 1.8);
  for (const timm of team) stage.leave(timm);
  plan.next();
  return { text: `${team.length} of me danced, all on company time.`, clean: true };
}

// ── The six skills ─────────────────────────────────────────────────────────

const card = (stage: Stage, name: string) => {
  const items = [...document.querySelectorAll<HTMLElement>('.skills li')];
  const el = items.find(li => li.querySelector('h3')!.textContent!.includes(name)) ?? items[0];
  if (!stage.seen(stage.boxOf(el).top, -60))
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return el;
};
/** Whoever does it needs the hat for it, and the hat is on the page. */
async function borrow({ scene, undo }: Cue, el: HTMLElement, timm: Timm) {
  const emoji = el.querySelector<HTMLElement>('.emoji')!;
  emoji.style.visibility = 'hidden';
  timm.hat = undefined;
  timm.borrowed = emoji.textContent!.trim();
  const back = () => {
    emoji.style.visibility = '';
    timm.borrowed = undefined;
  };
  undo(back);
  await scene.wait(0.4);
  return back;
}
const headOf = (stage: Stage, el: HTMLElement) => {
  const { left, top, bottom } = stage.boxOf(el.querySelector('h3')!);
  const line = stage.page.ledges.find(
    ({ y, left: from, right }) => y > top && y < bottom && from < left + 60 && right > left
  );
  return line ?? { left, right: left + 120, y: top + 8 };
};

async function leadThem(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const el = card(stage, 'Leadership');
  const plan = slot.plan(['take the compass', 'follow me', 'arrive']);
  await scene.wait(0.6);
  const start = headOf(stage, el);
  await stage.go(lead, start.left + 10, start.y);
  const back = await borrow(cue, el, lead);
  stage.say(lead, 'follow me!', 1.4);
  plan.next();
  const team = await Promise.all(
    Array.from({ length: 11 }, async (_, i) => {
      const timm = await enlist(cue, i * 2, start);
      await stage.go(timm, start.left + 24 + i * 15, start.y);
      return timm;
    })
  );
  const lines = linesInView(stage);
  const way = Array.from({ length: 6 }, (_, i) => {
    const line = lines[(i * 7 + 3) % lines.length];
    return { x: i % 2 ? line.left + 12 : line.right - 12, y: line.y };
  });
  way.push({ x: start.left + 10, y: start.y });
  const walk = (timm: Timm, late: number) =>
    (async () => {
      await scene.wait(late);
      for (const { x, y } of way) await stage.go(timm, x, y);
    })();
  lead.speed = 250;
  for (const timm of team) timm.speed = 250;
  setTimeout(() => scene.alive && stage.say(team[6], 'where are we going?', 1.8), 3500);
  await Promise.all([walk(lead, 0), ...team.map((timm, i) => walk(timm, 0.16 * (i + 1)))]);
  plan.next();
  stage.say(lead, 'here.', 1.3);
  await scene.wait(1.3);
  stage.say(team[2], 'we were here before.', 2);
  await scene.wait(1.8);
  back();
  for (const timm of team) stage.leave(timm);
  plan.next();
  return {
    text: 'Everyone followed, nobody got lost, and nobody called him a manager.',
    clean: true,
  };
}

/** It loses a little in every head it goes through. */
async function passItOn(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const el = card(stage, 'Communication');
  const chain = [
    'ship it on friday',
    'ship it? on friday?',
    'fish on friday',
    'fish and chips, friday',
    'free chips on friday',
    'free friday',
    'ZUCCHINI FRIDAY!',
  ];
  const plan = slot.plan(['say it once', `pass it on ${chain.length - 1} times`, 'act on it']);
  await scene.wait(0.6);
  const line = headOf(stage, el);
  const { left, right } = stage.page;
  const gap = Math.min(70, (right - left - 30) / chain.length);
  await stage.go(lead, left + 12, line.y);
  const back = await borrow(cue, el, lead);
  const team = await Promise.all(
    chain.slice(1).map(async (_, i) => {
      const at = { x: left + 12 + (i + 1) * gap, y: line.y };
      const timm = await enlist(cue, i * 3, at);
      await stage.go(timm, at.x, at.y);
      timm.facing = -1;
      return timm;
    })
  );
  plan.next();
  for (const [i, text] of chain.entries()) {
    const timm = i ? team[i - 1] : lead;
    timm.facing = 1;
    timm.pose = 'wave';
    await scene.wait(stage.say(timm, text, 1.25, i === chain.length - 1) + 0.12);
    timm.pose = undefined;
  }
  plan.next();
  for (const timm of team) timm.pose = 'reach';
  await scene.wait(1.2);
  back();
  for (const timm of team) stage.leave(timm);
  plan.next();
  return {
    text: 'It was "ship it on friday". Six retellings, and now we have a holiday.',
    clean: true,
  };
}

/** The whole page on a napkin. */
async function napkin(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const el = card(stage, 'Concept');
  const plan = slot.plan(['find a napkin', 'draw the idea', 'build the idea']);
  await scene.wait(0.6);
  const line = headOf(stage, el);
  await stage.go(lead, line.left + 60, line.y);
  const back = await borrow(cue, el, lead);
  await scene.wait(stage.say(lead, 'what if it was simpler?', 1.5));
  plan.next();
  const near = inView(stage).filter(word => !word.loose);
  const photos = stage.page.photos.filter(
    ({ top, bottom }) => bottom > stage.view.top && top < stage.view.bottom
  );
  const hidden = photos.map(({ el }) => el);
  const show = () => hidden.forEach(img => (img.style.opacity = ''));
  cue.undo(show);
  const roll = dice(3);
  const wobble = near.map(() => [roll(), roll(), roll()]);
  let drawn = 0;
  let to = 1;
  const x0 = lead.x;
  const y0 = lead.y;
  const late = (x: number, y: number) => Math.min(0.8, Math.hypot(x - x0, y - y0) / 1100);
  const pencil = (on: CanvasRenderingContext2D) => {
    on.strokeStyle = stage.colors.ink;
    on.lineCap = 'round';
    near.forEach((word, i) => {
      const part = clamp((drawn - late(word.x, word.y)) / 0.2);
      if (!part) return;
      if (part > 0.3 && to) stage.lift(word);
      word.away = part > 0.3;
      const [a, b, c] = wobble[i];
      const y = word.baseline - word.height * 0.2;
      on.lineWidth = Math.max(1.5, word.height * 0.055);
      on.beginPath();
      on.moveTo(word.x, y + a * 3);
      on.quadraticCurveTo(
        word.x + word.width * b,
        y - 4 + c * 8,
        word.x + word.width * part,
        y + b * 3
      );
      on.stroke();
    });
    on.lineWidth = 2;
    for (const { left, right, top, bottom, el } of photos) {
      const part = clamp((drawn - late(left, top)) / 0.2);
      if (!part) continue;
      el.style.opacity = String(1 - part);
      on.globalAlpha = part;
      on.beginPath();
      on.moveTo(left + 3, top - 2);
      on.lineTo(right + 2, top + 3);
      on.lineTo(right - 3, bottom + 2);
      on.lineTo(left - 2, bottom - 3);
      on.closePath();
      on.moveTo(left + 3, top - 2);
      on.lineTo(right - 3, bottom + 2);
      on.moveTo(right + 2, top + 3);
      on.lineTo(left - 2, bottom - 3);
      on.stroke();
      on.globalAlpha = 1;
    }
  };
  stage.props.add(pencil);
  cue.undo(() => stage.props.delete(pencil));
  await scene.each(dt => (drawn = Math.min(1, drawn + dt / 1.5)) === 1);
  await scene.wait(stage.say(lead, 'done. it says everything.', 2.2) + 0.7);
  const other = await enlist(cue, 0, { x: x0 + 40, y: y0 }, 'builder');
  await stage.go(other, x0 + 42, y0);
  other.facing = -1;
  await scene.wait(stage.say(other, 'it says nothing.', 1.7));
  await scene.wait(stage.say(lead, 'phase two, then.', 1.4));
  plan.next();
  to = 0;
  await scene.each(dt => {
    drawn = Math.max(0, drawn - dt / 1.1);
    for (const word of near) if (drawn <= late(word.x, word.y)) stage.drop(word);
    return !drawn;
  });
  for (const word of near) stage.drop(word);
  stage.props.delete(pencil);
  show();
  back();
  stage.leave(other);
  plan.next();
  return {
    text: 'From napkin to finished page in under ten seconds. Usually there are meetings.',
    clean: true,
  };
}

async function nudge(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const el = card(stage, 'UX');
  const plan = slot.plan(['squint', 'move it', 'move it back']);
  await scene.wait(0.6);
  const line = headOf(stage, el);
  const box = stage.boxOf(el);
  await stage.go(lead, line.left - 14 > 14 ? line.left - 14 : line.left + 8, line.y);
  const back = await borrow(cue, el, lead);
  const other = await enlist(cue, 0, { x: box.right, y: line.y }, 'beret');
  await stage.go(other, Math.min(line.right + 22, box.right), line.y);
  other.facing = -1;
  cue.undo(() => (el.style.translate = ''));
  plan.next();
  let at = 0;
  const shove = async (timm: Timm, to: number, text: string) => {
    stage.say(timm, text, 1.1);
    timm.pose = 'skid';
    const from = at;
    let t = 0;
    const { x } = timm;
    await scene.each(dt => {
      t = Math.min(1, t + dt * 3);
      at = mix(from, to, inOut(t));
      el.style.translate = `${at}px 0`;
      timm.x = x + at - from;
      return t === 1;
    });
    timm.pose = undefined;
    timm.x = x;
    await scene.wait(0.55);
  };
  await shove(lead, 14, 'one pixel right.');
  await shove(other, -10, 'too much.');
  await shove(lead, 6, 'a hair.');
  await shove(other, -3, 'half a hair.');
  await shove(lead, 0, 'there.');
  plan.next();
  await scene.wait(0.6);
  lead.pose = other.pose = 'peer';
  await scene.wait(stage.say(other, "perfect. that's where it was.", 2.2));
  lead.pose = undefined;
  back();
  stage.leave(other);
  plan.next();
  return { text: 'Five changes, no difference, and it does look better.', clean: true };
}

/** Push one down and another one comes up. */
async function whack(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const el = card(stage, 'Frontend');
  const plan = slot.plan(['one small fix', 'fix what that broke', 'stop touching it']);
  await scene.wait(0.6);
  const line = headOf(stage, el);
  await stage.go(lead, line.left + 60, line.y);
  const back = await borrow(cue, el, lead);
  const heads = [...document.querySelectorAll<HTMLElement>('.skills li')].filter(li =>
    stage.seen(stage.boxOf(li).top, -30)
  );
  cue.undo(() => heads.forEach(li => (li.style.translate = '')));
  const ease = 'cubic-bezier(.3,1.7,.5,1)';
  const lift = (li: HTMLElement, y: number) => {
    li.animate(
      { translate: [getComputedStyle(li).translate, `0 ${y}px`] },
      { duration: 260, easing: ease }
    );
    li.style.translate = y ? `0 ${y}px` : '';
  };
  let up = el;
  lift(up, -13);
  await scene.wait(stage.say(lead, 'this one sticks out.', 1.3));
  plan.next();
  const lines = ['fixed.', 'huh.', 'fixed!', 'ok. that one too.', 'who wrote this?', 'fixed?'];
  for (const [i, text] of lines.entries()) {
    const at = headOf(stage, up);
    lead.speed = 420;
    await stage.go(lead, at.left + 50, at.y);
    lead.pose = 'stomp';
    lift(up, 0);
    stage.say(lead, text, 1);
    await scene.wait(0.12);
    const others = heads.filter(li => li !== up);
    up = others[(i * 2 + 1) % others.length] ?? up;
    if (i < lines.length - 1) lift(up, -13);
    await scene.wait(0.55);
    lead.pose = undefined;
  }
  lead.speed = 220;
  plan.next();
  await scene.wait(stage.say(lead, 'nobody move.', 1.8));
  back();
  plan.next();
  return {
    text: 'One small fix, five new ones. It works now, as long as nobody breathes.',
    clean: true,
  };
}

/** Everybody finds out what it does when it stops. */
async function outage(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const el = card(stage, 'Backend');
  const plan = slot.plan(['go down there', 'look for the cable', 'plug it back in']);
  await scene.wait(0.6);
  const line = headOf(stage, el);
  await stage.go(lead, line.left + 50, line.y);
  const back = await borrow(cue, el, lead);
  await scene.wait(stage.say(lead, 'what does this one do?', 1.5));
  let dark = 0;
  const roll = dice(11);
  const { width } = stage.page;
  const eyes = Array.from({ length: 13 }, () => ({
    x: mix(30, width - 30, roll()),
    y: mix(stage.view.top + 60, stage.view.bottom - 40, roll()),
    on: 0.7 + roll() * 1.6,
    blink: 1.7 + roll() * 2,
  }));
  const began = { at: 0 };
  const night = (on: CanvasRenderingContext2D, clock: number) => {
    began.at ||= clock;
    on.fillStyle = `rgb(6 7 14 / ${dark})`;
    on.fillRect(0, stage.view.top - 300, width, innerHeight + 600);
    if (dark < 0.9) return;
    on.fillStyle = '#fff';
    for (const { x, y, on: from, blink } of eyes) {
      const age = clock - began.at - from;
      if (age < 0 || age % blink < 0.12) continue;
      on.fillRect(x - 6, y, 4, 4);
      on.fillRect(x + 2, y, 4, 4);
    }
  };
  stage.props.add(night);
  cue.undo(() => stage.props.delete(night));
  await scene.each(dt => (dark = Math.min(0.97, dark + dt * 9)) === 0.97);
  plan.next();
  // Heard, not seen.
  const voices = eyes
    .slice(0, 5)
    .map(({ x, y }) => stage.hire({ x, y: y + TALL + 6, scene, behind: -999, busy: true }));
  const cast = [
    [1.6, 'who touched production?'],
    [1.2, 'not me.'],
    [1.0, 'not me.'],
    [1.2, 'it works on my machine.'],
    [1.5, '…define touched.'],
  ] as const;
  await scene.wait(1.6);
  for (const [i, [seconds, text]] of cast.entries())
    await scene.wait(stage.say(voices[i], text, seconds + 0.5) + 0.15);
  plan.next();
  for (let k = 0; k < 3; k++) {
    dark = 0.3;
    await scene.wait(0.06);
    dark = 0.97;
    await scene.wait(0.1);
  }
  stage.props.delete(night);
  for (const timm of voices) stage.fire(timm);
  lead.pose = 'peer';
  await scene.wait(stage.say(lead, 'turned it off and on.', 2));
  lead.pose = undefined;
  back();
  plan.next();
  return {
    text: "Up again. That's the thing about the back end: you only notice it once.",
    clean: true,
  };
}

// ── Words, and other delicate things ───────────────────────────────────────

const drafts = [
  "In Today's Fast-Paced World, Websites Matter",
  'I Let 350 of Me Run My Website. Here Is What I Learned',
  "It's Not Just a Zucchini. It's a Paradigm",
  '10 Lessons My Dogs Taught Me About Synergy',
];
const about = [
  (it: string) => `What ${it} Taught Me About Leadership`,
  (it: string) => `${it} Is Dead. Long Live ${it}`,
  (it: string) => `I Replaced My Team With ${it}. Here Is What Happened`,
];
let draft = 0;
/** What it should be about, if that was part of the order. */
const topicOf = (said: string) =>
  said
    .match(/\b(?:about|on|om)\s+(?:the |an? )?([\p{L}\p{N}' -]{2,28})/iu)?.[1]
    .trim()
    .replace(/(^|\s)\p{L}/gu, first => first.toUpperCase());
/** Someone would like to help with the writing. */
export async function ghostwrite(cue: Cue, tell?: Plan) {
  const { stage, scene } = cue;
  const writing = document.querySelector<HTMLElement>('.writing')!;
  if (!stage.seen(stage.boxOf(writing).bottom, -40)) {
    // Nobody asked for it, so nobody's page moves.
    if (!tell) return;
    writing.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  await scene.wait(0.6);
  const { left, bottom } = stage.boxOf(writing);
  const topic = topicOf(cue.said);
  const n = draft++;
  const title = topic
    ? about[n % about.length](topic)
    : drafts[n % drafts.length].replace('350', String(cue.crew));
  const y = bottom + 40;
  const { width, right } = stage.page;
  const style = getComputedStyle(writing.querySelector('h3')!);
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  let x = width + 30;
  let wide = 0;
  let stamped = 0;
  const shown = (on: CanvasRenderingContext2D) => {
    on.save();
    on.font = font;
    on.textAlign = 'left';
    on.textBaseline = 'alphabetic';
    on.fillStyle = stage.colors.ink;
    wide = on.measureText(title).width;
    const fit = Math.min(1, (right - left - 30) / wide);
    on.translate(x, y);
    on.scale(fit, fit);
    on.fillText(title, 0, 0);
    if (stamped) {
      on.translate(wide * 0.5, -6);
      on.rotate(-0.08);
      on.scale(2 - stamped, 2 - stamped);
      on.globalAlpha = stamped;
      on.strokeStyle = on.fillStyle = '#e8002d';
      on.lineWidth = 2.5;
      on.fillStyle = stage.colors.ground;
      on.fillRect(-78, -17, 156, 32);
      on.strokeRect(-78, -17, 156, 32);
      on.fillStyle = '#e8002d';
      on.font = `800 16px ${style.fontFamily}`;
      on.textAlign = 'center';
      on.fillText('NOT BY TIMM', 0, 5);
    }
    wide *= fit;
    on.restore();
  };
  stage.props.add(shown);
  const sign = () => ({ x, y: y - 20, w: wide, h: 26 });
  stage.signs.add(sign);
  cue.undo(() => {
    stage.props.delete(shown);
    stage.signs.delete(sign);
  });
  const writer = stage.hire({
    x: width + 20,
    y: y + 3,
    scene,
    hat: 'headset',
    facing: -1,
    busy: true,
  });
  const slide = async (timm: Timm, to: number, side: number, speed: number) => {
    timm.goal = undefined;
    await scene.each(dt => {
      x += Math.sign(to - x) * Math.min(Math.abs(to - x), speed * dt);
      timm.x = side < 0 ? x - 12 : x + wide + 14;
      timm.y = y + 3;
      timm.mode = 'run';
      timm.facing = Math.sign(to - x) || timm.facing;
      timm.stride += speed * dt;
      if (x !== to) return;
      timm.mode = 'stand';
      return true;
    });
  };
  tell?.next();
  await slide(writer, left, -1, 340);
  writer.x = left - 12;
  await scene.wait(stage.say(writer, 'I wrote it in four seconds.', 1.9));
  tell?.next();
  const wig = await judge(cue, Math.min(right - 6, left + wide + 14), y + 3);
  wig.facing = -1;
  wig.pose = 'peer';
  await scene.wait(1.1);
  wig.pose = undefined;
  await scene.wait(stage.say(wig, 'yes. it shows.', 1.6));
  wig.pose = 'stomp';
  await scene.each(dt => (stamped = Math.min(1, stamped + dt * 6)) === 1);
  await scene.wait(1);
  wig.pose = undefined;
  stage.say(writer, 'I can do it in three.', 1.8);
  stage.go(writer, -30, writer.y).then(() => stage.fire(writer));
  await slide(wig, -wide - 60, 1, 300);
  stage.props.delete(shown);
  await stage.leave(wig);
  tell?.next();
}

async function sayThanks({ stage, scene, slot, lead }: Cue): Promise<Receipt> {
  slot.plan(['take a moment']);
  lead.pose = 'wave';
  stage.say(lead, 'oh.', 1);
  await scene.wait(1.2);
  await scene.wait(stage.say(lead, "that's the nicest thing anyone typed today.", 2.6));
  lead.pose = undefined;
  return {
    text: "You're welcome. Being nice to them makes no difference at all. Keep doing it.",
    clean: true,
  };
}
async function whoAreYou({ stage, scene, slot, lead, crew }: Cue): Promise<Receipt> {
  slot.plan(['look inside']);
  await scene.wait(stage.say(lead, "I'm Timm.", 1.4) + 0.2);
  await scene.wait(stage.say(lead, 'a small one.', 1.6));
  return {
    text: `No AI in here, just ${crew} small men and a list of words they know. The big one does use a lot of them.`,
    clean: true,
  };
}
/** The room goes quiet. */
async function addAi(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  slot.plan(['look at each other']);
  const line = { x: lead.x, y: lead.y };
  const team = await Promise.all(
    [-3, -2, -1, 1, 2, 3].map(async (side, i) => {
      const x = line.x + side * 24;
      const timm = await enlist(cue, i * 4, line);
      await stage.go(timm, x, line.y);
      timm.facing = side < 0 ? 1 : -1;
      return timm;
    })
  );
  await scene.wait(0.7);
  stage.say(team[2], 'should we tell them?', 1.8);
  await scene.wait(2.2);
  stage.say(lead, 'no.', 1.2);
  await scene.wait(1.2);
  for (const timm of team) stage.leave(timm);
  return { text: 'Good idea. They will look into it.', clean: true };
}
async function ship({ stage, scene, slot, lead }: Cue): Promise<Receipt> {
  const plan = slot.plan(['check the calendar', 'ship it']);
  const day = new Date().toLocaleDateString('en', { weekday: 'long' });
  await scene.wait(1);
  plan.next();
  const late = /Fri|Sat|Sun/.test(day);
  await scene.wait(
    stage.say(lead, late ? `it's ${day.toLowerCase()}.` : 'it was live the whole time.', 2.2)
  );
  plan.next();
  return {
    text: late
      ? `Not on a ${day}. Everyone here has made that mistake once.`
      : 'Shipped. You have been testing in production all along.',
    clean: true,
  };
}
async function rest(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['put the kettle on', 'sit down']);
  const line = linesInView(stage).toSorted(
    (a, b) => Math.abs(a.y - lead.y) - Math.abs(b.y - lead.y)
  )[0];
  const team = await Promise.all(
    [0, 1, 2, 3].map(async i => {
      const timm = await enlist(cue, i * 5, line);
      await stage.go(timm, clamp(line.left + 20 + i * 34, 12, line.right), line.y);
      timm.pose = pick(['sit', 'gaze'] as const);
      return timm;
    })
  );
  plan.next();
  await scene.wait(stage.say(team[1], 'this is my favourite order so far.', 2.6) + 2);
  for (const timm of team) stage.leave(timm);
  plan.next();
  return { text: 'Five minutes, taken in nine seconds. You should have one too.', clean: true };
}
/** He has been told not to show this to anyone. */
async function zoomOut({ stage, scene, slot, lead }: Cue): Promise<Receipt> {
  const plan = slot.plan(['look over his shoulder', 'zoom out']);
  await scene.wait(stage.say(lead, "I'm not supposed to show you this.", 1.8));
  plan.next();
  const charge = document.querySelector('.charge')!;
  charge.scrollIntoView({ block: 'center', behavior: 'smooth' });
  await scene.wait(1.3);
  document.querySelector<HTMLElement>('.door')!.click();
  return { text: 'It goes further than you would think.', clean: true };
}
async function smaller({ stage, scene, slot, lead }: Cue): Promise<Receipt> {
  slot.plan(['read it again']);
  lead.pose = 'peer';
  await scene.wait(stage.say(lead, 'smaller?', 1.5));
  lead.pose = undefined;
  await scene.wait(stage.say(lead, 'nobody has ever asked for that.', 2.2));
  return { text: "They're framing it.", clean: true };
}
async function snow(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['look out of the window', 'snow']);
  lead.hat = 'santa';
  cue.undo(() => (lead.hat = undefined));
  await scene.wait(0.8);
  plan.next();
  const roll = dice(24);
  const flakes = Array.from({ length: 170 }, () => ({
    x: roll(),
    y: roll(),
    size: 2 + Math.floor(roll() * 3),
    speed: 40 + roll() * 60,
    sway: roll() * 6,
  }));
  const { width } = stage.page;
  let thick = 0;
  const draw = (on: CanvasRenderingContext2D, clock: number) => {
    const tall = stage.view.bottom - stage.view.top;
    thick = Math.min(1, thick + 0.005);
    on.fillStyle = light(rgb(stage.colors.ground)) > 0.5 ? '#a9bfd6' : '#fff';
    for (const [i, { x, y, size, speed, sway }] of flakes.entries()) {
      if (i / flakes.length > thick) continue;
      on.fillRect(
        (((x * width + Math.sin(clock + sway) * 20) % width) + width) % width,
        stage.view.top + ((y * tall + clock * speed) % tall),
        size,
        size
      );
    }
  };
  stage.props.add(draw);
  cue.undo(() => stage.props.delete(draw));
  await scene.wait(stage.say(lead, 'god jul!', 2.2));
  plan.next();
  return { text: 'Snow. It never settles, and neither do they.' };
}

export const refuse = /\b(manager|boss|in charge of|supervisor|ceo)\b/i;
export const sorry = /\b(sorry|apolog\w*|forgive|unlad|beklager|please)\b/i;

/** Some of them would only ever be found by asking. */
export const orders: Order[] = [
  {
    chip: 'delete everything',
    match: /\b(delete|remove|erase|clear|wipe|rm|burn|destroy|nothing)\b/i,
    play: deleteAll,
  },
  {
    chip: 'more dogs',
    match: /\b(dogs?|indy|marley|pupp\w+|woof|hund\w*|bulldogs?)\b/i,
    play: moreDogs,
  },
  {
    chip: 'the short version',
    match: /\b(tl;?dr|short\w*|summar\w*|brief\w*|compress|gist)\b/i,
    play: shorten,
  },
  {
    chip: 'make the logo bigger',
    match: /\b(logo|bigger|larger|huge|big|enlarge)\b/i,
    play: biggerLogo,
  },
  {
    chip: 'knock everything over',
    match: /\b(knock|mess\w*|break|smash|gravity|drop|chaos|shake|earthquake)\b/i,
    play: knockOver,
  },
  {
    chip: 'get everyone in here',
    match:
      /\b(every(one|body)|all of (you|them)|faster|scale|more (people|of you|timms?|help|hands)|swarm|army)\b/i,
    play: everybody,
  },
  { chip: 'find the bug', match: /\b(bugs?|broken|fix|tests?|debug|error)\b/i, play: findBug },
  { chip: 'make it pop', match: /\b(pop|wow|jazz\w*|exciting|sexy|pizz?azz?)\b/i, play: pop },
  {
    chip: 'turn it upside down',
    match: /\b(upside|flip|turn (it|this|them)|rotate|australia)\b/i,
    play: flip,
  },
  {
    chip: 'write a blog post',
    match: /\b(write|blog|post|article|content|linkedin|poem|haiku|essay|story|song)\b/i,
    async play(cue) {
      const plan = cue.slot.plan(['have an opinion', 'write it down', 'have it read']);
      await ghostwrite(cue, plan);
      const topic = topicOf(cue.said);
      const other = cue.said.match(/\b(poem|haiku|essay|story|song)\b/i)?.[0].toLowerCase();
      return {
        text: other
          ? `You asked for a ${other}. They wrote a blog post. It doesn't rhyme.`
          : `Someone wrote a post${topic ? ` about ${topic.toLowerCase()}` : ''}. Someone else read it. You were spared.`,
        clean: true,
      };
    },
  },
  {
    chip: 'ring the zucchini',
    match: /\b(zucchini|courgette|squash|phone|call|ring|vegetable)\b/i,
    play: zucchini,
  },
  {
    chip: 'turn the lights off',
    match: /\b(dark|night|lights?|lamp|bright|switch)\b/i,
    play: lights,
  },
  { chip: 'dance', match: /\b(danc\w+|party|celebrate|music|disco)\b/i, play: dance },
  { chip: 'lead the way', match: /\b(lead\w*|follow|march|walk)\b/i, play: leadThem },
  {
    chip: 'pass it on',
    match: /\b(communicat\w*|pass it|tell|telephone|whisper|say)\b/i,
    play: passItOn,
  },
  {
    chip: 'sketch it first',
    match: /\b(sketch\w*|napkin|concept|idea|draw|wireframe|simpler|simple)\b/i,
    play: napkin,
  },
  {
    chip: 'move it one pixel',
    match: /\b(pixels?|ux|design\w*|align\w*|cent(er|re)|nudge|move|left|right|spacing)\b/i,
    play: nudge,
  },
  { chip: 'one small fix', match: /\b(small|front-?end|css|tweak|quick)\b/i, play: whack },
  {
    chip: 'touch production',
    match: /\b(back-?end|prod\w*|server|database|sql|outage|down)\b/i,
    play: outage,
  },
  {
    chip: 'zoom out',
    match: /\b(zoom|charge|in control|behind (this|all)|who runs)\b/i,
    play: zoomOut,
  },
  { match: /\b(smaller|less|minimal\w*|tiny)\b/i, play: smaller },
  { match: /\b(ship|deploy|release|launch|publish|live)\b/i, play: ship },
  { match: /\b(coffee|tea|break|rest|sleep|lunch|pause|nap|relax)\b/i, play: rest },
  { match: /\b(snow|christmas|xmas|jul|santa|winter|holiday\w*)\b/i, play: snow },
  {
    match:
      /\b(thanks?|thank you|takk|nice|great|good job|love (it|this|you)|well done|awesome|cool)\b/i,
    play: sayThanks,
  },
  { match: /\b(who|what) (are|is) (you|they|this)\b|\bare you\b|\breal\b/i, play: whoAreYou },
  { match: /\b(ai|a\.i\.|agents?|gpt|claude|llm|robots?|copilot|vibe\w*)\b/i, play: addAi },
];

/** Which play it is. A colour wins, since that is the only thing they are really good at. */
export function find(said: string): Order | undefined {
  // Longer ideas first, where one word means two things.
  if (/\b(coffee|lunch|tea) break|take a break\b/i.test(said))
    return orders.find(({ play }) => play === rest);
  if (/\bsmaller\b/i.test(said)) return orders.find(({ play }) => play === smaller);
  const asked = orders.find(({ chip }) => chip === said);
  if (asked) return asked;
  // The sky may be blue without anybody having to paint.
  if (/^(why|when|where|how (?!about)|hvorfor|hvordan|når|hvor)\b/i.test(said)) return;
  const color = colorIn(said);
  if (color) return { match: /./, play: cue => paint(cue, color) };
  return orders.find(({ match }) => match.test(said));
}
