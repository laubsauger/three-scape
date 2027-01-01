// The frame: simulation, caustics, mirrored paths, main paths, AO, light shafts, water and glass, temporal AA, lens.
import {
  RenderTarget, HalfFloatType, FloatType, DepthTexture, QuadMesh, NodeMaterial, Vector2, Vector3, Matrix4, NoBlending, LinearFilter, NearestFilter,
  RenderPipeline, Color, Vector4, DataUtils, UnsignedByteType, RGFormat,
} from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, uniform, texture, screenUV, screenCoordinate, uv, mrt, output, normalView, normalize, length, dot, max, min, mix, exp, abs, fract, uniformArray,
  sin, If, Loop, select, refract, smoothstep, ivec2, saturate, clamp, luminance, bool, int, agxToneMapping, acesFilmicToneMapping, renderOutput, interleavedGradientNoise, rtt, convertToTexture, step, pow, sample,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { haltonSequence } from 'three/addons/math/Halton.js';
import { TANK, HALF, IOR, WATER_Y, LAYER, LAMPS, TABLE_Y } from '../config.js';
import { restStill } from './cull.js';
import { lensBlur } from './lens.js';
import { U } from './env.js';
import { opticalPaths, setPath, waterEntry, velocityNode, portLine, path } from './optics.js';
import { causticTexture, transmit, lampAt, lampPos, voidAt } from './medium.js';

const HALTON = haltonSequence(2, 3, 32);
const quad = (name, node, extra) => {
  const m = new NodeMaterial();
  Object.assign(m, { name, depthTest: false, depthWrite: false, blending: NoBlending }, extra);
  m.fragmentNode = node;
  const q = new QuadMesh(m); q.name = name;
  return q;
};

