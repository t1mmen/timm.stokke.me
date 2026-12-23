import { CUE } from './score';

/** Everything the graphics card draws. Shapes come from vertex numbers, so there is little to upload. */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform mat4 uView;
uniform vec2 uScreen;
uniform float uBeat;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec3 stray(float n) { return vec3(hash(n), hash(n + 1.7), hash(n + 4.3)) * 2.0 - 1.0; }
mat3 turn(vec3 axis, float a) {
  axis = normalize(axis);
  float s = sin(a), c = cos(a), k = 1.0 - c;
  return mat3(c + axis.x * axis.x * k, axis.x * axis.y * k + axis.z * s, axis.x * axis.z * k - axis.y * s,
    axis.x * axis.y * k - axis.z * s, c + axis.y * axis.y * k, axis.y * axis.z * k + axis.x * s,
    axis.x * axis.z * k + axis.y * s, axis.y * axis.z * k - axis.x * s, c + axis.z * axis.z * k);
}
`;

const TUNNEL = `
uniform vec4 uTunnel; // bend, twist, roundness, distance flown
const float STEP = 1.6;
vec3 tunnel(vec3 p) {
  float z = p.z + fract(uTunnel.w) * STEP;
  float far = max(0.0, -z);
  p.xy = mix(p.xy, normalize(p.xy + 1e-5) * 4.6, uTunnel.z);
  float a = far * uTunnel.y;
  p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
  float path = far * 0.045;
  p.xy += uTunnel.x * path * path * vec2(sin(uBeat * 0.39 + far * 0.03), cos(uBeat * 0.27 + far * 0.025) * 0.7);
  return vec3(p.xy, z);
}
`;

export const lines = [
  `${HEAD}${TUNNEL}
layout(location = 0) in vec3 aFrom;
layout(location = 1) in vec3 aTo;
uniform int uKind; // 0 still, 1 tunnel, 2 floor, 3 globe
uniform float uWidth;
uniform float uFog;
uniform vec4 uWave; // where from (x, z), beats since, height
uniform vec3 uSpin;
out float vFar;
out float vPulse;
vec3 place(vec3 p) {
  if (uKind == 1) return tunnel(p);
  if (uKind == 2) {
    float r = distance(p.xz, uWave.xy) - uWave.z * 9.0;
    p.y += uWave.w * exp(-r * r * 0.12) * cos(r * 0.9);
  }
  if (uKind == 3) p = turn(vec3(0, 0, 1), uSpin.y) * turn(vec3(1, 0, 0), uSpin.z) * turn(vec3(0, 1, 0), uSpin.x) * p;
  return p;
}
void main() {
  vec3 from = place(aFrom);
  vec3 to = place(aTo);
  vec4 a = uView * vec4(from, 1);
  vec4 b = uView * vec4(to, 1);
  const float NEAR = 0.12;
  if (a.w < NEAR && b.w < NEAR) { gl_Position = vec4(0, 0, 2, 1); return; }
  if (a.w < NEAR) a = mix(a, b, (NEAR - a.w) / (b.w - a.w));
  if (b.w < NEAR) b = mix(b, a, (NEAR - b.w) / (a.w - b.w));
  bool end = gl_VertexID > 1;
  vec4 p = end ? b : a;
  vec2 along = (b.xy / b.w - a.xy / a.w) * uScreen;
  vec2 side = normalize(vec2(-along.y, along.x) + 1e-6);
  float s = gl_VertexID % 2 == 0 ? -1.0 : 1.0;
  p.xy += side * s * uWidth / uScreen * p.w;
  vFar = clamp(p.w / uFog, 0.0, 1.0);
  float z = (end ? to : from).z;
  float beat = fract(uBeat);
  vPulse = uKind == 1 ? exp(-abs(z + beat * 80.0) * 0.16) * (1.0 - beat) : 0.0;
  gl_Position = p;
}`,
  `${HEAD}
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uHot;
in float vFar;
in float vPulse;
out vec4 color;
void main() { color = vec4(mix(mix(uInk, uHot, min(1.0, vPulse * 1.5)), uPaper, vFar * vFar), 1); }`,
] as const;

export const tiles = [
  `${HEAD}${TUNNEL}
