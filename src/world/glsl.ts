import { materials } from './materials';

/** Starts every shader. What is in here is what a look can use. */
const head = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;

layout(std140) uniform Now {
  mat4 uViewProjection;  // World to screen. In the shadow pass, world to sun.
  mat4 uInverse;         // And back.
  mat4 uSunMatrix;
  vec4 uNow;             // eye, time
  vec4 uLamp;            // towards the sun, 1 in the shadow pass
  vec4 uSize;            // picture in pixels, and one over that
  vec4 uWind;            // direction x and z, strength 0..1, 1 when calm
  vec4 uPlan;            // low x and z of the ground map, one over its extent
};
#define uEye uNow.xyz
#define uTime uNow.w
#define uSun uLamp.xyz
#define uShadowPass (uLamp.w > 0.5)

uniform sampler2D uBaked;          // The light he waited 46 hours for.
uniform sampler2DShadow uSunMap;
uniform sampler2D uGround;         // r: height, g: 1 where grass can grow
uniform sampler2D uScene;          // In glass layers and finish: the picture so far
uniform sampler2D uDepth;          // and its depth.
uniform sampler2D uSunDepth;       // uSunMap as plain depth, unfiltered.

${materials.map((name, i) => `const int ${name.toUpperCase()} = ${i};`).join('\n')}

/** A point on the world, as surface() gets it. */
struct Surface {
  vec3 position;
  vec3 normal;
  vec2 texel;     // Where on the original texture, in its own pixels. Repeats every 256.
  vec2 light;     // Where in uBaked. baked(s) reads it.
  int material;
  float distance; // From the eye.
};

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 4; i++) { sum += noise(p) * part; p = p * 2.03 + 17.0; part *= 0.5; }
  return sum;
}

/** Height of the ground, and whether grass grows there. */
vec2 ground(vec2 xz) { return textureLod(uGround, (xz - uPlan.xy) * uPlan.zw, 0.0).rg; }

/** How far the wind pushes a loose thing here, in units. Gusts roll across the map. */
vec3 wind(vec3 p) {
  float along = dot(p.xz, uWind.xy);
  float gust = noise(vec2(along * 0.004 - uTime * 0.55, dot(p.xz, vec2(-uWind.y, uWind.x)) * 0.003));
  float flutter = sin(uTime * 3.1 + along * 0.05 + p.y * 0.03) * 0.35 + sin(uTime * 5.3 + p.x * 0.11 + p.z * 0.07) * 0.15;
  return vec3(uWind.x, -0.15, uWind.y) * (gust * gust * 1.6 + flutter * (0.3 + gust)) * uWind.z;
}

vec3 baked(Surface s) { return texture(uBaked, s.light).rgb; }

/** 1 in the sun, 0 in shadow. Needs a look with a shadow map. */
float sunlight(vec3 p, vec3 normal) {
  vec4 q = uSunMatrix * vec4(p + normal * 2.5, 1.0);
  vec3 at = q.xyz * 0.5 + 0.5;
  float texel = 1.0 / float(textureSize(uSunMap, 0).x), sum = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1)) * 1.5 - 0.75;
    sum += textureLod(uSunMap, vec3(at.xy + o * texel, at.z - 0.0008), 0.0);
  }
  return sum * 0.25;
}

/** Where in the world this pixel of the picture is. */
vec3 worldAt(vec2 uv) {
  vec4 p = uInverse * vec4(vec3(uv, textureLod(uDepth, uv, 0.0).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`;

export const vertexHead = head;
export const fragmentHead = `${head}
layout(location = 0) out vec4 oColor;
`;

/** Names of the world's own corners, in the order of their locations. */
export const corner = ['aPosition', 'aNormal', 'aTexel', 'aLight'];

export const still = 'vec3 move(vec3 position, vec3 normal, int material) { return position; }';

export const worldVertex = /* glsl */ `
in vec4 aPosition;
in vec3 aNormal;
in vec2 aTexel, aLight;
out vec3 vPosition, vNormal;
out vec2 vTexel, vLight;
flat out int vMaterial;
void main() {
  vMaterial = int(aPosition.w);
  vNormal = aNormal;
  vPosition = move(aPosition.xyz / 8.0, aNormal, vMaterial);
  vTexel = aTexel / 16.0;
  vLight = aLight;
  gl_Position = uViewProjection * vec4(vPosition, 1.0);
}`;

export const worldFragment = /* glsl */ `
in vec3 vPosition, vNormal;
in vec2 vTexel, vLight;
flat in int vMaterial;
void main() {
  Surface s = Surface(vPosition, normalize(vNormal), vTexel, vLight, vMaterial, distance(vPosition, uEye));
  oColor = vec4(surface(s), 1.0);
}`;

export const nothing = 'void main() {}';

/** One triangle that covers the picture. */
export const screenVertex = /* glsl */ `
in vec2 aCorner;
out vec2 vUv;
void main() {
  vUv = aCorner * 0.5 + 0.5;
  gl_Position = vec4(aCorner, 1.0, 1.0);
}`;

export const skyFragment = /* glsl */ `
in vec2 vUv;
void main() {
  vec4 far = uInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  oColor = vec4(sky(normalize(far.xyz / far.w - uEye)), 1.0);
}`;

export const asIs = 'vec3 finish(vec2 uv, vec2 pixel) { return texture(uScene, uv).rgb; }';

/** uFit undoes the few pixels a coarse picture sticks out past the screen. */
export const finishFragment = /* glsl */ `
uniform vec2 uFit;
void main() { oColor = vec4(finish(gl_FragCoord.xy * uFit, gl_FragCoord.xy), 1.0); }`;
