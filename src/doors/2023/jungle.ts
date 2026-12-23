/**
 * The place behind the hold music. Leaves in three depths, mist between them, and
 * Timm's photo hanging in the middle as the lamp that lights it all.
 */
import {
  BANANA,
  FERN,
  KINDS,
  leanOf,
  LIANA,
  MONSTERA,
  paint,
  PALM,
  REEDS,
  TRUNK,
  type Dye,
} from './leaves';

const COMMON = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time, since, kick, snare;
uniform vec2 look;
uniform vec4 star;   // middle and half size of the photo everything is lit by
uniform vec2 pad;    // middle of the lit slices
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  float n = i.x + i.y * 57.;
  return mix(mix(hash(n), hash(n + 1.), f.x), mix(hash(n + 57.), hash(n + 58.), f.x), f.y);
}
/* The air itself: darkest under the leaves, brightest where the path would be. */
vec3 air(vec2 p) {
  vec2 q = p / size.y;
  float band = exp(-pow((q.y - .47) / .27, 2.));
  float middle = exp(-pow((q.x - star.x / size.y) / .55, 2.));
  vec3 c = mix(vec3(.012, .052, .055), vec3(.105, .300, .265), band);
  c = mix(c, vec3(.34, .40, .22), .55 * band * middle);
  return c * (1. + .25 * snare * band);
}
/* Light through the holes in the roof. */
float shafts(vec2 p) {
  vec2 q = p / size.y - vec2(.30 * size.x / size.y, -.55);
  float a = atan(q.x, q.y);
  float beam = noise(vec2(a * 17. + look.x * .25, time * .10)) * noise(vec2(a * 41. + 9., time * .16));
  return smoothstep(.22, .75, beam) * smoothstep(1.75, .45, length(q));
}`;

const COVER = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1);
}`;

const BACKDROP = `${COMMON}
uniform float dots;
out vec4 color;
void main() {
  vec2 p = vec2(gl_FragCoord.x / dots, size.y - gl_FragCoord.y / dots);
  vec3 c = air(p);
  float drift = noise(vec2(p.x / size.y * 2.4 - time * .04, p.y / size.y * 6.)) * .6
    + noise(vec2(p.x / size.y * 5. + time * .05, p.y / size.y * 13.)) * .4;
  /* trunks, each row nearer and darker than the last */
  for (int i = 0; i < 3; i++) {
    float near = float(i);
    float x = p.x / size.y * (7.5 - near * 2.1) + near * 13.7 + look.x * (.10 + near * .12);
    float cell = floor(x);
    float y = p.y / size.y;
    float middle = .5 + (hash(cell + near * 31.) - .5) * .5 + sin(y * 2.5 + cell) * .035;
    float wide = (.035 + .075 * hash(cell * 3. + near)) * (1. + 1.6 * smoothstep(.62, .95, y));
    wide += (noise(vec2(y * 14., cell)) - .5) * .018;
    float there = step(.38, hash(cell * 7. + near * 5.));
    float d = abs(fract(x) - middle) - wide;
    float bark = .75 + .5 * noise(vec2(x * 42., y * 9.));
    vec3 wood = mix(air(p) * .62, vec3(.012, .038, .032) * bark, .30 + near * .26);
    c = mix(c, wood, there * smoothstep(.012, -.012, d));
    c = mix(c, air(p) * 1.12, smoothstep(.45, .95, drift) * (.38 - near * .1) * smoothstep(.95, .5, y));
  }
  c *= 1. - .75 * smoothstep(.62, 1.02, p.y / size.y);
  color = vec4(c + (hash(gl_FragCoord.x * .37 + gl_FragCoord.y * 1.7) - .5) / 200., 1);
}`;

