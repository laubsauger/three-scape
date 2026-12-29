// The dry side: two mimic poison frogs, springtails under them, and a glasswing that sometimes visits.
import { HALF, WATER_Y, TANK } from '../config.js';
import { STRIDE } from './rig.js';
import { clamp, ease, setState, choose, frame, slerp } from './brain.js';
import { BIT, FROG_RIDE } from './smallmesh.js';

const q = [0, 0, 0, 1];
export function landNodes(M) {
  const near = (n) => { let c = 0; for (const b of n.next) if (b.y > WATER_Y + 0.12) c++; return c; };
  const all = M.nav.nodes.filter((n) => !n.wet && n.kind !== 'glass' && n.y > WATER_Y + 0.18 && n.ny > 0.62 && n.y < 10 && near(n) >= 2);
  return all.filter((n) => M.world.ground.isLand(n.x, n.z) || (n.kind === 'hard' && n.x < 0.2)); // the bank and the top of the trunk
}
export function thinkFrog(M, a) {
  const h = M.hour, night = h < 5.7 || h > 21.3, peak = Math.max(Math.exp(-(((h - 7.5) / 1.6) ** 2)), Math.exp(-(((h - 18.5) / 1.8) ** 2)));
  a.resting = a.state === 'sleep'; if (a.leap || M.t < a.until) return;
  if (a.state === 'strike') a.hunger = clamp(a.hunger - 0.05, 0, 1);
  choose(M, a, night ? [['sleep', 1, 300], ['sit', 0.05, 20]] : [['sit', 0.55, 9], ['hop', 0.4 + peak * 0.3 + a.active * 0.2, 1], ['stalk', 0.2 + a.hunger * 0.6, 6], ['soak', 0.08, 40]]);
  if (a.state === 'hop' || a.state === 'soak') hop(M, a);
  if (a.state === 'stalk') { let b = null, d = 1.3; for (const s of M.bits.tails) if (s.live && !s.hidden) { const l = Math.hypot(s.x - a.x, s.y - a.y, s.z - a.z); if (l < d) { d = l; b = s; } } a.target = b; if (b && d > 0.28) hop(M, a, b); }
}
export function hop(M, a, to = null) {
  let best = null, bs = -9; const N = M.landNodes;
  for (let i = 0; i < 60; i++) {
    const n = N[(a.rand() * N.length) | 0], l = Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z); if (l < 0.2 || l > 0.85 || Math.abs(n.y - a.y) > 0.5 || Math.abs(n.x) > HALF.x - 0.2 || Math.abs(n.z) > HALF.z - 0.2) continue;
    const m = M.by.frog.find((f) => f !== a); if (m && Math.hypot(m.x - n.x, m.z - n.z) < 0.3) continue;
    let s = a.rand() - (to ? 3 * Math.hypot(n.x - to.x, n.z - to.z) : 0) + 0.25 * clamp(n.z + 2, 0, 3); if (s > bs) { bs = s; best = n; }
  }
  if (!best) { // out of reach of everything: look wider once in a while instead of sitting forever
    a.stuck = (a.stuck || 0) + 1; if (a.stuck > 25) { a.stuck = 0; best = N.reduce((p, n) => { const l = Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z); return l > 0.3 && (!p || l < Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z)) ? n : p; }, null); }
    if (!best) return;
  }
  a.stuck = 0; const l = Math.hypot(best.x - a.x, best.y - a.y, best.z - a.z); a.leap = { t: -0.45 - a.rand() * 0.3, T: 0.17 + l * 0.14, a: [a.x, a.y, a.z], b: best, h: 0.06 + l * 0.22 };
}
export function moveFrog(M, a, dt) {
  const s = a.anim; let leapT = 0, crouch = 0; a.light = 1;
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; if (!a.leap) hop(M, a); }
  if (a.leap) {
    const w = a.leap, b = w.b; w.t += dt; const dx = b.x - w.a[0], dz = b.z - w.a[2], l = Math.hypot(dx, dz) || 1;
    if (w.t < 0) { const e = ease(9, dt); a.h[0] += (dx / l - a.h[0]) * e; a.h[1] += -a.h[1] * e; a.h[2] += (dz / l - a.h[2]) * e; crouch = 1; }
    else { const k = Math.min(1, w.t / w.T); a.x = w.a[0] + dx * k; a.y = w.a[1] + (b.y - w.a[1]) * k + 4 * w.h * k * (1 - k); a.z = w.a[2] + dz * k; leapT = k < 0.72 ? 1 : 0; a.nx += (b.nx - a.nx) * ease(12, dt); a.ny += (b.ny - a.ny) * ease(12, dt); a.nz += (b.nz - a.nz) * ease(12, dt);
      if (k >= 1) { a.leap = null; a.x = b.x; a.y = b.y; a.z = b.z; s.dip = 1; if (a.state === 'hop' && a.rand() < 0.4) hop(M, a); else if (a.state !== 'soak') setState(M, a, a.state === 'stalk' ? 'stalk' : 'sit', 2 + a.rand() * 14); } }
  } else if (a.state === 'stalk' && a.target?.live) {
    const b = a.target, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, e = ease(5, dt); a.h[0] += (dx / l - a.h[0]) * e; a.h[2] += (dz / l - a.h[2]) * e;
    if (l < 0.3 && a.stateT > 1.2) { s.strike = 1; b.live = false; b.back = M.t + 60 + a.rand() * 200; setState(M, a, 'strike', 2); if (a.rand() < 0.4) { M.log(`${a.name} caught a springtail`); M.highlight(() => [a.x, a.y, a.z], 0.5, 'A frog hunts', 0.75, 6); } }
  }
  s.dip = Math.max(0, (s.dip || 0) - dt * 5); s.strike = Math.max(0, (s.strike || 0) - dt * 9);
  if (M.t > (s.look || 0)) { s.look = M.t + 0.8 + a.rand() * 5; s.lookTo = (a.rand() - 0.5) * 0.9 * (a.rand() < 0.5 ? 0 : 1); }
  s.head += ((a.state === 'sleep' ? 0 : s.lookTo || 0) - s.head) * ease(16, dt);
  s.leap += (leapT - s.leap) * ease(26, dt); s.crouch += (Math.max(crouch, s.dip, a.state === 'sleep' ? 0.9 : 0) - s.crouch) * ease(14, dt);
  s.breath = (s.breath + dt * 6.283 * (a.state === 'sleep' ? 1.2 : 2.6 + a.seed)) % 6283;
  const call = a.calling > M.t && (M.t * 0.125 + a.seed) % 1 < 0.09; s.call = (s.call || 0) + ((call ? 1 : 0) - (s.call || 0)) * ease(14, dt);
  s.throat = 0.22 + 0.22 * Math.sin(s.breath) + s.call * (1.6 + 0.3 * Math.sin(M.t * 60));
  frame(a.h, [a.nx, a.ny, a.nz], q); slerp(a.q, q, ease(10, dt), a.q);
}
export function callBout(M) { const a = M.by.frog.find((f) => !f.female) || M.by.frog[0]; if (a.state === 'sleep') return false; a.calling = M.t + 50; setState(M, a, 'call', 50); M.log(`${a.name} is calling from the bank`); M.highlight(() => [a.x, a.y, a.z], 0.6, 'A frog calls', 0.85, 14); return true; }
export function writeFrog(a, d) {
  let o = a.slot * STRIDE * 4; const s = a.anim, r = FROG_RIDE * a.len; d[o++] = a.x + a.nx * r; d[o++] = a.y + a.ny * r; d[o++] = a.z + a.nz * r; d[o++] = a.len; for (let i = 0; i < 4; i++) d[o++] = a.q[i];
  d[o++] = s.leap; d[o++] = s.crouch; d[o++] = s.throat; d[o++] = s.head; d[o++] = s.breath; for (let i = 0; i < 10; i++) d[o++] = 0; d[o] = a.seed;
}

