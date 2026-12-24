import type { Kit, Layer } from '../../../look';
import { matter } from '../light/matter';
import { dice } from '../../../../lib/math';
import { Crowd } from './crowd';
import { add, alive, cross, dot, Shape, unit, type V } from './shared';

/** His crowns were 44 wide. They had 28 years to grow, but not out of their places. */
const SIZE = 57;
/** From the foot to the middle of the crown, as he built them. */
const TALL = 132;

/** His 24 trees. The number of their own is the size of the crown. */
export function treesOf({ gl, map }: Kit) {
  const roll = dice(1998);
  return new Crowd(
    gl,
    new Float32Array(
      map.trees.flatMap(({ x, z, crown }) => [
        x,
        (crown[0] + crown[1]) / 2 + 3,
        z,
        SIZE * (0.95 + roll() * 0.14),
      ])
    ),
    150
  );
}

/** Points spread evenly over a ball. */
const spread = (i: number, count: number): V => {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
};

/** The crown is a ball of smaller balls, and still round. Both are in crown sizes. */
const puffs = (() => {
  const roll = dice(28);
  return Array.from({ length: 24 }, (_, i) => {
    const size = 0.36 + roll() * 0.14;
    return { at: spread(i, 24).map(n => n * (0.98 - size)) as V, size };
  });
})();

/** Twigs with leaves on them, all over the outside of the puffs. */
function crown(twigs: number, leaves: number, size: number, fine: boolean) {
  const roll = dice(7);
  const wild = (): V => unit([roll() - 0.5, roll() - 0.5, roll() - 0.5]);
  const shape = new Shape({ aAt: 3, aCorner: 3, aNormal: 3, aBush: 3, aLeaf: 4 });
  for (let made = 0, tries = 0; made < twigs && tries < twigs * 6; tries++) {
    const puff = puffs[tries % puffs.length];
    const way = spread(Math.floor(roll() * 997), 997);
    const root = add(puff.at, way, puff.size * (0.8 + roll() * 0.24));
    // A twig inside another puff would only ever be seen by the squirrels.
    if (
      puffs.some(
        ({ at, size }) => at !== puff.at && Math.hypot(...add(root, at, -1)) < size * 0.8
      ) &&
      roll() < 0.93
    )
      continue;
    made++;
    const seed = roll();
    const bush = unit(add(way, unit(root), 0.9));
    // Between two puffs it is dark. How open it is here travels as the length of the normal.
    const crease = Math.min(1, Math.max(0, (dot(way, unit(root)) + 0.1) / 0.95));
    const open = 0.3 + 0.7 * crease * crease;
    const along = unit(add(add(bush, wild(), 0.9), [0, -0.35, 0]));
    const aside = unit(cross(along, add(bush, wild(), 0.3)));
    const up = cross(aside, along);
    for (let i = 0; i < leaves; i++) {
      const side = i % 2 ? 1 : -1;
      const step = i / leaves;
      const at = add(root, along, (step - 0.35) * size * 1.7);
      // Leaves stand off to both sides of the twig and hang a little.
      const axis = unit(
        add(add(add(along, aside, side * (1.3 - step)), up, 0.25), wild(), 0.35).map((n, k) =>
          k === 1 ? n - 0.25 : n
        ) as V
      );
      let normal = unit(add(add(up, wild(), 0.45), [0, 0.45, 0]));
      const across = unit(cross(axis, normal));
      normal = cross(across, axis);
      const long = size * (0.75 + roll() * 0.5);
      const wide = long * 0.27;
      const age = roll();
      const corner = (t: number, w: number, bend: number) => {
        const p = add(add([0, 0, 0], axis, t * long), across, w * wide);
        const n = unit(add(normal, across, w * 0.55));
        return shape.corner(
          ...at,
          ...add(p, normal, bend * long),
          ...n,
          ...(bush.map(n => n * open) as V),
          seed,
          age,
          Math.abs(w),
          t
        );
      };
      const base = corner(0, 0, 0);
      if (!fine) {
        // A kite, folded along the middle.
        const [left, right, tip] = [
          corner(0.42, -1, 0.09),
          corner(0.42, 1, 0.09),
          corner(1, 0, -0.1),
        ];
        shape.face(base, right, tip, base, tip, left);
        continue;
      }
      const [l, m, r] = [corner(0.3, -1, 0.07), corner(0.34, 0, 0), corner(0.3, 1, 0.07)];
      const [k, n, s] = [
        corner(0.68, -0.72, 0.02),
        corner(0.7, 0, -0.04),
        corner(0.68, 0.72, 0.02),
      ];
      const tip = corner(1, 0, -0.16);
      shape.face(base, m, l, base, r, m, l, m, n, l, n, k, m, r, s, m, s, n, k, n, tip, n, s, tip);
    }
  }
  return shape.layer;
}

