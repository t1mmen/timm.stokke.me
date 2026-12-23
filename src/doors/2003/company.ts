/** Who runs behind him: Indy, and every dot he has fetched. All of them take the way he took. */
import type { Hero } from './hero';
import type { Level } from './level';

const STEP = 2;
const LONG = 1024;
/** How far behind Indy keeps, and the first dot. */
const HEEL = 42;
const GAP = 8;

interface Spot {
  x: number;
  y: number;
}

export interface Indy extends Spot {
  mode: 'bed' | 'heel' | 'come';
  facing: number;
  /** How fast she is really moving, for picking her legs. */
  speed: number;
  climb: number;
  stride: number;
  /** 0 when she has just got up, 1 when she has caught up. */
  joined: number;
  fromX: number;
  fromY: number;
}

export function company(hero: Hero) {
  const xs = new Float32Array(LONG).fill(hero.x);
  const ys = new Float32Array(LONG).fill(hero.y);
  let head = 0;
  /** 1 once he has stopped and they have lined up behind him. */
  let rest = 0;
  let side = -1;
  const spot: Spot = { x: 0, y: 0 };
  const indy: Indy = {
    mode: 'bed',
    x: -99,
    y: 0,
    facing: -1,
    speed: 0,
    climb: 0,
    stride: 0,
    joined: 0,
    fromX: 0,
    fromY: 0,
  };

  const ground = (level: Level, x: number) =>
    hero.ledge ? hero.y : (level.hills[Math.round(x)] ?? hero.y);

  /** Where someone this far behind him is now. */
  function behind(level: Level, far: number): Spot {
    const steps = far / STEP;
    const whole = Math.min(LONG - 2, Math.floor(steps));
    const t = steps - whole;
    const a = (head - whole + LONG) % LONG;
    const b = (a - 1 + LONG) % LONG;
    spot.x = xs[a] + (xs[b] - xs[a]) * t;
    spot.y = ys[a] + (ys[b] - ys[a]) * t;
    if (!rest) return spot;
    const eased = rest * rest * (3 - 2 * rest);
    // Out of room at the edge of the window, they turn round.
    let x = hero.x + side * far;
    if (x < 8) x = 16 - x;
    if (x > level.width - 8) x = 2 * (level.width - 8) - x;
    spot.x += (x - spot.x) * eased;
    spot.y += (ground(level, x) - spot.y) * eased;
    return spot;
  }

  return {
    indy,
    /** At the end everyone sits on his left, looking the same way. */
    seated: false,
    /** Forget the way here, after a jump that nobody could follow. */
    reset() {
      xs.fill(hero.x);
      ys.fill(hero.y);
      rest = 0;
    },
    dot: (level: Level, place: number) =>
      behind(level, (indy.mode === 'heel' ? HEEL + 24 : 24) + place * GAP),

    step(level: Level, dt: number) {
      let gap = Math.hypot(hero.x - xs[head], hero.y - ys[head]);
      while (gap >= STEP) {
        const from = head;
        head = (head + 1) % LONG;
        xs[head] = xs[from] + ((hero.x - xs[from]) * STEP) / gap;
        ys[head] = ys[from] + ((hero.y - ys[from]) * STEP) / gap;
        gap -= STEP;
      }
      if (hero.still > 0.12) {
        if (this.seated) side = -1;
        else if (!rest) side = hero.x > level.width - 90 ? -1 : hero.x < 90 ? 1 : -hero.facing;
        const was = rest;
        rest = Math.min(1, rest + dt * 3.2);
        // Lined up. From here on the line is the way they came.
        if (rest === 1 && was < 1)
          for (let i = 0; i < LONG; i++) {
            const at = (head - i + LONG) % LONG;
            const { x, y } = behind(level, i * STEP);
            xs[at] = x;
            ys[at] = y;
          }
      } else rest = rest === 1 ? 0 : Math.max(0, rest - dt * 8);

      if (indy.mode !== 'heel') return;
      const { x, y } = behind(level, HEEL);
      indy.joined = Math.min(1, indy.joined + dt * 2.6);
      const t = indy.joined;
      const toX = indy.fromX + (x - indy.fromX) * t;
      const toY = indy.fromY + (y - indy.fromY) * t - Math.sin(t * Math.PI) * 26;
      const dx = toX - indy.x;
      indy.speed += (Math.abs(dx) / dt - indy.speed) * Math.min(1, dt * 14);
      indy.climb += ((toY - indy.y) / dt - indy.climb) * Math.min(1, dt * 20);
      indy.stride += Math.abs(dx);
      if (Math.abs(dx) > 0.2) indy.facing = Math.sign(dx);
      indy.x = toX;
      indy.y = toY;
    },

    wake() {
      indy.mode = 'heel';
      indy.fromX = indy.x;
      indy.fromY = indy.y;
      indy.joined = 0;
    },
  };
}
export type Company = ReturnType<typeof company>;
