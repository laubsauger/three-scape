// Everybody has a body: a row of flattened balls along the spine as it is drawn, with its bend and its beat. Nobody swims through anybody.
import { FISH, S } from './species.js';
import { PIVOT } from './fishmesh.js';
import { HALF } from '../config.js';
import { clamp } from './brain.js';
import { waveSize, waveAt } from './motion.js';
import { spineAt, RIDE } from './loach.js';
import { felt } from './walkers.js';

const NEAR = 0.13; // how far off a shrimp's feelers and the hairs on its legs notice a fish
const AT = [0.06, 0.22, 0.38, 0.54, 0.72, 0.92], N = AT.length, LONG = 0.1, TAU = Math.PI * 2;
const at = (t, s) => { let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const k = (s - S[i]) / (S[i + 1] - S[i]); return t[i] + (t[i + 1] - t[i]) * k; };
const SHAPE = {}, WIDEST = {}; const bodies = () => { for (const [n, sp] of Object.entries(FISH)) SHAPE[n] = AT.map((s) => { const u = at(sp.U, s), d = at(sp.D, s); return { x: PIVOT - s, y: (u - d) / 2, h: (u + d) / 2, w: at(sp.W, s) }; }).concat({ x: PIVOT - 1 - sp.caudal.len * 0.42, y: 0, h: sp.caudal.len * 0.36, w: 0.02 }); }; bodies(); // and the tail fin, FIN
const row = (x, y, h, w) => x.map((v, i) => ({ x: v, y: y[i], h: h[i], w: w[i] })); // the walkers, by hand: along the body, above its axis, half height, half width
SHAPE.amano = SHAPE.cherry = row([0.33, 0.2, 0.06, -0.1, -0.25, -0.4], [0.02, 0, 0, 0.01, 0, -0.03], [0.05, 0.08, 0.085, 0.08, 0.065, 0.045], [0.045, 0.065, 0.065, 0.06, 0.05, 0.06]);
SHAPE.snail = row([0.36, 0.2, 0.06, -0.08, -0.22, -0.36], [0.05, 0.12, 0.17, 0.17, 0.12, 0.05], [0.06, 0.13, 0.18, 0.18, 0.12, 0.05], [0.13, 0.17, 0.2, 0.2, 0.17, 0.12]);
const BIG = 5, FIN = N, ORDER = [1, 0, 2, 3, 4, 5, FIN, FIN + 1, FIN + 2, FIN + 3, FIN + 4, FIN + 5], AHEAD = 2, TURN = new Float64Array((N + 1 + BIG) * 4);
// The cichlids carry fins as large as sails. Other fish feel them too: the end of the tail, the back of the dorsal and anal fins, the middle and the front of the dorsal.
const sails = () => { const sp = FISH.ram; if (!sp) return; const big = sp.dorsal.h1 / 0.3, end = (sp.caudal.streamer || 0) * 0.7; SHAPE.ram = SHAPE.ram.concat([{ x: PIVOT - 1 - sp.caudal.len * 0.9 - end * 0.5, y: 0, h: sp.caudal.len * 0.34 + end * 0.3, w: 0.02 }, { x: PIVOT - 0.88, y: 0.1 + 0.07 * big, h: 0.05 + 0.07 * big, w: 0.02 }, { x: PIVOT - 0.88, y: -0.09 - 0.06 * big, h: 0.05 + 0.06 * big, w: 0.02 }, { x: PIVOT - 0.62, y: 0.17, h: 0.1, w: 0.022 }, { x: PIVOT - 0.4, y: 0.2, h: 0.1, w: 0.022 }]); };
const whole = (a) => (a.trail || a.species === 'oto' ? N : a.species === 'ram' && a.balls.length > (N + 1) * 3 ? N + 1 + BIG : N + 1); // body and fins, for fish among themselves // from the pivot forward, then from the pivot back
const widths = () => { for (const n in SHAPE) WIDEST[n] = Math.max(LONG, ...SHAPE[n].map((k) => Math.max(k.h, k.w)));
WIDEST.kuhli = RIDE; }; sails(); widths();
/** Measures the fish again, once a tank has cast its own. */
export function remeasure() { bodies(); sails(); widths(); }
const tmp = [0, 0, 0], span = (a) => (a.trail ? a.len * 1.7 : a.len);

