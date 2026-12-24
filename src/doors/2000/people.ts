import type { Layer } from '../../world/look';
import type { Texture } from '../../world/gl';

/**
 * People as they were in 1999: a few hundred triangles, eleven stiff bones, and all
 * the detail painted on. Up is +y and they face −z, so turning them is like turning
 * the player. The numbers are in the map's units, about an inch.
 */
const PELVIS = 0;
const CHEST = 1;
const HEAD = 2;
/** Upper and lower, left then right. */
const ARMS = 3;
const LEGS = 7;
const BONES = 11;

/** Where each bone hangs on its parent. */
const parents = [-1, PELVIS, CHEST, CHEST, 3, CHEST, 5, PELVIS, 7, PELVIS, 9];
const joints = [
  [0, 31, 0],
  [0, 2, 0],
  [0, 20, -0.5],
  [-8.6, 17, 0],
  [0, -10.5, 0],
  [8.6, 17, 0],
  [0, -10.5, 0],
  [-3.9, 0, 0],
  [0, -14.5, 0],
  [3.9, 0, 0],
  [0, -14.5, 0],
];

/** Three angles for every bone: nodding, turning, leaning. */
export class Pose {
  readonly angles = new Float32Array(BONES * 3);
  /** How far the hips are off their usual height. */
  sink = 0;
  clear() {
    this.angles.fill(0);
    this.sink = 0;
    return this;
  }
  set(bone: number, x: number, y = 0, z = 0) {
    const { angles } = this;
    angles[bone * 3] = x;
    angles[bone * 3 + 1] = y;
    angles[bone * 3 + 2] = z;
    return this;
  }
  /** Both arms, or both legs. `apart` leans them away from the body. */
  arm(side: number, lift: number, apart: number, bend: number, twist = 0) {
    this.set(ARMS + side * 2, lift, twist, side ? apart : -apart);
    return this.set(ARMS + side * 2 + 1, bend);
  }
  leg(side: number, lift: number, bend: number, apart = 0) {
    this.set(LEGS + side * 2, lift, 0, side ? apart : -apart);
    return this.set(LEGS + side * 2 + 1, -bend);
  }
  chest(x: number, y = 0, z = 0) {
    return this.set(CHEST, x, y, z);
  }
  head(x: number, y = 0, z = 0) {
    return this.set(HEAD, x, y, z);
  }
  hips(x: number, y = 0, z = 0) {
    return this.set(PELVIS, x, y, z);
  }
  /** Move towards another pose, `part` of the way. */
  ease(to: Pose, part: number) {
    for (let i = 0; i < this.angles.length; i++)
      this.angles[i] += (to.angles[i] - this.angles[i]) * part;
    this.sink += (to.sink - this.sink) * part;
  }
}

/** One wardrobe each. The last one is you. */
interface Look {
  skin: string;
  hair: string;
  shirt: string;
  trim: string;
  trousers: string;
  bald?: boolean;
  glasses?: boolean;
  moustache?: boolean;
  tie?: boolean;
  /** Broad and tall, around 1. */
  wide: number;
  tall: number;
}
const wardrobe: Look[] = [
  { skin: '#d9a47c', hair: '#3a2a20', shirt: '#7fa6c9', trim: '#8e2f2c', trousers: '#4b4238', tie: true, moustache: true, wide: 1.12, tall: 0.97 }, // prettier-ignore
  { skin: '#e8b994', hair: '#b5652c', shirt: '#d9c25c', trim: '#2f5d50', trousers: '#5a6273', glasses: true, wide: 0.9, tall: 1.09 }, // prettier-ignore
  { skin: '#a8734f', hair: '#4d4038', shirt: '#c9766b', trim: '#e9dfc8', trousers: '#6e5a3f', bald: true, wide: 1.02, tall: 1.0 }, // prettier-ignore
  { skin: '#dba985', hair: '#33261d', shirt: '#8d8a84', trim: '#2b2a2c', trousers: '#3c4452', wide: 1, tall: 1.03 }, // prettier-ignore
];
export const PEOPLE = wardrobe.length;
/** Everybody's bones, and one for the zucchini. */
const ALL = PEOPLE * BONES + 1;
/** How long it is before anybody asks it to be a gun. */
export const LONG = 38;
const SHEET = 256;

/**
 * Each wears a picture: head top left, chest top right, and a leg and an arm below,
 * all of them unrolled with the front in the middle.
 */
