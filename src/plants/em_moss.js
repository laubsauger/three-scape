// Moss clumps, spike moss and hanging strands. Every clump brings its own dark cushion so no soil shows between fronds.
import { BufferGeometry, BufferAttribute } from 'three/webgpu';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Geo, fine, wander, spine, blade, tube, bead, add, norm, mixv, cross } from './em_geo.js';
import { noise3, worley3 } from '../core/noise.js';
import { HALF } from '../config.js';
import { COAT_FAR } from './em_mat.js';

const G = 2.399963;
const dirOn = (a, el) => [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];

/** Low uneven mound, part STEM (old brown-green shade). */
function mound(g, R, H, seed, sides = 9, skirt = 0.05) {
  const top = g.vert([0, H, 0], [0, 1, 0], 0, 0, 0.6, 0.3, 2, 0.5), rows = [0.55, 0.92, 1.05];
  let prev = -1;
  rows.forEach((q, j) => {
    const row = g.count;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * 6.2832, k = 0.82 + 0.36 * noise3(Math.cos(a) * 1.7 + seed * 9, seed, Math.sin(a) * 1.7);
      const y = [H * 0.82, H * 0.3, -skirt][j];
      g.vert([Math.cos(a) * R * q * k, y, Math.sin(a) * R * q * k], norm([Math.cos(a) * q, 1.1 - q * 0.8, Math.sin(a) * q]), 0, q, 0.55 - j * 0.17, 0.3, 2, 0.5);
    }
    for (let i = 0; i < sides; i++) {
      const b = (i + 1) % sides;
      for (const put of ['tri', 'far']) if (prev < 0) g[put](top, row + i, row + b); else { g[put](prev + i, row + i, prev + b); g[put](prev + b, row + i, row + b); }
    }
    prev = row;
  });
}

/** Cushion moss: a tight dome of needle rosettes, some with spore capsules on wire stalks. R radius, H height. */
export function cushion(r, { R = 0.3, H = 0.17, spores = 0, gap = R < 0.2 ? 0.0225 : R < 0.26 ? 0.0265 : 0.031 } = {}) {
  const g = new Geo(), sd = r() * 50, tufts = Math.round((2.1 * R * (R + H)) / (gap * gap) * 0.44);
  mound(g, R * 0.92, H * 0.9, sd, 13);
  for (let k = 0; k < tufts; k++) {
    const q = Math.sqrt((k + 0.5) / tufts), a = k * G + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a);
    const wob = 0.8 + 0.4 * noise3(ca * 1.7 + sd * 9, sd, sa * 1.7), el = Math.acos(q);
    const n = norm(add(dirOn(a, el), [(r() - 0.5) * 0.5, 0.35, (r() - 0.5) * 0.5]));
    const lump = noise3(ca * q * R * 14 + sd, sd, sa * q * R * 14), bump = 0.88 + 0.26 * lump;
    const c = [ca * q * R * wob, Math.sin(el) * H * bump, sa * q * R * wob];
    const age = 0.3 + 0.3 * r() + 0.3 * lump, rn = r(), L = 0.029 + r() * 0.016, deep = 0.55 + 0.45 * lump;
    const t1 = norm([n[1], -n[0], 0.13]), t2 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
    const m = 6, a0 = r() * 6, tips = [];
    for (let i = 0; i < m; i++) {
      const b = a0 + (i / m) * 6.283, sp = i % 2 ? 0.45 : 0.9, cb = Math.cos(b), sb = Math.sin(b);
      const o = [t1[0] * cb + t2[0] * sb, t1[1] * cb + t2[1] * sb, t1[2] * cb + t2[2] * sb];
      const s = [t2[0] * cb - t1[0] * sb, t2[1] * cb - t1[1] * sb, t2[2] * cb - t1[2] * sb];
      const nn = norm(add(n, o, -0.45)), base = add(add(c, n, -L * 0.3), o, L * 0.1), w = 0.005;
      const x = g.vert(add(base, s, w), nn, -1, 0, 0.18 * deep, age - 0.25, 0, rn), y = g.vert(add(base, s, -w), nn, 1, 0, 0.18 * deep, age - 0.25, 0, rn);
      tips.push(g.vert(add(add(c, n, L * (1.1 - sp * 0.35)), o, L * sp), norm(add(n, o, 0.3)), 0, 1, deep, age + 0.15, 0, rn)); g.tri(x, y, tips[i]);
      if (i % 3 === 0) g.far(x, y, tips[i]); // single needles: a triangle across the tips would shade the felt below it
    }
  }
  for (let k = 0; k < spores; k++) {
    const a = r() * 6.28, q = Math.sqrt(r()) * 0.7, p = [Math.cos(a) * q * R, H * Math.sqrt(1 - q * q) * 0.9, Math.sin(a) * q * R];
    const sp = spine(p, [Math.cos(a) * 0.35 * r(), 1, Math.sin(a) * 0.35 * r()], [1, 0, 0], 0.09 + r() * 0.1, 5, { curl: (r() - 0.5) * 0.8 });
    tube(g, sp, 0.0019, 0.0015, { part: 3, rnd: r() });
    const e = sp[5]; bead(g, add(e.p, [Math.cos(a) * 0.007, 0, Math.sin(a) * 0.007]), norm(add(e.d, [Math.cos(a), -0.9, Math.sin(a)])), 0.0055, 0.013, { part: 4, sides: 5, rows: 3, rnd: r() });
  }
  return g.finish(1.2);
}

