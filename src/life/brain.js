// The parts every animal shares: traits and needs, utility choice, the swimming motor, fear, eating, and writing to the rig.
import { HALF, WATER_Y, FILTER } from '../config.js';
import { STRIDE } from './rig.js';

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const g = [0, 0, 0];

/** Same field as currentAt() in core/medium.js. */
export function current(x, y, z, t, flow, out) {
  const a = x * 0.33 - t * 0.55 + z * 0.21, b = z * 0.47 + t * 0.37 + y * 0.31, c = x * 0.81 + y * 0.4 - t * 1.13;
  const k = (Math.sin(t * 0.11 + x * 0.12) * 0.35 + 0.8) * flow, up = (v, p, q) => { v = clamp((v - p) / (q - p), 0, 1); return v * v * (3 - 2 * v); };
  const qx = x - FILTER.x, qz = z - FILTER.z, s = qx * FILTER.dx + qz * FILTER.dz, w = qz * FILTER.dx - qx * FILTER.dz, far = Math.max(0, s), r = far * 0.22 + 0.7;
  const jet = Math.exp(-(w * w) / (r * r)) * up(s, -0.8, 0.3) / (far * 0.11 + 1) * up(y, 3.2, 6);
  out[0] = (Math.sin(a) * 0.4 + Math.sin(c) * 0.22 + 0.6 - 1.15 * up(y, 1.5, 5.5) - jet * 1.1) * k; out[1] = Math.cos(b + a) * 0.12 * k; out[2] = (Math.cos(b) * 0.4 + jet * 0.35 + Math.sin(c * 1.3 + 1) * 0.22) * k;
  return out;
}

export function makeAgent(M, species, i, slot, len, rand) {
  const tr = () => clamp(0.5 + (rand() + rand() + rand() - 1.5) * 0.55, 0.05, 0.95);
  return {
    species, i, slot, name: '', rand, x: 0, y: 3, z: 0, yaw: rand() * 6.28, pitch: 0, roll: 0, yr: 0, pr: 0, speed: 0, sx: 0, sy: 0, sz: 0,
    baseLen: len, len: len * (0.92 + rand() * 0.16), female: rand() < 0.5 ? 1 : 0, seed: rand(),
    bold: tr(), active: tr(), social: tr(), aggro: tr(), hand: rand() < 0.5 ? -1 : 1,
    hunger: 0.25 + rand() * 0.4, energy: 0.6 + rand() * 0.4, fear: 0, curious: rand(), lonely: 0, mood: rand(),
    state: 'idle', stateT: 0, until: 0, score: 0, nextThink: rand(), nextSteer: rand() * 0.08,
    wx: 1, wy: 0, wz: 0, ws: 0.4, face: null, hover: false, nose: 0, // steering output
    phase: rand(), freq: 1, amp: 0, bend: 0, kick: 0, kt: rand(), peak: 0, pec: rand() * 6, pecBeat: 0.5, pecOpen: 0.2, spread: 0.6, spreadT: 0.6,
    ex: 0, ey: 0, etx: 0, ety: 0, et: 0, mouth: 0, gill: 0, bite: 0, breath: rand() * 6, breathRate: 1.6 + rand() * 1.3,
    esc: 0, pend: 0, pendX: 0, pendZ: 0, freeze: 0, light: 1, pattern: 0, patternT: 0, belly: 0, qw: 1, qx: 0, qy: 0, qz: 0, blend: 1, fq: [0, 0, 0, 1],
    food: null, away: 0, dead: false,
  };
}
export const setState = (M, a, s, dwell = 3) => { if (a.state !== s) { a.state = s; a.stateT = 0; } a.until = M.t + dwell; };

