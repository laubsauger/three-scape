// The presentation around the tank: three pendants on a bent steel arch, a dark trestle table, a linen runner and the floor.
// Nothing here sits in the water, so these are plain physical materials that only stay off the pixels of the water block.
import {
  BufferGeometry, BufferAttribute, Mesh, Group, MeshPhysicalNodeMaterial, MeshBasicNodeMaterial, NodeMaterial, PhysicalLightingModel, DoubleSide, Vector3, Matrix4,
  Shape, Path, ExtrudeGeometry, CylinderGeometry, CapsuleGeometry, TubeGeometry, CatmullRomCurve3, CircleGeometry, PlaneGeometry, CustomBlending, AddEquation, OneFactor, SrcAlphaFactor,
} from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, bool, attribute, uv, texture, positionWorld, positionLocal, normalWorldGeometry, normalView, cameraPosition, cameraViewMatrix, screenSize, cameraProjectionMatrix,
  normalize, dot, cross, reflect, length, max, min, mix, abs, exp, sin, floor, fract, select, smoothstep, fwidth, step, luminance,
} from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, TANK, WATER_Y, LAYER, LAMPS, TABLE_Y } from '../config.js';
import { U } from '../core/env.js';
import { outsideMask, path } from '../core/optics.js';
import { bake } from '../core/bake.js';
import { fbm3, hash1, tnoise, tfbm } from '../core/noise.js';

const TABLE = { x: 16, z: 6.8, t: 0.5, r: 0.07 }, FLOOR_Y = -7.7;
const ARCH = { x: 14.2, y: 21.4, bend: 3.4, r: 0.15 };
const CLOTH = { x0: -18.6, x1: 9.4, z0: -5.9, z1: 8.9 }; // where the sheet would end if the table went on for ever
const BOARD = { x: HALF.x + 0.5, z: HALF.z + 0.5 };

// ---- Baked detail: mipmaps filter it at any distance ----
function bakeDetail(renderer) {
  const T = 44, spin = (i) => step(0.5, fract(i.mul(0.5))).mul(2).sub(1);
  const weave = Fn(([q]) => { // x height, y tint of the thread on top
    const i = floor(q).toVar(), f = fract(q).sub(0.5).mul(2);
    const wide = (k, along) => tnoise(vec2(k.add(0.5), along.mul(0.25)), vec2(T, T / 4)).mul(0.34).add(0.66);
    const a = f.x.div(wide(i.x, q.y)), b = f.y.div(wide(i.y.add(19).mod(T), q.x));
    const arch = (c) => float(1).sub(c.mul(c)).max(0).sqrt();
    const hw = sin(q.y.mul(Math.PI)).mul(spin(i.x)).mul(0.5).add(arch(a)).sub(step(1, a.abs()).mul(3));
    const hf = sin(q.x.mul(Math.PI)).mul(spin(i.y)).mul(-0.5).add(arch(b)).sub(step(1, b.abs()).mul(3));
    const twist = sin(select(hw.greaterThan(hf), f.x.mul(5).add(q.y.mul(14)), f.y.mul(5).add(q.x.mul(14)))).mul(0.06);
    return vec2(max(max(hw, hf), -0.6).add(twist), select(hw.greaterThan(hf), hash1(vec2(i.x, 3)), hash1(vec2(i.y, 11))));
  });
  const linen = bake(renderer, 1024, Fn(() => {
    const q = uv().mul(T), e = 0.06, h = weave(q).toVar();
    const dx = weave(q.add(vec2(e, 0))).x.sub(h.x).div(e), dy = weave(q.add(vec2(0, e))).x.sub(h.x).div(e);
    return vec4(dx.mul(-0.16).add(0.5), dy.mul(-0.16).add(0.5), h.x.add(0.6).div(2.1), h.y);
  })(), { name: 'linen weave' });
  // Thick and thin runs of yarn, long along the thread: this is what linen looks like from a step away.
  const slub = bake(renderer, 1024, Fn(() => {
    const q = uv(), run = (u, v, o) => tnoise(vec2(u.mul(9), v.mul(230)).add(o), vec2(9, 230)).mul(0.5).add(tnoise(vec2(u.mul(5), v.mul(96)).add(o), vec2(5, 96)).mul(0.5));
    return vec4(run(q.x, q.y, 0), run(q.y, q.x, 31), tfbm(q.mul(6), 6), 1);
  })(), { name: 'linen slub' });
  // r pores, g fibres, b broad figure, a end grain dots
  const wood = bake(renderer, 1024, Fn(() => {
    const q = uv(), pore = (nx, ny, o) => {
      const g = q.mul(vec2(nx, ny)), row = floor(g.y), c = vec2(g.x.add(hash1(vec2(row, o)).mul(nx).floor()).add(hash1(vec2(row, o + 5))), g.y);
      const k = floor(c).mod(vec2(nx, ny)).toVar(), f = fract(c), h = hash1(k.add(o)), l = h.mul(0.34).add(0.12);
      return smoothstep(l, l.mul(0.55), f.x.sub(0.5).abs()).mul(smoothstep(0.42, 0.12, f.y.sub(0.5).abs())).mul(step(0.42, hash1(k.add(o + 3))));
    };
    const fib = tnoise(q.mul(vec2(7, 340)), vec2(7, 340)).mul(0.5).add(tnoise(q.mul(vec2(4, 130)), vec2(4, 130)).mul(0.5));
    const d = q.mul(90), dk = floor(d), dd = length(fract(d).sub(0.5).add(vec2(hash1(dk), hash1(dk.add(4))).sub(0.5).mul(0.5)));
    return vec4(max(pore(20, 110, 1), pore(31, 170, 9).mul(0.7)), fib, tfbm(q.mul(vec2(3, 9)), vec2(3, 9)), smoothstep(0.24, 0.12, dd).mul(step(0.4, hash1(dk.add(8)))));
  })(), { name: 'wood fibre' });
  // Brushing along u, plus cloudy noise for everything broad.
  const brush = bake(renderer, 512, Fn(() => {
    const q = uv(), s = (a, b) => tnoise(q.mul(vec2(a, b)), vec2(a, b));
    return vec4(s(3, 256).mul(0.5).add(s(5, 128).mul(0.3)).add(s(2, 40).mul(0.2)), tfbm(q.mul(5), 5), tfbm(q.mul(8), 8), 1);
  })(), { name: 'brushing' });
  return { linen, slub, wood, brush };
}

