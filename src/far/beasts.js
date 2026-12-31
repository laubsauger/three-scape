// More bodies of the far sea: the eel in the grass, the splinters it hunts, the kites, the shingles that plough the sand and the lookouts that stand in it.
// As in bodies.js a mesh only knows which part of whom it is (aP: x, y along and across, z which part, w a count), and a pose puts it into the world.
import { Fn, vec2, vec3, vec4, float, attribute, positionWorld, normalWorldGeometry, cameraPosition, sin, cos, mix, smoothstep, select, normalize, cross, dot, abs, pow, exp, color, max, min, fract, floor, sign, mod } from 'three/tsl';
import { Geo, rot } from '../life/rig.js';
import { rng } from '../core/noise.js';
import { noiseIf, bumpNormal } from '../plants/leaf.js';
import { tissue, thread } from './tissue.js';
import { JADE, EMBER, dark } from './glow.js';

const TAU = Math.PI * 2, SPEC = { position: 3, normal: 3, aP: 4 }, aP = () => attribute('aP', 'vec4'), is = (p, k) => p.z.sub(k).abs().lessThan(0.5), eye = () => normalize(cameraPosition.sub(positionWorld));
const grain = (rig, x, y) => tissue(rig.renderer).a.sample(vec2(x, y)).toVar(), who = () => float(attribute('who', 'float')).add(0.5).floor();
const put = (st, p, n) => { const s = st(0), q = st(1); return { p: rot(q, p.mul(s.w)).add(s.xyz), n: rot(q, n) }; };
/** Normal of a surface f(x, y), whichever of its parts that is. */
const bent = (f, x, y, ex, ey) => { const p = f(x, y).toVar(), a = f(x.add(ex), y).sub(p), b = f(x, y.add(ey)).sub(p); return { p, n: normalize(cross(a, b)) }; };
const flat = (g, nu, nv, part, w = 0, map = (u, v) => [u, v]) => g.grid(nu, nv, (u, v) => { const [x, y] = map(u, v); return { position: [x, y, part * 0.1], normal: [0, 1, 0], aP: [x, y, part, w] }; });
const done = (g, near, mid, half = 0.5) => { const o = g.build(); Object.assign(o.userData, { nearAt: near, midAt: mid, mid: half }); return o; };

