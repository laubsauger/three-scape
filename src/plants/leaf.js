// Shared leaf toolkit for all plants, wet and dry.
//
//   const f = new Foliage();                      // collects blades and stems of ONE plant variant into one geometry
//   f.blade({ at, dir, up, L, W, ... });          // curved leaf; returns { at, dir, up } of its tip. Options: see blade()
//   f.tube({ pts, r0, r1, ... });                 // stem, petiole, rhizome or root through points
//   f.scrap(p, dir, side, L, W, ...);             // single-triangle leaflet for moss and other tiny things
//   const geometry = f.build();                   // position, normal, lf, aux: five vertex buffers (iSeed and matrix add two)
//   const mesh = world.instances(geometry, leafMaterial({ ... }), matrices);   // iSeed is required by leafMaterial
//   placeMatrix(p, up, yaw, scale)                // Matrix4 with local +y along `up`
//
// Plants are modelled with local +y as the growth axis, root at the origin, in world units (1 = 10 cm).
// Vertex data:  lf  = (across -1..1, along 0..1, ao 0..1, half width / length; negative on parts the short mesh leaves out, which dissolve before it takes over)
//               tangent = (across the blade * length, half width / length); on stems (around, radius). Instances turn and scale it.
//               aux = (flex: sway in units per unit of current, age 0 old .. 1 new, leaf random 0..1, 0 blade .. 1 stem, 2 root)
// Flex should be 0 at the root and grow about quadratically with height, continuous between stem and leaf base.
import { BufferGeometry, BufferAttribute, Matrix4, Vector3, Quaternion, Color } from 'three/webgpu';
import {
  Fn, If, attribute, positionLocal, normalLocal, tangentLocal, varying, cameraProjectionMatrix, screenSize, exp, pow, positionWorld, normalWorldGeometry, cameraPosition, uniform, vec2, vec3, vec4, float, mix, smoothstep, sin, cos,
  fract, fwidth, dFdx, dFdy, cross, dot, texture, bool, normalize, abs, sign, min, max, floor, mx_noise_float, property, screenCoordinate, interleavedGradientNoise,
} from 'three/tsl';
import { tankMaterial } from '../core/material.js';
import { mirrorPoint, path } from '../core/optics.js';
import { currentAt } from '../core/medium.js';
import { givesWay, pushed, yields } from '../core/touch.js';
import { current } from '../life/brain.js';
import { U } from '../core/env.js';
import { WATER_Y } from '../config.js';
import { skin } from './skin.js';
import { DYING, FILM, dusty, living, natural, shaded, through } from './natural.js';
import { GAP, KNEE, pressed, pressedAt, slack } from './pane.js';

// ---- small vector helpers on plain arrays ----
export const V = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  /** Rotates a about unit axis k. */
  rot: (a, k, t) => { const c = Math.cos(t), s = Math.sin(t), d = V.dot(a, k) * (1 - c), x = V.cross(k, a); return [a[0] * c + x[0] * s + k[0] * d, a[1] * c + x[1] * s + k[1] * d, a[2] * c + x[2] * s + k[2] * d]; },
  /** Unit vector at angle `yaw` around +y, raised by `lift` radians. */
  polar: (yaw, lift = 0) => [Math.cos(yaw) * Math.cos(lift), Math.sin(lift), Math.sin(yaw) * Math.cos(lift)],
  perp: (a) => V.norm(Math.abs(a[1]) < 0.9 ? V.cross(a, [0, 1, 0]) : V.cross(a, [1, 0, 0])),
};

/** Outlines: relative half width at t = 0 (base) .. 1 (tip). */
const crest = (a, b) => { const p = a / (a + b); return p ** a * (1 - p) ** b; };
export const SHAPE = {
  /** Pointed at both ends, widest at a / (a + b). */
  lance: (a = 0.6, b = 1.1) => { const k = crest(a, b); return (t) => (Math.max(0, t) ** a * Math.max(0, 1 - t) ** b) / k; },
  round: (t) => Math.sqrt(Math.max(0, 4 * t * (1 - t))),
  strap: (tip = 0.2, base = 0.04) => (t) => Math.min(1, 0.55 + (0.45 * t) / base) * Math.min(1, ((1 - t) / tip) ** 0.75),
};

/** Turns a leaf about its foot: yaw about the plant's axis, lift towards it, k its size. Without a mark it changes nothing. */
export function turner(mark = null, yaw = 0, lift = 0, k = 1) {
  if (!mark || (!yaw && !lift && k === 1)) return { at: (p) => p, dir: (d) => d, k: 1 };
  const o = mark.at, e = mark.stalk ? mark.stalk.at(-1) : V.add(o, [1, 0, 0]), side = V.norm(V.cross(V.add(e, o, -1), [0, 1, 0])), Y = [0, 1, 0], dir = (d) => V.rot(V.rot(d, side, lift), Y, yaw);
  return { at: (p) => V.add(o, dir(V.add(p, o, -1)), k), dir, k };
}

export class Foliage {
  constructor() { this.p = []; this.n = []; this.l = []; this.a = []; this.s = []; this.i = []; this.far = []; this.ribs = []; this.hard = []; this.marks = []; this.seg = []; this.mark = null; }
  get tris() { return this.i.length / 3; }

