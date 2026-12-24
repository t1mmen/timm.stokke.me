/** What the place is made of, painted once into tiles that repeat. Colours are linear. */
export const layers = ['rock', 'earth', 'boards', 'thatch', 'moss', 'bark', 'grit'] as const;

/** Noise that repeats: after `n` cells it starts over. */
const tiling = /* glsl */ `
uniform float uLayer;
in vec2 vUv;
float cell(vec2 i, vec2 n) { return hash(mod(i, n) + uLayer * 61.7 + n.x * 0.37); }
float soft(vec2 p, vec2 n) {
  p *= n;
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(cell(i, n), cell(i + vec2(1, 0), n), f.x), mix(cell(i + vec2(0, 1), n), cell(i + vec2(1, 1), n), f.x), f.y);
}
float cloudy(vec2 p, vec2 n) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 6; i++) { sum += soft(p, n) * part; n *= 2.0; part *= 0.5; }
  return sum;
}
float ridges(vec2 p, vec2 n) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 5; i++) { float r = 1.0 - abs(soft(p, n) * 2.0 - 1.0); sum += r * r * part; n *= 2.0; part *= 0.5; }
  return sum;
}
/** Nearest and second nearest pebble, and which one it is. */
vec3 pebbles(vec2 p, vec2 n) {
  p *= n;
  vec2 i = floor(p);
  vec3 best = vec3(9, 9, 0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(x, y);
    float id = cell(c, n);
    float d = distance(p, c + 0.15 + 0.7 * vec2(id, cell(c + 0.5, n)));
    if (d < best.x) best = vec3(d, best.x, id);
    else if (d < best.y) best.y = d;
  }
  return best;
}
`;

