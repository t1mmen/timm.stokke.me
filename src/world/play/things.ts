/**
 * What stands in the jungle in every year: his own words on boards, six photos in the
 * big hut, the greeting on the rim and a computer that is still busy. Each era draws
 * them with its own light, so the marker cuts through them like through everything else.
 */
import type { EraId } from '../../data/eras';
import type { Kit, Layer, Look } from '../look';
import type { Texture } from '../gl';
import type { WorldMap } from '../map';

interface Sign {
  text: string;
  /** Where its foot stands, and which way it faces. */
  at: [x: number, z: number];
  yaw: number;
  size?: [wide: number, high: number];
}
/** From the readme of August 1998 and from the page. Not a word changed. */
export const signs: Sign[] = [
  {
    text: 'Yeah, yeah, I know I should have added the river.',
    at: [540, 570],
    yaw: -1.25,
  },
  {
    text: "It's too bright, but I don't wanna go tru another 40+ hours of VIS'ing again",
    at: [2008, -520],
    yaw: -1.75,
    size: [86, 46],
  },
  {
    text: 'About 10-15 hours... (Including learning WC)',
    at: [-262, 560],
    yaw: 1.2,
  },
  {
    text: 'You may do whatever you want with it AS LONG AS YOU GIVE ME CREDITS.',
    at: [1975, 690],
    yaw: -1.7,
    size: [86, 46],
  },
  {
    text: 'The real magic of the world is to make something better, without making something else worse.',
    at: [150, -640],
    yaw: -0.74,
    size: [90, 46],
  },
];

/** The computer stands on the bench in the lookout hut. */
export const machine = { x: 2068, y: 40, z: -776 };
export const tower = { x: 2076, z: 772 };

const photos = ['in-canada', 'd-o-double-gg', 'talk-on-the-fruit', 'd-o-double-g', 'ride-horses', 'explore-stuff']; // prettier-ignore
const dithered = import.meta.glob<string>('../../assets/eras/1998/*-*.gif', {
  eager: true,
  query: '?url',
  import: 'default',
});

const SHEET = 2048;
const CELL = [512, 272];
const GREETING = 544;
const PRINTS = 800;
/**
 * The second line of the greeting is seven pixels high in 1998, too few for a real typeface.
 * That year gets one made of blocks, which is kept in this corner of the sheet.
 */
const LINE = GREETING + 134;
const BLOCKS = [512, 272, 1024];
const by = [
  '1110.10001...11111.1.10001.10001',
  '1001.01010.....1...1.11011.11011',
  '1110...1.......1...1.10101.10101',
  '1001...1.......1...1.10001.10001',
  '1110...1.......1...1.10001.10001',
];
const [PRINT_WIDE, PRINT_HIGH] = [340, 440];
const OLD_PRINTS = PRINTS + PRINT_HIGH;

/** What a corner belongs to. */
const [WOOD, PLAIN, SCREEN, PHOTO, LETTERS] = [0, 1, 2, 3, 4];

type V3 = [number, number, number];
type Patch = [u0: number, v0: number, u1: number, v1: number];

class Shapes {
  point: number[] = [];
  side: number[] = [];
  sheet: number[] = [];
  lamp: number[] = [];
  tone: number[] = [];

  /** A rectangle facing `yaw`, tipped back by `tip`. Patches are in pixels of the sheet. */
  face(
    at: V3,
    wide: number,
    high: number,
    yaw: number,
    kind: number,
    patch: Patch,
    lamp: number[],
    tone: V3 = [1, 1, 1],
    tip = 0
  ) {
    // prettier-ignore
    const [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)];
    const across = [fz, 0, -fx];
    const up = [-fx * Math.sin(tip), Math.cos(tip), -fz * Math.sin(tip)];
    const out = [fx * Math.cos(tip), Math.sin(tip), fz * Math.cos(tip)];
    const [u0, v0, u1, v1] = patch.map(n => n / SHEET);
    const corner = (s: number, t: number) => {
      for (let k = 0; k < 3; k++)
        this.point.push(at[k] + (across[k] * s * wide) / 2 + (up[k] * t * high) / 2);
      this.side.push(...out);
      this.sheet.push(s < 0 ? u0 : u1, t > 0 ? v0 : v1, kind);
      this.lamp.push(...lamp);
      this.tone.push(...tone);
    };
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) corner(s, t); // prettier-ignore
  }

  /** A box with its front facing `yaw`. Only the front may carry a picture. */
  box(
    at: V3,
    [wide, high, deep]: V3,
    yaw: number,
    kind: number,
    lamp: number[],
    tone?: V3,
    front: Patch = [0, 0, 0, 0]
  ) {
    // prettier-ignore
    const [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)];
    const move = (x: number, y: number, z: number): V3 => [
      at[0] + fz * x + fx * z,
      at[1] + y,
      at[2] - fx * x + fz * z,
    ];
    const none: Patch = [0, 0, 0, 0];
    this.face(move(0, 0, deep / 2), wide, high, yaw, kind, front, lamp, tone);
    this.face(move(0, 0, -deep / 2), wide, high, yaw + Math.PI, kind, none, lamp, tone);
    this.face(move(wide / 2, 0, 0), deep, high, yaw - Math.PI / 2, kind, none, lamp, tone);
    this.face(move(-wide / 2, 0, 0), deep, high, yaw + Math.PI / 2, kind, none, lamp, tone);
    this.face(move(0, high / 2, 0), wide, deep, yaw, kind, none, lamp, tone, Math.PI / 2);
    this.face(move(0, -high / 2, 0), wide, deep, yaw, kind, none, lamp, tone, -Math.PI / 2);
  }
}

