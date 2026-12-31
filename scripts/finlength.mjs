// Do fins and body keep their length? node scripts/finlength.mjs   The same sums as finPose and spine in fishpose.js, on the real fin meshes, while each kind
// swims, turns sharply and flees. Prints, per part, how far its points are from their root against the length they were built with: middle, and the worst hundredth. OLD=1 leaves out the shortening, to compare.
globalThis.self ||= globalThis; const load = (f) => import(`../src/life/${f}`), B = await load('brain.js'), { MOTION, waveSize, waveAt } = await load('motion.js'), { fishFins, PIVOT, PART } = await load('fishmesh.js'), { FISH } = await load('species.js');
const DT = 1 / 60, TAU = Math.PI * 2; let s0 = 5; const rand = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; }, mix = (a, b, k) => a + (b - a) * k;
const nav = { clear: () => 9, clearLow: () => 9, hard: () => 9, live: () => -99, bedAt: () => -99, grad: (x, y, z, o) => { o[0] = o[2] = 0; o[1] = 1; return o; }, leaf: () => 0 }, M = { t: 0, day: 1, flow: 0, nav, near: () => [], world: {}, detach() {} };
const heading = (a, x) => (x > 0 ? a.bend * x * 0.25 : a.bend * Math.max(x, -0.8) - a.bendB * Math.max(x, -0.8) ** 2);
export const spine = (a, x, lag) => { // middle line and its sideways axis at x from the pivot
  const s = Math.min(1.15, Math.max(0, (PIVOT - x) / 1.25)), z = waveSize(s) * a.amp * Math.sin((waveAt(s) - a.phase) * TAU - lag); let cx = 0, cz = 0; for (let i = 0; i < 4; i++) { const h = heading(a, (x / 4) * (i + 0.5)); cx += Math.cos(h) * x / 4; cz += Math.sin(h) * x / 4; }
  const h = heading(a, x), e = 1e-3, z2 = waveSize(s + e) * a.amp * Math.sin((waveAt(s + e) - a.phase) * TAU - lag), m = -(z2 - z) / e / 1.25, n = Math.hypot(1, m), fx = (Math.cos(h) - Math.sin(h) * m) / n, fz = (Math.sin(h) + Math.cos(h) * m) / n; return [cx - Math.sin(h) * z, cz + Math.cos(h) * z, -fz, fx];
};
let SW = [];
const NAMES = Object.fromEntries(Object.entries(PART).map(([k, v]) => [v, k]));
for (const [name, sp] of Object.entries(FISH)) {
  const g = fishFins(sp), at = (n) => g.attributes[n], P = at('position'), H = at('fbase'), F = at('faux'), flow = !!sp.she, R = {}, body = []; SW = []; const gait = MOTION[name]; let pick = []; for (let i = 0; i < P.count; i += Math.max(1, Math.floor(P.count / 4000))) if (F.getY(i) > 0.9) pick.push(i);
  for (let n = 0; n < 6; n++) { const a = B.makeAgent(M, name, n, n, sp.len, rand); Object.assign(a, { swims: true, gait, margin: 0.1, top: 0, yaw: 0, y: 0, q: [0, 0, 0, 1] }); let next = 0, dir = 0;
    for (let j = 0; j < 1800; j++) { if (j * DT > next) { next = j * DT + 1 + rand() * 2; dir += (rand() - 0.5) * 6; a.ws = [0.5, 1, 1.6][(rand() * 3) | 0]; if (rand() < 0.2) { a.esc = a.esc0 = 0.7; a.escYaw = dir; a.escV = 6; } } a.wx = Math.cos(dir); a.wz = Math.sin(dir); a.wy = 0; M.t += DT; a.x = a.y = a.z = 0; B.swim(M, a, DT); if (j % 7) continue;
      let L = 0, was = null; for (let x = 0.3; x > -0.641; x -= 0.047) { const p = spine(a, x, 0); if (was) L += Math.hypot(p[0] - was[0], p[1] - was[1]); was = p; } body.push(L / 0.94); SW.push(Math.abs(a.sway || 0));
      for (const i of pick) { const part = Math.round(H.getW(i)), pair = part === PART.pectoral || part === PART.pelvic, v = F.getY(i), vv = v * v, ox = P.getX(i), oy = P.getY(i), rest = Math.hypot(ox, oy); if (rest < 0.02) continue; const swing = (a.sway || 0) * vv * (flow ? 1.15 : 0.55), keep = process.env.OLD ? 1 : 1 / Math.hypot(1, swing); if (pair) continue; // the paired fins only turn about their root
        const med = part === PART.median || part === PART.anal, fold = (1 - a.spread) * 0.75 * Math.sign(oy), k0 = part === PART.caudal ? (flow ? a.spread * 0.5 + 0.62 : a.spread * 0.34 + 0.74) : 1; let x = med ? ox * Math.cos(fold) - oy * Math.sin(fold) : ox, y = med ? ox * Math.sin(fold) + oy * Math.cos(fold) : oy * k0; const own = Math.hypot(x, y); x *= keep; y *= keep; const z = swing * keep * rest, hx = H.getX(i), r = spine(a, hx, 0), t = spine(a, hx + x, vv * (flow ? 1.7 : 0.9)); 
        (R[NAMES[part]] ||= []).push(Math.hypot(t[0] + t[2] * z - r[0], y, t[1] + t[3] * z - r[1]) / own); }
    } }
  const q = (v, k) => v.sort((p, r) => p - r)[Math.floor(v.length * k)].toFixed(2); console.log(name.padEnd(10), `sway ${q(SW, 0.5)} worst ${q(SW, 0.99)}`, `body ${q(body, 0.5)} worst ${q(body, 0.99)}`, Object.entries(R).map(([k, v]) => `| ${k} ${q(v, 0.5)}, ${q(v, 0.01)} to ${q(v, 0.99)}`).join(' '));
}