/** How a crown's leaves move and what light they get. */
const leaves = /* glsl */ `
${alive}
in vec3 aAt, aCorner, aNormal, aBush;
in vec4 aLeaf;
out vec3 vColor;
out vec2 vLeaf;
void main() {
  vec4 tree = place();
  if (uKind > 0.5 && !uShadowPass) { gl_Position = AWAY; return; }
  float size = tree.w, turn = hash(tree.xz) * 6.283;
  float crease = length(aBush);
  vec3 at = aAt, corner = aCorner, n = aNormal, bush = aBush / crease;
  at.xz = turned(at.xz, turn); corner.xz = turned(corner.xz, turn);
  n.xz = turned(n.xz, turn); bush.xz = turned(bush.xz, turn);
  vec3 p = tree.xyz + at * size;
  if (uKind < 0.5) {
    // The whole tree leans, each bough on its own, and every leaf trembles.
    vec3 gust = wind(p);
    float shiver = uTime * (5.0 + aLeaf.y * 4.0) * uPace + aLeaf.x * 40.0 + aLeaf.y * 9.0;
    corner += cross(n, corner) * sin(shiver) * (0.12 + 0.35 * length(gust)) * uWind.z;
    p += wind(tree.xyz) * (at.y + 1.6) * 1.6 + gust * 2.4 + sin(uTime * 1.3 * uPace + aLeaf.x * 6.283) * 0.5 * bush;
  }
  p += corner * size;
  gl_Position = uViewProjection * vec4(p, 1.0);
  if (uShadowPass) return;

  // How much crown lies between this leaf and the sun.
  float b = dot(at, uSun), through = sqrt(max(b * b - dot(at, at) + 1.05, 0.0)) - b;
  float sun = (exp(-max(through - 0.12, 0.0) * 1.75) * 0.90 + 0.10) * sunAt(p + uSun * size * 2.3) * mix(0.5, 1.0, crease);
  float deep = length(at);
  float open = mix(0.34, 1.05, smoothstep(0.55, 1.0, deep)) * (0.78 + 0.22 * bush.y) * crease;
  float hue = hash(tree.zx * 0.37), tone = aLeaf.x * 0.5 + aLeaf.y * 0.5;
  vec3 color = mix(vec3(0.016, 0.062, 0.012), vec3(0.058, 0.136, 0.022), tone);
  color = mix(color, color * vec3(1.6, 1.15, 0.8), hue * 0.5);
  color = mix(color, vec3(0.42, 0.24, 0.03), step(0.991, aLeaf.y));
  vColor = air(foliage(color, p, n, bush, sun, open), p);
  vLeaf = aLeaf.zw;
}`;

const leaf = /* glsl */ `
in vec3 vColor;
in vec2 vLeaf;
void main() {
  // The rib in the middle, and veins off it.
  float side = vLeaf.x, along = vLeaf.y;
  float rib = 1.0 - smoothstep(0.0, 0.10 + fwidth(side), side);
  float vein = abs(fract(along * 6.0 - side * 0.9) - 0.5);
  oColor = vec4(vColor * (0.93 + 0.13 * smoothstep(0.1, 0.4, vein) + rib * 0.28), 1.0);
}`;

/** A pipe along a line, thinner towards the end. Adds itself to a shape. */
function pipe(
  shape: Shape,
  line: V[],
  thick: (t: number, angle: number) => number,
  sides: number,
  root = 0
) {
  let first = -1;
  let ahead: V = [0, 0, 0];
  let side: V = [1, 0, 0];
  let long = 0;
  line.forEach((at, i) => {
    const next = line[Math.min(line.length - 1, i + 1)];
    const before = line[Math.max(0, i - 1)];
    ahead = unit(add(next, before, -1));
    side = unit(add(side, ahead, -dot(side, ahead)));
    const other = cross(ahead, side);
    if (i) long += Math.hypot(...add(at, before, -1));
    const ring = shape.numbers.length / shape.stride;
    for (let k = 0; k <= sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const out = add(add([0, 0, 0], side, Math.cos(angle)), other, Math.sin(angle));
      const p = add(at, out, thick(i / (line.length - 1), angle));
      shape.corner(...p, ...out, (k / sides) * (root ? 0.25 : 0.5), long / 150, root);
    }
    if (first >= 0)
      for (let k = 0; k < sides; k++) {
        const [a, b, c, d] = [first + k, first + k + 1, ring + k, ring + k + 1];
        shape.face(a, b, c, b, d, c);
      }
    first = ring;
  });
}

