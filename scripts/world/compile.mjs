/**
 * Turns Quake 2 and Half-Life levels into src/assets/world/<name>.bin.
 *
 *   node scripts/world/compile.mjs path/to/jungle1.bsp path/to/cs_desert.bsp
 *
 * Only Timm's geometry, baked light and entities go in. The levels themselves and
 * every texture stay out: a texture's name only decides what a surface is made of.
 *
 * The file is gzip over: a length, that many bytes of JSON, then the arrays the JSON lists.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { materials } from '../../src/world/materials.ts';

/** First match wins. */
const meanings = [
  [/sky|snow$/, 'sky'],
  [/grass1_7/, 'grass'],
  [/grass1_2/, 'leaves'],
  [/grass1_8/, 'trunk'],
  [/temp1/, 'roof'],
  [/brick1|wood|dsk|dr1/, 'planks'],
  [/lma/, 'beam'],
  [/out_snb|rope/, 'cloth'],
  [/snd|sand/, 'sand'],
  [/rock|out_rk/, 'cliff'],
  [/grate/, 'grate'],
  [/brdly|tank/, 'tank'],
  [/crate|tnt|ammo/, 'crate'],
  [/poster|picture/, 'paper'],
  [/generic|vent|babtech|black|white/, 'metal'],
  [/crete|wall|pad|pave|con1b/, 'concrete'],
];
const meaning = name => meanings.find(([pattern]) => pattern.test(name))?.[1] ?? 'stone';

const QUAKE = {
  lumps: 8,
  entities: 0,
  planes: 1,
  vertices: 2,
  info: 5,
  faces: 6,
  light: 7,
  edges: 11,
  loops: 12,
  models: 13,
  model: [48, 40],
};
const HALF_LIFE = {
  lumps: 4,
  entities: 0,
  planes: 1,
  textures: 2,
  vertices: 3,
  info: 6,
  faces: 7,
  light: 8,
  edges: 12,
  loops: 13,
  models: 14,
  model: [64, 56],
};

const ATLAS = 1024;
const SKY = 0x4;
const NOT_DRAWN = 0x80;
/** Quake stands on its side: up is z. */
const upright = ([x, y, z]) => [x, z, -y];

function read(file) {
  const data = new DataView(file.buffer, file.byteOffset, file.length);
  const quake = file.toString('latin1', 0, 4) === 'IBSP';
  const at = quake ? QUAKE : HALF_LIFE;
  const lump = i => [0, 4].map(k => data.getInt32(at.lumps + i * 8 + k, true));
  const start = Object.fromEntries(
    Object.keys(at)
      .filter(key => Number.isInteger(at[key]))
      .map(key => [key, lump(at[key])[0]])
  );
  const text = (from, length) => file.toString('latin1', from, from + length).split('\0')[0];
  const floats = (from, n) =>
    Array.from({ length: n }, (_, i) => data.getFloat32(from + i * 4, true));

  const entities = text(...lump(at.entities))
    .split('}')
    .map(block =>
      Object.fromEntries([...block.matchAll(/"([^"]*)"\s+"([^"]*)"/g)].map(m => [m[1], m[2]]))
    )
    .filter(entity => entity.classname);
  const point = entity => (entity.origin ?? '0 0 0').split(' ').map(Number);

  const infoSize = quake ? 76 : 40;
  const textureName = info => {
    if (quake) return text(start.info + info * 76 + 40, 32).toLowerCase();
    const miptex = data.getUint32(start.info + info * 40 + 32, true);
    return text(
      start.textures + data.getInt32(start.textures + 4 + 4 * miptex, true),
      16
    ).toLowerCase();
  };

  const faces = [];
  const [modelSize, modelFaces] = at.model;
  for (let model = 0; model < lump(at.models)[1] / modelSize; model++) {
    const owner = entities.find(entity => entity.model === `*${model}`);
    if (/^trigger|ladder/.test(owner?.classname)) continue;
    const shift = owner ? point(owner) : [0, 0, 0];
    const from = start.models + model * modelSize + modelFaces;
    const first = data.getInt32(from, true);
    for (let f = first; f < first + data.getInt32(from + 4, true); f++) {
      const face = start.faces + f * 20;
      const info = data.getUint16(face + 10, true);
      const name = textureName(info);
      if (/clip|trigger|origin/.test(name)) continue;
      const flags = quake ? data.getInt32(start.info + info * 76 + 32, true) : 0;
      const loop = data.getInt32(face + 4, true);
      const points = Array.from({ length: data.getUint16(face + 8, true) }, (_, i) => {
        const edge = data.getInt32(start.loops + (loop + i) * 4, true);
        const vertex = data.getUint16(start.edges + Math.abs(edge) * 4 + (edge < 0 ? 2 : 0), true);
        return floats(start.vertices + vertex * 12, 3);
      });
      const axes = [0, 1].map(k => floats(start.info + info * infoSize + k * 16, 4));
      const texels = points.map(p =>
        axes.map(([x, y, z, w]) => x * p[0] + y * p[1] + z * p[2] + w)
      );
      const low = [0, 1].map(k => Math.floor(Math.min(...texels.map(t => t[k])) / 16));
      const size = [0, 1].map(k => Math.ceil(Math.max(...texels.map(t => t[k])) / 16) - low[k] + 1);
      const light = data.getInt32(face + 16, true);
      const side = data.getUint16(face + 2, true) ? -1 : 1;
      faces.push({
        material: flags & (SKY | NOT_DRAWN) ? 'sky' : meaning(name),
        points: points.map(p => upright(p.map((v, k) => v + shift[k]))),
        normal: upright(
          floats(start.planes + data.getUint16(face, true) * 20, 3).map(v => v * side)
        ),
        texels,
        low,
        size,
        light: light < 0 || Math.max(...size) > 64 ? undefined : start.light + light,
      });
    }
  }
  return { file, faces, entities, point };
}

