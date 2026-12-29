// Species generators for the vascular land plants. Each returns one plant (or clump) with its root at the origin, up +y.
import { Geo, fine, spine, blade, tube, fan, disc, bead, add, norm, cross } from './em_geo.js';

const G = 2.399963;
const UP = [0, 1, 0.0013];
const out = (a, h) => norm([Math.cos(a), h, Math.sin(a)]);
const neg = (v) => [-v[0], -v[1], -v[2]];

/** Broad leaves keep their full outline a little longer than the small stuff. */
const broad = (g) => { g.userData.shortAt = 0.0078; return g; };

/** Maidenhair: black wire stalks, alternate branches, loose fans that hang to the light. */
export function maidenhair(r, { fronds = 11, size = 1 } = {}) {
  const g = new Geo();
  for (let k = 0; k < fronds; k++) {
    const a = k * G + r() * 0.6, young = k < 2, L = (1.35 + r() * 0.95) * size * (young ? 0.55 : 1), n = 16;
    const sp = spine([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], out(a, 1.9 - (k / fronds) * 1.2 + r() * 0.3), UP, L, n, { droop: 1.25 + r() * 0.7, wob: 0.07, r });
    tube(g, sp, 0.0085, 0.0025, { rnd: r() });
    const age = young ? 0.95 : 0.35 + r() * 0.35;
    const leaflets = (bp, R0, m) => {
      for (let i = 1; i <= m; i++) {
        const f = bp[Math.min(bp.length - 1, Math.round((i / m) * (bp.length - 1)))];
        const s = i === m ? 0 : i % 2 ? 1 : -1, R = R0 * (0.75 + r() * 0.4) * (1 - (i / m) * 0.25);
        const d = norm(add(add(f.d, f.s, s * (1.1 + r() * 0.4)), [0, -0.25 - r() * 0.2, 0]));
        const c = add(f.p, d, 0.022);
        fan(g, c, d, norm(add(add(f.u, [0, 0.7, 0]), [r() - 0.5, r() - 0.5, r() - 0.5], 0.7)), R, { half: 0.95 + r() * 0.35, n: 6, cup: 0.1 + r() * 0.25, age: age + (r() - 0.5) * 0.2, rnd: r(), ao: 0.8 + r() * 0.2 });
      }
    };
    for (let j = 5; j < n; j++) {
      const q = sp[j], t = (j - 5) / (n - 5), s = j % 2 ? 1 : -1, bl = L * (0.3 * (1 - t) ** 0.8 + 0.05);
      const bp = spine(q.p, add(add(q.d, q.s, s * 1.25), q.u, 0.1), q.u, bl, 8, { droop: 0.55, wob: 0.12, r });
      tube(g, bp, 0.0038, 0.0015, { step: 4, rnd: r() });
      leaflets(bp, 0.078 * size, Math.max(3, Math.round(bl / 0.052)));
      if (t < 0.45) for (const m of [2, 4]) {
        const f = bp[m], z = m === 2 ? -s : s, b2 = spine(f.p, add(f.d, f.s, z * 1.0), f.u, bl * 0.48, 5, { droop: 0.5 });
        tube(g, b2, 0.0026, 0.0012, { step: 5, far: false }); leaflets(b2, 0.07 * size, Math.max(3, Math.round(bl * 0.48 / 0.055)));
      }
    }
  }
  return fine(g.finish(0.32, 0.8, 0.45));
}

