/** Draws the canyon and everything hung in it. Nothing here knows what the page is. */
import { WALLS, cutRock, type Rock } from './cut';
import { blend, grow, mat, shift, times, type Mat } from './matrix';
import { PICTURE, frameAt, half } from './path';
import { luck } from './pieces';
import { cardShader, scrapShader, skyShader, wallShader } from './shaders';

type Color = [r: number, g: number, b: number];
/** From the page's own teal and green out into the orange of the last photo. */
const RAMP: [number, ...Color][] = [
  [0, 5, 36, 54],
  [0.13, 8, 74, 92],
  [0.26, 18, 128, 132],
  [0.36, 46, 184, 160],
  [0.46, 98, 206, 128],
  [0.56, 214, 214, 92],
  [0.66, 255, 186, 72],
  [0.78, 246, 138, 66],
  [0.89, 214, 106, 62],
  [1, 186, 92, 58],
];
function stone(t: number): Color {
  const i = Math.max(
    1,
    RAMP.findIndex(([at]) => at >= t)
  );
  const [a, b] = [RAMP[i - 1], RAMP[i]];
  const k = (t - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map(c => (a[c] + (b[c] - a[c]) * k) / 255) as Color;
}

export interface Card {
  /** Where its middle is, in the world. */
  place: Mat;
  w: number;
  h: number;
  paper?: WebGLTexture;
  tint: [number, number, number, number];
  bend: number;
  /** How dark and how far off its shadow is, and how long its thread. Nothing at 0. */
  shadow: number;
  lift: number;
  thread: number;
  /** How far in front of the eye. */
  far: number;
}
export const FIRST_WALL = 1500;
export const wallAt = (i: number) => FIRST_WALL + (i / (WALLS - 1)) * (PICTURE - 260 - FIRST_WALL);

export interface Shown {
  /** From the world to the eye, and how much it magnifies. */
  view: Mat;
  focal: number;
  /** For each wall: 0 is a square frame in a straight hall, 1 is rock. */
  rock: Float32Array;
  /** Walls and sky, from nothing to all there. */
  alpha: number;
  day: number;
  /** Where the light comes from, in the world. */
  glow: Float32Array;
  /** Out in the open, with mountains far off. */
  vista: number;
  hall: Mat[];
}

export const SCRAPS = 260;
const MOTES = 700;

const SOURCES = { sky: skyShader, wall: wallShader, card: cardShader, scrap: scrapShader };
type Name = keyof typeof SOURCES;
/**
 * Have the shaders made, without waiting for them: asking how it went would stop
 * the page until it is done. `ready` says when it is free to ask.
 */
export function survey(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  if (!gl) return;
  const quietly = gl.getExtension('KHR_parallel_shader_compile');
  const make = ([vertex, fragment]: string[]) => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return program;
  };
  const programs = Object.fromEntries(
    Object.entries(SOURCES).map(([name, source]) => [name, make(source)])
  ) as Record<Name, WebGLProgram>;
  return {
    gl,
    programs,
    ready: () =>
      !quietly ||
      Object.values(programs).every(p => gl.getProgramParameter(p, quietly.COMPLETION_STATUS_KHR)),
  };
}

