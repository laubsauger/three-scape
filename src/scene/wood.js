// Horn wood: twisted, fluted, checked limbs that share one smooth-union body, plus roots, twigs and splinters.
import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uv, attribute, positionWorld, cameraViewMatrix, normalWorldGeometry, mix, smoothstep, abs, floor, step, normalize, color, cross, texture, max, dot, positionLocal, normalLocal, cameraPosition, cameraProjectionMatrix, screenSize, dFdx, dFdy, length } from 'three/tsl';
import { rng, noise3, tnoise, hash2 } from '../core/noise.js';
import { createNear, taper } from '../core/near.js';
import { tankMaterial, path } from '../core/material.js';
import { WATER_Y } from '../config.js';
import { stone } from './rocks.js';
import { SCAPE as SC } from '../scapes/index.js';
import { clamp01, sstep, vertexNormals, relief, levels, mergeParts, placeSplit, proxy, fb, ridge, bakeSurface, surfaceGradient, march, toEye, cellular, FILM, natural } from './meshkit.js';
import { sampleVolume } from '../core/medium.js';

const crease = (n) => 1 - Math.abs(n * 2 - 1);
const V = (a) => new Vector3(a[0], a[1], a[2]);

/** Resamples a control polyline [x,y,z,r] evenly, with a slight organic wander. */
function spine(pts, rings, seed, wander) {
  const n = pts.length - 1, curve = new CatmullRomCurve3(pts.map(V), false, 'centripetal');
  curve.arcLengthDivisions = 160;
  const out = [], len = curve.getLength();
  for (let i = 0; i <= rings; i++) {
    const t = curve.getUtoTmapping(i / rings), p = curve.getPoint(t), k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k;
    const r = pts[k][3] + (pts[k + 1][3] - pts[k][3]) * f, s = (i / rings) * len, e = wander * r * sstep(0, 0.12, i / rings);
    p.x += (noise3(s * 0.42 / (r + 0.2), seed, 1) - 0.5) * e; p.y += (noise3(s * 0.42 / (r + 0.2), seed, 2) - 0.5) * e; p.z += (noise3(s * 0.42 / (r + 0.2), seed, 3) - 0.5) * e;
    out.push({ p, r, s });
  }
  out.len = len;
  return out;
}

/**
 * o: { pts, seed, rings, segs, tip: 'splintered'|'taper'|'open', cap, gnarl, flare, knots:[{s, dir, r, hole}], others:[capsules], blend }
 */
