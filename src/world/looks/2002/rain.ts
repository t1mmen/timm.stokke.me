import type { Kit, Layer } from '../../look';

/** A box of rain that travels with the eye. Under a roof it stays dry. */
export function rain({ calm, small }: Kit): Layer {
  const many = small ? 700 : 2200;
  const drops = Float32Array.from({ length: many * 3 }, () => Math.random());
  return {
    kind: 'glass',
    blend: 'add',
    both: true,
    mode: 'strip',
    attributes: {
      aCorner: { data: new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), size: 2 },
      aDrop: { data: drops, size: 3, each: 1 },
    },
    vertex: /* glsl */ `
in vec2 aCorner;
in vec3 aDrop;
out float vBright;
out vec2 vUv;
const vec3 BOX = vec3(700, 420, 700);
void main() {
  vec3 fall = vec3(uWind.x * 90.0, -${calm ? '320.0' : '900.0'} - 260.0 * aDrop.x, uWind.y * 90.0);
  vec3 at = mod(aDrop * BOX + fall * uTime - uEye, BOX) - BOX * 0.5 + uEye;
  vec3 along = normalize(fall), to = at - uEye;
  vec3 side = normalize(cross(along, to));
  float far = length(to);
  // Never thinner than a pixel, only fainter.
  float wide = max(0.13, far * uSize.w * 0.62);
  vUv = aCorner;
  vBright = 0.2 / wide * smoothstep(350.0, 150.0, far) * smoothstep(30.0, 110.0, far) * step(0.5, sunlight(at, vec3(0, 1, 0)));
  vBright *= 0.35 + 1.5 * torch(at);
  gl_Position = uViewProjection * vec4(at + side * aCorner.x * wide - along * aCorner.y * 24.0, 1.0);
}`,
    fragment: /* glsl */ `
in float vBright;
in vec2 vUv;
void main() { oColor = vec4(mix(vec3(0.55, 0.60, 0.62), LAMP, 0.35), vBright * (1.0 - vUv.y) * 0.75); }`,
  };
}
