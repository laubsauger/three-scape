// GPU rig shared by all animals. The CPU writes a few vec4s per animal into one storage buffer (this frame and last
// frame); every species has its own vertex pose function that reads them, so an animal costs no matrices or bones.
import { BlendMode, CustomBlending, ZeroFactor, OneMinusSrcAlphaFactor, InstancedBufferGeometry, InstancedBufferAttribute, Mesh, StorageBufferAttribute, BufferAttribute } from 'three/webgpu';
import { Fn, vec3, vec4, float, storage, uint, normalLocal, varyingProperty, cross, attribute, struct, mrt, normalize, cameraViewMatrix, select, positionWorld } from 'three/tsl';
import { MeshoptSimplifier } from 'meshoptimizer';
import { tankMaterial } from '../core/material.js';
import { LAYER } from '../config.js';
import { addPlatelets } from './guanine.js';

export const STRIDE = 7, MAX = 1120; // vec4s per animal, animals (food and tiny life included)
/** A coarse index over the same vertices, for schools far away and for reflections. */
function shortIndex(g, ratio, error = 0.03) {
  const p = g.attributes.position, b = g.attributes.fbase || g.attributes.base, pos = new Float32Array(p.count * 3), body = g.attributes.aux && b;
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.array[i * 3 + k] + (b && (g.attributes.fbase || (body && g.userData.limbs)) ? b.array[i * b.itemSize + k] : 0);
  const F = g.attributes.faux; if (F) for (let i = 0; i < p.count; i++) { const v = F.getY(i), t = F.getW(i); pos[i * 3 + 2] += v * v * Math.hypot(p.getX(i), p.getY(i)) * (0.3 + 0.12 * Math.sin(t * 9 + v * 2.4)); } // a fin lies flat here but bends as it swims: bent for this, it keeps the points it needs
  const keep = g.userData.keep || 0, idx = new Uint32Array(g.index.array).slice(keep), want = Math.floor((idx.length * ratio) / 3) * 3;
  const [out] = MeshoptSimplifier.simplify(idx, pos, 3, want, error, ['Permissive']);
  const all = keep ? Uint32Array.from([...g.index.array.slice(0, keep), ...out]) : out; // the shade under an animal is never simplified away
  return new BufferAttribute(p.count > 65535 ? all : new Uint16Array(all), 1);
}

