// Geometry generators and materials for the underwater species. Each make* returns a Foliage (one plant variant).
import { Fn, Loop, abs, attribute, color, cos, dFdx, dFdy, float, floor, fract, int, interleavedGradientNoise, max, mix, normalWorldGeometry, positionWorld, screenCoordinate, select, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4, mx_noise_float } from 'three/tsl';
import { Foliage, SHAPE, V, bumpNormal, halfPixel, leafMaterial, noiseIf, pearlMaterial } from './leaf.js';
import { tankMaterial } from '../core/material.js';
import { U } from '../core/env.js';
import { living } from './natural.js';
import { FILTER, WATER_Y } from '../config.js';
import { bake } from '../core/bake.js';
import { hash1, hash2, rng } from '../core/noise.js';

const GA = 2.39996;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));

// ---------------------------------------------------------------- stem plants
/**
 * A stem with whorls. o: H height, node spacing, whorl leaves per node, leaf(f, at, T, R, info) builder, lean, wander,
 * strip fraction of bare lower stem, shoots count of side shoots, flex at the top.
 */
function stemPlant(o) {
  const f = new Foliage(), r = rng(o.seed);
  const grow = (at, dir, H, y0, depth, ageBase) => {
    const n = Math.max(3, Math.round(H / 0.22)), pts = [at], fl = [], seg = H / n;
    const bend = r() * 6.28, amt = o.wander * (0.5 + r());
    let T = V.norm(dir), p = at;
    const flexAt = (q) => o.flex * (Math.max(0, q[1]) / o.H) ** 2;
    fl.push(flexAt(p));
    for (let i = 1; i <= n; i++) {
      T = V.norm(V.add(V.add(T, [Math.cos(bend + i * 0.7) * amt, 0, Math.sin(bend + i * 0.7) * amt]), [0, 1, 0], depth ? 0.32 : 0.1));
      p = V.add(p, T, seg); pts.push(p); fl.push(flexAt(p));
    }
    const at2 = (s) => { const k = Math.min(n - 1e-6, Math.max(0, s / seg)), i = Math.floor(k); return [V.mix(pts[i], pts[i + 1], k - i), V.norm(V.add(pts[i + 1], pts[i], -1))]; };
    f.tube({ pts, r0: o.r * (depth ? 0.75 : 1), r1: o.r * 0.5, sides: 3, flex: fl.length === 2 ? [fl[0], fl[1]] : fl, ao: [depth ? 0.6 : 0.4, 1], age: 0.5 });
    if (!depth) f.hard.push({ pts, w: pts.map(() => o.r), chain: true });
    // Nodes tighten towards the tip.
    let s = depth ? o.node * 0.6 : Math.max(o.node, H * o.strip * (0.7 + r() * 0.5)), k = Math.floor(r() * 4), yaw = r() * 6.28;
    while (s < H) {
      const e = clamp(s / H), fromTip = (H - s) / o.node;
      const [q, D] = at2(s), top = clamp(1 - fromTip / 7);
      const lost = !depth && e < o.strip + 0.25 && r() < 0.35;
      if (!lost) for (let i = 0; i < o.whorl; i++) {
        const a = yaw + (i / o.whorl) * 6.2832 + (r() - 0.5) * 0.25;
        const X = V.perp(D), Z = V.cross(D, X), R = V.norm([0, 1, 2].map((c) => X[c] * Math.cos(a) + Z[c] * Math.sin(a)));
        const y = clamp(q[1] / o.H);
        o.leaf(f, q, D, R, { top, e, y, r, rnd: r(), age: clamp(lerp(0.02, 0.6, clamp(e * 1.1)) + top * 0.45 + (r() - 0.5) * 0.12), ao: lerp(0.08, 1, clamp(y * 1.12) ** 1.4) , flex: flexAt(q), depth });
      }
      if (!depth && e < 0.3 && q[1] < 0.5 && r() < 0.3) { // a root from the node finds the soil
        const a = r() * 6.28, l = 0.05 + r() * 0.12;
        f.tube({ pts: [q, [q[0] + Math.cos(a) * l * 0.7, q[1] * 0.6, q[2] + Math.sin(a) * l * 0.7], [q[0] + Math.cos(a) * l, -0.04, q[2] + Math.sin(a) * l]], r0: 0.0032, r1: 0.0016, age: 0.5 + r() * 0.5, far: 0, root: true, ao: [0.8, 0.8] });
      }
      if (!depth && o.shoots && e > 0.3 && e < 0.86 && r() < (o.shoots * o.node) / (H * 0.56)) {
        const a = yaw + r() * 6.28, L = Math.min(H * (1 - e) * (0.55 + r() * 0.5), 1.3) + 0.12;
        grow(q, V.norm([Math.cos(a) * 0.75, 0.8, Math.sin(a) * 0.75]), L, q[1], 1, 0.4);
      }
      k++; yaw += Math.PI / o.whorl + (r() - 0.5) * 0.12;
      s += o.node * lerp(1, 0.28, clamp(1 - fromTip / 6)) * (0.85 + r() * 0.3);
    }
    // Bud: a few small leaves folded together.
    const [q, D] = at2(H - 1e-4), X = V.perp(D);
    for (let i = 0; i < Math.min(4, o.whorl * 2); i++) { const R = V.rot(X, D, i * 1.57 + yaw); o.leaf(f, q, D, R, { top: 1.25, e: 1, y: clamp(q[1] / o.H), r, rnd: r(), age: 1, ao: 1, flex: flexAt(q), depth }); }
  };
  const l = o.lean || 0, a = r() * 6.28;
  grow([0, -0.05, 0], [Math.cos(a) * l, 1, Math.sin(a) * l], o.H, 0, 0, 0);
  return f;
}
const outward = (D, R, ang) => V.norm(V.add(V.add([0, 0, 0], D, Math.cos(ang)), R, Math.sin(ang)));

const smallLeaf = (L, W, shape, o = {}) => (f, at, D, R, i) => {
  const k = lerp(1, 0.42, clamp(i.top) ** 1.4) * (0.78 + i.rnd * 0.4) * (i.depth ? 0.85 : 1) * lerp(1.22, 0.86, i.e);
  const ang = lerp(o.low ?? 1.65, 0.45, clamp(i.top)) + (i.r() - 0.5) * 0.35;
  const dir = outward(D, R, i.top > 1.1 ? 0.22 : ang);
  f.blade({ at, dir, up: V.add(D, R, -0.2), L: L * k, W: W * k, shape, nx: i.r() < 0.5 ? 2 : 1, ts: o.ts, trim: !!o.trim, fold: 0.34 + i.rnd * 0.2, camber: i.rnd * 0.3, curl: (o.curl ?? 0.5) * (1 - clamp(i.top)) + (i.top > 0.8 ? -0.2 : 0),
    twist: (i.r() - 0.5) * 0.7, bend: (i.r() - 0.5) * 0.3, age: i.age, rnd: i.rnd, ao: [i.ao * 0.75, i.ao], flex: [i.flex, i.flex + 0.004], far: (i.ao > 0.45 && i.rnd < 0.8) || i.rnd < 0.25 ? 1 : 0 });
};
export const makeRotala = (seed, H, o = {}) => stemPlant({ seed, H, node: 0.079, whorl: 2, r: 0.0075, lean: 0.14, wander: 0.07, strip: 0.28, shoots: 2.4, flex: 0.02 + H * H * 0.013,
  leaf: smallLeaf(0.195, 0.056, SHAPE.lance(0.55, 0.9), { ts: [0, 0.09, 0.34, 0.7, 1] }), ...o });
export const makeStaurogyne = (seed, H) => stemPlant({ seed, H, node: 0.075, whorl: 2, r: 0.011, lean: 0.35, wander: 0.09, strip: 0.05, shoots: 1.2, flex: 0.012,
  leaf: smallLeaf(0.27, 0.095, SHAPE.lance(0.8, 0.9), { ts: [0, 0.1, 0.32, 0.6, 0.85, 1], low: 1.35, curl: 0.7, trim: true }) });
