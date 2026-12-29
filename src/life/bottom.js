// Bolivian rams (a pair with a home) and Sterba's corydoras (a gang on the sand).
import { WATER_Y, HALF } from '../config.js';
import { startle, clamp, setState, choose, toward, avoid, feed, dist, wrap } from './brain.js';

// ---- rams ----
export function thinkRam(M, a) {
  const night = M.day < 0.12, mate = a.mate, h = M.ramHome, dawnish = M.hour > 7 && M.hour < 11;
  M.breed = clamp((M.breed ?? 0.45 + a.rand() * 0.25) + (night ? -0.0001 : 0.00012) * (1 - a.hunger), 0, 1);
  a.resting = a.state === 'sleep';
  if (a.fear > 0.6) { setState(M, a, 'hide', 6); return; }
  // Anyone loitering on the doorstep gets the threat ladder, short of contact.
  a.intruder = null;
  if (!night) for (const b of M.near(h[0], h[1] + 0.4, h[2], 1.5)) if (b.swims && b.species !== 'ram' && b.species !== 'oto' && b.fear < 0.5 && b.y < h[1] + 1.1) { a.intruder = b; break; }
  if (a.intruder && a.state !== 'chase' && a.state !== 'eat' && a.rand() < 0.22 + a.aggro * 0.3 && dist(a, a.intruder) < 2.5 && M.t > (a.chased || 0)) {
    a.target = a.intruder; a.chased = M.t + 14 + a.rand() * 30; setState(M, a, 'threaten', 1.2 + a.rand()); return;
  }
  if (M.t < a.until) return;
  if (a.state === 'threaten') { setState(M, a, 'chase', 1.6); M.log(`${a.name} chased ${a.target?.species === 'cory' ? a.target.name : 'an intruder'} off the stone`); if (a.target) a.target.fear = clamp(a.target.fear + 0.3, 0, 1); return; }
  const near = mate && dist(a, mate) < 2.5 ? 1 : 0.6;
  choose(M, a, night ? [['sleep', 1, 60], ['patrol', 0.04, 5]] : [
    ['patrol', 0.42 + a.active * 0.25, 9], ['sift', 0.35 + a.hunger * 0.5, 16], ['inspect', 0.16 + a.curious * 0.25, 7],
    ['court', near * M.breed * (dawnish ? 0.75 : 0.5) * (M.t > (M.courtT || 0) ? 1 : 0), 14], ['clean stone', M.breed > 0.6 ? 0.3 * M.breed : 0, 12], ['rest', 0.2 + (1 - a.energy) * 0.4, 10],
  ]);
  const r = a.rand, ang = r() * 6.28, rad = 0.6 + r() * 2.4;
  a.goal = null;
  for (let i = 0; i < 14 && !a.goal; i++) { const x = clamp(h[0] + Math.cos(ang + i) * rad, -HALF.x + 0.6, HALF.x - 0.6), z = clamp(h[2] + Math.sin(ang + i) * rad, -HALF.z + 0.6, HALF.z - 0.5), y = M.nav.bedAt(x, z) + (a.state === 'sift' ? 0.28 : 0.4 + r() * 1.1); if (M.nav.clear(x, y, z) > 0.24 && M.nav.reachable(x, y + 0.15, z) && (a.state !== 'sift' || M.nav.sandAt(x, z) < 0)) a.goal = [x, y, z]; }
  a.goal = a.goal || [h[0], h[1] + 0.5, h[2]]; a.pausing = 0;
  if (a.state === 'court' && mate) { setState(M, mate, 'court', a.until - M.t); mate.goal = null; M.courtT = M.t + 60 + r() * 160; a.role = 0; mate.role = 1; M.log('The rams are courting near the arch'); M.highlight(() => [(a.x + mate.x) / 2, (a.y + mate.y) / 2, (a.z + mate.z) / 2], 1.1, 'Rams courting', 0.95, a.until - M.t); }
  if (a.state === 'clean stone') { M.log(`${a.name} is cleaning the home stone`); M.highlight(() => [a.x, a.y, a.z], 0.9, 'Preparing a nest', 0.8, 12); }
  if (a.state === 'inspect') { a.curious *= 0.3; const v = M.viewer; if (v && r() < 0.35) { a.goal = [clamp(v[0] * 0.25 + a.x * 0.7, -10, 10), clamp(M.nav.bedAt(a.x, 3.6) + 1 + r(), 1, 5), HALF.z - 0.55]; M.log(`${a.name} came to the glass to look at you`); } }
}
export function steerRam(M, a) {
  const h = M.ramHome, mate = a.mate, t = M.t;
  a.hover = false; a.face = null; a.nose = 0; a.shimmy = false; a.chew = false; a.lean = 0;
  a.patternT = a.fear > 0.3 ? 0.9 : a.state === 'court' || a.state === 'clean stone' ? -0.8 : a.state === 'threaten' || a.state === 'chase' ? 0.25 : 0;
  a.spreadT = { court: 1, threaten: 1, chase: 0.3, bolt: 0.2, sleep: 0.3, rest: 0.45 }[a.state] ?? 0.55;
  if (a.state !== 'chase' && a.state !== 'bolt' && a.state !== 'hide' && feed(M, a, (f) => f.y < WATER_Y - 0.6, 1.5)) return avoid(M, a, 0.4, 0.2);
  const go = (p, v, stop = 0.2) => { const l = toward(a, p[0], p[1], p[2], v); if (l < stop) { a.hover = true; a.face = a.face ?? a.yaw; a.ws = Math.min(0.12, l); } else if (l < 0.8) a.ws = Math.max(0.25, v * l / 0.8); return l; };
  switch (a.state) {
    case 'chase': { const b = a.target; if (b && dist(b, { x: h[0], y: h[1], z: h[2] }) < 2.6) { toward(a, b.x, b.y + 0.05, b.z, 4.2); b.fear = Math.max(b.fear, 0.35); if (b === mate) { b.until = Math.max(b.until, t + 0.3); if (dist(a, b) < 0.5) a.until = 0; } } else a.until = 0;
      if (a.speed > 1.8) for (const q of M.near(a.x, a.y, a.z, 1.1)) if (q.shoal && q.esc <= 0 && t - (q.scared ?? -9) > 4) { startle(M, q, a.x, a.z, 0.8); break; } // a chase through a school sends it flying
      break; }
    case 'bolt': { const l = go(a.goal, 3.6, 0.3); if (l < 0.4) a.until = 0; break; }
    case 'threaten': { const b = a.target; if (b) { a.hover = true; toward(a, b.x, b.y + 0.1, b.z, 0.35); a.face = Math.atan2(b.z - a.z, b.x - a.x) + a.hand * 1.2; a.shimmy = Math.sin(t * 5) > 0.3; } break; }
    case 'court': {
      if (!mate) break;
      // Parallel and slightly offset, circling the stone; the male quivers, the female dips to mouth it.
      const w = t * 0.35, cx = h[0] + Math.cos(w) * 0.38, cz = h[2] + Math.sin(w) * 0.38, s = a.role ? 1 : -1;
      a.hover = true; const l = toward(a, cx + Math.cos(w) * 0.2 * s, h[1] + 0.55 + Math.sin(t * 0.8 + s) * 0.05, cz + Math.sin(w) * 0.2 * s, 0.8);
      if (l > 1) a.hover = false; else { a.ws = clamp(l * 1.8, 0, 0.8); a.face = w + Math.PI / 2; a.shimmy = !a.female && Math.sin(t * 0.9) > 0.35; a.nose = a.female && Math.sin(t * 0.55) > 0.5 ? -0.5 : 0; a.lean = s * 0.12; }
      break;
    }
    case 'clean stone': { const k = Math.floor(t / 2.5) * 2.4 + a.seed * 9; go([h[0] + Math.cos(k) * 0.42, h[1] + 0.3, h[2] + Math.sin(k) * 0.42], 0.7, 0.14); if (a.hover) { a.nose = -0.7; a.face = Math.atan2(h[2] - a.z, h[0] - a.x); if (a.bite <= 0 && a.rand() < 0.12) a.bite = 1; } break; }
    case 'sift': {
      const l = go(a.goal, 0.75, 0.16);
      if (l < 0.18) { // tilt, take a mouthful, chew, move on a few centimetres
        a.pausing += 1 / 12; const k = a.pausing % 4.2; a.nose = k < 1.3 ? -0.75 : 0; if (k > 0.85 && k < 1 && a.bite <= 0) { a.bite = 1; M.puff(a.x + Math.cos(a.yaw) * a.len * 0.33, a.z + Math.sin(a.yaw) * a.len * 0.33, 4); } a.chew = k > 1.5 && k < 3.8;
        if (k > 4.05) { const y = a.yaw + (a.rand() - 0.5) * 2, x = a.x + Math.cos(y) * 0.45, z = a.z + Math.sin(y) * 0.45; if (M.nav.clear(x, M.nav.bedAt(x, z) + 0.28, z) > 0.2 && Math.abs(x) < 11.4 && Math.abs(z) < 4) a.goal = [x, M.nav.bedAt(x, z) + 0.28, z]; a.hunger = clamp(a.hunger - 0.004, 0, 1); }
      }
      break;
    }
    case 'sleep': { const s = [h[0] + (a.female ? 0.45 : -0.45), M.nav.bedAt(h[0] + (a.female ? 0.45 : -0.45), h[2]) + 0.24, h[2] + 0.35]; go(s, 0.5, 0.25); a.patternT = 0.5; break; }
    case 'hide': go(M.cave, 2.6, 0.5); break;
    case 'rest': go([a.goal[0], M.nav.bedAt(a.goal[0], a.goal[2]) + 0.26, a.goal[2]], 0.6, 0.25); break;
    default: { // patrol, inspect: glide, stop, look, glide
      const l = go(a.goal, a.state === 'inspect' ? 0.7 : 0.85, 0.3);
      if (l < 0.32) { a.pausing += 1 / 12; if (a.state === 'inspect') { a.ey = 0.1; } if (a.pausing > 1 + a.seed * 3 && a.state === 'patrol') { a.until = 0; } }
      if (mate && a.female && a.state === 'patrol' && dist(a, mate) > 2.2) toward(a, mate.x, mate.y, mate.z, 0.9);
    }
  }
  avoid(M, a, 0.45, 0.4);
}
/** The pair falls out: one drives the other round the home stone, then they settle again. */
export function ramTiff(M) {
  const a = M.by.ram[M.rand() < 0.7 ? 0 : 1], b = a.mate, h = M.ramHome; if (a.fear > 0.3 || b.fear > 0.3 || dist(a, b) > 2.6 || a.state === 'eat' || b.state === 'eat') return false;
  let best = null, bs = -1; for (let i = 0; i < 20; i++) { const t = M.rand() * 6.28, r = 1.2 + M.rand() * 1.2, p = [clamp(h[0] + Math.cos(t) * r, -HALF.x + 0.7, HALF.x - 0.7), 0, clamp(h[2] + Math.sin(t) * r, -HALF.z + 0.6, HALF.z - 0.6)]; p[1] = M.nav.bedAt(p[0], p[2]) + 0.45 + M.rand() * 0.9; const d = Math.hypot(p[0] - a.x, p[2] - a.z); if (d > bs && M.nav.clear(...p) > 0.28 && M.nav.reachable(...p)) { bs = d; best = p; } }
  if (!best) return false;
  a.target = b; setState(M, a, 'chase', 2.6); setState(M, b, 'bolt', 3); b.goal = best;
  M.log(`${a.name} drives ${b.name} round the stone`); M.highlight(() => [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], 1.3, 'The rams quarrel', 0.95, 5); return true;
}
export function ramDisplay(M) {
  const a = M.by.ram[(M.rand() * 2) | 0]; if (a.fear > 0.2) return false;
  setState(M, a, 'inspect', 12); const x = clamp(M.viewer ? M.viewer[0] * 0.3 : 2, -6, 8); a.goal = [x, M.nav.bedAt(x, 3.8) + 1.3, HALF.z - 0.55]; a.pausing = 0; a.spreadT = 1;
  M.log(`${a.name} is showing off at the front glass`); M.highlight(() => [a.x, a.y, a.z], 1, 'A ram displays', 0.9, 12); return true;
}

