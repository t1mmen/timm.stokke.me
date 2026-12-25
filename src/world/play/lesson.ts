import { eras, NOW, type EraId } from '../../data/eras';
import type { World } from '..';
import type { Room } from '../../doors';
import { clamp } from '../../lib/math';
import { hush, say } from '../../scripts/time-machine';

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Shows once what the red marker does: it slides into the picture by itself, with the other
 * end of the timeline behind it, waits long enough to be understood, and goes back.
 */
export function lesson({ stage, signal, calm }: Room, { engine, player, onFrame }: World) {
  const root = document.documentElement;
  const marker = document.querySelector<HTMLElement>('.marker');
  const plot = document.querySelector<HTMLElement>('.plot');
  if (!marker || !plot) return;
  const over = new AbortController();
  const stop = () => over.abort();
  signal.addEventListener('abort', stop);
  const own = { signal: over.signal };
  root.addEventListener('erachange', stop, own);
  document
    .querySelector('.strip')
    ?.addEventListener('pointerdown', stop, { ...own, capture: true });
  marker.addEventListener('pointerdown', stop, { ...own, capture: true });
  marker.addEventListener('keydown', stop, own);

  const here = root.dataset.era as EraId;
  const far: EraId = here < '2012' ? NOW : eras[0].id;
  const [left, right]: [EraId, EraId] = here > far ? [here, far] : [far, here];
  const line = document.createElement('i');
  line.style.cssText =
    'position:absolute;top:0;bottom:0;left:-1.5px;width:3px;background:var(--mark,#f00);pointer-events:none;opacity:0;will-change:transform';
  stage.append(line);

  let start = 0;
  let walked = 0;
  let ready = false;
  let asked = false;
  let from = 0;
  over.signal.addEventListener('abort', () => {
    line.remove();
    marker.style.removeProperty('translate');
    if (start) hush(0);
    if (signal.aborted) return;
    const now = root.dataset.era as EraId;
    if (start && !root.hasAttribute('data-travelling')) engine.show(now, now, 1);
  });

  /** Nobody learns anything with their nose against a rock: straight ahead or on both sides. */
  const blocked = () => {
    const { eye, ahead, yaw } = player;
    const open = (turn: number, most: number) => {
      const [sin, cos] = [Math.sin(yaw + turn), Math.cos(yaw + turn)];
      for (let far = 40; far <= most; far += 40)
        if (engine.map.ground.at(eye[0] + sin * far, eye[2] - cos * far) > eye[1] + ahead[1] * far)
          return false;
      return true;
    };
    return !open(0, 440) || !(open(-0.4, 240) || open(0.4, 240));
  };

  onFrame(({ time }) => {
    if (over.signal.aborted) return;
    if (start && blocked()) return stop();
    walked ||= player.walked;
    if (!asked && time > 2.5) {
      asked = true;
      void engine.prepare(far).then(style => (ready = !!style));
    }
    const enough = time > 5 && (player.walked - walked > 420 || time > 8);
    if (!start) {
      if (!ready || !enough || blocked()) return;
      start = time;
      const box = marker.getBoundingClientRect();
      from = box.left + box.width / 2;
      say('Drag me', (from - plot.getBoundingClientRect().left) / plot.clientWidth);
    }
    const t = time - start;
    if (calm) {
      if (t > 6) stop();
      return;
    }
    // First the words, then the trip, a moment to look, and home again.
    const out = ease(clamp((t - 0.7) / 1.3));
    const back = ease(clamp((t - 3.6) / 1.1));
    const wide = stage.clientWidth;
    const goal = here > far ? wide * 0.42 : wide * 0.58;
    const x = from + (goal - from) * (out - back);
    if (t > 0.7) engine.show(left, right, x / wide);
    line.style.opacity = String(Math.min(1, t * 3) * (1 - Math.max(0, back * 4 - 3)));
    line.style.transform = `translateX(${x}px)`;
    marker.style.translate = `${x - from}px 0`;
    const { left: edge, width } = plot.getBoundingClientRect();
    say(out > 0.6 && back < 0.4 ? `${far}. Drag me` : 'Drag me', (x - edge) / width);
    if (t > 5) {
      stop();
      hush(1500);
    }
  });
}
