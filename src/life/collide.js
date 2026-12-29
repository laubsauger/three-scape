// Fish have bodies: a row of flattened balls along the spine as it is drawn, with its bend and its beat. Nobody swims through anybody.
import { FISH, S } from './species.js';
import { PIVOT } from './fishmesh.js';
import { clamp } from './brain.js';
import { spineAt, RIDE } from './loach.js';

const AT = [0.06, 0.22, 0.38, 0.54, 0.72, 0.92], N = AT.length, LONG = 0.1, TAU = Math.PI * 2;
const at = (t, s) => { let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const k = (s - S[i]) / (S[i + 1] - S[i]); return t[i] + (t[i + 1] - t[i]) * k; };
const SHAPE = {}; for (const [n, sp] of Object.entries(FISH)) SHAPE[n] = AT.map((s) => { const u = at(sp.U, s), d = at(sp.D, s); return { x: PIVOT - s, y: (u - d) / 2, h: (u + d) / 2, w: at(sp.W, s) }; });
const ORDER = [1, 0, 2, 3, 4, 5], AHEAD = 2, TURN = new Float64Array(N * 4); // from the pivot forward, then from the pivot back
const WIDEST = {}; for (const n in SHAPE) WIDEST[n] = Math.max(LONG, ...SHAPE[n].map((k) => Math.max(k.h, k.w)));
WIDEST.kuhli = RIDE; const tmp = [0, 0, 0], span = (a) => (a.trail ? a.len * 1.7 : a.len);

/** World positions of the balls, and the three axes of the body. The same curve as spine() in fishpose.js. */
export function pose(a) {
  const B = (a.balls ||= new Float32Array(N * 3)), X = (a.axes ||= new Float32Array(9)), [x, y, z, w] = a.q, L = a.len, shape = SHAPE[a.species];
  X[0] = 1 - 2 * (y * y + z * z); X[1] = 2 * (x * y + w * z); X[2] = 2 * (x * z - w * y); X[3] = 2 * (x * y - w * z); X[4] = 1 - 2 * (x * x + z * z); X[5] = 2 * (y * z + w * x); X[6] = 2 * (x * z + w * y); X[7] = 2 * (y * z - w * x); X[8] = 1 - 2 * (x * x + y * y);
  if (a.trail) { for (let i = 0; i < N; i++) { spineAt(a, AT[i], tmp); B[i * 3] = tmp[0]; B[i * 3 + 1] = tmp[1]; B[i * 3 + 2] = tmp[2]; } return; }
  const r = a.attached ? a.ride || 0 : 0, ox = a.x + (a.nx || 0) * r, oy = a.y + (a.ny || 0) * r, oz = a.z + (a.nz || 0) * r;
  // Down the bent spine from the pivot, two steps from ball to ball. The same curve as spine() in fishpose.js.
  let cx = 0, cz = 0, at = 0; const turned = (x) => (x > 0 ? a.bend * x * 0.25 : a.bend * x - (a.bendB || 0) * x * x);
  for (let o = 0; o < N; o++) { const i = ORDER[o], to = shape[i].x; if (o === AHEAD) cx = cz = at = 0; const st = (to - at) / 2; for (let j = 0.5; j < 2; j++) { const h = turned(at + st * j); cx += Math.cos(h) * st; cz += Math.sin(h) * st; } at = to; const h = turned(to); TURN[i * 4] = cx; TURN[i * 4 + 1] = cz; TURN[i * 4 + 2] = Math.cos(h); TURN[i * 4 + 3] = Math.sin(h); }
  for (let i = 0; i < N; i++) {
    const k = shape[i], s = (PIVOT - k.x) / 1.25, A = (s * s * 0.1625 - s * 0.0825 + 0.02) * a.amp * 1.25, wave = A * Math.sin((s - a.phase) * TAU), side = (TURN[i * 4 + 1] + TURN[i * 4 + 2] * wave) * L, u = (TURN[i * 4] - TURN[i * 4 + 3] * wave) * L, v = k.y * L;
    B[i * 3] = ox + X[0] * u + X[3] * v + X[6] * side; B[i * 3 + 1] = oy + X[1] * u + X[4] * v + X[7] * side; B[i * 3 + 2] = oz + X[2] * u + X[5] * v + X[8] * side;
  }
}
/** How far a ball of this body reaches towards the unit direction d. */
export const reach = (a, i, x, y, z) => { if (a.trail) return a.len * RIDE; const X = a.axes, k = SHAPE[a.species][i], u = (x * X[0] + y * X[1] + z * X[2]) / LONG, v = (x * X[3] + y * X[4] + z * X[5]) / k.h, w = (x * X[6] + y * X[7] + z * X[8]) / k.w; return a.len / Math.sqrt(u * u + v * v + w * w); };

