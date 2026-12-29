// Draw only what each optical path can show. The tank is divided into cells; for every path (front pane, side pane, top,
// mirrored walls, direct) a cell is tested where the refracted ray puts it: inside the picture, seen through that pane,
// reflected in that wall. Visible cells pick the full or the short mesh by their size on screen.
import { BufferGeometry, BufferAttribute, InstancedMesh, InstancedBufferAttribute, Mesh, Group, Vector3, Matrix4, Sphere, Frustum } from 'three/webgpu';
import { MeshoptSimplifier } from 'meshoptimizer';
import { HALF, WATER_Y, TANK, LAYER } from '../config.js';

const CELL = 2.4, NX = Math.ceil(TANK.w / CELL), NY = 6, NZ = Math.ceil(TANK.d / CELL), CELLS = NX * NY * NZ, SLOTS = 11;
const clampI = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v)));
const cellOf = (x, y, z) => clampI((x + HALF.x) / CELL, NX) + NX * (clampI(y / CELL, NY) + NY * clampI((z + HALF.z) / CELL, NZ));
const bit = (m, l) => (m.layers.mask & (1 << l)) !== 0;

function shortIndex(g, idx, ratio) {
  const p = g.attributes.position, n = p.count, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = p.getX(i); pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = p.getZ(i); }
  const target = Math.max(12, Math.floor((idx.length * ratio) / 3) * 3);
  // Errors are relative to the size of the mesh: on the merged wood 2 % would swallow whole twigs, so cap them near 2 mm.
  const cap = 0.02 / MeshoptSimplifier.getScale(pos, 3), big = cap < 0.02;
  let [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, Math.min(0.02, cap), ['Permissive']);
  if (!big && out.length > target * 1.6) [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.08, ['Permissive', 'Prune']);
  return out.length < idx.length * 0.8 ? out : null;
}
const share = (g, idx) => { const h = new BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); if (idx) h.setIndex(idx.isBufferAttribute ? idx : new BufferAttribute(idx, 1)); return h; };

const dress = (c, m) => {
  c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.matrixWorld.copy(m.matrixWorld);
  c.name = m.name; c.receiveShadow = true; c.frustumCulled = false; c.visible = false; c.renderOrder = m.renderOrder;
  c.layers.mask = m.layers.mask & ~((1 << LAYER.SHADOW) | 1);
};