function makeLimb(o) {
  const { seed, segs, gnarl = 1, knots = [], others = null, blend = 0.5 } = o;
  const near = others && createNear(others, (c, x, y, z) => field([c], x, y, z, 1e9), taper, blend * 1.7); // beyond that a neighbour no longer pulls
  const sp = spine(o.pts, o.rings, seed, o.wander ?? 0.5), R0 = o.pts[0][3], L = sp.len;
  // Extra rings close the ends: a torn dome at the start, a taper or splinters at the tip.
  const T = sp.map((q, i) => sp[Math.min(i + 1, sp.length - 1)].p.clone().sub(sp[Math.max(i - 1, 0)].p).normalize());
  const ringsList = [];
  if (o.cap) for (let i = 0; i < 9; i++) { const a = ((i + 0.02) / 9) * Math.PI * 0.5; ringsList.push({ p: sp[0].p.clone().addScaledVector(T[0], -Math.cos(a) * R0 * 0.8), r: R0 * Math.sin(a), s: -Math.cos(a) * R0 * 0.8, t: T[0], e: 1 - Math.sin(a) }); }
  sp.forEach((q, i) => {
    let r = q.r; const fromEnd = L - q.s;
    if (o.flare) r *= 1 + o.flare * Math.exp(-q.s / (R0 * 1.6));
    if (o.tip === 'taper') r *= Math.pow(clamp01(fromEnd / (q.r * 7 + 0.02)), 0.58) * 0.97 + 0.03;
    if (o.point) r *= Math.pow(clamp01(q.s / (R0 * 5)), 0.6) * 0.95 + 0.05;
    ringsList.push({ p: q.p, r, s: q.s, t: T[i], e: 0 });
  });
  if (o.tip === 'splintered') {
    const e = sp[sp.length - 1], t = T[T.length - 1];
    for (let i = 1; i <= 16; i++) ringsList.push({ p: e.p.clone(), r: e.r, s: L + 0.001 * i, t, e: 0, jag: i / 10 });
  }
  const nr = ringsList.length, nc = segs + 1, nv = nr * nc;
  const pos = new Float32Array(nv * 3), A = new Float32Array(nv * 4), B = new Float32Array(nv * 4), hide = new Uint8Array(nv), hole = new Float32Array(nv);
  const reps = Math.max(1, Math.round((6.283 * R0) / 0.95));
  const n1 = new Vector3(), b1 = new Vector3(), dir = new Vector3(), q = new Vector3();
  n1.set(0.3, 1, 0.2); n1.addScaledVector(ringsList[0].t, -n1.dot(ringsList[0].t)).normalize();
  const twist = (o.twist ?? 0.55) * (noise3(seed * 3.7) > 0.5 ? 1 : -1), kf = Math.max(0.35, R0), so = seed * 11.7;
  const kn = knots.map((k) => {
    let best = 0, bd = 1e9; ringsList.forEach((g, i) => { const d = g.p.distanceToSquared(k.at); if (d < bd) { bd = d; best = i; } });
    return { ...k, ring: best, s: ringsList[best].s };
  });
  // Frames first, so that knots know their angle.
  const frames = ringsList.map((g) => { n1.addScaledVector(g.t, -n1.dot(g.t)).normalize(); b1.crossVectors(g.t, n1); return [n1.clone(), b1.clone()]; });
  for (const k of kn) { const [a, b] = frames[k.ring]; dir.copy(k.at).sub(ringsList[k.ring].p); k.th = Math.atan2(dir.dot(b), dir.dot(a)); }
  for (let i = 0; i < nr; i++) {
    const g = ringsList[i], [fa, fb1] = frames[i], s = g.s, r = Math.max(g.r, 0.004);
    const fr = Math.min(1, r / kf), a2 = noise3(s * 0.12, seed, 5) * 9;
    for (let j = 0; j < nc; j++) {
      const th = (j / segs) * 6.283185307, v = i * nc + j;
      let tw = th + twist * s + 0.3 * noise3(s * 0.22, seed, 9) + 0.1 * noise3(s * 1.3, seed, th > 3.14 ? 6.28 - th : th), kd = 0;
      for (const k of kn) {
        let dt = th - k.th; dt = Math.atan2(Math.sin(dt), Math.cos(dt));
        const du = dt * r, dv = s - k.s, d2 = (du * du + dv * dv * 0.6) / (k.r * k.r), e = Math.exp(-d2 * 0.55);
        tw -= (e * du * 0.55) / Math.max(r, 0.2);
        const m = Math.sqrt(d2) + 0.25 * (noise3(du * 5 + 9, dv * 5, seed) - 0.5);
        kd += k.r * (0.42 * Math.exp(-((m - 1.05) ** 2) * 5) - (k.hole ?? 0.3) * sstep(0.95, 0.35, m));
      }
      const c = Math.cos(tw), n = Math.sin(tw);
      // Oval, lobed section that turns along the limb.
      let d = r * gnarl * (0.17 * Math.cos(2 * tw + a2) + 0.08 * Math.cos(3 * tw - a2 * 1.7 + 1) + 0.19 * (noise3(c * 0.9 + so, n * 0.9, s * 0.4 / kf) - 0.5));
      // Rounded strands with sharp valleys between them.
      const f1 = crease(noise3(c * 1.5 * kf ** 0.5 + so, n * 1.5 * kf ** 0.5 + 4, s * 0.3 / kf ** 0.5));
      const ws = 0.5 * noise3(c * 2 + so, n * 2, s * 0.9);
      const f2 = crease(noise3(c * 3.4 * Math.max(0.22, r) ** 0.7 + so + ws, n * 3.4 * Math.max(0.22, r) ** 0.7 + 8, s * 0.8));
      const f3 = crease(noise3(c * 11 * kf ** 0.8 + so, n * 11 * kf ** 0.8, s * 1.3 + f2 * 0.5));
      const big = Math.min(1, r / 0.3), calm = sstep(0.42, 0.72, noise3(c * 1.3 + so, n * 1.3 + 40, s * 0.6) * 0.75 + 0.25 * noise3(c * 3 + so, n * 3, s * 1.9));
      d -= gnarl * ((0.04 + 0.07 * calm) * r * f1 ** 12 + 0.055 * Math.min(r, 0.8) * f2 ** 14 * (0.35 + 0.65 * calm)) + 0.034 * Math.min(r, 0.7) * f3 ** 5 * (0.4 + 0.6 * calm);
      // Worm pits and lost pin knots.
      d -= big * 0.05 * sstep(0.79, 0.88, noise3(c * 5.5 * kf + so, n * 5.5 * kf + 60, s * 4.2));
      d += Math.min(r, 0.5) * (0.07 * (noise3(c * 5 * kf + so, n * 5 * kf, s * 2.6) - 0.5) + 0.035 * (noise3(c * 13 * kf + so, n * 13 * kf, s * 7) - 0.5));
      const open = sstep(0.5, 0.72, noise3(c * 1.3 + so, n * 1.3 + 3, s * 0.6 + 7));
      d -= open * big * 0.09 * Math.min(r, 0.7) * crease(noise3(c * 3.1 * kf ** 0.8 + so, n * 3.1 * kf ** 0.8 + 21, s * 0.5)) ** 14;
      // Plates of old surface wood that have split away along the grain and snapped across it.
      const pk = kf ** 0.6, fray = 0.09 * f3 + 0.05 * noise3(c * 9 * pk + so, n * 9 * pk, s * 9);
      d -= big * 0.045 * sstep(0.56, 0.6, noise3(c * 3.4 * pk + so, n * 3.4 * pk + 70, s * 0.75) + fray) + big * 0.028 * sstep(0.6, 0.64, noise3(c * 7 * pk + so, n * 7 * pk + 90, s * 1.5) + fray);
      // Rot pockets with a ragged lip.
      const rot = sstep(0.66, 0.74, noise3(c * 1.9 * kf + so + 31, n * 1.9 * kf, s * 0.75) + 0.05 * f3);
      d -= rot * 0.08 * Math.min(r, 0.8) * gnarl; d += kd;
      if (g.e) d = d * (1 - g.e * 0.6) + 0.35 * r * (noise3(c * 2 * g.r + so, n * 2 * g.r, 5) - 0.5);
      let rr = Math.max(0.12 * r, r + d), along = 0;
      if (g.jag) {
        // Splinters: long uneven fibres outside, a torn hollow core inside.
        const cell = noise3(c * 5 + so, n * 5, 1), fine = noise3(c * 17 + so, n * 17, 2);
        const len = 0.12 + 1.0 * Math.max(0, cell - 0.28) ** 1.4 + 0.35 * fine * cell, u = Math.min(1, g.jag);
        along = len * u - (g.jag > 1 ? (g.jag - 1) / 0.6 : 0) * (len + 0.25);
        rr *= g.jag > 1 ? 0.8 * (1 - ((g.jag - 1) / 0.6) * 0.98) : 1 - 0.18 * u * u - 0.25 * u * (1 - fine);
      }
      dir.copy(fa).multiplyScalar(Math.cos(th)).addScaledVector(fb1, Math.sin(th));
      q.copy(g.p).addScaledVector(g.t, along);
      let grow = 0;
      if (others) {
        // Smooth union with the neighbours: push the surface out to where the blended field is zero.
        for (let it = 0; it < 4; it++) {
          const rad = rr + grow, X = q.x + dir.x * rad, Y = q.y + dir.y * rad, Z = q.z + dir.z * rad, dO = field(near(X, Y, Z), X, Y, Z);
          if (it === 0 && dO < -0.22) { hide[v] = 1; break; }
          const h = Math.max(blend - Math.abs(grow - dO), 0) / blend, sm = Math.min(grow, dO) - h * h * blend * 0.25;
          if (sm > -0.002) break;
          grow = Math.min(grow - sm * 0.9, blend * 0.7);
        }
      }
      q.addScaledVector(dir, rr + grow);
      pos[v * 3] = Math.max(-11.96, Math.min(11.96, q.x)); pos[v * 3 + 1] = q.y; pos[v * 3 + 2] = Math.max(-4.46, Math.min(4.46, q.z));
      A[v * 4] = ((tw - th) * 0.159155 + j / segs) * reps; A[v * 4 + 1] = (s + along) / 2.1 + seed * 0.37; A[v * 4 + 3] = g.jag ? 1 : (o.pale ?? 0) + rot * 0.7 - (g.jag ? 0 : o.damp ? o.damp(q) : 0); hole[v] = clamp01(-kd / 0.12);
      B[v * 4] = g.t.x; B[v * 4 + 1] = g.t.y; B[v * 4 + 2] = g.t.z; B[v * 4 + 3] = Math.min(1, r);
    }
  }
  const idx = [];
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
    if (hide[a] && hide[b] && hide[c] && hide[d]) continue;
    idx.push(a, b, d, a, d, c);
  }
  const ix = Uint32Array.from(idx), nrm = vertexNormals(pos, ix);
  const seam = (arr, w) => { for (let i = 0; i < nr; i++) for (let k = 0; k < w; k++) { const a = i * nc * w + k, b = a + segs * w, m = (arr[a] + arr[b]) / (w === 3 ? 1 : 2); arr[a] = arr[b] = m; } };
  seam(nrm, 3);
  for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; }
  const cv = relief(pos, nrm, ix, segs > 40 ? 8 : 2); seam(cv, 1);
  for (let i = 0; i < nv; i++) A[i * 4 + 2] = cv[i] / (0.02 + 0.035 * B[i * 4 + 3]) - 2.2 * hole[i];
  const aU = surfaceGradient(pos, ix, A, 0), lim = 1.7 / 0.95; // a fold of the mesh must not throw the relief about
  for (let i = 0; i < nv; i++) { const l = Math.hypot(aU[i * 4], aU[i * 4 + 1], aU[i * 4 + 2]), k = l > lim ? lim / l : 1; for (let c = 0; c < 3; c++) aU[i * 4 + c] *= k; }
  for (let i = 0; i < nr; i++) for (let c = 0; c < 3; c++) { const a = i * nc * 4 + c, b = a + segs * 4; aU[a] = aU[b] = (aU[a] + aU[b]) / 2; }
  return levels({ pos, nrm, idx: ix, attrs: { aW: A, aT: B, aU }, spine: sp }, R0, o.buried);
}
const capsules = (pts) => pts.slice(1).map((b, i) => [pts[i], b]);
function field(caps, x, y, z, d = 9) {
  for (const [a, b] of caps) {
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
    const t = clamp01(((x - a[0]) * ax + (y - a[1]) * ay + (z - a[2]) * az) / (ax * ax + ay * ay + az * az));
    d = Math.min(d, Math.sqrt((x - a[0] - ax * t) ** 2 + (y - a[1] - ay * t) ** 2 + (z - a[2] - az * t) ** 2) - (a[3] + (b[3] - a[3]) * t) * 0.93);
  }
  return d;
}

