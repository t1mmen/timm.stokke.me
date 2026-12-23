/** What light does here. Every shader of this look can call all of it. */
export const light = /* glsl */ `
precision highp sampler3D;
uniform sampler2D uLand;                        // The rounded, dug ground: height, and 1 where grass can grow.
uniform sampler3D uGlowR, uGlowG, uGlowB;       // Light from everywhere but the sun: how much, and from where.
uniform vec3 uGlowLow, uGlowScale;
uniform sampler2DArray uPaint, uRelief;         // What things are made of. See stuff.ts.

/** The sun's own colour. White paper in full sun is about this bright. */
const vec3 SUN = vec3(6.0, 3.85, 2.0);

vec2 landAt(vec2 xz) { return textureLod(uLand, (xz - uPlan.xy) * uPlan.zw, 0.0).rg; }
#define ground(xz) landAt(xz)

/** Light from the sky, and off every cliff and meadow the sun shines on. */
vec3 ambient(vec3 p, vec3 n) {
  vec3 at = (p + n * 16.0 - uGlowLow) * uGlowScale;
  vec4 r = textureLod(uGlowR, at, 0.0), g = textureLod(uGlowG, at, 0.0), b = textureLod(uGlowB, at, 0.0);
  vec3 all = vec3(r.x, g.x, b.x);
  vec3 light = max(all + vec3(dot(r.yzw, n), dot(g.yzw, n), dot(b.yzw, n)), all * 0.12);
  // Shade is blue. The eye insists on it, even next to a red cliff.
  return mix(light, dot(light, vec3(0.3, 0.6, 0.1)) * vec3(0.80, 1.0, 1.42), 0.42) * 1.12;
}

/** Clouds pass, and their shadows cross the valley. */
float passing(vec3 p) {
  vec2 at = p.xz - uSun.xz * (p.y / uSun.y);
  return 0.30 + 0.70 * smoothstep(0.53, 0.43, mottle(at * 0.0015 + uTime * vec2(0.0170, 0.0105) * uWind.z + vec2(3.1, 7.7)));
}

float dice(vec3 p) { return hash(p.xz * 7.13 + p.y * 3.71); }

#ifdef SMALL
const int LOOKS = 4, TAPS = 5;
const float STEPS = 7.0;
#else
const int LOOKS = 6, TAPS = 10;
const float STEPS = 11.0;
#endif
/**
 * Sharp where a thing meets its shadow, soft far away from it. The shadow map stands
 * still; shadows of high things sway because the place we look at does.
 */
float shade(vec3 p, vec3 n) {
  vec4 q = uSunMatrix * vec4(p + n * 2.5, 1.0);
  vec3 at = q.xyz * 0.5 + 0.5;
  if (any(greaterThan(abs(at - 0.5), vec3(0.499)))) return 1.0;
  vec3 unit = 0.5 * vec3(
    length(vec3(uSunMatrix[0].x, uSunMatrix[1].x, uSunMatrix[2].x)),
    length(vec3(uSunMatrix[0].y, uSunMatrix[1].y, uSunMatrix[2].y)),
    length(vec3(uSunMatrix[0].z, uSunMatrix[1].z, uSunMatrix[2].z)));
  float turn = dice(p) * 6.28318, found = 0.0, sum = 0.0;
  for (int i = 0; i < LOOKS; i++) {
    float a = turn + float(i) * 2.39996, r = sqrt((float(i) + 0.5) / float(LOOKS)) * 26.0;
    float deep = textureLod(uSunDepth, at.xy + vec2(cos(a), sin(a)) * r * unit.xy, 0.0).r;
    if (deep < at.z - 0.0012) { sum += (at.z - deep) / unit.z; found++; }
  }
  if (found < 0.5) return passing(p);
  float far = sum / found;
  vec2 sway = (vec2(drift(p.xz * 0.012 + uTime * 0.45), drift(p.zx * 0.012 - uTime * 0.38 + 7.0)) - 0.5) * uWind.z * min(far * 0.05, 13.0);
  float wide = clamp(far * 0.045, 1.4, 24.0);
  sum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float a = turn + float(i) * 2.39996, r = sqrt((float(i) + 0.5) / float(TAPS)) * wide;
    sum += textureLod(uSunMap, vec3(at.xy + (vec2(cos(a), sin(a)) * r + sway) * unit.xy, at.z - 0.0007 - r * 0.00004), 0.0);
  }
  return sum / float(TAPS) * passing(p);
}
#define sunlight(p, n) shade(p, n)

/** A painted thing in this light. */
vec3 lit(vec3 color, vec3 p, vec3 n) {
  float front = dot(n, uSun);
  return color * (ambient(p, n) + (front > 0.0 ? SUN * front * shade(p, n) : vec3(0)));
}

/** The same for leaves and grass, which also glow when the sun is behind them. */
vec3 leaf(vec3 color, vec3 p, vec3 n) {
  float front = dot(n, uSun), facing = max(dot(normalize(p - uEye), uSun), 0.0);
  vec3 through = color * vec3(1.10, 1.12, 0.42) * (0.38 + 0.75 * facing * facing * facing);
  return color * ambient(p, n) + SUN * shade(p, vec3(0, 1, 0)) * (color * max(front, 0.0) * 0.8 + through * max(0.45 - front * 0.55, 0.0));
}

/** How thick the haze is at a height. It lies in the valley like milk. */
float mist(float y) { return 0.000003 + 0.00034 * exp(-(y + 192.0) / 80.0); }

/** Haze between here and the eye. The last thing to do to any colour. */
vec3 air(vec3 color, vec3 p) {
  vec3 way = p - uEye;
  float far = length(way);
  vec3 d = way / max(far, 1.0);
  float rise = way.y / 80.0;
  float milk = 0.00030 * exp(-(uEye.y + 192.0) / 80.0) * (abs(rise) > 0.01 ? (1.0 - exp(-rise)) / rise : 1.0);
  float pass = exp(-far * (0.00004 + milk));
  vec3 tint = heaven(normalize(vec3(d.x, 0.10, d.z)));
  vec3 here = (min(p, uEye + d * 700.0) - uGlowLow) * uGlowScale;
  vec3 glow = vec3(textureLod(uGlowR, here, 0.0).x, textureLod(uGlowG, here, 0.0).x, textureLod(uGlowB, here, 0.0).x);
  return mix(mix(tint * 0.5, glow, 0.5) * vec3(0.98, 1.0, 1.05), color, pass);
}

/** The colour of the meadow at a place. Blades and the ground under them share it. */
vec3 turf(vec2 xz) {
  float broad = mottle(xz * 0.0052), close = drift(xz * 0.031 + 5.0);
  vec3 color = mix(vec3(0.060, 0.115, 0.018), vec3(0.165, 0.195, 0.035), broad * 0.8 + close * 0.3);
  // Dry patches where the sun has been all summer.
  return mix(color, vec3(0.30, 0.245, 0.085), smoothstep(0.50, 0.78, mottle(xz * 0.009 + 40.0)) * 0.5);
}
`;