export function createFrame({ renderer, scene, camera, tier, water, lights, culler }) {
  const opts = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter };
  const depthTex = () => { const d = new DepthTexture(1, 1); d.type = FloatType; return d; };
  const main = new RenderTarget(1, 1, { ...opts, count: 3, depthTexture: depthTex() });
  main.textures[0].name = 'output'; main.textures[1].name = 'normal'; main.textures[2].name = 'velocity';
  main.textures[1].type = UnsignedByteType; main.textures[2].format = RGFormat; // lighter tiles
  const mirror = new RenderTarget(1, 1, { ...opts, depthTexture: depthTex() });
  const vol = new RenderTarget(1, 1, { ...opts, depthBuffer: false });
  const comp = new RenderTarget(1, 1, { ...opts, depthTexture: depthTex() });
  const hist = [0, 1].map(() => new RenderTarget(1, 1, { ...opts, depthBuffer: false }));

  const uInvVP = uniform(new Matrix4()), uVP = uniform(new Matrix4()), uPrevVP = uniform(new Matrix4()), uNorm = uniform(new Matrix4()), uCam = uniform(new Vector3()), uSize = uniform(new Vector2(1, 1)), uCamWet = uniform(0), uSplit = uniform(0);
  const resting = uniformArray(Array.from({ length: 16 }, () => new Vector4(0, -99, 0, 0)), 'vec4'); // two per animal on the ground: tail end and radius, head end
  const uFrame = uniform(0), uReset = uniform(1);
  const ui = {
    focus: uniform(44), aperture: uniform(4), maxBlur: uniform(12), exposure: uniform(1), vignette: uniform(0.55), grain: uniform(0.012), ao: uniform(1), contact: uniform(0.92), headroom: uniform(0), night: uniform(0), vivid: uniform(0), dof: uniform(0), balance: uniform(new Color(1, 1, 1)), scale: tier.scale,
  };

  const tOut = texture(main.textures[0]), tNrm = texture(main.textures[1]), tVel = texture(main.textures[2]), tDepth = texture(main.depthTexture), tMirrorDepth = texture(mirror.depthTexture);
  const tVol = texture(vol.texture), tComp = texture(comp.texture), tHist = texture(hist[0].texture), tTaa = texture(hist[1].texture);


  const near = uniform(camera.near), far = uniform(camera.far);
  const worldAt = Fn(([suv, d]) => {
    const p = uInvVP.mul(vec4(suv.x.mul(2).sub(1), suv.y.oneMinus().mul(2).sub(1), d, 1));
    return p.xyz.div(p.w);
  });

  // ---- light shafts: march the real refracted ray through the water, and the humid air above it, gathering lamp light that is not in shadow ----
  let volQuad = null;
  const uSoft = uniform(4.5), uLow = uniform(1.03), uHigh = uniform(1.45);
  const uShadowM = LAMPS.x.map(() => uniform(new Matrix4()));
  const buildVol = () => {
    const shadowTex = lights.lamps.map((l) => texture(l.shadow.map.depthTexture));
    // How much of lamp i reaches p past whatever stands in the way. Only where some does is the rest worth working out.
    const reaches = (i, p) => {
      const c = uShadowM[i].mul(vec4(p, 1)).toVar(), s = c.xyz.div(c.w).toVar(), r = s.xy.sub(0.5).length();
      const lit = shadowTex[i].sample(vec2(s.x, s.y.oneMinus())).compare(s.z.sub(0.0003));
      return lit.mul(smoothstep(0.5, 0.36, r)).mul(step(0, c.w)).toVar();
    };
    // Beams stand where the surface gathers the light: the same caustics that lie on the ground, seen from so far that only the
    // broad patches remain. They are looked up where the light enters the water, so they fan out from the lamp.
    const swell = (i, p) => {
      const l = normalize(p.sub(vec3(lampPos[i]))).xz.div(1.333);
      const s = p.xz.sub(l.div(l.dot(l).oneMinus().sqrt()).mul(float(WATER_Y).sub(p.y).max(0))).toVar();
      const uv = s.div(vec2(TANK.w, TANK.d)).add(0.5).clamp(0.01, 0.99), g = causticTexture.sample(vec2(uv.x, uv.y.mul(0.5).add(0.5))).level(uSoft).g;
      return smoothstep(uLow, uHigh, g).mul(uBeam).add(0.26);
    };
    // Mostly forward scattering: beams glow when you look towards a lamp.
    const phase = (i, p, rd) => { const c = dot(rd, normalize(vec3(lampPos[i]).sub(p))); return float(0.55).add(c.mul(c).mul(0.35)).add(pow(c.max(0), 6).mul(0.8)); };
    volQuad = quad('shafts', Fn(() => {
      const d = tDepth.sample(screenUV).level(0).x;
      const W = worldAt(screenUV, d).toVar();
      const C = uCam;
      const dist = length(W.sub(C)).toVar();
      const dir = W.sub(C).div(dist).toVar();
      const e = waterEntry(C, dir).toVar();
      const tE = max(e.x, max(e.y, e.z)).toVar();
      const above = uSplit.greaterThan(0.5).and(portLine(C, dir).greaterThan(0)).toVar();
      const inside = uCamWet.greaterThan(0.5).and(above.not()).toVar(); // by pixel: the waterline can run across the lens
      const n = select(e.z.greaterThanEqual(tE), vec3(0, 0, dir.z.sign().negate()), select(e.x.greaterThanEqual(tE), vec3(dir.x.sign().negate(), 0, 0), vec3(0, dir.y.sign().negate(), 0)));
      const start = select(inside, C, C.add(dir.mul(tE))).toVar();
      const rd = select(inside, dir, refract(dir, n, 1 / IOR)).toVar();
      const e2 = waterEntry(start.add(rd.mul(0.001)), rd);
      const len = min(select(inside, dist, dist.sub(tE)), e2.w).max(0).toVar();
      const block = inside.not().and(tE.greaterThan(0)).and(tE.lessThan(e.w)).toVar();
      const hit = inside.or(block);
      const sum = vec3(0).toVar(), airSum = vec3(0).toVar();
      const j = fract(interleavedGradientNoise(screenCoordinate.xy).add(uFrame.mul(0.61803))).toVar();
      If(hit.and(len.greaterThan(0.01)), () => {
        const N = tier.volumetricSteps, ds = len.div(N).toVar();
        Loop(N, ({ i }) => {
          const s = float(i).add(j).mul(ds).toVar(), p = start.add(rd.mul(s)).toVar();
          for (let q = 0; q < LAMPS.x.length; q++) {
            const on = reaches(q, p);
            If(on.greaterThan(0), () => {
              // Focused light carries the visible shafts; the even part of it would only be haze.
              const k = lampAt[q](p).mul(on).toVar(); k.mulAssign(luminance(k).pow(2).mul(1.3).add(0.018)); k.divAssign(luminance(k).mul(0.45).add(1));
              k.mulAssign(swell(q, p));
              sum.addAssign(k.mul(transmit(s)).mul(phase(q, p, rd)));
            });
          }
        });
        sum.mulAssign(ds.mul(U.scatter).mul(U.godray).mul(0.36));
      });
      If(inside.not(), () => {
        // Air: from the lamps down to the table, denser where the tank breathes out.
        const inv = vec3(1).div(select(abs(dir).lessThan(1e-6), vec3(1e-6), dir));
        const lo = vec3(-17, TABLE_Y, -8), hi = vec3(17, LAMPS.y - 0.05, 8);
        const p0 = lo.sub(C).mul(inv), p1 = hi.sub(C).mul(inv), n0 = min(p0, p1), n1 = max(p0, p1);
        const t0 = max(n0.x, max(n0.y, n0.z)).max(0).toVar();
        const t1 = min(min(n1.x, min(n1.y, n1.z)), min(dist, select(block, tE, 1e5))).toVar();
        If(t1.greaterThan(t0), () => {
          const M = tier.airSteps, ds = t1.sub(t0).div(M).toVar();
          Loop(M, ({ i }) => {
            const p = C.add(dir.mul(t0.add(float(i).add(j).mul(ds)))).toVar(), T = U.time;
            const drift = sin(p.x.mul(0.7).add(T.mul(0.09)).add(sin(p.z.mul(0.8).sub(T.mul(0.05))).mul(1.4))).mul(sin(p.y.mul(0.9).sub(T.mul(0.12)).add(p.x.mul(0.35)))).mul(0.3).add(0.75);
            const damp = smoothstep(HALF.x + 1.5, HALF.x - 1, p.x.abs()).mul(smoothstep(HALF.z + 1.5, HALF.z - 0.5, p.z.abs())).mul(smoothstep(13, 8, p.y)).mul(1.3).add(1);
            for (let q = 0; q < LAMPS.x.length; q++) { const on = reaches(q, p); If(on.greaterThan(0), () => { airSum.addAssign(lampAt[q](p).mul(on).mul(phase(q, p, dir)).mul(drift.mul(damp))); }); }
          });
          airSum.mulAssign(ds.mul(U.mist));
        });
      });
      return vec4(sum.mul(U.keyColor).mul(U.fogColor.mul(2.2).add(0.12)).mul(vec3(1.18, 1.0, 0.84)).add(airSum.mul(U.keyColor)), 1);
    })());
  };

  // ---- resolve: ambient occlusion + shafts, and depth handed on so water and glass can test against it ----
  const aoPass = ao(tDepth, sample((s) => normalize(tNrm.sample(s).xyz.mul(2).sub(1))), camera);
  aoPass.resolutionScale = 0.5; aoPass.radius.value = 0.55; aoPass.thickness.value = 0.6; aoPass.distanceExponent.value = 1.4; aoPass.scale.value = 1.5;
  const blurVol = Fn(() => {
    const t = vec2(1).div(vec2(tVol.size(0))).toVar(), s = vec3(0).toVar();
    // Beams stop at the leaf in front of them: samples from another depth count less.
    const eye = (o) => { const z = tDepth.sample(o).level(0).x; return near.mul(far).div(far.sub(far.sub(near).mul(z))); };
    const z0 = eye(screenUV).toVar(), w = float(0).toVar();
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const o = screenUV.add(t.mul(vec2(x, y))), k = float(1).div(abs(eye(o).sub(z0)).mul(1.5).add(0.05)).toVar();
      s.addAssign(tVol.sample(o).rgb.mul(k)); w.addAssign(k);
    }
    return s.div(w);
  });
  const resolveQuad = quad('resolve', Fn(() => {
    const c = tOut.sample(screenUV).level(0);
    const a = mix(float(1), aoPass.getTextureNode().sample(screenUV).r, ui.ao);
    // Bright, directly lit texels keep most of their light: AO is meant for the ambient part.
    const l = luminance(c.rgb);
    const k = mix(a, 1, smoothstep(0.6, 3, l).mul(0.3)).toVar();
    // Contact shadows: a short walk from the surface up towards the lamp. Whatever stands close in the way darkens it, so
    // small things sit on what they touch even where they are too small for the shadow maps.
    const z0 = tDepth.sample(screenUV).level(0).x.toVar();
    If(z0.lessThan(0.99999), () => {
      const P = worldAt(screenUV, z0).toVar(), nw = uNorm.mul(vec4(tNrm.sample(screenUV).xyz.mul(2).sub(1), 0)).xyz.normalize().toVar();
      const L = vec3(0, 1, 0).add(normalize(uCam.sub(P)).mul(0.12)).normalize();
      const eye = (z) => near.mul(far).div(far.sub(far.sub(near).mul(z)));
      const away = length(uCam.sub(P)).toVar(), reach = clamp(away.mul(0.022), 0.12, 0.7).toVar();
      const j = fract(interleavedGradientNoise(screenCoordinate.xy).add(uFrame.mul(0.61803))), hit = float(0).toVar(), Q = P.add(nw.mul(away.mul(0.0011))).toVar();
      Loop(9, ({ i }) => {
        const t = float(i).add(j).div(9).toVar();
        const c = uVP.mul(vec4(Q.add(L.mul(t.mul(t).mul(reach))), 1)).toVar(), s = c.xy.div(c.w).mul(vec2(0.5, -0.5)).add(0.5);
        const gap = c.w.sub(eye(tDepth.sample(s).level(0).x)).toVar(), rests = step(0.5, tNrm.sample(s).level(0).w); // animals cast true shadows, and the walk would only outline them
        hit.assign(max(hit, step(away.mul(0.0008), gap).mul(smoothstep(reach.mul(1.3), reach.mul(0.5), gap)).mul(t.oneMinus()).mul(rests)));
      });
      k.mulAssign(hit.mul(ui.contact).mul(smoothstep(-0.35, 0.25, nw.y)).oneMinus());
      // Animals that rest on the ground keep the light of the open water off it. It fades with their height, so nothing pops when they lift off.
      If(P.y.lessThan(2.5), () => {
        const shut = float(0).toVar();
        Loop(8, ({ i }) => {
          const A = resting.element(i.mul(2)).toVar(), ab = resting.element(i.mul(2).add(1)).xyz.sub(A.xyz).toVar();
          const to = A.xyz.add(ab.mul(dot(P.sub(A.xyz), ab).div(dot(ab, ab).max(1e-5)).clamp(0, 1))).sub(P).toVar(), d = length(to).max(1e-4).toVar();
          shut.assign(max(shut, dot(nw, to.div(d)).max(0).mul(A.w.div(d).pow(2)).min(1)));
        });
        k.mulAssign(shut.mul(0.85).mul(step(0.5, tNrm.sample(screenUV).level(0).w)).oneMinus());
      });
    });
    const ray = normalize(worldAt(screenUV, 0.5).sub(uCam)), bg = voidAt(uCam, ray).toVar();
    // What shines behind the tank crosses its water too. The back pane already dims it, so here it only takes on the colour.
    const wet = waterEntry(uCam, ray).toVar(), way = wet.w.sub(max(wet.x, max(wet.y, wet.z)).max(0)).toVar(), dye = transmit(select(way.greaterThan(0), way.max(HALF.z * 2), 0)).toVar(); // bent at the front pane, a line of sight never leaves early through a side
    bg.mulAssign(dye.div(dot(dye, vec3(0.3, 0.55, 0.15))));
    return vec4(c.rgb.mul(k).add(blurVol()).add(bg.mul(step(0.99999, tDepth.sample(screenUV).level(0).x))), 1);
  })(), { depthWrite: true, depthTest: true });
  resolveQuad.material.depthNode = tDepth.sample(screenUV).level(0).x;
  resolveQuad.material.depthFunc = 1; // always

  // ---- temporal anti-aliasing and upscaling: the scene is drawn small and jittered, and full detail builds up in the history ----
  const uIn = uniform(new Vector2(1, 1)), uJit = uniform(new Vector2());
  const toY = Fn(([c]) => vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))));
  const fromY = Fn(([c]) => vec3(c.x.add(c.y).sub(c.z), c.x.add(c.z), c.x.sub(c.y).sub(c.z)));
  const squash = (c) => c.div(luminance(c).add(1));
  const unsquash = (c) => c.div(float(1).sub(luminance(c)).max(0.002));
  const uSlip = uniform(1.5), uGo = uniform(8), uC = uniform(0.05), uK = uniform(-0.65), uS = uniform(0.35), uBeam = uniform(3.2), uThin = uniform(1), uWide = uniform(1), uHold = uniform(0), uStill = uniform(0.95); // how much slip between neighbours still counts as one movement, in pixels
  const taaQuad = quad('taa', Fn(() => {
    const px = vec2(1).div(uIn);
    const eyeZ = (z) => near.mul(far).div(far.sub(far.sub(near).mul(z)));
    const best = vec3(0, 0, 2).toVar(), alive = float(0).toVar(), fringe = float(0).toVar(), ds = [];
    for (const [x, y] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const o = vec2(x, y).mul(px), d = tDepth.sample(screenUV.add(o)).level(0).x.toVar(); ds.push(eyeZ(d));
      const who = tNrm.sample(screenUV.add(o)).level(0).w.toVar(); alive.assign(max(alive, step(who, 0.1).mul(step(d, 0.99999)))); fringe.assign(max(fringe, step(0.1, who).mul(step(who, 0.2)))); // fringe: hairs and veils of slow swimmers. They are smoothed over time, but nothing is held on to for them
      best.assign(select(d.lessThan(best.z), vec3(o, d), best));
    }
    const v = tVel.sample(screenUV.add(best.xy)).level(0).xy.toVar();
    // Nothing was drawn here, so nobody wrote a motion. What shows is the void or a mirror image: that stands still behind its mirror, and only the camera moves.
    If(best.z.greaterThan(0.99999).and(fringe.lessThan(0.5)), () => { // a veil before the void has brought its own
      const p = vec4(worldAt(screenUV, tMirrorDepth.sample(screenUV).level(0).x), 1).toVar(), a = U.viewProj.mul(p).toVar(), b = uPrevVP.mul(p).toVar();
      v.assign(select(b.w.greaterThan(0.01), a.xy.div(a.w).sub(b.xy.div(b.w)), vec2(0)));
    });
    const huv = screenUV.sub(vec2(v.x, v.y.negate()).mul(0.5)).toVar();
    // The small texel whose jittered sample landed closest to this output pixel, and how far away that was.
    const at = screenUV.mul(uIn).toVar(), cell = at.sub(uJit).floor().add(0.5).toVar();
    const miss = cell.add(uJit).sub(at).mul(uSize.div(uIn)).toVar();
    const near1 = exp(dot(miss, miss).mul(-2.0)).toVar();
    const cuv = cell.mul(px).toVar();
    const load = (uvn) => toY(squash(tComp.sample(uvn).level(0).rgb.clamp(0, 500)));
    const cur = load(cuv).toVar();
    // 1 where everything around moves along together, 0 at the rim of something that moves on its own: that rim would stay behind.
    const pace = length(v.mul(uSize)).toVar(), steady = smoothstep(uSlip.mul(24), uSlip.mul(6), pace).toVar();
    const wide = float(0).toVar();
    for (const [x, y] of [[4, 0], [0, 4], [3, 3], [-3, 3]]) {
      const far2 = float(0).toVar();
      for (const s of [1, -1]) {
        const uvn = screenUV.add(vec2(x, y).mul(s).mul(px)).toVar();
        steady.mulAssign(smoothstep(uSlip.mul(1.4), uSlip.mul(0.4), length(tVel.sample(uvn).level(0).xy.sub(v).mul(uSize))));
        far2.addAssign(eyeZ(tDepth.sample(uvn).level(0).x));
      }
      wide.assign(max(wide, abs(far2.sub(ds[0].mul(2)))));
    }
    // Only fine things in front of others, leaves and grass, need their history defended. On open ground it would keep the shadow
    // of whoever has just passed.
    const thin = smoothstep(0.0015, 0.006, max(max(abs(ds[1].add(ds[4]).sub(ds[0].mul(2))), abs(ds[2].add(ds[3]).sub(ds[0].mul(2)))), wide.mul(uWide).mul(0.4)).div(ds[0])).mul(alive.oneMinus()).mul(fringe.oneMinus()).mul(uThin).add(uThin.oneMinus()).toVar();
    const m1 = vec3(0).toVar(), m2 = vec3(0).toVar();
    // The new picture alone, smoothly drawn between its samples: what shows where there is no history to trust.
    const soft = vec3(0).toVar(), softW = float(0).toVar();
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const s = load(cuv.add(vec2(x, y).mul(px))).toVar();
      m1.addAssign(s); m2.addAssign(s.mul(s));
      const e = cell.add(vec2(x, y)).add(uJit).sub(at), w = exp(dot(e, e).mul(-2.2)).toVar(); soft.addAssign(s.mul(w)); softW.addAssign(w);
    }
    m1.divAssign(9); soft.divAssign(softW);
    const sd = m2.div(9).sub(m1.mul(m1)).max(0).sqrt().mul(mix(float(1.5), 2.6, steady.mul(thin))).toVar();
    // A cubic a little sharper than Catmull-Rom: a gliding camera resamples the history dozens of times, and each time costs detail.
    const hpx = vec2(1).div(uSize);
    const sp = huv.mul(uSize), tc = sp.sub(0.5).floor().add(0.5).toVar(), f = sp.sub(tc).toVar();
    const w0 = f.mul(f.mul(f.mul(uK).sub(uK.mul(2))).add(uK)), w1 = f.mul(f).mul(f.mul(uK.add(2)).sub(uK.add(3))).add(1), w3 = f.mul(f).mul(f.mul(uK.negate()).add(uK));
    const w2 = vec2(1).sub(w0).sub(w1).sub(w3), w12 = w1.add(w2).toVar();
    const p0 = tc.sub(1).mul(hpx), p3 = tc.add(2).mul(hpx), p12 = tc.add(w2.div(w12)).mul(hpx);
    const H = (x, y) => tHist.sample(vec2(x, y)).level(0).rgb;
    const wa = w12.x.mul(w0.y), wb = w0.x.mul(w12.y), wc = w12.x.mul(w12.y), wd = w3.x.mul(w12.y), we = w12.x.mul(w3.y);
    const hsum = H(p12.x, p0.y).mul(wa).add(H(p0.x, p12.y).mul(wb)).add(H(p12.x, p12.y).mul(wc)).add(H(p3.x, p12.y).mul(wd)).add(H(p12.x, p3.y).mul(we)).div(wa.add(wb).add(wc).add(wd).add(we)).max(0);
    const h = toY(squash(hsum)).toVar();
    // Pulled back towards the smooth picture, not towards the mean of the small texels: that one shows as blocks.
    const mid = mix(soft, m1, thin).toVar(), off = h.sub(mid), u = off.div(sd.max(1e-5)).abs(), mx = max(u.x, max(u.y, u.z));
    // A tip of grass thinner than a pixel is hit by few of the jittered samples. Where nothing moves, its history is trusted
    // even when the present samples miss it, or it would flicker.
    // What counts is movement against the surroundings, not that of the camera.
    const still = steady.mul(thin).mul(uStill).toVar();
    h.assign(select(mx.greaterThan(1), mix(mid.add(off.div(mx)), h, still), h));
    // Ground that was hidden a moment ago: the history there still shows whatever stood in front of it.
      const bare = smoothstep(0.02, 0.05, eyeZ(best.z).sub(tHist.sample(huv).level(0).w.abs()).div(eyeZ(best.z))).mul(thin.mul(steady).mul(uHold).oneMinus()).toVar();
      // An animal leaves nothing behind: what it covered a frame ago (marked by a negative depth) starts afresh, and so does what it covers now.
      const was = step(tHist.load(ivec2(huv.mul(uSize))).w, 0);
      bare.assign(max(bare, abs(was.sub(alive)).mul(uThin)));
      h.assign(mix(h, soft, max(bare, smoothstep(2, 6, mx).mul(thin.oneMinus()).mul(0.12).mul(uThin))));
      const speed = length(v.mul(uSize)).mul(0.5);
    const inb = huv.greaterThan(0).all().and(huv.lessThan(1).all()).and(uReset.lessThan(0.5));
    const a = select(inb, mix(uC, float(0.24), saturate(speed.div(24))).mul(near1.mul(0.92).add(0.08)), 1).toVar();
    cur.assign(select(inb, cur, load(screenUV.sub(uJit.mul(px)))));
    // Eye depth travels in alpha for the lens, negative where an animal is.
    const dz = tDepth.sample(screenUV).level(0).x;
    return vec4(unsquash(fromY(mix(h, cur, a))).max(0), near.mul(far).div(far.sub(far.sub(near).mul(dz))).mul(alive.mul(-2).add(1)));
  })());

  // ---- lens and film ----
  const pipe = new RenderPipeline(renderer);
  pipe.outputColorTransform = false;
  {
    const lensTex = convertToTexture(lensBlur(tTaa, uSize, ui.focus, ui.aperture.mul(ui.dof), ui.maxBlur));
    const glow = bloom(lensTex, 0.16, 0.65, 1.6);
    pipe.outputNode = Fn(() => {
      const q = screenUV.sub(0.5).toVar();
      const r2 = dot(q, q).toVar();
      const ca = q.mul(r2).mul(0.0035);
      // Mild sharpening puts back what the temporal filter took.
      const px = vec2(1).div(uSize);
      const c0 = lensTex.sample(screenUV).rgb.toVar();
      // While things move, the history is too short to smooth the steps of the small picture. Blend along the edges instead.
      const go = smoothstep(uGo.mul(0.4), uGo.mul(2.5), length(tVel.sample(screenUV).level(0).xy.mul(uSize))).toVar();
      If(go.greaterThan(0), () => {
        const q1 = vec2(0.6).div(uIn), Y = (x, y) => { const v = luminance(lensTex.sample(screenUV.add(q1.mul(vec2(x, y)))).rgb); return v.div(v.add(0.3)); };
        const a = Y(-1, -1).toVar(), b = Y(1, -1).toVar(), c = Y(-1, 1).toVar(), d = Y(1, 1).toVar(), m = luminance(c0).div(luminance(c0).add(0.3));
        const dir = vec2(c.add(d).sub(a.add(b)), a.add(c).sub(b.add(d))).toVar();
        const lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d)));
        dir.assign(dir.div(min(abs(dir.x), abs(dir.y)).add(a.add(b).add(c).add(d).mul(0.03)).add(0.004)).clamp(-5, 5).mul(vec2(1).div(uIn)));
        const A = lensTex.sample(screenUV.add(dir.mul(-1 / 6))).rgb.add(lensTex.sample(screenUV.add(dir.mul(1 / 6))).rgb).mul(0.5);
        const B = A.mul(0.5).add(lensTex.sample(screenUV.sub(dir.mul(0.5))).rgb.add(lensTex.sample(screenUV.add(dir.mul(0.5))).rgb).mul(0.25)).toVar();
        const lb = luminance(B).div(luminance(B).add(0.3));
        c0.assign(mix(c0, select(lb.lessThan(lo).or(lb.greaterThan(hi)), A, B), go));
      });
      const nb = lensTex.sample(screenUV.add(vec2(px.x, 0))).rgb.add(lensTex.sample(screenUV.sub(vec2(px.x, 0))).rgb).add(lensTex.sample(screenUV.add(vec2(0, px.y))).rgb).add(lensTex.sample(screenUV.sub(vec2(0, px.y))).rgb).mul(0.25);
      const c = c0.add(c0.sub(nb).mul(mix(float(0.35), uS, smoothstep(0.2, 1.5, length(tVel.sample(screenUV).level(0).xy.mul(uSize)))).mul(mix(float(1), 0.35, go)))).max(min(c0, nb).mul(0.6)).toVar();
      c.r.assign(mix(c.r, lensTex.sample(screenUV.add(ca)).r, 0.6)); c.b.assign(mix(c.b, lensTex.sample(screenUV.sub(ca)).b, 0.6));
      If(uSplit.greaterThan(0.5), () => {
        const line = portLine(uCam, normalize(worldAt(screenUV, 0.5).sub(uCam))).toVar();
        const band = exp(line.mul(line).mul(-300000)).toVar();
        const edge = exp(line.sub(0.0025).mul(line.sub(0.0025)).mul(-1800000));
        // The lip of water on the lens bends what lies behind it and catches a thin line of light.
        const lip = lensTex.sample(screenUV.add(vec2(line.mul(6), line.sign().mul(-0.045)).mul(band))).rgb;
        c.assign(mix(c, lip.mul(0.8), band).add(U.skyColor.add(U.keyColor.mul(0.05)).mul(edge).mul(0.06)));
      });
      c.addAssign(glow.rgb);
      c.mulAssign(float(1).sub(r2.mul(ui.vignette).mul(1.6)));
      const t = agxToneMapping(c.mul(ui.balance), ui.exposure).toVar();
      // Gentle contrast and saturation: AgX alone is flat.
      const l = luminance(t);
      t.assign(mix(vec3(l).mul(mix(vec3(1), vec3(0.9, 1, 1.14), ui.night)), t, mix(float(1.22), 0.65, ui.night).add(ui.vivid)));
      t.assign(mix(t, t.mul(t).mul(float(3).sub(t.mul(2))), 0.42).max(0));
      // Shadows a breath cooler, lights a breath warmer: the depth of a graded film, too little to notice as colour.
      t.mulAssign(mix(vec3(0.965, 1.0, 1.03), vec3(1.025, 1.0, 0.96), smoothstep(0.08, 0.6, l)));
      // On an HDR screen the brightest light leaves paper white behind, up to about twice as bright.
      t.mulAssign(mix(float(1), luminance(c).mul(ui.exposure).mul(0.55).clamp(1, 2.4), ui.headroom.mul(smoothstep(0.6, 0.95, l))));
      const s = select(t.lessThanEqual(vec3(0.0031308)), t.mul(12.92), pow(t, vec3(1 / 2.4)).mul(1.055).sub(0.055));
      const g = fract(sin(dot(screenCoordinate.xy.add(uFrame.mul(7.13)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);
      return vec4(s.add(g.mul(ui.grain)), 1);
    })();
  }

  const sceneMRT = mrt({ output, normal: vec4(normalView.mul(0.5).add(0.5), 1), velocity: vec4(velocityNode, 0, 1) });
  const size = new Vector2(), vp = new Matrix4(), jm = new Matrix4(), proj = new Matrix4();
  let frame = 0, w = 0, h = 0, W = 0, H = 0, flip = 0, scale = 0;
  const flipY = new Matrix4();
  const black = new Color(0, 0, 0);

  function resize() {
    renderer.getDrawingBufferSize(size);
    if (size.x === W && size.y === H && scale === ui.scale) return;
    if (size.x !== W || size.y !== H) { W = size.x; H = size.y; hist.forEach((r) => r.setSize(W, H)); uSize.value.set(W, H); uReset.value = 1; }
    scale = ui.scale; w = Math.round(W * scale); h = Math.round(H * scale);
    main.setSize(w, h); comp.setSize(w, h);
    mirror.setSize(Math.round(w * tier.mirror), Math.round(h * tier.mirror));
    vol.setSize(w >> 1, h >> 1);
    uIn.value.set(w, h);
    still.renew();
  }
  const still = restStill(renderer);
  const pace = tier.name === 'ultra' ? 2 : 3;
  const skip = { shadow: false, mirror: false, main: false, vol: false, resolve: false, surface: false, taa: false, lens: false };
  const layerOnly = (...l) => { camera.layers.disableAll(); l.forEach((x) => camera.layers.enable(x)); };

  return {
    /** Eye depths in a small square around a screen point (0..1), nearest first. Lets the camera focus on what it really sees. */
    async probe(u = 0.5, v = 0.5) {
      const n = 32, x = Math.round(Math.min(W - n, Math.max(0, u * W - n / 2))), y = Math.round(Math.min(H - n, Math.max(0, v * H - n / 2)));
      const px = await renderer.readRenderTargetPixelsAsync(hist[flip], x, y, n, n), d = [];
      for (let i = 3; i < px.length; i += 4) d.push(DataUtils.fromHalfFloat(px[i]));
      return d.sort((a, b) => a - b);
    },
    tune: { slip: uSlip, go: uGo, c: uC, k: uK, s: uS, beam: uBeam, thin: uThin, wide: uWide, hold: uHold, still: uStill, soft: uSoft, low: uLow, high: uHigh }, ui, targets: { main, mirror, vol, comp }, skip, still, reset() { uReset.value = 1; },
    /** Animals that spend their day on the ground; each darkens what lies right below it. */
    ground: [],
    render() {
      resize();
      for (let i = 0; i < 8; i++) {
        const a = resting.array[i * 2], b = resting.array[i * 2 + 1], g = this.ground[i]; if (!g) { a.set(0, -99, 0, 0); b.set(0, -99, 0, 0); continue; }
        const [x, y, z, w] = g.q, hx = (1 - 2 * (y * y + z * z)) * g.len, hy = 2 * (x * y + z * w) * g.len, hz = 2 * (x * z - y * w) * g.len;
        a.set(g.x - hx * 0.2, g.y - hy * 0.2, g.z - hz * 0.2, g.len * 0.12); b.set(g.x + hx * 0.25, g.y + hy * 0.25, g.z + hz * 0.25, 0);
      }
      const old = renderer.autoClear;
      camera.updateMatrixWorld();
      // Once per frame is enough: nothing moves between the passes.
      scene.matrixWorldAutoUpdate = false; scene.updateMatrixWorld();
      proj.copy(camera.projectionMatrix);
      vp.multiplyMatrices(proj, camera.matrixWorldInverse);
      if (frame === 0) { U.prevViewProj.value.copy(vp); U.prevCamera.value.copy(camera.position); }
      U.viewProj.value.copy(vp); uPrevVP.value.copy(U.prevViewProj.value);
      const j = HALTON[frame % HALTON.length]; uJit.value.set(j[0] - 0.5, j[1] - 0.5);
      camera.projectionMatrix.premultiply(jm.makeTranslation((-2 * (j[0] - 0.5)) / w, (2 * (j[1] - 0.5)) / h, 0));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      uInvVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      uVP.value.copy(uInvVP.value).invert(); uNorm.value.copy(camera.matrixWorld);
      uCam.value.copy(camera.position); uFrame.value = frame % 64; near.value = camera.near; far.value = camera.far;
      const paths = opticalPaths(camera.position);
      uCamWet.value = paths.camWet ? 1 : 0; uSplit.value = paths.split ? 1 : 0;
      lights.lamps.forEach((l, i) => { l.shadow.needsUpdate = !skip.shadow && (frame < 3 || (frame + i) % pace === 0); }); // often enough that an animal does not outrun its shadow
      lights.win.shadow.needsUpdate = frame < 3 || frame % 6 === 1;
      renderer.setClearColor(black, 0);

      // Mirrored contents for total internal reflection.
      renderer.setMRT(null);
      renderer.setRenderTarget(mirror);
      renderer.autoClear = true;
      let mirrors = paths.mirror;
      if (paths.camWet) mirrors = mirrors.filter((m) => m.dist !== undefined);
      if (skip.mirror) mirrors = [];
      if (!mirrors.length) renderer.clear();
      mirrors.forEach((p, i) => { culler.prepare(5 + i, p, camera, vp, mirror.height); layerOnly(p.wet ? LAYER.MIRROR : LAYER.DRY); setPath(p, paths.camWet, paths.split); renderer.render(scene, camera); renderer.autoClear = false; });

      renderer.setRenderTarget(main);
      renderer.setMRT(sceneMRT);
      renderer.autoClear = true;
      (skip.main ? [] : paths.main).forEach((p, i) => {
        culler.prepare(i, p, camera, vp, h, H);
        setPath(p, paths.camWet, paths.split);
        layerOnly(...(p.wet ? [LAYER.WET] : [LAYER.DRY, LAYER.DEFAULT]));
        // With the lens in the surface, both worlds are seen straight on, and a root that stands in both would lie on the very same depth twice. The second one's light
        // (cull.js: equal depth, no mask) would then paint over the fins in front of the first. A hair of distance keeps them apart.
        const e = camera.projectionMatrix.elements, z = e[14];
        if (paths.split && !p.wet && !p.mode) e[14] *= 1.0002;
        renderer.render(scene, camera);
        e[14] = z;
        renderer.autoClear = false;
      });
      renderer.setMRT(null);

      if (!volQuad && lights.lamps.every((l) => l.shadow.map)) buildVol();
      if (volQuad && !skip.vol) { lights.lamps.forEach((l, i) => uShadowM[i].value.copy(l.shadow.matrix)); renderer.setRenderTarget(vol); renderer.autoClear = false; volQuad.render(renderer); }

      renderer.setRenderTarget(comp);
      renderer.autoClear = true;
      if (!skip.resolve) resolveQuad.render(renderer);
      renderer.autoClear = false;
      // Water and glass read what is already on screen, so they work from the resolved copy in `main`-sized history.
      renderer.copyTextureToTexture(comp.texture, opaqueCopy(w, h));
      layerOnly(LAYER.SURFACE);
      const shown = paths.main.filter((p) => p.wet && p.mode === 1 && !p.plane.y); // seen through the top, the surface itself is painted over all of it
      const direct = { wet: 0, mode: 0 };
      for (const p of skip.surface ? [] : paths.camWet ? [direct] : [...shown, direct]) { setPath(p, paths.camWet, paths.split); renderer.render(scene, camera); }

      tHist.value = hist[flip].texture; tTaa.value = hist[1 - flip].texture;
      renderer.setRenderTarget(hist[1 - flip]);
      if (!skip.taa) taaQuad.render(renderer);
      flip = 1 - flip;
      renderer.setRenderTarget(null);
      renderer.autoClear = old;
      camera.layers.enableAll();
      if (!skip.lens) pipe.render();
      camera.projectionMatrix.copy(proj);
      camera.projectionMatrixInverse.copy(proj).invert();
      U.prevViewProj.value.copy(vp); U.prevCamera.value.copy(camera.position);
      uReset.value = 0; frame++;
    },
  };
  function opaqueCopy(w, h) {
    if (!opaqueCopy.rt) { opaqueCopy.rt = new RenderTarget(w, h, { ...opts, depthBuffer: false }); renderer.initRenderTarget?.(opaqueCopy.rt); }
    if (opaqueCopy.rt.width !== w || opaqueCopy.rt.height !== h) { opaqueCopy.rt.setSize(w, h); renderer.initRenderTarget?.(opaqueCopy.rt); }
    water.uni.opaque.value = opaqueCopy.rt.texture;
    return opaqueCopy.rt.texture;
  }
}
