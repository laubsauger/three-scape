// Bed, land terrace and the layered cross-section behind the glass. Grains are a baked tile marched with parallax
// occlusion; real instanced grains sit where the eye gets close: behind the front pane and along the path edge.
import { BufferGeometry, BufferAttribute, IcosahedronGeometry, Matrix4, Mesh, Quaternion, Vector3, Euler } from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fn, If, Loop, vec2, vec3, vec4, float, uv, attribute, positionWorld, positionLocal, normalWorldGeometry, mix, smoothstep, abs, normalize, color, texture, max, min, dot, dFdx, dFdy, fract, floor, length, select, sin, cos, step, varying } from 'three/tsl';
import { rng, noise3, hash1, hash2 } from '../core/noise.js';
import { bake } from '../core/bake.js';
import { tankMaterial } from '../core/material.js';
import { HALF, WATER_Y } from '../config.js';
import { createHollow } from './ground.js';
import { vertexNormals, placeSplit, fb, sstep, toEye } from './meshkit.js';

const SOIL = 1.28, SAND = 0.92, PUMICE = 2.4; // tile sizes, world units
const DEPTH = 0.036; // relief of the soil tile

/** Height, normal.xy and a per-grain id for a wrapped, three-layer pile of grains. */
function grainTile(renderer, size, n, { angular, name }) {
  return bake(renderer, size, Fn(() => {
    const best = vec4(0, 0, 0, 0.5).toVar(), p = uv().mul(n);
    for (let layer = 0; layer < 3; layer++) {
      const pl = p.add(vec2(layer * 0.37, layer * 0.61)).toVar(), cell = floor(pl).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const c = cell.add(vec2(x, y)).toVar(), k = c.add(n).mod(n).add(layer * 57).toVar();
        const j = hash2(k).toVar(), s = hash2(k.add(131.7)).toVar(), id = hash1(k.add(71.3)).toVar();
        // Most sand is fine; now and then a grain is twice as wide.
        const rad = (angular ? mix(float(0.62), 1.5, s.x.pow(5)).add(s.y.mul(0.2)) : mix(float(0.52), 1.42, s.x.pow(1.6))).mul(0.6).toVar();
        const a = s.y.mul(6.283), d0 = pl.sub(c.add(0.5).add(j.sub(0.5).mul(0.62))).div(rad).toVar();
        const d = vec2(d0.x.mul(cos(a)).add(d0.y.mul(sin(a))), d0.y.mul(cos(a)).sub(d0.x.mul(sin(a))).mul(mix(1, angular ? 1.55 : 1.16, id))).toVar();
        // Round soil pellets, or sub-angular quartz with a cut top.
        const q = angular ? d.x.abs().pow(2.8).add(d.y.abs().pow(2.8)).add(d.x.mul(d.y).abs().mul(0.5)) : dot(d, d);
        const lump = fb(uv().mul(n * 3).add(id.mul(9)), vec2(n * 3), 2).sub(0.5);
        const dome = q.oneMinus().max(0).sqrt();
        let h = dome.add(lump.mul(angular ? 0.14 : 0.3));
        if (angular) h = min(h, float(0.62).add(d.x.mul(j.x.sub(0.5))).add(d.y.mul(j.y.sub(0.5))));
        const z = h.mul(0.42).mul(rad).add(0.5 - layer * 0.2).add(id.sub(0.5).mul(0.14)).toVar();
        If(q.lessThan(1).and(z.greaterThan(best.x)), () => {
          const g = d0.mul(angular ? 0.42 : 0.5).mul(rad.mul(1.2)).add(vec2(lump, lump.negate()).mul(0.22));
          best.assign(vec4(z, g.x.add(0.5), g.y.add(0.5), id));
        });
      }
    }
    return best.clamp(0, 1);
  })(), { name });
}

const soilColor = (id, wet) => {
  const c = mix(mix(color(0x211913), color(0x46362a), smoothstep(0.0, 0.45, id)), color(0x5a422d), smoothstep(0.62, 0.98, id).mul(0.75)).toVar();
  return mix(c, color(0x8a6e4c), smoothstep(0.975, 0.985, id).mul(0.6)).mul(mix(0.6, 0.35, wet));
};
const sandColor = (id, tone) => {
  // Buff quartz, clear white, amber, rose-brown and a few dark grains.
  const c = mix(color(0xb39b76), color(0xd9ccb2), smoothstep(0.2, 0.62, id)).toVar();
  const d = mix(mix(c, color(0xf2ece0), smoothstep(0.7, 0.8, id)), color(0xa9a59c), smoothstep(0.88, 0.92, id));
  return mix(mix(mix(d, color(0xa3845f), smoothstep(0.17, 0.14, id)), color(0x7c604b), smoothstep(0.1, 0.07, id)), color(0x3f3933), smoothstep(0.04, 0.025, id)).mul(tone);
};

