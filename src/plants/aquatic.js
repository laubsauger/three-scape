// Underwater planting: reads the layout zones, scatters the species of aq_species.js and tells the light volume about them.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Vector3 } from 'three/webgpu';
import { HALF, LAYER, TANK, WATER_Y } from '../config.js';
import { VOL } from '../core/medium.js';
import { U } from '../core/env.js';
import { rng, fbm3 } from '../core/noise.js';
import { giveOf, packRoom, perchAt, placeMatrix, turner, SHAPE, V } from './leaf.js';
import { pressedAt, roomOf } from './pane.js';
import { cushionField, onCoat } from './em_moss.js';
import * as S from './aq_species.js';
import { prepareSkin } from './skin.js';

const MOSS_AT = 0.0044; // pixel size from which moss sprigs are drawn with fewer, broader fronds
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Distance to a moss spot. Cushions reach further along the bark (ax, k) than across it. */
const reachTo = (s, x, y, z) => { const dx = x - s.p.x, dy = y - s.p.y, dz = z - s.p.z, u = s.ax ? dx * s.ax[0] + dy * s.ax[1] + dz * s.ax[2] : 0; return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz + u * u * (s.ax ? 1 / (s.k * s.k) - 1 : 0))); };
/** Thin film around cushions and rhizomes: the same surface, hardly lifted. aA.x = how closed it is; the shader tears its edge. */
function mossFilm(hard, spots, ok) {
  const P = [], A = [], I = [];
  for (const h of hard) {
    const near = spots.filter((s) => s.id === h.id);
    if (!near.length) continue;
    const g = h.mesh.geometry, pos = g.attributes.position.array, nrm = g.attributes.normal.array, idx = g.index.array, n = pos.length / 3, T = new Float32Array(n), under = new Uint8Array(n), map = new Int32Array(n).fill(-1);
    for (const s of near) {
      const reach = s.R * s.film;
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let d = reachTo(s, x, y, z);
        if (d > reach * 1.3 || nrm[i * 3] * s.n.x + nrm[i * 3 + 1] * s.n.y + nrm[i * 3 + 2] * s.n.z < 0) continue;
        if (s.ax) d *= 1 + fbm3(x * 3.2, y * 3.2, z * 3.2, 2) * 0.9; // tongues and gaps
        if (d < s.hole * s.R) under[i] = 1; // a cushion covers it
        T[i] = Math.max(T[i], 1 - Math.max(0, d / s.R - s.core) / (s.film - s.core));
      }
    }
    for (let i = 0; i < idx.length; i += 3) {
      if (Math.max(T[idx[i]], T[idx[i + 1]], T[idx[i + 2]]) <= 0.1 || (under[idx[i]] && under[idx[i + 1]] && under[idx[i + 2]])) continue;
      const v0 = idx[i] * 3; if (!ok(pos[v0], pos[v0 + 1], pos[v0 + 2])) continue;
      for (let k = 0; k < 3; k++) {
        const v = idx[i + k];
        if (map[v] < 0) { map[v] = P.length / 3; const e = 0.004 + 0.01 * T[v]; P.push(pos[v * 3] + nrm[v * 3] * e, pos[v * 3 + 1] + nrm[v * 3 + 1] * e, pos[v * 3 + 2] + nrm[v * 3 + 2] * e); A.push(T[v], 0.5, 1, 1); }
        I.push(map[v]);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aA', new BufferAttribute(new Float32Array(A), 4));
  g.setIndex(new BufferAttribute(new Uint32Array(I), 1)); g.computeVertexNormals(); g.userData.shortAt = 0.002;
  return g;
}

/** Closed moss skin: copies the hardscape triangles inside the spots and lifts them into domes; the rim dives under the bark. */
function mossBody(hard, spots, ok) {
  const P = [], A = [], I = [];
  for (const h of hard) {
    const near = spots.filter((s) => s.id === h.id);
    if (!near.length) continue;
    const g = h.mesh.geometry, pos = g.attributes.position.array, nrm = g.attributes.normal.array, idx = g.index.array, T = new Float32Array(pos.length / 3), map = new Int32Array(T.length).fill(-1);
    for (let i = 0; i < T.length; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      let t = -0.03;
      for (const s of near) {
        const d = reachTo(s, x, y, z) / s.R;
        if (d > 1.3) continue;
        const e = d + fbm3(x * 4, y * 4, z * 4, 2) * 0.9 + fbm3(x * 10, y * 10, z * 10, 2) * 0.45 + 0.06, f = nrm[i * 3] * s.n.x + nrm[i * 3 + 1] * s.n.y + nrm[i * 3 + 2] * s.n.z;
        if (e < 1) t = Math.max(t, s.H * (Math.sqrt(1 - Math.max(0, e) ** 2) * step(-0.1, 0.35, f) - 0.12));
      }
      T[i] = t > 0 && !ok(x, y, z) ? -0.03 : t;
    }
    for (let i = 0; i < idx.length; i += 3) {
      if (Math.max(T[idx[i]], T[idx[i + 1]], T[idx[i + 2]]) <= 0) continue;
      for (let k = 0; k < 3; k++) {
        const v = idx[i + k];
        if (map[v] < 0) {
          map[v] = P.length / 3;
          const q = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], t = Math.max(-0.03, T[v]), lump = cushionField(...q), d = t > 0 ? t * (0.3 + 1.1 * lump) : t;
          P.push(q[0] + nrm[v * 3] * d, q[1] + nrm[v * 3 + 1] * d, q[2] + nrm[v * 3 + 2] * d); A.push(clamp(t / 0.05), lump, 0, 0.25 + 0.75 * step(0.15, 0.75, lump));
        }
        I.push(map[v]);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aA', new BufferAttribute(new Float32Array(A), 4));
  g.setIndex(new BufferAttribute(new Uint32Array(I), 1)); g.computeVertexNormals();
  return g;
}

/** Bakes copies of several plants into one mesh. A species with few copies of each variant is drawn by one call that way instead of two per variant. */
function bakeCopies(meshes, shortAt) {
  let nv = 0, ni = 0, nf = 0; for (const { geometry: g, count: c } of meshes) { nv += g.attributes.position.count * c; ni += g.index.count * c; nf += (g.userData.short ?? g.index.array).length * c; }
  const out = { position: 3, normal: 3, tangent: 4, lf: 4, aux: 4, iSeed: 4 }, A = Object.fromEntries(Object.entries(out).map(([k, n]) => [k, new Float32Array(nv * n)])), I = new Uint32Array(ni), F = new Uint32Array(nf), m = new Matrix4(), v = new Vector3();
  let at = 0, i0 = 0, f0 = 0;
  for (const { geometry: g, instanceMatrix, count } of meshes) {
    const a = g.attributes, n = a.position.count, seed = a.iSeed.array;
    for (let c = 0; c < count; c++) {
      m.fromArray(instanceMatrix.array, c * 16); const e = m.elements, q = [0, 4, 8].map((k) => e[k] ** 2 + e[k + 1] ** 2 + e[k + 2] ** 2);
      for (let i = 0; i < n; i++) {
        const o = at + i; v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(A.position, o * 3);
        const [x, y, z] = [a.normal.getX(i) / q[0], a.normal.getY(i) / q[1], a.normal.getZ(i) / q[2]], [s, t, u] = [a.tangent.getX(i), a.tangent.getY(i), a.tangent.getZ(i)];
        for (let k = 0; k < 3; k++) { A.normal[o * 3 + k] = e[k] * x + e[4 + k] * y + e[8 + k] * z; A.tangent[o * 4 + k] = e[k] * s + e[4 + k] * t + e[8 + k] * u; }
        A.tangent[o * 4 + 3] = a.tangent.getW(i);
        for (let k = 0; k < 4; k++) A.iSeed[o * 4 + k] = seed[c * 4 + k];
      }
      A.lf.set(a.lf.array, at * 4); A.aux.set(a.aux.array, at * 4);
      for (const k of g.index.array) I[i0++] = k + at;
      for (const k of g.userData.short ?? g.index.array) F[f0++] = k + at;
      at += n;
    }
  }
  const g = new BufferGeometry(); for (const k in out) g.setAttribute(k, new BufferAttribute(A[k], out[k]));
  g.setIndex(new BufferAttribute(I, 1)); g.userData.short = F; g.userData.shortAt = shortAt;
  return g;
}

/** Whether the segment p-q goes through the triangle at offset o of T. */
function pierces(S, i, T, o) {
  const px = S[i], py = S[i + 1], pz = S[i + 2], dx = S[i + 3] - px, dy = S[i + 4] - py, dz = S[i + 5] - pz, ax = T[o], ay = T[o + 1], az = T[o + 2];
  const ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az, vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az, hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
  if (Math.abs(det) < 1e-12) return false;
  const sx = px - ax, sy = py - ay, sz = pz - az, a = (sx * hx + sy * hy + sz * hz) / det; if (a < 0 || a > 1) return false;
  const kx = sy * uz - sz * uy, ky = sz * ux - sx * uz, kz = sx * uy - sy * ux, b = (dx * kx + dy * ky + dz * kz) / det; if (b < 0 || a + b > 1) return false;
  const t = (vx * kx + vy * ky + vz * kz) / det; return t > 0.02 && t < 0.98;
}
/** Buckets of things by place. */
function buckets(size) {
  const map = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + k + 512, f = (x) => Math.floor(x / size);
  const each = (lo, hi, fn) => { for (let i = f(lo[0]); i <= f(hi[0]); i++) for (let j = f(lo[1]); j <= f(hi[1]); j++) for (let k = f(lo[2]); k <= f(hi[2]); k++) if (fn(key(i, j, k))) return true; return false; };
  return { add: (lo, hi, q) => each(lo, hi, (k) => { const l = map.get(k); if (l) l.push(q); else map.set(k, [q]); }), some: (lo, hi, fn) => each(lo, hi, (k) => map.get(k)?.some(fn)) };
}
const box3 = (S) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < S.length; i++) { const k = i % 3; if (S[i] < lo[k]) lo[k] = S[i]; if (S[i] > hi[k]) hi[k] = S[i]; } return [lo, hi]; };
const apart = (a, b) => a.lo[0] > b.hi[0] || a.hi[0] < b.lo[0] || a.lo[1] > b.hi[1] || a.hi[1] < b.lo[1] || a.lo[2] > b.hi[2] || a.hi[2] < b.lo[2];
/** Whether any line of a goes through a leaf face of b. */
const cuts = (a, b) => {
  const T = b.tri; let P = b.planes;
  if (!P) { // most lines stay on one side of a face, which its plane tells quickly
    P = b.planes = new Float64Array((T.length / 9) * 4);
    for (let t = 0, i = 0; t < T.length; t += 9, i += 4) {
      const ux = T[t + 3] - T[t], uy = T[t + 4] - T[t + 1], uz = T[t + 5] - T[t + 2], vx = T[t + 6] - T[t], vy = T[t + 7] - T[t + 1], vz = T[t + 8] - T[t + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = x * T[t] + y * T[t + 1] + z * T[t + 2];
    }
  }
  for (let i = 0; i < a.seg.length; i += 6) {
    let out = false; for (let k = 0; k < 3; k++) if (Math.max(a.seg[i + k], a.seg[i + 3 + k]) < b.lo[k] || Math.min(a.seg[i + k], a.seg[i + 3 + k]) > b.hi[k]) { out = true; break; }
    if (out) continue;
    const S = a.seg, x = S[i], y = S[i + 1], z = S[i + 2], X = S[i + 3], Y = S[i + 4], Z = S[i + 5];
    for (let k = 0, t = 0; t < T.length; t += 9, k += 4) if ((P[k] * x + P[k + 1] * y + P[k + 2] * z > P[k + 3]) !== (P[k] * X + P[k + 1] * Y + P[k + 2] * Z > P[k + 3]) && pierces(S, i, T, t)) return true;
  }
  return false;
};

export function buildAquatic(world) {
  const { ground, tier, layout } = world, D = tier.density, P2 = layout.plant;
  const report = {};
  prepareSkin(world.renderer);
  world.onUpdate(() => { U.frame.value = (U.frame.value + 1) % 1024; }); // drives the noise of see-through leaves
  let total = 0;

  // Signed distance to a zone outline, positive inside.
  const zone = (name) => {
    const P = ground.zones[name];
    return (x, z) => {
      let d = 1e9;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const ax = P[j][0], az = P[j][1], dx = P[i][0] - ax, dz = P[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
        d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return ground.inZone(name, x, z) ? d : -d;
    };
  };
  const Z = Object.fromEntries(['cliffFoot', 'leftCarpet', 'valley', 'thicket', 'coral', 'rightShore', 'ribbons', 'floaters'].map((n) => [n, zone(n)]));
  const drift = (x, z, k = 1) => fbm3(x * 0.8 * k + 40, 7, z * 0.8 * k, 3);
  const free = (x, y, z, m = 0.04) => world.solid(x, y, z) > m;

  /** Jittered grid over a rectangle; density(x, z) 0..1 decides. Returns [{x, y, z, r}] on the soil. */
  const sow = ([x0, x1, z0, z1], gap, seed, density, margin = 0.12) => {
    const r = rng(seed), out = [], g = gap / Math.sqrt(D);
    for (let x = x0; x < x1; x += g) for (let z = z0; z < z1; z += g) {
      const px = x + (r() - 0.5) * g * 1.3, pz = z + (r() - 0.5) * g * 1.3, k = r(), q = r();
      if (!ground.inside(px, pz, margin) || ground.isLand(px, pz)) continue;
      const d = density(px, pz);
      if (d <= k) continue;
      const y = ground.bed(px, pz);
      if (!free(px, y + 0.05, pz)) continue;
      out.push({ x: px, y, z: pz, r: q, d });
    }
    return out;
  };
  // How open a place is to the current, 1 .. 0.25 in the lee of stone and wood: a cone opened upstream. The flow runs right along the bed and left above (currentAt).
  const lee = new Map();
  const shelter = (x, y, z) => {
    const key = `${Math.round(x * 3)},${Math.round(y * 3)},${Math.round(z * 3)}`;
    if (!lee.has(key)) {
      const up = step(1.5, 5.5, y), u = V.norm([up * 2 - 1, 0, -0.4 * up - 0.02]); let open = 1;
      for (const s of [0.35, 0.65, 1, 1.5, 2.1, 2.8]) {
        const q = V.add([x, y, z], u, s);
        if (!ground.inside(q[0], q[2], 0)) break;
        open = Math.min(open, clamp((world.solid(...q) + 0.08) / (0.4 * s)));
      }
      lee.set(key, 0.25 + 0.75 * open);
    }
    return lee.get(key);
  };
  // Leaves that carry a shrimp, and the tops of the carpets.
  const leaves = [], CX = 0.1, cn = Math.round((2 * HALF.x) / CX), cm = Math.round((2 * HALF.z) / CX), top = new Float32Array(cn * cm).fill(-1), mossTop = new Float32Array(cn * cm).fill(-1), tall = new Float32Array(cn * cm).fill(-1);
  const raise = (map, x, y, z) => { const i = Math.floor((x + HALF.x) / CX), j = Math.floor((z + HALF.z) / CX); if (i >= 0 && j >= 0 && i < cn && j < cm) map[i + cn * j] = Math.max(map[i + cn * j], y); };
  const _m = new Matrix4(), _v = new Vector3(), _n = new Vector3(), _k = new Vector3();
  const room = (it) => roomOf(it.m.elements[12], it.m.elements[14]), packed = (list) => list.map((q) => [q.s[0], q.s[1], q.s[2], packRoom(q.s[3], room(q))]);
  /** A plant whose leaves reach far beyond the glass turns about its stem to where they reach least, and shrinks if that is not enough. */
  const past = (f, m) => { let o = 0; for (let k = 0; k < f.p.length; k += 9) { _k.set(f.p[k], f.p[k + 1], f.p[k + 2]).applyMatrix4(m); o = Math.max(o, Math.abs(_k.x) - HALF.x, Math.abs(_k.z) - HALF.z); } return o; };
  const inward = (f, it) => {
    const far = past(f, it.m); if (far < 0.35) return;
    const best = Array.from({ length: 12 }, (_, i) => { const m = it.m.clone().multiply(_m.makeRotationY((i * Math.PI) / 6)); return [past(f, m), m]; }).sort((a, b) => a[0] - b[0])[0];
    it.m = best[1]; for (let k = 0; k < 4 && past(f, it.m) > 0.45; k++) it.m.scale(_k.set(0.85, 0.85, 0.85));
  };
  const tread = (name, motion, f, it) => {
    const own = f.ribs.map((b) => {
      const pts = b.pts.map((q) => _v.set(...q).applyMatrix4(it.m).toArray()), n = b.n.map((q) => _n.set(...q).transformDirection(it.m).toArray()), k = _k.setFromMatrixColumn(it.m, 0).length();
      return { kind: name, pts, n, w: b.w * k, flex: b.flex, ph: b.rnd * 43 + it.s[1] * 6.28, size: b.L * k, shelter: it.s[3], room: room(it), tip: motion.flutter, drag: motion.drag, foot: it.foot };
    });
    for (const q of own) {
      const m = q.pts[2], n = q.n[2], over = V.add(m, n, 0.1), flat = Math.min(q.n[1][1], n[1], q.n[3][1]);
      if (q.w < 0.05 || flat < 0.35 || m[1] > WATER_Y - 0.3 || !ground.inside(m[0], m[2], 0.2) || m[1] < ground.bed(m[0], m[2]) + 0.06 || world.solid(...over) < 0.06) continue;
      if (own.some((o) => o !== q && o.pts.some((p) => Math.hypot(p[0] - over[0], p[1] - over[1], p[2] - over[2]) < 0.09))) continue; // roofed by a sister leaf
      q.score = Math.min(q.w, 0.12) * Math.min(q.size, 0.7) * flat * (m[2] > -1.5 ? 1 : 0.6); leaves.push(q);
    }
  };
  // What a fish must not swim through: broad leaves in 1 to 3 pieces, stems and ribbons as chains.
  const hard = [], hardUp = [], _a = new Vector3();
  const bar = (f, it) => {
    const k = _k.setFromMatrixColumn(it.m, 0).length();
    for (const { pts, w, chain, up } of f.hard) {
      if (!chain && 2 * k * Math.max(...w) < 0.11) continue;
      const q = pts.map((x) => pressedAt(_a.set(...x).applyMatrix4(it.m).toArray(), room(it))); let long = 0; for (let i = 1; i < q.length; i++) long += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]);
      for (const x of q) x[1] = Math.min(x[1], WATER_Y - 0.04);
      const n = Math.min(q.length - 1, chain ? Math.ceil(long / 0.45) : Math.max(1, Math.min(3, Math.round(long / 0.16)))), at = (i) => Math.round((i / n) * (q.length - 1));
      for (let i = 0; i < n; i++) {
        hard.push(...q[at(i)], ...q[at(i + 1)], k * Math.max(...w.slice(at(i), at(i + 1) + 1)));
        if (!up) { hardUp.push(0, 0, 0); continue; }
        const e = V.norm(V.add(q[at(i + 1)], q[at(i)], -1)), u = _a.set(...up[Math.round((at(i) + at(i + 1)) / 2)]).transformDirection(it.m).toArray();
        hardUp.push(...V.norm(V.add(u, e, -V.dot(u, e)))); // square to the segment
      }
    }
  };
  // Leaves do not grow through wood, stone, moss cushions or each other, and nothing small sticks through a broad leaf.
  const skins = buckets(0.16), blades = buckets(0.4), cross = { leaves: 0, before: 0, turned: 0, gone: 0, after: 0 };
  const taken3 = new Set(), press = (p, n) => { const k = p.map((x) => Math.round(x / 0.05)).join(); if (!taken3.has(k)) { taken3.add(k); skins.add(p, p, [p, n]); } };
  const beds = new Map(), bedNear = (x, z) => { const i = Math.round(x * 16), k = Math.round(z * 16), q = i * 4096 + k; let y = beds.get(q); if (y === undefined) beds.set(q, (y = ground.bed(i / 16, k / 16))); return y; };
  const buried = (p) => {
    if (Math.abs(p[0]) > HALF.x + 0.1 || Math.abs(p[2]) > HALF.z + 0.1) return true; // would only be squashed on the glass
    if (p[1] < bedNear(p[0], p[2]) - 0.02) return true;
    let d = 0.0144, side = 1; const lo = p.map((x) => x - 0.12), hi = p.map((x) => x + 0.12);
    skins.some(lo, hi, ([q, n]) => { const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], e = x * x + y * y + z * z; if (e < d) { d = e; side = x * n[0] + y * n[1] + z * n[2]; } return false; });
    return side < -0.02;
  };
  const leafAt = (f, mark, T, m) => {
    const w = (p) => _a.set(...T.at(p)).applyMatrix4(m).toArray(), seg = [], tri = [], spots = [];
    for (let h = mark.hard; h < mark.hard1; h++) {
      const R = f.hard[h].rows.map((r) => r.map(w));
      for (let j = 0; j < 4; j++) for (const c of [0, 1, 2]) { seg.push(...R[j][c], ...R[j + 1][c]); if (c < 2) tri.push(...R[j][c], ...R[j + 1][c], ...R[j][c + 1], ...R[j][c + 1], ...R[j + 1][c], ...R[j + 1][c + 1]); }
      if (h === mark.hard) spots.push(...R.slice(1).flat());
    }
    const s = mark.stalk.map(w); for (let j = 1; j < s.length; j++) seg.push(...(j === 1 ? V.mix(s[0], s[1], 0.3) : s[j - 1]), ...s[j]);
    const [lo, hi] = box3(seg); return { seg, tri, spots, lo, hi };
  };
  const TRIES = [[0, 0.2], [0.3, 0.1], [-0.3, 0.1], [0, 0.4], [0.55, 0.2], [-0.55, 0.2], [0, -0.2], [0.9, 0.3], [-0.9, 0.3], [0, 0.6], [1.3, 0.2], [-1.3, 0.2], [0, 0.15, 0.75], [0.4, 0.35, 0.75], [-0.4, 0.35, 0.75]];
  /** How badly a leaf cuts into things; stops counting at `enough`. */
  const wrong = (q, enough = 1e9) => {
    let n = 0; const seen = new Set();
    for (const s of q.spots) if (buried(s) && (n += 2) >= enough) return n;
    blades.some(q.lo, q.hi, (b) => { if (!seen.has(b)) { seen.add(b); if (!apart(q, b) && (cuts(q, b) || cuts(b, q))) n++; } return n >= enough; });
    return n;
  };
  /** Gives every plant its own mesh in which leaves that cut into something are turned, else left out, but never more than 3 in 10. */
  const fit = (variants, items, shade) => {
    variants.forEach((f) => f.shade(shade));
    const fs = [], its = [];
    for (const it of items) {
      const f = variants[it.v]; let spare = Math.floor(f.marks.length * 0.3);
      const turns = f.marks.map((mark) => {
        let T = turner(), q = leafAt(f, mark, T, it.m), bad = wrong(q); cross.leaves++;
        if (bad) {
          cross.before++;
          for (const t of TRIES) { const T2 = turner(mark, ...t), q2 = leafAt(f, mark, T2, it.m), b2 = wrong(q2, bad); if (b2 < bad) { T = T2; q = q2; bad = b2; if (!bad) break; } }
          if (bad && spare > 0) { spare--; cross.gone++; return null; }
          if (bad) cross.after++; else cross.turned++;
        }
        blades.add(q.lo, q.hi, q);
        return T;
      });
      fs.push(f.refit(turns)); its.push({ ...it, from: it.v, v: fs.length - 1 });
    }
    return [fs, its];
  };
  /** Small stuff that would stick through a broad leaf is turned, pressed down, else left out. Returns what stays. */
  const tuck = (name, variants, items, tries) => {
    const c = (cross[name] = { before: 0, gone: 0 }), _t = new Matrix4(), _r = new Matrix4();
    const hits = (f, m) => {
      const reach = (f.reach ??= Math.max(...f.seg.flat().map((p) => Math.hypot(...p)))) * _a.setFromMatrixScale(m).x, o = _a.setFromMatrixPosition(m).toArray(), q = { lo: o.map((x) => x - reach), hi: o.map((x) => x + reach) }, near = new Set();
      blades.some(q.lo, q.hi, (b) => { if (!apart(q, b)) near.add(b); return false; });
      if (!near.size) return false;
      const seg = f.seg.flatMap((s) => { const [a, b, d] = s.map((p) => _a.set(...p).applyMatrix4(m).toArray()); return [...a, ...b, ...b, ...d]; });
      for (const b of near) if (cuts({ seg }, b)) return true;
      return false;
    };
    return items.filter((it) => {
      const f = variants[it.v]; if (!hits(f, it.m)) return true;
      c.before++;
      for (const [yaw, k, flat] of tries) { _t.copy(it.m).multiply(_r.makeRotationY(yaw)).scale(_a.set(k, k * flat, k)); if (!hits(f, _t)) { it.m = _t.clone(); return true; } }
      c.gone++; return false;
    });
  };
  const wait = (...a) => late.push(() => plant(...a)), late = []; // plants that wait until wood, stone and moss are known
  // Oxygen beads: some leaf edges of some plants, bound to the sway of the leaf they sit on.
  const beads = [], beadRng = rng(77);
  const pearl = (variants, items, count, motion) => {
    const r = beadRng, q = new Vector3();
    for (let n = 0; n < count && items.length;) {
      const it = items[Math.floor(r() * items.length)]; if (r() > (it.m.elements[13] / WATER_Y + 0.35) ** 2 && n++ < count) continue; /* most where the light is strong */ if (room(it) < 0.32 && n++ < count) continue; const f = variants[it.v], N = f.p.length / 3, start = Math.floor(r() * N);
      for (let k = 0, got = 0, want = 3 + Math.floor(r() * 6); k < N && got < want; k++) {
        const i = (start + k * 3) % N, al = f.l[i * 4 + 1];
        if (Math.abs(f.l[i * 4]) < 0.9 || f.a[i * 4 + 3] > 0.5 || al < 0.15 || f.a[i * 4 + 1] < 0.45 || r() < 0.55) continue;
        q.set(f.p[i * 3], f.p[i * 3 + 1], f.p[i * 3 + 2]).applyMatrix4(it.m);
        const s = 0.0045 + r() * r() * 0.009;
        beads.push({ m: new Matrix4().makeScale(s, s, s).setPosition(q), s: [f.a[i * 4], (f.a[i * 4 + 2] * 43 + it.s[1] * 6.28) / 50, Math.round(Math.hypot(f.s[i * 4], f.s[i * 4 + 1], f.s[i * 4 + 2]) * _k.setFromMatrixColumn(it.m, 0).length() * 100) + al * al * motion.flutter * 100, Math.round(giveOf(f.a[i * 4], motion.soft, motion.half) * 1000) + Math.min(0.99, it.s[3])] });
        got++; n++;
      }
      n++;
    }
  };
  // mirror(i): whether variant i also shows in reflections, where fine and dense species are left out or thinned. shadow: false or (i) => whether variant i casts.
  // Shadows come from separate meshes, one per species: the short index, without plants that stand in shade already.
  const casters = [];
  const cast = () => {
    const D = world.occ.dens, sx = VOL.x / TANK.w, sy = VOL.y / TANK.h, sz = VOL.z / TANK.d, top = Math.floor(WATER_Y * sy);
    const shaded = (x, y, z) => { const i = clamp(Math.floor((x + HALF.x) * sx), 0, VOL.x - 1), k = clamp(Math.floor((z + HALF.z) * sz), 0, VOL.z - 1); let s = 0; for (let j = Math.floor(y * sy) + 2; j <= top; j++) s += D[i + VOL.x * (j + VOL.y * k)]; return s > 0.9; };
    const kinds = new Map(); let all = 0, kept = 0;
    for (const { m, list, h } of casters) {
      const some = list.filter((q) => { _k.set(0, h, 0).applyMatrix4(q.m); return !shaded(_k.x, _k.y, _k.z); }), g = new BufferGeometry(), short = m.geometry.userData.short;
      all += (short.length / 3) * list.length; if (!some.length) continue;
      const used = Uint32Array.from(new Set(short)), to = new Map(Array.from(used, (v, i) => [v, i])); // only the vertices the short index needs
      for (const k of ['position', 'normal', 'lf', 'aux', 'tangent']) { const a = m.geometry.attributes[k], n = a.itemSize, b = new Float32Array(used.length * n); used.forEach((v, i) => { for (let j = 0; j < n; j++) b[i * n + j] = a.array[v * n + j]; }); g.setAttribute(k, new BufferAttribute(b, n)); }
      g.setAttribute('iSeed', new InstancedBufferAttribute(new Float32Array(packed(some).flat()), 4)); g.setIndex(new BufferAttribute(short.map((v) => to.get(v)), 1));
      const c = new InstancedMesh(g, m.material, some.length), name = m.name.replace(/_\d+$/, ''); some.forEach((q, i) => c.setMatrixAt(i, q.m));
      if (!kinds.has(name)) kinds.set(name, []); kinds.get(name).push(c); kept += (short.length / 3) * some.length;
    }
    for (const [name, l] of kinds) { const c = world.place(Object.assign(new Mesh(bakeCopies(l), l[0].material), { name: `${name}_shadow` }), 'wet', { mirror: false }); c.layers.set(LAYER.SHADOW); }
    report.casters = `${Math.round(kept / 1000)}k/${Math.round(all / 1000)}k`;
  };
  /** Splits placements over geometry variants. items: [{ m: Matrix4, v: variant index, s: seed vec4 }] */
  const plant = (name, variants, material, items, opts = {}) => {
    let tris = 0, n = 0;
    for (const q of items) inward(variants[q.v], q);
    if (opts.fit) { [variants, items] = fit(variants, items, opts.shade); opts = { ...opts, shade: false }; }
    material.shortAt.value = opts.shortAt ?? 0.0028;
    const few = opts.fit || variants.length > 5 && items.reduce((s, q) => s + variants[q.v].tris, 0) < 115000 && items.length < 22 * variants.length, baked = [[], []];
    variants.forEach((f, i) => {
      const list = items.filter((q) => q.v === i);
      if (!list.length) return;
      let h = 0; for (let k = 1; k < f.p.length; k += 3) h = Math.max(h, f.p[k]);
      for (const q of list) { _k.set(0, h * 0.6, 0).applyMatrix4(q.m); q.s[3] = shelter(_k.x, _k.y, _k.z); if (opts.tread) tread(name, opts.motion, f, q); if (opts.hard) bar(f, q); }
      if (opts.carpet || opts.tall) for (const q of list) {
        const y0 = q.m.elements[13], N = f.p.length / 3, hop = Math.max(1, Math.floor(N / 40));
        for (let k = 0; k < N; k += hop) { _k.set(f.p[k * 3], f.p[k * 3 + 1], f.p[k * 3 + 2]).applyMatrix4(q.m); raise(opts.tall ? tall : top, _k.x, y0 + (_k.y - y0) * (opts.carpet || opts.tall), _k.z); }
      }
      const m = world.instances((opts.shade === false ? f : f.shade(opts.shade)).build(opts.shortAt), material, list.map((q) => q.m), list[0].s ? packed(list) : null, 11 + i * 7 + name.length);
      m.name = `aq_${name}_${i}`;
      const mirror = opts.mirror ? opts.mirror(list[0].from ?? i) : true;
      if (few) baked[mirror ? 1 : 0].push(m); else world.place(m, opts.where || 'wet', { mirror, shadow: false });
      if (opts.shadow !== false && (!opts.shadow || opts.shadow(i))) casters.push({ m, list, h });
      tris += f.tris * list.length; n += list.length;
    });
    if (opts.rim) { // the mirrors leave this plant out, except this close to a pane, where the reflection has to go on. One shape for all of it: one draw.
      const near = items.filter((q) => Math.abs(q.m.elements[12]) > HALF.x - opts.rim || Math.abs(q.m.elements[14]) > HALF.z - opts.rim), f = variants[0];
      if (near.length) world.place(Object.assign(world.instances((opts.shade === false ? f : f.shade(opts.shade)).build(opts.shortAt), material, near.map((q) => q.m), packed(near)), { name: `aq_${name}_rim` }), 'wet', { shadow: false }).layers.disable(LAYER.WET);
    }
    baked.forEach((l, k) => { if (l.length) world.place(Object.assign(new Mesh(bakeCopies(l, opts.shortAt ?? 0.0028), material), { name: `aq_${name}_${k}` }), opts.where || 'wet', { mirror: k === 1, shadow: false }); });
    if (opts.pearl) pearl(variants, items, opts.pearl * D, opts.motion);
    report[name] = [n, tris]; total += tris;
  };
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const seeds = (r, z = 0.5, hue = null) => [clamp(z + (r() - 0.5) * 0.7), hue === null ? r() : clamp(hue + (r() - 0.5) * 0.5), r(), r()];

  // ---- Who grows where on open soil. Values are cover 0..1. ----
  const soil = (x, z) => step(0.02, 0.5, ground.pathEdge(x, z) + drift(x, z, 2.5) * 0.2); // ragged edge against the sand
  const gaps = (x, z) => step(-0.52, -0.2, fbm3(x * 1.7, 21, z * 1.7, 3));
  const cryptArea = (x, z) => Math.max(step(-0.1, 0.5, Z.cliffFoot(x, z) + drift(x, z) * 0.5), step(0, 0.6, Z.rightShore(x, z) + drift(x, z) * 0.7));
  const thick = (x, z) => step(-0.1, 0.25, Z.thicket(x, z) + drift(x, z, 1.6) * 0.45);
  const meadow = (x, z) => step(-0.05, 0.4, Z.valley(x, z) + drift(x, z, 1.4) * 0.5) * (1 - step(0, 0.3, Z.ribbons(x, z)));
  const rear = (x, z) => step(-3.3, -3.9, z) * step(0.1, 0.5, ground.pathEdge(x, z)); // strip along the back pane, planted for whoever walks round
  // 1 between the front pane and the brooding cave: what grows there stays low and thin, so that the sand and the mouth show over it.
  const cx = world.cave ? world.cave.mouth[0] : -99, sight = (x, z) => step(cx - 1.1, cx - 0.2, x) * step(cx + 3.6, cx + 2.6, x) * step(0.2, 1, z);
  // 1 = Monte Carlo, 0 = hairgrass; drifts with interlocking fingers.
  const mcShare = (x, z) => {
    const front = step(-0.6, 0.3, Z.leftCarpet(x, z)) * 0.8 + step(2.2, 4, z) * 0.5 + step(1.2, 0.3, ground.pathEdge(x, z)) * 0.35;
    return step(0.42, 0.62, front + drift(x + 9, z, 0.9) * 0.75);
  };

  // Soft hummocks 0..1, and places where the carpet thins out (0.45..1).
  const hump = (x, z) => clamp(0.42 + fbm3(x * 0.8 + 70, 3, z * 0.8, 3) * 1.9) ** 1.5 * (1 - 0.9 * sight(x, z)), dense = (x, z) => 0.45 + 0.55 * step(-0.26, 0, fbm3(x * 1.15 + 90, 5, z * 1.15, 3));
  const carpet = (name, vs, mat, items, opts) => late.push(Object.assign(() => plant(name, vs, mat, tuck(name, vs, items, [[1.3, 1, 1], [2.6, 1, 1], [4, 1, 1], [0, 0.7, 1], [2, 0.6, 1], [0, 0.45, 1]]), opts), { carpet: 1 })); // after the broad leaves above it

  // ---- Monte Carlo ----
  const box = [-HALF.x, HALF.x, -HALF.z, HALF.z];
  if (!P2) { // a tank of its own brings its own planting
  {
    const r = rng(3);
    const vs = [...many(5, (i) => S.makeMonteCarlo(100 + i)), ...many(3, (i) => S.makeMonteCarlo(130 + i, 8 + i * 3))];
    const pts = sow(box, 0.13, 1, (x, z) => (z > -1.8 ? soil(x, z) * gaps(x, z) * dense(x, z) * (1 - 0.15 * sight(x, z)) * Math.max(mcShare(x, z), sight(x, z)) * (1 - thick(x, z)) * (1 - 0.55 * cryptArea(x, z)) : rear(x, z) * step(-0.05, 0.25, drift(x + 31, z, 1.5)) * 0.8), 0.07);
    // Single runners set out over the sand.
    const runs = [], e = (x, z) => ground.pathEdge(x, z);
    for (let i = 0; i < 4000 && runs.length < 24; i++) {
      const x = (r() * 2 - 1) * (HALF.x - 0.5), z = -1.5 + r() * (HALF.z + 1.2), k = e(x, z); if (k < 0.04 || k > 0.2 || mcShare(x, z) < 0.3 || !ground.inside(x, z, 0.3) || ground.isLand(x, z) || runs.some((q) => Math.hypot(q.x - x, q.z - z) < 0.5)) continue;
      const a = Math.atan2(e(x, z + 0.1) - e(x, z - 0.1), e(x + 0.1, z) - e(x - 0.1, z)) + Math.PI + (r() - 0.5) * 1.3, y = ground.bed(x, z), X = x + Math.cos(a) * 0.6, Z = z + Math.sin(a) * 0.6;
      if (!free(x, y + 0.05, z) || !free(X, ground.bed(X, Z) + 0.05, Z) || !ground.inside(X, Z, 0.15)) continue;
      runs.push({ x, z, m: placeMatrix([x, y + 0.004, z], V.norm([-(ground.bed(X, Z) - y) * Math.cos(a) / 0.6, 1, -(ground.bed(X, Z) - y) * Math.sin(a) / 0.6]), -a, 0.8 + r() * 0.35), v: 5 + Math.floor(r() * 3), s: seeds(r, 0.55) });
    }
    report.runners = runs.length;
    carpet('monteCarlo', vs, S.MAT.monteCarlo(), runs.concat(pts.map((p) => {
      const n = ground.normal(ground.bed, p.x, p.z), mound = clamp(0.5 + drift(p.x, p.z, 2.2) * 1.4) * (1 - 0.85 * sight(p.x, p.z)), lift = r() * 0.09 * mound + 0.26 * hump(p.x, p.z) * step(0, 0.5, ground.pathEdge(p.x, p.z));
      world.occ.splat(p.x, p.y + 0.05, p.z, 0.12, 0.02, [0.12, 0.22, 0.03]);
      return { m: placeMatrix([p.x, p.y + lift - 0.01, p.z], [n[0] + (r() - 0.5) * 0.4, n[1], n[2] + (r() - 0.5) * 0.4], r() * 6.28, 0.8 - 0.15 * sight(p.x, p.z) + mound * 0.45 + r() * 0.2), v: Math.floor(r() * 5), s: seeds(r, 0.35 + mound * 0.3, 0.5 + drift(p.x, p.z, 0.6)) };
    })), { shadow: false, shortAt: 0.0019, mirror: () => false, rim: 1.5, carpet: 1 });
  }
  // ---- Hairgrass ----
  {
    const r = rng(4), H = [0.32, 0.46, 0.62, 0.8];
    const vs = H.flatMap((h, i) => [S.makeHairgrass(200 + i, h, 17, 0.09), S.makeHairgrass(210 + i, h, 15, 0.13)]);
    const pts = sow(box, 0.157, 2, (x, z) => soil(x, z) * (0.35 + 0.65 * gaps(x, z)) * (1 - mcShare(x, z) * 0.93) * (1 - thick(x, z) * (1 - rear(x, z) * 0.7)) * (1 - 0.5 * cryptArea(x, z)) * (1 - 0.6 * meadow(x, z)) * (1 - 0.8 * sight(x, z)));
    carpet('hairgrass', vs, S.MAT.hairgrass(), pts.map((p) => {
      const tall = clamp(0.42 + drift(p.x, p.z, 1.1) * 0.9 - p.z * 0.06) * step(0, 0.9, ground.pathEdge(p.x, p.z)) * (1 - sight(p.x, p.z)), k = clamp(Math.floor(tall * 4 + r() * 0.8), 0, 3);
      world.occ.splat(p.x, p.y + 0.12, p.z, 0.18, 0.02, [0.1, 0.2, 0.03]);
      return { m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.3 + 0.06, 1, (r() - 0.5) * 0.3 + 0.05], r() * 6.28, 0.85 + r() * 0.3), v: k * 2 + (r() < 0.5 ? 1 : 0), s: seeds(r, 0.5, 0.5 + drift(p.x, p.z, 0.7)) };
    }), { shadow: false, shortAt: 0.0018, mirror: () => false, rim: 1.5, carpet: 0.7 }); // shrimp sink a little into grass
  }
  }

  // ---- Stem plants. Heights come from a mounded canopy, so tops read as one trimmed surface. ----
  // Each species grows as several domed groups. Stems splay outwards from the crown of their dome and towards the light;
  // the last variant of each height is bare below and fills the inside, where nobody sees the lower leaves.
  const stems = (name, make, HS, mat, pts, top, tint, opts = {}) => {
    const r = rng(name.length * 31 + 5), per = opts.per || 3, items = [], gap = opts.mound || 1.1, domes = [];
    const vs = HS.flatMap((h, i) => many(per, (k) => make(300 + i * 10 + k, h, k === per - 1 ? 0.58 : 0)));
    for (let i = 0; i < 400 && pts.length; i++) {
      const q = pts[Math.floor(r() * pts.length)], R = gap * (0.62 + r() * 0.4);
      if (domes.every((d) => Math.hypot(d.x - q.x, d.z - q.z) > (R + d.R) * 0.66)) domes.push({ x: q.x, z: q.z, R, h: 0.78 + r() * 0.42, hue: r() });
    }
    for (const p of pts) {
      let g = null, e = 9;
      for (const d of domes) { const k = Math.hypot(d.x - p.x, d.z - p.z) / d.R; if (k < e) { e = k; g = d; } }
      if (e > 1.12) continue;
      const leader = r() < 0.07 ? 1.22 + r() * 0.16 : 1;
      const want = Math.min(WATER_Y - 0.12 - p.y, (top(p.x, p.z) - p.y) * g.h * (0.5 + 0.55 * Math.sqrt(Math.max(0, 1 - e * e * 0.85))) * leader + (r() - 0.5) * (opts.rough ?? 0.35) * 0.5);
      if (want < HS[0] * 0.6) continue;
      let k = 0; for (let i = 1; i < HS.length; i++) if (Math.abs(HS[i] - want) < Math.abs(HS[k] - want)) k = i;
      const s = clamp(want / HS[k], 0.75, 1.2), h = HS[k] * s, splay = (opts.splay ?? 0.2) / Math.max(0.8, h * 0.8), lean = [((p.x - g.x) / g.R) * splay - 0.05 + (r() - 0.5) * 0.12, 1, ((p.z - g.z) / g.R) * splay + 0.08 + (r() - 0.5) * 0.12];
      const u = V.norm(lean);
      const checks = Math.ceil(h / 0.2), path = Array.from({ length: checks }, (_, i) => (i + 1) / checks);
      if (!path.every((t) => free(p.x + u[0] * h * t, p.y + h * t, p.z + u[2] * h * t, 0.15) && ground.inside(p.x + u[0] * h * t, p.z + u[2] * h * t, 0.12))) continue;
      items.push({ m: placeMatrix([p.x, p.y, p.z], lean, r() * 6.28, s), v: k * per + (e < 0.5 && leader === 1 ? per - 1 : Math.floor(r() * (per - 1))), s: seeds(r, tint, 0.2 + g.hue * 0.6) });
      const from = 0.15;
      for (let t = from; t < 1; t += 0.2 / h) world.occ.splat(p.x + u[0] * h * t, p.y + h * t, p.z + u[2] * h * t, 0.24, (opts.occ ?? 0.09) * (0.5 + t), opts.col || [0.12, 0.22, 0.04]);
    }
    plant(name, vs, mat, items, { shadow: (i) => i % per !== per - 1, shortAt: HS.at(-1) > 2.1 ? 0.0021 : 0.0019, mirror: (i) => !/mist|staurogyne|rearBush/.test(name) && i % per === 0, pearl: opts.pearl, motion: S.MOTION.rotala, hard: true });
  };
  if (P2) P2({ SHAPE, sow, stems, plant, many, seeds, drift, step, clamp, ground, world, S, placeMatrix, free, WATER_Y, HALF, box, rng, fbm3, V, inner: (make, o = {}) => (s, h, strip) => make(s, h, strip ? { ...o, strip, shoots: 0.5 } : o) });
  else {
  // Canopy of the thicket: low towards the open middle and the front, nearly at the surface at the right rear.
  const canopy = (x, z) => {
    const a = step(3.2, 6.6, x), b = step(-1.9, -3.6, z);
    return Math.min(WATER_Y - 0.25 + drift(x, z, 1.6) * 0.35, 2.5 + a * 2.9 + b * 1.3 + drift(x, z, 1.1) * 0.9);
  };
  const T = [3.2, HALF.x, -HALF.z, -1.4];
  const which = (x, z) => { // interlocking groups
    const n = drift(x * 0.9 + 3, z * 1.3, 0.9);
    if (Z.coral(x, z) > -0.05 + n * 0.2) return 'coral';
    if (x > 4.4 + n && x < 5.6 + n * 1.5 && z < -2.9) return 'limno';
    if (x > 9.0 + n * 1.5) return 'limno';
    if (x > 4.9 + n && x < 6.6 + n * 1.6 && z > -3.25 + n * 0.5) return 'pogo';
    return 'rotala';
  };
  const pick = (k) => (x, z) => (which(x, z) === k ? thick(x, z) * step(-0.1, 0.35, ground.pathEdge(x, z)) : 0);
  const inner = (make, o = {}) => (s, h, strip) => make(s, h, strip ? { ...o, strip, shoots: 0.5 } : o);
  stems('rotala', inner(S.makeRotala), [0.9, 1.6, 2.4, 3.3, 4.3], S.MAT.rotala(), sow(T, 0.112, 5, pick('rotala')), canopy, 0.5, { rough: 0.4, pearl: 60 });
  stems('limnophila', S.makeLimnophila, [1.5, 2.6, 3.8, 4.8], S.MAT.limnophila(), sow(T, 0.178, 6, pick('limno')), (x, z) => Math.min(WATER_Y - 0.15, canopy(x, z) + 0.7), 0.5, { rough: 0.7, occ: 0.07 });
  stems('pogostemon', S.makePogostemon, [1.1, 1.9, 2.8], S.MAT.pogostemon(), sow(T, 0.14, 7, pick('pogo')), (x, z) => canopy(x, z) - 0.35, 0.55, { rough: 0.5, occ: 0.07 });
  stems('coral', inner(S.makeRotala), [1.6, 2.4, 3.3], S.MAT.coral(), sow(T, 0.17, 8, pick('coral')), (x, z) => canopy(x, z) - 0.2, 0.5, { rough: 0.4, col: [0.25, 0.09, 0.05], mound: 0.8 });
  // Valley: Rotala trimmed low, bushy, falling towards the path.
  stems('meadow', inner(S.makeRotala, { shoots: 2, strip: 0.12, wander: 0.09, lean: 0.25 }), [0.4, 0.7, 1.05, 1.5, 2.0], S.MAT.rotala(),
    sow([-3.6, 1.8, -HALF.z, -1], 0.202, 9, (x, z) => meadow(x, z) * step(0, 0.45, ground.pathEdge(x, z)) * gaps(x, z)),
    (x, z) => ground.bed(x, z) + 0.6 + step(-1.6, -3.8, z) * 0.85 + step(0.2, 1.2, ground.pathEdge(x, z)) * 0.4 + drift(x, z, 1.7) * 0.3, 0.55, { rough: 0.2, occ: 0.17, mound: 1.15, splay: 0.4, pearl: 130 });
  // Far end of the path: fine pale stems that rise with distance from the sand and leave its last metre open.
  stems('mist', S.makeMist, [0.5, 0.9, 1.4, 1.9], S.MAT.mist(),
    sow([0.9, 5.6, -HALF.z, -2.5], 0.17, 11, (x, z) => step(0.08, 0.7, ground.pathEdge(x, z)) * step(-2.5, -3.2, z) * (1 - thick(x, z) * 0.7) * (1 - 0.5 * step(3.6, 5.4, x))),
    (x, z) => ground.bed(x, z) + 0.45 + step(0.1, 1.5, ground.pathEdge(x, z)) * 1.5, 0.6, { rough: 0.5, mound: 0.7, occ: 0.05, col: [0.16, 0.24, 0.12] });
  // Carpet edge against the front pane: a bank of uneven height that touches the glass nearly everywhere off the sand,
  // with pressed leaves and runners sliding down in front of the soil.
  {
    let reach = 0;
    const r = rng(23), items = [], bank = [], z = HALF.z - 0.0055;
    const vs = [0.1, 0.2, 0.42].flatMap((drop, i) => many(2, (k) => S.makeSpill(850 + i * 3 + k, { runners: 2, drop, wide: 0.22, roots: 1 + (i > 1), rise: 0.1 + i * 0.07 }))); vs.push(S.makeSpill(870, { runners: 2, drop: 0.16, straps: 3 }));
    const swell = (x) => clamp(0.56 + fbm3(x * 0.75 + 11, 1, 5, 2) * 1.7 + fbm3(x * 2.3, 8, 2, 2) * 0.9); // 0 bare .. 1 thick
    for (let x = -HALF.x + 0.25; x < HALF.x - 0.25; x += 0.11 / Math.sqrt(D)) {
      const e = ground.pathEdge(x, z), y = ground.bed(x, HALF.z - 0.02), h = swell(x);
      if (e < 0.02 || h < 0.14) continue;
      if (r() > dense(x, z) + 0.2) continue;
      const top = (0.3 * h * h + 0.75 * hump(x, z)) * step(0, 0.6, e) * (1 - 0.8 * sight(x, z)); reach++;
      for (let q = 0; q < 1 + top / 0.13; q++) {
        const lift = Math.min(top, q * 0.13) * (0.8 + r() * 0.3);
        bank.push({ m: placeMatrix([x + (r() - 0.5) * 0.12, y + lift - 0.01, z - 0.15 - r() * 0.05 - lift * 0.12], [(r() - 0.5) * 0.4, 1, 0.45], r() * 6.28, 0.85 + r() * 0.3), v: Math.floor(r() * 3), s: seeds(r, 0.3 + lift * 0.7) });
      }
      if (r() < 0.42) items.push({ m: placeMatrix([x, y + top * 0.25, z], [0, 1, 0], 0, [0.85 + r() * 0.3, 0.8 + r() * 0.4, 1]), v: r() < 0.1 ? 6 : Math.min(2, Math.floor(h * 2.2 + r() * 1.1)) * 2 + (r() < 0.5 ? 1 : 0), s: seeds(r, 0.5) });
    }
    report.frontReach = +((reach * 0.11) / Math.sqrt(D) / (2 * HALF.x)).toFixed(2);
    carpet('bank', many(3, (i) => S.makeMonteCarlo(120 + i)), S.MAT.monteCarlo(), bank, { shadow: false, shortAt: 0.0019, mirror: () => false, rim: 1.5, carpet: 1 });
    plant('spill', vs, S.MAT.spill(), items, { shade: false, shadow: false, mirror: () => false });
  }
  // Staurogyne: low bushes stitching stones, crypts and sand together.
  stems('staurogyne', S.makeStaurogyne, [0.35, 0.55, 0.8], S.MAT.staurogyne(),
    sow([4, HALF.x, -2.6, HALF.z], 0.21, 10, (x, z) => soil(x, z) * step(0.05, 0.3, drift(x + 20, z, 1.3) + 0.12 - Math.max(0, z - 2.5) * 0.2) * (1 - thick(x, z)) * (z < 1 || x > 7.5 ? 1 : 0)),
    (x, z) => ground.bed(x, z) + 0.5 + drift(x, z, 2) * 0.35, 0.5, { rough: 0.2, mound: 0.9 });

  // Low bushes in front of the bare lower stems, seen through the back pane.
  stems('rearBush', S.makeStaurogyne, [0.35, 0.55, 0.8], S.MAT.staurogyne(),
    sow([-3.8, HALF.x, -HALF.z, -3.5], 0.21, 31, (x, z) => rear(x, z) * step(-0.05, 0.2, drift(x + 50, z, 1.2)) * (x > 1 && x < 3.4 ? 0.3 : 0.9), 0.09),
    (x, z) => ground.bed(x, z) + 0.6 + drift(x, z, 2) * 0.4, 0.5, { rough: 0.25, mound: 0.8 });

  // ---- Cryptocoryne: drifts of rosettes, big behind, small in front ----
  {
    const r = rng(12), big = many(4, (i) => S.makeCrypt(400 + i, { n: 12 + i, L: 0.95, W: 0.21 })), small = many(3, (i) => S.makeCrypt(410 + i, { n: 11, L: 0.55, W: 0.13, lift: 0.75, ny: 12 }));
    const items = [];
    const pts = sow(box, 0.36, 13, (x, z) => cryptArea(x, z) * step(0.25, 0.6, ground.pathEdge(x, z)) * step(-0.12, 0.16, drift(x - 7, z, 1.7) + (x < 0 ? 0.1 : 0)) * (z < 3.6 ? 1 : 0.2));
    for (const p of pts) {
      if (!free(p.x, p.y + 0.25, p.z, 0.16)) continue;
      const front = p.x < 0 ? step(2.2, 3.4, p.z) : step(1.8, 3.4, p.z), tiny = r() < front * 0.75 + 0.12;
      const k = tiny ? 4 + Math.floor(r() * 3) : Math.floor(r() * 4), s = 0.75 + r() * 0.45, green = drift(p.x * 1.3 + 60, p.z * 1.3, 0.8) > (p.x < 0 ? -0.1 : -0.15);
      items.push({ green, foot: [p.x, p.y, p.z], m: placeMatrix([p.x, p.y - 0.01, p.z], [(r() - 0.5) * 0.25, 1, 0.12 + (r() - 0.5) * 0.25], r() * 6.28, s), v: k, s: seeds(r) });
      if (sight(p.x, p.z) > 0.02) { items.pop(); continue; }
      world.occ.splat(p.x, p.y + 0.3 * s, p.z, 0.45 * s, tiny ? 0.1 : 0.22, green ? [0.08, 0.16, 0.03] : [0.13, 0.08, 0.03]);
    }
    for (const p of sow([-3.8, HALF.x, -HALF.z, -3.4], 0.5, 33, (x, z) => rear(x, z) * step(0.1, -0.15, drift(x + 50, z, 1.2)) * (x > 0.6 && x < 3.6 ? 0.25 : 1), 0.2)) {
      if (!free(p.x, p.y + 0.25, p.z, 0.16)) continue;
      const s = 0.7 + r() * 0.4;
      items.push({ green: drift(p.x * 1.3 + 60, p.z, 0.8) > 0, foot: [p.x, p.y, p.z], m: placeMatrix([p.x, p.y - 0.01, p.z], [(r() - 0.5) * 0.25, 1, -0.15 + (r() - 0.5) * 0.2], r() * 6.28, s), v: r() < 0.45 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 3), s: seeds(r) });
      world.occ.splat(p.x, p.y + 0.3 * s, p.z, 0.4 * s, 0.14, [0.09, 0.12, 0.03]);
    }
    // Small ones left and right of the cave, clear of its mouth.
    if (world.cave) for (const [x, z, s] of [[-4.15, 0.65, 0.8], [-4.1, 1.45, 0.9], [-1.0, 0.3, 0.6], [-0.95, -0.35, 0.75]]) {
      const y = ground.bed(x, z);
      if (free(x, y + 0.15, z, 0.1)) items.push({ green: x < -1, foot: [x, y, z], m: placeMatrix([x, y - 0.01, z], [x < -1 ? -0.12 : 0.12, 1, 0.15], r() * 6.28, s), v: 4 + Math.floor(r() * 3), s: seeds(r) });
    }
    const vs = [...big, ...small];
    wait('cryptBrown', vs, S.MAT.cryptBrown(), items.filter((q) => !q.green), { tread: true, fit: true, hard: true, motion: S.MOTION.crypt, pearl: 40, shortAt: 0.0028, mirror: (i) => i % 3 === 0 });
    wait('cryptGreen', vs, S.MAT.cryptGreen(), items.filter((q) => q.green), { tread: true, fit: true, hard: true, motion: S.MOTION.crypt, pearl: 40, shortAt: 0.0028, mirror: (i) => i % 3 === 0 });
  }

  // ---- Vallisneria: a few separate crowns behind the valley, ribbons that lie over and trail downstream ----
  {
    const r = rng(14), crowns = [];
    for (const p of sow([-2.3, 1.2, -HALF.z, -3], 0.16, 15, (x, z) => step(-0.75, -0.3, Z.ribbons(x, z)) * step(0.3, 0.6, ground.pathEdge(x, z)), 0.3).sort((a, b) => a.r - b.r)) {
      if (crowns.length < 8 && free(p.x, p.y + 1, p.z, 0.12) && crowns.every((q) => Math.hypot(q.x - p.x, (q.z - p.z) * 1.4) > 0.52)) crowns.push(p);
    }
    const vs = crowns.map((p, i) => S.makeVallisneria(500 + i, WATER_Y - p.y, (x, y, z) => world.solid(p.x + x, p.y + y, p.z + z) - 0.06)); // each grown for its own place
    plant('vallisneria', vs, S.MAT.vallisneria(world.water.surfAt), crowns.map((p, i) => {
      const h = WATER_Y - p.y;
      for (let t = 0.1; t < 1; t += 0.05) world.occ.splat(p.x - t * t * 0.8, p.y + h * t, p.z, 0.3, 0.05, [0.1, 0.2, 0.04]);
      return { m: placeMatrix([p.x, p.y, p.z], [0, 1, 0], 0), v: i, s: seeds(r) };
    }), { hard: true });
  }

  }
  // ---- Epiphytes and moss on whatever hardscape is registered ----
  const E = { anub: 60, buce: 84, bolb: 9, fern: 0, wood: 25, stone: 20, tufts: 24, moss: 0.33, anubY: 5.4, ...(layout.epi || {}) };
  if (!layout.noEpi) {
    const r = rng(16);
    const pool = world.scatterOnHard(Math.round(42000 * D), 17, (p, n, id) => !/^C[2-5]$/.test(id) && p.y < WATER_Y - 0.12 && ground.inside(p.x, p.z, 0.12) && !(ground.isLand(p.x, p.z) && ground.landEdge(p.x, p.z) > 0.35)
      && p.y > ground.bed(p.x, p.z) + 0.03 && n.y > -0.25);
    const bolbW = [], isWood = (id) => id[0] === 'W';
    const taken = [];
    const settle = (q, d) => { for (const t of taken) if (t.p.distanceTo(q.p) < (d + t.d) * 0.5) return false; taken.push({ p: q.p, d }); return true; };
    const sit = (q, lean, s, v, sink = 0.02) => {
      const u = [q.n.x * lean + 0.02, q.n.y * lean + (1 - lean), q.n.z * lean + 0.1];
      return { m: placeMatrix([q.p.x - q.n.x * sink, q.p.y - q.n.y * sink, q.p.z - q.n.z * sink], u, r() * 6.28, s), v, s: seeds(r), foot: q.p.toArray() };
    };
    const shade = (it, q) => { if (wall.has(q.id)) it.s[0] = clamp(it.s[0] - low(q) * 0.5); return it; };
    const colony = (x, y, z, k) => fbm3(x * 0.55 + k, y * 0.55, z * 0.55 + k * 2, 3); // where a species gathers
    const lit = (q) => q.n.z > -0.35 || q.n.y > 0.6; // nobody plants the hidden rear
    const wall = new Set(['R1', 'R2', 'R3', 'R4']);
    // Left wall: a big fern drift at the top left, a Bolbitis drift across the middle, small ferns low left and high right, two bare faces.
    const blob = (q, cx, cy, rx, ry) => 1 - Math.hypot((q.p.x - cx) / rx, (q.p.y - cy) / ry) + fbm3(q.p.x * 1.3 + 9, q.p.y * 1.3, q.p.z, 3) * 0.5;
    // One clean face on the right-hand rock, near the light. reach: room for leaves that would hang over it.
    const clean = (q, reach = 0) => !P2 && q.p.x > 7 && q.p.z > -2.6 && blob(q, 8.6, 4.2, 1.0, 0.75) > -reach;
    const bare = (q) => clean(q) || (q.p.x < -2 && Math.max(blob(q, -8.5, 4.3, 1.15, 1.4), blob(q, -5.5, 4.7, 0.85, 0.7)) > 0);
    // Clefts between the rock masses stay empty: a seat must not have rock standing out on both sides, or right in front.
    const face = pool.filter((q, i) => wall.has(q.id) && i % 2 === 0).map((q) => q.p);
    const airy = (q) => {
      let left = 0, right = 0;
      for (const k of face) {
        const dx = k.x - q.p.x, dy = k.y - q.p.y, dz = k.z - q.p.z;
        if (dz < 0.35 || dy > 0.3 || dy < -0.3 || dx > 0.85 || dx < -0.85) continue;
        if (dx > -0.2 && dx < 0.2) return false;
        if (dx < 0) left++; else right++;
        if (left > 1 && right > 1) return false;
      }
      return true;
    };
    const cleft = (q) => Math.min(...[[-7.2, -0.1, 0.42], [-4.25, 0.07, 0.36]].map(([x, lean, half]) => Math.abs(q.p.x - x - lean * (q.p.y - 3.8)) - half)); // distance to the clefts of rocks.js
    const low = (q) => step(5.2, 2, q.p.y); // 0 near the surface .. 1 at the floor
    const fern = [], fernS = [], bolb = [], anub = [], buce = [], moss = []; let roof = 0;
    for (const q of pool) {
      if (!lit(q)) continue;
      if (P2 && E.fern && fern.length < E.fern && isWood(q.id) && q.p.y > (E.fernY ?? 1.5) && q.n.z > -0.2 && colony(q.p.x, q.p.y, q.p.z, 3) > (E.fernK ?? 0) && settle(q, 0.6)) { fern.push(q); continue; }
      const { x, y, z } = q.p, onWall = wall.has(q.id), w = isWood(q.id), seat = q.n.y > 0.1;
      if (bare(q) || (onWall && (cleft(q) < 0.22 || !airy(q)))) continue;
      if (q.id === 'C1') { if (roof < 5 && q.n.y > 0.6 && z < 0.35 && settle(q, 0.6)) (roof++ % 2 ? anub : buce).push(q); continue; } // the lip and the sides of the cave roof stay bare
      const thin = onWall && r() < low(q) * 0.85;
      if (fern.length < 17 && onWall && !thin && y < 6.1 && q.n.y > -0.1 && Math.max(blob(q, -10.5, 5.0, 1.5, 1.8), blob(q, -5.7, 6.0, 0.7, 0.6)) > 0 && cleft(q) > 0.45 && settle(q, 0.72)) fern.push(q);
      else if (fernS.length < 26 && onWall && !thin && y > 1.6 && q.n.y > -0.2 && Math.max(blob(q, -9.6, 2.6, 1.9, 0.95), blob(q, -3.2, 4.9, 0.8, 1.2)) > 0 && settle(q, 0.36)) fernS.push(q);
      else if (onWall && bolbW.length < 11 && !thin && blob(q, -5.7, 3.1, 1.0, 1.4) > 0 && cleft(q) > 0.35 && settle(q, 0.62)) { bolbW.push(q); bolb.push(q); }
      else if (bolb.length - bolbW.length < E.bolb && (P2 || q.id === 'R7' || q.id === 'R9') && !clean(q, 0.2) && y > (P2 ? 0.8 : 1.5) && y < 4.6 && colony(x, y, z, 5) > 0.14 && settle(q, 0.6)) bolb.push(q);
      else if (anub.length < E.anub && ((w && q.n.y > (P2 ? 0 : 0.35) && y < E.anubY && colony(x, y, z, 9) > 0.1) || (!w && q.n.y > 0.35 && y < 2.6 && colony(x, y, z, 9) > 0.2)) && settle(q, 0.36)) anub.push(q);
      else if (buce.length < E.buce && (P2 || !w) && q.n.y > 0.15 && (!onWall || blob(q, -10, 2.7, 2.2, 1.2) > 0) && colony(x, y, z, 13) > (y < 2 ? 0.02 : 0.16) && settle(q, 0.36)) buce.push(q);
    }
    // The far side of the right-hand rocks, for the view through the back pane: fewer, larger groups.
    const back = { bolb: 0, anub: 0, fern: 0, buce: 0 };
    for (const q of pool) {
      if (P2 || lit(q) || q.p.x < 2 || q.p.z > -0.8 || ground.isLand(q.p.x, q.p.z)) continue;
      const { x, y, z } = q.p, g = colony(x, y, z, 41);
      if (back.fern < 9 && y > 3.4 && g > 0.05 && settle(q, 0.5)) { fernS.push(q); back.fern++; }
      else if (back.bolb < 4 && y > 1.6 && y < 4.4 && g < -0.05 && settle(q, 0.7)) { bolb.push(q); back.bolb++; }
      else if (back.buce < 12 && y < 3.6 && g > 0.1 && settle(q, 0.36)) { buce.push(q); back.buce++; }
      else if (back.anub < 6 && y < 2.4 && q.n.y > 0 && settle(q, 0.45)) { anub.push(q); back.anub++; }
    }
    report.back = Object.values(back).join('/');
    const splat = (list, d, rad, amt, c) => list.forEach((q) => world.occ.splat(q.p.x + q.n.x * d, q.p.y + q.n.y * d + d * 0.5, q.p.z + q.n.z * d, rad, amt, c));
    splat(fern, 0.35, 0.55, 0.2, [0.06, 0.14, 0.03]); splat(fernS, 0.15, 0.35, 0.16, [0.05, 0.12, 0.03]);
    for (const q of pool) if (wall.has(q.id) && q.p.x < -2 && r() < low(q) * 0.3) world.occ.splat(q.p.x + q.n.x * 0.25, q.p.y, q.p.z + q.n.z * 0.25, 0.4, 0.05, [0.04, 0.06, 0.03]); // the foot of the wall lies in shade
    splat(bolb, 0.3, 0.5, 0.16, [0.04, 0.12, 0.03]); splat(anub, 0.18, 0.32, 0.25, [0.04, 0.1, 0.02]); splat(buce, 0.14, 0.26, 0.2, [0.04, 0.06, 0.03]);
    const seq = (n) => Math.floor(r() * n);
    wait('javaFern', many(4, (i) => S.makeJavaFern(600 + i)), S.MAT.javaFern(), fern.map((q) => sit(q, 0.62, 0.75 + r() * 0.5, seq(4))), { shortAt: 0.0028, mirror: (i) => i % 2 === 0, tread: true, fit: true, hard: true, motion: S.MOTION.javaFern });
    wait('javaFernSmall', many(3, (i) => S.makeJavaFern(610 + i, { size: 0.45, slim: 0.5, lobes: 0.15, n: 15, ny: 7 })), S.MAT.javaFern(), fernS.map((q) => shade(sit(q, 0.7, 0.7 + r() * 0.5, seq(3)), q)), { mirror: (i) => i < 1, tread: true, fit: true, hard: true, motion: S.MOTION.javaFern });
    wait('bolbitis', many(5, (i) => S.makeBolbitis(620 + i)), S.MAT.bolbitis(), bolb.map((q) => shade(sit(q, 0.6, 0.65 + r() * 0.5, seq(5)), q)), { hard: true, shortAt: 0.0024, mirror: (i) => i % 2 === 0 });
    wait('anubias', many(4, (i) => S.makeAnubias(640 + i)), S.MAT.anubias(), anub.map((q) => sit(q, 0.8, 0.48 + r() * 0.4, seq(4))), { shortAt: 0.0028, mirror: (i) => i % 2 === 0, pearl: 90, tread: true, fit: true, hard: true, motion: S.MOTION.anubias });
    wait('bucephalandra', many(5, (i) => S.makeBuce(660 + i, i > 2 ? 1.5 : 1)), S.MAT.buce(), buce.map((q) => sit(q, 0.8, 0.65 + r() * 0.55, seq(5))), { shortAt: 0.0028, mirror: (i) => i % 4 === 1, pearl: 60, tread: true, fit: true, hard: true, motion: S.MOTION.buce });
    // Moss: cushions with real thickness on wood tops and stone, plus tufts hanging under the wood.
    const wood = world.hard.filter((h) => h.kind === 'wood').map((h) => h.id);
    const bark = world.scatterOnHard(Math.round(30000 * D), 19, (p) => p.y < WATER_Y - 0.12 && p.y > 0.6 && ground.inside(p.x, p.z, 0.12) && !ground.isLand(p.x, p.z), wood);
    const stone = pool.filter((q) => !isWood(q.id) && lit(q) && !clean(q));
    const spots = [], young = [];
    const cushion = (from, count, gap, R0, thick, up) => {
      let n = 0;
      for (const q of from) {
        if (n >= count) break;
        if (!up(q) || spots.some((c) => c.p.distanceTo(q.p) < gap)) continue;
        const high = E.mossFoot && wood.includes(q.id) ? clamp((q.p.y - E.mossFoot) / 4) || (q.id.includes('~') ? 0.75 : 0) : 0; // mossFoot: thick at the foot of a trunk, further up only a thin, broken fur
        if (high && r() < high * 1.2) continue;
        const R = R0 * (0.6 + r() * 0.7) * (1 - high * 0.45), H = thick * (0.6 + r() * 0.6) * (1 - high * 0.65), near = from.filter((k) => k.id === q.id && k.p.distanceTo(q.p) < R * 3 && k.n.dot(q.n) > 0.2), A = V.perp(q.n.toArray()), B = V.cross(q.n.toArray(), A);
        // Along the grain the surface turns least.
        let ax = A, least = 1e9; for (let i = 0; i < 8; i++) { const t = V.add(A.map((c) => c * Math.cos(i * 0.3927)), B, Math.sin(i * 0.3927)), e = near.reduce((s, k) => s + (k.n.x * t[0] + k.n.y * t[1] + k.n.z * t[2]) ** 2, 0); if (e < least) { least = e; ax = t; } }
        spots.push({ p: q.p, n: q.n, id: q.id, R, H, ax, k: 1.35 }); n++;
        // Young tufts follow the grain on both sides.
        for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
          const o = V.add(V.add(q.p.toArray(), ax, s * R * (1.35 + j * 0.65 + r() * 0.4)), V.cross(q.n.toArray(), ax), (r() - 0.5) * R * 1.3), t = near.reduce((b, k) => { const d = Math.hypot(k.p.x - o[0], k.p.y - o[1], k.p.z - o[2]); return d < b[0] ? [d, k] : b; }, [0.12, null])[1];
          if (t && r() < 0.5) young.push({ p: t.p, n: t.n, id: t.id, R: R * (0.42 - j * 0.12) * (0.8 + r() * 0.5), H: H * (0.55 - j * 0.15), ax, k: 1.8 });
        }
        world.occ.splat(q.p.x, q.p.y, q.p.z, R * 0.9, 0.35, [0.07, 0.13, 0.03]);
      }
    };
    cushion(bark, E.wood, P2 ? E.gap ?? 0.3 : 0.42, E.moss, 0.12, (q) => q.n.y > (E.up ?? 0.45) && q.n.z > -0.5 && colony(q.p.x * 1.6, q.p.y * 1.6, q.p.z * 1.6, 21) > -0.06);
    cushion(stone, E.stone, 0.7, 0.26, 0.09, (q) => q.n.y > 0.4 && (q.id !== 'C1' || q.p.z < 0.2) && colony(q.p.x * 1.6, q.p.y * 1.6, q.p.z * 1.6, 23) > 0.0);
    cushion(bark, P2 ? 0 : 6, 0.6, 0.3, 0.11, (q) => q.n.z < -0.4 && q.n.y > 0 && colony(q.p.x * 1.6, q.p.y * 1.6, q.p.z * 1.6, 27) > 0);
    cushion(pool, P2 ? 0 : 6, 0.8, 0.28, 0.09, (q) => !isWood(q.id) && !lit(q) && q.p.x > 2 && q.n.y > 0.1 && colony(q.p.x * 1.6, q.p.y * 1.6, q.p.z * 1.6, 29) > 0);
    spots.push(...young);
    const body = mossBody(world.hard, spots, (x, y, z) => y < WATER_Y - 0.1 && ground.inside(x, z, 0.1) && y > ground.bed(x, z));
    body.computeBoundingSphere(); body.userData.shortAt = 0.01;
    for (let i = 0, P = body.attributes.position.array, N = body.attributes.normal.array, A = body.attributes.aA.array; i < P.length / 3; i++) if (A[i * 4] > 0.4 && N[i * 3 + 1] > 0.3) raise(mossTop, P[i * 3], P[i * 3 + 1] + 0.05, P[i * 3 + 2]);
    const skin = S.MAT.mossBody(world.renderer), inWater = (x, y, z) => y < WATER_Y - 0.06 && y > ground.bed(x, z) && ground.inside(x, z, 0.06);
    world.place(Object.assign(new Mesh(body, skin), { name: 'aq_moss_body' }), 'wet');
    skin.shortAt.value = MOSS_AT;
    // Whatever sits on wood or stone sits in a film of moss with a dark, closed middle.
    const seats = [...spots.map((q) => ({ ...q, hole: 0.6, core: 0.7, film: 1.5 })), ...[[anub, 0.12, 1.8], [buce, 0.1, 1.8], [bolb, 0.13, 1.8], [fern, 0.15, 1.8], [fernS, 0.09, 1.8]].flatMap(([l, R, film]) => l.map((q) => ({ p: q.p, n: q.n, id: q.id, R, hole: 0, core: 0.45, film })))];
    const film = mossFilm(world.hard, seats, inWater);
    world.place(Object.assign(new Mesh(film, skin), { name: 'aq_moss_film' }), 'wet', { mirror: false, shadow: false });
    report.mossFilm = film.index.count / 3; total += report.mossFilm;
    report.mossBody = body.index.count / 3; total += report.mossBody;
    // Evenly spread, so that no dome stays bare: of many random points those that keep their distance.
    const { points: many8, area } = onCoat(body, Math.round((E.sprigs ?? 3300) * 8 * D), r), points = [];
    {
      const want = Math.round((E.sprigs ?? 3300) * D), gap = Math.sqrt(area / want) * 0.6, grid = buckets(gap);
      for (const q of many8) {
        if (points.length >= want) break;
        const lo = q.p.map((c) => c - gap), hi = q.p.map((c) => c + gap);
        if (q.t < 0.05 || grid.some(lo, hi, (o) => Math.hypot(o[0] - q.p[0], o[1] - q.p[1], o[2] - q.p[2]) < gap)) continue;
        grid.add(q.p, q.p, q.p); points.push(q);
      }
      report.sprigs = `${points.length}/${want}`;
    }
    report.mossArea = +area.toFixed(1);
    // Now that every hard surface is known: broad leaves first, then the carpets under them.
    for (const q of pool) press(q.p.toArray(), q.n.toArray()); for (const q of bark) press(q.p.toArray(), q.n.toArray()); for (const q of points) if (q.t > 0.4) press([...q.p], [...q.n]);
    const t0 = performance.now();
    late.sort((a, b) => (a.carpet ?? 0) - (b.carpet ?? 0)).forEach((f) => f());
    report.fit = Math.round(performance.now() - t0); report.cross = cross;
    for (const q of points) {
      const up = V.norm([q.n[0] + (r() - 0.5) * 0.7, q.n[1] + 0.12 + (r() - 0.5) * 0.4, q.n[2] + (r() - 0.5) * 0.7]);
      moss.push({ m: placeMatrix(V.add(q.p, q.n, -0.006), up, r() * 6.28, 0.95 + r() * 0.5), v: seq(5), s: [clamp(q.lump * 1.1 - 0.05 + (r() - 0.5) * 0.3), clamp(0.5 + colony(...q.p, 3) + (r() - 0.5) * 0.3), r(), r()] });
    }
    // Short, scattered sprigs where the film runs out over the bark.
    for (const q of onCoat(film, Math.round(850 * D), r).points) {
      if (q.t < 0.3 + r() * 0.5) continue;
      moss.push({ m: placeMatrix(V.add(q.p, q.n, -0.008), V.norm([q.n[0] + (r() - 0.5) * 0.8, q.n[1] + 0.1, q.n[2] + (r() - 0.5) * 0.8]), r() * 6.28, 0.28 + 0.3 * q.t * r()), v: seq(5), s: [clamp(0.3 + r() * 0.3), r(), r(), r()] });
    }
    // Close to the camera the film between them is closed by small ones.
    for (const q of onCoat(film, Math.round(4600 * D), r).points) {
      if (q.t < 0.35 + r() * 0.25) continue;
      moss.push({ m: placeMatrix(V.add(q.p, q.n, -0.004), V.norm([q.n[0] + (r() - 0.5) * 0.7, q.n[1] + 0.15, q.n[2] + (r() - 0.5) * 0.7]), r() * 6.28, 0.6 + r() * 0.6), v: 8 + seq(2), s: [clamp(0.3 + r() * 0.35), r(), r(), r()] });
    }
    const vs = [...many(5, (i) => S.makeMoss(700 + i)), ...many(3, (i) => S.makeMoss(710 + i, { hang: true, fronds: 9, R: 0.03, L: 0.17, W: 0.036 })), ...many(2, (i) => S.makeMoss(720 + i, { near: true, fronds: 7, R: 0.045, L: 0.05, W: 0.02 }))];
    const under = bark.filter((q) => q.n.y < -0.35 && q.p.y > 1.6), tufts = [];
    for (const q of under) {
      if (tufts.length >= E.tufts) break;
      if (tufts.some((c) => c.p.distanceTo(q.p) < 0.42)) continue;
      tufts.push(q);
      for (const k of under.filter((k) => k.p.distanceTo(q.p) < 0.2).slice(0, 20)) moss.push({ m: placeMatrix([k.p.x, k.p.y + 0.02, k.p.z], [k.n.x * 0.3 + (r() - 0.5) * 0.5, -1, k.n.z * 0.3 + (r() - 0.5) * 0.5], r() * 6.28, 0.6 + r() * 0.7), v: 5 + seq(3), s: seeds(r, 0.45) });
    }
    plant('moss', vs, S.MAT.moss(), tuck('moss', vs, moss, [[0, 1, 0.55], [1.5, 0.8, 0.5], [3, 0.6, 0.6], [0, 0.45, 0.7], [2, 0.3, 0.7]]), { shade: { foot: 0.04, dark: 0.5, floor: 0.62 }, shortAt: MOSS_AT, mirror: () => false, shadow: (i) => i < 8 && i % 2 === 0, pearl: 90, motion: S.MOTION.moss });
  }

  /**
   * world.leaves: broad leaves, ribbons and stems as capsules at rest, for swimming. 7 floats each: ax, ay, az, bx, by, bz, r (half the width there).
   * world.leafUp: 3 floats each in the same order, the unit normal of the blade, 0 for round stems.
   */
  world.leaves = Float32Array.from(hard); world.leafUp = Float32Array.from(hardUp); report.leaves = hard.length / 7;

  // ---- What animals walk on ----
  /**
   * world.perch: leaves that hold a shrimp. { kind, pts: 5 points along the midrib at rest, stalk to tip, n: upper side normals there, w: half width at the widest,
   * flex, ph, size, shelter, tip, drag: how it sways, read by perchAt, foot: [x, y, z] on stone, wood or soil under the plant,
   * link: numbers are perches within reach (indices), an array is the foot }. world.perchAt(perch, u, t, out): see leaf.js.
   */
  {
    const quota = { anubias: 110, bucephalandra: 70, cryptBrown: 45, cryptGreen: 45, javaFern: 45, javaFernSmall: 25 }, out = [];
    for (const q of leaves.sort((a, b) => b.score - a.score)) {
      if (quota[q.kind] <= 0 || out.some((o) => Math.hypot(o.pts[2][0] - q.pts[2][0], o.pts[2][1] - q.pts[2][1], o.pts[2][2] - q.pts[2][2]) < 0.16)) continue;
      quota[q.kind]--; delete q.score; out.push(q);
    }
    const near = (a, b) => { let d = 9; for (const p of a.pts) for (const q of b.pts) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); return d; };
    out.forEach((a, i) => { a.link = [...out.map((b, j) => [j === i || Math.abs(a.foot[0] - b.foot[0]) > 2.5 ? 9 : near(a, b), j]).filter((x) => x[0] < 0.2).sort((x, y) => x[0] - y[0]).slice(0, 4).map((x) => x[1]), a.foot]; });
    world.perch = out; world.perchAt = perchAt;
    // Carpet and moss tops: holes of one cell are closed and the bumps evened out.
    for (const map of [top, mossTop]) {
      const was = map.slice();
      for (let j = 1; j < cm - 1; j++) for (let i = 1; i < cn - 1; i++) {
        let s = 0, k = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const y = was[i + a + cn * (j + b)]; if (y >= 0) { s += y; k++; } }
        if (was[i + cn * j] >= 0 || k > 5) map[i + cn * j] = s / k;
      }
    }
    const read = (map, x, z) => { const i = Math.floor((x + HALF.x) / CX), j = Math.floor((z + HALF.z) / CX), y = i >= 0 && j >= 0 && i < cn && j < cm ? map[i + cn * j] : -1; return y >= 0 ? y : null; };
    world.tallAt = (x, z) => read(tall, x, z); // grass that closes over whoever walks in it: nobody treads on its tips, but it is there
    /** Resting height of the carpet at (x, z), else of a moss cushion there, else null. With y, whichever of the two is closer to it. */
    world.canopy = (x, z, y = null) => { const a = read(top, x, z), b = read(mossTop, x, z); return a === null ? b : b === null || y === null ? a : Math.abs(b - y) < Math.abs(a - y) ? b : a; };
    report.perch = `${out.length}/${leaves.length}`; report.links = out.reduce((s, q) => s + q.link.length - 1, 0); report.lee = lee.size;
  }

  // ---- Floaters ----
  {
    const r = rng(18), items = [], f = [];
    for (let i = 0; i < 900 && items.length + f.length < (layout.floaters ?? 46); i++) {
      const x = P2 ? (r() * 2 - 1) * 11.6 : 7.6 + r() * 4.2, z = P2 ? (r() * 2 - 1) * 4.2 : -4.2 + r() * 3.9, frog = r() < (layout.frogbit ?? 0.3), rad = frog ? 0.62 : 0.3;
      if (Z.floaters(x, z) < 0.1 || drift(x, z, 1.4) < -0.12 || !ground.inside(x, z, rad * 0.75) || world.solid(x, WATER_Y, z) < rad * 0.6) continue;
      if ([...items, ...f].some((q) => Math.hypot(q.x - x, q.z - z) < (q.rad + rad) * 0.62)) continue;
      (frog ? f : items).push({ x, z, rad, m: placeMatrix([x, WATER_Y + 0.006, z], [(r() - 0.5) * 0.06, 1, (r() - 0.5) * 0.06], r() * 6.28, 0.8 + r() * 0.4), v: Math.floor(r() * 3), s: seeds(r) });
      world.occ.splat(x, WATER_Y - 0.05, z, rad * 0.6, 0.35, [0.12, 0.22, 0.05]);
    }
    // Each has roots of its own, which hold on to the stone where they reach it.
    const hit = (m) => {
      const back = m.clone().invert();
      return (p) => {
        const w = _a.set(...p).applyMatrix4(m).toArray(); let d = 0.0324, to = null;
        skins.some(w.map((c) => c - 0.18), w.map((c) => c + 0.18), ([q, n]) => { const x = w[0] - q[0], y = w[1] - q[1], z = w[2] - q[2], e = x * x + y * y + z * z; if (e < d) { d = e; to = [n, x * n[0] + y * n[1] + z * n[2]]; } return false; });
        return to && to[1] < 0.035 ? _a.set(...V.add(w, to[0], 0.01 - to[1])).applyMatrix4(back).toArray() : null;
      };
    };
    const own = (make, seed, list) => [list.map((q, i) => make(seed + i, hit(q.m))), list.map((q, i) => ({ ...q, v: i }))];
    for (const [name, make, seed, list, mat] of [['salvinia', S.makeSalvinia, 800, items, S.MAT.salvinia], ['frogbit', S.makeFrogbit, 900, f, S.MAT.frogbit]]) { const [vs, at] = own(make, seed, list); plant(name, vs, mat(world.water.surfAt), at, { shade: false, where: 'both' }); }
  }
  cast();
  if (beads.length) world.place(Object.assign(world.instances(new IcosahedronGeometry(1, 1), S.MAT.pearl(), beads.map((b) => b.m), beads.map((b) => b.s)), { name: 'aq_pearls' }), 'wet', { mirror: false, shadow: false }).userData.noLod = true;
  total += beads.length * 80; report.pearls = beads.length;
  if (!Number.isFinite(total)) throw new Error('aquatic: broken geometry');
  console.log(`aquatic plants: ${Math.round(total / 1000)}k tris ${JSON.stringify(report)}`);
}
