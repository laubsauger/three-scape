// Everything that clings, walks or crawls: otocinclus, shrimp and nerites move along the surface graph from nav.js.
import { WATER_Y, HALF } from '../config.js';
import { STRIDE } from './rig.js';
import { clamp, ease, setState, choose, frame, slerp, small, current, startle } from './brain.js';

const q = [0, 0, 0, 1], g = [0, 0, 0];
export function attach(a, node) { a.node = node; a.from = node; a.attached = true; a.nx = node.nx; a.ny = node.ny; a.nz = node.nz; a.x = node.x; a.y = node.y; a.z = node.z; a.fly = null; a.ride = a.rideOn; if (!a.h) a.h = [1, 0, 0]; }

/** Next step on the graph. goal pulls, algae tempts, the way back repels. */
export function nextNode(M, a, ok, goal = null, algae = 0.5) {
  let best = null, bs = -1e9; const c = a.node;
  for (const b of c.next) {
    if (!ok(b) || b === a.from) continue;
    const dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z, l = Math.hypot(dx, dy, dz) || 1;
    let s = (dx * a.h[0] + dy * a.h[1] + dz * a.h[2]) / l * 0.55 + b.algae * algae + a.rand() * 0.45 - (b.user && b.user !== a ? 0.5 : 0);
    if (goal) s += (Math.hypot(goal[0] - c.x, goal[1] - c.y, goal[2] - c.z) - Math.hypot(goal[0] - b.x, goal[1] - b.y, goal[2] - b.z)) / l * 1.3;
    if (s > bs) { bs = s; best = b; }
  }
  if (!best && a.from !== c && ok(a.from)) best = a.from;
  if (best) { if (c.user === a) c.user = null; a.from = c; a.node = best; best.user = a; }
  return !!best;
}
/**
 * Puts a walker on the drawn surface: feels for it with rays under the front, the back and both sides, lays the body along
 * the plane they give and lifts it over bumps. reach: front, back, half width; foot: where the side rays stand; belly: free height.
 */
