// The bodies of the far sea. Each is a closed line: a mesh that only knows how far round it a point lies, and a pose that puts it into the world.
// aP: x round the ring in radians, y round the tube or a second count, z which part, w how far out along that part.
import { Fn, vec2, vec3, vec4, float, attribute, positionWorld, normalWorldGeometry, cameraPosition, sin, cos, mix, smoothstep, select, If, normalize, cross, dot, abs, pow, exp, color, max, min, fract, floor, sign, atan, varying } from 'three/tsl';
import { Geo, rot } from '../life/rig.js';
import { rng } from '../core/noise.js';
import { noiseIf, bumpNormal } from '../plants/leaf.js';
import { tissue, thread } from './tissue.js';
import { FRILL, VEIL, ROPE, FEEL } from './cloth.js';
import { LIME, JADE, dark, awake } from './glow.js';
import { U } from '../core/env.js';

const TAU = Math.PI * 2, SPEC = { position: 3, normal: 3, aP: 4 }, aP = () => attribute('aP', 'vec4'), is = (p, k) => p.z.sub(k).abs().lessThan(0.5);
const eye = () => normalize(cameraPosition.sub(positionWorld)), facing = (n) => abs(dot(eye(), n));
const put = (st, p, n) => { const s = st(0), q = st(1); return { p: rot(q, p.mul(s.w)).add(s.xyz), n: rot(q, n) }; };
/** Three close points give the way a surface looks. f(x, k) is a point of it. */
const surfaceOf = (f, x, k, ex = 0.03, ek = 0.02) => { const p = f(x, k).toVar(), a = f(x.add(ex), k).sub(p), b = f(x, k.add(ek)).sub(p); return { p, n: normalize(cross(a, b)) }; };
/** Which way cloth looks. On its own, because what is set inside an If() for the normal alone never reaches the shader. */
const weave = (cloth, base, grid, x, k, prev) => Fn(() => { const a = cloth.skin(base, grid, x, k, prev); return normalize(cross(a.du, a.dk)); })();
/** The green line that runs once round a body when it speaks. phase below 0: silent. */
const speech = (u, phase, wide = 0.55) => { const d = fract(u.div(TAU).sub(phase).add(0.5)).sub(0.5).mul(TAU).div(wide); return exp(d.mul(d).negate()).mul(smoothstep(0, 0.08, phase)).mul(smoothstep(1, 0.92, phase)); };
/** The baked grain, laid on so many times along and round. */
const grain = (rig, x, y) => tissue(rig.renderer).a.sample(vec2(x, y)).toVar();

