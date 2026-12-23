import type { Kit, Layer } from '../../look';

/** A perfectly round treetop on every trunk. The fragment gets vAt, vNormal and vMiddle. */
export function balls({ map }: Kit, size: number, fragment: string): Layer {
  const [across, down] = [40, 20];
  const corners: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      const [turn, tilt] = [(i / across) * Math.PI * 2, (j / down) * Math.PI];
      corners.push(
        Math.cos(turn) * Math.sin(tilt),
        Math.cos(tilt),
        Math.sin(turn) * Math.sin(tilt)
      );
      const at = j * (across + 1) + i;
      if (i < across && j < down)
        index.push(at, at + 1, at + across + 1, at + 1, at + across + 2, at + across + 1);
    }
  return {
    attributes: {
      aCorner: { data: new Float32Array(corners), size: 3 },
      aTree: { data: spheres(map, size), size: 4, each: 1 },
    },
    index: new Uint16Array(index),
    casts: true,
    vertex: /* glsl */ `
in vec3 aCorner;
in vec4 aTree;
out vec3 vAt, vNormal;
flat out vec4 vMiddle;
void main() {
  vNormal = aCorner;
  vMiddle = aTree;
  vAt = aTree.xyz + aCorner * aTree.w;
  gl_Position = uViewProjection * vec4(vAt, 1.0);
}`,
    fragment: `in vec3 vAt, vNormal;\nflat in vec4 vMiddle;\n${fragment}`,
  };
}

/** Middle and radius of every treetop. */
export const spheres = (map: Kit['map'], size: number) =>
  new Float32Array(
    map.trees.flatMap(({ x, z, crown, radius }) => [
      x,
      (crown[0] + crown[1]) / 2 + (size - 1) * 30,
      z,
      radius * size,
    ])
  );
