import type { Kit, Layer } from '../../../look';
import { HIGH, lip, LOW } from './course';
import { BURSTS, type Ripples } from './ripples';

const STRANDS = 22;
const ROWS = 46;

/** Lets water go at the edge and writes down where it goes, rocks and all. */
function drop({ map }: Kit) {
  const at = (x: number, z: number) => map.ground.at(x, z);
  const corners: number[] = [];
  for (let s = 0; s <= STRANDS; s++) {
    const across = (s / STRANDS) * 2 - 1;
    const path: number[][] = [];
    let [x, y, z] = [lip.x - 26, HIGH + 0.6, lip.z + across * lip.half];
    // Faster in the middle, and it draws together as it falls.
    let [vx, vy] = [58 - 16 * across * across + Math.sin(s * 2.4) * 5, 0];
    const vz = -across * 7 + Math.sin(s * 1.7) * 4;
    let hit = 0;
    for (let t = 0; t < 2.4 && y > LOW - 3; t += 1 / 240) {
      path.push([x, y, z, t, hit]);
      if (x > lip.x + 1) vy -= 620 / 240;
      [x, y, z] = [x + vx / 240, y + vy / 240, z + (y < HIGH - 4 ? vz / 240 : 0)];
      hit = Math.max(0, hit - 1 / 60);
      let ground = at(x, z);
      if (y > HIGH - 1 && ground > y) ground = y - 3;
      if (ground + 3.5 <= y) continue;
      // Over a hump it slides, against a wall it stays outside.
      if (ground - y < 14) {
        if (vy < -140) [hit, vx] = [1, vx + 26];
        y = ground + 3.5;
        vy = Math.max(vy, -40);
      }
      for (let k = 0; k < 90 && at(x, z) + 3.5 > y; k++) x += 1;
    }
    path.push([x, LOW - 3, z, path[path.length - 1][3], 1]);
    // Rows an equal time apart, so the pattern on them falls as water does.
    for (let r = 0; r <= ROWS; r++) {
      const [px, py, pz, t, h] = path[Math.round((r / ROWS) * (path.length - 1))];
      corners.push(px, py, pz, across, t, h);
    }
  }
  const index: number[] = [];
  for (let s = 0; s < STRANDS; s++)
    for (let r = 0; r < ROWS; r++) {
      const a = s * (ROWS + 1) + r;
      index.push(a, a + 1, a + ROWS + 1, a + ROWS + 1, a + 1, a + ROWS + 2);
    }
  const every = (from: number) =>
    new Float32Array(corners.filter((_, i) => (from ? i % 6 > 2 : i % 6 < 3)));
  const foot = corners.slice(
    (STRANDS / 2) * (ROWS + 1) * 6 + ROWS * 6,
    (STRANDS / 2) * (ROWS + 1) * 6 + ROWS * 6 + 3
  );
  return { point: every(0), flow: every(1), index: new Uint16Array(index), foot };
}

const soft = /* glsl */ `
/** Nothing solid cuts through mist with a line. */
float gentle(vec3 p, float room) {
  return smoothstep(0.0, room, distance(worldAt(gl_FragCoord.xy * uSize.zw), uEye) - distance(p, uEye));
}`;

