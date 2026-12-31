// A pair of cockatoo dwarf cichlids with a cave (species key 'ram') and Sterba's corydoras (a gang on the sand).
import { WATER_Y, HALF } from '../config.js';
import { startle, peck, clamp, setState, choose, toward, avoid, feed, dist, wrap } from './brain.js';
import { denWay } from './den.js';
import { pose, clearOf } from './collide.js';
import { PIVOT } from './fishmesh.js';

// ---- rams ----
/** What the pair defends: the young wherever they are, else the entrance of the cave, else the home stone. */
const ward = [0, 0, 0];
function guarded(M) { const b = M.brood, h = M.ramHome, d = M.den; if (b?.out) { ward[0] = b.x; ward[1] = b.y; ward[2] = b.z; } else if (d) { ward[0] = d.mouth[0]; ward[1] = d.mouth[1]; ward[2] = d.mouth[2]; } else { ward[0] = h[0]; ward[1] = h[1] + 0.4; ward[2] = h[2]; } return ward; }
const caring = (M) => (M.brood ? M.brood.stage !== 'ready' && M.brood.stage !== 'leaving' : false);
export function thinkRam(M, a) {
  const night = M.day < 0.12, mate = a.mate, h = M.ramHome, dawnish = M.hour > 7 && M.hour < 11, stage = M.brood?.stage ?? 'ready', care = caring(M), w = guarded(M);
  M.breed = clamp((M.breed ?? 0.45 + a.rand() * 0.25) + (night ? -0.0001 : 0.00012) * (1 - a.hunger), 0, 1);
  a.resting = a.state === 'sleep';
  if (a.fear > 0.6) { a.round = null; setState(M, a, 'hide', care ? 3 : 6); return; }
  if (a.female && M.den && !night) a.brood = care || M.breed > 0.35 ? -1 : -0.3; else a.brood = 0; // her yellow dress
  // Whoever loiters on the doorstep is shown the fins first, and is only driven off if that does not help. Passers-by are left alone.
  const busy = ['chase', 'eat', 'threaten', 'bolt', 'sleep', 'hide', 'fetch', 'drive'].includes(a.state) || (stage === 'spawn' && a.female), R = M.brood?.out ? (a.female ? 1.15 : 2.1) : 1.5; let seen = null, sd = 9;
  if (!night) for (const b of M.near(w[0], w[1], w[2], R)) if (b.swims && b.species !== 'ram' && b.species !== 'oto' && b.fear < 0.5 && b.y < w[1] + (care && !a.female ? 1.6 : 1) && !(b.species === 'cory' && M.t < (M.shooT || 0))) { const d = dist(b, { x: w[0], y: w[1], z: w[2] }) * (b.shoal ? 1.4 : 1); if (d < sd) { sd = d; seen = b; } }
  a.stoodT = seen && sd < R ? (a.stoodT || 0) + 1 : 0; a.intruder = seen;
  if (seen && !busy && a.stoodT > (seen.shoal && !care ? 3 : 1) && a.rand() < 0.2 + a.aggro * 0.3 + (care ? (a.female ? 0.15 : 0.5) : 0) && dist(a, seen) < 2.7 && M.t > (a.chased || 0)) {
    a.target = seen; a.chased = M.t + (care && !a.female ? 7 + a.rand() * 14 : 14 + a.rand() * 30); drive(M, a, seen); if (mate && mate.fear < 0.3 && dist(mate, seen) < 1.6 && !mate.tight && M.t > (mate.chased || 0) && a.rand() < 0.3 && !['sleep', 'eat', 'court', 'herd', 'fetch'].includes(mate.state)) { mate.chased = M.t + 20; drive(M, mate, seen); } return; // now and then both
  }
  if (a.round && a.state === 'border') { // whoever comes close on his round is shown the fins, and a few are seen off
    const b = a.round.left > 0 && M.t > (a.chased || 0) && M.near(a.x, a.y, a.z, 1.15).find((q) => q.swims && q.species !== 'ram' && q.species !== 'oto' && !(q.esc > 0)); if (b) { a.round.left--; a.chased = M.t + 9 + a.rand() * 14; drive(M, a, b); return; }
  }
  if (a.female && !night && M.brood && a.state !== 'fetch' && !busy && !a.tight && a.fear < 0.3 && M.brood.lost?.()) { setState(M, a, 'fetch', 50); M.log(`${a.name} is fetching one of her young`); M.highlight(() => [a.x, a.y, a.z], 0.8, 'She carries a stray home in her mouth', 1.05, 20); return; }
  if (M.t < a.until) return;
  if (a.state === 'drive') { if (a.round) setState(M, a, 'border', 60); else if (M.den) setState(M, a, a.female && M.brood?.out ? 'herd' : 'guard', 8 + a.rand() * 10); else setState(M, a, 'patrol', 5); return; }
  if (a.round && a.state === 'chase') { setState(M, a, 'border', 60); return; }
  if (a.round) { a.round = null; a.rounds = M.t + (care ? 90 : 170) + a.rand() * (care ? 140 : 200); if (M.den && a.state === 'border') { setState(M, a, care && !M.brood.out && a.rand() < 0.6 ? 'look in' : 'guard', 12 + a.rand() * 10); return; } } // home again, to her
  if (a.state === 'court' && M.den) { setState(M, a, a.female ? 'tend' : 'look in', a.female ? 16 : 12); return; } // she shows him the cave
  if (!a.female && !night && stage !== 'spawn' && a.state !== 'court' && M.t > (a.rounds ??= M.t + 40 + a.rand() * 90)) {
    const pts = [], R = 2.1 + a.rand() * 0.9, from = Math.atan2(a.z - h[2], a.x - h[0]); // along his borders, as far as there is water to swim in
    for (let i = 0; i < 10; i++) { const t = from + a.hand * i * 0.63; for (const q of [1, 0.8, 0.6]) { const x = clamp(h[0] + Math.cos(t) * R * q, -HALF.x + 0.6, HALF.x - 0.6), z = clamp(h[2] + Math.sin(t) * R * q, -HALF.z + 0.6, HALF.z - 0.6), y = M.nav.bedAt(x, z) + 0.45 + 0.35 * a.rand(); if (M.nav.clear(x, y, z) > 0.26 && M.nav.reachable(x, y, z) && M.nav.leaf(x, y, z) < 0.6) { pts.push([x, y, z]); break; } } }
    if (pts.length > 3) { a.round = { pts, i: 0, R, left: 1 + ((a.rand() * 2.4) | 0) }; a.hand = -a.hand; setState(M, a, 'border', 90); M.log(`${a.name} is going round his borders`); M.highlight(() => [a.x, a.y, a.z], 1.1, 'The cichlid patrols his territory', 0.85, 16); return; }
  }
  const near = mate && dist(a, mate) < 2.5 ? 1 : 0.6;
  const eating = 0.12 + a.hunger * 0.25;
  if (a.female && night && M.den) setState(M, a, 'sleep', 60);
  else if (care && a.female && !night) choose(M, a, { spawn: [['tend', 1, 40]], eggs: [['tend', 0.62, 26], ['guard', 0.6, 20], ['sift', eating, 9]], wrigglers: [['tend', 0.55, 18], ['guard', 0.7, 20], ['sift', eating, 8]], fry: [['herd', 1, 60]], young: [['herd', 0.55, 34], ['guard', 0.3, 14], ['sift', eating + 0.2, 14]] }[stage]);
  else if (care && !night) choose(M, a, stage === 'spawn' ? [['look in', 0.7, 14], ['guard', 0.5, 9]] : [['guard', M.brood.out ? 0.95 : 0.62, 18], ['look in', M.brood.out ? 0 : 0.22, 9], ['patrol', (M.brood.out ? 0.12 : 0.3) + a.active * 0.15, 9], ['sift', eating + (M.brood.out ? 0 : 0.1), 12]]);
  else choose(M, a, night ? [['sleep', 1, 60], ['patrol', 0.04, 5]] : [
    ...(a.female && M.den ? [['guard', 0.4 + M.breed * 0.3, 16], ['tend', 0.25 + M.breed * 0.3, 13]] : M.den ? [['guard', 0.38, 12]] : []),
    ['patrol', (a.female && M.den ? 0.36 : 0.42) + a.active * 0.25, 9], ['sift', 0.35 + a.hunger * 0.5, 16], ['inspect', 0.16 + a.curious * 0.25, 7],
    ['court', near * M.breed * (dawnish ? 0.75 : 0.5) * (M.t > (M.courtT || 0) ? 1 : 0), 14], ['clean stone', M.breed > 0.6 ? 0.3 * M.breed : 0, 12], ['rest', 0.2 + (1 - a.energy) * 0.4, 10],
  ]);
  const r = a.rand, ang = r() * 6.28, rad = 0.6 + r() * (a.female ? 1.8 : care ? 1.6 : 4.6), by = M.brood?.out ? w : h; // with young about he stays within sight of them
  a.route = null;
  a.goal = null; const among = a.state === 'patrol' && !M.brood?.out && r() < 0.45; // now and then his way leads through the plants
  for (let i = 0; i < (among ? 40 : 14) && !a.goal; i++) { const far = among && i < 26 ? 1 + r() * 4 : rad, x = clamp(by[0] + Math.cos(ang + i) * far, -HALF.x + 0.6, HALF.x - 0.6), z = clamp(by[2] + Math.sin(ang + i) * far, -HALF.z + 0.6, HALF.z - 0.5), y = M.nav.bedAt(x, z) + (a.state === 'sift' ? 0.28 : 0.4 + r() * 1.1); if (M.nav.clear(x, y, z) > 0.24 && M.nav.reachable(x, y + 0.15, z) && (a.state !== 'sift' || M.nav.sandAt(x, z) < 0) && (!among || i > 25 || M.nav.leaf(x, y, z) > 0.25)) a.goal = [x, y, z]; }
  if (!a.female && !care && a.state === 'patrol' && M.stations && r() < 0.35) { const l = M.stations.filter((q) => q.p[1] < 3.6 && Math.hypot(q.p[0] - h[0], q.p[2] - h[2]) < 9), q = l[(r() * l.length) | 0]; if (q) { q.f ||= M.nav.flood(q.p); a.route = q; a.goal = q.p; a.until = M.t + 30; } } // he makes the rounds, she stays with the home
  a.goal = a.goal || [h[0], h[1] + 0.5, h[2]]; a.pausing = 0;
  if (a.state === 'court' && mate) { setState(M, mate, 'court', a.until - M.t); mate.goal = null; M.courtT = M.t + 60 + r() * 160; a.role = 0; mate.role = 1; M.log(`The cichlid pair is courting at ${M.den ? 'the cave' : 'the home stone'}`); M.highlight(() => [(a.x + mate.x) / 2, (a.y + mate.y) / 2, (a.z + mate.z) / 2], 1.1, 'The cichlid pair courting', 0.95, a.until - M.t); }
  if (a.state === 'clean stone') { M.log(`${a.name} is cleaning the home stone`); M.highlight(() => [a.x, a.y, a.z], 0.9, 'Preparing a nest', 0.8, 12); }
  if (a.state === 'inspect') { a.curious *= 0.3; const v = M.viewer; if (v && r() < 0.35) { a.goal = [clamp(v[0] * 0.25 + a.x * 0.7, -10, 10), clamp(M.nav.bedAt(a.x, 3.6) + 1 + r(), 1, 5), HALF.z - 0.55]; M.log(`${a.name} came to the glass to look at you`); } }
}
// How high the crest stands: full at a rival, half when curious, nearly folded at rest.
const CREST = { threaten: 1, drive: 0.9, 'look in': 0.5, herd: 0.3, court: 0.95, border: 0.4, chase: 0.4, inspect: 0.55, guard: 0.3, tend: 0.2, sleep: 0.05, rest: 0.1, hide: 0, bolt: 0 };
function fins(M, a, mate) {
  let c = CREST[a.state] ?? 0.2; if (M.t > (a.lookT || 0)) { a.lookT = M.t + 0.5; a.met = 0; for (const b of M.near(a.x, a.y, a.z, a.state === 'border' ? 1.5 : 0.8)) if (b !== a && b !== mate && b.swims && b.species !== 'oto') { a.met = a.state === 'border' ? 0.9 : 0.5; break; } }
  if (a.state !== 'sleep' && a.state !== 'hide' && a.state !== 'bolt') c = Math.max(c, a.met);
  a.flickT ??= M.t + 5 + a.rand() * 20; // a slow flick towards the other one, his more often than hers
  if (M.t > a.flickT) { a.flickT = M.t + (a.female ? 28 : 13) + a.rand() * 26; if (mate && dist(a, mate) < 1.8 && c < 0.6 && a.state !== 'sleep') a.flick = M.t; }
  const q = (M.t - (a.flick ?? -9)) / 1.5; if (q < 1) c = Math.max(c, Math.sin(q * Math.PI) ** 2 * (a.female ? 0.6 : 0.9)); a.crestT = a.female ? c * 0.85 : c;
}
/** Sees wood and stone a body length and more ahead and goes round them on the side that is open. */
function round(M, a) {
  if (a.hover || a.ws < 0.3) { a.veer = 0; return; } const L = a.len, r = 0.35 + L * 0.5 + a.speed * L * 0.6, need = 0.12 + L * 0.24, y = clamp(a.wy, -0.5, 0.5), l = Math.hypot(a.wx, a.wz) || 1, t0 = Math.atan2(a.wz / l, a.wx / l);
  const open = (t) => { let c = 9; for (const k of [0.55, 1]) c = Math.min(c, M.nav.hard(a.x + Math.cos(t) * r * k, a.y + y * r * k, a.z + Math.sin(t) * r * k)); return c; };
  if (open(t0) > need) { a.veer = 0; return; } const s = a.veer || a.hand; let best = 0, bs = -9; for (const [d, q] of [[0.5, 0], [-0.5, 0], [0.95, 0.03], [-0.95, 0.03], [1.5, 0.08], [-1.5, 0.08]]) { const v = Math.min(open(t0 + d * s), need) - q - (d < 0 ? (a.veer ? 0.12 : 0.02) : 0); if (v > bs) { bs = v; best = d * s; } }
  a.veer = Math.sign(best); a.wx = Math.cos(t0 + best) * l; a.wz = Math.sin(t0 + best) * l; a.ws *= Math.abs(best) > 0.9 ? 0.65 : 0.85;
}
/** The corydoras on the doorstep are sent off: they go together, one after another, and settle further on. */
function shoo(M, b) {
  const h = M.ramHome, G = M.gang; M.shooT = M.t + 50 + M.rand() * 80;
  for (const c of M.by.cory) if (dist(c, b) < 1.8 && c.state !== 'air dash') { leave(c); setState(M, c, 'scurry', 4 + c.rand() * 2); c.until = M.t + 4 + c.rand() * 2; c.settleT = M.t + (c === b ? 0 : 0.1 + c.rand() * 0.9); let best = null, bs = -99; for (let i = 0; i < 14; i++) { const t = Math.atan2(c.z - h[2], c.x - h[0]) + (c.rand() - 0.5) * 2.4, r = 1.6 + c.rand() * 1.4, x = clamp(c.x + Math.cos(t) * r, -HALF.x + 0.5, HALF.x - 0.5), z = clamp(c.z + Math.sin(t) * r, -HALF.z + 0.5, HALF.z - 0.5), v = Math.hypot(x - h[0], z - h[2]) - Math.hypot(x - b.x, z - b.z) * 0.3; if (v > bs && M.nav.hard(x, M.nav.bedAt(x, z) + 0.2, z) > 0.24 && M.nav.roofAt(x, z) > 0.14) { bs = v; best = [x, 0, z]; } } c.goal = best || pick(M, c, 2.6); }
  G.shooed = M.t; if (Math.hypot(G.p[0] - h[0], G.p[2] - h[2]) < 2.4) G.until = Math.min(G.until, M.t + 3); // and look for another place
}
// ---- how a visitor is made to leave ----
// Nothing here runs in an order. Every moment he picks what suits: how heated he is, who it is, how it stands and how close, and what he has just done. His heat rises while the other stays
// and falls when it gives way, so one leaves at the sight of his fins and another has to be pushed off the sand with the mouth. The acts are those described for small cichlids:
// broadside with the fins up, head-on with the gills flared, a rush that stops short, a push with the closed mouth, and a nip.
function drive(M, a, b) { a.target = b; a.heat = 0.12 + a.aggro * 0.25 + a.rand() * 0.25 + (b.seen > M.t - 60 ? 0.25 : 0); b.seen = M.t; a.act = null; a.actT = 0; a.touched = 0; a.fails = 0; a.lastT = M.t; setState(M, a, 'drive', 22); }
function give(M, a, b, hard) { // how the other one takes it
  b.fear = clamp(b.fear + 0.12 * hard, 0, 1); const c = Math.atan2(b.z - a.z, b.x - a.x);
  if (b.species === 'cory') { if (hard > 0.8 && a.rand() < 0.4 && M.t > (M.shooT || 0)) shoo(M, b); else { leave(b); const w = guarded(M); let best = null, bs = -9; for (let i = 0; i < 12; i++) { const t = Math.atan2(b.z - w[2], b.x - w[0]) + (b.rand() - 0.5) * 2.2, r = 1 + b.rand() * 1.2, x = clamp(b.x + Math.cos(t) * r, -HALF.x + 0.5, HALF.x - 0.5), z = clamp(b.z + Math.sin(t) * r, -HALF.z + 0.5, HALF.z - 0.5), v = Math.hypot(x - w[0], z - w[2]) + 0.3 * Math.cos(t - c); if (v > bs && M.nav.hard(x, M.nav.bedAt(x, z) + 0.2, z) > 0.24 && M.nav.roofAt(x, z) > 0.14) { bs = v; best = [x, 0, z]; } } setState(M, b, 'scurry', 2 + b.rand() * 2.5); b.settleT = M.t; b.goal = best || pick(M, b, 2.6); } }
  else if (hard > 0.8) startle(M, b, a.x, a.z, 0.3); else { b.wx = Math.cos(c); b.wz = Math.sin(c); b.ws = Math.max(b.ws, 1.6); b.hover = false; b.nextSteer = M.t + 0.35 + b.rand() * 0.4; }
}
const bitten = [0, 0, 0];
function press(M, a) {
  const b = a.target, t = M.t, w = guarded(M), dt = 1 / 12, done = (say) => { a.act = null; a.presses = null; a.until = 0; if (say) M.log(`${a.name} ${say} ${b.species === 'cory' ? b.name : 'an intruder'}`); };
  if (!b || a.fear > 0.6) return done(); const home = a.round ? 9 : Math.hypot(b.x - w[0], b.z - w[2]), dx = b.x - a.x, dz = b.z - a.z, r = Math.hypot(dx, dz) || 1, off = Math.hypot(r, b.y - a.y), n = a.len * PIVOT, to = Math.atan2(dz, dx), R = M.brood?.out ? 1.75 : 1.45, armour = b.species === 'cory', going = b.esc > 0 || b.state === 'scurry' || (b.speed * b.len > 0.35 && Math.cos(b.yaw - to) > 0.3);
  a.heat = clamp(a.heat + dt * (going ? -0.3 : (a.round ? 0.05 : 0.09 + 0.1 * clamp(1.4 - home, 0, 1))), 0, 1);
  if (off > 2.6 || (going && a.stateT > 1.2 && (home > R || (a.round && off > 0.9))) || a.stateT > 20 || t > a.lastT + 6 + 3 * a.seed || (going && a.touched && off > 1)) return done(a.touched ? (armour ? 'pushed' : 'nipped') : 'saw off');
  if (!a.act || t > a.actT) { // what next?
    const h = a.heat, q = (k, v) => (v * (a.last === k ? 0.35 : 1)) + a.rand() * 0.35, near = off < 1.4 ? 1 : 0.4, U = { side: q('side', 0.55 - h * 0.45), front: q('front', 0.35 + 0.3 * h - h * h * 0.4), dash: q('dash', (armour ? 0.1 : 0.3) + h * 0.35) * (off > 0.7 ? 1 : 0.5), push: q('push', (armour ? 0.42 : 0.15) + h * (armour ? 0.95 : 0.5)) * near, nip: q('nip', (armour ? 0.05 : 0.22) + h * (armour ? 0.55 : 0.9)) * (off < 1 ? 1 : 0.3) };
    if (home < 0.7 && caring(M) && !a.round) { U.push += 0.3; U.nip += 0.2; U.side -= 0.3; } let k = 'side'; for (const p in U) if (U[p] > U[k]) k = p; a.act = k; a.last = k; a.met2 = false; a.nipT = 0; a.nearG = 9; a.nearT = t; a.actT = t + { side: 1.1 + a.rand() * 1.6, front: 0.8 + a.rand() * 1.3, dash: 0.7 + a.rand() * 0.4, push: 2.2 + a.rand() * 1.4, nip: 2.6 }[k]; a.aim = k === 'nip' ? PIVOT - (a.rand() < 0.75 ? 0.92 : 0.72) : a.rand() < 0.65 ? -0.3 : 0.05; a.hand = a.rand() < 0.5 ? -a.hand : a.hand;
  }
  // The place his mouth goes for: the root of the tail or the flank.
  const u = a.aim * b.len, v = b.speed * b.len * Math.min(0.35, r * 0.4), gx = b.x + Math.cos(b.yaw) * (u + v), gz = b.z + Math.sin(b.yaw) * (u + v), gy = b.y + (armour ? b.len * (a.act === 'nip' ? 0.05 : 0.13) : 0), mx = a.x + Math.cos(a.yaw) * n, mz = a.z + Math.sin(a.yaw) * n, my = a.y + Math.sin(a.pitch) * n, gap = Math.hypot(gx - mx, gy - my, gz - mz), hit = 0.065 + b.len * (armour ? 0.17 : 0.13);
  const aim = Math.atan2(gz - a.z, gx - a.x), flat = Math.hypot(gx - a.x, gz - a.z), go = (v) => { toward(a, gx, gy + clamp(flat - n, 0, 0.3) * 0.3 + (armour ? (a.act === 'nip' ? clamp(flat - n - 0.1, 0, 0.07) : 0.07) : 0), gz, v); a.face = aim; if (flat < 1) a.nose = clamp(Math.atan2(gy - a.y, Math.max(flat, 0.2)), -0.75, 0.4); }; // comes from a little above, nose first
  // It keeps out of his reach: he does not hang on behind it, but thinks of something else, and after a try or two he lets it be.
  if ((a.act === 'nip' || a.act === 'push') && !a.met2) {
    if (gap < a.nearG - 0.02) { a.nearG = gap; a.nearT = t; }
    else if (t > a.nearT + 0.9 + 0.5 * a.seed) { a.fails++; a.heat *= 0.8; if (a.rand() < a.fails * 0.3) return done(a.touched ? (armour ? 'pushed' : 'nipped') : 'saw off'); a.actT = 0; a.gape = 0; a.hover = true; a.face = to; a.ws = 0; return; }
  }
  // A bite wants way on: once his nose points there he swims at it with real strokes. Too close and turned away, he backs off first for a run-up.
  const lunge = (v) => { go(v); const e = Math.abs(wrap(aim - a.yaw)); if (flat < n + 0.16 && e > 0.5) { a.hover = true; a.wx = -dx / r; a.wz = -dz / r; a.wy = 0.15; a.ws = 1; } else if (e < 0.55 && flat > n + 0.07) a.face = null; };
  switch (a.act) {
    case 'side': a.hover = true; toward(a, b.x, b.y + 0.1, b.z, 0.35); if (off > 1.1) { a.hover = false; a.ws = 1.1; break; } a.face = to + a.hand * 1.2; a.shimmy = Math.sin(t * 5 + a.seed * 9) > 0.3; a.flare = 0.3; break;
    case 'front': toward(a, b.x, b.y + 0.06, b.z, off > 1 ? 1 : 0.4); a.hover = off < 1; a.face = to; a.nose = -0.16; a.flare = 1; if (gap < hit + 0.05) a.ws = 0; break; // head down, gills out, a little nearer
    case 'dash': if (a.met2 || gap < 0.28) { a.met2 = true; a.hover = true; a.face = to; a.ws = 0; a.flare = 0.8; } else lunge(2.6); break; // a rush that stops short
    case 'push': go(gap < 0.25 ? 0.6 : 1.05); a.presses = b; a.flare = 0.15; if (gap < hit) { if (!a.met2) { a.met2 = true; a.bite = 0.5; a.touched++; a.lastT = t; a.actT = t + 0.5 + a.rand() * 1.1; } a.ws = 0.75; a.hover = false; a.heat = Math.max(0, a.heat - 0.02); if (t > a.actT - 0.12) { give(M, a, b, armour ? 0.5 : 0.6); a.act = null; } } break; // closed mouth, and leans in
    case 'nip': // open mouth on the way in, shut on the skin, a tug, and backs off
      if (a.met2) { a.hover = true; a.face = to; if (t < a.nipT) { a.ws = 0; a.presses = b; break; } a.presses = null; if (a.nipT) { a.nipT = 0; give(M, a, b, 1); } toward(a, a.x * 2 - b.x, a.y, a.z * 2 - b.z, 0.5); break; }
      lunge(gap < 0.35 ? 1.5 : gap < 0.7 ? 2.4 : 1.9); a.gape = clamp((0.42 - gap) / 0.2, 0, 1); a.presses = gap < 0.3 ? b : null; pose(b); a.nipT = clearOf(b, mx, my, mz, 0.09, bitten) > 0 ? (a.nipT || 0) + dt : 0; /* how long he has been at it */
      if (clearOf(b, mx, my, mz, 0.03 + Math.min(0.025, a.nipT * 0.05), bitten) > 0) { a.met2 = true; a.nipT = t + 0.16; a.gape = 0; a.touched++; a.lastT = t; a.heat *= 0.7; a.actT = t + 0.6 + a.rand() * 0.5; } break;
  }
  if (off > 0.95 || (off > 0.6 && a.act !== 'push' && a.act !== 'nip')) avoid(M, a, 0.3, 0.3); else if (M.nav.hard(a.x, a.y, a.z) < 0.2) avoid(M, a, 0.2, 0.2);
}
export function steerRam(M, a) {
  const h = M.ramHome, mate = a.mate, t = M.t; fins(M, a, mate);
  a.hover = false; a.face = null; a.nose = 0; a.steep = 0; a.shimmy = false; a.chew = false; a.over = 0; a.flut = undefined; if (a.pk && !['clean stone', 'sift'].includes(a.state)) a.pk = null;
  a.goal ||= [h[0], h[1] + 0.5, h[2]]; a.flare = 0; a.presses = null; a.gape = 0;
  a.patternT = a.fear > 0.3 ? 0.9 : a.brood ? a.brood : a.state === 'court' || a.state === 'clean stone' ? -0.8 : a.state === 'drive' || a.state === 'chase' ? 0.25 : 0;
  a.spreadT = { court: 1, drive: 0.9, border: 0.8, chase: 0.3, 'look in': 0.7, bolt: 0.2, sleep: 0.3, rest: 0.45 }[a.state] ?? 0.55;
  const d = M.den, cave = d && (a.state === 'look in' || a.state === 'tend' || a.state === 'hide' || (a.state === 'fetch' && M.brood?.held.length && a.homing) || (a.female && (a.state === 'sleep' || (a.state === 'guard' && !M.brood?.out))));
  if (a.tight && !cave) { denWay(M, a, 9, 0.45, a.state === 'drive' || a.state === 'chase' ? 1.4 : 0.9, toward); if (a.tight) return; }
  if (!a.tight && a.state !== 'chase' && a.state !== 'bolt' && a.state !== 'hide' && a.state !== 'fetch' && a.state !== 'drive' && !(a.female && M.brood?.stage === 'spawn') && feed(M, a, (f) => f.y < WATER_Y - 0.6, 1.5)) return avoid(M, a, 0.4, 0.2);
  const go = (p, v, stop = 0.2) => { const l = toward(a, p[0], p[1], p[2], v); if (l < stop) { a.hover = true; a.face = a.face ?? a.yaw; a.ws = Math.min(0.12, l); } else if (l < 0.8) a.ws = Math.max(0.25, v * l / 0.8); return l; };
  switch (a.state) {
    case 'guard': { // she looks out of the cave, he hangs a little off it, or by the young; both turn to whoever passes
      let l, out = d.yaw, most = 0.55;
      if (cave) l = denWay(M, a, 0.52 + 0.04 * Math.sin(t * 0.23 + a.seed * 30), 0.4 + 0.05 * Math.sin(t * 0.37 + a.seed * 9), 0.8, toward) ? 0 : 1;
      else { let p = d.post; most = 1.3; if (M.brood?.out) { const b = M.brood, k = Math.atan2(b.z - d.mouth[2], b.x - d.mouth[0]) + 0.9 * Math.sin(t * 0.07 + a.seed * 9), q = [b.x + Math.cos(k) * 0.85, 0, b.z + Math.sin(k) * 0.85]; q[1] = M.nav.bedAt(q[0], q[2]) + 0.6; if (M.nav.clear(...q) > 0.26 && M.nav.reachable(...q)) p = q; out = k; } const k = Math.sin(t * 0.21 + a.seed * 30); l = go([p[0] - d.dir[1] * k * 0.12, p[1] + 0.05 * Math.sin(t * 0.37 + a.seed * 9), p[2] + d.dir[0] * k * 0.12], 1, 0.35); }
      if (l < 0.35) { if ((a.watchT || 0) < t) { a.watchT = t + 1.2 + a.rand() * 4; const n = M.near(a.x, a.y, a.z, 1.9).filter((b) => b.swims && b !== a && b.species !== 'oto'), b = n[(a.rand() * n.length) | 0]; a.watch = clamp(b ? wrap(Math.atan2(b.z - a.z, b.x - a.x) - out) : a.rand() - 0.5, -most, most); } a.face = out + (a.watch || 0); if (!cave) a.ws = Math.max(a.ws, Math.min(0.4, l * 1.5)); }
      break;
    }
    case 'tend': { // works along the roof upside down, picks up what fell, and fans fresh water over the eggs
      const st = M.brood?.stage, laying = st === 'spawn'; if (!a.workT || a.workT < t || !a.work) { const q = a.rand(); a.work = laying ? 'roof' : st === 'eggs' ? (q < 0.5 ? 'fan' : q < 0.85 ? 'roof' : 'floor') : st === 'wrigglers' ? (q < 0.55 ? 'floor' : 'fan') : q < 0.6 ? 'roof' : 'floor'; a.workT = t + (a.work === 'fan' ? 6 + a.rand() * 8 : 4 + a.rand() * 6); a.workF = 0.02 + a.rand() * 0.2; }
      const s = d.at(a.workF), roof = a.work === 'roof', slow = t * 0.55 + a.seed * 20, h = roof ? (s.top - a.len * 0.2) / Math.min(s.top, 0.75) : a.work === 'fan' ? 0.42 : 0.33;
      if (!denWay(M, a, a.workF, h, 0.7, toward)) break; const inn = wrap(d.yaw + Math.PI); a.face = a.workY ??= Math.abs(wrap(a.yaw - inn)) < 1.6 ? inn : d.yaw; if (Math.abs(wrap(a.face - a.yaw)) > 1.6) a.workY = undefined;
      if (roof) { a.over = 2.75 * a.hand; a.nose = 0.1 + 0.05 * Math.sin(slow * 1.7); a.face += 0.16 * Math.sin(slow); a.flut = 0.75; if (a.bite <= 0 && a.rand() < (laying ? 0.05 : 0.1)) a.bite = 1; }
      else if (a.work === 'floor') { a.nose = -0.32 - 0.1 * Math.max(0, Math.sin(slow * 2.3)); a.face += 0.3 * Math.sin(slow * 0.7); a.flut = 0.6; if (a.bite <= 0 && a.rand() < 0.07) a.bite = 1; }
      else { a.nose = 0.16; a.face += 0.12 * Math.sin(slow * 0.6); a.flut = 1.25; a.spreadT = 0.75; a.shimmy = false; } break;
    }
    case 'look in': { // he comes to the entrance, sees to her and the eggs, and is off again; in only as far as his head
      const deep = M.brood?.stage === 'spawn' ? 0.62 : 0.86; if (denWay(M, a, deep, 0.5, 0.8, toward)) { a.face = wrap(d.yaw + Math.PI) + 0.14 * Math.sin(t * 0.6 + a.seed * 9); a.flut = 0.8; a.shimmy = M.brood?.stage === 'spawn' && Math.sin(t * 0.8 + a.seed * 7) > 0.55; } break;
    }
    case 'herd': { // out with the young: a little way, a stop, never further than they can follow; now and then a flick of the fins calls them in
      const b = M.brood; if (!b?.out && !d.holds(b.x, b.y, b.z)) break; const lag = Math.hypot(b.x - a.x, b.z - a.z) - (b.stage === 'young' ? 0.7 : 0);
      if (!a.herd || M.t > a.herdT) { const c = d.mouth, was = Math.atan2(a.z - c[2], a.x - c[0]); a.herd = null; for (let i = 0; i < 24 && !a.herd; i++) { const k = Math.abs(wrap(was - d.yaw)) < 1.9 ? was + (a.rand() - 0.5) * 2.2 : d.yaw + (a.rand() - 0.5) * 2, r = 0.7 + a.rand() * 1.9, x = c[0] + Math.cos(k) * r, z = c[2] + Math.sin(k) * r, y = M.nav.bedAt(x, z) + 0.34; if (Math.abs(x) < HALF.x - 0.7 && Math.abs(z) < HALF.z - 0.7 && M.nav.clear(x, y, z) > 0.24 && M.nav.reachable(x, y + 0.1, z) && M.nav.leaf(x, y, z) < 0.35 && M.nav.roofAt(x, z) > 0.15 && Math.hypot(x - a.x, z - a.z) < 1.8) a.herd = [x, y, z]; } a.herd ||= d.place(1.35, 0.6); a.herdT = M.t + 14 + a.rand() * 16; a.stopT = 0; }
      const l = go(a.herd, 0.62, 0.16); if (lag > 0.5) { a.ws *= clamp(1.6 - lag * 1.6, 0, 1); if (lag > 0.9) { toward(a, b.x, b.y + 0.2, b.z, 0.7); if (M.t > (a.callT || 0)) { a.callT = M.t + 5; a.flick = M.t; } } }
      if (l < 0.2) { a.hover = true; a.face = a.yaw + 0.1 * Math.sin(t * 0.5 + a.seed * 7); a.nose = Math.sin(t * 0.43 + a.seed * 5) > 0.35 ? -0.3 : 0; a.chew = a.nose < 0; } break;
    }
    case 'fetch': { // takes up a stray, and another if it is near, and sets them down in the cave; from there they find their own way back
      const B = M.brood; let f = a.homing ? null : B.lost(); if (f && B.held.length && Math.hypot(f.x - a.x, f.z - a.z) > 0.9) f = null; if (B.held.length > 2) f = null;
      if (f) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw), n = a.len * 0.48, l = Math.hypot(f.x - a.x - c * n, f.y - a.y + 0.02, f.z - a.z - s * n), r = Math.hypot(f.x - a.x, f.z - a.z) || 1; toward(a, f.x - ((f.x - a.x) / r) * n * 0.8, f.y + 0.02, f.z - ((f.z - a.z) / r) * n * 0.8, l > 0.8 ? 1.15 : 0.55); a.face = Math.atan2(f.z - a.z, f.x - a.x); a.hover = r < 0.7; a.chew = l < 0.3; if (l < 0.17) { B.take(f); a.bite = 1; } }
      else if (B.held.length) { a.homing = true; a.flut = 0.8; if (denWay(M, a, 0.34, 0.36, 1, toward)) { a.face = wrap(d.yaw + Math.PI); a.nose = -0.25; a.chew = true; } }
      else { a.homing = false; a.until = 0; } if (a.stateT > 45 && !B.held.length) { a.homing = false; a.until = 0; for (const q of B.fry) q.stray = 0; } if (a.hover && f) return avoid(M, a, 0.12, 0.2); break;
    }
    case 'chase': { const b = a.target; if (b && dist(b, a.round || !d ? { x: h[0], y: h[1], z: h[2] } : { x: guarded(M)[0], y: ward[1], z: ward[2] }) < (a.round ? a.round.R + 0.6 : 2.3)) { toward(a, b.x, b.y + 0.05, b.z, b.shoal ? 2 : a.round ? 2.9 : 4.2); b.fear = Math.max(b.fear, 0.35); if (b === mate) { b.until = Math.max(b.until, t + 0.3); if (dist(a, b) < 0.5) a.until = 0; } } else a.until = 0;
      break; }
    case 'border': { const w = a.round; if (!w) { a.until = 0; break; } if (w.i >= w.pts.length || a.stateT > 85) { a.until = 0; break; } const p = w.pts[w.i], l = toward(a, ...p, 0.8 + 0.25 * Math.sin(t * 0.5 + a.seed * 20)); if (w.at !== w.i) { w.at = w.i; w.t = t; } if (l < 0.45 || t - w.t > 9) w.i++; break; } // slowly, never quite stopping
    case 'bolt': { const l = go(a.goal, 3.6, 0.3); if (l < 0.4) a.until = 0; break; }
    case 'drive': return press(M, a);
    case 'court': {
      if (!mate) break;
      // Parallel and slightly offset, circling the stone; the male quivers.
      const w = t * 0.35, cx = h[0] + Math.cos(w) * 0.38, cz = h[2] + Math.sin(w) * 0.38, s = a.role ? 1 : -1;
      a.hover = true; const l = toward(a, cx + Math.cos(w) * 0.2 * s, h[1] + 0.55 + Math.sin(t * 0.8 + s) * 0.05, cz + Math.sin(w) * 0.2 * s, 0.8);
      if (l > 1) a.hover = false; else { a.ws = clamp(l * 1.8, 0, 0.8); a.face = w + Math.PI / 2; a.shimmy = !a.female && Math.sin(t * 0.9) > 0.35; }
      break;
    }
    case 'clean stone': { if (a.pk || (t > (a.pkT || 0) && a.pkGo)) { if (peck(M, a, a.pk && a.pk.leg ? a.pkYaw : (a.pkYaw = Math.atan2(h[2] - a.z, h[0] - a.x)), -0.6)) { a.pkGo = false; a.pkT = t + 0.3 + a.rand() * 1.4; a.pkK = a.rand() * 6.28; } if (a.steep) return; break; } const k = (a.pkK ??= a.seed * 9); go([h[0] + Math.cos(k) * 0.5, h[1] + 0.32, h[2] + Math.sin(k) * 0.5], 0.7, 0.16); if (a.hover) a.pkGo = true; break; }
    case 'sift': {
      if (a.pk) { if (peck(M, a, a.pkYaw, -0.65, (x, z) => digAt(M, x, z, -Math.cos(a.yaw), -Math.sin(a.yaw), 0.22, 0.013, 3))) { a.pausing = 1.4 + a.rand() * 2.4; a.hunger = clamp(a.hunger - 0.004, 0, 1); } if (a.steep) return; break; }
      const l = go(a.goal, 0.75, 0.16); if (a.pausing > 0) { a.chew = true; a.hover = true; a.face = a.yaw; a.ws = Math.min(a.ws, 0.1); if ((a.pausing -= 1 / 12) > 0) break; // chews, level again, then the next place a few centimetres on
        const y = a.yaw + (a.rand() - 0.5) * 2, x = a.x + Math.cos(y) * 0.5, z = a.z + Math.sin(y) * 0.5; if (M.nav.clear(x, M.nav.bedAt(x, z) + 0.34, z) > 0.2 && Math.abs(x) < 11.4 && Math.abs(z) < 4) a.goal = [x, M.nav.bedAt(x, z) + 0.34, z]; break; }
      if (l < 0.18) { a.pkYaw = a.yaw; a.pk = { leg: 0, t }; }
      break;
    }
    case 'sleep': { if (cave) { if (denWay(M, a, 0.16, 0.34, 0.5, toward)) a.face = d.yaw + 0.05 * Math.sin(t * 0.2); a.patternT = 0.5; a.flut = 0.35; break; } const s = [h[0] + (a.female ? 0.45 : -0.45), M.nav.bedAt(h[0] + (a.female ? 0.45 : -0.45), h[2]) + 0.24, h[2] + 0.35]; go(s, 0.5, 0.25); a.patternT = 0.5; break; }
    case 'hide': if (!d) go(M.cave, 2.6, 0.5); else if (denWay(M, a, a.female ? 0.12 : 0.66, 0.4, 2.2, toward)) a.face = d.yaw; break;
    case 'rest': go([a.goal[0], M.nav.bedAt(a.goal[0], a.goal[2]) + 0.26, a.goal[2]], 0.6, 0.25); break;
    default: { // patrol, inspect: glide, stop, look, glide
      const l = go(a.goal, (a.state === 'inspect' ? 0.7 : 0.85) * (a.route ? 1.35 : 1) * (0.75 + 0.5 * Math.max(0, Math.sin(t * 0.45 + a.seed * 20))), 0.3); if (a.route && l > 1 && M.nav.along(a.route.f, a.x, a.y, a.z, a.goal, hop)) [a.wx, a.wy, a.wz] = hop;
      if (l < 0.32) { a.pausing += 1 / 12; if (a.state === 'inspect') { a.ey = 0.1; } if (a.pausing > 1 + a.seed * 3 && a.state === 'patrol') { a.until = 0; } }
      if (mate && a.female && a.state === 'patrol' && dist(a, mate) > 2.2) toward(a, mate.x, mate.y, mate.z, 0.9);
    }
  }
  if (a.tight) return; round(M, a); if (cave && Math.hypot(a.x - d.gate[0], a.z - d.gate[2]) < 0.9) { const m = a.margin; a.margin = 0.12; avoid(M, a, 0.2, 0.4); a.margin = m; } else avoid(M, a, 0.45, 0.4); // close to his own door he minds the stones less
}
/** The schools know whose ground it is: they swing round it while one of the pair is there. */
export function respect(M, a) {
  if (a.esc > 0 || M.day < 0.12) return;
  // Whoever has him in front of them with his fins up gives way: the school opens, flows round him and closes behind him, without a fright.
  for (const r of M.by.ram) { const s = r.state, k0 = s === 'chase' ? 1.7 : s === 'drive' ? (r.target === a ? 0.12 : 1.3) : s === 'border' ? 0.6 : 0; if (!k0) continue; const ahead = s === 'border' ? 0.2 : 0.45, x = a.x - r.x - Math.cos(r.yaw) * ahead, y = a.y - r.y, z = a.z - r.z - Math.sin(r.yaw) * ahead, l = Math.hypot(x, y, z), far = s === 'border' ? 0.9 : 1.6; if (l > far || l < 1e-3) continue; const k = (1 - l / far) * k0 * (1.5 - a.bold * 0.5); a.wx += (x / l) * k; a.wy += (y / l) * k * 0.5 + k * 0.12; a.wz += (z / l) * k; const m = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= m; a.wy /= m; a.wz /= m; a.ws = Math.max(a.ws, Math.min(2.4, s === 'border' ? a.ws : 0.7 + 1.5 * k)); }
  const w = guarded(M), x = a.x - w[0], y = a.y - w[1], z = a.z - w[2], R = M.brood?.out ? 1.2 : 1.35, l = Math.hypot(x, y, z); if (l > R || l < 1e-3) return;
  let there = false; for (const r of M.by.ram) if (Math.hypot(r.x - w[0], r.z - w[2]) < 1.6 && r.state !== 'sleep') there = true; if (!there) return;
  const k = (1 - l / R) * (1.6 - a.bold) * (caring(M) ? 0.4 : 1); /* with young about they are sent off by him, not by a rule */ a.wx += (x / l) * k; a.wy += (Math.max(0.15, y / l)) * k * 0.7; a.wz += (z / l) * k; const m = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= m; a.wy /= m; a.wz /= m;
}
/** The pair falls out: one drives the other round the home stone, then they settle again. */
export function ramTiff(M) {
  const a = M.by.ram[M.rand() < 0.7 ? 0 : 1], b = a.mate, h = M.ramHome; if (caring(M) || a.tight || b.tight || a.fear > 0.3 || b.fear > 0.3 || dist(a, b) > 2.6 || a.state === 'eat' || b.state === 'eat') return false;
  let best = null, bs = -1; for (let i = 0; i < 20; i++) { const t = M.rand() * 6.28, r = 1.2 + M.rand() * 1.2, p = [clamp(h[0] + Math.cos(t) * r, -HALF.x + 0.7, HALF.x - 0.7), 0, clamp(h[2] + Math.sin(t) * r, -HALF.z + 0.6, HALF.z - 0.6)]; p[1] = M.nav.bedAt(p[0], p[2]) + 0.45 + M.rand() * 0.9; const d = Math.hypot(p[0] - a.x, p[2] - a.z); if (d > bs && M.nav.clear(...p) > 0.28 && M.nav.reachable(...p)) { bs = d; best = p; } }
  if (!best) return false;
  a.target = b; setState(M, a, 'chase', 2.6); setState(M, b, 'bolt', 3); b.goal = best;
  M.log(`${a.name} drives ${b.name} round the stone`); M.highlight(() => [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], 1.3, 'The cichlid pair quarrels', 0.95, 5); return true;
}
export function ramDisplay(M) {
  const a = M.by.ram[caring(M) ? 0 : (M.rand() * 2) | 0]; if (a.fear > 0.2 || a.tight) return false;
  setState(M, a, 'inspect', 12); const x = clamp(M.viewer ? M.viewer[0] * 0.3 : 2, -6, 8); a.goal = [x, M.nav.bedAt(x, 3.8) + 1.3, HALF.z - 0.55]; a.pausing = 0; a.spreadT = 1;
  M.log(`${a.name} is showing off at the front glass`); M.highlight(() => [a.x, a.y, a.z], 1, 'A cichlid displays', 0.9, 12); return true;
}

