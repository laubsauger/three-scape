// Vertex animation of a fish: a constant-length spine carries the travelling wave and the turn, fins hinge on it.
// State per fish: 0 pos,scale  1 quaternion  2 phase(beats),amplitude,bend,female  3 fin spread,pectoral phase,pectoral beat,pectoral open
//                 4 eye yaw,eye pitch,mouth,gill  5 mood,light,belly,seed  6 second bend,sway of loose edges,one-sided rowing,arch of the back
import { vec3, float, floor, fract, attribute, sin, cos, sign, abs, mix, smoothstep, max, exp, normalize, select } from 'three/tsl';
import { rot } from './rig.js';
import { PIVOT, PART } from './fishmesh.js';
import { WAVE } from './motion.js';

const TAU = Math.PI * 2;
const spine = (st) => {
  const w = st(2).toVar(), b = st(6).x.toVar();
  // Turned by the bend of the body: stiff head, then more and more towards the tail. The same curve as in collide.js.
  const turned = (x) => { const u = x.max(-0.8); return select(x.greaterThan(0), w.z.mul(x).mul(0.25), w.z.mul(u).sub(b.mul(u).mul(u))); };
  return (x, lag) => { // x is measured from the pivot, positive to the head. Returns centre and heading of the spine there.
    const s = float(PIVOT).sub(x).div(1.25).clamp(0, 1.15).toVar();
    const soft = s.sub(WAVE.from).max(0).toVar(); // the rear third and the tail bend most, see WAVE in motion.js
    const A = s.mul(s).mul(0.1625).sub(s.mul(0.0825)).add(0.02).add(soft.mul(soft).mul(WAVE.whip)).mul(w.y).mul(1.25);
    const dA = s.mul(0.325).sub(0.0825).add(soft.mul(2 * WAVE.whip)).mul(w.y);
    const f = s.add(soft.mul(soft).mul(WAVE.swirl)).sub(w.x).mul(TAU).sub(lag).toVar();
    const slope = dA.mul(sin(f)).add(A.mul(TAU / 1.25).mul(soft.mul(2 * WAVE.swirl).add(1)).mul(cos(f))).negate().toVar(), z = A.mul(sin(f)).toVar();
    const at = float(x).toVar(), step = at.div(4).toVar(), cx = float(0).toVar(), cz = float(0).toVar();
    for (let i = 0; i < 4; i++) { const h = turned(step.mul(i + 0.5)).toVar(); cx.addAssign(cos(h).mul(step)); cz.addAssign(sin(h).mul(step)); } // summed up along the body, so it keeps its length in any bend
    const h = turned(at).toVar(), c = cos(h).toVar(), q = sin(h).toVar(), inv = slope.mul(slope).add(1).inverseSqrt().toVar();
    const f1 = vec3(c.sub(q.mul(slope)).mul(inv), 0, q.add(c.mul(slope)).mul(inv)).toVar();
    return { c: vec3(cx.sub(q.mul(z)), 0, cz.add(c.mul(z))).toVar(), f: f1, r: vec3(f1.z.negate(), 0, f1.x).toVar() };
  };
};
/** The tail comes up or down a little later than the head. */
const arch = (st, x) => { const u = x.clamp(-0.95, 0); return st(6).w.mul(u).mul(u).mul(1.5); };
/** The spine of an eel: the heading is a wave plus an even bend, and the curve is summed up along it, so the body keeps its length however it curls. */
const eel = (sp) => (st) => {
  const w = st(2).toVar(), STEPS = 10;
  return (x, lag) => {
    const heading = (u) => { const s = float(PIVOT).sub(u); return w.z.mul(u).add(w.y.mul(s.clamp(0, 1.1).mul(0.5).add(0.5)).mul(cos(s.mul(sp.waves).sub(w.x).mul(TAU).sub(lag)))); };
    const at = float(x).toVar(), step = at.div(STEPS).toVar(), cx = float(0).toVar(), cz = float(0).toVar();
    for (let i = 0; i < STEPS; i++) { const a = heading(step.mul(i + 0.5)).toVar(); cx.addAssign(cos(a).mul(step)); cz.addAssign(sin(a).mul(step)); }
    const a = heading(at).toVar(), c = cos(a).toVar(), q = sin(a).toVar();
    return { c: vec3(cx, 0, cz).toVar(), f: vec3(c, 0, q).toVar(), r: vec3(q.negate(), 0, c).toVar() };
  };
};
const spineOf = (sp) => (sp.waves ? eel(sp) : spine);
const out = (st, p, n, t) => {
  const a = st(0), q = st(1).toVar();
  return { p: a.xyz.add(rot(q, p).mul(a.w)), n: rot(q, normalize(n)), t: rot(q, t) };
};

