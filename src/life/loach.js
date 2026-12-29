// Kuhli loaches: hidden by day with a head peeking out, winding over the ground from dusk to dawn. The body goes exactly where the
// head went, so it never cuts a corner through a stone.
//
// The eel spine in fishpose.js knows a wave and an even bend. Every frame both are fitted to the piece of the way the body lies on.
import { HALF, WATER_Y } from '../config.js';
import { PIVOT } from './fishmesh.js';
import * as kinds from './species.js';
import { clamp, ease, wrap, setState, quat, startle, writeFish } from './brain.js';

export const RIDE = 0.052; // middle of the body above the ground, in body lengths; also its radius for the others
const GAP = 0.03, N = 10, TAU = Math.PI * 2, step = [0, 0], grad = [0, 0, 0], pt = [0, 0, 0], pu = [0, 0, 0];

/** Where the body is, d units behind the snout, along the way the head came. */
export function trailAt(a, d, out) {
  let x = a.x, y = a.y, z = a.z; const t = a.trail;
  for (let i = 0; i < t.length; i++) { const p = t[i], l = Math.hypot(p[0] - x, p[1] - y, p[2] - z); if (l >= d && l > 0) { const k = d / l; out[0] = x + (p[0] - x) * k; out[1] = y + (p[1] - y) * k; out[2] = z + (p[2] - z) * k; return out; } d -= l; x = p[0]; y = p[1]; z = p[2]; }
  out[0] = x; out[1] = y; out[2] = z; return out;
}

