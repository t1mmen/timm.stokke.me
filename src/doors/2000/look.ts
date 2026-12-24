import type { Extras, Kit, Layer, Look } from '../../world/look';
import { paintAll } from './paint';
import { hang } from './pictures';

/** Where he lit a fire. */
export const FIRES = [
  [720, -166, -2216],
  [228, -236, 2984],
  [-568, -70, -2306],
] as const;

const shared = /* glsl */ `
const vec3 SUNSET = vec3(1.0, 0.50, 0.17);  // In the sky.
const vec3 GOLD = vec3(1.0, 0.67, 0.38);    // On the ground.
const vec3 LAMP = vec3(1.0, 0.76, 0.47);
/** The fires breathe. Lamps don't, except the one with the bad contact. */
float flicker(vec3 p) {
  float calm = 1.0 - uWind.w;
  float fire = 0.9 + 0.22 * noise(vec2(uTime * 7.0, floor(p.x / 700.0) * 9.0)) * calm;
  return fire;
}
/** 1 in the bunker, 0 outside. */
float indoors(vec3 p) {
  vec2 in2 = smoothstep(vec2(36.0, 2496.0), vec2(56.0, 2480.0), vec2(p.x, -p.z))
    * smoothstep(vec2(352.0, 2066.0), vec2(336.0, 2096.0), vec2(p.x, -p.z));
  return in2.x * in2.y * step(p.y, -140.0);
}
/** A lamp that only reaches so far. */
float lamp(vec3 p, vec3 n, vec3 at, float reach) {
  vec3 to = at - p;
  float away = length(to);
  float part = max(0.0, 1.0 - away / reach);
  return part * part * (dot(n, to / away) * 0.6 + 0.5);
}
float far(float distance) { return 1.0 - exp(-pow(distance / 3300.0, 1.35)); }
/** What the sky adds: 1 for what faces straight up. */
vec3 skylight(float up) { return mix(vec3(0.52, 0.39, 0.42), vec3(0.50, 0.49, 0.78), up); }
`;

const sky = /* glsl */ `
vec3 sky(vec3 d) {
  float up = max(d.y, 0.0);
  float near = max(dot(d, uSun), 0.0);
  float side = dot(normalize(d.xz + 1e-4), normalize(uSun.xz)) * 0.5 + 0.5;
  vec3 low = mix(vec3(0.50, 0.33, 0.40), vec3(1.0, 0.56, 0.24), pow(side, 1.6));
  vec3 middle = mix(vec3(0.33, 0.27, 0.42), vec3(0.78, 0.42, 0.36), side * side);
  vec3 high = vec3(0.13, 0.14, 0.31);
  vec3 color = mix(low, middle, smoothstep(0.02, 0.32, up));
  color = mix(color, high, smoothstep(0.2, 0.95, up));

  // Two sheets of cloud, lit from underneath.
  vec2 plan = d.xz / (up + 0.16);
  float drift = uTime * 0.004 * uWind.z;
  float streaks = fbm(plan * vec2(0.9, 2.6) + vec2(drift, 3.0));
  float puffs = fbm(plan * vec2(2.4, 5.0) + vec2(drift * 2.0, 11.0));
  float cover = smoothstep(0.44, 0.72, streaks * 0.75 + puffs * 0.32) * smoothstep(0.0, 0.12, up);
  vec3 lit = mix(vec3(0.62, 0.32, 0.40), vec3(1.0, 0.62, 0.34), side);
  color = mix(color, mix(lit, vec3(0.27, 0.19, 0.32), smoothstep(0.55, 0.85, streaks)), cover * 0.8);

  vec2 grid = d.xz / (up + 0.4) * 90.0;
  float star = step(0.985, hash(floor(grid))) * smoothstep(0.45, 0.1, length(fract(grid) - 0.5));
  color += star * smoothstep(0.45, 0.9, up) * (1.0 - cover) * (1.0 - side * 0.6) * 0.6;

  color += SUNSET * (pow(near, 6.0) * 0.28 + pow(near, 60.0) * 0.5);
  return mix(color, vec3(1.0, 0.93, 0.70), smoothstep(0.9990, 0.9994, near));
}`;

