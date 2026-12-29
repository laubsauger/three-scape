// The tank as coarse voxels of matter, and the light volumes baked from them (see lightbake.js).
import { TANK, HALF, WATER_Y, LAMPS } from '../config.js';
import { VOL, volumeTex, lampVolumeTex } from './medium.js';
import { U } from './env.js';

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
/** Runs in a worker, so the opening keeps moving meanwhile. */
export function bakeLightVolume(occ) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./lightbake.js', import.meta.url), { type: 'module' });
    w.onerror = (e) => { w.terminate(); reject(new Error(`light bake: ${e.message}`)); };
    w.onmessage = ({ data }) => {
      volumeTex.image.data.set(data.sky); volumeTex.needsUpdate = true;
      lampVolumeTex.image.data.set(data.lamp); lampVolumeTex.needsUpdate = true;
      w.terminate(); resolve();
    };
    w.postMessage({ dens: occ.dens, col: occ.col, VOL, cell, half: [HALF.x, HALF.z], waterY: WATER_Y, lamps: LAMPS, absorb: U.absorb.value.toArray() });
  });
}
