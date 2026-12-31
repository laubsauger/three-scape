// Shrimp, nerite, frog, butterfly and loose bits: geometry, vertex poses and surfaces.
import {
  Fn, vec2, vec3, vec4, float, attribute, varying, color, mix, smoothstep, sin, cos, abs, select, normalize, dot, cross, exp, fract, floor, hash, step, max, min, pow, sign, length, fwidth,
  normalWorldGeometry, positionWorld, cameraPosition, mx_worley_noise_float, sqrt,
} from 'three/tsl';
import { ambientAt } from '../core/medium.js';
import { n3 } from './noise.js';
import { SCAPE as SC } from '../scapes/index.js';
import { Geo, multi, rot, curve, norm, sub, cr, sstep, mixp } from './rig.js';

const SPEC = { position: 3, normal: 3, aux: 4, base: 4 };
const rz = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z);
const rx = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a))));
const ry = (v, a) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
const place = (st, p, n) => { const a = st(0), q = st(1).toVar(); return { p: a.xyz.add(rot(q, p).mul(a.w)), n: rot(q, normalize(n)), t: rot(q, vec3(-1, 0, 0)) }; };
const facing = () => { const N = normalize(normalWorldGeometry), s = select(dot(N, cameraPosition.sub(positionWorld)).greaterThanEqual(0), 1, -1); return { N, s }; };