function dress(look: Look, person: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET;
  const ink = canvas.getContext('2d')!;
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    ink.fillStyle = color;
    ink.fillRect(x, y, w, h);
  };
  const shade = (x: number, y: number, w: number, h: number, top: number, bottom: number) => {
    const run = ink.createLinearGradient(0, y, 0, y + h);
    run.addColorStop(0, `rgb(20 8 20 / ${top})`);
    run.addColorStop(1, `rgb(20 8 20 / ${bottom})`);
    ink.fillStyle = run;
    ink.fillRect(x, y, w, h);
  };

  // Head. Chin at the bottom, the nose at 64.
  box(look.skin, 0, 0, 128, 128);
  if (look.bald) {
    // What is left of it runs round the back, from ear to ear.
    for (const x of [0, 98]) box(look.hair, x, 46, 30, 82);
    for (const x of [28, 92]) box(look.hair, x, 44, 8, 30);
    ink.globalAlpha = 0.25;
    box('#fff', 50, 8, 26, 14);
    ink.globalAlpha = 1;
  } else {
    box(look.hair, 0, 0, 128, 30);
    box(look.hair, 0, 0, 36, 84);
    box(look.hair, 92, 0, 36, 84);
    for (let x = 36; x < 92; x += 7) box(look.hair, x, 28, 7, 4 + ((x * 7 + person * 5) % 9));
  }
  for (const [x, inner] of [
    [48, 3],
    [73, -1],
  ]) {
    box('#8a5a42', x - 1, 50, 13, 10);
    box('#f7f2e8', x, 52, 11, 8);
    box('#2a2430', x + 3 + inner / 2, 52, 5, 8);
    box(look.bald ? '#3a2a26' : look.hair, x - 2, 43, 15, 4);
  }
  box('#0000002e', 60, 58, 10, 18);
  box('#ffffff26', 62, 56, 4, 18);
  box('#6d2f2b', 53, 88, 23, 5);
  box('#f4e9dc', 56, 88, 17, 2);
  if (look.moustache) box(look.hair, 49, 78, 31, 9);
  if (look.glasses) {
    ink.strokeStyle = '#1c1820';
    ink.lineWidth = 3;
    ink.strokeRect(45, 48, 17, 15);
    ink.strokeRect(70, 48, 17, 15);
    box('#1c1820', 62, 52, 8, 3);
    box('#1c1820', 24, 52, 21, 3);
    box('#1c1820', 87, 52, 21, 3);
  }
  shade(0, 96, 128, 32, 0, 0.35);

  // Chest: a shirt, a tie, a pocket with a pen in it, a belt.
  box(look.shirt, 128, 0, 128, 128);
  if (person === 3) {
    // A thick jumper.
    for (let y = 0; y < 112; y += 6) box('#0000001c', 128, y, 128, 2);
    for (let x = 128; x < 256; x += 8) box(look.trim, x, 18 + (x % 16 ? 5 : 0), 5, 9);
    box(look.trim, 128, 0, 128, 16);
  } else {
    ink.fillStyle = '#ffffff30';
    for (let x = 128; x < 256; x += 12) ink.fillRect(x, 0, 2, 112);
    box('#f1e8da', 176, 0, 32, 9);
    if (look.tie) {
      ink.fillStyle = look.trim;
      ink.beginPath();
      ink.moveTo(187, 2);
      ink.lineTo(197, 2);
      ink.lineTo(200, 74);
      ink.lineTo(192, 84);
      ink.lineTo(184, 74);
      ink.fill();
      for (let y = 14; y < 76; y += 12) box('#ffffff50', 186, y, 13, 3);
    } else for (let y = 14; y < 104; y += 16) box('#00000060', 190, y, 4, 4);
    box('#00000030', 208, 34, 22, 24);
    box(look.shirt, 209, 36, 20, 21);
    box('#1d2c66', 214, 28, 3, 14);
    // The crumpled look of someone who has been in a bunker for a while.
    for (let i = 0; i < 12; i++)
      box('#00000022', 132 + ((i * 47) % 110), 16 + ((i * 29) % 84), 16, 2);
  }
  shade(128, 60, 128, 52, 0, 0.25);
  box('#2a1f1a', 128, 110, 128, 10);
  box('#c9ad62', 186, 110, 13, 10);
  box(look.trousers, 128, 120, 128, 8);

  // A leg.
  box(look.trousers, 0, 128, 128, 104);
  box('#0000002c', 62, 128, 3, 104);
  for (let i = 0; i < 6; i++) box('#00000024', (i * 37) % 100, 176 + ((i * 13) % 20), 26, 2);
  shade(0, 190, 128, 42, 0, 0.3);
  box('#231a18', 0, 232, 128, 24);

  // An arm.
  const cuff = person === 3 ? 226 : 168;
  box(look.skin, 128, 128, 128, 128);
  box(look.shirt, 128, 128, 128, cuff - 128);
  shade(128, cuff - 6, 128, 10, 0, 0.35);
  if (person === 0) box('#d8c06a', 128, 218, 128, 6);
  for (let x = 128; x < 256; x += 16) box('#00000030', x, 246, 2, 10);
  return canvas;
}

