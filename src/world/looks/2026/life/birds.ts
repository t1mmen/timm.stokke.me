import type { Frame, Kit, Layer } from '../../../look';
import type { Crowd } from './crowd';
import { dice } from '../../../../lib/math';
import { alive, Shape, unit } from './shared';

/** Four families of parrots, and three birds of prey that never come down. */
const FAMILIES = 4;
const EACH = 8;
const HIGH = 3;
const COUNT = FAMILIES * EACH + HIGH;
const SPEED = 300;
/** They let you come this close. */
const SHY = 235;

/** One parrot, beak to −z, wings along x. Parts: 0 body, 1 wing, 2 tail, 3 beak, 4 cheek. */
function parrot() {
  const shape = new Shape({ aPoint: 3, aNormal: 3, aPart: 2 });
  // prettier-ignore
  const rings = [[-9.6, 0.3, 1.9], [-8.6, 1.5, 1.7], [-7, 2.1, 1.5], [-5, 2.0, 0.9], [-2, 2.9, 0.1], [2, 2.7, -0.1], [6, 1.6, 0.3], [9, 0.6, 0.6]];
  const sides = 8;
  let before: number[] = [];
  rings.forEach(([z, r, y], i) => {
    const now = Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      return shape.corner(
        Math.cos(a) * r,
        Math.sin(a) * r + y,
        z,
        Math.cos(a),
        Math.sin(a),
        (i - 3) * 0.12,
        0,
        0
      );
    });
    if (i)
      for (let k = 0; k < sides; k++)
        shape.face(before[k], now[k], before[k + 1], before[k + 1], now[k], now[k + 1]);
    before = now;
  });
  // A white face with an eye in it, on both sides.
  for (const side of [-1, 1]) {
    // prettier-ignore
    const face = [[1.0, 2.6, -9.0], [2.05, 2.5, -7.9], [2.35, 1.4, -7.5], [1.95, 0.5, -8.0], [0.9, 0.9, -9.1]];
    const rim = face.map(([x, y, z]) => shape.corner(side * x, y, z, side, 0.1, -0.4, 4, 0));
    shape.face(rim[0], rim[1], rim[2], rim[0], rim[2], rim[4], rim[2], rim[3], rim[4]);
    // prettier-ignore
    const eye = [[1.85, 2.3, -8.25], [2.25, 1.95, -7.85], [1.95, 1.55, -8.3]].map(([x, y, z]) => shape.corner(side * x, y, z, side, 0.1, -0.4, 3, 0));
    shape.face(...eye);
  }
  const beak = [
    [-0.7, 2.6, -9],
    [0.7, 2.6, -9],
    [0, 1.2, -9.2],
    [0, 0.6, -11.8],
  ].map(([x, y, z]) => shape.corner(x, y, z, ...unit([x, 1, -1]), 3, 0));
  shape.face(beak[0], beak[1], beak[3], beak[1], beak[2], beak[3], beak[2], beak[0], beak[3]);
  const tail = [
    [6, 1.5],
    [13, 2.1],
    [21, 1.3],
    [30, 0.25],
  ].map(([z, w], i) => [-1, 1].map(s => shape.corner(s * w, 0.5 - i * 0.35, z, 0, 1, 0, 2, i / 3)));
  tail
    .slice(1)
    .forEach((now, i) => shape.face(tail[i][0], now[0], tail[i][1], tail[i][1], now[0], now[1]));
  for (const side of [-1, 1]) {
    let row: number[] = [];
    for (let i = 0; i <= 7; i++) {
      const s = i / 7;
      const lead = -5 + 1.5 * Math.sin(s * 3) * -1 + s ** 2.5 * 8;
      const chord = 9.5 * (1 - s ** 3 * 0.75);
      const now = [0, 0.5, 1].map(c =>
        shape.corner(
          side * (1.6 + s * 20),
          1.2 + Math.sin(c * 2.4) * 0.5,
          lead + chord * c,
          0,
          1,
          c * 0.2,
          1,
          s
        )
      );
      if (i)
        for (let k = 0; k < 2; k++)
          shape.face(row[k], now[k], row[k + 1], row[k + 1], now[k], now[k + 1]);
      row = now;
    }
  }
  return shape.layer;
}