// ================= shrimp =================
// Length 1, head towards +x. Built stretched out; the pose bends it at the seven joints of the abdomen, so every plate stays stiff and slides over the next.
// aux: part, index or station, along or around, side (body: 0..1 along its own plate). base: hinge of a limb, w = how many joints lie in front of it.
export const SHRIMP_RIDE = 0.18; // the body axis above the ground, the length of a standing leg
const SH = { body: 0, leg: 1, claw: 2, swim: 3, ant: 4, eye: 5, fan: 6, gut: 7, eggs: 8, core: 9 };
const X0 = 0.4; // station 0 lies here
const JX = [0.03, -0.035, -0.12, -0.205, -0.285, -0.355, -0.475], JY = -0.005;
const REST = [-0.18, -0.08, 0.2, 0.26, 0.22, 0.04, -0.25]; // up to the hump at the third segment, then down, and the fan level again
const CURL = [0.15, 0.35, 0.7, 0.75, 0.6, 0.35, 0.3]; // the tail flip
const ARCH = [0.1, 0.18, 0.22, 0.22, 0.16, 0.12, 0], TAIL = [0, 0, 0, 0, 0.3, 0.3, 0.4], SIDE = [0.1, 0.14, 0.18, 0.18, 0.16, 0.14, 0.1]; // how a bend is shared out among the joints
const jointOf = (x) => JX.reduce((n, j) => n + sstep(0.045, -0.045, x - j), 0); // soft parts pass over a joint little by little
const PLATES = [ // the six segments: from, to, height of the back at both ends, half width at both ends, depth of the side flap
  [0.055, -0.045, 0.066, 0.07, 0.048, 0.05, 0.048], [-0.012, -0.132, 0.071, 0.073, 0.054, 0.054, 0.07], [-0.105, -0.218, 0.07, 0.067, 0.05, 0.047, 0.056],
  [-0.196, -0.297, 0.063, 0.057, 0.045, 0.041, 0.047], [-0.275, -0.365, 0.054, 0.048, 0.039, 0.034, 0.037], [-0.345, -0.487, 0.046, 0.034, 0.033, 0.024, 0.02],
].map(([a, b, ...r]) => [a, b, ...r.map((x) => x * 1.17)]);
const mixn = (a, b, t) => a + (b - a) * t;
/** A surface patch with normals from its own slope, pointing away from the body axis. */
const patch = (g, nu, nv, f, extra) => g.grid(nu, nv, (u, v) => {
  const e = 0.004, p = f(u, v), T = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), B = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
  let n = norm(cr(B, T)); if (n[1] * (p[1] + 0.02) + n[2] * p[2] < 0) n = n.map((x) => -x);
  return { position: p, normal: n, ...extra(u, v, p) };
});
export function shrimpShell() {
  const g = new Geo(SPEC);
  const limb = (part, idx, side, base, pts, radii, sides, flat = 1) => g.tube(pts, radii, sides, (v) => ({ aux: [part, idx, v, side], base: [...base, part === SH.swim ? idx + 1 : 0] }), flat);
  const finger = (idx, side, base, f, pts, radii, sides) => g.tube(pts, radii, sides, (v) => ({ aux: [SH.claw, idx, (f > 0 ? 1.1 : 1.3) + v * 0.1, side], base: [...base, 0] })); // the fingers carry their mark in v
  // Drawn from the inside out, so each clear layer blends over the one below: flesh, paddles, plates from the tail forward, legs.
  const cT = curve([-0.48, -0.36, -0.2, -0.05, 0.1, 0.24, 0.32, 0.352], [0.018, 0.034, 0.05, 0.056, 0.053, 0.048, 0.034, 0.002]), cB = curve([-0.48, -0.36, -0.2, -0.05, 0.1, 0.24, 0.32, 0.352], [0.014, 0.024, 0.036, 0.042, 0.05, 0.046, 0.03, 0.002]);
  patch(g, 34, 12, (u, v) => { const x = mixn(-0.48, 0.352, 1 - (1 - u) ** 1.25), a = v * Math.PI * 2, c = Math.cos(a); return [x, (c > 0 ? cT(x) : cB(x)) * c * 1.17, Math.sin(a) * cT(x) * 0.8]; }, (u, v, p) => ({ aux: [SH.core, X0 - p[0], v, 0], base: [0, 0, 0, jointOf(p[0])] }));
  for (let i = 0; i < 5; i++) for (const side of [1, -1]) { // a short stem and a leaf-shaped paddle
    const [a, b, , , w] = PLATES[i], k = 1 - i * 0.09; limb(SH.swim, i, side, [(a + b) / 2 - 0.005, -0.034 + i * 0.003, side * w * 0.5], [[0, 0, 0], [0.004, -0.02 * k, side * 0.006], [0, -0.034 * k, side * 0.009], [-0.012, -0.056 * k, side * 0.01], [-0.026, -0.078 * k, side * 0.009], [-0.036, -0.09 * k, side * 0.008]], [0.006, 0.0065, 0.009, 0.0135, 0.0105, 0.002], 6, 0.35);
  }
  for (const i of [5, 4, 3, 2, 0, 1]) { // the second flap lies over its neighbours on both sides, as in every shrimp of this family
    const [a, b, t0, t1, w0, w1, P] = PLATES[i], over = i === 1 ? 1.022 : 1;
    patch(g, 5, 18, (v, u) => {
      const w = u * 2 - 1, m = Math.abs(w), lip = (0.968 + 0.03 * sstep(0, 0.4, v) + 0.034 * Math.sin(Math.PI * v) - 0.006 * sstep(0.9, 1, v)) * over, T = mixn(t0, t1, v) * lip, W = mixn(w0, w1, v) * lip;
      const ph = Math.min(1, m / 0.6) * Math.PI / 2, t = Math.max(0, (m - 0.6) / 0.4), hang = P * (0.5 + 0.5 * Math.max(0, Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.86))) ** 0.6);
      return [mixn(a, b, v) + (i === 1 ? 0.014 * (0.5 - v) * -2 * t : 0), Math.cos(ph) * T - t * hang, Math.sign(w) * W * (Math.sin(ph) - 0.1 * t - 0.12 * t * t)];
    }, (v, u, p) => ({ aux: [SH.body, X0 - p[0], u, v], base: [0, 0, 0, i + 1] }));
  }
  // Tail fan: the pointed middle blade and two pairs of oval ones.
  for (const [k, spread] of [[2, 0.62], [2, -0.62], [1, 0.3], [1, -0.3], [0, 0]]) g.grid(6, 8, (u, v) => {
    const w = (u - 0.5) * 2, len = k ? 0.155 - k * 0.008 : 0.12, wd = (k ? 0.036 : 0.017) * (k ? Math.sin(Math.PI * Math.min(0.97, 0.14 + v * 0.83)) ** 0.6 : 1 - 0.6 * v), x = -len * v, z = wd * w, c = Math.cos(spread), q = Math.sin(spread);
    return { position: [x * c - z * q * 0.3, 0.01 - 0.004 * k - 0.012 * w * w - 0.01 * v * v, x * -q + z * c], normal: norm([0, 1, w * 0.5]), aux: [SH.fan, k + u * 0.9, v, Math.sign(spread)], base: [JX[6] - 0.004, 0, 0, 7] };
  });
  // Head shield with a slanting rear edge, the saw on the brow, and the two scales that shade the feelers.
  const hT = curve([0.0, 0.08, 0.16, 0.25, 0.32, 0.362], [0.0815, 0.084, 0.082, 0.075, 0.061, 0.045]), hB = curve([0.0, 0.1, 0.2, 0.3, 0.362], [0.058, 0.07, 0.071, 0.058, 0.035]), hW = curve([0.0, 0.1, 0.2, 0.3, 0.362], [0.06, 0.063, 0.062, 0.052, 0.037]);
  patch(g, 14, 22, (v, u) => {
    const w = u * 2 - 1, ph = w * 2.55, m = Math.abs(w), x = mixn(0.362 - 0.045 * m ** 3 - 0.016 * Math.exp(-(((m - 0.34) / 0.1) ** 2)), 0.005 + 0.05 * m * m, v), c = Math.cos(ph), lip = 1 + 0.02 * sstep(0.85, 1, v);
    return [x, (c > 0 ? hT(x) : hB(x)) * c * lip, Math.sin(ph) * hW(x) * lip];
  }, (v, u, p) => ({ aux: [SH.body, X0 - p[0], u, v * 0.93], base: [0, 0, 0, 0] }));
  g.tube([[0.26, 0.069, 0], [0.32, 0.059, 0], [0.365, 0.051, 0], [0.41, 0.049, 0], [0.445, 0.053, 0]], [0.008, 0.011, 0.0095, 0.006, 0.0008], 6, () => ({ aux: [SH.body, 0.03, 0.5, 0.2], base: [0, 0, 0, 0] }), 0.35);
  for (const side of [1, -1]) {
    g.tube([[0.335, -0.004, side * 0.024], [0.37, -0.004, side * 0.032], [0.405, -0.002, side * 0.034], [0.44, 0.002, side * 0.03]], [0.007, 0.0135, 0.0125, 0.002], 6, () => ({ aux: [SH.body, 0.03, 0.4, 0.2], base: [0, 0, 0, 0] }), 0.35);
    // Three pairs of walking legs: out to a raised knee, then down to a fine claw.
    for (let i = 0; i < 3; i++) {
      const x = 0.185 - i * 0.05, k = [0.075, 0.02, -0.055][i], y = -0.05, end = -SHRIMP_RIDE - y;
      limb(SH.leg, i, side, [x, y, side * 0.026], [[0, 0, 0], [k * 0.3, -0.014, side * 0.03], [k * 0.72, -0.012, side * 0.068], [k * 0.86, -0.024, side * 0.084], [k * 1.08, end * 0.62, side * 0.108], [k * 1.2, end * 0.93, side * 0.117], [k * 1.2 + 0.007, end, side * 0.117]], [0.0095, 0.0085, 0.0072, 0.0074, 0.005, 0.0036, 0.0012], 6);
    }
    // Two pairs of small picking arms, each with a pincer of two fingers.
    for (let i = 0; i < 2; i++) {
      const b = [0.262 - i * 0.034, -0.046, side * 0.02], q = i ? 1.12 : 1, t = [0.088 * q, -0.058 * q, side * 0.014];
      limb(SH.claw, i, side, b, [[0, 0, 0], [0.024, -0.03 * q, side * 0.02], [0.05, -0.04 * q, side * 0.026], [0.07 * q, -0.048 * q, side * 0.02], t], [0.0075, 0.0068, 0.0055, 0.0085, 0.006], 6);
      for (const f of [1, -1]) finger(i, side, b, f, [t, [t[0] + 0.016, t[1] - 0.004 + f * 0.0055, t[2] - side * 0.003], [t[0] + 0.029, t[1] - 0.011 + f * 0.0012, t[2] - side * 0.006]], [0.0042, 0.0034, 0.0008], 4);
    }
    limb(SH.claw, 2, side, [0.285, -0.036, side * 0.016], [[0, 0, 0], [0.03, -0.022, side * 0.012], [0.062, -0.024, side * 0.01], [0.09, -0.04, side * 0.004]], [0.0065, 0.0062, 0.005, 0.0015], 5); // mouth leg
    const long = [], r1 = []; for (let i = 0; i <= 24; i++) { const v = i / 24; long.push([0.2 * Math.sin(v * 2.4) + 0.06 * v - 0.95 * v * v, 0.06 * v + 0.17 * Math.sin(v * 2.6) - 0.09 * v * v, side * (0.02 + 0.5 * v - 0.1 * v * v)]); r1.push(0.003 * (1 - v) ** 0.8 + 0.0008); }
    limb(SH.ant, 0, side, [0.36, -0.004, side * 0.018], long, r1, 4);
    for (const [k, len] of [[1, 0.42], [2, 0.32]]) { const p = [], r2 = []; for (let i = 0; i <= 11; i++) { const v = i / 11; p.push([len * v, 0.09 * k * v * v + 0.02 * v, side * (0.06 * k * v)]); r2.push(v < 0.12 ? 0.007 - k * 0.0008 : 0.0026 * (1 - v) ** 0.8 + 0.0007); } limb(SH.ant, k, side, [0.355, 0.012, side * 0.01], p, r2, 4); }
  }
  const out = g.build(); out.userData.limbs = true; out.userData.coarse = 0.75; out.userData.mid = 0.4; out.userData.nearAt = 0.7; return out; // many and small: the full mesh is for the few right in front
}
export function shrimpInner() { // what shows through the shell: gut, liver, eggs; and the black eyes on their stalks
  const g = new Geo(SPEC), at = (x) => ({ base: [0, 0, 0, jointOf(x)] });
  for (const side of [1, -1]) { const root = [0.332, 0.026, side * 0.014, 0]; g.tube([[0, 0, 0], [0.016, 0.007, side * 0.016], [0.029, 0.013, side * 0.03]], [0.0085, 0.0095, 0.0145], 8, () => ({ aux: [SH.eye, 1, 0, side], base: root })); g.ball([0.0335, 0.015, side * 0.0365], 0.0188, 20, 12, (n) => ({ aux: [SH.eye, 0, 0, side], normal: n, base: root })); }
  const p = [], r = []; for (let i = 0; i <= 30; i++) { const x = mixn(0.2, -0.47, i / 30), k = PLATES.find((q) => x <= q[0] && x >= q[1]); p.push([x, k ? mixn(k[2], k[3], (x - k[0]) / (k[1] - k[0])) * 0.78 : 0.045, 0]); r.push(0.0075 * (1 - 0.45 * i / 30)); }
  g.tube(p, r, 6, (v, i) => ({ aux: [SH.gut, v, 0, 0], ...at(p[i][0]) }));
  g.ball([0.205, 0.004, 0], [0.058, 0.028, 0.025], 14, 9, () => ({ aux: [SH.gut, 0, 1, 0], base: [0, 0, 0, 0] })); g.ball([0.285, 0.02, 0], [0.03, 0.02, 0.018], 10, 7, () => ({ aux: [SH.gut, 0.6, 1, 0], base: [0, 0, 0, 0] }));
  g.ball([0.12, 0.044, 0], [0.09, 0.02, 0.034], 12, 8, () => ({ aux: [SH.eggs, 0, 0, 0], base: [0, 0, 0, 0] })); // saddle
  for (let i = 0; i < 26; i++) { const u = i / 26, a = i * 2.4, x = -0.02 - u * 0.25; g.ball([x, -0.06 + u * 0.014 + Math.sin(a) * 0.014, Math.cos(a) * 0.026], [0.0145, 0.0125, 0.0125], 6, 4, (n) => ({ aux: [SH.eggs, 1, u, 0], normal: n, ...at(x) })); }
  const out = g.build(); out.userData.coarse = 0.7; out.userData.mid = 0.4; out.userData.nearAt = 0.7; return out;
}
/**
 * Pose values of a shrimp: 0 position and length, 1 quaternion, 2 walk phase, walk strength, tail flip 0..1, swim 0..1, 3 picking phase, picking strength,
 * paddle phase, fear, 4 and 5 looks, 5.z sway of the feelers. 6, in radians and 0 at rest: x arch, bend of the abdomen up (+) or down over joints 1 to 6,
 * y tail, the same for the last three joints, z side, the fan towards +z, w groom 0..1, one arm pulls a feeler through (the left one for a seed below 0.5).
 */
