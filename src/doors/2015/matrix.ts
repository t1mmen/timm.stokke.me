/** Just enough matrices, written into arrays that already exist. Columns first, axes as in CSS. */
export type Mat = Float32Array;
export const mat = (): Mat => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

const spare = mat();
export function times(out: Mat, a: Mat, b: Mat) {
  for (let c = 0; c < 16; c += 4)
    for (let r = 0; r < 4; r++)
      spare[c + r] = a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3];
  out.set(spare);
  return out;
}
export function identity(out: Mat) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}
export function shift(m: Mat, x: number, y: number, z: number) {
  for (let r = 0; r < 4; r++) m[12 + r] += m[r] * x + m[4 + r] * y + m[8 + r] * z;
  return m;
}
export function grow(m: Mat, x: number, y = x) {
  for (let r = 0; r < 4; r++) {
    m[r] *= x;
    m[4 + r] *= y;
  }
  return m;
}
/** Turn round x, y or z, in degrees, the way CSS does. */
export function turn(m: Mat, axis: 0 | 1 | 2, degrees: number) {
  if (!degrees) return m;
  const c = Math.cos((degrees * Math.PI) / 180);
  const s = Math.sin((degrees * Math.PI) / 180);
  const a = ((axis + 1) % 3) * 4;
  const b = ((axis + 2) % 3) * 4;
  for (let r = 0; r < 4; r++) {
    const p = m[a + r];
    const q = m[b + r];
    m[a + r] = p * c + q * s;
    m[b + r] = q * c - p * s;
  }
  return m;
}
export function blend(out: Mat, a: Mat, b: Mat, t: number) {
  for (let i = 0; i < 16; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}
