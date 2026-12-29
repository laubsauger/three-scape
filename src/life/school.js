// Cardinals, rummynoses and hatchetfish: groups that split, merge, swap leaders and change their minds.
import { WATER_Y, HALF, FILTER } from '../config.js';
import { clamp, wrap, setState, toward, avoid, feed, startle, dist } from './brain.js';

/** A shoal is only a shared intention. Fish belong to one, but react to whichever neighbours are really there. */
export function makeShoals(M, species, fish, n) {
  const shoals = [];
  for (let i = 0; i < n; i++) shoals.push({ species, id: i, goal: null, mode: 'drift', until: 0, leader: null, leadUntil: 0, lane: null, step: 0, dir: 1, x: 0, y: 3, z: 0, size: 0, seen: [] });
  fish.forEach((a, i) => { a.shoal = shoals[i % n]; });
  return shoals;
}
const laneNames = ['front', 'arch', 'back'];

function newGoal(M, s) {
  const night = M.day < 0.12, r = M.rand, cm = M.layout;
  // The day has a shape: busy mornings, a rest in the shade at noon, the outflow towards evening, down among the stems before night.
  if (!night) {
    const h = M.hour, bell = (c, w) => Math.exp(-(((h - c) / w) ** 2)), k = r();
    const stream = 0.1 + 0.4 * bell(18, 1.6) + 0.1 * bell(9, 2), rest = stream + 0.5 * bell(13.2, 1.5), late = rest + 0.5 * bell(20.3, 0.9);
    if (k < stream && s.mode !== 'stream') { const f = 2.4 + r() * 3 + s.id * 0.7; return { p: [FILTER.x + FILTER.dx * f, WATER_Y - 0.85 - r() * 0.5, FILTER.z + FILTER.dz * f + (r() - 0.3) * 0.5], mode: 'stream', t: 25 + r() * 35 }; }
    if (k > stream && k < rest && M.shadeSpots.length) return { p: M.shadeSpots[(r() * M.shadeSpots.length) | 0], mode: 'shade', t: 35 + r() * 50 };
    if (k > rest && k < late) { const p = M.nav.open(r, 0.9, 2.2, 0.45, 0.4); return { p, mode: 'shade', t: 40 + r() * 40 }; }
  }
  if (s.species === 'rummynose' && !night && r() < 0.8) { // the travellers: walk a lane, sometimes turning round in the middle
    if (!s.lane || s.step < 0 || s.step >= s.lane.length || r() < 0.12) { s.lane = cm.lanes[laneNames[(r() * r() * 3) | 0]]; s.dir = r() < 0.5 ? 1 : -1; s.step = s.dir > 0 ? 0 : s.lane.length - 1; }
    const p = s.lane[s.step]; s.step += s.dir;
    if (s.step < 0 || s.step >= s.lane.length) { if (r() < 0.6) { s.dir *= -1; s.step += 2 * s.dir; } else s.lane = null; }
    return { p: [p[0] / 10, clamp(p[1] / 10 + (r() - 0.5) * 0.9, 0.8, WATER_Y - 0.7), p[2] / 10 + (r() - 0.5) * 0.7], mode: 'travel', t: 14 + r() * 10 };
  }
  let best = null, bs = -1e9;
  for (let i = 0; i < 12; i++) {
    let p;
    if (i < 4) { const l = cm.lanes[laneNames[(r() * 3) | 0]], q = l[(r() * l.length) | 0]; p = [q[0] / 10 + (r() - 0.5) * 2, q[1] / 10 + (r() - 0.5) * 1.2, q[2] / 10 + (r() - 0.5) * 1.2]; }
    else if (i < 7) { const k = M.hot[(r() * M.hot.length) | 0]; p = [k[0] + (r() - 0.5), k[1] + 0.8 + r() * 0.8, k[2] + (r() - 0.5)]; }
    else p = M.nav.open(r, 0.9, night ? 2.4 : 4.4, 0.45, 0.4);
    p[1] = clamp(p[1], M.nav.bedAt(p[0], p[2]) + 0.6, WATER_Y - 0.8);
    if (M.nav.clear(...p) < 0.35 || !M.nav.reachable(...p)) continue;
    let v = r() * 0.5;
    for (const o of s.seen) v -= 0.35 * Math.exp(-(((p[0] - o[0]) ** 2 + (p[2] - o[2]) ** 2) / 6)); // boredom with recent places
    for (const o of M.shoals) if (o !== s && o.goal) v += (o.species === s.species ? (r() < 0.25 ? 0.4 : -0.35) : -0.2) * Math.exp(-(((p[0] - o.x) ** 2 + (p[2] - o.z) ** 2) / 5));
    v += night ? M.nav.leaf(...p) * 0.8 - p[1] * 0.2 : 0.12 * p[2] / HALF.z; // lower and among stems at night, towards the light and viewer by day
    v -= 0.02 * Math.hypot(p[0] - s.x, p[2] - s.z);
    if (v > bs) { bs = v; best = p; }
  }
  return { p: best || M.nav.open(r, 1, 4, 0.4), mode: night ? 'settle' : r() < 0.45 ? 'relocate' : r() < 0.6 ? 'forage' : 'drift', t: (night ? 200 : 14) + r() * (night ? 400 : 26) };
}
export function thinkShoals(M) {
  for (const s of M.shoals) {
    let x = 0, y = 0, z = 0, n = 0, b = null, bs = -1;
    for (const a of M.by[s.species]) if (a.shoal === s) { x += a.x; y += a.y; z += a.z; n++; const v = a.bold + (a.lead || 0) + a.rand() * 0.5 - (a.food ? 1 : 0); if (v > bs) { bs = v; b = a; } }
    s.size = n; if (!n) { s.goal = null; continue; }
    s.x = x / n; s.y = y / n; s.z = z / n;
    if (!s.leader || s.leader.shoal !== s || M.t > s.leadUntil) { s.leader = b; b.lead = clamp((b.lead || 0) + 0.1, 0, 0.6); s.leadUntil = M.t + 15 + M.rand() * 70; for (const a of M.by[s.species]) a.lead = (a.lead || 0) * 0.97; }
    if (s.fresh) { // frightened: away from it, to a place with some cover
      s.fresh = false; let best = null, bs = -1e9; const ax = s.x - s.from[0], az = s.z - s.from[1], al = Math.hypot(ax, az) || 1;
      for (let i = 0; i < 16; i++) { const p = M.nav.open(M.rand, 0.9, 4, 0.45, 0.4), dx = p[0] - s.x, dz = p[2] - s.z, d = Math.hypot(dx, dz), v = (dx * ax + dz * az) / al / (d + 0.3) - Math.abs(d - 3.6) * 0.3 + M.nav.leaf(...p) * 0.5 - p[1] * 0.08; if (v > bs) { bs = v; best = p; } }
      s.goal = best; s.mode = 'flee'; s.until = M.t + 3 + M.rand() * 1.5; s.calm = M.t + 14 + M.rand() * 12;
    } else if (s.mode === 'flee' && M.t > s.until) { s.mode = 'huddle'; s.until = M.t + 6 + M.rand() * 5; if (M.nav.clear(s.x, s.y, s.z) > 0.4 && M.nav.reachable(s.x, s.y, s.z)) s.goal = [s.x, s.y, s.z]; } // where most of them are
    else if (s.mode === 'huddle' && M.t > s.until) { s.mode = 'drift'; s.until = s.calm; }
    if (s.mode === 'flee' || s.mode === 'huddle') continue;
    const there = s.goal && Math.hypot(s.goal[0] - s.x, s.goal[1] - s.y, s.goal[2] - s.z) < 0.9 + n * 0.012;
    if (there && s.mode === 'relocate') { s.mode = 'drift'; s.until = M.t + 15 + M.rand() * 50; }
    if (!s.goal || M.t > s.until || (there && s.mode === 'travel')) {
      if (s.goal && M.day > 0.15 && M.rand() < (s.species === 'rummynose' ? 0.18 : 0.08) && s.mode !== 'mill' && s.mode !== 'stream') { s.mode = 'mill'; s.until = M.t + 6 + M.rand() * 16; continue; }
      if (s.goal) { s.seen.push(s.goal); if (s.seen.length > 5) s.seen.shift(); }
      const g = newGoal(M, s); s.goal = g.p; s.mode = g.mode; s.until = M.t + g.t;
    }
  }
}
export function thinkSchool(M, a) {
  const night = M.day < 0.12;
  // Splits and merges: a fish that finds itself among another shoal's members joins them.
  if (a.rand() < 0.22 * a.social + 0.05) {
    const c = new Map(); for (const b of M.near(a.x, a.y, a.z, a.len * 4)) if (b.species === a.species && b !== a) c.set(b.shoal, (c.get(b.shoal) || 0) + 1);
    let best = a.shoal, n = (c.get(a.shoal) || 0) + 1.5; for (const [k, v] of c) if (v > n) { n = v; best = k; }
    if (a.shoal.size > 1) a.shoal = best;
  }
  if (a.rand() < 0.0012) a.shoal = M.shoals.filter((s) => s.species === a.species)[(a.rand() * 9) % M.shoals.filter((s) => s.species === a.species).length | 0];
  a.spreadT = night ? 0.35 : 0.6; a.resting = night; a.patternT = a.fear > 0.35 ? 1 : 0;
  if (a.state === 'spar' || a.state === 'eat' || a.state === 'dart' || a.state === 'display') { if (M.t < a.until) return; }
  // A ram coming near closes the ranks; one in a hurry starts a flight, see steerRam.
  for (const b of M.by.ram) if (!night && b.state !== 'sleep' && dist(a, b) < 1.3) a.fear = Math.max(a.fear, 0.42);
  if (a.fear > 0.4) setState(M, a, 'tighten', 2);
  else if (night) setState(M, a, a.rand() < 0.012 ? 'relocate' : 'sleep-hover', 5);
  else if (a.rand() < 0.035 * a.active + 0.01) { // a nip at something on a leaf, a stone or drifting by
    setState(M, a, 'pick', 2.2 + a.rand() * 2);
    a.tx = a.x + Math.cos(a.yaw) * 0.7 + (a.rand() - 0.5) * 0.6; a.tz = a.z + Math.sin(a.yaw) * 0.7 + (a.rand() - 0.5) * 0.6; a.ty = a.y - a.rand() * 0.7 + 0.15;
  } else if (a.rand() < 0.012 * (1.4 - a.social) && a.shoal.mode !== 'stream') setState(M, a, 'dawdle', 3 + a.rand() * 6); // stays behind to look at something, then hurries after the others
  else if (M.t > a.until) setState(M, a, a.shoal.mode, 3);
}
export function steerSchool(M, a) {
  const s = a.shoal, L = a.len, rummy = a.species === 'rummynose', night = M.day < 0.12, t = M.t; a.wash = 0;
  if (feed(M, a, (f) => f.y > M.nav.bedAt(f.x, f.z) + 0.12 || f.age > 25, 2.6 + a.active * 1.6)) return avoid(M, a, 0.35, 0.15);
  if (a.state === 'spar' && a.rival) { // side by side, fins out, circling slowly
    const b = a.rival, side = a.hand, f = Math.atan2(b.wz, b.wx);
    toward(a, b.x + Math.cos(b.yaw + side * 1.5) * L * 0.55, b.y, b.z + Math.sin(b.yaw + side * 1.5) * L * 0.55, 0.9);
    a.face = b.lead1 ? f : b.yaw + 0.12; a.spreadT = 1; a.shimmy = Math.sin(t * 1.7 + a.seed * 9) > 0.4;
    if (t > a.until) { a.rival = null; a.face = null; a.shimmy = false; if (a.lead1 === b.lead1 || !b.rival) setState(M, a, 'drift', 4); else { const run = a.lead1 ? a : b, win = a.lead1 ? b : a; run.rival = win.rival = null; run.face = win.face = null; for (const [q, v] of [[run, 5.5], [win, 4.6]]) { q.dash = v; q.after = q === win ? run : null; q.tx = q.x + (run.x - win.x) * 4 + (a.rand() - 0.5); q.ty = q.y + (a.rand() - 0.5) * 0.5; q.tz = q.z + (run.z - win.z) * 4 + (a.rand() - 0.5); setState(M, q, 'dart', 0.8 + a.rand() * 0.7); } } }
    return avoid(M, a, 0.4, 0.3);
  }
  a.face = null; a.shimmy = false; a.nose = 0;
  if (a.state === 'dart') { const q = a.after; toward(a, q ? q.x : a.tx, q ? q.y : a.ty, q ? q.z : a.tz, a.dash); if (t > a.until) { a.after = null; setState(M, a, 'drift', 2); } return avoid(M, a, 0.5, 0.2); }
  if (a.state === 'display') { // a male shows himself: fins wide, nose a little down, shivering on the spot
    a.face = a.yaw + 0.05 * a.hand; a.wx = a.wy = a.wz = 0; a.ws = 0; a.spreadT = 1; a.nose = -0.22; a.shimmy = Math.sin(t * 2.3 + a.seed * 9) > 0; if (t > a.until) { a.nose = 0; setState(M, a, 'drift', 3); } return avoid(M, a, 0.3, 0.2); }
  if (a.state === 'pick') { const l = toward(a, a.tx, a.ty, a.tz, 1.5); if (l < L * 0.6 || t > a.until) { a.bite = 1; setState(M, a, 'drift', 2); } return avoid(M, a, 0.4, 0.2); }
  let rx = 0, ry = 0, rz = 0, ax = 0, az = 0, cx = 0, cy = 0, cz = 0, n = 0, na = 0;
  const mode = s.mode, loose = night ? 1.5 : (mode === 'forage' ? 1.7 : mode === 'shade' ? 1.4 : mode === 'stream' ? 1.05 : rummy ? 0.95 : 1.25) * (1 - 0.6 * clamp(a.fear * 1.6, 0, 1)), rep = L * 1.25 * loose, sight = L * (night ? 3.5 : 6.5);
  const fx = Math.cos(a.yaw), fz = Math.sin(a.yaw);
  for (const b of M.near(a.x, a.y, a.z, sight)) {
    if (b === a) continue;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) + 1e-4;
    if (d < rep) { const k = (1 - d / rep) * (b.species === a.species ? 1.5 : 2.2) / d; rx -= dx * k; ry -= dy * k * 0.8; rz -= dz * k; }
    if (b.species !== a.species) continue;
    const ahead = 0.65 + 0.45 * (dx * fx + dz * fz) / d; // neighbours in front count more
    if (d < L * 3.6) { const w = ahead * (0.35 + b.speed); ax += Math.cos(b.yaw) * w; az += Math.sin(b.yaw) * w; na += w; }
    const w = ahead * clamp((d / L - 1.6) / 4, 0, 1); cx += dx / d * w; cy += dy / d * w; cz += dz / d * w; n += w;
  }
  const g = s.goal || [0, 3, 2], lead = s.leader === a;
  const own = mode === 'huddle' ? 0.45 : mode === 'flee' ? 0.7 : 1; // everyone keeps a place of his own, a closer one when afraid
  const gx = g[0] - a.x + Math.sin(a.seed * 77) * 0.6 * own, gy = g[1] - a.y + Math.sin(a.seed * 133) * (rummy ? 0.45 : 1.0) * own * (own < 1 ? 0.7 : 1), gz = g[2] - a.z + Math.cos(a.seed * 91) * 0.6 * own;
  const gl = Math.hypot(gx, gy, gz) + 1e-3, wide = { drift: 1.5, forage: 2.3, shade: 1.2, settle: 1.7, mill: 0.9, huddle: 0.15, stream: 0.5 }[mode] ?? 0.35, area = wide * (1 - 0.5 * clamp(a.fear * 1.3, 0, 1));
  const pull = clamp((gl - area) / 1.4, 0, 1) * (lead ? 1.5 : mode === 'flee' || mode === 'huddle' ? 1.3 : mode === 'travel' || mode === 'relocate' ? 0.5 : 0.6) + (gl > 5 ? 0.4 : 0);
  const kA = na > 0 ? (night ? 0.1 : rummy ? 1.15 : mode === 'drift' || mode === 'shade' ? 0.45 : mode === 'forage' ? 0.15 : mode === 'huddle' ? 0.5 : 0.85) * (lead ? 0.3 : 1) / Math.max(na, 1e-3) * clamp(na, 0, 1) : 0;
  const kC = n > 0 ? (rummy ? 0.85 : 0.5) * a.social * 1.4 * (1 + 1.8 * clamp(a.fear * 1.6, 0, 1)) * (mode === 'forage' ? 0.45 : 1) * (lead ? 0.35 : 1) / Math.max(1, n) : 0;
  a.lonely = clamp(a.lonely + (n + na > 0.4 ? -0.1 : 0.05), 0, 1);
  const w1 = t * 0.23 + a.seed * 100, wob = night ? 0.25 : mode === 'forage' ? 1 : mode === 'drift' ? 0.6 : 0.25;
  const nx = Math.sin(w1 * 1.3) + Math.sin(w1 * 2.9 + 1), nz = Math.cos(w1 * 1.1 + 2) + Math.sin(w1 * 2.3), ny = Math.sin(w1 * 0.9 + 4);
  let mx = 0, mz = 0; if (mode === 'mill') { mx = -gz / gl * s.dir; mz = gx / gl * s.dir; }
  a.wx = rx + ax * kA + cx * kC + gx / gl * pull + nx * wob * 0.35 + mx + fx * 0.35;
  a.wy = ry * 0.7 + cy * kC + gy / gl * (pull * 0.8 + 0.12) + ny * wob * 0.15;
  a.wz = rz + az * kA + cz * kC + gz / gl * pull + nz * wob * 0.35 + mz + fz * 0.35;
  // In the jet of the filter the fish hang nose to the current and swim without getting anywhere.
  const river = mode === 'stream' && gl < 2.4; let into = 0;
  if (river) { const c = M.flowAt(a.x, a.y, a.z), v = Math.hypot(c[0], c[2]) + 1e-3, ux = -c[0] / v, uz = -c[2] / v; a.wash = 0.42; into = Math.max(0.3, v * 0.42 / L + (gx * ux + gz * uz) * 1.1); a.wx = a.wx * 0.4 + ux * 1.6; a.wz = a.wz * 0.4 + uz * 1.6; }
  const l = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= l; a.wy = clamp(a.wy / l, -0.6, 0.6); a.wz /= l;
  if (a.state === 'dawdle' && mode !== 'flee') { a.ws = 0.12; a.nose = -0.12; a.lonely = 1; return avoid(M, a, 0.5, 0.4); }
  const base = { drift: 0.5, relocate: 1.15, travel: 1.45, mill: 0.95, settle: 0.12, forage: 0.75, shade: 0.22, flee: 3.4, huddle: 0.55 }[mode] ?? 0.6;
  a.ws = (night ? 0.1 + 0.05 * a.active + (gl > 2.6 ? 0.3 : 0) + (a.state === 'relocate' ? 0.4 : 0) : base * (0.75 + a.active * 0.5) + a.lonely * 1.4 + (mode === 'huddle' ? 0.2 : 0.8) * a.fear) * (0.8 + 0.35 * Math.sin(t * 0.31 + s.id * 2.1) * (mode === 'shade' ? 0 : 1)) * (1 - 0.15 * a.belly) + clamp((gl - 2.5) * 0.12, 0, 0.5);
  if (mode === 'huddle') a.ws += clamp((gl - 0.4) * 2.2, 0, 2.6); // hurry back to the others
  if (river) a.ws = into;
  if (t < a.freeze) a.ws = 0.05;
  avoid(M, a, 0.7, night ? 0.05 : 0.55);
}
export function spar(M) {
  const c = M.by.cardinal, a = c[(M.rand() * c.length) | 0], b = M.near(a.x, a.y, a.z, 1.4).find((q) => q !== a && q.species === 'cardinal' && q.fear < 0.3);
  if (!b || a.fear > 0.3) return false;
  const T = 3 + M.rand() * 4; a.rival = b; b.rival = a; a.lead1 = false; b.lead1 = true;
  setState(M, a, 'spar', T); setState(M, b, 'spar', T + 0.4);
  M.log('Two cardinals are sparring side by side'); M.highlight(() => [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], 0.7, 'Cardinals sparring', 0.8, T);
  return true;
}
export function display(M) {
  const c = M.by.cardinal.concat(M.by.rummynose).filter((a) => !a.female && a.fear < 0.2 && a.state !== 'eat' && a.shoal.mode !== 'travel'), a = c[(M.rand() * c.length) | 0]; if (!a) return false;
  setState(M, a, 'display', 2.5 + M.rand() * 3); return true;
}
const WHY = ['a leaf came down beside them', 'something moved behind the glass', 'a bubble burst', 'one of them saw a shadow', 'a snail let go of the glass'];
export function flash(M, species = M.rand() < 0.65 ? 'cardinal' : 'rummynose') {
  const s = M.shoals.filter((q) => q.species === species && q.size > 5); if (!s.length) return false;
  const k = s[(M.rand() * s.length) | 0], a = k.leader; startle(M, a, a.x + Math.cos(a.yaw), a.z + Math.sin(a.yaw), 1);
  M.log(`The ${species === 'cardinal' ? 'cardinals' : 'rummynoses'} scattered: ${WHY[(M.rand() * WHY.length) | 0]}`); M.highlight(() => [k.x, k.y, k.z], 1.8, 'The school closes ranks', 0.9, 8);
  return true;
}

