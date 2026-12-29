// Shrimp, nerite, frog, butterfly and loose bits: geometry, vertex poses and surfaces.
import {
  Fn, vec2, vec3, vec4, float, attribute, varying, color, mix, smoothstep, sin, cos, abs, select, normalize, dot, cross, exp, fract, floor, hash, step, max, min, pow, sign, length, fwidth,
  normalWorldGeometry, positionWorld, cameraPosition, mx_worley_noise_float, sqrt,
} from 'three/tsl';
import { n3 } from './noise.js';
import { Geo, multi, rot, curve, norm, sub, cr, sstep, mixp } from './rig.js';

const SPEC = { position: 3, normal: 3, aux: 4, base: 4 };
const rz = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z);
const rx = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a))));
const ry = (v, a) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
const place = (st, p, n) => { const a = st(0), q = st(1).toVar(); return { p: a.xyz.add(rot(q, p).mul(a.w)), n: rot(q, normalize(n)), t: rot(q, vec3(-1, 0, 0)) }; };
const facing = () => { const N = normalize(normalWorldGeometry), s = select(dot(N, cameraPosition.sub(positionWorld)).greaterThanEqual(0), 1, -1); return { N, s }; };

// ================= shrimp =================
export const SHRIMP_RIDE = 0.165;
const SH = { body: 0, leg: 1, claw: 2, swim: 3, ant: 4, eye: 5, fan: 6, gut: 7, eggs: 8 };
const sR = curve([0, 0.03, 0.08, 0.16, 0.26, 0.36, 0.42, 0.55, 0.7, 0.84, 0.94, 1], [0.006, 0.026, 0.044, 0.062, 0.073, 0.074, 0.07, 0.068, 0.058, 0.045, 0.03, 0.016]);
const X0 = 0.4, seg = (s) => { const f = (s - 0.4) / 0.092; return s > 0.4 && s < 0.95 ? f - Math.floor(f) : 0; };
export function shrimpShell() {
  const g = new Geo(SPEC);
  const limb = (part, idx, side, base, pts, radii, sides) => g.tube(pts, radii, sides, (v) => ({ aux: [part, idx, v, side], base: [...base, 0] }));
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) { const s = 0.21 + i * 0.062, b = [X0 - s, -sR(s) * 0.8, side * 0.032], k = 0.03 - i * 0.045; limb(SH.leg, i, side, b, [[0, 0, 0], [k * 0.3, -0.016, side * 0.045], [k * 0.9, 0.004, side * 0.085], [k * 1.8, -0.045, side * 0.112], [k * 2.4, -0.1, side * 0.118]], [0.011, 0.0105, 0.009, 0.006, 0.003], 5); }
    for (let i = 0; i < 2; i++) { const s = 0.11 + i * 0.05, b = [X0 - s, -sR(s) * 0.85, side * 0.022]; limb(SH.claw, i, side, b, [[0, 0, 0], [0.028, -0.035, side * 0.022], [0.065, -0.03, side * 0.03], [0.09, -0.042, side * 0.022], [0.112, -0.05, side * 0.014]], [0.0075, 0.007, 0.006, 0.0085, 0.002], 5); }
    for (let i = 0; i < 5; i++) { const s = 0.46 + i * 0.09, b = [X0 - s, -sR(s) * 0.92, side * 0.024]; limb(SH.swim, i, side, b, [[0, 0, 0], [-0.004, -0.028, side * 0.01], [-0.016, -0.056, side * 0.014], [-0.032, -0.078, side * 0.012], [-0.044, -0.092, side * 0.009]], [0.006, 0.011, 0.013, 0.009, 0.002], 6); }
    const long = [], r1 = []; for (let i = 0; i <= 22; i++) { const v = i / 22; long.push([0.2 * Math.sin(v * 2.4) + 0.06 * v - 0.95 * v * v, 0.06 * v + 0.17 * Math.sin(v * 2.6) - 0.09 * v * v, side * (0.02 + 0.5 * v - 0.1 * v * v)]); r1.push(0.0048 * (1 - 0.72 * v)); }
    limb(SH.ant, 0, side, [X0 - 0.035, 0.004, side * 0.016], long, r1, 4);
    for (const [k, len] of [[1, 0.42], [2, 0.32]]) { const p = [], r2 = []; for (let i = 0; i <= 10; i++) { const v = i / 10; p.push([len * v, 0.09 * k * v * v + 0.02 * v, side * (0.06 * k * v)]); r2.push(0.0042 * (1 - 0.7 * v)); } limb(SH.ant, k, side, [X0 - 0.03, 0.01, side * 0.01], p, r2, 4); }
  }
  // Tail fan: telson and two pairs of uropods, thin blades.
  for (const [k, spread] of [[0, 0], [1, 0.38], [1, -0.38], [2, 0.78], [2, -0.78]]) g.grid(5, 7, (u, v) => { const w = (u - 0.5) * 2, len = 0.13 - k * 0.012, wd = (k ? 0.03 : 0.018) * Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.86)) ** 0.7, x = -len * v, z = wd * w; const c = Math.cos(spread), q = Math.sin(spread); return { position: [x * c - z * q * 0.0, -0.014 * w * w, x * -q + z * c], normal: [0, 1, 0], aux: [SH.fan, k, v, Math.sign(spread)], base: [X0 - 0.955, 0, 0, w] }; });
  // Rostrum, then the armoured body last so it blends over the far limbs.
  g.tube([[0.33, 0.058, 0], [0.39, 0.05, 0], [0.46, 0.047, 0], [0.53, 0.054, 0], [0.575, 0.066, 0]], [0.012, 0.013, 0.009, 0.005, 0.0008], 6, (v) => ({ aux: [SH.body, 0.02, 0.4, 0] }), 0.5);
  const f = (s, a) => { const k = seg(s), r = sR(s) * (1 + 0.15 * k ** 2.2 - 0.05 * (1 - k) ** 8 * (s > 0.41 && s < 0.95 ? 1 : 0)), c = Math.cos(a), q = Math.sin(a), low = c < 0 ? 1 + (0.18 + 0.16 * Math.sin(Math.PI * k)) * sstep(0.4, 0.5, s) * (1 - sstep(0.8, 0.95, s)) : 1; return [X0 - s, r * 1.1 * c * low, r * 0.84 * q]; };
  g.grid(66, 22, (t, u) => { const s = Math.max(0.001, t), a = u * Math.PI * 2, T = sub(f(Math.max(0.0005, s - 0.004), a), f(Math.min(1, s + 0.004), a)), B = sub(f(s, a + 0.03), f(s, a - 0.03)); return { position: f(s, a), normal: norm(cr(B, T)), aux: [SH.body, s, u, 0], base: [0, 0, 0, seg(s)] }; });
  fixNormals(g); return g.build();
}
function fixNormals(g) { // body normals must point away from the axis
  const { position: p, normal: n, aux: a } = g.d; for (let i = 0; i < g.n; i++) if (a[i * 4] === SH.body && n[i * 3 + 1] * p[i * 3 + 1] + n[i * 3 + 2] * p[i * 3 + 2] < -1e-6) for (let k = 0; k < 3; k++) n[i * 3 + k] *= -1;
}
export function shrimpInner() { // what shows through: gut, stomach, eggs, and the solid black eyes
  const g = new Geo(SPEC);
  for (const side of [1, -1]) { g.tube([[0.345, 0.03, side * 0.02], [0.37, 0.034, side * 0.036]], [0.007, 0.01], 6, () => ({ aux: [SH.body, 0, 0, side] })); g.ball([0.374, 0.036, side * 0.042], 0.0175, 12, 8, (n) => ({ aux: [SH.eye, 0, 0, side], normal: n })); }
  const p = [], r = []; for (let i = 0; i <= 26; i++) { const s = 0.2 + (i / 26) * 0.74; p.push([X0 - s, sR(s) * 0.62, 0]); r.push(0.0085 * (1 - 0.5 * i / 26)); } g.tube(p, r, 6, (v) => ({ aux: [SH.gut, v, 0, 0] }));
  g.ball([X0 - 0.17, 0.012, 0], [0.055, 0.03, 0.026], 12, 8, (n) => ({ aux: [SH.gut, 0, 1, 0] }));
  g.ball([X0 - 0.26, 0.048, 0], [0.075, 0.02, 0.034], 12, 8, (n) => ({ aux: [SH.eggs, 0, 0, 0] })); // saddle
  for (let i = 0; i < 24; i++) { const u = i / 24, a = i * 2.4; g.ball([X0 - 0.47 - u * 0.24, -0.074 + Math.sin(a) * 0.012, Math.cos(a) * 0.024], [0.0145, 0.0125, 0.0125], 6, 4, (n) => ({ aux: [SH.eggs, 1, u, 0], normal: n })); }
  return g.build();
}
export const shrimpPose = (st) => {
  const P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), B = attribute('base', 'vec4');
  const s2 = st(2).toVar(), s3 = st(3).toVar(), s4 = st(4), seed = st(5).w;
  const is = (k) => abs(A.x.sub(k)).lessThan(0.5), idx = A.y, v = A.z, side = A.w;
  const o = P.toVar(), n = N0.toVar(), base = vec3(0).toVar();
  const limb = is(SH.leg).or(is(SH.claw)).or(is(SH.swim)).or(is(SH.ant)).or(is(SH.fan)).toVar();
  // Rippling walk: neighbours a third of a cycle apart, left and right opposed.
  const wp = s2.x.add(idx.mul(2.09)).add(side.mul(1.57));
  // A foot stays put for six tenths of the cycle while the body passes over it, then swings forward through the water.
  const ph = fract(wp.div(6.2832)).toVar(), air = ph.sub(0.6).div(0.4).clamp(0, 1).toVar();
  const swing = mix(ph.div(0.6).clamp(0, 1).mul(-2).add(1), 1, smoothstep(0, 1, air)).mul(0.5).mul(s2.y), lift = sin(air.mul(3.1416)).mul(0.4).mul(s2.y).mul(side);
  const splay = s2.w.mul(0.5);
  // Claws alternate between the ground and the mouth and never stop.
  const pk = sin(s3.x.add(side.mul(1.57)).add(idx.mul(1.3))).mul(0.5).add(0.5), pick = mix(float(-0.25), 0.75, pk).mul(s3.y);
  const beat = sin(s3.z.sub(idx.mul(-1.0))).mul(mix(0.22, 0.95, s2.w)).add(mix(0.0, -0.35, s2.w));
  const at = sin(s3.x.mul(0.11).add(side.mul(1.9)).add(idx.mul(2.1)).add(seed.mul(20))).mul(0.22).add(sin(s3.x.mul(0.043).add(side.mul(0.7)).add(seed.mul(9))).mul(0.3));
  const az = select(is(SH.leg), swing.sub(splay), select(is(SH.claw), pick, select(is(SH.swim), beat, select(is(SH.ant), at.mul(v).mul(0.9).add(s2.w.mul(-0.1)), 0)))).toVar();
  const ax = select(is(SH.leg), lift.negate().add(splay.mul(side).mul(0.5)), 0).toVar();
  const ay = select(is(SH.ant), sin(s3.x.mul(0.07).add(side.mul(2.6)).add(idx)).mul(0.3).mul(v), select(is(SH.fan), side.mul(s2.w.mul(-0.1).add(s2.z.mul(0.25))), 0)).toVar();
  o.assign(select(limb, ry(rx(rz(o, az), ax), ay), o)); n.assign(select(limb, ry(rx(rz(n, az), ax), ay), n)); base.assign(select(limb, B.xyz, vec3(0)));
  // Berried and saddle parts vanish when the animal has none.
  o.assign(select(is(SH.eggs), mix(vec3(P.x, select(idx.lessThan(0.5), 0.02, -0.05), 0), o, select(idx.lessThan(0.5), s4.z, s4.w)), o));
  const p = base.add(o).toVar();
  // Abdomen curls down as a circular arc behind the third segment.
  const xb = -0.03, d = float(xb).sub(p.x).max(0).toVar(), dn = select(limb, float(xb).sub(base.x).max(0), d).toVar();
  const k = s2.z.mul(4.6).add(0.5).toVar(), th = k.mul(dn).toVar();
  const c = cos(th).toVar(), q = sin(th).toVar();
  const cx = float(xb).sub(q.div(k)), cy = c.sub(1).div(k);
  const ox = select(limb, o.x, 0), y = p.y;
  const bent = vec3(cx.add(ox.mul(c)).sub(q.mul(y)), cy.add(ox.mul(q)).add(c.mul(y)), p.z);
  const on = dn.greaterThan(0);
  const bn = vec3(n.x.mul(c).sub(n.y.mul(q)), n.x.mul(q).add(n.y.mul(c)), n.z);
  return place(st, select(on, bent, p), select(on, bn, n));
};
export const shrimpSurface = (rig, base, inner) => () => {
  const P = varying(attribute('position', 'vec3')), A = varying(attribute('aux', 'vec4')), B = varying(attribute('base', 'vec4')), s4 = varying(rig.state(base)(4)), s5 = varying(rig.state(base)(5));
  const is = (k) => abs(A.x.sub(k)).lessThan(0.3), tint = s4.x, clear = s4.y; // tint 0 amano, 1 cherry, 2 cast shell
  const { N, s: sg } = facing(), V = normalize(cameraPosition.sub(positionWorld));
  if (inner) {
    const c = select(is(SH.eye), vec3(0.004), select(is(SH.gut), mix(color(0x3a2414), color(0x1c120a), A.y), select(A.y.lessThan(0.5), color(0x5e5a1c), mix(color(0xb9a63a), color(0x6d6a24), hash(A.z.mul(97)))))).toVar();
    return { color: mix(c, color(0x9a7a60), select(is(SH.body), 1, 0)), roughness: select(is(SH.eye), 0.1, 0.5), solid: true, normal: N };
  }
  const k = multi({ c: 'vec3', a: 'float', seam: 'float', rel: 'float' }, () => {
    const s = A.y.toVar(), u = A.z.toVar(), body = is(SH.body).toVar();
    const up = cos(u.mul(6.2832)).toVar();
    const am = mix(color(0x8f866e), color(0x7a7058), up.mul(0.5).add(0.5)).toVar();
    // Rust dots in rows, longer dashes low on the flank.
    const q = vec2(s.mul(30), abs(u.sub(0.5)).mul(17)).toVar(), i = floor(q), f = fract(q).sub(0.5), h = hash(i.x.mul(31).add(i.y.mul(7)).add(11));
    const dash = mix(1, 0.42, smoothstep(5.2, 2.5, i.y));
    const dots = smoothstep(0.36, 0.2, length(f.mul(vec2(dash, 1.25)).add(vec2(h.sub(0.5), 0).mul(0.3)))).mul(step(0.22, h)).toVar();
    am.assign(mix(am, color(0x7a3b2a), dots.mul(0.8))); am.assign(mix(am, color(0xe6dcc4), smoothstep(0.96, 0.995, up).mul(0.6)));
    const mott = n3(s.mul(26), u.mul(16), s5.w.mul(30)).toVar(), fine = n3(s.mul(110), u.mul(70), s5.w.mul(3));
    const ch = mix(color(0x7a241e), color(0x6e0505), smoothstep(0.7, 0.05, clear)).toVar();
    ch.mulAssign(mott.mul(0.4).add(fine.mul(0.3)).add(0.95)); ch.assign(mix(ch, vec3(0.05, 0.002, 0.003), smoothstep(0.22, 0.5, fine).mul(0.5))); // pigment sits in grains ch.assign(mix(ch, color(0x7c2a20), smoothstep(0.965, 0.995, up).mul(0.3)));
    const c = select(tint.greaterThan(1.5), color(0xd8dccf), select(tint.greaterThan(0.5), ch, am)).toVar();
    const seam = smoothstep(0.72, 0.97, B.w).mul(select(body, 1, 0)).toVar(); // overlapping shell plates
    c.mulAssign(float(1).sub(seam.mul(0.6)));
    const limbC = select(tint.greaterThan(0.5), ch.mul(0.95), mix(color(0xc9bda0), color(0x9a6a4a), step(0.8, fract(A.z.mul(5)))));
    c.assign(select(body, c, select(tint.greaterThan(1.5), c, limbC)));
    const fan = is(SH.fan); c.assign(mix(c, mix(c, color(0x5a3a5c), 0.4), select(fan, smoothstep(0.75, 1, A.z), 0)));
    const rim = float(1).sub(abs(dot(N, V))).toVar();
    // A clear shell gets denser where the eye grazes it.
    const solid = mix(float(0.95), 0.36, clear).mul(mix(mix(0.93, 0.62, clear), 1, smoothstep(0.32, 0.46, s))).toVar(); // the carapace is the clearest part
    const a = solid.add(rim.mul(rim).mul(0.5)).add(dots.mul(0.4).mul(select(tint.lessThan(0.5), 1, 0))).add(seam.mul(0.2)).toVar();
    a.subAssign(smoothstep(-0.1, -0.45, mott.add(fine.mul(0.6))).mul(select(tint.greaterThan(0.5), 0.3, 0.12))); // thin places between the grains let light in
    a.assign(select(body, a, select(is(SH.ant), 0.85, select(fan, mix(0.75, 0.45, clear), mix(0.95, 0.6, clear)))));
    a.assign(select(tint.greaterThan(1.5), a.mul(0.5), a));
    const rel = n3(s.mul(60), u.mul(40), 2).mul(0.06).add(fine.mul(0.07));
    return { c, a: a.clamp(0, 0.98), seam, rel };
  });
  return {
    color: k.c, alpha: k.a, depthWrite: true, roughness: k.seam.mul(0.2).add(0.27).add(k.rel.mul(0.9)), translucency: k.c.mul(clear.mul(0.5).add(0.05)),
    normal: normalize(N.mul(sg).add(vec3(k.rel, float(0.14).add(k.rel), k.rel))).mul(sg),
    mask: A.x.greaterThan(0.5).or(dot(N, cameraPosition.sub(positionWorld)).greaterThan(-0.02)),
  };
};