export const shrimpPose = (st) => {
  const P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), B = attribute('base', 'vec4');
  const s2 = st(2).toVar(), s3 = st(3).toVar(), s4 = st(4), s5 = st(5).toVar(), s6 = st(6).toVar(), seed = s5.w, swim = s2.w;
  const is = (k) => abs(A.x.sub(k)).lessThan(0.5), idx = A.y, v = A.z, side = A.w;
  const o = P.toVar(), n = N0.toVar();
  const leg = is(SH.leg), claw = is(SH.claw), arm = claw.and(idx.lessThan(1.5)), pad = is(SH.swim), ant = is(SH.ant);
  const limb = leg.or(claw).or(pad).or(ant).or(is(SH.fan)).or(is(SH.eye)).toVar();
  const groom = s6.w.clamp(0, 1).mul(step(0, side.mul(select(seed.lessThan(0.5), -1, 1)))).toVar(), pull = sin(s3.x.mul(0.6)).mul(0.5).add(0.5).toVar();
  // Rippling walk: neighbours a third of a cycle apart, left and right opposed.
  const wp = s2.x.add(idx.mul(2.09)).add(side.mul(1.57));
  // A foot stays put for six tenths of the cycle while the body passes over it, then swings forward through the water.
  const ph = fract(wp.div(6.2832)).toVar(), air = ph.sub(0.6).div(0.4).clamp(0, 1).toVar(), up = sin(air.mul(3.1416)).mul(s2.y).toVar();
  const swing = mix(ph.div(0.6).clamp(0, 1).mul(-2).add(1), 1, smoothstep(0, 1, air)).mul(0.36).mul(s2.y), lift = up.mul(0.3).mul(side);
  // Swimming, the legs trail back under the body.
  const tuck = swim.mul(0.75).add(idx.mul(0.12).mul(swim));
  // Claws alternate between the ground and the mouth and never stop. The elbow does most of it: it folds the forearm up to the mouth.
  const pk = smoothstep(0.1, 0.9, sin(s3.x.add(side.mul(1.57)).add(idx.mul(1.3))).mul(0.5).add(0.5)).toVar(), work = s3.y.mul(groom.oneMinus()).toVar();
  // Second joint: the knee of a leg, the elbow of an arm. It turns what lies beyond it, before the hip turns the whole limb.
  const q = select(idx.lessThan(0.5), 1, 1.12), K = select(leg, vec3(select(idx.lessThan(0.5), 0.0645, select(idx.lessThan(1.5), 0.0172, -0.0473)), -0.024, side.mul(0.084)), vec3(0.05, q.mul(-0.04), side.mul(0.026))).toVar();
  const beyond = select(leg, smoothstep(0.42, 0.55, v), select(arm, smoothstep(0.4, 0.6, v), 0));
  const fold = select(leg, up.mul(0.55).sub(swim.mul(0.7)), pk.mul(2).sub(0.15).mul(work).add(groom.mul(pull.mul(0.9).add(0.7))).sub(swim.mul(0.4))).mul(beyond).toVar();
  // The fingers open on the way to the ground and close on the way up.
  const tip = vec3(q.mul(0.088), q.mul(-0.058), side.mul(0.014)), gape = select(claw.and(v.greaterThan(1.05)), select(v.lessThan(1.25), 1, -1), 0).mul(pk.oneMinus().mul(0.4)).mul(work).toVar();
  o.assign(rz(o.sub(tip), gape).add(tip)); n.assign(rz(n, gape));
  o.assign(rz(o.sub(K), fold).add(K)); n.assign(rz(n, fold));
  const pick = mix(float(-0.32), 0.12, pk).mul(work).add(groom.mul(0.75)).sub(swim.mul(0.35));
  // Paddles: a wave from the last pair forward. The leaf bends behind its stem, and the stroke back is quicker than the way home.
  const bp = s3.z.add(idx.mul(0.95)).sub(v.mul(0.9)).toVar(), beat = sin(bp).add(sin(bp.mul(2)).mul(0.22)).mul(mix(0.16, 0.8, swim)).add(mix(-0.1, -0.35, swim));
  const at = sin(s3.x.mul(0.11).add(side.mul(1.9)).add(idx.mul(2.1)).add(seed.mul(20)).sub(v.mul(1.6))).mul(0.26).add(sin(s3.x.mul(0.043).add(side.mul(0.7)).add(seed.mul(9))).mul(0.3));
  // The eyes look about, each a little on its own.
  const eyeY = sin(s3.x.mul(0.05).add(seed.mul(30))).mul(0.22).add(sin(s3.x.mul(0.031).add(side.mul(1.3)).add(seed.mul(12))).mul(0.16));
  const az = select(leg, swing.sub(tuck), select(claw, pick.mul(select(idx.greaterThan(1.5), 0.25, 1)), select(pad, beat, select(ant, at.mul(v).mul(0.9).sub(swim.mul(0.1)).sub(groom.mul(v).mul(select(idx.lessThan(0.5), pull.mul(0.35).add(0.35), 0))), select(is(SH.eye), eyeY.mul(0.5), 0))))).toVar();
  const ax = select(leg, lift.sub(swim.mul(side).mul(0.35)), select(arm, groom.mul(side).mul(0.3), select(pad, cos(bp).mul(side).mul(-0.12), 0))).toVar();
  // The feelers trail behind a turn, most at the tip, and swing past when it stops.
  const ay = select(ant, sin(s3.x.mul(0.07).add(side.mul(2.6)).add(idx).sub(v.mul(1.2))).mul(0.3).add(s5.z.mul(0.5)).mul(v), select(is(SH.fan), side.mul(swim.mul(-0.12).add(s2.z.mul(0.25))), select(is(SH.eye), eyeY, 0))).toVar();
  o.assign(select(limb, ry(rx(rz(o, az), ax), ay), o)); n.assign(select(limb, ry(rx(rz(n, az), ax), ay), n));
  // Berried and saddle parts vanish when the animal has none.
  o.assign(select(is(SH.eggs), mix(vec3(P.x, select(idx.lessThan(0.5), 0.02, -0.01), 0), o, select(idx.lessThan(0.5), s4.z, s4.w)), o));
  const p = select(limb, B.xyz, vec3(0)).add(o).toVar();
  // The abdomen: a chain of seven joints, from the tail forward, each turning everything behind it. While it swims, a slow wave runs down the chain.
  const extra = s2.z.sub(0.09).toVar(), hold = float(1).sub(swim.mul(0.55)).toVar(), arch = s6.x.clamp(-1.6, 0.9).toVar(), tail = s6.y.clamp(-1.2, 0.9).toVar(), turn = s6.z.clamp(-1, 1).toVar();
  for (let j = 6; j >= 0; j--) {
    const k = B.w.sub(j).clamp(0, 1).toVar(), wave = sin(s3.z.mul(0.25).sub(j * 0.8)).mul(swim).mul(0.045);
    const a = extra.mul(CURL[j] * 1.1).add(hold.mul(REST[j])).sub(arch.mul(ARCH[j])).sub(tail.mul(TAIL[j])).add(wave).mul(k).toVar(), b = turn.mul(SIDE[j]).mul(k).toVar();
    p.assign(ry(rz(p.sub(vec3(JX[j], JY, 0)), a), b).add(vec3(JX[j], JY, 0))); n.assign(ry(rz(n, a), b));
  }
  return place(st, p, n);
};
export const shrimpSurface = (rig, base, inner) => () => {
  const A = varying(attribute('aux', 'vec4')), s4 = varying(rig.state(base)(4)), s5 = varying(rig.state(base)(5));
  const is = (k) => abs(A.x.sub(k)).lessThan(0.3), tint = s4.x, clear = s4.y; // tint 0 amano, 1 cherry, 2 cast shell
  const { N, s: sg } = facing(), V = normalize(cameraPosition.sub(positionWorld));
  if (inner) {
    const eye = is(SH.eye).and(A.y.lessThan(0.5)), stalk = is(SH.eye).and(A.y.greaterThan(0.5));
    const c = select(eye, vec3(0.004, 0.003, 0.003), select(is(SH.gut), mix(color(0x3a2414), mix(color(0x2a180c), color(0x5a3a1c), A.y), A.z), select(A.y.lessThan(0.5), color(0x6a6a1e), mix(color(0xb9a63a), color(0x6d6a24), hash(A.z.mul(97)))))).toVar();
    return { color: mix(c, mix(color(0x8a7c62), color(0x7a1c14), tint.clamp(0, 1).mul(clear.oneMinus())), select(stalk, 1, 0)), roughness: select(eye, 0.08, 0.5), solid: true, normal: N,
      emissive: ambientAt(positionWorld, vec3(0, 1, 0)).mul(smoothstep(0.93, 0.985, dot(V.negate().reflect(N), normalize(V.mul(0.6).add(vec3(0.1, 1, 0.1)))))).mul(select(eye, 3, 0)) }; // the bright window in a wet black eye
  }
  const core = is(SH.core);
  const k = multi({ c: 'vec3', a: 'float', r: 'float', rel: 'float' }, () => {
    const s = A.y.toVar(), u = A.z.toVar(), body = is(SH.body).toVar(), cherry = tint.greaterThan(0.5).toVar();
    const nv = abs(dot(N, V)).toVar(), low = abs(u.mul(2).sub(1)).toVar(); // 0 along the back, 1 at the lower edge
    const mott = n3(s.mul(24), u.mul(15), s5.w.mul(30)).toVar(), grain = n3(s.mul(95), u.mul(64), s5.w.mul(3)).toVar(), near = smoothstep(0.6, 0.15, fwidth(s.mul(95))).toVar();
    // Flesh: cloudy, thickest where we look straight through it, and it thins out before the shell does.
    const meat = mix(mix(vec3(0.1, 0.1, 0.072), vec3(0.085, 0.07, 0.042), mott.add(0.5)), mix(vec3(0.075, 0.006, 0.004), vec3(0.15, 0.06, 0.042), clear), select(cherry, 1, 0)).toVar();
    meat.mulAssign(sin(s.mul(150)).mul(0.07).mul(smoothstep(0.38, 0.42, s)).mul(near).add(mott.mul(0.25)).add(0.95)); // muscle fibres
    const deep = smoothstep(0.08, 0.75, nv).mul(mix(float(0.97), 0.4, clear)).mul(mix(mix(float(0.9), 0.5, clear), 1, smoothstep(0.32, 0.46, s)));
    // Shell pigment. Amano: rust dots in rows, dashes low on the flank, a pale line down the back.
    const q = vec2(s.mul(30), low.mul(8.5).add(mott.mul(0.35))).toVar(), i = floor(q), f = fract(q).sub(0.5), h = hash(i.x.mul(31).add(i.y.mul(7)).add(11)), fw = max(fwidth(q.x), fwidth(q.y));
    const h3 = hash(i.x.mul(17).add(i.y.mul(43)).add(500)).toVar(), dash = mix(float(1), 0.5, smoothstep(2.5, 4.5, i.y).mul(step(0.35, h3)));
    const dot0 = smoothstep(fw.mul(0.6).add(0.24), float(0.1).sub(fw.mul(0.1)), length(f.mul(vec2(dash, 1.5)).add(vec2(h.sub(0.5).mul(0.5), h3.sub(0.5).mul(0.55)))).add(mott.mul(0.1)).add(h3.mul(0.09))).mul(step(0.24, h));
    const dots = mix(dot0, 0.12, smoothstep(0.35, 0.9, fw)).toVar(), back = smoothstep(0.09, 0.03, low).mul(0.6);
    // Cherry: grains of red, packed in females, scattered over clear tissue in males. Far away the grains become their own mean.
    const cut = mix(float(-0.42), 0.26, clear), grains = mix(smoothstep(0.68, 0.24, cut.add(0.4)), smoothstep(cut.sub(0.1), cut.add(0.1), mott.mul(0.6).add(grain.mul(0.75))), near.mul(0.8).add(0.2)).toVar();
    const red = mix(vec3(0.155, 0.006, 0.004), vec3(0.06, 0.001, 0.002), smoothstep(-0.2, 0.4, mott.add(grain.mul(0.5)))).toVar();
    red.assign(mix(red, vec3(0.062, 0.05, 0.008), s4.z.mul(box2(s, 0.19, 0.4)).mul(smoothstep(0.42, 0.2, low.add(mott.mul(0.12)))).mul(0.6))); // the saddle shines through
    const glassy = mix(vec3(0.115, 0.125, 0.1), vec3(0.2, 0.075, 0.055), select(cherry, 1, 0)).toVar();
    const ink = select(cherry, grains.mul(mix(float(0.97), 0.72, clear)), max(dots.mul(0.8), back)).toVar();
    const paint = select(cherry, red, mix(vec3(0.062, 0.018, 0.01), vec3(0.26, 0.23, 0.17), back.greaterThan(dots).select(1, 0)));
    // Clear shell: hardly there from the front, a bright skin where the eye grazes it, double at the rear edge of each plate.
    const edge = smoothstep(0.8, 0.9, A.w).mul(smoothstep(1.0, 0.96, A.w)).mul(0.4).add(smoothstep(0.965, 0.99, A.w).mul(0.25)).toVar();
    const film = pow(float(1).sub(nv), 2.4).mul(select(cherry, 0.6, 0.42)).add(0.06).add(edge.mul(mix(float(0.5), 0.8, clear))).clamp(0, 1).toVar();
    const shellC = mix(glassy, paint, ink.div(ink.add(film.mul(ink.oneMinus())).max(0.001))).toVar(), shellA = float(1).sub(film.oneMinus().mul(ink.oneMinus())).toVar();
    shellC.mulAssign(edge.mul(select(cherry, 0.5, 0.15)).oneMinus());
    // Limbs: banded in Amanos, red with clear joints in cherries.
    const v = A.z, ring = smoothstep(0.32, 0.46, abs(fract(v.mul(5)).sub(0.5)));
    const limbC = select(cherry, mix(red, vec3(0.2, 0.07, 0.05), clear.mul(0.7)), mix(vec3(0.15, 0.135, 0.095), vec3(0.085, 0.036, 0.018), ring.mul(0.8))).toVar(), limbA = select(cherry, mix(float(0.95), 0.5, clear), 0.46).add(ring.mul(0.15)).toVar();
    // Fan and paddles are thin leaves with ribs and a fringe.
    const fan = is(SH.fan), across = fract(s).div(0.9).mul(2).sub(1), rib = smoothstep(0.14, 0.04, abs(across)), fringe = smoothstep(0.86, 0.98, max(v, abs(across))).mul(step(0.45, fract(across.mul(17).add(v.mul(9)))));
    const spot = select(cherry, 0, smoothstep(0.3, 0.12, length(vec2(across.mul(0.5), v.sub(0.62)))).mul(0.75)).toVar();
    limbC.assign(select(fan, mix(mix(limbC, glassy, clear.mul(0.4)), vec3(0.05, 0.018, 0.01), spot), limbC)); limbA.assign(select(fan, mix(float(0.88), 0.34, clear).add(rib.mul(0.3)).add(spot.mul(0.5)).mul(fringe.mul(0.8).oneMinus()), limbA));
    limbA.assign(select(is(SH.swim), limbA.mul(0.72), select(is(SH.ant), 0.8, limbA)));
    const c = select(core, meat, select(body, shellC, limbC)).toVar(), a = select(core, deep, select(body, shellA, limbA)).toVar();
    const cast = tint.greaterThan(1.5); c.assign(select(cast, color(0xd8dccf), c)); a.assign(select(cast, select(body, film.mul(0.8).add(0.06), limbA.mul(0.35)), a));
    return { c, a: a.clamp(0, 0.98), r: select(core, 0.55, edge.mul(0.15).add(0.2).add(select(fan, 0.2, 0))), rel: grain.mul(0.07).mul(near) };
  });
  return {
    color: k.c, alpha: k.a, depthWrite: true, roughness: k.r.add(k.rel.mul(0.8)), translucency: k.c.mul(clear.mul(0.5).add(0.1)),
    normal: normalize(N.mul(sg).add(vec3(k.rel, float(0.08).add(k.rel), k.rel))).mul(sg),
    mask: A.x.greaterThan(0.5).and(core.not()).or(dot(N, cameraPosition.sub(positionWorld)).greaterThan(-0.02).and(core.and(tint.greaterThan(1.5)).not())),
  };
};
const box2 = (x, a, b) => smoothstep(a, a + 0.03, x).mul(smoothstep(b, b - 0.03, x));

