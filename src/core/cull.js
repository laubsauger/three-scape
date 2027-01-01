// Draw only what each optical path can show. The tank is divided into cells; for every path (front pane, side pane, top,
// mirrored walls, direct) a cell is tested where the refracted ray puts it: inside the picture, seen through that pane,
// reflected in that wall. Visible cells pick the full or the short mesh by their size on screen.
import { BufferGeometry, BufferAttribute, InstancedMesh, InstancedBufferAttribute, Mesh, Group, Vector3, Matrix4, Sphere, Frustum, MeshBasicNodeMaterial, EqualDepth } from 'three/webgpu';
import { mrt, vec3, vec4 } from 'three/tsl';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { HALF, WATER_Y, TANK, LAYER } from '../config.js';
import { VOL } from './medium.js';
import { pathMask } from './optics.js';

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
/** Reorders triangles for the vertex cache, keeping the vertex numbers as they are. */
function reuse(ix) {
  const work = ix.slice(), [remap] = MeshoptEncoder.reorderMesh(work, true, false), back = new Uint32Array(remap.length);
  remap.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; });
  for (let i = 0; i < ix.length; i++) ix[i] = back[work[i]];
}
const share = (g, idx) => { const h = new BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); if (idx) h.setIndex(idx.isBufferAttribute ? idx : new BufferAttribute(idx, 1)); return h; };

const dress = (c, m) => {
  c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.matrixWorld.copy(m.matrixWorld);
  c.name = m.name; c.receiveShadow = true; c.frustumCulled = false; c.visible = false; c.renderOrder = m.renderOrder;
  c.static = true; // see restStill
  c.layers.mask = m.layers.mask & ~((1 << LAYER.SHADOW) | 1);
};

/**
 * Things that stand still need no upkeep. three.js goes through every uniform and texture of every object in every pass, because it cannot know what a node
 * material does, and that was half the time of a frame. For meshes marked `static` this answers for it: the first one of each program in a pass brings what they
 * all share (camera, path, time, lamps) up to date, the others are drawn as they are. One is gone through in full when its buffers changed, or
 * when a texture or an own uniform of its program did.
 */
export function restStill(renderer) {
  const NONE = 0, SHARED = 1, FULL = 2, nodes = renderer._nodes, ask = nodes.needsRefresh.bind(nodes), programs = new WeakMap(), known = new WeakMap();
  let round = 0;
  const number = (v) => (typeof v === 'number' ? v : v?.isColor ? v.r + v.g * 7.3 + v.b * 53.9 : v?.isVector2 || v?.isVector3 || v?.isVector4 ? v.x + v.y * 7.3 + (v.z ?? 0) * 53.9 + (v.w ?? 0) * 397 : 0);
  const program = (ro) => {
    const state = ro.getNodeBuilderState(); let p = programs.get(state);
    if (!p) {
      const textures = [], own = []; let loose = false;
      for (const g of state.bindings) for (const b of g.bindings) {
        if (b.textureNode) textures.push(b.textureNode);
        else if (b.groupNode?.shared) continue;
        else if (b.uniforms) own.push(...b.uniforms);
        else if (b.isNodeUniformBuffer && b.nodeUniform.value !== ro.object.instanceMatrix?.array) loose = true;
      }
      programs.set(state, p = { textures, own, loose, last: new Float64Array(textures.length * 2 + own.length), pass: -1, version: 0 });
    }
    return p;
  };
  const changed = (p) => {
    let k = 0, c = false; const see = (v) => { if (p.last[k] !== v) { p.last[k] = v; c = true; } k++; };
    for (const t of p.textures) { see(t.value?.id ?? -1); see(t.value?.version ?? 0); }
    for (const u of p.own) see(number(u.getValue()));
    return c;
  };
  const buffers = (ro) => { let n = ro.object.instanceMatrix?.version ?? 0; for (const a of ro.getAttributes()) n += a.isInterleavedBufferAttribute ? a.data.version : a.version; return n + (ro.getIndex()?.version ?? 0); };
  const api = {
    on: true,
    /** Everything once in full, for instance after the picture changed its size. */
    renew() { round++; },
  };
  nodes.needsRefresh = (ro) => {
    if (!api.on || !ro.object.static) return ask(ro);
    const p = program(ro), id = nodes.nodeFrame.renderId, first = p.pass !== id;
    if (first) { p.pass = id; if (changed(p)) p.version++; }
    const n = buffers(ro), k = known.get(ro);
    if (!k) { known.set(ro, { n, version: p.version, round }); return FULL; }
    if (p.loose || k.n !== n || k.version !== p.version || k.round !== round) { k.n = n; k.version = p.version; k.round = round; return FULL; }
    return first ? SHARED : NONE;
  };
  return api;
}