// ---- the drawn body ----
const WAVES = (kinds.FISH.kuhli || kinds.WAITING?.kuhli)?.waves || 1.6, HEAD = new Float32Array(N + 1), BASE = [];
for (let k = 0; k <= N; k++) { const s = k / N, e = 0.5 + 0.5 * s, w = TAU * WAVES * s; BASE.push([1, PIVOT - s, e * Math.cos(w), e * Math.sin(w)]); }
const FIT = (() => { // least squares, solved once: turns the headings along the body into yaw, bend and the two halves of the wave
  const n = 4, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => BASE.reduce((q, b) => q + b[i] * b[j], i === j && i ? 0.02 : 0)), ...BASE.map((b) => b[i])]);
  for (let i = 0; i < n; i++) { const p = A[i][i]; A[i] = A[i].map((v) => v / p); for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i]; A[j] = A[j].map((v, c) => v - f * A[i][c]); } }
  return A.map((r) => r.slice(n));
})();
const turnAt = (a, s) => a.bend * (PIVOT - s) + a.amp * (0.5 + 0.5 * s) * Math.cos(TAU * (WAVES * s - a.phase));
/** Where the drawn body is, s 0 at the snout to 1 at the tail base. The same curve as eel() in fishpose.js. */
export function spineAt(a, s, out) {
  const n = 10, step = (PIVOT - s) / n; let x = 0, z = 0; for (let i = 0; i < n; i++) { const h = turnAt(a, PIVOT - step * (i + 0.5)); x += Math.cos(h) * step; z += Math.sin(h) * step; }
  const f = Math.cos(a.lie), h = Math.sin(a.lie), c = Math.cos(a.slope), L = a.len; out[0] = a.px + (f * c * x - h * z) * L; out[1] = a.py + Math.sin(a.slope) * x * L; out[2] = a.pz + (h * c * x + f * z) * L; return out;
}
/** The curve for four numbers (yaw, bend, wave halves) at the N + 1 stations, about its own middle. */
function curve(v, o) {
  let x = 0, z = 0, mx = 0, mz = 0; for (let k = 0; k <= N; k++) { if (k) for (let j = 0; j < 2; j++) { const s = (k - 0.75 + j * 0.5) / N, w = TAU * WAVES * s, e = 0.5 + 0.5 * s, h = v[0] + v[1] * (PIVOT - s) + e * (v[2] * Math.cos(w) + v[3] * Math.sin(w)); x -= (Math.cos(h) * 0.5) / N; z -= (Math.sin(h) * 0.5) / N; } o[k * 2] = x; o[k * 2 + 1] = z; mx += x; mz += z; }
  for (let k = 0; k <= N; k++) { o[k * 2] -= mx / (N + 1); o[k * 2 + 1] -= mz / (N + 1); }
}
const ON = new Float64Array(3 * N + 3), WANT = new Float64Array(2 * N + 2), NOW = new Float64Array(2 * N + 2), SIDE = Array.from({ length: 4 }, () => new Float64Array(2 * N + 2));
/** The headings give the start; from there one step brings the points themselves onto the way. */
function refine(v) {
  for (let it = 0; it < 1; it++) {
    curve(v, NOW); const A = []; for (let i = 0; i < 4; i++) { const u = v.slice(); u[i] += 0.01; curve(u, SIDE[i]); for (let q = 0; q < NOW.length; q++) SIDE[i][q] = (SIDE[i][q] - NOW[q]) * 100; }
    for (let i = 0; i < 4; i++) { const w = [0, 0, 0, 0, 0]; for (let q = 0; q < NOW.length; q++) { for (let j = 0; j < 4; j++) w[j] += SIDE[i][q] * SIDE[j][q]; w[4] += SIDE[i][q] * (WANT[q] - NOW[q]); } w[i] += 0.003; A.push(w); }
    for (let i = 0; i < 4; i++) { const p = A[i][i]; for (let c = i; c < 5; c++) A[i][c] /= p; for (let j = 0; j < 4; j++) if (j !== i) { const f = A[j][i]; for (let c = i; c < 5; c++) A[j][c] -= f * A[i][c]; } }
    for (let i = 0; i < 4; i++) v[i] += clamp(A[i][4], -0.6, 0.6); v[1] = clamp(v[1], -5.5, 5.5); const l = Math.hypot(v[2], v[3]); if (l > 1.4) { v[2] *= 1.4 / l; v[3] *= 1.4 / l; }
  }
}
/** Lays the body on the trail. */
function layDown(a) {
  const L = a.len, tr = a.trail; let was = a.yaw, sum = 0, mx = 0, mz = 0, i = 0, x0 = a.x, y0 = a.y, z0 = a.z, run = 0;
  for (let k = 0; k <= N; k++) { // one walk along the trail
    const d = (k / N) * L; let l = 0, q; while ((q = tr[i]) && run + (l = Math.hypot(q[0] - x0, q[1] - y0, q[2] - z0)) < d) { run += l; [x0, y0, z0] = q; i++; }
    const f = q && l > 0 ? (d - run) / l : 0; ON[k * 3] = q ? x0 + (q[0] - x0) * f : x0; ON[k * 3 + 1] = q ? y0 + (q[1] - y0) * f : y0; ON[k * 3 + 2] = q ? z0 + (q[2] - z0) * f : z0; mx += WANT[k * 2] = ON[k * 3] / L; mz += WANT[k * 2 + 1] = ON[k * 3 + 2] / L;
  }
  for (let k = 0; k <= N; k++) { const p = Math.max(0, k - 1) * 3, n = Math.min(N, k + 1) * 3, x = ON[p] - ON[n], z = ON[p + 2] - ON[n + 2]; if (x * x + z * z > 1e-5) was += wrap(Math.atan2(z, x) - was); HEAD[k] = was; WANT[k * 2] -= mx / (N + 1); WANT[k * 2 + 1] -= mz / (N + 1); }
  const v = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) for (let k = 0; k <= N; k++) v[i] += FIT[i][k] * HEAD[k]; refine(v); a.lie = v[0]; a.bend = v[1]; a.amp = Math.hypot(v[2], v[3]); a.phase = (Math.atan2(v[3], v[2]) / TAU + 1) % 1;
  const T = (N - 1) * 3; a.slope = clamp(Math.atan2(ON[4] - ON[T + 1], Math.max(0.3 * L, Math.hypot(ON[3] - ON[T], ON[5] - ON[T + 2]))), -0.6, 0.6);
  a.px = a.py = a.pz = 0; let X = 0, Y = 0, Z = 0; for (let k = 0; k <= N; k += 2) { const w = k < 3 ? 2 : 1; sum += w; spineAt(a, k / N, pu); X += (ON[k * 3] - pu[0]) * w; Y += (ON[k * 3 + 1] - pu[1]) * w; Z += (ON[k * 3 + 2] - pu[2]) * w; } a.px = X / sum; a.py = Y / sum; a.pz = Z / sum; // the head counts most
  quat(a.lie, a.slope, 0, a.q);
}
export function writeLoach(a, d) { const { x, y, z } = a; a.x = a.px; a.y = a.py; a.z = a.pz; writeFish(a, d); a.x = x; a.y = y; a.z = z; }

