// Leaves meet the glass softly. All plants, above and below the water, bend against the inside of the four panes with the same curve.
import { float, vec3, abs, sign, select } from 'three/tsl';
import { HALF } from '../config.js';

/** Nothing comes closer to the pane than GAP. The curve starts KNEE before that. */
export const GAP = 0.03, KNEE = 0.3;
/** Room of a plant: distance of its root from the nearest pane. A root next to the glass gets a short knee, so that it stays in its soil. */
export const roomOf = (x, z) => Math.max(0.01, Math.min(GAP + KNEE, HALF.x - Math.abs(x), HALF.z - Math.abs(z)));
const curve = (room) => { const gap = Math.min(GAP, room / 2); return [gap, Math.min(KNEE, room - gap)]; };
const bend = (x, half, room) => { const [gap, k] = curve(room), d = Math.abs(x) - (half - gap - k); return d <= 0 ? x : Math.sign(x) * (half - gap - (k * k) / (k + d)); };
/** The same for a point of a merged mesh, from its resting place. */
export const roomNode = (q) => float(HALF.x).sub(abs(q.x)).min(float(HALF.z).sub(abs(q.z))).clamp(0.01, GAP + KNEE);
/** For the CPU: where the point p of a plant ends up. */
export const pressedAt = (p, room = GAP + KNEE) => [bend(p[0], HALF.x, room), p[1], bend(p[2], HALF.z, room)];

/** The same for shaders. Apply it last, after sway, touch and widening. q: world position, room: float node. */
const parts = (room) => { const r = float(room).max(0.01), gap = r.mul(0.5).min(GAP); return [gap, r.sub(gap).min(KNEE)]; };
export const pressed = (q, room = GAP + KNEE) => {
  const [gap, k] = parts(room), one = (x, half) => { const d = abs(x).sub(float(half).sub(gap).sub(k)); return select(d.greaterThan(0), sign(x).mul(float(half).sub(gap).sub(k.mul(k).div(k.add(d.max(0))))), x); };
  return vec3(one(q.x, HALF.x), q.y, one(q.z, HALF.z));
};
/** Share of its free movement that is left to a point already pressed to p. For motion vectors. */
export const slack = (p, room = GAP + KNEE) => {
  const [gap, k] = parts(room), one = (x, half) => { const g = float(half).sub(gap).sub(abs(x)).div(k).clamp(0, 1); return g.mul(g); };
  return vec3(one(p.x, HALF.x), 1, one(p.z, HALF.z));
};
