import type { Material } from './materials';

export type Vec3 = [number, number, number];
export interface Place {
  at: Vec3;
  /** Which way it faces: 0 is north, −z, and it turns clockwise. */
  yaw: number;
}
export interface Tree {
  x: number;
  z: number;
  /** Where the trunk meets the ground. */
  foot: number;
  /** Bottom and top of the leaves. */
  crown: [number, number];
  radius: number;
}
export interface Part {
  material: Material;
  first: number;
  count: number;
}

export interface About {
  name: string;
  title: string[];
  low: Vec3;
  high: Vec3;
  /** Points at the sun he set in 1998. The baked light agrees with it. */
  sun: Vec3;
  parts: Part[];
  trees: Tree[];
  spawns: Place[];
  lights: (Place & { color: number[] })[];
  things: (Place & { kind: string })[];
}

export interface WorldMap extends About {
  /** x, y, z in eighths of a unit, then the material's number. */
  position: Int16Array;
  normal: Int8Array;
  texel: Int16Array;
  light: Uint16Array;
  index: Uint16Array;
  /** The baked light of every face on one sheet. */
  atlas: ImageBitmap;
  ground: Ground;
}

/** The ground seen from straight above. */
export interface Ground {
  /** One cell is this many units square. */
  cell: number;
  width: number;
  height: number;
  /** Two numbers a cell, row by row from `low`: how high it is, and 1 where grass can grow. */
  cells: Float32Array;
  /** How high the ground is here. Not the roofs or the trees. */
  at(x: number, z: number): number;
}

const WALKABLE: Material[] = ['grass', 'cliff', 'sand'];
const CELL = 8;

/** A zipped file of ours: what it is about in JSON, then from `start` on the numbers. */
export async function open<About>(url: string, signal?: AbortSignal) {
  const { body } = await fetch(url, { signal });
  const buffer = await new Response(
    body!.pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer();
  const start = 4 + new DataView(buffer).getUint32(0, true);
  const words = new TextDecoder().decode(new Uint8Array(buffer, 4, start - 4));
  return { buffer, start, about: JSON.parse(words) as About };
}

type Unread = Omit<WorldMap, 'atlas' | 'ground'> & { atlas: Uint8Array<ArrayBuffer> };
/** Reads the picture of the light and measures the ground. */
export async function finish(numbers: Unread): Promise<WorldMap> {
  const map = {
    ...numbers,
    // It is data, not a picture: nothing may correct its colours.
    atlas: await createImageBitmap(new Blob([numbers.atlas], { type: 'image/webp' }), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    }),
  };
  return { ...map, ground: survey(map) };
}

type Listed = About & { arrays: Record<string, [number, number]> };
export async function loadMap(url: string, signal?: AbortSignal): Promise<WorldMap> {
  const { buffer, start, about } = await open<Listed>(url, signal);
  const span = (key: string) => {
    const [offset, bytes] = about.arrays[key];
    return [buffer, start + offset, bytes] as const;
  };
  const shorts = (key: string) => {
    const [from, offset, bytes] = span(key);
    return new Uint16Array(from, offset, bytes / 2);
  };
  const signed = (key: string) => {
    const [from, offset, bytes] = span(key);
    return new Int16Array(from, offset, bytes / 2);
  };
  return finish({
    ...about,
    position: signed('position'),
    normal: new Int8Array(...span('normal')),
    texel: signed('texel'),
    light: shorts('light'),
    index: shorts('index'),
    atlas: new Uint8Array(...span('atlas')),
  });
}

/** Measures the ground. Also for looks that shape their own. */
export function survey({
  parts,
  position,
  index,
  low,
  high,
}: Pick<WorldMap, 'parts' | 'position' | 'low' | 'high'> & {
  index: Uint16Array | Uint32Array;
}): Ground {
  const width = Math.ceil((high[0] - low[0]) / CELL);
  const height = Math.ceil((high[2] - low[2]) / CELL);
  const top = new Float32Array(width * height).fill(-Infinity);
  const green = new Uint8Array(width * height);

  /** Calls back with the height of a triangle at every cell whose middle it covers. */
  const cover = (first: number, visit: (cell: number, y: number) => void) => {
    const [a, b, c] = [0, 1, 2].map(k => index[first + k] * 4);
    const [ax, ay, az] = [position[a] / 8, position[a + 1] / 8, position[a + 2] / 8];
    const [bx, by, bz] = [position[b] / 8, position[b + 1] / 8, position[b + 2] / 8];
    const [cx, cy, cz] = [position[c] / 8, position[c + 1] / 8, position[c + 2] / 8];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    // Seen from above, only what faces up has an area with this sign.
    if (area >= -0.01) return;
    const col = (x: number) => (x - low[0]) / CELL - 0.5;
    const row = (z: number) => (z - low[2]) / CELL - 0.5;
    const right = Math.min(width - 1, Math.floor(col(Math.max(ax, bx, cx))));
    const bottom = Math.min(height - 1, Math.floor(row(Math.max(az, bz, cz))));
    for (let j = Math.max(0, Math.ceil(row(Math.min(az, bz, cz)))); j <= bottom; j++)
      for (let i = Math.max(0, Math.ceil(col(Math.min(ax, bx, cx)))); i <= right; i++) {
        const x = low[0] + (i + 0.5) * CELL;
        const z = low[2] + (j + 0.5) * CELL;
        const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue;
        visit(j * width + i, ay + (by - ay) * v + (cy - ay) * w);
      }
  };
  for (const { material, first, count } of parts) {
    if (!WALKABLE.includes(material)) continue;
    for (let i = first; i < first + count; i += 3)
      cover(i, (cell, y) => {
        if (y <= top[cell]) return;
        top[cell] = y;
        green[cell] = Number(material === 'grass');
      });
  }

  const cells = new Float32Array(width * height * 2);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const cell = j * width + i;
      cells[cell * 2] = Number.isFinite(top[cell]) ? top[cell] : low[1];
      let grows = green[cell];
      // A blade on the very edge of a ledge would stand in the air.
      for (let k = 0; k < 9 && grows; k++) {
        const [x, z] = [i - 1 + (k % 3), j - 1 + Math.floor(k / 3)];
        const beside = x < 0 || z < 0 || x >= width || z >= height ? -Infinity : top[z * width + x];
        if (Math.abs(beside - top[cell]) > 14) grows = 0;
      }
      cells[cell * 2 + 1] = grows;
    }

  const at = (x: number, z: number) => {
    const i = Math.min(width - 1, Math.max(0, Math.floor((x - low[0]) / CELL)));
    const j = Math.min(height - 1, Math.max(0, Math.floor((z - low[2]) / CELL)));
    return cells[(j * width + i) * 2];
  };
  return { cell: CELL, width, height, cells, at };
}