// ================= zebra nerite =================
export function snailGeo() {
  // The coil runs around the axis `up` that points to the spire: back and up, a little to the left. The opening rests flat on the foot.
  const g = new Geo(SPEC), turns = 2.35 * 2 * Math.PI, b = 0.235, D = 0.4, R = 0.52, up = norm([-0.62, 0.72, 0.3]), e1 = norm(cr(up, [0.25, 0.1, 1])), e2 = cr(up, e1);
  const f = (th, ph) => {
    const k = Math.exp(b * (th - turns)), r = R * (1 + 0.008 * Math.sin(th * 34)), c = (D + r * Math.cos(ph)) * k, a = th - turns + Math.PI, h = 0.55 - (0.55 + r * 0.8 * Math.sin(ph)) * k;
    const p = [0, 1, 2].map((i) => (e1[i] * c * Math.cos(a) - e2[i] * c * Math.sin(a) + up[i] * h) * 0.5), y = p[1] + 0.17;
    return [p[0] + 0.1, y < 0.1 ? 0.1 - 0.05 * (1 - Math.exp((y - 0.1) / 0.05)) : y, p[2] - 0.11];
  };
  g.grid(120, 30, (u, v) => { const th = turns * (0.12 + 0.88 * u), ph = v * Math.PI * 2, A = sub(f(th + 0.01, ph), f(th - 0.01, ph)), B = sub(f(th, ph + 0.01), f(th, ph - 0.01)); return { position: f(th, ph), normal: norm(cr(A, B)), aux: [0, th, ph, Math.exp(b * (th - turns))], base: [0, 0, 0, 0] }; });
  // Foot: a low cushion that runs out into a thin soft edge, a little below the ground line so that no gap shows. Then snout, feelers and eyes.
  // The front end swells into the neck, on which the snout sits. The underside closes it, so nothing of the shell shows from below.
  const sole = (t, r) => { const a = t * Math.PI * 2, c = Math.cos(a), w = 0.19 * (1 - 0.35 * Math.max(0, -c) ** 2), x = 0.42 * r * c; return [x, -0.008 + 0.02 * (1 - r ** 12) + 0.085 * Math.max(0, 1 - r * r) ** 0.75 + 0.06 * Math.exp(-(((x - 0.27) / 0.1) ** 2)) * Math.max(0, 1 - r * r), w * r * Math.sin(a)]; };
  g.grid(40, 16, (t, v) => { const r = Math.max(0.01, 1 - (1 - v) ** 1.6), n = norm(cr(sub(sole(t + 0.01, r), sole(t - 0.01, r)), sub(sole(t, Math.min(1, r + 0.005)), sole(t, r - 0.005)))); return { position: sole(t, r), normal: n[1] < 0 ? n.map((x) => -x) : n, aux: [1, 0, 0, 0], base: [0, 0, 0, 0] }; });
  g.grid(40, 4, (t, v) => { const p = sole(t, Math.max(0.01, v)); return { position: [p[0], -0.012 + 0.004 * v ** 6, p[2]], normal: [0, -1, 0], aux: [1, 0, 0, 0], base: [0, 0, 0, 0] }; });
  g.ball([0.33, 0.052, 0], [0.15, 0.05, 0.095], 24, 14, () => ({ aux: [1, 1, 0, 0] }));
  for (const side of [1, -1]) {
    const p = [], r = []; for (let i = 0; i <= 12; i++) { const v = i / 12; p.push([0.3 * v, 0.06 * v - 0.08 * v * v, side * 0.2 * v]); r.push(0.013 * (1 - 0.82 * v)); }
    g.tube(p, r, 6, (v) => ({ aux: [2, v, 0, side], base: [0.42, 0.085, side * 0.06, 0] })); g.ball([0.4, 0.098, side * 0.077], 0.011, 8, 6, () => ({ aux: [1.25, 1, 0, 0] }));
  }
  return g.build();
}
export const snailPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), B = attribute('base', 'vec4'), w = st(2).toVar();
  const shell = A.x.lessThan(0.5), ten = A.x.greaterThan(1.5);
  const rock = w.z, hs = rz(rx(P, rock.mul(0.7)), rock), hn = rz(rx(N, rock.mul(0.7)), rock);
  const drop = vec3(0, w.y.mul(-0.01), 0);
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
    const skin = n3(P.x.mul(26), P.z.mul(34).add(P.y.mul(30)), seed.mul(9)).add(n3(P.x.mul(90), P.z.mul(90), 4).mul(0.6)).toVar(), foot = mix(color(0x77705c), color(0x37332b), smoothstep(-0.45, 0.5, skin)); // speckled, slightly wrinkled skin
    return select(shell, o, select(abs(A.x.sub(1.25)).lessThan(0.1), vec3(0.004), foot.mul(smoothstep(0.02, -0.005, P.y).mul(select(A.x.lessThan(1.1), 0.4, 0)).add(1)))); // the thin edge of the foot is paler
  })();
  return { color: c, roughness: select(shell, 0.24, 0.5), normal: normalize(N.mul(sg)).mul(sg) };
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
  const o = place(st, p, N.div(s.max(0.05)));
  // The dark place lies flat on ground that is not: a little nearer to the eye, no single grain cuts through it.
  o.p = o.p.add(normalize(cameraPosition.sub(o.p)).mul(select(is(BIT.shade), st(0).w.mul(0.045), 0)));
  return o;
};
export const bitSurface = (rig, base) => () => {
  const s2 = varying(rig.state(base)(2)), s5 = varying(rig.state(base)(5)), P = varying(attribute('position', 'vec3')), { N, s } = facing(), V = normalize(cameraPosition.sub(positionWorld));
  const is = (k) => abs(s2.x.sub(k)).lessThan(0.3), h = s5.w;
  const flake = select(h.lessThan(0.33), color(0xb5402a), select(h.lessThan(0.6), color(0xc98a34), select(h.lessThan(0.8), color(0x6d7a34), color(0x8a5a34)))).mul(n3(P.x.mul(18), P.z.mul(18), h.mul(9)).mul(0.3).add(0.85));
  const c = select(is(BIT.flake), flake, select(is(BIT.wafer), color(0x4a5a2c).mul(n3(P.x.mul(22), P.y.mul(22), P.z.mul(22)).mul(0.4).add(0.8)), select(is(BIT.insect), color(0x17130f), select(is(BIT.sand), color(0xc9b48e), select(is(BIT.springtail), color(0xece9e0), vec3(0.8))))));
  const rim = pow(float(1).sub(abs(dot(N, V))), 2.2);
  const shade = is(BIT.shade), soft = P.x.mul(P.x).add(P.z.mul(P.z)).mul(4).oneMinus().max(0); // the dark place under a small animal
  return { color: select(shade, vec3(0), c), specular: select(shade, 0, 1), alpha: select(shade, soft.mul(soft).mul(s2.y), select(is(BIT.bubble), rim.mul(0.85).add(0.06), select(is(BIT.sand), s2.y.mul(0.8), 1))), depthWrite: false, tints: shade, roughness: select(is(BIT.bubble), 0.05, 0.6), translucency: select(is(BIT.flake), c.mul(0.5), select(is(BIT.bubble), vec3(0.4), vec3(0))), normal: N };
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
  return { color: c.xyz.mul(mott.mul(0.35).add(1)), roughness: float(0.55), specular: float(0.35), ao: smoothstep(-0.9, 0.5, N.y).mul(0.45).add(0.55), normal: normalize(mix(N, vec3(0, 1, 0), 0.35).add(vec3(mott, 0, mott.negate()).mul(0.12))), solid: true };
};