/** Marches heightAt(uvWorld) along the eye ray. P2: plane coordinates, E: eye direction (planeU, planeV, normal). Returns xy hit offset, z height. */
const march = (P2, E, depth, steps, fade, heightAt) => Fn(() => {
  const slope = E.xy.div(max(E.z, 0.22)).mul(depth).negate().toVar(); // plane shift over the full depth
  const out = vec3(0, 0, 0).toVar();
  If(fade.greaterThan(0.01), () => {
    const prev = float(0).toVar(), done = float(0).toVar(), t = float(0).toVar(), lastGap = float(1).toVar();
    Loop(steps, ({ i }) => {
      const ti = float(i).add(1).div(steps).toVar();
      const gap = ti.oneMinus().sub(heightAt(P2.add(slope.mul(ti).mul(fade)))).toVar(); // > 0 while the ray is above the grains
      const hitT = mix(prev, ti, lastGap.div(max(lastGap.sub(gap), 1e-4)).clamp(0, 1));
      const now = step(gap, 0).mul(done.oneMinus()).toVar();
      t.assign(mix(t, hitT, now)); done.assign(max(done, now));
      prev.assign(ti); lastGap.assign(gap);
    });
    t.assign(mix(float(1), t, done));
    out.assign(vec3(slope.mul(t).mul(fade), t));
  });
  return out;
})();