// ================= zebra nerite =================
export function snailGeo() {
  const g = new Geo(SPEC), turns = 2.35 * 2 * Math.PI, b = 0.235, D = 0.4, R = 0.52, yaw = -0.6;
  const f = (th, ph) => { const k = Math.exp(b * (th - turns)), r = R * (1 + 0.008 * Math.sin(th * 34)), c = D + r * Math.cos(ph), a = th - turns + Math.PI; const x = c * Math.cos(a) * k + D * 0.62, y = c * Math.sin(a) * k, z = (0.5 + r * 1.02 * Math.sin(ph)) * k - 0.5; return [x * Math.cos(yaw) + z * Math.sin(yaw), y * 0.92 + 0.1, z * Math.cos(yaw) - x * Math.sin(yaw)]; };
  const sc = 0.62;
  g.grid(120, 30, (u, v) => { const th = turns * (0.12 + 0.88 * u), ph = v * Math.PI * 2; const A = sub(f(th + 0.01, ph), f(th - 0.01, ph)), B = sub(f(th, ph + 0.01), f(th, ph - 0.01)); const p = f(th, ph), k = Math.exp(b * (th - turns)); const cen = [0, 0, 0]; return { position: p.map((x) => x * sc), normal: norm(cr(A, B)), aux: [0, th, ph, k], base: [0, 0, 0, 0] }; });
  // Foot, snout and tentacles.
  g.ball([0.02, 0.05, 0], [0.5, 0.075, 0.25], 28, 12, (n) => ({ aux: [1, n[0], n[1], n[2]], base: [0, 0, 0, 0] }));
  g.ball([0.44, 0.09, 0], [0.12, 0.07, 0.11], 16, 10, (n) => ({ aux: [1, 1, n[1], n[2]] }));
  for (const side of [1, -1]) { const p = [], r = []; for (let i = 0; i <= 12; i++) { const v = i / 12; p.push([0.34 * v, 0.06 * v - 0.1 * v * v, side * 0.24 * v]); r.push(0.016 * (1 - 0.82 * v)); } g.tube(p, r, 6, (v) => ({ aux: [2, v, 0, side], base: [0.48, 0.1, side * 0.07, 0] })); }
  return g.build();
}
export const snailPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), B = attribute('base', 'vec4'), w = st(2).toVar();
  const shell = A.x.lessThan(0.5), ten = A.x.greaterThan(1.5);
  const rock = w.z, hs = rz(rx(P, rock.mul(0.7)), rock), hn = rz(rx(N, rock.mul(0.7)), rock);
  const drop = vec3(0, w.y.mul(-0.05), 0);
  const sway = sin(w.x.mul(1.9).add(A.w.mul(1.4)).sub(A.y.mul(1.6))).mul(0.35).mul(A.y);
  const out = ry(P, sway).mul(float(1).sub(w.y.mul(0.95))).add(B.xyz.mul(vec3(float(1).sub(w.y.mul(0.45)), 1, 1)));
  // A slow wave of contraction runs along the sole.
  const foot = P.mul(vec3(float(1).sub(w.y.mul(0.5)), 1, float(1).sub(w.y.mul(0.35)))).add(vec3(0, 0, sin(P.x.mul(16).sub(w.x.mul(3))).mul(P.z).mul(0.05)));
  return place(st, select(shell, hs.add(drop), select(ten, out, foot)), select(shell, hn, N));
};
export const snailSurface = (rig, base) => () => {
  const P = varying(attribute('position', 'vec3')), A = varying(attribute('aux', 'vec4')), seed = varying(rig.state(base)(5)).w;
  const { N, s: sg } = facing(), shell = A.x.lessThan(0.4);
  const c = Fn(() => {
    const th = A.y, ph = A.z, wob = n3(th.mul(1.2), ph.mul(2.6), seed.mul(20)).mul(0.5).add(n3(th.mul(4), ph.mul(7), seed.mul(5)).mul(0.13));
    const zig = abs(fract(ph.mul(1.75).add(seed)).sub(0.5)).mul(1.15); // black zigzags across the growth direction
    const w = th.mul(3.1).add(zig).add(wob), f = abs(fract(w).sub(0.5));
    const px = fwidth(w), k = smoothstep(float(0.24).add(px), float(0.24).sub(px).max(0), f.add(n3(th.mul(9), ph.mul(5), 3).mul(0.05)));
    const gold = mix(color(0x94701f), color(0xa98a40), n3(th.mul(3), ph.mul(3), 7).mul(0.5).add(0.5));
    const o = mix(gold, color(0x17120c), k).toVar();
    o.mulAssign(n3(th.mul(40), ph.mul(3), 1).mul(0.12).add(0.95)); // growth lines
    o.assign(mix(o, color(0xd9d2c0), smoothstep(0.2, 0.09, A.w).mul(0.85))); // eroded tip
    const foot = mix(color(0x6d6a60), color(0x34322e), n3(P.x.mul(30), P.z.mul(30), seed.mul(9)).mul(0.5).add(0.5));
    return select(shell, o, foot);
  })();
  return { color: c, roughness: select(shell, 0.24, 0.42), normal: normalize(N.mul(sg)).mul(sg) };
};

