// Loose stones on the path: they sleep until a snout, a fin or a tail moves them, then hop, sink slowly, roll and stay.
import { HALF } from '../config.js';
import { STRIDE } from './rig.js';
import { clamp, quat } from './brain.js';

/** The colours of the fine pebbles in scene/substrate.js, linear, as sandColor() gives them. */
const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const [DARK, GREY, OCHRE, BUFF, CREAM, PALE] = [0x685d50, 0x8f8a80, 0xa08059, 0xa98f6d, 0xc6b595, 0xd2c6af].map(lin), MEAN = [0.47, 0.355, 0.225];
const tone = (id) => { if (id < 0.012) return DARK; if (id < 0.09) return GREY; if (id < 0.24) return OCHRE; if (id > 0.9) return PALE; const k = clamp((id - 0.24) / 0.56, 0, 1); return BUFF.map((v, i) => v + (CREAM[i] - v) * k); };

export function createGrains(M, base, count) {
  const nav = M.nav, r = M.rand, open = (x, z) => nav.sandAt(x, z) < -0.06 && Math.abs(x) < HALF.x - 0.1 && Math.abs(z) < HALF.z - 0.1 && nav.hard(x, nav.bedAt(x, z) + 0.05, z) > 0.05;
  const list = Array.from({ length: count }, (_, i) => {
    const r = i < 320 ? M.rand : Math.random, rad = i < 320 ? 0.007 + 0.012 * r() ** 2 : 0.0055 + 0.004 * r(), /* the last ones are fine, like the bed itself */ shade = (0.8 + r() * 0.35) * 0.7; let x = 3, z = 2;
    for (let t = 0; t < 200; t++) { x = -HALF.x + r() * 2 * HALF.x; z = (r() * 2 - 1) * HALF.z; if (open(x, z) && Math.hypot(x - 3, z - 1.4) < 1 + r() * 6) break; }
    return { slot: base + i, x, y: 0, z, vx: 0, vy: 0, vz: 0, s: rad * 2, yaw: r() * 6.28, pitch: (r() - 0.5) * 0.5, roll: 0, turn: 0, awake: false, c: tone(0.08 + 0.9 * r()).map((v, i) => (v * 0.75 + MEAN[i] * 0.25) * shade), sunk: 1, q: [0, 0, 0, 1], seed: r() };
  });
  const floor = (g) => nav.bedTop(g.x, g.z) + g.s * (0.22 - 0.24 * g.sunk); // at rest it beds in by more than half
  let turn = 0;
  for (const g of list) { g.y = floor(g); quat(g.yaw, g.pitch, 0, g.q); }
  const throwIt = (g, dx, dz, up, out) => { const a = Math.atan2(dz, dx) + (r() - 0.5) * 1.9, v = out * (0.4 + r() * 0.8) * (1.3 - g.s * 8); g.vx = Math.cos(a) * v; g.vz = Math.sin(a) * v; g.vy = up * (0.5 + r() * 0.7) * (1.3 - g.s * 8); g.turn = (r() - 0.5) * 22; g.awake = true; g.sunk = 0; };
  return {
    /** Shoves the stones within reach aside. */
    push(x, z, reach, force) {
      for (const g of list) { const dx = g.x - x, dz = g.z - z, d = Math.hypot(dx, dz); if (d < reach && g.vy < 0.05) throwIt(g, dx, dz, force * 0.45, force); }
    },
    /** Throws up n stones from the bed there. Too few of them around: some that lie far from here come instead. */
    toss(x, z, dx, dz, n, force = 0.6) {
      if (!open(x, z)) return;
      const near = list.filter((g) => !g.awake && Math.hypot(g.x - x, g.z - z) < 0.16).slice(0, n);
      for (let t = 0; near.length < n && t < 25; t++) { const g = list[(r() * count) | 0]; if (g.awake || Math.hypot(g.x - x, g.z - z) < 3) continue; g.x = x + (r() - 0.5) * 0.1; g.z = z + (r() - 0.5) * 0.1; g.y = nav.bedTop(g.x, g.z) - g.s * 0.3; g.fresh = true; near.push(g); }
      for (const g of near) throwIt(g, dx, dz, force * 1.1, force);
    },
    update(dt) {
      // Those at rest ride on the ground, which others dig and heap. A few take their turn in each frame.
      for (let k = 0; k < 40; k++) {
        const g = list[turn = (turn + 1) % count]; if (g.awake) continue;
        if (g.sunk < 1) { const flat = Math.round(g.pitch / Math.PI) * Math.PI; g.sunk = Math.min(1, g.sunk + 0.05); g.pitch += (flat - g.pitch) * 0.2; quat(g.yaw, g.pitch, 0, g.q); }
        g.y += (floor(g) - g.y) * 0.4;
        // Where the ground was dug away beside it, it rolls down the flank.
        const E = 0.05, sx = nav.bedTop(g.x - E, g.z) - nav.bedTop(g.x + E, g.z), sz = nav.bedTop(g.x, g.z - E) - nav.bedTop(g.x, g.z + E), l = Math.hypot(sx, sz);
        if (l > 0.055 && Math.random() < 0.3) { const v = 0.1 + 0.15 * Math.random(); g.vx = (sx / l) * v; g.vz = (sz / l) * v; g.vy = 0.05; g.turn = 8; g.awake = true; g.sunk = 0; }
      }
      for (const g of list) if (g.awake) {
        const f = floor(g), drag = Math.exp(-dt * 2.6); g.vy = g.vy * drag - 1.9 * dt; g.vx *= drag; g.vz *= drag;
        g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.pitch += g.turn * dt;
        if (g.y <= f && g.vy <= 0) { // lands, hops once, rolls out
          g.y = f; g.vy = g.vy < -0.25 ? g.vy * -0.25 : 0; const k = Math.exp(-dt * 7); g.vx *= k; g.vz *= k; g.turn = (Math.hypot(g.vx, g.vz) / g.s) * 2 * Math.sign(g.turn || 1);
          if (Math.hypot(g.vx, g.vz) < 0.015 && g.vy === 0) g.awake = false;
        }
        if (!open(g.x, g.z)) { g.x -= g.vx * dt * 1.5; g.z -= g.vz * dt * 1.5; g.vx *= -0.3; g.vz *= -0.3; }
        quat(g.yaw, g.pitch, 0, g.q);
      }
    },
    write(d, half) {
      for (const g of list) {
        let o = g.slot * STRIDE * 4;
        if (g.fresh) { g.fresh = false; d[half + o] = g.x; d[half + o + 1] = g.y; d[half + o + 2] = g.z; } // it did not fly here
        d[o++] = g.x; d[o++] = g.y; d[o++] = g.z; d[o++] = g.s; for (let i = 0; i < 4; i++) d[o++] = g.q[i]; d[o++] = g.c[0]; d[o++] = g.c[1]; d[o++] = g.c[2]; d[o++] = 0; for (let i = 0; i < 11; i++) d[o++] = 0; d[o] = g.seed;
      }
    },
  };
}
