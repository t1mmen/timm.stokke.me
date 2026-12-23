/** The camera: through the canyon, and in front of the page before and after. */
import { FIRST_WALL, wallAt } from './canyon';
import { WALLS } from './cut';
import { smooth } from '../../lib/math';
import type { Room3d, View } from './levels';
import { identity, mat, shift, times, turn, type Mat } from './matrix';
import { EDGE, EYE, FRUIT, PICTURE, frameAt, half } from './path';

/** What the stylesheet does with a `View`, for looking at the same things in the canyon. */
export function facing(out: Mat, v: View, room: Room3d) {
  identity(out);
  shift(out, 0, 0, -v.back);
  turn(out, 0, v.pitch);
  turn(out, 1, v.yaw);
  turn(out, 2, v.roll);
  for (let r = 0; r < 4; r++) out[8 + r] += out[r] * v.sx + out[4 + r] * v.sy;
  return shift(out, room.W / 2 - v.x, -v.y, -v.z);
}

const here = mat();
const ahead = mat();
const back = mat();
const sight = mat();
/** The eye at `s`, leaning to `mx`, `my`. `push` goes on past the end, and `low` that much down. */
export function riding(
  out: Mat,
  s: number,
  mx: number,
  my: number,
  bank: number,
  rush: number,
  clock: number,
  room: Room3d,
  push: number,
  low: number
) {
  frameAt(here, s);
  frameAt(ahead, s + 380);
  const arrived = 1 - smooth(15200, 15700, s);
  const reach = Math.min(170, half(s) * 0.5) * Math.max(0.55, room.u) * arrived;
  // Head down, here it comes.
  const duck = Math.exp(-(((s - FRUIT + 210) / 260) ** 2));
  shift(
    here,
    mx * reach + Math.sin(clock / 47) * rush * 1.6,
    my * 70 * arrived + duck * 130 + Math.sin(clock / 39) * rush * 1.6 + low,
    -push
  );
  identity(out);
  shift(out, 0, 0, EYE);
  turn(out, 2, (mx * 9 + bank) * arrived);
  turn(out, 0, (-my * 5 + duck * 13) * arrived);
  // A narrow screen sees little to the sides, so there it looks at what comes, not along the way.
  const narrow = smooth(1, 0.6, room.u);
  frameAt(sight, Math.min(PICTURE, s + 2200));
  let [aside, far] = [0, 0];
  for (let k = 0; k < 3; k++) {
    const to = sight[12 + k] - here[12 + k];
    aside += to * ahead[k];
    far -= to * ahead[8 + k];
  }
  const aim = ((Math.atan2(aside, far) * 180) / Math.PI) * narrow;
  turn(out, 1, mx * 8 * arrived + aim);
  // Turned the other way round, which for axes is the same as undone.
  identity(back);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) back[c * 4 + r] = ahead[r * 4 + c];
  times(out, out, back);
  return shift(out, -here[12], -here[13], -here[14]);
}

/** How fast it flies by itself, in units a second. */
export function pace(s: number) {
  const slot = smooth(6200, 6900, s) * (1 - smooth(8400, 9000, s));
  const dive = smooth(EDGE - 150, EDGE + 700, s) * (1 - smooth(12600, 14200, s));
  const start = smooth(-200, 900, s);
  return 130 + 330 * start + 200 * slot + 640 * dive - 230 * smooth(14300, 15700, s);
}

/** The straight hall that the canyon used to be. `away` is how far it still has to come. */
export function buildHall(hall: Mat[], away: number) {
  for (let i = 0; i < WALLS; i++) {
    identity(hall[i]);
    hall[i][14] = 330 - (wallAt(i) - FIRST_WALL) * 0.62 - away * (1 + i * 0.03);
  }
}
