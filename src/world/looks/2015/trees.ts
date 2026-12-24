import type { Kit, Layer } from '../../look';

type Point = [number, number, number];
const jitter = (i: number) => (Math.sin(i * 127.1 + 3) * 43758.5453) % 1;

/** An egg of eighty flat faces, knocked about a little. */
function ball() {
  const g = (1 + Math.sqrt(5)) / 2;
  const base: Point[] = [];
  for (const [a, b] of [[1, g], [-1, g], [1, -g], [-1, -g]]) base.push([a, b, 0], [0, a, b], [b, 0, a]); // prettier-ignore
  const size = Math.hypot(1, g);
  const points = base.map(p => p.map(n => n / size) as Point);
  const known = new Map<string, Point>();
  const middle = (a: Point, b: Point) => {
    const key = [a, b].map(p => p.map(n => n.toFixed(3)).join()).sort().join('|'); // prettier-ignore
    const made = known.get(key);
    if (made) return made;
    const m = a.map((n, k) => n + b[k]) as Point;
    const out = (0.94 + 0.16 * jitter(known.size + 1)) / Math.hypot(...m);
    known.set(key, m.map(n => n * out) as Point);
    return known.get(key)!;
  };
  const faces: Point[] = [];
  const near = (a: Point, b: Point) => Math.hypot(...a.map((n, k) => n - b[k])) < 1.1;
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++) {
        const [a, b, c] = [points[i], points[j], points[k]];
        if (!near(a, b) || !near(b, c) || !near(a, c)) continue;
        const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
        faces.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
      }
  return faces;
}

/** Three hats on top of each other. */
function fir() {
  const faces: Point[] = [];
  const sides = 7;
  for (const [low, high, wide] of [
    [-1.1, 0.35, 1.05],
    [-0.35, 1.0, 0.82],
    [0.4, 1.75, 0.56],
  ])
    // prettier-ignore
    for (let i = 0; i < sides; i++) {
      const at = (n: number): Point => {
        const turn = (n / sides) * Math.PI * 2 + low;
        return [Math.cos(turn) * wide, low + 0.12 * jitter((n % sides) + low * 9), Math.sin(turn) * wide];
      }; // prettier-ignore
      faces.push([0, high, 0], at(i), at(i + 1), [0, low + 0.15, 0], at(i + 1), at(i));
    }
  return faces;
}

export function trees({ map }: Kit, fragment: string): Layer[] {
  return [ball(), fir()].map((points, kind) => {
    const normals: number[] = [];
    for (let i = 0; i < points.length; i += 3) {
      const [a, b, c] = points.slice(i, i + 3);
      const [u, v] = [b.map((n, k) => n - a[k]), c.map((n, k) => n - a[k])];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const middle = a.map((p, k) => p + b[k] + c[k]);
      const out = kind ? 1 : Math.sign(n[0] * middle[0] + n[1] * middle[1] + n[2] * middle[2]);
      const size = (kind ? (n[1] < 0 && b[1] < a[1] ? -1 : 1) : out) / Math.hypot(...n);
      for (let k = 0; k < 3; k++) normals.push(...n.map(m => m * size));
    }
    return {
      attributes: {
        aCorner: { data: new Float32Array(points.flat()), size: 3 },
        aFace: { data: new Float32Array(normals), size: 3 },
        aTree: {
          data: new Float32Array(
            map.trees
              .filter((_, i) => (i % 3 === 2) === Boolean(kind))
              .flatMap(({ x, z, crown, radius }) => [x, (crown[0] + crown[1]) / 2, z, radius])
          ),
          size: 4,
          each: 1,
        },
      },
      both: true,
      casts: true,
      vertex: /* glsl */ `
in vec3 aCorner, aFace;
in vec4 aTree;
out vec3 vAt;
flat out vec3 vFace;
flat out float vDye;
void main() {
  float turn = hash(aTree.xz) * 6.28;
  mat3 spin = mat3(cos(turn), 0, sin(turn), 0, 1, 0, -sin(turn), 0, cos(turn));
  vFace = spin * aFace;
  vDye = hash(aTree.zx + 4.0);
  vAt = aTree.xyz + vec3(0, 10, 0) + spin * aCorner * aTree.w * 1.35;
  gl_Position = uViewProjection * vec4(vAt, 1.0);
}`,
      fragment: `in vec3 vAt;\nflat in vec3 vFace;\nflat in float vDye;\nconst int KIND = ${kind};\n${fragment}`,
    };
  });
}