export const makePogostemon = (seed, H) => stemPlant({ seed, H, node: 0.1, whorl: 7, r: 0.012, lean: 0.06, wander: 0.025, strip: 0.2, shoots: 0.9, flex: H * H * 0.009,
  leaf: (f, at, D, R, i) => {
    const k = lerp(1, 0.35, clamp(i.top) ** 1.5) * (0.85 + i.rnd * 0.3);
    f.blade({ at, dir: outward(D, R, i.top > 1.1 ? 0.2 : lerp(1.25, 0.45, clamp(i.top))), up: D, L: 0.24 * k, W: 0.017, shape: SHAPE.lance(0.3, 0.7), nx: 1, ny: 3, curl: lerp(0.35, -0.5, clamp(i.top)),
      age: i.age, rnd: i.rnd, ao: [i.ao * 0.7, i.ao], flex: [i.flex, i.flex + 0.006] });
  } });
export const makeLimnophila = (seed, H) => stemPlant({ seed, H, node: 0.175, whorl: 7, r: 0.011, lean: 0.12, wander: 0.055, strip: 0.2, shoots: 0.6, flex: H * H * 0.013,
  leaf: (f, at, D, R, i) => {
    const k = lerp(1, 0.32, clamp(i.top) ** 1.4) * (0.85 + i.rnd * 0.3), L = 0.2 * k;
    const dir = outward(D, R, i.top > 1.1 ? 0.2 : lerp(1.4, 0.5, clamp(i.top))), S = V.norm(V.cross(dir, D)), N = V.cross(S, dir);
    const fl = i.flex + 0.004;
    f.thread(at, dir, S, N, L, 0.009, i.depth ? 2 : 3, { age: i.age, rnd: i.rnd, ao: i.ao, flex: fl });
  } });

/** Fine-leaved stem for the far end of the path: leaves half the size of Rotala, so it reads as distance. */
export const makeMist = (seed, H) => stemPlant({ seed, H, node: 0.08, whorl: 5, r: 0.0055, lean: 0.16, wander: 0.08, strip: 0.12, shoots: 1.6, flex: 0.02 + H * H * 0.013,
  leaf: (f, at, D, R, i) => {
    const k = lerp(1, 0.4, clamp(i.top) ** 1.4) * (0.8 + i.rnd * 0.4);
    f.blade({ at, dir: outward(D, R, i.top > 1.1 ? 0.2 : lerp(1.3, 0.45, clamp(i.top))), up: D, L: 0.105 * k, W: 0.017, far: i.rnd < 0.45 ? 1 : 0, shape: SHAPE.lance(0.35, 0.75), nx: 1, ny: 2, curl: 0.3, age: i.age, rnd: i.rnd, ao: [i.ao * 0.75, i.ao], flex: [i.flex, i.flex + 0.004] });
  } });

// ---------------------------------------------------------------- carpets
/** Carpet edge pressed flat against the pane: runners and pale roots creep down from the origin. Lies in the xy plane, seen from +z. */
export function makeSpill(seed, { runners = 3, drop = 0.24, wide = 0.2, roots = 3, straps = 0, rise = 0.07 } = {}) {
  const f = new Foliage(), r = rng(seed), Z = [0, 0, 1], z = () => (r() - 0.5) * 0.003;
  const flat = (p, a, L, W, o = {}) => f.blade({ at: [p[0], p[1], z()], dir: [Math.sin(a), Math.cos(a), 0], up: Z, L, W, shape: SHAPE.round, round: true, nx: 2, ny: 6, fold: 0, far: r() < 0.6 ? 1 : 0, age: 0.15 + r() * r() * 0.8, rnd: r(), ao: [clamp(0.75 + p[1] * 2.2) * 0.7, clamp(0.85 + p[1] * 2.2)], ...o });
  const creep = (p, a, n, step, r0, leafy) => {
    const pts = [p];
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * (leafy ? 0.75 : 0.9); a += (Math.PI - a) * 0.12;
      p = [p[0] + Math.sin(a) * step, p[1] + Math.cos(a) * step, 0]; pts.push(p);
      if (leafy) for (const s of [-1, 1]) if (r() > 0.18) flat(p, a + s * (0.9 + r() * 0.8), (0.036 + r() * 0.03) * (1 - (i / n) * 0.45), 0.03 + r() * 0.018);
      if (!leafy && i > 1 && i < n - 2 && r() < 0.3) creep(p, a + (r() < 0.5 ? -0.8 : 0.8), 3, step * 0.8, r0 * 0.6, false);
    }
    // Flat strip, not a tube: there is only a hair of room between soil and glass.
    for (let i = 0; i < pts.length - 1; i++) { const d = V.norm(V.add(pts[i + 1], pts[i], -1)); f.blade({ at: pts[i], dir: d, up: Z, L: step * 1.15, W: r0 * 2, shape: () => 1, nx: 1, ny: 1, fold: 0, age: 0.5, ao: [1, 1] }); f.a.splice(-16, 16, ...Array(4).fill([0, 0.5, 0.5, leafy ? 1 : 2]).flat()); }
  };
  for (let i = 0; i < runners; i++) creep([(r() - 0.5) * wide * 2, 0.05, 0], Math.PI + (r() - 0.5) * 1.3, 1 + Math.floor(r() * 2), 0.045, 0.0035, true);
  for (let i = 0; i < runners * 2 + rise * 60; i++) flat([(r() - 0.5) * wide * 2.4, 0.02 + r() * r() * rise], r() * 6.28, 0.04 + r() * 0.03, 0.042); // closed lip above the soil line
  for (let i = 0; i < roots; i++) creep([(r() - 0.5) * wide * 2, 0.0, 0], Math.PI + (r() - 0.5) * 0.7, 3 + Math.floor((drop / 0.05) * (0.4 + r() * 0.8)), 0.045, 0.0022, false);
  for (let i = 0; i < straps; i++) flat([(r() - 0.5) * wide, 0.06], (r() < 0.5 ? -1 : 1) * (1.25 + r() * 0.6), 0.28 + r() * 0.25, 0.05, { age: 0.35 + r() * 0.4, ao: [0.9, 1], shape: SHAPE.lance(0.45, 0.8), round: false, ny: 7, bend: (r() - 0.5) * 0.8 });
  return f;
}
/** A creeping Monte Carlo runner with upright shoots. run: number of nodes of a long one that sets out along +x over bare sand. */
export function makeMonteCarlo(seed, run = 0) {
  const f = new Foliage(), r = rng(seed), leaf = (at, D, R, top, ao, y) => {
    const L = lerp(0.05, 0.03, top) * (0.75 + r() * 0.5), ny = r() < 0.5 ? 4 : 3;
    f.blade({ at, dir: outward(D, R, lerp(1.35, 0.6, top)), up: D, L, W: L * 0.86, shape: SHAPE.round, round: true, ny, nx: r() < 0.45 ? 2 : 1, far: ao > 0.6 ? (ny > 3 ? [0, 1, 3, 4] : -1) : 0, fold: 0.4, curl: 0.35 * (r() - 0.2), twist: (r() - 0.5) * 0.6,
      age: clamp(0.25 + y * 3.2 + top * 0.35 + (r() - 0.5) * 0.25), rnd: r(), ao: [ao * 0.7, ao], flex: [y * 0.07, y * 0.07 + 0.005] });
  };
  const shoot = (at, dir, n, depth) => {
    let p = at, T = V.norm(dir), yaw = r() * 3; const pts = [p];
    for (let i = 0; i < n; i++) {
      T = V.norm(V.add(T, [(r() - 0.5) * 0.5, depth ? 0.25 : run ? -T[1] : (r() - 0.45) * 0.3, (r() - 0.5) * (run && !depth ? 0.75 : 0.5)]));
      p = V.add(p, T, (run && !depth ? 0.062 : 0.042) * (0.8 + r() * 0.5)); if (p[1] < 0.004) p[1] = 0.004; pts.push(p);
      const X = V.perp(T), Z = V.cross(T, X), top = i === n - 1 ? 1 : 0, y = clamp(p[1]);
      for (const s of [0, Math.PI]) { const a = yaw + s; leaf(p, T, V.add([X[0] * Math.cos(a), X[1] * Math.cos(a), X[2] * Math.cos(a)], Z, Math.sin(a)), top, clamp(0.35 + y * 7), y); }
      yaw += 1.57 + (r() - 0.5) * 0.4;
      if (!depth && r() < (run ? 0.45 * (1 - i / n) : 0.6)) shoot(p, [(r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9], 1 + Math.floor(r() * 3), 1);
    }
    f.tube({ pts, r0: 0.004, r1: 0.003, sides: 3, ao: [0.4, 0.8], age: 0.5, far: 0 });
  };
  if (run) { shoot([0, 0.008, 0], [1, 0, 0], run, 0); return f; }
  const a = r() * 6.28; shoot([Math.cos(a) * -0.08, 0.01, Math.sin(a) * -0.08], [Math.cos(a), 0.12, Math.sin(a)], 4, 0);
  return f;
}
/** A tuft of thread-like culms. */
export function makeHairgrass(seed, H, count, spread) {
  const f = new Foliage(), r = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * spread, L = H * (0.45 + r() * 0.65), out = 0.12 + r() * 0.5 * (0.4 + d / spread);
    const yaw = a + (r() - 0.5) * 1.6, dir = V.norm([Math.cos(yaw) * out, 1, Math.sin(yaw) * out]);
    const up = V.norm([-Math.cos(yaw), out, -Math.sin(yaw)]);
    f.blade({ at: [Math.cos(a) * d, -0.03, Math.sin(a) * d], dir, up, L, W: 0.0058 + r() * 0.0026, shape: (t) => Math.max(0.03, (1 - t * t) ** 0.8), nx: 1, ts: [0, 0.28, 0.52, 0.72, 0.88, 1], far: i % 5 < 2 ? [0, 3, 5] : 0, curl: 0.15 + r() * r() * 1.3, curlPow: 1.8,
      bend: (r() - 0.5) * 0.5, age: r() < 0.05 ? 0 : 0.3 + r() * 0.65, rnd: r(), ao: [0.22, 1], flex: [0, L * L * 0.12] });
  }
  return f;
}