/** Feather ferns. lobes are cut in the shader; young fronds are rolled croziers. */
export function fern(r, { fronds = 13, len = 3, pairs = 28, width = 0.42, pinW = 0.075, droop = 1.6, croziers = 3, rise = 1.6, ny = 6, nx = 2, sweep = 0, dead = 0, soft = 0 } = {}) {
  const g = new Geo();
  for (let k = 0; k < fronds; k++) {
    const in_ = k / fronds, a = sweep ? sweep * (r() - 0.5) : k * G + r() * 0.5;
    const L = len * (0.62 + r() * 0.42) * (0.75 + 0.25 * Math.sin(in_ * 3.1)), n = pairs + 5, brown = k >= fronds - dead;
    const sp = spine([Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06], out(a, rise * (1.35 - in_ * 1.0) + r() * 0.2), UP, L, n, { droop: droop * (0.8 + r() * 0.5) * (brown ? 1.25 : 1), side: (r() - 0.5) * (0.5 + soft), wob: soft * 0.05, r });
    tube(g, sp, 0.017 * Math.sqrt(len / 3) + 0.003, 0.003, { step: 2, rnd: r() });
    const age = brown ? -0.15 : in_ < 0.2 ? 0.75 : 0.34 + r() * 0.3, tw = (r() - 0.5) * 0.4, ao = 0.75 + 0.25 * r();
    for (let j = 4; j <= n; j++) {
      const q = sp[j], t = (j - 4) / (n - 4), W = width * Math.min(1, 0.5 + t * 2.6) * (1 - t ** (1.9 - soft * 0.6)) ** (0.9 + soft * 0.35) + 0.025, wild = 1 - soft * 0.22 * r();
      if (r() < 0.012) continue;
      for (const s of [-1, 1]) {
        const d = add(add([q.s[0] * s, q.s[1] * s, q.s[2] * s], q.d, 0.22 + t * 0.5 + (r() - 0.5) * 0.1), q.u, 0.16 + tw * s);
        const w = Math.min(pinW, W * 0.32) * (0.9 + r() * 0.2);
        const ps = spine(q.p, d, q.u, W * wild * (0.9 + r() * 0.16), ny, { droop: 0.35 + r() * 0.35 + soft * (0.5 + r() * 0.7), side: -s * (0.35 + soft * (r() - 0.2) * 0.7), curl: brown ? 0.3 + r() * 0.9 : 0 });
        blade(g, ps, { w, prof: 'pinna', nx, fold: -0.38, age: brown ? age + r() * 0.12 : age + t * (0.12 + soft * 0.2), rnd: (s > 0 ? 0.3 : 0.7) + r() * 0.1, ao: ao * (0.7 + 0.3 * Math.min(1, t * 3)) });
      }
    }
  }
  for (let k = 0; k < croziers; k++) { // fiddleheads
    const a = r() * 6.28, L = len * (0.13 + r() * 0.2), st = spine([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], out(a, 5), UP, L, 6, { curl: -0.2 });
    const e = st[6];
    let p = e.p, d = e.d; const s = e.s, R = 0.07 * Math.sqrt(len / 3), pts = [];
    for (let i = 0; i <= 16; i++) { // tightening spiral
      const u = cross(s, d); pts.push({ p, d, s, u, t: i / 16 });
      const h = R * (1.05 - i / 18) * 0.62; p = add(p, d, h);
      const w = 0.62, c = Math.cos(w), z = Math.sin(w); d = norm(add([d[0] * c, d[1] * c, d[2] * c], u, -z));
    }
    tube(g, st, 0.014 * Math.sqrt(len / 3), 0.011 * Math.sqrt(len / 3), { sides: 5, part: 2, rnd: r() });
    tube(g, pts, 0.012 * Math.sqrt(len / 3), 0.007 * Math.sqrt(len / 3), { sides: 5, part: 2, rnd: r() });
    for (let i = 2; i < 16; i++) for (const q of [-1, 1]) fan(g, pts[i].p, add([s[0] * q, s[1] * q, s[2] * q], pts[i].u, 0.6), pts[i].u, 0.028 * Math.sqrt(len / 3), { n: 2, half: 0.8, age: 1, part: 2 });
  }
  return fine(g.finish(0.055, len * 0.3, 0.22));
}