// ---- Light that reaches the set from the tank and the room ----
const outOfTank = (p) => length(max(abs(p.xz).sub(vec2(HALF.x, HALF.z)), 0));
/** Faint green light that the lit planting sends out through the panes. The direct part, with its ripples, is in the lamps (medium.js). */
const tankSpill = Fn(([p, n]) => U.skyColor.mul(0.3).add(U.keyColor.mul(0.012)).mul(vec3(0.42, 0.92, 0.62)).mul(exp(outOfTank(p).mul(-0.62))).mul(n.y.max(0).mul(0.85).add(0.15)));
/** Soft boxes no one sees: a wide one overhead and a tall one to the left. They draw the edges of metal and oiled wood. */
const softBoxes = Fn(([r]) => {
  const top = smoothstep(0.15, 0.95, r.y).mul(0.5), strip = smoothstep(0.62, 0.95, dot(r, normalize(vec3(-0.75, 0.3, 0.55))));
  const back = smoothstep(0.7, 0.97, dot(r, normalize(vec3(0.6, 0.35, -0.75))));
  return U.skyColor.mul(top.add(strip.mul(0.9)).add(back.mul(0.7)).add(0.03)).add(U.keyColor.mul(top.mul(0.02))).add(U.winColor.mul(strip.mul(0.16)));
});
/** The halo that core/frame.js paints behind everything. The floor fades into it, so no horizon shows. */
const voidGlow = Fn(() => {
  const C = cameraPosition, l = length(C), away = smoothstep(4, 20, l), off = float(1).sub(dot(eyeDir(), normalize(vec3(2.8, 4, -6).sub(C)))).mul(l.mul(l)).mul(0.0085);
  const halo = exp(off.mul(-1.15)).mul(away).add(float(1).sub(away).mul(0.35)).mul(U.halo), tint = U.keyColor.mul(0.35).add(U.skyColor.mul(1.5)).add(U.winColor.mul(0.2));
  return mix(vec3(luminance(tint)), tint, 0.35).mul(vec3(0.0022, 0.0034, 0.0036)).mul(halo.mul(0.55).add(exp(off.mul(-4.2)).mul(away).mul(1.3)));
});
const toView = (n) => normalize(cameraViewMatrix.transformDirection(n));
const eyeDir = () => normalize(positionWorld.sub(cameraPosition));

class ClothLighting extends PhysicalLightingModel {
  constructor(thin) { super(); this.thin = thin; }
  direct(input, builder) {
    const back = dot(normalView.negate(), input.lightDirection).max(0);
    input.reflectedLight.directDiffuse.addAssign(input.lightColor.mul(back).mul(this.thin).mul(1 / Math.PI));
    super.direct(input, builder);
  }
}
class ClothMaterial extends MeshPhysicalNodeMaterial {
  static get type() { return 'StudioClothMaterial'; }
  setupLightingModel() { return new ClothLighting(this.thin); }
}
/** Low sun can hit a flat housing square on. Film rolls such a highlight off; here it would bloom like a second lamp. */
class SteelLighting extends PhysicalLightingModel {
  finish(builder) {
    const { outgoingLight, reflectedLight } = builder.context, s = reflectedLight.directSpecular, l = luminance(s).mul(0.75);
    outgoingLight.subAssign(s.mul(l.div(l.add(1))));
    super.finish(builder);
  }
}
class SteelMaterial extends MeshPhysicalNodeMaterial {
  static get type() { return 'StudioSteelMaterial'; }
  setupLightingModel() { return new SteelLighting(); }
}
const outside = (m, name) => { m.name = `studio ${name}`; m.maskNode = outsideMask(); m.maskShadowNode = bool(true); return m; };

// ---- Geometry helpers ----
/** Rounds the corners of an open 2D polyline and returns [x, y, nx, ny] with the normal on the left of the direction of travel. */
function rounded(pts, n = 4) {
  const out = [], dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  const add = (x, y, d) => out.push([x, y, -d[1], d[0]]);
  add(pts[0][0], pts[0][1], dir(pts[0], pts[1]));
  for (let i = 1; i < pts.length - 1; i++) {
    const a = dir(pts[i - 1], pts[i]), b = dir(pts[i], pts[i + 1]), r = pts[i][2] ?? 0.012, [x, y] = pts[i];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t, dx = a[0] * u + b[0] * t, dy = a[1] * u + b[1] * t, l = Math.hypot(dx, dy) || 1;
      add(x - a[0] * r * u * u + b[0] * r * t * t, y - a[1] * r * u * u + b[1] * r * t * t, [dx / l, dy / l]);
    }
  }
  const e = pts.length - 1; add(pts[e][0], pts[e][1], dir(pts[e - 1], pts[e]));
  return out;
}
/** Points round a rounded rectangle: [x, z, nx, nz, inset direction handled by the caller]. */
function outline(w, d, r, corner = 6, side = 1) {
  const p = [], c = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  c.forEach(([sx, sz, q], i) => {
    for (let k = 0; k <= corner; k++) { const a = (q + k / corner) * Math.PI / 2; p.push([sx * (w / 2 - r), sz * (d / 2 - r), Math.cos(a), Math.sin(a)]); }
    const nx = c[(i + 1) % 4], a = p[p.length - 1], n = i % 2 ? Math.round(side * d / w) : side;
    for (let k = 1; k < n; k++) p.push([a[0] + (nx[0] * (w / 2 - r) - a[0]) * k / n, a[1] + (nx[1] * (d / 2 - r) - a[1]) * k / n, a[2], a[3]]);
  });
  return { p, r };
}
/** Sweeps a profile ([inset, y, n]) round an outline. flat: facets with their own corners. */
function loft(prof, { p, r }, flat = false) {
  const N = p.length, pos = [], nor = [], br = [], idx = [];
  let run = 0;
  for (let i = 0; i <= N; i++) {
    const q = p[i % N], o = p[(i + N - 1) % N]; if (i) run += Math.hypot(q[0] + q[2] * r - o[0] - o[2] * r, q[1] + q[3] * r - o[1] - o[3] * r);
    let s = 0;
    prof.forEach(([ins, y, no, ny], j) => {
      if (j) s += Math.hypot(ins - prof[j - 1][0], y - prof[j - 1][1]);
      const k = r - ins; pos.push(q[0] + q[2] * k, y, q[1] + q[3] * k); nor.push(-no * q[2], ny, -no * q[3]); br.push(run, s);
      if (i < N && j < prof.length - 1) { const a = i * prof.length + j, b = a + prof.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    });
  }
  let g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(br), 2));
  g.setIndex(idx); g = g.toNonIndexed();
  if (flat) g.computeVertexNormals();
  return g;
}
const pill = (T, w, d, r) => { const s = new T(), x = w / 2, y = d / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
const plain = (g) => { const h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k); return h; };
const merge = (l) => mergeGeometries(l.map(plain));
const M = new Matrix4();