const surface = /* glsl */ `
uniform sampler2DArray uPaint, uPictures;
vec3 surface(Surface s) {
  vec2 at = s.texel / 256.0;
  float layer = float(s.material);
  vec3 color = texture(uPaint, vec3(at, layer)).rgb;
  // A second, finer copy up close, the newest trick there was.
  bool rough = s.material == SAND || s.material == CLIFF;
  float close = 1.0 - smoothstep(60.0, 420.0, s.distance);
  color *= mix(1.0, texture(uPaint, vec3(at * 5.0, float(SKY))).g * 1.6 + 0.2, close * (rough ? 0.8 : 0.35));
  if (s.material == PAPER) {
    vec3 p = s.position;
    if (s.normal.z > 0.5) color = texture(uPictures, vec3((p.x - 127.0) / 32.0, (-173.0 - p.y) / 24.0, 0)).rgb;
    else if (s.normal.z < -0.95) color = texture(uPictures, vec3((226.0 - p.x) / 48.0, (-168.0 - p.y) / 34.0, 1)).rgb;
    else if (s.normal.z < -0.5) color = texture(uPictures, vec3((290.0 - p.x) / 12.0, (-194.0 - p.y) / 16.0, 2)).rgb;
  }
  if (s.material == TANK && s.position.z > 2800.0) {
    // Its sides were flat. The wheels and tracks were always painted on.
    vec2 p = s.position.xy;
    float wheel = 1e3;
    for (int i = 0; i < 6; i++) wheel = min(wheel, distance(p, vec2(-103.0 + 34.0 * float(i), -227.0)));
    float belt = max(abs(p.y + 227.0) - 20.0, abs(p.x + 18.0) - 104.0);
    float side = step(0.9, abs(s.normal.z)) * step(p.y, -205.0);
    vec3 dark = vec3(0.13, 0.11, 0.10);
    vec3 run = mix(dark, dark * 2.4, step(0.5, fract(p.x / 9.0)) * step(-5.0, belt));
    run = mix(run, vec3(0.42, 0.38, 0.27) * (0.8 + 0.4 * step(wheel, 6.0)), step(wheel, 14.5) - step(wheel, 11.5) * step(7.5, wheel) * 0.5);
    color = mix(color, run, side * step(belt, 0.0));
  }
  if (s.material == SAND || s.material == CLIFF) {
    float patches = fbm(s.position.xz / 310.0 + s.position.y / 190.0);
    color *= mix(vec3(0.80, 0.76, 0.80), vec3(1.18, 1.08, 0.94), patches);
  }

  vec2 light = texture(uBaked, s.light).rg;
  float lamps = light.r * light.r * 1.5;
  float open = light.g * 1.12;
  float facing = max(dot(s.normal, uSun), 0.0);
  // What faces the low sun gets it all. Flat sand is only grazed, and would look dull.
  float sun = (s.normal.y > 0.6 ? 0.30 + facing * 0.9 : pow(facing, 0.7)) * step(0.001, facing);
  sun *= sunlight(s.position, s.normal) * smoothstep(0.02, 0.25, open);
  vec3 above = skylight(s.normal.y * 0.5 + 0.5);
  vec3 sum = above * open * 0.92 + GOLD * sun * 1.55
    + LAMP * lamps * flicker(s.position) + vec3(0.125, 0.098, 0.088);
  float inside = indoors(s.position);
  if (inside > 0.0) {
    // The lamp on his desk, one over the picture, and what comes in at the door.
    sum += inside * (LAMP * 1.1 * lamp(s.position, s.normal, vec3(250, -150, -2310), 380.0)
      + LAMP * 1.9 * lamp(s.position, s.normal, vec3(143, -160, -2446), 120.0)
      + GOLD * 1.5 * lamp(s.position, s.normal, vec3(262, -180, -2110), 270.0));
  }
  if (s.material == TANK) sum += vec3(0.26, 0.20, 0.18) + LAMP * 1.5 * lamp(s.position, s.normal, vec3(228, -210, 3060), 420.0);
  color *= sum;
  vec3 toward = normalize(s.position - uEye);
  return mix(color, sky(normalize(vec3(toward.x, 0.05, toward.z))) * 0.8, far(s.distance) * 0.8 * smoothstep(0.0, 0.2, open));
}`;

/** Shadows would swallow the whole valley if the hills were as tall as they are. */
const move = /* glsl */ `
vec3 move(vec3 position, vec3 normal, int material) {
  if (uShadowPass && material == CLIFF) position.y = min(position.y, 130.0);
  return position;
}`;

/** 65,536 colours, with the dots that hid how few that is. */
const finish = /* glsl */ `
vec3 finish(vec2 uv, vec2 pixel) {
  vec3 color = texture(uScene, uv).rgb;
  vec2 dot2 = mod(floor(uv * uSize.xy), 4.0);
  const float grid[16] = float[](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  float off = (grid[int(dot2.y) * 4 + int(dot2.x)] + 0.5) / 16.0 - 0.5;
  vec3 steps = vec3(31.0, 63.0, 31.0);
  return floor(color * steps + 0.5 + off) / steps;
}`;

export const makeLook = (layers: (kit: Kit) => Layer[]): Look => ({
  lines: 600,
  soft: true,
  samples: 0,
  shadow: 2048,
  live: true,
  sun: [-0.36, 0.36, -0.9],
  shared,
  sky,
  surface,
  move,
  finish,
  async setup(kit): Promise<Extras> {
    return {
      textures: {
        uPaint: kit.texture({ from: paintAll(), mips: true }),
        uPictures: kit.texture({ from: await hang(kit.map), mips: true, clamp: true }),
      },
      layers: layers(kit),
    };
  },
});
