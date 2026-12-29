// Clouds of fine dirt that something throws up from the bed: a pool of soft wisps that spread, drift with the current, thin out and settle.
import { Mesh, PlaneGeometry, InstancedBufferGeometry, InstancedBufferAttribute, DynamicDrawUsage, BlendMode, CustomBlending, ZeroFactor, OneFactor } from 'three/webgpu';
import { Fn, dot, vec2, vec3, vec4, float, attribute, uniform, positionGeometry, positionWorld, varying, cameraPosition, mrt, exp, sin, mix, normalize, cross, smoothstep, length } from 'three/tsl';
import { tankMaterial } from '../core/material.js';
import { currentAt, ambientAt, sampleLampBounce } from '../core/medium.js';
import { U } from '../core/env.js';

const MAX = 320, LIFE = 9;

export function buildSilt(world) {
  const at = new InstancedBufferAttribute(new Float32Array(MAX * 4).fill(-99), 4), how = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  at.setUsage(DynamicDrawUsage); how.setUsage(DynamicDrawUsage);
  const g = new InstancedBufferGeometry(), plane = new PlaneGeometry(2, 2);
  g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('normal', plane.attributes.normal);
  g.setAttribute('siltAt', at); g.setAttribute('siltHow', how); g.instanceCount = 1;

  // at: where it starts and when. how: push along x and z, strength, chance (its fraction) plus 1 on sand.
  const uNow = uniform(0), uLit = uniform(0.35), uLift = uniform(2.4), A = attribute('siltAt', 'vec4'), H = attribute('siltHow', 'vec4');
  const age = uNow.sub(A.w).max(0), chance = H.w.fract(), left = float(1).sub(age.div(float(LIFE).mul(chance.mul(0.6).add(0.4)))).clamp(0, 1);
  const spent = float(1).sub(exp(age.mul(-1.7))).div(1.7); // the push is soon used up by the water
  const middle = A.xyz.add(vec3(H.x, H.z.mul(0.35).mul(chance.add(0.4)), H.y).mul(spent)).add(currentAt(A.xyz, U.time).mul(age.mul(0.09))).sub(vec3(0, age.mul(0.012), 0));
  const size = float(0.06).add(float(1).sub(exp(age.mul(-0.7))).mul(H.z.mul(0.3).add(0.16))).mul(chance.mul(0.7).add(0.65));
  const position = Fn(() => {
    const c = middle.toVar(), v = normalize(cameraPosition.sub(c)).toVar(), r = normalize(cross(vec3(0, 1, 0), v)), u = cross(v, r);
    return c.add(r.mul(positionGeometry.x).add(u.mul(positionGeometry.y)).mul(size.mul(left.greaterThan(0).select(1, 0))));
  })();
  const vQ = varying(positionGeometry.xy, 'siltQ'), vK = varying(vec4(H.z, left, chance, H.w.floor()), 'siltK'), vAge = varying(age, 'siltAge'), vBed = varying(A.y, 'siltBed');
  const alpha = Fn(() => {
    // Curls: the round spot is pulled about by slow waves, so its edge is never a circle.
    const s = vK.z.mul(40), q = vQ.add(vec2(sin(vQ.y.mul(3.1).add(s).add(vAge.mul(0.5))), sin(vQ.x.mul(3.7).sub(s).sub(vAge.mul(0.4)))).mul(0.16)).toVar();
    const curl = sin(q.x.mul(6.3).add(s.mul(2)).add(sin(q.y.mul(5.1).add(vAge.mul(0.6))).mul(1.4))).mul(sin(q.y.mul(7.1).sub(s))).mul(0.3).add(0.75);
    const spot = exp(q.dot(q).mul(-3.6)).sub(0.035).max(0).mul(smoothstep(1, 0.75, length(vQ)));
    // It never cuts into the bed with a line, and never fogs the lens.
    return spot.mul(curl).mul(vK.y.mul(vK.y)).mul(smoothstep(0, 0.12, vAge)).mul(vK.x.mul(0.45).add(0.12))
      .mul(smoothstep(-0.03, 0.1, positionWorld.y.sub(vBed))).mul(smoothstep(0.5, 1.6, length(cameraPosition.sub(positionWorld))));
  })();
  const color = mix(vec3(0.16, 0.115, 0.075), vec3(0.5, 0.41, 0.29), vK.w);
  // Lit as a whole from its middle, by the light that is about there. Lit as a surface it would show the light ripples of a flat card.
  const vC = varying(middle, 'siltC'), light = ambientAt(vC, vec3(0, 1, 0)).add(U.keyColor.mul(sampleLampBounce(vC)).mul(uLit));
  const pale = dot(light, vec3(0.25, 0.6, 0.15)).mul(uLift); // the water's green comes with the distance, not with the dust
  const m = tankMaterial({ name: 'silt', color: vec3(0), roughness: float(1), specular: float(0), normal: vec3(0, 1, 0), solid: true, emissive: color.mul(pale).mul(U.keyColor).div(dot(U.keyColor, vec3(0.25, 0.6, 0.15)).max(1e-4)), position });
  m.transparent = true; m.depthWrite = false; m.outputNode = vec4(m.outputNode.xyz, alpha);
  // Only the picture gets it. What lies behind keeps its own normal and its own movement.
  const keep = new BlendMode(CustomBlending); keep.blendSrc = keep.blendSrcAlpha = ZeroFactor; keep.blendDst = keep.blendDstAlpha = OneFactor;
  m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); m.mrtNode.setBlendMode('normal', keep); m.mrtNode.setBlendMode('velocity', keep);
  const mesh = new Mesh(g, m); mesh.name = 'silt'; mesh.renderOrder = 5; mesh.userData.noLod = true;
  world.place(mesh, 'wet', { mirror: false, shadow: false });

  let next = 0, now = 0, last = -99, dirty = false;
  world.silt = {
    lit: uLit,
    /** Dirt flies up at x, y, z. strength 0 to 1, and which way it is pushed. */
    puff(x, y, z, strength = 0.4, vx = 0, vz = 0) {
      const k = Math.min(1, Math.max(0.05, strength)), sand = world.sand?.kind?.(x, z) === 'sand' ? 1 : 0;
      for (let i = 0, n = 2 + Math.round(k * 8); i < n; i++) {
        const a = Math.random() * 6.283, r = Math.random() * (0.05 + 0.12 * k), s = (0.1 + 0.35 * k) * Math.random();
        at.setXYZW(next, x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r, now + Math.random() * 0.15);
        how.setXYZW(next, vx + Math.cos(a) * s, vz + Math.sin(a) * s, k, Math.min(0.99, Math.random()) + sand);
        next = (next + 1) % MAX;
      }
      last = now; dirty = true;
    },
  };
  world.onUpdate((dt) => {
    now += Math.max(0, dt || 0); uNow.value = now;
    g.instanceCount = now - last < LIFE + 1 ? MAX : 1;
    if (dirty) { at.needsUpdate = how.needsUpdate = true; dirty = false; }
  });
}