export function footing(M, a, dt, reach, foot, belly) {
  if (a.node.kind === 'glass' || a.from.kind === 'glass') { a.tn = null; return; }
  const n = [a.nx, a.ny, a.nz], L = a.len;
  if ((a.feel = (a.feel || 0) - dt) <= 0) {
    a.feel = 0.09 + 0.02 * a.seed;
    const h = a.h, d = h[0] * n[0] + h[1] * n[1] + h[2] * n[2]; let f = [h[0] - n[0] * d, h[1] - n[1] * d, h[2] - n[2] * d]; const l = Math.hypot(...f) || 1; f = f.map((v) => v / l);
    const s = [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]], [lf, lb, w] = reach.map((v) => v * L), x = foot * L;
    const up = (u, v) => M.nav.surface(a.x + f[0] * u + s[0] * v, a.y + f[1] * u + s[1] * v, a.z + f[2] * u + s[2] * v, n[0], n[1], n[2]);
    const mid = up(0, 0); if (mid === null) { a.tn = null; return; }
    const cap = (v, r) => (v === null ? mid : clamp(v, mid - r, mid + r)), A = cap(up(lf, 0), lf * 0.8), B = cap(up(-lb, 0), lb * 0.8), C = cap(up(x, w), w), D = cap(up(x, -w), w);
    const sx = (A - B) / (lf + lb), sy = (C - D) / (2 * w); // slope of the ground along and across the body
    a.tn = [n[0] - f[0] * sx - s[0] * sy, n[1] - f[1] * sx - s[1] * sy, n[2] - f[2] * sx - s[2] * sy];
    a.off = Math.max((C + D) / 2 - sx * x, mid - belly * L);
  }
  if (!a.tn) return;
  const k = ease(7, dt), m = a.off * k; a.off -= m; a.x += n[0] * m; a.y += n[1] * m; a.z += n[2] * m;
  a.nx += (a.tn[0] - a.nx) * k; a.ny += (a.tn[1] - a.ny) * k; a.nz += (a.tn[2] - a.nz) * k; const nl = Math.hypot(a.nx, a.ny, a.nz) || 1; a.nx /= nl; a.ny /= nl; a.nz /= nl;
}
/** Moves the contact point towards the current node; returns true on arrival. */
export function crawl(a, dt, v, turn = 4) {
  const b = a.node, f = a.from; let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const l = Math.hypot(dx, dy, dz), k = ease(Math.max(0.4, v * 14), dt);
  if (!a.tn) { a.nx += (b.nx - a.nx) * k; a.ny += (b.ny - a.ny) * k; a.nz += (b.nz - a.nz) * k; const nl = Math.hypot(a.nx, a.ny, a.nz) || 1; a.nx /= nl; a.ny /= nl; a.nz /= nl; }
  // Close enough along the surface counts; so does having tried for long, when the node sits in a crack.
  if (a.leg !== b) { a.leg = b; a.legT = 0; } a.legT += dt;
  const up = dx * a.nx + dy * a.ny + dz * a.nz;
  if (l < 0.035 || (Math.abs(up) < 0.12 && l * l - up * up < 0.0016) || a.legT > 3 + 1.6 / Math.max(v, 0.004)) return true;
  dx /= l; dy /= l; dz /= l;
  const h = a.h, e = ease(turn, dt), hx = h[0], hz = h[2], al = clamp(h[0] * dx + h[1] * dy + h[2] * dz, -1, 1);
  if (al < -0.95) { h[0] += a.nz * 0.1; h[2] -= a.nx * 0.1; h[1] += 0.05; }
  h[0] += (dx - h[0]) * e; h[1] += (dy - h[1]) * e; h[2] += (dz - h[2]) * e; const hl = Math.hypot(...h) || 1; h[0] /= hl; h[1] /= hl; h[2] /= hl;
  a.turning = Math.hypot(h[0] - hx, h[2] - hz) / dt;
  const s = Math.min(l, v * dt * clamp((al - 0.2) * 1.5, 0.04, 1)); // turn first, then go
  a.x += dx * s; a.y += dy * s; a.z += dz * s; a.going = s / dt;
  return l - s < 0.035 || (f !== b && l < 0.02);
}
const pose = (a, dt, rate) => { frame(a.h, [a.nx, a.ny, a.nz], q); slerp(a.q, q, ease(rate, dt), a.q); };
export function takeOff(M, a, node, v) { if (a.node?.user === a) a.node.user = null; a.fly = { to: node, v, t: 0 }; a.attached = false; a.x += a.nx * a.ride; a.y += a.ny * a.ride; a.z += a.nz * a.ride; a.vx = a.nx * 0.3; a.vy = a.ny * 0.3; a.vz = a.nz * 0.3; }
/** Free flight to a node, landing softly. */
export function fly(M, a, dt) {
  const w = a.fly, n = w.to; w.t += dt;
  const tx = n.x + n.nx * a.rideOn, ty = n.y + n.ny * a.rideOn, tz = n.z + n.nz * a.rideOn;
  let dx = tx - a.x, dy = ty - a.y, dz = tz - a.z; const l = Math.hypot(dx, dy, dz) || 1e-4;
  // Come in along the normal rather than through the rock.
  const far = clamp(l * 0.45, 0, 0.8); dx += n.nx * far; dy += n.ny * far + far * 0.3; dz += n.nz * far; const m = Math.hypot(dx, dy, dz) || 1;
  const v = w.v * clamp(l / 0.4, 0.25, 1); let ux = dx / m * v, uy = dy / m * v, uz = dz / m * v;
  const c = M.nav.clear(a.x, a.y, a.z); if (c < 0.22 && l > 0.3) { M.nav.grad(a.x, a.y, a.z, g); const k = (0.22 - c) * 5 * Math.max(0, 1 - (w.tries || 0) * 0.35); ux += g[0] * k; uy += g[1] * k; uz += g[2] * k; }
  if (a.y > WATER_Y - 0.12) uy -= 0.6;
  const e = ease(5, dt); a.vx += (ux - a.vx) * e; a.vy += (uy - a.vy) * e; a.vz += (uz - a.vz) * e;
  a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; a.x = clamp(a.x, -HALF.x + 0.04, HALF.x - 0.04); a.z = clamp(a.z, -HALF.z + 0.04, HALF.z - 0.04); a.y = Math.min(a.y, WATER_Y - 0.06);
  const sp = Math.hypot(a.vx, a.vy, a.vz); a.speed = sp / a.len;
  if (sp > 0.05) { const h = a.h, k = ease(6, dt), s = w.back ? -1 : 1; h[0] += (a.vx / sp * s - h[0]) * k; h[1] += (a.vy / sp * s * 0.7 - h[1]) * k; h[2] += (a.vz / sp * s - h[2]) * k; }
  const near = clamp(1 - l / 0.35, 0, 1); a.nx = n.nx * near; a.ny = n.ny * near + 1 - near; a.nz = n.nz * near; const nl = Math.hypot(a.nx, a.ny, a.nz) || 1; a.nx /= nl; a.ny /= nl; a.nz /= nl;
  pose(a, dt, 7);
  if (l < 0.05) { a.x -= n.nx * a.rideOn; a.y -= n.ny * a.rideOn; a.z -= n.nz * a.rideOn; a.node = a.from = n; a.attached = true; a.fly = null; a.tn = null; a.feel = 0; a.ride = a.rideOn; a.nx = n.nx; a.ny = n.ny; a.nz = n.nz; return true; }
  if (w.t > 9) { const k = M.nav.nearest(a.x, a.y, a.z, (o) => o.wet && o.kind !== 'land' && o.open, 2) || n; w.to = k; w.t = 3; w.tries = (w.tries || 0) + 1; } // push and pull cancelled out: let the target win
  return false;
}
export const spotNear = (M, a, R, ok) => { for (let t = 0; t < 30; t++) { const n = M.nav.nodes[(a.rand() * M.nav.nodes.length) | 0]; if (ok(n) && Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z) < R && !n.user) return n; } return null; };

