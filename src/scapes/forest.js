import { SHAPE } from '../plants/leaf.js';
import { base, kelvinLook, trunk } from './common.js';
export default base({
  name: 'The Standing Wood', water: 8.0, hour: 12, seed: 7,
  views: { near: { p: [10, 34, 200], t: [22, 38, 0], mm: 56, f: 195 } },
  bed: { x: [-120, -80, -45, 0, 40, 80, 120], z: [45, 20, 0, -22, -45], y: [[6, 6, 6, 3.5, 3, 5, 6], [11, 11, 10, 5, 4, 8, 10], [18, 17, 14, 7, 5, 12, 16], [27, 25, 20, 12, 9, 17, 23], [34, 32, 27, 18, 15, 23, 29]] },
  path: [[6, 45, 22], [16, 28, 17], [30, 12, 12], [31, -4, 8.5], [20, -18, 6], [15, -30, 4], [19, -43, 2.2]],
  wood: [
    ...trunk('T1', -42, 6, 13, { bed: 11, lean: [0.2, -0.04], n: 7, spread: 3.3, seed: 1, front: true }),
    ...trunk('T2', 63, -2, 7.4, { bed: 9, lean: [-0.16, 0], n: 6, spread: 3.4, seed: 2 }),
    ...trunk('T3', -98, -10, 5.2, { bed: 19, lean: [-0.06, 0], n: 5, spread: 3, seed: 3 }),
    ...trunk('T4', -17, -24, 4, { bed: 15, lean: [0.1, 0], n: 5, spread: 3.2, seed: 4 }),
    ...trunk('T5', 47, -28, 3.1, { bed: 13, lean: [-0.02, 0], n: 4, spread: 3, seed: 5 }),
    ...trunk('T6', 103, -20, 5, { bed: 19, lean: [0.05, 0], n: 5, spread: 3, seed: 6 }),
    ...trunk('T7', 2, -39, 2, { bed: 18, lean: [-0.04, 0], n: 3, spread: 3, seed: 7 }),
    ...trunk('T8', 86, -38, 2.2, { bed: 22, lean: [0.02, 0], n: 3, spread: 3, seed: 8 }),
    ...trunk('T9', -76, -36, 3, { bed: 26, lean: [0.05, 0], n: 3, spread: 3, seed: 9 }),
    ...trunk('T10', 27, -41, 1.6, { bed: 16, lean: [-0.02, 0], n: 3, spread: 3, seed: 10 }),
    ...trunk('T11', -31, -40, 1.9, { bed: 22, lean: [-0.03, 0], n: 3, spread: 3, seed: 11 }),
    { id: 'F1', solo: true, pts: [[-24, 9, 22, 3.6], [-4, 9, 15, 3.2], [10, 11, 9, 2.4], [20, 15, 5, 1]] },
  ],
  rocks: [{ id: 'K1', p: [-22, 9, 12], s: [15, 10, 12], r: [20, 0, -10] }, { id: 'K2', p: [50, 8, 13], s: [17, 11, 12], r: [-30, 0, -10] }, { id: 'K3', p: [30, 9, -14], s: [9, 7, 8], r: [10, 0, -10] }, { id: 'K4', p: [-70, 14, 20], s: [14, 9, 11], r: [40, 0, -10] }],
  rubble: 40, litter: 60, leaves: 70, floaters: 26, frogbit: 0, pearls: 40, woodTint: [0.85, 0.82, 0.78],
  zones: { floaters: [[-118, -42], [-70, -42], [-74, 0], [-118, 6]] },
  epi: { anub: 0, buce: 0, bolb: 30, fern: 64, fernY: 1.6, fernK: -0.02, wood: 150, stone: 14, tufts: 40, up: -0.25, gap: 0.42, moss: 0.52, sprigs: 11000, anubY: 3 },
  chemistry: { absorb: [0.024, 0.006, 0.02], scatter: 0.0024, haze: [0.15, 0.3, 0.17] },
  look: kelvinLook(-0.05, 1.05, (U) => { U.godray.value = 1.5; U.halo.value = 0.6; U.backPool.value.setRGB(0.09, 0.115, 0.04); U.backAt.value.set(2.2, 4.6, 0); U.backReach.value.set(4.2, 4.4, 0); }),
  rig: { lamps: [
    { x: 5, z: -6, power: 3.0, aim: [2.2, 0, 0.8], cone: [11, 28], tint: [1.06, 1.02, 0.85] }, // falls down the path from the far end
    { x: -9, z: 5, power: 1.25, aim: [-5, 2.5, 0], cone: [14, 32] },
    { x: 10, z: 4, power: 0.85, aim: [6.5, 2, 0], cone: [14, 34], tint: [0.95, 1.02, 1] }] },
  plant(k) {
    const { sow, plant, stems, inner, many, seeds, drift, step, clamp, ground, world, S, placeMatrix, rng, free, box } = k, r = rng(4), pe = ground.pathEdge, soil = (x, z) => step(0.0, 0.4, pe(x, z) + drift(x, z, 2.5) * 0.25);
    const mc = (x, z) => step(0.9, 0.2, pe(x, z)) * 0.7 + step(2.0, 3.8, z);
    plant('hairgrass', [0.32, 0.46, 0.62, 0.8].flatMap((h, i) => [S.makeHairgrass(200 + i, h, 17, 0.09), S.makeHairgrass(210 + i, h, 15, 0.13)]), S.MAT.hairgrass(), sow(box, 0.17, 2, (x, z) => soil(x, z) * 0.7 * step(3, -1, z)).map((p) => ({ m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3], r() * 6.28, 0.9 + r() * 0.3), v: Math.floor(r() * 8), s: seeds(r, 0.5) })), { shadow: false, mirror: () => false });
// Cryptocoryne minima in front, hand high at most; Barclaya motleyi with its round leaves at the feet of the trunks.
    const low = many(4, (i) => S.makeCrypt(430 + i, { n: 7, L: 0.24, W: 0.095, lift: 0.6, ny: 8 })), round = many(3, (i) => S.makeCrypt(440 + i, { n: 8 + i, L: 0.5, W: 0.34, lift: 0.62, ny: 14, shape: SHAPE.round }));
    const at = (p, k) => ({ foot: [p.x, p.y, p.z], m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.3, 1, 0.1], r() * 6.28, k), s: seeds(r) });
    const mat = sow(box, 0.2, 1, (x, z) => soil(x, z) * clamp(mc(x, z))).map((p) => ({ ...at(p, 0.75 + r() * 0.5), v: Math.floor(r() * 4), dark: drift(p.x * 1.2 + 9, p.z, 1.6) + (r() - 0.5) * 0.3 > 0.16 })); // green and deep purple side by side, as in the swamp
    plant('cryptLow', low, S.MAT.cryptGreen(), mat.filter((q) => !q.dark), { shadow: false, mirror: () => false }); plant('cryptLowDark', low, S.MAT.cryptDark(), mat.filter((q) => q.dark), { shadow: false, mirror: () => false });
    plant('barclaya', round, S.MAT.cryptDark(), sow(box, 0.62, 21, (x, z) => step(0.3, 0.9, pe(x, z)) * step(0.0, 0.2, drift(x + 12, z, 1.7)) * (z < 3 ? 0.8 : 0.3)).filter((p) => free(p.x, p.y + 0.25, p.z, 0.2)).map((p) => ({ ...at(p, 0.8 + r() * 0.5), v: Math.floor(r() * 3) })), {});
    const items = [], big = many(4, (i) => S.makeCrypt(400 + i, { n: 12 + i, L: 0.95, W: 0.21 })), small = many(3, (i) => S.makeCrypt(410 + i, { n: 11, L: 0.55, W: 0.13, lift: 0.75, ny: 12 }));
    for (const p of sow(box, 0.34, 13, (x, z) => step(0.2, 0.7, pe(x, z)) * step(-0.18, 0.06, drift(x - 7, z, 1.5)) * (z < 3.4 ? 0.95 : 0.2) * step(1.5, 2.4, Math.hypot(x + 4.0, (z - 1.4) * 0.8)) * step(1.0, 1.6, Math.hypot(x - 6.4, z - 0.6)))) { if (!free(p.x, p.y + 0.25, p.z, 0.16)) continue; const s = 0.75 + r() * 0.5, tiny = r() < step(1.4, 3.2, p.z); items.push({ foot: [p.x, p.y, p.z], g: drift(p.x * 1.3 + 60, p.z) > -0.12, m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.25, 1, 0.12], r() * 6.28, s), v: tiny ? 4 + Math.floor(r() * 3) : Math.floor(r() * 4), s: seeds(r) }); world.occ.splat(p.x, p.y + 0.3 * s, p.z, 0.4 * s, 0.15, [0.08, 0.14, 0.03]); }
    plant('cryptGreen', [...big, ...small], S.MAT.cryptGreen(), items.filter((q) => q.g), {}); plant('cryptBrown', [...big, ...small], S.MAT.cryptBrown(), items.filter((q) => !q.g), {});
    stems('mist', S.makeMist, [0.5, 0.9, 1.4, 1.9], S.MAT.mist(), sow([-4, 12, -4.5, -3.3], 0.2, 11, (x, z) => step(0.1, 0.6, pe(x, z)) * step(0.05, 0.25, drift(x + 5, z, 1))), (x, z) => ground.bed(x, z) + 1.4, 0.6, { rough: 0.5, mound: 0.8, occ: 0.05, col: [0.16, 0.24, 0.12] });
  },
  // Harlequins between the trunks, a few pearl gouramis that glide above them, shrimp and otos in the moss.
  shoals: 3, amano: 10, cherry: 28, snails: 6,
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
    Object.assign(MOTION.rummynose, { ...MOTION.ram, pace: 0.34, pitch: 0.4, turn: 1.3, tail: [8, 0.36], fins: [6, 0.22], pecHz: 1.4, hold: 0.05, pause: [2, 8] }); BODY.rummynose = [0.36, 0.3];
  },
  skins: {
    cardinal: ({ s, y, ps, py, sc, light, wave, fine, dust, vec3, vec4, float, mix, smoothstep, abs }) => { // copper, with the black wedge that points at the tail
      const c = mix(mix(vec3(0.27, 0.1, 0.04), vec3(0.2, 0.045, 0.012), smoothstep(-0.08, 0.05, y)), vec3(0.06, 0.028, 0.012), smoothstep(0.08, 0.15, y)).toVar(); c.mulAssign(sc.id.mul(0.24).add(0.86).add(fine.mul(0.12)));
      const u = ps.sub(0.45), half = mix(float(0.098), 0.012, smoothstep(0, 0.52, u)), e = abs(py.add(0.012)).sub(half).add(fine.mul(0.006)).add(dust.mul(0.005)), wedge = smoothstep(0.007, -0.006, e).mul(smoothstep(-0.012, 0.012, u.add(py.mul(0.35)).add(fine.mul(0.006)))).toVar();
      const glow = smoothstep(0.03, 0.004, abs(e)).mul(wedge.oneMinus()).mul(smoothstep(0.38, 0.5, s)); c.assign(mix(c, vec3(0.36, 0.1, 0.018), glow.mul(0.6))); c.assign(mix(c, vec3(0.006, 0.007, 0.012), wedge.mul(0.97))); c.mulAssign(light.mul(0.3).add(0.7));
      const sil = smoothstep(0.03, -0.06, y).mul(wedge.oneMinus()); return { c, gp: vec4(sc.id.mul(30).add(600), 0.45, sil.mul(0.09).add(0.015).add(wave.mul(0.01)), sil.mul(1.1).add(0.15)), r: float(0.32), rim: 0.5 };
    },
    rummynose: ({ s, y, ps, py, sc, light, seed, side, wave, fine, dust, n3, vec3, vec4, mix, smoothstep, float, abs }) => { // pearls on brown silk, an orange breast, a broken dark line from the lip to the tail
      const c = mix(vec3(0.17, 0.115, 0.075), vec3(0.085, 0.06, 0.036), smoothstep(0.0, 0.13, y)).toVar(), breast = smoothstep(-0.0, -0.1, y).mul(smoothstep(0.62, 0.26, s)).toVar();
      c.assign(mix(c, vec3(0.34, 0.075, 0.01), breast.mul(0.85)));
      const p1 = n3(s.mul(44), y.mul(50), seed.mul(9).add(side)), pearl = smoothstep(0.14, 0.34, p1.add(fine.mul(0.1))).mul(breast.mul(0.8).oneMinus()).mul(smoothstep(0.14, 0.24, s)).toVar(); c.assign(mix(c, vec3(0.36, 0.34, 0.33), pearl.mul(0.85)));
      const line = smoothstep(0.017, 0.007, abs(py.sub(0.018).add(wave.mul(0.006))).add(fine.mul(0.006)).add(dust.mul(0.005))).mul(smoothstep(0.96, 0.8, s)).mul(smoothstep(-0.45, 0.0, n3(s.mul(26), 3, seed.mul(5)))); c.assign(mix(c, vec3(0.018, 0.012, 0.009), line.mul(0.9)));
      c.mulAssign(sc.id.mul(0.14).add(0.93)); c.mulAssign(light.mul(0.35).add(0.65)); return { c, gp: vec4(p1.mul(60).add(500), 0.45, pearl.mul(0.1).add(0.006), pearl.mul(1.2).add(0.1)), m: float(0), r: float(0.34), rim: 0.5 };
    },
  },
  fins: { cardinal: [0xa86444, 0xb8582c, 0.06, 0.42], rummynose: [0xa89078, 0xc88a58, 0.2, 0.62] },
  arrange(by, M) {
    const R = (() => { let q = 9; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
    by.cardinal.forEach((a, i) => { const t = i / by.cardinal.length; a.x = -0.8 + t * 5.4 + (R() - 0.5) * 0.9; a.y = 3.1 + Math.sin(t * 3) * 0.9 + (R() - 0.5) * 0.9; a.z = 1.6 - t * 2.6 + (R() - 0.5) * 1.1; a.yaw = 0.35 + (R() - 0.5) * 0.35; a.pitch = 0; });
    by.rummynose.forEach((a, i) => { a.x = [0.4, 1.7, -7, 5, 8.6][i]; a.y = [6.1, 5.6, 5.2, 6.4, 5][i]; a.z = [1.2, 0.6, 2, -1, 1][i]; a.yaw = [0.3, 2.9, 0.5, 3.4, 2.6][i]; a.pitch = 0; });
  },
});
