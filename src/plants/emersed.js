// Everything that grows above the waterline: moss, ferns, creepers, bank plants, epiphytes, litter and the water drops on them.
import { Matrix4, Mesh, Vector3, InstancedBufferAttribute, SphereGeometry } from 'three/webgpu';
import { vec3, float, color, mix, smoothstep, abs, fract, sin, dot as dotN, normalize, normalWorldGeometry, positionWorld, cameraPosition } from 'three/tsl';
import { U } from '../core/env.js';
import { HALF, WATER_Y, LAYER } from '../config.js';
import { rng, fbm3 } from '../core/noise.js';
import { tankMaterial } from '../core/material.js';
import { Geo, wander, dome, splitAt, stack, spine, blade, tube, add, norm, cross, dot, mixv } from './em_geo.js';
import { plantMaterial, coatMaterial, dropMotion, nodAt, felt, calm, packRoom } from './em_mat.js';
import { GAP } from './pane.js';
import * as M from './em_moss.js';
import { prepareSkin } from './skin.js';
import * as P from './em_plants.js';

/** Grid hash for spacing and neighbour queries. */
class Near {
  constructor(cell) { this.c = cell; this.m = new Map(); }
  key(x, y, z) { return ((x / this.c + 512) | 0) * 1048576 + ((y / this.c + 512) | 0) * 1024 + ((z / this.c + 512) | 0); }
  add(o) { const k = this.key(...o.p), l = this.m.get(k); if (l) l.push(o); else this.m.set(k, [o]); }
  *around(p, r) {
    const s = Math.ceil(r / this.c);
    for (let i = -s; i <= s; i++) for (let j = -s; j <= s; j++) for (let k = -s; k <= s; k++) {
      const l = this.m.get(this.key(p[0] + i * this.c, p[1] + j * this.c, p[2] + k * this.c));
      if (l) for (const o of l) { const d = Math.hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]); if (d < r) yield [o, d]; }
    }
  }
  free(p, r) { for (const [o, d] of this.around(p, r + 0.4)) if (d < r + (o.r || 0)) return false; return true; }
}

const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Now and then a drop gathers at a leaf tip, swells, lets go and rings the water. One at a time, 10 to 40 seconds apart. */
function falling(world, tips, feet, wetAt, material) {
  const spots = [], score = (t) => Math.sin(t.x * 91.7 + t.z * 47.3) + t.z * 0.35; // scattered, rather towards the front
  for (const t of tips.sort((a, b) => score(b) - score(a))) {
    if (spots.length >= 9) break;
    if (spots.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 0.7) || feet.some((f) => f[1] < t.y - 0.1 && f[1] > WATER_Y - 0.1 && Math.hypot(f[0] - t.x, f[2] - t.z) < 0.22)) continue;
    let free = true; for (let y = t.y - 0.1; y > WATER_Y - 0.1 && free; y -= 0.12) free = world.solid(t.x, y, t.z) > 0.12;
    for (let z = t.z + 0.1; z < HALF.z && free; z += 0.15) free = world.solid(t.x, t.y - 0.1, z) > 0.02; // not behind the log, where nobody sees it
    if (free) spots.push(t);
  }
  if (!spots.length || !material) return 0;
  const m = world.instances(new SphereGeometry(1, 10, 7), material, [new Matrix4().makeScale(0, 0, 0)], [[0, 0, 0, 0]]), at = m.geometry.attributes, m4 = new Matrix4();
  for (const [name, n] of [['iSway', 4], ['iNod', 4], ['iAxis', 3]]) m.geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(n), n));
  m.name = 'falling drop'; m.userData.noLod = true;
  world.place(m, 'dry', { mirror: false, shadow: false });
  const s = m.userData.drop = { wait: 4 + Math.random() * 12, grow: 0, long: 7, y: 0, v: 0, spot: null, last: -1 };
  const show = (R, tall) => { m4.makeScale(R, R * tall, R).setPosition(s.spot.x, s.y, s.spot.z); m.setMatrixAt(0, m4); m.instanceMatrix.needsUpdate = true; };
  world.onUpdate((dt) => {
    if (!s.spot) {
      if ((s.wait -= dt) > 0) return;
      let k = Math.floor(Math.random() * spots.length); if (k === s.last) k = (k + 1) % spots.length;
      s.last = k; s.spot = spots[k]; s.grow = 0; s.long = 5 + Math.random() * 4; s.v = 0; s.size = 0.016 + Math.random() * 0.005;
      const w = wetAt(s.spot.g, s.spot.mv, s.spot.q, s.spot.v); // it hangs on the leaf, so it moves with it
      for (const [name, of] of [['iSeed', w.seed], ['iSway', w.sway], ['iNod', w.nod], ['iAxis', w.axis]]) { at[name].array.set(of); at[name].needsUpdate = true; }
    }
    if (s.grow < 1) {
      s.grow += dt / s.long;
      const R = s.size * Math.cbrt(Math.min(1, s.grow)), heavy = Math.max(0, s.grow - 0.85) / 0.15, tall = 1 + 0.35 * heavy * heavy;
      s.y = s.spot.y - R * tall * 0.8; show(R, tall); return;
    }
    s.v += 98 * dt; s.y -= s.v * dt; // 9.8 m/s2, one unit is 10 cm
    if (s.y > WATER_Y) { show(s.size, 1.1); return; }
    world.water.ripple(s.spot.x, s.spot.z, 0.15, -0.05);
    s.y = -1; show(0, 1); s.spot = null; s.wait = 5 + 26 * Math.random() ** 1.4;
  });
  return `${tips.length}, drops fall from ${spots.map((o) => [o.x, o.y, o.z].map((e) => e.toFixed(1)).join(' ')).join(', ')}`;
}