export const bodyPose = (sp) => (st) => {
  const P = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), aux = attribute('aux', 'vec4');
  const e = st(4).toVar(), b = st(5), female = st(2).w;
  const eye = abs(aux.x.sub(PART.eye)).lessThan(0.5), barbel = aux.x.greaterThan(PART.barbel - 0.5);
  const p = P.toVar();
  // Full belly and rounder females.
  const s = float(PIVOT).sub(p.x);
  const round = exp(s.sub(0.38).div(0.17).pow2().negate());
  const fat = round.mul(b.z.mul(0.09).add(female.mul(0.09)));
  p.y.mulAssign(select(p.y.lessThan(0), fat.add(1), 1));
  p.z.mulAssign(select(eye, 1, fat.mul(1.2).add(1)));
  // Lower jaw swings down and slightly forward, the gill cover lifts.
  const reach = p.x.sub(PIVOT - sp.mouth * 2.1).max(0);
  p.y.subAssign(select(barbel, 0, aux.y).mul(e.z).mul(reach).mul(0.85));
  p.x.addAssign(select(barbel, 0, aux.y).mul(e.z).mul(0.008));
  p.z.addAssign(sign(p.z).mul(sp.sucker ? select(barbel, 0, aux.z) : aux.z).mul(e.w).mul(0.016));
  if (sp.sucker) p.z.mulAssign(select(aux.x.greaterThan(PART.disc - 0.5), aux.y.mul(e.z).mul(0.14).add(1), 1)); // the lips rasp
  if (sp.barbels) {
    const k = select(barbel, aux.y.mul(aux.y), 0).toVar();
    p.z.addAssign(sin(b.w.mul(40).add(st(3).y.mul(1.7)).add(aux.w)).mul(k).mul(0.02 * sp.barbels));
    p.x.addAssign(sin(b.w.mul(23).add(st(3).y.mul(2.3))).mul(k).mul(0.02 * sp.barbels));
    p.z.addAssign(st(6).y.mul(k).mul(0.09)); p.y.addAssign(st(6).w.mul(k).mul(-0.12)); // they trail behind the head
  }
  const k = spineOf(sp)(st)(p.x, float(0));
  return out(st, k.c.add(k.r.mul(p.z)).add(vec3(0, p.y.add(arch(st, p.x)), 0)), k.f.mul(N.x).add(k.r.mul(N.z)).add(vec3(0, N.y, 0)), k.f.negate());
};