uniform float uLit;
flat out float vLuck;
out float vFar;
void main() {
  int side = gl_InstanceID % 20;
  int ring = gl_InstanceID / 20;
  float id = float(side) * 7.31 + (float(ring) - floor(uTunnel.w)) * 3.17;
  float moment = floor(uBeat);
  vLuck = hash(id + 91.0);
  if (hash(id + moment * 5.3) > uLit) { gl_Position = vec4(0, 0, 2, 1); return; }
  vec2 c = vec2(gl_VertexID % 2, gl_VertexID / 2);
  float t = (float(side % 5) + mix(0.04, 0.96, c.x)) * STEP - 4.0;
  int wall = side / 5;
  vec2 p = wall == 0 ? vec2(t, -4) : wall == 1 ? vec2(4, t) : wall == 2 ? vec2(-t, 4) : vec2(-4, -t);
  vec4 at = uView * vec4(tunnel(vec3(p, -(float(ring) + mix(0.04, 0.96, c.y)) * STEP)), 1);
  vFar = clamp(at.w / 80.0, 0.0, 1.0);
  gl_Position = at;
}`,
  `${HEAD}
uniform vec3 uInk;
uniform vec3 uPaper;
flat in float vLuck;
in float vFar;
out vec4 color;
void main() {
  float beat = exp(-fract(uBeat) * 2.0);
  vec3 c = vLuck > 0.82 ? vec3(1, 0, 0) : uInk;
  color = vec4(mix(uPaper, c, (0.12 + 0.88 * beat) * (vLuck > 0.82 ? 1.0 : vLuck * 0.8) * (1.0 - vFar)), 1);
}`,
] as const;

/** Letters made of blocks, one per pixel of the font. Only the outside of a letter gets a line. */
export const blocks = [
  `${HEAD}
