// Builds a species' two meshes: the body with eyes and jaw, and the fins with one strip of real geometry per ray.
import { Geo, curve, norm, sub, cr, sstep } from './rig.js';
import { S } from './species.js';

export const PIVOT = 0.36; // the point of the body that the brain steers
export const PART = { body: 0, eye: 1, median: 2, anal: 3, caudal: 4, pectoral: 5, pelvic: 6, adipose: 7, barbel: 8 };
const rad = Math.PI / 180, END = 1.075;

/** The body as a surface: raw(s, a) gives the point at station s and angle a (0 back, PI belly), rest pose. */
function hull(sp) {
  const U = curve(S, sp.U), D = curve(S, sp.D), W = curve(S, sp.W);
  const e = 2 / sp.exp;
  // Blunt snout: the first station interval grows like a rounded cap instead of a cone.
  const cap = (f) => (s) => { if (s >= 0.05) return f(s); const k = Math.max(0, s / 0.05); return f(0) * 0.4 * Math.min(1, k * 6) + (f(0.05) - f(0) * 0.4) * Math.pow(k, 0.62); };
  const u = cap(U), d = cap(D), w = cap(W);
  const gillEdge = (y) => sp.gill - Math.abs(y + 0.01) ** 2 * 1.6;
  const raw = (s, a) => {
    const c = Math.cos(a), q = Math.sin(a), sg = Math.sign(q);
    let y, z;
    if (c >= 0) { y = u(s) * Math.pow(c, e); z = w(s) * Math.pow(Math.abs(q), e); }
    else if (sp.keel) { const t = -c; y = -d(s) * t; const k = sstep(0.1, 0.3, s); z = w(s) * ((1 - k) * Math.pow(Math.abs(q), e) + k * Math.max(0.0, 1 - Math.pow(t, 1.6))); }
    else { y = -d(s) * Math.pow(-c, e); z = w(s) * Math.pow(Math.abs(q), e); }
    // Lips: two soft rolls around a mouth line whose corner drops a little.
    const near = Math.exp(-(((s - sp.mouth * 0.55) / (sp.mouth * 0.6)) ** 2)), lipR = sp.mouth * 0.17;
    const lip = near * Math.exp(-(((Math.abs(y) - lipR * 1.1) / lipR) ** 2)) * lipR * 0.42;
    z += lip * Math.min(1, Math.abs(q) * 1.5); y -= Math.abs(q) ** 6 * sp.mouth * 0.3 * sstep(0, sp.mouth * 1.3, s) * (1 - sstep(sp.mouth * 1.5, sp.mouth * 4, s));
    // Beyond the last vertebra the flesh runs out in a thin rounded tongue between the tail rays.
    const end = Math.max(0, (s - 1) / (END - 1)); y *= 1 - 0.45 * end ** 2.2; z *= Math.max(0.04, 1 - end);
    // Gill cover: a shallow plate that ends in a step.
    const ge = gillEdge(y), flank = sstep(0.25, 0.6, Math.abs(q));
    z += flank * w(s) * (0.1 * sstep(ge - 0.14, ge - 0.02, s) - 0.15 * sstep(ge - 0.007, ge + 0.007, s) + 0.05 * sstep(ge, ge + 0.09, s));
    y += sp.snout * (1 - sstep(0, 0.16, s));
    // Cheek hollow around the eye.
    const [es, ey, ed] = sp.eye, r = Math.hypot(s - es, y - ey) / (ed * 0.5);
    z *= 1 - 0.18 * Math.exp(-(r ** 8)) + 0.035 * Math.exp(-(((r - 1.34) / 0.2) ** 2)); // the eye sits in a socket with a raised rim
    return [PIVOT - s + lip * 0.9, y, z * sg];
  };
  return { raw };
}