  /**
   * One leaf. at/dir/up: base point, growth direction, upper-side normal.
   * L, W: length, full width.  shape: SHAPE.*  nx, ny: cells across (even keeps a midrib) and along.  round: bunch rows at the ends (0..1), which keeps the outline of base and tip round.
   * fold: radians each half rises from the midrib.  camber: downward cross-section bow, fraction of half width.
   * curl: radians the blade bends towards its underside along its length, curlPow > 1 moves the bend to the tip.
   * bend: sideways radians.  twist: radians about the midrib.  ruffle: edge wave height, waves: count (keep ny above 5 per wave).  cord: heart-shaped base, 0..0.4.
   * steer(dir, at, t) -> dir: optional path control.
   * trim: rows a little too wide, so that the material (skin.lance) can cut the true curve between them.
   * age, rnd, ao: [base, tip], flex: [base, tip].  walk: remember the midrib in `ribs`, for animals that walk on it (nx even).
   */
  blade(o) {
    const { L, W, nx = 2, shape = SHAPE.round, fold = 0.2, camber = 0, curl = 0, curlPow = 1.3, bend = 0, twist = 0,
      ruffle = 0, waves = 5, phase = 0, cord = 0, age = 0.5, rnd = 0.5, ao = [1, 1], flex = [0, 0], round = false, steer, ts = null, far = 1, walk = false, trim = false } = o, rows = ts ? ts.length - 1 : o.ny ?? 4;
    const ny = rows, rowT = (j) => (ts ? ts[j] : j / ny + ((1 - Math.cos((Math.PI * j) / ny)) / 2 - j / ny) * round);
    let at = o.at || [0, 0, 0], T = V.norm(o.dir), N = V.norm(V.add(o.up, T, -V.dot(o.up, T)));
    const v0 = this.p.length / 3, g = [], rail = [], ups = [], cols = nx + 1, asp = (far ? W : -W) / (2 * L);
    // How far the true curve rises above the straight line from row j to the next.
    const over = (j) => { if (!trim || j < 0 || j >= ny) return 0; let m = 0; for (const e of [0.25, 0.5, 0.75]) { const a = rowT(j), b = rowT(j + 1); m = Math.max(m, shape(a + (b - a) * e) / Math.max(0.05, shape(a) + (shape(b) - shape(a)) * e) - 1); } return Math.min(0.16, m); };
    let last = 0;
    for (let j = 0; j <= ny; j++) {
      const t = rowT(j), dt = t - last; last = t;
      if (j) {
        let S = V.cross(T, N);
        const m = t - dt / 2;
        if (curl) { const q = -curl * curlPow * m ** (curlPow - 1) * dt; T = V.rot(T, S, q); N = V.rot(N, S, q); }
        if (bend) T = V.rot(T, N, bend * dt);
        if (twist) N = V.rot(N, T, twist * dt);
        if (steer) { T = V.norm(steer(T, at, t)); N = V.norm(V.add(N, T, -V.dot(N, T))); }
        at = V.add(at, T, L * dt);
      }
      rail.push(at); ups.push(N);
      const S = V.norm(V.cross(T, N)), hw = Math.max(0, shape(t)) * W * 0.5 * (1 + Math.max(over(j - 1), over(j)));
      for (let i = 0; i <= nx; i++) {
        const u = (i / nx) * 2 - 1, au = Math.abs(u);
        const r = ruffle ? ruffle * au ** 2.5 * Math.min(1, hw / (W * 0.25)) * Math.sin((t + 0.12 * Math.sin(t * 5 + phase * 3)) * waves * 6.283 + phase + (u > 0 ? 1.9 : 0)) : 0;
        const h = au * hw * Math.sin(fold) - camber * hw * au * au + r;
        const c = u * hw * Math.cos(fold), b = cord ? -cord * W * au * (1 - t) ** 5 : 0;
        g.push([at[0] + S[0] * c + N[0] * h + T[0] * b, at[1] + S[1] * c + N[1] * h + T[1] * b, at[2] + S[2] * c + N[2] * h + T[2] * b]);
        this.l.push(u, t, ao[0] + (ao[1] - ao[0]) * t, asp);
        this.a.push(flex[0] + (flex[1] - flex[0]) * t * t, age, rnd, 0); this.s.push(S[0] * L, S[1] * L, S[2] * L, hw / L);
      }
    }
    // Smooth normals from the grid itself; closed ends borrow from the next row.
    const nor = new Array(g.length);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const G = (a, b) => g[Math.max(0, Math.min(ny, b)) * cols + Math.max(0, Math.min(nx, a))];
      const jr = j === 0 && shape(0) < 0.05 ? 1 : j === ny ? ny - 1 : j;
      const x = V.cross(V.add(G(i + 1, jr), G(i - 1, jr), -1), V.add(G(i, j + 1), G(i, j - 1), -1));
      nor[j * cols + i] = V.dot(x, x) < 1e-16 ? N : V.norm(x);
      if (V.dot(nor[j * cols + i], N) < 0 && Math.abs(curl) < 1.2) nor[j * cols + i] = V.add([0, 0, 0], nor[j * cols + i], -1);
      if (nx === 1) { const q = (v0 + j * cols + i) * 4; nor[j * cols + i] = V.norm(V.add(nor[j * cols + i], [this.s[q] / L, this.s[q + 1] / L, this.s[q + 2] / L], i ? 0.5 : -0.5)); } // two-row blades are lit as if arched
    }
    // What a fish bumps into: the midrib and the half width along it.
    if (W > 0.03 && L > 0.1) this.hard.push({ pts: rail, up: ups, w: rail.map((_, j) => Math.max(0, shape(rowT(j))) * W * 0.5), chain: L > 2, rows: [0, 1, 2, 3, 4].map((k) => { const j = Math.round((k / 4) * ny) * cols; return [g[j], g[j + (nx >> 1)], g[j + nx]]; }) });
    this.seg.push([rail[0], rail[ny >> 1], rail[ny]]);
    for (let k = 0; k < g.length; k++) { this.p.push(...g[k]); this.n.push(...nor[k]); }
    if (walk) {
      const m = (k) => { const e = (k / 4) * ny, a = Math.min(ny - 1, Math.floor(e)), i = nx / 2; return [V.mix(g[a * cols + i], g[(a + 1) * cols + i], e - a), V.norm(V.mix(nor[a * cols + i], nor[(a + 1) * cols + i], e - a))]; }, q = [0, 1, 2, 3, 4].map(m);
      this.ribs.push({ pts: q.map((x) => x[0]), n: q.map((x) => x[1]), L, w: W / 2, rnd, flex: [0, 1, 2, 3, 4].map((k) => flex[0] + (flex[1] - flex[0]) * (k / 4) ** 2) });
    }
    const same = (a, b) => Math.abs(g[a][0] - g[b][0]) + Math.abs(g[a][1] - g[b][1]) + Math.abs(g[a][2] - g[b][2]) < 1e-6;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      if (!same(a, b)) this.i.push(v0 + a, v0 + c, v0 + b);
      if (!same(c, d)) this.i.push(v0 + b, v0 + c, v0 + d);
    }
    // Far version over the same vertices: outline only. far: 0 leaves the blade out, 1 decides by size, -1 keeps all rows, or a list of rows.
    if (far) {
      const w = (j) => shape(rowT(j)), E = (j) => [v0 + j * cols, v0 + j * cols + nx];
      let pick;
      if (Array.isArray(far)) pick = far;
      else if (far === -1) pick = Array.from({ length: ny + 1 }, (_, i) => i);
      else if (W / L < 0.06 && L < 1) pick = [0, ny];
      else if (W > 0.045 && L > 0.2 && !ts) { const m = Math.min(ny, Math.max(4, Math.min(6, Math.round(ny * 0.5)))); pick = Array.from({ length: m + 1 }, (_, i) => Math.round((i / m) * ny)); } // broad leaves keep a round outline
      else if (L < 0.32) { let k = 1; for (let j = 2; j < ny; j++) if (w(j) > w(k) + 1e-6) k = j; pick = [0, k, ny]; }
      else { const m = Math.min(ny, Math.max(4, Math.min(32, Math.round(L * 5)))); pick = Array.from({ length: m + 1 }, (_, i) => Math.round((i / m) * ny)); }
      for (let q = 0; q < pick.length - 1; q++) {
        const [a, b] = E(pick[q]), [c, d] = E(pick[q + 1]);
        if (w(pick[q]) > (pick.length > 2 && q === 0 && L < 0.32 ? 0.6 : 0.02)) this.far.push(a, c, b);
        if (w(pick[q + 1]) > 0.02) this.far.push(b, c, d);
      }
    }
    return { at, dir: T, up: N };
  }

  /** Round stem through pts. flex: number per point (array) or [base, tip]; sides 3 is enough for thin stems. */
  tube({ pts, r0, r1 = r0, sides = 3, age = 0.5, rnd = 0.5, ao = [1, 1], flex = [0, 0], cap = false, far = 1, root = false }) {
    const n = pts.length, v0 = this.p.length / 3;
    if (this.mark && !this.mark.stalk) this.mark.stalk = pts;
    let N = null;
    for (let j = 0; j < n; j++) {
      const T = V.norm(V.add(pts[Math.min(n - 1, j + 1)], pts[Math.max(0, j - 1)], -1)), t = j / (n - 1);
      N = N ? V.norm(V.add(N, T, -V.dot(N, T))) : V.perp(T);
      const S = V.cross(T, N), r = cap && j === n - 1 ? r1 * 0.1 : r0 + (r1 - r0) * t;
      const f = flex.length === n && n !== 2 ? flex[j] : flex[0] + (flex[1] - flex[0]) * t * t;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * 6.2832, d = [0, 1, 2].map((k) => N[k] * Math.cos(a) + S[k] * Math.sin(a));
        this.p.push(pts[j][0] + d[0] * r, pts[j][1] + d[1] * r, pts[j][2] + d[2] * r); this.n.push(...d);
        this.l.push((i / sides) * 2 - 1, t, ao[0] + (ao[1] - ao[0]) * t, far ? 0.1 : -0.1); this.a.push(f, age, rnd, root ? 2 : 1); this.s.push(...V.cross(T, d), r);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) {
      const a = v0 + j * (sides + 1) + i, b = a + 1, c = a + sides + 1, d = c + 1;
      this.i.push(a, b, c, b, d, c);
    }
    // From afar two sides of the tube are enough (one alone vanishes when seen edge on), with every other bend.
    if (far) for (let j = 0; j < n - 1; j += 2) { const a = v0 + j * (sides + 1), c = v0 + Math.min(n - 1, j + 2) * (sides + 1); for (const k of [0, 1]) this.far.push(a + k, a + k + 1, c + k, a + k + 1, c + k + 1, c + k); }
  }

  /** Everything built between open and close is one leaf with its stalk, which `refit` can turn about `at` or leave out. */
  open(at) { this.mark = { at, p: this.p.length / 3, hard: this.hard.length, ribs: this.ribs.length, stalk: null }; }
  close() { const m = this.mark; m.p1 = this.p.length / 3; m.hard1 = this.hard.length; m.ribs1 = this.ribs.length; this.marks.push(m); this.mark = null; }
  /** Copy with single leaves turned or left out. turns: per mark null (gone) or what `turner` gives. */
  refit(turns) {
    const f = new Foliage(), n = this.p.length / 3, to = new Int32Array(n).fill(-1), who = new Int16Array(n).fill(-1), here = (list, a, b) => list.flatMap((q, i) => { const k = this.marks.findIndex((m) => i >= m[a] && i < m[b]); return k < 0 ? [q] : turns[k] ? [this.turned(q, turns[k])] : []; });
    this.marks.forEach((m, k) => who.fill(k, m.p, m.p1));
    for (let i = 0, c = 0; i < n; i++) {
      const T = who[i] < 0 ? turner() : turns[who[i]]; if (!T) continue;
      to[i] = c++;
      f.p.push(...T.at([this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]])); f.n.push(...T.dir([this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]]));
      for (let e = 0; e < 4; e++) { f.l.push(this.l[i * 4 + e]); f.a.push(this.a[i * 4 + e]); }
      const s = T.dir([this.s[i * 4], this.s[i * 4 + 1], this.s[i * 4 + 2]]); f.s.push(s[0] * T.k, s[1] * T.k, s[2] * T.k, this.s[i * 4 + 3]);
    }
    for (const k of ['i', 'far']) for (let i = 0; i < this[k].length; i += 3) { const [a, b, c] = [to[this[k][i]], to[this[k][i + 1]], to[this[k][i + 2]]]; if (a >= 0) f[k].push(a, b, c); }
    f.hard = here(this.hard, 'hard', 'hard1'); f.ribs = here(this.ribs, 'ribs', 'ribs1');
    return f;
  }
  turned(q, T) { return { ...q, pts: q.pts.map(T.at), ...(q.n && { n: q.n.map(T.dir), L: q.L * T.k }), ...(q.up && { up: q.up.map(T.dir) }), w: Array.isArray(q.w) ? q.w.map((x) => x * T.k) : q.w * T.k, ...(q.rows && { rows: q.rows.map((r) => r.map(T.at)) }) }; }

  /** One-triangle leaflet from p along dir; `side` is its half-width direction. */
  scrap(p, dir, side, L, W, { age = 0.5, rnd = 0.5, ao = 1, flex = 0, up = null, near = true, far = true } = {}) {
    const v0 = this.p.length / 3, n = up || V.norm(V.cross(side, dir));
    const q = [V.add(p, side, W / 2), V.add(p, side, -W / 2), V.add(p, dir, L)];
    for (let k = 0; k < 3; k++) { this.p.push(...q[k]); this.n.push(...n); this.l.push(k === 2 ? 0 : 1 - k * 2, k === 2 ? 1 : 0, ao, 0.2); this.a.push(flex, age, rnd, 0); this.s.push(side[0] * L, side[1] * L, side[2] * L, k === 2 ? 0 : W / 2 / L); }
    if (near) this.i.push(v0, v0 + 1, v0 + 2);
    if (far) this.far.push(v0, v0 + 1, v0 + 2);
  }

  /** Finely divided leaf: a rachis with pairs of thread leaflets; from afar one slim triangle. */
  thread(p, dir, S, N, L, W, pairs, o) {
    this.scrap(p, dir, S, L, W, { ...o, up: N, far: false });
    this.scrap(p, dir, S, L * 0.95, L * 0.13, { ...o, up: N, near: false });
    for (let j = 0; j < pairs; j++) {
      const t = 0.24 + (j / pairs) * 0.6, v = this.p.length / 3, l = L * (0.46 - 0.24 * (j / pairs));
      const put = (q, u, w, T) => { this.p.push(...q); this.n.push(...N); this.l.push(u, t, o.ao, 0.2); this.a.push(o.flex, o.age, o.rnd, 0); this.s.push(T[0] * L, T[1] * L, T[2] * L, w); };
      put(V.add(p, dir, L * t - W * 0.6), -1, (W * 0.6) / L, dir); put(V.add(p, dir, L * t + W * 0.6), 1, (W * 0.6) / L, dir);
      for (const s of [-1, 1]) put(V.add(V.add(p, dir, L * t), V.norm(V.add(V.add(dir, S, s * 0.95), N, 0.15)), l), 0, 0, dir);
      this.i.push(v, v + 1, v + 2, v + 1, v, v + 3);
    }
  }

  /**
   * Shade inside the plant: leaf area is dropped into cells, and each vertex looks up through them in five directions.
   * Written into ao, which darkens colour and ambient light. foot: height over which the base fades to dark at the ground.
   */
  shade({ floor = 0.26, foot = 0.14, dark = 0.22 } = {}) {
    const P = this.p, n = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
    const size = [0, 1, 2].map((k) => hi[k] - lo[k]), h = Math.max(0.02, Math.min(0.14, Math.cbrt(size[0] * size[1] * size[2]) / 9 || 0.02)), N = size.map((q) => Math.ceil(q / h) + 1), G = new Float32Array(N[0] * N[1] * N[2]);
    const at = (x, y, z) => { const a = Math.floor((x - lo[0]) / h), b = Math.floor((y - lo[1]) / h), c = Math.floor((z - lo[2]) / h); return a < 0 || b < 0 || c < 0 || a >= N[0] || b >= N[1] || c >= N[2] ? -1 : a + N[0] * (b + N[1] * c); };
    for (let i = 0; i < this.i.length; i += 3) {
      const [a, b, c] = [this.i[i] * 3, this.i[i + 1] * 3, this.i[i + 2] * 3], q = [0, 1, 2].map((k) => (P[a + k] + P[b + k] + P[c + k]) / 3);
      const x = V.cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
      G[at(...q)] += Math.hypot(...x) / 2;
    }
    const D = [[0, 1, 0], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7]], deep = new Float32Array(n);
    for (let i = 0; i < n; i++) for (const d of D) for (let k = 1; k < 9; k++) {
      const g = at(P[i * 3] + d[0] * h * k, P[i * 3 + 1] + d[1] * h * k, P[i * 3 + 2] + d[2] * h * k);
      if (g < 0) { if (k > 1) break; } else deep[i] += G[g];
    }
    const mid = Float32Array.from(deep).sort()[Math.floor(n * 0.7)] || 1;
    for (let i = 0; i < n; i++) {
      const y = foot ? Math.max(0, Math.min(1, P[i * 3 + 1] / foot)) : 1;
      this.l[i * 4 + 2] *= (floor + (1 - floor) * Math.exp((-1.1 * deep[i]) / mid)) * (dark + (1 - dark) * y * (2 - y));
    }
    return this;
  }

  build(shortAt = 0.0028) {
    const g = new BufferGeometry(), f = (a, k) => new BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('lf', f(this.l, 4)); g.setAttribute('aux', f(this.a, 4)); g.setAttribute('tangent', f(this.s, 4));
    g.setIndex(this.p.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.i), 1) : new BufferAttribute(new Uint16Array(this.i), 1));
    if (this.far.length) g.userData.short = Uint32Array.from(this.far);
    g.userData.shortAt = shortAt; // size of a pixel over there, in units, from which the short mesh will do
    return g;
  }
}

