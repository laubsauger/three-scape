import { base, kelvinLook, rng } from './common.js';
// Far From Here: a shallow plum-coloured sea on the moon of a far planet, under air so heavy that animals float in it.
// One rule holds it together: nothing that lives here has an end. A plant leaves the ground and comes back to it, an animal is a ring with an open middle,
// and what they leave behind when they die are arches and rings. The sea swallows green, and green is the light they speak in, so whatever they say is said close by.
const BX = [-120, -80, -40, 0, 40, 80, 120], BZ = [45, 20, 0, -22, -45], BY = [[8, 7, 5, 4, 3.5, 5, 7], [13, 11, 7, 4.5, 5, 9, 12], [19, 16, 10, 6, 8, 14, 17], [25, 21, 14, 9, 13, 19, 23], [30, 26, 19, 14, 18, 24, 29]];
const bedAt = (x, z) => { x = Math.max(-119.9, Math.min(119.9, x)); z = Math.max(-44.9, Math.min(44.9, z)); let i = 0, j = 0; while (i < 5 && x > BX[i + 1]) i++; while (j < 3 && z < BZ[j + 1]) j++; const u = (x - BX[i]) / (BX[i + 1] - BX[i]), v = (z - BZ[j]) / (BZ[j + 1] - BZ[j]); return (BY[j][i] * (1 - u) + BY[j][i + 1] * u) * (1 - v) + (BY[j + 1][i] * (1 - u) + BY[j + 1][i + 1] * u) * v; };
const wood = [], q = rng(77), lim = (v, m) => Math.max(-m, Math.min(m, v));
/** An arch, grown out of strands that wind about each other, melt together and part again, and come down each on a foot of its own.
 *  A, B: where it stands; H: height of its crown; skew: how far the crown leans along it, bow: across it. */
