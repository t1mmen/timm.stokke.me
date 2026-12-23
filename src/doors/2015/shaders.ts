const SKY = `
uniform vec2 u_glow;
uniform float u_wide;
uniform float u_day;
vec3 sky(vec2 at) {
  vec2 to = at - u_glow;
  float r = length(to) / u_wide;
  float a = atan(to.y, to.x);
  float rays = sin(a * 7. + 1.) * sin(a * 17.) * smoothstep(.05, .5, r);
  r *= 1. - rays * .05;
  vec3 c = mix(vec3(1., .99, .94), vec3(1., .95, .81), smoothstep(0., .12, r));
  c = mix(c, vec3(1., .86, .63), smoothstep(.12, .36, r));
  c = mix(c, vec3(1., .72, .47), smoothstep(.36, .66, r));
  c = mix(c, vec3(.96, .56, .36), smoothstep(.66, 1.05, r));
  // Before the canyon there is only the end of the hall, with something bright behind it.
  vec3 hall = mix(vec3(1., .86, .6), vec3(0., .12, .25), smoothstep(.0, .3, r));
  return mix(hall, c, u_day);
}`;

export const skyShader = [
  `#version 300 es
in vec2 a_at;
void main() { gl_Position = vec4(a_at, 1., 1.); }`,
  `#version 300 es
precision highp float;
uniform float u_alpha;
uniform float u_vista;
uniform mat4 u_view;
uniform vec3 u_lens;
out vec4 color;
${SKY}
/** Flat-topped mountains, a sheet each, paler the farther off. */
float ridge(float a, float n) {
  float big = sin(a * 5. + n * 2.7) + sin(a * 11. + n * 5.1) * .5;
  return smoothstep(-.3, .1, big) * .075 + smoothstep(.55, .8, big) * .05
    + sin(a * 31. + n) * .006 - n * .035 + .05;
}
void main() {
  vec3 c = sky(gl_FragCoord.xy);
  if (u_vista > 0.) {
    vec3 to = vec3((gl_FragCoord.xy - u_lens.xy) / u_lens.z, -1.);
    to = transpose(mat3(u_view)) * vec3(to.x, -to.y, to.z);
    float a = atan(to.x, -to.z), high = -to.y / length(to.xz);
    vec3 far[4] = vec3[](vec3(1., .74, .5), vec3(.97, .6, .4), vec3(.86, .46, .32), vec3(.7, .34, .27));
    for (int i = 0; i < 4; i++) {
      float over = ridge(a, float(i)) - high;
      float px = fwidth(over);
      vec3 sheet = far[i] * (1. + .1 * (1. - smoothstep(.003, .003 + px, over)));
      c = mix(c, c * .86, (1. - smoothstep(0., .022, -over)) * u_vista);
      c = mix(c, sheet, smoothstep(0., px, over) * u_vista);
    }
  }
  color = vec4(c, 1.) * u_alpha;
}`,
];

