// Water surface: a height-field simulation on the GPU, the caustics it focuses, and the two sides of the visible surface.
import {
  Texture, Vector4, StorageTexture, HalfFloatType, RGBAFormat, LinearFilter, RenderTarget, PlaneGeometry, InstancedMesh, NodeMaterial, Scene,
  OrthographicCamera, CustomBlending, AddEquation, OneFactor, DoubleSide, Mesh, Matrix4, Group, NoBlending, LinearMipmapLinearFilter,
} from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, uniform, uniformArray, instancedArray, instanceIndex, ivec2, uvec2, int, textureStore, texture, uv, varying, varyingProperty,
  Loop, max, min, abs, exp, sin, cos, normalize, length, dot, mix, select, smoothstep, step, refract, reflect, dFdx, dFdy, cross,
  positionWorld, positionLocal, cameraPosition, cameraNear, cameraFar, cameraViewMatrix, screenUV, If, bool, pmremTexture, clamp, positionGeometry, fract, floor, hash, screenSize, cameraProjectionMatrix,
} from 'three/tsl';
import { TANK, HALF, WATER_Y, IOR, LAYER, FILTER } from '../config.js';
import { U } from './env.js';
import { setCausticTexture, transmit, inscatter, openWater, jetAt, voidAt, extinction } from './medium.js';
import { path, vApparent, refractedClip, waterEntry, portLine, portWave, PORT } from './optics.js';

const MAX_DROPS = 12;

