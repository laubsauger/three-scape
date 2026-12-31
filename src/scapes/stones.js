import { base, kelvinLook } from './common.js';
// Wind Over Grass: one leaning father stone, its kin answering it, one unbroken meadow.
export default base({
  name: 'Wind Over Grass', water: 8.6, hour: 11,
  views: { near: { p: [40, 46, 190], t: [6, 50, 0], mm: 56, f: 190 } },
  // The ground does half the work: a steep left bank, a lower right one, and a valley between them that bends behind the right bank and is lost.
  bed: { x: [-120, -80, -30, 10, 45, 85, 120], z: [45, 20, 0, -22, -45], y: [[12, 9, 6, 3.5, 4, 8, 11], [22, 21, 15, 6, 8, 20, 23], [34, 35, 27, 9, 12, 32, 33], [44, 45, 34, 12, 9, 20, 30], [52, 52, 38, 17, 9, 11, 22]] },
  rocks: [ // father, a clearly smaller mother, then only small kin; a trail of them leads from the father's foot to the front
    { id: 'K1', p: [-34, 41, -8], s: [42, 82, 34], r: [18, -6, -24], fill: 0.74, tone: 0.42 },
    { id: 'K2', p: [-80, 44, -4], s: [24, 28, 20], r: [-20, 0, -28], fill: 0.7, tone: 0.55 },
    { id: 'K3', p: [68, 27, -10], s: [30, 40, 25], r: [-14, 4, -25], fill: 0.72, tone: 0.35 },
    { id: 'K4', p: [-4, 13, 12], s: [19, 13, 15], r: [30, 0, -18], fill: 0.68, tone: 0.5 },
    { id: 'K5', p: [97, 24, 12], s: [18, 13, 13], r: [20, 0, -18], fill: 0.68, tone: 0.6 },
    { id: 'K6', p: [-55, 23, 17], s: [16, 12, 13], r: [-35, 0, -18], fill: 0.66, tone: 0.45 },
    { id: 'K7', p: [16, 6, 25], s: [10, 6, 8], r: [12, 0, -16], fill: 0.66, tone: 0.5 },
    { id: 'K8', p: [-99, 46, -26], s: [15, 13, 12], r: [10, 0, -18], fill: 0.68, tone: 0.4 },
    { id: 'K9', p: [34, 14, -30], s: [10, 9, 8], r: [-20, 0, -18], fill: 0.68, tone: 0.5 },
    { id: 'K10', p: [-15, 11, 25], s: [9, 7, 8], r: [60, 0, -16], fill: 0.66, tone: 0.5 },
    { id: 'K11', p: [2, 6, 32], s: [6, 4, 5], r: [80, 0, -16], fill: 0.66, tone: 0.55 },
    { id: 'K12', p: [27, 6, 14], s: [6, 4, 5], r: [-40, 0, -16], fill: 0.66, tone: 0.45 },
  ],
  dip: 62, beds: 0.75, crisp: 0.9, rubble: 300, litter: 0, leaves: 0.5, floaters: 0, pearls: 60, stoneTint: [0.92, 1.0, 1.1],
  epi: { anub: 0, buce: 0, bolb: 0, wood: 0, stone: 0, sprigs: 0 }, noEpi: true,
  chemistry: { absorb: [0.017, 0.006, 0.006], haze: [0.24, 0.35, 0.34] },
  look: kelvinLook(-0.75, 1.12, (U) => { U.godray.value = 0.8; U.mist.value = 0.00006; U.halo.value = 0.6; U.backPool.value.setRGB(0.022, 0.031, 0.035); U.backAt.value.set(5, 4.2, 0); U.backReach.value.set(9, 3, 0); }),
  rig: { lamps: [
    { x: -13, z: 3.5, power: 2.9, aim: [-1.5, 3, 0], cone: [10, 25] }, // rakes across the father stone from the left
    { x: 8, z: -5, power: 0.9, aim: [5, 1, 0.5], cone: [11, 26], tint: [0.95, 1, 1.08] }, // from behind, through the grass
    { x: 1, z: 5, power: 0.4, aim: [0, 1, 0], cone: [25, 42], tint: [0.9, 1, 1.1] }] },
  plant(k) {
    const { sow, plant, many, seeds, drift, step, clamp, ground, world, S, placeMatrix, rng, fbm3, box } = k;
    const r = rng(4), H = [0.32, 0.46, 0.62, 0.8], vs = H.flatMap((h, i) => [S.makeHairgrass(200 + i, h, 17, 0.09), S.makeHairgrass(210 + i, h, 15, 0.13)]);
    const mc = (x, z) => step(1.2, 3.4, z + drift(x, z, 1.2) * 2.4);
    plant('hairgrass', vs, S.MAT.hairgrass({ old: 0x66703c, mid: 0x47632d, young: 0x6f8c45, back: 0x647f40 }), sow(box, 0.115, 2, (x, z) => 0.98 - mc(x, z) * 0.9).map((p) => {
      const near = clamp(1.2 - world.solid(p.x, p.y + 0.2, p.z)), t = clamp(0.3 + drift(p.x, p.z, 1.1) * 1.1 + near * 0.35 - p.z * 0.05), v = clamp(Math.floor(t * 4 + r() * 0.8), 0, 3);
      world.occ.splat(p.x, p.y + 0.12, p.z, 0.16, 0.015, [0.1, 0.2, 0.03]);
      return { m: placeMatrix([p.x, p.y, p.z], [0.42 + (r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25], r() * 6.28, 0.85 + r() * 0.35), v: v * 2 + (r() < 0.5 ? 1 : 0), s: seeds(r, 0.55, 0.5 + drift(p.x, p.z, 0.7)) };
    }), { shadow: false, mirror: () => true, tall: 0.8 });
    plant('monteCarlo', many(5, (i) => S.makeMonteCarlo(100 + i)), S.MAT.monteCarlo(), sow(box, 0.125, 1, (x, z) => mc(x, z) * 0.95, 0.07).map((p) => ({ m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4 + 0.1], r() * 6.28, 0.8 + r() * 0.4), v: Math.floor(r() * 5), s: seeds(r, 0.45) })), { shadow: false, mirror: () => true });
  },
  // One school, and nothing else that draws the eye: green rasboras that turn over the grass like a flock, small grazers below.
  shoals: 2, amano: 16, cherry: 0, snails: 0,
  shoalAt: [[4, 5.6, 1], [6, 5.2, 1.6], [0, 5, 1], [0, 5, 1]],
  bands: { cardinal: [2.2, 7] },
  fish(F) {
    const st = (t) => t.trim().split(/\s+/).map(Number);
    F.rummynose.count = F.ram.count = F.cory.count = F.hatchet.count = 0; F.oto.count = 5;
    Object.assign(F.cardinal, { // Microdevario kubotai, two centimetres of green light; no fish of the other tanks looks like it
      label: 'Neon green rasboras', count: 110, len: 0.24,
      U: st('.008 .042 .070 .090 .102 .104 .098 .084 .062 .042 .038'), D: st('.008 .044 .078 .104 .118 .118 .106 .084 .058 .040 .037'), W: st('.008 .030 .048 .056 .058 .055 .048 .038 .026 .016 .009'), eye: [0.095, 0.02, 0.105],
      dorsal: { s0: 0.55, s1: 0.65, h: 0.16, h1: 0.08, a0: 60, a1: 30, rays: 9, seg: 4 }, anal: { s0: 0.66, s1: 0.8, h: 0.11, h1: 0.05, a0: 58, a1: 28, rays: 13, seg: 3 }, adipose: { s: 0.86, len: 0.001 },
    });
  },
  skins: { cardinal: ({ s, y, py, light, fine, vec3, vec4, float, mix, smoothstep, abs }) => { // yellow-green all along the back, a brighter thread through it, clear below
    const back = smoothstep(-0.06, 0.015, y), thread = smoothstep(0.016, 0.005, abs(py.sub(0.022))).mul(smoothstep(0.2, 0.3, s)), c = mix(vec3(0.065, 0.08, 0.035), vec3(0.055, 0.11, 0.006), back).toVar();
    c.assign(mix(c, vec3(0.2, 0.32, 0.015), thread.mul(0.8))); c.mulAssign(fine.mul(0.15).add(1)); c.mulAssign(light.mul(0.35).add(0.65)); return { c, gp: vec4(545, 0.5, back.mul(0.12).add(thread.mul(0.12)).add(0.03), 0.2), m: float(0) };
  } },
  // eye: ring near the pupil, upper and lower iris; flesh: what shines through at the root of the tail
  iris: { cardinal: [0x9aa488, 0x2c3420, 0x4a5240] }, flesh: { cardinal: 0x6c7048 }, seep: { cardinal: 0.35 },
  fins: { cardinal: [0x9aa070, 0xa0a860, 0.05, 0.35] },
});
