import { base, kelvinLook, rng } from './common.js';
// The Blue Shore: a slope of pale boulders falls away into blue; a town of shells on the open sand.
const q = rng(8), rocks = [
  { p: [-62, 40, -14], s: [66, 64, 46], r: [12, 0, -10] }, { p: [-100, 32, 8], s: [44, 52, 42], r: [-20, 4, -8] }, { p: [-90, 63, -22], s: [48, 32, 36], r: [30, 3, 8] }, { p: [-26, 26, -20], s: [42, 42, 36], r: [-15, 0, -12] }, { p: [-58, 16, 18], s: [38, 28, 28], r: [35, 0, -10] },
  { p: [-24, 13, 14], s: [27, 21, 22], r: [-25, 0, -8] }, { p: [2, 17, -24], s: [27, 25, 24], r: [15, 0, -10] }, { p: [-90, 12, 34], s: [28, 19, 18], r: [10, 0, -9] }, { p: [-46, 68, -28], s: [27, 22, 24], r: [-10, 6, -12] }, { p: [-3, 9.5, 5], s: [15, 12, 13], r: [40, 0, -8] },
  { p: [92, 27, -26], s: [44, 42, 32], r: [20, 0, -10] }, { p: [60, 17, -32], s: [26, 23, 21], r: [-30, 0, -9] }, { p: [110, 14, 2], s: [22, 20, 24], r: [5, 0, -8] }, { p: [76, 10, -8], s: [15, 11, 13], r: [50, 0, -10] }, { p: [-40, 7, 34], s: [14, 9, 11], r: [70, 0, -8] },
].map((k, i) => ({ id: `K${i}`, fill: 0.68, tone: 0.55 + 0.3 * q(), ...k }));
export default base({
  name: 'The Blue Shore', water: 9.4, hour: 12,
  views: { near: { p: [54, 30, 165], t: [40, 21, 18], mm: 56, f: 145 } },
  bed: { x: [-120, -60, 0, 40, 80, 120], z: [45, 20, 0, -22, -45], y: [[7, 6, 5, 4.5, 5, 6], [10, 9, 6.5, 5.5, 6, 8], [15, 13, 8, 7, 8, 12], [22, 19, 12, 10, 13, 18], [29, 25, 17, 14, 19, 25]] },
  path: [[-119, 0, 70], [119, 0, 70]], rocks, crisp: 0.12, round: 0.86, worn: 0.45, sand: true, rubble: 340, litter: 0, leaves: 0.5, floaters: 0, pearls: 0, stoneTint: [1.75, 1.6, 1.35],
  epi: { anub: 0, buce: 0, bolb: 0, wood: 0, stone: 0, tufts: 0, sprigs: 0 }, noEpi: true,
  look: kelvinLook(-0.95, 1.25, (U) => { U.fogColor.value.setRGB(0.045, 0.24, 0.6); U.absorb.value.set(0.055, 0.0135, 0.0045); U.scatter.value = 0.0035; U.halo.value = 0.35; U.godray.value = 1.25; U.backPool.value.setRGB(0.012, 0.075, 0.15); U.backAt.value.set(4.5, 6.6, 0); U.backReach.value.set(7, 2.2, 0); U.backWash.value.setRGB(0.004, 0.035, 0.1); }),
  rig: { lamps: [
    { x: 9, z: -4, power: 3.4, aim: [3.6, 0.5, 1.4], cone: [8, 22] }, // one sun, on the town of shells
    { x: -11, z: -4, power: 1.5, aim: [-5.5, 5, 0.5], cone: [9, 24], tint: [0.85, 1, 1.12] }, // skims the boulder tops
    { x: 0, z: 6, power: 0.3, aim: [-1, 3, 0], cone: [25, 44], tint: [0.6, 0.95, 1.3] }] },
  plant() {},
  async dry(world) { // the shells
    const { BufferGeometry, BufferAttribute, Matrix4, Vector3, Quaternion, Euler } = await import('three/webgpu'), T = await import('three/tsl'), { tankMaterial } = await import('../core/material.js'), r = rng(5);
    const pos = [], uv = [], idx = [], N = 150, M = 14, turns = 4.6;
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * 6.283, g = Math.exp(-(1 - t) * 3.0), R = 0.5 * g, tube = 0.46 * g, h = 1.05 * (1 - g); for (let j = 0; j <= M; j++) { const b = (j / M) * 6.283, d = R + Math.cos(b) * tube; pos.push(Math.cos(a) * d, h + Math.sin(b) * tube * 1.05, Math.sin(a) * d); uv.push(t, j / M); if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2); } } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals();
    const s = T.attribute('iSeed', 'vec4'), u = T.uv(), band = T.sin(u.y.mul(19)).mul(0.5).add(0.5).mul(T.sin(u.x.mul(400)).mul(0.15).add(0.85));
    const mat = tankMaterial({ name: 'shells', color: T.mix(T.mix(T.color(0xb9a68a), T.color(0xe8dfcf), s.x), T.color(0x7d5c42), band.mul(s.y).mul(0.55)), roughness: T.float(0.55) }), ms = [];
    for (let i = 0, t = 0; i < 95 && t < 4000; t++) { const c = r() < 0.75 ? [4.2, 2.0, 3.1, 1.3] : [-0.6, 3.2, 1.6, 0.8], x = c[0] + (r() + r() - 1) * c[2], z = Math.min(4.2, c[1] + (r() + r() - 1) * c[3]), y = world.ground.bed(x, z); if (world.solid(x, y + 0.1, z) < 0.15) continue; const k = 0.17 + r() * 0.13; ms.push(new Matrix4().compose(new Vector3(x, y + k * 0.32, z), new Quaternion().setFromEuler(new Euler(1.2 + r() * 0.8, r() * 6.28, (r() - 0.5) * 0.8)), new Vector3(k, k, k))); i++; }
    world.place(world.instances(g, mat, ms, null, 3), 'wet'); world.shells = ms;
  },
  fish(F) {
    F.cardinal.count = 44; F.cardinal.len = 0.78; for (const k of ['U', 'D']) F.cardinal[k] = F.cardinal[k].map((v) => v * 0.78); Object.assign(F.cardinal, { dorsal: { s0: 0.32, s1: 0.86, h: 0.11, h1: 0.14, a0: 66, a1: 25, rays: 20, seg: 6 }, caudal: { len: 0.24, fork: 0.5, spread: 26, rays: 18, seg: 8 }, anal: { s0: 0.66, s1: 0.85, h: 0.1, h1: 0.12, a0: 58, a1: 22, rays: 10, seg: 5 }, adipose: { s: 0.86, len: 0.001 } });
    F.rummynose.count = 18; F.rummynose.len = 0.42; for (const k of ['U', 'D']) F.rummynose[k] = F.rummynose[k].map((v) => v * 1.12); Object.assign(F.rummynose, { dorsal: { s0: 0.28, s1: 0.88, h: 0.12, h1: 0.14, a0: 70, a1: 25, rays: 20, seg: 5 }, caudal: { len: 0.24, fork: 0.02, spread: 22, rays: 16, seg: 7 }, adipose: { s: 0.86, len: 0.001 } });
    F.ram.count = 2; F.oto.count = 1; F.cory.count = 1; F.hatchet.count = 1;
  }, amano: 1, cherry: 1, shoals: 1,
  skins: {
    cardinal: ({ s, y, seed, vec3, vec4, mix, smoothstep, float, step }) => ({ c: mix(mix(vec3(0.05, 0.075, 0.16), vec3(0.16, 0.17, 0.2), smoothstep(0.02, -0.07, y)), vec3(0.34, 0.21, 0.01), smoothstep(0.86, 1.0, s).mul(step(0.45, seed))), gp: vec4(500, 0.8, 0.16, 1.0) }),
    rummynose: ({ s, y, vec3, vec4, sin, mix, smoothstep, float }) => ({ c: mix(vec3(0.32, 0.28, 0.22), vec3(0.045, 0.032, 0.022), smoothstep(-0.1, 0.35, sin(s.mul(88))).mul(smoothstep(0.2, 0.26, s))), gp: vec4(500, 0.3, 0.04, 0.4), m: float(0) }),
  },
  fins: { cardinal: [0x4a5a90, 0xb89a40, 0.35, 0.65], rummynose: [0xa89a80, 0xb0a080, 0.3, 0.6] },
  arrange(by, M) {
    const R = (() => { let k = 17; return () => (k = (k * 16807) % 2147483647) / 2147483647; })(), n = by.cardinal.length;
    by.cardinal.forEach((a, i) => { const t = i / n; a.x = -3.4 + t * 12 + (R() - 0.5) * 1.4; a.y = 7.3 - Math.sin(t * 3.0) * 1.7 + (R() - 0.5) * 1.7; a.z = 0.2 + (R() - 0.5) * 4.4; a.yaw = 3.0 + (t - 0.5) * 0.8 + (R() - 0.5) * 0.3; a.pitch = 0.08; });
    by.rummynose.forEach((a, i) => { const s = M.world.shells[(i * 5) % M.world.shells.length].elements; a.x = s[12] + (R() - 0.5) * 0.4; a.z = s[14] + (R() - 0.5) * 0.4; a.y = M.nav.bedAt(a.x, a.z) + 0.3 + R() * 0.45; a.yaw = R() * 6.28; a.pitch = 0; });
    for (const k of ['ram', 'cory', 'hatchet', 'amano', 'cherry', 'oto']) for (const a of by[k]) a.y = -60;
  },
});