/** Drying checks: separate thin cracks that open in the middle and close at both ends. Returns depth 0..1. */
const checks = (p, nu, nv, len, width, keep) => {
  const per = vec2(nu, nv), q = p.mul(per).toVar(), i = floor(q).toVar(), sum = float(0).toVar();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const c = i.add(vec2(x, y)).add(per).mod(per).toVar(), h = hash2(c.add(nu)).toVar(), k = hash2(c.add(nu + 51.3)).toVar();
    const d = q.sub(i.add(vec2(x, y)).add(h)).toVar(), t = d.y.div(k.x.mul(0.7).add(0.3).mul(len)).toVar();
    const wob = tnoise(p.mul(vec2(7, 24)), vec2(7, 24)).sub(0.5).mul(0.3).add(tnoise(p.mul(vec2(11, 90)), vec2(11, 90)).sub(0.5).mul(0.09));
    const w = t.mul(t).oneMinus().max(0).sqrt().mul(width).mul(k.y.mul(0.8).add(0.3)).toVar();
    sum.assign(max(sum, smoothstep(w, w.mul(0.25), abs(d.x.add(wob))).mul(smoothstep(0.0, 0.02, w.sub(0.012))).mul(step(k.y, keep))));
  }
  return sum;
};

const FURROW = 0.075; // depth of the bark tile, world units