// ================= the brood of the cichlids: eggs under the roof of the cave, and the young =================
export function eggGeo() { const g = new Geo(SPEC); g.ball([0, 0, 0], [0.42, 0.52, 0.42], 12, 9, (n) => ({ aux: [n[0], n[1], n[2], 0] })); return g.build(); }
export const eggPose = (st) => place(st, attribute('position', 'vec3'), attribute('normal', 'vec3'));
export const eggSurface = (rig, base) => () => {
  const s2 = varying(rig.state(base)(2)), h = varying(rig.state(base)(5)).w, P = varying(attribute('position', 'vec3')), { N } = facing(), V = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(abs(dot(N, V))), 1.6), germ = smoothstep(0.42, 0.12, length(P.sub(vec3(0.16, -0.2, 0.1)))).mul(smoothstep(0.1, 0.8, s2.y)); // the young show through as they grow
  const c = mix(mix(color(0x7a4424), color(0x9c6a3a), h), color(0xd8b48c), rim.mul(0.7)).mul(germ.mul(0.75).oneMinus());
  return { color: c, roughness: float(0.18), translucency: c.mul(0.7), normal: N, solid: true };
};
/** Length 1, head towards +x. aux: part (0 body, 1 eye, 2 yolk, 3 fin seam), along, up, side. */
export function fryGeo() {
  const g = new Geo(SPEC), X = [0.5, 0.47, 0.4, 0.3, 0.18, 0.05, -0.1, -0.25, -0.38], R = [0.012, 0.055, 0.088, 0.1, 0.092, 0.07, 0.05, 0.034, 0.02];
  g.tube(X.map((x, i) => [x, i < 4 ? 0.01 : 0, 0]), R, 9, (v) => ({ aux: [0, v, 0, 0] }), 0.72);
  for (const s of [1, -1]) g.ball([0.36, 0.028, s * 0.062], [0.05, 0.05, 0.026], 8, 6, (n) => ({ aux: [1, 0, 0, n[2] * s] }));
  g.ball([0.17, -0.05, 0], [0.1, 0.062, 0.06], 8, 6, () => ({ aux: [2, 0, 0, 0] }));
  g.grid(4, 4, (u, v) => { const x = -0.34 - u * 0.17, w = (0.03 + 0.075 * Math.sin(Math.min(1, u * 1.25) * 1.57)) * (v * 2 - 1); return { position: [x + 0.02 * (1 - (v * 2 - 1) ** 2), w, 0], normal: [0, 0, 1], aux: [3, u, v, 0] }; });
  for (const s of [1, -1]) g.grid(8, 1, (u, v) => ({ position: [0.14 - u * 0.44, s * (0.05 + (1 - u) * 0.028 + v * 0.045 * Math.sin(u * 3.14)), 0], normal: [0, 0, 1], aux: [3, u, v, 0] }));
  return g.build();
}
/** The young bend like the grown: a wave that gets wider and shorter towards the tail (size, beat), and an even curve of the rear, 2.w: how far the tail is turned, rad. */
const wriggle = (p, N, w, back, size, waves) => {
  const a = back.mul(waves).add(back.mul(back).mul(2.2)).sub(w.x.mul(6.2832)).toVar(), swing = back.mul(back).mul(size).mul(w.z).toVar(), k = w.w.div(0.55).toVar();
  p.z.addAssign(sin(a).mul(swing).add(k.mul(back).mul(back).mul(0.5))); p.x.addAssign(k.mul(k).mul(back).mul(back).mul(back).div(6)); // it keeps its length in the curve
  return N.add(vec3(cos(a).mul(swing).mul(back.mul(4.4).add(waves)).add(sin(a).mul(back).mul(2 * size).mul(w.z)).add(k.mul(back)).mul(N.z), 0, 0));
};
export const fryPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), w = st(2).toVar(), back = P.x.sub(0.3).negate().max(0);
  const yolk = abs(A.x.sub(2)).lessThan(0.3), c = vec3(0.17, -0.06, 0), p = select(yolk, P.sub(c).mul(smoothstep(0.16, 0, w.y)).add(c.add(vec3(0, 0.03, 0).mul(w.y))), P).toVar();
  const o = place(st, p, wriggle(p, N, w, back, 0.5, 4.8)); o.p = mix(o.p, st(0).xyz, step(1.5, w.y)); return o; // those that grew on are drawn by the next one
};
export const frySurface = (rig, base) => () => {
  const A = varying(attribute('aux', 'vec4')), P = varying(attribute('position', 'vec3')), s2 = varying(rig.state(base)(2)), h = varying(rig.state(base)(5)).w, { N, s } = facing(), V = normalize(cameraPosition.sub(positionWorld));
  const is = (k) => abs(A.x.sub(k)).lessThan(0.3), rim = float(1).sub(abs(dot(N, V)));
  const spot = smoothstep(0.15, 0.6, n3(P.x.mul(26), P.y.mul(30), h.mul(20))), line = smoothstep(0.022, 0.008, abs(P.y.sub(0.012))).mul(smoothstep(0.42, 0.3, P.x)); // clear as water at first, then the dark line of the grown ones
  const body = mix(color(0xb59a72), color(0x5c4630), spot.mul(0.5).add(line.mul(s2.y.mul(0.6).add(0.3))).min(1)).mul(rim.mul(0.35).add(0.75));
  const c = select(is(1), mix(vec3(0.003), vec3(0.16, 0.13, 0.08), smoothstep(0.75, 0.35, A.w)), select(is(2), color(0x9a7040), select(is(3), color(0xa8967a), body)));
  return { color: c, roughness: select(is(1), 0.08, 0.38), alpha: select(is(3), 0.22, select(is(0), mix(0.8, 0.96, s2.y), 1)), depthWrite: false, translucency: select(is(1), vec3(0), c.mul(0.55)), normal: N.mul(s) };
};