layout(location = 0) in vec4 aBlock; // x, y, neighbours, letter
layout(location = 1) in vec2 aFate; // chance, and the beat it was shot out
uniform vec3 uAt;
uniform vec3 uSize;
uniform vec2 uTilt;
uniform vec4 uTime; // lands at, beats between letters, breaks at, how far it falls in
uniform vec3 uFrom;
uniform float uWrap;
uniform float uGrow;
uniform float uFlat;
uniform float uNow;
out vec2 vSpot;
flat out vec4 vEdge;
flat out vec2 vFace;
/** From where a word is laid out to where it hangs. */
vec4 hang(vec3 p) {
  if (uWrap > 0.0) {
    float a = p.x / uWrap;
    // A wide, shallow curve in front of the planet: a tight one hides the first and the last letter.
    p = vec3(sin(a), 0, cos(a)) * (uWrap + p.z) + vec3(0, p.y, 17.0 - uWrap);
  }
  p = turn(vec3(1, 0, 0), uTilt.x) * turn(vec3(0, 1, 0), uTilt.y) * p + uAt;
  if (uFlat > 0.0) p = vec3(p.x + p.y * 0.12, 0.02, p.z + p.y * 0.3);
  return uView * vec4(p, 1);
}
const vec2 CORNER[6] = vec2[6](vec2(-0.5), vec2(0.5, -0.5), vec2(0.5), vec2(-0.5), vec2(0.5), vec2(-0.5, 0.5));
void main() {
  int face = gl_VertexID / 6;
  vec2 c = CORNER[gl_VertexID % 6];
  int near = int(aBlock.z);
  float lands = uTime.x + aBlock.w * uTime.y;
  float in_ = clamp((uBeat - lands + 0.5) / 0.5, 0.0, 1.0);
  float out_ = max(0.0, (uBeat - uTime.z) / 0.5);
  float shot = max(0.0, uNow - aFate.y);
  if (in_ <= 0.0 || out_ > 1.6 || shot > 4.0) { gl_Position = vec4(0, 0, 2, 1); return; }
  if (out_ > 0.0 || shot > 0.0) near = 0;
  bool n = (near & 1) > 0, ne = (near & 2) > 0, e = (near & 4) > 0, se = (near & 8) > 0;
  bool s = (near & 16) > 0, sw = (near & 32) > 0, w = (near & 64) > 0, nw = (near & 128) > 0;
  vec3 p;
  bool inside = false;
  // Edges to draw: left, right, bottom, top of this face.
  vec4 edge = vec4(1);
  if (face == 0) { p = vec3(c, 0.5); edge = vec4(!w, !e, !s, !n); }
  if (face == 1) { p = vec3(-c.x, c.y, -0.5); edge = vec4(!e, !w, !s, !n); }
  if (face == 2) { p = vec3(0.5, c.y, -c.x); inside = e; edge = vec4(1, 1, !(s && !se), !(n && !ne)); }
  if (face == 3) { p = vec3(-0.5, c.y, c.x); inside = w; edge = vec4(1, 1, !(s && !sw), !(n && !nw)); }
  if (face == 4) { p = vec3(c.x, 0.5, -c.y); inside = n; edge = vec4(!(w && !nw), !(e && !ne), 1, 1); }
  if (face == 5) { p = vec3(c.x, -0.5, c.y); inside = s; edge = vec4(!(w && !sw), !(e && !se), 1, 1); }
  if (inside) { gl_Position = vec4(0, 0, 2, 1); return; }
  vEdge = edge;
  vSpot = c;
  vFace = vec2(face, aBlock.w);
  p = turn(stray(aFate.x * 90.0), (out_ + shot) * 5.0 * (0.2 + aFate.x)) * p * uSize;
  p.y *= uGrow;
  vec3 at = vec3(aBlock.xy, 0) * uSize;
  at.y *= uGrow;
  float rush = 1.0 - in_ * in_ * in_;
  at += uFrom * rush;
  at += (stray(aFate.x * 50.0) * vec3(9, 6, 5) + normalize(vec3(aBlock.xy, 9)) * vec3(3, 3, 16)) * out_ * out_ * uTime.w;
  // A bullet pushes it away from whoever fired.
  at += (stray(aFate.x * 30.0) * 3.0 + vec3(0, 2, -16)) * shot - vec3(0, 3, 0) * shot * shot;
  // A block that flew into the lens would fill the screen with one colour, so it shrinks on the way.
  gl_Position = hang(at + p * smoothstep(1.0, 5.0, hang(at).w));
}`,
  `${HEAD}
uniform vec3 uFill;
uniform vec3 uSide;
uniform vec3 uInk;
uniform float uWidth;
uniform float uFlat;
in vec2 vSpot;
flat in vec4 vEdge;
flat in vec2 vFace;
out vec4 color;
void main() {
  if (uFlat > 0.0) { color = vec4(uInk, 1); return; }
  vec2 px = max(fwidth(vSpot), vec2(1e-5));
  vec4 gap = vec4((vSpot + 0.5) / px, (0.5 - vSpot) / px).xzyw;
  gap += (1.0 - vEdge) * 1e4;
  float near = min(min(gap.x, gap.y), min(gap.z, gap.w));
  vec3 fill = vFace.x < 2.0 ? uFill : uSide;
  color = vec4(mix(uInk, fill, smoothstep(uWidth - 0.6, uWidth + 0.6, near)), 1);
}`,
] as const;

/** The sheet of grid paper, going to pieces from where the bullets went through. */
export const paper = [
  `${HEAD}