// ---- places ----
export function makeLoaches(M, list) {
  const nav = M.nav, r = M.rand, H = [], P = [], K = (M.loach = { hides: H, points: P });
  const far = nav.floorTo(M.coryPile[0], M.coryPile[2], true), room = (x, z) => nav.hard(x, nav.bedAt(x, z) + 0.06, z), ok = (x, z) => Math.abs(x) < HALF.x - 0.3 && Math.abs(z) < HALF.z - 0.3 && room(x, z) > 0.07 && far.dist(x, z) < 1e6;
  const cover = (x, z) => { const y = nav.bedAt(x, z); for (let h = 0.2; h < 0.9; h += 0.1) if (nav.hard(x, y + h, z) < 0.03) return 1.2 - h; return Math.min(0.5, nav.leaf(x, y + 0.2, z) * 0.6); };
  const all = []; for (let i = 0; i < 3000; i++) { const x = (r() * 2 - 1) * HALF.x, z = (r() * 2 - 1) * HALF.z; if (ok(x, z)) all.push([x, z, cover(x, z)]); }
  all.sort((p, q) => q[2] - p[2]);
  for (const [x, z, c] of all) { // the best covered ones, spread out, each with the side where it opens
    if (H.length >= 7 || c < 0.25) break; if (H.some((h) => Math.hypot(h.x - x, h.z - z) < 2.2)) continue;
    let out = null, bs = -1; for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU; let v = 0; for (const d of [0.25, 0.45, 0.7]) { const px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; v += ok(px, pz) ? 1 - cover(px, pz) * 0.6 : -2; } if (v > bs) { bs = v; out = t; } }
    if (out !== null) H.push({ x, z, c, out, f: nav.floorTo(x, z, true) });
  }
  if (!H.length) H.push({ x: M.coryPile[0], z: M.coryPile[2], c: 0, out: 0, f: far });
  for (let i = all.length - 1; i >= 0 && P.length < 28; i -= 1 + ((r() * 3) | 0)) { const [x, z] = all[(r() * all.length) | 0]; if (P.every((p) => Math.hypot(p.x - x, p.z - z) > 1.5)) P.push({ x, z, t: -r() * 900, sand: nav.sandAt(x, z) < -0.1, leaf: nav.leaf(x, nav.bedAt(x, z) + 0.2, z) }); }
  list.forEach((a, i) => { // most of them share a hide
    a.hide = H[i < Math.ceil(list.length * 0.6) ? 0 : Math.min(H.length - 1, 1 + (i % 2))]; a.low = true; a.trail = []; a.went = r() * 9; a.lay = 0; a.speed = 0;
    const h = a.hide, near = all.filter(([x, z]) => { const d = Math.hypot(x - h.x, z - h.z); return d > 0.9 && d < 2 && h.f.dist(x, z) < 1e6; }), s = near[(r() * near.length) | 0] || [h.x, h.z];
    a.x = s[0]; a.z = s[1]; a.y = nav.bedTop(a.x, a.z) + a.len * RIDE; a.yaw = Math.atan2(h.z - a.z, h.x - a.x); goHome(M, a);
  });
  for (const a of list) { for (let k = 0; k < 600 && a.state !== 'hide'; k++) moveLoach(M, a, 0.05); a.state = 'hide'; a.until = M.t + r() * 30; } // swims in before anyone looks, so that it lies the way it came
  return K;
}