/** What they are up to. Two times four numbers each: x y z beat, yaw pitch bank spread. */
function flock({ gl, map, calm }: Kit, trees: Crowd, shock: Float32Array) {
  const roll = dice(5);
  const { places } = trees;
  const { ground } = map;
  const state = new Float32Array(COUNT * 8);
  const speed = new Float32Array(COUNT * 3);
  const wait = new Float32Array(COUNT);
  const seat = new Float32Array(COUNT * 3);
  const flying = new Uint8Array(COUNT);
  const family = Array.from({ length: FAMILIES }, () => ({
    tree: 0,
    up: false,
    since: 0,
    x: 0,
    y: 0,
    z: 0,
  }));
  const pace = calm ? 0.55 : 1;

  /** A free tree, not too near the visitor. */
  const choose = (eye: ArrayLike<number>, least: number) => {
    for (let tries = 0; tries < 60; tries++) {
      const tree = Math.floor(roll() * (places.length / 4));
      if (family.some(f => f.tree === tree)) continue;
      if (Math.hypot(places[tree * 4] - eye[0], places[tree * 4 + 2] - eye[2]) > least) return tree;
    }
    return 0;
  };
  const settle = (f: number, tree: number) => {
    family[f].tree = tree;
    const [x, y, z, size] = places.subarray(tree * 4, tree * 4 + 4);
    for (let i = f * EACH; i < (f + 1) * EACH; i++) {
      const a = ((i % EACH) + roll() * 0.6) * (6.283 / EACH);
      const r = 0.2 + roll() * 0.6;
      seat.set(
        [
          x + Math.cos(a) * r * size,
          y + Math.sqrt(1 - r * r) * size * 1.0 + 4,
          z + Math.sin(a) * r * size,
        ],
        i * 3
      );
    }
  };
  // The first family sits in the tree straight ahead of where most visitors arrive.
  const start = map.spawns[0].at;
  let first = 0;
  for (let i = 0; i < places.length; i += 4) {
    const ahead = places[i] - start[0];
    const off = Math.hypot(ahead - 300, places[i + 2] - start[2]);
    if (off < Math.hypot(places[first] - start[0] - 300, places[first + 2] - start[2])) first = i;
  }
  for (let f = 0; f < FAMILIES; f++) {
    settle(f, f ? choose(start, 0) : first / 4);
    for (let i = f * EACH; i < (f + 1) * EACH; i++) {
      state.set(seat.subarray(i * 3, i * 3 + 3), i * 8);
      state[i * 8 + 4] = roll() * 6.283;
    }
  }

  const scare = (f: number, eye: ArrayLike<number>) => {
    const { tree } = family[f];
    const [x, y, z] = [places[tree * 4], places[tree * 4 + 1], places[tree * 4 + 2]];
    // Up in all directions, once round over the visitor's head, and down somewhere else.
    Object.assign(family[f], {
      up: true,
      since: 0,
      x: eye[0] * 0.35 + x * 0.65,
      y: Math.max(y, eye[1]) + 175,
      z: eye[2] * 0.35 + z * 0.65,
    });
    for (let i = f * EACH; i < (f + 1) * EACH; i++) {
      wait[i] = roll() * 0.7;
      const [dx, dz] = [seat[i * 3] - x, seat[i * 3 + 2] - z];
      const out = 150 / Math.max(8, Math.hypot(dx, dz));
      speed.set([dx * out, 170 + roll() * 90, dz * out], i * 3);
    }
    shock.set([x, y, z, 0]);
    settle(f, choose(eye, 500));
    // Whoever makes the sound can listen for this.
    gl.canvas.dispatchEvent(new CustomEvent('startled', { detail: { x, y, z } }));
  };

  let last = -1;
  return ({ time, eye }: Frame) => {
    if (time === last) return state;
    const lapse = Math.min(0.05, Math.max(0, time - last)) * pace;
    last = time;
    shock[3] += lapse;
    for (let f = 0; f < FAMILIES; f++) {
      const all = family[f];
      const { tree } = all;
      const near = Math.hypot(
        places[tree * 4] - eye[0],
        (places[tree * 4 + 1] - eye[1]) * 0.7,
        places[tree * 4 + 2] - eye[2]
      );
      if (!all.up && near < SHY) scare(f, eye);
      all.since += lapse;
      let down = 0;
      for (let i = f * EACH; i < (f + 1) * EACH; i++) {
        const s = i * 8;
        const v = i * 3;
        const own = i * 1.7;
        if (!all.up) {
          // Sitting. A look around now and then.
          state[s + 4] +=
            Math.sin(time * 0.9 + own * 3) > 0.96 ? lapse * 2.4 * Math.sin(own * 9) : 0;
          state[s + 5] = 0.75 + Math.sin(time * 1.4 + own) * 0.05;
          state[s + 6] = 0;
          state[s + 7] *= Math.exp(-lapse * 7);
          down++;
          continue;
        }
        if ((wait[i] -= lapse) > 0) continue;
        if (!flying[i] && all.since > 4) {
          down++;
          state[s + 7] *= Math.exp(-lapse * 7);
          state[s + 5] += (0.75 - state[s + 5]) * (1 - Math.exp(-lapse * 5));
          continue;
        }
        flying[i] = 1;
        const circling = all.since < 7 + (i % EACH) * 0.25;
        const round = time * 1.25 + f;
        const dx =
          (circling ? all.x + Math.cos(round) * 170 + Math.sin(own * 5) * 46 : seat[v]) - state[s];
        const dy = (circling ? all.y + Math.sin(own * 7) * 34 : seat[v + 1]) - state[s + 1];
        const dz =
          (circling ? all.z + Math.sin(round) * 170 + Math.cos(own * 5) * 46 : seat[v + 2]) -
          state[s + 2];
        const far = Math.hypot(dx, dy, dz);
        if (!circling && far < 7) {
          flying[i] = 0;
          for (let k = 0; k < 3; k++) state[s + k] = seat[v + k];
          continue;
        }
        const wish = Math.min(SPEED, circling ? SPEED : 40 + far * 1.4) / Math.max(far, 1);
        const hold = 1 - Math.exp(-lapse * (circling ? 1.5 : far < 160 ? 5 : 2));
        speed[v] += (dx * wish - speed[v]) * hold;
        speed[v + 1] += (dy * wish - speed[v + 1]) * hold;
        speed[v + 2] += (dz * wish - speed[v + 2]) * hold;
        // Rocks are hard. Look half a second ahead, and climb.
        const rock = Math.max(
          ground.at(state[s] + speed[v] * 0.5, state[s + 2] + speed[v + 2] * 0.5),
          ground.at(state[s] + speed[v], state[s + 2] + speed[v + 2])
        );
        if (far > 200 && state[s + 1] < rock + 70) speed[v + 1] += lapse * 1500;
        for (let k = 0; k < 3; k++) state[s + k] += speed[v + k] * lapse;
        const yaw = Math.atan2(speed[v], -speed[v + 2]);
        const turn = Math.atan2(Math.sin(yaw - state[s + 4]), Math.cos(yaw - state[s + 4]));
        const swing = turn * (1 - Math.exp(-lapse * 6));
        state[s + 4] += swing;
        const flat = Math.hypot(speed[v], speed[v + 2]);
        const climb = Math.atan2(speed[v + 1], flat + 60);
        state[s + 5] += (climb * 0.7 - state[s + 5]) * (1 - Math.exp(-lapse * 6));
        state[s + 6] +=
          ((lapse ? swing / lapse : 0) * 0.35 - state[s + 6]) * (1 - Math.exp(-lapse * 4));
        state[s + 7] += (1 - state[s + 7]) * (1 - Math.exp(-lapse * 12));
        // Hard work going up, a few beats and a glide on the level.
        const lazy = climb < 0.15 && Math.sin(time * 1.3 + own) > 0.2;
        state[s + 3] += lapse * (lazy ? 3 : 15 + climb * 9);
      }
      if (all.up && down === EACH) all.up = false;
    }
    for (let i = 0; i < HIGH; i++) {
      const s = (FAMILIES * EACH + i) * 8;
      const a = time * (0.07 + i * 0.013) * pace + i * 2.4;
      const wide = 430 + i * 160;
      state[s] = 500 + i * 250 + Math.cos(a) * wide;
      state[s + 1] = 780 + i * 110;
      state[s + 2] = -500 + i * 330 + Math.sin(a) * wide;
      state[s + 3] = 0.35 + 0.25 * Math.sin(time * 0.8 + i * 2);
      state[s + 4] = a + Math.PI;
      state[s + 6] = 0.35;
      state[s + 7] = 1;
    }
    return state;
  };
}