/** Lays every face's patch of baked light on one sheet, tallest first. */
function packLight(file, faces) {
  const pixels = Buffer.alloc(ATLAS * ATLAS * 3, 128);
  let [x, y, row] = [2, 0, 1];
  for (const face of faces
    .filter(f => f.light !== undefined)
    .sort((a, b) => b.size[1] - a.size[1])) {
    const [w, h] = face.size;
    if (x + w > ATLAS) [x, y, row] = [0, y + row, 0];
    for (let j = 0; j < h; j++)
      file.copy(
        pixels,
        ((y + j) * ATLAS + x) * 3,
        face.light + j * w * 3,
        face.light + (j + 1) * w * 3
      );
    face.patch = [x, y];
    x += w;
    row = Math.max(row, h);
  }
  const height = y + row;
  if (height > ATLAS) throw new Error('The baked light does not fit');
  return { pixels: pixels.subarray(0, ATLAS * height * 3), height };
}

/** Leaves that touch are one crown. Looks want to grow their own trees where these stand. */
function findTrees(faces) {
  const crowns = [];
  const box = list =>
    [0, 1, 2].map(k => [Math.min(...list.map(p => p[k])), Math.max(...list.map(p => p[k]))]);
  for (const { points } of faces.filter(f => f.material === 'leaves')) {
    const near = crowns.filter(crown =>
      crown.some(p => points.some(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1))
    );
    crowns.push([...near.flat(), ...points]);
    for (const old of near) crowns.splice(crowns.indexOf(old), 1);
  }
  const trunks = faces.filter(f => f.material === 'trunk').flatMap(f => f.points);
  return crowns.map(crown => {
    const [x, y, z] = box(crown);
    const [cx, cz] = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
    const trunk = trunks.filter(p => Math.hypot(p[0] - cx, p[2] - cz) < 40).map(p => p[1]);
    return {
      x: cx,
      z: cz,
      foot: Math.round(Math.min(...trunk, y[0])),
      crown: y.map(Math.round),
      radius: Math.round((x[1] - x[0]) / 2),
    };
  });
}

