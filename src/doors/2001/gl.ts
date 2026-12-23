import * as shader from './shaders';
import { ROW, type Word } from './letters';

type RGB = readonly [number, number, number];
export const WHITE: RGB = [1, 1, 1];
export const BLACK: RGB = [0, 0, 0];
export const RED: RGB = [1, 0, 0];

/** Neighbours in the order `letters` counts them: clockwise from north. */
const AROUND = ['0,1', '1,1', '1,0', '1,-1', '0,-1', '-1,-1', '-1,0', '-1,1'];

type Places = Map<string, WebGLUniformLocation>;

/** Line segments, two ends of three numbers each. */
type Segments = number[];

function tunnelLines(): Segments {
  const out: Segments = [];
  const STEP = 1.6;
  // The outline of a square, twenty steps around.
  const rim = (i: number): [number, number] => {
    const t = (i % 5) * STEP - 4;
    return (
      [
        [t, -4],
        [4, t],
        [-t, 4],
        [-4, -t],
      ] as [number, number][]
    )[Math.floor(i / 5) % 4];
  };
  for (let ring = -1; ring < 58; ring++)
    for (let i = 0; i < 20; i++) {
      const [x, y] = rim(i);
      const [x2, y2] = rim((i + 1) % 20);
      const z = -ring * STEP;
      out.push(x, y, z, x2, y2, z, x, y, z, x, y, z - STEP);
    }
  return out;
}

function floorLines(): Segments {
  const out: Segments = [];
  const reach = 60;
  for (let line = -reach; line <= reach; line += 2)
    for (let t = -reach; t < reach; t += 2) {
      out.push(line, 0, t, line, 0, t + 2);
      out.push(t, 0, line, t + 2, 0, line);
    }
  return out;
}

function globeLines(): Segments {
  const out: Segments = [];
  const on = (lon: number, lat: number): [number, number, number] => [
    Math.cos(lon) * Math.cos(lat),
    Math.sin(lat),
    Math.sin(lon) * Math.cos(lat),
  ];
  const ARC = 72;
  const step = (Math.PI * 2) / ARC;
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < ARC / 2; j++) {
      const lon = (i / 24) * Math.PI * 2;
      out.push(...on(lon, j * step - Math.PI / 2), ...on(lon, (j + 1) * step - Math.PI / 2));
    }
  for (let i = 1; i < 12; i++)
    for (let j = 0; j < ARC; j++) {
      const lat = (i / 12 - 0.5) * Math.PI;
      out.push(...on(j * step, lat), ...on((j + 1) * step, lat));
    }
  return out.map(n => n * 10.02);
}

/** Space, on grid paper: the stars are little crosses. */
function starLines(): Segments {
  const out: Segments = [];
  for (let i = 0; i < 260; i++) {
    const y = 1 - (2 * (i + 0.5)) / 260;
    const around = i * 2.39996 + Math.random();
    const flat = Math.sqrt(1 - y * y);
    const [x, up, z] = [Math.cos(around) * flat * 150, y * 150, Math.sin(around) * flat * 150];
    const size = Math.random() < 0.12 ? 1.6 : 0.6;
    out.push(x, up - size, z, x, up + size, z);
    out.push(x - Math.sin(around) * size, up, z + Math.cos(around) * size);
    out.push(x + Math.sin(around) * size, up, z - Math.cos(around) * size);
  }
  return out;
}

export type Studio = ReturnType<typeof studio>;