// ---- otocinclus ----
const otoOk = (n) => n.wet && n.kind !== 'bed' && n.kind !== 'land' && n.y < WATER_Y - 0.25 && n.flat > 0.62 && n.open;
export function thinkOto(M, a) {
  a.resting = a.state === 'cluster rest'; a.spreadT = a.fly ? 0.3 : 0.75;
  if (a.fear > 0.45 && a.state !== 'freeze') { setState(M, a, 'freeze', 12 + a.rand() * 40); return; }
  if (!a.fly && (!a.mark || M.t - a.mark[3] > 200)) { // the same patch for minutes: move to another stone
    if (a.mark && a.state === 'rasp' && Math.hypot(a.x - a.mark[0], a.y - a.mark[1], a.z - a.mark[2]) < 0.3) { const n = spotNear(M, a, 6, otoOk); if (!n) return; a.mark = null; takeOff(M, a, n, 1.2); setState(M, a, 'hop', 2); return; }
    a.mark = [a.x, a.y, a.z, M.t];
  }
  if (M.t < a.until || a.fly) return;
  choose(M, a, [['rasp', 0.7 + a.hunger * 0.4, 40], ['hop', 0.2 + a.active * 0.15 + (a.node.algae < 0.3 ? 0.3 : 0), 1], ['cluster rest', 0.3 + (1 - a.energy) * 0.4 + (M.day < 0.12 ? 0.4 : 0), 60]]);
  if (a.state === 'hop' || (a.state === 'cluster rest' && a.rand() < 0.5)) {
    const mate = M.by.oto[(a.rand() * M.by.oto.length) | 0], near = a.rand() < a.social ? mate : a;
    const n = spotNear(M, { ...near, rand: a.rand }, near === a ? 3 : 1, otoOk); if (n) { takeOff(M, a, n, 1.1 + a.rand() * 0.8); setState(M, a, 'hop', 2); }
  }
}
export function moveOto(M, a, dt) {
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; a.fear = clamp(a.fear + 0.4, 0, 1); if (a.attached && a.rand() < 0.5) { const n = spotNear(M, a, 4, otoOk); if (n) takeOff(M, a, n, 2.6); } }
  if (a.fly) { fly(M, a, dt); a.chew = false; a.freq += (2.5 + a.speed * 1.2 - a.freq) * ease(8, dt); a.amp += (0.3 + Math.min(0.7, a.speed * 0.2) - a.amp) * ease(8, dt); }
  else {
    a.speed = 0; const rasp = a.state === 'rasp';
    a.chew = rasp; const stroke = Math.max(0, Math.sin(a.breath * 1.1)); // forward in little strokes, as the mouth rasps
    if (rasp && crawl(a, dt, 0.028 + 0.06 * stroke, 1.6)) { a.node.algae *= 0.6; a.hunger = clamp(a.hunger - 0.004, 0, 1); if (!nextNode(M, a, otoOk, null, 1)) a.until = 0; }
    a.amp += (0.06 + (rasp ? 0.1 * stroke : 0) - a.amp) * ease(5, dt); a.freq += (1.1 - a.freq) * ease(5, dt); footing(M, a, dt, [0.3, 0.45, 0.14], 0.1, 0.02); pose(a, dt, 5);
  }
  a.bend += (clamp(Math.sin(M.t * 0.21 + a.seed * 30) * 0.35, -1, 1) * (a.fly ? 0.2 : 1) - a.bend) * ease(2, dt);
  a.phase = (a.phase + a.freq * dt) % 1; a.yr = 0; small(M, a, dt, false); a.pecBeat = a.fly ? 0.3 : 0.08; a.pecOpen += (0.75 - a.pecOpen) * 0.1 * (a.fly ? 0 : 1);
}
export function writeCling(a, d, writeFish) { // clinging fish are drawn off their contact point
  const x = a.x, y = a.y, z = a.z; if (a.attached) { a.x += a.nx * a.ride; a.y += a.ny * a.ride; a.z += a.nz * a.ride; } writeFish(a, d); a.x = x; a.y = y; a.z = z;
}

