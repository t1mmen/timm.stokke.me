import type { Layer } from '../../world/look';
import { FIRES } from './look';

const square = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

/** Two triangles that always face you, `aAt` in the middle and `aSize` wide and high. */
const billboard = /* glsl */ `
vec4 face(vec3 at, vec2 offset) {
  vec4 clip = uViewProjection * vec4(at, 1.0);
  vec3 across = normalize(vec3(uEye.z - at.z, 0.0, at.x - uEye.x));
  return uViewProjection * vec4(at - across * offset.x + vec3(0, offset.y, 0), 1.0);
}
/** How much of a small thing you can see past what stands in front of it. */
float seen(vec3 at) {
  vec4 clip = uViewProjection * vec4(at, 1.0);
  if (clip.w < 8.0) return 0.0;
  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * 6.0 * uSize.zw;
    sum += step(distance(at, uEye) - 22.0, distance(worldAt(clamp(uv + o, 0.0, 1.0)), uEye));
  }
  return sum * 0.25;
}`;

const fire: Layer = {
  kind: 'glass',
  blend: 'add',
  mode: 'strip',
  both: true,
  attributes: {
    aCorner: { data: square, size: 2 },
    aAt: { data: new Float32Array(FIRES.flat()), size: 3, each: 1 },
  },
  vertex: /* glsl */ `
in vec2 aCorner;
in vec3 aAt;
out vec2 vAt;
out float vSeed;
${billboard}
void main() {
  vAt = aCorner;
  vSeed = aAt.x;
  gl_Position = face(aAt + vec3(0, 18, 0), aCorner * vec2(17, 30));
}`,
  // Drawn in blocks: a flame was 64 pixels wide, and there were ten of them in a row.
  fragment: /* glsl */ `
in vec2 vAt;
in float vSeed;
void main() {
  float beat = floor(uTime * 12.0 * uWind.z + 1.0) / 12.0;
  vec2 p = (floor(vAt * 24.0) + 0.5) / 24.0;
  float up = p.y * 0.5 + 0.5;
  float wild = fbm(vec2(p.x * 2.2 + vSeed, up * 2.4 - beat * 2.6)) - 0.45;
  float body = 1.0 - abs(p.x + wild * up * 1.6) / mix(0.62, 0.06, pow(up, 0.8)) - up * 0.25;
  float heat = clamp(body * 1.6 + wild * 0.5, 0.0, 1.0) * smoothstep(0.0, 0.08, up);
  oColor = vec4(mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.86, 0.45), heat * heat), min(heat * 1.8, 1.0));
}`,
};

/** The halo round a lamp that a graphics card of 2000 drew instead of light in the air. */
const lamps = [
  [312, -47, -2104, 95, 0.55],
  [263, -174, -2273, 34, 0.45],
  ...FIRES.map(([x, y, z]) => [x, y + 14, z, 120, 0.4]),
];
const halo: Layer = {
  kind: 'glass',
  blend: 'add',
  mode: 'strip',
  both: true,
  attributes: {
    aCorner: { data: square, size: 2 },
    aLamp: { data: new Float32Array(lamps.flatMap(l => l.slice(0, 4))), size: 4, each: 1 },
    aGlow: { data: new Float32Array(lamps.map(l => l[4])), size: 1, each: 1 },
  },
  vertex: /* glsl */ `
in vec2 aCorner;
in vec4 aLamp;
in float aGlow;
out vec2 vAt;
out float vGlow;
${billboard}
void main() {
  vAt = aCorner;
  float away = distance(aLamp.xyz, uEye);
  vGlow = seen(aLamp.xyz) * aGlow * smoothstep(20.0, 200.0, away);
  vec3 toward = normalize(uEye - aLamp.xyz);
  gl_Position = face(aLamp.xyz + toward * 14.0, aCorner * aLamp.w * (1.0 + away / 2600.0));
}`,
  fragment: /* glsl */ `
in vec2 vAt;
in float vGlow;
void main() {
  float r = length(vAt);
  float glow = pow(max(0.0, 1.0 - r), 2.4) + pow(max(0.0, 1.0 - r * 3.2), 2.0) * 0.8;
  oColor = vec4(LAMP, glow * vGlow * flicker(vec3(0)));
}`,
};

