/**
 * Packs the cs_desert.bin that compile.mjs just made into src/doors/2000/desert.bin: the
 * same map in half the size. unpack.ts, next to that, turns it back.
 *
 *   node scripts/world/pack.mjs
 *
 * Every face is a fan, flat, and lit by one patch of light, so most of what the big
 * file says per corner only has to be said once per face. And his baked light is two
 * lights in one: the evening sky over everything, and the lamps and fires. Told apart,
 * both pack better, and the look can give each its own colour.
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import sharp from 'sharp';

const src = name => new URL(`../../src/${name}`, import.meta.url);
const big = src('assets/world/cs_desert.bin');
const file = gunzipSync(await readFile(big));
const words = file.readUInt32LE(0);
const { arrays, ...about } = JSON.parse(file.toString('utf8', 4, 4 + words));
const span = (key, Type) => {
  const [offset, bytes] = arrays[key];
  const copy = Uint8Array.from(file.subarray(4 + words + offset, 4 + words + offset + bytes));
  return new Type(copy.buffer);
};
const position = span('position', Int16Array);
const normal = span('normal', Int8Array);
const texel = span('texel', Int16Array);
const spot = span('light', Uint16Array);
const index = span('index', Uint16Array);

const { data, info } = await sharp(span('atlas', Uint8Array))
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width, height, channels } = info;
const light = Buffer.alloc(width * height * 3);
const levels = (n, step) => Math.round(Math.min(255, Math.max(0, n)) / step) * step;
for (let i = 0; i < width * height; i++) {
  const [r, , b] = data.subarray(i * channels, i * channels + 3);
  // The sky he picked is 29, 70, 120. A lamp is about 255, 225, 110.
  const lamp = Math.max(0, (r - b * 0.49) / 0.79);
  const sky = Math.max(0, b - lamp * 0.43);
  // Red is the root of the lamps, green the sky.
  light.set([lamp < 1.5 ? 0 : levels(Math.sqrt(lamp * 255), 5), levels(sky * 1.6, 6), 0], i * 3);
}
const atlas = await sharp(light, { raw: { width, height, channels: 3 } })
  .webp({ lossless: true, effort: 6 })
  .toBuffer();

const size = [];
const facing = [];
const patch = [];
let worst = 0;
const count = [];
for (const { first, count: corners } of about.parts) {
  const before = size.length;
  for (let i = first; i < first + corners;) {
    const v = index[i];
    let n = 3;
    while (i + 3 < first + corners && index[i + 3] === v) ((i += 3), n++);
    i += 3;
    size.push(n);
    facing.push(...normal.subarray(v * 4, v * 4 + 3));
    for (const [k, extent] of [width, height].entries()) {
      const at = c => (spot[(v + c) * 2 + k] / 65535) * extent;
      const away = c => at(c) - texel[(v + c) * 2 + k] / 256;
      // Faces without light of their own all look at the same spot.
      const dark =
        Math.abs(at(0) - 0.5) < 0.02 &&
        Math.abs(at(1) - 0.5) < 0.02 &&
        Math.abs(at(2) - 0.5) < 0.02;
      const shift = dark ? -32768 : Math.round((away(0) + away(n - 1)) * 0.5 * 16);
      if (!dark)
        for (let c = 0; c < n; c++) worst = Math.max(worst, Math.abs(away(c) - shift / 16));
      patch.push(shift);
    }
  }
  count.push(size.length - before);
}
console.log(`${size.length} faces, light off by ${worst.toFixed(3)} at most`);

/** Differences from the corner before, one number after the other, low bytes first. */
const spread = (numbers, stride, keep) => {
  const n = numbers.length / stride;
  const out = Buffer.alloc(n * keep * 2);
  for (let k = 0; k < keep; k++)
    for (let i = 0; i < n; i++) {
      const step = numbers[i * stride + k] - (i ? numbers[(i - 1) * stride + k] : 0);
      out[k * n * 2 + i] = step & 255;
      out[k * n * 2 + n + i] = (step >> 8) & 255;
    }
  return out;
};
const packed = {
  size: Buffer.from(size),
  facing: spread(facing, 3, 3),
  patch: spread(patch, 2, 2),
  position: spread(position, 4, 3),
  texel: spread(texel, 2, 2),
  atlas,
};
const head = Buffer.from(
  JSON.stringify({
    ...about,
    faces: count,
    spans: Object.values(packed).map(b => b.length),
    width,
    height,
  })
);
const start = Buffer.alloc(4);
start.writeUInt32LE(head.length);
const out = gzipSync(Buffer.concat([start, head, ...Object.values(packed)]), { level: 9 });
await writeFile(src('doors/2000/desert.bin'), out);
await rm(big);
for (const key in packed) console.log(key, gzipSync(packed[key], { level: 9 }).length);
console.log(`desert.bin: ${Math.round(out.length / 1024)} KB`);
