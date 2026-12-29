// Everything that clings, walks or crawls: otocinclus, shrimp and nerites move along the surface graph from nav.js.
import { WATER_Y, HALF } from '../config.js';
import { STRIDE } from './rig.js';
import { clamp, ease, setState, choose, frame, slerp, small, current, startle, wrap } from './brain.js';

const q = [0, 0, 0, 1], g = [0, 0, 0];
export function attach(a, node) { a.node = node; a.from = node; a.attached = true; a.nx = node.nx; a.ny = node.ny; a.nz = node.nz; a.x = node.x; a.y = node.y; a.z = node.z; a.fly = null; a.ride = a.rideOn; if (!a.h) a.h = [1, 0, 0]; }

/** Next step on the graph. goal pulls, algae tempts, the way back repels. */
export function nextNode(M, a, ok, goal = null, algae = 0.5) {
  let best = null, bs = -1e9; const c = a.node;
  for (const b of c.next) {
    if (!ok(b) || b === a.from || (a.species === 'oto' && (b.kind !== c.kind || b.nx * c.nx + b.ny * c.ny + b.nz * c.nz < 0.8))) continue; // a flat belly does not go round sharp edges
    const dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z, l = Math.hypot(dx, dy, dz) || 1;
    let s = (dx * a.h[0] + dy * a.h[1] + dz * a.h[2]) / l * (a.anim ? 0.9 : 0.55) + b.algae * algae + a.rand() * 0.45 - (b.user && b.user !== a ? 0.5 : 0);
    if (goal) s += (Math.hypot(goal[0] - c.x, goal[1] - c.y, goal[2] - c.z) - Math.hypot(goal[0] - b.x, goal[1] - b.y, goal[2] - b.z)) / l * 1.3;
    if (s > bs) { bs = s; best = b; }
  }
  if (!best && a.from !== c && ok(a.from)) best = a.from;
  if (best) { if (c.user === a) c.user = null; a.from = c; a.node = best; best.user = a; }
  return !!best;
}
/**
 * Puts a walker on the drawn surface: feels for it with rays under the front, the back and both sides, lays the body along
 * the plane they give and lifts it over bumps. reach: front, back, half width; foot: where the side rays stand; belly: free height; most: how fast it may be lifted, units/s.
 */