/** The place seen from a point in space: what every neighbour looks like from there. */
export const glow = /* glsl */ `
uniform sampler2D uLid;      // Bottom and top of what hangs over the ground: roofs and crowns.
uniform float uSlice, uRays;
uniform vec3 uGlowCount;
layout(location = 1) out vec4 oGreen;
layout(location = 2) out vec4 oBlue;

bool inside(vec3 p) {
  if (p.y < landAt(p.xz).x) return true;
  vec2 lid = textureLod(uLid, (p.xz - uPlan.xy) * uPlan.zw, 0.0).rg;
  return p.y > lid.x && p.y < lid.y;
}
void main() {
  vec3 p = uGlowLow + vec3(gl_FragCoord.x, uSlice + 0.5, gl_FragCoord.y) / uGlowCount / uGlowScale;
  p.y = max(p.y, landAt(p.xz).x + 9.0);
  vec4 red = vec4(0), green = vec4(0), blue = vec4(0);
  float turn = hash(gl_FragCoord.xy + uSlice * 13.0) * 6.28318;
  for (float i = 0.5; i < uRays; i++) {
    float y = 1.0 - 2.0 * i / uRays, a = i * 2.39996 + turn;
    vec3 d = vec3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y));
    float far = 6.0, step_ = 9.0;
    bool hit = false;
    vec3 q = p;
    for (int k = 0; k < 26 && !hit; k++) {
      q = p + d * far;
      if (q.y > 340.0) break;
      hit = inside(q);
      far += step_;
      step_ *= 1.17;
    }
    vec3 seen = heaven(d);
    if (hit) {
      const float E = 14.0;
      vec3 n = normalize(vec3(landAt(q.xz - vec2(E, 0)).x - landAt(q.xz + vec2(E, 0)).x, 2.0 * E, landAt(q.xz - vec2(0, E)).x - landAt(q.xz + vec2(0, E)).x));
      vec3 color = mix(vec3(0.42, 0.35, 0.27), vec3(0.13, 0.17, 0.05), smoothstep(0.5, 0.85, n.y));
      vec3 o = vec3(q.x, max(q.y, min(landAt(q.xz).x, q.y + 30.0)), q.z) + n * 14.0;
      float sun = max(dot(n, uSun), 0.0);
      step_ = 14.0; far = 8.0;
      for (int k = 0; k < 18 && sun > 0.0; k++) {
        vec3 s = o + uSun * far;
        if (s.y > 340.0) break;
        if (inside(s)) sun = 0.0;
        far += step_;
        step_ *= 1.14;
      }
      seen = color * (SUN * sun + ambient(o, n));
    }
    vec4 basis = vec4(1.0, d * 2.0) / uRays;
    red += seen.r * basis; green += seen.g * basis; blue += seen.b * basis;
  }
  oColor = red; oGreen = green; oBlue = blue;
}`;

/** The sun in the haze: shafts between the rocks, and long shadows in the air. */
export const shafts = {
  vertex: /* glsl */ `
in vec2 aCorner;
void main() { gl_Position = vec4(aCorner, 0.0, 1.0); }`,
  fragment: /* glsl */ `
void main() {
  vec3 end = worldAt(gl_FragCoord.xy * uSize.zw);
  vec3 way = end - uEye;
  float far = min(length(way), 2000.0), toSun = dot(normalize(way), uSun);
  way = normalize(way);
  // More steps nearby, where a shaft is wide on the screen.
  float roll = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0;
  for (float i = 0.0; i < STEPS; i++) {
    float t = (i + roll) / STEPS;
    vec3 p = uEye + way * far * t * t;
    vec3 at = (uSunMatrix * vec4(p, 1.0)).xyz * 0.5 + 0.5;
    float drift = 0.7 + 0.6 * drift(p.xz * 0.006 + uTime * vec2(0.05, 0.03));
    sum += textureLod(uSunMap, vec3(at.xy, at.z - 0.001), 0.0) * passing(p) * mist(p.y) * drift * t;
  }
  sum *= 2.0 * far / STEPS;
  float g = 0.62, phase = 0.05 + 0.46 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * toSun, 1.5);
  oColor = vec4(SUN * phase * sum * 0.75, 1.0);
}`,
};
