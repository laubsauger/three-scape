// Small things the scapes share: fallen leaves that really lie on each other, and hand-built little bodies.
import { litterOf } from '../life/litter.js';
import { BufferGeometry, BufferAttribute, Matrix4, Vector3, Quaternion, Color } from 'three/webgpu';
import * as T from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tankMaterial } from '../core/material.js';
import { stone } from '../scene/rocks.js';
import { rng, noise3 } from '../core/noise.js';

const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function mesh(pos, idx, uv, col) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3)); if (uv) g.setAttribute('uv', new BufferAttribute(Float32Array.from(uv), 2)); if (col) g.setAttribute('aC', new BufferAttribute(Float32Array.from(col), 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Tube along points with radii [ry, rz] per ring; colour is a function (s, angle) => [r, g, b]. */
export function tube(pts, seg, color) {
  const P = [], I = [], U = [], C = [], n = pts.length, t = new Vector3(), a = new Vector3(), b = new Vector3(), up = new Vector3();
  pts.forEach((p, i) => {
    const q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)]; t.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(); up.set(0, 1, 0); if (Math.abs(t.y) > 0.9) up.set(1, 0, 0);
    a.crossVectors(t, up).normalize(); b.crossVectors(a, t);
    for (let j = 0; j <= seg; j++) { const w = (j / seg) * 6.2832, c = Math.cos(w) * (p[4] ?? p[3]), s = Math.sin(w) * p[3]; P.push(p[0] + a.x * c + b.x * s, p[1] + a.y * c + b.y * s, p[2] + a.z * c + b.z * s); U.push(i / (n - 1), j / seg); C.push(...color(i / (n - 1), w)); if (i < n - 1 && j < seg) { const k = i * (seg + 1) + j; I.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); } }
  });
  return mesh(P, I, U, C);
}
export const ball = (x, y, z, rx, ry, rz, c, n = 8) => tube([...Array(n + 1)].map((_, i) => { const w = (i / n) * Math.PI, s = Math.max(1e-3, Math.sin(w)); return [x - Math.cos(w) * rx, y, z, s * ry, s * rz]; }), n + 2, () => c);
/** A flat fin or plate between two edges of points. */
export function sheet(A, B, color, n = 3) { const P = [], I = [], U = [], C = [], m = A.length; for (let i = 0; i < m; i++) for (let j = 0; j <= n; j++) { const t = j / n; P.push(...[0, 1, 2].map((k) => lerp(A[i][k], B[i][k], t))); U.push(i / (m - 1), t); C.push(...color(i / (m - 1), t)); if (i < m - 1 && j < n) { const k = i * (n + 1) + j; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } } return mesh(P, I, U, C); }
export const merge = (l) => mergeGeometries(l, false);
export const hex = (h) => { const c = new Color(h); return [c.r, c.g, c.b]; };
export const painted = (name, o = {}) => { const c = T.attribute('aC', 'vec3'), s = T.attribute('iSeed', 'vec4'), n = stone.face.sample(T.positionGeometry.xy.add(T.positionGeometry.zz.mul(0.7)).mul(o.grain ?? 0.8).add(s.xy)); return tankMaterial({ name, color: c.mul(n.x.sub(0.5).mul(o.mottle ?? 1.2).add(1).max(0.2)).mul(s.z.mul(0.3).add(0.85)), roughness: T.float(o.rough ?? 0.4), specular: T.float(o.spec ?? 0.5) }); };

