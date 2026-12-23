/**
 * What his weight does to the type. The browser hides a word or a letter without
 * the page being touched, and it is drawn here instead, wherever it has got to.
 */
import { inOut } from '../../lib/math';
import type { Hero } from './hero';
import type { Ledge, Level, Word } from './level';

const STIFF = 380;
const DAMP = 13;
/** Enough for a paragraph in ruins. */
const POOL = 150;

interface Loose {
  word?: Word;
  index: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  age: number;
  /** Seconds it stays away. */
  away: number;
  /** Seconds before it notices the lines it falls past. */
  blind: number;
  rests: boolean;
  /** Where it set off for home from. */
  fromX: number;
  fromY: number;
  fromTurn: number;
}

/** Half of what he is across, and a bit for his elbows. */
const HOLE = 19;
const middle = ({ x, at }: Word, i: number) => x + (at[i] + at[i + 1]) / 2;
const HOME = 0.55;
const NAME = 'timm-took';

export function looseType(level: Level) {
  // Without this he still runs. The words just don't mind.
  const taken = 'highlights' in CSS ? new Highlight() : undefined;
  if (taken) CSS.highlights.set(NAME, taken);
  const moving: Word[] = [];
  const pool: Loose[] = Array.from({ length: POOL }, () => ({
    index: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    turn: 0,
    spin: 0,
    age: 0,
    away: 0,
    blind: 0,
    rests: false,
    fromX: 0,
    fromY: 0,
    fromTurn: 0,
  }));
  let next = 0;

  function lift(word: Word) {
    if (!word.shown || !taken) return;
    word.shown = false;
    taken.add(word.range);
    moving.push(word);
  }

  /** Falls off to both sides of where his feet are. */
  const share = (word: Word, x: number) => {
    const off = Math.max(0, word.x - x, x - word.x - word.width);
    return Math.exp(-(off * off) / 1100);
  };

  /** Take a letter out of its word, and leave it hanging in the air for now. */
  function pull(word: Word, i: number) {
    const letter = pool[next++ % POOL];
    if (letter.word) letter.word.gone &= ~(1 << letter.index);
    lift(word);
    word.gone |= 1 << i;
    letter.word = word;
    letter.index = i;
    letter.x = middle(word, i);
    letter.y = word.baseline + word.dip;
    letter.turn = letter.age = 0;
    letter.rests = false;
    return letter;
  }

  return {
    /** Hide a letter for good, or until it is given back. */
    take: (range: StaticRange) => taken?.add(range),
    give: (range: StaticRange) => taken?.delete(range),

    press({ words }: Ledge, x: number, force: number) {
      if (!taken) return;
      for (const word of words) {
        const part = share(word, x);
        if (part < 0.05) continue;
        lift(word);
        word.speed += force * part;
      }
    },

    /** Knock up to `count` letters out from under him. */
    knock({ words }: Ledge, x: number, count: number, vx: number, vy: number) {
      if (!taken) return;
      for (const word of words) {
        // Some characters are made of several. They stay in one piece.
        if (word.spring) continue;
        for (let i = 0; i < word.text.length && i < 31 && count > 0; i++) {
          const at = middle(word, i);
          if (Math.abs(at - x) > 16 || word.gone & (1 << i) || Math.random() > 0.55) continue;
          const letter = pull(word, i);
          count--;
          letter.vx = vx * (0.3 + Math.random() * 0.5) + (at - x) * 9 + (Math.random() - 0.5) * 90;
          letter.vy = -vy * (0.6 + Math.random() * 0.7);
          letter.spin = (Math.random() - 0.5) * 22;
          letter.away = 2.4 + Math.random() * 2;
          letter.blind = 0.3 + Math.random() * 0.5;
        }
      }
    },

    /** He went straight through here: a hole as wide as he is, and all that was in it rains down. */
    tear({ words }: Ledge, x: number, force: number) {
      if (!taken) return;
      for (const word of words) {
        const off = Math.max(0, word.x - x, x - word.x - word.width);
        if (word.spring || off > HOLE) continue;
        for (let i = 0; i < word.text.length && i < 31; i++) {
          const far = middle(word, i) - x;
          if (Math.abs(far) > HOLE * (0.8 + Math.random() * 0.4) || word.gone & (1 << i)) continue;
          const letter = pull(word, i);
          letter.vx = far * (3 + Math.random() * 5) + (Math.random() - 0.5) * 60;
          letter.vy = -40 - Math.random() * (110 + force * 14);
          letter.spin = (Math.random() - 0.5) * 26;
          letter.away = 4.5 + Math.random() * 2.5;
          letter.blind = 0.12 + Math.random() * 0.3;
        }
      }
    },

    step(hero: Hero, dt: number) {
      const under = hero.mode === 'ground' ? hero.ledge : undefined;
      if (under && taken) for (const word of under.words) if (share(word, hero.x) > 0.1) lift(word);
      for (let i = moving.length - 1; i >= 0; i--) {
        const word = moving[i];
        const weight = under?.words.includes(word) ? 2.4 * share(word, hero.x) : 0;
        word.speed += ((weight - word.dip) * STIFF - word.speed * DAMP) * dt;
        word.dip += word.speed * dt;
        if (weight || word.gone !== word.stops) continue;
        if (Math.abs(word.dip) > 0.06 || Math.abs(word.speed) > 2) continue;
        word.dip = word.speed = 0;
        word.shown = true;
        taken!.delete(word.range);
        moving[i] = moving.at(-1)!;
        moving.pop();
      }
      for (const letter of pool) if (letter.word) fall(letter, hero, level, dt);
    },

    draw(ctx: CanvasRenderingContext2D, top: number, bottom: number) {
      let font = '';
      ctx.textAlign = 'left';
      for (const word of moving) {
        if (word.y > bottom || word.y + word.height < top) continue;
        if (word.font !== font) ctx.font = font = word.font;
        ctx.fillStyle = word.color;
        const y = word.baseline + word.dip;
        if (!word.gone) ctx.fillText(word.text, word.x, y);
        else
          for (let i = 0; i < word.text.length; i++)
            if (i > 30 || !(word.gone & (1 << i)))
              ctx.fillText(word.text[i], word.x + word.at[i], y);
      }
      ctx.textAlign = 'center';
      for (const { word, index, x, y, turn } of pool) {
        if (!word || y > bottom + 20 || y < top) continue;
        if (word.font !== font) ctx.font = font = word.font;
        ctx.fillStyle = word.color;
        ctx.save();
        // It turns around its middle, not its baseline.
        ctx.translate(x, y - 4);
        ctx.rotate(turn);
        ctx.fillText(word.text[index], 0, 4);
        ctx.restore();
      }
      ctx.textAlign = 'left';
    },

    settle() {
      CSS.highlights?.delete(NAME);
    },
  };
}