const rest = () => {};
/** Whether the culler takes a mesh over: whatever is drawn as it stands and never moves. */
export const still = (m) => m.isMesh && !m.userData.noLod && !m.geometry.isInstancedBufferGeometry && (bit(m, LAYER.WET) || bit(m, LAYER.DRY) || bit(m, LAYER.MIRROR));

// Everything here is cut out by a mask, so the graphics chip lights each layer of leaves before it knows which one is in front. So a first round only writes
// the depth, mask and all. The second lights exactly what is in front, each pixel once: it asks for equal depth and needs no mask of leaves, so the chip
// sorts out everything hidden before any light is worked out. (It still asks whose side of the waterline a pixel is on: with the lens in the surface both worlds
// put the same root on the same spot, and the second would paint over the fins in front of the first.) For that both rounds must put every corner on the very same spot, to the last bit.
const exactly = (m) => { const setup = m.setup; m.setup = function (builder) { builder.context.invariant = true; return setup.call(this, builder); }; return m; };
const rounds = new WeakMap();
/** The two materials that draw `m` in the main picture: { depth, lit }. Mirrors and shadows keep `m` itself. */
export function roundsOf(m) {
  let r = rounds.get(m);
  if (!r) {
    const depth = new MeshBasicNodeMaterial(); depth.name = `${m.name} depth`; depth.side = m.side; depth.colorWrite = false;
    depth.positionNode = m.positionNode; depth.vertexNode = m.vertexNode; depth.maskNode = m.maskNode; depth.colorNode = vec3(0);
    depth.mrtNode = mrt({ output: vec4(0), normal: vec4(0), velocity: vec4(0) });
    const lit = new m.constructor();
    for (const k of Object.keys(m)) if (k !== 'uuid' && k !== 'id') lit[k] = m[k];
    lit.maskNode = pathMask(); lit.depthFunc = EqualDepth; lit.depthWrite = false;
    rounds.set(m, r = { depth: exactly(depth), lit: exactly(lit) });
  }
  return r;
}