/** One feathered fern-moss frond, 1 to 1.5 cm: arched axis, side branches whose beaded edge is cut in the shader. */
function feather(g, r, p, d, L, { pairs = 11, w = 0.034, droop = 1.1, ao = 1, age = 0.5, sparse = false } = {}) {
  const sp = spine(p, d, [0, 1, 0.01], L, pairs, { droop, wob: 0.16, side: (r() - 0.5) * 0.8, r }), rn = r();
  const x = sp[0], z = sp[pairs], k0 = 0.0028;
  const i = g.vert(add(x.p, x.s, k0), x.u, 0, 0, ao * 0.5, age - 0.3, 0, rn), j = g.vert(add(x.p, x.s, -k0), x.u, 0, 0, ao * 0.5, age - 0.3, 0, rn), h = sp[pairs >> 1];
  const m = g.vert(add(h.p, h.u, 0.001), h.u, 0, 0, ao, age - 0.2, 0, rn); g.tri(i, j, m);
  const end = g.vert(z.p, z.u, 0, 0, ao, age + 0.2, 0, rn);
  g.tri(g.vert(add(h.p, h.s, k0), h.u, 0, 0, ao, age - 0.2, 0, rn), g.vert(add(h.p, h.s, -k0), h.u, 0, 0, ao, age - 0.2, 0, rn), end);
  for (let k = 0; k < pairs; k++) {
    const q = sp[k], t = (k + 0.5) / pairs, len = w * (0.3 + 0.95 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2))) * (0.75 + r() * 0.5), W = 0.0062 * (1 - t * 0.35);
    for (const s of [-1, 1]) {
      const f = 0.55 + r() * 0.35, sd = norm([q.s[0] * s + q.d[0] * f, q.s[1] * s + q.d[1] * f, q.s[2] * s + q.d[2] * f]);
      const A = age + (r() - 0.5) * 0.15, n1 = norm(add(q.u, sd, -0.25));
      const b1 = g.vert(add(q.p, q.d, -W), n1, -1, 0, ao * 0.6, A - 0.1, 0, rn), b2 = g.vert(add(q.p, q.d, W), n1, 1, 0, ao * 0.6, A - 0.1, 0, rn), out = g.vert(add(add(q.p, sd, len), q.u, -len * (0.15 + r() * 0.3)), norm(add(q.u, sd, 0.5)), 0, 1, ao, A + 0.2, 0, rn);
      g.tri(b1, b2, out);
      if (!sparse) g.far(b1, b2, out); // far away the side leaves alone, without the axis, and only those on top
    }
  }
}
/** A hand's width of fern moss: overlapping shingles of fronds in two layers. hang > 0 lets them drape downhill (+z). */
export function fernMoss(r, { fronds = 17, R = 0.17, hang = 0 } = {}) {
  const g = new Geo();
  mound(g, R * (hang ? 0.45 : 0.72), 0.024, r() * 40, 8, 0.015);
  const a1 = r() * 6.28;
  for (let k = 0; k < fronds; k++) {
    const top = k / fronds; let q = Math.sqrt((k * 0.618) % 1) * R * 0.92; const a = k * G + r() * 0.6, flow = top < 0.45 ? a + (r() - 0.5) * 1.2 : a1 + (r() - 0.5) * 2.6;
    let d = [Math.cos(flow), 0.2 + top * 0.3 + r() * 0.3, Math.sin(flow)];
    if (top > 0.45) q *= 0.75;
    if (hang) d = [d[0] * 0.5, 0.35, 1.1];
    feather(g, r, add([Math.cos(a) * q, 0.012 + top * 0.03, Math.sin(a) * q], norm([d[0], 0, d[2]]), top > 0.45 ? -0.05 : 0), d, (0.095 + r() * 0.075) * (1 + hang), { pairs: 7 + (r() * 3 | 0), droop: 0.9 + r() * 0.6 + hang, age: 0.25 + top * 0.25 + r() * 0.2, ao: 0.4 + 0.6 * top, sparse: top < 0.45 });
  }
  return fine(g.finish(4));
}