// ---- corydoras ----
const step2 = [0, 0], hop = [0, 0, 0];
// What a corydoras does with its day: how much it likes it, how long it stays with it (s), and how much its own temper changes that. What it did just now bores it.
const WAYS = {
  forage: [1, 150, 0.3], dig: [0.4, 60, 0.7], perch: [0.2, 24, 0.6], 'pile rest': [0.18, 110, 0.6], follow: [0.08, 12, 0.8], nudge: [0.01, 9, 0.9], squeeze: [0.08, 24, 0.8], scurry: [0.012, 2.5, 0.8],
};
/** How it moves along the ground: weight while searching and while travelling, seconds, share of the wanted speed while searching and while travelling, smooth or in bursts. */
const GAITS = {
  glide: [1, 1, [8, 26], [0.5, 0.85], true], hop: [0.02, 0.08, [1.5, 3], [0.8, 1], false], shuffle: [0.6, 0.08, [5, 14], [0.26, 0.45], true], rest: [0.45, 0.07, [1.5, 6], [0, 0], true], dash: [0.004, 0.01, [0.5, 1.1], [2.2, 1.5], false],
};
const GOING = Object.keys(GAITS);
const DIG = { in: [0.9, 2.6], chew: [0.8, 3.2], rounds: [2, 5], find: 0.2, call: 2.5 }; // seconds with the snout in the ground and chewing over it, tries before a spot counts as empty, chance to find something in a try, how far others notice
const BORED = 80, FORGETS = 260, CELL = 0.5, MX = Math.ceil((2 * HALF.x) / CELL), MZ = Math.ceil((2 * HALF.z) / CELL); // seconds; patches of ground each one remembers
const patch = (x, z) => clamp(Math.floor((x + HALF.x) / CELL), 0, MX - 1) + MX * clamp(Math.floor((z + HALF.z) / CELL), 0, MZ - 1);
const between = (a, [p, q]) => p + a.rand() * (q - p);
/** 1 where it has just been searching, fading to 0 as it forgets. */
const searched = (M, a, x, z) => Math.exp((a.searched[patch(x, z)] - M.t) / (FORGETS * (0.6 + 0.8 * a.seed)));
const temper = (a, k) => { const s = Math.sin(a.seed * 531.7 + k * 41.3) * 9173.1; return (s - Math.floor(s)) * 2 - 1; }; // -1 to 1, fixed for life
const snout = (a, o) => { const k = a.len * 0.36 * Math.cos(a.pitch); o[0] = a.x + Math.cos(a.yaw) * k; o[1] = a.z + Math.sin(a.yaw) * k; return o; };
/** How likely a spot is still worth digging: 1 on level or heaped ground, a third where it is 8 mm down, next to nothing at 15. */
const keen = (M, x, z) => Math.exp(-((Math.max(0, -(M.world.sand?.offset?.(x, z) ?? 0)) / 0.08) ** 2));
/** What the snout does to the ground: stones fly, a little cloud, and a dent where the bed can be dug. */
function digAt(M, x, z, dx, dz, r, deep, stones) {
  if (M.nav.sandAt(x, z) > -0.05) return;
  if (Math.random() < keen(M, x, z)) { M.world.sand?.dig?.(x, z, r, deep); M.world.sand?.push?.(x, z, dx, dz, r, deep * 0.6); }
  M.grains.push(x, z, r * 0.5, 0.35); M.grains.toss(x, z, dx, dz, stones); M.grains.toss(x, z, dx, dz, Math.round(deep * 200 + Math.random() * 2), 0.28); M.puff(x, z, 2); // a few fly, more just tumble aside
}
/** Something shoots off close above the ground: a puff, a few stones and a shallow furrow behind it. */
export function stir(M, a, k) { // k 0 to 1: how hard
  const f = Math.cos(a.yaw), h = Math.sin(a.yaw), x = a.x - f * a.len * 0.3, z = a.z - h * a.len * 0.3, sand = M.nav.sandAt(x, z) < -0.05;
  M.world.silt?.puff?.(x, M.nav.live(x, z) + 0.03, z, k, -f * k * 0.5, -h * k * 0.5); M.puff(x, z, (sand ? 1 : 0) + Math.round(k * 9), k);
  if (sand && k > 0.12) { M.world.sand?.push?.(x, z, -f * 0.25, -h * 0.25, 0.1 + 0.08 * k, 0.012 * k); M.grains.push(x, z, 0.12 + 0.08 * k, 0.3 + 0.4 * k); if (k > 0.3) M.grains.toss(x, z, -f, -h, 1 + Math.round(k * 2), 0.4 + 0.6 * k); }
}
/** The gang shares a place to be. Every few minutes it moves on, right across the floor. */
export function makeGang(M) {
  const spots = (M.layout.places ?? [['the front of the path', 3.8, 3.5], ['the right corner', 9.4, 2.9], ['the trunk', 6.6, 0.9], ['the arch', 1.9, -1.4], ['the back', 2.5, -3.7], ['the left front', -2.6, 3.4], ['the foot of the cliff', -7.4, 3.6], ['the old stones', 0.9, 1.3], ...(M.den ? [['the sand before the cave', M.den.mouth[0] + M.den.dir[0] * 1.1, M.den.mouth[2] + M.den.dir[1] * 1.1]] : [])])
    .map(([name, x, z]) => ({ name, p: M.nav.floorSpot(x, z), seen: -999 })).filter((s, i, l) => s.p && l.findIndex((o) => o.p && Math.hypot(o.p[0] - s.p[0], o.p[2] - s.p[2]) < 1) === i);
  const way = M.nav.floorTo(...[M.coryPile[0], M.coryPile[2]]);
  // Low places under wood and stone that a corydoras fits into, each with the open ground in front of it.
  const gaps = [], n = M.nav, C = 0.25, over = (x, z, h) => n.hard(x, n.bedAt(x, z) + h, z);
  for (let x = -HALF.x + 0.6; x < HALF.x - 0.5; x += C) for (let z = -HALF.z + 0.6; z < HALF.z - 0.5; z += C) {
    if (n.hard(x, n.bedAt(x, z) + 0.13, z) < 0.13 || Math.min(over(x, z, 0.5), over(x, z, 0.7), over(x, z, 0.9)) > 0.03 || gaps.some((g) => Math.hypot(g.in[0] - x, g.in[1] - z) < 0.8)) continue;
    let best = null, bs = 0.3; for (let k = 0; k < 12; k++) { const t = k * 0.5236, mx = x + Math.cos(t) * 0.75, mz = z + Math.sin(t) * 0.75; if (Math.abs(mx) > HALF.x - 0.5 || Math.abs(mz) > HALF.z - 0.5 || over((x + mx) / 2, (z + mz) / 2, 0.13) < 0.12 || n.leaf(mx, n.bedAt(mx, mz) + 0.2, mz) > 0.5) continue; const v = Math.min(over(mx, mz, 0.2), over(mx, mz, 0.6), 0.6); if (v > bs && way.dist(mx, mz) < 1e6) { bs = v; best = [mx, mz]; } }
    if (best) gaps.push({ in: [x, z], out: best, user: null });
  }
  // How much of the ground round a place is free of stones and low leaves, and level: a whole group grazes there for minutes.
  const room = (p) => { let k = 0; for (let i = 0; i < 120; i++) { const t = i * 2.4, r = 1.4 * Math.sqrt((i + 0.5) / 120), x = p[0] + Math.cos(t) * r, z = p[2] + Math.sin(t) * r; if (Math.abs(x) < HALF.x - 0.5 && Math.abs(z) < HALF.z - 0.5 && n.roofAt(x, z) > 0.25 && over(x, z, 0.2) > 0.3 && Math.hypot(n.bedAt(x + 0.2, z) - n.bedAt(x - 0.2, z), n.bedAt(x, z + 0.2) - n.bedAt(x, z - 0.2)) < 0.14) k++; } return k / 120; };
  for (const s of spots) if (way.dist(s.p[0], s.p[2]) < 1e6 && (s.room = room(s.p)) < 0.7) { const [x0, , z0] = s.p; for (let i = 1; i < 60; i++) { const t = i * 2.4, r = 1.8 * Math.sqrt(i / 60), x = x0 + Math.cos(t) * r, z = z0 + Math.sin(t) * r; if (Math.abs(x) > HALF.x - 0.8 || Math.abs(z) > HALF.z - 0.8 || way.dist(x, z) > 1e5) continue; const p = [x, n.bedAt(x, z), z], v = room(p); if (v > s.room + 0.05 && !spots.some((o) => o !== s && Math.hypot(o.p[0] - x, o.p[2] - z) < 1.5)) { s.room = v; s.p = p; } } } // out of the plants, to the widest ground close by
  const reach = spots.filter((s) => way.dist(s.p[0], s.p[2]) < 1e6), wide = reach.filter((s) => s.room > 0.5);
  return { gaps, find: null, spots: wide.length > 2 ? wide : reach, way, p: M.coryPile, t0: M.t, until: M.t + 40 + M.rand() * 60, rest: false };
}
export function thinkGang(M) {
  const G = M.gang; if (M.t < G.until || !G.spots.length || !M.by.cory.length) return;
  let best = null, bs = -1e9; const h = M.hour, night = M.day < 0.12, wild = [];
  for (let i = 0; i < 40 && wild.length < 5; i++) { const x = (M.rand() * 2 - 1) * (HALF.x - 0.8), z = (M.rand() * 2 - 1) * (HALF.z - 0.7); if (G.way.dist(x, z) > 1e5 || M.nav.hard(x, M.nav.bedAt(x, z) + 0.2, z) < 0.3) continue; const old = (G.been ||= []).filter((b) => Math.hypot(b[0] - x, b[1] - z) < 1.6).reduce((t, b) => Math.max(t, b[2]), -999); wild.push({ name: 'a corner they do not know well', p: [x, M.nav.bedAt(x, z), z], seen: old, room: 0.55 - 0.5 * M.nav.leaf(x, M.nav.bedAt(x, z) + 0.2, z) }); } // the whole floor is theirs, not only the places with a name
  const tired = (p) => { let v = 0; for (let i = 0; i < 16; i++) v += 1 - keen(M, p[0] + Math.cos(i * 2.4) * 0.3 * Math.sqrt(i), p[2] + Math.sin(i * 2.4) * 0.3 * Math.sqrt(i)); return v / 8; }; // a place that is all dug over is left to settle
  for (const s of G.spots.concat(wild)) { const d = Math.hypot(s.p[0] - G.p[0], s.p[2] - G.p[2]); if (d < 1.5) continue; const v = Math.min(d, 9) * 0.12 + Math.min(1.5, (M.t - s.seen) / 500) + M.rand() * 0.9 + s.room * 0.8 - tired(s.p) - (M.t - (G.shooed ?? -999) < 200 && Math.hypot(s.p[0] - M.ramHome[0], s.p[2] - M.ramHome[2]) < 2.4 ? 2 : 0); if (v > bs) { bs = v; best = s; } }
  if (!best) return;
  best.seen = M.t; (G.been ||= []).push([best.p[0], best.p[2], M.t]); if (G.been.length > 24) G.been.shift(); G.p = best.p; M.coryPile = best.p; G.way = M.nav.floorTo(best.p[0], best.p[2]); G.t0 = M.t; G.rest = M.rand() < (h > 11.5 && h < 15.5 ? 0.5 : 0.18);
  G.until = M.t + (night ? 500 : 300) + M.rand() * 300 + Math.min(20, ...M.by.cory.map((a) => G.way.dist(a.x, a.z))) * 2;
  M.log(`The corydoras set off for ${best.name}`); const lead = M.by.cory.reduce((a, b) => (b.bold > a.bold ? b : a)); M.highlight(() => [lead.x, lead.y, lead.z], 1.2, 'The corydoras move on', 0.85, 14);
}
export function thinkCory(M, a) {
  const G = M.gang;
  a.air = 0; a.breathNeed = clamp((a.breathNeed ?? a.rand()) + 1 / (7500 + a.seed * 2500) * (1 + a.speed + M.excite), 0, 1.2);
  a.spreadT = 0.75; a.resting = a.state === 'pile rest';
  if (a.state === 'air dash') { if (M.t > a.until + 6) setState(M, a, 'forage', 4); return; }
  if (a.breathNeed > 1 && a.fear < 0.5 && a.rand() < 0.3) { airDash(M, a); for (const b of M.near(a.x, a.y, a.z, 1.2)) if (b.species === 'cory' && b !== a && b.state !== 'air dash' && a.rand() < 0.1) airDash(M, b); return; }
  if (a.fear > 0.5) { leave(a); setState(M, a, 'scurry', 2); a.goal = pick(M, a, 2.5); return; }
  const way = G.way.dist(a.x, a.z), line = Math.hypot(a.x - G.p[0], a.z - G.p[2]), far = line < 2.5 ? line : way < 1e6 ? way : 1.4 * line, late = G.t0 + 1 + a.seed * 30 * (1.3 - a.social), busy = a.state === 'dig' || a.state === 'squeeze' || a.state === 'eat', stray = 1.7 + 2.2 * (1 - a.social);
  a.drawn = far > stray && M.t > late; // too far off: it grazes its way back to the others, and only swims there when they are a long way ahead
  if (far > (a.state === 'travel' ? stray + 3 : stray + 11) && M.t > late && !(busy && M.t < a.until)) {
    if (a.state === 'travel' && a.rand() < 0.04) { setState(M, a, 'forage', 8 + a.rand() * 14); a.goal = null; return; } // stops on the way to try the ground
    if (a.state === 'pile rest' && M.t < a.until) return;
    if (a.state !== 'travel') { leave(a); a.goal = null; } setState(M, a, 'travel', 4); return;
  }
  // One has found something: whoever notices comes and digs beside it.
  const f = G.find; if (f && M.t - f.t < 9 && f.by !== a && a.found !== f && !busy && a.state !== 'pile rest') { const d = Math.hypot(f.x - a.x, f.z - a.z); if (d < DIG.call) { a.found = f; if (a.rand() < 0.25 + 0.6 * a.social) { leave(a); const t = Math.atan2(a.z - f.z, a.x - f.x) + (a.rand() - 0.5) * 1.2; startDig(M, a, f.x + Math.cos(t) * 0.13, f.z + Math.sin(t) * 0.13, 0.6); a.until = M.t + 40; if (!f.told) { f.told = 1; M.log(`${f.by.name} has found something, the others want some too`); M.highlight(() => [f.x, M.nav.bedAt(f.x, f.z) + 0.2, f.z], 1, 'Corydoras digging together', 0.8, 14); } return; } } }
  if (M.t < a.until) return;
  if (a.state === 'pile rest') for (const b of M.near(a.x, a.y, a.z, 1.3)) if (b !== a && b.state === 'pile rest' && b.until > M.t + 6 && a.rand() < 0.75) b.until = M.t + 0.8 + a.rand() * 5; // one gets up, then the next
  leave(a); a.did ||= {}; a.did[a.state] = M.t;
  const mates = M.near(a.x, a.y, a.z, 2.6).filter((b) => b !== a && b.species === 'cory' && b.state !== 'air dash'), going = mates.filter((b) => b.speed > 0.4 && b.state !== 'follow'), lying = mates.filter((b) => b.state === 'pile rest' && b.speed < 0.2), gap = G.gaps.filter((g) => !g.user && Math.hypot(g.out[0] - a.x, g.out[1] - a.z) < 2.6 && !(M.t - (a.gapT?.get(g) ?? -999) < 300));
  const fits = { forage: 1, dig: 0.7 + a.hunger, perch: 1, 'pile rest': (far < 2.5 && M.t > late ? 1 : 0.2) * (1 + (G.rest ? 4 : 0) + (1 - a.energy) * 2 + lying.length * 0.6), follow: going.length ? 1 : 0, nudge: lying.length ? 1.5 : 0, squeeze: gap.length ? 1 : 0, scurry: 0.4 + a.active };
  let sum = 0; const names = Object.keys(WAYS), like = names.map((k, q) => { const w = WAYS[k], v = w[0] * fits[k] * (1 + w[2] * temper(a, q)) * (1 - 0.8 * Math.exp((a.did[k] ?? -999) / BORED - M.t / BORED)); sum += v; return v; });
  let k = a.rand() * sum, q = 0; while (q < names.length - 1 && (k -= like[q]) > 0) q++;
  setState(M, a, names[q], WAYS[names[q]][1] * (0.6 + a.rand() * 0.9)); a.goal = null; a.pausing = 0; a.probe = 0;
  const any = (l) => l[(a.rand() * l.length) | 0];
  if (a.state === 'dig') { const p = pick(M, a, 1.4); startDig(M, a, p[0], p[2], M.nav.sandAt(p[0], p[2]) < 0 ? a.rand() : 0); }
  else if (a.state === 'follow') a.mate = any(going);
  else if (a.state === 'nudge') a.mate = any(lying);
  else if (a.state === 'squeeze') { a.gap = any(gap); a.gap.user = a; a.gapLeg = 0; (a.gapT ||= new Map()).set(a.gap, M.t); }
  else if (a.state === 'scurry') a.goal = pick(M, a, 2.6);
  else if (a.state === 'pile rest') { // beside one that lies there already, else near the middle of the gang
    const b = lying.length && a.rand() < 0.4 + 0.6 * a.social ? any(lying) : null; if (b) { const s = (a.x - b.x) * -Math.sin(b.yaw) + (a.z - b.z) * Math.cos(b.yaw) > 0 ? 1 : -1, w = (a.len + b.len) * 0.22; a.goal = [b.x - Math.sin(b.yaw) * s * w, 0, b.z + Math.cos(b.yaw) * s * w]; a.lieYaw = b.yaw + (a.rand() - 0.5) * 0.3 + (a.rand() < 0.2 ? Math.PI : 0); }
    if (!b || M.nav.hard(a.goal[0], M.nav.bedAt(a.goal[0], a.goal[2]) + 0.15, a.goal[2]) < 0.14) { for (let i = 0; i < 6; i++) { const t = a.rand() * 6.28, d = 0.3 + a.rand() * 0.8; a.goal = [G.p[0] + Math.cos(t) * d, 0, G.p[2] + Math.sin(t) * d]; if (M.nav.roofAt(a.goal[0], a.goal[2]) > 0.2) break; } a.lieYaw = null; }
  }
}
/** Lets go of whatever the last thing it did was holding. */
function leave(a) { if (a.gap) { a.gap.user = null; a.gap = null; } a.pit = null; a.mate = null; a.searched ||= new Float32Array(MX * MZ).fill(-9999); }
/** Starts a pit. rich 0 to 1: how much there is to find. */
function startDig(M, a, x, z, rich) { for (let i = 0; i < 6 && M.nav.roofAt(x, z) < 0.14; i++) { x += (a.x - x) * 0.3 + (a.rand() - 0.5) * 0.2; z += (a.z - z) * 0.3 + (a.rand() - 0.5) * 0.2; } leave(a); setState(M, a, 'dig', 60); a.goal = null; a.pit = { x, z, leg: 'go', t: M.t, left: Math.round(between(a, DIG.rounds) * (1 + 0.4 * temper(a, 9))), rich: rich * (1 - searched(M, a, x, z)) }; }
export function airDash(M, a) { setState(M, a, 'air dash', 8); a.leg = 0; a.goal = [a.x, WATER_Y, a.z]; a.breathNeed = 0; }
/** Where it is heading: straight on, or towards the group when it has strayed. */
const homeward = (M, a) => { if (!a.drawn) return a.yaw; M.gang.way.dir(a.x, a.z, step2); return Math.atan2(step2[1], step2[0]); };
/** The next patch to try: mostly ahead, on open sand, near the gang, and not where it has just been. */
function pick(M, a, R) {
  const G = M.gang; let best = null, bs = -99; a.searched ||= new Float32Array(MX * MZ).fill(-9999);
  const into = a.draw ? 1 : 0; if (into) R = Math.max(R, 2.4); // in the mood to rummage among the plants
  for (let i = 0; i < (into ? 24 : 12); i++) {
    const t = homeward(M, a) + (a.rand() - 0.5) * (i < 8 ? 2.4 : 6), r = 0.25 + a.rand() * R, x = clamp(a.x + Math.cos(t) * r, -HALF.x + 0.45, HALF.x - 0.45), z = clamp(a.z + Math.sin(t) * r, -HALF.z + 0.6, HALF.z - 0.6), y = M.nav.bedAt(x, z);
    if (M.nav.hard(x, y + 0.2, z) < 0.22) continue; const roof = M.nav.roofAt(x, z); if (roof < 0.12) continue; // wood, stone and what lies flat on the ground
    let s = (M.nav.sandAt(x, z) < 0 && !into ? 0.9 : 0) + (into ? 1.6 * Math.min(1, M.nav.leaf(x, y + 0.12, z) * 2) : -2.2 * M.nav.leaf(x, y + 0.2, z)) - Math.max(0, 0.32 - roof) * (into ? 1 : 4) - Math.max(0, Math.hypot(x - G.p[0], z - G.p[2]) - 1.3) * 0.5 * (0.5 + a.social) + a.rand() * 0.6 + Math.min(0.3, M.scent(x, z));
    s -= 0.9 * searched(M, a, x, z) - clamp((M.world.sand?.offset?.(x, z) ?? 0) * 7, -1, 0.35); for (const b of M.by.cory) if (b !== a && Math.hypot((b.pit || b).x - x, (b.pit || b).z - z) < 0.5) s -= 0.7; // not where another one is at it
    if (s > bs) { bs = s; best = [x, 0, z]; }
  }
  return best || [G.p[0], 0, G.p[2]];
}
/** Its own pick of a gait, changed at its own moments and by its own taste. Returns the pace, 0 while it rests. */
function gait(M, a, far) {
  if (M.t > a.mannerT) {
    let sum = 0; const w = GOING.map((k, q) => { const v = k === a.manner && k !== 'glide' ? 0 : GAITS[k][far ? 1 : 0] * (1 + 0.7 * temper(a, q + 20)); sum += v; return v; });
    let k = a.rand() * sum, q = 0; while (q < w.length - 1 && (k -= w[q]) > 0) q++;
    a.manner = GOING[q]; a.mannerT = M.t + between(a, GAITS[a.manner][2]) * (0.8 + 0.4 * a.seed); if (a.manner === 'dash') stir(M, a, 0.2);
  }
  const g = GAITS[a.manner], p = g[3][far ? 1 : 0]; a.even = g[4]; a.quiet = !p; return p;
}
export function steerCory(M, a) {
  a.hover = false; a.face = null; a.nose = 0; a.steep = 0; a.shove = 0; a.chew = false; a.low = true; a.even = false; a.quiet = a.resting;
  const seat = M.nav.bedTop(a.x, a.z) + a.len * 0.115;
  if (a.state === 'air dash') {
    a.low = false; a.patternT = 0;
    if (a.leg === 0) { const top = WATER_Y - a.top; a.steep = 1.2; a.wx = Math.cos(a.yaw) * 0.3; a.wz = Math.sin(a.yaw) * 0.3; a.wy = 0.95; a.ws = clamp((top - a.y) * 6, 0.8, 4.6); if (top - a.y < 0.4) a.stop = 0.12; avoid(M, a, 0.2, 0); a.wy = Math.max(a.wy, 0.85); if (a.y > top - 0.04) { a.leg = 1; a.legT = M.t; a.bite = 1; a.stop = 0.25; M.ripple(a.x + Math.cos(a.yaw) * a.len * 0.3, a.z + Math.sin(a.yaw) * a.len * 0.3, 0.24, -0.09); M.bubbles(a.x, WATER_Y - 0.1, a.z); a.goal = [a.x + (a.rand() - 0.5) * 0.8, 0, a.z + (a.rand() - 0.5) * 0.6]; } }
    else { // tips over at the top, glides down with the pectorals spread, levels out over the ground and settles
      const h = a.y - seat, w = clamp((M.t - a.legT) / 1.1, 0, 1), s = w * clamp(h * 0.8, 0.1, 1.05), dx = M.gang.p[0] - a.x, dz = M.gang.p[2] - a.z, l = Math.hypot(dx, dz), to = l > 0.7 ? Math.atan2(dz, dx) : a.yaw;
      a.steep = 1; a.wx = Math.cos(to) * Math.cos(s); a.wz = Math.sin(to) * Math.cos(s); a.wy = -Math.sin(s); a.ws = clamp(0.65 + h * 0.9, 0.65, 2.8); a.brake = 0.8 - 0.4 * clamp(h / 3, 0, 1); a.spreadT = 1; avoid(M, a, 0.3, 0); if (h > 0.3) a.wy = Math.min(a.wy, -0.12);
      if (h < 0.2) { a.low = true; a.brake = 0; a.settleT = M.t + 3 + a.rand() * 5; setState(M, a, 'forage', 60 + a.rand() * 60); a.goal = null; a.probe = 0; }
    }
    return;
  }
  if (feed(M, a, (f) => f.y < M.nav.bedAt(f.x, f.z) + 0.25 && M.gang.way.dist(f.x, f.z) < 1e6, 1.9)) { a.chew = true; a.nose = -0.25; return avoid(M, a, 0.35, 0.3); }
  const f = Math.cos(a.yaw), h = Math.sin(a.yaw); a.digging = false; a.buryT = 0; if (a.state !== 'dig') a.pit = null; if (a.state !== 'squeeze' && a.gap) { a.gap.user = null; a.gap = null; }
  const apart = (R, k) => { for (const b of M.near(a.x, a.y, a.z, a.len * R)) if (b !== a && b.species === 'cory') { const x = a.x - b.x, z = a.z - b.z, d = Math.hypot(x, z) + 1e-3, w = (1 - d / (a.len * R)) * k; if (w > 0) { a.wx += (x / d) * w; a.wz += (z / d) * w; } } };
  const lie = () => { a.wx = f; a.wz = h; a.wy = 0; a.ws = 0; }; // keeps its heading: no turning while it lies
  const stay = () => { // lies down, but not half under a leaf, against a stone or on somebody: then it creeps on into the open first
    lie(); let x = 0, z = 0; const e = 0.1, R = M.nav.roofAt, u = 0.34 - R(a.x, a.z); if (u > 0) { x = R(a.x + e, a.z) - R(a.x - e, a.z); z = R(a.x, a.z + e) - R(a.x, a.z - e); const l = Math.hypot(x, z) || 1; x *= (u * 4) / l; z *= (u * 4) / l; }
    for (const b of M.near(a.x, a.y, a.z, a.len * 0.75)) if (b !== a && b.species === 'cory' && b.low) { const p = a.x - b.x, q = a.z - b.z, d = Math.hypot(p, q) + 1e-3, w = 1.2 - d / (a.len * 0.75); x += (p / d) * w; z += (q / d) * w; }
    const l = Math.hypot(x, z); if (l < 0.25) return; a.wx = x / l; a.wz = z / l; a.ws = 0.4; a.even = true; avoid(M, a, 0.3, 0.3); a.wy = 0;
  };
  // A gap too short for its body: it backs out, or turns, to where it last had room.
  const width = M.nav.hard(a.x, a.y, a.z); if (width > a.len * 0.5) { (a.open ||= [0, 0])[0] = a.x; a.open[1] = a.z; a.wedged = 0; }
  else if (a.open && a.state !== 'squeeze' && (width < a.len * (a.state === 'dig' ? 0.24 : 0.32) || a.wedged > 0.6)) {
    a.wedged = (a.wedged || 0) + 1 / 12; if (a.wedged > 9) { a.hopT = 1.4; a.wedged = 0; }
    else if (a.wedged > 0.6 && !(a.hopT > 0)) { a.pit = null; const x = a.open[0] - a.x, z = a.open[1] - a.z, l = Math.hypot(x, z) || 1; a.goal = null; a.probe = 0; a.settleT = 0; a.wx = x / l; a.wz = z / l; a.wy = 0; a.ws = 0.8; if ((x * f + z * h) / l < 0.3) { a.hover = true; a.face = a.yaw; a.ws = 0.5; } a.spreadT = 0.3; if (l < 0.1) { a.until = 0; a.wedged = 0; } return; }
  } else a.wedged = 0;
  if (M.t < a.settleT) { stay(); a.spreadT = 1; return; } // sits for a moment
  if (a.hopT > 0) { // over whatever keeps it from going on
    a.hopT -= 1 / 12; a.low = false; if (!M.nav.wayOut(a.x, a.y, a.z, hop)) { M.gang.way.dir(a.x, a.z, step2); const l = Math.hypot(step2[0], step2[1]) || 1; hop[0] = step2[0] / l; hop[1] = a.hopT > 0.7 ? 0.45 : 0; hop[2] = step2[1] / l; }
    if (a.hopT < 0.1 && M.nav.roofAt(a.x, a.z) < 0.1 && (a.hops = (a.hops || 0) + 1) < 40) { a.hopT = 0.17; hop[1] = 0.1; } else if (a.hopT <= 0) a.hops = 0; // comes down on open ground, not on leaves
    a.steep = 0.6; [a.wx, a.wy, a.wz] = hop; a.ws = 1.3; avoid(M, a, 0.25, 0); return;
  }
  if (a.state === 'travel') { // along the floor with the others, each at its own gait
    M.gang.way.dir(a.x, a.z, step2); const l = Math.hypot(step2[0], step2[1]) || 1; a.wx = step2[0] / l; a.wz = step2[1] / l; a.wy = 0; const left = Math.min(99, M.gang.way.dist(a.x, a.z)); if (a.wayOf !== M.gang.way || left < a.left - 0.2) { a.wayOf = M.gang.way; a.left = left; a.leftT = M.t; } else if (M.t - a.leftT > 7) { a.hopT = 1.4; a.leftT = M.t; }
    const p = gait(M, a, true); if (!p) { stay(); return; }
    apart(1.7, 1.6); a.ws = Math.min(3.6, (1.9 + a.active * 0.9) * p); avoid(M, a, 0.3, 0.6); a.wy = 0;
    if (a.speed > 1.2) M.grains.push(a.x - f * a.len * 0.3, a.z - h * a.len * 0.3, 0.07, 0.16); return;
  }
  if (a.state === 'dig') { if (a.pit) return digging(M, a, f, h, lie, apart); a.until = 0; }
  if (a.state === 'perch') { stay(); a.nose = 0.17 + 0.03 * Math.sin(M.t * 0.7 + a.seed * 9); a.spreadT = 1; a.brake = 0.7; return; } // props itself up on its fins and looks about
  if (a.state === 'follow') { // on the heels of another one, wherever it goes
    const b = a.mate; if (!b || b.state === 'air dash' || dist(a, b) > 3.5) { a.until = 0; lie(); return; }
    const x = b.x - Math.cos(b.yaw) * a.len * 1.05 - Math.sin(b.yaw) * a.hand * 0.12 - a.x, z = b.z - Math.sin(b.yaw) * a.len * 1.05 + Math.cos(b.yaw) * a.hand * 0.12 - a.z, l = Math.hypot(x, z) || 1; if (l < 0.18 && b.speed < 0.3) { lie(); a.nose = -0.06; if (a.rand() < 0.02) a.until = 0; return; }
    a.wx = x / l; a.wz = z / l; a.wy = 0; a.even = GAITS[a.manner][4]; a.ws = clamp(b.speed * 0.5 + l * 1.6, 0.3, 2.7); apart(1.1, 1); avoid(M, a, 0.35, 0.8); a.wy = 0; return;
  }
  if (a.state === 'nudge') { // pokes a resting one in the flank until it gets going
    const b = a.mate; if (!b || b.state !== 'pile rest') { a.until = 0; lie(); return; } const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1; a.wx = x / l; a.wz = z / l; a.wy = 0; a.ws = l > a.len * 1.1 ? 1.4 : 0.6; avoid(M, a, 0.3, 0.4); a.wy = 0;
    if (l < a.len * 0.72) { a.stop = 0.3; leave(b); const t = Math.atan2(z, x) + (b.rand() - 0.5); b.did ||= {}; b.did['pile rest'] = M.t; setState(M, b, 'forage', 3 + b.rand() * 5); b.probe = 0; b.goal = [clamp(b.x + Math.cos(t) * 0.7, -HALF.x + 0.5, HALF.x - 0.5), 0, clamp(b.z + Math.sin(t) * 0.7, -HALF.z + 0.5, HALF.z - 0.5)]; if (a.rand() < 0.6) { a.mate = b; setState(M, a, 'follow', 6 + a.rand() * 8); } else a.until = 0; }
    return;
  }
  if (a.state === 'squeeze') return squeeze(M, a, f, h, lie);
  if (!a.goal) { a.goal = pick(M, a, 1); a.probe = 0; }
  const dx = a.goal[0] - a.x, dz = a.goal[2] - a.z, l = Math.hypot(dx, dz);
  if (!a.probe && l > (a.state === 'pile rest' ? 0.35 : 0.2)) {
    const p = a.state === 'scurry' ? 1 : gait(M, a, false); if (!p) { stay(); return; }
    a.wx = dx / l; a.wz = dz / l; a.wy = 0; apart(1.35, 1.8); a.ws = a.state === 'scurry' ? 3.4 : (a.state === 'pile rest' ? 1.5 : 1 + a.active * 0.6) * p; a.nose = a.speed < 1.4 && a.state === 'forage' ? (a.even ? -0.12 : -0.06) : 0; a.chew = a.nose < -0.1;
    if (a.chew && (a.nod -= 1 / 12) <= 0) { a.nod = 1.5 + a.rand() * 4; const x = a.x + f * a.len * 0.44, z = a.z + h * a.len * 0.44, s = a.rand() < 0.5 ? 1 : -1; digAt(M, x, z, -h * s, f * s, 0.1, 0.003, a.rand() < 0.3 ? 1 : 0); if (a.rand() < 0.5) M.world.silt?.puff?.(x, M.nav.live(x, z) + 0.02, z, 0.08, 0, 0); } // the barbels sift as it slides along
    a.stuckT = (a.stuckT || 0) + 1 / 12; if (a.stuckT > 4) { a.stuckT = 0; a.goal = pick(M, a, 2); } avoid(M, a, 0.35, 0.8); a.wy = 0; return;
  }
  a.stuckT = 0; if (!a.probe && a.even && a.state === 'forage' && a.rand() < 0.88) { a.searched[patch(a.x + f * 0.2, a.z + h * 0.2)] = M.t; a.goal = ahead(); return; } // the snout stays on the sand, on it goes
  stay();
  if (a.state === 'pile rest') { if (a.lieYaw != null && Math.abs(wrap(a.lieYaw - a.yaw)) > 0.12) { a.wx = Math.cos(a.lieYaw); a.wz = Math.sin(a.lieYaw); } if (a.rand() < 0.003) { const t = a.rand() * 6.28; a.goal = [a.goal[0] + Math.cos(t) * 0.24, 0, a.goal[2] + Math.sin(t) * 0.24]; a.lieYaw = null; } return; } // lies along its neighbour, shifts its seat now and then
  if (!a.probe) { a.probe = 0.8 + a.rand() * 1.8; a.nod = 0; a.lull = 0; a.searched[patch(a.x + f * 0.2, a.z + h * 0.2)] = M.t; }
  if (a.lull > 0) { if ((a.lull -= 1 / 12) <= 0) { a.probe = 0; next(); } return; }
  // Snout into the ground, shoving and shaking; stones and dust fly to the sides.
  a.probe -= 1 / 12; a.digging = true; a.chew = true; const beat = M.t * (6 + 5 * a.seed) + 1.7 * Math.sin(M.t * (1.1 + a.seed)), shove = Math.max(0, Math.sin(beat)); a.nose = -0.2 - 0.05 * shove; a.shove = 0.12 * shove; a.wx += -h * 0.25 * Math.sin(beat * 1.45); a.wz += f * 0.25 * Math.sin(beat * 1.45);
  if ((a.nod -= 1 / 12) <= 0) { a.nod = 0.32 + a.rand() * 0.36; const s = a.rand() < 0.5 ? 1 : -1, x = a.x + f * a.len * 0.42, z = a.z + h * a.len * 0.42; digAt(M, x, z, -h * s + f * 0.3, f * s + h * 0.3, 0.17, 0.007, 1 + ((a.rand() * 2.4) | 0)); }
  if (a.probe <= 0) { a.hunger = clamp(a.hunger - 0.003, 0, 1); if (a.rand() < 0.3) { a.probe = 1; a.lull = 0.8 + a.rand() * 3; } else { a.probe = 0; next(); } }
  function next() { // mostly a hop to the next grain or two, now and then a proper swim
    a.goal = a.rand() < 0.24 ? pick(M, a, 1.9) : ahead();
  }
  function ahead() {
    const t = homeward(M, a) + (a.rand() - 0.5) * 1.8, r = 0.28 + a.rand() * 0.4, x = a.x + Math.cos(t) * r, z = a.z + Math.sin(t) * r; const free = (k) => { const u = a.x + Math.cos(t) * k, v = a.z + Math.sin(t) * k, y = M.nav.bedAt(u, v) + 0.2; return M.nav.hard(u, y, v) > 0.25 && M.nav.roofAt(u, v) > (a.dare ? 0.14 : 0.32) && a.rand() > M.nav.leaf(u, y, v) * (1 - (a.dare || 0)); }; // likely where it is open, never ruled out where it is not
    return Math.abs(x) < HALF.x - 0.5 && Math.abs(z) < HALF.z - 0.6 && free(r) && free(r * 0.5 + 0.15) && !M.by.cory.some((b) => b !== a && Math.hypot(b.x - x, b.z - z) < 0.45) ? [x, 0, z] : pick(M, a, 1.2);
  }
}
/** A real pit: the snout goes in up to the eyes, sand comes out at the gills, it backs out, chews and goes in again a little further on, until there is nothing more to find. */
function digging(M, a, f, h, lie, apart) {
  const p = a.pit, t = M.t - p.t, to = (leg) => { p.leg = leg; p.t = M.t; p.for = 0; }; snout(a, step2); const x = p.x - step2[0], z = p.z - step2[1], l = Math.hypot(x, z);
  const spill = (k) => { for (const s of [1, -1]) { const gx = a.x + f * a.len * 0.1 - h * s * a.len * 0.17, gz = a.z + h * a.len * 0.1 + f * s * a.len * 0.17; M.puff(gx, gz, 1 + (a.rand() < 0.5 ? 1 : 0), 0.15); M.world.silt?.puff?.(gx, M.nav.live(gx, gz) + 0.05, gz, k, (-h * s - f * 0.4) * 0.12, (f * s - h * 0.4) * 0.12); } };
  if (p.leg === 'go') {
    if (l < 0.1 || (l < 0.34 && x * f + z * h < l * 0.5)) { p.x = step2[0]; p.z = step2[1]; lie(); if (a.speed < 0.5) to('in'); else a.stop = 0.12; return; }
    if (t > 7) { a.until = 0; a.pit = null; lie(); return; }
    a.wx = x / l; a.wz = z / l; a.wy = 0; a.ws = l > 0.6 ? 1.1 + a.active * 0.6 : 0.6; a.nose = l < 0.4 ? -0.1 : 0; apart(0.9, 0.7); avoid(M, a, 0.3, 0.6); a.wy = 0; return;
  }
  lie();
  if (p.leg === 'in') {
    if (!p.for) { p.for = between(a, DIG.in); a.nod = 0.25; p.spill = 0.5; } a.digging = true; a.chew = true; const shove = Math.max(0, Math.sin(M.t * 7 + a.seed * 60)); a.buryT = 1; a.nose = -0.55 - 0.07 * shove; a.shove = 0.16 * shove; a.wx += -h * 0.3 * Math.sin(M.t * 5 + a.seed * 9); a.wz += f * 0.3 * Math.sin(M.t * 5 + a.seed * 9); // bores in with its tail working, and swings its head
    if ((a.nod -= 1 / 12) <= 0) { a.nod = 0.34 + a.rand() * 0.3; const s = a.rand() < 0.5 ? 1 : -1; digAt(M, step2[0] + f * 0.03, step2[1] + h * 0.03, -f * 0.35 - h * s * 0.3, -h * 0.35 + f * s * 0.3, 0.14, 0.012, 1 + ((a.rand() * 2) | 0)); }
    if ((p.spill -= 1 / 12) <= 0) { p.spill = 0.45 + a.rand() * 0.3; spill(0.16); }
    if (t > p.for) { a.searched[patch(p.x, p.z)] = M.t; p.left -= a.rand() < keen(M, p.x, p.z) ? 1 : 2; if (a.rand() < DIG.find * 2 * p.rich) { p.left += 2; a.hunger = clamp(a.hunger - 0.02, 0, 1); p.rich *= 0.75; if (!(M.gang.find && M.t - M.gang.find.t < 70)) { M.gang.find = { x: p.x, z: p.z, t: M.t, by: a }; a.found = M.gang.find; } } to('out'); }
    return;
  }
  // Backs out with the pectorals, chews and lets the sand trickle from its gills.
  if (!p.for) { p.for = 0.5 + between(a, DIG.chew); p.spill = 0.15; } a.chew = true; if (t < 0.7) { a.hover = true; a.face = a.yaw; a.wx = -f; a.wz = -h; a.ws = 0.4; } if (t < 1.6 && (p.spill -= 1 / 12) <= 0) { p.spill = 0.4; spill(0.1); }
  if (t > p.for) { if (p.left <= 0) { a.until = 0; a.pit = null; return; } const s = a.rand() < 0.5 ? 1 : -1, d = 0.05 + a.rand() * 0.12; p.x += f * d - h * s * d * 0.7; p.z += h * d + f * s * d * 0.7; if (M.nav.hard(p.x, M.nav.bedAt(p.x, p.z) + 0.1, p.z) < 0.1 || M.nav.roofAt(p.x, p.z) < 0.1) p.left = 0; to('go'); }
}
/** Into a low place under wood or stone, a look round and a try at the ground in there, and out again backwards. */
function squeeze(M, a, f, h, lie) {
  const g = a.gap; if (!g || a.stateT > 26) { a.until = 0; lie(); return; } const run = (q, v) => { const x = q[0] - a.x, z = q[1] - a.z, l = Math.hypot(x, z) || 1; a.wx = x / l; a.wz = z / l; a.wy = 0; a.ws = v; return l; };
  if (a.gapLeg === 0) { if (run(g.out, 1.2) < 0.25) { a.gapLeg = 1; a.gapT0 = M.t; } avoid(M, a, 0.3, 0.6); a.wy = 0; if (a.stateT > 9) a.until = 0; }
  else if (a.gapLeg === 1) { const l = run(g.in, 0.6); a.spreadT = 0.1; if (Math.abs(wrap(Math.atan2(a.wz, a.wx) - a.yaw)) > 0.5) a.ws = 0.25; if (l < 0.18 || M.t - a.gapT0 > 7) { a.gapLeg = 2; a.gapT0 = M.t + 1.5 + a.rand() * 5; a.nod = 0.4; } }
  else if (a.gapLeg === 2) { lie(); a.spreadT = 0.2; if (a.seed > 0.4) { a.digging = a.chew = true; a.nose = -0.3; if ((a.nod -= 1 / 12) <= 0) { a.nod = 0.5 + a.rand() * 0.4; digAt(M, a.x + f * a.len * 0.4, a.z + h * a.len * 0.4, -f, -h, 0.13, 0.006, 1); } } if (M.t > a.gapT0) { a.gapLeg = 3; a.gapT0 = M.t; } }
  else { run(g.out, 0.4); a.hover = true; a.face = a.yaw; a.brake = 0.5; if (Math.hypot(a.x - g.in[0], a.z - g.in[1]) > 0.55 || M.t - a.gapT0 > 4) a.until = 0; }
}
/** Keeps a bottom fish on the bed: follows the slope and settles on its fins. */
export function ground(M, a, dt) {
  if (!a.low || a.esc > 0.1) { a.gv = (a.gv || 0) * Math.exp(-dt * 6); a.y += a.gv * dt; return; }
  a.rise = (a.rise || 0) + (Math.min(a.speed, 3) * (a.even ? 0.015 : 0.03) - (a.rise || 0)) * (1 - Math.exp(-dt * 6));
  a.bury = (a.bury || 0) + ((a.buryT || 0) - (a.bury || 0)) * (1 - Math.exp(-dt * 4)); const tip = (a.tilt || 0) - a.pitch;
  const f = Math.cos(a.yaw), h = Math.sin(a.yaw), E = a.len * 0.4, at = (k) => M.nav.live(a.x + f * k, a.z + h * k), front = (at(E) + at(E * 0.65)) / 2, back = (at(-E) + at(-E * 0.65)) / 2;
  const seat = Math.max(M.nav.bedTop(a.x, a.z), (front + back) / 2) + a.len * 0.115 + a.rise + Math.max(0, tip) * a.len * 0.26 * (1 - a.bury) + Math.max(0, -tip - 0.05) * a.len * 0.3; // rises with each burst, at the tail when it noses down, and in front when it props itself up
  a.gv = (a.gv || 0) + (clamp((seat - a.y) * 8, -0.42, 1.6) - (a.gv || 0)) * (1 - Math.exp(-dt * 14)); a.y = Math.max(a.y + a.gv * dt, seat - 0.09); // sinks no faster than a fish with its fins out
  const slope = clamp(Math.atan2(front - back, 1.65 * E), -0.45, 0.45); // of the ground as it lies now, over its whole length, so that no edge tips it over
  a.pattern = a.patternT = clamp(1 - (a.y - seat) / 0.12, 0, 1); // how closely it sits, for the shade under it
  a.slope = (a.slope || 0) + (slope * 0.8 - (a.slope || 0)) * (1 - Math.exp(-dt * 7)); a.tilt = a.slope;
}