// ---- threader ----
export function threaderGeo() {
  const g = new Geo(SPEC), r = rng(3), ring = (nu, nv, part, rad, f = () => 0) => g.grid(nu, nv, (u, v) => { const a = u * TAU, b = v * TAU, R = 1 + f(a), c = Math.cos(a), s = Math.sin(a); return { position: [c * (R + rad * Math.cos(b)), s * (R + rad * Math.cos(b)), rad * Math.sin(b)], normal: [c * Math.cos(b), s * Math.cos(b), Math.sin(b)], aP: [a, b, part, 0] }; });
  ring(84, 14, 0, 0.17); ring(72, 6, 1, 0.045, (a) => 0.04 * Math.sin(a * 5));
  g.grid(14, 9, (u, v) => { const w = u * TAU, b = v * Math.PI, n = [Math.sin(b) * Math.cos(w), Math.sin(b) * Math.sin(w), Math.cos(b)], R = 0.07; return { position: [1.03 + n[0] * R, n[1] * R * 1.25, 0.09 + n[2] * R], normal: n, aP: [0, 0, 4, R] }; }); // the one dark organ, at the thick side, that looks where it is going
  let a = 0.5; while (a < TAU - 0.45) { const R = 0.028 + 0.036 * r() ** 1.5, an = a, off = r() - 0.5; g.grid(8, 5, (u, v) => { const w = u * TAU, b = v * Math.PI, n = [Math.cos(w) * Math.sin(b), Math.cos(b), Math.sin(w) * Math.sin(b)], p = n.map((k) => k * R); return { position: [Math.cos(an) * 0.87 + p[0], Math.sin(an) * 0.87 + p[1], p[2] + off * 0.1], normal: n, aP: [an, off, 2, R] }; }); a += 0.16 + 0.42 * r(); }
  g.grid(144, 8, (u, v) => { const w = u * TAU, R = 1.12 + 0.12 * v; return { position: [Math.cos(w) * R, Math.sin(w) * R, -0.05 - 0.42 * v], normal: [Math.cos(w), Math.sin(w), 0], aP: [w, 0, 3, v] }; });
  const o = g.build(); o.userData.nearAt = 0.5; o.userData.midAt = 0.15; o.userData.mid = 0.45; return o;
}
/** 0 place, size. 1 way it faces. 2: width, how far it has rolled through itself, wobble, its beat. 3: speech, gloss, age, seed. */
export const threaderPose = (cloth) => (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s2 = st(2).toVar(), s3 = st(3).toVar(), u = A.x, v = A.y, w = A.w, seed = s3.w.mul(40);
  const R = s2.x.mul(sin(u.mul(2).add(s2.w)).mul(s2.z).add(1).add(sin(u.mul(3).add(seed)).mul(0.028)).add(sin(u.add(seed.mul(1.7))).mul(0.035))).toVar();
  const chip = sin(u.mul(2).add(s2.w).add(1.3)).mul(s2.z.mul(0.8).add(0.035)).add(sin(u.mul(3).sub(s2.w.mul(0.6))).mul(0.02)).toVar();
  const r = float(0.17).mul(s2.x.max(0.3).pow(-0.5)).mul(sin(u.mul(11).add(seed)).mul(0.07).add(1)).mul(sin(u.mul(2).add(seed.mul(0.6))).mul(0.13).add(1)).mul(pow(cos(u).mul(0.5).add(0.5), 3).mul(0.95).add(0.86)).toVar(); // one side is the thick one
  const e = vec3(cos(u), sin(u), 0).toVar(), z = vec3(0, 0, 1), round = e.mul(cos(v)).add(z.mul(sin(v)));
  const body = e.mul(R).add(z.mul(chip)).add(round.mul(r));
  const gc = e.mul(R.add(r.mul(sin(u.mul(5).add(seed)).mul(0.38)))).add(z.mul(chip.add(r.mul(cos(u.mul(4).add(s2.y.mul(0.3))).mul(0.34))))), meal = st(4).toVar(), lump = exp(pow(sin(u.sub(meal.x).mul(0.5)).div(0.13), 2).negate()).mul(meal.y).mul(0.75), gut = gc.add(round.mul(r.mul(lump.add(0.27)).mul(sin(u.mul(9).sub(s2.y)).mul(0.3).add(1))));
  const c0 = vec3(cos(u).mul(0.87), sin(u).mul(0.87), v.mul(0.1)), bead = e.mul(R.sub(r.mul(0.62))).add(z.mul(chip.add(v.mul(r)))).add(P.sub(c0));
  // The fringe is cloth, worked out knot by knot in cloth.js. Here it is only sewn on where the skin ends.
  const at = float(attribute('who', 'float')).add(0.5).floor().mul(FRILL.nu * FRILL.nk).add(cloth.frillAt), seam = e.mul(R.add(r.mul(0.86))).add(z.mul(chip.sub(r.mul(0.5))));
  const p = select(is(A, 0), body, select(is(A, 1), gut, select(is(A, 2), bead, select(is(A, 4), vec3(R, 0, chip.add(r.mul(0.44))).add(P.sub(vec3(1, 0, 0.17))), seam)))), n = select(is(A, 2).or(is(A, 4)), N0, round), o = put(st, p, n), W = o.p.toVar();
  If(is(A, 3), () => { const x = u.div(TAU), a = cloth.skin(at, FRILL, x, w, st.prev), b = cloth.skin(at, FRILL, x, float(0), st.prev); W.addAssign(a.p.sub(b.p)); });
  return { p: W, n: select(is(A, 3), weave(cloth, at, FRILL, u.div(TAU), w, st.prev), o.n) };
};
export const threaderSurface = (rig, base) => () => {
  const st = rig.state(base), s3 = st(3), s2 = st(2), A = aP(), u = A.x, N = normalize(normalWorldGeometry), f = facing(N).toVar(), rim = f.oneMinus().toVar(), seed = s3.w, frill = is(A, 3), gut = is(A, 1), bead = is(A, 2), orb = is(A, 4), N0 = attribute('normal', 'vec3');
  const milk = noiseIf(true, vec3(cos(u).mul(2.2), sin(u).mul(2.2), A.y.mul(0.5).add(s2.y.mul(0.4)).add(seed.mul(30)))).toVar(), roll = A.y.add(s2.y.mul(0.35)), T = grain(rig, u.mul(9 / TAU).add(seed), roll.mul(2 / TAU).add(seed)), hair = T.x.sub(0.5);
  // Hairs of the fringe: they fork half way out, and end one by one, each at its own length.
  const lane = u.mul(104 / TAU).add(sin(u.mul(3).add(seed.mul(20))).mul(A.w).mul(0.6)).toVar(), ends = fract(sin(floor(lane.add(0.5)).mul(12.9898).add(seed.mul(7))).mul(43758.5)).toVar(), long = mix(0.62, 1.0, ends).toVar(), taper = smoothstep(long, long.sub(0.35), A.w).toVar(), rib = thread(lane, mix(0.12, 0.05, A.w).mul(taper.mul(0.8).add(0.2))).mul(taper).add(thread(lane.mul(2).add(0.5), mix(0.1, 0.05, A.w)).mul(smoothstep(0.62, 0.1, A.w)).mul(0.5)).min(1).toVar();
  const tissue1 = smoothstep(0.35, 0.8, T.w).toVar(), comb = smoothstep(0.55, 0.95, sin(A.y.mul(9).sub(s2.y.mul(3)))).mul(smoothstep(0.8, 1, sin(u.mul(11)))).toVar();
  // Thin muscles run round the tube, and a pair of cords along it. They are what draws the body narrow.
  const hoopy = thread(u.mul(64 / TAU).add(milk.mul(0.5)), 0.07).mul(0.8).toVar(), cord = max(thread(A.y.div(TAU).add(0.14).add(milk.mul(0.02)), 0.012), thread(A.y.div(TAU).add(0.62).add(milk.mul(0.03)), 0.009)).toVar(), meal = st(4), eaten = exp(pow(sin(u.sub(meal.x).mul(0.5)).div(0.15), 2).negate()).mul(meal.y).toVar();
  const thick = cos(u).mul(0.5).add(0.5), young = mix(color(0x6f5f3a), color(0xa99a5e), milk.mul(0.5).add(0.5)), old = mix(color(0x4a3540), color(0x8d7a72), milk.mul(0.5).add(0.5)), skin = mix(young, old, s3.z.mul(0.75).add(thick.oneMinus().mul(0.5)).add(tissue1.mul(0.35)).clamp(0, 1)).mul(T.x.mul(0.5).add(0.75)).mul(hoopy.max(cord).mul(-0.45).add(1)), c = select(gut, mix(color(0x2b1512), color(0xd07a1e), eaten), select(bead, mix(color(0xa58a45), color(0x2a1d10), smoothstep(0.62, 0.95, f)), select(frill, mix(color(0x6d5c50), color(0xc4bd86), rib), select(orb, mix(color(0x120706), color(0x33140c), smoothstep(0.9, 0.2, N0.z)), skin))));
  const a = select(gut, smoothstep(0.25, 0.85, f).mul(0.6).add(0.04).max(eaten.mul(0.9)), select(bead.or(orb), 1, select(frill, rib.mul(0.5).add(smoothstep(0.5, 0, A.w).mul(0.07)).clamp(0, 0.64), rim.pow(2.4).mul(0.62).add(0.05).add(hoopy.mul(0.1)).add(cord.mul(0.22)).add(thick.pow(2).mul(0.14)).add(tissue1.mul(0.06)).add(milk.mul(0.08)).add(comb.mul(0.2)).add(s3.z.mul(0.12)).mul(exp(cos(u).oneMinus().mul(-22)).mul(-0.75).add(1)).clamp(0.05, 0.64)))).toVar();
  const say = speech(u, s3.x).add(speech(u.add(A.w.mul(0.5)), s3.x).mul(0.3)), sleep = awake(0.15).mul(exp(pow(fract(u.div(TAU).sub(U.time.mul(0.07)).add(seed.mul(7))).sub(0.5).div(0.17), 2).negate()).add(0.06)).mul(select(bead, vec3(0.75, 1.5, 2.3), select(gut, vec3(0.03, 0.05, 0.22), select(orb, 0, vec3(0.004, 0.012, 0.03)))));
  return { color: c, alpha: a, airy: true, depthWrite: true, mask: a.greaterThan(0.004).and(is(A, 0).not().or(dot(eye(), N).greaterThan(0))), shadowMask: frill.not(), normal: select(is(A, 0), bumpNormal(T.w.mul(0.0022).add(hoopy.mul(0.0014))), N), roughness: select(orb, float(0.3), select(gut, float(0.5), mix(0.42, 0.2, s3.y))), specular: float(0.7), clearcoat: select(orb.or(gut), 0, s3.y.mul(0.5)), clearcoatRoughness: float(0.08), translucency: select(gut.or(orb), vec3(0.05, 0.012, 0.01), c.mul(vec3(0.7, 0.64, 0.5))), iridescence: select(frill, float(0.35), comb.mul(0.6).add(0.08)), iridescenceThickness: float(330).add(milk.mul(60)), emissive: JADE.mul(say.mul(0.5)).add(sleep).add(select(gut, vec3(0.09, 0.034, 0.004).mul(eaten), vec3(0))) };
};