const LEAF = `${COMMON}
layout(location = 0) in vec4 at;    // x, y, length, angle
layout(location = 1) in vec4 sort;  // kind, depth, seed, when
out vec3 uv;
out vec2 spot;
out vec3 nature;  // depth, seed, angle
void main() {
  float t = float(gl_VertexID >> 1) / 10.;
  float s = float(gl_VertexID & 1) - .5;
  float depth = sort.y, seed = sort.z;
  float age = clamp((since - sort.w) / .42, 0., 1.);
  float grown = 1. - pow(1. - age, 3.) * cos(age * 6.);
  float stiff = sort.x == ${TRUNK}. ? .0 : sort.x == ${LIANA}. ? .6 : 1.;
  float bend = sin(time * (.8 + seed * .7) + seed * 40.) * .09 + kick * (seed > .5 ? .16 : -.16);
  bend *= stiff * min(1., .3 + depth * .7);
  float a = at.w + bend * .35;
  vec2 way = vec2(sin(bend * t), -cos(bend * t));
  vec2 spine = vec2(bend * t * t * .5, -t);
  vec2 p = spine + s * vec2(-way.y, way.x);
  p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p * at.z * grown * (1. + kick * .03 * depth);
  p += at.xy - look * vec2(34., 18.) * depth * depth;
  spot = p;
  uv = vec3(s + .5, 1. - t, sort.x);
  nature = vec3(depth, seed, a + bend * t);
  gl_Position = vec4(p / size * vec2(2, -2) + vec2(-1, 1), 0, age > 0. ? 1. : 0.);
}`;

const LIT = `${COMMON}
precision highp sampler2DArray;
uniform sampler2DArray plants;
in vec3 uv;
in vec2 spot;
in vec3 nature;
out vec4 color;
void main() {
  float depth = nature.x, seed = nature.y;
  vec4 t = vec4(0);
  if (depth > 1.2)
    /* too close to be sharp */
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.4;
      vec2 off = vec2(cos(a), sin(a)) * sqrt(float(i) + .5) * .0085 * (depth - .6);
      vec2 at = uv.xy + off;
      if (at.x > .01 && at.y > .01 && at.x < .99 && at.y < .995) t += textureLod(plants, vec3(at, uv.z), 3.) / 12.;
    }
  else t = texture(plants, uv, -.4);
  if (t.a < .004) discard;
  float shade = t.r / t.a, side = t.b / t.a * 2. - 1.;
  vec3 leaf = mix(vec3(.004, .024, .018), mix(vec3(.040, .165, .080), vec3(.150, .235, .060), seed), shade * shade);
  if (uv.z > ${TRUNK}. - .5) leaf = vec3(.05, .06, .045);
  vec2 n = vec2(cos(nature.z), sin(nature.z)) * side;

  vec2 to = star.xy - spot;
  vec2 gap = max(abs(to) - star.zw, 0.);
  float lamp = exp(-length(gap) / size.y * 4.2);
  float facing = .55 + .65 * dot(n, normalize(to));
  float sky = .45 + .55 * dot(n, vec2(-.5, -.86));
  float beam = shafts(spot);
  vec3 c = leaf * vec3(.9, 1.6, 1.8);
  c += leaf * vec3(7.6, 5.0, 2.4) * lamp * max(facing, .08) * (1. + kick * .35);
  c += leaf * vec3(1.5, 2.4, 1.5) * max(sky, 0.) * (.35 + beam * 1.1 + snare * (1. + beam * 4.));
  c += leaf * vec3(3.2, 3.6, .9) * exp(-length(pad - spot) / size.y * 5.5) * (.5 + kick);
  if (depth > 1.2) c = c * .34 + vec3(.0, .006, .006);
  else c = mix(air(spot) * (.9 + .5 * beam), c, smoothstep(.0, 1., depth));
  color = vec4(c, 1) * t.a;
}`;

/** The beams, and the glow around the photo, on top of whatever stands behind it. */
const LIGHT = `${COMMON}
uniform float dots;
out vec4 color;
void main() {
  vec2 p = vec2(gl_FragCoord.x / dots, size.y - gl_FragCoord.y / dots);
  float beam = shafts(p);
  vec3 c = vec3(.50, .72, .36) * beam * (.10 + .55 * snare);
  float gap = length(max(abs(p - star.xy) - star.zw + 10., 0.)) / size.y;
  c += vec3(.95, .66, .27) * (exp(-gap * 15.) * .42 + exp(-gap * 4.) * .10) * (1. + kick * .5);
  color = vec4(c, 0);
}`;

