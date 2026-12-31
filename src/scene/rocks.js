// Weathered limestone in the Seiryu/Ryuoh family: plane-cut bodies, stepped bedding, fracture blocks, solution pits.
import { Vector3 } from 'three/webgpu';
import { cross, sign, Fn, vec2, vec3, vec4, float, uv, attribute, positionWorld, positionLocal, cameraViewMatrix, normalWorldGeometry, mix, smoothstep, step, abs, length, fract, floor, min, normalize, color, texture, max, dot, dFdx, dFdy, select, pow, If, mat4, sin } from 'three/tsl';
import { rng, noise3, hash1 } from '../core/noise.js';
import { tankMaterial, path } from '../core/material.js';
import { WATER_Y, HALF } from '../config.js';
import { U } from '../core/env.js';
import { SCAPE as layout0 } from '../scapes/index.js';
import { hash, clamp01, sstep, vertexNormals, relief, levels, eyePoint, mergeParts, placeSplit, proxy, fb, bakeRelief, cellular, facets, bakeSurface, march, toEye, FILM, natural } from './meshkit.js';

const BEDS = layout0.beds ?? 0; // 0 to 1: how far the bedding outweighs the breakage, for stone that is all one slanting grain
const DIP = ((layout0.dip ?? -12) * Math.PI) / 180; // bedding of the whole stone family

/** Welded grid on the surface of a box; coordinates in -1..1. */
function boxGrid(nx, ny, nz) {
  const N = [nx, ny, nz], id = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1), v = [], idx = [];
  const at = (c) => {
    const q = c[0] + (nx + 1) * (c[1] + (ny + 1) * c[2]);
    if (id[q] < 0) { id[q] = v.length / 3; v.push((c[0] / nx) * 2 - 1, (c[1] / ny) * 2 - 1, (c[2] / nz) * 2 - 1); }
    return id[q];
  };
  const c = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, w = (a + 2) % 3;
    for (const s of [0, N[a]]) for (let i = 0; i < N[u]; i++) for (let j = 0; j < N[w]; j++) {
      const g = (di, dj) => { c[a] = s; c[u] = i + di; c[w] = j + dj; return at(c); };
      const A = g(0, 0), B = g(1, 0), C = g(1, 1), D = g(0, 1);
      if ((i + j) & 1) { if (s) idx.push(A, B, C, A, C, D); else idx.push(A, C, B, A, D, C); }
      else if (s) idx.push(A, B, D, B, C, D); else idx.push(A, D, B, B, D, C);
    }
  }
  return { v: Float32Array.from(v), idx: Uint32Array.from(idx) };
}
/** Worley with the vector to the nearest site: [F1, F2, id, dx, dy, dz]. */
const W = new Float64Array(6);
function cells(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let f1 = 99, f2 = 99;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const a = X + i, b = Y + j, c = Z + k;
    const dx = x - a - hash(a, b, c), dy = y - b - hash(a + 57, b, c), dz = z - c - hash(a, b + 113, c);
    const d = dx * dx + dy * dy + dz * dz;
    if (d < f1) { f2 = f1; f1 = d; W[2] = hash(a, b, c + 71); W[3] = dx; W[4] = dy; W[5] = dz; } else if (d < f2) f2 = d;
  }
  W[0] = Math.sqrt(f1); W[1] = Math.sqrt(f2);
  return W;
}
const crease = (n) => 1 - Math.abs(n * 2 - 1);

/** Stone that would pass the glass is held just behind it, a little hollow, so that no two stones share a plane. */
const press = (v, lim, id) => { const e = Math.abs(v) - lim; return e <= 0 ? v : Math.sign(v) * (lim - (0.05 + 0.13 * (id % 1)) * (e / (e + 0.4))); };

function cutPlanes(seed, fill) {
  const r = rng(seed * 31 + 5), P = [];
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const n = [0, 1, 2].map((k) => (k === a ? s : (r() - 0.5) * (a === 1 ? 0.55 : 0.42)));
    P.push([...n, 0.9 + r() * 0.1]);
  }
  for (let i = 0; i < 9; i++) {
    const a = i % 3, n = [0, 1, 2].map((k) => (k === a ? (r() - 0.5) * 0.5 : (r() < 0.5 ? -1 : 1) * (0.55 + r() * 0.6)));
    P.push([...n, (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2])) * (fill + (r() - 0.35) * 0.2)]);
  }
  return P;
}
const bodyScale = (planes, x, y, z) => {
  let t = 1.12;
  for (const p of planes) {
    const k = p[0] * x + p[1] * y + p[2] * z;
    if (k <= 0.05) continue;
    const q = p[3] / k, h = Math.max(0.035 - Math.abs(t - q), 0) / 0.035;
    t = Math.min(t, q) - h * h * 0.035 * 0.25;
  }
  // Water-worn boulders: towards a full ellipsoid instead of a cut block.
  return layout0.round ? t + (1.02 / (Math.abs(x) ** 2.5 + Math.abs(y) ** 2.5 + Math.abs(z) ** 2.5) ** 0.4 - t) * layout0.round : t;
};

/** Bed boundaries, 1 to 9 cm apart: many thin partings, a few massive beds. Looked up as [bed, position in it 0..1, thickness]. */
const SPAN = 40, FINE = 100, strata = (() => {
  const r = rng(4711), lut = new Float32Array(SPAN * FINE * 3);
  for (let y = 0, n = 0; y < SPAN; n++) {
    const t = r() < 0.42 ? 0.1 + 0.14 * r() : 0.3 + 0.6 * r() ** 1.3;
    for (let i = Math.ceil(y * FINE); i < Math.min(SPAN * FINE, (y + t) * FINE); i++) lut.set([n, (i / FINE - y) / t, t], i * 3);
    y += t;
  }
  return (y) => { const i = Math.floor((((y % SPAN) + SPAN) % SPAN) * FINE) * 3; return [lut[i], lut[i + 1], lut[i + 2]]; };
})();

