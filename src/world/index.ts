import type { Room } from '../doors';
import type { EraId } from '../data/eras';
import { moveMarker, setScenery, stops } from '../scripts/time-machine';
import { control, thumbstick } from './controls';
import { Engine } from './engine';
import { loadMap, type Place } from './map';
import { looks } from './looks';
import { Player } from './player';
import jungle1 from '../assets/world/jungle1.bin?url';

export interface World {
  engine: Engine;
  player: Player;
  /** Runs `each` before every frame is drawn, until the visitor leaves. */
  onFrame(each: (frame: { time: number; lapse: number }) => void): void;
  /** Settles at the visitor's first step, look or touch. */
  moved: Promise<void>;
}
export interface Arrival extends Partial<Place> {
  pitch?: number;
  /** Things to put in every era, see `Engine.props`. */
  props?: Engine['props'];
  /** What the marker calls the years in here. */
  captions?: Record<EraId, string>;
}

const style = /* css */ `
.world {
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.world:active {
  cursor: grabbing;
}
${thumbstick}`;

/**
 * Stand in jungle1. The marker keeps working in there: each era draws the place its
 * own way, and leaving puts you on that era's page.
 */
export async function openWorld(
  { stage, signal, calm, leave }: Room,
  arrival: Arrival = {}
): Promise<World> {
  const root = document.documentElement;
  const canvas = document.createElement('canvas');
  canvas.className = 'world';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'jungle1, a map by Timm. Walk with the arrow keys.');
  const sheet = document.createElement('style');
  sheet.textContent = style;

  const map = await loadMap(jungle1, signal);
  signal.throwIfAborted();
  const player = new Player(map, 24);
  player.place({ ...map.spawns[0], ...arrival });
  const load = async (era: EraId) => (await looks[era]()).default;
  const era = root.dataset.era as EraId;
  const engine = new Engine(canvas, map, player, load, { signal, calm, era });
  engine.props = arrival.props;
  canvas.addEventListener('webglcontextlost', () => signal.aborted || leave());

  const fit = () => {
    const sharp = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(stage.clientWidth * sharp));
    canvas.height = Math.max(1, Math.round(stage.clientHeight * sharp));
  };
  const sizes = new ResizeObserver(fit);

  let first = () => {};
  const moved = new Promise<void>(done => (first = done));
  const steer = control(player, canvas, signal, () => first());
  const each: ((frame: { time: number; lapse: number }) => void)[] = [];
  const beat = { time: 0, lapse: 0 };
  let frame = 0;
  let then = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    // After a pause the world goes on from where it was.
    const lapse = Math.min(0.05, (now - (then || now)) / 1000);
    then = now;
    if (document.hidden) return;
    moveMarker(now);
    beat.time += lapse;
    beat.lapse = lapse;
    steer(lapse);
    player.step(lapse);
    for (const call of each) call(beat);
    engine.render(beat.time, lapse);
  };

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    setScenery();
  });
  await engine.prepare(era);
  signal.throwIfAborted();
  stage.append(sheet, canvas);
  fit();
  sizes.observe(stage);
  canvas.focus({ preventScroll: true });
  setScenery((left, right, seam) => engine.show(left, right, seam), arrival.captions);
  frame = requestAnimationFrame(tick);
  void warm(engine, signal);

  const world: World = { engine, player, moved, onFrame: call => void each.push(call) };
  if (import.meta.env.DEV) Object.assign(window, { world });
  return world;
}

/** Get the other eras ready one by one, nearest first, so the marker never has to wait. */
async function warm(engine: Engine, signal: AbortSignal) {
  const here = stops.findIndex(({ era }) => era === document.documentElement.dataset.era);
  const order = stops
    .map(({ era }, i) => ({ era, far: Math.abs(i - here) }))
    .sort((a, b) => a.far - b.far);
  for (const { era } of order) {
    await new Promise(done => setTimeout(done, 250));
    if (signal.aborted) return;
    await engine.prepare(era);
  }
}