export function fall(kit: Kit): Layer[] {
  const { point, flow, index, foot } = drop(kit);
  const puffs = kit.small ? 26 : 60;
  const square = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  return [
    {
      // Three sheets, one behind the other, each with its own holes.
      kind: 'glass',
      blend: 'mix',
      both: true,
      attributes: { aPoint: { data: point, size: 3 }, aFlow: { data: flow, size: 3 } },
      index,
      instances: kit.small ? 2 : 3,
      vertex: /* glsl */ `
in vec3 aPoint, aFlow;
out vec3 vPoint, vFlow, vSky, vHaze;
out float vSheet, vSun, vClear;
void main() {
  vSheet = float(gl_InstanceID);
  vFlow = aFlow;
  float free = smoothstep(0.35, 0.8, aFlow.y);
  vPoint = aPoint + vec3(vSheet * 5.0 * free, 0, (vSheet - 1.0) * 2.5 * free);
  vPoint.z += (noise(vec2(aFlow.x * 3.0 + vSheet * 9.0, (aFlow.y - uTime) * 2.2)) - 0.5) * 7.0 * free;
  // Light changes slowly across a sheet of water. Its corners are plenty to ask at.
  // A leaf far away must not put it out: the evening sun always finds the fall.
  vSun = 0.8 + 0.2 * sunlight(vPoint + vec3(6, 0, 0), vec3(0, 1, 0));
  vSky = ambient(vPoint, vec3(0.9, 0.3, 0.3));
  vHaze = air(vec3(0), vPoint);
  vClear = air(vec3(1), vPoint).x - vHaze.x;
  gl_Position = uViewProjection * vec4(vPoint, 1.0);
}`,
      fragment: /* glsl */ `
in vec3 vPoint, vFlow, vSky, vHaze;
in float vSheet, vSun, vClear;
void main() {
  // Water that left the edge at one moment keeps its shape all the way down.
  float born = vFlow.y - uTime * mix(1.0, 0.35, uWind.w), t = vFlow.y;
  float side = vFlow.x + vSheet * 0.37;
  float ropes = texture(uLace, vec2(side * 0.42, born * 0.30 + vSheet * 0.3)).b;
  float threads = texture(uLace, vec2(side * 1.5 + ropes * 0.16, born * 0.55 + ropes * 0.1)).b;
  float drops = texture(uLace, vec2(side * 2.9 + threads * 0.1, born * 1.35)).a;
  float body = smoothstep(0.22, 0.78, ropes * 0.6 + threads * 0.4);
  float loose = smoothstep(0.40, 1.05, t);
  // It leaves the edge as one piece of glass and comes down as rope, thread and rain.
  float reach = 0.80 + (ropes - 0.5) * 0.7 + (threads - 0.5) * 0.5 * loose;
  float rim = smoothstep(reach + 0.16, reach - 0.10, abs(vFlow.x));
  float white = clamp(body * mix(0.7, 1.15, loose) + vFlow.z * 0.5 + (drops - 0.4) * 0.5 * loose, 0.0, 1.0);
  float thick = mix(0.80, smoothstep(0.18, 0.62, body + (drops - 0.45) * 0.55), loose * 0.92);
  float alpha = rim * thick * smoothstep(0.30, 0.46, t) * mix(0.45, 0.95, white) * (vSheet > 0.5 ? 0.12 + 0.55 * loose : 1.0) * smoothstep(${LOW}.0 - 2.0, ${LOW}.0 + 16.0, vPoint.y);
  vec3 n = normalize(vec3(1.0, 0.25, (body - 0.5) * 2.2));
  if (alpha < 0.01) discard;
  float sun = vSun;
  vec3 light = vSky;
  // Lit from the front, and glowing when the sun stands behind it.
  float through = pow(max(dot(normalize(vPoint - uEye), uSun), 0.0), 4.0);
  vec3 foam = vec3(0.60, 0.86, 1.22) * (light * 0.8 + SUN * sun * (0.27 + 0.30 * max(dot(n, uSun), 0.0) + through * 0.9)) * (0.16 + 0.95 * white * white);
  vec3 glass = vec3(0.10, 0.22, 0.20) * (light + SUN * sun * 0.4) + pow(max(dot(n, normalize(uSun - normalize(vPoint - uEye))), 0.0), 60.0) * SUN * sun;
  vec3 color = mix(glass, foam, max(white, loose * 0.45));
  oColor = vec4(color * vClear + vHaze, alpha);
}`,
    },
    {
      // What the fall breathes out. With the low sun behind you there is a rainbow in it.
      kind: 'glass',
      blend: 'mix',
      both: true,
      mode: 'strip',
      attributes: {
        aCorner: { data: square, size: 2 },
        aSeed: { data: new Float32Array(puffs * 4).map(() => Math.random()), size: 4, each: 1 },
      },
      values: { uFoot: new Float32Array(foot) },
      when: ({ eye }) => Math.hypot(eye[0] - 300, eye[2] + 735) < 1500,
      vertex: /* glsl */ `
in vec2 aCorner;
in vec4 aSeed;
uniform vec3 uFoot;
out vec3 vPoint;
out vec2 vCorner;
out float vAge, vTurn;
flat out float vThrown;
flat out vec3 vLight, vHaze;
flat out float vSun, vClear;
void main() {
  // Half of it is thrown up where the water lands, the rest hangs in the air.
  vThrown = step(aSeed.y, 0.5);
  float age = fract(aSeed.x + uTime * mix(mix(0.10, 0.17, aSeed.y), mix(0.9, 1.5, aSeed.y * 2.0) * mix(1.0, 0.4, uWind.w), vThrown));
  vec2 way = vec2(0.25 + aSeed.z, (aSeed.w - 0.5) * 1.9);
  vec3 p = uFoot + vec3(way.x * 95.0, 0, way.y * 95.0) * sqrt(age) + vec3(uWind.x, 0, uWind.y) * age * age * 60.0;
  p.y = ${LOW}.0 + 10.0 + (55.0 + 95.0 * aSeed.y) * age * (1.35 - way.x * 0.7);
  float size = mix(16.0, 70.0, sqrt(age)) * mix(0.7, 1.2, aSeed.w);
  if (vThrown > 0.5) {
    p = uFoot + vec3(way.x * 26.0 - 12.0, 0, (aSeed.w - 0.5) * 62.0) * (0.5 + age);
    p.y = ${LOW}.0 + 3.0 + mix(60.0, 130.0, aSeed.z) * age - 95.0 * age * age;
    size = mix(9.0, 24.0, age);
  }
  vec3 view = normalize(p - uEye), right = normalize(cross(view, vec3(0, 1, 0))), up = cross(right, view);
  vPoint = p + (right * aCorner.x + up * aCorner.y) * size;
  vSun = 0.8 + 0.2 * sunlight(p, vec3(0, 1, 0));
  vLight = ambient(p, vec3(0, 1, 0));
  vHaze = air(vec3(0), p);
  vClear = air(vec3(1), p).x - vHaze.x;
  vCorner = aCorner;
  vAge = age;
  vTurn = aSeed.w * 6.28;
  gl_Position = uViewProjection * vec4(vPoint, 1.0);
}`,
      fragment: /* glsl */ `${soft}
in vec3 vPoint;
in vec2 vCorner;
in float vAge, vTurn;
flat in float vThrown;
flat in vec3 vLight, vHaze;
flat in float vSun, vClear;
void main() {
  float r = dot(vCorner, vCorner);
  if (r > 1.0) discard;
  float c = cos(vTurn + vAge * 0.8), s = sin(vTurn + vAge * 0.8);
  float wool = texture(uLace, mat2(c, s, -s, c) * vCorner * 0.13 + vTurn).b;
  float thick = (1.0 - r) * (1.0 - r) * smoothstep(0.30, 0.75, wool + 0.12) * smoothstep(0.0, 0.12, vAge) * smoothstep(1.0, 0.45, vAge);
  if (thick < 0.01) discard;
  vec3 view = normalize(vPoint - uEye);
  float sun = vSun;
  float g = max(dot(view, uSun), 0.0);
  vec3 color = vec3(0.72, 0.90, 1.16) * (vLight + SUN * sun * (0.30 + 1.2 * pow(g, 6.0)));
  // Where rainbows are: 42 degrees around the shadow of your head.
  float angle = degrees(acos(clamp(dot(view, -uSun), -1.0, 1.0)));
  vec3 bow = exp(-pow((angle - vec3(42.3, 41.4, 40.4)) / 0.62, vec3(2)))
    + 0.35 * exp(-pow((angle - vec3(50.6, 52.0, 53.6)) / 0.9, vec3(2)));
  color += bow * SUN * vec3(0.8, 1.1, 2.1) * sun * 0.42;
  oColor = vec4(color * vClear + vHaze, thick * mix(0.21, 0.75, vThrown) * gentle(vPoint, mix(26.0, 6.0, vThrown)) * smoothstep(20.0, 170.0, distance(vPoint, uEye)));
}`,
    },
  ];
}

