// Measures how the fish move, in open water and without a browser: node scripts/motion.mjs [--from src/life]
// The motor in brain.js runs with the values of motion.js. Prints one row per kind and exits 1 when a kind moves like a thing on rails.
// Published values the limits lean on. (k) well known, (e) my estimate, not looked up again:
//   stride 0.5-0.8 lengths per beat, tail swing 0.1 length to each side (k, Bainbridge 1958, Videler 1993)
//   rummynose: a kick about every 0.5 s, glides decay with 0.8 s, almost straight between kicks (k, Calovi et al. 2018)
//   speed swing in steady swimming a few percent, over 30 percent in burst and coast (e)
//   tail follows the head by 50-200 ms in calm turns, C-bend of a small fish 20-100 ms (e)   hovering fish stay within about 5 degrees (e)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
globalThis.self ||= globalThis; const i0 = process.argv.indexOf('--from'), dir = resolve(i0 > 0 ? process.argv[i0 + 1] : 'src/life'), load = (f) => import(pathToFileURL(`${dir}/${f}`));
const B = await load('brain.js'), { MOTION } = await load('motion.js'), DT = 1 / 60, DEG = 180 / Math.PI;
const LEN = { cardinal: 0.33, rummynose: 0.42, ram: 0.7, cory: 0.6, hatchet: 0.34 }, CALM = { cardinal: 0.9, rummynose: 1.3, ram: 0.85, cory: 1.6, hatchet: 1 };
let s0 = 1; const rand = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
const FLOOR = -1.2, nav = { clear: () => 9, clearLow: () => 9, hard: (x, y) => 9, live: () => -99, bedAt: () => -99, grad: (x, y, z, o) => { o[0] = o[2] = 0; o[1] = 1; return o; }, leaf: () => 0 };
const M = { t: 0, day: 1, flow: 0, nav, near: () => [], world: {}, detach() {} };
const fish = (k, n) => { const a = B.makeAgent(M, k, n, n, LEN[k], rand); Object.assign(a, { swims: true, gait: MOTION[k], margin: 0.1, top: 0, yaw: 0, x: 0, y: 0, z: 0, q: [0, 0, 0, 1], speed: 0.5 }); return a; };
const go = (a, s, each) => { for (let i = 0; i < s * 60; i++) { M.t += DT; if (a.y > 3 || a.y < -30) a.y = 0; a.x = a.z = 0; B.swim(M, a, DT); each?.(i * DT); } };
const mean = (v) => v.reduce((p, q) => p + q, 0) / (v.length || 1), sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((q) => (q - m) ** 2))); }, med = (v) => [...v].sort((p, q) => p - q)[v.length >> 1];
const tailOf = (a, yaw) => { const x = -0.64; return yaw + (a.bend || 0) * x - (a.bendB || 0) * x * x; };
let bad = 0;
for (const k of Object.keys(LEN)) {
  const N = 12, o = { swing: [], coast: [], cv: [], every: [], pace: [], peak: [], idle: [0, 0], lag: [], over: [], lagBig: [], cbend: [], pitch: 0, roll: 0, drift: [], jitter: [] }, band = [0, 0, 0, 0]; const phases = [];
  for (let n = 0; n < N; n++) {
    let a = fish(k, n), v = [], amp = [], kicks = [], was = 0, yr = []; a.ws = CALM[k]; go(a, 6); // swimming along with a slowly changing course
    go(a, 60, (t) => { const h = 0.5 * Math.sin(t * 0.35 + n) + 0.3 * Math.sin(t * 0.83 + n * 2); a.wx = Math.cos(h); a.wz = Math.sin(h); a.wy = 0; v.push(a.speed); amp.push(a.amp); if (a.kick > 0 && !(was > 0)) kicks.push(t); was = a.kick; yr.push(a.yr); const u = v[v.length - 2]; if (u !== undefined && (a.speed - u) / DT > 1) { o.idle[0]++; if (a.amp < 0.25) o.idle[1]++; } });
    const m = mean(v), w = []; for (let i = 0; i + 60 < v.length; i += 60) { const c = v.slice(i, i + 60); w.push((Math.max(...c) - Math.min(...c)) / 2 / mean(c)); } o.swing.push(mean(w)); o.pace.push(m / CALM[k]); o.peak.push(Math.max(...v)); o.coast.push(amp.filter((q) => q < 0.3).length / amp.length);
    const gap = kicks.slice(1).map((t, i) => t - kicks[i]); if (gap.length > 3) { o.every.push(mean(gap)); o.cv.push(sd(gap) / mean(gap)); } phases.push(a.phase);
    for (let f = 1; f <= 160; f++) { const hz = f / 16, c = yr.slice(0, 960); let p = 0, q = 0; c.forEach((u, i) => { p += u * Math.cos((6.2832 * hz * i) / 60); q += u * Math.sin((6.2832 * hz * i) / 60); }); band[hz < 0.5 ? 0 : hz < 2 ? 1 : hz < 5 ? 2 : 3] += p * p + q * q; }
    for (const ang of [0.7, 2]) { // a calm turn and a wide one
      a = fish(k, n); a.gait = { ...a.gait, curl: 0 }; /* the slow bending of its own accord is no answer to the turn */ a.ws = CALM[k]; a.wx = 1; a.wz = a.wy = 0; go(a, 4); const y0 = a.yaw; let h = 0, tl = 0, th = 0, top = -9, bend = 0; a.wx = Math.cos(y0 + ang); a.wz = Math.sin(y0 + ang); let y = y0, last = a.yaw;
      go(a, 5, (t) => { y += B.wrap(a.yaw - last); last = a.yaw; if (!th && y - y0 > ang / 2) th = t; if (!tl && tailOf(a, y) - y0 > ang / 2) tl = t; top = Math.max(top, tailOf(a, y) - y0); bend = Math.max(bend, Math.abs(y - tailOf(a, y))); });
      (ang < 1 ? o.lag : o.lagBig).push((tl - th) * 1000); if (ang < 1) o.over.push(((top - ang) / ang) * 100); else o.cbend.push(bend * DEG);
    }
    if (k !== 'cory') { a = fish(k, n); a.hover = true; a.face = 0; a.ws = 0; a.wx = 1; a.wy = a.wz = 0; go(a, 5); let x = 0, lo = 0, hi = 0; go(a, 40, (t) => { if (Math.floor(t / 7) % 2) a.face = 0.6; else a.face = 0; x += (a.speed * DT); lo = Math.min(lo, x); hi = Math.max(hi, x); o.pitch = Math.max(o.pitch, Math.abs(a.pitch) * DEG); o.roll = Math.max(o.roll, Math.abs(a.roll) * DEG); }); o.drift.push(hi - lo); }
  }
  const all = band.reduce((p, q) => p + q, 0), f = (v, d = 2) => (v.length ? mean(v).toFixed(d) : '-');
  console.log(`${k.padEnd(10)} speed swings +-${(mean(o.swing) * 100).toFixed(0)}% within a second, mean ${f(o.pace)} of the wish, top ${f(o.peak)} L/s | glides ${(mean(o.coast) * 100).toFixed(0)}% | pushed without the tail ${((o.idle[1] / Math.max(1, o.idle[0])) * 100).toFixed(0)}% | bout every ${f(o.every)} s, varies ${(mean(o.cv) * 100).toFixed(0)}%`);
  console.log(`${''.padEnd(10)} tail after head ${med(o.lag).toFixed(0)} ms (40 deg), ${med(o.lagBig).toFixed(0)} ms (115 deg), bent up to ${f(o.cbend, 0)} deg, tail swings past by ${f(o.over, 0)}% | on the spot pitch ${o.pitch.toFixed(1)} roll ${o.roll.toFixed(1)} deg, drifts ${f(o.drift)} L | turning below 0.5 Hz ${((band[0] / all) * 100).toFixed(0)}%, to 2 ${((band[1] / all) * 100).toFixed(0)}%, to 5 ${((band[2] / all) * 100).toFixed(0)}%, above ${((band[3] / all) * 100).toFixed(0)}%`);
  const fail = (c, t) => { if (c) { bad++; console.log(`           BAD: ${t}`); } }, burst = MOTION[k].drive === 'burst';
  fail(burst && o.idle[1] / Math.max(1, o.idle[0]) > 0.15, 'moves without working for it'); fail(mean(o.swing) < (burst ? 0.15 : 0.05), 'the speed hardly changes'); fail(mean(o.pace) < 0.7 || mean(o.pace) > 1.3, 'does not keep the pace it is asked for'); fail(burst && mean(o.cv) < 0.2, 'bouts come like a clock'); fail(burst && mean(o.coast) < 0.2, 'never glides');
  fail(med(o.lag) < 40, 'turns like a board'); fail(med(o.lag) > 350, 'the tail drags'); fail(mean(o.over) < 1 || mean(o.over) > 40, 'overshoot'); fail(o.pitch > 6 || o.roll > 6, 'tips over on the spot'); fail(o.drift.length && mean(o.drift) < 0.02, 'nailed to the spot'); fail(band[3] / all > 0.1, 'trembles');
}
{ // corydoras gliding along with the snout on the sand: no pulse, a pace that still wanders, and no two alike
  const V = [], beat = []; let calm = 0, secs = 0; for (let i = 0; i < 12; i++) { const a = fish('cory', i), v = []; let hz = 0; a.even = true; a.low = true; a.ws = 0.95; a.wx = 1; a.wy = a.wz = 0; go(a, 5); go(a, 90, () => { v.push(a.speed); hz += a.freq / 5400; }); V.push(v); beat.push(hz); for (let j = 0; j + 60 < v.length; j += 60) { const c = v.slice(j, j + 60); secs++; if ((Math.max(...c) - Math.min(...c)) / 2 / mean(c) < 0.15) calm++; } }
  const like = []; for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) { const p = mean(V[i]), q = mean(V[j]); like.push(mean(V[i].map((u, k) => (u - p) * (V[j][k] - q))) / (sd(V[i]) * sd(V[j]))); }
  const even = calm / secs, wander = mean(V.map((v) => sd(v) / mean(v))), step = mean(like.map(Math.abs)); console.log(`corydoras gliding: even in ${(even * 100).toFixed(0)}% of the seconds, pace wanders by ${(wander * 100).toFixed(0)}%, two of them alike ${step.toFixed(2)}, tail ${Math.min(...beat).toFixed(1)}-${Math.max(...beat).toFixed(1)} beats/s`);
  if (even < 0.8 || wander < 0.06 || step > 0.3) { bad++; console.log('           BAD: the glide pulses, runs like a train, or they keep step'); }
}
if (B.peck) { // picking at the ground: how it is tilted, and whether it swims while it is
  M.nav = { ...nav, live: () => FLOOR }; let still = 0, n = 0, most = 0, bites = 0, end = 0; for (let i = 0; i < 12; i++) { const a = fish('ram', i); a.y = FLOOR + 0.34; let next = 0, done = false; go(a, 6, (t) => { if (t >= next && !done) { next = t + 1 / 12; done = B.peck(M, a, 0.4, -0.65, () => bites++); if (done) { a.hover = true; a.face = a.yaw; a.ws = 0; a.steep = 0; } } most = Math.max(most, -a.pitch * DEG); if (a.pitch < -0.25 && a.pr < 0) { n++; if (Math.abs(a.speed) < 0.3) still++; } }); end = Math.max(end, Math.abs(a.pitch) * DEG); }
  console.log(`cichlid at the ground: ${bites} bites of 12, tilt up to ${most.toFixed(0)} deg, tilted without swimming ${((still / Math.max(1, n)) * 100).toFixed(0)}% of that time, ${end.toFixed(1)} deg afterwards`); if (bites < 11 || end > 5 || still / Math.max(1, n) > 0.35) { bad++; console.log('           BAD: picking'); }
}
// Jerks: every wish thrown over at random moments. The largest change of velocity and of pitching and turning rate from one frame to the next.
M.nav = nav; // free water again
const jerk = (a, s, act, step = () => {}) => {
  const top = { v: 0, p: 0, y: 0, at: "" }; let was = null; for (let i = 0; i < s * 60; i++) { a.x = a.z = 0; act(i * DT, a); const x = a.x, y = a.y, z = a.z, p = a.pitch, h = a.yaw; M.t += DT; B.swim(M, a, DT); step(a); const v = [(a.x - x) / DT, (a.y - y) / DT, (a.z - z) / DT, (a.pitch - p) / DT, B.wrap(a.yaw - h) / DT]; if (was) { const d = Math.hypot(v[0] - was[0], v[1] - was[1], v[2] - was[2]) / a.len; if (d > top.v) { top.v = d; top.at = `${(i * DT).toFixed(1)} s speed ${a.speed.toFixed(1)} y ${a.y.toFixed(2)} dv ${v.slice(0, 3).map((q, j) => (q - was[j]).toFixed(2))} low ${a.low}`; } top.p = Math.max(top.p, Math.abs(v[3] - was[3])); top.y = Math.max(top.y, Math.abs(v[4] - was[4])); } was = v; } return top;
};
for (const k of Object.keys(LEN)) {
  const all = { v: 0, p: 0, y: 0 }; for (let n = 0; n < 12; n++) { const a = fish(k, n); let next = 0; const t = jerk(a, 60, (s) => { if (s < next) return; next = s + 0.2 + rand() * 1.5; const h = rand() * 6.28, up = (rand() - 0.5) * 1.6; a.ws = [0.05, 0.6, 1.4, 3.5][(rand() * 4) | 0]; a.wx = Math.cos(h) * Math.cos(up); a.wz = Math.sin(h) * Math.cos(up); a.wy = Math.sin(up); a.hover = rand() < 0.25; a.face = rand() < 0.2 ? h : null; a.steep = rand() < 0.2 ? 0.8 : 0; if (a.y > 0.5 || a.y < -0.5) a.wy = -Math.sign(a.y) * 0.4; }); if (process.env.WHY) console.log(k, t.v.toFixed(2), t.at, 'steep', a.steep, 'still', a.hover, a.face); for (const q in all) all[q] = Math.max(all[q], t[q]); }
  console.log(`${k.padEnd(10)} largest step from frame to frame: velocity ${all.v.toFixed(2)} L/s, pitching ${all.p.toFixed(2)} rad/s, turning ${all.y.toFixed(2)} rad/s`); if (all.v > 1 || all.p > 0.95 /* chance alone brings it to 0.93 */ || all.y > 5) { bad++; console.log('           BAD: jerks'); }
}
{ // corydoras up for air and down again, with its own mind
  const Q = await load('bottom.js'), { WATER_Y } = await import(pathToFileURL(`${resolve(dir, '..')}/config.js`)); const flat = { ...nav, clear: (x, y) => Math.min(y, 4), clearLow: () => 4, hard: (x, y) => y, live: () => 0, bedAt: () => 0, bedTop: () => 0.006, roofAt: () => 9, sandAt: () => -1, reachable: () => true }; Object.assign(M, { nav: flat, foods: [], gang: { p: [3, 0, 1], way: { dist: () => 1, dir: () => {} } }, ripple() {}, bubbles() {}, puff() {}, scent: () => 0, grains: { push() {}, toss() {} } });
  let out = { v: 0, p: 0, land: 0, tilt: 0, down: 0, top: 0 }; for (let n = 0; n < 8; n++) { const a = fish('cory', n); a.y = 0.08; a.low = true; a.state = 'forage'; a.until = 1e9; a.top = 0.08; let next = 0, up = 0, was = null, t0 = 0, vy = 0; const t = jerk(a, 30, (s) => { if (s > 4 && !up) { up = 1; Q.airDash(M, a); } if (s >= next) { next = s + 1 / 12; Q.steerCory(M, a); } }, (a) => { Q.ground(M, a, DT); if (was) vy = (a.y - was.y) / DT; if (up === 1 && a.leg === 1) { up = 2; t0 = M.t; } if (up === 2 && a.low) { up = 3; out.land = Math.max(out.land, -vy); out.tilt = Math.max(out.tilt, -a.pitch * DEG); out.down += (M.t - t0) / 8; } out.top = Math.max(out.top, a.y / WATER_Y); was = { y: a.y }; }); if (process.env.WHY) console.log(t.at); out.v = Math.max(out.v, t.v); out.p = Math.max(out.p, t.p); if (up < 3) { bad++; console.log('           BAD: never came down', up, a.y.toFixed(2)); } }
  console.log(`corydoras up for air: way down ${out.down.toFixed(1)} s, touches down with ${(out.land * 10).toFixed(1)} cm/s, nose ${out.tilt.toFixed(0)} deg down, largest step ${out.v.toFixed(2)} L/s, pitching ${out.p.toFixed(2)} rad/s`); if (out.v > 1 || out.p > 0.9 || out.land > 0.5 || out.tilt > 15) { bad++; console.log('           BAD: landing'); }
}
process.exit(bad ? 1 : 0);
