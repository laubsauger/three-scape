// Which of many shapes can be the nearest one at a point. Space is cut into small cubes; each keeps, from its first use on, the shapes that
// could be nearest anywhere inside it, so the answer is the same as asking all of them, only much sooner.
// dist(shape, x, y, z) is its distance, steep(shape) how fast that can change per unit of way. Shapes further than `limit` are left out.
const CELL = 0.5, NX = 56, NY = 32, NZ = 24, X0 = -14, Y0 = -2, Z0 = -6, HALF_DIAGONAL = (CELL * Math.sqrt(3)) / 2 + 1e-6;
export function createNear(shapes, dist, steep, limit = Infinity) {
  const cells = new Array(NX * NY * NZ), slack = shapes.map((s) => steep(s) * HALF_DIAGONAL);
  return (x, y, z) => {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((y - Y0) / CELL), k = Math.floor((z - Z0) / CELL);
    if (!(i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ)) return shapes;
    const c = i + NX * (j + NY * k); if (cells[c]) return cells[c];
    const d = shapes.map((s) => dist(s, X0 + (i + 0.5) * CELL, Y0 + (j + 0.5) * CELL, Z0 + (k + 0.5) * CELL));
    let most = limit; for (let n = 0; n < d.length; n++) most = Math.min(most, d[n] + slack[n]);
    return (cells[c] = shapes.filter((_, n) => d[n] - slack[n] <= most));
  };
}
/** Steepness of the distance to a capsule [a, b] whose ends [x, y, z, r] differ in thickness. */
export const taper = ([a, b]) => 1 + Math.abs(b[3] - a[3]) / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-9);