/** Where in the baked light this spot of the ground is, so a board is as bright as its grass. */
function lampAt({ parts, position, index, light }: WorldMap, x: number, z: number) {
  for (const { material, first, count } of parts) {
    if (material !== 'grass') continue;
    for (let i = first; i < first + count; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      const [ax, az] = [position[a * 4] / 8, position[a * 4 + 2] / 8];
      const [bx, bz] = [position[b * 4] / 8 - ax, position[b * 4 + 2] / 8 - az];
      const [cx, cz] = [position[c * 4] / 8 - ax, position[c * 4 + 2] / 8 - az];
      const area = bx * cz - cx * bz;
      if (area > -0.01) continue;
      const v = ((x - ax) * cz - cx * (z - az)) / area;
      const w = (bx * (z - az) - (x - ax) * bz) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      return [0, 1].map(
        k => (light[a * 2 + k] * (1 - v - w) + light[b * 2 + k] * v + light[c * 2 + k] * w) / 65535
      );
    }
  }
  return [0, 0];
}

function build(map: WorldMap) {
  const shapes = new Shapes();
  signs.forEach(({ at: [x, z], yaw, size: [wide, high] = [76, 44] }, i) => {
    const lamp = lampAt(map, x, z);
    const foot = map.ground.at(x, z);
    const [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)];
    const middle = foot + 30 + high / 2;
    for (const s of [-0.34, 0.34])
      shapes.box(
        [x + fz * wide * s - fx * 2.6, middle - 22, z - fx * wide * s - fz * 2.6],
        [4, high + 52, 3],
        yaw + s * 0.06,
        WOOD,
        lamp
      );
    // Three planks, none of them cut or nailed quite straight.
    for (let n = 0; n < 3; n++) {
      const [u, v] = [(i % 4) * CELL[0], Math.floor(i / 4) * CELL[1]];
      const slide = [1.5, -1.8, 0.6][n];
      const long = wide + [0, 3, -2][n];
      // The writing is straight, also where the planks are not.
      const [from, to] = [-1, 1].map(
        end => u + (0.5 + (slide + (end * long) / 2) / wide) * CELL[0]
      );
      shapes.box(
        [x + fz * slide, middle + (high / 3) * (1 - n), z - fx * slide],
        [long, high / 3 - 0.5, 2.4],
        yaw + [0.012, -0.015, 0.008][n],
        WOOD,
        lamp,
        undefined,
        [from, v + (CELL[1] / 3) * n, to, v + (CELL[1] / 3) * (n + 1)]
      );
    }
  });

  // Three on each long wall of the big hut, a little crooked.
  const inside = lampAt(map, -500, 400);
  photos.forEach((_, i) => {
    const north = i < 3;
    const u = i * (PRINT_WIDE + 1);
    shapes.face(
      [[-640, -585, -530, -530, -585, -640][i], -134, north ? 281.2 : 526.8],
      34,
      44,
      north ? Math.PI : 0,
      PHOTO,
      [u, PRINTS, u + PRINT_WIDE, PRINTS + PRINT_HIGH],
      inside
    );
  });

  // The greeting stands on the rim, like the one in the hills. Cut from boards, so it has a back.
  const far = -0.6;
  for (let n = 0; n < 5; n++) {
    const back = 6 * n;
    shapes.face(
      [-124 + Math.sin(far) * back, 448, -792 - Math.cos(far) * back],
      1600,
      200,
      far + Math.PI,
      LETTERS,
      [0, GREETING + 6, SHEET, GREETING + 250],
      [0, 0],
      n ? [0.42, 0.36, 0.3] : [1, 1, 1]
    );
  }

  // A computer of the time: case, screen, keys.
  const { x, y, z } = machine;
  const beige: V3 = [0.74, 0.72, 0.66];
  const shade: V3 = [0.5, 0.46, 0.38];
  const lamp = lampAt(map, 2160, -480);
  const east = Math.PI / 2;
  shapes.box([x, y + 3.2, z], [23, 6.4, 20], east, PLAIN, lamp, beige);
  shapes.box([x + 10.1, y + 3.4, z + 5], [9, 1.2, 0.6], east, PLAIN, lamp, [0.12, 0.12, 0.12]);
  shapes.box([x, y + 7.4, z], [12, 2, 11], east, PLAIN, lamp, shade);
  shapes.box([x + 1, y + 16, z], [21, 17, 14], east, PLAIN, lamp, beige);
  shapes.box([x - 7, y + 16, z], [15, 13, 8], east, PLAIN, lamp, shade);
  shapes.face([x + 8.2, y + 16.6, z], 16.6, 12.6, east, SCREEN, [0, 0, SHEET, SHEET], lamp);
  // The note taped to it.
  shapes.face([x + 8.4, y + 25, z - 5.4], 9.4, 5, east - 0.06, PHOTO, [1536, 272, 2048, 544], lamp);
  return shapes;
}

