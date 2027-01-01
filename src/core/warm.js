// Asks for pipelines while the tank is still being built. For every new mesh a stand-in of one empty triangle, with the same
// material and the same kinds of attributes, goes through a whole frame. What it asks for is what the real mesh needs later,
// so the graphics driver can compile it beside the building instead of after it.
import { BufferGeometry, InstancedBufferGeometry, InstancedMesh, Mesh, Group } from 'three/webgpu';
import { LAYER } from '../config.js';
import { roundsOf, still } from './cull.js';

const MAIN = (1 << LAYER.WET) | (1 << LAYER.DRY) | (1 << LAYER.MIRROR);
const small = (g) => {
  const h = g.isInstancedBufferGeometry ? Object.assign(new InstancedBufferGeometry(), { instanceCount: 1 }) : new BufferGeometry();
  for (const k in g.attributes) { const a = g.attributes[k]; h.setAttribute(k, new a.constructor(new a.array.constructor(a.itemSize * 3), a.itemSize, a.normalized)); }
  h.setDrawRange(0, 3); return h;
};
export function createWarm({ scene, frame, lights, pipelines }) {
  const seen = new WeakSet(), shadows = [...lights.lamps, lights.win].map((l) => l.shadow);
  return () => {
    const fresh = [], shown = [], group = new Group();
    scene.traverse((m) => { if (!m.isMesh) return; if (!seen.has(m)) { seen.add(m); fresh.push(m); } shown.push([m, m.visible]); });
    if (!fresh.length) return;
    const stand = (m, g, material, mask) => {
      const c = m.isInstancedMesh ? new InstancedMesh(g, material, 1) : new Mesh(g, material);
      c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.layers.mask = mask; c.frustumCulled = false; c.renderOrder = m.renderOrder; group.add(c); return c;
    };
    for (const m of fresh) {
      const g = small(m.geometry), rests = still(m), twice = rests && !m.material.transparent, c = stand(m, g, m.material, m.layers.mask & ~(twice ? MAIN : 0)); c.castShadow = m.castShadow; c.receiveShadow = rests || m.receiveShadow;
      if (twice) { const { depth, lit } = roundsOf(m.material); stand(m, g, depth, m.layers.mask & MAIN); stand(m, g, lit, m.layers.mask & MAIN).receiveShadow = true; } // see `early` in cull.js
    }
    for (const [m] of shown) m.visible = false;
    const auto = shadows.map((s) => s.autoUpdate); shadows.forEach((s) => { s.autoUpdate = true; });
    scene.add(group); pipelines.background = true;
    try { frame.render(); } finally {
      pipelines.background = false; scene.remove(group);
      shadows.forEach((s, i) => { s.autoUpdate = auto[i]; }); for (const [m, v] of shown) m.visible = v;
    }
  };
}
