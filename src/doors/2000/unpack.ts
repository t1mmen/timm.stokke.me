import { finish, open, type About, type WorldMap } from '../../world/map';
import { materials } from '../../world/materials';
import desert from './desert.bin?url';

interface Packed extends About {
  /** Faces in every part. */
  faces: number[];
  spans: number[];
  width: number;
  height: number;
}

/** Undo pack.mjs. */
export async function loadDesert(signal: AbortSignal): Promise<WorldMap> {
  const file = await open<Packed>(desert, signal);
  const { faces, spans, width, height, ...about } = file.about;
  let from = file.start;
  const [size, facing, patch, spots, texels, atlas] = spans.map(length => {
    const part = new Uint8Array(file.buffer, from, length);
    from += length;
    return part;
  });
  const gather = (packed: Uint8Array, stride: number) => {
    const n = packed.length / stride / 2;
    const out = new Int16Array(n * stride);
    for (let k = 0; k < stride; k++)
      for (let i = 0, sum = 0; i < n; i++) {
        sum += packed[k * n * 2 + i] | (packed[k * n * 2 + n + i] << 8);
        out[i * stride + k] = sum;
      }
    return out;
  };
  const normals = gather(facing, 3);
  const shifts = gather(patch, 2);
  const points = gather(spots, 3);
  const texel = gather(texels, 2);

  const corners = texel.length / 2;
  const position = new Int16Array(corners * 4);
  const normal = new Int8Array(corners * 4);
  const light = new Uint16Array(corners * 2);
  const index = new Uint16Array(about.parts.reduce((sum, { count }) => sum + count, 0));
  let [face, v, i] = [0, 0, 0];
  about.parts.forEach(({ material }, part) => {
    const id = materials.indexOf(material);
    for (const end = face + faces[part]; face < end; face++) {
      const first = v;
      for (; v < first + size[face]; v++) {
        for (let k = 0; k < 3; k++) {
          position[v * 4 + k] = points[v * 3 + k];
          normal[v * 4 + k] = normals[face * 3 + k];
        }
        position[v * 4 + 3] = id;
        for (let k = 0; k < 2; k++) {
          const shift = shifts[face * 2 + k];
          const at = shift === -32768 ? 0.5 : texel[v * 2 + k] / 256 + shift / 16;
          light[v * 2 + k] = Math.round((at / (k ? height : width)) * 65535);
        }
        if (v < first + 2) continue;
        index.set([first, v, v - 1], i);
        i += 3;
      }
    }
  });

  return finish({ ...about, position, normal, texel, light, index, atlas });
}
