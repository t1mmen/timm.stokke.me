/**
 * What the place is papered with: 128 pixels square, a handful of colours each, drawn
 * by rules instead of by hand. The older eras share these and only light them differently.
 */
const SIZE = 128;

type Tone = Float32Array;
type Rule = (x: number, y: number) => number;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const step = (from: number, to: number, n: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const chance = (i: number, j: number, seed = 0) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
};
const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** Smooth noise with this many cells across. Left meets right and top meets bottom. */
const noise = (x: number, y: number, across: number, down = across, seed = 0) => {
  const [u, v] = [(x / SIZE) * across, (y / SIZE) * down];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [a, b] = [step(0, 1, u - i), step(0, 1, v - j)];
  const at = (di: number, dj: number) => chance(wrap(i + di, across), wrap(j + dj, down), seed);
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
};
const rough = (x: number, y: number, across: number, down = across, seed = 0) =>
  noise(x, y, across, down, seed) * 0.55 +
  noise(x, y, across * 2, down * 2, seed + 1) * 0.3 +
  noise(x, y, across * 4, down * 4, seed + 2) * 0.15;

/** 0 on the cracks between stones, growing towards their middles. */
const stones = (x: number, y: number, across: number, seed: number) => {
  const [u, v] = [(x / SIZE) * across, (y / SIZE) * across];
  let [near, next] = [9, 9];
  for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
    for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
      const [a, b] = [wrap(i, across), wrap(j, across)];
      const far = Math.hypot(i + chance(a, b, seed) - u, j + chance(a, b, seed + 7) - v);
      if (far < near) [near, next] = [far, near];
      else next = Math.min(next, far);
    }
  return next - near;
};

const fill = (rule: Rule): Tone =>
  Float32Array.from({ length: SIZE * SIZE }, (_, i) => rule(i % SIZE, Math.floor(i / SIZE)));

const grass = () => {
  const tone = fill((x, y) => 0.12 + 0.3 * rough(x, y, 5));
  for (let k = 0; k < 1500; k++) {
    let x = chance(k, 1) * SIZE;
    const foot = Math.floor((k / 1500) * SIZE);
    const tall = 3 + chance(k, 3) * 6;
    const lean = (chance(k, 4) - 0.5) * 0.9;
    const bright = 0.3 + 0.55 * chance(k, 5) * (0.5 + rough(x, foot, 4, 4, 9));
    for (let up = 0; up < tall; up++, x += lean)
      tone[wrap(foot - up, SIZE) * SIZE + wrap(Math.floor(x), SIZE)] =
        bright * (0.55 + (0.6 * up) / tall);
  }
  return tone;
};

/** Leaves on top of leaves. Where none landed the tone stays 0, which cut-outs use. */
const leaves = (many: number, long: number, where: (k: number) => [number, number]) => {
  const tone = new Float32Array(SIZE * SIZE);
  for (let k = 0; k < many; k++) {
    const [cx, cy] = where(k);
    const turn = chance(k, 13) * Math.PI;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const depth = 0.15 + (0.75 * k) / many;
    const reach = Math.ceil(long);
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) {
        const along = (dx * c + dy * s) / long;
        const side = (dy * c - dx * s) / (long * 0.45);
        const far = along * along + side * side;
        if (far > 1) continue;
        const vein = Math.abs(side) < 0.22 ? -0.08 : 0;
        const at = wrap(Math.floor(cy) + dy, SIZE) * SIZE + wrap(Math.floor(cx) + dx, SIZE);
        tone[at] = clamp(depth * (0.75 + 0.3 * chance(k, 14)) + vein - side * 0.14 - far * 0.1);
      }
  }
  return tone;
};

/** Light falling on it from the upper left, so flat pictures look carved. */
const carve = (height: Tone, base: Rule, depth: number) =>
  fill((x, y) => {
    const beyond = height[wrap(y - 1, SIZE) * SIZE + wrap(x - 1, SIZE)];
    return clamp(base(x, y) + (height[y * SIZE + x] - beyond) * depth);
  });

const cliff = () => {
  const height = fill((x, y) => {
    const [u, v] = [x + 30 * rough(x, y, 3, 3, 20), y + 30 * rough(x, y, 3, 3, 21)];
    const crack =
      step(0, 0.2, stones(u, v, 3, 22)) * 0.45 + step(0, 0.12, stones(v, u, 7, 23)) * 0.15;
    // Ledges: rock comes in layers, and breaks along them.
    const layer = ((y + 16 * rough(x, y, 4, 3, 26)) / SIZE) * 7;
    return crack + 0.4 * step(0, 0.7, layer - Math.floor(layer)) + rough(x, y, 8, 14, 24) * 0.55;
  });
  const tone = carve(
    height,
    (x, y) => 0.14 + 0.44 * height[y * SIZE + x] * (0.7 + 0.6 * noise(x, y, 3, 6, 25)),
    0.9
  );
  return { tone, height };
};

