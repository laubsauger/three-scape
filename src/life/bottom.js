// A pair of cockatoo dwarf cichlids with a cave (species key 'ram') and Sterba's corydoras (a gang on the sand).
import { WATER_Y, HALF } from '../config.js';
import { startle, clamp, setState, choose, toward, avoid, feed, dist, wrap } from './brain.js';

// ---- rams ----
export function thinkRam(M, a) {
  const night = M.day < 0.12, mate = a.mate, h = M.ramHome, dawnish = M.hour > 7 && M.hour < 11;
  M.breed = clamp((M.breed ?? 0.45 + a.rand() * 0.25) + (night ? -0.0001 : 0.00012) * (1 - a.hunger), 0, 1);
  a.resting = a.state === 'sleep';
  if (a.fear > 0.6) { setState(M, a, 'hide', 6); return; }
  if (a.female && M.den && !night) a.brood = M.breed > 0.35 ? -1 : -0.3; else a.brood = 0; // her yellow dress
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
    ...(a.female && M.den ? [['guard', 0.55 + M.breed * 0.6, 24], ['tend', 0.25 + M.breed * 0.35, 13]] : M.den ? [['guard', 0.14, 9]] : []),
    ['patrol', (a.female && M.den ? 0.2 : 0.42) + a.active * 0.25, 9], ['sift', 0.35 + a.hunger * 0.5, 16], ['inspect', 0.16 + a.curious * 0.25, 7],
    ['court', near * M.breed * (dawnish ? 0.75 : 0.5) * (M.t > (M.courtT || 0) ? 1 : 0), 14], ['clean stone', M.breed > 0.6 ? 0.3 * M.breed : 0, 12], ['rest', 0.2 + (1 - a.energy) * 0.4, 10],
  ]);
  const r = a.rand, ang = r() * 6.28, rad = 0.6 + r() * (a.female ? 1.8 : 4.6); a.route = null;
  a.goal = null;
  for (let i = 0; i < 14 && !a.goal; i++) { const x = clamp(h[0] + Math.cos(ang + i) * rad, -HALF.x + 0.6, HALF.x - 0.6), z = clamp(h[2] + Math.sin(ang + i) * rad, -HALF.z + 0.6, HALF.z - 0.5), y = M.nav.bedAt(x, z) + (a.state === 'sift' ? 0.28 : 0.4 + r() * 1.1); if (M.nav.clear(x, y, z) > 0.24 && M.nav.reachable(x, y + 0.15, z) && (a.state !== 'sift' || M.nav.sandAt(x, z) < 0)) a.goal = [x, y, z]; }
  if (!a.female && a.state === 'patrol' && M.stations && r() < 0.35) { const l = M.stations.filter((q) => q.p[1] < 3.6 && Math.hypot(q.p[0] - h[0], q.p[2] - h[2]) < 9), q = l[(r() * l.length) | 0]; if (q) { q.f ||= M.nav.flood(q.p); a.route = q; a.goal = q.p; a.until = M.t + 30; } } // he makes the rounds, she stays with the home
  a.goal = a.goal || [h[0], h[1] + 0.5, h[2]]; a.pausing = 0;
  if (a.state === 'court' && mate) { setState(M, mate, 'court', a.until - M.t); mate.goal = null; M.courtT = M.t + 60 + r() * 160; a.role = 0; mate.role = 1; M.log(`The cichlid pair is courting at ${M.den ? 'the cave' : 'the arch'}`); M.highlight(() => [(a.x + mate.x) / 2, (a.y + mate.y) / 2, (a.z + mate.z) / 2], 1.1, 'The cichlid pair courting', 0.95, a.until - M.t); }
  if (a.state === 'clean stone') { M.log(`${a.name} is cleaning the home stone`); M.highlight(() => [a.x, a.y, a.z], 0.9, 'Preparing a nest', 0.8, 12); }
  if (a.state === 'inspect') { a.curious *= 0.3; const v = M.viewer; if (v && r() < 0.35) { a.goal = [clamp(v[0] * 0.25 + a.x * 0.7, -10, 10), clamp(M.nav.bedAt(a.x, 3.6) + 1 + r(), 1, 5), HALF.z - 0.55]; M.log(`${a.name} came to the glass to look at you`); } }
}
export function steerRam(M, a) {
  const h = M.ramHome, mate = a.mate, t = M.t;
  a.hover = false; a.face = null; a.nose = 0; a.shimmy = false; a.chew = false; a.lean = 0;
  a.patternT = a.fear > 0.3 ? 0.9 : a.brood ? a.brood : a.state === 'court' || a.state === 'clean stone' ? -0.8 : a.state === 'threaten' || a.state === 'chase' ? 0.25 : 0;
  a.spreadT = { court: 1, threaten: 1, chase: 0.3, bolt: 0.2, sleep: 0.3, rest: 0.45 }[a.state] ?? 0.55;
  if (a.state !== 'chase' && a.state !== 'bolt' && a.state !== 'hide' && feed(M, a, (f) => f.y < WATER_Y - 0.6, 1.5)) return avoid(M, a, 0.4, 0.2);
  const go = (p, v, stop = 0.2) => { const l = toward(a, p[0], p[1], p[2], v); if (l < stop) { a.hover = true; a.face = a.face ?? a.yaw; a.ws = Math.min(0.12, l); } else if (l < 0.8) a.ws = Math.max(0.25, v * l / 0.8); return l; };
  switch (a.state) {
    case 'guard': { // in the mouth of the cave, looking out, turning to whoever passes
      const d = M.den, side = a.female ? 0 : 0.5, k = Math.sin(t * 0.21 + a.seed * 30), out = a.female ? 0.12 : 0.6, x = d.mouth[0] + d.dir[0] * out - d.dir[1] * (side + k * 0.12), z = d.mouth[2] + d.dir[1] * out + d.dir[0] * (side + k * 0.12), l = go([x, d.mouth[1] + 0.05 + 0.05 * Math.sin(t * 0.37 + a.seed * 9), z], 1.1, 0.35);
      if (l < 0.35) { if ((a.watchT || 0) < t) { a.watchT = t + 1.2 + a.rand() * 4; const n = M.near(a.x, a.y, a.z, 1.8).filter((b) => b.swims && b !== a && b.species !== 'oto'), b = n[(a.rand() * n.length) | 0]; a.watch = b && Math.cos(Math.atan2(b.z - a.z, b.x - a.x) - d.yaw) > 0.2 ? Math.atan2(b.z - a.z, b.x - a.x) : d.yaw + (a.rand() - 0.5) * 1.1; } a.face = a.watch; a.ws = Math.max(a.ws, Math.min(0.4, l * 1.5)); }
      break;
    }
    case 'tend': { const l = go(M.cave, 0.7, 0.22); if (l < 0.3) { a.nose = Math.sin(t * 0.5 + a.seed * 7) > 0.2 ? -0.45 : 0.25; a.face = M.den.yaw + Math.PI + Math.sin(t * 0.17) * 1.3; if (a.bite <= 0 && a.rand() < 0.06) a.bite = 1; } break; } // cleans the ceiling and the floor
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
        a.pausing += 1 / 12; const k = a.pausing % 4.2; a.nose = k < 1.3 ? -0.75 : 0; if (k > 0.85 && k < 1 && a.bite <= 0) { a.bite = 1; const cx = Math.cos(a.yaw), cz = Math.sin(a.yaw); digAt(M, a.x + cx * a.len * 0.4, a.z + cz * a.len * 0.4, -cx, -cz, 0.24, 0.02, 3); } a.chew = k > 1.5 && k < 3.8;
        if (k > 4.05) { const y = a.yaw + (a.rand() - 0.5) * 2, x = a.x + Math.cos(y) * 0.45, z = a.z + Math.sin(y) * 0.45; if (M.nav.clear(x, M.nav.bedAt(x, z) + 0.28, z) > 0.2 && Math.abs(x) < 11.4 && Math.abs(z) < 4) a.goal = [x, M.nav.bedAt(x, z) + 0.28, z]; a.hunger = clamp(a.hunger - 0.004, 0, 1); }
      }
      break;
    }
    case 'sleep': { const s = a.female && M.den ? M.cave : [h[0] + (a.female ? 0.45 : -0.45), M.nav.bedAt(h[0] + (a.female ? 0.45 : -0.45), h[2]) + 0.24, h[2] + 0.35]; go(s, 0.5, 0.25); a.patternT = 0.5; break; }
    case 'hide': go(M.cave, 2.6, 0.5); break;
    case 'rest': go([a.goal[0], M.nav.bedAt(a.goal[0], a.goal[2]) + 0.26, a.goal[2]], 0.6, 0.25); break;
    default: { // patrol, inspect: glide, stop, look, glide
      const l = go(a.goal, (a.state === 'inspect' ? 0.7 : 0.85) * (a.route ? 1.35 : 1) * (0.75 + 0.5 * Math.max(0, Math.sin(t * 0.45 + a.seed * 20))), 0.3); if (a.route && l > 1 && M.nav.along(a.route.f, a.x, a.y, a.z, a.goal, hop)) [a.wx, a.wy, a.wz] = hop;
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
  M.log(`${a.name} drives ${b.name} round the stone`); M.highlight(() => [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], 1.3, 'The cichlid pair quarrels', 0.95, 5); return true;
}
export function ramDisplay(M) {
  const a = M.by.ram[(M.rand() * 2) | 0]; if (a.fear > 0.2) return false;
  setState(M, a, 'inspect', 12); const x = clamp(M.viewer ? M.viewer[0] * 0.3 : 2, -6, 8); a.goal = [x, M.nav.bedAt(x, 3.8) + 1.3, HALF.z - 0.55]; a.pausing = 0; a.spreadT = 1;
  M.log(`${a.name} is showing off at the front glass`); M.highlight(() => [a.x, a.y, a.z], 1, 'A cichlid displays', 0.9, 12); return true;
}

