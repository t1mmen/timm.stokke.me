/** Everything you spell in here ends in "me", so some of it turns out to be an order. */
import type { Me } from './me';
import { tileSize, type Logo, type Piece } from './page';
import type { Rack } from './rack';
import type { Sound } from './sound';
import { AIR, FRICTION, Mode, type World } from './world';

/** Where the buttons are, and what they say. It grows with what there is to say. */
export interface Sign {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const STEP = 1 / 60;
/** How much larger the photo that rings gets. */
const CLOSE = 2.2;
/** Seconds for two turns. */
const SPIN = 8.4;
/** When everything has come in, when it squeezes, and when that's enough. */
const HUG = { full: 2.1, squeezes: [2.4, 3.3], over: 4.5 };

/** In the order they are given away, each with what else you might call it. */
const WORDS = {
  lift: 'float fly raise free',
  spin: 'wash tumble roll turn',
  call: 'ring phone dial',
  hug: 'hold love squeeze kiss miss',
  stack: 'build pile tower',
  tip: 'tilt pour lean rock',
  drop: 'land ground crash',
  flip: 'invert',
  shake: 'rattle jiggle quake',
  tidy: 'fix clean save help undo sort sorry',
} as const;
export type Order = keyof typeof WORDS;
export const orders = Object.keys(WORDS) as Order[];
const meanings = new Map<string, Order>(
  orders.flatMap(order => [order, ...WORDS[order].split(' ')].map(word => [word, order] as const))
);

/** Not orders, but it would be rude to say nothing. */
export const ANSWERS: Record<string, string> = {
  hello: "hi, i'm timm.",
  hi: 'hello.',
  timm: "that's me, yes.",
  t1mmen: "that's me too.",
  timely: "that's where i work. this doesn't count as work.",
};

/** What the last word asks for. */
export function understand(text: string): Order | 'nothing' | undefined {
  const words = text.replaceAll("'", '').split(' ');
  const order = meanings.get(words.at(-1)!);
  return order && /^(not|dont|never)$/.test(words.at(-2) ?? '') ? 'nothing' : order;
}

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Quick in, slower out. */
const beat = (t: number) =>
  t > 0 ? Math.min(1, t / 0.07) * Math.exp(-Math.max(0, t - 0.07) * 9) : 0;

/** Gathers speed, keeps it, and slows down again. */
const turned = (t: number) => {
  const u = Math.min(1, t);
  const ramp = 0.18;
  if (u < ramp) return u ** 2 / (2 * ramp * (1 - ramp));
  if (u > 1 - ramp) return 1 - (1 - u) ** 2 / (2 * ramp * (1 - ramp));
  return (u - ramp / 2) / (1 - ramp);
};

export function createOrders({
  world,
  pieces,
  rack,
  sound,
  logo,
  me,
  room,
  sign,
  say,
}: {
  world: World;
  pieces: (Piece | undefined)[];
  rack: Rack;
  sound: Sound;
  logo: Logo;
  me: Me;
  /** Of the window. */
  room: { width: number; height: number };
  sign: Sign;
  say(text: string): void;
}) {
  const { x, y, vx, vy, angle, spin, w, h, mode, state } = world;
  const most = pieces.length;
  /** How the whole page is turned while it is being turned, and how hard it is being hugged. */
  const view = { turn: 0, size: 1, squeeze: 1 };
  let doing: Order | undefined;
  let t = 0;
  /** Which way is down when nothing is going on. Zero is nowhere. */
  let down = 1;
  let rings = 0;

  const phone = pieces.findIndex(
    piece => piece?.from instanceof HTMLImageElement && /on-the-fruit/.test(piece.from.src)
  );

  const tower: number[] = [];
  const towerY: number[] = [];
  let towerX = 0;
  let placed = 0;
  let released = 0;
  /** When the spot was free, and building could begin. */
  let began = 0;
  /** Pushes everything off the spot, and keeps it off until the tower stands. */
  const shaft = world.add(1, 1, 0, 0);
  /** Around the word and around my face, so a crowd can't cover either. */
  const [aroundWord, aroundMe] = [world.add(1, 1, 0, 0), world.add(1, 1, 0, 0)];
  for (const i of [shaft, aroundWord, aroundMe]) world.set(i, Mode.Away);
  // My hat is round, and letters may come right up to it.
  world.coarse[aroundMe] = 1;

  function fence(i: number, left: number, top: number, right: number, bottom: number) {
    world.fullW[i] = Math.max(1, (right - left) / 2);
    world.fullH[i] = Math.max(1, (bottom - top) / 2);
    world.size(i, 1);
    world.place(i, (left + right) / 2, (top + bottom) / 2, 0);
    if (mode[i] !== Mode.Fixed) world.set(i, Mode.Fixed);
  }
  const startOfWord = () => {
    let left = me.x;
    for (const slot of rack.slots) left = Math.min(left, slot.x - tileSize(logo) * rack.zoom);
    return left;
  };

  /** From here on everything is in everything's way again. */
  function bump() {
    world.slips.fill(0);
    world.coarse.fill(0, 0, most);
  }
  function rest() {
    doing = undefined;
    state.gravityX = 0;
    state.gravityY = down;
    state.pull = 0;
    state.friction = FRICTION;
    state.air = down ? AIR : 0.972;
    state.restless = !down;
    state.ghostly = false;
    view.turn = 0;
    view.size = view.squeeze = 1;
    me.move(0, 0);
    world.set(aroundMe, Mode.Away);
    if (phone > 0 && !rack.taken[phone] && mode[phone] !== Mode.Home) world.set(phone, Mode.Loose);
    topple();
    // They were holding on tight. This gives them back their own weight.
    for (const i of arms.splice(0)) world.size(i, world.scale[i]);
    bump();
    world.wakeAll();
  }

  /** Everybody gets a place of their own in the air, near where they were from left to right. */
  const placeX = new Float32Array(most);
  const placeY = new Float32Array(most);
  function lift() {
    const up = Array.from({ length: most - 1 }, (_, n) => n + 1).filter(
      i => mode[i] === Mode.Loose
    );
    up.sort((a, b) => x[a] - x[b]);
    const isLarge = (i: number) => pieces[i]!.kind !== 'letter';
    const left = startOfWord();
    const [right, bottom] = me.edge;
    const { width, height } = room;
    /** Nobody floats behind the buttons, and nobody comes near what it says. */
    const isInTheWay = (atX: number, atY: number, far: number, clear: number) =>
      (atX > sign.left - far &&
        atX < sign.right + far &&
        atY > sign.top - far &&
        atY < sign.bottom + far) ||
      (atX > left - clear && atX < right + clear && atY < bottom + clear);

    // The large ones first, each where it is furthest from the walls and all the others.
    const large = up.filter(isLarge).sort((a, b) => world.reach[b] - world.reach[a]);
    large.forEach((i, n) => {
      const far = world.reach[i];
      let most = -Infinity;
      for (let gridY = 0; gridY < 24; gridY++)
        for (let gridX = 0; gridX < 24; gridX++) {
          const atX = width * ((gridX + 0.5) / 24);
          const atY = height * 0.88 * ((gridY + 0.5) / 24);
          if (isInTheWay(atX, atY, far + 28, far + tileSize(logo) * 2)) continue;
          const wall = Math.min(atX, width - atX, atY, height * 0.88 - atY) - far;
          let room = wall * 2;
          for (let m = 0; m < n; m++) {
            const j = large[m];
            const away = Math.hypot(atX - placeX[j], atY - placeY[j]);
            room = Math.min(room, away - far - world.reach[j]);
          }
          // Of two places as good, the nearer one.
          room -= Math.abs(atX - x[i]) * 0.04;
          if (room > most) [most, placeX[i], placeY[i]] = [room, atX, atY];
        }
      spin[i] = Math.random() * 0.9 - 0.45;
    });
    // The letters get what is left. Steps like these never line up, and never bunch up either.
    const isCovered = (atX: number, atY: number) =>
      large.some(i => Math.hypot(atX - placeX[i], atY - placeY[i]) < world.reach[i]);
    const small = up.filter(i => !isLarge(i));
    const spots: [number, number][] = [];
    for (let n = 1; spots.length < small.length && n < small.length * 9; n++) {
      const atX = width * (0.02 + 0.96 * ((n * 0.7548777) % 1));
      const atY = height * (0.03 + 0.86 * ((n * 0.5698403) % 1));
      if (!isInTheWay(atX, atY, 34, 34) && !isCovered(atX, atY)) spots.push([atX, atY]);
    }
    spots.sort(([a], [b]) => a - b);
    small.forEach((i, n) => {
      [placeX[i], placeY[i]] = spots[n] ?? [x[i], y[i]];
      spin[i] = Math.random() * 3 - 1.5;
    });
  }
  function drift() {
    // Only for as long as it takes to get out of each other's way.
    state.ghostly = t < 3;
    const firm = 3 * smooth(t / 1.2) + 0.15;
    for (let i = 1; i < most; i++) {
      if (mode[i] !== Mode.Loose) continue;
      world.slips[i] = +state.ghostly;
      const toX = placeX[i] + Math.sin(t * 0.31 + i) * 26;
      const toY = placeY[i] + Math.cos(t * 0.37 + i * 1.7) * 26;
      const pull = firm * STEP;
      vx[i] += Math.max(-420, Math.min(420, toX - x[i])) * pull;
      vy[i] += Math.max(-420, Math.min(420, toY - y[i])) * pull;
    }
  }

  /** All tiles in one column, on the flattest bit of ground that isn't under the word. */
  function plan() {
    const tile = 25 * logo.k;
    const free: number[] = [];
    for (let i = 1; i < most; i++)
      if (pieces[i]!.kind === 'tile' && Math.abs(pieces[i]!.w - tile) < 1 && !rack.taken[i])
        if (mode[i] === Mode.Loose) free.push(i);
    const { ground } = world;
    let least = Infinity;
    for (let at = room.width * 0.45; at < room.width * 0.9; at += 4) {
      let [low, high] = [-Infinity, Infinity];
      for (let n = Math.floor(at - tile); n < at + tile; n++) {
        low = Math.max(low, ground[n]);
        high = Math.min(high, ground[n]);
      }
      const rough = low - high + Math.abs(at / room.width - 0.72) * 4;
      if (rough < least) [least, towerX, towerY[0]] = [rough, at, high - tile];
    }
    const under = logo.y + 190 * logo.k;
    const fits = Math.floor((towerY[0] - under) / (tile * 2 + 0.4));
    free.sort((a, b) => Math.abs(x[a] - towerX) - Math.abs(x[b] - towerX));
    tower.push(...free.slice(0, Math.min(18, fits)));
    for (let n = 1; n < tower.length; n++) towerY[n] = towerY[n - 1] - tile * 2 - 0.4;
    placed = released = began = 0;
    fence(shaft, towerX - tile * 1.4, under, towerX + tile * 1.4, room.height);
    world.wakeAll();
  }
  /** Half of how wide it is, the way it lies. */
  const span = (i: number) => Math.abs(world.cos[i] * w[i]) + Math.abs(world.sin[i] * h[i]);
  const isBeside = (i: number, by: number) => Math.abs(x[i] - towerX) - span(i) < by;
  /** Nobody builds through a photo. Whatever lies on the spot slides out from under the rest. */
  function makeWay() {
    let isFree = true;
    const half = 25 * logo.k;
    for (let i = 1; i < most; i++) {
      if (pieces[i]!.kind === 'letter' || mode[i] !== Mode.Loose || tower.includes(i)) continue;
      // On a phone the letters alone would hold it there.
      world.slips[i] = world.coarse[i] = +isBeside(i, half * 1.1);
      if (!world.slips[i]) continue;
      isFree = false;
      const far = 2 * span(i) + half * 1.4;
      let way = x[i] < towerX ? -1 : 1;
      if (towerX + way * far < 0 || towerX + way * far > room.width) way = -way;
      world.wake(i);
      vx[i] = way * 420;
      vy[i] = Math.min(vy[i], -60);
    }
    return isFree;
  }
  function build() {
    if (!began) {
      if ((!makeWay() && t < 2.5) || t < 0.4) return;
      bump();
      began = t;
    }
    if (placed < tower.length && t > began + placed * 0.12) {
      const i = tower[placed++];
      if (rack.taken[i]) return;
      world.burst(x[i], y[i], 34, 260);
      world.set(i, Mode.Flying);
    }
    let landed = 0;
    for (let n = 0; n < placed; n++) {
      const i = tower[n];
      if (mode[i] === Mode.Fixed) landed++;
      if (mode[i] !== Mode.Flying || rack.taken[i]) continue;
      // Nobody stacks things perfectly straight.
      const toX = towerX + Math.sin(n * 2.4) * 2.2 * logo.k;
      rack.spring(i, toX, towerY[n], 0, 1);
      if (Math.abs(x[i] - toX) + Math.abs(y[i] - towerY[n]) + Math.abs(vy[i]) * 0.05 > 2) continue;
      world.place(i, toX, towerY[n], 0);
      vx[i] = vy[i] = spin[i] = 0;
      world.set(i, Mode.Fixed);
      sound.note(n);
    }
    if (landed < tower.length && t < began + 5) return;
    if (!released) released = t + 0.5;
    if (t < released) return;
    // It holds its breath from here on, however the pile leans on it.
    doing = undefined;
    world.set(shaft, Mode.Away);
    world.wakeAll();
    say('do not shake.');
  }
  /** Taking a tile out of it is enough, and so is throwing something at it. */
  function guard() {
    for (const i of tower) if (mode[i] !== Mode.Fixed || rack.taken[i]) return topple();
    // What was held back by the shaft is allowed to lean on it first.
    if (t < released + 1.5) return;
    const top = towerY[tower.length - 1] - 25 * logo.k;
    for (let i = 1; i < most; i++) {
      if (mode[i] !== Mode.Loose || pieces[i]!.kind === 'letter') continue;
      if (Math.hypot(vx[i], vy[i]) < 220 || y[i] + world.reach[i] < top) continue;
      if (isBeside(i, 29 * logo.k)) return topple();
    }
  }
  function topple() {
    if (!tower.length) return;
    if (doing === 'stack') doing = undefined;
    world.set(shaft, Mode.Away);
    // Thrown straight up it could land on its feet again, so it always gets a lean.
    const lean = Math.random() < 0.5 ? 0.6 : -0.6;
    for (const i of tower) {
      if (rack.taken[i] || mode[i] === Mode.Home) continue;
      world.set(i, Mode.Loose);
      vx[i] = lean * (towerY[0] - y[i]);
      spin[i] = lean;
    }
    tower.length = 0;
    world.wakeAll();
  }

  /** I come down to the middle of the window, word and all, and everybody comes over. */
  const hugAt = { x: 0, y: 0 };
  function meetHalfway() {
    const left = startOfWord();
    const [right, bottom] = me.edge;
    hugAt.x = room.width / 2;
    hugAt.y = room.height * 0.47;
    me.move(hugAt.x - (left + right) / 2, hugAt.y - (logo.y + bottom) / 2);
    if (me.straighten()) say('that helped.');
    // The photos are the arms. From left to right they reach around both sides, and the rest fills up.
    arms.length = 0;
    for (let i = 1; i < most; i++)
      if (pieces[i]!.kind === 'photo' && mode[i] === Mode.Loose) arms.push(i);
    arms.sort((a, b) => x[a] - x[b]);
    const half = Math.max(0, ...arms.map(i => w[i]));
    const wide = Math.min(Math.max(252, (right - left) / 2 + half + 8), room.width / 2 - half - 2);
    arms.forEach((i, n) => {
      const turn = -Math.PI / 2 - ((n + 0.5) / arms.length) * 2 * Math.PI;
      placeX[i] = hugAt.x + Math.cos(turn) * wide;
      placeY[i] = hugAt.y + Math.sin(turn) * 195;
      tilt[i] = Math.sin(turn * 2) * 0.22;
    });
  }
  const arms: number[] = [];
  const tilt = new Float32Array(most);
  function reachAround() {
    const much = smooth((t - 0.25) / 0.6);
    // Wide open first.
    const open = 1.22 - 0.22 * smooth((t - 1.3) / 0.8) - (1 - view.squeeze);
    for (const i of arms) {
      if (mode[i] !== Mode.Loose || rack.taken[i]) continue;
      const toX = hugAt.x + (placeX[i] - hugAt.x) * open - x[i];
      const toY = hugAt.y + (placeY[i] - hugAt.y) * open - y[i];
      const far = Math.hypot(toX, toY);
      const speed = (Math.min(1500, far * 7) / (far + 1)) * much;
      vx[i] += (toX * speed - vx[i]) * 0.3 * much;
      vy[i] += (toY * speed - vy[i]) * 0.3 * much;
      const off = angle[i] - tilt[i];
      const left = off - 2 * Math.PI * Math.round(off / (2 * Math.PI));
      spin[i] += (-left * 6 - spin[i]) * 0.3 * much;
      world.slips[i] = +(t < 1.7);
      world.lightness[i] = 0.004;
      world.turnability[i] = 0.000002;
    }
  }
  /**
   * Nothing large fits between the word and me, or gets in front of either. In
   * a hug the letters keep off the word too, and the photos off my face.
   */
  function keepClear() {
    const isHug = doing === 'hug';
    const { x: byX, y: byY } = me.by;
    const spare = isHug ? 8 * logo.k : 0;
    const [right, bottom] = me.edge;
    const left = me.x + byX;
    const isHere = me.state === 'stuck' && !me.isGoingHome;
    // On a phone a tile doesn't quite fit beside me, and would end up in front of the e.
    const isTight = room.width - right < tileSize(logo) * 2;
    if (isHere && (isHug || isTight))
      fence(
        aroundMe,
        left - spare,
        me.top - spare + byY,
        isHug ? right + spare + byX : room.width,
        bottom + spare + byY
      );
    else if (mode[aroundMe]) world.set(aroundMe, Mode.Away);
    let top = bottom;
    let isOpen = !rack.slots.length || !isHere;
    for (const slot of rack.slots) {
      top = Math.min(top, slot.y - tileSize(logo) * rack.zoom);
      // Someone is about to put a letter in.
      if (slot.ghost) isOpen = true;
    }
    if (isOpen) return void (mode[aroundWord] && world.set(aroundWord, Mode.Away));
    world.coarse[aroundWord] = +!isHug;
    fence(aroundWord, startOfWord() - spare + byX, top - spare + byY, left, bottom + spare + byY);
  }
  function hug() {
    state.pullX = hugAt.x;
    state.pullY = hugAt.y;
    state.pull = 1.5 * smooth((t - 0.3) / 0.7);
    state.gravityY = 1 - smooth((t - 0.3) / 0.4);
    state.air = 0.982;
    state.restless = true;
    // Slippery things end up round.
    state.friction = 0.15;
    reachAround();
    view.squeeze = 1;
    for (const at of HUG.squeezes) {
      const since = t - at;
      if (since >= 0 && since < STEP) sound.beat();
      view.squeeze -= 0.055 * beat(since) + 0.035 * beat(since - 0.19);
    }
    if (t < HUG.over) return;
    rest();
    say("ok. that's enough.");
  }

  /** The big one with the vegetable. It rings, and that is what the caption says. */
  function call() {
    if (t < 3.2) {
      const isRinging = t > 0.7 && (t - 0.7) % 1.2 < 0.75;
      const shiver = isRinging ? Math.sin(t * 95) : 0;
      const { w: halfW, h: halfH } = pieces[phone]!;
      const size = Math.min(CLOSE, (room.width * 0.42) / halfW, (room.height * 0.22) / halfH);
      rack.spring(phone, room.width / 2, room.height * 0.5, shiver * 0.07, size);
      x[phone] += shiver * 1.6;
      if (isRinging && rings < Math.floor((t - 0.7) / 1.2) + 1) {
        rings++;
        sound.ring(0.75);
        if (rings === 1) say('my line is wide open.');
      }
      return;
    }
    vy[phone] = 200;
    spin[phone] = 1.4;
    rest();
  }

  return {
    view,
    get doing() {
      return doing;
    },
    /** Held up in front of everything else. */
    get front() {
      return doing === 'call' ? phone : 0;
    },
    /** Nothing is falling: it is all in the air, or on the ceiling. */
    get isUp() {
      return down !== 1;
    },
    rest,
    topple,
    /** The moment to take the picture, for whoever would rather not see it move. */
    get isPosed() {
      if (doing === 'stack') return released > 0;
      const at = { lift: 5, hug: HUG.full + 0.2, call: 1.4, spin: 4.6, tip: 2 };
      return !!doing && t >= at[doing as keyof typeof at];
    },
    begin(order: Order) {
      if (order === 'drop') down = 1;
      else if (order === 'lift') down = 0;
      else if (order === 'flip') down = down === -1 ? 1 : -1;
      else if (order !== 'shake') down = 1;
      if (order === 'shake') return;
      rest();
      t = 0;
      rings = 0;
      state.roof = true;
      if (order === 'lift') lift();
      if (order === 'hug') meetHalfway();
      if (order === 'stack') plan();
      if (order === 'call') {
        if (phone < 1) return;
        world.burst(x[phone], y[phone], 90, 600);
        world.set(phone, Mode.Flying);
        rack.sharpen(phone, CLOSE);
      }
      if (order !== 'drop' && order !== 'flip' && order !== 'tidy') doing = order;
    },
    step() {
      t += STEP;
      keepClear();
      if (tower.length && !doing) guard();
      if (doing === 'lift') drift();
      else if (doing === 'stack') build();
      else if (doing === 'call') call();
      else if (doing === 'hug') hug();
      else if (doing === 'spin') {
        // The page is the drum. Down stays down.
        const fit =
          (Math.min(room.width, room.height) / Math.hypot(room.width, room.height)) * 0.97;
        view.turn = 4 * Math.PI * turned(t / SPIN);
        view.size = 1 - (1 - fit) * smooth(Math.sin(Math.min(1, t / SPIN) * Math.PI) * 2.6);
        state.restless = true;
        // Seen from further away everything would seem to fall slowly.
        point(view.turn, 1.5 / view.size);
        if (t > SPIN) rest();
      } else if (doing === 'tip') {
        const way = smooth(t / 0.8) - 2 * smooth((t - 2.1) / 1.1) + smooth((t - 4.7) / 0.8);
        view.turn = way * 0.12;
        view.size = 1 - Math.abs(way) * 0.05;
        point(way * 1.15);
        if (t > 5.5) rest();
      }
    },
    /** With nothing holding them down, letters move out of the way of a hand. */
    stir(atX: number, atY: number, byX: number, byY: number) {
      if (doing !== 'lift') return;
      const far = 90;
      for (let i = 1; i < most; i++) {
        const dx = x[i] - atX;
        const dy = y[i] - atY;
        const away = dx * dx + dy * dy;
        if (mode[i] !== Mode.Loose || away > far * far) continue;
        const much = (1 - away / (far * far)) * 7 * Math.min(1, 14 / (w[i] + 6));
        vx[i] += Math.max(-60, Math.min(60, byX)) * much;
        vy[i] += Math.max(-60, Math.min(60, byY)) * much;
        spin[i] += (dx * byY - dy * byX) * 0.0006 * much;
      }
    },
  };

  function point(turn: number, much = 1) {
    state.gravityX = Math.sin(turn) * much;
    state.gravityY = Math.cos(turn) * much;
  }
}
export type Orders = ReturnType<typeof createOrders>;
