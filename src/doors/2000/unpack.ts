import { loadMap, type WorldMap } from '../../world/map';
import { materials, type Material } from '../../world/materials';
import desert from './desert.bin?url';

interface Packed {
  parts: { material: Material; first: number; count: number }[];
  /** Faces in every part. */
  faces: number[];
  spans: number[];
  width: number;
  height: number;
}

/** Undo pack.mjs, and hand the world the file it knows how to read. */
export async function loadDesert(signal: AbortSignal): Promise<WorldMap> {
  const { body } = await fetch(desert, { signal });
  const bytes = new Uint8Array(
    await new Response(body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  );
  let from = 4 + new DataView(bytes.buffer).getUint32(0, true);
  const { faces, spans, width, height, ...about } = JSON.parse(
    new TextDecoder().decode(bytes.subarray(4, from))
  ) as Packed;
  const [size, facing, patch, spots, texels, atlas] = spans.map(length =>
    bytes.subarray(from, (from += length))
  );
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

  const encoder = new TextEncoder();
  const list = Object.entries({ position, normal, texel, light, index, atlas });
  let offset = 0;
  const arrays: Record<string, [number, number]> = {};
  for (const [key, { byteLength }] of list) {
    arrays[key] = [offset, byteLength];
    offset += Math.ceil(byteLength / 4) * 4;
  }
  const words = encoder.encode(JSON.stringify({ ...about, arrays }));
  const start = 4 + Math.ceil(words.length / 4) * 4;
  const file = new Uint8Array(start + offset).fill(32, 0, start);
  new DataView(file.buffer).setUint32(0, start - 4, true);
  file.set(words, 4);
  for (const [key, { buffer, byteOffset, byteLength }] of list)
    file.set(new Uint8Array(buffer, byteOffset, byteLength), start + arrays[key][0]);
  const zipped = new Response(new Blob([file]).stream().pipeThrough(new CompressionStream('gzip')));
  const url = URL.createObjectURL(await zipped.blob());
  try {
    return await loadMap(url, signal);
  } finally {
    URL.revokeObjectURL(url);
  }
}
