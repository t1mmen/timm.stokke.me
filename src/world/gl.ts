/** The few pieces of WebGL everything else is made of. */
import type { Frame } from './look';

export type Values = Record<
  string,
  number | ArrayLike<number> | ((frame: Frame) => number | ArrayLike<number>)
>;

export interface Texture {
  id: WebGLTexture;
  target: number;
}
export interface Paint {
  /** Pictures, canvases or numbers. Several make a `sampler2DArray`. */
  from: TexImageSource | TexImageSource[] | ArrayBufferView;
  /** Only for numbers. */
  width?: number;
  height?: number;
  /** For numbers: bytes as `rgba8` or `r8`, floats as `rg16f` or `rgba16f`. */
  format?: 'rgba8' | 'r8' | 'rg16f' | 'rgba16f';
  /** Hard-edged texels. */
  nearest?: boolean;
  /** Smaller copies for the distance. */
  mips?: boolean;
  /** Stop at the edge instead of repeating. */
  clamp?: boolean;
}

export interface Attribute {
  data: Float32Array | Int16Array | Uint16Array | Int8Array | Uint8Array;
  size: 1 | 2 | 3 | 4;
  /** 1 moves on once per instance instead of once per corner. */
  each?: number;
  /** Turn whole numbers into 0…1 or −1…1. */
  unit?: boolean;
}

/** Something to draw: corners, two shaders and what they need to know. */
export interface Shape {
  attributes: Record<string, Attribute>;
  index?: Uint16Array | Uint32Array;
  /** Corners to draw. Left out, all of them. */
  count?: number;
  /** Copies to draw. Left out, as many as the attributes have. Change it whenever you like. */
  instances?: number;
  vertex: string;
  fragment: string;
  mode?: 'triangles' | 'strip' | 'lines' | 'points';
  blend?: 'mix' | 'add';
  /** Seen from behind too. */
  both?: boolean;
  textures?: Record<string, Texture>;
  values?: Values;
  /** Skip it this frame. */
  when?(frame: Frame): boolean;
}

/** Sampler units the engine keeps for itself. A look's own textures come after them. */
export const units = ['uBaked', 'uSunMap', 'uGround', 'uScene', 'uDepth', 'uSunDepth'];

export class Program {
  readonly id: WebGLProgram;
  private setters?: Map<string, (value: number | ArrayLike<number>) => void>;
  private samplers = new Map<string, number>();
  private pieces: [string, WebGLShader][];

  /** Compiling starts here and goes on in the background, where the browser can. */
  constructor(
    private gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
    names: string[] = []
  ) {
    this.id = gl.createProgram()!;
    this.pieces = [
      [vertex, gl.createShader(gl.VERTEX_SHADER)!],
      [fragment, gl.createShader(gl.FRAGMENT_SHADER)!],
    ];
    for (const [source, shader] of this.pieces) {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.id, shader);
    }
    names.forEach((name, i) => gl.bindAttribLocation(this.id, i, name));
    gl.linkProgram(this.id);
  }

  async ready(signal: AbortSignal) {
    const { gl, id } = this;
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    while (
      parallel &&
      !signal.aborted &&
      !gl.getProgramParameter(id, parallel.COMPLETION_STATUS_KHR)
    )
      await new Promise(done => setTimeout(done, 8));
    signal.throwIfAborted();
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(this.complaint());
    for (const [, shader] of this.pieces) gl.deleteShader(shader);

    this.setters = new Map();
    const block = gl.getUniformBlockIndex(id, 'Now');
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(id, block, 0);
    gl.useProgram(id);
    const samplers: number[] = [
      gl.SAMPLER_2D,
      gl.SAMPLER_2D_SHADOW,
      gl.SAMPLER_2D_ARRAY,
      gl.SAMPLER_3D,
    ];
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
      const { name: full, type, size } = gl.getActiveUniform(id, i)!;
      const at = gl.getUniformLocation(id, full);
      if (!at) continue;
      const name = full.replace('[0]', '');
      if (samplers.includes(type)) {
        const own = units.indexOf(name);
        const unit = own < 0 ? units.length + this.samplers.size : own;
        if (own < 0) this.samplers.set(name, unit);
        gl.uniform1i(at, unit);
        continue;
      }
      this.setters.set(name, value => {
        if (typeof value === 'number')
          return type === gl.INT || type === gl.BOOL
            ? gl.uniform1i(at, value)
            : gl.uniform1f(at, value);
        const list = value as Float32List;
        if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, list);
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, list);
        else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, list);
        else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(at, false, list);
        else if (size > 1) gl.uniform1fv(at, list);
      });
    }
  }

  use(frame?: Frame, values?: Values, textures?: Record<string, Texture>) {
    const { gl } = this;
    gl.useProgram(this.id);
    if (values && frame)
      for (const name in values) {
        const value = values[name];
        this.setters!.get(name)?.(typeof value === 'function' ? value(frame) : value);
      }
    if (textures)
      for (const name in textures) {
        const unit = this.samplers.get(name);
        if (unit === undefined) continue;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(textures[name].target, textures[name].id);
      }
  }

  private complaint() {
    const { gl } = this;
    for (const [source, shader] of this.pieces) {
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) continue;
      const log = gl.getShaderInfoLog(shader) ?? '';
      const line = Number(/\d+:(\d+)/.exec(log)?.[1]);
      const around = source.split('\n').slice(Math.max(0, line - 3), line + 2);
      return `${log}\nnear line ${line}:\n${around.join('\n')}`;
    }
    return gl.getProgramInfoLog(this.id) ?? 'The shaders do not link';
  }
}