// ---- the eel ----
import { LINE } from './cloth.js';
export const EEL = LINE;
const thick = (x) => smoothstep(-0.012, 0.045, x).mul(0.42).add(0.55).mul(smoothstep(0.03, 0.1, x).mul(-0.14).add(1)).mul(pow(x.oneMinus().max(0), 0.62).mul(0.9).add(0.1)).mul(smoothstep(0.08, 0.3, x).mul(0.2).add(1)), tall = (x) => mix(1.0, 1.75, smoothstep(0.12, 0.8, x));
export function eelGeo() {
  const g = new Geo(SPEC), TX = (u, v) => [u, v * TAU], place = (p) => ({ ...p });
  // The mesh is laid out like the animal stretched, so that it can be simplified; the pose only reads aP.
  g.grid(150, 14, (u, v) => { const b = v * TAU, r = 0.04 * (1 - u) ** 0.6 + 0.004; return { position: [u * 2, Math.sin(b) * r * 1.5, Math.cos(b) * r], normal: [0, Math.sin(b), Math.cos(b)], aP: [u, b, 0, 0] }; });
  for (const s of [1, -1]) g.grid(170, 4, (u, v) => { const x = 0.1 + 0.9 * u; return { position: [x * 2, s * (0.05 + 0.08 * v), 0.012 * Math.sin(u * 60) * v], normal: [0, 0, 1], aP: [x, v, 1, s] }; });
  for (let j = 0; j < 3; j++) g.grid(12, 8, (u, v) => { const a = (j / 3) * TAU + (v - 0.5) * 2; return { position: [-0.14 * u, Math.sin(a) * 0.04 * (1 - u * u), Math.cos(a) * 0.04 * (1 - u * u)], normal: [0, Math.sin(a), Math.cos(a)], aP: [u, v * 2 - 1, 2, j] }; });
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) g.ball([0.05 + 0.035 * i, 0.02, s * 0.04], 0.012, 10, 7, () => ({ aP: [i, s, 3, 0] }));
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) g.grid(16, 3, (u, v) => { const b = v * TAU; return { position: [-0.05 - u * 0.2, 0.03 + Math.cos(b) * 0.002, s * (0.03 + u * 0.1 + i * 0.01) + Math.sin(b) * 0.002], normal: [0, Math.cos(b), Math.sin(b)], aP: [u, b, 4, s * (i + 1)] }; }); // barbels
  void TX; void place; return done(g, 0.3, 0.1, 0.5);
}
/** 0 middle, reach. 2: clock, how far the mouth stands open, light, seed. 3: thickness, how it moves, -, -. The line of the body lies in cloth.js: places, then which way is up. */
export const eelPose = (cloth) => (st) => {
  const A = aP(), N0 = attribute('normal', 'vec3'), P0 = attribute('position', 'vec3'), s2 = st(2).toVar(), s3 = st(3).toVar(), T = s3.x, t = s2.x, base = who().mul(EEL * 2).add(cloth.chainAt), body = A.z.lessThan(1.5);
  const at = select(body, A.x, select(is(A, 3), A.x.mul(0.016).add(0.012), float(0))).toVar(), c = cloth.string(base, at, st.prev, EEL), up0 = cloth.string(base.add(EEL), at, st.prev, EEL).p, d = normalize(c.d.add(vec3(1e-5, 0, 0))).toVar(), side = normalize(cross(d, up0)).toVar(), up = cross(side, d).toVar(), w = T.mul(thick(at)).toVar(), h = w.mul(tall(at)).toVar(), F = d.negate();
  const round = side.mul(cos(A.y)).add(up.mul(sin(A.y))), skin = c.p.add(side.mul(cos(A.y).mul(w))).add(up.mul(sin(A.y).mul(h))), sn = normalize(side.mul(cos(A.y).mul(h)).add(up.mul(sin(A.y).mul(w))));
  // One long fin above and one below. Waves run along them, the other way when it backs off, so that the body itself can glide.
  const s = A.w, long = T.mul(1.15).mul(smoothstep(0.1, 0.24, at)).mul(smoothstep(1.01, 0.9, at)).mul(sin(at.mul(61)).mul(0.07).add(sin(at.mul(23)).mul(0.12)).add(0.9)), wave = sin(at.mul(30).sub(t.mul(3.4)).add(s.mul(0.7))), fin = c.p.add(up.mul(s.mul(h.mul(0.9).add(A.y.mul(long))))).add(side.mul(wave.mul(A.y).mul(long).mul(0.42))).add(d.mul(A.y.mul(long).mul(0.5))), fn = normalize(side.add(d.mul(cos(at.mul(30).sub(t.mul(3.4)).add(s.mul(0.7))).mul(-0.8).mul(A.y))));
  // The mouth: three petals that close to a beak.
  const j = A.w.mul(TAU / 3).add(Math.PI / 2), open = s2.y, petal = (x, y) => { const a = j.add(y.mul(x.oneMinus().max(0).pow(0.6)).mul(1.02)), E = side.mul(cos(a)).add(up.mul(sin(a))), Lm = T.mul(2.1), R = T.mul(0.56).mul(x.mul(x).oneMinus().max(0).sqrt().mul(0.94).add(0.06)), lift = open.mul(x.pow(1.35)).mul(1.15); return c.p.add(F.mul(Lm.mul(x).mul(open.mul(-0.32).add(1)))).add(E.mul(R.add(Lm.mul(lift).mul(0.62)).sub(abs(y).pow(3).mul(R).mul(0.12)))); };
  const Pt = bent(petal, A.x, A.y, 0.03, 0.05), ball = c.p.add(side.mul(A.y.mul(w).mul(0.86))).add(up.mul(h.mul(0.42))).add(N0.mul(T.mul(mix(0.27, 0.13, A.x.div(3)))));
  const bi = abs(A.w), bs = sign(A.w), hang = A.x.mul(A.x), barb = c.p.add(F.mul(T.mul(0.5).add(A.x.mul(T).mul(bi.mul(0.9).add(1))))).add(side.mul(bs.mul(T.mul(0.45).add(A.x.mul(T).mul(bi.mul(0.5).add(1.2)))))).add(up.mul(T.mul(bi.mul(0.25).sub(0.55)).add(hang.mul(T).mul(sin(t.mul(0.9).add(bi.mul(2)).add(bs)).mul(0.5).sub(0.6))))).add(N0.mul(T.mul(0.045).mul(A.x.oneMinus().add(0.2))));
  void P0; return { p: select(is(A, 0), skin, select(is(A, 1), fin, select(is(A, 2), Pt.p, select(is(A, 3), ball, barb)))), n: select(is(A, 0), sn, select(is(A, 1), fn, select(is(A, 2), Pt.n.negate(), select(is(A, 3), N0, round)))) };
};
export const eelSurface = (rig, base) => () => {
  const st = rig.state(base), s2 = st(2), A = aP(), x = A.x, y = A.y, N = normalize(normalWorldGeometry), body = is(A, 0), fin = is(A, 1), jaw = is(A, 2), orb = is(A, 3), seed = s2.w.mul(20), T = grain(rig, select(jaw, x.mul(1.5), x.mul(select(fin, 9, 17))), select(jaw, y.mul(0.4), y.mul(1 / TAU).mul(select(fin, 2, 1)))), nz = noiseIf(true, vec3(x.mul(16), cos(y).mul(1.1), sin(y).mul(1.1).add(seed))).toVar(), fine = noiseIf(true, vec3(x.mul(70), cos(y).mul(2.6), sin(y).mul(2.6).add(seed))).toVar();
  const top = sin(y), rows = thread(x.mul(120).add(sin(y.mul(2)).mul(0.7)), 0.1), saddle = smoothstep(-0.1, 0.22, sin(x.mul(46).add(nz.mul(3.4))).mul(0.5).add(fine.mul(0.5)).add(top.mul(0.4)).sub(0.3)).toVar(), belly = smoothstep(-0.25, -0.75, top.add(nz.mul(0.25))).toVar();
  // Black glass with rust saddles, dove grey below; every scale has a worn edge. A row of pits along each flank holds the light.
  const pit = thread(x.mul(38), 0.13).mul(exp(pow(sin(y.mul(1)).sub(0.12).div(0.13), 2).negate())).mul(smoothstep(0.03, 0.07, x)).toVar();
  let c = mix(color(0x0a1115), color(0x24343a), T.w.mul(1.2).sub(0.15).clamp(0, 1)); c = mix(c, mix(color(0x5a2413), color(0xa8622c), T.w), saddle.mul(0.7)); c = mix(c, color(0xb9bd9e).mul(T.x.mul(0.5).add(0.6)), belly); c = c.mul(rows.mul(-0.45).add(1)).mul(mix(1, 0.3, pit));
  const ray = thread(x.mul(150).add(y.mul(3)), 0.09), hem = smoothstep(0.8, 0.95, y), fc = mix(mix(color(0x3a1a12), color(0x9c5a24), y), color(0x120d0f), max(ray.mul(0.8), hem.mul(0.7))), inner = smoothstep(0.1, 0.5, s2.y);
  c = select(fin, fc, select(jaw, mix(mix(color(0x1a2226), color(0x9aa08a), T.w.mul(0.8)), color(0xb0431c), inner.mul(0.55).mul(smoothstep(0.02, 0.2, y.abs().oneMinus()))), select(orb, color(0x0a0605), select(is(A, 4), color(0xa88a58), c))));
  const run = exp(pow(fract(x.mul(1.4).add(s2.x.mul(0.22))).sub(0.5).div(0.12), 2).negate()), light = s2.z.mul(dark());
  return { color: c, roughness: select(orb, float(0.08), select(fin, float(0.38), float(0.24).add(saddle.mul(0.2)).add(T.w.oneMinus().mul(0.12)))), specular: float(0.7), clearcoat: select(body, float(0.45), select(orb, 1, 0)), clearcoatRoughness: float(0.14), iridescence: select(body, saddle.oneMinus().mul(0.6), float(0.15)), iridescenceThickness: float(330).add(nz.mul(140)).add(top.mul(60)), translucency: select(fin, vec3(0.62, 0.24, 0.07).mul(ray.mul(-0.7).add(1)), vec3(0.02)), normal: select(body, bumpNormal(T.w.mul(0.006).sub(rows.mul(0.003)).sub(pit.mul(0.006))), N), emissive: select(body, JADE.mul(pit.mul(light).mul(run.mul(1.6).add(0.35)).mul(5)), select(fin, EMBER.mul(hem.mul(light).mul(0.12)), vec3(0))) };
};