// ---- springtails: tiny runs, then gone and somewhere else ----
export function initTails(M) { for (const b of M.bits.tails) { const n = M.landNodes[(M.rand() * M.landNodes.length) | 0]; Object.assign(b, { live: true, kind: BIT.springtail, n, x: n.x, y: n.y + 0.004, z: n.z, size: 0.012 + M.rand() * 0.014, yaw: M.rand() * 6.28, run: 0, alpha: 1, kindName: 'springtail' }); } }
export function moveTails(M, dt) {
  for (const b of M.bits.tails) {
    if (!b.live) { if (M.t > b.back) { b.live = true; b.n = M.landNodes[(M.rand() * M.landNodes.length) | 0]; b.x = b.n.x; b.y = b.n.y + 0.004; b.z = b.n.z; } continue; }
    b.hidden = false; b.run -= dt; if (b.run < -2 - b.seed * 5) { b.run = 0.5 + M.rand() * 2; b.yaw += (M.rand() - 0.5) * 2.5; }
    const n = b.n; if (b.run > 0) { const dx = Math.cos(b.yaw) * 0.035 * dt, dz = Math.sin(b.yaw) * 0.035 * dt; b.x += dx; b.z += dz; b.y = n.y + 0.004 - (n.nx * (b.x - n.x) + n.nz * (b.z - n.z)) / n.ny; if (Math.hypot(b.x - n.x, b.z - n.z) > 0.12) { b.yaw = Math.atan2(n.z - b.z, n.x - b.x); } }
    if (M.rand() < dt * 0.02) { const m = M.nav.nearest(b.x + (M.rand() - 0.5) * 0.9, b.y, b.z + (M.rand() - 0.5) * 0.9, (k) => !k.wet && k.ny > 0.62 && k.kind !== 'glass', 1); if (m) { b.n = m; b.x = m.x; b.y = m.y + 0.004; b.z = m.z; b.hidden = true; } }
    frame([Math.cos(b.yaw), 0, Math.sin(b.yaw)], [n.nx, n.ny, n.nz], b.q);
  }
}