// ---- shrimp ----
const shrimpOk = (n) => n.wet && n.kind !== 'glass' && n.kind !== 'land' && n.y < WATER_Y - 0.2 && n.flat > 0.5;
export function thinkShrimp(M, a) {
  const night = M.day < 0.12, amano = a.species === 'amano'; a.resting = a.state === 'hide';
  if (a.gone) return;
  if (a.state === 'moult' || a.state === 'search' || a.fly) { if (M.t < a.until || a.fly) return; }
  // Feeding: food on the ground is smelt, not seen, so it takes a while.
  if (!a.prey && M.t > (a.gaveUp || 0) && a.state !== 'moult' && M.foods.length && a.hunger > 0.15) {
    let best = null, bd = amano ? 7 : 3.5; for (const f of M.foods) if (!f.gone && f.rest && f.age > 6 + a.seed * 40 * (amano ? 0.6 : 1.4)) { const l = Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z); if (l < bd) { bd = l; best = f; } }
    if (best) { a.prey = best; setState(M, a, 'go to food', 30); if (bd > 1.6 && amano) { const n = M.nav.nearest(best.x, best.y, best.z, (k) => shrimpOk(k), 1); if (n) takeOff(M, a, n, 1); } return; }
  }
  if (a.prey?.gone) { a.prey = null; a.until = 0; }
  if (!a.mark || M.t - a.mark[3] > 150) { // grazed the same few points for minutes: hop somewhere new
    if (a.mark && Math.hypot(a.x - a.mark[0], a.y - a.mark[1], a.z - a.mark[2]) < 0.3 && a.state !== 'eat') { const n = spotNear(M, a, 4, shrimpOk); if (n) { a.mark = null; a.prey = null; setState(M, a, 'swim', 1); takeOff(M, a, n, 1); return; } }
    a.mark = [a.x, a.y, a.z, M.t];
  }
  if (M.t < a.until) return;
  if (a.prey) a.gaveUp = M.t + 90; a.prey = null; a.goal = null;
  choose(M, a, [['graze', 0.75, 22], ['walk', 0.32 + a.active * 0.2 + (night ? 0.25 : 0), 10], ['swim', (amano ? 0.13 : 0.07) + (night ? 0.1 : 0) + a.curious * 0.05, 1], ['hide', night ? 0 : 0.1 + (1 - a.bold) * 0.12, 30]]);
  if (a.state === 'walk') { const n = spotNear(M, a, 3, shrimpOk); a.goal = n && [n.x, n.y, n.z]; }
  if (a.state === 'swim') { a.curious = 0; const n = spotNear(M, a, amano ? 5 : 3, shrimpOk); if (n) takeOff(M, a, n, (0.9 + a.rand() * 0.8) * (amano ? 1.2 : 0.7)); }
}
export function moveShrimp(M, a, dt) {
  const amano = a.species === 'amano'; let flexT = 0.16, swimT = 0, walkT = 0, pickT = 1;
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; if (a.attached) flick(M, a, a.pendX, a.pendZ); }
  if (a.attached && a.state !== 'moult' && a.rand() < dt * 1.5) for (const b of M.near(a.x, a.y + 0.1, a.z, 0.3)) if (b.swims && b.speed > 0.8 && b.species !== 'oto') { flick(M, a, b.x, b.z); break; }
  if (a.fly?.flick) { // tail flip: shoots backwards, then sinks with legs spread
    const w = a.fly; w.t += dt; const k = Math.exp(-dt / 0.22); a.vx *= k; a.vy = a.vy * k - dt * 0.25; a.vz *= k; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    a.x = clamp(a.x, -HALF.x + 0.05, HALF.x - 0.05); a.z = clamp(a.z, -HALF.z + 0.05, HALF.z - 0.05); a.y = Math.min(a.y, WATER_Y - 0.08);
    const c = M.nav.clear(a.x, a.y, a.z); if (c < 0.12) { M.nav.grad(a.x, a.y, a.z, g); const m = Math.min(0.12 - c, dt * 3); a.x += g[0] * m; a.y += g[1] * m; a.z += g[2] * m; }
    flexT = w.t < 0.05 ? 1 : w.t < 0.16 ? 0.1 : w.t < 0.22 ? 0.9 : 0.12; a.nx += -a.nx * ease(4, dt); a.ny += (1 - a.ny) * ease(4, dt); a.nz += -a.nz * ease(4, dt); pose(a, dt, 5);
    if (w.t > 0.5) { const n = M.nav.nearest(a.x, a.y, a.z, shrimpOk, 3); if (n) { a.fly = { to: n, v: 0.55, t: 0, back: false }; } else a.vy -= dt; }
  } else if (a.fly) {
    swimT = 1; flexT = 0.04; pickT = 0.15; if (fly(M, a, dt)) setState(M, a, a.prey ? 'go to food' : 'graze', 6 + a.rand() * 10);
  } else {
    const st = a.state;
    // A few steps, then a stop to pick with the claws.
    if ((a.boutT = (a.boutT || 0) - dt) <= 0) { a.step = !a.step; a.boutT = a.step ? 0.5 + a.rand() * 1.3 : ({ walk: 0.25, 'go to food': 0.2, search: 0.1, hide: 9 }[st] ?? 1.4) * (0.4 + a.rand() * 1.8); }
    const v = !a.step || a.rest > M.t ? 0 : a.len * ({ walk: 0.7, 'go to food': 0.95, search: 1.6, graze: 0.42, eat: 0, moult: 0, hide: 0.3 }[st] ?? 0.3);
    a.going = 0; a.turning = 0;
    if (st === 'go to food' && a.prey) {
      const f = a.prey, l = Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z); a.goal = [f.x, f.y, f.z];
      if (l < 0.16 + a.len * 0.35 || f.held === a) { setState(M, a, 'eat', 4); a.until = Math.max(a.until, M.t + 4); }
    }
    if (st === 'eat') { const f = a.prey; if (!f || f.gone) a.until = 0; else { f.mass -= dt * 0.0011; a.hunger = clamp(a.hunger - dt * 0.004, 0, 1); if (f.mass <= 0) f.gone = true; a.until = M.t + 2; if (a.hunger < 0.05) { a.prey = null; a.until = 0; } if (amano && f.kind === 'wafer' && !f.held && f.mass < 0.15 && a.rand() < dt * 0.02) { M.log('An Amano shrimp is making off with a pellet'); f.held = a; const n = spotNear(M, a, 3, shrimpOk); if (n) takeOff(M, a, n, 0.8); } } }
    if (v > 0 && crawl(a, dt, v, 5)) {
      if (st === 'graze') { a.node.algae *= 0.85; a.hunger = clamp(a.hunger - 0.002, 0, 1); if (a.rand() < 0.5) a.rest = M.t + a.rand() * 6; }
      if (a.goal && Math.hypot(a.goal[0] - a.x, a.goal[1] - a.y, a.goal[2] - a.z) < 0.2 && st === 'walk') a.until = 0;
      if (!nextNode(M, a, shrimpOk, a.goal, st === 'graze' ? 0.8 : 0.1)) { const n = spotNear(M, a, 4, shrimpOk); if (n) takeOff(M, a, n, 0.9); }
    }
    a.going = Math.max(a.going, Math.min(0.5, a.turning) * a.len * 0.35); walkT = clamp(a.going / (a.len * 0.12), 0, 1); if (walkT > 0.3) pickT = 0.25;
    footing(M, a, dt, [0.3, 0.12, 0.13], 0.12, 0.05); pose(a, dt, 7);
    if (st === 'moult') { pickT = 0; flexT = 0.3 + 0.25 * Math.max(0, Math.sin(M.t * 7)) * (a.until - M.t < 3 ? 1 : 0); if (M.t > a.until - 0.05 && a.moulting) { a.moulting = false; M.castShell(a); flick(M, a, a.x + a.h[0], a.z + a.h[2]); setState(M, a, 'hide', 60); } }
    if (st === 'hide') pickT = 0.35;
  }
  const s = a.anim, L = a.len;
  s.flex += (flexT - s.flex) * ease(a.fly?.flick ? 55 : 5, dt); s.swim += (swimT - s.swim) * ease(6, dt); s.walkA += (walkT - s.walkA) * ease(12, dt); a.touch = (a.touch ?? 1) + ((a.attached ? 1 : 0) - (a.touch ?? 1)) * ease(a.attached ? 9 : 30, dt); s.pickA += (pickT - s.pickA) * ease(4, dt);
  s.walk = (s.walk + (a.going || 0) * dt / (L * 0.18) * 6.283) % 6283.2; s.pick = (s.pick + dt * 6.283 * (3.2 + a.seed * 1.4)) % 6283.2; s.beat = (s.beat + dt * 6.283 * (a.fly ? 6 : 1.2)) % 6283.2;
  a.light += (M.day ** 0.6 - a.light) * ease(1 / 40, dt);
}
export function flick(M, a, fx, fz) {
  const h = a.h, s = 1.9 + a.rand() * 1.6; if (a.node?.user === a) a.node.user = null;
  if (a.attached) { a.x += a.nx * a.ride; a.y += a.ny * a.ride; a.z += a.nz * a.ride; }
  let ax = a.x - fx, az = a.z - fz; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const bx = -h[0] * 0.75 + ax * 0.45, bz = -h[2] * 0.75 + az * 0.45;
  a.vx = bx * s + a.nx * 0.8; a.vy = 1.1 + a.rand() * 0.6 + a.ny * 0.4; a.vz = bz * s + a.nz * 0.8; a.attached = false; a.fly = { flick: true, t: 0 }; a.prey = null; setState(M, a, 'tail-flip', 1);
}
export function writeShrimp(a, d) {
  let o = a.slot * STRIDE * 4; const s = a.anim, r = a.attached ? a.ride : 0;
  d[o++] = a.x + a.nx * r; d[o++] = a.y + a.ny * r; d[o++] = a.z + a.nz * r; d[o++] = a.gone ? 0 : a.len; for (let i = 0; i < 4; i++) d[o++] = a.q[i];
  d[o++] = s.walk; d[o++] = s.walkA; d[o++] = s.flex; d[o++] = s.swim; d[o++] = s.pick; d[o++] = s.pickA; d[o++] = s.beat; d[o++] = a.fear;
  d[o++] = a.tint; d[o++] = a.clear; d[o++] = a.saddle; d[o++] = a.berried; d[o++] = a.gone ? 0 : a.touch ?? 0; d[o++] = a.light; d[o++] = 0; d[o] = a.seed;
}
export function startMoult(M) {
  const c = M.by.cherry.concat(M.by.amano).filter((a) => a.attached && !a.prey), a = c[(M.rand() * c.length) | 0]; if (!a || M.shell.life > 0) return false;
  a.moulting = true; setState(M, a, 'moult', 14); a.until = M.t + 14; M.log(`${a.species === 'amano' ? 'An Amano' : 'A cherry'} shrimp is moulting`);
  M.highlight(() => [a.x, a.y, a.z], 0.55, 'A shrimp moults', 0.9, 18); if (a.female) M.moulted = M.t + 20; return true;
}
export function frenzy(M) { let n = 0; for (const a of M.by.cherry) if (!a.female && a.attached) { setState(M, a, 'search', 40); a.until = M.t + 40; a.goal = null; n++; } if (n) M.log('Male shrimp are searching the tank'); return n > 0; }

