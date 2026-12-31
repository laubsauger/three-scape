// The plants of the far sea. None of them has a tip: each leaves the ground and comes back to it, or hangs from one place to another.
// hoops: the meadow. harps: arches within arches from one pair of holdfasts. coins: films stretched in a rim, on looping stems and hanging lines.
import { DoubleSide, BlendMode, CustomBlending, ZeroFactor, OneFactor } from 'three/webgpu';
import { max, Fn, vec2, vec3, vec4, float, attribute, positionLocal, positionWorld, normalWorldGeometry, cameraPosition, uv, varying, mix, smoothstep, color, sin, cos, normalize, dot, fract, abs, mrt, property, select } from 'three/tsl';
import { tankMaterial, rng, noise3, cl, ss, lerp, merge, Matrix4, Vector3, Quaternion } from '../scapes/parts.js';
import { BufferGeometry, BufferAttribute } from 'three/webgpu';
import { currentAt } from '../core/medium.js';
import { touchAt, givesWay } from '../core/touch.js';
import { U } from '../core/env.js';
import { WATER_Y, LAYER } from '../config.js';
import { noiseIf, bumpNormal } from '../plants/leaf.js';
import { tissue, thread } from './tissue.js';
import { gladeOf } from './where.js';
import { shiverAt, brushedAt, dark, awake, swell, rooted } from './glow.js';

const farRest = property('vec3', 'farRest'), farMoved = property('vec3', 'farMoved');
const TAU = Math.PI * 2, Y = new Vector3(0, 1, 0), hyp = Math.hypot;
/** Collects ribbons and tubes. aG: how loose it hangs (in units of its own size), along, tone, part (0 stalk, 1 film, 2 bead). */
class Kit {
  constructor() { this.p = []; this.n = []; this.g = []; this.u = []; this.i = []; this.f = []; } // f: the same strands with fewer steps, for the distance
  get size() { return this.p.length / 3; }
  build() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('aG', new BufferAttribute(new Float32Array(this.g), 4)); g.setIndex(this.i); if (this.f.length < this.i.length * 0.8) g.userData.short = this.f; return g; }
  /** A strand along pts [x, y, z, half width, half thickness, loose], sides 2 is a folded ribbon. W: which way its flat side looks at each point. */
  strand(pts, sides, tone, face, part = 0) {
    const s = this.size, m = pts.length, t = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3(), ribbon = sides === 2, row = ribbon ? 3 : sides + 1; const e = pts[m - 1], closed = m > 4 && Math.abs(e[0] - pts[0][0]) + Math.abs(e[1] - pts[0][1]) + Math.abs(e[2] - pts[0][2]) < 1e-4; // a ring: its two ends must meet without a slit
    for (let i = 0; i < m; i++) {
      const o = pts[i ? i - 1 : closed ? m - 2 : 0], q = pts[i < m - 1 ? i + 1 : closed ? 1 : m - 1], P = pts[i]; t.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(); b.copy(face(i / (m - 1))); a.crossVectors(t, b).normalize(); b.crossVectors(a, t).normalize();
      for (let j = 0; j < row; j++) {
        if (ribbon) { const v = j - 1; this.p.push(P[0] + a.x * v * P[3] + b.x * (v ? 0 : P[4]), P[1] + a.y * v * P[3] + b.y * (v ? 0 : P[4]), P[2] + a.z * v * P[3] + b.z * (v ? 0 : P[4])); n.copy(b).addScaledVector(a, v * 0.7).normalize(); }
        else { const w = (j / sides) * TAU, c = Math.cos(w), d = Math.sin(w); this.p.push(P[0] + a.x * c * P[3] + b.x * d * P[4], P[1] + a.y * c * P[3] + b.y * d * P[4], P[2] + a.z * c * P[3] + b.z * d * P[4]); n.copy(a).multiplyScalar(c * P[4]).addScaledVector(b, d * P[3]).normalize(); }
        this.n.push(n.x, n.y, n.z); this.u.push(i / (m - 1), j / (row - 1)); this.g.push(P[5], i / (m - 1), tone, part);
        if (i < m - 1 && j < row - 1) { const k = s + i * row + j; this.i.push(k, k + row, k + 1, k + 1, k + row, k + row + 1); }
      }
    }
    // Simplified by measure a hoop turns into a gable. Leaving out every other step keeps its curve.
    const keep = []; if (m < 9) keep.push(...pts.keys()); else { const k = 2; for (let i = 0; i < m - 1; i += k) keep.push(i); keep.push(m - 1); }
    for (let q = 0; q < keep.length - 1; q++) for (let j = 0; j < row - 1; j++) { const a = s + keep[q] * row + j, b = s + keep[q + 1] * row + j; this.f.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  /** A film in a rim: c centre, a and b its half axes (vectors), cup: how far the middle lies back. */
  coin(c, a, b, { cup = 0.12, rim = 0.045, loose = 1, tone = 0.5, seed = 1, seg = 18, lobes = 0.05 } = {}) {
    const n = new Vector3().crossVectors(a, b).normalize(), R = a.length(), s = this.size, rings = 3, edge = [];
    const at = (w, k) => { const q = 1 + lobes * Math.sin(w * 2 + seed) + lobes * 0.6 * Math.sin(w * 3 + seed * 2.3), z = -cup * R * (1 - k * k) + R * 0.1 * k * k * Math.sin(w * 2 + seed * 3); return [0, 1, 2].map((i) => { const e = 'xyz'[i]; return c[e] + (a[e] * Math.cos(w) + b[e] * Math.sin(w)) * k * q + n[e] * z; }); };
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
      const k = i / rings, w = (j / seg) * TAU, P = at(w, Math.max(0.02, k)), t = k * cup * 2; this.p.push(...P);
      const N = new Vector3().copy(n).addScaledVector(a, (-Math.cos(w) * t) / R).addScaledVector(b, (-Math.sin(w) * t) / R).normalize(); this.n.push(N.x, N.y, N.z); this.u.push(k, j / seg); this.g.push(loose, k, tone, 1);
      if (i < rings && j < seg) { const q = s + i * (seg + 1) + j; const t = [q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2]; this.i.push(...t); this.f.push(...t); }
    }
    for (let j = 0; j <= seg; j++) { const w = (j / seg) * TAU, P = at(w, 1), f = rim * (0.75 + 0.5 * Math.sin(w * 1.5 + seed) ** 2); edge.push([...P, f, f * 0.8, loose]); }
    this.strand(edge, 4, tone, () => n, 0);
  }
}
const V = (x, y, z) => new Vector3(x, y, z);

