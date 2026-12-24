import type { Kit, Layer } from '../../../look';
import { dice } from '../../../../lib/math';
import { Crowd } from './crowd';
import { alive, readers, Shape } from './shared';

/** The meadow is made of squares this big. */
const PATCH = 64;

/** How many of the blades still stand at a distance. The ones that do are wider. */
const standing = (far: number) => Math.min(1, (115 / far) ** 1.25);

/** One square of meadow. The first blades in it are the ones that can be seen from far away. */
function patch(blades: number, steps: number) {
  const roll = dice(64);
  const shape = new Shape({ aBlade: 2, aSpot: 4 });
  for (let i = 0; i < blades; i++) {
    const spot = [roll(), roll(), i / blades, roll()];
    let left = 0;
    let right = 0;
    for (let k = 0; k <= steps; k++) {
      const [a, b] = [left, right];
      const up = k / steps;
      left = shape.corner(-1, up, ...spot);
      right = k < steps ? shape.corner(1, up, ...spot) : left;
      if (!k) continue;
      shape.face(a, b, left);
      if (k < steps) shape.face(b, right, left);
    }
  }
  return shape.layer;
}

/** Where the visitor has just walked: x, z and how flat the grass still is. */
function trail(kit: Kit, length: number) {
  const steps = new Float32Array(length * 4);
  let next = 1;
  let last = -1;
  return ({ eye, time }: { eye: Float32Array; time: number }) => {
    const lapse = Math.min(0.1, Math.max(0, time - last));
    last = time;
    for (let i = 4; i < steps.length; i += 4)
      steps[i + 2] = Math.max(0, steps[i + 2] - lapse * (0.12 + 0.3 * (1 - steps[i + 2])));
    const low = eye[1] - kit.map.ground.at(eye[0], eye[2]) < 75;
    steps[0] = eye[0];
    steps[1] = eye[2];
    steps[2] = low ? 1 : 0;
    const before = (next === 1 ? length - 1 : next - 1) * 4;
    if (low && Math.hypot(steps[before] - eye[0], steps[before + 1] - eye[2]) > 20) {
      steps.set([eye[0], eye[2], 0.95], next * 4);
      next = next === length - 1 ? 1 : next + 1;
    }
    return steps;
  };
}

const vertex = (steps: number) => /* glsl */ `
${alive}
const vec2 READERS[${readers.length}] = vec2[](${readers.map(at => `vec2(${at.map(n => n.toFixed(1))})`)});
in vec2 aBlade;
in vec4 aSpot;
uniform float uReach;
${steps ? `uniform vec4 uSteps[${steps}];` : ''}
out vec3 vColor;
out vec2 vBlade;
void main() {
  vec4 patch_ = place();
  float dealt = hash(patch_.xz * 0.37);
  vec2 local = dealt < 0.5 ? aSpot.xy : aSpot.yx;
  if (fract(dealt * 4.0) > 0.5) local.x = 1.0 - local.x;
  if (fract(dealt * 8.0) > 0.5) local.y = 1.0 - local.y;
  vec2 xz = patch_.xz + (local - 0.5) * ${PATCH}.0;
  gl_Position = AWAY;

  float far = distance(xz, uEye.xz);
  float keep = min(1.0, pow(115.0 / far, 1.25)) * smoothstep(uReach, uReach * 0.72, far);
  float grown = smoothstep(keep, keep * 0.8, aSpot.z);
  vec2 here = ground(xz);
  if (grown <= 0.0 || here.y < 0.6) return;

  float water = river(xz), earth = bare(xz), seed = aSpot.w, odd = fract(seed * 17.0);
  float clump = noise(xz * 0.045 + 3.0);
  float deep = noise(xz * 0.0075 + 21.0);
  float tall = mix(9.0, 31.0, smoothstep(0.15, 0.85, deep * 0.75 + clump * 0.35)) * mix(0.55, 1.15, seed);
  tall *= 1.0 - smoothstep(0.15, 0.8, earth) * 0.93;
  for (int i = 0; i < ${readers.length}; i++) tall *= smoothstep(12.0, 62.0, distance(xz, READERS[i]));
  // Reeds, with their feet wet.
  float reed = smoothstep(2.0, 7.0, water) * smoothstep(42.0, 16.0, water) * smoothstep(0.48, 0.62, noise(xz * 0.016 + 60.0)) * step(0.62, odd);
  // But not in front of the ford or the fall: those are to be looked at.
  reed *= step(130.0, max(abs(xz.x - 610.0), abs(xz.y - 500.0) + 60.0)) * smoothstep(130.0, 200.0, distance(xz, vec2(330, -735)));
  tall = mix(tall, mix(20.0, 64.0, seed * (0.35 + 0.65 * clump)), reed);
  // Some go to seed. They stand above the rest and catch the sun.
  float distant = smoothstep(260.0, 1000.0, far);
  float ear = step(0.98, odd) * step(far, 420.0) * (1.0 - reed) * step(12.0, tall);
  tall *= (1.0 + ear * 0.45) * (1.0 - 0.45 * distant);
  if (water < 1.0 || tall < 1.2) return;
  tall *= grown;

  float t = aBlade.y, turn = seed * 6.283 * 3.0;
  vec2 lean = vec2(cos(turn), sin(turn)) * tall * mix(0.15, 0.6, fract(seed * 7.0)) * (1.0 - reed * 0.8);
  vec3 root = vec3(xz.x, here.x - 1.5, xz.y);
  vec3 gust = wind(root);
  float push = length(gust.xz);
  lean += gust.xz * tall * 0.34 * (1.0 - reed * 0.5) + vec2(-uWind.y, uWind.x) * sin(uTime * 4.0 * uPace + turn + xz.x * 0.1) * tall * 0.04 * push;
  float flat_ = 0.0;
${
  steps
    ? `  for (int i = 0; i < ${steps}; i++) {
    vec2 off = xz - uSteps[i].xy;
    float r = length(off), here_ = uSteps[i].z * smoothstep(i == 0 ? 30.0 : 19.0, 6.0, r);
    lean += off / max(r, 1.0) * here_ * tall * 0.9;
    flat_ = max(flat_, here_);
  }`
    : ''
}
  // A blade bends, it doesn't stretch.
  float bent = length(lean) / max(tall, 0.1);
  float held = min(1.0, 1.05 / max(bent, 0.01));
  lean *= held; bent *= held;
  float up = sqrt(max(1.0 - bent * bent * 0.72, 0.05)) * (1.0 - flat_ * 0.45);
  vec3 p = root + vec3(lean.x * t * t, tall * t * mix(1.0, up, t), lean.y * t * t);

  // Never quite edge-on.
  vec2 look = normalize(xz - uEye.xz), face = vec2(cos(turn * 1.7), sin(turn * 1.7));
  vec2 aside = normalize(face + vec2(-look.y, look.x) * sign(dot(face, vec2(-look.y, look.x)) + 1e-4) * 0.8);
  float wide = mix(0.32, 0.66, odd) * mix(1.0, 2.2, reed) * pow(max(keep, 0.03), -0.5);
  float shape = ear > 0.5 ? (t > 0.62 && t < 0.97 ? 1.0 : 0.4) : (1.0 - t * t) * (1.0 - 0.25 * t) + 0.02;
  p.xz += aside * aBlade.x * wide * shape;

  vec3 n = normalize(vec3(-aside.y, 0.0, aside.x) + vec3(0, 0.35 + bent * t, 0));
  vec3 soil = turf(xz);
  vec3 color = mix(soil * 0.7, soil * vec3(1.20, 1.42, 1.1) + vec3(0.008, 0.028, 0.002), t) * mix(mix(0.8, 1.2, fract(seed * 29.0)), 0.9, distant);
  color = mix(color, vec3(0.40, 0.31, 0.11) * (0.5 + 0.5 * t), step(0.80, fract(seed * 13.0)) * 0.55 * (1.0 - distant));
  color = mix(color, vec3(0.085, 0.16, 0.035) * (0.6 + t), reed);
  color = mix(color, vec3(0.50, 0.37, 0.17), ear * smoothstep(0.55, 0.8, t));
  // A gust turns the pale sides up: that is what you see run over a field.
  color *= 1.0 + 0.30 * push * t;
  float open = mix(mix(0.22, 0.65, smoothstep(300.0, 1100.0, far)), 1.0, smoothstep(0.0, 0.8, t));
  vec3 light = foliage(color, p, n, normalize(vec3(n.x * 0.3, 1.0, n.z * 0.3)), sunAt(root + vec3(0, tall * 0.7, 0)) * open * 0.76, open);
  // A whole field with the sun behind it would outshine the sky.
  float against = max(dot(normalize(p - uEye), uSun), 0.0);
  light *= mix(vec3(1), vec3(0.80, 0.68, 0.95), against * against);
  vColor = air(light, p);
  vBlade = vec2(aBlade.x, ear * t);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`;