/** Selaginella: flat sprays that fork again and again. */
export function selaginella(r, { sprays = 9 } = {}) {
  const g = new Geo();
  const fork = (p, d, u, L, w, depth, rn, ao) => {
    const n = 3, sp = spine(p, d, u, L, n, { droop: 0.5, side: (r() - 0.5) * 0.5 });
    blade(g, sp, { w, prof: depth ? 'rect' : 'grass', nx: 2, fold: -0.25, v0: 0, v1: L / 0.06, age: 0.4 + (3 - depth) * 0.1 + r() * 0.12, rnd: rn, ao });
    if (!depth) return;
    const e = sp[n];
    for (const s of [-1, 1]) {
      const k = 0.42 + r() * 0.25;
      fork(e.p, norm(add(e.d, e.s, s * k)), e.u, L * (0.62 + r() * 0.22), w * 0.9, depth - 1, rn, ao);
    }
    const q = sp[1 + (r() * 2 | 0)], s = r() < 0.5 ? -1 : 1;
    fork(q.p, norm(add(q.d, q.s, s * 0.9)), q.u, L * 0.6, w * 0.8, Math.max(0, depth - 2), rn, ao);
  };
  for (let k = 0; k < sprays; k++) {
    const a = k * G + r() * 0.5, h = 0.75 - (k / sprays) * 0.5;
    const st = spine([Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03], [Math.cos(a), h * 2.4, Math.sin(a)], [0, 1, 0.001], 0.2 + r() * 0.18, 4, { droop: 0.7 });
    tube(g, st, 0.006, 0.005, { part: 1, rnd: r() });
    const e = st[4], up = norm(add([0, 1, 0], e.d, -0.3));
    fork(e.p, norm(add(e.d, [Math.cos(a), 0, Math.sin(a)], 0.6)), up, 0.17, 0.021, 3, r(), 0.75 + r() * 0.25);
  }
  return g.finish(0.25, 0.35, 0.2);
}