/** One hoop that stands with its feet d apart around (x, z), h high, its plane turned by yaw and leaning by lean. */
function hoop(K, r, x, z, yaw, d, h, lean, w, seg, sides = 2, tone = r(), thick = 0.4, belly = 0.75) {
  const c = Math.cos(yaw), s = Math.sin(yaw), sk = (r() - 0.5) * 0.5, tw = (r() - 0.5) * 1.6, wob = (r() - 0.5) * 0.25, pts = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, a = Math.PI * t, q = Math.sin(a), u = -Math.cos(a) * d * (0.5 + 0.22 * q) + sk * d * q, y = h * q ** belly - (t === 0 || t === 1 ? 0.3 : 0), o = lean * y + wob * h * Math.sin(a * 2) * q, k = w * (0.5 + 0.5 * Math.min(1, q / 0.35)) * (1 - 0.5 * q ** 2) * (0.9 + 0.2 * Math.sin(t * 9 + tone * 9)); pts.push([x + c * u - s * o, y * (1 - 0.35 * lean * lean), z + s * u + c * o, k, k * thick, q ** 1.35 * h]); }
  const F = V(0, 0, 0); K.strand(pts, sides, tone, (t) => { const a = tw * (t - 0.5) * 2 + 0.35; return F.set(-s * Math.cos(a) + c * Math.sin(a) * Math.cos(Math.PI * t), Math.sin(a) * Math.sin(Math.PI * t), c * Math.cos(a) + s * Math.sin(a) * Math.cos(Math.PI * t)); }); return pts;
}
function tuft(seed, n, { spread = 0.34, h = [0.32, 0.72], w = 0.017, seg = 9 } = {}) {
  const r = rng(seed), K = new Kit();
  for (let i = 0; i < n; i++) { const a = r() * TAU, q = Math.sqrt(r()) * spread, H = lerp(h[0], h[1], r() ** 1.3) * (1 - 0.35 * (q / spread)), yaw = r() * TAU, lean = (r() - 0.5) * 0.9, d = H * lerp(0.35, 0.75, r()), t = r(), W = w * lerp(0.75, 1.3, r()); hoop(K, r, Math.cos(a) * q, Math.sin(a) * q, yaw, d, H, lean, W, seg, 2, t); if (r() < 0.4) hoop(K, r, Math.cos(a) * q, Math.sin(a) * q, yaw, d * 0.66, H * 0.7, lean * 1.1, W * 0.8, seg - 2, 2, t); }
  return K.build();
}
/** Arches within arches: all from one pair of holdfasts, the outer ones older and beaded with spores. */
function harp(seed, n, H, wide) {
  const r = rng(seed), K = new Kit(), lean = (r() - 0.5) * 0.3, open = 0.5 + r() * 0.5;
  for (let i = 0; i < n; i++) {
    const k = 1 - i / (n + 0.6), h = H * k ** 0.85 * (0.96 + r() * 0.08), d = wide * (0.42 + 0.58 * k), ln = lean + (i / n - 0.4) * 0.34 * open, w = lerp(0.014, 0.034, k) * (0.85 + r() * 0.3), pts = hoop(K, r, (r() - 0.5) * 0.05, (r() - 0.5) * 0.05, (r() - 0.5) * 0.12, d, h, ln, w, 26, 5, r(), 0.65, 0.68);
    if (i < 3) for (let j = 4; j < pts.length - 4; j++) if (r() < 0.55 - i * 0.12) { const p = pts[j], R = lerp(0.028, 0.06, r()), s = r() < 0.5 ? 1 : -1, c = V(p[0], p[1] + R * 0.9, p[2] + s * R * 0.4), a = V(R, 0, 0), b = V(0, R * 0.9, s * R * 0.3); K.coin(c, a, b, { rim: 0.011, loose: p[5], tone: 0.75 + r() * 0.25, seed: j + i, seg: 8 }); }
  }
  return K.build();
}
/** A stem that climbs out of the ground, through the surface, and comes down again somewhere else, with coins along it. Built in place. */
function looper(K, r, A, B, H, n, size, { hang = false, w = 0.045, coins = [0.2, 0.86], bow = 0.5 } = {}) {
  const seg = 60, pts = [], tone = r(), D = V(B.x - A.x, 0, B.z - A.z), L = D.length(); D.divideScalar(L || 1); const S = V(-D.z, 0, D.x), w1 = r() * 9, b = (r() - 0.5) * 2 * bow, sk = (r() - 0.5) * 0.3;
  for (let i = 0; i <= seg; i++) { const t = i / seg, a = Math.PI * t, s = Math.sin(a), y0 = lerp(A.y, B.y, t), u = hang ? t : lerp(t, 0.5 - Math.cos(a) * 0.5, 0.6) + sk * s * s, y = hang ? y0 - H * (1 - (2 * t - 1) ** 2) * (1 + 0.12 * Math.sin(t * 5 + w1)) : y0 + H * s ** 0.8, o = b * s + 0.08 * Math.sin(t * 13 + w1) * s, f = w * (hang ? 0.5 + 0.55 * Math.sin(t * 6 + w1) ** 2 + 0.3 * Math.sin(t * 31 + w1 * 3) ** 4 : 1 - 0.45 * s); pts.push([A.x + D.x * L * u + S.x * o, y, A.z + D.z * L * u + S.z * o, f, f, s ** 1.4 * H * (hang ? 0.7 : 0.55)]); }
  if (!hang) { pts[0][1] -= 0.2; pts[seg][1] -= 0.2; } K.strand(pts, 6, tone, () => S, 0);
  if (hang) for (let i = 0; i < 26; i++) { const p = pts[3 + ((r() * (seg - 6)) | 0)], a = r() * TAU, d = 0.03 + 0.05 * r(), h = 0.05 + 0.17 * r() ** 2, o = []; for (let k = 0; k <= 7; k++) { const e = (k / 7) * Math.PI, u = -Math.cos(e) * d; o.push([p[0] + Math.cos(a) * u, p[1] - Math.sin(e) * h + (k === 0 || k === 7 ? 0.01 : 0), p[2] + Math.sin(a) * u, 0.007, 0.007, p[5]]); } K.strand(o, 3, r(), () => V(-Math.sin(a), 0, Math.cos(a)), 0); } // the same scrub that grows on the arch, upside down
  for (let i = 0; i < n; i++) {
    const t = lerp(coins[0], coins[1], (i + r() * 0.8) / n), k = Math.min(seg - 1, Math.floor(t * seg)), p = pts[k], q = pts[k + 1], f = t * seg - k, P = V(lerp(p[0], q[0], f), lerp(p[1], q[1], f), lerp(p[2], q[2], f)), lo = lerp(p[5], q[5], f), R = lerp(size[0], size[1], r() ** 1.4), side = i % 2 ? 1 : -1, yaw = r() * TAU;
    const out = V(S.x * side * (0.5 + r()) + D.x * (r() - 0.5), hang ? -1.1 - r() * 0.6 : 0.35 - r() * 0.7, S.z * side * (0.5 + r()) + D.z * (r() - 0.5)).normalize(), len = R * (1 + r() * 0.35), C = P.clone().addScaledVector(out, len + R * 0.25), a = out.clone().multiplyScalar(R * (1.0 + r() * 0.12)), b0 = V(Math.cos(yaw), (r() - 0.3) * 0.7, Math.sin(yaw)); b0.addScaledVector(out, -b0.dot(out)).normalize();
    const root = P.clone(), e = C.clone().addScaledVector(out, -R * 0.98), mid = root.clone().lerp(e, 0.5).add(V(0, 0.03 + R * 0.12, 0)), st = [0, 0.5, 1].map((v) => { const c = root.clone().lerp(mid, v).lerp(mid.clone().lerp(e, v), v); return [c.x, c.y, c.z, 0.012 + 0.01 * (1 - v), 0.012 + 0.01 * (1 - v), lo]; }); K.strand(st, 4, tone, () => b0, 0);
    K.coin(C, a, b0.multiplyScalar(R * (0.82 + r() * 0.16)), { cup: hang ? 0.3 + r() * 0.5 : 0.1 + r() * 0.16, lobes: hang ? 0.12 + r() * 0.14 : 0.05, rim: 0.016 + R * (hang ? 0.02 + 0.07 * r() : 0.05), loose: lo, tone: r(), seed: r() * 90, seg: 20 });
  }
}

