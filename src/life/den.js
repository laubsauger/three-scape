// The brooding cave: its real shape as the drawn stones leave it, the way in and out, and the brood itself, from the eggs under the roof to the young that follow their mother.
import { HALF } from '../config.js';
import { clamp, ease, wrap, quat } from './brain.js';
import { STRIDE } from './rig.js';
import { pose, clearOf } from './collide.js';

const SPOTS = [0.36, 0, -0.38]; // head, middle and tail of a young one
const STEP = 0.12, OUT = 1.15, MOUTH = 0.62; // spacing of the measured sections; where the way in begins and where the roof ends, from the middle of the cave towards the open
export const EGGS = 80, FRY = 42, YOUNG = 15; // of the young, so many stay until they are half grown

/** Measures the cave with rays against the drawn stones. The coarse map the fish swim by makes the walls too thick to pass. */
export function createDen(M, { mouth, inside, dir }) {
  const n = M.nav, S = [], ray = (x, y, z, a, b, c, far) => { const h = n.surface(x, y, z, -a, -b, -c, 0, far); return h === null ? far : -h; }, sx = -dir[1], sz = dir[0];
  let e = 0; const cut = (f) => {
    let half = 0, x, z, y, top; for (let i = 0; i < 3; i++) {
      x = inside[0] + dir[0] * f + sx * e; z = inside[2] + dir[1] * f + sz * e; y = n.live(x, z) + 0.24; let l = 9, r = 9; for (const h of [-0.07, 0, 0.1]) { l = Math.min(l, ray(x, y + h, z, sx, 0, sz, 0.8)); r = Math.min(r, ray(x, y + h, z, -sx, 0, -sz, 0.8)); }
      half = (l + r) / 2; e += clamp((l - r) / 2, -0.15, 0.15);
    }
    x = inside[0] + dir[0] * f + sx * e; z = inside[2] + dir[1] * f + sz * e; const bed = n.live(x, z); top = Math.min(...[-0.1, 0, 0.1].map((k) => ray(x + sx * k, bed + 0.2, z + sz * k, 0, 1, 0, 1.2))) + 0.2; return { f, e, half, bed, top };
  };
  for (let f = 0; f <= OUT + 0.01; f += STEP) S.push(cut(f)); e = S[0].e;
  let back = -ray(inside[0] + sx * e, S[0].bed + 0.24, inside[2] + sz * e, -dir[0], 0, -dir[1], 1); for (let f = -STEP; f > back + 0.1; f -= STEP) S.unshift(cut(f));
  const first = S[0].f, last = S.length - 1, at = (f) => { const k = clamp((f - first) / STEP, 0, last - 1e-3), i = k | 0, t = k - i, a = S[i], b = S[i + 1], m = (q) => a[q] + (b[q] - a[q]) * t; return { e: m('e'), half: m('half'), bed: m('bed'), top: m('top') }; };
  const den = {
    mouth, dir, yaw: Math.atan2(dir[1], dir[0]), back, sections: S, at,
    /** How far out of the cave a point is, and how far beside the middle of it. */
    f: (x, z) => (x - inside[0]) * dir[0] + (z - inside[2]) * dir[1],
    side: (x, z) => (x - inside[0]) * sx + (z - inside[2]) * sz,
    /** The place on the middle line at f, a share h of the way from the floor to the roof, k beside it. */
    place(f, h = 0.45, k = 0, o = [0, 0, 0]) { const s = at(f), v = s.e + k; o[0] = inside[0] + dir[0] * f + sx * v; o[1] = s.bed + Math.min(s.top, 0.75) * h; o[2] = inside[2] + dir[1] * f + sz * v; return o; },
    /** Within the walls or in the opening. */
    holds(x, y, z, more = 0) { const f = den.f(x, z); if (f < back - 0.2 || f > MOUTH + 0.25 + more) return false; const s = at(f); return Math.abs(den.side(x, z) - s.e) < s.half + 0.06 + more && y < s.bed + s.top + more && y > s.bed - 0.1; },
    /** Keeps a body of that half width and half height off the walls, the floor and the roof. */
    hold(a, wide, high, k) {
      const f = den.f(a.x, a.z), s = at(f), v = den.side(a.x, a.z) - s.e, room = Math.max(0.02, s.half - wide), over = Math.abs(v) - room; if (over > 0) { const m = -Math.sign(v) * Math.min(over, 0.03) * k; a.x += sx * m; a.z += sz * m; }
      if (f < back + a.len * 0.12) { const m = Math.min(0.02, back + a.len * 0.12 - f) * k; a.x += dir[0] * m; a.z += dir[1] * m; }
      const lo = s.bed + high + 0.02, hi = s.bed + s.top - high - 0.015; if (a.y < lo) a.y += Math.min(0.03, lo - a.y) * k; else if (f < MOUTH + 0.1 && a.y > hi) a.y += Math.max(-0.03, hi - a.y) * k;
    },
  };
  // The gate: open water before the way in, from where the entrance lies straight ahead, and the way there from everywhere in the tank.
  { let b = null, v = -9; for (let i = 0; i < 400; i++) { const f = OUT + 0.6 * ((i % 20) / 19), h = 0.3 + 0.35 * (((i / 20) | 0) % 5) / 4, k = (((i / 100) | 0) - 1.5) * 0.16, p = den.place(f, 0, k); p[1] += h; if (!n.reachable(...p)) continue; const w = Math.min(0.35, n.clear(...p)) * 4 - n.leaf(...p) - Math.abs(k) * 1.5 - (f - OUT) * 0.8 - Math.abs(h - 0.4) * 0.5; if (w > v) { v = w; b = p; } } den.gate = b || den.place(OUT + 0.25, 0.6); den.far = n.flood(den.gate); }
  // His post: open water a little off the way in, with the entrance in sight.
  let best = null, bs = -9; for (let i = 0; i < 240; i++) { const t = den.yaw + ((i % 24) / 23 - 0.5) * 2.6, r = 0.65 + 0.07 * ((i / 24) | 0), o = [mouth[0] + Math.cos(t) * r, 0, mouth[2] + Math.sin(t) * r]; o[1] = n.bedAt(o[0], o[2]) + 0.42 + 0.3 * ((i % 5) / 4); if (Math.abs(o[0]) > HALF.x - 0.6 || Math.abs(o[2]) > HALF.z - 0.6) continue; const c = Math.min(0.42, n.clear(...o)), side = Math.abs(wrap(t - den.yaw)), v = c * 4 - n.leaf(...o) * 1.5 - Math.abs(r - 0.85) * 1.6 - Math.abs(side - 0.75) * 0.3; if (c > 0.22 && Math.abs(den.side(o[0], o[2]) - at(OUT).e) > 0.55 && n.reachable(...o) && v > bs) { bs = v; best = o; } }
  den.post = best || [mouth[0] + dir[0] * 0.9, mouth[1] + 0.35, mouth[2] + dir[1] * 0.9];
  return den;
}
/** Swims to the place f in the cave, or out of it past OUT. Returns true once it is there; inside it steers by the measured walls alone. */
export function denWay(M, a, to, h, v, toward) {
  const d = M.den, f = d.f(a.x, a.z), s = d.at(f), inLine = Math.abs(d.side(a.x, a.z) - s.e) < 0.32 && f < OUT + 0.55;
  if (!a.tight) { if (d.holds(a.x, a.y, a.z) || (to < OUT && inLine && f > MOUTH)) a.tight = true; else if (to >= OUT) return true; else { const g = d.gate, off = Math.hypot(g[0] - a.x, g[2] - a.z), open = f > OUT - 0.1 && Math.abs(d.side(a.x, a.z) - s.e) < 0.35 && f < OUT + 0.7; if (!open && off > 0.2 && M.nav.along(d.far, a.x, a.y, a.z, g, way)) { [a.wx, a.wy, a.wz] = way; a.ws = v; return false; } const p = d.place(OUT, 0.55, 0, way), l = toward(a, p[0], p[1], p[2], v); if (l < 0.7) a.ws = Math.max(0.3, (v * l) / 0.7); if (l < 0.16) a.tight = true; return false; } }
  if (to >= OUT && f > OUT - 0.12) { a.tight = false; return true; }
  const gap = to - f, going = Math.sign(gap), yaw = going > 0 ? d.yaw : wrap(d.yaw + Math.PI), p = d.place(Math.abs(gap) < 0.3 ? to : f + going * 0.3, h, 0, way), l = toward(a, p[0], p[1], p[2], 0.4);
  if (Math.abs(gap) < 0.07) { a.hover = true; a.ws = Math.min(0.4, l * 3); return true; }
  if (Math.abs(gap) > 0.22 && Math.abs(wrap(yaw - a.yaw)) < 0.55) { a.ws = Math.min(v, 1.4, 0.35 + Math.abs(gap) * 1.4); return false; } // swims along the middle
  a.hover = true; if (Math.abs(gap) > 0.22) { a.face = yaw; if (Math.abs(d.side(a.x, a.z) - s.e) < 0.05) a.ws = 0.15; } else a.ws = Math.min(0.4, l * 3); return false; // turns first, and rows the last bit
}
const way = [0, 0, 0];