// ---- nerites ----
export function thinkSnail(M, a) {
  const night = M.day < 0.12; a.ok = (n) => n.kind !== 'bed' && n.kind !== 'land' && n.flat > 0.55 && n.y < Math.max(WATER_Y + (night ? 0.35 : -0.1), a.y + 0.02);
  if (!a.wetSeen && a.y > WATER_Y + 0.05) { a.wetSeen = 1; M.log(`${a.name} has climbed out of the water`); } if (a.y < WATER_Y - 0.3) a.wetSeen = 0;
  if (M.t < a.until) return; choose(M, a, [['graze', 0.7 + (night ? 0.3 : 0), 200], ['rest', 0.35, 90], ['climb', night ? 0.25 : 0.08, 200]]);
}
export function moveSnail(M, a, dt) {
  if (a.pend > 0) { a.pend = 0; a.tuck = 1; a.tuckT = M.t + 8 + a.rand() * 14; }
  a.tuck += ((M.t < (a.tuckT || 0) ? 1 : 0) - a.tuck) * ease(M.t < (a.tuckT || 0) ? 5 : 0.5, dt);
  a.going = 0; const v = (a.state === 'rest' ? 0 : a.state === 'climb' ? 0.0115 : 0.0055 + a.active * 0.005) * (1 - a.tuck);
  if (v > 0 && crawl(a, dt, v, 0.35)) { a.node.algae *= 0.3; nextNode(M, a, a.ok, a.state === 'climb' ? [a.x, 9, a.z] : a.y > WATER_Y - 0.1 && M.day > 0.12 ? [a.x, 0, a.z] : null, 1); }
  footing(M, a, dt, [0.42, 0.4, 0.2], 0, 0.02); pose(a, dt, 1.2); a.wave = (a.wave + dt * (0.6 + v * 60)) % 628.3;
}
export function writeSnail(a, d) {
  let o = a.slot * STRIDE * 4; d[o++] = a.x; d[o++] = a.y; d[o++] = a.z; d[o++] = a.len; for (let i = 0; i < 4; i++) d[o++] = a.q[i];
  d[o++] = a.wave; d[o++] = a.tuck; d[o++] = Math.sin(a.wave * 1.3) * 0.05; d[o++] = 0; for (let i = 0; i < 11; i++) d[o++] = 0; d[o] = a.seed;
}
