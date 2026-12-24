/**
 * The secret. In the lookout hut a computer is still working out what can be seen from where,
 * and it takes 46 real hours, counted from the first visit, also while nobody is here.
 * Or 46 kicks. When it is done it isn't too bright anymore.
 */
import type { World } from '..';
import type { Room } from '../../doors';
import type { Sound } from './sound';
import { machine, type Things } from './things';

const HOURS = 46;
const HOUR = 3600e3;
const KEY = 'jungle1';

export function computer(
  { stage, signal, calm }: Room,
  { player, onFrame }: World,
  { tube, glow }: Things,
  { sound, shake, tell }: { sound?: Sound; shake(): void; tell(text: string): void }
) {
  let state = { since: Date.now(), kicks: 0, day: false };
  try {
    state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
  };
  keep();
  const left = () => Math.max(0, HOURS * HOUR - (Date.now() - state.since) - state.kicks * HOUR);

  // Day for night, the way films do it: a dark blue glass in front of the lens.
  const night = document.createElement('div');
  night.style.cssText = `position:absolute;inset:0;pointer-events:none;mix-blend-mode:multiply;background:radial-gradient(130% 110% at 50% 62%,#8ba6ec 20%,#3d56a4 75%,#1f2f6b);opacity:0;transition:opacity ${calm ? 0.01 : 3}s`;
  stage.querySelector('canvas')!.after(night);
  // Night falls where it was waited for: everybody arrives by day, also when the hours are up.
  let been = false;
  const light = () => (night.style.opacity = String(Number(been && !left() && !state.day)));

  let jolt = 0;
  const draw = () => {
    const ms = left();
    const pen = tube;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#04110a';
    pen.fillRect(0, 0, 256, 192);
    if (jolt) pen.translate((Math.random() - 0.5) * 14 * jolt, (Math.random() - 0.5) * 22 * jolt);
    pen.fillStyle = '#7dffa0';
    pen.textBaseline = 'top';
    pen.font = '700 17px "Courier New", Courier, monospace';
    pen.fillText('C:\\>vis jungle1', 14, 14);
    const done = 1 - ms / (HOURS * HOUR);
    const count = Array.from({ length: Math.min(10, 1 + Math.floor(done * 10)) }, (_, i) => i);
    pen.fillText(count.slice(0, 5).join('...') + (count.length > 5 ? '...' : ''), 14, 42);
    if (count.length > 5) pen.fillText(count.slice(5).join('...'), 14, 62);
    if (ms) {
      const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
      pen.font = '700 45px "Courier New", Courier, monospace';
      pen.fillText(`${two(ms / HOUR)}:${two((ms / 60e3) % 60)}:${two((ms / 1e3) % 60)}`, 13, 96);
      pen.font = '700 17px "Courier New", Courier, monospace';
      pen.fillText('left', 14, 146);
    } else {
      pen.fillText('46 hours. Done.', 14, 100);
      pen.fillText(state.day ? 'Too bright again.' : 'Not too bright now.', 14, 124);
    }
    if (Date.now() % 1000 < 500) pen.fillRect(14, 170, 10, 14);
    glow();
  };
  draw();

  function kick() {
    jolt = 1;
    shake();
    sound?.kick();
    const before = left();
    if (before) state.kicks++;
    else state.day = !state.day;
    keep();
    if (before && !left()) {
      sound?.ding();
      tell('vis jungle1: 46 hours. Done.');
    }
    light();
    draw();
  }

  let wait = 0;
  let pushing = false;
  let rest = 0;
  onFrame(({ lapse }) => {
    const [dx, dz] = [machine.x - player.point[0], machine.z - player.point[2]];
    const far = Math.hypot(dx, dz);
    if (far > 500 || Math.abs(player.point[1] - machine.y) > 90) return;
    if (!been) {
      been = true;
      light();
    }
    wait -= lapse;
    rest -= lapse;
    const push = player.wish.ahead > 0.5 || player.wish.jump;
    const facing = (player.ahead[0] * dx + player.ahead[2] * dz) / far > 0.45;
    if (push && !pushing && facing && far < 62 && rest < 0) {
      rest = 0.16;
      kick();
    }
    pushing = push;
    if (jolt || wait < 0) {
      jolt = jolt > 0.05 ? jolt * Math.exp(-lapse * 11) : 0;
      wait = 0.25;
      draw();
    }
  });
  signal.addEventListener('abort', keep);
}
