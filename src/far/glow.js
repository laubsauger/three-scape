// The living light of the far sea. Nothing there shines for show: a thing lights up because it was touched, startled, or hunts. By day it is hardly seen.
import { Vector4, DataTexture, RGBAFormat, UnsignedByteType, LinearFilter } from 'three/webgpu';
import { uniform, vec2, vec3, exp, positionWorld, texture, smoothstep, sin, float } from 'three/tsl';
import { U } from '../core/env.js';
/** A shiver of light that runs through the meadow from where something happened: x, z, how far it has come, how strong. */
export const shiver = uniform(new Vector4(0, 0, 0, 0));
export const JADE = vec3(0.2, 0.42, 0.27), LIME = vec3(0.62, 0.78, 0.16);
/** How much of the living light an eye used to the hour sees. */
export const dark = () => U.moon.mul(0.86).add(0.14);
export const shiverAt = () => { const d = positionWorld.xz.sub(vec2(shiver.x, shiver.y)).length().sub(shiver.z), behind = d.div(d.greaterThan(0).select(0.16, 0.85)); return exp(behind.mul(behind).negate()).mul(shiver.w).mul(dark()); };

// Where somebody has brushed through the meadow, and how high up. It fades within a few seconds, so that whoever swims through the grass at night can be followed by the light behind them.
const NX = 192, NZ = 72, C = 0.125, val = new Float32Array(NX * NZ), hgt = new Float32Array(NX * NZ), px = new Uint8Array(NX * NZ * 4), map = new DataTexture(px, NX, NZ, RGBAFormat, UnsignedByteType); map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
export const brushed = {
  add(x, y, z, r, amount) { const a = Math.max(0, Math.floor((x - r + 12) / C)), b = Math.min(NX - 1, Math.ceil((x + r + 12) / C)), c = Math.max(0, Math.floor((z - r + 4.5) / C)), d = Math.min(NZ - 1, Math.ceil((z + r + 4.5) / C)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const u = ((i + 0.5) * C - 12 - x) / r, v = ((j + 0.5) * C - 4.5 - z) / r, w = 1 - u * u - v * v; if (w <= 0) continue; const n = j * NX + i, e = amount * w, s = val[n] + e; hgt[n] = (hgt[n] * val[n] + y * e) / s; val[n] = Math.min(1, s); } },
  step(dt) { const k = Math.exp(-dt / 1.25); for (let n = 0; n < val.length; n++) { const v = (val[n] *= k); px[n * 4] = v * 255; px[n * 4 + 1] = v * Math.min(1, hgt[n] / 6) * 255; } map.needsUpdate = true; },
};
/** How strongly the meadow shines here. */
export const brushedAt = () => { const s = texture(map, positionWorld.xz.add(vec2(12, 4.5)).div(vec2(NX * C, NZ * C))).level(0), h = s.y.div(s.x.max(0.004)).mul(6), d = positionWorld.y.sub(h).div(0.75); return s.x.mul(exp(d.mul(d).negate())); };

/** The hour of waking: with the dark each kind lights up in its turn, early ones (0) at dusk, late ones (1) in full night. */
export const awake = (turn) => { const t = float(turn).mul(0.6); return smoothstep(t, t.add(0.4), U.moon); };
/** Slow swells of light that wander over the whole landscape, so that it is never lit all at once. 0 to 1. */
export const swell = (p, pace = 1, size = 1) => { const T = U.time.mul(pace), z = p.y, x = p.x.mul(0.62 * size).add(sin(z.mul(0.9 * size).add(T.mul(0.11))).mul(0.9)), a = sin(x.sub(T.mul(0.31))).mul(0.5).add(0.5), b = sin(z.mul(1.1 * size).sub(p.x.mul(0.23 * size)).add(T.mul(0.19))).mul(0.5).add(0.5); return smoothstep(0.42, 0.95, a.mul(b.mul(0.6).add(0.4))); }; // mostly dark: a few pockets at a time

// Where something stands on the ground, the sand round its foot is dark and damp. Filled by whoever plants, read by the ground.
const SX = 384, SZ = 144, shadePx = new Uint8Array(SX * SZ * 4), shadeMap = new DataTexture(shadePx, SX, SZ, RGBAFormat, UnsignedByteType); shadeMap.minFilter = shadeMap.magFilter = LinearFilter; shadeMap.needsUpdate = true;
/** The same for those who move, new in every frame, in a channel of its own. */
let marks = []; export const contact = {
  begin() { for (const n of marks) shadePx[n] = 0; marks = []; }, end() { shadeMap.needsUpdate = true; },
  add(x, z, r, amount) { const s = SX / 24, cx = (x + 12) * s, cz = (z + 4.5) * s, R = r * s; for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(SZ - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(SX - 1, cx + R); i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / R; if (d >= 1) continue; const n = (j * SX + i) * 4 + 1; marks.push(n); shadePx[n] += (255 - shadePx[n]) * (1 - d * d) ** 1.5 * amount; } },
};
export const rooted = (x, z, r, amount) => { const s = SX / 24, cx = (x + 12) * s, cz = (z + 4.5) * s, R = r * s; for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(SZ - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(SX - 1, cx + R); i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / R; if (d >= 1) continue; const n = (j * SX + i) * 4, w = (1 - d * d) ** 1.5 * amount; shadePx[n] = Math.min(255, shadePx[n] + (255 - shadePx[n]) * w); } shadeMap.needsUpdate = true; };
/** What the ground of the far sea adds to itself at p: shade where things are rooted. */
export const groundSkin = (p) => { const s = texture(shadeMap, p.add(vec2(12, 4.5)).div(vec2(24, 9))).level(0); return { shade: s.x.mul(-0.82).add(1).mul(s.y.mul(-0.93).add(1)) }; };
