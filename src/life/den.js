// The brooding cave: its real shape as the drawn stones leave it, the way in and out, and the brood itself, from the eggs under the roof to the young that follow their mother.
import { HALF } from '../config.js';
import { clamp, ease, wrap, quat } from './brain.js';
import { STRIDE } from './rig.js';

const STEP = 0.12, OUT = 1.15, MOUTH = 0.62; // spacing of the measured sections; where the way in begins and where the roof ends, from the middle of the cave towards the open
export const EGGS = 80, FRY = 42;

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

/** The brood. One round lasts about an hour and a half of watching: the cave is cleaned, eggs, wrigglers on the floor, then the young out with her until they are big enough to go their own ways. */
const ROUND = [['ready', 14], ['spawn', 4], ['eggs', 20], ['wrigglers', 8], ['fry', 44], ['leaving', 3]], WHOLE = ROUND.reduce((s, r) => s + r[1], 0) * 60; // minutes
export function createBrood(M, base) {
  const d = M.den, asked = new URLSearchParams(globalThis.location?.search ?? '').get('brood'), startOf = (k) => { let t = 0; for (const [n, m] of ROUND) { if (n === k) return t + 30; t += m * 60; } return null; };
  const from = startOf(asked) ?? (new URLSearchParams(globalThis.location?.search ?? '').has('shot') ? 60 : (Date.now() / 1000) % WHOLE), t0 = M.t - from; // it goes on while nobody is looking, so whoever comes back finds it further on
  const eggs = [], fry = [], n = M.nav, r = M.rand; let known = '';
  for (let t = 0; t < 900 && eggs.length < EGGS; t++) { // under the roof, close together but never on top of each other
    const q = Math.sqrt((t % 300) / 300) * 0.17, g = t * 2.39996, p = d.place(0.12 + Math.cos(g) * q * 1.1, 0.4, Math.sin(g) * q * 0.62, [0, 0, 0]), h = n.surface(p[0], p[1], p[2], 0, -1, 0, 0, 0.9); if (h === null) continue; p[1] -= h; p[0] += (r() - 0.5) * 0.008; p[2] += (r() - 0.5) * 0.008;
    if (eggs.some((o) => Math.hypot(o.x - p[0], o.y - p[1], o.z - p[2]) < 0.023)) continue; eggs.push({ x: p[0], y: p[1] - 0.005, z: p[2], size: 0.0195 + r() * 0.003, at: r(), hatch: r(), yaw: r() * 6.28, seed: r() });
  }
  eggs.sort((p, q) => Math.hypot(p.x - eggs[0].x, p.z - eggs[0].z) - Math.hypot(q.x - eggs[0].x, q.z - eggs[0].z));
  for (let i = 0; i < FRY; i++) { const p = d.place(0.1 + (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.2, [0, 0, 0]); fry.push({ x: p[0], y: p[1] + 0.02, z: p[2], vx: 0, vy: 0, vz: 0, yaw: r() * 6.28, pitch: 0, yr: 0, phase: r(), beat: 0, next: r(), q: [0, 0, 0, 1], seed: r(), big: 0.85 + r() * 0.3, on: 0, tx: p[0], ty: p[1], tz: p[2] }); }
  const brood = {
    stage: 'ready', k: 0, eggs, fry, x: d.mouth[0], y: d.mouth[1], z: d.mouth[2], tightT: 0, t0,
    /** What the parents defend: the entrance, or the young wherever they are. */
    out: false, spread: 1,
    egg: () => 0.12,
  };
  const o = [0, 0, 0], g = [0, 0, 0];
  brood.update = (dt) => {
    let t = (M.t - t0) % WHOLE, i = 0; while (i < ROUND.length - 1 && t > ROUND[i][1] * 60) { t -= ROUND[i][1] * 60; i++; } brood.stage = ROUND[i][0]; brood.k = t / (ROUND[i][1] * 60);
    const she = M.by.ram[1]; if (known !== brood.stage) { if (known) { if (brood.stage === 'spawn') M.log(`${she.name} is laying her eggs under the roof of the cave`); if (brood.stage === 'fry') { M.log(`${she.name} leads her young out of the cave`); M.highlight(() => [brood.x, brood.y, brood.z], 0.8, 'The young leave the cave', 1.05, 24); } } if (brood.stage === 'fry') for (const f of fry) f.on = 0; known = brood.stage; }
    const st = brood.stage, live = st === 'wrigglers' || st === 'fry' || st === 'leaving'; if (!live) { brood.out = false; brood.x = d.mouth[0]; brood.y = d.mouth[1]; brood.z = d.mouth[2]; return; }
    const crawl = st === 'wrigglers', night = M.day < 0.12, home = d.holds(she.x, she.y, she.z, 0.05), scared = she.fear > 0.35 || M.t < brood.tightT; brood.spread += ((scared ? 0.35 : home || night ? 0.55 : 1) - brood.spread) * ease(scared ? 2.5 : 0.5, dt);
    // The middle of the cloud keeps close to her, a little behind and below, and needs time to follow.
    if (!crawl) { d.place(d.f(she.x, she.z), 0.3, 0, o); const x = home ? o[0] : she.x - Math.cos(she.yaw) * 0.12, z = home ? o[2] : she.z - Math.sin(she.yaw) * 0.12, dx = x - brood.x, dz = z - brood.z, l = Math.hypot(dx, dz), f = d.f(brood.x, brood.z), hers = d.f(she.x, she.z), m = Math.min(l, clamp(l * 0.9, 0, 0.42) * dt); if (l > 1e-3) { brood.x += (dx / l) * m; brood.z += (dz / l) * m; }
      if (f < OUT && (home || f < MOUTH) && Math.abs(hers - f) > 0.1) { const s = d.at(f), v = d.side(brood.x, brood.z) - s.e, c = -v * ease(4, dt); brood.x -= d.dir[1] * c; brood.z += d.dir[0] * c; } brood.y = n.live(brood.x, brood.z) + 0.16; brood.out = !d.holds(brood.x, brood.y, brood.z); } else { d.place(0.1, 0, 0, o); brood.x = o[0]; brood.y = o[1] + 0.05; brood.z = o[2]; brood.out = false; }
    const fishes = brood.out || home ? M.near(brood.x, brood.y, brood.z, 1.3).filter((b) => b.swims && !b.attached) : [], R = 0.5 * brood.spread, near = she.fear > 0.5;
    for (let i = 0; i < fry.length; i++) {
      const f = fry[i]; f.on += ((st === 'leaving' ? clamp(1.6 - brood.k * 2 - f.seed * 0.5, 0, 1) : 1) - f.on) * ease(0.8, dt); f.next -= dt;
      if (crawl) { // a wriggling heap in a hollow of the floor
        if (f.next <= 0) { f.next = 0.4 + r() * 2.5; const a = i * 2.4, q = 0.085 * Math.sqrt((i + 0.5) / FRY); f.tx = brood.x + Math.cos(a) * q; f.tz = brood.z + Math.sin(a) * q; f.yr = (r() - 0.5) * 3; f.beat = 1; }
        f.yr *= Math.exp(-dt * 3); f.beat *= Math.exp(-dt * 1.2); f.yaw += f.yr * dt; f.x += (f.tx - f.x) * ease(1.5, dt); f.z += (f.tz - f.z) * ease(1.5, dt); f.y += (n.live(f.x, f.z) + 0.018 + 0.012 * f.seed - f.y) * ease(5, dt); f.pitch += (0.35 * Math.sin(i * 5.1) - f.pitch) * ease(4, dt); f.vx = f.vy = f.vz = 0; f.phase = (f.phase + dt * (3 + 5 * f.beat)) % 1; quat(f.yaw, f.pitch, 0, f.q); continue;
      }
      if (f.next <= 0) { // a flick of the tail, a short glide, a stop to pick at something
        const a = i * 2.39996 + 0.4 * Math.sin(M.t * 0.13 + i), q = R * Math.sqrt((i + 0.5) / FRY) * (0.75 + 0.5 * r()); let x = brood.x + Math.cos(a) * q, z = brood.z + Math.sin(a) * q; const inn = d.f(x, z) < MOUTH + 0.2 && (home || d.holds(f.x, f.y, f.z, 0.1) || d.holds(brood.x, brood.y, brood.z)); let y;
        if (inn) { const u = clamp(d.f(x, z), d.back + 0.06, 2), s = d.at(u); d.place(u, 0, clamp(d.side(x, z) - s.e, -(s.half - 0.06), s.half - 0.06), o); x = o[0]; z = o[2]; y = o[1] + (night ? 0.02 : 0.03 + 0.16 * f.seed); } else { y = n.live(x, z) + (near ? 0.035 : 0.04 + 0.26 * brood.spread * Math.abs((f.seed * 7 + 0.3 * Math.sin(M.t * 0.2 + i)) % 1) ** 1.6); if (n.hard(x, y, z) < 0.07) { n.grad(x, y, z, g, n.hard); x += g[0] * 0.12; y += Math.max(0, g[1]) * 0.12; z += g[2] * 0.12; } }
        let dx = x - f.x, dy = y - f.y, dz = z - f.z; const l = Math.hypot(dx, dy, dz) || 1, far = l > 0.16, v = Math.min(far ? 0.75 : 0.3, 0.14 + l * 1.6) * (0.8 + 0.4 * r()) * (scared ? 1.5 : 1); if (!far && r() < 0.5) { const t = r() * 6.28; dx = Math.cos(t) * l; dy *= 0.5; dz = Math.sin(t) * l; }
        f.vx += (dx / l) * v; f.vy += (dy / l) * v * 0.8; f.vz += (dz / l) * v; f.beat = Math.min(1, v * 2.2); f.next = far ? 0.14 + r() * 0.3 : 0.4 + r() * (night ? 5 : 1.5);
      }
      for (const b of fishes) { const c = Math.cos(b.yaw), h = Math.sin(b.yaw), u = clamp((f.x - b.x) * c + (f.z - b.z) * h, -b.len * 0.7, b.len * 0.4), x = f.x - b.x - c * u, y = f.y - b.y - Math.sin(b.pitch) * u, z = f.z - b.z - h * u, l = Math.hypot(x, y, z) || 1e-3, w = b.len * 0.2 + 0.05; if (l < w) { const k = Math.min(3 * dt, ((w - l) / l) * 6 * dt * 3); f.vx += x * k * 6; f.vy += y * k * 6; f.vz += z * k * 6; f.beat = Math.max(f.beat, 0.5); if (l < w * 0.6) { const m = (w * 0.6 - l) / l * ease(12, dt); f.x += x * m; f.y += y * m; f.z += z * m; } } } // nobody swims through the young
      const e = Math.exp(-dt * 2.6); f.vx *= e; f.vy *= e; f.vz *= e; f.beat *= Math.exp(-dt * 2.2); f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const lo = n.live(f.x, f.z) + 0.02; if (f.y < lo) { f.y = lo; f.vy = Math.max(0, f.vy); }
      if (d.holds(f.x, f.y, f.z)) { f.len = 0.1; d.hold(f, 0.03, 0.012, 1); } else { const h = n.hard(f.x, f.y, f.z); if (h < 0.03) { n.grad(f.x, f.y, f.z, g, n.hard); const m = (0.03 - h) * ease(10, dt); f.x += g[0] * m; f.y += Math.max(0, g[1]) * m; f.z += g[2] * m; } }
      f.x = clamp(f.x, -HALF.x + 0.05, HALF.x - 0.05); f.z = clamp(f.z, -HALF.z + 0.05, HALF.z - 0.05);
      const s = Math.hypot(f.vx, f.vz); if (s > 0.03) f.yaw = wrap(f.yaw + wrap(Math.atan2(f.vz, f.vx) - f.yaw) * ease(4 + s * 22, dt)); f.pitch += (clamp(Math.atan2(f.vy, s + 0.08), -0.6, 0.6) - f.pitch) * ease(7, dt); f.phase = (f.phase + dt * (2.5 + 11 * f.beat)) % 1; quat(f.yaw, f.pitch, 0, f.q);
    }
  };
  /** Eggs first, then the young: position, size, turn; what it is, how far it has grown, beat of the tail. */
  brood.write = (D) => {
    const st = brood.stage, k = brood.k, laid = st === 'spawn' ? k * 1.15 : st === 'eggs' || (st === 'wrigglers' && k < 0.25) ? 9 : 0, age = st === 'eggs' ? k : st === 'wrigglers' ? 1 : 0;
    for (let i = 0; i < EGGS; i++) { const e = eggs[i]; let p = (base + i) * STRIDE * 4; const on = e ? clamp((laid - i / EGGS) * 12, 0, 1) * (st === 'wrigglers' ? clamp((e.hatch * 0.22 + 0.03 - k) * 60, 0, 1) : 1) : 0; D[p] = e?.x ?? 0; D[p + 1] = e?.y ?? 0; D[p + 2] = e?.z ?? 0; D[p + 3] = on ? e.size * on : 0; quat(e?.yaw ?? 0, 0, 0, o4); for (let q = 0; q < 4; q++) D[p + 4 + q] = o4[q]; D[p + 8] = 0; D[p + 9] = age; D[p + 10] = 0; D[p + 11] = 0; D[p + 23] = e?.seed ?? 0; }
    const live = st === 'wrigglers' || st === 'fry' || st === 'leaving', big = st === 'wrigglers' ? 0.052 : st === 'fry' ? 0.062 + 0.05 * k : 0.112;
    for (let i = 0; i < FRY; i++) { const f = fry[i]; let p = (base + EGGS + i) * STRIDE * 4; const born = st === 'wrigglers' ? clamp((k - (i / FRY) * 0.2) * 12, 0, 1) : 1; D[p] = f.x; D[p + 1] = f.y; D[p + 2] = f.z; D[p + 3] = live && f.on > 0.02 ? big * f.big * f.on * born : 0; for (let q = 0; q < 4; q++) D[p + 4 + q] = f.q[q]; D[p + 8] = f.phase; D[p + 9] = st === 'wrigglers' ? 0 : st === 'fry' ? k : 1; D[p + 10] = 0.25 + f.beat; D[p + 11] = 0; D[p + 23] = f.seed; }
  };
  const o4 = [0, 0, 0, 1];
  return brood;
}