uniform vec4 uGrid; // offset x, y, square, columns
uniform vec4 uHoles;
uniform float uSince;
out vec2 vSpot;
out float vShade;
void main() {
  vec2 c = vec2(gl_VertexID % 2, gl_VertexID / 2) - 0.5;
  int columns = int(uGrid.w);
  vec2 at = uGrid.xy + (vec2(gl_InstanceID % columns, gl_InstanceID / columns) + 0.5) * uGrid.z;
  float luck = hash(float(gl_InstanceID) * 0.37);
  vec2 a = at - uHoles.xy, b = at - uHoles.zw;
  float reach = min(length(a), length(b));
  vec2 away = length(a) < length(b) ? a : b;
  float t = max(0.0, uSince - reach / uScreen.x * 0.55 - luck * 0.08);
  mat3 spin = turn(stray(luck * 70.0) + 0.01, t * (3.0 + luck * 9.0));
  vec3 p = spin * vec3(c * uGrid.z, 0);
  p.xy += at + normalize(away + 0.01) * t * uScreen.x * (0.15 + 0.5 * luck) + vec2(0, t * t * uScreen.y * 0.5);
  p.z += t * uScreen.x * (luck * 1.6 - 0.35);
  // Pieces fly at the camera, so the near ones are huge.
  float lens = uScreen.x * 0.9;
  vec2 mid = uScreen * 0.5;
  float depth = lens - p.z;
  if (depth < lens * 0.08) { gl_Position = vec4(0, 0, 2, 1); return; }
  p.xy = mid + (p.xy - mid) * lens / depth;
  vSpot = c;
  vShade = abs(spin[2].z);
  gl_Position = vec4((p.xy / uScreen * 2.0 - 1.0) * vec2(1, -1), clamp(depth / lens * 0.3 - 0.9, -0.99, 0.99), 1);
}`,
  `${HEAD}
in vec2 vSpot;
in float vShade;
out vec4 color;
void main() {
  vec2 px = fwidth(vSpot);
  vec2 gap = (0.5 - abs(vSpot)) / px;
  float line = 1.0 - smoothstep(0.4, 1.4, min(gap.x, gap.y));
  color = vec4(mix(vec3(0.62 + 0.38 * vShade), vec3(0.75), line), 1);
}`,
] as const;

const STAR = `
float star(vec2 p, float points, float spin) {
  float a = atan(p.y, p.x) + spin;
  float ray = pow(abs(cos(a * points * 0.5)), 5.0);
  return length(p) / (0.26 + 0.74 * ray);
}
`;

/** The most Timms the planet holds, and the most of them that can be shot. */
export const CROWD = 512;
export const VICTIMS = 48;
export const people = [
  `${HEAD}
