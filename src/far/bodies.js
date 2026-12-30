// The bodies of the far sea. Each is a closed line: a mesh that only knows how far round it a point lies, and a pose that puts it into the world.
// aP: x round the ring in radians, y round the tube or a second count, z which part, w how far out along that part.
import { vec3, vec4, float, attribute, positionWorld, normalWorldGeometry, cameraPosition, sin, cos, mix, smoothstep, select, normalize, cross, dot, abs, pow, exp, color, max, min, fract, floor, sign, atan } from 'three/tsl';
import { Geo, rot } from '../life/rig.js';
import { rng } from '../core/noise.js';
import { noiseIf } from '../plants/leaf.js';
import { U } from '../core/env.js';

const TAU = Math.PI * 2, SPEC = { position: 3, normal: 3, aP: 4 }, aP = () => attribute('aP', 'vec4'), is = (p, k) => p.z.sub(k).abs().lessThan(0.5);
const eye = () => normalize(cameraPosition.sub(positionWorld)), facing = (n) => abs(dot(eye(), n));
const put = (st, p, n) => { const s = st(0), q = st(1); return { p: rot(q, p.mul(s.w)).add(s.xyz), n: rot(q, n) }; };
/** Three close points give the way a surface looks. f(x, k) is a point of it. */
const surfaceOf = (f, x, k, ex = 0.03, ek = 0.02) => { const p = f(x, k).toVar(), a = f(x.add(ex), k).sub(p), b = f(x, k.add(ek)).sub(p); return { p, n: normalize(cross(a, b)) }; };
/** The green line that runs once round a body when it speaks. phase below 0: silent. */
const speech = (u, phase, wide = 0.55) => { const d = fract(u.div(TAU).sub(phase).add(0.5)).sub(0.5).mul(TAU).div(wide); return exp(d.mul(d).negate()).mul(smoothstep(0, 0.08, phase)).mul(smoothstep(1, 0.92, phase)); };
const JADE = vec3(0.2, 0.42, 0.27);

// ---- threader ----
export function threaderGeo() {
  const g = new Geo(SPEC), r = rng(3), ring = (nu, nv, part, rad, f = () => 0) => g.grid(nu, nv, (u, v) => { const a = u * TAU, b = v * TAU, R = 1 + f(a), c = Math.cos(a), s = Math.sin(a); return { position: [c * (R + rad * Math.cos(b)), s * (R + rad * Math.cos(b)), rad * Math.sin(b)], normal: [c * Math.cos(b), s * Math.cos(b), Math.sin(b)], aP: [a, b, part, 0] }; });
  ring(84, 14, 0, 0.17); ring(72, 6, 1, 0.045, (a) => 0.04 * Math.sin(a * 5));
  g.grid(14, 9, (u, v) => { const w = u * TAU, b = v * Math.PI, n = [Math.sin(b) * Math.cos(w), Math.sin(b) * Math.sin(w), Math.cos(b)], R = 0.07; return { position: [1.03 + n[0] * R, n[1] * R * 1.25, 0.09 + n[2] * R], normal: n, aP: [0, 0, 4, R] }; }); // the one dark organ, at the thick side, that looks where it is going
  let a = 0.5; while (a < TAU - 0.45) { const R = 0.028 + 0.036 * r() ** 1.5, an = a, off = r() - 0.5; g.grid(8, 5, (u, v) => { const w = u * TAU, b = v * Math.PI, n = [Math.cos(w) * Math.sin(b), Math.cos(b), Math.sin(w) * Math.sin(b)], p = n.map((k) => k * R); return { position: [Math.cos(an) * 0.87 + p[0], Math.sin(an) * 0.87 + p[1], p[2] + off * 0.1], normal: n, aP: [an, off, 2, R] }; }); a += 0.16 + 0.42 * r(); }
  g.grid(120, 6, (u, v) => { const w = u * TAU, R = 1.12 + 0.12 * v; return { position: [Math.cos(w) * R, Math.sin(w) * R, -0.05 - 0.42 * v], normal: [Math.cos(w), Math.sin(w), 0], aP: [w, 0, 3, v] }; });
  const o = g.build(); o.userData.nearAt = 0.5; o.userData.midAt = 0.15; o.userData.mid = 0.45; return o;
}
/** 0 place, size. 1 way it faces. 2: width, how far it has rolled through itself, wobble, its beat. 3: speech, gloss, age, seed. */
export const threaderPose = (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s2 = st(2).toVar(), s3 = st(3).toVar(), u = A.x, v = A.y, w = A.w, seed = s3.w.mul(40);
  const R = s2.x.mul(sin(u.mul(2).add(s2.w)).mul(s2.z).add(1).add(sin(u.mul(3).add(seed)).mul(0.028)).add(sin(u.add(seed.mul(1.7))).mul(0.035))).toVar();
  const chip = sin(u.mul(2).add(s2.w).add(1.3)).mul(s2.z.mul(0.8).add(0.035)).add(sin(u.mul(3).sub(s2.w.mul(0.6))).mul(0.02)).toVar();
  const r = float(0.17).mul(s2.x.max(0.3).pow(-0.5)).mul(sin(u.mul(11).add(seed)).mul(0.07).add(1)).mul(sin(u.mul(2).add(seed.mul(0.6))).mul(0.13).add(1)).mul(pow(cos(u).mul(0.5).add(0.5), 3).mul(0.95).add(0.86)).toVar(); // one side is the thick one
  const e = vec3(cos(u), sin(u), 0).toVar(), z = vec3(0, 0, 1), round = e.mul(cos(v)).add(z.mul(sin(v)));
  const body = e.mul(R).add(z.mul(chip)).add(round.mul(r));
  const gc = e.mul(R.add(r.mul(sin(u.mul(5).add(seed)).mul(0.38)))).add(z.mul(chip.add(r.mul(cos(u.mul(4).add(s2.y.mul(0.3))).mul(0.34))))), gut = gc.add(round.mul(r.mul(0.27).mul(sin(u.mul(9).sub(s2.y)).mul(0.3).add(1))));
  const c0 = vec3(cos(u).mul(0.87), sin(u).mul(0.87), v.mul(0.1)), bead = e.mul(R.sub(r.mul(0.62))).add(z.mul(chip.add(v.mul(r)))).add(P.sub(c0));
  const frill = (x, k) => { const E = vec3(cos(x), sin(x), 0), wave = sin(x.mul(22).add(seed)).mul(k.mul(0.025)).add(sin(x.mul(37).add(sin(x.mul(3)).mul(2))).mul(k.mul(0.02))).add(sin(x.mul(5).add(s2.y.mul(0.8)).sub(k.mul(2.6))).mul(k.mul(0.075))); return E.mul(R.add(r.mul(0.86)).add(k.mul(0.2).mul(s2.x)).sub(k.mul(k).mul(0.13)).add(wave)).add(z.mul(chip.sub(r.mul(0.5)).sub(k.mul(float(0.5).div(s2.x.max(0.4))).mul(sin(x.mul(3).add(seed)).mul(0.2).add(sin(x.mul(8).add(seed.mul(2))).mul(0.12)).add(sin(x.mul(19).add(seed)).mul(0.08)).add(cos(x).mul(0.2)).add(1))))); };
  const F = surfaceOf(frill, u, w), p = select(is(A, 0), body, select(is(A, 1), gut, select(is(A, 2), bead, select(is(A, 4), vec3(R, 0, chip.add(r.mul(0.44))).add(P.sub(vec3(1, 0, 0.17))), F.p)))), n = select(is(A, 2).or(is(A, 4)), N0, select(is(A, 3), F.n, round));
  return put(st, p, n);
};
export const threaderSurface = (rig, base) => () => {
  const st = rig.state(base), s3 = st(3), s2 = st(2), A = aP(), u = A.x, N = normalize(normalWorldGeometry), f = facing(N).toVar(), rim = f.oneMinus().toVar(), seed = s3.w, frill = is(A, 3), gut = is(A, 1), bead = is(A, 2), orb = is(A, 4), N0 = attribute('normal', 'vec3');
  const milk = noiseIf(true, vec3(cos(u).mul(2.2), sin(u).mul(2.2), A.y.mul(0.5).add(s2.y.mul(0.4)).add(seed.mul(30)))).toVar(), hair = noiseIf(true, vec3(cos(u).mul(9), sin(u).mul(9), seed.mul(20))).toVar(), at = u.mul(74 / TAU).add(hair.mul(0.5)).add(A.w.pow(1.6).mul(sin(u.mul(3).add(s2.w.mul(0.5))).mul(1.5).add(hair.mul(1.2)))), rib = smoothstep(mix(0.34, 0.05, A.w), 0, abs(fract(at).sub(0.5))).mul(smoothstep(1.02, 0.8, A.w.add(hair.abs().mul(0.7)))).toVar(), tissue = smoothstep(0.02, 0.4, noiseIf(true, vec3(cos(u).mul(7), sin(u).mul(7), A.y.mul(1.6).add(seed.mul(13))))).toVar(), comb = smoothstep(0.55, 0.95, sin(A.y.mul(9).sub(s2.y.mul(3)))).mul(smoothstep(0.8, 1, sin(u.mul(11)))).toVar();
  const thick = cos(u).mul(0.5).add(0.5), young = mix(color(0x6f5f3a), color(0xa99a5e), milk.mul(0.5).add(0.5)), old = mix(color(0x4a3540), color(0x8d7a72), milk.mul(0.5).add(0.5)), skin = mix(young, old, s3.z.mul(0.75).add(thick.oneMinus().mul(0.5)).add(tissue.mul(0.35)).clamp(0, 1)), c = select(gut, color(0x2b1512), select(bead, mix(color(0xa58a45), color(0x2a1d10), smoothstep(0.62, 0.95, f)), select(frill, mix(color(0x6d5c50), color(0xb3a877), rib), select(orb, mix(color(0x120706), color(0x33140c), smoothstep(0.9, 0.2, N0.z)), skin))));
  const a = select(gut, smoothstep(0.25, 0.85, f).mul(0.6).add(0.04), select(bead.or(orb), 1, select(frill, rib.mul(0.42).add(smoothstep(0.45, 0, A.w).mul(0.1)), rim.pow(1.7).mul(0.6).add(0.12).add(thick.pow(2).mul(0.14)).add(tissue.mul(0.2)).add(milk.mul(0.08)).add(comb.mul(0.2)).add(s3.z.mul(0.12)).mul(exp(cos(u).oneMinus().mul(-22)).mul(-0.75).add(1)).clamp(0.05, 0.64)))).toVar();
  const say = speech(u, s3.x).add(speech(u.add(A.w.mul(0.5)), s3.x).mul(0.3)), sleep = U.moon.mul(select(bead, vec3(1.9, 1.0, 0.28), select(gut, vec3(0.75, 0.26, 0.1), select(orb, 0, vec3(0.17, 0.08, 0.03)))));
  return { color: c, alpha: a, airy: true, depthWrite: true, mask: a.greaterThan(0.02), roughness: select(orb, float(0.3), select(gut, float(0.5), mix(0.42, 0.2, s3.y))), specular: float(0.7), clearcoat: select(orb.or(gut), 0, s3.y.mul(0.5)), clearcoatRoughness: float(0.08), translucency: select(gut.or(orb), vec3(0.05, 0.012, 0.01), c.mul(vec3(1.0, 0.92, 0.74))), iridescence: select(frill, float(0.35), comb.mul(0.6).add(0.08)), iridescenceThickness: float(330).add(milk.mul(60)), emissive: JADE.mul(say.mul(0.5)).add(sleep) };
};