// ---- corydoras ----
const step2 = [0, 0], hop = [0, 0, 0];
/** What the snout does to the ground: stones fly, a little cloud, and a dent where the bed can be dug. */
function digAt(M, x, z, dx, dz, r, deep, stones) {
  if (M.nav.sandAt(x, z) > -0.05) return;
  M.world.sand?.dig?.(x, z, r, deep); M.world.sand?.push?.(x, z, dx, dz, r, deep * 0.6);
  M.grains.push(x, z, r * 0.5, 0.35); M.grains.toss(x, z, dx, dz, stones); M.puff(x, z, 2);
}
/** Something shoots off close above the ground: a puff, a few stones and a shallow furrow behind it. */
export function stir(M, a) {
  const f = Math.cos(a.yaw), h = Math.sin(a.yaw), x = a.x - f * a.len * 0.3, z = a.z - h * a.len * 0.3; if (M.nav.sandAt(x, z) > -0.05) { M.puff(x, z, 1); return; }
  M.world.sand?.push?.(x, z, -f * 0.25, -h * 0.25, 0.14, 0.008); M.grains.push(x, z, 0.16, 0.5); M.grains.toss(x, z, -f, -h, 2, 0.7); M.puff(x, z, 4);
}
/** The gang shares a place to be. Every few minutes it moves on, right across the floor. */
export function makeGang(M) {
  const spots = [['the front of the path', 3.8, 3.5], ['the right corner', 9.4, 2.9], ['the trunk', 6.6, 0.9], ['the arch', 1.9, -1.4], ['the back', 2.5, -3.7], ['the left front', -2.6, 3.4], ['the foot of the cliff', -7.4, 3.6], ['the old stones', 0.9, 1.3]]
    .map(([name, x, z]) => ({ name, p: M.nav.floorSpot(x, z), seen: -999 })).filter((s, i, l) => s.p && l.findIndex((o) => o.p && Math.hypot(o.p[0] - s.p[0], o.p[2] - s.p[2]) < 1) === i);
  const way = M.nav.floorTo(...[M.coryPile[0], M.coryPile[2]]);
  return { spots: spots.filter((s) => way.dist(s.p[0], s.p[2]) < 1e6), way, p: M.coryPile, t0: M.t, until: M.t + 40 + M.rand() * 60, rest: false };
}
export function thinkGang(M) {
  const G = M.gang; if (M.t < G.until || !G.spots.length) return;
  let best = null, bs = -1e9; const h = M.hour, night = M.day < 0.12;
  for (const s of G.spots) { const d = Math.hypot(s.p[0] - G.p[0], s.p[2] - G.p[2]); if (d < 1.5) continue; const v = Math.min(d, 9) * 0.12 + Math.min(1.5, (M.t - s.seen) / 500) + M.rand() * 0.9; if (v > bs) { bs = v; best = s; } }
  if (!best) return;
  best.seen = M.t; G.p = best.p; M.coryPile = best.p; G.way = M.nav.floorTo(best.p[0], best.p[2]); G.t0 = M.t; G.rest = M.rand() < (h > 11.5 && h < 15.5 ? 0.5 : 0.18);
  G.until = M.t + (night ? 220 : 110) + M.rand() * 130 + Math.min(20, ...M.by.cory.map((a) => G.way.dist(a.x, a.z))) * 2;
  M.log(`The corydoras set off for ${best.name}`); const lead = M.by.cory.reduce((a, b) => (b.bold > a.bold ? b : a)); M.highlight(() => [lead.x, lead.y, lead.z], 1.2, 'The corydoras move on', 0.85, 14);
}
export function thinkCory(M, a) {
  const G = M.gang;
  a.air = 0; a.breathNeed = clamp((a.breathNeed ?? a.rand()) + 1 / (520 + a.seed * 300) * (1 + a.speed + M.excite), 0, 1.2);
  a.spreadT = 0.75; a.resting = a.state === 'pile rest';
  if (a.state === 'air dash') { if (M.t > a.until + 6) setState(M, a, 'forage', 4); return; }
  if (a.breathNeed > 1 && a.fear < 0.5 && a.rand() < 0.3) { airDash(M, a); for (const b of M.near(a.x, a.y, a.z, 1.2)) if (b.species === 'cory' && b !== a && b.state !== 'air dash' && a.rand() < 0.2) airDash(M, b); return; }
  if (a.fear > 0.5) { setState(M, a, 'scurry', 2); a.goal = pick(M, a, 2.5); return; }
  const far = G.way.dist(a.x, a.z), late = G.t0 + 1 + a.seed * 16 * (1.3 - a.social);
  if (far > (a.state === 'travel' ? 0.9 : 2.1) && M.t > late && a.state !== 'eat') {
    if (a.state === 'travel' && a.rand() < 0.16) { setState(M, a, 'forage', 1.5 + a.rand() * 4); a.goal = null; return; } // stops on the way to try the ground
    if (a.state !== 'travel' && a.state !== 'pile rest' && M.t < a.until) return;
    if (a.state !== 'travel') a.goal = null; setState(M, a, 'travel', 4); return;
  }
  if (M.t < a.until) return;
  const settled = far < 2.5 && M.t > late;
  choose(M, a, [['forage', 0.75 + a.hunger * 0.4 - (G.rest && settled ? 0.5 : 0), 20], ['pile rest', settled ? (G.rest ? 0.8 : 0.04) + (1 - a.energy) * 0.18 : 0, 30], ['scurry', 0.1 + a.active * 0.16, 2.5]]);
  if (a.state === 'pile rest') { const k = a.slot * 2.4, r = 0.45 + (a.i % 3) * 0.32; a.goal = [G.p[0] + Math.cos(k) * r, 0, G.p[2] + Math.sin(k) * r]; } else a.goal = a.state === 'scurry' ? pick(M, a, 2.6) : null;
  a.pausing = 0;
}
export function airDash(M, a) { setState(M, a, 'air dash', 8); a.leg = 0; a.goal = [a.x, WATER_Y, a.z]; a.breathNeed = 0; }
/** The next patch to try: mostly ahead, on open sand, near the gang, and not where it has just been. */
function pick(M, a, R) {
  const G = M.gang; let best = null, bs = -99; a.tried ||= [];
  for (let i = 0; i < 12; i++) {
    const t = a.yaw + (a.rand() - 0.5) * (i < 8 ? 2.4 : 6), r = 0.25 + a.rand() * R, x = clamp(a.x + Math.cos(t) * r, -HALF.x + 0.45, HALF.x - 0.45), z = clamp(a.z + Math.sin(t) * r, -HALF.z + 0.45, HALF.z - 0.35), y = M.nav.bedAt(x, z);
    if (M.nav.hard(x, y + 0.2, z) < 0.24) continue;
    let s = (M.nav.sandAt(x, z) < 0 ? 0.9 : 0) - M.nav.leaf(x, y + 0.2, z) * 1.5 - Math.max(0, Math.hypot(x - G.p[0], z - G.p[2]) - 1.3) * 0.5 * (0.5 + a.social) + a.rand() * 0.6 + Math.min(0.3, M.scent(x, z));
    for (const o of a.tried) s -= 0.5 * Math.exp(-((x - o[0]) ** 2 + (z - o[1]) ** 2) / 0.12);
    if (s > bs) { bs = s; best = [x, 0, z]; }
  }
  if (best) { a.tried.push([best[0], best[2]]); if (a.tried.length > 6) a.tried.shift(); }
  return best || [G.p[0], 0, G.p[2]];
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
  if (feed(M, a, (f) => f.y < M.nav.bedAt(f.x, f.z) + 0.25 && M.gang.way.dist(f.x, f.z) < 1e6, 1.9)) { a.chew = true; a.nose = -0.25; return avoid(M, a, 0.35, 0.3); }
  const f = Math.cos(a.yaw), h = Math.sin(a.yaw); a.digging = false;
  const apart = (R, k) => { for (const b of M.near(a.x, a.y, a.z, a.len * R)) if (b !== a && b.species === 'cory') { const x = a.x - b.x, z = a.z - b.z, d = Math.hypot(x, z) + 1e-3, w = (1 - d / (a.len * R)) * k; if (w > 0) { a.wx += (x / d) * w; a.wz += (z / d) * w; } } };
  const lie = () => { a.wx = f; a.wz = h; a.wy = 0; a.ws = 0; }; // keeps its heading: no turning while it lies
  if (a.hopT > 0) { // over whatever keeps it from going on
    a.hopT -= 1 / 12; a.low = false; if (!M.nav.wayOut(a.x, a.y, a.z, hop)) { M.gang.way.dir(a.x, a.z, step2); const l = Math.hypot(step2[0], step2[1]) || 1; hop[0] = step2[0] / l; hop[1] = a.hopT > 1.2 ? 0.8 : 0; hop[2] = step2[1] / l; }
    a.hover = true; [a.wx, a.wy, a.wz] = hop; a.ws = 1.8; avoid(M, a, 0.25, 0); return;
  }
  if (a.state === 'travel') { // along the floor with the others, in short bursts and glides
    M.gang.way.dir(a.x, a.z, step2); const l = Math.hypot(step2[0], step2[1]) || 1; a.wx = step2[0] / l; a.wz = step2[1] / l; a.wy = 0; const left = Math.min(99, M.gang.way.dist(a.x, a.z)); if (a.wayOf !== M.gang.way || left < a.left - 0.2) { a.wayOf = M.gang.way; a.left = left; a.leftT = M.t; } else if (M.t - a.leftT > 7) { a.hopT = 2.5; a.leftT = M.t; }
    apart(1.7, 1.6); a.ws = 1.9 + a.active * 0.9; avoid(M, a, 0.3, 0.6); a.wy = 0;
    if (a.speed > 1.2) M.grains.push(a.x - f * a.len * 0.3, a.z - h * a.len * 0.3, 0.07, 0.16); return;
  }
  if (!a.goal) { a.goal = pick(M, a, 1); a.probe = 0; }
  const dx = a.goal[0] - a.x, dz = a.goal[2] - a.z, l = Math.hypot(dx, dz);
  if (!a.probe && l > (a.state === 'pile rest' ? 0.35 : 0.2)) {
    a.wx = dx / l; a.wz = dz / l; a.wy = 0; apart(1.2, 1.3); a.ws = a.state === 'scurry' ? 3.4 : a.state === 'pile rest' ? 1.5 : 1 + a.active * 0.6; a.nose = a.speed < 1.2 && a.state === 'forage' ? -0.08 : 0;
    a.stuckT = (a.stuckT || 0) + 1 / 12; if (a.stuckT > 4) { a.stuckT = 0; a.goal = pick(M, a, 2); } avoid(M, a, 0.35, 0.8); a.wy = 0; return;
  }
  a.stuckT = 0; lie();
  if (a.state === 'pile rest') { a.ety = a.rand() < 0.01 ? -0.9 : a.ety; if (a.rand() < 0.004) { const t = a.rand() * 6.28; a.goal = [a.goal[0] + Math.cos(t) * 0.24, 0, a.goal[2] + Math.sin(t) * 0.24]; } return; } // shifts its seat now and then
  if (!a.probe) { a.probe = 0.8 + a.rand() * 1.8; a.nod = 0; a.lull = 0; }
  if (a.lull > 0) { if ((a.lull -= 1 / 12) <= 0) { a.probe = 0; next(); } return; }
  // Snout into the ground, shoving and shaking; stones and dust fly to the sides.
  a.probe -= 1 / 12; a.digging = true; a.chew = true; const shove = Math.max(0, Math.sin(M.t * 9 + a.seed * 60)); a.nose = -0.5 - 0.16 * shove; a.speed = Math.max(a.speed, 0.28 * shove); a.wx += -h * 0.25 * Math.sin(M.t * 13 + a.seed * 9); a.wz += f * 0.25 * Math.sin(M.t * 13 + a.seed * 9);
  if ((a.nod -= 1 / 12) <= 0) { a.nod = 0.26 + a.rand() * 0.3; const s = a.rand() < 0.5 ? 1 : -1, x = a.x + f * a.len * 0.42, z = a.z + h * a.len * 0.42; digAt(M, x, z, -h * s + f * 0.3, f * s + h * 0.3, 0.2, 0.012, 1 + ((a.rand() * 2.4) | 0)); }
  if (a.probe <= 0) { a.hunger = clamp(a.hunger - 0.003, 0, 1); if (a.rand() < 0.3) { a.probe = 1; a.lull = 0.8 + a.rand() * 3; } else { a.probe = 0; next(); } }
  function next() { // mostly a hop to the next grain or two, now and then a proper swim
    if (a.rand() < 0.24) { a.goal = pick(M, a, 1.9); return; }
    const t = a.yaw + (a.rand() - 0.5) * 1.8, r = 0.28 + a.rand() * 0.4, x = a.x + Math.cos(t) * r, z = a.z + Math.sin(t) * r; a.goal = M.nav.hard(x, M.nav.bedAt(x, z) + 0.2, z) > 0.26 && Math.abs(x) < HALF.x - 0.5 && Math.abs(z) < HALF.z - 0.5 && M.nav.leaf(x, M.nav.bedAt(x, z) + 0.2, z) < 0.6 ? [x, 0, z] : pick(M, a, 1.2);
  }
}
/** Keeps a bottom fish on the bed: follows the slope and settles on its fins. */
export function ground(M, a, dt) {
  if (!a.low || a.esc > 0.1) return;
  const e = 0.14, f = Math.cos(a.yaw), h = Math.sin(a.yaw), seat = M.nav.bedTop(a.x, a.z) + a.len * 0.115 + Math.min(a.speed, 3) * 0.045 + Math.max(0, (a.tilt || 0) - a.pitch) * a.len * 0.26; // rises with each burst, and at the tail when it noses down
  const k = 1 - Math.exp(-dt * (a.y > seat + 0.5 ? 2.2 : 9)); a.y = Math.max(a.y + (seat - a.y) * k, seat - 0.03);
  const slope = Math.atan2(M.nav.bedAt(a.x + f * e, a.z + h * e) - M.nav.bedAt(a.x - f * e, a.z - h * e), 2 * e);
  a.pattern = a.patternT = clamp(1 - (a.y - seat) / 0.12, 0, 1); // how closely it sits, for the shade under it
  a.slope = (a.slope || 0) + (slope * 0.8 - (a.slope || 0)) * (1 - Math.exp(-dt * 7)); a.tilt = a.slope;
}