export const finPose = (sp) => (st) => {
  const O = attribute('position', 'vec3'), H = attribute('fbase', 'vec4'), F = attribute('faux', 'vec4');
  const w = st(2), f = st(3).toVar(), seed = st(5).w;
  const part = H.w, is = (k) => abs(part.sub(k)).lessThan(0.5);
  const v = F.y, side = F.z, along = O.x.negate().toVar();
  const flow = !!sp.she; // the cichlids: big soft fins, and a crest that moves on its own (the whole part of 3.x, in thousandths)
  const spread = (flow ? fract(f.x).div(0.999) : f.x).toVar(), crest = flow ? select(is(PART.median), floor(f.x).div(1000), spread) : spread;
  const vv = v.mul(v).toVar();
  const o = O.toVar(), n = vec3(0, 0, 1).toVar(), hinge = H.xyz.toVar();
  const fat = exp(float(PIVOT).sub(hinge.x).sub(0.38).div(0.17).pow2().negate()).mul(st(5).z.mul(0.09).add(w.w.mul(0.09)));
  hinge.y.mulAssign(select(hinge.y.lessThan(0), fat.add(1), 1));
  const lag = vv.mul(flow ? 1.7 : 0.9).toVar();
  const paired = is(PART.pectoral).or(is(PART.pelvic));

  // Median fins fold back along the body when the fish is fast and stand up when it brakes or shows off.
  const fold = float(1).sub(crest).mul(0.75).mul(sign(O.y)).toVar();
  const med = is(PART.median).or(is(PART.anal));
  const cf = cos(fold), sf = sin(fold);
  const folded = vec3(O.x.mul(cf).sub(O.y.mul(sf)), O.x.mul(sf).add(O.y.mul(cf)), 0);
  const tail = vec3(O.x, O.y.mul(flow ? spread.mul(0.5).add(0.62) : spread.mul(0.34).add(0.74)), 0);
  const flutter = sin(f.y.mul(0.8).add(F.w.mul(5)).add(seed.mul(50))).mul(vv).mul(0.012);
  o.assign(select(med, folded, select(is(PART.caudal), tail, o)));
  const loose = st(6).toVar(), swing = loose.y.mul(vv).mul(flow ? 1.15 : 0.55).toVar(), keep = swing.mul(swing).add(1).inverseSqrt().toVar(); o.assign(vec3(o.x.mul(keep), o.y.mul(keep), o.z.add(swing.mul(keep).mul(O.xy.length())))); // edges trail in a turn and swing past after it, as long as they were
  if (flow) { // the web ripples from front to back and out along the rays, and never quite stops; the tips come up or down after the body
    const r = vv.mul(O.xy.length()).mul(select(paired, 0, 1)).toVar();
    o.z.addAssign(sin(F.w.mul(9).add(v.mul(2.4)).sub(f.y.mul(0.5))).mul(r).mul(f.z.mul(0.07).add(0.05))); o.y.addAssign(loose.w.mul(r).mul(0.5));
  }
  o.z.addAssign(select(med, sin(F.w.mul(8).sub(f.y)).mul(vv).mul(f.z).mul(0.022), 0)); // small waves along the fins while it hangs still
  o.z.addAssign(flutter.add(sin(F.w.mul(7).add(f.y.mul(0.37))).mul(vv).mul(0.01)));

  // Paired fins: feather around their own length, then swing out.
  const beat = f.z.mul(float(1).sub(st(6).z.mul(side).mul(1.4)).clamp(0.15, 1.7)).toVar(), ph = f.y.add(side.mul(0.35)).sub(v.mul(0.9));
  const pec = is(PART.pectoral);
  const open = select(pec, mix(0.14, 1.15, f.w).add(sin(ph).mul(beat).mul(0.55)).add(loose.z.mul(side)), mix(0.1, 0.5, spread).add(sin(ph.mul(0.31)).mul(0.05))).add(vv.mul(0.12)).toVar();
  const feather = select(pec, cos(ph).mul(beat).mul(0.75).add(0.45), float(0.75)).mul(side).toVar();
  const droop = select(pec, float(sp.pectoral.droop), mix(0.25, 0.85, spread)).toVar();
  const y1 = O.y.mul(cos(feather)), z1 = O.y.mul(sin(feather));
  const x2 = along.mul(cos(droop)).add(y1.mul(sin(droop))), y2 = y1.mul(cos(droop)).sub(along.mul(sin(droop)));
  const pd = vec3(x2.mul(cos(open)).sub(z1.mul(sin(open)).mul(side)).negate(), y2, x2.mul(sin(open)).mul(side).add(z1.mul(cos(open))));
  const pn0 = vec3(0, sin(feather).negate(), cos(feather));
  const pn1 = vec3(pn0.y.mul(sin(droop)), pn0.y.mul(cos(droop)), pn0.z);
  const pn = vec3(pn1.x.mul(cos(open)).sub(pn1.z.mul(sin(open)).mul(side)).negate(), pn1.y, pn1.x.mul(sin(open)).mul(side).add(pn1.z.mul(cos(open))));
  o.assign(select(paired, pd, o)); n.assign(select(paired, pn, n));

  const at = select(paired, hinge.x, hinge.x.add(o.x));
  const k = spineOf(sp)(st)(at, select(paired, 0, lag));
  const lat = select(paired, hinge.z.add(o.z), o.z);
  const fw = select(paired, o.x, 0);
  const p = k.c.add(k.f.mul(fw)).add(k.r.mul(lat)).add(vec3(0, hinge.y.add(o.y).add(arch(st, at)), 0));
  return out(st, p, k.f.mul(n.x).add(k.r.mul(n.z)).add(vec3(0, n.y, 0)), k.f.negate());
};