// ---- The lamps ----
function steelMaterial(tex) {
  const V = eyeDir(), N = normalize(normalWorldGeometry), { w, d } = LAMPS.size;
  const under = N.y.negate().max(0);
  const steel = outside(new SteelMaterial(), 'steel');
  const br = texture(tex.brush, uv().mul(vec2(0.35, 1.1)).add(positionWorld.x.mul(0.013))).r;
  steel.side = DoubleSide; steel.metalnessNode = float(1); steel.roughnessNode = br.mul(0.22).add(0.25);
  const tone = br.mul(0.24).add(0.88);
  steel.colorNode = vec3(0.60, 0.60, 0.59).mul(tone);
  // The inner edge of each opening catches the lamp, and the undersides see the lit water.
  const lx = LAMPS.x.map((x) => abs(positionWorld.x.sub(x))).reduce((a, b) => min(a, b)), dy = positionWorld.y.sub(LAMPS.y);
  const inner = smoothstep(w / 2 - 0.06, w / 2 - 0.13, lx).mul(smoothstep(d / 2 - 0.04, d / 2 - 0.12, abs(positionWorld.z.sub(LAMPS.z)))).mul(smoothstep(0.12, 0.08, dy)).mul(step(-0.1, dy));
  const R = reflect(V, N), below = smoothstep(0.25, -0.5, R.y);
  steel.emissiveNode = softBoxes(R).add(U.skyColor.mul(vec3(0.10, 0.095, 0.08)).add(U.keyColor.mul(0.004)).mul(below)).mul(0.36).mul(tone).mul(vec3(0.62, 0.62, 0.61))
    .add(U.keyColor.mul(vec3(1, 0.86, 0.66)).mul(inner.mul(0.06))).add(U.keyColor.mul(vec3(0.5, 0.7, 0.55)).mul(under).mul(0.003));
  return steel;
}
function buildFixture(world, tex, steel) {
  const g = new Group(), { w, h, d } = LAMPS.size, metal = [], dark = [], bowl = [], tube = [], wires = [], glass = [];
  const at = (geo, x, y, z) => geo.clone().applyMatrix4(M.makeTranslation(x, y, z));
  const cyl = (r, len, seg = 14) => { const c = new CylinderGeometry(r, r, len, seg); return c; };

  // One pendant around its own opening at y = 0. The body carries a lid that floats on a shadow gap, which is also the vent.
  const o = outline(w, d, 0.34, 6), ring = 0.13, gapY = h - 0.15;
  const body = loft(rounded([[ring + 0.02, 0.1], [ring, 0.0, 0.02], [0, 0, 0.028], [0, 0.2, 0.004], [0.016, 0.204, 0.004], [0.016, 0.216, 0.004], [0, 0.22, 0.004], [0, gapY - 0.05, 0.022], [0.3, gapY - 0.05]].map((q) => [q[0], q[1], q[2]])), o);
  const lidShape = pill(Shape, w - 0.05, d - 0.05, 0.32);
  for (const z of [-0.62, 0, 0.62]) for (let i = 0; i < 17; i++) { if (!z && (i === 8 || i < 2 || i > 14)) continue; const s = pill(Path, 0.085, 0.46, 0.042); s.curves.forEach((c) => { for (const k of ['v1', 'v2']) if (c[k]) c[k].set(c[k].x + (i - 8) * 0.215, c[k].y + z); if (c.aX !== undefined) { c.aX += (i - 8) * 0.215; c.aY += z; } }); s.currentPoint.set(0, 0); lidShape.holes.push(s); }
  const lid = new ExtrudeGeometry(lidShape, { depth: 0.066, bevelEnabled: true, bevelThickness: 0.017, bevelSize: 0.017, bevelSegments: 1, curveSegments: 3 }).rotateX(-Math.PI / 2);
  const core = loft(rounded([[0.13, gapY - 0.06], [0.13, h - 0.09]]), o);
  const floorIn = new PlaneGeometry(w - 0.3, d - 0.3).rotateX(-Math.PI / 2);
  // Parabolic trough in flat facets, closed at the top.
  const ro = outline(w - 2 * ring - 0.04, d - 2 * ring - 0.04, 0.24, 3, 26), prof = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; prof.push([0.80 * t ** 1.7, 0.075 + 0.35 * t ** 0.75, -1, 0]); }
  const shell = loft(prof, ro, true), roof = new PlaneGeometry(w - 1.8, d - 1.8, 14, 4).rotateX(Math.PI / 2).toNonIndexed();
  const facet = (geo) => { const n = geo.attributes.position.count, f = new Float32Array(n * 2), k = [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]; for (let i = 0; i < n; i++) f.set(k[i % 6], i * 2); geo.setAttribute('uv', new BufferAttribute(f, 2)); return geo; };
  facet(shell); facet(roof);
  const arc = new CapsuleGeometry(0.075, 1.75, 6, 14).rotateZ(Math.PI / 2), cap = cyl(0.1, 0.2).rotateZ(Math.PI / 2);
  const screw = (x, y, z, nx) => {
    const s = new CylinderGeometry(0.036, 0.044, 0.014, 20).rotateZ(-nx * Math.PI / 2); metal.push(at(s, x + nx * 0.006, y, z));
    dark.push(at(new CylinderGeometry(0.018, 0.018, 0.004, 6).rotateZ(-nx * Math.PI / 2), x + nx * 0.0135, y, z));
  };
  LAMPS.x.forEach((x, i) => {
    const y = LAMPS.y, z = LAMPS.z, k = LAMPS.power[i];
    metal.push(at(body, x, y, z), at(lid, x, y + h - 0.083, z));
    dark.push(at(core, x, y, z), at(floorIn, x, y + gapY - 0.045, z), at(cap, x - 1.02, y + 0.27, z), at(cap, x + 1.02, y + 0.27, z));
    for (const [list, geo] of [[bowl, shell], [bowl, at(roof, 0, 0.424, 0)], [tube, at(arc, 0, 0.27, 0)]]) {
      const c = at(geo, x, y, z), n = c.attributes.position.count, l = new Float32Array(n * 4);
      for (let j = 0; j < n; j++) l.set([geo.attributes.position.getX(j), geo.attributes.position.getY(j), geo.attributes.position.getZ(j), k], j * 4);
      c.setAttribute('lp', new BufferAttribute(l, 4)); list.push(c.index ? c.toNonIndexed() : c);
    }
    glass.push(at(new PlaneGeometry(w - 2 * ring, d - 2 * ring).rotateX(Math.PI / 2), x, y + 0.045, z));
    for (const s of [-1, 1]) for (const v of [-0.8, 0.8]) screw(x + s * w / 2, y + 0.33, z + v, s);
    // Two wires with small grippers, and a cable with a little slack.
    const top = ARCH.y - y - h;
    for (const s of [-1.55, 1.55]) {
      metal.push(at(cyl(0.05, 0.16), x + s, y + h + 0.075, z), at(cyl(0.028, 0.1), x + s, y + h + 0.2, z), at(cyl(0.034, 0.16), x + s, ARCH.y - ARCH.r - 0.06, z));
      metal.push(at(cyl(ARCH.r + 0.022, 0.12, 24).rotateZ(Math.PI / 2), x + s, ARCH.y, z));
      wires.push(at(new CylinderGeometry(1, 1, top, 8, 1, true), x + s, y + h + top / 2, z));
    }
    const V = (a, b, c) => new Vector3(x + a, y + h + b, z + c);
    dark.push(new TubeGeometry(new CatmullRomCurve3([V(0, 0, 0), V(0, 0.35, 0), V(0.05, top * 0.4, 0.03), V(0.16, top * 0.75, 0.05), V(0.2, top - 0.1, 0.02)]), 40, 0.034, 8));
    metal.push(at(cyl(0.075, 0.11), x, y + h + 0.05, z), at(cyl(0.06, 0.14), x + 0.2, ARCH.y - ARCH.r - 0.05, z));
  });

  // The arch: one tube, two bends, two feet.
  {
    const pts = [], R = ARCH.bend, S = 14, foot = TABLE_Y + 0.045;
    for (let i = 0; i <= 10; i++) pts.push(new Vector3(-ARCH.x, foot + (ARCH.y - R - foot) * i / 10, LAMPS.z));
    for (let i = 1; i <= S; i++) { const a = i / S * Math.PI / 2; pts.push(new Vector3(-ARCH.x + R - R * Math.cos(a), ARCH.y - R + R * Math.sin(a), LAMPS.z)); }
    const left = pts.slice(); for (let i = left.length - 1; i >= 0; i--) pts.push(new Vector3(-left[i].x, left[i].y, left[i].z));
    const seg = 24, pos = [], nor = [], uvs = [], idx = []; let run = 0;
    pts.forEach((p, i) => {
      const t = new Vector3().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(), b = new Vector3(t.y, -t.x, 0); if (i) run += p.distanceTo(pts[i - 1]);
      for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = [b.x * c, b.y * c, s]; pos.push(p.x + n[0] * ARCH.r, p.y + n[1] * ARCH.r, p.z + n[2] * ARCH.r); nor.push(...n); uvs.push(run, k / seg * Math.PI * 2 * ARCH.r); if (i < pts.length - 1 && k < seg) { const q = i * (seg + 1) + k; idx.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); } }
    });
    const a = new BufferGeometry(); a.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); a.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); a.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2)); a.setIndex(idx);
    metal.push(a);
    const fl = loft(rounded([[0, 0], [0, 0.09, 0.03], [0.42, 0.09, 0.05], [0.44, 0.34, 0.02], [0.7, 0.34]]), { ...outline(1.42, 1.42, 0.70999, 10), r: 0.71 });
    for (const s of [-1, 1]) {
      metal.push(at(fl, s * ARCH.x, foot, LAMPS.z));
      for (let k = 0; k < 4; k++) { const q = (k + 0.5) * Math.PI / 2, sx = s * ARCH.x + Math.cos(q) * 0.5, sz = LAMPS.z + Math.sin(q) * 0.5; metal.push(at(new CylinderGeometry(0.058, 0.064, 0.02, 20), sx, foot + 0.098, sz)); dark.push(at(new CylinderGeometry(0.03, 0.03, 0.004, 6), sx, foot + 0.1095, sz)); }
    }
  }

  const V = eyeDir(), N = normalize(normalWorldGeometry);
  const black = outside(new MeshPhysicalNodeMaterial({ roughness: 0.6 }), 'black'); black.side = DoubleSide; black.colorNode = vec3(0.012); black.emissiveNode = softBoxes(reflect(V, N)).mul(0.012);

  // The reflector mirrors the arc tube: follow the reflected ray and see how close it passes.
  const lp = attribute('lp', 'vec4'), f = uv().sub(0.5);
  const mirror = outside(new MeshBasicNodeMaterial(), 'reflector'); mirror.side = DoubleSide;
  mirror.colorNode = Fn(() => {
    const n = N.mul(select(dot(N, V).greaterThan(0), -1, 1)).toVar(); n.assign(normalize(n.add(vec3(f.x, f.y.sub(f.x).mul(0.5), f.y).mul(0.62))));
    const r = reflect(V, n).toVar(), q = vec2(lp.y.sub(0.27), lp.z).toVar(), rv = r.yz.toVar(), l2 = max(dot(rv, rv), 1e-3);
    const s = dot(q, rv).negate().div(l2).max(0), miss = length(q.add(rv.mul(s))), ex = lp.x.add(r.x.mul(s)).abs();
    const hot = float(1).div(miss.mul(miss).mul(95).add(1)).pow(1.6).mul(smoothstep(1.35, 0.7, ex));
    const near = float(1).div(dot(q, q).mul(5).add(1)).mul(smoothstep(2.4, 0.6, lp.x.abs()));
    const seam = smoothstep(0.5, 0.45, max(f.x.abs(), f.y.abs())).mul(0.38).add(0.62);
    const deep = smoothstep(0.05, 0.2, lp.y).mul(0.5).add(0.5);
    return U.keyColor.mul(lp.w).mul(mix(vec3(1, 0.84, 0.62), vec3(1), hot)).mul(hot.mul(0.85).add(near.mul(0.07)).add(0.012)).mul(seam).mul(deep);
  })();
  const arcM = outside(new MeshBasicNodeMaterial(), 'arc');
  arcM.colorNode = U.keyColor.mul(lp.w).mul(dot(N, V).abs().pow(0.6).mul(1.6).add(0.5)).mul(smoothstep(1, 0.8, lp.x.abs()).mul(0.7).add(0.3));

  // Wires keep at least a pixel of width and lose light instead.
  const wm = outside(new MeshPhysicalNodeMaterial(), 'wire');
  const px = length(cameraPosition.sub(positionWorld)).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).mul(1.1), real = 0.013, wide = max(px, real);
  wm.positionNode = vec3(positionLocal.x.sub(attribute('axis', 'vec2').x).mul(wide).add(attribute('axis', 'vec2').x), positionLocal.y, positionLocal.z.sub(attribute('axis', 'vec2').y).mul(wide).add(attribute('axis', 'vec2').y));
  wires.forEach((c) => { c.computeBoundingBox(); const b = c.boundingBox, n = c.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) a.set([(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2], i * 2); c.setAttribute('axis', new BufferAttribute(a, 2)); });
  const thin = float(real).div(wide);
  wm.metalnessNode = float(1); wm.roughnessNode = float(0.3); wm.colorNode = vec3(0.55).mul(thin); wm.emissiveNode = softBoxes(reflect(V, N)).add(U.skyColor.mul(0.12)).mul(0.5).mul(thin);

  // Clear cover glass, drawn with the panes of the tank.
  const cover = new NodeMaterial(); Object.assign(cover, { name: 'studio glass', side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor });
  cover.fragmentNode = Fn(() => {
    path.mode.greaterThan(0.5).or(outsideMask().not()).discard();
    const c = V.y.abs(), F = float(1).sub(c).pow(5).mul(0.92).add(0.08);
    return vec4(softBoxes(vec3(V.x, V.y.negate(), V.z)).mul(F).mul(0.5), float(1).sub(F.mul(0.8)));
  })();

  const put = (list, m, layer = LAYER.DEFAULT) => { const e = new Mesh(mergeGeometries(list), m); e.layers.set(layer); e.receiveShadow = false; e.name = m.name; g.add(e); return e; };
  put([merge(metal)], steel).receiveShadow = true; put([merge(dark)], black); put(bowl, mirror); put(tube, arcM); put(wires, wm); put([merge(glass)], cover, LAYER.SURFACE).renderOrder = 0;
  return g;
}