const Y = new Vector3(0, 1, 0), _u = new Vector3(), _q = new Quaternion(), _y = new Quaternion(), _s = new Vector3(), _p = new Vector3();
/** Matrix with local +y along `up`, turned by yaw about it. scale: number or [x, y, z]. */
export function placeMatrix(p, up = [0, 1, 0], yaw = 0, scale = 1) {
  _q.setFromUnitVectors(Y, _u.set(...up).normalize()).multiply(_y.setFromAxisAngle(Y, yaw));
  if (typeof scale === 'number') _s.setScalar(scale); else _s.set(...scale);
  return new Matrix4().compose(_p.set(...p), _q, _s);
}

// Vertex stage: resting place, displacement and turn of this vertex, set in `position` and read again for motion vectors and light.
const leafRest = property('vec3', 'leafRest'), leafMoved = property('vec3', 'leafMoved'), leafTurn = property('float', 'leafTurn');
const leafPixel = property('float', 'leafPixel'), leafTip = property('float', 'leafTip');
const leafHeld = property('vec3', 'leafHeld'); // where it ends up, pressed against the glass
const hex = (h) => uniform(new Color(h));
const lfN = attribute('lf', 'vec4'), auxN = attribute('aux', 'vec4'), seedN = attribute('iSeed', 'vec4');
// iSeed.w carries two things: whole part = room to the glass * 100 (0: far away, see pane.js), fraction = shelter * 0.99.
export const packRoom = (shelter, room) => Math.round(Math.min(room, GAP + KNEE) * 100) + shelter * 0.99;
const shelterN = fract(seedN.w).div(0.99), roomN = floor(seedN.w).div(100), leafRoom = roomN.lessThan(0.005).select(GAP + KNEE, roomN);
export const leafAttributes = { lf: lfN, aux: auxN, seed: seedN };

