// Loose bits drawn as one pool: food, flies on the film, sand puffs, gulped bubbles and springtails.
import { HALF, WATER_Y } from '../config.js';
import { STRIDE } from './rig.js';
import { BIT } from './smallmesh.js';
import { current, quat, clamp, ease } from './brain.js';
import { trailAt } from './loach.js';

const g = [0, 0, 0], p0 = [0, 0, 0], flat = [0, 0, 0, 1];
export function createBits(M, base, count) {
  const tails = 36, pool = Array.from({ length: count }, (_, i) => ({ slot: base + i, live: false, size: 0, q: [0, 0, 0, 1], seed: M.rand(), a: 0, b: 0 }));
  const free = () => pool.slice(tails).find((b) => !b.live);
  const add = (kind, x, y, z, size) => { const b = free(); if (!b) return null; Object.assign(b, { live: true, kind, x, y, z, vx: 0, vy: 0, vz: 0, size: 0.001, full: size, age: 0, seed: M.rand(), a: M.rand() * 6.28, b: M.rand() * 6.28, gone: false, rest: false, y0: null, missed: 0, crowd: 0, held: null, alpha: 1, mass: 0 }); return b; };
  const scent = new Float32Array(24 * 9);
  const ROT = 210, MOST = 48; // seconds in which what nobody eats softens and sinks into the ground; more pieces than this and what lies there goes faster
  const bits = {
    pool,
    /** A bite tears a flake: small pieces drift off. */
    crumble(f, a) {
      for (let i = f.kind === BIT.wafer ? 1 : 1 + ((M.rand() * 2.2) | 0); i-- && M.foods.length < MOST; ) {
        const m = Math.min(f.mass * 0.3, 0.007 + M.rand() * 0.008); if (m < 0.003) return; const b = add(BIT.flake, f.x + (M.rand() - 0.5) * 0.05, f.y + (M.rand() - 0.3) * 0.03, f.z + (M.rand() - 0.5) * 0.05, Math.cbrt(m / 0.03) * 0.035); if (!b) return;
        f.mass -= m; b.mass = b.mass0 = m; b.soak = 0; M.foods.push(b);
      }
    },
    scent: (x, z) => scent[clamp((x + HALF.x) | 0, 0, 23) + 24 * clamp((z + HALF.z) | 0, 0, 8)],
    puff(x, z, n, k = 0.3) { for (let i = 0; i < n; i++) { const b = add(BIT.sand, x + (M.rand() - 0.5) * 0.05, M.nav.bedAt(x, z) + 0.03, z + (M.rand() - 0.5) * 0.05, 0.007 + M.rand() ** 2 * 0.014); if (b) { const v = 0.2 + 0.5 * k; b.vx = (M.rand() - 0.5) * v; b.vy = 0.08 + M.rand() * (0.15 + 0.3 * k); b.vz = (M.rand() - 0.5) * v; b.sink = 0.05 + M.rand() * 0.12; } } },
    bubbles(x, y, z) { for (let i = 0; i < 3; i++) { const b = add(BIT.bubble, x + (M.rand() - 0.5) * 0.08, y - M.rand() * 0.15, z + (M.rand() - 0.5) * 0.08, 0.02 + M.rand() * 0.025); if (b) b.vy = 0.3; } },
    insect() { const b = add(BIT.insect, M.hatchHome[0] + (M.rand() - 0.5) * 3.5, WATER_Y + 0.02, M.hatchHome[1] + (M.rand() - 0.5) * 2, 0.045); if (b) { b.mass = 0.02; M.foods.push(b); M.ripple(b.x, b.z, 0.07, 0.012); } return !!b; },
    feed(x, z, kind) {
      const n = kind === 'wafer' ? 1 : 26; x = clamp(x, -HALF.x + 0.6, HALF.x - 0.6); z = clamp(z, -HALF.z + 0.6, HALF.z - 0.6);
      for (let i = 0; i < n; i++) {
        const r = Math.sqrt(M.rand()) * 0.8, t = M.rand() * 6.28, w = kind === 'wafer', b = add(w ? BIT.wafer : BIT.flake, w ? x : clamp(x + Math.cos(t) * r, -HALF.x + 0.15, HALF.x - 0.15), WATER_Y + (w ? 0.2 : 0.5 + M.rand() * 0.8), w ? z : clamp(z + Math.sin(t) * r, -HALF.z + 0.15, HALF.z - 0.15), w ? 0.15 : 0.035 + M.rand() * 0.05);
        if (!b) break; b.mass = b.mass0 = w ? 0.9 : b.full * 0.55; b.falling = true; b.soak = w ? 0 : 5 + M.rand() * 32; M.foods.push(b);
      }
    },
    update(dt) {
      for (let i = 0; i < scent.length; i++) scent[i] *= 1 - dt * 0.02;
      for (const b of pool) {
        if (!b.live || b.kind === BIT.springtail) continue;
        b.age += dt; b.size += (b.full - b.size) * ease(8, dt); current(b.x, b.y, b.z, M.t, M.flow, g);
        if (b.kind === BIT.sand) { b.vx *= 1 - dt * 3; b.vz *= 1 - dt * 3; b.vy += (-(b.sink || 0.1) - b.vy) * ease(2.2, dt); b.x += (b.vx + g[0] * 0.06) * dt; b.y = Math.max(M.nav.bedAt(b.x, b.z), b.y + b.vy * dt); b.z += (b.vz + g[2] * 0.06) * dt; b.alpha = clamp((4 - b.age) / 2, 0, 1); if (b.age > 4) b.live = false; /* the fine part hangs and drifts before it settles */ continue; }
        if (b.kind === BIT.bubble) { b.vy += (0.9 - b.vy) * ease(3, dt); b.y += b.vy * dt; b.x += (g[0] * 0.05 + Math.sin(b.age * 11 + b.a) * 0.05) * dt; if (b.y > WATER_Y - 0.01) { b.live = false; M.ripple(b.x, b.z, 0.05, 0.004); } continue; }
        if (b.held?.swims) { const a = b.held; if (a.carry !== b) b.held = null; else { const c = a.len * 0.38; b.x = a.x + Math.cos(a.yaw) * Math.cos(a.pitch) * c; b.y = a.y + Math.sin(a.pitch) * c - 0.012; b.z = a.z + Math.sin(a.yaw) * Math.cos(a.pitch) * c; b.rest = b.falling = false; b.soak = b.vy = 0; } }
        else if (b.held) { const a = b.held; if (a.gone || b.gone) b.held = null; else { b.x = a.x + a.nx * (a.ride || 0) + a.h[0] * a.len * 0.5; b.y = a.y + a.ny * (a.ride || 0) + a.h[1] * a.len * 0.5 - 0.03; b.z = a.z + a.nz * (a.ride || 0) + a.h[2] * a.len * 0.5; if (a.prey !== b) b.held = null; } }
        else if (b.falling) { b.vy -= 25 * dt; b.y += b.vy * dt; if (b.y <= WATER_Y + 0.01) { b.falling = false; b.vy = b.kind === BIT.wafer ? -0.9 : 0; M.ripple(b.x, b.z, b.kind === BIT.wafer ? 0.2 : 0.06, b.kind === BIT.wafer ? 0.09 : 0.016); b.landed = b.age; } }
        else if (b.kind !== BIT.wafer && b.age - (b.landed || 0) < (b.soak ?? 1e9)) { // floats and spreads
          b.y = WATER_Y - 0.004; b.x += (g[0] * 0.13 + Math.cos(b.a) * 0.035) * dt; b.z += (g[2] * 0.13 + Math.sin(b.a) * 0.035) * dt;
          if (b.kind === BIT.insect && b.age > 60) b.gone = true;
        } else if (!b.rest) {
          const v = b.kind === BIT.wafer ? 0.62 : 0.13 + b.seed * 0.16; b.vy += (-v - b.vy) * ease(2.5, dt); b.y += b.vy * dt; b.a += dt * (1 + b.seed * 2); b.b += dt * 1.7;
          b.x += (g[0] * 0.1 + Math.sin(b.a * 1.7) * 0.09) * dt; b.z += (g[2] * 0.1 + Math.cos(b.a * 1.3) * 0.09) * dt;
          const f = M.nav.bedAt(b.x, b.z) + (b.kind === BIT.wafer ? 0.03 : 0.012), h = M.nav.hard(b.x, b.y, b.z);
          if (b.y <= f) { b.y = f; b.rest = true; } else if (h < 0.03) { const o = [0, 0, 0]; M.nav.grad(b.x, b.y, b.z, o); if (o[1] > 0.8) b.rest = true; else { b.x += o[0] * dt * 0.4; b.z += o[2] * dt * 0.4; } }
        } else { b.mass -= (dt * (b.mass0 || b.full)) / (ROT * (0.7 + 0.8 * b.seed) * (b.kind === BIT.wafer ? 2.5 : M.foods.length > MOST ? 0.25 : 1)); b.y = (b.y0 ??= b.y) - 0.012 * (1 - clamp(b.mass / (b.mass0 || 1), 0, 1)); const i = clamp((b.x + HALF.x) | 0, 0, 23) + 24 * clamp((b.z + HALF.z) | 0, 0, 8); scent[i] = Math.min(1.5, scent[i] + dt * 0.12); }
        b.x = clamp(b.x, -HALF.x + 0.05, HALF.x - 0.05); b.z = clamp(b.z, -HALF.z + 0.05, HALF.z - 0.05);
        if (b.mass0) b.size = b.full * (0.35 + 0.65 * Math.cbrt(clamp(b.mass / b.mass0, 0, 1))) * Math.min(1, b.size / b.full + 0.3);
        if (b.gone || b.mass <= 0) { b.gone = true; b.live = false; }
      }
      for (let i = M.foods.length - 1; i >= 0; i--) if (M.foods[i].gone || !M.foods[i].live) M.foods.splice(i, 1);
    },
    /** The dark place under a loach, which is too thin for the shadow maps. Nobody else has one: the shadow of the lamp is enough, and this read as a decal. */
    shades(d, first, walkers) {
      walkers.forEach((a, i) => {
        let o = (first + i) * STRIDE * 4;
        { // half a loach each
          const b = a.loach, f = trailAt(b, (a.s - 0.2) * b.len, p0), x0 = f[0], z0 = f[2], g = trailAt(b, (a.s + 0.2) * b.len, p0), x = (x0 + g[0]) / 2, z = (z0 + g[2]) / 2, y = M.nav.bedTop(x, z), up = trailAt(b, a.s * b.len, p0)[1] - y; quat(Math.atan2(z0 - g[2], x0 - g[0]), 0, 0, flat);
          for (const v of [x, y + 0.01, z, up > 0.01 ? Math.hypot(x0 - g[0], z0 - g[2]) + b.len * 0.12 : 0, ...flat, BIT.shade, 0.7 * clamp(1.6 - up / (b.len * 0.08), 0, 1), 0.2, 0]) d[o++] = v; return;
        }
      });
    },
    write(d) {
      for (const b of pool) {
        let o = b.slot * STRIDE * 4; const on = b.live && !b.hidden;
        if (on && b.kind !== BIT.springtail) quat(b.a, b.rest || b.kind === BIT.insect || b.y > WATER_Y - 0.02 ? 0.05 : Math.sin(b.b) * 0.9, b.rest ? 0.04 : Math.cos(b.b * 0.8) * 0.7, b.q);
        d[o++] = b.x || 0; d[o++] = b.y || 0; d[o++] = b.z || 0; d[o++] = on ? b.size : 0; for (let i = 0; i < 4; i++) d[o++] = b.q[i];
        d[o++] = b.kind || 0; d[o++] = b.alpha ?? 1; d[o++] = 0; d[o++] = 0; for (let i = 0; i < 11; i++) d[o++] = 0; d[o] = b.seed;
      }
    },
    tails: pool.slice(0, tails),
  };
  return bits;
}