/** Colour, and in the last channel how far it sticks out. */
export const paint = /* glsl */ `${tiling}
/** One course of blocks: how high this one stands, how near its edge we are, and its own number. */
vec3 course(vec2 p, float beds, float blocks) {
  float t = p.y * beds, bed = floor(t), f = fract(t);
  float shift = cell(vec2(bed, 5), vec2(beds)), x = p.x * blocks + shift * blocks, at = floor(x);
  float left = at + 0.6 * cell(vec2(at, bed), vec2(blocks, beds)), right = at + 1.0 + 0.6 * cell(vec2(at + 1.0, bed), vec2(blocks, beds));
  if (x < left) { right = left; at -= 1.0; left = at + 0.6 * cell(vec2(at, bed), vec2(blocks, beds)); }
  float side = min(x - left, right - x) * beds / blocks;
  float own = cell(vec2(at, bed) + 0.5, vec2(blocks, beds));
  return vec3(cell(vec2(bed, 1), vec2(beds)) * 0.6 + own * 0.4, min(side * 3.4, min(f, (1.0 - f) * 0.8)), own);
}
vec4 rock(vec2 p) {
  // Sandstone: thick beds, cracked into blocks, their edges long gone round.
  vec2 warp = vec2(cloudy(p + 0.3, vec2(5, 4)), cloudy(p, vec2(4, 3))) - 0.5;
  vec2 rough = vec2(cloudy(p, vec2(19)), cloudy(p + 0.5, vec2(19))) - 0.5;
  vec3 big = course(p + warp * vec2(0.09, 0.14) + rough * 0.022, 5.0, 2.0);
  vec3 small = course(p + warp * vec2(0.07, 0.12) + rough * 0.028 + 0.21, 16.0, 5.0);
  float worn = smoothstep(0.38, 0.62, cloudy(p + 0.77, vec2(5)));
  float a = mix(1.0, smoothstep(0.0, 0.16, big.y), smoothstep(0.35, 0.6, cloudy(p + 0.6, vec2(3, 4)))), b = mix(1.0, smoothstep(0.0, 0.22, small.y), worn * 0.8);
  float grain = cloudy(p, vec2(40)), lump = cloudy(p + 0.4, vec2(11, 14)), pits = smoothstep(0.64, 0.76, cloudy(p + 0.15, vec2(30, 38)));
  float h = big.x * 0.30 + a * 0.20 + (small.x * 0.13 + b * 0.10) * worn + lump * 0.22 + grain * 0.14 - pits * 0.06;
  vec3 color = mix(vec3(0.40, 0.31, 0.23), vec3(0.62, 0.52, 0.40), big.x * 0.6 + lump * 0.5);
  color = mix(color, vec3(0.47, 0.32, 0.22), smoothstep(0.55, 0.9, small.z) * worn * 0.5);
  color = mix(color, vec3(0.46, 0.45, 0.44), smoothstep(0.48, 0.72, cloudy(p + 0.2, vec2(6))) * 0.6);
  color *= (0.66 + 0.68 * grain) * (0.62 + 0.38 * a) * (0.6 + 0.4 * b) * (1.0 - pits * 0.4);
  float lichen = smoothstep(0.60, 0.68, cloudy(p + 0.71, vec2(8))) * smoothstep(0.4, 0.6, grain);
  return vec4(mix(color, vec3(0.42, 0.44, 0.31), lichen * 0.55), h);
}
/** Any stone, from as close as a nose gets. */
vec4 grit(vec2 p) {
  float lump = cloudy(p, vec2(6)), grain = cloudy(p, vec2(34)), sand = soft(p, vec2(210)) * 0.6 + soft(p, vec2(330)) * 0.4;
  float chip = smoothstep(0.62, 0.72, ridges(p + (lump - 0.5) * 0.1, vec2(7))) * smoothstep(0.4, 0.6, grain);
  float h = lump * 0.45 + grain * 0.35 + sand * 0.12 - chip * 0.14;
  return vec4(vec3(0.5) * (0.35 + 0.7 * grain + 0.35 * sand + 0.25 * lump) * (1.0 - chip * 0.45), h);
}
vec4 earth(vec2 p) {
  float lumps = cloudy(p, vec2(7)), grain = cloudy(p, vec2(70));
  vec3 a = pebbles(p, vec2(26)), b = pebbles(p + 0.31, vec2(58));
  float big = smoothstep(0.42, 0.2, a.x) * step(0.72, a.z), little = smoothstep(0.4, 0.22, b.x) * step(0.6, b.z);
  vec3 color = mix(vec3(0.095, 0.070, 0.050), vec3(0.185, 0.145, 0.100), lumps * 0.6 + grain * 0.4);
  color = mix(color, mix(vec3(0.23, 0.19, 0.145), vec3(0.15, 0.145, 0.14), a.z * 7.0 - 5.6) * (0.7 + 0.6 * grain), big);
  color = mix(color, vec3(0.21, 0.175, 0.13), little * 0.6);
  float litter = smoothstep(0.62, 0.72, ridges(p, vec2(22, 17)));
  return vec4(mix(color, vec3(0.30, 0.19, 0.08), litter * 0.4), lumps * 0.4 + grain * 0.2 + big * 0.35 + little * 0.15);
}
vec4 boards(vec2 p) {
  float x = p.x * 8.0, id = floor(x), at = fract(x);
  float own = cell(vec2(id, 3), vec2(8));
  // Every board has its own butt joint somewhere along it.
  float joint = abs(fract(p.y - own) - 0.5), gap = smoothstep(0.0, 0.05, min(at, 1.0 - at)) * smoothstep(0.0, 0.004, joint);
  float half_ = step(0.5, fract(p.y - own)), tone = cell(vec2(id, half_), vec2(8));
  vec2 g = vec2(p.x + tone * 0.13, p.y + tone);
  float knot = smoothstep(0.35, 0.0, pebbles(g, vec2(8, 3)).x) * step(0.55, tone);
  float grain = cloudy(vec2(g.x + knot * 0.012 + (cloudy(g, vec2(4)) - 0.5) * 0.02, g.y), vec2(96, 5));
  float split = smoothstep(0.72, 0.9, ridges(g, vec2(40, 2)));
  float nail = smoothstep(0.0042, 0.003, length(vec2((abs(at - 0.5) - 0.28) / 8.0, joint - 0.02)));
  vec3 color = mix(vec3(0.115, 0.075, 0.045), vec3(0.27, 0.20, 0.135), grain);
  // Sun and rain turn wood silver, where feet have not kept it brown.
  color = mix(color, vec3(0.29, 0.275, 0.25) * (0.5 + 0.8 * grain), 0.85 * smoothstep(0.30, 0.60, cloudy(p + 0.4, vec2(5, 2)) + (tone - 0.5) * 0.3));
  color *= (0.62 + 0.6 * tone) * (1.0 - split * 0.55) * (1.0 - knot * 0.5) * mix(0.12, 1.0, gap);
  color = mix(color, vec3(0.10, 0.06, 0.045), nail);
  float round_ = 1.0 - pow(abs(at * 2.0 - 1.0), 6.0);
  return vec4(color, gap * (0.45 + round_ * 0.2 + grain * 0.2 + tone * 0.1) - split * 0.12 - nail * 0.05);
}
vec4 thatch(vec2 p) {
  // Rows of bundles, each lying over the next one down.
  float rag = (cloudy(vec2(p.x, floor(p.y * 5.0) / 5.0), vec2(40, 5)) - 0.5) * 0.09 + (cell(vec2(floor(p.x * 160.0), 1), vec2(160)) - 0.5) * 0.03;
  float row = p.y * 5.0 + rag * 5.0, over = fract(row), id = floor(row);
  float bundle = soft(vec2(p.x + id * 0.13, 0.5), vec2(14, 5));
  vec2 lean = vec2(p.x + (cloudy(p, vec2(6, 5)) - 0.5) * 0.05 * over, p.y);
  float straw = soft(lean + id * 0.21, vec2(190, 7)) * 0.6 + soft(lean + id * 0.4, vec2(110, 5)) * 0.4;
  float shade = smoothstep(0.0, 0.22, over) * 0.65 + 0.35;
  vec3 color = mix(vec3(0.20, 0.135, 0.06), vec3(0.58, 0.44, 0.22), straw);
  color = mix(color, vec3(0.34, 0.31, 0.25) * (0.4 + straw), smoothstep(0.4, 0.75, cloudy(p + 0.5, vec2(4))) * 0.7);
  color = mix(color, vec3(0.16, 0.19, 0.06), smoothstep(0.6, 0.8, cloudy(p + 0.17, vec2(7))) * 0.6);
  return vec4(color * shade * (0.7 + 0.5 * bundle), (1.0 - over) * 0.35 + straw * 0.35 + bundle * 0.3);
}
vec4 moss(vec2 p) {
  float clumps = cloudy(p, vec2(9)), blades = ridges(p + (cloudy(p, vec2(12)) - 0.5) * 0.06, vec2(60, 44));
  vec3 tuft = pebbles(p + (cloudy(p, vec2(20)) - 0.5) * 0.02, vec2(30));
  float h = clumps * 0.35 + blades * 0.4 + (1.0 - tuft.x) * 0.25;
  vec3 color = mix(vec3(0.045, 0.075, 0.015), vec3(0.17, 0.21, 0.045), h);
  color = mix(color, vec3(0.28, 0.25, 0.09), smoothstep(0.55, 0.8, cloudy(p + 0.6, vec2(14))) * 0.6 * blades);
  return vec4(color, h);
}
vec4 bark(vec2 p) {
  vec2 q = vec2(p.x + (cloudy(p, vec2(5, 3)) - 0.5) * 0.12, p.y);
  float plates = ridges(q, vec2(10, 3)), grain = cloudy(q, vec2(60, 14));
  vec3 color = mix(vec3(0.30, 0.22, 0.15), vec3(0.09, 0.06, 0.04), smoothstep(0.25, 0.75, plates)) * (0.6 + 0.8 * grain);
  color = mix(color, vec3(0.13, 0.17, 0.05), smoothstep(0.55, 0.7, cloudy(p + 0.3, vec2(4))) * 0.6);
  return vec4(color, (1.0 - plates) * 0.7 + grain * 0.3);
}
void main() {
  int i = int(uLayer);
  oColor = i == 0 ? rock(vUv) : i == 1 ? earth(vUv) : i == 2 ? boards(vUv) : i == 3 ? thatch(vUv) : i == 4 ? moss(vUv) : i == 5 ? bark(vUv) : grit(vUv);
}`;