// ---- Linen: a sheet laid over the table and left to settle ----
function drape() {
  const top = TABLE_Y + 0.035, bx = TABLE.x + 0.035, bz = TABLE.z + 0.035, R = 0.08, LX = CLOTH.x1 - CLOTH.x0, LZ = CLOTH.z1 - CLOTH.z0;
  const held = (x, z) => Math.abs(x) < BOARD.x - 0.1 && Math.abs(z) < BOARD.z - 0.1;
  let nx = 0, nz = 0, P = null;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const refine = (mx, mz) => {
    const Q = new Float32Array((mx + 1) * (mz + 1) * 3), c = (v, n) => Math.max(0, Math.min(n, v)), row = [0, 0, 0, 0];
    for (let j = 0; j <= mz; j++) for (let i = 0; i <= mx; i++) {
      const u = i / mx * nx, v = j / mz * nz, a = Math.min(nx - 1, Math.floor(u)), b = Math.min(nz - 1, Math.floor(v));
      for (let k = 0; k < 3; k++) {
        for (let q = -1; q < 3; q++) { const o = c(b + q, nz) * (nx + 1), g = (e) => P[(o + c(a + e, nx)) * 3 + k]; row[q + 1] = cr(g(-1), g(0), g(1), g(2), u - a); }
        Q[(j * (mx + 1) + i) * 3 + k] = cr(...row, v - b);
      }
    }
    return Q;
  };
  const collide = (grip = () => {}) => {
    for (let q = 0; q < P.length; q += 3) {
      const x = P[q], y = P[q + 1], z = P[q + 2], qx = Math.abs(x) - bx + R, qz = Math.abs(z) - bz + R, qy = y - top + R;
      if (qx > R || qz > R || qy > R || y < top - TABLE.t - 0.2) continue;
      const ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0), l = Math.hypot(ax, ay, az); if (l >= R) continue;
      if (l > 1e-5) { const m = R / l - 1; P[q] += Math.sign(x) * ax * m; P[q + 1] += ay * m; P[q + 2] += Math.sign(z) * az * m; } else if (qy > Math.max(qx, qz)) P[q + 1] = top; else if (qx > qz) P[q] = Math.sign(x) * bx; else P[q + 2] = Math.sign(z) * bz;
      grip(q);
    }
  };
  const settle = (hgt, steps, iters, damp) => {
    const W = nx + 1, n = W * (nz + 1), O = Float32Array.from(P), hx = LX / nx, hz = LZ / nz, free = new Uint8Array(n), C = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) free[j * W + i] = held(CLOTH.x0 + i * hx, CLOTH.z0 + j * hz) ? 0 : 1;
    // Washed linen is never quite flat: the hanging parts are a little longer than the edge they hang from.
    const full = (i, j, u) => { const x = CLOTH.x0 + i * hx, z = CLOTH.z0 + j * hz, o = Math.max(u ? z - bz : -bx - x, 0); return 1 + 0.066 * Math.min(1, o / 2.6) * (0.75 + 0.5 * fbm3(x * 0.21, z * 0.21, 4, 2)); };
    const add = (i, j, a, b, k) => { if (a < 0 || a > nx || b > nz) return; const p = j * W + i, q = b * W + a; if (free[p] || free[q]) C.push(p * 3, q * 3, Math.hypot((a - i) * hx, (b - j) * hz) * (b === j ? full(i, j, 1) : a === i ? full(i, j, 0) : (full(i, j, 0) + full(i, j, 1)) / 2), k); };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { add(i, j, i + 1, j, 0.5); add(i, j, i, j + 1, 0.5); add(i, j, i + 1, j + 1, 0.12); add(i, j, i - 1, j + 1, 0.12); add(i, j, i + 2, j, 0.05 * hgt); add(i, j, i, j + 2, 0.05 * hgt); }
    const c = Float32Array.from(C), g = 0.0016 * hgt * hgt * 4;
    for (let s = 0; s < steps; s++) {
      for (let a = 0; a < n; a++) if (free[a]) for (let k = 0, q = a * 3; k < 3; k++, q++) { const v = (P[q] - O[q]) * damp; O[q] = P[q]; P[q] += v - (k === 1 ? g : 0); }
      for (let t = 0; t < iters; t++) {
        for (let q = 0; q < c.length; q += 4) {
          const a = c[q], b = c[q + 1], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
          const fa = free[a / 3], fb = free[b / 3], e = (l - c[q + 2]) / l * c[q + 3] * (fa && fb ? 1 : 2);
          if (fa) { P[a] += x * e; P[a + 1] += y * e; P[a + 2] += z * e; } if (fb) { P[b] -= x * e; P[b + 1] -= y * e; P[b + 2] -= z * e; }
        }
        collide((q) => { for (const k of [0, 2]) P[q + k] += (O[q + k] - P[q + k]) * 0.5; }); // cloth on wood hardly slides
      }
    }
  };
  const size = (h) => [Math.round(LX / h), Math.round(LZ / h)];
  [nx, nz] = size(0.34); P = new Float32Array((nx + 1) * (nz + 1) * 3);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = CLOTH.x0 + LX * i / nx, z = CLOTH.z0 + LZ * j / nz, a = Math.max(0, -bx - x), b = Math.max(0, z - bz), l = Math.hypot(a, b), wob = fbm3(x * 0.35, z * 0.35, 9, 3) * 0.35 * Math.min(1, l);
    P.set([Math.max(x, -bx) - a * 0.32 - (a ? wob : 0), top - l * 0.92, Math.min(z, bz) + b * 0.32 + (b ? wob : 0)], (j * (nx + 1) + i) * 3);
  }
  settle(1, 220, 5, 0.97);
  let [mx, mz] = size(0.19); P = refine(mx, mz); nx = mx; nz = mz; settle(0.6, 50, 5, 0.93);
  [mx, mz] = size(0.12); P = refine(mx, mz); nx = mx; nz = mz;

  // Rest coordinates, normals and thread direction; quads the board hides are left out.
  const W = nx + 1, n = W * (nz + 1), nor = new Float32Array(n * 3), tan = new Float32Array(n * 3), rest = new Float32Array(n * 2), idx = [], E = new Vector3(), F = new Vector3();
  const at = (i, j, v) => v.fromArray(P, (Math.min(nz, Math.max(0, j)) * W + Math.min(nx, Math.max(0, i))) * 3), t = new Vector3();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j * W + i, x = LX * i / nx, z = LZ * j / nz; rest.set([x, z], k * 2);
    at(i + 1, j, E).sub(at(i - 1, j, t)).normalize(); at(i, j + 1, F).sub(at(i, j - 1, t)); E.toArray(tan, k * 3); F.cross(E).normalize().toArray(nor, k * 3);
    if (i < nx && j < nz) { const cx = CLOTH.x0 + x, cz = CLOTH.z0 + z; if (!(Math.abs(cx + 0.05) < BOARD.x - 0.3 && Math.abs(cz + 0.05) < BOARD.z - 0.3)) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
  }
  // Soft crumples, stronger where the cloth lies loose.
  for (let k = 0; k < n; k++) { const u = rest[k * 2], v = rest[k * 2 + 1], x = CLOTH.x0 + u, z = CLOTH.z0 + v, loose = Math.min(1, Math.max(0, Math.max(Math.abs(x) - BOARD.x, Math.abs(z) - BOARD.z) / 0.8)), c = Math.max(0, fbm3(u * 0.7, v * 0.7, 2, 3) + 0.1) * (P[k * 3 + 1] > top - 0.1 ? 0.075 : 0.02) * loose; for (let q = 0; q < 3; q++) P[k * 3 + q] += nor[k * 3 + q] * c; }
  collide();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = (j * W + i) * 3; at(i + 1, j, E).sub(at(i - 1, j, t)).normalize(); at(i, j + 1, F).sub(at(i, j - 1, t)); E.toArray(tan, k); F.cross(E).normalize().toArray(nor, k); }

  // A rolled hem gives the edge its thickness.
  const pos = Array.from(P), nn = Array.from(nor), tt = Array.from(tan), rr = Array.from(rest), rim = [];
  for (let i = 0; i <= nx; i++) rim.push([i, nz, 0, 1]); for (let j = nz; j >= 0; j--) rim.push([nx, j, 1, 0]); for (let i = nx; i >= 0; i--) rim.push([i, 0, 0, -1]); for (let j = 0; j <= nz; j++) rim.push([0, j, -1, 0]);
  const S = 6; let base = pos.length / 3;
  rim.forEach(([i, j, ou, ov], q) => {
    const k = (j * W + i) * 3, N = new Vector3().fromArray(nor, k), T = new Vector3().fromArray(tan, k), B = new Vector3().crossVectors(T, N), o = T.clone().multiplyScalar(ou).addScaledVector(B, ov);
    for (let s = 0; s <= S; s++) { const a = s / S * Math.PI * 2, c = Math.cos(a), e = Math.sin(a), m = o.clone().multiplyScalar(c).addScaledVector(N, e); pos.push(P[k] + m.x * 0.022, P[k + 1] + m.y * 0.022, P[k + 2] + m.z * 0.022); nn.push(m.x, m.y, m.z); tt.push(T.x, T.y, T.z); rr.push(rest[k / 3 * 2] + ou * e * 0.02, rest[k / 3 * 2 + 1] + ov * e * 0.02); if (q < rim.length - 1 && s < S) { const b = base + q * (S + 1) + s; idx.push(b, b + S + 1, b + 1, b + 1, b + S + 1, b + S + 2); } }
  });
  const g = new BufferGeometry(), set = (k, a, c) => g.setAttribute(k, new BufferAttribute(new Float32Array(a), c));
  set('position', pos, 3); set('normal', nn, 3); set('along', tt, 3); set('rest', rr, 2); g.setIndex(idx);
  return { g, LX, LZ };
}