/** All of them share one skin. pal: { dark, lit, glow, warm }. film: draw only the coins' films (clear) or only the rest. */
let renderer = null;
const sheen = (v, fine, T, isFilm, vein, seam, graze) => { const lit = brushedAt().mul(dark().mul(0.8).add(0.12)).add(shiverAt().mul(0.8)).toVar(), young = smoothstep(0.08, 0.7, v.x), tint = mix(vec3(0.03, 0.62, 0.42), vec3(0.36, 0.52, 0.1), v.z.mul(0.8).add(fine.mul(0.25)).clamp(0, 1)); return tint.mul(lit).mul(isFilm.select(vein.mul(0.9).add(0.12), young.mul(smoothstep(0.35, 0.8, T.w).mul(1.2).add(0.04)).mul(seam.mul(0.8).add(0.6)).add(graze.pow(3).mul(0.25)))).mul(0.95); };
function skin(name, { stand = 0, dark, lit, glow, glow2, rough = 0.42, film = null, dry = false, soft = 0.24, veins = 11, clear = 0.3, felt = false, wake = 0.4, night = [0x0c9fb0, 0x1fd08a], bright = 1, foot = 0.25 }) {
  const G = attribute('aG', 'vec4'), s = stand ? attribute('iSeed', 'vec4') : vec4(0.37, 0.61, 0.53, 1), v = varying(G), sv = varying(s), uvv = varying(uv());
  const off = Fn(([p, t, last]) => { // where it leans in the current; the crown answers later than the foot. The beat must be the same all along a strand: where it differs, the parts drift out of step for as long as the tank runs, and the strand folds up
    const loose = G.x.mul(stand ? s.w : 1).toVar(), late = t.sub(loose.mul(dry ? 0.5 : 0.35)).toVar(), f = float(5.2).div(s.w.mul(0.55).add(G.z.mul(0.35)).add(0.8)), ph = s.x.mul(17).add(G.z.mul(5)).add(p.x.mul(0.7)).toVar();
    const c = currentAt(p, late).mul(dry ? 0.35 : 1).toVar(), hum = vec3(sin(late.mul(f).add(ph)), 0, cos(late.mul(f.mul(0.83)).add(ph.mul(1.7)))).mul(0.16), d = c.add(hum).mul(soft).mul(loose).toVar();
    const g = givesWay(p, loose, last, 0, 0.008).toVar(); // a blade leans, it never goes far aside for its height: a short one would be torn from its foot and pressed flat
    return vec3(d.x, dot(d.xz, d.xz).div(loose.add(0.3)).mul(-0.4), d.z).add(g.mul(loose.mul(0.6).div(g.xz.length().add(1e-4)).min(1)));
  });
  const touched = () => varying(smoothstep(0.02, 0.15, touchAt(farRest).length()).mul(U.moon)); // at night whatever is touched lights up from within for as long as it swings
  // Both leans are asked for at the place where the plant stands. Asked for where it has already leant to, the movement comes out wrong and the picture smears.
  const moved = Fn(() => { farRest.assign(positionLocal); farMoved.assign(off(farRest, U.time, false)); return farRest.add(farMoved); })(), slip = Fn(() => off(farRest, U.time.sub(U.dt), true).sub(farMoved))();
  const N = normalize(normalWorldGeometry), isFilm = v.w.greaterThan(0.5).and(v.w.lessThan(1.5)), nz = noiseIf(true, positionWorld.mul(3.1).add(sv.x.mul(9))), T = tissue(renderer).a.sample(felt ? select(abs(N.y).greaterThan(0.62), positionWorld.xz, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y)).mul(2.3) : isFilm.select(uvv.mul(vec2(2, 5)), vec2(uvv.x.mul(9).add(v.z.mul(7)).add(sv.x), uvv.y.add(sv.y)))).toVar(), fine = T.w.sub(0.45).mul(1.6).toVar();
  const tone = v.z.mul(0.7).add(sv.y.mul(0.5)).toVar();
  const ray = uvv.y.mul(veins).add(nz.mul(0.35)).add(sin(uvv.x.mul(5).add(sv.x.mul(9))).mul(0.3)).toVar(), vein = max(thread(ray, 0.07), max(thread(ray.add(mix(0, 0.3, smoothstep(0.35, 0.7, uvv.x))), 0.04).mul(smoothstep(0.32, 0.42, uvv.x)), thread(uvv.x.mul(9).add(sin(ray.mul(TAU)).mul(0.3)).add(nz), 0.05).mul(0.5))).mul(smoothstep(0.02, 0.2, uvv.x)).max(smoothstep(0.93, 0.97, uvv.x).mul(0.8)).toVar();
  // A stalk is built in joints: a dark seam, and a pale lip where the next one grew out of it. The young tissue at the crown is still soft and lets the light in.
  const link = uvv.x.mul(felt ? 0 : 11).add(sin(uvv.x.mul(9).add(v.z.mul(20))).mul(1.5)).add(uvv.y.mul(0.22)).add(v.z.mul(9)).toVar(), seam = felt ? float(0) : thread(link, 0.045), lip = felt ? float(0) : thread(link.sub(0.11), 0.05), keel = felt ? float(0) : smoothstep(0.32, 0.05, abs(uvv.y.sub(0.5)));
  const stalk = mix(color(dark), color(lit), smoothstep(-0.5, 0.8, fine.mul(0.9).add(tone.sub(0.6)).add(v.y.sub(0.5).abs().oneMinus().sub(0.6).mul(0.5)))).mul(seam.mul(-0.5).add(1)).add(color(lit).mul(lip.mul(0.35).add(keel.mul(0.14)))).mul(T.z.mul(0.5).add(0.5));
  const fibre = felt ? float(0) : thread(uvv.y.mul(9).add(sin(uvv.x.mul(7).add(v.z.mul(9))).mul(0.6)).add(nz.mul(0.4)), 0.11), edgeOn = felt ? float(0) : smoothstep(0.36, 0.5, abs(uvv.y.sub(0.5)));
  const lamina = mix(color(0x77795c), color(0x3c3a28), vein.mul(0.8)).mul(fine.mul(0.25).add(1)).mul(tone.mul(0.5).add(0.6));
  const base = mix(stalk.mul(fibre.mul(-0.34).add(1)).mul(edgeOn.mul(-0.3).add(1)).mul(mix(0.72, 1.28, smoothstep(0.05, 0.9, v.x))), lamina, isFilm.select(1, 0)), g = mix(color(glow), color(glow2 ?? glow), smoothstep(0.35, 0.9, tone));
  // Night: every kind has its own colour and its hour of waking. Films light up along their veins, stalks at the young crown and in their seams, old and new in their own rhythm.
  const own = sin(U.time.mul(sv.y.mul(0.35).add(0.35)).add(sv.x.mul(40)).add(v.z.mul(4))).mul(0.5).add(0.5), drift = swell(positionWorld.xz, sv.z.mul(0.2).add(0.9), 1).mul(own.mul(0.6).add(0.4)).toVar(), lum = mix(color(night[0]), color(night[1]), v.z.mul(0.7).add(fine.mul(0.35)).add(v.x.mul(0.25)).clamp(0, 1));
  const crown = felt ? smoothstep(0.62, 0.8, T.w).mul(0.3) : smoothstep(0.05, 0.75, stand ? v.x : v.y).pow(1.6).mul(smoothstep(0.42, 0.8, T.w).mul(0.95).add(0.03)).add(seam.mul(0.8)).mul(smoothstep(0.25, 0.75, sv.z.mul(0.6).add(v.z.mul(0.5)))), living = lum.mul(isFilm.select(vein.mul(1.5).add(smoothstep(0.5, 1, uvv.x).mul(0.12)).add(v.w.greaterThan(1.5).select(smoothstep(0.4, 0.85, T.w).mul(0.6).add(smoothstep(0.12, 0.2, abs(nz)).oneMinus().mul(0.35)).add(0.03), 0)), crown)).mul(drift.mul(0.97).add(0.03)).mul(awake(sv.y.mul(0.3).add(wake))).mul(bright);
  const root = felt || !stand || !soft ? float(1) : smoothstep(0, foot, v.x).mul(0.72).add(0.28); // little light finds its way down to where it stands
  const eye = normalize(cameraPosition.sub(positionWorld)), graze = float(1).sub(abs(dot(eye, N))).toVar();
  // Touched, the strand lights up from inside, cell by cell, strongest where it is young; and a shiver of light can run through the whole meadow.
  const hole = film === 'clear' ? isFilm.and(nz.add(fine.mul(0.3)).lessThan(uvv.x.mul(0.35).add(tone.oneMinus().mul(0.5)).add(0.28))) : film === 'rest' ? isFilm.not() : undefined;
  const m = tankMaterial({ name, color: base.mul(nz.mul(0.3).add(1)).mul(root).max(0.002), roughness: isFilm.select(float(0.3).add(fine.mul(0.06)), float(rough)), specular: float(0.5), normal: bumpNormal((felt ? noiseIf(true, positionWorld.mul(17)).mul(0.012).add(noiseIf(true, positionWorld.mul(47)).mul(0.004)) : T.w.mul(0.007)).sub(seam.mul(0.005)).sub(fibre.mul(0.002))),
    ao: root, emissive: living.add(felt || dry || !stand ? vec3(0) : sheen(v, fine, T, isFilm, vein, seam, graze)).add(touched().mul(isFilm.select(lum.mul(vein).mul(0.5), lum.mul(crown).mul(0.55)))).add(U.moon.mul(isFilm.select(g.mul(0.07), g.mul(v.x.mul(0.05).min(0.05)).mul(smoothstep(0.55, 0.9, sv.x))))), translucency: isFilm.select(g.mul(vein.mul(-0.8).add(1.0).max(0.15)).mul(mix(1.15, 0.7, smoothstep(0.1, 0.8, uvv.x))), g.mul(v.x.mul(0.55).add(0.25).min(0.8)).mul(seam.mul(-0.5).add(1)).mul(T.x.mul(0.7).add(0.65))), position: moved, prevWorld: positionWorld.add(slip),
    ...(film === 'clear' && { iridescence: float(0.45), iridescenceThickness: float(300).add(nz.mul(70)).add(uvv.x.mul(90)) }),
    mask: hole });
  m.side = DoubleSide;
  if (film === 'clear') { // as the clear parts of the animals: blended, and what lies behind keeps its own depth
    m.transparent = true; m.depthWrite = false; m.outputNode = vec4(m.outputNode.xyz, float(clear).add(vein.mul(0.38)).add(graze.pow(2).mul(0.4)).min(0.92));
    m.depthOnly = () => { const d = tankMaterial({ name: `${name} depth`, position: moved, mask: hole, color: vec3(0) }); d.outputNode = vec4(0); d.colorWrite = false; return d; };
    // Only the picture gets it: whoever swims past behind a film keeps their own normal and their own movement, or they would leave trails in it.
    const keep = new BlendMode(CustomBlending); keep.blendSrc = keep.blendSrcAlpha = ZeroFactor; keep.blendDst = keep.blendDstAlpha = OneFactor;
    m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); m.mrtNode.setBlendMode('normal', keep); m.mrtNode.setBlendMode('velocity', keep);
  }
  return m;
}