export function footing(M, a, dt, reach, foot, belly, most = 9) {
  if (a.node.kind === 'glass' || a.from.kind === 'glass') { a.tn = null; return; }
  const n = [a.nx, a.ny, a.nz], L = a.len;
  if ((a.feel = (a.feel || 0) - dt) <= 0) {
    const e = M.viewer; a.feel = (e && (e[0] - a.x) ** 2 + (e[1] - a.y) ** 2 + (e[2] - a.z) ** 2 > 49 ? 0.24 : 0.09) + 0.03 * a.seed; // from afar nobody sees the feet
    const h = a.h, d = h[0] * n[0] + h[1] * n[1] + h[2] * n[2]; let f = [h[0] - n[0] * d, h[1] - n[1] * d, h[2] - n[2] * d]; const l = Math.hypot(...f) || 1; f = f.map((v) => v / l);
    const s = [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]], [lf, lb, w] = reach.map((v) => v * L), x = foot * L;
    const soft = a.node.top || a.from.top, up = (u, v) => { if (soft) { const c = M.world.canopy(a.x + f[0] * u + s[0] * v, a.z + f[2] * u + s[2] * v, a.y); if (c !== null) return (c - a.y - f[1] * u - s[1] * v) * n[1]; } return M.nav.surface(a.x + f[0] * u + s[0] * v, a.y + f[1] * u + s[1] * v, a.z + f[2] * u + s[2] * v, n[0], n[1], n[2]); };
    { const o = a.lies || [0, 1, 0]; a.lies = a.species === 'oto' && M.nav.facing(a.x, a.y, a.z, o) ? o : null; } // the flat belly of an otocinclus follows the wood itself
    const mid = up(0, 0); if (mid === null) { a.tn = a.lies; a.off = 0; if (!a.lies) return; } else {
    const cap = (v, r) => (v === null ? mid : clamp(v, mid - r, mid + r)), A = cap(up(lf, 0), lf * 0.8), B = cap(up(-lb, 0), lb * 0.8), C = cap(up(x, w), w), D = cap(up(x, -w), w);
    const sx = (A - B) / (lf + lb), sy = (C - D) / (2 * w); // slope of the ground along and across the body
    a.tn = [n[0] - f[0] * sx - s[0] * sy, n[1] - f[1] * sx - s[1] * sy, n[2] - f[2] * sx - s[2] * sy];
    a.off = Math.max((C + D) / 2 - sx * x, mid - belly * L);
    if (a.anim) { const u = 0.52 * L, E = up(-u, 0); a.fall = E === null ? -0.7 : clamp((E - B + sx * (u - lb)) / (0.3 * L), -1, 0.45); } // how the ground runs on under the tail
    }
  }
  { // the rays start from where the body stands now, so over a narrow edge they could turn it round for good: it never leans further than this from the way the wood faces here
    const b = a.node, f = a.from, l = Math.hypot(b.x - f.x, b.y - f.y, b.z - f.z), w = f === b || l < 1e-4 ? 1 : clamp(1 - Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / l, 0, 1);
    let x = f.nx + (b.nx - f.nx) * w, y = f.ny + (b.ny - f.ny) * w, z = f.nz + (b.nz - f.nz) * w; if (a.lies) [x, y, z] = a.lies; const q = Math.hypot(x, y, z); if (q > 0.2) {
      x /= q; y /= q; z /= q; const t = a.tn || n, tl = Math.hypot(...t) || 1, d = (t[0] * x + t[1] * y + t[2] * z) / tl;
      const lean = a.lies ? 0.95 : 0.86, rest = a.lies ? 0.31 : 0.51; if (d < lean) { const o = [t[0] / tl - x * d, t[1] / tl - y * d, t[2] / tl - z * d], ol = Math.hypot(...o) || 1; a.tn = [x * lean + (o[0] / ol) * rest, y * lean + (o[1] / ol) * rest, z * lean + (o[2] / ol) * rest]; }
    }
  }
  if (!a.tn) return;
  const k = ease(a.lies ? 14 : 7, dt), m = clamp(a.off * k, -most * dt, most * dt); a.off -= m; a.x += n[0] * m; a.y += n[1] * m; a.z += n[2] * m;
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
  const x0 = h[0], y0 = h[1], z0 = h[2], round = a.anim ? Math.min(1, (Math.min(1.5, 0.35 + (1 - al) * 2.4) * dt) / Math.max(0.02, Math.acos(al))) : e; // shrimp step round, no faster than their legs
  if (al < -0.95) { const k = a.anim ? 0.3 : 1; h[0] += a.nz * 0.1 * k; h[2] -= a.nx * 0.1 * k; h[1] += 0.05 * k; }
  h[0] += (dx - h[0]) * round; h[1] += (dy - h[1]) * round; h[2] += (dz - h[2]) * round; const hl = Math.hypot(...h) || 1; h[0] /= hl; h[1] /= hl; h[2] /= hl;
  a.turning = Math.hypot(h[0] - hx, h[2] - hz) / dt;
  if (a.anim) { // the front goes round, the hind legs stay where they are, and it walks the way it looks
    const k = a.len * 0.17, s = Math.min(l, v * dt * clamp((al + 0.1) * 1.2, 0.15, 1)); let mx = h[0] * 0.65 + dx * 0.35, my = h[1] * 0.65 + dy * 0.35, mz = h[2] * 0.65 + dz * 0.35; const m = Math.hypot(mx, my, mz) || 1; if (al < 0.2) { mx = h[0]; my = h[1]; mz = h[2]; } else { mx /= m; my /= m; mz /= m; }
    a.x += (h[0] - x0) * k + mx * s; a.y += (h[1] - y0) * k + my * s; a.z += (h[2] - z0) * k + mz * s; a.going = s / dt; return l - s < 0.035 + a.len * 0.12;
  }
  const s = Math.min(l, v * dt * clamp((al - 0.2) * 1.5, 0.04, 1)); // turn first, then go
  a.x += dx * s; a.y += dy * s; a.z += dz * s; a.going = s / dt;
  return l - s < 0.035 || (f !== b && l < 0.02);
}
const pose = (a, dt, rate) => { frame(a.h, [a.nx, a.ny, a.nz], q); let e = ease(rate, dt); if (a.anim) { const w = a.q, r = 2 * Math.acos(Math.min(1, Math.abs(w[0] * q[0] + w[1] * q[1] + w[2] * q[2] + w[3] * q[3]))); e = Math.min(e, ((a.attached ? 2.6 : a.fly?.flick ? 6 : 3.5) * dt) / Math.max(r, 1e-3)); } slerp(a.q, q, e, a.q); }; // a shrimp is never whirled round
export function takeOff(M, a, node, v) { leaveLeaf(a); if (a.node?.user === a) a.node.user = null; a.fly = { to: node, v, t: 0 }; a.attached = false; a.x += a.nx * a.ride; a.y += a.ny * a.ride; a.z += a.nz * a.ride; a.vx = a.nx * 0.3; a.vy = a.ny * 0.3; a.vz = a.nz * 0.3; }
/** Free flight to a node, landing softly. */
export function fly(M, a, dt) {
  const w = a.fly, n = w.to; w.t += dt; if (n.perch) aim(M, n);
  const tx = n.x + n.nx * a.rideOn, ty = n.y + n.ny * a.rideOn, tz = n.z + n.nz * a.rideOn;
  let dx = tx - a.x, dy = ty - a.y, dz = tz - a.z; const l = Math.hypot(dx, dy, dz) || 1e-4;
  // Come in along the normal rather than through the rock.
  const far = clamp(l * 0.45, 0, 0.8); dx += n.nx * far; dy += n.ny * far + far * 0.3; dz += n.nz * far; const m = Math.hypot(dx, dy, dz) || 1;
  const v = w.v * clamp(l / 0.4, 0.25, 1) * (a.anim ? 1 + 0.28 * Math.sin(w.t * 5.5 + a.seed * 9) : 1); let ux = dx / m * v, uy = dy / m * v, uz = dz / m * v;
  const c = M.nav.clear(a.x, a.y, a.z); if (c < 0.22 && l > 0.3) { M.nav.grad(a.x, a.y, a.z, g); const k = (0.22 - c) * 5 * Math.max(0, 1 - (w.tries || 0) * 0.35); ux += g[0] * k; uy += g[1] * k; uz += g[2] * k; }
  if (a.y > WATER_Y - 0.12) uy -= 0.6;
  const e = ease(5, dt); a.vx += (ux - a.vx) * e; a.vy += (uy - a.vy) * e; a.vz += (uz - a.vz) * e;
  a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; a.x = clamp(a.x, -HALF.x + 0.04, HALF.x - 0.04); a.z = clamp(a.z, -HALF.z + 0.04, HALF.z - 0.04); a.y = Math.min(a.y, WATER_Y - 0.06);
  const sp = Math.hypot(a.vx, a.vy, a.vz); a.speed = sp / a.len;
  if (sp > 0.05) { const h = a.h, k = ease(6, dt), s = w.back ? -1 : 1; h[0] += (a.vx / sp * s - h[0]) * k; h[1] += (a.vy / sp * s * (a.swims ? 0.7 : 0.18) - h[1]) * k; /* shrimp paddle with the body level */ h[2] += (a.vz / sp * s - h[2]) * k; }
  const near = clamp(1 - l / 0.35, 0, 1); a.nx = n.nx * near; a.ny = n.ny * near + 1 - near; a.nz = n.nz * near; const nl = Math.hypot(a.nx, a.ny, a.nz) || 1; a.nx /= nl; a.ny /= nl; a.nz /= nl;
  pose(a, dt, 7);
  if (l < 0.05) { a.x -= n.nx * a.rideOn; a.y -= n.ny * a.rideOn; a.z -= n.nz * a.rideOn; a.node = a.from = n; a.attached = true; a.fly = null; a.tn = null; a.feel = 0; a.ride = a.rideOn; a.nx = n.nx; a.ny = n.ny; a.nz = n.nz; if (n.perch) land(M, a, n); return true; }
  if (w.t > 9) { const k = M.nav.nearest(a.x, a.y, a.z, (o) => o.wet && o.kind !== 'land' && o.open, 2) || n; w.to = k; w.t = 3; w.tries = (w.tries || 0) + 1; } // push and pull cancelled out: let the target win
  return false;
}
export const spotNear = (M, a, R, ok) => { for (let t = 0; t < 30; t++) { const n = M.nav.nodes[(a.rand() * M.nav.nodes.length) | 0]; if (ok(n) && Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z) < R && !n.user) return n; } return null; };