function linenMaterial(tex, LX, LZ) {
  const m = outside(new ClothMaterial(), 'linen'); m.side = DoubleSide;
  const q = attribute('rest', 'vec2'), p = positionWorld, V = eyeDir();
  const w = texture(tex.linen, q.div(0.56)).toVar(), s = texture(tex.slub, q.div(4.7)).toVar(), s2 = texture(tex.slub, q.yx.div(11.3).add(0.37)).toVar();
  const side = dot(normalWorldGeometry, V).lessThan(0).select(1, -1);
  const N0 = normalize(normalWorldGeometry).mul(side), T = normalize(attribute('along', 'vec3')), B = normalize(cross(T, N0)).mul(side);
  // Pressed folds from the cupboard, a hem with stitches.
  const press = (c, at) => { const x = c.sub(at); return x.div(0.05).clamp(-1, 1).mul(exp(x.abs().mul(-3.2))); };
  const edge = min(min(q.x, float(LX).sub(q.x)), min(q.y, float(LZ).sub(q.y))), fold = smoothstep(0.31, 0.285, edge).toVar();
  const alongX = min(q.y, float(LZ).sub(q.y)).lessThan(min(q.x, float(LX).sub(q.x))), run = select(alongX, q.x, q.y).mul(9);
  const line = smoothstep(0.018, 0.006, edge.sub(0.255).abs()), stitch = line.mul(smoothstep(0.42, 0.34, fract(run).sub(0.5).abs())).mul(smoothstep(0.06, 0.02, fwidth(edge)));
  const pucker = line.add(smoothstep(0.14, 0.0, edge.sub(0.255).abs()).mul(sin(run.mul(Math.PI * 2)).mul(0.5).add(0.5)).mul(0.6)).mul(smoothstep(0.12, 0.04, fwidth(run)));
  const lift = smoothstep(0.02, 0, edge.sub(0.3).abs()).mul(0.5).mul(smoothstep(0.04, 0.01, fwidth(edge)));
  const tilt = w.xy.sub(0.5).mul(0.95).add(s.xy.sub(0.5).mul(0.10)).add(vec2(press(q.x, 7.6).add(press(q.x, 14.7)).add(press(q.x, 21.9)), press(q.y, 4.1).add(press(q.y, 12.6))).mul(0.17)).add(pucker.mul(0.10)).add(lift.mul(0.3));
  const n = normalize(N0.add(T.mul(tilt.x)).add(B.mul(tilt.y))).toVar();
  m.normalNode = toView(n);
  const yarn = s.x.add(s.y).mul(0.5), broad = s2.z;
  const base = mix(vec3(0.122, 0.106, 0.086), vec3(0.216, 0.194, 0.162), yarn.sub(0.5).mul(1.1).add(broad.sub(0.5).mul(0.25)).add(0.5).clamp(0, 1));
  const c = base.mul(w.z.mul(0.9).add(0.42)).mul(w.w.sub(0.5).mul(0.3).add(1)).mul(mix(1, 0.9, fold)).mul(stitch.mul(0.35).add(1)).toVar();
  const d = max(abs(p.xz).sub(vec2(BOARD.x, BOARD.z)), 0), touch = float(1).sub(exp(length(d).mul(-3.2)).mul(0.62)).mul(smoothstep(-0.02, 0.06, length(d)).mul(0.5).add(0.5));
  m.colorNode = c; m.roughnessNode = float(0.92); m.specularIntensityNode = float(0.35);
  m.thin = vec3(0.036, 0.030, 0.021).mul(w.z.mul(0.7).add(0.6)).mul(mix(1, 0.35, fold));
  m.aoNode = touch;
  const fill = U.skyColor.mul(vec3(1, 0.96, 0.9)).mul(n.y.mul(0.5).add(0.5).mul(0.10).add(0.018).add(max(dot(n, normalize(vec3(-0.5, 0.2, 0.8))), 0).mul(0.05)));
  m.emissiveNode = c.mul(tankSpill(p, n).add(fill)).mul(touch);
  return m;
}