/** The bank is three masses, split by two dark clefts: [x at mid height, lean, half width, depth]. */
const CLEFTS = [[-7.2, -0.1, 0.42, 0.95], [-4.25, 0.07, 0.36, 0.8]];
function cleave(p, mid) { // only the face towards the water is cut
  let most = 0, near = 0;
  CLEFTS.forEach(([x, lean, half, depth], i) => {
    const d = Math.abs(p.x - x - lean * (p.y - 3.5) - 0.5 * (noise3(p.y * 0.8, i * 9, 2) - 0.5) - 0.14 * (noise3(p.y * 3.1, i * 9, 5) - 0.5));
    const m = (1 - sstep(half * 0.55, half, d)) * sstep(-0.25, 0.25, p.z - mid); p.z -= m * depth; most = Math.max(most, m);
    near = Math.max(near, (1 - sstep(half, half + 0.3, d)) * sstep(-0.45, -0.1, p.z + m * depth - mid));
  });
  return [most, near];
}

/** Rounds off the lips of the clefts, where a bed cut across is left as a thin blade. k: how much, per vertex. */
function wear(pos, idx, k) {
  const sum = new Float32Array(pos.length), n = new Float32Array(k.length);
  for (let it = 0; it < 7; it++) {
    sum.fill(0); n.fill(0);
    for (let i = 0; i < idx.length; i += 3) for (let c = 0; c < 3; c++) {
      const a = idx[i + c], b = idx[i + ((c + 1) % 3)]; if (!k[a] && !k[b]) continue;
      for (let d = 0; d < 3; d++) { sum[a * 3 + d] += pos[b * 3 + d]; sum[b * 3 + d] += pos[a * 3 + d]; } n[a]++; n[b]++;
    }
    for (let i = 0; i < k.length; i++) if (k[i]) for (let d = 0; d < 3; d++) pos[i * 3 + d] += (sum[i * 3 + d] / n[i] - pos[i * 3 + d]) * 0.7 * k[i];
  }
}

