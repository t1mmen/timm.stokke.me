import type { Kit, Layer } from '../../look';
import { cube } from '../cube';

/** Size and middle of each box, and what it is made of: 0 dark metal, 1 bright metal, 2 paint. */
type Box = [number, number, number, number, number, number, number];
const gun: Box[] = [
  [34, 4, 3, 0, 2, 0, 0],
  [20, 2, 2, 24, 3, 0, 1],
  [3, 9, 3, -8, -4, 0, 0],
  [3, 7, 2, 3, -3, 0, 1],
  [12, 6, 2.5, -20, 0, 0, 2],
  [8, 2, 2, 0, 5.5, 0, 0],
];
const ammo: Box[] = [
  [18, 11, 11, 0, -4, 0, 2],
  [19, 2, 12, 0, 2, 0, 0],
  [19, 1.5, 11.5, 0, -6, 0, 1],
  [6, 2, 2, 0, 4, 0, 1],
];

/** His weapons and boxes, turning where he put them. */
export function things({ map, calm }: Kit, fragment: string): Layer[] {
  return [gun, ammo].map((boxes, i) => {
    const spots = map.things.filter(({ kind }) => kind.startsWith('weapon') !== Boolean(i));
    const { corners, sides, index } = cube();
    const parts = boxes.flatMap(([w, h, d, x, y, z, made]) =>
      corners.flatMap(([a, b, c]) => [x + (a * w) / 2, y + (b * h) / 2, z + (c * d) / 2, made])
    );
    return {
      attributes: {
        aPart: { data: new Float32Array(parts), size: 4 },
        aSide: { data: new Float32Array(boxes.flatMap(() => sides.flat())), size: 3 },
        aSpot: {
          data: new Float32Array(spots.flatMap(({ at }, k) => [...at, k])),
          size: 4,
          each: 1,
        },
      },
      index: new Uint16Array(boxes.flatMap((_, n) => index.map(i => n * 24 + i))),
      vertex: /* glsl */ `
in vec4 aPart, aSpot;
in vec3 aSide;
out vec3 vSide, vAt;
flat out int vMade;
void main() {
  float turn = uTime * ${calm ? '0.3' : '1.75'} + aSpot.w;
  mat3 spin = mat3(cos(turn), 0, sin(turn), 0, 1, 0, -sin(turn), 0, cos(turn));
  vSide = spin * aSide;
  vAt = aSpot.xyz + vec3(0, 6, 0) + spin * aPart.xyz;
  vMade = int(aPart.w);
  gl_Position = uViewProjection * vec4(vAt, 1.0);
}`,
      fragment: `in vec3 vSide, vAt;\nflat in int vMade;\n${fragment}`,
    };
  });
}
