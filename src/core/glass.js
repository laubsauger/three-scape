// Rimless tank: reflections on the outer panes, total internal reflection on the inner ones, polished green edges.
import { Mesh, PlaneGeometry, BoxGeometry, NodeMaterial, MeshPhysicalNodeMaterial, Group, DoubleSide, CustomBlending, AddEquation, OneFactor, SrcAlphaFactor, NoBlending } from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, positionWorld, cameraPosition, normalize, dot, reflect, screenUV, max, abs, length, select, mix, smoothstep } from 'three/tsl';
import { TANK, HALF, WATER_Y, IOR, LAYER, LAMPS } from '../config.js';
import { path, vApparent, refractedClip, waterEntry, portLine, outsideMask } from './optics.js';
import { openWater, inscatter, transmit } from './medium.js';
import { U } from './env.js';

export function createGlass({ env, fresnel, mirrorTex, beams }) {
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
      path.mode.greaterThan(0.5).or(path.camWet.greaterThan(0.5).and(path.split.lessThan(0.5))).discard();
      const V = normalize(positionWorld.sub(cameraPosition)).toVar();
      path.split.greaterThan(0.5).and(portLine(cameraPosition, V).lessThan(0)).discard();
      const Nf = select(dot(V, q.n).greaterThan(0), q.n.negate(), q.n);
      const c = dot(V, Nf).negate().max(0.001);
      // Two surfaces mirror about 8 of 100 in air, less in front of water. At flat angles it stops short of a full mirror, so that the scape always shows.
      const F0 = fresnel(c, float(1), float(1.52)).mul(1.4), F = F0.div(F0.add(1));
      // From inside the tank the near panes mirror the scape, not the room.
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
      const facing = dot(q.n, path.plane.xyz).lessThan(0.5);
      select(wetCam, path.split.lessThan(0.5).or(portLine(C, dir).lessThan(0)), through.and(facing).and(dot(e.xyz, nAxis).greaterThanEqual(tEnter.sub(1e-3))).and(tEnter.lessThan(e.w))).not().discard();
      const X = C.add(dir.mul(dist.sub(vApparent.w)));
      const V = normalize(positionWorld.sub(select(through, X, C)));
      const c = dot(V, q.n).toVar();
      c.lessThan(0.001).discard();
      const F = fresnel(c, float(IOR), float(1)).toVar();
      const mir = mirrorTex.sample(screenUV).level(0), len = select(through, vApparent.w, dist).toVar();
      // The mirrored contents bring the water of their whole way with them. What shows through the pane still needs the water up to it.
      const empty = openWater(positionWorld, reflect(V, q.n), len).toVar();
      const image = empty.xyz.mul(float(1).sub(mir.a)).add(mir.rgb).add(beams(dir, dist, mir.a, empty.w));
      return vec4(image.mul(F).add(inscatter(positionWorld, len).mul(float(1).sub(F))), float(1).sub(F).mul(dot(transmit(len), vec3(0.3, 0.55, 0.15))));
    })();
    const inner = new Mesh(new PlaneGeometry(q.w, WATER_Y, 24, 12), im);
    inner.position.set(q.p[0], WATER_Y / 2, q.p[2]); inner.rotation.set(...q.r);
    inner.layers.set(LAYER.SURFACE); inner.renderOrder = 1; inner.frustumCulled = false;
    group.add(inner);
  }
  // Polished rim and the bonded corners.
  const edge = new MeshPhysicalNodeMaterial({ roughness: 0.12, metalness: 0 });
  edge.name = 'glass edge'; edge.vertexNode = refractedClip; edge.maskNode = outsideMask();
  edge.colorNode = vec3(0.022, 0.045, 0.038);
  // The rim pipes lamp light: bright under each lamp, fading down the corners.
  const lampBand = positionWorld.x.mul(Math.PI * 2 / LAMPS.x[2]).cos().mul(0.5).add(0.5);
  const edgeLight = lampBand.mul(lampBand).mul(0.17).add(0.05).mul(smoothstep(-2, TANK.h, positionWorld.y).mul(0.8).add(0.2));
  edge.emissiveNode = vec3(0.05, 0.085, 0.075).mul(U.skyColor.add(U.keyColor.mul(0.12))).mul(edgeLight);
  const bar = (w, h, d, x, y, z) => { const b = new Mesh(new BoxGeometry(w, h, d), edge); b.position.set(x, y, z); group.add(b); };
  const X = HALF.x + g / 2, Z = HALF.z + g / 2, T = 0.032;
  bar(TANK.w + 2 * g, T, g, 0, TANK.h, Z); bar(TANK.w + 2 * g, T, g, 0, TANK.h, -Z);
  bar(g, T, TANK.d, X, TANK.h, 0); bar(g, T, TANK.d, -X, TANK.h, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(T, TANK.h, T * 1.6, sx * (HALF.x + 0.01), TANK.h / 2, sz * (HALF.z + 0.01));
  return group;
}