await MeshoptSimplifier.ready;
export function createRig(world) {
  const data = new Float32Array(MAX * STRIDE * 4 * 2);
  const attr = new StorageBufferAttribute(data, 4);
  const buf = storage(attr, 'vec4', MAX * STRIDE * 2).toReadOnly();
  const half = MAX * STRIDE * 4;
  let used = 0; const lods = [];
  const rig = {
    renderer: world.renderer, data, tris: () => lods.reduce((n, l) => n + l.near.instanceCount * l.full + l.mid.instanceCount * l.half + l.far.instanceCount * l.short + l.tiny.instanceCount * l.least, 0),
    table: () => lods.map((l) => [l.nearMesh.name, l.near.instanceCount, l.full, l.mid.instanceCount, l.half, l.far.instanceCount, l.short, l.tiny.instanceCount, l.least].join(' ')),
    fullTris: () => lods.reduce((n, l) => n + l.count * l.full, 0),
    alloc(n) { const b = used; used += n; if (used > MAX) throw new Error('life rig is full'); return b; },
    /** Copies this frame's state to "previous" before the brains write the new one. */
    begin() { data.copyWithin(half, 0, half); },
    end(camera) {
      attr.needsUpdate = true; 
      const c = camera.position, zoom = 1 / Math.tan((camera.fov * Math.PI) / 360);
      camera.updateMatrixWorld(); const v = camera.matrixWorldInverse.elements, P = camera.projectionMatrix.elements, px = Math.hypot(P[0], 1), py = Math.hypot(P[5], 1);
      const inView = (x, y, z, r) => { // is any of a ball with radius r inside the picture
        const X = v[0] * x + v[4] * y + v[8] * z + v[12], Y = v[1] * x + v[5] * y + v[9] * z + v[13], Z = v[2] * x + v[6] * y + v[10] * z + v[14];
        return Z < r && Math.abs(P[0] * X + P[8] * Z) < r * px - Z && Math.abs(P[5] * Y + P[9] * Z) < r * py - Z;
      };
      for (const l of lods) { // whoever is large on screen gets the full mesh. Out of the picture the far one is enough for reflections and side panes
        let n = 0, m = 0, f = 0, y = 0; const was = (l.was ??= new Uint8Array(l.count)), N = l.near.attributes.who.array, M = l.mid.attributes.who.array, F = l.far.attributes.who.array, Y = l.tiny.attributes.who.array;
        for (let i = 0; i < l.count; i++) { const o = (l.base + i) * STRIDE * 4, s = data[o + 3]; if (!s) continue; const d = Math.hypot(data[o] - c.x, data[o + 1] - c.y, data[o + 2] - c.z); const big = (s * zoom) / d, seen = inView(data[o], data[o + 1], data[o + 2], s), w = was[i], k = (at, c) => big > at * (w >= c ? 0.88 : 1); /* it keeps its mesh until it is clearly too small for it: on the edge it would change to and fro, and flicker */ if (seen && k(l.midAt, 2)) { if (k(l.nearAt, 3)) { was[i] = 3; N[n++] = i; } else { was[i] = 2; M[m++] = i; } } else if (k(seen ? 0.085 : 0.24, 1)) { was[i] = 1; F[f++] = i; } else { was[i] = 0; Y[y++] = i; } }
        l.near.instanceCount = n; l.mid.instanceCount = m; l.far.instanceCount = f; l.tiny.instanceCount = y; l.tinyMesh.visible = y > 0 && !l.hidden; l.near.attributes.who.needsUpdate = l.mid.attributes.who.needsUpdate = l.tiny.attributes.who.needsUpdate = l.far.attributes.who.needsUpdate = true;
        l.nearMesh.visible = n > 0 && !l.hidden; l.midMesh.visible = m > 0 && !l.hidden; l.farMesh.visible = f > 0 && !l.hidden; l.allMesh.visible = !l.hidden;
        for (const [a, b] of l.twins) b.visible = a.visible;
      }
    },
    settle() { data.copyWithin(half, 0, half); attr.needsUpdate = true;  },
    state: (base, prev = false) => Object.assign((k) => buf.element(uint(attribute('who', 'float').add(0.5)).add(uint(base)).mul(STRIDE).add(k + (prev ? MAX * STRIDE : 0))), { prev }), // prev: a pose that also reads from elsewhere has to ask there for the same moment
    /**
     * One instanced draw. pose(state) returns { p, n, t } in world space (nodes); surface() returns tankMaterial options,
     * plus `alpha` (float node) for real blending, and `airy` (with `mask`) for things that are partly as clear as glass.
     */
    draw({ name, geometry, base, count, pose, surface, where = 'wet', mirror = true, shadow = true, order = 0, organs = false, slow = false }) {
      if (!count) return {}; // not every tank has everybody
      const rich = geometry.index.count > 900, half = rich ? shortIndex(geometry, geometry.userData.mid || 0.3, 0.006) : geometry.index; // up to about 500 pixels long: the outline moves by less than half a pixel
      const short = geometry.index.count > 900 ? shortIndex(geometry, 0.3 * (geometry.userData.coarse || 1)) : geometry.index;
      const least = geometry.index.count > 900 ? shortIndex(geometry, 0.08 * (geometry.userData.coarse || 1), 0.15) : geometry.index; // a few dozen pixels long, or only a reflection or shadow
      const make = (index) => {
        const g = new InstancedBufferGeometry(); g.index = index;
        for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
        g.setAttribute('who', new InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1)); g.instanceCount = count; return g;
      };
      const T = varyingProperty('vec3', 'lifeT');
      const position = Fn(() => {
        const r = pose(rig.state(base));
        normalLocal.assign(r.n);
        T.assign(r.t || vec3(1, 0, 0));
        return r.p;
      })();
      const prevWorld = Fn(() => pose(rig.state(base, true)).p)();
      const material = (part) => {
        const o = surface(T);
        if (part) o.mask = o.mask.and(part === 'solid' ? o.alpha.greaterThan(0.65) : o.alpha.lessThanEqual(0.65));
        const m = tankMaterial({ name, position, alive: true, prevWorld: o.tints ? select(o.tints, positionWorld, prevWorld) : prevWorld, ...o });
        if (o.plates) addPlatelets(m, ...o.plates);
        if (o.alpha) { m.transparent = true; m.depthWrite = !!o.depthWrite && part !== 'clear'; m.outputNode = vec4(m.outputNode.xyz, o.alpha); }
        // What lies behind something clear keeps its own shade: a normal that leans down and to the viewer takes no contact shadow.
        if (part === 'clear') m.mrtNode = mrt({ ...m.mrtNode.outputNodes, normal: vec4(normalize(vec3(0, 0, 1).sub(cameraViewMatrix.transformDirection(vec3(0, 1, 0)).mul(0.5))).mul(0.5).add(0.5), 0) });
        // Where it only tints what it lies on, that keeps its own normal and rests as it did: else its outline shows in every later pass.
        if (o.tints) {
          const keep = new BlendMode(CustomBlending); keep.blendSrcAlpha = ZeroFactor; keep.blendDstAlpha = OneMinusSrcAlphaFactor; // colour by alpha, and the mark for moving things (alpha 0) likewise
          m.mrtNode = mrt({ ...m.mrtNode.outputNodes, normal: vec4(m.mrtNode.outputNodes.normal.xyz, select(o.tints, 0, 1)) }); m.mrtNode.setBlendMode('normal', keep);
        }
        // slow: fine fringes that never hurry are smoothed over time like plants. Marked as an animal, a hair thinner than a pixel would start afresh in every frame, and flicker.
        if (slow) m.mrtNode = mrt({ ...m.mrtNode.outputNodes, normal: vec4(m.mrtNode.outputNodes.normal.xyz, 0.15) });
        m.airy = !!o.airy; return m;
      };
      // The light in the water is added later, as far as the depth goes. Something clear must leave the depth alone, or it cuts
      // a black hole into that light. So fins are drawn in two goes: the dense parts with depth, the clear parts without.
      const m = material(), clear = m.airy && material('clear'), solid = m.airy && material('solid');
      const put = (index, tag, opts, mat = m) => { const mesh = new Mesh(make(index), mat); mesh.name = name + tag; mesh.renderOrder = order; world.place(mesh, where, opts); return mesh; };
      const main = (index, tag) => put(index, tag, { mirror: false, shadow: false }, clear || m), nearMesh = main(geometry.index, ''), midMesh = main(half, ' mid'), farMesh = main(short, ' far'), tinyMesh = main(least, ' tiny'), allMesh = put(least, ' reflected', { mirror, shadow });
      allMesh.layers.disable(LAYER.WET); allMesh.layers.disable(LAYER.DRY);
      const twins = solid ? [nearMesh, midMesh, farMesh, tinyMesh].map((a) => { const b = new Mesh(a.geometry, solid); b.name = a.name + ' solid'; b.renderOrder = order - (organs ? 0.1 : 0); world.place(b, where, { mirror: false, shadow: false }); return [a, b]; }) : [];
      const l = { twins, midMesh, mid: midMesh.geometry, half: half.count / 3, midAt: geometry.userData.midAt || 0.24, tinyMesh, tiny: tinyMesh.geometry, least: least.count / 3, near: nearMesh.geometry, far: farMesh.geometry, nearMesh, farMesh, allMesh, base, count, full: geometry.index.count / 3, nearAt: geometry.userData.nearAt || (rich ? 0.8 : 0.24), short: short.count / 3, hidden: false };
      lods.push(l); return l;
    },
  };
  return rig;
}

