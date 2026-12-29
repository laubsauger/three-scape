// Small CPU mesh helpers and shader helpers shared by rocks, wood and substrate.
import { BufferGeometry, BufferAttribute, Mesh, Vector3 } from 'three/webgpu';
import { If, Loop, Break, Fn, int, uniform, max, mix, dot, vec2, vec3, vec4, float, uv, texture, varying, positionWorld, cameraPosition, select, abs, pow, normalize, smoothstep, floor, fract, min, length } from 'three/tsl';
import { MeshoptSimplifier } from 'meshoptimizer';
import { tnoise, hash1, hash2 } from '../core/noise.js';
import { bake } from '../core/bake.js';
import { WATER_Y } from '../config.js';
import { path, mirrorPoint, interfacePoint } from '../core/optics.js';

await MeshoptSimplifier.ready;

export const hash = (a, b = 0, c = 0) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function vertexNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
/** Height of each vertex over its blurred neighbourhood: positive on ridges, negative in recesses. World units. */
export function relief(pos, nrm, idx, iterations) {
  const nv = pos.length / 3, w = new Float32Array(nv);
  let a = Float32Array.from(pos), b = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i++) w[idx[i]] += 2;
  for (let it = 0; it < iterations; it++) {
    b.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const p = idx[i] * 3, q = idx[i + 1] * 3, r = idx[i + 2] * 3;
      for (let k = 0; k < 3; k++) { const s = a[p + k] + a[q + k] + a[r + k]; b[p + k] += s - a[p + k]; b[q + k] += s - a[q + k]; b[r + k] += s - a[r + k]; }
    }
    for (let i = 0; i < nv; i++) { const m = w[i] ? 1 / w[i] : 0; b[i * 3] *= m; b[i * 3 + 1] *= m; b[i * 3 + 2] *= m; }
    [a, b] = [b, a];
  }
  const c = new Float32Array(nv);
  for (let i = 0; i < nv; i++) { const k = i * 3; if (w[i]) c[i] = (pos[k] - a[k]) * nrm[k] + (pos[k + 1] - a[k + 1]) * nrm[k + 1] + (pos[k + 2] - a[k + 2]) * nrm[k + 2]; }
  return c;
}
/** How component c of a vec4 attribute grows across the surface, smooth from vertex to vertex: xyz per world unit. */
export function surfaceGradient(pos, idx, A, c) {
  const out = new Float32Array((pos.length / 3) * 4), w = new Float32Array(pos.length / 3), e = new Vector3(), f = new Vector3(), n = new Vector3(), g = new Vector3(), at = (v, i) => v.fromArray(pos, i * 3);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], d = idx[i + 2]; at(g, a); at(e, b).sub(g); at(f, d).sub(g); n.crossVectors(e, f);
    const l = n.lengthSq(); if (l < 1e-14) continue;
    const u = A[b * 4 + c] - A[a * 4 + c], v = A[d * 4 + c] - A[a * 4 + c], area = Math.sqrt(l);
    g.crossVectors(f, n).multiplyScalar(u).addScaledVector(e.cross(n), -v).divideScalar(l);
    for (const k of [a, b, d]) { out[k * 4] += g.x * area; out[k * 4 + 1] += g.y * area; out[k * 4 + 2] += g.z * area; w[k] += area; }
  }
  for (let i = 0; i < w.length; i++) if (w[i]) for (let k = 0; k < 3; k++) out[i * 4 + k] /= w[i];
  return out;
}
/** Drops triangles that show nothing. err: how far the surface may move, world units; bend: how much a turned normal counts. */
const thin = ({ pos, nrm, idx }, err, bend) => MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nrm, 3, [bend, bend, bend], null, 12, err / MeshoptSimplifier.getScale(pos, 3), ['Permissive'])[0];
/** Gives a part two drawn indices over the same vertices: `full` for close up, `short` for afar. size: its thickness. idx stays whole for scattering plants on.
 *  buried(x, y, z): matter no eye can reach; triangles wholly inside it are not drawn. */
