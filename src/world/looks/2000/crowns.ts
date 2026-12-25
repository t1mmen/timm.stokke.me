import type { Kit, Layer } from '../../look';
import { treetop } from '../1998/paint';

/** Trees the cheap way: a picture of leaves on a few panes stuck through each other. */
export function crowns(kit: Kit, panes: number, fragment: string): Layer {
  const { trees } = kit.map;
  const corners: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < panes; i++) {
    const turn = (i / panes) * Math.PI;
    const first = corners.length / 3;
    for (let k = 0; k < 4; k++) corners.push(k & 1 ? 1 : -1, k & 2 ? 1 : -1, turn);
    index.push(first, first + 1, first + 3, first, first + 3, first + 2);
  }
  return {
    attributes: {
      aCorner: { data: new Float32Array(corners), size: 3 },
      aTree: {
        data: new Float32Array(
          trees.flatMap(({ x, z, crown, radius }) => [x, (crown[0] + crown[1]) / 2, z, radius])
        ),
        size: 4,
        each: 1,
      },
    },
    index: new Uint16Array(index),
    both: true,
    textures: { uTreetop: kit.texture({ from: treetop(), mips: true, clamp: true }) },
    vertex: /* glsl */ `
in vec3 aCorner;
in vec4 aTree;
out vec3 vAt, vMiddle;
out vec2 vUv;
void main() {
  float turn = aCorner.z + aTree.x;
  vec2 across = vec2(cos(turn), sin(turn));
  float size = aTree.w * (1.55 + 0.2 * hash(aTree.xz));
  vMiddle = aTree.xyz + vec3(0, 8, 0);
  vAt = vMiddle + vec3(across.x, 0, across.y) * aCorner.x * size + vec3(0, aCorner.y * size, 0);
  vAt += wind(vAt) * (1.0 + aCorner.y) * 2.5;
  vUv = vec2(aCorner.x, -aCorner.y) * 0.5 + 0.5;
  gl_Position = uViewProjection * vec4(vAt, 1.0);
}`,
    fragment: `uniform sampler2D uTreetop;\nin vec3 vAt, vMiddle;\nin vec2 vUv;\n${fragment}`,
  };
}
