// What animals do to the plants around them: a coarse field over the whole tank that holds how far leaves are pushed aside.
// Each cell is a damped spring, so a leaf gives way, swings back and settles by itself. Plants read it with touchAt.
import { Storage3DTexture, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, Vector4 } from 'three/webgpu';
import { Fn, vec3, vec4, float, uniform, uniformArray, instancedArray, instanceIndex, int, uvec3, textureStore, texture3D, exp, dot, length, Loop, min, smoothstep } from 'three/tsl';
import { HALF } from '../config.js';

const NX = 96, NY = 40, NZ = 36, CELL = 0.25, MAX = 48;
const make = (name) => {
  const t = new Storage3DTexture(NX, NY, NZ);
  Object.assign(t, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, wrapR: ClampToEdgeWrapping, name });
  return t;
};
const now = make('touch'), before = make('touch before');
const place = (p) => p.add(vec3(HALF.x, 0, HALF.z)).div(vec3(NX * CELL, NY * CELL, NZ * CELL));
/**
 * How far a perfectly loose leaf at the resting place p (world units) is pushed aside, as a vec3 of up to about 0.4 units.
 * Multiply by how much the plant gives there: 0 at the foot, 1 at the tip of a soft leaf, about 0.2 for a stiff one.
 * `last` gives the state of the previous frame, for motion vectors.
 */
export const touchAt = (p, last = false) => texture3D(last ? before : now, place(p)).level(0).xyz;

/**
 * How a plant gives way, the same in every tank: add this to where a point of it stands. loose: 0 at the foot, 1 at the tip of something soft.
 * It parts from low down, as reeds do, so that a body can pass between the stems and not only between their tips. stiff: 0 for grass, 1 for a woody stalk.
 */
export const givesWay = (p, loose, last = false, stiff = 0) => touchAt(p, last).mul(smoothstep(0, 0.32 + 0.6 * stiff, loose)).mul(1 - 0.75 * stiff);

/** The bodies of something long and thin, for set(): points along it, xyz in one flat array, close enough together and wide enough that no gap is left in the field. put(x, y, z, r) is called for each. */
export function alongBody(points, count, thick, put) {
  let gone = 1; for (let i = 0; i < count; i++) { const k = i * 3, step = i ? Math.hypot(points[k] - points[k - 3], points[k + 1] - points[k - 2], points[k + 2] - points[k - 1]) : 0; gone += step; if (gone < CELL * 1.1) continue; gone = 0; put(points[k], points[k + 1], points[k + 2], wide(thick)); }
}
/** No body may be thinner than the field can hold: what fits inside one cell would push the leaves on either side of it, but not those in its way. */
const wide = (r) => Math.max(r * 1.5 + 0.1, 0.16);

export function createTouch(renderer) {
  const bodies = Array.from({ length: MAX }, () => new Vector4()), going = Array.from({ length: MAX }, () => new Vector4());
  const uBody = uniformArray(bodies, 'vec4'), uGoing = uniformArray(going, 'vec4'), uCount = uniform(0, 'int'), uDt = uniform(1 / 60);
  const N = NX * NY * NZ, off = instancedArray(N, 'vec4'), vel = instancedArray(N, 'vec4');
  const step = Fn(() => {
    const i = int(instanceIndex), x = i.mod(NX), y = i.div(NX).mod(NY), z = i.div(NX * NY), cell = uvec3(x, y, z);
    const p = vec3(float(x), float(y), float(z)).add(0.5).mul(CELL).sub(vec3(HALF.x, 0, HALF.z)).toVar(), to = vec3(0).toVar();
    Loop({ start: int(0), end: uCount, type: 'int', condition: '<' }, ({ i: k }) => {
      const b = uBody.element(k), d = p.sub(b.xyz).toVar(), q = length(d).div(b.w.add(0.22)).toVar(), w = exp(q.mul(q).mul(-1.3));
      // Aside, and a little along with the water the animal drags behind it.
      to.addAssign(d.mul(vec3(1, 0.6, 1)).div(length(d).add(0.05)).mul(b.w.mul(0.8).add(0.1)).add(uGoing.element(k).xyz.mul(0.07)).mul(w));
    });
    to.mulAssign(min(float(0.45).div(length(to).max(1e-4)), 1));
    const o = off.element(i).xyz.toVar(), v = vel.element(i).xyz.toVar();
    textureStore(before, cell, vec4(o, 1)).toWriteOnly();
    v.addAssign(to.sub(o).mul(70).sub(v.mul(5.5)).mul(uDt)); o.addAssign(v.mul(uDt));
    o.mulAssign(float(1).sub(dot(o, o).lessThan(1e-9).select(float(1), float(0))));
    off.element(i).assign(vec4(o, 0)); vel.element(i).assign(vec4(v, 0));
    textureStore(now, cell, vec4(o, 1)).toWriteOnly();
  })().compute(N);
  return {
    /** Animals that touch plants this frame, nearest to the eye first: [{ x, y, z, r, vx, vy, vz }], r about half the body height. */
    set(list) {
      const n = Math.min(MAX, list.length); uCount.value = n;
      for (let i = 0; i < n; i++) { const a = list[i]; bodies[i].set(a.x, a.y, a.z, a.r); going[i].set(a.vx || 0, a.vy || 0, a.vz || 0, 0); }
    },
    update(dt) { if (dt > 0) { uDt.value = Math.min(dt, 1 / 40); renderer.compute(step); } },
  };
}