export const DOME = 0.55; // height of the cornea in eye radii
/** Where the eye sits: centre c, eye radius r, and its axes in the head: f forward, u up, o out (for the +z side). */
export function eyeFrame(sp) {
  if (sp.eyeAt) return sp.eyeAt;
  const { raw } = hull(sp), [es, ey, ed] = sp.eye, r = ed / 2;
  const zAt = (s, y) => { let a = 0, b = Math.PI; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (raw(s, m)[1] > y) a = m; else b = m; } return raw(s, a)[2]; };
  const q = r * 1.22, F = zAt(es - q, ey), R = zAt(es + q, ey), T = zAt(es, ey + q * 0.8), B = zAt(es, ey - q);
  const lim = (x, m) => Math.max(-m, Math.min(m, x)), gx = lim((F - R) / (2 * q), 0.6) * 0.8, gy = lim((T - B) / (1.8 * q), 0.8) * 0.7;
  const o = norm([-gx, -gy, 1]), f = norm(sub([1, 0, 0], o.map((x) => x * o[0]))), u = cr(o, f);
  const z = (F + R) / 2; // level of the skin around the eye
  return (sp.eyeAt = { r, f, u, o, c: [PIVOT - es - o[0] * r * 0.1, ey - o[1] * r * 0.1, z - o[2] * r * 0.1] });
}

export function fishBody(sp) {
  const { raw } = hull(sp), g = new Geo({ position: 3, normal: 3, aux: 4 });
  // Rings crowd the head, where the eye looks first.
  const sAt = (t) => { const h = 0.42; return t < h ? 0.27 * Math.pow(t / h, 1.35) : 0.27 + (END - 0.27) * ((t - h) / (1 - h)); };
  // Columns run from the back to the belly. At the mouth the skin parts into two lips, with four columns folded inwards as roof and floor.
  const H = Math.PI / 2, angles = [], cols = [];
  for (let i = 0; i <= sp.seg / 2; i++) { const a = (i / (sp.seg / 2)) * Math.PI; if (Math.abs(a - H) > 0.07) angles.push(a); }
  angles.splice(angles.findIndex((x) => x > H), 0, H - 0.045, H - 1e-3, H + 1e-3, H + 0.045);
  angles.forEach((a, i) => { const up = a === H - 1e-3, low = a === H + 1e-3; if (low) cols.push({ a, i, in: 2 }, { a, i, in: 1 }); cols.push({ a, i, in: 0 }); if (up) cols.push({ a, i, in: 1 }, { a, i, in: 2 }); });
  const all = [...cols, ...cols.slice(0, -1).reverse().map((c) => ({ ...c, a: 2 * Math.PI - c.a }))];
  // The pose drops the jaw by weight times the distance to a hinge at 2.1 mouths. The weight is 0 at the corner of the mouth, so nothing tears there; the chin gives way further back.
  const jaw = (s, a) => { const b = a > Math.PI ? 2 * Math.PI - a : a; return b > H ? Math.max(0, sp.mouth * (1 + 0.9 * sstep(0, 0.8, (b - H) / H)) - s) / (sp.mouth * 2.1 - s) : 0; };
  const arcs = (s) => { // signed distance around the body from the flank line, for scales
    const o = []; let acc = 0, prev = raw(s, 0), zero = 0;
    for (let i = 0; i < angles.length; i++) { const p = raw(s, angles[i]); acc += Math.hypot(p[1] - prev[1], p[2] - prev[2]); prev = p; o.push(acc); }
    const k = angles.findIndex((x) => x > Math.PI / 2); zero = (o[k] + o[k - 1]) / 2;
    return o.map((x) => zero - x);
  };
  let ring = -1, ar;
  g.grid(sp.rings, all.length - 1, (t, _, i, j) => {
    const last = i === sp.rings, s = last ? END : Math.max(0.0004, sAt(t)), col = all[j], a = col.a;
    const p = raw(s, a), ds = 0.004, da = 0.03;
    const s0 = Math.max(0.0002, s - ds), T = sub(raw(s0, a), raw(Math.min(END, s + ds), a)), B = sub(raw(s, a + da), raw(s, a - da));
    let n = norm(cr(B, T));
    if (n[1] * Math.cos(a) + n[2] * Math.sin(a) < 0) n = n.map((x) => -x);
    if (s < 0.002) n = norm([1, n[1] * 0.3, n[2] * 0.3]);
    if (ring !== i) { ar = arcs(s); ring = i; }
    const inside = col.in ? 1 - sstep(sp.mouth * 0.75, sp.mouth * 0.98, s) : 0;
    if (inside) { const up = Math.abs(a - Math.PI) > H ? 1 : -1; p[2] *= 1 - inside * (col.in === 1 ? 0.5 : 0.97); p[1] += up * inside * 0.0015; p[0] -= inside * 0.004 * col.in; n = [0.3, -up, 0]; }
    const gill = sstep(sp.gill - 0.14, sp.gill - 0.01, s) * (1 - sstep(sp.gill, sp.gill + 0.012, s)) * sstep(0.3, 0.7, Math.abs(Math.sin(a)));
    return { position: p, normal: n, aux: [PART.body, jaw(s, a), inside ? -0.3 * inside : gill, ar[col.i]] }; // a negative third value marks the inside of the mouth
  });
  // Eye: a clear dome, and a soft ring of skin that closes the seam between dome and head.
  const { c, r, f, u, o } = eyeFrame(sp), q = sp.seg > 50 ? 36 : 28, put = (a, b, h) => [0, 1, 2].map((k) => f[k] * a + u[k] * b + o[k] * h);
  for (const side of [1, -1]) {
    const flip = (v) => [v[0], v[1], v[2] * side], at = (p) => flip([c[0] + p[0], c[1] + p[1], c[2] + p[2]]);
    g.grid(q, q >> 2, (t, v) => {
      const a = t * Math.PI * 2, b = v * 1.75, n = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)];
      return { position: at(put(n[0] * r, n[1] * r, n[2] * r * DOME)), normal: flip(put(...n)), aux: [PART.eye, 0, 0, side] };
    });
    g.grid(q, 8, (t, v) => {
      const a = t * Math.PI * 2, b = v * Math.PI * 2, w = (1.03 + 0.13 * Math.cos(b)) * r;
      return { position: at(put(Math.cos(a) * w, Math.sin(a) * w, r * (0.08 + 0.13 * Math.sin(b)))), normal: flip(put(Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b))), aux: [PART.body, 0, 0, 0.05] };
    });
  }
  if (sp.barbels) for (const side of [1, -1]) for (const [k, l] of [[0, 0.14], [1, 0.1]]) {
    const o = [PIVOT - 0.03 - k * 0.012, sp.snout - 0.028, side * (0.035 + k * 0.012)], pts = [], rr = [];
    for (let i = 0; i <= 6; i++) { const v = i / 6; pts.push([o[0] + l * v * (0.55 - k * 0.7), o[1] - l * 0.75 * v + 0.02 * v * v, o[2] + side * l * 0.55 * v]); rr.push(0.0105 * (1 - v * 0.75)); }
    g.tube(pts, rr, 5, (v) => ({ aux: [PART.barbel, v, 0, side] }));
  }
  const out = g.build(); out.userData.coarse = sp.coarse; return out;
}