const PICTURE = `${COMMON}
uniform vec4 box;     // middle, half size
uniform vec2 pose;    // tilt, how much of the lamp's light it has
uniform float grownUp;
out vec2 uv;
out vec2 inside;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  inside = c * box.zw;
  vec2 p = box.xy + mat2(cos(pose.x), sin(pose.x), -sin(pose.x), cos(pose.x)) * inside * grownUp;
  uv = c * .5 + .5;
  gl_Position = vec4(p / size * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`;
const PRINT = `${COMMON}
uniform sampler2D photo;
uniform vec4 box;
uniform vec4 crop;
uniform vec2 pose;
in vec2 uv;
in vec2 inside;
out vec4 color;
void main() {
  vec2 o = abs(inside) - box.zw + 8.;
  float edge = length(max(o, 0.)) + min(max(o.x, o.y), 0.) - 8.;
  float cover = clamp(.5 - edge / fwidth(edge), 0., 1.);
  vec3 c = crop.z > 0. ? texture(photo, crop.xy + uv * crop.zw).rgb : vec3(.2, .35, .16);
  /* The star is shown exactly as it is. The rest stand in its light. */
  if (pose.y < 1.) {
    vec2 to = star.xy - (box.xy + inside);
    float lamp = exp(-length(max(abs(to) - star.zw, 0.)) / size.y * 5.);
    c = c * (vec3(.10, .20, .17) + vec3(1., .82, .52) * lamp * .75 + pose.y + vec3(.5, .75, .4) * snare * .35);
    c = mix(air(box.xy + inside), c, .88);
  }
  color = vec4(c, 1) * cover;
}`;

const FLY = `${COMMON}
out float lit;
uniform float dots;
void main() {
  float n = float(gl_VertexID);
  float near = hash(n + 5.);
  vec2 p = vec2(hash(n), .12 + .8 * hash(n + 77.));
  p += .05 * vec2(sin(time * (.3 + hash(n + 1.)) + n), cos(time * (.4 + hash(n + 2.) * .8) + n * 3.));
  p = p * size - look * 40. * near;
  lit = pow(max(sin(time * (.9 + hash(n + 3.)) + n * 9.), 0.), 3.) * smoothstep(.5, 2.5, since);
  gl_PointSize = (12. + 22. * near) * dots;
  gl_Position = vec4(p / size * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`;
const SPARK = `#version 300 es
precision highp float;
in float lit;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float glow = pow(max(1. - d, 0.), 3.);
  color = vec4((vec3(.62, .80, .12) * glow + vec3(1., 1., .6) * smoothstep(.28, .12, d)) * lit, 0);
}`;

/** Which way a leaf faces and how bright it is, kept as numbers for the light to use. */
const numbers: Dye = (shade, side) =>
  `rgb(${Math.round(Math.min(1, Math.max(0, shade)) * 255)} 0 ${Math.round((Math.min(1, Math.max(-1, side)) * 0.5 + 0.5) * 255)})`;

const golden = (i: number) => (i * 0.618034) % 1;
const spread = (i: number, step: number) => ((i * step) % 100) / 100;

/** One photo, hanging from somewhere above the screen. */
interface Hung {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  tilt: number;
  turning: number;
  light: number;
  texture?: WebGLTexture;
  /** The part of the picture that shows in its frame, as `object-fit: cover` does it. */
  crop: [number, number, number, number];
}

