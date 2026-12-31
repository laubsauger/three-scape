// The rest of the cast: an eel that lives in the grass, the splinters it hunts, kites that sieve the open water, shingles that plough the sand, lookouts that watch everybody.
// Plain numbers, like life.js, which hands over what all of them share. Each notices the others: that is what sets things off.
import { alongBody } from '../core/touch.js';
import * as B from './beasts.js';
import { EEL } from './beasts.js';
import { shiver, rooted } from './glow.js';
import { noise3 } from '../core/noise.js';
import { WATER_Y } from '../config.js';

const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, ease = (r, dt) => 1 - Math.exp(-r * dt), hyp = Math.hypot;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, gap = (a, b) => hyp(a.x - b.x, a.y - b.y, a.z - b.z), P = (a) => [a.x, a.y, a.z];

export function buildCast(X) {
  const { world, rig, cloth, M, sim, add, horn, wetRoom, sandRoom, slope, bed, glade, rand, rnd, basis, foods, bodies, trail, others } = X;
  const pick = (l) => l[(rand() * l.length) | 0], night = () => 1 - ss(0.05, 0.4, M.day);
  /** Nose along d, rolled by `roll` out of the level. */
  const face = (d, roll) => { const s = unit(cross(d, [0, 1, 0])), u = cross(s, d), c = Math.cos(roll), n = Math.sin(roll), U = [0, 1, 2].map((i) => u[i] * c + s[i] * n); return basis(d, U, cross(d, U)); };
  /** Turns a's way towards w, no quicker than `most`. Hands back how hard it turned to the side. */
  const steer = (a, w, most, dt) => { const v = unit(w), c = cross(a.d, v), s = hyp(...c), ang = Math.atan2(s, dot(a.d, v)), r = Math.min(most * dt, ang * ease(6, dt)); if (s > 1e-5) { const x = c.map((q) => q / s), n = cross(x, a.d), k = Math.sin(r), l = Math.cos(r); a.d = unit([0, 1, 2].map((i) => a.d[i] * l + n[i] * k)); } return cl((c[1] * r) / Math.max(1e-6, dt), -3, 3); };
  const shy = (w, x, y, z, need, gain) => { const m = wetRoom(x, y, z); if (m < need) { const n = slope(wetRoom, x, y, z), f = ((need - m) / need) * gain; w[0] += n[0] * f; w[1] += n[1] * f; w[2] += n[2] * f; } return m; };
  const free = (m, lo = 0.7, hi = 0.7) => { for (let i = 0; i < 300; i++) { const x = rnd(-10.8, 10.8), z = rnd(-3.5, 3.5), y = rnd(bed(x, z) + lo, WATER_Y - hi); if (wetRoom(x, y, z) > m) return [x, y, z]; } return [0, 4, 1]; };
  let ring = 0; /** Light runs through the meadow from here. */
  const flare = (x, z, k) => { if (k * 1.02 < shiver.value.w) return; shiver.value.set(x, z, 0.05, k); ring = 0; };

  // ---------------------------------------------------------------- the eels
  const LONG = [3.5, 2.3, 1.9], FAT = [0.115, 0.078, 0.066], elBase = rig.alloc(LONG.length), PD = 0.07, grass = [];
  for (let i = 0; i < 4000 && grass.length < 160; i++) { const x = rnd(-11, 11), z = rnd(-3.7, 3.7); if (glade(x, z) > 0.45 && horn(x, bed(x, z) + 0.35, z) > 0.5) grass.push([x, z]); }
  const eels = LONG.map((L, i) => { let g = pick(grass); for (let k = 0; k < 60 && i; k++) { const q = pick(grass); if (Math.abs(q[0] - g[0]) > 4) { g = q; break; } } if (!i) g = grass.slice().sort((a, b) => hyp(a[0] + 5, a[1] - 1.8) - hyp(b[0] + 5, b[1] - 1.8))[0]; const y = bed(g[0], g[1]) + 0.3, e = add('eel', 'Reed eel', `Reed eel ${i + 1}`, L * 0.55, elBase + i, 0, { len: L, L, T: FAT[i], hx: g[0], hy: y, hz: g[1], x: g[0], y, z: g[1], d: [1, 0, 0], v: 0.2, mode: 'prowl', pt: 0, for: rnd(6, 14), open: 0, light: 0, sway: [0, 0, 0], cx: [], wave: 0, amp: 0.4, over: 0, to: null }); e.slot = elBase + i; for (let k = 0; k < 90; k++) e.cx.push([g[0] - k * PD * 0.6 * Math.cos(k * 0.08), bed(g[0] - k * PD * 0.6, g[1]) + 0.2, cl(g[1] - Math.sin(k * 0.08) * 0.9, -4, 4)]); return e; }); /**/
  /** The next place in the grass. Mostly it stays in its own meadow, now and then it crosses the open sand. */
  const lair = (e) => { const wide = rand() < 0.25 ? 30 : 4.5, l = grass.filter(([x, z]) => { const d = hyp(x - e.hx, z - e.hz); return d > 1.2 && d < wide && !eels.some((o) => o !== e && hyp(o.hx - x, o.hz - z) < 2); }); return pick(l.length ? l : grass); };
  function moveEels(dt) {
    for (const e of eels) {
      e.pt += dt; let want = 0.34 + 0.12 * noise3(M.t * 0.1, e.seed * 40, 1), most = 1.5, open = 0.03 + 0.03 * Math.sin(M.t * 1.1 + e.seed * 9), light = 0.12 * night(), amp = 0.5, goal; const h = [e.hx, e.hy, e.hz], floor = bed(e.hx, e.hz);
      if (e.mode === 'prowl') {
        if (!e.to || hyp(e.to[0] - e.hx, e.to[1] - e.hz) < 0.45 || e.pt > 24) { if (e.to && e.pt > e.for && glade(e.hx, e.hz) > 0.2) { e.mode = 'rise'; e.pt = 0; const w = Math.atan2(e.d[2], e.d[0]); e.up = [e.hx + Math.cos(w) * 0.5, floor + (0.42 + 0.17 * rand()) * Math.min(2.6, e.L), e.hz + Math.sin(w) * 0.4]; if (wetRoom(...e.up) < 0.3) { e.mode = 'prowl'; e.for = 4; } } if (e.mode === 'prowl') { e.to = lair(e); if (e.pt > 24) e.pt = 0; } }
        const [x, z] = e.to; goal = [x, bed(x, z) + 0.26 + 0.12 * Math.sin(M.t * 0.6 + e.seed * 9), z];
      } else if (e.mode === 'rise') { goal = e.up; want = 0.3 * ss(0.02, 0.3, hyp(goal[0] - h[0], goal[1] - h[1], goal[2] - h[2])) + 0.02; most = 2.2; light = 0.3; if (e.pt > 5 || hyp(goal[0] - h[0], goal[1] - h[1], goal[2] - h[2]) < 0.12) { e.mode = 'wait'; e.pt = 0; e.for = rnd(14, 30); } }
      else if (e.mode === 'wait') { // it stands in the grass like a stalk, and sways as the stalks do
        want = 0; amp = 0; light = 0.35 + 0.25 * night(); goal = null; let near = null, D = 0.75 + 0.3 * e.L; for (const s of splinters) { const q = gap(s, { x: h[0] + e.sway[0], y: h[1] + e.sway[1], z: h[2] + e.sway[2] }); if (q < D && s.y > floor + 0.35) { D = q; near = s; } } if (near && (e.eye = (e.eye || 0) + dt) > 0.35 && e.pt > 3) { const lead = 0.05 + D / 6.5, to = [near.x + near.d[0] * near.v * lead, near.y + near.d[1] * near.v * lead, near.z + near.d[2] * near.v * lead]; if (wetRoom(...to) > 0.2) { e.mode = 'strike'; e.pt = 0; e.at = to; e.eye = 0; e.d = unit([to[0] - h[0] - e.sway[0], to[1] - h[1] - e.sway[1], to[2] - h[2] - e.sway[2]]); e.hit = near; flare(h[0], h[2], 0.9); M.highlight(() => [e.hx, e.hy, e.hz], 1.5, 'The eel strikes', 1, 9); M.log('A reed eel strikes at the splinters'); } else e.eye = 0; } if (!near) e.eye = 0; if (e.pt > e.for) { e.mode = 'prowl'; e.pt = 0; e.for = rnd(8, 20); e.to = null; }
      } else if (e.mode === 'strike') { goal = e.at; want = 7 * ss(0.42, 0.22, e.pt) + 0.4; most = 1; open = ss(0, 0.12, e.pt) * ss(0.42, 0.3, e.pt); light = 1; amp = 0; for (const s of splinters) if (!s.gone && gap(s, { x: h[0], y: h[1], z: h[2] }) < 0.24) { s.gone = 14 + rand() * 20; e.open = 0.25; e.fed = 1; } if (e.pt > 0.6) { e.mode = 'sink'; e.pt = 0; } }
      else if (e.mode === 'sink') { if (e.pt < 0.02 || !e.down) e.down = lair(e); goal = [e.down[0], bed(...e.down) + 0.25, e.down[1]]; want = 0.55; most = 2.4; light = 0.7 * ss(4, 0, e.pt); if (e.pt > 4) { e.mode = 'prowl'; e.pt = 0; e.for = rnd(12, 24); e.to = e.down; e.down = null; } }
      e.state = e.mode; e.v += (want - e.v) * ease(e.mode === 'strike' ? 34 : 1.8, dt); e.open += (open - e.open) * ease(e.mode === 'strike' ? 25 : 3, dt); e.light += (light - e.light) * ease(e.mode === 'strike' ? 14 : 1.2, dt); e.amp += (amp - e.amp) * ease(1.2, dt);
      if (goal && e.mode !== 'strike') { const w = unit([goal[0] - h[0], (goal[1] - h[1]) * 1.4, goal[2] - h[2]]), n = noise3(M.t * 0.33, e.seed * 60, 4) - 0.5, bend = 0.75 * Math.sin(M.t * 1.05 + e.seed * 9) * (e.mode === 'prowl' ? 1 : 0.15) + n; w[0] += -w[2] * bend; w[2] += w[0] * bend; for (const s of [0.12, 0.4, 0.8]) shy(w, h[0] + e.d[0] * s, h[1] + e.d[1] * s, h[2] + e.d[2] * s, s < 0.2 ? 0.22 : 0.42, 2.6); const rise = h[1] - bed(h[0] + e.d[0] * 0.3, h[2] + e.d[2] * 0.3); if (rise < 0.24) w[1] += (0.24 - rise) * 7; steer(e, w, most, dt); if (e.mode === 'prowl') { e.d[1] = cl(e.d[1], -0.45, 0.45); e.d = unit(e.d); } }
      const go = Math.min(e.v * dt, 0.3); e.hx = cl(e.hx + e.d[0] * go, -11.5, 11.5); e.hy += e.d[1] * go; e.hz = cl(e.hz + e.d[2] * go, -4.1, 4.1); e.hy = cl(e.hy, bed(e.hx, e.hz) + e.T * 1.9, WATER_Y - 0.3);
      { const m = horn(e.hx, e.hy, e.hz), need = e.T * 1.7 + 0.1; if (m < need) { const n = slope(horn, e.hx, e.hy, e.hz), f = (need - m) * ease(14, dt); e.hx += n[0] * f; e.hy += n[1] * f; e.hz += n[2] * f; } }
      { let q = e.cx[0], g = hyp(e.hx - q[0], e.hy - q[1], e.hz - q[2]); while (g > PD) { const k = PD / g; q = [q[0] + (e.hx - q[0]) * k, q[1] + (e.hy - q[1]) * k, q[2] + (e.hz - q[2]) * k]; e.cx.unshift(q); if (e.cx.length > 90) e.cx.pop(); g -= PD; } e.over = g; }
      // What lies still sinks to the ground, except the neck.
      { const still = e.mode === 'wait' || e.mode === 'rise' ? 1 : 0.35, neck = e.up && still === 1 ? 1.25 * Math.max(0.4, e.hy - floor) : 0.25; for (let k = 1; k < e.cx.length; k++) { const q = e.cx[k], s = k * PD, low = bed(q[0], q[2]) + e.T * 1.25; if (s > neck && horn(q[0], low, q[2]) > 0.16) q[1] += (low - q[1]) * ease(0.9 * still * ss(neck, neck + 0.6, s), dt); if (q[1] < low) q[1] = low; } }
      const calm = e.mode === 'wait' ? 1 : 0, S = 0.2 * Math.min(1, e.L / 2.6), t = M.t; const sw = [Math.sin(t * 0.62 + e.seed * 9) * S + Math.sin(t * 1.31) * S * 0.3, 0.03 * Math.sin(t * 0.9), Math.cos(t * 0.51 + e.seed * 5) * S * 0.7]; for (let i = 0; i < 3; i++) e.sway[i] += (sw[i] * calm - e.sway[i]) * ease(1.6, dt);
      e.wave += dt * (1.2 + e.v * 7); spine(e);
      e.x = e.K[6]; e.y = e.K[7]; e.z = e.K[8]; e.fed = Math.max(0, (e.fed || 0) - dt / 20);
    }
  }
  const at0 = (e, s) => { const f = (s - e.over) / PD, n = e.cx.length; if (f <= 0) { const k = cl(s / Math.max(1e-6, e.over)), a = e.cx[0]; return [mix(e.hx, a[0], k), mix(e.hy, a[1], k), mix(e.hz, a[2], k)]; } const i = Math.min(n - 2, f | 0), u = Math.min(1, f - i), a = e.cx[i], b = e.cx[i + 1]; return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]; };
  /** From where the head has been to where the body is, with the wave that drives it, and which way is up all along it. */
  function spine(e) {
    const K = (e.K ??= new Float32Array(EEL * 3)), Up = (e.Up ??= new Float32Array(EEL * 3)), raw = []; for (let i = 0; i < EEL; i++) raw.push(at0(e, (i / (EEL - 1)) * e.L));
    for (let i = 0; i < EEL; i++) { const x = i / (EEL - 1), a = raw[Math.max(0, i - 1)], b = raw[Math.min(EEL - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = hyp(dx, dz) || 1, near = horn(...raw[i]), w = Math.sin(x * 11 - e.wave * 1.6) * e.L * 0.03 * (0.15 + 1.1 * x) * e.amp * cl((near - e.T * 1.4) / 0.15), s = ss(0.42, 0, x); K[i * 3] = raw[i][0] - (dz / l) * w + e.sway[0] * s; K[i * 3 + 1] = Math.max(raw[i][1] + e.sway[1] * s, bed(raw[i][0], raw[i][2]) + e.T * (1.3 - 0.9 * x)); K[i * 3 + 2] = raw[i][2] + (dx / l) * w + e.sway[2] * s; }
    let u = [0, 1, 0]; for (let i = EEL - 1; i >= 0; i--) { const a = Math.max(0, i - 1) * 3, b = Math.min(EEL - 1, i + 1) * 3, d = unit([K[b] - K[a], K[b + 1] - K[a + 1], K[b + 2] - K[a + 2]]), up = Math.abs(d[1]) < 0.9 ? 0.25 : 0; u = [u[0], u[1] + up, u[2]]; const k = dot(u, d); u = unit([u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]); Up[i * 3] = u[0]; Up[i * 3 + 1] = u[1]; Up[i * 3 + 2] = u[2]; }
  }

  for (const e of eels) spine(e);

  // ---------------------------------------------------------------- the splinters
  const SPL = 46, spBase = rig.alloc(SPL), shoal = { to: free(1), since: 0, flash: 20, far: 0 }, o0 = free(1.2), splinters = [...Array(SPL)].map((_, i) => add('splinter', 'Splinter', `Splinter ${i + 1}`, rnd(0.17, 0.25), spBase, i, { x: o0[0] + rnd(-0.8, 0.8), y: o0[1] + rnd(-0.4, 0.4), z: o0[2] + rnd(-0.6, 0.6), d: unit([1, 0, rnd(-0.3, 0.3)]), v: 0.8, beat: rand() * 9, roll: 0, spin: 0, bend: 0, light: 0, wake: 0, alarm: 0, tempo: rnd(0.9, 1.12), state: 'cruise' }));
  function moveShoal(dt) {
    const c = [0, 0, 0]; let n = 0; for (const s of splinters) if (!s.gone) { c[0] += s.x; c[1] += s.y; c[2] += s.z; n++; } for (let i = 0; i < 3; i++) c[i] /= n || 1; shoal.c = c; shoal.since += dt;
    const spore = foods.filter((f) => f.live && !f.by && f.y < WATER_Y - 0.25 && f.y > bed(f.x, f.z) + 0.25 && hyp(f.x - c[0], f.y - c[1], f.z - c[2]) < 5.5)[0]; shoal.food = spore;
    if (shoal.since > 14 || hyp(c[0] - shoal.to[0], c[1] - shoal.to[1], c[2] - shoal.to[2]) < 1.1) { shoal.since = 0; let best = null, top = -9; for (let i = 0; i < 6; i++) { const p = free(0.8), q = hyp(p[0] - c[0], p[1] - c[1], p[2] - c[2]), k = Math.min(q, 7) - Math.abs(p[2]) * 0.4 - (q < 2 ? 4 : 0) + rand() * 3; if (k > top) { top = k; best = p; } } shoal.to = best; }
    if ((shoal.flash -= dt) < 0) { shoal.flash = rnd(9, 22); const s = pick(splinters); s.wake = 1e-3; } // a wave of turning over runs through them
    for (const s of splinters) {
      if (s.gone) { s.gone -= dt; if (s.gone <= 0) { s.gone = 0; const p = shoal.c, b = splinters.find((q) => q !== s && !q.gone); if (b) { s.x = b.x - b.d[0] * 0.2; s.y = b.y; s.z = b.z - b.d[2] * 0.2; s.d = b.d.slice(); s.grown = 0; } void p; } else continue; } s.grown = Math.min(1, (s.grown ?? 1) + dt / 6);
      const at = P(s), goal = spore && s.seed < 0.7 ? [spore.x, spore.y, spore.z] : shoal.to, w = unit([goal[0] - s.x, goal[1] - s.y, goal[2] - s.z]).map((v) => v * 0.75); let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, m = 0; const lost = hyp(c[0] - s.x, c[1] - s.y, c[2] - s.z);
      for (const o of splinters) { if (o === s || o.gone) continue; const x = o.x - s.x, y = o.y - s.y, z = o.z - s.z, q = x * x + y * y + z * z; if (q > 1) continue; const e = Math.sqrt(q) || 1e-3; m++; ax += o.d[0]; ay += o.d[1]; az += o.d[2]; bx += x; by += y; bz += z; if (e < 0.3) { const f = ((0.3 - e) / e) * 7; w[0] -= x * f; w[1] -= y * f; w[2] -= z * f; } if (e < 0.6 && !s.wake && !s.rest && o.wake > 0.09 && o.wake < 0.3) s.wake = 1e-3; if (e < 0.55 && o.alarm > 0.5 && s.alarm < o.alarm - 0.25) { s.alarm = o.alarm - 0.2; s.from = o.from; } }
      if (m) { w[0] += (ax / m) * 0.9 + (bx / m) * 0.55; w[1] += (ay / m) * 0.9 + (by / m) * 0.55; w[2] += (az / m) * 0.9 + (bz / m) * 0.55; } if (lost > 1.4) { const f = (lost - 1.4) / lost; w[0] += (c[0] - s.x) * f; w[1] += (c[1] - s.y) * f; w[2] += (c[2] - s.z) * f; }
      w[1] *= 0.6; w[0] += (noise3(M.t * 0.6, s.seed * 80, 2) - 0.5) * 0.5; w[1] += (noise3(M.t * 0.5, s.seed * 80, 7) - 0.5) * 0.35; w[2] += (noise3(M.t * 0.55, s.seed * 80, 11) - 0.5) * 0.5;
      for (const e of eels) { const h = { x: e.hx, y: e.hy, z: e.hz }, q = gap(h, s), R = e.mode === 'strike' ? (e.pt > 0.16 ? 1.5 : 0.2) : e.mode === 'wait' ? 0.45 : 0.8; if (q < R) { if (e.mode === 'strike') { s.alarm = 1.2; s.from = P(h); } const f = ((R - q) / R) * 5 / (q + 0.05); w[0] += (s.x - h.x) * f; w[1] += (s.y - h.y) * f; w[2] += (s.z - h.z) * f; } }
      for (const [x0, y0, z0, x1, y1, z1, R] of bodies) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, X1 = s.x + s.d[0] * 0.3, Y1 = s.y + s.d[1] * 0.3, Z1 = s.z + s.d[2] * 0.3, u = cl(((X1 - x0) * dx + (Y1 - y0) * dy + (Z1 - z0) * dz) / (dx * dx + dy * dy + dz * dz + 1e-6)), ex = X1 - x0 - dx * u, ey = Y1 - y0 - dy * u, ez = Z1 - z0 - dz * u, q = hyp(ex, ey, ez), r = R + 0.4; if (q < r && q > 1e-4) { const f = ((r - q) / 0.4) * 3 / q; w[0] += ex * f; w[1] += ey * f; w[2] += ez * f; } }
      s.alarm = Math.max(0, s.alarm - dt * 0.9); if (s.alarm > 0.1 && s.from) { const f = 4 * Math.min(1, s.alarm) / (hyp(s.x - s.from[0], s.y - s.from[1], s.z - s.from[2]) + 0.2); w[0] += (s.x - s.from[0]) * f; w[1] += (s.y - s.from[1]) * f * 0.6; w[2] += (s.z - s.from[2]) * f; }
      const l = hyp(...w) || 1; for (let i = 0; i < 3; i++) w[i] /= l; shy(w, s.x + s.d[0] * 0.5, s.y + s.d[1] * 0.5, s.z + s.d[2] * 0.5, 0.6, 3.2); shy(w, s.x + s.d[0] * 0.15, s.y + s.d[1] * 0.15, s.z + s.d[2] * 0.15, 0.35, 4);
      const rush = s.alarm > 0.1 ? 1 : 0, turn = steer(s, w, rush ? 11 : 3.8 + s.v, dt), gust = 0.72 + 0.4 * noise3(M.t * 0.9, s.seed * 30, 3) + (lost > 1.6 ? 0.35 : 0); s.d[1] = cl(s.d[1], -0.65, 0.65); s.d = unit(s.d); s.v += ((rush ? 3.1 : gust * s.tempo * mix(1, 0.62, night())) - s.v) * ease(rush ? 9 : 2, dt);
      s.x += s.d[0] * s.v * dt; s.y += s.d[1] * s.v * dt; s.z += s.d[2] * s.v * dt; const r = wetRoom(s.x, s.y, s.z); if (r < 0.14) { const g = slope(wetRoom, s.x, s.y, s.z), f = (0.14 - r) * ease(16, dt); s.x += g[0] * f; s.y += g[1] * f; s.z += g[2] * f; }
      if (s.wake) { s.wake += dt; if (s.wake > 0.75) { s.wake = 0; s.rest = 3; } } s.rest = Math.max(0, (s.rest || 0) - dt); const spin = s.wake ? ss(0, 0.7, s.wake) * TAU : 0, lit = Math.max(s.wake ? Math.sin(Math.min(1, s.wake / 0.75) * Math.PI) : 0, rush * 0.9); s.light += (lit + 0.05 * night() - s.light) * ease(lit > s.light ? 18 : 2.2, dt);
      s.roll += (cl(turn * 0.35, -0.9, 0.9) - s.roll) * ease(7, dt); s.bend += (cl(-turn * 0.14, -0.5, 0.5) - s.bend) * ease(9, dt); s.beat += dt * (1.6 + s.v * 2.6); s.turn = (s.turn ?? rand() * 6) + dt * (0.5 + s.v * 1.9); s.q = face(s.d, s.turn + spin); s.state = rush ? 'flee' : spore ? 'feed' : 'cruise';
      for (const f of foods) if (f.live && !f.by && Math.abs(f.x - at[0]) < 0.12 && hyp(f.x - s.x, f.y - s.y, f.z - s.z) < 0.11) { f.by = s; f.in = 0.7; s.wake ||= 1e-3; }
    }
  }

  // ---------------------------------------------------------------- the kites
  const KIT = [0.82, 0.6, 0.52], kiBase = rig.alloc(KIT.length), kites = KIT.map((S, i) => { const p = free(1.1, 1); return add('kite', 'Kite', `Kite ${i + 1}`, S, kiBase, i, { x: p[0], y: p[1], z: p[2], d: unit([rnd(-1, 1), 0, rnd(-0.4, 0.4)]), v: 0.35, beat: rand() * 6, k: 0.7, roll: 0, turn: 0, light: 0, to: free(1, 1), since: 0, fear: 0, state: 'glide' }); });
  function moveKites(dt) {
    for (const a of kites) {
      a.since += dt; if (a.since > 26 || hyp(a.to[0] - a.x, a.to[1] - a.y, a.to[2] - a.z) < 1.1) { a.since = 0; let best = null, top = -9; for (let i = 0; i < 6; i++) { const p = free(0.75 + a.size * 0.5, 0.9), q = Math.min(8, hyp(p[0] - a.x, p[2] - a.z)) + rand() * 3 - kites.reduce((s, o) => s + (o !== a && hyp(o.x - p[0], o.z - p[2]) < 3 ? 3 : 0), 0); if (q > top) { top = q; best = p; } } a.to = best; }
      let f = foods.filter((q) => q.live && !q.by && q.y < WATER_Y - 0.4 && q.y > bed(q.x, q.z) + 0.6).sort((p, q) => gap(p, a) - gap(q, a))[0]; if (f && gap(f, a) > 4.5) f = null; const w = unit(f ? [f.x - a.x, f.y - a.y, f.z - a.z] : [a.to[0] - a.x, (a.to[1] - a.y) * 0.8, a.to[2] - a.z]); a.fear = Math.max(0, a.fear - dt * 0.5);
      for (const s of [0.4, 1.0, 1.7]) shy(w, a.x + a.d[0] * s, a.y + a.d[1] * s, a.z + a.d[2] * s, 0.45 + a.size * 0.75, 2.8 / (0.6 + s)); { const S = [a.d[2], 0, -a.d[0]]; for (const s of [-1, 1]) shy(w, a.x + S[0] * s * a.size * 0.9, a.y, a.z + S[2] * s * a.size * 0.9, 0.3, 2.4); }
      for (const [x0, y0, z0, x1, y1, z1, R, who] of bodies) { if (who === a) continue; const X1 = a.x + a.d[0] * 0.5, Y1 = a.y + a.d[1] * 0.5, Z1 = a.z + a.d[2] * 0.5, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, u = cl(((X1 - x0) * dx + (Y1 - y0) * dy + (Z1 - z0) * dz) / (dx * dx + dy * dy + dz * dz + 1e-6)), e = [X1 - x0 - dx * u, Y1 - y0 - dy * u, Z1 - z0 - dz * u], q = hyp(...e), r = R + a.size + 0.35; if (q < r && q > 1e-4) { const k = ((r - q) / 0.6) * 1.6 / q; for (let i = 0; i < 3; i++) w[i] += e[i] * k; } }
      const turn = steer(a, w, 0.75 + a.fear, dt); a.turn += (turn - a.turn) * ease(2, dt); a.d[1] = cl(a.d[1], -0.45, 0.45); a.d = unit(a.d); const effort = cl(0.35 + 0.75 * ss(0.42, 0.62, noise3(M.t * 0.12, a.seed * 50, 2)) + a.d[1] * 0.9 + a.fear + Math.abs(a.turn) * 0.4, 0.22, 1.35); a.k += (effort - a.k) * ease(0.9, dt); a.beat += dt * (0.7 + 1.5 * a.k) * (0.62 / a.size) ** 0.4; a.v += ((0.3 + 0.24 * a.k + a.fear * 0.8) - a.v) * ease(0.8, dt);
      a.x += a.d[0] * a.v * dt; a.y += a.d[1] * a.v * dt; a.z += a.d[2] * a.v * dt; const need = 0.12 + a.size * 0.55, m = wetRoom(a.x, a.y, a.z); if (m < need) { const n = slope(wetRoom, a.x, a.y, a.z), g = (need - m) * ease(3, dt); a.x += n[0] * g; a.y += n[1] * g; a.z += n[2] * g; } a.y = Math.max(a.y, bed(a.x, a.z) + 0.55);
      for (const s of [-1, 1]) { const x = a.x + a.d[2] * s * a.size * 0.85, z = a.z - a.d[0] * s * a.size * 0.85, h = Math.min(horn(x, a.y, z), 4.42 - Math.abs(z), 11.9 - Math.abs(x)); if (h < 0.12) { const n = slope(wetRoom, x, a.y, z), g = (0.12 - h) * ease(5, dt); a.x += n[0] * g; a.y += n[1] * g; a.z += n[2] * g; } }
      a.roll += (cl(a.turn * 0.75, -0.8, 0.8) - a.roll) * ease(1.6, dt); { const p = 0.03 * a.k * Math.sin(a.beat * 3 + 0.6), h = hyp(a.d[0], a.d[2]) || 1, c = Math.cos(p), n = Math.sin(p); a.turnon = (a.turnon ?? rand() * 6) + dt * (0.1 + 0.16 * a.k) * (a.seed < 0.5 ? -1 : 1); a.q = face(unit([a.d[0] * c - (a.d[0] / h) * a.d[1] * n, a.d[1] * c + h * n, a.d[2] * c - (a.d[2] / h) * a.d[1] * n]), a.roll + a.turnon); } /* the nose rises with the stroke */ a.light += (0.55 * night() + a.fear + (f ? 0.25 : 0) - a.light) * ease(1.5, dt); a.state = f ? 'sieve' : a.k > 0.7 ? 'fly' : 'glide';
      const mouth = { x: a.x + a.d[0] * a.size * 0.42, y: a.y + a.d[1] * a.size * 0.42, z: a.z + a.d[2] * a.size * 0.42 }; for (const q of foods) if (q.live && !q.by && gap(q, mouth) < 0.24) { q.by = { get x() { return a.x + a.d[0] * a.size * 0.36; }, get y() { return a.y + a.d[1] * a.size * 0.36 - 0.02; }, get z() { return a.z + a.d[2] * a.size * 0.36; } }; q.in = 0.5; }
    }
  }

  // ---------------------------------------------------------------- the shingles
  const SHI = 8, shBase = rig.alloc(SHI), herd = [], start = X.freeSand(0.5); const shingles = [...Array(SHI)].map((_, i) => { let p = X.freeSand(0.4); for (let k = 0; k < 60 && i < 5 && hyp(p[0] - start[0], p[1] - start[1]) > 2.6; k++) p = X.freeSand(0.4); const S = [0.52, 0.44, 0.4, 0.34, 0.27, 0.46, 0.38, 0.3][i]; return add('shingle', 'Shingle', `Shingle ${i + 1}`, S, shBase, i, { x: p[0], z: p[1], y: bed(...p), head: rand() * TAU, hv: 0, v: 0, step: rand() * 9, roll: 0, ball: 0, light: 0, mode: 'walk', pt: rand() * 9, for: rnd(6, 16), up: [0, 1, 0], grounded: true, stride: 0, own: i < 5 ? 0 : 1 }); }); void herd;
  const curl = (a, s) => { if (a.ball < s) a.ball = s; a.mode = 'ball'; };
  function moveShingles(dt) {
    let cx = 0, cz = 0; for (let i = 0; i < 5; i++) { cx += shingles[i].x / 5; cz += shingles[i].z / 5; }
    for (const a of shingles) {
      a.pt += dt; let want = 0, turn = 0;
      for (const s of others.stilts) for (const f of s.feet) if (hyp(f.x - a.x, f.z - a.z) < 0.24 + a.size * 0.6 && f.t > 0.45) curl(a, rnd(3, 7));
      if (a.mode === 'ball') { a.ball -= dt; if (a.ball <= 0) { a.mode = 'walk'; a.pt = 0; } }
      else if (a.mode === 'graze') { want = 0.016; turn = 0.35 * Math.sin(M.t * 0.5 + a.seed * 9); if (a.pt > a.for) { a.mode = 'walk'; a.pt = 0; a.for = rnd(7, 20); } }
      else { want = 0.085 * (0.8 + 0.5 * a.seed) * (0.7 + 0.3 * Math.sin(M.t * 0.7 + a.seed * 20)) * mix(1, 0.6, night()); turn = (noise3(M.t * 0.11, a.seed * 90, 6) - 0.5) * 1.5; if (a.pt > a.for) { a.mode = 'graze'; a.pt = 0; a.for = rnd(5, 15); }
        const f = foods.filter((q) => q.live && !q.by && !q.drift && q.y < bed(q.x, q.z) + 0.1 && hyp(q.x - a.x, q.z - a.z) < 2.6).sort((p, q) => hyp(p.x - a.x, p.z - a.z) - hyp(q.x - a.x, q.z - a.z))[0]; const to = f ? [f.x, f.z] : !a.own && hyp(cx - a.x, cz - a.z) > 1.1 ? [cx, cz] : null; if (to) turn += Math.sin(Math.atan2(to[1] - a.z, to[0] - a.x) - a.head) * (f ? 1.6 : 0.7); if (f) { want *= 1.7; if (hyp(f.x - a.x, f.z - a.z) < a.size * 0.55) { f.by = a; f.in = 0.6; a.mode = 'graze'; a.pt = 0; a.for = 3; } } }
      if (want) { const need = a.size * 0.62, at = (o, L = a.size * 0.9) => sandRoom(a.x + Math.cos(a.head + o) * L, a.z + Math.sin(a.head + o) * L) + 0.12; if (at(0) < need) { turn += (at(0.9) > at(-0.9) ? 1 : -1) * 1.8; want *= 0.45; } for (const o of [...shingles, ...others.pennies]) if (o !== a) { const e = hyp(o.x - a.x, o.z - a.z), R = (a.size + o.size) * 0.62 + 0.1; if (e < R + 0.15) { turn += Math.sign(Math.sin(Math.atan2(a.z - o.z, a.x - o.x) - a.head) || 1) * 1.4 * cl((R + 0.15 - e) / 0.25); if (e < R) { a.x += ((a.x - o.x) / (e || 1)) * (R - e) * ease(2, dt); a.z += ((a.z - o.z) / (e || 1)) * (R - e) * ease(2, dt); } } } }
      a.hv += (cl(turn, -1.1, 1.1) - a.hv) * ease(2, dt); a.v += (want - a.v) * ease(want ? 1.4 : 9, dt); a.head += a.hv * dt * ss(0, 0.03, a.v); const nx = a.x + Math.cos(a.head) * a.v * dt, nz = a.z + Math.sin(a.head) * a.v * dt; if (sandRoom(nx, nz) > Math.min(0.05, sandRoom(a.x, a.z))) { a.x = nx; a.z = nz; } a.step += (a.v / (a.size * 0.14)) * dt * 2.2; a.stride += (ss(0, 0.05, a.v) - a.stride) * ease(4, dt);
      const e = 0.12, gx = bed(a.x + e, a.z) - bed(a.x - e, a.z), gz = bed(a.x, a.z + e) - bed(a.x, a.z - e), n = unit([-gx, 2 * e, -gz]); for (let i = 0; i < 3; i++) a.up[i] += (n[i] - a.up[i]) * ease(3, dt); const u = unit(a.up), h = [Math.cos(a.head), 0, Math.sin(a.head)], k = dot(h, u), d = unit([h[0] - u[0] * k, h[1] - u[1] * k, h[2] - u[2] * k]); a.q = basis(d, u, cross(d, u)); const y = bed(a.x, a.z) - 0.008 + 0.006 * Math.sin(M.t * 1.7 + a.seed * 9) * a.size; a.y += (y - a.y) * ease(7, dt);
      a.roll += ((a.mode === 'ball' ? 1 : 0) - a.roll) * ease(a.mode === 'ball' ? 9 : 1.1, dt); a.light += ((a.mode === 'ball' ? 0.9 : 0.06 * night()) - a.light) * ease(a.mode === 'ball' ? 8 : 0.6, dt); a.state = a.mode; a.track = (a.track || 0) + a.v * dt; if (a.track > 0.09 && !sim.mute && world.sand) { a.track = 0; world.sand.push(a.x + d[0] * a.size * 0.45, a.z + d[2] * a.size * 0.45, d[0] * 0.05, d[2] * 0.05, a.size * 0.24, 0.006); }
    }
  }

  // ---------------------------------------------------------------- the lookouts
  const nests = []; for (let i = 0; i < 4000 && nests.length < 3; i++) { const x = rnd(-9.5, 9.5), z = rnd(-1.2, 3.6), g = glade(x, z); if (g < -0.35 && g > -1.1 && horn(x, bed(x, z) + 0.3, z) > 0.55 && nests.every((n) => Math.abs(n[0] - x) > 4.5) && sandRoom(x, z) > 0.4) nests.push([x, z]); }
  const LOO = [], OUT = [0.6, 0.74, 0.46, 0.66, 0.4]; nests.forEach(([x, z], g) => { for (let k = 0, i = 0; k < 200 && i < [5, 3, 4][g]; k++) { const w = rand() * TAU, r = Math.sqrt(rand()) * 0.75, a = x + Math.cos(w) * r, b = z + Math.sin(w) * r; if (LOO.some((o) => hyp(o[0] - a, o[1] - b) < 0.3) || sandRoom(a, b) < 0.12) continue; LOO.push([a, b, OUT[i] * rnd(0.85, 1.1), g]); i++; } });
  for (const [x, z, S] of LOO) { rooted(x, z, 0.2 * S + 0.1, 0.75); world.sand?.fill(x, z, 0.2, 0.03 * S + 0.012); }
  const loBase = rig.alloc(LOO.length), lookouts = LOO.map(([x, z, S, g], i) => add('lookout', 'Lookout', `Lookout ${i + 1}`, S, loBase, i, { x, z, y: bed(x, z), out: 1, open: 1, light: 0, g: [1, 0.2, 0], hide: 0, group: g, look: null, lt: rand() * 5, grounded: true, state: 'watch' }));
  function moveLookouts(dt) {
    for (const a of lookouts) {
      a.y = bed(a.x, a.z); a.hide = Math.max(0, a.hide - dt); const top = { x: a.x, y: a.y + a.size, z: a.z };
      if ((a.lt -= dt) < 0) { a.lt = rnd(1.5, 6); const l = [...others.stilts, ...kites, ...eels, ...shingles].map((o) => [o, gap(o, top) * (0.6 + rand() * 0.9)]).sort((p, q) => p[1] - q[1])[0]; a.look = l[1] < 6 ? l[0] : null; if (M.viewer && rand() < 0.3) a.look = { x: M.viewer[0], y: M.viewer[1], z: M.viewer[2] }; if (rand() < 0.12) a.look = { x: a.x + rnd(-2, 2), y: 7, z: a.z + rnd(-2, 2) }; }
      const threat = (x, z, r) => { if (hyp(x - a.x, z - a.z) < r) a.hide = Math.max(a.hide, rnd(2.5, 5)); }; for (const s of others.stilts) for (const f of s.feet) if (f.t > 0) threat(f.x, f.z, 0.5); for (const e of eels) if (e.hy < a.y + 1.4) threat(e.hx, e.hz, 0.7); for (const k of kites) if (k.y < a.y + a.size + 0.5) threat(k.x, k.z, 0.35 + k.size); for (const p of others.pennies) if (p.mode === 'roll') threat(p.x, p.z, 0.42); for (const s of shingles) threat(s.x, s.z, 0.12 + s.size * 0.45);
      if (a.hide > 2) for (const o of lookouts) if (o !== a && o.group === a.group && !o.hide && hyp(o.x - a.x, o.z - a.z) < 0.6 && rand() < dt * 5) o.hide = a.hide * 0.8; // the fright runs from one to the next
      a.out += ((a.hide ? 0 : 1) - a.out) * ease(a.hide ? 9 : 0.55, dt); a.open += ((a.hide ? 0 : 0.92 + 0.08 * Math.sin(M.t * 0.6 + a.seed * 9) - 0.25 * night()) - a.open) * ease(a.hide ? 14 : 0.7 * ss(0.6, 0.95, a.out), dt); a.light += ((a.hide ? 0 : 0.6 * night()) - a.light) * ease(a.hide ? 9 : 0.4, dt); a.state = a.hide ? 'hide' : 'watch'; a.wink = (a.wink ?? rand() * 5) - dt; if (a.wink < -0.28) a.wink = rand() < 0.2 ? 0.12 : rnd(2.5, 9); const shut = Math.max(a.wink < 0 ? Math.sin(cl(-a.wink / 0.28) * Math.PI) : 0, a.hide ? 1 : 0); a.lid = (a.lid ?? 0) + (shut - (a.lid ?? 0)) * ease(a.wink < 0 ? 30 : 7, dt);
      const v = a.look ? unit([a.look.x - top.x, cl(a.look.y - top.y, -0.5, 3), a.look.z - top.z]) : [Math.cos(M.t * 0.1 + a.seed * 20), 0.3, Math.sin(M.t * 0.1 + a.seed * 20)], head = unit(a.g), off = Math.acos(cl(dot(v, head), -1, 1));
      // The eye goes first, in quick small jumps with rests between; the head follows only when it has to look far aside, and slowly.
      if ((a.jump = (a.jump ?? rand()) - dt) < 0) { a.jump = rand() < 0.3 ? rnd(0.12, 0.3) : rnd(0.5, 2.6); const far = rand() < 0.25 ? 0.75 : 0.16; a.dart = [rnd(-far, far), rnd(-far, far) * 0.7, rnd(-far, far)]; }
      if (off > 0.5) a.turning = true; if (off < 0.12) a.turning = false; const k = ease(a.turning ? 1.5 : 0.12, dt); for (let i = 0; i < 3; i++) a.g[i] += (v[i] - a.g[i]) * k;
      // It turns in its socket by some 30 degrees at most, softly slowed towards the limit, so that the iris never slips behind the lid. What lies further out it reaches with its head.
      const now = unit(a.g), nod = unit([now[0], now[1] + 0.42, now[2]]), q = a.dart ?? [0, 0, 0], held = (d) => { const far = Math.acos(cl(dot(d, nod), -1, 1)); if (far < 0.05) return d; const side = unit([d[0] - nod[0] * Math.cos(far), d[1] - nod[1] * Math.cos(far), d[2] - nod[2] * Math.cos(far)]), to = 0.52 * Math.tanh(far / 0.52); return [0, 1, 2].map((i) => nod[i] * Math.cos(to) + side[i] * Math.sin(to)); };
      const e = unit([v[0] + q[0], v[1] + q[1] + 0.12, v[2] + q[2]]); a.aim ??= e.slice(); const s = ease(24, dt); for (let i = 0; i < 3; i++) a.aim[i] += (e[i] - a.aim[i]) * s; a.gaze = held(unit(a.aim));
    }
  }

  // ---------------------------------------------------------------- draw
  rig.draw({ name: 'reed eels', geometry: B.eelGeo(), base: elBase, count: LONG.length, pose: B.eelPose(cloth), surface: B.eelSurface(rig, elBase) });
  rig.draw({ name: 'splinters', geometry: B.splinterGeo(), base: spBase, count: SPL, pose: B.splinterPose, surface: B.splinterSurface(rig, spBase) });
  rig.draw({ name: 'kites', geometry: B.kiteGeo(), base: kiBase, count: KIT.length, pose: B.kitePose, surface: B.kiteSurface(rig, kiBase) });
  rig.draw({ name: 'shingles', geometry: B.shingleGeo(), base: shBase, count: SHI, pose: B.shinglePose, surface: B.shingleSurface(rig, shBase) });
  if (LOO.length) rig.draw({ name: 'lookouts', geometry: B.lookoutGeo(), base: loBase, count: LOO.length, pose: B.lookoutPose, surface: B.lookoutSurface(rig, loBase) });

  return {
    eels, splinters, kites, shingles, lookouts, shoal, flare,
    step(dt) {
      moveEels(dt); moveShoal(dt); moveKites(dt); moveShingles(dt); moveLookouts(dt); ring += dt; shiver.value.z = ring * 2.6; shiver.value.w *= Math.exp(-dt * 0.75); if (shiver.value.w < 0.004) shiver.value.w = 0;
      // Whoever brushes the meadow leaves light in it.
      for (const e of eels) for (let i = 0; i < EEL; i += 3) trail(e.K[i * 3], e.K[i * 3 + 1], e.K[i * 3 + 2], 0.3, (0.35 + Math.min(1.5, e.v * 1.6)) * dt * 2.2); for (const s of splinters) if (!s.gone && s.y < bed(s.x, s.z) + 1.3) trail(s.x, s.y, s.z, 0.22, dt * 0.7 * s.v); for (const k of kites) if (k.y < bed(k.x, k.z) + 1.2) trail(k.x, k.y, k.z, k.size * 0.8, dt * 0.9);
    },
    gather() { for (const e of eels) for (let i = 0; i < EEL - 4; i += 4) { const j = Math.min(EEL - 1, i + 4) * 3, k = i * 3; bodies.push([e.K[k], e.K[k + 1], e.K[k + 2], e.K[j], e.K[j + 1], e.K[j + 2], e.T, e]); } for (const k of kites) { const s = k.size * 0.8; bodies.push([k.x - k.d[2] * s, k.y, k.z + k.d[0] * s, k.x + k.d[2] * s, k.y, k.z - k.d[0] * s, k.size * 0.35, k]); } for (const a of lookouts) if (a.out > 0.3) bodies.push([a.x, a.y, a.z, a.x, a.y + a.size, a.z, 0.12, a]); },
    write(w, main) {
      eels.forEach((e, i) => { w(e.slot, 0, e.x, e.y, e.z, e.L * 0.62); w(e.slot, 2, e.wave, e.open, e.light, e.seed); w(e.slot, 3, e.T, e.v, 0, 0); cloth.chain(i, e.K, e.Up); });
      for (const s of splinters) { main(s, s.gone ? 0 : s.size * s.grown); w(s.slot, 2, s.beat, s.bend, s.light, s.seed); }
      for (const k of kites) { main(k); w(k.slot, 2, k.beat, k.k, k.light, k.seed); w(k.slot, 3, k.turn * 0.5, M.t, 0, 0); }
      for (const a of shingles) { main(a); w(a.slot, 2, a.step, a.roll, a.light, a.seed); w(a.slot, 3, M.t + a.seed * 30, a.stride, 0, 0); }
      for (const a of lookouts) { main(a); w(a.slot, 1, ...a.g, a.lid ?? 0); w(a.slot, 2, a.out, a.open, a.light, a.seed); w(a.slot, 3, M.t, ...(a.gaze ?? a.g)); }
    },
    touch(put) { for (const e of eels) alongBody(e.K, EEL - 3, e.T, (x, y, z, r) => put(e, x, y, z, r, e.d[0] * e.v * 0.4, 0, e.d[2] * e.v * 0.4, 0.1)); for (const k of kites) if (k.y < bed(k.x, k.z) + 1.6) put(k, k.x, k.y, k.z, k.size * 0.45, k.d[0] * k.v, 0, k.d[2] * k.v); for (const a of shingles) put(a, a.x, a.y + 0.08, a.z, a.size * 0.4, 0, 0, 0); let n = 0; for (const s of splinters) if (!s.gone && n < 8 && s.y < bed(s.x, s.z) + 1) { n++; put(s, s.x, s.y, s.z, 0.06, s.d[0] * s.v, 0, s.d[2] * s.v); } },
    startle(p, R) { for (const s of splinters) if (gap(s, p) < R) { s.alarm = 1.2; s.from = P(p); } for (const a of shingles) if (gap(a, p) < R * 0.8) curl(a, rnd(4, 9)); for (const a of lookouts) if (gap(a, p) < R) a.hide = rnd(4, 9); for (const k of kites) if (gap(k, p) < R + 0.6) { k.fear = 1; k.to = free(1, 1); } for (const e of eels) if (hyp(e.hx - p.x, e.hz - p.z) < R && e.mode !== 'strike') { e.mode = 'sink'; e.pt = 0; e.down = null; } flare(p.x, p.z, 1); },
  };
}
