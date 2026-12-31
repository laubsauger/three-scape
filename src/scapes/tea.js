import { base, kelvinLook, rng } from './common.js';
// Black Tea: a drowned root crown hangs in from the right and rakes down to pale sand under brown water.
const q = rng(31), wood = [], O = [66, 78, -20];
const G = [ // end x, z, start radius, bow, end height
  [-84, 16, 7.5, 20, 5], [-52, -14, 5, 24, 9], [-30, 30, 5, 10, 4], [-8, 6, 4.2, 8, 5], [14, 34, 3.6, 4, 4], [22, -8, 3.4, 2, 6], [44, 30, 3.6, 0, 4], [58, 6, 4, -3, 6], [84, 32, 3.6, -4, 5], [98, 2, 4, 0, 8], [106, -24, 3.6, 2, 14], [-12, -34, 3.4, 16, 12]];
G.forEach(([x, z, r, bow, y1], i) => {
  const a = [O[0] + (q() - 0.5) * 14, O[1] + (q() - 0.5) * 8, O[2] + (q() - 0.5) * 12], pts = [];
  for (let k = 0; k <= 5; k++) { const t = k / 5, w = k === 0 || k === 5 ? 0 : 1; pts.push([a[0] + (x - a[0]) * t + w * (q() - 0.5) * 9, a[1] + (y1 - 5 - a[1]) * t ** (bow > 9 ? 1.25 : 0.95) + Math.sin(t * 3.14) * bow * 0.8 + w * (q() - 0.5) * 6, a[2] + (z - a[2]) * t + w * (q() - 0.5) * 8, r * (1 - 0.82 * t)]); }
  wood.push({ id: `G${i}`, pts, gnarl: 1.2 });
  if (i < 10) { const p = pts[2 + (i % 2)], e = pts[4 + (i % 2)]; wood.push({ id: `H${i}`, pts: [[...p.slice(0, 3), p[3] * 0.75], [(p[0] + e[0]) / 2 + (q() - 0.5) * 26, (p[1] + e[1]) / 2 + 5 * q(), (p[2] + e[2]) / 2 + (q() - 0.5) * 24, p[3] * 0.5], [Math.max(-114, Math.min(114, e[0] + (q() - 0.5) * 50)), 3, Math.max(-40, Math.min(41, e[2] + (q() - 0.5) * 34)), p[3] * 0.18]] }); }
});
wood.push({ id: 'C1', wander: 0.3, gnarl: 0.9, pts: [[60, 66, -19, 15], [68, 82, -22, 13.5], [79, 102, -26, 12], [90, 126, -29, 11], [99, 160, -32, 10]] });
// Behind it the flooded forest goes on: thin trunks, paler the further off. In front, close to the glass, one that is only a dark shape.
[[-101, -36, 3.4, 0.06], [-79, -41, 2.2, -0.05], [-58, -33, 2.8, 0.1], [-35, -41, 1.8, 0.02], [-17, -38, 3.0, -0.07], [12, -42, 2.1, 0.05], [101, -40, 2.6, -0.04]].forEach(([x, z, r, lean], i) => wood.push({ id: `B${i}`, wander: 0.5, gnarl: 0.8, pts: [4, 32, 62, 96, 165].map((y, k) => [x + lean * y + (q() - 0.5) * 5, y, z + (q() - 0.5) * 3, r * (1.25 - 0.14 * k)]) }));
wood.push({ id: 'D1', wander: 0.5, gnarl: 1, pts: [[108, -2, 34, 6.2], [104, 24, 35, 5.2], [106, 58, 34, 4.8], [101, 100, 33, 4.5], [104, 165, 31, 4.2]] });
wood.push({ id: 'L1', wander: 0.4, gnarl: 1.1, pts: [[-122, 27, 6, 6], [-96, 21, 10, 5.6], [-70, 15, 17, 5], [-47, 12, 21, 4.2], [-33, 9, 22, 2.6]] }); // a fallen one, propped up, with a hollow under it
export default base({
  name: 'Black Tea', water: 7.0, hour: 13,
  views: { near: { p: [-30, 26, 185], t: [-38, 26, 15], mm: 56, f: 165 }, inside: { p: [-66, 25, 40], t: [-25, 27, -42], mm: 24, f: 75 } },
  bed: { x: [-120, -80, -40, 0, 40, 80, 120], z: [45, 20, 0, -22, -45], y: [[0.5, 0.6, 0.5, 0.6, 0.5, 0.6, 0.8], [6, 5, 5, 5, 6, 7, 8], [9, 7, 7, 9, 11, 13, 13], [13, 11, 10, 13, 16, 19, 20], [18, 16, 14, 17, 21, 25, 27]] },
  path: [[-119, 0, 70], [119, 0, 70]],
  rocks: [], wood, sand: true, rubble: 0, litter: 60, leaves: 1, floaters: 0, frogbit: 0, pearls: 0, woodTint: [0.58, 0.47, 0.38], bark: 1, soft: 0.92,
  flood: 2.3, tall: true, zones: { floaters: [[20, -44], [118, -44], [118, 10], [40, 6]] },
  epi: { anub: 0, buce: 0, bolb: 0, wood: 0, stone: 0, tufts: 0, up: 0.4, gap: 0.6, moss: 0, sprigs: 0 }, noEpi: true,
  chemistry: { absorb: [0.02, 0.11, 0.5], scatter: 0.0034, haze: [0.3, 0.29, 0.24] },
  look: kelvinLook(0.1, 1.5, (U) => { U.godray.value = 1.1; U.mist.value = 0.00007; U.backWash.value.setRGB(0.34, 0.31, 0.24); U.halo.value = 0.35; U.backPool.value.setRGB(0.2, 0.17, 0.11); U.backAt.value.set(-3.5, 6.8, 0); U.backReach.value.set(5, 2.2, 0); }),
  rig: { lamps: [
    { x: -3, z: -10, power: 4.2, aim: [-4.5, 2, 1], cone: [10, 26], tint: [1.04, 1, 0.9] }, // the sun, high behind the trees: everything in front of it is a shape with a lit edge
    { x: 12, z: -6, power: 2.0, aim: [4, 2, 1], cone: [8, 22], tint: [1.04, 1, 0.9] },
    { x: 4, z: 7, power: 0.34, aim: [0, 1, 1], cone: [20, 40], tint: [1, 1, 0.96] }] }, // barely enough from the front to read the leaves
  plant() {},
  async dry(world) {
    const P = await import('./parts.js'), r = P.rng(12), g = world.ground;
    const vs = ['ovate', 'broad', 'lance', 'ovate', 'lance', 'ovate', 'lance', 'broad'].map((s) => P.deadLeaf(s, r)), mat = P.litterMaterial([0x221b14, 0x3f3428, 0x5e4f3a, 0x74481f], 'fallen', false, 0.16);
    // Drifts gather where roots break the current; a pale river of sand stays open between them.
    const river = (x) => 2.3 + 1.1 * Math.sin(x * 0.33 + 1.2), open = (x, z) => P.ss(0.35, 1.7, Math.abs(z - river(x)) + (P.noise3(x * 0.7, z * 0.7, 3) - 0.5) * 1.3 + P.ss(-2, 7, x) * 1.3);
    P.fall(world, { count: 1600, variants: vs, material: mat, seed: 21, size: (r) => 0.35 + 1.0 * r() ** 1.9 + (r() < 0.04 ? 0.7 : 0), tilt: 0.7, density: (x, z) => { const d = world.solid(x, g.bed(x, z) + 0.2, z), heap = P.ss(1.7, 0.1, d); return P.cl(open(x, z) * (0.12 + 0.35 * P.ss(0.42, 0.66, P.noise3(x * 0.42, z * 0.5, 9)) + 0.75 * heap + 0.55 * P.ss(3.0, 4.1, z)) + 0.05); } });
    P.fall(world, { count: 420, variants: vs, material: mat, seed: 23, size: (r) => 0.35 + 0.8 * r() ** 1.6, tilt: 0.8, density: (x, z) => P.ss(3.3, 3.95, z) * (0.3 + 0.7 * P.ss(0.36, 0.6, P.noise3(x * 0.5, 3, 17))) + P.ss(9.6, 11, Math.abs(x)) * 0.5 }); // blown up against the front pane and into the corners
    { // Some never lay down: they stand on edge between the others, most of them against wood or the front pane
      const up = vs.map(() => []), Q = new P.Quaternion(), Q2 = new P.Quaternion(), X = new P.Vector3(1, 0, 0), Y = new P.Vector3(0, 1, 0);
      for (let i = 0, t = 0; i < 290 && t < 12000; t++) { const x = (r() * 2 - 1) * 11.3, z = r() < 0.62 ? 3.75 + r() * 0.52 : (r() * 2 - 1) * 4, y = g.bed(x, z), d = world.solid(x, y + 0.3, z); if (d < 0.12 || z < 3.4 && d > 0.7) continue; const L = 0.5 + 0.75 * r(); Q.setFromAxisAngle(Y, r() * 6.283).multiply(Q2.setFromAxisAngle(X, (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.75))); up[(r() * vs.length) | 0].push(new P.Matrix4().compose(new P.Vector3(x, y + L * 0.12, Math.min(z, 4.32 - L * 0.2)), Q, new P.Vector3(L, L, L))); i++; }
      vs.forEach((v, i) => up[i].length && world.place(world.instances(v, mat, up[i], null, 40 + i), 'wet'));
    }
    { // One green note: a living branch that the flood has reached dips in from above, the light behind it
      const pts = [...Array(15)].map((_, i) => { const t = i / 14; return [-10.6 + t * 3.6 + 0.5 * Math.sin(t * 3), 10.6 - 5.2 * t ** 1.7 + Math.sin(t * 9) * 0.1, -0.9 + t * 1.3 + Math.sin(t * 5) * 0.2, 0.085 * (1 - 0.85 * t)]; }), side = [], L = [], leaf = ['ovate', 'ovate', 'ovate'].map((k) => P.deadLeaf(k, r, { curl: 0.35, cup: 0.5 })), ms = leaf.map(() => []), rr = P.rng(5);
      for (let i = 3; i < 14; i += 1) { const a = pts[i], sgn = i % 2 ? 1 : -1, len = 0.5 + rr() * 1.1, tw = [...Array(6)].map((_, k) => [a[0] + k / 5 * len * (0.55 + 0.2 * sgn), a[1] - k / 5 * len * 0.75 - (k / 5) ** 2 * 0.25, a[2] + sgn * k / 5 * len * 0.55, 0.022 * (1 - k / 7)]); side.push(tw); L.push(...tw.slice(1).map((p, k) => [p, k])); }
      for (const [p, k] of L) for (const sg of [1, -1]) { if (rr() < 0.4) continue; const z = 0.5 + rr() * 0.35, e = new P.Quaternion().setFromAxisAngle(new P.Vector3(0, 1, 0), sg * (0.5 + rr() * 0.8) + (rr() - 0.5)).multiply(new P.Quaternion().setFromAxisAngle(new P.Vector3(0, 0, 1), -0.35 - rr() * 0.6)), o = new P.Vector3(0.44 * z, 0, 0).applyQuaternion(e); ms[(rr() * 3) | 0].push(new P.Matrix4().compose(new P.Vector3(p[0] + o.x, p[1] + o.y, p[2] + o.z), e, new P.Vector3(z, z, z * 0.9))); }
      const stalk = P.merge([P.tube(pts, 8, () => P.hex(0x3a2c20)), ...side.map((t) => P.tube(t, 5, () => P.hex(0x4a3a24)))]);
      world.place(world.instances(stalk, P.painted('branch', { rough: 0.7, spec: 0.3 }), [new P.Matrix4()], null, 3), 'both');
      const alive = P.litterMaterial([0x2f4a18, 0x446424, 0x5c7a30, 0x6f7a34], 'living leaves'); leaf.forEach((v, i) => ms[i].length && world.place(world.instances(v, alive, ms[i], null, 20 + i), 'both'));
    }
    P.perch(world, { count: 95, seed: 5, variants: vs, material: mat, size: (r) => 0.35 + 0.5 * r(), accept: (p, n) => n.y > 0.72 && p.y < 6.4 && Math.abs(p.z) < 4 });
    { // Air plants above the mark of the high water, where the bark stays dry
      const E = await import('../plants/em_plants.js'), { plantMaterial } = await import('../plants/em_mat.js'), r = P.rng(77), dryBark = (p, n) => p.y > 9.7 && n.y > 0.05 && p.x < 9.5;
      const grey = plantMaterial({ name: 'tillandsia', move: { lean: 0.2, give: 15, most: 0.12 }, gain: 0.55, dark: 0x6f8068, mid: 0x8a9a84, light: 0xa9b5a0, young: 0xb9a090, old: 0x8a7a5a, back: 0xa4b09c, stem: 0x6a5a44, trans: 0.2, rough: 0.75, specular: 0.4, parts: { 2: 0x5a3a86, 3: 0xd8b84a } });
      const green = plantMaterial({ name: 'aechmea', move: { lean: 0.1, give: 20, most: 0.1 }, wax: 0.6, pool: true, sat: 0.9, dark: 0x3f5a2a, mid: 0x567036, light: 0x74904a, young: 0x8a9c50, old: 0x7a6a34, back: 0x8c9874, stem: 0x6a5a34, trans: 0.7, rough: 0.28, vein: 'parallel', veinN: 11, veinAmt: 0.12, parts: { 4: 0x141a12 } });
      P.perch(world, { count: 5, seed: 14, variants: [E.bromeliad(r, { leaves: 15, len: 1.1 }), E.bromeliad(r, { leaves: 12, len: 0.8 })], material: green, size: (r) => 0.75 + 0.5 * r(), accept: dryBark, where: 'dry' });
      P.perch(world, { count: 9, seed: 9, variants: [E.airPlant(r), E.airPlant(r, { leaves: 24, len: 0.8, flower: 0 })], material: grey, size: (r) => 0.5 + 0.45 * r(), accept: dryBark, where: 'dry' });
    }
    const cone = P.merge([P.ball(0, 0.5, 0, 0.62, 0.5, 0.5, P.hex(0x2a1a10), 12), P.tube([[0.5, 0.5, 0, 0.09], [0.95, 0.62, 0.05, 0.07], [1.3, 0.6, 0.1, 0.05]], 5, () => P.hex(0x3a2616))]), at = [];
    { const q = cone.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i) - 0.5, z = q.getZ(i); if (Math.abs(x) < 0.6) { const k = 1 + 0.16 * Math.sin(x * 26 + Math.atan2(z, y) * 5); q.setXYZ(i, x, 0.5 + y * k, z * k); } } cone.computeVertexNormals(); }
    for (let i = 0; i < 80; i++) { const x = (r() * 2 - 1) * 11.3, z = (r() * 2 - 1) * 4.1; if (world.solid(x, g.bed(x, z) + 0.1, z) < 0.12) continue; const k = 0.11 + r() * 0.09; at.push(new P.Matrix4().compose(new P.Vector3(x, g.bed(x, z) + 0.01, z), new P.Quaternion().setFromAxisAngle(new P.Vector3(0, 1, 0), r() * 6.28), new P.Vector3(k, k, k))); }
    world.place(world.instances(cone, P.painted('cones', { rough: 0.7, spec: 0.2 }), at, null, 9), 'wet');
  },
  twigs({ twig, from, out, r, ground, Vector3 }) {
    // Fine wood hangs into the upper half from both sides
    const keepIn = (v) => { v.x = Math.max(-11.6, Math.min(11.6, v.x)); v.z = Math.max(-4.25, Math.min(4.25, v.z)); };
    for (let i = 0; i < 8; i++) { const k = i % 2 ? 1 : -1, x = k * (11.2 - 5.5 * r()), z = -3.6 + r() * 5.4; twig(new Vector3(x, 7.6 + r() * 1.6, z), new Vector3(-k * (0.5 + r() * 0.5), -0.75 - r() * 0.4, (r() - 0.5) * 0.7), 2.6 + r() * 2.8, 0.03 + 0.05 * r(), { depth: 2, fork: 0.42, kink: 0.24, flare: 0, stay: keepIn }); }

    for (let i = 0, t = 0; i < 34 && t < 400; t++) { const x = (r() * 2 - 1) * 10, z = (r() * 2 - 1) * 3.8, a = r() * 6.28, R = 0.035 + 0.09 * r() ** 2; twig(new Vector3(x, ground.bed(x, z) + R, z), new Vector3(Math.cos(a), 0, Math.sin(a) * 0.6), 1.4 + r() * 3.4, R, { depth: 2, fork: 0.35, kink: 0.2, flare: 0, stay: (v) => { v.x = Math.max(-11.6, Math.min(11.6, v.x)); v.z = Math.max(-4.25, Math.min(4.25, v.z)); v.y = Math.max(ground.bed(v.x, v.z) + R * 0.6, Math.min(v.y, ground.bed(v.x, v.z) + 0.55)); } }); i++; } for (const id of Object.keys(out)) if (id !== 'C1') for (let i = 0; i < 4; i++) { const [p, d, R] = from(id, 0.25 + 0.65 * r(), 0.8); d.y -= 0.5; twig(p, d, 0.8 + r() * 1.8, Math.min(R * 0.5, 0.07), { depth: 2, fork: 0.3, kink: 0.34, lift: -0.8, stay: (v) => { v.x = Math.max(-11.7, Math.min(11.7, v.x)); v.z = Math.max(-4.3, Math.min(4.3, v.z)); v.y = Math.max(0.5, v.y); } }); } },
  // The Rio Negro cast: cardinals in the light, pencilfish hanging nose up at the roots, a pair of checkerboard cichlids, Adolfo's corys in the leaves. No snails: this water would eat their shells.
  shoals: 3, amano: 9, cherry: 0, snails: 0,
  shoalAt: [[-6.2, 3.8, 2.8], [-1.6, 4.1, 3], [6.8, 3.5, 3.2], [-6, 5.6, 1], [3, 5.6, 1.5]],
  bands: { cardinal: [2.5, 5.2], rummynose: [4.9, 6.1] }, // in the open gold over the leaves, where a dark back and a red flank show
  spots: { archFloor: [-28, 5, 26], cave: [40, 10, 8], knot: [0, 40, 0], sun: [0, 20, 10], pool: [-62, 20, 20], roots: [-30, 40, 0] },
  places: [['the open sand', -6.2, 3.2], ['the left corner', -10, 2.6], ['the leaf drift', 1, 2.8], ['the roots', 4.6, 3.4], ['the back', -6, -2.4], ['the right front', 9.4, 3.4]],
  fish(F, MOTION, BODY, NAMES) {
    const st = (t) => t.trim().split(/\s+/).map(Number);
    F.cardinal.count = 74; F.oto.count = 0; F.hatchet.count = 9;
    Object.assign(F.rummynose, { // Nannostomus eques, a cigar with a small mouth and no use for the lower half of the tail
      label: 'Brown pencilfish', count: 16, len: 0.38,
      U: st('.008 .030 .050 .066 .078 .082 .080 .072 .058 .044 .040'), D: st('.008 .030 .048 .062 .074 .080 .078 .068 .052 .040 .038'), W: st('.008 .026 .040 .048 .052 .052 .048 .041 .030 .019 .010'),
      snout: 0.004, mouth: 0.03, gill: 0.21, eye: [0.075, 0.008, 0.072],
      dorsal: { s0: 0.5, s1: 0.58, h: 0.15, h1: 0.08, a0: 66, a1: 36, rays: 10, seg: 5 }, anal: { s0: 0.74, s1: 0.82, h: 0.09, h1: 0.05, a0: 55, a1: 30, rays: 11, seg: 3 },
      caudal: { len: 0.21, fork: 0.5, spread: 30, rays: 19, seg: 8 }, pectoral: { s: 0.22, y: -0.03, len: 0.12, w: 30, rays: 9, seg: 4, droop: 0.2 }, pelvic: { s: 0.47, len: 0.1, w: 24, rays: 7, seg: 3 },
    });
    Object.assign(MOTION.rummynose, { tilt: 0.62, pitch: 0.75, drive: 'row', hz: [3.5, 11], pecHz: 5, scullFin: 1, hold: 0.03, wander: 0.02 });
    Object.assign(F.ram, { // Dicrossus filamentosus: slender, a lyre for a tail
      label: 'Checkerboard cichlids', len: 0.6,
      U: st('.012 .052 .088 .110 .122 .124 .118 .106 .086 .066 .060'), D: st('.013 .046 .072 .090 .102 .106 .102 .090 .072 .058 .056'), W: st('.014 .040 .056 .064 .066 .063 .056 .046 .032 .019 .010'),
      snout: 0.0, mouth: 0.05, gill: 0.28, eye: [0.13, 0.036, 0.088],
      dorsal: { s0: 0.27, s1: 0.86, h: 0.085, h1: 0.19, a0: 70, a1: 20, rays: 23, seg: 12, spines: 15, crest: 0.05 },
      caudal: { len: 0.27, fork: 0.34, spread: 20, rays: 18, seg: 16, streamer: 0.3, at: 0.8, wide: 0.12 },
    });
    Object.assign(F.cory, { label: "Adolfo's corydoras", count: 7, len: 0.52 });
    NAMES.ram = ['Tomas', 'Iara']; NAMES.cory = ['Clove', 'Bark', 'Mica', 'Fig', 'Umber', 'Tuck', 'Wick'];
  },
  skins: {
    rummynose: ({ s, y, ps, py, light, wave, fine, dust, vec3, vec4, mix, smoothstep, float, abs }) => { // three dark lines on straw, the lowest runs on into the tail
      const line = (at, w) => smoothstep(w + 0.006, w - 0.004, abs(py.sub(at).add(wave.mul(0.003))).add(fine.mul(0.005)).add(dust.mul(0.004))), c = mix(vec3(0.21, 0.165, 0.1), vec3(0.085, 0.058, 0.028), smoothstep(0.02, 0.06, y)).toVar();
      c.mulAssign(fine.mul(0.2).add(1)); const low = line(-0.022, 0.0175), mid = line(0.018, 0.006).mul(0.7), ink = low.max(mid).toVar(), gold = smoothstep(0.012, 0.004, abs(py.sub(0.004))).toVar();
      c.assign(mix(c, vec3(0.012, 0.007, 0.005), ink.mul(0.93))); c.mulAssign(light.mul(0.3).add(0.7));
      return { c, gp: vec4(596, float(0.55), gold.mul(0.1).add(smoothstep(-0.03, -0.06, y).mul(0.06)), gold.mul(1.2).add(0.12)), m: float(0), r: float(0.36), rim: 0.5 };
    },
    ram: ({ s, y, ps, py, sc, light, mood, female, wave, fine, dust, vec3, vec4, mix, smoothstep, float, abs, fract }) => { // two rows of dark blocks, set like a draughtboard
      const jit = fine.mul(0.008).add(dust.mul(0.006)), c = mix(vec3(0.15, 0.115, 0.07), vec3(0.06, 0.044, 0.022), smoothstep(0.03, 0.12, y)).toVar();
      const row = (at, h, off, n) => smoothstep(h + 0.007, h - 0.006, abs(py.sub(at)).add(jit)).mul(smoothstep(0.3, 0.24, abs(fract(ps.mul(n).add(off).add(wave.mul(0.06))).sub(0.5)).add(jit.mul(2)))).mul(smoothstep(0.23, 0.27, s));
      const ink = row(0.012, 0.022, 0.1, 7.2).max(row(0.088, 0.026, 0.6, 7.2)).mul(mood.max(0).mul(0.3).add(0.72)).max(smoothstep(0.011, 0.005, abs(y.sub(s.mul(0.16)).add(0.004)).add(jit.mul(0.6))).mul(smoothstep(0.13, 0.1, s)).mul(0.8)).toVar();
      c.mulAssign(sc.id.mul(0.2).add(0.88).add(fine.mul(0.12))); c.mulAssign(sc.net.mul(0.25).oneMinus()); c.assign(mix(c, vec3(0.016, 0.01, 0.007), ink.mul(0.94)));
      const flank = smoothstep(0.42, 0.1, sc.r).mul(sc.keep).add(sc.keep.oneMinus().mul(0.3)).mul(smoothstep(0.27, 0.36, s)).mul(smoothstep(0.11, 0.03, y)).mul(ink.mul(0.8).oneMinus()).mul(mix(float(1), 0.25, female)).toVar();
      const throat = smoothstep(-0.01, -0.06, y).mul(smoothstep(0.42, 0.2, s)).toVar(); c.assign(mix(c, mix(vec3(0.3, 0.12, 0.025), vec3(0.26, 0.17, 0.09), female), throat.mul(0.55))); c.mulAssign(light.mul(0.35).add(0.65));
      return { c, ink, gp: vec4(sc.id.mul(40).add(505), 0.7, flank.mul(0.1).add(0.008), flank.mul(1.1).add(0.12)), m: float(0), lift: float(0.7) };
    },
    cory: ({ s, y, light, wave, fine, dust, id, vec3, vec4, mix, smoothstep, float, abs, length, vec2 }) => { // cream, a black mask over the eye, a flame on the nape, a black edge along the back
      const c = mix(vec3(0.33, 0.265, 0.2), vec3(0.26, 0.19, 0.13), smoothstep(0.03, 0.15, y)).toVar(), j = wave.mul(0.012).add(fine.mul(0.01));
      const nape = smoothstep(1.1, 0.7, length(vec2(s.sub(0.3).div(0.075), y.sub(0.215).div(0.075))).add(j.mul(3))).toVar(); c.assign(mix(c, vec3(0.42, 0.11, 0.008), nape.mul(0.92)));
      const back = smoothstep(0.045, 0.03, abs(y.sub(mix(float(0.262), 0.085, smoothstep(0.36, 0.98, s)))).add(j)).mul(smoothstep(0.36, 0.41, s.add(j))), mask = smoothstep(0.036, 0.026, abs(s.sub(0.148).add(y.sub(0.1).mul(0.16))).add(j.mul(0.6))).mul(smoothstep(0.035, 0.06, y));
      c.assign(mix(c, vec3(0.012, 0.01, 0.01), back.max(mask).mul(0.95))); c.mulAssign(fine.mul(0.12).add(dust.mul(0.14)).add(1)); c.mulAssign(light.mul(0.25).add(0.75));
      return { c, gp: vec4(600, 0.3, 0.012, 0.12) };
    },
  },
  // eye: ring near the pupil, upper and lower iris; flesh: what shines through at the root of the tail
  iris: { cardinal: [0xc8a060, 0x5a4020, 0x8a7850] }, flesh: { cardinal: 0x5a4028 },
  fins: { rummynose: [0x7a5a3a, 0x9a5a34, 0.05, 0.42], ram: [0x7f8f8c, 0xc87048, 0.22, 0.7], cory: [0x8a7c68, 0xb09a80, 0.08, 0.5] },
  arrange(by, M) {
    const R = (() => { let k = 11; return () => (k = (k * 16807) % 2147483647) / 2147483647; })(), n = by.cardinal.length;
    by.cardinal.forEach((a, i) => { const t = i / n; a.x = -8.8 + t * 8.6 + (R() - 0.5) * 0.9; a.y = 2.1 + Math.sin(t * 3.6 + 0.4) * 0.75 + (R() - 0.5) * 1.0; a.z = 2.3 - t * 1.3 + (R() - 0.5) * 1.3; a.yaw = 0.25 * Math.cos(t * 4) + (R() - 0.5) * 0.35; a.pitch = 0; });
    by.rummynose.forEach((a, i) => { a.x = -8 + i * 0.75 + (R() - 0.5) * 0.6; a.y = 5.6 + (R() - 0.5) * 0.8; a.z = 0.6 + (R() - 0.5) * 2; a.yaw = 0.2 + (R() - 0.5) * 0.9; a.pitch = 0.72; });
    by.ram.forEach((a, i) => { a.x = [-3.3, -2.3][i]; a.z = [3.2, 3.5][i]; a.y = M.nav.bedAt(a.x, a.z) + 0.34; a.yaw = [0.1, 3.0][i]; a.pitch = 0; });
    
  },
});