// ---------------------------------------------------------------- rosettes
export function makeCrypt(seed, { n = 13, L = 0.85, W = 0.2, lift = 0.95, ny = 18, shape = SHAPE.lance(0.45, 0.95) } = {}) {
  const f = new Foliage(), r = rng(seed);
  for (let i = 0; i < n; i++) {
    const y = i / (n - 1), yaw = i * GA + (r() - 0.5) * 0.5, k = lerp(1, 0.55, Math.max(0, y - 0.55) / 0.45) * (0.75 + r() * 0.4);
    const el = lerp(lift - 0.6, lift + 0.42, y) + (r() - 0.5) * 0.25, pl = lerp(0.55, 0.3, y) * k * L * 1.05;
    const base = [Math.cos(yaw) * 0.025, 0, Math.sin(yaw) * 0.025];
    const d0 = V.polar(yaw, Math.min(1.45, el + 0.35)), d1 = V.polar(yaw + (r() - 0.5) * 0.3, el);
    const m = V.add(base, d0, pl * 0.5), e = V.add(m, d1, pl * 0.5), fl = (q) => 0.05 * Math.max(0, q[1]) ** 2;
    f.open(base);
    f.tube({ pts: [base, m, e], r0: 0.013, r1: 0.009, flex: [0, fl(m), fl(e)], ao: [0.25, 0.8], age: y, rnd: r() });
    const a = V.cross(d1, [0, 1, 0]), up = V.norm(V.cross(V.norm(a), d1));
    f.blade({ at: e, dir: d1, up, L: L * k, W: W * k * (0.85 + r() * 0.3), trim: true, shape, round: 0.4, nx: 4, ny, fold: 0.16 + r() * 0.12, camber: r() < 0.3 ? 0.25 : -0.28 - r() * 0.3, curl: lerp(1.35, 0.55, y) * (0.7 + r() * 0.5), curlPow: 1.6,
      bend: (r() - 0.5) * 0.6, twist: (r() - 0.5) * 0.9, ruffle: W * 0.1 * k, waves: ny * (0.13 + r() * 0.06), phase: r() * 6.28, walk: true, cord: 0.12, age: clamp(y * 0.95 + (r() - 0.5) * 0.15), rnd: r(), ao: [0.55, 1], flex: [fl(e), fl(e) + 0.05] });
    f.close();
  }
  return f;
}
/**
 * Eelgrass crown. Long ribbons rise, meet the surface in a wide soft curve and lie along its underside, trailing round the filter's direction, some across it.
 * Shorter ones never get there and stand or lean at their own height; one or two old brown ones hang. Hs: height of the water surface above the root.
 * open(x, y, z): free distance to wood and stone, seen from the root. Ribbons bend round what is in their way, or end before it.
 */
export function makeVallisneria(seed, Hs, open = () => 9) {
  const f = new Foliage(), r = rng(seed), n = 11 + Math.floor(r() * 5), down = Math.atan2(FILTER.dz, FILTER.dx), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  for (let i = 0; i < n; i++) {
    const yaw = i * GA + (r() - 0.5) * 0.6, y = i / n, inner = y > 0.72, afloat = !inner && r() < 0.52, old = !inner && !afloat && r() < 0.18, soft = r(); // soft: how limp the blade is
    const c = Hs - 0.04 - r() * 0.03, R = Math.min(Hs * 0.55, 0.6 + soft * 1.7), lie = old ? -0.5 - r() * 0.5 : 0.35 + (1 - soft) * 0.85, trail = 0.5 + r() ** 1.4 * 2.6, stop = 0.08 + r() * 0.7;
    let len = afloat ? c + 0.57 * R + trail : Hs * (inner ? 0.18 + r() * 0.35 : 0.45 + r() * 0.6), rise = len * (old ? 0.55 : 0.1 + r() * 0.4), start = 1.28 + r() * 0.22, off = (r() + r() + r() - 1.5) * 1.3, w0 = r() * 6.28, wl = 1.6 + r() * 2.6, amp = 0.05 + soft * 0.13;
    // The way of the ribbon in small steps: el is how steeply it climbs, turn where it heads.
    const from = [Math.cos(yaw) * 0.035, -0.03, Math.sin(yaw) * 0.035], ds = 0.02, way = [from], load = [0]; let n2 = Math.ceil(len / ds), was = null, dir = null, n3 = n2;
    for (let k = 0, p = from; k < n2; k++) {
      const q = k * ds, loose = ease(q / (Hs * 0.5)), left = (c - p[1]) / R, own = 1 - ease(q / (Hs * (0.35 + soft * 0.4)));
      const el = Math.min(lerp(start, lie, afloat ? 0 : ease((q - rise) / (old ? 0.9 : (len - rise) * 1.1))) + Math.sin(q * wl - w0) * amp * loose, left > 0 ? Math.acos(1 - Math.min(1, left)) : left * 0.8); // the last: steepest climb that still turns level in time
      const turn = down + off + Math.sin(q * 0.7 + w0) * 0.3 * loose + Math.sin(q * wl + w0 * 2) * amp * 1.4 * loose;
      let x = lerp(Math.cos(turn), Math.cos(yaw), own), z = lerp(Math.sin(turn), Math.sin(yaw), own);
      const way2 = ease(z > 0 ? (0.6 - p[2]) / 0.8 : (p[2] + 0.5) / 0.6); z *= way2; x += Math.cos(down) * (1 - way2) * 0.9; // wood in front, glass behind: there it turns downstream
      const m = Math.hypot(x, z) || 1, h = Math.cos(el) / (m + own * (1 - m)); let d = [x * h, Math.sign(el) * Math.sqrt(Math.max(0, 1 - (h * m) ** 2)), z * h];
      const ahead = V.add(p, was ?? d, 0.12), room = q > 0.25 ? open(...ahead) : 9;
      if (room < (left < 0.1 ? stop : 0.03)) { n3 = k; break; } // what lies on the surface ends short of the rock, each at its own distance
      if (room < 0.5) { const e = 0.08, g = [0, 1, 2].map((c) => { const a = [...ahead]; a[c] += e; return (open(...a) - room) / e; }); d = V.add(d, g, 1.1 * (1 - room / 0.5)); }
      if (was) d = V.add(V.add([0, 0, 0], was, 0.88), V.norm(d), 0.12);
      d = V.norm(d); const top = left > 0 ? Math.sqrt(1 - Math.max(0, 1 - left) ** 2) : left * 0.8;
      if (d[1] > top) { const g = Math.sqrt(1 - top * top) / (Math.hypot(d[0], d[2]) || 1); d = [d[0] * g, top, d[2] * g]; }
      load.push(load[k] + ds * 0.6 + (was ? Math.acos(Math.min(1, V.dot(was, d))) : 0)); p = V.add(p, d, ds); way.push(p); was = d; dir ??= d;
    }
    if (n3 < n2 * 0.4 || n3 < 20) continue; // no room for it at all
    n2 = n3; len = n2 * ds;
    // Rows sit close in the bends and at the round tip, and far apart in the straight part.
    const ny = Math.max(10, Math.round(len * 7), Math.ceil(load[n2] / 0.16)), ts = [0], tip = 0.07 / len, end = 1 - tip; for (let j = 1, k = 0; j < ny; j++) { while (load[k] < (load[n2] * j) / ny) k++; if (k / n2 > ts.at(-1) && k / n2 < end - 0.01) ts.push(k / n2); } ts.push(end, 1 - tip * 0.35, 1);
    f.blade({ at: from, dir, up: [-Math.cos(yaw), 0.2, -Math.sin(yaw)], L: len, W: inner ? 0.034 + r() * 0.02 : 0.04 + r() * r() * 0.055,
      shape: SHAPE.strap(tip, 0.05), nx: 2, ts, far: -1, fold: 0.45, twist: (r() - 0.5) * (r() < 0.35 ? 11 : 4),
      age: old ? 0.03 : clamp(0.2 + y * 0.8 + (r() - 0.5) * 0.4), rnd: r(), ao: [0.12, 1], flex: [0, 0.12 + soft * 0.22],
      steer: (d, p, t) => { const e = t * n2, k = Math.min(n2 - 1, Math.floor(e)); return V.add(V.mix(way[k], way[k + 1], e - k), p, -1); } });
  }
  return f;
}