export async function createCuller(scene, occ) {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const spheres = Array.from({ length: CELLS }, () => new Sphere(new Vector3(), -1));
  const grow = (c, x, y, z, r) => { const s = new Sphere(new Vector3(x, y, z), r); if (spheres[c].radius < 0) spheres[c].copy(s); else spheres[c].union(s); };
  const slots = Array.from({ length: SLOTS }, () => { const group = new Group(); group.visible = false; scene.add(group); group.updateMatrixWorld = rest; return { group, items: [], surfaces: [], early: [], state: new Uint16Array(CELLS), next: new Uint16Array(CELLS), away: new Float32Array(CELLS), ray: new Uint8Array(CELLS) }; });
  const early = (slot, c) => {
    if (c.material.transparent) return;
    const { depth, lit } = roundsOf(c.material), d = c.isInstancedMesh ? new InstancedMesh(c.geometry, depth, 1) : new Mesh(c.geometry, depth);
    c.material = lit;
    if (c.isInstancedMesh) d.instanceMatrix = c.instanceMatrix;
    dress(d, c); d.receiveShadow = false; d.renderOrder = c.renderOrder - 50; slot.group.add(d); slot.early.push([d, c]);
  };
  const list = [], v = new Vector3(), m4 = new Matrix4();
  scene.traverse((m) => { if (still(m)) list.push(m); });
  let before = 0, after = 0;
  // From this pixel size (in world units) on, the short mesh is good enough. Species may name their own limit.
  // Plants with `shortAt` in their material have melted into the short mesh by then, counted in drawn pixels: a plus. Wood and rock change in one step, which shows
  // as lost carving, so they count the finer pixels of the display: a minus.
  const limitOf = (m) => (m.geometry.userData.shortAt ?? 0.0078) * (m.material.shortAt ? 1 : -1);
  const limits = [...new Set(list.map(limitOf))].sort((a, b) => a - b);
  if (limits.length > 15) throw new Error('cull: too many limits');

  for (const m of list) {
    const at = limits.indexOf(limitOf(m)), g = m.geometry, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
    const tris = idx.length / 3, n = m.count ?? 1, total = tris * n;
    before += total;
    let far = g.userData.short ? Uint32Array.from(g.userData.short) : total > 9000 && tris > 30 && m.material.name !== 'grain' ? shortIndex(g, idx, tris > 60000 ? 0.22 : 0.34) : null;
    // Neighbouring triangles share vertices again after this, which saves a good part of the vertex work.
    if (g.index) { reuse(idx); if (far) reuse(far); }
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
      const cut = (ix, wide) => {
        const lists = new Map();
        for (let i = 0; i < ix.length; i += 3) {
          const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
          const k = cellOf((w[a] + w[b] + w[c]) / 3, (w[a + 1] + w[b + 1] + w[c + 1]) / 3, (w[a + 2] + w[b + 2] + w[c + 2]) / 3);
          const put = (k) => { let l = lists.get(k); if (!l) lists.set(k, (l = [])); l.push(ix[i], ix[i + 1], ix[i + 2]); };
          put(k);
          // The long triangles of the short mesh reach into other cells. If their own cell shows the full mesh they would be missing there, a black wedge.
          if (wide) {
            const lo = [0, 1, 2].map((q) => Math.min(w[a + q], w[b + q], w[c + q])), hi = [0, 1, 2].map((q) => Math.max(w[a + q], w[b + q], w[c + q])), o = [HALF.x, 0, HALF.z], n = [NX, NY, NZ];
            const [x0, y0, z0] = lo.map((v, q) => clampI((v + o[q]) / CELL, n[q])), [x1, y1, z1] = hi.map((v, q) => clampI((v + o[q]) / CELL, n[q]));
            if (x1 > x0 || y1 > y0 || z1 > z0) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const j = x + NX * (y + NY * z); if (j !== k) put(j); }
          }
        }
        return lists;
      };
      const full = cut(idx), short = far && cut(far, true);
      // The crown is all fine twigs against the black: it keeps its full mesh.
      if (short && !g.userData.short && m.material.name === 'wood') for (const [k, ix] of full) if (Math.floor(k / NX) % NY >= 3) short.set(k, ix);
      for (const [k, ix] of full) for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3; grow(k, w[a], w[a + 1], w[a + 2], 0.25); }
      const parts = [null, full, short || full].map((x) => x && new Map([...x].map(([k, l]) => [k, Uint32Array.from(l)])));
      // Every cell may show either mesh, so there is room for the larger of the two in each.
      const room = [...new Set([...parts[1].keys(), ...parts[2].keys()])].reduce((n, k) => n + Math.max(parts[1].get(k)?.length ?? 0, parts[2].get(k)?.length ?? 0), 0);
      slots.forEach((slot, si) => {
        if (si < 5 ? !(wet || dry) : !(mirror || dry)) return;
        if (si > 4 && m.userData.small) return; // too small to be missed in a reflection
        const attr = new BufferAttribute(new Uint32Array(room), 1);
        const h = share(g, attr); h.setDrawRange(0, 0);
        const c = m.isInstancedMesh ? new InstancedMesh(h, m.material, n) : new Mesh(h, m.material);
        if (m.isInstancedMesh) { c.instanceMatrix = m.instanceMatrix; c.instanceColor = m.instanceColor; }
        dress(c, m); slot.group.add(c); slot.surfaces.push({ mesh: c, attr, parts, at });
        early(slot, c);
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
      const inCell = new Map(ranges.map((r) => [r[0], r]));
      const fullIdx = new BufferAttribute(idx, 1), farIdx = far && new BufferAttribute(far, 1);
      slots.forEach((slot, si) => {
        if (si < 5 ? !(wet || dry) : !(mirror || dry)) return;
        if (si > 4 && m.userData.small) return; // too small to be missed in a reflection
        const mk = (ix) => {
          const h = share(g, ix), bufs = sizes.map((s) => { const a = new InstancedBufferAttribute(new Float32Array(n * s), s); return a; });
          extra.forEach(([k], i) => h.setAttribute(k, bufs[i + 1]));
          const c = new InstancedMesh(h, m.material, n); c.instanceMatrix = bufs[0]; c.count = 0;
          dress(c, m);
          slot.group.add(c); early(slot, c);
          return { mesh: c, bufs };
        };
        slot.items.push({ at, rim: mirror && !wet && !dry, ranges, inCell, packed, sizes, near: mk(fullIdx), far: farIdx && mk(farIdx) });
      });
    }
    // The mesh itself stays behind as the shadow caster.
    if (far) m.geometry = share(g, far);
    const casts = bit(m, LAYER.SHADOW);
    if (!m.children.length) m.updateMatrixWorld = rest;
    m.static = true;
    m.layers.disableAll(); if (casts) m.layers.enable(LAYER.SHADOW); else m.visible = false;
  }
  console.log(`lod: ${(before / 1e6).toFixed(2)}M to ${(after / 1e6).toFixed(2)}M triangles`);

  // ---- per path ----
  const frustum = new Frustum(), P = new Vector3(), X = new Vector3(), A = new Vector3(), S = new Sphere(), lat = new Vector3(), n3 = new Vector3(), mir = new Vector3();
  const used = spheres.map((s, i) => (s.radius >= 0 ? i : -1)).filter((i) => i >= 0);
  const inRect = (q, axis, r) => (axis === 0 || Math.abs(q.x) < HALF.x + r) && (axis === 1 || (q.y > -r && q.y < WATER_Y + r)) && (axis === 2 || Math.abs(q.z) < HALF.z + r);
  const axisOf = (n) => (Math.abs(n.x) > 0.5 ? 0 : Math.abs(n.y) > 0.5 ? 1 : 2);

  // Occlusion: a cell is dropped when every one of 27 lines of sight into it ends in thick stone, soil or wood. Only matter
  // about a hand deep counts, so nothing visible is lost. The line that got through last time is tried first.
  const gx = VOL.x / TANK.w, gy = VOL.y / TANK.h, gz = VOL.z / TANK.d;
  function blocked(X, x1, y1, z1) {
    const x0 = (X.x + HALF.x) * gx, y0 = X.y * gy, z0 = (X.z + HALF.z) * gz, dx = (x1 + HALF.x) * gx - x0, dy = y1 * gy - y0, dz = (z1 + HALF.z) * gz - z0;
    // Only the part of the line inside the grid matters.
    let a = 0, b = 1;
    for (const [o, d, n] of [[x0, dx, VOL.x], [y0, dy, VOL.y], [z0, dz, VOL.z]]) {
      if (Math.abs(d) < 1e-6) { if (o < 0 || o >= n) return false; continue; }
      const t = -o / d, u = (n - 1e-3 - o) / d; a = Math.max(a, Math.min(t, u)); b = Math.min(b, Math.max(t, u));
    }
    if (a >= b) return false;
    const n = Math.ceil(Math.hypot(dx, dy, dz) * (b - a) / 0.8), k = (b - a) / n;
    let deep = 0;
    for (let i = 0; i < n; i++) {
      const t = a + (i + 0.5) * k, m = occ.dens[((x0 + dx * t) | 0) + VOL.x * (((y0 + dy * t) | 0) + VOL.y * ((z0 + dz * t) | 0))];
      if (m > 1.2) { if (++deep > 5) return true; }
    }
    return false;
  }
  function hidden(s, X, slot, c) {
    const h = s.radius * 0.72;
    if (X.distanceTo(s.center) < s.radius + 1) return false;
    for (let i = 0; i < 27; i++) {
      const q = (slot.ray[c] + i) % 27;
      if (!blocked(X, s.center.x + ((q % 3) - 1) * h, s.center.y + ((((q / 3) | 0) % 3) - 1) * h, s.center.z + (((q / 9) | 0) - 1) * h)) { slot.ray[c] = q; return false; }
    }
    return true;
  }

  /** 0 hidden, else 1 plus one bit for each limit passed. An item is full while its own limit is not passed. Same geometry as optics.js, for one sphere. */
  function look(s, C, p, drawn, shown, was, slot, c) {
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
      // The middle of a cell can lie past the edge of the mirror while its near half still shows in it. Such a line never meets the wall, so there is nothing to test.
      if (dX < -1e-4) { lat.copy(P).sub(X).multiplyScalar(dX / (dX - dP)).add(X); if (!inRect(lat, axisOf(mir), r * 1.5)) return 0; }
    }
    S.set(A, r * 1.35);
    if (!frustum.intersectsSphere(S)) return 0;
    slot.away[c] = A.distanceTo(C) - s.radius;
    if (p.mirror) return (2 << limits.length) - 1;
    if (api.occlude && hidden(s, X, slot, c)) return 0;
    const far = Math.max(0.1, A.distanceTo(C) - r);
    let b = 1; limits.forEach((l, i) => { if (far * (l > 0 ? drawn : shown) > Math.abs(l) * (was && !(was & (2 << i)) ? 1.09 : 1)) b |= 2 << i; }); // size of a pixel over there
    return b;
  }

  // What only mirrors draw grows along the panes, and each pane shows what stands at itself.
  const atWall = (c, q) => (Math.abs(q.x) > 0.5 ? c % NX === (q.x > 0 ? NX - 1 : 0) : Math.abs(q.z) > 0.5 && Math.floor(c / (NX * NY)) === (q.z > 0 ? NZ - 1 : 0));
  const levelOf = (bucket, at) => (bucket ? (bucket & (2 << at) ? 2 : 1) : 0);

  const api = {
    occlude: true,
    /** Call before drawing path p in slot si. */
    prepare(si, p, camera, viewProj, drawnHeight, shownHeight) {
      const slot = slots[si], { state, next, items } = slot;
      frustum.setFromProjectionMatrix(viewProj, camera.coordinateSystem);
      const pixel = 2 * Math.tan((camera.fov * Math.PI) / 360);
      const wall = p.mirror ? p.mirror.x * 4 + p.mirror.y * 2 + p.mirror.z : 0, turned = slot.wall !== wall;
      let changed = turned; slot.wall = wall;
      for (const c of used) { next[c] = look(spheres[c], camera.position, p, pixel / drawnHeight, pixel / shownHeight, state[c], slot, c); if (next[c] !== state[c]) changed = true; }
      if (changed) {
        // Near cells first: everything here is cut out by a mask, so the graphics chip cannot sort it out by itself, and what is hidden would be shaded in full.
        const order = used.filter((c) => next[c]).sort((a, b) => slot.away[a] - slot.away[b]);
        for (const it of items) {
          if (!(turned && it.rim) && !it.ranges.some(([c]) => levelOf(next[c], it.at) !== levelOf(state[c], it.at))) continue;
          for (const level of [1, 2]) {
            const t = level === 1 ? it.near : it.far;
            if (!t) continue;
            let k = 0;
            for (const c of order) {
              const r = it.inCell.get(c);
              if (!r || (it.rim && !atWall(c, p.mirror)) || (it.far && levelOf(next[c], it.at) !== level)) continue;
              const [, a, b] = r;
              it.packed.forEach((src, i) => t.bufs[i].array.set(src.subarray(a * it.sizes[i], b * it.sizes[i]), k * it.sizes[i]));
              k += b - a;
            }
            t.mesh.count = k; t.mesh.visible = k > 0;
            if (k) for (let i = 0; i < t.bufs.length; i++) { t.bufs[i].clearUpdateRanges(); t.bufs[i].addUpdateRange(0, k * it.sizes[i]); t.bufs[i].needsUpdate = true; }
          }
        }
        for (const { mesh, attr, parts, at } of slot.surfaces) {
          if (!used.some((c) => levelOf(next[c], at) !== levelOf(state[c], at))) continue;
          let k = 0;
          for (const c of order) { const ix = parts[levelOf(next[c], at)].get(c); if (ix) { attr.array.set(ix, k); k += ix.length; } }
          mesh.geometry.setDrawRange(0, k); mesh.visible = k > 0;
          if (k) { attr.clearUpdateRanges(); attr.addUpdateRange(0, k); attr.needsUpdate = true; }
        }
        state.set(next);
      }
      for (const [d, c] of slot.early) { d.visible = c.visible; d.count = c.count; }
      for (let i = 0; i < SLOTS; i++) slots[i].group.visible = i === si;
    },
  };
  return api;
}
