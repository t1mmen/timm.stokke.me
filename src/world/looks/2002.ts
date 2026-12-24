import type { Look } from '../look';
import { tiled, tiles } from './1998/paint';
import { rain } from './2002/rain';
import { crowns } from './2000/crowns';

/** The first pixel shaders: a wet grey night, bumps on everything, and a torch to show them off. */
const lean = new Float32Array(3);

export default {
  lines: 640,
  soft: true,
  // This "sun" stands straight above: its shadow map knows where the rain gets in.
  sun: [0.02, 1, 0.01],
  shadow: 1024,
  hide: ['leaves'],
  shared: /* glsl */ `
${tiled}
uniform vec3 uBeam;
uniform float uStorm;
const vec3 LAMP = vec3(1.0, 0.76, 0.46);
const vec3 MURK = vec3(0.285, 0.292, 0.282);
vec3 torchAt() { return uEye + vec3(0, -14, 0); }
/** How much of the torch's light gets here. */
float torch(vec3 p) {
  vec3 to = p - torchAt();
  float far = length(to), off = acos(clamp(dot(to / far, uBeam), -1.0, 1.0));
  float rings = 0.88 + 0.12 * sin(off * 70.0);
  return (smoothstep(0.36, 0.24, off) * rings + 0.10 * smoothstep(0.62, 0.3, off)) / (1.0 + far * far / 260000.0);
}
vec3 murky(vec3 color, vec3 p) {
  float far = distance(p, uEye);
  float thick = 1.0 - exp(-far / 1050.0 * mix(1.25, 0.75, smoothstep(-150.0, 250.0, p.y)));
  return mix(color, MURK * (1.0 + uStorm * 1.6), thick);
}`,
  sky: /* glsl */ `
vec3 sky(vec3 d) {
  vec2 p = d.xz / (max(d.y, 0.0) + 0.25);
  float cloud = fbm(p * 1.3 + uTime * 0.02 + fbm(p * 2.2 - uTime * 0.015));
  vec3 color = mix(vec3(0.115, 0.125, 0.135), vec3(0.42, 0.42, 0.40), smoothstep(0.25, 0.75, cloud));
  color += uStorm * vec3(0.55, 0.60, 0.62) * smoothstep(0.35, 0.7, cloud);
  return mix(MURK * (1.0 + uStorm * 1.6), color, smoothstep(0.0, 0.4, d.y));
}`,
  surface: /* glsl */ `
vec3 surface(Surface s) {
  vec4 paint = tile(s);
  float open_ = sunlight(s.position, s.normal);

  // Which way the bumps lean, from how the height changes to the next pixel.
  vec3 px = dFdx(s.position), py = dFdy(s.position);
  vec3 a = cross(py, s.normal), b = cross(s.normal, px);
  float area = dot(px, a);
  float deep = 3.2 * smoothstep(900.0, 200.0, s.distance);
  vec3 slope = sign(area) * (dFdx(paint.a) * a + dFdy(paint.a) * b);
  vec3 n = normalize(abs(area) * s.normal - deep * slope);

  float flat_ = smoothstep(0.97, 0.995, s.normal.y) * open_;
  float puddle = flat_ * smoothstep(0.47, 0.53, fbm(s.position.xz * 0.011));
  if (puddle > 0.0) {
    // Rings where the drops land.
    vec2 cell = floor(s.position.xz / 14.0), in_ = fract(s.position.xz / 14.0) - 0.5;
    float seed = hash(cell), age = fract(uTime * 1.3 + seed);
    vec2 off = in_ - (vec2(hash(cell + 7.0 + floor(uTime * 1.3 + seed)), hash(cell + 3.0)) - 0.5) * 0.4;
    float far = length(off);
    float ripple = sin((far - age * 0.4) * 60.0) * smoothstep(0.08, 0.0, abs(far - age * 0.4)) * (1.0 - age);
    n = normalize(mix(n, normalize(vec3(0, 1, 0) + vec3(off.x, 0, off.y) / (far + 0.01) * ripple * 0.35), puddle));
  }
  float wet = mix(0.55, 1.0, open_);
  vec3 view = normalize(uEye - s.position), lamp = normalize(torchAt() - s.position);
  float beam = torch(s.position);
  vec3 color = mix(vec3(dot(paint.rgb, vec3(0.35, 0.5, 0.15))), paint.rgb, 0.55) * mix(1.0, 0.45, puddle);
  vec3 old = baked(s);
  vec3 cold = mix(vec3(dot(old, vec3(0.33))), old, 0.35) * vec3(0.62, 0.70, 0.72) + (0.17 + 0.55 * uStorm) * open_ * (0.4 + 0.6 * n.y);
  vec3 light = cold * (0.55 + 0.45 * n.y) + LAMP * beam * max(dot(n, lamp), 0.0) * 5.0;
  float glint = pow(max(dot(n, normalize(view + lamp)), 0.0), 48.0);
  float edge = 0.04 + 0.14 * puddle + 0.7 * pow(1.0 - max(dot(view, n), 0.0), 4.0);
  vec3 shine = LAMP * beam * glint * (1.0 + paint.a * 2.0 + puddle * 3.0) * 1.1;
  shine += sky(reflect(-view, n)) * edge * mix(0.35, 1.0, puddle) * open_;
  return murky(color * light + shine * wet, s.position);
}`,
  finish: /* glsl */ `
vec3 finish(vec2 uv, vec2 pixel) {
  vec3 color = texture(uScene, uv).rgb;
  float grey = dot(color, vec3(0.3, 0.6, 0.1));
  color = mix(vec3(grey), color, 0.86);
  float edge = length((uv - 0.5) * vec2(1.1, 1.0));
  return color * (1.0 - 0.75 * smoothstep(0.35, 0.95, edge)) * 1.12 + (hash(pixel + fract(uTime) * 91.0) - 0.5) * 0.035;
}`,
  setup(kit) {
    lean.fill(0);
    return {
      textures: { uTiles: kit.texture({ from: tiles(), mips: true }) },
      values: {
        // The hand lags a little behind the eyes.
        uBeam: ({ ahead, lapse }) => {
          const pull = 1 - Math.exp(-lapse * 7);
          for (let k = 0; k < 3; k++) lean[k] += (ahead[k] - lean[k]) * pull;
          const size = Math.hypot(lean[0], lean[1], lean[2]) || 1;
          for (let k = 0; k < 3; k++) lean[k] /= size;
          return lean;
        },
        // Far lightning: one slow swell every quarter of a minute, never a flash.
        uStorm: ({ time }) => (kit.calm ? 0 : 0.5 * Math.exp(-(((time % 17) - 9) ** 2) * 6)),
      },
      layers: [
        crowns(
          kit,
          4,
          /* glsl */ `
void main() {
  vec4 leaf = texture(uTreetop, vUv);
  if (leaf.a < 0.45) discard;
  vec3 n = normalize(vAt - vMiddle), lamp = normalize(torchAt() - vAt);
  vec3 color = leaf.rgb * (vec3(0.22, 0.25, 0.25) * (1.1 + n.y + uStorm * 3.0) + LAMP * torch(vAt) * (0.35 + 0.65 * max(dot(n, lamp), 0.0)) * 5.0);
  oColor = vec4(murky(color, vAt), 1.0);
}`
        ),
        rain(kit),
      ],
    };
  },
} satisfies Look;