/** Utility choice with noise, 15% inertia and a weighted pick among the best three. opts: [[name, score, dwell], ...] */
export function choose(M, a, opts) {
  let top = opts.map((o) => [o[0], Math.max(0, o[1] * (0.95 + a.rand() * 0.1) + (a.rand() - 0.5) * 0.06), o[2] || 5]).sort((p, q) => q[1] - p[1]);
  const cur = top.find((o) => o[0] === a.state);
  if (cur && top[0][1] < cur[1] * 1.15 && a.rand() < 0.5) { a.until = M.t + cur[2] * 0.6; return a.state; }
  top = top.slice(0, 3).filter((o) => o[1] > top[0][1] * 0.5);
  let k = a.rand() * top.reduce((s, o) => s + o[1], 0), i = 0;
  while (i < top.length - 1 && (k -= top[i][1]) > 0) i++;
  setState(M, a, top[i][0], top[i][2] * (0.6 + a.rand() * 0.9));
  return a.state;
}

/** Slow variables, about once a second per animal. */
export function needs(M, a, dt) {
  a.hunger = clamp(a.hunger + dt / 25000 * (0.7 + a.active * 0.6), 0, 1);
  a.energy = clamp(a.energy + (a.resting ? dt / 1800 : -dt / (9000 + 9000 * M.day) * (0.5 + a.speed)), 0, 1);
  a.fear *= Math.exp(-dt / (a.species === 'oto' ? 120 : a.shoal ? 22 - 14 * a.bold : 24)); // the bold calm down first
  a.curious = clamp(a.curious + dt / 400, 0, 1);
  a.belly *= Math.exp(-dt / 1500);
  a.mood = clamp(a.mood + (a.rand() - 0.5) * 0.02, 0, 1);
}

export function toward(a, x, y, z, speed) {
  const dx = x - a.x, dy = y - a.y, dz = z - a.z, l = Math.hypot(dx, dy, dz) || 1;
  a.wx = dx / l; a.wy = dy / l; a.wz = dz / l; a.ws = speed; return l;
}

/** Bends the wish around rock, glass, bed, surface and dense planting. look: seconds ahead. */
export function avoid(M, a, look = 0.7, plants = 0.5) {
  const n = M.nav, L = a.len, m = a.margin, clr = a.low ? n.clearLow : n.clear, f = Math.cos(a.yaw), h = Math.sin(a.yaw), r = 0.25 + a.speed * L * look;
  let c = clr(a.x, a.y, a.z), px = a.x, py = a.y, pz = a.z, k = clamp((m * 2.2 - c) / (m * 2.2), 0, 1) * 1.3;
  const q = clr(a.x + f * r, a.y + a.wy * r * 0.6, a.z + h * r);
  if (q < m * 1.6 && q < c + 0.02) { px += f * r; pz += h * r; py += a.wy * r * 0.6; k = Math.max(k, clamp((m * 1.6 - q) / m, 0, 1.6) * 1.5); }
  if (k > 0) {
    n.grad(px, py, pz, g, clr);
    // Head-on: slide to the favourite side instead of stalling against the wall.
    const into = g[0] * a.wx + g[2] * a.wz;
    if (into < -0.7) { const s = a.hand * (1 + into) + a.hand * 0.6; g[0] += -a.wz * s; g[2] += a.wx * s; }
    a.wx += g[0] * k; a.wy += g[1] * k * 0.7; a.wz += g[2] * k;
  }
  const top = WATER_Y - a.top;
  if (a.y > top - 0.35) a.wy -= clamp((a.y - top + 0.35) / 0.35, 0, 1.4) * 0.8;
  if (plants > 0) {
    const here = n.leaf(a.x, a.y, a.z);
    if (here > 0.25) { // inside a clump: out on the thin side, slowly and with the fins held in, unless it flees
      const e = 0.25, k = clamp((here - 0.25) * 2.4, 0, 1.4), u = n.leaf(a.x - e, a.y, a.z) - n.leaf(a.x + e, a.y, a.z), v = n.leaf(a.x, a.y - e, a.z) - n.leaf(a.x, a.y + e, a.z), w = n.leaf(a.x, a.y, a.z - e) - n.leaf(a.x, a.y, a.z + e), m = Math.hypot(u, v, w) || 1;
      a.wx += (u / m) * k; a.wy += (v / m) * k * (a.low ? 0 : 0.8); a.wz += (w / m) * k; a.spreadT = Math.min(a.spreadT, 0.15); a.ws = Math.min(a.ws, 1.1);
    }
    const there = n.leaf(a.x + f * r * 1.3, a.y, a.z + h * r * 1.3);
    if (there > 0.12) {
      const w = clamp(there * 1.8, 0, 1.3) * plants, l = n.leaf(a.x + (f * 0.6 + h) * r, a.y, a.z + (h * 0.6 - f) * r), rr = n.leaf(a.x + (f * 0.6 - h) * r, a.y, a.z + (h * 0.6 + f) * r);
      const s = l < rr ? 1 : -1; a.wx += h * s * w * 1.2; a.wz -= f * s * w * 1.2; if (there > here) a.wy += w * 0.4;
    }
  }
  const l = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= l; a.wy /= l; a.wz /= l;
}