// ---------------------------------------------------------------- epiphytes
const rhizome = (f, r, L, rad, flex = 0) => {
  const pts = []; for (let i = 0; i <= 5; i++) pts.push([(i / 5 - 0.5) * L, 0.01 + Math.sin(i * 1.3) * 0.015, Math.sin(i * 1.9 + r() * 2) * L * 0.08]);
  f.tube({ pts, r0: rad, r1: rad * 0.8, sides: 5, cap: true, ao: [0.6, 0.8], age: 0.6 });
  for (let i = 0; i < 11; i++) { // roots that cling: they leave the rhizome sideways, press on the ground and thin out
    const b = V.mix(pts[0], pts[5], r()), l = 0.12 + r() * 0.24; let a = (r() < 0.5 ? 1.57 : -1.57) + (r() - 0.5) * 1.6, q = [b[0], b[1] - rad * 0.4, b[2]]; const w = [q];
    for (let k = 1; k < 4; k++) { a += (r() - 0.5) * 0.9; q = [q[0] + (Math.cos(a) * l) / 3, [0.012, 0.004, -0.03][k - 1], q[2] + (Math.sin(a) * l) / 3]; w.push(q); }
    f.tube({ pts: w, r0: 0.0065, r1: 0.0022, ao: [0.6, 0.8], age: r() * 0.7, far: 0, root: true });
  }
  return (t) => V.mix(pts[Math.min(4, Math.floor(t * 5))], pts[Math.min(5, Math.floor(t * 5) + 1)], (t * 5) % 1);
};
const stalkLeaf = (f, r, at, yaw, el, pl, pr, blade) => {
  const d0 = V.polar(yaw, el), d1 = V.polar(yaw + (r() - 0.5) * 0.4, el - 0.35), m = V.add(at, d0, pl * 0.6), e = V.add(m, d1, pl * 0.4);
  const fl = 0.012 * pl;
  f.open(at);
  f.tube({ pts: [at, m, e], r0: pr, r1: pr * 0.75, ao: [0.35, 0.85], flex: [0, fl * 0.4, fl], rnd: r(), age: blade.age });
  const d2 = V.polar(yaw + (r() - 0.5) * 0.5, el - 0.35 - (blade.drop ?? 0.5));
  const up = V.norm(V.cross(V.norm(V.cross(d2, [0, 1, 0])), d2));
  f.blade({ at: e, dir: d2, up, flex: [fl, fl + 0.016], ao: [0.65, 1], rnd: r(), phase: r() * 6, walk: true, round: 0.65, ...blade });
  f.close();
};
export function makeAnubias(seed) {
  const f = new Foliage(), r = rng(seed), n = 9 + Math.floor(r() * 5), on = rhizome(f, r, 0.5, 0.034);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, k = 0.68 + r() * 0.52, L = 0.46 * k * (t > 0.85 ? 0.7 : 1);
    stalkLeaf(f, r, on(t), (i % 2 ? 1.4 : -1.4) + (t - 0.5) * -1.6 + (r() - 0.5) * 1.3, 1.0 + r() * 0.4, 0.2 + r() * 0.22, 0.012,
      { L, W: L * 0.45, trim: true, shape: SHAPE.lance(0.55, 0.85), nx: 4, ny: 9, fold: 0.14 + r() * 0.14, camber: r() < 0.55 ? 0.3 + r() * 0.2 : -0.25 - r() * 0.25, curl: 0.5 + r() * 0.7, twist: (r() - 0.5) * 0.8, bend: (r() - 0.5) * 0.4, ruffle: 0.011, waves: 1.5, cord: 0.14, age: clamp(t * 0.8 + (r() - 0.5) * 0.3), drop: 0.35 + r() * 0.4 });
  }
  return f;
}
export function makeBuce(seed, wide = 1) {
  const f = new Foliage(), r = rng(seed), n = 12 + Math.floor(r() * 5), on = rhizome(f, r, 0.42, 0.018);
  for (let i = 0; i < n; i++) {
    const t = r(), k = 0.72 + r() * 0.54, L = 0.38 * k;
    stalkLeaf(f, r, on(t), i * GA, 0.75 + r() * 0.65, 0.07 + r() * 0.1, 0.0075,
      { L, W: 0.1 * k * wide, trim: true, shape: SHAPE.lance(0.75, 0.95), nx: 4, ny: 7, fold: 0.16 + r() * 0.14, camber: r() < 0.5 ? 0.3 : -0.28 - r() * 0.25, curl: 0.5 + r() * 0.9, bend: (r() - 0.5) * 0.5, twist: (r() - 0.5) * 0.9, ruffle: 0.013, waves: 1.3, age: clamp(i / n + (r() - 0.5) * 0.3), drop: r() * 0.35 });
  }
  return f;
}
/** size: leaf length factor, slim: width factor, lobes: share of trident leaves. */
export function makeJavaFern(seed, { size = 1, slim = 1, lobes = 0.55, n: count = 13, ny = 10 } = {}) {
  const f = new Foliage(), r = rng(seed), n = count + Math.floor(r() * 7), on = rhizome(f, r, 0.6 * Math.min(1, size + 0.2), 0.028 * Math.min(1, size + 0.2));
  for (let i = 0; i < n; i++) {
    const y = i / n, yaw = i * GA + (r() - 0.5) * 0.6, el = 0.7 + r() * 0.65, k = 0.55 + r() * 0.6, L = 1.35 * k * size, W = 0.15 * (0.7 + k * 0.35) * slim, at = on(r());
    const d = V.polar(yaw, el), up = V.norm(V.cross(V.norm(V.cross(d, [0, 1, 0])), d)), age = clamp(y + (r() - 0.5) * 0.3), rnd = r(), st = L * 0.14;
    const e = V.add(at, d, st);
    f.open(at);
    f.tube({ pts: [at, V.add(at, d, st * 0.5), e], r0: 0.01, r1: 0.008, ao: [0.35, 0.6], age, rnd, flex: [0, 0.001, 0.004] });
    const main = { at: e, dir: d, up, L, W, trim: true, shape: SHAPE.lance(0.4, 0.75), round: 0.5, nx: 4, ny, fold: 0.16 + r() * 0.1, camber: -0.24 - r() * 0.28, curl: 0.7 + r() * 0.8, curlPow: 1.5, twist: (r() - 0.5) * 0.9, bend: (r() - 0.5) * 0.5, ruffle: 0.016, waves: 2.2, phase: r() * 6, age, rnd, ao: [0.45, 1], flex: [0.004, 0.06 * k] };
    const end = f.blade({ ...main, walk: true });
    if (r() < 0.045) { // plantlet at the tip
      for (let j = 0; j < 5; j++) { const a = j * GA; f.blade({ at: end.at, dir: V.polar(a + r(), 0.4 + r() * 0.8), up: V.polar(a, 2.2), L: 0.1 + r() * 0.2, W: 0.035, shape: SHAPE.lance(0.4, 0.75), ny: 4, curl: 0.7, age: 0.95, rnd: r(), ao: [0.7, 1], flex: [0.06 * k, 0.065 * k] }); }
      for (let j = 0; j < 4; j++) { const a = r() * 6.28, l = 0.08 + r() * 0.12; f.tube({ pts: [end.at, V.add(end.at, [Math.cos(a) * l * 0.4, -l * 0.5, Math.sin(a) * l * 0.4]), V.add(end.at, [Math.cos(a) * l * 0.5, -l, Math.sin(a) * l * 0.5])], r0: 0.004, r1: 0.002, flex: [0.06 * k, 0.06 * k, 0.06 * k], age: 0 }); }
    }
    if (r() < lobes) for (const s of [-1, 1]) for (let j = 0; j < 1 + (r() < 0.35); j++) { // trident lobes leave the midrib low down
      const tl = 0.24 + j * 0.13 + r() * 0.06, S = V.cross(d, up), c = main.curl * tl ** 1.5;
      const D = V.rot(d, S, -c * 0.6), q = V.add(e, V.rot(d, S, -c * 0.35), L * tl), dir = V.norm(V.add(D, S, s * 0.75));
      f.blade({ ...main, at: q, dir, up, L: L * (0.42 - j * 0.08), W: W * 0.62, nx: 2, ny: 6, fold: 0.2, camber: 0, waves: 1.2, bend: s * 0.5, curl: 0.5, flex: [0.004 + 0.056 * k * tl * tl, 0.004 + 0.056 * k * (tl + 0.35) ** 2] });
    }
    f.close();
  }
  return f;
}
export function makeBolbitis(seed) {
  const f = new Foliage(), r = rng(seed), n = 8 + Math.floor(r() * 4), on = rhizome(f, r, 0.45, 0.024);
  for (let i = 0; i < n; i++) {
    const yaw = i * GA + r() * 0.8, L = 0.6 + r() * 0.85, el = 0.7 + r() * 0.65, at = on(r()), pts = [at], T0 = V.polar(yaw, el), S = V.norm(V.cross(T0, [0, 1, 0])), segs = 9, dirs = [T0];
    let T = T0; const curl = 1.1 + r() * 0.9, side = (r() - 0.5) * 0.9, age = clamp(i / n + r() * 0.2), fl = [0];
    for (let j = 1; j <= segs; j++) { T = V.rot(V.rot(T, S, (-curl / segs) * (j / segs) * 1.7), [0, 1, 0], side / segs); pts.push(V.add(pts[j - 1], T, L / segs)); dirs.push(T); fl.push(0.07 * L * (j / segs) ** 2); }
    f.tube({ pts, r0: 0.0095, r1: 0.003, flex: fl, ao: [0.3, 1], age, rnd: r() }); f.hard.push({ pts, w: pts.map(() => 0.0095), chain: true });
    const m = 6 + Math.floor(r() * 5), rnd = r(), long = 0.8 + r() * 0.45;
    for (let j = 0; j <= m; j++) {
      const t = 0.26 + (j / m) * 0.74, k = t * segs, a = Math.min(segs - 1, Math.floor(k)), q = V.mix(pts[a], pts[a + 1], k - a), D = dirs[a], N = V.cross(S, D), s = j % 2 ? 1 : -1, last = j === m;
      if (!last && r() < 0.06) continue; // lost pinna
      const l = (last ? 0.42 : 0.44 * Math.sin(Math.PI * clamp((t - 0.05) / 1.12)) ** 0.8 * (0.75 + r() * 0.45)) * long * (0.55 + L * 0.4), cut = 0.16 + r() * 0.2, lobes = 3 + Math.floor(r() * 2.3), ph = r() * 6.28, base = SHAPE.lance(0.4, 0.7);
      // Rounded lobes with narrow notches between them; rows of vertices sit on notch, shoulder and crown.
      const ts = [0, 0.04]; for (let i = 0; i < lobes; i++) for (const e of i < lobes - 1 ? [0.16, 0.5, 0.84, 1] : [0.14, 0.4, 0.7, 0.9]) ts.push(0.04 + ((i + e) / lobes) * 0.96); ts.push(1);
      const lobe = (x) => { const q = ((x - 0.04) / 0.96) * lobes, e = q - Math.floor(q); return q < 0 || q > lobes - 0.6 ? 1 : Math.abs(q - Math.round(q)) < 1e-6 ? 0 : (4 * e * (1 - e)) ** 0.45; };
      f.blade({ at: q, dir: last ? D : V.norm(V.add(V.add(D, S, s * (0.75 + r() * 0.6)), N, (r() - 0.35) * 0.6)), up: N, L: l, W: 0.045 + l * 0.17, shape: (x) => base(x) * (1 - cut * (1 - lobe(x)) * Math.min(1, x * 8)), nx: 2, ts, fold: 0.3,
        curl: 0.6 + r() * 0.8, curlPow: 1.6, twist: (r() - 0.5) * 1.1, ruffle: 0.008, waves: lobes / 2, phase: ph, bend: s * -0.3 + (r() - 0.5) * 0.7, age, rnd: clamp(rnd + (r() - 0.5) * 0.35), ao: [0.35 + 0.4 * t, 0.5 + 0.5 * t], flex: [0.07 * L * t * t, 0.07 * L * t * t + 0.012] });
    }
  }
  return f;
}
/** Sprig of water moss: many triangular fronds of about 1 cm, overlapping like shingles; the material combs them into leaflets. hang: they trail down (+y). near: drawn close to the camera only. */
export function makeMoss(seed, { fronds = 17, R = 0.085, L = 0.1, W = 0.041, hang = false, near = false } = {}) {
  const f = new Foliage(), r = rng(seed), shape = (t) => Math.min(1, 0.45 + t * 2.4) * (1 - t) ** 0.8;
  for (let i = 0; i < fronds; i++) {
    const q = Math.sqrt((i + 0.5) / fronds), a = i * GA + r() * 0.8, el = hang ? 1.1 + r() * 0.4 : 0.9 - q * 0.7 + (r() - 0.5) * 0.4, yaw = a + (r() - 0.5) * 1.4, k = 0.6 + r() * 0.7;
    f.blade({ at: [Math.cos(a) * q * R, hang ? r() * 0.12 : 0.008 - q * q * 0.01, Math.sin(a) * q * R], dir: V.polar(yaw, el), up: V.polar(yaw, el + 1.57), L: L * k, W: W * (0.75 + k * 0.3), shape, nx: i % 6 ? 1 : 2, ts: [0, 0.45, 1], far: !near && i % 5 < 2 ? [0, 1, 2] : 0, fold: i % 6 ? 0 : -0.3,
      curl: hang ? (r() - 0.5) * 0.8 : 0.2 + r() * 0.7 * Math.max(0.2, el), bend: (r() - 0.5) * 0.8, twist: (r() - 0.5) * 0.8, age: 0.3 + (1 - q) * 0.25 + r() * 0.35, rnd: r(), ao: [0.12, 1], flex: [0, hang ? 0.045 : 0.014] });
  }
  if (near) f.far = [0, 0, 0]; // nothing is left of it from afar
  return f;
}

