import { base, kelvinLook, rng, stilt, level } from './common.js';
const bed = { x: [-120, -80, -45, 0, 40, 80, 120], z: [45, 20, 0, -22, -45], y: [[6, 6, 6, 3.5, 3, 5, 6], [11, 11, 10, 5, 4, 8, 10], [18, 17, 14, 7, 5, 12, 16], [27, 25, 20, 12, 9, 17, 23], [34, 32, 27, 18, 15, 23, 29]] }, floor = level(bed);
export default base({
  name: 'The Standing Wood', water: 8.0, hour: 12, seed: 7,
  views: { near: { p: [10, 34, 200], t: [22, 38, 0], mm: 56, f: 195 } },
  bed,
  path: [[6, 45, 22], [17, 28, 19], [30, 12, 15], [31, -4, 11.5], [21, -18, 8.5], [15, -30, 5.5], [19, -43, 3]],
  // Heavy at both edges, open right of the middle, where the light falls in. Old and young, leaning, one dead pole across.
  wood: [
    ...stilt('T1', -54, 4, 8.2, { bed: 11, on: 33, lean: [0.1, -0.03], n: 11, seed: 1, floor }),
    ...stilt('T2', 73, 0, 7.2, { bed: 9, on: 29, lean: [-0.11, 0], n: 10, seed: 2, floor }),
    ...stilt('T3', -90, 13, 4.8, { bed: 14, on: 30, lean: [-0.04, 0], n: 8, seed: 3, floor }),
    ...stilt('T4', -24, -20, 3.9, { bed: 14, on: 28, lean: [0.13, 0], n: 7, seed: 4, floor }),
    ...stilt('T5', 52, -27, 3.1, { bed: 13, on: 25, lean: [-0.1, 0], n: 6, seed: 5 }),
    ...stilt('T6', 104, -16, 4.6, { bed: 18, on: 34, lean: [0.03, 0], n: 8, seed: 6 }),
    ...stilt('T8', 88, -38, 2.4, { bed: 22, on: 34, lean: [0.02, 0], n: 5, seed: 8 }),
    ...stilt('T9', -72, -34, 3, { bed: 26, on: 40, lean: [0.06, 0], n: 6, seed: 9 }),
    ...stilt('T11', -39, -40, 1.9, { bed: 23, on: 33, lean: [-0.05, 0], n: 5, seed: 11 }),
    ...stilt('T12', -8, -38, 1.7, { bed: 19, on: 29, lean: [0.05, 0], n: 5, seed: 12 }),
    ...stilt('T13', 94, 22, 3.4, { bed: 11, on: 25, lean: [0.05, 0], n: 7, seed: 13, floor }),
    ...stilt('T14', -108, -14, 4.4, { bed: 21, on: 37, lean: [-0.02, 0], n: 7, seed: 14 }),
    { id: 'Y1', pts: [[-50, 58, 3, 4.6], [-41, 76, 8, 4.2], [-34, 100, 11, 3.7], [-27, 165, 13, 3]] }, // the big one forks
    { id: 'Y2', pts: [[66, 64, 0, 3.8], [76, 84, -5, 3.3], [84, 110, -8, 2.9], [88, 165, -9, 2.4]] },
    { id: 'P1', solo: true, wander: 0.3, pts: [[-112, 15, 30, 2.1], [-72, 38, 20, 1.9], [-30, 61, 6, 1.6], [2, 80, -6, 1.2], [18, 92, -12, 0.7]] },
    { id: 'F1', solo: true, pts: [[-20, 9, 24, 3.4], [-4, 9, 17, 3.0], [10, 11, 11, 2.2], [20, 15, 7, 1]] },
  ],
  rocks: [{ id: 'K1', p: [-22, 9, 12], s: [15, 10, 12], r: [20, 0, -10] }, { id: 'K2', p: [50, 8, 13], s: [17, 11, 12], r: [-30, 0, -10] }, { id: 'K3', p: [30, 9, -14], s: [9, 7, 8], r: [10, 0, -10] }, { id: 'K4', p: [-70, 14, 20], s: [14, 9, 11], r: [40, 0, -10] }],
  tall: true, rubble: 40, litter: 90, leaves: 1, floaters: 0, frogbit: 0, pearls: 40, woodTint: [0.7, 0.72, 0.6], bark: 1.1, soft: 0.85, flood: 1.1,
  zones: { floaters: [[-118, -42], [-70, -42], [-74, 0], [-118, 6]] },
  epi: { anub: 0, buce: 0, bolb: 30, fern: 64, fernY: 1.6, fernK: -0.02, wood: 230, stone: 10, tufts: 30, up: -0.3, gap: 0.27, moss: 0.34, mossFoot: 2.6, sprigs: 11000, anubY: 3 },
  chemistry: { absorb: [0.024, 0.006, 0.02], scatter: 0.0024, haze: [0.15, 0.3, 0.17] },
  look: kelvinLook(-0.05, 1.05, (U) => { U.godray.value = 1.4; U.mist.value = 0.00007; U.halo.value = 0.5; U.backPool.value.setRGB(0.2, 0.22, 0.12); U.backAt.value.set(2.6, 5, 0); U.backReach.value.set(4.6, 4.2, 0); }),
  rig: { lamps: [
    { x: 5, z: -7, power: 3.6, aim: [2.2, 0, 0.8], cone: [11, 28], tint: [1.06, 1.02, 0.85] }, // falls down the path from the far end
    { x: -9, z: 5, power: 0.8, aim: [-5, 2.5, 0], cone: [14, 32] },
    { x: 10, z: 4, power: 0.6, aim: [6.5, 2, 0], cone: [14, 34], tint: [0.95, 1.02, 1] }] },
  plant(k) {
    const { sow, plant, stems, inner, many, seeds, drift, step, clamp, ground, world, S, placeMatrix, rng, free, box } = k, r = rng(4), pe = ground.pathEdge, soil = (x, z) => step(0.0, 0.4, pe(x, z) + drift(x, z, 2.5) * 0.25);
    const isle = (x, z) => step(-0.04, 0.12, drift(x * 0.8 + 70, z * 0.9 + 20, 0.9)); // the green stands in separate clumps; between them lies nothing but leaves
    const gap = (x) => step(1.2, 4.6, Math.abs(x - 2.4)), mc = (x, z) => isle(x, z) * (step(0.9, 0.2, pe(x, z)) * 0.6 + step(1.4, 3.4, z)) * step(-0.02, 0.2, drift(x * 1.5 + 30, z * 1.4, 1.7));
    plant('hairgrass', [0.32, 0.46, 0.62, 0.8].flatMap((h, i) => [S.makeHairgrass(200 + i, h, 17, 0.09), S.makeHairgrass(210 + i, h, 15, 0.13)]), S.MAT.hairgrass(), sow(box, 0.17, 2, (x, z) => isle(x, z) * soil(x, z) * 0.7 * step(1, -2.4, z) * (0.12 + 0.88 * gap(x)) * step(-0.25, 0.1, drift(x + 50, z, 1.3))).map((p) => ({ m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3], r() * 6.28, 0.9 + r() * 0.3), v: Math.floor(r() * 8), s: seeds(r, 0.5) })), { shadow: false, mirror: () => false });
// Cryptocoryne minima in front, hand high at most; Barclaya motleyi with its round leaves at the feet of the trunks.
    const low = many(4, (i) => S.makeCrypt(430 + i, { n: 7, L: 0.24, W: 0.095, lift: 0.6, ny: 8 })), round = many(3, (i) => S.makeCrypt(440 + i, { n: 8 + i, L: 0.5, W: 0.34, lift: 0.62, ny: 14, shape: k.SHAPE.lance(0.4, 0.5) }));
    const at = (p, k) => ({ foot: [p.x, p.y, p.z], m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.3, 1, 0.1], r() * 6.28, k), s: seeds(r) });
    const mat = sow(box, 0.2, 1, (x, z) => soil(x, z) * clamp(mc(x, z))).map((p) => ({ ...at(p, 0.75 + r() * 0.5), v: Math.floor(r() * 4), dark: drift(p.x * 1.2 + 9, p.z, 1.6) + (r() - 0.5) * 0.3 > 0.16 })); // green and deep purple side by side, as in the swamp
    plant('cryptLow', low, S.MAT.cryptGreen(), mat.filter((q) => !q.dark), { shadow: false, mirror: () => false }); plant('cryptLowDark', low, S.MAT.cryptDark(), mat.filter((q) => q.dark), { shadow: false, mirror: () => false });
    plant('barclaya', round, S.MAT.cryptDark([0.4, 0.5]), sow(box, 0.62, 21, (x, z) => isle(x, z) * step(0.3, 0.9, pe(x, z)) * step(0.0, 0.2, drift(x + 12, z, 1.7)) * (z < 3 ? 0.8 : 0.3)).filter((p) => free(p.x, p.y + 0.25, p.z, 0.2)).map((p) => ({ ...at(p, 0.8 + r() * 0.5), v: Math.floor(r() * 3) })), {});
    const items = [], big = many(4, (i) => S.makeCrypt(400 + i, { n: 12 + i, L: 0.95, W: 0.21 })), small = many(3, (i) => S.makeCrypt(410 + i, { n: 11, L: 0.55, W: 0.13, lift: 0.75, ny: 12 }));
    for (const p of sow(box, 0.34, 13, (x, z) => isle(x, z) * step(0.2, 0.7, pe(x, z)) * step(0.02, 0.2, drift(x - 7, z, 1.5)) * (z < 3.4 ? 0.85 : 0.2) * (0.25 + 0.75 * gap(x)) * step(1.0, 2.0, Math.hypot(x + 5.4, (z - 0.4) * 0.8)) * step(0.9, 1.6, Math.hypot(x - 7.3, z)))) { if (!free(p.x, p.y + 0.25, p.z, 0.16)) continue; const s = 0.75 + r() * 0.5, tiny = r() < step(1.4, 3.2, p.z); items.push({ foot: [p.x, p.y, p.z], g: drift(p.x * 1.3 + 60, p.z) > -0.12, m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.25, 1, 0.12], r() * 6.28, s), v: tiny ? 4 + Math.floor(r() * 3) : Math.floor(r() * 4), s: seeds(r) }); world.occ.splat(p.x, p.y + 0.3 * s, p.z, 0.4 * s, 0.15, [0.08, 0.14, 0.03]); }
    plant('cryptGreen', [...big, ...small], S.MAT.cryptGreen(), items.filter((q) => q.g), {}); plant('cryptBrown', [...big, ...small], S.MAT.cryptBrown(), items.filter((q) => !q.g), {});
    stems('mist', S.makeMist, [0.5, 0.9, 1.4, 1.9], S.MAT.mist(), sow([-4, 12, -4.5, -3.3], 0.2, 11, (x, z) => isle(x, z) * step(0.1, 0.6, pe(x, z)) * step(0.05, 0.25, drift(x + 5, z, 1)) * gap(x)), (x, z) => ground.bed(x, z) + 1.4, 0.6, { rough: 0.5, mound: 0.8, occ: 0.05, col: [0.16, 0.24, 0.12] });
  },
  async dry(world) {
    const P = await import('./parts.js'), E = await import('../plants/em_plants.js'), { plantMaterial } = await import('../plants/em_mat.js'), r = P.rng(33), g = world.ground, pe = g.pathEdge;
    // Near black where they have lain long, a few big brown ones in front, single yellow ones that fell today
    const vs = ['ovate', 'lance', 'ovate', 'broad', 'lance', 'ovate'].map((s) => P.deadLeaf(s, r)), old = P.litterMaterial([0x15110d, 0x2a2019, 0x43331f, 0x5e4126]), big = P.litterMaterial([0x4a321d, 0x6a4826, 0x7a5630, 0x8a6a3a], 'fallen big'), fresh = P.litterMaterial([0x9a7a24, 0xa88a2c, 0x8a8a34, 0xa05a24], 'fallen fresh');
    P.fall(world, { count: 1800, variants: vs, material: old, seed: 8, tilt: 0.45, size: (r) => 0.3 + 0.65 * r() ** 1.6, density: (x, z) => { const d = world.solid(x, g.bed(x, z) + 0.2, z), heap = P.ss(1.2, 0.1, d); return P.cl(P.ss(-0.1, 0.5, pe(x, z)) * 0.65 + 0.7 * heap * P.ss(-0.5, 0.3, pe(x, z)) + 0.4 * P.ss(0.56, 0.7, P.noise3(x * 0.6, z * 0.8, 4)) + 0.02); } });
    P.fall(world, { count: 34, variants: vs, material: big, seed: 18, tilt: 0.5, size: (r) => 0.9 + 0.6 * r(), density: (x, z) => P.ss(0.5, 3.8, z) });
    P.fall(world, { count: 22, variants: vs, material: fresh, seed: 28, tilt: 0.3, size: (r) => 0.35 + 0.35 * r(), density: () => 1 });
    // Bird's nest ferns on the trunks above the water, as in every wet forest there
    const nest = plantMaterial({ name: 'nest fern', move: { lean: 0.12, give: 18, most: 0.12 }, wax: 0.5, sat: 0.85, dark: 0x25401f, mid: 0x37592a, light: 0x4e7236, young: 0x6c8a44, old: 0x6a5a30, back: 0x64804a, stem: 0x2a1d14, trans: 0.45, rough: 0.35, vein: 'parallel', veinN: 13, veinAmt: 0.1 });
    P.perch(world, { count: 6, up: 1, seed: 41, variants: [0, 1, 2].map((i) => E.rosette(r, { leaves: 20 + i * 4, petiole: 0.05, len: 1.05, w: 0.1, prof: 'strap', rise: 1.25, droop: 0.75, ruf: 0.16, creep: 0.03 })), material: nest, size: (r) => 0.5 + 0.45 * r() ** 1.5, accept: (p, n) => p.y > 8.9 && p.y < 11.5 && n.z > 0.2 && Math.abs(p.x - 3) > 1.6 /* not where the lamp burns */, where: 'dry' });
  },
  twigs({ twig, from, out, r, Vector3 }) { // thin bare branches between the trunks, a finer scale beside the thick wood
    const keepIn = (v) => { v.x = Math.max(-11.6, Math.min(11.6, v.x)); v.z = Math.max(-4.25, Math.min(4.25, v.z)); };
    for (const id of ['T1', 'T1', 'T1', 'T2', 'T2', 'T2', 'T3', 'T4', 'T4', 'T5', 'T6', 'T9', 'P1', 'P1', 'P1', 'P1']) { if (!out[id]) continue; const [p, d, R] = from(id, 0.15 + 0.4 * r(), 0.8); if (p.y > 8.4) continue; d.y += 0.25; twig(p, d, 1.6 + r() * 2.6, Math.min(0.09, R * 0.35), { depth: 2, fork: 0.35, kink: 0.22, stay: keepIn }); }
  },
  // Harlequins between the trunks, a few pearl gouramis that glide above them, shrimp and otos in the moss.
  shoals: 3, amano: 20, cherry: 0, snails: 5,
  shoalAt: [[1, 3.4, 1.6], [4.5, 3, 1], [-7, 3.6, 2.4], [0.5, 5.6, 1], [5, 5.8, 0]],
  bands: { cardinal: [2.2, 5.6], rummynose: [4.4, 7] },
  spots: { archFloor: [22, 5, 22], cave: [-16, 10, 0], knot: [0, 40, 0], clearing: [30, 30, 10], far: [16, 40, -30], left: [-75, 45, 15] },
  places: [['the path', 1.2, 3.4], ['the bend', 2.8, 1.4], ['the far end', 1.8, -2]],
  fish(F, MOTION, BODY, NAMES) {
    const st = (t) => t.trim().split(/\s+/).map(Number);
    F.cory.count = F.hatchet.count = F.ram.count = 0; F.oto.count = 6;
    Object.assign(F.cardinal, { // Trigonostigma heteromorpha: short, deep, a small pointed head
      label: 'Harlequin rasboras', count: 42, len: 0.36,
      U: st('.008 .050 .094 .134 .168 .182 .172 .142 .100 .062 .052'), D: st('.008 .046 .088 .126 .160 .174 .162 .130 .086 .056 .050'), W: st('.008 .032 .052 .062 .066 .064 .057 .047 .033 .020 .010'),
      eye: [0.085, 0.018, 0.09], dorsal: { s0: 0.5, s1: 0.63, h: 0.21, h1: 0.1, a0: 62, a1: 30, rays: 10, seg: 5 }, anal: { s0: 0.68, s1: 0.82, h: 0.13, h1: 0.06, a0: 58, a1: 28, rays: 9, seg: 3 }, adipose: { s: 0.86, len: 0.001 },
    });
    Object.assign(F.rummynose, { // Trichopodus leerii: a flat oval, one long fin below, two feelers
      label: 'Pearl gouramis', count: 5, len: 0.92, rings: 104, seg: 60, cols: 4, coarse: 0.5,
      U: st('.010 .056 .102 .136 .156 .160 .152 .132 .102 .068 .054'), D: st('.010 .058 .110 .158 .192 .202 .192 .164 .120 .074 .056'), W: st('.010 .036 .054 .064 .066 .062 .054 .044 .031 .019 .010'),
      exp: 2.1, snout: 0.022, mouth: 0.035, gill: 0.26, eye: [0.105, 0.028, 0.072],
      dorsal: { s0: 0.52, s1: 0.66, h: 0.2, h1: 0.17, a0: 58, a1: 18, rays: 14, seg: 10 }, anal: { s0: 0.36, s1: 0.95, h: 0.085, h1: 0.2, a0: 62, a1: 22, rays: 34, seg: 7 },
      caudal: { len: 0.25, fork: 0.24, spread: 26, rays: 16, seg: 10 }, pectoral: { s: 0.29, y: -0.03, len: 0.21, w: 32, rays: 10, seg: 7, droop: 0.15 }, pelvic: { s: 0.3, len: 0.72, w: 3, rays: 2, seg: 14 }, adipose: { s: 0.86, len: 0.001 },
    });
    Object.assign(MOTION.rummynose, { ...MOTION.ram, flow: false, pace: 0.34, pitch: 0.4, turn: 1.3, tail: [8, 0.36], fins: [6, 0.22], pecHz: 1.4, hold: 0.05, pause: [2, 8] }); BODY.rummynose = [0.36, 0.3];
  },
  skins: {
    cardinal: ({ s, y, ps, py, sc, light, wave, fine, dust, vec3, vec4, float, mix, smoothstep, abs }) => { // copper, with the black wedge that points at the tail
      const c = mix(mix(vec3(0.27, 0.1, 0.04), vec3(0.2, 0.045, 0.012), smoothstep(-0.08, 0.05, y)), vec3(0.06, 0.028, 0.012), smoothstep(0.08, 0.15, y)).toVar(); c.mulAssign(sc.id.mul(0.24).add(0.86).add(fine.mul(0.12)));
      const u = ps.sub(0.45), half = mix(float(0.098), 0.012, smoothstep(0, 0.52, u)), e = abs(py.add(0.012)).sub(half).add(fine.mul(0.006)).add(dust.mul(0.005)), wedge = smoothstep(0.007, -0.006, e).mul(smoothstep(-0.012, 0.012, u.add(py.mul(0.35)).add(fine.mul(0.006)))).toVar();
      const glow = smoothstep(0.03, 0.004, abs(e)).mul(wedge.oneMinus()).mul(smoothstep(0.38, 0.5, s)); c.assign(mix(c, vec3(0.36, 0.1, 0.018), glow.mul(0.6))); c.assign(mix(c, vec3(0.006, 0.007, 0.012), wedge.mul(0.97))); c.mulAssign(light.mul(0.3).add(0.7));
      const sil = smoothstep(0.03, -0.06, y).mul(wedge.oneMinus()); return { c, gp: vec4(sc.id.mul(30).add(600), 0.45, sil.mul(0.09).add(0.015).add(wave.mul(0.01)), sil.mul(1.1).add(0.15)), r: float(0.32), rim: 0.5 };
    },
    rummynose: ({ s, y, ps, py, sc, light, seed, side, wave, fine, dust, n3, vec3, vec4, mix, smoothstep, float, abs }) => { // pearls on brown silk, an orange breast, a broken dark line from the lip to the tail
      const c = mix(vec3(0.115, 0.105, 0.088), vec3(0.06, 0.05, 0.034), smoothstep(0.0, 0.13, y)).toVar(), breast = smoothstep(-0.05, -0.14, y).mul(smoothstep(0.52, 0.26, s)).toVar();
      c.assign(mix(c, vec3(0.27, 0.07, 0.014), breast.mul(0.8)));
      const p1 = n3(s.mul(44), y.mul(50), seed.mul(9).add(side)), pearl = smoothstep(0.14, 0.34, p1.add(fine.mul(0.1))).mul(breast.mul(0.8).oneMinus()).mul(smoothstep(0.14, 0.24, s)).toVar(); c.assign(mix(c, vec3(0.36, 0.34, 0.33), pearl.mul(0.85)));
      const line = smoothstep(0.017, 0.007, abs(py.sub(0.018).add(wave.mul(0.006))).add(fine.mul(0.006)).add(dust.mul(0.005))).mul(smoothstep(0.96, 0.8, s)).mul(smoothstep(-0.45, 0.0, n3(s.mul(26), 3, seed.mul(5)))); c.assign(mix(c, vec3(0.018, 0.012, 0.009), line.mul(0.9)));
      c.mulAssign(sc.id.mul(0.14).add(0.93)); c.mulAssign(light.mul(0.35).add(0.65)); return { c, gp: vec4(p1.mul(60).add(500), 0.45, pearl.mul(0.1).add(0.006), pearl.mul(1.2).add(0.1)), m: float(0), r: float(0.34), rim: 0.5 };
    },
  },
  // eye: ring near the pupil, upper and lower iris; flesh: what shines through at the root of the tail
  iris: { cardinal: [0xc0a070, 0x7a3a20, 0x8a7060], rummynose: [0xa87838, 0x33200f, 0x3a2c1c] }, flesh: { cardinal: 0x7a3a22, rummynose: 0x5a5040 }, seep: { rummynose: 0.22 }, // seep: how much lamp light glows through the flesh
  fins: { cardinal: [0xa86444, 0xb8582c, 0.06, 0.42], rummynose: [0x9a9280, 0xb08a62, 0.2, 0.62] },
});
