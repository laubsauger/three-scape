// Geometry kit for the land plants: curved spines, blades, tubes and fans written into one indexed buffer.
// aA = (u across -1..1, v along 0..1, flex, occlusion), aB = (age 0 old .. 0.5 grown .. 1 young, part id: 0 leaf, 1 stem, 2.. species parts, random, thin)
// Every part also writes a coarse index for far cells (userData.short, read by core/cull.js) that shares the vertices of the full one.
// w of a blade in any other Geo: its number of rows + 0.1 + how far the outline has to be cut at the corner of a row to become a smooth curve (em_mat.js).
// thin (only when Geo.thin is set): > 0 radius of a tube, which the material keeps at least a pixel wide; < 0 half width of a leaflet that may drop out far away.
import { BufferGeometry, BufferAttribute } from 'three/webgpu';

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mixv = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Geo {
  constructor() { this.p = []; this.n = []; this.a = []; this.b = []; this.i = []; this.f = []; this.thin = false; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, ao, age, part, rnd, w = 0) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]);
    this.a.push(u, v, 0, ao); this.b.push(age, part, rnd, this.thin || w >= 1 ? w : 0);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  far(a, b, c) { this.f.push(a, b, c); }
  /** flex grows with the square of the distance to the root (null: keep what was written); aoR darkens the heart of the plant. */
  finish(flex = 0.2, aoR = 0, aoMin = 0.2) {
    const { p, a } = this;
    for (let k = 0; k < p.length / 3; k++) {
      const d = Math.hypot(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
      if (flex !== null) a[k * 4 + 2] = flex * d * d;
      if (aoR) { const t = Math.min(1, d / aoR); a[k * 4 + 3] *= (aoMin + (1 - aoMin) * t * t * (3 - 2 * t)) * (d < aoR * 2.5 ? 0.4 + 0.6 * Math.min(1, Math.abs(p[k * 3 + 1]) / (aoR * 0.6)) : 1); } // dark at the foot
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('aA', new BufferAttribute(new Float32Array(a), 4));
    g.setAttribute('aB', new BufferAttribute(new Float32Array(this.b), 4));
    g.setIndex(new BufferAttribute(new Uint32Array(this.i), 1));
    if (this.f.length) g.userData = { short: this.f, shortAt: 0.005 }; // coarse from a pixel size of 0.5 mm
    return g;
  }
}

/** Dense feathery plants change to their coarse mesh a little earlier: their leaflets are only a few pixels wide there. */
export const fine = (g) => { g.userData.shortAt = 0.004; return g; };

/** A spine: n+1 frames {p, d (forward), u (upper side), s (side), t}. droop pulls towards the ground, curl bends about its own side axis. */
export function spine(p, d, u, len, n, { droop = 0, curl = 0, side = 0, wob = 0, r = null } = {}) {
  d = norm(d);
  let s = norm(cross(d, u)); u = cross(s, d);
  const out = [], h = len / n;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    out.push({ p, d, u, s, t });
    p = add(p, d, h);
    let q = add(d, u, -curl / n);
    q = add(q, s, side / n + (wob && r ? (r() - 0.5) * wob : 0));
    if (wob && r) q = add(q, u, (r() - 0.5) * wob);
    q[1] -= (droop / n) * (0.4 + 1.2 * t);
    d = norm(q);
    s = norm(add(s, d, -dot(s, d))); u = cross(s, d);
  }
  return out;
}

/** Lets a hanging thread wander in slow curves, more towards its free end. */
export function wander(sp, r, amp) {
  const a = r() * 6.28, b = r() * 6.28, f = 3 + r() * 4, c = 7 + r() * 6;
  for (const q of sp) { const k = amp * q.t ** 0.7; q.p = [q.p[0] + k * (Math.sin(q.t * f + a) - Math.sin(a) + 0.35 * Math.sin(q.t * c + b)), q.p[1], q.p[2] + k * (Math.cos(q.t * f * 0.8 + b) - Math.cos(b) + 0.35 * Math.sin(q.t * c + a))]; }
  return sp;
}

