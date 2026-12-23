/** The evening sky. The clouds are real volumes, marched once into a picture of the whole dome. */
export const sky = /* glsl */ `
uniform sampler2D uClouds;
uniform sampler2D uMottle;
/** What fbm() and noise() give, looked up instead of worked out. Repeats after 32. */
float mottle(vec2 p) { return textureLod(uMottle, p / 32.0, 0.0).r; }
float drift(vec2 p) { return textureLod(uMottle, p / 32.0, 0.0).g; }

/** Everything but clouds and the sun itself. Cheap enough to light the world with. */
vec3 heaven(vec3 d) {
  float up = max(d.y, 0.0), toSun = max(dot(d, uSun), 0.0);
  float side = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
  vec3 low = mix(vec3(0.80, 0.56, 0.62), vec3(3.0, 1.38, 0.44), side * side);
  vec3 mid = mix(vec3(0.27, 0.45, 0.74), vec3(1.50, 0.98, 0.50), side * side);
  vec3 high = mix(vec3(0.060, 0.200, 0.52), vec3(0.10, 0.34, 0.74), side * side);
  vec3 color = mix(low, mid, smoothstep(0.0, 0.28, up));
  color = mix(color, high, smoothstep(0.10, 0.70, up));
  return color + vec3(1.9, 0.92, 0.30) * (pow(toSun, 5.0) * 0.13 + pow(toSun, 40.0) * 0.55);
}
/** Mountains nobody can walk to, one range behind the other. */
float range(vec2 way, float size, float seed) {
  vec2 p = way * size + seed;
  float ridge = 1.0 - abs(drift(p) * 2.0 - 1.0), rough = 1.0 - abs(drift(p * 2.7 + 5.0) * 2.0 - 1.0);
  return ridge * 0.62 + rough * 0.26 + drift(p * 9.0) * 0.12;
}
vec3 sky(vec3 d) {
  vec3 color = heaven(d);
  // Below the horizon everything goes on, or it would end in a line.
  float up = max(d.y, 0.0);
  float toSun = max(dot(d, uSun), 0.0);
  color += vec3(90, 62, 34) * smoothstep(0.99968, 0.99992, toSun) + vec3(9.0, 5.0, 2.0) * pow(toSun, 2600.0) + vec3(3.2, 1.9, 0.8) * pow(toSun, 260.0);
  // Thin ice high up, always on its way somewhere.
  vec2 p = d.xz / (up + 0.22);
  float ice = mottle(vec2(dot(p, vec2(0.8, 0.6)) * 0.9, dot(p, vec2(-0.6, 0.8)) * 4.5) + uTime * 0.004 + mottle(p * 1.5) * 1.6);
  color += (vec3(0.9, 0.62, 0.42) + vec3(1.4, 0.9, 0.5) * pow(toSun, 6.0)) * smoothstep(0.42, 0.85, ice) * 0.35 * smoothstep(0.05, 0.4, d.y);
  // The dome turns a little, so the clouds drift.
  vec4 cloud = textureLod(uClouds, vec2(atan(d.z, d.x) / 6.28318 + uTime * 0.00016, sqrt(up)), 0.0);
  color = color * cloud.a + cloud.rgb;
  if (d.y > 0.24) return color;
  vec2 way = normalize(d.xz);
  vec3 low = heaven(normalize(vec3(d.x, 0.05, d.z)));
  for (float i = 0.0; i < 3.0; i++) {
    float crest = range(way, 3.2 + i * 1.7, i * 17.0 + 3.0) * (0.20 - i * 0.045);
    float in_ = smoothstep(-0.0012, 0.0012, crest - d.y);
    vec3 stone = mix(vec3(0.16, 0.20, 0.34), low * 0.8, 0.62 - i * 0.17);
    color = mix(color, mix(low * 0.85, stone, smoothstep(-0.07, crest, d.y)), in_);
  }
  return color;
}`;

export const clouds = /* glsl */ `
in vec2 vUv;
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** Heaped clouds: flat underneath, cauliflower on top. The layer goes from 1 to 1.9. */
float thick(vec3 p, bool fine) {
  float up = (p.y - 1.0) / 0.9;
  float cover = noise3(vec3(p.xz * 0.55, 3.0)) * 0.65 + noise3(vec3(p.xz * 1.3, 8.0)) * 0.35;
  float shape = smoothstep(0.46, 0.76, cover) - up * 0.85;
  if (shape <= -0.25) return 0.0;
  float puff = noise3(p * 3.1) * 0.5 + noise3(p * 6.7) * 0.27;
  if (fine) puff += noise3(p * 14.0) * 0.14 + noise3(p * 29.0) * 0.08;
  else puff += 0.11;
  return clamp((shape - (1.0 - puff * 1.65) * 0.62) * 4.5, 0.0, 1.0) * smoothstep(0.0, 0.07, up);
}
void main() {
  float turn = vUv.x * 6.28318, up = vUv.y * vUv.y;
  vec3 d = vec3(cos(turn) * sqrt(1.0 - up * up), max(up, 0.012), sin(turn) * sqrt(1.0 - up * up));
  // Bend the layer down to the horizon, as a round earth would.
  float from = 1.0 / (d.y + 0.10), to = min(1.9 / (d.y + 0.10), from + 5.0);
  const int STEPS = 44;
  float size = (to - from) / float(STEPS), at = from + size * hash(gl_FragCoord.xy);
  float toSun = dot(d, uSun);
  float phase = 0.55 + 0.75 * pow(max(toSun, 0.0), 3.0) + 2.4 * pow(max(toSun, 0.0), 24.0);
  vec3 light = vec3(0);
  float clear = 1.0;
  for (int i = 0; i < STEPS && clear > 0.02; i++, at += size) {
    vec3 p = vec3(d.x, d.y + 0.10, d.z) * at;
    float here = thick(p, true);
    if (here <= 0.0) continue;
    float shade = 0.0;
    for (int k = 1; k <= 4; k++) shade += thick(p + uSun * float(k * k) * 0.035, false) * float(2 * k - 1);
    float lit = exp(-shade * 0.42) * 0.75 + exp(-shade * 0.10) * 0.25;
    lit *= 1.0 - 0.55 * exp(-here * 5.0);
    vec3 glow = vec3(4.6, 2.75, 1.5) * lit * phase + mix(vec3(0.62, 0.50, 0.66), vec3(0.50, 0.64, 0.92), (p.y - 1.0) / 0.9) * 0.95;
    float pass = exp(-here * size * 16.0);
    light += clear * (1.0 - pass) * glow;
    clear *= pass;
  }
  float fade = smoothstep(0.02, 0.22, up);
  // What is far away takes on the colour of the horizon.
  light = mix(heaven(d) * (1.0 - clear), light, 0.25 + 0.75 * fade);
  float seen = smoothstep(0.0, 0.05, up);
  oColor = vec4(light * seen, mix(1.0, clear, seen));
}`;