// ---------------------------------------------------------------- floaters
/**
 * A root that hangs in the water: it wanders, forks, thins out and carries fine hairs. Flex grows with depth, so it trails in the current.
 * hit(p): null in open water, else where p lies on the stone; the root then holds on and creeps a little further.
 */
function waterRoot(f, r, at, L, r0, hit, depth = 0, f0 = 0.05) {
  const n = Math.max(3, Math.round(L / 0.12)), h = L / n, pts = [at]; let T = V.norm([(r() - 0.5) * 1.1, -1, (r() - 0.5) * 1.1]), a = r() * 6.28, first = 0;
  for (let i = 1; i <= n && (!first || i < first + 5); i++) {
    a += (r() - 0.5) * 1.7; T = V.norm(V.add(V.add(T, [Math.cos(a), 0, Math.sin(a)], 0.44), [0, -1, 0], 0.28));
    let p = V.add(pts[i - 1], T, h); const q = hit?.(p);
    if (q) { first ||= i; p = q; T = V.norm(V.add(p, pts[i - 1], -1)); }
    pts.push(p);
  }
  const m = pts.length - 1, fl = pts.map((p, i) => (f0 + 0.06 * Math.max(0, at[1] - p[1]) ** 1.4) * (first ? 1 - Math.min(1, i / first) ** 3 : 1)), rnd = r(), age = 0.35 + r() * 0.65;
  if (m < 3) return;
  f.tube({ pts, r0, r1: r0 * 0.35, flex: fl, age, rnd, ao: [0.7, 1], root: true, far: !depth && r() < 0.55 ? 1 : 0 });
  for (let i = 1; i < m; i++) if (depth < 2 && r() < (depth ? 0.12 : 0.24)) waterRoot(f, r, pts[i], L * (1 - i / n) * (0.3 + r() * 0.6), r0 * 0.6, hit, depth + 1, fl[i]);
  for (let k = 0; k < L * 11; k++) {
    const q = r() ** 0.7 * m, i = Math.min(m - 1, Math.floor(q)), y = r() * 6.28;
    f.scrap(V.mix(pts[i], pts[i + 1], q - i), V.norm([Math.cos(y), -0.5 + r() * 0.6, Math.sin(y)]), [0, 1, 0], 0.012 + r() * r() * 0.045, 0.0016, { age: 0, rnd: r() * 0.9, ao: 0.9, flex: fl[i] + (fl[i + 1] - fl[i]) * (q - i), far: false });
  }
}
export function makeSalvinia(seed, hit) {
  const f = new Foliage(), r = rng(seed), n = 4 + Math.floor(r() * 3); let p = [0, 0, 0], a = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const D = V.polar(a, 0), S = [-D[2], 0, D[0]], k = lerp(1, 0.5, i / (n - 1)) * (0.85 + r() * 0.3), age = i / (n - 1);
    for (const s of [-1, 1]) f.blade({ at: V.add(p, [0, 0.012, 0]), dir: V.norm([S[0] * s + D[0] * 0.45, 0.16 + r() * 0.2, S[2] * s + D[2] * 0.45]), up: [0, 1, 0],
      L: 0.135 * k * (0.85 + r() * 0.3), W: 0.12 * k, shape: (t) => Math.min(1, SHAPE.round(t) * 1.12), round: true, nx: 4, ny: 6, fold: 0.3, curl: 0.55, cord: 0.1, age: 0.4 + age * 0.6, rnd: r(), ao: [0.75, 1], flex: [0.05, 0.05] });
    for (let j = 0; j < 2; j++) waterRoot(f, r, V.add(p, D, (r() - 0.5) * 0.1), r() < 0.14 ? 0.5 + r() * 0.9 : 0.14 + r() * r() * 0.42, 0.0036, hit); // hanging, hairy
    p = V.add(p, D, 0.125 * k); a += (r() - 0.5) * 0.5;
  }
  return f;
}
export function makeFrogbit(seed, hit) {
  const f = new Foliage(), r = rng(seed), n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const yaw = i * GA, y = i / n, k = lerp(1, 0.5, y), pl = 0.24 * k * (0.7 + r() * 0.5), d = V.polar(yaw, 0.1), e = V.add([0, -0.01, 0], d, pl); e[1] = 0.022 + y * 0.03;
    f.tube({ pts: [[0, -0.015, 0], V.add([0, -0.005, 0], d, pl * 0.5), e], r0: 0.012, r1: 0.009, flex: [0.05, 0.05, 0.05], age: y });
    f.blade({ at: V.add(e, d, -0.03), dir: d, up: [0, 1, 0], L: 0.3 * k, W: 0.29 * k, shape: (t) => Math.min(1, SHAPE.round(t) * 1.08), round: true, nx: 6, ny: 7, fold: 0.05, camber: 0.14, curl: 0.12, cord: 0.16, age: 0.4 + y * 0.6, rnd: r(), ao: [0.9, 1], flex: [0.05, 0.05] });
  }
  for (let j = 0; j < 7; j++) { const y = r() * 6.28; waterRoot(f, r, [Math.cos(y) * 0.05 * r(), -0.01, Math.sin(y) * 0.05 * r()], 0.2 + 1.8 * r() ** 1.9, 0.0055, hit); }
  return f;
}