// ---- corydoras ----
export function thinkCory(M, a) {
  const dusk = Math.max(Math.exp(-(((M.hour - 7) / 1.3) ** 2)), Math.exp(-(((M.hour - 20) / 1.6) ** 2)));
  a.air = 0; a.breathNeed = clamp((a.breathNeed ?? a.rand()) + 1 / (520 + a.seed * 300) * (1 + a.speed + M.excite), 0, 1.2);
  a.spreadT = 0.75; a.resting = a.state === 'pile rest';
  if (a.state === 'air dash') { if (M.t > a.until + 6) setState(M, a, 'forage', 4); return; }
  if (a.breathNeed > 1 && a.fear < 0.5 && a.rand() < 0.3) { airDash(M, a); for (const b of M.near(a.x, a.y, a.z, 1.2)) if (b.species === 'cory' && b !== a && b.state !== 'air dash' && a.rand() < 0.2) airDash(M, b); return; }
  if (a.fear > 0.5) { setState(M, a, 'scurry', 2); a.goal = pick(M, a, 2.5); return; }
  if (M.t < a.until) return;
  const pile = M.coryPile;
  choose(M, a, [['forage', 0.5 + a.hunger * 0.4 + dusk * 0.5 + (M.day < 0.12 ? 0.15 : 0), 18], ['pile rest', 0.35 + (1 - a.energy) * 0.5 + (M.hour > 11 && M.hour < 16 ? 0.25 : 0) - dusk * 0.3, 45], ['scurry', 0.18 + a.active * 0.2, 3]]);
  if (a.state === 'pile rest') { const k = a.slot * 2.4; const r = 0.28 + (a.i % 3) * 0.24; a.goal = [pile[0] + Math.cos(k) * r, 0, pile[2] + Math.sin(k) * r]; } else a.goal = pick(M, a, 1.6);
  a.pausing = 0;
}
export function airDash(M, a) { setState(M, a, 'air dash', 8); a.leg = 0; a.goal = [a.x, WATER_Y, a.z]; a.breathNeed = 0; }
function pick(M, a, R) { // next patch: sand first, not too far from the gang
  let best = null, bs = -9, gx = 0, gz = 0, n = 0; for (const b of M.by.cory) if (b !== a) { gx += b.x; gz += b.z; n++; } gx /= n; gz /= n;
  for (let i = 0; i < 9; i++) {
    const t = a.yaw + (a.rand() - 0.5) * 3.4, r = 0.35 + a.rand() * R, x = clamp(a.x + Math.cos(t) * r, -HALF.x + 0.45, HALF.x - 0.45), z = clamp(a.z + Math.sin(t) * r, -HALF.z + 0.45, HALF.z - 0.35), y = M.nav.bedAt(x, z);
    const c = M.nav.hard(x, y + 0.2, z); if (c < 0.24) continue;
    const s = (M.nav.sandAt(x, z) < 0 ? 0.9 : 0) - M.nav.leaf(x, y + 0.2, z) * 1.5 - Math.hypot(x - gx, z - gz) * 0.13 * (0.5 + a.social) - Math.max(0, y - 1.4) * 0.5 + a.rand() * 0.7 + Math.min(0.3, M.scent(x, z));
    if (s > bs) { bs = s; best = [x, 0, z]; }
  }
  return best || [M.coryPile[0], 0, M.coryPile[2]];
}
export function steerCory(M, a) {
  a.hover = false; a.face = null; a.nose = 0; a.chew = false; a.low = true;
  const seat = M.nav.bedTop(a.x, a.z) + a.len * 0.115;
  if (a.state === 'air dash') {
    a.low = false; a.patternT = 0;
    if (a.leg === 0) { const top = WATER_Y - a.top; a.hover = true; a.wx = 0; a.wz = 0; a.wy = 1; a.ws = 4.6; a.nose = 1.0; a.speed = 3; avoid(M, a, 0.2, 0); if (a.y > top - 0.04) { a.leg = 1; a.bite = 1; a.speed = 0; M.ripple(a.x, a.z, 0.12, 0.03); M.bubbles(a.x, WATER_Y - 0.1, a.z); a.goal = [a.x + (a.rand() - 0.5) * 0.8, 0, a.z + (a.rand() - 0.5) * 0.6]; } }
    else { a.hover = false; const l = toward(a, a.goal[0], M.nav.bedAt(a.goal[0], a.goal[2]) + 0.1, a.goal[2], 3.4); a.nose = -0.7; a.hover = true; if (a.y < seat + 0.25 || l < 0.3) { a.low = true; setState(M, a, 'forage', 4); a.goal = null; } avoid(M, a, 0.3, 0); }
    return;
  }
  if (feed(M, a, (f) => f.y < M.nav.bedAt(f.x, f.z) + 0.25, 1.9)) { a.chew = true; a.nose = -0.25; return avoid(M, a, 0.35, 0.3); }
  if (!a.goal) a.goal = pick(M, a, 1);
  const dx = a.goal[0] - a.x, dz = a.goal[2] - a.z, l = Math.hypot(dx, dz);
  a.wx = dx / (l || 1); a.wz = dz / (l || 1); a.wy = 0;
  if (l > 0.2) { a.ws = a.state === 'scurry' ? 2.6 : a.state === 'pile rest' ? 1.2 : 1.1 + a.active * 0.9; a.pausing = 0; a.stuckT = (a.stuckT || 0) + 1 / 12; if (a.stuckT > 6) { a.stuckT = 0; a.goal = pick(M, a, 2); } avoid(M, a, 0.35, 0.8); a.wy = 0; return; }
  a.stuckT = 0; a.hover = true; a.ws = 0; a.face = a.face0 ?? a.yaw; a.pausing += 1 / 12;
  { let x = 0, z = 0; for (const b of M.near(a.x, a.y, a.z, a.len * 0.75)) if (b !== a && b.species === 'cory') { const ex = a.x - b.x, ez = a.z - b.z, d = Math.hypot(ex, ez) + 1e-3, k = 1 - d / (a.len * 0.75); x += ex / d * k; z += ez / d * k; } const m = Math.hypot(x, z); if (m > 0.05) { a.wx = x / m; a.wz = z / m; a.ws = Math.min(0.5, m); } }
  if (a.state === 'pile rest') { a.face0 = undefined; if (a.rand() < 0.002) a.etx = 0; a.ety = a.rand() < 0.01 ? -0.9 : a.ety; return; }
  // Nose in the sand: quick probing nods, small pivots, puffs of sand.
  const nod = Math.sin(M.t * 23 + a.seed * 60); a.nose = -0.3 - 0.07 * nod; a.chew = true; a.face0 = a.yaw + Math.sin(M.t * 0.9 + a.seed * 20) * 0.5;
  if (M.nav.sandAt(a.x, a.z) < 0 && a.rand() < 0.05) M.puff(a.x + Math.cos(a.yaw) * a.len * 0.36, a.z + Math.sin(a.yaw) * a.len * 0.36, 2);
  if (a.pausing > 1 + a.seed * 3 + a.rand() * 4) { a.goal = pick(M, a, 0.9); a.face0 = undefined; a.hunger = clamp(a.hunger - 0.003, 0, 1); if (a.rand() < 0.12) { const b = M.near(a.x, a.y, a.z, 0.7).find((q) => q.species === 'cory' && q !== a && q.state === 'pile rest'); if (b) { b.until = 0; a.goal = [b.x, 0, b.z]; } } }
}
/** Keeps a bottom fish on the bed: follows the slope and settles on its fins. */
export function ground(M, a, dt) {
  if (!a.low || a.esc > 0.1) return;
  const e = 0.14, f = Math.cos(a.yaw), h = Math.sin(a.yaw), seat = M.nav.bedTop(a.x, a.z) + a.len * 0.115 + a.speed * 0.03;
  const k = 1 - Math.exp(-dt * (a.y > seat + 0.5 ? 2.2 : 9)); a.y = Math.max(a.y + (seat - a.y) * k, seat - 0.03);
  const slope = Math.atan2(M.nav.bedAt(a.x + f * e, a.z + h * e) - M.nav.bedAt(a.x - f * e, a.z - h * e), 2 * e);
  a.pattern = a.patternT = clamp(1 - (a.y - seat) / 0.12, 0, 1); // how closely it sits, for the shade under it
  a.slope = (a.slope || 0) + (slope * 0.8 - (a.slope || 0)) * (1 - Math.exp(-dt * 7)); a.tilt = a.slope;
}