export function levels(part, size, buried = () => false) {
  const { pos, nrm, idx } = part, under = new Uint8Array(pos.length / 3), seen = [];
  for (let i = 0; i < under.length; i++) under[i] = buried(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) ? 1 : 0;
  for (let i = 0; i < idx.length; i += 3) if (!(under[idx[i]] && under[idx[i + 1]] && under[idx[i + 2]])) seen.push(idx[i], idx[i + 1], idx[i + 2]);
  const open = { pos, nrm, idx: Uint32Array.from(seen) };
  part.full = thin(open, Math.min(0.009, size * 0.08), 0.05);
  part.short = thin(open, Math.min(0.036, size * 0.3), 0.02);
  return part;
}
export function geometry({ pos, nrm, idx, attrs = {} }) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nrm, 3));
  for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, new BufferAttribute(v, 4));
  g.setIndex(new BufferAttribute(idx, 1));
  return g;
}
/** Concatenates { pos, nrm, idx, attrs } parts into one geometry. */
export function mergeParts(parts) {
  let nv = 0, ni = 0, ns = 0;
  for (const p of parts) { nv += p.pos.length / 3; ni += (p.full ?? p.idx).length; ns += (p.short ?? p.idx).length; }
  const out = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), idx: new Uint32Array(ni), attrs: {} };
  for (const k of Object.keys(parts[0].attrs)) out.attrs[k] = new Float32Array(nv * 4);
  const short = new Uint32Array(ns);
  let v = 0, i = 0, j = 0;
  for (const p of parts) {
    out.pos.set(p.pos, v * 3); out.nrm.set(p.nrm, v * 3);
    for (const k of Object.keys(out.attrs)) out.attrs[k].set(p.attrs[k], v * 4);
    for (const q of p.full ?? p.idx) out.idx[i++] = q + v;
    for (const q of p.short ?? p.idx) short[j++] = q + v;
    v += p.pos.length / 3;
  }
  const g = geometry(out); g.userData.short = short; // core/cull.js draws it from afar
  return g;
}
/** Places a surface that crosses the waterline as up to three meshes over the same vertices, so that no optical path draws the half it cannot show. */
export function placeSplit(world, g, material, name, options) {
  const y = g.attributes.position, side = (i) => (y.getY(i) < WATER_Y - 0.02 ? 0 : y.getY(i) > WATER_Y + 0.02 ? 2 : 1);
  const cut = (ix) => { const o = [[], [], []]; for (let i = 0; i < ix.length; i += 3) { const a = side(ix[i]); o[a === side(ix[i + 1]) && a === side(ix[i + 2]) ? a : 1].push(ix[i], ix[i + 1], ix[i + 2]); } return o.map((l) => Uint32Array.from(l)); };
  const full = cut(g.index.array), short = g.userData.short && cut(g.userData.short);
  ['wet', 'both', 'dry'].forEach((where, k) => {
    if (!full[k].length) return;
    const h = new BufferGeometry(); for (const n in g.attributes) h.setAttribute(n, g.attributes[n]);
    h.setIndex(new BufferAttribute(full[k], 1)); if (short) h.userData.short = short[k];
    const m = new Mesh(h, material); m.name = `${name}-${where}`; world.place(m, where, options);
  });
}
/** A CPU-side mesh (never drawn) that plant builders scatter on; the drawn mesh is merged for speed. */
export const proxy = (part) => { const m = new Mesh(geometry({ pos: part.pos, nrm: part.nrm, idx: part.idx })); m.updateMatrixWorld(true); return m; };

// ---- shader side ----
/** Tiling fractal noise with separate cell counts per axis. */
export const fb = (p, per, oct = 4, gain = 0.5) => {
  let sum = float(0), a = 1, n = 0;
  for (let i = 0; i < oct; i++) { const m = 2 ** i; sum = sum.add(tnoise(p.mul(m), per.mul(m)).mul(a)); n += a; a *= gain; }
  return sum.div(n);
};
export const ridge = (x) => float(1).sub(abs(x.mul(2).sub(1)));
/** Tiling Worley, unrolled: x F1, y F2, z cell random. Call inside an Fn. */
export const cellular = (p, per) => {
  const i = floor(p).toVar(), f = fract(p).toVar(), r = vec3(9, 9, 0).toVar();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const o = vec2(x, y), c = i.add(o).add(per).mod(per).toVar(), d = length(o.add(hash2(c)).sub(f)).toVar();
    r.assign(select(d.lessThan(r.x), vec3(d, r.x, hash1(c.add(7.7))), vec3(r.x, min(r.y, d), r.z)));
  }
  return r;
};
/** Like cellular, but a relief of tilted facets: x height, y F2 - F1, z cell random. */
export const facets = (p, per) => {
  const i = floor(p).toVar(), f = fract(p).toVar(), r = vec4(9, 9, 0, 0).toVar();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const o = vec2(x, y), c = i.add(o).add(per).mod(per).toVar(), v = o.add(hash2(c)).sub(f).toVar(), d = length(v).toVar(), id = hash1(c.add(7.7)).toVar();
    const tilt = hash2(c.add(31.1)).sub(0.5), hh = v.x.mul(tilt.x).add(v.y.mul(tilt.y)).add(id.mul(0.45));
    r.assign(select(d.lessThan(r.x), vec4(d, r.x, hh, id), vec4(r.x, min(r.y, d), r.zw)));
  }
  return vec3(r.z, r.y.sub(r.x), r.w);
};
/** Bakes height (h, extra) then packs: r height, g dh/du, b dh/dv, a extra. `slope` scales the derivative range. */
export function bakeRelief(renderer, size, node, slope, name) {
  const h = texture(bake(renderer, size, node, { half: true, name: `${name}-h` }));
  const e = 1 / size;
  const at = (x, y) => h.sample(uv().add(vec2(x * e, y * e))).level(0).x;
  const c = h.sample(uv()).level(0);
  const out = bake(renderer, size, vec4(c.x, at(1, 0).sub(at(-1, 0)).mul(slope).add(0.5), at(0, 1).sub(at(0, -1)).mul(slope).add(0.5), c.y), { name });
  h.value.renderTarget?.dispose(); // the raw height is no longer needed
  return out;
}
// Where the eye seems to be for this optical path, folded back through a mirroring wall: the true incoming ray for parallax.
const unfolded = mirrorPoint(positionWorld);
export const eyePoint = varying(mirrorPoint(select(path.mode.greaterThan(0.5), interfacePoint(unfolded, cameraPosition), cameraPosition)), 'vEyePoint');
export const toEye = normalize(eyePoint.sub(positionWorld));