export function startle(M, a, fromX, fromZ, strength = 1, delay = 0) {
  if (a.esc > 0 || a.pend > 0 || a.air) return;
  a.pend = Math.max(0.001, delay + 0.008 + a.rand() * 0.02); a.pendX = fromX; a.pendZ = fromZ; a.pendS = strength;
}
function fireStartle(M, a) {
  let away = Math.atan2(a.z - a.pendZ, a.x - a.pendX); const s = a.shoal;
  if (s) { // the school opens round the threat like a fountain: each fish leaves on its own side of the line to the middle
    const mid = Math.atan2(s.z - a.pendZ, s.x - a.pendX), side = Math.sign(wrap(away - mid)) || a.hand; away += side * (0.35 + a.rand() * 0.55);
    if (a.pendS > 0.35 && M.t - (s.alarm ?? -99) > 6) { s.alarm = M.t; s.from = [a.pendX, a.pendZ]; s.fresh = true; M.scareT = M.t; }
  } else away += (a.rand() - 0.5) * 1.3;
  a.escYaw = away; a.esc = a.esc0 = s ? 0.95 + a.rand() * 0.35 : 0.55; a.escDir = Math.sign(wrap(away - a.yaw)) || 1; a.escV = (s ? 11 + a.rand() * 8 : 7 + a.rand() * 5) * clamp(a.pendS, 0.35, 1.2);
  a.fear = clamp(a.fear + 0.55 * a.pendS, 0, 1); a.freeze = s ? 0 : M.t + 0.6 + a.rand() * 2.5; a.food = null; a.rival = null; if (s && (a.state === 'spar' || a.state === 'eat')) a.until = 0;
  if (a.attached) M.detach(a);
  // The alarm runs on from neighbour to neighbour as a wave, about eight units a second, and everyone flees the same thing.
  for (const b of M.near(a.x, a.y, a.z, s ? 1.5 : 1.1)) if (b !== a && b.swims && b.esc <= 0 && M.t - (b.scared ?? -9) > 2.5 && a.rand() < 0.9 * a.pendS) {
    const own = b.species === a.species; startle(M, b, s ? a.pendX : a.x - Math.cos(away), s ? a.pendZ : a.z - Math.sin(away), a.pendS * (own ? 0.95 : 0.5), dist(a, b) * 0.12 + a.rand() * 0.03);
  }
  a.scared = M.t;
}