/** Pendulous moss: threads with tiny leaves, hanging from a limb. */
export function strand(r, { len = 1, threads = 4 } = {}) {
  const g = new Geo(); g.thin = true;
  for (let q = 0; q < threads; q++) {
    const L = len * (0.45 + r() * 0.6), n = Math.max(6, Math.round(L * 15)), a = r() * 6.28;
    const sp = spine([Math.cos(a) * 0.05, 0.02, Math.sin(a) * 0.05], [Math.cos(a) * 0.5, -1, Math.sin(a) * 0.5], [Math.cos(a), 0, Math.sin(a)], L, n, { droop: 1.4 + 1.6 * len, wob: 0.22, r }); wander(sp, r, 0.03 + 0.05 * L);
    tube(g, sp, 0.0045, 0.0018, { part: 0, age: 0.2, step: 2 });
    for (let k = 1; k < n * 3; k++) {
      if (r() < 0.16) continue;
      const f = sp[Math.min(n, Math.floor(k / 3))], e = sp[Math.min(n, Math.floor(k / 3) + 1)], c = mixv(f.p, e.p, (k % 3) / 3);
      const b = k * 2.2 + r() * 2.6, o = norm(add([f.s[0] * Math.cos(b), f.s[1] * Math.cos(b) - 0.35, f.s[2] * Math.cos(b)], f.u, Math.sin(b)));
      const l = (0.014 + r() * 0.04) * (1 - f.t * 0.5), s = [f.d[0] * 0.007, f.d[1] * 0.007, f.d[2] * 0.007], nn = norm(add(f.u, [0, 1, 0]));
      const age = 0.35 + r() * 0.3 + f.t * 0.2, rn = r(), W = -0.006, i = g.vert(add(c, s), nn, -1, 0, 0.7, age, 0, rn, W), j = g.vert(add(c, s, -1), nn, 1, 0, 0.7, age, 0, rn, W);
      const t = g.vert(add(add(c, o, l), [0, -l * r() * 0.8, 0]), nn, 0, 1, 1, age + 0.2, 0, rn, W);
      g.tri(i, j, t); if (k % 4 === 0) g.far(i, j, t);
    }
  }
  return fine(g.finish(1.1 / len));
}

/** Small turf of upright shoots that stands on the coat and breaks its outline. */
export function turf(r, { shoots = 24, R = 0.085, tall = 1 } = {}) {
  const g = new Geo();
  for (let k = 0; k < shoots; k++) {
    const q = Math.sqrt((k + 0.5) / shoots), a = k * G + r() * 0.7, c = [Math.cos(a) * q * R, -0.012 - q * q * 0.02, Math.sin(a) * q * R];
    const n = norm([Math.cos(a) * q * 0.5 + (r() - 0.5) * 0.7, 1, Math.sin(a) * q * 0.5 + (r() - 0.5) * 0.7]), L = (0.034 + r() * 0.024) * tall, a0 = r() * 6, tips = [], rn = r(), age = 0.32 + r() * 0.35;
    for (let i = 0; i < 5; i++) {
      const b = a0 + i * 1.257, o = [Math.cos(b), 0, Math.sin(b)], s = [-o[2], 0, o[0]], sp = i % 2 ? 0.3 : 0.62, p = add(c, o, 0.002), nn = norm(add(n, o, -0.4));
      tips.push(g.vert(add(add(c, n, L * (1.15 - sp * 0.4)), o, L * sp), norm(add(n, o, 0.3)), 0, 1, 1, age + 0.16, 0, rn));
      g.tri(g.vert(add(p, s, 0.0042), nn, -1, 0, 0.3, age - 0.2, 0, rn), g.vert(add(p, s, -0.0042), nn, 1, 0, 0.3, age - 0.2, 0, rn), tips[i]);
    }
    const o = g.count - 15; g.far(o + 1, o + 2, tips[0]); if (k % 2) g.far(o + 7, o + 8, tips[2]);
  }
  return g.finish(14);
}

