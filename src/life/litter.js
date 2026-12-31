// Fallen leaves. The deep layer lies still and counts as ground. The loose leaves on top are light plates that sleep until an animal's body or
// its wake moves them: they tilt, lift, slide, sink back with a swing, come to rest on what lies there, and sleep again in their new place.
import { InstancedBufferAttribute, DynamicDrawUsage, Matrix4, Vector3, Quaternion } from 'three/webgpu';
import { pose, reach } from './collide.js';

const D = 0.08, NX = Math.ceil(24 / D), NZ = Math.ceil(9 / D), AWAKE = 48, SKIN = 0.012;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v), cell = (x, z) => cl(Math.round((z + 4.5) / D), 0, NZ - 1) * NX + cl(Math.round((x + 12) / D), 0, NX - 1);

/** The height map every fall() of a tank shares, and the leaves it laid down. */
export function litterOf(world) {
  if (world.litter) return world.litter;
  const H = new Float32Array(NX * NZ), owner = new Int32Array(NX * NZ).fill(-1), leaves = [], batches = [], loose = [], over = new Map();
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) H[k * NX + i] = world.ground.bed(i * D - 12, k * D - 4.5);
  const ground = H.slice(); let still = ground, soft = ground;
  const L = (world.litter = {
    leaves, loose, at: (x, z) => H[cell(x, z)],
    batch(b) { batches.push(b); return b; },
    /** A leaf lies down: f {b, v, p, q, s, w}, cells as [index, height, ...]. */
    put(f, cells) { const id = leaves.push(f) - 1; f.cells = cells; for (let i = 0; i < cells.length; i += 2) { const k = cells[i]; if (cells[i + 1] > H[k]) { H[k] = cells[i + 1]; owner[k] = id; } } },
    /** Once everything has fallen: which leaves are free to move, and what the ground is for whoever walks on it. */
    lay(limit = 480) { // the large ones that lie open come first: they are what a fish runs into
      const seen = new Uint16Array(leaves.length); for (const o of owner) if (o >= 0) seen[o]++;
      const free = leaves.map((f, i) => [f, (Math.sin(i * 91.7) * 9973) % 1, seen[i] / Math.max(1, f.cells.length / 2)]).filter(([f, , part]) => f.b.loose && part > (f.s.x > 0.8 ? 0.35 : 0.6) && f.s.x > 0.2 && f.p.y < 7 && world.solid(f.p.x, f.p.y + 0.05, f.p.z) > 0.1 + f.s.x * 0.2).sort((a, b) => a[1] - 1.6 * a[0].s.x - b[1] + 1.6 * b[0].s.x).slice(0, limit);
      for (const [f] of free) { f.free = true; f.id = loose.push(f) - 1; }
      still = ground.slice(); for (const f of leaves) if (!f.free) for (let i = 0; i < f.cells.length; i += 2) still[f.cells[i]] = Math.max(still[f.cells[i]], f.cells[i + 1]);
      // Bottom animals go over the still leaves as they are drawn, with their curled ends and backs, not over the flat plate a leaf is laid down as.
      const real = still.slice(); for (const f of leaves) if (!f.free && f.b.loose) { axes(f); for (let u = -0.45; u <= 0.45; u += (D * 0.7) / f.s.x) { const w = f.w * Math.sqrt(1 - (u * 2) ** 2); for (let v = -w; v <= w; v += D * 0.7) { const h = rise(f, u * f.s.x, v), k = cell(f.p.x + X.x * u * f.s.x + Z.x * v + Y.x * h, f.p.z + X.z * u * f.s.x + Z.z * v + Y.z * h); real[k] = Math.max(real[k], f.p.y + X.y * u * f.s.x + Z.y * v + Y.y * h); } } }
      soft = real.slice(); // nobody trips over the edge of a leaf
      for (let k = 2; k < NZ - 2; k++) for (let i = 2; i < NX - 2; i++) { let m = 0, top = -9; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const h = real[(k + b) * NX + i + a]; m += h / 25; top = Math.max(top, h); } soft[k * NX + i] = m * 0.6 + top * 0.4; }
      for (const b of batches) b.variants.forEach((g, v) => {
        const mine = leaves.filter((f) => f.b === b && f.v === v), rest = mine.filter((f) => !f.free), move = mine.filter((f) => f.free), m = (f) => new Matrix4().compose(f.p, f.q, f.s);
        if (rest.length) world.place(world.instances(g, b.material, rest.map(m), null, b.seed + v), b.where);
        if (!move.length) return;
        const mesh = world.instances(g, b.material.userData.moving(), move.map(m), null, b.seed + v + 30); mesh.name = 'loose leaves'; mesh.userData.noLod = true;
        const buf = (n) => { const a = new InstancedBufferAttribute(new Float32Array(move.length * 3), 3); a.setUsage(DynamicDrawUsage); mesh.geometry.setAttribute(n, a); return a; };
        mesh.instanceMatrix.setUsage(DynamicDrawUsage); const slide = buf('iSlide'), turn = buf('iTurn'); world.place(mesh, b.where); move.forEach((f, i) => Object.assign(f, { mesh, i, slide, turn }));
      });
      if (!loose.length) L.deep = leaves.length ? L.deep : null; for (const f of loose) cover(f, true); for (const f of leaves) f.cells = null;
    },
    /** The ground with its still leaves, smoothed: what bottom animals stand on. */
    deep(x, z) { const u = cl((x + 12) / D, 0, NX - 1.001), v = cl((z + 4.5) / D, 0, NZ - 1.001), i = u | 0, k = v | 0, a = u - i, b = v - k, q = i + NX * k; return (soft[q] * (1 - a) + soft[q + 1] * a) * (1 - b) + (soft[q + NX] * (1 - a) + soft[q + NX + 1] * a) * b; },
    start,
  });

  const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), Y0 = new Vector3(0, 1, 0), t1 = new Vector3(), t2 = new Vector3(), dq = new Quaternion(), M4 = new Matrix4();
  const axes = (f) => { X.set(1, 0, 0).applyQuaternion(f.q); Y.copy(Y0).applyQuaternion(f.q); Z.set(0, 0, 1).applyQuaternion(f.q); };
  const flat = (f, x, z) => f.p.y - (f.nx * (x - f.p.x) + f.nz * (z - f.p.z)) / f.ny;
  /** How high the drawn leaf stands over its plane: it is curled and cupped, and a large one rises by a third of its length. u and v run along and across. */
  const G = 12, forms = new Map(), form = (f) => {
    const g = f.b.variants[f.v]; let m = forms.get(g); if (m) return m; const P = g.attributes.position; forms.set(g, m = { h: new Float32Array(G * G) }); let U = 0, V = 0; for (let i = 0; i < P.count; i++) { U = Math.max(U, Math.abs(P.getX(i))); V = Math.max(V, Math.abs(P.getZ(i))); } m.U = U; m.V = V;
    for (let k = 0; k < G; k++) for (let i = 0; i < G; i++) { const x = ((i + 0.5) / G * 2 - 1) * U, z = ((k + 0.5) / G * 2 - 1) * V; let sum = 0, w = 0; for (let q = 0; q < P.count; q++) { const d = (P.getX(q) - x) ** 2 + (P.getZ(q) - z) ** 2, e = 1 / (d * d + 1e-7); sum += e * P.getY(q); w += e; } m.h[k * G + i] = sum / w; }
    return m;
  };
  const rise = L.rise = (f, u, v) => { const m = f.form ||= form(f), a = cl((u / f.s.x / m.U * 0.5 + 0.5) * G - 0.5, 0, G - 1.001), b = cl((v / f.s.z / m.V * 0.5 + 0.5) * G - 0.5, 0, G - 1.001), i = a | 0, k = b | 0, p = a - i, q = b - k, o = k * G + i; return ((m.h[o] * (1 - p) + m.h[o + 1] * p) * (1 - q) + (m.h[o + G] * (1 - p) + m.h[o + G + 1] * p) * q) * f.s.y; };
  function cover(f, on) { // where a sleeping leaf lies, cell by cell
    if (!on) { for (const k of f.on) { const l = over.get(k); l.splice(l.indexOf(f), 1); } f.on = null; return; }
    axes(f); const v = Y.y < 0 ? -1 : 1; f.nx = Y.x * v; f.ny = Math.max(0.3, Y.y * v); f.nz = Y.z * v; const set = new Set();
    for (let u = -0.45; u <= 0.45; u += (D * 0.9) / f.s.x) { const w = f.w * Math.sqrt(1 - (u * 2) ** 2); for (let s = -w; s <= w; s += D * 0.9) set.add(cell(f.p.x + X.x * u * f.s.x + Z.x * s, f.p.z + X.z * u * f.s.x + Z.z * s)); }
    f.on = [...set]; for (const k of f.on) (over.get(k) || over.set(k, []).get(k)).push(f);
  }
  /** What carries a leaf here: sand, still leaves, and the sleeping ones that are not above it. */
  function top(x, z, y) { const k = cell(x, z); let h = Math.max(still[k], world.sand?.surface?.(x, z) ?? -9); const l = over.get(k); if (l) for (const f of l) { const g = flat(f, x, z) + 0.01; if (g > h && g < y + 0.07) h = g; } return h; }

  function start(M) {
    const awake = [], live = new Vector3(), arm = new Vector3(), dir = new Vector3(); let t = 0; const nodes = M.nav.nodes.filter((n) => n.kind === 'bed'); for (const n of nodes) n.base = n.y;
    const lift = (f) => { for (const n of nodes) if (Math.hypot(n.x - f.p.x, n.z - f.p.z) < f.s.x * 0.6 + 0.1) n.y = Math.max(n.base, top(n.x, n.z, 9) + 0.006); }; // walkers go over a leaf, not through it
    for (const f of loose) lift(f);
    const wake = (f) => {
      if (f.up) { f.calm = 0; return true; } if (awake.length >= AWAKE) return false; const cells = f.on, y = f.p.y; cover(f, false);
      Object.assign(f, { up: true, calm: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, side: new Map(), px: f.p.x, py: f.p.y, pz: f.p.z }); awake.push(f);
      for (const k of cells) for (const o of [...(over.get(k) ?? [])]) if (o.p.y > y) wake(o); // whatever lay on it loses its hold
      return true;
    };
    const sleep = (f) => { f.up = false; f.side = null; cover(f, true); lift(f); write(f, true); };
    const write = (f, still) => {
      f.mesh.setMatrixAt(f.i, M4.compose(f.p, f.q, f.s)); f.mesh.instanceMatrix.needsUpdate = f.slide.needsUpdate = f.turn.needsUpdate = true;
      if (still) { f.slide.setXYZ(f.i, 0, 0, 0); f.turn.setXYZ(f.i, 0, 0, 0); return; }
      // Where a point p was a frame ago: p - v - w x (p - c), split into the part that hangs on p and the rest.
      const { dx, dy, dz } = f, c = f.p; f.slide.setXYZ(f.i, f.px - c.x + dy * c.z - dz * c.y, f.py - c.y + dz * c.x - dx * c.z, f.pz - c.z + dx * c.y - dy * c.x); f.turn.setXYZ(f.i, -dx, -dy, -dz);
    };
    /** Moves the point at arm by d along dir, and turns the leaf with it. */
    const push = (f, d) => { t1.crossVectors(arm, dir); const I = 12 / (f.s.x * f.s.x), l = d / (1 + t1.lengthSq() * I); f.p.addScaledVector(dir, l); spin(f, t1.x * l * I, t1.y * l * I, t1.z * l * I); };
    const spin = (f, x, y, z) => { f.dx += x; f.dy += y; f.dz += z; const a = Math.hypot(x, y, z); if (a < 1e-7) return; const s = Math.sin(a / 2) / a; f.q.premultiply(dq.set(x * s, y * s, z * s, Math.cos(a / 2))).normalize(); };
    /** The deepest place where a body meets the leaf. Fills arm and dir. */
    const meet = (f, a) => {
      let best = 0; axes(f); const B = a.balls, m0 = f.form ||= form(f), half = m0.U * f.s.x * 0.97, wide = m0.V * f.s.z; let ax = 0, ay = 0, az = 0, qx = 0, qy = 0, qz = 0, rim = false;
      for (let j = 0; j < 6; j++) {
        live.set(B[j * 3] - f.p.x, B[j * 3 + 1] - f.p.y, B[j * 3 + 2] - f.p.z); const u = live.dot(X), v = live.dot(Z); let h = live.dot(Y); if (Math.abs(u) > half + a.len * 0.3 || Math.abs(h) > a.len * 0.35 + f.s.y * 0.6) continue;
        const cu = cl(u, -half, half), w = wide * Math.sqrt(Math.max(0.05, 1 - (cu / half) ** 2 * 0.9)), cv = cl(v, -w, w), edge = cu !== u || cv !== v, up0 = rise(f, cu, cv); h -= up0; if (Math.abs(h) > a.len * 0.35) continue; t1.copy(live).addScaledVector(X, -cu).addScaledVector(Z, -cv).addScaledVector(Y, -up0); let d;
        if (edge) { const l = t1.length() || 1e-6; t1.divideScalar(l); d = reach(a, j, -t1.x, -t1.y, -t1.z) - l; }
        else { let s = f.side?.get(a); if (!s) { s = a.digging || a.state === 'dig' ? -1 : h * Y.y >= -0.01 ? 1 : -1; f.side?.set(a, s); } const up = Y.y < 0 ? -s : s; t1.copy(Y).multiplyScalar(up); d = reach(a, j, -t1.x, -t1.y, -t1.z) - h * up; }
        if (d > best) { best = d; ax = X.x * cu + Z.x * cv + Y.x * up0; ay = X.y * cu + Z.y * cv + Y.y * up0; az = X.z * cu + Z.z * cv + Y.z * up0; qx = -t1.x; qy = -t1.y; qz = -t1.z; rim = edge; }
      }
      arm.set(ax, ay, az); dir.set(qx, qy, qz); meet.rim = rim; return best;
    };
    const weight = (a) => cl(a.len ** 3 / 0.1, 0.02, 1), near = [];
    const heft = (f) => cl(1.25 - 0.55 * f.s.x, 0.3, 1); // a large soaked leaf gives way slowly, and whoever leans on it slides along it
    L.awake = awake; L.wake = wake; L.meet = (f, a) => { pose(a); return meet(f, a); };
    let turnF = 0; const under = (f) => world.sand?.surface?.(f.p.x, f.p.z) ?? 0;
    return L.step = (dt) => {
      t += dt; near.length = 0;
      if (loose.length) { const f = loose[(turnF = (turnF + 1) % loose.length)], h = under(f); if (f.up || f.lay === undefined) f.lay = h; else if (Math.abs(h - f.lay) > 0.025 && wake(f)) f.lay = h; } // its ground was dug away or heaped up: it settles anew
      for (const a of M.agents) if (!a.air && !a.gone && a.species !== 'frog' && a.y - soft[cell(a.x, a.z)] < a.len * 0.7 + 0.5) near.push(a);
      for (const a of near) {
        const k = weight(a), v = (a.speed || 0) * a.len, walks = !a.swims; let posed = false;
        for (const f of loose) {
          const x = f.p.x - a.x, y = f.p.y - a.y, z = f.p.z - a.z, R = f.s.x * 0.5 + a.len * 0.6; if (Math.abs(x) > R + 0.3 || Math.abs(z) > R + 0.3) continue; const d = Math.hypot(x, y, z);
          // The water a body drags along, felt more by a small leaf.
          if (v > 0.7 && !walks && d < R + 0.25) { const s = k * cl((v - 0.7) / 2, 0, 1) * (1 - d / (R + 0.25)) * dt * 9; if (s > 0.004 && wake(f)) { f.vx += Math.cos(a.yaw) * v * s * 0.4; f.vz += Math.sin(a.yaw) * v * s * 0.4; f.vy += v * s * 0.1; f.wx += Math.sin(f.id * 7.1) * s * 1.6; f.wz += Math.cos(f.id * 3.3) * s * 1.6; } }
          if (d > R || walks) continue; if (!posed) { pose(a); posed = true; }
          const m = meet(f, a); if (m < 0.012) continue; if (f.up || (k > 0.1 && wake(f))) { const w = (f.by ||= []); if (!w.includes(a)) w.push(a); }
        }
      }
      for (const f of awake) {
        f.px = f.p.x; f.py = f.p.y; f.pz = f.p.z; f.dx = f.dy = f.dz = 0; axes(f);
        // Sinking broadside is slow, edge on it slips sideways: that alone makes it swing. The leaves are soaked: they lie heavy, and what is lifted comes down soon.
        f.vy -= 2.2 * dt; const vn = f.vx * Y.x + f.vy * Y.y + f.vz * Y.z, kn = 1 - Math.exp(-dt * 4.2), kt = Math.exp(-dt * 1.1), c = M.flowAt(f.p.x, f.p.y, f.p.z);
        f.vx = (f.vx - Y.x * vn * kn) * kt + c[0] * 0.03 * dt; f.vy = (f.vy - Y.y * vn * kn) * kt; f.vz = (f.vz - Y.z * vn * kn) * kt + c[2] * 0.03 * dt;
        t1.set(f.vx, f.vy, f.vz); t2.crossVectors(Y, t1).multiplyScalar(vn * 9 * dt); const air = f.touch ? 0 : 1, damp = Math.exp(-dt * (f.touch ? 7 : 2.2)), g = air * dt * 1.6;
        f.wx = (f.wx + t2.x + X.x * Math.sin(t * 2.1 + f.id) * g) * damp; f.wy = (f.wy + t2.y) * damp; f.wz = (f.wz + t2.z + Z.z * Math.sin(t * 1.7 + f.id * 2.3) * g) * damp;
        f.p.x += f.vx * dt; f.p.y += f.vy * dt; f.p.z += f.vz * dt; spin(f, f.wx * dt, f.wy * dt, f.wz * dt);
        if (f.by) for (const a of f.by) {
          const m = meet(f, a); if (m <= 0) continue; const k = weight(a) * heft(f); f.calm = 0;
          if (a.swims && !a.attached && !a.tight && f.s.x > 0.45) { const s = Math.min(m * 0.5, 0.9 * dt) * (1 - heft(f) * 0.8); a.x -= dir.x * s; a.z -= dir.z * s; if (!a.low || dir.y < 0) a.y -= dir.y * s; }
          if (f.touch && dir.y < -0.5 && !meet.rim) { const s = Math.min(m, 0.05) * k * 0.3, v = Math.max(0.05, a.speed * a.len); f.p.x += Math.cos(a.yaw) * s * Math.min(1, v); f.p.z += Math.sin(a.yaw) * s * Math.min(1, v); } // pressed down on: it can only slip away under the belly
          else push(f, Math.min(m * 0.7, 1.5 * dt) * k * (dir.y > 0.3 && !meet.rim ? 0.6 : 1));
        }
        f.touch = 0; axes(f); const low = Y.y < 0 ? 0.1 * f.s.y : 0;
        for (const [u, v] of [[0, 0], [0.43, 0], [-0.43, 0], [0, 0.8], [0, -0.8]]) {
          arm.copy(X).multiplyScalar(u * f.s.x).addScaledVector(Z, v * f.w); const x = f.p.x + arm.x, y = f.p.y + arm.y, z = f.p.z + arm.z, d = top(x, z, y) + SKIN + low - y;
          if (d > 0) { f.touch++; dir.copy(Y0); push(f, Math.min(d * 0.8, 2.5 * dt)); }
          const wx = 11.88 - Math.abs(x), wz = 4.42 - Math.abs(z); if (wx < 0) { dir.set(-Math.sign(x), 0, 0); push(f, -wx); } if (wz < 0) { dir.set(0, 0, -Math.sign(z)); push(f, -wz); }
          if (u || !v) { const h = M.nav.hard(x, y, z); if (h < 0.02) { M.nav.grad(x, y, z, L.out ||= [0, 0, 0], M.nav.hard); dir.set(...L.out); push(f, Math.min(0.02 - h, 0.8 * dt)); } }
        }
        const q = 1 / Math.max(dt, 1e-3), hold = f.touch ? Math.exp(-dt * 9) : 1; f.vx = (f.p.x - f.px) * q * hold; f.vy = (f.p.y - f.py) * q; if (f.vy > 0) f.vy = Math.min(0.25, f.vy * 0.3); /* nothing throws it: it is lifted as far as the body goes, no further */ f.vz = (f.p.z - f.pz) * q * hold; f.wx = cl(f.dx * q, -2, 2) * 0.8; f.wy = cl(f.dy * q, -2, 2); f.wz = cl(f.dz * q, -2, 2) * 0.8;
        const v = Math.hypot(f.vx, f.vy, f.vz) + Math.hypot(f.wx, f.wy, f.wz) * f.s.x * 0.3;
        if (v > 0.45 && f.touch && t > (f.dust || 0)) { f.dust = t + 1.5; world.silt?.puff?.(f.p.x, f.p.y, f.p.z, 0.07, f.vx * 0.3, f.vz * 0.3); } // the fine stuff between the leaves
        f.calm = v < 0.05 && f.touch ? f.calm + dt : 0; f.by = null; write(f, false);
      }
      for (let i = awake.length - 1; i >= 0; i--) if (awake[i].calm > 0.5) { const f = awake[i]; awake.splice(i, 1); sleep(f); }
    };
  }
  return L;
}