// ---- hatchetfish ----
export function thinkHatchet(M, a) {
  const night = M.day < 0.12; a.resting = night; a.spreadT = 0.7;
  if (M.t < a.until) return;
  if (!a.home || a.rand() < 0.05) a.home = M.hatchHome;
  setState(M, a, night ? 'night drift' : dist(a, { x: a.home[0], y: a.y, z: a.home[1] }) > 2.4 ? 'regroup' : a.rand() < 0.15 ? 'slip' : 'hold station', 3 + a.rand() * 6);
}
export function steerHatchet(M, a) {
  const hang = WATER_Y - a.top - 0.04 - a.seed * 0.22;
  a.hover = false; a.face = null;
  if (a.air) return;
  const f = a.food, zone = (q) => q.y > WATER_Y - 0.5;
  if (feed(M, a, zone, 4 + a.bold * 3)) {
    if (a.bite === 1) { M.ripple(a.x + Math.cos(a.yaw) * a.len * 0.3, a.z + Math.sin(a.yaw) * a.len * 0.3, 0.13, 0.035); if (f?.kind === 'insect') M.log('A hatchetfish snatched a fly from the surface'); }
    return avoid(M, a, 0.3, 0);
  }
  const h = a.home || M.hatchHome; let rx = 0, rz = 0;
  for (const b of M.near(a.x, a.y, a.z, a.len * 3.2)) if (b !== a) { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) + 1e-3, k = 1 - d / (a.len * 3.2); if (k > 0) { rx -= dx / d * k; rz -= dz / d * k; } }
  const ox = h[0] + Math.sin(a.seed * 50) * 1.5 + Math.sin(M.t * 0.07 + a.seed * 9) * 0.5, oz = h[1] + Math.cos(a.seed * 71) * 0.8;
  const dx = ox - a.x, dz = oz - a.z, d = Math.hypot(dx, dz);
  if (a.state === 'regroup' || d > 2.2 || M.t < a.freeze) { a.wx = dx / d + rx; a.wz = dz / d + rz; a.wy = (hang - a.y) * 2; a.ws = M.t < a.freeze ? 0.2 : 1.2; return avoid(M, a, 0.6, 0.2); }
  // Holds station with its nose in the current, slipping back a little and catching up.
  a.hover = true; const c = M.flowAt(a.x, a.y, a.z); a.face = Math.atan2(-c[2], -c[0]) * 1 + Math.sin(M.t * 0.13 + a.seed * 30) * 0.7;
  a.wx = dx * 0.5 + rx; a.wy = (hang - a.y) * 3; a.wz = dz * 0.5 + rz; const l = Math.hypot(a.wx, a.wy, a.wz) || 1; a.ws = clamp(l * 0.5, 0, M.day < 0.12 ? 0.25 : 0.7); a.wx /= l; a.wy /= l; a.wz /= l;
}
export function jump(M, a) { // a rare leap through the surface: ballistic, body straight, fins shut
  if (a.air || M.nav.hard(a.x + Math.cos(a.yaw) * 1.5, WATER_Y + 0.4, a.z + Math.sin(a.yaw) * 1.5) < 0.6) return false;
  const nx = a.x + Math.cos(a.yaw) * 2, nz = a.z + Math.sin(a.yaw) * 2; if (Math.abs(nx) > HALF.x - 1 || Math.abs(nz) > HALF.z - 1) return false;
  a.air = { vx: Math.cos(a.yaw) * 5.2, vz: Math.sin(a.yaw) * 5.2, vy: 8.5, wet: true };
  M.log('A hatchetfish jumped clear of the water'); M.highlight(() => [a.x, a.y, a.z], 1.2, 'A hatchetfish leaps', 1, 3); return true;
}
export function flyHatchet(M, a, dt) {
  const v = a.air; v.vy -= 60 * dt; a.x += v.vx * dt; a.y += v.vy * dt; a.z += v.vz * dt;
  a.x = clamp(a.x, -HALF.x + 0.3, HALF.x - 0.3); a.z = clamp(a.z, -HALF.z + 0.3, HALF.z - 0.3);
  a.pr = 0; a.pitch += (Math.atan2(v.vy, Math.hypot(v.vx, v.vz)) * 0.8 - a.pitch) * Math.min(1, dt * 14);
  if (v.wet && a.y > WATER_Y) { v.wet = false; M.ripple(a.x, a.z, 0.2, 0.06); }
  if (!v.wet && a.y < WATER_Y - 0.05) { M.ripple(a.x, a.z, 0.26, -0.09); a.air = null; a.speed = 6; a.fear = 0.6; }
}