/** A few stiff single-triangle tips, the same near and far: they keep the outline of the coat rough at every distance. */
export function tips(r, { n = 12, R = 0.045, tall = 0.042 } = {}) {
  const g = new Geo();
  for (let k = 0; k < n; k++) {
    const q = Math.sqrt((k + 0.5) / n), a = k * G + r(), c = [Math.cos(a) * q * R, -0.012, Math.sin(a) * q * R], d = norm([Math.cos(a) * q * 0.7 + (r() - 0.5) * 0.5, 1, Math.sin(a) * q * 0.7 + (r() - 0.5) * 0.5]);
    const b = r() * 6.28, s = [Math.cos(b), 0, Math.sin(b)], w = 0.0048, L = tall * (0.65 + r() * 0.6), rn = r(), age = 0.3 + r() * 0.4, nn = norm(add(d, [Math.cos(a) * q, 0, Math.sin(a) * q], 0.6));
    const i = g.vert(add(c, s, w), nn, -1, 0, 0.35, age - 0.2, 0, rn), j = g.vert(add(c, s, -w), nn, 1, 0, 0.35, age - 0.2, 0, rn), t = g.vert(add(c, d, L), nn, 0, 1, 1, age + 0.2, 0, rn);
    g.tri(i, j, t); g.far(i, j, t);
  }
  return g.finish(4);
}
/** Hair-cap moss: a loose tuft of separate upright stems with whorls of needles, 0.05 to 0.2 units tall. */
export function haircap(r, { stems = 11, R = 0.07, tall = 0.13 } = {}) {
  const g = new Geo();
  for (let k = 0; k < stems; k++) {
    const q = Math.sqrt((k + 0.5) / stems), a = k * G + r(), c = [Math.cos(a) * q * R, -0.015, Math.sin(a) * q * R], H = tall * (0.5 + r() * 0.6) * (1.1 - q * 0.4), rn = r(), age = 0.3 + r() * 0.35;
    const n = norm([Math.cos(a) * q * 0.45 + (r() - 0.5) * 0.4, 1, Math.sin(a) * q * 0.45 + (r() - 0.5) * 0.4]), rows = Math.max(2, Math.round(H / 0.026));
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.6) / rows, p = add(c, n, H * t), L = 0.036 * (1.15 - t * 0.45), tips = [];
      for (let i = 0; i < 4; i++) {
        const b = i * 1.571 + j * 0.9 + rn * 6, o = [Math.cos(b), 0, Math.sin(b)], s = [-o[2], 0, o[0]], nn = norm(add(n, o, -0.3));
        tips.push(g.vert(add(add(p, n, L * (0.45 + t * 0.4)), o, L * (1 - t * 0.35)), norm(add(n, o, 0.3)), 0, 1, 0.4 + 0.6 * t, age + 0.2 * t, 0, rn));
        g.tri(g.vert(add(p, s, 0.004), nn, -1, 0, 0.25 + 0.6 * t, age - 0.15, 0, rn), g.vert(add(p, s, -0.004), nn, 1, 0, 0.25 + 0.6 * t, age - 0.15, 0, rn), tips[i]);
      }
      g.far(tips[0], tips[1], tips[2]);
    }
  }
  return g.finish(8);
}

/** Old man's beard (Tillandsia usneoides): grey threads that fork and curl. */
export function usnea(r, { threads = 5, len = 1 } = {}) {
  const g = new Geo(); g.thin = true;
  for (let q = 0; q < threads; q++) {
    const L = len * (0.45 + r() * 0.55), n = Math.round(L * 17), a = r() * 6.28;
    const sp = spine([Math.cos(a) * 0.045 * r(), 0.02, Math.sin(a) * 0.045 * r()], [Math.cos(a) * 0.2, -1, Math.sin(a) * 0.2], [Math.cos(a), 0, Math.sin(a)], L, n, { droop: 3.5 * len, wob: 0.34, r });
    tube(g, sp, 0.0034, 0.0016, { part: 0, age: 0.35, step: 2 });
    for (let k = 1; k < n; k++) for (let j = 0; j < 2; j++) {
      const f = sp[k], b = r() * 6.28, o = norm([Math.cos(b), -0.5 - r(), Math.sin(b)]);
      blade(g, spine(f.p, o, norm([-o[1], o[0], 0.2]), (0.05 + r() * 0.06) * (1 - f.t * 0.4), 2, { curl: (r() - 0.5) * 3 }), { w: 0.0026, prof: 'grass', nx: 1, age: 0.35 + r() * 0.4, rnd: r(), ao: 0.7 + r() * 0.3, far: (k + j) % 3 === 0 });
    }
  }
  return fine(g.finish(0.9 / len));
}

