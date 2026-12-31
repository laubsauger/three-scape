// What animals do to the plants around them: a coarse field over the whole tank that holds how far leaves are pushed aside, and in w
// how far one has to go at least to be clear of the animal that is there. Water carries a leaf and slows it: it gives way without haste, comes back
// slower still, and never swings past where it stood. Every plant of every tank reads it through givesWay; whatever only drifts in the water, like dust, through touchAt.
import { Storage3DTexture, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, Vector4 } from 'three/webgpu';
import { Fn, vec3, vec4, float, uniform, uniformArray, instancedArray, instanceIndex, int, uvec3, textureStore, texture3D, exp, dot, length, Loop, min, max, mix, smoothstep } from 'three/tsl';
import { HALF } from '../config.js';

const NX = 96, NY = 40, NZ = 36, CELL = 0.25, MAX = 192, STRIPS = 24, WIDE = (NX * CELL) / STRIPS, LIST = 768;
/**
 * How plants answer, in one place; scripts/touchtest.mjs reads the same numbers.
 * grip: the least a tiny animal moves of its own width, and between which half widths it grows to all of it. A tetra weighs next to nothing, a leaf in water hangs on more than that.
 * push: how far aside, per half width; more than 1, as the animal has passed before a leaf has gone all the way.
 * reach: how far past its skin an animal is felt. Not less: a body that slips between two cells of the field would push in pulses.
 * need: from here to there past the skin what stands in the way must yield. wake: how far a leaf is drawn along, per speed, up to a speed of `fast`.
 * out, home: how quickly a leaf gives way and returns, rad/s; over 1 in `damp` means it never overshoots. clear: the same for the way out it has to go.
 */
export const GIVE = { push: 1.6, grip: 0.35, small: 0.012, large: 0.075, reach: 0.17, need: [0.06, 0.28], wake: 0.05, fast: 1.2, out: 9, home: 2.6, damp: 1.1, clear: [9, 2.2], most: 0.45 };
const gripOf = (b) => { const x = Math.min(1, Math.max(0, (b - GIVE.small) / (GIVE.large - GIVE.small))); return GIVE.grip + (1 - GIVE.grip) * x * x * (3 - 2 * x); };
const make = (name) => {
  const t = new Storage3DTexture(NX, NY, NZ);
  Object.assign(t, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, wrapR: ClampToEdgeWrapping, name });
  return t;
};
const now = make('touch'), before = make('touch before');
const place = (p) => p.add(vec3(HALF.x, 0, HALF.z)).div(vec3(NX * CELL, NY * CELL, NZ * CELL));
const field = (p, last) => texture3D(last ? before : now, place(p)).level(0);
/**
 * How far a perfectly loose leaf at the resting place p (world units) is pushed aside, as a vec3 of up to about 0.4 units.
 * Multiply by how much the plant gives there: 0 at the foot, 1 at the tip of a soft leaf, about 0.2 for a stiff one.
 * `last` gives the state of the previous frame, for motion vectors.
 */
export const touchAt = (p, last = false) => field(p, last).xyz;

/** How much of a push a plant takes. loose: 0 at the foot, 1 at the tip of something soft, and it yields from low down, as reeds do. stiff: 0 for grass, 1 for a woody stalk. The number and the node say the same. */
export const yields = (loose, stiff = 0) => { const x = Math.min(1, Math.max(0, loose / (0.1 + 0.6 * stiff))); return x * x * (3 - 2 * x) * (1 - 0.75 * stiff); };
const yieldsNode = (loose, stiff) => smoothstep(0, 0.1 + 0.6 * stiff, loose).mul(1 - 0.75 * stiff);
/**
 * The way out for a point at p that takes `much` (0..1, see yields) of a push. The field alone fades to nothing in the very path of an animal, where leaves on either side
 * are sent opposite ways. So what stands there is moved at least as far as the animal is wide. part: how near to the middle line both sides still
 * part; the wider the animal, the softer that change of sides, or a leaf would flick across while a fish passes. Small for blades that stand alone, larger where leaves hang on one stem and would be torn from it.
 */
export const pushed = (p, much, last = false, part = 0.02) => {
  const f = field(p, last).toVar(), l = length(f.xz), by = max(f.w.div(l.add(f.w.mul(0.4)).add(part)), 1), d = f.xyz.mul(vec3(by, 1, by)).mul(much).toVar();
  return d.sub(vec3(0, dot(d.xz, d.xz), 0)); // what leans over gets lower
};
/** How a plant gives way, the same in every tank: add this to where a point of it stands. See yields and pushed. */
export const givesWay = (p, loose, last = false, stiff = 0, part = 0.02) => pushed(p, yieldsNode(loose, stiff), last, part);

/** The bodies of something long and thin, for set(): points along it, xyz in one flat array, close enough together and wide enough that no gap is left in the field. put(x, y, z, r) is called for each. */
export function alongBody(points, count, thick, put) {
  let gone = 1; for (let i = 0; i < count; i++) { const k = i * 3, step = i ? Math.hypot(points[k] - points[k - 3], points[k + 1] - points[k - 2], points[k + 2] - points[k - 1]) : 0; gone += step; if (gone < CELL * 1.1) continue; gone = 0; put(points[k], points[k + 1], points[k + 2], wide(thick)); }
}
/** No body may be thinner than the field can hold: what fits inside one cell would push the leaves on either side of it, but not those in its way. */
const wide = (r) => Math.max(r * 1.5 + 0.1, 0.16);

