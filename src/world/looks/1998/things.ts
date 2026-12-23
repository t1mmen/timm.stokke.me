import type { Kit, Layer } from '../../look';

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
    const [corners, normals, index] = [[] as number[], [] as number[], [] as number[]];
    for (const [w, h, d, x, y, z, made] of boxes)
      for (let side = 0; side < 6; side++) {
        const axis = side >> 1;
        const out = side & 1 ? 1 : -1;
        const first = corners.length / 4;
        for (let k = 0; k < 4; k++) {
          const spot = [0, 0, 0];
          spot[axis] = out;
          spot[(axis + 1) % 3] = (k & 1 ? 1 : -1) * out;
          spot[(axis + 2) % 3] = k & 2 ? 1 : -1;
          corners.push(x + (spot[0] * w) / 2, y + (spot[1] * h) / 2, z + (spot[2] * d) / 2, made);
          normals.push(
            Number(axis === 0) * out,
            Number(axis === 1) * out,
            Number(axis === 2) * out
          );
        }
        index.push(first, first + 1, first + 3, first, first + 3, first + 2);
      }
    return {
      attributes: {
        aPart: { data: new Float32Array(corners), size: 4 },
        aSide: { data: new Float32Array(normals), size: 3 },
        aSpot: {
          data: new Float32Array(spots.flatMap(({ at }, k) => [...at, k])),
          size: 4,
          each: 1,
        },
      },
      index: new Uint16Array(index),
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