export function jungle(canvas: HTMLCanvasElement, images: HTMLImageElement[], calm: boolean) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) return;
  const programs = {
    backdrop: link(gl, COVER, BACKDROP),
    leaf: link(gl, LEAF, LIT),
    light: link(gl, COVER, LIGHT),
    print: link(gl, PICTURE, PRINT),
    fly: link(gl, FLY, SPARK),
  };
  type Name = keyof typeof programs;
  const all = Object.keys(programs) as Name[];
  if (all.some(name => !programs[name])) return;
  const NAMES = ['size', 'time', 'since', 'kick', 'snare', 'look', 'star', 'pad', 'dots'] as const;
  const at = Object.fromEntries(
    all.map(name => [
      name,
      Object.fromEntries(NAMES.map(key => [key, gl.getUniformLocation(programs[name]!, key)])),
    ])
  ) as Record<Name, Record<(typeof NAMES)[number], WebGLUniformLocation | null>>;
  const print = Object.fromEntries(
    ['box', 'crop', 'pose', 'grownUp'].map(key => [
      key,
      gl.getUniformLocation(programs.print!, key),
    ])
  );

  const SIDE = 512;
  const plants = gl.createTexture();
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, plants);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, SIDE, SIDE, KINDS);
  for (let kind = 0; kind < KINDS; kind++)
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      kind,
      SIDE,
      SIDE,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      paint(kind, SIDE, numbers)
    );
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const hung: Hung[] = images.map(() => ({
    x: 0,
    y: 0,
    halfWidth: 0,
    halfHeight: 0,
    tilt: 0,
    turning: 0,
    light: 0,
    crop: [0, 0, 0, 0],
  }));
  function hang(image: HTMLImageElement, i: number) {
    if (hung[i].texture || !image.complete || !image.naturalWidth) return;
    const texture = gl!.createTexture();
    gl!.bindTexture(gl!.TEXTURE_2D, texture);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, image);
    gl!.generateMipmap(gl!.TEXTURE_2D);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    hung[i].texture = texture;
  }

  const buffer = gl.createBuffer();
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [slot, offset] of [
    [0, 0],
    [1, 16],
  ]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribDivisor(slot, 1);
    gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, offset);
  }
  const bare = gl.createVertexArray();

  let width = 1;
  let height = 1;
  let dots = 1;
  /** Where the leaves behind the photos end, then the ones beside them. */
  let behind = 0;
  let beside = 0;
  let total = 0;
  /** Everything grows at once, then a little more with every bar. */
  const when = (i: number) => (i % 3 ? spread(i, 37) * 0.35 : 1.4 + spread(i, 61) * 9);

  /** How far something rooted here can reach before it's over his face. */
  function clear(x: number, y: number) {
    const [star] = hung;
    const gapX = Math.max(Math.abs(star.x - x) - star.halfWidth, 0);
    const gapY = Math.max(Math.abs(star.y - y) - star.halfHeight, 0);
    return Math.hypot(gapX, gapY) * 0.96;
  }
  function grow() {
    const list: number[][] = [];
    const add = (
      kind: number,
      x: number,
      y: number,
      long: number,
      angle: number,
      depth: number,
      late = when(list.length)
    ) => list.push([x, y, long, angle, kind, depth, golden(list.length + 1), late]);
    // Palms far off in the mist.
    const palms = Math.round(width / 210) + 2;
    for (let i = 0; i < palms; i++) {
      const depth = 0.16 + (i / palms) * 0.36;
      const tall = height * (0.42 + depth * 0.75);
      const x = width * ((golden(i * 3 + 1) + i / palms) % 1);
      const y = height * (0.72 + depth * 0.35);
      const [topX, topY] = leanOf(1);
      add(TRUNK, x, y, tall, 0, depth, 0);
      for (let k = 0; k < 9; k++)
        add(PALM, x + topX * tall, y - topY * tall, tall * 0.5, -2.1 + k * 0.52, depth + 0.02, 0);
    }
    for (let i = 0; i < width / 60; i++) {
      const depth = 0.28 + spread(i, 43) * 0.3;
      const x = width * golden(i + 0.5);
      if (i % 3)
        add(
          [REEDS, FERN, MONSTERA, BANANA][i % 4],
          x,
          height * (0.86 + spread(i, 29) * 0.2),
          height * (0.24 + spread(i, 71) * 0.18),
          (spread(i, 53) - 0.5) * 0.7,
          depth
        );
      else add(LIANA, x, -8, height * (0.4 + spread(i, 31) * 0.4), Math.PI, depth);
    }
    list.sort((a, b) => a[5] - b[5]);
    behind = list.length;

    // The clearing's own edge, all leaning in.
    const round = 2 * (width + height);
    const many = Math.round(18 + round / 160);
    for (let i = 0; i < many; i++) {
      let d = golden(i) * round;
      let place: [x: number, y: number, angle: number];
      let kind: number;
      if (d < height) {
        place = [0, height - d, Math.PI / 2 - 0.35 + (d / height) * 0.5];
        kind = [PALM, BANANA, MONSTERA, FERN][i % 4];
      } else if ((d -= height) < width) {
        place = [d, 0, Math.PI];
        kind = [LIANA, PALM, LIANA, BANANA, MONSTERA][i % 5];
      } else if ((d -= width) < height) {
        place = [width, d, -Math.PI / 2 - 0.15 + (d / height) * 0.5];
        kind = [BANANA, PALM, FERN, MONSTERA][i % 4];
      } else {
        place = [width - (d - height), height, Math.atan2(width / 2 - (width - d + height), width)];
        kind = [REEDS, FERN, MONSTERA, REEDS, PALM][i % 5];
      }
      const [x, y, angle] = place;
      const reach = Math.min(
        Math.min(width * 1.15, height) * (0.32 + spread(i, 47) * 0.24),
        clear(x, y)
      );
      if (reach < 70) continue;
      const lean = (spread(i, 83) - 0.5) * (kind === LIANA ? 0.2 : 1.1);
      const away = reach * 0.07;
      add(
        kind,
        x - Math.sin(angle) * away,
        y + Math.cos(angle) * away,
        reach,
        angle + lean,
        0.82 + spread(i, 59) * 0.18
      );
    }
    beside = list.length;

    // And what you are standing behind.
    const big = Math.min(width * 1.1, height * 0.95);
    for (const [kind, x, y, long, angle] of [
      [MONSTERA, -0.06, 0.99, 0.46, 0.7],
      [PALM, -0.07, 0.03, 0.6, 2.2],
      [BANANA, 0.17, 1.2, 0.5, 0.2],
      [PALM, 1.06, -0.03, 0.55, -2.3],
      [FERN, 1.05, 1.02, 0.5, -0.7],
      [LIANA, 0.2, -0.05, 0.4, 3.0],
    ]) {
      const reach = Math.min(long * big, clear(x * width, y * height) * 0.85);
      if (reach < 110) continue;
      add(kind, x * width, y * height, reach, angle, 1.7, spread(list.length, 41) * 0.3);
    }
    total = list.length;
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array(list.flat()), gl!.STATIC_DRAW);
  }

  let time = 0;
  let since = 0;
  let kick = 0;
  let snare = 0;
  const look = { x: 0, y: 0, toX: 0, toY: 0 };
  const pad = { x: 0, y: 0 };

  function wear(name: Name) {
    gl!.useProgram(programs[name]!);
    const to = at[name];
    gl!.uniform2f(to.size, width, height);
    gl!.uniform1f(to.time, time);
    gl!.uniform1f(to.since, calm ? 99 : since);
    gl!.uniform1f(to.kick, kick);
    gl!.uniform1f(to.snare, snare);
    gl!.uniform2f(to.look, look.x, look.y);
    gl!.uniform4f(to.star, hung[0].x, hung[0].y, hung[0].halfWidth, hung[0].halfHeight);
    gl!.uniform2f(to.pad, pad.x, pad.y);
    gl!.uniform1f(to.dots, dots);
  }
  function leaves(from: number, to: number) {
    wear('leaf');
    gl!.bindVertexArray(array);
    gl!.bindTexture(gl!.TEXTURE_2D_ARRAY, plants);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
    gl!.vertexAttribPointer(0, 4, gl!.FLOAT, false, 32, from * 32);
    gl!.vertexAttribPointer(1, 4, gl!.FLOAT, false, 32, from * 32 + 16);
    gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, 22, to - from);
    gl!.bindVertexArray(bare);
  }
  function picture(one: Hung, own: number) {
    // Two lianas from the roof to its upper corners.
    gl!.uniform4f(print.crop, 0, 0, 0, 0);
    gl!.uniform1f(print.grownUp, 1);
    for (const side of [-0.8, 0.8]) {
      const cos = Math.cos(one.tilt);
      const sin = Math.sin(one.tilt);
      const x = one.x + side * one.halfWidth * cos + one.halfHeight * sin;
      const y = one.y + side * one.halfWidth * sin - one.halfHeight * cos;
      const topX = one.x + side * one.halfWidth * 1.15;
      const long = Math.hypot(x - topX, y + 20) / 2;
      gl!.uniform4f(print.box, (x + topX) / 2, (y - 20) / 2, 1.6, long);
      gl!.uniform2f(print.pose, Math.atan2(topX - x, y + 20), 0.1);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    }
    if (!one.texture) return;
    gl!.bindTexture(gl!.TEXTURE_2D, one.texture);
    gl!.uniform4f(print.crop, ...one.crop);
    gl!.uniform4f(print.box, one.x, one.y, one.halfWidth, one.halfHeight);
    gl!.uniform2f(print.pose, one.tilt, own);
    gl!.uniform1f(print.grownUp, 1 + (one === hung[0] ? kick * 0.025 : 0));
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
  }

  return {
    /** The photo in the middle, as it hangs now. */
    star: hung[0],
    pad,
    size(wide: number, tall: number) {
      width = wide;
      height = tall;
      dots = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(width * dots);
      canvas.height = Math.round(height * dots);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    /** Measures the photos where the page has them. The first one stays put, the rest get some air. */
    place(replant = true) {
      images.forEach((image, i) => {
        hang(image, i);
        const box = image.getBoundingClientRect();
        const one = hung[i];
        const small = i ? 0.42 : 0.5;
        one.x = box.x + box.width / 2;
        one.y = box.y + box.height / 2;
        one.halfWidth = image.offsetWidth * small;
        one.halfHeight = image.offsetHeight * small;
        const scale = Math.max(
          image.offsetWidth / image.naturalWidth,
          image.offsetHeight / image.naturalHeight
        );
        const across = image.offsetWidth / (image.naturalWidth * scale) || 1;
        const down = image.offsetHeight / (image.naturalHeight * scale) || 1;
        one.crop = [(1 - across) / 2, (1 - down) / 2, across, down];
      });
      if (replant) grow();
    },
    black() {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    /** From bare ground. */
    begin() {
      since = 0;
      for (const [i, one] of hung.entries()) {
        one.tilt = i ? (spread(i, 37) - 0.5) * 0.2 : 0;
        one.turning = calm ? 0 : (i % 2 ? 1 : -1) * 2.4;
      }
    },
    lookAt(x: number, y: number) {
      look.toX = x;
      look.toY = y;
    },
    hit(name: string) {
      if (calm) return;
      if (name === 'ka') snare = 1;
      else kick = 1;
      for (const [i, one] of hung.entries()) {
        one.turning += (Math.random() - 0.5) * (i ? 3.4 : 1.5);
        if (i && Math.random() < 0.3) one.light = 0.6;
      }
    },
    draw(dt: number) {
      since += dt;
      if (!calm) time += dt;
      const soft = calm ? 1 : 1 - Math.exp(-dt * 4);
      look.x += (look.toX - look.x) * soft;
      look.y += (look.toY - look.y) * soft;
      kick *= Math.exp(-dt * 9);
      snare *= Math.exp(-dt * 7);
      for (let i = 0; i < hung.length; i++) {
        const one = hung[i];
        const rest = i ? (spread(i, 37) - 0.5) * 0.12 : 0;
        one.turning += ((rest - one.tilt) * 42 - one.turning * 2.2) * dt;
        one.tilt += one.turning * dt;
        one.light *= Math.exp(-dt * 5);
      }
      gl.disable(gl.BLEND);
      gl.bindVertexArray(bare);
      wear('backdrop');
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      leaves(0, behind);
      wear('print');
      for (let i = 1; i < hung.length; i++) picture(hung[i], hung[i].light);
      leaves(behind, beside);
      wear('light');
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      wear('fly');
      gl.drawArrays(gl.POINTS, 0, 80);
      wear('print');
      picture(hung[0], 1);
      leaves(beside, total);
    },
    end() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
export type Jungle = NonNullable<ReturnType<typeof jungle>>;

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : undefined;
}
