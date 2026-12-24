/** Rock, soil and wood up close. The colours come from the tiles in stuff.ts. */
export const matter = /* glsl */ `
const float ROCK = 0.0, EARTH = 1.0, BOARDS = 2.0, THATCH = 3.0, MOSS = 4.0, BARK = 5.0, GRIT = 6.0;

struct Skin {
  vec3 color, normal;
  float open, high;   // Not in a crevice; sticking out.
};
vec3 painted(vec2 uv, float layer) { vec3 c = texture(uPaint, vec3(uv, layer)).rgb; return c * c; }

/** A tile laid flat on the ground. */
Skin spread(float layer, vec2 uv, vec3 n) {
  vec4 r = texture(uRelief, vec3(uv, layer));
  vec2 t = r.xy * 2.0 - 1.0;
  return Skin(painted(uv, layer), normalize(vec3(n.x + t.x, n.y, n.z + t.y)), r.z, r.w);
}
/** A tile pressed on from three sides, for things that face every way. */
Skin wrapped(float layer, vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(5.0));
  w /= w.x + w.y + w.z;
  vec4 rx = texture(uRelief, vec3(p.zy, layer)), ry = texture(uRelief, vec3(p.xz, layer)), rz = texture(uRelief, vec3(p.xy + 0.37, layer));
  vec3 color = painted(p.zy, layer) * w.x + painted(p.xz, layer) * w.y + painted(p.xy + 0.37, layer) * w.z;
  vec2 tx = rx.xy * 2.0 - 1.0, ty = ry.xy * 2.0 - 1.0, tz = rz.xy * 2.0 - 1.0;
  vec3 bend = vec3(0, tx.y, tx.x) * w.x + vec3(ty.x, 0, ty.y) * w.y + vec3(tz, 0) * w.z;
  return Skin(color, normalize(n + bend), dot(vec3(rx.z, ry.z, rz.z), w), dot(vec3(rx.w, ry.w, rz.w), w));
}
/** A tile that follows the original's own way of laying textures. */
Skin laid(float layer, vec2 uv, vec3 p, vec3 n) {
  vec3 px = dFdx(p), py = dFdy(p);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(py, n), b = cross(n, px);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float size = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
  vec4 r = texture(uRelief, vec3(uv, layer));
  vec2 bend = r.xy * 2.0 - 1.0;
  return Skin(painted(uv, layer), normalize(n + (t * bend.x + s * bend.y) * size), r.z, r.w);
}

Skin cliff(vec3 p, vec3 n) {
  vec3 facet = normalize(cross(dFdx(p), dFdy(p)));
  n = normalize(mix(n, facet, 0.30));
  Skin s = wrapped(ROCK, p / 230.0, n);
  float near = 1.0 - smoothstep(300.0, 900.0, distance(p, uEye));
  if (near > 0.0) {
    Skin fine = wrapped(GRIT, p / 39.0, n);
    s.color *= mix(1.0, 0.35 + fine.color.g * 1.45, near);
    s.normal = normalize(s.normal + (fine.normal - n) * 0.7 * near);
    s.open *= mix(1.0, 0.55 + 0.6 * fine.open, near);
  }
  // Every layer was another age: other sand, other colour.
  float dip = p.y + 34.0 * drift(p.xz / 330.0) + p.x * 0.05 - p.z * 0.03 + (s.high - 0.5) * 16.0;
  float bed = dip / 37.0, which = floor(bed), across = smoothstep(0.75, 1.0, fract(bed));
  float tone = mix(hash(vec2(which, 3)), hash(vec2(which + 1.0, 3)), across);
  float hue = mix(hash(vec2(which, 9)), hash(vec2(which + 1.0, 9)), across);
  vec3 tint = mix(mix(vec3(0.72, 0.64, 0.62), vec3(1.30, 1.20, 1.04), tone), mix(vec3(1.25, 0.84, 0.62), vec3(0.84, 0.92, 1.04), hue), 0.45);
  s.color *= tint * 1.25 * mix(1.0, 0.55, smoothstep(0.16, 0.02, fract(bed)) * smoothstep(0.3, 0.6, tone + drift(p.xz * 0.02) * 0.5));
  // Broad light and dark, so the eye finds no pattern in it.
  float broad = mottle(vec2(p.x + p.z, p.y * 1.6) * 0.0042 + 9.0);
  s.color = mix(s.color, vec3(dot(s.color, vec3(0.33))) * vec3(1.05, 0.98, 0.92), smoothstep(0.35, 0.65, broad) * 0.5) * (0.50 + 0.72 * broad);
  // Rain runs down and leaves dark streaks.
  float along = dot(p.xz, normalize(vec2(-n.z, n.x) + 1e-4));
  float streak = smoothstep(0.52, 0.78, mottle(vec2(along * 0.045, p.y * 0.0045 + 3.0)));
  s.color *= 1.0 - 0.42 * streak * (1.0 - abs(n.y));
  return s;
}

/** Where feet or water keep the grass away: 1 is bare earth. */
float bare(vec2 xz) {
  float edge = river(xz) + (drift(xz * 0.05) - 0.5) * 22.0;
  return max(smoothstep(0.585, 0.665, mottle(xz * 0.0068 + 11.0)), smoothstep(26.0, 8.0, edge));
}

Skin meadow(vec3 p, vec3 n) {
  Skin grass = spread(MOSS, p.xz / 118.0, n);
  Skin soil = spread(EARTH, p.xz / 96.0, n);
  float mask = bare(p.xz);
  mask = smoothstep(0.35, 0.65, mask + (soil.high - grass.high) * 0.55 * step(0.02, mask));
  vec3 green = turf(p.xz) * (0.35 + grass.high * 1.15) * (0.4 + grass.open * 0.75);
  float wet = smoothstep(34.0, 0.0, river(p.xz)) * smoothstep(-150.0, -182.0, p.y);
  soil.color *= mix(1.0, 0.42, wet);
  return Skin(mix(green, soil.color, mask), normalize(mix(grass.normal, soil.normal, mask)), mix(grass.open, soil.open, mask), mix(grass.high, soil.high, mask));
}

/** What the original's own polygons look like now: huts, and whatever nobody took over. */
vec3 surface(Surface s) {
  vec3 p = s.position, n = s.normal;
  vec2 uv = s.texel / 256.0;
  Skin skin;
  if (s.material == ROOF) skin = laid(THATCH, uv, p, n);
  else if (s.material == PLANKS) skin = laid(BOARDS, uv * 2.0, p, n);
  else if (s.material == BEAM) skin = laid(BOARDS, uv, p, n);
  else if (s.material == TRUNK) skin = laid(BARK, uv, p, n);
  else if (s.material == LEAVES) return air(leaf(turf(p.xz + p.y) * 1.1 * (0.5 + mottle(vec2(p.x + p.z, p.y) * 0.12)), p, n), p);
  else skin = cliff(p, n);
  if (s.material == PLANKS || s.material == BEAM) {
    // Twenty-eight winters: wet feet, moss, and rain stains under every ledge.
    float foot = smoothstep(46.0, 4.0, p.y - ground(p.xz).x + (mottle(p.xz * 0.06) - 0.5) * 50.0);
    float stain = smoothstep(0.42, 0.72, mottle(vec2((p.x + p.z) * 0.07, p.y * 0.008)));
    skin.color *= (1.0 - 0.5 * stain) * mix(1.0, 0.55, foot);
    skin.color = mix(skin.color, vec3(0.085, 0.115, 0.03) * (0.5 + skin.high), foot * 0.65 * smoothstep(0.4, 0.6, mottle(p.xy * 0.09 + p.z * 0.09)));
  }
  return air(lit(skin.color * mix(0.45, 1.0, skin.open), p, skin.normal) + skin.color * SUN * glimmer(p, skin.normal), p);
}`;

