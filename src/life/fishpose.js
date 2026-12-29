// Vertex animation of a fish: a constant-length spine carries the travelling wave and the turn, fins hinge on it.
// State per fish: 0 pos,scale  1 quaternion  2 phase(beats),amplitude,bend,female  3 fin spread,pectoral phase,pectoral beat,pectoral open
//                 4 eye yaw,eye pitch,mouth,gill  5 mood,light,belly,seed
import { vec3, float, attribute, sin, cos, sign, abs, mix, smoothstep, max, exp, normalize, select } from 'three/tsl';
import { rot } from './rig.js';
import { PIVOT, PART } from './fishmesh.js';

const TAU = Math.PI * 2;
const spine = (st) => {
  const w = st(2).toVar();
  return (x, lag) => { // x is measured from the pivot, positive to the head. Returns centre and heading of the spine there.
    const s = float(PIVOT).sub(x).div(1.25).clamp(0, 1.15).toVar();
    const A = s.mul(s).mul(0.1625).sub(s.mul(0.0825)).add(0.02).mul(w.y).mul(1.25);
    const dA = s.mul(0.325).sub(0.0825).mul(w.y);
    const f = s.sub(w.x).mul(TAU).sub(lag).toVar();
    const xb = x.clamp(-1.3, 0.4);
    const slope = dA.mul(sin(f)).add(A.mul(TAU / 1.25).mul(cos(f))).negate().add(w.z.mul(xb)).toVar();
    const z = A.mul(sin(f)).add(w.z.mul(xb).mul(xb).mul(0.5));
    const inv = slope.mul(slope).add(1).inverseSqrt().toVar();
    const shrink = float(1).sub(w.z.mul(w.z).mul(xb).mul(xb).div(6)).max(0.5);
    return { c: vec3(x.mul(shrink), 0, z).toVar(), f: vec3(inv, 0, slope.mul(inv)).toVar(), r: vec3(slope.mul(inv).negate(), 0, inv).toVar() };
  };
};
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
    p.z.addAssign(sin(b.w.mul(40).add(st(3).y.mul(1.7)).add(aux.w)).mul(k).mul(0.02));
    p.x.addAssign(sin(b.w.mul(23).add(st(3).y.mul(2.3))).mul(k).mul(0.02));
  }
  const k = spine(st)(p.x, float(0));
  return out(st, k.c.add(k.r.mul(p.z)).add(vec3(0, p.y, 0)), k.f.mul(N.x).add(k.r.mul(N.z)).add(vec3(0, N.y, 0)), k.f.negate());
};

export const finPose = (sp) => (st) => {
  const O = attribute('position', 'vec3'), H = attribute('fbase', 'vec4'), F = attribute('faux', 'vec4');
  const w = st(2), f = st(3).toVar(), seed = st(5).w;
  const part = H.w, is = (k) => abs(part.sub(k)).lessThan(0.5);
  const v = F.y, side = F.z, along = O.x.negate().toVar();
  const spread = f.x.toVar();
  const vv = v.mul(v).toVar();
  const o = O.toVar(), n = vec3(0, 0, 1).toVar(), hinge = H.xyz.toVar();
  const fat = exp(float(PIVOT).sub(hinge.x).sub(0.38).div(0.17).pow2().negate()).mul(st(5).z.mul(0.09).add(w.w.mul(0.09)));
  hinge.y.mulAssign(select(hinge.y.lessThan(0), fat.add(1), 1));
  const lag = vv.mul(0.9).toVar();
  const paired = is(PART.pectoral).or(is(PART.pelvic));

  // Median fins fold back along the body when the fish is fast and stand up when it brakes or shows off.
  const fold = float(1).sub(spread).mul(0.75).mul(sign(O.y)).toVar();
  const med = is(PART.median).or(is(PART.anal));
  const cf = cos(fold), sf = sin(fold);
  const folded = vec3(O.x.mul(cf).sub(O.y.mul(sf)), O.x.mul(sf).add(O.y.mul(cf)), 0);
  const tail = vec3(O.x, O.y.mul(spread.mul(0.34).add(0.74)), 0);
  const flutter = sin(f.y.mul(0.8).add(F.w.mul(5)).add(seed.mul(50))).mul(vv).mul(0.012);
  o.assign(select(med, folded, select(is(PART.caudal), tail, o)));
  o.z.addAssign(flutter.add(sin(F.w.mul(7).add(f.y.mul(0.37))).mul(vv).mul(0.01)));

  // Paired fins: feather around their own length, then swing out.
  const beat = f.z, ph = f.y.add(side.mul(0.35)).sub(v.mul(0.9));
  const pec = is(PART.pectoral);
  const open = select(pec, mix(0.14, 1.15, f.w).add(sin(ph).mul(beat).mul(0.55)), mix(0.1, 0.5, spread).add(sin(ph.mul(0.31)).mul(0.05))).add(vv.mul(0.12)).toVar();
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
  const k = spine(st)(at, select(paired, 0, lag));
  const lat = select(paired, hinge.z.add(o.z), o.z);
  const fw = select(paired, o.x, 0);
  const p = k.c.add(k.f.mul(fw)).add(k.r.mul(lat)).add(vec3(0, hinge.y.add(o.y), 0));
  return out(st, p, k.f.mul(n.x).add(k.r.mul(n.z)).add(vec3(0, n.y, 0)), k.f.negate());
};
