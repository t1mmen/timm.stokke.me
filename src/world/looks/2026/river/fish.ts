import type { Frame, Kit, Layer } from '../../../look';
import { LOW, river } from './course';
import type { Ripples } from './ripples';

/** Homes: the lake, the pool under the fall, and the bend before the lookout. */
// prettier-ignore
const homes = [[1430, 850], [1480, 930], [380, -725], [820, -560]];

interface Fish {
  x: number;
  z: number;
  turn: number;
  speed: number;
  /** Its own way of doing the same thing. */
  odd: number;
  home: number[];
}

/** They hang in the stream until you wade in. */
export function fish({ calm, small }: Kit, ripples: Ripples): Layer {
  const count = small ? 10 : 22;
  const map = river();
  const school: Fish[] = Array.from({ length: count }, (_, i) => {
    const home = homes[i % 5 === 4 ? 3 : i % 5 === 3 ? 2 : i % 2];
    return {
      x: home[0] + Math.random() * 60 - 30,
      z: home[1] + Math.random() * 60 - 30,
      turn: Math.random() * 6.28,
      speed: 20,
      odd: Math.random(),
      home,
    };
  });
  const places = new Float32Array(count * 4);
  let rise = 4;

  const swim = ({ time, lapse, eye }: Frame) => {
    for (let i = 0; i < count; i++) {
      const one = school[i];
      const [away, over] = [one.x - eye[0], one.z - eye[2]];
      const near = Math.hypot(away, over);
      const scared = near < 95 && eye[1] < LOW + 70;
      // Dawdling, and now and then a few quick strokes.
      const pulse = Math.max(0, Math.sin(time * (0.5 + one.odd * 0.5) + one.odd * 40) - 0.6) * 90;
      const want = scared ? 290 : (14 + pulse) * (calm ? 0.5 : 1);
      one.speed += (want - one.speed) * Math.min(1, lapse * (scared ? 9 : 1.6));
      let [dx, dz] = [Math.sin(one.turn), -Math.cos(one.turn)];
      const wander = Math.sin(time * 0.43 + one.odd * 77) + Math.sin(time * 0.91 + one.odd * 31);
      const sway = wander * 0.35;
      dx += Math.cos(one.turn) * sway;
      dz += Math.sin(one.turn) * sway;
      if (scared) {
        dx += (away / near) * 3;
        dz += (over / near) * 3;
      } else {
        dx += (one.home[0] - one.x) * 0.004;
        dz += (one.home[1] - one.z) * 0.004;
      }
      // Back to deep water before the bank comes.
      const edge = map.edge(one.x, one.z);
      if (edge > -26) {
        const hard = (edge + 26) * 0.22;
        dx += (map.edge(one.x - 8, one.z) - map.edge(one.x + 8, one.z)) * 0.06 * hard;
        dz += (map.edge(one.x, one.z - 8) - map.edge(one.x, one.z + 8)) * 0.06 * hard;
      }
      const gap = Math.atan2(dx, -dz) - one.turn;
      const bend = Math.atan2(Math.sin(gap), Math.cos(gap));
      one.turn += bend * Math.min(1, lapse * (scared ? 10 : 2.2));
      const [x, z] = [
        one.x + Math.sin(one.turn) * one.speed * lapse,
        one.z - Math.cos(one.turn) * one.speed * lapse,
      ];
      if (map.edge(x, z) < -17) [one.x, one.z] = [x, z];
      else one.turn += lapse * 6;
      places[i * 4] = one.x;
      places[i * 4 + 1] = one.z;
      places[i * 4 + 2] = one.turn;
      // Fast fish beat faster. Adding it up here keeps the tail from jumping.
      places[i * 4 + 3] = (places[i * 4 + 3] + lapse * (5 + one.speed * 0.11)) % 6283.1853;
    }
    rise -= lapse;
    if (rise < 0) {
      rise = 3 + Math.random() * 5;
      const one = school[Math.floor(Math.random() * count)];
      ripples.press(one.x, one.z, 9, -5);
    }
    return true;
  };

  // Seven rings from nose to tail, four corners each, and a fin at the end.
  const rings = [
    [0.5, 0.02, 0.02], [0.36, 0.055, 0.1], [0.16, 0.075, 0.145], [-0.06, 0.065, 0.13], [-0.25, 0.035, 0.075], [-0.36, 0.016, 0.035], [-0.52, 0.004, 0.13],
  ]; // prettier-ignore
  const corners: number[] = [];
  const at = (r: number, k: number) => {
    const [along, wide, high] = rings[r];
    return [[wide, 0], [0, high], [-wide, 0], [0, -high]][k % 4].concat(along); // prettier-ignore
  };
  for (let r = 0; r < rings.length - 1; r++)
    for (let k = 0; k < 4; k++)
      corners.push(
        ...at(r, k), ...at(r, k + 1), ...at(r + 1, k),
        ...at(r + 1, k), ...at(r, k + 1), ...at(r + 1, k + 1),
      ); // prettier-ignore

  return {
    both: true,
    attributes: { aFish: { data: new Float32Array(corners), size: 3 } },
    instances: count,
    values: { uFish: places },
    when: swim,
    vertex: /* glsl */ `
in vec3 aFish;
uniform vec4 uFish[${count}];
out vec3 vPoint, vSide;
out float vBack;
void main() {
  vec4 one = uFish[gl_InstanceID];
  float size = 15.0 + 9.0 * hash(vec2(float(gl_InstanceID), 3.0));
  vec3 p = aFish * size;
  p.x += sin(one.w + aFish.z * 5.0) * (0.5 - aFish.z) * (0.5 - aFish.z) * size * 0.11;
  float c = cos(one.z), s = sin(one.z);
  vSide = vec3(c, 0, s) * sign(aFish.x + 0.0001);
  vBack = aFish.y;
  float bed = ground(one.xy).x;
  vPoint = vec3(one.x + c * p.x + s * p.z, min(mix(bed, ${LOW}.0, 0.42), ${LOW}.0 - size * 0.24) + p.y, one.y + s * p.x - c * p.z);
  gl_Position = uViewProjection * vec4(vPoint, 1.0);
}`,
    fragment: /* glsl */ `
in vec3 vPoint, vSide;
in float vBack;
void main() {
  // Dark from above, like the bed; silver from the side, when it turns in the sun.
  vec3 color = mix(vec3(0.34, 0.36, 0.33), vec3(0.028, 0.034, 0.020), smoothstep(-0.02, 0.09, vBack));
  vec3 n = normalize(vSide + vec3(0, vBack * 6.0, 0));
  oColor = vec4(air(lit(color, vPoint, n), vPoint), 1.0);
}`,
  };
}
