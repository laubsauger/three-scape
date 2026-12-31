// How a loose leaf tip answers when an animal passes, before any picture is drawn: how far, how fast, how often it changes direction. No browser needed.
// node scripts/touchtest.mjs        Copies the step in src/core/touch.js on a small piece of the field; the numbers come from there.
import { GIVE } from '../src/core/touch.js';
const C = 0.25, N = [28, 10, 14], ORG = [-3.5, -1.25, -1.75], ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const OLD = process.argv.includes('--before'); // the way it was until 2026-12-31, to compare
const grip = (b) => GIVE.grip + (1 - GIVE.grip) * ss(GIVE.small, GIVE.large, b);
export function pass({ len, b, h, v, beat = 0, dt = 1 / 60, off, angle = 0.3 }) {
  const n = N[0] * N[1] * N[2], o = new Float64Array(n * 4), u = new Float64Array(n * 3), cs = Math.cos(angle), sn = Math.sin(angle), g = grip(b);
  const fore = 0.28 * len + (OLD ? Math.min(0.4, v * 0.12) : Math.min(0.3, v * 0.2)), aft = 0.5 * len, m = (fore - aft) / 2, L = (fore + aft) / 2, squash = Math.min(1, (b + 0.1) / (h + 0.1)), path = [];
  for (let t = -2.2 / v; t < 2.2 / v + 3; t += dt) {
    const s = t * v + m, tail = OLD ? beat * Math.cos(t * 6.283 * 3) : 0, G = [(cs * v - sn * tail), 0, (sn * v + cs * tail)], q = OLD ? 1 : g * Math.min(1, GIVE.fast / v);
    for (let i = 0; i < n; i++) {
      const p = [ORG[0] + (i % N[0] + 0.5) * C - cs * s, (ORG[1] + ((i / N[0] | 0) % N[1] + 0.5) * C), ORG[2] + ((i / N[0] / N[1] | 0) + 0.5) * C - sn * s], a = Math.max(-1, Math.min(1, (p[0] * cs + p[2] * sn) * L / (L * L + 1e-6)));
      const d = [p[0] - cs * L * a, p[1] * squash, p[2] - sn * L * a], l = Math.hypot(...d); let to, need;
      if (OLD) { const e = l / (b + 0.24), w = Math.exp(-1.3 * e * e); to = d.map((x, k) => (x * (k === 1 ? 0.6 : 1) / (l + 0.05) * (b * 0.8 + 0.1) + G[k] * 0.07) * w); need = (1 - ss(b + 0.22, b + 0.42, l)) * (b + 0.03) * 1.5; }
      else { const e = l / (b + GIVE.reach), w = Math.exp(-e * e); to = d.map((x, k) => (x * (k === 1 ? 0.6 : 1) / Math.sqrt(l * l + 0.01) * b * g * GIVE.push + G[k] * q * GIVE.wake) * w); need = (1 - ss(b + GIVE.need[0], b + GIVE.need[1], l)) * b * g * GIVE.push; }
      const big = Math.min(1, GIVE.most / Math.max(1e-4, Math.hypot(...to))), firm = Math.min(1, need * (OLD ? 12 : 30)), r = GIVE.home + (GIVE.out - GIVE.home) * firm, k = OLD ? firm * 110 + 70 : r * r, c = OLD ? firm * 14 + 5.5 : 2 * GIVE.damp * r;
      for (let j = 0; j < 3; j++) { u[i * 3 + j] += ((to[j] * big - o[i * 4 + j]) * k - u[i * 3 + j] * c) * dt; o[i * 4 + j] += u[i * 3 + j] * dt; }
      const w = o[i * 4 + 3]; o[i * 4 + 3] += (need - w) * (1 - Math.exp(-dt * (need > w ? (OLD ? 30 : GIVE.clear[0]) : OLD ? 5 : GIVE.clear[1])));
    }
    // a loose tip beside the path, read the way the plants read it
    const at = [-sn * off, 0, cs * off], x = at.map((a, k) => (a - ORG[k]) / C - 0.5), f = [0, 0, 0, 0], i0 = x.map(Math.floor);
    for (let c = 0; c < 8; c++) { let w = 1, id = 0, mul = 1; for (let k = 0; k < 3; k++) { const b1 = c >> k & 1, fr = x[k] - i0[k]; w *= b1 ? fr : 1 - fr; id += (i0[k] + b1) * mul; mul *= N[k]; } for (let k = 0; k < 4; k++) f[k] += o[id * 4 + k] * w; }
    const l = Math.hypot(f[0], f[2]), by = Math.max(1, f[3] / (l + 0.02 + (OLD ? 0 : 0.4 * f[3]))); path.push([f[0] * by, f[2] * by]);
  }
  let far = 0, fast = 0, turns = 0, last = null, sharp = 0, pv = null;
  for (let i = 1; i < path.length; i++) { const V = [(path[i][0] - path[i - 1][0]) / dt, (path[i][1] - path[i - 1][1]) / dt], q = Math.hypot(...V); far = Math.max(far, Math.hypot(...path[i])); fast = Math.max(fast, q); if (pv) sharp = Math.max(sharp, Math.hypot(V[0] - pv[0], V[1] - pv[1]) / dt); pv = V; if (q > 0.02) { if (last && last[0] * V[0] + last[1] * V[1] < 0) turns++; last = V; } }
  return { far, fast, sharp, turns };
}
const WHO = { tetra: { len: 0.33, b: 0.021, h: 0.045, v: 0.7, beat: 0.15 }, shrimp: { len: 0.3, b: 0.018, h: 0.024, v: 0.25 }, cichlid: { len: 0.66, b: 0.052, h: 0.1, v: 0.6, beat: 0.25 }, corydoras: { len: 0.6, b: 0.09, h: 0.108, v: 0.8, beat: 0.3 } };
let bad = 0;
for (const [name, w] of Object.entries(WHO)) for (const off of [0, 0.1, 0.25, 0.4]) {
  const r = pass({ ...w, off }), slow = pass({ ...w, off, dt: 1 / 25 }), ok = r.far < w.b * 1.3 + 0.012 && r.fast < 0.45 && r.turns <= 3 && (off < 0.4 || r.far < 0.02) && Math.abs(slow.far - r.far) < 0.012;
  if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(10), 'beside its line', off.toFixed(2), ' moved', r.far.toFixed(4), ' fastest', r.fast.toFixed(2), ' hardest jolt', r.sharp.toFixed(1), ' turns', r.turns, ' at 25 a second', slow.far.toFixed(4));
}
if (!OLD && bad) process.exit(1);
