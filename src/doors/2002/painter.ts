import type { Sheet, Sprite } from './sheet';

const VERTEX = `#version 300 es
layout(location=0) in vec4 box;    // middle, then the turn as cosine and sine
layout(location=1) in vec4 part;   // half size, then offset from the middle
layout(location=2) in vec4 source; // place on the sheet
layout(location=3) in vec2 look;   // opacity, and how far it floats above the page
uniform vec2 room;
out vec2 at;
flat out vec4 edge;
flat out vec2 style;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  float blur = look.y;
  vec2 grown = part.xy + blur;
  vec2 p = corner * grown + part.zw;
  vec2 q = box.xy + vec2(p.x * box.z - p.y * box.w, p.x * box.w + p.y * box.z);
  gl_Position = vec4(q.x / room.x * 2. - 1., 1. - q.y / room.y * 2., 0, 1);
  vec2 half_ = source.zw * .5;
  at = source.xy + half_ + corner * half_ * grown / part.xy;
  edge = vec4(source.xy, source.xy + source.zw);
  style = vec2(look.x, blur * source.z / part.x * .5);
}`;

const fragment = (size: number) => `#version 300 es
precision highp float;
uniform sampler2D sheet;
in vec2 at;
flat in vec4 edge;
flat in vec2 style;
out vec4 color;
float ink(vec2 p) {
  if (any(lessThan(p, edge.xy)) || any(greaterThan(p, edge.zw))) return 0.;
  return texture(sheet, p / ${size}.).a;
}
void main() {
  if (style.y == 0.) {
    color = texture(sheet, at / ${size}.) * style.x;
    return;
  }
  float sum = 0.;
  for (int i = 0; i < 16; i++) {
    float far = sqrt((float(i) + .5) / 16.) * style.y;
    float turn = float(i) * 2.39996;
    sum += ink(at + far * vec2(cos(turn), sin(turn)));
  }
  color = vec4(0, 0, 0, sum / 16. * style.x);
}`;

const FLOATS = 14;

export type Painter = ReturnType<typeof createPainter>;

/** Draws a list of sprites in one go. */
export function createPainter(canvas: HTMLCanvasElement, sheet: Sheet, most: number) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false })!;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment(sheet.size)],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'No shaders');
  gl.useProgram(program);
  const room = gl.getUniformLocation(program, 'room');

  const data = new Float32Array(most * FLOATS);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const [slot, size, from] of [
    [0, 4, 0],
    [1, 4, 4],
    [2, 4, 8],
    [3, 2, 12],
  ]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, FLOATS * 4, from * 4);
    gl.vertexAttribDivisor(slot, 1);
  }

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet.canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  sheet.fresh.length = 0;
  const pen = sheet.canvas.getContext('2d')!;

  let count = 0;
  let width = 1;
  let height = 1;

  return {
    fit(w: number, h: number, dpr: number) {
      width = w;
      height = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(room, width, height);
    },
    /** `lift` draws its shadow instead, blurred by that many pixels. */
    put(
      s: Sprite,
      x: number,
      y: number,
      cos: number,
      sin: number,
      scale: number,
      alpha: number,
      lift = 0
    ) {
      if (count >= most) return;
      let i = count++ * FLOATS;
      data[i++] = x;
      data[i++] = y;
      data[i++] = cos;
      data[i++] = sin;
      data[i++] = s.w * scale;
      data[i++] = s.h * scale;
      data[i++] = s.dx * scale;
      data[i++] = s.dy * scale;
      data[i++] = s.u;
      data[i++] = s.v;
      data[i++] = s.uw;
      data[i++] = s.vh;
      data[i++] = alpha;
      data[i] = lift;
    },
    flush() {
      for (const { u, v, uw, vh } of sheet.fresh)
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          u,
          v,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pen.getImageData(u, v, uw, vh)
        );
      sheet.fresh.length = 0;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * FLOATS);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      count = 0;
    },
    release() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
