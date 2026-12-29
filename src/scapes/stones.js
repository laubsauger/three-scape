import { base, kelvinLook } from './common.js';
// Wind Over Grass: one leaning father stone, its kin answering it, one unbroken meadow.
export default base({
  name: 'Wind Over Grass', water: 8.6, hour: 11,
  views: { near: { p: [40, 46, 190], t: [6, 50, 0], mm: 56, f: 190 } },
  bed: { x: [-120, -80, -30, 10, 45, 85, 120], z: [45, 20, 0, -22, -45], y: [[6, 6, 6, 4.5, 4, 5, 6], [10, 12, 13, 8, 7, 8, 8], [16, 20, 22, 13, 10, 13, 12], [22, 28, 28, 18, 14, 19, 17], [27, 33, 32, 23, 18, 24, 22]] },
  rocks: [
    { id: 'K1', p: [-31, 38, -8], s: [40, 78, 34], r: [18, -6, -24], fill: 0.74, tone: 0.42 },
    { id: 'K2', p: [-66, 26, -4], s: [30, 42, 26], r: [-20, 0, -30], fill: 0.7, tone: 0.55 },
    { id: 'K3', p: [41, 23, -14], s: [34, 46, 28], r: [-14, 4, -27], fill: 0.72, tone: 0.35 },
    { id: 'K4', p: [2, 15, 10], s: [22, 15, 17], r: [30, 0, -16], fill: 0.68, tone: 0.5 },
    { id: 'K5', p: [74, 14, 2], s: [24, 17, 16], r: [20, 0, -15], fill: 0.68, tone: 0.6 },
    { id: 'K6', p: [-50, 14, 21], s: [17, 11, 13], r: [-35, 0, -14], fill: 0.66, tone: 0.45 },
    { id: 'K7', p: [21, 9, 22], s: [11, 7, 9], r: [12, 0, -12], fill: 0.66, tone: 0.5 },
    { id: 'K8', p: [-95, 23, -22], s: [20, 16, 14], r: [10, 0, -16], fill: 0.68, tone: 0.4 },
    { id: 'K9', p: [95, 21, -28], s: [16, 12, 11], r: [-20, 0, -14], fill: 0.68, tone: 0.5 },
    { id: 'K10', p: [-12, 14, 24], s: [9, 7, 8], r: [60, 0, -12], fill: 0.66, tone: 0.5 },
  ],
  dip: -64, crisp: 0.75, rubble: 60, litter: 0, leaves: 0.5, floaters: 0, pearls: 60, stoneTint: [0.92, 1.0, 1.1],
  epi: { anub: 0, buce: 14, bolb: 0, wood: 0, stone: 7, sprigs: 700 },
  look: kelvinLook(-0.75, 1.12, (U) => { U.fogColor.value.setRGB(0.24, 0.35, 0.34); U.absorb.value.set(0.017, 0.006, 0.006); U.halo.value = 3.4; U.godray.value = 1.8; U.halo.value = 0.8; U.backPool.value.setRGB(0.085, 0.115, 0.125); U.backAt.value.set(5, 4.2, 0); U.backReach.value.set(9, 3, 0); }),
  rig: { lamps: [
    { x: -13, z: 3.5, power: 2.9, aim: [-1.5, 3, 0], cone: [10, 25] }, // rakes across the father stone from the left
    { x: 8, z: -5, power: 1.5, aim: [5, 1, 0.5], cone: [11, 26], tint: [0.95, 1, 1.08] }, // from behind, through the grass
    { x: 1, z: 5, power: 0.4, aim: [0, 1, 0], cone: [25, 42], tint: [0.9, 1, 1.1] }] },
  plant(k) {
    const { sow, plant, many, seeds, drift, step, clamp, ground, world, S, placeMatrix, rng, fbm3, box } = k;
    const r = rng(4), H = [0.32, 0.46, 0.62, 0.8], vs = H.flatMap((h, i) => [S.makeHairgrass(200 + i, h, 17, 0.09), S.makeHairgrass(210 + i, h, 15, 0.13)]);
    const mc = (x, z) => step(1.2, 3.4, z + drift(x, z, 1.2) * 2.4);
    plant('hairgrass', vs, S.MAT.hairgrass(), sow(box, 0.115, 2, (x, z) => 0.98 - mc(x, z) * 0.9).map((p) => {
      const near = clamp(1.2 - world.solid(p.x, p.y + 0.2, p.z)), t = clamp(0.3 + drift(p.x, p.z, 1.1) * 1.1 + near * 0.35 - p.z * 0.05), v = clamp(Math.floor(t * 4 + r() * 0.8), 0, 3);
      world.occ.splat(p.x, p.y + 0.12, p.z, 0.16, 0.015, [0.1, 0.2, 0.03]);
      return { m: placeMatrix([p.x, p.y, p.z], [0.24 + (r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25], r() * 6.28, 0.85 + r() * 0.35), v: v * 2 + (r() < 0.5 ? 1 : 0), s: seeds(r, 0.55, 0.5 + drift(p.x, p.z, 0.7)) };
    }), { shadow: false, mirror: () => false });
    plant('monteCarlo', many(5, (i) => S.makeMonteCarlo(100 + i)), S.MAT.monteCarlo(), sow(box, 0.125, 1, (x, z) => mc(x, z) * 0.95, 0.07).map((p) => ({ m: placeMatrix([p.x, p.y, p.z], [(r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4 + 0.1], r() * 6.28, 0.8 + r() * 0.4), v: Math.floor(r() * 5), s: seeds(r, 0.45) })), { shadow: false, mirror: () => false });
  },
  fish(F) { F.cardinal.count = 110; F.cardinal.len = 0.27; F.rummynose.count = 2; F.ram.count = 2; F.cory.count = 1; F.oto.count = 5; F.hatchet.count = 1; }, amano: 16, cherry: 2, shoals: 1,
  skins: { cardinal: ({ s, y, vec3, mix, smoothstep }) => ({ c: mix(mix(vec3(0.12, 0.115, 0.1), vec3(0.17, 0.012, 0.008), smoothstep(0.02, -0.04, y).mul(smoothstep(0.55, 0.7, s)).mul(0.55)), vec3(0.01, 0.03, 0.035), smoothstep(0.015, 0.03, y)) }) },
  arrange(by, M) {
    const r = Math.random; const R = (() => { let q = 5; return () => (q = (q * 16807) % 2147483647) / 2147483647; })(); let i = 0;
    for (const a of by.cardinal) { const t = R() * 2 - 1, u = t * 1.0, w = Math.sqrt(-2 * Math.log(R() + 1e-3)) * 0.42, b = R() * 6.28; a.x = 4.3 + u * 4.0; a.y = 5.7 + Math.sin(u * 1.7) * 0.75 + Math.cos(b) * w * 0.8; a.z = 1.0 + Math.sin(b) * w * 1.4 - u * 0.5; a.yaw = 3.14 + 0.18 * Math.cos(u * 1.7) + (R() - 0.5) * 0.3; a.pitch = -0.12 * Math.cos(u * 1.7); i++; }
    for (const k of ['rummynose', 'ram', 'cory', 'hatchet']) for (const a of by[k]) a.y = -60;
  },
});
