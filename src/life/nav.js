// What the animals know about the tank: a baked distance field, bed heights, plant density, open sand, and a graph of
// points on real surfaces for everything that walks, crawls or clings.
import { HALF, WATER_Y, TANK } from '../config.js';
import { VOL } from '../core/medium.js';
import { rng } from '../core/noise.js';

const C = 0.25, NX = Math.round(TANK.w / C) + 1, NY = Math.ceil(TANK.h / C) + 1, NZ = Math.round(TANK.d / C) + 1;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function createNav(world) {
  const { ground } = world, r = rng(4711);
  const sdf = new Float32Array(NX * NY * NZ), dens = new Float32Array(NX * NY * NZ);
  const B = 4, BX = TANK.w * B + 1, BZ = TANK.d * B + 1, bed = new Float32Array(BX * BZ), sand = new Float32Array(BX * BZ);
  for (let k = 0; k < BZ; k++) for (let i = 0; i < BX; i++) { const x = i / B - HALF.x, z = k / B - HALF.z; bed[i + BX * k] = world.sand?.surface && !ground.isLand(x, z) ? world.sand.surface(x, z) : ground.bed(x, z); sand[i + BX * k] = ground.pathEdge(x, z); }
  const plane = (f) => (x, z) => {
    const u = clamp((x + HALF.x) * B, 0, BX - 1.001), v = clamp((z + HALF.z) * B, 0, BZ - 1.001), i = u | 0, k = v | 0, a = u - i, b = v - k, q = i + BX * k;
    return (f[q] * (1 - a) + f[q + 1] * a) * (1 - b) + (f[q + BX] * (1 - a) + f[q + BX + 1] * a) * b;
  };
  const deep = world.litter?.deep; if (deep) for (let k = 0; k < BZ; k++) for (let i = 0; i < BX; i++) bed[i + BX * k] = Math.max(bed[i + BX * k], deep(i / B - HALF.x, k / B - HALF.z)); // still leaves are ground, see litter.js
  const bedAt = plane(bed), sandAt = plane(sand);
  const live = (x, z) => (world.sand?.surface && sandAt(x, z) < 0.3 ? Math.max(world.sand.surface(x, z), deep ? deep(x, z) : -9) : bedAt(x, z)); // the sand moves once it can be dug
  const bedTop = (x, z) => live(x, z) + clamp(0.006 + sandAt(x, z) * 0.2, 0.006, 0.03); // on top of the grains

  // Real hardscape surface, sampled; it corrects the coarse solid model wherever the sculpted meshes differ from it.
  const pts = world.scatterOnHard(9000, 99, (p) => Math.abs(p.x) < HALF.x - 0.05 && Math.abs(p.z) < HALF.z - 0.05 && p.y > 0 && p.y < TANK.h)
    .map(({ p, n }) => ({ x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, kind: 'hard' }));
  const G = 0.5, key = (x, y, z) => Math.floor((x + 13) / G) + 64 * (Math.floor((y + 1) / G) + 32 * Math.floor((z + 5) / G));
  const bucketize = (list) => { const m = new Map(); list.forEach((p, i) => { const k = key(p.x, p.y, p.z); (m.get(k) || m.set(k, []).get(k)).push(i); }); return m; };
  const near = (m, x, y, z, f, R = 1) => { for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const l = m.get(key(x + a * G, y + b * G, z + c * G)); if (l) for (const i of l) f(i); } };
  const hm = bucketize(pts);
  for (let k = 0, q = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, q++) {
    const x = i * C - HALF.x, y = j * C, z = k * C - HALF.z;
    let d = Math.max(-1.2, Math.min(3, world.solid(x, y, z)));
    if (d < 1.2) {
      let best = 0.55, sd = 9;
      near(hm, x, y, z, (n) => { const p = pts[n], dx = x - p.x, dy = y - p.y, dz = z - p.z, l = Math.hypot(dx, dy, dz); if (l < best) { best = l; const s = dx * p.nx + dy * p.ny + dz * p.nz; sd = Math.sign(s) * Math.max(Math.abs(s), l * 0.6); } });
      if (sd < 9) d = Math.min(d, sd);
    }
    // The land terrace is earth all the way down.
    if (ground.isLand(x, z)) d = Math.min(d, -Math.min(1.2, ground.landEdge(x, z)) + (y > ground.land(x, z) ? 9 : 0));
    sdf[q] = d;
    const a = clamp(((x + HALF.x) / TANK.w) * VOL.x | 0, 0, VOL.x - 1), b = clamp((y / TANK.h) * VOL.y | 0, 0, VOL.y - 1), c = clamp(((z + HALF.z) / TANK.d) * VOL.z | 0, 0, VOL.z - 1);
    dens[q] = Math.min(2, world.occ.dens[a + VOL.x * (b + VOL.y * c)]);
  }
  const vol = (f) => (x, y, z) => {
    const u = clamp((x + HALF.x) / C, 0, NX - 1.001), v = clamp(y / C, 0, NY - 1.001), w = clamp((z + HALF.z) / C, 0, NZ - 1.001);
    const i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, q = i + NX * (j + NY * k), s = NX, t = NX * NY;
    const l = (n) => f[n] * (1 - a) + f[n + 1] * a;
    return (l(q) * (1 - b) + l(q + s) * b) * (1 - c) + (l(q + t) * (1 - b) + l(q + t + s) * b) * c;
  };
  // Grass casts little shade, but it is there: as high as it stands, the water in it counts as planted.
  if (world.canopy) for (let k = 0, q = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, q++) { const x = i * C - HALF.x, y = j * C, z = k * C - HALF.z; if (y > WATER_Y || dens[q] > 0.35) continue; const b = bedAt(x, z), c = world.tallAt?.(x, z) ?? world.canopy(x, z, b); if (c !== null && c - b > 0.22 && c - b < 1.4 && y < c && y > b - C) dens[q] = Math.max(dens[q], 0.35); }
  const hard = vol(sdf), leaf = vol(dens);

  // ---- surface graph ----
  const nodes = [];
  const taken = new Map();
  const put = (p, gap) => { // thins the cloud to an even spacing per facing side
    let ok = true;
    near(taken, p.x, p.y, p.z, (i) => { const o = nodes[i]; if (o.nx * p.nx + o.ny * p.ny + o.nz * p.nz > 0.3 && Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) < gap) ok = false; });
    if (!ok) return;
    const k = key(p.x, p.y, p.z); (taken.get(k) || taken.set(k, []).get(k)).push(nodes.length);
    nodes.push({ ...p, id: nodes.length, algae: r(), next: [], wet: p.y < WATER_Y - 0.06 });
  };
  const clear = (p) => hard(p.x + p.nx * 0.2, p.y + p.ny * 0.2, p.z + p.nz * 0.2) > 0.03;
  for (const p of pts) if (p.y > bedAt(p.x, p.z) + 0.05 && clear(p)) put(p, 0.16);
  for (let x = -HALF.x + 0.15; x < HALF.x; x += 0.27) for (let z = -HALF.z + 0.15; z < HALF.z; z += 0.27) {
    const a = x + (r() - 0.5) * 0.2, b = z + (r() - 0.5) * 0.2;
    if (Math.abs(a) > HALF.x - 0.08 || Math.abs(b) > HALF.z - 0.08 || hard(a, bedAt(a, b) + 0.12, b) < 0.08) continue;
    const e = 0.12, gx = (bedAt(a - e, b) - bedAt(a + e, b)) / (2 * e), gz = (bedAt(a, b - e) - bedAt(a, b + e)) / (2 * e), l = Math.hypot(gx, 1, gz);
    put({ x: a, y: bedAt(a, b) + (sandAt(a, b) < 0 ? 0.006 : 0.035), z: b, nx: gx / l, ny: 1 / l, nz: gz / l, kind: 'bed', sand: sandAt(a, b) < 0 }, 0.16);
  }
  for (let x = -HALF.x + 0.15; x < 0; x += 0.24) for (let z = -HALF.z + 0.15; z < 1; z += 0.24) {
    const a = x + (r() - 0.5) * 0.15, b = z + (r() - 0.5) * 0.15; if (!ground.isLand(a, b) || ground.landEdge(a, b) < 0.12) continue;
    const y = ground.land(a, b); if (world.solid(a, y + 0.05, b) < 0.06 || y < WATER_Y + 0.05) continue;
    const n = ground.normal(ground.land, a, b, 0.12); put({ x: a, y, z: b, nx: n[0], ny: n[1], nz: n[2], kind: 'land' }, 0.16);
  }
  const pane = (x, y, z, nx, nz) => { if (y > bedAt(x, z) + 0.1 && hard(x + nx * 0.15, y, z + nz * 0.15) > 0.12) put({ x, y, z, nx, ny: 0, nz, kind: 'glass' }, 0.2); };
  for (let y = 0.3; y < WATER_Y + 0.5; y += 0.3) {
    for (let x = -HALF.x + 0.2; x < HALF.x - 0.1; x += 0.3) { pane(x, y, HALF.z - 0.004, 0, -1); pane(x, y, -HALF.z + 0.004, 0, 1); }
    for (let z = -HALF.z + 0.2; z < HALF.z - 0.1; z += 0.3) { pane(HALF.x - 0.004, y, z, -1, 0); pane(-HALF.x + 0.004, y, z, 1, 0); }
  }
  for (const a of nodes) {
    const c = [];
    near(taken, a.x, a.y, a.z, (i) => {
      const b = nodes[i]; if (b === a) return;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
      const dn = a.nx * b.nx + a.ny * b.ny + a.nz * b.nz;
      if (l < 0.5 && dn > -0.25 && Math.abs(dx * a.nx + dy * a.ny + dz * a.nz) < l * 0.85) c.push([l + (1 - dn) * 0.15, b]);
    });
    c.sort((p, q) => p[0] - q[0]);
    a.next = c.slice(0, 9).map((q) => q[1]);
  }
  for (const a of nodes) for (const b of a.next) if (!b.next.includes(a)) b.next.push(a);
  // Facet normals are noisy: walkers want the broad lie of the surface.
  for (let k = 0; k < 2; k++) {
    const m = nodes.map((a) => { let x = a.nx, y = a.ny, z = a.nz; for (const b of a.next) { const d = a.nx * b.nx + a.ny * b.ny + a.nz * b.nz; if (d > 0.3) { x += b.nx * 0.5; y += b.ny * 0.5; z += b.nz * 0.5; } } const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; });
    nodes.forEach((a, i) => { if (a.kind !== 'glass') [a.nx, a.ny, a.nz] = m[i]; });
  }
  // How evenly the surface lies around a point: long animals would bury their noses in creases.
  for (const a of nodes) { let f = 1; for (const b of a.next) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1; f = Math.min(f, 1 - Math.max(0, (dx * a.nx + dy * a.ny + dz * a.nz) / l), a.nx * b.nx + a.ny * b.ny + a.nz * b.nz); } a.flat = f; }
  for (const a of nodes) a.open = hard(a.x + a.nx * 0.55, a.y + a.ny * 0.55, a.z + a.nz * 0.55) > 0.3;
  // Islands smaller than a few dozen points would trap a walker.
  const comp = new Map(); let ci = 0;
  for (const a of nodes) if (!comp.has(a)) { const st = [a], all = []; comp.set(a, ci); while (st.length) { const x = st.pop(); all.push(x); for (const b of x.next) if (!comp.has(b)) { comp.set(b, ci); st.push(b); } } for (const x of all) x.island = all.length; ci++; }
  const good = nodes.filter((n) => n.island > 60 && n.next.length > 2);

  // Steps back to open water from every free cell, so nobody stays trapped behind a rock.
  const way = new Int16Array(NX * NY * NZ).fill(-1), W = Math.floor(WATER_Y / C), cellOf = (x, y, z) => clamp(Math.round((x + HALF.x) / C), 0, NX - 1) + NX * (clamp(Math.round(y / C), 0, NY - 1) + NY * clamp(Math.round((z + HALF.z) / C), 0, NZ - 1));
  const freeAt = (i, j, k) => { const x = i * C - HALF.x, z = k * C - HALF.z; return i > 0 && k > 0 && i < NX - 1 && k < NZ - 1 && j < W && sdf[i + NX * (j + NY * k)] > 0.2 && j * C > bedAt(x, z) + 0.2; };
  { let Q = [[Math.round(15 / C), Math.round(3.2 / C), Math.round(7.2 / C)]]; way[Q[0][0] + NX * (Q[0][1] + NY * Q[0][2])] = 0;
    for (let d = 1; Q.length; d++) { const R = []; for (const [i, j, k] of Q) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a, y = j + b, z = k + c, q = x + NX * (y + NY * z); if (freeAt(x, y, z) && way[q] < 0) { way[q] = d; R.push([x, y, z]); } } Q = R; } }

  // From everywhere else: the cheapest way to such a cell. Squeezing past rock costs more than swimming.
  const esc = new Int16Array(way.length).fill(-1);
  { const Q = [[]]; for (let q = 0; q < way.length; q++) if (way[q] >= 0) { esc[q] = 0; Q[0].push(q); }
    for (let d = 0; d < Q.length; d++) for (const q of Q[d] || []) { if (esc[q] !== d) continue; const i = q % NX, j = ((q / NX) | 0) % NY, k = (q / NX / NY) | 0;
      for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a, y = j + b, z = k + c; if (x < 0 || y < 0 || z < 0 || x >= NX || y > W || z >= NZ) continue; const n = x + NX * (y + NY * z), e = d + (sdf[n] > 0.06 && y * C > bedAt(x * C - HALF.x, z * C - HALF.z) ? 1 : 9); if (esc[n] < 0 || e < esc[n]) { esc[n] = e; (Q[e] ||= []).push(n); } } } }

  // The drawn hardscape itself, as triangles sorted into cells, for the feet of everything that walks.
  const T = 0.25, TX = Math.ceil(TANK.w / T), TY = Math.ceil((WATER_Y + 1) / T), TZ = Math.ceil(TANK.d / T), tri = [];
  const cellsOf = (x0, x1, y0, y1, z0, z1, f) => { const q = (v, h, n) => clamp(Math.floor((v + h) / T), 0, n - 1); for (let k = q(z0, HALF.z, TZ); k <= q(z1, HALF.z, TZ); k++) for (let j = q(y0, 0, TY); j <= q(y1, 0, TY); j++) for (let i = q(x0, HALF.x, TX); i <= q(x1, HALF.x, TX); i++) f(i + TX * (j + TY * k)); };
  const each = (f) => { for (const { mesh } of world.hard) {
    const p = mesh.geometry.attributes.position.array, ix = mesh.geometry.index.array;
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, y = Math.min(p[a + 1], p[b + 1], p[c + 1]); if (y > WATER_Y + 1 || Math.max(p[a + 1], p[b + 1], p[c + 1]) < 0) continue; f(p, a, b, c, y); }
  } };
  const start = new Uint32Array(TX * TY * TZ + 1); let many = 0;
  const spread = (p, a, b, c, y, f) => cellsOf(Math.min(p[a], p[b], p[c]), Math.max(p[a], p[b], p[c]), y, Math.max(p[a + 1], p[b + 1], p[c + 1]), Math.min(p[a + 2], p[b + 2], p[c + 2]), Math.max(p[a + 2], p[b + 2], p[c + 2]), f);
  each((p, a, b, c, y) => { tri.push(p, a, b, c); spread(p, a, b, c, y, (q) => { start[q + 1]++; many++; }); });
  for (let i = 1; i < start.length; i++) start[i] += start[i - 1];
  const items = new Uint32Array(many), fill = start.slice();
  for (let t = 0; t < tri.length; t += 4) { const [p, a, b, c] = [tri[t], tri[t + 1], tri[t + 2], tri[t + 3]]; spread(p, a, b, c, Math.min(p[a + 1], p[b + 1], p[c + 1]), (q) => { items[fill[q]++] = t; }); }
  /** Height of the ground over a point, measured along the unit normal n; null if there is none within reach. */
  const surface = (x, y, z, nx, ny, nz, up = 0.15, down = 0.22) => {
    let best = -1e9; const ox = x + nx * up, oy = y + ny * up, oz = z + nz * up, L = up + down, ex = ox - nx * L, ey = oy - ny * L, ez = oz - nz * L;
    cellsOf(Math.min(ox, ex), Math.max(ox, ex), Math.min(oy, ey), Math.max(oy, ey), Math.min(oz, ez), Math.max(oz, ez), (q) => {
      for (let i = start[q]; i < start[q + 1]; i++) {
        const t = items[i], p = tri[t], a = tri[t + 1], b = tri[t + 2], c = tri[t + 3];
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        const hx = -ny * vz + nz * vy, hy = -nz * vx + nx * vz, hz = -nx * vy + ny * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-9) continue;
        const sx = ox - p[a], sy = oy - p[a + 1], sz = oz - p[a + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
        const kx = sy * uz - sz * uy, ky = sz * ux - sx * uz, kz = sx * uy - sy * ux, v = -(nx * kx + ny * ky + nz * kz) / det; if (v < 0 || u + v > 1) continue;
        const d = (vx * kx + vy * ky + vz * kz) / det; if (d >= 0 && d <= L) best = Math.max(best, up - d);
      }
    });
    if (ny > 0.25) { // sand and soil are a height field
      const over = (d) => oy - ny * d - bedTop(ox - nx * d, oz - nz * d); let a = 0, fa = over(0);
      if (fa > 0) for (let i = 1; i <= 5; i++) { const b = (L * i) / 5, fb = over(b); if (fb <= 0) { best = Math.max(best, up - (a + (b - a) * (fa / (fa - fb)))); break; } a = b; fa = fb; }
    }
    return best < -1e8 ? null : best;
  };

  /** Which way the drawn wood or stone within r of a point faces on the whole, out as a unit vector. False when there is none. */
  const facing = (x, y, z, out, r = 0.16) => {
    let X = 0, Y = 0, Z = 0; const seen = new Set();
    cellsOf(x - r, x + r, y - r, y + r, z - r, z + r, (q) => {
      for (let i = start[q]; i < start[q + 1]; i++) {
        const t = items[i]; if (seen.has(t)) continue; seen.add(t); const p = tri[t], a = tri[t + 1], b = tri[t + 2], c = tri[t + 3];
        const l = Math.hypot((p[a] + p[b] + p[c]) / 3 - x, (p[a + 1] + p[b + 1] + p[c + 1]) / 3 - y, (p[a + 2] + p[b + 2] + p[c + 2]) / 3 - z), w = 1 - l / r; if (w <= 0) continue;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        X += (uy * vz - uz * vy) * w; Y += (uz * vx - ux * vz) * w; Z += (ux * vy - uy * vx) * w;
      }
    });
    const l = Math.hypot(X, Y, Z); if (l < 1e-9) return false; out[0] = X / l; out[1] = Y / l; out[2] = Z / l; return true;
  };

  { // where a flat belly finds hold: no splinters and rims, and the wood goes on evenly for a body length around
    const o = [0, 0, 0], way = (x, y, z, n) => (facing(x, y, z, o) ? o[0] * n.nx + o[1] * n.ny + o[2] * n.nz : -1);
    for (const n of nodes) if (n.kind === 'hard') n.sure = way(n.x, n.y, n.z, n) > 0.85 && n.next.every((b) => b.kind !== 'hard' || Math.hypot(b.x - n.x, b.y - n.y, b.z - n.z) > 0.3 || way((n.x + b.x) / 2, (n.y + b.y) / 2, (n.z + b.z) / 2, n) > 0.6);
  }

  // Broad leaves that hang low over the ground: no room for a fish on the sand beneath them. Distance to the nearest edge, negative under them.
  const RC = 0.08, RX = Math.ceil((2 * HALF.x) / RC), RZ = Math.ceil((2 * HALF.z) / RC), roof = new Float32Array(RX * RZ).fill(9), LOW = 0.32;
  if (world.leaves) {
    const S = world.leaves, U = world.leafUp, under = new Uint8Array(RX * RZ);
    for (let o = 0; o < S.length; o += 7) {
      const r = S[o + 6]; if (r < 0.035) continue; let sx = S[o + 5] - S[o + 2], sz = S[o] - S[o + 3]; const u = U ? Math.abs(U[(o / 7) * 3 + 1]) : 0.7, l = Math.hypot(sx, sz) || 1; sx /= l; sz /= l; // across the blade, foreshortened as it stands
      const n = Math.max(1, Math.ceil(Math.hypot(S[o + 3] - S[o], S[o + 5] - S[o + 2]) / 0.05)), m = Math.ceil((r * u) / 0.05);
      for (let i = 0; i <= n; i++) for (let j = -m; j <= m; j++) { const t = i / n, w = m ? (j / m) * r * u : 0, x = S[o] + (S[o + 3] - S[o]) * t + sx * w, z = S[o + 2] + (S[o + 5] - S[o + 2]) * t + sz * w, y = S[o + 1] + (S[o + 4] - S[o + 1]) * t - Math.sqrt(1 - u * u) * r - bedAt(x, z); if (y < LOW) { const a = Math.floor((x + HALF.x) / RC), b = Math.floor((z + HALF.z) / RC); if (a >= 0 && b >= 0 && a < RX && b < RZ) under[a + RX * b] = 1; } }
    }
    const D = 8, near = (i, k, v) => { let d = 9; for (let b = Math.max(0, k - D); b <= Math.min(RZ - 1, k + D); b++) for (let a = Math.max(0, i - D); a <= Math.min(RX - 1, i + D); a++) if (under[a + RX * b] === v) d = Math.min(d, Math.hypot(a - i, b - k)); return Math.min(d, D) * RC; };
    for (let k = 0; k < RZ; k++) for (let i = 0; i < RX; i++) { const q = i + RX * k; roof[q] = under[q] ? RC / 2 - near(i, k, 0) : near(i, k, 1) - RC / 2; }
  }
  const roofAt = (x, z) => { const i = clamp((x + HALF.x) / RC - 0.5, 0, RX - 1.001), k = clamp((z + HALF.z) / RC - 0.5, 0, RZ - 1.001), a = i | 0, b = k | 0, f = i - a, g = k - b, q = a + RX * b; return (roof[q] * (1 - f) + roof[q + 1] * f) * (1 - g) + (roof[q + RX] * (1 - f) + roof[q + RX + 1] * f) * g; };
  const floor = { free: new Uint8Array(NX * NZ), low: new Uint8Array(NX * NZ), even: new Float32Array(NX * NZ), cost: new Float32Array(NX * NZ), h: new Float32Array(NX * NZ) };
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const x = i * C - HALF.x, z = k * C - HALF.z, y = bedAt(x, z), q = i + NX * k; floor.h[q] = y;
    floor.free[q] = !ground.isLand(x, z) && Math.min(hard(x, y + 0.15, z), hard(x, y + 0.3, z)) > 0.15 ? 1 : 0; floor.low[q] = !ground.isLand(x, z) && hard(x, y + 0.06, z) > 0.07 ? 1 : 0; floor.even[q] = 1 + (sandAt(x, z) < 0 ? 0.4 : 0); /* thin ones slip under stones and through grass */ floor.cost[q] = 1 + leaf(x, y + 0.2, z) * 1.3 /* grass is a little slower, no wall */ + clamp(0.22 - roofAt(x, z), 0, 0.36) * 80 + (sandAt(x, z) > 0 ? 0.35 : 0);
  }

  // Walkers live on top of the carpet and the moss, not among their stems.
  if (world.canopy) for (const n of good) {
    if (!n.wet || n.kind === 'glass' || n.kind === 'land') continue; const c = world.canopy(n.x, n.z, n.y); if (n.kind === 'bed' && c !== null && c - n.y > 0.34) { n.deep = true; continue; } // tall grass closes over a shrimp
    if (c !== null && c > n.y - 0.05 && c - n.y < (n.kind === 'bed' ? 1.4 : 0.5) && n.ny > 0.3) {
      const e = 0.14, h = (x, z) => { const v = world.canopy(x, z, c); return v === null || Math.abs(v - c) > 0.3 ? c : v; }, gx = (h(n.x - e, n.z) - h(n.x + e, n.z)) / (2 * e), gz = (h(n.x, n.z - e) - h(n.x, n.z + e)) / (2 * e), l = Math.hypot(gx, 1, gz);
      n.y = Math.max(n.y, c); n.nx = gx / l; n.ny = 1 / l; n.nz = gz / l; n.top = true; n.sand = false; n.flat = Math.max(n.flat, 0.8);
    } else if (leaf(n.x + n.nx * 0.12, n.y + n.ny * 0.12, n.z + n.nz * 0.12) > 0.7) n.deep = true;
  }
  const swimmable = way.map((d, q) => (d >= 0 && leaf((q % NX) * C - HALF.x, (((q / NX) | 0) % NY) * C, ((q / NX / NY) | 0) * C - HALF.z) < 0.42 ? 1 : 0));

  // Dug ground is another ground: heights, slopes and the places of everything that walks go along with it, a few in each frame, all of them within a second.
  const soft = []; if (world.sand?.surface) for (let q = 0; q < bed.length; q++) if (sand[q] < 0.3) soft.push(q);
  const loose = world.sand?.surface ? good.filter((n) => n.kind === 'bed' && !n.top && sandAt(n.x, n.z) < 0.3) : []; let turnB = 0, turnN = 0;
  const follow = (dt) => {
    const share = Math.min(1, dt * 1.5);
    for (let i = Math.min(soft.length, Math.ceil(soft.length * share)); i--; ) { const q = soft[(turnB = (turnB + 1) % soft.length)]; bed[q] = floor.h[q] = live((q % BX) / B - HALF.x, ((q / BX) | 0) / B - HALF.z); }
    for (let i = Math.min(loose.length, Math.ceil(loose.length * share)); i--; ) {
      const n = loose[(turnN = (turnN + 1) % loose.length)], y = live(n.x, n.z) + (n.sand ? 0.006 : 0.035), was = n.base ?? n.y; if (Math.abs(y - was) < 0.002) continue;
      const e = 0.2, gx = (live(n.x - e, n.z) - live(n.x + e, n.z)) / (2 * e), gz = (live(n.x, n.z - e) - live(n.x, n.z + e)) / (2 * e), l = Math.hypot(gx, 1, gz);
      n.y = n.base !== undefined && n.y > n.base + 1e-4 ? Math.max(n.y, y) : y; if (n.base !== undefined) n.base = y; n.nx = gx / l; n.ny = 1 / l; n.nz = gz / l; // a leaf that lies there still carries whoever walks on it
    }
  };

  const nav = {
    /** Steps through open water to a place from every cell, for along(). */
    flood(p) {
      const far = new Uint16Array(way.length).fill(65535), s = cellOf(...p); far[s] = 0; let Q = [s];
      for (let d = 1; Q.length; d++) { const R = []; for (const q of Q) for (const k of [1, -1, NX, -NX, NX * NY, -NX * NY]) { const n = q + k; if (n >= 0 && n < far.length && swimmable[n] && far[n] === 65535 && Math.abs((n % NX) - (q % NX)) < 2) { far[n] = d; R.push(n); } } Q = R; }
      return far;
    },
    /** Direction towards p: straight if the water ahead is free, else round what stands in the way. */
    along(far, x, y, z, p, out) {
      let dx = p[0] - x, dy = p[1] - y, dz = p[2] - z, l = Math.hypot(dx, dy, dz) || 1, free = true;
      for (let s = 0.6; s < Math.min(l, 2.6) && free; s += 0.5) free = nav.clear(x + (dx / l) * s, y + (dy / l) * s, z + (dz / l) * s) > 0.3 && leaf(x + (dx / l) * s, y + (dy / l) * s, z + (dz / l) * s) < 0.25;
      if (!free) {
        let q = cellOf(x, y, z); if (far[q] === 65535) return false;
        for (let s = 0; s < 6; s++) { let b = q; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const n = q + i + NX * (j + NY * k); if (n >= 0 && n < far.length && far[n] < far[b]) b = n; } if (b === q) break; q = b; }
        dx = (q % NX) * C - HALF.x - x; dy = (((q / NX) | 0) % NY) * C - y; dz = ((q / NX / NY) | 0) * C - HALF.z - z; l = Math.hypot(dx, dy, dz) || 1;
      }
      out[0] = dx / l; out[1] = dy / l; out[2] = dz / l; return true;
    },
    /** Places to go, spread over all the open water: one or two in every block of about 2.4 x 1.9 x 3. */
    stations(rand) {
      const all = [];
      for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { let b = null, bs = 0.4; for (let t = 0; t < 50; t++) { const p = [-HALF.x + (i + rand()) * 2.4, 0.6 + (j + rand()) * 1.75, -HALF.z + (k + rand()) * 3]; if (!nav.reachable(...p) || !swimmable[cellOf(...p)] || leaf(...p) > 0.2) continue; const v = Math.min(0.9, nav.clear(...p)) + rand() * 0.2; if (v > bs) { bs = v; b = p; } } if (b) all.push({ p: b, t: {} }); }
      return all;
    },
    surface, facing, bedTop, roofAt,
    /** Roomy places in open water with wood or rock overhead. */
    shaded(rand, n) {
      const all = []; for (let i = 0; i < 700; i++) { const p = nav.open(rand, 1, 3.8, 0.55, 0.4); let k = 0; for (const [a, b] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) for (let h = 0.7; h < 3.4 && p[1] + h < WATER_Y; h += 0.25) if (hard(p[0] + a, p[1] + h, p[2] + b) < 0.05) { k++; break; } if (k > 2) all.push([k + p[2] * 0.25, p]); }
      all.sort((a, b) => b[0] - a[0]); const out = []; for (const [, p] of all) { if (out.length < n && out.every((o) => Math.hypot(o[0] - p[0], o[2] - p[2]) > 1.5)) out.push(p); } return out;
    },
    /** Ways along the floor to a place, round everything that stands on it. dir() gives the next step from anywhere, dist() how far it is. */
    floorTo(tx, tz, thin = false) {
      const free = thin ? floor.low : floor.free, cost = thin ? floor.even : floor.cost;
      const K = NX * NZ, far = new Float32Array(K).fill(1e9), at = (x, z) => clamp(Math.round((x + HALF.x) / C), 1, NX - 2) + NX * clamp(Math.round((z + HALF.z) / C), 1, NZ - 2), from = at(tx, tz);
      far[from] = 0; let Q = [from];
      while (Q.length) { const next = []; for (const q of Q) for (const [s, l] of [[1, 1], [-1, 1], [NX, 1], [-NX, 1], [NX + 1, 1.41], [NX - 1, 1.41], [1 - NX, 1.41], [-1 - NX, 1.41]]) { const n = q + s; if (!free[n]) continue; const d = far[q] + l * cost[n] + Math.abs(floor.h[n] - floor.h[q]) * 5; if (d < far[n] - 1e-4) { far[n] = d; next.push(n); } } Q = next; }
      return {
        dist: (x, z) => far[at(x, z)] * C,
        dir(x, z, out) {
          let q = at(x, z), b = q; if (far[q] > 1e8) for (let R = 1; R < 6 && far[b] > 1e8; R++) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const n = q + i + j * NX; if (n >= 0 && n < K && far[n] < far[b]) b = n; }
          for (let step = 0; step < 3; step++) { let c = b; for (const s of [1, -1, NX, -NX, NX + 1, NX - 1, 1 - NX, -1 - NX]) if (far[b + s] < far[c]) c = b + s; b = c; }
          out[0] = (b % NX) * C - HALF.x - x; out[1] = ((b / NX) | 0) * C - HALF.z - z; return out;
        },
      };
    },
    /** The free floor cell nearest to a place. */
    floorSpot(x, z) { let b = null, bd = 1e9; for (let k = 2; k < NZ - 2; k++) for (let i = 2; i < NX - 2; i++) { const q = i + NX * k; if (!floor.free[q] || floor.cost[q] > 2.6) continue; const px = i * C - HALF.x, pz = k * C - HALF.z, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; b = [px, bedAt(px, pz), pz]; } } return b; },
    reachable: (x, y, z) => way[cellOf(x, y, z)] >= 0,
    /** Direction of the shortest free route to open water. */
    wayOut(x, y, z, out) {
      const c0 = cellOf(x, y, z);
      if (way[c0] < 0) { // follow the flood back, one cell at a time
        const i = c0 % NX, j = ((c0 / NX) | 0) % NY, k = (c0 / NX / NY) | 0; let b = null, e = esc[c0];
        for (const [a, h, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const p = i + a, q = j + h, r = k + c; if (p < 0 || q < 0 || r < 0 || p >= NX || q >= NY || r >= NZ) continue; const v = esc[p + NX * (q + NY * r)]; if (v >= 0 && v < e) { e = v; b = [p * C - HALF.x - x, q * C - y, r * C - HALF.z - z]; } }
        if (b) { const l = Math.hypot(...b) || 1; out[0] = b[0] / l; out[1] = b[1] / l; out[2] = b[2] / l; return true; }
      }
      let best = null, bd = 1e9; const i0 = Math.round((x + HALF.x) / C), j0 = Math.round(y / C), k0 = Math.round((z + HALF.z) / C);
      for (let R = 2; R <= 8 && !best; R += 2) for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) for (let k = k0 - R; k <= k0 + R; k++) { if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) continue; const d = way[i + NX * (j + NY * k)]; if (d < 0) continue; const px = i * C - HALF.x, py = j * C, pz = k * C - HALF.z; if (R < 5 && hard((x + px) / 2, (y + py) / 2, (z + pz) / 2) < 0.08) continue; const s = d + Math.hypot(px - x, py - y, pz - z) * 2; if (s < bd) { bd = s; best = [px, py, pz]; } }
      if (!best) return false; const l = Math.hypot(best[0] - x, best[1] - y, best[2] - z) || 1; out[0] = (best[0] - x) / l; out[1] = (best[1] - y) / l; out[2] = (best[2] - z) / l; return true;
    },
    bedAt, live, sandAt, follow, leaf, nodes: good, C,
    /** Distance to rock, wood, bed, glass and surface; positive in open water. */
    clear: (x, y, z) => Math.min(hard(x, y, z), y - bedAt(x, z), HALF.x - Math.abs(x), HALF.z - Math.abs(z)),
    hard,
    /** The same without the bed, for animals that live on it. */
    clearLow: (x, y, z) => Math.min(hard(x, y, z), HALF.x - Math.abs(x), HALF.z - Math.abs(z)),
    grad(x, y, z, out, f = nav.clear) {
      const e = 0.13;
      out[0] = f(x + e, y, z) - f(x - e, y, z); out[1] = f(x, y + e, z) - f(x, y - e, z); out[2] = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= l; out[1] /= l; out[2] /= l; return out;
    },
    /** Every place on the graph within r cells of a point. */
    around(x, y, z, r, f) { near(taken, x, y, z, (i) => { const n = nodes[i]; if (n.island > 60) f(n); }, Math.ceil(r / G)); },
    nearest(x, y, z, ok = () => true, R = 3) { let b = null, d = 1e9; near(taken, x, y, z, (i) => { const n = nodes[i]; if (n.island <= 60 || !ok(n)) return; const l = (n.x - x) ** 2 + (n.y - y) ** 2 + (n.z - z) ** 2; if (l < d) { d = l; b = n; } }, R); return b; },
    /** Random open-water point with room around it. */
    open(rand, y0, y1, room = 0.5, maxLeaf = 0.25) {
      for (let t = 0; t < 60; t++) {
        const x = (rand() * 2 - 1) * (HALF.x - 0.7), z = (rand() * 2 - 1) * (HALF.z - 0.6), y = y0 + rand() * (y1 - y0);
        if (nav.clear(x, y, z) > room && nav.reachable(x, y, z) && leaf(x, y, z) < maxLeaf) return [x, y, z];
      }
      return [4, Math.min(3, y1), 2.5];
    },
  };
  return nav;
}