const PROF = {
  lance: (t) => Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.03) ** 0.75) ** 0.9,
  ovate: (t) => Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.04) ** 0.62) ** 0.75,
  heart: (t) => (t < 0.3 ? 0.62 + 0.38 * Math.sin((t / 0.3) * Math.PI * 0.5) : Math.cos(((t - 0.3) / 0.7) * Math.PI * 0.5) ** 0.72),
  cordate: (t) => (t < 0.32 ? 0.3 + 0.7 * Math.sin((t / 0.32) * Math.PI * 0.5) : Math.cos(((t - 0.32) / 0.68) * Math.PI * 0.5) ** 0.8), // with lobe > 0
  strap: (t) => Math.min(1, 0.78 + t * 0.6) * (1 - Math.max(0, (t - 0.55) / 0.45) ** 2.2),
  grass: (t) => (1 - t ** 2.4) * (0.75 + 0.25 * Math.min(1, t * 6)),
  pinna: (t) => Math.min(1, 0.75 + t * 1.5) * (1 - t ** 2.6) ** 0.8,
  rect: () => 1,
  tailed: (t) => (t < 0.42 ? Math.sin((t / 0.42) * Math.PI * 0.75 + 0.35) : Math.max(0.05, 0.42 * (1 - (t - 0.42) / 0.2))),
  round: (t) => Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2 * 0.96)),
};
/** Leaf blade along a spine. drip: 0..1, the tip runs out into a narrow tail. roll: the margin turns down. w: half width. fold: V or channel depth, ruf: margin wave, asym: narrower left half, lobe: how far the base sweeps back beside the stalk. */
export function blade(g, sp, { w, prof = 'lance', nx = 2, fold = 0.12, dish = 0, ruf = 0, rufN = 4, asym = 1, ao = 1, age = 0.5, part = 0, rnd = 0, v0 = 0, v1 = 1, soft = null, lobe = 0, far = true, drip = 0, roll = 0 }) {
  const shape = PROF[prof], f = (t) => { const s = Math.max(0, Math.min(1, (t - 0.68) / 0.22)); return shape(t) * (1 - drip * s * s * (3 - 2 * s) * (1 - Math.max(0, t - 0.9) * 4)); };
  const ny = sp.length - 1, base = g.count, P = [], cuts = [], ph = rnd * 17, waves = Math.min(rufN, ny / 4), ripple = ny > 8 ? 0.35 : 0; // no more waves than the rows can carry
  for (let j = 0; j <= ny; j++) {
    const q = sp[j], fj = f(q.t), cut = cuts[j] = j && j < ny && fj > 0.05 ? Math.max(0, Math.min(0.25, (2 * fj - f(sp[j - 1].t) - f(sp[j + 1].t)) / (8 * fj))) : 0, ww = Math.max(w * fj * (1 + cut), w * 0.015);
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1, au = Math.abs(u), k = u < 0 ? asym : 1;
      const lift = au * fold * ww + dish * au * au * ww + (ruf ? ruf * w * au * au * au * (Math.sin(q.t * waves * 6.283 + ph + (u < 0 ? 1.7 : 0)) + ripple * Math.sin(q.t * waves * 9.7 + ph * 2.3 + (u < 0 ? 4 : 0))) : 0) - roll * au ** 4 * ww;
      const back = lobe && q.t < 0.4 ? -lobe * w * Math.min(1, au * 1.6) * (1 - q.t / 0.4) ** 1.6 : 0;
      P.push(add(add(add(q.p, q.s, u * ww * k), q.u, lift), q.d, back));
    }
  }
  const at = (i, j) => P[j * (nx + 1) + i];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = add(at(Math.min(nx, i + 1), j), at(Math.max(0, i - 1), j), -1);
    const b = add(at(i, Math.min(ny, j + 1)), at(i, Math.max(0, j - 1)), -1);
    let n = norm(cross(a, b)); if (dot(n, sp[j].u) < 0) n = [-n[0], -n[1], -n[2]];
    if (soft) n = norm(add(n, soft, 1));
    g.vert(at(i, j), n, (i / nx) * 2 - 1, v0 + (v1 - v0) * sp[j].t, ao, age, part, rnd, g.thin ? -w : ny < 32 && v1 === 1 ? ny + 0.1 + cuts[j] : 0);
  }
  const W = nx + 1, tip = f(sp[ny].t) < 0.1; // a pointed end needs one triangle per column, not two
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = base + j * W + i;
    g.tri(a, a + 1, a + W); if (j < ny - 1 || !tip) g.tri(a + 1, a + W + 1, a + W);
  }
  if (!far) return;
  const V = (i, j) => base + j * W + i;
  if (tip && ny <= 4) { // small leaflet: a kite
    if (nx < 2 || (prof === 'pinna' && ny <= 2)) g.far(V(0, 0), V(nx, 0), V(nx >> 1, ny)); else { const j = ny > 2 ? Math.round(ny * 0.4) : 1; g.far(V(nx >> 1, 0), V(0, j), V(nx, j)); g.far(V(0, j), V(nx, j), V(nx >> 1, ny)); }
    return;
  }
  const rows = ny >= 7 && w > 0.12 ? [0, 0.18, 0.42, 0.72, 1].map((t) => Math.round(ny * t)) : ny >= 7 ? [0, Math.round(ny * 0.3), Math.round(ny * 0.65), ny] : ny > 2 ? [0, Math.round(ny * 0.45), ny] : [0, ny], cols = nx >= 4 && w > 0.12 ? [0, nx >> 1, nx] : [0, nx];
  for (let j = 1; j < rows.length; j++) for (let i = 1; i < cols.length; i++) {
    const a = V(cols[i - 1], rows[j - 1]), b = V(cols[i], rows[j - 1]), c = V(cols[i - 1], rows[j]), d = V(cols[i], rows[j]);
    g.far(a, b, c); if (j < rows.length - 1 || !tip) g.far(b, d, c);
  }
}
/** Tube along a spine, radius r0 to r1. */
export function tube(g, sp, r0, r1, { sides = 3, ao = 1, age = 0.5, part = 1, rnd = 0, step = 1, knot = 0, far = true } = {}) { // far: false for stalks nobody sees from afar. knot: uneven thickness of old roots, thin where they leave the bark
  const base = g.count, rows = [];
  for (let j = 0; j < sp.length; j += step) rows.push(sp[j]);
  if (rows[rows.length - 1] !== sp[sp.length - 1]) rows.push(sp[sp.length - 1]);
  for (const [j, q] of rows.entries()) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * 6.2832, n = add([q.s[0] * Math.cos(a), q.s[1] * Math.cos(a), q.s[2] * Math.cos(a)], q.u, Math.sin(a));
    const k = knot ? (1 + knot * (Math.sin(j * 0.9 + rnd * 40) * 0.6 + Math.sin(j * 2.3 + i * 2.1 + rnd * 90) * 0.5)) * Math.min(1, 0.3 + j * 0.14) : 1;
    g.vert(add(q.p, n, (r0 + (r1 - r0) * q.t) * k), n, (i / sides) * 2 - 1, q.t, ao, age, part, rnd, r0 + (r1 - r0) * q.t);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = base + j * sides + i, b = base + j * sides + ((i + 1) % sides);
    g.tri(a, b, a + sides); g.tri(b, b + sides, a + sides);
  }
  if (!far) return;
  // Far away two sides of three are enough: an open V shows its width from everywhere.
  const last = rows.length - 1, m = Math.max(1, Math.round(last / (g.thin ? 2.4 : 3))), k = [0, Math.floor(sides / 3), Math.floor((sides * 2) / 3)], at = (q) => base + Math.round((q / m) * last) * sides;
  for (let q = 0; q < m; q++) for (let i = 0; i < (r0 > 0.02 ? 3 : 2); i++) {
    const a = at(q) + k[i], b = at(q) + k[(i + 1) % 3], c = at(q + 1) + k[i], d = at(q + 1) + k[(i + 1) % 3];
    g.far(a, b, c); g.far(b, d, c);
  }
}
/** Fan-shaped leaflet: u is the angle, v the radius. */
export function fan(g, c, d, u, R, { half = 1.15, n = 6, cup = 0.15, ao = 1, age = 0.5, part = 0, rnd = 0 } = {}) {
  d = norm(d); const s = norm(cross(d, u)); u = cross(s, d);
  const o = g.vert(c, u, 0, 0, ao, age, part, rnd);
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * 2 - 1) * half, dir = add([d[0] * Math.cos(a), d[1] * Math.cos(a), d[2] * Math.cos(a)], s, Math.sin(a));
    g.vert(add(add(c, dir, R), u, -cup * R * (0.4 + Math.abs(a))), norm(add(u, dir, cup)), (i / n) * 2 - 1, 1, ao, age, part, rnd);
    if (i) g.tri(o, o + i, o + i + 1);
  }
  const h = n >> 1; if (n > 2) { g.far(o, o + 1, o + 1 + h); g.far(o, o + 1 + h, o + 1 + n); }
}
/** Round leaf on a central stalk (pennywort), or any disc: u is angle/pi, v radius. */
export function disc(g, c, up, R, { n = 16, rings = [0.3, 0.72, 1], cup = 0.12, wave = 0.05, ao = 1, age = 0.5, part = 0, rnd = 0 } = {}) {
  const t = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], s = norm(cross(up, t)), f = cross(s, up);
  const o = g.vert(add(c, up, -cup * R * 0.3), up, 0, 0, ao, age, part, rnd);
  let prev = -1;
  for (const q of rings) {
    const row = g.count;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 6.2832, dir = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], f, Math.sin(a));
      const y = cup * (q * (1 - q) * 1.6 - 0.3 * (1 - q)) + wave * q * q * (Math.sin(a * 3 + rnd * 20) + 0.6 * Math.sin(a * 5 + rnd * 50));
      g.vert(add(add(c, dir, q * R), up, y * R), norm(add(up, dir, (q - 0.45) * cup * 3)), (i / n) * 2 - 1, q, ao, age, part, rnd);
      if (!i) continue;
      const b = row + i;
      if (prev < 0) g.tri(o, b - 1, b);
      else { g.tri(prev + i - 1, b - 1, b); g.tri(prev + i - 1, b, prev + i); }
    }
    prev = row;
  }
  for (let i = 0; i < n; i += 2) g.far(o, prev + i, prev + Math.min(n, i + 2));
}
/** Small closed body of revolution (capsules, buds, drops). */
export function bead(g, c, up, r, h, { sides = 6, rows = 3, ao = 1, age = 0.5, part = 1, rnd = 0 } = {}) {
  const t = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], s = norm(cross(up, t)), f = cross(s, up), base = g.count;
  for (let j = 0; j <= rows; j++) {
    const a = (j / rows) * Math.PI, R = Math.sin(a) * r + 1e-4;
    for (let i = 0; i < sides; i++) {
      const b = (i / sides) * 6.2832, n = add([s[0] * Math.cos(b), s[1] * Math.cos(b), s[2] * Math.cos(b)], f, Math.sin(b));
      g.vert(add(add(c, n, R), up, -Math.cos(a) * h), norm(add([n[0] * Math.sin(a), n[1] * Math.sin(a), n[2] * Math.sin(a)], up, -Math.cos(a))), 0, j / rows, ao, age, part, rnd);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const a = base + j * sides + i, b = base + j * sides + ((i + 1) % sides);
    g.tri(a, b, a + sides); g.tri(b, b + sides, a + sides);
  }
  const mid = base + (rows >> 1) * sides, top = base + rows * sides;
  for (let i = 0; i < 3; i++) { const a = mid + Math.floor((i * sides) / 3), b = mid + (Math.floor(((i + 1) * sides) / 3) % sides); g.far(base, a, b); g.far(a, b, top); }
}
/** A water drop resting on a leaf: a dome of a few triangles with the normals of a sphere. */
export function dome(sides, rings) {
  const p = [0, 1, 0], n = [0, 1, 0], ix = [];
  for (let j = 1; j <= rings; j++) for (let i = 0; i < sides; i++) {
    const e = (j / rings) * 1.75, a = ((i + j * 0.5) / sides) * 6.2832, v = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)], b = (i + 1) % sides, k = 1 + (j - 1) * sides;
    p.push(...v); n.push(...v);
    if (j === 1) ix.push(0, k + i, k + b); else ix.push(k - sides + i, k + i, k - sides + b, k - sides + b, k + i, k + b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setIndex(ix);
  g.userData.short = [0, 0, 0]; // smaller than a pixel far away: not drawn
  return g;
}
/** Copies of one surface in one geometry, each with its own iSeed. A single merged mesh can be cut and culled by cell; far: the copies that are drawn far away. */
export function stack(g, seeds, far = [0]) {
  const h = new BufferGeometry(), n = g.attributes.position.count, k = seeds.length, seed = new Float32Array(n * k * 4);
  for (const [name, a] of Object.entries(g.attributes)) { const o = new Float32Array(a.array.length * k); for (let i = 0; i < k; i++) o.set(a.array, i * a.array.length); h.setAttribute(name, new BufferAttribute(o, a.itemSize)); }
  for (let i = 0; i < n * k; i++) seed.set(seeds[Math.floor(i / n)], i * 4);
  h.setAttribute('iSeed', new BufferAttribute(seed, 4));
  const ix = g.index.array, all = new Uint32Array(ix.length * k); for (let i = 0; i < all.length; i++) all[i] = ix[i % ix.length] + Math.floor(i / ix.length) * n;
  h.setIndex(new BufferAttribute(all, 1));
  if (g.userData.short) h.userData = { ...g.userData, short: far.flatMap((f) => Array.from(g.userData.short, (v) => v + f * n)) };
  return h;
}
/** Splits a merged surface into the part that never touches the water (drawn in one pass) and the rest (drawn in several). */
export function splitAt(g, y) {
  const p = g.attributes.position, pick = (ix, dry) => { const o = []; for (let i = 0; i < ix.length; i += 3) if ((Math.min(p.getY(ix[i]), p.getY(ix[i + 1]), p.getY(ix[i + 2])) > y) === dry) o.push(ix[i], ix[i + 1], ix[i + 2]); return o; };
  return [true, false].map((dry) => { const h = g.clone(); h.setIndex(new BufferAttribute(Uint32Array.from(pick(g.index.array, dry)), 1)); if (g.userData.short) { const s = pick(g.userData.short, dry); h.userData = { ...g.userData, short: s.length ? s : [0, 0, 0] }; } return h; });
}