// ---- otocinclus ----
export const otoOk = (n) => n.wet && n.kind !== 'bed' && n.kind !== 'land' && n.y < WATER_Y - 0.25 && n.flat > 0.62 && n.open && n.sure !== false;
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
    const n = (a.rand() < 0.4 && leafNear(M, a, 3.5)) || spotNear(M, { ...near, rand: a.rand }, near === a ? 3 : 1, otoOk); if (n) { takeOff(M, a, n, 1.1 + a.rand() * 0.8); setState(M, a, 'hop', 2); }
  }
}
export function moveOto(M, a, dt) {
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; a.fear = clamp(a.fear + 0.4, 0, 1); if (a.attached && a.rand() < 0.5) { const n = spotNear(M, a, 4, otoOk); if (n) takeOff(M, a, n, 2.6); } }
  if (a.fly) { fly(M, a, dt); a.chew = false; a.freq += (2.5 + a.speed * 1.2 - a.freq) * ease(8, dt); a.amp += (0.3 + Math.min(0.7, a.speed * 0.2) - a.amp) * ease(8, dt); }
  else {
    a.speed = 0; const rasp = a.state === 'rasp';
    a.chew = rasp; const stroke = Math.max(0, Math.sin(a.breath * 1.1)); // forward in little strokes, as the mouth rasps
    if (a.leafOn) walkLeaf(M, a, dt, rasp ? 0.02 + 0.05 * stroke : 0, 1.4); else if (rasp && crawl(a, dt, 0.028 + 0.06 * stroke, 1.6)) { a.node.algae *= 0.6; a.hunger = clamp(a.hunger - 0.004, 0, 1); if (!nextNode(M, a, otoOk, null, 1)) a.until = 0; }
    a.amp += (0.06 + (rasp ? 0.1 * stroke : 0) - a.amp) * ease(5, dt); a.freq += (1.1 - a.freq) * ease(5, dt); if (!a.leafOn) footing(M, a, dt, [0.3, 0.45, 0.14], 0.1, 0.02); pose(a, dt, 5);
    if (!a.leafOn && a.node.kind === 'hard') { // came off the wood, or round onto the wrong side of a splinter: it lets go and takes a better place
      const o = a.lies, b = a.node; a.adrift = o && o[0] * b.nx + o[1] * b.ny + o[2] * b.nz > 0.3 ? 0 : a.adrift + dt; if (a.adrift > 0.4) { a.adrift = 0; const n = spotNear(M, a, 3, otoOk); if (n) { takeOff(M, a, n, 1.2); setState(M, a, 'hop', 2); } }
    }
  }
  a.bend += (clamp(Math.sin(M.t * 0.21 + a.seed * 30) * 0.35, -1, 1) * (a.fly ? 0.2 : 1) - a.bend) * ease(2, dt);
  a.x = clamp(a.x, -HALF.x, HALF.x); a.z = clamp(a.z, -HALF.z, HALF.z);
  a.phase = (a.phase + a.freq * dt) % 1; a.yr = 0; small(M, a, dt, false); a.pecBeat = a.fly ? 0.3 : 0.08; a.pecOpen += (0.75 - a.pecOpen) * 0.1 * (a.fly ? 0 : 1);
}
export function writeCling(a, d, writeFish) { // clinging fish are drawn off their contact point
  const x = a.x, y = a.y, z = a.z; if (a.attached) { a.x += a.nx * a.ride; a.y += a.ny * a.ride; a.z += a.nz * a.ride; } writeFish(a, d); a.x = x; a.y = y; a.z = z;
}

// ---- on leaves ----
const spot = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }, tip = { ...spot }, root = { ...spot };
/** A place on a leaf that behaves like a node of the graph. */
const leafNode = (perch, u) => ({ perch, u, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, kind: 'leaf', wet: true, open: true, flat: 1, algae: 0.8, next: [], user: null });
const aim = (M, n) => { M.world.perchAt(n.perch, n.u, M.clock, spot); n.x = spot.x; n.y = spot.y; n.z = spot.z; n.nx = spot.nx; n.ny = spot.ny; n.nz = spot.nz; };
const long = (p) => { let l = 0; for (let i = 1; i < 5; i++) l += Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1], p.pts[i][2] - p.pts[i - 1][2]); return l; };
const fits = (a, p) => !p.user && p.pts[2][1] < WATER_Y - 0.25 && (p.long ||= long(p)) > a.len * 1.1 && p.w > a.len * 0.12 && p.n[2][1] > 0.15;
function land(M, a, n) { a.leafOn = { p: n.perch, u: n.u, side: 0, to: a.rand() < 0.7 ? 0.92 : 0.2, dir: 1 }; n.perch.user = a; a.leafOn.dir = a.leafOn.to > n.u ? 1 : -1; }
export function leaveLeaf(a) { if (a.leafOn) { if (a.leafOn.p.user === a) a.leafOn.p.user = null; a.leafOn = null; } }
const leafNear = (M, a, R) => { const l = M.world.perch; if (!l?.length) return null; for (let t = 0; t < 25; t++) { const p = l[(a.rand() * l.length) | 0], q = p.pts[2]; if (fits(a, p) && Math.hypot(q[0] - a.x, q[1] - a.y, q[2] - a.z) < R && freeWay(M, a, q)) return leafNode(p, 0.25 + a.rand() * 0.6); } return null; };
export function startOnLeaf(M, a) { const n = leafNear(M, a, 6); if (!n) return; if (a.node?.user === a) a.node.user = null; aim(M, n); attach(a, n); land(M, a, n); }
const freeWay = (M, a, q) => { const x = q[0] ?? q.x, y = q[1] ?? q.y, z = q[2] ?? q.z; if (Math.hypot(x - a.x, y - a.y, z - a.z) > 12) return true; for (const k of [0.3, 0.5, 0.7]) if (M.nav.clear(a.x + (x - a.x) * k, a.y + (y - a.y) * k + 0.25, a.z + (z - a.z) * k) < 0.05) return false; return true; };
/** Walks along the midrib and its edges; the feet stay on the leaf while it sways. Returns the speed over the leaf. */
function walkLeaf(M, a, dt, v, turn = 3.2) {
  const w = a.leafOn, p = w.p, L = p.long || long(p); let going = 0;
  if (v > 0) { const d = w.to - w.u, s = Math.min(Math.abs(d), (v * dt) / L); if (Math.abs(d) < 0.02) w.to = -1; else if (w.turned > 0.6) { w.u += Math.sign(d) * s; going = (s * L) / dt; } if (w.to >= 0) w.dir = Math.sign(d) || w.dir; }
  if (w.to < 0) { w.to = w.u > 0.6 ? 0.12 + a.rand() * 0.4 : 0.6 + a.rand() * 0.34; w.edge = (a.rand() - 0.5) * 1.1; } // at the tip it turns, and comes back along the other edge
  w.side += ((w.edge || 0) - w.side) * ease(0.6, dt);
  const M1 = M.world.perchAt, t = M.clock; M1(p, clamp(w.u + 0.04, 0, 1), t, tip); M1(p, clamp(w.u - 0.04, 0, 1), t, root); M1(p, w.u, t, spot);
  let x = tip.x - root.x, y = tip.y - root.y, z = tip.z - root.z; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
  const k = w.side * p.w * Math.sin(Math.PI * clamp(w.u * 0.9 + 0.08, 0, 1)) * 0.6, sx = y * spot.nz - z * spot.ny, sy = z * spot.nx - x * spot.nz, sz = x * spot.ny - y * spot.nx, m = ease(9, dt);
  a.x = spot.x + sx * k; a.y = spot.y + sy * k; a.z = spot.z + sz * k; a.nx += (spot.nx - a.nx) * m; a.ny += (spot.ny - a.ny) * m; a.nz += (spot.nz - a.nz) * m; const q = Math.hypot(a.nx, a.ny, a.nz) || 1; a.nx /= q; a.ny /= q; a.nz /= q;
  if (a.anim) { M1(p, clamp(w.u - w.dir * 0.42 * a.len / L, 0, 1), t, tip); const d = Math.hypot(tip.x - spot.x, tip.y - spot.y, tip.z - spot.z); a.fall = d < 0.02 ? 0 : clamp(((tip.x - spot.x) * spot.nx + (tip.y - spot.y) * spot.ny + (tip.z - spot.z) * spot.nz) / d * 1.4, -1, 0.45); } // the tail follows the curve of the leaf
  const h = a.h, e = ease(turn, dt); x *= w.dir; y *= w.dir; z *= w.dir; w.turned = h[0] * x + h[1] * y + h[2] * z; if (w.turned < -0.9) { const k = a.anim ? 0.03 : 0.12; h[0] += sx * k; h[1] += sy * k; h[2] += sz * k; }
  const was = h[0] + h[2], k2 = a.anim ? Math.min(1, (1.4 * dt) / Math.max(0.02, Math.acos(clamp(w.turned, -1, 1)))) : e; h[0] += (x - h[0]) * k2; h[1] += (y - h[1]) * k2; h[2] += (z - h[2]) * k2; const r = Math.hypot(...h) || 1; h[0] /= r; h[1] /= r; h[2] /= r; a.turning = Math.abs(h[0] + h[2] - was) / dt; return going;
}