async function compile(path) {
  const { file, faces, entities, point } = read(await readFile(path));
  const name = basename(path, '.bsp');
  const light = packLight(file, faces);

  const vertices = faces.reduce((n, face) => n + face.points.length, 0);
  const position = new Int16Array(vertices * 4);
  const normal = new Int8Array(vertices * 4);
  const texel = new Int16Array(vertices * 2);
  const lit = new Uint16Array(vertices * 2);
  const index = [];
  const parts = [];
  let v = 0;
  for (const [id, material] of materials.entries()) {
    const first = index.length;
    for (const face of faces.filter(f => f.material === material)) {
      // Texture coordinates start anywhere. Every texture repeats within 256, so nothing shows.
      const home = face.low.map(l => Math.floor((l * 16) / 256) * 256);
      face.points.forEach((p, i) => {
        position.set([...p.map(n => Math.round(n * 8)), id], (v + i) * 4);
        normal.set(
          face.normal.map(n => Math.round(n * 127)),
          (v + i) * 4
        );
        texel.set(
          face.texels[i].map((t, k) => Math.round((t - home[k]) * 16)),
          (v + i) * 2
        );
        const spot = face.patch
          ? [0, 1].map(k => face.texels[i][k] / 16 - face.low[k] + face.patch[k] + 0.5)
          : [0.5, 0.5];
        lit.set(
          [spot[0] / ATLAS, spot[1] / light.height].map(n => Math.round(n * 65535)),
          (v + i) * 2
        );
      });
      // Quake winds the other way round.
      for (let i = 2; i < face.points.length; i++) index.push(v, v + i, v + i - 1);
      v += face.points.length;
    }
    if (index.length > first) parts.push({ material, first, count: index.length - first });
  }

  const webp = await sharp(light.pixels, {
    raw: { width: ATLAS, height: light.height, channels: 3 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  const arrays = {
    position,
    normal,
    texel,
    light: lit,
    index: new Uint16Array(index),
    atlas: webp,
  };

  const all = faces.flatMap(f => f.points);
  const edge = pick => [0, 1, 2].map(k => all.reduce((n, p) => pick(n, p[k]), all[0][k]));
  const target = entities.find(e => e.targetname && e.targetname === entities[0]._sun);
  const lamp = entities.find(e => e.target && e.target === entities[0]._sun);
  const sun =
    lamp && target ? upright(point(lamp).map((n, k) => n - point(target)[k])) : [0.5, 0.7, 0.5];
  const place = e => ({
    at: upright(point(e)),
    yaw: +(((90 - (+e.angle || 0)) * Math.PI) / 180).toFixed(3),
  });

  let offset = 0;
  const about = {
    name,
    title: (entities[0].message ?? '').split('\\n').map(line => line.trim()),
    low: edge(Math.min),
    high: edge(Math.max),
    sun: sun.map(n => +(n / Math.hypot(...sun)).toFixed(4)),
    parts,
    trees: findTrees(faces),
    spawns: entities.filter(e => /^info_player/.test(e.classname)).map(place),
    lights: entities
      .filter(e => /^light/.test(e.classname) && e !== lamp)
      .map(e => ({ ...place(e), color: (e._light ?? '255 255 255 200').split(' ').map(Number) })),
    things: entities
      .filter(
        e => /^(weapon|ammo|hostage|func_tank$|env_sprite|env_glow)/.test(e.classname) && e.origin
      )
      .map(e => ({ kind: e.classname, ...place(e) })),
    arrays: Object.fromEntries(
      Object.entries(arrays).map(([key, { byteLength }]) => {
        const entry = [key, [offset, byteLength]];
        offset += Math.ceil(byteLength / 4) * 4;
        return entry;
      })
    ),
  };
  const words = Buffer.from(JSON.stringify(about));
  const head = Buffer.alloc(4 + Math.ceil(words.length / 4) * 4, ' ');
  head.writeUInt32LE(head.length - 4);
  words.copy(head, 4);
  const body = Buffer.alloc(offset);
  for (const [key, array] of Object.entries(arrays))
    Buffer.from(array.buffer, array.byteOffset, array.byteLength).copy(body, about.arrays[key][0]);

  const out = gzipSync(Buffer.concat([head, body]), { level: 9 });
  await writeFile(new URL(`../../src/assets/world/${name}.bin`, import.meta.url), out);
  const kb = n => `${Math.round(n / 1024)} KB`;
  console.log(
    `${name}: ${kb(out.length)}, of which light ${kb(webp.length)}; ${vertices} corners, ${index.length / 3} triangles, ${about.trees.length} trees`
  );
  console.log(parts.map(p => `${p.material} ${p.count / 3}`).join(', '));
}

if (process.argv.length < 3) throw new Error('Which .bsp?');
for (const path of process.argv.slice(2)) await compile(path);