/** It is a picture of a zucchini, unrolled. */
function peel() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET;
  const ink = canvas.getContext('2d')!;
  ink.fillStyle = '#3f7a2c';
  ink.fillRect(0, 0, SHEET, SHEET);
  for (let i = 0; i < 260; i++) {
    ink.fillStyle = i % 3 ? '#a9cf6a55' : '#1d4a1a66';
    ink.fillRect((i * 97) % SHEET, (i * 61) % SHEET, 5 + (i % 7), 9 + (i % 23));
  }
  for (let x = 10; x < SHEET; x += 43) {
    ink.fillStyle = '#c3dc7f77';
    ink.fillRect(x, 0, 7, SHEET);
  }
  // The end where the flower was, and the stem.
  ink.fillStyle = '#e4d98a';
  ink.fillRect(0, SHEET - 14, SHEET, 14);
  ink.fillStyle = '#8f9a55';
  ink.fillRect(0, 0, SHEET, 26);
  return canvas;
}

type Ring = [y: number, wide: number, deep: number, x?: number, z?: number];

/** Everyone's corners in one list. */
function build() {
  const position: number[] = [];
  const normal: number[] = [];
  const paint: number[] = [];
  const bone: number[] = [];
  const corner = (at: number[], n: number[], u: number, v: number, b: number, layer: number) => {
    position.push(...at);
    normal.push(...n);
    paint.push(u, v, layer);
    bone.push(b);
  };

  const put = (person: number, stout: number) => {
    /** A tube through a list of rings, closed at both ends, wearing part of the sheet. */
    return (which: number, rings: Ring[], [u0, v0, u1, v1]: number[], sides = 8, square = 0.75) => {
      const id = person * BONES + which;
      const [top, bottom] = [rings[0][0], rings.at(-1)![0]];
      const point = (ring: Ring, s: number) => {
        // Start at the back, so the seam is where nobody looks.
        const a = ((s + 0.5) / sides) * Math.PI * 2;
        const [sin, cos] = [Math.sin(a), Math.cos(a)];
        const round = (n: number) => Math.sign(n) * Math.abs(n) ** square;
        const [y, wide, deep, x = 0, z = 0] = ring;
        return {
          at: [x - round(sin) * wide * stout, y, z + round(cos) * deep * stout],
          n: [-sin, 0.1, cos],
        };
      };
      const uv = (ring: Ring, s: number) =>
        [
          // The facet at the back closes the circle, in one colour.
          (u0 + ((Math.min(s, sides - 1) + 0.5) / sides) * (u1 - u0)) / SHEET,
          (v0 + ((top - ring[0]) / (top - bottom)) * (v1 - v0)) / SHEET,
        ] as const;
      for (let r = 0; r + 1 < rings.length; r++)
        for (let s = 0; s < sides; s++)
          for (const [dr, ds] of [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 0],
            [0, 1],
            [1, 1],
          ]) {
            const ring = rings[r + dr];
            const { at, n } = point(ring, s + ds);
            corner(at, n, ...uv(ring, s + ds), id, person);
          }
      for (const end of [0, 1]) {
        const ring = rings[end ? rings.length - 1 : 0];
        const [y, , , x = 0, z = 0] = ring;
        for (let s = 0; s < sides; s++) {
          const n = [0, end ? -1 : 1, 0];
          const [, v] = uv(ring, s);
          const middle = (u0 + u1) / 2 / SHEET;
          const pair = end ? [s, s + 1] : [s + 1, s];
          corner([x, y, z], n, middle, v, id, person);
          for (const k of pair) corner(point(ring, k).at, n, middle, v, id, person);
        }
      }
    };
  };
  wardrobe.forEach((look, person) => {
    const tube = put(person, look.wide);
    const belly = person === 0 ? 1.35 : 1;

    tube(PELVIS, [
      [4, 6.6, 4.4 * belly],
      [-1, 7.1, 4.7],
      [-3.2, 6.9, 4.4],
    ], [128, 121, 256, 127]); // prettier-ignore
    tube(CHEST, [
      [19.5, 3.4, 3],
      [17.6, 7.6, 3.9],
      [13, 8.4, 5],
      [6, 7.2, 4.7 * belly, 0, belly > 1 ? -1 : 0],
      [0, 6.7, 4.5 * belly, 0, belly > 1 ? -0.8 : 0],
    ], [128, 0, 256, 120]); // prettier-ignore
    tube(HEAD, [
      [-3, 2.6, 2.6, 0, 0.6],
      [1.5, 2.8, 2.8, 0, 0.4],
    ].reverse() as Ring[], [40, 118, 88, 126], 6); // prettier-ignore
    tube(HEAD, [
      [12.6, 2.6, 2.8, 0, 0.6],
      [11.4, 4.3, 4.8, 0, 0.3],
      [8, 4.9, 5.4],
      [4, 4.6, 5.2],
      [1.4, 3.9, 4.7, 0, -0.3],
      [-0.4, 2.7, 3.4, 0, -0.8],
    ], [0, 0, 128, 128], 10, 0.85); // prettier-ignore
    // The nose, the ears.
    tube(HEAD, [
      [7, 0.4, 0.5, 0, -5.2],
      [4.2, 1.1, 1.5, 0, -5.9],
      [3.6, 0.8, 1, 0, -5.4],
    ], [4, 100, 24, 112], 4); // prettier-ignore
    for (const side of [-1, 1])
      tube(HEAD, [
        [7.4, 0.5, 1.2, side * 5, 0.8],
        [4, 0.5, 0.9, side * 4.8, 0.6],
      ], [4, 100, 24, 112], 4); // prettier-ignore

    for (const side of [0, 1]) {
      const out = side ? 1 : -1;
      // A shoulder, or you see daylight when they wave.
      tube(CHEST, [
        [20, 1.6, 1.6, out * 8.4],
        [18.6, 3, 3, out * 8.5],
        [15.6, 3.1, 3.1, out * 8.4],
        [13.4, 1.6, 1.6, out * 7.8],
      ], [132, 40, 142, 52], 6); // prettier-ignore
      tube(ARMS + side * 2, [
        [1.6, 1.9, 2],
        [-0.5, 3, 3],
        [-6, 2.5, 2.6],
        [-11.2, 1.9, 2.1],
      ], [128, 128, 256, 192], 6); // prettier-ignore
      tube(ARMS + side * 2 + 1, [
        [0.8, 2, 2.1],
        [-5, 1.8, 1.9],
        [-9.6, 1.25, 1.5],
        [-10.8, 1.3, 2.2, 0, -0.2],
        [-12.8, 1.35, 2.5, 0, -0.4],
        [-14.4, 1.1, 2.2, 0, -0.5],
        [-16.4, 0.7, 1.5, 0, -0.7],
      ], [128, 186, 256, 256], 6); // prettier-ignore
      // A thumb.
      tube(ARMS + side * 2 + 1, [
        [-10.6, 0.7, 0.8, 0, -2],
        [-12.4, 0.75, 0.85, -out * 0.5, -3.3],
        [-13.8, 0.45, 0.5, -out * 0.6, -3.7],
      ], [132, 232, 150, 244], 4); // prettier-ignore
      tube(LEGS + side * 2, [
        [2.4, 3, 3.9],
        [-1.5, 3.65, 4.25],
        [-7, 3.35, 3.7],
        [-15.2, 2.5, 2.9],
      ], [0, 128, 128, 186], 6); // prettier-ignore
      tube(LEGS + side * 2 + 1, [
        [0.8, 2.6, 3],
        [-6, 2.5, 3],
        [-13, 2.1, 2.5],
      ], [0, 184, 128, 232], 6); // prettier-ignore
      tube(LEGS + side * 2 + 1, [
        [-12.2, 2.2, 3, 0, -0.4],
        [-14.6, 2.5, 5.2, 0, -2.2],
        [-16.5, 2.6, 5.6, 0, -2.4],
      ], [0, 233, 128, 255], 6); // prettier-ignore
    }
  });
  put(PEOPLE, 1)(0, [
    [LONG + 3, 0.7, 0.7],
    [LONG, 1.1, 1.1],
    [LONG - 1.5, 2.3, 2.3],
    [LONG * 0.8, 2.9, 2.9],
    [LONG * 0.45, 3.4, 3.4],
    [LONG * 0.15, 3.9, 3.9],
    [LONG * 0.03, 3, 3],
    [0, 1.2, 1.2],
  ], [0, 0, 256, 256], 8, 0.9); // prettier-ignore
  return {
    aPosition: { data: new Float32Array(position), size: 3 as const },
    aNormal: { data: new Float32Array(normal), size: 3 as const },
    aPaint: { data: new Float32Array(paint), size: 3 as const },
    aBone: { data: new Uint8Array(bone), size: 1 as const },
  };
}