// ---- shrimp ----
const L0 = (a) => a.len * 0.4;
export const shrimpOk = (n) => n.wet && n.kind !== 'glass' && n.kind !== 'land' && !n.deep && n.y < WATER_Y - 0.2 && n.flat > 0.5;
/** Somewhere else to go: a leaf or a free stretch of ground, wood or stone, where few others are. */
function elsewhere(M, a, R) {
  if (a.rand() < 0.55) { const n = leafNear(M, a, R); if (n) return n; }
  let best = null, bs = 1e9; for (let i = 0; i < 6; i++) { const n = spotNear(M, a, R, shrimpOk); if (!n || !freeWay(M, a, n)) continue; let k = a.rand(); for (const b of M.near(n.x, n.y, n.z, 1.2)) if (b.anim) k++; if (k < bs) { bs = k; best = n; } } return best;
}
export function thinkShrimp(M, a) {
  const night = M.day < 0.12, amano = a.species === 'amano'; a.resting = a.state === 'hide';
  if (a.gone) return;
  if (a.state === 'moult' || a.state === 'search' || a.fly) { if (M.t < a.until || a.fly) return; }
  // Feeding: food on the ground is smelt, not seen, so it takes a while.
  if (!a.prey && M.t > (a.gaveUp || 0) && a.state !== 'moult' && M.foods.length && a.hunger > 0.15) {
    let best = null, bd = amano ? 7 : 3.5; for (const f of M.foods) if (!f.gone && f.rest && f.age > 6 + a.seed * 40 * (amano ? 0.6 : 1.4)) { const l = Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z); if (l < bd) { bd = l; best = f; } }
    if (best) { a.prey = best; setState(M, a, 'go to food', 30); if (bd > 1.6 && amano) { const n = M.nav.nearest(best.x, best.y, best.z, (k) => shrimpOk(k) && !M.by.amano.some((b) => b !== a && (b.fly?.to === k || Math.hypot(b.x - k.x, b.y - k.y, b.z - k.z) < 0.45)), 2); /* nobody lands on another's back */ if (n) takeOff(M, a, n, 1); } else if (a.leafOn) { const n = M.nav.nearest(a.x, a.y, a.z, shrimpOk, 3); if (n) takeOff(M, a, n, 0.8); } return; }
  }
  if (a.leafOn) { // on a leaf: graze up and down, then on to the next one or down again
    if (M.t < a.until) return; const p = a.leafOn.p, r = a.rand(), next = p.link.filter((i) => typeof i === 'number' && fits(a, M.world.perch[i]));
    if (r < 0.34 && next.length) { setState(M, a, 'swim', 2); takeOff(M, a, leafNode(M.world.perch[next[(a.rand() * next.length) | 0]], 0.3 + a.rand() * 0.5), 0.7); }
    else if (r < 0.5) { const n = elsewhere(M, a, 5); if (n) { setState(M, a, 'swim', 2); takeOff(M, a, n, 0.7 + a.rand() * 0.5); } }
    else setState(M, a, a.rand() < 0.35 ? 'walk' : 'graze', 6 + a.rand() * 18);
    return;
  }
  // Two on one spot: the bolder one drives the other off.
  if (a.state === 'graze' && a.rand() < 0.05) { const b = M.near(a.x, a.y, a.z, 0.4).find((q) => q !== a && q.anim && q.attached && !q.leafOn && q.state !== 'moult'); if (b && a.len * (0.7 + a.bold * 0.6) > b.len) { a.goal = [b.x, b.y, b.z]; setState(M, a, 'search', 1.6); if (b.rand() < 0.45) { b.pend = 0.35; b.pendX = a.x; b.pendZ = a.z; } else { b.until = M.t + 5; b.goal = [2 * b.x - a.x, b.y, 2 * b.z - a.z]; setState(M, b, 'walk', 5); } return; } }
  if (a.prey?.gone) { a.prey = null; a.until = 0; }
  if (!a.mark || M.t - a.mark[3] > 150) { // grazed the same few points for minutes: hop somewhere new
    if (a.mark && Math.hypot(a.x - a.mark[0], a.y - a.mark[1], a.z - a.mark[2]) < 0.3 && a.state !== 'eat') { const n = elsewhere(M, a, 5) || spotNear(M, a, 3, shrimpOk); if (n) { a.mark = null; a.prey = null; setState(M, a, 'swim', 1); takeOff(M, a, n, 1); return; } }
    a.mark = [a.x, a.y, a.z, M.t];
  }
  if (M.t < a.until) return;
  if (a.prey) a.gaveUp = M.t + 90; a.prey = null; a.goal = null;
  choose(M, a, [['graze', 0.62, 14], ['walk', 0.42 + a.active * 0.25 + (night ? 0.2 : 0), 11], ['swim', (amano ? 0.34 : 0.27) + (night ? 0.1 : 0) + a.curious * 0.08, 1], ['hide', night ? 0 : 0.03 + (1 - a.bold) * 0.06, 20]]);
  if (a.state === 'walk') { const n = spotNear(M, a, 3, shrimpOk); a.goal = n && [n.x, n.y, n.z]; }
  if (a.state === 'swim') { a.curious = 0; const n = elsewhere(M, a, amano ? 8 : 5); if (n) takeOff(M, a, n, (0.9 + a.rand() * 0.8) * (amano ? 1.2 : 0.7)); }
}
export function moveShrimp(M, a, dt) {
  const amano = a.species === 'amano'; let flexT = 0.09, swimT = 0, walkT = 0, pickT = 1, archT = 0, tailT = 0, groom = 0; const s0 = a.anim;
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; if (a.attached) flick(M, a, a.pendX, a.pendZ); }
  if (a.fly?.flick) { // tail flip: shoots backwards, then sinks with legs spread
    const w = a.fly, was = w.t; w.t += dt; const k = Math.exp(-dt / 0.22), each = 0.21, end = each * w.n; if (w.t < end && Math.floor(w.t / each) > Math.floor(was / each)) { a.vx += w.dir[0] * 0.75; a.vy += w.dir[1] * 0.75; a.vz += w.dir[2] * 0.75; } /* one to three flips in a row */ a.vx *= k; a.vy = a.vy * k - dt * 0.25; a.vz *= k; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    a.x = clamp(a.x, -HALF.x + 0.05, HALF.x - 0.05); a.z = clamp(a.z, -HALF.z + 0.05, HALF.z - 0.05); a.y = Math.min(a.y, WATER_Y - 0.08);
    const c = M.nav.clear(a.x, a.y, a.z); if (c < 0.12) { M.nav.grad(a.x, a.y, a.z, g); const m = Math.min(0.12 - c, dt * 3); a.x += g[0] * m; a.y += g[1] * m; a.z += g[2] * m; }
    flexT = w.t < end ? (w.t % each < 0.075 ? 1 : 0.12) : 0.1; tailT = w.t < end ? 0 : 0.35; archT = w.t < end ? 0 : 0.2; /* then it uncurls and drifts */ { const h = a.h, k = ease(9, dt), l = Math.hypot(w.dir[0], w.dir[2]) || 1; h[0] += (-w.dir[0] / l - h[0]) * k; h[1] += -h[1] * k; h[2] += (-w.dir[2] / l - h[2]) * k; const m = Math.hypot(...h) || 1; h[0] /= m; h[1] /= m; h[2] /= m; } a.nx += -a.nx * ease(4, dt); a.ny += (1 - a.ny) * ease(4, dt); a.nz += -a.nz * ease(4, dt); pose(a, dt, 5);
    if (w.t > end + 0.35) { const n = M.nav.nearest(a.x, a.y, a.z, shrimpOk, 3); if (n) { a.fly = { to: n, v: 0.55, t: 0, back: false }; } else a.vy -= dt; }
  } else if (a.fly) {
    swimT = 1; flexT = 0.04; pickT = 0.15; archT = 0.12 + 0.1 * Math.sin(s0.beat * 0.5); tailT = clamp(-a.vy * 0.45, -0.4, 0.4) + 0.14 * Math.sin(s0.beat * 0.5 - 1.2); /* stretched out, a slow wave runs through the tail with the strokes */ if (fly(M, a, dt)) setState(M, a, a.prey ? 'go to food' : 'graze', 6 + a.rand() * 10);
  } else {
    const st = a.state;
    // A few steps, then a stop to pick with the claws.
    if ((a.boutT = (a.boutT || 0) - dt) <= 0) { a.step = !a.step; a.pace = 0.55 + a.rand() * 0.95; a.boutT = a.step ? 0.5 + a.rand() * 1.3 : ({ walk: 0.25, 'go to food': 0.2, search: 0.1, hide: 9 }[st] ?? 1.4) * (0.4 + a.rand() * 1.8); }
    let v = !a.step || a.rest > M.t ? 0 : a.pace * a.len * ({ walk: 0.7, 'go to food': 0.95, search: 1.6, graze: 0.42, eat: 0, moult: 0, hide: 0.3 }[st] ?? 0.3);
    if (M.t < a.asideT) { v = a.len * FEEL.pace; tailT = 0.2; }
    a.going = 0; a.turning = 0;
    if (st === 'go to food' && a.prey) {
      const f = a.prey, l = Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z); a.goal = [f.x, f.y, f.z];
      if (l < 0.16 + a.len * 0.35 || f.held === a) { setState(M, a, 'eat', 4); a.until = Math.max(a.until, M.t + 4); }
    }
    if (st === 'eat') { const f = a.prey; if (!f || f.gone) a.until = 0; else { f.mass -= dt * 0.0011; a.hunger = clamp(a.hunger - dt * 0.004, 0, 1); if (f.mass <= 0) f.gone = true; a.until = M.t + 2; if (a.hunger < 0.05) { a.prey = null; a.until = 0; } if (amano && f.kind === 'wafer' && !f.held && f.mass < 0.15 && a.rand() < dt * 0.02) { M.log('An Amano shrimp is making off with a pellet'); f.held = a; const n = spotNear(M, a, 3, shrimpOk); if (n) takeOff(M, a, n, 0.8); } } }
    if (M.t - (a.bump ?? -9) < 0.1 && M.t > (a.bumpT || 0)) { // someone is in the way: waits, or goes round
      a.bumpT = M.t + 1.5 + a.rand() * 2; if (a.leafOn) a.leafOn.to = -1; else if (a.rand() < 0.4) a.rest = M.t + 0.5 + a.rand() * 1.5; else { const h = a.h, s = a.hand; nextNode(M, a, shrimpOk, [a.x - h[0] + (a.ny * h[2] - a.nz * h[1]) * 2 * s, a.y, a.z - h[2] + (a.nx * h[1] - a.ny * h[0]) * 2 * s], 0.1); a.hand = -s; }
    }
    if (M.t - (a.bump ?? -9) < 0.1 && M.t > a.asideT) v *= 0.25; // nobody shoves
    if (a.leafOn) a.going = walkLeaf(M, a, dt, v); else if (v > 0 && crawl(a, dt, v, 5)) {
      if (st === 'graze') { a.node.algae *= 0.85; a.hunger = clamp(a.hunger - 0.002, 0, 1); if (a.rand() < 0.5) a.rest = M.t + a.rand() * 6; }
      if (a.goal && Math.hypot(a.goal[0] - a.x, a.goal[1] - a.y, a.goal[2] - a.z) < 0.2 && st === 'walk') a.until = 0;
      if (!nextNode(M, a, shrimpOk, a.goal, st === 'graze' ? 0.8 : 0.1)) { const n = elsewhere(M, a, 4); if (n) takeOff(M, a, n, 0.9); }
    }
    a.going = Math.max(a.going, Math.min(0.5, a.turning) * a.len * 0.35); walkT = clamp(a.going / (a.len * 0.12), 0, 1); if (walkT > 0.3) pickT = 0.25;
    if (st === 'graze' && !a.step && a.node.sand && a.rand() < dt * 0.35) { const x = a.x + a.h[0] * L0(a), z = a.z + a.h[2] * L0(a); M.grains.push(x, z, 0.05, 0.12); M.world.sand?.dig?.(x, z, 0.12, 0.003); } // turns a grain over
    if (!a.leafOn) footing(M, a, dt, [0.3, 0.34, 0.13], 0.12, 0.05); /* the tail feels the ground too */ pose(a, dt, 7);
    if (st === 'moult') { pickT = 0; flexT = 0.3 + 0.25 * Math.max(0, Math.sin(M.t * 7)) * (a.until - M.t < 3 ? 1 : 0); if (M.t > a.until - 0.05 && a.moulting) { a.moulting = false; M.castShell(a); flick(M, a, a.x + a.h[0], a.z + a.h[2]); setState(M, a, 'hide', 60); } }
    if (st === 'hide') pickT = 0.35;
    archT = clamp((a.fall || 0) + (walkT > 0.3 ? 0.04 * Math.sin(s0.walk) : -0.12 + 0.1 * Math.sin(M.t * 0.6 + a.seed * 97)), -1.2, 0.5); // the back rounds over what lies under it, and works a little while it grazes
    if (M.t > (a.flareT || 0)) { a.flareT = M.t + 6 + a.rand() * 22; a.flare = M.t + 0.35 + a.rand() * 0.5; } if (M.t < a.flare) tailT = 0.32; // lifts the fan now and then
    if (M.t > (a.groomT ??= M.t + a.rand() * 40)) { a.groomT = M.t + 18 + a.rand() * 45; a.groomTo = M.t + 1.4 + a.rand() * 2.2; } if (M.t < a.groomTo && walkT < 0.3 && st !== 'moult') { groom = 1; a.rest = Math.max(a.rest || 0, M.t + 0.2); pickT *= 0.4; } // stops and pulls a feeler through
  }
  a.x = clamp(a.x, -HALF.x + 0.05, HALF.x - 0.05); a.z = clamp(a.z, -HALF.z + 0.05, HALF.z - 0.05);
  const s = a.anim, L = a.len;
  s.flex += (flexT - s.flex) * ease(a.fly?.flick ? 55 : 5, dt); s.swim += (swimT - s.swim) * ease(6, dt); s.walkA += (walkT - s.walkA) * ease(12, dt); a.touch = (a.touch ?? 1) + ((a.attached ? 1 : 0) - (a.touch ?? 1)) * ease(a.attached ? 9 : 30, dt); s.pickA += (pickT - s.pickA) * ease(4, dt);
  s.walk = (s.walk + (a.going || 0) * dt / (L * 0.235) * 6.283) % 6283.2; s.pick = (s.pick + dt * 6.283 * (3.2 + a.seed * 1.4)) % 6283.2; s.beat = (s.beat + dt * 6.283 * (a.fly ? 6 : 1.2)) % 6283.2;
  const hy = Math.atan2(a.h[2], a.h[0]), yr = wrap(hy - (a.hy ?? hy)) / dt; a.hy = hy; a.swayV = (a.swayV || 0) + (81 * (clamp(yr * 0.22, -0.9, 0.9) - (a.sway || 0)) - 5.4 * (a.swayV || 0)) * dt; a.sway = (a.sway || 0) + a.swayV * dt; // the antennae trail in a turn
  // The chain of the abdomen: each part swings after what moves it, the end last.
  const spring = (k, to, w, z) => { const v = `${k}V`; s[v] = (s[v] || 0) + (w * w * (to - (s[k] || 0)) - 2 * z * w * (s[v] || 0)) * dt; s[k] = (s[k] || 0) + s[v] * dt; };
  spring('arch', archT, a.fly ? 9 : 5, 0.45); spring('tail', tailT + clamp((archT - s.arch) * 0.5, -0.3, 0.3), a.fly ? 11 : 7, 0.35); spring('side', clamp(yr * 0.24, -0.6, 0.6), 8, 0.4); s.groom = (s.groom || 0) + (groom - (s.groom || 0)) * ease(5, dt);
  a.light += (M.day ** 0.6 - a.light) * ease(1 / 40, dt);
}
/** What a shrimp makes of a fish close to it. Lengths in units, speeds in units a second, times in seconds. */
const FEEL = { fast: 1.1, brush: 0.03, pace: 1.7, aside: [0.7, 1.5], calm: [2, 5], sit: [2.5, 7] };
const some = (a, [p, q]) => p + a.rand() * (q - p);
/** Some part of a fish comes near: d how deep it touches (negative: how far off), x y z the way it pushes, v how fast it comes, fin whether it is only the tail fin. */
export function felt(M, a, f, d, x, y, z, v, fin) {
  if (a.species === 'snail') { if (d > 0) { a.tuck = Math.max(a.tuck, 0.3); a.tuckT = Math.max(a.tuckT || 0, M.t + 2 + a.rand() * 3); } return; } // draws in its feelers and waits
  if (a.gone || a.state === 'moult' || a.fly?.flick || !a.attached) return;
  const px = a.x - x, pz = a.z - z, calm = M.t < (a.calmT || 0);
  if (f.species === 'oto' && f.attached) { if (d > 0.015 && !calm) hop(M, a, x, z); return; }
  if (d > -0.02 - v * 0.05 && v > FEEL.fast) { flick(M, a, px, pz, 1); start(f, x, z); } // hit, or about to be: away at once
  else if (d > (fin ? FEEL.brush : 0.012) && !calm) hop(M, a, x, z);
  else if (!calm && v > 0.06 && M.t > (a.asideT || 0) + 0.8) { // something slow comes up: the feelers go up, and it steps out of the way
    a.flare = M.t + 0.8; a.groomTo = 0; a.asideT = M.t + some(a, FEEL.aside); a.rest = 0;
    if (a.leafOn) a.leafOn.to = (x * a.h[0] + z * a.h[2]) * a.leafOn.dir > 0 ? 0.95 : 0.05; else nextNode(M, a, shrimpOk, [a.x + x * 2, a.y, a.z + z * 2], 0);
  }
}
/** The fish has felt it too: a small twitch away. */
function start(f, x, z) { if (f.esc > 0 || f.shoal || f.attached) return; f.yr += clamp(-(-Math.sin(f.yaw) * x + Math.cos(f.yaw) * z) * 3, -1.4, 1.4); f.stop = Math.max(f.stop || 0, 0.12); }
/** One short flap of the tail to a free spot a little further on. */
function hop(M, a, x, z) {
  let best = null, bs = -9; M.nav.around(a.x + x * 0.45, a.y, a.z + z * 0.45, 0.5, (n) => { if (!shrimpOk(n) || n.user) return; const u = n.x - a.x, w = n.z - a.z, l = Math.hypot(u, n.y - a.y, w); if (l < 0.25 || l > 0.9) return; const s = (u * x + w * z) / l - Math.abs(l - 0.5) + a.rand() * 0.3; if (s > bs) { bs = s; best = n; } });
  if (!best || bs < 0) return flick(M, a, a.x - x, a.z - z, 1);
  a.prey = null; takeOff(M, a, best, 1.5); a.vx += x * 0.6; a.vy += 0.5; a.vz += z * 0.6; a.anim.flex = Math.max(a.anim.flex, 0.5); a.calmT = M.t + some(a, FEEL.calm); a.rest = M.t + some(a, FEEL.sit);
}
export function flick(M, a, fx, fz, most = 3) {
  if (a.node?.sand) { M.grains.push(a.x, a.z, 0.07, 0.3); M.puff(a.x, a.z, 2); }
  const h = a.h, s = 1.9 + a.rand() * 1.6; if (a.node?.user === a) a.node.user = null;
  if (a.attached) { a.x += a.nx * a.ride; a.y += a.ny * a.ride; a.z += a.nz * a.ride; }
  let ax = a.x - fx, az = a.z - fz; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const back = Math.max(0, -h[0] * ax - h[2] * az + 0.3), bx = -h[0] * 0.75 * back + ax * (1.1 - 0.6 * back), bz = -h[2] * 0.75 * back + az * (1.1 - 0.6 * back); // backwards, as long as that leads away; the calm afterwards is long
  a.calmT = M.t + some(a, FEEL.calm) + 1.5; a.rest = M.t + some(a, FEEL.sit) + 1.5;
  a.vx = bx * s + a.nx * 0.8; a.vy = 1.1 + a.rand() * 0.6 + a.ny * 0.4; a.vz = bz * s + a.nz * 0.8; leaveLeaf(a); a.attached = false; { const l = Math.hypot(a.vx, a.vy, a.vz) || 1; a.fly = { flick: true, t: 0, n: Math.min(most, 1 + ((a.rand() * 2.6) | 0)), dir: [a.vx / l * s, a.vy / l * s * 0.5, a.vz / l * s] }; } a.prey = null; setState(M, a, 'tail-flip', 1);
}
export function writeShrimp(a, d) {
  let o = a.slot * STRIDE * 4; const s = a.anim, r = a.attached ? a.ride : 0;
  d[o++] = a.x + a.nx * r; d[o++] = a.y + a.ny * r; d[o++] = a.z + a.nz * r; d[o++] = a.gone ? 0 : a.len; for (let i = 0; i < 4; i++) d[o++] = a.q[i];
  d[o++] = s.walk; d[o++] = s.walkA; d[o++] = s.flex; d[o++] = s.swim; d[o++] = s.pick; d[o++] = s.pickA; d[o++] = s.beat; d[o++] = a.fear;
  d[o++] = a.tint; d[o++] = a.clear; d[o++] = a.saddle; d[o++] = a.berried; d[o++] = a.gone ? 0 : a.touch ?? 0; d[o++] = a.light; d[o++] = a.sway || 0; d[o++] = a.seed;
  d[o++] = clamp(s.arch || 0, -1.2, 0.5); d[o++] = clamp(s.tail || 0, -0.8, 0.6); d[o++] = clamp(s.side || 0, -0.7, 0.7); d[o] = s.groom || 0;
}
export function startMoult(M) {
  const c = M.by.cherry.concat(M.by.amano).filter((a) => a.attached && !a.prey), a = c[(M.rand() * c.length) | 0]; if (!a || M.shell.life > 0) return false;
  a.moulting = true; setState(M, a, 'moult', 14); a.until = M.t + 14; M.log(`${a.species === 'amano' ? 'An Amano' : 'A cherry'} shrimp is moulting`);
  M.highlight(() => [a.x, a.y, a.z], 0.55, 'A shrimp moults', 0.9, 18); if (a.female) M.moulted = M.t + 20; return true;
}
export function frenzy(M) { let n = 0; for (const a of M.by.cherry) if (!a.female && a.attached) { setState(M, a, 'search', 40); a.until = M.t + 40; a.goal = null; n++; } if (n) M.log('Male shrimp are searching the tank'); return n > 0; }