// ================= mimic poison frog =================
export const FROG_RIDE = 0.3;
export function frogGeo() {
  const make = (leap) => {
    const g = new Geo({ ...SPEC, normal: 3 }), tilt = leap ? 0.12 : 0.42, ct = Math.cos(tilt), sn = Math.sin(tilt);
    const body = (p) => { const x = p[0] + 0.42, y = p[1] + 0.06; return [x * ct - y * sn - 0.42, x * sn + y * ct - (leap ? 0.06 : 0.14), p[2]]; };
    const turn = (n) => [n[0] * ct - n[1] * sn, n[0] * sn + n[1] * ct, n[2]];
    // Blunt wedge of a head, a slight neck, a narrow waist and the sacral hump where the hip bones push up.
    const xs = [0, 0.03, 0.09, 0.17, 0.25, 0.33, 0.42, 0.55, 0.68, 0.8, 0.92, 1];
    const W = curve(xs, [0.045, 0.075, 0.115, 0.15, 0.163, 0.15, 0.155, 0.152, 0.148, 0.118, 0.06, 0.015]), T = curve(xs, [0.028, 0.048, 0.072, 0.09, 0.096, 0.098, 0.108, 0.128, 0.142, 0.11, 0.055, 0.01]), L = curve(xs, [0.02, 0.04, 0.056, 0.066, 0.078, 0.09, 0.115, 0.14, 0.135, 0.11, 0.06, 0.01]);
    const EYE = [0.235, 0.07, 0.112], ER = 0.05; // set into the side of the skull
    const f = (s, a) => {
      const c = Math.cos(a), q = Math.sin(a), k = sstep(0.42, 0.2, s), e = 0.9 - 0.32 * k, x = 0.48 - s * 0.98; // the head is flat on top with a hard edge from nostril to eye
      let y = c > 0 ? T(s) * c ** e : -L(s) * (-c) ** 0.85, z = W(s) * Math.sign(q) * Math.abs(q) ** (0.92 - 0.2 * k);
      const g2 = (u, m, w) => Math.exp(-(((u - m) / w) ** 2)), az = Math.abs(z);
      if (c > 0) y += 0.02 * g2(s, 0.68, 0.07) * g2(az, 0.055, 0.022) - 0.012 * g2(s, 0.62, 0.16) * g2(az, 0, 0.028) + 0.022 * g2(x, EYE[0], 0.055) * g2(az, EYE[2] - 0.012, 0.045);
      z *= 1 + 0.02 * g2(s, 0.31, 0.02) * (Math.abs(q) > 0.8 ? 1 : 0) - 0.05 * g2(s, 0.075, 0.05) * sstep(0.2, 0.7, c); // loreal hollow
      return [x, y, z];
    };
    g.grid(84, 48, (s, u) => { const a = u * 6.28318, S = Math.min(0.998, Math.max(0.002, s)); let n = norm(cr(sub(f(S, a + 0.03), f(S, a - 0.03)), sub(f(S - 0.002, a), f(S + 0.002, a)))); if (n[1] * Math.cos(a) + n[2] * Math.sin(a) < 0) n = n.map((x) => -x); const p = f(S, a), th = Math.exp(-(((s - 0.17) / 0.07) ** 2)) * sstep(0.2, 0.9, -Math.cos(a)); return { position: body(p), normal: turn(n), aux: [0, th, 0, 1 - sstep(0.24, 0.42, s)], base: [...p, 0] }; });
    for (const side of [1, -1]) {
      const E = [EYE[0], EYE[1], side * EYE[2]], e = body(E); g.ball(e, ER, 26, 18, (n) => ({ aux: [1, 0, 0, 1], base: [n[0], n[1], n[2], side], normal: n }));
      // Lids: an upper hood and a thinner lower rim, open towards the side.
      for (const [r0, open, up] of [[0.0575, 0.98, 1], [0.0555, 1.12, -1]]) g.grid(22, 7, (u, v) => { const b = u * Math.PI, ph = open + v * (1.75 - open), d = [Math.cos(b) * Math.sin(ph), up * Math.sin(b) * Math.sin(ph), Math.cos(ph)], q0 = norm([d[0], d[1] + 0.06, d[2]]), n = [q0[0], q0[1], q0[2] * side], r = r0 - 0.005 * (1 - v) ** 3, p = [E[0] + n[0] * r * 1.08, E[1] + n[1] * r, E[2] + n[2] * r]; return { position: body(p), normal: turn(n), aux: [0, 0, 0, 1], base: [...p, 0] }; });
      const limb = (pts, r, v0) => g.tube(smooth(pts, 6), smooth(r.map((x) => [x]), 6).map((x) => x[0]), 10, (v) => ({ aux: [2, 0, v, 0], base: [v * 3 + v0, side, 0, 0] }));
      const toes = (c, dir, n, len, yaw0) => { for (let i = 0; i < n; i++) { const a = yaw0 + (i / (n - 1) - 0.5) * 1.7, l = len * (n === 4 ? [0.72, 0.85, 1.1, 0.8][i] : [0.55, 0.75, 1, 1.25, 0.9][i]), d = [Math.cos(a) * dir, leap ? -0.15 : 0, Math.sin(a) * side]; const t = [c[0] + d[0] * l, c[1] + d[1] * l - 0.004, c[2] + d[2] * l]; const m = mixp(c, t, 0.5); if (!leap) m[1] += 0.009; g.tube([c, m, mixp(c, t, 0.85), t], [0.0125, 0.0095, 0.008, 0.012], 6, (v) => ({ aux: [2, 0, 1, 0], base: [6 + v, side, 0, 0] })); g.ball(t, [0.0185, 0.008, 0.0195], 10, 6, (n2) => ({ aux: [2, 0, 1, 0], base: [7, side, 0, 0], normal: n2 })); } };
      const sh = body([0.12, -0.035, side * 0.115]), hp = body([-0.33, 0.01, side * 0.075]);
      const hand = leap ? [0.02, -0.16, side * 0.2] : [0.2, -FROG_RIDE + 0.02, side * 0.2], foot = leap ? [-1.25, -0.2, side * 0.15] : [-0.06, -FROG_RIDE + 0.02, side * 0.31];
      const elbow = leap ? [0.02, -0.12, side * 0.24] : [0.045, -0.12, side * 0.245], wrist = mixp(elbow, hand, 0.86);
      limb([sh, mixp(sh, elbow, 0.5), elbow, mixp(elbow, hand, 0.4), wrist, hand], [0.04, 0.033, 0.026, 0.028, 0.016, 0.016], 0); toes(hand, 1, 4, 0.085, 0.25);
      // Folded Z: thigh forward, shank back, long foot forward again.
      const knee = leap ? [-0.66, -0.08, side * 0.2] : [-0.03, -0.09, side * 0.285], heel = leap ? [-0.98, -0.12, side * 0.13] : [-0.41, -0.235, side * 0.215];
      limb([hp, mixp(hp, knee, 0.45), mixp(hp, knee, 0.88), knee, mixp(knee, heel, 0.35), mixp(knee, heel, 0.9), heel, mixp(heel, foot, 0.5), foot], [0.058, 0.06, 0.034, 0.03, 0.037, 0.02, 0.021, 0.0165, 0.017], 1); toes(foot, leap ? -1 : 1, 5, 0.12, 0.2);
    }
    return g;
  };
  const a = make(false), b = make(true); a.spec = { ...a.spec, leap: 3 }; a.d.leap = b.d.position; return a.build();
}
const smooth = (p, k) => { // Catmull-Rom through the joints
  const o = [], n = p.length;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) {
    const t = j / k, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n - 1, i + 2)];
    o.push(b.map((_, q) => { const cr3 = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); return cr3 * 0.6 + (b[q] + (c[q] - b[q]) * t) * 0.4; }));
  }
  o.push(p[n - 1]); return o;
};
export const frogPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), Q = attribute('leap', 'vec3'), w = st(2).toVar();
  const p = mix(P, Q, w.x).toVar(), trunk = A.x.lessThan(1.5);
  p.y.subAssign(select(trunk, w.y.mul(0.07), 0));
  p.addAssign(vec3(0.03, -0.055, 0).mul(A.y).mul(w.z)); // throat
  p.y.addAssign(select(trunk, sin(st(3).x).mul(0.004), 0));
  const h = A.w.mul(select(trunk, 1, 0)).mul(w.w), pv = vec3(0.12, 0, 0);
  p.assign(ry(p.sub(pv), h).add(pv)); return place(st, p, ry(N, h));
};
export const frogSurface = (rig, base) => () => {
  const A = varying(attribute('aux', 'vec4')), B = varying(attribute('base', 'vec4')), s5 = varying(rig.state(base)(5)), P0 = varying(attribute('position', 'vec3'));
  const { N, s: sg } = facing();
  const k = multi({ c: 'vec3', r: 'float', g: 'vec3' }, () => {
    const eye = abs(A.x.sub(1)).lessThan(0.3), limb = A.x.greaterThan(1.6);
    const wob = n3(B.x.mul(7), s5.w.mul(30), 1).mul(0.02), z = B.z.add(wob);
    const topS = smoothstep(-0.05, 0.03, B.y);
    const lines = smoothstep(0.026, 0.017, abs(z)).mul(smoothstep(0.47, 0.42, B.x)).max(smoothstep(0.026, 0.017, abs(abs(z).sub(0.105).sub(B.x.mul(-0.03))))).mul(topS).max(smoothstep(0.02, 0.012, abs(B.y.add(0.035))).mul(smoothstep(0.1, 0.4, B.x)));
    const net = mx_worley_noise_float(vec3(B.x.mul(9), B.y.mul(4).add(B.z.mul(26)), s5.w.mul(10).add(A.z)));
    const blue = mix(vec3(0.004), color(0x4fa6a0).mul(0.8), smoothstep(0.6, 0.45, net));
    const belly = mix(color(0x0e0d0b), color(0x4fa6a0), smoothstep(-0.04, -0.09, B.y).mul(smoothstep(0.62, 0.45, mx_worley_noise_float(vec3(B.xyz.mul(vec3(13, 13, 16)))))));
    const skin = mix(belly, color(0xf2b31b).mul(0.42), lines);
    const legNet = mx_worley_noise_float(vec3(P0.x.mul(17), P0.y.mul(17).add(B.y.mul(3)), P0.z.mul(17).add(s5.w.mul(10))));
    const leg = mix(color(0x4fa6a0).mul(0.75), vec3(0.006), smoothstep(0.3, 0.46, legNet));
    // Almost black eye: a dark bronze iris around a horizontal pupil.
    const ed = vec2(B.x.mul(0.8), B.y.mul(1.25)), ir = length(ed);
    const c = select(eye, mix(vec3(0.0008), vec3(0.028, 0.014, 0.005), smoothstep(0.34, 0.42, ir).mul(smoothstep(0.85, 0.6, ir))), select(limb, leg, skin));
    const gp = select(limb, P0, B.xyz).mul(62).toVar(), near = smoothstep(0.5, 0.15, fwidth(gp.x).max(fwidth(gp.y)).max(fwidth(gp.z)));
    const g = vec3(n3(gp.x, gp.y, gp.z), n3(gp.x, gp.y.add(17), gp.z), n3(gp.x, gp.y, gp.z.add(31))).mul(select(eye, 0, 0.42)).mul(near); // fine wet granules
    return { c, r: select(eye, 0.05, 0.27), g };
  });
  return { color: k.c, roughness: k.r, solid: true, normal: normalize(N.add(k.g)) };
};