// ---- the gate ----
export function gateGeo(veil) {
  const g = new Geo(SPEC);
  if (veil) {
    g.grid(168, 44, (u, k) => { const a = u * TAU, R = 1 - 0.22 * k + 0.13 * Math.sin(a * 22) + 0.13 * Math.sin(k * 40); /* crumpled only for the coarser meshes, that are thinned out by this shape: from a smooth sleeve they would keep nothing but long strips */ return { position: [Math.cos(a) * R, Math.sin(a) * R, -2.8 * k], normal: [Math.cos(a), Math.sin(a), 0], aP: [a, 0, 1, k] }; });
  } else {
  g.grid(96, 14, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.09; return { position: [Math.cos(a) * (1 + r * Math.cos(b)), Math.sin(a) * (1 + r * Math.cos(b)), r * Math.sin(b)], normal: [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)], aP: [a, b, 0, 0] }; });
  g.grid(96, 5, (u, k) => { const a = u * TAU, R = 0.92 - 0.1 * k; return { position: [Math.cos(a) * R, Math.sin(a) * R, 0.04 - 0.08 * k], normal: [0, 0, 1], aP: [a, 0, 2, k] }; }); // the comb: a fringe that leans in and strokes whoever swims through
  }
  const o = g.build(); o.userData.nearAt = 0.35; o.userData.midAt = 0.12; o.userData.mid = 0.5; return o;
}
/** 0, 1 as ever. 2: how wide it stands, its clock, where the ripple is on the veil, how strong. 3, 4, 5: three places the veil trails through, w: seed, speech, gathered. */
export const gatePose = (cloth) => (st) => {
  const A = aP(), s0 = st(0).toVar(), q = st(1).toVar(), s2 = st(2).toVar(), t = s2.y, wide = s2.x, S = s0.w, u = A.x, v = A.y;
  const X = rot(q, vec3(1, 0, 0)).toVar(), Yy = rot(q, vec3(0, 1, 0)).toVar(), Z = rot(q, vec3(0, 0, 1)).toVar();
  const out = (x) => X.mul(cos(x)).add(Yy.mul(sin(x))), uneven = (x) => sin(x.mul(2).add(1.1).add(t.mul(0.21))).mul(0.055).add(sin(x.mul(3).sub(t.mul(0.17))).mul(0.035)).add(1);
  const E = out(u).toVar(), swell = smoothstep(-0.2, 1, cos(u.mul(11).add(sin(u.mul(2)).mul(0.8)))).mul(sin(u.mul(3).add(0.7)).mul(0.22).add(0.3)).add(0.74).mul(sin(u.add(0.8)).mul(0.14).add(1)), round = E.mul(cos(v)).add(Z.mul(sin(v)));
  const rim = s0.xyz.add(E.mul(S.mul(wide).mul(uneven(u)))).add(round.mul(S.mul(0.095).mul(swell)));
  // The veil is cloth, worked out knot by knot in cloth.js, and sewn on along the rim. The hem is cut in long scallops.
  const x0 = u.div(TAU), down = A.w.mul(sin(u.mul(11).add(1.7)).mul(0.045).mul(A.w).add(0.95)), G = is(A, 1), Vp = E.mul(S.mul(wide).mul(uneven(u))).add(s0.xyz).toVar(), Vn = weave(cloth, cloth.veilAt, VEIL, x0, down, st.prev);
  If(G, () => { const p = cloth.skin(cloth.veilAt, VEIL, x0, down, st.prev), o = cloth.skin(cloth.veilAt, VEIL, x0, float(0), st.prev); Vp.addAssign(p.p.sub(o.p)); });
  const comb = (x, k) => s0.xyz.add(out(x).mul(S.mul(wide.mul(uneven(x)).sub(0.06).sub(k.mul(0.1).mul(sin(x.mul(23)).mul(0.3).add(sin(x.mul(41).add(sin(x.mul(5)).mul(2))).mul(0.35)).add(1.05)))))).add(Z.mul(S.mul(k.mul(-0.1).add(sin(x.mul(7).sub(t.mul(3.4))).mul(k).mul(0.05)))));
  const K = surfaceOf(comb, u, A.w, 0.01, 0.05);
  return { p: select(is(A, 0), rim, select(is(A, 1), Vp, K.p)), n: select(is(A, 0), round, select(is(A, 1), Vn, K.n)) };
};
/** Normals of the veil point into the sleeve. side: 0 the rim and its comb, 1 the wall of the veil that is turned away, 2 the one towards the eye. Drawn in this order, far cloth lies behind near cloth all the way round. */
export const gateSurface = (rig, base, side) => () => {
  const st = rig.state(base), say = st(4).w, A = aP(), u = A.x, k = A.w, N = normalize(normalWorldGeometry), rim = facing(N).oneMinus().toVar(), veil = is(A, 1), comb = is(A, 2);
  const nz = noiseIf(true, vec3(cos(u).mul(3), sin(u).mul(3), k.mul(6).add(A.y.mul(0.6)))).toVar(), fine = noiseIf(true, vec3(cos(u).mul(14), sin(u).mul(14), k.mul(22).add(A.y.mul(2)))).toVar();
  const at = u.mul(11 / Math.PI).add(nz.mul(0.3).mul(k.add(0.2))).toVar(), T = grain(rig, k.mul(5), u.mul(6 / TAU)), T2 = grain(rig, u.mul(14 / TAU), A.y.mul(2 / TAU));
  // Veins fork twice on the way down, and thin ones cross from one to the next.
  const vein = max(thread(at, k.mul(-0.05).add(0.075)), max(thread(at.add(mix(0, 0.27, smoothstep(0.22, 0.5, k))), 0.04).mul(smoothstep(0.2, 0.3, k)), thread(at.sub(mix(0, 0.24, smoothstep(0.5, 0.8, k))), 0.03).mul(smoothstep(0.48, 0.58, k)))).toVar(), cross1 = thread(k.mul(26).add(sin(at.mul(TAU)).mul(0.35)).add(floor(at).mul(0.37)).add(nz), 0.05).mul(0.55).toVar(), spot = smoothstep(0.38, 0.5, nz.add(fine.mul(0.5))).mul(smoothstep(0.15, 0.7, k)).toVar(), hem = smoothstep(0.965, 0.985, k).toVar();
  const c = select(veil, mix(mix(color(0x8f8768), color(0x5f4a36), vein.max(cross1).mul(0.75)), color(0x46272c), spot.mul(0.6)).mul(T.x.mul(0.5).add(0.75)), select(comb, color(0xb7ac7e), mix(mix(color(0x3f3228), color(0x86775a), smoothstep(-0.3, 0.5, nz.add(T2.w.sub(0.5).mul(1.3)))), color(0x4a2a2a), smoothstep(0.2, -0.8, cos(u.mul(11).add(sin(u.mul(2)).mul(0.8)))).mul(0.5))));
  const a = select(veil, float(0.035).add(T.w.mul(0.04)).add(vein.mul(0.34)).add(cross1.mul(0.2)).add(spot.mul(0.16)).add(rim.pow(2.2).mul(0.45)).add(hem.mul(0.3)).add(smoothstep(0.12, 0, k).mul(0.35)).mul(smoothstep(0.4, 3.2, cameraPosition.sub(positionWorld).length()).mul(0.8).add(0.2)).clamp(0, 0.64), select(comb, thread(u.mul(76 / Math.PI).add(sin(u.mul(9)).mul(0.5)).add(sin(u.mul(31)).mul(0.25)).add(sin(u.mul(17)).mul(k).mul(0.8)), k.oneMinus().mul(0.13).add(0.05)).mul(k.oneMinus().mul(0.5).add(0.15)).clamp(0, 0.6), 1));
  return { color: c, alpha: a, airy: true, depthWrite: true, mask: side ? a.greaterThan(0.004).and(side === 1 ? dot(eye(), N).greaterThanEqual(0) : dot(eye(), N).lessThan(0)) : a.greaterThan(0.004), roughness: select(veil, float(0.3), float(0.42).add(fine.mul(0.12))), specular: float(0.6), clearcoat: select(veil, 0, 0.35), clearcoatRoughness: float(0.2), translucency: c.mul(select(veil, float(0.42), float(0.55))).mul(vec3(1.35, 1.1, 0.85)), iridescence: select(veil, float(0.4), float(0.12)), iridescenceThickness: float(300).add(nz.mul(90)).add(k.mul(120)), emissive: JADE.mul(speech(u, say, 0.4).mul(select(veil, k.oneMinus().mul(0.35), 0.55))).add(vec3(0.02, 0.045, 0.085).mul(U.moon).mul(select(veil, vein.mul(k.oneMinus()).add(0.06), 0.35))), normal: select(veil, N, bumpNormal(T2.w.mul(0.02).mul(smoothstep(-0.25, 0.4, nz.add(fine.mul(0.3)))))) };
};