export async function createCuller(scene) {
  await MeshoptSimplifier.ready;
  const spheres = Array.from({ length: CELLS }, () => new Sphere(new Vector3(), -1));
  const grow = (c, x, y, z, r) => { const s = new Sphere(new Vector3(x, y, z), r); if (spheres[c].radius < 0) spheres[c].copy(s); else spheres[c].union(s); };
  const slots = Array.from({ length: SLOTS }, () => { const group = new Group(); group.visible = false; scene.add(group); return { group, items: [], surfaces: [], state: new Uint8Array(CELLS), next: new Uint8Array(CELLS) }; });
  const list = [], v = new Vector3(), m4 = new Matrix4();
  scene.traverse((m) => { if (m.isMesh && !m.userData.noLod && !m.geometry.isInstancedBufferGeometry && (bit(m, LAYER.WET) || bit(m, LAYER.DRY))) list.push(m); });
  let before = 0, after = 0;

  for (const m of list) {
    const g = m.geometry, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
    const tris = idx.length / 3, n = m.count ?? 1, total = tris * n;
    before += total;
    let far = total > 9000 && tris > 30 && m.material.name !== 'grain' ? shortIndex(g, idx, tris > 60000 ? 0.22 : 0.34) : null;
    after += far ? (far.length / 3) * n : total;
    const wet = bit(m, LAYER.WET), dry = bit(m, LAYER.DRY), mirror = bit(m, LAYER.MIRROR);

    // Moss shells are copies in the same place; ferns are copies in different places.
    const together = !m.isInstancedMesh || (tris > 8000 && m.instanceMatrix.array.every((x, i, a) => Math.abs(x - a[i % 16]) < 1e-4));
    if (together) {
      // One big surface: cut the index by cell. All pieces share the vertices.
      const p = g.attributes.position;
      if (m.isInstancedMesh) m.getMatrixAt(0, m4); else m4.identity();
      m4.premultiply(m.matrixWorld);
      const w = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m4).toArray(w, i * 3); }
      const cut = (ix) => {
        const lists = new Map();
        for (let i = 0; i < ix.length; i += 3) {
          const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
          const k = cellOf((w[a] + w[b] + w[c]) / 3, (w[a + 1] + w[b + 1] + w[c + 1]) / 3, (w[a + 2] + w[b + 2] + w[c + 2]) / 3);
          let l = lists.get(k); if (!l) lists.set(k, (l = [])); l.push(ix[i], ix[i + 1], ix[i + 2]);
        }
        return lists;
      };
      const full = cut(idx), short = far && cut(far);
      // The crown is all fine twigs against the black: it keeps its full mesh.
      if (short && m.material.name === 'wood') for (const [k, ix] of full) if (Math.floor(k / NX) % NY >= 3) short.set(k, ix);
      for (const [k, ix] of full) for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3; grow(k, w[a], w[a + 1], w[a + 2], 0.25); }
      const parts = [null, full, short || full].map((x) => x && new Map([...x].map(([k, l]) => [k, Uint32Array.from(l)])));
      slots.forEach((slot, si) => {
        if (si < 5 ? !(wet || dry) : !(mirror || dry)) return;
        const attr = new BufferAttribute(new Uint32Array(si < 5 ? idx.length : [...parts[2].values()].reduce((n, l) => n + l.length, 0)), 1);
        const h = share(g, attr); h.setDrawRange(0, 0);
        const c = m.isInstancedMesh ? new InstancedMesh(h, m.material, n) : new Mesh(h, m.material);
        if (m.isInstancedMesh) { c.instanceMatrix = m.instanceMatrix; c.instanceColor = m.instanceColor; }
        dress(c, m); slot.group.add(c); slot.surfaces.push({ mesh: c, attr, parts });
      });
    } else {
      // Many copies: sort them by cell; each path keeps its own packed list.
      g.computeBoundingSphere();
      const cells = new Uint16Array(n), src = m.instanceMatrix.array, order = Array.from({ length: n }, (_, i) => i);
      const c0 = g.boundingSphere.center, r0 = g.boundingSphere.radius;
      for (let i = 0; i < n; i++) {
        m.getMatrixAt(i, m4); m4.premultiply(m.matrixWorld);
        v.copy(c0).applyMatrix4(m4);
        cells[i] = cellOf(v.x, v.y, v.z); grow(cells[i], v.x, v.y, v.z, r0 * m4.getMaxScaleOnAxis() + 0.12);
      }
      order.sort((a, b) => cells[a] - cells[b]);
      const extra = Object.entries(g.attributes).filter(([, a]) => a.isInstancedBufferAttribute);
      const pack = (arr, s) => { const o = new Float32Array(n * s); order.forEach((j, i) => { for (let k = 0; k < s; k++) o[i * s + k] = arr[j * s + k]; }); return o; };
      const packed = [pack(src, 16), ...extra.map(([, a]) => pack(a.array, a.itemSize))], sizes = [16, ...extra.map(([, a]) => a.itemSize)];
      const ranges = []; // cell, start, end
      for (let i = 0; i < n;) { const c = cells[order[i]]; let j = i; while (j < n && cells[order[j]] === c) j++; ranges.push([c, i, j]); i = j; }
      const fullIdx = new BufferAttribute(idx, 1), farIdx = far && new BufferAttribute(far, 1);
      slots.forEach((slot, si) => {
        if (si < 5 ? !(wet || dry) : !(mirror || dry)) return;
        const mk = (ix) => {
          const h = share(g, ix), bufs = sizes.map((s) => { const a = new InstancedBufferAttribute(new Float32Array(n * s), s); return a; });
          extra.forEach(([k], i) => h.setAttribute(k, bufs[i + 1]));
          const c = new InstancedMesh(h, m.material, n); c.instanceMatrix = bufs[0]; c.count = 0;
          dress(c, m);
          slot.group.add(c);
          return { mesh: c, bufs };
        };
        slot.items.push({ ranges, packed, sizes, near: mk(fullIdx), far: farIdx && mk(farIdx) });
      });
    }
    // The mesh itself stays behind as the shadow caster.
    if (far) m.geometry = share(g, far);
    const casts = bit(m, LAYER.SHADOW);
    m.layers.disableAll(); if (casts) m.layers.enable(LAYER.SHADOW); else m.visible = false;
  }
  console.log(`lod: ${(before / 1e6).toFixed(2)}M to ${(after / 1e6).toFixed(2)}M triangles`);

  // ---- per path ----
  const frustum = new Frustum(), P = new Vector3(), X = new Vector3(), A = new Vector3(), S = new Sphere(), lat = new Vector3(), n3 = new Vector3(), mir = new Vector3();
  const used = spheres.map((s, i) => (s.radius >= 0 ? i : -1)).filter((i) => i >= 0);
  const inRect = (q, axis, r) => (axis === 0 || Math.abs(q.x) < HALF.x + r) && (axis === 1 || (q.y > -r && q.y < WATER_Y + r)) && (axis === 2 || Math.abs(q.z) < HALF.z + r);
  const axisOf = (n) => (Math.abs(n.x) > 0.5 ? 0 : Math.abs(n.y) > 0.5 ? 1 : 2);

  /** 0 hidden, 1 full, 2 short. Same geometry as optics.js, for one sphere. */
  function look(s, C, p, pixel, was) {
    const r = s.radius + 0.15;
    if (p.wet ? s.center.y - r > WATER_Y : s.center.y + r < WATER_Y) return 0;
    P.copy(s.center);
    if (p.mirror) { mir.set(p.mirror.x, p.mirror.y, p.mirror.z); P.addScaledVector(mir, -2 * (P.dot(mir) - p.mirror.w)); }
    A.copy(P); X.copy(C);
    if (p.mode) {
      n3.set(p.plane.x, p.plane.y, p.plane.z);
      const hC = Math.max(C.dot(n3) - p.plane.w, 1e-4), hP = Math.max(p.plane.w - P.dot(n3), 1e-3);
      lat.copy(P).sub(C); lat.addScaledVector(n3, -lat.dot(n3));
      const D = Math.max(lat.length(), 1e-5); let x = (D * p.nObj * hC) / (p.nCam * hP + p.nObj * hC);
      for (let i = 0; i < 5; i++) {
        const a = Math.hypot(x, hC), q = D - x, b = Math.hypot(q, hP);
        x = Math.min(D, Math.max(0, x - ((p.nCam * x) / a - (p.nObj * q) / b) / Math.max((p.nCam * hC * hC) / a ** 3 + (p.nObj * hP * hP) / b ** 3, 1e-6)));
      }
      X.copy(C).addScaledVector(lat, x / D).addScaledVector(n3, -hC);
      if (!inRect(X, axisOf(n3), r * 1.5)) return 0;
      const l = Math.max(X.distanceTo(C), 1e-5), t = P.distanceTo(X);
      A.copy(X).sub(C).multiplyScalar((l + t) / l).add(C);
    }
    if (p.mirror) { // must be reflected inside the wall
      const dX = X.dot(mir) - p.mirror.w, dP = P.dot(mir) - p.mirror.w;
      if (Math.abs(dX - dP) > 1e-4) { lat.copy(P).sub(X).multiplyScalar(dX / (dX - dP)).add(X); if (!inRect(lat, axisOf(mir), r * 1.5)) return 0; }
    }
    S.set(A, r * 1.35);
    if (!frustum.intersectsSphere(S)) return 0;
    if (p.mirror) return 2;
    const px = Math.max(0.1, A.distanceTo(C) - r) * pixel; // size of a pixel over there
    return px < (was === 1 ? 0.0085 : 0.0078) ? 1 : 2;
  }

  return {
    /** Call before drawing path p in slot si. */
    prepare(si, p, camera, viewProj, height) {
      const slot = slots[si], { state, next, items } = slot;
      frustum.setFromProjectionMatrix(viewProj, camera.coordinateSystem);
      const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
      let changed = false;
      for (const c of used) { next[c] = look(spheres[c], camera.position, p, pixel, state[c]); if (next[c] !== state[c]) changed = true; }
      if (changed) {
        for (const it of items) {
          if (!it.ranges.some(([c]) => next[c] !== state[c])) continue;
          for (const level of [1, 2]) {
            const t = level === 1 ? it.near : it.far;
            if (!t) continue;
            let k = 0;
            for (const [c, a, b] of it.ranges) {
              if (!next[c] || (it.far && next[c] !== level)) continue;
              it.packed.forEach((src, i) => t.bufs[i].array.set(src.subarray(a * it.sizes[i], b * it.sizes[i]), k * it.sizes[i]));
              k += b - a;
            }
            t.mesh.count = k; t.mesh.visible = k > 0;
            if (k) for (let i = 0; i < t.bufs.length; i++) { t.bufs[i].clearUpdateRanges(); t.bufs[i].addUpdateRange(0, k * it.sizes[i]); t.bufs[i].needsUpdate = true; }
          }
        }
        for (const { mesh, attr, parts } of slot.surfaces) {
          let k = 0;
          for (const c of used) { const ix = next[c] && parts[next[c]].get(c); if (ix) { attr.array.set(ix, k); k += ix.length; } }
          mesh.geometry.setDrawRange(0, k); mesh.visible = k > 0;
          if (k) { attr.clearUpdateRanges(); attr.addUpdateRange(0, k); attr.needsUpdate = true; }
        }
        state.set(next);
      }
      for (let i = 0; i < SLOTS; i++) slots[i].group.visible = i === si;
    },
  };
}