/** Noise worked out only where `on` holds, else 0. It costs more than the rest of a leaf, and most pixels do not need it. */
export const noiseIf = (on, p) => Fn(() => { const n = float(0).toVar(); If(on, () => { n.assign(mx_noise_float(p)); }); return n; })().toVar();

/** World-space normal bent by a height field h (world units), from screen derivatives. */
export const bumpNormal = (h) => {
  const n = normalize(normalWorldGeometry), dx = dFdx(positionWorld), dy = dFdy(positionWorld);
  const r1 = cross(dy, n), r2 = cross(n, dx), det = dot(dx, r1);
  const grad = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det));
  return normalize(n.mul(abs(det).max(1e-12)).sub(grad));
};

/** Half a pixel at the resting place p, in units. Vertex stage. */
export const halfPixel = (p) => cameraPosition.sub(mirrorPoint(p)).length().div(cameraProjectionMatrix.element(1).y.abs().mul(screenSize.y));
/** 0 near .. 1 where a pixel covers more than a millimetre and a half: there plants move less and carry less detail. Vertex stage. */
const afar = () => smoothstep(0.004, 0.012, leafPixel.mul(2));
/**
 * Blades and stems thinner than 1.35 pixels widen to that (fine: grass, down to 1.1 at the tip), so that far ones stay lines instead of breaking into dots. Vertex stage, needs leafPixel.
 * wide: how much broader the blades that stay grow while the others dissolve (see `gone`). Sets leafTip: how much of a tip is only there because it was widened.
 */
const swell = (gone, wide, fine) => {
  const size = tangentLocal.length().max(1e-6), half = size.mul(attribute('tangent', 'vec4').w).toVar(), least = leafPixel.mul(fine ? smoothstep(0.45, 1, lfN.y).mul(auxN.w.oneMinus().max(0)).mul(-0.25).add(1.35) : 1.35).min(0.02).toVar();
  leafTip.assign(half.div(least.max(half).max(1e-6)).oneMinus().mul(smoothstep(0.3, 1, least.div(size.mul(abs(lfN.w)).max(1e-5)))));
  // Reflections hold only some of the plants, with broader leaves in return.
  const more = path.mirrorOn.mul(0.45).add(wide > 1 ? gone.mul(wide - 1) : 0), want = half.mul(more.mul(auxN.w.oneMinus().max(0)).add(1));
  // A blade seen edge on is widened across the line of sight, or it would break into dots as the camera turns.
  const T = tangentLocal.div(size), eye = mirrorPoint(cameraPosition).sub(positionLocal), across = cross(cross(normalize(normalLocal), T), eye), A = across.div(across.length().max(1e-6)).toVar(), seen = dot(T, A).toVar();
  const lack = least.sub(want.mul(abs(seen))).max(0).mul(seen.lessThan(0).select(-1, 1)), blade = T.mul(want.sub(half)).add(A.mul(lack)).mul(lfN.x);
  return mix(blade, normalize(normalLocal).mul(max(want, least).sub(half)), auxN.w.min(1));
};

// ---- Sway. swayAt (shader) and perchAt (its copy for the feet of animals) must say the same: change both together. ----
// f: flex.  ph: phase of this leaf.  along: 0..1 on the blade, 0 on stems.  size: blade length.  shelter: 1 in the open .. 0.25 behind stone or wood.
// push: how far an animal pushes it aside there (core/touch.js).  tip: flutter amplitude.  drag: how much a broad blade catches the flow and turns about its stalk.
// The current is sampled a little late higher up, so bends climb long plants as travelling waves; long blades trail behind further and beat slower.
const LAG = 0.42;
// A slow swell runs through each group with the current: down on the bed (whip: grass) to the right, higher up to the left. About six seconds, uneven from place to place.
const SWELL = { beat: 1.05, x: 0.8, z: 0.35, much: 0.75, grass: 1.3 };
/** How far a leaf yields to a touch: 0 at the foot, `soft` where it is much looser than `half`. giveOf is the number for what hangs on a leaf. */
const stiffOf = (soft) => Math.min(1, (1 - soft) / 0.75);
export const giveOf = (f, soft, half) => yields(f / (f + half), stiffOf(soft));
export const swayAt = ({ t, p, f, ph, along, size, shelter, push, tip, drag = 0, whip = 0, drift = 0, last = false }) => {
  const beat = t.mul(size.add(0.2).max(0.31).sqrt().reciprocal().mul(0.6)), late = t.sub(p.y.mul(LAG)).sub(size.min(2).mul(along).mul(0.5)), run = late.mul(SWELL.beat).add(p.x.mul(SWELL.x).add(p.z.mul(SWELL.z)).mul(whip ? -1 : 1)).add(sin(p.x.mul(1.9).sub(p.z.mul(1.3))).mul(0.7));
  const c = currentAt(p, late).add(vec3(sin(run), 0, cos(run.mul(0.83)).mul(0.5)).mul(U.flow.mul(whip ? SWELL.grass : SWELL.much))).mul(shelter);
  let d = c.mul(f).mul(along.mul(drag).add(1));
  d = d.add(vec3(sin(beat.mul(1.7).add(ph)), sin(beat.mul(2.3).add(ph.mul(1.7))), cos(beat.mul(1.9).add(ph))).mul(tip).mul(shelter));
  if (whip) { const w = along.mul(8.5).sub(t.mul(1.5)).add(ph); d = d.add(vec3(sin(w).mul(0.6), 0, cos(w.mul(0.83))).mul(along.mul(along)).mul(shelter).mul(whip)); }
  if (drift) d = d.add(vec3(sin(t.mul(0.071).add(seedN.y.mul(6.28))), 0, cos(t.mul(0.053).add(seedN.z.mul(6.28)))).mul(drift));
  d = d.sub(vec3(0, dot(d.xz, d.xz).mul(drift ? 0 : 0.45), 0)).add(push);
  const turn = drag ? along.mul(along.oneMinus().add(1)).mul(drag).mul(c.x.mul(sin(ph)).add(c.z.mul(cos(ph))).add(sin(beat.mul(1.3).add(ph.mul(2.1))).mul(shelter).mul(0.35))) : float(0);
  return { d, turn };
};
const _c = [0, 0, 0], _w = [0, 0, 0, 0], _d = [0, 0, 0, 0];
/**
 * Where a perch (see world.perch in aquatic.js) is at time t = U.time.value: u 0..1 from stalk to tip along the midrib.
 * Writes the point to out.x, y, z and the upper side's normal to out.nx, ny, nz. Pushes from world.touch live on the GPU and are not in here,
 * so an animal must not push the leaf it stands on.
 */