function materials(renderer) {
  const soilT = texture(grainTile(renderer, 1024, 38, { angular: false, name: 'soil' }));
  const sandT = texture(grainTile(renderer, 1024, 62, { angular: true, name: 'sand' }));
  const cloud = texture(bake(renderer, 512, Fn(() => vec4(fb(uv().mul(4), vec2(4), 6, 0.6), fb(uv().mul(7).add(3), vec2(7), 6, 0.62), fb(uv().mul(23), vec2(23), 4), 1))(), { name: 'cloud' }));
  const P = positionWorld;
  const under = smoothstep(0.06, -0.02, P.y.sub(WATER_Y));

  // ---- horizontal ground: aG = (path edge, distance to hardscape, land flag, slope hint) ----
  const ground = (() => {
    const g = attribute('aG', 'vec4'), N = normalize(normalWorldGeometry);
    // Steep faces of the terrace are read from the side, so grains never stretch.
    const steep = N.y.lessThan(0.6), xz = select(steep, select(abs(N.z).greaterThan(abs(N.x)), P.xy, P.zy), P.xz).toVar();
    const dx = dFdx(xz).toVar(), dy = dFdy(xz).toVar(), px = max(length(dx), length(dy)).toVar();
    const fade = smoothstep(0.022, 0.007, px).mul(select(steep, 0, 1)).toVar();
    const soil = (p) => soilT.sample(p.div(SOIL)).grad(dx.div(SOIL), dy.div(SOIL)), sand = (p) => sandT.sample(p.div(SAND)).grad(dx.div(SAND), dy.div(SAND));
    const wob = cloud.sample(xz.mul(0.31)).y.sub(0.5).mul(0.5).add(cloud.sample(xz.mul(0.9)).z.sub(0.5).mul(0.22)), e = g.x.add(wob).toVar();
    // A soil grain is there or not, decided per grain; sand fills whatever is left.
    const soilThere = (s) => step(0, e.add(s.w.sub(0.5).mul(0.55))); // the border is a 5 cm mix of both
    const sandLevel = (n) => n.x.mul(0.34).add(0.12);
    const heightAt = (p) => {
      const h = float(0).toVar();
      If(e.greaterThan(-0.3), () => { const s = soil(p); h.assign(s.x.mul(soilThere(s))); });
      If(e.lessThan(0.3), () => { h.assign(max(h, sandLevel(sand(p)))); });
      return h;
    };
    const hit = march(xz, vec3(toEye.x, toEye.z, toEye.y.max(0)), DEPTH, 14, fade, heightAt).toVar();
    const p = xz.add(hit.xy).toVar(), s = soil(p).toVar(), n = sand(p).toVar();
    const near = smoothstep(0.03, 0.012, px);
    const isSoil = mix(smoothstep(-0.1, 0.1, e), soilThere(s).mul(max(step(sandLevel(n), s.x), step(0.3, e))), near).toVar();
    const idS = mix(float(0.42), s.w, near), idN = mix(float(0.5), n.w, near);
    const big = cloud.sample(xz.mul(0.17)).toVar(), mid = cloud.sample(xz.mul(0.61).add(0.3)).toVar();
    const land = g.z;
    let cs = soilColor(idS, under).mul(big.x.sub(0.5).mul(1.1).add(1)).mul(land.mul(-0.4).add(1)).mul(smoothstep(0.3, 0.74, s.x).mul(0.95).add(0.16));
    // Crumbled leaf and root matter breaks up the pellets on land and in corners.
    cs = mix(cs, mix(color(0x231a12), color(0x4c3b28).mul(land.mul(-0.35).add(1)), mid.z), smoothstep(0.45, 0.7, mid.y).mul(mix(0.35, 0.75, land)));
    const settle = smoothstep(0.5, 0.0, g.y).mul(0.5).add(smoothstep(0.47, 0.72, big.y).mul(0.55)).add(smoothstep(-0.45, 0.0, e).mul(0.45)).clamp(0, 1).toVar();
    // Mulm: brown flock in the lee of stones, in ripple troughs and along the soil line.
    const flock = smoothstep(0.42, 0.62, mid.z.mul(0.5).add(big.z.mul(0.2)).add(settle.mul(0.42)).add(g.w.mul(-0.1))).mul(settle.mul(0.75).add(0.12)).toVar();
    const tint = mix(vec3(0.86, 0.8, 0.72), vec3(1.08, 1.07, 1.05), smoothstep(0.3, 0.7, mid.x.mul(0.6).add(big.y.mul(0.4))));
    const cn = mix(sandColor(idN, 0.38).mul(tint).mul(g.w.mul(0.1).add(1)), mix(color(0x3d2f1e), color(0x75603f), mid.z), max(flock.mul(0.75), settle.mul(smoothstep(0.5, 0.25, n.x)).mul(0.6))).mul(smoothstep(0.3, 0.68, n.x).mul(0.85).add(0.26));
    const c = mix(cn, cs, isSoil);
    const nx = mix(n.yz.sub(0.5).mul(flock.mul(-0.6).add(1.9)), s.yz.sub(0.5).mul(1.7), isSoil);
    const contact = smoothstep(-0.05, 0.4, g.y).mul(0.5).add(0.5);
    const ao = mix(smoothstep(0.1, 0.65, n.x).mul(0.4).add(0.6), smoothstep(0.15, 0.75, s.x).mul(0.75).add(0.25), isSoil).mul(contact);
    return tankMaterial({ name: 'ground', solid: true, color: c, normal: normalize(N.add(vec3(nx.x, 0, nx.y))), ao, roughness: mix(float(0.7), 0.95, isSoil), specular: mix(float(0.35), 0.1, under) });
  })();

  // ---- section against the glass: aS = (u along the pane, height above floor, bed height, path edge), normal gives the pane ----
  const section = (() => {
    const g = attribute('aS', 'vec4'), N = normalize(normalWorldGeometry), P2 = g.xy;
    const U = vec3(abs(N.z), 0, abs(N.x));
    const dx = dFdx(P2).toVar(), dy = dFdy(P2).toVar(), px = max(length(dx), length(dy)).toVar();
    const fade = smoothstep(0.022, 0.007, px).toVar();
    const soil = (p) => soilT.sample(p.div(SOIL)).grad(dx.div(SOIL), dy.div(SOIL)), pum = (p) => soilT.sample(p.div(PUMICE)).grad(dx.div(PUMICE), dy.div(PUMICE));
    const powder = (p) => soilT.sample(p.div(SOIL * 0.42).add(0.2)).grad(dx.div(SOIL * 0.42), dy.div(SOIL * 0.42)), sand = (p) => sandT.sample(p.div(SAND)).grad(dx.div(SAND), dy.div(SAND));
    const w = cloud.sample(vec2(P2.x.mul(0.07), 0.4)).toVar(), w2 = cloud.sample(vec2(P2.x.mul(0.24), 0.83)).toVar(), below = g.z.sub(P2.y);
    const hP = min(smoothstep(0.5, 0.66, w.y.mul(0.65).add(w2.x.mul(0.35))).mul(0.3).sub(0.05), g.z.mul(0.5)).toVar(); // pumice: buried, showing in a few pockets
    const hC = smoothstep(0.32, 0.68, w.x.mul(0.6).add(w2.y.mul(0.4))).mul(0.3).add(0.05); // powder cap thickness
    const hN = smoothstep(0.12, -0.7, g.w.add(w2.x.sub(0.5).mul(1.1))).mul(smoothstep(0.3, 0.7, w2.y).mul(0.35).add(0.35)).toVar(); // sand: a long lens under the path
    const seam = g.w.add(cloud.sample(P2.mul(0.45)).y.sub(0.5).mul(1.3)).add(cloud.sample(P2.mul(1.3).add(0.3)).x.sub(0.5).mul(0.7)).toVar(); // where sand and soil interfinger
    const mixed = smoothstep(0.85, 0.1, abs(seam)).toVar();
    const weigh = (p) => {
      const id = soil(p).w.sub(0.5).toVar(), peb = pum(p).w;
      const wp = max(step(p.y.add(id.mul(0.1)), hP), step(peb, mixed.mul(0.62))), wn = max(step(below.sub(p.y.sub(P2.y)).add(id.mul(0.12)), hN).mul(step(0.02, hN)), step(seam.add(id.mul(1.8)), -0.12)), wc = step(below.add(id.mul(0.1)), hC);
      return vec3(wp, wn.mul(wp.oneMinus()), wc.mul(wn.oneMinus()).mul(wp.oneMinus()));
    };
    const pick = (p, m) => mix(mix(mix(soil(p), powder(p), m.z), sand(p), m.y), pum(p), m.x);
    const m0 = weigh(P2).toVar();
    const hit = march(P2, vec3(dot(toEye, U), toEye.y, dot(toEye, N).max(0)), mix(DEPTH, 0.016, m0.y).mul(m0.x.mul(1.0).add(1)), 10, fade, (p) => pick(p, m0).x).toVar();
    const p = P2.add(hit.xy).toVar(), t = pick(p, m0).toVar(), near = smoothstep(0.03, 0.012, px), id = mix(float(0.45), t.w, near);
    let c = soilColor(id, float(1)).mul(vec3(1.75, 1.85, 1.95));
    c = mix(c, soilColor(id, float(1)).mul(vec3(1.5, 1.6, 1.7)), m0.z);
    c = mix(c, sandColor(id, 0.46), m0.y);
    c = mix(c, mix(color(0x6f675b), color(0xb3aa9b), id).mul(0.75), m0.x);
    c = c.mul(smoothstep(0.18, 0.72, t.x).mul(0.85).add(0.2));
    // Fines sift down into the drainage layer; a little algae greens the lit top edge.
    c = mix(c, color(0x2b2018), smoothstep(0.55, 0.3, t.x).mul(m0.x).mul(0.7));
    c = mix(c, color(0x3d4a1c), smoothstep(0.2, 0.0, below).mul(smoothstep(0.45, 0.65, w.y)).mul(0.35).mul(under));
    c = c.mul(cloud.sample(P2.mul(vec2(0.23, 0.6))).x.sub(0.5).mul(0.8).add(1));
    // Faint settling bands, and a few pale roots that found the glass and followed it.
    const band = cloud.sample(vec2(P2.x.mul(0.045), P2.y.mul(0.62).add(w.x.mul(0.12)))).toVar();
    c = c.mul(mix(vec3(0.74, 0.72, 0.7), vec3(1.2, 1.12, 1.0), smoothstep(0.34, 0.66, band.x)));
    const rt = cloud.sample(P2.mul(vec2(0.52, 0.2)).add(0.17)).toVar(), rt2 = cloud.sample(P2.mul(vec2(0.95, 0.42)).add(0.61)).toVar();
    const thread = (v, wd) => smoothstep(wd, wd * 0.35, abs(v.sub(0.5)));
    const root = max(thread(rt.x, 0.0065), thread(rt2.x, 0.0055).mul(0.8)).mul(smoothstep(0.52, 0.6, cloud.sample(P2.mul(vec2(0.21, 0.13))).y)).mul(m0.y.oneMinus()).mul(m0.x.mul(-0.7).add(1));
    c = mix(c, color(0xa08c68).mul(0.62), root.mul(0.8));
    const nn = t.yz.sub(0.5).mul(root.mul(-0.7).add(1)).mul(1.5);
    return tankMaterial({ name: 'section', solid: true, color: c, normal: normalize(N.add(U.mul(nn.x)).add(vec3(0, nn.y, 0))), ao: smoothstep(0.15, 0.75, t.x).mul(0.75).add(0.25), roughness: float(0.92), specular: float(0.1) });
  })();

  // ---- the bank behind the rear and left panes: aS = (u along the pane, height, top of the ground, depth behind the glass) ----
  const bank = (() => {
    const g = attribute('aS', 'vec4'), N = normalize(normalWorldGeometry), P2 = g.xy, left = step(70, g.x);
    const right = step(94, g.x), U = vec3(left.sub(1), 0, left), face = vec3(right.mul(2).sub(left), 0, left.sub(1)); // u: 40 - x behind, 80 + z left, 100 + z right
    const dx = dFdx(P2).toVar(), dy = dFdy(P2).toVar(), px = max(length(dx), length(dy)).toVar(), fade = smoothstep(0.022, 0.007, px).mul(smoothstep(0.7, 0.92, dot(N, face))).toVar(), near = smoothstep(0.03, 0.012, px); // no parallax on slopes, where it would smear
    const at = (tex, size, o = 0) => (p) => tex.sample(p.div(size).add(o)).grad(dx.div(size), dy.div(size));
    const soil = at(soilT, SOIL), powder = at(soilT, SOIL * 0.42, 0.2), sand = at(sandT, SAND), pum = at(soilT, PUMICE);
    const w = cloud.sample(P2.mul(vec2(0.07, 0.05)).add(0.4)).toVar(), w2 = cloud.sample(P2.mul(vec2(0.21, 0.3)).add(0.13)).toVar(), w3 = cloud.sample(P2.mul(vec2(0.75, 0.9))).toVar();
    // s runs across the beds, which dip like the stone does; the drainage and its sand were laid level.
    const s = P.y.add(P.x.add(7.5).mul(0.2126)).add(w.x.sub(0.5).mul(1.3)).add(w2.x.sub(0.5).mul(0.55)).toVar(), below = g.z.sub(P.y);
    const hG = w.y.mul(0.9).add(w2.x.mul(0.35)).add(0.2).mul(smoothstep(4.45, 2.6, P.z)).min(g.z.mul(0.55)).sub(0.02).toVar(), hS = hG.add(w.x.mul(0.7)).add(0.02).toVar();
    const lens = (lo, hi, a, keep) => smoothstep(a, a.negate(), abs(s.sub((lo + hi) / 2)).sub(keep.mul((hi - lo) / 2)));
    const weigh = (p) => {
      const id = soil(p).w.sub(0.5).mul(0.14).toVar(), e = float(0.03), y = P.y.add(id), j = id.mul(0.8);
      const lay = (lo, hi, keep) => lens(lo, hi, e, keep.add(j.mul(3)));
      const grav = max(step(y, hG), lay(5.5, 6.15, smoothstep(0.42, 0.6, w2.y))).toVar();
      const sandy = max(step(y, hS), max(lay(4.15, 4.8, smoothstep(0.34, 0.5, w2.z)), max(lay(7.1, 7.4, smoothstep(0.4, 0.55, w2.y)), lay(2.05, 2.2, float(1))))).mul(grav.oneMinus()).toVar();
      const clay = lay(2.45, 3.2, smoothstep(0.25, 0.4, w.z)).mul(sandy.oneMinus()).mul(grav.oneMinus());
      return vec3(grav, sandy, clay);
    };
    const m0 = weigh(P2).toVar(), humus = smoothstep(0.95, 0.25, below.add(w2.x.sub(0.5).mul(0.9))).mul(m0.x.add(m0.y).oneMinus()).toVar();
    const pick = (p) => mix(mix(mix(soil(p), powder(p), max(m0.z, humus)), sand(p), m0.y), pum(p), m0.x);
    const hit = march(P2, vec3(dot(toEye, U), toEye.y, dot(toEye, face).max(0)), mix(DEPTH, 0.016, m0.y).mul(m0.x.add(1)), 10, fade, (p) => pick(p).x).toVar();
    const t = pick(P2.add(hit.xy)).toVar(), id = mix(float(0.45), t.w, near);
    let c = soilColor(id, float(0)).mul(vec3(1.5, 1.72, 1.95)).mul(mix(0.6, 1.35, smoothstep(0.35, 0.65, w2.z.mul(0.4).add(w.y.mul(0.6)))));
    c = mix(c, mix(color(0x64503e), color(0x9e8768), id.mul(0.5).add(w3.x.mul(0.5))).mul(0.62), m0.z);
    c = mix(c, mix(color(0x18110b), color(0x46331f), w3.y).mul(0.9), humus.mul(0.85));
    c = mix(c, sandColor(id, 0.4).mul(mix(vec3(1.0, 0.82, 0.6), vec3(1.05, 1.02, 0.96), smoothstep(0.35, 0.6, w2.x))), m0.y);
    c = mix(c, mix(color(0x4a443c), color(0xa39a8a), id).mul(w3.y.mul(1.1).add(0.1)), m0.x);
    c = c.mul(smoothstep(0.18, 0.72, t.x).mul(0.85).add(0.2)).mul(w3.x.sub(0.5).mul(0.7).add(1)).mul(1.3);
    // Fine laminae in the sands and clays; iron stains where water has travelled.
    const fine = cloud.sample(vec2(P2.x.mul(0.03), s.mul(1.15))).toVar();
    c = c.mul(mix(vec3(0.7, 0.66, 0.62), vec3(1.25, 1.2, 1.12), smoothstep(0.36, 0.64, fine.x)));
    c = mix(c, color(0x7d4a22).mul(0.5), smoothstep(0.6, 0.74, w2.x.mul(0.5).add(fine.y.mul(0.5))).mul(m0.y.mul(0.5).add(0.2)));
    // Rootlets that found the soil face: dense under the turf, thin below.
    const rt = cloud.sample(P2.mul(vec2(0.52, 0.2)).add(0.17)).toVar(), rt2 = cloud.sample(P2.mul(vec2(0.95, 0.42)).add(0.61)).toVar(), aw = px.mul(0.25);
    const thread = (v, wd) => smoothstep(aw.add(wd), aw.mul(0.3).add(wd * 0.35), abs(v.sub(0.5))).mul(float(wd).div(aw.mul(0.6).add(wd)));
    const root = max(thread(rt.x, 0.0065), thread(rt2.x, 0.006)).mul(max(humus, smoothstep(0.5, 0.58, cloud.sample(P2.mul(vec2(0.21, 0.13))).y))).mul(m0.x.mul(-0.7).add(1)).toVar();
    c = mix(c, color(0xa58d66).mul(0.6), root.mul(0.85));
    // Algae and moss film where the lamps reach the damp top.
    c = mix(c, mix(color(0x1d2a0e), color(0x4d6424), w3.x), smoothstep(0.55, 0.05, below.add(w3.y.sub(0.5).mul(0.6))).mul(smoothstep(0.44, 0.58, w2.y)).mul(0.6));
    const nn = t.yz.sub(0.5).mul(root.mul(-0.7).add(1)).mul(1.5);
    return tankMaterial({ name: 'bank', solid: true, color: c, normal: normalize(N.add(U.mul(nn.x)).add(vec3(0, nn.y, 0))), ao: smoothstep(0.15, 0.75, t.x).mul(0.7).add(0.3), roughness: mix(float(0.92), 0.6, m0.x), specular: mix(float(0.15), 0.45, max(m0.x, m0.y)) });
  })();

  const sd = attribute('iSeed', 'vec4');
  const lump = fract(sin(dot(floor(positionLocal.mul(400)), vec3(12.9, 78.2, 37.7))).mul(4375.5)).sub(0.5);
  const grain = tankMaterial({ // iSeed: x id, y 0 soil / 1 sand, z shade
    name: 'grain', solid: true, roughness: float(0.92), specular: float(0.12),
    color: mix(soilColor(sd.x, under).mul(sd.w.mul(1.4).add(1.5)), sandColor(sd.x, 0.37), step(0.5, sd.y)).mul(sd.z.mul(0.5).add(0.7)).mul(lump.mul(0.12).add(1)),
    normal: normalize(normalWorldGeometry.add(vec3(cloud.sample(P.xy.mul(5)).z.sub(0.5), 0, cloud.sample(P.zy.mul(5)).z.sub(0.5)).mul(0.9))),
  });
  const luv = varying(uv()), vein = smoothstep(0.035, 0.0, abs(luv.y.sub(0.5))).add(smoothstep(0.05, 0.0, abs(fract(luv.x.mul(7).sub(abs(luv.y.sub(0.5)).mul(4))).sub(0.5))).mul(0.5));
  const leafC = mix(mix(color(0x2f1e12), color(0x5e3c20), sd.x), color(0x74653a), smoothstep(0.8, 0.95, sd.y)).mul(cloud.sample(luv.add(sd.xy)).y.mul(1.2).add(0.3)).mul(vein.mul(0.35).add(0.85)).mul(mix(1.0, 0.62, under));
  const edge = abs(luv.y.sub(0.5)).mul(2).sub(sin(luv.x.mul(Math.PI)).pow(0.7).mul(luv.x.mul(-0.35).add(1.1)));
  const leaf = tankMaterial({ name: 'litter', color: leafC, roughness: float(0.75), specular: float(0.2), translucency: leafC.mul(0.35), mask: edge.add(cloud.sample(luv.mul(0.6).add(sd.zw)).z.sub(0.5).mul(0.35)).lessThan(0).and(cloud.sample(luv.mul(0.35).add(sd.yz)).z.lessThan(sd.w.mul(0.25).add(0.6))) });
  return { ground, section, bank, grain, leaf };
}