// ---- stilt: a limpet of a shell carried on one cord, that runs down into five feet and up again under the shell ----
const EYES = 7, HALFLEG = 6, UNEVEN = 0.82, BEND = 0.8; // long bones from a foot to the shoulder, the short ones at the foot; from BEND on each is a soft joint
export function stiltGeo() {
  const g = new Geo(SPEC);
  const rough = (u) => { const f = u * 5, i = Math.floor(f) % 5, k = f - Math.floor(f), y = Math.sin(Math.PI * k) ** 2, a = ((i + k) / 5) * TAU, R = 1.05 - 0.4 * y; return [Math.cos(a) * R, y * 1.9, Math.sin(a) * R]; };
  const STOPS = [0, 0.05, 0.16, 0.4, 0.64, 0.74, 0.785, ...Array.from({ length: 9 }, (_, i) => BEND + ((1 - BEND) * i) / 9)], RINGS = HALFLEG * STOPS.length, rise = (n) => ((Math.floor(n / STOPS.length) + STOPS[n % STOPS.length]) / HALFLEG) ** (1 / UNEVEN); // rings lie close together where a joint swells
  g.grid(RINGS * 10, 12, (u0, v) => { const n = Math.round(u0 * RINGS * 10), i5 = Math.floor(n / (RINGS * 2)), m = n - i5 * RINGS * 2, w = m <= RINGS ? (m === RINGS ? 1 : rise(m)) : rise(RINGS * 2 - m), u = (i5 + (m <= RINGS ? w / 2 : 1 - w / 2)) / 5, p = rough(u), a = u * TAU, b = v * TAU, nn = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], f = (w ** UNEVEN * HALFLEG) % 1, q = 0.055 + 0.03 * Math.sin(f * Math.PI * 2) ; return { position: p.map((x, i) => x + nn[i] * q), normal: nn, aP: [u, b, 0, w] }; });
  g.grid(130, 34, (u, k) => { const a = u * TAU, R = 0.58 * k; return { position: [Math.cos(a) * R, 1.88 + 0.34 * (1 - k ** 1.7) + 0.02 * Math.sin(a * 23) * k, Math.sin(a) * R], normal: [Math.cos(a) * k, 1 - 0.6 * k, Math.sin(a) * k], aP: [a, k, 4, 0] }; }); // the shell
  g.grid(100, 9, (u, k) => { const a = u * TAU, R = 0.57 * (1 - k * 0.8); return { position: [Math.cos(a) * R, 1.86 - 0.16 * Math.sin(k * Math.PI * 0.5), Math.sin(a) * R], normal: [0, -1, 0], aP: [a, k, 7, 0] }; }); // the soft body under it, with its gills
  for (let i = 0; i < EYES; i++) { const a = ((i + 0.5) / EYES) * TAU, f = [Math.cos(a), 0, Math.sin(a)], d = [-Math.sin(a), 0, Math.cos(a)], c = [f[0] * 0.55, 1.83, f[2] * 0.55], e = 0.055; // its eyes: seven, each in a socket of its own that grows out of the edge of the shell
    g.ball(c, e, 24, 16, (n) => ({ aP: [n[1], Math.atan2(n[2], n[0]), 5, i] }));
    g.grid(36, 18, (u, v) => { const b = u * TAU, p = 2.2 - 1.5 * v, q = e * (1.1 + 0.55 * (1 - v) ** 2), n = [Math.cos(b) * Math.sin(p), Math.sin(b) * Math.sin(p), Math.cos(p)], w = [d[0] * n[0] + f[0] * n[2], n[1], d[2] * n[0] + f[2] * n[2]]; return { position: w.map((x, k) => c[k] + x * q), normal: w, aP: [b, v, 8, i] }; }); }
  for (let i = 0; i < 5; i++) g.grid(40, 6, (u, v) => { const a = ((i + 0.5) / 5) * TAU, b = v * TAU, r = 0.022 * (1 - 0.6 * u) + (u > 0.9 ? 0.012 : 0); return { position: [Math.cos(a) * (0.25 + 0.3 * u) + Math.cos(b) * r, 1.75 - u * 0.9, Math.sin(a) * (0.25 + 0.3 * u) + Math.sin(b) * r], normal: [Math.cos(b), 0, Math.sin(b)], aP: [u, b, 6, i] }; }); // feelers
  const o = g.build(); o.userData.nearAt = 0.32; o.userData.midAt = 0.12; o.userData.mid = 0.5; return o;
}
/** The shell, at angle a and k from its crown to its rim, in units of the animal. */
const eyeAt = (i, seed) => { const w = i.add(0.5).mul(TAU / EYES); return w.sub(sin(w.mul(2).add(seed.mul(30))).mul(0.11)); }, hash = (x) => fract(sin(x.mul(12.9898)).mul(43758.5453));
const shell = (a, k, open, seed) => { const brow = pow(cos(a.add(sin(a.mul(2).add(seed.mul(30))).mul(0.11)).mul(EYES)).mul(-0.5).add(0.5), 3).mul(k.pow(7)), wave = sin(a.mul(5).add(seed.mul(30))).mul(0.035).add(sin(a.mul(2).add(seed.mul(50))).mul(0.05)).add(1), rib = sin(a.mul(23).add(sin(a.mul(3)).mul(0.7))).mul(k.mul(k)).mul(0.013), ring = k.mul(6).add(sin(a.mul(3).add(seed.mul(9))).mul(0.25)), step = fract(ring).pow(3).mul(0.014).mul(smoothstep(0.05, 0.3, k)), R = k.mul(mix(0.58, 0.8, open)).mul(wave).add(rib.mul(0.4)).add(step).add(brow.mul(0.045)), crown = vec2(sin(seed.mul(40)), cos(seed.mul(40))).mul(k.oneMinus()).mul(0.09); return vec3(cos(a).mul(R).add(crown.x), k.pow(1.65).oneMinus().mul(mix(0.36, 0.24, open)).add(rib).add(step).add(brow.mul(0.05)).sub(smoothstep(0.93, 1, k).mul(0.02)).add(sin(a.mul(5).add(seed.mul(30))).mul(k.pow(4)).mul(0.028)), sin(a).mul(R).add(crown.y)); };
/** 0: middle, height of the shoulders; w: size. 1: how open, where it is turned, speech, seed. 2 to 6: the feet, w: how far the bend after that foot is let down. */
export const stiltPose = (cloth) => (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s0 = st(0).toVar(), s1 = st(1).toVar(), S = s0.w, F = [2, 3, 4, 5, 6].map((k) => st(k).toVar()), pick = (i) => { let o = F[0]; for (let k = 1; k < 5; k++) o = select(i.sub(k).abs().lessThan(0.5), F[k], o); return o; };
  const ground = F[0].y.add(F[1].y).add(F[2].y).add(F[3].y).add(F[4].y).div(5).toVar();
  const at = (u) => {
    const f = fract(u.add(1)).mul(5).toVar(), i = floor(f).min(4).toVar(), k = f.sub(i).toVar(), a = pick(i).toVar(), b = pick(i.add(1).mod(5)).toVar(), ang = s1.y.add(i.add(0.5).mul(TAU / 5)), way = vec3(cos(ang), 0, sin(ang)).toVar(), lean = sin(i.mul(2.4).add(s1.w.mul(20))).toVar();
    const down = a.w, high = s0.y.sub(S.mul(0.12)).add(lean.mul(0.02).mul(S)).mul(s1.x.oneMinus()).add(ground.add(S.mul(0.05)).mul(s1.x)), top = vec3(s0.x, mix(high, ground.add(S.mul(0.1)), down), s0.z).add(way.mul(S.mul(mix(mix(float(0.3).add(lean.mul(0.03)), 1.1, s1.x), 1.0, down)))).toVar();
    const near = k.lessThan(0.5), foot = select(near, a.xyz, b.xyz).toVar(), h = select(near, k, k.oneMinus()).mul(2).toVar(); // 0 at the foot, 1 on the shoulder
    // Round the middle at one pace, in and out at another: so it swings through the ground, and over the shoulder, without a corner.
    const go = h.add(sin(h.mul(TAU)).mul(0.1)).toVar(), up = smoothstep(0, 1, h).mul(0.55).add(sin(h.mul(Math.PI / 2)).pow(2).mul(0.45));
    const fx = foot.x.sub(s0.x), fz = foot.z.sub(s0.z), tx = top.x.sub(s0.x), tz = top.z.sub(s0.z), rf = fx.mul(fx).add(fz.mul(fz)).sqrt(), rt = tx.mul(tx).add(tz.mul(tz)).sqrt(), turn = atan(fx.mul(tz).sub(fz.mul(tx)), fx.mul(tx).add(fz.mul(tz))), w = atan(fz, fx).add(turn.mul(go)), knee = sin(pow(h, 0.8).mul(Math.PI)).pow(2).mul(S).mul(lean.mul(0.07).add(0.3).add(float(1.88).sub(s0.y.sub(ground).div(S)).clamp(0, 1.2).mul(0.5)).add(foot.y.sub(ground).div(S).clamp(0, 0.6).mul(0.55))).mul(s1.x.oneMinus()), R = mix(rf, rt, up).add(knee);
    return vec3(s0.x.add(cos(w).mul(R)), mix(foot.y, top.y, up), s0.z.add(sin(w).mul(R)));
  };
  const u = A.x, v = A.y, c = at(u).toVar(), t = normalize(at(u.add(0.004)).sub(at(u.sub(0.004)))).toVar(), out = normalize(vec3(c.x.sub(s0.x), 0.02, c.z.sub(s0.z))).toVar(), n1 = normalize(out.sub(t.mul(dot(out, t)))).toVar(), n2 = cross(t, n1).toVar();
  // The leg is sheathed in plates that overlap like tiles, each flaring over the next one down; along its front runs a keel.
  // Between them the joints bulge in three soft folds.
  const h = A.w, girth = (h) => { const g0 = pow(h.max(1e-5), UNEVEN).mul(HALFLEG), i = floor(g0), f0 = g0.sub(i), jt = f0.sub(BEND).div(1 - BEND).clamp(0, 1), own = sin(i.mul(3.1).add(floor(u.mul(5)).mul(1.7)).add(s1.w.mul(20))), slim = S.mul(mix(0.03, 0.074, smoothstep(0.02, 0.75, h)).mul(smoothstep(0.8, 1, h).mul(-0.2).add(1)).add(smoothstep(0.1, 0, h).pow(2).mul(0.05))), bone = pow(abs(f0.div(BEND).mul(2).sub(1)), 2.6).mul(0.3).add(0.74), keel = pow(cos(v.sub(own.mul(0.5))).mul(0.5).add(0.5), 4).mul(0.2).mul(sin(f0.div(BEND).min(1).mul(Math.PI))), lump = sin(v.mul(2).add(own.mul(5))).mul(0.05).add(sin(v.mul(3).add(h.mul(23))).mul(0.035)); return slim.mul(select(f0.greaterThan(BEND), sin(jt.mul(Math.PI)).max(0).pow(0.6).mul(0.22).add(0.88).add(abs(sin(jt.mul(Math.PI * 3).add(sin(v.add(own.mul(4))).mul(0.35)))).max(1e-4).pow(0.6).mul(own.mul(0.03).add(0.15))), bone.add(keel)).add(lump)); }, r = girth(h).toVar();
  const pace = at(u.add(0.004)).sub(at(u.sub(0.004))).length().div(0.008).max(0.05), slope = girth(h.add(0.0035)).sub(girth(h.sub(0.0035))).div(0.007).mul(10).div(pace).mul(select(fract(u.mul(5)).lessThan(0.5), 1, -1)).clamp(-1.6, 1.6);
  const sole = smoothstep(0.11, 0.01, h).toVar(), cord = c.add(n1.mul(cos(v).mul(r)).add(n2.mul(sin(v).mul(r).mul(0.86))).mul(vec3(1, sole.mul(-0.68).add(1), 1))).add(vec3(0, sole.mul(r).mul(0.26), 0)); // the foot is a broad flat pad
  // The shell rides on the bends, and tips a little towards where the feet let it down.
  const base = vec3(s0.x, mix(s0.y.sub(S.mul(0.015)), ground.add(S.mul(0.07)), s1.x), s0.z).toVar(), tx = F[0].x.add(F[1].x).add(F[2].x).add(F[3].x).add(F[4].x).div(5).sub(s0.x).mul(0.5).clamp(-0.12, 0.12), tz = F[0].z.add(F[1].z).add(F[2].z).add(F[3].z).add(F[4].z).div(5).sub(s0.z).mul(0.5).clamp(-0.12, 0.12);
  const rest = (p) => { const a = s1.y, x = p.x.mul(cos(a)).sub(p.z.mul(sin(a))), z = p.x.mul(sin(a)).add(p.z.mul(cos(a))); return base.add(vec3(x, p.y.add(x.mul(tx)).add(z.mul(tz)), z).mul(S)); }; 
  const Sh = surfaceOf((a, k) => rest(shell(a, k, s1.x, s1.w)), u, v.max(0.004), 0.02, 0.015);
  const soft = (a, k) => { const e = shell(a, float(0.985), s1.x, s1.w), q = k.mul(0.8).oneMinus(), gill = sin(a.mul(38)).mul(0.012).mul(sin(k.mul(Math.PI))); return rest(vec3(e.x.mul(q), e.y.sub(sin(k.mul(Math.PI / 2)).mul(mix(0.17, 0.03, s1.x))).add(gill), e.z.mul(q))); };
  const So = surfaceOf(soft, u, v, 0.02, 0.05);
  // An eye sits under a scallop of the shell, turns only as far as its socket lets it, and looks about in small jumps. Its lids are folds of the same skin.
  const T0 = st.prev ? U.time.sub(U.dt) : U.time, es = A.w.add(s1.w.mul(31)).toVar(), ea = eyeAt(A.w, s1.w).toVar(), er = hash(es.add(3)).mul(0.016).add(0.046).toVar(), eo = vec3(cos(ea), 0, sin(ea)), ef = normalize(eo.sub(vec3(0, 0.16, 0))).toVar(), ed = vec3(sin(ea).negate(), 0, cos(ea)).toVar(), eu = cross(ed, ef).toVar(), rimAt = shell(ea, float(0.97), s1.x, s1.w), ec = rimAt.sub(eo.mul(er.mul(0.75))).sub(vec3(0, er.mul(1.15), 0)).toVar(), inEye = (x, y, z) => ec.add(ed.mul(x)).add(eu.mul(y)).add(ef.mul(z));
  const jump = (pace, k) => { const c = T0.mul(pace).add(hash(es.add(k)).mul(9)), n = floor(c); return mix(hash(es.add(n.mul(1.37)).add(k)), hash(es.add(n.add(1).mul(1.37)).add(k)), smoothstep(0.86, 1, c.sub(n))).sub(0.5); }, look = normalize(ef.add(ed.mul(jump(0.37, 1).mul(0.95))).add(eu.mul(jump(0.29, 2).mul(0.5)))).toVar(), lx = normalize(ed.sub(look.mul(dot(ed, look)))).toVar(), lz = cross(lx, look), spin = (n) => lx.mul(n.x).add(look.mul(n.y)).add(lz.mul(n.z)), orb = rest(ec.add(spin(N0).mul(er)));
  const wink = smoothstep(0.955, 0.98, fract(T0.mul(0.13).add(hash(es.add(5))))).mul(smoothstep(1, 0.98, fract(T0.mul(0.13).add(hash(es.add(5)))))).add(s1.x.mul(0.6)).min(1), socket = (a, v) => { const up = sin(a), pe = mix(1.02, 0.66, up.mul(up)).sub(up.max(0).mul(0.13)).mul(wink.mul(-0.92).add(1)), p = mix(2.25, pe, v), w = v.oneMinus(), q0 = w.mul(w).mul(0.5).add(1.1).add(sin(v.mul(23).add(sin(a.mul(3).add(es)).mul(0.9))).mul(0.045).mul(smoothstep(1, 0.7, v))).add(exp(pow(v.sub(0.9).div(0.07), 2).negate()).mul(0.1)), q1 = mix(q0, 1.015, smoothstep(0.95, 1, v)).mul(er); const X = cos(a).mul(sin(p)).mul(q1).mul(pow(w.max(1e-4), 1.4).mul(0.9).add(1)).toVar(); return rest(inEye(X, up.mul(sin(p)).mul(q1).mul(up.greaterThan(0).select(w.mul(-0.75).add(1), 1)).sub(w.mul(er).mul(0.45)), cos(p).mul(q1).sub(X.mul(X).mul(0.9)))); /* its root follows the bend of the rim and stays under the shell */ }, So2 = surfaceOf(socket, u, v, 0.08, 0.025);
  const cb = float(attribute('who', 'float')).add(0.5).floor().mul(5).add(A.w).mul(FEEL).add(cloth.feelAt), fl = cloth.string(cb, u, st.prev, FEEL), fd = normalize(fl.d.add(vec3(1e-5, 1e-5, 0))).toVar(), fx = normalize(cross(fd, vec3(0.31, 0.17, 0.9))).toVar(), fz = cross(fd, fx), fr = S.mul(mix(0.03, 0.009, smoothstep(0, 0.85, u)).add(smoothstep(0.86, 0.95, u).mul(smoothstep(1.02, 0.96, u)).mul(0.008)).add(pow(abs(sin(u.mul(40))), 8).mul(0.003))), fn = fx.mul(cos(v)).add(fz.mul(sin(v))), feeler = fl.p.add(fn.mul(fr));
  void P; return { p: select(is(A, 0), cord, select(is(A, 4), Sh.p, select(is(A, 7), So.p, select(is(A, 5), orb, select(is(A, 8), So2.p, feeler))))), n: select(is(A, 0), normalize(n1.mul(cos(v)).add(n2.mul(sin(v))).sub(t.mul(slope))), select(is(A, 4), Sh.n.negate(), select(is(A, 7), So.n.negate(), select(is(A, 5), rest(spin(N0)).sub(rest(vec3(0))).normalize(), select(is(A, 8), So2.n.negate(), fn))))) };
};
export const stiltSurface = (rig, base) => () => {
  const st = rig.state(base), s1 = st(1), A = aP(), u = A.x, v = A.y, h = A.w, N = normalize(normalWorldGeometry), seed = s1.w.mul(20), leg = is(A, 0), top = is(A, 4), soft = is(A, 7), orb = is(A, 5), feel = is(A, 6), fold = is(A, 8);
  // Leg: from wet black petrol at the foot through rust to bone at the shoulder. Each plate is lacquered, worn pale where it rubs, and soft ember tissue shows under its edge.
  const pl = pow(h.max(1e-5), UNEVEN).mul(HALFLEG).toVar(), i = floor(pl), f = fract(pl).toVar(), tone = fract(sin(i.mul(17.3).add(floor(u.mul(10)).mul(5.1)).add(seed)).mul(437.5)).toVar(), LT = grain(rig, h.mul(2.6).add(u.mul(3)), v.div(TAU).mul(2).add(tone)), ln = noiseIf(true, vec3(u.mul(60), cos(v).mul(1.2), sin(v).mul(1.2).add(seed))).toVar();
  const jt = f.sub(BEND).div(1 - BEND).clamp(0, 1).toVar(), gap = smoothstep(BEND - 0.012, BEND + 0.012, f).mul(smoothstep(1, 0.985, f)).toVar(), pleat = abs(sin(jt.mul(Math.PI * 3).add(sin(v.mul(2).add(tone.mul(9))).mul(0.2)).add(ln.mul(0.35)))).max(1e-4).pow(0.7).toVar(), lipN = sin(v.mul(3).add(tone.mul(9))).mul(0.012).add(ln.mul(0.02)), rim = max(smoothstep(BEND - 0.09, BEND - 0.05, f.add(lipN)), smoothstep(0.075, 0.035, f.add(lipN))).mul(gap.oneMinus()).toVar(), ribs = thread(v.mul(5 / TAU).add(ln.mul(0.1)).add(tone), 0.1).mul(sin(f.div(BEND).min(1).mul(Math.PI)).max(0)).toVar(), high = smoothstep(0.12, 0.95, h.add(ln.mul(0.2)).add(tone.sub(0.5).mul(0.12))).toVar();
  // Bone under a skin of dark lacquer, that is stained in clouds and worn pale at the heads; between them soft pleated joints.
  let c = mix(color(0x0a1420), color(0x24414f), LT.w); c = mix(c, mix(color(0x3a1c30), color(0x7a4a58), LT.w), smoothstep(0.2, 0.6, high)); c = mix(c, mix(color(0x8d8070), color(0xd4c8a6), LT.w), smoothstep(0.62, 1, high)); c = mix(c, color(0x0b1119), smoothstep(-0.02, 0.22, ln.add(LT.w.sub(0.45).mul(0.35))).mul(0.85)); c = mix(c, color(0xb9b08e), smoothstep(0.31, 0.36, ln).mul(0.5)); c = c.mul(ribs.mul(-0.35).add(1)); c = mix(c, color(0xc6bc9a).mul(LT.x.mul(0.5).add(0.6)), rim.mul(0.8)); c = mix(c, mix(color(0x1d0c18), color(0x8a5560), pleat.mul(LT.w.mul(0.5).add(0.6))), gap);
  // Shell: ribs from the crown, a step for every season, bottle green lacquer worn through to bone and rust.
  const k = v, rr = u.mul(23 / TAU).add(sin(u.mul(3)).mul(0.7 / TAU)).toVar(), rib = thread(rr.add(0.75), 0.17).mul(smoothstep(0.12, 0.4, k)).toVar(), ringAt = k.mul(6).add(sin(u.mul(3).add(s1.w.mul(9))).mul(0.25)), season = fract(ringAt).toVar(), ST = grain(rig, k.mul(2.4), u.mul(7 / TAU).add(s1.w)), sn = noiseIf(true, vec3(cos(u).mul(k).mul(4.5), sin(u).mul(k).mul(4.5), seed)).toVar(), sf = noiseIf(true, vec3(cos(u).mul(k).mul(19), sin(u).mul(k).mul(19), seed)).toVar(), worn = smoothstep(0.0, 0.42, sn.mul(1.1).add(sf.mul(0.2)).add(k.oneMinus().mul(0.42)).add(ST.w.sub(0.5).mul(0.5)).sub(0.1)).toVar(), edge = smoothstep(0.955, 0.985, k).toVar(), lip = smoothstep(0.82, 0.97, season).toVar();
  const blotch = smoothstep(0.1, 0.24, abs(sn.add(sf.mul(0.12)).sub(0.12))).oneMinus().toVar();
  let s = mix(color(0x0b1f1e), color(0x2f6a5c), ST.w.mul(0.9).add(fract(floor(ringAt).mul(0.37)).mul(0.25))); s = mix(s, mix(color(0x56210f), color(0xb8662a), ST.w), blotch.mul(0.8)); s = mix(s, mix(color(0x8f8462), color(0xdcd2ac), ST.w), worn.mul(0.9)); s = mix(s, color(0x0b0f10), rib.mul(0.45)); s = mix(s, color(0xcfc29a), lip.mul(0.2)); s = mix(s, color(0xd9a05a), edge);
  const gill = thread(u.mul(38 / TAU), 0.2), under = mix(mix(color(0x43182c), color(0xa86a6c), smoothstep(0.05, 0.6, k)), color(0x1c0a14), gill.mul(0.75)), band = thread(u.mul(9), 0.18);
  // The eye: fibres of gold that darken to moss at the edge, round an upright slit.
  const gd = u.clamp(-1, 1).acos().toVar(), gx = sin(gd).mul(cos(v)).toVar(), gz = sin(gd).mul(sin(v)).toVar(), irisAt = smoothstep(0.86, 0.8, gd).toVar(), slitAt = smoothstep(1.1, 0.9, abs(gx).div(0.13).add(gz.mul(gz).div(0.34))).toVar(), rays = thread(v.mul(39 / TAU).add(sin(gd.mul(13).add(v.mul(3))).mul(0.4)), 0.24), eyeC = mix(mix(mix(color(0x2a1a22), color(0x4a3436), thread(v.mul(7 / TAU).add(sin(gd.mul(8)).mul(0.5)), 0.12)), mix(mix(color(0x5a3a14), color(0xc89a3e), rays), color(0x34503e), smoothstep(0.42, 0.8, gd).mul(0.9)), irisAt), color(0x010102), slitAt.max(smoothstep(0.76, 0.84, gd).mul(irisAt).mul(0.8)));
  const FT = grain(rig, v.mul(0.9).add(h.mul(0.3)), u.mul(2 / TAU).add(seed)), foldC = mix(mix(mix(color(0x4a2434), color(0x9a6a5c), FT.w), color(0xb89a68), smoothstep(0.35, 0.05, v).mul(FT.w.add(0.3)).min(1)), color(0x140a10), smoothstep(0.93, 0.985, v).max(smoothstep(0.35, 0, sin(v.mul(23).add(sin(u.mul(3)).mul(0.9))).mul(0.5).add(0.5)).mul(0.5)));
  const col = select(leg, c, select(top, s, select(soft, mix(under, under.mul(0.45), FT.w.oneMinus()), select(fold, foldC, select(orb, eyeC, mix(mix(color(0xa08a7c), color(0x2c1a2a), band), color(0xd8d2a8), smoothstep(0.86, 0.92, u)))))));
  const speak = JADE.mul(select(leg, speech(u.mul(TAU), s1.z, 0.5).mul(gap.mul(1.4).add(0.25)), select(top, speech(u, s1.z, 0.5).mul(rib.add(0.2)), 0))).mul(0.6), climb = exp(pow(fract(h.mul(0.5).sub(U.time.mul(0.11)).add(floor(u.mul(5).add(0.5)).mul(0.4))).sub(0.5).div(0.13), 2).negate()).add(0.035);
  // At night points of light stand along its legs in rows, large and small, and climb them; on the shell they lie in the furrows.
  const spots = (x, y, few) => { const cx = floor(x), cy = floor(y), h1 = fract(sin(cx.mul(12.99).add(cy.mul(78.23)).add(seed)).mul(43758.5)), g2 = fract(h1.mul(91.7)), q = vec2(fract(x).sub(g2.mul(0.3).add(0.35)), fract(y).sub(fract(h1.mul(53.1)).mul(0.3).add(0.35)).mul(g2.add(0.8))).length().add(ln.add(sn).mul(0.05)), R = g2.mul(g2).mul(0.28).add(0.12), glow = smoothstep(R, 0, q); return glow.mul(glow).mul(glow.mul(0.5).add(0.5)).mul(smoothstep(0.25, 0.7, LT.w.add(ST.w).mul(0.6)).mul(0.6).add(0.4)).mul(h1.greaterThan(few).select(1, 0)); }, dots = spots(h.mul(46), v.mul(5 / TAU).add(h.mul(4)), 0.68).mul(gap.oneMinus()).toVar(), dotsS = spots(u.mul(46 / TAU), k.mul(13), 0.55).mul(smoothstep(0.25, 0.5, k)).toVar();
  return { color: col.max(0.002), roughness: select(leg, mix(0.44, 0.62, rim.max(gap)).add(LT.w.oneMinus().mul(0.25)), select(top, mix(0.24, 0.62, worn).add(ST.w.oneMinus().mul(0.1)), select(orb, 0.06, select(fold, FT.w.oneMinus().mul(0.3).add(0.42), 0.42)))), specular: float(0.65), clearcoat: select(top, worn.oneMinus().mul(0.4), 0), clearcoatRoughness: float(0.14), iridescence: select(leg, 0.08, select(top, worn.oneMinus().mul(0.55), 0)), iridescenceThickness: float(330).add(sn.mul(150)).add(k.mul(90)),
    translucency: select(soft, vec3(0.34, 0.13, 0.13).mul(gill.mul(-0.7).add(1)), select(feel, vec3(0.3, 0.2, 0.14), select(leg, vec3(0.16, 0.05, 0.06).mul(gap), select(orb.or(fold), select(orb, vec3(0.005), vec3(0.07, 0.025, 0.02)), vec3(0.02).add(vec3(0.3, 0.16, 0.05).mul(edge)))))), ao: select(leg, mix(1, pleat.mul(0.8).add(0.2), gap).mul(rim.mul(gap.oneMinus()).mul(-0.2).add(1)).mul(smoothstep(0.8, 1, h).mul(-0.65).add(1)), select(top, rib.mul(-0.35).add(1), select(orb, smoothstep(1.15, 0.62, gd).mul(0.75).add(0.25), select(fold, smoothstep(0.02, 0.3, sin(v.mul(23).add(sin(u.mul(3)).mul(0.9))).mul(0.5).add(0.5)).mul(0.5).add(0.5), 1)))),
    normal: select(orb.or(feel), N, bumpNormal(select(soft.or(fold), FT.w.mul(0.008), select(leg, LT.w.mul(0.017).sub(ribs.mul(0.012)).add(rim.mul(0.006)).mul(gap.oneMinus()).add(pleat.mul(0.014).add(LT.w.mul(0.007)).mul(gap)), ST.w.mul(0.011).add(lip.mul(0.012)).sub(rib.mul(0.006)).add(worn.mul(-0.004)))))),
    emissive: speak.add(LIME.mul(awake(0.4)).mul(select(leg, dots.mul(climb).mul(2.6).add(gap.mul(pleat.oneMinus()).mul(climb).mul(0.12)), select(top, dotsS.mul(sin(u.mul(3).sub(U.time.mul(0.5)).add(k.mul(5))).mul(0.5).add(0.5).pow(2)).mul(1.1), select(orb, irisAt.mul(rays.mul(0.7).add(0.1)).mul(slitAt.oneMinus()).mul(0.16), select(feel, smoothstep(0.86, 1, u).pow(2).mul(0.45), fold.select(0, gill.oneMinus()).mul(fold.select(0, smoothstep(0.2, 0.7, k))).mul(0.05))))))) };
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
  const s2 = rig.state(base)(2), P = attribute('position', 'vec3'), N = normalize(normalWorldGeometry), nz = noiseIf(true, P.mul(5).add(s2.w.mul(30))).toVar(), fine = noiseIf(true, P.mul(vec3(19, 26, 19)).add(s2.w.mul(9))).toVar(), T = grain(rig, attribute('aP', 'vec4').x.mul(1.1), attribute('aP', 'vec4').y.mul(0.16).add(P.y.mul(2)).add(P.x.mul(0.8))), pore = max(smoothstep(0.5, 0.58, fine), T.z.oneMinus());
  let c = mix(color(0x4a4540), color(0x8d8778), smoothstep(-0.4, 0.45, nz.add(T.w.sub(0.45).mul(1.2)))); c = mix(c, color(0x3a3326), pore.mul(0.8)); c = mix(c, color(0x4a5a48), smoothstep(0.15, 0.6, noiseIf(true, P.mul(2.3).add(s2.w.mul(77)))).mul(0.5));
  return { color: c, solid: true, roughness: float(0.5).add(fine.mul(0.12)), specular: float(0.5), translucency: c.mul(0.28), normal: bumpNormal(T.w.mul(0.016).add(fine.mul(0.01))), emissive: JADE.mul(speech(attribute('aP', 'vec4').x, s2.x).mul(0.35)) };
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
export const mooringPose = (cloth) => (st) => {
  const A = aP(), N0 = attribute('normal', 'vec3'), s0 = st(0).toVar(), q = st(1).toVar(), s2 = st(2).toVar(), s3 = st(3).toVar(), s4 = st(4).toVar(), S = s0.w, seed = s4.w.mul(30), t = s3.w, u = A.x, v = A.y;
  const X = rot(q, vec3(1, 0, 0)).toVar(), Yy = rot(q, vec3(0, 1, 0)).toVar(), Z = rot(q, vec3(0, 0, 1)).toVar();
  const lop = (x) => sin(x.sub(1.2)).mul(0.13).add(sin(x.mul(2).add(seed.mul(1.7))).mul(0.09)).add(1);
  const bag = (x, y) => { // eight seams that draw the skin in, the bellies between them hang a little
    const seam = pow(abs(cos(seams(x, seed))), 0.5), pinch = seam.mul(0.34).add(0.66).mul(sin(x.add(sin(seed).mul(0.35))).mul(0.6).add(0.95)), r = pinch.mul(s2.w).mul(0.4).mul(sin(y.mul(3).add(x.mul(5))).mul(0.03).add(1)).add(sin(y.mul(9).add(sin(x.mul(4)).mul(2))).mul(0.008).mul(smoothstep(0.2, -1, cos(y)))), R = lop(x).mul(sin(t.mul(0.7).add(x)).mul(0.012).add(1)), E = X.mul(cos(x)).add(Yy.mul(sin(x))), way = X.mul(cos(x).mul(0.66)).add(Yy.mul(sin(x).mul(1.22))); // longer than wide, all the gas at the top
    return s0.xyz.add(way.mul(S.mul(R))).add(E.mul(S.mul(cos(y).mul(r)))).add(Z.mul(S.mul(sin(y).mul(r).mul(1.25).add(sin(x.mul(2).add(t.mul(0.4))).mul(0.06)))));
  };
  const film = (x, k) => s0.xyz.add(X.mul(cos(x).mul(0.66)).add(Yy.mul(sin(x).mul(1.22))).mul(S.mul(k).mul(lop(x)).mul(0.86))).add(Z.mul(S.mul(k.mul(k).oneMinus().mul(sin(t.mul(0.9)).mul(0.1).add(0.07)).add(sin(x.mul(2).add(t.mul(0.4))).mul(0.06).mul(k)))));
  // The line is a string with weight, see cloth.js.
  const L = cloth.string(float(attribute('who', 'float')).add(0.5).floor().mul(ROPE).add(cloth.ropeAt), u, st.prev), c = L.p, T = normalize(L.d.add(vec3(1e-5, 0, 0))), n1 = normalize(cross(T, Z)), n2 = cross(T, n1), lump = exp(pow(A.w.sub(s4.y).div(0.04), 2).negate()).mul(0.02), r = float(0.016).add(lump).add(smoothstep(0.1, 0, A.w).pow(2).mul(0.05)).mul(sin(u.mul(150)).mul(0.16).add(1));
  const B = surfaceOf(bag, u, v, 0.03, 0.06), D = { p: film(u, A.w), n: surfaceOf(film, u, A.w.clamp(0.12, 0.98), 0.12, 0.02).n }, rope = n1.mul(cos(v)).add(n2.mul(sin(v)));
  return { p: select(is(A, 0), B.p, select(is(A, 1), D.p, select(is(A, 2), c.add(rope.mul(r)), c.add(N0.mul(A.y.mul(0.62)))))), n: select(is(A, 0), B.n, select(is(A, 1), D.n, select(is(A, 2), rope, N0))) };
};
export const mooringSurface = (rig, base) => () => {
  const st = rig.state(base), s4 = st(4), A = aP(), u = A.x, v = A.y, N = normalize(normalWorldGeometry), rim = facing(N).oneMinus().toVar(), bag = is(A, 0), film = is(A, 1), seed = s4.w.mul(30), from = select(film, A.w.mul(3.4), 3.4);
  const seam = abs(cos(seams(u, seed))).toVar(), nz = noiseIf(true, vec3(cos(u).mul(from), sin(u).mul(from), cos(v).mul(select(film, 0, 1.6)).add(seed))).toVar(), fine = noiseIf(true, vec3(cos(u).mul(from).mul(3), sin(u).mul(from).mul(3), v.mul(select(film, 0, 7)).add(seed))).toVar(), dark = smoothstep(0.22, 0.02, seam).toVar(), net = smoothstep(0.12, 0, abs(nz.add(fine.mul(0.25)))).toVar();
  const c = select(bag, mix(mix(color(0x5f5a40), color(0x9a8f68), nz.mul(0.7).add(0.5).clamp(0, 1)), color(0x4a2c26), max(dark.mul(0.85), max(net.mul(0.7), smoothstep(0.1, 0, abs(fine)).mul(0.35)))), select(film, mix(color(0xb5b491), color(0x8a7a58), net.mul(0.6)), color(0x6b5a3c)));
  const a = select(bag, float(0.1).add(rim.pow(1.5).mul(0.52)).add(dark.mul(0.3)).add(net.mul(0.12)).clamp(0, 0.64), select(film, float(0.04).add(net.mul(0.12)).add(rim.pow(3).mul(0.25)).add(smoothstep(0.7, 1, A.w).mul(0.15)), 1));
  return { color: c, alpha: a, airy: true, depthWrite: true, mask: a.greaterThan(0.004), roughness: select(bag, float(0.52).add(fine.mul(0.1)), float(0.45)), specular: float(0.6), clearcoat: float(0), normal: N.add(vec3(fine, nz, fine.negate()).mul(select(bag, 0.22, 0.05))), translucency: c.mul(vec3(1.15, 0.92, 0.66)), iridescence: select(film, float(0.7), select(bag, float(0.25), float(0))), iridescenceThickness: float(280).add(nz.mul(110)).add(A.w.mul(130)), emissive: JADE.mul(speech(u, select(bag.or(film), s4.x, -1), 0.5).mul(0.4)) };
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
  const T = grain(rig, k.mul(3), u.mul(8 / TAU));
  let c = mix(color(0x1f2119), color(0x56584a), fold.mul(0.6).add(nz.mul(0.4)).add(T.w.sub(0.4).mul(0.9)).clamp(0, 1)); c = mix(c, color(0x7d8a72), smoothstep(0.2, 0.6, nz.add(fine.mul(0.4))).mul(smoothstep(0.5, 0.2, j)).mul(0.6)); c = mix(c, color(0x9c9a78), lip.mul(0.6)); c = mix(c, color(0x9a946e).mul(fold.mul(0.4).add(0.6)), inner);
  return { color: c, roughness: mix(0.62, 0.3, lip), specular: float(0.45), clearcoat: lip.mul(0.35), clearcoatRoughness: float(0.25), translucency: c.mul(vec3(1.4, 1.05, 0.8)).mul(lip.mul(0.9).add(inner.mul(0.8)).add(0.15)), ao: mix(1, 0.75, inner).mul(fold.mul(0.4).add(0.6)).mul(T.z), normal: bumpNormal(T.w.mul(0.018)), emissive: JADE.mul(speech(u, st(3).x, 0.5).mul(lip.add(0.15)).mul(0.5)) };
};

// ---- the breath itself: a ring of gas ----
export function gasGeo() { const g = new Geo(SPEC); g.grid(56, 10, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.2; return { position: [Math.cos(a) * (1 + r * Math.cos(b)), r * Math.sin(b), Math.sin(a) * (1 + r * Math.cos(b))], normal: [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], aP: [a, b, 0, 0] }; }); return g.build(); }
/** 0: place, how wide. 1 as ever. 2: how thick, wobble, clock, how clear. */
export const gasPose = (st) => { const A = aP(), s2 = st(2).toVar(), u = A.x, v = A.y, R = sin(u.mul(3).add(s2.z.mul(4))).mul(s2.y).add(sin(u.mul(2).sub(s2.z.mul(2.3))).mul(s2.y.mul(0.7))).add(1), r = s2.x.mul(sin(u.mul(5).add(s2.z.mul(6))).mul(0.16).add(1)), E = vec3(cos(u), 0, sin(u)), n = E.mul(cos(v)).add(vec3(0, sin(v), 0)); return put(st, E.mul(R).add(n.mul(r)).add(vec3(0, sin(u.mul(2).add(s2.z.mul(3))).mul(s2.y), 0)), n); };
export const gasSurface = (rig, base) => () => { const s2 = rig.state(base)(2), N = normalize(normalWorldGeometry), rim = facing(N).oneMinus().toVar(), a = rim.pow(2.2).mul(0.42).add(0.02).mul(s2.w); return { color: color(0x4d4a50), alpha: a, mask: a.greaterThan(0.01), roughness: float(0.06), specular: float(1), translucency: vec3(0.16, 0.16, 0.15), iridescence: float(0.6), iridescenceThickness: float(340), emissive: U.skyColor.mul(smoothstep(0.86, 1, N.y).mul(0.12).add(rim.pow(4).mul(0.04))).mul(s2.w) }; };

// ---- food ----
export function grainGeo() { const g = new Geo(SPEC); g.ball([0, 0, 0], 1, 8, 6, () => ({ aP: [0, 0, 0, 0] })); return g.build(); }
export const grainPose = (st) => { const s = st(0), n = attribute('normal', 'vec3'); return { p: attribute('position', 'vec3').mul(s.w).add(s.xyz), n }; };
export const grainSurface = (rig, base) => () => { const spore = varying(rig.state(base)(1).x), f = facing(normalize(normalWorldGeometry)); return { color: mix(mix(color(0xc09a4a), color(0x5a3c18), smoothstep(0.5, 1, f)), mix(color(0xe0b04a), color(0x7a2c10), smoothstep(0.5, 1, f)), spore), emissive: vec3(0.1, 0.05, 0.006).mul(spore).add(vec3(0.9, 0.55, 0.1).mul(spore).mul(awake(0.05)).mul(0.9)), solid: true, roughness: float(0.35), specular: float(0.6), translucency: vec3(0.35, 0.24, 0.08) }; };
void vec4;