// ---- glasswing ----
export function makeButterfly(M, slot) { return { species: 'glasswing', name: 'Glasswing', slot, state: 'away', x: 0, y: 30, z: 0, vx: 0, vy: 0, vz: 0, h: [1, 0, 0], q: [0, 0, 0, 1], flap: 0, ang: 1.2, until: 0, leave: 0, seed: 0.5, len: 0.36 }; }
export function visit(M) { const b = M.butterfly; if (b.state !== 'away') return false; b.x = HALF.x * 0.6; b.y = TANK.h + 4; b.z = 2; b.leave = M.t + 300 + M.rand() * 600; b.state = 'enter'; b.goal = perch(M); M.log('A glasswing butterfly drifted in over the rim'); M.highlight(() => [b.x, b.y, b.z], 1.1, 'A glasswing visits', 1, 25); return true; }
const perch = (M) => { const N = M.perches, n = N[(M.rand() * N.length) | 0]; return { x: n.x, y: n.y + 0.03, z: n.z, n }; };
export function moveButterfly(M, dt) {
  const b = M.butterfly; if (b.state === 'away') return; let open = 0;
  if (b.state === 'rest') {
    b.ang += (1.42 + Math.sin(M.t * 0.7) * 0.06 * (Math.sin(M.t * 0.13) > 0.5 ? 8 : 1) - b.ang) * ease(3, dt); b.vx = b.vy = b.vz = 0; b.pow = 0;
    if (M.t > b.until) { if (M.t > b.leave || M.day < 0.15) { b.state = 'leave'; b.goal = { x: 6, y: TANK.h + 7, z: 3 }; } else { b.state = 'flutter'; b.goal = perch(M); } }
  } else {
    const g = b.goal; let dx = g.x - b.x, dy = g.y - b.y, dz = g.z - b.z; const l = Math.hypot(dx, dy, dz);
    dy += clamp(Math.hypot(dx, dz) * 0.3, 0, 0.8); const m = Math.hypot(dx, dy, dz) || 1, v = 3.6 * clamp(l / 1.4, 0.13, 1), t = M.t;
    const wob = clamp(l, 0, 1); let ux = dx / m * v + Math.sin(t * 2.1) * wob, uy = dy / m * v + Math.sin(t * 5.3) * 1.3 * wob, uz = dz / m * v + Math.cos(t * 1.7) * wob;
    if (b.y < TANK.h && l > 0.4) { const c = M.nav.hard(b.x, b.y, b.z); if (c < 0.6) uy += (0.6 - c) * 6; if (b.y < WATER_Y + 0.7) uy += 3; }
    const e = ease(4, dt); b.vx += (ux - b.vx) * e; b.vy += (uy - b.vy) * e; b.vz += (uz - b.vz) * e; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < TANK.h + 0.3) { b.x = clamp(b.x, -HALF.x + 0.5, HALF.x - 0.5); b.z = clamp(b.z, -HALF.z + 0.5, HALF.z - 0.5); }
    b.flap += dt * 6.283 * (9 + b.vy * 0.8); b.ang = 0.35 + Math.sin(b.flap) * 0.95; const s = Math.hypot(b.vx, b.vz); if (s > 0.2) { const k = ease(5, dt); b.h[0] += (b.vx / s - b.h[0]) * k; b.h[2] += (b.vz / s - b.h[2]) * k; } b.h[1] = 0.25;
    if (l < 0.05) { if (b.state === 'leave') b.state = 'away'; else { b.state = 'rest'; b.until = M.t + 40 + M.rand() * 160; } } if (b.state === 'leave' && b.y > TANK.h + 5) b.state = 'away';
  }
  frame(b.h, [0, 1, 0], q); slerp(b.q, q, ease(6, dt), b.q);
}
export function writeButterfly(b, d) { let o = b.slot * STRIDE * 4; d[o++] = b.x; d[o++] = b.y + 0.02; d[o++] = b.z; d[o++] = b.state === 'away' ? 0 : b.len; for (let i = 0; i < 4; i++) d[o++] = b.q[i]; d[o++] = b.ang; d[o++] = -Math.cos(b.flap) * 0.35 * (b.state === 'rest' ? 0 : 1); for (let i = 0; i < 13; i++) d[o++] = 0; d[o] = b.seed; }