/** h half size; place(v) maps local to world in place. Returns a mesh part with shader attributes. */
export function makeRock({ h, seed, res, q, c, ground, fill = 0.72, cave = null, big = true, mass = null, tone = hash(seed, 9), wetAt = null, buried, loose = false }) {
  const n = h.map((v) => Math.max(3, Math.round((2 * v) / res)));
  const { v, idx } = boxGrid(...n), nv = v.length / 3;
  const planes = cutPlanes(seed, fill);
  const f = Math.min(1, Math.max(0.12, Math.min(...h) / 1.1)), k = 1 / f; // feature size follows the stone, up to a point
  const pos = new Float32Array(nv * 3), A = new Float32Array(nv * 4), B = new Float32Array(nv * 4);
  const ox = hash(seed, 1) * 90, oy = hash(seed, 2) * 90, oz = hash(seed, 3) * 90;
  for (let i = 0; i < nv; i++) {
    const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2], t = bodyScale(planes, x, y, z);
    const px = x * t * h[0], py = y * t * h[1], pz = z * t * h[2];
    const wx = noise3(px * 0.55 * k + ox, py * 0.55 * k + oy, pz * 0.55 * k + oz) - 0.5, wz = noise3(px * 0.55 * k + oz, py * 0.55 * k + ox, pz * 0.55 * k + oy) - 0.5;
    pos[i * 3] = px + wx * 0.14 * f; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz + wz * 0.14 * f;
  }
  // Beds are cut along one world plane, so the dip runs on from stone to stone however each one is turned.
  const U = big ? new Vector3(-Math.sin(DIP), Math.cos(DIP), 0).applyQuaternion(q.clone().invert()) : new Vector3(0, 1, 0);
  const lift = mass === null ? oy : c.y * Math.cos(DIP) - c.x * Math.sin(DIP) + mass * 13.3, cleft = new Float32Array(nv), lip = new Float32Array(nv); // stones of one mass share their beds
  const n0 = vertexNormals(pos, idx), e3 = (u) => u * Math.abs(u) ** 1.6;
  for (let i = 0; i < nv; i++) {
    const j = i * 3, nx = n0[j], ny = n0[j + 1], nz = n0[j + 2];
    const x = pos[j] * k + ox, y = pos[j + 1] * k + oy, z = pos[j + 2] * k + oz, side = 1 - (nx * U.x + ny * U.y + nz * U.z) ** 2;
    // Bedding: every bed keeps its own overhang, which drifts along the face.
    const bw = (pos[j] * U.x + pos[j + 1] * U.y + pos[j + 2] * U.z) * k + lift + 0.16 * (noise3(x * 0.45, y * 0.45, z * 0.45) - 0.5) + (big && BEDS ? stray(x, y, z) : 0);
    const [bed, fr, th] = strata(bw), sw = Math.min(0.6, Math.max(0.08, (1.7 * res * k) / th)); // a step never narrower than the mesh can carry, or it breaks into teeth
    const over = (b) => (hash(b, 3) - 0.5) * 0.9 + (noise3(b * 7.31, x * 0.4, z * 0.4) - 0.5) * 1.5;
    const st = sstep(1 - sw, 1, fr), gr = Math.max(0, 1 - Math.abs(fr - 1 + sw * 0.6) / sw);
    const lay = big && BEDS ? BEDS * sstep(0.32, 0.58, noise3(x * 0.55 + 4, y * 0.55, z * 0.55)) : 0, calm = 1 - 0.6 * lay; // here the grain lies open, there a face has broken across it
    let d = side * (1 + 0.3 * lay) * ((0.1 + 0.3 * Math.min(1, th)) * (over(bed) * (1 - st) + over(bed + 1) * st) + 0.07 * (fr * (1 - st) - 0.5) - (0.08 + 0.13 * lay) * gr * (big && BEDS ? open(bed, x, y, z) : 1));
    // Fracture blocks: tilted facets with a step at each joint.
    let w = cells(x * 0.8, y * 1.15, z * 0.95);
    const sk = sstep(0.42, 0.62, noise3(x * 0.9, y * 0.9, z * 0.9) * 0.7 + 0.3 * noise3(x * 2.1, y * 2.1, z * 2.1));
    const h2 = hash((w[2] * 4096) | 0, 5), h3 = hash((w[2] * 4096) | 0, 6), h4 = hash((w[2] * 4096) | 0, 7);
    d += calm * (0.17 * (w[2] - 0.5) + 0.4 * (w[3] * (h2 - 0.5) + w[4] * (h3 - 0.5) + w[5] * (h4 - 0.5)));
    if (big) { // whole flanks broken away along a few large joints
      w = cells(x * 0.33 + 3, y * 0.36, z * 0.36);
      d += (0.4 + 0.6 * calm) * 0.42 * (w[2] - 0.6) + 0.2 * (w[3] * (hash((w[2] * 4096) | 0, 1) - 0.5) + w[4] * (hash((w[2] * 4096) | 0, 2) - 0.5));
      const J = clamp01(1 - (w[1] - w[0]) / 0.07); d -= J * J * 0.16;
      w = cells(x * 0.8, y * 1.15, z * 0.95);
    }
    let joint = w[2] > 0.35 ? clamp01(1 - (w[1] - w[0]) / 0.09) : 0;
    d -= joint * 0.12 * calm;
    if (big) {
      w = cells(x * 2.6 + 7, y * 4.2, z * 2.8);
      d += calm * (0.06 * (w[2] - 0.5) + 0.17 * (w[3] * (h3 - 0.5) + w[4] * (hash((w[2] * 4096) | 0, 8) - 0.5)));
      const j2 = clamp01(1 - (w[1] - w[0]) / 0.14); d -= j2 * j2 * 0.03 * (0.3 + sk);
      // Solution pits and karren flutes live on exposed skin; fracture faces stay calm.
      const q1 = noise3(x * 2.4 + 0.5 * wob(x, y, z), y * 5.2, z * 2.4), r1 = crease(q1);
      const r2 = crease(noise3(x * 6.1, y * 11.5 + q1 * 2, z * 6.1));
      const kr = crease(noise3(x * 3.3 + q1, y * 0.55, z * 3.3 + q1));
      d += sk * (0.022 * (r1 ** 6 - 0.2) + 0.03 * (r2 ** 4 - 0.3)) - sk * side * 0.05 * kr ** 10 + (1 - sk) * 0.012 * (noise3(x * 4, y * 4, z * 4) - 0.5);
    }
    d *= f * (big ? layout0.crisp ?? 1 : 1);
    A[i * 4 + 1] = sk;
    A[i * 4 + 2] = (x * 0.74 + y * 0.52 - z * 0.42) / 1.35 + 0.75 * noise3(x * 0.8, y * 0.8, z * 0.8) + 0.12 * noise3(x * 4, y * 4, z * 4);
    A[i * 4 + 3] = bw * f;
    B[i * 4] = (y * 0.8 - x * 0.45 + z * 0.5) / 0.8 + 0.6 * noise3(z, x, y) + 0.1 * noise3(x * 5, y * 5, z * 5);
    B[i * 4 + 1] = tone;
    // Move along a rounded body's normal: true normals converge at the cut edges and would fold the surface.
    let sx = e3(pos[j] / h[0]) / h[0], sy = e3(pos[j + 1] / h[1]) / h[1], sz = e3(pos[j + 2] / h[2]) / h[2]; const sl = Math.hypot(sx, sy, sz) || 1;
    const al = d * Math.min(1, 0.35 + Math.max(0, (sx * nx + sy * ny + sz * nz) / sl)); sx *= al / sl; sy *= al / sl; sz *= al / sl;
    n0[j] = pos[j] + sx; n0[j + 1] = pos[j + 1] + sy; n0[j + 2] = pos[j + 2] + sz;
  }
  const p = new Vector3();
  for (let i = 0; i < nv; i++) {
    p.set(n0[i * 3], n0[i * 3 + 1], n0[i * 3 + 2]).applyQuaternion(q).add(c);
    if (cave) {
      const wob2 = 0.25 * (noise3(p.x * 2, p.y * 2, 3) - 0.5);
      const e = ((p.x - cave.c[0]) / cave.r[0]) ** 2 + ((p.y - cave.c[1]) / cave.r[1]) ** 2 + wob2;
      if (e < 1 && p.z > cave.c[2] - cave.r[2] - 0.6) p.z = Math.min(p.z, cave.c[2] + 0.2 - (cave.r[2] + 0.2) * Math.pow(1 - e, 0.35) + 0.3 * (noise3(p.x * 3, p.y * 3, 8) - 0.5));
    }
    if (mass !== null) [cleft[i], lip[i]] = cleave(p, c.z);
    pos[i * 3] = press(p.x, 11.97, tone); pos[i * 3 + 1] = Math.max(0.03, p.y); pos[i * 3 + 2] = press(p.z, 4.47, tone);
  }
  if (mass !== null) wear(pos, idx, lip);
  const spot = !loose ? -1 : Math.round((c.x / HALF.x + 1) * 511.5) * 512 + Math.round((c.z / HALF.z + 1) * 255.5); // where a loose stone was laid, both coordinates in one number
  const home = loose === 'sits' ? -2 - spot : spot; // below -1: too heavy to roll, it only tilts and sinks
  const nrm = vertexNormals(pos, idx), cv = relief(pos, nrm, idx, big ? 9 : 3);
  for (let i = 0; i < nv; i++) {
    A[i * 4] = cv[i] / (big ? 0.05 : 0.35 * res) - 2.4 * cleft[i];
    B[i * 4 + 2] = home;
    B[i * 4 + 3] = big ? 1 + (wetAt ? wetAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) : 0) : 0;
  }
  return levels({ pos, nrm, idx, attrs: { aA: A, aB: B } }, Math.min(...h), buried);
}
// Where stone is all grain, no parting runs straight or open from edge to edge: the beds sway, slip a little against each other at every large joint, and a crack that gapes here has healed over a hand further on.
const stray = (x, y, z) => { const w = cells(x * 0.62 + 11, y * 0.62, z * 0.62), e = sstep(0, 0.16, w[1] - w[0]); return BEDS * (0.15 * (w[2] - 0.5) * e + 0.24 * (noise3(x * 0.7 + 5, y * 0.7, z * 0.7) - 0.5) + 0.08 * (noise3(x * 2.1, y * 2.1 + 5, z * 2.1) - 0.5)); };
const open = (bed, x, y, z) => { const n = 0.3 + 0.7 * sstep(0.33, 0.6, noise3(x * 0.95 + bed * 3.7, y * 0.95, z * 0.95 + bed * 1.9)), own = hash(bed, 9); return 1 - BEDS + BEDS * n * (0.6 + 1.3 * own * own); };
const wob = (x, y, z) => noise3(x * 1.7, y * 1.7, z * 1.7) - 0.5;