// ---- nerites ----
/** Where a snail can go: its whole foot lies on stone, wood, glass or bare ground, never on moss or blades, and there is enough of it in one piece. */
export function snailGround(M) {
  const { nav } = M, R = 0.085, free = (x, y, z) => { const c = M.world.canopy?.(x, z, y) ?? -9; return nav.leaf(x, y, z) < 0.35 && !(c > y - 0.1 && c < y + 0.35); };
  const carries = (n) => {
    if (n.kind === 'land' || n.top || n.deep || n.flat < (n.kind === 'hard' ? 0.35 : 0.6)) return false; if (n.kind === 'glass') return true; if (!free(n.x + n.nx * 0.08, n.y + n.ny * 0.08, n.z + n.nz * 0.08)) return false;
    let tx = -n.nz, tz = n.nx; const l = Math.hypot(tx, tz); if (l < 0.1) { tx = 1; tz = 0; } else { tx /= l; tz /= l; } const ux = n.ny * tz, uy = n.nz * tx - n.nx * tz, uz = -n.ny * tx;
    const at = (p, q) => nav.surface(n.x + tx * p + ux * q, n.y + uy * q, n.z + tz * p + uz * q, n.nx, n.ny, n.nz, 0.12, 0.14) ?? 9, a = at(R, 0), b = at(-R, 0), c = at(0, R), d = at(0, -R);
    return Math.max(Math.abs(a + b), Math.abs(c + d)) < 0.1 && Math.max(Math.abs(a - b), Math.abs(c - d)) < 0.18; // no edge, no bump, no step under it
  };
  const good = new Set(nav.nodes.filter(carries)), seen = new Set(); let all = 0;
  for (const n of good) n.ways = new Set(n.next.filter((b) => good.has(b) && (n.kind === 'glass' && b.kind === 'glass' || free((n.x + b.x) / 2 + n.nx * 0.08, (n.y + b.y) / 2 + n.ny * 0.08, (n.z + b.z) / 2 + n.nz * 0.08))));
  for (const n of good) for (const b of n.ways) b.ways.add(n);
  for (const n of good) if (!seen.has(n)) { const part = [n]; seen.add(n); for (const c of part) for (const b of c.ways) if (!seen.has(b)) { seen.add(b); part.push(b); } if (part.length < 20) for (const c of part) c.ways = null; else all += part.length; } // no small islands
  return all;
}
export function thinkSnail(M, a) {
  const night = M.day < 0.12; a.ok = (n) => n.ways && (!a.node?.ways || a.node.ways.has(n)) && n.y < Math.max(WATER_Y + (night ? 0.35 : -0.1), a.y + 0.02);
  if (!a.wetSeen && a.y > WATER_Y + 0.05) { a.wetSeen = 1; M.log(`${a.name} has climbed out of the water`); } if (a.y < WATER_Y - 0.3) a.wetSeen = 0;
  if (a.meal && (a.meal.gone || !a.meal.rest || M.t > a.mealTo)) { if (!a.meal.gone) a.fast = M.t + 200; a.meal = null; }
  if (!a.meal && !a.leafOn && M.t > (a.fast || 0) && M.foods.length && a.node.ways) for (const f of M.foods) if (f.rest && !f.held && Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) < 1.1) { a.meal = f; a.mealTo = M.t + 240; setState(M, a, 'graze', 60); break; } // smells what has come down beside it
  if (M.t < a.until) return; choose(M, a, [['graze', 0.7 + (night ? 0.3 : 0), 200], ['rest', 0.42, 90], ['climb', night ? 0.25 : 0.08, 200]]);
}
/** A broad leaf that lies close enough to creep onto without letting go, and where on it. */
/** A snail that lives on a broad leaf from the start: few of them can be reached from the stone. */
export function snailOnLeaf(M, a) {
  const l = (M.world.perch || []).filter((p) => { if (p.user || p.w < a.len * 0.45 || (p.long ||= long(p)) < 0.5) return false; for (const u of [0.25, 0.5, 0.75]) { M.world.perchAt(p, u, M.clock || 0, spot); if (spot.ny < 0.35 || spot.y > WATER_Y - 0.4 || M.nav.hard(spot.x, spot.y, spot.z) < 0.15) return false; } return true; });
  if (!l.length) return; const n = leafNode(l[(a.rand() * l.length) | 0], 0.5); if (a.node?.user === a) a.node.user = null; aim(M, n); attach(a, n); land(M, a, n); a.leafOn.in = 0.5; a.leafOn.until = M.t + 300 + a.rand() * 900;
}
function leafBeside(M, a) {
  for (const p of M.world.perch || []) {
    if (p.user || p.w < a.len * 0.42 || Math.abs(p.pts[2][0] - a.x) > 1 || Math.abs(p.pts[2][2] - a.z) > 1 || (p.long ||= long(p)) < a.len * 2) continue;
    for (let u = 0.15; u < 0.8; u += 0.05) { M.world.perchAt(p, u, M.clock, spot); if (spot.ny > 0.2 && Math.hypot(spot.x - a.x, spot.y - a.y, spot.z - a.z) < 0.2) return leafNode(p, u); }
  }
  return null;
}
export function moveSnail(M, a, dt) {
  if (a.pend > 0) { a.pend = 0; a.tuck = 1; a.tuckT = M.t + 8 + a.rand() * 14; }
  a.tuck += ((M.t < (a.tuckT || 0) ? 1 : 0) - a.tuck) * ease(M.t < (a.tuckT || 0) ? 5 : 0.5, dt);
  a.going = 0; const v = (a.state === 'rest' ? 0 : a.state === 'climb' ? 0.02 : 0.011 + a.active * 0.009) * (1 - a.tuck); // one to two millimetres a second
  if (a.leafOn) { // over a broad leaf and off again where it came on, always clear of the narrow ends
    const w = a.leafOn, leave = M.t > w.until; if (leave) w.to = w.in; walkLeaf(M, a, dt, v, 0.35); w.to = leave ? w.in : clamp(w.to, 0.22, 0.76); w.edge = clamp(w.edge || 0, -0.3, 0.3);
    if (leave && Math.abs(w.u - w.in) < 0.03) { const n = M.nav.nearest(a.x, a.y, a.z, (n) => n.ways && Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z) < 0.3, 1); if (n) { leaveLeaf(a); a.node = a.from = n; a.tn = null; } else w.until = M.t + 120; }
    pose(a, dt, 1.2); a.wave = (a.wave + dt * (0.6 + v * 60)) % 628.3; return;
  }
  if (a.node.perch) aim(M, a.node);
  if (!M.snailLeaves) { // broad leaves that touch ground a snail can crawl on
    M.snailLeaves = []; const N = M.nav.nodes.filter((n) => n.ways && n.wet); for (const p of M.world.perch || []) if (p.w >= 0.075 && (p.long ||= long(p)) > 0.4) for (let u = 0.2; u < 0.78; u += 0.06) { M.world.perchAt(p, u, M.clock, spot); if (spot.ny < 0.2) continue; const n = N.find((n) => Math.hypot(n.x - spot.x, n.y - spot.y, n.z - spot.z) < 0.2); if (n) { M.snailLeaves.push({ p, n }); break; } }
  }
  if (a.wants && (M.t > a.wantsTo || a.wants.p.user)) a.wants = null;
  if (!a.wants && !a.meal && M.t > (a.wantsT ??= M.t + a.rand() * 120)) { a.wantsT = M.t + 240 + a.rand() * 400; const l = M.snailLeaves.filter((q) => !q.p.user && q.p.w >= a.len * 0.42 && a.node.ways?.size && Math.hypot(q.n.x - a.x, q.n.y - a.y, q.n.z - a.z) < 3); if (l.length) { a.wants = l[(a.rand() * l.length) | 0]; a.wantsTo = M.t + 420; } }
  const f = a.meal, eats = f && !f.gone && Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) < a.len * 0.6 + 0.06; if (eats) { f.mass -= dt * 0.0007; if (f.mass <= 0.002) f.gone = true; }
  if (v > 0 && !eats && crawl(a, dt, v, 0.35)) {
    if (a.node.perch) { const n = a.node; if (n.perch.user) { a.node = a.from; return; } land(M, a, n); a.leafOn.in = n.u; a.leafOn.until = M.t + 240 + a.rand() * 500; return; }
    if (!f && (a.wants || a.rand() < 0.5)) { const n = leafBeside(M, a); if (n) { a.wants = null; a.node = n; aim(M, n); a.tn = null; return; } }
    a.node.algae *= 0.3; nextNode(M, a, a.ok, f ? [f.x, f.y, f.z] : a.wants ? [a.wants.n.x, a.wants.n.y, a.wants.n.z] : a.state === 'climb' ? [a.x, 9, a.z] : a.y > WATER_Y - 0.1 && M.day > 0.12 ? [a.x, 0, a.z] : null, 1);
  }
  if (!a.node.perch) footing(M, a, dt, [0.42, 0.4, 0.2], 0, 0.02, 0.05); pose(a, dt, 1.2); a.wave = (a.wave + dt * (0.6 + v * 60)) % 628.3;
}
export function writeSnail(a, d) {
  let o = a.slot * STRIDE * 4; d[o++] = a.x; d[o++] = a.y; d[o++] = a.z; d[o++] = a.len; for (let i = 0; i < 4; i++) d[o++] = a.q[i];
  d[o++] = a.wave; d[o++] = a.tuck; d[o++] = Math.sin(a.wave * 1.3) * 0.05; d[o++] = 0; for (let i = 0; i < 11; i++) d[o++] = 0; d[o] = a.seed;
}