// ---- splinters: the shoal ----
export function splinterGeo() {
  const g = new Geo(SPEC), prof = (u) => (u < 0.3 ? 0.34 + 0.66 * Math.sin((u / 0.3) * Math.PI / 2) ** 0.8 : 1 - 0.86 * ((u - 0.3) / 0.7) ** 1.15) * Math.min(1, u * 14) ** 0.5; // a long lance of a head, deepest behind the eyes
  g.grid(24, 12, (u, v) => { const b = v * TAU, r = prof(u) * 0.098 + 0.004, k = 1 + 0.13 * Math.cos(3 * b + 1.57); return { position: [0.56 - u * 0.98, Math.sin(b) * r * 1.4 * k - 0.02 * (1 - u) ** 6, Math.cos(b) * r * 0.72 * k], normal: [0, Math.sin(b), Math.cos(b) * 1.8], aP: [u, b, 0, 0] }; });
  for (const s of [1, -1]) g.grid(12, 4, (u, v) => ({ position: [-0.38 - 0.4 * u * (1 - 0.35 * v), s * (0.012 + (0.24 * u ** 1.3 - 0.1 * v * u) * (s > 0 ? 1.25 : 0.8)), (v - 0.5) * 0.01], normal: [0, 0, 1], aP: [0.95 + u * 0.35, v, 1, s] })); // tail: two swept blades
  g.grid(14, 3, (u, v) => ({ position: [0.12 - 0.34 * u - 0.12 * v, 0.1 - 0.05 * u + 0.15 * v * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.9)) ** 0.7, 0], normal: [0, 0, 1], aP: [0.45 + u * 0.35, v, 1, 2] })); // a sail along the back
  for (const s of [1, -1]) g.grid(12, 3, (u, v) => ({ position: [0.2 - 0.5 * u - 0.05 * v * (1 - u), -0.05 - 0.07 * u - 0.03 * v, s * (0.055 + 0.2 * u ** 0.8)], normal: [0.2, 1, 0], aP: [0.4 + u * 0.4, u, 2, s] })); // two long oars
  for (const s of [1, -1]) g.ball([0.3, 0.045, s * 0.058], [0.05, 0.05, 0.026], 12, 8, (n) => ({ aP: [0.2, Math.hypot(n[0], n[1]), 3, s] }));
  return done(g, 0.12, 0.05, 0.6);
}
/** 1 way. 2: beat, bend, light, seed. */
export const splinterPose = (st) => { const A = aP(), P = attribute('position', 'vec3'), s2 = st(2).toVar(), back = P.x.sub(0.5).negate().toVar(), w = back.mul(back).mul(0.16).mul(sin(s2.x.sub(back.mul(4.2)))).add(back.mul(back).mul(s2.y)), turn = back.mul(0.32).mul(cos(s2.x.sub(back.mul(4.2)))).add(back.mul(2).mul(s2.y)), n = attribute('normal', 'vec3'), row = sin(s2.x.mul(0.5)).mul(0.5); return put(st, P.add(vec3(0, select(is(A, 2), A.y.mul(0.12).mul(row), 0), w)), normalize(n.add(vec3(n.z.mul(turn), 0, 0)))); };
export const splinterSurface = (rig, base) => () => {
  const st = rig.state(base), s2 = st(2), A = aP(), x = A.x, y = A.y, body = is(A, 0), orb = is(A, 3), top = sin(y), N = normalize(normalWorldGeometry), T = grain(rig, x.mul(1.3).add(s2.w), y.mul(1.5 / TAU)), nz = noiseIf(true, vec3(x.mul(9), cos(y).mul(1.2), sin(y).mul(1.2).add(s2.w.mul(30)))).toVar();
  // Glassy: a dark back that breaks into bars, a flank of plates that throw back the light, and behind the head the ember of its last meal showing through.
  const back = smoothstep(-0.05, 0.6, top.add(nz.mul(0.35)).add(sin(x.mul(34).add(nz.mul(3))).mul(0.16))).toVar(), plate = thread(x.mul(26).add(cos(y.mul(2)).mul(0.7)), 0.13).mul(smoothstep(0.24, 0.32, x)).toVar(), gill = smoothstep(0.018, 0.006, abs(x.sub(0.27).sub(cos(y).abs().mul(0.03)))), gut = exp(pow(x.sub(0.42).div(0.1), 2).add(pow(top.add(0.35).div(0.4), 2)).negate()).toVar(), row = smoothstep(0.22, 0.06, abs(top.sub(0.12).add(nz.mul(0.1)))).mul(smoothstep(0.3, 0.36, x)).mul(thread(x.mul(13), 0.24)).toVar();
  let c = mix(mix(color(0x7f8a72), color(0xbdb893), T.w), color(0x12242a), back.mul(0.92)); c = mix(c, color(0x9a3c18), gut.mul(0.7)); c = c.mul(plate.mul(-0.35).add(1)).mul(gill.mul(-0.6).add(1)).mul(T.x.mul(0.4).add(0.8)); c = mix(c, color(0xc98848), row.mul(0.5));
  const fin = mix(color(0x9c6a34), color(0x1c1414), smoothstep(0.7, 1.0, y).max(thread(x.mul(40).add(y.mul(2)), 0.12).mul(0.7))), eyeC = mix(color(0x040303), color(0xc99a3e), smoothstep(0.52, 0.6, y).mul(smoothstep(1.0, 0.86, y)));
  return { color: select(orb, eyeC, select(body, c, fin)), roughness: select(orb, float(0.08), select(body, mix(0.2, 0.42, back).add(T.w.oneMinus().mul(0.14)), float(0.45))), specular: float(0.7), iridescence: select(body, back.mul(-0.4).add(0.75), float(0.15)), iridescenceThickness: float(290).add(top.mul(90)).add(s2.w.mul(70)).add(nz.mul(60)), clearcoat: select(orb, 1, 0), clearcoatRoughness: float(0.1), translucency: select(orb, vec3(0), select(body, vec3(0.05, 0.03, 0.02).add(vec3(0.45, 0.12, 0.03).mul(gut)), vec3(0.55, 0.3, 0.12))), normal: select(body, bumpNormal(T.w.mul(0.0016).sub(plate.mul(0.0016))), N), emissive: JADE.mul(s2.z.mul(dark().mul(0.85).add(0.1)).mul(select(body, row.mul(4).add(0.05), select(orb, 0, 0.2)))) };
};