const vertex = /* glsl */ `
in vec3 aPosition, aNormal, aPaint;
in float aBone;
uniform mat4 uBones[${ALL}];
uniform float uSeeMe;
out vec3 vNormal, vPaint, vPosition;
void main() {
  int bone = int(aBone + 0.5);
  mat4 at = uBones[bone];
  vec4 world = at * vec4(aPosition, 1.0);
  vPosition = world.xyz;
  vNormal = mat3(at) * aNormal;
  vPaint = aPaint;
  gl_Position = uViewProjection * vec4(world.xyz, 1.0);
  // You have a shadow, but no body to trip over.
  if (bone >= ${(PEOPLE - 1) * BONES} && bone < ${ALL - 1} && !uShadowPass && uSeeMe < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const fragment = /* glsl */ `
in vec3 vNormal, vPaint, vPosition;
uniform sampler2DArray uClothes;
void main() {
  vec3 color = texture(uClothes, vPaint).rgb;
  vec3 n = normalize(vNormal);
  // Under the bunker's roof there is no sky, only his lamp over the desk.
  float inside = indoors(vPosition);
  vec3 above = mix(vec3(0.46, 0.33, 0.32), vec3(0.50, 0.47, 0.70), n.y * 0.5 + 0.5);
  vec3 sum = above * mix(vec3(1.0), vec3(1.25, 0.98, 0.70), inside);
  float facing = dot(n, uSun);
  // Wrapped a little around the edges, or their faces go black against the sunset.
  sum += GOLD * (1.0 - inside) * (max(facing, 0.0) * 1.7 + 0.12) * sunlight(vPosition, vec3(0));
  const vec4 lamps[5] = vec4[](vec4(263, -169, -2272, 380), vec4(318, -48, -2100, 420),
    vec4(720, -159, -2216, 230), vec4(228, -232, 2984, 230), vec4(-568, -63, -2306, 230));
  for (int i = 0; i < 5; i++) {
    vec3 to = lamps[i].xyz - vPosition;
    float away = length(to);
    float reach = max(0.0, 1.0 - away / lamps[i].w);
    sum += LAMP * reach * reach * (dot(n, to / away) * 0.7 + 0.5) * 2.2 * (i == 0 ? inside : 1.0 - inside);
  }
  color *= sum;
  // The edge that catches the evening.
  vec3 toward = normalize(vPosition - uEye);
  float rim = pow(1.0 - abs(dot(n, toward)), 3.0) * max(dot(toward, uSun), 0.0);
  color += SUNSET * rim * 0.7 * (1.0 - inside);
  float d = distance(vPosition, uEye);
  oColor = vec4(mix(color, sky(normalize(vec3(toward.x, 0.05, toward.z))) * 0.8, far(d) * 0.8 * (1.0 - inside)), 1.0);
}`;

/** The people and where their bones are. Fill in the poses, then `stand` each one. */
export class Crowd {
  readonly bones = new Float32Array(ALL * 16);
  /** From inside your own head you only see your shadow. */
  seeMe = 0;

  layer(texture: (canvases: HTMLCanvasElement[]) => Texture): Layer {
    return {
      attributes: build(),
      vertex,
      fragment,
      casts: true,
      textures: { uClothes: texture([...wardrobe.map(dress), peel()]) },
      values: { uBones: this.bones, uSeeMe: () => this.seeMe },
    };
  }

  /** The zucchini, from `x, y, z` along a direction, so many times its size. */
  lay(x: number, y: number, z: number, dx: number, dy: number, dz: number, long = 1, thick = 1) {
    const { bones } = this;
    const o = (ALL - 1) * 16;
    const size = Math.hypot(dx, dy, dz);
    dx /= size;
    dy /= size;
    dz /= size;
    // Any two directions at right angles to it will do. It is round.
    const flat = Math.hypot(dx, dz);
    const [ax, az] = flat > 0.01 ? [dz / flat, -dx / flat] : [1, 0];
    bones[o] = ax * thick;
    bones[o + 1] = 0;
    bones[o + 2] = az * thick;
    bones[o + 4] = dx * long;
    bones[o + 5] = dy * long;
    bones[o + 6] = dz * long;
    bones[o + 8] = -az * dy * thick;
    bones[o + 9] = (az * dx - ax * dz) * thick;
    bones[o + 10] = ax * dy * thick;
    bones[o + 12] = x;
    bones[o + 13] = y;
    bones[o + 14] = z;
    bones[o + 15] = 1;
  }

  /** Someone has it: at the ear when `phone` is 1, over the shoulder when it is 0. */
  hold(person: number, phone: number) {
    for (let k = 0; k < 6; k++) grip[k] = 0;
    for (const [bone, share, x, y, z, dy, dz] of grips) {
      const part = share ? phone : 1 - phone;
      const b = (person * BONES + bone) * 16;
      const m = this.bones;
      for (let r = 0; r < 3; r++) {
        grip[r] += (m[b + r] * x + m[b + 4 + r] * y + m[b + 8 + r] * z + m[b + 12 + r]) * part;
        grip[3 + r] += (m[b + 4 + r] * dy + m[b + 8 + r] * dz) * part;
      }
    }
    this.lay(grip[0], grip[1], grip[2], grip[3], grip[4], grip[5]);
  }

  /** Put someone's feet here, in this pose. */
  stand(person: number, x: number, y: number, z: number, yaw: number, pose: Pose) {
    const { bones } = this;
    const { tall } = wardrobe[person];
    for (let b = 0; b < BONES; b++) {
      const px = joints[b][0];
      const py = joints[b][1];
      const pz = joints[b][2];
      const parent = parents[b];
      const o = (person * BONES + b) * 16;
      turn(pose.angles[b * 3], pose.angles[b * 3 + 1], pose.angles[b * 3 + 2]);
      if (parent < 0) {
        // The feet are the origin, and the whole of them faces where they are going.
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        for (let c = 0; c < 3; c++) {
          const lx = local[c * 3];
          const ly = local[c * 3 + 1];
          const lz = local[c * 3 + 2];
          bones[o + c * 4] = (cos * lx - sin * lz) * tall;
          bones[o + c * 4 + 1] = ly * tall;
          bones[o + c * 4 + 2] = (sin * lx + cos * lz) * tall;
          bones[o + c * 4 + 3] = 0;
        }
        bones[o + 12] = x;
        bones[o + 13] = y + (py + pose.sink) * tall;
        bones[o + 14] = z;
        bones[o + 15] = 1;
        continue;
      }
      const p = (person * BONES + parent) * 16;
      for (let r = 0; r < 3; r++) {
        const a = bones[p + r];
        const b2 = bones[p + 4 + r];
        const c2 = bones[p + 8 + r];
        for (let c = 0; c < 3; c++)
          bones[o + c * 4 + r] = a * local[c * 3] + b2 * local[c * 3 + 1] + c2 * local[c * 3 + 2];
        bones[o + 12 + r] = a * px + b2 * py + c2 * pz + bones[p + 12 + r];
      }
      bones[o + 3] = bones[o + 7] = bones[o + 11] = 0;
      bones[o + 15] = 1;
    }
  }
}

const grip = new Float32Array(6);
/** On which bone, for the phone or not, where the thick end is, and which way up. */
const grips = [
  [HEAD, 1, 7.6, -7.5, -9.5, 0.86, 0.5],
  [CHEST, 0, 9.4, 18.5, -19, 0.22, 1],
] as const;
const local = new Float32Array(9);
/** Nod, then lean, then turn. Columns first. Positive nods swing a limb forward, to −z. */
function turn(x: number, y: number, z: number) {
  const sx = Math.sin(x);
  const cx = Math.cos(x);
  const sy = Math.sin(-y);
  const cy = Math.cos(-y);
  const sz = Math.sin(z);
  const cz = Math.cos(z);
  local[0] = cy * cz + sy * sx * sz;
  local[1] = cx * sz;
  local[2] = -sy * cz + cy * sx * sz;
  local[3] = -cy * sz + sy * sx * cz;
  local[4] = cx * cz;
  local[5] = sy * sz + cy * sx * cz;
  local[6] = sy * cx;
  local[7] = -sx;
  local[8] = cy * cx;
}
