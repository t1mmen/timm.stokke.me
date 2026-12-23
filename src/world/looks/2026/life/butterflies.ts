import type { Kit, Layer } from '../../../look';
import { Crowd } from './crowd';
import { alive, Shape } from './shared';

// Half a butterfly seen from above: out along the wing, back along the body.
// prettier-ignore
const wings = [
  [[0.3, -0.25], [0, -0.12], [0.45, -0.78], [0.86, -0.98], [1.04, -0.86], [0.98, -0.5], [0.72, -0.1], [0.05, 0.05]],
  [[0.32, 0.22], [0.04, -0.02], [0.7, -0.04], [0.84, 0.2], [0.72, 0.52], [0.46, 0.66], [0.34, 0.95], [0.2, 0.6], [0.03, 0.3]],
];

function butterfly() {
  const shape = new Shape({ aWing: 4 });
  for (const side of [-1, 1])
    for (const [[x, z], ...rim] of wings) {
      const middle = shape.corner(x, z, side, 0);
      const edge = rim.map(([x, z]) => shape.corner(x, z, side, x < 0.06 ? 0 : 1));
      edge.slice(1).forEach((corner, i) => shape.face(middle, edge[i], corner));
    }
  const body = [-0.42, 0.5].flatMap(z => [-0.05, 0.05].map(x => shape.corner(x, z, 0, 0)));
  shape.face(body[0], body[1], body[2], body[1], body[3], body[2]);
  return shape.layer;
}

/** They keep to the flowers. */
export function butterflies({ gl, small }: Kit, drifts: number[]): Layer {
  const homes = drifts.filter((_, i) => i % (small ? 12 : 8) < 4);
  return new Crowd(gl, new Float32Array(homes), 130).draw(
    {
      ...butterfly(),
      both: true,
      vertex: /* glsl */ `
${alive}
in vec4 aWing;
out vec3 vLight, vSheen;
out vec3 vWing;
flat out float vKind;
vec3 flight(vec3 home, float s, float t) {
  return home + vec3(
    sin(t * 0.41 + s) * 62.0 + sin(t * 1.33 + s * 3.0) * 20.0,
    44.0 + sin(t * 0.73 + s * 5.0) * 17.0 + sin(t * 3.1 + s) * 5.0,
    cos(t * 0.37 + s * 2.0) * 62.0 + cos(t * 1.21 + s * 4.0) * 20.0);
}
void main() {
  vec4 home = place();
  float s = hash(home.xz) * 40.0, t = uTime * uPace + s * 9.0;
  vec3 p = flight(home.xyz, s, t), next = flight(home.xyz, s, t + 0.06);
  vec2 way = normalize(next.xz - p.xz);
  p.y = max(p.y, ground(p.xz).x + 20.0);
  // Up and away from a big thing with a face.
  vec3 off = p - uEye;
  p += normalize(off + vec3(0, 14, 0)) * smoothstep(85.0, 15.0, length(off)) * 60.0;
  float beat = t * 19.0 + sin(t * 1.7) * 5.0, open = 0.45 + 0.85 * sin(beat);
  p.y -= cos(beat) * 1.6;
  float size = 5.4 * smoothstep(620.0, 480.0, distance(p, uEye));
  float a = open * abs(aWing.z);
  vec3 c = vec3(aWing.x * cos(a) * (aWing.z == 0.0 ? 1.0 : aWing.z), aWing.x * sin(a) * abs(aWing.z), aWing.y);
  vec3 n = vec3(-sin(a) * aWing.z, cos(a), 0);
  c.yz = turned(c.yz, 0.35); n.yz = turned(n.yz, 0.35);
  vec3 ahead = vec3(way.x, 0, way.y), right = vec3(-way.y, 0, way.x);
  p += (right * c.x + vec3(0, 1, 0) * c.y - ahead * c.z) * size;
  n = right * n.x + vec3(0, 1, 0) * n.y - ahead * n.z;
  float sun = sunAt(p + uSun * 9.0);
  vec3 view = normalize(uEye - p);
  vLight = ambient(p, vec3(0, 1, 0)) + SUN * sun * (0.45 + 0.55 * abs(dot(n, uSun)));
  // A morpho is only blue from the right side.
  vSheen = vec3(0.02, 0.22, 0.95) * pow(abs(dot(n, normalize(view + uSun))), 3.0) * step(0.0, dot(view, n)) * (0.25 + sun);
  vWing = vec3(aWing.xy, abs(aWing.z) < 0.5 ? 2.0 : aWing.w);
  vKind = floor(fract(s * 1.7) * 4.0);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
      fragment: /* glsl */ `
in vec3 vLight, vSheen, vWing;
flat in float vKind;
void main() {
  float rim = smoothstep(0.70, 0.80, vWing.z), dots = smoothstep(0.30, 0.18, length(fract(vWing.xy * 7.0) - 0.5)) * smoothstep(0.78, 0.84, vWing.z) * smoothstep(0.99, 0.94, vWing.z);
  vec3 color = vKind < 2.0 ? vec3(0.02, 0.13, 0.62) : vKind < 3.0 ? vec3(0.92, 0.32, 0.02) : vec3(0.92, 0.80, 0.30);
  float vein = smoothstep(0.045, 0.0, abs(fract(atan(vWing.y + 0.1, vWing.x) * 2.6) - 0.5) * vWing.x) * (vKind == 2.0 ? 0.85 : 0.25);
  color = mix(color * (1.0 - vein), vec3(0.012, 0.010, 0.012), rim) + dots * 0.7;
  if (vWing.z > 1.2) color = vec3(0.02, 0.015, 0.01);
  oColor = vec4(color * vLight + (vKind < 2.0 ? vSheen * (1.0 - rim) * 2.2 : vec3(0)), 1.0);
}`,
    },
    0,
    620
  );
}