// ---- Table ----
function woodMaterial(tex) {
  const m = outside(new MeshPhysicalNodeMaterial(), 'wood'), a = attribute('grain', 'vec4'), V = eyeDir(), n = normalize(normalWorldGeometry), p = positionWorld;
  const big = sin(a.x.mul(0.23).add(sin(a.z.mul(0.55).add(a.x.mul(0.11))).mul(1.3))).mul(0.16).add(sin(a.x.mul(0.61).add(a.z.mul(0.9))).mul(0.06)).toVar(), mid = texture(tex.brush, vec2(a.x.mul(0.11).add(0.3), a.z.mul(0.2))).z.sub(0.5).toVar();
  const depth = float(1.35).add(a.x.mul(0.17).abs()).add(big.mul(2.2)).add(a.y);
  const ring0 = depth.mul(depth).add(a.z.mul(a.z).mul(1.1)).sqrt().mul(7.5).add(mid.mul(0.7)).toVar(), ring = ring0.add(sin(ring0.mul(1.7)).mul(0.15)).add(sin(ring0.mul(0.53).add(1)).mul(0.5)).toVar(), wr = fwidth(ring).toVar(), f = fract(ring), year = hash1(vec2(floor(ring), 5));
  const late = mix(float(0.36), smoothstep(0.1, 0.9, f).pow(1.7).mul(smoothstep(1, float(0.94).sub(wr.min(0.4)), f)).mul(year.mul(0.4).add(0.72)), smoothstep(0.9, 0.3, wr));
  const end = smoothstep(0.75, 0.95, a.w), t = texture(tex.wood, vec2(a.x.div(3.6), a.z.add(a.y).div(1.15)));
  const e = texture(tex.wood, a.yz.div(0.9)).w, pore = mix(t.x.mul(late.mul(-0.5).add(1)), e, end), fibre = mix(t.y, 0.5, end);
  const tone = late.mul(0.62).add(fibre.sub(0.5).mul(0.55)).add(big.mul(0.9)).add(0.12).clamp(0, 1);
  const c = mix(vec3(0.036, 0.0212, 0.0135), vec3(0.0080, 0.0049, 0.0037), tone).mul(pore.mul(-0.55).add(1)).mul(mix(1, 0.62, end)).toVar();
  m.colorNode = c; m.specularIntensityNode = float(0.5); m.roughnessNode = fibre.mul(0.14).add(pore.mul(0.22)).add(0.33).add(end.mul(0.15)); m.metalnessNode = float(0);
  // Nothing of the corner under the cloth can be seen; leaving it out keeps it from poking through the weave.
  m.maskNode = outsideMask().and(p.x.lessThan(-TABLE.x + 0.9).and(p.z.greaterThan(TABLE.z - 0.9)).and(p.y.greaterThan(TABLE_Y - TABLE.t - 0.01)).not());
  // Oiled wood mirrors the bright tank when the eye is low.
  const r = reflect(V, n), F = float(1).sub(dot(n, V).abs()).pow(5).mul(0.6).add(0.04);
  const hitZ = p.z.abs().sub(HALF.z).max(0.02).div(max(r.z.mul(p.z.sign()).negate(), 0.02)), hx = p.x.add(r.x.mul(hitZ)).abs(), hy = p.y.add(r.y.mul(hitZ));
  const seen = smoothstep(HALF.x + 0.8, HALF.x - 1.2, hx).mul(smoothstep(-0.2, 0.8, hy)).mul(smoothstep(WATER_Y + 1, WATER_Y - 1, hy)).mul(step(HALF.z, p.z.abs())).mul(step(0.5, n.y));
  const d = length(max(abs(p.xz).sub(vec2(BOARD.x, BOARD.z)), 0)), touch = float(1).sub(exp(d.mul(-3)).mul(0.6).mul(step(TABLE_Y - 0.05, p.y)));
  // Under the top it is dark; a little light comes back from the floor.
  const low = smoothstep(TABLE_Y - 0.2, TABLE_Y - 1.4, p.y), open = mix(float(1), smoothstep(-1.6, 1.5, max(abs(p.x).sub(TABLE.x), abs(p.z).sub(TABLE.z)).add(p.y.add(3).abs().mul(0.12))).mul(0.55).add(0.25), low);
  m.aoNode = touch.mul(open);
  const fill = U.skyColor.mul(n.y.mul(0.5).add(0.5).mul(0.10).add(0.02).add(max(dot(n, normalize(vec3(-0.5, 0.2, 0.8))), 0).mul(0.10)));
  m.emissiveNode = c.mul(tankSpill(p, n).mul(step(TABLE_Y - 0.6, p.y)).add(fill)).add(softBoxes(r).mul(F).mul(0.35)).add(U.skyColor.mul(vec3(0.05, 0.085, 0.06)).mul(seen).mul(F)).mul(touch).mul(open);
  return m;
}