function woodMaterial(renderer, feet) {
  // u runs across the grain, v along it: 9.5 by 21 cm. Long furrows that braid and part, plates between them split across,
  // fibre on the plates, drying checks, and lichen discs for the dry side.
  // What the hand feels: short broken fibres, pits, flakes and hairline cracks along and across, 0.02 to 0.1 units wide and hardly longer.
  const fine = Fn(() => {
    const p = uv(), w = p.add(vec2(fb(p.mul(vec2(6, 13)), vec2(6, 13), 3).sub(0.5).mul(0.065), fb(p.mul(vec2(7, 15)).add(2.3), vec2(7, 15), 3).sub(0.5).mul(0.05))).toVar();
    const flake = cellular(w.mul(vec2(12, 15)).add(0.6), vec2(12, 15)).toVar(), pit = cellular(w.mul(vec2(25, 41)).add(0.2), vec2(25, 41)).toVar(), dot2 = cellular(w.mul(vec2(47, 90)), vec2(47, 90)).toVar();
    const strand = (u, v, o) => ridge(tnoise(w.mul(vec2(u, v)).add(o), vec2(u, v)));
    const split = max(checks(p, 15, 11, 0.8, 0.07, 0.55), max(checks(p.add(0.41).fract(), 31, 23, 0.8, 0.09, 0.4).mul(0.7), checks(p.yx.add(0.17).fract(), 29, 8, 0.55, 0.06, 0.35).mul(0.8)));
    return float(0.6).add(flake.z.sub(0.5).mul(0.26)).sub(smoothstep(0.09, 0.02, flake.y.sub(flake.x)).mul(step(0.35, flake.z)).mul(0.3))
      .sub(strand(28, 19, 0.3).pow(3).mul(0.26)).sub(strand(61, 37, 0.8).pow(3).mul(0.2)).add(tnoise(w.mul(vec2(120, 60)), vec2(120, 60)).sub(0.5).mul(0.16))
      .sub(smoothstep(0.34, 0.12, pit.x).mul(step(0.74, pit.z)).mul(0.42)).sub(smoothstep(0.36, 0.15, dot2.x).mul(step(0.7, dot2.z)).mul(0.26)).sub(split.mul(0.34)).clamp(0, 1);
  })();
  const bark = bakeSurface(renderer, [1024, 2048], Fn(() => {
    const p = uv(), w = p.add(vec2(fb(p.mul(vec2(3, 5)), vec2(3, 5), 2).sub(0.5).mul(0.2), fb(p.mul(vec2(5, 5)).add(3.1), vec2(5, 5), 2).sub(0.5).mul(0.06))).toVar();
    const patch = smoothstep(0.36, 0.6, fb(p.mul(vec2(3, 4)).add(1.7), vec2(3, 4), 3)).toVar();
    const vale = (u, v, o) => abs(tnoise(w.mul(vec2(u, v)).add(o), vec2(u, v)).mul(2).sub(1)); // 0 along the winding middle of a furrow
    const d1 = vale(7, 4, 0.2).toVar(), d2 = vale(15, 9, 0.7).toVar(), pl = cellular(w.mul(vec2(5, 11)).add(0.3), vec2(5, 11)).toVar();
    const g1 = smoothstep(0.3, 0.02, d1).toVar(), g2 = smoothstep(0.26, 0.02, d2).mul(patch.mul(0.65).add(0.35)).toVar();
    const snap = smoothstep(0.1, 0.02, pl.y.sub(pl.x)).mul(step(0.45, pl.z)).mul(patch).toVar();
    const strands = ridge(tnoise(w.mul(vec2(31, 9)), vec2(31, 9))), fibre = tnoise(w.mul(vec2(110, 13)), vec2(110, 13)), hair = tnoise(w.mul(vec2(230, 40)), vec2(230, 40));
    const chk = max(checks(p, 7, 3, 0.75, 0.075, 0.6), checks(p.add(0.37).fract(), 19, 9, 0.85, 0.09, 0.45).mul(0.7)).toVar();
    const h = float(0.74).add(smoothstep(0.1, 0.8, d1).mul(0.14)).add(pl.z.sub(0.5).mul(0.12)).sub(g1.mul(0.52)).sub(g2.mul(0.26)).sub(snap.mul(0.2)).sub(chk.mul(0.3))
      .sub(strands.pow(5).mul(0.1)).add(fibre.sub(0.5).mul(0.13)).add(hair.sub(0.5).mul(0.07)).clamp(0, 1);
    const warp = vec2(fb(p.mul(vec2(20, 44)), vec2(20, 44), 3), fb(p.mul(vec2(20, 44)).add(5), vec2(20, 44), 3)).sub(0.5);
    const L = cellular(p.mul(vec2(6, 13)).add(warp.mul(0.3)), vec2(6, 13)).toVar(), R = L.z.mul(0.3).add(0.08);
    const disc = smoothstep(R, R.sub(0.07), L.x).mul(step(0.6, L.z)).mul(smoothstep(0, 0.7, L.x.div(R)).mul(0.25).add(0.75));
    return vec4(h, fb(w.mul(vec2(9, 8)), vec2(9, 8), 6, 0.62), disc, max(chk, max(g1.mul(0.85), snap.mul(0.6))));
  })(), { w: 0.95, h: 2.1, relief: FURROW, name: 'bark', fine });
  const a = attribute('aW', 'vec4'), t = attribute('aT', 'vec4');
  const N = normalize(normalWorldGeometry), Tn = normalize(t.xyz.sub(N.mul(dot(t.xyz, N)))), Un = cross(Tn, N);
  const px = max(length(dFdx(positionWorld)), length(dFdy(positionWorld))), stout = smoothstep(0.03, 0.45, t.w).toVar(); // twigs carry little relief
  const kB = SC.bark ?? 1, aF = a.xy.mul(vec2(kB, 1)).toVar(), gx = dFdx(aF).toVar(), gy = dFdy(aF).toVar(), eN = dot(toEye, N).toVar(), eF = toEye.sub(N.mul(eN)), eT = vec2(dot(eF, attribute('aU', 'vec4').xyz), dot(eF, Tn).div(2.1)).mul(vec2(kB, 1)); // smooth across triangles, or the grain would break at every edge
  const hit = march(aF, vec3(eT, eN.max(0)), stout.mul(FURROW / kB ** 0.5 * (1 - (SC.soft ?? 0) * 0.7)), mix(float(8), 18, smoothstep(0.005, 0.0015, px)), smoothstep(0.011, 0.004, px).mul(stout).mul(path.mirrorOn.oneMinus()), (p) => bark.a.sample(p).grad(gx, gy).w, 0.34).toVar();
  const P = aF.add(hit.xy).toVar(), k2 = vec2(3, 2);
  const s1 = bark.a.sample(P).grad(gx, gy).toVar(), n1 = bark.b.sample(P).grad(gx, gy).toVar(), s2 = bark.a.sample(P.mul(k2).add(0.4)).grad(gx.mul(k2), gy.mul(k2)).toVar(), n2 = bark.b.sample(P.mul(k2).add(0.4)).grad(gx.mul(k2), gy.mul(k2)).toVar();
  // The slope of the fine relief, taken over about a pixel, so it stays crisp from afar and does not sparkle.
  const reach = px.mul(0.8).clamp(0.0025, 0.03).toVar(), crisp = (o) => bark.b.sample(P.add(o)).grad(gx.mul(0.6), gy.mul(0.6)).w, f0 = crisp(vec2(0)).toVar(), fineAt = crisp;
  const away = smoothstep(0.008, 0.028, px).toVar(); // from afar the coarsest of it has to carry the picture
  const slope = vec2(f0.sub(fineAt(vec2(reach.div(0.95), 0))), f0.sub(fineAt(vec2(0, reach.div(2.1))))).mul(natural).mul(stout.mul(0.6).add(0.4)).mul(away.mul(0.03).add(0.021)).div(reach).clamp(-1.3, 1.3).toVar(), low = f0.oneMinus().sub(0.42).mul(away.mul(1.3).add(1)).clamp(-0.6, 0.7).toVar(); // low: down in a pit or crack
  // Slow, isotropic patches for stains and films, and a fuzz-sized texture, borrowed from the stone tiles.
  const pw = positionWorld, iso = vec2(pw.x.add(pw.z.mul(0.7)), pw.y.sub(pw.z.mul(0.5)));
  const blot = stone.face.sample(iso.mul(0.085)).toVar(), blot2 = stone.face.sample(iso.mul(0.27).add(0.4)).toVar(), fuzz = stone.face.sample(iso.mul(0.9).add(0.2)).wxy.toVar(); // no tile of its own: samplers are short
  const h = s1.w.mul(0.65).add(s2.w.mul(0.35)).toVar(), cav = a.z.clamp(-1.6, 1.6).toVar(), torn = a.w.max(0), damp = a.w.negate().max(0).toVar();
  const crack = max(n1.z, n2.z.mul(0.45)).toVar(), open = s1.z.mul(s2.z.mul(0.4).add(0.6)).toVar();
  // The grain comes and goes: strong in some stretches, nearly worn away in others, and never one width for long.
  const run = smoothstep(0.38, 0.62, blot2.x.mul(0.55).add(blot.x.mul(0.3)).add(s2.x.mul(0.15))).mul(smoothstep(0.25, 0.7, s1.x).mul(0.5).add(0.5)).toVar(), grain = mix(1, run.mul(0.85).add(0.15), natural).toVar();
  const y = pw.y.sub(WATER_Y), rag = s1.x.sub(0.5).mul(0.4).add(blot.x.sub(0.5).mul(1.1));
  const dry = smoothstep(0.35, 1.15, y.add(rag)).toVar(), film = smoothstep(0.0, 0.05, y).mul(dry.oneMinus()).toVar(), wet = dry.oneMinus().toVar();
  const fibre = smoothstep(0.42, 0.8, h).toVar(), tone = blot2.x.mul(0.6).add(blot.x.mul(0.4)).toVar();
  const up = N.y;
  // Growth softens the grain under it.
  const moss = smoothstep(0.25, 0.85, up).mul(smoothstep(0.47, 0.6, blot2.x.mul(0.6).add(blot.x.mul(0.4)).add(damp.mul(0.12)))).toVar();
  const algae = smoothstep(0.2, 0.85, up).mul(smoothstep(0.46, 0.62, tone.add(fuzz.x.sub(0.5).mul(0.35)))).mul(wet).toVar();
  const lichen = s1.y.mul(smoothstep(0.54, 0.64, blot.x.add(blot2.x.sub(0.5).mul(0.8)))).mul(dry).mul(damp.oneMinus()).mul(smoothstep(-0.5, 0.1, up)).toVar();
  const cover = max(algae.mul(0.7), max(moss.mul(dry).mul(0.7), smoothstep(0.1, 0.5, lichen))).toVar();
  const keep = cover.oneMinus();
  const nT = n1.xy.sub(0.5).mul(2 * (1 - (SC.soft ?? 0) * 0.6)).mul(stout.mul(0.8).add(0.2)).mul(grain.mul(natural.mul(0.25).add(1))).add(n2.xy.sub(0.5).mul(0.9)).mul(keep.mul(0.6).add(0.4));
  const fz = fuzz.yx.sub(0.5).mul(cover).mul(1.6);
  const normal = normalize(N.add(Un.mul(nT.x.sub(fz.x).add(slope.x))).add(Tn.mul(nT.y.sub(fz.y).add(slope.y))));

  // Wet umber heartwood below; silver-tan and bleached above, warmer where the weather has not reached.
  let below = mix(color(0x2e2219), color(0x5c4836), fibre.mul(mix(0.65, 0.3, natural)).add(smoothstep(0.3, 0.7, tone).mul(0.35)));
  below = mix(below, color(0x66523c), smoothstep(0.56, 0.68, blot2.x).mul(0.35));
  let above = mix(color(0x635847), color(0x91846d), fibre.mul(0.4).add(smoothstep(0.32, 0.68, tone).mul(0.6)));
  above = mix(above, color(0x5c4e3e), smoothstep(0.5, 0.66, blot.x).mul(0.55));
  // Sun and rain take the brown out first: silver-grey, streaked along the grain, on about a third of the dry wood.
  const silver = smoothstep(0.49, 0.58, blot.x.mul(0.45).add(blot2.x.mul(0.35)).add(s1.x.mul(0.2)).add(up.mul(0.035)).add(fibre.sub(0.5).mul(0.05))).toVar();
  above = mix(above, mix(color(0x55565a), color(0xa3a4a2), fibre.mul(0.6).add(s2.x.mul(0.4))), silver.mul(0.85));
  above = mix(above, color(0x3a3026), damp.mul(0.75));
  above = above.mul(smoothstep(-0.75, 0.25, up.add(blot2.x.sub(0.5).mul(0.9))).mul(0.6).add(0.4)); // the underside stays damp and dark
  // No algae and no snails on the shaded side: a pale biofilm covers the bare wood there and lets the furrows stand out.
  below = mix(below, below.mul(1.9).add(color(0x2c2a22)), smoothstep(0.25, -0.45, up.add(blot2.x.sub(0.5).mul(0.7))).mul(natural.mul(-0.8).add(1)));
  below = below.mul(mix(vec3(1), vec3(0.46, 0.4, 0.34), natural)); // soaked through
  let c = mix(below, above, dry);
  c = c.mul(mix(fibre.mul(0.6).add(0.56), fibre.mul(0.42).add(0.66), natural)).mul(s2.x.sub(0.5).mul(0.35).add(1));
  c = mix(c, c.mul(vec3(0.2, 0.175, 0.15)), smoothstep(0.15, 1.15, cav.negate()).mul(mix(0.65, 0.4, natural)));
  c = mix(c, c.mul(1.6), smoothstep(0.3, 1.4, cav).mul(0.6));
  c = mix(c, mix(color(0x6b5236), color(0x9a855f), h).mul(mix(0.5, 1, dry)), torn.mul(smoothstep(-0.6, 0.3, cav)).mul(0.5));
  // Furrows are dark in the colour as well, or the shaded side of a trunk would show no bark at all.
  // Only a little, though: the relief and its shadows draw the grain. Drawn in the colour it looks like ink.
  const split = smoothstep(0.5, 0.95, crack).mul(smoothstep(0.5, 0.62, blot2.x.add(s1.x.sub(0.5).mul(0.5)))).toVar(); // few, here and there
  const inked = open.mul(1.05).add(0.1).mul(crack.mul(-0.8).mul(keep.mul(0.6).add(0.4)).add(1));
  const drawn = mix(inked, mix(0.92, smoothstep(0, 0.9, open).mul(0.4).add(0.62), grain).mul(split.mul(-0.5).add(1)), natural);
  c = c.mul(SC.soft ? mix(drawn, float(0.86), SC.soft) : drawn); // soft: a smooth-barked tree, blotched instead of furrowed
  // Submerged: silt in the lows, short green-brown algae fuzz on top, pale biofilm in thin patches.
  c = mix(c, color(0x453a29).mul(0.65), smoothstep(0.3, 0.9, up).mul(smoothstep(0.72, 0.45, h)).mul(wet).mul(0.55));
  c = mix(c, mix(color(0x181b0e), color(0x454a24), smoothstep(0.35, 0.85, fuzz.x)), algae.mul(0.7));
  c = mix(c, color(0x9a9684).mul(0.62), smoothstep(0.57, 0.68, blot2.x.sub(blot.x).add(0.5)).mul(smoothstep(0.4, 0.75, fuzz.x)).mul(wet).mul(natural.mul(-0.8).add(1)).mul(0.16));
  // Algae and dust: on what faces up, in the grooves, and wherever plants stand close by. What grows near tints the light, so the
  // light volume tells where that is.
  const v = sampleVolume(pw.add(N.mul(0.25))).toVar(), green = smoothstep(1.03, 1.3, v.g.div(v.r.add(1e-4))).mul(wet).toVar();
  const film2 = smoothstep(0.25, 0.75, smoothstep(-0.2, 0.9, up).mul(0.55).add(h.oneMinus().sub(0.35).mul(0.5)).add(green.mul(0.35)).add(tone.sub(0.5).mul(1.1)).add(fuzz.x.sub(0.5).mul(0.3))).mul(mix(0.7, 0.25, dry)).mul(natural).toVar();
  c = mix(c, FILM.mul(fuzz.x.mul(0.6).add(0.3)).mul(fibre.mul(0.35).add(0.65)), film2.mul(low.mul(natural).mul(1.5).add(0.85)).clamp(0, 0.85)); // thin: it lies in the pits and is worn off the raised fibres
  c = c.mul(low.mul(natural).mul(away.mul(-0.35).sub(0.4)).add(1));
  // Where moss and roots grip the bark it is dark and frayed.
  c = c.mul(smoothstep(0.42, 0.62, green.mul(0.45).add(smoothstep(0.55, 0.1, v.a).mul(0.35)).add(fuzz.x.sub(0.5).mul(0.55))).mul(natural).mul(-0.5).add(1));

  // Dry: moss stain on top faces, crusty lichen discs.
  c = mix(c, mix(color(0x262b13), color(0x565d2b), smoothstep(0.35, 0.85, fuzz.x)), moss.mul(dry).mul(0.6));
  c = mix(c, mix(color(0x565f4d), color(0x7f8973), smoothstep(0.45, 0.95, lichen)).mul(fuzz.x.mul(0.5).add(0.62)), smoothstep(0.1, 0.5, lichen).mul(0.7));
  const foot = feet(c, pw, iso, h, blot2.x, fuzz.x, up, float(1)).toVar(); c = foot.xyz;
  // Splash line.
  const rim = y.add(rag.mul(0.6));
  c = mix(c, c.mul(0.22).add(vec3(0.004, 0.0035, 0.002)), smoothstep(-0.16, 0.03, rim).mul(smoothstep(0.62, 0.22, rim)).mul(0.9));
  const ao = smoothstep(-1.4, 0.3, cav).mul(0.72).add(0.28).mul(open.mul(0.45).add(0.55)).mul(low.max(0).mul(natural).mul(-0.8).add(1).max(0.45));
  // Half a pixel fatter at any distance: invisible on a trunk, but the finest twigs stay lines instead of rows of dots.
  const halfPixel = cameraPosition.sub(positionLocal).length().div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).min(0.03);
  // Capillary water: whole at the waterline, torn into patches higher up, and it leaves cracks and moss open.
  const soak = film.mul(smoothstep(0.34, 0.56, smoothstep(0.8, 0.05, y).add(blot2.x.sub(0.5).mul(0.7)).add(s1.x.sub(0.5).mul(0.35)))).mul(cover.oneMinus()).mul(crack.oneMinus()).toVar();
  if (SC.flood) c = mix(c, c.mul(vec3(0.3, 0.27, 0.235)), smoothstep(0.12, -0.12, y.add(rag.mul(0.7)).sub(SC.flood)).mul(dry).mul(0.9)); // the season's high water left the bark dark up to here
  c = c.mul(vec3(...(SC.woodTint ?? [1, 1, 1])));
  c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.8).mul(1.04), dry.mul(damp.oneMinus()).mul(natural)); // paler and dry above
  const slick = wet.mul(natural).mul(film2.mul(-0.5).add(1)).mul(smoothstep(0.2, 0.6, h)).toVar(); // a thin wet film: broad soft light on the raised grain
  if (SC.tall) c = c.mul(smoothstep(20, 13, pw.y).mul(0.985).add(0.015)); // trunks that go on into the dark above the tank
  const m = tankMaterial({
    name: 'wood', solid: true, position: positionLocal.add(normalLocal.mul(halfPixel.mul(1.1))), color: c.max(0.003), normal, ao,
    roughness: mix(mix(mix(float(0.9).sub(fibre.mul(0.24)), 0.56, slick), 0.42, soak).add(low.mul(natural).mul(0.55)).clamp(0.25, 1), 0.92, foot.w), specular: mix(mix(mix(float(0.3), 0.36, slick), 0.45, dry), 0.8, soak),
    clearcoat: soak.mul(smoothstep(0.3, 0.55, h)).mul(1 - (SC.soft ?? 0) * 0.85), clearcoatRoughness: float(0.14).add(h.oneMinus().mul(0.2)),
  });
  m.clearcoatNormalNode = normalize(cameraViewMatrix.transformDirection(normalize(mix(N, normal, 0.5))));
  return m;
}

