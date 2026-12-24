/** The one control. Click it for one more, drag it round, or use the arrow keys. */
import { NAMES, TOP } from './levels';

const FIRST = -140;
const STEP = 280 / TOP;
const angle = (level: number) => FIRST + level * STEP;

export function makeDial(
  stage: HTMLElement,
  signal: AbortSignal,
  on: { turn(level: number): void; more(): void; mute(quiet: boolean): void }
) {
  const box = document.createElement('div');
  box.className = 'amp';
  const marks = Array.from({ length: TOP + 1 }, (_, i) => {
    const a = (angle(i) * Math.PI) / 180;
    const at = `left:${(50 + Math.sin(a) * 40.5).toFixed(2)}%;top:${(50 - Math.cos(a) * 40.5).toFixed(2)}%`;
    return `<b data-mark="${i}" style="${at}">${i}</b>`;
  }).join('');
  box.innerHTML = `
    <p class="amp-name" role="status"><span></span></p>
    <div class="amp-plate">
      ${marks}
      <div class="amp-knob" role="slider" tabindex="0" aria-label="Parallax" aria-valuemin="0" aria-valuemax="${TOP}"><i></i></div>
    </div>
    <button class="amp-mute" type="button" aria-pressed="false" aria-label="Mute">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 6v4h3l4 4V2L4 6z"/><path class="on" d="M10.5 5a4 4 0 0 1 0 6M12.5 3a7 7 0 0 1 0 10"/><path class="off" d="m11 6 4 4m0-4-4 4"/></svg>
    </button>`;
  stage.append(box);
  const $ = <T extends HTMLElement>(selector: string) => box.querySelector<T>(selector)!;
  const name = $('.amp-name span');
  const plate = $('.amp-plate');
  const knob = $('.amp-knob');
  const mute = $<HTMLButtonElement>('.amp-mute');
  const numbers = box.querySelectorAll<HTMLElement>('[data-mark]');
  let level = 0;

  let quiet = false;
  mute.addEventListener(
    'click',
    () => {
      quiet = !quiet;
      mute.setAttribute('aria-pressed', String(quiet));
      on.mute(quiet);
    },
    { signal }
  );

  /** The middle of the knob when it was taken hold of. On a phone it moves at 11. */
  let [middleX, middleY] = [0, 0];
  /** Which way from there, in steps. */
  const under = (event: PointerEvent) =>
    (Math.atan2(event.clientX - middleX, middleY - event.clientY) * 180) / Math.PI / STEP;
  const ROUND = 360 / STEP;
  let grip:
    | { id: number; last: number; turned: number; level: number; moved: boolean; mark?: string }
    | undefined;
  plate.addEventListener(
    'pointerdown',
    event => {
      if (event.button) return;
      plate.setPointerCapture(event.pointerId);
      const { left, top, width, height } = plate.getBoundingClientRect();
      [middleX, middleY] = [left + width / 2, top + height / 2];
      const mark = (event.target as HTMLElement).dataset.mark;
      grip = { id: event.pointerId, last: under(event), turned: 0, level, moved: false, mark };
    },
    { signal }
  );
  plate.addEventListener(
    'pointermove',
    event => {
      if (event.pointerId !== grip?.id) return;
      const now = under(event);
      let by = now - grip.last;
      grip.last = now;
      by -= Math.round(by / ROUND) * ROUND;
      // It stops at both ends, however far the hand goes on.
      grip.turned = Math.min(TOP - grip.level, Math.max(-grip.level, grip.turned + by));
      if (Math.abs(grip.turned) < 0.4 && !grip.moved) return;
      grip.moved = true;
      const next = Math.round(grip.level + grip.turned);
      if (next !== level) on.turn(next);
    },
    { signal }
  );
  plate.addEventListener(
    'pointerup',
    event => {
      if (event.pointerId !== grip?.id) return;
      const { moved, mark } = grip;
      grip = undefined;
      if (moved) return;
      if (mark) on.turn(Number(mark));
      else on.more();
    },
    { signal }
  );
  plate.addEventListener('pointercancel', () => (grip = undefined), { signal });

  knob.addEventListener(
    'keydown',
    event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        return on.more();
      }
      const next = {
        ArrowUp: level + 1,
        ArrowRight: level + 1,
        ArrowDown: level - 1,
        ArrowLeft: level - 1,
        Home: 0,
        End: TOP,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      if (next >= 0 && next <= TOP) on.turn(next);
    },
    { signal }
  );

  return {
    /** The knob wants to go further than anyone asked. */
    strain: (on: boolean) => box.toggleAttribute('data-strain', on),
    show(next: number, words = NAMES[next]) {
      level = next;
      knob.style.setProperty('--turn', `${angle(next)}deg`);
      knob.setAttribute('aria-valuenow', String(next));
      knob.setAttribute('aria-valuetext', `${next}. ${NAMES[next]}`);
      box.dataset.level = String(next);
      numbers.forEach((number, i) => number.toggleAttribute('data-on', i <= next && next > 0));
      name.textContent = words;
      // Start its little pop again.
      name.style.animation = 'none';
      void name.offsetWidth;
      name.style.animation = '';
    },
  };
}