/** Trunk, roots and boughs. The foot is at 0, the middle of the crown at TALL. */
function trunk() {
  const roll = dice(92);
  const shape = new Shape({ aPoint: 3, aNormal: 3, aBark: 3 });
  const rise = (t: number): V => [
    Math.sin(t * 3.4) * 2.4,
    -14 + t * (TALL + 4),
    Math.sin(t * 2.6 + 1) * 2.2 - 1.8,
  ];
  pipe(
    shape,
    Array.from({ length: 15 }, (_, i) => rise((i / 14) ** 1.25)),
    (t, angle) => {
      const flare = Math.exp(-t * 8) * (7 + 5 * Math.cos(angle * 5 + 0.6));
      return 10.5 - t * 5.5 + flare + Math.cos(angle * 3 + t * 5) * 0.9 + Math.cos(angle * 7) * 0.4;
    },
    20
  );
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * Math.PI * 2 + roll() * 0.7;
    const long = 24 + roll() * 22;
    const bend = roll() - 0.5;
    pipe(
      shape,
      Array.from({ length: 7 }, (_, k): V => {
        const t = k / 6;
        const angle = turn + bend * t * 1.6;
        return [
          Math.cos(angle) * (7 + long * t),
          6 * (1 - t) ** 2 - 1.5 * t,
          Math.sin(angle) * (7 + long * t),
        ];
      }),
      t => 5 * (1 - t) ** 0.8 + 0.3,
      7,
      1
    );
  }
  puffs.forEach(({ at }, i) => {
    if (at[1] < -0.55 || i % 2) return;
    const start = 0.62 + (at[1] + 0.6) * 0.18;
    const from = rise(start);
    const to = add([0, TALL, 0], at, SIZE * 0.95);
    const middle: V = [
      from[0] * 0.55 + to[0] * 0.45,
      from[1] * 0.4 + to[1] * 0.6,
      from[2] * 0.55 + to[2] * 0.45,
    ];
    pipe(
      shape,
      Array.from({ length: 6 }, (_, k): V => {
        const t = k / 5;
        return [0, 1, 2].map(
          n => from[n] * (1 - t) ** 2 + middle[n] * 2 * t * (1 - t) + to[n] * t * t
        ) as V;
      }),
      t => 4.2 * (1 - t) + 0.6,
      6
    );
  });
  return shape.layer;
}