/** Half grown, length 1, head towards +x: already the shape of its parents, with short clear fins. aux: part (0 body, 1 eye, 2 fin on the middle line, 3 paired fin), along, up, side. */
export function youngGeo() {
  const g = new Geo(SPEC), top = curve([-0.3, -0.24, -0.1, 0.06, 0.2, 0.32, 0.41, 0.47, 0.5], [0.044, 0.052, 0.092, 0.132, 0.143, 0.126, 0.092, 0.05, 0.004]), low = curve([-0.3, -0.24, -0.1, 0.06, 0.2, 0.32, 0.41, 0.47, 0.5], [0.044, 0.05, 0.08, 0.112, 0.122, 0.106, 0.078, 0.046, 0.004]), wide = curve([-0.3, -0.2, -0.05, 0.1, 0.24, 0.34, 0.42, 0.47, 0.5], [0.009, 0.024, 0.046, 0.063, 0.07, 0.068, 0.054, 0.034, 0.003]);
  const LIP = [1.65, 1.71], around = (v) => { const k = (v <= 0.5 ? v : 1 - v) * 16, a = k <= 4 ? (k / 4) * LIP[0] : k <= 5 ? LIP[0] + (k - 4) * (LIP[1] - LIP[0]) : LIP[1] + ((k - 5) / 3) * (Math.PI - LIP[1]); return v <= 0.5 ? a : 2 * Math.PI - a; }; // two rows lie close together on either side of the mouth
  patch(g, 24, 16, (u, v) => { const x = mixn(-0.3, 0.5, 1 - u ** 1.3), a = around(v), c = Math.cos(a), s = Math.sin(a); return [x, (c > 0 ? top(x) : low(x)) * c, Math.sign(s) * Math.abs(s) ** 0.9 * wide(x)]; }, (u, v, p) => ({ aux: [0, u, Math.cos(around(v)), 0] }));
  // Eyes: a low dome square to the cheek it sits in. aux: 1, forward and up on the disc, height.
  const skinZ = (x, y) => { const c = Math.min(1, Math.abs(y) / (y > 0 ? top(x) : low(x))); return Math.sqrt(1 - c * c) ** 0.9 * wide(x); }, ex = 0.368, ey = 0.036, er = 0.041, d = 0.03;
  const eo = norm([-(skinZ(ex + d, ey) - skinZ(ex - d, ey)) / (2 * d), -(skinZ(ex, ey + d) - skinZ(ex, ey - d)) / (2 * d) * 0.7, 1]), ef = norm(sub([1, 0, 0], eo.map((v) => v * eo[0]))), eu = cr(eo, ef), ez = (skinZ(ex + d, ey) + skinZ(ex - d, ey) + skinZ(ex, ey + d) + skinZ(ex, ey - d)) / 4;
  for (const s of [1, -1]) g.grid(16, 5, (u, v) => { const t = u * Math.PI * 2, b = v * 1.62, a = Math.cos(t) * Math.sin(b), q = Math.sin(t) * Math.sin(b), h = Math.cos(b), at = (k) => ef[k] * a + eu[k] * q, m = [0, 1, 2].map((k) => at(k) + eo[k] * h); return { position: [ex + at(0) * er + eo[0] * h * er * 0.4, ey + at(1) * er + eo[1] * h * er * 0.4, (ez - 0.002 + at(2) * er + eo[2] * h * er * 0.4) * s], normal: [m[0], m[1], m[2] * s], aux: [1, a, q, h] }; });
  const fin = (nu, nv, f) => g.grid(nu, nv, (u, v) => ({ position: [...f(u, v), 0], normal: [0, 0, 1], aux: [2, u, v, 0] }));
  fin(12, 2, (u, v) => { const x = 0.22 - u * 0.47, h = 0.05 + 0.045 * u + 0.02 * Math.sin(u * 3.1) - 0.05 * sstep(0.9, 1, u); return [x - v * (0.03 + 0.09 * u * u), top(x) - 0.008 + v * h * sstep(-0.02, 0.12, u)]; });
  fin(7, 2, (u, v) => { const x = -0.03 - u * 0.22, h = 0.045 + 0.055 * u - 0.045 * sstep(0.86, 1, u); return [x - v * (0.03 + 0.08 * u * u), -low(x) + 0.008 - v * h * sstep(-0.05, 0.25, u)]; });
  fin(6, 8, (u, v) => { const w = v * 2 - 1; return [-0.285 - u * (0.2 - 0.045 * w * w), w * (0.042 + 0.075 * Math.sin(Math.min(1, u * 1.2) * 1.57))]; });
  for (const s of [1, -1]) { // a pair under the breast and the clear pair that rows
    g.grid(5, 2, (u, v) => ({ position: [0.17 - u * 0.17 - v * 0.02, -0.105 - u * 0.05 + (v - 0.5) * 0.035 * Math.sin(0.4 + u * 2.5), s * (0.02 + u * 0.03)], normal: [0, 0.2, s], aux: [3, u, v, 0] }));
    g.grid(5, 4, (u, v) => ({ position: [0.21 - u * 0.13, -0.03 + (v - 0.5) * (0.03 + 0.09 * Math.sin(Math.min(1, u * 1.15) * 1.7)), s * (0.062 + u * 0.05)], normal: [0.3, 0, s], aux: [3, u, v, s] }));
  }
  return g.build();
}
/** Every young one is somebody: sex, how early it colours up, how yellow it is, how strong its band is. The same sums run in den.js for the size.
 *  Cockatoo cichlids start to colour at eight to ten weeks. The strongest males get the first orange in the tail and longer front rays; weaker ones stay pale and pass for females.
 *  Females turn sandy yellow, with a black front edge on the breast fins. In a tank with `young: 'striped'` both sexes are alike, as their parents are there. */