export function buildSubstrate(world) {
  // Digging fish and the hand that planted it leave the bed uneven along the front glass: 1 to 4 cm, gone 5 cm further in.
  const heave = (x, z) => { const k = sstep(3.95, 4.4, z); return k && k * (0.55 * (noise3(x * 0.62, 1, 7) - 0.42) + 0.2 * (noise3(x * 2.1, 4, 7) - 0.5)) * (world.ground.pathEdge(x, 4.45) < -0.3 ? 0.55 : 1); };
  const frontBed = (x, z) => Math.max(0.16, world.ground.bed(x, z) + heave(x, z));
  const { ground: G, layout } = world, M = materials(world.renderer), r = rng(layout.seed * 17 + 9);
  const X = HALF.x - 0.012, Z = HALF.z - 0.012;
  // Faint current ripples on open sand: uneven crests that fork and die out, about 5 cm apart.
  const ripple = (x, z) => {
    const e = -G.pathEdge(x, z); if (e < 0.15) return 0;
    const p = z * 9.5 + x * 1.6 + 5.5 * noise3(x * 0.55, 3, z * 0.55) + 1.6 * noise3(x * 1.7, 8, z * 1.7), s = Math.sin(p);
    return (s > 0 ? s : s * 0.6) * sstep(0.15, 0.8, e) * (0.35 + 0.65 * noise3(x * 0.8, 5, z * 0.8)) * sstep(-3.5, 0, z);
  };
  const landTop = (x, z) => { const d = G.landEdge(x, z); return G.land(x, z) - (d < 0.12 ? ((0.12 - d) * 1.1) ** 0.8 * 1.6 : 0); };
  const grid = (x0, x1, z0, z1, nx, nz, fn, keep, land) => {
    const nv = (nx + 1) * (nz + 1), pos = new Float32Array(nv * 3), aG = new Float32Array(nv * 4), ok = new Uint8Array(nv), idx = [];
    for (let j = 0, i = 0; j <= nz; j++) for (let k = 0; k <= nx; k++, i++) {
      const x = x0 + ((x1 - x0) * k) / nx, z = z0 + ((z1 - z0) * j) / nz, y = fn(x, z);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; ok[i] = keep(x, z) ? 1 : 0;
      if (!ok[i]) continue;
      aG[i * 4] = land ? 3 : Math.max(-3, Math.min(3, G.pathEdge(x, z))); aG[i * 4 + 1] = Math.max(-0.3, Math.min(1, world.solid(x, y + 0.03, z))); aG[i * 4 + 2] = land ? 1 : 0;
      if (!land) { const rp = ripple(x, z); aG[i * 4 + 3] = rp; pos[i * 3 + 1] += rp * 0.014; }
    }
    for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) { const a = j * (nx + 1) + k, b = a + 1, c = a + nx + 1, d = c + 1; if (ok[a] && ok[b] && ok[c] && ok[d]) idx.push(a, c, b, b, c, d); }
    const g = new BufferGeometry(), ix = Uint32Array.from(idx);
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(vertexNormals(pos, ix), 3)); g.setAttribute('aG', new BufferAttribute(aG, 4)); g.setIndex(new BufferAttribute(ix, 1));
    return g;
  };
  world.place(new Mesh(grid(-X, X, -Z, Z, 300, 114, frontBed, (x, z) => G.landEdge(x, z) < 0.6, false), M.ground), 'wet');
  world.place(new Mesh(grid(-X, -3.3, -Z, 1.0, 120, 76, landTop, (x, z) => G.landEdge(x, z) > -0.3 && !(z < -3.7 && x > -4.1) && !(x < -11.3 && z > 0.45), true), M.ground), 'both');

  // Cross-section: strips from the floor to the surface on all four panes, plus the hidden face under the terrace edge.
  const parts = { pos: [], nrm: [], aS: [], idx: [] };
  const strip = (n, at, normal, top, rows) => {
    const base = parts.pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const [x, z, u] = at(i / n), h = Math.max(0.05, top(x, z)), e = G.landEdge(x, z) > 0 ? 3 : G.pathEdge(x, z);
      for (let k = 0; k <= rows; k++) { const y = (h * k) / rows; parts.pos.push(x, y, z); parts.nrm.push(...normal); parts.aS.push(u, y, h, e); }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) { const a = base + i * (rows + 1) + k, b = a + rows + 1; parts.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const top = (x, z) => (G.landEdge(x, z) > -0.02 ? landTop(x, z) : frontBed(x, z)) + 0.012 + noise3(x * 14, 2, z * 14) * 0.02;
  strip(520, (t) => [-X + 2 * X * t, Z, -X + 2 * X * t], [0, 0, 1], top, 5);
  const bedTop = (x, z) => frontBed(x, z) + 0.012 + noise3(x * 14, 2, z * 14) * 0.02;
  { // The bank's own face, set back from the glass by the hollows.
    const hollow = createHollow(layout, landTop), pos = [], aS = [], idx = [], rows = 96;
    const runs = [[132, (t) => [-3.2 - (X - 3.2) * t, -Z, 0]], [82, (t) => [-X, -Z + (Z + 0.95) * t, 1]],
      [150, (t) => [X - (X + 3.2) * t, -Z, 2]], [48, (t) => [-X, 0.95 + (Z - 0.95) * t, 3]], [120, (t) => [X, Z - 2 * Z * t, 4]]]; // the last three only carry the soil of the bed
    for (const [n, at] of runs) {
      const rows = n === 132 || n === 82 ? 96 : 6, base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const [x, z, side] = at(i / n), left = side & 1, bare = side > 1, full = bare ? 0 : G.landEdge(x, z) > -0.05 ? landTop(x, z) + 0.01 : Math.min(landTop(x, z), 6.9);
        const slope = left ? sstep(0.95, 0.35, z) : sstep(-3.2, -3.8, x), h = bare ? top(x, z) : bedTop(x, z) + (full - bedTop(x, z)) * slope; // slumps to the bed behind its last stones
        for (let k = 0; k <= rows; k++) { const y = (h * k) / rows, d = bare ? 0 : hollow(x, y, z); pos.push(left ? x + d : x, y, left ? z : z + d); aS.push(side === 4 ? 100 + z : left ? 80 + z : 40 - x, y, h, d); }
      }
      for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) { const a = base + i * (rows + 1) + k, b = a + rows + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const p = Float32Array.from(pos), ix = Uint32Array.from(idx), nr = vertexNormals(p, ix), out = nr[2] > 0 || nr[(40 * (rows + 1) + 40) * 3 + 2] > 0 ? -1 : 1;
    if (out < 0) for (let i = 0; i < nr.length; i++) nr[i] = -nr[i];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('normal', new BufferAttribute(nr, 3)); g.setAttribute('aS', new BufferAttribute(Float32Array.from(aS), 4)); g.setIndex(new BufferAttribute(ix, 1));
    placeSplit(world, g, M.bank, 'bank', { shadow: false });
    world.hollow = hollow;
    /** Inside the earth, out of reach of any eye: behind the faces on the glass and below every surface. */
    world.buried = (x, y, z) => {
      const e = G.landEdge(x, z);
      if (e < -0.3) return y < G.bed(x, z) - 0.12;
      return e > 0.35 && y < G.land(x, z) - 0.15 && (z > -2.8 || z > hollow(x, y, -Z) - Z + 0.2) && (x > -10.3 || x > hollow(-X, y, z) - X + 0.2);
    };
  }
  { // floor, seen only from below
    const base = parts.pos.length / 3;
    for (let j = 0; j <= 12; j++) for (let k = 0; k <= 32; k++) { const x = -X + (2 * X * k) / 32, z = -Z + (2 * Z * j) / 12; parts.pos.push(x, 0.004, z); parts.nrm.push(0, -1, 0); parts.aS.push(x, z * 0.001, 1, 3); }
    for (let j = 0; j < 12; j++) for (let k = 0; k < 32; k++) { const a = base + j * 33 + k, b = a + 1, c = a + 33; parts.idx.push(a, b, c, b, c + 1, c); }
  }
  const sg = new BufferGeometry();
  sg.setAttribute('position', new BufferAttribute(Float32Array.from(parts.pos), 3)); sg.setAttribute('normal', new BufferAttribute(Float32Array.from(parts.nrm), 3));
  sg.setAttribute('aS', new BufferAttribute(Float32Array.from(parts.aS), 4)); sg.setIndex(new BufferAttribute(Uint32Array.from(parts.idx), 1));
  world.place(new Mesh(sg, M.section), 'both', { shadow: false });

  // ---- real grains ----
  const mats = [], seeds = [], q = new Quaternion(), e = new Euler(), v = new Vector3(), s = new Vector3();
  const grain = (x, z, rad, sand, sink = 0.35, y = frontBed(x, z)) => {
    x = Math.max(-X + rad, Math.min(X - rad, x)); z = Math.max(-Z + rad, Math.min(Z - rad, z));
    e.set(r() * 6.3, r() * 6.3, r() * 6.3); const sq = sand ? 0.4 : 0.2;
    mats.push(new Matrix4().compose(v.set(x, y + rad * (1 - 2 * sink), z), q.setFromEuler(e), s.set(rad * (1 - sq * r()), rad * (1 - sq * r()), rad * (1 - sq * r()))));
    seeds.push([r(), sand ? 1 : 0, r(), r()]);
  };
  for (let i = 0; i < 4300; i++) { // the strip behind the front pane
    const x = (r() * 2 - 1) * X, z = Z - 0.4 * r() ** 2.2, ed = G.pathEdge(x, z) + (r() - 0.5) * 0.35;
    if (ed > 0) grain(x, z, 0.007 + 0.016 * r() ** 2); else if (r() < 0.6) grain(x, z, r() < 0.06 ? 0.02 + 0.03 * r() : 0.005 + 0.006 * r(), true, 0.2);
  }
  for (let t = 0, n = 0; t < 90000 && n < 2100; t++) { // the ragged border of the path, with strays rolled onto the sand
    const x = 0.4 + r() * 8, z = (r() * 2 - 1) * Z, d = G.pathEdge(x, z);
    if (d < -0.03 - 0.3 * r() ** 14 || d > 0.3 * r()) continue;
    grain(x, z, 0.006 + 0.019 * r() ** 3, false, 0.42); n++;
  }
  for (let t = 0, n = 0; t < 40000 && n < 1100; t++) { // a collar round the stones and wood feet
    const x = (r() * 2 - 1) * X, z = (r() * 2 - 1) * Z, d = world.solid(x, G.bed(x, z), z);
    if (d < 0.01 || d > 0.05 + 0.25 * r() ** 3 || G.landEdge(x, z) > -0.1) continue;
    const onSand = G.pathEdge(x, z) < 0; if (onSand && r() < 0.6) continue;
    grain(x, z, onSand ? 0.006 + 0.01 * r() ** 2 : 0.007 + 0.018 * r() ** 3, onSand, 0.35); n++;
  }
  // Up close a rounded twenty-sided grain; from afar, where one is a few pixels, four of its corners are enough.
  const ico = mergeVertices(new IcosahedronGeometry(1, 0).deleteAttribute('uv').deleteAttribute('normal')); ico.computeVertexNormals();
  const at = (i) => new Vector3().fromBufferAttribute(ico.attributes.position, i), pick = [0];
  while (pick.length < 4) { let best = 0, bd = -1; for (let i = 0; i < 12; i++) { const d = Math.min(...pick.map((k) => at(k).distanceTo(at(i)))); if (d > bd) { bd = d; best = i; } } pick.push(best); }
  ico.userData.short = Uint32Array.from([[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]].flatMap((f) => { const [a, b, c] = f.map((k) => pick[k]), n = at(b).sub(at(a)).cross(at(c).sub(at(a))); return n.dot(at(a)) > 0 ? [a, b, c] : [a, c, b]; }));
  world.place(world.instances(ico, M.grain, mats, seeds, 3), 'wet', { mirror: false, shadow: false });

  // ---- leaf litter ----
  const lg = new BufferGeometry(), lp = [], ln = [], lu = [], li = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 4; j++) { const u = i / 10, w = j / 4 - 0.5; lp.push((u - 0.5) * 1.0, 0.1 * Math.sin(u * 5) + 0.55 * w * w * (0.5 + u) - 0.02, w * 0.44); ln.push(0, 1, 0); lu.push(u, j / 4); }
  for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; li.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
  lg.setAttribute('position', new BufferAttribute(Float32Array.from(lp), 3)); lg.setAttribute('normal', new BufferAttribute(Float32Array.from(ln), 3)); lg.setAttribute('uv', new BufferAttribute(Float32Array.from(lu), 2)); lg.setIndex(li); lg.computeVertexNormals();
  const wetL = [], dryL = [];
  for (let t = 0; t < 4000 && wetL.length + dryL.length < 85; t++) {
    const x = (r() * 2 - 1) * (X - 0.4), z = (r() * 2 - 1) * (Z - 0.4), land = G.landEdge(x, z) > 0.2, y = land ? G.land(x, z) : G.bed(x, z), d = world.solid(x, y + 0.1, z), pe = G.pathEdge(x, z);
    if (d < 0.04 || (!land && G.landEdge(x, z) > -0.2)) continue;
    if (!land && (pe < -0.5 || d > 0.35 + 0.9 * r() ** 3 && Math.abs(pe) > 0.25)) continue;
    if (land && dryL.length > 32 || !land && wetL.length > 48) continue;
    const n = G.normal(land ? G.land : G.bed, x, z), size = 0.18 + 0.4 * r() ** 1.6;
    q.setFromUnitVectors(new Vector3(0, 1, 0), v.set(n[0] + (r() - 0.5) * 0.5, n[1], n[2] + (r() - 0.5) * 0.5).normalize()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), r() * 6.283));
    (land ? dryL : wetL).push(new Matrix4().compose(v.set(x, y + 0.025, z), q, s.set(size, size * (0.5 + r()), size * (0.8 + r() * 0.5))));
  }
  world.place(world.instances(lg, M.leaf, wetL, null, 5), 'wet');
  if (dryL.length) world.place(world.instances(lg, M.leaf, dryL, null, 6), 'both');

  // Light volume: fill the ground, dark soil and bright sand.
  // The cells against the glass stay open, so room light reaches the section.
  for (let x = -11.5; x < 11.6; x += 0.25) for (let z = -4.0; z < 4.05; z += 0.25) {
    const land = G.landEdge(x, z) > 0, y1 = (land ? G.land(x, z) : G.bed(x, z)) - 0.14, c = !land && G.pathEdge(x, z) < 0 ? [0.42, 0.35, 0.25] : [0.035, 0.026, 0.018];
    for (let y = y1; y > Math.max(-0.1, y1 - (land ? 9 : 0.5)); y -= 0.25) if (!land || (z > -4.5 + world.hollow(x, y, -Z) + 0.15 && x > -12 + world.hollow(-X, y, Math.min(0.9, z)) + 0.15)) world.occ.splat(x, y, z, 0.14, 5, c);
  }
}