const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Cushion relief 0..1 of the coat at a point: domes of two sizes that merge. */
export const cushionField = (x, y, z) => {
  const a = worley3(x * 2.3, y * 2.3, z * 2.3)[0], b = worley3(x * 5.1 + 7, y * 5.1, z * 5.1)[0];
  return 0.62 * Math.sqrt(Math.max(0, 1 - a * a * 1.15)) + 0.38 * Math.sqrt(Math.max(0, 1 - b * b * 1.2));
};
/**
 * The coarse index of a big surface. The culler (core/cull.js) switches detail per cell of 2.4 units and sorts triangles into
 * cells by their centre, so each cell is simplified alone and its border kept. Otherwise holes open where a fine cell meets a coarse one.
 */
export function coarse(index, pos, ratio, err, C = 2.4) {
  const cell = (a, b, c) => [HALF.x, 0, HALF.z].map((h, e) => Math.floor(Math.max(0, (pos[a * 3 + e] + pos[b * 3 + e] + pos[c * 3 + e]) / 3 + h) / C)).join(), lists = new Map(), out = [];
  for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]], k = cell(...t); if (!lists.has(k)) lists.set(k, []); lists.get(k).push(...t); }
  for (const [k, l] of lists) {
    let best = l;
    for (const ring of [0.08, 0.2, 0.4]) { // vertices this close to the wall of the cell stay, so that no triangle slips into the next one
      const lock = new Uint8Array(pos.length / 3);
      for (const v of l) if ([HALF.x, 0, HALF.z].some((h, e) => { const q = (pos[v * 3 + e] + h) / C; return Math.abs(q - Math.round(q)) * C < ring; })) lock[v] = 1;
      const [ix] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(l), pos, 3, pos, 3, [0, 0, 0], lock, Math.max(3, Math.round((l.length / 3) * ratio) * 3), err / MeshoptSimplifier.getScale(pos, 3), ['LockBorder', 'Permissive']);
      let ok = ix.length > 0; for (let i = 0; ok && i < ix.length; i += 3) ok = cell(ix[i], ix[i + 1], ix[i + 2]) === k;
      if (ok) { best = ix; break; }
    }
    for (const v of best) out.push(v);
  }
  return out;
}
/**
 * Grows one continuous moss body over the given surfaces. thick(p, n, id) is the depth in world units, below 0 where bare:
 * there the coat dives under the bark, so its edge follows the relief. Grooves are bridged by smoothing first.
 */