const bark = () => {
  const height = fill((x, y) => {
    const ridge = (x / SIZE) * 11 + 1.6 * noise(x, y, 6, 3, 30);
    const deep = 1 - Math.abs(2 * (ridge - Math.floor(ridge)) - 1);
    return (
      step(0.05, 0.6, deep) * 0.8 * step(0.12, 0.3, noise(x, y, 11, 7, 31)) +
      rough(x, y, 20, 8, 32) * 0.3
    );
  });
  return { tone: carve(height, (x, y) => 0.12 + 0.55 * height[y * SIZE + x], 0.6), height };
};

const thatch = () => {
  const height = fill((x, y) => {
    const row = wrap(y + 5 * noise(x, y, 32, 4, 40), 32) / 32;
    return row * 0.7 + 0.35 * noise(x, y, 64, 6, 41);
  });
  const tone = fill((x, y) => {
    const row = wrap(y + 5 * noise(x, y, 32, 4, 40), 32) / 32;
    return clamp(0.12 + 0.62 * step(0, 0.35, row) * (0.45 + 0.75 * noise(x, y, 64, 6, 41)));
  });
  return { tone, height };
};

const boards = () => {
  const height = fill((x, y) => {
    const gap = Math.min(y % 32, 31 - (y % 32));
    return gap < 1 ? 0 : 0.6 + 0.3 * noise(x, y, 3, 56, 50) + 0.1 * noise(x, y, 20, 64, 51);
  });
  const tone = carve(
    height,
    (x, y) => {
      const board = Math.floor(y / 32);
      const nail = Math.hypot(wrap(x + board * 40, 64) - 5, (y % 16) - 8) < 1.6;
      return nail
        ? 0.05
        : height[y * SIZE + x] * (0.5 + 0.35 * chance(board, 52)) + 0.12 * noise(x, y, 5, 18, 53);
    },
    0.35
  );
  return { tone, height };
};

const timber = () => {
  const height = fill((x, y) => 0.4 + 0.6 * rough(x, y, 48, 4, 60));
  return { tone: carve(height, (x, y) => 0.1 + 0.75 * height[y * SIZE + x], 0.5), height };
};

const inks = {
  grass: ['#1b2309', '#2e3a10', '#455419', '#5e6d23', '#7c8a33', '#a0a74c'],
  cliff: ['#251d18', '#41342a', '#5f4e3d', '#7d6953', '#9a866b', '#bba98a'],
  bark: ['#170f0a', '#312217', '#4c3725', '#684e35', '#846848', '#a08760'],
  leaves: ['#0b1406', '#182a0b', '#294413', '#3e601c', '#5a7d29', '#85a340'],
  thatch: ['#281d0d', '#4b3917', '#705725', '#937537', '#b2944d', '#d2b56e'],
  boards: ['#1f130b', '#3e2816', '#5b3b21', '#774f2d', '#92663c', '#b08352'],
  timber: ['#1f150d', '#3c2a19', '#583f27', '#745636', '#8e6d48', '#a9875d'],
};

/** Tones into colours. Alpha says how far each pixel sticks out. */
function develop(tone: Tone, ink: string[], height = tone) {
  const colours = ink.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  const picture = new ImageData(SIZE, SIZE);
  tone.forEach((t, i) => {
    const colour = colours[Math.min(ink.length - 1, Math.floor(t * ink.length))];
    picture.data.set([...colour, 1 + 254 * clamp(height[i])], i * 4);
  });
  return picture;
}

let kept: ImageData[] | undefined;
/** One tile per material, in the order of materials.ts up to BEAM. */
export function tiles() {
  if (kept) return kept;
  const green = grass();
  const foliage = leaves(900, 6, k => [chance(k, 11) * SIZE, chance(k, 12) * SIZE]);
  const [rock, trunk, roof, plank, beam] = [cliff(), bark(), thatch(), boards(), timber()];
  return (kept = [
    develop(green, inks.grass),
    develop(rock.tone, inks.cliff, rock.height),
    develop(trunk.tone, inks.bark, trunk.height),
    develop(foliage, inks.leaves),
    develop(roof.tone, inks.thatch, roof.height),
    develop(plank.tone, inks.boards, plank.height),
    develop(beam.tone, inks.timber, beam.height),
  ]);
}

/** A whole treetop on one picture, see-through around the leaves. */
export function treetop() {
  const tone = leaves(620, 7, k => {
    const far = Math.sqrt(chance(k, 71)) * (0.62 + 0.38 * chance(k, 72)) * 54;
    const turn = chance(k, 73) * Math.PI * 2;
    return [64 + Math.cos(turn) * far, 66 + Math.sin(turn) * far * (Math.sin(turn) > 0 ? 0.72 : 1)];
  });
  const picture = develop(tone, inks.leaves);
  tone.forEach((t, i) => (picture.data[i * 4 + 3] = t ? 255 : 0));
  return picture;
}

/** GLSL for reading a tile. Rock that nobody painted gets the cliff. */
export const tiled = /* glsl */ `
uniform sampler2DArray uTiles;
vec4 tile(Surface s) { return texture(uTiles, vec3(s.texel / 128.0, float(s.material > BEAM ? CLIFF : s.material))); }
`;