/** Aroids, begonias and their like: rosette of stalked leaves from a short stem. */
export function rosette(r, { leaves = 10, petiole = 0.45, len = 0.6, w = 0.14, prof = 'lance', ruf = 0.12, rufN = 3, fold = 0.28, asym = 1, rise = 1.7, droop = 0.7, dish = 0, back = 0, nx = 4, ny = 9, stem = 0.012, flower = 0, creep = 0.12, flex = 0.12, thickPet = 1, lobe = 0, drip = 0, roll = 0 } = {}) {
  const g = new Geo();
  const rz = spine([-creep, 0.015, 0], [1, 0.12, 0], [0, 1, 0], creep * 2, 6, { wob: 0.25, r });
  tube(g, rz, stem * 1.9, stem * 1.6, { sides: 5, rnd: r(), ao: 0.5 });
  for (let k = 0; k < leaves; k++) {
    const in_ = k / Math.max(1, leaves - 1), a = k * G + r() * 0.7, q = rz[Math.min(6, Math.round(in_ * 6))].p;
    const sz = (0.55 + 0.5 * Math.sin(Math.PI * (0.18 + in_ * 0.7))) * (0.85 + r() * 0.3), age = in_ > 0.82 ? 0.95 : in_ < 0.12 ? 0.12 : 0.36 + r() * 0.3;
    const st = spine(q, out(a, rise * (0.45 + in_ * 0.9) + r() * 0.35), UP, petiole * (0.7 + r() * 0.5) * (0.7 + sz * 0.3), 5, { droop: 0.55 });
    tube(g, st, stem * thickPet, stem * 0.75 * thickPet, { sides: 4, rnd: r(), ao: 0.75 });
    const e = st[5], d = norm(add(add(e.d, out(a, 0), 0.75), [r() - 0.5, 0, r() - 0.5], 0.5)), L = len * sz;
    const u = norm(add([0, 1, 0], [r() - 0.5, 0, r() - 0.5], 0.7));
    const ls = spine(add(e.p, d, -back * L), d, u, L, ny, { droop: droop * (0.6 + r() * 0.8), side: (r() - 0.5) * 0.5 });
    blade(g, ls, { w: w * sz * (0.88 + r() * 0.24), prof, nx, fold, dish, lobe, ruf, rufN, drip, roll, asym: r() < 0.5 ? asym : 1, age, rnd: r(), ao: 0.8 + 0.2 * in_ });
  }
  for (let k = 0; k < flower; k++) { // spathe and spadix
    const a = r() * 6.28, st = spine([0, 0.02, 0], out(a, 3), UP, petiole * 1.15 + 0.12, 5, { droop: 0.3 });
    tube(g, st, stem * 0.7, stem * 0.6, { sides: 3 }); const e = st[5];
    blade(g, spine(add(e.p, e.d, -0.01), add(e.d, out(a, 0), 0.25), neg(out(a, -0.2)), 0.17, 6, { curl: -0.5 }), { w: 0.055, prof: 'ovate', nx: 4, fold: 0.1, dish: 0.7, part: 2, age: 0.5, rnd: r() });
    bead(g, add(e.p, e.d, 0.055), e.d, 0.011, 0.05, { part: 3, sides: 6, rows: 5 });
  }
  return w > 0.12 ? broad(g.finish(flex, petiole * 0.9, 0.22)) : g.finish(flex, petiole * 0.9, 0.22);
}