/** Paint for every board and print, on one sheet. */
function paint() {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = SHEET;
  const pen = sheet.getContext('2d')!;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, SHEET, SHEET);
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-now');
  const letters = (weight: number, size: number) =>
    (pen.font = `${weight} ${size}px ${family || 'Arial'}, sans-serif`);

  /** As large as it can be and still fit, in the middle of its box. */
  const fit = (text: string, [x, y]: number[], [wide, high]: number[], weight = 800) => {
    for (let size = 90; size > 16; size -= 2) {
      letters(weight, size);
      const lines: string[] = [];
      let line = '';
      for (const word of text.split(' ')) {
        const longer = line ? `${line} ${word}` : word;
        if (pen.measureText(longer).width > wide && line) {
          lines.push(line);
          line = word;
        } else line = longer;
      }
      lines.push(line);
      const step = size * 1.08;
      const widest = Math.max(...lines.map(each => pen.measureText(each).width));
      if (lines.length * step > high || widest > wide) continue;
      lines.forEach((each, n) =>
        pen.fillText(each, x + wide / 2, y + high / 2 + (n - (lines.length - 1) / 2) * step)
      );
      return;
    }
  };
  pen.fillStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  signs.forEach(({ text }, i) =>
    fit(
      text,
      [(i % 4) * CELL[0] + 26, Math.floor(i / 4) * CELL[1] + 16],
      [CELL[0] - 52, CELL[1] - 32]
    )
  );
  // As large as each other, almost: 1998 has only a handful of pixels for the second line.
  pen.textBaseline = 'alphabetic';
  letters(900, 164);
  pen.letterSpacing = '6px';
  pen.fillText('WELCOME TO THE JUNGLE', SHEET / 2, GREETING + 126, SHEET - 40);
  letters(900, 142);
  pen.letterSpacing = '16px';
  pen.fillText('BY TIMM', SHEET / 2, GREETING + 246);
  pen.letterSpacing = '0px';
  pen.textBaseline = 'middle';
  const block = 22;
  const left = BLOCKS[0] + (BLOCKS[2] - by[0].length * block) / 2;
  by.forEach((row, j) =>
    [...row].forEach((on, i) => {
      if (on === '1') pen.fillRect(left + i * block, BLOCKS[1] + 2 + j * block, block, block);
    })
  );

  pen.fillStyle = '#ffe27a';
  pen.fillRect(1536, 272, 512, 272);
  pen.fillStyle = '#26221a';
  fit('46 hours. Do not kick.', [1566, 292], [452, 232], 700);
  return { sheet, pen, fit };
}