/** The sun in the lens. Nobody had a lens. Everybody had a flare. */
const flares = [
  [0, 0.75, 0.34],
  [0.45, 0.09, 0.16],
  [0.72, 0.05, 0.2],
  [1.25, 0.16, 0.1],
  [1.6, 0.07, 0.14],
  [2.05, 0.3, 0.07],
];
const flare: Layer = {
  kind: 'glass',
  blend: 'add',
  mode: 'strip',
  both: true,
  attributes: {
    aCorner: { data: square, size: 2 },
    aRing: { data: new Float32Array(flares.flat()), size: 3, each: 1 },
  },
  vertex: /* glsl */ `
in vec2 aCorner;
in vec3 aRing;
out vec2 vAt;
out vec3 vRing;
void main() {
  vAt = aCorner;
  vec4 clip = uViewProjection * vec4(uEye + uSun * 5000.0, 1.0);
  vec2 sun = clip.xy / max(clip.w, 1.0);
  float open = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 uv = sun * 0.5 + 0.5 + (vec2(float(i % 3), float(i / 3)) - 1.0) * vec2(uSize.y * uSize.z, 1.0) * 0.012;
    open += step(0.99999, textureLod(uDepth, clamp(uv, 0.0, 1.0), 0.0).r) / 9.0;
  }
  open *= step(0.0, clip.w) * smoothstep(1.25, 0.8, max(abs(sun.x), abs(sun.y)));
  vRing = vec3(aRing.x, open * aRing.z, 0.0);
  vec2 at = mix(sun, vec2(0), aRing.x);
  gl_Position = vec4(at + aCorner * aRing.y * vec2(uSize.y * uSize.z, 1.0), open > 0.0 ? 0.0 : 2.0, 1.0);
}`,
  fragment: /* glsl */ `
in vec2 vAt;
in vec3 vRing;
void main() {
  float r = length(vAt);
  float glow = vRing.x == 0.0 ? pow(max(0.0, 1.0 - r), 2.2) : smoothstep(1.0, 0.86, r) * (0.4 + 0.6 * r * r);
  vec3 tint = vRing.x == 0.0 ? vec3(1.0, 0.72, 0.38) : mix(vec3(1.0, 0.6, 0.3), vec3(0.5, 0.75, 0.6), fract(vRing.x * 1.7));
  oColor = vec4(tint, glow * vRing.y);
}`,
};

/** Sand that never quite lands. It travels with you, so there is always some. */
const dust = (small: boolean): Layer => {
  const count = small ? 150 : 420;
  const seeds = new Float32Array(count * 3).map(() => Math.random());
  return {
    kind: 'glass',
    blend: 'add',
    mode: 'strip',
    both: true,
    attributes: {
      aCorner: { data: square, size: 2 },
      aSeed: { data: seeds, size: 3, each: 1 },
    },
    vertex: /* glsl */ `
in vec2 aCorner;
in vec3 aSeed;
out vec2 vAt;
out float vLit;
void main() {
  const vec3 span = vec3(760, 260, 760);
  vec3 blown = vec3(26.0, sin(uTime * 0.4 + aSeed.x * 40.0) * 6.0, 14.0) * uTime * vec3(1, 0.15, 1) * uWind.z;
  vec3 at = mod(aSeed * span + blown - uEye, span) - span * 0.5;
  float away = length(at);
  vec3 p = uEye + at;
  vec4 clip = uViewProjection * vec4(p, 1.0);
  float size = mix(0.5, 1.3, aSeed.y);
  clip.xy += aCorner * size * vec2(uSize.y * uSize.z, 1.0) * 1.5;
  vAt = aCorner;
  vLit = sunlight(p, vec3(0)) * smoothstep(380.0, 160.0, away) * smoothstep(20.0, 60.0, away) * (0.25 + aSeed.z * 0.5);
  gl_Position = vLit > 0.01 ? clip : vec4(2.0, 2.0, 2.0, 1.0);
}`,
    fragment: /* glsl */ `
in vec2 vAt;
in float vLit;
void main() { oColor = vec4(1.0, 0.76, 0.42, max(0.0, 1.0 - length(vAt)) * vLit); }`,
  };
};

