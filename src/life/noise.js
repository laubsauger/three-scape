// One small tiling noise picture for all animals: far cheaper than procedural noise in the shader, and its mipmaps
// fade it out with distance.
import { DataTexture, RedFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three/webgpu';
import { texture, vec2, float } from 'three/tsl';
import { rng } from '../core/noise.js';

const N = 512, CELLS = 32;
const data = new Uint8Array(N * N), r = rng(77), dir = Array.from({ length: CELLS * CELLS }, () => { const a = r() * 6.2832; return [Math.cos(a), Math.sin(a)]; });
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i / N) * CELLS, y = (j / N) * CELLS, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
  const d = (p, q) => { const g = dir[((a + p) % CELLS) + CELLS * ((b + q) % CELLS)]; return g[0] * (u - p) + g[1] * (v - q); };
  const s = fade(u), l = d(0, 0) + (d(1, 0) - d(0, 0)) * s, h = d(0, 1) + (d(1, 1) - d(0, 1)) * s;
  data[i + N * j] = Math.round(Math.min(1, Math.max(0, 0.5 + 0.7 * (l + (h - l) * fade(v)))) * 255);
}
const map = new DataTexture(data, N, N, RedFormat);
Object.assign(map, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 16, needsUpdate: true });
/** Smooth noise, about -1..1, one feature per unit of x and y. z picks another part of the picture. */
export const n3 = (x, y, z) => { const o = float(z); return texture(map, vec2(float(x).add(o.mul(7.31)), float(y).add(o.mul(3.77))).div(CELLS)).r.sub(0.5).mul(1.45); };