export function createTouch(renderer) {
  const four = (n) => Array.from({ length: n }, () => new Vector4()), bodies = four(MAX), axes = four(MAX), going = four(MAX), list = four(LIST), strips = four(STRIPS);
  const uBody = uniformArray(bodies, 'vec4'), uAxis = uniformArray(axes, 'vec4'), uGoing = uniformArray(going, 'vec4'), uList = uniformArray(list, 'vec4'), uStrip = uniformArray(strips, 'vec4'), uDt = uniform(1 / 60);
  const N = NX * NY * NZ, off = instancedArray(N, 'vec4'), vel = instancedArray(N, 'vec4');
  const step = Fn(() => {
    const i = int(instanceIndex), x = i.mod(NX), y = i.div(NX).mod(NY), z = i.div(NX * NY), cell = uvec3(x, y, z);
    const p = vec3(float(x), float(y), float(z)).add(0.5).mul(CELL).sub(vec3(HALF.x, 0, HALF.z)).toVar(), to = vec3(0).toVar(), need = float(0).toVar();
    const strip = uStrip.element(x.div(NX / STRIPS)); // only the animals that reach into this slice of the tank
    Loop({ start: int(strip.x), end: int(strip.y), type: 'int', condition: '<' }, ({ i: n }) => {
      const k = int(uList.element(n).x), b = uBody.element(k), a = uAxis.element(k), e = p.sub(b.xyz).toVar();
      // From the nearest point of the line between nose and tail. A fish is taller than wide, so the way up counts for less.
      const d = e.sub(a.xyz.mul(dot(e, a.xyz).div(dot(a.xyz, a.xyz).add(1e-6)).clamp(-1, 1))).mul(vec3(1, a.w, 1)).toVar(), l = length(d).toVar(), q = l.div(b.w.add(GIVE.reach)), w = exp(q.mul(q).negate());
      // Aside by no more than the animal is wide, and a little along with the water it draws behind it. Nothing in here may jump when a body crosses a cell, so the way aside passes through zero in its middle.
      const go = uGoing.element(k), wide = b.w.mul(go.w).mul(GIVE.push).toVar();
      to.addAssign(d.mul(vec3(1, 0.6, 1)).div(l.mul(l).add(0.01).sqrt()).mul(wide).add(go.xyz.mul(GIVE.wake)).mul(w));
      need.assign(max(need, smoothstep(b.w.add(GIVE.need[0]), b.w.add(GIVE.need[1]), l).oneMinus().mul(wide)));
    });
    to.mulAssign(min(float(GIVE.most).div(length(to).max(1e-4)), 1));
    const was = off.element(i).toVar(), o = was.xyz.toVar(), v = vel.element(i).xyz.toVar(), rate = mix(GIVE.home, GIVE.out, need.mul(30).min(1)).toVar(); // a body presses, the water lets go
    textureStore(before, cell, was).toWriteOnly();
    v.addAssign(to.sub(o).mul(rate.mul(rate)).sub(v.mul(rate.mul(2 * GIVE.damp))).mul(uDt)); o.addAssign(v.mul(uDt));
    o.mulAssign(float(1).sub(dot(o, o).lessThan(1e-11).select(float(1), float(0))));
    const clear = was.w.add(need.sub(was.w).mul(exp(uDt.mul(need.greaterThan(was.w).select(-GIVE.clear[0], -GIVE.clear[1]))).oneMinus())).toVar(), is = vec4(o, clear.mul(clear.greaterThan(1e-3).select(float(1), float(0)))).toVar();
    off.element(i).assign(is); vel.element(i).assign(vec4(v, 0));
    textureStore(now, cell, is).toWriteOnly();
  })().compute(N);
  let used = 0;
  return {
    /** How many bodies are felt at once. */
    room: MAX, get used() { return used; },
    /**
     * Animals that touch plants this frame, the most important first: [{ x, y, z, r, b, ax, ay, az, vx, vy, vz }]. x, y, z: the middle of the body, r: half its height,
     * b: half its width (r if left out), ax, ay, az: from the middle to the nose, for anything longer than it is tall. Every tank hands in its own; the rest is the same for all.
     */
    set(all) {
      const n = (used = Math.min(MAX, all.length)); let at = 0;
      for (let i = 0; i < n; i++) { const a = all[i], b = a.b || a.r; bodies[i].set(a.x, a.y, a.z, b); axes[i].set(a.ax || 0, a.ay || 0, a.az || 0, Math.min(1, (b + 0.1) / (a.r + 0.1))); const g = gripOf(b), v = Math.hypot(a.vx || 0, a.vy || 0, a.vz || 0), k = v > GIVE.fast ? (g * GIVE.fast) / v : g; going[i].set((a.vx || 0) * k, (a.vy || 0) * k, (a.vz || 0) * k, g); }
      for (let s = 0; s < STRIPS; s++) {
        const from = at, x0 = s * WIDE - HALF.x, x1 = x0 + WIDE;
        for (let i = 0; i < n && at < LIST; i++) { const b = bodies[i], reach = Math.abs(axes[i].x) + 2.2 * (b.w + GIVE.reach); if (b.x + reach > x0 && b.x - reach < x1) list[at++].x = i; }
        strips[s].set(from, at, 0, 0);
      }
    },
    update(dt) { if (dt > 0) { uDt.value = Math.min(dt, 1 / 20); renderer.compute(step); } },
  };
}