function fall(letter: Loose, hero: Hero, level: Level, dt: number) {
  const word = letter.word!;
  letter.age += dt;
  if (letter.age > letter.away) {
    const t = Math.min(1, (letter.age - letter.away) / HOME);
    const eased = inOut(t);
    const { baseline, dip } = word;
    const homeX = middle(word, letter.index);
    letter.x = letter.fromX + (homeX - letter.fromX) * eased;
    letter.y = letter.fromY + (baseline + dip - letter.fromY) * eased - Math.sin(t * Math.PI) * 14;
    letter.turn = letter.fromTurn * (1 - eased);
    if (t < 1) return;
    word.gone &= ~(1 << letter.index);
    word.speed += 26;
    letter.word = undefined;
    return;
  }
  if (letter.rests) {
    const near = Math.abs(hero.x - letter.x) < 13 && Math.abs(hero.y - letter.y) < 14;
    if (near && Math.abs(hero.vx) > 90) {
      letter.rests = false;
      letter.vx = hero.vx * (0.9 + Math.random() * 0.6);
      letter.vy = -170 - Math.random() * 130;
      letter.spin = hero.vx * 0.08;
      letter.blind = 0.1;
      letter.age = Math.min(letter.age, letter.away - 0.9);
    }
  } else {
    const from = letter.y;
    letter.vy += 1250 * dt;
    letter.x += letter.vx * dt;
    letter.y += letter.vy * dt;
    letter.turn += letter.spin * dt;
    letter.blind -= dt;
    if (letter.vy > 0 && letter.blind < 0) {
      const floor = level.hills[Math.round(letter.x)] ?? Infinity;
      let y = letter.y >= floor ? floor : 0;
      for (const ledge of level.ledges) {
        if (ledge.y < from) continue;
        if (ledge.y > letter.y) break;
        if (letter.x < ledge.left || letter.x > ledge.right) continue;
        y = ledge.y;
        break;
      }
      if (y) {
        letter.y = y;
        if (letter.vy < 130) letter.rests = true;
        letter.vy *= -0.38;
        letter.vx *= 0.55;
        letter.spin *= 0.5;
      }
    }
  }
  letter.fromX = letter.x;
  letter.fromY = letter.y;
  letter.fromTurn = letter.turn % (Math.PI * 2);
}