// ================= glasswing butterfly =================
export function butterflyGeo() {
  const g = new Geo(SPEC);
  g.tube([[0.2, 0, 0], [0.16, 0.005, 0], [0.05, 0.01, 0], [-0.1, 0, 0], [-0.3, -0.03, 0]], [0.02, 0.035, 0.04, 0.025, 0.012], 8, (v) => ({ aux: [0, v, 0, 0] }));
  for (const side of [1, -1]) {
    g.tube([[0.18, 0.01, side * 0.01], [0.3, 0.05, side * 0.06], [0.44, 0.07, side * 0.13]], [0.004, 0.003, 0.006], 4, (v) => ({ aux: [0, v, 0, 0] }));
    // Outline of each wing as angle from the body axis against length.
    for (const [w, a0, a1, L] of [[0, 0.42, 1.55, curve([0, 0.25, 0.55, 0.8, 1], [0.86, 0.88, 0.66, 0.52, 0.42])], [1, 1.45, 2.75, curve([0, 0.3, 0.6, 1], [0.44, 0.56, 0.54, 0.36])]])
      g.grid(14, 8, (t, v) => { const a = a0 + (a1 - a0) * t, l = L(t) * v; return { position: [Math.cos(a) * l + (w ? -0.04 : 0.06), w ? -0.004 : 0.004, side * (Math.sin(a) * l + 0.012)], normal: [0, 1, 0], aux: [1 + w, v, t, side], base: [0, 0, 0, 0] }; });
  }
  return g.build();
}
export const butterflyPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), w = st(2);
  const wing = A.x.greaterThan(0.5), ang = w.x.sub(select(A.x.greaterThan(1.5), 0.12, 0)).add(A.y.mul(A.y).mul(w.y)).mul(A.w);
  return place(st, select(wing, rx(P, ang.negate()), P), select(wing, rx(N, ang.negate()), N));
};
export const butterflySurface = () => () => {
  const A = varying(attribute('aux', 'vec4')), { N, s } = facing();
  const k = multi({ c: 'vec3', a: 'float' }, () => {
    const wing = A.x.greaterThan(0.6), v = A.y, t = A.z, fore = A.x.lessThan(1.4);
    const edge = max(smoothstep(0.82, 0.9, v), max(smoothstep(0.08, 0.03, t), smoothstep(0.95, 0.985, t).mul(0.6)));
    const vein = smoothstep(0.06, 0.02, abs(fract(t.mul(6)).sub(0.5))).mul(smoothstep(0.1, 0.3, v)).max(smoothstep(0.025, 0.01, abs(v.sub(0.45))));
    const bar = select(fore, smoothstep(0.05, 0.03, abs(v.sub(0.72).add(t.mul(0.2)))).mul(smoothstep(0.5, 0.35, t)), 0);
    const c = mix(mix(color(0xb8c4cc), color(0x3a2010), vein), color(0x5a2e18), edge); 
    const a = max(max(edge.mul(0.93), vein.mul(0.8)), 0.07).max(bar.mul(0.9));
    return { c: select(wing, mix(c, color(0xf4f1ea), bar), color(0x2a1a12)), a: select(wing, a, 1) };
  });
  return { color: k.c, alpha: k.a, roughness: float(0.35), translucency: k.c.mul(0.5), normal: N };
};