function buildTable(world, tex, steel) {
  const g = new Group(), parts = [], top = TABLE_Y, H = top - TABLE.t - FLOOR_Y;
  let seed = 0;
  /** A squared timber. axis: which way the grain runs. gz: overrides the coordinate across the grain (for matched planks). */
  const beam = (w, h, d, x, y, z, axis = 0, r = 0.045, gz = null) => {
    const b = new RoundedBoxGeometry(w, h, d, 2, r), P = b.attributes.position, N = b.attributes.normal, a = new Float32Array(P.count * 4), s = ++seed;
    for (let i = 0; i < P.count; i++) {
      const v = [P.getX(i), P.getY(i), P.getZ(i)], k = [v[axis], v[axis === 1 ? 0 : 1], v[axis === 2 ? 0 : 2]];
      a.set([k[0] + (gz ? 0 : s * 7.3), k[1] + (gz ? 0 : (s * 0.37) % 1), gz ? gz(v[2]) : k[2] + ((s * 0.61) % 1) * 1.4 - 0.7, Math.abs([N.getX(i), N.getY(i), N.getZ(i)][axis])], i * 4);
    }
    b.setAttribute('grain', new BufferAttribute(a, 4)); b.deleteAttribute('uv'); parts.push(b.translate(x, y, z)); return b;
  };
  // Two wide boards opened like a book along the middle.
  const half = TABLE.z;
  for (const s of [-1, 1]) beam(TABLE.x * 2, TABLE.t, half - 0.004, 0, top - TABLE.t / 2, s * half / 2, 0, TABLE.r, (z) => Math.abs(z + s * half / 2) - 2.9);
  // Trestles: foot, two posts, rail, head, and one long stretcher held by wedges.
  const X = 11.6, zp = 3.7, footH = 0.72, headH = 0.8, railY = FLOOR_Y + 2.5;
  for (const s of [-1, 1]) {
    beam(0.96, footH, 11.4, s * X, FLOOR_Y + footH / 2 + 0.12, 0, 2, 0.09);
    for (const z of [-5.2, 5.2]) beam(0.9, 0.16, 0.9, s * X, FLOOR_Y + 0.08, z, 2, 0.03);
    beam(0.9, headH, 11.8, s * X, top - TABLE.t - headH / 2, 0, 2, 0.09);
    for (const z of [-zp, zp]) {
      beam(0.74, H - footH - headH + 0.3, 0.98, s * X, (top - TABLE.t - headH + FLOOR_Y + footH) / 2, z, 1, 0.05);
      beam(1.06, 0.34, 0.5, s * X, FLOOR_Y + footH / 2 + 0.16, z, 0, 0.02); // tenon through the foot
    }
    beam(0.56, 1.05, zp * 2 + 2.1, s * X, railY, 0, 2, 0.05);
    for (const z of [-zp - 0.74, zp + 0.74]) beam(0.98, 0.2, 0.2, s * X, railY, z, 0, 0.03); // pegs
    beam(0.26, 1.5, 0.3, s * (X + 0.62), railY + 0.05, 0, 1, 0.03); // wedge
  }
  beam(X * 2 + 2.9, 0.86, 0.5, 0, railY, 0, 0, 0.05);
  const table = new Mesh(mergeGeometries(parts), woodMaterial(tex));

  // One tool left lying at the bare end: long planting tweezers.
  {
    const pos = [], idx = [], n = 48, L = 3.1;
    for (const s of [-1, 1]) for (let i = 0; i <= n; i++) {
      const t = i / n, h = 0.052 * (1 - t) ** 0.6 + 0.012, z = s * (0.012 + 0.105 * Math.sin(Math.PI * Math.min(1, t * 1.02) ** 0.8) ** 1.1), k = pos.length / 3;
      for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 0]]) pos.push((t - 0.5) * L, 0.004 + b * h * 2, z + s * (a - 0.5) * 0.022);
      if (i < n) for (let q = 0; q < 4; q++) { const u = k + q, v = k + (q + 1) % 4; idx.push(u, v, u + 4, v, v + 4, u + 4); } else idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      if (!i) idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
    let t = new BufferGeometry(); t.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); t.setIndex(idx); t = t.toNonIndexed(); t.computeVertexNormals();
    t.setAttribute('uv', new BufferAttribute(new Float32Array(t.attributes.position.count * 2).map((_, i) => t.attributes.position.array[(i >> 1) * 3 + (i & 1)]), 2));
    const m = new Mesh(t.rotateY(0.16).translate(13.55, top, 5.35), steel); m.name = 'studio tweezers'; m.castShadow = true; m.receiveShadow = true; m.layers.set(LAYER.DEFAULT); m.layers.enable(LAYER.SHADOW); g.add(m);
  }

  const { g: cg, LX, LZ } = drape();
  const cloth = new Mesh(cg, linenMaterial(tex, LX, LZ));

  // The floor: dark, slightly polished, gone after a few steps. The pool of light is modelled, not lit: lamps this size
  // blur the shade under the table far more than a shadow map can, and the scene lights carry the ripples of the tank.
  const fm = outside(new MeshBasicNodeMaterial(), 'floor'), p = positionWorld, rad = length(p.xz.div(vec2(1.25, 1)));
  const cloud = texture(tex.brush, p.xz.mul(0.037)).y, fine = texture(tex.brush, p.xz.mul(0.21)).z;
  const under = max(abs(p.x).sub(TABLE.x), abs(p.z).sub(TABLE.z)), legs = exp(length(max(abs(vec2(abs(p.x).sub(X), p.z)).sub(vec2(0.45, 5.6)), 0)).mul(-2.2));
  const shade = smoothstep(-5, 6, under).mul(0.88).add(0.12).mul(float(1).sub(legs.mul(0.7))), fade = smoothstep(31, 7, rad).pow(1.6);
  const V = eyeDir(), pool = exp(rad.mul(rad).mul(-0.0042)), F = float(1).sub(V.y.abs()).pow(5).mul(0.5).add(0.03);
  // What the polish shows of the lit cloth and tank above, smeared downwards as a rough floor does.
  const back = p.z.abs().sub(TABLE.z).max(0).div(V.z.abs().max(0.05)), up = back.mul(V.y.abs()).add(FLOOR_Y), rx = p.x.add(V.x.mul(back)).abs();
  const sheen = smoothstep(TABLE.x + 4, TABLE.x - 5, rx).mul(smoothstep(-5, 0, up)).mul(smoothstep(12, 3, up)).mul(step(0, p.z.mul(V.z.negate()))).mul(F);
  fm.colorNode = vec3(0.026, 0.025, 0.024).mul(cloud.mul(0.8).add(fine.mul(0.5)).add(0.35)).mul(U.skyColor.mul(0.28).add(U.keyColor.mul(pool).mul(0.26)).add(U.winColor.mul(0.02))).mul(shade)
    .add(U.skyColor.mul(vec3(0.16, 0.16, 0.13)).add(U.keyColor.mul(0.005)).mul(sheen).mul(cloud.mul(0.8).add(0.6))).mul(fade).add(voidGlow().mul(fade.oneMinus()));
  const floorM = new Mesh(new CircleGeometry(42, 64).rotateX(-Math.PI / 2), fm); floorM.position.y = FLOOR_Y;

  for (const m of [table, cloth, floorM]) { m.layers.set(LAYER.DEFAULT); m.receiveShadow = true; m.name = m.material.name; g.add(m); }
  for (const m of [table, cloth]) { m.castShadow = true; m.layers.enable(LAYER.SHADOW); }
  return g;
}