/** The brood. One round lasts about two hours of watching: the cave is cleaned, eggs, wrigglers on the floor, then the young out with her, and at last a few half-grown ones that forage by themselves until they go their own ways. */
const ROUND = [['ready', 14], ['spawn', 4], ['eggs', 20], ['wrigglers', 8], ['fry', 44], ['young', 30], ['leaving', 3]], WHOLE = ROUND.reduce((s, r) => s + r[1], 0) * 60; // minutes
export function createBrood(M, base) {
  const d = M.den, asked = new URLSearchParams(globalThis.location?.search ?? '').get('brood'), startOf = (k) => { let t = 0; for (const [n, m] of ROUND) { if (n === k) return t + (k === 'young' ? m * 30 : 30); t += m * 60; } return null; };
  const from = startOf(asked) ?? (new URLSearchParams(globalThis.location?.search ?? '').has('shot') ? 60 : (Date.now() / 1000) % WHOLE), t0 = M.t - from; // it goes on while nobody is looking, so whoever comes back finds it further on
  const eggs = [], fry = [], n = M.nav, r = M.rand; let known = '';
  for (let t = 0; t < 900 && eggs.length < EGGS; t++) { // under the roof, close together but never on top of each other
    const q = Math.sqrt((t % 300) / 300) * 0.17, g = t * 2.39996, p = d.place(0.12 + Math.cos(g) * q * 1.1, 0.4, Math.sin(g) * q * 0.62, [0, 0, 0]), h = n.surface(p[0], p[1], p[2], 0, -1, 0, 0, 0.9); if (h === null) continue; p[1] -= h; p[0] += (r() - 0.5) * 0.008; p[2] += (r() - 0.5) * 0.008;
    if (eggs.some((o) => Math.hypot(o.x - p[0], o.y - p[1], o.z - p[2]) < 0.023)) continue; eggs.push({ x: p[0], y: p[1] - 0.005, z: p[2], size: 0.0195 + r() * 0.003, at: r(), hatch: r(), yaw: r() * 6.28, seed: r() });
  }
  eggs.sort((p, q) => Math.hypot(p.x - eggs[0].x, p.z - eggs[0].z) - Math.hypot(q.x - eggs[0].x, q.z - eggs[0].z));
  for (let i = 0; i < FRY; i++) { const p = d.place(0.1 + (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.2, [0, 0, 0]); fry.push({ x: p[0], y: p[1] + 0.02, z: p[2], vx: 0, vy: 0, vz: 0, yaw: r() * 6.28, pitch: 0, yr: 0, under: 0, wall: false, turn: r() < 0.5 ? -1 : 1, len2: 0, phase: r(), beat: 0, next: r(), sp: 0, len: 0.06, ox: 0, oy: 0.1, oz: 0, px: 0, py: 0, pz: 0, pick: false, held: 0, door: false, rest: 0, stray: 0, gone: 0, q: [0, 0, 0, 1], seed: r(), big: 0.85 + r() * 0.3, on: 0, tx: p[0], ty: p[1], tz: p[2] }); }
  const brood = {
    stage: 'ready', k: 0, eggs, fry, x: d.mouth[0], y: d.mouth[1], z: d.mouth[2], tightT: 0, t0,
    /** What the parents defend: the entrance, or the young wherever they are. */
    out: false, spread: 1,
    egg: () => 0.12,
  };
  const o = [0, 0, 0], g = [0, 0, 0], parties = [0, 1, 2].map((i) => ({ x: 0, z: 0, until: 0, i }));
  const sexed = (f) => 1 + ((f.seed * 7.3) % 1 >= 0.5 ? 0.05 + 0.1 * ((f.seed * 23.7) % 1) : -0.05) * (M.layout?.young === 'striped' ? 0 : 1) * (brood.stage === 'young' ? brood.k : 1); // males outgrow their sisters
  const size = () => (brood.stage === 'wrigglers' ? 0.052 : brood.stage === 'fry' ? 0.062 + 0.05 * brood.k : brood.stage === 'young' ? 0.115 + 0.2 * brood.k : 0.315);
  const roomy = (x, z, h = 0.18) => { const y = n.live(x, z) + h; return Math.abs(x) < HALF.x - 0.4 && Math.abs(z) < HALF.z - 0.4 && n.hard(x, y, z) > 0.14 && n.leaf(x, y, z) < 0.4 && !d.holds(x, y, z, 0.1); };
  /** One that has strayed too far, for their mother to fetch; the one that has been gone longest. */
  brood.lost = () => { let b = null; for (const f of fry) if (f.stray && !f.held && M.t - f.stray > 5 && f.on > 0.9 && (!b || f.stray < b.stray)) b = f; return b; };
  brood.held = []; brood.take = (f) => { f.held = M.t; f.stray = 0; brood.held.push(f); };
  /** Swims to a place in smooth bows: it goes where its head points, turns no faster than a small body can, and slows down before it arrives. */
  const swim = (f, x, y, z, dt, hurry, L) => {
    const dx = x - f.x, dz = z - f.z, dy = y - f.y, l = Math.hypot(dx, dz), v = (0.2 + L * 1.35) * (0.85 + 0.3 * f.seed) * hurry, near = 0.03 + L * 0.35, far = l > near, err = far ? wrap(Math.atan2(dz, dx) - f.yaw) : 0.35 * Math.sin(M.t * (0.5 + 0.4 * f.seed) + f.seed * 40);
    const want = far ? Math.min(v, 0.05 + (l - near) * 1.3) * (0.3 + 0.7 * Math.max(0, Math.cos(err))) * (0.88 + 0.12 * Math.sin(M.t * (1.6 + f.seed) + f.seed * 50)) : 0; f.sp += (want - f.sp) * ease(want > f.sp ? 2.6 : 1.8, dt);
    f.yr += (clamp(err * 2.6, -3.4, 3.4) * (far ? 1 : 0.4) - f.yr) * ease(6, dt); f.yaw = wrap(f.yaw + f.yr * dt);
    const e = Math.exp(-dt * 2.5); f.px *= e; f.py *= e; f.pz *= e; f.vx = Math.cos(f.yaw) * f.sp + f.px; f.vz = Math.sin(f.yaw) * f.sp + f.pz; f.vy += (clamp(dy * 1.3, -v * 0.6, v * 0.6) + f.py - f.vy) * ease(3.5, dt); f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    f.arc = (f.arc || 0) + (clamp(f.yr * 0.24 + 0.2 * Math.sin(M.t * (1.1 + 0.6 * f.seed) + f.seed * 60), -0.8, 0.8) - (f.arc || 0)) * ease(7, dt); // the rear follows a turn late, and is never quite straight
    f.beat += (clamp(f.sp * 1.5 + Math.abs(f.yr) * 0.12 + 0.05, 0, 1) - f.beat) * ease(4, dt); f.phase = (f.phase + dt * (1.6 + 5.5 * f.beat)) % 1;
    f.pitch += ((f.pick && !far && Math.abs(dy) < 0.05 ? -0.75 - 0.2 * Math.sin(M.t * 3 + f.seed * 30) : clamp(Math.atan2(f.vy, f.sp + 0.12) * 0.8, -0.5, 0.5)) - f.pitch) * ease(3.5, dt);
  };
  /** In or out by the entrance, never through the stones. */
  const way2 = [0, 0, 0], lane = (f, x, y, z, inside) => {
    const u = d.f(f.x, f.z), s = d.at(clamp(u, d.back, OUT)), mid = Math.abs(d.side(f.x, f.z) - s.e) < 0.4 && u < OUT + 0.1 && u > d.back - 0.2; way2[0] = x; way2[1] = y; way2[2] = z; if (!inside || (f.door && u > OUT + 0.9)) f.door = false;
    if (inside) { if (mid || f.door) { const to = d.f(x, z); if (Math.abs(to - u) > 0.35) d.place(u + Math.sign(to - u) * 0.3, 0.25 + 0.2 * f.seed, (f.seed - 0.5) * 0.1, way2); } else { const q = d.gate, l = Math.hypot(q[0] - f.x, q[2] - f.z); if (l < 0.3) { f.door = true; d.place(OUT - 0.1, 0.3, 0, way2); } else if (l > 0.8 && n.along(d.far, f.x, f.y + 0.1, f.z, q, way2)) { way2[0] = f.x + way2[0] * 0.8; way2[1] = f.y + way2[1] * 0.8; way2[2] = f.z + way2[2] * 0.8; } else { way2[0] = q[0]; way2[1] = q[1] - 0.15; way2[2] = q[2]; } } }
    else if (mid && u < OUT - 0.2 && d.holds(f.x, f.y, f.z, 0.12)) d.place(Math.min(OUT, u + 0.35), 0.25 + 0.2 * f.seed, (f.seed - 0.5) * 0.12, way2);
    return way2;
  };
  brood.update = (dt) => {
    let t = (M.t - t0) % WHOLE, i = 0; while (i < ROUND.length - 1 && t > ROUND[i][1] * 60) { t -= ROUND[i][1] * 60; i++; } brood.stage = ROUND[i][0]; brood.k = t / (ROUND[i][1] * 60);
    const she = M.by.ram[1], st = brood.stage; if (known !== st) {
      if (known) { if (st === 'spawn') M.log(`${she.name} is laying her eggs under the roof of the cave`); if (st === 'fry') { M.log(`${she.name} leads her young out of the cave`); M.highlight(() => [brood.x, brood.y, brood.z], 0.8, 'The young leave the cave', 1.05, 24); } }
      else if (st === 'young' || st === 'leaving') { const p = d.place(1.5, 0); brood.x = p[0]; brood.z = p[2]; for (const f of fry) { const a = f.seed * 60, q = 0.25 + 0.5 * r(); f.x = p[0] + Math.cos(a) * q; f.z = p[2] + Math.sin(a) * q; if (!roomy(f.x, f.z)) { f.x = p[0]; f.z = p[2]; } f.y = n.live(f.x, f.z) + 0.2; } }
      if (st === 'wrigglers' || st === 'fry') for (const f of fry) { f.on = f.on > 0.9 && st === 'fry' ? 1 : 0; f.gone = 0; } known = st;
    }
    const live = st === 'wrigglers' || st === 'fry' || st === 'young' || st === 'leaving'; if (!live) { brood.out = false; brood.x = d.mouth[0]; brood.y = d.mouth[1]; brood.z = d.mouth[2]; brood.held.length = 0; return; }
    const crawl = st === 'wrigglers', grown = st === 'young' || st === 'leaving', night = M.day < 0.12, fetching = she.state === 'fetch' || brood.held.length > 0, home = !fetching && d.holds(she.x, she.y, she.z, 0.05), scared = she.fear > 0.35 || M.t < brood.tightT, L0 = size(); brood.spread += ((scared ? 0.35 : home || night ? 0.55 : 1) - brood.spread) * ease(scared ? 2.5 : 0.5, dt);
    if (crawl) { d.place(0.1, 0, 0, o); brood.x = o[0]; brood.y = o[1] + 0.05; brood.z = o[2]; brood.out = false; }
    else if (grown) { // they have a neighbourhood of their own by now: it drifts after her only when she goes far, and close to the entrance at night
      const away = home || night; if (away) d.place(0.95, 0, 0, o); else { o[0] = she.x; o[2] = she.z; } const dx = o[0] - brood.x, dz = o[2] - brood.z, l = Math.hypot(dx, dz), room = away ? 0.05 : scared ? 0.25 : 0.95; if (l > room && !fetching) { const m = Math.min(l - room, 0.3) * ease(scared ? 2.5 : 1, dt) * 1.2; brood.x += (dx / l) * m; brood.z += (dz / l) * m; } brood.y = n.live(brood.x, brood.z) + 0.2; brood.out = !night;
    } else { // the middle of the cloud keeps close to her, a little behind and below, and needs time to follow; while she fetches a stray it stays with their father
      if (!fetching) { d.place(d.f(she.x, she.z), 0.3, 0, o); const x = home ? o[0] : she.x - Math.cos(she.yaw) * 0.12, z = home ? o[2] : she.z - Math.sin(she.yaw) * 0.12, dx = x - brood.x, dz = z - brood.z, l = Math.hypot(dx, dz), f = d.f(brood.x, brood.z), hers = d.f(she.x, she.z), m = Math.min(l, clamp(l * 0.9, 0, 0.36) * dt); if (l > (home ? 1e-3 : 0.18)) { brood.x += (dx / l) * m; brood.z += (dz / l) * m; }
        if (f < OUT && (home || f < MOUTH) && Math.abs(hers - f) > 0.1) { const s = d.at(f), v = d.side(brood.x, brood.z) - s.e, c = -v * ease(4, dt); brood.x -= d.dir[1] * c; brood.z += d.dir[0] * c; } }
      brood.y = n.live(brood.x, brood.z) + 0.16; brood.out = !d.holds(brood.x, brood.y, brood.z);
    }
    // Set down one after another once she is in the cave, or wherever she is if something kept her too long.
    if (brood.held.length) { const f = brood.held[0], inn = d.f(she.x, she.z) < 0.48 && d.holds(she.x, she.y, she.z), sx = she.x + Math.cos(she.yaw) * she.len * 0.5, sz = she.z + Math.sin(she.yaw) * she.len * 0.5, sy = she.y - 0.03; for (const q of brood.held) { const e = ease(9, dt); q.x += (sx - q.x) * e; q.y += (sy - q.y) * e; q.z += (sz - q.z) * e; q.on += (0 - q.on) * ease(8, dt); }
      if ((inn && M.t > (brood.spit || 0)) || M.t - f.held > 70 || st !== 'fry') { brood.held.shift(); brood.spit = M.t + 0.5 + r() * 0.5; f.held = 0; f.x = sx; f.y = sy; f.z = sz; f.yaw = she.yaw + (r() - 0.5); f.sp = 0.3; f.yr = f.px = f.py = f.pz = f.vy = 0; f.rest = M.t + 8 + r() * 14; f.next = 0; } }
    // Now and then one follows its nose too far.
    if (st === 'fry' && brood.out && !night && !scared && !home && M.t > (brood.strayT ??= M.t + 12 + r() * 14)) { brood.strayT = M.t + 75 + r() * 90; const t0 = r() * 6.28; for (let j = 0; j < 14; j++) { const c = t0 + j * 0.9, q = 1.15 + r() * 0.6, x = brood.x + Math.cos(c) * q, z = brood.z + Math.sin(c) * q; if (!roomy(x, z, 0.24) || !n.reachable(x, n.live(x, z) + 0.35, z) || n.hard((x + brood.x) / 2, n.live(x, z) + 0.2, (z + brood.z) / 2) < 0.1) continue; const some = 1 + ((r() * 2.4) | 0); let k = 0; for (const f of fry) if (!f.rest && !f.stray && k < some && r() < 0.15) { k++; f.stray = M.t + r() * 2; f.sx = x + (r() - 0.5) * 0.25; f.sz = z + (r() - 0.5) * 0.25; f.next = 0; } break; } }
    if (st === 'leaving' && !brood.away) { let b = null, bs = -9; for (let j = 0; j < 500; j++) { const x = (r() * 2 - 1) * (HALF.x - 0.8), z = (r() * 1.4 - 1) * (HALF.z - 0.7), y = n.live(x, z) + 0.4; if (!n.reachable(x, y, z)) continue; const v = Math.min(0.5, n.leaf(x, y, z)) * 2 - z * 0.2 - Math.abs(Math.hypot(x - brood.x, z - brood.z) - 4) * 0.1; if (v > bs) { bs = v; b = [x, y, z]; } } b ||= d.gate; brood.away = { p: b, f: n.flood(b) }; } else if (st !== 'leaving') brood.away = null;
    const fishes = M.near(brood.x, brood.y, brood.z, grown ? 2.4 : 2).filter((b) => b.swims && !b.attached && !b.gone), R = (st === 'fry' ? 0.34 + 0.3 * brood.k : 0.5) * brood.spread, count = grown && !(st === 'young' && brood.k < 0.15) ? YOUNG : FRY;
    if (grown) for (const q of parties) if (M.t > q.until || Math.hypot(q.x - brood.x, q.z - brood.z) > 1.5) { q.until = M.t + 11 + r() * 16; for (let j = 0; j < 12; j++) { const c = q.i * 2.1 + r() * 3 + j, w = (0.35 + 0.75 * r()) * brood.spread; q.x = brood.x + Math.cos(c) * w; q.z = brood.z + Math.sin(c) * w; if (roomy(q.x, q.z)) break; } }
    for (let i = 0; i < count; i++) {
      const f = fry[i], big = grown && i < YOUNG, L = f.len = L0 * f.big * (big ? sexed(f) : grown ? 0.112 / L0 : 1); if (f.held) { quat(she.yaw, 0, 0, f.q); continue; }
      const stays = st === 'young' && !big ? clamp((0.13 * (0.25 + 0.75 * f.seed) - brood.k) * 50, 0, 1) : st === 'leaving' && (f.gone || brood.k > 0.85) ? 0 : 1; f.on += (stays - f.on) * ease(stays ? 1.6 : 0.6, dt); f.next -= dt;
      if (crawl) { // a wriggling heap in a hollow of the floor
        if (f.next <= 0) { f.next = 0.4 + r() * 2.5; const a = i * 2.4, q = 0.085 * Math.sqrt((i + 0.5) / FRY); f.tx = brood.x + Math.cos(a) * q; f.tz = brood.z + Math.sin(a) * q; f.wag = (r() - 0.5) * 2.4; }
        f.yr += ((f.wag || 0) - f.yr) * ease(4, dt); f.wag = (f.wag || 0) * Math.exp(-dt * 2); f.beat += (Math.min(1, Math.abs(f.wag) * 0.8) - f.beat) * ease(4, dt); f.yaw += f.yr * dt; f.x += (f.tx - f.x) * ease(1.5, dt); f.z += (f.tz - f.z) * ease(1.5, dt); f.y += (n.live(f.x, f.z) + 0.018 + 0.012 * f.seed - f.y) * ease(5, dt); f.pitch += (0.35 * Math.sin(i * 5.1) - f.pitch) * ease(4, dt); f.vx = f.vy = f.vz = f.sp = 0; f.phase = (f.phase + dt * (2 + 4 * f.beat)) % 1; quat(f.yaw, f.pitch, 0, f.q); continue;
      }
      if (f.rest && (M.t > f.rest || grown)) { f.rest = 0; f.next = 0; } if (f.stray && (M.t - f.stray > 55 || scared || night || home || grown)) { f.stray = 0; f.next = 0; }
      const inn = f.rest > 0 || (!grown && (home || (night && !brood.out))); let x, y, z, hurry = scared && !f.rest ? 1.9 : night ? 0.6 : 1;
      if (st === 'leaving') { // off into the plants one by one, each when it feels like it
        if (brood.k > f.seed * 0.4) { const p = brood.away.p, l = Math.hypot(p[0] - f.x, p[2] - f.z); if (l < 0.5) f.gone = 1; if (n.along(brood.away.f, f.x, f.y, f.z, p, o)) { x = f.x + o[0] * 0.8; y = f.y + o[1] * 0.8; z = f.z + o[2] * 0.8; } else [x, y, z] = p; hurry = 1.4; }
      }
      if (x === undefined && inn) { // on the floor of the cave, near her
        if (f.next <= 0) { f.next = 4 + r() * 9; f.ox = clamp(0.12 + (r() - 0.5) * 0.4, d.back + 0.08, 0.5); f.oz = r() - 0.5; f.oy = 0.02 + (night ? 0.01 : 0.12) * r(); }
        const s = d.at(f.ox); d.place(f.ox, 0, f.oz * 2 * Math.max(0, s.half - 0.07), o); lane(f, o[0], o[1] + f.oy, o[2], true); x = way2[0]; y = way2[1]; z = way2[2];
      } else if (x === undefined) {
        if (grown && night) { if (f.next <= 0) { f.next = 20 + r() * 40; const c = i * 2.4, q = 0.13 * Math.sqrt(i + 0.5) + 0.05; f.ox = Math.cos(c) * q; f.oz = Math.sin(c) * q; f.oy = L * 0.3; f.pick = false; } x = brood.x + f.ox; z = brood.z + f.oz; }
        else if (f.stray) { if (f.next <= 0) { f.next = 3 + r() * 4; f.ox = (r() - 0.5) * 0.3; f.oz = (r() - 0.5) * 0.3; f.oy = 0.2 + r() * 0.08; f.pick = false; } x = f.sx + f.ox; z = f.sz + f.oz; }
        else { const p = grown ? parties[i % 3] : brood, c0 = grown ? 0.16 + L * 0.9 : R; if (f.next <= 0) { // the next thing to look at: over the sand, or down at it
            f.next = (grown ? 3 : 2) + r() * (grown ? 6 : 4.5); f.pick = r() < (grown ? 0.55 : 0.3) && !scared; for (let j = 0; j < 4; j++) { const c = r() * 6.28, q = Math.sqrt(r()) * c0 * (r() < 0.1 ? 1.7 : 1); f.ox = Math.cos(c) * q; f.oz = Math.sin(c) * q; if (n.hard(p.x + f.ox, n.live(p.x + f.ox, p.z + f.oz) + 0.1, p.z + f.oz) > 0.08) break; } f.oy = f.pick ? 0.012 + L * 0.4 : scared ? 0.04 + L * 0.3 : L * 0.3 + 0.05 + (grown ? 0.3 : 0.26) * r() ** 1.4; }
          const tidy = scared ? 0.55 : 1; x = p.x + f.ox * tidy; z = p.z + f.oz * tidy; }
        const l = Math.hypot(x - f.x, z - f.z); if (l > 0.9) hurry *= 1.35; y = n.live(x, z) + f.oy; lane(f, x, y, z, false); x = way2[0]; y = way2[1]; z = way2[2];
      }
      swim(f, x, y, z, dt, hurry, L);
      // Stones too small for the map of the tank: it feels for the drawn ones, below and ahead.
      if ((f.feel = (f.feel ?? r() * 0.15) - dt) <= 0) { f.feel = grown ? 0.09 : 0.2; const c = Math.cos(f.yaw), h = Math.sin(f.yaw), bed = n.live(f.x, f.z); let top = bed; for (const u of [0.42, -0.35]) { const q = n.surface(f.x + c * L * u, f.y, f.z + h * L * u, 0, 1, 0, 0.12 + L * 0.3, 0.25); if (q !== null) top = Math.max(top, f.y + q); } f.under = d.holds(f.x, f.y, f.z) || top - bed > 0.45 ? 0 : top - bed; const q = n.surface(f.x, f.y, f.z, -c, 0, -h, 0, L * 0.8 + 0.05); f.wall = q !== null; }
      if (f.wall) { f.sp *= Math.exp(-dt * 5); f.py += 0.5 * dt; f.yr += f.turn * 6 * dt; }
      const lo = n.live(f.x, f.z) + (f.under || 0) + 0.012 + L * (f.pitch < -0.3 ? 0.34 : 0.2); if (f.y < lo) { f.y += (lo - f.y) * ease(14, dt); f.vy = Math.max(0, f.vy); }
      if (d.holds(f.x, f.y, f.z)) d.hold(f, 0.02 + L * 0.2, 0.004 + L * 0.2, 0.5); else { const w = 0.02 + L * 0.3, h = n.hard(f.x, f.y, f.z); if (h < w) { n.grad(f.x, f.y, f.z, g, n.hard); const m = (w - h) * ease(9, dt); f.x += g[0] * m; f.y += Math.max(0, g[1]) * m; f.z += g[2] * m; } if (big && st !== 'leaving' && n.leaf(f.x, f.y, f.z) > 0.45) { n.grad(f.x, f.y, f.z, g, n.leaf); const l = Math.hypot(...g) || 1; f.px -= (g[0] / l) * 0.5 * dt; f.pz -= (g[2] / l) * 0.5 * dt; } }
      f.x = clamp(f.x, -HALF.x + 0.05 + L * 0.5, HALF.x - 0.05 - L * 0.5); f.z = clamp(f.z, -HALF.z + 0.05 + L * 0.5, HALF.z - 0.05 - L * 0.5); quat(f.yaw, f.pitch, -f.yr * 0.06, f.q);
    }
    if (crawl) return;
    // Nobody swims through the young, and they do not swim through each other: three points along each of them, against the whole body and the fins of the others.
    for (const b of fishes) pose(b); const e = ease(16, dt), room = grown ? 0.17 : 0.13;
    for (let i = 0; i < count; i++) { const f = fry[i]; if (f.held || f.on < 0.3) continue; const L = f.len, c = Math.cos(f.yaw) * Math.cos(f.pitch), h = Math.sin(f.yaw) * Math.cos(f.pitch), v = Math.sin(f.pitch);
      for (const b of fishes) { if ((b === she && she.state === 'fetch' && !grown) || Math.hypot(b.x - f.x, b.y - f.y, b.z - f.z) > b.len * 1.2 + L) continue; let deep = 0, ox = 0, oy = 0, oz = 0; for (const u of SPOTS) { const k = clearOf(b, f.x + c * L * u, f.y + v * L * u, f.z + h * L * u, L * room + 0.012, g); if (k > deep) { deep = k; ox = g[0]; oy = g[1]; oz = g[2]; } } if (deep) { const m = Math.min(deep, 0.06) * e; f.x += ox * m; f.y += oy * m; f.z += oz * m; f.px += ox * deep * 5 * dt; f.pz += oz * deep * 5 * dt; f.beat = Math.min(1, f.beat + deep * 6 * dt); } }
      for (let j = i + 1; j < count; j++) { const b = fry[j], l = b.len, far = (L + l) * 0.62; if (b.held || b.on < 0.3 || Math.abs(f.x - b.x) > far || Math.abs(f.z - b.z) > far || Math.abs(f.y - b.y) > far) continue; const c2 = Math.cos(b.yaw) * Math.cos(b.pitch), h2 = Math.sin(b.yaw) * Math.cos(b.pitch), v2 = Math.sin(b.pitch); let best = 1, bx = 0, by = 0, bz = 0; for (const u of SPOTS) for (const w of SPOTS) { const x = f.x + c * L * u - b.x - c2 * l * w, y = f.y + v * L * u - b.y - v2 * l * w, z = f.z + h * L * u - b.z - h2 * l * w, k = Math.hypot(x, y, z) / ((L + l) * room + 0.012); if (k < best) { best = k; bx = x; by = y; bz = z; } }
        if (best < 1) { const q = Math.hypot(bx, by, bz) || 1e-4, deep = (1 / Math.max(best, 0.05) - 1) * q, m = Math.min(deep, (L + l) * room) * 0.5 * e; if (q < 1e-3) { bx = 1; by = bz = 0; } else { bx /= q; by /= q; bz /= q; } f.x += bx * m; f.y += by * m; f.z += bz * m; b.x -= bx * m; b.y -= by * m; b.z -= bz * m; const p = 0.35 * dt * (1 - best); f.px += bx * p; f.pz += bz * p; b.px -= bx * p; b.pz -= bz * p; } } }
  };
  /** Eggs first, then the young: position, size, turn; what it is, how far it has grown, beat of the tail. */
  brood.write = (D) => {
    const st = brood.stage, k = brood.k, laid = st === 'spawn' ? k * 1.15 : st === 'eggs' || (st === 'wrigglers' && k < 0.25) ? 9 : 0, age = st === 'eggs' ? k : st === 'wrigglers' ? 1 : 0;
    for (let i = 0; i < EGGS; i++) { const e = eggs[i]; let p = (base + i) * STRIDE * 4; const on = e ? clamp((laid - i / EGGS) * 12, 0, 1) * (st === 'wrigglers' ? clamp((e.hatch * 0.22 + 0.03 - k) * 60, 0, 1) : 1) : 0; D[p] = e?.x ?? 0; D[p + 1] = e?.y ?? 0; D[p + 2] = e?.z ?? 0; D[p + 3] = on ? e.size * on : 0; quat(e?.yaw ?? 0, 0, 0, o4); for (let q = 0; q < 4; q++) D[p + 4 + q] = o4[q]; D[p + 8] = 0; D[p + 9] = age; D[p + 10] = 0; D[p + 11] = 0; D[p + 23] = e?.seed ?? 0; }
    const live = st === 'wrigglers' || st === 'fry' || st === 'young' || st === 'leaving', grown = st === 'young' || st === 'leaving', L0 = size(); brood.shows = { eggs: laid > 0, fry: st === 'wrigglers' || st === 'fry' || (st === 'young' && k < 0.15), young: grown };
    for (let i = 0; i < FRY; i++) { const f = fry[i]; let p = (base + EGGS + i) * STRIDE * 4; const born = st === 'wrigglers' ? clamp((k - (i / FRY) * 0.2) * 12, 0, 1) : 1; D[p] = f.x; D[p + 1] = f.y; D[p + 2] = f.z; D[p + 3] = live && f.on > 0.02 && !(grown && i < YOUNG) ? (grown ? 0.112 : L0) * f.big * f.on * born : 0; for (let q = 0; q < 4; q++) D[p + 4 + q] = f.q[q]; D[p + 8] = f.phase; D[p + 9] = st === 'wrigglers' ? 0 : st === 'fry' ? k : 1; D[p + 10] = 0.32 + f.beat * 0.85; D[p + 11] = f.arc || 0; D[p + 23] = f.seed; }
    for (let i = 0; i < YOUNG; i++) half(D, (base + EGGS + FRY + i) * STRIDE * 4, fry[i], grown && fry[i].on > 0.02 ? L0 * sexed(fry[i]) * fry[i].big * fry[i].on * BODY : 0, st === 'young' ? k : 1);
  };
  // The half grown are drawn as small copies of their parents and speak the language of writeFish. Every one is somebody: sex, how early it colours up, how yellow it is.
  // Cockatoo cichlids start to colour at eight to ten weeks: early males get the first orange and longer fins, weak ones stay pale and pass for females.
  const TAU = Math.PI * 2, BODY = 0.8, flows = M.by.ram[1].gait.flow, part = (x) => x - Math.floor(x), up = (q) => (0.5 + 0.5 * Math.sin(q)) ** 1.7, glance = (n, q) => part(Math.sin(n * 12.9 + q * 78.2) * 43758.5) - 0.5;
  function half(D, p, f, len, g) {
    D[p + 3] = len; if (!len) return; const t = M.t, s = f.seed, male = part(s * 7.3) >= 0.5, lead = part(s * 23.7), warm = part(s * 41.3), [x, y, z, w] = f.q, on = len * 0.265; // from the middle of the young one to the point a fish is steered by
    D[p] = f.x + (1 - 2 * (y * y + z * z)) * on; D[p + 1] = f.y + 2 * (x * y + w * z) * on; D[p + 2] = f.z + 2 * (x * z - w * y) * on; for (let q = 0; q < 4; q++) D[p + 4 + q] = f.q[q];
    const arc = f.arc || 0, b = (t * (1.25 + 0.7 * s) + s * 37 + 0.3 * Math.sin(t * 0.37 + s * 60)) * TAU, d = 0.75 + 0.35 * Math.sin(t * 0.23 + s * 90), look = Math.floor(t * (0.6 + 0.5 * s) + s * 50), hot = M.brood.stage === 'leaving' ? 1 : g;
    D[p + 8] = f.phase; D[p + 9] = 0.3 + f.beat * 0.75; D[p + 10] = arc * 0.9; D[p + 11] = male ? 0.92 - 0.5 * hot * lead : 1;
    const spread = clamp(0.62 + 0.16 * Math.sin(t * 0.7 + s * 30) - f.beat * 0.35, 0.1, 1); D[p + 12] = flows ? spread * 0.999 + Math.round(clamp(0.3 + 0.2 * Math.sin(t * 0.43 + s * 70) - f.beat * 0.2, 0, 1) * 1000) : spread;
    D[p + 13] = (t * (9 + 3 * s) + s * 9) % 6283.185; D[p + 14] = 0.35 + 0.5 * (1 - f.beat); D[p + 15] = 0.5 - 0.3 * f.beat;
    D[p + 16] = glance(look, s) * 0.8; D[p + 17] = glance(look + 7, s) * 0.5; D[p + 18] = Math.max(0.04 + 0.42 * d * up(b), f.pick ? 0.9 * Math.max(0, Math.sin(t * 5 + s * 30)) : 0); D[p + 19] = 0.08 + 0.9 * d * up(b - 2.1); // breath: mouth, then gills
    D[p + 20] = !male && warm > 0.65 ? -0.6 * hot * warm : 0.15 + 0.75 * part(s * 67.9); /* the warmest girls already wear a little of their mother's yellow, the others the dark band and faint bars of the young */ D[p + 21] = M.by.ram[1].light; D[p + 22] = 0.2 + 0.4 * warm; D[p + 23] = s; D[p + 24] = arc; D[p + 25] = 0; D[p + 26] = 0; D[p + 27] = 0;
  }
  const o4 = [0, 0, 0, 1];
  return brood;
}
