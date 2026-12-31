// A back made of links. The nose goes where the animal means to go; every link behind is drawn along by the one before it, as a rope would be, but none bends further
// than its joint allows, and a back at rest straightens. The swimming stroke is laid on top, so what one sees is path, bend and stroke together.
import { LINE } from './cloth.js';

const hyp = Math.hypot, ease = (r, dt) => 1 - Math.exp(-r * dt);
export function createSpine(nose, d, seg) {
  const C = new Float32Array(LINE * 3), K = new Float32Array(LINE * 3), Up = new Float32Array(LINE * 3), R = new Float32Array(LINE); for (let k = 0; k < LINE; k++) for (let i = 0; i < 3; i++) C[k * 3 + i] = nose[i] - d[i] * seg * k;
  return {
    C, K, Up,
    /** Everything moves aside together. */
    shove(x, y, z) { for (let k = 0; k < LINE * 3; k += 3) { C[k] += x; C[k + 1] += y; C[k + 2] += z; } },
    /** nose, the way it points, length of a link, joint(k): the furthest bend, relax: how fast it straightens. */
    draw(nose, d, seg, joint, relax, dt) {
      let px = -d[0], py = -d[1], pz = -d[2]; C[0] = nose[0]; C[1] = nose[1]; C[2] = nose[2]; const f = ease(relax, dt);
      for (let k = 1; k < LINE; k++) {
        const a = k * 3; let x = C[a] - C[a - 3], y = C[a + 1] - C[a - 2], z = C[a + 2] - C[a - 1], l = hyp(x, y, z) || 1; x = x / l + (px - x / l) * f; y = y / l + (py - y / l) * f; z = z / l + (pz - z / l) * f; l = hyp(x, y, z) || 1; x /= l; y /= l; z /= l;
        const c = Math.min(1, Math.max(-1, x * px + y * py + z * pz)), most = joint(k), ang = Math.acos(c); if (ang > most) { const s = Math.sin(ang) || 1e-6, u = Math.sin(ang - most) / s, v = Math.sin(most) / s; x = px * u + x * v; y = py * u + y * v; z = pz * u + z * v; }
        C[a] = C[a - 3] + x * seg; C[a + 1] = C[a - 2] + y * seg; C[a + 2] = C[a - 1] + z * seg; px = x; py = y; pz = z;
      }
    },
    /** Which way is up along it (the roll runs back from the head), then the stroke: wave(k) lifts a link out of the line. floor(x, z): it lies on nothing lower. */
    lay(roll, follow, wave, dt, floor) {
      R[0] = roll; const f = ease(follow, dt); for (let k = 1; k < LINE; k++) R[k] += (R[k - 1] - R[k]) * f;
      for (let k = 0; k < LINE; k++) {
        const a = Math.max(0, k - 1) * 3, b = Math.min(LINE - 1, k + 1) * 3, i = k * 3; let x = C[a] - C[b], y = C[a + 1] - C[b + 1], z = C[a + 2] - C[b + 2], l = hyp(x, y, z) || 1; x /= l; y /= l; z /= l;
        const h = hyp(x, z) || 1e-6, sx = -z / h, sz = x / h, ux = -sz * y, uy = sz * x - sx * z, uz = sx * y, c = Math.cos(R[k]), n = Math.sin(R[k]), w = wave(k); Up[i] = ux * c + sx * n; Up[i + 1] = uy * c; Up[i + 2] = uz * c + sz * n;
        K[i] = C[i] + Up[i] * w; K[i + 1] = C[i + 1] + Up[i + 1] * w; K[i + 2] = C[i + 2] + Up[i + 2] * w; if (floor) K[i + 1] = Math.max(K[i + 1], floor(K[i], K[i + 2]));
      }
    },
  };
}