export const wallShader = [
  `#version 300 es
in vec2 a_rock;
in vec4 a_square;
in vec3 a_info;
uniform mat4 u_place;
uniform float u_rock;
uniform vec2 u_hole;
out vec2 v_at;
out vec3 v_info;
out float v_far;
void main() {
  vec2 at = mix(a_square.xz * u_hole + a_square.yw, a_rock, u_rock);
  float deep = a_info.z > 3.5 ? -6. : a_info.z > 2.5 ? -20. : a_info.z * 42.;
  gl_Position = u_place * vec4(at, deep, 1.);
  v_at = a_rock;
  v_info = a_info;
  v_far = gl_Position.w;
}`,
  `#version 300 es
precision highp float;
in vec2 v_at;
in vec3 v_info;
in float v_far;
uniform vec3 u_plain;
uniform vec3 u_stone;
uniform vec3 u_water;
uniform float u_rock;
uniform float u_n;
uniform float u_alpha;
out vec4 color;
${SKY}
vec3 toned(vec3 c, float by) { return mix(c, vec3(by < 0. ? 0. : 1.), abs(by)); }
void main() {
  float sheet = floor(v_info.z + .5);
  float haze = smoothstep(mix(3500., 1700., u_rock), mix(12000., 6600., u_rock), v_far);
  if (sheet > 3.5) {
    float dark = v_info.x * v_info.x * .4 * (1. - haze);
    color = vec4(0., 0., 0., dark * u_alpha);
    return;
  }
  float px = fwidth(v_info.x);
  vec3 c;
  if (sheet > 2.5) {
    c = mix(toned(u_plain, -.18), u_water, u_rock);
    c = mix(c, toned(c, .5), (1. - smoothstep(4., 4. + px, v_info.x)) * .8);
    c *= 1. - .16 * smoothstep(0., 420., v_info.x);
  } else {
    c = mix(u_plain, u_stone, u_rock);
    c = toned(c, .13 - sheet * .13);
    if (sheet > 1.5) {
      float line = sin(v_at.y * .021 + sin(v_at.x * .0031 + u_n) * 1.7 + u_n * 2.);
      float soft = fwidth(line) + .02;
      c *= 1. - .1 * u_rock * smoothstep(.8, .8 + soft, line);
    }
    // The sheet in front keeps some light off this one.
    float under = max(0., v_info.y - v_info.x);
    c *= 1. - .5 * exp(-under / 34.);
    float edge = 1. - smoothstep(5., 5. + px, v_info.x);
    c = mix(c, toned(mix(u_plain, u_stone, u_rock), .36 - sheet * .09), edge);
  }
  c = mix(c, sky(gl_FragCoord.xy), haze * .9);
  color = vec4(c, 1.) * u_alpha;
}`,
];

export const cardShader = [
  `#version 300 es
in vec2 a_at;
uniform mat4 u_place;
uniform vec2 u_size;
uniform float u_bend;
uniform float u_grow;
out vec2 v_uv;
out vec2 v_px;
out float v_far;
void main() {
  vec2 at = a_at * (u_size + u_grow * 2.);
  float y = a_at.y;
  gl_Position = u_place * vec4(at, u_bend * (y * y * 4. - .33), 1.);
  v_uv = a_at + .5;
  v_px = at;
  v_far = gl_Position.w;
}`,
  `#version 300 es
precision highp float;
in vec2 v_uv;
in vec2 v_px;
in float v_far;
uniform sampler2D u_paper;
uniform vec4 u_tint;
uniform vec2 u_size;
uniform float u_grow;
uniform int u_kind;
uniform float u_mist;
out vec4 color;
${SKY}
void main() {
  if (u_kind == 0) color = texture(u_paper, v_uv) * u_tint;
  else if (u_kind == 1) {
    vec2 d = abs(v_px) - u_size * .5 + u_grow * .5;
    float far = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
    float a = 1. - smoothstep(-u_grow * .5, u_grow * 1.4, far);
    color = vec4(0., 0., 0., a * a * u_tint.a);
  } else color = u_tint;
  if (color.a < .004) discard;
  float haze = smoothstep(2200., 6600., v_far) * u_mist;
  color.rgb = mix(color.rgb, sky(gl_FragCoord.xy) * color.a, haze * .85);
}`,
];

export const scrapShader = [
  `#version 300 es
in vec4 a_at;
in vec2 a_look;
uniform mat4 u_place;
uniform float u_focal;
out vec2 v_look;
out float v_fade;
void main() {
  gl_Position = u_place * vec4(a_at.xyz, 1.);
  gl_PointSize = max(1.5, a_at.w * u_focal / gl_Position.w);
  v_look = a_look;
  v_fade = (1. - smoothstep(1800., 3800., gl_Position.w)) * smoothstep(60., 260., gl_Position.w);
}`,
  `#version 300 es
precision highp float;
in vec2 v_look;
in float v_fade;
uniform float u_alpha;
uniform float u_white;
out vec4 color;
void main() {
  // A scrap of paper: a square that has been turned and seen at a slant.
  vec2 at = gl_PointCoord - .5;
  float c = cos(v_look.x), s = sin(v_look.x);
  at = mat2(c, s, -s, c) * at;
  at.y *= 1. + 1.8 * abs(sin(v_look.x * 3.));
  if (max(abs(at.x), abs(at.y)) > .34) discard;
  color = vec4(vec3(u_white), 1.) * v_look.y * v_fade * u_alpha;
}`,
];
