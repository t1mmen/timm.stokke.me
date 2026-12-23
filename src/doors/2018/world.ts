/**
 * Every pop-up is a slab: a rounded, slightly thick card with its picture on top.
 * Seen from straight above they are a flat page. Seen from anywhere else they are a building.
 */
import { print, seconds, WAYS, type Art } from './art';
import type { Slab } from './pile';

const SIDES = 32;
const FLOATS = 20;
const SHADE = 8;

const SLAB_VS = `#version 300 es
layout(location=0) in vec4 corner; // which quarter (xy), then the direction out of it
layout(location=1) in vec2 rim;    // top or bottom, and whether this is an edge
layout(location=2) in vec4 at;     // position, corner radius
layout(location=3) in vec4 turn;
layout(location=4) in vec4 box;    // half size, which texture
layout(location=5) in vec4 cell;
layout(location=6) in vec4 edge;   // side colour, and what moves on it
uniform mat4 view;
out vec2 uv;
out vec2 behind; // the same place on the print on the back
out vec4 side;
out vec3 shade;
out float far;
out vec2 on; // how far across and down the picture
flat out float sheet;
flat out int way;
flat out vec2 span;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec2 flatPart = corner.xy * (box.xy - at.w) + corner.zw * at.w;
  vec3 p = vec3(flatPart, rim.x * box.z);
  vec3 n = rim.y > 0.5 ? vec3(corner.zw, 0.0) : vec3(0.0, 0.0, rim.x);
  n = spin(turn, n);
  p = spin(turn, p) + at.xyz;
  gl_Position = view * vec4(p, 1.0);
  on = vec2(0.5) + vec2(0.5, -0.5) * flatPart / box.xy;
  uv = mix(cell.xy, cell.zw, on);
  span = cell.zw - cell.xy;
  way = int(edge.a);
  float print = min(box.x * 1.7, 300.0);
  behind = vec2(-flatPart.x, -flatPart.y * 8.0) / print + 0.5;
  // A top facing straight up is exactly the colour it was painted.
  float lit = max(0.0, dot(n, vec3(-0.42, -0.5, 0.757))) / 0.757;
  shade = mix(vec3(0.6, 0.58, 0.72), vec3(1.0), min(1.15, lit));
  side = vec4(edge.rgb, rim.y > 0.5 ? 1.0 : rim.x < 0.0 ? 2.0 : 0.0);
  far = gl_Position.w;
  sheet = box.w;
}`;
const SLAB_FS = `#version 300 es
precision highp float;
in vec2 uv; in vec2 on; in vec2 behind; in vec4 side; in vec3 shade; in float far;
flat in float sheet;
flat in int way;
flat in vec2 span;
uniform sampler2D atlas, site;
uniform vec4 haze; // colour, and whether there is any
uniform vec4 back; // where the print is
uniform float reach;
uniform vec4 alive[5]; // size of the picture, and where on it something moves
uniform vec4 digits;
uniform float now;
out vec4 colour;
const float TURN = 6.28318;
vec3 picture() {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 size = alive[way].xy;
  vec2 at = on * size - vec2(size.x * 0.5, 0.0) - alive[way].zw;
  float grain = max(0.001, length(fwidth(at)) * 0.7);
  vec2 from = uv;
  if (way == 1 || way == 2) {
    // Three times round, slower and slower, and it lands where it was. Nobody wins.
    float left = 1.0 - min(1.0, fract(now / 5.0) * 1.2);
    float a = way == 1 ? -3.0 * TURN * left * left * left : floor(now * 12.0) * TURN / 12.0;
    float s = sin(a), c = cos(a);
    if (length(at) < (way == 1 ? 98.0 : 42.0))
      from += (vec2(c * at.x + s * at.y, c * at.y - s * at.x) - at) / size * span;
  } else if (way == 4 && abs(at.x) < 30.0 && abs(at.y) < 23.0) {
    vec2 place = vec2(floor(mod(now, 4.0)) + 0.5 + at.x / 60.0, 0.5 + at.y / 46.0);
    from = mix(digits.xy, digits.zw, place / vec2(4.0, 1.0));
  }
  vec3 c = textureGrad(atlas, from, dx, dy).rgb;
  if (way != 3) return c;
  float wide = size.x - 40.0;
  float played = fract(0.12 + now * 0.05) * wide;
  at.x += wide * 0.5;
  float bar = length(at - vec2(clamp(at.x, 0.0, played), 0.0)) - 2.5;
  float knob = length(at - vec2(played, 0.0)) - 7.0;
  return mix(vec3(1.0, 0.329, 0.439), c, smoothstep(-grain, grain, min(bar, knob)));
}
void main() {
  vec3 a = picture(), b = texture(site, uv).rgb;
  vec3 c = side.a > 1.5 ? mix(side.rgb, vec3(1.0), 0.45) : side.a > 0.5 ? side.rgb : mix(a, b, sheet);
  if (side.a > 1.5 && all(equal(behind, clamp(behind, 0.0, 1.0))))
    c = mix(side.rgb * 0.55, c, texture(atlas, mix(back.xy, back.zw, behind)).r);
  c *= shade;
  colour = vec4(mix(c, haze.rgb, haze.a * smoothstep(reach * 1.5, reach * 5.0, far)), 1.0);
}`;