const int CROWD = ${CROWD};
const int SHOTS = ${VICTIMS};
const float SHOVE = ${(CUE.shove - CUE.globe).toFixed(1)};
uniform vec3 uEye;
uniform vec3 uSpin;
uniform float uRadius;
uniform float uHeight;
uniform float uSince; // beats since the first one landed
uniform float uFire;
uniform float uNow;
uniform float uCalm;
uniform vec4 uShots[SHOTS]; // who, when, when he is back, how many already stand on him
out vec2 vSpot;
flat out vec2 vFire;
flat out float vId;
void main() {
  float id = float(gl_InstanceID);
  float age = uSince - log2(id + 1.0);
  float above = 0.0;
  float gone = 0.0;
  if (gl_InstanceID >= CROWD) {
    // Shoot one and two come back. This is the other one.
    vec4 shot = uShots[gl_InstanceID - CROWD];
    id = shot.x;
    age = uNow - shot.z;
    above = shot.w;
  } else for (int i = 0; i < SHOTS; i++) {
    vec4 shot = uShots[i];
    if (shot.x != id || uNow < shot.y) continue;
    gone = max(0.0, uNow < shot.z ? uNow - shot.y : 0.0);
    if (gone == 0.0) age = min(age, uNow - shot.z);
  }
  // Every step of the biggest word knocks one in four off the planet.
  float flung = uSince - SHOVE - mod(id, 4.0);
  if (flung > 0.0) gone = max(gone, flung * 1.4);
  if (gone > 0.0 && uCalm > 0.0) age = -1.0;
  if (age < 0.0) { gl_Position = vec4(0, 0, 2, 1); return; }
  float y = 1.0 - 2.0 * id / float(CROWD);
  float around = id * 2.39996323;
  vec3 up = vec3(cos(around) * sqrt(max(0.0, 1.0 - y * y)), y, sin(around) * sqrt(max(0.0, 1.0 - y * y)));
  up = turn(vec3(0, 0, 1), uSpin.y) * turn(vec3(1, 0, 0), uSpin.z) * turn(vec3(0, 1, 0), uSpin.x) * up;
  vec3 foot = up * (uRadius + above * uHeight * 0.92);
  vec3 right = normalize(cross(up, uEye - foot) + 1e-4);
  float pop = 1.0 + 0.45 * exp(-age * 5.0) * cos(age * 14.0);
  vec2 c = vec2(gl_VertexID % 2, gl_VertexID / 2);
  // A margin round the picture leaves room for the muzzle flash.
  vSpot = vec2(c.x * 1.6 - 0.3, 1.3 - c.y * 1.3);
  vec2 body = vec2((vSpot.x - 0.5) * 0.741, 1.0 - vSpot.y);
  float side = hash(id * 1.3) < 0.5 ? -1.0 : 1.0;
  float spin = gone * 7.0 * side;
  body = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * (body - vec2(0, 0.5)) + vec2(0, 0.5);
  vec3 p = foot + (up * 9.0 + right * side * 5.0) * gone;
  // One that flies into the lens would be all there is to see, so he shrinks on the way.
  if (gone > 0.0) {
    pop *= smoothstep(1.0, 12.0, (uView * vec4(p, 1)).w);
    // He turns to face it, too: seen from his feet he would be stretched.
    vec3 ahead = normalize(uEye - p);
    right = normalize(mix(right, cross(up, ahead), min(1.0, gone * 3.0)) + 1e-4);
    up = normalize(mix(up, cross(ahead, right), min(1.0, gone * 3.0)));
  }
  p += (right * body.x + up * body.y) * pop * uHeight;
  float turnOf = floor(uBeat * 4.0);
  float gun = hash(id * 3.1 + turnOf * 0.77);
  vFire = vec2(gun < uFire ? 1.0 - fract(uBeat * 4.0) * 0.8 : 0.0, gun * 7919.0);
  vId = id;
  gl_Position = uView * vec4(p, 1);
}`,
  `${HEAD}${STAR}
uniform sampler2D uHim;
in vec2 vSpot;
flat in vec2 vFire;
flat in float vId;
out vec4 color;
void main() {
  vec4 him = texture(uHim, vSpot);
  if (vSpot.x < 0.0 || vSpot.x > 1.0 || vSpot.y < 0.0 || vSpot.y > 1.0) him = vec4(0);
  if (vFire.x > 0.0) {
    vec2 gun = fract(vFire.y) < 0.5 ? vec2(33.0, 38.0) : vec2(139.0, 156.0);
    float s = star((vSpot * vec2(232, 313) - gun) / (56.0 * vFire.x), 8.0, vFire.y);
    if (s < 1.0) him = vec4(s < 0.62 ? vec3(1) : vec3(1, 0, 0), 1);
  }
  if (him.a < 0.5) discard;
  color = vec4(him.rgb / him.a, 1);
}`,
] as const;

export const ball = [
  `${HEAD}
uniform float uRadius;
void main() {
  int quad = gl_VertexID / 6;
  int corner = gl_VertexID % 6;
  vec2 c = vec2(corner == 1 || corner == 2 || corner == 4, corner == 2 || corner == 4 || corner == 5);
  vec2 a = (vec2(quad % 48, quad / 48) + c) / vec2(48, 24) * vec2(6.2831853, 3.14159265);
  gl_Position = uView * vec4(uRadius * vec3(cos(a.x) * sin(a.y), cos(a.y), sin(a.x) * sin(a.y)), 1);
}`,
  `${HEAD}
uniform vec3 uInk;
out vec4 color;
void main() { color = vec4(uInk, 1); }`,
] as const;

/**
 * The photo, made of the photo, made of the photo. Each picture is 64 by 64 of itself,
 * and the zoom turns around the one tile that sits in the same place in every size.
 */
export const mosaic = [
  `${HEAD}