export async function buildEmersed(world) {
  if (world.layout.openFloor) { await world.layout.dry?.(world); world.litter?.lay(world.layout.loose); return; }
  const { ground, tier, layout } = world, r = rng(layout.seed * 131 + 5), D = tier.density, few = (n) => Math.max(3, Math.round(n * (0.3 + 0.7 * D))); // fewer fronds per plant on lower tiers
  const UP = [0, 1, 0];
  let tris = 0;
  prepareSkin(world.renderer);

  // ---- Where things can grow ----
  const inTank = (p) => Math.abs(p[0]) < HALF.x - 0.06 && Math.abs(p[2]) < HALF.z - 0.06;
  const outward = (x, z) => { const e = 0.08; return norm([ground.landEdge(x - e, z) - ground.landEdge(x + e, z), 0, ground.landEdge(x, z - e) - ground.landEdge(x, z + e)]); };
  const onLand = (x, z) => {
    let n = ground.normal(ground.land, x, z, 0.1);
    const e = ground.landEdge(x, z);
    if (e < 0.3) n = norm(add(n, outward(x, z), (0.3 - e) * 2.5));
    return { p: [x, ground.land(x, z), z], n, id: 'land', e };
  };
  const hard = world.scatterOnHard(Math.round(11000), layout.seed + 11, (p, n) => {
    if (p.y < WATER_Y + 0.05 || Math.abs(p.x) > HALF.x - 0.05 || Math.abs(p.z) > HALF.z - 0.05) return false;
    if (ground.isLand(p.x, p.z) && p.y < ground.land(p.x, p.z) - 0.03) return false;
    return world.solid(p.x + n.x * 0.3, p.y + n.y * 0.3, p.z + n.z * 0.3) > 0.1;
  }).map((q) => ({ p: q.p.toArray(), n: q.n.toArray(), id: q.id }));
  const soil = [];
  for (let x = -HALF.x + 0.08; x < -3.3; x += 0.1) for (let z = -HALF.z + 0.08; z < 0.9; z += 0.1) {
    const X = x + (r() - 0.5) * 0.09, Z = z + (r() - 0.5) * 0.09;
    if (!ground.isLand(X, Z)) continue;
    const q = onLand(X, Z);
    if (q.p[1] > WATER_Y + 0.04 && world.solid(X, q.p[1] + 0.05, Z) > 0) soil.push(q);
  }
  // Two calm lawns of moss on the bank: nothing taller grows there, so the leading plants stand free.
  const lawn = (p) => p[1] < 8.6 && [[-8.75, -0.75, 0.62], [-6.5, -1.95, 0.55], [-10.2, -2.2, 0.5]].some(([x, z, R]) => Math.hypot(p[0] - x, p[2] - z) < R);
  const all = new Near(0.3); for (const q of hard) all.add(q); for (const q of soil) all.add(q);
  // Feet of plants: a film of moss grows around each and the ground darkens there.
  const feet = new Near(0.5), footAt = (p) => { let f = 0; for (const [o, d] of feet.around(p, 0.45)) f = Math.max(f, 1 - d / o.R); return f; };
  const seep = layout.seep.map((q) => world.cm(q));
  const seepDist = (p) => { let d = 9; for (let i = 0; i < seep.length - 1; i++) for (let t = 0; t <= 1; t += 0.2) { const q = mixv(seep[i], seep[i + 1], t); d = Math.min(d, Math.hypot(p[0] - q[0], p[2] - q[2])); } return d; };
  /** Depth of the moss coat, below 0 where the surface stays bare. */
  const depth = (p, n, id) => {
    const [x, y, z] = p, f = fbm3(x * 0.75, y * 0.75 + 3, z * 0.75, 4), up = n[1], rag = fbm3(x * 1.9 + 5, y * 1.9, z * 1.9, 4) + 0.45 * fbm3(x * 5.5, y * 5.5 + 11, z * 5.5, 2);
    let c, H;
    if (id === 'land') { c = ramp(0.08, 0.2, seepDist(p)) * ramp(-0.5, -0.15, f + rag * 0.35 + (lawn(p) ? 0.4 : 0)); H = 0.1; }
    else if (id === 'rim') { c = ramp(0, 0.35, fringe(p) - (rimTop(p) - y)) * ramp(-1, -0.45, f + rag * 0.5); H = 0.09; }
    else if (x > 8) { c = ramp(-0.05, 0.5, up + f * 0.4 + rag * 0.5) * ramp(6.42, 6.62, y); H = 0.09; }
    else if (id === 'W1') { c = ramp(0.16, 0.74, up + f * 0.6 + rag * 1.2) * ramp(6.72, 7.3, y) * ramp(-0.8, -1.4, x); H = 0.14; }
    else if (id === 'W3') { c = ramp(-0.04, 0.62, up + f * 0.7 + rag * 1.3) * ramp(6.95, 7.6, y) * ramp(12.2, 10.6, y); H = 0.12; }
    else if (id[0] === 'W') { c = ramp(0, 0.65, up + f * 0.7 + rag * 1.3) * ramp(12.8, 10.8, y); H = 0.1; }
    else { const rib = fbm3(x * 2.1, y * 2.1, z * 2.1 + 9, 3); c = ramp(0, 0.5, up + f * 0.3 + rag * 0.4 - Math.max(0, rib - 0.2) * 2.6) * ramp(6.4, 6.6, y); H = 0.1; if (seepDist(p) < 0.1) c = 0; }
    // A 3 to 6 mm mat that swells to about 2 cm only in the heart of a patch.
    const foot = footAt(p), film = foot > 0 ? -0.03 + 0.1 * ramp(0, 0.55, foot + rag * 0.3) : -1;
    return Math.max(film, -0.045 + 0.085 * ramp(0, 0.4, c) + H * c * c * ramp(-0.25, 0.3, fbm3(x * 1.3, y * 1.3 + 40, z * 1.3, 3)));
  };
  // ---- The panes behind the land, where plants spill over the edge and down inside the glass ----
  // How far behind the glass the soil face lies, read off the drawn hardscape so that its shape is free to change.
  const CUT = 0.08, panes = [{ axis: 0, half: HALF.z, lo: -HALF.x + 0.15, hi: -3.6, at: (a, y, d) => [a, y, -HALF.z + d], n: [0, 0, -1], side: [1, 0, 0] }, { axis: 2, half: HALF.x, lo: -HALF.z + 0.15, hi: 0.45, at: (a, y, d) => [-HALF.x + d, y, a], n: [-1, 0, 0], side: [0, 0, 1] }];
  const w3 = [new Vector3(), new Vector3(), new Vector3()], NY = Math.ceil(11 / CUT);
  for (const P of panes) { P.nx = Math.ceil((P.hi - P.lo) / CUT) + 1; P.map = new Float32Array(P.nx * NY).fill(9); P.top = (a) => { const q = P.at(a, 0, 0.06); return ground.land(q[0], q[2]); }; }
  world.scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !['section', 'bank', 'rock'].includes(m.material.name)) return;
    const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
    for (const P of panes) for (let i = 0; i < n; i += 3) {
      const t = w3.map((v, k) => { v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); return P.axis ? [v.z, v.y, v.x + P.half] : [v.x, v.y, v.z + P.half]; });
      if (Math.min(t[0][2], t[1][2], t[2][2]) > 1.2) continue;
      const [A, B, C] = t, det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(det) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(A[0], B[0], C[0]) - P.lo) / CUT)), i1 = Math.min(P.nx - 1, Math.floor((Math.max(A[0], B[0], C[0]) - P.lo) / CUT)), j0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) / CUT)), j1 = Math.min(NY - 1, Math.floor(Math.max(A[1], B[1], C[1]) / CUT));
      for (let q = i0; q <= i1; q++) for (let j = j0; j <= j1; j++) {
        const a = P.lo + q * CUT - A[0], y = j * CUT - A[1], u = (a * (C[1] - A[1]) - (C[0] - A[0]) * y) / det, w = ((B[0] - A[0]) * y - a * (B[1] - A[1])) / det;
        if (u < -0.01 || w < -0.01 || u + w > 1.01) continue;
        const d = A[2] + u * (B[2] - A[2]) + w * (C[2] - A[2]), k = q * NY + j; if (d > -0.01 && d < P.map[k]) P.map[k] = d;
      }
    }
  });
  /** Point on the soil face of a pane, `out` in front of it. */
  const face = (P, a, y, out = 0) => {
    const q = Math.max(0, Math.min(P.nx - 1, Math.round((a - P.lo) / CUT))), j = Math.max(0, Math.min(NY - 1, Math.round(y / CUT)));
    let d = P.map[q * NY + j]; for (let k = j; d > 1 && k > j - 8 && k >= 0; k--) d = P.map[q * NY + k];
    return P.at(a, y, Math.min(d, 0.6) - out);
  };
  const rimTop = (p) => ground.land(Math.max(-HALF.x + 0.06, p[0]), Math.max(-HALF.z + 0.06, p[2]));
  /** Length of the moss fringe: long tongues with short gaps between them. */
  const fringe = (p) => 0.45 + 1.5 * Math.max(0, fbm3(p[0] * 0.55 + 3, 2, p[2] * 0.55, 3) + 0.12) + 0.5 * fbm3(p[0] * 2.3, 6, p[2] * 2.3, 2);
  /** Which moss grows here: below 0.4 flat feather moss, then cushion moss, above 0.62 hair-cap. */
  const species = (x, y, z) => Math.max(0, Math.min(1, 0.47 + 0.85 * fbm3(x * 0.8 + 21, y * 0.8, z * 0.8 + 6, 3)));
  for (const q of [...hard, ...soil]) q.t = depth(q.p, q.n, q.id);
  /** Nearest growing spot to a wish, on a given kind of surface. */
  const spot = (x, y, z, ids = null, minUp = 0.2) => {
    let best = null, bd = 1e9;
    for (const q of ids === 'land' ? soil : hard) {
      if (ids && ids !== 'land' && !ids.some((i) => q.id.startsWith(i))) continue;
      if (q.n[1] < minUp) continue;
      const d = Math.hypot(q.p[0] - x, (q.p[1] - y) * (ids === 'land' ? 0 : 1), q.p[2] - z);
      if (d < bd) { bd = d; best = q; }
    }
    return best && { ...best, p: add(best.p, best.n, Math.max(0, best.t) * 0.7) };
  };

  // ---- Instancing ----
  /** How freely the air reaches a place: 0.2 deep between rock and wood .. 1 out on a limb. */
  const airy = (p) => {
    let f = 0; for (const [x, y, z] of [[0, 0.8, 0], [0.8, 0.3, 0], [-0.8, 0.3, 0], [0, 0.3, 0.8], [0, 0.3, -0.8]]) f += Math.max(0, Math.min(1, world.solid(p[0] + x, p[1] + y, p[2] + z) / 0.6)) / 5;
    return Math.max(0.2, Math.min(1, (0.1 + 0.9 * f) * (0.6 + 0.4 * ramp(6.6, 9.2, p[1]))));
  };
  const m4 = new Matrix4(), vx = new Vector3(), vy = new Vector3(), vz = new Vector3();
  const item = (q, scale, { yaw = r() * 6.2832, up = 0.5, sink = 0, face = null, seed = null, hang = 0 } = {}) => {
    const y = norm(mixv(q.n, UP, up)), f = face || [Math.cos(yaw), 0, Math.sin(yaw)];
    let x = norm(cross(y, f)); const z = cross(x, y);
    const p = add(q.p, y, -sink * scale);
    m4.makeBasis(vx.set(...x), vy.set(...y), vz.set(...z)).scale(vz.set(scale, scale, scale)).setPosition(...p);
    const drift = Math.max(0, Math.min(1, 0.5 + 0.8 * fbm3(q.p[0] * 0.55, 7.3, q.p[2] * 0.55, 3)));
    seed = seed || [r(), drift, r(), scale];
    return { m: m4.clone(), p, scale, hang, seed: [seed[0], seed[1], Math.min(0.99, seed[2]) + Math.round(airy(p) * 8), seed[3]] }; // z: random, plus eight steps of open air
  };
  const drops = [], cost = {}, tips = [], feetAt = [];
  /** Water at vertex v of plant q: where it sits and how its leaf moves there. */
  const wetAt = (g, mv, q, v) => {
    const { position: po, normal: no, aA, aB } = g.attributes;
    vx.fromBufferAttribute(po, v).applyMatrix4(q.m); vy.fromBufferAttribute(no, v).transformDirection(q.m);
    const axis = vy.toArray(), k3 = q.seed[3], flex = aA.getZ(v) * k3, nod = mv.nod ? nodAt(mv, aA.getX(v), aA.getY(v)) : [0, 0]; if (vy.y < 0) vy.negate();
    return { p: vx.toArray(), n: vy.toArray(), axis, seed: [q.seed[0], Math.floor(q.seed[2]) / 8, mv.swing ? (flex * Math.floor(q.seed[2])) / 8 : q.hang, flex], sway: [mv.lean || 0, mv.bob || 0, mv.swing ? 1.25 - 0.65 * (q.seed[2] % 1) : 0.7, 0],
      nod: [nod[0] * k3, nod[1] * k3, aB.getZ(v), mv.give ? Math.min(0.9, Math.min(flex * mv.give, mv.most ?? 0.5) + q.hang * 1.2) : 0] };
  };
  const openWater = (x, z) => Math.abs(x) < HALF.x - 0.2 && Math.abs(z) < HALF.z - 0.2 && !ground.isLand(x, z);
  /** Leaf tips that point down over open water: water can gather and fall there. */
  const findTips = (g, mat, items) => {
    const { position: po, aA, aB } = g.attributes, mv = mat.userData.move || {};
    for (const q of items) {
      feetAt.push(q.p);
      if (q.p[1] < WATER_Y || q.p[1] > 9.6 || /cushion|fernmoss|litter/.test(mat.name) || mv.swing) continue; // a drop would seem to float beside a thread
      for (let v = 6; v < po.count; v++) {
        if (aA.getY(v) < 0.97 || aB.getY(v) > 0.5) continue;
        const [x, y, z] = vx.fromBufferAttribute(po, v).applyMatrix4(q.m).toArray();
        if (y < WATER_Y + 0.35 || y > 9.2 || !openWater(x, z)) continue;
        let b = v - 1; while (b > v - 7 && aA.getY(b) > 0.9) b--;
        if (aB.getY(b) > 0.5 || vx.fromBufferAttribute(po, b).applyMatrix4(q.m).y < y + 0.015) continue;
        tips.push({ g, mv, q, v, x, y, z });
      }
    }
  };
  // Under a hand wide: the culler may leave these out of reflections (mesh.userData.small).
  const SMALL = new Set(['cushion', 'fernmoss', 'usneoides', 'spleenwort', 'restrepia', 'masdevallia', 'tillandsia', 'shingle', 'litter', 'wet litter', 'selaginella']);
  const placed = (g, mat, items) => {
    const m = world.instances(g, mat, items.map((q) => q.m), items.map((q) => q.seed));
    if (mat.userData.move?.vine) m.geometry.setAttribute('iHang', new InstancedBufferAttribute(new Float32Array(items.map((q) => q.hang)), 1));
    return m;
  };
  // Which small cubes above the water hold wood or leaves. Whole plants turn, or step aside on the ground, until they pass through as little as possible.
  const CUBE = 0.07, gx = Math.ceil((HALF.x * 2) / CUBE), gy = 74, gz = Math.ceil((HALF.z * 2) / CUBE), full = new Uint8Array(gx * gy * gz), ridges = new Map();
  const cube = (x, y, z) => { const i = Math.floor((x + HALF.x) / CUBE), j = Math.floor((y - 6.4) / CUBE), k = Math.floor((z + HALF.z) / CUBE); return i < 0 || j < 0 || k < 0 || i >= gx || j >= gy || k >= gz ? -1 : i + gx * (j + gy * k); };
  /** Points no further apart than a cube on the triangles a, b, c. */
  const spread = (a, b, c, f) => { const n = Math.min(40, Math.ceil(Math.sqrt(Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a))) / (CUBE * 0.8))); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; f(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v); } };
  const ta = new Vector3(), tb = new Vector3(), tc = new Vector3();
  world.scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.material.name !== 'wood') return;
    const a = m.geometry.attributes.position, ix = m.geometry.index;
    for (let i = 0; i < a.count; i++) if (ta.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).y > 6.4) { const k = cube(ta.x, ta.y, ta.z); if (k >= 0) { if (!ridges.has(k)) ridges.set(k, []); ridges.get(k).push(ta.x, ta.y, ta.z); } }
    for (let i = 0; i < ix.count; i += 3) {
      ta.fromBufferAttribute(a, ix.getX(i)).applyMatrix4(m.matrixWorld); if (ta.y < 6.4) continue;
      tb.fromBufferAttribute(a, ix.getX(i + 1)).applyMatrix4(m.matrixWorld); tc.fromBufferAttribute(a, ix.getX(i + 2)).applyMatrix4(m.matrixWorld);
      spread(ta, tb, tc, (x, y, z) => { const k = cube(x, y, z); if (k >= 0) full[k] = 2; });
    }
  });
  /** Calls f for every vertex of the drawn wood in the cubes between two corners. */
  const barkIn = (x0, y0, z0, x1, y1, z1, f) => { for (let x = x0; x < x1 + CUBE; x += CUBE) for (let y = y0; y < y1 + CUBE; y += CUBE) for (let z = z0; z < z1 + CUBE; z += CUBE) { const l = ridges.get(cube(x, y, z)); if (l) for (let i = 0; i < l.length; i += 3) f(l[i], l[i + 1], l[i + 2]); } };
  /** How far p has to move along n to clear the ridges of the bark within w. The surface points know nothing of the fine relief. */
  const clear = (p, n, w = 0.03) => {
    let h = 0; const R = 0.07;
    barkIn(p[0] - R, p[1] - R, p[2] - R, p[0] + R, p[1] + R, p[2] + R, (x, y, z) => { const a = x - p[0], b = y - p[1], c = z - p[2], u = a * n[0] + b * n[1] + c * n[2]; if (u > h && u < 0.09 && a * a + b * b + c * c - u * u < w * w) h = u; });
    return h;
  };
  /** A path that lies on the bark: a point more in every gap, all of them above the ridges. */
  const onBark = (path) => path.flatMap((q, i) => { const e = path[i + 1]; return e ? [q, { ...q, p: mixv(q.p, e.p, 0.5), n: norm(mixv(q.n, e.n, 0.5)), t: ((q.t || 0) + (e.t || 0)) / 2 }] : [q]; }).map((q) => ({ ...q, p: add(q.p, q.n, clear(q.p, q.n)) }));
  const HUGS = /cushion|moss|usneoides|beard|fig|shingle|litter|philodendron/, crowd = { plants: 0, before: 0, after: 0, wood: 0 };
  const leafPoints = (g) => {
    if (g.userData.leaf) return g.userData.leaf;
    const { position: po, aB } = g.attributes, ix = g.index, out = [];
    for (let i = 0; i < ix.count; i += 3) if (aB.getY(ix.getX(i)) < 0.5) spread(ta.fromBufferAttribute(po, ix.getX(i)), tb.fromBufferAttribute(po, ix.getX(i + 1)), tc.fromBufferAttribute(po, ix.getX(i + 2)), (x, y, z) => { if (x * x + y * y + z * z > 0.04) out.push([x, y, z]); });
    const every = Math.max(1, Math.ceil(out.length / 400));
    return (g.userData.leaf = out.filter((_, i) => i % every === 0));
  };
  const settle = (g, q) => {
    const began = performance.now();
    const pts = leafPoints(g), m = new Matrix4(), turn = new Matrix4(), own = new Set();
    const hits = (m) => { let wood = 0, leaf = 0; for (const p of pts) { vx.set(...p).applyMatrix4(m); if (Math.abs(vx.x) > HALF.x || Math.abs(vx.z) > HALF.z) leaf++; const k = cube(vx.x, vx.y, vx.z); if (k < 0) continue; if (full[k] === 2) wood++; else if (full[k]) leaf++; } return [wood * 2 + leaf, wood]; };
    const first = hits(q.m); let best = [first[0] * 0.85, q.m.clone(), first[1], q.p, first[0]];
    const onLand = ground.isLand(q.p[0], q.p[2]) && Math.abs(q.p[1] - ground.land(q.p[0], q.p[2])) < 0.2;
    if (first[0] > 4) for (const [dx, dz] of onLand ? [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22], [0.3, 0.3], [-0.3, 0.3]] : [[0, 0]]) {
      const x = q.p[0] + dx, z = q.p[2] + dz; if ((dx || dz) && !ground.isLand(x, z)) continue;
      const dy = dx || dz ? ground.land(x, z) - ground.land(q.p[0], q.p[2]) : 0; if (Math.abs(dy) > 0.2) continue;
      for (let a = 0; a < 12; a++) {
        m.copy(q.m).multiply(turn.makeRotationY((a / 12) * 6.2832)); m.elements[12] += dx; m.elements[13] += dy; m.elements[14] += dz;
        const h = hits(m), cost = h[0] + (dx || dz ? 3 : 0);
        if (cost < best[0]) best = [cost, m.clone(), h[1], [x, q.p[1] + dy, z], h[0]];
      }
    }
    crowd.plants++; crowd.before += first[0]; crowd.after += best[4]; crowd.wood += best[2];
    q.m = best[1]; q.p = best[3];
    for (const p of pts) { const k = cube(...vx.set(...p).applyMatrix4(q.m).toArray()); if (k >= 0 && !full[k]) own.add(k); }
    for (const k of own) full[k] = 1;
    crowd.ms = (crowd.ms || 0) + performance.now() - began;
  };
  /** A leaf may bend against the glass by a hand's breadth, not fold up on it. Plants that reach further lean back into the tank; what still sticks out makes them smaller. */
  const REACH = 0.5, glassy = { leaned: 0, smaller: 0, least: 1, over: 0 };
  const reach = (g, m) => { const po = g.attributes.position; let b = 0, dx = 0, dz = 0; for (let i = 0; i < po.count; i++) { vx.fromBufferAttribute(po, i).applyMatrix4(m); const x = Math.abs(vx.x) - HALF.x + GAP, z = Math.abs(vx.z) - HALF.z + GAP; if (x > b) { b = x; dx = -Math.sign(vx.x); dz = 0; } if (z > b) { b = z; dz = -Math.sign(vx.z); dx = 0; } } return [b, dx, dz]; };
  const fit = (g, q) => {
    const far = g.boundingSphere.center.length() * q.scale + g.boundingSphere.radius * q.scale;
    if (Math.abs(q.p[0]) + far < HALF.x + 0.4 && Math.abs(q.p[2]) + far < HALF.z + 0.4) return;
    const lean = new Matrix4(), about = (m, t) => { const e = m.elements, [x, y, z] = q.p; e[12] -= x; e[13] -= y; e[14] -= z; m.premultiply(t); e[12] += x; e[13] += y; e[14] += z; };
    let now = reach(g, q.m); if (now[0] <= REACH) return;
    for (let k = 0; k < 8 && now[0] > REACH; k++) {
      const m = q.m.clone(); about(m, lean.makeRotationAxis(vy.set(now[2], 0, -now[1]).normalize(), 0.1)); const next = reach(g, m);
      if (next[0] >= now[0] - 0.005) break; q.m = m; now = next; if (!k) glassy.leaned++;
    }
    let size = 1; while (now[0] > REACH && size > 0.35) { size *= 0.94; about(q.m, lean.makeScale(0.94, 0.94, 0.94)); now = reach(g, q.m); }
    if (size < 1) { glassy.smaller++; glassy.least = Math.min(glassy.least, size); q.scale *= size; q.seed[3] *= size; }
    if (now[0] > REACH) glassy.over++;
  };
  const put = (geos, mat, items, { where = 'dry', shadow = true, dew = 0, occ = null, foot = occ ? Math.min(0.34, occ.r * 0.55) : 0 } = {}) => {
    geos.forEach((g, i) => {
      const mine = items.filter((_, k) => k % geos.length === i);
      if (!mine.length) return;
      g.computeBoundingSphere();
      for (const q of mine) { if (!HUGS.test(mat.name)) settle(g, q); fit(g, q); q.seed[0] = packRoom(q.seed[0], q.p[0], q.p[2]); }
      // Whatever stays clear of the waterline needs only one of the optical passes.
      const sets = { dry: [], both: [], wet: [] };
      for (const q of mine) { const y = vx.copy(g.boundingSphere.center).applyMatrix4(q.m).y, R = g.boundingSphere.radius * q.scale + 0.05; sets[where !== 'both' ? where : y - R > WATER_Y ? 'dry' : y + R < WATER_Y ? 'wet' : 'both'].push(q); }
      for (const w in sets) if (sets[w].length) world.place(placed(g, mat, sets[w]), w, { mirror: false, shadow }).userData.small = SMALL.has(mat.name);
      findTips(g, mat, mine);
      tris += (g.index.count / 3) * mine.length; cost[mat.name] = (cost[mat.name] || 0) + (g.index.count / 3) * mine.length;
      if (mine.length && dew) { // drops hang on upper sides, margins and tips
        const { position: po, aA, aB } = g.attributes, mv = mat.userData.move || {};
        for (const q of mine) for (let k = 0, n = dew * (0.5 + r()); k < n * (seepDist(q.p) < 0.9 ? 3 : 1); k++) {
          const v = (r() * po.count) | 0;
          if (aB.getY(v) > 0.5 || aA.getW(v) < 0.5 || aA.getY(v) > 0.95) continue; // nothing to sit on at the very tip
          drops.push(wetAt(g, mv, q, v));
        }
      }
    });
    if (occ) for (const q of items) world.occ.splat(q.p[0], q.p[1] + occ.h * q.scale, q.p[2], occ.r * q.scale, occ.a, occ.c);
    if (foot) for (const q of items) { const R = Math.min(0.42, foot * (0.5 + 0.6 * q.scale)); feet.add({ p: q.p, R }); world.occ.splat(...q.p, R * 0.8, 0.3, [0.035, 0.05, 0.015]); }
    return items;
  };
  const GREEN = [0.06, 0.13, 0.03];

  // ---- Moss ----
  const mossMat = plantMaterial({ name: 'cushion', move: { lean: 0.03, give: 4, most: 0.4 }, rim: 2.2, ragged: true, dark: 0x304a26, mid: 0x4f7038, light: 0x7a9858, young: 0x9db56e, old: 0x54502a, back: 0x4f7038, backMix: 1, trans: 0.4, rough: 0.6, gloss: 0.6, mottle: 4, wetScale: 3, partRough: 1,
    parts: { 2: felt(0x141c0c, 0x5c7a40), 3: (c) => mix(color(0x6e2f18), color(0xa8683a), c.v), 4: (c) => mix(color(0x6f7f34), color(0x8a5428), c.B.z) } });
  const fernMossMat = plantMaterial({ name: 'fernmoss', move: { lean: 0.03, give: 2, most: 0.3 }, rim: 1.4, ragged: true, dark: 0x384a1b, mid: 0x587029, light: 0x6f843a, young: 0x8a9c4c, old: 0x665427, back: 0x587029, backMix: 0.8, trans: 0.45, rough: 0.58, gloss: 0.6, mottle: 5, wetScale: 3, partRough: 1,
    parts: { 2: felt(0x181f0b, 0x62772f) }, mask: (c) => c.v.lessThan(0.02).or(c.au.lessThan(mix(float(0.25), abs(fract(c.v.mul(5)).sub(0.5)), calm(c.v.mul(5))).mul(-1.3).add(1.08))) });
  const cushions = [[0.13, 0.08, 0], [0.19, 0.11, 0], [0.27, 0.16, 0], [0.24, 0.13, 8], [0.38, 0.2, 0], [0.22, 0.07, 0]].map(([R, H, spores]) => ({ R, g: M.cushion(r, { R, H, spores }) }));
  const ferny = [M.fernMoss(r, { fronds: few(16) }), M.fernMoss(r, { fronds: few(18) }), M.fernMoss(r, { fronds: few(17) }), M.fernMoss(r, { fronds: few(16) })];
  const drape = [M.fernMoss(r, { hang: 0.5 }), M.fernMoss(r, { hang: 0.8, fronds: few(18) })];
  const taken = new Near(0.5), cu = [], fe = [], dr = [];
  const cover = (q) => { // 0 bare .. 1 lush
    const [x, y, z] = q.p, n = fbm3(x * 0.75, y * 0.75 + 3, z * 0.75, 4), up = q.n[1], id = q.id;
    if (id === 'land') { const d = seepDist(q.p); return d < 0.14 ? 0 : d < 0.5 ? 1 : 0.75 + n * 0.8; }
    if (id === 'W1') {
      if (x < -8.4 || x > -1 || y < 6.78) return 0;
      const need = y < 7.5 ? 0.78 : 0.5;
      return up < need + n * 0.45 ? 0 : 0.62 + n * 1.3;
    }
    if (x > 8 && y > 6.68) return up > 0.0 ? 0.9 + n * 0.5 : 0; // islet
    if (id === 'W3') return y < 7.2 ? 0 : (up > -0.1 + n ? 0.6 + n : 0);
    if (id[0] === 'W') return up > 0.35 - n * 0.6 ? 0.4 + n * 1.3 : 0;
    if (seepDist(q.p) < 0.12) return 0;
    return up > 0.1 - n * 0.5 && y > 6.7 ? 0.72 + n * 0.8 : 0;
  };
  const cand = [...soil, ...hard];
  for (let i = cand.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [cand[i], cand[j]] = [cand[j], cand[i]]; }
  const thin = 1 / Math.sqrt(D);
  // One continuous body of moss over soil, rock and wood, with a turf of shoots on it.
  const sources = world.hard.filter((h) => /^(W1|W2.|W3|W5|R1|R2|R3|R4|R5|R6|R10)$/.test(h.id)).map((h) => ({ id: h.id, pos: h.mesh.geometry.attributes.position.array, nrm: h.mesh.geometry.attributes.normal.array, idx: h.mesh.geometry.index.array, smooth: h.id[0] === 'R' ? 7 : h.id === 'W1' ? 6 : 4 }));
  { // the terrace as a grid
    const h = 0.055, nx = Math.ceil(8.8 / h), nz = Math.ceil(5.6 / h), pos = [], nrm = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = -HALF.x + i * h, z = -HALF.z + j * h; pos.push(x, ground.land(x, z), z); nrm.push(...ground.normal(ground.land, x, z, 0.1)); }
    const ok = (v) => ground.landEdge(pos[v * 3], pos[v * 3 + 2]) > -0.04;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = i + j * (nx + 1), t = [k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2]; if (t.every(ok)) idx.push(...t); }
    sources.push({ id: 'land', pos, nrm, idx, smooth: 3 });
  }
  for (const P of panes) { // and the soil face below the rear edge
    const h = 0.07, nx = Math.floor((P.hi - P.lo) / h), ny = 32, pos = [], nrm = [], idx = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const a = P.lo + i * h; pos.push(...face(P, a, P.top(a) + 0.03 - j * h, 0.002)); nrm.push(...P.n); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k = i * (ny + 1) + j; idx.push(k, k + 1, k + ny + 1, k + ny + 1, k + 1, k + ny + 2); }
    sources.push({ id: 'rim', pos, nrm, idx, smooth: 3 });
  }
  const buried = (p, n, id) => id !== 'rim' && (Math.abs(p[0]) > HALF.x - 0.02 || Math.abs(p[2]) > HALF.z - 0.02
    || (id !== 'land' && ground.isLand(p[0], p[2]) && p[1] < ground.land(p[0], p[2]) - 0.1) || world.solid(p[0] + n[0] * 0.4, p[1] + n[1] * 0.4, p[2] + n[2] * 0.4) < 0.03);
  // Accent cushions, in colonies, and fern moss where the coat frays.
  const cs = cushions.map(() => []);
  for (const q of cand) {
    const c = cover(q); if (c < 0.45) continue;
    const kind = fbm3(q.p[0] * 0.6 + 9, q.p[1] * 0.6, q.p[2] * 0.6 + 4, 3);
    if (kind < 0.12 || q.n[1] < 0.25) continue;
    if (q.id[0] === 'W') continue;
    const limb = q.id.startsWith('W2') || q.id === 'W3', i = limb ? (r() * 2) | 0 : Math.min(5, (r() * 6) | 0), R = cushions[i].R, s = 0.85 + r() * 0.35;
    if (cu.length > 34 * D || !taken.free(q.p, 0.72 * R * s * thin)) continue;
    taken.add({ p: q.p, r: 0.72 * R * s * thin }); const it = item({ ...q, p: add(q.p, q.n, Math.max(0, q.t) * 0.6) }, s, { up: 0.15, sink: 0.03 }); cs[i].push(it); cu.push(it);
  }
  for (const q of cand) {
    if (q.t < -0.005 || q.t > 0.075 || r() < 0.35 || q.n[1] > 0.75 || fe.length + dr.length > 95 * D) continue;
    const limb = q.id.startsWith('W2') || q.id === 'W3', s = (limb ? 0.6 : 0.85) * (q.id === 'land' && q.e > 0.35 ? 1.3 : 1) + r() * 0.4;
    if (!taken.free(q.p, 0.092 * s * thin)) continue;
    taken.add({ p: q.p, r: 0.092 * s * thin });
    const edge = (q.id === 'land' && q.e < 0.2) || q.n[1] < 0.5;
    if (edge) dr.push(item(q, s, { up: 0, face: norm([r() * 0.8 - 0.4, -1, r() * 0.8 - 0.4]) })); else fe.push(item(q, s, { up: 0 }));
  }
  cs.forEach((l, i) => put([cushions[i].g], mossMat, l, { dew: 4, foot: cushions[i].R * 1.25 }));
  put(ferny, fernMossMat, fe, { dew: 0.8, shadow: false, foot: 0.16 });
  put(drape, fernMossMat, dr, { dew: 1, shadow: false });
  for (const q of [...cu, ...fe]) if (r() < 0.5) world.occ.splat(...q.p, 0.14, 0.25, GREEN);

  // ---- Ferns ----
  const crenate = (n, d) => (c) => c.au.lessThan(mix(float(0.76), abs(sin(c.v.mul(n * Math.PI))).pow(0.5), calm(c.v.mul(n))).mul(d).add(1 - d).mul(smoothstep(1.02, 0.8, c.v).mul(0.4).add(0.6)));
  const bigFern = plantMaterial({ name: 'fern', size: [0.027, 0.3], burn: 0.08, wavy: 0.2, clear: 0.25, move: { lean: 0.12, bob: 0.34, give: 5, most: 0.9 }, gain: 0.68, dark: 0x33581f, mid: 0x54792c, light: 0x72943c, young: 0xa3bd58, old: 0x55402a, back: 0x7f9f5a, stem: 0x5b4a26, trans: 0.68, rough: 0.46, gloss: 0.7, vein: 'pinnate', veinN: 9, veinAmt: 0.3, mask: crenate(9, 0.5), parts: { 2: (c) => mix(color(0x8fa04a), color(0x7a4a26), c.n1) } });
  const smallFern = plantMaterial({ name: 'spleenwort', size: [0.03, 0.15], burn: 0.08, wavy: 0.2, clear: 0.22, move: { lean: 0.2, bob: 0.4, give: 14, most: 0.5 }, dark: 0x2c5626, mid: 0x44752f, light: 0x5f8f40, young: 0x93b85a, old: 0x7d7334, back: 0x7c9a5c, stem: 0x24160f, trans: 0.7, rough: 0.4, vein: 'pinnate', veinN: 5, veinAmt: 0.25, mask: crenate(4, 0.18), parts: { 2: 0x86984a } });
  const land = (x, z) => spot(x, 0, z, 'land', 0);
  const fronded = (o) => P.fern(r, { len: 2.5, pairs: 36, width: 0.4, pinW: 0.027, droop: 2.5, rise: 2.3, soft: 1, ny: 2, ...o });
  const big = [fronded({ fronds: few(15), croziers: 5, dead: 1 }), fronded({ fronds: few(11), croziers: 3, droop: 2.9, width: 0.34 })];
  put(big, bigFern, [[-5.2, -3.5, 1.15, 'land'], [-10.9, -1.9, 0.62, 'land'], [-6.6, -3.9, 0.85, 'land'], [-3.95, -3.8, 0.6, 'land'], [-7.35, -1.55, 0.72, 'land'], [-11.3, -3.6, 0.72, 'land']].map(([x, z, s]) => item(land(x, z), s, { up: 0.8 }))
    .concat([[[-8.6, 10.2, -3.2], 0.62], [[-5.7, 9.2, -2.4], 0.66], [[0.9, 8.1, -1.9], 0.5], [[2.0, 9.7, -2.4], 0.34], [[-9.6, 9.9, -2.4], 0.45]].map(([q, s]) => item(spot(...q, ['W'], 0.15), s, { up: 0.7 }))),
  { dew: 40, occ: { h: 0.6, r: 1.1, a: 0.08, c: GREEN } });
  const spleen = [P.fern(r, { fronds: few(13), len: 0.95, pairs: 17, width: 0.13, pinW: 0.025, droop: 1.2, croziers: 2, rise: 1.0, ny: 2, nx: 1 }), P.fern(r, { fronds: few(9), len: 0.8, pairs: 15, width: 0.12, pinW: 0.024, droop: 1.5, croziers: 1, rise: 0.8, ny: 2, nx: 1 })];
  put(spleen, smallFern, [
    ...[[-5.2, -2.5], [-11.5, 0.1], [-11.3, -3.9], [-8.0, -4.1]].map(([x, z]) => item(land(x, z), 0.7 + r() * 0.6, { up: 0.6 })),
    ...[[-7.2, 9.3, -2.2], [-5.4, 8.9, -1.9], [-4.4, 8.3, -2.2], [-6.3, 9.5, -1.6], [-3.4, 7.8, -1.4], [-9.0, 10.4, -2.6], [-8.2, 10.6, -3.0], [-10.6, 9.6, -2.0]].map((q) => item(spot(...q, ['W'], 0.35), 0.4 + r() * 0.4, { up: 0.5 })),
    ...[[-10.4, 10, -3.6], [-9.7, 9.8, -3.4]].map((q) => item(spot(...q, ['R6'], 0.1), 0.6 + r() * 0.3, { up: 0.5 })),
    item(spot(1.6, 8.8, -2.2, ['W3'], 0), 0.5, { up: 0.6 }),
  ], { dew: 12, occ: { h: 0.3, r: 0.6, a: 0.12, c: GREEN } });
  const maidenMat = plantMaterial({ name: 'maidenhair', size: [0.07, 0.075], wavy: 0, clear: 0.25, move: { lean: 0.05, bob: 0.09, nod: 0.007, turn: 0.007, give: 2, most: 0.9 }, dark: 0x44702e, mid: 0x588a39, light: 0x76a552, young: 0xcbbd8a, old: 0xa39a4a, back: 0x9cc583, stem: 0x1c1412, stemRough: 0.25, trans: 0.95, rough: 0.5, gain: 0.58, vein: 'fan', veinN: 9, veinAmt: 0.25,
    mask: (c) => c.v.lessThan(smoothstep(0.75, 1, abs(sin(c.u.mul(5).add(c.B.z.mul(9))))).mul(-0.14).add(0.97).sub(c.au.pow(4).mul(0.3))) });
  put([P.maidenhair(r, { fronds: few(11) }), P.maidenhair(r, { fronds: few(13) })], maidenMat, [[-7.6, -1.75, 0.85], [-4.6, -2.9, 0.6], [-3.85, -3.7, 0.9]].map(([x, z, s]) => {
    const q = land(x, z); return item(q, s, { up: 0.75 });
  }), { dew: 22, occ: { h: 0.6, r: 0.9, a: 0.12, c: [0.09, 0.2, 0.05] } });

  // ---- Bank plants ----
  const hydroMat = plantMaterial({ name: 'pennywort', size: [0.45, 0.17], wavy: 0, clear: 0.2, move: { lean: 0.28, nod: 0.022, round: true, give: 6, most: 0.8 }, wax: 0.18, gain: 0.62, dark: 0x3f6c2b, mid: 0x558536, light: 0x729c48, young: 0x9dba66, old: 0xb9a545, back: 0x9bbf78, stem: 0x7c9a4a, trans: 0.85, rough: 0.27, vein: 'radial', veinN: 20, veinTint: 0xb4cd86, veinAmt: 0.6, relief: 0.7,
    paint: (col, c) => mix(color(0xc6d99a), col, smoothstep(0.02, 0.16, c.v)), mask: (c) => c.v.lessThan(abs(sin(c.u.mul(10 * Math.PI / 2))).pow(0.6).mul(0.09).add(0.91)) });
  /** Walks over any surface along the growing-point cloud. */
  const creep = (q, dir, steps, h, { turn = 0.5, climb = 0, ok = () => true, used = null } = {}) => {
    const path = [q]; let d = norm(dir);
    for (let k = 0; k < steps; k++) {
      let best = null, bs = -9;
      for (const [o, l] of all.around(q.p, h * 1.5)) {
        if (l < h * 0.55 || !ok(o) || (used && !used.free(o.p, h * 0.7))) continue;
        const e = norm(add(o.p, q.p, -1)), s = dot(e, d) + climb * e[1] + r() * turn - Math.abs(l - h) / h * 0.4 + dot(o.n, q.n) * 0.3;
        if (s > bs) { bs = s; best = o; }
      }
      if (!best || bs < 0.1) break;
      if (used) used.add({ p: best.p });
      d = norm(add(d, norm(add(best.p, q.p, -1)), 0.8)); q = best; path.push(q);
    }
    return path;
  };
  const stems = new Geo(); stems.thin = true;
  const wetStems = new Geo();
  const runner = (g, path, rad, off, o = {}) => {
    if (path.length < 2) return;
    tube(g, path.map((q, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], d = norm(add(b.p, a.p, -1)), s = norm(cross(d, q.n));
      return { p: add(q.p, q.n, off + Math.max(0, q.t || 0)), d, s, u: cross(s, d), t: i / (path.length - 1) };
    }), rad, rad * 0.6, { rnd: r(), ...o });
  };
  const penny = [], pUsed = new Near(0.3);
  for (let k = 0; k < 6 * D; k++) {
    const x = -11.6 + r() * 1.5, q = land(x, -0.35 * (x + 8) * 0.5 - 0.35 + (r() - 0.5) * 0.9);
    const path = creep(q, [r() - 0.5, 0, r() * 0.8 - 0.1], 11, 0.17, { used: pUsed, ok: (o) => o.p[1] < 7.6 && !lawn(o.p) && o.n[1] > 0.2 && o.id[0] !== 'W' });
    runner(stems, path, 0.009, 0.05, { age: 0.6 });
    path.forEach((o, i) => { const s = (0.35 + 0.65 * (1 - i / path.length)) * (0.7 + r() * r() * 1.1); penny.push(item({ ...o, p: add(o.p, o.n, Math.max(0, o.t) * 0.6) }, s, { up: 0.75 })); });
  }
  // Some runners leave the bank and float: short stalks, leaves lying close to the surface.
  const afloat = [];
  for (let k = 0; k < 9 * D; k++) {
    const q = spot(-11.5 + r() * 4.5, 6.7, 1.3 - r() * 1.6, ['R'], -0.3); if (!q) break;
    let p = [q.p[0], WATER_Y + 0.05, q.p[2]], d = norm([r() - 0.35, 0, 0.6 + r() * 0.6]); const path = [{ p: q.p, n: UP, t: 0 }];
    for (let j = 0; j < 5 + r() * 7; j++) { p = add(p, d, 0.15); p[1] = WATER_Y + 0.012; d = norm(add(d, [r() - 0.5, 0, r() - 0.5], 0.6)); if (!inTank(p) || p[2] > 4 ) break; path.push({ p, n: UP, t: 0 }); if (world.solid(...p) > 0.04) afloat.push(item({ p: add(p, UP, -0.01), n: UP }, 0.45 + r() * 0.4 - j * 0.02, { up: 1 })); }
    runner(wetStems, path, 0.008, 0, { age: 0.6 });
  }
  put([P.pennywort(r, { h: 0.12, R: 0.17 }), P.pennywort(r, { h: 0.2, R: 0.16 }), P.pennywort(r, { h: 0.38, R: 0.16 })], hydroMat, afloat, { where: 'both', dew: 2 });
  put([P.pennywort(r, { h: 0.55 }), P.pennywort(r, { h: 0.75, R: 0.19 }), P.pennywort(r, { h: 0.4, R: 0.15 }), P.pennywort(r, { h: 0.95, R: 0.18 }), P.pennywort(r, { h: 0.3, R: 0.13 })], hydroMat, penny, { dew: 2.5, foot: 0.1 });
  for (const q of penny) if (r() < 0.4) world.occ.splat(q.p[0], q.p[1] + 0.35, q.p[2], 0.3, 0.12, [0.1, 0.24, 0.05]);

  const buceMat = plantMaterial({ name: 'buce', size: [0.075, 0.4], bite: 0.12, burn: 0.3, wavy: 0.6, move: { lean: 0.1, nod: 0.008, turn: 0.006, give: 12, most: 0.3 }, wax: 0.1, gain: 0.5, dark: 0x293d22, mid: 0x3b552e, light: 0x577039, young: 0x7a6a3c, old: 0x4a4a22, back: 0x6a7f58, stem: 0x6b4a38, trans: 0.3, rough: 0.52, gloss: 0.4, vein: 'pinnate', veinN: 8, veinAmt: 0.22, relief: 0.3, parts: { 2: 0xd9c9c0, 3: 0xe6d9a0 }, wetScale: 7 });
  const buce = [P.rosette(r, { leaves: 13, petiole: 0.2, len: 0.42, w: 0.072, ruf: 0.2, rufN: 3, ny: 12, nx: 4, flower: 1 }), P.rosette(r, { leaves: 11, petiole: 0.17, len: 0.36, w: 0.085, ruf: 0.18, ny: 11, nx: 4, prof: 'ovate' })];
  put(buce, buceMat, [
    ...[[-9.2, 7, 0.4], [-8.9, 6.9, 0.65], [-8.7, 7, 0.2], [-6.3, 7.3, -0.8], [-6.0, 7.2, -0.6], [-5.8, 7.2, -1.0], [-4.3, 7, -3.0]].map((q) => item(spot(...q, ['R'], 0.1), 0.75 + r() * 0.65, { up: 0.45 })),
    ...[[-7.9, -0.55], [-6.6, -1.35], [-10.8, 0.45]].map(([x, z]) => item(land(x, z), 0.8 + r() * 0.4, { up: 0.6 })),
  ], { dew: 9, occ: { h: 0.12, r: 0.35, a: 0.2, c: [0.03, 0.07, 0.03] } });

  const begoniaMat = plantMaterial({ name: 'begonia', size: [0.24, 0.72], bite: 0.25, burn: 0.2, wavy: 0.7, clear: 0.16, move: { lean: 0.2, nod: 0.034, turn: 0.026, give: 8, most: 0.5 }, wax: 0.12, gain: 0.66, dark: 0x23402a, mid: 0x34583a, light: 0x4d7448, young: 0x8a5a48, old: 0x6a5a2c, back: 0x8a3236, backMix: 0.1, stem: 0x9a4a3c, trans: 0.6, rough: 0.46, gloss: 0.5, vein: 'pinnate', veinN: 5, veinSlant: 1.1, veinTint: 0x2a3c22, veinAmt: 0.6, relief: 0.8,
    paint: (col, c) => { const band = smoothstep(0.22, 0.42, c.au.add(c.n1.mul(0.16))).mul(smoothstep(0.86, 0.6, c.au.add(c.n1.mul(0.1)))); return mix(mix(col, color(0x86a186), band.mul(0.45)), color(0x7a3034), smoothstep(0.9, 1, c.au).mul(0.6)); } });
  put([P.rosette(r, { leaves: 9, petiole: 0.55, len: 0.72, w: 0.24, prof: 'heart', asym: 0.68, ruf: 0.14, rufN: 3, fold: 0.26, back: 0.16, rise: 1.3, stem: 0.017, droop: 0.9, nx: 6, ny: 16, drip: 0.35, roll: 0.06})], begoniaMat,
    [[-8.0, -1.0, 0.95], [-9.75, -0.05, 0.6]].map(([x, z, s]) => item(land(x, z), s, { up: 0.75 })), { dew: 16, occ: { h: 0.5, r: 0.6, a: 0.25, c: [0.05, 0.07, 0.04] } });

  // The leading plant of the bank: a few large heart-shaped leaves above everything else.
  const leadMat = plantMaterial({ name: 'anthurium', size: [0.36, 1], bite: 0.4, burn: 0.35, wavy: 0.35, solid: 0.7, clear: 0.12, move: { lean: 0.14, nod: 0.06, turn: 0.045, give: 4, most: 0.5 }, dark: 0x1c3a1c, mid: 0x2b5226, light: 0x3f6b30, young: 0x8a9a4a, old: 0x7a7034, back: 0x6f9458, stem: 0x6f8a48, trans: 0.62, rough: 0.5, gloss: 0.4, wax: 0.05, quilt: 0.8, ribW: 0.03, veinW: 0.05, vein: 'pinnate', veinN: 8, veinSlant: 1.3, veinTint: 0x86a562, veinAmt: 0.5, relief: 1.3, mottle: 3 });
  const lead = (o) => P.rosette(r, { leaves: 7, petiole: 0.85, len: 1.12, w: 0.37, prof: 'cordate', lobe: 0.8, nx: 8, ny: 22, rise: 1.5, droop: 0.95, back: 0.14, fold: 0.24, dish: 0.12, ruf: 0.1, rufN: 3, stem: 0.022, flex: 0.06, drip: 0.5, roll: 0.1, ...o });
  put([lead(), lead({ leaves: 5, len: 0.9, w: 0.3 })], leadMat, [[-10.75, -0.45, 1.2], [-5.9, -2.2, 0.85], [-11.35, -1.75, 0.8]].map(([x, z, s]) => item(land(x, z), s, { up: 0.85 })), { dew: 20, occ: { h: 0.6, r: 0.8, a: 0.22, c: GREEN } });

  const selMat = plantMaterial({ name: 'selaginella', clear: 0.2, move: { lean: 0.12, give: 5, most: 0.4 }, dark: 0x2f6440, mid: 0x3f8048, light: 0x64a052, young: 0xa4c878, old: 0x7a7a34, back: 0x7fa878, backMix: 0.4, stem: 0x7a5a3a, trans: 0.55, rough: 0.42, wetScale: 4,
    mask: (c) => c.au.lessThan(mix(float(0.25), abs(fract(c.v.mul(3.5)).sub(0.5)), calm(c.v.mul(3.5))).mul(-1.5).add(1.05)), paint: (col, c) => col.mul(smoothstep(0, 0.5, c.au).mul(0.45).add(0.65)) });
  const sel = [];
  for (const [x, z, n] of [[-9.6, -1.5, 5], [-5.3, -3.2, 3]]) for (let k = 0; k < n; k++) sel.push(item(land(x + (r() + r() - 1) * 0.55, z + (r() + r() - 1) * 0.4), 0.8 + r() * 0.7, { up: 0.5 }));
  put([M.selaginella(r, { sprays: few(7) }), M.selaginella(r, { sprays: few(5) })], selMat, sel, { dew: 5, occ: { h: 0.2, r: 0.4, a: 0.15, c: [0.05, 0.14, 0.06] } });

  // ---- Epiphytes on wood ----
  const orchidMat = plantMaterial({ name: 'restrepia', size: [0.11, 0.5], burn: 0.15, wavy: 0.3, solid: 0.7, move: { lean: 0.03, give: 3, most: 0.15 }, wax: 0.18, gain: 0.66, dark: 0x35592c, mid: 0x426a31, light: 0x55793b, young: 0x7f9654, old: 0x8a8038, back: 0x7a5560, stem: 0x8a9a5a, trans: 0.3, rough: 0.44, gloss: 0.6, vein: 'pinnate', veinN: 1, veinAmt: 0.25,
    parts: { 2: (c) => mix(color(0xd9a648), color(0x6e1626), smoothstep(0.35, 0.6, abs(sin(c.u.mul(9))).mul(0.75).add(c.n1.mul(0.4)))), 3: 0x8a2234, 4: (c) => mix(color(0x8a9a5a), color(0xcfc3a0), smoothstep(0.35, 0.6, fract(c.v.mul(3)))) } });
  put([P.restrepia(r), P.restrepia(r, { stems: 8, flowers: 2 })], orchidMat, [
    [[-4.9, 8.9, -1.5], 0.55, ['W1']], [[-6.6, 9.5, -2.0], 0.62, ['W1']], [[1.3, 8.4, -1.9], 0.5, ['W3']], [[2.1, 9.7, -2.3], 0.45, ['W3']], [[-3.7, 8.1, -1.3], 0.46, ['W1']],
  ].map(([q, s, ids]) => item(spot(...q, ids, 0.3), s, { up: 0.6 })), { dew: 8, occ: { h: 0.3, r: 0.3, a: 0.12, c: GREEN } });
  const masMat = plantMaterial({ name: 'masdevallia', size: [0.034, 0.35], burn: 0.15, wavy: 0.2, move: { lean: 0.1, give: 10, most: 0.2 }, dark: 0x355c2c, mid: 0x47713a, light: 0x628a48, young: 0x8fae62, old: 0x857a3c, back: 0x6f8f56, stem: 0x7f8f4e, trans: 0.6, rough: 0.38, vein: 'pinnate', veinN: 1, veinAmt: 0.2, sat: 1.05,
    parts: { 2: (c) => mix(mix(color(0xd8d2c0), color(0xc8622a), smoothstep(0.35, 0.4, fract(c.S.z))), color(0x9a2f55), smoothstep(0.68, 0.72, fract(c.S.z))).mul(smoothstep(0, 0.35, c.v).mul(0.45).add(0.6)), 3: 0xd9b84c } });
  put([P.masdevallia(r), P.masdevallia(r, { leaves: 10, flowers: 3 }), P.masdevallia(r, { leaves: 15, flowers: 6, size: 0.6 })], masMat,
    [[-5.6, 9.2, -1.6], [-3.1, 7.6, -1.2], [-4.2, 8.4, -1.2], [-8.0, 10.2, -1.8], [-7.2, 9.5, -1.6], [0.5, 7.7, -1.4], [1.7, 9.0, -2.0], [2.4, 10.4, -2.4], [-9.6, 9.6, -2.1], [-7.0, 7.4, -1.2], [10.0, 7.2, -3.0]].map((q) => item(spot(...q, ['W', 'R'], 0.15), 0.5 + r() * 0.3, { up: 0.55 })), { dew: 9, occ: { h: 0.2, r: 0.3, a: 0.1, c: GREEN } });
  const bromMat = plantMaterial({ name: 'neoregelia', size: [0.085, 0.85], bite: 0.08, burn: 0.4, wavy: 0.15, solid: 0.9, move: { lean: 0.1, give: 20, most: 0.1 }, wax: 0.7, pool: true, sat: 0.95, dark: 0x4a6a2e, mid: 0x5e7a35, light: 0x7d9a4a, young: 0x9aa850, old: 0x7a6a34, back: 0x94a078, stem: 0x6a5a34, trans: 0.7, rough: 0.2, vein: 'parallel', veinN: 11, veinAmt: 0.12, mottle: 14,
    paint: (col, c) => mix(col, mix(color(0x8e1f2a), color(0xb5323a), c.n1), smoothstep(0.12, 0.75, c.v.mul(0.55).add(c.B.z.mul(0.5)).add(c.n1.mul(0.35)).sub(0.12)).mul(0.88)), parts: { 4: 0x10140c } });
  put([P.bromeliad(r), P.bromeliad(r, { leaves: 13, len: 0.72 })], bromMat, [[[-7.6, 10.0, -2.5], 1.05], [[-7.0, 9.7, -2.1], 0.72], [[-8.2, 10.3, -2.4], 0.6], [[-4.9, 8.8, -2.3], 0.42], [[-4.5, 8.5, -1.9], 0.3], [[1.6, 8.9, -2.3], 0.5], [[1.3, 8.5, -2.2], 0.34], [[-9.9, 9.9, -2.4], 0.5], [[2.7, 10.7, -2.7], 0.4], [[-10.6, 10, -3.6], 0.55]].map(([q, s]) => item(spot(...q, ['W', 'R6'], 0.2), s, { up: 0.6 })), { dew: 22, occ: { h: 0.3, r: 0.5, a: 0.3, c: [0.16, 0.05, 0.04] } });
  const airMat = plantMaterial({ name: 'tillandsia', move: { lean: 0.2, give: 15, most: 0.12 }, gain: 0.55, dark: 0x6f8068, mid: 0x8a9a84, light: 0xa9b5a0, young: 0xb9a090, old: 0x8a7a5a, back: 0xa4b09c, stem: 0x6a5a44, trans: 0.2, rough: 0.75, specular: 0.4, parts: { 2: 0x5a3a86, 3: 0xd8b84a },
    paint: (col, c) => mix(col, color(0xb8504a), smoothstep(0.55, 1, c.B.z).mul(smoothstep(1, 0.3, c.v)).mul(0.65)) });
  put([P.airPlant(r), P.airPlant(r, { leaves: 26, len: 0.75, flower: 0 })], airMat, [[[2.35, 10.2, -2.4], 1.0], [[2.6, 10.6, -2.5], 0.7], [[-7.9, 10.6, -1.3], 0.85], [[-9.2, 11.5, -2.5], 0.8], [[0.9, 7.9, -1.6], 0.7]].map(([q, s]) => item(spot(...q, ['W2', 'W3'], -0.2), s, { up: 0.35 })), { dew: 2, occ: { h: 0.15, r: 0.3, a: 0.12, c: [0.2, 0.22, 0.18] } });

  // Beards and vines under limb and crown. They fall in curtains with gaps between, and stop above the water.
  // Three lengths of geometry keep the leaves the same size on short and long strands.
  const lens = [0.75, 1.4, 2.3], hang = [], silver = [], lines = [];
  const hUsed = new Near(0.4);
  for (const q of cand) {
    const id = q.id; if (id !== 'W3' && !id.startsWith('W2') && !(id === 'W1' && q.p[0] < -5)) continue;
    const room = q.p[1] - (ground.isLand(q.p[0], q.p[2]) ? ground.land(q.p[0], q.p[2]) + 0.5 : WATER_Y + 0.12); if (room < 0.45 || q.n[1] > 0.12) continue;
    const c = fbm3(q.p[0] * 1.1, q.p[1] * 0.7 + 30, q.p[2] * 1.1, 3), over = id === 'W3', free = { p: add(q.p, q.n, 0.01), n: UP };
    if (c < (over ? -0.16 : -0.02) || !hUsed.free(q.p, over ? 0.06 : 0.09)) continue;
    const long = Math.min(room, (over ? 0.7 : 0.45) + r() ** 1.6 * (over ? 2.4 : 1.5));
    if (q.p[1] > 8.3 && c > 0.1 && silver.length < 50 * D) silver.push([free, long]);
    else if (lines.length < 22 && room > 1.1 && q.p[1] < 10.2 && r() < 0.22) lines.push([q, room]);
    else if (hang.length < 135 * D) hang.push([free, long]);
    else continue;
    hUsed.add({ p: q.p });
  }
  const beardMat = plantMaterial({ name: 'beard', move: { swing: true, give: 1.2, most: 1 }, thin: true, dark: 0x36481c, mid: 0x55692c, light: 0x7a8c46, young: 0x9aa85c, old: 0x6e6030, back: 0x71863a, backMix: 0.8, trans: 0.6, rough: 0.5 });
  const greyMat = plantMaterial({ name: 'usneoides', move: { swing: true, give: 1.2, most: 1 }, thin: true, dark: 0x66755f, mid: 0x86937c, light: 0xabb59c, young: 0xb5bf9a, old: 0x7a7460, back: 0x86937c, backMix: 0.8, trans: 0.45, rough: 0.8, gloss: 0.4 });
  lens.forEach((len, i) => {
    const of = (list) => list.filter(([, l]) => (l < 1 ? 0 : l < 1.8 ? 1 : 2) === i).map(([q, l]) => item(q, (l / len) * 0.95, { up: 1, seed: [r(), r(), ramp(0.3, 2.4, l), (l / len) * 0.95] }));
    put([3, 4, 5].map((threads) => M.strand(r, { len, threads: threads - (i > 1) })), beardMat, of(hang), { dew: 2, shadow: false });
    put([5, 8].map((threads) => M.usnea(r, { len, threads: threads - i })), greyMat, of(silver), { shadow: false, dew: 2, foot: 0, occ: { h: -0.4, r: 0.3, a: 0.04, c: [0.2, 0.22, 0.18] } });
  });

  // ---- Creeping fig over roots, crown and the rear rock ----
  const figs = [], fUsed = new Near(0.3);
  const figSource = [[-10, 7.2, -0.9], [-9.9, 7.6, -1.6], [-7, 7.1, -1.1], [-7.3, 7.8, -1.6], [-10.6, 8, -3.3], [-9.8, 8, -3.2], [-11.4, 8.2, -3.6], [-9.2, 9, -2], [-8, 8.4, -1.6]];
  const figOk = (o) => o.t < 0.1 && (o.id.startsWith('W2') || o.id === 'R6' || (o.id === 'W1' && o.p[0] < -6.6)) && o.p[1] < 10.9;
  for (const s of figSource) for (let k = 0; k < 2.4 * D; k++) {
    const q = spot(s[0] + (r() - 0.5) * 0.7, s[1] + r() * 0.5, s[2] + (r() - 0.5) * 0.7, ['W2', 'R6', 'W1'], -1);
    const path = creep(q, [(r() - 0.5) * 1.6, 1, (r() - 0.5) * 1.6], 12 + r() * 14, 0.115, { climb: 0.35, turn: 0.7, ok: figOk, used: fUsed });
    if (path.length < 4) continue;
    runner(stems, onBark(path), 0.0075, 0.007, { age: 0.3 });
    path.forEach((o, i) => {
      if (!i) return;
      const d = norm(add(o.p, path[i - 1].p, -1)), side = cross(o.n, d), tip = i / path.length;
      for (const e of r() < 0.75 ? [i % 2 ? 1 : -1] : [1, -1]) figs.push(item({ p: add(o.p, o.n, 0.018 + Math.max(0, o.t)), n: o.n }, (0.85 + r() * 0.5) * (1 - tip * 0.45), { up: 0.06, face: norm(add(add(d, side, e * (0.9 + r() * 0.6)), [r() - 0.5, 0, r() - 0.5], 0.3)), seed: [r(), tip > 0.85 ? 1 : r() * 0.6, r(), 0.8] }));
    });
  }
  const figMat = plantMaterial({ name: 'fig', size: [0.07, 0.19], bite: 0.1, wavy: 0.5, clear: 0.18, move: { nod: 0.012, turn: 0.012, vine: true, give: 40, most: 0.25 }, dark: 0x33582a, mid: 0x466f2f, light: 0x5c8a3a, young: 0xa8694a, old: 0x8a7a3a, back: 0x86a56a, stem: 0x6a4a30, trans: 0.7, rough: 0.4, vein: 'pinnate', veinN: 5, veinTint: 0x86a35a, veinAmt: 0.18, relief: 0.35 });
  // Hanging vines: a stem that sags away from the limb, small leaves in two ranks, thinning towards the tip.
  for (const [q, room] of lines) {
    const L = room * (0.55 + r() * 0.43), sp = spine(q.p, norm(add([q.n[0] * 0.4, q.n[1] * 0.4, q.n[2] * 0.4], [(r() - 0.5) * 0.5, -0.8, (r() - 0.5) * 0.5])), [0.3, 0.2, 1], L, Math.max(8, Math.round(L / 0.085)), { droop: 5, wob: 0.24, r }); wander(sp, r, 0.04 + 0.05 * L);
    const ph = r(), from = stems.count, sag = (t) => 1.1 * L * t * t; // the stem swings as one pendulum and takes its leaves along
    tube(stems, sp, 0.007, 0.004, { sides: 4, age: 0.6, part: 0, rnd: ph });
    for (let k = from; k < stems.count; k++) stems.a[k * 4 + 2] = sag(stems.a[k * 4 + 1]);
    sp.forEach((f, i) => { if (i > 1 && r() < 0.86) figs.push(item({ p: f.p, n: norm([r() - 0.5, 1, r() - 0.5]) }, (0.75 - 0.4 * f.t) * (0.7 + r() * 0.5), { up: 0, face: norm([Math.cos(i * 2.6 + f.p[0] * 9), -0.55 - r() * 0.4, Math.sin(i * 2.6 + f.p[0] * 9)]), hang: sag(f.t), seed: [ph, f.t > 0.85 ? 1 : r() * 0.6, r(), 0.8] })); });
  }
  // ---- Second composition: the rear and left edge, seen through the back and the side pane ----
  const veil = [], hearts = [], tassels = [], faceRoots = new Geo(); faceRoots.thin = true;
  const over = (P, a, inn = 0.12) => { const y = P.top(a), p = P.at(a, y, inn); return { p: [p[0], ground.land(p[0], p[2]) - 0.02, p[2]], n: norm(add(UP, P.n, 0.55)), id: 'land', t: 0 }; };
  const outFace = (P, turn = 0) => { const c = Math.cos(turn), k = Math.sin(turn), o = [P.n[0] * c + P.side[0] * k, 0, P.n[2] * c + P.side[2] * k]; return [-o[2], 0, o[0]]; }; // turns the plant's +x out of the bank
  /** Hangs a path down the soil face from the rim. */
  const fall = (P, a, y0, len, h, { wander = 0.35, out = 0.004, lean = 0 } = {}) => {
    const path = []; let y = y0, v = lean; const ph = r() * 9;
    for (let l = 0; l < len && y > 0.6; l += h) {
      path.push({ p: face(P, a, y, out), n: P.n, t: 0, a, y });
      v = v * 0.86 + (r() - 0.5) * wander + Math.sin(l * 1.7 + ph) * 0.05 - v * 0.05; const k = Math.hypot(1, v);
      a = Math.max(P.lo, Math.min(P.hi, a + (v / k) * h)); y -= h / k;
    }
    return path;
  };
  for (const P of panes) {
    const L = P.hi - P.lo, back = P.axis === 0;
    // Ferns lean over the edge in three groups of unequal weight, not in a row.
    for (const [f, s] of back ? [[0.04, 1], [0.1, 0.75], [0.17, 1.15], [0.46, 0.8], [0.52, 1.1], [0.83, 0.7], [0.9, 0.9]] : [[0.12, 0.85], [0.42, 1.1], [0.5, 0.75], [0.86, 0.6]]) veil.push(item(over(P, P.lo + f * L), s, { up: 0.6, face: outFace(P, (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.5)) }));
    // Creepers: many short, a few that run far down. They start near the ferns.
    const n = Math.round((back ? 34 : 20) * D);
    for (let k = 0; k < n; k++) {
      const a = P.lo + L * Math.min(1, Math.max(0, [0.1, 0.5, 0.88][k % 3] + (r() + r() - 1) * 0.24)), leader = k % 4 === 0, y0 = P.top(a) + 0.04, len = leader ? 1.4 + r() ** 1.5 * 2.6 : 0.6 + r() * 1.5, h = leader ? 0.13 : 0.075;
      const path = fall(P, a, y0, Math.min(len, y0 - 5.4), h, { lean: (r() - 0.5) * 0.8 }); if (path.length < 4) continue;
      runner(stems, path, leader ? 0.012 : 0.0065, 0, { age: 0.5 });
      path.forEach((o, i) => {
        if (!i || r() < 0.1) return;
        const e = i % 2 ? 1 : -1, tip = i / path.length, dir = norm(add(add([0, -1, 0], P.side, e * (0.75 + r() * 0.7)), P.n, 0.25)), q = { p: add(o.p, P.n, 0.004), n: norm(add(P.n, UP, 0.5)) };
        (leader ? hearts : figs).push(item(q, (leader ? 0.95 : 0.95 + r() * 0.5) * (1 - tip * 0.55) * (0.75 + r() * 0.4), { up: 0, face: dir, seed: [r(), tip > 0.88 ? 1 : r() * 0.6, r(), 0.8] }));
      });
    }
    // Hanging moss between the ferns.
    for (let k = 0; k < (back ? 40 : 22) * D; k++) { const a = P.lo + r() * L; if (fbm3(a * 0.9, 77, P.half, 2) > -0.05) tassels.push([{ p: face(P, a, P.top(a) - 0.02 - r() * 0.25, 0.01), n: UP }, 0.4 + r() * 0.9]); }
    // Roots that found the glass: they taper, fork and thin out towards the wet foot of the bank.
    const root = (a, y, len, rad, depth, lean) => {
      const path = fall(P, a, y, len, 0.1, { wander: 0.5, out: 0.003, lean }); if (path.length < 3) return;
      tube(faceRoots, path.map((o, i) => { const b = path[Math.min(path.length - 1, i + 1)], c = path[Math.max(0, i - 1)], d = norm(add(b.p, c.p, -1)), sd = norm(cross(d, o.n)); return { p: o.p, d, s: sd, u: cross(sd, d), t: i / (path.length - 1) }; }), rad, rad * 0.22, { sides: 4, part: 3, rnd: r(), step: depth ? 2 : 1 });
      if (depth > 1) return;
      for (let i = 4; i < path.length - 3; i++) if (r() < (depth ? 0.12 : 0.24)) root(path[i].a, path[i].y, len * (1 - i / path.length) * (0.3 + r() * 0.6), rad * 0.5 * (1 - (i / path.length) * 0.5), depth + 1, (r() < 0.5 ? -1 : 1) * (0.7 + r()));
    };
    for (const [f, len, rad] of back ? [[0.07, 4.2, 0.024], [0.2, 3, 0.018], [0.44, 2.6, 0.017], [0.56, 3.8, 0.022], [0.9, 2.4, 0.017]] : [[0.1, 3.6, 0.021], [0.46, 3, 0.02], [0.85, 2.2, 0.015]]) { const a = P.lo + f * L + (r() - 0.5) * 0.3; root(a, P.top(a) - 0.05, len, rad, 0, (r() - 0.5) * 0.8); }
  }
  put([P.fern(r, { fronds: few(10), len: 1.9, pairs: 26, width: 0.34, pinW: 0.03, droop: 3.1, rise: 1.15, soft: 1, ny: 2, croziers: 1, sweep: 2.7 }), P.fern(r, { fronds: few(8), len: 1.6, pairs: 24, width: 0.3, pinW: 0.028, droop: 3.4, rise: 1.0, soft: 1, ny: 2, croziers: 1, sweep: 2.4 })], bigFern, veil, { where: 'both', dew: 8, occ: { h: 0, r: 0.7, a: 0.08, c: GREEN } });
  const heartMat = plantMaterial({ name: 'philodendron', size: [0.135, 0.36], bite: 0.16, burn: 0.15, wavy: 0.3, clear: 0.14, move: { nod: 0.03, turn: 0.022, give: 25, most: 0.35 }, wax: 0.5, dark: 0x2a4f28, mid: 0x3b6b30, light: 0x568a3c, young: 0xa0a850, old: 0x9a8a3a, back: 0x7fa45c, stem: 0x6a7a3c, trans: 0.7, rough: 0.36, vein: 'pinnate', veinN: 5, veinTint: 0x9ab872, veinAmt: 0.3, relief: 0.7 });
  put([P.heartLeaf(r), P.heartLeaf(r), P.heartLeaf(r)], heartMat, hearts, { where: 'both', dew: 1 });
  put([M.strand(r, { len: 0.75, threads: 3 }), M.strand(r, { len: 0.75, threads: 4 })], beardMat, tassels.map(([q, l]) => item(q, l / 0.75, { up: 1, seed: [r(), r(), ramp(0.3, 2.4, l), l / 0.75] })), { shadow: false });
  put([P.figLeaf(r), P.figLeaf(r), P.figLeaf(r)], figMat, figs, { where: 'both', dew: 0.5 });
  // Shingle climbers pressed flat on bare bark of the trunk and limb.
  const tiles = [], sUsed = new Near(0.3);
  for (const [x, y, z, id, n] of [[-6.4, 7.7, -1.2, 'W1', 5], [-5.2, 7.3, -1, 'W1', 4], [-7.6, 8.2, -1.4, 'W1', 4], [-4.0, 7.2, -0.8, 'W1', 0], [0.2, 6.9, -1, 'W3', 4], [1.2, 8.2, -1.6, 'W3', 3], [-8.4, 9.6, -2, 'W2', 4], [-9.6, 9.2, -2.2, 'W2', 3]]) for (let k = 0; k < n; k++) {
    const q = spot(x + (r() - 0.5) * 0.9, y + (r() - 0.5) * 0.4, z, [id], -0.9), path = creep({ ...q }, [(r() - 0.5) * 1.4, 1, 0.1], 9 + r() * 14, 0.088, { climb: 0.5, turn: 0.35, ok: (o) => o.id.startsWith(id) && o.t < 0.03 && o.p[1] > 6.9, used: sUsed });
    if (path.length < 5) continue; // two or three leaves alone look like coins on the bark
    runner(stems, onBark(path), 0.0065, 0.006, { age: 0.3 });
    path.forEach((o, i) => {
      if (!i) return;
      const d = norm(add(o.p, path[i - 1].p, -1)), side = cross(o.n, d), e = i % 2 ? 1 : -1, tip = i / path.length;
      tiles.push(item({ p: add(add(o.p, o.n, clear(o.p, o.n, 0.05) * 0.7 + 0.014 + (i % 3) * 0.003), side, e * 0.03), n: o.n }, (0.95 - tip * 0.45) * (0.85 + r() * 0.25), { up: 0, face: norm(add(d, side, e * 0.85)), seed: [r(), r() * 0.5, r(), 0.8] }));
    });
  }
  const tileMat = plantMaterial({ name: 'shingle', size: [0.076, 0.17], bite: 0.1, wavy: 0.4, dark: 0x2c4a2a, mid: 0x3d6236, light: 0x5a7f48, young: 0x9a7a4a, old: 0x6a6a34, back: 0x7f9a68, trans: 0.2, rough: 0.36, vein: 'pinnate', veinN: 5, veinTint: 0x9ab388, veinAmt: 0.5, relief: 0.3 });
  put([P.shingle(r), P.shingle(r)], tileMat, tiles, { dew: 0.4 });
  for (const q of figs) if (r() < 0.12) world.occ.splat(...q.p, 0.15, 0.15, GREEN);

  // ---- Islet ----
  const isl = (x, z, up = 0.1) => spot(x, 7.2, z, ['R10', 'R9', 'W5'], up);
  if (isl(10.4, -3.3)) {
    const acMat = plantMaterial({ name: 'acorus', size: [0.024, 1], burn: 0.4, wavy: 0, move: { lean: 0.4, give: 8, most: 0.6 }, dark: 0x33602a, mid: 0x487a34, light: 0x5f9440, young: 0x9ab45a, old: 0xa08850, back: 0x6f9a50, trans: 0.4, rough: 0.33, vein: 'parallel', veinN: 5, veinAmt: 0.2,
      paint: (col, c) => mix(mix(color(0xd5d3a8), col, smoothstep(0, 0.14, c.v)), color(0xa08850), smoothstep(0.93, 0.99, c.v.add(c.n1.mul(0.05)))) });
    // Shore plants: sweet flag and sedge root at the waterline and lean out until their tips touch the water.
    const shore = (x, z) => { const q = spot(x, 6.72, z, ['R'], -0.2); const o = norm([q.n[0] * 0.5, 0, q.n[2] + 0.6]); return { ...q, n: norm(add([0, 1, 0], o, 0.55)) }; };
    put([P.acorus(r, { fans: 3, h: 1.0 }), P.acorus(r, { fans: 4, h: 0.8 })], acMat, [[-11.4, 1.4, 0.95], [-10.9, 1.3, 0.7], [-9.7, 1.0, 0.8], [-8.7, 0.8, 0.6], [-6.9, -0.4, 0.7], [-5.5, -0.8, 0.6]].map(([x, z, s]) => item(shore(x, z), s, { up: 0.1 }))
      .concat([[-11.7, -0.3, 0.8], [-10.4, 0.25, 0.7]].map(([x, z, s]) => item(land(x, z), s, { up: 0.85 }))), { where: 'both', dew: 14, occ: { h: 0.4, r: 0.4, a: 0.12, c: GREEN } });
    const sedgeMat = plantMaterial({ name: 'sedge', move: { lean: 0.5, bob: 0.15, give: 8, most: 0.8 }, thin: true, dark: 0x3d5f2a, mid: 0x587c36, light: 0x7c9a4c, young: 0xa2b562, old: 0x9a8248, back: 0x7a9656, stem: 0x7f8a48, trans: 0.5, rough: 0.36, parts: { 2: 0x7a5a34 },
      paint: (col, c) => mix(col, color(0xa08850), smoothstep(0.86, 1, c.v.add(c.n1.mul(0.08)))) });
    put([P.sedge(r), P.sedge(r, { blades: 42, len: 1.0 })], sedgeMat, [item(isl(10.5, -3.4), 1, { up: 0.9 }), item(shore(-10.3, 1.2), 0.8, { up: 0.2 }), item(isl(11.3, -3.0), 0.6, { up: 0.7 }), item(shore(-7.9, 0.4), 0.7, { up: 0.2 }), item(land(-4.3, -3.2), 0.8, { up: 0.8 }), item(isl(9.7, -3.5), 0.7, { up: 0.6 })], { where: 'both', dew: 0, occ: { h: 0.6, r: 0.5, a: 0.08, c: GREEN } });
    put([spleen[1]], smallFern, [[9.75, -2.9, 0.7], [10.9, -2.7, 0.5], [11.4, -3.7, 0.6]].map(([x, z, s]) => item(isl(x, z), s, { up: 0.6 })), { dew: 10 });
    // A creeper that starts in the islet's moss and runs down into the water.
    const drip = [];
    for (const [x, z, dx] of [[10.2, -2.9, -0.6], [10.7, -2.7, 0.1], [9.8, -3.0, -1], [11.1, -2.8, 0.5], [10.4, -2.8, -0.2], [9.5, -3.1, -0.7]]) {
      const path = creep(isl(x, z), [dx, -0.4, 1], 14 + (drip.length % 3) * 5, 0.12, { climb: -0.7, turn: 0.3, ok: (o) => o.p[0] > 8 });
      const e = path[path.length - 1]; for (let k = 1; k < 7; k++) path.push({ p: add(e.p, [dx * 0.05 * k, -0.075 * k, 0.05 * k]), n: [0, 0.5, 0.86], t: 0 });
      runner(wetStems, path, 0.008, 0.02, { age: 0.6 });
      path.forEach((o, k) => { if (k) drip.push(item({ p: add(o.p, o.n, 0.03 + Math.max(0, o.t)), n: norm(add(o.n, UP, 0.5)) }, 0.6 + r() * 0.45, { up: 0, face: [Math.cos(k * 2.5), 0, Math.sin(k * 2.5) + 0.4] })); });
    }
    put([P.figLeaf(r)], figMat, drip, { where: 'both' });
    put([P.rosette(r, { leaves: 12, petiole: 0.6, len: 0.75, w: 0.17, ruf: 0.07, rufN: 2, ny: 13, prof: 'ovate', rise: 1.5, stem: 0.014 })], buceMat, [[10.15, -2.95, 0.42], [-8.3, 0.35, 0.7]].map(([x, z, s]) => item(x > 0 ? isl(x, z) : spot(x, 6.8, z, ['R'], 0), s, { up: 0.75 })), { where: 'both', dew: 14, occ: { h: 0.4, r: 0.6, a: 0.2, c: GREEN } });
  }

  // ---- Roots and stems that spill over the bank into the water ----
  const grad = (p) => { const e = 0.05, s = world.solid; return norm([s(p[0] + e, p[1], p[2]) - s(p[0] - e, p[1], p[2]), s(p[0], p[1] + e, p[2]) - s(p[0], p[1] - e, p[2]), s(p[0], p[1], p[2] + e) - s(p[0], p[1], p[2] - e)]); };
  const trail = [], roots = new Geo(); roots.thin = true;
  const poly = layout.land.poly.map((q) => [q[0] / 10, q[1] / 10]);
  for (let k = 0; k < 11; k++) { // leafy runners over the edge
    const i = 1 + ((r() * (poly.length - 2)) | 0), t = r(), x = poly[i][0] + (poly[i + 1][0] - poly[i][0]) * t, z = poly[i][1] + (poly[i + 1][1] - poly[i][1]) * t;
    if (!inTank([x, 0, z])) continue;
    const o = outward(x, z), end = 6.0 + r() * 0.45;
    let p = [x - o[0] * 0.1, ground.land(x - o[0] * 0.1, z - o[2] * 0.1) + 0.03, z - o[2] * 0.1], d = norm(add(o, [r() - 0.5, 0.15, r() - 0.5], 0.5));
    const path = [], h = 0.09, ph = r() * 9;
    for (let j = 0; j < 60 && p[1] > end && inTank(p); j++) {
      path.push({ p, n: UP });
      d = norm(add(add(d, [0, -1, 0], 0.13), [Math.sin(j * 0.7 + ph), 0, Math.cos(j * 0.53 + ph * 2)], 0.16));
      p = add(p, d, h);
      const s = world.solid(...p); if (s < 0.05) { const g = grad(p); p = add(p, g, Math.min(0.12, 0.05 - s)); d = norm(add(d, g, -dot(d, g) * 0.9)); }
    }
    if (path.length < 5) continue;
    for (const q of path) { const g = grad(q.p); q.n = Math.abs(g[1]) > 0.95 ? norm([g[0] + 0.3, g[1], g[2]]) : g; }
    runner(wetStems, path, 0.012, 0, { part: 1 });
    path.forEach((q, j) => { if (j > 2 && r() < 0.8) { const dd = norm(add(q.p, path[j - 1].p, -1)), sd = norm(cross(q.n, dd)); trail.push(item({ p: q.p, n: norm(add(q.n, UP, 0.8)) }, 0.85 + r() * 0.7, { up: 0.1, face: norm(add(add(dd, sd, j % 2 ? 1 : -1), [0, 0.3, 0])) })); } });
  }
  // Aerial roots leave the nodes of the plants on limb, log and bank, creep down the bark, then hang into the water and branch there.
  const pipe = (pts, r0, r1, step = 1) => tube(roots, pts.map((q, i) => { const d = norm(add(pts[Math.min(pts.length - 1, i + 1)].p, pts[Math.max(0, i - 1)].p, -1)), s = norm(cross(d, q.n)); return { p: q.p, d, s, u: cross(s, d), t: i / (pts.length - 1) }; }), r0, r1, { sides: r0 < 0.006 ? 3 : 5, part: 2, rnd: r(), step, knot: r0 < 0.006 ? 0 : 0.28 });
  const round = (pts) => pts.flatMap((q, i) => { const e = pts[i + 1]; return !e ? [q] : i ? [0.25, 0.75].map((t) => ({ p: mixv(q.p, e.p, t), n: norm(mixv(q.n, e.n, t)) })) : [q, { p: mixv(q.p, e.p, 0.75), n: q.n }]; });
  const dangle = (p, d, end, rad, level) => {
    const path = [], h = level ? 0.055 : 0.08, ph = r() * 9, sway = level ? 0.13 : 0.09;
    for (let j = 0; j < (level ? 6 + r() * 12 : 70) && p[1] > end && inTank(p); j++) {
      path.push({ p, n: [0.31, 0.2, 0.93] });
      d = norm(add(add(d, [0, -1, 0], level ? 0.16 : 0.24), [Math.sin(j * 0.6 + ph), 0, Math.cos(j * 0.47 + ph * 2)], sway)); p = add(p, d, h);
      const s = world.solid(...p); if (s < 0.04) { const g = grad(p); p = add(p, g, Math.min(0.1, 0.04 - s)); d = norm(add(d, g, -dot(d, g) * 0.9)); }
    }
    if (path.length > 3) for (let j = 2; j < path.length - 1; j++) if (level < 2 && path[j].p[1] < WATER_Y - 0.05 && r() < (level ? 0.16 : 0.42)) { const a = r() * 6.28; dangle(path[j].p, norm([Math.cos(a) * 0.8, -0.8, Math.sin(a) * 0.8]), end - 0.3, Math.max(0.003, rad * 0.32), level + 1); }
    if (path.length > 2 && level) pipe(path, rad, 0.0015);
    return path;
  };
  const rUsed = new Near(0.3);
  for (const [x, y, z, ids, dir, n] of [[1.2, 8.3, -1.7, ['W3'], [-0.4, -1, 0.5], 4], [0.5, 7.5, -1.4, ['W3'], [-0.3, -1, 0.6], 3], [-3.7, 7.7, -1.3, ['W1'], [0.4, -0.8, 1], 4], [-5.2, 8.7, -1.5, ['W1'], [0.3, -0.7, 1], 3], [-10.3, 7, -0.1, 'land', [0.2, -0.4, 1], 4], [-5.7, 7, -1.8, 'land', [0.3, -0.4, 1], 3], [10.3, 6.9, -3.0, ['R'], [-0.3, -0.6, 1], 3]]) for (let k = 0; k < n; k++) {
    const q = spot(x + (r() - 0.5) * 0.5, y + (r() - 0.5) * 0.3, z + (r() - 0.5) * 0.3, ids, -0.2); if (!q) continue;
    const crawl = creep(q, add(dir, [r() - 0.5, 0, r() - 0.5], 0.7), 18, 0.15, { climb: -0.8, turn: 0.25, used: rUsed, ok: (o) => o.p[1] < q.p[1] + 0.1 }), rad = 0.007 + r() ** 2 * 0.012;
    let pts = crawl.map((o) => ({ p: o.p, n: o.n })); if (pts.length > 2) pts = round(round(pts));
    pts = pts.map((o) => ({ p: add(o.p, o.n, clear(o.p, o.n) + rad * 0.2), n: o.n }));
    const e = pts[pts.length - 1], b = pts[Math.max(0, pts.length - 3)], go = norm(add(pts.length > 1 ? norm(add(e.p, b.p, -1)) : dir, e.n, 0.45));
    if (e.p[1] > WATER_Y + 1.1) continue; // never reached the water: no stray sticks on the bark
    pts.push(...dangle(add(e.p, go, 0.06), go, 4 + r() * 1.9, rad, 0));
    if (pts.length > 4) pipe(pts, rad, rad * 0.25);
  }
  put([P.figLeaf(r), P.figLeaf(r)], figMat, trail, { where: 'both', dew: 0 });
  const stemMat = plantMaterial({ name: 'stems', move: { stems: true }, thin: true, dark: 0x6b8a40, mid: 0x6b8a40, light: 0x6b8a40, young: 0x8aa050, stem: 0x6a5434, stemRough: 0.45, trans: 0, parts: { 2: (c) => color(0x4d4034).mul(c.n1.mul(0.7).add(0.5)), 3: (c) => color(0xa58a62).mul(c.n1.mul(0.6).add(0.65)) } }); // 2 aerial roots, 3 pale roots behind the glass
  // Merged meshes, cut by cell; seed.w 0: no scale of their own, only hanging vines and roots in the water move.
  const lay = (g, where, shadow = true) => {
    const po = g.attributes.position; for (let i = 0; i < po.count; i++) po.setXYZ(i, Math.max(-HALF.x + 0.012, Math.min(HALF.x - 0.012, po.getX(i))), po.getY(i), Math.max(-HALF.z + 0.012, Math.min(HALF.z - 0.012, po.getZ(i)))); // wild ends of vines
    world.place(new Mesh(stack(g, [[0.5, 0.2, 0.5, 0]]), stemMat), where, { mirror: false, shadow }); tris += g.index.count / 3; };
  if (stems.count) splitAt(stems.finish(null), WATER_Y + 0.06).forEach((g, i) => lay(g, i ? 'both' : 'dry'));
  if (wetStems.count) lay(wetStems.finish(0), 'both');
  lay(faceRoots.finish(0), 'both', false);
  if (roots.count) lay(roots.finish(0), 'both');

  // ---- Old upper branches ----
  // Beard lichen, a few tiny ferns and bromeliads. They sit where branches fork: there the bark points crowd.
  const high = hard.filter((q) => q.id[0] === 'W' && q.p[1] > 9.9), near = (q, d) => high.reduce((s, o) => s + (Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1], o.p[2] - q.p[2]) < d), 0);
  const forks = [], tufts = [], kUsed = new Near(0.5), bUsed = new Near(0.3);
  for (const q of high.map((q) => ({ ...q, k: near(q, 0.3) * (0.6 + 0.8 * r()) })).sort((a, b) => b.k - a.k)) if (forks.filter((o) => o.p[0] > -2 === q.p[0] > -2).length < 9 && q.n[1] > -0.1 && inTank(q.p) && kUsed.free(q.p, 0.55)) { kUsed.add({ p: q.p }); forks.push(q); }
  // Twigs have no proxy in world.hard, so lichen picks from the vertices of the drawn wood.
  const twigs = [], w4 = new Vector3();
  world.scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.material.name !== 'wood') return;
    const a = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) if (r() < 0.25 && w4.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).y > 9.9 && w4.y < 11.3) twigs.push([w4.x, w4.y, w4.z, r()]);
  });
  twigs.sort((a, b) => a[3] - b[3]);
  const count = [0, 0];
  for (const [x, y, z] of twigs) {
    const p = [x, y, z];
    const side = p[0] > -2 ? 1 : 0;
    if (count[side] >= 34 * D || !inTank(p) || fbm3(p[0] * 1.2, p[1] * 1.2, p[2] * 1.2 + 9, 2) < -0.1 || !bUsed.free(p, 0.2)) continue;
    count[side]++; bUsed.add({ p }); tufts.push(item({ p, n: UP }, 0.6 + r() ** 2 * 0.7, { up: 1 }));
  }
  put([P.beardLichen(r), P.beardLichen(r), P.beardLichen(r, { threads: 15 })], greyMat, tufts, { shadow: false });
  put([spleen[1]], smallFern, forks.filter((_, i) => i % 5 < 2).map((q) => item(q, 0.3 + r() * 0.2, { up: 0.45 })), { dew: 3 });
  put([P.bromeliad(r, { leaves: 11, len: 0.7 })], bromMat, forks.filter((_, i) => i % 5 === 2).map((q) => item(q, 0.3 + r() * 0.14, { up: 0.5 })), { dew: 4 });

  // ---- The moss body, last, because it closes around everything that stands in it ----
  const coat = await M.mossCoat(sources, depth, buried, Math.round(14000 * (0.4 + 0.6 * D)), species);
  { // The simplified mat cuts corners. Where a ridge of the bark comes through a triangle, its corners rise.
    const { position: p, normal: n, aA: a } = coat.attributes, ix = coat.index, up = new Float32Array(p.count), e1 = new Vector3(), e2 = new Vector3(), fn = new Vector3(), v = new Vector3(); let raised = 0;
    for (let i = 0; i < ix.count; i += 3) {
      const [A, B, C] = [0, 1, 2].map((k) => ix.getX(i + k)); if (a.getX(A) + a.getX(B) + a.getX(C) < 0.9) continue;
      ta.fromBufferAttribute(p, A); tb.fromBufferAttribute(p, B); tc.fromBufferAttribute(p, C); e1.subVectors(tb, ta); e2.subVectors(tc, ta); fn.crossVectors(e1, e2).normalize();
      const d11 = e1.dot(e1), d12 = e1.dot(e2), d22 = e2.dot(e2), det = d11 * d22 - d12 * d12; if (det < 1e-10) continue; let h = 0;
      barkIn(Math.min(ta.x, tb.x, tc.x) - 0.03, Math.min(ta.y, tb.y, tc.y) - 0.03, Math.min(ta.z, tb.z, tc.z) - 0.03, Math.max(ta.x, tb.x, tc.x) + 0.03, Math.max(ta.y, tb.y, tc.y) + 0.03, Math.max(ta.z, tb.z, tc.z) + 0.03, (x, y, z) => {
        v.set(x, y, z).sub(ta); const u = v.dot(fn); if (u < h || u > 0.16) return;
        const p1 = v.dot(e1), p2 = v.dot(e2), s = (d22 * p1 - d12 * p2) / det, t = (d11 * p2 - d12 * p1) / det; if (s >= 0 && t >= 0 && s + t <= 1) h = u;
      });
      if (h) { raised++; for (const k of [A, B, C]) up[k] = Math.max(up[k], (h + 0.01) * ramp(0.1, 0.5, a.getX(k))); }
    }
    for (let i = 0; i < p.count; i++) if (up[i]) p.setXYZ(i, p.getX(i) + n.getX(i) * up[i], p.getY(i) + n.getY(i) * up[i], p.getZ(i) + n.getZ(i) * up[i]);
    console.log(`emersed coat raised ${raised} of ${ix.count / 3}`);
  }
  { // contact shade in the moss around every foot
    const p = coat.attributes.position, a = coat.attributes.aA;
    for (let i = 0; i < p.count; i++) { const f = footAt([p.getX(i), p.getY(i), p.getZ(i)]); if (f > 0) a.setW(i, a.getW(i) * (1 - 0.75 * ramp(0, 0.8, f))); }
  }
  const shells = 5, coatMat = coatMaterial(world.renderer, shells);
  const coats = splitAt(coat, WATER_Y + 0.06).map((g, i) => [g, i ? 'both' : 'dry']);
  for (const [g, where] of coats) {
    world.place(new Mesh(stack(g, [[0, 0, 0, 0]]), coatMat), where, { mirror: false, shadow: false });
    // All shells near the camera, two of them far away: one alone would show dark gaps.
    world.place(new Mesh(stack(g, Array.from({ length: shells }, (_, k) => [(k + 1) / shells, 0, 0, 0]), [1, 3]), coatMat), where, { mirror: false, shadow: false });
  }
  // One full mesh of the mat casts the shadow and is never drawn itself. The coarse one would leave streaks on the moss.
  const caster = world.place(new Mesh(stack(coat, [[0, 0, 0, 0]]), coatMat), 'dry', { mirror: false }); caster.layers.set(LAYER.SHADOW); caster.name = 'moss shadow';
  tris += (coat.index.count / 3) * (shells + 1);
  const { points: turfAt, area: coatArea } = M.onCoat(coat, Math.round(3000 * D), r), grown = turfAt.filter((q) => q.t > 0.8 && q.p[1] > WATER_Y);
  // Hair-cap tufts in drifts break the outline; low turf fills between.
  const tall = [], low = [];
  for (const q of grown) { const k = q.kind + (r() - 0.5) * 0.12; if (k > 0.58) tall.push(q); else if (k > 0.4) low.push(q); }
  put([M.haircap(r, { tall: 0.08 }), M.haircap(r, { tall: 0.13 }), M.haircap(r, { tall: 0.19, stems: 8 }), M.haircap(r, { tall: 0.1, stems: 14, R: 0.1 })], mossMat, tall.map((q) => item(q, 0.75 + r() * 0.5, { up: 0.45, sink: 0.005 })), { dew: 0.35, shadow: false });
  put([M.turf(r), M.turf(r, { shoots: 28 }), M.turf(r, { shoots: 20, tall: 1.5 })], mossMat, low.filter((_, i) => i % 3).map((q) => item(q, 0.75 + r() * 0.55, { up: 0.1, sink: 0.005 })), { dew: 0.35, shadow: false });
  // Tips a few millimetres long all over the mat. They cost nine triangles, stay at every distance and roughen its outline.
  const spiky = turfAt.filter((q) => q.t > 0.45 && q.p[1] > WATER_Y).slice(0, Math.round(620 * D));
  put([M.tips(r), M.tips(r, { n: 8, tall: 0.055 }), M.tips(r, { n: 10, R: 0.06, tall: 0.085 })], mossMat, spiky.map((q) => item(q, 0.8 + r() * 0.5, { up: 0.25, sink: 0 })), { shadow: false });
  console.log(`emersed spiky ${spiky.length}, crowd ${JSON.stringify(crowd)}, glass ${JSON.stringify(glassy)}`);
  // Single shoots stand along the crests where the mat runs out.
  const rim = [], rimUsed = new Near(0.3);
  for (const q of coat.userData.rims) if (rim.length < 190 * D && q.p[1] > WATER_Y + 0.1 && r() < 0.5 && rimUsed.free(q.p, 0.075)) { rimUsed.add({ p: q.p }); rim.push(q); }
  put([M.turf(r, { shoots: 9, R: 0.05, tall: 1.2 }), M.turf(r, { shoots: 12, R: 0.065, tall: 0.9 })], mossMat, rim.map((q) => item(q, 0.7 + r() * 0.5, { up: 0.2, sink: 0.005 })), { shadow: false });
  console.log(`emersed rims: ${rim.length} of ${coat.userData.rims.length}, kept vertices ${coat.userData.kept}`);
  turfAt.forEach((q, i) => { if (i % 2) world.occ.splat(...q.p, 0.13, 0.22, GREEN); });

  // ---- Leaf litter ----
  const litMat = plantMaterial({ name: 'litter', size: [0.085, 0.42], bite: 0.6, wavy: 0.9, dark: 0x4a2f1c, mid: 0x6e4628, light: 0x94683a, young: 0x94683a, old: 0x3a2618, back: 0x8a6a48, stem: 0x4a3020, trans: 0.25, rough: 0.6, vein: 'pinnate', veinN: 7, veinTint: 0xa07a50, veinAmt: 0.35, relief: 0.6 });
  const lit = [], lUsed = new Near(0.5);
  for (const q of grown) { // on the surface of the moss itself, so none hovers
    if (lit.length >= 30) break;
    if (q.n[1] < 0.8 || q.p[1] < 7.0 || (!ground.isLand(q.p[0], q.p[2]) && r() < 0.6) || !lUsed.free(q.p, 0.32) || fbm3(q.p[0], 50, q.p[2], 2) < 0.05) continue;
    lUsed.add({ p: q.p }); lit.push(item({ p: q.p, n: norm(add(q.n, [r() - 0.5, 0, r() - 0.5], 0.15)) }, 0.5 + r() * 0.5, { up: 0, sink: 0.01 }));
  }
  put([0, 1, 2, 3].map(() => P.litterLeaf(r)), litMat, lit, { dew: 1 });
  // Sodden leaves stranded along the shore, dark and shiny.
  const sodden = plantMaterial({ name: 'wet litter', size: [0.085, 0.42], bite: 0.6, wavy: 0.9, dark: 0x24150c, mid: 0x3f2614, light: 0x5e3b1e, young: 0x5e3b1e, old: 0x1c110a, back: 0x4a3420, stem: 0x2a1a10, trans: 0.2, rough: 0.24, sheen: 0.6, vein: 'pinnate', veinN: 7, veinTint: 0x6a4a2a, veinAmt: 0.35, relief: 0.5 }), wetLit = [];
  for (const q of cand) {
    if (wetLit.length >= 26) break;
    if (q.id[0] !== 'R' || q.p[1] > 6.95 || q.n[1] < 0.35 || !lUsed.free(q.p, 0.2)) continue;
    lUsed.add({ p: q.p }); wetLit.push(item({ p: add(q.p, q.n, 0.03 + Math.max(0, q.t)), n: q.n }, 0.4 + r() * 0.5, { up: 0 }));
  }
  put([P.litterLeaf(r), P.litterLeaf(r)], sodden, wetLit, { where: 'both', dew: 2 });

  // ---- Water drops ----
  const nd = Math.min(drops.length, Math.round(1150 * D)), dm = [[], []], ds = [[], []];
  for (let i = 0; i < nd; i++) {
    const j = i + ((r() * (drops.length - i)) | 0); [drops[i], drops[j]] = [drops[j], drops[i]];
    const q = drops[i], bead = q.p[1] < 7.9 && q.n[1] > 0.55 && r() < 0.16, k = bead ? 1 : 0, R = bead ? 0.014 + 0.016 * r() : 0.0055 + 0.0095 * r() ** 2, n = norm(add(q.n, [r() - 0.5, r() - 0.5, r() - 0.5], 0.2)), x = norm(cross(n, [0.3, 0.2, 1])), z = cross(x, n);
    ds[k].push(q);
    dm[k].push(new Matrix4().makeBasis(vx.set(...x), vy.set(...n), vz.set(...z)).scale(new Vector3(R, R * (bead ? 0.58 : 0.72), R)).setPosition(...add(q.p, n, R * 0.35)));
  }
  let dropMat = null;
  if (nd) {
    // A drop is mostly a lens: dark towards the light, bright on the far rim, with a hard glint.
    const N = normalize(normalWorldGeometry), rim = smoothstep(-0.2, 0.9, dotN(N, U.keyDir)), eye = abs(dotN(N, normalize(cameraPosition.sub(positionWorld))));
    dropMat = tankMaterial({ name: 'dew', color: mix(vec3(0.02, 0.035, 0.012), vec3(0.42, 0.55, 0.3), rim.max(smoothstep(0.75, 0.2, eye).mul(0.35))), roughness: float(0.03), ...dropMotion(), translucency: vec3(0.2, 0.25, 0.15), specular: float(1) });
    [dome(7, 1), dome(9, 3)].forEach((g, k) => {
      g.userData.shortAt = 0.0045; // only near: further away a drop is a speck that costs as much as a leaf
      // fine dew, and standing beads on the leaves near the water
      if (!dm[k].length) return;
      const m = world.instances(g, dropMat, dm[k], ds[k].map((q) => q.seed));
      for (const [name, of, n] of [['iSway', 'sway', 4], ['iNod', 'nod', 4], ['iAxis', 'axis', 3]]) m.geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(ds[k].flatMap((q) => q[of])), n));
      world.place(m, 'dry', { mirror: false, shadow: false }).userData.small = true;
      tris += (g.index.count / 3) * dm[k].length;
    });
  }
  console.log(`emersed tips: ${falling(world, tips, feetAt, wetAt, dropMat)}`);
  console.log('emersed cost', JSON.stringify(Object.fromEntries(Object.entries(cost).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v / 1000)]))));
  const bark = hard.filter((q) => q.id[0] === 'W' && q.p[1] < 10.8 && q.p[0] < 8);
  console.log(`emersed: bark bare ${Math.round(bark.filter((q) => q.t < 0).length / bark.length * 100)}%, W1 top bare ${Math.round(bark.filter((q) => q.id === 'W1' && q.n[1] > 0.2 && q.t < 0).length / bark.filter((q) => q.id === 'W1' && q.n[1] > 0.2).length * 100)}%, tufts ${tall.length}+${low.length}, forks ${forks.length}, lichen ${count}, ${Math.round(tris / 1000)}k triangles, coat ${coat.index.count / 3} on ${coatArea.toFixed(1)}, moss ${cu.length}+${fe.length}+${dr.length}, grey ${silver.length}, vines ${lines.length}, shingles ${tiles.length}, afloat ${afloat.length}, fig ${figs.length}, pennywort ${penny.length}, strands ${hang.length}, drops ${nd}, surface points ${hard.length}+${soil.length}`);
}
