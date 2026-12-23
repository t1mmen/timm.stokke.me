/**
 * What holds the pop-ups up, and what happens when it doesn't. While they are
 * stacked they bend together like one mast. Once loose, each is a card on its own:
 * it tumbles, bounces off the floor and slides whichever way is down on the screen.
 */
import type { Art } from './art';
import type { Part } from './site';

export interface Slab {
  art?: Art;
  /** Set on the boards the page itself is built from: where on its picture they are. */
  cell?: readonly [number, number, number, number];
  /**
   * `glass` is stuck to the inside of the visitor's screen, and lives in page coordinates.
   * From there it is `peeling`, held by one corner, and then `sliding` down it.
   */
  state: 'stacked' | 'pinned' | 'hanging' | 'loose' | 'glass' | 'peeling' | 'sliding' | 'gone';
  /** Where it belongs. `base` is how high the pile was when it landed. */
  px: number;
  py: number;
  base: number;
  turn: number;
  /** How it arrives, for how long, and since when. */
  entry: 'pop' | 'rise' | 'sink' | 'drop' | 'split';
  age: number;
  takes: number;
  landed: boolean;
  /** Where it set off from, when it came from somewhere. */
  fx: number;
  fy: number;
  fz: number;
  fqx: number;
  fqy: number;
  fqz: number;
  fqw: number;
  /** The top corner that still holds: -1 left, 1 right, 0 none yet. That corner is at `fx, fy`. */
  held: number;
  /** How far the rest has come away from what is behind it, 0 to 1. */
  lift: number;
  /** How far it can lean before it lets go. */
  grip: number;
  wait: number;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  hw: number;
  hh: number;
  ht: number;
  r: number;
  size: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
}

const THICK = 9;
const CELL = 24;
const PANE = 36;
const GRAVITY = 2300;
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const any = (spread: number) => (Math.random() - 0.5) * 2 * spread;

