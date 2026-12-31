// How fish turn and speed up, in open water and without a browser: node scripts/turning.mjs [--from src/life]
//   on the spot   share of the turning time spent on a circle tighter than a fifth of the body, while it is on its way somewhere
//   radius        middle radius of the turns, in body lengths       sideways   how fast the middle and the rear of the body are dragged across the water, against its speed
//   push          share of the gain in speed that comes while the tail or the pectorals visibly work, and how many ms the stroke comes before the top of the push
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; globalThis.self ||= globalThis;
const i0 = process.argv.indexOf('--from'), dir = resolve(i0 > 0 ? process.argv[i0 + 1] : 'src/life'), load = (f) => import(pathToFileURL(`${dir}/${f}`));
const B = await load('brain.js'), m = await load('motion.js'), DT = 1 / 60, LEN = { cardinal: 0.33, rummynose: 0.42, ram: 0.66, cory: 0.6, hatchet: 0.34 }, CALM = { cardinal: 0.7, rummynose: 1, ram: 0.65, cory: 0.9, hatchet: 0.8 };
let s0 = 11; const rand = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
const nav = { clear: () => 9, clearLow: () => 9, hard: () => 9, live: () => -99, bedAt: () => -99, grad: (x, y, z, o) => { o[0] = o[2] = 0; o[1] = 1; return o; }, leaf: () => 0 }, M = { t: 0, day: 1, flow: 0, nav, near: () => [], world: {}, detach() {} };
/** Middle line of the body without the wave of the swimming stroke, in lengths. */
const spot = (a, x) => { let u = 0, v = 0; for (let i = 0; i < 6; i++) { const q = (x / 6) * (i + 0.5), h = a.yaw + a.bend * q - a.bendB * q * q; u += Math.cos(h) * (x / 6); v += Math.sin(h) * (x / 6); } const h = a.yaw + a.bend * x - a.bendB * x * x; return [u, v, h]; };
const mid = (v) => v.sort((p, q) => p - q)[v.length >> 1] ?? 0;
for (const k of Object.keys(LEN)) {
  const R = [], slip = [], rear = []; let turning = 0, spot0 = 0, gain = 0, worked = 0, still = 0, stillFast = 0, late = 0, held = 0;
  for (let n = 0; n < 12; n++) {
    const a = B.makeAgent(M, k, n, n, LEN[k], rand); Object.assign(a, { swims: true, gait: m.MOTION[k], margin: 0.1, top: 0, yaw: 0, y: 0, q: [0, 0, 0, 1] }); if (k === 'cory') a.even = a.low = true; let dir = 0, next = 0, was = null, px = 0, pz = 0, v0 = 0;
    for (let j = 0; j < 5400; j++) {
      if (j * DT > next) { next = j * DT + 2 + rand() * 4; dir += (rand() - 0.5) * 4; a.hover = k !== 'cory' && rand() < 0.3; a.face = a.hover ? dir : null; a.ws = a.hover ? 0.1 : CALM[k] * (0.6 + 0.8 * rand()); }
      a.wx = Math.cos(dir); a.wz = Math.sin(dir); a.wy = 0; M.t += DT; a.x = a.y = a.z = 0; B.swim(M, a, DT); px += a.x / a.len; pz += a.z / a.len; if (j < 120) { v0 = a.speed; continue; }
      const up = (a.speed - v0) / DT; v0 = a.speed; const works = a.amp > 0.3 || (a.pecBeat > 0.5 && k === 'ram'); if (up > 0.15) { gain += up; if (works) worked += up; }
      const now = [-0.14, -0.36, -0.56].map((x) => { const p = spot(a, x); return [px + p[0], pz + p[1], p[2]]; });
      if (was && !a.hover && Math.abs(a.yr) > 0.5) { turning++; const r = Math.max(0, a.speed) / Math.abs(a.yr); R.push(r); if (r < 0.2) spot0++; now.forEach((p, i) => { const v = Math.abs(-Math.sin(p[2]) * (p[0] - was[i][0]) + Math.cos(p[2]) * (p[1] - was[i][1])) / DT / Math.max(0.2, a.speed); (i < 1 ? slip : rear).push(v); }); }
      if (a.hover && Math.abs(a.yr) > 0.3) { still++; if (Math.abs(a.yr) > 1.3) stillFast++; } was = now;
    }
  }
  console.log(`${k.padEnd(10)} on the spot ${((spot0 / turning) * 100).toFixed(0)}% | radius ${mid(R).toFixed(2)} | sideways middle ${mid(slip).toFixed(2)}, rear ${mid(rear).toFixed(2)} | push with visible work ${((worked / gain) * 100).toFixed(0)}% | hanging still, whirls round ${still ? ((stillFast / still) * 100).toFixed(0) : 0}% of its turns`);
}