export const rot = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));

/** Collects vertices and triangles; every attribute is given per vertex as an array. */
export class Geo {
  constructor(spec) { this.spec = spec; this.d = Object.fromEntries(Object.keys(spec).map((k) => [k, []])); this.idx = []; this.n = 0; }
  v(o) { for (const k in this.spec) { const a = o[k]; for (let i = 0; i < this.spec[k]; i++) this.d[k].push(a ? a[i] || 0 : 0); } return this.n++; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /** Grid of (nu+1) x (nv+1) vertices. */
  grid(nu, nv, f) {
    const s = this.n;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) this.v(f(i / nu, j / nv, i, j));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = s + i * (nv + 1) + j, b = a + nv + 1;
      this.idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  /** Tube along points with radii; extra(v, k) adds attributes, v runs 0..1 along it. */
  tube(pts, radii, sides, extra, flat = 1) {
    const s = this.n, m = pts.length;
    let ref = [0.13, 0.31, 0.94];
    for (let i = 0; i < m; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)];
      const t = norm(sub(b, a)); let x = norm(cr(t, ref)); const y = cr(t, x); ref = cr(x, t).map((q) => q); // carries the frame along
      for (let j = 0; j <= sides; j++) {
        const w = (j / sides) * Math.PI * 2, c = Math.cos(w), q = Math.sin(w) * flat;
        const n = [0, 1, 2].map((k) => x[k] * c + y[k] * q);
        this.v({ position: [0, 1, 2].map((k) => pts[i][k] + n[k] * radii[i]), normal: norm(n), ...extra(i / (m - 1), i) });
      }
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < sides; j++) { const a = s + i * (sides + 1) + j, b = a + sides + 1; this.idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  ball(c, r, nu, nv, extra) { // r: number or [x,y,z]
    const R = Array.isArray(r) ? r : [r, r, r];
    this.grid(nu, nv, (u, v) => {
      const a = u * Math.PI * 2, b = v * Math.PI, n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
      return { position: [0, 1, 2].map((k) => c[k] + n[k] * R[k]), normal: norm([0, 1, 2].map((k) => n[k] / R[k])), ...extra(n) };
    });
  }
  build() {
    const g = new InstancedBufferGeometry();
    for (const k in this.spec) g.setAttribute(k, new BufferAttribute(new Float32Array(this.d[k]), this.spec[k]));
    g.userData.keep = this.keep || 0; g.setIndex(new BufferAttribute(this.n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    return g;
  }
}
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mixp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Monotone cubic through (xs, ys). */
export function curve(xs, ys) {
  const n = xs.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/** Runs a shading function once and hands back several values: multi({ c: 'vec3', r: 'float' }, () => ({ c, r })). */
export function multi(types, f) {
  const S = struct(types), keys = Object.keys(types);
  const v = Fn(() => { const o = f(); return S(...keys.map((k) => o[k])); })().toVar();
  return Object.fromEntries(keys.map((k) => [k, v.get(k)]));
}
