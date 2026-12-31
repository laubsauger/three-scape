// How they find their way: a coarse map of how much room there is everywhere, a way through it that keeps its distance from wood and plants, and a memory of
// where it has been crowded lately, so that everybody tends to go where nobody is. All of it only leans on choices; nothing here forbids a place.
const G = 0.5, GX = 47, GY = 11, GZ = 17, hyp = Math.hypot, mix = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => Math.min(b, Math.max(a, v));
const at = (i, j, k) => [i * G - 11.5, j * G + 0.45, k * G - 4];

/** A net of places: which are next to which, how far apart, and the memory a search needs, all laid out once so that a search takes a few milliseconds at most. */
function net(size, around) {
  const first = new Int32Array(size + 1), to = [], long = []; for (let n = 0; n < size; n++) { around(n, (m, L) => { to.push(m); long.push(L); }); first[n + 1] = to.length; }
  return { size, first, to: Int32Array.from(to), long: Float32Array.from(long), cost: new Float32Array(size), back: new Int32Array(size), done: new Uint8Array(size), left: new Float32Array(size), F: new Float32Array(to.length + 1), Q: new Int32Array(to.length + 1) };
}
/** The cheapest way over a net. room(n), far(n): how far it is at least. */
function way(from, goal, N, room, need, far) {
  const { first, to, long, cost, back, done, left, F, Q } = N; let len = 0; cost.fill(1e9); back.fill(-1); done.fill(0); left.fill(-1);
  const push = (f, n) => { let i = len++; while (i) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; Q[i] = Q[p]; i = p; } F[i] = f; Q[i] = n; };
  const pop = () => { const n = Q[0], f = F[--len], q = Q[len]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= len) break; if (c + 1 < len && F[c + 1] < F[c]) c++; if (F[c] >= f) break; F[i] = F[c]; Q[i] = Q[c]; i = c; } F[i] = f; Q[i] = q; return n; };
  cost[from] = 0; push(0, from);
  while (len) {
    const n = pop(); if (n === goal) break; if (done[n]) continue; done[n] = 1;
    for (let e = first[n]; e < first[n + 1]; e++) { const m = to[e]; if (done[m]) continue; const r = room(m), c = cost[n] + long[e] * (1 + (r < need ? 3 + (need - r) * 30 : r < need * 1.7 ? (need * 1.7 - r) / need : 0)); if (c < cost[m] - 1e-5) { cost[m] = c; back[m] = n; if (left[m] < 0) left[m] = far(m) * 1.4; push(c + left[m], m); } }
  }
  const p = []; for (let n = goal; n >= 0; n = back[n]) p.push(n); return p.reverse();
}

