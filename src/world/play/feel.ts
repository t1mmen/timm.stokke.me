import type { World } from '..';
import { JUMP, RADIUS, SPEED } from '../player';
import type { Ground, Sound } from './sound';

const STRIDE = 92;

/** What a body adds to a moving point: steps, a dip after a jump, and a jump that forgives. */
export function body({ player, engine, onFrame }: World, sound: Sound | undefined, calm: boolean) {
  let walked = player.walked;
  let since = 0;
  let falling = 0;
  let dip = 0;
  let sink = 0;
  let shake = 0;
  let sway = 0;
  let wanted = false;
  let late = 0;

  const on = (): Ground => {
    if (player.sunk > 8) return 'water';
    const [x, y, z] = player.point;
    const { ground } = engine.map;
    if (y - RADIUS - ground.at(x, z) > 14) return 'wood';
    const cell =
      Math.floor((z - engine.map.low[2]) / ground.cell) * ground.width +
      Math.floor((x - engine.map.low[0]) / ground.cell);
    return ground.cells[cell * 2 + 1] ? 'grass' : 'rock';
  };

  onFrame(({ time, lapse }) => {
    const { velocity, eye, grounded, wish, yaw } = player;
    const speed = Math.hypot(velocity[0], velocity[2]);

    // Pressing jump just after running off a ledge, or on a bump, still counts.
    const press = wish.jump && !wanted;
    wanted = wish.jump;
    late = grounded ? 0 : late + lapse;
    if (press && !grounded && late < 0.12 && velocity[1] < 60) velocity[1] = JUMP;

    if (grounded && falling < -120) {
      const hard = Math.min(1, -falling / 520);
      dip = -hard * 95;
      sound?.step(on(), 0.25 + hard * 0.5);
      since = 0;
    }
    if (falling <= 0 && velocity[1] > 200) sound?.step(on(), 0.2);
    falling = grounded ? 0 : velocity[1];

    since += player.walked - walked;
    walked = player.walked;
    if (since > STRIDE) {
      since -= STRIDE;
      sound?.step(on(), 0.2 + Math.random() * 0.06);
    }
    if (calm) return;
    sway += ((grounded ? Math.min(1, speed / SPEED) : 0) - sway) * Math.min(1, lapse * 7);
    const step = (player.walked / STRIDE) * Math.PI;
    const side = Math.cos(step) * 1.1 * sway;
    // A damped spring for the knees.
    dip += (-sink * 170 - dip * 17) * lapse;
    sink += dip * lapse;
    shake *= Math.exp(-lapse * 16);
    eye[0] += Math.cos(yaw) * side;
    eye[2] += Math.sin(yaw) * side;
    eye[1] += -Math.abs(Math.sin(step)) * 2.2 * sway + sink + Math.sin(time * 90) * shake;
  });
  return { shake: () => (shake = 1.6) };
}
