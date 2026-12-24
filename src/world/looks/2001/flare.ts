import type { Layer } from '../../look';

/**
 * The lens flare of 2001, all of it. One triangle over the picture; its corners ask the
 * sun's shadow map whether the eye is in the light, and stay away when it is not.
 */
export const flare: Layer = {
  kind: 'glass',
  attributes: { aCorner: { data: new Int8Array([-1, -1, 3, -1, -1, 3]), size: 2 } },
  vertex: /* glsl */ `
in vec2 aCorner;
out vec2 vHere;
flat out vec2 vSun;
flat out float vPower;
void main() {
  vec4 spot = uViewProjection * vec4(uEye + uSun * 1000.0, 1.0);
  vec2 at = spot.xy / spot.w, shape = vec2(uSize.x * uSize.w, 1.0);
  float seen = 0.0;
  // A few places around the eye, so it fades instead of blinking.
  for (int i = 0; i < 12; i++) {
    float turn = float(i) * 2.4;
    seen += sunlight(uEye + (2.0 + float(i)) * vec3(sin(turn), cos(turn * 1.7), cos(turn)), vec3(0));
  }
  vPower = seen / 12.0 * smoothstep(1.35, 0.85, abs(at.x)) * smoothstep(1.6, 1.0, abs(at.y));
  vSun = at * shape;
  vHere = aCorner * shape;
  gl_Position = spot.w > 0.0 && vPower > 0.01 ? vec4(aCorner, 0.0, 1.0) : vec4(0, 0, 2, 1);
}`,
  fragment: /* glsl */ `
in vec2 vHere;
flat in vec2 vSun;
flat in float vPower;
float ring(float far, float at, float wide) { return smoothstep(wide, 0.0, abs(far - at)); }
void main() {
  vec3 color = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb;
  vec2 to = vHere - vSun;
  float far = length(to), turn = atan(to.y, to.x);
  vec3 flare = vec3(1.0, 0.97, 0.90) * 0.045 / (far * far * 6.0 + 0.045);
  float rays = pow(abs(sin(turn * 4.0 + 0.4)), 60.0) + 0.6 * pow(abs(sin(turn * 7.0 + 1.3)), 90.0);
  flare += rays * exp(-far * 2.6) * vec3(0.8, 0.95, 1.0) * 0.8;
  flare += exp(-abs(to.y) * 42.0 - abs(to.x) * 0.9) * vec3(0.25, 0.65, 1.0) * 0.9;
  flare += ring(far, 0.62, 0.045) * vec3(0.09, 0.165, 0.27) + ring(far, 0.655, 0.03) * vec3(0.2, 0.09, 0.045);

  // How far along the line through the middle, how big, how strong.
  const vec3 ghosts[7] = vec3[](
    vec3(0.55, 0.055, 0.5), vec3(0.30, 0.03, 0.6), vec3(-0.18, 0.11, 0.32), vec3(-0.42, 0.045, 0.7),
    vec3(-0.70, 0.17, 0.34), vec3(-0.95, 0.07, 0.45), vec3(-1.35, 0.30, 0.26)
  );
  const vec3 dyes[7] = vec3[](
    vec3(0.1, 0.6, 1.0), vec3(1.0, 0.5, 0.1), vec3(0.1, 0.8, 0.6), vec3(0.2, 0.5, 1.0),
    vec3(0.9, 0.3, 0.5), vec3(0.1, 0.7, 1.0), vec3(0.4, 0.4, 1.0)
  );
  for (int i = 0; i < 7; i++) {
    vec3 ghost = ghosts[i];
    float off = length(vHere - vSun * ghost.x);
    float disc = smoothstep(ghost.y, ghost.y - 0.012, off) * (0.35 + 0.65 * smoothstep(0.0, ghost.y, off));
    // In a white room a ghost has to take light away to be seen at all.
    color = mix(color, color * mix(vec3(1), dyes[i], 0.75) + dyes[i] * 0.16, disc * ghost.z * vPower);
  }
  oColor = vec4(color + flare * vPower, 1.0);
}`,
};
