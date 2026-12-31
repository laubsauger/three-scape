// How far the rear of the body and the tail really move: node scripts/tailswing.mjs [--from src/life]
// Swing of the tail tip, side to side against the line of the head, in body lengths, and how far the last third is bent against the middle.
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; globalThis.self ||= globalThis;
const i0 = process.argv.indexOf('--from'), dir = resolve(i0 > 0 ? process.argv[i0 + 1] : 'src/life'), load = (f) => import(pathToFileURL(`${dir}/${f}`));
const B = await load('brain.js'), m = await load('motion.js'), DT = 1 / 60, LEN = { cardinal: 0.33, rummynose: 0.42, ram: 0.66, cory: 0.6, hatchet: 0.34 };
const size = m.waveSize || ((s) => (s * s * 0.1625 - s * 0.0825 + 0.02) * 1.25), at = m.waveAt || ((s) => s);
let s0 = 7; const rand = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
const nav = { clear: () => 9, clearLow: () => 9, hard: () => 9, live: () => -99, bedAt: () => -99, grad: (x, y, z, o) => { o[0] = o[2] = 0; o[1] = 1; return o; }, leaf: () => 0 }, M = { t: 0, day: 1, flow: 0, nav, near: () => [], world: {}, detach() {} };
/** Sideways place of the point x from the pivot, against the heading of the head. */
const side = (a, x) => { let z = 0; for (let i = 0; i < 8; i++) { const u = (x / 8) * (i + 0.5); z += Math.sin(a.bend * u - a.bendB * u * u) * (x / 8); } const s = (0.36 - x) / 1.25; return z + size(s) * a.amp * Math.sin(6.2832 * (at(s) - a.phase)); };
const sweep = (v, w) => { const o = []; for (let i = 0; i + w < v.length; i += w) { const c = v.slice(i, i + w); o.push(Math.max(...c) - Math.min(...c)); } return o.sort((p, q) => p - q); };
for (const k of Object.keys(LEN)) for (const [name, ws, turn] of [['hangs', 0, 0], ['slow', 0.45, 0.3], ['cruise', 0.9, 0.5]]) {
  if (k === 'cory' && !ws) continue; const T = [], R = []; let hz = 0, amp = 0, n = 0, most = 0;
  for (let i = 0; i < 10; i++) { const a = B.makeAgent(M, k, i, i, LEN[k], rand); Object.assign(a, { swims: true, gait: m.MOTION[k], margin: 0.1, top: 0, yaw: 0, y: 0, q: [0, 0, 0, 1] }); if (k === 'cory') a.even = a.low = true; a.hover = !ws; a.face = ws ? null : 0; a.ws = ws; a.wy = 0; const v = [], r = [];
    for (let j = 0; j < 2700; j++) { M.t += DT; a.x = a.y = a.z = 0; const h = turn * (Math.sin(j * DT * 0.6 + i) + 0.5 * Math.sin(j * DT * 1.4)); a.wx = Math.cos(h); a.wz = Math.sin(h); B.swim(M, a, DT); if (j < 300) continue; const p = side(a, -0.14), q = side(a, -0.5), e = side(a, -0.86); v.push(e); const g = (Math.atan2(e - q, -0.36) - Math.atan2(q - p, -0.36)); const b = Math.abs(Math.atan2(Math.sin(g), Math.cos(g))) * 57.3; r.push(b); most = Math.max(most, b); hz += a.freq; amp += a.amp; n++; }
    T.push(...sweep(v, 90)); R.push(...r); }
  T.sort((p, q) => p - q); R.sort((p, q) => p - q); console.log(`${k.padEnd(10)} ${name.padEnd(7)} tail tip sweeps ${(T[T.length >> 1]).toFixed(3)} L in 1.5 s (calm tenth ${T[(T.length * 0.1) | 0].toFixed(3)}) | rear bent ${R[R.length >> 1].toFixed(0)} deg, often ${R[(R.length * 0.9) | 0].toFixed(0)}, most ${most.toFixed(0)} | ${(hz / n).toFixed(1)} beats/s, amplitude ${(amp / n).toFixed(2)}`);
}