// ---- What the glass stands on, with or without a table ----
function buildBase() {
  const always = new Group(), plinth = new Group(), n = normalize(normalWorldGeometry), p = positionWorld, V = eyeDir();
  const board = outside(new MeshPhysicalNodeMaterial(), 'board'); board.colorNode = vec3(0.009, 0.0095, 0.0095); board.roughnessNode = float(0.42); board.specularIntensityNode = float(0.45);
  board.emissiveNode = vec3(0.012).mul(tankSpill(p, n)).add(softBoxes(reflect(V, n)).mul(float(1).sub(dot(n, V).abs()).pow(5).mul(0.5).add(0.03)).mul(0.4));
  const y0 = TABLE_Y + 0.04, y1 = -0.21;
  const add = (g, geo, m, y, cast = false) => { const e = new Mesh(geo, m); e.position.y = y; e.layers.set(LAYER.DEFAULT); e.receiveShadow = true; if (cast) { e.castShadow = true; e.layers.enable(LAYER.SHADOW); } e.name = m.name; g.add(e); };
  add(always, new RoundedBoxGeometry(BOARD.x * 2, y1 - y0, BOARD.z * 2, 3, 0.03), board, (y0 + y1) / 2);
  const mat = outside(new MeshPhysicalNodeMaterial({ roughness: 1 }), 'mat'); mat.colorNode = vec3(0.006); mat.specularIntensityNode = float(0.1);
  add(always, new RoundedBoxGeometry(TANK.w + 0.34, 0.05, TANK.d + 0.34, 2, 0.02), mat, y1 + 0.025);
  // The bottom pane: its polished edge carries green light sideways.
  const pane = outside(new MeshPhysicalNodeMaterial({ roughness: 0.12 }), 'bottom pane'); pane.colorNode = vec3(0.004, 0.014, 0.011);
  pane.emissiveNode = vec3(0.035, 0.085, 0.068).mul(U.skyColor.add(U.keyColor.mul(0.05))).mul(smoothstep(-0.05, -0.012, p.y).mul(0.10).add(smoothstep(-0.11, -0.155, p.y).mul(0.05)).add(0.012));
  add(always, new RoundedBoxGeometry(TANK.w + 0.3, 0.15, TANK.d + 0.3, 2, 0.015), pane, -0.083);
  add(plinth, new RoundedBoxGeometry(31, 0.4, 11, 3, 0.04), board, TABLE_Y - 0.17);
  return { always, plinth };
}

export function buildStudio(world) {
  const tex = bakeDetail(world.renderer), steel = steelMaterial(tex), { always, plinth } = buildBase(), table = buildTable(world, tex, steel), fixture = buildFixture(world, tex, steel);
  world.scene.add(always, plinth, table, fixture);
  world.studio = { set(part, on) { if (part === 'table') { table.visible = on; plinth.visible = !on; } else if (part === 'fixture') fixture.visible = on; } };
  world.studio.set('table', true);
}