export function buildFlora(world) {
  renderer = world.renderer; const { layout, ground } = world, r = rng(41), glade = gladeOf(layout), bed = (x, z) => ground.bed(x, z), q = new Quaternion(), q2 = new Quaternion(), n = V(0, 1, 0);
  const slope = (x, z) => n.set(bed(x - 0.15, z) - bed(x + 0.15, z), 0.5, bed(x, z - 0.15) - bed(x, z + 0.15)).normalize();
  const put = (list, x, z, s, sy, yaw, w) => { rooted(x, z, 0.3 * s + 0.12, 0.42);  q.setFromUnitVectors(Y, slope(x, z).clone().lerp(Y, 0.4).normalize()).multiply(q2.setFromAxisAngle(Y, yaw)); list.push({ m: new Matrix4().compose(V(x, bed(x, z) - 0.03, z), q, V(s, s * sy, s)), s: [r(), cl(noise3(x * 0.5 + 40, z * 0.8, 3) * 1.7 - 0.35 + (r() - 0.5) * 0.25), r(), w ?? s * sy] }); };
  // Water and glass are painted last, over what is already there. A film leaves no depth, so for somebody inside the tank the pane behind it would be painted over it, and it would seem cut off along the edge of the glass.
  const films = [], before = (g, m, I, sd) => { const o = world.instances(g, (m.userData.depthOnly ??= m.depthOnly()), I, sd); world.place(o, 'wet', { shadow: false, mirror: false }); o.layers.set(LAYER.SURFACE); o.renderOrder = 0.5; o.visible = false; films.push(o); };
  world.onUpdate((dt, c) => { const p = c.position, inside = Math.abs(p.x) < 12 && Math.abs(p.z) < 4.5 && p.y < WATER_Y; for (const o of films) o.visible = inside; });
  const send = (geos, mat, lists, where, opt) => geos.forEach((g, i) => lists[i].length && world.place(world.instances(g, mat, lists[i].map((o) => o.m), lists[i].map((o) => o.s)), where, opt));

  // Where the stiff and tall ones stand, for whoever has to go round them: [x, y, z, how thick].
  const at = V(0, 0, 0), stiff = (geos, lists, thick, out = world.tallAt) => geos.forEach((g, i) => { const P = g.attributes.position; for (const o of lists[i]) { let last = null; for (let k = 0; k < P.count; k += 3) { at.fromBufferAttribute(P, k).applyMatrix4(o.m); if (at.y > WATER_Y || (last && last.distanceToSquared(at) < 0.02)) continue; last = at.clone(); out.push([at.x, at.y, at.z, thick]); }
      const I = g.index?.array, [A, B, C] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)]; if (I) for (let k = 0; k < I.length; k += 3) { [A, B, C].forEach((p, j) => p.fromBufferAttribute(P, I[k + j]).applyMatrix4(o.m)); if (Math.max(A.distanceToSquared(B), B.distanceToSquared(C), C.distanceToSquared(A)) > 0.03) for (const [u, v] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2]]) { const p = [A.x + (B.x - A.x) * u + (C.x - A.x) * v, A.y + (B.y - A.y) * u + (C.y - A.y) * v, A.z + (B.z - A.z) * u + (C.z - A.z) * v]; if (p[1] < WATER_Y) out.push([...p, thick]); } } // the films of discs and sails too
    } });
  world.tallAt = []; world.strapAt = [];

  // The meadow. Low and thin where it meets the open sand, deep and high away from it, with bald patches between the clumps.
  const pal = { dark: 0x071012, lit: 0x4c6f66, glow: 0x74300f, glow2: 0x5a1626 }, wet = skin('hoops', { stand: 1, night: [0x067f9c, 0x18c98c], wake: 0.15, bright: 0.8, ...pal });
  const tufts = [0, 1, 2, 3, 4].map((i) => tuft(100 + i, i < 3 ? 7 : 9, { spread: 0.42, h: i < 3 ? [0.4, 1.0] : [0.28, 0.6], w: i < 3 ? 0.03 : 0.02, seg: 20 })), low = [0, 1].map((i) => tuft(200 + i, 11, { spread: 0.3, h: [0.12, 0.3], w: 0.011, seg: 10 })), L = (tufts.forEach((g) => { g.userData.shortAt = 0.0055; }), low.forEach((g) => { g.userData.shortAt = 0.004; }), tufts.map(() => [])), S = low.map(() => []);
  const step = 0.355, r2 = rng(97);
  for (let gx = -11.75; gx < 11.75; gx += step) for (let gz = -4.3; gz < 4.3; gz += step) {
    const x = cl(gx + (r() - 0.5) * step * 1.2, -11.45, 11.45), z = cl(gz + (r() - 0.5) * step * 1.2, -4.05, 3.98), e = glade(x, z), clump = noise3(x * 0.55 + 3, z * 0.75, 2) * 0.7 + noise3(x * 1.7, z * 1.7, 7) * 0.3, room = world.solid(x, bed(x, z) + 0.1, z);
    if (e < 0.02 || room < 0.04 || (e > 0.25 && r2() < 0.34 * ss(0.6, -1.6, z))) continue; // thinner towards the back, where strands finer than a pixel would only be noise, and dark gaps give depth
     const deep = ss(0.1, 2.0, e), c = clump - 0.445 + deep * 0.13; if (c < 0 && e > 0.25) { if (r() < 0.55) put(S[(r() * S.length) | 0], x, z, 0.7 + r() * 0.7, 0.8 + r() * 0.5, r() * TAU); continue; }
    if (e < 0.32 || c < 0.05) { put(S[(r() * S.length) | 0], x, z, 0.8 + r() * 0.8, 0.8 + r() * 0.6, r() * TAU); continue; }
    if (z > 3.45 || Math.abs(x) > 11.2) { put(S[(r() * S.length) | 0], x, Math.min(z, 3.95), 0.9 + r() * 0.8, 0.8 + r() * 0.8, r() * TAU); continue; }
    const front = ss(4.4, 2.6, z), s = lerp(0.6, 1.05, deep) * lerp(0.8, 1.15, front) * (0.8 + r() * 0.45), sy = lerp(0.5, 1.75, cl(c * 2.6)) * (0.85 + r() * 0.35); put(L[(r() * L.length) | 0], x, z, s, sy, r() * TAU); (world.tufts ??= []).push([x, z, s * sy]); // where the grass stands high enough to hide in
    if (r() < 0.12) world.occ.splat(x, bed(x, z) + 0.2 * s * sy, z, 0.35, 0.25, [0.05, 0.045, 0.03]);
  }
  // Old ones, that went on growing: single great hoops that stand out of the meadow in loose groups.
  const olds = [0, 1, 2].map((i) => tuft(150 + i, 3, { spread: 0.3, h: [1.2, 2.3], w: 0.05, seg: 32 })), O = olds.map(() => []);
  for (const [cx, cz, k] of [[-10.4, 1.6, 4], [-7.2, 2.6, 3], [-5.9, -1.6, 4], [3.2, -2.9, 4], [8.0, -1.9, 4], [10.4, 2.7, 3], [0.6, -3.7, 3], [4.7, -0.6, 2]]) for (let i = 0; i < k; i++) for (let t = 0; t < 20; t++) { const x = cx + (r() - 0.5) * 2.2, z = cz + (r() - 0.5) * 1.3; if (Math.abs(x) > 11 || Math.abs(z) > 3.7 || glade(x, z) < 0.2 || world.solid(x, bed(x, z) + 0.8, z) < 0.55) continue; put(O[(r() * 3) | 0], x, z, 0.75 + r() * 0.35, 0.85 + r() * 0.25, r() * TAU); break; }
  send(olds, wet, O, 'wet', { mirror: true }); stiff(olds, O, 0.03);
  // Straps: a kind of its own, broad and dark, folded along the middle, in a few heavy clumps.
  const straps = [0, 1, 2].map((i) => { const k = rng(620 + i), K = new Kit(); for (let j = 0; j < 6; j++) { const H = 0.75 + 0.75 * k(), a = k() * TAU; hoop(K, k, Math.cos(a) * 0.2, Math.sin(a) * 0.16, k() * TAU, H * (0.8 + 0.5 * k()), H, (k() - 0.5) * 0.7, 0.05 + 0.04 * k(), 30, 2, k(), 0.32, 0.62); } return K.build(); }), ST = straps.map(() => []);
  for (const [cx, cz, k, big] of [[-3.4, 3.1, 4, 0.8], [-7.6, 0.6, 5, 1.15], [3.2, -1.7, 3, 0.95], [7.9, 1.0, 5, 1.1], [10.3, 3.0, 3, 0.8], [-10.6, 3.0, 3, 0.85]]) for (let i = 0; i < k; i++) for (let t = 0; t < 30; t++) { const x = cx + (r() - 0.5) * 1.9, z = cz + (r() - 0.5) * 1.1; if (Math.abs(x) > 11 || Math.abs(z) > 3.55 || glade(x, z) < 0.12 || world.solid(x, bed(x, z) + 0.5, z) < 0.45) continue; put(ST[(r() * 3) | 0], x, z, big * (0.8 + r() * 0.4), 0.85 + r() * 0.35, r() * TAU); break; }
  send(straps, skin('straps', { stand: 1, night: [0x3a1fc8, 0x8a2fd8], wake: 0.45, bright: 1.5, dark: 0x0a0d18, lit: 0x3a4a58, glow: 0x33203a, glow2: 0x4c1a26, rough: 0.36, soft: 0.17 }), ST, 'wet', { mirror: true }); /* broad but soft: whoever swims through pushes them aside */ stiff(straps, ST, 0.06, world.strapAt); // only a walker does not set its legs between them
  // Cushions: low rings of dense felt that creep out from the meadow over the sand.
  const pads = [0, 1, 2].map((i) => { const K = new Kit(), k = rng(640 + i), pts = []; for (let j = 0; j <= 30; j++) { const w = (j / 30) * TAU, e = 0.24 * (1 + 0.16 * Math.sin(w * 2 + i) + 0.1 * Math.sin(w * 3 + i * 2)); pts.push([Math.cos(w) * e, 0.03, Math.sin(w) * e * 0.9, 0.15 * (1 + 0.22 * Math.sin(w * 3 + i) + 0.1 * Math.sin(w * 7)), 0.13 * (1 + 0.2 * Math.sin(w * 2 + 2 * i)), 0]); } K.strand(pts, 12, k(), () => Y, 0); return K.build(); }), PD = pads.map(() => []), padAt = [];
  for (let i = 0; i < 900 && padAt.length < 26; i++) { const x = (r() * 2 - 1) * 11, z = (r() * 2 - 1) * 3.9, e = glade(x, z), s = 0.55 + r() ** 2 * 1.3; if (e < 0.0 || e > 0.3 || world.solid(x, bed(x, z) + 0.1, z) < 0.35 || layout.breathers.some((b) => hyp(b[0] / 10 - x, b[1] / 10 - z) < 1) || padAt.some((o) => hyp(o[0] - x, o[1] - z) < 0.5)) continue; padAt.push([x, z, s]); put(PD[(r() * 3) | 0], x, z, s, 0.8 + r() * 0.5, r() * TAU); }
  world.pads = padAt; send(pads, skin('pads', { stand: 1, night: [0x0a4fb0, 0x1690b8], wake: 0.6, bright: 0.8, dark: 0x0a1110, lit: 0x3a5048, glow: 0x20281a, rough: 0.9, soft: 0, felt: true }), PD, 'wet', { mirror: true });
  // Sails: hoops that have stretched a film between themselves and the ground. They stand edge to the current and burn when the star is behind them.
  const sails = [0, 1, 2, 3].map((i) => { const K = new Kit(), k = rng(500 + i), H = 1.25 + 0.3 * i, W = H * (0.5 + 0.2 * k()), pts = hoop(K, k, 0, 0, 0, W, H, (k() - 0.5) * 0.3, 0.032, 26, 5, k(), 0.7, 0.72), s0 = K.size, nn = 6; pts.forEach((p, a) => { for (let b = 0; b <= nn; b++) { const v = b / nn, w = 1 - (1 - v) * 0.97, o = 0.13 * H * Math.sin(Math.PI * v) * Math.sin((a / 26) * Math.PI) * (1 + 0.5 * Math.sin(a * 0.7 + i)) + 0.04 * H * v * v * Math.sin(a * 1.3 + i * 2); K.p.push(p[0] * w, -0.05 + (p[1] + 0.05) * w, p[2] * w + o); K.n.push(0, 0.1, 1); K.u.push(v, (a / 26) * 0.5 + 0.25); K.g.push(p[5] * w, v, 0.35 + 0.5 * k(), 1); if (a < 26 && b < nn) { const q0 = s0 + a * (nn + 1) + b; const t = [q0, q0 + nn + 1, q0 + 1, q0 + 1, q0 + nn + 1, q0 + nn + 2]; K.i.push(...t); K.f.push(...t); } } }); return K.build(); }), SL = sails.map(() => []);
  for (const [cx, cz, k, big] of [[-10.6, -1.2, 3, 1.2], [-6.4, 1.5, 3, 0.85], [-8.4, -3.0, 2, 1.25], [4.9, -2.2, 3, 1.05], [9.4, -2.6, 3, 1.3], [10.5, 0.6, 2, 0.95], [6.9, 2.4, 1, 0.6], [1.5, -3.6, 2, 0.9]]) for (let i = 0; i < k; i++) for (let t = 0; t < 30; t++) { const x = cx + (r() - 0.5) * 2, z = cz + (r() - 0.5) * 1.2; if (Math.abs(x) > 10.9 || Math.abs(z) > 3.6 || glade(x, z) < 0.25 || world.solid(x, bed(x, z) + 0.9, z) < 0.6 * big || SL.some((l) => l.some((o) => hyp(o.x - x, o.z - z) < 0.75))) continue; const l = SL[(r() * 4) | 0]; put(l, x, z, big * (0.75 + r() * 0.4), 0.9 + r() * 0.3, (r() - 0.5) * 1.7); Object.assign(l[l.length - 1], { x, z }); break; }
  for (const film of ['rest', 'clear']) { const m = skin(`sails ${film}`, { stand: 1, night: [0xd01f78, 0xf0602a], wake: 0.3, bright: 1.3, dark: 0x10150f, lit: 0x5a6540, glow: 0x7a4a18, glow2: 0x6c2018, film, soft: 0.13, veins: 26, clear: 0.27 }); sails.forEach((g, i) => { if (!SL[i].length) return; if (film === 'clear') before(g, m, SL[i].map((e) => e.m), SL[i].map((e) => e.s)); const o = world.instances(g, m, SL[i].map((e) => e.m), SL[i].map((e) => e.s)); o.renderOrder = film === 'clear' ? 1 : 0; world.place(o, 'wet', { shadow: film === 'rest', mirror: film === 'rest' }); }); }
  { // nothing grows under a ring stone or through it
    const p = V(0, 0, 0), near = padAt.map(([x, z, s]) => [x, z, 0.41 * s + 0.02, bed(x, z) + 0.2 * s]), through = (g, o, far) => { const e = o.m.elements, some = near.filter((d) => hyp(d[0] - e[12], d[1] - e[14]) < d[2] + far); if (!some.length) return false; const P = g.attributes.position; for (let k = 0; k < P.count; k += 2) { p.fromBufferAttribute(P, k).applyMatrix4(o.m); if (some.some((d) => p.y < d[3] && hyp(d[0] - p.x, d[1] - p.z) < d[2])) return true; } return false; };
    tufts.forEach((g, i) => { L[i] = L[i].filter((o) => !through(g, o, 1.6)); }); low.forEach((g, i) => { S[i] = S[i].filter((o) => !through(g, o, 0.7)); });
  }
  // Where stems really come out of the ground and pass at knee height: x, z, height over the ground.
  world.stems = []; { const seen = new Set(); for (const [kind, geos, lists] of [[0, tufts, L], [1, olds, O], [2, straps, ST]]) geos.forEach((g, i) => { const P = g.attributes.position; g.computeBoundingBox(); for (const o of lists[i]) for (let tall = g.boundingBox.max.y * Math.hypot(o.m.elements[4], o.m.elements[5], o.m.elements[6]), k = 0; k < P.count; k += 2) { at.fromBufferAttribute(P, k).applyMatrix4(o.m); const h = at.y - bed(at.x, at.z); if (h < 0 || h > 0.36) continue; const key = `${Math.round(at.x * 14)},${Math.round(at.z * 14)},${h < 0.14 ? 0 : 1}`; if (seen.has(key)) continue; seen.add(key); world.stems.push([at.x, at.z, h, tall, kind]); } }); }
  send(tufts, wet, L, 'wet', { mirror: true }); send(low, wet, S, 'wet', { mirror: false });

  // Harps, in families, tallest at the back of each.
  const harps = [[1, 8, 2.6, 0.95], [2, 7, 1.9, 0.8], [3, 9, 3.1, 1.15], [4, 6, 1.35, 0.6]].map(([s, k, h, w]) => harp(300 + s, k, h, w)), H = harps.map(() => []), hs = skin('harps', { stand: 1, night: [0xc89a10, 0xe8551a], wake: 0, bright: 0.9, dark: 0x10160e, lit: 0x55653a, glow: 0xb09030, glow2: 0x9a3e1c, soft: 0.16 });
  for (const [cx, cz, k, big] of [[-10.3, -2.6, 5, 1.15], [-4.9, -2.9, 4, 1], [6.0, -2.9, 5, 1.1], [10.7, 1.6, 4, 0.85], [-9.2, 1.2, 3, 0.75], [2.9, -3.6, 3, 0.9]]) for (let i = 0; i < k; i++) {
    for (let t = 0; t < 30; t++) { const a = r() * TAU, d = Math.sqrt(r()) * 1.25, x = cx + Math.cos(a) * d * 1.3, z = cz + Math.sin(a) * d * 0.7; if (Math.abs(x) > 11.3 || Math.abs(z) > 4.1 || glade(x, z) < 0.35 || world.solid(x, bed(x, z) + 0.6, z) < 0.5) continue; put(H[(r() * H.length) | 0], x, z, big * (0.75 + r() * 0.4), 0.9 + r() * 0.25, (r() - 0.5) * 1.5, big); break; }
  }
  send(harps, hs, H, 'wet'); stiff(harps, H, 0.03); stiff(sails, SL, 0.03);
  if (world.sand) for (const l of [...H, ...ST, ...SL, ...O]) for (const o of l) { const e = o.m.elements, x = e[12], z = e[14]; world.sand.fill(x, z, 0.32, 0.035); rooted(x, z, 0.5, 0.35); }

  // Loopers: long stems that go up through the surface, dip into the air and come back, and the lines that hang from the great arch.
  const parts = [[], []], inAir = [];
  const on = (x, z) => V(x, bed(x, z), z), K1 = new Kit(), K2 = new Kit(), K3 = new Kit();
  for (const [ax, az, bx, bz, top, c, size] of [[-10.9, -0.6, -9.4, -1.9, 7.3, 11, [0.16, 0.4]], [-11.2, -1.6, -9.9, -0.4, 6.7, 9, [0.14, 0.34]], [-10.6, 0.3, -8.9, -0.6, 5.3, 8, [0.12, 0.3]], [9.2, 2.3, 10.8, 1.2, 4.7, 9, [0.13, 0.32]], [9.9, 2.8, 11.2, 2.0, 3.9, 7, [0.1, 0.26]], [5.3, -3.4, 7.0, -3.9, 6.6, 9, [0.13, 0.3]], [-6.6, -3.5, -5.0, -3.9, 5.2, 8, [0.12, 0.3]]]) { const A = on(ax, az), B = on(bx, bz); looper(K1, r, A, B, top - (A.y + B.y) / 2, c, size); if (r() < 0.8) { const A2 = on(ax + 0.35, az + 0.2), B2 = on(bx - 0.25, bz + 0.25); looper(K1, r, A2, B2, (top - (A.y + B.y) / 2) * 0.72, Math.round(c * 0.6), size.map((v) => v * 0.85)); } }
  { // from strand to strand, arches turned upside down
    const crown = world.scatterOnHard(900, 71, (p, nn, id) => id[0] === 'A' && p.y > 7.7 && nn.y < -0.25), near = (x) => crown.reduce((b, o) => (Math.abs(o.p.x - x) < Math.abs(b.p.x - x) ? o : b), crown[0]).p.clone();
    if (crown.length) for (const [a, b, h, c] of [[-6.5, -3.4, 3.1, 1], [-6.1, -4.5, 1.9, 2], [-5.4, -4.1, 0.9, 3], [-4.4, -1.9, 1.7, 1], [-2.7, 0.5, 2.3, 0], [-1.2, 0.1, 0.8, 2]]) looper(K2, r, near(a), near(b), h, c, [0.1, 0.27], { hang: true, w: 0.024, coins: [0.36, 0.66], bow: 0.3 });
  }
  const stem = { dark: 0x12120d, lit: 0x454430, glow: 0x9c8750, glow2: 0x6b4a30 };
  for (const [K, name, where, dry] of [[K1, 'coins', 'both', false], [K2, 'hanging coins', 'both', true]]) if (K.size) { const g = K.build(), I = [new Matrix4()]; if (!dry) stiff([g], [[{ m: I[0] }]], 0.03); const sd = [[0.4, 0.5, 0.5, 1]]; void I; void sd; for (const film of ['rest', 'clear']) { const sk = skin(`${name} ${film}`, { stand: 1, foot: 0.02, night: dry ? [0x2f7ad8, 0x7ad0e0] : [0x9ab818, 0xd8d040], wake: 0.2, bright: 0.8, ...(dry ? { dark: 0x14150f, lit: 0x3d4030, glow: 0x6b663f, glow2: 0x5a4028 } : stem), dry, film, soft: dry ? 0.12 : 0.17 }), m = world.instances(g, sk, I, sd); if (film === 'clear' && !dry) before(g, sk, I, sd); m.renderOrder = film === 'clear' ? 3 : 0; m.userData.whole = true; world.place(m, where, { shadow: film === 'rest', mirror: film === 'rest' }); } }

  // What grows on the arches in the air: a fur of tiny hoops on top, and rings of pale green crust.
  const fur = tuft(400, 12, { spread: 0.2, h: [0.06, 0.17], w: 0.0075, seg: 8 }), fl = [];
  for (const { p, n: nn } of world.scatterOnHard(1000, 72, (p, nn) => p.y > WATER_Y + 0.5 && nn.y > 0.25 && noise3(p.x * 1.1, p.y * 1.3, p.z * 1.7 + 5) > 0.56)) { q.setFromUnitVectors(Y, nn.clone().addScaledVector(Y, 0.6).normalize()).multiply(q2.setFromAxisAngle(Y, r() * TAU)); const s = 0.6 + r() * 0.8; fl.push({ m: new Matrix4().compose(p.addScaledVector(nn, -0.015), q, V(s, s, s)), s: [r(), r(), r(), s] }); }
  if (fl.length) world.place(world.instances(fur, skin('fur', { stand: 1, night: [0x1a70c0, 0x35b0c8], wake: 0.7, bright: 0.5, dark: 0x11140f, lit: 0x3f4634, glow: 0x4a4a2c, glow2: 0x54452a, dry: true, soft: 0.1 }), fl.map((o) => o.m), fl.map((o) => o.s)), 'dry', { mirror: false });
  const cup = (seed) => { const K = new Kit(); for (let i = 0; i < 3; i++) { const R = 0.1 * (1 - i * 0.24), pts = []; for (let j = 0; j <= 28; j++) { const w = (j / 28) * TAU, e = R * (1 + 0.14 * Math.sin(w * 2 + seed + i) + 0.08 * Math.sin(w * 5 + seed)); pts.push([Math.cos(w) * e, 0.012 + i * 0.02 + 0.012 * Math.sin(w * 3 + seed), Math.sin(w) * e, 0.02 + 0.003 * Math.sin(w * 4 + i * 2) + 0.003 * Math.sin(w * 9 + seed), 0.011, 0]); } K.strand(pts, 5, 0.3 + i * 0.25, () => Y, 0); } return K.build(); };
  const cups = [1, 2, 3].map(cup), cl2 = cups.map(() => []);
  for (const { p, n: nn } of world.scatterOnHard(300, 73, (p, nn) => p.y > WATER_Y + 0.35 && nn.y < 0.55 && noise3(p.x * 1.4 + 9, p.y * 1.6, p.z * 2) > 0.55)) { q.setFromUnitVectors(Y, nn).multiply(q2.setFromAxisAngle(Y, r() * TAU)); const s = 0.45 + r() ** 2 * 1.5; cl2[(r() * 3) | 0].push({ m: new Matrix4().compose(p, q, V(s, s, s)), s: [r(), r(), r(), s] }); }
  send(cups, skin('crust', { stand: 1, night: [0x2a60d8, 0x40a8d8], wake: 0.7, bright: 0.8, felt: true, dark: 0x30382e, lit: 0x76836b, glow: 0x55604a, rough: 0.75, soft: 0 }), cl2, 'dry', { mirror: false });

  // On the sand lie the rings of what has died.
  const bones = [1, 2, 3, 4].map((s) => { const K = new Kit(), k = rng(s * 7), whole = s < 3, pts = [], a0 = k() * TAU, a1 = whole ? TAU : TAU * (0.35 + 0.4 * k()); for (let j = 0; j <= 14; j++) { const w = a0 + (a1 * j) / 14, e = 0.1 * (1 + 0.07 * Math.sin(w * 2 + s)), f = 0.017 * (1 + 0.35 * Math.sin(w * 3 + s * 2)); pts.push([Math.cos(w) * e, 0.012 * Math.sin(w * 2 + s), Math.sin(w) * e * 0.92, f, f * 0.75, 0]); } K.strand(pts, 5, k(), () => Y, 0); return K.build(); }), B = bones.map(() => []);
  for (let i = 0; i < 900; i++) { const x = (r() * 2 - 1) * 11.6, z = (r() * 2 - 1) * 4.3, e = glade(x, z), room = world.solid(x, bed(x, z) + 0.05, z); if (room < 0.05 || e > 0.35 || r() > 0.25 + 0.75 * ss(0.62, 0.42, noise3(x * 0.9, z * 1.2, 21)) * ss(-1.6, -0.1, e) + (room < 0.5 ? 0.5 : 0)) continue; const s = 0.22 + r() ** 4 * 1.5; q.setFromUnitVectors(Y, slope(x, z).clone().add(V((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7)).normalize()).multiply(q2.setFromAxisAngle(Y, r() * TAU)); B[(r() * 4) | 0].push({ m: new Matrix4().compose(V(x, bed(x, z) + 0.004 * s, z), q, V(s, s, s)), s: [r(), r(), r(), s] }); }
  send(bones, skin('bones', { stand: 1, bright: 0, foot: 0.0001, dark: 0x5d5e52, lit: 0xb4b6a2, glow: 0x3a3a30, rough: 0.6, soft: 0 }), B, 'wet', { mirror: false });
  void hyp; void merge; void parts; void inAir; void K3;
}
