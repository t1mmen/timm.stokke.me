/** The one part of the page that claims to be stuck. */
import { ME_OUTLINE, ME_TILES, tileSize, type Logo } from './page';
import { Mode, type World } from './world';

const STEP = 1 / 60;
/** Where it would hang if everything else came off, in logo pixels. */
const NAIL = [640, 84] as const;
const SAG = 0.23;

export type Me = ReturnType<typeof createMe>;

/** `id` is the box it falls as. Until then, others hold up whatever lands on my head. */
export function createMe({ world, logo, id }: { world: World; logo: Logo; id: number }) {
  const { x, y, vx, vy, spin, w, h } = world;
  const { k } = logo;
  const onLogo = (px: number, py: number) => [logo.x + px * k, logo.y + py * k] as const;
  const homeX = x[id];
  const homeY = y[id];
  const [nailX, nailY] = onLogo(...NAIL);
  const outline = [...ME_OUTLINE, [626, 173] as const].map(([px, py]) => onLogo(px, py));

  const shelf: number[] = [];
  const hold = (halfW: number, halfH: number, px: number, py: number, turn = 0) =>
    shelf.push(world.add(halfW, halfH, px, py, turn));
  for (const [px, py] of ME_TILES) hold(tileSize(logo), tileSize(logo), ...onLogo(px, py));
  ME_OUTLINE.slice(1).forEach(([toX, toY], n) => {
    const [fromX, fromY] = ME_OUTLINE[n];
    const turn = Math.atan2(toY - fromY, toX - fromX);
    const px = (fromX + toX) / 2 - Math.sin(turn) * 6;
    const py = (fromY + toY) / 2 + Math.cos(turn) * 6;
    const long = Math.hypot(toX - fromX, toY - fromY) / 2 + 1;
    hold(long * k, 6 * k, ...onLogo(px, py), turn);
  });
  hold(34 * k, 38 * k, ...onLogo(701, 66));

  let state: 'stuck' | 'hanging' | 'gone' | 'coming' = 'stuck';
  let turn = 0;
  let swing = 0;

  /** How far I am from my place on the page, and how far I am going. */
  const by = { x: 0, y: 0 };
  let goX = 0;
  let goY = 0;
  let paceX = 0;
  let paceY = 0;
  const shelfX = shelf.map(i => x[i]);
  const shelfY = shelf.map(i => y[i]);

  function firm(on: boolean) {
    for (const i of shelf) world.set(i, on ? Mode.Fixed : Mode.Away);
    world.keepOut(on ? outline : []);
  }
  function become(next: typeof state) {
    state = next;
    firm(next === 'stuck');
    if (next === 'stuck') world.set(id, Mode.Home);
    else world.wakeNear(homeX, homeY, 120 * k);
  }
  become('stuck');

  const isAway = () => by.x !== 0 || by.y !== 0;
  function travel() {
    if (by.x === goX && by.y === goY) return;
    paceX += ((goX - by.x) * 42 - paceX * 13) * STEP;
    paceY += ((goY - by.y) * 42 - paceY * 13) * STEP;
    by.x += paceX * STEP;
    by.y += paceY * STEP;
    if (Math.abs(goX - by.x) + Math.abs(goY - by.y) < 0.3) {
      [by.x, by.y] = [goX, goY];
      paceX = paceY = 0;
      if (!isAway() && state === 'stuck') firm(true);
    }
    [world.state.solidX, world.state.solidY] = [by.x, by.y];
    shelf.forEach((i, n) => world.place(i, shelfX[n] + by.x, shelfY[n] + by.y));
  }

  return {
    id,
    /** Where my first tile starts. */
    x: onLogo(626, 0)[0],
    get state() {
      return state;
    },
    /** Still swinging, or on its way back. */
    get busy() {
      return state === 'coming' || Math.abs(swing) > 0.01 || by.x !== goX || by.y !== goY;
    },
    /** From the right edge of my face to the bottom of the tiles. */
    edge: onLogo(760, 173),
    /** The top of my hat. */
    top: onLogo(0, 4)[1],
    by,
    get isGoingHome() {
      return isAway() && !goX && !goY;
    },
    /** Goes somewhere else for a while. Nothing gets carried along on the way back up. */
    move(toX: number, toY: number) {
      if (toX === goX && toY === goY) return;
      [goX, goY] = [toX, toY];
      if (state === 'stuck') firm(goX !== 0 || goY !== 0);
    },
    /** True if there was something to put right. */
    straighten() {
      if (state !== 'hanging') return false;
      become('stuck');
      return true;
    },
    nudge(much: number) {
      if (state === 'stuck' || state === 'hanging') swing += much;
    },
    sag() {
      if (state !== 'stuck') return;
      become('hanging');
      swing += 2.5;
    },
    fall() {
      if (state !== 'stuck' && state !== 'hanging') return;
      become('gone');
      world.set(id, Mode.Loose);
      vx[id] = -40;
      vy[id] = -90;
      spin[id] = 1.5 + swing * 0.3;
      world.wakeAll();
    },
    /** Comes back up out of the pile. */
    fetch() {
      if (state !== 'gone') return;
      world.burst(x[id], y[id], Math.max(w[id], h[id]), 420);
      world.set(id, Mode.Flying);
      state = 'coming';
    },
    step(spring: (i: number, toX: number, toY: number, turn: number, size: number) => void) {
      travel();
      if (state === 'gone') return false;
      if (state === 'coming') {
        spring(id, homeX + by.x, homeY + by.y, 0, 1);
        const left = Math.abs(x[id] - homeX - by.x) + Math.abs(y[id] - homeY - by.y);
        if (left > 1.5 || Math.hypot(vx[id], vy[id]) > 40) return false;
        turn = swing = 0;
        world.place(id, homeX + by.x, homeY + by.y, 0);
        become('stuck');
        return true;
      }
      const rest = state === 'hanging' ? SAG : 0;
      swing += ((rest - turn) * 190 - swing * 5) * STEP;
      if (Math.abs(swing) < 0.004 && Math.abs(turn - rest) < 0.001) swing = 0;
      turn += swing * STEP;
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const dx = homeX - nailX;
      const dy = homeY - nailY;
      world.place(id, nailX + by.x + dx * c - dy * s, nailY + by.y + dx * s + dy * c, turn);
      return false;
    },
  };
}
