// Builds a species' two meshes: the body with eyes and jaw, and the fins with one strip of real geometry per ray.
import { Geo, curve, norm, sub, cr, sstep } from './rig.js';
import { S } from './species.js';

export const PIVOT = 0.36; // the point of the body that the brain steers
export const PART = { body: 0, eye: 1, median: 2, anal: 3, caudal: 4, pectoral: 5, pelvic: 6, adipose: 7, barbel: 8, disc: 9 };
const rad = Math.PI / 180, END = 1.075;

/** Station where the flesh ends, a third of the way along the tail rays. It is as thin as a fin there. */
export const tailEnd = (sp) => Math.min(END - 0.032, 0.97 + sp.caudal.len * 0.34);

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
    else { const f = sp.flat ? 2 / (sp.exp + (sp.flat - sp.exp) * (1 - sstep(0.5, 0.8, s))) : e; y = -d(s) * Math.pow(-c, f); z = w(s) * Math.pow(Math.abs(q), f); }
    // Lips: two soft rolls around a mouth line whose corner drops a little.
    const near = Math.exp(-(((s - sp.mouth * 0.55) / (sp.mouth * 0.6)) ** 2)), lipR = sp.mouth * 0.17;
    const lip = sp.sucker ? 0 : near * Math.exp(-(((Math.abs(y) - lipR * 1.1) / lipR) ** 2)) * lipR * 0.42;
    z += lip * Math.min(1, Math.abs(q) * 1.5); if (!sp.sucker) y -= Math.abs(q) ** 6 * sp.mouth * 0.3 * sstep(0, sp.mouth * 1.3, s) * (1 - sstep(sp.mouth * 1.5, sp.mouth * 4, s));
    // Beyond the last vertebra the flesh runs out in a thin rounded tongue between the tail rays.
    const end = Math.min(1, Math.max(0, (s - 0.91) / (tailEnd(sp) - 0.91))); y *= 1 - 0.34 * end ** 2.5; z *= Math.max(0.04, 1 - end ** 1.4);
    // Gill cover: a shallow plate that ends in a step.
    const ge = gillEdge(y), flank = sstep(0.2, 0.92, Math.abs(q));
    z += flank * Math.min(w(s), sp.sucker ? 0.03 : 0.08) * (0.1 * sstep(ge - 0.14, ge - 0.02, s) - 0.15 * sstep(ge - 0.007, ge + 0.007, s) + 0.05 * sstep(ge, ge + 0.09, s));
    y += sp.snout * (1 - sstep(0, 0.16, s));
    // Cheek hollow around the eye.
    const [es, ey, ed] = sp.eye, r = Math.hypot(s - es, y - ey) / (ed * 0.5);
    z *= 1 - 0.15 * Math.exp(-((r / 0.86) ** 6)) + 0.02 * Math.exp(-(((r - 1.34) / 0.2) ** 2)); // the eye sits in a socket with a raised rim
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
  const lim = (x, m) => Math.max(-m, Math.min(m, x)), gx = lim((F - R) / (2 * q), 0.9), gy = lim((T - B) / (1.8 * q), 0.8) * 0.85;
  const o = norm([-gx, -gy, 1]), f = norm(sub([1, 0, 0], o.map((x) => x * o[0]))), u = cr(o, f);
  const z = (F + R) / 2; // level of the skin around the eye
  return (sp.eyeAt = { r, f, u, o, c: [PIVOT - es - o[0] * r * 0.1, ey - o[1] * r * 0.1, z - o[2] * r * 0.1] });
}

