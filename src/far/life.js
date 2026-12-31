// Who lives in the far sea, and what they want. Units are 10 cm and seconds. Everything here is plain numbers; bodies.js turns them into flesh.
// Threaders swim in trains and slip through one another; the gate combs them; breathers let rings of gas rise; moorings drink those in the air;
// pennies roll over the sand; stilts walk among them all. What one does another notices.
import { createRig } from '../life/rig.js';
import { rng, noise3 } from '../core/noise.js';
import { HALF, WATER_Y } from '../config.js';
import { U } from '../core/env.js';
import { gladeOf } from './where.js';
import * as B from './bodies.js';
import { createCloth, ROPE } from './cloth.js';
import { smooth } from './grown.js';
import { buildCast, CHAINS } from './cast.js';
import { brushed, contact } from './glow.js';

const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, ease = (r, dt) => 1 - Math.exp(-r * dt), hyp = Math.hypot;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => hyp(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, gap = (a, b) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qnorm = (q) => { const l = hyp(...q) || 1; return q.map((v) => v / l); };
const turned = (q, [x, y, z]) => { const a = q[1] * z - q[2] * y + q[3] * x, b = q[2] * x - q[0] * z + q[3] * y, c = q[0] * y - q[1] * x + q[3] * z; return [x + 2 * (q[1] * c - q[2] * b), y + 2 * (q[2] * a - q[0] * c), z + 2 * (q[0] * b - q[1] * a)]; };
const zOf = (q) => [2 * (q[0] * q[2] + q[1] * q[3]), 2 * (q[1] * q[2] - q[0] * q[3]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
/** The shortest turn that takes direction a to b. */
const between = (a, b) => { const c = cross(a, b), d = dot(a, b); if (d < -0.9999) return [0, 1, 0, 0]; return qnorm([c[0], c[1], c[2], 1 + d]); };
const basis = (x, y, z) => { const t = x[0] + y[1] + z[2]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; } return q; };

export function buildLife(world) {
  const rig = createRig(world), d = rig.data, { layout } = world, rand = rng(2024), glade = gladeOf(layout), rnd = (a, b) => a + (b - a) * rand(), pick = (l) => l[(rand() * l.length) | 0];
  const bed = (x, z) => (world.sand ? world.sand.surface(x, z) : world.ground.bed(x, z));

  // How much room there is at a place, up to the horn, the ground and the panes. Worked out once on a coarse grid.
  const C = 0.25, NX = 97, NY = 45, NZ = 37, room = new Float32Array(NX * NY * NZ);
  { const caps = []; for (const w of layout.wood) { const line = smooth(w.pts, 0.16, w.ring).pts.map((p) => [p[0], p[1], p[2], p[3] * 1.22 + 0.03]); /* the strand as it is drawn, knobs and all, not the straight pieces between its corners */ for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1]; caps.push([a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2, Math.max(a[3], b[3])]); } }
    for (const [x, z, s] of world.pads ?? []) caps.push([x, bed(x, z) - 0.16 * s, z, 0, 0, 0, 1, 0.44 * s]); for (const [x, z, s] of layout.breathers) caps.push([x / 10, bed(x / 10, z / 10) + s * 0.015, z / 10, 0, 0, 0, 1, s * 0.115]); room.fill(3);
    for (const [x, y, z, dx, dy, dz, l2, r] of caps) { const R = r + 1.6, lo = [Math.min(x, x + dx) - R, Math.min(y, y + dy) - R, Math.min(z, z + dz) - R], hi = [Math.max(x, x + dx) + R, Math.max(y, y + dy) + R, Math.max(z, z + dz) + R], a = [Math.max(0, Math.floor((lo[0] + 12) / C)), Math.max(0, Math.floor(lo[1] / C)), Math.max(0, Math.floor((lo[2] + 4.5) / C))], b = [Math.min(NX - 1, Math.ceil((hi[0] + 12) / C)), Math.min(NY - 1, Math.ceil(hi[1] / C)), Math.min(NZ - 1, Math.ceil((hi[2] + 4.5) / C))];
      for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { const px = i * C - 12 - x, py = j * C - y, pz = k * C - 4.5 - z, t = cl((px * dx + py * dy + pz * dz) / l2), e = hyp(px - dx * t, py - dy * t, pz - dz * t) - r, n = (k * NY + j) * NX + i; if (e < room[n]) room[n] = e; } } }
  // The same for what stands tall and stiff among the plants: broad wings and long bodies go round it. What is soft gives way by itself.
  const tall = new Float32Array(NX * NY * NZ).fill(1.3);
  for (const [x, y, z, r] of world.tallAt ?? []) { const R = 1.2; for (let k = Math.max(0, Math.ceil((z - R + 4.5) / C)); k <= Math.min(NZ - 1, (z + R + 4.5) / C); k++) for (let j = Math.max(0, Math.ceil((y - R) / C)); j <= Math.min(NY - 1, (y + R) / C); j++) for (let i = Math.max(0, Math.ceil((x - R + 12) / C)); i <= Math.min(NX - 1, (x + R + 12) / C); i++) { const e = hyp(i * C - 12 - x, j * C - y, k * C - 4.5 - z) - r, n = (k * NY + j) * NX + i; if (e < tall[n]) tall[n] = e; } }
  const within = (F) => (x, y, z) => { const fx = cl((x + 12) / C, 0, NX - 1.001), fy = cl(y / C, 0, NY - 1.001), fz = cl((z + 4.5) / C, 0, NZ - 1.001), i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k, n = (k * NY + j) * NX + i, m = n + NX * NY; return mix(mix(mix(F[n], F[n + 1], u), mix(F[n + NX], F[n + NX + 1], u), v), mix(mix(F[m], F[m + 1], u), mix(F[m + NX], F[m + NX + 1], u), v), w); }, horn = within(room), stems = within(tall);
  const wetRoom = (x, y, z) => Math.min(horn(x, y, z), 11.85 - Math.abs(x), 4.4 - Math.abs(z), y - bed(x, z), WATER_Y - 0.05 - y);
  const airRoom = (x, y, z) => Math.min(horn(x, y, z), 11.7 - Math.abs(x), 4.3 - Math.abs(z), y - WATER_Y, 10.9 - y);
  const slope = (f, x, y, z, e = 0.15) => unit([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]);

  const agents = [], log = [], hits = [], foods = world.foods, sim = { mute: true };
  const M = { rig, world, agents, foods, t: 100, day: 1, hour: 14, viewer: null, log(text) { const l = log[log.length - 1]; if (l?.text === text && M.t - l.t < 45) return; log.push({ t: M.t, hour: M.hour, text }); if (log.length > 40) log.shift(); }, highlight(at, radius, label, score, seconds) { hits.push({ at, radius, label, score, from: M.t, to: M.t + seconds }); if (hits.length > 12) hits.shift(); } };
  const ripple = (x, z, r, h) => { if (!sim.mute && Math.abs(x) < 11.9 && Math.abs(z) < 4.4) world.water.ripple(x, z, r, h); };
  const add = (species, kind, name, size, base, i, o) => { const a = { species, kind, name, len: size * 2, size, slot: base + i, x: 0, y: 0, z: 0, q: [0, 0, 0, 1], seed: rand(), say: -1, state: '', ...o }; agents.push(a); return a; };
  if (world.sand) for (const [x, z, s] of layout.breathers) for (let i = 0; i < 9; i++) { const w = (i / 9) * TAU + x; world.sand.fill(x / 10 + Math.cos(w) * s / 10 * 1.15, z / 10 + Math.sin(w) * s / 10 * 0.95, 0.12, 0.03 + 0.03 * rand()); } // sand has banked up against them
  const say = (a) => { if (a && a.say < 0) a.say = 0; };

  const cloth = createCloth({ rings: 6, gates: 1, ropes: 2, feelers: 15, chains: CHAINS });

  // ---------------------------------------------------------------- threaders
  const TRAINS = 2, PER = 3, thBase = rig.alloc(TRAINS * PER), trains = [], STEP = 0.05;
  class Train {
    constructor(n) {
      this.n = n; this.dir = unit([rnd(-1, 1), rnd(-0.15, 0.15), rnd(-0.4, 0.4)]); this.turn = [0, 0, 0]; this.speed = 0.45; this.gap = 0.42; this.mode = 'wander'; this.until = 0; this.tempo = rnd(0.88, 1.12); this.pass = null; this.rest = rnd(1, 5); this.spread = 0;
      this.p = freeWater(0.75); this.path = []; for (let i = 0; i < 90; i++) this.path.push(this.p.map((v, k) => v - this.dir[k] * STEP * (90 - i))); this.over = 0; this.S = 0;
      const size = [0.27, 0.2, 0.235, 0.3, 0.18, 0.25][n % 6]; this.size = size; this.burst = 1; this.lag = rnd(5, 70); this.rings = [...Array(PER)].map((_, i) => add('threader', 'Threader', `Threader ${n * PER + i + 1}`, size * rnd(0.84, 1.13), thBase, n * PER + i, { train: this, o: i, w: 1, wob: 0, wobP: rand() * 6, roll: rand() * 6, gloss: 0.2 + rand() * 0.3, age: rand(), v: [0, 0, 0], nx: rand() * 50, turnQ: null })); for (const r of this.rings) { [r.x, r.y, r.z] = this.at(r.o * this.gap); r.q = between([0, 0, 1], this.dir); }
      this.aim();
    }
    /** A place on the way the first one took, s behind it. */
    at(s) { const f = s / STEP - this.over / STEP, n = this.path.length; if (f <= 0) { const k = cl(s / Math.max(1e-6, this.over)), a = this.path[n - 1]; return [0, 1, 2].map((i) => mix(this.p[i], a[i], k)); } const i = Math.min(n - 2, Math.floor(f)), u = Math.min(1, f - i), a = this.path[n - 1 - i], b = this.path[n - 2 - i]; return [0, 1, 2].map((k) => mix(a[k], b[k], u)); }
    aim(p, reach = 0.6) { this.to = p || this.wish(); this.reach = reach; this.since = 0; }
    /** Somewhere with room. Now and then the way leads through an arch. */
    wish() { if (rand() < 0.4) { const h = pick(holes); return [h[0] + rnd(-0.5, 0.5), h[1] + rnd(-0.4, 0.4), h[2] + rnd(-0.6, 0.6)]; } let best = null, far = -1e9; for (let i = 0; i < 5; i++) { const p = freeWater(0.7), g = gap(p, this.p) * (0.5 + rand()) - trains.reduce((s, t) => s + (t !== this ? 6 * Math.exp(-gap(t.p, p) / 2.2) + 4 * Math.exp(-gap(t.to ?? t.p, p) / 2) : 0), 0) - Math.abs(p[2]) * 0.3; if (g > far) { far = g; best = p; } } return best; }
    set(mode, seconds) { this.mode = mode; this.until = M.t + seconds; for (const r of this.rings) r.state = mode; }
    think() {
      const night = M.day < 0.12;
      if (this.mode === 'dart' && M.t > this.until) { this.set('wander', 20); this.aim(); }
      if (['wander', 'coast', 'feed'].includes(this.mode)) {
        this.dusk = night ? this.dusk ?? M.t + (sim.mute ? 0 : this.lag) : undefined; if (night && !this.food && M.t >= this.dusk) { this.wheel(); return; }
        if (M.t > this.until) { const k = rand(); if (k < 0.3) this.set('coast', rnd(6, 14)); else if (k < 0.5) this.set('feed', rnd(18, 34)); else this.set('wander', rnd(14, 30)); }
        const f = foods.filter((q) => q.live && q.y < WATER_Y - 0.25 && gap([q.x, q.y, q.z], this.p) < 5).sort((a, b) => gap([a.x, a.y, a.z], this.p) - gap([b.x, b.y, b.z], this.p))[0]; this.food = f || null;
        if (gap(this.p, this.to) < this.reach || this.since > 26) this.aim();
      }
      if (this.mode === 'wheel' && M.day <= 0.2) this.dawn = undefined; if (this.mode === 'wheel' && !night && M.day > 0.2 && M.t > (this.dawn ??= M.t + (sim.mute ? 0 : this.lag * 0.6))) { this.set('wander', 20); this.aim(); }
    }
    /** At night a train closes until its first swims behind its last, and turns. */
    wheel() {
      
      if (this.n < 2) { const w = bigWheel; this.wh = { c: w.c, a: w.a, b: w.b, r: w.r, big: true, shift: this.n * Math.PI }; } else { let c = null, far = -1; for (let i = 0; i < 40; i++) { const p = freeWater(0.95), e = Math.min(p[1] < 4.7 ? 9 : 0, gap(p, [gate.x, gate.y - 0.8, gate.z]) - 0.7, gap(p, bigWheel.c) - 0.5, ...trains.filter((t) => t !== this && t.mode === 'wheel').map((t) => gap(t.wh.c, p)), ...stilts.map((o) => hyp(o.x - p[0], o.z - p[2]) + (p[1] > o.y + 0.8 ? 3 : 0))); if (Math.min(e, 2.6) - gap(p, this.p) * 0.05 > far) { far = Math.min(e, 2.6) - gap(p, this.p) * 0.05; c = p; } } const w = rand() * TAU, a = [Math.cos(w), rnd(-0.25, 0.25), Math.sin(w)], u = unit(a); this.wh = { c, a: u, b: unit(cross(u, cross([0, 1, 0], u))), r: 0.6, shift: 0 }; }
      this.set('wheel', 1e9);
    }
    step(dt) {
      this.since += dt; const t = M.t; let goal = this.to, want = 0.42 * this.tempo * (0.45 + 1.1 * noise3(M.t * 0.13, this.n * 31 + 4, 8)), sharp = 1.0, room = 0.38 + this.size * 1.3, g = 0.47, avoid = 1;
      if (this.mode === 'coast') { want = 0.2; g = 0.52; } else if (this.mode === 'feed') { want = 0.2; g = 0.68; } else if (this.mode === 'dart') { want = 2.0 * ss(0, 0.5, this.until - t) + 0.5; g = 0.16; sharp = 2.4; }
      if (this.food && this.mode !== 'dart' && this.mode !== 'gate') { goal = [this.food.x, this.food.y, this.food.z]; want = this.food.drift ? 0.36 : 0.85; sharp = this.food.drift ? 1.5 : 2.2; room = 0.35; if (this.food.drift) g = 0.6; }
      if (this.mode === 'gate') { const s = this.leg; goal = s.pts[s.i](); room = 0.3; avoid = s.i === 0 ? 1 : 0; sharp = 1.7; want = s.i === 0 ? 0.55 : 0.36; g = 0.42; if (s.i === 0 && gap(this.p, goal) > 2.5) want = 0.7; const near = gap(this.p, goal); if (near < (s.i === 0 ? 0.45 : 0.3) || (s.i && dot(this.dir, unit([goal[0] - this.p[0], goal[1] - this.p[1], goal[2] - this.p[2]])) < -0.2)) { if (++s.i >= s.pts.length) { this.set('wander', 15); this.aim(); gate.busy = null; for (const r of this.rings) r.gloss = 1; } } else if (this.since > 45 && s.i === 0) { this.set('wander', 10); this.aim(); gate.busy = null; } }
      if (this.mode === 'chase') { const b = this.gas; if (!b.live || b.y > WATER_Y - 0.4 || this.p[1] > WATER_Y - 0.5) { this.set('wander', 14); this.aim(); } else { const under = this.p[1] < b.y - 0.1 && hyp(this.p[0] - b.x, this.p[2] - b.z) < 0.5; goal = under || this.up ? [b.x, b.y + 0.7, b.z] : [b.x, b.y - 0.5, b.z]; this.up ||= under; want = 1.05; sharp = 2.6; room = 0.25; g = 0.3; if (this.p[1] > b.y + 0.4) { this.set('wander', 14); this.aim(); } } }
      if (this.mode === 'wheel') { const w = this.wh, r = [this.p[0] - w.c[0], this.p[1] - w.c[1], this.p[2] - w.c[2]], u = dot(r, w.a), v = dot(r, w.b), off = len(r), a = Math.atan2(v, u), lead = off > w.r * 2.2 ? 0 : 0.7, at = a + lead; goal = [0, 1, 2].map((i) => w.c[i] + (w.a[i] * Math.cos(at) + w.b[i] * Math.sin(at)) * w.r); sharp = 3.2; room = w.big ? 0.2 : 0.3; g = (TAU * w.r) / (w.big ? 2 * PER : PER); const on = off < w.r * 1.35; want = on ? (TAU * w.r) / 50 : 0.4; w.on = mix(w.on ?? 0, on ? 1 : 0, ease(0.6, dt)); if (w.big && on) { const slip = ((t * (TAU / 50) + w.shift - a) % TAU + TAU + Math.PI) % TAU - Math.PI; want *= cl(1 + slip * 1.4, 0.25, 2.6); } if (this.rings[0].o === 0) avoid = w.on > 0.5 ? 0 : 1; }
      this.speed += (want - this.speed) * ease(this.mode === 'dart' ? 9 : 0.9, dt); this.gap += (g - this.gap) * ease(this.mode === 'dart' ? 2.6 : 0.5, dt);
      // Where to: towards the goal, never in a straight line, round whatever stands in the way.
      let w = unit([goal[0] - this.p[0], goal[1] - this.p[1], goal[2] - this.p[2]]); const free = this.mode === 'gate' && avoid === 0 ? 0 : this.mode === 'wheel' ? 0 : 0.32, k = this.n * 13; w = [w[0] + free * (noise3(t * 0.21, k, 1) - 0.5) * 2, w[1] * 0.85 + free * (noise3(t * 0.17, k, 5) - 0.5) * 1.1, w[2] + free * (noise3(t * 0.23, k, 9) - 0.5) * 2];
      if (avoid) for (const s of [0.15, 0.6, 1.2]) { const x = this.p[0] + this.dir[0] * s, y = this.p[1] + this.dir[1] * s, z = this.p[2] + this.dir[2] * s, m = wetRoom(x, y, z); if (m < room) { const n = slope(wetRoom, x, y, z), f = ((room - m) / room) * (2.8 - s) * 1.3; for (let i = 0; i < 3; i++) w[i] += n[i] * f; } }
      if (this.mode === 'wander' || this.mode === 'coast') { for (const o of trains) if (o !== this) { const e = gap(o.p, this.p); if (e < 2.4 && e > 1e-3) for (let i = 0; i < 3; i++) w[i] += ((this.p[i] - o.p[i]) / e) * (2.4 - e) * 0.6; } const e = gap([gate.x, gate.y, gate.z], this.p); if (e < 1.9) for (let i = 0; i < 3; i++) w[i] += ((this.p[i] - [gate.x, gate.y, gate.z][i]) / e) * (1.9 - e) * 1.4; }
      for (const [ax, ay, az, bx, by, bz, R, who] of bodies) { if (who === this || (who === gate && (this.mode === 'gate' || this.wh?.big && this.mode === 'wheel'))) continue; const x = this.p[0] + this.dir[0] * 0.45, y = this.p[1] + this.dir[1] * 0.45, z = this.p[2] + this.dir[2] * 0.45, dx = bx - ax, dy = by - ay, dz = bz - az, u = cl(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz + 1e-6)), ex = x - ax - dx * u, ey = y - ay - dy * u, ez = z - az - dz * u, e = hyp(ex, ey, ez), far = R + 0.75; if (e < far && e > 1e-4) { const f = ((far - e) / 0.75) * 1.9 / e; w[0] += ex * f; w[1] += ey * f; w[2] += ez * f; } }
      w = unit(w); const c = cross(this.dir, w), most = sharp * (0.6 + this.speed * 0.9), ang = Math.atan2(len(c), dot(this.dir, w)), ax = unit(c), rate = Math.min(most, ang * 2.4);
      for (let i = 0; i < 3; i++) this.turn[i] += (ax[i] * rate - this.turn[i]) * ease(4, dt);
      const dv = cross(this.turn, this.dir); this.dir = unit([0, 1, 2].map((i) => this.dir[i] + dv[i] * dt)); if (this.mode !== 'gate' && this.mode !== 'chase') { this.dir[1] = cl(this.dir[1], -0.75, 0.75); this.dir = unit(this.dir); }
      const go = this.speed * dt; for (let i = 0; i < 3; i++) this.p[i] += this.dir[i] * go;
      if (avoid) { const m = wetRoom(...this.p); const least = this.mode === 'chase' || this.mode === 'wheel' ? 0.25 : 0.12 + this.size * 1.5; if (m < least) { const n = slope(wetRoom, ...this.p), f = (least - m) * ease(6, dt); for (let i = 0; i < 3; i++) this.p[i] += n[i] * f; } }
      this.p[0] = cl(this.p[0], -11.6, 11.6); this.p[2] = cl(this.p[2], -4.15, 4.15); this.p[1] = cl(this.p[1], bed(this.p[0], this.p[2]) + 0.24, WATER_Y - 0.28);
      { const l = this.path[this.path.length - 1]; let e = gap(l, this.p); while (e > STEP) { const q = this.path[this.path.length - 1], v = unit([this.p[0] - q[0], this.p[1] - q[1], this.p[2] - q[2]]); this.path.push([q[0] + v[0] * STEP, q[1] + v[1] * STEP, q[2] + v[2] * STEP]); if (this.path.length > 130) this.path.shift(); e -= STEP; } this.over = e; }
      // The last one draws itself together, slips through all the others, who widen for it, and opens at the front.
      const n = this.rings.length, order = this.rings.slice().sort((a, b) => a.o - b.o);
      if (!this.pass) { this.rest -= dt; for (const r of this.rings) if (r.rank !== undefined) r.o += (r.rank - r.o) * ease(2.5, dt); if (this.rest < 0 && order.every((r, i) => Math.abs(r.o - i) < 0.06) && this.mode !== 'dart' && !(this.mode === 'wheel' && this.wh.on > 0.3) && this.mode !== 'gate') { this.pass = { r: order[n - 1], t: 0, T: (this.mode === 'coast' || this.mode === 'feed' ? 4.6 : 3.4) / this.tempo }; order.forEach((r, i) => { r.o0 = i; r.o = i; r.rank = i; }); } }
      else { const P = this.pass; P.t += dt; const u = cl((P.t - 0.9) / P.T), e = u * u * (3 - 2 * u); for (const r of this.rings) r.o = r === P.r ? mix(n - 1, 0, e) : r.o0 + ss(0.0, 1, (e * (n - 1) - (n - 1 - r.o0 - 0.8)) / 1.6) ; if (P.t > 0.9 + P.T) { for (const r of this.rings) { r.rank = r === P.r ? 0 : r.o0 + 1; } this.pass = null; if (--this.burst > 0) this.rest = rnd(0.5, 1.6); else { this.burst = 1 + ((rand() * 1.6) | 0); this.rest = rnd(12, 40); } } }
      for (const r of this.rings) {
        const passing = this.pass && r === this.pass.r; let W = this.mode === 'feed' || this.food?.drift ? 1.22 : this.mode === 'dart' ? 0.84 : this.mode === 'gate' ? 0.8 : 1;
        if (this.mode === 'wander' || this.mode === 'coast') W *= 1 - 0.09 * Math.cos(r.roll * 1.15 + r.seed * 6);
        if (passing) W *= mix(1, 0.6, ss(0, 0.9, this.pass.t) * ss(this.pass.T + 0.9, this.pass.T + 0.1, this.pass.t)); else if (this.pass) { const e = (r.o - this.pass.r.o) / 0.62; W *= 1 + 0.4 * Math.exp(-e * e) * ss(0.2, 1, this.pass.t); }
        const w0 = r.w; r.w += (W - r.w) * ease(passing ? 5 : 4, dt); if (this.pass && !passing && Math.abs(r.o - this.pass.r.o) < 0.12) r.wob = Math.max(r.wob, 0.055); r.wob += (0.012 - r.wob) * ease(0.55, dt); r.wobP += dt * (4.6 + r.seed); r.roll += dt * (1.1 + this.speed * 2.6 + Math.abs(r.w - w0) * 30);
        r.off = mix(r.off ?? 0, this.pass || this.mode === 'wheel' ? 0 : (noise3(t * 0.045, r.nx, 12) - 0.5) * 1.15 * this.gap, ease(0.8, dt)); const s = Math.max(0, r.o * this.gap + 0.02 + r.off), q = this.at(s), a = this.at(Math.max(0, s - 0.09)), b = this.at(s + 0.09), T = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]), loose = (this.mode === 'feed' ? 0.17 : this.mode === 'gate' || this.mode === 'wheel' ? 0.01 : 0.26) * (this.pass ? 0.35 : 1); r.loose = mix(r.loose ?? 0, loose, ease(1.2, dt));
        const side = unit(cross([0, 1, 0], T)), up = cross(T, side), n1 = (noise3(t * 0.31, r.nx, 2) - 0.5) * 2 * r.loose, n2 = (noise3(t * 0.27, r.nx, 7) - 0.5) * 2 * r.loose, pump = Math.sin(r.roll * 1.15 + r.seed * 6), bob = this.mode === 'wander' || this.mode === 'coast' ? 0.075 * pump : 0.012 * pump; /* each draws its rim together and is thrown forward by it, in its own time */ const to = [q[0] + side[0] * n1 + up[0] * n2 + T[0] * bob, q[1] + side[1] * n1 + up[1] * n2 + T[1] * bob, q[2] + side[2] * n1 + up[2] * n2 + T[2] * bob];
        if (this.mode !== 'gate') for (let k = 0; k < 2; k++) { const need = r.size * r.w * 1.32 + 0.07, h = horn(...to); if (h < need) { const n = slope(horn, ...to); for (let i = 0; i < 3; i++) to[i] += n[i] * (need - h); } } // no ring brushes the horn, even where the line cuts a corner
        for (const [ax, ay, az, bx, by, bz, R, who] of bodies) if (who.species === 'stilt') { const ux = bx - ax, uy = by - ay, uz = bz - az, k = cl(((to[0] - ax) * ux + (to[1] - ay) * uy + (to[2] - az) * uz) / (ux * ux + uy * uy + uz * uz)), e = [to[0] - ax - ux * k, to[1] - ay - uy * k, to[2] - az - uz * k], l = Math.hypot(...e) || 1e-3, need = R + r.size * r.w * 1.3 + 0.08 - l; if (need > 0) for (let i = 0; i < 3; i++) to[i] += e[i] / l * need; } // nor a walker that comes by
        const f = ease(this.mode === 'dart' ? 14 : this.mode === 'wander' || this.mode === 'coast' ? 2.6 : 6, dt), ox = r.x, oy = r.y, oz = r.z; r.x += (to[0] - r.x) * f; r.y += (to[1] - r.y) * f; r.z += (to[2] - r.z) * f; r.vx = (r.x - ox) / dt; r.vy = (r.y - oy) / dt; r.vz = (r.z - oz) / dt;
        const z = zOf(r.q), k = ease(5.5, dt), tilt = 0.24 * r.loose / 0.075, z1 = unit([mix(z[0], T[0] + side[0] * n2 * 2 * tilt, k), mix(z[1], T[1] + n1 * 2 * tilt, k), mix(z[2], T[2] + side[2] * n2 * 2 * tilt, k)]); r.q = qnorm(qmul(between(z, z1), r.q)); { const q = r.q, X = [1 - 2 * (q[1] * q[1] + q[2] * q[2]), 2 * (q[0] * q[1] + q[2] * q[3]), 2 * (q[0] * q[2] - q[1] * q[3])], Y = cross(z1, X), lean = (r.seed - 0.5) * 1.6 + 0.35 * Math.sin(t * 0.3 + r.seed * 40), a = Math.atan2(-Y[1], X[1]) * -1 - lean, k2 = Math.atan2(Math.sin(a), Math.cos(a)) * ease(0.5, dt) * (1 - Math.min(1, Math.abs(z1[1]) * 1.1)), h = k2 / 2; r.q = qnorm(qmul([z1[0] * Math.sin(h), z1[1] * Math.sin(h), z1[2] * Math.sin(h), Math.cos(h)], r.q)); } // the thick side with the dark organ rides on top, more or less
        r.gloss += (0.15 - r.gloss) * dt * 0.004; r.speed = this.speed;
        for (const f2 of foods) if (f2.live && !f2.by && gap([f2.x, f2.y, f2.z], [r.x, r.y, r.z]) < r.size * r.w + 0.1) { const c = turned([-r.q[0], -r.q[1], -r.q[2], r.q[3]], [f2.x - r.x, f2.y - r.y, f2.z - r.z]); f2.by = r; f2.ph = Math.atan2(c[1], c[0]); r.wob = 0.05; r.snap = 1; } // the fringe closes over it where it touched
        r.snap = Math.max(0, (r.snap || 0) - dt / 2.6); r.grab = mix(r.grab || 0, ss(0, 0.75, r.snap), ease(7, dt)); r.fed = Math.max(0, (r.fed || 0) - dt / 26); r.fedP = (r.fedP || 0) + dt * 0.42;
      }
    }
  }
  const freeWater = (m) => { for (let i = 0; i < 300; i++) { const x = rnd(-11, 11), z = rnd(-3.6, 3.6), y = rnd(bed(x, z) + 0.7, WATER_Y - 0.7); if (wetRoom(x, y, z) > m) return [x, y, z]; } return [0, 4, 1]; };

  // The middles of the arches, for whoever likes to swim through them.
  const holes = [[-3, 3.6, 0], [-5, 3.0, 0.3], [0, 3.2, -0.6], [9.6, 2.6, -0.4], [-9.0, 2.6, -3.9]].filter((p) => wetRoom(...p) > 0.5); if (!holes.length) holes.push([0, 4, 1]);
  const bigWheel = (() => { const c = layout.wood.filter((w) => w.group === 'M' && w.pts.length > 8), at = (k) => [0, 1, 2].map((i) => c.reduce((s, w) => s + w.pts[Math.round(k * (w.pts.length - 1))][i], 0) / c.length / 10), m = at(0.42), t = unit([at(0.55)[0] - at(0.3)[0], at(0.55)[1] - at(0.3)[1], at(0.55)[2] - at(0.3)[2]]), a = unit(cross(t, [0, 1, 0])); let r = 0.8; for (; r < 1.5; r += 0.04) { let ok = 1e9; for (let i = 0; i < 24; i++) { const w = (i / 24) * TAU, b = cross(a, t), p = [0, 1, 2].map((k) => m[k] + (a[k] * Math.cos(w) + b[k] * Math.sin(w)) * r); ok = Math.min(ok, horn(...p)); } if (ok > 0.4) break; } return { c: m, a, b: cross(a, t), r }; })();

  // ---------------------------------------------------------------- the gate
  const gate = add('gate', 'The gate', 'The gate', 0.95, rig.alloc(1), 0, { len: 2.6, x: -2.0, y: 4.1, z: 0.2, yaw: 0.5, pitch: 0, yv: 0, wide: 1, breath: 0, rip: 2, ripA: 0, gather: 0, next: 118, busy: null, home: [-1.9, 4.15, 0.2], sp: 0.1 });
  const axisOf = (g) => [Math.cos(g.pitch) * Math.cos(g.yaw), Math.sin(g.pitch), Math.cos(g.pitch) * Math.sin(g.yaw)];
  gate.tail = [1, 2, 3].map((k) => { const a = axisOf(gate); return [0, 1, 2].map((i) => [gate.x, gate.y, gate.z][i] - a[i] * 0.88 * k); });
  function moveGate(dt) {
    const g = gate, t = M.t, night = M.day < 0.12, T = g.busy; g.breath += dt / 6.2;
    const ph = g.breath % 1, br = ph < 0.4 ? ss(0, 0.4, ph) : 1 - ss(0.4, 1, ph), near = T && T.mode === 'gate' ? ss(3.2, 1.2, gap(T.p, [g.x, g.y, g.z])) : 0; g.wide += (0.92 + br * 0.15 + near * 0.12 - (night ? 0.06 : 0) - g.wide) * ease(2.2, dt); g.gather += ((night ? 0.8 : 0) - g.gather) * ease(0.25, dt);
    // It drifts under the great arch as if it were thinking, and turns to whoever is on the way to it.
    const home = [g.home[0] + 1.1 * Math.sin(t * 0.021) + 0.5 * Math.sin(t * 0.047 + 1), g.home[1] + 0.3 * Math.sin(t * 0.033 + 2) + (br - 0.5) * 0.05, g.home[2] + 0.6 * Math.sin(t * 0.027 + 4)]; let yaw = Math.atan2(home[2] - g.z, home[0] - g.x) * 0 + 0.55 + 0.75 * Math.sin(t * 0.017) + 0.3 * Math.sin(t * 0.041 + 2), pitch = 0.1 + 0.1 * Math.sin(t * 0.05); if (night) pitch = 0.5;
    if (T && T.leg?.i === 0) { const b = [T.p[0] - g.x, T.p[1] - g.y, T.p[2] - g.z]; yaw = Math.atan2(b[2], b[0]); pitch = cl(Math.atan2(b[1], hyp(b[0], b[2])), -0.3, 0.3); const to = Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw)); if (Math.abs(to) > 1.1) yaw = g.yaw + Math.sign(to) * 1.1; } else if (T) { yaw = g.yaw; pitch = g.pitch; }
    const e = Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw)); g.yv += (cl(e * 0.5, -0.22, 0.22) - g.yv) * ease(0.8, dt); g.yaw += g.yv * dt; g.pitch += (pitch - g.pitch) * ease(0.4, dt);
    const still = T && T.leg?.i > 0 ? 0.1 : 1, ox = g.x, oy = g.y, oz = g.z; g.x += cl(home[0] - g.x, -0.12, 0.12) * dt * still; g.y += cl(home[1] - g.y, -0.1, 0.1) * dt * still; g.z += cl(home[2] - g.z, -0.12, 0.12) * dt * still; const m = wetRoom(g.x, g.y, g.z); if (m < 1.15) { const n = slope(wetRoom, g.x, g.y, g.z); for (const [k, v] of [['x', 0], ['y', 1], ['z', 2]]) g[k] += n[v] * (1.15 - m) * dt * 0.3; } g.vx = (g.x - ox) / dt; g.vy = (g.y - oy) / dt; g.vz = (g.z - oz) / dt;
    // The veil follows, each part of it later than the one before, and sinks a little.
    const a = axisOf(g); let from = [g.x, g.y, g.z], way = a.map((v) => -v); g.tail.forEach((p, k) => { const L = 0.88 * (1 - g.gather * 0.3), drift = [0.05 * Math.sin(t * 0.43 - k * 1.3), 0.06 * Math.sin(t * 0.36 - k * 1.1) - 0.05, 0.06 * Math.sin(t * 0.39 - k * 1.2 + 1)], to = [0, 1, 2].map((i) => from[i] + (way[i] + drift[i] * (k + 0.6)) * L), r = ease(2.4 / (k + 1), dt); for (let i = 0; i < 3; i++) p[i] += (to[i] - p[i]) * r; const f = bed(p[0], p[2]) + 2.3; if (p[1] < f) p[1] += (f - p[1]) * ease(2, dt); const h = horn(...p); if (h < 0.75) { const n = slope(horn, ...p); for (let i = 0; i < 3; i++) p[i] += n[i] * (0.75 - h) * ease(2.5, dt); } p[2] = cl(p[2], -3.6, 3.6); const v = unit([p[0] - from[0], p[1] - from[1], p[2] - from[2]]); way = unit([0, 1, 2].map((i) => way[i] * 0.45 + v[i] * 0.55)); from = p; });
    const z = zOf(g.q), z1 = unit([0, 1, 2].map((i) => mix(z[i], a[i], ease(6, dt)))); g.q = qnorm(qmul(between(z, z1), g.q));
    if (g.rip < 1.6) g.rip += dt * 0.55; g.ripA += ((g.rip < 1.2 ? 1 : 0) - g.ripA) * ease(3, dt);
    for (const tr of trains) for (const r of tr.rings) { const s = (r.x - g.x) * a[0] + (r.y - g.y) * a[1] + (r.z - g.z) * a[2], b = r.gs ?? s; r.gs = s; if (b > 0 && s <= 0 && gap([r.x, r.y, r.z], [g.x, g.y, g.z]) < 0.9) { if (g.rip > 0.35) g.rip = 0; r.gloss = 1; } }
    if (!T && t > g.next && !night) { const c = trains.filter((q) => ['wander', 'coast'].includes(q.mode) && !q.pass && !q.food).sort((p, q) => gap(p.p, [g.x, g.y, g.z]) - gap(q.p, [g.x, g.y, g.z]))[0]; if (c) { g.busy = c; g.next = t + rnd(70, 110); c.set('gate', 90); c.since = 0; const front = (m) => () => { const b = axisOf(g); return [g.x + b[0] * m, g.y + b[1] * m, g.z + b[2] * m]; }, tail = (i) => () => g.tail[i], out = () => { const p = g.tail[2], q = g.tail[1], v = unit([p[0] - q[0], p[1] - q[1], p[2] - q[2]]); return [p[0] + v[0] * 0.9, p[1] + v[1] * 0.9, p[2] + v[2] * 0.9]; }; c.leg = { i: 0, pts: [front(1.7), front(0.2), tail(0), tail(1), tail(2), out] }; M.log('A train of threaders is on its way through the gate'); M.highlight(() => [g.x, g.y, g.z], 2.2, 'Threaders pass the gate', 0.9, 26); } }
    if (T && T.mode !== 'gate') g.busy = null;
  }

  // ---------------------------------------------------------------- breathers, and the gas they let go
  const nest = layout.breathers.map((p) => p.map((v) => v / 10)), brBase = rig.alloc(nest.length), breathers = nest.map(([x, z, s], i) => add('breather', 'Breather', `Breather ${i + 1}`, s, brBase, i, { x, z, y: bed(x, z), open: 0.15, swell: 0, next: 100 + i * 11 + rand() * 9, phase: 'rest', pt: 0, grounded: true }));
  const GAS = 6, gasBase = rig.alloc(GAS), gas = [...Array(GAS)].map((_, i) => ({ slot: gasBase + i, live: false, x: 0, y: 0, z: 0, R: 0.1, r: 0.2, age: 0, a: 0, seed: rand(), q: [0, 0, 0, 1] }));
  const shut = (b, s) => { if (b.phase !== 'shut') { b.phase = 'shut'; b.pt = 0; } b.for = s; };
  function moveBreathers(dt) {
    for (const b of breathers) {
      b.pt += dt; let open = 0.14 + 0.05 * Math.sin(M.t * 0.5 + b.seed * 9), swell = 0.1 + 0.1 * Math.sin(M.t * 0.7 + b.seed * 20), r = 1.4;
      if (M.day <= 0.15) b.next = Math.max(b.next, M.t + 4 + b.seed * 70); // in the morning each wakes in its own time
      if (b.phase === 'rest' && M.t > b.next && M.day > 0.15) { b.phase = 'fill'; b.pt = 0; }
      if (b.phase === 'fill') { swell = ss(0, 6.5, b.pt); open = 0.05; if (b.pt > 7.6) { b.phase = 'puff'; b.pt = 0; } } else if (b.phase === 'puff') { open = b.pt < 0.6 ? 0.75 : 1; swell = 0.25; r = 6; if (b.pt > 0.22 && !b.done) { b.done = true; blow(b); } if (b.pt > 1.6) { b.phase = 'sag'; b.pt = 0; b.done = false; } }
      else if (b.phase === 'sag') { open = mix(1, 0.15, ss(0, 4, b.pt)); swell = -0.25 * Math.sin(cl(b.pt / 3) * Math.PI) * Math.exp(-b.pt * 0.3); if (b.pt > 5) { b.phase = 'rest'; b.next = M.t + rnd(16, 40); } } else if (b.phase === 'shut') { open = 0; swell = -0.35; r = 5; if (b.pt > b.for) { b.phase = 'rest'; b.next = M.t + rnd(5, 14); } }
      b.open += (open - b.open) * ease(r, dt); b.swell += (swell - b.swell) * ease(r, dt); b.state = b.phase; b.y = bed(b.x, b.z) - 0.02;
    }
    for (const g of gas) if (g.live) {
      g.age += dt; const up = mix(0.95, 0.55, ss(0, 4, g.age)); g.y += up * dt; g.R = Math.min(0.46, 0.13 + 0.055 * g.age); g.r = 0.3 * (0.13 / g.R) ** 0.75; g.wob = 0.03 + 0.05 * ss(1, 5, g.age); g.a = ss(0, 0.4, g.age); g.x += 0.03 * Math.sin(M.t * 0.6 + g.seed * 9) * dt; g.z += 0.03 * Math.cos(M.t * 0.5 + g.seed * 7) * dt;
      if (!g.asked && g.age > 1.4) { g.asked = true; const c = trains.filter((q) => ['wander', 'coast'].includes(q.mode) && !q.food && gap(q.p, [g.x, g.y, g.z]) < 3.2)[0]; if (c && rand() < 0.75) { c.gas = g; c.up = false; c.set('chase', 14); } }
      if (g.end) { g.end += dt; g.y = WATER_Y - 0.05; g.a = Math.max(0, 1 - g.end / 0.5); g.R += dt * 0.35; g.r *= Math.exp(-dt * 3); if (g.end > 0.5) g.live = false; } else if (g.y > WATER_Y - 0.06) { g.end = 1e-3; for (let i = 0; i < 9; i++) { const w = (i / 9) * TAU; ripple(g.x + Math.cos(w) * g.R, g.z + Math.sin(w) * g.R, 0.16, 0.026); } drink(g); }
    }
  }
  const blow = (b) => { const g = gas.find((q) => !q.live); if (!g) return; Object.assign(g, { live: true, x: b.x, y: b.y + b.size * 0.9, z: b.z, R: 0.13, age: 0, a: 0, end: 0, asked: false, seed: rand() }); };

  // ---------------------------------------------------------------- moorings
  const MOOR = [[-8.9, 8.3, 2.6, 0.3], [7.6, 9.0, -2.0, 0.56]], moBase = rig.alloc(MOOR.length), moorings = MOOR.map(([x, y, z, s], i) => add('mooring', 'Mooring', `Mooring ${i + 1}`, s, moBase, i, { x, y, z, y0: y, len: s * 3, fill: 0.95, yaw: rand() * 3, vx: 0, vy: 0, vz: 0, end: [x, WATER_Y - 0.35, z], mid: [x, (y + WATER_Y) / 2, z], gulp: 2, nx: rand() * 60, tilt: 0, thirst: null }));
  const drink = (g) => { const m = moorings.filter((q) => !q.thirst && hyp(q.x - g.x, q.z - g.z) < 5).sort((a, b) => hyp(a.x - g.x, a.z - g.z) - hyp(b.x - g.x, b.z - g.z))[0]; if (m) m.thirst = { x: g.x, z: g.z, to: M.t + 16 }; };
  function moveMoorings(dt) {
    for (const m of moorings) {
      const t = M.t, low = 1 - ss(0.05, 0.6, M.day); let tx = MOOR[m.slot - moBase][0] + 1.5 * (noise3(t * 0.013, m.nx, 1) - 0.5) * 2, tz = MOOR[m.slot - moBase][2] + 1.0 * (noise3(t * 0.012, m.nx, 6) - 0.5) * 2, ty = m.y0 - low * 0.75 + (m.fill - 0.95) * 1.6 + 0.12 * Math.sin(t * (0.55 + m.seed * 0.15) + m.seed * 9), fill = 0.95, top = 0.085, tilt = 0;
      if (m.thirst) { const e = hyp(m.x - m.thirst.x, m.z - m.thirst.z); tx = m.thirst.x; tz = m.thirst.z; top = 0.2; if (e < 0.7) { ty -= 0.35; tilt = 0.4; m.sip = (m.sip || 0) + dt; if (m.sip > 0.5 && m.gulp > 1.3) m.gulp = 1; if (m.sip > 5) { m.thirst = null; m.sip = 0; m.fill = 1.12; } } if (m.thirst && t > m.thirst.to) m.thirst = null; }
      for (const o of moorings) if (o !== m) { const e = hyp(o.x - m.x, o.z - m.z), R = (o.size + m.size) * 1.5 + 0.35; if (e < R && e > 1e-3) { tx += ((m.x - o.x) / e) * (R - e) * 3; tz += ((m.z - o.z) / e) * (R - e) * 3; } }
      const need = m.size * 1.5 + 0.2, h = airRoom(m.x, m.y, m.z), l = Math.min(horn(m.x, WATER_Y + 0.6, m.z), horn(m.x, WATER_Y, m.z)); let px = 0, py = 0, pz = 0; if (h < need) { const n = slope(airRoom, m.x, m.y, m.z); px = n[0] * (need - h); py = n[1] * (need - h); pz = n[2] * (need - h); } if (l < 0.6) { const n = slope(horn, m.x, WATER_Y + 0.3, m.z); px += n[0] * (0.6 - l); pz += n[2] * (0.6 - l); }
      const ax = cl((tx - m.x) * 0.25, -top, top) + px * 0.8, ay = cl((ty - m.y) * 0.35, -0.12, 0.12) + py * 0.8, az = cl((tz - m.z) * 0.25, -top, top) + pz * 0.8, k = ease(0.55, dt); m.vx += (ax - m.vx) * k; m.vy += (ay - m.vy) * k; m.vz += (az - m.vz) * k; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      m.fill += (fill - m.fill) * ease(0.02, dt); m.tilt += (tilt - m.tilt) * ease(0.7, dt); m.yaw = 0.35 + 0.75 * Math.sin(t * 0.045 + m.seed * 9) + 0.3 * Math.sin(t * 0.11 + m.seed * 5);
      const roll = -m.vx * 0.9 + 0.05 * Math.sin(t * 0.5 + m.seed * 5), pit = m.vz * 0.9 + 0.05 * Math.sin(t * 0.43 + m.seed * 7) + m.tilt; m.q = qnorm(qmul([0, Math.sin(m.yaw / 2), 0, Math.cos(m.yaw / 2)], qmul([Math.sin(pit / 2), 0, 0, Math.cos(pit / 2)], [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)])));
      // The line hangs after it, and dents the surface where it goes in.
      const n = m.slot - moBase, dir = (x, y) => turned(m.q, [x * m.size, y * m.size, 0]), a = dir(-0.3, -1.12), b = dir(0.3, -1.12), deep = 0.3 + m.size * 0.35, ox = m.end[0], oz = m.end[2], long = 2.08 * Math.max(0.5, m.y - m.size * 1.1 - WATER_Y + deep); m.long = m.long ? m.long + (long - m.long) * ease(0.25, dt) : long;
      cloth.rope(n, dt, [m.x + a[0], m.y + a[1], m.z + a[2]], [m.x + b[0], m.y + b[1], m.z + b[2]], m.long, WATER_Y, t + m.seed * 40); m.end = cloth.knot(cloth.ropeAt + n * ROPE + (ROPE >> 1));
      { const [x, y, z] = m.end, h = horn(x, y, z); if (h < 0.3) { const e = slope(horn, x, y, z); m.vx += e[0] * (0.3 - h) * dt; m.vz += e[2] * (0.3 - h) * dt; } }
      m.wake = (m.wake || 0) + hyp(m.end[0] - ox, m.end[2] - oz); if (m.wake > 0.09) { m.wake = 0; ripple(m.end[0], m.end[2], 0.12, 0.008); }
      if (m.gulp < 1.4) m.gulp = m.gulp > 1.3 ? 2 : m.gulp - dt / 7; if (m.gulp < -0.1) m.gulp = 2; if (m.gulp > 1.4 && rand() < dt / 45) m.gulp = 1;
    }
  }

  // ---------------------------------------------------------------- pennies
  const PEN = 5, peBase = rig.alloc(PEN), pennies = [...Array(PEN)].map((_, i) => { const p = freeSand(0.35); return add('penny', 'Penny', `Penny ${i + 1}`, rnd(0.14, 0.22), peBase, i, { x: p[0], z: p[1], th: 0, al: rand() * 6, ps: 0, head: rand() * TAU, hv: 0, v: 0, lean: 0, mode: 'graze', pt: rnd(0, 30), for: rnd(20, 50), grounded: true, h: 0 }); });
  function freeSand(m) { for (let i = 0; i < 400; i++) { const x = rnd(-11, 11), z = rnd(-4, 4); if (glade(x, z) < -0.3 && horn(x, bed(x, z) + 0.2, z) > m && nest.every((n) => hyp(n[0] - x, n[1] - z) > 0.8)) return [x, z]; } return [5, 3.4]; }
  const sandRoom = (x, z) => Math.min(-glade(x, z) + 0.15, horn(x, bed(x, z) + 0.15, z) - 0.2, horn(x, bed(x, z) + 0.38, z) - 0.2, 11.6 - Math.abs(x), 4.2 - Math.abs(z), ...nest.map((n) => hyp(n[0] - x, n[1] - z) - n[2] * 1.5));
  const wake = (p, away) => { if (p.mode !== 'graze' && p.mode !== 'settle') { if (away !== undefined) p.fear = 2; return; } p.mode = 'rise'; p.pt = 0; p.th0 = p.th; p.quick = away !== undefined ? 2.2 : 1; if (away !== undefined && Math.cos(away - p.al - Math.PI / 2) < 0) { p.al += Math.PI; p.ps += Math.PI; } if (away !== undefined) { p.want = away; p.fear = 5; } else p.want = null; };
  function movePennies(dt) {
    for (const p of pennies) {
      p.pt += dt; const R = p.size, g = () => bed(p.x, p.z);
      if (p.mode === 'graze') { p.th += (0.045 + 0.018 * Math.sin(M.t * 0.9 + p.seed * 9) - p.th) * ease(3, dt); p.al += dt * 0.22 * Math.sin(M.t * 0.2 + p.seed * 7); const w = p.al + 2; const nx = p.x + Math.cos(w) * dt * 0.006, nz = p.z + Math.sin(w) * dt * 0.006; if (sandRoom(nx, nz) > 0.2) { p.x = nx; p.z = nz; } if (p.pt > p.for) wake(p); }
      else if (p.mode === 'rise') { // three rocks, each higher than the last, and over the edge
        const T = 3.6 / (p.quick || 1), u = cl(p.pt / T), a = [0.16, 0.42, 1]; const k = u * 3, i = Math.min(2, Math.floor(k)), f = k - i, hop = i < 2 ? Math.sin(f * Math.PI) * a[i] * 0.9 : f * f * (3 - 2 * f) * (Math.PI / 2); const was = p.th; p.th = Math.max(0.04, hop); { const m = R * (Math.cos(was) - Math.cos(p.th)); p.x += Math.cos(p.al) * m; p.z += Math.sin(p.al) * m; } /* it turns over the edge it stands on */ if (u >= 1) { p.mode = 'roll'; p.pt = 0; p.for = rnd(8, 19); p.head = p.al + Math.PI / 2; p.v = 0; p.lean = 0; } }
      else if (p.mode === 'roll') {
        p.fear = Math.max(0, (p.fear || 0) - dt); const slow = ss(0, 2.5, p.for - p.pt + (p.fear > 0 ? 3 : 0)), v = (0.42 + 0.16 * p.seed + (p.fear > 0 ? 0.5 : 0)) * slow; p.v += (v - p.v) * ease(0.9, dt);
        let turn = (noise3(M.t * 0.23, p.seed * 90, 3) - 0.5) * 2.6; const L = 0.75, look = (o) => sandRoom(p.x + Math.cos(p.head + o) * L, p.z + Math.sin(p.head + o) * L), mid = look(0); if (mid < 0.45) turn += (look(0.7) > look(-0.7) ? 1 : -1) * (0.5 - mid) * 7; for (const o of pennies) if (o !== p) { const e = hyp(o.x - p.x, o.z - p.z); if (e < 0.8) { const w = Math.atan2(p.z - o.z, p.x - o.x) - p.head; turn += Math.sign(Math.sin(w)) * (0.8 - e) * 4; } } for (const s of stilts) for (const f of s.feet) { const e = hyp(f.x - p.x, f.z - p.z); if (e < 0.55) turn += Math.sign(Math.sin(Math.atan2(p.z - f.z, p.x - f.x) - p.head)) * (0.55 - e) * 9; }
        if (p.want !== null && p.want !== undefined && p.fear > 0) turn += Math.sin(p.want - p.head) * 1.6;
        p.hv += (cl(turn, -1.9, 1.9) - p.hv) * ease(3, dt); p.head += p.hv * dt; const nx = p.x + Math.cos(p.head) * p.v * dt, nz = p.z + Math.sin(p.head) * p.v * dt; if (sandRoom(nx, nz) > 0.08) { p.x = nx; p.z = nz; } else p.v *= 0.9; p.lean += (cl(p.hv * p.v * 0.55, -0.33, 0.33) + 0.05 * Math.sin(M.t * 5.1 + p.seed * 9) * ss(0.3, 0.05, p.v) - p.lean) * ease(5, dt);
        p.al = p.head - Math.PI / 2; p.th = Math.PI / 2 + p.lean; p.ps -= (p.v / R) * dt; p.track = (p.track || 0) + p.v * dt; if (p.track > 0.2 && !sim.mute && world.sand) { p.track = 0; world.sand.push(p.x, p.z, Math.cos(p.head) * 0.04, Math.sin(p.head) * 0.04, 0.05, 0.007); }
        if (p.pt > p.for && !(p.fear > 0) && (p.pt > p.for + 25 || ![...pennies, ...cast.lookouts].some((o) => o !== p && hyp(o.x - p.x, o.z - p.z) < R + (o.species === 'penny' ? o.size + 0.06 : 0.2)))) { /* it looks for a free spot to lie down */ p.mode = 'settle'; p.pt = 0; p.th0 = p.th; p.for = rnd(3.2, 4.4); p.dir = rand() < 0.5 ? 1 : -1; p.roll0 = p.hv; }
      } else if (p.mode === 'settle') { // like a coin: it falls round and round, quicker and lower
        const u = cl(p.pt / p.for), w = mix(1.6, 13, u ** 2.2) * ss(0, 0.12, u); p.th = Math.max(0.045, Math.PI / 2 * (1 - u) ** 0.62 * (1 - 0.35 * ss(0, 0.3, u))); if (u < 0.1) p.th = mix(p.th0, p.th, u / 0.1); p.al += p.dir * w * dt; p.ps -= p.dir * w * Math.cos(p.th) * dt; p.v *= Math.exp(-dt * 3); const nx = p.x + Math.cos(p.head) * p.v * dt, nz = p.z + Math.sin(p.head) * p.v * dt; if (sandRoom(nx, nz) > 0.08) { p.x = nx; p.z = nz; } if (u >= 1) { p.mode = 'graze'; p.pt = 0; p.for = rnd(16, 55); } }
      p.state = p.mode; const n = [Math.sin(p.th) * Math.cos(p.al), Math.cos(p.th), Math.sin(p.th) * Math.sin(p.al)], e1 = [-Math.sin(p.al), 0, Math.cos(p.al)], e2 = cross(n, e1), c = Math.cos(p.ps), s = Math.sin(p.ps), X = [0, 1, 2].map((i) => e1[i] * c + e2[i] * s); p.q = qnorm(basis(X, n, cross(X, n)));
      { // it lies on the sand as the ground slopes there, and no part of its rim is under it
        const flat = Math.cos(p.th) ** 2, sx = (bed(p.x - R, p.z) - bed(p.x + R, p.z)) / (2 * R), sz = (bed(p.x, p.z - R) - bed(p.x, p.z + R)) / (2 * R); p.sl = [mix(p.sl?.[0] ?? sx, sx, ease(5, dt)), mix(p.sl?.[1] ?? sz, sz, ease(5, dt))]; const N = unit([n[0] + p.sl[0] * flat, n[1], n[2] + p.sl[1] * flat]), Q = unit(cross(N, X)), W = cross(Q, N); p.q = qnorm(basis(W, N, cross(W, N)));
        let up = -9; for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, o = [0, 1, 2].map((i) => (W[i] * Math.cos(a) + Q[i] * Math.sin(a)) * R); up = Math.max(up, bed(p.x + o[0], p.z + o[2]) - o[1]); } p.gy = p.gy === undefined ? up : p.gy + (up - p.gy) * ease(14, dt); p.y = p.gy + 0.085 * R * flat;
        if (p.mode === 'graze' && p.pt < dt * 1.5 && !sim.mute && world.sand) for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; world.sand.fill(p.x + Math.cos(a) * R * 1.22, p.z + Math.sin(a) * R * 1.22, 0.07, 0.007); } // where it came to rest a low wall of sand is pushed up round it
      }
    }
  }

  // ---------------------------------------------------------------- stilts
  const STI = [[1.4, 1.9, 0.98], [6.9, 0.4, 0.74], [-9.6, 2.7, 0.6]], stBase = rig.alloc(STI.length), stilts = STI.map(([x, z, s], i) => { const a = add('stilt', 'Stilt', `Stilt ${i + 1}`, s, stBase, i, { x, z, len: s * 2, yaw: rand() * TAU, open: 0, dir: rand() * TAU, v: 0, high: 1.9 * s, vx: 0, vz: 0, sx: 0, sz: 0, mode: 'walk', pt: 0, for: rnd(8, 20), drop: [0, 0, 0, 0, 0], last: -1 }); a.feet = [...Array(5)].map((_, k) => { const h = home(a, k, 0, 0); return { x: h[0], z: h[1], y: bed(h[0], h[1]), t: -1 }; }); a.cx = x; a.cz = z; a.y = bed(x, z) + a.high; a.arms = [...Array(5)].map((_, k) => ({ t: rand() * 8, how: 0, goal: null, k: 0 })); return a; });
  function home(a, k, lx, lz) { const w = a.yaw + (k / 5) * TAU, r = a.size * (1.02 + 0.09 * Math.sin(k * 2.4 + a.seed * 9)); return [a.x + lx + Math.cos(w) * r, a.z + lz + Math.sin(w) * r]; }
  const cushions = (world.pads ?? []).map(([x, z, r]) => [x, z, r * 0.46 + 0.06]);
  // How far it is from here to the next hard plant that a walker of this height could not step over: a map each, worked out once.
  const clear = stilts.map((a) => { const N = 121, H = 46, m = new Float32Array(N * H).fill(2.4), top = a.size * 2.15; for (const [x, y, z, r, low] of [...(world.tallAt ?? []), ...(world.strapAt ?? []).map((p) => [...p, 0.35])]) { const h = y - bed(x, z); if (h < a.size * (low ?? 0.8) || h > top) continue; const w = r + 0.03; for (let j = Math.max(0, Math.floor((z + 2.1) * 5)), e = Math.min(H, Math.ceil((z + 6.9) * 5)); j < e; j++) for (let i = Math.max(0, Math.floor((x + 9.6) * 5)), f = Math.min(N, Math.ceil((x + 14.4) * 5)); i < f; i++) { const d = hyp(i / 5 - 12 - x, j / 5 - 4.5 - z) - w; if (d < m[j * N + i]) m[j * N + i] = d; } } return m; });
  const plantRoom = (a, x, z) => { const m = clear[a.slot - stBase], u = cl((x + 12) * 5, 0, 119.99), v = cl((z + 4.5) * 5, 0, 44.99), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * 121 + i; return mix(mix(m[k], m[k + 1], f), mix(m[k + 121], m[k + 122], f), g); };
  const walkRoom = (a, x, z) => Math.min(horn(x, bed(x, z) + a.size * 0.5, z), horn(x, bed(x, z) + a.size * 1.5, z) + a.size * 0.25, 11.75 - Math.abs(x), 4.25 - Math.abs(z), ...nest.map((n) => hyp(n[0] - x, n[1] - z) - n[2] * 0.6 + a.size * 0.4), ...stilts.filter((o) => o !== a).map((o) => hyp(o.x - x, o.z - z) - o.size * 1.25), plantRoom(a, x, z) + a.size * 0.2) - a.size * 1.12;
  for (const a of stilts) { let best = null, top = -9; for (let x = -10.6; x < 10.7; x += 0.3) for (let z = -3.6; z < 3.7; z += 0.3) { const q = Math.min(0.4, walkRoom(a, x, z)) - hyp(x - a.x, z - a.z) * 0.06; if (q > top) { top = q; best = [x, z]; } } a.x = a.cx = best[0]; a.z = a.cz = best[1]; a.feet.forEach((f, k) => { const h = home(a, k, 0, 0); f.x = h[0]; f.z = h[1]; f.y = bed(h[0], h[1]); }); a.y = bed(a.x, a.z) + a.high; } // each starts where there is room for it
  world.walkRoom = (i, x, z) => walkRoom(stilts[i], x, z);
  function moveStilts(dt) {
    for (const a of stilts) {
      a.pt += dt; let v = 0, open = 0, high = 1.9 * a.size; const drop = [0, 0, 0, 0, 0], night = M.day < 0.12;
      if (a.mode === 'walk') { v = (0.1 + 0.03 * a.seed) * (night ? 0.4 : 1) * (0.88 + 0.12 * Math.sin(a.pt * 0.5)); if (a.pt > a.for) { const c = pennies.filter((p) => p.mode === 'graze' && hyp(p.x - a.x, p.z - a.z) < a.size * 2.6 && walkRoom(a, p.x, p.z) > -0.02)[0]; a.pt = 0; if (c && rand() < 0.6 && !night) { a.mode = 'over'; a.prey = c; c.for = Math.max(c.for, c.pt + 30); a.for = 26; } else { a.mode = rand() < 0.6 ? 'graze' : 'rest'; a.for = rnd(12, 24); a.which = (rand() * 5) | 0; } } }
      else if (a.mode === 'graze') { const u = ss(0, 5, a.pt) * ss(a.for, a.for - 5, a.pt); drop[a.which] = u * (0.84 + 0.05 * Math.sin(M.t * 1.7)); high *= 1 - 0.1 * u; a.crumb = (a.crumb ?? 6) - dt; if (u > 0.95 && a.crumb < 0) { a.crumb = rnd(3, 6); const p = a.feet[a.which], q = a.feet[(a.which + 1) % 5]; loose((p.x + q.x) / 2, bed(p.x, p.z) + 0.3, (p.z + q.z) / 2, 2, 0.12, [rnd(-0.5, 0.5), rnd(-0.4, 0.4)]); } if (a.pt > a.for) { a.mode = 'walk'; a.pt = 0; a.for = rnd(12, 30); a.dir += rnd(-1.5, 1.5); } }
      else if (a.mode === 'rest') { high *= 0.985 + 0.015 * Math.sin(M.t * 0.8); if (a.pt > a.for) { a.mode = 'walk'; a.pt = 0; a.for = rnd(12, 30); a.dir += rnd(-2, 2); } }
      else if (a.mode === 'over') { const e = hyp(a.prey.x - a.x, a.prey.z - a.z); a.dir = Math.atan2(a.prey.z - a.z, a.prey.x - a.x); v = e > 0.08 ? 0.15 : 0; if (e < 0.12) { a.mode = 'cage'; a.pt = 0; M.highlight(() => [a.x, a.y * 0.6, a.z], a.size * 1.6, 'A stilt lowers itself over a penny', 0.8, 14); } if (a.pt > a.for) { a.mode = 'walk'; a.pt = 0; } }
      else if (a.mode === 'cage') { const u = ss(0, 4, a.pt) * ss(12, 8, a.pt); high *= 1 - 0.5 * u; if (a.pt > 5 && !a.told) { a.told = true; wake(a.prey, rand() * TAU); say(a); } if (a.pt > 12) { a.told = false; a.mode = 'walk'; a.pt = 0; a.for = rnd(14, 30); } }
      else if (a.mode === 'flat') { open = ss(0, 1.1, a.pt) * ss(a.for, a.for - 6, a.pt); high = mix(high, 0.25 * a.size, open); if (a.pt > a.for) { a.mode = 'walk'; a.pt = 0; a.for = rnd(10, 20); } }
      a.state = a.mode; a.drop = a.drop.map((o, i) => o + (drop[i] - o) * ease(2, dt)); a.open += (open - a.open) * ease(3.5, dt);
      // It goes where it likes, without turning: any side is its front.
      if (v) { a.dir += (noise3(M.t * 0.05, a.seed * 70, 2) - 0.5) * 1.2 * dt; const lx = Math.cos(a.dir) * 0.4, lz = Math.sin(a.dir) * 0.4; if (a.mode === 'walk' && walkRoom(a, a.x + lx, a.z + lz) < 0) { let best = a.dir, top = -9; for (let i = 0; i < 12; i++) { const w = a.dir + (i / 12) * TAU, r = walkRoom(a, a.x + Math.cos(w) * 0.5, a.z + Math.sin(w) * 0.5) - Math.abs(Math.sin((w - a.dir) / 2)) * 0.12; if (r > top) { top = r; best = w; } } a.dir = best; v *= 0.3; } }
      const lagging = Math.max(...a.feet.map((f, i) => { const h = home(a, i, 0, 0); return f.t < 0 ? hyp(h[0] - f.x, h[1] - f.z) : 0; })) / a.size; a.wait = mix(a.wait ?? 1, 1 - 0.9 * ss(0.5, 0.75, lagging), ease(2, dt)); const k = ease(0.8, dt), wx = Math.cos(a.dir) * v, wz = Math.sin(a.dir) * v; a.vx += (wx - a.vx) * k; a.vz += (wz - a.vz) * k; const wait = a.wait * (1 + 0.1 * Math.sin((a.ph || 0) * TAU * 5)); a.x += a.vx * dt * wait; a.z += a.vz * dt * wait; const wr = walkRoom(a, a.x, a.z); if (wr < -0.06) { const e = 0.12, gx = walkRoom(a, a.x + e, a.z) - walkRoom(a, a.x - e, a.z), gz = walkRoom(a, a.x, a.z + e) - walkRoom(a, a.x, a.z - e), l = hyp(gx, gz) || 1; a.x += (gx / l) * 0.06 * dt; a.z += (gz / l) * 0.06 * dt; }
      // The steps run through the five feet as a wave, each foot two places on from the last, so that it always stands on at least three that lie apart. The next lifts before the last is quite down: it flows, and never plods.
      const go = hyp(a.vx, a.vz) * a.wait, stride = 0.52 * a.size, T = cl((stride / Math.max(go, 0.02)) * 0.34, 0.95, 1.9), ph = a.ph ??= rand(); a.ph += (go / stride) * dt; if (go > 0.012) a.yaw += (noise3(M.t * 0.07, a.seed * 40, 8) - 0.5) * 0.16 * dt; let air = a.feet.filter((f) => f.t >= 0).length;
      const lift = (i) => { const f = a.feet[i]; f.t = 0; f.T = T * (0.9 + 0.25 * rand()); f.from = [f.x, f.y, f.z]; f.to = null; air++; };
      a.feet.forEach((f, i) => { const u = ph + i * 0.4, w = a.ph + i * 0.4; if (f.t < 0 && air < 2 && a.open < 0.3 && Math.floor(w) > Math.floor(u)) { const h = home(a, i, 0, 0); if (hyp(h[0] - f.x, h[1] - f.z) > 0.08 * a.size) lift(i); } });
      if (!air && a.open < 0.3) { let far = a.size * (go > 0.02 ? 0.5 : 0.26), w = -1; a.feet.forEach((f, i) => { const h = home(a, i, 0, 0), e = hyp(h[0] - f.x, h[1] - f.z); if (e > far) { far = e; w = i; } }); if (w >= 0) lift(w); }
      a.feet.forEach((f, i) => { if (f.t < 0) { f.y = bed(f.x, f.z); return; } f.t += dt / f.T; const u = Math.min(1, f.t);
        if (!f.to || u < 0.5) { const left = (1 - u) * f.T + stride / Math.max(go, 0.03) * 0.3, h = home(a, i, a.vx * a.wait * Math.min(left, 5), a.vz * a.wait * Math.min(left, 5)); let hx = cl(h[0], -11.7, 11.7), hz = cl(h[1], -4.3, 4.3); for (let j = 0; j < 4 && horn(hx, bed(hx, hz) + 0.2, hz) < 0.1; j++) { hx = mix(hx, a.x, 0.18); hz = mix(hz, a.z, 0.18); }
          for (const [ox, oz, r] of [...pennies.map((p) => [p.x, p.z, p.size + 0.12]), ...cushions, ...(cast.shingles ?? []).map((p) => [p.x, p.z, p.size * 0.6 + 0.08])]) { const e = hyp(hx - ox, hz - oz); if (e < r && e > 1e-3) { hx = ox + ((hx - ox) / e) * r; hz = oz + ((hz - oz) / e) * r; } }
          for (let j = 0; j < 3; j++) { const y = bed(hx, hz), h = stems(hx, y + 0.25 * a.size, hz), g = 0.09 + 0.05 * a.size; if (h < g) { const n = slope(stems, hx, y + 0.25 * a.size, hz), l = hyp(n[0], n[2]) || 1; hx += (n[0] / l) * (g - h + 0.02); hz += (n[2] / l) * (g - h + 0.02); } } // the foot finds a place between the plants
          { const q = hyp(hx - a.cx, hz - a.cz), m = 1.32 * a.size; if (q > m) { hx = a.cx + ((hx - a.cx) / q) * m; hz = a.cz + ((hz - a.cz) / q) * m; } }
          f.to = f.to ? [mix(f.to[0], hx, ease(8, dt)), mix(f.to[1], hz, ease(8, dt))] : [hx, hz]; let top = 0; for (let q = 1; q < 6; q++) { const x = mix(f.from[0], f.to[0], q / 6), z = mix(f.from[2], f.to[1], q / 6); for (const [ox, oz, r] of cushions) if (hyp(x - ox, z - oz) < r) top = Math.max(top, r * 0.62); } f.rise = mix(f.rise ?? 0, 0.17 * a.size * (0.85 + 0.3 * a.seed) + top, u < 0.02 ? 1 : ease(6, dt)); }
        // It peels off, is drawn up and carried over, slows down above the ground, feels for it, and only then takes weight.
        const e = ss(0.1, 0.84, u), gy = bed(f.to[0], f.to[1]), arc = ss(0, 0.36, u) * (1 - ss(0.5, 0.9, u) * 0.88 - ss(0.9, 1, u) * 0.12), feelAt = 0.02 * a.size * Math.sin(u * 19) * ss(0.72, 0.82, u) * ss(1, 0.9, u); f.x = mix(f.from[0], f.to[0], e) + feelAt; f.z = mix(f.from[2], f.to[1], e) + feelAt * 0.6; f.y = Math.max(mix(f.from[1], gy, e), 0) + arc * f.rise;
        if (f.t >= 1) { f.t = -1; f.x = f.to[0]; f.z = f.to[1]; f.y = gy; if (!sim.mute && world.sand && glade(f.x, f.z) < 0.05) world.sand.dig(f.x, f.z, 0.1, 0.018); for (const b of breathers) if (hyp(b.x - f.x, b.z - f.z) < 0.9 && b.phase !== 'shut') shut(b, 9); for (const p of pennies) if (hyp(p.x - f.x, p.z - f.z) < 0.55 && a.prey !== p) wake(p, Math.atan2(p.z - f.z, p.x - f.x)); } });
      // The shell is carried over whatever stands, level and unhurried, as if it hung in the water; it leans away from the foot that is up.
      const mx = a.feet.reduce((s, f) => s + f.x, 0) / 5, mz = a.feet.reduce((s, f) => s + f.z, 0) / 5, gy = a.feet.reduce((s, f) => s + bed(f.x, f.z), 0) / 5; let tx = mix(a.x, mx, 0.35), tz = mix(a.z, mz, 0.35), eased = 0; for (const f of a.feet) if (f.t >= 0) { const u = Math.sin(Math.PI * cl(f.t)) ** 2; tx -= (f.x - mx) * 0.07 * u; tz -= (f.z - mz) * 0.07 * u; eased += u; }
      a.sx += ((tx - a.cx) * 5 - a.sx * 4.2) * dt; a.sz += ((tz - a.cz) * 5 - a.sz * 4.2) * dt; a.cx += a.sx * dt; a.cz += a.sz * dt; a.high += (high - a.high) * ease(1.1, dt); const y = gy + a.high - 0.016 * a.size * eased + 0.012 * Math.sin(M.t * 1.1 + a.seed * 9); a.y = a.y === undefined ? y : a.y + (y - a.y) * ease(1.8, dt);
    }
  }
  /** Five feelers hang from under the shell. They pat about, find something, hold it, and carry it up to the mouth. */
  function moveArms(dt) {
    for (const a of stilts) a.arms.forEach((m, k) => {
      const w = a.yaw + ((k + 0.5) / 5) * TAU + 0.3 * Math.sin(k * 3), S = a.size, c = Math.cos(w), s = Math.sin(w), root = [a.cx + c * S * 0.2, a.y - S * 0.13, a.cz + s * S * 0.2], gy = bed(a.cx, a.cz); m.t -= dt; const busy = a.open > 0.1 || a.mode === 'flat';
      if (m.t < 0) { if (busy) { m.k = 0; m.t = 3; } else if (m.k === 0) { const r = S * rnd(0.35, 0.85), q = w + rnd(-0.5, 0.5); m.k = 1; m.t = rnd(2.5, 4.5); m.goal = [a.cx + Math.cos(q) * r, 0, a.cz + Math.sin(q) * r]; m.goal[1] = bed(m.goal[0], m.goal[2]) + rnd(0.12, 0.5) * S; } else if (m.k === 1) { m.k = 2; m.t = rnd(2.2, 3.2); } else { m.k = 0; m.t = a.mode === 'graze' || a.mode === 'rest' ? rnd(0.5, 3) : rnd(4, 14); } }
      if (m.k === 2) m.goal = [a.cx, a.y - S * 0.2, a.cz]; m.how += ((m.k && !busy ? 1 : 0) - m.how) * ease(m.k === 2 ? 1.6 : 2.4, dt); const g = m.goal && [m.goal[0] + 0.03 * Math.sin(M.t * 3.1 + k), m.goal[1] + 0.02 * Math.sin(M.t * 4.3 + k * 2), m.goal[2]], e = 1 - a.open;
      cloth.feeler((a.slot - stBase) * 5 + k, dt, root, unit([c * 0.8, -0.55 * e - 0.02, s * 0.8]), S * (1.05 + 0.25 * Math.sin(k * 2.3 + a.seed * 9)) * (1 - 0.35 * a.open), g, m.how, M.t + a.seed * 50); const n = cloth.feelAt + ((a.slot - stBase) * 5 + k) * 9 + 1; for (let i = 0; i < 8; i++) { const o = (n + i) * 4, f = bed(cloth.data[o], cloth.data[o + 2]) + 0.03; if (cloth.data[o + 1] < f) cloth.data[o + 1] = f; } void gy;
    });
  }
  // Everything loose follows last: the fringes of the rings, and the gate's veil, which gives way to whoever is inside it.
  const keep = (p) => { const f = bed(p[0], p[2]) + 1.55; if (p[1] < f) p[1] += (f - p[1]) * 0.12; const h = horn(p[0], p[1], p[2]); if (h < 0.12) { const n = slope(horn, p[0], p[1], p[2]); for (let i = 0; i < 3; i++) p[i] += n[i] * (0.12 - h); } p[2] = cl(p[2], -4.3, 4.3); if (p[1] > WATER_Y - 0.08) p[1] = WATER_Y - 0.08; };
  function hang(dt) {
    for (const t of trains) for (const r of t.rings) cloth.frill(r.slot - thBase, dt, r);
    const g = gate, t = M.t, near = []; for (const c of trains) for (const r of c.rings) if (gap([r.x, r.y, r.z], [g.x, g.y, g.z]) < 4) near.push([r.x, r.y, r.z, r.size * r.w * 1.32 + 0.05]);
    const mid = (k) => { const m = 1 - k; return [0, 1, 2].map((i) => m * m * m * [g.x, g.y, g.z][i] + 3 * k * m * m * g.tail[0][i] + 3 * k * k * m * g.tail[1][i] + k * k * k * g.tail[2][i]); };
    cloth.veil(0, dt, { X: turned(g.q, [1, 0, 0]), Y: turned(g.q, [0, 1, 0]), S: g.size, wide: g.wide, uneven: (x) => Math.sin(x * 2 + 1.1 + t * 0.21) * 0.055 + Math.sin(x * 3 - t * 0.17) * 0.035 + 1, mid, gather: g.gather, t }, near, keep);
  }
  const flatten = (a) => { if (a.mode !== 'flat') { a.mode = 'flat'; a.pt = 0; a.for = rnd(15, 22); if (!sim.mute && world.sand) for (const f of a.feet) if (glade(f.x, f.z) < 0.05) world.sand.dig(f.x, f.z, 0.12, 0.02); } else if (a.pt > a.for - 6) a.pt = 1.2; };

  // ---------------------------------------------------------------- food, talk, the day
  const GR = 96, grBase = rig.alloc(GR), grains = [...Array(GR)].map((_, i) => ({ slot: grBase + i, live: false, x: 0, y: 0, z: 0, s: 0 })); let feeds = 0;
  function moveGrains(dt) {
    for (let i = foods.length - 1; i >= 0; i--) if (!foods[i].live) foods.splice(i, 1);
    for (const g of grains) if (g.live) {
      g.age += dt; if (g.by) { const r = g.by, e = g.ph === undefined ? [0, 0, 0] : turned(r.q, [Math.cos(g.ph) * r.w * r.size * 0.95, Math.sin(g.ph) * r.w * r.size * 0.95, 0]); g.in = (g.in || 0) + dt; const k = ease(3.2, dt); g.x += (r.x + e[0] - g.x) * k; g.y += (r.y + e[1] - g.y) * k; g.z += (r.z + e[2] - g.z) * k; if (g.in > 0.9) g.s -= dt * 0.03; if (g.s < 0.006) { g.live = false; if (g.ph !== undefined) { r.fed = 1; r.fedP = g.ph; } } continue; } // drawn in through the skin; then it can be seen going round
      if (g.drift) { const t = M.t, up = g.y > WATER_Y - 0.5 ? -0.05 : 0.035 * Math.sin(t * 0.23 + g.seed * 5) + 0.012; const room = wetRoom(g.x, g.y, g.z); g.vx = mix(g.vx, 0.09 * g.way[0] + 0.05 * Math.sin(t * 0.4 + g.y * 1.3 + g.seed * 2), ease(0.8, dt)); g.vz = mix(g.vz, 0.09 * g.way[1] + 0.05 * Math.cos(t * 0.33 + g.x * 1.1 + g.seed * 2), ease(0.8, dt)); g.vy = mix(g.vy, up, ease(0.8, dt)); if (room < 0.25) { const n = slope(wetRoom, g.x, g.y, g.z), f = (0.25 - room) * 1.5; g.vx += n[0] * f; g.vy += n[1] * f; g.vz += n[2] * f; } g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; if (g.age > g.life) { g.s -= dt * 0.006; if (g.s < 0.003) g.live = false; } else g.s = Math.min(g.full, g.s + dt * 0.02); continue; }
      if (g.y > WATER_Y) { g.vy -= 5 * dt; g.y += g.vy * dt; if (g.y <= WATER_Y) { g.vy = -0.16; ripple(g.x, g.z, 0.14, 0.03); } } else { g.vy += (-0.2 - g.vy) * ease(3, dt); const f = bed(g.x, g.z) + g.s; if (g.y > f) { g.y = Math.max(f, g.y + g.vy * dt); g.x += 0.05 * Math.sin(g.age * 1.7 + g.seed * 9) * dt; g.z += 0.05 * Math.cos(g.age * 1.4 + g.seed * 7) * dt; } else { for (const p of pennies) if (hyp(p.x - g.x, p.z - g.z) < p.size + 0.05) g.by = p; if (g.age > 70) g.s -= dt * 0.01; if (g.s <= 0.002) g.live = false; } }
    }
  }
  /** Something loose that floats: spores the harps let go, crumbs from a stilt's meal. Threaders come and sieve them out. */
  const loose = (x, y, z, n, wide, way) => { for (const g of grains) { if (n <= 0) return; if (g.live) continue; n--; Object.assign(g, { live: true, by: null, ph: undefined, in: 0, drift: true, way, x: cl(x + rnd(-wide, wide), -11.4, 11.4), y: y + rnd(-wide, wide), z: cl(z + rnd(-wide, wide) * 0.7, -4.1, 4.1), vx: 0, vy: 0.05, vz: 0, s: 0.004, full: rnd(0.013, 0.026), age: 0, life: rnd(45, 80), seed: rand() }); foods.push(g); } };
  const ripe = [[-10.0, -2.4, 2.2], [-4.9, -2.7, 2.0], [6.0, -2.7, 2.2], [10.4, 1.5, 1.7], [-9.0, 1.2, 1.5], [2.9, -3.3, 1.8]]; let bloom = 118;
  function moveBlooms() { if (M.t < bloom || M.day < 0.15) return; bloom = M.t + rnd(34, 62); const [x, z, h] = pick(ripe), y = bed(x, z) + h, l = hyp(x, z) || 1; loose(x, y, z, 11, 0.42, [-x / l, -z / l * 0.6]); M.log('A harp lets its spores go'); M.highlight(() => [x * 0.93, y + 0.3, z * 0.8], 1.6, 'A harp lets its spores go', 0.7, 16); }
  let talk = 12, slow = 0, lastDay = 1; const talkers = agents.slice();
  const bodies = [], cast = {}; // bodies: whoever swims goes round these
  function gather() { bodies.length = 0; for (const a of stilts) { for (const f of a.feet) { const mx = mix(f.x, a.cx, 0.12), my = mix(f.y, a.y, 0.55), mz = mix(f.z, a.cz, 0.12); bodies.push([f.x, f.y, f.z, mx, my, mz, 0.12, a], [mx, my, mz, mix(f.x, a.cx, 0.6), a.y, mix(f.z, a.cz, 0.6), 0.12, a]); } bodies.push([a.cx - 0.2 * a.size, a.y + 0.08 * a.size, a.cz, a.cx + 0.2 * a.size, a.y + 0.08 * a.size, a.cz, 0.5 * a.size, a]); } let q = [gate.x, gate.y, gate.z]; for (const p of gate.tail) { bodies.push([...q, ...p, 0.95, gate]); q = p; } for (const t of trains) for (let i = 0; i < t.rings.length; i += 2) { const r = t.rings[i]; bodies.push([r.x, r.y, r.z, r.x + 0.001, r.y, r.z, r.size, t]); } cast.gather?.(); }
  /** Swimmers and walkers leave light behind them in the grass. */
  function glint(dt) { for (const t of trains) for (const r of t.rings) if (r.y < bed(r.x, r.z) + 1.3) brushed.add(r.x, r.y, r.z, r.size + 0.15, dt * 0.8); for (const a of stilts) for (const f of a.feet) if (f.t > 0.85 || f.t >= 0 && f.t < 0.2) brushed.add(f.x, f.y + 0.3, f.z, 0.45, dt * 3.5); for (const p of pennies) if (p.mode === 'roll') brushed.add(p.x, p.y, p.z, 0.3, dt * 1.5); if (!sim.mute) brushed.step(dt); }
  function step(dt) {
    M.t += dt; gather(); M.day = sim.day ?? world.lights.daylight; M.hour = sim.hour ?? world.lights.hour;
    if ((slow += dt) > 0.4) { slow = 0; for (const t of trains) t.think(); }
    for (const t of trains) t.step(dt); moveGate(dt); moveBreathers(dt); moveMoorings(dt); movePennies(dt); moveStilts(dt); cast.step(dt); moveBlooms(); moveGrains(dt); moveArms(dt); hang(dt); glint(dt);
    // They speak when the light goes: a green line runs round one of them, and a little later round a neighbour.
    if (M.day < 0.45 && (talk -= dt) < 0) { talk = rnd(9, 24); const a = pick(talkers), b = talkers.filter((o) => o !== a && gap([o.x, o.y, o.z], [a.x, a.y, a.z]) < 3).sort((p, q) => gap([p.x, p.y, p.z], [a.x, a.y, a.z]) - gap([q.x, q.y, q.z], [a.x, a.y, a.z])); say(a); if (b.length) { const w = b[Math.min(b.length - 1, (rand() * 4) | 0)]; w.answer = 1.2 + rand() * 2.2; } }
    for (const a of agents) { if (a.answer > 0 && (a.answer -= dt) <= 0) say(a); if (a.say >= 0) { a.say += dt / 3; if (a.say > 1) a.say = -1; } if (!Number.isFinite(a.x + a.y + a.z + a.q[0])) { console.error('life: lost', a.name, a.state); a.x = a.good?.[0] ?? 0; a.y = a.good?.[1] ?? 3; a.z = a.good?.[2] ?? 0; a.q = [0, 0, 0, 1]; } else a.good = [a.x, a.y, a.z]; }
    lastDay = M.day;
  }
  function write() {
    const w = (slot, k, a, b, c, e) => { const i = (slot * 7 + k) * 4; d[i] = a; d[i + 1] = b; d[i + 2] = c; d[i + 3] = e; }, main = (a, size = a.size) => { w(a.slot, 0, a.x, a.y, a.z, size); w(a.slot, 1, ...a.q); };
    for (const t of trains) for (const r of t.rings) { main(r); w(r.slot, 2, r.w, r.roll, r.wob, r.wobP); w(r.slot, 3, r.say, r.gloss, r.age, r.seed); w(r.slot, 4, r.fedP || 0, ss(0, 0.12, r.fed || 0), r.grab || 0, 0); }
    main(gate); w(gate.slot, 2, gate.wide, M.t, gate.rip, gate.ripA); w(gate.slot, 3, ...gate.tail[0], gate.seed); w(gate.slot, 4, ...gate.tail[1], gate.say); w(gate.slot, 5, ...gate.tail[2], gate.gather);
    for (const b of breathers) { main(b); w(b.slot, 2, b.open, b.swell, M.t, b.seed); w(b.slot, 3, b.say, 0, 0, 0); }
    for (const g of gas) { w(g.slot, 0, g.x, g.y, g.z, g.live ? g.R : 0); w(g.slot, 1, 0, 0, 0, 1); w(g.slot, 2, g.r, g.wob || 0, M.t + g.seed * 9, g.a); }
    for (const m of moorings) { main(m); w(m.slot, 2, ...m.mid, m.fill); w(m.slot, 3, ...m.end, M.t); w(m.slot, 4, m.say, m.gulp, 0, m.seed); }
    for (const p of pennies) { main(p); w(p.slot, 2, p.say, 0, 0, p.seed); }
    for (const a of stilts) { w(a.slot, 0, a.cx, a.y, a.cz, a.size); w(a.slot, 1, a.open, a.yaw, a.say, a.seed); a.feet.forEach((f, i) => w(a.slot, 2 + i, f.x, f.y, f.z, a.drop[i])); }
    for (const g of grains) { w(g.slot, 0, g.x, g.y, g.z, g.live ? g.s : 0); w(g.slot, 1, g.drift ? 1 : 0, g.seed || 0, 0, 0); }
    cast.write(w, main); cloth.end();
  }
  for (let i = 0; i < TRAINS; i++) trains.push(new Train(i));
  for (const a of stilts) a.talks = true;

  // ---------------------------------------------------------------- draw
  Object.assign(cast, buildCast({ world, rig, cloth, M, sim, add, horn, stems, wetRoom, sandRoom, slope, bed, glade, rand, rnd, basis, foods, bodies, freeSand, trail: brushed.add, others: { stilts, pennies, trains, gate } }));
  rig.draw({ name: 'threaders', geometry: B.threaderGeo(), base: thBase, count: TRAINS * PER, pose: B.threaderPose(cloth), surface: B.threaderSurface(rig, thBase), order: 2, organs: true, slow: true });
  for (const side of [0, 1, 2]) rig.draw({ name: ['gate', 'gate far wall', 'gate near wall'][side], geometry: B.gateGeo(side > 0), base: gate.slot, count: 1, pose: B.gatePose(cloth), surface: B.gateSurface(rig, gate.slot, side), order: 3 + side * 0.1, slow: true, shadow: !side });
  rig.draw({ name: 'stilts', geometry: B.stiltGeo(), base: stBase, count: STI.length, pose: B.stiltPose(cloth), surface: B.stiltSurface(rig, stBase) });
  rig.draw({ name: 'pennies', geometry: B.pennyGeo(), base: peBase, count: PEN, pose: B.pennyPose, surface: B.pennySurface(rig, peBase) });
  rig.draw({ name: 'moorings', geometry: B.mooringGeo(), base: moBase, count: MOOR.length, where: 'both', pose: B.mooringPose(cloth), surface: B.mooringSurface(rig, moBase), order: 3, shadow: false, slow: true });
  rig.draw({ name: 'breathers', geometry: B.breatherGeo(), base: brBase, count: nest.length, pose: B.breatherPose, surface: B.breatherSurface(rig, brBase) });
  rig.draw({ name: 'gas rings', geometry: B.gasGeo(), base: gasBase, count: GAS, pose: B.gasPose, surface: B.gasSurface(rig, gasBase), order: 4, shadow: false });
  rig.draw({ name: 'grains', geometry: B.grainGeo(), base: grBase, count: GR, where: 'both', pose: B.grainPose, surface: B.grainSurface(rig, grBase), mirror: false });

  // ---------------------------------------------------------------- every frame
  /** Whoever stands or lies on the sand shades it there: dark right under a foot, soft under a shell high above. */
  function ground() {
    contact.begin(); for (const a of stilts) { contact.add(a.cx, a.cz, a.size * 1.05, 0.3); for (const f of a.feet) { const h = Math.max(0, f.y - bed(f.x, f.z)); contact.add(f.x, f.z, 0.4 + h * 0.5, 0.8 * Math.exp(-h * 5)); contact.add(f.x, f.z, 0.24 + h * 0.3, Math.exp(-h * 9)); } }
    for (const p of pennies) { const c = Math.cos(p.th) ** 2; contact.add(p.x, p.z, p.size * (0.5 + 0.85 * c) + 0.05, 0.5); } for (const a of cast.shingles) contact.add(a.x, a.z, a.size * 0.95, 0.75); contact.end();
  }
  const touching = [];
  function touch(c) { // what gives way: plants before whoever swims, walks or rolls
    touching.length = 0; const put = (a, x, y, z, r, vx, vy, vz, ax = 0, ay = 0, az = 0) => y - r < bed(x, z) + 2.2 && touching.push({ x, y, z, r, vx, vy, vz, ax, ay, az, d: (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2 });
    for (const t of trains) for (const r of t.rings) put(r, r.x, r.y, r.z, r.size * 0.7, r.vx, r.vy, r.vz); for (const a of stilts) a.feet.forEach((f) => { put(a, f.x, f.y + 0.12, f.z, 0.1, 0, 0, 0); put(a, mix(f.x, a.cx, 0.1), f.y + a.size * 0.6, mix(f.z, a.cz, 0.1), 0.07, a.vx, 0, a.vz); }); put(gate, gate.x, gate.y, gate.z, 0.5, gate.vx, gate.vy, gate.vz); for (const p of pennies) put(p, p.x, p.y, p.z, p.size * 0.5, 0, 0, 0); cast.touch((a, x, y, z, r, vx, vy, vz, near = 1, ax, ay, az) => { if (put(a, x, y, z, r, vx, vy, vz, ax, ay, az)) touching[touching.length - 1].d *= near; });
    touching.sort((p, q) => p.d - q.d); world.touch.set(touching);
  }
  const P0 = (c) => [c.x, c.y, c.z]; let cpu = 0, paused = false;
  world.onUpdate((dt0, camera) => { const dt = cl(dt0 || 0, 0, 0.05); if (paused || dt <= 0) { rig.settle(); cloth.begin(); cloth.end(); return; } const t0 = performance.now(); M.viewer = P0(camera.position); rig.begin(); cloth.begin(); step(dt); if (world.touch) touch(camera.position); ground(); write(); rig.end(camera); cpu += (performance.now() - t0 - cpu) * 0.03; });

  let shown = null, shownT = -99;
  const life = world.life = {
    agents, M, sim, step, rig, trains, gate, gas, stilts, pennies, moorings, breathers, grains, cast,
    feed(x, z) { if (++feeds) for (let i = 0, n = 0; i < GR && n < 9; i++) if (!grains[i].live) { const g = grains[i]; Object.assign(g, { live: true, drift: false, ph: undefined, in: 0, by: null, x: cl(x + rnd(-0.5, 0.5), -11.6, 11.6), z: cl(z + rnd(-0.4, 0.4), -4.2, 4.2), y: WATER_Y + 1.2 + rand() * 1.4, vy: -0.5, s: rnd(0.022, 0.042), age: 0, seed: rand() }); foods.push(g); n++; } M.log('Seeds are sinking through the sea'); M.highlight(() => { const f = foods[0]; return f ? [f.x, Math.min(f.y, WATER_Y - 0.4), f.z] : [x, 4.5, z]; }, 1.6, 'Feeding time', 1.1, 20); },
    startle(p, strength = 1) { const R = 1.4 + strength * 2.6, at = [p.x, p.y, p.z]; for (const t of trains) { const e = gap(t.p, at); if (e < R && t.mode !== 'gate') { const v = unit([t.p[0] - at[0], (t.p[1] - at[1]) * 0.5, t.p[2] - at[2]]); t.set('dart', 1.3); t.aim([0, 1, 2].map((i) => t.p[i] + v[i] * 4), 0.1); t.pass = null; t.rings.slice().sort((a, b) => a.o - b.o).forEach((r, i) => { r.rank = i; }); } } for (const a of stilts) if (gap([a.x, a.y, a.z], at) < R + a.size) flatten(a); for (const b of breathers) if (gap([b.x, b.y, b.z], at) < R) shut(b, rnd(8, 14)); for (const q of pennies) if (gap([q.x, q.y, q.z], at) < R * 0.8) wake(q, Math.atan2(q.z - p.z, q.x - p.x)); for (const m of moorings) if (gap([m.x, m.y, m.z], at) < R) { const v = unit([m.x - p.x, 0, m.z - p.z]); m.vx += v[0] * 0.25; m.vz += v[2] * 0.25; } cast.startle({ x: p.x, y: p.y, z: p.z }, R); M.log('Something startled them'); },
    get events() { return log; },
    interesting() {
      for (let i = hits.length - 1; i >= 0; i--) if (hits[i].to < M.t) hits.splice(i, 1); const live = hits.slice().sort((p, q) => q.score - p.score)[0];
      if (live) { if (shown !== live) { shown = live; shownT = M.t; } } else if (!shown?.idle || M.t - shownT > 24 + shown.seed * 20) { const t = pick(trains), c = cast, one = (l, r, label) => { const a = pick(l); return { idle: true, seed: rand(), at: () => [a.x, a.y, a.z], radius: r, label }; }, o = [[0.2, () => one(c.eels, 1.3, 'A reed eel')], [0.14, () => ({ idle: true, seed: rand(), at: () => c.shoal.c, radius: 1.4, label: 'Splinters' })], [0.14, () => one(c.kites, 1.3, 'A kite')], [0.14, () => one(stilts, 1.6, 'A stilt')], [0.1, () => one(c.shingles, 0.7, 'A shingle')], [0.08, () => one(c.lookouts, 0.9, 'Lookouts')], [0.07, () => ({ idle: true, seed: rand(), at: () => [t.rings[2].x, t.rings[2].y, t.rings[2].z], radius: 1.3, label: 'A train of threaders' })], [0.05, () => one([gate], 2.2, 'The gate')], [0.04, () => one(pennies, 0.6, 'A penny')], [0.02, () => one(moorings, 1.3, 'A mooring')], [0.02, () => one(breathers, 0.9, 'A breather')]]; let k = rand(), i = 0; while (i < o.length - 1 && (k -= o[i][0]) > 0) i++; shown = o[i][1](); shownT = M.t; }
      const p = shown.at(); return { position: { x: p[0], y: p[1], z: p[2] }, radius: shown.radius, label: shown.label };
    },
    list: () => agents.map((a) => ({ species: a.species, name: a.name, state: a.state, position: { x: a.x, y: a.y, z: a.z }, length: a.len })),
    stats: () => ({ cpu: +cpu.toFixed(3), triangles: rig.tris(), animals: agents.length }), pause(v = true) { paused = v; },
  };
  for (let i = 0; i < (layout.settle ?? 240); i++) step(1 / 30); sim.mute = false; log.length = 0; hits.length = 0; write(); rig.settle(); cloth.begin(); void lastDay; void U; void HALF;
  console.log('life', JSON.stringify(life.stats()));
}