const wood = {
  vertex: /* glsl */ `
${alive}
in vec3 aPoint, aNormal, aBark;
out vec3 vPoint, vNormal;
out vec2 vBark;
void main() {
  vec4 tree = place();
  float turn = hash(tree.xz) * 6.283, foot = ground(tree.xz).x;
  vec3 at = aPoint;
  vNormal = aNormal;
  at.xz = turned(at.xz, turn);
  vNormal.xz = turned(vNormal.xz, turn);
  vec3 p = vec3(tree.x + at.x, foot + at.y * (tree.y - foot) / ${TALL}.0, tree.z + at.z);
  // Roots follow the ground, whatever it does.
  if (aBark.z > 0.5) p.y = ground(p.xz).x + at.y;
  float high = max(at.y, 0.0) / ${TALL}.0;
  if (!uShadowPass) p += wind(tree.xyz) * 2.6 * high * high;
  vPoint = p;
  vBark = aBark.xy;
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
  fragment: /* glsl */ `
${matter}
in vec3 vPoint, vNormal;
in vec2 vBark;
void main() {
  if (uShadowPass) { oColor = vec4(1); return; }
  vec3 n = normalize(vNormal);
  Skin bark = laid(BARK, vBark * vec2(3.0, 1.0), vPoint, n);
  // Moss likes the side the sun never sees, and the bottom.
  float low = vPoint.y - ground(vPoint.xz).x;
  float moss = smoothstep(0.35, 0.8, dot(n, normalize(vec3(-uSun.x, 0.35, -uSun.z))) * 0.5 + 0.35 * exp(-max(low, 0.0) / 26.0) + fbm(vPoint.xz * 0.11 + vPoint.y * 0.05) * 0.7);
  vec3 color = mix(bark.color * 1.15, turf(vPoint.xz) * (0.45 + 0.9 * bark.high), moss * 0.85);
  color *= 0.45 + 0.55 * smoothstep(0.0, 12.0, low);
  oColor = vec4(air(lit(color * mix(0.4, 1.0, bark.open), vPoint, bark.normal), vPoint), 1.0);
}`,
};

/** One loose leaf. */
function loose() {
  const shape = new Shape({ aCorner: 3 });
  // prettier-ignore
  [[0, -0.5, 0], [-0.17, -0.16, 0.07], [0, -0.1, 0], [0.17, -0.16, 0.07], [-0.12, 0.17, 0.04], [0, 0.2, -0.02], [0.12, 0.17, 0.04], [0, 0.5, -0.1]].forEach(corner => shape.corner(...corner));
  shape.face(0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5, 4, 5, 7, 5, 6, 7);
  return shape.layer;
}

/** Parrots don't leave quietly. Leaves everywhere, and a red feather or two. */
export function burst({ small }: Kit, shock: Float32Array): Layer {
  const roll = dice(24);
  const { attributes, index } = loose();
  const count = small ? 50 : 130;
  return {
    both: true,
    index,
    attributes: {
      ...attributes,
      aSeed: { data: new Float32Array(count * 4).map(() => roll()), size: 4, each: 1 },
    },
    values: { uShock: shock },
    when: () => shock[3] < 9,
    vertex: /* glsl */ `
${alive}
in vec3 aCorner;
in vec4 aSeed;
uniform vec4 uShock;
out vec3 vColor;
out vec2 vLeaf;
void main() {
  float t = max(uShock.w - aSeed.w * 0.6, 0.0), a = aSeed.x * 6.283, up = aSeed.y * 1.5 - 0.5;
  vec3 way = normalize(vec3(cos(a), up, sin(a)));
  float slow = 1.0 - exp(-t * 2.4);
  vec3 p = uShock.xyz + way * (${SIZE}.0 + slow * mix(20.0, 95.0, aSeed.z)) + vec3(0, 22.0 * slow - mix(13.0, 24.0, aSeed.x) * t, 0);
  p.xz += uWind.xy * t * 11.0 * uWind.z + vec2(sin(t * 3.0 + a * 5.0), cos(t * 2.6 + a * 3.0)) * 6.0 * slow;
  float land = ground(p.xz).x + 0.8;
  p.y = max(p.y, land);
  float still = step(p.y, land), spin = min(t, 9.0) * mix(3.0, 7.0, aSeed.y) * (1.0 - still);
  vec3 c = vec3(aCorner.x, aCorner.z, aCorner.y) * mix(5.0, 8.5, aSeed.z) * smoothstep(0.0, 0.08, t) * smoothstep(9.0, 7.6, uShock.w);
  bool feather = aSeed.w > 0.94;
  if (feather) c *= vec3(0.55, 0.7, 1.5);
  vec3 n = normalize(vec3(-aCorner.x * 1.2, 1.0, 0.0));
  c.xy = turned(c.xy, spin); n.xy = turned(n.xy, spin);
  c.zy = turned(c.zy, spin * 0.7 + a); n.zy = turned(n.zy, spin * 0.7 + a);
  p += c;
  vec3 color = feather ? vec3(0.72, 0.03, 0.015) : mix(vec3(0.05, 0.13, 0.02), vec3(0.16, 0.22, 0.03), aSeed.y);
  vColor = air(foliage(color, p, n, vec3(0, 1, 0), sunAt(p), 1.0), p);
  vLeaf = vec2(min(abs(aCorner.x) * 6.0, 1.0), aCorner.y + 0.5);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
    fragment: leaf,
  };
}

