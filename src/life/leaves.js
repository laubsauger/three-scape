// Broad leaves are in the way of a swimming fish: it steers round them early, and its body never ends up in one.
// world.leaves holds them as strips: 7 numbers each, from, to, half width. world.leafUp, if there, their normals. Thin ones give way instead, see core/touch.js.
import { HALF, WATER_Y } from '../config.js';
import { clamp } from './brain.js';
import { pose, reach } from './collide.js';

const C = 0.3, NX = Math.ceil((2 * HALF.x) / C), NY = Math.ceil(WATER_Y / C), NZ = Math.ceil((2 * HALF.z) / C), THIN = 0.035, MOST = 40, SKIN = 0.02;
const PREV = [1, 1, 1, 2, 3, 4], ORDER = [1, 0, 2, 3, 4, 5]; // the balls of collide.js outward from the pivot

export function createLeaves(world) {
  const S = world.leaves, U = world.leafUp; if (!S?.length) return null;
  const ids = []; for (let i = 0; i < S.length / 7; i++) if (S[i * 7 + 6] >= THIN) ids.push(i);
  const q = (v, h, n) => clamp(Math.floor((v + h) / C), 0, n - 1), start = new Uint32Array(NX * NY * NZ + 1), seen = new Uint32Array(S.length / 7); let stamp = 0;
  const box = (x0, x1, y0, y1, z0, z1, f) => { const a = q(x0, HALF.x, NX), b = q(x1, HALF.x, NX), c = q(y0, 0, NY), d = q(y1, 0, NY), e = q(z0, HALF.z, NZ), g = q(z1, HALF.z, NZ); for (let k = e; k <= g; k++) for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) f(i + NX * (j + NY * k)); };
  const spread = (i, f) => { const o = i * 7, r = S[o + 6]; box(Math.min(S[o], S[o + 3]) - r, Math.max(S[o], S[o + 3]) + r, Math.min(S[o + 1], S[o + 4]) - r, Math.max(S[o + 1], S[o + 4]) + r, Math.min(S[o + 2], S[o + 5]) - r, Math.max(S[o + 2], S[o + 5]) + r, f); };
  for (const i of ids) spread(i, (c) => { start[c + 1]++; }); for (let i = 1; i < start.length; i++) start[i] += start[i - 1];
  const items = new Uint32Array(start[start.length - 1]), fill = start.slice(); for (const i of ids) spread(i, (c) => { items[fill[c]++] = i; });

  /** The strips within R of a place, for the next few frames. */
  function gather(a, x, y, z, R) {
    const l = (a.leafs ||= []); l.length = 0; stamp++;
    box(x - R, x + R, y - R, y + R, z - R, z + R, (c) => { for (let k = start[c]; k < start[c + 1]; k++) { const i = items[k]; if (seen[i] === stamp) continue; seen[i] = stamp; if (l.length < MOST && away(i, x, y, z) < R) l.push(i); } });
    return l;
  }
  // The place p against strip i: h over the blade, k across, and the vector e from the nearest point of the strip.
  const e = [0, 0, 0], n = [0, 0, 0], s = [0, 0, 0]; let h = 0, k = 0, inside = false;
  function away(i, x, y, z) {
    const o = i * 7, r = S[o + 6]; let dx = S[o + 3] - S[o], dy = S[o + 4] - S[o + 1], dz = S[o + 5] - S[o + 2]; const L = Math.hypot(dx, dy, dz) || 1e-6; dx /= L; dy /= L; dz /= L;
    const ax = x - S[o], ay = y - S[o + 1], az = z - S[o + 2], t = ax * dx + ay * dy + az * dz, c = clamp(t, 0, L); e[0] = ax - dx * c; e[1] = ay - dy * c; e[2] = az - dz * c;
    if (U && (U[i * 3] || U[i * 3 + 1] || U[i * 3 + 2])) {
      n[0] = U[i * 3]; n[1] = U[i * 3 + 1]; n[2] = U[i * 3 + 2]; s[0] = n[1] * dz - n[2] * dy; s[1] = n[2] * dx - n[0] * dz; s[2] = n[0] * dy - n[1] * dx;
      h = e[0] * n[0] + e[1] * n[1] + e[2] * n[2]; k = e[0] * s[0] + e[1] * s[1] + e[2] * s[2]; const w = clamp(k, -r, r); inside = w === k && c === t; e[0] -= s[0] * w; e[1] -= s[1] * w; e[2] -= s[2] * w; return Math.hypot(e[0], e[1], e[2]);
    }
    n[0] = n[1] = n[2] = 0; h = 1; k = 0; inside = false; return Math.hypot(e[0], e[1], e[2]) - r * 0.5; // which way it lies is not known: a bar of half its width
  }
  const hit = { d: 0, x: 0, y: 0, z: 0 }, side = new Int8Array(6), H = new Float32Array(6), K = new Float32Array(6);
  /** The deepest place where the drawn body meets a leaf, and the way out of it. */
  function contact(a) {
    hit.d = -1; const B = a.balls, R = a.len * 0.8 + 0.1;
    for (const i of a.leafs) {
      if (away(i, a.x, a.y, a.z) > R) continue; const flat = !!U && (n[0] || n[1] || n[2]), r = S[i * 7 + 6];
      for (const j of ORDER) {
        const p = PREV[j]; let l = away(i, B[j * 3], B[j * 3 + 1], B[j * 3 + 2]), x, y, z, d; H[j] = h; K[j] = k; side[j] = h < 0 ? -1 : 1;
        if (flat && p !== j && Math.abs(h) < a.len * 0.6 && side[j] !== side[p] && inside) { const f = H[p] / (H[p] - H[j] || 1e-6), at = f >= 0 && f <= 1 ? K[p] + (K[j] - K[p]) * f : H[j] * side[p] < 0 ? K[j] : 9; if (Math.abs(at) < r) side[j] = side[p]; } // the spine goes through here: back to the side it came from
        if (flat && inside) { const v = side[j]; x = n[0] * v; y = n[1] * v; z = n[2] * v; d = reach(a, j, x, y, z) - h * v; }
        else { const m = Math.hypot(e[0], e[1], e[2]) || 1e-6; x = e[0] / m; y = e[1] / m; z = e[2] / m; d = reach(a, j, x, y, z) - l; }
        if (d > hit.d) { hit.d = d; hit.x = x; hit.y = y; hit.z = z; }
      }
    }
    return hit;
  }
  const nav = world.nav, D = 0.06, roofOut = (x, z) => { const g = nav.roofAt(x + D, z) - nav.roofAt(x - D, z), k = nav.roofAt(x, z + D) - nav.roofAt(x, z - D), l = Math.hypot(g, k); if (l < 1e-4) return false; hit.x = g / l; hit.y = 0; hit.z = k / l; return true; };
  /** For a fish on the ground: how far its body reaches under a low leaf, and the way out over the sand. */
  function below(a) {
    hit.d = -1; const f = Math.cos(a.yaw), g = Math.sin(a.yaw); let at = 0;
    for (const t of [0.36, 0, -0.36]) { const d = (t ? 0.07 : 0.12) * a.len - nav.roofAt(a.x + f * a.len * t, a.z + g * a.len * t); if (d > hit.d) { hit.d = d; at = t; } }
    if (hit.d > -SKIN && !roofOut(a.x + f * a.len * at, a.z + g * a.len * at)) hit.d = -1; return hit;
  }
  /** Caught among low leaves for several seconds although it wants to get on: it puts its head down and shoves through to the nearest open place. The leaves give way, see core/touch.js. */
  function struggle(a, dt) {
    if (a.wriggle > 0) { a.wriggle -= dt; if (Math.hypot(a.exit[0] - a.x, a.exit[1] - a.z) < 0.2) a.wriggle = 0; if (a.wriggle <= 0) { a.caught = 0; a.goal = null; } return; }
    const h = (a.held ||= [a.x, a.z]); if (a.ws < 0.12 || Math.hypot(a.x - h[0], a.z - h[1]) > 0.22) { h[0] = a.x; h[1] = a.z; a.caught = 0; return; }
    if ((a.caught = (a.caught || 0) + dt) < 5 + 4 * a.seed) return; a.caught = 0; let bs = 0.1; a.exit ||= [0, 0];
    for (let i = 0; i < 48; i++) {
      const t = a.yaw + i * 0.7854 * a.hand, R = 0.45 + 0.2 * (i >> 3), x = a.x + Math.cos(t) * R, z = a.z + Math.sin(t) * R; if (Math.abs(x) > HALF.x - 0.45 || Math.abs(z) > HALF.z - 0.45) continue; const y = nav.bedAt(x, z) + 0.2;
      if (nav.hard(x, y, z) < 0.25 || nav.hard((x + a.x) / 2, (y + a.y) / 2, (z + a.z) / 2) < 0.12) continue; const v = Math.min(0.5, nav.roofAt(x, z)) - 0.5 * nav.leaf(x, y, z) - 0.12 * R; if (v > bs) { bs = v; a.exit[0] = x; a.exit[1] = z; }
    }
    if (bs > 0.1) a.wriggle = 3.5;
  }
  return {
    count: ids.length, gather,
    /** Bends the wish round the leaves ahead. Call it a few times a second; it also remembers which ones are near. */
    steer(a) {
      if (a.wriggle > 0) { const x = a.exit[0] - a.x, z = a.exit[1] - a.z, l = Math.hypot(x, z) || 1; a.wx = x / l; a.wz = z / l; a.wy = 0; a.ws = 0.9; a.hover = false; a.face = null; return; }
      if (a.low && nav) {
        const f = Math.cos(a.yaw), g = Math.sin(a.yaw), v = a.speed * a.len; let top = 0, X = 0, Z = 0;
        for (const t of [0.5, 1]) { const r = (0.12 + a.len * 0.5 + v * 0.5) * t, x = a.x + f * r, z = a.z + g * r, w = clamp((0.2 - nav.roofAt(x, z)) / 0.2, 0, 1.5); if (!w || !roofOut(x, z)) continue; let px = hit.x, pz = hit.z; const into = px * f + pz * g; if (into < -0.6) { const s = -g * (a.wx || 0) + f * (a.wz || 0) > 0 ? 1 : -1; px += -g * s * 0.9; pz += f * s * 0.9; } X += px * w; Z += pz * w; top = Math.max(top, w); }
        if (top) { a.wx += X * 1.3; a.wz += Z * 1.3; const m = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= m; a.wy /= m; a.wz /= m; a.ws *= 1 - 0.35 * Math.min(1, top); }
      }
      const f = Math.cos(a.yaw), g = Math.sin(a.yaw), v = a.speed * a.len, look = 0.2 + a.len * 0.5 + v * 0.7, l = gather(a, a.x + f * look * 0.4, a.y, a.z + g * look * 0.4, look + a.len * 0.5 + 0.1); if (!l.length || a.steep > 0.7) return;
      let X = 0, Y = 0, Z = 0, top = 0; const need = a.len * 0.2 + 0.09;
      for (const t of [0.45, 1]) {
        const x = a.x + f * look * t, y = a.y + a.wy * look * t * 0.4, z = a.z + g * look * t; let b = -1, bd = need; for (const i of l) { const d = away(i, x, y, z); if (d < bd) { bd = d; b = i; } } if (b < 0) continue;
        away(b, x, y, z); const m = Math.hypot(e[0], e[1], e[2]) || 1e-6, w = (1 - Math.max(0, bd) / need) * (t < 1 ? 1.5 : 1); let px = e[0] / m, py = e[1] / m, pz = e[2] / m;
        const into = px * f + pz * g; if (into < -0.6) { const o = S.subarray(b * 7, b * 7 + 7), c = ((o[0] + o[3]) / 2 - a.x) * -g + ((o[2] + o[5]) / 2 - a.z) * f, u = c > 0.03 ? -1 : c < -0.03 ? 1 : a.hand; px += -g * u * 0.9; pz += f * u * 0.9; } // head-on: round the nearer edge
        X += px * w; Y += py * w; Z += pz * w; top = Math.max(top, w);
      }
      if (!top) return; a.wx += X * 1.8; a.wz += Z * 1.8; if (!a.low) a.wy += Y * 1.1; const m = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= m; a.wy = clamp(a.wy / m, -0.75, 0.75); a.wz /= m; a.ws *= 1 - 0.35 * clamp(top, 0, 1);
      if (a.esc > 0) { const c = -g * X + f * Z; a.escYaw += (Math.sign(c) || a.hand) * 0.35 * Math.min(1, top); }
    },
    /** Moves a body out of the leaves, softly over a few frames. */
    push(a, dt) {
      if (a.low && nav) struggle(a, dt); const w = (a.shift ||= [0, 0, 0]); let x = 0, y = 0, z = 0, d = -1, v = 0;
      if (a.low && nav) { ({ d, x, y, z } = below(a)); if (d > -SKIN) v = Math.min((d + SKIN) * 14, Math.max(0.6, a.speed * a.len * 1.5)); }
      if (!v && a.leafs?.length) {
        pose(a); ({ d, x, y, z } = contact(a));
        if (d > -SKIN) { if (a.low) { y = 0; const l = Math.hypot(x, z); if (l < 0.35) { x = -Math.sin(a.yaw) * a.hand; z = Math.cos(a.yaw) * a.hand; } else { x /= l; z /= l; } } v = Math.min((d + SKIN) * 16, Math.max(1.2, a.speed * a.len * 1.1)); }
      }
      if (a.wriggle > 0) { v *= 0.12; d = -1; }
      if (!v && !w[0] && !w[1] && !w[2]) return;
      const k = 1 - Math.exp(-dt * (v ? 22 : 14)); w[0] += (x * v - w[0]) * k; w[1] += (y * v - w[1]) * k; w[2] += (z * v - w[2]) * k; if (!v && Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) < 1e-3) w[0] = w[1] = w[2] = 0;
      a.x += w[0] * dt; a.y += w[1] * dt; a.z += w[2] * dt;
      if (d > 0) { a.yr += clamp(-Math.sin(a.yaw) * x + Math.cos(a.yaw) * z, -1, 1) * dt * 10; const into = Math.cos(a.yaw) * x + Math.sin(a.yaw) * z; if (into < -0.4) a.speed *= Math.exp(-dt * 7 * -into); } // slides along, slower when head-on
    },
    /** How deep the drawn body sits in a leaf, for the tests. */
    depth(a) { gather(a, a.x, a.y, a.z, a.len + 0.1); if (!a.leafs.length) return 0; pose(a); return Math.max(0, contact(a).d); },
  };
}
