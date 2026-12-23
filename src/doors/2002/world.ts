/**
 * A few thousand boxes under gravity. Every letter, tile and photo is a box that
 * can turn, so they stack and lean instead of rolling like marbles.
 *
 * Everything lives in flat arrays and nothing is allocated while it runs. Boxes
 * that have come to rest sleep: they cost nothing until something touches them.
 */

/** What moves a box. Only `Loose` ones are pushed around here. */
export const Mode = {
  /** Not in the room yet. */
  Away: 0,
  /** Where the page had it. */
  Home: 1,
  Loose: 2,
  /** Moved by hand-written motion. It is in nobody's way. */
  Flying: 3,
  /** Holds still and holds others up. */
  Fixed: 4,
} as const;
export type Mode = (typeof Mode)[keyof typeof Mode];

const STEP = 1 / 60;
const GRAVITY = 2300;
export const FRICTION = 0.45;
export const BOUNCE = 0.28;
export const AIR = 0.9985;
const TOP_SPEED = 2600;
/** Boxes this close count as touching, which keeps a resting pile from flickering. */
const MARGIN = 0.8;
/** Asking whether something still holds a sleeper up is more forgiving than that. */
const LOOSE_MARGIN = 2;
/** Each sleeper is asked this often, in steps. */
const ROUND = 24;
const SLOP = 0.25;
const MOST_CONTACTS = 26000;
const TABLE = 1 << 16;

export type World = ReturnType<typeof createWorld>;