/** The motor: turns the wish into kicks, glides, turns, banking and fin work. Runs every frame. */
export function swim(M, a, dt) {
  const L = a.len, sp = a.gait;
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; fireStartle(M, a); }
  let ty = a.yaw, maxTurn = sp.turn, rate = 7, bendT, ampT, freqT, tp = 0;
  const flat = Math.hypot(a.wx, a.wz);
  if (a.face !== null) ty = a.face; else if (flat > 0.2) ty = Math.atan2(a.wz, a.wx);
  if (a.esc > 0) {
    a.esc -= dt; const early = a.esc > a.esc0 - 0.07;
    ty = a.escYaw; maxTurn = 26; rate = 38; if (!early && a.shoal) { a.esc4 = (a.esc4 || 0) - dt; if (a.esc4 <= 0) { a.esc4 = 0.08; const f = 0.35 + a.speed * L * 0.12, x = a.x + Math.cos(ty) * f, z = a.z + Math.sin(ty) * f; if (M.nav.clear(x, a.y, z) < a.margin) { M.nav.grad(x, a.y, z, g); const k = Math.cos(ty) * g[2] - Math.sin(ty) * g[0]; a.escYaw = wrap(ty + (Math.sign(k) || a.hand) * 0.5); } } } // slides along a wall instead of into it
    if (!early && a.escV) { a.speed = Math.max(a.speed, a.escV); a.escV = 0; }
    a.speed *= Math.exp(-dt / (a.shoal ? 0.42 : 0.28)); ampT = early ? 0.2 : 1.25; freqT = 6 + a.speed * 0.9;
    a.kt = 0.5;
  } else if (sp.style === 'burst') {
    a.kt -= dt;
    if (a.kick > 0) { a.kick -= dt; a.speed += (a.peak - a.speed) * ease(11, dt); ampT = 0.62 + Math.min(0.6, a.peak * 0.16); freqT = clamp(a.peak / 0.62, 2.6, 13); }
    else {
      a.speed *= Math.exp(-dt / (sp.glide || 0.85)); ampT = 0.16; freqT = Math.max(0.9, a.speed * 0.8);
      if (a.kt <= 0 && a.ws > 0.1 && a.speed < a.ws * 0.82) { a.peak = a.ws * (1.2 + a.rand() * 0.4); a.kick = 0.14 + a.rand() * 0.14 + (a.ws < 1 ? 0.06 : 0); a.kt = (a.ws > 2 ? 0.2 : 0.4) + a.rand() * 0.65; }
    }
  } else if (sp.style === 'row') {
    a.speed += ((a.face !== null || a.hover ? 0 : a.ws * (0.7 + 0.6 * Math.max(0, Math.sin(a.pec))) * (0.85 + 0.3 * Math.sin(M.t * 0.7 + a.seed * 60))) - a.speed) * ease(a.ws > a.speed ? 3.2 : 2, dt); // each stroke of the pectorals shoves a little
    const k = clamp((a.speed - 0.7) / 1.6, 0, 1); ampT = 0.1 + k * 0.95; freqT = 0.8 + a.speed / 0.62 * k + 0.4;
  } else {
    a.speed += ((a.hover ? 0 : a.ws) - a.speed) * ease(a.ws > a.speed ? 7 : 4, dt);
    const go = Math.max(a.speed, Math.hypot(a.sx, a.sy, a.sz) / L);
    ampT = 0.05 + clamp(go / 1.8, 0, 1) * 0.85; freqT = 1.2 + go / 0.62;
  }
  if (a.low && a.esc <= 0) maxTurn = Math.min(maxTurn, 0.35 + a.speed * 1.5); // a fish on the ground turns by swimming, not on the spot
  if (sp.style === 'burst' && a.esc <= 0) maxTurn *= a.kick > 0 ? 1.25 : 0.72; // the tail beat carries it round, the glide straightens out
  if (a.shimmy) { ampT = 0.75; freqT = 5.5; }
  // Turning: spring towards the wanted heading, limited, so nothing ever snaps.
  const err = wrap(ty - a.yaw), slow = a.speed < 0.5 ? 1.35 : 1;
  a.yr += (clamp(err * (a.esc > 0 ? 22 : 3.6), -maxTurn * slow, maxTurn * slow) - a.yr) * ease(rate, dt);
  a.yaw = wrap(a.yaw + a.yr * dt);
  tp = clamp(Math.asin(clamp(a.wy, -1, 1)) * clamp(0.25 + a.speed * 0.5, 0, 1), -sp.pitch, sp.pitch) + a.nose + (a.low ? a.tilt || 0 : 0) + Math.sin(M.t * 0.9 + a.seed * 40) * 0.035;
  a.pr += ((tp - a.pitch) * 5 - a.pr) * ease(8, dt); a.pitch += a.pr * dt;
  a.roll += (clamp(a.yr * a.speed * 0.09, -0.3, 0.3) + (a.lean || 0) - a.roll) * ease(4, dt);
  bendT = clamp(a.yr / Math.max(0.9, a.speed) * 0.62, -1.5, 1.5);
  if (a.esc > a.esc0 - 0.07) bendT = a.escDir * 2.6;
  a.bend += (bendT - a.bend) * ease(a.esc > 0 ? 40 : 9, dt);
  a.amp += (ampT * (0.9 + a.seed * 0.2) - a.amp) * ease(a.kick > 0 ? 16 : 6, dt);
  a.freq += (freqT - a.freq) * ease(9, dt);
  a.phase = (a.phase + a.freq * dt) % 1;

  // Travel: forward along the nose, plus small sculled corrections and the drift of the water.
  const cp = Math.cos(a.pitch), v = a.speed * L * dt, still = a.face !== null || a.hover;
  const kx = still ? a.wx * a.ws * L : 0, kz = still ? a.wz * a.ws * L : 0, ky = a.wy * a.ws * L * (still ? 1 : 0.45);
  const e = ease(2.6, dt);
  const clr = a.low ? M.nav.clearLow : M.nav.clear;
  const margin = a.free > M.t ? a.margin * (a.deep > 4 ? 0.02 : 0.45) : a.margin; // squeezing out of a tight spot
  let c = clr(a.x, a.y, a.z), sx = kx, sy = ky, sz = kz;
  if (c < margin) { M.nav.grad(a.x, a.y, a.z, g, clr); const k = (margin - c) * 2.4; sx += g[0] * k; sy += g[1] * k; sz += g[2] * k; }
  a.sx += (sx - a.sx) * e; a.sy += (sy - a.sy) * e; a.sz += (sz - a.sz) * e;
  const w = (a.drift ||= [0, 0, 0]); if (!(M.t < a.driftT)) { a.driftT = M.t + 0.1 + 0.05 * a.seed; current(a.x, a.y, a.z, M.t, M.flow, w); } // the water changes slowly
  const dr = 0.045 * (sp.drift ?? 1) + (a.wash || 0);
  a.x += Math.cos(a.yaw) * cp * v + (a.sx + w[0] * dr) * dt; a.z += Math.sin(a.yaw) * cp * v + (a.sz + w[2] * dr) * dt;
  a.y += Math.sin(a.pitch) * v + (a.sy + w[1] * dr) * dt;
  if (!a.air) {
    const top = WATER_Y - a.top; if (a.y > top) a.y -= Math.min(a.y - top, 1.5 * dt + (a.y - top) * 0.3);
    c = clr(a.x, a.y, a.z);
    const hard = margin * 0.55;
    if (c < hard) { M.nav.grad(a.x, a.y, a.z, g, clr); const k = Math.min(hard - c, 3 * dt + 0.004); a.x += g[0] * k; a.y += g[1] * k; a.z += g[2] * k; if (c < hard * 0.6) a.speed *= Math.exp(-dt * 6); }
    a.x = clamp(a.x, -HALF.x + 0.06, HALF.x - 0.06); a.z = clamp(a.z, -HALF.z + 0.06, HALF.z - 0.06); a.y = clamp(a.y, M.nav.bedAt(a.x, a.z) + 0.05, WATER_Y - 0.02);
  }
  const q = a.q || (a.q = [0, 0, 0, 1]); quat(a.yaw, a.pitch, a.roll, q);
  if (a.blend < 1) { a.blend = Math.min(1, a.blend + dt * 2.6); slerp(a.fq, q, a.blend * a.blend * (3 - 2 * a.blend), q); }
  small(M, a, dt, still);
}
/** Eyes, gills, mouth, fins, light adaptation. */
export function small(M, a, dt, still) {
  const sp = a.gait;
  if (M.t > a.et) { a.et = M.t + 0.4 + a.rand() ** 2 * 2.6; const w = a.rand() < 0.3 ? 0.15 : 1; a.etx = (a.rand() - 0.5) * 0.85 * w; a.ety = (a.rand() - 0.55) * 0.65 * w; }
  const lead = clamp(a.yr * 0.22, -0.45, 0.45);
  a.ex += (a.etx - lead - a.ex) * ease(24, dt); a.ey += (a.ety - a.pitch * 0.5 - a.ey) * ease(24, dt);
  a.breath += dt * a.breathRate * (1 + a.fear * 0.9 + a.speed * 0.15) * 6.283;
  a.bite = Math.max(0, a.bite - dt * 4.5);
  const b = Math.sin(a.breath);
  a.mouth = Math.max(0.1 + b * 0.09, Math.sin(Math.min(1, a.bite) * Math.PI)) + (a.chew ? 0.25 + 0.25 * Math.sin(a.breath * 2.3) : 0); a.gill = 0.45 - b * 0.45 + a.bite * 0.5;
  const slowK = clamp(1 - a.speed / 0.9, 0, 1), pecT = a.esc > 0 ? 0 : a.flut ?? Math.max(slowK, still ? 0.9 : 0) * sp.scull;
  a.pecBeat += (pecT - a.pecBeat) * ease(5, dt);
  a.pec = (a.pec + dt * 6.283 * sp.pecHz * (0.75 + 0.4 * a.pecBeat + a.fear * 0.4)) % 6283.185;
  a.pecOpen += ((a.esc > 0 ? 0 : clamp(0.16 + slowK * 0.42 + Math.abs(a.yr) * 0.12 + (a.brake || 0), 0, 1)) - a.pecOpen) * ease(6, dt);
  a.spread += (clamp(a.spreadT + Math.abs(a.yr) * 0.08 - a.speed * 0.13 - (a.esc > 0 ? 1 : 0), 0, 1) - a.spread) * ease(5, dt);
  a.light += (M.day ** 0.6 - a.light) * ease(1 / (25 + a.seed * 30), dt);
  a.pattern += (a.patternT - a.pattern) * ease(0.35, dt);
}
export function quat(yaw, pitch, roll, q) { // Ry(-yaw) Rz(pitch) Rx(roll)
  const a = Math.cos(yaw / 2), b = -Math.sin(yaw / 2), c = Math.cos(pitch / 2), d = Math.sin(pitch / 2), e = Math.cos(roll / 2), f = Math.sin(roll / 2);
  const w = a * c, x = b * d, y = b * c, z = a * d;
  q[0] = w * f + x * e; q[1] = y * e + z * f; q[2] = z * e - y * f; q[3] = w * e - x * f; return q;
}
export function slerp(a, b, t, o) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; }
  let p = 1 - t, q = t; if (d < 0.9995) { const w = Math.acos(d), n = Math.sin(w); p = Math.sin(p * w) / n; q = Math.sin(q * w) / n; }
  q *= s; for (let i = 0; i < 4; i++) o[i] = a[i] * p + b[i] * q;
  const l = Math.hypot(o[0], o[1], o[2], o[3]); for (let i = 0; i < 4; i++) o[i] /= l; return o;
}
/** Quaternion with +x along f (made perpendicular) and +y along n. */
export function frame(f, n, o) {
  let d = f[0] * n[0] + f[1] * n[1] + f[2] * n[2];
  let x = [f[0] - n[0] * d, f[1] - n[1] * d, f[2] - n[2] * d], l = Math.hypot(...x);
  if (l < 1e-4) { x = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0]; l = Math.hypot(...x); }
  x = [x[0] / l, x[1] / l, x[2] / l];
  const z = [x[1] * n[2] - x[2] * n[1], x[2] * n[0] - x[0] * n[2], x[0] * n[1] - x[1] * n[0]];
  const m00 = x[0], m11 = n[1], m22 = z[2], t = m00 + m11 + m22;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; o[3] = s / 4; o[0] = (n[2] - z[1]) / s; o[1] = (z[0] - x[2]) / s; o[2] = (x[1] - n[0]) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; o[3] = (n[2] - z[1]) / s; o[0] = s / 4; o[1] = (n[0] + x[1]) / s; o[2] = (z[0] + x[2]) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; o[3] = (z[0] - x[2]) / s; o[0] = (n[0] + x[1]) / s; o[1] = s / 4; o[2] = (z[1] + n[2]) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; o[3] = (x[1] - n[0]) / s; o[0] = (z[0] + x[2]) / s; o[1] = (z[1] + n[2]) / s; o[2] = s / 4; }
  return o;
}

