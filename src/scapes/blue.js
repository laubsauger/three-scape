import { base, kelvinLook, rng } from './common.js';
// The Blue Shore: a slope of pale boulders falls away into blue; a town of shells on the open sand.
// Broken blocks with worn corners, in four sizes, each lying on and against what was there before, so that black gaps stay open between them.
const BX = [-120, -60, 0, 40, 80, 120], BZ = [45, 20, 0, -22, -45], BY = [[7, 6, 5, 4.5, 5, 6], [10, 9, 6.5, 5.5, 6, 8], [15, 13, 8, 7, 8, 12], [22, 19, 12, 10, 13, 18], [29, 25, 17, 14, 19, 25]];
const q = rng(8), rocks = [], bedAt = (x, z) => { let i = 0, j = 0; while (i < 4 && x > BX[i + 1]) i++; while (j < 3 && z < BZ[j + 1]) j++; const u = (x - BX[i]) / (BX[i + 1] - BX[i]), v = (z - BZ[j]) / (BZ[j + 1] - BZ[j]); return (BY[j][i] * (1 - u) + BY[j][i + 1] * u) * (1 - v) + (BY[j + 1][i] * (1 - u) + BY[j + 1][i + 1] * u) * v; };
const topAt = (x, z) => rocks.reduce((h, k) => { const d = ((x - k.p[0]) / k.s[0] * 2) ** 2 + ((z - k.p[2]) / k.s[2] * 2) ** 2; return d < 1 ? Math.max(h, k.p[1] + k.s[1] * 0.46 * Math.sqrt(1 - d)) : h; }, bedAt(x, z));
const lay = (x, z, s, tilt, sink = 0.32) => rocks.push({ id: `K${rocks.length}`, p: [x, topAt(x, z) + s[1] * (0.5 - sink), z], s, r: [(q() - 0.5) * 180, (q() - 0.5) * tilt, (q() - 0.5) * 2 * tilt], fill: 0.72 + 0.08 * q(), tone: 0.35 + 0.45 * q() });
lay(-78, -20, [74, 58, 44], 16, 0.2); lay(-36, -28, [46, 44, 34], 22, 0.2); lay(94, -28, [52, 46, 34], 18, 0.2); // a few huge ones
[[-104, 10, 38], [-66, 12, 34], [-94, -26, 40], [-58, -26, 32], [-28, 0, 27], [-2, -30, 28], [64, -34, 26], [110, -4, 25], [-46, 22, 20]].forEach(([x, z, s]) => lay(x, z, [s * (0.9 + 0.5 * q()), s * (0.6 + 0.3 * q()), s * (0.65 + 0.3 * q())], 30, 0.3));
for (let i = 0, t = 0; i < 74 && t < 2600; t++) { const x = i % 4 === 3 ? 56 + 58 * q() : -114 + 122 * q() ** 0.9, z = -34 + 70 * q(), s = 4.5 + 10 * q() ** 1.7, near = Math.min(...rocks.slice(0, 12).map((k) => Math.hypot((x - k.p[0]) / k.s[0], (z - k.p[2]) / k.s[2]))); if (near > 0.85 || topAt(x, z) > bedAt(x, z) + s * 0.7 && s < 9) continue; if (x > -12 && x < 60 && z > -6 || z > 30 && x > -40) continue; lay(x, z, [s * (1 + 0.5 * q()), s * (0.6 + 0.35 * q()), s * (0.7 + 0.35 * q())], 40, 0.3); i++; } // many the size of a head, heaped at the feet of the big ones
[[2, -40, 20], [22, -41, 13], [47, -40, 24]].forEach(([x, z, s]) => lay(x, z, [s * 1.4, s * 0.9, s * 0.6], 20, 0.3)); // far ones, half lost in the blue
export default base({
  name: 'The Blue Shore', water: 9.4, hour: 12,
  views: { near: { p: [54, 30, 165], t: [40, 21, 18], mm: 56, f: 145 } },
  bed: { x: BX, z: BZ, y: BY },
  path: [[-119, 0, 70], [119, 0, 70]], rocks, crisp: 0.5, round: 0.3, worn: 0.6, sand: true, ripples: [2, 0.028], rubble: 620, paneTint: [2.7, 2.95, 3.3], litter: 0, leaves: 0.5, floaters: 0, pearls: 0, stoneTint: [1.75, 1.6, 1.35],
  epi: { anub: 0, buce: 0, bolb: 0, wood: 0, stone: 0, tufts: 0, sprigs: 0 }, noEpi: true,
  chemistry: { absorb: [0.08, 0.016, 0.005], scatter: 0.0035, haze: [0.1, 0.27, 0.42] },
  look: kelvinLook(-0.5, 1.35, (U) => { U.halo.value = 0.35; U.godray.value = 1.1; U.mist.value = 0.00007; U.backPool.value.setRGB(0.05, 0.13, 0.15); U.backAt.value.set(4.5, 6.6, 0); U.backReach.value.set(7, 2.2, 0); U.backWash.value.setRGB(0.004, 0.035, 0.1); }),
  rig: { lamps: [
    { x: 9, z: -4, power: 3.4, aim: [0.4, 2.2, 1], cone: [9, 24] }, // one sun, from the right shoulder of the pile down to the town of shells
    { x: -11, z: -4, power: 1.5, aim: [-5.5, 5, 0.5], cone: [9, 24], tint: [0.96, 1, 1.04] }, // skims the boulder tops
    { x: 0, z: 6, power: 0.3, aim: [-1, 3, 0], cone: [25, 44], tint: [0.9, 1, 1.06] }] },
  plant() {},
  async dry(world) { // the shells
    const { BufferGeometry, BufferAttribute, Matrix4, Vector3, Quaternion, Euler } = await import('three/webgpu'), T = await import('three/tsl'), { tankMaterial } = await import('../core/material.js'), r = rng(5);
    const pos = [], uv = [], idx = [], N = 150, M = 14, turns = 4.6;
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * 6.283, g = Math.exp(-(1 - t) * 3.0), R = 0.5 * g, tube = 0.46 * g, h = 1.05 * (1 - g); for (let j = 0; j <= M; j++) { const b = (j / M) * 6.283, d = R + Math.cos(b) * tube; pos.push(Math.cos(a) * d, h + Math.sin(b) * tube * 1.05, Math.sin(a) * d); uv.push(t, j / M); if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2); } } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals();
    // Weathered shells: chalky cream where the skin has gone, brown where it holds on, fine growth lines around every turn, sand dust on top
    const s = T.attribute('iSeed', 'vec4'), u = T.uv(), big = T.mx_noise_float(T.positionGeometry.mul(2.6).add(s.xyz.mul(17))), fine = T.mx_noise_float(T.positionGeometry.mul(9).add(s.zxy.mul(9)));
    const lines = T.sin(u.x.mul(300).add(big.mul(2.5))).mul(0.5).add(0.5), seam = T.smoothstep(0.16, 0.0, T.abs(T.fract(u.y).sub(0.5)).sub(0.36).abs()), bare = T.smoothstep(-0.25, 0.3, big.add(s.x.sub(0.45)).add(fine.mul(0.35)));
    const skin = T.mix(T.color(0x4a3826), T.color(0x86694a), s.y.mul(0.6).add(fine.mul(0.5)).add(0.2).clamp(0, 1)), chalk = T.mix(T.color(0xa8967a), T.color(0xded3bd), s.z.mul(0.7).add(fine.mul(0.4)).add(0.15).clamp(0, 1));
    const body = T.mix(skin, chalk, bare).mul(lines.mul(0.3).add(0.76)).mul(seam.mul(-0.4).add(1)), dust = T.smoothstep(0.35, 0.95, T.normalWorldGeometry.y.add(fine.mul(0.5))).mul(0.5);
    const mat = tankMaterial({ name: 'shells', color: T.mix(body, T.color(0xb9a98a), dust), roughness: T.mix(T.float(0.5), T.float(0.9), bare.max(dust)), specular: T.float(0.35) }), ms = [];
    for (let i = 0, t = 0; i < 210 && t < 9000; t++) { const c = r() < 0.75 ? [3.6, 2.0, 2.3, 1.3] : [-0.4, 3.2, 1.4, 0.8], x = c[0] + (r() + r() - 1) * c[2], z = Math.min(4.2, c[1] + (r() + r() - 1) * c[3]), y = world.ground.bed(x, z); if (world.solid(x, y + 0.1, z) < 0.1) continue; const k = 0.1 + 0.17 * r() ** 1.3; ms.push(new Matrix4().compose(new Vector3(x, y + k * (0.45 * r() - 0.2), z), new Quaternion().setFromEuler(new Euler(r() * 6.28, r() * 6.28, (r() - 0.5) * 2.2)), new Vector3(k, k, k))); i++; }
    world.place(world.instances(g, mat, ms, null, 3), 'wet'); world.shells = ms;
  },
  // Tanganyika: sardine cichlids stream past in open water, shell dwellers each keep to their snail shell, a pair of Julidochromis has the cleft in the rocks.
  shoals: 2, amano: 0, cherry: 0, snails: 0,
  den: { p: [-6, -10], yaw: -11 }, // the cleft of the pair, a gap the pile left open by itself
  shoalAt: [[-2, 5.6, 1.6], [0.5, 6.8, 0.4], [4.4, 0, 2.2], [0, 0, 3]],
  bands: { cardinal: [4.2, 8], rummynose: [0, 2.6] },
  fish(F, MOTION, BODY, NAMES) {
    BODY.cardinal = [0.32, 0.14]; // nine centimetres long, so it keeps further off the stones than a tetra
    const st = (t) => t.trim().split(/\s+/).map(Number);
    F.oto.count = F.cory.count = F.hatchet.count = 0;
    Object.assign(F.cardinal, { // Cyprichromis leptosoma
      label: 'Sardine cichlids', count: 38, len: 0.86, rings: 88, seg: 52, cols: 3, coarse: 0.42,
      U: st('.008 .034 .058 .080 .096 .101 .096 .083 .061 .041 .037'), D: st('.008 .032 .058 .082 .100 .106 .100 .085 .058 .039 .036'), W: st('.008 .028 .044 .054 .058 .057 .051 .042 .029 .018 .010'),
      snout: 0.004, mouth: 0.05, gill: 0.26, eye: [0.085, 0.012, 0.07],
      dorsal: { s0: 0.32, s1: 0.86, h: 0.09, h1: 0.15, a0: 66, a1: 24, rays: 22, seg: 8, spines: 13 }, anal: { s0: 0.66, s1: 0.85, h: 0.07, h1: 0.13, a0: 58, a1: 22, rays: 12, seg: 6 },
      caudal: { len: 0.24, fork: 0.5, spread: 27, rays: 18, seg: 9 }, pectoral: { s: 0.28, y: -0.03, len: 0.18, w: 30, rays: 11, seg: 6, droop: 0.15 }, pelvic: { s: 0.36, len: 0.17, w: 18, rays: 6, seg: 5 }, adipose: { s: 0.86, len: 0.001 },
    });
    Object.assign(F.rummynose, { // Neolamprologus multifasciatus, the smallest cichlid there is
      label: 'Shell dwellers', count: 16, len: 0.4,
      U: st('.010 .052 .086 .112 .128 .130 .120 .102 .080 .062 .058'), D: st('.012 .046 .072 .092 .104 .106 .100 .087 .070 .057 .055'), W: st('.012 .044 .060 .068 .069 .065 .057 .046 .033 .020 .011'),
      snout: -0.002, mouth: 0.055, gill: 0.28, eye: [0.115, 0.04, 0.105],
      dorsal: { s0: 0.28, s1: 0.88, h: 0.1, h1: 0.14, a0: 70, a1: 24, rays: 24, seg: 6, spines: 16 }, anal: { s0: 0.62, s1: 0.86, h: 0.08, h1: 0.13, a0: 58, a1: 24, rays: 14, seg: 5 },
      caudal: { len: 0.22, fork: 0.02, spread: 24, rays: 16, seg: 8 }, pectoral: { s: 0.3, y: -0.03, len: 0.2, w: 40, rays: 11, seg: 6, droop: 0.15 }, pelvic: { s: 0.34, len: 0.16, w: 18, rays: 6, seg: 5 }, adipose: { s: 0.86, len: 0.001 },
    });
    Object.assign(MOTION.rummynose, { hold: 0.05, drive: 'row', pecHz: 3.2 }); MOTION.rummynose.pace = 0.4;
    MOTION.ram.flow = false; // short stiff fins, and both sexes alike
    Object.assign(F.ram, { // Julidochromis ornatus: a long body that lies close along the stone
      she: undefined,
      label: 'Golden Julies', len: 0.72,
      U: st('.012 .046 .074 .092 .101 .102 .098 .090 .078 .064 .060'), D: st('.012 .042 .064 .080 .088 .090 .086 .078 .068 .058 .056'), W: st('.012 .040 .056 .064 .066 .063 .057 .048 .035 .022 .012'),
      snout: 0.004, mouth: 0.05, gill: 0.26, eye: [0.105, 0.03, 0.072],
      dorsal: { s0: 0.25, s1: 0.9, h: 0.085, h1: 0.12, a0: 72, a1: 30, rays: 28, seg: 8, spines: 22 }, anal: { s0: 0.6, s1: 0.88, h: 0.07, h1: 0.11, a0: 60, a1: 30, rays: 12, seg: 6 }, caudal: { len: 0.2, fork: -0.05, spread: 26, rays: 18, seg: 10 },
    });
    NAMES.ram = ['Malaika', 'Juma'];
  },
  skins: {
    cardinal: ({ s, y, seed, vec3, vec4, mix, smoothstep, float, step }) => ({ c: mix(mix(vec3(0.05, 0.075, 0.16), vec3(0.16, 0.17, 0.2), smoothstep(0.02, -0.07, y)), vec3(0.34, 0.21, 0.01), smoothstep(0.86, 1.0, s).mul(step(0.45, seed))), gp: vec4(500, 0.8, 0.16, 1.0) }),
    rummynose: ({ s, y, vec3, vec4, sin, mix, smoothstep, float }) => ({ c: mix(vec3(0.32, 0.28, 0.22), vec3(0.045, 0.032, 0.022), smoothstep(-0.1, 0.35, sin(s.mul(88))).mul(smoothstep(0.2, 0.26, s))), gp: vec4(500, 0.3, 0.04, 0.4), m: float(0) }),
    ram: ({ s, y, py, light, wave, fine, dust, vec3, vec4, mix, smoothstep, float, abs }) => { // three dark lines on gold, a blot at the root of the tail
      const j = wave.mul(0.004).add(fine.mul(0.005)), line = (at, w) => smoothstep(w + 0.007, w - 0.006, abs(py.sub(at)).add(j)), c = mix(vec3(0.4, 0.3, 0.13), vec3(0.34, 0.2, 0.03), smoothstep(-0.02, 0.07, y)).toVar();
      c.mulAssign(fine.mul(0.14).add(dust.mul(0.1)).add(1)); const ink = line(0.018, 0.012).max(line(0.055, 0.011)).max(line(0.09, 0.011)).mul(smoothstep(0.97, 0.9, s)).max(smoothstep(0.05, 0.035, abs(s.sub(0.985)).add(j))).toVar();
      c.assign(mix(c, vec3(0.02, 0.014, 0.01), ink.mul(0.93))); c.mulAssign(light.mul(0.3).add(0.7)); return { c, ink, gp: vec4(560, 0.4, 0.03, 0.35), m: float(0) };
    },
  },
  young: 'striped', // their young wear the parents' three lines from early on
  iris: { cardinal: [0xc8ccd0, 0x4a5a78, 0x9098a0] }, flesh: { cardinal: 0x5a5a72, rummynose: 0x8a7a5c, ram: 0x4a3a20 },
  fins: { cardinal: [0x4a5a90, 0xb89a40, 0.35, 0.65], rummynose: [0xa89a80, 0xb0a080, 0.3, 0.6], ram: [0x8a7a50, 0xb8a060, 0.3, 0.7] },
});