/** Triplanar lookup in space q with normal nq. Returns { h, extra, n } with n the bump gradient in q space. */
export function triplanar(tex, q, nq, scale) {
  const w0 = pow(abs(nq), vec3(5)).toVar(), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar();
  const t = texture(tex);
  const X = t.sample(q.zy.mul(scale)).toVar(), Y = t.sample(q.xz.mul(scale).add(0.37)).toVar(), Z = t.sample(q.xy.mul(scale).add(0.71)).toVar();
  const s = X.mul(w.x).add(Y.mul(w.y)).add(Z.mul(w.z)).toVar();
  const g = vec3(0, X.z.sub(0.5), X.y.sub(0.5)).mul(w.x).add(vec3(Y.y.sub(0.5), 0, Y.z.sub(0.5)).mul(w.y)).add(vec3(Z.y.sub(0.5), Z.z.sub(0.5), 0).mul(w.z));
  return { h: s.x, extra: s.w, g };
}

/** 0 switches all relief marching off, to compare or to save time. */
export const parallax = uniform(1);
/** Marches heightAt(uvWorld) along the eye ray, then closes in on the crossing. P2: plane coordinates, E: eye direction (planeU, planeV, normal). Returns xy hit offset, z height. */
export const march = (P2, E, depth, steps, fade0, heightAt, flat = 0.22) => Fn(() => {
  const fade = fade0.mul(parallax).toVar(), slope = E.xy.div(max(E.z, flat)).mul(depth).negate().toVar(); // plane shift over the full depth
  const out = vec3(0, 0, 0).toVar();
  If(fade.greaterThan(0.01), () => {
    const n = float(steps).toVar(), lo = float(0).toVar(), g0 = float(1).toVar(), hi = float(1).toVar(), g1 = float(-1).toVar(); // the ray is above the surface at lo, below it at hi
    const gapAt = (t) => t.oneMinus().sub(heightAt(P2.add(slope.mul(t).mul(fade))));
    Loop({ start: int(0), end: int(n), type: 'int' }, ({ i }) => {
      const t = float(i).add(1).div(n).toVar(), g = gapAt(t).toVar();
      If(g.lessThanEqual(0), () => { hi.assign(t); g1.assign(g); Break(); });
      lo.assign(t); g0.assign(g);
    });
    const cross = () => mix(lo, hi, g0.div(max(g0.sub(g1), 1e-4)).clamp(0, 1));
    const m = cross().toVar(), g = gapAt(m).toVar();
    If(g.greaterThan(0), () => { lo.assign(m); g0.assign(g); }).Else(() => { hi.assign(m); g1.assign(g); });
    const t = cross().toVar();
    out.assign(vec3(slope.mul(t).mul(fade), t));
  });
  return out;
})();

/**
 * Bakes a wrapped surface once. node gives (height 0..1, tone, extra, extra2); w and h are the tile's size and relief its depth, in world units.
 * a: tone, extra, openness (how much of the sky a point sees), height.  b: normal across and up the tile, extra2.
 */
export function bakeSurface(renderer, size, node, { w, h, relief, name }) {
  const raw = texture(bake(renderer, size, node, { half: true, name: `${name}-raw` })), [sx, sy] = Array.isArray(size) ? size : [size, size];
  const at = (x, y) => raw.sample(uv().add(vec2(x / w, y / h))).level(0), c = at(0, 0); // x, y in world units
  const e = (1.5 * w) / sx, f = (1.5 * h) / sy;
  const n = normalize(vec3(at(e, 0).x.sub(at(-e, 0).x).mul(-relief / (2 * e)), at(0, f).x.sub(at(0, -f).x).mul(-relief / (2 * f)), 1));
  let shut = float(0);
  for (const r of [0.012, 0.03, 0.07]) for (let i = 0; i < 6; i++) { const q = i * 1.0472 + r * 40; shut = shut.add(at(Math.cos(q) * r, Math.sin(q) * r).x.sub(c.x).max(0).mul(relief / r).min(2)); }
  const a = bake(renderer, size, vec4(c.y, c.z, shut.mul(-1.7 / 18 * 2).exp(), c.x), { name: `${name}-a` });
  const b = bake(renderer, size, vec4(n.x.mul(0.5).add(0.5), n.y.mul(0.5).add(0.5), c.w, 1), { name: `${name}-b` });
  raw.value.renderTarget?.dispose();
  return { a: texture(a), b: texture(b) };
}