export function perchAt(perch, u, t, out) {
  const k = Math.min(3, Math.floor(u * 4)), e = u * 4 - k, { pts, n, flex, ph, size, shelter, tip, drag } = perch;
  // Smooth curve through the five points; _d is its slope.
  _w[0] = ((-e + 2) * e - 1) * e * 0.5; _w[1] = ((3 * e - 5) * e * e + 2) * 0.5; _w[2] = ((-3 * e + 4) * e + 1) * e * 0.5; _w[3] = (e - 1) * e * e * 0.5;
  _d[0] = (-3 * e * e + 4 * e - 1) * 0.5; _d[1] = (9 * e * e - 10 * e) * 0.5; _d[2] = (-9 * e * e + 8 * e + 1) * 0.5; _d[3] = (3 * e * e - 2 * e) * 0.5;
  let x = 0, y = 0, z = 0, f = 0, nx = 0, ny = 0, nz = 0, tx = 0, ty = 0, tz = 0;
  for (let i = 0; i < 4; i++) {
    const j = k + i - 1, a = Math.max(0, Math.min(4, j)), over = j - a, b = a - over, w = _w[i], s = _d[i]; // beyond the ends the curve goes straight on
    const px = over ? 2 * pts[a][0] - pts[b][0] : pts[a][0], py = over ? 2 * pts[a][1] - pts[b][1] : pts[a][1], pz = over ? 2 * pts[a][2] - pts[b][2] : pts[a][2];
    x += px * w; y += py * w; z += pz * w; tx += px * s; ty += py * s; tz += pz * s; nx += n[a][0] * w; ny += n[a][1] * w; nz += n[a][2] * w;
  }
  f = flex[0] + (flex[4] - flex[0]) * u * u;
  const beat = (t * 0.6) / Math.sqrt(Math.max(0.31, size + 0.2)), g = f * (1 + u * drag), flutter = u * u * tip * shelter;
  const late = t - y * LAG - Math.min(size, 2) * u * 0.5, run = late * SWELL.beat + x * SWELL.x + z * SWELL.z + Math.sin(x * 1.9 - z * 1.3) * 0.7, much = SWELL.much * U.flow.value;
  current(x, y, z, late, U.flow.value, _c);
  const cx = (_c[0] + Math.sin(run) * much) * shelter, cy = _c[1] * shelter, cz = (_c[2] + Math.cos(run * 0.83) * 0.5 * much) * shelter;
  const dx = cx * g + Math.sin(beat * 1.7 + ph) * flutter, dz = cz * g + Math.cos(beat * 1.9 + ph) * flutter;
  out.x = x + dx; out.y = y + cy * g + Math.sin(beat * 2.3 + ph * 1.7) * flutter - (dx * dx + dz * dz) * 0.45; out.z = z + dz;
  [out.x, out.y, out.z] = pressedAt([out.x, out.y, out.z], perch.room);
  const turn = u * (2 - u) * drag * (cx * Math.sin(ph) + cz * Math.cos(ph) + Math.sin(beat * 1.3 + ph * 2.1) * shelter * 0.35), l = Math.hypot(tx, ty, tz) || 1;
  // Turning about the stalk tips the normal towards one edge: n - turn * (T x n).
  const ax = nx - (turn * (ty * nz - tz * ny)) / l, ay = ny - (turn * (tz * nx - tx * nz)) / l, az = nz - (turn * (tx * ny - ty * nx)) / l, m = Math.hypot(ax, ay, az) || 1;
  out.nx = ax / m; out.ny = ay / m; out.nz = az / m;
  return out;
}

/**
 * Leaf surface. Colours are sRGB hex.
 * old, mid, young: upper side by age.  back: underside.  stem: stems and petioles.  rib: midrib and veins.
 * veins: side veins per half, 0 for none.  slope: how far veins sweep forward.  veinAmount 0..1.  blister: relief height in units.  parallel: long veins (grasses).
 * trans: 0 opaque .. 0.7 thin glowing blade.  rough: roughness.  gloss: specular under water (dry parts always get full gloss * dryGloss).
 * vary: per-plant brightness spread.  damage: share of yellowed or eaten leaves.  holes: punch them out (big leaves only).
 * sway: false for still parts.  flutter: tip movement in units.  drag, soft, half: see swayAt and giveOf.  part: see pushed in core/touch.js. iSeed.w holds the plant's shelter from the current, see packRoom.  ceiling: highest y vertices may reach (surface-trailing leaves).
 * surf: (xz) => water height node; with `float` the plant rides on it, with `ceiling` blades trail just under it.  whip: extra ripple running down ribbons.  drift: slow wandering of floaters.
 * depth: how much baked ao darkens the colour.  algae: dark film on old leaves.  comb: cuts a blade into a moss frond, value = branches per half width.  sori: fern spore dots.
 * broad: large leaves seen close: hue spread, tone gradients and veins that show against the light.
 * see: 0..1, how much of what lies behind shows through the thin parts.  fine: thread-like blades whose tips fade out instead of tapering below a pixel.
 * wide: how much broader the remaining blades get where the short mesh leaves many out.  The material's `shortAt` uniform must equal that of its geometry.
 * skin: leaves worth a close look get the baked skin of skin.js: cells, a net of small veins, matt veins on a glossy blade, uneven margins. { lance: [a, b] of the outline, cut smooth between the rows of blades with `trim`,
 *   bite, burn: share of leaves with a bitten margin or a dry tip, wavy: 0..1 unevenness of the margin, dust: 0..1 algae on old leaves }. All of it is gone where a leaf is less than 10 pixels wide.
 * sheen: optional hex, view-dependent tint (Bucephalandra).  extra: passed on to tankMaterial.
 */