export function writeFish(a, d) {
  let o = a.slot * STRIDE * 4; const q = a.q;
  d[o++] = a.x; d[o++] = a.y; d[o++] = a.z; d[o++] = a.len; d[o++] = q[0]; d[o++] = q[1]; d[o++] = q[2]; d[o++] = q[3];
  d[o++] = a.phase; d[o++] = a.amp; d[o++] = a.bend; d[o++] = a.female; d[o++] = a.spread; d[o++] = a.pec; d[o++] = a.pecBeat; d[o++] = a.pecOpen;
  d[o++] = a.ex; d[o++] = a.ey; d[o++] = a.mouth; d[o++] = a.gill; d[o++] = a.pattern; d[o++] = a.light; d[o++] = a.belly; d[o] = a.seed;
}

/** Looks for food in reach and steers at it. Returns true while busy. zone(f) filters by height. */
export function feed(M, a, zone, speed) {
  if (a.away > M.t) return a.awayGo || false;
  if (!M.foods.length || a.fear > 0.6) { a.food = null; return false; }
  const f0 = a.food;
  if (!f0 || f0.gone || !zone(f0) || a.rand() < 0.04) {
    a.food = null; let best = 1e9;
    const sight = (2.5 + a.bold * 4) * (0.25 + 0.75 * M.day) * (1 + M.excite), want = a.hunger + M.excite * 0.5 + a.bold * 0.2;
    if (want < 0.35) return false;
    for (const f of M.foods) { if (f.gone || !zone(f)) continue; const d = Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) * (0.8 + a.rand() * 0.4) + f.crowd * 0.25; if (d < sight && d < best) { best = d; a.food = f; } }
    if (!a.food) return false;
    a.food.crowd++; setState(M, a, 'eat', 2);
  }
  const f = a.food, mx = a.x + Math.cos(a.yaw) * a.len * 0.36, mz = a.z + Math.sin(a.yaw) * a.len * 0.36, my = a.y + Math.sin(a.pitch) * a.len * 0.36;
  const l = Math.hypot(f.x - mx, f.y - my, f.z - mz);
  toward(a, f.x, f.y - (a.top > 0.1 ? 0 : 0.02), f.z, l < 0.35 ? Math.max(0.6, speed * 0.55) : speed);
  if (l < 0.07 + a.len * 0.08 || (l < 0.2 && a.rand() < 0.02)) {
    a.bite = 1; a.food = null; f.crowd = Math.max(0, f.crowd - 1); a.away = M.t + 0.35 + a.rand() * 0.9; a.awayGo = true;
    const t = a.yaw + a.hand * (0.9 + a.rand()); a.wx = Math.cos(t); a.wz = Math.sin(t); a.wy = -0.25; a.ws = speed;
    if (a.rand() < 5 / 6) { const k = Math.min(f.mass, a.len * 0.35); f.mass -= k; if (f.mass <= 0.001) f.gone = true; a.hunger = clamp(a.hunger - k * 0.45, 0, 1); a.belly = clamp(a.belly + k * 0.25, 0, 1); M.ate(a, f); }
  }
  return true;
}
