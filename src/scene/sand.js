// The ground as loose matter: a live height offset over the tank floor that can be dug, pushed and heaped, and slides
// when it stands too steep. A single faint mark blurs away within minutes, but passes in one place
// add up until they last, so a favourite path wears into a groove. Steep flanks creep, the current rounds what stands
// proud and fills hollows, and no matter is ever lost. Plain numbers only; substrate.js draws it. World units, cells of about a centimetre.
import { noise3 } from '../core/noise.js';

export const SIZE = [256, 96], SPAN = [24, 9]; // u = (x + 12) / 24, v = (z + 4.5) / 9
export const SLOPE = { sand: Math.tan((33 * Math.PI) / 180), gravel: Math.tan((38 * Math.PI) / 180), soil: Math.tan((45 * Math.PI) / 180) };
const [W, H] = SIZE, CX = SPAN[0] / W, CZ = SPAN[1] / H, AREA = CX * CZ, KINDS = ['sand', 'gravel', 'soil'];
const DEEP = 0.5, STILL = 0.0006, FAR = 0.6, // most a cell may sink or rise; excess height that no longer moves; furthest a loose stone gets from its first place
  TRICKLE = 0.035, ROLL = 0.3, // how fast the seen ground sinks or rises, and a loose stone is seen to roll, units per second
  LEAN = 0.38, CREEP = 0.0003, PALE = 420, ROLLS = 0.42; // slope at which creep stops and its share per second; seconds until turned ground looks like the rest; slope on which a loose stone rolls
// By kind (sand, gravel, soil): how fast handling makes a mark last, per unit of depth moved; share of an unworn mark that spreads per second; the same for the current, which reaches worn ground too.
const HOLD = [12, 18, 26], BLUR = [0.004, 0.002, 0.0008], DRIFT = [0.00001, 0, 0.000002], FORGET = 1500; // FORGET: seconds in which half worn ground loses its memory
const REACH = 0.24, LEVEL = 0.09, EVEN = 0.0004; // what digging alone can sink or heap; from about this height on the ground evens out, and its share per second: small marks last, big trenches fill again
const FORMAT = 0x44534e31, HEAD = 12; // saved ground: mark and version, print of the layout, number of cells; one bit for every cell; five bytes for each changed one
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([i, j]) => [i, j, i + j * W, Math.hypot(i * CX, j * CZ)]);

/** With `lag` the ground that is seen and walked on follows what was moved: no patch ever drops as one, it trickles after, every cell at a pace of its own.
 * at(x, z) describes the resting ground: { y, edge: distance to the sand path (negative on it), gap: distance to stone and wood, land: distance inside the terrace }. */
