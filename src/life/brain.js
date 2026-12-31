// The parts every animal shares: traits and needs, utility choice, the swimming motor, fear, eating, and writing to the rig.
import { HALF, WATER_Y, FILTER } from '../config.js';
import { STRIDE } from './rig.js';
import { own } from './motion.js';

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
    species, i, slot, name: '', rand, x: 0, y: 3, z: 0, yaw: rand() * 6.28, pitch: 0, roll: 0, yr: 0, pr: 0, rr: 0, speed: 0, sx: 0, sy: 0, sz: 0,
    baseLen: len, len: len * (0.92 + rand() * 0.16), female: rand() < 0.5 ? 1 : 0, seed: rand(),
    bold: tr(), active: tr(), social: tr(), aggro: tr(), hand: rand() < 0.5 ? -1 : 1,
    hunger: 0.25 + rand() * 0.4, energy: 0.6 + rand() * 0.4, fear: 0, curious: rand(), lonely: 0, mood: rand(),
    state: 'idle', stateT: 0, until: 0, score: 0, nextThink: rand(), nextSteer: rand() * 0.08,
    wx: 1, wy: 0, wz: 0, ws: 0.4, face: null, hover: false, nose: 0, // steering output
    phase: rand(), freq: 1, amp: 0, bend: 0, kick: 0, kt: rand(), peak: 0, pec: rand() * 6, pecBeat: 0.5, pecOpen: 0.2, spread: 0.6, spreadT: 0.6,
    ex: 0, ey: 0, etx: 0, ety: 0, et: 0, mouth: 0, gill: 0, bite: 0, breath: rand() * 6, breathRate: 1.6 + rand() * 1.3,
    esc: 0, pend: 0, pendX: 0, pendZ: 0, freeze: 0, light: 1, pattern: 0, patternT: 0, belly: 0, qw: 1, qx: 0, qy: 0, qz: 0, blend: 1, fq: [0, 0, 0, 1],
    food: null, foodT: 0, carry: null, carryT: 0, away: 0, dead: false,
    me: null, hesT: -1e9, hesTo: 0, tyOld: 0, glance: 0, lookTo: 0, snap: 0, snapW: 0, beatHz: 3, stroke: 0, push: 0, wagT: 0, digging: false, again: 0.6, shove: 0, stop: 0, steep: 0, pk: null, shimmy: false, escV: 0, esc0: 0, esc4: 0, // the motor
    h1: 1e9, h2: 0, h2v: 0, bendB: 0, sway: 0, swayV: 0, asym: 0, pl: 1e9, arch: 0, blinkT: -1e9, drift: [0, 0, 0], driftT: -1, wash: 0, manner: 'glide', mannerT: -1, even: false, quiet: false, lies: null, adrift: 0, asideT: 0, calmT: 0, tip: 0, lean: 0, idle: false, drawn: false, evenK: 1, evenTo: 1, evenT: -1, brake: 0, tilt: 0, low: false, air: 0, good: [0, 3, 0, 0], broke: 0,
    // What each kind adds for itself. Named here because an object that grows by too many names later becomes slow to read.
    swims: undefined, gait: undefined, margin: undefined, top: undefined, q: undefined, home: undefined, shoal: undefined, resting: undefined, mark: undefined, trying: undefined, leafs: undefined, lost: undefined, deep: undefined, posed: undefined, balls: undefined, axes: undefined, wall: undefined, wasV: undefined, rows: false, dare: undefined, draw: undefined, thick: undefined, slip: undefined, slipT: undefined, shift: undefined, stirT: undefined, wakeT: undefined, tx: undefined, ty: undefined, tz: undefined, pendS: undefined, escYaw: undefined, escDir: undefined, rival: undefined, scared: undefined, free: undefined, mate: undefined, goal: undefined, pausing: undefined, chew: undefined, target: undefined, round: undefined, rounds: undefined, route: undefined, lookT: undefined, met: undefined, homing: undefined, act: undefined, actT: undefined, heat: undefined, last: undefined, aim: undefined, met2: undefined, presses: undefined, flare: undefined, gape: undefined, wide: undefined, nipT: undefined, touched: undefined, seen: undefined, flickT: undefined, flick: undefined, crestT: undefined, crest: undefined, crestV: undefined, was: undefined, veer: undefined, brood: undefined, tight: false, over: 0, work: undefined, workT: undefined, stoodT: undefined, intruder: undefined, chased: undefined, leg: undefined, legT: undefined, rideOn: undefined, h: undefined, node: undefined, from: undefined, attached: undefined, nx: undefined, ny: undefined, nz: undefined, fly: undefined, ride: undefined, tn: undefined, turning: undefined, going: undefined, feel: undefined, off: undefined, anim: undefined, leafOn: undefined, vx: undefined, vy: undefined, vz: undefined, touch: undefined, hy: undefined, boutT: undefined, step: undefined, pace: undefined, rest: undefined, fall: undefined, flareT: undefined, flare: undefined, groomT: undefined, groomTo: undefined, prey: undefined, bump: undefined, bumpT: undefined, tint: undefined, clear: undefined, saddle: undefined, berried: undefined, rise: undefined, bury: undefined, buryT: undefined, gv: undefined, slope: undefined, pit: undefined, searched: undefined, did: undefined, gap: undefined, open: undefined, wedged: 0, mass: undefined,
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
    const here = n.leaf(a.x, a.y, a.z), dare = a.dare || 0; // see thicket.js
    if (dare) plants *= 1 - 0.95 * dare;
    if (a.draw && !a.low) for (const d of [0.35, 0.8, 1.4]) if (n.leaf(a.x, a.y - d, a.z) > Math.max(0.2, here)) { a.wy -= a.draw * 0.9; break; } // down into what grows below
    if (here > 0.25) { // inside a clump: out on the thin side, slowly and with the fins held in, unless it flees
      const e = 0.25, k = clamp((here - 0.25) * 2.4, 0, 1.4) * (1 - 0.95 * dare), u = n.leaf(a.x - e, a.y, a.z) - n.leaf(a.x + e, a.y, a.z), v = n.leaf(a.x, a.y - e, a.z) - n.leaf(a.x, a.y + e, a.z), w = n.leaf(a.x, a.y, a.z - e) - n.leaf(a.x, a.y, a.z + e), m = Math.hypot(u, v, w) || 1;
      a.wx += (u / m) * k; a.wy += (v / m) * k * (a.low ? 0 : 0.8); a.wz += (w / m) * k; a.spreadT = Math.min(a.spreadT, 0.15); a.ws = Math.min(a.ws, 1.1 + 1.2 * dare);
    }
    const there = n.leaf(a.x + f * r * 1.3, a.y, a.z + h * r * 1.3);
    if (there > 0.12) {
      const w = clamp(there * 1.8, 0, 1.3) * plants, l = n.leaf(a.x + (f * 0.6 + h) * r, a.y, a.z + (h * 0.6 - f) * r), rr = n.leaf(a.x + (f * 0.6 - h) * r, a.y, a.z + (h * 0.6 + f) * r);
      const s = l < rr ? 1 : -1; if (a.draw) { a.wx -= h * s * a.draw * 0.6; a.wz += f * s * a.draw * 0.6; } a.wx += h * s * w * 1.2; a.wz -= f * s * w * 1.2; if (there > here) a.wy += w * 0.4;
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

/** A few strokes of the tail that end at a wanted speed: the more is missing, the wider and quicker. */
function bout(a, peak, n) {
  const sp = a.gait, need = clamp((peak - a.speed) / 2, 0, 1); a.peak = peak; a.beatHz = clamp((peak / sp.stride) * (1 + 0.3 * need) * a.me.beat, sp.hz[0], sp.hz[1]);
  a.stroke = (sp.amp[0] + (sp.amp[1] - sp.amp[0]) * need) * a.me.amp; a.kick = n / (2 * a.beatHz); a.push = Math.max(0, peak - a.speed) / a.kick;
}
const KEEN = new Set(['drive', 'threaten', 'chase', 'court']); // face to face with another fish they whirl round and sidestep as they need to
/** The motor. Strokes of the tail or the pectorals push, the water brakes, the head starts a turn and the body follows it. Values in motion.js. */
export function swim(M, a, dt) {
  const L = a.len, sp = a.gait, me = (a.me ||= own(a)), r = a.rand, t = M.t * me.pace;
  if (a.pend > 0 && (a.pend -= dt) <= 0) { a.pend = 0; fireStartle(M, a); }
  const free = a.tight || KEEN.has(a.state), row1 = Math.max(0, -Math.cos(a.pec - 0.5)), work = 1 + 0.6 * Math.cos(12.566 * (1.1 - a.phase)); a.rows = false; // row1: the pectorals sweep back; work: the tail crosses the middle, twice a beat
  const still = a.face !== null || a.hover, flat = Math.hypot(a.wx, a.wz), flee = a.esc > 0; let want = still ? 0 : a.ws * (1 - 0.5 * clamp(a.thick || 0, 0, 1)), /* thick: 0 in open water, 1 deep in plants */ ty = a.yaw, maxTurn = sp.turn * me.turn, gain = sp.gain, quick = sp.quick, ampT = sp.glide * (0.4 + 0.6 * clamp(a.speed, 0, 1)), freqT = 1.1 + 0.5 * a.speed;
  if (a.face !== null) ty = a.face; else if (flat > 0.2) ty = Math.atan2(a.wz, a.wx);
  if (!(a.hesT > M.t - 60)) a.hesT = M.t + r() * sp.pause[1];
  if (M.t > a.hesT) { a.hesT = M.t + (sp.pause[0] + r() * (sp.pause[1] - sp.pause[0])) * me.pace; a.hesTo = M.t + 0.25 + r() * 0.6; }
  if (M.t < a.hesTo && want < 2 && !a.even) want *= 0.2; // stops for a moment, for no reason one could see
  if (!flee && !a.low) ty += sp.wander * (Math.sin(t * 1.7 + me.t0) + 0.6 * Math.sin(t * 3.1 + me.t1));
  // A new direction: the eyes go there first, then the head.
  if (!flee && Math.abs(wrap(ty - a.tyOld)) > 0.6 && !(a.glance > 0)) a.glance = sp.look * (0.6 + 0.9 * r()); a.tyOld = ty;
  const err = wrap(ty - a.yaw); a.lookTo = err;
  a.snapW = (a.snapW || 0) - dt;
  if (flee) {
    a.esc -= dt; const early = a.esc > a.esc0 - 0.07;
    ty = a.escYaw; a.snap = 0; if (!early && a.shoal) { a.esc4 = (a.esc4 || 0) - dt; if (a.esc4 <= 0) { a.esc4 = 0.08; const f = 0.35 + a.speed * L * 0.12, x = a.x + Math.cos(ty) * f, z = a.z + Math.sin(ty) * f; if (M.nav.clear(x, a.y, z) < a.margin) { M.nav.grad(x, a.y, z, g); const k = Math.cos(ty) * g[2] - Math.sin(ty) * g[0]; a.escYaw = wrap(ty + (Math.sign(k) || a.hand) * 0.5); } } } // slides along a wall instead of into it
    if (!early && a.escV) { a.speed += Math.max(0, a.escV - a.speed) * ease(28, dt); if (a.speed > a.escV * 0.9) a.escV = 0; } // the second half of the C throws it forward, within a few hundredths of a second
    if (!a.escV) a.speed *= Math.exp(-dt / (a.shoal ? 0.42 : 0.28)); ampT = early ? 0.2 : 1.25; freqT = 6 + a.speed * 0.9; a.kt = 0.5; a.kick = 0;
    a.yr += (clamp(wrap(ty - a.yaw) * 22, -26, 26) - a.yr) * ease(38, dt);
  } else {
    a.kt -= dt; const row = sp.drive === 'row' && want <= sp.rowUp && !a.steep;
    if (a.snap > 0) { // the C: head round, tail still where it was, then the stroke that takes it away
      a.snap -= dt; ampT = 0.12; freqT = 2; if (a.snap <= 0) { a.snapW = 0.5 + r(); bout(a, Math.max(want, 0.9) + Math.min(Math.max(want, 0.9), 1.5) * (0.3 + 0.4 * r()), 2 + r()); a.phase = a.yr > 0 ? 0.55 : 0.05; }
    } else if (a.kick > 0) { a.kick -= dt; a.speed += (a.push + a.speed / (sp.tau * me.tau)) * 1.2 * Math.min(1, a.amp / a.stroke) * work * dt; /* the tail pushes, and only once it is swinging */ ampT = a.stroke; freqT = a.beatHz; if (a.kick <= 0) { const q = r(); a.kt = (want > 2 ? 0.05 : 0.1) + r() * 0.25 * me.pace; a.again = (sp.again[0] + r() * (sp.again[1] - sp.again[0])) * (q < 0.15 ? 0.55 : 1); if (q > 0.85) { a.kt = 0.05; a.again = 1.1; } /* mostly even, now and then a long glide or two bouts in a row */ } }
    else if (still) { a.speed += ((free ? 0 : 0.3 * clamp(Math.abs(err) - 0.35, 0, 0.8)) * (0.4 + 1.2 * row1) + sp.hold * me.hold * (Math.sin(t * 1.35 + me.t0) + 0.7 * Math.sin(t * 3.3 + me.t1)) - a.speed) * ease(2.2, dt); ampT = sp.idle[0] * me.amp * (a.resting ? 0.5 : 1) * (0.65 + 0.35 * Math.sin(t * 0.47 + me.t0 * 2)); freqT = sp.idle[1] * me.beat * (1 + 0.2 * Math.sin(t * 0.31 + me.t1)); } // holds its place, never quite, and the tail sculls on, now more, now less
    else if (row) { // each stroke of the pectorals shoves a little
      a.rows = true; const p = row1, go = want * (0.85 + 0.25 * Math.sin(t * 0.7 + me.t1)); a.speed += ((go / (sp.tau * me.tau)) * (0.2 + 3.2 * p * p) + Math.max(0, go - a.speed) * 0.8) * dt; ampT = sp.glide * (0.85 + 1.05 * clamp(a.speed, 0, 1.2)) * me.amp; freqT = (0.8 + a.speed * 1.05) * me.beat; // the tail joins in, the more the faster
    } else if (a.even && want > 0.05) { // glides along evenly: the tail wriggles just as much as the pace needs, and the pace wanders
      const e = sp.even; if (M.t > a.evenT) { a.evenT = M.t + e.every[0] + r() * (e.every[1] - e.every[0]); a.evenTo = e.pace[0] + r() * (e.pace[1] - e.pace[0]); }
      a.evenK += (a.evenTo - a.evenK) * ease(1.6, dt); const go = want * a.evenK; a.speed += ((go - a.speed) * e.pull + a.speed / (sp.tau * me.tau)) * dt; ampT = (e.amp[0] + e.amp[1] * go) * me.amp; freqT = (e.hz[0] + e.hz[1] * go) * me.beat; a.kt = 0.2; a.again = 0.6;
    } else if (want > sp.steady) { a.peak = want; a.speed += ((want - a.speed) * 4 + a.speed / (sp.tau * me.tau)) * dt; ampT = 0.75 * me.amp; freqT = clamp((want / sp.stride) * me.beat, sp.hz[0], sp.hz[1]); }
    else if (a.kt <= 0 && want > 0.08 && a.speed < want * (a.again ?? 0.6)) bout(a, want + Math.min(want, 1.5) * (sp.over[0] - 1 + r() * (sp.over[1] - sp.over[0])), sp.strokes[0] + r() * (sp.strokes[1] - sp.strokes[0]));
    if (!still || a.speed > 0.3) a.speed *= Math.exp(-dt / (sp.tau * me.tau));
    if (a.shove > a.speed) a.speed += (a.shove - a.speed) * ease(9, dt); // pressing on with the snout in the ground
    if (a.stop > 0) { a.stop -= dt; a.speed *= Math.exp(-dt * 9); } // the pectorals spread against the water
    // Steering.
    if (a.low) maxTurn = Math.min(maxTurn, 0.35 + a.speed * 1.5); // a fish on the ground turns by swimming, not on the spot
    if (!still && !a.low && !(a.snap > 0) && a.snapW <= 0 && !(a.glance > 0) && Math.abs(err) > sp.snap.at && (free || a.fear > 0.25 || a.speed > 1.1 || want > 1.2)) { a.snap = sp.snap.time * (0.7 + 0.35 * Math.abs(err)); a.kick = 0; }
    if (!free && !a.low && !(a.snap > 0)) {
      if (still) maxTurn = Math.min(maxTurn, sp.spin[1] * (0.45 + 1.1 * row1)); // it rows itself round, stroke by stroke
      else { maxTurn = Math.min(maxTurn, sp.spin[0] + Math.max(0, a.speed) / sp.arc); if (sp.drive === 'burst' && Math.abs(err) > 0.5 && a.kick <= 0 && a.speed < want * 0.7) { a.kt = Math.min(a.kt, 0.02); a.again = 0.75; } } // its way follows its nose: a wide turn begins with a stroke, not with a twist on the spot
    }
    if (a.snap > 0) { maxTurn = sp.snap.rate; gain = 12; quick = 16; }
    else { if (sp.drive === 'burst' && !still) maxTurn *= a.kick > 0 ? 1.3 : 1, gain *= a.kick > 0 || a.even || want > sp.steady ? 1 : sp.coastTurn; if (a.glance > 0) { a.glance -= dt; gain *= 0.1; } }
    if (a.speed > 3) maxTurn *= 3 / a.speed; // no sharp corners at speed
    a.yr += (clamp(err * gain, -maxTurn, maxTurn) - a.yr) * ease(quick, dt);
  }
  if (sp.wag[0] && !flee && !a.even && !a.quiet && a.speed < 0.5 && a.kick <= 0) { // sits, and the tail still has something to do
    if (a.digging) { ampT = sp.wag[0] * (1 + 0.5 * Math.sin(t * 4 + me.t0)); freqT = sp.wag[1] * 1.5; }
    else if (M.t > a.wagT) { if (M.t > a.wagT + 0.5 + a.seed) a.wagT = M.t + 0.6 + r() * sp.wag[2]; ampT = sp.wag[0] * me.amp; freqT = sp.wag[1] * me.beat; }
  }
  if (a.shimmy) { ampT = 0.75; freqT = 5.5; }
  a.yaw = wrap(a.yaw + a.yr * dt);
  a.amp += (ampT - a.amp) * ease(ampT > a.amp ? 18 : 5.5, dt); a.freq += (freqT - a.freq) * ease(ampT > a.amp ? 14 : 5, dt); a.phase = (a.phase + a.freq * dt) % 1;
  if (!a.shimmy && !(a.kick > 0)) a.speed += (a.speed / sp.tau) * (a.rows ? 0.5 : 0.9) * clamp(a.amp * 1.6, 0, 1) * (work - 1) * dt; // two pushes a beat, when the tail crosses the middle
  body(M, a, dt);
  // It tips only as far as it climbs or dives, and swings past a little.
  const climb = Math.asin(clamp(a.wy, -1, 1)), tp = (a.low ? 0 : a.steep ? clamp(climb, -a.steep, a.steep) * clamp(a.speed * 2 - 0.2, 0, 1) : still ? 0 : clamp(climb * clamp(a.speed * 0.6, 0, 1), -sp.pitch, sp.pitch)) + a.nose + (a.low ? a.tilt || 0 : 0) + (a.low ? 0 : 0.012 * Math.sin(t * 1.9 + me.t1)), pw = sp.pitchHz * (a.steep ? 1.25 : 1);
  a.pr += (pw * pw * clamp((a.low ? clamp(tp, -0.72, 0.5) : tp) - a.pitch, -0.45, 0.45) - 2 * sp.pitchDamp * pw * a.pr) * dt; a.pitch += a.pr * dt;
  a.rr += (sp.rollHz ** 2 * (clamp(a.yr * a.speed * 0.045, -sp.roll, sp.roll) + 0.008 * Math.sin(t * 2.3 + me.t0) + (a.over || 0) - a.roll) - 2 * sp.rollDamp * sp.rollHz * a.rr) * dt; a.roll += a.rr * dt;
  a.pl = a.pl === 1e9 ? a.pitch : a.pl + (a.pitch - a.pl) * ease(1 / (sp.lag * 1.6), dt); a.arch = clamp(a.pitch - a.pl, -0.35, 0.35); // the tail follows up and down as well

  // Travel: forward along the nose, plus small sculled corrections and the drift of the water.
  const cp = Math.cos(a.pitch), v = a.speed * L * dt;
  const side = Math.min(a.ws, sp.scull) * L, across = still && !free ? (sp.slip - 1) * (a.wz * Math.cos(a.yaw) - a.wx * Math.sin(a.yaw)) : 0, kx = still ? (a.wx - across * Math.sin(a.yaw)) * side : 0, kz = still ? (a.wz + across * Math.cos(a.yaw)) * side : 0, /* fins row a fish forward and back, hardly sideways */ ky = a.steep ? 0 : a.wy * (still ? side : a.ws * L * 0.35);
  const e = ease(2.6, dt);
  const clr = a.low ? M.nav.clearLow : M.nav.clear;
  const margin = a.tight ? 0.02 : a.free > M.t ? a.margin * (a.deep > 4 ? 0.02 : 0.45) : a.steep && a.pk ? a.margin * 0.3 : a.margin; // squeezing out of a tight spot
  let c = clr(a.x, a.y, a.z), sx = kx, sy = ky, sz = kz;
  if (c < margin) { M.nav.grad(a.x, a.y, a.z, g, clr); const k = (margin - c) * 2.4; sx += g[0] * k; sy += g[1] * k; sz += g[2] * k; }
  a.sx += (sx - a.sx) * e; a.sy += (sy - a.sy) * e; a.sz += (sz - a.sz) * e;
  const w = a.drift; if (!(M.t < a.driftT)) { a.driftT = M.t + 0.1 + 0.05 * a.seed; current(a.x, a.y, a.z, M.t, M.flow, w); } // the water changes slowly
  const dr = 0.045 * (sp.drift ?? 1) + (a.wash || 0);
  a.x += Math.cos(a.yaw) * cp * v + (a.sx + w[0] * dr) * dt; a.z += Math.sin(a.yaw) * cp * v + (a.sz + w[2] * dr) * dt;
  a.y += Math.sin(a.pitch) * v + (a.sy + w[1] * dr) * dt;
  if (!a.air) {
    const top = WATER_Y - a.top; if (a.y > top) a.y -= (a.y - top) * ease(9, dt);
    c = clr(a.x, a.y, a.z);
    const hard = margin * 0.55;
    if (c < hard) { M.nav.grad(a.x, a.y, a.z, g, clr); const k = Math.min((hard - c) * ease(16, dt), 2.5 * dt); a.x += g[0] * k; a.y += g[1] * k; a.z += g[2] * k; if (c < hard * 0.6) a.speed *= Math.exp(-dt * 6); }
    a.x = clamp(a.x, -HALF.x + 0.06, HALF.x - 0.06); a.z = clamp(a.z, -HALF.z + 0.06, HALF.z - 0.06); a.y = clamp(a.y, M.nav.live(a.x, a.z) + 0.04, WATER_Y - 0.02);
  }
  const q = a.q || (a.q = [0, 0, 0, 1]); quat(a.yaw, a.pitch, a.roll, q);
  if (a.blend < 1) { a.blend = Math.min(1, a.blend + dt * 2.6); slerp(a.fq, q, a.blend * a.blend * (3 - 2 * a.blend), q); }
  small(M, a, dt, still);
}
/** The body follows its head: each half takes over the heading of the one in front a little later, and the tail end swings past on a spring. */
function body(M, a, dt) {
  const sp = a.gait, lag = a.esc > 0 || a.snap > 0 ? sp.lag * 0.8 : sp.lag * clamp(2.5 / (0.6 + Math.max(0, a.speed)), 0.6, 2.2), F = sp.flex, w = sp.tail[0] * clamp(0.55 + 0.45 * a.speed, 0.65, 1.1) /* the body follows the head round the bend, the slower the later */, z = sp.tail[1];
  if (a.h1 === 1e9) a.h1 = a.h2 = a.yaw;
  a.h1 += wrap(a.yaw - a.h1) * ease(1 / lag, dt); let p = wrap(a.yaw - a.h1); if (Math.abs(p) > F) { p = Math.sign(p) * F; a.h1 = a.yaw - p; }
  a.h2v += (w * w * wrap(a.h1 - a.h2) - 2 * z * w * a.h2v) * dt; a.h2 = wrap(a.h2 + a.h2v * dt); let q = wrap(a.h1 - a.h2); if (Math.abs(q) > F) { q = Math.sign(q) * F; a.h2 = a.h1 - q; a.h2v = a.yr; }
  // And of its own accord: the rear bends slowly to one side and the other, the tail a little later, each fish in its own time. Less at speed, in a turn and between narrow walls.
  const u = a.me.pace * M.t, ease1 = a.esc > 0 || a.snap > 0 ? 0 : sp.curl * a.me.amp * (0.35 + 0.65 * clamp(1.5 - a.speed, 0, 1)) * (1 - 0.75 * clamp(Math.abs(a.yr) * 1.2, 0, 1)) * (a.tight ? 0.4 : a.resting ? 0.6 : 1); a.curl = (a.curl || 0) + (ease1 - (a.curl || 0)) * ease(3, dt);
  p = clamp(p + a.curl * 0.3 * (Math.sin(u * 0.9 + a.me.t0) + 0.6 * Math.sin(u * 1.57 + a.me.t1)), -F, F); q = clamp(q + a.curl * (Math.sin(u * 0.9 + a.me.t0 - 0.9) + 0.6 * Math.sin(u * 1.57 + a.me.t1 - 1.1)), -F, F);
  // The heading behind the pivot runs as bend * x - bendB * x^2 through both halves (0.29 and 0.64 lengths back), see spine() in fishpose.js.
  a.bendB = ((p + q) / 0.64 - p / 0.29) / 0.35; a.bend = p / 0.29 - a.bendB * 0.29;
  const fw = sp.fins[0], fz = sp.fins[1]; a.swayV += (fw * fw * (clamp(a.yr * 0.16, -0.8, 0.8) - a.sway) - 2 * fz * fw * a.swayV) * dt; a.sway += a.swayV * dt; // loose fin edges
  a.asym = clamp(a.yr * 0.6, -0.6, 0.6) * clamp(1.6 - a.speed, 0, 1); // in a slow turn the outer pectoral rows and the inner one stands out as a brake, see finPose
}
/** Eyes, gills, mouth, fins, light adaptation. */
export function small(M, a, dt, still) {
  const sp = a.gait;
  if (M.t > a.et) { a.et = M.t + 0.4 + a.rand() ** 2 * 2.6; const w = a.rand() < 0.3 ? 0.15 : 1; a.etx = (a.rand() - 0.5) * 0.85 * w; a.ety = (a.rand() - 0.55) * 0.65 * w; }
  const turn = clamp((a.lookTo || 0) * 0.45 + a.yr * 0.08, -0.5, 0.5), lead = a.glance > 0 ? turn * 1.3 + a.etx : turn; let ety = a.ety;
  if (sp.blink) { if (!(a.blinkT > M.t - 30)) a.blinkT = M.t + a.rand() * sp.blink[1]; if (M.t > a.blinkT) { ety = -1.15; if (M.t > a.blinkT + 0.13) a.blinkT = M.t + (a.rand() < 0.15 ? 0.2 : sp.blink[0] + a.rand() * (sp.blink[1] - sp.blink[0])); } } // corydoras roll the eye down for a moment
  a.ex += (a.etx - lead - a.ex) * ease(24, dt); a.ey += (ety - a.pitch * 0.5 - a.ey) * ease(ety < -1 ? 45 : 24, dt);
  a.breath += dt * a.breathRate * (1 + a.fear * 0.9 + a.speed * 0.15) * 6.283;
  a.bite = Math.max(0, a.bite - dt * 4.5);
  const b = Math.sin(a.breath);
  a.mouth = Math.max(0.1 + b * 0.09, Math.sin(Math.min(1, a.bite) * Math.PI)) + (a.chew ? 0.25 + 0.25 * Math.sin(a.breath * 2.3) : 0); a.gill = 0.45 - b * 0.45 + a.bite * 0.5 + (a.flare || 0) * 0.9; a.mouth += (a.flare || 0) * 0.25; a.wide = (a.wide || 0) + ((a.gape || 0) - (a.wide || 0)) * ease(a.gape ? 14 : 30, dt); a.mouth = Math.max(a.mouth, a.wide * 1.7);
  a.wasV ??= a.speed; a.wasV += (a.speed - a.wasV) * ease(4, dt); // slowing down, both spread
  const slowK = clamp(1 - a.speed / 0.9, 0, 1), pecT = a.esc > 0 ? 0 : a.flut ?? Math.max(Math.max(slowK, still ? 0.9 : 0) * sp.scullFin, a.rows ? 0.95 : 0, Math.abs(a.asym) * 1.3);
  a.pecBeat += (pecT - a.pecBeat) * ease(5, dt);
  a.pec = (a.pec + dt * 6.283 * sp.pecHz * (0.75 + 0.4 * a.pecBeat + a.fear * 0.4)) % 6283.185;
  a.pecOpen += ((a.esc > 0 ? 0 : clamp(0.16 + Math.max(slowK, a.rows ? 0.6 : 0) * 0.42 + clamp((a.wasV ?? a.speed) - a.speed, 0, 0.6) * 0.9 + Math.abs(a.yr) * 0.12 + (a.brake || 0), 0, 1)) - a.pecOpen) * ease(6, dt);
  a.spread += (clamp(a.spreadT + Math.abs(a.yr) * 0.08 - a.speed * 0.13 - (a.esc > 0 ? 1 : 0), 0, 1) - a.spread) * ease(5, dt);
  if (sp.flow) { // big soft fins: they open as it brakes or turns, breathe while it hangs, and the crest has a will of its own
    a.was ??= a.speed; a.was += (a.speed - a.was) * ease(3, dt); const t = M.t + a.seed * 50;
    a.spread += clamp((a.was - a.speed) * 0.5 + Math.abs(a.yr) * 0.1 + 0.05 * Math.sin(t * 0.83) + 0.03 * Math.sin(t * 2.1), -0.1, 0.5) * ease(5, dt);
    const up = clamp((a.crestT ?? 0.2) + 0.05 * Math.sin(t * 0.61) + 0.03 * Math.sin(t * 1.7) - Math.max(0, a.speed - 0.8) * 0.14 - (a.esc > 0 ? 1 : 0), 0, 1); a.crest ??= up;
    a.crestV = (a.crestV || 0) + (49 * (up - a.crest) - 6 * (a.crestV || 0)) * dt; a.crest = clamp(a.crest + a.crestV * dt, 0, 1); a.spread = clamp(a.spread, 0, 1);
  }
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
  d[o++] = a.phase; d[o++] = a.amp; d[o++] = a.bend; d[o++] = a.female; d[o++] = a.gait.flow ? a.spread * 0.999 + Math.round((a.crest || 0) * 1000) : a.spread; /* two in one, see finPose */ d[o++] = a.pec; d[o++] = a.pecBeat; d[o++] = a.pecOpen;
  d[o++] = a.ex; d[o++] = a.ey; d[o++] = a.mouth; d[o++] = a.gill; d[o++] = a.pattern; d[o++] = a.light; d[o++] = a.belly; d[o++] = a.seed;
  d[o++] = a.bendB || 0; d[o++] = a.sway || 0; d[o++] = a.asym || 0; d[o] = a.arch || 0;
}

/** Picks at the ground or a wall: lines up, swims at it on a slant with its tail, bites, backs off with the pectorals and is level again. True when done. */
export function peck(M, a, yaw, slope, bite) {
  const k = (a.pk ||= { leg: 0, t: M.t }), t = M.t - k.t, c = Math.cos(slope), next = (leg) => { k.leg = leg; k.t = M.t; }; a.wx = Math.cos(yaw) * c; a.wz = Math.sin(yaw) * c; a.wy = Math.sin(slope); a.hover = false; a.face = null; a.steep = 0;
  if (k.leg === 0) { a.hover = true; a.face = yaw; a.ws = 0; if (Math.abs(wrap(yaw - a.yaw)) < 0.3 || t > 1.5) next(1); }
  else if (k.leg === 1) {
    const f = a.len * 0.4, x = a.x + Math.cos(a.yaw) * Math.cos(a.pitch) * f, y = a.y + Math.sin(a.pitch) * f, z = a.z + Math.sin(a.yaw) * Math.cos(a.pitch) * f, d = Math.min(M.nav.hard(x, y, z), y - M.nav.live(x, z)); a.steep = Math.abs(slope); a.ws = d < 0.12 ? 0.5 : 0.95;
    if (d < 0.05) { a.bite = 1; bite?.(x, z); a.stop = 0.22; next(2); } else if (t > 1.6) next(2);
  } else { a.hover = true; a.face = yaw; a.wx = -Math.cos(yaw) * 0.8; a.wz = -Math.sin(yaw) * 0.8; a.wy = -Math.sign(slope) * 0.6; a.ws = 0.4; if (t > 0.75) { a.pk = null; return true; } }
  return false;
}
const CRUMB = 0.009, BITE = 0.035, SNATCH = 0.3; // crumbs lighter than this are left to those on the ground; what a mouthful weighs, per length of the fish; how often it makes off with the rest of the flake
/** Looks for food in reach and steers at it. Returns true while busy. zone(f) filters by height. */
export function feed(M, a, inZone, speed) {
  const fits = (f) => a.low || a.tight || (M.nav.hard(f.x, f.y, f.z) > Math.min(0.2, a.len * 0.25) && M.nav.bedAt(f.x, f.z) < WATER_Y - a.len * 0.5), zone = (f) => inZone(f) && fits(f); // not between roots or over a flooded bank, where its body has no room
  if (a.carry) { // off with it, away from the others, until it is swallowed
    const f = a.carry; if (f.gone || f.held !== a) a.carry = null;
    else {
      let x = Math.cos(a.yaw), z = Math.sin(a.yaw); for (const b of M.near(a.x, a.y, a.z, 1.1)) if (b.food === f) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) + 0.05; x += (dx / d) * 0.9; z += (dz / d) * 0.9; }
      const l = Math.hypot(x, z) || 1; a.wx = x / l; a.wy = 0.1 * a.hand; a.wz = z / l; a.ws = Math.min(3, speed * 1.05); if (M.t > a.carryT) { a.bite = 1; a.carry = null; f.held = null; eat(M, a, f, f.mass); } return true;
    }
  }
  if (a.away > M.t) return a.awayGo || false;
  const f0 = a.food;
  if (!M.foods.length || a.fear > 0.6) { if (f0) f0.crowd--; a.food = null; return false; }
  if (!f0 || f0.gone || !zone(f0) || a.rand() < 0.04) {
    if (f0) f0.crowd--; a.food = null; let best = 1e9;
    const sight = (2.5 + a.bold * 4) * (0.25 + 0.75 * M.day) * (1 + M.excite), want = a.hunger + M.excite * 0.5 + a.bold * 0.2;
    if (want < 0.35) return false;
    for (const f of M.foods) { if (f.gone || !zone(f) || (f.mass < CRUMB && !a.low) || f.missed > 2 || (f.held && (!f.held.swims || f.held === a || f.crowd > 2 || a.low))) continue; const d = Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) * (0.8 + a.rand() * 0.4) + f.crowd * 0.25; if (d < (f.held ? 1.6 : sight) && d < best) { best = d; a.food = f; } }
    if (!a.food) return false;
    a.food.crowd++; if (a.food !== f0) a.foodT = M.t; setState(M, a, 'eat', 2);
  }
  if (M.t - a.foodT > 6) { a.food.missed = (a.food.missed || 0) + 1; a.food.crowd--; a.food = null; a.away = M.t + 2 + a.rand() * 4; a.awayGo = false; return false; } // cannot get at it: a leaf or a stone is in the way
  const f = a.food, mx = a.x + Math.cos(a.yaw) * a.len * 0.36, mz = a.z + Math.sin(a.yaw) * a.len * 0.36, my = a.y + Math.sin(a.pitch) * a.len * 0.36;
  const l = Math.hypot(f.x - mx, f.y - my, f.z - mz);
  toward(a, f.x, f.y - (a.top > 0.1 ? 0 : 0.02), f.z, f.held ? speed : l < 0.35 ? Math.max(0.6, speed * 0.55) : speed);
  if (l < 0.07 + a.len * 0.08 || (l < 0.2 && a.rand() < 0.02)) {
    a.bite = 1; a.food = null; f.crowd--; a.away = M.t + 0.35 + a.rand() * 0.9; a.awayGo = true;
    const t = a.yaw + a.hand * (0.9 + a.rand()); a.wx = Math.cos(t); a.wz = Math.sin(t); a.wy = -0.25; a.ws = speed;
    if (f.held) { f.held.carry = null; f.held.away = M.t + 0.5; f.held = null; } // torn out of its mouth
    if (a.rand() < 5 / 6) { eat(M, a, f, a.len * BITE); if (!f.gone) { M.crumble?.(f, a); if (f.mass0 < 0.2 && !a.low && a.species !== 'hatchet' && a.rand() < SNATCH) { f.held = a; a.carry = f; a.carryT = M.t + 0.8 + a.rand() * 1.8; a.away = 0; } } }
  }
  return true;
}
function eat(M, a, f, much) { const k = Math.min(f.mass, much); f.mass -= k; if (f.mass <= 0.002) f.gone = true; a.hunger = clamp(a.hunger - k * 3, 0, 1); a.belly = clamp(a.belly + k * 0.5, 0, 1); M.ate(a, f); }
