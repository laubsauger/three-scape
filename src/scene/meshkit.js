// Small CPU mesh helpers and shader helpers shared by rocks, wood and substrate.
import { BufferGeometry, BufferAttribute, Mesh } from 'three/webgpu';
import { vec2, vec3, vec4, float, uv, texture, varying, positionWorld, cameraPosition, select, abs, pow, normalize, smoothstep, floor, fract, min, length } from 'three/tsl';
import { tnoise, hash1, hash2 } from '../core/noise.js';
import { bake } from '../core/bake.js';
import { path, mirrorPoint, interfacePoint } from '../core/optics.js';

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
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const out = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), idx: new Uint32Array(ni), attrs: {} };
  for (const k of Object.keys(parts[0].attrs)) out.attrs[k] = new Float32Array(nv * 4);
  let v = 0, i = 0;
  for (const p of parts) {
    out.pos.set(p.pos, v * 3); out.nrm.set(p.nrm, v * 3);
    for (const k of Object.keys(out.attrs)) out.attrs[k].set(p.attrs[k], v * 4);
    for (let q = 0; q < p.idx.length; q++) out.idx[i + q] = p.idx[q] + v;
    v += p.pos.length / 3; i += p.idx.length;
  }
  return geometry(out);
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