export function studio(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, stencil: false })!;
  if (!gl) throw new Error('2001 needs WebGL 2');

  function build([vertex, fragment]: readonly [string, string]) {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const part = gl.createShader(type)!;
      gl.shaderSource(part, source);
      gl.compileShader(part);
      gl.attachShader(program, part);
    }
    gl.linkProgram(program);
    return { program, places: undefined as Places | undefined };
  }
  /** Asking about a program waits for it to be built, so nobody asks until it is needed. */
  function placesIn(program: WebGLProgram) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(program)!.map(part => gl.getShaderInfoLog(part));
      throw new Error([gl.getProgramInfoLog(program), ...logs].join('\n'));
    }
    const places: Places = new Map();
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      places.set(name, gl.getUniformLocation(program, name)!);
    }
    return places;
  }
  const programs = {
    lines: build(shader.lines),
    tiles: build(shader.tiles),
    blocks: build(shader.blocks),
    paper: build(shader.paper),
    people: build(shader.people),
    ball: build(shader.ball),
    mosaic: build(shader.mosaic),
  };

  const view = new Float32Array(16);
  const eye = new Float32Array(3);
  let places: Places = new Map();
  let beat = 0;
  let now = 0;

  /** Loose numbers rather than arrays, so setting them sixty times a second leaves no litter. */
  function set(name: string, x: number | RGB | Float32Array, y?: number, z?: number, w?: number) {
    const place = places.get(name);
    if (!place) return;
    if (typeof x !== 'number')
      x.length === 3 ? gl.uniform3fv(place, x) : gl.uniformMatrix4fv(place, false, x);
    else if (y === undefined) gl.uniform1f(place, x);
    else if (z === undefined) gl.uniform2f(place, x, y);
    else if (w === undefined) gl.uniform3f(place, x, y, z);
    else gl.uniform4f(place, x, y, z, w);
  }
  function use(name: keyof typeof programs) {
    const made = programs[name];
    gl.useProgram(made.program);
    places = made.places ??= placesIn(made.program);
    set('uView', view);
    set('uBeat', beat);
    set('uNow', now);
    const screen = places.get('uScreen');
    if (screen) gl.uniform2f(screen, canvas.width, canvas.height);
  }

  const bare = gl.createVertexArray();
  /** One row of `sizes` numbers for every copy that is drawn. */
  function copies(data: Float32Array, sizes: number[]) {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const row = sizes.reduce((a, b) => a + b);
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, row * 4, offset * 4);
      gl.vertexAttribDivisor(i, 1);
      offset += size;
    });
    return { array, buffer, count: data.length / row };
  }
  const drawn = {
    tunnel: copies(new Float32Array(tunnelLines()), [3, 3]),
    floor: copies(new Float32Array(floorLines()), [3, 3]),
    globe: copies(new Float32Array(globeLines()), [3, 3]),
    stars: copies(new Float32Array(starLines()), [3, 3]),
  };
  const kinds = { stars: 0, tunnel: 1, floor: 2, globe: 3 };
  const words = new Map<Word, ReturnType<typeof copies>>();

  function texture(source: TexImageSource, unit: number, seeThrough: boolean) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, seeThrough);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** How big one unit is at a distance of one, as part of half the screen's height. */
  let lens = 1;
  let depth = 0;

  return {
    view,
    get lens() {
      return lens;
    },
    /** How far away the point is that the camera looks at. */
    get depth() {
      return depth;
    },
    set,
    pictures(photo: TexImageSource, him: TexImageSource) {
      texture(photo, 0, false);
      texture(him, 1, true);
    },
    /** Upload a word before it is needed, so a cut never waits for it. */
    ready(word: Word) {
      words.set(word, copies(word.blocks, [4, 2]));
    },
    /** Take block `i` out of a word at a beat, and close up the blocks it was touching. */
    knock({ blocks }: Word, i: number, at: number) {
      const row = i * ROW;
      blocks[row + 5] = at;
      for (let j = 0; j < blocks.length; j += ROW) {
        const side = AROUND.indexOf(
          `${blocks[row] - blocks[j]},${blocks[row + 1] - blocks[j + 1]}`
        );
        if (side >= 0) blocks[j + 2] &= ~(1 << side);
      }
      for (const [word, { buffer }] of words)
        if (word.blocks === blocks) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, blocks);
        }
    },
    /** What time it really is, for things that answer to the visitor and not to the music. */
    tick(real: number) {
      now = real;
    },
    begin(at: number, [r, g, b]: RGB) {
      beat = at;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(r, g, b, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    /** Whatever comes next goes in front of everything so far. */
    front() {
      gl.clear(gl.DEPTH_BUFFER_BIT);
    },
    /** Stand at a point and look at another. `zoom` is 1 for a right angle across the short side. */
    look(
      x: number,
      y: number,
      z: number,
      tx: number,
      ty: number,
      tz: number,
      roll: number,
      zoom: number
    ) {
      let fx = tx - x;
      let fy = ty - y;
      let fz = tz - z;
      const f = Math.hypot(fx, fy, fz);
      fx /= f;
      fy /= f;
      fz /= f;
      const r = Math.hypot(fx, fz) || 1;
      const rx = -fz / r;
      const rz = fx / r;
      const ux = -rz * fy;
      const uy = rz * fx - rx * fz;
      const uz = rx * fy;
      const c = Math.cos(roll);
      const s = Math.sin(roll);
      const ax = rx * c + ux * s;
      const ay = uy * s;
      const az = rz * c + uz * s;
      const bx = ux * c - rx * s;
      const by = uy * c;
      const bz = uz * c - rz * s;
      const short = Math.min(canvas.width, canvas.height);
      const sx = (zoom * short) / canvas.width;
      const sy = (zoom * short) / canvas.height;
      lens = sy;
      depth = f;
      const near = 0.1;
      const far = 400;
      const p = (far + near) / (near - far);
      const q = (2 * far * near) / (near - far);
      const back = -(fx * x + fy * y + fz * z);
      view[0] = ax * sx;
      view[4] = ay * sx;
      view[8] = az * sx;
      view[12] = -(ax * x + ay * y + az * z) * sx;
      view[1] = bx * sy;
      view[5] = by * sy;
      view[9] = bz * sy;
      view[13] = -(bx * x + by * y + bz * z) * sy;
      view[2] = -fx * p;
      view[6] = -fy * p;
      view[10] = -fz * p;
      view[14] = -back * p + q;
      view[3] = fx;
      view[7] = fy;
      view[11] = fz;
      view[15] = back;
      eye[0] = x;
      eye[1] = y;
      eye[2] = z;
    },
    /** Raise or lower the picture without tilting the camera, so tall things stay upright. */
    shift(y: number) {
      for (let i = 0; i < 16; i += 4) view[i + 1] += y * view[i + 3];
    },
    use,
    lines(kind: keyof typeof kinds) {
      gl.uniform1i(places.get('uKind')!, kinds[kind]);
      gl.bindVertexArray(drawn[kind].array);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drawn[kind].count);
    },
    word(word: Word) {
      const made = words.get(word)!;
      gl.bindVertexArray(made.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, made.count);
    },
    /** `count` flat squares. */
    squares(count: number) {
      gl.bindVertexArray(bare);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    },
    people(count: number, shots: Float32Array) {
      gl.uniform1i(places.get('uHim')!, 1);
      gl.uniform4fv(places.get('uShots[0]')!, shots);
      set('uEye', eye);
      gl.bindVertexArray(bare);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    },
    ball() {
      gl.bindVertexArray(bare);
      gl.drawArrays(gl.TRIANGLES, 0, 48 * 24 * 6);
    },
    mosaic() {
      gl.uniform1i(places.get('uPhoto')!, 0);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(bare);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST);
    },
    close() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