/** The page has the photos already. Take those, or the 1998 versions where it has none. */
async function hang({ pen, fit }: ReturnType<typeof paint>) {
  const load = async (src: string) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  await Promise.allSettled(
    photos.map(async (name, i) => {
      const old = await load(dithered[`../../assets/eras/1998/${name}.gif`]);
      const item = document.querySelectorAll<HTMLElement>('.photos li')[i];
      const shown = item?.querySelector('img');
      const caption = [...(item?.querySelector('figcaption')?.childNodes ?? [])]
        .filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent)
        .join('')
        .trim();
      const sharp = shown?.srcset.split(',').find(each => / 480w/.test(each));
      const now = await load(sharp?.trim().split(' ')[0] || shown?.src || old.src).catch(() => old);
      const [fx, fy] = (
        item?.querySelector<HTMLElement>('figure')?.style.getPropertyValue('--focus') || '50% 30%'
      )
        .split(' ')
        .map(n => parseFloat(n) / 100);
      for (const [image, top] of [
        [now, PRINTS],
        [old, OLD_PRINTS],
      ] as const) {
        const [x, y] = [i * (PRINT_WIDE + 1), top];
        const [wide, high] = [PRINT_WIDE - 24, PRINT_HIGH - 92];
        pen.fillStyle = '#eeeae0';
        pen.fillRect(x, y, PRINT_WIDE, PRINT_HIGH);
        const scale = Math.max(wide / image.naturalWidth, high / image.naturalHeight);
        const [w, h] = [wide / scale, high / scale];
        pen.imageSmoothingEnabled = image !== old;
        pen.drawImage(
          image,
          (image.naturalWidth - w) * fx,
          (image.naturalHeight - h) * fy,
          w,
          h,
          x + 12,
          y + 12,
          wide,
          high
        );
        pen.fillStyle = '#2b2a28';
        fit(caption, [x + 14, y + high + 16], [wide - 4, 72], 600);
      }
    })
  );
}

const vertex = /* glsl */ `
in vec3 aPoint, aSide, aSheet, aTone;
in vec2 aLamp;
out vec3 vPoint, vSide, vSheet, vTone;
out vec2 vLamp;
void main() {
  vPoint = aPoint; vSide = aSide; vSheet = aSheet; vTone = aTone; vLamp = aLamp;
  gl_Position = uViewProjection * vec4(aPoint, 1.0);
}`;

/** The colour of the letters on the boards, and of the ones on the rim. */
const inks: Partial<Record<EraId, [ink: string, rim: string]>> = {
  '1998': ['1.0', '0.98, 0.72, 0.16'],
  '2001': ['0.98, 0.99, 1.00', '0.06, 0.16, 0.30'],
  '2018': ['0.10, 0.10, 0.10', '0.75, 0.75, 0.75'],
  '2023': ['1.20, 1.20, 1.20', '0.10, 0.10, 0.10'],
};

