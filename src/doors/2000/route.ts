/** The way from the tank to the bunker. Found once by a path finder, walked ever since. */
const corners = [
  [-60, -238, 2660],
  [70, -234, 2580],
  [312, -248, 2360],
  [330, -248, 2200],
  [408, -248, 2104],
  [472, -248, 1976],
  [472, -248, 1704],
  [424, -213, 1368],
  [392, -209, 1336],
  [376, -171, 1000],
  [200, -173, 824],
  [72, -190, 792],
  [-104, -216, 616],
  [-104, -224, 552],
  [-232, -248, 408],
  [-232, -248, 152],
  [-312, -234, 56],
  [-312, -232, -136],
  [-360, -237, -200],
  [-392, -239, -360],
  [-328, -232, -408],
  [-24, -196, -424],
  [440, -178, -888],
  [440, -242, -1448],
  [376, -248, -1544],
  [330, -248, -1900],
  [278, -248, -2000],
  [278, -248, -2120],
  [120, -246, -2180],
  [110, -246, -2290],
  [200, -246, -2400],
] as const;
/** You begin halfway, where the valley opens and you see the bunker for the first time. */
export const START = {
  at: [424, -140, -962] as [number, number, number],
  yaw: -0.12,
};
/** Units between two points on the way. */
const APART = 40;

export const way: { x: number; y: number; z: number }[] = [];
for (let i = 0; i + 1 < corners.length; i++) {
  const [a, b] = [corners[i], corners[i + 1]];
  const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / APART));
  for (let k = 0; k < steps; k++) {
    const t = k / steps;
    way.push({
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      z: a[2] + (b[2] - a[2]) * t,
    });
  }
}
/** The point of the way nearest to here, and how far off it is. The answer is reused. */
const spot = { at: 0, off: 0 };
export function nearest(x: number, z: number) {
  spot.off = Infinity;
  for (let i = 0; i < way.length; i++) {
    const off = Math.hypot(way[i].x - x, way[i].z - z);
    if (off < spot.off) [spot.off, spot.at] = [off, i];
  }
  return spot;
}

const answer = { way: 0, metres: 0, at: 0, off: 0 };
/** Which way to go from here, and how far it is. Reused too. */
export function ask(x: number, z: number, out: boolean) {
  const { at, off } = nearest(x, z);
  const end = out ? 0 : way.length - 1;
  // Look further ahead in the open than between the bunker's walls.
  const ahead = Math.max(0, (z < -1900 ? 2 : 6) - Math.floor(off / 60));
  const next = way[out ? Math.max(end, at - ahead) : Math.min(end, at + ahead)];
  answer.way = Math.atan2(next.x - x, z - next.z);
  answer.metres = Math.round((Math.abs(end - at) * APART + off) * 0.0254);
  answer.at = at;
  answer.off = off;
  return answer;
}
