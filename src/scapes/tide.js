import { base, kelvinLook, rng } from './common.js';
// Low Tide: a mangrove strides over the waterline on stilts, a mud bank behind it, the sun low behind the leaves.
const wood = [], crowns = [], cl = (v, m) => Math.max(-m, Math.min(m, v));
// h: where trunk and stilts meet; reach of the stilts; n first roots, each of which forks again and again as it steps outwards.
const tree = (id, x, z, r, h, n, reach, seed, lean, top, k) => {
  const q = rng(seed), T = (t) => [x + lean * top * t + Math.sin(t * 4 + seed) * r * 0.8, h - 4 + (top + 4) * t, z - 7 * t];
  wood.push({ id: `${id}T`, gnarl: 0.75, pts: [[...T(0), r * 0.92], [...T(0.22), r], [...T(0.5), r * 0.84], [...T(0.78), r * 0.62], [...T(1), r * 0.4]] });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + q() * 0.6, l = reach * (0.45 + q() * 0.75), c = Math.cos(a), s = Math.sin(a) * 0.62, y0 = h + (q() - 0.36) * 44 * k, rr = r * (0.17 + q() * 0.13), X = (t) => cl(x + lean * (y0 - h) + c * l * t, 117), Z = (t) => cl(z + s * l * t, 43), b = 0.62 + q() * 0.2;
    wood.push({ id: `${id}S${i}`, gnarl: 0.7, wander: 0.5, pts: [[X(0), y0, Z(0), rr * 1.15], [X(0.32), y0 + 2 * k, Z(0.32), rr], [X(b), y0 * 0.72, Z(b), rr * 0.8], [X(0.93), y0 * 0.36, Z(0.93), rr * 0.66], [X(1), -2, Z(1), rr * 0.6]] });
    for (let j = 0, m = 1 + (q() * 2.6 | 0); j < m; j++) { const u = 0.35 + 0.5 * q(), e = u + 0.18 + 0.3 * q(), dz = (q() - 0.5) * 26 * k, y1 = y0 * (u < b ? 0.98 - 0.26 * (u / b) ** 2 : 0.6), w = rr * (0.3 + 0.35 * q());
      wood.push({ id: `${id}U${i}${j}`, solo: true, gnarl: 0.7, wander: 0.5, pts: [[X(u), y1, Z(u), w], [X((u + e) / 2), y1 * 0.97, cl(Z((u + e) / 2) + dz * 0.5, 43), w * 0.95], [X(e), y1 * 0.55, cl(Z(e) + dz, 43), w * 0.85], [X(e + 0.05), -2, cl(Z(e) + dz * 1.1, 43), w * 0.75]] }); }
  }
  // Boughs carry the crown in separate layers, with air between them.
  for (let i = 0, m = Math.round(9 * k + 3); i < m; i++) { const t = 0.42 + 0.58 * (i / (m - 1)), p = T(t), a = i * 2.4 + q(), l = (34 + 26 * q()) * k * (1.25 - 0.55 * t), e = [cl(p[0] + Math.cos(a) * l, 112), p[1] + (7 + 9 * q()) * k, cl(p[2] + Math.sin(a) * l * 0.55, 40)];
    wood.push({ id: `${id}B${i}`, solo: true, gnarl: 0.6, pts: [[...p, r * 0.36], [(p[0] + e[0]) / 2 + 3 * q(), (p[1] + e[1]) / 2 + 3 * k, (p[2] + e[2]) / 2, r * 0.24], [...e, r * 0.09]] });
    crowns.push([e[0], e[1] + 1, e[2], (12 + 7 * q()) * (0.45 + 0.55 * k), k], [(p[0] + 2 * e[0]) / 3, (p[1] + 2 * e[1]) / 3 + 5 * k, (p[2] + 2 * e[2]) / 3 + 4, (9 + 5 * q()) * (0.45 + 0.55 * k), k]); }
  if (k > 0.8) for (let i = 0; i < 9; i++) { const u = 10 + 38 * q(), s = i % 2 ? 1 : -1, y = h + 34 + 22 * q(), z1 = cl(z + (q() - 0.5) * 34, 40); wood.push({ id: `${id}H${i}`, solo: true, gnarl: 0.5, wander: 0.4, pts: [[x + s * u, y, z1, 0.55], [x + s * u + 1.5, y * 0.75, z1 + 1, 0.6], [x + s * u + 0.5, 44 + 14 * q(), z1 + 2, 0.75]] }); }
};
tree('A', -34, -6, 5.2, 63, 34, 60, 5, 0.1, 84, 1); tree('B', 66, -26, 2.9, 53, 20, 32, 9, -0.12, 62, 0.62); tree('C', -101, -33, 2.2, 63, 12, 20, 12, 0.08, 46, 0.42); tree('D', 22, -41, 1.5, 47, 9, 13, 14, 0.05, 34, 0.27); tree('E', 104, -40, 1.7, 59, 9, 13, 17, -0.05, 36, 0.3);
// Behind them the shore goes on: a thicket of slim stems, so that nobody looks through to the back pane.
for (let i = 0, q = rng(61); i < 15; i++) tree(`Z${i}`, -114 + i * 16 + 7 * q(), -42 + 5 * q(), 0.8 + 0.7 * q(), 56 + 12 * q(), 5, 11, 70 + i, (q() - 0.5) * 0.16, 40 + 14 * q(), 0.24);
export default base({
  name: 'Low Tide', water: 4.4, hour: 17.2, shore: true,
  views: { home: { p: [128, 44, 285], t: [-10, 50, 0], mm: 38, f: 300 }, left: { p: [-150, 52, 270], t: [-25, 48, 0], mm: 46, f: 300 }, near: { p: [40, 46, 200], t: [36, 38, 15], mm: 56, f: 175 }, mud: { p: [-66, 68, 118], t: [-73, 50, -4], mm: 62, f: 122 } },
  bed: { x: [-120, -80, -40, 0, 40, 80, 120], z: [45, 20, 0, -22, -45], y: [[10, 8, 5, 4, 4, 5, 7], [28, 22, 11, 6, 6, 8, 15], [46, 44, 21, 10, 8, 16, 38], [47.5, 47, 38, 18, 14, 40, 47], [50, 49, 47, 34, 32, 47, 49]] },
  // The bank is flat, just out of the water, and the ebb has cut runnels into it that never quite dry
  creeks: [[[-119, -30, 2.4, 3], [-104, -21, 2.8, 3.6], [-93, -27, 3, 4], [-80, -16, 3.6, 5], [-66, -13, 4.5, 6], [-54, -2, 6, 6]], [[-112, 2, 1.8, 2.6], [-101, -8, 2.2, 3.2], [-93, -27, 2.6, 4]], [[-84, -40, 1.8, 2.6], [-80, -28, 2.2, 3.4], [-80, -16, 2.8, 4.4]], [[119, -20, 2, 3], [108, -27, 2.6, 4], [97, -21, 3.2, 5], [84, -24, 4, 6], [72, -14, 6, 6]], [[104, -42, 1.8, 3], [108, -27, 2.2, 3.6]]],
  path: [[-900, -900, 1], [-890, -900, 1]], mud: true, // mud from the floor to the top, no sand
  rocks: [], wood, rubble: 0, litter: 30, leaves: 1, floaters: 0, pearls: 0, woodTint: [0.56, 0.5, 0.44], bark: 1, soft: 0.85, flood: 5.3,
  epi: { anub: 0, buce: 0, bolb: 0, wood: 0, stone: 0, tufts: 0, sprigs: 0 }, noEpi: true,
  chemistry: { absorb: [0.04, 0.011, 0.02], scatter: 0.0033, haze: [0.17, 0.33, 0.25] },
  look: kelvinLook(0.35, 1.3, (U) => { U.halo.value = 0.4; U.mist.value = 0.00008; U.godray.value = 1.5; U.backSky.value = 1; U.backPool.value.setRGB(0.3, 0.235, 0.15); U.backAt.value.set(-3.5, 6.6, 0); U.backReach.value.set(15, 5.5, 0); /* a pale, misty evening */ }),
  rig: { lamps: [
    { x: -17, z: -7, power: 2.6, aim: [0, 3.6, 0], cone: [15, 27], tint: [1.25, 0.92, 0.55] }, // the low sun, behind the leaves
    { x: 9, z: 5, power: 2.3, aim: [1, 1.2, 0], cone: [20, 40], tint: [1.0, 0.98, 0.95] },
    { x: 13, z: -6, power: 0.9, aim: [6, 3, 0], cone: [12, 30], tint: [1.2, 0.9, 0.6] }] },
  plant() {},
  twigs({ twig, r, ground, Vector3 }) { // breathing roots stand in fields, dense near the trees
    for (let i = 0, t = 0; i < 230 && t < 9000; t++) { const x = (r() * 2 - 1) * 11.6, z = (r() * 2 - 1) * 4.2, y = ground.bed(x, z), f = Math.sin(x * 1.3) + Math.cos(z * 1.7 + x) + (x < 1 ? 0.5 : 0); if (y < 1.1 || f < 0.8 + 0.6 * r()) continue; twig(new Vector3(x, y - 0.12, z), new Vector3((r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25), 0.25 + r() * 0.6, 0.022 + r() * 0.022, { kink: 0.1, step: 0.12, flare: 0.3 }); i++; }
  },
  async dry(world) {
    const P = await import('./parts.js'), E = await import('../plants/em_plants.js'), { plantMaterial } = await import('../plants/em_mat.js'), { placeMatrix } = await import('../plants/leaf.js'), r = rng(77), g = world.ground, { Matrix4: M4, Vector3: V, Quaternion: Q, hex } = P, UP = new V(0, 1, 0);
    const mat = plantMaterial({ name: 'mangrove', move: { lean: 0.06, bob: 0.08, give: 80, most: 0.9 }, dark: 0x1c3a1a, mid: 0x305624, light: 0x466e2c, young: 0x6c843a, old: 0x96762c, back: 0x5c7638, stem: 0x7a4a30, trans: 0.7, rough: 0.6, gloss: 0.3, gain: 0.5, vein: 'pinnate', veinN: 9, veinTint: 0x6f8a48, veinAmt: 0.16 });
    const vs = [0, 1, 2, 3].map(() => E.rosette(r, { leaves: 8, petiole: 0.07, len: 0.36, w: 0.085, prof: 'ovate', ruf: 0.02, fold: 0.2, rise: 1.0, droop: 0.8, creep: 0.1, stem: 0.008 })), items = [[], [], [], []], pods = [];
    for (const [X, Y, Z, R0, k] of crowns) { const cx = X / 10, cy = Y / 10, cz = Z / 10, R = R0 / 10, sc = 0.55 + 0.45 * k, n = Math.round(46 * (R / sc) ** 1.6 / 1.6);
      for (let i = 0; i < n; i++) { const a = r() * 6.28, b = Math.acos(1 - 1.7 * r()), q = R * (0.35 + 0.65 * Math.sqrt(r())), d = [Math.sin(b) * Math.cos(a), Math.cos(b) * 0.85, Math.sin(b) * Math.sin(a) * 0.8], p = [cx + d[0] * q, cy + d[1] * q - 0.25 * q * q, cz + d[2] * q]; if (p[1] < 5.55 + 0.06 * r() || P.noise3(p[0] * 0.9, p[1] * 1.5, p[2] * 0.9 + 7) < 0.4 /* sky between the boughs */ || (Math.abs(p[0] - 2.1) < 1.3 && p[1] < 9.6 && r() < 0.85) /* light between the two trees */ || Math.abs(p[2]) > 4.25 || Math.abs(p[0]) > 11.7) continue; items[(r() * 4) | 0].push(placeMatrix(p, [d[0] * 0.8, 0.8 + d[1], d[2] * 0.8 + 0.1], r() * 6.28, sc * (0.75 + r() * 0.5))); if (i % 4 === 0) world.occ.splat(...p, 0.35, 0.16, [0.09, 0.16, 0.03]); }
      if (k > 0.5) for (let i = 0; i < 3; i++) if (r() < 0.6) pods.push(new M4().compose(new V(cx + (r() - 0.5) * R, cy - 0.12, cz + (r() - 0.5) * R), new Q().setFromAxisAngle(new V(1, 0, 0), (r() - 0.5) * 0.2), new V(1, 0.7 + r() * 0.6, 1).multiplyScalar(sc))); }
    // The back wall is planted all the way up: leaves in drifts, thin where the sun stands, down to the line the high tide allows
    for (let i = 0, t = 0; i < 1700 && t < 20000; t++) { const x = (r() * 2 - 1) * 11.7, y = 5.4 + 5.7 * r(), z = -4.25 + 1.5 * r() ** 2, sun = Math.exp(-(((x + 3) / 3.2) ** 2) - ((y - 7.6) / 2.2) ** 2), n = P.noise3(x * 0.55, y * 0.75, z * 0.5) * 0.65 + P.noise3(x * 1.7, y * 1.9, 5) * 0.35; if (n < 0.4 + 0.22 * Math.exp(-(((x - 2.1) / 1.7) ** 2)) + 0.3 * sun + 0.03 * (y - 6) + 0.14 * Math.max(0, Math.abs(x) - 9.6)) continue; items[i % 4].push(placeMatrix([x, y, z], [(r() - 0.5) * 0.9, 0.7, 0.35 + r() * 0.5], r() * 6.28, 0.42 + r() * 0.4)); if (i % 5 === 0) world.occ.splat(x, y, z, 0.4, 0.14, [0.07, 0.12, 0.03]); i++; }
    for (let i = 0, t = 0; i < 60 && t < 2000; t++) { const x = (r() * 2 - 1) * 11.3, z = (r() * 2 - 1) * 4, y = g.bed(x, z); if (y < 3.7 || world.solid(x, y + 0.2, z) < 0.12) continue; items[i % 4].push(placeMatrix([x, y + 0.02, z], [0.1, 1, 0.15], r() * 6.28, 0.5 + r() * 0.6)); i++; } // seedlings
    vs.forEach((v, i) => world.place(world.instances(v, mat, items[i], null, 40 + i), 'both'));
    const wet = (n, o) => P.painted(n, { rough: 0.32, spec: 0.7, ...o });
    world.place(world.instances(P.tube([[0, 0, 0, 0.012], [0, -0.1, 0, 0.03], [0, -0.2, 0, 0.022], [0.01, -0.55, 0, 0.034], [0.03, -0.95, 0, 0.026], [0.04, -1.12, 0, 0.005]], 7, (s) => (s < 0.4 ? hex(0x5a3a24) : hex(0x6d8238))), wet('pods'), pods, null, 3), 'both');
    // Fallen leaves, yellow first
    P.fall(world, { count: 90, variants: ['ovate', 'broad', 'ovate'].map((s) => P.deadLeaf(s, r, { curl: 0.6, n: 8, m: 4 })), material: P.litterMaterial([0x2a2018, 0x4a3622, 0x7a5a2c, 0xc9a640], 'mangroveLitter'), seed: 8, size: (q) => 0.24 + 0.2 * q(), where: 'both', density: (x, z) => 0.05 + 0.6 * P.ss(1, 0.1, world.solid(x, g.bed(x, z) + 0.2, z)) });
    // Oysters and barnacles hold on where the tide comes and goes
    const shell = (s) => { const q = P.rng(s), rim = [], hub = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283, k = 0.85 + 0.35 * Math.sin(a * 3 + s) * 0.4 + q() * 0.12; rim.push([Math.cos(a) * k * 1.25, 0.12 + 0.35 * q(), Math.sin(a) * k * 0.8]); hub.push([0.2, 0.55, 0]); } rim[12] = rim[0]; return P.sheet(hub, rim, (u, t) => (t > 0.8 ? hex(0x5e5748) : hex(t > 0.5 ? 0x464034 : 0x302c25)), 4); };
    const band = (p, n) => p.y > 2.5 && p.y < 5.3 && n.y < 0.75 && Math.abs(p.z) < 4.3;
    P.perch(world, { count: 1100, seed: 31, accept: (p, n) => band(p, n) && P.noise3(p.x * 1.6, p.y * 1.2, p.z * 1.6) > 0.6, size: (q) => 0.022 + 0.045 * q() ** 1.6, variants: [1, 2, 3].map(shell), material: wet('oyster', { rough: 0.6, spec: 0.3 }), where: 'both' });
    P.perch(world, { count: 1800, seed: 33, accept: (p, n) => band(p, n) && P.noise3(p.x * 1.3 + 9, p.y * 1.5, p.z * 1.3) > 0.45, size: (q) => 0.012 + 0.014 * q(), variants: [P.tube([[0, 0, 0, 1], [0, 0.8, 0, 0.62], [0, 0.95, 0, 0.42], [0, 0.6, 0, 0.15]], 7, (s) => (s < 0.8 ? hex(0x5a5446) : hex(0x1a1712)))], material: wet('barnacle', { rough: 0.7, spec: 0.3 }), where: 'both' });
    // Crab burrows with their chimneys of mud, and the pellets around them
    const mud = wet('casts', { rough: 0.5, spec: 0.5, mottle: 1.6 }), hill = P.tube([[0, -0.1, 0, 1.5], [0, 0.25, 0, 0.95], [0, 0.62, 0, 0.62], [0, 0.7, 0, 0.42], [0, 0.5, 0, 0.26], [0, 0, 0, 0.2]], 12, (s) => (s < 0.65 ? hex(0x3a2a1a) : hex(0x080503))), pellet = P.ball(0, 0.4, 0, 0.55, 0.5, 0.5, hex(0x3d2c1c), 4), H = [], B = [], holes = [];
    for (let i = 0, t = 0; i < 46 && t < 2000; t++) { const x = (r() * 2 - 1) * 11.2, z = (r() * 2 - 1) * 4, y = g.bed(x, z); if (y < 2.4 || world.solid(x, y + 0.1, z) < 0.2) continue; const k = 0.07 + 0.12 * r(), n = g.normal(g.bed, x, z), q = new Q().setFromUnitVectors(UP, new V(...n).lerp(UP, 0.4).normalize()); H.push(new M4().compose(new V(x, y, z), q, new V(k, k * (0.7 + r() * 0.7), k))); holes.push([x, z, k]); for (let j = 0; j < 26; j++) { const a = r() * 6.28, d = k * (1.6 + 3.4 * r()), px = P.cl(x + Math.cos(a) * d, -11.8, 11.8), pz = P.cl(z + Math.sin(a) * d, -4.4, 4.4), s = 0.018 + 0.026 * r(); B.push(new M4().compose(new V(px, g.bed(px, pz), pz), new Q().setFromAxisAngle(UP, a), new V(s, s, s))); } i++; }
    world.place(world.instances(hill, mud, H, null, 4), 'both'); world.place(world.instances(pellet, mud, B, null, 5), 'both', { shadow: false });
    // Fiddler crabs: one big claw, eyes on stalks
    const leg = (s, i) => { const a = (i - 1.5) * 0.42, c = Math.cos(a) * s, d = Math.sin(a); return P.tube([[0.35 * c, 0.42, 0.35 * d + d * 0.3, 0.05], [0.95 * c, 0.78, d * 1.0, 0.055], [1.35 * c, 0.4, d * 1.35, 0.035], [1.5 * c, 0, d * 1.5, 0.012]], 5, () => hex(0x4a3324)); };
    const crab = P.merge([P.tube([[0, 0.48, -0.42, 0.06, 0.2], [0, 0.5, -0.3, 0.22, 0.42], [0, 0.52, 0, 0.27, 0.6], [0, 0.52, 0.28, 0.22, 0.62], [0, 0.5, 0.42, 0.08, 0.5]], 14, (s, a) => (Math.sin(a) > 0.2 ? hex(0x35506a) : hex(0x5a4632))), ...[1, -1].flatMap((s) => [0, 1, 2, 3].map((i) => leg(s, i))),
      ...[0.2, -0.2].flatMap((x) => [P.tube([[x, 0.62, 0.38, 0.025], [x * 1.1, 0.98, 0.42, 0.025]], 5, () => hex(0x8a6a44)), P.ball(x * 1.1, 1.02, 0.42, 0.05, 0.05, 0.05, hex(0x0a0806), 5)]),
      P.tube([[0.42, 0.45, 0.4, 0.09], [0.75, 0.5, 0.72, 0.13], [0.55, 0.58, 1.0, 0.17], [0.1, 0.62, 1.08, 0.22, 0.14], [-0.28, 0.7, 1.05, 0.14, 0.08], [-0.75, 0.66, 0.98, 0.015]], 8, (s) => (s < 0.45 ? hex(0xb0562a) : hex(0xe4d2b0))), P.tube([[-0.02, 0.5, 1.08, 0.1, 0.07], [-0.45, 0.42, 1.04, 0.06], [-0.78, 0.6, 0.98, 0.012]], 6, () => hex(0xe4d2b0)), P.tube([[-0.42, 0.42, 0.4, 0.06], [-0.6, 0.36, 0.66, 0.05], [-0.4, 0.3, 0.8, 0.015]], 5, () => hex(0x9a5a34))]);
    const C = []; for (const [x, z, k] of holes) { const a = r() * 6.28, px = P.cl(x + Math.cos(a) * k * 3.4, -11.5, 11.5), pz = P.cl(z + Math.sin(a) * k * 3.4 + 0.1, -4.2, 4.2), y = g.bed(px, pz); if (y < 4.45 || world.solid(px, y + 0.1, pz) < 0.12 || C.length > 13) continue; const n = new V(...g.normal(g.bed, px, pz)); C.push(new M4().compose(new V(px, y, pz), new Q().setFromUnitVectors(UP, n).multiply(new Q().setFromAxisAngle(UP, (r() - 0.5) * 2)), new V(1, 1, 1).multiplyScalar(0.12 + r() * 0.06))); }
    world.place(world.instances(crab, wet('fiddler', { rough: 0.3 }), C, null, 6), 'both');
    // Mudskippers: eyes on top, propped on their fins
    const body = [[-0.5, 0.17, 0.02], [-0.47, 0.19, 0.075], [-0.4, 0.21, 0.11], [-0.28, 0.215, 0.118], [-0.12, 0.185, 0.1], [0.08, 0.145, 0.08], [0.28, 0.11, 0.058], [0.42, 0.09, 0.038], [0.48, 0.085, 0.03]], ol = hex(0x54482c), bl = hex(0x2a2416), pa = hex(0x9a8a64), sk = (s, a) => (Math.sin(a) < -0.35 ? pa : Math.sin(s * 34 + Math.cos(a) * 1.5) > 0.35 ? bl : ol), bend = (x) => 0.12 * Math.sin((x + 0.5) * 3.4), fin = hex(0x3c5c86), fr = hex(0xc87a3a);
    const skip = P.merge([P.tube(body.map(([x, y, q]) => [x, y, bend(x), q, q * 0.9]), 12, sk), ...[1, -1].flatMap((s) => [P.ball(-0.405, 0.335, bend(-0.4) + s * 0.05, 0.042, 0.042, 0.04, hex(0x6a5a38), 7), P.ball(-0.42, 0.345, bend(-0.4) + s * 0.075, 0.024, 0.026, 0.022, hex(0x060504), 6), P.tube([[-0.24, 0.16, bend(-0.24) + s * 0.08, 0.04], [-0.25, 0.09, bend(-0.24) + s * 0.17, 0.032], [-0.2, 0.012, bend(-0.24) + s * 0.21, 0.028]], 6, () => ol), P.sheet([[-0.27, 0.02, bend(-0.24) + s * 0.2], [-0.2, 0.015, bend(-0.24) + s * 0.19], [-0.13, 0.02, bend(-0.24) + s * 0.17]], [[-0.27, 0.006, bend(-0.24) + s * 0.33], [-0.13, 0.006, bend(-0.24) + s * 0.34], [-0.04, 0.006, bend(-0.24) + s * 0.24]], () => pa, 3)]),
      P.sheet([-0.18, -0.12, -0.06, 0, 0.05].map((x) => [x, 0.27 - (x + 0.18) * 0.3, bend(x)]), [[-0.14, 0.5], [-0.05, 0.47], [0.03, 0.4], [0.09, 0.33], [0.12, 0.25]].map(([x, y]) => [x, y, bend(x)]), (u, t) => (t > 0.7 ? fr : fin), 4), P.sheet([0.12, 0.2, 0.28, 0.36].map((x) => [x, 0.19 - (x - 0.12) * 0.25, bend(x)]), [[0.16, 0.29], [0.26, 0.27], [0.35, 0.23], [0.42, 0.17]].map(([x, y]) => [x, y, bend(x)]), (u, t) => (t > 0.6 ? fr : fin), 3), P.sheet([[0.47, 0.115, bend(0.47)], [0.47, 0.085, bend(0.47)], [0.47, 0.055, bend(0.47)]], [[0.64, 0.17, bend(0.6)], [0.69, 0.09, bend(0.66)], [0.62, 0.02, bend(0.6)]], () => ol, 4)]);
    const K = []; for (const [x, z, yaw, s] of [[-7.3, 1.15, 2.6, 1.15], [-9.3, 0.4, 0.4, 1.0], [-6.5, 0.1, 3.4, 0.9], [-8.4, -1.2, 5.6, 1.05], [9.6, -2.2, 0.5, 0.95], [-10.4, 1.5, 2.2, 0.85]]) { let X = x, Z = z; for (let i = 0; i < 40 && (g.bed(X, Z) < 4.42 || world.solid(X, g.bed(X, Z) + 0.15, Z) < 0.15); i++) { Z -= 0.12; X += (i % 2 ? 1 : -1) * i * 0.05; } const n = new V(...g.normal(g.bed, X, Z)); K.push(new M4().compose(new V(X, g.bed(X, Z), Z), new Q().setFromUnitVectors(UP, n).multiply(new Q().setFromAxisAngle(UP, yaw)), new V(s, s, s))); }
    world.place(world.instances(skip, wet('mudskipper', { rough: 0.22, spec: 0.8, grain: 2.2 }), K, null, 7), 'both');
  },
  // Archerfish hunt under the surface in the part of the hatchetfish: they take the flies that come down. Glassfish hang between the roots.
  shoals: 2, amano: 0, cherry: 0, snails: 0, settle: 90,
  shoalAt: [[3.5, 2.2, 2.4], [-2, 2, 2.8], [0, 2, 2], [0, 2, 2]],
  bands: { cardinal: [1.2, 3.8] },
  fish(F, MOTION, BODY, NAMES) {
    const st = (t) => t.trim().split(/\s+/).map(Number);
    F.rummynose.count = F.cory.count = F.oto.count = F.ram.count = 0; BODY.hatchet = [0.42, 0.16];
    Object.assign(F.hatchet, { // Toxotes jaculatrix: flat back, eyes and mouth close under the surface
      label: 'Banded archerfish', count: 5, len: 0.9, rings: 104, seg: 60, cols: 4, coarse: 0.5, keel: false,
      U: st('.010 .045 .075 .100 .125 .150 .165 .150 .115 .070 .060'), D: st('.012 .060 .110 .150 .185 .200 .200 .170 .115 .065 .055'), W: st('.010 .035 .055 .070 .078 .078 .070 .056 .038 .022 .012'), eye: [0.13, 0.028, 0.085],
      dorsal: { s0: 0.6, s1: 0.86, h: 0.17, h1: 0.08, a0: 58, a1: 25, rays: 16, seg: 6 }, anal: { s0: 0.6, s1: 0.88, h: 0.17, h1: 0.07, a0: 58, a1: 25, rays: 18, seg: 6 },
      caudal: { len: 0.2, fork: 0.05, spread: 26, rays: 18, seg: 8 }, pectoral: { s: 0.3, y: -0.02, len: 0.2, w: 24, rays: 11, seg: 6, droop: 0.2 },
    });
    Object.assign(F.cardinal, { // Ambassis: glass clear, a silver sac and a fine spine show through
      label: 'Glassfish', count: 26, len: 0.42,
      U: st('.008 .050 .092 .124 .144 .148 .138 .114 .080 .052 .046'), D: st('.008 .048 .092 .128 .150 .154 .142 .114 .076 .048 .044'), W: st('.008 .028 .044 .052 .054 .051 .044 .035 .024 .015 .009'), eye: [0.095, 0.022, 0.11],
      dorsal: { s0: 0.34, s1: 0.8, h: 0.2, h1: 0.09, a0: 70, a1: 32, rays: 17, seg: 5, spines: 7 }, anal: { s0: 0.56, s1: 0.82, h: 0.14, h1: 0.07, a0: 62, a1: 30, rays: 13, seg: 4 }, caudal: { len: 0.27, fork: 0.55, spread: 32, rays: 19, seg: 7 }, adipose: { s: 0.86, len: 0.001 },
    });
  },
  skins: {
    cardinal: ({ s, y, py, vec3, vec4, float, mix, smoothstep, abs }) => { const sac = smoothstep(0.12, 0.02, abs(s.sub(0.34))).mul(smoothstep(-0.13, -0.05, y)).mul(smoothstep(0.06, 0.02, y)), spine = smoothstep(0.012, 0.004, abs(py.sub(0.01))).mul(smoothstep(0.3, 0.4, s)); return { c: mix(mix(vec3(0.075, 0.08, 0.06), vec3(0.03, 0.03, 0.022), spine), vec3(0.42, 0.43, 0.4), sac.mul(0.8)), gp: vec4(560, 0.4, sac.mul(0.25).add(0.03), 0.6), m: float(0) }; },
    hatchet: ({ s, y, vec3, vec4, float, mix, smoothstep }) => ({ c: mix(mix(vec3(0.1, 0.098, 0.08), vec3(0.06, 0.056, 0.026), smoothstep(0.02, 0.14, y)), vec3(0.012, 0.011, 0.008), [0.19, 0.38, 0.57, 0.76, 0.96].reduce((m, c, i) => m.max(smoothstep(0.06 - i * 0.005, 0.042 - i * 0.004, s.sub(c).abs()).mul(smoothstep(-0.09, -0.02, y))), float(0))), gp: vec4(580, 0.35, 0.02, 0.3), m: float(0) }) },
  // eye: ring near the pupil, upper and lower iris; flesh: what shines through at the root of the tail
  iris: { cardinal: [0x9a9684, 0x1e1e18, 0x46463c] }, flesh: { cardinal: 0x7c7c66 },
  fins: { hatchet: [0x8a8a60, 0x9a9050, 0.3, 0.7], cardinal: [0x808878, 0x9aa090, 0.04, 0.3] },
});