// ================= loose bits: flakes, wafers, flies, sand puffs, bubbles, springtails =================
export const BIT = { flake: 0, wafer: 1, insect: 2, sand: 3, bubble: 4, springtail: 5, shade: 6 };
export function bitGeo() { const g = new Geo(SPEC); g.ball([0, 0, 0], 0.5, 14, 8, (n) => ({ aux: [Math.atan2(n[2], n[0]), n[1], 0, 0], normal: n })); return g.build(); }
export const bitPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), kind = st(2).x, seed = st(5).w;
  const is = (k) => abs(kind.sub(k)).lessThan(0.5), a = attribute('aux', 'vec4').x;
  const flake = is(BIT.flake).or(is(BIT.sand));
  const rag = sin(a.mul(3).add(seed.mul(40))).mul(0.14).add(sin(a.mul(5).add(seed.mul(17))).mul(0.12)).add(1);
  const s = select(flake, vec3(rag, 0.07, rag.mul(0.8)), select(is(BIT.wafer), vec3(1, 0.36, 1), select(is(BIT.insect), vec3(1, 0.5, 0.45), select(is(BIT.springtail), vec3(1, 0.42, 0.42), vec3(1)))));
  const p = select(is(BIT.shade), vec3(P.x, 0, P.z.mul(st(2).z)), P.mul(s)).toVar(); p.y.addAssign(select(flake, sin(P.x.mul(5).add(seed.mul(9))).mul(0.06), 0));
  return place(st, p, N.div(s.max(0.05)));
};
export const bitSurface = (rig, base) => () => {
  const s2 = varying(rig.state(base)(2)), s5 = varying(rig.state(base)(5)), P = varying(attribute('position', 'vec3')), { N, s } = facing(), V = normalize(cameraPosition.sub(positionWorld));
  const is = (k) => abs(s2.x.sub(k)).lessThan(0.3), h = s5.w;
  const flake = select(h.lessThan(0.33), color(0xb5402a), select(h.lessThan(0.6), color(0xc98a34), select(h.lessThan(0.8), color(0x6d7a34), color(0x8a5a34)))).mul(n3(P.x.mul(18), P.z.mul(18), h.mul(9)).mul(0.3).add(0.85));
  const c = select(is(BIT.flake), flake, select(is(BIT.wafer), color(0x4a5a2c).mul(n3(P.x.mul(22), P.y.mul(22), P.z.mul(22)).mul(0.4).add(0.8)), select(is(BIT.insect), color(0x17130f), select(is(BIT.sand), color(0xc9b48e), select(is(BIT.springtail), color(0xece9e0), vec3(0.8))))));
  const rim = pow(float(1).sub(abs(dot(N, V))), 2.2);
  const shade = is(BIT.shade), soft = P.x.mul(P.x).add(P.z.mul(P.z)).mul(4).oneMinus().max(0); // the dark place under a small animal
  return { color: select(shade, vec3(0), c), specular: select(shade, 0, 1), alpha: select(shade, soft.mul(soft).mul(s2.y), select(is(BIT.bubble), rim.mul(0.85).add(0.06), select(is(BIT.sand), s2.y.mul(0.8), 1))), depthWrite: false, roughness: select(is(BIT.bubble), 0.05, 0.6), translucency: select(is(BIT.flake), c.mul(0.5), select(is(BIT.bubble), vec3(0.4), vec3(0))), normal: N };
};