export function fishFins(sp) {
  const U = curve(S, sp.U), D = curve(S, sp.D), W = curve(S, sp.W);
  const g = new Geo({ position: 3, normal: 3, fbase: 4, faux: 4, ...(sp.she && { she: 1 }) }); // she: `along` on the shorter fin of a female, beyond 1 there is none. position = offset from the hinge point fbase.xyz; fbase.w part; faux: ray, along, side, across 0..1
  const fan = (part, side, rays, seg, f) => {
    const cols = Math.max(2, (rays - 1) * sp.cols);
    g.grid(cols, seg, (t, v) => {
      const o = f(t), ray = t * (rays - 1), notch = 1 - (o.notch || 0.035) * Math.abs(Math.sin(ray * Math.PI)) * v ** 4;
      let x = 0, y = 0; // walk along a ray that curls backwards
      const n = 6; for (let k = 0; k < n; k++) { const a = (o.ang - (o.curl || 0) * ((k + 0.5) / n) * v) * rad; x += (Math.cos(a) * v) / n; y += (Math.sin(a) * v) / n; }
      const L = o.len * notch;
      return { position: [-x * L, y * L, 0], normal: [0, 0, 1], fbase: [PIVOT - o.b[0], o.b[1], o.b[2], part], faux: [ray, v, side, t], she: [o.she ? (v * L) / o.she / (1 - 0.1 * Math.abs(Math.sin(ray * Math.PI))) : v] };
    });
  };
  const lerp = (a, b, t) => a + (b - a) * t, she = sp.she;
  const { dorsal: d, anal: a, caudal: c, pectoral: p, pelvic: q, adipose: ad } = sp;
  fan(PART.median, 1, d.rays, d.seg, (t) => {
    const s = lerp(d.s0, d.s1, t);
    let len = lerp(d.h, d.h1, Math.pow(t, 0.8)) * (0.55 + 0.45 * sstep(0, 0.12, t));
    if (d.crest) len = d.h + d.crest * Math.exp(-(((t - 0.13) / 0.085) ** 2)) * sstep(-0.03, 0.09, t) + (d.h1 - d.h) * sstep(0.62, 0.92, t) * (1 - 0.45 * sstep(0.93, 1, t));
    return { b: [s, U(s) * 0.95, 0], ang: lerp(d.a0, d.a1, t), len, curl: 14, notch: d.spines > 1 && t * (d.rays - 1) < d.spines ? 0.16 + 0.34 * Math.exp(-(((t - 0.12) / 0.1) ** 2)) : 0,
      she: she && she.dorsal * (0.62 + 0.38 * sstep(0, 0.2, t)) * (1 + 0.45 * sstep(0.6, 0.85, t) * (1 - 0.6 * sstep(0.88, 1, t))) };
  });
  fan(PART.anal, 1, a.rays, a.seg, (t) => {
    const s = lerp(a.s0, a.s1, t);
    let len = lerp(a.h, a.h1, Math.pow(t, 0.55)) * (0.5 + 0.5 * sstep(0, 0.1, t));
    if (she) len = lerp(a.h, a.h1, sstep(0, 0.88, t)) * (1 - 0.4 * sstep(0.9, 1, t));
    return { b: [s, -D(s) * 0.95 * (sp.keel ? 0.97 : 1), 0], ang: -lerp(a.a0, a.a1, t), len, curl: -12, she: she && she.anal * (0.55 + 0.45 * sstep(0, 0.5, t)) * (1 - 0.25 * sstep(0.8, 1, t)) };
  });
  fan(PART.caudal, 1, c.rays, c.seg, (t) => {
    const k = 1 - 2 * t, m = Math.abs(k);
    let len = c.len * (1 - c.fork * Math.pow(1 - m, 1.25)) * (1 - 0.22 * sstep(0.9, 1, m));
    if (c.streamer) len += c.streamer * Math.exp(-(((m - c.at) / c.wide) ** 2)) * (k > 0 ? 1 : 0.82);
    return { b: [0.97, (k > 0 ? U(1) : D(1)) * k * 0.92, 0], ang: c.spread * Math.sign(k) * Math.pow(m, 0.85), len, curl: 9 * k, she: she && she.caudal * (1 - 0.2 * m ** 2.4) };
  });
  for (const side of [1, -1]) {
    fan(PART.pectoral, side, p.rays, p.seg, (t) => ({
      b: [p.s, p.y + (0.5 - t) * 0.03, side * W(p.s) * 0.9], ang: (0.5 - t) * p.w,
      len: p.len * (sp.keel ? 1 - 0.62 * t : 1 - 0.55 * Math.abs(t - 0.3) ** 1.3), curl: sp.keel ? 16 : 5 * (0.5 - t),
    }));
    fan(PART.pelvic, side, q.rays, q.seg, (t) => ({
      b: [q.s + 0.02 * t, -D(q.s) * (sp.keel ? 0.9 : 0.93), side * W(q.s) * (sp.keel ? 0.12 : 0.42)], ang: (0.5 - t) * q.w,
      len: q.len * (q.point ? 1 - 0.62 * Math.pow(t, 0.6) : 1 - 0.45 * t), curl: 4, she: she && she.pelvic * (1 - 0.4 * t),
    }));
  }
  if (ad) fan(PART.adipose, 1, 3, 3, (t) => ({ b: [ad.s + t * 0.025, U(ad.s) * 0.93, 0], ang: lerp(38, 18, t), len: ad.len * (1.15 - 0.4 * t), curl: 25 }));
  const out = g.build(); out.userData.coarse = sp.coarse; return out;
}
