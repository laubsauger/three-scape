// Small things that make air and water visible: motes, bubble trains, plant pearling, the seep, and the studio around the tank.
import { BufferGeometry, Mesh, PlaneGeometry, IcosahedronGeometry, InstancedMesh, BufferAttribute, Vector3, Matrix4, CatmullRomCurve3, NodeMaterial, MeshBasicNodeMaterial, BoxGeometry, DoubleSide, NormalBlending, AdditiveBlending } from 'three/webgpu';
import { vec2, vec3, vec4, float, attribute, positionLocal, positionGeometry, positionWorld, cameraViewMatrix, cameraPosition, uv, sin, cos, fract, mix, smoothstep, length, min, normalize, Fn, hash, instanceIndex, floor, dot, max, screenUV, abs, exp } from 'three/tsl';
import { HALF, TANK, WATER_Y, LAYER } from '../config.js';
import { U } from '../core/env.js';
import { outsideMask } from '../core/optics.js';
import { tankMaterial } from '../core/material.js';
import { currentAt, sampleVolume } from '../core/medium.js';
import { touchAt } from '../core/touch.js';
import { rng } from '../core/noise.js';
import { buildStudio } from './studio.js';

export function buildAtmos(world) {
  const { ground, cm, layout } = world;
  const r = rng(91);
  const I = new Matrix4();

  // ---- Dust in very clear water: finer than a hair, seen only close to the eye and best against the light. Passing animals stir it ----
  {
    const n = Math.round(5200 * world.tier.density), mats = [], seeds = [];
    for (let i = 0; i < n; i++) { mats.push(I); seeds.push([r(), r(), r(), r()]); }
    const s = attribute('iSeed', 'vec4');
    const t = U.time;
    const box = vec3(TANK.w - 0.3, 5.8, TANK.d - 0.3);
    const drift = vec3(t.mul(0.035).mul(s.w.add(0.4)), sin(t.mul(0.09).add(s.w.mul(40))).mul(0.05).sub(t.mul(0.004).mul(s.y)), t.mul(0.012).mul(s.x.sub(0.5)));
    const c = fract(vec3(s.x, s.y, s.z).add(drift.div(box))).sub(vec3(0.5, 0, 0.5)).mul(box).add(vec3(0, 0.6, 0));
    const q = c.add(currentAt(c, t).mul(0.16)).add(touchAt(c).mul(s.x.mul(0.8).add(0.7)));
    // Never wider than a thousandth of its distance, and gone a hand's breadth away: specks must not add up to snow.
    const far = length(cameraPosition.sub(q)), size = min(s.w.pow(3).mul(0.0016).add(0.0011), far.mul(0.0009)).mul(smoothstep(s.y.mul(3).add(3), 2, far));
    const p = q.add(positionGeometry.mul(size));
    const m = tankMaterial({ name: 'motes', color: vec3(0.2, 0.18, 0.14), roughness: float(1), translucency: vec3(0.3, 0.27, 0.2), position: p });
    world.place(world.instances(new IcosahedronGeometry(1, 0), m, mats, seeds), 'wet', { mirror: false, shadow: false }).userData.noLod = true;
  }

  // ---- Bubbles: a thin CO2 train plus pearling from the plant beds. Silver from total reflection at grazing angles ----
  {
    const sources = [];
    for (let i = 0; i < 46; i++) sources.push([9.9 + r() * 0.12, 1.4, -3.6 + r() * 0.12, 0.4 + r() * 0.6, 0.008]);
    let guard = 0;
    while (sources.length < 46 + 60 * world.tier.density && guard++ < 4000) {
      const x = (r() - 0.5) * 23, z = (r() - 0.5) * 8.6;
      if (ground.pathEdge(x, z) < 0.3 || ground.isLand(x, z)) continue;
      const y = ground.bed(x, z) + 0.2 + r() * (z < -2.4 ? 2.4 : 0.5);
      if (world.solid(x, y, z) < 0.2) continue;
      const k = 1 + Math.floor(r() * 4);
      for (let j = 0; j < k; j++) sources.push([x, y, z, 0.05 + r() * 0.12, 0.006 + r() * 0.006]);
    }
    const mats = sources.map(() => I), seeds = sources.map(() => [r(), r(), r(), r()]);
    const mesh = world.instances(new IcosahedronGeometry(1, 2), null, mats, seeds);
    const src = new Float32Array(sources.length * 4);
    sources.forEach((q, i) => src.set([q[0], q[1], q[2], q[3] * 10 + q[4]], i * 4));
    mesh.geometry.setAttribute('iSrc', new (mesh.geometry.getAttribute('iSeed').constructor)(src, 4));
    const s = attribute('iSeed', 'vec4'), o = attribute('iSrc', 'vec4');
    const rate = floor(o.w.mul(10)).div(100), size = fract(o.w.mul(10)).div(10);
    const h = float(WATER_Y).sub(o.y);
    const life = h.div(1.5);
    const ph = fract(U.time.mul(rate).div(life.max(0.3)).add(s.x)).mul(3.2); // most of the cycle is waiting
    const up = ph.min(1);
    const wob = vec3(sin(U.time.mul(9).add(s.y.mul(50))), 0, cos(U.time.mul(8).add(s.z.mul(50)))).mul(0.02).mul(up);
    // Small ones stay small on screen: a bubble passing right at the lens would fill the view.
    const shy = smoothstep(1.2, 3.5, length(cameraPosition.sub(o.xyz.add(vec3(0, h.mul(up), 0)))));
    const grow = shy.mul(smoothstep(0, 0.04, up)).mul(smoothstep(1, 0.985, up)).mul(size).mul(0.45).mul(up.mul(0.35).add(0.8));
    const c = vec3(o.xyz).add(vec3(currentAt(o.xyz, U.time).x.mul(0.25).mul(up), h.mul(up), 0)).add(wob);
    const N = normalize(positionGeometry);
    const V = normalize(cameraPosition.sub(positionWorld));
    const rim = float(1).sub(dot(N, V).abs());
    const silver = smoothstep(0.5, 0.95, rim).mul(0.5).add(smoothstep(0.86, 0.98, dot(N, normalize(vec3(0.2, 1, 0.45)))).mul(1.6));
    mesh.material = tankMaterial({ name: 'bubbles', color: vec3(0.05), roughness: float(0.05), position: c.add(positionGeometry.mul(grow)), emissive: U.skyColor.add(U.keyColor.mul(0.05)).mul(silver).mul(0.5), mask: rim.greaterThan(0.62).or(dot(N, normalize(vec3(0.2, 1, 0.45))).greaterThan(0.93)) });
    world.place(mesh, 'wet', { mirror: false, shadow: false }).userData.noLod = true;
  }

  // ---- The seep: a thin wet film with running threads, ending in drips that ring the surface ----
  {
    const pts = layout.seep.map((q) => new Vector3(...cm(q)));
    const curve = new CatmullRomCurve3(pts);
    const seg = 90, across = 14, pos = [], uvs = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, p = curve.getPoint(u), tan = curve.getTangent(u);
      const side = new Vector3(tan.z, 0, -tan.x).normalize();
      const w = 0.22 + 0.5 * Math.sin(u * Math.PI * 0.55);
      for (let j = 0; j <= across; j++) {
        const v = j / across - 0.5, q = p.clone().addScaledVector(side, v * w * 2);
        q.y += 0.045 - v * v * 0.08;
        pos.push(q.x, q.y, q.z); uvs.push(v + 0.5, u);
        if (i < seg && j < across) { const a = i * (across + 1) + j; idx.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1); }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2)); g.setIndex(idx); g.computeVertexNormals();
    const thread = Fn(([q]) => {
      const x = q.x.mul(9).add(sin(q.y.mul(17)).mul(0.7)).add(sin(q.y.mul(41)).mul(0.25));
      return sin(x.mul(3.14159)).abs().pow(1.6).mul(sin(q.y.mul(70).sub(U.time.mul(5.5)).add(sin(x.mul(4)))).mul(0.22).add(0.78));
    });
    const e = 0.004, uvn = uv();
    const h = thread(uvn), hx = thread(uvn.add(vec2(e, 0))).sub(h).div(e), hy = thread(uvn.add(vec2(0, e))).sub(h).div(e);
    const n = normalize(vec3(hx.mul(-0.05), 1, hy.mul(-0.02).add(0.2)));
    const edge = smoothstep(0, 0.2, uvn.x).mul(smoothstep(1, 0.8, uvn.x));
    const m = tankMaterial({ name: 'seep', color: vec3(0.03, 0.035, 0.028), roughness: float(0.04), normal: n, mask: h.mul(edge).greaterThan(0.3).or(uvn.y.lessThan(0.74).and(edge.mul(h).greaterThan(0.12))) });
    m.name = 'seep';
    world.place(new Mesh(g, m), 'dry', { shadow: false });
    const end = pts[pts.length - 1];
    let t = 0;
    world.onUpdate((dt) => { t -= dt; if (t < 0) { t = 0.12 + Math.random() * 0.4; world.water.ripple(end.x + (Math.random() - 0.5) * 0.7, end.z + 0.05 + Math.random() * 0.1, 0.12 + Math.random() * 0.1, -0.012 - Math.random() * 0.014); } });
  }

  buildStudio(world);
}