/** Leaves on their way down, and the ones that have already landed. */
function falling({ small }: Kit, trees: Crowd) {
  const roll = dice(23);
  const each = small ? 16 : 46;
  const numbers = trees.places.length / 4;
  const seeds = new Float32Array(numbers * each * 4).map(() => roll());
  const owner = Uint8Array.from({ length: numbers * each }, (_, i) => i % numbers);
  const { attributes, index } = loose();
  const layer = trees.all({
    both: true,
    index,
    attributes: {
      ...attributes,
      aSeed: { data: seeds, size: 4, each: 1 },
      aTree: { data: owner, size: 1, each: 1 },
    },
    vertex: /* glsl */ `
${alive}
in vec3 aCorner;
in vec4 aSeed;
in float aTree;
out vec3 vColor;
out vec2 vLeaf;
void main() {
  vec4 tree = texelFetch(uPlaces, ivec2(int(aTree), 0), 0);
  gl_Position = AWAY;
  if (distance(tree.xz, uEye.xz) > 1100.0) return;
  bool falls = aSeed.w < 0.3;
  float round_ = falls ? uTime * uPace / mix(13.0, 24.0, aSeed.z) + aSeed.x : 0.0;
  float lap = floor(round_), t = fract(round_);
  vec2 dicey = vec2(hash(aSeed.xy * 91.0 + lap), hash(aSeed.zx * 77.0 - lap));
  float angle = dicey.x * 6.283, out_ = sqrt(dicey.y);
  vec2 xz = tree.xz + vec2(cos(angle), sin(angle)) * out_ * tree.w * (falls ? 0.95 : 1.5);
  float top = tree.y - sqrt(1.0 - out_ * out_ * 0.9) * tree.w * 0.8;
  float down = falls ? min(t / 0.72, 1.0) : 1.0;
  // Swinging like a boat on its way down, and taken along by the wind.
  float air_ = (1.0 - down) * down * 4.0, swing = down * mix(22.0, 34.0, aSeed.y) + aSeed.x * 6.283;
  xz += uWind.xy * down * 46.0 * uWind.z * float(falls) + vec2(cos(angle * 3.0), sin(angle * 3.0)) * sin(swing) * 9.0 * min(air_, 1.0);
  float land = ground(xz).x + 0.8;
  if (river(xz) < 2.0) return;
  vec3 p = vec3(xz.x, falls ? mix(top, land, down) + abs(cos(swing)) * 5.0 * min(air_, 1.0) : land, xz.y);
  float still = smoothstep(0.93, 1.0, down);
  float size = mix(5.0, 8.5, aSeed.y) * smoothstep(0.0, 0.04, t) * (falls ? 1.0 - smoothstep(0.95, 1.0, t) : 1.0);
  vec3 c = vec3(aCorner.x, aCorner.z, aCorner.y) * size, n = normalize(vec3(-aCorner.x * 1.2, 1.0, 0.0));
  float roll = mix(cos(swing) * 0.9, aSeed.x * 0.5 - 0.25, still), nod = mix(sin(swing * 0.7) * 0.8, aSeed.z * 0.4 - 0.2, still);
  c.xy = turned(c.xy, roll); n.xy = turned(n.xy, roll);
  c.zy = turned(c.zy, nod); n.zy = turned(n.zy, nod);
  float spin = aSeed.x * 20.0 + down * 7.0;
  c.xz = turned(c.xz, spin); n.xz = turned(n.xz, spin);
  p += c;
  vec3 color = mix(vec3(0.45, 0.27, 0.035), vec3(0.34, 0.09, 0.02), aSeed.y);
  color = mix(color, vec3(0.20, 0.22, 0.03), step(0.6, aSeed.z));
  vColor = air(foliage(color, p, n, vec3(0, 1, 0), sunAt(p), mix(1.0, 0.6, still)), p);
  vLeaf = vec2(min(abs(aCorner.x) * 6.0, 1.0), aCorner.y + 0.5);
  gl_Position = uViewProjection * vec4(p, 1.0);
}`,
    fragment: leaf,
  });
  return { ...layer, instances: owner.length };
}

export function trees(kit: Kit, places: Crowd): Layer[] {
  const { small } = kit;
  const looks = { vertex: leaves, fragment: leaf, both: true, values: { uKind: 0 } };
  const kind = 'uniform float uKind;\n';
  const vertex = kind + leaves;
  const near = crown(small ? 950 : 1700, 8, small ? 0.15 : 0.125, true);
  const middle = crown(small ? 650 : 1250, 7, small ? 0.185 : 0.145, false);
  const distant = crown(small ? 320 : 560, 5, small ? 0.3 : 0.24, false);
  return [
    places.all({ ...trunk(), ...wood, casts: true }),
    places.draw({ ...looks, vertex, ...near }, 0, small ? 260 : 380),
    places.draw({ ...looks, vertex, ...middle }, small ? 260 : 380, 1000),
    places.draw({ ...looks, vertex, ...distant }, 1000),
    places.all({ ...looks, vertex, ...distant, casts: true, values: { uKind: 1 } }),
    falling(kit, places),
  ];
}
