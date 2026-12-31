// What hangs from the ring animals: real cloth and real string. Every knot has a place and a speed, is held to its neighbours at a set length,
// is slowed by the sea and pushed aside by whoever swims through. The bodies say where the seam is and which shape the skin would like to have; the rest follows.
import { StorageBufferAttribute } from 'three/webgpu';
import { vec3, float, int, storage, floor, min } from 'three/tsl';

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, cl = (v, a, b) => Math.min(b, Math.max(a, v));
export const FRILL = { nu: 24, nk: 4 }, VEIL = { nu: 52, nk: 20 }, ROPE = 22, /** The veil swells behind the mouth, draws in to a waist and opens again. */ girth = (f) => 1 + 0.1 * Math.sin(Math.min(1, f / 0.3) * Math.PI) - 0.56 * cl((f - 0.12) / 0.55, 0, 1) ** 1.3 + 0.16 * cl((f - 0.62) / 0.38, 0, 1) ** 1.5, FEEL = 9, LINE = 28;

export function createCloth({ rings, gates, ropes, feelers = 0, chains = 0 }) {
  const nF = FRILL.nu * FRILL.nk, nV = VEIL.nu * VEIL.nk, baseV = rings * nF, baseR = baseV + gates * nV, baseL = baseR + ropes * ROPE, baseC = baseL + feelers * FEEL, N = baseC + chains * LINE * 2;
  const data = new Float32Array(N * 8), attr = new StorageBufferAttribute(data, 4), buf = storage(attr, 'vec4', N * 2).toReadOnly(), v = new Float32Array(N * 3), fresh = new Uint8Array(rings + gates + ropes + feelers).fill(1);

  /** One knot of the frill or the veil is led towards the shape (gx, gy, gz), slowed by water that moves with (wx, wy, wz), and moved on. */
  const led = (n, gx, gy, gz, K, D, wx, wy, wz, dt) => {
    const a = n * 4, b = n * 3, e = Math.exp(-D * dt); let x = v[b] + (gx - data[a]) * K * dt, y = v[b + 1] + (gy - data[a + 1]) * K * dt, z = v[b + 2] + (gz - data[a + 2]) * K * dt;
    x = wx + (x - wx) * e; y = wy + (y - wy) * e; z = wz + (z - wz) * e; v[b] = x; v[b + 1] = y; v[b + 2] = z; data[a] += x * dt; data[a + 1] += y * dt; data[a + 2] += z * dt;
  };
  /** Keeps two knots at a length. wa, wb: how freely each gives way. slack: it may be shorter without resisting, as cloth may. */
  const tie = (i, j, L, wa, wb, stiff, slack) => {
    const a = i * 4, b = j * 4, x = data[b] - data[a], y = data[b + 1] - data[a + 1], z = data[b + 2] - data[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6; let f = (d - L) / d * stiff; if (slack && f < 0) f *= slack; f /= wa + wb;
    data[a] += x * f * wa; data[a + 1] += y * f * wa; data[a + 2] += z * f * wa; data[b] -= x * f * wb; data[b + 1] -= y * f * wb; data[b + 2] -= z * f * wb;
  };
  const was = new Float32Array(nV * 4);
  /** After the ties the speed is what really happened. */
  const settle = (from, n, dt) => { for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const s = (data[(from + i) * 4 + k] - was[i * 4 + k]) / dt; v[(from + i) * 3 + k] = cl(s, -3, 3); } };

  return {
    attr, frillAt: 0, veilAt: baseV, ropeAt: baseR, feelAt: baseL, chainAt: baseC, data,
    begin() { data.copyWithin(N * 4, 0, N * 4); }, end() { attr.needsUpdate = true; },
    /** i: which ring. root(u, out): seam in the world, then the two directions out and back. */
    frill(i, dt, r) {
      const at = i * nF, { nu, nk } = FRILL, [qx, qy, qz, qw] = r.q, S = r.size, w = r.w, seed = r.seed * 40, first = fresh[i]; fresh[i] = 0;
      const turn = (x, y, z, o, m, s) => { const ax = qy * z - qz * y + qw * x, ay = qz * x - qx * z + qw * y, az = qx * y - qy * x + qw * z; o[m] = (x + 2 * (qy * az - qz * ay)) * s + r.x; o[m + 1] = (y + 2 * (qz * ax - qx * az)) * s + r.y; o[m + 2] = (z + 2 * (qx * ay - qy * ax)) * s + r.z; };
      const g = [0, 0, 0], thick = 0.17 / Math.sqrt(Math.max(w, 0.3)), back = 0.52 / Math.max(w, 0.4), grab = r.grab || 0, beat = r.roll * 0.8, vig = 0.6 + Math.min(1, (r.speed || 0) * 1.2);
      was.set(data.subarray(at * 4, (at + nF) * 4));
      for (let a = 0; a < nu; a++) {
        const u = (a / nu) * TAU, c = cos(u), s = sin(u), R = w * (1 + sin(2 * u + r.wobP) * r.wob + sin(3 * u + seed) * 0.028 + sin(u + seed * 1.7) * 0.035), chip = sin(2 * u + r.wobP + 1.3) * (r.wob * 0.8 + 0.035) + sin(3 * u - r.wobP * 0.6) * 0.02, rr = thick * (1 + 0.13 * sin(2 * u + seed * 0.6)) * ((c * 0.5 + 0.5) ** 3 * 0.95 + 0.86);
        const e0 = R + rr * 0.86, z0 = chip - rr * 0.5, long = back * (1 + 0.2 * sin(3 * u + seed) + 0.12 * sin(8 * u + seed * 2) + 0.2 * c); turn(c * e0, s * e0, z0, data, (at + a) * 4, S);
        for (let k = 1; k < nk; k++) {
          const f = k / (nk - 1), wave = sin(5 * u + beat - f * 2.6) * 0.13 * vig + sin(2 * u - beat * 0.6 - f * 1.9) * 0.05, e = e0 + f * 0.24 * w - f * f * 0.12 + f * wave - f * f * grab * 0.62, n = at + k * nu + a; turn(c * e, s * e, z0 - f * long * (1 - 0.35 * grab), g, 0, S);
          if (first) { data[n * 4] = g[0]; data[n * 4 + 1] = g[1]; data[n * 4 + 2] = g[2]; v[n * 3] = v[n * 3 + 1] = v[n * 3 + 2] = 0; } else led(n, g[0], g[1], g[2], [0, 150, 62, 30][k], 5.5, 0, 0, 0, dt);
          if (!first) tie(n - nu, n, (long * S) / (nk - 1) * 1.08, k === 1 ? 0 : 0.35, 1, 1, 0.25);
        }
      }
      for (let k = 1; k < nk; k++) { const L = (TAU * (w + thick * 0.86 + 0.09 * k) * S) / nu; for (let a = 0; a < nu; a++) tie(at + k * nu + a, at + k * nu + ((a + 1) % nu), L, 1, 1, 0.35, 0.12); }
      if (!first) settle(at, nF, dt);
    },
    /** g: { c: [..3], X, Y: the plane of the rim, S, wide, uneven(u), mid(k): centre line, gather, t }, spheres [x, y, z, r], keep(p): pushes a knot out of what is solid. */
    veil(i, dt0, g, spheres, keep) {
      const at = baseV + i * nV, { nu, nk } = VEIL, first = fresh[rings + i], runs = 1, dt = dt0 / runs, { X, Y, S, t } = g; fresh[rings + i] = 0;
      const mids = [...Array(nk)].map((_, k) => g.mid(k / (nk - 1))), uv = [...Array(nu)].map((_, a) => { const u = (a / nu) * TAU, c = cos(u), s = sin(u); const m = g.mouth(u); return [u, X[0] * c + Y[0] * s, X[1] * c + Y[1] * s, X[2] * c + Y[2] * s, m.out, m.fore * S]; }), P = [0, 0, 0];
      for (let run = 0; run < (first ? 1 : runs); run++) {
        was.set(data.subarray(at * 4, (at + nV) * 4));
        for (let k = 0; k < nk; k++) { const f = k / (nk - 1), m = mids[k], K = 3.2 + 60 * (1 - f) ** 4, pull = k ? 1 : 0, tight = girth(f) * (1 - g.gather * 0.42 * cl((f - 0.1) / 0.4, 0, 1));
          for (let a = 0; a < nu; a++) {
            const [u, ex, ey, ez, un, fo] = uv[a], fw = fo * (1 - f) ** 3, n = at + k * nu + a, R = S * (g.wide * (1 + (0.94 - 1) * Math.min(1, f * 5)) * un * tight + (pull ? sin(13 * u + sin(f * 4 + 2 * u)) * 0.05 * Math.min(1, f * 4) : 0)), x = m[0] + ex * R + g.Z[0] * fw, y = m[1] + ey * R + g.Z[1] * fw, z = m[2] + ez * R + g.Z[2] * fw;
            if (!k || first) { data[n * 4] = x; data[n * 4 + 1] = y; data[n * 4 + 2] = z; if (first) v[n * 3] = v[n * 3 + 1] = v[n * 3 + 2] = 0; continue; }
            // The sleeve pumps: swellings of water run down it from the rim to the hem, and the open sea rolls slowly past outside.
            const puff = (sin(3 * u + 7 * f - t * 1.35) * 0.1 + sin(2 * u - 4.3 * f + t * 0.8) * 0.07 + cos(6.5 * f - t * 1.01) * 0.09) * (0.25 + f), roll = 0.05 * sin(x * 0.9 + t * 0.37) + 0.03 * sin(z * 1.7 - t * 0.6), rise = 0.045 * sin(z * 1.1 + x * 0.6 + t * 0.43) - 0.02;
            led(n, x, y, z, K, 1.9, ex * puff + roll, ey * puff + rise, ez * puff + 0.05 * sin(x * 1.3 - t * 0.41), dt);
          }
        }
        if (first) break;
        const down = (S * 2.8) / (nk - 1);
        for (let it = 0; it < 5; it++) {
          for (let k = 1; k < nk; k++) { const f = k / (nk - 1), L = (TAU * S * girth(f) * 1.08) / nu; for (let a = 0; a < nu; a++) { const n = at + k * nu + a, e = at + k * nu + ((a + 1) % nu); tie(n - nu, n, down, k === 1 ? 0 : 1, 1, 0.9, 0.3); tie(n, e, L, 1, 1, 0.8, 0.16); if (it === 0) { tie(e - nu, n, Math.hypot(down, L), k === 1 ? 0 : 1, 1, 0.3, 0); if (k > 1) tie(n - 2 * nu, n, down * 2, k === 2 ? 0 : 1, 1, 0.3, 1); tie(n, at + k * nu + ((a + 2) % nu), L * 1.94, 1, 1, 0.22 + 0.2 * f, 1); } } }
        }
        for (const [sx, sy, sz, sr] of spheres) for (let n = at + nu; n < at + nV; n++) { const x = data[n * 4] - sx, y = data[n * 4 + 1] - sy, z = data[n * 4 + 2] - sz, d2 = x * x + y * y + z * z; if (d2 < sr * sr) { const d = Math.sqrt(d2) || 1e-6, f = ((sr - d) / d) * 0.5; data[n * 4] += x * f; data[n * 4 + 1] += y * f; data[n * 4 + 2] += z * f; } }
        for (let n = at + nu; n < at + nV; n++) { P[0] = data[n * 4]; P[1] = data[n * 4 + 1]; P[2] = data[n * 4 + 2]; keep(P); data[n * 4] = P[0]; data[n * 4 + 1] = P[1]; data[n * 4 + 2] = P[2]; }
        settle(at, nV, dt);
      }
    },
    /** A string from a to b that hangs in between, the whole of it `long`. Under the surface the sea carries it. */
    rope(i, dt0, a, b, long, waterY, t) {
      const at = baseR + i * ROPE, first = fresh[rings + gates + i], L = long / (ROPE - 1), dt = dt0 / 2; fresh[rings + gates + i] = 0;
      for (let run = 0; run < 2; run++) {
        was.set(data.subarray(at * 4, (at + ROPE) * 4));
        for (let k = 0; k < ROPE; k++) {
          const f = k / (ROPE - 1), n = at + k, end = k === 0 ? a : k === ROPE - 1 ? b : null; if (end) { data[n * 4] = end[0]; data[n * 4 + 1] = end[1]; data[n * 4 + 2] = end[2]; continue; }
          if (first) { const h = Math.sin(Math.PI * f) * long * 0.45; data[n * 4] = a[0] + (b[0] - a[0]) * f; data[n * 4 + 1] = a[1] - h; data[n * 4 + 2] = a[2] + (b[2] - a[2]) * f; continue; }
          const y = data[n * 4 + 1], wet = y < waterY, x = data[n * 4], z = data[n * 4 + 2]; led(n, x, y - (wet ? 0.35 : 1), z, wet ? 0.7 : 1.5, wet ? 4.5 : 1.3, (wet ? 0.05 : 0.025) * sin(t * 0.7 + y * 2 + i * 2), 0, (wet ? 0.05 : 0.025) * cos(t * 0.57 + y * 1.7 + i), dt);
        }
        if (first) break;
        for (let it = 0; it < 14; it++) for (let k = 0; k < ROPE - 1; k++) tie(at + k, at + k + 1, L, k === 0 ? 0 : 1, k === ROPE - 2 ? 0 : 1, 1, 0.4);
        for (let k = 2; k < ROPE; k++) tie(at + k - 2, at + k, L * 2, k === 2 ? 0 : 1, k === ROPE - 1 ? 0 : 1, 0.05, 1);
        settle(at, ROPE, dt);
      }
    },
    /** A feeler: held at a, first leaving it along d, its other end free. goal: what the tip reaches for, how: 0 it just hangs, 1 it grips. */
    feeler(i, dt, a, d, long, goal, how, t) {
      const at = baseL + i * FEEL, first = fresh[rings + gates + ropes + i], L = long / (FEEL - 1); fresh[rings + gates + ropes + i] = 0; was.set(data.subarray(at * 4, (at + FEEL) * 4));
      for (let k = 0; k < FEEL; k++) {
        const n = at + k, f = k / (FEEL - 1), x = a[0] + d[0] * L * k * (1 - f * 0.45), y = a[1] + d[1] * L * k * (1 - f * 0.45) - f * f * long * 0.42, z = a[2] + d[2] * L * k * (1 - f * 0.45); if (!k || first) { data[n * 4] = x; data[n * 4 + 1] = y; data[n * 4 + 2] = z; continue; }
        const g = goal ? how * f * f * f : 0; led(n, x + (goal ? (goal[0] - x) * g : 0), y + (goal ? (goal[1] - y) * g : 0), z + (goal ? (goal[2] - z) * g : 0), 5 * (1 - f) + 1.6 + 34 * g, 3.4 + 3 * g, 0.07 * Math.sin(t * 0.8 + i * 1.7 - f * 2.4), 0.03 * Math.sin(t * 0.63 + i - f * 2), 0.07 * Math.cos(t * 0.67 + i * 2.3 - f * 2.2), dt);
      }
      if (first) return; for (let it = 0; it < 7; it++) for (let k = 0; k < FEEL - 1; k++) tie(at + k, at + k + 1, L, k ? 1 : 0, 1, 1, 1); for (let k = 2; k < FEEL; k++) tie(at + k - 2, at + k, L * 1.96, k === 2 ? 0 : 1, 1, 0.12, 0.5); settle(at, FEEL, dt);
    },
    /** A body worked out elsewhere: its places and which way is up at each. */
    chain(i, K, Up) { for (let k = 0; k < LINE; k++) for (let c = 0; c < 3; c++) { data[(baseC + (i * 2 * LINE) + k) * 4 + c] = K[k * 3 + c]; data[(baseC + (i * 2 + 1) * LINE + k) * 4 + c] = Up[k * 3 + c]; } },
    /** A knot, for the brains. */
    knot: (n) => [data[n * 4], data[n * 4 + 1], data[n * 4 + 2]],
    /** On the graphics chip: the smooth skin through the knots of a closed grid at x (0..1 round) and k (0..1 down), with both its directions. */
    skin(base, { nu, nk }, x, k, prev) {
      const a = x.fract().mul(nu).toVar(), i = floor(a).toVar(), f = a.sub(i).toVar(), b = k.clamp(0, 1).mul(nk - 1).toVar(), j = min(floor(b), nk - 2).toVar(), g = b.sub(j).toVar(), A = wt(f), B = wt(g), dA = slope(f), dB = slope(g);
      const p = vec3(0).toVar(), du = vec3(0).toVar(), dk = vec3(0).toVar(), I = [-1, 0, 1, 2].map((o) => int(i).add(o + nu).mod(nu).toVar());
      for (let y = 0; y < 4; y++) { const row = int(j).add(y - 1).clamp(0, nk - 1).mul(nu).add(int(base)).add(prev ? N : 0).toVar(), s = vec3(0).toVar(), ds = vec3(0).toVar(); for (let q = 0; q < 4; q++) { const e = buf.element(row.add(I[q])).xyz.toVar(); s.addAssign(e.mul(A[q])); ds.addAssign(e.mul(dA[q])); } p.addAssign(s.mul(B[y])); du.addAssign(ds.mul(B[y])); dk.addAssign(s.mul(dB[y])); }
      return { p, du, dk };
    },
    string(base, x, prev, n = ROPE) { const b = x.clamp(0, 1).mul(n - 1).toVar(), j = min(floor(b), n - 2).toVar(), g = b.sub(j).toVar(), B = wt(g), dB = slope(g), p = vec3(0).toVar(), d = vec3(0).toVar(); for (let y = 0; y < 4; y++) { const e = buf.element(int(j).add(y - 1).clamp(0, n - 1).add(int(base)).add(prev ? N : 0)).xyz.toVar(); p.addAssign(e.mul(B[y])); d.addAssign(e.mul(dB[y])); } return { p, d }; },
  };
}
const wt = (t) => { const a = t.mul(t).toVar(), b = a.mul(t).toVar(); return [b.mul(-0.5).add(a).sub(t.mul(0.5)), b.mul(1.5).sub(a.mul(2.5)).add(1), b.mul(-1.5).add(a.mul(2)).add(t.mul(0.5)), b.mul(0.5).sub(a.mul(0.5))].map((o) => o.toVar()); };
const slope = (t) => { const a = t.mul(t).toVar(); return [a.mul(-1.5).add(t.mul(2)).sub(0.5), a.mul(4.5).sub(t.mul(5)), a.mul(-4.5).add(t.mul(4)).add(0.5), a.mul(1.5).sub(t)].map((o) => o.toVar()); };
void float;