// Kuhli loach, key 'kuhli' (species.js, WAITING). Body length 0.8 (snout to tail base), the tail fin adds a tenth.
// Ride height on the ground: 0.052 * length from the ground to the axis (0.042 units), the belly then just touches.
// Pose values it reads, the same places as every fish: 0 position and length, 1 quaternion,
//   2.x phase: one per wave, rising phase sends the waves to the tail. 2.y amplitude: 0 straight, 0.5 calm, 1 strong (the heading swings 57 degrees
//   at the tail, half of that at the head). A held phase with an amplitude is a lying S. 2.z bend: turn in radians per body length, positive turns the head
//   towards +z as for the other fish; 1.5 is a wide turn, 3 a U, 5.5 nearly a ring. 2.w female: rounder.
//   3.x fin spread, 3.y pectoral phase, 3.z pectoral beat, 3.w pectoral open, 4.z mouth, 4.w gill, 5.x fright (0..1 pales the bands), 5.y light, 5.z belly, 5.w seed.
//   4.x and 4.y (eye) do next to nothing: the eyes lie under skin.
// Length is kept in every curve. With x along the body from the pivot (0.36 behind the snout, positive to the head) the heading there is
//   bend * x + amplitude * (0.5 + 0.5 * s) * cos(TAU * (waves * s - phase)), s = 0.36 - x, and the curve is its integral from the pivot.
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
  const jaw = (s, a) => { const b = a > Math.PI ? 2 * Math.PI - a : a; if (b <= H) return 0; const k = 1 + 0.9 * sstep(0, 0.8, (b - H) / H); return Math.max(0, sp.mouth - s / k) / (sp.mouth * 2.1 - s); };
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
    const inside = col.in && !sp.sucker ? 1 - sstep(sp.mouth * 0.75, sp.mouth * 0.98, s) : 0;
    if (i === 0) { p[0] = PIVOT + 0.001; p[1] = raw(s, H)[1]; p[2] = 0; } // the snout closes in one point
    let sj = s; // station that decides how far a point follows the jaw
    if (inside) { // the inner columns run back to one point in the throat, so nothing hangs across the open mouth
      const up = Math.abs(a - Math.PI) > H ? 1 : -1, back = col.in === 2 ? Math.max(0, sp.mouth * 0.85 - s) : Math.max(0, sp.mouth * 0.85 - s) * 0.3;
      p[1] += up * inside * Math.min(0.0015, Math.abs(raw(s, 0)[1] - p[1]) * 0.25); p[2] *= 1 - inside * (col.in === 1 ? 0.45 : 0.98); p[0] -= back; sj = s + back; n = [0.3, -up, 0];
    }
    const ge = sp.gill - Math.abs(p[1] + 0.01) ** 2 * 1.6, gill = sstep(ge - 0.14, ge - 0.012, s) * (1 - sstep(ge - 0.004, ge + 0.006, s)) * sstep(0.3, 0.7, Math.abs(Math.sin(a))) * (sp.she ? 1.7 : 1);
    return { position: p, normal: n, aux: [PART.body, sp.sucker ? 0 : jaw(sj, a), inside ? -0.3 * inside : gill, ar[col.i]] }; // a negative third value marks the inside of the mouth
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
      const a = t * Math.PI * 2, b = v * Math.PI * 2, w = (1.07 + 0.17 * Math.cos(b)) * r;
      return { position: at(put(Math.cos(a) * w, Math.sin(a) * w, r * (0.01 + 0.05 * Math.sin(b)))), normal: flip(put(Math.cos(a) * Math.cos(b) * 0.4, Math.sin(a) * Math.cos(b) * 0.4, Math.max(0.1, Math.sin(b)) + 0.4)), aux: [PART.body, 0, 0, at(put(Math.cos(a) * w, Math.sin(a) * w, 0))[1]] };
    });
  }
  if (sp.sucker) { // a fleshy disc: thin rim, soft lips with papillae, a small mouth in the middle, a short feeler at each corner
    const k = sp.sucker, x0 = PIVOT - k.s, y0 = raw(k.s, Math.PI)[1];
    const belly = (x, z) => { const s = Math.max(0.012, PIVOT - x), q = Math.min(0.97, Math.abs(z) / raw(s, H)[2]); return raw(s, Math.PI)[1] * Math.pow(1 - q ** sp.flat, 1 / sp.flat); };
    const f = (t, r) => { const a = t * Math.PI * 2, h = r < 0.86 ? -0.002 - 0.007 * sstep(0.12, 0.8, r) : -0.009 + 0.016 * ((r - 0.86) / 0.14) ** 2, x = x0 + Math.cos(a) * r * k.len * (Math.cos(a) < 0 ? 1.12 : 1), z = Math.sin(a) * r * k.wide; return [x, belly(x, z) + h, z]; };
    const nr = (t, r) => norm(cr(sub(f(t + 0.01, r), f(t - 0.01, r)), sub(f(t, r + 0.01), f(t, r - 0.01)))), up = nr(0.25, 0.5)[1] > 0 ? -1 : 1;
    g.grid(44, 14, (u, v) => { const t = 1 - u, r = Math.max(0.01, v), n = nr(t, r); // runs backwards, so that its front side looks down
      return { position: f(t, r), normal: n.map((x) => x * up), aux: [PART.disc, r, t, 0] }; });
    for (const side of [1, -1]) g.tube([[x0 - 0.02, y0 - 0.004, side * k.wide * 0.9], [x0 - 0.034, y0 - 0.006, side * k.wide * 1.15], [x0 - 0.05, y0 - 0.004, side * k.wide * 1.25]], [0.005, 0.0036, 0.001], 6, (v) => ({ aux: [PART.barbel, v, 0, side] }));
  }
  if (sp.feelers) for (const side of [1, -1]) for (const [back, low, wide, l, lean] of sp.feelers.at) {
    const o = [PIVOT - back, sp.snout - low, side * wide], pts = [], rr = [];
    if (sp.feelers.hang) for (let i = 0; i <= 12; i++) { const v = i / 12; pts.push([o[0] + l * (lean * v - 0.42 * v * v * v), o[1] - l * (0.96 * v - 0.12 * v * v), o[2] + side * l * (0.62 * v - 0.42 * v * v)]); rr.push(sp.feelers.r * (1 - v * 0.8) * (1 + 0.35 * Math.exp(-v * 9))); } // soft ones: out at the root, then they hang and trail
    else for (let i = 0; i <= 6; i++) { const v = i / 6; pts.push([o[0] + l * v * lean, o[1] - l * 0.75 * v + l * 0.15 * v * v, o[2] + side * l * 0.55 * v]); rr.push(sp.feelers.r * (1 - v * 0.75)); }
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
      const o = f(t), ray = t * (rays - 1), notch = 1 - (o.notch || 0.035) * Math.sin(ray * Math.PI) ** 2 * v ** 4; // the web curves in softly between two rays
      let x = 0, y = 0; // walk along a ray that curls backwards
      const n = 6; for (let k = 0; k < n; k++) { const a = (o.ang - (o.curl || 0) * ((k + 0.5) / n) * v) * rad; x += (Math.cos(a) * v) / n; y += (Math.sin(a) * v) / n; }
      const L = o.len * notch;
      return { position: [-x * L, y * L, 0], normal: [0, 0, 1], fbase: [PIVOT - o.b[0], o.b[1], o.b[2], part], faux: [ray, v, side, t], she: [o.she ? (v * L) / o.she / (1 - 0.05 * Math.abs(Math.sin(ray * Math.PI))) : v] };
    });
  };
  const lerp = (a, b, t) => a + (b - a) * t, she = sp.she;
  const { dorsal: d, anal: a, caudal: c, pectoral: p, pelvic: q, adipose: ad } = sp;
  fan(PART.median, 1, d.rays, d.seg, (t) => {
    const s = lerp(d.s0, d.s1, t);
    let len = lerp(d.h, d.h1, Math.pow(t, 0.8)) * (0.55 + 0.45 * sstep(0, 0.12, t));
    if (d.crest) len = d.h + d.crest * Math.exp(-(((t - 0.13) / 0.085) ** 2)) * sstep(-0.03, 0.09, t) + (d.h1 - d.h) * sstep(0.62, 0.92, t) * (1 - 0.45 * sstep(0.93, 1, t));
    return { b: [s, U(s) * 0.95, 0], ang: lerp(d.a0, d.a1, t), len, curl: 14, notch: d.spines > 1 && t * (d.rays - 1) < d.spines ? 0.035 + 0.36 * Math.exp(-(((t - 0.12) / 0.085) ** 2)) : 0, // free tips on the crest only, towards the back the margin closes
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