// ---- the gate ----
export function gateGeo() {
  const g = new Geo(SPEC);
  g.grid(96, 14, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.09; return { position: [Math.cos(a) * (1 + r * Math.cos(b)), Math.sin(a) * (1 + r * Math.cos(b)), r * Math.sin(b)], normal: [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)], aP: [a, b, 0, 0] }; });
  g.grid(132, 34, (u, k) => { const a = u * TAU, R = 1 - 0.22 * k; return { position: [Math.cos(a) * R, Math.sin(a) * R, -2.8 * k], normal: [Math.cos(a), Math.sin(a), 0], aP: [a, 0, 1, k] }; });
  g.grid(96, 5, (u, k) => { const a = u * TAU, R = 0.92 - 0.1 * k; return { position: [Math.cos(a) * R, Math.sin(a) * R, 0.04 - 0.08 * k], normal: [0, 0, 1], aP: [a, 0, 2, k] }; }); // the comb: a fringe that leans in and strokes whoever swims through
  const o = g.build(); o.userData.nearAt = 0.35; o.userData.midAt = 0.12; o.userData.mid = 0.5; return o;
}
/** 0, 1 as ever. 2: how wide it stands, its clock, where the ripple is on the veil, how strong. 3, 4, 5: three places the veil trails through, w: seed, speech, gathered. */
export const gatePose = (st) => {
  const A = aP(), s0 = st(0).toVar(), q = st(1).toVar(), s2 = st(2).toVar(), a = st(3).toVar(), b = st(4).toVar(), c = st(5).toVar(), t = s2.y, wide = s2.x, S = s0.w, u = A.x, v = A.y;
  const X = rot(q, vec3(1, 0, 0)).toVar(), Yy = rot(q, vec3(0, 1, 0)).toVar(), Z = rot(q, vec3(0, 0, 1)).toVar();
  const out = (x) => X.mul(cos(x)).add(Yy.mul(sin(x))), uneven = (x) => sin(x.mul(2).add(1.1).add(t.mul(0.21))).mul(0.055).add(sin(x.mul(3).sub(t.mul(0.17))).mul(0.035)).add(1);
  const E = out(u).toVar(), swell = smoothstep(-0.2, 1, cos(u.mul(11).add(sin(u.mul(2)).mul(0.8)))).mul(sin(u.mul(3).add(0.7)).mul(0.22).add(0.3)).add(0.74).mul(sin(u.add(0.8)).mul(0.14).add(1)), round = E.mul(cos(v)).add(Z.mul(sin(v)));
  const rim = s0.xyz.add(E.mul(S.mul(wide).mul(uneven(u)))).add(round.mul(S.mul(0.095).mul(swell)));
  const mid = (k) => { const m = k.oneMinus(); return s0.xyz.mul(m.mul(m).mul(m)).add(a.xyz.mul(k.mul(m).mul(m).mul(3))).add(b.xyz.mul(k.mul(k).mul(m).mul(3))).add(c.xyz.mul(k.mul(k).mul(k))); };
  const veil = (x, k0) => {
    const curl = smoothstep(0.86, 1, k0).toVar(), k = min(k0, 0.93).sub(curl.mul(0.05)).toVar(), tight = mix(float(1).sub(k.mul(0.26)), float(0.55).sub(k.mul(0.2)), c.w.mul(smoothstep(0.1, 0.5, k)));
    const pleat = sin(x.mul(22).add(sin(k.mul(5).add(x.mul(2))).mul(0.8))).mul(k.mul(0.028).add(0.02)), wave = sin(x.mul(3).add(k.mul(7)).sub(t.mul(1.15))).mul(k.mul(0.085).add(0.012)).add(sin(x.mul(2).sub(k.mul(4.3)).add(t.mul(0.7))).mul(k.mul(0.07))), d = k.sub(s2.z).div(0.085), hit = exp(d.mul(d).negate()).mul(s2.w).mul(0.13);
    const hem = sin(x.mul(11).add(1.7)).mul(0.03).mul(smoothstep(0.6, 1, k0));
    return mid(k.add(hem)).add(out(x).mul(S.mul(wide.mul(mix(1, 0.94, smoothstep(0, 0.2, k))).mul(uneven(x)).mul(tight).add(pleat).add(wave).add(hit).sub(curl.mul(0.1)))));
  };
  const F = surfaceOf(veil, u, A.w, 0.02, 0.012), comb = (x, k) => s0.xyz.add(out(x).mul(S.mul(wide.mul(uneven(x)).sub(0.06).sub(k.mul(0.13).mul(sin(x.mul(66)).mul(0.25).add(1)))))).add(Z.mul(S.mul(k.mul(-0.1).add(sin(x.mul(7).sub(t.mul(3.4))).mul(k).mul(0.05)))));
  const K = surfaceOf(comb, u, A.w, 0.01, 0.05);
  return { p: select(is(A, 0), rim, select(is(A, 1), F.p, K.p)), n: select(is(A, 0), round, select(is(A, 1), F.n, K.n)) };
};
export const gateSurface = (rig, base) => () => {
  const st = rig.state(base), say = st(4).w, A = aP(), u = A.x, k = A.w, N = normalize(normalWorldGeometry), rim = facing(N).oneMinus().toVar(), veil = is(A, 1), comb = is(A, 2);
  const nz = noiseIf(true, vec3(cos(u).mul(3), sin(u).mul(3), k.mul(6).add(A.y.mul(0.6)))).toVar(), fine = noiseIf(true, vec3(cos(u).mul(14), sin(u).mul(14), k.mul(22).add(A.y.mul(2)))).toVar();
  const at = u.mul(11 / Math.PI).add(nz.mul(0.35).mul(k.add(0.2))), fork = smoothstep(0.35, 0.6, k), line = (x, w) => smoothstep(w, 0, abs(fract(x).sub(0.5))), vein = max(line(at, 0.12), line(at.add(mix(0, 0.27, fork)), 0.07).mul(fork)).mul(k.mul(-0.35).add(1)).toVar(), spot = smoothstep(0.35, 0.6, nz.add(fine.mul(0.4))).mul(smoothstep(0.2, 0.8, k)).toVar(), hem = smoothstep(0.9, 1, k).toVar();
  const c = select(veil, mix(mix(color(0x8f8768), color(0x5f4a36), vein.mul(0.7)), color(0x46272c), spot.mul(0.65)), select(comb, color(0xb7ac7e), mix(mix(color(0x3f3228), color(0x86775a), smoothstep(-0.3, 0.5, nz.add(fine.mul(0.5)))), color(0x4a2a2a), smoothstep(0.2, -0.8, cos(u.mul(11).add(sin(u.mul(2)).mul(0.8)))).mul(0.5))));
  const a = select(veil, float(0.09).add(vein.mul(0.32)).add(spot.mul(0.28)).add(rim.pow(2.2).mul(0.5)).add(hem.mul(0.22)).add(smoothstep(0.12, 0, k).mul(0.35)).clamp(0, 0.64), select(comb, smoothstep(0.5, 0.9, fract(u.mul(33 / Math.PI))).mul(k.oneMinus().mul(0.5).add(0.15)).clamp(0, 0.6), 1));
  return { color: c, alpha: a, airy: true, depthWrite: true, mask: a.greaterThan(0.02), roughness: select(veil, float(0.3), float(0.42).add(fine.mul(0.12))), specular: float(0.6), clearcoat: select(veil, 0, 0.35), clearcoatRoughness: float(0.2), translucency: c.mul(select(veil, float(1.2), float(0.55))).mul(vec3(1.35, 1.1, 0.85)), iridescence: select(veil, float(0.4), float(0.12)), iridescenceThickness: float(300).add(nz.mul(90)).add(k.mul(120)), emissive: JADE.mul(speech(u, say, 0.4).mul(select(veil, k.oneMinus().mul(0.35), 0.55))).add(vec3(0.2, 0.085, 0.075).mul(U.moon).mul(select(veil, vein.mul(k.oneMinus()).add(0.06), 0.35))), normal: N.add(vec3(fine, nz, fine.negate()).mul(select(veil, 0.04, 0.16))) };
};