const STRIPED = SC.young === 'striped';
const who = (h, grown) => { const male = STRIPED ? float(0) : step(0.5, fract(h.mul(7.3))), lead = fract(h.mul(23.7)); return { male, lead, flame: male.mul(smoothstep(0.35, 0.8, lead)).mul(smoothstep(0.15, 0.7, grown)), warm: fract(h.mul(41.3)), mark: fract(h.mul(67.9)) }; };
export const youngPose = (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), A = attribute('aux', 'vec4'), w = st(2).toVar(), back = P.x.sub(0.28).negate().max(0), grown = w.y.sub(2).clamp(0, 1);
  const p = P.toVar(); p.y.mulAssign(mix(0.85, 1.12, grown).mul(STRIPED ? 0.78 : 1)); // deeper in the body as they grow
  const crest = abs(A.x.sub(2)).lessThan(0.3).and(P.y.greaterThan(0.06)).and(P.x.greaterThan(-0.05)).select(1, 0).mul(who(st(5).w, grown).flame).mul(A.z.mul(A.z)).mul(sin(A.y.mul(5.2).min(3.14))); p.y.addAssign(crest.mul(0.075)); p.x.subAssign(crest.mul(0.02));
  // The jaw drops from a hinge below the eye, and the gill cover lifts at its rear edge.
  const skin = A.x.lessThan(0.3).select(1, 0), air = st(3), chin = smoothstep(-0.085, -0.13, A.z).mul(P.x.sub(0.435).div(0.065).clamp(0, 1)).mul(skin).mul(air.x);
  p.y.subAssign(chin.mul(0.042)); p.x.addAssign(chin.mul(0.006)); p.z.addAssign(sign(P.z).mul(skin).mul(smoothstep(0.31, 0.245, P.x)).mul(smoothstep(0.205, 0.235, P.x)).mul(smoothstep(0.85, 0.4, abs(A.z))).mul(air.y).mul(0.013));
  const row = abs(A.w).mul(select(A.x.greaterThan(2.5), 1, 0)).mul(A.y).mul(sin(w.x.mul(6.2832).add(A.z.mul(0.9))).mul(0.05)); p.z.addAssign(row.mul(A.w)); p.x.subAssign(row.mul(0.6));
  const o = place(st, p, wriggle(p, N, w, back, 0.4, 4.2)); o.p = mix(st(0).xyz, o.p, step(1.5, w.y)); return o;
};
export const youngSurface = (rig, base) => () => {
  const A = varying(attribute('aux', 'vec4')), P = varying(attribute('position', 'vec3')), s2 = varying(rig.state(base)(2)), s3 = varying(rig.state(base)(3)), h = varying(rig.state(base)(5)).w, { N, s } = facing(), V = normalize(cameraPosition.sub(positionWorld)), grown = s2.y.sub(2).clamp(0, 1);
  const is = (k) => abs(A.x.sub(k)).lessThan(0.3), rim = float(1).sub(abs(dot(N, V))), soft = n3(P.x.mul(34), P.y.mul(40), h.mul(20));
  const up = smoothstep(-0.09, 0.11, P.y), line = smoothstep(0.03, 0.012, abs(P.y.sub(0.008).add(soft.mul(0.006)))).mul(smoothstep(0.33, 0.29, P.x)), spot = smoothstep(0.045, 0.024, length(vec2(P.x.add(0.262), P.y))), cheek = smoothstep(0.016, 0.006, abs(P.x.sub(0.335).sub(P.y.mul(0.42)))).mul(smoothstep(0.03, 0, P.y));
  const bars = smoothstep(0.25, 0.85, sin(P.x.mul(46).add(soft.mul(0.8))).mul(0.5).add(0.5)).mul(smoothstep(0.3, 0.2, P.x)).mul(smoothstep(-0.07, 0.03, P.y)).mul(0.24), scales = smoothstep(0.3, 0.9, abs(sin(P.x.mul(92).add(P.y.mul(60))).mul(sin(P.x.mul(92).sub(P.y.mul(60)))))).mul(0.2);
  const gill = smoothstep(0.011, 0.003, abs(length(vec2(P.x.sub(0.34), P.y.add(0.015).mul(0.95))).sub(0.115))).mul(smoothstep(0.31, 0.27, P.x)), lips = float(0);
  const { male, flame, warm, mark } = who(h, grown), girl = male.oneMinus(), tail = P.x.lessThan(-0.284).select(1, 0), band = line.mul(mix(0.45, 0.85, mark)).mul(smoothstep(-0.55, 0.1, sin(P.x.mul(23).add(warm.mul(9))).add(mark))); // the band is whole on some and broken up on others
  const flank = smoothstep(0.05, 0.025, length(vec2(P.x.sub(0.03), P.y.sub(0.01)))).mul(girl).mul(smoothstep(0.5, 0.8, warm)).mul(0.5);
  let skin = mix(mix(mix(color(0xa89a72), color(0x8f9480), male.mul(0.7)), mix(color(0x5e5334), color(0x46503f), male.mul(0.6)), up), color(0xb0801c), girl.mul(0.42).add(warm.mul(0.28)).mul(grown.mul(0.7).add(0.3)).mul(smoothstep(0.13, 0, P.y).mul(0.5).add(0.5))), dark = band.add(flank).add(spot.mul(0.8)).add(cheek.mul(0.65)).add(bars.mul(mark.oneMinus().mul(1.4).add(0.3)).mul(P.x.lessThan(0.23).select(1, 0))).add(scales.mul(smoothstep(0.24, 0.2, P.x))).add(gill.mul(0.4)).add(lips.mul(0.7)).min(0.9);
  if (STRIPED) { const st3 = (at) => smoothstep(0.019, 0.01, abs(P.y.sub(at).add(soft.mul(0.003)))); skin = mix(color(0xb79a5a), color(0xa8781e), up); dark = st3(0.012).max(st3(0.058)).max(st3(0.102)).mul(smoothstep(-0.27, -0.22, P.x)).max(spot).mul(0.88).add(lips.mul(0.4)).min(0.9); }
  const sheen = color(0x4f9aa6).mul(smoothstep(0.1, 0.6, rim)).mul(smoothstep(0.42, 0.75, soft.mul(0.5).add(0.5))).mul(smoothstep(0.32, 0.2, P.x)).mul(male.mul(0.4).add(0.16)), body = mix(skin, color(0x2c2419), dark).mul(soft.mul(0.1).add(0.95)).add(sheen);
  let finC; const rays = sin(A.y.mul(70)).mul(0.5).add(0.5), edge = smoothstep(0.78, 0.98, A.z), clear = mix(mix(color(0xa89458), color(0x5a4c30), rays.mul(0.6)), STRIPED ? color(0x3a2c18) : color(0xb8742a), edge.mul(grown).mul(STRIPED ? 0.7 : warm.mul(0.4).add(0.15)));
  const lobe = smoothstep(0.48, 0.75, A.z).mul(tail).mul(smoothstep(0.1, 0.45, A.y)).max(smoothstep(0.55, 0.95, A.z).mul(tail.oneMinus()).mul(smoothstep(0, 0.05, P.y))).mul(flame), dots = smoothstep(0.35, 0.6, n3(P.x.mul(60), P.y.mul(60), h.mul(31))).mul(tail).mul(flame); // the first orange, high in the tail and along the back, with the first dark dots
  finC = mix(mix(clear, color(0xd2581a), lobe.mul(0.85)), color(0x1c1610), dots.mul(0.7));
  const breast = is(3).and(abs(A.w).lessThan(0.5)).select(1, 0), ink = breast.mul(smoothstep(1.05, 0.5, A.z)).mul(girl).mul(STRIPED ? 0 : 1).mul(grown.mul(0.6).add(0.4)); finC = mix(mix(finC, color(0xc08428), breast.mul(0.5)), vec3(0.012), ink.mul(0.92));
  // The eye: a round pupil with a small gap in front, a thin bright ring, a dark top and the stripe of the cheek running on through it, soft at the rim.
  const E = vec2(A.y, A.z), er = length(E), nose = A.y.div(er.max(0.05)).max(0).pow(5).mul(0.12), hole = smoothstep(0.56, 0.47, er.sub(nose)), ring = smoothstep(0.7, 0.56, er.sub(nose)), stripe = STRIPED ? float(0) : smoothstep(0.42, 0.12, abs(A.y.add(A.z.mul(0.4)))).mul(0.45);
  const iris = mix(mix(color(0x9a7a44), color(0x4e3a22), smoothstep(-0.1, 0.6, A.z)), color(0xd8b46a), ring.mul(0.7)).mul(stripe.oneMinus()).mul(n3(A.y.mul(5), A.z.mul(5), h.mul(40)).mul(0.25).add(0.85)), eye = mix(mix(iris, body.mul(0.4), smoothstep(0.74, 0.98, er.add(A.z.max(0).mul(0.08))).mul(0.85)), vec3(0.004), hole);
  const throat = smoothstep(-0.142, -0.13, A.z).mul(smoothstep(-0.074, -0.088, A.z)).mul(smoothstep(0.432, 0.446, P.x)).mul(smoothstep(0, 0.25, s3.x).mul(0.35).add(0.65)), under = smoothstep(0.02, 0.0, abs(P.x.sub(0.222).add(P.y.mul(P.y).mul(-1.6)))).mul(smoothstep(0.9, 0.5, abs(P.y.div(0.12)))).mul(s3.y).mul(0.55); // the open mouth, and the shadow behind the lifted cover
  const c = select(is(1), eye, select(A.x.greaterThan(1.5), finC, mix(body, vec3(0.016, 0.006, 0.005), throat.mul(0.9).max(under))));
  return { color: c, roughness: select(is(1), 0.08, 0.36), alpha: select(is(3), breast.mul(0.25).add(ink.mul(0.5)).add(0.24), select(is(2), rays.mul(0.16).add(0.42).add(lobe.mul(0.25)), 1)), mask: A.x.greaterThan(-1), airy: true, depthWrite: true, translucency: select(is(1), vec3(0), c.mul(0.4)), normal: N.mul(s) };
};