/** World positions of the balls, and the three axes of the body. The same curve as spine() in fishpose.js. */
export function pose(a) {
  const B = (a.balls ||= new Float32Array(Math.max(N + 1, SHAPE[a.species].length) * 3)), X = (a.axes ||= new Float32Array(9)), [x, y, z, w] = a.q, L = a.len, shape = SHAPE[a.species], n = shape.length;
  X[0] = 1 - 2 * (y * y + z * z); X[1] = 2 * (x * y + w * z); X[2] = 2 * (x * z - w * y); X[3] = 2 * (x * y - w * z); X[4] = 1 - 2 * (x * x + z * z); X[5] = 2 * (y * z + w * x); X[6] = 2 * (x * z + w * y); X[7] = 2 * (y * z - w * x); X[8] = 1 - 2 * (x * x + y * y);
  if (a.trail) { for (let i = 0; i < N; i++) { spineAt(a, AT[i], tmp); B[i * 3] = tmp[0]; B[i * 3 + 1] = tmp[1]; B[i * 3 + 2] = tmp[2]; } return; }
  const r = a.attached ? a.ride || 0 : 0, ox = a.x + (a.nx || 0) * r, oy = a.y + (a.ny || 0) * r, oz = a.z + (a.nz || 0) * r;
  // Down the bent spine from the pivot, two steps from ball to ball. The same curve as spine() in fishpose.js.
  let cx = 0, cz = 0, at = 0; const turned = (x) => (x > 0 ? a.bend * x * 0.25 : a.bend * x - (a.bendB || 0) * x * x);
  for (let o = 0; o < n; o++) { const i = ORDER[o], to = shape[i].x; if (o === AHEAD) cx = cz = at = 0; const st = (to - at) / 2; for (let j = 0.5; j < 2; j++) { const h = turned(at + st * j); cx += Math.cos(h) * st; cz += Math.sin(h) * st; } at = to; const h = turned(to); TURN[i * 4] = cx; TURN[i * 4 + 1] = cz; TURN[i * 4 + 2] = Math.cos(h); TURN[i * 4 + 3] = Math.sin(h); }
  for (let i = 0; i < n; i++) {
    const k = shape[i], s = (PIVOT - k.x) / 1.25, wave = waveSize(s) * a.amp * Math.sin((waveAt(s) - a.phase) * TAU), side = (TURN[i * 4 + 1] + TURN[i * 4 + 2] * wave) * L, u = (TURN[i * 4] - TURN[i * 4 + 3] * wave) * L, v = k.y * L;
    B[i * 3] = ox + X[0] * u + X[3] * v + X[6] * side; B[i * 3 + 1] = oy + X[1] * u + X[4] * v + X[7] * side; B[i * 3 + 2] = oz + X[2] * u + X[5] * v + X[8] * side;
  }
}
/** How far a ball of this body reaches towards the unit direction d. */
export const reach = (a, i, x, y, z) => { if (a.trail) return a.len * RIDE; const X = a.axes, k = SHAPE[a.species][i], u = (x * X[0] + y * X[1] + z * X[2]) / LONG, v = (x * X[3] + y * X[4] + z * X[5]) / k.h, w = (x * X[6] + y * X[7] + z * X[8]) / k.w; return a.len / Math.sqrt(u * u + v * v + w * w); };

