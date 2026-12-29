// Global illumination for the still parts of the tank, baked in a worker from the voxels of matter. Two volumes come out:
// sky: how much of the open top each cell sees through foliage (a) and sky light bounced off its neighbours (rgb);
// lamp: lamp light after one and two bounces (rgb). That is what makes a bush dark and green inside, lays the warmth of
// the sand on the wood above it, and lights the back of a cave.
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = (v) => {
  f32[0] = v; const x = u32[0], e = ((x >> 23) & 255) - 112;
  return e <= 0 ? 0 : e >= 31 ? 0x7bff : (e << 10) | ((x >> 13) & 1023);
};
const N = 32, DIRS = [];
for (let i = 0; i < N; i++) {
  const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]);
}

onmessage = ({ data: { dens, col, VOL, cell, half: H, waterY, lamps, absorb } }) => {
  const { x: X, y: Y, z: Z } = VOL, n = X * Y * Z;
  // Direct light: what each lamp sends into every cell.
  const E = new Float32Array(n * 3);
  lamps.x.forEach((lx, li) => {
    const L = [(lx + H[0]) / cell[0], lamps.y / cell[1], ((lamps.zs?.[li] ?? lamps.z) + H[1]) / cell[2]];
    for (let k = 0, q = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++, q++) {
      let x = i + 0.5, y = j + 0.5, z = k + 0.5;
      const wx = (L[0] - x) * cell[0], wy = (L[1] - y) * cell[1], wz = (L[2] - z) * cell[2], d2 = wx * wx + wy * wy + wz * wz, cos = wy / Math.sqrt(d2);
      const steps = Math.ceil((Y - y) / 0.9), sy = (Y - y) / steps, sx = ((L[0] - x) / (L[1] - y)) * sy, sz = ((L[2] - z) / (L[1] - y)) * sy;
      let tau = dens[q] * 0.5;
      for (let s = 0; s < steps && tau < 6; s++) {
        x += sx; y += sy; z += sz;
        if (x < 0 || z < 0 || x >= X || z >= Z || y >= Y) break;
        tau += dens[(x | 0) + X * ((y | 0) + Y * (z | 0))] * sy;
      }
      let shape = cos ** 1.6;
      if (lamps.aim) { const A = lamps.aim[li], ax = A[0] - lx, ay = A[1] - lamps.y, az = A[2] - lamps.zs[li], c = -(wx * ax + wy * ay + wz * az) / Math.sqrt(d2 * (ax * ax + ay * ay + az * az)), [ci, co] = lamps.cone[li], t = Math.min(1, Math.max(0, (c - co) / (ci - co))); shape = t * t * (3 - 2 * t); }
      const e = (lamps.power[li] * shape * 172) / (d2 + 60) * Math.exp(-tau), depth = Math.max(0, waterY - (j + 0.5) * cell[1]);
      for (let c = 0; c < 3; c++) E[q * 3 + c] += e * Math.exp(-absorb[c] * depth * 1.1);
    }
  });
  const vis = new Float32Array(n), sky = new Float32Array(n * 3), one = new Float32Array(n * 3), two = new Float32Array(n * 3);
  const pass = (stage) => {
    const src = stage === 1 ? E : one, dst = stage === 1 ? one : two;
    for (let k = 0, q = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++, q++) {
      if (stage && dens[q] > 6) continue; // deep inside stone or soil
      let v = 0, wv = 0, r = 0, g = 0, b = 0, sr = 0, sg = 0, sb = 0;
      for (let di = 0; di < N; di++) {
        const D = DIRS[di], dx = D[0], dy = D[1], dz = D[2];
        if (!stage && dy <= 0) continue;
        let T = 1, x = i + 0.5, y = j + 0.5, z = k + 0.5, open = 0;
        for (let s = 1; s < 22; s++) {
          const st = 0.7 + s * 0.12;
          x += dx * st; y += dy * st; z += dz * st;
          if (y >= Y) { open = 1; break; }
          if (x < 0 || z < 0 || x >= X || z >= Z || y < 0) { open = dy > 0 ? 0.35 : 0; break; }
          const c = (x | 0) + X * ((y | 0) + Y * (z | 0)), m = dens[c];
          if (m === 0) continue;
          const a = 1 - Math.exp(-m * st);
          if (stage) {
            const e = T * a, p = c * 3;
            r += e * src[p] * col[p]; g += e * src[p + 1] * col[p + 1]; b += e * src[p + 2] * col[p + 2];
            if (stage === 1) { const w = e * vis[c]; sr += w * col[p]; sg += w * col[p + 1]; sb += w * col[p + 2]; }
          }
          T *= 1 - a;
          if (T < 0.02) break;
        }
        if (dy > 0) { v += T * open * dy; wv += dy; }
      }
      if (!stage) { vis[q] = v / wv; continue; }
      const p = q * 3, w = 3 / N;
      dst[p] = r * w; dst[p + 1] = g * w; dst[p + 2] = b * w;
      if (stage === 1) { sky[p] = sr * w; sky[p + 1] = sg * w; sky[p + 2] = sb * w; }
    }
  };
  pass(0); pass(1); pass(2);
  const outS = new Uint16Array(n * 4), outL = new Uint16Array(n * 4);
  for (let q = 0; q < n; q++) {
    for (let c = 0; c < 3; c++) { outS[q * 4 + c] = half(sky[q * 3 + c]); outL[q * 4 + c] = half(one[q * 3 + c] + two[q * 3 + c]); }
    outS[q * 4 + 3] = half(vis[q]); outL[q * 4 + 3] = half(1);
  }
  postMessage({ sky: outS, lamp: outL }, [outS.buffer, outL.buffer]);
};
