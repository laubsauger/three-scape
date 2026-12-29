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
export const base = (o) => ({
  openFloor: true, seed: 7,
  land: { poly: far, points: [[900, 900, 60], [910, 910, 60]] }, path: [[900, 900, 1], [901, 901, 1]], clearing: [[900, 900, 1], [901, 901, 1]],
  cave: { p: [900, 900], yaw: 0, rise: 0 }, rocks: [], wood: [], back: { wood: [], hollows: [], seep: [] }, seep: [], lanes: {},
  spots: { archFloor: [0, 10, 0], cave: [30, 10, 0], knot: [0, 40, 0] },
  ...o, zones: { ...zones, ...(o.zones || {}) },
  views: { ...views((o.water ?? 6.6) * 10), ...(o.views || {}) },
});
export { rng };
/** The light of a tank: its own warmth and level, on which the sliders of the visitor go on top, and glows that go out with the lamps. */
export const kelvinLook = (warmth, level, f) => (U, lights) => {
  f(U);
  const P = (k) => Object.getOwnPropertyDescriptor(lights, k), w = P('warmth'), l = P('level'), glow = [U.backPool, U.backWash].map((u) => [u.value, u.value.clone()]), setHour = lights.setHour;
  let own = 0, factor = 1;
  lights.setHour = function (h) { setHour.call(lights, h); const d = Math.max(0.05, lights.daylight) * factor; for (const [c, full] of glow) c.copy(full).multiplyScalar(d); };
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