const fragment = /* glsl */ `
in vec3 vColor;
in vec2 vBlade;
void main() {
  float side = abs(vBlade.x), grain = 1.0;
  // Grains, two rows of them, on the stalks that went to seed.
  if (vBlade.y > 0.60) {
    float row = fract(vBlade.y * 44.0 + side * 0.5 + step(0.0, vBlade.x) * 0.5);
    if (side > 0.45 + 0.55 * smoothstep(0.0, 0.35, row) * smoothstep(1.0, 0.6, row)) discard;
    grain = 0.75 + 0.5 * row;
  }
  oColor = vec4(vColor * (0.88 + 0.22 * side) * grain, 1.0);
}`;

export function grass(kit: Kit): Layer[] {
  const { gl, map, small } = kit;
  const { ground, low, high } = map;
  const places: number[] = [];
  for (let x = low[0] + PATCH / 2; x < high[0]; x += PATCH)
    for (let z = low[2] + PATCH / 2; z < high[2]; z += PATCH) {
      // Bare rock and river bed need no grass.
      let green = 0;
      for (let k = 0; k < 16; k++) {
        const i = Math.floor((x - low[0] + ((k % 4) - 1.5) * 16) / ground.cell);
        const j = Math.floor((z - low[2] + (Math.floor(k / 4) - 1.5) * 16) / ground.cell);
        green += ground.cells[(j * ground.width + i) * 2 + 1] || 0;
      }
      if (green) places.push(x, ground.at(x, z), z, 0);
    }
  const meadow = new Crowd(gl, new Float32Array(places), 78);
  const reach = small ? 760 : 1700;
  const blades = small ? 500 : 2300;
  const values = { uReach: reach };
  const look = (steps: number): Layer => ({
    attributes: {},
    both: true,
    vertex: vertex(steps),
    fragment,
    values,
  });
  const steps = 14;
  const walked = trail(kit, steps);
  const ring = (near: number, far: number, bends: number): Layer =>
    meadow.draw(
      {
        ...look(near ? 0 : steps),
        ...patch(Math.ceil(blades * standing(Math.max(1, near - 46))), bends),
        ...(near ? {} : { values: { ...values, uSteps: walked } }),
      },
      near,
      far
    );
  const [a, b, c] = small ? [150, 300, 500] : [210, 430, 860];
  return [ring(0, a, 4), ring(a, b, 3), ring(b, c, 2), ring(c, reach + 46, 1)];
}
