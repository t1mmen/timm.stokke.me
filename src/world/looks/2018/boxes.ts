import type { Kit, Layer } from '../../look';

/** Trees will come later. Until then: a box on a box. One of them is still selected. */
export function boxes({ map }: Kit, fragment: string): Layer[] {
  const corners: number[] = [];
  const sides: number[] = [];
  const index: number[] = [];
  for (let side = 0; side < 6; side++) {
    const axis = side >> 1;
    const out = side & 1 ? 1 : -1;
    const first = corners.length / 3;
    for (let k = 0; k < 4; k++) {
      const spot = [0, 0, 0];
      spot[axis] = out;
      spot[(axis + 1) % 3] = (k & 1 ? 1 : -1) * out;
      spot[(axis + 2) % 3] = k & 2 ? 1 : -1;
      corners.push(...spot);
      sides.push(...[0, 1, 2].map(n => (n === axis ? out : 0)));
    }
    index.push(first, first + 1, first + 3, first, first + 3, first + 2);
  }
  const middle = map.trees.flatMap(({ x, z, foot, crown }) => [
    ...[x, (crown[0] + crown[1]) / 2, z],
    ...[x, (foot + crown[0]) / 2, z],
  ]);
  const size = map.trees.flatMap(({ radius, foot, crown }) => [
    ...[radius, (crown[1] - crown[0]) / 2, radius],
    ...[10, (crown[0] - foot) / 2, 10],
  ]);
  const chosen = map.trees.reduce((best, tree) =>
    Math.hypot(tree.x - 715, tree.z - 490) < Math.hypot(best.x - 715, best.z - 490) ? tree : best
  );
  const edges: number[] = [];
  for (let axis = 0; axis < 3; axis++)
    for (let k = 0; k < 4; k++)
      for (const end of [-1, 1]) {
        const spot = [0, 0, 0];
        spot[axis] = end;
        spot[(axis + 1) % 3] = k & 1 ? 1 : -1;
        spot[(axis + 2) % 3] = k & 2 ? 1 : -1;
        edges.push(...spot);
      }
  const around = `vec3(${[chosen.x, (chosen.crown[0] + chosen.crown[1]) / 2, chosen.z].map(n => n.toFixed(1)).join()})`;
  const reach = `vec3(${[chosen.radius, (chosen.crown[1] - chosen.crown[0]) / 2, chosen.radius].map(n => (n + 1).toFixed(1)).join()})`;
  const blue = 'void main() { oColor = vec4(0, 0, 0.933, 1); }';
  return [
    {
      attributes: {
        aCorner: { data: new Float32Array(corners), size: 3 },
        aSide: { data: new Float32Array(sides), size: 3 },
        aMiddle: { data: new Float32Array(middle), size: 3, each: 1 },
        aSize: { data: new Float32Array(size), size: 3, each: 1 },
      },
      index: new Uint16Array(index),
      vertex: /* glsl */ `
in vec3 aCorner, aSide, aMiddle, aSize;
out vec3 vAt;
flat out vec3 vSide;
void main() {
  vSide = aSide;
  vAt = aMiddle + aCorner * aSize;
  gl_Position = uViewProjection * vec4(vAt, 1.0);
}`,
      fragment: `in vec3 vAt;\nflat in vec3 vSide;\n${fragment}`,
    },
    {
      mode: 'lines',
      attributes: { aCorner: { data: new Float32Array(edges), size: 3 } },
      vertex: `in vec3 aCorner;\nvoid main() { gl_Position = uViewProjection * vec4(${around} + aCorner * ${reach}, 1.0); }`,
      fragment: blue,
    },
    {
      // The little squares you would drag it by.
      mode: 'points',
      attributes: { aCorner: { data: new Float32Array(edges), size: 3 } },
      vertex: `in vec3 aCorner;\nvoid main() { gl_Position = uViewProjection * vec4(${around} + aCorner * ${reach}, 1.0); gl_PointSize = max(5.0, uSize.y * 0.009); }`,
      fragment: blue,
    },
  ];
}