void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0, 1); }`,
  `${HEAD}${STAR}
uniform sampler2D uPhoto;
uniform vec3 uFrame; // where the still point is on screen, and how wide one whole picture is
uniform float uZoom;
uniform float uSpread; // how many pictures out from the first one there are more
uniform float uDeep; // whether the pictures inside the pictures show
uniform float uLast; // 1 when the zoom lands on the last picture of all
uniform vec3 uShot; // where on screen somebody fired, and how many beats ago
uniform float uWaveOn;
uniform float uRatio;
out vec4 color;
const float N = 64.0;
const vec2 SELF = vec2(47, 11);
const vec2 STILL = SELF / (N - 1.0);
vec3 photo(vec2 uv, float wide) {
  vec2 px = vec2(1.0 / wide, uRatio / wide);
  return textureGrad(uPhoto, uv, vec2(px.x, 0), vec2(0, px.y)).rgb;
}
/** Lay the next size down over the one it belongs to. */
vec3 lay(vec3 whole, vec2 cell, vec2 inner, vec2 px, float wide, float show) {
  float size = wide / uFrame.z;
  vec3 average = textureLod(uPhoto, (cell + 0.5) / N, 3.2).rgb;
  vec3 tile = photo(inner, wide);
  float beat = fract(uBeat);
  // A ring that crosses the screen once a beat, however many tiles that is.
  float r = distance(cell, SELF) * wide / uScreen.x - beat * 1.1;
  float wave = exp(-r * r * 60.0) * (1.0 - beat * 0.7) * (1.0 - smoothstep(0.2, 0.8, size));
  // Shoot at them and they shoot back, starting with the ones you hit.
  vec2 middle = px + (0.5 - inner) * vec2(wide, wide / uRatio);
  float r2 = distance(middle, uShot.xy) / uScreen.x - uShot.z * 0.5;
  wave = uWaveOn * max(wave, exp(-r2 * r2 * 90.0) * max(0.0, 1.0 - uShot.z * 0.5));
  vec3 tinted = tile * mix(mix(average, vec3(1), 0.12), vec3(1), smoothstep(0.08, 0.6, size));
  tinted *= mix(vec3(1), vec3(1, 0.3, 0.28), wave);
  if (wave > 0.2 && wide > 26.0) {
    vec2 gun = hash(cell.x * 3.7 + cell.y * 9.1) < 0.5 ? vec2(374, 38) : vec2(480, 156);
    float s = star((inner * vec2(573, 334) - gun) / (72.0 * wave), 8.0, cell.x);
    if (s < 1.0) tinted = s < 0.6 ? vec3(1) : vec3(1, 0, 0);
  }
  // Tiles of a few pixels are noise. Let them be the colour they stand for.
  return mix(whole, tinted, smoothstep(mix(5.0, 2.0, uLast), mix(26.0, 9.0, uLast), wide) * show);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y) - uFrame.xy;
  float wide = uFrame.z * pow(N, -fract(uZoom));
  vec2 uv = STILL + px * vec2(1, uRatio) / wide;
  vec2 above = (SELF + uv) / N;
  vec2 inner = fract(uv);
  vec3 c = photo(fract(above), wide * N);
  c = lay(c, mod(SELF + floor(uv), N), inner, px, wide, 1.0);
  // Around the first picture there is only paper, until the others arrive.
  vec2 out_ = abs(floor(uv));
  if (uZoom < 1.0 && max(out_.x, out_.y) > uSpread) c = vec3(1);
  if (uDeep > 0.0) c = lay(c, floor(inner * N), fract(inner * N), px, wide / N, 1.0);
  // Around the last one too.
  if (uZoom >= 4.0) {
    vec2 inIt = step(vec2(0), above) * step(above, vec2(1));
    c = mix(vec3(1), c, inIt.x * inIt.y);
  }
  color = vec4(c, 1);
}`,
] as const;
