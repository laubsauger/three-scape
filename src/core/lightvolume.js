// Bakes a coarse voxel light volume for the tank: how much of the open top each cell sees through foliage, and the
// colour of light bounced off its neighbours. This is what makes the inside of a plant bush dark and green.
import { DataUtils } from 'three/webgpu';
import { TANK, HALF } from '../config.js';
import { VOL, volumeTex } from './medium.js';

const cell = [TANK.w / VOL.x, TANK.h / VOL.y, TANK.d / VOL.z];
export function createOccupancy() {
  const n = VOL.x * VOL.y * VOL.z;
  const dens = new Float32Array(n), col = new Float32Array(n * 3);
  return {
    dens, col,
    /** Adds a soft ball of matter. `amount` is optical depth across one cell: 0.05 sparse leaves, 5 solid rock. */
    splat(x, y, z, r, amount, c = [0.1, 0.2, 0.05]) {
      const cx = (x + HALF.x) / cell[0], cy = y / cell[1], cz = (z + HALF.z) / cell[2];
      const rx = Math.max(r / cell[0], 0.5), ry = Math.max(r / cell[1], 0.5), rz = Math.max(r / cell[2], 0.5);
      for (let k = Math.max(0, Math.floor(cz - rz)); k <= Math.min(VOL.z - 1, cz + rz); k++)
        for (let j = Math.max(0, Math.floor(cy - ry)); j <= Math.min(VOL.y - 1, cy + ry); j++)
          for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(VOL.x - 1, cx + rx); i++) {
            const d = ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2 + ((k + 0.5 - cz) / rz) ** 2;
            if (d > 1) continue;
            const q = i + VOL.x * (j + VOL.y * k), a = amount * (1 - d * 0.5);
            const t = dens[q] + a;
            for (let e = 0; e < 3; e++) col[q * 3 + e] = (col[q * 3 + e] * dens[q] + c[e] * a) / t;
            dens[q] = t;
          }
    },
  };
}
const DIRS = [];
for (let i = 0; i < 26; i++) {
  const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]);
}
export function bakeLightVolume(occ) {
  const { x: X, y: Y, z: Z } = VOL, { dens, col } = occ, out = volumeTex.image.data;
  const vis = new Float32Array(X * Y * Z);
  const pass = (bounce) => {
    for (let k = 0, q = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++, q++) {
      let v = 0, wv = 0, r = 0, g = 0, b = 0;
      for (const [dx, dy, dz] of DIRS) {
        if (!bounce && dy <= 0) continue;
        let T = 1, x = i + 0.5, y = j + 0.5, z = k + 0.5, sky = 0;
        for (let s = 1; s < 22; s++) {
          const st = 0.7 + s * 0.12;
          x += dx * st; y += dy * st; z += dz * st;
          if (y >= Y) { sky = 1; break; }
          if (x < 0 || z < 0 || x >= X || z >= Z || y < 0) { sky = dy > 0 ? 0.35 : 0; break; }
          const c = (x | 0) + X * ((y | 0) + Y * (z | 0)), a = 1 - Math.exp(-dens[c] * st);
          if (bounce && a > 0) { const e = T * a * vis[c]; r += e * col[c * 3]; g += e * col[c * 3 + 1]; b += e * col[c * 3 + 2]; }
          T *= 1 - a;
          if (T < 0.02) break;
        }
        if (dy > 0) { v += T * sky * dy; wv += dy; }
      }
      if (!bounce) vis[q] = v / wv;
      else {
        const n = 3 / DIRS.length;
        out[q * 4] = DataUtils.toHalfFloat(r * n); out[q * 4 + 1] = DataUtils.toHalfFloat(g * n);
        out[q * 4 + 2] = DataUtils.toHalfFloat(b * n); out[q * 4 + 3] = DataUtils.toHalfFloat(vis[q]);
      }
    }
  };
  pass(false); pass(true);
  volumeTex.needsUpdate = true;
}
