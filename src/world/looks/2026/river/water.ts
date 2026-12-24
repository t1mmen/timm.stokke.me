import type { Layer } from '../../../look';
import { HIGH, LOW, river } from './course';
import type { Ripples } from './ripples';

/** Squares of still water wherever there is some, a little way into the banks. */
function sheet() {
  const map = river();
  const corners: number[] = [];
  const size = map.cell * 2;
  for (let j = 0; j < map.height / 2; j++)
    for (let i = 0; i < map.width / 2; i++) {
      const [x, z] = [map.west + i * size, map.north + j * size];
      if (map.edge(x + map.cell, z + map.cell) > 24) continue;
      const up = x < 256 && z < -640;
      // Below the edge the fall takes over.
      if (!up && x < 256 && z < -640) continue;
      const y = up ? HIGH : LOW;
      const [e, s] = [up ? Math.min(x + size, 262) : x + size, z + size];
      corners.push(x, y, z, x, y, s, e, y, z, e, y, z, x, y, s, e, y, s);
    }
  return new Float32Array(corners);
}

export const water = (ripples: Ripples, floor: Layer['floor']): Layer => ({
  floor,
  kind: 'glass',
  both: true,
  attributes: { aPosition: { data: sheet(), size: 3 } },
  values: { uPool: ripples.place, uSpan: ({ span }) => span! },
  textures: { uRipples: ripples.texture },
  when: frame => (ripples.step(frame), true),
  vertex: /* glsl */ `
in vec3 aPosition;
out vec3 vPoint;
void main() {
  vPoint = aPosition;
  gl_Position = uViewProjection * vec4(aPosition, 1.0);
}`,
  fragment: /* glsl */ `
in vec3 vPoint;
uniform sampler2D uRipples;
uniform vec4 uPool;
uniform vec2 uSpan;

float depthAt(vec2 uv) {
  float d = textureLod(uDepth, uv, 0.0).r * 2.0 - 1.0;
  return 1.0 / (uInverse[2][3] * d + uInverse[3][3]);
}

/** The picture itself, as far as it has it, and the sky behind. */
vec3 around(vec3 p, vec3 d) {
  vec3 color = sky(d);
  vec4 from = uViewProjection * vec4(p, 1.0), along = uViewProjection * vec4(d, 0.0);
  float far = 9.0, step = 9.0, before = 0.0;
  for (int i = 0; i < 15; i++) {
    vec4 q = from + along * far;
    if (q.w < 4.0) return color;
    vec2 uv = q.xy / q.w * 0.5 + 0.5;
    if (uv.x < uSpan.x || uv.x > uSpan.y || uv.y > 1.0 || uv.y < 0.0) return color;
    float behind = q.w - depthAt(uv);
    if (behind > 0.0) {
      if (behind > step * 1.5 + 30.0) { before = far; step *= 1.38; far += step; continue; }
      float a = before, b = far;
      for (int k = 0; k < 4; k++) {
        float m = (a + b) * 0.5;
        q = from + along * m;
        uv = q.xy / q.w * 0.5 + 0.5;
        if (q.w > depthAt(uv)) b = m; else a = m;
      }
      // Nothing is known beyond the edge of the picture, or past the cut: ease over to the sky.
      vec2 rim = smoothstep(vec2(uSpan.x, 0), vec2(uSpan.x + 0.05, 0.05), uv) * smoothstep(vec2(uSpan.y, 1), vec2(uSpan.y - 0.05, 0.95), uv);
      return mix(color, textureLod(uScene, uv, 0.0).rgb, rim.x * rim.y);
    }
    before = far;
    step *= 1.38;
    far += step;
  }
  return color;
}

vec3 mirror(vec3 p, vec3 d) {
  vec3 color = around(p, d);
  // The fall is drawn after the water, so the picture does not have it yet.
  float to = (278.0 - p.x) / d.x;
  if (p.y < 0.0 && d.x < 0.0 && to < 900.0) {
    vec3 q = p + d * to;
    float side = abs(q.z + 735.0) / 24.0;
    if (q.y < 160.0) color = mix(color, vec3(0.8, 0.86, 0.88) * (ambient(q, vec3(1, 0, 0)) + SUN * 0.5) * (0.55 + 0.7 * texture(uLace, vec2(q.z * 0.02, q.y * 0.002 + uTime * 0.5)).b), smoothstep(1.2, 0.6, side) * 0.9);
  }
  return color;
}

/** Light that the waves bend together on the bottom. */
float dance(vec2 p, vec2 flow) {
  float a = texture(uLace, p * 0.0125 + uTime * vec2(0.021, 0.013) - flow * uTime * 0.02).a;
  float b = texture(uLace, p.yx * 0.0104 - uTime * vec2(0.017, 0.023)).a;
  float both = min(a, b);
  return both * both * both * 5.2;
}

void main() {
  vec2 uv = gl_FragCoord.xy * uSize.zw;
  vec4 here = riverAt(vPoint.xz);
  vec2 flow = here.yz;
  float wild = here.w;
  float away = distance(vPoint, uEye);
  vec3 view = (vPoint - uEye) / away;

  // The pattern is carried along the stream, and starts over before it is pulled apart:
  // two copies, one always fading in while the other goes.
  vec2 lean = vec2(0);
  float net = 0.0;
  float odd = noise(vPoint.xz * 0.02) * 0.6;
  for (int i = 0; i < 2; i++) {
    float t = uTime * mix(0.42, 0.16, uWind.w) + float(i) * 0.5 + odd, age = fract(t);
    vec2 q = vPoint.xz - flow * (age - 0.5) * 105.0 + floor(t) * 37.0;
    float share = 1.0 - abs(age * 2.0 - 1.0);
    vec4 fine = texture(uLace, q * 0.0098), broad = texture(uLace, q.yx * 0.0031 + 0.3);
    lean += ((fine.xy - 0.5) * mix(0.5, 1.5, wild) + (broad.yx - 0.5) * 0.75) * share;
    // Foam is torn, never a clean net: bend it with the waves and let whole patches go.
    vec2 torn = q + (broad.xy - 0.5) * 34.0 + (fine.yx - 0.5) * 13.0;
    float strands = texture(uLace, torn * 0.0105).a * 0.62 + texture(uLace, torn.yx * 0.027 + 0.2).a * 0.5;
    net += strands * mix(1.12, 0.58, smoothstep(0.38, 0.66, broad.b)) * share;
  }
  // Far away many waves share a pixel, and together they are flat.
  float calm = 1.0 / (1.0 + away * 0.0011);
  vec2 slope = lean * (0.10 + 0.17 * min(1.2, length(flow)) + wild * 0.10) * calm * mix(1.0, 0.5, uWind.w);
  slope += (texture(uLace, vPoint.zx * 0.041 - flow.yx * uTime * 0.9 + uTime * 0.02).xy - 0.5) * 0.16 * smoothstep(700.0, 60.0, away) * (0.35 + length(flow));
  vec2 at = (vPoint.xz - uPool.xy) * uPool.z;
  vec4 wave = all(greaterThan(at, vec2(0.01))) && all(lessThan(at, vec2(0.99))) && vPoint.y < 0.0 ? texture(uRipples, at) : vec4(0);
  slope += wave.xy * 1.25 / (1.0 + length(wave.xy) * 1.6);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

  // Down into it. What stands above the water must not bend with it.
  float straight = max(0.0, distance(worldAt(uv), uEye) - away);
  vec2 aside = vec2(dot(n.xz, vec2(uViewProjection[0][0], uViewProjection[2][0])), dot(n.xz, vec2(uViewProjection[0][1], uViewProjection[2][1])));
  vec2 bent = uv - aside * 0.07 * min(1.0, straight / 26.0) / (1.0 + away * 0.004);
  vec3 bed = worldAt(bent);
  if (bed.y > vPoint.y + 0.5) { bent = uv; bed = worldAt(uv); }
  float thick = distance(bed, vPoint);
  float deep = max(0.0, vPoint.y - bed.y);
  float sun = sunlight(vPoint, vec3(0, 1, 0));
  vec3 below = textureLod(uScene, bent, 0.0).rgb;
  below *= 1.0 + dance(bed.xz + uSun.xz * deep, flow) * sun * smoothstep(1.0, 9.0, deep) * vec3(1.0, 1.05, 0.95) * exp(-away * 0.0012);
  vec3 through = exp(-thick * vec3(0.040, 0.0150, 0.0180));
  vec3 body = vec3(0.018, 0.088, 0.072) * (ambient(vPoint, vec3(0, 1, 0)) + SUN * 0.32 * (0.25 + 0.75 * sun));
  below = below * through + body * (1.0 - through);

  float facing = max(dot(-view, n), 0.0);
  float shine = 0.035 + 0.965 * pow(1.0 - facing, 5.0);
  vec3 bounce = reflect(view, n);
  bounce.y = abs(bounce.y) + 0.02;
  // Looking down, water mirrors next to nothing: do not search the picture for that.
  bounce = normalize(bounce);
  vec3 above = shine < 0.075 ? sky(bounce) : vec3(0);
  if (shine > 0.055) above = mix(above, mirror(vPoint, bounce), smoothstep(0.055, 0.075, shine));
  vec3 color = mix(below, above, shine);
  // The sun on a thousand small waves.
  vec3 between = normalize(uSun - view);
  float sharp = mix(900.0, 260.0, min(1.0, away * 0.0012));
  color += SUN * sun * pow(max(dot(n, between), 0.0), sharp) * sharp * 0.013 * (0.2 + shine);

  // Foam: where it is wild, along the edges, and where someone just walked.
  float shore = smoothstep(5.0, 0.0, deep) * 0.42 * min(1.0, length(flow));
  float froth = clamp(wild * 0.62 + min(0.22, length(flow) * 0.24) + smoothstep(70.0, 25.0, distance(vPoint.xz, vec2(304, -737))) * 0.8 * step(vPoint.y, 0.0) + shore + wave.w * 0.75 + max(0.0, wave.z) * 0.05, 0.0, 1.25);
  float foam = smoothstep(1.02 - froth * 0.72, 1.22 - froth * 0.62, net);
  color = mix(color, vec3(0.80, 0.86, 0.86) * (ambient(vPoint, vec3(0, 1, 0)) + SUN * 0.44 * sun), foam * 0.88);
  oColor = vec4(air(color, vPoint), 1.0);
  // No line where it meets the land.
  oColor.rgb = mix(textureLod(uScene, uv, 0.0).rgb, oColor.rgb, smoothstep(0.0, 2.2, max(deep, straight * 0.4)));
}`,
});