// ---- stilt: one cord, folded into a crown; the five low bends are its feet ----
export function stiltGeo() {
  const g = new Geo(SPEC), r = rng(12);
  const rough = (u) => { const f = u * 5, i = Math.floor(f) % 5, k = f - Math.floor(f), y = Math.sin(Math.PI * k) ** 2, a = ((i + k) / 5) * TAU, R = 1.05 - 0.4 * y; return [Math.cos(a) * R, y * 1.9, Math.sin(a) * R]; };
  g.grid(190, 9, (u0, v) => { const f = u0 * 5, i5 = Math.floor(f), k5 = f - i5, u = (i5 + k5 - 0.115 * Math.sin(k5 * TAU)) / 5, p = rough(u) /* closest together where it bends round a foot */, a = u * TAU, b = v * TAU, n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; return { position: p.map((x, i) => x + n[i] * 0.06), normal: n, aP: [u, b, 0, 0] }; });
  for (let i = 0; i < 46; i++) { // what grows on its shoulders: a scrub of small loops, like the fur on the arches, rooted in patches
    const c = [0.42, 0.55, 1.5, 2.46, 2.58, 3.5, 4.44][i % 7] + (r() - 0.5) * 0.16, u = c / 5, p = rough(u), yaw = r() * TAU, d = 0.02 + 0.035 * r(), H = 0.05 + 0.09 * r() ** 2, lean = (r() - 0.5) * 0.8, ox = (r() - 0.5) * 0.12, oz = (r() - 0.5) * 0.12, w = 0.006 + 0.006 * r(), cy = Math.cos(yaw), sy = Math.sin(yaw);
    g.grid(9, 3, (x, y) => { const a = x * Math.PI, b = y * TAU, U = -Math.cos(a) * d, Y = Math.sin(a) * H - 0.012, f = w * (1.25 - 0.5 * Math.sin(a)), q = -Math.cos(a) * Math.cos(b), n = [cy * q - sy * Math.sin(b), Math.sin(a) * Math.cos(b), sy * q + cy * Math.sin(b)], o = [ox + cy * U - sy * lean * Y, Y, oz + sy * U + cy * lean * Y]; return { position: p.map((v, k) => v + o[k] + n[k] * f), normal: n, aP: [u, b, 1 + (i % 2), 0] }; });
  }
  g.grid(110, 16, (u, v) => { const a = u * TAU, b = v * TAU, n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; return { position: [Math.cos(a) * 0.45 + n[0] * 0.15, 1.7 + n[1] * 0.15, Math.sin(a) * 0.45 + n[2] * 0.15], normal: n, aP: [a, b, 4, 0] }; }); // the soft ring slung from its five shoulders
  for (let i = 0; i < 5; i++) { const a = ((i + 0.5) / 5) * TAU + 0.62; g.grid(12, 8, (x, y) => { const w = x * TAU, b = y * Math.PI, n = [Math.cos(w) * Math.sin(b), Math.cos(b), Math.sin(w) * Math.sin(b)], R = [0.036, 0.022, 0.03, 0.019, 0.027][i]; return { position: [Math.cos(a) * 0.58 + n[0] * R, 1.66 + n[1] * R, Math.sin(a) * 0.58 + n[2] * R], normal: n, aP: [a, R, 5, 0] }; }); } // dark organs all round, for an animal without a front
  const o = g.build(); o.userData.nearAt = 0.4; o.userData.midAt = 0.14; o.userData.mid = 0.5; return o;
}
const STILT_ROUGH = (u) => { const f = u.mul(5), k = fract(f), y = sin(k.mul(Math.PI)).pow(2), a = u.mul(TAU), R = float(1.05).sub(y.mul(0.4)); return vec3(cos(a).mul(R), y.mul(1.9), sin(a).mul(R)); };
/** 0: middle, height of the shoulders; w: size. 1: how open, where it is turned, speech, seed. 2 to 6: the feet, w: how far the bend after that foot is let down. */
export const stiltPose = (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s0 = st(0).toVar(), s1 = st(1).toVar(), S = s0.w, F = [2, 3, 4, 5, 6].map((k) => st(k).toVar()), pick = (i) => { let o = F[0]; for (let k = 1; k < 5; k++) o = select(i.sub(k).abs().lessThan(0.5), F[k], o); return o; };
  const ground = F[0].y.add(F[1].y).add(F[2].y).add(F[3].y).add(F[4].y).div(5).toVar();
  const at = (u) => {
    const f = fract(u.add(1)).mul(5).toVar(), i = floor(f).min(4).toVar(), k = f.sub(i).toVar(), a = pick(i).toVar(), b = pick(i.add(1).mod(5)).toVar(), ang = s1.y.add(i.add(0.5).mul(TAU / 5)), way = vec3(cos(ang), 0, sin(ang)).toVar(), lean = sin(i.mul(2.4).add(s1.w.mul(20))).toVar();
    const down = a.w, high = s0.y.add(lean.mul(0.13).mul(S)).mul(s1.x.oneMinus()).add(ground.add(S.mul(0.05)).mul(s1.x)), top = vec3(s0.x, mix(high, ground.add(S.mul(0.1)), down), s0.z).add(way.mul(S.mul(mix(mix(float(0.43).add(lean.mul(0.07)), 1.1, s1.x), 1.0, down)))).toVar();
    const near = k.lessThan(0.5), foot = select(near, a.xyz, b.xyz).toVar(), h = select(near, k, k.oneMinus()).mul(2).toVar(); // 0 at the foot, 1 on the shoulder
    // Round the middle at one pace, in and out at another: so it swings through the ground, and over the shoulder, without a corner.
    const go = h.add(sin(h.mul(TAU)).mul(0.1)).toVar(), up = smoothstep(0, 1, h).mul(0.55).add(sin(h.mul(Math.PI / 2)).pow(2).mul(0.45));
    const fx = foot.x.sub(s0.x), fz = foot.z.sub(s0.z), tx = top.x.sub(s0.x), tz = top.z.sub(s0.z), rf = fx.mul(fx).add(fz.mul(fz)).sqrt(), rt = tx.mul(tx).add(tz.mul(tz)).sqrt(), turn = atan(fx.mul(tz).sub(fz.mul(tx)), fx.mul(tx).add(fz.mul(tz))), w = atan(fz, fx).add(turn.mul(go)), knee = sin(h.mul(Math.PI)).pow(2).mul(S).mul(0.13).mul(s1.x.oneMinus()), R = mix(rf, rt, up).add(knee);
    return vec3(s0.x.add(cos(w).mul(R)), mix(foot.y, top.y, up), s0.z.add(sin(w).mul(R)));
  };
  const u = A.x, c = at(u).toVar(), t = normalize(at(u.add(0.004)).sub(at(u.sub(0.004)))).toVar(), out = normalize(vec3(c.x.sub(s0.x), 0.02, c.z.sub(s0.z))).toVar(), n1 = normalize(out.sub(t.mul(dot(out, t)))).toVar(), n2 = cross(t, n1).toVar();
  const h = abs(fract(u.mul(5)).sub(0.5)).mul(2).oneMinus().toVar(), joint = pow(abs(sin(u.mul(TAU * 17.5).add(sin(u.mul(TAU * 3)).mul(1.4)))), 26).mul(0.34), r = S.mul(mix(0.034, 0.088, smoothstep(0.35, 1, h)).add(smoothstep(0.16, 0, h).mul(0.03))).mul(joint.add(1)).mul(sin(u.mul(31).add(s1.w.mul(9))).mul(0.16).add(sin(u.mul(73)).mul(0.09)).add(1)), v = A.y;
  const cord = c.add(n1.mul(cos(v).mul(r))).add(n2.mul(sin(v).mul(r))).add(vec3(0, smoothstep(0.1, 0, h).mul(r).mul(0.8), 0)), grown = P.sub(STILT_ROUGH(u)), upw = normalize(vec3(0, 1, 0).add(out.mul(0.35)));
  const X = normalize(cross(upw, vec3(0.3, 0, 1))), Z = cross(X, upw), garden = c.add(X.mul(grown.x).add(upw.mul(grown.y)).add(Z.mul(grown.z)).mul(S)).add(upw.mul(r.mul(0.5)));
  // The ring hangs between the shoulders, sags where nothing holds it, and breathes.
  const mid = (x) => { const w = x.add(s1.y), hold = cos(x.mul(5).sub(Math.PI)).mul(0.5).add(0.5), lift = sin(x.sub(Math.PI / 5).div(TAU / 5).floor().mul(0)); return vec3(s0.x.add(cos(w).mul(S.mul(mix(mix(float(0.4), 0.47, hold), 1.02, s1.x)))), mix(s0.y.sub(S.mul(mix(0.25, 0.085, hold))), ground.add(S.mul(0.07)), s1.x).add(lift.mul(0)), s0.z.add(sin(w).mul(S.mul(mix(mix(float(0.4), 0.47, hold), 1.02, s1.x))))); };
  const mantle = (x, y) => { const hold = cos(x.mul(5).sub(Math.PI)).mul(0.5).add(0.5), fat = mix(float(0.165), 0.095, hold).mul(sin(x.add(s1.w.mul(9))).mul(0.14).add(1)).mul(mix(1, 0.6, s1.x)).add(sin(y.mul(3).add(x.mul(26)).add(sin(x.mul(4)).mul(2))).mul(0.0085)).add(sin(x.mul(2).add(s1.y.mul(3)).add(s0.x.mul(6))).mul(0.006)), w = x.add(s1.y), E = vec3(cos(w), 0, sin(w)), socket = cos(x.sub(0.62).mul(5)).add(1).mul(5).add(cos(y.add(0.25)).oneMinus().mul(9)).toVar(), lid = exp(socket.negate()).mul(0.03).sub(exp(socket.mul(-5)).mul(0.03)).mul(s1.x.oneMinus()); return mid(x).add(E.mul(cos(y).mul(fat.add(lid)).mul(S))).add(vec3(0, sin(y).mul(fat).mul(S).mul(mix(1.15, 0.6, s1.x)), 0)); };
  const Mt = surfaceOf(mantle, u, v, 0.03, 0.06), ew = u.add(s1.y), orb = mantle(u, float(-0.25)).add(N0.mul(v.mul(S))).sub(vec3(cos(ew), 0, sin(ew)).mul(S.mul(0.008)));
  return { p: select(is(A, 0), cord, select(is(A, 4), Mt.p, select(is(A, 5), orb, garden))), n: select(is(A, 0), n1.mul(cos(v)).add(n2.mul(sin(v))), select(is(A, 4), Mt.n.negate(), select(is(A, 5), N0, X.mul(N0.x).add(upw.mul(N0.y)).add(Z.mul(N0.z))))) };
};
export const stiltSurface = (rig, base) => () => {
  const s1 = rig.state(base)(1), A = aP(), u = A.x, h = abs(fract(u.mul(5)).sub(0.5)).mul(2).oneMinus(), N = normalize(normalWorldGeometry), nz = noiseIf(true, vec3(u.mul(60), cos(A.y).mul(1.1), sin(A.y).mul(1.1).add(s1.w.mul(20)))).toVar(), fib = noiseIf(true, vec3(u.mul(1050), cos(A.y).mul(4), sin(A.y).mul(4))).toVar(), fleck = smoothstep(0.1, 0.42, noiseIf(true, vec3(u.mul(400), cos(A.y).mul(1.7), sin(A.y).mul(1.7).add(s1.w.mul(9))))).toVar(), joint = pow(abs(sin(u.mul(TAU * 17.5).add(sin(u.mul(TAU * 3)).mul(1.4)))), 26).toVar(), grown = A.z.greaterThan(0.5).and(A.z.lessThan(3.5)), mantle = is(A, 4), orb = is(A, 5), skin = noiseIf(true, vec3(cos(u).mul(5), sin(u).mul(5), A.y.mul(1.3))).toVar(), spots = smoothstep(0.12, 0.4, noiseIf(true, vec3(cos(u).mul(13), sin(u).mul(13), A.y.mul(3)))).toVar();
  const socket = cos(u.sub(0.62).mul(5)).add(1).mul(5).add(cos(A.y.add(0.25)).oneMinus().mul(9)), creases = smoothstep(0.1, 0, abs(noiseIf(true, vec3(cos(u).mul(9), sin(u).mul(9), A.y.mul(2.2).add(s1.w.mul(5)))))).toVar();
  let c = mix(color(0x23251d), color(0x5d604d), smoothstep(-0.45, 0.65, nz.mul(0.6).add(fib.mul(0.35)))); c = mix(c, color(0x82685a), smoothstep(0.3, 1, h).mul(0.8).mul(nz.mul(0.25).add(0.85))); c = mix(c, color(0x2a1a22), fleck.mul(smoothstep(0.1, 0.7, h)).mul(0.7)); c = mix(c, color(0x1a1815), joint.mul(0.45)); c = mix(c, color(0x4c4636), smoothstep(0.2, 0.02, h).mul(0.5)); c = select(grown, mix(color(0x33382c), color(0x68705a), nz.mul(0.5).add(0.5)), c);
  c = select(mantle, mix(mix(color(0x4a3a3c), color(0x94806a), skin.mul(0.6).add(0.5).clamp(0, 1)), color(0x2a1a22), max(max(spots.mul(0.7), creases.mul(0.4)), exp(socket.mul(-1.6)).mul(0.75))), select(orb, color(0x1a0b07), c));
  return { color: c, solid: true, roughness: select(orb, 0.16, select(mantle, float(0.5).add(creases.mul(0.15)), float(1))).mul(select(grown.or(mantle).or(orb), float(1), mix(float(0.34), 0.6, fib.mul(0.5).add(0.5)))).mul(select(grown, float(0.7), float(1))), specular: float(0.55), clearcoat: select(grown, 0, select(orb, 0.6, select(mantle, 0.16, 0.12))), clearcoatRoughness: float(0.25), translucency: select(mantle, c.mul(vec3(1.5, 1.0, 0.75)), vec3(0)).add(c.mul(select(grown, float(0.4), smoothstep(0.4, 1, h).mul(0.35).add(0.1)))), normal: N.add(vec3(nz, fib, nz.negate()).mul(0.18)), emissive: JADE.mul(select(mantle.or(orb), speech(u, s1.z, 0.5), speech(u.mul(TAU), s1.z, 0.5)).mul(select(grown, 0.1, 0.4))).add(vec3(0.16, 0.07, 0.045).mul(U.moon).mul(select(mantle, spots.oneMinus().mul(0.8), 0))) };
};