export const landscape = {
  vertex: /* glsl */ `
in vec3 aPoint, aNormal;
in float aRock;
out vec3 vPoint, vNormal;
out float vRock;
void main() {
  vPoint = aPoint; vNormal = aNormal; vRock = aRock;
  gl_Position = uViewProjection * vec4(aPoint, 1.0);
}`,
  fragment: /* glsl */ `
in vec3 vPoint, vNormal;
in float vRock;
void main() {
  if (uShadowPass) { oColor = vec4(1); return; }
  vec3 p = vPoint, n = normalize(vNormal);
  float up = smoothstep(0.55, 0.85, n.y);
  // Grass hangs over the edge of the rock, and moss climbs where it can hold on.
  float ragged = mottle(p.xz * 0.035 + p.y * 0.02) - 0.5;
  float rock = smoothstep(0.35, 0.65, vRock + ragged * 1.1 - up * 0.12);
  // Too steep for grass, whatever he painted on it.
  rock = max(rock, smoothstep(0.62, 0.42, n.y + ragged * 0.3));
  Skin skin;
  if (rock < 0.01) skin = meadow(p, n);
  else {
    skin = cliff(p, n);
    float hold = smoothstep(0.42, 0.75, skin.normal.y + ragged * 0.9) * smoothstep(0.25, 0.6, 1.1 - skin.high + ragged);
    skin.color = mix(skin.color, turf(p.xz) * (0.5 + 0.8 * skin.high), hold * 0.85);
    if (rock < 0.99) {
      Skin green = meadow(p, n);
      float edge = smoothstep(0.3, 0.7, rock + (skin.high - green.high) * 0.6);
      skin = Skin(mix(green.color, skin.color, edge), normalize(mix(green.normal, skin.normal, edge)), mix(green.open, skin.open, edge), 0.0);
    }
  }
  oColor = vec4(air(lit(skin.color * mix(0.35, 1.0, skin.open), p, skin.normal) + skin.color * SUN * glimmer(p, skin.normal), p), 1.0);
}`,
};