const fragment = (era: EraId, look: Look) => {
  const now = era === '2026';
  const [ink, rim] = inks[era] ?? ['0.93, 0.91, 0.84', '0.96, 0.94, 0.88'];
  return /* glsl */ `
in vec3 vPoint, vSide, vSheet, vTone;
in vec2 vLamp;
uniform sampler2D uSheet, uTube;
uniform float uGreeting;
${look.surface}
/** Paint and paper under this era's light. */
vec3 under(vec3 color, vec3 p, vec3 n, float glow) {
  ${
    now
      ? 'color = pow(color, vec3(2.2)); return air(lit(color, p, n) + color * glow, p);'
      : `Surface s = Surface(p, n, vec2(0), vLamp, PLANKS, distance(p, uEye));
  vec3 light = baked(s) * 2.1;
  light = clamp(mix(vec3(dot(light, vec3(0.34))), light, 0.3), vec3(0.62 + glow * 0.3), vec3(1.0)) * (0.86 + 0.14 * dot(n, uSun));
  ${era === '1998' ? 'return printed(color * light);' : 'return color * light;'}`
  }
}
void main() {
  int kind = int(vSheet.z + 0.5);
  vec3 n = normalize(vSide);
  if (kind == ${LETTERS}) {
    float ink = texture(uSheet, vSheet.xy).r;
    ${
      era === '1998'
        ? `vec2 at = vSheet.xy * ${SHEET}.0;
    if (at.y > ${LINE}.0) ink = abs(at.x - ${SHEET / 2}.0) < ${BLOCKS[2] / 2}.0 ? textureLod(uSheet, (at + vec2(0, ${BLOCKS[1] - LINE})) / ${SHEET}.0, 0.0).r : 0.0;`
        : ''
    }
    if (ink < 0.5 || hash(gl_FragCoord.xy) >= uGreeting) discard;
    vec3 color = vec3(${rim}) * vTone;
    ${
      now
        ? 'oColor = vec4(mix(pow(color, vec3(2.2)) * (SUN * 0.42 + 0.5), air(pow(color, vec3(2.2)) * SUN * 0.5, vPoint), 0.6), 1.0);'
        : era === '1998'
          ? 'oColor = vec4(printed(color), 1.0);'
          : 'oColor = vec4(color, 1.0);'
    }
    return;
  }
  if (kind == ${SCREEN}) {
    vec2 uv = vSheet.xy;
    vec3 color = texture(uTube, uv).rgb;
    float lines = 0.86 + 0.14 * sin(uv.y * 420.0);
    vec2 edge = smoothstep(vec2(0.0), vec2(0.04), uv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - uv);
    color = (color * lines + vec3(0.02, 0.04, 0.03)) * edge.x * edge.y;
    oColor = vec4(color${now ? ' * color * 3.2' : ''}, 1.0);
    return;
  }
  if (kind == ${WOOD}) {
    // Grain runs along the plank, whichever way it stands.
    vec2 along = abs(n.y) > 0.5 ? vPoint.xz : vec2(dot(vPoint.xz, vec2(-n.z, n.x)), vPoint.y);
    vec3 wood = surface(Surface(vPoint, n, mod(along * vec2(2.0, 2.6), 256.0), vLamp, PLANKS, distance(vPoint, uEye)));
    float ink = texture(uSheet, vSheet.xy).r * step(0.001, vSheet.x + vSheet.y);
    float worn = ${now ? 'smoothstep(0.2, 0.5, noise(along * 0.9) + 0.35 * noise(along * 3.1))' : '1.0'};
    oColor = vec4(mix(wood, ${era === '1998' ? 'printed(vec3(0.90, 0.86, 0.70))' : `under(vec3(${ink}), vPoint, n, 0.5)`}, ink * (0.35 + 0.65 * worn)), 1.0);
    return;
  }
  vec3 color = vTone;
  if (kind == ${PHOTO}) {
    vec2 uv = vSheet.xy;
    ${['1998', '2000', '2001'].includes(era) ? `if (uv.y > ${(PRINTS / SHEET).toFixed(4)}) uv.y += ${(PRINT_HIGH / SHEET).toFixed(5)};` : ''}
    color = texture(uSheet, uv).rgb;
  }
  oColor = vec4(under(color, vPoint, n, kind == ${PHOTO} ? 0.7 : 0.0), 1.0);
}`;
};

export interface Things {
  props: (era: EraId, look: Look, kit: Kit) => Layer[];
  /** What the computer shows. Call `glow` after drawing on it. */
  tube: CanvasRenderingContext2D;
  glow(): void;
  /** The letters on the rim: 1 is all there, 0 is gone. */
  greeting: { shown: number };
  /** Fetch the photos and put them up. */
  hang(): Promise<void>;
}

export async function things(): Promise<Things> {
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-now');
  await document.fonts.load(`800 40px ${family}`).catch(() => {});
  const painted = paint();
  const tube = document.createElement('canvas').getContext('2d')!;
  tube.canvas.width = 256;
  tube.canvas.height = 192;

  const greeting = { shown: 1 };
  let gl: WebGL2RenderingContext | undefined;
  let sheet: Texture;
  let screen: Texture;
  let shapes: Shapes;
  const again = ({ id }: Texture, from: HTMLCanvasElement, mips: boolean) => {
    if (!gl || gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0 + 15);
    gl.bindTexture(gl.TEXTURE_2D, id);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  };

  return {
    tube,
    greeting,
    glow: () => again(screen, tube.canvas, false),
    async hang() {
      await hang(painted);
      again(sheet, painted.sheet, true);
    },
    props(era, look, kit) {
      if (!gl) {
        gl = kit.gl;
        sheet = kit.texture({ from: painted.sheet, mips: true, clamp: true });
        screen = kit.texture({ from: tube.canvas, clamp: true });
        shapes = build(kit.map);
      }
      const { point, side, sheet: on, tone, lamp } = shapes;
      return [
        {
          attributes: {
            aPoint: { data: new Float32Array(point), size: 3 },
            aSide: { data: new Float32Array(side), size: 3 },
            aSheet: { data: new Float32Array(on), size: 3 },
            aTone: { data: new Float32Array(tone), size: 3 },
            aLamp: { data: new Float32Array(lamp), size: 2 },
          },
          vertex,
          fragment: fragment(era, look),
          textures: { uSheet: sheet, uTube: screen },
          values: { uGreeting: () => greeting.shown },
          casts: era === '2026',
          both: true,
        },
      ];
    },
  };
}