// ---- mind ----
const goTo = (a, p) => { a.goal = p; a.best = 1e9; a.bestT = 0; };
export function thinkLoach(M, a) {
  const K = M.loach, r = a.rand, out = M.day < 0.14 + 0.2 * a.bold; a.resting = a.state === 'hide'; a.fear = Math.max(0, a.fear - 0.03);
  if (a.state === 'dart' && M.t < a.until) return;
  if (!out && !['hide', 'peek', 'home', 'turn in', 'dig in', 'buried'].includes(a.state)) { goHome(M, a); return; } // it is getting light
  if (M.t < a.until) return;
  if (!out) { // by day: lies still, looks out now and then, moves over to the others once in a while
    if (a.state === 'home') { if (M.t > a.until + 90) { a.hide = K.hides[(r() * K.hides.length) | 0]; goHome(M, a); } return; }
    if (a.state === 'buried') { if (r() < 0.2) goHome(M, a); else a.until = M.t + 60 + r() * 200; return; }
    if (a.state === 'hide' && r() < 0.03) { a.hide = K.hides[(r() * Math.min(3, K.hides.length)) | 0]; goHome(M, a); return; }
    if (a.state === 'hide') { setState(M, a, 'peek', 5 + r() * 16); a.push = a.len * (0.18 + r() * 0.22); } else setState(M, a, 'hide', 15 + r() * 80);
    return;
  }
  if ((a.state === 'hide' || a.state === 'home') && M.t - (K.said || -999) > 900) { K.said = M.t; M.log('The kuhli loaches are coming out'); M.highlight(() => [a.x, a.y, a.z], 0.9, 'Kuhli loaches come out', 0.9, 14); }
  const food = M.foods.find((f) => !f.gone && f.rest && Math.hypot(f.x - a.x, f.z - a.z) < 4); a.food = null; a.follow = null;
  if (food && a.hunger > 0.2 && r() < 0.7) { a.food = food; setState(M, a, 'go to food', 25); goTo(a, { x: food.x, z: food.z }); return; }
  const k = r(), others = M.by.kuhli, sand = M.nav.sandAt(a.x, a.z) < -0.12;
  if (sand && k < 0.32) { setState(M, a, 'sift', 5 + r() * 12); a.goal = null; }
  else if (sand && k < 0.37) { setState(M, a, 'dig in', 9); a.dug = 0; a.goal = null; }
  else if (k < 0.55) { let o = null, od = 5; for (const b of others) { const d = Math.hypot(b.x - a.x, b.z - a.z); if (b !== a && b.state === 'wind' && d < od) { o = b; od = d; } } if (o) { a.follow = o; setState(M, a, 'follow', 8 + r() * 16); a.best = 1e9; a.bestT = 0; } else roam(M, a); }
  else if (k < 0.6) { const h = K.hides[(r() * K.hides.length) | 0]; a.hide = h; goHome(M, a); a.until = M.t + 40; } // a rest under cover, others may join
  else if (k < 0.74) setState(M, a, 'pause', 1 + r() * 5);
  else roam(M, a);
}
function roam(M, a) {
  let best = null, bs = -1e9; for (const p of M.loach.points) { const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < 0.8) continue; const v = Math.min(1, (M.t - p.t) / 400) - Math.max(0, d - 4) * 0.12 + Math.min(0.5, p.leaf) * 0.5 + a.rand() * 0.8; if (v > bs) { bs = v; best = p; } }
  if (!best) { setState(M, a, 'pause', 4); return; }
  best.t = M.t; best.f ||= M.nav.floorTo(best.x, best.z, true); goTo(a, best); setState(M, a, 'wind', 12 + Math.hypot(best.x - a.x, best.z - a.z) * 5);
}
function goHome(M, a) { a.food = null; a.follow = null; goTo(a, a.hide); setState(M, a, 'home', 30); }

