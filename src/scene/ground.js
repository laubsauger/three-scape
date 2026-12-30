// Ground height fields shared by terrain meshes, planting, collision and camera. All in world units.
import { fbm3 } from '../core/noise.js';
import { HALF } from '../config.js';

const inPoly = (x, z, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
};
const cubic = (xs, ys, x) => { // monotone cubic
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 0; while (x > xs[i + 1]) i++;
  const d = (k) => (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]);
  const m = (k) => { if (k === 0) return d(0); if (k === n - 1) return d(n - 2); const a = d(k - 1), b = d(k); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m(i + 1);
};

/** How far the bank stands back from the rear and left panes. The rear is seen through glass, so it is a small landscape of its own. */
export function createHollow(layout, land) {
  const cm = (p) => p.map((v) => v / 10), list = layout.back.hollows.map(cm);
  /** x, z on the pane (z = -4.5 behind, x = -12 on the left), y the height. */
  return (x, y, z) => {
    const left = x < -HALF.x + 0.05, u = left ? z : x, top = land(x, z);
    let d = 0.1 + 0.55 * Math.max(0, fbm3(u * 0.55 + (left ? 31 : 0), y * 0.8, 3, 4) + 0.12) + 0.09 * fbm3(u * 2.3, y * 2.9, 7, 3);
    for (const [hx, hy, hz, ru, rv, depth] of list) {
      if (left !== hx < -11.95) continue;
      const w = 0.22 * fbm3(u * 1.4, y * 1.4, 11, 3), q = ((u - (left ? hz : hx)) / ru) ** 2 + ((y - hy + (u - (left ? hz : hx)) * (left ? 0 : 0.21)) / rv) ** 2 + w;
      if (q < 1) d += depth * Math.sqrt(1 - q);
    }
    if (!left) d += 0.75 * ramp(-4.7, -3.7, x); // the edge towards the water steps back behind its stones
    else d += 0.5 * ramp(0.0, 0.8, z);
    // Below the bed the soil runs on against the glass, so the step dies out towards the open water.
    d *= 1 - (left ? ramp(1.9, 1.3, y) * ramp(-0.7, 0.9, z) : ramp(2.7, 2.1, y) * ramp(-5.2, -3.3, x));
    const corner = left ? z + HALF.z : x + HALF.x; // both faces meet on the glass at the corner
    return Math.max(0.015, Math.min(1.5, d) * ramp(0, 0.45, top - 0.1 - y) * ramp(0.1, 1.5, y) * ramp(0.05, 0.9, corner));
  };
}
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createGround(layout) {
  const zs = [...layout.bed.z].reverse(), rows = [...layout.bed.y].reverse();
  const scale = (P) => P.map((p) => p.map((v) => v / 10));
  const landPoly = scale(layout.land.poly), landPts = scale(layout.land.points), runs = [layout.path, layout.clearing].map(scale), cave = layout.cave.p.map((v) => v / 10), rise = layout.cave.rise / 10;
  const zones = Object.fromEntries(Object.entries(layout.zones).map(([k, v]) => [k, scale(v)]));

  /** Signed distance-like value to the sand path edge: negative inside. */
  const pathEdge = (x, z) => {
    let best = 1e9;
    for (const P of runs) for (let i = 0; i < P.length - 1; i++) {
      const [d, t] = segDist(x, z, P[i], P[i + 1]);
      best = Math.min(best, d - (P[i][2] * (1 - t) + P[i + 1][2] * t));
    }
    return best + fbm3(x * 0.9, 3.1, z * 0.9, 4) * 0.55;
  };
  const creeks = (layout.creeks ?? []).map(scale); // runnels the ebb has cut into flat mud: [x, z, half width, depth], in centimetres
  const cut = (x, z) => {
    const u = x + 0.5 * fbm3(x * 0.8, 21, z * 0.8, 3), v = z + 0.5 * fbm3(x * 0.8, 27, z * 0.8, 3); let y = 0;
    for (const P of creeks) for (let i = 0; i < P.length - 1; i++) { const [d, t] = segDist(u, v, P[i], P[i + 1]), w = P[i][2] * (1 - t) + P[i + 1][2] * t, h = P[i][3] * (1 - t) + P[i + 1][3] * t; y = Math.max(y, h * ramp(1.9, 0.35, d / w)); }
    return y;
  };
  const bed = (x, z) => {
    const c = x * 10, w = z * 10;
    const base = cubic(zs, rows.map((r) => cubic(layout.bed.x, r, c)), w) / 10;
    const e = pathEdge(x, z);
    const sand = Math.max(0, Math.min(1, -e / 0.5));
    const soilN = fbm3(x * 0.55, 0, z * 0.55, 4) * 0.13 + fbm3(x * 2.4, 5, z * 2.4, 3) * 0.035;
    const sandN = fbm3(x * 0.4, 9, z * 0.4, 3) * 0.045 + Math.sin((z * 1.0 + fbm3(x * 0.5, 2, z * 0.5, 3) * 1.2 + x * 0.25) * 9) * 0.008 * Math.max(0, Math.min(1, (z - 0.5) / 2));
    const heap = Math.max(0, Math.min(1, (-e - 0.3) / 1.2)); // towards the middle of the path the sand lies deeper, so that there is something to dig in
    const dug = 0.16 * Math.exp(-((x - cave[0]) ** 2 + (z - cave[1]) ** 2) / 0.45); // the floor of the cave is fanned out
    const terrace = rise * Math.exp(-((((x - cave[0] - 0.1) ** 2 + (z - cave[1] - 0.5) ** 2) / 1.5) ** 1.5)); // the bay climbs to it, so that it shows over the carpet
    return base - cut(x, z) - dug + terrace + soilN * (1 - sand) + (sandN - 0.075) * sand + 0.15 * heap * heap * (3 - 2 * heap);
  };
  const isLand = (x, z) => inPoly(x, z, landPoly);
  const landEdge = (x, z) => { // distance inside the land outline, ignoring sides that touch glass
    let d = 1e9;
    for (let i = 1; i < landPoly.length - 1; i++) d = Math.min(d, segDist(x, z, landPoly[i], landPoly[i + 1])[0]);
    return isLand(x, z) ? d : -d;
  };
  const land = (x, z) => {
    let a = 0, b = 0;
    for (const [px, pz, py] of landPts) { const w = 1 / (((x - px) ** 2 + (z - pz) ** 2) ** 1.4 + 0.02); a += w * py; b += w; }
    return a / b + fbm3(x * 0.7, 4, z * 0.7, 4) * 0.22;
  };
  return {
    bed, land, isLand, landEdge, pathEdge, zones, inZone: (name, x, z) => inPoly(x, z, zones[name]),
    normal(fn, x, z, e = 0.06) {
      const a = fn(x - e, z) - fn(x + e, z), b = fn(x, z - e) - fn(x, z + e), l = Math.hypot(a, 2 * e, b);
      return [a / l, (2 * e) / l, b / l];
    },
    inside: (x, z, m = 0.05) => Math.abs(x) < HALF.x - m && Math.abs(z) < HALF.z - m,
  };
}