// ---- kites: broad, winged, unhurried ----
const front = (u) => { const a = abs(u); return float(0.46).sub(pow(a, 1.55).mul(0.68)).sub(exp(pow(a.div(0.13), 2).negate()).mul(0.07)); }, rear = (u) => { const a = abs(u); return float(-0.5).add(smoothstep(0, 0.4, a).mul(0.2)).add(smoothstep(0.4, 1, a).mul(0.05)); };
export function kiteGeo() {
  const g = new Geo(SPEC); for (const s of [1, -1]) g.grid(56, 20, (u, v) => { const x = u * 2 - 1, a = Math.abs(x), f = 0.46 - a ** 1.55 * 0.68, r = -0.5 + 0.2 * Math.min(1, a / 0.4) + 0.05 * a; return { position: [f + (r - f) * v, s * 0.07 * (1 - a) * Math.sin(Math.PI * v), x * 0.86], normal: [0, s, 0], aP: [x, v, 0, s] }; });
  for (const s of [1, -1]) g.grid(12, 7, (u, v) => { const b = v * TAU, r = 0.032 * (1 - 0.6 * u); return { position: [0.36 + 0.2 * u, Math.sin(b) * r - 0.05 * u, s * (0.11 - 0.05 * u * u) + Math.cos(b) * r], normal: [0, Math.sin(b), Math.cos(b)], aP: [u, b, 1, s] }; }); // two curled scoops beside the mouth
  for (const s of [1, -1]) g.grid(44, 5, (u, v) => { const b = v * TAU, r = 0.018 * (1 - 0.85 * u); return { position: [-0.4 - 1.1 * u, Math.sin(b) * r, s * (0.03 + 0.07 * u) + Math.cos(b) * r], normal: [0, Math.sin(b), Math.cos(b)], aP: [u, b, 2, s] }; });
  for (const s of [1, -1]) g.ball([0.3, 0.035, s * 0.165], 0.026, 9, 7, () => ({ aP: [0, 0, 3, s] }));
  return done(g, 0.35, 0.12, 0.5);
}
/** 1 way. 2: beat, how strong, light, seed. 3: bend of the turn, clock. */
export const kitePose = (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s2 = st(2).toVar(), s3 = st(3).toVar(), b = s2.x, k = s2.y;
  const lift = (u) => { const a = abs(u); return pow(a, 1.35).mul(sin(b.sub(a.mul(1.25)))).mul(0.42).mul(k).add(a.mul(a).mul(0.07)); };
  const sheet = (u, v) => { const a = abs(u), f = front(u), r = rear(u), X = mix(f, r, v), late = v.mul(0.75), y = lift(u).add(pow(a, 1.3).mul(sin(b.sub(a.mul(1.25)).sub(late)).sub(sin(b.sub(a.mul(1.25))))).mul(0.24).mul(k)), belly = pow(a.oneMinus().max(0), 1.6).mul(0.095).add(0.006).mul(sin(pow(v.clamp(0.0005, 0.9995), 0.7).mul(Math.PI)).max(0).pow(0.65)); return vec3(X.add(sin(v.mul(30).add(a.mul(9))).mul(0.0)), y.add(belly.mul(A.w)).add(sin(a.mul(19).sub(b.mul(1.3))).mul(v.pow(6)).mul(0.012)), u.mul(0.86).mul(pow(a, 2).mul(k).mul(cos(b.sub(a)).abs()).mul(-0.06).add(1)).add(X.mul(X).mul(s3.x).mul(0.35))); };
  const S = bent(sheet, A.x, A.y, 0.02, 0.03), scoop = P.add(vec3(A.x.mul(A.x).mul(-0.06), A.x.mul(A.x).mul(-0.1).add(sin(s3.y.mul(0.8).add(A.w)).mul(A.x).mul(0.02)), A.x.mul(A.x).mul(A.w).mul(-0.05)));
  const u = A.x, tail = P.add(vec3(0, sin(b.mul(0.5).sub(u.mul(5)).add(A.w.mul(0.6))).mul(u).mul(0.11).sub(u.mul(u).mul(0.06)), sin(s3.y.mul(0.9).sub(u.mul(4)).add(A.w)).mul(u).mul(0.09).add(u.mul(u).mul(s3.x).mul(0.6))));
  return put(st, select(is(A, 0), S.p, select(is(A, 1), scoop, select(is(A, 2), tail, P))), select(is(A, 0), S.n.mul(A.w), N0));
};
export const kiteSurface = (rig, base) => () => {
  const st = rig.state(base), s2 = st(2), A = aP(), u = A.x, v = A.y, a = abs(u), sheet = is(A, 0), up = A.w.greaterThan(0), orb = is(A, 3), N = normalize(normalWorldGeometry), seed = s2.w.mul(9), T = grain(rig, u.mul(2.2), v.mul(1.3)), nz = noiseIf(true, vec3(a.mul(5), v.mul(4), seed)).toVar(), fine = noiseIf(true, vec3(a.mul(24), v.mul(15), seed)).toVar();
  // Ribs fan out from the spine to the hind edge; between them the wing is thin enough to let the star through.
  const fan = a.mul(15).add(v.mul(a).mul(-5)).add(nz.mul(0.5)).toVar(), rib = thread(fan, 0.075).mul(smoothstep(0.08, 0.2, a)).toVar(), twig = thread(v.mul(16).add(sin(fan.mul(TAU)).mul(0.4)).add(nz), 0.05).mul(smoothstep(0.35, 0.8, v)).mul(0.6).toVar(), rim = smoothstep(0.915, 0.985, max(a, v.add(fine.mul(0.03)))).toVar(), thin = smoothstep(0.12, 0.6, a.add(v.mul(0.25))).toVar(), star = smoothstep(0.42, 0.52, fine).mul(smoothstep(0.05, 0.3, nz.add(0.3))).toVar();
  let c = mix(color(0x141b33), color(0x2f5560), smoothstep(-0.4, 0.5, nz.add(T.w.sub(0.45)))); c = mix(c, color(0xc7a86a), star.mul(0.75)); c = mix(c, color(0x0a0d18), rib.max(twig).mul(0.7)); c = mix(c, color(0xa4552a), rim.mul(0.8)); c = select(up, c, mix(color(0xc4bb9c).mul(T.x.mul(0.5).add(0.65)), color(0x6e4030), rib.max(twig).max(rim).mul(0.75))); c = select(sheet, c, select(orb, color(0x090605), mix(color(0x1a2338), color(0xa4552a), u)));
  const pulse = exp(pow(fract(a.mul(0.8).add(v.mul(0.35)).sub(s2.x.div(TAU))).sub(0.5).div(0.13), 2).negate()), light = s2.z.mul(dark());
  return { color: c, roughness: select(orb, float(0.08), mix(0.5, 0.3, star).add(T.w.mul(0.1))), specular: float(0.55), clearcoat: select(orb, 1, 0), clearcoatRoughness: float(0.1), iridescence: select(sheet, select(up, float(0.35), float(0.1)), float(0)), iridescenceThickness: float(300).add(nz.mul(120)), translucency: select(sheet, mix(vec3(0.03, 0.02, 0.02), vec3(0.62, 0.24, 0.08), thin).mul(rib.max(twig).mul(-0.8).add(1)), vec3(0.08, 0.03, 0.01)), normal: select(sheet, bumpNormal(T.w.mul(0.006).add(rib.mul(0.006))), N), emissive: select(sheet, JADE.mul(light).mul(select(up, star.mul(0.5), rib.max(twig.mul(0.5)).mul(1.1))).mul(pulse.mul(1.3).add(0.2)), vec3(0)) };
};