// ================= loose stones =================
export function grainGeo() {
  const g = new Geo(SPEC); g.ball([0, 0, 0], [0.5, 0.36, 0.42], 8, 5, (n) => ({ aux: [0, n[0], n[1], n[2]] })); return g.build();
}
export const grainPose = (st) => {
  const P = attribute('position', 'vec3'), k = st(5).w.mul(40), lump = sin(P.x.mul(7).add(k)).mul(0.13).add(sin(P.z.mul(9).add(k.mul(1.7))).mul(0.1)).add(1); // no two alike
  return place(st, P.mul(lump), attribute('normal', 'vec3'));
};
export const grainSurface = (rig, base) => () => {
  const c = varying(rig.state(base)(2)), h = varying(rig.state(base)(5)), P = varying(attribute('position', 'vec3')), N = normalize(normalWorldGeometry);
  const mott = n3(P.x.mul(9), P.z.mul(9).add(P.y.mul(5)), h.w.mul(30));
  return { color: c.xyz.mul(mott.mul(0.35).add(1)), roughness: float(0.55), specular: float(0.35), ao: smoothstep(-0.9, 0.5, N.y).mul(0.7).add(0.3), normal: normalize(N.add(vec3(mott, 0, mott.negate()).mul(0.12))), solid: true };
};
