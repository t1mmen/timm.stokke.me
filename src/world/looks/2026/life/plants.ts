import type { Kit, Layer } from '../../../look';
import { dice } from '../../../../lib/math';
import { Crowd } from './crowd';
import { add, alive, cross, ford, pool, readers, Shape, unit, type V } from './shared';

/** An arching leaf stalk: where it is at t, 0…1, and which way it goes there. */
const arch = (long: number, rise: number, fall: number) => (t: number) => {
  const out = long * t * (1 - 0.12 * t);
  return { out, up: long * (rise * t - fall * t * t), slope: rise - 2 * fall * t };
};

const sizes = { aPoint: 3, aNormal: 3, aTint: 2 } as const;

/** A fern: fronds all around, each with a double row of leaflets. */
function fern(pairs: number, seed: number) {
  const roll = dice(seed);
  const shape = new Shape(sizes);
  const fronds = 11;
  for (let f = 0; f < fronds; f++) {
    const inner = f % 3 === 2;
    const turn = (f / fronds) * Math.PI * 2 + roll() * 0.5;
    const line = arch(
      (inner ? 20 : 29) * (0.85 + roll() * 0.3),
      inner ? 1.5 : 0.95 + roll() * 0.25,
      inner ? 0.95 : 0.88
    );
    const curl = (roll() - 0.5) * 0.7;
    const tint = roll();
    const at = (t: number) => {
      const { out, up, slope } = line(t);
      const angle = turn + curl * t;
      const way: V = [Math.cos(angle), 0, Math.sin(angle)];
      const along = unit([way[0], slope, way[2]]);
      const aside: V = [-way[2], 0, way[0]];
      return { p: [way[0] * out, up, way[2] * out] as V, along, aside, up: cross(aside, along) };
    };
    // The stalk itself.
    let before: number[] = [];
    for (let k = 0; k <= 5; k++) {
      const { p, aside, up } = at(k / 5);
      const wide = 0.32 * (1 - k / 5.5);
      const now = [-1, 1].map(s => shape.corner(...add(p, aside, s * wide), ...up, tint, k / 5));
      if (k) shape.face(before[0], before[1], now[0], before[1], now[1], now[0]);
      before = now;
    }
    for (let i = 0; i < pairs; i++) {
      const t = 0.12 + (i / pairs) * 0.88;
      const { p, along, aside, up } = at(t);
      // Longest a third of the way out, nothing at the tip.
      const reach = 8.4 * Math.sin(Math.min(1, t * 1.9) * Math.PI * 0.5) * (1 - t) ** 0.75 + 0.5;
      const broad = (23 / pairs) * (0.35 + 0.65 * (1 - t));
      for (const s of [-1, 1]) {
        const way = unit(add(add(aside.map(n => n * s) as V, along, 0.45), up, 0.12));
        const middle = add(add(p, way, reach * 0.42), along, broad * 0.55);
        const low = add(add(p, way, reach * 0.45), along, -broad * 0.45);
        const tip = add(add(p, way, reach), [0, -1, 0], reach * 0.24);
        const n = unit(add(up, aside, s * 0.35));
        const corners = [p, low, tip, middle].map(q => shape.corner(...q, ...n, tint, t));
        shape.face(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
      }
    }
  }
  return shape.layer;
}

/** Something with leaves as big as an umbrella. */
function bigLeaf(steps: number, seed: number) {
  const roll = dice(seed);
  const shape = new Shape(sizes);
  const leaves = 9;
  for (let f = 0; f < leaves; f++) {
    const turn = f * 2.39996 + roll() * 0.4;
    const age = f / leaves;
    const stalk = 15 + age * 15;
    const high = 34 - age * 20 + roll() * 6;
    const long = 21 + roll() * 9;
    const droop = 0.5 + age * 0.45 + roll() * 0.2;
    const tint = roll();
    const way: V = [Math.cos(turn), 0, Math.sin(turn)];
    const aside: V = [-way[2], 0, way[0]];
    const foot = [0, 1, 2].map(k => {
      const t = k / 2;
      return [way[0] * stalk * t * t, high * (1 - (1 - t) ** 1.7), way[2] * stalk * t * t] as V;
    });
    let before: number[] = [];
    foot.forEach((p, k) => {
      const now = [-1, 1].map(s =>
        shape.corner(
          ...add(p, aside, s * (0.75 - k * 0.2)),
          ...unit([way[0], 1, way[2]]),
          tint,
          0.05
        )
      );
      if (k) shape.face(before[0], before[1], now[0], before[1], now[1], now[0]);
      before = now;
    });
    let row: number[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const bend = droop * (t * 1.9 - 0.25);
      const p = add(foot[2], way, long * (t - 0.12) * Math.cos(bend * 0.7));
      p[1] -= long * t * Math.sin(Math.max(0, bend)) * 0.75;
      const along = unit([way[0] * Math.cos(bend), -Math.sin(bend), way[2] * Math.cos(bend)]);
      const up = cross(aside, along);
      // A heart, with a point.
      const wide = long * 0.42 * Math.sin(Math.PI * Math.min(1, t + 0.035) ** 0.6) ** 0.85;
      const ripple = Math.sin(t * 19 + f) * 0.55;
      const now = [-1, -0.5, 0, 0.5, 1].map(s => {
        const q = add(add(p, aside, s * wide), up, Math.abs(s) * wide * 0.3 + Math.abs(s) * ripple);
        if (Math.abs(s) === 1) q[1] -= wide * 0.22;
        return shape.corner(
          ...q,
          ...unit(add(up, aside, -s * 0.45)),
          tint,
          0.15 + 0.85 * Math.abs(s)
        );
      });
      if (k)
        for (let i = 0; i < 4; i++)
          shape.face(row[i], row[i + 1], now[i], row[i + 1], now[i + 1], now[i]);
      row = now;
    }
  }
  return shape.layer;
}

const plant = (color: string) => ({
  both: true,
  vertex: /* glsl */ `
${alive}
in vec3 aPoint, aNormal;
in vec2 aTint;
uniform float uReach;
out vec3 vColor;
out float vAcross;
void main() {
  vec4 spot = place();
  float turn = hash(spot.xz) * 6.283, far = distance(spot.xyz, uEye);
  float size = spot.w * smoothstep(uReach, uReach * 0.8, far);
  // Nobody wants a leaf over their face.
  size *= mix(0.45, 1.0, smoothstep(25.0, 80.0, distance(spot.xz, uEye.xz)));
  vec3 at = aPoint * size, n = aNormal;
  at.xz = turned(at.xz, turn);
  n.xz = turned(n.xz, turn);
  vec3 p = spot.xyz + at;
  // It lies on the slope it grows on.
  float hang = ground(p.xz).x - ground(spot.xz).x;
  p.y += clamp(hang, -0.55 * length(at.xz), 0.7 * length(at.xz));
  float loose = clamp(length(at) / 30.0, 0.0, 1.5);
  vec3 gust = wind(spot.xyz + at * 0.6);
  p += (gust * 5.0 + vec3(0, sin(uTime * 2.3 * uPace + aTint.x * 40.0) * 0.8 * uWind.z, 0)) * loose * loose;
  // Make way for whoever walks through.
  vec2 off = p.xz - uEye.xz;
  float near = smoothstep(34.0, 8.0, length(off)) * step(abs(p.y - uEye.y + 30.0), 45.0);
  p.xz += off / max(length(off), 1.0) * near * 20.0 * loose;
  p.y -= near * 9.0 * loose;
  float open = mix(0.3, 1.0, smoothstep(2.0, 20.0, at.y + length(at.xz) * 0.4));
  float sun = sunAt(p + n * 3.0);
  ${color}
  vColor = air(foliage(color, p, n, normalize(vec3(n.x, 1.0, n.z)), sun, open), p);
  vAcross = aTint.y;
  gl_Position = river(spot.xz) < 7.0 ? AWAY : uViewProjection * vec4(p, 1.0);
}`,
  fragment: /* glsl */ `
in vec3 vColor;
in float vAcross;
void main() { oColor = vec4(vColor * RIB, 1.0); }`,
});

/** Flowers in one clump. aHead: where on the plant, 0 stem, 1 petal, 2 heart. */
function clump(flowers: number, petals: number) {
  const roll = dice(flowers);
  const shape = new Shape({ aFlower: 4, aPart: 4 });
  for (let i = 0; i < flowers; i++) {
    const angle = roll() * Math.PI * 2;
    const out = Math.sqrt(roll()) * 46;
    const flower = [Math.cos(angle) * out, Math.sin(angle) * out, roll(), i / flowers];
    const stem = [
      [-0.2, 0],
      [0.2, 0],
      [-0.12, 1],
      [0.12, 1],
    ].map(([x, up]) => shape.corner(...flower, x, 0, up, 0));
    if (petals > 4) shape.face(stem[0], stem[1], stem[2], stem[1], stem[3], stem[2]);
    const heart = shape.corner(...flower, 0, 0, 1, 2);
    for (let k = 0; k < petals; k++) {
      const at = (turn: number, r: number, part: number) => {
        const a = ((k + turn) / petals) * Math.PI * 2;
        return shape.corner(...flower, Math.cos(a) * r, Math.sin(a) * r, 1, part);
      };
      const [l, r, tip] = [at(-0.42, 0.72, 1), at(0.42, 0.72, 1), at(0, 1, 1)];
      const [a, b] = [at(-0.3, 0.05, 1), at(0.3, 0.05, 1)];
      if (petals > 4) {
        shape.face(a, l, b, b, l, r, l, tip, r);
        const [c, d] = [at(-0.5, 0.24, 2), at(0.5, 0.24, 2)];
        shape.face(heart, c, d);
      } else shape.face(heart, l, r);
    }
  }
  return shape.layer;
}

const flower: Pick<Layer, 'vertex' | 'fragment' | 'both'> = {
  both: true,
  vertex: /* glsl */ `
${alive}
in vec4 aFlower, aPart;
uniform float uReach;
out vec3 vColor;
void main() {
  gl_Position = AWAY;
  vec4 spot = place();
  float turn = hash(spot.xz) * 6.283, seed = fract(aFlower.z + turn);
  vec2 xz = spot.xz + turned(aFlower.xy, turn);
  vec2 here = ground(xz);
  float far = distance(xz, uEye.xz);
  if (here.y < 0.8 || river(xz) < 8.0 || bare(xz) > 0.5) return;
  float size = smoothstep(uReach, uReach * 0.75, far);
  float kind = floor(spot.w), high = mix(15.0, 31.0, seed) * size * (kind == 2.0 ? 1.15 : 1.0);
  vec3 root = vec3(xz.x, here.x, xz.y), gust = wind(root);
  vec3 head = root + vec3(cos(seed * 40.0), 0, sin(seed * 40.0)) * high * 0.2 + gust * high * 0.17;
  vec2 off = xz - uEye.xz;
  float near = smoothstep(30.0, 6.0, length(off)) * step(abs(root.y - uEye.y + 50.0), 40.0);
  head.xz += off / max(length(off), 1.0) * near * 15.0;
  head.y += high * (1.0 - near * 0.5);
  // The heads look up, and a little towards the sun.
  vec3 up = normalize(vec3(0, 1.0, 0) + uSun * 0.9 + (vec3(hash(xz), 0, hash(xz.yx)) - 0.5) * 1.1 + gust * 0.12);
  vec3 a = normalize(cross(up, vec3(0.3, 0.1, 1.0))), b = cross(up, a);
  float broad = (kind == 0.0 ? 2.5 : kind == 1.0 ? 3.3 : 2.1) * mix(0.8, 1.2, seed) * size * (1.0 + far / 420.0);
  float r2 = dot(aPart.xy, aPart.xy);
  float cup = kind == 1.0 ? 0.55 : kind == 2.0 ? 0.8 : 0.12;
  vec3 p = aPart.w < 0.5
    ? mix(root, head, aPart.z) + vec3(aPart.x, 0, 0) * (1.0 + far / 200.0)
    : head + (a * aPart.x + b * aPart.y) * broad + up * (r2 * cup * broad + (aPart.w > 1.5 ? 0.3 : 0.0));
  vec3 color = vec3(0.10, 0.19, 0.03);
  if (aPart.w > 0.5) {
    if (kind == 0.0) color = vec3(0.86, 0.84, 0.78);
    else if (kind == 1.0) color = mix(vec3(0.75, 0.045, 0.012), vec3(0.85, 0.16, 0.015), seed);
    else if (kind == 2.0) color = mix(vec3(0.22, 0.14, 0.72), vec3(0.50, 0.16, 0.66), seed);
    else color = vec3(0.90, 0.52, 0.02);
    color *= 0.72 + 0.28 * r2;
  }
  if (aPart.w > 1.5) color = kind == 1.0 ? vec3(0.03, 0.02, 0.03) : vec3(0.85, 0.48, 0.03);
  float sun = sunAt(head);
  vec3 n = normalize(up + (a * aPart.x + b * aPart.y) * (0.2 - cup));
  vec3 light = ambient(p, n) + SUN * sun * (0.35 + 0.65 * abs(dot(n, uSun)));
  vColor = air(color * light, p);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
  fragment: /* glsl */ `
in vec3 vColor;
void main() { oColor = vec4(vColor, 1.0); }`,
};

export function plants(kit: Kit) {
  const { gl, map, small } = kit;
  const { ground, low, high, trees } = map;
  const roll = dice(414);
  const free = (x: number, z: number) => {
    const i = Math.floor((x - low[0]) / ground.cell);
    const j = Math.floor((z - low[2]) / ground.cell);
    return ground.cells[(j * ground.width + i) * 2 + 1] > 0.5;
  };
  /** How much the land rises around here. Ferns like the foot of a rock. */
  const sheltered = (x: number, z: number) => {
    const y = ground.at(x, z);
    let most = 0;
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * Math.PI * 2;
      most = Math.max(most, ground.at(x + Math.cos(angle) * 44, z + Math.sin(angle) * 44) - y);
    }
    return most;
  };
  const cleared = (x: number, z: number) =>
    (x > -740 && x < -290 && z > 250 && z < 560) ||
    ford(x, z) ||
    pool(x, z) ||
    readers.some(at => Math.hypot(at[0] - x, at[1] - z) < 78);
  const ferns: number[] = [];
  const broad: number[] = [];
  const put = (list: number[], x: number, z: number, size: number) => {
    if (free(x, z) && !cleared(x, z)) list.push(x, ground.at(x, z) - 1, z, size);
  };
  for (const { x, z } of trees) {
    const from = roll() * 6.28;
    for (let i = 0; i < 9; i++) {
      const angle = from + (i / 9) * 5.2 + roll() * 0.5;
      const out = 30 + roll() ** 1.5 * 62;
      const list = i % 5 === 1 ? broad : ferns;
      put(list, x + Math.cos(angle) * out, z + Math.sin(angle) * out, 0.6 + roll() * 0.6);
    }
  }
  for (let i = 0; i < 9000 && ferns.length < 720 * 4; i++) {
    const x = low[0] + roll() * (high[0] - low[0]);
    const z = low[2] + roll() * (high[2] - low[2]);
    if (!free(x, z) || sheltered(x, z) < 46) continue;
    // They come in families.
    const family = 1 + Math.floor(roll() * 4);
    const list = roll() < 0.24 ? broad : ferns;
    for (let k = 0; k < family; k++)
      put(list, x + (roll() - 0.5) * 80, z + (roll() - 0.5) * 80, 0.65 + roll() * 0.75);
  }
  const drifts: number[] = [];
  for (let i = 0; i < 95; i++) {
    const x = low[0] + roll() * (high[0] - low[0]);
    const z = low[2] + roll() * (high[2] - low[2]);
    if (!free(x, z) || cleared(x, z)) continue;
    const kind = Math.floor(roll() * 4);
    for (let k = 0; k < 6; k++) {
      const [px, pz] = [x + (roll() - 0.5) * 210, z + (roll() - 0.5) * 210];
      if (free(px, pz))
        drifts.push(px, ground.at(px, pz), pz, roll() < 0.85 ? kind : (kind + 1) % 4);
    }
  }

  const reach = small ? 620 : 1500;
  const values = { uReach: reach };
  const green = plant(/* glsl */ `
  vec3 color = mix(vec3(0.045, 0.125, 0.018), vec3(0.13, 0.215, 0.028), aTint.x);
  color = mix(color, vec3(0.20, 0.27, 0.04), aTint.y * aTint.y * 0.5);`);
  const waxy = plant(/* glsl */ `
  vec3 color = mix(vec3(0.018, 0.085, 0.024), vec3(0.050, 0.150, 0.028), aTint.x);
  color *= 0.9 + 0.35 * aTint.y;`);
  green.fragment = green.fragment.replace('RIB', '1.0');
  waxy.fragment = waxy.fragment.replace(
    'RIB',
    '(1.0 + 0.55 * smoothstep(0.24, 0.17, vAcross) + 0.10 * smoothstep(0.25, 0.75, vAcross))'
  );
  const fernery = new Crowd(gl, new Float32Array(ferns), 46);
  const garden = new Crowd(gl, new Float32Array(broad), 60);
  const meadow = new Crowd(gl, new Float32Array(drifts), 60);
  return {
    /** Where butterflies like to be. */
    drifts,
    layers: [
      fernery.draw({ ...green, ...fern(small ? 9 : 17, 3), values }, 0, small ? 200 : 380),
      fernery.draw({ ...green, ...fern(small ? 5 : 8, 3), values }, small ? 200 : 380, reach),
      garden.draw({ ...waxy, ...bigLeaf(small ? 6 : 12, 5), values }, 0, 460),
      garden.draw({ ...waxy, ...bigLeaf(5, 5), values }, 460, reach),
      meadow.draw({ ...flower, ...clump(small ? 9 : 17, 7), values }, 0, 330),
      meadow.draw({ ...flower, ...clump(small ? 7 : 17, 4), values }, 330, reach),
    ] as Layer[],
  };
}