export async function mossCoat(sources, thick, hidden, target, species = () => 0.5) {
  await MeshoptSimplifier.ready;
  const P = [], N = [], A = [], I = [], keep = [], rims = []; // keep: fine triangles along crests; rims: places for single shoots there
  for (const { pos, nrm, idx, id, smooth = 10 } of sources) {
    const map = new Int32Array(pos.length / 3).fill(-1), old = [];
    const T = [], tris = [];
    const depth = new Float32Array(pos.length / 3).fill(NaN);
    const at = (v) => { if (Number.isNaN(depth[v])) { const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], n = [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]]; let t = p[1] < 6.35 ? -1 : thick(p, n, id); if (t > 0 && hidden(p, n, id)) t = -1; depth[v] = t; } return depth[v]; };
    for (let i = 0; i < idx.length; i += 3) {
      const t = Math.max(at(idx[i]), at(idx[i + 1]), at(idx[i + 2]));
      if (t <= -0.02) continue;
      for (let k = 0; k < 3; k++) { const v = idx[i + k]; if (map[v] < 0) { map[v] = old.length; old.push(v); T.push(Math.max(-0.05, depth[v])); } tris.push(map[v]); }
    }
    const n = old.length; if (!n) continue;
    let q = new Float32Array(n * 3), m = new Float32Array(n * 3), t = Float32Array.from(T);
    old.forEach((v, i) => { for (let k = 0; k < 3; k++) { q[i * 3 + k] = pos[v * 3 + k]; m[i * 3 + k] = nrm[v * 3 + k]; } });
    const base = q.slice(), rest = new Float32Array(n).fill(9);
    { // Where the surface goes on bare the coat must thin out to nothing, or its last triangles end as a sharp sheet in the air.
      const seen = new Map(), key = (a, b) => (a < b ? a * 16777216 + b : b * 16777216 + a);
      for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { const e = key(old[tris[i + k]], old[tris[i + (k + 1) % 3]]); seen.set(e, (seen.get(e) || 0) + 1); }
      for (const [e, c] of seen) if (c > 1) seen.delete(e); else seen.set(e, 0);
      for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const e = key(idx[i + k], idx[i + (k + 1) % 3]), c = seen.get(e); if (c !== undefined) seen.set(e, c + 1); }
      for (const [e, c] of seen) if (c > 1) for (const v of [Math.floor(e / 16777216), e % 16777216]) if (depth[v] > -0.9) rest[map[v]] = 0; // not where the ground hides it, nor at the rim of the surface itself
      for (let it = 0; it < 16; it++) for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) {
        const a = tris[i + k], b = tris[i + (k + 1) % 3], l = Math.hypot(base[a * 3] - base[b * 3], base[a * 3 + 1] - base[b * 3 + 1], base[a * 3 + 2] - base[b * 3 + 2]);
        rest[a] = Math.min(rest[a], rest[b] + l); rest[b] = Math.min(rest[b], rest[a] + l);
      }
    }
    for (let it = 0; it < smooth; it++) {
      const q2 = new Float32Array(n * 3), m2 = new Float32Array(n * 3), t2 = new Float32Array(n), w = new Float32Array(n);
      for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) {
        const a = tris[i + k], b = tris[i + (k + 1) % 3];
        for (const [x, y] of [[a, b], [b, a]]) { w[x]++; t2[x] += t[y]; for (let e = 0; e < 3; e++) { q2[x * 3 + e] += q[y * 3 + e]; m2[x * 3 + e] += m[y * 3 + e]; } }
      }
      for (let i = 0; i < n; i++) { const c = 0.6 / w[i]; t[i] = t[i] * 0.4 + t2[i] * c; for (let e = 0; e < 3; e++) { q[i * 3 + e] = q[i * 3 + e] * 0.4 + q2[i * 3 + e] * c; m[i * 3 + e] = m[i * 3 + e] * 0.4 + m2[i * 3 + e] * c; } }
    }
    // Before a crest with bare wood behind it the mat thins to nothing. At full thickness it would end there as one straight outline.
    let crest = new Float32Array(n);
    for (let i = 0; i < n; i++) { const o = norm([m[i * 3], m[i * 3 + 1], m[i * 3 + 2]]); crest[i] = step(0.009, 0.04, (base[i * 3] - q[i * 3]) * o[0] + (base[i * 3 + 1] - q[i * 3 + 1]) * o[1] + (base[i * 3 + 2] - q[i * 3 + 2]) * o[2]) * step(0.68, 0.36, rest[i]); }
    for (let it = 0; it < 4; it++) for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { // carried down the slope, fading over a finger's width
      const a = tris[i + k], b = tris[i + (k + 1) % 3], l = 5 * Math.hypot(base[a * 3] - base[b * 3], base[a * 3 + 1] - base[b * 3 + 1], base[a * 3 + 2] - base[b * 3 + 2]);
      crest[a] = Math.max(crest[a], crest[b] - l); crest[b] = Math.max(crest[b], crest[a] - l);
    }
    const first = P.length / 3;
    for (let i = 0; i < n; i++) {
      const o = norm([m[i * 3], m[i * 3 + 1] + 0.12, m[i * 3 + 2]]), k = step(-0.02, 0.06, (t[i] = Math.min(t[i], rest[i] * 0.4 - 0.02, 0.13 - 0.15 * crest[i])));
      // Smoothing may bridge a groove but not cut a crest: there the bare edge of the wood would show as a line.
      const cut = Math.min(0, (q[i * 3] - base[i * 3]) * o[0] + (q[i * 3 + 1] - base[i * 3 + 1]) * o[1] + (q[i * 3 + 2] - base[i * 3 + 2]) * o[2]); for (let e = 0; e < 3; e++) q[i * 3 + e] -= o[e] * cut;
      const s = [base[i * 3] + (q[i * 3] - base[i * 3]) * k, base[i * 3 + 1] + (q[i * 3 + 1] - base[i * 3 + 1]) * k, base[i * 3 + 2] + (q[i * 3 + 2] - base[i * 3 + 2]) * k];
      const lump = cushionField(...s), d = t[i] > 0 ? t[i] * (0.3 + 1.05 * lump) : t[i], p = add(s, o, d);
      const rim = crest[i] > 0.35 && crest[i] < 0.9 && t[i] > 0; keep.push(crest[i] > 0.6 && t[i] > 0 && i % 3 === 0 ? 1 : 0); if (rim) rims.push({ p, n: o, t: t[i], kind: species(...s) });
      P.push(...p); A.push(Math.min(1, Math.max(0, t[i] / 0.1)), lump, species(...s), 0.72 + 0.28 * step(0.1, 0.8, lump)); // gentle: the mesh is coarser than the domes, more would show its triangles
    }
    const nn = new Float32Array(n * 3);
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]].map((v) => [P[(first + v) * 3], P[(first + v) * 3 + 1], P[(first + v) * 3 + 2]]);
      const f = cross(add(b, a, -1), add(c, a, -1));
      for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) nn[tris[i + k] * 3 + e] += f[e];
      I.push(first + tris[i], first + tris[i + 1], first + tris[i + 2]);
    }
    for (let i = 0; i < n; i++) { const v = norm([nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]]), s = v[0] * m[i * 3] + v[1] * m[i * 3 + 1] + v[2] * m[i * 3 + 2] < 0 ? -1 : 1; N.push(...norm([v[0] * s * 0.45 + m[i * 3] * 0.55, v[1] * s * 0.45 + m[i * 3 + 1] * 0.55, v[2] * s * 0.45 + m[i * 3 + 2] * 0.55])); }
  }
  const pos = new Float32Array(P);
  // The thinning towards the border counts as shape: without it the slope is cut out and the mat ends along the sides of triangles.
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), pos, 3, new Float32Array(A), 4, [0.02, 0, 0, 0], Uint8Array.from(keep), target * 3, 0.004, ['Permissive']);
  const g = new BufferGeometry();
  g.userData.rims = rims; g.userData.kept = keep.reduce((a, b) => a + b, 0);
  g.userData.short = coarse(index, pos, 0.55, 0.02); g.userData.shortAt = COAT_FAR;
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('aA', new BufferAttribute(new Float32Array(A), 4)); g.setIndex(new BufferAttribute(index, 1));
  return g;
}
/** Even random points on the coat: [{ p, n, t (0 at the edge .. 1), lump, kind }]. */
export function onCoat(g, count, r) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, a = g.attributes.aA.array, ix = g.index.array, cum = new Float32Array(ix.length / 3);
  let sum = 0;
  const V = (arr, v) => [arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2]];
  for (let i = 0; i < cum.length; i++) { const A = V(p, ix[i * 3]), c = cross(add(V(p, ix[i * 3 + 1]), A, -1), add(V(p, ix[i * 3 + 2]), A, -1)); sum += Math.hypot(...c); cum[i] = sum; }
  const out = [];
  for (let k = 0; k < count; k++) {
    const x = r() * sum; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; }
    let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const [i, j, l] = [ix[lo * 3], ix[lo * 3 + 1], ix[lo * 3 + 2]], w = 1 - u - v, mix3 = (f) => [0, 1, 2].map((e) => f[i * 3 + e] * w + f[j * 3 + e] * u + f[l * 3 + e] * v);
    out.push({ p: mix3(p), n: norm(mix3(n)), t: a[i * 4] * w + a[j * 4] * u + a[l * 4] * v, lump: a[i * 4 + 1] * w + a[j * 4 + 1] * u + a[l * 4 + 1] * v, kind: a[i * 4 + 2] });
  }
  return { points: out, area: sum / 2 };
}