/** Drops, where someone steps into it or jumps. */
export function spray({ small }: Kit, ripples: Ripples): Layer {
  const each = small ? 16 : 34;
  const seeds = Array.from({ length: BURSTS * each }, (_, i) => [
    Math.floor(i / each),
    Math.random(),
    Math.random(),
    Math.random(),
  ]);
  return {
    kind: 'glass',
    blend: 'mix',
    both: true,
    mode: 'strip',
    attributes: {
      aCorner: { data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 },
      aSeed: { data: new Float32Array(seeds.flat()), size: 4, each: 1 },
    },
    values: { uBursts: ripples.bursts },
    when: ({ time }) => time - ripples.bursts[2] < 1.2,
    vertex: /* glsl */ `
in vec2 aCorner;
in vec4 aSeed;
uniform vec4 uBursts[${BURSTS}];
out vec3 vPoint;
out vec2 vCorner;
flat out float vSun;
void main() {
  vec4 burst = uBursts[int(aSeed.x)];
  float t = uTime - burst.z, hard = sqrt(burst.w);
  float turn = aSeed.y * 6.28318, out_ = mix(22.0, 70.0, aSeed.z) * hard;
  vec3 v = vec3(cos(turn) * out_, mix(70.0, 235.0, aSeed.w * aSeed.w) * hard, sin(turn) * out_);
  vec3 p = vec3(burst.x + cos(turn) * 9.0, ${LOW}.0, burst.y + sin(turn) * 9.0) + v * t - vec3(0, 330.0, 0) * t * t;
  v.y -= 660.0 * t;
  vec3 view = normalize(p - uEye), along = normalize(v - view * dot(v, view) + 1e-3), side = cross(along, view);
  float size = mix(0.22, 0.85, aSeed.z * aSeed.y) * min(1.0, 0.5 + hard * 0.6);
  vPoint = p + side * aCorner.x * size + along * aCorner.y * (size + length(v) * 0.006);
  vCorner = aCorner;
  vSun = sunlight(p, vec3(0, 1, 0));
  gl_Position = t < 0.0 || t > 1.2 || p.y < ${LOW}.0 - 0.5 ? vec4(2, 2, 2, 1) : uViewProjection * vec4(vPoint, 1.0);
}`,
    fragment: /* glsl */ `
in vec3 vPoint;
in vec2 vCorner;
flat in float vSun;
void main() {
  float r = dot(vCorner, vCorner);
  if (r > 1.0) discard;
  vec3 view = normalize(vPoint - uEye), n = vec3(vCorner, sqrt(1.0 - r));
  float sun = vSun;
  vec3 color = heaven(vec3(view.x, abs(view.y) + n.y * 0.4 + 0.1, view.z)) * (0.45 + 0.4 * n.y) + SUN * sun * (0.12 + 1.3 * pow(max(dot(n, normalize(vec3(0.4, 0.8, 0.5))), 0.0), 12.0));
  oColor = vec4(air(color, vPoint), 0.75 * (1.0 - r * r) * smoothstep(18.0, 60.0, distance(vPoint, uEye)));
}`,
  };
}