export function digCanyon(
  canvas: HTMLCanvasElement,
  { gl, programs }: NonNullable<ReturnType<typeof survey>>,
  colors: Color[]
) {
  const link = (name: Name) => {
    const program = programs[name];
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(
        gl
          .getAttachedShaders(program)!
          .map(shader => gl.getShaderInfoLog(shader))
          .join('') || 'shader'
      );
    const at = new Map<string, WebGLUniformLocation | null>();
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      at.set(name, gl.getUniformLocation(program, name));
    }
    return { program, at: (name: string) => at.get(name) ?? null };
  };
  type Program = ReturnType<typeof link>;
  const skyBox = link('sky');
  const walls = link('wall');
  const cards = link('card');
  const scraps = link('scrap');

  const shape = (program: Program, fields: [string, number][], data?: Float32Array) => {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const wide = fields.reduce((sum, [, n]) => sum + n, 0) * 4;
    let offset = 0;
    for (const [name, n] of fields) {
      const place = gl.getAttribLocation(program.program, name);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, n, gl.FLOAT, false, wide, offset);
      offset += n * 4;
    }
    return { vao, buffer };
  };
  const all = shape(skyBox, [['a_at', 2]], new Float32Array([-1, -1, 3, -1, -1, 3]));
  // Eight strips, so a card can bend.
  const quad = shape(
    cards,
    [['a_at', 2]],
    new Float32Array(
      Array.from({ length: 18 }, (_, i) => [(i % 2) - 0.5, (i >> 1) / 8 - 0.5]).flat()
    )
  );
  const motes = shape(scraps, [
    ['a_at', 4],
    ['a_look', 2],
  ]);
  const chips = shape(scraps, [
    ['a_at', 4],
    ['a_look', 2],
  ]);
  gl.bufferData(gl.ARRAY_BUFFER, SCRAPS * 24, gl.DYNAMIC_DRAW);
  const stoneMesh = shape(walls, [
    ['a_rock', 2],
    ['a_square', 4],
    ['a_info', 3],
  ]);
  const order = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
  gl.bindVertexArray(null);

  const rises: Mat[] = Array.from({ length: WALLS }, mat);
  const stones = Array.from({ length: WALLS }, (_, i) => stone(wallAt(i) / PICTURE));
  const waters = stones.map((c, i): Color => {
    const t = wallAt(i) / PICTURE;
    const later: Color = [(127 + t * 90) / 255, (219 - t * 20) / 255, (255 - t * 90) / 255];
    const early = c.map(n => n * 0.7 + 0.3);
    const k = Math.min(1, Math.max(0, (t - 0.4) / 0.2));
    return c.map((_, n) => early[n] + (later[n] - early[n]) * k) as Color;
  });
  let rock: Rock['parts'] = [];
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let W = 1;
  let H = 1;
  let mid = 0;
  let ratio = 1;
  const lens = mat();
  const all3 = mat();
  const one = mat();
  const sun = new Float32Array(3);
  /** Farthest first. Walls are negative: -1 is the first. */
  const queue = new Int16Array(1024);
  const depths = new Float32Array(1024);
  let queued = 0;
  function line(id: number, far: number) {
    let i = queued++;
    for (; i && depths[i - 1] < far; i--) {
      depths[i] = depths[i - 1];
      queue[i] = queue[i - 1];
    }
    queue[i] = id;
    depths[i] = far;
  }
  const farOf = (m: Mat) => all3[3] * m[12] + all3[7] * m[13] + all3[11] * m[14] + all3[15];

  function aim(focal: number) {
    const near = 40;
    const end = 14000;
    const k = 1100;
    lens.fill(0);
    lens[0] = (2 * focal) / W;
    lens[5] = (-2 * focal) / H;
    // Away from the eye is minus z, and the flat page is `k` away.
    lens[9] = -(1 - (2 * mid) / H);
    lens[13] = k * (1 - (2 * mid) / H);
    lens[10] = -(end + near) / (end - near);
    lens[14] = (k * (end + near) - 2 * end * near) / (end - near);
    lens[11] = -1;
    lens[15] = k;
  }
  const light = (program: Program, day: number) => {
    gl.uniform2f(program.at('u_glow'), sun[0] * ratio, sun[1] * ratio);
    gl.uniform1f(program.at('u_wide'), Math.hypot(W, H) * 0.56 * ratio);
    gl.uniform1f(program.at('u_day'), day);
  };

  const hung = (i: number, { rock: how, hall }: Shown) => blend(one, hall[i], rises[i], how[i]);
  function wall(i: number, shown: Shown, soft: boolean) {
    const { rock: how, alpha } = shown;
    const k = how[i];
    times(one, all3, hung(i, shown));
    gl.uniformMatrix4fv(walls.at('u_place'), false, one);
    gl.uniform1f(walls.at('u_rock'), k);
    gl.uniform1f(walls.at('u_n'), i);
    gl.uniform1f(walls.at('u_alpha'), alpha);
    gl.uniform3fv(walls.at('u_plain'), colors[i]);
    gl.uniform3fv(walls.at('u_stone'), stones[i]);
    gl.uniform3fv(walls.at('u_water'), waters[i]);
    const { from, count, soft: at, softCount } = rock[i];
    gl.drawElements(
      gl.TRIANGLES,
      soft ? softCount : count,
      gl.UNSIGNED_INT,
      (soft ? at : from) * 4
    );
  }

  function quads(place: Mat, kind: number, w: number, h: number, spread: number, bend: number) {
    gl.uniformMatrix4fv(cards.at('u_place'), false, place);
    gl.uniform1i(cards.at('u_kind'), kind);
    gl.uniform2f(cards.at('u_size'), w, h);
    gl.uniform1f(cards.at('u_grow'), spread);
    gl.uniform1f(cards.at('u_bend'), bend);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 18);
  }
  function card(c: Card, mist: number) {
    const [r, g, b, a] = c.tint;
    gl.uniform1f(cards.at('u_mist'), mist);
    if (c.thread > 0) {
      gl.uniform4f(cards.at('u_tint'), 0.4 * a, 0.4 * a, 0.4 * a, 0.4 * a);
      one.set(c.place);
      shift(one, 0, -c.h / 2 - c.thread / 2, 0);
      // It must not cut a line in the card in front of it.
      gl.depthMask(false);
      quads(times(one, all3, one), 2, Math.max(2.4, c.far / 900), c.thread, 0, 0);
      gl.depthMask(true);
    }
    if (c.shadow > 0) {
      gl.depthMask(false);
      gl.uniform4f(cards.at('u_tint'), 0, 0, 0, c.shadow * a);
      one.set(c.place);
      shift(one, 0, c.lift * 0.5, -Math.min(14, c.lift));
      quads(times(one, all3, one), 1, c.w, c.h, 14 + c.lift, c.bend);
      gl.depthMask(true);
    }
    gl.uniform4f(cards.at('u_tint'), r * a, g * a, b * a, a);
    if (c.paper) gl.bindTexture(gl.TEXTURE_2D, c.paper);
    quads(times(one, all3, c.place), c.paper ? 0 : 2, c.w, c.h, 0, c.bend);
  }

  return {
    gl,
    /** Lay the walls along the way again, for a new width. */
    cut(narrow: number) {
      const cutting = cutRock(i => half(wallAt(i)));
      rock = cutting.parts;
      for (let i = 0; i < WALLS; i++) grow(frameAt(rises[i], wallAt(i)), narrow, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, stoneMesh.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, cutting.data, gl.STATIC_DRAW);
      gl.bindVertexArray(stoneMesh.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cutting.index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const data = new Float32Array(MOTES * 6);
      for (let i = 0; i < MOTES; i++) {
        const s = 900 + (i / MOTES) * (PICTURE - 900);
        frameAt(one, s);
        const wide = half(s) * narrow * 1.7;
        shift(one, (luck(i) - 0.5) * wide, (luck(i + 9.5) - 0.55) * 760, 0);
        const size = 3 + luck(i + 3.3) ** 3 * 13;
        data.set([one[12], one[13], one[14], size, luck(i) * 40, 0.5 + luck(i + 1.1) * 0.4], i * 6);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, motes.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    },
    size(w: number, h: number, middle: number, dots: number) {
      [W, H, mid, ratio] = [w, h, middle, dots];
      canvas.width = Math.round(w * dots);
      canvas.height = Math.round(h * dots);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    paper(source: HTMLCanvasElement) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 6);
      return texture;
    },
    draw(shown: Shown, list: Card[], dust: Float32Array, moving: boolean) {
      const { view, focal, alpha, day, glow } = shown;
      aim(focal);
      times(all3, lens, view);
      const toGlow = all3[3] * glow[0] + all3[7] * glow[1] + all3[11] * glow[2] + all3[15];
      for (const k of [0, 1]) {
        const n =
          (all3[k] * glow[0] + all3[4 + k] * glow[1] + all3[8 + k] * glow[2] + all3[12 + k]) /
          Math.max(1, toGlow);
        sun[k] = (n * 0.5 + 0.5) * (k ? H : W);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      queued = 0;
      if (alpha > 0) {
        gl.useProgram(walls.program);
        light(walls, day);
        gl.uniform2f(walls.at('u_hole'), W * 0.43, H * 0.4);
        gl.bindVertexArray(stoneMesh.vao);
        for (let i = 0; i < WALLS; i++) {
          const far = farOf(hung(i, shown));
          if (far < -160 || far > 8200) continue;
          wall(i, shown, false);
          line(-1 - i, far);
        }
        gl.useProgram(skyBox.program);
        light(skyBox, day);
        gl.uniform1f(skyBox.at('u_alpha'), alpha);
        gl.uniform1f(skyBox.at('u_vista'), shown.vista);
        gl.uniformMatrix4fv(skyBox.at('u_view'), false, view);
        gl.uniform3f(skyBox.at('u_lens'), (W / 2) * ratio, (H - mid) * ratio, focal * ratio);
        gl.bindVertexArray(all.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      for (let i = 0; i < list.length; i++) {
        const { place, tint } = list[i];
        const far = (list[i].far = farOf(place));
        if (far > 60 && far < 8000 && tint[3] > 0.003) line(i, far);
      }
      let program: Program | undefined;
      for (let i = 0; i < queued; i++) {
        const id = queue[i];
        const next = id < 0 ? walls : cards;
        if (next !== program) {
          program = next;
          gl.useProgram(next.program);
          gl.bindVertexArray(id < 0 ? stoneMesh.vao : quad.vao);
          if (id >= 0) light(cards, day);
        }
        if (id < 0) {
          // Where a bend folds the soft edge over itself it should not count twice.
          gl.depthFunc(gl.LESS);
          wall(-1 - id, shown, true);
          gl.depthFunc(gl.LEQUAL);
        } else card(list[id], alpha);
      }
      gl.useProgram(scraps.program);
      gl.uniformMatrix4fv(scraps.at('u_place'), false, all3);
      gl.uniform1f(scraps.at('u_focal'), focal * ratio);
      gl.depthMask(false);
      if (alpha > 0 && day > 0.02) {
        gl.uniform1f(scraps.at('u_alpha'), alpha * day);
        gl.uniform1f(scraps.at('u_white'), 1);
        gl.bindVertexArray(motes.vao);
        gl.drawArrays(gl.POINTS, 0, MOTES);
      }
      if (moving) {
        gl.uniform1f(scraps.at('u_alpha'), 1);
        // Seen against white paper too.
        gl.uniform1f(scraps.at('u_white'), 0.8);
        gl.bindVertexArray(chips.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, chips.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, dust);
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.POINTS, 0, SCRAPS);
      }
      gl.bindVertexArray(null);
    },
    /** The nearest card under a spot on the screen. */
    pick(list: Card[], x: number, y: number) {
      let best: Card | undefined;
      const X = (x / W) * 2 - 1;
      const Y = 1 - (y / H) * 2;
      for (const c of list) {
        if (c.tint[3] < 0.5 || c.far < 80 || (best && best.far < c.far)) continue;
        times(one, all3, c.place);
        let inside = true;
        let [px, py] = [0, 0];
        for (let i = 0; i <= 4; i++) {
          const u = ((i % 4 === 1 || i % 4 === 2 ? 1 : -1) * c.w) / 2;
          const v = ((i % 4 > 1 ? 1 : -1) * c.h) / 2;
          const w = Math.max(1, one[3] * u + one[7] * v + one[15]);
          const nx = (one[0] * u + one[4] * v + one[12]) / w;
          const ny = (one[1] * u + one[5] * v + one[13]) / w;
          if (i && (nx - px) * (Y - py) - (ny - py) * (X - px) > 0) inside = false;
          [px, py] = [nx, ny];
        }
        if (inside) best = c;
      }
      return best;
    },
    close() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
export type Canyon = NonNullable<ReturnType<typeof digCanyon>>;