export function createWorld(most: number) {
  const floats = () => new Float32Array(most);
  const x = floats();
  const y = floats();
  const angle = floats();
  const vx = floats();
  const vy = floats();
  const spin = floats();
  /** Where it was one step ago, for drawing between steps. */
  const wasX = floats();
  const wasY = floats();
  const wasAngle = floats();
  /** Half sizes: as built, and at the scale it is now. */
  const fullW = floats();
  const fullH = floats();
  const w = floats();
  const h = floats();
  const scale = floats();
  /** The scale it settles at while it lies around. */
  const goal = floats().fill(1);
  const cos = floats();
  const sin = floats();
  const reach = floats();
  const lightness = floats();
  const turnability = floats();
  const movedX = floats();
  const movedY = floats();
  /** The same two, or nothing for whatever can't be moved right now. */
  const im = floats();
  const ii = floats();
  const rest = new Uint8Array(most);
  const asleep = new Uint8Array(most);
  const mode = new Uint8Array(most);
  const isBig = new Uint8Array(most);
  /** These only push letters around, and slip past everything larger. */
  const slips = new Uint8Array(most);
  /** These only stop large things. Letters go where they like. */
  const coarse = new Uint8Array(most);
  const bigs = new Uint16Array(most);
  let bigCount = 0;
  // Box 0 is the ground and the walls.
  let count = 1;
  mode[0] = Mode.Away;

  const ca = new Uint16Array(MOST_CONTACTS);
  const cb = new Uint16Array(MOST_CONTACTS);
  const key = new Int32Array(MOST_CONTACTS);
  const contact = () => new Float32Array(MOST_CONTACTS);
  const nx = contact();
  const ny = contact();
  const ax = contact();
  const ay = contact();
  const bx = contact();
  const by = contact();
  const gap = contact();
  const massN = contact();
  const massT = contact();
  const aim = contact();
  const pushN = contact();
  const pushT = contact();
  let contacts = 0;
  let gx = 0;
  let gy = 0;
  let margin = MARGIN;
  /** Looking for what holds something up. Nobody wakes up from that. */
  let asking = false;
  let asked = 0;
  const askedX = floats();
  const askedY = floats();
  const doubt = new Uint8Array(most);
  /** An outline nothing loose may be inside of, as x, y, x, y. */
  let solid = new Float32Array(0);
  let solidOn = false;

  // Last step's pushes, looked up by pair, so a pile starts from what already held it up.
  const tableKey = new Int32Array(TABLE);
  const tableN = new Float32Array(TABLE);
  const tableT = new Float32Array(TABLE);

  let width = 1;
  let floor = 1;
  let ground = new Float32Array(1);
  let slope = new Float32Array(1);
  /** The highest ground nearby, so no sharp hill pokes through a photo between two samples. */
  let crest = new Float32Array(1);
  let cell = 20;
  let columns = 1;
  let rows = 1;
  let sky = 0;
  let cellStart = new Int32Array(2);
  const cellOf = new Int32Array(most);
  const members = new Uint16Array(most);

  const state = {
    gravityX: 0,
    gravityY: 1,
    /** Shuts the top of the window, so nothing thrown up there is gone. */
    roof: false,
    /** How much of their speed boxes keep when they hit something. */
    bounce: BOUNCE,
    friction: FRICTION,
    /** What is left of a speed after one step in the air. */
    air: AIR,
    /** Pulls towards a point, in gravities. */
    pull: 0,
    pullX: 0,
    pullY: 0,
    /** How far the outline has moved from where it was drawn. */
    solidX: 0,
    solidY: 0,
    /** Letters pass through everything, so a pile can come apart. */
    ghostly: false,
    /** Nothing comes to rest while this is on. */
    restless: false,
    /** How hard things hit in the last step, by size: letters, tiles, photos. */
    hits: new Float32Array(3),
    hitCount: 0,
    awake: 0,
    /** Grows while nobody touches anything, so every pile ends up at rest. */
    patience: 0,
    iterations: 8,
  };

  function size(i: number, s: number) {
    scale[i] = s;
    w[i] = fullW[i] * s;
    h[i] = fullH[i] * s;
    reach[i] = Math.hypot(w[i], h[i]);
    // True weights would let photos crush letters, so weight grows with length, not area.
    const mass = Math.sqrt(w[i] * h[i]) + 1;
    lightness[i] = 1 / mass;
    turnability[i] = 2.4 / (mass * (w[i] * w[i] + h[i] * h[i] + 2));
  }

  function add(halfW: number, halfH: number, atX: number, atY: number, turn = 0) {
    const i = count++;
    fullW[i] = Math.max(1, halfW);
    fullH[i] = Math.max(1, halfH);
    size(i, 1);
    place(i, atX, atY, turn);
    return i;
  }

  function place(i: number, atX: number, atY: number, turn = angle[i]) {
    x[i] = wasX[i] = atX;
    y[i] = wasY[i] = atY;
    angle[i] = wasAngle[i] = turn;
    cos[i] = Math.cos(turn);
    sin[i] = Math.sin(turn);
  }

  function set(i: number, next: Mode) {
    mode[i] = next;
    asleep[i] = 0;
    rest[i] = 0;
    if (next === Mode.Loose) state.awake++;
  }

  /** `line` is the height of the ground at every whole x. */
  function shape(wide: number, line: Float32Array<ArrayBuffer>) {
    width = wide;
    ground = line;
    slope = new Float32Array(line.length);
    floor = 0;
    for (let i = 0; i < line.length; i++) {
      const before = line[Math.max(0, i - 3)];
      const after = line[Math.min(line.length - 1, i + 3)];
      slope[i] = (after - before) / 6;
      floor = Math.max(floor, line[i]);
    }
    crest = new Float32Array(line.length);
    for (let i = 0; i < line.length; i++) {
      crest[i] = Infinity;
      for (let j = Math.max(0, i - 9); j < Math.min(line.length, i + 10); j++)
        crest[i] = Math.min(crest[i], line[j]);
    }
    sky = -floor * 0.7;
    regrid();
  }

  /** Cells fit all but the largest letters. What doesn't fit is checked by hand. */
  function regrid() {
    const sizes: number[] = [];
    for (let i = 1; i < count; i++) if (mode[i] !== Mode.Fixed) sizes.push(reach[i]);
    sizes.sort((a, b) => a - b);
    cell = Math.max(12, 2 * (sizes[Math.floor(sizes.length * 0.94)] ?? 10) + MARGIN);
    columns = Math.ceil(width / cell) + 1;
    rows = Math.ceil((floor - sky) / cell) + 1;
    cellStart = new Int32Array(columns * rows + 1);
  }

  const column = (at: number) => Math.min(columns - 1, Math.max(0, (at / cell) | 0));
  const row = (at: number) => Math.min(rows - 1, Math.max(0, ((at - sky) / cell) | 0));
  const groundAt = (at: number) => (at < 0 ? 0 : at >= ground.length ? ground.length - 1 : at | 0);

  function sort() {
    const cells = columns * rows;
    cellStart.fill(0);
    bigCount = 0;
    for (let i = 1; i < count; i++) {
      cellOf[i] = -1;
      if (mode[i] !== Mode.Loose && mode[i] !== Mode.Fixed) continue;
      isBig[i] = +(reach[i] * 2 + MARGIN > cell || mode[i] === Mode.Fixed);
      if (isBig[i]) bigs[bigCount++] = i;
      else cellStart[(cellOf[i] = row(y[i]) * columns + column(x[i]))]++;
    }
    for (let c = 1; c < cells; c++) cellStart[c] += cellStart[c - 1];
    cellStart[cells] = cellStart[cells - 1];
    for (let i = count - 1; i > 0; i--) if (cellOf[i] >= 0) members[--cellStart[cellOf[i]]] = i;
  }

  function touch(
    a: number,
    b: number,
    slot: number,
    normalX: number,
    normalY: number,
    atX: number,
    atY: number,
    distance: number
  ) {
    if (contacts >= MOST_CONTACTS) return;
    const c = contacts++;
    ca[c] = a;
    cb[c] = b;
    key[c] = ((a << 12) | b) * 16 + slot + 1;
    nx[c] = normalX;
    ny[c] = normalY;
    ax[c] = atX - x[a];
    ay[c] = atY - y[a];
    bx[c] = atX - x[b];
    by[c] = atY - y[b];
    gap[c] = distance;
  }

  function meet(a: number, b: number) {
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const far = reach[a] + reach[b] + margin;
    if (dx * dx + dy * dy > far * far) return;
    const cA = cos[a];
    const sA = sin[a];
    const cB = cos[b];
    const sB = sin[b];
    const c = Math.abs(cA * cB + sA * sB);
    const s = Math.abs(cA * sB - sA * cB);
    const aX = dx * cA + dy * sA;
    const gapAX = Math.abs(aX) - w[a] - c * w[b] - s * h[b];
    if (gapAX > margin) return;
    const aY = dy * cA - dx * sA;
    const gapAY = Math.abs(aY) - h[a] - s * w[b] - c * h[b];
    if (gapAY > margin) return;
    const bX = dx * cB + dy * sB;
    const gapBX = Math.abs(bX) - w[b] - c * w[a] - s * h[a];
    if (gapBX > margin) return;
    const bY = dy * cB - dx * sB;
    const gapBY = Math.abs(bY) - h[b] - s * w[a] - c * h[a];
    if (gapBY > margin) return;

    if (!asking && (asleep[a] || asleep[b])) {
      const mover = asleep[a] ? b : a;
      const sleeper = asleep[a] ? a : b;
      // Even a resting box has just been given one step of falling. That doesn't count.
      const fall = mode[mover] === Mode.Loose ? 1 : 0;
      const moveX = vx[mover] - fall * gx;
      const moveY = vy[mover] - fall * gy;
      if (moveX * moveX + moveY * moveY > 1600) wake(sleeper);
    }

    // The face with the least overlap. A slight preference stops it flipping between two.
    let best = gapAX;
    let face = 0;
    if (gapAY > best * 0.95 + 0.02 * h[a]) {
      best = gapAY;
      face = 1;
    }
    if (gapBX > best * 0.95 + 0.02 * w[b]) {
      best = gapBX;
      face = 2;
    }
    if (gapBY > best * 0.95 + 0.02 * h[b]) face = 3;

    const onA = face < 2;
    const r = onA ? a : b;
    const o = onA ? b : a;
    const cR = onA ? cA : cB;
    const sR = onA ? sA : sB;
    const cO = onA ? cB : cA;
    const sO = onA ? sB : sA;
    const towardX = onA ? dx : -dx;
    const towardY = onA ? dy : -dy;
    const sideways = face === 1 || face === 3;
    let fx = sideways ? -sR : cR;
    let fy = sideways ? cR : sR;
    if (fx * towardX + fy * towardY < 0) {
      fx = -fx;
      fy = -fy;
    }
    const depth = sideways ? h[r] : w[r];
    const side = sideways ? w[r] : h[r];
    const tx = -fy;
    const ty = fx;

    // The edge of the other box that faces this one.
    const alongX = fx * cO + fy * sO;
    const alongY = fy * cO - fx * sO;
    let px: number, py: number, ex: number, ey: number;
    if (Math.abs(alongX) > Math.abs(alongY)) {
      const sign = alongX > 0 ? -1 : 1;
      px = x[o] + sign * w[o] * cO;
      py = y[o] + sign * w[o] * sO;
      ex = -sO * h[o];
      ey = cO * h[o];
    } else {
      const sign = alongY > 0 ? -1 : 1;
      px = x[o] - sign * h[o] * sO;
      py = y[o] + sign * h[o] * cO;
      ex = cO * w[o];
      ey = sO * w[o];
    }
    const middle = (px - x[r]) * tx + (py - y[r]) * ty;
    const half = ex * tx + ey * ty;
    let from = -1;
    let to = 1;
    if (Math.abs(half) > 1e-4) {
      const one = (-side - middle) / half;
      const two = (side - middle) / half;
      from = Math.max(from, Math.min(one, two));
      to = Math.min(to, Math.max(one, two));
      if (from > to) return;
    }
    const outX = onA ? fx : -fx;
    const outY = onA ? fy : -fy;
    for (let k = 0; k < 2; k++) {
      const t = k ? to : from;
      const qx = px + ex * t;
      const qy = py + ey * t;
      const distance = (qx - x[r]) * fx + (qy - y[r]) * fy - depth;
      if (distance > margin) continue;
      touch(a, b, k, outX, outY, qx - fx * distance * 0.5, qy - fy * distance * 0.5, distance);
    }
  }

  /** Ground and walls. Corners decide, and wide boxes also feel hills under their middle. */
  function land(i: number) {
    const far = reach[i] + margin;
    const low = y[i] + far;
    const cw = cos[i] * w[i];
    const sw = sin[i] * w[i];
    const ch = cos[i] * h[i];
    const sh = sin[i] * h[i];
    if (low > floor - 60) {
      let one = margin;
      let two = margin;
      let oneX = 0;
      let oneY = 0;
      let twoX = 0;
      let twoY = 0;
      const wide = isBig[i] ? 14 : 4;
      for (let k = 0; k < wide; k++) {
        let qx: number;
        let qy: number;
        if (k < 4) {
          const u = k & 1 ? 1 : -1;
          const v = k & 2 ? 1 : -1;
          qx = x[i] + u * cw - v * sh;
          qy = y[i] + u * sw + v * ch;
        } else {
          const span = Math.abs(cw) + Math.abs(sh);
          qx = x[i] + span * ((k - 8.5) / 5.5);
          qy = underside(i, qx - x[i]);
        }
        const at = groundAt(qx);
        const distance =
          ((isBig[i] ? crest : ground)[at] - qy) / Math.sqrt(1 + slope[at] * slope[at]);
        if (qx < x[i]) {
          if (distance >= one) continue;
          one = distance;
          oneX = qx;
          oneY = qy;
        } else if (distance < two) {
          two = distance;
          twoX = qx;
          twoY = qy;
        }
      }
      if (one < margin) lean(i, 0, oneX, oneY, one);
      if (two < margin) lean(i, 1, twoX, twoY, two);
    }
    if (x[i] < far) against(i, 2, 1, 0, 0);
    else if (x[i] > width - far) against(i, 4, -1, 0, -width);
    if (state.roof && y[i] < far) against(i, 6, 0, 1, 0);
  }
  /** Rests on a flat side of the window, on up to two corners. */
  function against(i: number, slot: number, outX: number, outY: number, from: number) {
    const cw = cos[i] * w[i];
    const sw = sin[i] * w[i];
    const ch = cos[i] * h[i];
    const sh = sin[i] * h[i];
    for (let k = 0; k < 4; k++) {
      const u = k & 1 ? 1 : -1;
      const v = k & 2 ? 1 : -1;
      const qx = x[i] + u * cw - v * sh;
      const qy = y[i] + u * sw + v * ch;
      const distance = qx * outX + qy * outY - from;
      if (distance < margin) touch(0, i, slot + (k & 1), outX, outY, qx, qy, distance);
    }
  }
  function lean(i: number, slot: number, qx: number, qy: number, distance: number) {
    const tilt = slope[groundAt(qx)];
    const long = Math.sqrt(1 + tilt * tilt);
    touch(0, i, slot, tilt / long, -1 / long, qx, qy, distance);
  }
  /** The lowest point of a box, straight down from `dx` beside its middle. */
  function underside(i: number, dx: number) {
    const c = cos[i];
    const s = sin[i];
    const flat = Math.abs(c) > 1e-3 ? (dx * s) / c + h[i] / Math.abs(c) : Infinity;
    const steep = Math.abs(s) > 1e-3 ? (-dx * c) / s + w[i] / Math.abs(s) : Infinity;
    return y[i] + Math.min(flat, steep);
  }

  function findContacts() {
    sort();
    askAround(Math.ceil(count / ROUND));
    contacts = 0;
    // Large ones first: if there were ever too many contacts, letters can do without.
    for (let k = 0; k < bigCount; k++) {
      const i = bigs[k];
      const resting = asleep[i] || mode[i] === Mode.Fixed;
      for (let l = k + 1; l < bigCount; l++) {
        const j = bigs[l];
        if (slips[i] || slips[j]) continue;
        if (resting && (asleep[j] || mode[j] === Mode.Fixed)) continue;
        meet(i, j);
      }
      if (state.ghostly || coarse[i]) continue;
      const far = reach[i] + cell / 2 + MARGIN;
      const left = column(x[i] - far);
      const right = column(x[i] + far);
      for (let r = row(y[i] - far); r <= row(y[i] + far); r++)
        for (let m = cellStart[r * columns + left]; m < cellStart[r * columns + right + 1]; m++) {
          const j = members[m];
          if (resting && asleep[j]) continue;
          if (j < i) meet(j, i);
          else meet(i, j);
        }
    }
    for (let i = 1; i < count; i++) {
      if (mode[i] !== Mode.Loose || asleep[i]) continue;
      land(i);
      if (isBig[i] || state.ghostly) continue;
      const col = column(x[i]);
      const line = row(y[i]);
      for (let r = Math.max(0, line - 1); r <= line + 1 && r < rows; r++) {
        const first = r * columns + Math.max(0, col - 1);
        const final = r * columns + Math.min(columns - 1, col + 1);
        for (let m = cellStart[first]; m < cellStart[final + 1]; m++) {
          const j = members[m];
          if (j === i || (j < i && !asleep[j])) continue;
          if (j < i) meet(j, i);
          else meet(i, j);
        }
      }
    }
  }

  /** Whether anything is under a sleeper, seen from wherever down is now. */
  function isHeldUp(i: number) {
    contacts = 0;
    land(i);
    for (let k = 0; k < bigCount; k++) {
      const j = bigs[k];
      if (j === i) continue;
      if (j < i) meet(j, i);
      else meet(i, j);
    }
    const far = reach[i] + cell / 2 + margin;
    const left = column(x[i] - far);
    const right = column(x[i] + far);
    for (let r = row(y[i] - far); r <= row(y[i] + far); r++)
      for (let m = cellStart[r * columns + left]; m < cellStart[r * columns + right + 1]; m++) {
        const j = members[m];
        if (j < i) meet(j, i);
        else if (j > i) meet(i, j);
      }
    for (let c = 0; c < contacts; c++) {
      const up = nx[c] * gx + ny[c] * gy;
      if ((cb[c] === i ? -up : up) > 0.15 * Math.hypot(gx, gy)) return true;
    }
    return false;
  }
  /**
   * Sleepers cost nothing because nobody looks at them, so what they lay on can
   * leave without a word. A few are checked every step, and all of them before
   * the pile counts as still.
   */
  function askAround(many: number) {
    margin = LOOSE_MARGIN;
    asking = true;
    let woken = 0;
    for (let n = 0; n < many; n++) {
      asked = asked < count - 1 ? asked + 1 : 1;
      if (!asleep[asked] || isHeldUp(asked)) continue;
      // Woken again and again without falling anywhere, something must be holding it.
      const isWhereItWas =
        Math.abs(x[asked] - askedX[asked]) + Math.abs(y[asked] - askedY[asked]) < 3;
      doubt[asked] = isWhereItWas ? Math.min(9, doubt[asked] + 1) : 0;
      askedX[asked] = x[asked];
      askedY[asked] = y[asked];
      if (doubt[asked] > 3) continue;
      wake(asked);
      woken++;
    }
    margin = MARGIN;
    asking = false;
    return woken;
  }

  const find = (k: number) => {
    let at = Math.imul(k, 0x9e3779b1) >>> 16;
    while (tableKey[at] && tableKey[at] !== k) at = (at + 1) & (TABLE - 1);
    return at;
  };

  function prepare() {
    for (let c = 0; c < contacts; c++) {
      const a = ca[c];
      const b = cb[c];
      const n1 = nx[c];
      const n2 = ny[c];
      const an = ax[c] * n2 - ay[c] * n1;
      const bn = bx[c] * n2 - by[c] * n1;
      const at = ax[c] * n1 + ay[c] * n2;
      const bt = bx[c] * n1 + by[c] * n2;
      const both = im[a] + im[b];
      const kn = both + ii[a] * an * an + ii[b] * bn * bn;
      const kt = both + ii[a] * at * at + ii[b] * bt * bt;
      massN[c] = kn > 0 ? 1 / kn : 0;
      massT[c] = kt > 0 ? 1 / kt : 0;
      const dvx = vx[b] - spin[b] * by[c] - vx[a] + spin[a] * ay[c];
      const dvy = vy[b] + spin[b] * bx[c] - vy[a] - spin[a] * ax[c];
      const closing = dvx * n1 + dvy * n2;
      const old = find(key[c]);
      const known = tableKey[old] === key[c];
      aim[c] = gap[c] > 0 ? -gap[c] / STEP : 0;
      if (!known && closing < -130) {
        aim[c] = -closing * state.bounce;
        hit(a, b, -closing);
      }
      pushN[c] = known ? tableN[old] * 0.95 : 0;
      pushT[c] = known ? tableT[old] * 0.95 : 0;
    }
    for (let c = 0; c < contacts; c++) push(c, pushN[c], pushT[c]);
  }
  function hit(a: number, b: number, speed: number) {
    // A photo or a tile is only as loud as what it lands on lets it be.
    const size = Math.max(reach[a] * +(im[a] > 0), reach[b] * +(im[b] > 0));
    const small = a && im[a] > 0 && im[b] > 0 ? Math.min(reach[a], reach[b]) : size;
    const kind = small > 60 ? 2 : small > 13 && size > 16 ? 1 : 0;
    state.hits[kind] = Math.max(state.hits[kind], speed);
    state.hitCount++;
  }

  function push(c: number, n: number, t: number) {
    const a = ca[c];
    const b = cb[c];
    const jx = nx[c] * n - ny[c] * t;
    const jy = ny[c] * n + nx[c] * t;
    vx[a] -= jx * im[a];
    vy[a] -= jy * im[a];
    spin[a] -= (ax[c] * jy - ay[c] * jx) * ii[a];
    vx[b] += jx * im[b];
    vy[b] += jy * im[b];
    spin[b] += (bx[c] * jy - by[c] * jx) * ii[b];
  }

  function solve() {
    for (let c = 0; c < contacts; c++) {
      const a = ca[c];
      const b = cb[c];
      const n1 = nx[c];
      const n2 = ny[c];
      const aX = ax[c];
      const aY = ay[c];
      const bX = bx[c];
      const bY = by[c];
      let dvx = vx[b] - spin[b] * bY - vx[a] + spin[a] * aY;
      let dvy = vy[b] + spin[b] * bX - vy[a] - spin[a] * aX;

      let was = pushN[c];
      let now = was - (dvx * n1 + dvy * n2 - aim[c]) * massN[c];
      if (now < 0) now = 0;
      pushN[c] = now;
      const n = now - was;

      const limit = now * state.friction;
      dvx = dvy * n1 - dvx * n2;
      was = pushT[c];
      now = was - dvx * massT[c];
      if (now > limit) now = limit;
      else if (now < -limit) now = -limit;
      pushT[c] = now;
      const t = now - was;

      const jx = n1 * n - n2 * t;
      const jy = n2 * n + n1 * t;
      vx[a] -= jx * im[a];
      vy[a] -= jy * im[a];
      spin[a] -= (aX * jy - aY * jx) * ii[a];
      vx[b] += jx * im[b];
      vy[b] += jy * im[b];
      spin[b] += (bX * jy - bY * jx) * ii[b];
    }
  }

  function remember() {
    tableKey.fill(0);
    for (let c = 0; c < contacts; c++) {
      const at = find(key[c]);
      tableKey[at] = key[c];
      tableN[at] = pushN[c];
      tableT[at] = pushT[c];
    }
  }

  /** Overlap is moved apart, not pushed, so untangling never throws anything. */
  function untangle() {
    movedX.fill(0);
    movedY.fill(0);
    for (let c = 0; c < contacts; c++) {
      const a = ca[c];
      const b = cb[c];
      const both = im[a] + im[b];
      if (!both) continue;
      // Counts what earlier contacts already did, or a photo on forty letters would leap.
      const since = (movedX[b] - movedX[a]) * nx[c] + (movedY[b] - movedY[a]) * ny[c];
      const deep = -gap[c] - since - SLOP;
      if (deep <= 0) continue;
      const much = Math.min(deep * 0.22, 3) / both;
      movedX[a] -= nx[c] * much * im[a];
      movedY[a] -= ny[c] * much * im[a];
      movedX[b] += nx[c] * much * im[b];
      movedY[b] += ny[c] * much * im[b];
    }
    for (let i = 1; i < count; i++) {
      x[i] += movedX[i];
      y[i] += movedY[i];
      if (!im[i]) continue;
      // The weight of a pile can squeeze a box through a wall or the floor. Not through this.
      const span = Math.min(width / 2, Math.abs(cos[i] * w[i]) + Math.abs(sin[i] * h[i]));
      if (x[i] < span) x[i] = span;
      else if (x[i] > width - span) x[i] = width - span;
      const drop = Math.abs(sin[i] * w[i]) + Math.abs(cos[i] * h[i]);
      if (y[i] > floor - drop) y[i] = floor - drop;
      if (solidOn) expel(i);
    }
  }
  /** Small things thrown hard end up inside a thin outline. They slide back out of it. */
  function expel(i: number) {
    const px = x[i] - state.solidX;
    const py = y[i] - state.solidY;
    if (px < solidLeft || px > solidRight || py < solidTop || py > solidBottom) return;
    let inside = false;
    let least = Infinity;
    let outX = 0;
    let outY = 0;
    for (let n = 0, m = solid.length - 2; n < solid.length; m = n, n += 2) {
      const aX = solid[m];
      const aY = solid[m + 1];
      const bX = solid[n];
      const bY = solid[n + 1];
      if (aY > py !== bY > py && px < ((bX - aX) * (py - aY)) / (bY - aY) + aX) inside = !inside;
      const long = (bX - aX) ** 2 + (bY - aY) ** 2;
      const t = Math.min(1, Math.max(0, ((px - aX) * (bX - aX) + (py - aY) * (bY - aY)) / long));
      const toX = aX + (bX - aX) * t - px;
      const toY = aY + (bY - aY) * t - py;
      const far = toX * toX + toY * toY;
      if (far >= least) continue;
      least = far;
      outX = toX;
      outY = toY;
    }
    if (!inside) return;
    const far = Math.sqrt(least) || 1;
    outX /= far;
    outY /= far;
    const much = Math.min(16, far + Math.min(w[i], h[i]) * 0.7);
    x[i] += outX * much;
    y[i] += outY * much;
    const speed = vx[i] * outX + vy[i] * outY;
    if (speed > 40) return;
    vx[i] += outX * (40 - speed);
    vy[i] += outY * (40 - speed);
  }
  let solidLeft = 0;
  let solidRight = 0;
  let solidTop = 0;
  let solidBottom = 0;
  function keepOut(outline: readonly (readonly [number, number])[]) {
    solid = new Float32Array(outline.flat());
    solidOn = outline.length > 0;
    solidLeft = Math.min(...outline.map(([px]) => px));
    solidRight = Math.max(...outline.map(([px]) => px));
    solidTop = Math.min(...outline.map(([, py]) => py));
    solidBottom = Math.max(...outline.map(([, py]) => py));
  }

  /**
   * Counts it as awake right away. Every step counts again, but nobody takes a
   * step while everything is still.
   */
  function wake(i: number) {
    if (!asleep[i]) return;
    asleep[i] = 0;
    state.awake++;
    rest[i] = 0;
    im[i] = lightness[i];
    ii[i] = turnability[i];
  }
  function wakeAll() {
    state.patience = 0;
    for (let i = 1; i < count; i++) if (mode[i] === Mode.Loose) (wake(i), (rest[i] = 0));
  }
  /** Whatever leaned on something that has gone finds out. */
  function wakeNear(atX: number, atY: number, far: number) {
    state.patience = 0;
    for (let i = 1; i < count; i++) {
      if (!asleep[i]) continue;
      const dx = x[i] - atX;
      const dy = y[i] - atY;
      const all = far + reach[i];
      if (dx * dx + dy * dy < all * all) wake(i);
    }
  }

  /** Throws whatever is around a point away from it. */
  function burst(atX: number, atY: number, far: number, speed: number) {
    state.patience = 0;
    for (let i = 1; i < count; i++) {
      if (mode[i] !== Mode.Loose) continue;
      const dx = x[i] - atX;
      const dy = y[i] - atY;
      const away = Math.hypot(dx, dy);
      if (away > far + reach[i]) continue;
      wake(i);
      const much = (speed * Math.max(0.2, 1 - away / (far + reach[i]))) / (away + 4);
      vx[i] += dx * much;
      vy[i] += dy * much - speed * 0.3;
      spin[i] += ((i % 7) - 3) * 0.8;
    }
  }
  /** The whole room jerks one way, so everything loose in it goes the other. */
  function jolt(byX: number, byY: number) {
    state.patience = 0;
    for (let i = 1; i < count; i++) {
      if (mode[i] !== Mode.Loose) continue;
      wake(i);
      rest[i] = 0;
      const own = 0.4 + ((i * 37) % 64) / 64;
      vx[i] += byX * own;
      vy[i] += byY * own;
      spin[i] += (byX - byY) * 0.0009 * ((i % 9) - 4);
    }
  }

  function step() {
    state.hits.fill(0);
    state.hitCount = 0;
    gx = state.gravityX * GRAVITY * STEP;
    gy = state.gravityY * GRAVITY * STEP;
    for (let i = 1; i < count; i++) {
      wasX[i] = x[i];
      wasY[i] = y[i];
      wasAngle[i] = angle[i];
      const free = mode[i] === Mode.Loose && !asleep[i];
      im[i] = free ? lightness[i] : 0;
      ii[i] = free ? turnability[i] : 0;
      if (!free) continue;
      if (scale[i] !== goal[i]) {
        const left = goal[i] - scale[i];
        size(i, Math.abs(left) < 0.02 ? goal[i] : scale[i] + left * 0.12);
      }
      if (state.pull) {
        const dx = state.pullX - x[i];
        const dy = state.pullY - y[i];
        const much = (state.pull * GRAVITY * STEP) / (Math.hypot(dx, dy) + 20);
        vx[i] += dx * much;
        vy[i] += dy * much;
      }
      vx[i] = (vx[i] + gx) * state.air;
      vy[i] = (vy[i] + gy) * state.air;
      spin[i] *= 0.988;
    }
    findContacts();
    prepare();
    for (let k = 0; k < state.iterations; k++) solve();
    remember();

    const still = (12 + Math.min(6, state.patience) * 14) ** 2;
    const sleepy = state.patience > 1.5 ? 12 : 26;
    state.awake = 0;
    for (let i = 1; i < count; i++) {
      if (mode[i] !== Mode.Loose || asleep[i]) continue;
      state.awake++;
      const speed = Math.hypot(vx[i], vy[i]);
      if (speed > TOP_SPEED) {
        vx[i] *= TOP_SPEED / speed;
        vy[i] *= TOP_SPEED / speed;
      }
      x[i] += vx[i] * STEP;
      y[i] += vy[i] * STEP;
      angle[i] += spin[i] * STEP;
      cos[i] = Math.cos(angle[i]);
      sin[i] = Math.sin(angle[i]);
      const swing = spin[i] * reach[i];
      if (state.restless || speed * speed + swing * swing > still) rest[i] = 0;
      else if (++rest[i] > sleepy) {
        asleep[i] = 1;
        vx[i] = vy[i] = spin[i] = 0;
      }
    }
    untangle();
    if (!state.awake) state.awake = askAround(count - 1);
    state.patience += STEP / 3;
  }

  /** The box under a point, or the nearest one within `slack`. Later boxes are on top. */
  function at(px: number, py: number, slack: number, wanted: (i: number) => boolean) {
    let best = 0;
    let nearest = slack;
    for (let i = count - 1; i > 0; i--) {
      if (mode[i] === Mode.Away || !wanted(i)) continue;
      const dx = px - x[i];
      const dy = py - y[i];
      const outX = Math.abs(dx * cos[i] + dy * sin[i]) - w[i];
      const outY = Math.abs(dy * cos[i] - dx * sin[i]) - h[i];
      const distance = Math.hypot(Math.max(0, outX), Math.max(0, outY));
      if (distance < nearest) [best, nearest] = [i, distance];
      if (!distance) break;
    }
    return best;
  }

  return {
    ...{
      x,
      y,
      angle,
      vx,
      vy,
      spin,
      wasX,
      wasY,
      wasAngle,
      w,
      h,
      fullW,
      fullH,
      scale,
      goal,
      cos,
      sin,
    },
    ...{ reach, lightness, turnability, mode, asleep, slips, coarse, state },
    ...{
      add,
      place,
      set,
      size,
      shape,
      regrid,
      step,
      wake,
      wakeAll,
      wakeNear,
      burst,
      jolt,
      at,
      keepOut,
    },
    get count() {
      return count;
    },
    get ground() {
      return ground;
    },
  };
}