const SHADOW_VS = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 at;   // middle, blur
layout(location=2) in vec4 size; // half size, turn, strength
uniform mat4 view;
out vec2 p; flat out vec3 box; flat out float dark;
void main() {
  p = corner * (size.xy + at.w);
  float s = sin(size.z), c = cos(size.z);
  gl_Position = view * vec4(at.xy + mat2(c, s, -s, c) * p, at.z, 1.0);
  box = vec3(size.xy, at.w); dark = size.w;
}`;
const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 p; flat in vec3 box; flat in float dark;
uniform float grounded;
out vec4 colour;
void main() {
  vec2 q = smoothstep(box.xy + box.z, box.xy - box.z, abs(p));
  float a = dark * q.x * q.y;
  colour = grounded > 0.5 ? vec4(vec3(1.0 - a) + a * vec3(0.10, 0.08, 0.25), a) : vec4(0.02, 0.01, 0.12, 1.0) * a;
}`;

const FLOOR_VS = `#version 300 es
layout(location=0) in vec2 corner;
uniform mat4 view;
uniform vec4 floorBox; // half size, horizon, height, whether it is the sky instead
out vec3 p;
void main() {
  p = vec3(corner * floorBox.x, corner.y);
  gl_Position = floorBox.w > 0.5 ? vec4(corner, 0.9999, 1.0) : view * vec4(corner * floorBox.x, floorBox.z, 1.0);
}`;
const FLOOR_FS = `#version 300 es
precision highp float;
in vec3 p;
uniform vec4 haze;
uniform float reach;
uniform vec4 floorBox;
uniform vec3 sky;
uniform float there;
out vec4 colour;
void main() {
  vec3 c = floorBox.w > 0.5
    ? mix(haze.rgb, sky, smoothstep(floorBox.y - 0.02, floorBox.y + 0.75, p.z))
    : mix(vec3(1.0), haze.rgb, haze.a * smoothstep(reach * 0.5, reach * 3.5, length(p.xy)));
  colour = vec4(c, 1.0) * there;
}`;

function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const made = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(made) ?? 'shader');
  return made;
}

/** Rows of pictures, and the largest scale at which they all fit. */
function shelve(arts: Art[], scale: number, wide: number) {
  for (; ; scale *= 0.94) {
    let [x, y, row] = [0, 0, 0];
    const places = [...arts]
      .sort((a, b) => b.h - a.h)
      .map(art => {
        const [w, h] = [Math.ceil(art.w * scale) + 16, Math.ceil(art.h * scale) + 16];
        if (x + w > wide) [x, y, row] = [0, y + row, 0];
        const place = { art, x: x + 8, y: y + 8, w: w - 16, h: h - 16 };
        x += w;
        row = Math.max(row, h);
        return place;
      });
    if (y + row <= wide && places.every(place => place.w + 16 <= wide))
      return { places, scale, tall: Math.min(wide, Math.ceil(y + row)) };
  }
}

