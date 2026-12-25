import type { Player } from '../../world/player';
import { clamp, mix, soft } from '../../lib/math';
import { TALL } from '../../world/player';
import { look } from './flight';
import type { Follower } from './follow';
import * as moves from './moves';
import { Pose, type Crowd } from './people';
import type { Glass } from './screen';
import { BEAT, type Sound } from './sound';

/**
 * Three hostages, you and a zucchini on a tank. The tank is as it was in 1999: a hull
 * with a hatch and no gun, because he never made one.
 */
const FLOOR = -248;
const TOP = -152;
/** Where they jump, on the nose, and up. */
const [JUMP_X, NOSE_X, NOSE_Y] = [-206, -118, -176];
const LANE = 2950;
/** The gun is as long as this many zucchinis. */
const GUN = 2.7;

/** What someone is doing until a time, and where they are by then. */
type Step = readonly [until: number, does: 'run' | 'hop' | 'slip' | 'stand', x: number, y: number];
const up = (from: number, x: number): Step[] => [
  [from, 'run', JUMP_X, FLOOR],
  [from + 0.5, 'hop', NOSE_X, NOSE_Y],
  [from + 0.5 + (x - NOSE_X) / 230, 'run', x, TOP],
];
/** In the order of their numbers. You are the last one. */
const parts: readonly (readonly Step[])[] = [
  up(1.2, 76),
  [
    [2.6, 'run', JUMP_X, FLOOR],
    [3, 'hop', -164, -206],
    [3.7, 'slip', -176, FLOOR],
    [4.1, 'run', JUMP_X - 14, FLOOR],
    [4.5, 'hop', -146, -186],
    [4.75, 'stand', -146, -188],
    [5.4, 'slip', -180, FLOOR],
    [5.9, 'run', JUMP_X - 40, FLOOR],
    ...up(5.9, -2).slice(1),
  ],
  up(6.5, -44),
  up(1.9, 37),
];
const PLUG = 8.1;
/** Everything stands, plays and dances from here on. */
const DANCE = PLUG + 0.7;
/** From the gun, once everybody has seen it, to the dancers. */
const [LEAVE, CLOSE] = [PLUG + 1.4, PLUG + 3];
/** All four moves before anybody talks. */
export const PANEL = DANCE + 16 * BEAT;