// ---- penny: the bone wheel an old threader turns into ----
export function pennyGeo() {
  const g = new Geo(SPEC), r = rng(9), ex = () => ({ aP: [0, 0, 0, 0] }), pts = [], rad = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.cos(a) * (1 + 0.025 * Math.sin(a * 2 + 1)), 0.02 * Math.sin(a * 3), Math.sin(a)]); rad.push(0.105 * (1 + 0.16 * Math.sin(a * 7 + 1) * Math.sin(a * 2))); }
  g.tube(pts, rad, 8, (v) => ({ aP: [v * TAU, 0, 0, 0] }));
  for (const [q, w, R, e] of [[0.3, 0.5, 0.37, 0.12], [0.62, 2.15, 0.31, 0.2], [0.66, 3.2, 0.25, 0.1], [0.6, 4.2, 0.33, 0.16], [0.7, 5.15, 0.22, 0.1], [0.2, 3.3, 0.2, 0.2], [0.76, 1.25, 0.17, 0.1], [0.77, 5.85, 0.16, 0.15]]) { const L = [], S = []; for (let k = 0; k <= 16; k++) { const a = (k / 16) * TAU, o = R * (1 + e * Math.sin(a * 2 + w) + 0.06 * Math.sin(a * 3 + q * 9)); L.push([Math.cos(w) * q + Math.cos(a) * o, 0.035 * Math.sin(a + w), Math.sin(w) * q + Math.sin(a) * o]); S.push(0.042 * (1 + 0.3 * Math.sin(a * 2 + w * 3))); } g.tube(L, S, 6, (v) => ({ aP: [w, v * 6, 1, v] })); } // lace of closed cells, no two alike
  const n = 0; let a0 = 0; for (let i = 0; i < n; i++) { const w = (TAU / n) * (0.8 + 0.4 * r()), a = a0 + w / 2, half = w * 0.36, In = 0.4 + 0.14 * r(), L = [], R = [], bow = (r() - 0.5) * 0.16; a0 += w; for (let k = 0; k <= 12; k++) { const t = k / 12, s = Math.sin(Math.PI * t), b = a - Math.cos(Math.PI * t) * half * (1 - 0.1 * s) + bow * s, q = 0.96 - (0.96 - In) * s ** 0.8; L.push([Math.cos(b) * q, 0.05 * s * (i % 2 ? 1 : -1), Math.sin(b) * q]); R.push(0.05 * (1 - 0.35 * s) * (0.85 + 0.3 * r())); } g.tube(L, R, 6, (v) => ({ aP: [a, v * 6, 1, v] })); void ex; }
  const o = g.build(); o.userData.nearAt = 0.45; o.userData.midAt = 0.15; return o;
}
export const pennyPose = (st) => put(st, attribute('position', 'vec3'), attribute('normal', 'vec3'));
export const pennySurface = (rig, base) => () => {
  const s2 = rig.state(base)(2), P = attribute('position', 'vec3'), N = normalize(normalWorldGeometry), nz = noiseIf(true, P.mul(5).add(s2.w.mul(30))).toVar(), fine = noiseIf(true, P.mul(vec3(19, 26, 19)).add(s2.w.mul(9))).toVar(), pore = smoothstep(0.42, 0.62, fine);
  let c = mix(color(0x4a4540), color(0x8d8778), smoothstep(-0.4, 0.45, nz.add(fine.mul(0.4)))); c = mix(c, color(0x3a3326), pore.mul(0.8)); c = mix(c, color(0x4a5a48), smoothstep(0.15, 0.6, noiseIf(true, P.mul(2.3).add(s2.w.mul(77)))).mul(0.5));
  return { color: c, solid: true, roughness: float(0.5).add(fine.mul(0.12)), specular: float(0.5), translucency: c.mul(0.28), normal: N.add(vec3(fine, nz, fine.negate()).mul(0.22)), emissive: JADE.mul(speech(attribute('aP', 'vec4').x, s2.x).mul(0.35)) };
};