// ---------------------------------------------------------------- materials
/** Tiling relief of feathery moss fronds, 10 to a tile side: r height, g frond random, b 0 base .. 1 tip. */
const mossFronds = (renderer) => bake(renderer, 512, Fn(() => {
  const per = 5, p = uv().mul(per), i = floor(p).toVar(), f = fract(p).toVar(), best = vec3(0).toVar();
  Loop({ start: int(-1), end: int(1), condition: '<=', name: 'my' }, ({ my: y }) => {
    Loop({ start: int(-1), end: int(1), condition: '<=', name: 'mx' }, ({ mx: x }) => {
      Loop({ start: int(0), end: int(14), condition: '<', name: 'mk' }, ({ mk: k }) => {
        const o = vec2(float(x), float(y)), c = i.add(o).add(per).mod(per).add(float(k).mul(11.7)).toVar(), q = hash1(c.add(3.3)).toVar();
        const d = f.sub(o).sub(hash2(c)).toVar(), a = q.mul(6.2832), g = d.x.mul(cos(a)).add(d.y.mul(sin(a))).add(0.1).toVar(), b = abs(d.y.mul(cos(a)).sub(d.x.mul(sin(a)))).toVar();
        const t = g.div(0.95).toVar(), w = float(0.2).mul(t.oneMinus()).mul(smoothstep(0, 0.22, t)).toVar(), comb = cos(g.sub(b.mul(0.9)).mul(fract(q.mul(3.1)).mul(26).add(38)).add(q.mul(50))).mul(0.5).add(0.5);
        const h = select(t.greaterThan(0).and(t.lessThan(1)).and(b.lessThan(w)), max(comb.mul(0.28).add(0.52), smoothstep(0.02, 0.006, b).mul(0.75)).mul(b.div(w.max(0.001)).mul(-0.4).add(1)).mul(fract(q.mul(7.7)).mul(0.6).add(0.4)), 0).toVar();
        best.assign(h.greaterThan(best.x).select(vec3(h, fract(q.mul(13.1)), t), best));
      });
    });
  });
  return vec4(best, 1);
})(), { name: 'moss fronds under water' });
/** How each kind moves (see swayAt in leaf.js): broad thin blades have much drag, leathery ones are stiff (low soft), fine ones just follow. */
export const MOTION = {
  monteCarlo: { flutter: 0.0015, drag: 0.25, soft: 0.9, half: 0.006, part: 0.01 },
  hairgrass: { flutter: 0.004, drag: 0, soft: 1, half: 0.012, part: 0.008 },
  rotala: { flutter: 0.004, drag: 0.35, soft: 1, half: 0.025 },
  coral: { flutter: 0.004, drag: 0.35, soft: 1, half: 0.025 },
  pogostemon: { flutter: 0.004, drag: 0.1, soft: 0.8, half: 0.012 },
  limnophila: { flutter: 0.004, drag: 0, soft: 1, half: 0.02 },
  mist: { flutter: 0.004, drag: 0, soft: 1, half: 0.02 },
  staurogyne: { flutter: 0.004, drag: 0.3, soft: 0.85, half: 0.008 },
  crypt: { flutter: 0.006, drag: 0.45, soft: 0.8, half: 0.025 },
  vallisneria: { flutter: 0.02, drag: 0.3, soft: 1, half: 0.05, part: 0.01 },
  anubias: { flutter: 0.001, drag: 0.1, soft: 0.22, half: 0.006 },
  buce: { flutter: 0.001, drag: 0.1, soft: 0.22, half: 0.006 },
  javaFern: { flutter: 0.008, drag: 0.4, soft: 0.7, half: 0.03 },
  bolbitis: { flutter: 0.004, drag: 0.35, soft: 0.7, half: 0.025 },
  moss: { flutter: 0.0022, drag: 0, soft: 0.7, half: 0.01, part: 0.01 },
  salvinia: { flutter: 0, drag: 0, soft: 0.3, half: 0.05 },
  frogbit: { flutter: 0.002, drag: 0, soft: 0.35, half: 0.05 },
};
export const MAT = {
  pearl: pearlMaterial,
  monteCarlo: () => leafMaterial({ ...MOTION.monteCarlo, name: 'monteCarlo', see: 0.4, old: 0x5b6e2a, mid: 0x5f9034, young: 0x93b852, back: 0x94b272, stem: 0x7f9a45, veinAmount: 0.2, trans: 0.42, damage: 0.03, algae: 0 }),
  hairgrass: (o) => leafMaterial({ ...MOTION.hairgrass, name: 'hairgrass', fine: true, wide: 1.2, whip: 0.012, old: 0xa98f55, mid: 0x557f31, young: 0x86ad4e, back: 0x7aa046, veinAmount: 0, trans: 0.45, damage: 0, vary: 0.4, algae: 0, edge: 0 , ...o }),
  rotala: () => leafMaterial({ ...MOTION.rotala, name: 'rotala', see: 0.8, wide: 1.2, old: 0x4a5a26, mid: 0x55782a, young: 0x729430, back: 0x7d9058, stem: 0x8f8a45, veins: 4, slope: 0.6, veinAmount: 0.3, trans: 0.5, damage: 0.03, depth: 0.85, blister: 0.002, algae: 0.3, edge: 0.12 }),
  coral: () => leafMaterial({ ...MOTION.coral, name: 'coralRotala', see: 0.8, wide: 1.2, old: 0x55682c, mid: 0xb8702f, young: 0xb5301f, back: 0x9c5a58, stem: 0xa0503c, rib: 0xd09a6a, veins: 4, slope: 0.6, veinAmount: 0.35, trans: 0.42, damage: 0.03, depth: 0.82, blister: 0.002, algae: 0.3, edge: 0.12 }),
  pogostemon: () => leafMaterial({ ...MOTION.pogostemon, name: 'pogostemon', see: 0.7, fine: true, old: 0x586a30, mid: 0x6f9c3e, young: 0x9dbb58, back: 0x9dbb70, stem: 0x9aa65a, veinAmount: 0.2, trans: 0.55, damage: 0.02, depth: 0.75, algae: 0, edge: 0.1 }),
  limnophila: () => leafMaterial({ ...MOTION.limnophila, name: 'limnophila', see: 0.5, old: 0x4d6b2c, mid: 0x55873a, young: 0x7a9f48, back: 0x7f9f60, stem: 0x87a050, veinAmount: 0, trans: 0.42, damage: 0, depth: 0.75, algae: 0, edge: 0.1 }),
  mist: () => leafMaterial({ ...MOTION.mist, name: 'mist', see: 0.5, fine: true, wide: 1.3, old: 0x5b7350, mid: 0x7fa374, young: 0xa9c48c, back: 0x9ab890, stem: 0x8f9a72, veinAmount: 0, trans: 0.42, damage: 0, depth: 0.5, algae: 0, edge: 0, vary: 0.25 }),
  spill: () => leafMaterial({ name: 'spill', old: 0x3b5220, mid: 0x4a7228, young: 0x7a9f42, back: 0x6f9440, stem: 0xa59472, veinAmount: 0.2, trans: 0.3, sway: null, damage: 0.03, algae: 0, edge: 0, depth: 0.75, vary: 0.5 }),
  staurogyne: () => leafMaterial({ ...MOTION.staurogyne, name: 'staurogyne', skin: { lance: [0.8, 0.9], bite: 0.06, burn: 0.08, wavy: 0.4 }, see: 0.5, wide: 1.2, old: 0x47602a, mid: 0x4f8a35, young: 0x8fbc4c, back: 0x8fae6c, stem: 0x7a8a48, veins: 5, veinAmount: 0.25, trans: 0.4, damage: 0.04, depth: 0.82, blister: 0.005 }),
  cryptBrown: () => leafMaterial({ ...MOTION.crypt, name: 'cryptBrown', skin: { lance: [0.45, 0.95], bite: 0.14, burn: 0.16, wavy: 0.8, dust: 0.3 }, see: 0.7, old: 0x5e5230, mid: 0x5c5530, young: 0x747c40, back: 0x6c5743, stem: 0x6b4030, rib: 0x77583c, veins: 6, slope: 0.5, veinAmount: 0.45, blister: 0.005, trans: 0.55, rough: 0.5, damage: 0.02, holes: true, algae: 0.25, broad: true }),
  cryptDark: (lance = [0.45, 0.95]) => leafMaterial({ ...MOTION.crypt, name: 'cryptDark', skin: { lance, bite: 0.1, burn: 0.12, wavy: 0.8, dust: 0.2 }, see: 0.7, old: 0x3a2826, mid: 0x4a3430, young: 0x6a5a3a, back: 0x6e3c3e, stem: 0x5e302c, rib: 0x7a4a44, veins: 6, slope: 0.5, veinAmount: 0.45, blister: 0.005, trans: 0.5, rough: 0.48, damage: 0.02, algae: 0.2, broad: true }),
  cryptGreen: () => leafMaterial({ ...MOTION.crypt, name: 'cryptGreen', skin: { lance: [0.45, 0.95], bite: 0.14, burn: 0.16, wavy: 0.8, dust: 0.3 }, see: 0.7, old: 0x35401f, mid: 0x47632d, young: 0x728e40, back: 0x838a5c, stem: 0x6f5a38, rib: 0x7c8048, veins: 6, slope: 0.5, veinAmount: 0.45, blister: 0.005, trans: 0.45, rough: 0.5, damage: 0.025, holes: true, algae: 0.3, broad: true }),
  vallisneria: (surf) => leafMaterial({ ...MOTION.vallisneria, name: 'vallisneria', see: 0.5, old: 0x6a5a2c, mid: 0x4e7f33, young: 0x86b350, back: 0x79a548, parallel: 2.5, veinAmount: 0.3, trans: 0.68, rough: 0.45, ceiling: WATER_Y - 0.035, damage: 0.06, blister: 0.0015, leafVary: 0.75, vary: 0.5, holes: true, whip: 0.05, surf: surf, depth: 0.55, algae: 0.35 }),
  anubias: () => leafMaterial({ ...MOTION.anubias, name: 'anubias', skin: { lance: [0.55, 0.85], bite: 0.14, burn: 0.07, wavy: 0.3, dust: 0.75 }, old: 0x1c3d18, mid: 0x234f1f, young: 0x6fa544, back: 0x4d7a38, stem: 0x5f7a3a, rib: 0x5f8a42, veins: 7, slope: 0.45, veinAmount: 0.4, blister: 0.003, trans: 0.4, rough: 0.34, gloss: 0.15, damage: 0.012, holes: true, algae: 0.5, broad: true }),
  buce: () => leafMaterial({ ...MOTION.buce, name: 'bucephalandra', skin: { lance: [0.75, 0.95], bite: 0.1, burn: 0.08, wavy: 0.7, dust: 0.5 }, old: 0x1b3a1c, mid: 0x24491f, young: 0x6d9c42, back: 0x44683a, stem: 0x7a3230, rib: 0x5c8445, veinAmount: 0.4, trans: 0.38, rough: 0.34, gloss: 0.15, sheen: 0x1c4238, damage: 0.02, veins: 5, slope: 0.7, blister: 0.0025, algae: 0.4, broad: true }),
  javaFern: () => leafMaterial({ ...MOTION.javaFern, name: 'javaFern', skin: { lance: [0.4, 0.75], bite: 0.12, burn: 0.14, wavy: 0.6, dust: 0.35 }, see: 0.65, old: 0x2c401f, mid: 0x34592c, young: 0x72a045, back: 0x6e9350, stem: 0x3a4a20, rib: 0x24361a, veins: 11, slope: 0.12, veinAmount: 0.35, blister: 0.0045, trans: 0.42, rough: 0.42, damage: 0.03, sori: true, holes: true, algae: 0.45, broad: true }),
  bolbitis: () => leafMaterial({ ...MOTION.bolbitis, name: 'bolbitis', see: 0.9, old: 0x1f361c, mid: 0x2a5429, young: 0x4b7d3c, back: 0x44693e, stem: 0x3a3a20, rib: 0x24361c, veins: 4, slope: 0.5, veinAmount: 0.3, trans: 0.62, rough: 0.5, damage: 0.015, blister: 0.003, depth: 0.78, broad: true }),
  /**
   * Closed moss body under the sprigs, with the same fronds as a baked relief: dark felt while the sprigs cover it, and their colour and gaps
   * where they thin out. aA = (thickness 0..1, cushion relief, 1 on the film, shade).
   */
  mossBody: (renderer) => {
    const p = positionWorld, a = attribute('aA', 'vec4'), film = a.z, shortAt = uniform(0.0028), tile = texture(mossFronds(renderer)), k = abs(normalWorldGeometry).toVar();
    // Seen along one axis only, or the blend of three would look woven. Two layers, turned, of different size and shifted from place to place: the taller frond wins.
    const X = k.x.greaterThan(k.y).and(k.x.greaterThan(k.z)), Y = k.y.greaterThan(k.z), flat = (v) => select(X, v.zy, select(Y, v.xz, v.xy)), roam = vec2(mx_noise_float(p.mul(0.9)), mx_noise_float(p.mul(0.9).add(17))).mul(0.7);
    const turn = (v, a, m) => vec2(v.x.mul(Math.cos(a)).sub(v.y.mul(Math.sin(a))), v.x.mul(Math.sin(a)).add(v.y.mul(Math.cos(a)))).mul(m), o = flat(p).toVar(), dx = flat(dFdx(p)).toVar(), dy = flat(dFdy(p)).toVar();
    const layer = (a, m, by) => tile.sample(turn(o, a, m).add(by)).grad(turn(dx, a, m), turn(dy, a, m)), fa = layer(0.4, 2, roam).toVar(), fb = layer(2.1, 1.37, roam.yx.mul(-1.3)).toVar();
    const top = select(fa.x.greaterThan(fb.x), fa, fb).toVar(), grain = mx_noise_float(p.mul(130)).mul(0.5).add(mx_noise_float(p.mul(48)).mul(0.3)).add(0.5), far = smoothstep(0.4, 1, varying(halfPixel(p)).mul(2).div(shortAt));
    const f = vec3(mix(top.x, grain, mix(float(0.3), 0.8, film)), top.yz).toVar(); // on slanted ridges the fronds stretch into threads, which the grain breaks up
    const n2 = noiseIf(film.greaterThan(0), p.mul(18)), lit = mix(smoothstep(0.3, 0.85, f.x), float(0.42), far.mul(0.8));
    const frond = mix(color(0x345420), color(0x5c7f30), f.z.mul(f.z).mul(0.6).add(a.y.mul(0.35))).mul(f.y.mul(0.6).add(0.75));
    // Film: closed and green, darker towards the edge, where it thins out pixel by pixel (the temporal filter melts that into a soft rim).
    const cover = a.x.add(n2.mul(0.16)).add(f.x.sub(0.55).mul(0.22)), edge = smoothstep(0.45, 0.72, cover), grit = mix(fract(interleavedGradientNoise(screenCoordinate.xy).add(U.frame.mul(0.61803))), 0.35, smoothstep(0.004, 0.009, varying(halfPixel(p)).mul(2))); // from afar a firm edge
    // Around the green a soft dark seam: the shade under the overhanging sprigs, which is too small for the shadow maps.
    const seam = smoothstep(0.1, 0.42, cover).mul(0.2);
    // Never a closed skin: a tint in patches, through which the bark shows.
    const tint = edge.mul(smoothstep(-0.35, 0.5, n2).mul(0.42).add(0.1)).mul(grain.mul(0.9).add(0.55));
    const moss = mix(vec3(0.006, 0.012, 0.003), frond, lit.mul(mix(a.w.mul(far.mul(0.7).add(0.3)), far.mul(0.2).add(0.24), film))), c = living(moss.mul(mix(far.mul(0.5).add(0.5), edge.mul(edge), film)), 0.2); // near by, the sprigs carry the light and this is the felt under them
    const m = tankMaterial({ name: 'moss body', color: c, translucency: c.mul(0.35), ao: mix(a.w.mul(0.7).add(0.3), smoothstep(1.05, 0.5, a.x).mul(0.4).add(0.6), film).mul(lit.mul(0.5).add(0.5)), roughness: float(0.75), specular: float(0.1), normal: bumpNormal(f.x.mul(mix(float(0.008), edge.mul(0.003), film))),
      mask: film.lessThan(0.5).or(max(tint, seam).greaterThan(grit)) });
    m.shortAt = shortAt;
    return m;
  },
  moss: () => leafMaterial({ ...MOTION.moss, name: 'moss', wide: 1.5, old: 0x18260f, mid: 0x345420, young: 0x5c7f30, back: 0x3f5e26, veinAmount: 0, trans: 0.3, rough: 0.7, damage: 0, vary: 0.45, comb: 2.3, algae: 0, edge: 0, depth: 0.8 }),
  salvinia: (surf) => leafMaterial({ ...MOTION.salvinia, name: 'salvinia', old: 0x9c8b6a, mid: 0x315a22, young: 0x4a7430, back: 0x5f7440, stem: 0x7a7a40, veins: 8, slope: 0.3, veinAmount: 0.25, blister: 0.006, trans: 0.2, rough: 0.6, dryGloss: 0.7, damage: 0.05, surf: surf, drift: 0.1 }),
  frogbit: (surf) => leafMaterial({ ...MOTION.frogbit, name: 'frogbit', old: 0xa5946f, mid: 0x2b4f1c, young: 0x3d6526, back: 0x6f8a50, stem: 0x5a7236, veins: 5, slope: 0.6, veinAmount: 0.3, blister: 0.0025, trans: 0.16, rough: 0.35, damage: 0.03, surf: surf, drift: 0.07, edge: 0 }),
};