export function createRoutes({ roomy, walkers }) {
  const known = new Map(), floorOf = (w, X, Z, n, N) => { let k = known.get(w); if (!k) known.set(w, k = new Float32Array(N).fill(-99)); return k[n] === -99 ? (k[n] = walkers(w, X(n), Z(n))) : k[n]; }; // stones and plants stay where they are, so each place is asked only once
  const clear = new Float32Array(GX * GY * GZ), id = (i, j, k) => (k * GY + j) * GX + i, un = (n) => [n % GX, ((n / GX) | 0) % GY, (n / GX / GY) | 0];
  for (let k = 0; k < GZ; k++) for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) clear[id(i, j, k)] = roomy(...at(i, j, k));
  const water = net(clear.length, (n, link) => { const [i, j, k] = un(n); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const I = i + x, J = j + y, K = k + z; if ((x || y || z) && I >= 0 && J >= 0 && K >= 0 && I < GX && J < GY && K < GZ) link(id(I, J, K), G * hyp(x, y * 1.4, z)); } });
  const S = 0.35, NX = 65, NZ = 23, floor = net(NX * NZ, (n, link) => { const i = n % NX, k = (n / NX) | 0; for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) if ((x || z) && i + x >= 0 && i + x < NX && k + z >= 0 && k + z < NZ) link((k + z) * NX + i + x, S * hyp(x, z)); });
  const cell = (p, need) => { const i = cl(Math.round((p[0] + 11.5) / G), 0, GX - 1), j = cl(Math.round((p[1] - 0.45) / G), 0, GY - 1), k = cl(Math.round((p[2] + 4) / G), 0, GZ - 1); let best = id(i, j, k), top = -9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const x = i + a, y = j + b, z = k + c; if (x < 0 || y < 0 || z < 0 || x >= GX || y >= GY || z >= GZ) continue; const s = Math.min(need, clear[id(x, y, z)]) - (Math.abs(a) + Math.abs(b) + Math.abs(c)) * 0.12; if (s > top) { top = s; best = id(x, y, z); } } return best; };
  const free = (a, b, need) => { const L = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 0.4); for (let i = 1; i < n; i++) { const u = i / n; if (roomy(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u) < need) return false; } return true; };
  const shorten = (p, open) => { const o = [p[0]]; for (let i = 0; i < p.length - 1;) { let j = Math.min(p.length - 1, i + 14); while (j > i + 1 && !open(p[i], p[j])) j--; o.push(p[j]); i = j; } return o; };
  const heat = new Float32Array(24 * 9), spot = (x, z) => cl(((z + 4.5) | 0), 0, 8) * 24 + cl((x + 12) | 0, 0, 23); let movers = [];
  return {
    /** Places to pass on the way from a to b for something that wants `need` of room round it. */
    swim(a, b, need) {
      const to = cell(b, need), T = un(to), P = way(cell(a, need), to, water, (n) => clear[n], need, (n) => { const [i, j, k] = un(n); return G * hyp(i - T[0], j - T[1], k - T[2]); }).map((n) => at(...un(n)));
      P[0] = a; if (P.length < 2) P.push(b); else P[P.length - 1] = b; return shorten(P, (p, q) => free(p, q, need * 0.95)).slice(1);
    },
    /** How much of the straight line from a to b is too narrow, 0 to 1. */
    shut(a, b, need) { let n = 0; for (let i = 1; i < 12; i++) if (roomy(mix(a[0], b[0], i / 12), mix(a[1], b[1], i / 12), mix(a[2], b[2], i / 12)) < need) n++; return n / 11; },
    /** The same over the ground, for walker w. */
    walk(w, a, b) {
      const X = (n) => (n % NX) * S - 11.2, Z = (n) => ((n / NX) | 0) * S - 3.85, c = (p) => cl(Math.round((p[1] + 3.85) / S), 0, NZ - 1) * NX + cl(Math.round((p[0] + 11.2) / S), 0, NX - 1), to = c(b), room = (n) => floorOf(w, X, Z, n, NX * NZ);
      const P = way(c(a), to, floor, room, 0.06, (n) => hyp(X(n) - b[0], Z(n) - b[1])).map((n) => [X(n), Z(n)]);
      return shorten(P, (p, q) => { const L = hyp(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / 0.25); for (let i = 1; i < n; i++) if (walkers(w, p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n) < 0.03) return false; return true; }).slice(1);
    },
    /** The largest piece of ground on which walker w can go from anywhere to anywhere: [x, z] of its cells. */
    ground(w) {
      const seen = new Uint8Array(NX * NZ), X = (n) => (n % NX) * S - 11.2, Z = (n) => ((n / NX) | 0) * S - 3.85, ok = (n) => floorOf(w, X, Z, n, NX * NZ) > 0.01; let best = [];
      for (let s = 0; s < NX * NZ; s++) { if (seen[s] || !ok(s)) continue; const q = [s]; seen[s] = 1; for (let h = 0; h < q.length; h++) { const i = q[h] % NX, k = (q[h] / NX) | 0; for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) { const n = (k + z) * NX + i + x; if (i + x < 0 || i + x >= NX || k + z < 0 || k + z >= NZ || seen[n] || !ok(n)) continue; seen[n] = 1; q.push(n); } } if (q.length > best.length) best = q; }
      return best.map((n) => [X(n), Z(n)]);
    },
    /** list: [x, z, weight, who]. Called at every step. */
    crowd(list, dt) { movers = list; const f = Math.exp(-dt / 100); for (let i = 0; i < heat.length; i++) heat[i] *= f; for (const [x, z, w] of list) heat[spot(x, z)] += w * dt; },
    /** How crowded it is there, or lately was, not counting oneself. */
    busy(x, z, who) { let s = 0; for (const [a, b, w, o] of movers) if (o !== who) s += w * Math.exp(-((a - x) ** 2 + (b - z) ** 2) / 7); let h = 0; for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) h += heat[spot(x + i, z + k)]; return s + h / 60; },
  };
}