export function makeFinale(
  crowd: Crowd,
  followers: Follower[],
  you: Player,
  sound: Sound,
  glass: Glass,
  hear: (x: number, z: number) => { loud: number; side: number }
) {
  const poses = parts.map(() => new Pose());
  const wanted = new Pose();
  const start = parts.map(() => ({ x: 0, y: 0, z: 0, yaw: 0 }));
  const eye = [0, 0, 0];
  const aim = [0, 0, 0];
  const phases = new Float32Array(parts.length);
  const spot = { x: 0, y: 0, z: 0, yaw: 0 };

  const place = (who: number, time: number, beat: number, lapse: number) => {
    const steps = parts[who];
    const from = start[who];
    let [begun, x, y, z] = [0, from.x, from.y, from.z];
    let k = 0;
    while (k < steps.length && time >= steps[k][0]) {
      [begun, , x, y] = steps[k++];
      z = LANE;
    }
    const step = steps[k];
    if (!step) {
      spot.x = x;
      spot.y = y;
      spot.z = z;
      spot.yaw = Math.PI;
      if (time < DANCE) {
        if (who === 1 && time < 7.2) moves.wave(wanted, time, who);
        else moves.idle(wanted, time, who);
      } else moves.dance(wanted, beat, who);
      return;
    }
    const [until, does, tx, ty] = step;
    // Nobody hurries before it is their turn.
    const long = k ? until - begun : Math.min(until, 1.1);
    const t = Math.min(1, Math.max(0, (time - (until - long)) / long));
    const rise = does === 'hop' ? Math.sin(t * Math.PI) * 26 : 0;
    const part = does === 'slip' ? t * t : t;
    spot.x = mix(x, tx, part);
    spot.y = mix(y, ty, part) + rise;
    // They go round the sandbags, not through them.
    spot.z = mix(z, LANE, k ? 1 : Math.max(0, t * 1.6 - 0.6));
    if (!k && t < 0.4 && z < 2840) spot.x = mix(x, tx, t);
    const dx = tx - x;
    const dz = k ? 0 : LANE - z;
    if (does !== 'slip' && does !== 'stand')
      spot.yaw = !k && t === 0 ? from.yaw : Math.atan2(dx, -dz);
    else spot.yaw = Math.PI / 2;
    if (does === 'hop') moves.jump(wanted, t < 0.5);
    else if (does === 'slip') moves.slip(wanted, time);
    else if (does === 'stand') moves.slip(wanted, time * 0.6);
    else if (t > 0) {
      phases[who] += lapse * 15;
      moves.run(wanted, phases[who], who);
    } else moves.idle(wanted, time, who);
  };

  const zucchini = (time: number, x: number, y: number) => {
    // Off his shoulder, down to the hull, and then it does what everybody hoped.
    const t = soft(clamp((time - PLUG + 0.5) / 0.5));
    const since = Math.max(0, time - PLUG - 0.12);
    const spring = since ? 1 - Math.exp(-since * 7) * Math.cos(since * 21) : 0;
    const long = 1 + (GUN - 1) * spring;
    crowd.lay(
      mix(x + 9, -54, t),
      mix(y + 52, -156, t),
      mix(LANE, LANE + 12, t),
      -1,
      mix(0.2, 0.36 + Math.sin(since * 21) * Math.exp(-since * 4) * 0.25, t),
      0,
      long,
      1 + spring * 1.5
    );
  };

  let last = 0;
  const passed = (time: number, moment: number) => last < moment && time >= moment;

  return {
    begin() {
      last = 0;
      for (const [i, s] of start.entries()) {
        const legs = followers[i]?.legs ?? you;
        s.x = legs.point[0];
        s.y = legs.eye[1] - TALL;
        s.z = legs.point[2];
        s.yaw = followers[i]?.yaw ?? you.yaw;
      }
      for (let k = 0; k < 3; k++) {
        eye[k] = you.eye[k];
        aim[k] = you.eye[k] + you.ahead[k] * 300;
      }
    },
    get muted() {
      return last < DANCE;
    },
    /** One moment of it: who is where, and what the camera sees. `aside` makes room for the panel. */
    show(
      time: number,
      lapse: number,
      beat: number,
      portrait: boolean,
      aside: number,
      calm: boolean
    ) {
      for (let who = 0; who < parts.length; who++) {
        place(who, time, beat, lapse);
        // The one with the zucchini has his hands full.
        if (who === 2 && time < PLUG) moves.hold(wanted, 0);
        poses[who].ease(wanted, calm ? 1 : Math.min(1, lapse * 16));
        crowd.stand(who, spot.x, spot.y, spot.z, spot.yaw, poses[who]);
        if (who !== 2) continue;
        if (time < PLUG - 0.5) crowd.hold(who, 0);
        else zucchini(time, spot.x, spot.y);
      }
      // Whoever skips ahead does not get all of the noise at once.
      if (time - last > 1) last = Math.min(time, PLUG + 0.2);
      const { loud, side } = hear(-150, LANE);
      for (const moment of [1.7, 2.4, 6.4, 7]) if (passed(time, moment)) sound.bump(0.5, side);
      for (const moment of [3, 4.5])
        if (passed(time, moment)) {
          sound.bump(0.7, side);
          sound.slide(0.8 + loud, side);
          sound.mumble(1, 0.7, side, 'oh');
        }
      if (passed(time, 3.4)) glass.log('Hostage 2 has missed the tank.');
      if (passed(time, 5.2)) glass.log('Hostage 2 has missed the tank again.');
      if (passed(time, PLUG)) sound.pop(0.7, 0);
      if (passed(time, PLUG + 0.5)) glass.log('The tank never had a gun. It fits.');
      last = time;

      // Up and over, to where the tank is seen from the side, and then to where they dance.
      const over = soft(Math.min(1, time / 1.7));
      // Without the ride: the gun first, then a cut to the dancers.
      const near = Math.min(1, Math.max(0, (time - LEAVE) / (CLOSE - LEAVE)));
      const close = calm ? aside : soft(near);
      const drift = calm ? 0 : Math.sin(Math.max(0, time - LEAVE) * 0.4) * 14 * close;
      const arc = Math.sin(over * Math.PI) * 150;
      // Upright there is only room for the nose of the tank, until somebody is on top of it.
      const top = portrait ? soft(clamp((time - 6.2) / 1.6)) : 1;
      const beside = mix(-172, portrait ? -98 : -150, top);
      look(
        you,
        mix(mix(eye[0], beside, over), 10 + drift, close),
        mix(mix(eye[1], -178, over) + arc, portrait ? -160 : -152, close),
        mix(mix(eye[2], 3150, over), portrait ? 3140 : 3066 + aside * 50, close),
        mix(mix(aim[0], portrait ? beside : -92, over), 14, close) + aside * (portrait ? 0 : 58),
        mix(mix(aim[1], -172, over), portrait ? -132 : -120, close) - aside * (portrait ? 96 : 0),
        mix(mix(aim[2], LANE, over), LANE, close)
      );
    },
  };
}
