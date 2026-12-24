/** The last word: glow, film and colour. */
export const grade = /* glsl */ `
/** A blurred copy of the picture, without the blocks that small copies show. */
vec3 blurred(vec2 uv, float level) {
  vec2 e = uSize.zw * exp2(level) * 0.5;
  return (textureLod(uScene, uv + e * vec2(0.5, 1.0), level).rgb + textureLod(uScene, uv + e * vec2(-1.0, 0.5), level).rgb
    + textureLod(uScene, uv + e * vec2(-0.5, -1.0), level).rgb + textureLod(uScene, uv + e * vec2(1.0, -0.5), level).rgb) * 0.25;
}
/** AgX by Troy Sobotka, in the short form by Benjamin Wrensch. Keeps bright gold golden. */
vec3 film(vec3 x) {
  x = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * x;
  x = clamp((log2(max(x, 1e-6)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 a = x * x, b = a * a;
  x = 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232;
  // Deeper shadows, richer colour, but bright things lose some, as they do on film.
  x = pow(max(x, 0.0), vec3(1.42, 1.42, 1.44));
  float grey = dot(x, vec3(0.2126, 0.7152, 0.0722));
  x = grey + (x - grey) * mix(1.36, 1.08, smoothstep(0.30, 0.80, grey));
  return mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * x;
}
/**
 * A brush: every spot takes the colour of the calmest of the four patches around it.
 * Edges stay, noise goes, and small things melt into strokes.
 */
vec3 stroke(vec2 uv) {
  vec3 best = texture(uScene, uv).rgb;
  vec4 sum = vec4(0);
  for (int k = 0; k < 4; k++) {
    vec2 side = vec2(k & 1, k >> 1) * 2.0 - 1.0;
    vec3 mean = best, square = best * best;
    for (int i = 0; i < 4; i++) {
      vec2 o = i == 0 ? vec2(1.3, 0.2) : i == 1 ? vec2(0.2, 1.3) : i == 2 ? vec2(2.4, 1.1) : vec2(1.1, 2.4);
      vec3 c = textureLod(uScene, uv + o * side * uSize.zw * 1.15, 0.0).rgb;
      mean += c; square += c * c;
    }
    mean /= 5.0; square = abs(square / 5.0 - mean * mean);
    float calm = 1.0 / (1e-5 + pow(dot(square, vec3(1)) / (0.02 + dot(mean, mean)), 2.0) * 400.0);
    sum += vec4(mean, 1.0) * calm;
  }
  return mix(best, sum.rgb / sum.a, 0.85);
}
vec3 finish(vec2 uv, vec2 pixel) {
  vec3 x = stroke(uv);
  vec3 halo = blurred(uv, 3.0) * 0.35 + blurred(uv, 4.6) * 0.35 + blurred(uv, 6.2) * 0.3;
  x = mix(x, halo * vec3(1.12, 1.0, 0.88), 0.11);
  vec2 off = uv - 0.5;
  x *= 1.0 - dot(off, off) * 0.55;
  float whole = dot(x, vec3(0.25, 0.65, 0.1));
  x = film(max(whole + (x - whole) * 1.14, 0.0) * 1.25);
  // Shadows lean blue, lights lean gold.
  float grey = dot(x, vec3(0.3, 0.6, 0.1));
  x += mix(vec3(-0.006, 0.003, 0.020), vec3(0.042, 0.006, -0.072), smoothstep(0.15, 0.85, grey));
  float grain = hash(pixel + fract(uTime) * 61.0) + hash(pixel * 1.3 + 7.0) - 1.0;
  return clamp(x, 0.0, 1.0) + grain * 0.014 * (1.0 - 0.6 * grey);
}`;
