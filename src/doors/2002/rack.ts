/** The word up by the logo. Letters come out of the pile, find a tile, and line up before "me". */
import { tileAt, tileSize, type Logo, type Piece } from './page';
import type { Sheet, Sprite } from './sheet';
import type { Sound } from './sound';
import { arrange, find } from './spelling';
import { Mode, type World } from './world';

const STEP = 1 / 60;
const STIFF = 250;
const DAMP = 21;
/** The logo's own numbers: how big its letters are, and how far under the middle they stand. */
const LETTER = 38;
/** Whatever a letter was set in, on a tile it is as heavy as the ones the logo came with. */
const FACE = 'Verdana, Arial, sans-serif';
const BASELINE = 12;
const LAST = 11;

interface Slot {
  char: string;
  /** What moves into place. Zero for a space, or a gap held open for a letter in someone's hand. */
  tile: number;
  letter: number;
  age: number;
  x: number;
  y: number;
  landed: boolean;
  ghost?: boolean;
}

export type Rack = ReturnType<typeof createRack>;

export function createRack({
  world,
  pieces,
  sheet,
  sound,
  logo,
  calm,
  onFull,
}: {
  world: World;
  /** By box. Box 0 is the ground. */
  pieces: (Piece | undefined)[];
  sheet: Sheet;
  sound: Sound;
  logo: Logo;
  calm: boolean;
  /** The beginning of what they wrote had to go. */
  onFull(): void;
}) {
  const { x, y, vx, vy, angle, spin, scale, cos, sin, mode } = world;
  const slots: Slot[] = [];
  const most = pieces.length;
  /** In the word, or in someone's hand. */
  const taken = new Uint8Array(most);
  /** A letter stuck on a tile, both ways round. */
  const rider = new Uint16Array(most);
  const carrier = new Uint16Array(most);
  const large: (Sprite | undefined)[] = [];
  /** How much bigger the large picture of a letter is, its size on a tile, and where it stands. */
  const ratio = new Float32Array(most).fill(1);
  const snug = new Float32Array(most).fill(1);
  const stand = new Float32Array(most);
  /** What a letter on a tile passes for, how far it is turned to do so, and how far it has got. */
  const plays: string[] = [];
  const turns = new Float32Array(most);
  const lean = new Float32Array(most);
  /** How far the word has gone along with me. On the way back it lets everything through. */
  const by = { x: 0, y: 0, isGoingHome: false };
  const slotSprite = sheet.add(tileSize(logo) * 2, tileSize(logo) * 2, pen => {
    const line = 1.5 * Math.max(0.7, logo.k);
    const side = tileSize(logo) * 2 - line;
    pen.roundRect(line / 2, line / 2, side, side, 5 * logo.k);
    pen.fillStyle = '#0002';
    pen.fill();
    pen.lineWidth = line;
    pen.strokeStyle = '#222';
    pen.stroke();
  })!;

  const { k } = logo;
  const last = tileAt(logo, LAST, 0);
  const edge = tileSize(logo);
  /** Long words get smaller tiles, so there is room for all of them. */
  let zoom = 1;
  /** As a share of a whole tile. Under 17 pixels nobody could read them. */
  const LEAST = Math.min(1, Math.max(0.36, 17 / (edge * 2)));
  const pitch = (size: number) => 52 * k * size;
  const fits = (text: string, gap: boolean, size: number) => {
    const room = Math.floor((last.x + edge - 6) / pitch(size));
    const rows = Math.max(1, Math.min(5, Math.floor((last.y + edge - 3) / pitch(size))));
    const first = LAST - room + 1;
    const longest = Math.max(...text.split(' ').map(word => word.length));
    const used = arrange(text, { first, last: LAST, gap }, () => {});
    return used <= rows && (longest <= room - +gap || size <= LEAST) ? first : undefined;
  };

  const spoken = () => slots.map(slot => (slot.ghost ? '_' : slot.char)).join('');

  function lay() {
    const text = spoken();
    const gap = !text.trimEnd().endsWith('.');
    let first: number | undefined;
    for (zoom = 1; zoom >= LEAST; zoom -= 0.04)
      if ((first = fits(text, gap, zoom)) !== undefined) break;
    zoom = Math.max(LEAST, zoom);
    first ??= fits(text, gap, zoom);
    if (first !== undefined) {
      arrange(text, { first, last: LAST, gap }, (index, column, row) => {
        slots[index].x = last.x + edge * (1 - zoom) - (LAST - column) * pitch(zoom);
        slots[index].y = last.y + edge * (1 - zoom) - row * pitch(zoom);
      });
      return;
    }
    // Even then: the oldest word makes way.
    onFull();
    const space = slots.findIndex(slot => slot.char === ' ');
    for (const slot of slots.splice(0, space < 0 ? 1 : space + 1)) loosen(slot);
    lay();
  }

  const says = (i: number) => (rider[i] ? plays[rider[i]] : pieces[i]!.char);

  function pick(match: (char: string) => boolean) {
    let best = 0;
    let most = -Infinity;
    for (let i = 1; i < pieces.length; i++) {
      const piece = pieces[i];
      if (!piece?.char || taken[i] || taken[carrier[i]] || !match(piece.char)) continue;
      const worth =
        (piece.kind === 'tile' ? 900 : carrier[i] ? 800 : piece.font!.size * 10) -
        y[i] * 0.02 -
        (mode[i] === Mode.Away ? 400 : 0);
      if (worth > most) [best, most] = [i, worth];
    }
    return best;
  }

  function pickTile() {
    let best = 0;
    let most = -Infinity;
    for (let i = 1; i < pieces.length; i++) {
      if (!pieces[i]?.blank || taken[i]) continue;
      const worth = (rider[i] ? -2000 : 0) - y[i];
      if (worth > most) [best, most] = [i, worth];
    }
    if (best) unstick(best);
    return best;
  }

  function unstick(tile: number) {
    const letter = rider[tile];
    if (!letter) return;
    rider[tile] = carrier[letter] = 0;
    world.set(letter, Mode.Loose);
    vx[letter] = vx[tile];
    vy[letter] = vy[tile] - 60;
    spin[letter] = spin[tile];
  }

  /** The pile spits it out. */
  function call(i: number) {
    taken[i] = 1;
    if (mode[i] === Mode.Away) world.place(i, x[i], -30);
    else world.burst(x[i], y[i], 34, 260);
    world.set(i, Mode.Flying);
  }

  function dress(letter: number, turn: number) {
    const own = pieces[letter]!;
    const size = LETTER * k;
    // The logo is set in black, and orange on a tile is hard to read.
    const glyph = sheet.glyph(own.char, `700 ${size}px ${FACE}`, '#000');
    ratio[letter] = size / own.font!.size;
    const lying = Math.abs(Math.sin(turn)) > 0.9;
    const w = glyph?.inkW ?? own.w * 2 * ratio[letter];
    const h = glyph?.inkH ?? own.h * 2 * ratio[letter];
    const fit = Math.min(1, (42 * k) / (lying ? h : w), (40 * k) / (lying ? w : h));
    snug[letter] = ratio[letter] * fit;
    stand[letter] = BASELINE * k + fit * (turn || !glyph ? -(lying ? w : h) / 2 : glyph.inkY);
    if (glyph) large[letter] = glyph.sprite;
  }

  /** Puts a box in the word. False when there is no such letter left. */
  function add(char: string, at = slots.length) {
    if (char === ' ') {
      if (at && slots[at - 1].char !== ' ')
        slots.splice(at, 0, {
          char,
          tile: 0,
          letter: 0,
          age: 0,
          x: 0,
          y: 0,
          landed: true,
        });
      return { id: 0, turn: 0 };
    }
    const found = find(char, pick);
    if (found) insert(char, found.id, found.turn, at);
    return found;
  }

  function insert(char: string, id: number, turn: number, at: number) {
    const isTile = pieces[id]!.kind === 'tile';
    let tile = isTile ? id : carrier[id];
    const letter = isTile ? rider[id] : id;
    const already = !!tile;
    if (already) call(tile);
    else {
      tile = pickTile();
      if (tile) call(tile);
      call(id);
      lean[id] = turn;
    }
    if (letter) {
      taken[letter] = 1;
      plays[letter] = char;
      turns[letter] = turn;
      dress(letter, turn);
    }
    slots.splice(at, 0, {
      char,
      tile,
      letter: already ? 0 : letter,
      age: 0,
      x: 0,
      y: 0,
      landed: false,
    });
    lay();
    if (calm) for (let n = 0; n < 90; n++) step();
  }

  function loosen(slot: Slot) {
    const { tile, letter } = slot;
    for (const i of [tile, letter, rider[tile]]) if (i) taken[i] = 0;
    for (const i of [tile, letter]) {
      if (!i || (i === letter && carrier[letter])) continue;
      world.set(i, Mode.Loose);
      vx[i] = Math.random() * 120 - 60;
      vy[i] = -Math.random() * 140;
      spin[i] = Math.random() * 5 - 2.5;
    }
    world.wakeNear(slot.x, slot.y, tileSize(logo) * 2);
  }

  function spring(i: number, toX: number, toY: number, turn: number, size: number) {
    vx[i] += (STIFF * (toX - x[i]) - DAMP * vx[i]) * STEP;
    vy[i] += (STIFF * (toY - y[i]) - DAMP * vy[i]) * STEP;
    // The short way round.
    const off = angle[i] - turn;
    const left = off - 2 * Math.PI * Math.round(off / (2 * Math.PI));
    spin[i] += (-STIFF * left - DAMP * spin[i]) * STEP;
    x[i] += vx[i] * STEP;
    y[i] += vy[i] * STEP;
    angle[i] += spin[i] * STEP;
    cos[i] = Math.cos(angle[i]);
    sin[i] = Math.sin(angle[i]);
    world.size(i, scale[i] + (size - scale[i]) * 0.2);
  }
  const near = (i: number, toX: number, toY: number, far: number) =>
    Math.abs(x[i] - toX) < far && Math.abs(y[i] - toY) < far;

  function step() {
    for (let n = 0; n < slots.length; n++) {
      const slot = slots[n];
      const { tile, letter } = slot;
      const toX = slot.x + by.x;
      const toY = slot.y + by.y;
      slot.age++;
      if (tile) spring(tile, toX, toY, 0, zoom);
      if (letter && !carrier[letter] && slot.age > 4)
        spring(letter, toX, toY + stand[letter] * zoom, turns[letter], snug[letter] * zoom);
      const last = letter || tile;
      const holds = by.isGoingHome ? Mode.Flying : Mode.Fixed;
      if (slot.landed && last && mode[tile || letter] !== holds) world.set(tile || letter, holds);
      if (slot.landed || !last || slot.age < 5) continue;
      if (!near(last, toX, toY + (letter ? stand[letter] * zoom : 0), 5 * k + 1)) continue;
      slot.landed = true;
      world.set(tile || letter, Mode.Fixed);
      if (tile && letter) {
        rider[tile] = letter;
        carrier[letter] = tile;
        world.size(letter, snug[letter] * 1.25 * zoom);
      }
      world.size(tile || letter, scale[tile || letter] * 1.12);
      for (const [beside, way] of [
        [slots[n - 1], -1],
        [slots[n + 1], 1],
      ] as const)
        if (beside?.landed && beside.tile) vx[beside.tile] += way * 90 * k;
      sound.snap(slot.char);
    }
    for (let tile = 1; tile < pieces.length; tile++) {
      const letter = rider[tile];
      if (!letter) continue;
      const up = stand[letter] * scale[tile];
      x[letter] = x[tile] - sin[tile] * up;
      y[letter] = y[tile] + cos[tile] * up;
      const fit = snug[letter] * scale[tile];
      world.size(letter, scale[letter] + (fit - scale[letter]) * 0.25);
      lean[letter] += (turns[letter] - lean[letter]) * 0.2;
      angle[letter] = angle[tile] + lean[letter];
      cos[letter] = Math.cos(angle[letter]);
      sin[letter] = Math.sin(angle[letter]);
    }
  }

  const indexOf = (i: number) =>
    slots.findIndex(slot => i && (slot.tile === i || slot.letter === i));

  function unghost() {
    const at = slots.findIndex(slot => slot.ghost);
    if (at >= 0) slots.splice(at, 1);
    return at;
  }

  return {
    slots,
    taken,
    rider,
    carrier,
    says,
    step,
    slotSprite,
    by,
    get text() {
      return slots
        .map(slot => slot.char)
        .join('')
        .trim();
    },
    get busy() {
      return slots.some(
        ({ tile, letter, landed, ghost }) =>
          ghost || !landed || Math.abs(vx[tile || letter]) + Math.abs(vy[tile || letter]) > 2
      );
    },
    type(char: string) {
      const found = add(char);
      if (found) lay();
      return found;
    },
    rub() {
      while (slots.at(-1)?.char === ' ') slots.pop();
      const slot = slots.pop();
      if (slot) loosen(slot);
      lay();
    },
    drop() {
      slots.splice(0).forEach(loosen);
    },
    unstick,
    /** A sharper picture for a box that is about to be shown larger. */
    sharpen(i: number, times: number) {
      const { w, h, draw } = pieces[i]!;
      large[i] ??= sheet.add(w * 2 * times, h * 2 * times, pen => {
        pen.scale(times, times);
        draw!(pen);
      });
      ratio[i] = large[i] ? times : 1;
    },
    spring,
    /** Someone picks it up. Its place stays open for as long as they hover near. */
    lift(i: number) {
      const at = indexOf(i) < 0 ? indexOf(carrier[i]) : indexOf(i);
      if (at < 0) return;
      const [slot] = slots.splice(at, 1);
      loosen(slot);
      while (slots[0]?.char === ' ') slots.shift();
      lay();
    },
    /** The word did something, and jumps. */
    pop() {
      for (const { tile, letter } of slots)
        if (tile || letter) {
          world.size(tile || letter, scale[tile || letter] * 1.22);
          vy[tile || letter] -= 160 * k;
        }
    },
    get zoom() {
      return zoom;
    },
    /** Holds a gap open under a letter in the hand. */
    hover(px: number, py: number) {
      const near =
        py < logo.y + 200 * k && px < tileAt(logo, LAST, 0).x + 26 * k && py > logo.y - 20 * k;
      const ghost = slots.findIndex(slot => slot.ghost);
      if (!near) {
        if (unghost() >= 0) lay();
        return false;
      }
      let best = -1;
      let least = Infinity;
      slots.forEach((slot, n) => {
        const far = Math.hypot(slot.x - px, (slot.y - py) * 2);
        if (far < least) [best, least] = [n, far];
      });
      if (best >= 0 && best === ghost) return true;
      let at = best < 0 ? 0 : best + +(px > slots[best].x);
      if (ghost >= 0) {
        if (at > ghost) at--;
        if (at === ghost) return true;
        slots.splice(ghost, 1);
      }
      slots.splice(at, 0, {
        ...{ char: '_', tile: 0, letter: 0, age: 0, x: 0, y: 0 },
        ...{ landed: true, ghost: true },
      });
      lay();
      return true;
    },
    /** Lets go of a letter over the word. */
    settle(i: number) {
      const at = unghost();
      if (at < 0) return false;
      insert(says(i), i, rider[i] ? turns[rider[i]] : 0, at);
      return true;
    },
    picture(i: number) {
      return carrier[i] || scale[i] > 1.15 ? large[i] : undefined;
    },
    ratio,
  };
}