// ---- mooring: a lantern of gas on a closed line ----
export function mooringGeo() {
  const g = new Geo(SPEC), r = 0.4;
  g.grid(80, 16, (u, v) => { const a = u * TAU, b = v * TAU; return { position: [Math.cos(a) * (1 + r * Math.cos(b)), Math.sin(a) * (1 + r * Math.cos(b)), r * Math.sin(b)], normal: [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)], aP: [a, b, 0, 0] }; });
  g.grid(48, 5, (u, k0) => { const a = u * TAU, k = k0; return { position: [Math.cos(a) * k * 0.66, Math.sin(a) * k * 0.66, 0], normal: [0, 0, 1], aP: [a, 0, 1, k] }; });
  g.grid(90, 5, (u, v) => { const k = 1 - Math.abs(2 * u - 1); return { position: [(u < 0.5 ? -1 : 1) * 0.1, -1.3 - k * 5, 0], normal: [Math.cos(v * TAU), 0, Math.sin(v * TAU)], aP: [u, v * TAU, 2, k] }; });
  for (let i = 0; i < 6; i++) { const u = [0.12, 0.27, 0.41, 0.56, 0.7, 0.9][i], k = 1 - Math.abs(2 * u - 1), R = [0.05, 0.034, 0.06, 0.04, 0.055, 0.032][i]; g.grid(8, 6, (x, y) => { const w = x * TAU, b = y * Math.PI, n = [Math.cos(w) * Math.sin(b), Math.cos(b), Math.sin(w) * Math.sin(b)]; return { position: [(u < 0.5 ? -0.1 : 0.1) + n[0] * R, -1.3 - k * 5 + n[1] * R * 1.3, n[2] * R], normal: n, aP: [u, R, 3, k] }; }); }
  const o = g.build(); o.userData.nearAt = 0.4; o.userData.midAt = 0.14; o.userData.mid = 0.5; return o;
}
/** 0, 1 as ever. 2: the bend of the line, w how full of gas. 3: its lowest point, w: its clock. 4: speech, swallow running up the line, -, seed. */
const seams = (x, seed) => x.mul(4.5).add(sin(x.add(seed)).mul(0.9)).add(sin(x.mul(2).add(seed.mul(1.3))).mul(0.45)).add(1.5708 - 4.5 * 1.5708); // nine of them, unevenly spaced
export const mooringPose = (st) => {
  const A = aP(), N0 = attribute('normal', 'vec3'), s0 = st(0).toVar(), q = st(1).toVar(), s2 = st(2).toVar(), s3 = st(3).toVar(), s4 = st(4).toVar(), S = s0.w, seed = s4.w.mul(30), t = s3.w, u = A.x, v = A.y;
  const X = rot(q, vec3(1, 0, 0)).toVar(), Yy = rot(q, vec3(0, 1, 0)).toVar(), Z = rot(q, vec3(0, 0, 1)).toVar();
  const lop = (x) => sin(x.sub(1.2)).mul(0.13).add(sin(x.mul(2).add(seed.mul(1.7))).mul(0.09)).add(1);
  const bag = (x, y) => { // eight seams that draw the skin in, the bellies between them hang a little
    const seam = pow(abs(cos(seams(x, seed))), 0.5), pinch = seam.mul(0.34).add(0.66).mul(sin(x.add(sin(seed).mul(0.35))).mul(0.6).add(0.95)), r = pinch.mul(s2.w).mul(0.4).mul(sin(y.mul(3).add(x.mul(5))).mul(0.03).add(1)).add(sin(y.mul(9).add(sin(x.mul(4)).mul(2))).mul(0.008).mul(smoothstep(0.2, -1, cos(y)))), R = lop(x).mul(sin(t.mul(0.7).add(x)).mul(0.012).add(1)), E = X.mul(cos(x)).add(Yy.mul(sin(x))), way = X.mul(cos(x).mul(0.66)).add(Yy.mul(sin(x).mul(1.22))); // longer than wide, all the gas at the top
    return s0.xyz.add(way.mul(S.mul(R))).add(E.mul(S.mul(cos(y).mul(r)))).add(Z.mul(S.mul(sin(y).mul(r).mul(1.25).add(sin(x.mul(2).add(t.mul(0.4))).mul(0.06)))));
  };
  const film = (x, k) => s0.xyz.add(X.mul(cos(x).mul(0.66)).add(Yy.mul(sin(x).mul(1.22))).mul(S.mul(k).mul(lop(x)).mul(0.86))).add(Z.mul(S.mul(k.mul(k).oneMinus().mul(sin(t.mul(0.9)).mul(0.1).add(0.07)).add(sin(x.mul(2).add(t.mul(0.4))).mul(0.06).mul(k)))));
  const from = s0.xyz.sub(Yy.mul(S.mul(1.25))).toVar(), line = (w) => { const k = abs(w.mul(2).sub(1)).oneMinus().toVar(), side = sign(w.sub(0.5)), m = k.oneMinus(), c = from.mul(m.mul(m)).add(s2.xyz.mul(k.mul(m).mul(2))).add(s3.xyz.mul(k.mul(k))), open = k.mul(m).mul(0.55).add(m.mul(0.08)).add(smoothstep(1, 0.93, k).mul(0.05)).mul(sin(k.mul(9).add(t.mul(0.5))).mul(0.25).add(1)); return c.add(X.mul(side.mul(open).mul(0.42).mul(S.mul(0.4).add(0.35)))).add(vec3(sin(k.mul(8).sub(t.mul(0.9))), 0, cos(k.mul(7).sub(t.mul(0.7)))).mul(k.mul(0.03))); };
  const c = line(u).toVar(), T = normalize(line(u.add(0.006)).sub(line(u.sub(0.006)))), n1 = normalize(cross(T, Z)), n2 = cross(T, n1), lump = exp(pow(A.w.sub(s4.y).div(0.04), 2).negate()).mul(0.02), r = float(0.02).add(lump).add(smoothstep(0.1, 0, A.w).pow(2).mul(0.05));
  const B = surfaceOf(bag, u, v, 0.03, 0.06), D = { p: film(u, A.w), n: surfaceOf(film, u, A.w.clamp(0.12, 0.98), 0.12, 0.02).n }, rope = n1.mul(cos(v)).add(n2.mul(sin(v)));
  return { p: select(is(A, 0), B.p, select(is(A, 1), D.p, select(is(A, 2), c.add(rope.mul(r)), c.add(N0.mul(A.y.mul(0.62)))))), n: select(is(A, 0), B.n, select(is(A, 1), D.n, select(is(A, 2), rope, N0))) };
};
export const mooringSurface = (rig, base) => () => {
  const st = rig.state(base), s4 = st(4), A = aP(), u = A.x, v = A.y, N = normalize(normalWorldGeometry), rim = facing(N).oneMinus().toVar(), bag = is(A, 0), film = is(A, 1), seed = s4.w.mul(30), from = select(film, A.w.mul(3.4), 3.4);
  const seam = abs(cos(seams(u, seed))).toVar(), nz = noiseIf(true, vec3(cos(u).mul(from), sin(u).mul(from), cos(v).mul(select(film, 0, 1.6)).add(seed))).toVar(), fine = noiseIf(true, vec3(cos(u).mul(from).mul(3), sin(u).mul(from).mul(3), v.mul(select(film, 0, 7)).add(seed))).toVar(), dark = smoothstep(0.22, 0.02, seam).toVar(), net = smoothstep(0.12, 0, abs(nz.add(fine.mul(0.25)))).toVar();
  const c = select(bag, mix(mix(color(0x5f5a40), color(0x9a8f68), nz.mul(0.7).add(0.5).clamp(0, 1)), color(0x4a2c26), max(dark.mul(0.85), max(net.mul(0.7), smoothstep(0.1, 0, abs(fine)).mul(0.35)))), select(film, mix(color(0xb5b491), color(0x8a7a58), net.mul(0.6)), color(0x6b5a3c)));
  const a = select(bag, float(0.1).add(rim.pow(1.5).mul(0.52)).add(dark.mul(0.3)).add(net.mul(0.12)).clamp(0, 0.64), select(film, float(0.04).add(net.mul(0.12)).add(rim.pow(3).mul(0.25)).add(smoothstep(0.7, 1, A.w).mul(0.15)), 1));
  return { color: c, alpha: a, airy: true, depthWrite: true, mask: a.greaterThan(0.02), roughness: select(bag, float(0.52).add(fine.mul(0.1)), float(0.45)), specular: float(0.6), clearcoat: float(0), normal: N.add(vec3(fine, nz, fine.negate()).mul(select(bag, 0.22, 0.05))), translucency: c.mul(vec3(1.15, 0.92, 0.66)), iridescence: select(film, float(0.7), select(bag, float(0.25), float(0))), iridescenceThickness: float(280).add(nz.mul(110)).add(A.w.mul(130)), emissive: JADE.mul(speech(u, select(bag.or(film), s4.x, -1), 0.5).mul(0.4)) };
};