export function buildWood(world) {
  const { layout, ground } = world, r = rng(layout.seed * 53 + 11), parts = [], cm4 = (p) => p.map((v) => v / 10);
  const limbs = layout.wood.map((w, i) => ({ ...w, i, pts: w.pts.map(cm4) })), by = Object.fromEntries(limbs.map((w) => [w.id, w]));
  // The two gripping roots of the crown keep going, into the ground.
  for (const id of ['W2f', 'W2g']) if (by[id]) { const e = by[id].pts.at(-1); by[id].pts.push([e[0] - 0.05, e[1] - 0.55, e[2] + 0.12, 0.09]); }
  if (by.W4) { const e = by.W4.pts.at(-1); by.W4.pts.push([e[0] - 0.05, e[1] - 0.35, e[2] + 0.12, 0.1]); }
  // The tallest crown tip stops short of the picture edge.
  if (by.W2b) { by.W2b.pts.at(-1)[1] -= 0.8; by.W2b.pts.at(-2)[1] -= 0.3; }
  const crownTop = (q) => { if (q.y > 13.2) q.y = 13.2 + (q.y - 13.2) * 0.3; };
  // Crown limbs start deep inside the trunk; an open end at the surface reads as a mouth.
  for (const w of limbs) if (/^W2/.test(w.id)) { const [a, b] = w.pts, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); w.pts.unshift([0, 1, 2].map((i) => a[i] - ((b[i] - a[i]) / l) * 0.75).concat(a[3] * 0.8)); }
  const main = limbs.filter((w) => w.id !== 'W5' && !w.solo);
  const damp = (q) => (q.y > WATER_Y && ground.isLand(q.x, q.z) ? 1 - sstep(0.05, 0.75, q.y - ground.land(q.x, q.z)) : 0);
  const N2 = !!layout.openFloor, knot = cm4(layout.spots.knot), out = {};
  for (const w of limbs) {
    const R = w.pts[0][3], trunk = w.id === 'W1', L = w.pts.slice(1).reduce((a, b, i) => a + Math.hypot(b[0] - w.pts[i][0], b[1] - w.pts[i][1], b[2] - w.pts[i][2]), 0);
    const others = main.includes(w) ? main.filter((m) => m !== w).flatMap((m) => capsules(m.pts)) : null;
    const knots = w.coarse ? [] : N2 ? [{ at: V(w.pts[Math.min(1, w.pts.length - 1)]).add(new Vector3(0.1, 0.1, 0.5)), r: Math.max(0.1, R * 0.4), hole: 0.4 }] : trunk ? [
      { at: new Vector3(knot[0], knot[1], knot[2] + 0.3), r: 0.36, hole: 1.5 }, { at: new Vector3(-4.6, 7.6, -0.2), r: 0.42, hole: 0.35 },
      { at: new Vector3(3.6, 3.4, 1.4), r: 0.24, hole: 0.5 }, { at: new Vector3(-1.6, 6.5, 0.4), r: 0.3, hole: 0.1 },
      { at: new Vector3(2.6, 4.2, 1.2), r: 0.15, hole: 0.7 }, { at: new Vector3(4.5, 2.6, 1.7), r: 0.17, hole: -0.5 }, { at: new Vector3(4.2, 2.9, 0.6), r: 0.13, hole: 0.8 }, { at: new Vector3(0.2, 5.2, 0.8), r: 0.18, hole: 0.4 },
    ] : [{ at: V(w.pts[Math.min(1, w.pts.length - 1)]).add(new Vector3(0.1, 0.1, 0.5)), r: Math.max(0.12, R * 0.4), hole: 0.3 }];
    const part = makeLimb({ buried: world.buried,
      pts: w.pts, seed: layout.seed + w.i * 3 + 1, rings: Math.round(w.coarse ? L / 0.4 : w.thin ? L / 0.09 : trunk ? L / 0.046 : L / 0.06), segs: w.coarse || w.thin ? 16 : trunk ? 164 : Math.round(24 + R * 84),
      tip: w.tip === 'splintered' ? 'splintered' : w.tip === 'open' ? 'open' : 'taper', cap: trunk || w.id === 'W5', gnarl: w.gnarl ?? (trunk ? 1 : 1.15), wander: w.wander ?? (trunk ? 0.5 : 0.8), flare: trunk || w.coarse || w.id === 'W5' ? 0 : 0.45,
      twist: trunk ? 0.13 : 0.32, knots, others, damp, blend: trunk ? 0.5 : 0.42,
    });
    out[w.id] = part; parts.push(part);
    if (w.coarse) continue;
    world.hard.push({ id: w.id, kind: 'wood', mesh: proxy(part) });
    for (const q of part.spine) if (Math.round(q.s / 0.05) % 3 === 0) world.occ.splat(q.p.x, q.p.y, q.p.z, Math.max(0.1, q.r * 0.85), q.r > 0.3 ? 1.6 : 0.7, [0.1, 0.062, 0.036]);
  }

  // ---- secondary growth: snapped twigs on the crown and limb, rootlets, far stems ----
  const v = new Vector3(), side = new Vector3();
  const twig = (p, d, len, r0, o = {}) => {
    const n = Math.max(4, Math.round(len / (o.step ?? 0.16))), pts = [[p.x, p.y, p.z, r0]], q = p.clone(), dir = d.clone().normalize();
    for (let i = 1; i <= n; i++) {
      const kink = (o.kink ?? 0.45);
      dir.x += (r() - 0.5) * kink * 2; dir.y += (r() - 0.5) * kink * 2 + (o.lift ?? 0) / n; dir.z += (r() - 0.5) * kink * 2; dir.normalize();
      q.addScaledVector(dir, len / n);
      if (o.stay) o.stay(q);
      pts.push([q.x, q.y, q.z, r0 * (1 - 0.92 * (i / n) ** 0.9)]);
      if ((o.depth ?? 0) > 0 && i > 1 && i < n && r() < (o.fork ?? 0.3)) {
        side.set(r() - 0.5, r() - 0.4, r() - 0.5).addScaledVector(dir, 0.7);
        twig(q.clone(), side, len * (0.3 + r() * 0.35), pts[i][3] * 0.75, { ...o, depth: o.depth - 1 });
      }
    }
    parts.push(makeLimb({ buried: world.buried, pts, seed: 200 + parts.length * 1.37, rings: n * 3, segs: Math.max(5, Math.min(12, Math.round(4 + r0 * 50))), tip: 'taper', damp, wander: 0.6, gnarl: 0.8, twist: 1.2, flare: o.flare ?? 0.3, point: o.point, pale: o.pale }));
  };
  const from = (id, u, jitter = 0.6) => { const s = out[id].spine, k = Math.min(s.length - 2, Math.floor(u * s.length)); v.copy(s[k + 1].p).sub(s[k].p).normalize(); v.x += (r() - 0.5) * 2 * jitter; v.y += (r() - 0.3) * 2 * jitter; v.z += (r() - 0.5) * 2 * jitter; return [s[k].p.clone(), v.clone().normalize(), s[k].r]; };
  const has = (id) => !N2 && out[id];
  layout.twigs?.({ twig, from, out, r, v, ground, world, Vector3 });
  for (const id of ['W2a', 'W2b', 'W2c', 'W2d', 'W2e'].filter(has)) for (let i = 0; i < 5; i++) {
    const [p, d, R] = from(id, 0.3 + 0.62 * r(), 0.75);
    twig(p, d, 0.7 + r() * 1.3, Math.min(R * 0.55, 0.13), { depth: 2, fork: 0.28, kink: 0.36, lift: 0.4, stay: crownTop });
  }
  if (has('W3')) for (let i = 0; i < 9; i++) { const [p, d, R] = from('W3', 0.42 + 0.56 * r(), 0.8); twig(p, d, 0.8 + r() * 1.5, Math.min(R * 0.5, 0.11), { depth: 2, fork: 0.26, kink: 0.3, lift: 0.8 }); }
  if (has('W5')) for (let i = 0; i < 6; i++) { const [p, d, R] = from('W5', 0.3 + 0.66 * r(), 0.7); if (p.y < WATER_Y - 0.6) twig(p, d, 0.5 + r() * 0.8, Math.min(R * 0.5, 0.09), { depth: 1, kink: 0.34 }); }
  // Snags on the trunk itself.
  if (has('W1')) for (const [u, up] of [[0.3, 1], [0.44, 1], [0.63, 0.4], [0.74, 1], [0.83, 0.2]]) { const [p, d, R] = from('W1', u, 0.4); d.y += up; d.z += (r() - 0.3) * 1.2; d.normalize(); twig(p.addScaledVector(d, R * 0.45), d, 0.7 + r() * 0.6, 0.05 + r() * 0.035, { depth: 1, kink: 0.3 }); }
  // Fine crown roots that crawl over the bank.
  if (has('W1')) for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, p = new Vector3(-8.9 + Math.cos(a) * 0.9, 8.7 + r() * 0.8, -2.9 + Math.sin(a) * 0.9);
    twig(p, v.set(Math.cos(a), -0.35, Math.sin(a) * 1.1).clone(), 1.8 + r() * 1.8, 0.07 + r() * 0.09, {
      depth: 1, fork: 0.22, kink: 0.34, lift: -0.7, stay: (q) => { q.x = Math.max(-11.8, q.x); q.z = Math.max(-4.35, Math.min(4.3, q.z)); if (ground.isLand(q.x, q.z)) q.y = Math.max(q.y, ground.land(q.x, q.z) - 0.02); },
    });
  }
  // One old root lies slantwise over the crown's front.
  if (has('W1')) parts.push(makeLimb({ buried: world.buried, pts: [[-8.75, 9.9, -1.9, 0.17], [-8.3, 9.25, -1.42, 0.19], [-7.75, 8.6, -1.32, 0.16], [-7.55, 7.8, -1.45, 0.12], [-7.2, 7.0, -1.2, 0.06]], seed: 311, rings: 60, segs: 18, tip: 'taper', damp, wander: 0.9, gnarl: 1.1, twist: 0.6, flare: 0.3 }));
  // W7: roots reaching from the land edge down into the water.
  const edge = [[-3.7, -3.6], [-4.2, -2.7], [-5.0, -1.9], [-5.9, -0.35], [-7.0, 0.15], [-7.7, 0.45], [-8.4, 1.0], [-9.2, 1.75], [-10.0, 2.15]];
  for (let i = 0; i < (N2 ? 0 : 16); i++) {
    const [x, z] = edge[(r() * edge.length) | 0], p = new Vector3(x + (r() - 0.5) * 0.6, 6.25 + r() * 0.35, z - 0.45);
    twig(p, v.set(0.2 + (r() - 0.5) * 0.5, -0.15, 1).clone(), 2.1 + r() * 1.3, 0.024 + r() * 0.036, {
      depth: 1, fork: 0.3, kink: 0.2, lift: -3.2, step: 0.2, flare: 0, stay: (q) => { for (let k = 0; k < 8 && world.solid(q.x, q.y, q.z) < 0.06; k++) { q.z += 0.06; q.x += 0.02; } q.z = Math.min(4.3, q.z); },
    });
  }
  // W6: five thin stems far back, for false distance.
  for (let i = 0; i < (N2 ? 0 : 5); i++) { const x = 1.8 + r() * 2.2, z = -3.6 - r() * 0.7; twig(new Vector3(x, ground.bed(x, z) - 0.1, z), v.set((r() - 0.5) * 0.5, 1, 0).clone(), 1.2 + r() * 1.3, 0.04 + r() * 0.05, { depth: 2, fork: 0.25, kink: 0.18, lift: 0.5 }); }
  // Twig litter on the bed and terrace.
  for (let i = 0, t = 0; i < (layout.litter ?? 46) && t < (layout.litter ? 1500 : 900); t++) {
    const x = (r() - 0.5) * 23, z = (r() - 0.5) * 8.4, land = ground.isLand(x, z), e = ground.pathEdge(x, z);
    if (!land && (e < -0.35 || world.solid(x, ground.bed(x, z) + 0.1, z) > 0.5 + r())) continue;
    const y = (land ? ground.land(x, z) : ground.bed(x, z)) + 0.02, a = r() * 6.283;
    twig(new Vector3(x, y, z), v.set(Math.cos(a), 0, Math.sin(a)).clone(), 0.25 + r() * 0.7, 0.012 + r() * 0.018, { kink: 0.22, step: 0.12, point: true, flare: 0, stay: (q) => { q.x = Math.max(-11.8, Math.min(11.8, q.x)); q.z = Math.max(-4.35, Math.min(4.35, q.z)); q.y = (land ? ground.land(q.x, q.z) : ground.bed(q.x, q.z)) + 0.02; } });
    i++;
  }
  // Behind the bank: old roots pressed to the glass, and rootlets that hang into the hollows.
  layout.back.wood.forEach((w, i) => {
    const pts = w.map(cm4), L = pts.slice(1).reduce((a, b, k) => a + Math.hypot(b[0] - pts[k][0], b[1] - pts[k][1], b[2] - pts[k][2]), 0), R = pts[0][3];
    const part = makeLimb({ buried: world.buried, pts, seed: 520 + i * 3, rings: Math.round(L / 0.075), segs: Math.round(20 + R * 50), tip: 'taper', gnarl: 1.2, wander: 0.9, flare: 0, twist: 0.3, pale: 0.6, knots: [{ at: V(pts[1]).add(new Vector3(0, 0.1, -0.5)), r: R * 0.4, hole: 0.4 }] });
    parts.push(part); world.hard.push({ id: `W-back${i}`, kind: 'wood', mesh: proxy(part) });
    for (const q of part.spine) if (Math.round(q.s / 0.05) % 4 === 0) world.occ.splat(q.p.x, q.p.y, q.p.z, Math.max(0.1, q.r * 0.8), 1, [0.1, 0.062, 0.036]);
  });
  if (world.hollow && !N2) for (let i = 0; i < 74; i++) {
    const left = i % 4 === 3, u = left ? -4.2 + r() * 4.7 : -11.7 + r() * 7.6, top = left ? ground.land(-11.95, u) : ground.land(u, -4.45);
    const y0 = r() < 0.6 ? top - 0.12 - r() * 0.5 : 2.5 + r() * (top - 3), wall = (q) => (left ? world.hollow(-11.988, q.y, q.z) : world.hollow(q.x, q.y, -4.488));
    const p = left ? new Vector3(-11.9, y0, u) : new Vector3(u, y0, -4.4), hug = 0.35 + 0.65 * r();
    twig(p, v.set(left ? 0 : (r() - 0.5) * 1.4, -1, left ? (r() - 0.5) * 1.4 : 0).clone(), 1.1 + 2.9 * r() ** 1.5, 0.012 + 0.04 * r() ** 3, {
      depth: 1, fork: 0.34, kink: 0.42, lift: -2.6, step: 0.17, flare: 0, point: true, pale: 1, stay: (q) => {
        const d = Math.max(0.03, wall(q) * hug - 0.02); q.y = Math.max(0.1, q.y);
        if (left) { q.x = -11.988 + d; q.z = Math.max(-4.4, Math.min(0.9, q.z)); } else { q.z = -4.488 + d; q.x = Math.max(-11.9, Math.min(-3.6, q.x)); }
      },
    });
  }
  // One merged surface: one or two draws per optical path.
  if (parts.length) placeSplit(world, mergeParts(parts), woodMaterial(world.renderer, world.feet.spare), 'wood', { order: -2 });
}