const typeOf = (gl: WebGL2RenderingContext, data: ArrayBufferView) =>
  data instanceof Float32Array
    ? gl.FLOAT
    : data instanceof Int16Array
      ? gl.SHORT
      : data instanceof Uint16Array
        ? gl.UNSIGNED_SHORT
        : data instanceof Int8Array
          ? gl.BYTE
          : gl.UNSIGNED_BYTE;

/** Corners on the graphics card. Attribute n of the list sits at location n. */
export class Mesh {
  private id: WebGLVertexArrayObject;
  private indexed?: number;
  private corners: number;
  private copies: number;

  constructor(
    private gl: WebGL2RenderingContext,
    readonly shape: Pick<Shape, 'attributes' | 'index' | 'count' | 'instances' | 'mode'>
  ) {
    const { attributes, index } = shape;
    const list = Object.values(attributes);
    this.id = gl.createVertexArray()!;
    gl.bindVertexArray(this.id);
    list.forEach(({ data, size, each = 0, unit = false }, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data as BufferSource, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, typeOf(gl, data), unit, 0, 0);
      gl.vertexAttribDivisor(i, each);
    });
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index as BufferSource, gl.STATIC_DRAW);
      this.indexed = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    }
    gl.bindVertexArray(null);
    const amount = ({ data, size }: Attribute) => data.length / size;
    const own = list.find(a => !a.each);
    const shared = list.find(a => a.each);
    this.corners = index ? index.length : own ? amount(own) : 0;
    this.copies = shared ? amount(shared) * shared.each! : 0;
  }

  /** `least` copies are drawn even if there is nothing to see. */
  draw(first = 0, count = this.shape.count ?? this.corners, least = 0) {
    const { gl, shape, indexed } = this;
    const mode = {
      triangles: gl.TRIANGLES,
      strip: gl.TRIANGLE_STRIP,
      lines: gl.LINES,
      points: gl.POINTS,
    }[shape.mode ?? 'triangles'];
    const copies = Math.max(least, shape.instances ?? this.copies);
    gl.bindVertexArray(this.id);
    if (this.copies || shape.instances !== undefined) {
      if (!copies) return;
      if (indexed)
        gl.drawElementsInstanced(
          mode,
          count,
          indexed,
          first * (indexed === gl.UNSIGNED_INT ? 4 : 2),
          copies
        );
      else gl.drawArraysInstanced(mode, first, count, copies);
    } else if (indexed)
      gl.drawElements(mode, count, indexed, first * (indexed === gl.UNSIGNED_INT ? 4 : 2));
    else gl.drawArrays(mode, first, count);
  }
}

export function texture(gl: WebGL2RenderingContext, paint: Paint): Texture {
  const { from, nearest, mips, clamp } = paint;
  const id = gl.createTexture()!;
  const target = Array.isArray(from) ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
  // Past the engine's own units, so none of those lose what they hold.
  gl.activeTexture(gl.TEXTURE0 + 15);
  gl.bindTexture(target, id);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (Array.isArray(from)) {
    const { width, height } = from[0] as HTMLCanvasElement;
    const levels = mips ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1;
    gl.texStorage3D(target, levels, gl.RGBA8, width, height, from.length);
    from.forEach((source, i) =>
      gl.texSubImage3D(
        target,
        0,
        0,
        0,
        i,
        width,
        height,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source as HTMLCanvasElement
      )
    );
  } else if (ArrayBuffer.isView(from)) {
    const [inside, format, type] = {
      rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
      r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
      rg16f: [gl.RG16F, gl.RG, gl.FLOAT],
      rgba16f: [gl.RGBA16F, gl.RGBA, gl.FLOAT],
    }[paint.format ?? 'rgba8'];
    gl.texImage2D(target, 0, inside, paint.width!, paint.height!, 0, format, type, from);
  } else gl.texImage2D(target, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, from);
  if (mips) gl.generateMipmap(target);
  const edge = clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT;
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, edge);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, edge);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(
    target,
    gl.TEXTURE_MIN_FILTER,
    mips
      ? nearest
        ? gl.NEAREST_MIPMAP_LINEAR
        : gl.LINEAR_MIPMAP_LINEAR
      : nearest
        ? gl.NEAREST
        : gl.LINEAR
  );
  return { id, target };
}
