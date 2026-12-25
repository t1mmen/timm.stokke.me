/** The corners of a cube from −1 to 1, four for each side, which way each side faces, and its triangles. */
export function cube() {
  const corners: number[][] = [];
  const sides: number[][] = [];
  const index: number[] = [];
  for (let side = 0; side < 6; side++) {
    const axis = side >> 1;
    const out = side & 1 ? 1 : -1;
    const first = corners.length;
    for (let k = 0; k < 4; k++) {
      const spot = [0, 0, 0];
      spot[axis] = out;
      spot[(axis + 1) % 3] = (k & 1 ? 1 : -1) * out;
      spot[(axis + 2) % 3] = k & 2 ? 1 : -1;
      corners.push(spot);
      sides.push([0, 1, 2].map(n => (n === axis ? out : 0)));
    }
    index.push(first, first + 1, first + 3, first, first + 3, first + 2);
  }
  return { corners, sides, index };
}