/** Coloured smoke where the way out is, high enough to see over the rocks. */
const smoke = (x: number, y: number, z: number, small: boolean): Layer => {
  const count = small ? 30 : 60;
  return {
    kind: 'glass',
    blend: 'mix',
    mode: 'strip',
    both: true,
    attributes: {
      aCorner: { data: square, size: 2 },
      aAge: { data: new Float32Array(count).map((_, i) => 1 - i / count), size: 1, each: 1 },
    },
    vertex: /* glsl */ `
in vec2 aCorner;
in float aAge;
out vec2 vAt;
out vec2 vPuff;
${billboard}
void main() {
  // Oldest first, so the young ones lie on top.
  float age = (float(gl_InstanceID) + fract(uTime * 4.0 * max(uWind.z, 0.12))) / ${count}.0;
  age = 1.0 - (1.0 - age);
  float born = floor(uTime * 4.0 * max(uWind.z, 0.12)) - float(gl_InstanceID);
  float seed = hash(vec2(mod(born, 997.0), 3.0));
  float up = pow(age, 0.72) * 460.0;
  vec3 at = vec3(${x.toFixed(1)}, ${y.toFixed(1)} + up, ${z.toFixed(1)});
  at.x += age * age * 190.0 + (seed - 0.5) * 60.0 * age;
  at.z += age * age * 80.0 + sin(seed * 60.0) * 24.0 * age;
  vAt = aCorner;
  vPuff = vec2(age, seed);
  gl_Position = face(at, aCorner * (7.0 + age * 92.0));
}`,
    fragment: /* glsl */ `
in vec2 vAt;
in vec2 vPuff;
void main() {
  float r = length(vAt);
  float puff = smoothstep(1.0, 0.15, r + (noise(vAt * 2.6 + vPuff.y * 40.0) - 0.5) * 0.7);
  float lit = 0.62 + 0.5 * vAt.y - 0.25 * vAt.x;
  vec3 color = mix(vec3(0.15, 0.55, 0.42), vec3(0.62, 0.95, 0.62), lit) * mix(1.0, 0.8, vPuff.x);
  oColor = vec4(color, puff * 0.34 * smoothstep(0.0, 0.03, vPuff.x) * smoothstep(1.0, 0.35, vPuff.x));
}`,
  };
};

/** His map ends right behind the tank. The last picture needs a little more sand than that. */
const beyond: Layer = {
  attributes: {
    aPlace: { data: new Float32Array([-700, 3187, -700, 3900, 700, 3187, 700, 3900]), size: 2 },
  },
  mode: 'strip',
  both: true,
  vertex: /* glsl */ `
in vec2 aPlace;
out vec3 vPlace;
void main() {
  vPlace = vec3(aPlace.x, -248.0, aPlace.y);
  gl_Position = uViewProjection * vec4(vPlace, 1.0);
}`,
  fragment: /* glsl */ `
in vec3 vPlace;
void main() {
  float ripple = 0.86 + 0.28 * fbm(vPlace.xz / vec2(60.0, 9.0));
  vec3 above = mix(vec3(0.52, 0.39, 0.42), vec3(0.50, 0.49, 0.78), 1.0);
  oColor = vec4(vec3(0.84, 0.64, 0.38) * ripple * above * 1.05, 1.0);
}`,
};

export const glows = (exit: readonly [number, number, number], small: boolean): Layer[] => [
  beyond,
  smoke(...exit, small),
  fire,
  halo,
  dust(small),
  flare,
];
