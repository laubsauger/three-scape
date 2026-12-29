// Deterministic CPU noise plus tiling TSL noise for texture bakes.
import { Fn, vec2, vec3, float, floor, fract, dot, sin, mix, Loop, min, int } from 'three/tsl';

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const h3 = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const s = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const L = (a, b, t) => a + (b - a) * t;
/** Value noise in 0..1. */
export function noise3(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = s(x - X), v = s(y - Y), w = s(z - Z);
  return L(
    L(L(h3(X, Y, Z), h3(X + 1, Y, Z), u), L(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v),
    L(L(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), L(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v), w);
}
/** Fractal noise in about -1..1. */
export function fbm3(x, y = 0, z = 0, oct = 5, gain = 0.5, lac = 2.03) {
  let a = 1, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { sum += a * (noise3(x, y, z) * 2 - 1); n += a; a *= gain; x = x * lac + 17.1; y = y * lac + 9.2; z = z * lac + 5.7; }
  return sum / n;
}
export function ridged3(x, y = 0, z = 0, oct = 5, gain = 0.5) {
  let a = 1, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(noise3(x, y, z) * 2 - 1); sum += a * r * r; n += a; a *= gain; x = x * 2.07 + 31.3; y = y * 2.07 + 11.9; z = z * 2.07 + 3.3; }
  return sum / n;
}
/** Worley distances [F1, F2, cellId]. */
export function worley3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let f1 = 9, f2 = 9, id = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
    const a = X + i, b = Y + j, c = Z + k;
    const dx = a + h3(a, b, c) - x, dy = b + h3(a + 57, b, c) - y, dz = c + h3(a, b + 113, c) - z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < f1) { f2 = f1; f1 = d; id = h3(a, b, c + 71); } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}

// ---- TSL, periodic in `per` cells so that bakes tile ----
export const hash2 = Fn(([p]) => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453)));
export const hash1 = Fn(([p]) => fract(sin(dot(p, vec2(41.3, 289.1))).mul(24634.6345)));
export const tnoise = Fn(([p, per]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2).add(3));
  const H = (o) => hash1(i.add(o).mod(per));
  return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), u.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), u.x), u.y);
});
/** Tiling fractal noise 0..1. p = uv * per. */
export const tfbm = Fn(([p0, per0]) => {
  const p = vec2(p0).toVar(), per = float(per0).toVar(), a = float(0.5).toVar(), sum = float(0).toVar();
  Loop(5, () => { sum.addAssign(tnoise(p, per).mul(a)); p.mulAssign(2); per.mulAssign(2); a.mulAssign(0.5); });
  return sum.div(0.96875);
});
/** Tiling Worley: x F1, y F2, z cell random. */
export const tworley = Fn(([p, per]) => {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const r = vec3(9, 9, 0).toVar();
  Loop({ start: int(-1), end: int(1), condition: '<=', name: 'wy' }, ({ wy: y }) => {
    Loop({ start: int(-1), end: int(1), condition: '<=', name: 'wx' }, ({ wx: x }) => {
      const o = vec2(float(x), float(y));
      const c = i.add(o).mod(per).toVar();
      const d = o.add(hash2(c)).sub(f).length().toVar();
      r.assign(d.lessThan(r.x).select(vec3(d, r.x, hash1(c.add(7.7))), vec3(r.x, min(r.y, d), r.z)));
    });
  });
  return r;
});
