import { rng } from '../core/noise.js';
const far = [[900, 900], [910, 900], [910, 910], [900, 910]];
export const zones = Object.fromEntries(['rootGarden', 'springBank', 'cliffFoot', 'leftCarpet', 'valley', 'thicket', 'coral', 'rightShore', 'ribbons', 'floaters'].map((n) => [n, far]));
/** The seven views every tank has. Those near the surface follow the water. */
const views = (w) => ({
  home: { p: [128, w * 0.55, 275], t: [-10, w * 0.62, 0], mm: 40, f: 290 }, hero: { p: [12, 62, 455], t: [0, 57, 0], mm: 56, f: 440 },
  crossing: { p: [-60, w + 6, 215], t: [-10, w - 4, 0], mm: 60, f: 215 }, inside: { p: [70, w * 0.35, 37], t: [-6, w * 0.42, -10], mm: 24, f: 75 },
  split: { p: [66, w + 0.4, 36], t: [-20, w - 1, -8], mm: 20, f: 95 }, high: { p: [190, w + 105, 235], t: [-5, w * 0.6, 0], mm: 40, f: 330 },
  macro: { p: [30, w * 0.3, 118], t: [8, w * 0.22, 14], mm: 70, f: 106 }, left: { p: [-150, w * 0.9, 260], t: [-25, w * 0.65, 0], mm: 50, f: 290 },
});
/** Trunks that leave the picture go on far above the tank and fade into the dark (wood.js), so that nobody who steps back sees sawn-off tops. */
const onUp = (w) => {
  const [a, b] = w.pts.slice(-2); if (b[1] < 150) return [];
  const k = Math.min(0.25, Math.hypot(b[0] - a[0], b[2] - a[2]) / (b[1] - a[1])) / Math.max(1e-6, Math.hypot(b[0] - a[0], b[2] - a[2])), on = (h, r) => [b[0] + (b[0] - a[0]) * k * h, b[1] + h, b[2] + (b[2] - a[2]) * k * h, b[3] * r];
  return [{ id: `${w.id}^`, solo: true, coarse: true, gnarl: 0.4, wander: 0, pts: [on(-20, 0.94), on(20, 0.94), on(110, 0.9), on(240, 0.8)] }];
};
export const base = (o) => ({
  openFloor: true, seed: 7,
  land: { poly: far, points: [[900, 900, 60], [910, 910, 60]] }, path: [[900, 900, 1], [901, 901, 1]], clearing: [[900, 900, 1], [901, 901, 1]],
  cave: { p: [900, 900], yaw: 0, rise: 0 }, rocks: [], wood: [], back: { wood: [], hollows: [], seep: [] }, seep: [], lanes: {},
  spots: { archFloor: [0, 10, 0], cave: [30, 10, 0], knot: [0, 40, 0] },
  ...o, zones: { ...zones, ...(o.zones || {}) },
  views: { ...views((o.water ?? 6.6) * 10), ...(o.views || {}) },
  ...(o.tall ? { wood: [...o.wood.map((w) => (w.pts.at(-1)[1] < 150 ? w : { ...w, tip: 'open' })), ...o.wood.flatMap(onUp)] } : {}),
});
export { rng };
/** The light of a tank: its own warmth and level, on which the sliders of the visitor go on top, and glows that go out with the lamps. */
export const kelvinLook = (warmth, level, f) => (U, lights) => {
  f(U);
  const P = (k) => Object.getOwnPropertyDescriptor(lights, k), w = P('warmth'), l = P('level'), glow = [U.backPool, U.backWash].map((u) => [u.value, u.value.clone()]), setHour = lights.setHour;
  let own = 0, factor = 1;
  lights.setHour = function (h) { setHour.call(lights, h); const d = Math.max(0.03, lights.daylight) * factor; for (const [c, full] of glow) c.copy(full).multiplyScalar(d); };
  Object.defineProperty(lights, 'warmth', { get: () => own, set(v) { own = v; w.set.call(lights, Math.max(-1.3, Math.min(1.3, v + warmth))); } });
  Object.defineProperty(lights, 'level', { get: () => factor, set(v) { factor = v; l.set.call(lights, v * level); } });
  lights.warmth = 0; lights.level = 1;
};
// Trunk with buttress roots: x, z foot; r radius; lean per 100 cm; n roots
export function trunk(id, x, z, r, { bed = 8, top = 150, lean = [0, 0], n = 5, spread = 3, seed = 1, y0 = 0, bend = 4, front = false } = {}) {
  const q = rng(seed * 77 + 3), out = [], at = (y) => { const t = (y - bed) / 100; return [x + lean[0] * t * 100 + Math.sin(t * 3 + seed) * bend * t, y, z + lean[1] * t * 100 + Math.cos(t * 2.3 + seed) * bend * 0.5 * t]; };
  const ys = [bed + r * 1.6, bed + 30, bed + 62, bed + 95, top];
  out.push({ id, pts: ys.map((y, i) => [...at(y), r * (1.12 - 0.1 * i)]), gnarl: 0.85, wander: 0.35 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + q() * 0.7 + (front ? 0.4 : 0), l = r * spread * (0.75 + q() * 0.6), c = Math.cos(a), s = Math.sin(a), h = r * (1.5 + q() * 1.6), p = at(bed + h);
    const lim = (v, m) => Math.max(-m, Math.min(m, v));
    out.push({ id: `${id}r${i}`, pts: [[p[0], bed + h + r * 0.6, p[2], r * 0.62], [p[0] + c * r * 0.95, bed + h * 0.55, p[2] + s * r * 0.95, r * 0.46], [lim(x + c * l * 0.6, 117), bed + r * 0.22, lim(z + s * l * 0.6, 43), r * 0.28], [lim(x + c * l, 118), bed - 4, lim(z + s * l, 44), r * 0.1]] });
  }
  return out;
}
/** Height of the bed at a place, read from a tank's own table, for wood that follows the ground. All in centimetres. */
export const level = (bed) => (x, z) => {
  const zs = [...bed.z].reverse(), rows = [...bed.y].reverse(), at = (A, v) => { let i = 0; while (i < A.length - 2 && v > A[i + 1]) i++; const t = Math.max(0, Math.min(1, (v - A[i]) / (A[i + 1] - A[i]))); return [i, t]; };
  const [i, a] = at(bed.x, x), [j, b] = at(zs, z), f = (r) => rows[r][i] * (1 - a) + rows[r][i + 1] * a; return f(j) * (1 - b) + f(j + 1) * b;
};
/** Swamp tree: a slim post that breaks up above the ground into many separate roots, which arch out, fork and dive into the mud. on: height where the post ends. */
export function stilt(id, x, z, r, { bed = 8, on = 24, top = 165, lean = [0, 0], n = 9, spread = 3.4, seed = 1, bend = 3, floor = null } = {}) {
  const q = rng(seed * 131 + 7), out = [], at = (y) => { const t = (y - bed) / 100; return [x + lean[0] * t * 100 + Math.sin(t * 3.4 + seed * 1.7) * bend, y, z + lean[1] * t * 100 + Math.cos(t * 2.6 + seed) * bend * 0.5]; }, lim = (v, m) => Math.max(-m, Math.min(m, v));
  out.push({ id, pts: [on - r * 0.8, on + r, on + 24, on + 52, on + 84, top].map((y, i) => [...at(y), r * [0.72, 1.05, 0.98, 0.9, 0.84, 0.76][i]]), gnarl: 0.8, wander: 0.45 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + (q() - 0.5) * 0.7, c = Math.cos(a), s = Math.sin(a), l = r * spread * (0.6 + q() * 0.75) + 4, h = on + r * (0.2 + q() * 1.9), p = at(h), w = r * (0.2 + 0.14 * q()), kx = (q() - 0.5) * l * 0.35, kz = (q() - 0.5) * l * 0.35, e = [lim(x + c * l, 117), bed - 5, lim(z + s * l, 43)], m = [lim(p[0] + c * (r + l * 0.42) + kx, 117), bed + (h - bed) * 0.62, lim(p[2] + s * (r + l * 0.42) + kz, 43)];
    out.push({ id: `${id}r${i}`, gnarl: 0.7, pts: [[p[0] + c * r * 0.45, h + r * 0.5, p[2] + s * r * 0.45, w * 1.1], [p[0] + c * r * 1.15, h - r * 0.05, p[2] + s * r * 1.15, w], [...m, w * 0.82], [lim((m[0] + e[0] * 2) / 3, 117), bed + (h - bed) * 0.16, lim((m[2] + e[2] * 2) / 3, 43), w * 0.66], [...e, w * 0.5]] });
    if (q() < 0.55) { const b = a + (q() < 0.5 ? 1 : -1) * (0.4 + q() * 0.5), l2 = l * (0.8 + q() * 0.4); out.push({ id: `${id}f${i}`, gnarl: 0.6, pts: [[...m, w * 0.55], [lim(m[0] + Math.cos(b) * l2 * 0.35, 117), bed + (h - bed) * 0.34, lim(m[2] + Math.sin(b) * l2 * 0.35, 43), w * 0.45], [lim(m[0] + Math.cos(b) * l2 * 0.62, 117), bed - 4, lim(m[2] + Math.sin(b) * l2 * 0.62, 43), w * 0.3]] }); }
  }
  if (floor) { // finger-thick roots leave the feet of the big ones, creep over the ground, rise in a knee here and there, and fork twice
    const q = rng(seed * 57 + 11), crawl = (key, p, a, l, w, forks) => {
      const pts = [[...p, w]]; let [px, , pz] = p, b = a;
      for (let i = 1; i <= 5; i++) {
        b += (q() - 0.5) * 0.9; px = lim(px + Math.cos(b) * l * 0.2, 116); pz = lim(pz + Math.sin(b) * l * 0.2, 42.5);
        const e = w * (1 - 0.13 * i); pts.push([px, floor(px, pz) + (i === 5 ? -2 : e * 0.7 + 0.7 + (q() < 0.42 ? 1.6 + 3 * q() : 0)), pz, e]);
        if (forks && i === (forks === 2 ? 2 : 3) && q() < 0.85) crawl(`${key}${i}`, pts.at(-1).slice(0, 3), b + (q() < 0.5 ? 1 : -1) * (0.5 + 0.5 * q()), l * (0.5 + 0.35 * q()), e * 0.75, forks - 1);
      }
      out.push({ id: `${id}~${key}`, solo: true, thin: true, gnarl: 0.6, wander: 0.3, pts });
    };
    const m = 8 + Math.round(q() * 4);
    for (let i = 0; i < m; i++) { const a = (i / m) * 6.283 + q() * 0.5, d = r * (1.1 + 0.9 * q()), X = lim(x + Math.cos(a) * d, 115), Z = lim(z + Math.sin(a) * d, 42); crawl(i, [X, floor(X, Z) + 1 + r * 0.35 * q(), Z], a, 16 + 3 * r * (0.7 + 0.6 * q()), 0.95 + 0.75 * q(), 2); }
  }
  return out;
}
