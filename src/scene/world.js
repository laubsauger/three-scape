// Assembles the tank contents from the layout. Each module gets the same `world` and adds to it.
import { InstancedMesh, Matrix4, Vector3, Quaternion, Euler, InstancedBufferAttribute } from 'three/webgpu';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { LAYER } from '../config.js';
import { createOccupancy, bakeLightVolume } from '../core/lightvolume.js';
import { createCuller } from '../core/cull.js';
import { createGround } from './ground.js';
import { rng } from '../core/noise.js';
import { createNear, taper } from '../core/near.js';

const MODULES = {
  hardscape: () => import('./hardscape.js').then((m) => m.buildHardscape),
  aquatic: () => import('../plants/aquatic.js').then((m) => m.buildAquatic),
  emersed: () => import('../plants/emersed.js').then((m) => m.buildEmersed),
  life: () => import('../life/life.js').then((m) => m.buildLife),
  atmos: () => import('./atmos.js').then((m) => m.buildAtmos),
};

export async function buildWorld(ctx, onProgress = () => {}) {
  const { scene, layout } = ctx;
  const updates = [];
  const cm = (p) => p.map((v) => v / 10);
  const world = {
    ...ctx, cm,
    rockRotation: (yaw, pitch, roll) => new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ')),
    ground: createGround(layout),
    occ: createOccupancy(), // world.occ.splat(x, y, z, r, amount, [r,g,b]) tells the light volume about matter
    hard: [], // hardscape registers { id, kind: 'rock' | 'wood', mesh } here
    foods: [], // live food particles, owned by life
    onUpdate: (f) => updates.push(f), // f(dt, camera), every frame
    update: (dt, camera) => { for (const f of updates) f(dt, camera); },
  };

  /** Adds a mesh to the optical passes. where: 'wet' (below the waterline), 'dry', or 'both' if it crosses it.
   *  mirror: also drawn in the half-resolution reflections; switch off for tiny dense things. shadow: casts one. */
  world.place = (mesh, where = 'both', { mirror = true, shadow = true } = {}) => {
    mesh.layers.disableAll();
    if (where !== 'dry') { mesh.layers.enable(LAYER.WET); if (mirror) mesh.layers.enable(LAYER.MIRROR); }
    if (where !== 'wet') mesh.layers.enable(LAYER.DRY);
    if (shadow) mesh.layers.enable(LAYER.SHADOW);
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh); mesh.updateMatrixWorld(true);
    return mesh;
  };
  /** Instances geometry at matrices. seeds become a per-instance vec4 attribute `iSeed` (random 0..1 unless given). */
  world.instances = (geometry, material, matrices, seeds = null, seed = 1) => {
    const g = geometry.clone(), r = rng(seed), n = matrices.length;
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) a[i * 4 + k] = seeds ? seeds[i][k] : r();
    g.setAttribute('iSeed', new InstancedBufferAttribute(a, 4));
    const m = new InstancedMesh(g, material, n);
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    return m;
  };

  // Cheap solid model of the hardscape for swimming, roots and the camera: capsules along wood, boxes for rocks.
  const caps = [], boxes = [];
  for (const w of layout.wood) for (let i = 0; i < w.pts.length - 1; i++) caps.push([cm(w.pts[i]), cm(w.pts[i + 1])]);
  for (const k of layout.rocks) {
    const [yaw, pitch, roll] = k.r.map((d) => (d * Math.PI) / 180);
    boxes.push({ c: new Vector3(...cm(k.p)), h: new Vector3(...cm(k.s)).multiplyScalar(0.5), q: world.rockRotation(yaw, pitch, roll).invert() });
  }
  const v = new Vector3();
  const toCap = ([a, b], x, y, z) => {
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ax + (y - a[1]) * ay + (z - a[2]) * az) / (ax * ax + ay * ay + az * az)));
    return Math.hypot(x - a[0] - ax * t, y - a[1] - ay * t, z - a[2] - az * t) - (a[3] + (b[3] - a[3]) * t);
  };
  const toBox = (b, x, y, z) => {
    v.set(x, y, z).sub(b.c).applyQuaternion(b.q);
    return (Math.hypot(v.x / b.h.x, v.y / b.h.y, v.z / b.h.z) - 1) * Math.min(b.h.x, b.h.y, b.h.z);
  };
  const toHard = (s, x, y, z) => (s.h ? toBox(s, x, y, z) : toCap(s, x, y, z)), near = createNear([...caps, ...boxes], toHard, (s) => (s.h ? 1 : taper(s)));
  /** Approximate signed distance to wood and rock at a point (negative inside). */
  world.solid = (x, y, z) => { let d = 1e9; for (const s of near(x, y, z)) d = Math.min(d, toHard(s, x, y, z)); return d; };
  /** Random points on registered hardscape. accept(p, n, id) filters. Returns [{ p, n, id }]. */
  world.scatterOnHard = (count, seed, accept = () => true, ids = null) => {
    const r = rng(seed), out = [];
    const set = world.hard.filter((h) => !ids || ids.includes(h.id)).map((h) => {
      const s = new MeshSurfaceSampler(h.mesh).setRandomGenerator(r).build();
      return { h, s, area: s.distribution[s.distribution.length - 1] * h.mesh.scale.x ** 2 };
    });
    const total = set.reduce((a, b) => a + b.area, 0);
    const p = new Vector3(), n = new Vector3();
    for (let t = 0; t < count * 60 && out.length < count && set.length; t++) {
      let k = r() * total, i = 0; while (i < set.length - 1 && (k -= set[i].area) > 0) i++;
      set[i].s.sample(p, n);
      p.applyMatrix4(set[i].h.mesh.matrixWorld); n.transformDirection(set[i].h.mesh.matrixWorld);
      if (accept(p, n, set[i].h.id)) out.push({ p: p.clone(), n: n.clone(), id: set[i].h.id });
    }
    return out;
  };

  const only = new URLSearchParams(location.search).get('only');
  const names = only ? only.split(',') : Object.keys(MODULES);
  // All modules are fetched at once, and the light is baked in its worker as soon as the last plant stands.
  const code = Object.fromEntries(names.map((n) => [n, (layout.modules?.[n] ?? MODULES[n])()])), t0 = performance.now(); let baked = null;
  for (const f of Object.values(code)) f.catch(() => {}); // reported below, by the module it belongs to
  for (const n of names) {
    if (n === 'life') { baked = bakeLightVolume(world.occ); baked.catch(() => {}); await new Promise((r) => setTimeout(r, 60)); } // a worker needs this thread for a moment to start
    onProgress(n);
    await new Promise((r) => setTimeout(r, 0));
    const t = performance.now();
    try { await (await code[n])(world); } catch (e) { if (/imported module|module script|preload/i.test(e.message)) throw e; console.error(`module ${n} failed: ${e.stack}`); }
    console.log(`${n}: ${(performance.now() - t).toFixed(0)} ms`);
    world.warm();
  }
  onProgress('light');
  baked ??= bakeLightVolume(world.occ);
  const t1 = performance.now();
  world.culler = await createCuller(scene, world.occ);
  const t2 = performance.now(); await baked;
  console.log(`lod ${(t2 - t1).toFixed(0)} ms, waited ${(performance.now() - t2).toFixed(0)} ms for the light, whole tank ${(performance.now() - t0).toFixed(0)} ms`);
  return world;
}