export function createWater(renderer, tier) {
  const [NX, NZ] = tier.sim;
  const state = instancedArray(NX * NZ, 'vec2');
  const next = instancedArray(NX * NZ, 'vec2');
  const drops = Array.from({ length: MAX_DROPS }, () => new Vector4());
  const uDrops = uniformArray(drops, 'vec4');
  const uT = uniform(0);
  const uAmp = uniform(2.3);
  const uDamp = uniform(0.9965);
  const cx = TANK.w / NX;

  const tex = new StorageTexture(NX, NZ);
  Object.assign(tex, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, name: 'water' });

  const at = (buf, x, y) => buf.element(clamp(y, 0, NZ - 1).mul(NX).add(clamp(x, 0, NX - 1)));
  const step1 = (src, dst, inject) => Fn(() => {
    const i = int(instanceIndex);
    const x = i.mod(NX).toVar(), y = i.div(NX).toVar();
    const s = src.element(i).toVar();
    const sum = at(src, x.sub(1), y).x.add(at(src, x.add(1), y).x).add(at(src, x, y.sub(1)).x).add(at(src, x, y.add(1)).x);
    const diag = at(src, x.sub(1), y.sub(1)).x.add(at(src, x.add(1), y.add(1)).x).add(at(src, x.add(1), y.sub(1)).x).add(at(src, x.sub(1), y.add(1)).x);
    const avg = sum.mul(0.2).add(diag.mul(0.05));
    const calm = at(src, x.sub(1), y).y.add(at(src, x.add(1), y).y).add(at(src, x, y.sub(1)).y).add(at(src, x, y.add(1)).y).mul(0.25);
    const v = mix(s.y, calm, 0.06).add(avg.sub(s.x).mul(0.9)).mul(uDamp).toVar();
    const h = s.x.add(v).toVar();
    if (inject) {
      const p = vec2(float(x).add(0.5).mul(cx).sub(HALF.x), float(y).add(0.5).mul(cx).sub(HALF.z));
      Loop(MAX_DROPS, ({ i: k }) => {
        const d = uDrops.element(k);
        const q = length(p.sub(d.xy)).div(max(d.z, 0.01));
        h.addAssign(d.w.mul(exp(q.mul(q).negate())).mul(float(1).sub(q.mul(q))));
      });
    }
    dst.element(i).assign(vec2(h.mul(0.9995), v));
  })().compute(NX * NZ);
  const stepA = step1(state, next, true);
  const stepB = step1(next, state, false);

  // Small wind and pump shimmer on top of the simulation. Amplitude falls with k^2, so every wavelength bends
  // light about equally and the caustic net gets cells of many sizes. Real speeds, slowed down to stay calm.
  const WAVES = Array.from({ length: 14 }, (_, i) => {
    const k = 3.6 * 1.13 ** i, a = i * 2.39996 + 0.4;
    return [Math.cos(a) * k, Math.sin(a) * k, Math.sqrt(98 * k + 0.73 * k ** 3) * 0.11, 0.066 / (k * k)];
  });
  // The slow swell under them: it gathers the light into broad patches on the ground, and the light shafts stand where these are.
  // Its slope bends light and reflections. Its height is kept to millimetres: a tank has no two-centimetre waves, and refraction takes the surface for flat.
  const SWELL = [[2.1, 0.7, 0.23, 0.0045], [-0.9, 1.6, 0.17, 0.006], [1.2, -0.5, 0.11, 0.009]];
  const writeOut = Fn(() => {
    const i = int(instanceIndex);
    const x = i.mod(NX).toVar(), y = i.div(NX).toVar();
    const dx = at(state, x.add(1), y).x.sub(at(state, x.sub(1), y).x).div(2 * cx);
    const dz = at(state, x, y.add(1)).x.sub(at(state, x, y.sub(1)).x).div(2 * cx);
    const p = vec2(float(x).add(0.5).mul(cx).sub(HALF.x), float(y).add(0.5).mul(cx).sub(HALF.z)).toVar();
    const h = state.element(i).x.toVar(), g = vec2(dx, dz).toVar();
    // The jet of the filter ruffles the water in front of it. Far away the surface is nearly at rest.
    const lively = uAmp.mul(jetAt(p).mul(0.35).add(0.5)).toVar();
    for (const [kx, kz, w, a] of WAVES) {
      const warp = sin(p.y.mul(0.9).add(uT.mul(0.3)).add(w)).mul(1.1).add(sin(p.x.mul(0.63).sub(uT.mul(0.21)).add(w * 2)).mul(1.3));
      const ph = p.x.mul(kx).add(p.y.mul(kz)).add(uT.mul(w)).add(warp);
      h.addAssign(sin(ph).mul(a).mul(lively));
      g.addAssign(vec2(kx, kz).mul(cos(ph)).mul(a).mul(lively));
    }
    for (const [kx, kz, w, a] of SWELL) {
      const ph = p.x.mul(kx).add(p.y.mul(kz)).add(uT.mul(w)).add(sin(p.y.mul(1.1).sub(uT.mul(0.08)).add(w * 20)).mul(1.2));
      h.addAssign(sin(ph).mul(a * 0.1).mul(uAmp)); g.addAssign(vec2(kx, kz).mul(cos(ph)).mul(a).mul(uAmp));
    }
    textureStore(tex, uvec2(x, y), vec4(h, g, 1)).toWriteOnly();
  })().compute(NX * NZ);

  const surf = texture(tex);
  const surfAt = (xz) => surf.sample(xz.div(vec2(TANK.w, TANK.d)).add(0.5)).level(0);

  // ---- Caustics: push a grid of light rays through the surface and work out how much the light gathers on the way ----
  const CW = 1536, CH = 576;
  const crt = new RenderTarget(CW, CH * 2, { type: HalfFloatType, depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true }); // the small levels tell the light shafts where the light gathers
  crt.texture.name = 'caustics';
  setCausticTexture(crt.texture);
  const cmat = new NodeMaterial();
  Object.assign(cmat, { side: DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor });
  const gather = varyingProperty('float', 'cGather'), newP = varyingProperty('vec2', 'cNew'), chan = varyingProperty('vec3', 'cChan'), row = varyingProperty('float', 'cRow');
  cmat.vertexNode = Fn(() => {
    const id = int(instanceIndex);
    const c = id.mod(3), r = id.div(3);
    const p = positionGeometry.xy.mul(vec2(TANK.w, TANK.d)).toVar();
    const s = surfAt(p);
    const n = normalize(vec3(s.y.negate(), 1, s.z.negate()));
    const eta = select(c.equal(0), 1 / 1.3305, select(c.equal(1), 1 / 1.333, 1 / 1.3365));
    const l = refract(U.keyDir, n, eta).toVar();
    const flat = refract(U.keyDir, vec3(0, 1, 0), 1 / 1.333).toVar();
    const depth = select(r.equal(0), WATER_Y * 0.35, WATER_Y * 0.95);
    const q = p.add(l.xz.div(l.y.negate()).mul(depth)).sub(flat.xz.div(flat.y.negate()).mul(depth)).toVar();
    // How the patch round this ray shrinks, from its four neighbours. Smooth from corner to corner: one value per triangle would show as grit.
    const at = (x, z) => { const o = p.add(vec2(x, z)), g = surfAt(o).toVar(), m = refract(U.keyDir, normalize(vec3(g.y.negate(), 1, g.z.negate())), eta).toVar(); return o.add(m.xz.div(m.y.negate()).mul(depth)); };
    const jx = at(cx, 0).sub(at(-cx, 0)).toVar(), jz = at(0, cx).sub(at(0, -cx)).toVar();
    gather.assign(jx.x.mul(jz.y).sub(jx.y.mul(jz.x)).div(4 * cx * cx));
    newP.assign(q); row.assign(float(r));
    chan.assign(vec3(select(c.equal(0), 1, 0), select(c.equal(1), 1, 0), select(c.equal(2), 1, 0)));
    const ndc = q.div(vec2(TANK.w, TANK.d)).mul(2);
    return vec4(ndc.x, float(0.5).sub(float(r)).sub(ndc.y.mul(0.5)), 0, 1);
  })();
  cmat.fragmentNode = Fn(() => {
    const inRow = abs(newP.y.div(TANK.d)).lessThan(0.5);
    inRow.not().discard();
    return vec4(chan.mul(min(float(1).div(max(abs(gather), 1e-5)), 9)), 1);
  })();
  const NET = Math.max(NX >> 1, 256); // the shortest wave needs at least four rays
  const grid = new InstancedMesh(new PlaneGeometry(1, 1, NET, NET * 3 / 8), cmat, 6);
  for (let i = 0; i < 6; i++) grid.setMatrixAt(i, new Matrix4());
  grid.frustumCulled = false;
  const cscene = new Scene(); cscene.add(grid);
  const ccam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // ---- Visible surface ----
  // From the frame: the picture so far, the mirrored contents, the depth of the contents, the light shafts.
  const uni = { opaque: texture(new Texture()), mirror: texture(new Texture()), depth: texture(new Texture()), mirrorDepth: texture(new Texture()), shafts: texture(new Texture()) };
  /**
   * Light shafts along the whole way to what a mirror shows. The frame gathers them up to the mirror; behind it they go on at their usual
   * density, for the mirrored thing's own distance or, where nothing stands (a = 0), for `on`.
   */
  const beams = (dir, dist, a, on) => {
    const z = cameraNear.mul(cameraFar).div(cameraFar.sub(cameraFar.sub(cameraNear).mul(uni.mirrorDepth.sample(screenUV).level(0).x)));
    const seen = z.div(cameraViewMatrix.mul(vec4(dir, 0)).z.negate().max(0.05)).sub(dist), more = mix(on, seen, step(0.5, a)).clamp(0, 26);
    const t = vec2(1).div(vec2(uni.shafts.size(0))), s = vec3(0).toVar();
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s.addAssign(uni.shafts.sample(screenUV.add(t.mul(vec2(x, y)))).level(0).rgb.div(9)); // three by three texels: over those the noise of the march evens out
    return s.add(U.keyColor.mul(U.fogColor.mul(2.2).add(0.12)).mul(vec3(1.18, 1, 0.84)).mul(U.scatter).mul(U.godray).mul(0.2).mul(vec3(1).sub(transmit(more)).div(extinction)).mul(transmit(vApparent.w))); // it crosses the water on its own way and on ours
  };
  // Past the edge of the picture a lookup turns back. Held at the edge it would smear into stripes.
  const fold = (p) => p.abs().oneMinus().abs().oneMinus().clamp(0.001, 0.999);
  const sampleN = () => {
    const s = surfAt(positionWorld.xz), p = positionWorld.xz, g = s.yz.toVar();
    // Capillary ripples, finer than the simulation. They fade before they get smaller than a pixel.
    const near = smoothstep(16, 4, length(cameraPosition.sub(positionWorld)));
    for (const [x, z, w, a] of [[19, 11, 2.1, 0.016], [-15, 24, 2.6, 0.014], [31, -17, 3.1, 0.012], [-38, -21, 3.7, 0.009], [12, -47, 4.1, 0.008]]) {
      g.addAssign(vec2(x, z).normalize().mul(cos(p.x.mul(x).add(p.y.mul(z)).add(uT.mul(w)).add(sin(p.x.mul(1.7).add(p.y.mul(2.3)).add(w)).mul(2.5)))).mul(near).mul(a));
    }
    return normalize(vec3(g.x.negate(), 1, g.y.negate()));
  };
  const fresnel = Fn(([cosI, n1, n2]) => {
    const s2 = n1.div(n2).pow2().mul(float(1).sub(cosI.mul(cosI)));
    const cosT = float(1).sub(s2).max(0).sqrt();
    const rs = n1.mul(cosI).sub(n2.mul(cosT)).div(n1.mul(cosI).add(n2.mul(cosT)));
    const rp = n1.mul(cosT).sub(n2.mul(cosI)).div(n1.mul(cosT).add(n2.mul(cosI)));
    return select(s2.greaterThanEqual(1), 1, rs.mul(rs).add(rp.mul(rp)).mul(0.5));
  });

  function surfaceMaterial(envNode) {
    const m = new NodeMaterial();
    Object.assign(m, { side: DoubleSide, transparent: true, depthWrite: true, blending: NoBlending, name: 'water surface' });
    const s = surfAt(positionLocal.xz);
    const edge = min(float(HALF.x).sub(abs(positionLocal.x)), float(HALF.z).sub(abs(positionLocal.z))).max(0);
    const meniscus = exp(edge.div(0.03).negate()).mul(0.035);
    // Right at the eye the sheet meets the waterline on the lens.
    const atLens = smoothstep(2.6, PORT, length(cameraPosition.xz.sub(positionLocal.xz))).mul(smoothstep(0.42, 0.36, abs(cameraPosition.y.sub(WATER_Y))));
    m.positionNode = vec3(positionLocal.x, positionLocal.y.add(mix(s.x, portWave(positionLocal.xz, cameraPosition.y.sub(WATER_Y)), atLens)).add(meniscus), positionLocal.z);
    m.vertexNode = refractedClip;
    m.fragmentNode = Fn(() => {
      const C = cameraPosition;
      const A = vApparent.xyz;
      const dist = length(A.sub(C)).toVar();
      const dir = A.sub(C).div(dist).toVar();
      const e = waterEntry(C, dir);
      const tEnter = max(e.x, max(e.y, e.z));
      const through = path.mode.greaterThan(0.5), wetCam = path.camWet.greaterThan(0.5), split = path.split.greaterThan(0.5);
      through.and(path.plane.y.greaterThan(0.5)).or(split.and(dist.lessThan(PORT * 0.97))).discard();
      const nAxis = abs(path.plane.xyz);
      const ok = select(wetCam, bool(true),
        select(through, tEnter.lessThan(e.w).and(dot(e.xyz, nAxis).greaterThanEqual(tEnter.sub(1e-3))),
          tEnter.greaterThan(dist.sub(0.12)).or(tEnter.greaterThan(e.w))));
      ok.not().discard();
      const N = sampleN().toVar();
      // True direction inside the medium the eye ray arrives in.
      const X = C.add(dir.mul(dist.sub(vApparent.w))).toVar();
      const V = normalize(positionWorld.sub(select(through, X, C))).toVar();
      // Top or underside is a matter of where the line of sight starts, not of how a wave happens to be tilted.
      const below = select(split, portLine(C, dir).lessThan(0), select(wetCam, bool(true), V.y.greaterThan(0))).toVar();
      const Nf = select(below, N.negate(), N).toVar();
      const cosI = dot(V, Nf).negate().max(0.001).toVar();
      const F = fresnel(cosI, select(below, float(IOR), float(1)), select(below, float(1), float(IOR))).toVar();
      // Waves shift what is seen through and in the surface; nearer patches shift more. At a flat angle a wave tilted towards the eye
      // shifts it up or down, one tilted sideways hardly at all.
      // The finest ripples average out there: a pixel spans many of them.
      const swell = surfAt(positionWorld.xz).yz.negate(), tilt = mix(swell, N.xz, smoothstep(0.05, 0.5, abs(V.y))).toVar();
      const fwd = normalize(dir.xz.add(1e-5)), off = vec2(dot(tilt, vec2(fwd.y.negate(), fwd.x)).mul(abs(V.y).mul(0.85).add(0.15)), dot(tilt, fwd).mul(select(below, -1, 1))).mul(float(1.1).div(dist.max(2))).toVar();
      off.divAssign(length(off).mul(9).add(1)); off.mulAssign(smoothstep(0, 1.6, abs(C.y.sub(WATER_Y))).mul(0.55).add(0.45));
      const suv = screenUV.add(off.mul(select(below, 1, 0.55))).toVar(); suv.assign(fold(suv));
      const seen = uni.opaque.sample(suv).level(0).rgb.toVar(), empty = step(0.99999, uni.depth.sample(suv).level(0).x);
      // Waves squeeze and stretch the reflection. Where many of its texels fall into one pixel, average across them.
      const muv = screenUV.add(off.mul(select(below, 0.55, 1)).mul(vec2(1, 1.6))).toVar();
      const mx = dFdx(muv).clamp(-0.02, 0.02).toVar(), my = dFdy(muv).clamp(-0.02, 0.02).toVar(), mirrored = vec4(0).toVar(), soft = vec2(select(below, float(0.0028).mul(smoothstep(30, 6, dist)), 0)).toVar();
      // Where a wave draws the image out in height, every row repeats the same texels and they stand there like a comb. Blur it sideways as far as it is drawn.
      soft.x.addAssign(select(below, smoothstep(0.95, 0.35, my.y.abs().mul(screenSize.y)).mul(5).div(screenSize.x), 0));
      for (const [x, y] of [[0, 0], [-0.38, 0.14], [0.38, -0.14], [0.14, 0.38], [-0.14, -0.38], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6]]) mirrored.addAssign(uni.mirror.sample(fold(muv.add(mx.mul(x)).add(my.mul(y)).add(vec2(soft.x.mul(x), soft.y.mul(y * 1.7))))).level(0).div(9));
      const len = select(through, vApparent.w, dist).toVar(), empties = openWater(positionWorld, vec3(V.x, V.y.negate(), V.z), len).toVar();
      // From below: the world above inside Snell's window, the tank itself mirrored around it. Real undersides mirror a little dull.
      const mirror = mirrored.rgb.mul(vec3(0.6, 0.66, 0.64)).add(empties.xyz.mul(float(1).sub(mirrored.a)));
      const room = envNode(refract(V, Nf, IOR).add(vec3(0, 1e-4, 0)), float(0.3)).mul(0.5);
      const above = select(through, room, seen.add(room.mul(empty)));
      const glint = smoothstep(0.02, 0.24, N.x.add(N.z.mul(0.6))).pow(1.5).mul(U.keyColor).mul(0.02).mul(smoothstep(0.08, 0.5, abs(V.y))).mul(select(through, 1, 0)); // from the side nearly all of it is mirror, and a glint would only be a white dash
      const under = above.mul(transmit(len)).add(inscatter(positionWorld, len)).mul(float(1).sub(F)).add(mirror.add(glint).mul(F)).add(beams(dir, dist, mirrored.a, empties.w).mul(select(through, 1, F)));
      // From above: the contents below, and the land and the room in the surface.
      const deep = seen.add(openWater(positionWorld, refract(V, vec3(0, 1, 0), 1 / IOR).add(vec3(0, -1e-4, 0)), float(0)).xyz.mul(empty));
      // The mirror holds things, but not the dim air behind the tank. Without it the far water would turn darker than what stands over it.
      const R = reflect(V, Nf).toVar(), q = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(R, 0))).toVar(), air = uni.shafts.sample(fold(q.xy.div(q.w.max(0.05)).mul(vec2(0.5, -0.5)).add(0.5))).level(0).rgb;
      const back = voidAt(C, R).add(air.mul(smoothstep(0.15, 0.4, q.w)));
      const over = deep.mul(float(1).sub(F)).add(envNode(R, float(0.04)).add(back).mul(float(1).sub(mirrored.a)).add(mirrored.rgb).mul(F));
      const c = select(below, under, over);
      return vec4(c, 1);
    })();
    return m;
  }

  let t = 0, cursor = 0, acc = 0, src = 0;
  return {
    texture: tex, surfAt, fresnel, uni, beams, surfaceMaterial, causticRT: crt, amplitude: uAmp,
    /** Disturb the surface: x, z in world units, radius, signed height. */
    ripple(x, z, r = 0.18, a = 0.03) { drops[cursor++ % MAX_DROPS].set(x, z, r, a); },
    mesh(envNode) {
      const geo = new PlaneGeometry(TANK.w - 0.002, TANK.d - 0.002, 320, 120).rotateX(-Math.PI / 2);
      const m = new Mesh(geo, surfaceMaterial(envNode));
      m.position.y = WATER_Y; m.frustumCulled = false; m.updateMatrixWorld();
      m.layers.set(LAYER.SURFACE); m.renderOrder = 2;
      return m;
    },
    rewind() { t = 0; },
    update(dt) {
      t += dt; uT.value = t;
      // The filter return keeps the back right corner gently alive.
      src += dt;
      if (src > 0.16) { src = 0; const s = Math.random() ** 2 * 5; this.ripple(FILTER.x + FILTER.dx * s + (Math.random() - 0.5) * (0.5 + s * 0.3), FILTER.z + FILTER.dz * s + (Math.random() - 0.5) * (0.5 + s * 0.3), 0.3 + s * 0.05, 0.007 / (1 + s * 0.4) * (Math.random() < 0.5 ? -1 : 1)); }
      acc = Math.min(acc + dt, 1 / 30);
      let first = true;
      while (acc >= 1 / 120) {
        renderer.compute(stepA); renderer.compute(stepB);
        if (first) { for (const d of drops) d.w = 0; first = false; }
        acc -= 1 / 60;
      }
      renderer.compute(writeOut);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(crt);
      renderer.render(cscene, ccam);
      renderer.setRenderTarget(prev);
    },
  };
}