// ---- body ----
export function moveLoach(M, a, dt) {
  const nav = M.nav, L = a.len, st = a.state, K = M.loach, t = M.t; let v = 0, ty = a.yaw, weave = 0.42, deep = 0, back = 0, tight = 1; a.chew = false;
  if (a.pend > 0 && (a.pend -= dt) <= 0) { // off in a wriggle, away from it, and the others take fright too
    a.pend = 0; a.fear = clamp(a.fear + 0.5, 0, 1); if (a.lay < 0.02) M.puff(a.x, a.z, 4); a.escYaw = Math.atan2(a.z - a.pendZ, a.x - a.pendX) + (a.rand() - 0.5) * 0.9; a.speed = L * (5.5 + a.rand() * 3); a.follow = a.food = null; setState(M, a, 'dart', 0.7 + a.rand() * 0.5);
    for (const b of M.by.kuhli) if (b !== a && b.state !== 'dart' && !(b.pend > 0) && Math.hypot(b.x - a.x, b.z - a.z) < 1 && a.rand() < 0.7) startle(M, b, a.pendX, a.pendZ, 0.7, 0.05 + a.rand() * 0.15);
  }
  const to = (g, f) => { // round everything on the way, straight on for the last bit
    let dx = g.x - a.x, dz = g.z - a.z; const l = Math.hypot(dx, dz); if (f && l > 0.35) { f.dir(a.x, a.z, step); if (Math.abs(step[0]) + Math.abs(step[1]) > 0.02) [dx, dz] = step; } ty = Math.atan2(dz, dx);
    if (l < a.best - 0.1) { a.best = l; a.bestT = 0; } else if ((a.bestT += dt) > 5) { a.bestT = 0; a.best = 1e9; if (st === 'home') a.hide = K.hides[(a.rand() * K.hides.length) | 0], a.goal = a.hide; else a.until = 0; } return l;
  };
  if (a.state === 'dart') { v = Math.max(L * 1.2, a.speed * Math.exp(-dt / 0.45)); a.speed = v; ty = a.escYaw; weave = 0.75; if (t > a.until) { if (nav.sandAt(a.x, a.z) < -0.15 && a.rand() < 0.35) { a.dug = 0; setState(M, a, 'dig in', 9); } else { a.hide = K.hides.reduce((p, q) => (Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(p.x - a.x, p.z - a.z) ? q : p)); goHome(M, a); } } }
  else if (st === 'wind' && a.goal) { const l = to(a.goal, a.goal.f); v = L * (0.75 + a.active * 0.5) * (0.65 + 0.5 * Math.sin(t * 0.8 + a.seed * 40) + 0.2 * Math.sin(t * 2.1 + a.seed * 9)); if (l < 0.3) a.until = 0; }
  else if (st === 'follow' && a.follow) { trailAt(a.follow, a.follow.len * 1.15, pt); const l = to({ x: pt[0], z: pt[2] }, l2(a, pt) > 1.2 && a.follow.goal?.f); v = L * clamp(0.5 + l * 1.4, 0.3, 1.9); if (l < 0.08) v = L * 0.25; }
  else if (st === 'home' || (st === 'go to food' && a.goal)) {
    const h = a.goal, l = to(h, h.f); tight = l < 0.6 ? 0.4 : 1; v = L * (st === 'home' ? 1.25 : 1.1) * (0.8 + 0.3 * Math.sin(t * 1.1 + a.seed * 30));
    if (st === 'home' && l < 0.24) { setState(M, a, 'turn in', 6); a.dug = 0; } if (st === 'go to food' && l < 0.2) { a.chew = true; v = 0; const f = a.food; if (f && !f.gone) { f.mass -= dt * 0.004; a.hunger = clamp(a.hunger - dt * 0.02, 0, 1); if (f.mass <= 0) f.gone = true; a.until = t + 1; } else a.until = 0; }
  } else if (st === 'turn in') { ty = a.hide.out + Math.sin(a.seed * 40) * 0.5; weave = 0.1; v = L * 0.45; a.dug += v * dt; if (a.dug > L * 0.35 || t > a.until) setState(M, a, 'hide', 20 + a.rand() * 60); } // curls round until the head looks out
  else if (st === 'peek') { ty = a.hide.out + Math.sin(t * 0.6 + a.seed * 20) * 0.7; if (a.push > 0) { v = L * 0.3; a.push -= v * dt; a.came = (a.came || 0) + v * dt; } }
  else if (st === 'hide') { if (a.came > 0) { back = Math.min(a.came, L * 0.5 * dt); a.came -= back; } }
  else if (st === 'sift') { // nose down, swinging from side to side, sand running off the head
    v = L * (0.16 + 0.16 * Math.max(0, Math.sin(t * 1.3 + a.seed * 30))); ty = a.yaw + Math.sin(t * 1.5 + a.seed * 50) * 0.7; weave = 0; a.chew = true; deep = 0.012; if (nav.sandAt(a.x, a.z) > -0.08) a.until = 0;
    if ((a.nod = (a.nod || 0) - dt) <= 0) { a.nod = 0.5 + a.rand() * 0.7; const f = Math.cos(a.yaw), h = Math.sin(a.yaw); M.world.sand?.push?.(a.x, a.z, f * 0.12, h * 0.12, 0.07, 0.006); M.grains.push(a.x, a.z, 0.06, 0.18); if (a.rand() < 0.4) M.puff(a.x, a.z, 1); a.hunger = clamp(a.hunger - 0.002, 0, 1); }
  } else if (st === 'dig in') { // slides under the sand and comes up with the head at the far end
    v = L * 0.6; weave = 0.5; a.dug += v * dt; deep = a.dug < L * 0.95 ? L * 0.115 : 0; if (nav.sandAt(a.x, a.z) > -0.08) { ty = a.yaw + 0.8 * a.hand; }
    if ((a.nod = (a.nod || 0) - dt) <= 0 && a.dug < L) { a.nod = 0.22; M.world.sand?.push?.(a.x, a.z, Math.cos(a.yaw) * 0.1, Math.sin(a.yaw) * 0.1, 0.08, 0.01); M.puff(a.x, a.z, 2); } if (a.dug > L * 1.12) setState(M, a, 'buried', 20 + a.rand() * 70);
  }
  if (v < 0) v = 0;
  // Never on the spot: it bends round, no tighter than its body can.
  if (back > 0) { // draws back into cover the way it came
    let d = back; while (d > 0 && a.trail.length > 30) { const p = a.trail[0], l = Math.hypot(p[0] - a.x, p[1] - a.y, p[2] - a.z); if (l > d) { const k = d / l; a.x += (p[0] - a.x) * k; a.y += (p[1] - a.y) * k; a.z += (p[2] - a.z) * k; d = 0; } else { [a.x, a.y, a.z] = p; a.trail.shift(); d -= l; } }
    trailAt(a, 0.05, pt); if (Math.hypot(a.x - pt[0], a.z - pt[2]) > 0.02) a.yaw = wrap(a.yaw + wrap(Math.atan2(a.z - pt[2], a.x - pt[0]) - a.yaw) * ease(8, dt));
  } else if (v > 0) {
    a.went += v * dt; ty += Math.sin((a.went * TAU) * WAVES / L) * weave;
    let c = nav.hard(a.x + Math.cos(a.yaw) * 0.14, a.y, a.z + Math.sin(a.yaw) * 0.14); if (c < 0.1) { nav.grad(a.x + Math.cos(a.yaw) * 0.14, a.y, a.z + Math.sin(a.yaw) * 0.14, grad, nav.hard); const side = Math.sign(Math.cos(a.yaw) * grad[2] - Math.sin(a.yaw) * grad[0]) || a.hand; ty = a.yaw + wrap(ty - a.yaw) * 0.4 + side * (0.1 - c) * 14 * tight; }
    for (const [p, w, s] of [[a.x, HALF.x, 0], [a.z, HALF.z, 1]]) if (Math.abs(p) > w - 0.2) { const inward = s ? (p > 0 ? -Math.PI / 2 : Math.PI / 2) : p > 0 ? Math.PI : 0; if (Math.abs(wrap(ty - inward)) > Math.PI / 2) ty = inward + Math.sign(wrap(ty - inward)) * 1.3; }
    const most = Math.min(8, v / (L * 0.17)); a.yr += (clamp(wrap(ty - a.yaw) * 6, -most, most) - a.yr) * ease(14, dt); a.yaw = wrap(a.yaw + a.yr * dt);
    let x = a.x + Math.cos(a.yaw) * v * dt, z = a.z + Math.sin(a.yaw) * v * dt; c = nav.hard(x, a.y, z); if (c < 0.045) { nav.grad(x, a.y, z, grad, nav.hard); const m = Math.hypot(grad[0], grad[2]) || 1, k = Math.min(0.045 - c, 1.2 * dt); x += (grad[0] / m) * k; z += (grad[2] / m) * k; }
    x = clamp(x, -HALF.x + 0.07, HALF.x - 0.07); z = clamp(z, -HALF.z + 0.07, HALF.z - 0.07);
    // Over the others, not through them.
    let over = 0; for (const b of M.by.kuhli) if (b !== a && Math.hypot(b.x - x, b.z - z) < b.len * 1.1) for (let s = 0; s < 8; s++) { trailAt(b, (s / 7) * b.len, pu); if (Math.hypot(pu[0] - x, pu[2] - z) < 0.075) over = Math.max(over, Math.min(0.2, pu[1] - nav.bedTop(pu[0], pu[2]) + b.len * 0.06)); }
    a.lay += (deep - a.lay) * ease(deep ? 5 : 7, dt); const y = nav.bedTop(x, z) + L * RIDE - a.lay + Math.max(0, over), gap = a.trail[0]; a.y += clamp((y - a.y) * ease(12, dt), -v * dt * 1.2 - 0.002, v * dt * 1.2 + 0.002); a.x = x; a.z = z;
    if (!gap || Math.hypot(gap[0] - x, gap[1] - a.y, gap[2] - z) >= GAP) { a.trail.unshift([x, a.y, z]); if (a.trail.length > 58) a.trail.pop(); }
    if (st !== 'peek' && st !== 'hide') a.came = 0;
  } else a.yr = 0;
  a.speed = v; a.breath += dt * a.breathRate * TAU; a.mouth = 0.12 + 0.1 * Math.sin(a.breath) + (a.chew ? 0.3 + 0.3 * Math.sin(a.breath * 2.6) : 0); a.light += (M.day ** 0.6 - a.light) * ease(1 / 40, dt);
  a.y = Math.min(a.y, WATER_Y - 0.1); a.pattern = a.fear; a.gill = 0.5 + 0.5 * Math.sin(a.breath * 1.7); a.pec += dt * 5; a.pecBeat = v > 0 ? 0.35 : 0.05; a.pecOpen = v > 0 ? 0.35 : 0.6; if (v > 0 || back > 0 || a.px === undefined) layDown(a);
}
const l2 = (a, p) => Math.hypot(a.x - p[0], a.z - p[2]);
