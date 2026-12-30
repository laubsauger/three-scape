// Where things stand on the ground of the far sea: the open sand that runs through the great arch, and the meadow either side of it.
import { noise3 } from '../core/noise.js';
/** Distance in units to the edge of the open sand, negative on it. */
export const gladeOf = (layout) => { const P = layout.glade.map((p) => p.map((v) => v / 10)); const nest = (layout.breathers ?? []).map((p) => p.map((v) => v / 10)); return (x, z) => {
  let best = 1e9; for (const [a, b, r] of nest) if (Math.hypot(x - a, z - b) < r * 1.15) return -0.05; // a breather keeps its place clear
  for (let i = 0; i < P.length - 1; i++) { const [a, b, r] = P[i], [c, d, s] = P[i + 1], dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - a - dx * t, z - b - dz * t) - (r + (s - r) * t)); }
  return best + (noise3(x * 0.7, z * 0.9, 4) - 0.5) * 0.9 + (noise3(x * 2.1, z * 2.3, 9) - 0.5) * 0.35;
}; };