export function leafMaterial(o) {
  const { veins = 0, slope = 0.35, veinAmount = 0.35, blister = 0, parallel = 0, trans = 0.45, rough = 0.6, gloss = 0.1, dryGloss = 1, vary = 0.35,
    damage = 0.03, holes = false, sway = true, flutter = 0.004, drag = 0, soft = 1, half = 0.02, part = 0.015, ceiling = null, sheen = null, surf = null, whip = 0, drift = 0, depth = 0.78, algae = 0.5, comb = false, sori = false, edge = 0.3, leafVary = 0.3, broad = false, see = 0, fine = false, wide: spread = 1, skin: own = null } = o;
  // Parts missing in the short mesh dissolve before it takes over: 0 all there .. 1 gone.
  const shortAt = uniform(0.0028), gone = (halfPx) => smoothstep(0.55, 1, halfPx.mul(2).div(shortAt));
  const t = lfN.y, asp = abs(lfN.w), age = auxN.y, stem = smoothstep(0.4, 0.6, auxN.w);
  // Across the true outline, which lies a little inside the mesh.
  const u = own ? lfN.x.mul(mix(varying(attribute('tangent', 'vec4').w).div(pow(t.max(1e-4), float(own.lance[0])).mul(pow(t.oneMinus().max(1e-4), float(own.lance[1]))).mul(asp).div(crest(...own.lance)).max(0.002)).clamp(1, 1.3), float(1), stem)).toVar() : lfN.x, au = abs(u);
  const pixels = float(2).div(vec2(dFdx(u), dFdy(u)).length().max(1e-4)).toVar(); // width of the blade on screen
  const face = dot(normalWorldGeometry, cameraPosition.sub(positionWorld)).greaterThanEqual(0);

  // Veins, antialiased and faded out before they alias.
  const line = (s, w) => { const f = fwidth(s).max(1e-4); return smoothstep(w, w.add(f.mul(1.5)), s.abs()).oneMinus().mul(f.mul(1.2).clamp(0, 1).oneMinus()); };
  let vein = line(u, float(0.05).mul(t.mul(0.6).oneMinus())).mul(0.9), relief = float(0), slopeS = float(0);
  const side = varying(tangentLocal), sideL = side.length().max(1e-5), halfW = varying(attribute('tangent', 'vec4').w).mul(sideL).max(0.004);
  const spot = own && vec2(auxN.z.mul(7.3).add(seedN.z.mul(3.1)), auxN.z.mul(4.7).add(seedN.z.mul(1.9))), at = own && vec2(lfN.x.mul(halfW), t.mul(sideL)).toVar();
  const low = own && texture(skin, at.mul(2).add(spot)).toVar(), near = own && texture(skin, at.mul(10).add(spot)).toVar(), close = own && smoothstep(10, 26, pixels).mul(stem.oneMinus()).toVar();
  if (veins) {
    const s = t.mul(veins).sub(au.pow(1.25).mul(slope * veins));
    // Side veins leave the midrib in turn, and none runs quite straight.
    const c = fract(own ? s.add(u.greaterThan(0).select(0.37, 0)).add(low.w.sub(0.5).mul(0.3)) : s).sub(0.5), fade = fwidth(s).mul(1.6).clamp(0, 1).oneMinus();
    vein = max(vein, line(c, float(0.045)).mul(au.mul(0.8).oneMinus()).mul(0.75).mul(fade));
    slopeS = sin(c.mul(6.2832)).mul(Math.PI * veins).mul(au.mul(3).clamp(0, 1)).mul(au.oneMinus().mul(3).clamp(0, 1)).mul(fade);
    relief = cos(c.mul(6.2832)).negate().mul(0.5).add(0.5).mul(au.mul(3).clamp(0, 1)).mul(au.oneMinus().mul(3).clamp(0, 1)).mul(fade);
  }
  if (parallel) vein = max(vein, line(fract(au.mul(parallel)).sub(0.5), float(0.07)).mul(0.6));
  vein = vein.mul(stem.oneMinus()).toVar();

  const pr = fract(auxN.z.mul(7.31).add(seedN.z.mul(13.7))); // one random per leaf and plant
  let front = mix(mix(hex(o.old), hex(o.mid), smoothstep(0.0, 0.42, age)), hex(o.young), smoothstep(0.55, 1.0, age));
  // A film of algae and dust, and a few leaves on their way out. Part of the plain tone, so that both are there from afar as well.
  const dust = surf ? float(0) : dusty(age, t).mul(stem.mul(-0.5).add(1)).toVar();
  if (!surf) front = mix(mix(front, DYING, comb ? 0 : smoothstep(0.95, 0.955, fract(pr.mul(63.1))).mul(smoothstep(0.65, 0.5, age)).mul(0.8).mul(natural)), FILM, dust).toVar();
  let sickly = float(0);
  let c = mix(front, hex(o.rib ?? o.back), vein.mul(veinAmount));
  c = mix(c, hex(o.back).mul(vein.mul(-0.25).add(1)), face.select(0, 0.75));
  const rim = smoothstep(0.8, 1, au).mul(fwidth(u).mul(2.5).clamp(0, 1).oneMinus()).mul(stem.oneMinus());
  // Few old leaves have holes: nearly round, with a thin brown rim and a yellow halo.
  const pr2 = fract(pr.mul(17.3)), torn = holes ? pr.greaterThan(0.9).and(pr2.greaterThan(0.45)).and(age.lessThan(0.4)).and(auxN.w.lessThan(0.5)).and(fwidth(t).lessThan(0.035)) : null;
  const hole = holes ? noiseIf(torn, vec3(u.mul(1.5), t.div(asp.max(0.02)).mul(1.5), pr.mul(90))) : null;
  const film = own ? low.z.sub(0.5).mul(2.4).mul(smoothstep(4, 9, pixels)) : algae || holes ? noiseIf(pixels.greaterThan(4), vec3(u.mul(4.5), t.mul(4.5).div(asp.max(0.02)).mul(0.5), pr.mul(37))).mul(smoothstep(4, 9, pixels)) : float(0);
  // Fate of this leaf: a bite (radius, 0 for none) at the margin, a dry tip (length, 0 for none).
  const p3 = own && fract(pr.mul(91.7)), p4 = own && fract(pr.mul(57.3)), R = own && age.lessThan(0.8).and(p3.lessThan(own.bite || 0)).select(p4.mul(0.022).add(0.014).min(asp.mul(sideL).mul(0.55)), 0);
  const bitten = own && (() => { const q = vec2(float(1).sub(u.mul(p4.greaterThan(0.5).select(1, -1))).mul(halfW), t.sub(p4.mul(0.55).add(0.2)).mul(sideL)); return min(q.length().sub(R), vec2(q.x, q.y.sub(R)).length().sub(R.mul(0.62))); })();
  const burnt = own && smoothstep(-0.05, 0.04, t.add(film.mul(0.06)).add(au.mul(0.04)).sub(1).add(p4.mul(0.09).add(0.02))).mul(p3.greaterThan(1 - (own.burn || 0)).select(0.9, 0)).mul(age.lessThan(0.75).select(1, 0)).mul(stem.oneMinus()).toVar();
  if (algae) c = mix(c, vec3(0.036, 0.052, 0.018), smoothstep(0.05, 0.5, film.add(t.mul(0.15))).mul(smoothstep(0.5, 0.05, age)).mul(algae));
  if (sori) {
    const N = 15, q = vec2(fract(t.mul(N)).sub(0.5).div(asp.mul(N)), au.sub(0.48)), on = smoothstep(0.24, 0.15, q.length()).mul(fwidth(t).mul(N * 1.5).clamp(0, 1).oneMinus()).mul(smoothstep(0.75, 0.6, age)).mul(smoothstep(0.4, 0.45, pr2)).mul(smoothstep(0.12, 0.2, t)).mul(smoothstep(0.93, 0.85, t));
    c = mix(c, vec3(0.085, 0.04, 0.012), on.mul(face.select(0.22, 0.95)));
    c = mix(c, vec3(0.075, 0.045, 0.016), smoothstep(0.84, 0.97, t.add(film.mul(0.12))).mul(smoothstep(0.55, 0.65, pr2))); // dying tips
  }
  if (damage) {
    const sick = smoothstep(1 - damage * 1.6, 1 - damage * 0.7, pr);
    const spots = noiseIf(sick.greaterThan(0), vec3(u.mul(2.2), t.mul(5), pr.mul(50))).mul(0.5).add(0.5);
    sickly = sick;
    c = mix(c, mix(vec3(0.3, 0.25, 0.07), vec3(0.19, 0.14, 0.04), smoothstep(0.45, 0.7, spots.add(t.mul(0.25)))), sick.mul(smoothstep(0.1, 0.5, spots.add(t.mul(0.4)))));
  }
  // Mottling, algae dust on old growth, and per-leaf, per-plant variation.
  c = c.mul(auxN.z.sub(0.5).mul(leafVary).add(1)).mul(seedN.x.sub(0.5).mul(vary).add(1));
  c = c.mul(mix(vec3(0.9, 1, 1.12), vec3(1.14, 1.02, 0.78), seedN.y.mul(0.7).add(fract(auxN.z.mul(5.7)).mul(0.3))));
  if (!surf) c = mix(c, FILM, dust.mul(film.mul(0.9)).clamp(0, 1)); // it lies in patches
  if (broad) { // no two leaves share a hue, and no leaf is one flat tone
    c = c.mul(mix(vec3(0.84, 0.98, 1.08), vec3(1.18, 1.04, 0.76), fract(auxN.z.mul(9.1).add(seedN.z.mul(5.3)))));
    c = c.mul(film.mul(0.28).add(t.sub(0.5).mul(0.3)).add(relief.sub(0.5).mul(0.22)).add(1));
  }
  if (own) {
    c = c.mul(near.x.sub(0.62).mul(close).mul(0.16).add(1)).mul(near.y.sub(0.12).mul(close).mul(0.18).add(1));
    const worn = smoothstep(0.5, 0.15, age); // old leaves carry a dusty film of algae between the veins, and small dead spots
    if (own.dust) c = mix(c, FILM.mul(film.mul(0.35).add(0.9)), smoothstep(0.35, 0.8, low.w.add(film.mul(0.25))).mul(vein.mul(-0.6).add(1)).mul(worn).mul(close).mul(own.dust));
    c = mix(c, vec3(0.05, 0.03, 0.013), smoothstep(0.76, 0.82, low.z).mul(worn).mul(close).mul(0.7));
    c = mix(c, vec3(0.075, 0.046, 0.02).mul(film.mul(0.5).add(1)), burnt);
    c = mix(c, vec3(0.07, 0.042, 0.018), smoothstep(0.006, 0.001, bitten).mul(R.greaterThan(0.001).select(0.8, 0)).mul(close));
  }
  c = c.mul(rim.mul(edge).add(1));
  c = mix(c, hex(o.stem ?? o.mid), stem.mul(0.9));
  c = mix(c, mix(vec3(0.05, 0.028, 0.012), surf ? vec3(0.33, 0.26, 0.17) : vec3(0.18, 0.13, 0.07), age), smoothstep(1.4, 1.6, auxN.w)); // roots: pale when young, then brown
  const cav = lfN.z, open = smoothstep(0.35, 0.95, cav);
  c = c.mul(cav.mul(depth).add(1 - depth)).mul(open.mul(t.mul(0.4).add(0.08)).mul(stem.oneMinus()).add(1.15)); // dark inside, bright tips
  let teeth = null;
  if (comb) { // one blade carries a whole feathery frond: side branches with toothed edges and uneven lengths
    const s = t.div(asp.max(0.02)).mul(comb).sub(au.mul(comb * 0.75)).add(u.greaterThan(0).select(0.5, 0)), row = floor(s), f = fract(s).sub(0.5).abs(), far = fwidth(s).mul(0.8).clamp(0, 1);
    const h0 = fract(sin(row.mul(12.99).add(auxN.z.mul(78.2)).add(u.greaterThan(0).select(4.1, 0))).mul(43758.5)), h = mix(h0, float(0.55), smoothstep(0.35, 0.9, far)), tooth = fract(au.mul(6).add(h));
    const w = tooth.mul(-0.16).add(0.44).mul(au.div(h.mul(0.6).add(0.45)).pow(2).oneMinus().max(0));
    c = mix(c, hex(o.young).mul(1.15), smoothstep(0.45, 1, t).mul(far.mul(-0.5).add(1)).mul(0.45)); // growing tips
    teeth = f.lessThan(mix(w, float(0.5), far)).and(au.lessThan(h.mul(0.6).add(0.45))).or(au.lessThan(t.mul(-0.05).add(0.075)));
    c = c.mul(mix(f.mul(-1.5).add(1.35), float(0.95), far)).mul(h.mul(0.5).add(0.75)).mul(au.mul(0.55).add(0.65));
  }
  // Blades only a few pixels wide: no noise, no shine, and the light of the whole clump instead of their own, or they flicker when the camera moves.
  const thin = comb ? float(0) : smoothstep(3, 1.2, pixels).mul(stem.oneMinus()).toVar();
  if (fine) c = c.mul(varying(leafTip).mul(smoothstep(0.7, 1, t)).mul(stem.oneMinus()).mul(-0.65).add(1)).mul(thin.mul(-0.15).add(1));
  if (holes) c = mix(mix(c, vec3(0.2, 0.17, 0.045), smoothstep(0.26, 0.37, hole).mul(0.4)), vec3(0.075, 0.038, 0.012), smoothstep(0.37, 0.42, hole).mul(0.9));
  // Far away the leaves of a plant lose veins, stains and undersides to one tone by age, or every step of the camera and the current would shuffle light and dark.
  const calm = smoothstep(comb ? 7 : 9, 2, pixels).mul(stem.oneMinus()).toVar();
  if (!holes) c = mix(c, front.mul(seedN.x.sub(0.5).mul(vary).add(1)).mul(cav.mul(depth * 0.6).add(1 - depth * 0.7)).mul(cav.mul(0.3).add(0.9)), calm.mul(smoothstep(0.1, 0.3, age)).mul(0.85));
  c = living(shaded(c, open.oneMinus()), smoothstep(0.6, 1, age)).mul(positionWorld.y.lessThan(WATER_Y).select(mix(1, 0.88, natural), 1)).toVar();

  if (sheen) {
    const v = normalize(cameraPosition.sub(positionWorld)), f = abs(dot(normalize(normalWorldGeometry), v)).oneMinus();
    c = c.add(hex(sheen).mul(f.mul(f).mul(0.35)).mul(stem.oneMinus()));
  }
  // Light through the blade: pigment absorbs along the path, so the thin web between the veins is bright and saturated,
  // midrib, veins, base and old thick leaves are dark.
  const wide = fwidth(u).mul(1.6).clamp(0, 1), peak = max(c.x, max(c.y, c.z)).max(0.004);
  const thick = mix(mix(exp(au.mul(au).mul(-22)).mul(t.mul(-0.65).add(1)), float(0.24), wide).mul(0.9).add(vein.mul(0.7)).add(t.oneMinus().mul(0.3)).add(age.oneMinus().mul(0.55)).sub(relief.sub(0.4).mul(broad ? 0.35 : 0.15)).add(film.mul(0.15)).add(own ? near.y.mul(0.45).sub(near.x.sub(0.62).mul(0.2)).add(vein.mul(0.6)).mul(close).add(burnt) : 0).max(0.05), float(0.65), calm.mul(0.7)).toVar();
  const glow = mix(pow(c.div(peak).mul(vec3(0.95, 1.03, 0.62)).max(0.02), vec3(thick.mul(0.9).add(0.75))).mul(peak).mul(exp(thick.mul(-1.25))).mul(2.7), through(c, thick).mul(2.3), natural).mul(stem.mul(0.85).oneMinus()).mul(max(float(trans), sickly.mul(0.6)));
  const dry = smoothstep(WATER_Y - 0.02, WATER_Y + 0.04, positionWorld.y);
  const opts = {
    name: o.name || 'leaf', color: c, translucency: glow, ao: mix(pow(cav, float(0.65)), float(0.8), calm.mul(0.5)),
    roughness: float(rough).add(face.select(0, 0.25)).add(vein.mul(0.1)).add(auxN.z.sub(0.5).mul(0.1)).sub(rim.mul(0.12)).add(own ? vein.mul(0.22).add(near.y.mul(0.1)).sub(near.x.sub(0.62).mul(0.12)).mul(close).add(burnt.mul(0.3)) : 0), specular: face.select(1, 0.35).mul(mix(float(gloss).mul(rim.mul(1.5).add(1)), float(dryGloss), dry)),
    ...o.extra,
  };
  if (blister) { // slope of the quilted surface, worked out directly: screen derivatives would leave a row of dots along every vein
    const N = normalize(normalWorldGeometry), A = side.div(sideL), rib = exp(au.mul(-14)).mul(broad ? 6.5 : 5).sub(broad ? smoothstep(0.74, 1, au).mul(4) : 0).mul(fwidth(u).mul(6).clamp(0, 1).oneMinus()).add(broad ? fwidth(u).mul(6).clamp(0, 1).mul(au.mul(2.5).min(1)).mul(5) : 0); // a groove along the midrib, and a rim that rolls under; from afar only the fold is left, one half lighter than the other
    const du = sign(u).mul(slopeS.mul(au.max(0.01).pow(0.25)).mul(-1.25 * slope).add(rib)), dt = slopeS;
    const relieved = N.sub(A.mul(du.div(halfW)).add(cross(N, A).mul(dt.div(sideL))).mul(stem.oneMinus()).mul(blister));
    opts.normal = normalize(sway && drag ? relieved.sub(A.mul(varying(leafTurn))) : relieved);
  }
  if (own) opts.normal = (opts.normal ?? normalize(normalWorldGeometry)).add(bumpNormal(near.x.mul(0.00014).sub(near.y.mul(0.00028))).sub(normalize(normalWorldGeometry)).mul(close));
  {
    const clump = normalize(normalize(cameraPosition.sub(positionWorld)).mul(0.8).add(vec3(0, 0.3, 0))).mul(face.select(1, -1)); // tankMaterial turns it back
    opts.normal = normalize(mix(opts.normal ?? normalize(normalWorldGeometry), clump, comb ? calm.mul(0.75) : thin.mul(0.75)));
    const dull = max(thin, calm); opts.roughness = mix(opts.roughness, float(0.95), dull); opts.specular = opts.specular.mul(dull.oneMinus());
  }
  if (holes) {
    opts.mask = hole.lessThan(0.46);
  }
  if (teeth) opts.mask = teeth;
  if (own) { // the outline between the rows, uneven as grown margins are, and the bites
    const f = t.mul(sideL).mul(34).add(auxN.z.mul(40)).add(u.greaterThan(0).select(2, 0)), whole = au.lessThan(sin(f).add(sin(f.mul(2.3))).mul(0.25).add(0.5).mul(close).mul(-0.07 * (own.wavy ?? 0.5)).add(1)).and(bitten.greaterThan(0).or(R.lessThan(0.001))).or(stem.greaterThan(0.5));
    opts.mask = opts.mask ? opts.mask.and(whole) : whole;
  }
  if (sway) {
    const blade = auxN.w.oneMinus().max(0), along = lfN.y.mul(blade), size = tangentLocal.length(), arm = lfN.x.mul(blade).mul(attribute('tangent', 'vec4').w); // arm: from the midrib to here, in blade lengths
    const calm = (a) => smoothstep(0.5, 2, float(a).div(leafPixel)); // a flutter smaller than a pixel would only make it flicker
    const at = (t, last) => {
      const s = swayAt({ t, last, p: leafRest, f: broad ? auxN.x : auxN.x.mul(afar().mul(-0.55).add(1)), ph: auxN.z.mul(43).add(seedN.y.mul(6.28)), along, size, shelter: shelterN, push: givesWay(leafRest.sub(tangentLocal.mul(arm)), auxN.x.div(auxN.x.add(half)), last, stiffOf(soft), part), tip: along.mul(along).mul(flutter).mul(calm(flutter)), drag, whip: whip ? calm(whip * 0.5).mul(whip) : 0, drift });
      return { turn: s.turn, d: drag ? s.d.add(normalize(normalLocal).mul(arm).mul(size).mul(s.turn)).sub(tangentLocal.mul(arm).mul(s.turn.mul(s.turn).mul(0.5))) : s.d };
    };
    opts.position = Fn(() => {
      leafRest.assign(positionLocal); leafPixel.assign(halfPixel(leafRest));
      const s = at(U.time, false);
      leafMoved.assign(s.d); if (drag) leafTurn.assign(s.turn);
      let q = leafRest.add(leafMoved);
      const wave = surf ? surf(q.xz).x : float(0);
      if (ceiling !== null) { // near the surface it rides on the ripples, and what would break through is bent under softly; what lies afloat stays up however hard the current pulls
        const roof = wave.add(ceiling), afloat = smoothstep(WATER_Y - 0.4, WATER_Y - 0.08, leafRest.y), y = q.y.sub(leafMoved.y.mul(afloat)).add(wave.mul(smoothstep(WATER_Y - 0.8, WATER_Y - 0.12, leafRest.y))), h = max(float(0.06).sub(abs(y.sub(roof))), 0).toVar();
        q = vec3(q.x, min(y, roof).sub(h.mul(h).div(0.24)), q.z);
      }
      else if (surf) q = q.add(vec3(0, wave, 0));
      leafHeld.assign(pressed(q.add(swell(gone(leafPixel), spread, fine)).toVar(), leafRoom));
      return leafHeld;
    })();
    // Last frame's place keeps moving leaves sharp in the temporal filter, also from afar: there it is a small part of a pixel, but the filter gathers many frames.
    opts.prevWorld = positionWorld.add(Fn(() => { return at(U.time.sub(U.dt), true).d.sub(leafMoved).mul(slack(leafHeld, leafRoom)); })());
  }
  if (!sway) opts.position = Fn(() => { leafPixel.assign(halfPixel(positionLocal)); return pressed(positionLocal.add(swell(gone(leafPixel), spread, fine)).toVar(), leafRoom); })();
  const m = tankMaterial(opts);
  m.shortAt = shortAt;
  if (own) m.maskShadowNode = bool(true); // nobody sees a bite in the shadow, and shadows without holes are cheaper
  // See-through by chance: a changing share of the pixels is left out and the temporal filter melts it into real transparency. Never in shadows.
  // Leaves that go do so one after the other, each within a short stretch, so that few are ever noisy.
  const turn = fract(auxN.z.mul(41.7).add(seedN.z.mul(13.3))).mul(0.85);
  let kept = lfN.w.lessThan(0).select(smoothstep(turn, turn.add(0.15), gone(varying(leafPixel))).oneMinus(), 1);
  if (see) {
    const against = smoothstep(0, 0.7, normalize(positionWorld.sub(cameraPosition)).y);
    kept = kept.mul(smoothstep(1.25, 0.2, thick).mul(against.mul(0.45).add(0.65)).mul(rim.mul(0.3).add(1)).mul(stem.oneMinus()).mul(see * 0.3).min(0.3).mul(smoothstep(8, 16, pixels)).oneMinus());
  }
  const shift = floor(vec2(auxN.z.mul(61), seedN.z.mul(83).add(auxN.z.mul(17)))), noise = fract(interleavedGradientNoise(screenCoordinate.xy.add(shift)).add(U.frame.mul(0.61803)));
  m.maskNode = m.maskNode.and(path.mirrorOn.greaterThan(0.5).select(kept.greaterThan(0.5), noise.lessThan(kept)));
  return m;
}