export interface Camera {
  /** 0 is straight above the page, 1 is standing in front of it. */
  tilt: number;
  yaw: number;
  /** What it looks at. */
  x: number;
  y: number;
  z: number;
  distance: number;
  /** Pixels at the bottom of the screen that are not ours to use. */
  lift: number;
}

export function createWorld(canvas: HTMLCanvasElement, arts: Art[], most: number, small: boolean) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return;
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);

  const slabs = program(gl, SLAB_VS, SLAB_FS);
  const shadows = program(gl, SHADOW_VS, SHADOW_FS);
  const floor = program(gl, FLOOR_VS, FLOOR_FS);
  const at = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
  const u = {
    slabView: at(slabs, 'view'),
    slabHaze: at(slabs, 'haze'),
    slabReach: at(slabs, 'reach'),
    back: at(slabs, 'back'),
    alive: at(slabs, 'alive'),
    digits: at(slabs, 'digits'),
    now: at(slabs, 'now'),
    floorReach: at(floor, 'reach'),
    shadowView: at(shadows, 'view'),
    cast: at(shadows, 'grounded'),
    floorView: at(floor, 'view'),
    floorHaze: at(floor, 'haze'),
    floorBox: at(floor, 'floorBox'),
    sky: at(floor, 'sky'),
    there: at(floor, 'there'),
  };

  // ── Shapes ───────────────────────────────────────────────────────────────
  const shape: number[] = [];
  const ring = Array.from({ length: SIDES + 4 }, (_, i) => {
    const quarter = Math.floor(i / (SIDES / 4 + 1));
    const a = ((quarter + (i % (SIDES / 4 + 1)) / (SIDES / 4)) * Math.PI) / 2;
    const middle = ((quarter + 0.5) * Math.PI) / 2;
    return [Math.sign(Math.cos(middle)), Math.sign(Math.sin(middle)), Math.cos(a), Math.sin(a)];
  });
  const put = (i: number, top: number, isEdge: number) =>
    shape.push(...ring[i % ring.length], top, isEdge);
  for (let i = 1; i < ring.length - 1; i++) {
    (put(0, 1, 0), put(i, 1, 0), put(i + 1, 1, 0));
    (put(0, -1, 0), put(i + 1, -1, 0), put(i, -1, 0));
  }
  for (let i = 0; i < ring.length; i++) {
    (put(i, -1, 1), put(i + 1, -1, 1), put(i + 1, 1, 1));
    (put(i, -1, 1), put(i + 1, 1, 1), put(i, 1, 1));
  }
  const buffer = (data: Float32Array | number, use: number = gl.STATIC_DRAW) => {
    const made = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, made);
    gl.bufferData(gl.ARRAY_BUFFER, data as Float32Array, use);
    return made;
  };
  const layout = (sizes: number[], stride: number, first: number, each: number) => {
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(first + i);
      gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride * 4, offset * 4);
      gl.vertexAttribDivisor(first + i, each);
      offset += size;
    });
  };
  const slabShape = gl.createVertexArray();
  gl.bindVertexArray(slabShape);
  buffer(new Float32Array(shape));
  layout([4, 2], 6, 0, 0);
  const cards = new Float32Array(most * FLOATS);
  const cardBuffer = buffer(cards.byteLength, gl.DYNAMIC_DRAW);
  layout([4, 4, 4, 4, 4], FLOATS, 2, 1);

  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const shadowShape = gl.createVertexArray();
  gl.bindVertexArray(shadowShape);
  const quadBuffer = buffer(quad);
  layout([2], 2, 0, 0);
  const dark = new Float32Array(most * SHADE);
  const darkBuffer = buffer(dark.byteLength, gl.DYNAMIC_DRAW);
  layout([4, 4], SHADE, 1, 1);
  const floorShape = gl.createVertexArray();
  gl.bindVertexArray(floorShape);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
  layout([2], 2, 0, 0);

  // ── Pictures ─────────────────────────────────────────────────────────────
  const size = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const { places, scale, tall } = shelve(arts, Math.min(ratio, small ? 1.6 : 2), size);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  const texture = (unit: number, w: number, h: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const shrinkable = (unit: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, small ? 4 : 8);
  };
  texture(0, size, tall);
  const cells = new Map(
    places.map(({ art, x, y, w, h }) => [
      art,
      [x / size, y / tall, (x + w) / size, (y + h) / tall] as const,
    ])
  );
  const printed = cells.get(print)!;
  const countdown = cells.get(seconds)!;
  const ways = new Map(arts.map(art => [art, art.alive ? WAYS.indexOf(art.alive.how) + 1 : 0]));
  const alive = new Float32Array((WAYS.length + 1) * 4);
  for (const { w, h, alive: part } of arts)
    if (part) alive.set([w, h, part.x, part.y], (WAYS.indexOf(part.how) + 1) * 4);
  const edges = new Map(
    arts.map(art => {
      const n = parseInt(art.edge.slice(1), 16);
      return [art, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const];
    })
  );
  const sketch = document.createElement('canvas');
  const pen = sketch.getContext('2d', { willReadFrequently: true })!;
  const left = new Set(arts);

  function paint(art: Art) {
    if (!left.delete(art)) return;
    const { x, y, w, h } = places.find(place => place.art === art)!;
    sketch.width = w + 16;
    sketch.height = h + 16;
    pen.setTransform(scale, 0, 0, scale, 8, 8);
    art.paint(pen);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.texSubImage2D(gl!.TEXTURE_2D, 0, x - 8, y - 8, gl!.RGBA, gl!.UNSIGNED_BYTE, sketch);
  }
  /** One picture per frame while the show has nothing heavier to do. True when all are done. */
  function paintNext() {
    for (const art of left) return (paint(art), false);
    return true;
  }

  // ── Looking ──────────────────────────────────────────────────────────────
  const view = new Float32Array(16);
  const flat = height / 2 / Math.tan(0.35);
  const FOCAL = 1 / Math.tan(0.35);
  /** Right, up and back. Right never leaves the ground, so it needs only two. */
  const to = { rx: 1, ry: 0, ux: 0, uy: 1, uz: 0, bx: 0, by: 0, bz: 1 };
  function face({ tilt, yaw }: Camera) {
    const pitch = tilt * (Math.PI / 2);
    const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
    const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)];
    [to.rx, to.ry, to.ux, to.uy, to.uz] = [cy, sy, -sy * cp, cy * cp, sp];
    [to.bx, to.by, to.bz] = [sy * sp, -cy * sp, cp];
  }
  /** How far in front of the eye something is. */
  const ahead = (s: Slab, { x, y, z, distance }: Camera) =>
    distance - (s.x - x) * to.bx - (s.y - y) * to.by - (s.z - z) * to.bz;

  /** The same place on the screen, but as seen from straight above the page. */
  function onPage(s: Slab, camera: Camera) {
    face(camera);
    const far = ahead(s, camera);
    const [dx, dy, dz] = [s.x - camera.x, s.y - camera.y, s.z - camera.z];
    s.fx = dx * to.rx + dy * to.ry;
    s.fy = dx * to.ux + dy * to.uy + dz * to.uz + ((camera.lift / height) * far) / FOCAL;
    s.fz = flat - far;
    const [a, b] = [-camera.yaw / 2, (-camera.tilt * Math.PI) / 4];
    const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
    const x = ca * s.qx - sa * s.qy;
    const y = ca * s.qy + sa * s.qx;
    const z = ca * s.qz + sa * s.qw;
    const w = ca * s.qw - sa * s.qz;
    s.fqx = cb * x + sb * w;
    s.fqy = cb * y - sb * z;
    s.fqz = cb * z + sb * y;
    s.fqw = cb * w - sb * x;
  }

  /** The first card behind a point on the screen, give or take a fingertip. */
  function pick(all: Slab[], camera: Camera, px: number, py: number) {
    face(camera);
    const r = ((px / width) * 2 - 1) * (width / height / FOCAL);
    const u = (1 - (py / height) * 2 - camera.lift / height) / FOCAL;
    const [dx, dy, dz] = [
      to.rx * r + to.ux * u - to.bx,
      to.ry * r + to.uy * u - to.by,
      to.uz * u - to.bz,
    ];
    const [ex, ey, ez] = [
      camera.x + to.bx * camera.distance,
      camera.y + to.by * camera.distance,
      camera.z + to.bz * camera.distance,
    ];
    let best: Slab | undefined;
    let nearest = Infinity;
    for (const s of all) {
      if (s.state !== 'stacked' || s.cell) continue;
      // The tower only ever leans a little here, so the card's own turn is all that counts.
      const [sin, cos] = [2 * s.qz * s.qw, 1 - 2 * s.qz * s.qz];
      const [ox, oy, oz] = [ex - s.x, ey - s.y, ez - s.z];
      let [enter, exit] = [0, nearest];
      for (const [o, d, half] of [
        [ox * cos + oy * sin, dx * cos + dy * sin, s.hw + 8],
        [oy * cos - ox * sin, dy * cos - dx * sin, s.hh + 8],
        [oz, dz, s.ht + 14],
      ]) {
        const [a, b] = [(-half - o) / d, (half - o) / d];
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
      }
      if (enter < exit) [best, nearest] = [s, enter];
    }
    return best;
  }

  function look(camera: Camera) {
    face(camera);
    const { rx, ry, ux, uy, uz, bx, by, bz } = to;
    const [near, end] = [40, 90000];
    const { x, y, z, distance } = camera;
    const tx = -(rx * x + ry * y);
    const ty = -(ux * x + uy * y + uz * z);
    const tz = -(bx * x + by * y + bz * z) - distance;
    const fx = (FOCAL * height) / width;
    const a = (end + near) / (near - end);
    const b = (2 * end * near) / (near - end);
    const lift = camera.lift / height;
    for (let i = 0; i < 4; i++) {
      const [r, up, back] =
        i === 0 ? [rx, ux, bx] : i === 1 ? [ry, uy, by] : i === 2 ? [0, uz, bz] : [tx, ty, tz];
      view[i * 4] = fx * r;
      view[i * 4 + 1] = FOCAL * up - lift * back;
      view[i * 4 + 2] = a * back + (i === 3 ? b : 0);
      view[i * 4 + 3] = -back;
    }
  }

  const HAZE = [0.925, 0.918, 0.973];
  const ABOVE: Camera = { tilt: 0, yaw: 0, x: 0, y: 0, z: 0, distance: flat, lift: 0 };

  const coming: Slab[] = [];
  /**
   * `there` is how much of the floor hides the page behind it, and `now` the time in
   * seconds, for whatever moves on the pictures.
   */
  function draw(all: Slab[], camera: Camera, there: number, now: number) {
    let boards = 0;
    let world = 0;
    let stuck = 0;
    coming.length = 0;
    for (const s of all) {
      const layer = layerOf(s);
      if (s.cell) boards = ++world;
      else if (layer === 'world') world++;
      else if (layer === 'coming') coming.push(s);
      else stuck++;
    }
    gl!.useProgram(slabs);
    gl!.uniform1f(u.now, now);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clearColor(0, 0, 0, 0);
    gl!.depthMask(true);
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    // Anywhere but straight above the page, the glass is a place of its own, in front of everything.
    const apart = coming.length + stuck > 0 && camera.tilt > 0;
    if (!apart) return scene(all, camera, there, boards, world + coming.length + stuck);
    scene(all, camera, there, boards, world, 'world');
    // What is still coming tumbles, and would cut through everything near it. So it goes
    // on in the order it will lie in, and what already lies flat goes on top.
    coming.sort((a, b) => a.base - b.base);
    if (coming.length) scene(coming, ABOVE, 0, 0, coming.length, 'coming');
    gl!.clear(gl!.DEPTH_BUFFER_BIT);
    if (stuck) scene(all, ABOVE, 0, 0, stuck, 'stuck');
  }

  function load(all: Slab[], only?: Layer) {
    let o = 0;
    for (const s of all) {
      if (only && layerOf(s) !== only) continue;
      const cell = s.cell ?? cells.get(s.art!)!;
      const edge = s.cell ? BOARD : edges.get(s.art!)!;
      cards[o] = s.x;
      cards[o + 1] = s.y;
      cards[o + 2] = s.z;
      cards[o + 3] = s.r * s.size;
      cards[o + 4] = s.qx;
      cards[o + 5] = s.qy;
      cards[o + 6] = s.qz;
      cards[o + 7] = s.qw;
      cards[o + 8] = s.hw * s.size;
      cards[o + 9] = s.hh * s.size;
      cards[o + 10] = s.ht * s.size;
      cards[o + 11] = s.cell ? 1 : 0;
      cards[o + 12] = cell[0];
      cards[o + 13] = cell[1];
      cards[o + 14] = cell[2];
      cards[o + 15] = cell[3];
      cards[o + 16] = edge[0];
      cards[o + 17] = edge[1];
      cards[o + 18] = edge[2];
      cards[o + 19] = s.cell ? 0 : ways.get(s.art!)!;
      o += FLOATS;
    }
  }

  /** All of the cards, or `only` those of one layer. */
  function scene(
    all: Slab[],
    camera: Camera,
    there: number,
    boards: number,
    count: number,
    only?: Layer
  ) {
    const glass = only === 'coming' || only === 'stuck';
    look(camera);
    load(all, only);
    const depth = Math.min(1, camera.tilt * 4);

    if (there > 0) {
      gl!.useProgram(floor);
      gl!.bindVertexArray(floorShape);
      gl!.uniformMatrix4fv(u.floorView, false, view);
      gl!.uniform4f(u.floorHaze, HAZE[0], HAZE[1], HAZE[2], depth);
      gl!.uniform1f(u.floorReach, camera.distance);
      gl!.uniform3f(u.sky, 0.72, 0.74, 0.95);
      gl!.uniform1f(u.there, there);
      gl!.disable(gl!.DEPTH_TEST);
      gl!.disable(gl!.CULL_FACE);
      if (camera.tilt > 0) {
        const pitch = camera.tilt * (Math.PI / 2);
        const horizon = FOCAL / Math.tan(pitch) + camera.lift / height;
        gl!.uniform4f(u.floorBox, 0, horizon, 0, 1);
        gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
      }
      gl!.uniform4f(u.floorBox, 60000, 0, -2, 0);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    }

    gl!.useProgram(slabs);
    gl!.bindVertexArray(slabShape);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, cardBuffer);
    gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, cards, 0, count * FLOATS);
    gl!.uniformMatrix4fv(u.slabView, false, view);
    gl!.uniform4f(u.slabHaze, HAZE[0], HAZE[1], HAZE[2], glass ? 1 : depth);
    gl!.uniform4f(u.back, ...printed);
    gl!.uniform4f(u.digits, ...countdown);
    gl!.uniform4fv(u.alive, alive);
    gl!.uniform1f(u.slabReach, camera.distance);
    gl!.enable(gl!.CULL_FACE);
    if (only === 'coming') gl!.disable(gl!.DEPTH_TEST);
    else gl!.enable(gl!.DEPTH_TEST);
    gl!.depthFunc(gl!.LEQUAL);
    // A board that has come off throws its shadow on the real page.
    if (there < 1) {
      let n = 0;
      for (let i = 0; i < boards; i++) {
        const s = all[i];
        if (s.state !== 'hanging' && s.state !== 'loose') continue;
        shadow(n++, s, s.x + 6, s.y - 14, 0, 26, 0.3);
      }
      shade(n, true);
      gl!.useProgram(slabs);
      gl!.bindVertexArray(slabShape);
    }
    // The page's own boards lie at the bottom, and shadows fall on them.
    if (boards) gl!.drawArraysInstanced(gl!.TRIANGLES, 0, shape.length / 6, boards);

    // Shadows on the floor take the darkest, so a tower of them stays one shadow.
    if (!glass && (depth > 0 || there < 1)) {
      let n = 0;
      for (const s of all) {
        if (s.cell || s.z < -200 || s.size < 0.05) continue;
        if (s.state !== 'pinned' && s.state !== 'loose' && s.state !== 'stacked') continue;
        const high = Math.max(0, s.z);
        const strength = (0.42 * Math.max(depth, 1 - there)) / (1 + high * 0.0009);
        shadow(n++, s, s.x + high * 0.8, s.y + high * 0.34 - 4, 0, 10 + high * 0.14, strength);
      }
      shade(n, true);
    }
    if (count > boards) {
      gl!.useProgram(slabs);
      gl!.bindVertexArray(slabShape);
      gl!.bindBuffer(gl!.ARRAY_BUFFER, cardBuffer);
      offsetCards(boards);
      gl!.drawArraysInstanced(gl!.TRIANGLES, 0, shape.length / 6, count - boards);
      offsetCards(0);
    }
    // From above, each one also drops a soft shadow on whatever it covers.
    if (depth < 1 && only !== 'coming') {
      let n = 0;
      const strength = 0.34 * (1 - depth);
      for (const s of all) {
        const { state, lift } = s;
        const close = state === 'glass' ? s.landed : state === 'peeling' || state === 'sliding';
        if (!close && (glass || state !== 'stacked')) continue;
        // The farther one has come off, the lower and softer its shadow falls.
        const dim = close ? strength * (1 - lift * 0.2) : strength * there;
        shadow(n++, s, s.x, s.y - 12 - lift * 14, s.z - s.ht + 0.01, 30 + lift * 16, dim);
      }
      shade(n, false);
    }
  }
  function shadow(
    n: number,
    s: Slab,
    x: number,
    y: number,
    z: number,
    blur: number,
    strength: number
  ) {
    const o = n * SHADE;
    dark[o] = x;
    dark[o + 1] = y;
    dark[o + 2] = z;
    dark[o + 3] = blur;
    dark[o + 4] = s.hw * s.size;
    dark[o + 5] = s.hh * s.size;
    dark[o + 6] = 2 * Math.atan2(s.qz, s.qw);
    dark[o + 7] = strength;
  }
  function offsetCards(first: number) {
    for (let i = 0; i < 5; i++)
      gl!.vertexAttribPointer(2 + i, 4, gl!.FLOAT, false, FLOATS * 4, (first * FLOATS + i * 4) * 4);
  }
  function shade(n: number, cast: boolean) {
    if (!n) return;
    gl!.useProgram(shadows);
    gl!.bindVertexArray(shadowShape);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, darkBuffer);
    gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, dark, 0, n * SHADE);
    gl!.uniformMatrix4fv(u.shadowView, false, view);
    gl!.uniform1f(u.cast, cast ? 1 : 0);
    gl!.disable(gl!.CULL_FACE);
    gl!.depthMask(false);
    gl!.enable(gl!.BLEND);
    if (cast) {
      gl!.disable(gl!.DEPTH_TEST);
      gl!.blendFunc(gl!.ONE, gl!.ONE);
      gl!.blendEquationSeparate(gl!.MIN, gl!.MAX);
    } else {
      gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
      gl!.blendEquation(gl!.FUNC_ADD);
    }
    gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, 4, n);
    gl!.disable(gl!.BLEND);
    gl!.enable(gl!.DEPTH_TEST);
    gl!.enable(gl!.CULL_FACE);
    gl!.depthMask(true);
  }

  let photographed = false;
  for (const [i, name] of ['atlas', 'site'].entries()) {
    gl.useProgram(slabs);
    gl.uniform1i(at(slabs, name), i);
  }

  return {
    /** The distance from which one unit is one pixel. */
    flat,
    draw,
    onPage,
    pick,
    ahead,
    paint,
    paintNext,
    /** From here on the pop-ups can be seen from far away. */
    ready: () => shrinkable(0),
    /** Take a picture of the finished page, to put on its boards. */
    photograph(site: HTMLCanvasElement) {
      if (photographed) return;
      photographed = true;
      texture(1, site.width, site.height);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, site);
      shrinkable(1);
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
/** From the back to the front: the world, what is on its way to the glass, and what is on it. */
type Layer = 'world' | 'coming' | 'stuck';
const layerOf = (s: Slab): Layer => (s.state !== 'glass' ? 'world' : s.landed ? 'stuck' : 'coming');
const BOARD = [0.86, 0.85, 0.93] as const;
export type World = NonNullable<ReturnType<typeof createWorld>>;