const hit = { d: 0, x: 0, y: 0, z: 0, i: 0, j: 0 };
/** The deepest contact between two posed bodies: depth, and the direction from b to a. */
function contact(a, b, na = N, nb = N, wide = 0.03) { // two fins may brush each other, that is what fins do
  hit.d = -1; const A = a.balls, B = b.balls, far = a.len * WIDEST[a.species] + b.len * WIDEST[b.species] + wide;
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
    if (i >= FIN && j >= FIN) continue; let x = A[i * 3] - B[j * 3], y = A[i * 3 + 1] - B[j * 3 + 1], z = A[i * 3 + 2] - B[j * 3 + 2]; const l = Math.hypot(x, y, z); if (l > far) continue;
    if (l < 1e-4) { x = a.axes[6]; y = a.axes[7]; z = a.axes[8]; } else { x /= l; y /= l; z /= l; }
    const d = reach(a, i, x, y, z) + reach(b, j, x, y, z) - l; if (d > hit.d) { hit.d = d; hit.x = x; hit.y = y; hit.z = z; hit.i = i; hit.j = j; }
  }
  return hit;
}
const walks = (a) => a.anim || a.species === 'snail', tailed = (a) => a.swims && !a.trail; // a fish is steered from a point well ahead of its middle: towards a walker it is measured from the middle, or its tail would sweep through unseen
/** How fast the ball i of a fish moves: its way, its turn and the beat of its tail. */
function moving(a, i, out) {
  const X = a.axes, k = SHAPE[a.species][i], s = (PIVOT - k.x) / 1.25, A = waveSize(s) * a.amp, L = a.len, side = L * (a.yr * k.x - A * TAU * a.freq * Math.cos((waveAt(s) - a.phase) * TAU)), on = a.speed * L;
  out[0] = X[0] * on + X[6] * side; out[1] = X[1] * on + X[7] * side; out[2] = X[2] * on + X[8] * side; return out;
}
const pairs = (M, fn) => {
  const list = M.swimmers ||= M.agents.filter((a) => a.swims || a.trail || a.anim || a.species === 'snail').filter((a) => a.species !== 'frog'), n = list.length;
  for (let i = 1; i < n; i++) { const a = list[i]; let j = i - 1; while (j >= 0 && list[j].x > a.x) { list[j + 1] = list[j]; j--; } list[j + 1] = a; } // nearly in order from the last frame
  for (let i = 0; i < n; i++) list[i].posed = false;
  for (let i = 0; i < n; i++) { const a = list[i]; for (let j = i + 1; j < n; j++) {
    const b = list[j], mixed = (walks(a) && tailed(b)) || (walks(b) && tailed(a)), y = b.y - a.y; let x = b.x - a.x, z = b.z - a.z, R = (span(a) + span(b)) * 0.62; if (x > (span(a) + (M.by.kuhli.length ? 1.4 : 0.8)) * 0.62 + 0.12) break; if (Math.abs(z) > 1.2 || Math.abs(y) > 1.2) continue;
    if (mixed) { const f = tailed(a) ? a : b, m = (f === a ? 0.26 : -0.26) * f.len; x += Math.cos(f.yaw) * m; z += Math.sin(f.yaw) * m; R += 0.1; } if ((a.trail && b.trail) || a.gone || b.gone || a.state === 'buried' || b.state === 'buried') continue; if (x * x + y * y + z * z > R * R) continue;
    if (!a.posed) { pose(a); a.posed = true; } if (!b.posed) { pose(b); b.posed = true; } fn(a, b, mixed);
  } }
};
/** Moves bodies apart, softly over a few frames. The smaller one gives way more, a fish that holds on to something does not. */
export function collide(M, dt) {
  const k = 1 - Math.exp(-dt * 34);
  // Who stands on something is moved along it, never off it.
  const shift = (f, x, y, z, m) => {
    if (!f.attached) { f.x += x * m; f.z += z * m; if (!f.low) f.y += y * m; return; }
    const n = x * f.nx + y * f.ny + z * f.nz; x -= f.nx * n; y -= f.ny * n; z -= f.nz * n; const l = Math.hypot(x, y, z); if (l < 0.25) { const s = f.hand; x = (f.ny * f.h[2] - f.nz * f.h[1]) * s; y = (f.nz * f.h[0] - f.nx * f.h[2]) * s; z = (f.nx * f.h[1] - f.ny * f.h[0]) * s; } else { x /= l; y /= l; z /= l; }
    const on = x * f.h[0] + y * f.h[1] + z * f.h[2]; if (on < -0.3) f.bump = M.t; const w = f.leafOn; if (w) { w.u = clamp(w.u + ((Math.abs(on) < 0.4 ? 0.4 * (on < 0 ? -1 : 1) : on) * w.dir * m) / (w.p.long || 1), 0.04, 0.96); return; } f.x += x * m; f.y += y * m; f.z += z * m; { const e = f.node?.kind === 'glass' ? 0 : 0.08; f.x = clamp(f.x, e - HALF.x, HALF.x - e); f.z = clamp(f.z, e - HALF.z, HALF.z - e); } // not through the pane beside it
  };
  const stands = (a) => a.attached && !a.swims, rank = (a) => (a.trail || (a.species === 'oto' && a.attached) ? 3 : a.species === 'snail' ? 2 : stands(a) ? 1 : 0); // the higher does not give way to the lower
  const part = (a, b, again, mixed) => {
    const c = mixed ? contact(a, b, tailed(a) ? N + 1 : N, tailed(b) ? N + 1 : N, NEAR) : contact(a, b, whole(a), whole(b)), size = a.low || b.low || mixed ? 1 : clamp((a.len + b.len) / 0.8, 1, 2.2), skin = a.low && b.low ? 0.045 : 0.022 * size ** 1.5; /* large bodies need more warning and a longer way */ // on the ground they keep a little more room
    if (mixed && c.d > -NEAR) { const f = tailed(a) ? a : b, w = f === a ? b : a, s = f === a ? -1 : 1, i = f === a ? c.i : c.j, X = c.x * s, Y = c.y * s, Z = c.z * s, v = moving(f, i, tmp); felt(M, w, f, c.d, X, Y, Z, Math.max(v[0] * X + v[1] * Y + v[2] * Z, 0.6 * Math.hypot(v[0], v[1], v[2])), i === FIN); }
    if (c.d < -skin) return;
    const soft = (c.i >= FIN || c.j >= FIN) && !a.low && !b.low; // a fin gives way gently, or a dense school would twitch
    const ra = rank(a), rb = rank(b), both = ra === 3 && rb === 3 && !a.trail && !b.trail, ma = !both && (ra === 3 || ra > rb) ? 0 : b.len ** 2, mb = !both && (rb === 3 || rb > ra) ? 0 : a.len ** 2, sum = ma + mb; if (!sum) return; let wa = !!a.low === !!b.low || !ma || !mb ? ma / sum : a.low ? 0.15 : 0.85; // one that lies on the ground cannot give way downwards
    const d = c.d; let { x, y, z } = c, need = 1; if (a.presses === b) wa = 0.15 + 0.75 * Math.abs(y) * (b.low ? 1 : 0); else if (b.presses === a) wa = 0.85 - 0.75 * Math.abs(y) * (a.low ? 1 : 0); // whoever is pushed on purpose is the one that moves
      if (a.low || b.low) { y = a.low && b.low ? 0 : y; const l = Math.hypot(x, y, z); if (l < 0.2) { x = a.axes[6]; z = a.axes[8]; } else { x /= l; y /= l; z /= l; need = 1 / Math.max(l, 0.4); } } // on the ground they part sideways, and that takes a longer way
    const m = Math.min(Math.max(d, 0) * (soft ? 0.3 * size ** 0.7 : 0.85) * need + skin * k * 0.5 * Math.min(1, (d + skin) / skin), (both ? 0.25 : soft ? 0.5 * size : 1.8 * size) * dt); // two otos on one spot slide apart slowly
    for (const [f, w, s] of [[a, wa, 1], [b, 1 - wa, -1]]) { if (!w) continue; shift(f, x * s, y * s, z * s, m * w); if (!again && !f.anim && !f.attached) f.yr += clamp((-f.axes[2] * x + f.axes[0] * z) * s, -1, 1) * w * dt * (soft ? 4 : 9); } // and turns away from it
    if ((again || 0) < 3 && d > (again ? 0.004 : 0) && a.low && b.low) { pose(a); pose(b); part(a, b, (again || 0) + 1); } // a tail freed may leave a flank stuck
  };
  pairs(M, (a, b, mixed) => { if (!a.air && !b.air) part(a, b, 0, mixed); });
}
/** Pairs whose drawn bodies cut into each other by more than half a millimetre. */
export function overlaps(M) { const out = []; pairs(M, (a, b, mixed) => { const c = mixed ? contact(a, b, tailed(a) ? N + 1 : N, tailed(b) ? N + 1 : N) : contact(a, b, whole(a), whole(b)); if (c.d > 0.005) out.push([a, b, c.d]); }); return out; }

