// Rimless tank: reflections on the outer panes, total internal reflection on the inner ones, polished green edges.
import { Mesh, PlaneGeometry, BoxGeometry, NodeMaterial, MeshPhysicalNodeMaterial, Group, DoubleSide, CustomBlending, AddEquation, OneFactor, SrcAlphaFactor, NoBlending } from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, positionWorld, cameraPosition, normalize, dot, reflect, screenUV, max, abs, length, select, mix, bool, smoothstep, texture } from 'three/tsl';
import { TANK, HALF, WATER_Y, IOR, LAYER, LAMPS } from '../config.js';
import { path, vApparent, refractedClip, waterEntry, portLine } from './optics.js';
import { transmit, inscatter } from './medium.js';
import { U } from './env.js';

export function createGlass({ env, fresnel, mirrorTex }) {
  const group = new Group();
  const g = TANK.glass;
  const panes = [
    { p: [0, TANK.h / 2, HALF.z], r: [0, 0, 0], w: TANK.w, n: vec3(0, 0, 1) },
    { p: [0, TANK.h / 2, -HALF.z], r: [0, Math.PI, 0], w: TANK.w, n: vec3(0, 0, -1) },
    { p: [HALF.x, TANK.h / 2, 0], r: [0, Math.PI / 2, 0], w: TANK.d, n: vec3(1, 0, 0) },
    { p: [-HALF.x, TANK.h / 2, 0], r: [0, -Math.PI / 2, 0], w: TANK.d, n: vec3(-1, 0, 0) },
  ];
  for (const q of panes) {
    // Outer reflection. Added on top; the glass itself barely absorbs head-on.
    const m = new NodeMaterial();
    Object.assign(m, { name: 'glass outer', side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor });
    m.fragmentNode = Fn(() => {
      path.mode.greaterThan(0.5).or(path.camWet.greaterThan(0.5).and(path.split.lessThan(0.5))).or(path.split.greaterThan(0.5).and(positionWorld.y.lessThan(WATER_Y))).discard();
      const V = normalize(positionWorld.sub(cameraPosition));
      const Nf = select(dot(V, q.n).greaterThan(0), q.n.negate(), q.n);
      const c = dot(V, Nf).negate().max(0.001);
      const F = fresnel(c, float(1), float(1.52)).mul(1.7).min(1);
      // From inside the tank the near panes mirror the scape, not the room, so the room's window fades there.
      const inside = abs(cameraPosition.x).lessThan(HALF.x).and(abs(cameraPosition.z).lessThan(HALF.z)).and(cameraPosition.y.lessThan(TANK.h));
      const refl = env(reflect(V, Nf), float(0.02)).mul(select(inside, 0.02, 1));
      return vec4(refl.mul(F), float(1).sub(F).mul(mix(0.93, 0.985, c)));
    })();
    const mesh = new Mesh(new PlaneGeometry(q.w, TANK.h), m);
    mesh.position.set(...q.p); mesh.rotation.set(...q.r);
    mesh.position.x += Math.sign(q.p[0]) * g; mesh.position.z += Math.sign(q.p[2]) * g;
    mesh.layers.set(LAYER.SURFACE); mesh.renderOrder = 4;
    group.add(mesh);

    // Inner side below the waterline: past the critical angle it is a perfect mirror.
    const im = new NodeMaterial();
    Object.assign(im, { name: 'glass inner', side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor });
    im.vertexNode = refractedClip;
    im.fragmentNode = Fn(() => {
      const C = cameraPosition, A = vApparent.xyz;
      const dist = length(A.sub(C)).toVar();
      const dir = A.sub(C).div(dist).toVar();
      const through = path.mode.greaterThan(0.5), wetCam = path.camWet.greaterThan(0.5);
      const e = waterEntry(C, dir).toVar();
      const tEnter = max(e.x, max(e.y, e.z)).toVar();
      const nAxis = abs(path.plane.xyz);
      const facing = dot(q.n, path.plane.xyz).abs().lessThan(0.5);
      select(wetCam, path.split.lessThan(0.5).or(portLine(C, dir).lessThan(0)), through.and(facing).and(dot(e.xyz, nAxis).greaterThanEqual(tEnter.sub(1e-3))).and(tEnter.lessThan(e.w))).not().discard();
      const X = C.add(dir.mul(dist.sub(vApparent.w)));
      const V = normalize(positionWorld.sub(select(through, X, C)));
      const c = dot(V, q.n).toVar();
      c.lessThan(0.001).discard();
      const F = fresnel(c, float(IOR), float(1));
      const mir = mirrorTex.sample(screenUV).level(0);
      const len = select(through, vApparent.w, dist);
      const fill = U.fogColor.mul(U.skyColor).mul(0.3);
      return vec4(mix(fill, mir.rgb, mir.a).mul(F).mul(0.96), float(1).sub(F));
    })();
    const inner = new Mesh(new PlaneGeometry(q.w, WATER_Y, 24, 12), im);
    inner.position.set(q.p[0], WATER_Y / 2, q.p[2]); inner.rotation.set(...q.r);
    inner.layers.set(LAYER.SURFACE); inner.renderOrder = 1; inner.frustumCulled = false;
    group.add(inner);
  }
  // Polished rim and the bonded corners.
  const edge = new MeshPhysicalNodeMaterial({ roughness: 0.12, metalness: 0 });
  edge.name = 'glass edge';
  edge.colorNode = vec3(0.02, 0.07, 0.055);
  // The rim pipes lamp light: bright under each lamp, fading down the corners.
  const lampBand = positionWorld.x.mul(Math.PI * 2 / LAMPS.x[2]).cos().mul(0.5).add(0.5);
  const edgeLight = lampBand.mul(lampBand).mul(0.17).add(0.05).mul(smoothstep(-2, TANK.h, positionWorld.y).mul(0.8).add(0.2));
  edge.emissiveNode = vec3(0.09, 0.22, 0.19).mul(U.skyColor.add(U.keyColor.mul(0.12))).mul(edgeLight);
  const bar = (w, h, d, x, y, z) => { const b = new Mesh(new BoxGeometry(w, h, d), edge); b.position.set(x, y, z); group.add(b); };
  const X = HALF.x + g / 2, Z = HALF.z + g / 2, T = 0.032;
  bar(TANK.w + 2 * g, T, g, 0, TANK.h, Z); bar(TANK.w + 2 * g, T, g, 0, TANK.h, -Z);
  bar(g, T, TANK.d, X, TANK.h, 0); bar(g, T, TANK.d, -X, TANK.h, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(T, TANK.h, T * 1.6, sx * (HALF.x + 0.01), TANK.h / 2, sz * (HALF.z + 0.01));
  return group;
}