// ---- breather: a pleated collar in the ground ----
export function breatherGeo() {
  const g = new Geo(SPEC), prof = (k) => { const a = (-0.35 + 1.45 * Math.min(1, k / 0.8)) * Math.PI; return k < 0.8 ? [0.6 + 0.42 * Math.cos(a), 0.28 + 0.5 * Math.sin(a)] : [0.2 * (1 - (k - 0.8) / 0.2), 0.12]; };
  g.grid(120, 20, (u, k) => { const a = u * TAU, [R, y] = prof(k); return { position: [Math.cos(a) * R, y, Math.sin(a) * R], normal: [Math.cos(a), 0.4, Math.sin(a)], aP: [a, 0, 0, k] }; });
  const o = g.build(); o.userData.nearAt = 0.45; o.userData.midAt = 0.15; o.userData.mid = 0.5; return o;
}
/** 0 as ever. 1: way it stands. 2: how open, how swollen, clock, seed. 3: speech. */
const pleats = (x, j, seed) => x.mul(29).add(sin(x.mul(2).add(seed)).mul(2.4)).add(sin(x.mul(5).add(seed.mul(1.7))).mul(1.5)).add(sin(x.mul(3).add(j.mul(4))).mul(1.1)); // some wide, some narrow, wandering into each other
export const breatherPose = (st) => {
  const A = aP(), s2 = st(2).toVar(), open = s2.x, seed = s2.w.mul(30), t = s2.z;
  const f = (x, k) => {
    const j = min(k.div(0.8), 1), a = j.mul(1.45).sub(0.35).mul(Math.PI).toVar(), into = smoothstep(0.8, 1, k).toVar(), lobe = sin(x.mul(2).add(seed)).mul(0.05).add(sin(x.mul(3).add(seed.mul(1.6)).add(t.mul(0.2))).mul(0.045)).add(1), lip = exp(pow(j.sub(0.6).div(0.2), 2).negate()).toVar();
    const mid = mix(float(0.47), 0.74, open).mul(lobe), fold = sin(pleats(x, j, seed)).mul(sin(x.mul(4).add(seed)).mul(0.012).add(0.03)).mul(smoothstep(0, 0.25, j)).mul(into.oneMinus()).add(sin(x.mul(9).add(seed)).mul(0.035).mul(lip)), w = mix(float(0.4), 0.3, open), R = mid.add(cos(a).mul(w.add(fold))).max(0.015).mul(into.oneMinus()), y = sin(a).mul(float(0.46).add(s2.y.mul(0.14)).add(fold)).add(0.24).add(s2.y.mul(0.08)).add(sin(x.mul(5).add(t.mul(0.6))).mul(0.03).mul(lip)).add(into.mul(0.16)).add(fold.mul(0.8).mul(lip));
    return vec3(cos(x).mul(R).mul(1.16), y.mul(sin(x.add(seed.mul(2))).mul(0.16).add(1)).sub(0.13), sin(x).mul(R).mul(0.88));
  };
  const F = surfaceOf(f, A.x, A.w, 0.02, 0.02); return put(st, F.p, F.n.negate());
};
export const breatherSurface = (rig, base) => () => {
  const st = rig.state(base), s2 = st(2), A = aP(), u = A.x, k = A.w, N = normalize(normalWorldGeometry), seed = s2.w.mul(30), j = k.div(0.8), nz = noiseIf(true, vec3(cos(u).mul(4), k.mul(9), sin(u).mul(4).add(seed))).toVar(), fine = noiseIf(true, vec3(u.mul(24), k.mul(6), seed)).toVar();
  const fold = sin(pleats(u, j, seed)).mul(0.5).add(0.5), lip = smoothstep(0.12, 0.02, abs(j.sub(0.62).add(nz.mul(0.05)))).toVar(), inner = smoothstep(0.72, 0.95, j).toVar();
  let c = mix(color(0x1f2119), color(0x56584a), fold.mul(0.6).add(nz.mul(0.4)).add(fine.mul(0.3)).clamp(0, 1)); c = mix(c, color(0x7d8a72), smoothstep(0.2, 0.6, nz.add(fine.mul(0.4))).mul(smoothstep(0.5, 0.2, j)).mul(0.6)); c = mix(c, color(0x9c9a78), lip.mul(0.6)); c = mix(c, color(0x9a946e).mul(fold.mul(0.4).add(0.6)), inner);
  return { color: c, roughness: mix(0.62, 0.3, lip), specular: float(0.45), clearcoat: lip.mul(0.35), clearcoatRoughness: float(0.25), translucency: c.mul(vec3(1.4, 1.05, 0.8)).mul(lip.mul(0.9).add(inner.mul(0.8)).add(0.15)), ao: mix(1, 0.75, inner).mul(fold.mul(0.4).add(0.6)), normal: N.add(vec3(fine, nz, fine.negate()).mul(0.12)), emissive: JADE.mul(speech(u, st(3).x, 0.5).mul(lip.add(0.15)).mul(0.5)) };
};