/** Baked stone tiles, shared with the wood shader for its stains, films and fuzz. */
export const stone = {};

const RELIEF = 0.17; // depth of the stone tile, world units

function rockMaterial(renderer, carry, feet) {
  // Bedded, broken stone on 24 cm: ledges of uneven thickness, blocks tilted along joints, open cracks and pits.
  const face = bakeSurface(renderer, 2048, Fn(() => {
    const p = uv(), w = p.add(vec2(fb(p.mul(5), vec2(5), 4), fb(p.mul(5).add(2.5), vec2(5), 4)).sub(0.5).mul(0.11)).toVar();
    const bed = (n, o) => { // x protrusion, y closeness to the parting below or above
      const v = w.y.mul(n).add(o).toVar(), i = floor(v).toVar(), f = fract(v).toVar(), k = (d) => hash1(vec2(i.add(d).add(n).mod(n), o * 7 + 3));
      return vec2(mix(k(0), k(1), smoothstep(0.86, 0.97, f)), smoothstep(0.1, 0.0, min(f, f.oneMinus())).mul(step(0.35, k(0))));
    };
    const b1 = bed(8, 0.3).toVar(), b2 = bed(23, 0.6).toVar(), layered = smoothstep(0.38, 0.6, fb(p.mul(4).add(1.3), vec2(4), 3)).toVar();
    const f1 = facets(w.mul(vec2(6, 9)), vec2(6, 9)).toVar(), f2 = facets(w.mul(vec2(17, 25)).add(0.4), vec2(17, 25)).toVar(), pt = cellular(w.mul(44), 44).toVar();
    const crack = smoothstep(0.05, 0.01, f1.y).mul(step(0.55, f1.z)).toVar(), hair = smoothstep(0.07, 0.02, f2.y).mul(step(0.72, f2.z)).toVar();
    const pit = smoothstep(0.42, 0.15, pt.x).mul(step(0.7, pt.z)).toVar(), grain = fb(p.mul(64), vec2(64), 4).sub(0.5).toVar();
    const h = float(0.42).add(b1.x.sub(0.5).mul(0.4)).add(b2.x.sub(0.5).mul(layered.mul(0.2).add(0.04))).add(f1.x.mul(0.34)).add(f2.x.sub(0.2).mul(0.19)).add(grain.mul(0.24))
      .sub(b1.y.mul(0.2)).sub(b2.y.mul(layered).mul(0.13)).sub(crack.mul(0.3)).sub(hair.mul(0.1)).sub(pit.mul(0.12));
    return vec4(h.clamp(0, 1), fb(p.mul(vec2(7, 11)), vec2(7, 11), 5, 0.62), max(crack, b1.y.mul(0.7)), f1.z.mul(0.5).add(f2.z.mul(0.3)).add(grain.mul(0.5)).add(0.1));
  })(), { w: 2.4, h: 2.4, relief: RELIEF, name: 'rock' });

  // Second scale, read at a hand's breadth: chipped facets, pits, hairlines and crystal grain.
  const grit = bakeRelief(renderer, 1024, Fn(() => {
    const p = uv(), w = p.add(vec2(fb(p.mul(9), vec2(9), 4), fb(p.mul(9).add(4.5), vec2(9), 4)).sub(0.5).mul(0.1)).toVar();
    const f1 = facets(w.mul(11), 11).toVar(), f2 = facets(w.mul(31).add(0.3), 31).toVar(), g = cellular(p.mul(120), 120).toVar(), pt = cellular(w.mul(38), 38).toVar(), pt2 = cellular(w.mul(15), 15).toVar();
    const rough = smoothstep(0.35, 0.62, fb(p.mul(5).add(2.2), vec2(5), 4)).toVar();
    const pit = max(smoothstep(0.42, 0.14, pt.x).mul(step(0.62, pt.z)), smoothstep(0.3, 0.14, pt2.x).mul(step(0.72, pt2.z))).toVar();
    const hair = smoothstep(0.045, 0.012, f1.y).mul(step(0.4, f1.z)).toVar();
    const h = float(0.5).add(f1.x.mul(0.34)).add(f2.x.mul(rough.mul(0.3).add(0.06))).add(g.x.sub(0.45).mul(rough.mul(-0.16).sub(0.07))).add(fb(p.mul(90), vec2(90), 3).sub(0.5).mul(0.22)).sub(pit.mul(0.24)).sub(hair.mul(0.24));
    const speck = g.z.mul(0.55).add(fb(p.mul(26), vec2(26), 4).mul(0.45));
    return vec4(h.clamp(0, 1), speck, 0, 1);
  })(), 1.9, 'grit');

  Object.assign(stone, { face: face.a }); const gritT = texture(grit);

  const a = attribute('aA', 'vec4'), b = attribute('aB', 'vec4');
  const cs = Math.cos(DIP), sn = Math.sin(DIP), rot = (v, s) => vec3(v.x.mul(cs).add(v.y.mul(sn * s)), v.y.mul(cs).sub(v.x.mul(sn * s)), v.z);
  const N = normalize(normalWorldGeometry);
  const q0 = rot(positionWorld, 1).add(vec3(b.y.mul(13), b.y.mul(7), b.y.mul(29))).toVar(), nq = rot(N, 1).toVar(), flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))).toVar(),
    an = abs(normalize(nq.mul(0.35).add(rot(flat.mul(sign(dot(flat, N))), 1)))).toVar(); // by the face as it lies, not by its rounded normal: over a ledge the two part, and the stone would be drawn out into streaks
  const far = length(eyePoint.sub(positionWorld)).toVar(), px = max(length(dFdx(q0)), length(dFdy(q0))).toVar(), SC = 1 / 2.4;
  // Relief with parallax in the plane the stone faces most; it fades where two planes meet and where it is finer than a pixel.
  const eq = rot(toEye, 1).toVar(), isX = an.x.greaterThan(max(an.y, an.z)), isY = an.y.greaterThan(max(an.x, an.z));
  const pick = (v) => select(isX, v.zy, select(isY, v.xz, v.xy)), P2 = pick(q0).toVar(), dx = dFdx(P2).mul(SC).toVar(), dy = dFdy(P2).mul(SC).toVar(), off = select(isX, 0, select(isY, 0.37, 0.71)).toVar();
  const top = max(an.x, max(an.y, an.z)), mid = an.x.add(an.y).add(an.z).sub(top).sub(min(an.x, min(an.y, an.z)));
  const look = select(isX, abs(eq.x), select(isY, abs(eq.y), abs(eq.z))).toVar(); // seen along the plane, the relief would smear
  const deep = smoothstep(0.013, 0.005, px).mul(smoothstep(0.02, 0.25, top.sub(mid))).mul(step(0.5, b.w)).mul(path.mirrorOn.oneMinus()).mul(smoothstep(0.55, 0.9, look)).toVar(); // none in a reflection
  const hit = march(P2, vec3(pick(eq), look), RELIEF * 0.55, 10, deep, (p) => face.a.sample(p.mul(SC).add(off)).grad(dx, dy).w).toVar();
  const q = q0.add(select(isX, vec3(0, hit.y, hit.x), select(isY, vec3(hit.x, 0, hit.y), vec3(hit.xy, 0)))).toVar();
  // Every tile is read only in the planes that count: one on most faces, two along the edges.
  const w0 = pow(an, vec3(6)).toVar(), w1 = w0.div(w0.x.add(w0.y).add(w0.z)).sub(0.04).max(0).toVar(), w = w1.div(w1.x.add(w1.y).add(w1.z)).toVar();
  const read = Fn(() => {
    const X = dFdx(q0).toVar(), Y = dFdy(q0).toVar(), Q = q.toVar(), W = w.toVar(), f = vec4(0).toVar(), g = vec4(0).toVar(), s = vec4(0).toVar(), t = vec4(0).toVar(), o = (v) => v.sub(0.5).mul(2);
    const plane = (k, pick2, shift, lift) => If(k.greaterThan(0), () => {
      const p = pick2(Q).toVar(), x = pick2(X).toVar(), y = pick2(Y).toVar(), at = (T, scale) => T.sample(p.mul(scale).add(shift)).grad(x.mul(scale), y.mul(scale)).toVar();
      const b0 = at(face.b, SC), c0 = at(face.a, 0.11), d0 = at(gritT, 2.6);
      f.addAssign(at(face.a, SC).mul(k)); g.addAssign(vec4(lift(o(b0.x), o(b0.y)).negate(), b0.z).mul(k)); s.addAssign(vec4(c0.w, c0.x, d0.x, d0.w).mul(k)); t.addAssign(vec4(lift(d0.y.sub(0.5), d0.z.sub(0.5)), 0).mul(k));
    });
    plane(W.x, (v) => v.zy, 0, (u, v) => vec3(0, v, u)); plane(W.y, (v) => v.xz, 0.37, (u, v) => vec3(u, 0, v)); plane(W.z, (v) => v.xy, 0.71, (u, v) => vec3(u, v, 0));
    return mat4(f, g, s, t);
  })().toVar();
  const f1 = read.element(0).toVar(), f2 = read.element(1).toVar(), f3 = read.element(2).toVar(), gF = f2.xyz, gloss = f2.w;
  const t1 = { h: f1.w, extra: f1.x }, t3 = { h: f3.x, extra: f3.y }, open = mix(float(1), f1.z, layout0.worn ?? 1), t2 = { h: f3.z, extra: f3.w, g: read.element(3).xyz };
  const skin = a.y, big = b.w.min(1), run = b.w.sub(1).clamp(0, 1); // run: 1 where the seep keeps the stone wet
  const cav = a.x.clamp(-1.6, 1.6).toVar();
  const h = t1.h.mul(0.6).add(t2.h.mul(0.4)).toVar();
  const g = gF.mul(mix(float(0.85), 1.15, skin)).mul(layout0.worn ?? 1).add(t2.g.mul(0.9));
  const normal = normalize(N.sub(rot(g.sub(nq.mul(dot(g, nq))), -1)));

  const y = positionWorld.y, rag = t3.h.sub(0.4).mul(1.2).add(t1.h.sub(0.4).mul(0.35));
  const dry = smoothstep(0.24, 0.46, y.sub(WATER_Y).add(rag.mul(0.22))).toVar();
  // The water film: whole at the waterline and under a seep, then torn into patches by dry islands, always broken by open pores.
  const above = smoothstep(0.0, 0.04, y.sub(WATER_Y)).toVar(), reach = max(smoothstep(0.75, 0.05, y.sub(WATER_Y)), run).toVar();
  const film = above.mul(smoothstep(0.38, 0.6, reach.add(t3.extra.sub(0.5).mul(0.7)).add(t1.extra.sub(0.5).mul(0.8)).sub(h.sub(0.45).mul(0.5)))).toVar();
  const pores = smoothstep(0.3, 0.44, t2.h).toVar();
  const lam = t1.h.mul(0.5).add(0.3);
  const v3 = t3.extra.mul(0.6).add(t1.extra.mul(0.4));
  const cool = mix(color(0x4a4d50), color(0x7d8284), smoothstep(0.3, 0.72, v3)), warm = mix(color(0x57503f), color(0x8a8069), smoothstep(0.3, 0.7, v3));
  let c = mix(cool, warm, smoothstep(0.42, 0.62, t3.extra.add(fract(b.y).sub(0.5).mul(0.35)))).mul(lam.mul(0.95).add(0.5));
  c = c.mul(t1.extra.sub(0.5).mul(1.3).add(t2.extra.sub(0.5).mul(1.0)).add(1).max(0.3)).mul(gloss.sub(0.5).mul(0.7).add(1)).mul(smoothstep(0.22, 0.6, t2.h).mul(0.6).add(0.5));
  // The cavity is in the colour too: most of this stone is lit by the room and the water alone, where shading says little.
  c = c.mul(open.mul(1.5).add(0.1)).mul(f1.y.mul(-0.55).add(1));
  // Pale worn ridges, brown dirt packed into the grooves.
  c = mix(c, color(0xaba594), smoothstep(0.35, 1.5, cav.add(t1.h.sub(0.42)).add(t2.h.sub(0.55).mul(1.4))).mul(skin.mul(0.35).add(0.2)));
  const dirt = smoothstep(0.1, 1.2, cav.negate().add(h.oneMinus().sub(0.6).mul(0.7)));
  c = mix(c, color(0x3a2e1f).mul(0.75), dirt.mul(skin.mul(0.35).add(0.5)));
  c = mix(c, color(0x7a4f28), smoothstep(0.66, 0.78, t3.extra).mul(smoothstep(0.45, 0.7, t1.extra)).mul(0.45));
  // Calcite sheets cut through the body, so the lines stay continuous over steps.
  const line = (s, width) => { const d = abs(fract(s).sub(0.5)).toVar(); return smoothstep(width.mul(1.5), width.mul(0.55), d); };
  const vw = smoothstep(0.42, 0.7, t3.h.add(t1.extra.sub(0.5).mul(0.5))).mul(0.034).add(t2.extra.sub(0.5).mul(0.012)).max(0.0005);
  const vein = max(line(a.z, vw), line(b.x.mul(1.0), vw.mul(0.5)).mul(0.8)).mul(big).mul(smoothstep(0.22, 0.5, t1.extra)).toVar();
  c = mix(c, color(0xd2cdbf).mul(h.mul(0.5).add(0.65)), vein.mul(0.85));

  const up = normal.y;
  // Under water: brown film and settled silt on ledges, a hint of algae where light falls.
  const wet = dry.oneMinus();
  const clean = step(1.9, b.y).toVar(); // the spawning stone, which the rams keep bare
  const silt = smoothstep(0.55, 0.95, up).mul(smoothstep(0.75, 0.3, h)).mul(smoothstep(0.3, 0.6, t3.extra)).mul(wet).mul(clean.oneMinus());
  c = c.mul(mix(0.38, 0.44, wet)).mul(step(1, b.y).mul(0.75).add(clean).add(1)); // tone above 1: the paler stone of the rear, which no lamp reaches directly
  c = mix(c, color(0x54472f).mul(0.6), silt.mul(0.75));
  c = mix(c, color(0x46501f).mul(h.mul(0.6).add(0.3)), smoothstep(0.1, 0.9, up).mul(smoothstep(0.5, 0.75, t3.h.add(t1.extra.mul(0.3)))).mul(wet).mul(0.42));
  // Dark film settles in every recess the snails miss, and leaves the edges bare.
  const film2 = smoothstep(0.0, 0.9, cav.negate().add(float(0.5).sub(t1.h).mul(1.3)).add(float(0.5).sub(t2.h).mul(1.1)).add(t3.extra.sub(0.5).mul(1.4))).mul(wet).mul(clean.mul(-0.85).add(1));
  c = mix(c, mix(color(0x16190e), color(0x2f3519), t2.extra), film2.mul(0.72));
  // The film of algae and dust that wood and old leaves carry too, thinner.
  c = mix(c, FILM.mul(t2.extra.mul(0.8).add(0.6)), smoothstep(0.3, 0.85, smoothstep(-0.1, 0.9, up).mul(0.6).add(h.oneMinus().sub(0.4).mul(0.6)).add(t3.extra.sub(0.5).mul(1.2)).add(0.1)).mul(mix(0.12, 0.5, wet)).mul(clean.mul(-0.85).add(1)).mul(natural));
  // Splash line: dark cyanobacteria film with a broken mineral rim.
  const rim = y.sub(WATER_Y).add(rag.mul(0.22));
  c = mix(c, color(0x1d1c14).mul(h.add(0.3)), smoothstep(-0.1, 0.02, rim).mul(smoothstep(0.42, 0.24, rim)).mul(0.86));
  c = mix(c, color(0xb5b0a0), smoothstep(0.045, 0.0, abs(rim.sub(0.4))).mul(smoothstep(0.45, 0.65, t1.extra)).mul(0.4));
  c = c.mul(film.mul(-0.5).add(1)); // wet stone is darker
  // Lichen crusts on dry stone.
  c = mix(c.mul(vec3(...(layout0.stoneTint ?? [1, 1, 1]))), color(0x9aa088).mul(h.mul(0.6).add(0.5)), dry.mul(film.oneMinus()).mul(smoothstep(0.64, 0.69, t3.h.add(t2.extra.sub(0.5).mul(0.35)))).mul(0.4));
  const foot = feet(c, positionWorld, P2, h, t3.extra, t2.extra, up, mix(0.3, 1, big).mul(clean.mul(-0.8).add(1))).toVar();
  c = foot.xyz;
  const ao = smoothstep(-1.5, 0.4, cav).mul(0.7).add(0.3).mul(open.mul(0.5).add(0.5)).mul(smoothstep(0.2, 0.55, t2.h).mul(0.4).add(0.6));
  // Mica and quartz: small flat faces, each tilted its own way, that flash when they line up with a lamp and the eye.
  // They grow with distance to stay about four pixels wide, and give up beyond 4 mm.
  const size = far.mul(0.0032).clamp(0.007, 0.05).log2().ceil().exp2().toVar(), cell = positionWorld.div(size).toVar(), ci = floor(cell).toVar();
  const k0 = fract(ci.mul(vec3(0.1031, 0.103, 0.0973))).toVar(), k1 = k0.add(dot(k0, k0.yxz.add(33.33))).toVar(), rnd = fract(k1.xxy.add(k1.yxx).mul(k1.zyx)).toVar();
  const spark = step(0.9, fract(rnd.x.mul(7.13).add(rnd.y.mul(3.7)))).mul(smoothstep(0.5, 0.32, length(fract(cell).sub(rnd.mul(0.3).add(0.35))))).mul(smoothstep(0.05, 0.028, far.mul(0.0032))).mul(film2.oneMinus()).mul(dirt.oneMinus()).mul(mix(0.55, 1, dry)).toVar();
  const gN = normalize(mix(normal, normalize(N.add(rnd.sub(0.5).mul(1.5))), spark));
  // Worn and broken faces are smooth, pores and dirt are not.
  const polish = smoothstep(0.42, 0.68, t2.extra.mul(0.55).add(t1.extra.mul(0.45)).add(cav.mul(0.07))).mul(smoothstep(0.3, 0.55, t2.h)).mul(dirt.mul(-0.7).add(1)).toVar();
  const rough = mix(mix(float(0.93), 0.46, polish), 0.34, vein.mul(0.6)).add(gloss.sub(0.5).mul(-0.25));
  const spot = select(b.z.lessThan(-1.5), b.z.negate().sub(2), b.z);
  const m = tankMaterial({
    name: 'rock', solid: true, position: positionLocal.add(carry(positionLocal, vec2(floor(spot.div(512)).div(511.5), spot.mod(512).div(255.5)).sub(1).mul(vec2(HALF.x, HALF.z)), step(b.w, 0.5), step(0, b.z), step(b.z, -1.5))) /* fragments and pebbles lie on the live ground, the small ones roll, the heavier ones tilt */, color: c.mul(spark.mul(1.2).add(1)).max(0.004), normal: gN, ao,
    roughness: mix(mix(mix(rough, rough.mul(0.8), wet).add(film.mul(0.15)), 0.16, spark), 0.92, foot.w).clamp(0.1, 1), specular: mix(mix(float(0.45), 0.8, polish).mul(film.mul(-0.6).add(1)), 1, spark),
    clearcoat: film.mul(pores).mul(0.8), clearcoatRoughness: mix(float(0.1), 0.38, smoothstep(0.25, 0.7, t1.h.add(t2.extra.sub(0.5).mul(0.6)))),
  });
  // Water rounds off what it covers: the film follows the stone, not its grain.
  // Where the seep runs, small uneven waves travel down it.
  const wave = y.mul(26).add(t1.extra.mul(11)).add(t3.extra.mul(17)).add(U.time.mul(5)).toVar(), flow = vec3(sin(wave), 0, sin(wave.mul(0.73).add(positionWorld.x.mul(19)))).mul(run.mul(above).mul(0.11));
  m.clearcoatNormalNode = normalize(cameraViewMatrix.transformDirection(normalize(mix(N, normal, 0.24).add(flow))));
  return m;
}