export function createSand(at, lag = false) {
  const n = W * H, rest = new Float64Array(n), off = new Float64Array(n), fresh = new Float32Array(n), lo = new Float32Array(n), hi = new Float32Array(n), kind = new Uint8Array(n), steep = new Float32Array(n);
  const drift = new Float32Array(n * 2); // how far the loose stones that first lay in a cell have been moved: x, z
  const wear = new Float32Array(n); // 0: marks here blur away, 1: they last
  let print = 2166136261; // of the resting ground, so that saved grooves only return to the layout they were dug in
  const ragged = new Float32Array(n); // no stroke is a clean circle
  for (let j = 0, c = 0; j < H; j++) for (let i = 0; i < W; i++, c++) {
    const x = (i + 0.5) * CX - SPAN[0] / 2, z = (j + 0.5) * CZ - SPAN[1] / 2, g = at(x, z), pane = clamp((Math.min(SPAN[0] / 2 - Math.abs(x), SPAN[1] / 2 - Math.abs(z)) - 0.3) * 0.5, 0, DEEP);
    rest[c] = g.y; kind[c] = g.edge > 0.1 ? 2 : g.edge > -0.3 ? 1 : 0;
    ragged[c] = 0.76 + 0.34 * noise3(x * 2.7, 7, z * 2.7) + 0.14 * noise3(x * 8.3, 3, z * 8.3);
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; steep[c] = SLOPE[KINDS[kind[c]]] * (0.86 + 0.14 * (s - Math.floor(s))); // no two grains lie alike, so edges stay ragged
    hi[c] = Math.min(pane, clamp((0.3 - g.land) * 1.6, 0, DEEP));
    lo[c] = -Math.min(pane, clamp((g.gap - 0.05) * 1.2, 0, DEEP), clamp(-g.land * 0.7, 0, DEEP), Math.max(0, g.y - 0.07)); // stone and wood keep their footing, and the floor glass stays covered
  }
  for (let c = 0; c < n; c++) print = Math.imul(print ^ (Math.round(rest[c] * 50) * 4 + kind[c]), 16777619) >>> 0;
  // How much further than at rest a cell may stand above each neighbour: up to the natural slope, or not at all where it rested steeper.
  const room = new Float32Array(n * 8), REL = Int32Array.from(NEAR, (k) => k[2]);
  for (let c = 0; c < n; c++) for (let k = 0; k < 8; k++) { const [a, b, d, run] = NEAR[k], i = (c % W) + a, j = ((c / W) | 0) + b; if (i >= 0 && i < W && j >= 0 && j < H) room[c * 8 + k] = Math.max(0, steep[c] * run - rest[c] + rest[c + d]) + STILL; }
  let list = new Uint32Array(n), next = new Uint32Array(n), len = 0, cur = 0, more = 0, due = 0, sweep = 0, stone = 0, touched = false, urgent = false; const queued = new Uint8Array(n);
  const aged = new Uint32Array(n), old = new Uint8Array(n); let nOld = 0;
  const dirty = new Uint32Array(n), isDirty = new Uint8Array(n); let nDirty = 0;
  const wake = (c) => { if (!queued[c]) { queued[c] = 1; next[more++] = c; } };
  // What is seen: the same arrays without lag, else followers of them.
  const seenOff = lag ? new Float64Array(n) : off, seenFresh = lag ? new Float32Array(n) : fresh, seenDrift = lag ? new Float32Array(n * 2) : drift;
  const late = new Uint32Array(n), isLate = new Uint8Array(n), pace = new Float32Array(n).fill(1); let nLate = 0, luck = 1;
  const chance = () => (luck = (luck * 16807) % 2147483647) / 2147483647;
  const draw = (c) => { if (!isDirty[c]) { isDirty[c] = 1; dirty[nDirty++] = c; } };
  const show = (c) => { draw(c); if (lag && !isLate[c]) { isLate[c] = 1; late[nLate++] = c; } };
  const follow = (dt) => {
    for (let i = nLate - 1; i >= 0; i--) {
      const c = late[i], a = c * 2, gap = off[c] - seenOff[c], g = Math.abs(gap), gx = drift[a] - seenDrift[a], gz = drift[a + 1] - seenDrift[a + 1], far = Math.hypot(gx, gz), up = fresh[c] - seenFresh[c];
      if (chance() < dt * 5) pace[c] = 0.12 + 1.9 * chance() ** 1.6; // it stops and starts
      const k = pace[c] * dt; seenOff[c] = g < 2e-5 ? off[c] : seenOff[c] + gap * Math.min(1, k * 4, ((TRICKLE + g * 0.6) * k) / g);
      const m = far < 2e-4 ? 1 : Math.min(1, dt * 5, (dt * (ROLL + far)) / far); seenDrift[a] += gx * m; seenDrift[a + 1] += gz * m; if (m === 1) { seenDrift[a] = drift[a]; seenDrift[a + 1] = drift[a + 1]; }
      seenFresh[c] = up < 0.01 ? fresh[c] : seenFresh[c] + up * Math.min(1, dt * 3);
      draw(c); if (g > 2e-4 || far > 1e-3) urgent = true;
      if (seenOff[c] === off[c] && m === 1 && seenFresh[c] === fresh[c]) { isLate[c] = 0; late[i] = late[--nLate]; }
    }
  };
  const mark = (c) => { touched = urgent = true; show(c); if (!old[c]) { old[c] = 1; aged[nOld++] = c; } };
  const stir = (c) => { mark(c); wake(c); for (let k = 0; k < 8; k++) wake(c + REL[k]); }; // cells that change are never at the border of the map: the panes keep 0.3 clear
  /** Calls f(cell, distance / r) for the cells whose centre lies within reach * r. */
  const disc = (x, z, r, reach, f) => {
    const R = r * reach * 1.32, u = (x + SPAN[0] / 2) / CX - 0.5, v = (z + SPAN[1] / 2) / CZ - 0.5;
    for (let j = Math.max(0, Math.ceil(v - R / CZ)); j <= Math.min(H - 1, v + R / CZ); j++) for (let i = Math.max(0, Math.ceil(u - R / CX)); i <= Math.min(W - 1, u + R / CX); i++) {
      const c = j * W + i, d = (Math.hypot((i - u) * CX, (j - v) * CZ) / r) * ragged[c]; if (d <= reach) f(c, d);
    }
  };
  const bowl = (d) => (d < 1 ? (1 - d * d) ** 2 : 0), rim = (d) => Math.exp(-(((d - 1.2) / 0.24) ** 2));
  const work = (c, t) => { wear[c] = Math.min(1, wear[c] + t * HOLD[kind[c]]); };
  const turn = (c, k) => { fresh[c] = Math.max(fresh[c], Math.min(1, k)); };
  // The deeper a spot is dug already, the less comes out of it, and the higher it is heaped, the less stays on it: hours of work cannot empty or flood it.
  const gives = (c) => { const m = Math.min(REACH, -lo[c]); return clamp((2 * (m + off[c])) / m, 0, 1); }, holds = (c) => { const m = Math.min(REACH, hi[c]); return m > off[c] ? Math.min(1, (2 * (m - off[c])) / m) : 0; };
  /** Takes a bowl out of the ground. Returns the volume, in cells times height. */
  const take = (x, z, r, depth) => { let v = 0; disc(x, z, r, 1, (c, d) => { const t = lo[c] < 0 ? Math.min(depth * bowl(d) * gives(c), off[c] - lo[c]) : 0; if (t > 0) { off[c] -= t; v += t; work(c, t); turn(c, bowl(d) * Math.min(1, depth * 25)); stir(c); } }); return v; };
  /** Lays a volume down with the given profile, wherever there is room. Returns what found none. */
  const lay = (x, z, r, reach, shape, v) => {
    for (let k = 0; k < 4 && v > 1e-12; k++) {
      let sum = 0; disc(x, z, r, reach, (c, d) => { sum += shape(d) * holds(c); }); if (!sum) break;
      const each = v / sum; disc(x, z, r, reach, (c, d) => { const t = Math.min(each * shape(d) * holds(c), hi[c] - off[c], v); if (t > 0) { off[c] += t; v -= t; work(c, t); turn(c, shape(d) * Math.min(1, t * 60)); stir(c); } });
    }
    return v;
  };
  /** The same, spreading further and further until all of it lies somewhere. */
  const drop = (x, z, r, v) => { for (let k = 0; k < 7 && v > 1e-12; k++, r *= 1.7) v = lay(x, z, r, 1, bowl, v); return v; };
  /** Loose stones that now lie within r are rolled out towards the rim, share k of the way, and ahead along (fx, fz). There they stay. */
  const roll = (x, z, r, k, fx = 0, fz = 0) => disc(x, z, r, 1.2 + FAR / r, (c) => {
    const i = c * 2, hx = ((c % W) + 0.5) * CX - SPAN[0] / 2, hz = (((c / W) | 0) + 0.5) * CZ - SPAN[1] / 2, px = hx + drift[i] - x, pz = hz + drift[i + 1] - z, d = Math.hypot(px, pz); if (d > r * 1.2) return;
    let ax = px + fx * r * 0.8, az = pz + fz * r * 0.8; const l = Math.hypot(ax, az); if (l < 1e-4) return;
    const t = ((r * 1.2 - d) * k) / l; ax = drift[i] + ax * t; az = drift[i + 1] + az * t;
    if (Math.hypot(ax, az) > FAR || lo[cellAt(hx + ax, hz + az)] > -0.01) return; // never against stone, wood or glass
    drift[i] = ax; drift[i + 1] = az; show(c); touched = urgent = true;
  });
  const wide = (r) => Math.max(r, 1.6 * CX); // a smaller bowl would fall between the cells
  const cellAt = (x, z) => clamp(Math.floor((x + SPAN[0] / 2) / CX), 0, W - 1) + W * clamp(Math.floor((z + SPAN[1] / 2) / CZ), 0, H - 1);
  const between = (A, x, z) => {
    const u = clamp((x + SPAN[0] / 2) / CX - 0.5, 0, W - 1.001), v = clamp((z + SPAN[1] / 2) / CZ - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, c = j * W + i;
    return (A[c] * (1 - a) + A[c + 1] * a) * (1 - b) + (A[c + W] * (1 - a) + A[c + W + 1] * a) * b;
  };
  const catchUp = () => { while (nLate) { const c = late[--nLate], a = c * 2; isLate[c] = 0; seenOff[c] = off[c]; seenFresh[c] = fresh[c]; seenDrift[a] = drift[a]; seenDrift[a + 1] = drift[a + 1]; } }; // at once: a ground laid afresh or brought back

  const sand = {
    size: SIZE, off, wear, fresh, drift, rest, kinds: kind, slopes: steep, lo, hi,
    /** Height offset at a point, exactly as the texture shows it. */
    offset: (x, z) => between(seenOff, x, z),
    /** The live surface as it is drawn, ripples and all. */
    surface: (x, z) => between(rest, x, z) + between(seenOff, x, z),
    /** 'sand', 'gravel' or 'soil'; null where nothing can be dug. */
    kind(x, z) { if (Math.abs(x) > SPAN[0] / 2 || Math.abs(z) > SPAN[1] / 2) return null; const c = cellAt(x, z); return lo[c] > -0.01 ? null : KINDS[kind[c]]; },
    /** Takes a bowl of radius r out and lays it around as a rim. Returns the volume moved. */
    dig(x, z, r, depth) {
      const R = wide(r), D = (depth * r) / R, v = take(x, z, R, D); if (!v) return 0;
      roll(x, z, R, Math.min(0.85, depth * 4));
      drop(x, z, R, lay(x, z, R, 1.8, rim, v)); return v * AREA;
    },
    /** Shoves the top layer, `amount` thick and 2 r wide, along (dx, dz). What is carried ends up ahead, a little of it at the sides. */
    push(x, z, dx, dz, r, amount) {
      const R = wide(r), len = Math.hypot(dx, dz); if (!len || !(amount > 0)) return 0;
      const steps = Math.ceil(len / (R * 0.4)), D = (amount * r / R) * (len / steps / (1.067 * R)), sx = -dz / len, sz = dx / len; let v = 0, all = 0;
      for (let i = 0; i < steps; i++) {
        const k = (i + 0.5) / steps, px = x + dx * k, pz = z + dz * k, t = take(px, pz, R, D); all += t; v += t;
        if (t) roll(px, pz, R, Math.min(0.6, amount * 4), dx / len, dz / len);
        for (const s of [1.15, -1.15]) { const side = t * 0.12; v += drop(px + sx * R * s, pz + sz * R * s, R * 0.5, side) - side; }
      }
      drop(x + dx + (dx / len) * R * 0.6, z + dz + (dz / len) * R * 0.6, R, v); return all * AREA;
    },
    /** Pours a heap of radius r and height `amount`. Returns the volume that was added. */
    fill(x, z, r, amount) {
      const R = wide(r); let v = 0; disc(x, z, R, 1, (c, d) => { v += amount * bowl(d); }); v *= Math.min(1, (r / R) ** 2);
      return (v - drop(x, z, R, v)) * AREA;
    },
    volume() { let v = 0; for (let c = 0; c < n; c++) v += off[c]; return v * AREA; },
    /** Something moved since the last flush; false if only the colour of old marks has faded a little. */
    get urgent() { return urgent; },
    get busy() { return len - cur + more; },
    /** One frame of sliding, bounded in cost, and a slow round over old marks and loose stones. */
    step(dt) {
      for (let pass = 0, left = 4000; pass < 3 && left > 0; pass++) {
        if (cur >= len) { if (!more) break; [list, next] = [next, list]; len = more; cur = 0; more = 0; for (let i = 0; i < len; i++) queued[list[i]] = 0; }
        for (; cur < len && left > 0; cur++, left--) {
          const c = list[pass & 1 ? cur : len - 1 - cur], r = c * 8; if (off[c] <= lo[c]) continue; let moved = false; // either end first, so that nothing drifts one way
          for (let k = 0; k < 8; k++) {
            const e = c + REL[k], over = off[c] - off[e] - room[r + k]; if (over <= 0) continue;
            const t = Math.min(over * 0.035 + 0.00006, off[c] - lo[c], hi[e] - off[e]); if (t <= 1e-6) continue;
            off[c] -= t; off[e] += t; moved = true;
            fresh[e] = Math.max(fresh[e], Math.min(0.5, t * 120)); stir(e);
          }
          if (moved) stir(c);
        }
        if (cur < len) { // the rest waits for the next frame; keep what is unread in front, whichever end was read
          if (pass & 1) list.copyWithin(0, cur, len);
          len -= cur; cur = 0;
        }
      }
      if (nLate) follow(dt);
      if (!touched) return;
      // Every changed cell is seen once a second, a few in each frame.
      for (due = Math.min(due + nOld * dt, nOld); due >= 1 && nOld; due--) {
        if (--sweep < 0 || sweep >= nOld) sweep = nOld - 1;
        const c = aged[sweep]; let live = fresh[c] > 0.01 || wear[c] > 0.01;
        if (wear[c] < 0.7) wear[c] *= Math.exp(-(1 - wear[c]) / FORGET);
        if (fresh[c]) { fresh[c] = live ? fresh[c] * Math.exp(-1 / PALE) : 0; show(c); }
        for (let m = 0; m < 4; m++) {
          const e = c + REL[m], step = off[c] - off[e], size = Math.abs(step); if (size < 0.0004) continue;
          const a = step > 0 ? c : e, b = step > 0 ? e : c, k = kind[a], worn = (wear[a] + wear[b]) / 2, big = clamp((Math.max(Math.abs(off[a]), Math.abs(off[b])) - LEVEL) * 10, 0, 3), share = old[e] ? 0.5 : 1; // a gives, b takes; where both are on the round, each does half
          const t = Math.min((size * (BLUR[k] * (1 - worn) ** 3 + DRIFT[k] + EVEN * big) + Math.max(0, size - LEAN * NEAR[m][3]) * CREEP) * share, off[a] - lo[a], hi[b] - off[b]); if (t <= 1e-9) continue;
          off[a] -= t; off[b] += t; if (size > room[a * 8 + (a === c ? m : m ^ 1)] + 2 * STILL) wake(a); // blurred too steep: it slides
          live = true; for (const q of [c, e]) show(q);
          if (!old[e]) { old[e] = 1; aged[nOld++] = e; }
        }
        if (!live) { old[c] = 0; aged[sweep] = aged[--nOld]; }
      }
      // A loose stone whose ground was dug away rolls down the slope, a little at a time, until it lies.
      for (let q = Math.ceil(n * Math.min(dt, 0.1) * 0.4); q--; ) {
        stone = (stone + 1) % n; if (lo[stone] > -0.01) continue;
        const i = stone * 2, hx = ((stone % W) + 0.5) * CX - SPAN[0] / 2 + drift[i], hz = (((stone / W) | 0) + 0.5) * CZ - SPAN[1] / 2 + drift[i + 1], c = cellAt(hx, hz), a = c - 1, b = c + 1, d = c - W, e = c + W;
        if (lo[c] > -0.01 || Math.abs(off[a]) + Math.abs(off[b]) + Math.abs(off[d]) + Math.abs(off[e]) < 0.03) continue;
        const gx = (rest[a] + off[a] - rest[b] - off[b]) / (2 * CX), gz = (rest[d] + off[d] - rest[e] - off[e]) / (2 * CZ), g = Math.hypot(gx, gz); if (g <= ROLLS) continue;
        const t = (Math.min(0.5, g - ROLLS) * CX) / g, ax = drift[i] + gx * t, az = drift[i + 1] + gz * t;
        if (Math.hypot(ax, az) > FAR || lo[cellAt(hx + gx * t, hz + gz * t)] > -0.01) continue;
        drift[i] = ax; drift[i + 1] = az; show(stone); urgent = true;
      }
    },
    /** Lays the ground afresh: level as it was at first, every loose stone back in its place. */
    reset() { for (let c = 0; c < n; c++) if (off[c] || wear[c] || fresh[c] || drift[c * 2] || drift[c * 2 + 1]) { off[c] = wear[c] = fresh[c] = drift[c * 2] = drift[c * 2 + 1] = 0; mark(c); } catchUp(); },
    /** The whole state of the ground in a few kilobytes: height, how lasting it is, and where the loose stones went. */
    save() {
      const cells = []; for (let c = 0; c < n; c++) if (Math.abs(off[c]) > 0.0002 || wear[c] > 0.01 || drift[c * 2] || drift[c * 2 + 1]) cells.push(c);
      const bytes = new Uint8Array(HEAD + n / 8 + cells.length * 5), view = new DataView(bytes.buffer); view.setUint32(0, FORMAT); view.setUint32(4, print); view.setUint32(8, cells.length);
      cells.forEach((c, i) => {
        const q = HEAD + n / 8 + i * 5; bytes[HEAD + (c >> 3)] |= 1 << (c & 7);
        view.setInt16(q, Math.round(off[c] * 60000)); view.setUint8(q + 2, Math.round(wear[c] * 255)); view.setInt8(q + 3, Math.round((drift[c * 2] / FAR) * 127)); view.setInt8(q + 4, Math.round((drift[c * 2 + 1] / FAR) * 127));
      });
      return bytes;
    },
    /** Puts a saved ground back in place of the present one. Returns false, and changes nothing, if the bytes are damaged or come from another layout. */
    load(bytes) {
      if (!(bytes instanceof Uint8Array) || bytes.length < HEAD + n / 8) return false;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), count = view.getUint32(8); let set = 0;
      for (let c = 0; c < n; c++) set += (bytes[HEAD + (c >> 3)] >> (c & 7)) & 1;
      if (view.getUint32(0) !== FORMAT || view.getUint32(4) !== print || set !== count || bytes.length !== HEAD + n / 8 + count * 5) return false;
      sand.reset();
      for (let c = 0, q = HEAD + n / 8; c < n; c++) if ((bytes[HEAD + (c >> 3)] >> (c & 7)) & 1) {
        off[c] = clamp(view.getInt16(q) / 60000, lo[c], hi[c]); wear[c] = view.getUint8(q + 2) / 255;
        drift[c * 2] = (view.getInt8(q + 3) / 127) * FAR; drift[c * 2 + 1] = (view.getInt8(q + 4) / 127) * FAR;
        q += 5; if (off[c]) stir(c); else mark(c);
      }
      catchUp();
      return true;
    },
    /** Time that went by unseen: whatever is sunk or heaped further than `most` slumps, by moving matter to its neighbours only, until it is not. */
    mend(most = 0.16) {
      const moved = new Uint8Array(n); let any = false;
      for (let pass = 0, busy = true; busy && pass < 600; pass++) {
        busy = false;
        for (let c = 0; c < n; c++) if (Math.abs(off[c]) > most) {
          busy = true; for (let k = 0; k < 4; k++) { const [i, j, d] = NEAR[k], x = (c % W) + i, z = ((c / W) | 0) + j; if (x < 0 || z < 0 || x >= W || z >= H) continue;
            const e = c + d, a = off[c] > off[e] ? c : e, b = a === c ? e : c, t = Math.min((off[a] - off[b]) * 0.12, off[a] - lo[a], hi[b] - off[b]); if (t > 1e-9) { off[a] -= t; off[b] += t; moved[a] = moved[b] = 1; any = true; } }
        } else if (moved[c] && (pass & 1)) { const e = c + 1 < n && (c + 1) % W ? c + 1 : c - 1, f = c + W < n ? c + W : c - W; for (const q of [e, f]) { const a = off[c] > off[q] ? c : q, b = a === c ? q : c, t = Math.min((off[a] - off[b]) * 0.12, off[a] - lo[a], hi[b] - off[b]); if (t > 1e-9) { off[a] -= t; off[b] += t; moved[q] = 1; } } }
      }
      for (let c = 0; c < n; c++) if (moved[c]) { if (hi[c] || lo[c]) stir(c); else mark(c); } if (any) catchUp(); return any;
    },
    /** Hands every cell that changed since the last call to f(cell, offset, fresh, drift x, drift z). Returns whether there was any. */
    flush(f) { const any = nDirty > 0; for (let i = 0; i < nDirty; i++) { const c = dirty[i]; isDirty[c] = 0; f(c, seenOff[c], seenFresh[c], seenDrift[c * 2], seenDrift[c * 2 + 1]); } nDirty = 0; urgent = false; return any; },
  };
  return sand;
}