function arch(id, A, B, H, { n = 6, r = 4, gap = 4, twist = 2.6, skew = 0, bow = 0, splay = 2.6, bridges = 0, from = 0, to = 1, steps = 15 } = {}) {
  const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L], f = [-e[1], e[0]], all = [], o1 = q() * 6.283; // o1: where along the arch its strands part
  const mid = (t) => { const a = Math.PI * t, s = Math.sin(a), k = -Math.cos(a) * 0.5, y0 = bedAt(A[0], A[1]) * (1 - t) + bedAt(B[0], B[1]) * t, u = k * L + skew * s * s, w = bow * s; return [(A[0] + B[0]) / 2 + e[0] * u + f[0] * w, y0 + (H - y0) * s ** 0.82, (A[1] + B[1]) / 2 + e[1] * u + f[1] * w]; };
  for (let i = 0; i < n; i++) {
    const ph = (i / n) * 6.283 + (q() - 0.5) * 0.8, own = [1.55, 1.0, 0.85, 0.55, 0.45, 0.35][i % 6] * (0.92 + 0.16 * q()), w1 = q() * 9, w2 = 1.6 + q() * 1.8, pts = [];
    for (let k = 0; k <= steps; k++) {
      const t = from + (to - from) * (k / steps), s = Math.sin(Math.PI * Math.min(1, Math.max(0, t))), c = mid(t), c1 = mid(Math.min(1, t + 0.01)), c0 = mid(Math.max(0, t - 0.01)), T = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], tl = Math.hypot(...T);
      const N = [-(T[1] / tl) * e[0], (T[0] * e[0] + T[2] * e[1]) / tl, -(T[1] / tl) * e[1]]; // in the plane of the arch, outwards
      const foot = (1 - s) ** 3, a = ph + twist * Math.PI * t, part = 0.45 + 1.0 * Math.max(0, Math.sin(o1 + t * 9.5)) ** 1.5, d = gap * ((0.62 + 0.38 * Math.sin(w1 + t * 6.283 * w2)) * part + splay * foot), ca = Math.cos(a) * d, sa = Math.sin(a) * d;
      const p = [c[0] + N[0] * ca + f[0] * sa, c[1] + N[1] * ca * (1 - foot * 0.6), c[2] + N[2] * ca + f[1] * sa];
      const rr = r * own * (0.66 + 0.24 * Math.sin(w1 * 2 + t * 11) * s + 0.2 * foot);
      if (t <= 0.001 || t >= 0.999) p[1] = bedAt(p[0], p[2]) - 5;
      pts.push([lim(p[0], 117), p[1], lim(p[2], 42), rr]);
    }
    all.push(pts); wood.push({ id: `${id}${i}`, group: id, pts });
  }
  for (let i = 0; i < bridges; i++) { // thin loops that leave one strand and come back to another
    const a = all[(q() * n) | 0], b = all[(q() * n) | 0], k = 2 + ((q() * (steps - 6)) | 0), l = k + 2 + ((q() * 2) | 0), P = a[k], Q = b[l], o = [(q() - 0.5) * 2, 0.4 + q() * 0.5, (q() - 0.5) * 2.4], h = r * (2 + 1.7 * q());
    const at = (t) => { const s = Math.sin(Math.PI * t) * h; return [P[0] + (Q[0] - P[0]) * t + o[0] * s, P[1] + (Q[1] - P[1]) * t + o[1] * s, lim(P[2] + (Q[2] - P[2]) * t + o[2] * s, 42), r * (0.26 + 0.2 * Math.abs(2 * t - 1) ** 2)]; };
    wood.push({ id: `${id}b${i}`, group: id, pts: [0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map(at) });
  }
}
arch('A', [-80, 8], [36, -14], 95, { n: 6, r: 3.2, gap: 5.4, twist: 1.5, skew: -24, bow: 6, splay: 1.9, bridges: 6 }); // the one everything looks up to: steep on the left, a long way down on the right
arch('M', [82, -20], [111, 12], 36, { n: 4, r: 2.1, gap: 2.6, twist: 2.2, skew: 5, bow: -4, splay: 1.8, bridges: 3 }); // answers it, wholly under water, seen from its narrow side
arch('C', [-104, 22], [-80, 31], 21, { n: 4, r: 1.5, gap: 1.9, twist: 2, skew: -2, splay: 2.2, bridges: 2 }); // a young one
arch('D', [-113, -37], [-66, -41], 48, { n: 3, r: 1.5, gap: 2.2, twist: 2.4, skew: 6, splay: 2.2, bridges: 2 }); // far ones, half lost in the haze
arch('E', [76, -42], [114, -38], 72, { n: 4, r: 1.5, gap: 2.2, twist: 2.4, skew: -8, splay: 2.2, bridges: 2 });
{ // an old one that fell long ago: a ring that leans back out of the sand, its front edge buried
  const o = [60, 20], R = 13, n = 4;
  for (let i = 0; i < n; i++) { const pts = [], w = q() * 9; for (let k = 0; k <= 16; k++) { const a = (k / 16) * 6.283, b = a + (i / n) * 6.283, up = 0.5 - 0.5 * Math.sin(a), x = o[0] + Math.cos(a) * (R + Math.cos(b) * (1.6 + 0.9 * Math.sin(a * 2 + i))), z = o[1] + Math.sin(a) * R * 0.62 + Math.sin(b * 1.0) * 1.2; pts.push([x, bedAt(o[0], o[1]) - 9.5 + 17.5 * up + Math.sin(b) * 1.5 + Math.cos(a) * 1.5, z, [1.5, 1.0, 0.65, 0.45][i] * (1 + 0.2 * Math.sin(w + a * 2))]); } wood.push({ id: `R${i}`, group: 'R', ring: true, dead: 1, pts }); }
}
const day = kelvinLook(0.05, 1.25, (U) => { U.godray.value = 1.6; U.mist.value = 0.00001; U.halo.value = 0.35; U.backSky.value = 1; U.backPool.value.setRGB(0.33, 0.3, 0.095); U.backAt.value.set(-2.0, 6.1, 0); U.backReach.value.set(6.2, 3.9, 0); U.backWash.value.setRGB(0.042, 0.021, 0.098); });
export default base({
  name: 'Far From Here', water: 5.9, hour: 14, pace: 0.62, washTop: 0, openSea: [9, 3.6, 1.9],
  words: { hardscape: 'Rings are growing out of the sand.', aquatic: 'The plants are finding their way back down.', life: 'Something is waking up.', light: 'A red star is rising.' },
  views: {
    home: { p: [-96, 47, 300], t: [1, 47, 0], mm: 37, f: 300 }, near: { p: [-20, 27, 168], t: [-14, 25, 8], mm: 54, f: 158 }, crossing: { p: [-52, 66, 190], t: [-20, 60, 0], mm: 60, f: 195 },
    inside: { p: [70, 25, 39], t: [2, 24, -16], mm: 31, f: 72 }, macro: { p: [2, 17, 112], t: [6, 12, 14], mm: 62, f: 100 }, left: { p: [118, 40, 275], t: [-4, 45, 0], mm: 38, f: 290 },
  },
  bed: { x: BX, z: BZ, y: BY }, bedAt,
  path: [[-119, 0, 70], [119, 0, 70]], rocks: [], wood, sand: true, rubble: 0, litter: 0, leaves: 0, floaters: 0, frogbit: 0, pearls: 0, sandTone: [0.22, 0.4, 0.44], paneTint: [1.5, 1.2, 1.5],
  glade: [[74, 45, 17], [40, 30, 16], [6, 16, 13], [-16, 2, 11], [-24, -14, 8], [-10, -30, 5], [6, -44, 4]], // open sand: from the front right through the great arch and out behind it: x, z, half width
  breathers: [[-53, 27, 5.4], [47, 6, 4.8], [27, 37, 3.6]], // x, z, size
  noEpi: true, epi: { anub: 0, buce: 0, bolb: 0, wood: 0, stone: 0, tufts: 0, sprigs: 0 },
  chemistry: { absorb: [0.05, 0.064, 0.024], scatter: 0.0014, haze: [0.12, 0.075, 0.28] },
  look: (U, lights) => { day(U, lights); const set = lights.setHour; lights.setHour = function (h) { // night here is the light of the great planet it circles: dim, but never gone
    set.call(this, h); { const f = U.fillColor.value; f.setRGB(f.r * 0.9, f.g * 2.3, f.b * 2.1); } /* the giant's light rims whatever stands at the back and the ends */ const n = lights.night, k = U.keyColor.value, s = U.skyColor.value; s.multiplyScalar(0.62 - 0.22 * n); k.multiplyScalar(1.18 - 0.38 * n); /* less light from everywhere, more from the two suns: shadows with an edge. The night is dark enough for what lives in it to be seen by its own light */ const l = (k.r + k.g + k.b) / 3, m = (s.r + s.g + s.b) / 3; U.godray.value = 1.6 + 0.3 * n; k.lerp({ r: l * 3.2, g: l * 3.2, b: l * 4.8 }, n * 0.9); s.lerp({ r: m * 0.7, g: m * 0.6, b: m * 1.15 }, n * 0.9); U.halo.value = 0.35 - 0.27 * n; U.mist.value = 0.00001; U.backWash.value.lerp({ r: 0.0062, g: 0.0036, b: 0.0125 }, n); U.backPool.value.lerp({ r: 0.009, g: 0.006, b: 0.0042 }, n);
    const e = Math.exp(-(((h - 19.2) / 1.2) ** 2)) + Math.exp(-(((h - 6.8) / 0.9) ** 2)) * 0.7; // the star sinks: a low red light from behind through the arch
    k.lerp({ r: Math.max(l, 0.55) * 2.9, g: Math.max(l, 0.55) * 1.08, b: Math.max(l, 0.55) * 0.42 }, e * 0.95); s.lerp({ r: m * 0.75, g: m * 0.42, b: m * 0.85 }, e * 0.8); U.godray.value += 1.5 * e; U.backPool.value.lerp({ r: 0.36, g: 0.2, b: 0.04 }, e * 0.8); U.backAt.value.y = 6.1 + 0.6 * e; U.backWash.value.lerp({ r: 0.1, g: 0.026, b: 0.05 }, e * 0.85);
  }; lights.setHour(lights.hour); },
  detail: 1.15,
  rig: { lamps: [ // two suns: the red dwarf, low behind the right shoulder, and the giant this moon circles, which throws a cold green light back from the left. Every shadow has a second colour in it
    { x: 9.5, z: -8, power: 5.2, aim: [-3.2, 4.6, 0], cone: [7, 24], tint: [1.22, 0.96, 0.62] },
    { x: -9.5, z: -7, power: 3.1, aim: [1.5, 1.6, 1.6], cone: [6, 19], tint: [0.5, 1.02, 0.98] },
    { x: -2, z: 8, power: 0.5, aim: [0, 2.6, 0], cone: [20, 40], tint: [0.72, 0.98, 1.1] }] },
  plant() {}, settle: 240,
  modules: {
    hardscape: () => import('../far/grown.js').then((m) => m.buildGround),
    aquatic: () => import('../far/flora.js').then((m) => m.buildFlora),
    emersed: () => Promise.resolve(() => {}),
    life: () => import('../far/life.js').then((m) => m.buildLife),
  },
});