export function buildRocks(world) {
  const { layout, ground, renderer } = world, r = rng(layout.seed * 97 + 3), v = new Vector3();
  const surface = (x, z) => (ground.isLand(x, z) ? ground.land(x, z) : ground.bed(x, z));
  const rad = Math.PI / 180, all = [];
  const add = (part, id) => {
    all.push(part);
    if (id) world.hard.push({ id, kind: 'rock', mesh: proxy(part) });
  };
  // How wet the seeps keep a point: full within 2 cm of a run, gone at 7.
  const runs = [layout.seep, layout.back.seep].filter((s) => s.length > 1).map((s) => s.map((p) => world.cm(p)));
  const wetAt = (x, y, z) => {
    let d = 9;
    for (const s of runs) for (let i = 0; i < s.length - 1; i++) {
      const [ax, ay, az] = s[i], bx = s[i + 1][0] - ax, by = s[i + 1][1] - ay, bz = s[i + 1][2] - az, t = clamp01(((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz));
      d = Math.min(d, Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t));
    }
    return sstep(0.75, 0.2, d);
  };
  // The brooding cave: where it opens, its middle, the flat stone in the mouth (its top), and where it looks.
  const [cx, cz] = (layout.cave).p.map((d) => d / 10), yaw0 = layout.cave.yaw * rad, dir = [Math.sin(yaw0), Math.cos(yaw0)], flat = world.cm((layout.rocks.find((k) => k.id === 'C5') || { p: [0, 0, 0] }).p);
  const mouth = [cx + dir[0] * 0.75, 0, cz + dir[1] * 0.75]; mouth[1] = ground.bed(mouth[0], mouth[2]) + 0.35;
  if (!layout.openFloor) world.cave = { mouth, inside: [cx, ground.bed(cx, cz) + 0.3, cz], stone: [flat[0], flat[1] + 0.13, flat[2]], dir };
  layout.rocks.forEach((k, i) => {
    const h = k.s.map((s) => s / 20), c = new Vector3(...world.cm(k.p)), q = world.rockRotation(...k.r.map((d) => d * rad));
    if (k.s[1] < 13 && k.s[1] > 6) c.y -= 0.12; // small stones sit in the bed, not on it
    const area = 8 * (h[0] * h[1] + h[1] * h[2] + h[0] * h[2]), bank = /^R[1-4]$/.test(k.id);
    const mass = { R2: 0, R3: 0, R1: 1, R4: 2 }[k.id] ?? null;
    const res = Math.max(0.024, Math.min(0.062, 0.021 * Math.sqrt(area) ** 0.42 + 0.01)) * (/[BC]/.test(k.id[0]) ? 1.2 : 1);
    const cave = k.id === 'R1' ? { c: [-5.5, 2.0, 0], r: [0.85, 0.6, 1.25] } : null;
    const seed = layout.seed * 100 + i * 7 + 1;
    add(makeRock({ h, seed, res, q, c, ground: surface, buried: world.buried, fill: k.fill ?? (bank ? 0.76 : k.id === 'C5' ? 0.5 : 0.68), big: k.id !== 'C5', cave, mass, wetAt, tone: k.tone !== undefined ? k.tone : k.id === 'C5' ? 2 : k.id[0] === 'B' ? 1 + hash(i, 5) * 0.5 : mass === null ? undefined : [0.24, 0.72, 0.4][mass] }), k.id);
    const planes = cutPlanes(seed, k.fill ?? (bank ? 0.76 : 0.68));
    for (let x = -h[0]; x <= h[0]; x += 0.24) for (let y = -h[1]; y <= h[1]; y += 0.24) for (let z = -h[2]; z <= h[2]; z += 0.24) {
      const m = Math.max(Math.abs(x) / h[0], Math.abs(y) / h[1], Math.abs(z) / h[2], 1e-3);
      if (m * 1.02 + 0.34 / Math.min(h[0], h[1], h[2]) > bodyScale(planes, x / h[0] / m, y / h[1] / m, z / h[2] / m)) continue;
      v.set(x, y, z).applyQuaternion(q).add(c); world.occ.splat(v.x, v.y, v.z, 0.15, 2.2, [0.09, 0.088, 0.08]);
    }
  });

  // Rubble wedged into the joints of the cliff, so no soil shows between the big stones.
  const wedge = layout.openFloor ? [] : [[-9.7, 6.3, 0.95, 0.6], [-9.75, 3.0, 1.35, 0.6], 
    [-3.3, 6.6, -4.0, 0.6], [-11.35, 6.75, 0.95, 0.75], [-11.3, 1.9, 1.7, 0.7], [-8.6, 1.4, 1.5, 0.6], [-6.4, 1.2, 0.6, 0.5], [-5.2, 6.75, -1.7, 0.6], [-8.9, 6.55, 0.2, 0.55]];
  // Two tall slabs set back in the joints carry the cliff behind the front stones.
  for (const [x, y, z, hx, hy, hz, i] of layout.openFloor ? [] : [[-7.7, 3.5, -0.62, 1.0, 3.1, 0.8, 0], [-9.8, 3.6, 0.25, 0.8, 3.1, 0.7, 1], [-4.75, 3.5, -2.45, 0.8, 3.1, 0.7, 2]]) {
    add(makeRock({ h: [hx, hy, hz], seed: 3900 + i, res: 0.075, q: world.rockRotation(0.2 - i * 0.2, 0, -0.17), c: new Vector3(x, y, z), ground: surface, buried: world.buried, fill: 0.8, mass: [0, 0, 2][i], tone: 0.3 }));
  }
  wedge.forEach(([x, y, z, s], i) => add(makeRock({
    h: [s * (0.8 + r() * 0.4), s * (0.5 + r() * 0.3), s * (0.6 + r() * 0.3)], seed: 4000 + i, res: 0.055, q: world.rockRotation(r() * 6, (r() - 0.5) * 0.5, -0.2 + (r() - 0.5) * 0.4), c: new Vector3(x, y, z), ground: surface, buried: world.buried, fill: 0.72,
  })));

  // Mixed gravel where the path sand thins out into the soil, thickest at the front pane.
  for (let i = 0, t = 0; i < 46 && t < 4000; t++) {
    const x = 0.2 + r() * 8.4, z = 4.36 - 3.4 * r() ** 2.6, e = ground.pathEdge(x, z);
    if (Math.abs(e + 0.05) > 0.36 * (0.4 + r())) continue;
    const s = 0.014 + 0.03 * r() ** 2, y = world.sand.surface(x, z) + s * 0.1;
    add(makeRock({ h: [s * (0.9 + r() * 0.4), s * 0.7, s * (0.8 + r() * 0.3)], seed: 5200 + i, res: s / 2.2, q: world.rockRotation(r() * 6.28, r() - 0.5, r() - 0.5), c: new Vector3(x, y, z), ground: surface, buried: world.buried, fill: 0.55, big: false, loose: true }));
    i++;
  }

  // Fragments and pebbles gather at the feet, downslope of their parent stone.
  const feet = layout.rocks.filter((k) => !/^(R5|R6|B.*|C.*)$/.test(k.id));
  const foot = (spread) => {
    if (!feet.length) return null;
    const k = feet[(r() * feet.length) | 0], a = r() * 6.283, yaw = k.r[0] * rad;
    const lx = Math.cos(a) * (k.s[0] / 20 + spread * r() ** 2), lz = Math.sin(a) * (k.s[2] / 20 + spread * r() ** 2);
    let x = k.p[0] / 10 + lx * Math.cos(yaw) + lz * Math.sin(yaw), z = k.p[2] / 10 - lx * Math.sin(yaw) + lz * Math.cos(yaw);
    const n = ground.normal(ground.bed, Math.max(-11.8, Math.min(11.8, x)), Math.max(-4.3, Math.min(4.3, z)));
    const s = r() * spread; x += n[0] * s * 2; z += n[2] * s * 2;
    return Math.hypot(x - mouth[0], z - mouth[2]) > 0.75 && ground.inside(x, z, 0.12) && ground.landEdge(x, z) < -0.1 ? [x, z] : null;
  };
  const scatter = (count, spread, size, res, big) => {
    for (let i = 0, t = 0; i < count && t < count * 20; t++) {
      const p = foot(spread); if (!p) continue;
      const s = size(), y = world.sand.surface(...p) + s * 0.1;
      if (world.solid(p[0], y, p[1]) < s * 0.15) continue;
      const h = [s * (0.8 + r() * 0.5), s * (0.4 + r() * 0.35), s * (0.6 + r() * 0.4)];
      add(makeRock({ h, seed: 9000 + t + count * 40, res: res(s), q: world.rockRotation(r() * 6.28, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7), c: new Vector3(p[0], y, p[1]), ground: surface, buried: world.buried, fill: big ? 0.66 : 0.6, big: false, loose: s < 0.08 || 'sits' }));
      i++;
    }
  };
  scatter(layout.rubble ?? 95, 0.7, () => 0.06 + 0.22 * r() ** 2.2, (s) => Math.max(0.02, s / 5), true);
  scatter(290, 0.9, () => 0.013 + 0.024 * r() ** 2, (s) => s / 1.6, false);

  // A few river pebbles dropped along the sand, singly and in twos and threes.
  for (let i = 0, t = 0; i < 42 && t < 1400; t++) {
    const x = -3.4 + r() * 11.4, z = -3 + r() * 7.2, e = ground.pathEdge(x, z);
    if (e > -0.06 || r() > Math.exp(e * 1.6) + 0.12) continue;
    for (let n = 1 + ((r() * 2.6) | 0); n--; i++) {
      const px = x + (r() - 0.5) * 0.3, pz = Math.min(4.3, z + (r() - 0.5) * 0.3), s = 0.014 + 0.018 * r() ** 2.4, y = world.sand.surface(px, pz) - s * 0.05;
      if (world.solid(px, y, pz) < s) continue;
      add(makeRock({ h: [s * (0.9 + r() * 0.5), s * 0.62, s * (0.8 + r() * 0.3)], seed: 7000 + i * 3, res: s / 3.4, q: world.rockRotation(r() * 6.28, 0.2 * (r() - 0.5), 0.2 * (r() - 0.5)), c: new Vector3(px, y, pz), ground: surface, buried: world.buried, fill: 0.5, big: false, loose: true }));
    }
  }

  const m = rockMaterial(renderer, world.carry, world.feet); // others read its grain too
  if (!all.length) return; // a shore of bare mud has not one stone
  placeSplit(world, mergeParts(all), m, 'rocks', { order: -3 });
}