/** Also keeps in `shock` where the last family took off, and how many seconds ago. */
export function birds(kit: Kit, trees: Crowd, shock: Float32Array): Layer {
  return {
    ...parrot(),
    both: true,
    instances: COUNT,
    values: { uBirds: flock(kit, trees, shock) },
    vertex: /* glsl */ `
${alive}
in vec3 aPoint, aNormal;
in vec2 aPart;
uniform vec4 uBirds[${COUNT * 2}];
out vec3 vColor;
out vec2 vFeather;
void main() {
  vFeather = aPart.x == 1.0 ? vec2(aPart.y, aNormal.z * 5.0) : vec2(0);
  vec4 at = uBirds[gl_InstanceID * 2], pose = uBirds[gl_InstanceID * 2 + 1];
  bool prey = gl_InstanceID >= ${FAMILIES * EACH};
  vec3 p = aPoint, n = aNormal;
  float spread = smoothstep(0.0, 1.0, pose.w);
  if (aPart.x == 1.0) {
    float side = sign(p.x), s = aPart.y;
    float inner = sin(at.w) * 0.75 + 0.12, outer = inner + sin(at.w - 1.0) * 0.55 - 0.05;
    float a = 20.0 * min(s, 0.42), b = 20.0 * max(s - 0.42, 0.0);
    vec3 open = vec3(side * (1.6 + cos(inner) * a + cos(outer) * b), p.y + sin(inner) * a + sin(outer) * b, p.z);
    float lift = s < 0.42 ? inner : outer;
    vec3 shut = vec3(side * (3.15 - s * 1.7), 1.7 - s * 0.6 - (p.z + 5.0) * 0.06, -4.0 + s * 15.0 + (p.z + 5.0) * 0.35);
    p = mix(shut, open, spread);
    n = normalize(mix(vec3(side, 0.6, 0), vec3(-side * sin(lift), cos(lift), aNormal.z), spread));
  }
  float size = prey ? 2.4 : 1.2;
  if (prey && aPart.x == 2.0) p.z = mix(6.0, p.z, 0.45);
  p *= size;
  if (prey) p *= vec3(aPart.x == 1.0 ? 1.7 : 0.6, 0.7, 0.8);
  // Bank, then pitch, then turn.
  p.xy = turned(p.xy, -pose.z); n.xy = turned(n.xy, -pose.z);
  p.zy = turned(p.zy, -pose.y); n.zy = turned(n.zy, -pose.y);
  p.xz = turned(p.xz, pose.x); n.xz = turned(n.xz, pose.x);
  p += at.xyz;
  bool blue = gl_InstanceID % 5 == 3;
  vec3 color = blue ? (aNormal.y > -0.2 ? vec3(0.010, 0.17, 0.55) : vec3(0.95, 0.47, 0.01)) : vec3(0.58, 0.024, 0.012);
  if (aPart.x == 1.0) {
    float s = aPart.y;
    color = blue ? mix(vec3(0.010, 0.19, 0.58), vec3(0.015, 0.05, 0.40), s)
      : s < 0.28 ? color : s < 0.5 ? vec3(0.95, 0.52, 0.01) : vec3(0.012, 0.09, 0.50);
  }
  if (aPart.x == 2.0) color = blue ? vec3(0.01, 0.10, 0.50) : mix(vec3(0.70, 0.03, 0.01), vec3(0.03, 0.12, 0.50), smoothstep(0.75, 1.0, aPart.y));
  if (aPart.x == 3.0) color = vec3(0.05, 0.04, 0.035);
  if (aPart.x == 4.0) color = vec3(0.86, 0.82, 0.74);
  if (prey) color = vec3(0.035, 0.026, 0.02) * (aPart.x == 1.0 && aPart.y > 0.6 ? 2.6 : 1.0);
  float front = dot(n, uSun), facing = dot(n, normalize(uEye - p));
  if (aPart.x == 0.0) front = max(front, 0.0); else front = front * facing > 0.0 ? abs(front) : abs(front) * 0.55;
  float sun = prey ? 1.0 : sunAt(p + uSun * 40.0);
  vColor = air(color * (ambient(p, n) + SUN * sun * (0.08 + front)), p);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
    fragment: /* glsl */ `
in vec3 vColor;
in vec2 vFeather;
void main() {
  // The back edge of a wing is feathers, longest at the tip.
  float feather = abs(fract(vFeather.x * 11.0) - 0.5) * 2.0;
  if (vFeather.y > 1.0 - feather * 0.5 * smoothstep(0.1, 0.7, vFeather.x)) discard;
  oColor = vec4(vColor * (1.0 - 0.22 * smoothstep(0.75, 1.0, feather) * smoothstep(0.3, 0.6, vFeather.y)), 1.0);
}`,
  };
}