/** Keeps the whole length of a fish off wood and stone, not only its middle: it slides past and turns along the wall. */
export function offWalls(M, a, dt) {
  const w = (a.wall ||= [0, 0, 0]), skin = 0.02 + a.len * 0.035, L = a.len; if (a.tight || (a.steep && a.pk) || a.free > M.t || (!w[0] && !w[2] && M.nav.hard(a.x, a.y, a.z) > L * 0.75)) return; pose(a); const B = a.balls; let top = 0, at = -1;
  for (const i of [0, 2, 4, 5]) { const d = SHAPE[a.species][i].h * L * 0.75 + skin - M.nav.hard(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]); if (d > top) { top = d; at = i; } }
  if (at >= 0) M.nav.grad(B[at * 3], B[at * 3 + 1], B[at * 3 + 2], tmp, M.nav.hard); const v = at < 0 ? 0 : Math.min(top * 14, 1.8), k = 1 - Math.exp(-dt * 14);
  for (let i = 0; i < 3; i++) w[i] += (v ? (a.low && i === 1 ? Math.max(0, tmp[i] * v) : tmp[i] * v) - w[i] : -w[i]) * k; if (!v && Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) < 1e-3) w[0] = w[1] = w[2] = 0; a.x += w[0] * dt; a.y += w[1] * dt; a.z += w[2] * dt;
  if (at >= 0 && at < 3) { const into = Math.cos(a.yaw) * tmp[0] + Math.sin(a.yaw) * tmp[2]; if (into < -0.3) a.speed *= Math.exp(-dt * 9 * -into); } // slows down head-on
  if (at >= 0) a.yr += clamp((-Math.sin(a.yaw) * tmp[0] + Math.cos(a.yaw) * tmp[2]) * (at < 3 ? 1 : -1), -1, 1) * Math.min(1, top * 8) * dt * 8;
}
/** How deep the drawn body sits in wood or stone, for the tests. */
export function inStone(M, a) { pose(a); let d = 0; for (let i = 0; i < N; i++) d = Math.max(d, SHAPE[a.species][i].w * 0.8 * a.len - M.nav.hard(a.balls[i * 3], a.balls[i * 3 + 1], a.balls[i * 3 + 2])); return d; }
/** Looks half a second ahead and steers clear of whoever would be met. The one behind or below does most of the dodging. */
export function dodge(M, a) {
  if (a.esc > 0 || a.air || a.state === 'court' || (a.low && a.ws < 0.1)) return; const f = Math.cos(a.yaw), h = Math.sin(a.yaw), va = a.speed * a.len, look = 0.6; let X = 0, Y = 0, Z = 0, brake = 0;
  for (const b of M.near(a.x, a.y, a.z, 0.35 + a.len + va * look)) {
    if (b === a || (!b.swims && !(a.low && b.attached)) || b === a.target || b === a.rival) continue;
    const vb = b.swims ? b.speed * b.len : 0, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, ux = Math.cos(b.yaw) * vb - f * va, uz = Math.sin(b.yaw) * vb - h * va, uu = ux * ux + uz * uz, t = clamp(-(dx * ux + dz * uz) / (uu + 1e-4), 0, look);
    const cx = dx + ux * t, cz = dz + uz * t, d = Math.hypot(cx, dy * 1.2, cz), need = (a.len + b.len) * (a.low && b.low ? 0.46 : 0.34) + 0.02; if (d > need) continue;
    const ahead = dx * f + dz * h, k = (1 - d / need) * (1 - t * 0.7) * (ahead > 0 || dy > 0.02 ? 1.5 : 0.5) * clamp(b.len / a.len, 0.6, 1.8) * (a.low ? 1.7 : 1);
    let px = -cx, pz = -cz; const l = Math.hypot(px, pz); if (l < 0.03) { px = -h * a.hand; pz = f * a.hand; } else { px /= l; pz /= l; }
    X += px * k; Z += pz * k; if (!a.low) Y -= Math.sign(dy || a.hand) * k * 0.6; if (ahead > 0 && va > vb) brake = Math.max(brake, k);
  }
  a.brake = clamp(brake, 0, 1) * 0.5; if (!X && !Z) return;
  a.wx += X; a.wy += Y; a.wz += Z; const l = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= l; a.wy = clamp(a.wy / l, -0.7, 0.7); a.wz /= l; a.ws *= 1 - (a.low ? 0.85 : 0.55) * clamp(brake, 0, 1); if (a.low && brake > 0.5) a.speed *= 0.85;
}
/** Keeps a point with that much room round it out of a posed fish, fins and all. Writes the push into out and says how deep it was. */
export function clearOf(a, x, y, z, room, out) {
  let d = 0; const B = a.balls, n = whole(a); for (let i = 0; i < n; i++) { let u = x - B[i * 3], v = y - B[i * 3 + 1], w = z - B[i * 3 + 2]; const l = Math.hypot(u, v, w) || 1e-4; if (l > a.len * 0.5 + room) continue; u /= l; v /= l; w /= l; const k = reach(a, i, u, v, w) + room - l; if (k > d) { d = k; out[0] = u; out[1] = v; out[2] = w; } } return d;
}
