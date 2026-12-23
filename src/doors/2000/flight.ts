import type { Player } from '../../world/player';

/** Who you are looking for, where they have to go, and where you are. A shot each. */
const ROOM = 3.1;
const TANK = 2.7;
const DOWN = 2.4;
export const FLIGHT = ROOM + TANK + DOWN;
export const shot = (time: number) => (time < ROOM ? 0 : time < ROOM + TANK ? 1 : 2);

const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const mix = (a: number, b: number, part: number) => a + (b - a) * part;

/** Put the camera here, looking there. */
export function look(
  { eye, ahead }: Player,
  x: number,
  y: number,
  z: number,
  tx: number,
  ty: number,
  tz: number
) {
  eye[0] = x;
  eye[1] = y;
  eye[2] = z;
  const [dx, dy, dz] = [tx - x, ty - y, tz - z];
  const far = Math.hypot(dx, dy, dz);
  ahead[0] = dx / far;
  ahead[1] = dy / far;
  ahead[2] = dz / far;
}

/** Three pictures, the last one ending in your own eyes. */
export function fly(you: Player, time: number, portrait: boolean) {
  const which = shot(time);
  if (which === 0) {
    const t = time / ROOM;
    // Upright there is only room for one at a time.
    if (portrait) {
      const pan = smooth(clamp((t - 0.12) / 0.76));
      return look(you, 215, -194, -2312, mix(318, 146, pan), -206, -2450);
    }
    return look(you, 229, -192, -2306 - t * 12, 231, -207, -2470);
  }
  if (which === 1) {
    const t = (time - ROOM) / TANK;
    return look(
      you,
      -290 - t * 34,
      -172 + t * 26,
      3080 - t * 8,
      portrait ? 10 : 20,
      -150,
      portrait ? 2880 : 2820
    );
  }
  const t = smooth(clamp((time - ROOM - TANK) / DOWN));
  const [ex, ey, ez] = you.eye;
  const [ax, ay, az] = you.ahead;
  const above = 1 - t;
  look(
    you,
    ex - above * 20,
    ey + above * 190,
    ez + above * 260,
    ex + ax * 900,
    ey + ay * 900 + above * 40,
    ez + az * 900
  );
}