/** Sweet flag: flat fans of ribbon leaves. */
export function acorus(r, { fans = 4, h = 1.7 } = {}) {
  const g = new Geo();
  for (let f = 0; f < fans; f++) {
    const a = r() * 6.28, o = [(r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35], m = 6 + (r() * 4 | 0), side = [Math.cos(a), 0, Math.sin(a)], face = [-side[2], 0.001, side[0]];
    for (let k = 0; k < m; k++) {
      const x = (k / (m - 1)) * 2 - 1, L = h * (1 - 0.35 * x * x) * (0.6 + r() * 0.5);
      const sp = spine(add(o, side, x * 0.045), norm(add(add([0, 1, 0], side, x * 0.42), face, (r() - 0.5) * 0.35)), face, L, 10, { droop: 0.25 + r() * 0.9 * Math.abs(x) + r() * 0.25, side: x * 0.15 });
      blade(g, sp, { w: 0.02 + r() * 0.008, prof: 'grass', nx: 2, fold: 0.4, age: r() < 0.12 ? 0.1 : 0.4 + r() * 0.3, rnd: r(), ao: 0.9 });
    }
  }
  return g.finish(0.1, 0.5, 0.2);
}

/** Pennywort leaf: a scalloped disc on a central stalk, lifted by an arching petiole. One leaf per instance. */
export function pennywort(r, { h = 0.6, R = 0.17 } = {}) {
  const g = new Geo(), a = r() * 6.28, sp = spine([0, 0, 0], out(a, 2.2 + r() * 2), UP, h, 6, { droop: 0.35 - r() * 0.7 });
  tube(g, sp, 0.0085, 0.006, { sides: 4, rnd: r() });
  const e = sp[6];
  const up = norm(add([0, 1, 0], out(a + r(), 0), 0.15 + r() * 0.4)), cup = 0.2 + r() * 0.15;
  disc(g, add(e.p, up, cup * R * 0.3 + 0.008), up, R, { n: 16, cup, wave: 0.045, age: 0.4 + r() * 0.3, rnd: r() });
  return broad(g.finish(0.3, h * 0.6, 0.3));
}

/** Creeping fig leaf, lying along +z with its root at the origin. */
export function figLeaf(r) {
  const g = new Geo(), st = spine([0, 0, 0], [0, 0.55, 1], [0, 1, 0], 0.035, 2, { droop: 0.4 });
  tube(g, st, 0.0045, 0.0035, { rnd: r(), far: false });
  blade(g, spine(st[2].p, [0, 0.28, 1], [0, 1, 0], 0.19, 5, { droop: 0.5 + r() * 0.4, side: (r() - 0.5) * 0.4 }), { w: 0.07, prof: 'heart', nx: 2, fold: 0.3, dish: -0.12, ruf: 0.14, rufN: 2, drip: 0.3, asym: 0.82, rnd: r(), age: 0.5 });
  return fine(g.finish(0.15));
}

/** Heart-leaf climber: one hanging leaf on a bent stalk, lying along +z. */
export function heartLeaf(r) {
  const g = new Geo(), st = spine([0, 0, 0], [0, 0.9, 1], [0, 1, 0], 0.13, 4, { droop: 1.6 });
  tube(g, st, 0.0065, 0.0055, { sides: 4, rnd: r() });
  blade(g, spine(add(st[4].p, st[4].d, -0.035), st[4].d, [0, 1, 0], 0.36, 7, { droop: 0.7 + r() * 0.6, side: (r() - 0.5) * 0.5 }), { w: 0.135, prof: 'cordate', lobe: 0.7, nx: 4, fold: 0.3, dish: -0.2, ruf: 0.12, rufN: 2, drip: 0.45, roll: 0.08, rnd: r(), age: 0.5 });
  return broad(g.finish(0.12));
}

/** Restrepia: slim sheathed stems, one leathery leaf each, small striped flowers. */
export function restrepia(r, { stems = 11, flowers = 3 } = {}) {
  const g = new Geo();
  for (let k = 0; k < stems; k++) {
    const a = k * G + r(), in_ = k / stems, L = 0.32 + r() * 0.35;
    const st = spine([Math.cos(a) * 0.07 * r(), 0, Math.sin(a) * 0.07 * r()], out(a, 2.6 - in_ * 1.5), UP, L, 6, { droop: 0.3 });
    tube(g, st, 0.013, 0.008, { sides: 4, part: 4, rnd: r(), ao: 0.8 });
    const e = st[6], ld = norm(add(e.d, out(a, 0), 0.55));
    blade(g, spine(e.p, ld, UP, 0.42 + r() * 0.16, 8, { droop: 0.35 + r() * 0.3 }), { w: 0.095 + r() * 0.03, prof: 'ovate', nx: 4, fold: 0.26, dish: 0.1, ruf: 0.05, rufN: 2, roll: 0.12, age: k < 2 ? 0.9 : 0.35 + r() * 0.3, rnd: r(), ao: 0.9 });
    if (k >= stems - flowers) {
      const b = a + 0.5, fs = spine(e.p, out(b, 0.75), UP, 0.17, 5, { droop: 0.9 });
      tube(g, fs, 0.0032, 0.0028, { part: 1, rnd: r() });
      const f = fs[5], o = out(b, 0), s = [-o[2], 0, o[0]];
      blade(g, spine(f.p, norm(add([0, -1, 0], o, 0.55)), norm(add(o, [0, 0.4, 0])), 0.19, 8, { curl: -0.5 }), { w: 0.037, prof: 'ovate', nx: 4, dish: 0.5, part: 2, rnd: r() }); // joined lower sepals
      blade(g, spine(f.p, norm(add([0, 1, 0], o, 0.35)), o, 0.17, 6, { curl: 0.7 }), { w: 0.012, prof: 'grass', nx: 2, fold: 0.4, part: 3, rnd: r() }); // hood
      for (const q of [-1, 1]) blade(g, spine(f.p, norm(add(add(o, s, q * 1.2), [0, 0.35, 0])), [0, 1, 0], 0.11, 5, { curl: 0.7 }), { w: 0.005, prof: 'grass', nx: 1, part: 3, rnd: r() });
      bead(g, add(f.p, o, 0.012), o, 0.009, 0.013, { part: 3, sides: 5, rows: 3 });
    }
  }
  return g.finish(0.2, 0.4, 0.45);
}

/** Tank bromeliad: channelled straps in a tight spiral with water standing in the cup. */
export function bromeliad(r, { leaves = 17, len = 0.85 } = {}) {
  const g = new Geo();
  for (let k = 0; k < leaves; k++) {
    const in_ = k / (leaves - 1), a = k * G, L = len * (1 - in_ * 0.5) * (0.88 + r() * 0.2);
    const sp = spine([Math.cos(a) * 0.045, 0.02 + in_ * 0.06, Math.sin(a) * 0.045], out(a, 0.65 + in_ * 2.4), UP, L, 9, { droop: 0.9 - in_ * 0.5, side: (r() - 0.5) * 0.25 });
    blade(g, sp, { w: 0.088 * (1 - in_ * 0.35), prof: 'strap', nx: 4, fold: 0.15, dish: 0.45, age: 0.3 + in_ * 0.35, rnd: in_, ao: 0.95 });
  }
  disc(g, [0, 0.19, 0], [0, 1, 0], 0.07, { n: 10, rings: [0.5, 1], cup: 0, wave: 0, part: 4 });
  return g.finish(0.01, 0.35, 0.22);
}
/** Air plant: silver, scaly, recurved needles; blushing heart with a violet flower tube. */
export function airPlant(r, { leaves = 34, len = 0.62, flower = 1 } = {}) {
  const g = new Geo();
  for (let k = 0; k < leaves; k++) {
    const in_ = k / (leaves - 1), a = k * G + r() * 0.3, L = len * (1 - in_ * 0.42) * (0.8 + r() * 0.35);
    const sp = spine([Math.cos(a) * 0.025, 0.01 + in_ * 0.08, Math.sin(a) * 0.025], out(a, 0.5 + in_ * 3), UP, L, 9, { droop: 0.2, curl: 0.7 + r() * 1.1, side: (r() - 0.5) * 0.9 });
    blade(g, sp, { w: 0.021, prof: 'grass', nx: 2, fold: 0.7, age: 0.35 + in_ * 0.3, rnd: in_, ao: 0.95 });
  }
  for (let k = 0; k < flower * 3; k++) { const a = k * 2.1, sp = spine([0, 0.12, 0], out(a, 5), UP, 0.3 + r() * 0.1, 4); tube(g, sp, 0.0065, 0.0075, { sides: 5, part: 2 }); bead(g, sp[4].p, sp[4].d, 0.006, 0.014, { part: 3 }); }
  return g.finish(0.02, 0.22, 0.45);
}

/** Dead leaf, dry and curled. */
export function litterLeaf(r) {
  const g = new Geo(), sp = spine([0, 0.02, -0.2], [0, 0.05 * r(), 1], [0, 1, 0], 0.42, 9, { curl: 0.15 - r() * 0.4, side: (r() - 0.5) * 0.9 });
  blade(g, sp, { w: 0.085, prof: 'ovate', nx: 4, fold: 0.35, dish: 0.35 * r(), ruf: 0.24, drip: 0.35, rufN: 2 + r(), rnd: r(), age: 0.5 });
  const st = spine(sp[0].p, [0, 0.2, -1], [0, 1, 0], 0.12, 3, { side: r() - 0.5 }); tube(g, st, 0.005, 0.003);
  return g.finish(0);
}

/** Tufted sedge: fine channelled blades that arch right over. */
export function sedge(r, { blades = 60, len = 1.6 } = {}) {
  const g = new Geo(); g.thin = true;
  for (let k = 0; k < blades; k++) {
    const a = k * G + r(), in_ = k / blades, L = len * (0.4 + r() * 0.45);
    const sp = spine([Math.cos(a) * 0.05 * r(), -0.02, Math.sin(a) * 0.05 * r()], out(a, 3.4 - in_ * 2.3 + r()), UP, L, 9, { droop: 1.7 + r() * 1.5, side: (r() - 0.5) * 0.7 });
    tube(g, sp, 0.015 + r() * 0.006, 0.004, { sides: 3, part: 0, age: r() < 0.1 ? 0.05 : 0.34 + r() * 0.34, rnd: r(), ao: 0.9 }); // sedge leaves are three-sided
  }
  return g.finish(0.13, len * 0.35, 0.35);
}

/** Masdevallia: a tuft of paddle leaves, single flowers whose three joined sepals run out into tails. */
export function masdevallia(r, { leaves = 13, flowers = 4, size = 1 } = {}) {
  const g = new Geo();
  for (let k = 0; k < leaves; k++) {
    const a = k * G + r(), in_ = k / leaves, L = (0.3 + r() * 0.2) * size;
    const sp = spine([Math.cos(a) * 0.05 * r(), 0, Math.sin(a) * 0.05 * r()], out(a, 2.6 - in_ * 1.7), UP, L, 8, { droop: 0.35 + r() * 0.5 });
    tube(g, sp.slice(0, 4), 0.008 * size, 0.01 * size, { sides: 4, age: 0.4, part: 1, far: false });
    blade(g, sp.slice(2).map((q, i, l) => ({ ...q, t: i / (l.length - 1) })), { w: 0.034 * size, prof: 'ovate', nx: 2, fold: 0.35, age: 0.35 + r() * 0.35, rnd: r(), ao: 0.9 });
  }
  for (let k = 0; k < flowers; k++) {
    const a = r() * 6.28, st = spine([Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03], out(a, 2.2 + r()), UP, (0.42 + r() * 0.2) * size, 7, { droop: 0.7 });
    tube(g, st, 0.0036 * size, 0.003 * size, { part: 1, age: 0.7 });
    const p = st[7].p, o = out(a, 0.1), s = norm(cross(o, [0, 1, 0])), u = norm(cross(s, o)), rn = r();
    for (let i = 0; i < 3; i++) {
      const b = Math.PI / 2 + i * 2.094, d = add([s[0] * Math.cos(b), s[1] * Math.cos(b), s[2] * Math.cos(b)], u, Math.sin(b));
      blade(g, spine(p, norm(add(d, o, 0.55)), o, (0.17 + r() * 0.04) * size, 9, { curl: 0.9 }), { w: 0.036 * size, prof: 'tailed', nx: 2, dish: -0.12, part: 2, rnd: rn });
    }
    bead(g, add(p, o, 0.012 * size), o, 0.008 * size, 0.012 * size, { part: 3, sides: 6, rows: 3 });
  }
  return g.finish(0.14, 0.3 * size, 0.45);
}

/** Shingle leaf: round, flat, overlapping the next one; lies on the bark along +z. */
export function shingle(r) {
  const g = new Geo();
  blade(g, spine([0, 0.006, -0.02], [0, 0.1, 1], [0, 1, 0], 0.17, 7, { droop: 0.22 }), { w: 0.076, prof: 'round', nx: 4, fold: -0.03, dish: -0.1, asym: 0.86, age: 0.5, rnd: r(), ao: 0.95 });
  return g.finish(0);
}

/** Beard lichen (Usnea): a small shaggy tuft of forking grey-green threads that hangs from a twig. */
export function beardLichen(r, { threads = 11 } = {}) {
  const g = new Geo(); g.thin = true;
  for (let k = 0; k < threads; k++) {
    const a = k * G + r(), L = 0.12 + r() ** 1.5 * 0.42, s = 0.15 + r() * 0.4, sp = spine([Math.cos(a) * 0.02, r() * 0.05, Math.sin(a) * 0.02], norm([Math.cos(a) * s, -1, Math.sin(a) * s]), [Math.cos(a), 0, Math.sin(a)], L, 6, { droop: 0.8, wob: 0.75, r });
    tube(g, sp, 0.006, 0.003, { part: 0, age: 0.4, sides: 3 });
    for (let i = 1; i < 7; i++) {
      const j = i, f = sp[j], b = r() * 6.28;
      blade(g, spine(f.p, norm([Math.cos(b), -0.8, Math.sin(b)]), f.u, 0.025 + r() * 0.045, 2, { curl: (r() - 0.5) * 2 }), { w: 0.006, prof: 'grass', nx: 1, age: 0.4 + r() * 0.4, rnd: r(), ao: 0.8 });
    }
  }
  return fine(g.finish(0.3));
}