// Leaf outlines: half width along the leaf, 0 at the stalk, 1 at the tip.
const SHAPE = {
  ovate: (u) => 0.27 * Math.sin(Math.PI * u ** 0.75) ** 0.85, broad: (u) => 0.3 * Math.sin(Math.PI * u ** 1.5) ** 0.7,
  oak: (u) => 0.27 * Math.sin(Math.PI * u ** 1.15) ** 0.75 * (0.8 + 0.28 * Math.sin(u * 25 - 1)), lance: (u) => 0.12 * Math.sin(Math.PI * u ** 0.8) ** 0.8,
};
export function deadLeaf(shape, r, { curl = 1, cup = 1, n = 14, m = 6 } = {}) {
  const P = [], I = [], U = [], w = SHAPE[shape], bend = curl * (0.4 + r() * 1.5) * (r() < 0.25 ? -0.6 : 1), cu = cup * (0.3 + r() * 1.1) * (r() < 0.3 ? -0.7 : 1), sk = (r() - 0.5) * 0.35, sd = r() * 90, roll = curl * r() * 1.3;
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = bend * (u - 0.45), x = Math.abs(bend) < 0.05 ? u - 0.45 : Math.sin(a) / bend, y0 = Math.abs(bend) < 0.05 ? 0 : (1 - Math.cos(a)) / bend, tipR = roll * ss(0.65, 1, u);
    for (let j = 0; j <= m; j++) { const v = (j / m) * 2 - 1, h = Math.max(0.006, w(Math.max(0, (u - 0.12) / 0.88))), e = Math.abs(v), ruf = (noise3(u * 5, v * 2, sd) - 0.5) * 0.1 * e; P.push(x - tipR * 0.12, y0 + cu * h * e * e * 0.9 + tipR * 0.16 + ruf, v * h * Math.cos(cu * 0.5 * e) + sk * (u - 0.4) ** 2); U.push(u, v * 0.5 + 0.5); if (i < n && j < m) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } }
  }
  let lo = 1e9; for (let i = 1; i < P.length; i += 3) lo = Math.min(lo, P[i]); for (let i = 1; i < P.length; i += 3) P[i] -= lo;
  return mesh(P, I, U);
}
export function litterMaterial(pal, name = 'fallen', moving = false, glow = 0.45) {
  const s = T.attribute('iSeed', 'vec4'), uv = T.varying(T.uv()), v = uv.y.sub(0.5).abs().mul(2), n1 = stone.face.sample(uv.mul(T.vec2(0.5, 0.3)).add(s.xy)).toVar(), n2 = stone.face.sample(uv.mul(T.vec2(1.9, 1.1)).add(s.zw)).toVar();
  const rib = T.smoothstep(0.09, 0.0, v), side = T.smoothstep(0.16, 0.0, T.fract(uv.x.mul(9).sub(v.mul(1.6))).sub(0.5).abs()).mul(T.smoothstep(0.05, 0.2, uv.x)), K = pal.map((h) => T.color(h));
  let c = T.mix(K[0], K[1], T.smoothstep(0.1, 0.5, s.x)); c = T.mix(c, K[2], T.smoothstep(0.55, 0.8, s.x)); c = T.mix(c, K[3], T.smoothstep(0.86, 0.97, s.x));
  c = c.mul(n1.x.sub(0.5).mul(2.2).add(1).max(0.25)).mul(T.mix(1, 0.35, T.smoothstep(0.56, 0.7, n2.x))).mul(rib.mul(0.6).add(side.mul(0.25)).add(0.85)).mul(s.y.mul(0.6).add(0.6));
  const N = T.normalize(T.normalWorldGeometry.add(T.vec3(n2.y.sub(0.5), 0, n2.z.sub(0.5)).mul(0.5)));
  // Eaten to a skeleton between the ribs, more on old leaves.
  const hole = n1.y.add(n2.y.mul(0.4)).greaterThan(T.mix(1.25, 0.86, s.w.pow(3))).and(rib.add(side).lessThan(0.4));
  const m = tankMaterial({ name, color: c, normal: N, roughness: T.float(0.5).add(n2.x.mul(0.3)), specular: T.float(0.4), translucency: c.mul(glow), mask: hole.not(), ...(moving && { prevWorld: T.positionWorld.add(T.attribute('iSlide', 'vec3')).add(T.cross(T.attribute('iTurn', 'vec3'), T.positionWorld)) }) });
  let twin; m.userData.moving = () => (twin ||= litterMaterial(pal, `${name} loose`, true, glow)); // for the ones that animals push about, see life/litter.js
  return m;
}
/** Lets leaves fall one by one. Each lies on what fell before it. density(x, z) 0..1, size(r) in units. */
export function fall(world, { count, density, size, variants, material, seed = 3, X = 11.7, Z = 4.35, lift = 0.02, where = 'wet', top = 1e9, tilt = 0.25, loose = true }) {
  const D = 0.08, NX = Math.ceil(24 / D), NZ = Math.ceil(9 / D), r = rng(seed), L0 = litterOf(world), b = L0.batch({ variants, material, where, seed: 60, loose: loose && where === 'wet' });
  const at = L0.at, q = new Quaternion(), q2 = new Quaternion(), n = new Vector3(), Y = new Vector3(0, 1, 0);
  let left = count;
  for (let t = 0; t < count * 40 && left > 0; t++) {
    const x = (r() * 2 - 1) * X, z = (r() * 2 - 1) * Z; if (r() > density(x, z, r)) continue;
    const L = size(r), yaw = r() * 6.283, c = Math.cos(yaw), s = Math.sin(yaw), W = L * 0.24, smp = []; let out = false;
    for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) { const u = (a / 2) * L * 0.45, v = b * W, px = x + u * c + v * s, pz = z - u * s + v * c; if (Math.abs(px) > 11.85 || Math.abs(pz) > 4.42) out = true; smp.push([u, v, at(px, pz), px, pz]); }
    if (out || world.solid(x, at(x, z) + 0.12, z) < 0.04) continue;
    let su = 0, sv = 0, uu = 0, vv = 0, m = 0; for (const p of smp) m += p[2] / smp.length; for (const p of smp) { su += p[0] * (p[2] - m); sv += p[1] * (p[2] - m); uu += p[0] ** 2; vv += p[1] ** 2; }
    const gu = cl(su / uu, -0.5, 0.5) + (r() - 0.5) * tilt, gv = cl(sv / vv, -0.5, 0.5) + (r() - 0.5) * tilt; let y = -1e9; for (const p of smp) y = Math.max(y, lerp(m, p[2], 0.7) - gu * p[0] - gv * p[1]); if (y > top) continue;
    // Plane slopes back to world axes: local u is (c, -s), local v is (s, c).
    const gx = gu * c + gv * s, gz = -gu * s + gv * c; q.setFromUnitVectors(Y, n.set(-gx, 1, -gz).normalize()).multiply(q2.setFromAxisAngle(Y, yaw));
    const f = { b, v: (r() * variants.length) | 0, p: new Vector3(x, y + lift, z), q: q.clone(), s: new Vector3(L, L * (0.7 + r() * 0.5), L * (0.85 + r() * 0.4)), w: W }, cells = [];
    for (let u = -L * 0.45; u <= L * 0.45; u += D * 0.9) { const w = W * Math.sqrt(1 - (u / (L * 0.5)) ** 2); for (let v = -w; v <= w; v += D * 0.9) { const px = x + u * c + v * s, pz = z - u * s + v * c; cells.push(cl(Math.round((pz + 4.5) / D), 0, NZ - 1) * NX + cl(Math.round((px + 12) / D), 0, NX - 1), y + gu * u + gv * v + 0.035 * L + 0.012); } }
    L0.put(f, cells);
    if (left % 3 === 0) world.occ.splat(x, y + 0.05, z, L * 0.35, 0.2, [0.07, 0.035, 0.015]); left--;
  }
  return { height: at };
}
export function perch(world, { count, seed, accept, size, variants, material, where = 'wet', up = 0 }) { // up: 1 grows towards the sky and not straight out of the bark. things that landed on wood or stone
  const r = rng(seed), it = variants.map(() => []), Y = new Vector3(0, 1, 0), q = new Quaternion();
  for (const { p, n } of world.scatterOnHard(count, seed, accept)) { q.setFromUnitVectors(Y, n.clone().addScaledVector(Y, up * 2.4).normalize()).multiply(new Quaternion().setFromAxisAngle(Y, r() * 6.283)); const L = size(r); it[(r() * variants.length) | 0].push(new Matrix4().compose(p.clone().addScaledVector(n, 0.012), q, new Vector3(L, L * (0.7 + 0.6 * r()), L))); }
  variants.forEach((g, i) => it[i].length && world.place(world.instances(g, material, it[i], null, 80 + i), where));
}
export { rng, noise3, cl, ss, lerp, T, tankMaterial, Matrix4, Vector3, Quaternion };