// ---- the breath itself: a ring of gas ----
export function gasGeo() { const g = new Geo(SPEC); g.grid(56, 10, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.2; return { position: [Math.cos(a) * (1 + r * Math.cos(b)), r * Math.sin(b), Math.sin(a) * (1 + r * Math.cos(b))], normal: [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], aP: [a, b, 0, 0] }; }); return g.build(); }
/** 0: place, how wide. 1 as ever. 2: how thick, wobble, clock, how clear. */
export const gasPose = (st) => { const A = aP(), s2 = st(2).toVar(), u = A.x, v = A.y, R = sin(u.mul(3).add(s2.z.mul(4))).mul(s2.y).add(sin(u.mul(2).sub(s2.z.mul(2.3))).mul(s2.y.mul(0.7))).add(1), r = s2.x.mul(sin(u.mul(5).add(s2.z.mul(6))).mul(0.16).add(1)), E = vec3(cos(u), 0, sin(u)), n = E.mul(cos(v)).add(vec3(0, sin(v), 0)); return put(st, E.mul(R).add(n.mul(r)).add(vec3(0, sin(u.mul(2).add(s2.z.mul(3))).mul(s2.y), 0)), n); };
export const gasSurface = (rig, base) => () => { const s2 = rig.state(base)(2), N = normalize(normalWorldGeometry), rim = facing(N).oneMinus().toVar(), a = rim.pow(1.7).mul(0.5).add(0.03).mul(s2.w); return { color: color(0x8f8f8c), alpha: a, mask: a.greaterThan(0.01), roughness: float(0.06), specular: float(1), translucency: vec3(0.16, 0.16, 0.15), iridescence: float(0.6), iridescenceThickness: float(340), emissive: U.skyColor.mul(smoothstep(0.86, 1, N.y).mul(0.3).add(rim.pow(4).mul(0.12))).mul(s2.w) }; };

// ---- food ----
export function grainGeo() { const g = new Geo(SPEC); g.ball([0, 0, 0], 1, 8, 6, () => ({ aP: [0, 0, 0, 0] })); return g.build(); }
export const grainPose = (st) => { const s = st(0), n = attribute('normal', 'vec3'); return { p: attribute('position', 'vec3').mul(s.w).add(s.xyz), n }; };
export const grainSurface = () => { const f = facing(normalize(normalWorldGeometry)); return { color: mix(color(0xc09a4a), color(0x5a3c18), smoothstep(0.5, 1, f)), solid: true, roughness: float(0.35), specular: float(0.6), translucency: vec3(0.35, 0.24, 0.08) }; };
void vec4;
