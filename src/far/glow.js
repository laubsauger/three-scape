// The living light of the far sea. Nothing there shines for show: a thing lights up because it was touched, startled, or hunts. By day it is hardly seen.
import { Vector4, DataTexture, RGBAFormat, UnsignedByteType, LinearFilter } from 'three/webgpu';
import { uniform, vec2, vec3, exp, positionWorld, texture } from 'three/tsl';
import { U } from '../core/env.js';
/** A shiver of light that runs through the meadow from where something happened: x, z, how far it has come, how strong. */
export const shiver = uniform(new Vector4(0, 0, 0, 0));
export const JADE = vec3(0.2, 0.42, 0.27), EMBER = vec3(0.5, 0.17, 0.03);
/** How much of the living light an eye used to the hour sees. */
export const dark = () => U.moon.mul(0.86).add(0.14);
export const shiverAt = () => { const d = positionWorld.xz.sub(vec2(shiver.x, shiver.y)).length().sub(shiver.z), behind = d.div(d.greaterThan(0).select(0.16, 0.85)); return exp(behind.mul(behind).negate()).mul(shiver.w).mul(dark()); };

// Where somebody has brushed through the meadow, and how high up. It fades within a few seconds, so that whoever swims through the grass at night can be followed by the light behind them.
const NX = 192, NZ = 72, C = 0.125, val = new Float32Array(NX * NZ), hgt = new Float32Array(NX * NZ), px = new Uint8Array(NX * NZ * 4), map = new DataTexture(px, NX, NZ, RGBAFormat, UnsignedByteType); map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
export const brushed = {
  add(x, y, z, r, amount) { const a = Math.max(0, Math.floor((x - r + 12) / C)), b = Math.min(NX - 1, Math.ceil((x + r + 12) / C)), c = Math.max(0, Math.floor((z - r + 4.5) / C)), d = Math.min(NZ - 1, Math.ceil((z + r + 4.5) / C)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const u = ((i + 0.5) * C - 12 - x) / r, v = ((j + 0.5) * C - 4.5 - z) / r, w = 1 - u * u - v * v; if (w <= 0) continue; const n = j * NX + i, e = amount * w, s = val[n] + e; hgt[n] = (hgt[n] * val[n] + y * e) / s; val[n] = Math.min(1, s); } },
  step(dt) { const k = Math.exp(-dt / 1.9); for (let n = 0; n < val.length; n++) { const v = (val[n] *= k); px[n * 4] = v * 255; px[n * 4 + 1] = v * Math.min(1, hgt[n] / 6) * 255; } map.needsUpdate = true; },
};
/** How strongly the meadow shines here. */
export const brushedAt = () => { const s = texture(map, positionWorld.xz.add(vec2(12, 4.5)).div(vec2(NX * C, NZ * C))).level(0), h = s.y.div(s.x.max(0.004)).mul(6), d = positionWorld.y.sub(h).div(0.75); return s.x.mul(exp(d.mul(d).negate())); };