// ---- shingles: plated grazers of the sand ----
const PLATES = 9;
export function shingleGeo() {
  const g = new Geo(SPEC);
  g.grid(PLATES * 6, 20, (u, v) => { const y = v * 2 - 1; return { position: [0.5 - u, 0.3 * Math.sqrt(Math.max(0, 1 - y * y)) * Math.sin(Math.PI * (0.12 + 0.8 * u)) ** 0.5, y * 0.34], normal: [0, 1, y], aP: [u, y, 0, 0] }; });
  g.grid(18, 4, (u, v) => ({ position: [0.46 - u * 0.92, 0.05, (v * 2 - 1) * 0.29], normal: [0, -1, 0], aP: [0.04 + u * 0.92, v * 2 - 1, 1, 0] }));
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) g.grid(7, 4, (u, v) => { const b = v * TAU; return { position: [0.36 - i * 0.09, 0.1 - u * 0.1, s * (0.2 + u * 0.22)], normal: [Math.cos(b), Math.sin(b), 0], aP: [u, b, 2, s * (i + 1)] }; });
  for (const s of [1, -1]) g.grid(20, 4, (u, v) => { const b = v * TAU; return { position: [0.45 + u * 0.55, 0.12 + 0.1 * u, s * (0.09 + 0.25 * u)], normal: [0, Math.cos(b), Math.sin(b)], aP: [u, b, 3, s] }; });
  for (const s of [1, -1]) for (let i = 0; i < 2; i++) g.grid(16, 4, (u, v) => { const b = v * TAU; return { position: [-0.47 - u * 0.4, 0.06, s * (0.05 + 0.06 * i + u * 0.12 * (i + 0.4))], normal: [0, Math.cos(b), Math.sin(b)], aP: [u, b, 4, s * (i + 1)] }; });
  for (const s of [1, -1]) g.ball([0.4, 0.17, s * 0.155], 0.03, 8, 6, () => ({ aP: [0.1, 0, 5, s] }));
  return done(g, 0.22, 0.09, 0.5);
}
/** 1 way it stands. 2: step, rolled up, light, seed. 3: clock, stride. */
export const shinglePose = (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s2 = st(2).toVar(), s3 = st(3).toVar(), roll = s2.y, bend = roll.mul(5.5).add(0.35).toVar(), out = roll.oneMinus();
  // Along the back it is a stack of plates that can close to a ball: every point rides on an arc.
  const arc = (X, H, z) => { const a = X.mul(bend), R = float(1).div(bend); return vec3(sin(a).mul(R.add(H)), cos(a).mul(R.add(H)).sub(R).add(roll.mul(0.19)), z); };
  const shell = (u, y) => { const f = fract(u.mul(PLATES).min(PLATES - 0.001)), wide = sin(u.mul(0.8).add(0.12).mul(Math.PI)).max(0.001).pow(0.55), flare = f.pow(1.6).mul(0.035).add(sin(f.mul(Math.PI)).mul(0.012)), ridge = exp(pow(y.div(0.1), 2).negate()).mul(0.045).mul(f).add(exp(pow(abs(y).sub(0.55).div(0.08), 2).negate()).mul(0.022).mul(f)), dome = y.mul(y).oneMinus().max(0).sqrt().mul(0.27).mul(wide); return arc(float(0.5).sub(u), dome.add(flare).add(ridge).add(0.045), y.mul(wide.mul(0.33).add(flare))); };
  const S = bent(shell, A.x, A.y.clamp(-0.985, 0.985), 0.012, 0.03), under = arc(P.x, float(0.045), P.z.mul(sin(A.x.mul(0.8).add(0.12).mul(Math.PI)).max(0).pow(0.5)));
  const i = abs(A.w), s = sign(A.w), ph = s2.x.sub(i.mul(0.75)).add(s.mul(1.57)), stride = s3.y, legX = float(0.45).sub(i.mul(0.09)), wide = sin(float(0.5).sub(legX).mul(0.8).add(0.12).mul(Math.PI)).max(0).pow(0.55), t = A.x, foot = arc(legX, float(0.06), float(0)).add(vec3(t.mul(sin(ph)).mul(stride).mul(0.07), mix(float(0), float(-0.055), t).add(sin(t.mul(Math.PI)).mul(0.05)).add(cos(ph).max(0).mul(stride).mul(t).mul(0.05)).mul(out), s.mul(wide.mul(0.22).add(t.mul(0.15).mul(out.mul(0.85).add(0.15)))))).add(N0.mul(mix(0.017, 0.005, t)));
  const feel = arc(float(0.45), float(0.09), float(0)).add(vec3(t.mul(0.5).mul(out), sin(t.mul(2.6)).mul(0.13).add(sin(s3.x.mul(2.1).add(s).add(t.mul(2))).mul(t).mul(0.07)).mul(out), s.mul(float(0.07).add(t.mul(0.3).mul(out)).add(sin(s3.x.mul(1.3).sub(t.mul(2)).add(s.mul(2))).mul(t).mul(0.07).mul(out))))).add(N0.mul(mix(0.011, 0.003, t))), tail = arc(float(-0.47), float(0.03), float(0)).add(vec3(t.mul(-0.42).mul(out), t.mul(t).mul(-0.02).add(sin(s3.x.mul(0.9).add(i)).mul(t).mul(0.02)), s.mul(i.sub(1).mul(0.06).add(0.05).add(t.mul(i.mul(0.09)))).add(sin(s3.x.mul(1.1).sub(t.mul(3)).add(i)).mul(t).mul(0.03)))).add(N0.mul(mix(0.013, 0.003, t))), look = arc(float(0.4), float(0.15), P.z).add(N0.mul(0.0)).add(P.sub(vec3(0.4, 0.17, A.w.mul(0.155))));
  return put(st, select(is(A, 0), S.p, select(is(A, 1), under, select(is(A, 2), foot, select(is(A, 3), feel, select(is(A, 4), tail, look))))), select(is(A, 0), S.n, N0));
};
export const shingleSurface = (rig, base) => () => {
  const st = rig.state(base), s2 = st(2), A = aP(), u = A.x, y = A.y, shell = is(A, 0), orb = is(A, 5), N = normalize(normalWorldGeometry), seed = s2.w.mul(31), n = floor(u.mul(PLATES)), f = fract(u.mul(PLATES)).toVar(), tone = fract(sin(n.mul(12.99).add(seed)).mul(437.5)), T = grain(rig, y.mul(0.9).add(n.mul(0.37)), u.mul(1.1).add(seed)), nz = noiseIf(true, vec3(u.mul(7), y.mul(3), seed)).toVar();
  // Lacquer, bottle green over copper; ribs on each plate; the free edge is worn to bone, and under it lies soft skin.
  const rib = thread(y.mul(13).add(sin(f.mul(3)).mul(0.2)), 0.16).mul(smoothstep(0.1, 0.5, f)), edge = smoothstep(0.86, 0.95, f.add(T.w.mul(0.08))).toVar(), gap = smoothstep(0.1, 0.02, f).toVar(), spot = smoothstep(0.13, 0.08, abs(abs(y).sub(0.55).add(nz.mul(0.06)))).mul(smoothstep(0.35, 0.5, f)).mul(smoothstep(0.85, 0.7, f));
  let c = mix(color(0x0d1f1c), color(0x2c5a4c), smoothstep(0.1, 0.9, T.w.add(tone.mul(0.5)).sub(0.2))); c = mix(c, color(0x8a4a22), smoothstep(0.1, 0.5, nz.add(abs(y).mul(0.5)).sub(0.15)).mul(0.8)); c = mix(c, color(0xd2b47a), spot.mul(0.8)); c = c.mul(rib.mul(-0.4).add(1)); c = mix(c, color(0xb9b295).mul(T.x.mul(0.5).add(0.6)), edge); c = mix(c, color(0x170a0a), gap);
  c = select(shell, c, select(orb, color(0x080605), select(is(A, 1), color(0x7a5a48), mix(color(0x2a3a34), color(0xc0a878), u))));
  return { color: c, roughness: select(orb, float(0.08), select(shell, mix(0.24, 0.62, edge).add(T.w.oneMinus().mul(0.12)), float(0.45))), specular: float(0.65), clearcoat: select(shell, edge.oneMinus().mul(0.5), select(orb, 1, 0)), clearcoatRoughness: float(0.16), iridescence: select(shell, edge.oneMinus().mul(0.45), float(0)), iridescenceThickness: float(350).add(nz.mul(130)).add(tone.mul(80)), translucency: select(shell.or(orb), vec3(0.01), vec3(0.2, 0.11, 0.05)), ao: select(shell, gap.mul(-0.7).add(1), float(0.7)), normal: select(shell, bumpNormal(T.w.mul(0.0035).sub(rib.mul(0.003)).sub(gap.mul(0.006))), N), emissive: select(shell, JADE.mul(gap.add(spot.mul(0.35)).mul(s2.z).mul(dark()).mul(1.7)), vec3(0)) };
};