/** Oxygen beads clinging to leaves. iSeed = (flex, flutter phase / 50, whole: leaf length * 100, fraction: flutter amplitude * 100, whole: give * 1000, fraction: shelter) of their host point. */
export function pearlMaterial() {
  const at = (t, last) => swayAt({ t, last, p: leafRest, f: seedN.x, ph: seedN.y.mul(50), along: float(0), size: floor(seedN.z).div(100), shelter: fract(seedN.w), push: pushed(leafRest, floor(seedN.w).div(1000), last), tip: fract(seedN.z).div(100) }).d;
  const v = normalize(cameraPosition.sub(positionWorld)), n = normalize(normalWorldGeometry), f = abs(dot(n, v)).oneMinus();
  return tankMaterial({
    name: 'pearl', color: vec3(0.05, 0.06, 0.055).add(f.pow(2.5).mul(0.55)), roughness: float(0.08), specular: float(1), solid: true,
    emissive: U.skyColor.mul(smoothstep(0.55, 0.95, n.y).mul(0.22).add(f.pow(4).mul(0.05))),
    position: Fn(() => { leafRest.assign(positionLocal); leafMoved.assign(at(U.time, false)); leafHeld.assign(pressed(leafRest.add(leafMoved).toVar())); return leafHeld; })(), prevWorld: positionWorld.add(at(U.time.sub(U.dt), true).sub(leafMoved).mul(slack(leafHeld))),
  });
}