export function createPile(wide: number, tall: number, screen: number, most: number) {
  const slabs: Slab[] = [];
  const across = Math.ceil((wide + 800) / CELL);
  const down = Math.ceil((screen + 800) / CELL);
  const heights = new Float32Array(across * down);
  // Which parts of the glass can still be seen through. It starts above the top edge,
  // because what sticks there also slides.
  const panes = { across: Math.ceil(wide / PANE), down: Math.ceil(tall / PANE) + 2 };
  const seen = new Uint8Array(panes.across * panes.down);
  let stuck = 0;
  /** The gap somebody left in the tower, and how far what was above it has come down. */
  const hole = { base: Infinity, gap: 0, fallen: 0, speed: 0 };
  const blank = (): Slab => ({
    state: 'stacked',
    px: 0,
    py: 0,
    base: 0,
    turn: 0,
    entry: 'pop',
    age: 0,
    takes: 0.2,
    landed: false,
    fx: 0,
    fy: 0,
    fz: 0,
    fqx: 0,
    fqy: 0,
    fqz: 0,
    fqw: 1,
    held: 0,
    lift: 0,
    grip: 1,
    wait: 0,
    x: 0,
    y: 0,
    z: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    hw: 1,
    hh: 1,
    ht: THICK / 2,
    r: 0,
    size: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
  });

  const pile = {
    slabs,
    /** The tallest point. */
    height: 0,
    /** Whether the pile has any depth yet: 0 flat, 1 a tower. */
    rise: 0,
    leanX: 0,
    leanY: 0,
    leaning: { x: 0, y: 0 },
    toppling: false,
    fall: 0,
    fallSpeed: 0,
    /** How much of the glass is still clear, 1 to 0. */
    clear: 1,
    /** The one under the pointer. */
    over: undefined as Slab | undefined,
    onLand: (_: Slab) => {},
    onSlap: (_: Slab) => {},
    onPeel: (_: Slab) => {},
    onThud: (_: number) => {},

    reset() {
      slabs.length = stuck = 0;
      heights.fill(0);
      pile.height = pile.rise = pile.leanX = pile.leanY = pile.leaning.x = pile.leaning.y = 0;
      pile.fall = pile.fallSpeed = 0;
      pile.toppling = false;
      pile.over = undefined;
      pile.clear = 1;
      seen.fill(0);
      hole.base = Infinity;
    },

    /** Turn the finished page into the boards it is made of. */
    board(parts: Part[]) {
      for (const { x, y, w, h } of parts) {
        const slab = blank();
        slab.cell = [x / wide, y / tall, (x + w) / wide, (y + h) / tall];
        slab.state = 'pinned';
        slab.landed = true;
        slab.size = 1;
        slab.hw = w / 2;
        slab.hh = h / 2;
        slab.ht = 0.5;
        slab.x = slab.px = x + w / 2 - wide / 2;
        slab.y = slab.py = screen / 2 - y - h / 2;
        slab.z = -0.5;
        slabs.push(slab);
      }
    },

    /** Put one more on top, at page coordinates with the middle of the screen as zero. */
    add(art: Art, x: number, y: number, turn: number, entry: Slab['entry'], takes: number) {
      if (slabs.length >= most) return;
      const slab = blank();
      slab.art = art;
      slab.px = x;
      slab.py = y;
      slab.turn = turn;
      slab.entry = entry;
      slab.takes = takes;
      slab.grip = 0.42 + Math.random() * 0.5;
      slab.wait = Math.random() * 0.4;
      slab.hw = art.w / 2;
      slab.hh = art.h / 2;
      slab.r = art.r;
      const x0 = clamp(Math.floor((x - slab.hw + wide / 2 + 400) / CELL), 0, across - 1);
      const x1 = clamp(Math.floor((x + slab.hw + wide / 2 + 400) / CELL), 0, across - 1);
      const y0 = clamp(Math.floor((y - slab.hh + screen / 2 + 400) / CELL), 0, down - 1);
      const y1 = clamp(Math.floor((y + slab.hh + screen / 2 + 400) / CELL), 0, down - 1);
      let top = 0;
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) top = Math.max(top, heights[j * across + i]);
      slab.base = top;
      for (let j = y0; j <= y1; j++)
        heights.fill(top + THICK, j * across + x0, j * across + x1 + 1);
      pile.height = Math.max(pile.height, top + THICK);
      slabs.push(slab);
      return slab;
    },

    /** The topmost pop-up under a point on the flat page. */
    under(x: number, y: number) {
      for (let i = slabs.length - 1; i >= 0; i--) {
        const s = slabs[i];
        if (s.state !== 'stacked' || !s.art || s.size < 0.5) continue;
        if (pile.covers(s, x, y)) return s;
      }
    },
    covers: (s: Slab, x: number, y: number) => Math.abs(x - s.x) < s.hw && Math.abs(y - s.y) < s.hh,

    /** Pull one out. A few of its neighbours come along, and the rest drops into the hole. */
    yank(taken: Slab, x: number, y: number) {
      hole.base = taken.base;
      hole.gap = THICK * 13;
      hole.fallen = hole.speed = 0;
      for (const s of slabs) {
        if (s.state !== 'stacked' || s.base < hole.base || s.base > hole.base + hole.gap) continue;
        s.state = 'loose';
        const hard = 500 + Math.random() * 1300;
        s.vx = x * hard + any(900);
        s.vy = y * hard + any(900);
        s.vz = Math.random() * 500;
        s.wx = any(6);
        s.wy = any(6);
        s.wz = any(5);
      }
    },

    /** From where it is (its `f` values), onto the inside of the screen. */
    stick(s: Slab, takes: number, x?: number, y?: number) {
      s.state = 'glass';
      s.landed = false;
      s.held = s.lift = 0;
      s.age = 0;
      s.takes = takes;
      s.turn = any(0.1);
      s.ht = 0.3;
      if (x === undefined || y === undefined) {
        // Straight for the nearest bit of daylight.
        let i = Math.floor(Math.random() * seen.length);
        for (let n = 0; n < seen.length && seen[i]; n++) i = (i + 1) % seen.length;
        x = ((i % panes.across) + 0.5) * PANE - wide / 2 + any(s.hw * 0.5);
        y = screen / 2 - (Math.floor(i / panes.across) - 1.5) * PANE + any(s.hh * 0.4);
      }
      s.px = x;
      s.py = y;
      // The first to arrive is the closest to the glass, so nothing ever covers it.
      s.base = 150 - Math.min(stuck++, 180) * 0.8;
      s.wait = 6 + Math.random() * 22;
      hide(s);
    },
    /** The only one on the glass is about to be somewhere else on it. */
    shift(s: Slab, y: number) {
      s.py = y;
      seen.fill(0);
      hide(s);
    },
    /** Nobody can see out any more, so nothing else is there. */
    onlyGlass() {
      let n = 0;
      for (const s of slabs) if (s.cell || s.state === 'glass') slabs[n++] = s;
      slabs.length = n;
      pile.toppling = false;
      pile.rise = pile.leanX = pile.leanY = 0;
    },
    /** All but one let go, outwards from a point: the nearest one by one, the rest all at once. */
    letGo(x: number, y: number, last?: Slab) {
      // Those in front hide the others, so they go first or nobody sees who went.
      const order = (s: Slab) => Math.hypot(s.x - x, s.y - y) + (150 - s.base) * 10;
      const all = slabs.filter(s => s.state === 'glass' && s !== last);
      all.sort((a, b) => order(a) - order(b));
      let [at, gap] = [0, 0.46];
      all.forEach((s, i) => {
        const early = i < 6;
        pile.peel(s, at + (early ? 0 : Math.random() * 0.4), early ? 0.62 : 0.2 + any(0.12), x);
        at += gap;
        gap *= 0.74;
      });
    },
    /** One lets go, except for the top corner farthest from `x`. That one takes a little longer. */
    peel(s: Slab, wait: number, grip: number, x: number) {
      s.state = 'peeling';
      s.wait = wait;
      s.grip = grip;
      s.held = s.x > x ? 1 : -1;
    },
    /** How many are still between the visitor and the page. */
    left: () =>
      slabs.reduce((n, s) => n + (s.state === 'peeling' || s.state === 'sliding' ? 1 : 0), 0),
    /** What is left of it, lying at the bottom of the page. */
    heap(count: number) {
      let n = 0;
      for (const s of slabs) {
        if (s.cell || !s.art || s.art.w > 600 || s.art.w < 200 || n >= count) continue;
        pile.stick(s, 0, any(wide / 2), screen / 2 - tall + (n / count) ** 1.6 * tall * 0.5);
        s.turn = any(0.75);
        s.wait = 0;
        n++;
      }
      pile.onlyGlass();
    },

    topple(x: number, y: number) {
      const length = Math.hypot(x, y) || 1;
      pile.leaning.x = x / length;
      pile.leaning.y = y / length;
      pile.toppling = true;
      pile.fall = Math.hypot(pile.leanX, pile.leanY);
      pile.fallSpeed = 0.16;
    },

    /** `ux, uy, uz` is up on the screen. Loose things fall the other way. */
    step(dt: number, ux: number, uy: number, uz: number) {
      if (pile.toppling) {
        // A falling mast: slow for as long as you can bear it, then all at once.
        pile.fallSpeed += (Math.sin(Math.min(1.5, pile.fall)) * 2.9 + 0.012) * dt;
        pile.fall += pile.fallSpeed * dt;
      }
      if (hole.fallen < hole.gap && hole.base < Infinity) {
        hole.speed += GRAVITY * dt;
        hole.fallen = Math.min(hole.gap, hole.fallen + hole.speed * dt);
        if (hole.fallen === hole.gap) {
          pile.onThud(1);
          for (const s of slabs) {
            if (s.state !== 'stacked' || s.base < hole.base) continue;
            s.px += any(9);
            s.py += any(9);
            s.turn += any(0.07);
          }
        }
      }
      for (const s of slabs) {
        if (s.state === 'stacked') hold(s, dt);
        else if (s.state === 'glass') cling(s, dt);
        else if (s.state === 'peeling') letting(s, dt);
        else if (s.state === 'sliding') slip(s, dt);
        else if (s.state === 'hanging') hang(s, dt);
        else if (s.state === 'loose') fly(s, dt, ux, uy, uz);
      }
    },
  };

  /** Nobody can see through this one, wherever it is going. */
  function hide(s: Slab) {
    const [w, h] = [s.hw - 12 - s.hh * 0.1, s.hh - 14 - s.hw * 0.08];
    let left = 0;
    for (let i = 0; i < seen.length; i++) {
      const dx = ((i % panes.across) + 0.5) * PANE - wide / 2 - s.px;
      const dy = screen / 2 - (Math.floor(i / panes.across) - 1.5) * PANE - s.py;
      if (Math.abs(dx) < w && Math.abs(dy) < h) seen[i] = 1;
      left += 1 - seen[i];
    }
    pile.clear = left / seen.length;
  }

  function hold(s: Slab, dt: number) {
    s.age += dt;
    const t = clamp(s.age / s.takes);
    const flat = Math.max(0.004, pile.rise);
    s.ht = (THICK / 2) * flat;
    let high = (s.base - (s.base > hole.base ? hole.fallen : 0)) * flat;
    s.size = s === pile.over ? 1.03 : 1;
    let [x, y] = [s.px, s.py];
    if (t < 1) {
      if (s.entry === 'drop') high += (260 + 360 * pile.rise) * (1 - t * t);
      else if (s.entry === 'pop' || s.entry === 'split') {
        const out = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
        s.size = out;
        if (s.entry === 'split') {
          x = s.fx + (x - s.fx) * out;
          y = s.fy + (y - s.fy) * out;
        }
      } else y += (s.entry === 'rise' ? -1 : 1) * (s.hh * 2 + 40) * (1 - t) ** 3;
    } else if (!s.landed) {
      s.landed = true;
      pile.onLand(s);
    }
    const lean = pile.toppling ? pile.fall : Math.hypot(pile.leanX, pile.leanY);
    const dx = pile.toppling ? pile.leaning.x : lean ? pile.leanX / lean : 0;
    const dy = pile.toppling ? pile.leaning.y : lean ? pile.leanY / lean : 0;
    const share = 0.3 + 0.7 * clamp(high / Math.max(1, pile.height));
    const a = lean * share * clamp(pile.rise);
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    s.x = x + dx * high * sin;
    s.y = y + dy * high * sin;
    s.z = high * cos + s.ht;
    // First its own turn on the page, then the lean of the whole tower.
    const [sa, ca] = [Math.sin(a / 2), Math.cos(a / 2)];
    const [st, ct] = [Math.sin(s.turn / 2), Math.cos(s.turn / 2)];
    s.qx = sa * (-dy * ct + dx * st);
    s.qy = sa * (dx * ct + dy * st);
    s.qz = ca * st;
    s.qw = ca * ct;
    if (!pile.toppling) return;
    if (a < s.grip && pile.fall < 1.35 + s.wait) return;
    s.state = 'loose';
    const w = pile.fallSpeed * share;
    const chaos = 60 + w * 120;
    s.vx = dx * high * cos * w + (Math.random() - 0.5) * chaos;
    s.vy = dy * high * cos * w + (Math.random() - 0.5) * chaos;
    s.vz = -high * sin * w + Math.random() * chaos;
    s.wx = -dy * w + (Math.random() - 0.5) * 5 * w;
    s.wy = dx * w + (Math.random() - 0.5) * 5 * w;
    s.wz = (Math.random() - 0.5) * 4 * w;
  }

  /** In from far away, flat against the glass, and then slowly down it. */
  function cling(s: Slab, dt: number) {
    s.age += dt;
    const t = clamp(s.takes ? s.age / s.takes : 1);
    const near = t * t;
    const [sin, cos] = [Math.sin(s.turn / 2), Math.cos(s.turn / 2)];
    if (t < 1) {
      s.x = s.fx + (s.px - s.fx) * near;
      s.y = s.fy + (s.py - s.fy) * near;
      s.z = s.fz + (s.base - s.fz) * near;
      const way = s.fqz * sin + s.fqw * cos < 0 ? -1 : 1;
      const [ox, oy] = [s.fqx * (1 - near), s.fqy * (1 - near)];
      const oz = s.fqz * (1 - near) + way * sin * near;
      const ow = s.fqw * (1 - near) + way * cos * near;
      const l = 1 / Math.hypot(ox, oy, oz, ow);
      [s.qx, s.qy, s.qz, s.qw] = [ox * l, oy * l, oz * l, ow * l];
      return;
    }
    if (!s.landed) {
      s.landed = true;
      s.age = s.takes;
      [s.x, s.y, s.z] = [s.px, s.py, s.base];
      [s.qx, s.qy, s.qz, s.qw] = [0, 0, sin, cos];
      pile.onSlap(s);
    }
    s.size = 1 + 0.06 * Math.exp((s.takes - s.age) * 16);
    s.y -= s.wait * dt;
  }

  /** Which way the middle of a card is, seen from the corner that holds it. */
  const from = (s: Slab) => s.turn + Math.atan2(-s.hh, -s.held * s.hw);

  /** Swing from one corner. True once that lets go as well, with the speed it had. */
  function swing(s: Slab, dt: number, drag: number) {
    const reach = Math.hypot(s.hw, s.hh);
    s.wz -= ((GRAVITY * 1.4) / reach) * Math.cos(from(s)) * dt;
    s.wz *= 1 - drag * dt;
    s.turn += s.wz * dt;
    const angle = from(s);
    s.x = s.fx + Math.cos(angle) * reach;
    s.y = s.fy + Math.sin(angle) * reach;
    s.qx = s.qy = 0;
    s.qz = Math.sin(s.turn / 2);
    s.qw = Math.cos(s.turn / 2);
    if (s.wait > -s.grip) return false;
    s.vx = -Math.sin(angle) * reach * s.wz;
    s.vy = Math.cos(angle) * reach * s.wz;
    return true;
  }
  function nail(s: Slab) {
    const reach = Math.hypot(s.hw, s.hh);
    s.fx = s.x - Math.cos(from(s)) * reach;
    s.fy = s.y - Math.sin(from(s)) * reach;
    s.wz = 0;
    s.size = 1;
  }

  /** Held by one nail, in its top left corner, and only for so long. */
  function hang(s: Slab, dt: number) {
    if (!s.held) {
      s.held = -1;
      nail(s);
    }
    s.wait -= dt;
    if (!swing(s, dt, 0.8)) return;
    s.state = 'loose';
    pile.onThud(0.5);
  }

  /** Off the glass, corner by corner. It never turns away from it, so nothing cuts through anything. */
  function letting(s: Slab, dt: number) {
    const before = s.wait;
    if ((s.wait -= dt) > 0) return;
    if (before > 0 || !s.lift) {
      nail(s);
      pile.onPeel(s);
    }
    s.lift = Math.min(1, s.lift + dt * 5);
    if (!swing(s, dt, 2.4)) return;
    s.state = 'sliding';
    s.vx *= 0.35;
    s.vy *= 0.35;
    s.wz *= 0.4;
  }
  function slip(s: Slab, dt: number) {
    s.vy -= GRAVITY * 0.9 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.turn += s.wz * dt;
    s.qz = Math.sin(s.turn / 2);
    s.qw = Math.cos(s.turn / 2);
    if (s.y > -screen / 2 - Math.hypot(s.hw, s.hh)) return;
    s.state = 'gone';
    s.size = 0;
    s.z = -1000;
  }

  function fly(s: Slab, dt: number, ux: number, uy: number, uz: number) {
    const pull = GRAVITY * dt;
    s.vx -= ux * pull;
    s.vy -= uy * pull;
    // Even upright, the page is just sticky enough to keep them from drifting off it.
    s.vz -= Math.max(uz, 0.25) * pull;
    const { qx, qy, qz, qw } = s;
    const nx = 2 * (qx * qz + qw * qy);
    const ny = 2 * (qy * qz - qw * qx);
    const nz = 1 - 2 * (qx * qx + qy * qy);
    // Air: a card resists falling flat, and slips sideways instead.
    const through = (s.vx * nx + s.vy * ny + s.vz * nz) * Math.min(1, 0.9 * dt) * uz;
    s.vx -= nx * through;
    s.vy -= ny * through;
    s.vz -= nz * through;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    const h = dt / 2;
    s.qx += h * (s.wx * qw + s.wy * qz - s.wz * qy);
    s.qy += h * (s.wy * qw + s.wz * qx - s.wx * qz);
    s.qz += h * (s.wz * qw + s.wx * qy - s.wy * qx);
    s.qw += h * (-s.wx * qx - s.wy * qy - s.wz * qz);
    const l = 1 / Math.hypot(s.qx, s.qy, s.qz, s.qw);
    s.qx *= l;
    s.qy *= l;
    s.qz *= l;
    s.qw *= l;

    if (s.z < Math.hypot(s.hw, s.hh) + THICK) touch(s, uz);
    if (s.y < -screen / 2 - s.hw - s.hh - 200 && uz < 0.35) {
      s.state = 'gone';
      s.size = 0;
      s.z = -1000;
    }
  }

  function touch(s: Slab, uz: number) {
    const { qx, qy, qz, qw } = s;
    const [ax, ay, az] = [
      (1 - 2 * (qy * qy + qz * qz)) * s.hw,
      2 * (qx * qy + qw * qz) * s.hw,
      2 * (qx * qz - qw * qy) * s.hw,
    ];
    const [bx, by, bz] = [
      2 * (qx * qy - qw * qz) * s.hh,
      (1 - 2 * (qx * qx + qz * qz)) * s.hh,
      2 * (qy * qz + qw * qx) * s.hh,
    ];
    const inertia = 3 / (s.hw * s.hw + s.hh * s.hh);
    // Each comes to rest at its own height, so that no two share a plane.
    const floor = s.cell ? -1 : s.grip * 24;
    const grip = 0.5 * uz + 0.04;
    let deepest = 0;
    let hardest = 0;
    for (let i = 0; i < 4; i++) {
      const [i1, i2] = [i & 1 ? 1 : -1, i & 2 ? 1 : -1];
      const rx = ax * i1 + bx * i2;
      const ry = ay * i1 + by * i2;
      const rz = az * i1 + bz * i2 - s.ht;
      const under = floor - (s.z + rz);
      if (under <= 0) continue;
      deepest = Math.max(deepest, under);
      const vz = s.vz + s.wx * ry - s.wy * rx;
      if (vz >= 0) continue;
      hardest = Math.max(hardest, -vz);
      const push = (-vz * (vz < -160 ? 1.3 : 1)) / (1 + (rx * rx + ry * ry) * inertia);
      s.vz += push;
      s.wx += ry * push * inertia;
      s.wy -= rx * push * inertia;
      const vx = s.vx + s.wy * rz - s.wz * ry;
      const vy = s.vy + s.wz * rx - s.wx * rz;
      const slide = Math.hypot(vx, vy);
      if (slide < 1) continue;
      const drag = (Math.min(grip * push, slide * 0.3) / slide) * -1;
      s.vx += vx * drag;
      s.vy += vy * drag;
      s.wz += (rx * vy - ry * vx) * drag * inertia;
    }
    s.z += deepest * 0.7;
    if (deepest) {
      s.wx *= 0.985;
      s.wy *= 0.985;
      s.wz *= 0.985;
    }
    if (hardest > 300) pile.onThud(clamp(hardest / 2200));
  }

  return pile;
}
export type Pile = ReturnType<typeof createPile>;
