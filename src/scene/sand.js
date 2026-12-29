// The ground as loose matter: a live height offset over the tank floor that can be dug, pushed and heaped, and slides
// when it stands too steep. Plain numbers only; substrate.js draws it. World units, cells of about a centimetre.
export const SIZE = [256, 96], SPAN = [24, 9]; // u = (x + 12) / 24, v = (z + 4.5) / 9
export const SLOPE = { sand: Math.tan((33 * Math.PI) / 180), gravel: Math.tan((38 * Math.PI) / 180), soil: Math.tan((45 * Math.PI) / 180) };
const [W, H] = SIZE, CX = SPAN[0] / W, CZ = SPAN[1] / H, AREA = CX * CZ, KINDS = ['sand', 'gravel', 'soil'];
const DEEP = 0.5, STILL = 0.0006, FAR = 0.6; // most a cell may sink or rise; excess height that no longer moves; furthest a loose stone gets from its first place
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([i, j]) => [i, j, i + j * W, Math.hypot(i * CX, j * CZ)]);

/** at(x, z) describes the resting ground: { y, edge: distance to the sand path (negative on it), gap: distance to stone and wood, land: distance inside the terrace }. */
export function createSand(at) {
  const n = W * H, rest = new Float64Array(n), off = new Float64Array(n), fresh = new Float32Array(n), lo = new Float32Array(n), hi = new Float32Array(n), kind = new Uint8Array(n), steep = new Float32Array(n);
  const drift = new Float32Array(n * 2); // how far the loose stones that first lay in a cell have been moved: x, z
  const keeps = new Uint8Array(n); // built on purpose: does not fade
  for (let j = 0, c = 0; j < H; j++) for (let i = 0; i < W; i++, c++) {
    const x = (i + 0.5) * CX - SPAN[0] / 2, z = (j + 0.5) * CZ - SPAN[1] / 2, g = at(x, z), pane = clamp((Math.min(SPAN[0] / 2 - Math.abs(x), SPAN[1] / 2 - Math.abs(z)) - 0.3) * 0.5, 0, DEEP);
    rest[c] = g.y; kind[c] = g.edge > 0.1 ? 2 : g.edge > -0.3 ? 1 : 0;
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; steep[c] = SLOPE[KINDS[kind[c]]] * (0.86 + 0.14 * (s - Math.floor(s))); // no two grains lie alike, so edges stay ragged
    hi[c] = Math.min(pane, clamp((0.3 - g.land) * 1.6, 0, DEEP));
    lo[c] = -Math.min(pane, clamp((g.gap - 0.05) * 1.2, 0, DEEP), clamp(-g.land * 0.7, 0, DEEP), Math.max(0, g.y - 0.07)); // stone and wood keep their footing, and the floor glass stays covered
  }
  // How much further than at rest a cell may stand above each neighbour: up to the natural slope, or not at all where it rested steeper.
  const room = new Float32Array(n * 8), REL = Int32Array.from(NEAR, (k) => k[2]);
  for (let c = 0; c < n; c++) for (let k = 0; k < 8; k++) { const [a, b, d, run] = NEAR[k], i = (c % W) + a, j = ((c / W) | 0) + b; if (i >= 0 && i < W && j >= 0 && j < H) room[c * 8 + k] = Math.max(0, steep[c] * run - rest[c] + rest[c + d]) + STILL; }
  let list = new Uint32Array(n), next = new Uint32Array(n), len = 0, cur = 0, more = 0, clock = 0; const queued = new Uint8Array(n);
  const aged = new Uint32Array(n), old = new Uint8Array(n); let nOld = 0;
  const dirty = new Uint32Array(n), isDirty = new Uint8Array(n); let nDirty = 0;
  const wake = (c) => { if (!queued[c]) { queued[c] = 1; next[more++] = c; } };
  const mark = (c) => { if (!isDirty[c]) { isDirty[c] = 1; dirty[nDirty++] = c; } if (!old[c]) { old[c] = 1; aged[nOld++] = c; } };
  const stir = (c) => { mark(c); wake(c); for (let k = 0; k < 8; k++) wake(c + REL[k]); }; // cells that change are never at the border of the map: the panes keep 0.3 clear
  /** Calls f(cell, distance / r) for the cells whose centre lies within reach * r. */
  const disc = (x, z, r, reach, f) => {
    const R = r * reach, u = (x + SPAN[0] / 2) / CX - 0.5, v = (z + SPAN[1] / 2) / CZ - 0.5;
    for (let j = Math.max(0, Math.ceil(v - R / CZ)); j <= Math.min(H - 1, v + R / CZ); j++) for (let i = Math.max(0, Math.ceil(u - R / CX)); i <= Math.min(W - 1, u + R / CX); i++) {
      const d = Math.hypot((i - u) * CX, (j - v) * CZ) / r; if (d <= reach) f(j * W + i, d);
    }
  };
  const bowl = (d) => (d < 1 ? (1 - d * d) ** 2 : 0), rim = (d) => Math.exp(-(((d - 1.2) / 0.24) ** 2));
  const turn = (c, k, lasting) => { fresh[c] = Math.max(fresh[c], Math.min(1, k)); if (lasting) keeps[c] = 1; };
  /** Takes a bowl out of the ground. Returns the volume, in cells times height. */
  const take = (x, z, r, depth, lasting) => { let v = 0; disc(x, z, r, 1, (c, d) => { const t = Math.min(depth * bowl(d), off[c] - lo[c]); if (t > 0) { off[c] -= t; v += t; turn(c, bowl(d) * 1.6, lasting); stir(c); } }); return v; };
  /** Lays a volume down with the given profile, wherever there is room. Returns what found none. */
  const lay = (x, z, r, reach, shape, v, lasting) => {
    for (let k = 0; k < 4 && v > 1e-12; k++) {
      let sum = 0; disc(x, z, r, reach, (c, d) => { if (hi[c] > off[c]) sum += shape(d); }); if (!sum) break;
      const each = v / sum; disc(x, z, r, reach, (c, d) => { const t = Math.min(each * shape(d), hi[c] - off[c], v); if (t > 0) { off[c] += t; v -= t; turn(c, shape(d), lasting); stir(c); } });
    }
    return v;
  };
  /** The same, spreading further and further until all of it lies somewhere. */
  const drop = (x, z, r, v, lasting) => { for (let k = 0; k < 7 && v > 1e-12; k++, r *= 1.7) v = lay(x, z, r, 1, bowl, v, lasting); return v; };
  /** Loose stones that now lie within r are rolled out towards the rim, share k of the way, and ahead along (fx, fz). There they stay. */
  const roll = (x, z, r, k, fx = 0, fz = 0) => disc(x, z, r, 1.2 + FAR / r, (c) => {
    const i = c * 2, hx = ((c % W) + 0.5) * CX - SPAN[0] / 2, hz = (((c / W) | 0) + 0.5) * CZ - SPAN[1] / 2, px = hx + drift[i] - x, pz = hz + drift[i + 1] - z, d = Math.hypot(px, pz); if (d > r * 1.2) return;
    let ax = px + fx * r * 0.8, az = pz + fz * r * 0.8; const l = Math.hypot(ax, az); if (l < 1e-4) return;
    const t = ((r * 1.2 - d) * k) / l; ax = drift[i] + ax * t; az = drift[i + 1] + az * t;
    if (Math.hypot(ax, az) > FAR || lo[cellAt(hx + ax, hz + az)] > -0.01) return; // never against stone, wood or glass
    drift[i] = ax; drift[i + 1] = az; if (!isDirty[c]) { isDirty[c] = 1; dirty[nDirty++] = c; }
  });
  const wide = (r) => Math.max(r, 1.6 * CX); // a smaller bowl would fall between the cells
  const cellAt = (x, z) => clamp(Math.floor((x + SPAN[0] / 2) / CX), 0, W - 1) + W * clamp(Math.floor((z + SPAN[1] / 2) / CZ), 0, H - 1);
  const between = (A, x, z) => {
    const u = clamp((x + SPAN[0] / 2) / CX - 0.5, 0, W - 1.001), v = clamp((z + SPAN[1] / 2) / CZ - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, c = j * W + i;
    return (A[c] * (1 - a) + A[c + 1] * a) * (1 - b) + (A[c + W] * (1 - a) + A[c + W + 1] * a) * b;
  };

  const sand = {
    size: SIZE, off, fresh, drift, rest, kinds: kind, slopes: steep, lo, hi,
    /** Height offset at a point, exactly as the texture shows it. */
    offset: (x, z) => between(off, x, z),
    /** The live surface as it is drawn, ripples and all. */
    surface: (x, z) => between(rest, x, z) + between(off, x, z),
    /** 'sand', 'gravel' or 'soil'; null where nothing can be dug. */
    kind(x, z) { if (Math.abs(x) > SPAN[0] / 2 || Math.abs(z) > SPAN[1] / 2) return null; const c = cellAt(x, z); return lo[c] > -0.01 ? null : KINDS[kind[c]]; },
    /** Takes a bowl of radius r out and lays it around as a rim. Returns the volume moved. */
    dig(x, z, r, depth) {
      const R = wide(r), D = (depth * r) / R, lasting = depth >= 0.1, v = take(x, z, R, D, lasting); if (!v) return 0;
      roll(x, z, R, Math.min(0.85, depth * 4));
      drop(x, z, R, lay(x, z, R, 1.8, rim, v, lasting), lasting); return v * AREA;
    },
    /** Shoves the top layer, `amount` thick and 2 r wide, along (dx, dz). What is carried ends up ahead, a little of it at the sides. */
    push(x, z, dx, dz, r, amount) {
      const R = wide(r), len = Math.hypot(dx, dz); if (!len || !(amount > 0)) return 0;
      const steps = Math.ceil(len / (R * 0.4)), D = (amount * r / R) * (len / steps / (1.067 * R)), lasting = amount >= 0.1, sx = -dz / len, sz = dx / len; let v = 0, all = 0;
      for (let i = 0; i < steps; i++) {
        const k = (i + 0.5) / steps, px = x + dx * k, pz = z + dz * k, t = take(px, pz, R, D, lasting); all += t; v += t;
        if (t) roll(px, pz, R, Math.min(0.6, amount * 4), dx / len, dz / len);
        for (const s of [1.15, -1.15]) { const side = t * 0.12; v += drop(px + sx * R * s, pz + sz * R * s, R * 0.5, side, lasting) - side; }
      }
      drop(x + dx + (dx / len) * R * 0.6, z + dz + (dz / len) * R * 0.6, R, v, lasting); return all * AREA;
    },
    /** Pours a heap of radius r and height `amount`. Returns the volume that was added. */
    fill(x, z, r, amount) {
      const R = wide(r); let v = 0; disc(x, z, R, 1, (c, d) => { v += amount * bowl(d); }); v *= Math.min(1, (r / R) ** 2);
      return (v - drop(x, z, R, v, amount >= 0.1)) * AREA;
    },
    volume() { let v = 0; for (let c = 0; c < n; c++) v += off[c]; return v * AREA; },
    get busy() { return len - cur + more; },
    /** One frame of sliding, bounded in cost, and the slow fading of small marks. */
    step(dt) {
      for (let pass = 0, left = 4000; pass < 3 && left > 0; pass++) {
        if (cur >= len) { if (!more) break; [list, next] = [next, list]; len = more; cur = 0; more = 0; for (let i = 0; i < len; i++) queued[list[i]] = 0; }
        for (; cur < len && left > 0; cur++, left--) {
          const c = list[pass & 1 ? cur : len - 1 - cur], r = c * 8; if (off[c] <= lo[c]) continue; let moved = false; // either end first, so that nothing drifts one way
          for (let k = 0; k < 8; k++) {
            const e = c + REL[k], over = off[c] - off[e] - room[r + k]; if (over <= 0) continue;
            const t = Math.min(over * 0.035 + 0.00006, off[c] - lo[c], hi[e] - off[e]); if (t <= 1e-6) continue;
            off[c] -= t; off[e] += t; moved = true; if (keeps[c]) keeps[e] = 1;
            fresh[e] = Math.max(fresh[e], Math.min(0.8, t * 250)); stir(e);
          }
          if (moved) stir(c);
        }
        if (cur < len) { // the rest waits for the next frame; keep what is unread in front, whichever end was read
          if (pass & 1) list.copyWithin(0, cur, len);
          len -= cur; cur = 0;
        }
      }
      if (!nOld || (clock += dt) < 1) return;
      const pale = Math.exp(-clock / 140), k = Math.min(0.2, clock * 0.0035); clock = 0;
      for (let q = nOld - 1; q >= 0; q--) {
        const c = aged[q], i = c % W, j = (c / W) | 0; let live = fresh[c] > 0.01;
        if (fresh[c]) { fresh[c] = live ? fresh[c] * pale : 0; if (!isDirty[c]) { isDirty[c] = 1; dirty[nDirty++] = c; } }
        if (!keeps[c]) for (let m = 0; m < 4; m++) { // small marks spread out flat; the volume stays
          const N = NEAR[m], a = i + N[0], b = j + N[1]; if (a < 0 || a >= W || b < 0 || b >= H) continue;
          const e = c + N[2], d = off[c] - off[e]; if (d < 0.0004 || keeps[e]) continue;
          const t = Math.min(d * k, off[c] - lo[c], hi[e] - off[e]); if (t <= 0) continue;
          off[c] -= t; off[e] += t; live = true; mark(c); mark(e);
        }
        if (!live) { old[c] = 0; aged[q] = aged[--nOld]; }
      }
    },
    /** Hands every cell that changed since the last call to f(cell, offset, fresh, drift x, drift z). Returns whether there was any. */
    flush(f) { const any = nDirty > 0; for (let i = 0; i < nDirty; i++) { const c = dirty[i]; isDirty[c] = 0; f(c, off[c], fresh[c], drift[c * 2], drift[c * 2 + 1]); } nDirty = 0; return any; },
  };
  return sand;
}