const hit = { d: 0, x: 0, y: 0, z: 0 };
/** The deepest contact between two posed bodies: depth, and the direction from b to a. */
function contact(a, b) {
  hit.d = -1; const A = a.balls, B = b.balls, far = a.len * WIDEST[a.species] + b.len * WIDEST[b.species] + 0.03;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    let x = A[i * 3] - B[j * 3], y = A[i * 3 + 1] - B[j * 3 + 1], z = A[i * 3 + 2] - B[j * 3 + 2]; const l = Math.hypot(x, y, z); if (l > far) continue;
    if (l < 1e-4) { x = a.axes[6]; y = a.axes[7]; z = a.axes[8]; } else { x /= l; y /= l; z /= l; }
    const d = reach(a, i, x, y, z) + reach(b, j, x, y, z) - l; if (d > hit.d) { hit.d = d; hit.x = x; hit.y = y; hit.z = z; }
  }
  return hit;
}
const pairs = (M, fn) => {
  const list = M.swimmers ||= M.agents.filter((a) => a.swims || a.trail), n = list.length;
  for (let i = 1; i < n; i++) { const a = list[i]; let j = i - 1; while (j >= 0 && list[j].x > a.x) { list[j + 1] = list[j]; j--; } list[j + 1] = a; } // nearly in order from the last frame
  for (let i = 0; i < n; i++) list[i].posed = false;
  for (let i = 0; i < n; i++) { const a = list[i]; for (let j = i + 1; j < n; j++) {
    const b = list[j], R = (span(a) + span(b)) * 0.62, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; if (x > (span(a) + (M.by.kuhli.length ? 1.4 : 0.8)) * 0.62) break; if ((a.trail && b.trail) || a.state === 'buried' || b.state === 'buried') continue; if (x * x + y * y + z * z > R * R) continue;
    if (!a.posed) { pose(a); a.posed = true; } if (!b.posed) { pose(b); b.posed = true; } fn(a, b);
  } }
};
/** Moves bodies apart, softly over a few frames. The smaller one gives way more, a fish that holds on to something does not. */
export function collide(M, dt) {
  const k = 1 - Math.exp(-dt * 34);
  const part = (a, b, again) => {
    const c = contact(a, b), skin = 0.022; if (c.d < -skin) return;
    const ma = a.trail || (a.species === 'oto' && a.attached) ? 0 : b.len ** 2, mb = b.trail || (b.species === 'oto' && b.attached) ? 0 : a.len ** 2, sum = ma + mb; if (!sum) return; const wa = !!a.low === !!b.low || !ma || !mb ? ma / sum : a.low ? 0.15 : 0.85; // one that lies on the ground cannot give way downwards
    const d = c.d; let { x, y, z } = c, need = 1; if (a.low || b.low) { y = a.low && b.low ? 0 : y; const l = Math.hypot(x, y, z); if (l < 0.2) { x = a.axes[6]; z = a.axes[8]; } else { x /= l; y /= l; z /= l; need = 1 / Math.max(l, 0.4); } } // on the ground they part sideways, and that takes a longer way
    const m = Math.min(Math.max(d, 0) * 0.85 * need + skin * k * 0.5 * Math.min(1, (d + skin) / skin), 1.8 * dt);
    for (const [f, w, s] of [[a, wa, 1], [b, 1 - wa, -1]]) { if (!w) continue; f.x += x * m * w * s; f.z += z * m * w * s; if (!f.low) f.y += y * m * w * s; if (!again) f.yr += clamp((-f.axes[2] * x + f.axes[0] * z) * s, -1, 1) * w * dt * 9; } // and turns away from it
    if (!again && d > 0 && a.low && b.low) { pose(a); pose(b); part(a, b, true); }
  };
  pairs(M, (a, b) => { if (!a.air && !b.air) part(a, b, false); });
}
/** Pairs whose drawn bodies cut into each other by more than half a millimetre. */
export function overlaps(M) { const out = []; pairs(M, (a, b) => { const c = contact(a, b); if (c.d > 0.005) out.push([a, b, c.d]); }); return out; }

/** Looks half a second ahead and steers clear of whoever would be met. The one behind or below does most of the dodging. */
export function dodge(M, a) {
  if (a.esc > 0 || a.air || a.state === 'court' || (a.low && a.ws < 0.1)) return; const f = Math.cos(a.yaw), h = Math.sin(a.yaw), va = a.speed * a.len, look = 0.6; let X = 0, Y = 0, Z = 0, brake = 0;
  for (const b of M.near(a.x, a.y, a.z, 0.35 + a.len + va * look)) {
    if (b === a || !b.swims || b === a.target || b === a.rival) continue;
    const vb = b.speed * b.len, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, ux = Math.cos(b.yaw) * vb - f * va, uz = Math.sin(b.yaw) * vb - h * va, uu = ux * ux + uz * uz, t = clamp(-(dx * ux + dz * uz) / (uu + 1e-4), 0, look);
    const cx = dx + ux * t, cz = dz + uz * t, d = Math.hypot(cx, dy * 1.2, cz), need = (a.len + b.len) * (a.low && b.low ? 0.46 : 0.34) + 0.02; if (d > need) continue;
    const ahead = dx * f + dz * h, k = (1 - d / need) * (1 - t * 0.7) * (ahead > 0 || dy > 0.02 ? 1.5 : 0.5) * clamp(b.len / a.len, 0.6, 1.8) * (a.low ? 1.7 : 1);
    let px = -cx, pz = -cz; const l = Math.hypot(px, pz); if (l < 0.03) { px = -h * a.hand; pz = f * a.hand; } else { px /= l; pz /= l; }
    X += px * k; Z += pz * k; if (!a.low) Y -= Math.sign(dy || a.hand) * k * 0.6; if (ahead > 0 && va > vb) brake = Math.max(brake, k);
  }
  a.brake = clamp(brake, 0, 1) * 0.5; if (!X && !Z) return;
  a.wx += X; a.wy += Y; a.wz += Z; const l = Math.hypot(a.wx, a.wy, a.wz) || 1; a.wx /= l; a.wy = clamp(a.wy / l, -0.7, 0.7); a.wz /= l; a.ws *= 1 - (a.low ? 0.85 : 0.55) * clamp(brake, 0, 1); if (a.low && brake > 0.5) a.speed *= 0.85;
}