/** Clouds in the first channel, plain noise in the second. */
export const smudge = /* glsl */ `${tiling}
void main() {
  float sum = 0.0, part = 0.5;
  vec2 n = vec2(32);
  for (int i = 0; i < 4; i++) { sum += soft(vUv, n) * part; n *= 2.0; part *= 0.5; }
  oColor = vec4(sum, soft(vUv + 0.5, vec2(32)), 0, 1);
}`;

/** From how far things stick out: which way they face, and how deep in a crevice they are. */
export const press = /* glsl */ `
uniform float uDeep;
uniform sampler2D uTile;
in vec2 vUv;
layout(location = 1) out vec4 oRelief;
void main() {
  vec4 here = textureLod(uTile, vUv, 0.0);
  vec2 e = 1.0 / vec2(textureSize(uTile, 0));
  vec2 slope = vec2(
    textureLod(uTile, vUv - vec2(e.x, 0), 0.0).a - textureLod(uTile, vUv + vec2(e.x, 0), 0.0).a,
    textureLod(uTile, vUv - vec2(0, e.y), 0.0).a - textureLod(uTile, vUv + vec2(0, e.y), 0.0).a) * uDeep / e.x;
  vec3 n = normalize(vec3(slope, 1.0));
  float open = 1.0 + (here.a - textureLod(uTile, vUv, 4.0).a) * 1.6 + (here.a - textureLod(uTile, vUv, 6.0).a) * 1.2;
  oColor = vec4(sqrt(clamp(here.rgb, 0.0, 1.0)), 1.0);
  oRelief = vec4(n.xy * 0.5 + 0.5, clamp(open * 0.75, 0.0, 1.0), here.a);
}`;
/** How much each of them sticks out, for a tile one unit wide. */
export const deep = [0.05, 0.012, 0.016, 0.02, 0.009, 0.03, 0.03];