// ---- lookouts: one stalk, one eye, a ruff that folds ----
export function lookoutGeo() {
  const g = new Geo(SPEC);
  g.grid(30, 9, (u, v) => { const b = v * TAU, r = 0.05; return { position: [Math.cos(b) * r, u, Math.sin(b) * r], normal: [Math.cos(b), 0, Math.sin(b)], aP: [u, b, 0, 0] }; });
  for (let i = 0; i < 17; i++) g.grid(14, 2, (u, v) => { const a = (i / 17) * TAU, w = (v * 2 - 1) * 0.024 * Math.sin(Math.PI * (0.12 + 0.86 * u)), R = 0.05 + 0.3 * u; return { position: [Math.cos(a) * R - Math.sin(a) * w, 1 + 0.12 * Math.sin(u * 3), Math.sin(a) * R + Math.cos(a) * w], normal: [0, 1, 0], aP: [u, v * 2 - 1, 1, i] }; });
  g.ball([0, 1.05, 0], 0.1, 16, 12, (n) => ({ aP: [n[1], 0, 2, 0] }));
  return done(g, 0.3, 0.1, 0.5);
}
/** 0: foot, height. 1: where it looks. 2: how far it is out, how open the ruff, light, seed. 3: clock. */
export const lookoutPose = (st) => {
  const A = aP(), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3'), s0 = st(0).toVar(), way = st(1).toVar(), s2 = st(2).toVar(), t = st(3).x, S = s0.w, seed = s2.w.mul(20), out = s2.x, L = out.mul(1.3).sub(0.3).toVar();
  const g = normalize(way.xyz.add(vec3(0, 1e-4, 0))).toVar(), sway = vec3(sin(t.mul(0.7).add(seed)), 0, cos(t.mul(0.57).add(seed.mul(1.7)))).mul(0.05), lean = vec3(g.x, 0, g.z);
  const line = (u) => vec3(0, u.mul(L).sub(0.02), 0).add(lean.mul(u.mul(u).mul(0.3).mul(out)).add(vec3(sin(u.mul(5).add(seed)), 0, cos(u.mul(4.3).add(seed.mul(2)))).mul(u.mul(0.07)))).add(sway.mul(u.mul(u)).mul(out)), top = line(float(1)).toVar();
  const nod = normalize(vec3(0, 0.55, 0).add(g.mul(0.9))).toVar(), X = normalize(cross(nod, vec3(0.13, 0.2, 1))).toVar(), Z = cross(X, nod).toVar(), into = (p) => X.mul(p.x).add(nod.mul(p.y)).add(Z.mul(p.z));
  const r = mix(0.052, 0.026, A.x).add(exp(pow(A.x.sub(1).div(0.09), 2).negate()).mul(0.05)).add(sin(A.x.mul(23).add(seed)).mul(0.004)), stalk = line(A.x).add(N0.mul(r));
  const frond = (u, y) => { const a = A.w.mul(TAU / 17).add(seed).add(sin(A.w.mul(5)).mul(0.1)), open = s2.y.mul(sin(A.w.mul(3.1).add(t.mul(0.8))).mul(0.06).add(1)), th = mix(float(2.75), 0.92, open).add(u.mul(mix(0.25, 0.42, open))).add(u.mul(u).mul(open).mul(0.5)), len = sin(A.w.mul(7.7).add(seed)).mul(0.09).add(0.33), R = sin(th).mul(u).mul(len).add(0.055), H = cos(th).mul(u).mul(len).add(0.01), w = y.mul(0.026).mul(sin(u.mul(0.9).add(0.08).mul(Math.PI)).max(0).pow(0.7)), E = vec3(cos(a), 0, sin(a)), F = vec3(sin(a).negate(), 0, cos(a)); return top.add(into(E.mul(R).add(vec3(0, H.add(y.mul(y).mul(0.02)).add(sin(u.mul(9).sub(t.mul(1.4)).add(A.w)).mul(u).mul(0.012)), 0)).add(F.mul(w)))); };
  const Fr = bent(frond, A.x, A.y, 0.04, 0.1), ball = top.add(into(P.sub(vec3(0, 1.05, 0)).add(vec3(0, 0.05, 0))));
  return { p: s0.xyz.add(select(is(A, 0), stalk, select(is(A, 1), Fr.p, ball)).mul(S)), n: select(is(A, 0), N0, select(is(A, 1), Fr.n, into(N0))) };
};
export const lookoutSurface = (rig, base) => () => {
  const st = rig.state(base), s2 = st(2), A = aP(), u = A.x, stalk = is(A, 0), ruff = is(A, 1), orb = is(A, 2), N = normalize(normalWorldGeometry), seed = s2.w.mul(17), T = grain(rig, u.mul(select(ruff, 1, 4)), A.y.mul(select(ruff, 0.3, 1 / TAU)).add(seed)), ring = thread(u.mul(12).add(T.x.mul(0.5)), 0.2).toVar(), mid = smoothstep(0.35, 0.02, abs(A.y));
  const iris = smoothstep(0.55, 0.62, u), pupil = smoothstep(0.86, 0.89, u), streak = thread(noiseIf(true, vec3(attribute('position', 'vec3').xz.mul(60), 1)).mul(3), 0.2);
  const comb = max(thread(u.mul(22).add(abs(A.y).mul(1.8)), 0.16), mid.mul(0.8));
  const c = select(stalk, mix(mix(color(0x23202e), color(0x6c5a62), T.w.mul(0.8).add(u.mul(0.3))), color(0x9a8f80), ring.mul(0.18)), select(ruff, mix(mix(color(0x120e1a), color(0x3a5660), comb.mul(0.8)), color(0xc8622a), smoothstep(0.72, 0.97, u)), mix(mix(color(0x181420), mix(color(0xd09a34), color(0x6a2c10), streak), iris), color(0x030202), pupil)));
  return { color: c, roughness: select(orb, float(0.06), select(ruff, float(0.5), float(0.36))), specular: float(0.6), clearcoat: select(orb, 1, 0.15), clearcoatRoughness: float(0.06), translucency: select(ruff, vec3(0.2, 0.17, 0.2).add(vec3(0.3, 0.08, 0).mul(smoothstep(0.7, 1, u))), vec3(0.04, 0.015, 0.01)), normal: select(orb, N, bumpNormal(T.w.mul(0.005).add(ring.mul(0.003)))), emissive: JADE.mul(s2.z.mul(dark())).mul(select(ruff, smoothstep(0.7, 1, u).mul(1.3), 0)).add(vec3(0.3, 0.14, 0.03).mul(select(orb, iris.mul(pupil.oneMinus()), 0)).mul(s2.z).mul(dark())) };
};
void vec4; void Fn; void min; void mod; void rng; void dot; void eye;
