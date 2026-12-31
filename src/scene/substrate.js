// Bed, land terrace and the layered cross-section behind the glass. Grains are a baked tile marched with parallax
// occlusion; real instanced stones sit on the path, along its edge and behind the front pane.
import { BufferGeometry, BufferAttribute, DataTexture, DataUtils, RGFormat, RGBAFormat, InstancedBufferAttribute, HalfFloatType, LinearFilter, Matrix4, Mesh, Quaternion, Vector3, Euler } from 'three/webgpu';
import { Fn, If, cameraPosition, vec2, vec3, vec4, float, uniform, uv, attribute, positionWorld, positionLocal, positionGeometry, normalWorldGeometry, mix, smoothstep, abs, normalize, color, texture, max, min, dot, dFdx, dFdy, exp, fract, floor, length, select, sin, cos, step, varying, mat4 } from 'three/tsl';
import { rng, noise3, hash1, hash2 } from '../core/noise.js';
import { bake } from '../core/bake.js';
import { tankMaterial, path } from '../core/material.js';
import { sampleLampBounce } from '../core/medium.js';
import { U } from '../core/env.js';
import { FILM } from '../plants/natural.js';
import { HALF, WATER_Y } from '../config.js';
import { SCAPE as layout0 } from '../scapes/index.js';
const CLEAN = layout0.sand && !(layout0.litter > 20); // open sand with nothing rotting in it: pale to the bottom
import { createHollow } from './ground.js';
import { createSand, SIZE } from './sand.js';
import { vertexNormals, placeSplit, fb, sstep, toEye, march } from './meshkit.js';

const SOIL = 1.28, SAND = 1.2, GRAINS = 104, GRAVEL = 6.8; // tile sizes, world units. The drainage gravel is the sand tile, larger.
const LAYER = 0.03; // between two layers of sand: thicker than a grain, or on a steep flank the layers would cut the grains into streaks
const DEPTH = 0.044; // relief of the soil tile

const TONE = vec3(...(layout0.sandTone ?? [1, 1, 1])); // a tank with ground of another mineral
const SILT = layout0.sandTone ? TONE.mul(1.7) : vec3(1); // and what settles on it
const soilColor = (id) => mix(mix(color(0x231a13), color(0x41352a), smoothstep(0.0, 0.5, id)), color(0x534535), smoothstep(0.6, 1.0, id).mul(0.8));
/** One stone: mostly buff quartz of slightly different tones, some ochre and grey, few pale or dark ones. */
const sandColor = (id) => {
  const c = mix(color(0xa98f6d), color(0xc6b595), smoothstep(0.24, 0.8, id));
  const d = mix(mix(c, color(0xd2c6af), smoothstep(0.9, 0.91, id)), color(0xa08059), smoothstep(0.24, 0.23, id));
  return mix(mix(d, color(0x8f8a80), smoothstep(0.14, 0.13, id)), color(0x685d50), smoothstep(0.035, 0.03, id)).mul(TONE);
};
const sandMean = vec3(0.47, 0.355, 0.225).mul(TONE); // what the stones above come to, seen from too far to tell them apart
/** 0 close up, 1 where a grain is about as wide as a pixel px: there it would only sparkle. */
const blurred = (px) => smoothstep(0.0028, 0.0105, px);

/**
 * A wrapped pile of stones, baked once: `c` holds the square root of the albedo and the height, `m` the normal, the
 * openness to the sky and a gloss value. Colour is resolved per stone here: a stone number read through a filtered
 * texture would turn into some third stone along every edge and draw outlines.
 */
function pileTile(renderer, size, n, tile, { round, name, tint }) {
  const TOP = 1.45, unit = tile / n; // height range in cells; cell size
  const raw = texture(bake(renderer, size, Fn(() => {
    const best = vec4(0, 0.5, 0.5, 0).toVar(), p = uv().mul(n);
    const warp = vec2(fb(uv().mul(n), vec2(n), 2), fb(uv().mul(n).add(5.5), vec2(n), 2)).sub(0.5).mul(round ? 0.22 : 0.34).toVar();
    const skin = fb(uv().mul(n * 5), vec2(n * 5), 3).sub(0.5).toVar();
    for (let layer = 0; layer < 3; layer++) {
      const pl = p.add(vec2(layer * 0.37, layer * 0.61)).toVar(), cell = floor(pl).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const c = cell.add(vec2(x, y)).toVar(), k = c.add(n).mod(n).add(layer * 57).toVar();
        const j = hash2(k).toVar(), h = hash2(k.add(131.7)).toVar(), id = hash1(k.add(71.3)).toVar();
        // Mostly fine, now and then a stone twice as wide; seen from above each is an uneven oval.
        const rad = h.x.pow(3).mul(0.46).add(0.44).toVar(), a = h.y.mul(6.283);
        const d0 = pl.add(warp).sub(c.add(0.5).add(j.sub(0.5).mul(0.92))).div(rad).toVar();
        const d = vec2(d0.x.mul(cos(a)).add(d0.y.mul(sin(a))), d0.y.mul(cos(a)).sub(d0.x.mul(sin(a))).mul(id.mul(round ? 0.5 : 0.3).add(1))).abs().toVar();
        const q = d.x.pow(2.3).add(d.y.pow(2.3)).toVar();
        const z = q.oneMinus().max(0).pow(0.55).mul(rad).mul(0.8).add(skin.mul(round ? 0.05 : 0.17)).add(0.62 - layer * 0.24).add(j.x.sub(0.5).mul(0.2)).div(TOP).toVar();
        If(q.lessThan(1).and(z.greaterThan(best.x)), () => { best.assign(vec4(z, id, h.y, skin)); });
      }
    }
    return best;
  })(), { half: true, name: `${name}-pile` }));
  const e = 1 / size, at = (x, y) => raw.sample(uv().add(vec2(x * e, y * e))).level(0);
  const c0 = at(0, 0), stone = (o) => tint(o.y).mul(o.z.mul(0.2).add(0.9)).mul(o.w.mul(0.5).add(1));
  // Four neighbours soften the steps from stone to stone.
  const c = bake(renderer, size, vec4(stone(c0).mul(2).add(stone(at(0.5, 0.5))).add(stone(at(-0.5, 0.5))).add(stone(at(0.5, -0.5))).add(stone(at(-0.5, -0.5))).div(6).sqrt(), c0.x), { name: `${name}-c` });
  const cellPx = size / n, k = (TOP * unit) / ((3 * tile) / size);
  const gx = at(1.5, 0).x.sub(at(-1.5, 0).x).mul(k), gy = at(0, 1.5).x.sub(at(0, -1.5).x).mul(k), nrm = normalize(vec3(gx.negate(), 1, gy.negate()));
  let shut = float(0);
  for (const [r, w] of [[0.16, 1.5], [0.4, 1], [0.8, 0.6]]) for (let i = 0; i < 6; i++) { const a = i * 1.047 + r * 5; shut = shut.add(at(Math.cos(a) * r * cellPx, Math.sin(a) * r * cellPx).x.sub(c0.x).max(0).mul(w / r)); }
  const m = bake(renderer, size, vec4(nrm.x.mul(0.5).add(0.5), nrm.z.mul(0.5).add(0.5), shut.mul(-0.2).exp(), c0.z), { name: `${name}-m` });
  raw.value.renderTarget?.dispose();
  return { c: texture(c), m: texture(m) };
}

function materials(renderer, dug, groundSkin) {
  const digAt = (p) => dug(p).level(0).x;
  const face = { glow: uniform(2.8), room: uniform(0.5) }; // the cut face at the glass: light that comes by way of the lamps, and by way of the room
  const soilT = pileTile(renderer, 1024, 38, SOIL, { round: false, name: 'soil', tint: soilColor });
  const sandT = pileTile(renderer, 2048, GRAINS, SAND, { round: true, name: 'sand', tint: sandColor });
  /** Reader of a tile at plane point p: height in w, or everything. */
  const reader = (dx, dy) => (T, size, o = 0) => {
    const read = (t, p) => t.sample(p.div(size).add(o)).grad(dx.div(size), dy.div(size));
    return { c: (p) => read(T.c, p), m: (p) => read(T.m, p) };
  };
  const tone = (x) => x.rgb.mul(x.rgb); // undoes the square root
  /** Blend of the four tiles by layer m (pumice, sand, powder); a layer that is not there is not read. */
  const layered = (T, k, p, m) => Fn(() => {
    const q = p.toVar(), a = m.x, b = a.oneMinus().mul(m.y), c = a.oneMinus().mul(m.y.oneMinus()), out = vec4(0).toVar();
    for (const [w, t] of [[a, T.pum], [b, T.sand], [c.mul(m.z), T.powder], [c.mul(m.z.oneMinus()), T.soil]]) If(w.greaterThan(0.004), () => { out.addAssign(t[k](q).mul(w)); });
    return out;
  })();
  const cavity = (m, low) => m.z.mul(1 - low).add(low);
  const cloud = texture(bake(renderer, 512, Fn(() => vec4(fb(uv().mul(4), vec2(4), 6, 0.6), fb(uv().mul(7).add(3), vec2(7), 6, 0.62), fb(uv().mul(23), vec2(23), 4), 1))(), { name: 'cloud' }));
  const P = positionWorld;
  const under = smoothstep(0.06, -0.02, P.y.sub(WATER_Y));

  // ---- horizontal ground: aG = (path edge, distance to hardscape, land flag, slope hint) ----
  const ground = (() => {
    const g = attribute('aG', 'vec4'), N = normalize(normalWorldGeometry);
    // Steep faces of the terrace are read from the side, so grains never stretch.
    const steep = N.y.lessThan(0.6), xz = select(steep, select(abs(N.z).greaterThan(abs(N.x)), P.xy, P.zy), P.xz).toVar();
    const dx = dFdx(xz).toVar(), dy = dFdy(xz).toVar(), px = max(length(dx), length(dy)).toVar();
    const fade = smoothstep(0.015, 0.006, px).mul(select(steep, 0, 1)).mul(path.mirrorOn.oneMinus()).toVar();
    const tile = reader(dx, dy), soil = tile(soilT, SOIL);
    // The current sorts the stones: drifts of fine sand, coarser patches, and all sizes along the foot of the soil. A border runs from grain to grain.
    const sorted = cloud.sample(xz.mul(0.37).add(0.7)).toVar(), sort = sorted.x.add(sorted.z.sub(0.5).mul(0.16)).add(cloud.sample(xz.mul(1.9)).z.sub(0.5).mul(0.08)).add(smoothstep(-0.6, -0.1, g.x).mul(0.06)).toVar();
    const sand = tile(sandT, select(sort.lessThan(0.46), 0.6, select(sort.greaterThan(0.585), 1.5, 1)).mul(SAND).toVar()), blur = blurred(px).toVar();
    const wob = cloud.sample(xz.mul(0.31)).y.sub(0.5).mul(0.5).add(cloud.sample(xz.mul(0.9)).z.sub(0.5).mul(0.22)), e = g.x.add(wob).toVar();
    const fine = length(dx).mul(length(dy)).sqrt().toVar(); // a pixel's width on the ground, however slanted the view
    // The sand lies in layers. Between two levels single grains of the upper layer are still there or gone already, each by its own number:
    // dug ground is carried off grain by grain, a heap grows the same way, and no patch ever sinks as a sheet. Level ground is layer 0, just as it was baked.
    const own = dug(P.xz).toVar(), level = own.x.mul(g.z.oneMinus()).div(LAYER).toVar(), lower = floor(level).toVar(), part = level.sub(lower).toVar(), mostly = step(0.5, part).toVar();
    const layerAt = (k) => vec2(k.mul(0.447), k.mul(-0.861)), lie = layerAt(lower.add(mostly)).toVar();
    // Whatever stands higher shows: single pellets and stones interlock along the border.
    const soilThere = (hs, hn) => smoothstep(-0.07, 0.07, e.add(hs.sub(hn).mul(0.45)));
    // Open sand has a fifth of the soil's relief: the ray spends all its steps there, so grains stay round on a flank seen edge-on.
    const open = e.lessThan(-0.3).toVar();
    const heightAt = (p) => {
      const h = float(0).toVar();
      If(e.greaterThan(0.3), () => { h.assign(soil.c(p).w); }).ElseIf(open, () => { h.assign(sand.c(p.add(lie)).w); })
        .Else(() => { const hs = soil.c(p).w.toVar(), hn = sand.c(p.add(lie)).w.toVar(); h.assign(mix(hn.mul(0.2).add(0.8), hs, soilThere(hs, hn))); });
      return h;
    };
    // Turned ground is clean: its mulm went off with the current. Sand comes up pale, soil dark.
    const land = g.z, bed = land.oneMinus(), tx = 0.09, [e4, w4, s4, n4] = [[tx, 0], [-tx, 0], [0, tx], [0, -tx]].map(([a, b]) => dug(P.xz.add(vec2(a, b))).toVar()), east = e4.x, west = w4.x, south = s4.x, north = n4.x;
    const stirred = own.y.mul(2).add(e4.y).add(w4.y).add(s4.y).add(n4.y).div(6).mul(bed).toVar(); // over the neighbours, or the cells of the map would show
    const lean = vec3(west.sub(east), 0, north.sub(south)).mul(bed).mul(mix(float(1.5), 1, smoothstep(0.02, 0.1, abs(own.x))).div(2 * tx)).toVar(); // shallow marks are drawn a little bolder than they are
    const nook = east.add(west).add(south).add(north).mul(0.25).sub(own.x).mul(bed).mul(6).clamp(0, 0.45).oneMinus().toVar(); // what lies lower than all around it
    // The grain stands on the slope, not on the level: how fast the ray sinks is measured against the ground it runs over.
    const drop = toEye.y.add(dot(toEye.xz, N.xz.div(N.y.max(0.4)))).add(dot(toEye.xz, vec2(west.sub(east), north.sub(south))).mul(bed).div(2 * tx)).max(0);
    // Seen from straight above, the picture of the grains would be drawn out on a dug flank. It is laid along the slope instead of the level.
    const rise = vec2(east.sub(west), south.sub(north)).mul(bed).div(2 * tx).toVar(), steepness = dot(rise, rise).toVar();
    const laid = xz.add(rise.mul(own.x).mul(steepness.add(1).sqrt().sub(1).div(steepness.max(1e-4))).mul(step(1e-4, steepness))).toVar();
    // Where the ground bends, how far a ray runs changes from pixel to pixel, and run too far it smears the grains: the sharper the bend, the less it may slant.
    const bend = abs(east.add(west).add(south).add(north).sub(own.x.mul(4))).mul(bed).div(tx * tx), slant = max(select(open, 0.26, 0.34), bend.mul(select(open, 0.03, 0.1)).sqrt().min(1)).toVar();
    const hit = march(laid, vec3(toEye.x, toEye.z, drop), select(open, DEPTH * 0.2, DEPTH), select(e.greaterThan(-0.3).and(fine.lessThan(0.0035)), 22, 12) /* close up, a pellet is as wide as many pixels: a ray that skips over it would cut it into scales */, fade.mul(smoothstep(0.34, 0.12, abs(e)).mul(-0.45).add(1)), heightAt, slant).toVar();
    // Away from the border only one of the two tiles is read.
    const p = laid.add(hit.xy).toVar(), both = Fn(() => {
      const q = p.toVar(), o = [vec4(0.5), vec4(0.5), vec4(0.5), vec4(0.5)].map((v) => v.toVar());
      If(e.greaterThan(-0.4), () => { o[0].assign(soil.c(q)); o[2].assign(soil.m(q)); }); If(e.lessThan(0.4), () => {
        o[1].assign(sand.c(q.add(lie))); o[3].assign(sand.m(q.add(lie)));
        If(part.greaterThan(0.004).and(part.lessThan(0.996)), () => {
          const id = o[3].w.toVar(); If(mostly.greaterThan(0.5), () => { id.assign(sand.m(q.add(layerAt(lower))).w); });
          const below = step(part, id).toVar(), wrong = abs(below.sub(mostly.oneMinus())).greaterThan(0.5); // below: here a grain of the lower layer is seen
          If(wrong, () => { const w = q.add(layerAt(lower.add(below.oneMinus()))).toVar(); o[1].assign(sand.c(w)); o[3].assign(sand.m(w)); });
          o[3].z.mulAssign(below.mul(part).mul(-0.35).add(1)); // it lies in the shade of those around it
        });
      });
      return mat4(...o);
    })().toVar(), [s, n, sm, nm] = [0, 1, 2, 3].map((i) => both.element(i).toVar());
    const isSoil = soilThere(s.w, n.w).toVar();
    const big = cloud.sample(xz.mul(0.17)).toVar(), mid = cloud.sample(xz.mul(0.61).add(0.3)).toVar();
    // Clean stones come up one by one, so turned ground has no outline: it thins out grain by grain.
    const fresh = smoothstep(0.3, 0.95, stirred.mul(1.15).add(nm.w.sub(0.5).mul(0.45)).add(mid.z.sub(0.5).mul(0.5)).add(0.02)).mul(smoothstep(0, 0.12, stirred)).toVar();
    let cs = tone(s).mul(mix(0.6, 0.38, under)).mul(big.x.sub(0.5).mul(1.1).add(1)).mul(land.mul(-0.4).add(1)).mul(cavity(sm, 0.25));
    // Crumbled leaf and root matter fills the gaps between the pellets, most of it on land and in corners.
    cs = mix(cs, mix(color(0x231a12), color(0x4c3b28).mul(land.mul(-0.35).add(1)), mid.z).mul(SILT).mul(cavity(sm, 0.35)), smoothstep(0.45, 0.7, mid.y.add(s.w.sub(0.5).mul(-0.35))).mul(mix(0.35, 0.75, land)));
    // Close up every pellet stands by itself: dark down in the gaps, its flank turned further away than its crown. From afar this would only sparkle.
    const near = smoothstep(0.0045, 0.002, fine).toVar(), deep = smoothstep(0.12, 0.62, s.w).oneMinus().mul(near).toVar();
    cs = cs.mul(deep.mul(-0.72).add(1));
    const settle = smoothstep(0.5, 0.0, g.y).mul(0.5).add(smoothstep(0.47, 0.72, big.y).mul(0.55)).add(smoothstep(-0.45, 0.0, e).mul(0.45)).clamp(0, 1).toVar();
    // Mulm: brown flock between the stones, in the lee of rocks, in ripple troughs and along the soil line.
    const flock = smoothstep(0.42, 0.7, mid.z.mul(0.5).add(big.z.mul(0.2)).add(settle.mul(0.42)).add(g.w.mul(-0.1)).add(n.w.sub(0.55).mul(-0.5))).mul(settle.mul(0.75).add(0.12)).toVar();
    // Where single grains are too small to see, the next size up carries the picture: drifts of coarser stones, slightly darker and lighter.
    const next = tile(sandT, SAND * 4.6, 0.3), nc = next.c(xz).toVar(), nn2 = next.m(xz).toVar(), drift = smoothstep(0.35, 0.65, sorted.z.mul(0.5).add(mid.x.mul(0.5))).mul(0.6).add(0.4).mul(blur).mul(isSoil.oneMinus()).toVar();
    const coarse = mix(1, dot(tone(nc), vec3(0.3, 0.6, 0.1)).div(0.37).mul(nn2.z.mul(0.5).add(0.6)).clamp(0.45, 1.5), drift.mul(0.5)).mul(mix(1, big.z.sub(0.5).mul(0.9).add(mid.y.sub(0.5).mul(0.7)).add(1), blur)).toVar();
    const tint = mix(vec3(0.86, 0.8, 0.72), vec3(1.08, 1.07, 1.05), smoothstep(0.3, 0.7, mid.x.mul(0.6).add(big.y.mul(0.4))));
    const cn = mix(mix(tone(n), sandMean, blur.mul(0.65)).mul(0.44).mul(tint).mul(coarse).mul(g.w.mul(layout0.ripples ? 0.24 : 0.1).add(1)), mix(color(0x3d2f1e), color(0x75603f), mid.z).mul(SILT), flock.mul(0.75).mul(fresh.oneMinus())).mul(mix(vec3(1), vec3(1.3, 1.32, 1.36), fresh)).mul(mix(cavity(nm, 0.24), 0.78, blur.mul(0.6)));
    const c = mix(cn, cs.mul(fresh.mul(-0.25).add(1)), isSoil).mul(nook), nx = mix(nm.xy.sub(0.5), sm.xy.sub(0.5).mul(near.mul(0.6).add(1)), isSoil).mul(2).mul(blur.mul(isSoil.oneMinus()).mul(-0.6).add(1)).add(nn2.xy.sub(0.5).mul(drift).mul(0.9)).toVar();
    const contact = smoothstep(-0.05, 0.4, g.y).mul(0.5).add(0.5);
    const ao = mix(mix(nm.z, 0.85, blur.mul(0.6)), sm.z.mul(deep.mul(-0.5).add(1)), isSoil).mul(contact).mul(nook), gloss = nm.w.mul(0.24).add(0.34).add(flock.mul(0.4)).add(blur.mul(0.04)); // a wet film over every stone
    const own2 = groundSkin?.(xz); // a world of its own may shade and light its ground
    const m = tankMaterial({ name: 'ground', solid: true, position: positionLocal.add(vec3(0, digAt(positionLocal.xz).mul(g.z.oneMinus()), 0)), color: layout0.mud ? mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.4).mul(vec3(0.8, 0.84, 0.8)) : own2 ? c.mul(own2.shade) : c, /* mud is grey, only its skin has some brown */ normal: normalize(N.mul(dot(nx, nx).oneMinus().max(0.05).sqrt()).add(vec3(nx.x, 0, nx.y)).add(lean)), ao, roughness: mix(gloss, float(0.92), isSoil), specular: mix(mix(float(0.5), 0.3, under), 0.12, isSoil) });
    m.castShadowPositionNode = positionLocal.add(vec3(0, digAt(positionLocal.xz).sub(0.03).mul(g.z.oneMinus()), 0)); // a little lower: the coarse mesh that casts must not shade the fine one
    return m;
  })();

  // ---- section against the glass: aS = (u along the pane, height above floor, bed height, path edge), normal gives the pane ----
  const section = (() => {
    const g = attribute('aS', 'vec4'), N = normalize(normalWorldGeometry), P2 = g.xy;
    const across = vec3(abs(N.z), 0, abs(N.x));
    const dx = dFdx(P2).toVar(), dy = dFdy(P2).toVar(), px = max(length(dx), length(dy)).toVar();
    const fade = smoothstep(0.015, 0.006, px).mul(path.mirrorOn.oneMinus()).toVar();
    const tile = reader(dx, dy), soil = tile(soilT, SOIL), powder = tile(soilT, SOIL * 0.42, 0.2), pum = tile(sandT, GRAVEL);
    // The same stones as on top, sorted by the same rule, so that a patch runs on over the rim in one size.
    const lie = P.xz.toVar(), sorted = cloud.sample(lie.mul(0.37).add(0.7)).toVar(), sort = sorted.x.add(sorted.z.sub(0.5).mul(0.16)).add(cloud.sample(lie.mul(1.9)).z.sub(0.5).mul(0.08)).add(smoothstep(-0.6, -0.1, g.w).mul(0.06));
    const sand = tile(sandT, select(sort.lessThan(0.46), 0.6, select(sort.greaterThan(0.585), CLEAN ? 0.8 : 1.5, CLEAN ? 0.7 : 1)).mul(SAND).toVar()), next = tile(sandT, SAND * 4.6, 0.3);
    const over = (a, x) => smoothstep(px.negate().sub(0.004), px.add(0.004), x.sub(a)); // a step as wide as a pixel
    const w = cloud.sample(vec2(P2.x.mul(0.07), 0.4)).toVar(), w2 = cloud.sample(vec2(P2.x.mul(0.24), 0.83)).toVar(), below = g.z.sub(P2.y);
    const hP = min(smoothstep(0.5, 0.66, w.y.mul(0.65).add(w2.x.mul(0.35))).mul(0.3).sub(0.05), g.z.mul(0.5)).toVar(); // pumice: buried, showing in a few pockets
    const hC = smoothstep(0.32, 0.68, w.x.mul(0.6).add(w2.y.mul(0.4))).mul(0.3).add(0.05); // powder cap thickness
    const hN = smoothstep(0.12, -0.7, g.w.add(w2.x.sub(0.5).mul(1.1))).mul(smoothstep(0.3, 0.7, w2.y).mul(0.2).add(0.07)).toVar(); // sand: a long lens under the path, thin in places
    // It trickles down between the pellets: fingers, and below them single grains, ever fewer.
    const vein = cloud.sample(vec2(P2.x.mul(0.8).add(w2.x.mul(0.5)), P2.y.mul(0.45))).toVar(), ragS = hN.add(cloud.sample(P2.mul(1.3).add(0.6)).y.sub(0.5).mul(0.13)).add(smoothstep(0.42, 0.8, vein.z).mul(0.12)).mul(smoothstep(0.015, 0.08, hN)).toVar();
    const seam = g.w.add(cloud.sample(P2.mul(0.45)).y.sub(0.5).mul(1.3)).add(cloud.sample(P2.mul(1.3).add(0.3)).x.sub(0.5).mul(0.7)).toVar(); // where sand and soil interfinger
    const mixed = smoothstep(0.85, 0.1, abs(seam)).toVar();
    const weigh = (p) => {
      const id = soil.c(p).w.sub(0.55).toVar(), peb = pum.c(p).w.toVar(), one = pum.m(p).w; // one: the number of the stone, the same all over it
      if (layout0.mud) return vec3(0, 0, 1);
      if (layout0.sand) return vec3(0, 1, 0); // sand all the way down
      // Gravel comes in rounded stones, never in chips: the layer thins out to the caps of its highest stones, and the strays above it are
      // single ones that lie clear of their neighbours.
      const cap = smoothstep(0, 0.05, peb.sub(smoothstep(-0.16, 0.16, p.y.sub(hP)).mul(0.95)).sub(0.02)), stray = step(one, mixed.mul(0.42)).mul(smoothstep(0.6, 0.65, peb));
      const wp = max(cap, stray).toVar(), sunk = below.sub(ragS).max(0), wn = max(max(over(below.sub(p.y.sub(P2.y)).add(id.mul(0.24)), ragS), step(sand.m(p).w, exp(sunk.mul(-10)).mul(0.8).sub(0.03))).mul(step(0.02, hN)), 0), wc = over(below.add(id.mul(0.1)), hC);
      return vec3(wp, wn.mul(wp.oneMinus()), wc.mul(wn.oneMinus()).mul(wp.oneMinus()));
    };
    const pick = (k, p, m) => layered({ pum, sand, powder, soil }, k, p, m);
    const m0 = weigh(P2).toVar();
    const hit = march(P2, vec3(dot(toEye, across), toEye.y, dot(toEye, N).max(0)), mix(DEPTH, 0.013, m0.y).mul(m0.x.mul(-0.75).add(1)), 8, fade, (p) => pick('c', p, m0).w).toVar();
    const p = P2.add(hit.xy).toVar(), t = pick('c', p, m0).toVar(), tm = pick('m', p, m0).toVar();
    const blur = blurred(px).toVar();
    const under_path = smoothstep(0.03, 0.12, hN).toVar(), nc = next.c(P2).toVar(), nm = next.m(P2).toVar(), clump = cloud.sample(P2.mul(vec2(0.9, 1.7))).toVar();
    // Coarser and darker stones lie mixed in, singly and in short streaks.
    const odd = smoothstep(0.52, 0.66, clump.x.add(nm.w.sub(0.5).mul(0.5))).mul(m0.y).toVar();
    let c = mix(tone(t), sandMean, blur.mul(m0.y).mul(0.6)).mul(mix(mix(mix(vec3(0.62, 0.65, 0.68), vec3(0.52, 0.56, 0.6), m0.z), vec3(0.5, 0.485, 0.45), m0.y), vec3(0.5, 0.52, 0.55), m0.x)).mul(mix(cavity(tm, 0.18), cavity(tm, 0.45), m0.y));
    c = mix(c, tone(nc).mul(vec3(0.34, 0.31, 0.28)).mul(nm.z.mul(0.7).add(0.3)), odd.mul(CLEAN ? 0.12 : 0.8)).mul(mix(1, clump.y.sub(0.5).mul(1.1).add(clump.z.sub(0.5).mul(0.6)).mul(CLEAN ? 0.25 : 1).add(1), m0.y));
    // Damp and darker towards the soil, and what has washed out of it has browned the lowest grains.
    const deep = smoothstep(0.35, 1.05, below.div(ragS.max(0.05)).add(clump.x.sub(0.5).mul(0.9))).mul(m0.y).toVar();
    if (!CLEAN) c = mix(c, c.mul(vec3(0.42, 0.37, 0.32)), deep.mul(0.85));
    // Fine sand has washed into the soil below and thins out downwards, so no pellet stands as a dark hole beside a pale stone.
    c = mix(c, sandMean.mul(vec3(0.2, 0.175, 0.15)).mul(cavity(tm, 0.4)), exp(below.sub(ragS).max(0).mul(-7)).mul(under_path).mul(m0.y.oneMinus()).mul(0.6));
    // Fines sift down into the drainage layer; a little algae greens the lit top edge.
    c = mix(c, color(0x2b2018), smoothstep(0.62, 0.35, t.w).mul(m0.x).mul(0.7));
    c = mix(c, color(0x3d4a1c), smoothstep(0.2, 0.0, below).mul(smoothstep(0.45, 0.65, w.y)).mul(m0.y.mul(-0.33).add(0.35)).mul(under));
    c = c.mul(cloud.sample(P2.mul(vec2(0.23, 0.6))).x.sub(0.5).mul(0.8).add(1));
    // Light sinks a finger deep into pale sand, less into soil.
    if (layout0.sand && layout0.litter > 20) { // A whole bed of sand lies in the shade of what grows and falls on it: little light sinks in, and old leaves lie buried in dark, broken seams.
      c = c.mul(exp(below.max(0).mul(-9)).mul(0.7).add(0.75));
      const lay = cloud.sample(vec2(P2.x.mul(0.21), P2.y.mul(1.9).add(w.x.mul(0.9)))).toVar(), bits = cloud.sample(P2.mul(vec2(1.7, 5.5))).toVar();
      const mould = smoothstep(0.5, 0.62, lay.y.mul(0.6).add(bits.x.mul(0.4))).mul(smoothstep(0.02, 0.1, below)).mul(Math.min(1, (layout0.litter ?? 0) / 60));
      c = mix(c, c.mul(vec3(0.3, 0.22, 0.16)), mould.mul(0.85));
    } else c = c.mul(exp(below.max(0).mul(-7)).mul(mix(float(0.7), 0.35, m0.y)).add(1));
    c = c.mul(m0.y.oneMinus().mul(under_path).mul(vec3(0.9, 0.75, 0.6)).add(1)); // under the path the pellets are dusted with sand
    // Algae and dirt creep along the glass, in patches, most of it just under the rim and where it stays damp.
    c = mix(c, FILM.mul(clump.z.mul(0.9).add(0.35)), smoothstep(0.55, 0.72, w.y.mul(0.35).add(clump.y.mul(0.4)).add(exp(abs(below.sub(0.05)).mul(-9)).mul(0.2)).add(deep.mul(0.12))).mul(m0.x.oneMinus()).mul(layout0.sand ? 0.08 : 0.6)); // nothing feeds algae in clean, open sand
    // Faint settling bands, and a few pale roots that found the glass and followed it.
    const band = cloud.sample(vec2(P2.x.mul(0.045), P2.y.mul(0.62).add(w.x.mul(0.12)))).toVar();
    c = c.mul(mix(vec3(0.74, 0.72, 0.7), vec3(1.2, 1.12, 1.0), smoothstep(0.34, 0.66, band.x)));
    const rt = cloud.sample(P2.mul(vec2(0.52, 0.2)).add(0.17)).toVar(), rt2 = cloud.sample(P2.mul(vec2(0.95, 0.42)).add(0.61)).toVar();
    const thread = (v, wd) => smoothstep(wd, wd * 0.35, abs(v.sub(0.5)));
    const root = max(thread(rt.x, 0.0065), thread(rt2.x, 0.0055).mul(0.8)).mul(smoothstep(0.52, 0.6, cloud.sample(P2.mul(vec2(0.21, 0.13))).y)).mul(m0.y.oneMinus()).mul(m0.x.mul(-0.7).add(1));
    c = mix(c, color(0xa08c68).mul(0.62), root.mul(0.8));
    if (layout0.mud) { // one body of fine mud: a brown skin where air and water reach it, blue-grey below, with dark rotten seams and old roots
      const skin = smoothstep(0.62, 0.12, below.add(w2.x.sub(0.5).mul(0.5)).add(vein.z.sub(0.5).mul(0.35))), rot = smoothstep(0.52, 0.68, cloud.sample(vec2(P2.x.mul(0.16), P2.y.mul(1.1).add(w.x))).y);
      const body = mix(mix(color(0x2f2b26), color(0x3d3931), w2.y), color(0x463c2e), skin).mul(rot.mul(skin.oneMinus()).mul(-0.45).add(1)).mul(t.w.mul(0.35).add(0.75));
      c = mix(body, color(0x3a2618), root.mul(0.8));
    }
    if (layout0.paneTint) c = c.mul(mix(vec3(0.75, 0.8, 0.95), vec3(...layout0.paneTint), smoothstep(4, 15, dot(U.keyColor, vec3(0.3, 0.6, 0.1))))); // the bed behind the glass in the tone of the ground on top of it, where the lamps do not reach the pane
    const nn = tm.xy.sub(0.5).mul(CLEAN ? 0.9 : 2).mul(root.mul(-0.7).add(1));
    // What lies against the glass is lit by the lamps too, only not directly: from the bright sand above it, the water around it and through
    // the pale grains themselves. So it carries their colour, and the neutral light of the room steps back behind it.
    // Only the amount is read from the volume: its colour is that of the green all around, not of the sand the light comes through.
    const lamp = U.keyColor.mul(vec3(1, 0.96, 0.9)).mul(dot(sampleLampBounce(vec3(P.x, g.z.add(0.3), P.z.sub(N.z.mul(0.5)).sub(N.x.mul(0.5)))), vec3(0.3, 0.4, 0.3)));
    // In the evening the sand behind lies in long shadows, so the face steps back a little too.
    const even = max(smoothstep(1, 11, dot(U.keyColor, vec3(0.3, 0.6, 0.1))).mul(0.45).add(0.55), U.moon.mul(1.5)).toVar();
    const lit = lamp.mul(layout0.sand && layout0.litter > 20 ? 0.3 : 1).mul(U.gi).mul(face.glow).mul(CLEAN ? 0.8 : m0.y.mul(0.88).add(0.12)).mul(mix(exp(below.max(0).mul(-2.2)), 1, U.moon.mul(0.4).add(0.2))).mul(even), rim = exp(below.max(0).mul(-14)).mul(m0.y).mul(layout0.sand ? 0.35 : 1).toVar();
    return tankMaterial({ name: 'section', solid: true, emissive: c.mul(lit).mul(tm.z.mul(0.7).add(0.3)), mask: P2.y.sub(g.z).lessThan(sand.c(P2).w.sub(0.62).max(-0.2).mul(groundSkin ? select(dot(normalWorldGeometry, cameraPosition.sub(positionWorld)).greaterThan(0), 0.09, -0.02) : 0.09)) /* the top row stands up grain by grain */, color: c, normal: normalize(N.add(across.mul(nn.x)).add(vec3(0, nn.y.add(rim.mul(2.2)), 0))), ao: tm.z.mul(mix(face.room.add(U.moon.mul(0.35)), 1, rim)), roughness: mix(float(0.92), 0.6, deep), specular: mix(float(0.1), 0.35, deep) });
  })();

  // ---- the bank behind the rear and left panes: aS = (u along the pane, height, top of the ground, depth behind the glass) ----
  const bank = (() => {
    const g = attribute('aS', 'vec4'), N = normalize(normalWorldGeometry), P2 = g.xy, left = step(70, g.x);
    const right = step(94, g.x), U = vec3(left.sub(1), 0, left), face = vec3(right.mul(2).sub(left), 0, left.sub(1)); // u: 40 - x behind, 80 + z left, 100 + z right
    const dx = dFdx(P2).toVar(), dy = dFdy(P2).toVar(), px = max(length(dx), length(dy)).toVar(), fade = smoothstep(0.015, 0.006, px).mul(smoothstep(0.7, 0.92, dot(N, face))).mul(path.mirrorOn.oneMinus()).toVar(); // no parallax on slopes, where it would smear
    const tile = reader(dx, dy), soil = tile(soilT, SOIL), powder = tile(soilT, SOIL * 0.42, 0.2), sand = tile(sandT, SAND), pum = tile(sandT, GRAVEL);
    const over = (a, x) => smoothstep(px.negate().sub(0.004), px.add(0.004), x.sub(a));
    const w = cloud.sample(P2.mul(vec2(0.07, 0.05)).add(0.4)).toVar(), w2 = cloud.sample(P2.mul(vec2(0.21, 0.3)).add(0.13)).toVar(), w3 = cloud.sample(P2.mul(vec2(0.75, 0.9))).toVar();
    // s runs across the beds, which dip like the stone does; the drainage and its sand were laid level.
    const s = P.y.add(P.x.add(7.5).mul(0.2126)).add(w.x.sub(0.5).mul(1.3)).add(w2.x.sub(0.5).mul(0.55)).toVar(), below = g.z.sub(P.y);
    const hG = w.y.mul(0.9).add(w2.x.mul(0.35)).add(0.2).mul(smoothstep(4.45, 2.6, P.z)).min(g.z.mul(0.55)).sub(0.02).toVar(), hS = hG.add(w.x.mul(0.7)).add(0.02).toVar();
    const lens = (lo, hi, a, keep) => smoothstep(a, a.negate(), abs(s.sub((lo + hi) / 2)).sub(keep.mul((hi - lo) / 2)));
    const weigh = (p) => {
      const id = soil.c(p).w.sub(0.55).mul(0.14).toVar(), e = float(0.03), y = P.y.add(id), j = id.mul(0.8);
      const lay = (lo, hi, keep) => lens(lo, hi, e, keep.add(j.mul(3)));
      const grav = max(over(y, hG), lay(5.5, 6.15, smoothstep(0.42, 0.6, w2.y))).toVar();
      const sandy = max(over(y, hS), max(lay(4.15, 4.8, smoothstep(0.34, 0.5, w2.z)), max(lay(7.1, 7.4, smoothstep(0.4, 0.55, w2.y)), lay(2.05, 2.2, float(1))))).mul(grav.oneMinus()).toVar();
      const clay = lay(2.45, 3.2, smoothstep(0.25, 0.4, w.z)).mul(sandy.oneMinus()).mul(grav.oneMinus());
      return vec3(grav, sandy, clay);
    };
    const m0 = weigh(P2).toVar(), humus = smoothstep(0.95, 0.25, below.add(w2.x.sub(0.5).mul(0.9))).mul(m0.x.add(m0.y).oneMinus()).toVar();
    const mb = vec3(m0.xy, max(m0.z, humus)).toVar(), pick = (k, p) => layered({ pum, sand, powder, soil }, k, p, mb);
    const hit = march(P2, vec3(dot(toEye, U), toEye.y, dot(toEye, face).max(0)), mix(DEPTH, 0.013, m0.y).mul(m0.x.add(1)), 8, fade, (p) => pick('c', p).w).toVar();
    const p = P2.add(hit.xy).toVar(), t = pick('c', p).toVar(), tm = pick('m', p).toVar(), own = tone(t).toVar(), lum = dot(own, vec3(0.3, 0.6, 0.1)).toVar();
    let c = own.mul(vec3(0.9, 1.03, 1.17)).mul(mix(0.6, 1.35, smoothstep(0.35, 0.65, w2.z.mul(0.4).add(w.y.mul(0.6)))));
    c = mix(c, mix(color(0x64503e), color(0x9e8768), smoothstep(0.01, 0.05, lum).mul(0.5).add(w3.x.mul(0.5))).mul(0.62), m0.z);
    c = mix(c, mix(color(0x18110b), color(0x46331f), w3.y).mul(0.9), humus.mul(0.85));
    c = mix(c, own.mul(0.5).mul(mix(vec3(1.0, 0.82, 0.6), vec3(1.05, 1.02, 0.96), smoothstep(0.35, 0.6, w2.x))), m0.y);
    c = mix(c, own.mul(vec3(0.62, 0.66, 0.7)).mul(w3.y.mul(0.8).add(0.4)), m0.x);
    c = c.mul(cavity(tm, 0.18)).mul(w3.x.sub(0.5).mul(0.7).add(1)).mul(1.3);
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
    const nn = tm.xy.sub(0.5).mul(2).mul(root.mul(-0.7).add(1));
    // The soil heaped against the glass is there for whoever looks in from that side. From within, it would stand behind the bed as a dark rim.
    const outside = dot(normalWorldGeometry, cameraPosition.sub(positionWorld)).greaterThan(0);
    return tankMaterial({ name: 'bank', solid: true, mask: outside.or(P.y.lessThan(attribute('aBed', 'float'))), color: c, normal: normalize(N.add(U.mul(nn.x)).add(vec3(0, nn.y, 0))), ao: tm.z, roughness: mix(float(0.92), 0.6, m0.x), specular: mix(float(0.15), 0.45, max(m0.x, m0.y)) });
  })();

  const sd = attribute('iSeed', 'vec4');
  const on = P.xy.add(P.zz.mul(vec2(0.8, -0.6))), mott = cloud.sample(on.mul(3.1).add(sd.xw)).toVar(), speck = cloud.sample(on.mul(13).add(sd.yz)).toVar(), foot = smoothstep(-0.3, 0.4, positionGeometry.y); // dark where it sits in its neighbours
  // Loose stones: iHome is where one was laid (x, z) and how the resting ground slopes there. Rolled aside it follows that slope, and it leans with the live one.
  const home = attribute('iHome', 'vec4'), moved = dug(home.xy).level(0).zw.toVar(), here = home.xy.add(moved), own = dug(here).level(0).toVar(), tw = 0.09;
  const tip = varying(vec2(own.x.sub(digAt(here.add(vec2(tw, 0)))), own.x.sub(digAt(here.add(vec2(0, tw))))).div(tw));
  const carried = vec3(moved.x, digAt(positionLocal.xz.add(moved)).add(dot(home.zw, moved)).sub(own.y.mul(0.006)), moved.y);
  const blurG = blurred(max(length(dFdx(P)), length(dFdy(P)))).toVar(), footG = mix(foot, float(0.8), blurG.mul(0.7));
  const grain = tankMaterial({ // iSeed: x id, y 0 soil / 1 stone, z shade
    name: 'grain', solid: true, position: positionLocal.add(carried), roughness: mix(float(0.92), sd.w.mul(0.3).add(0.42), sd.y), specular: mix(float(0.12), mix(float(0.5), 0.3, under), sd.y),
    color: mix(soilColor(sd.x).mul(mix(0.6, 0.38, under)), mix(sandColor(sd.x.mul(0.9).add(0.08)), sandMean, blurG.mul(0.6).add(0.22)).mul(0.44), step(0.5, sd.y)).mul(sd.z.mul(0.3).add(0.85)).mul(mott.y.sub(0.5).mul(1.1).add(1)).mul(smoothstep(0.3, 0.6, speck.z).mul(0.3).add(0.83)).mul(footG.mul(0.55).add(0.45)),
    ao: footG.mul(0.6).add(0.4), normal: normalize(mix(normalWorldGeometry, vec3(0, 1, 0), blurG.mul(0.35).add(0.35)).add(vec3(tip.x, 0, tip.y)).add(vec3(mott.x.sub(0.5), 0, mott.z.sub(0.5)).mul(0.5)).add(vec3(speck.z.sub(0.5), 0, speck.y.sub(0.5)).mul(0.5))),
  });
  const luv = varying(uv()), vein = smoothstep(0.035, 0.0, abs(luv.y.sub(0.5))).add(smoothstep(0.05, 0.0, abs(fract(luv.x.mul(7).sub(abs(luv.y.sub(0.5)).mul(4))).sub(0.5))).mul(0.5));
  const leafC = mix(mix(color(0x2f1e12), color(0x5e3c20), sd.x), color(0x74653a), smoothstep(0.8, 0.95, sd.y)).mul(cloud.sample(luv.add(sd.xy)).y.mul(1.2).add(0.3)).mul(vein.mul(0.35).add(0.85)).mul(mix(1.0, 0.62, under));
  const edge = abs(luv.y.sub(0.5)).mul(2).sub(sin(luv.x.mul(Math.PI)).pow(0.7).mul(luv.x.mul(-0.35).add(1.1)));
  const leaf = tankMaterial({ name: 'litter', position: positionLocal.add(vec3(0, digAt(positionLocal.xz), 0)), color: leafC, roughness: float(0.75), specular: float(0.2), translucency: leafC.mul(0.35), mask: edge.add(cloud.sample(luv.mul(0.6).add(sd.zw)).z.sub(0.5).mul(0.35)).lessThan(0).and(cloud.sample(luv.mul(0.35).add(sd.yz)).z.lessThan(sd.w.mul(0.25).add(0.6))) });
  return { face, ground, section, bank, grain, leaf, soilT, sandT, tone };
}

export function buildSubstrate(world) {
  // The live ground: x height offset, y freshly turned, zw how far loose stones were rolled (half floats), u = (x + 12) / 24, v = (z + 4.5) / 9. sand.js moves it, this shows it.
  const data = new Uint16Array(SIZE[0] * SIZE[1] * 4), map = new DataTexture(data, ...SIZE, RGBAFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
  const digMap = texture(map), dug = (p) => digMap.sample(p.add(vec2(HALF.x, HALF.z)).div(vec2(HALF.x * 2, HALF.z * 2)));
  world.digAt = (p) => dug(p).level(0).x; // for whatever lies loose on the bed
  // Digging fish and the hand that planted it leave the bed uneven along the front glass: 1 to 4 cm, gone 5 cm further in.
  const heave = (x, z) => { const k = sstep(3.95, 4.4, z); return k && k * (0.55 * (noise3(x * 0.62, 1, 7) - 0.42) + 0.2 * (noise3(x * 2.1, 4, 7) - 0.5)) * (world.ground.pathEdge(x, 4.45) < -0.3 ? 0.55 : 1); };
  const frontBed = (x, z) => Math.max(0.16, world.ground.bed(x, z) + heave(x, z));
  const { ground: G, layout } = world, M = materials(world.renderer, dug, world.groundSkin), r = rng(layout.seed * 17 + 9);
  const X = HALF.x - 0.012, Z = HALF.z - 0.012;
  // Faint current ripples on open sand: uneven crests that fork and die out, about 5 cm apart.
  const [RIPPLES, RISE] = layout.ripples ?? [1, 0.014]; // how much closer than usual the crests lie, and how high they stand
  const ripple = (x, z) => {
    const e = -G.pathEdge(x, z); if (e < 0.15) return 0;
    if (layout.ripples) { // open lake floor: a swell from the front right has combed it into fine, sharp crests that run on for a hand or two, bend around the stones and fork
      const p = (z * 7.8 + x * 5.2) * RIPPLES + 9 * noise3(x * 0.42, 3, z * 0.5) + 2.6 * noise3(x * 1.3, 8, z * 1.6), s = Math.sin(p);
      return ((1 - Math.abs(Math.sin(p / 2 + 0.4))) * 1.5 - 0.55 + 0.25 * s) * sstep(0.15, 0.8, e) * (0.3 + 0.9 * sstep(0.3, 0.62, noise3(x * 0.5, 5, z * 0.7)));
    }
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
      if (!land) { const rp = ripple(x, z); aG[i * 4 + 3] = rp; pos[i * 3 + 1] += rp * RISE; }
    }
    for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) { const a = j * (nx + 1) + k, b = a + 1, c = a + nx + 1, d = c + 1; if (ok[a] && ok[b] && ok[c] && ok[d]) idx.push(a, c, b, b, c, d); }
    const g = new BufferGeometry(), ix = Uint32Array.from(idx);
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(vertexNormals(pos, ix), 3)); g.setAttribute('aG', new BufferAttribute(aG, 4)); g.setIndex(new BufferAttribute(ix, 1));
    return g;
  };
  const NX = 300, NZ = layout.ripples ? 228 : 114, inland = [], floor = grid(-X, X, -Z, Z, NX, NZ, frontBed, (x, z) => { const e = G.landEdge(x, z); inland.push(e); return e < 0.6; }, false);
  { // From afar every second vertex: a mesh thinned for the resting shape would not show a pit.
    const at = (i, j) => j * (NX + 1) + i, sh = [];
    for (let j = 0; j < NZ; j += 2) for (let i = 0; i < NX; i += 2) { const a = at(i, j), b = at(i + 2, j), c = at(i, j + 2), d = at(i + 2, j + 2); if (Math.max(inland[a], inland[b], inland[c], inland[d], inland[at(i + 1, j + 1)]) < 0.6) sh.push(a, c, b, b, c, d); }
    floor.userData.short = Uint32Array.from(sh);
    const P = floor.attributes.position.array, A = floor.attributes.aG.array;
    const look = (x, z) => { // the resting ground, read back from the mesh
      const u = Math.max(0, Math.min(NX - 1e-3, ((x + X) / (2 * X)) * NX)), v = Math.max(0, Math.min(NZ - 1e-3, ((z + Z) / (2 * Z)) * NZ)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      const f = (get) => (get(k[0]) * (1 - a) + get(k[1]) * a) * (1 - b) + (get(k[2]) * (1 - a) + get(k[3]) * a) * b;
      const land = f((q) => inland[q]); return { y: land > 0.5 ? 1 : f((q) => P[q * 3 + 1]), edge: f((q) => A[q * 4]), gap: f((q) => A[q * 4 + 1]), land };
    };
    const live = createSand(look, true), rest = G.bed; let since = 1;
    world.sand = Object.assign(live, { texture: map, data, face: M.face });
    G.restingBed = rest; G.bed = (x, z) => rest(x, z) + live.offset(x, z);
    world.onUpdate((dt) => {
      live.step(Math.min(dt, 0.05)); since += dt;
      if (since >= (live.urgent ? 0.03 : 1) && live.flush((c, h, f, x, z) => { const i = c * 4; data[i] = DataUtils.toHalfFloat(h); data[i + 1] = DataUtils.toHalfFloat(f); data[i + 2] = DataUtils.toHalfFloat(x); data[i + 3] = DataUtils.toHalfFloat(z); })) { map.needsUpdate = true; since = 0; }
    });
  }
  { // What the feet of stone and wood stand in: x distance to the sand, y height of the resting ground.
    const [W, H] = SIZE, near = new Uint16Array(W * H * 2);
    for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i += 2) {
      const x = ((k + 0.5) / W - 0.5) * HALF.x * 2, z = ((j + 0.5) / H - 0.5) * HALF.z * 2, land = G.landEdge(x, z) > 0;
      near[i] = DataUtils.toHalfFloat(land ? 3 : Math.max(-3, Math.min(3, G.pathEdge(x, z)))); near[i + 1] = DataUtils.toHalfFloat(land ? landTop(x, z) : frontBed(x, z));
    }
    const t = new DataTexture(near, W, H, RGFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
    const foot = texture(t), P = positionWorld;
    /** Ground that climbs a foot: its own grains lodged in the hollows, and moss where it is soil. c colour of the bare surface, P place, q the same in the plane of the
     *  surface, h relief 0..1, n slow noise 0..1, fuzz fine noise, up normal y, keep share. Returns the colour, and in w how much is covered. */
    const climb = (spare) => Fn(([c, P, q, h, n, fuzz, up, keep, g]) => {
      const dx = dFdx(q).toVar(), dy = dFdy(q).toVar(), hh = h.toVar(), nn = n.toVar(), fz = fuzz.toVar(), u = up.toVar(), k = keep.toVar(), out = vec4(c, 0).toVar();
      const y = P.y.sub(g.y).toVar();
      If(y.lessThan(0.8), () => {
        const soily = smoothstep(-0.15, 0.2, g.x.add(nn.sub(0.5).mul(0.6))).toVar();
        const lodged = smoothstep(0.16, -0.03, y.add(hh.mul(0.16)).add(nn.sub(0.5).mul(0.4))).mul(0.8).mul(k).toVar();
        const s = M.soilT.c.sample(q.div(SOIL)).grad(dx.div(SOIL), dy.div(SOIL)), T = SOIL * 0.36, d = spare ? mix(color(0x6b5a42), color(0xcbbb9c), smoothstep(0.35, 0.95, M.soilT.c.sample(q.div(T)).grad(dx.div(T), dy.div(T)).w)) : M.tone(M.sandT.c.sample(q.div(SAND)).grad(dx.div(SAND), dy.div(SAND)));
        const moss = smoothstep(0.5, 0.0, y.add(nn.sub(0.5).mul(1.1)).add(hh.sub(0.5).mul(0.25))).mul(soily.mul(0.85).add(0.15)).mul(smoothstep(-0.6, 0.3, u)).mul(0.75).mul(k).toVar();
        out.assign(vec4(mix(mix(out.xyz, mix(d.mul(vec3(0.42, 0.4, 0.38)), M.tone(s).mul(0.6), soily), lodged), mix(color(0x26300f), color(0x5f7a2a), smoothstep(0.3, 0.8, fz)), moss), max(lodged, moss)));
      });
      return out;
    });
    /** Displacement of a vertex p of whatever lies loose: it rides on the live ground, and with rolls = 1 goes where a stone laid at `home` was pushed.
     *  With sits = 1 it is a stone too heavy to roll: it tilts and sinks as a whole with the ground around it. */
    world.carry = Fn(([p, home, rides, rolls, sits]) => {
      const at = (q) => q.add(vec2(HALF.x, HALF.z)).div(vec2(HALF.x * 2, HALF.z * 2)), out = vec3(0).toVar();
      If(sits.greaterThan(0.5), () => {
        const a = 0.13, y = (x, z) => dug(home.add(vec2(x, z))).level(0).x, [e, w, s, n] = [y(a, 0), y(-a, 0), y(0, a), y(0, -a)].map((v) => v.toVar());
        const g = vec2(e.sub(w), s.sub(n)).div(2 * a).clamp(-0.55, 0.55).toVar(), d = p.xz.sub(home), up = p.y.sub(foot.sample(at(home)).level(0).y);
        out.assign(vec3(g.x.mul(up).negate(), e.add(w).add(s).add(n).mul(0.25).add(dot(g, d)), g.y.mul(up).negate()));
      }).ElseIf(rides.greaterThan(0.5), () => {
        const m = dug(home).level(0).zw.mul(rolls).toVar(), down = foot.sample(at(home.add(m))).level(0).y.sub(foot.sample(at(home)).level(0).y);
        out.assign(vec3(m.x, dug(p.xz.add(m)).level(0).x.add(down.mul(rolls)), m.y));
      });
      return out;
    });
    // Ground is looked up per vertex: the fragment stage of stone and wood has no sampler to spare (16 at most).
    const feet = (spare) => { const f = climb(spare); return (...a) => { const g = foot.sample(P.xz.add(vec2(HALF.x, HALF.z)).div(vec2(HALF.x * 2, HALF.z * 2))).level(0); return f(...a, varying(vec2(g.x, g.y.add(world.digAt(P.xz))))); }; };
    world.feet = feet(false); world.feet.spare = feet(true); // spare: without the sand tile, for a surface short of samplers
  }
  const early = (mesh) => { mesh.renderOrder = -1; return mesh; }; // before the plants, after stone and wood
  world.place(early(new Mesh(floor, M.ground)), layout.shore ? 'both' : 'wet');
  if (!layout.openFloor) world.place(early(new Mesh(grid(-X, -3.3, -Z, 1.0, 120, 76, landTop, (x, z) => G.landEdge(x, z) > -0.3 && !(z < -3.7 && x > -4.1) && !(x < -11.3 && z > 0.45), true), M.ground)), 'both');

  // Cross-section: strips from the floor to the surface on all four panes, plus the hidden face under the terrace edge.
  const parts = { pos: [], nrm: [], aS: [], idx: [] };
  const strip = (n, at, normal, top, rows) => {
    const base = parts.pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const [x, z, u] = at(i / n), h = Math.max(0.05, top(x, z)), e = G.landEdge(x, z) > 0 ? 3 : G.pathEdge(x, z);
      for (let k = 0; k <= rows; k++) { const y = ((h + 0.035) * k) / rows; parts.pos.push(x, y, z); // a little higher than the ground: the mask cuts it along the grains
        parts.nrm.push(...normal); parts.aS.push(u, y, h, e); }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) { const a = base + i * (rows + 1) + k, b = a + rows + 1; parts.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const top = (x, z) => (G.landEdge(x, z) > -0.02 ? landTop(x, z) : frontBed(x, z)) + 0.012 + noise3(x * 14, 2, z * 14) * 0.02 + Math.max(0, noise3(x * 3.1, 5, 1) - 0.45) * 0.09 + Math.max(0, noise3(x * 9, 8, 3) - 0.5) * 0.06; // heaped unevenly against the glass
  strip(520, (t) => [-X + 2 * X * t, Z, -X + 2 * X * t], [0, 0, 1], top, 5);
  const bedTop = (x, z) => frontBed(x, z) + 0.012 + noise3(x * 14, 2, z * 14) * 0.02;
  { // The bank's own face, set back from the glass by the hollows.
    const hollow = createHollow(layout, landTop), pos = [], aS = [], bed = [], idx = [], rows = 96;
    const runs = layout.openFloor ? [[150, (t) => [X - 2 * X * t, -Z, 2]], [82, (t) => [-X, -Z + 2 * Z * t, 3]], [120, (t) => [X, Z - 2 * Z * t, 4]]] : [[132, (t) => [-3.2 - (X - 3.2) * t, -Z, 0]], [82, (t) => [-X, -Z + (Z + 0.95) * t, 1]],
      [150, (t) => [X - (X + 3.2) * t, -Z, 2]], [48, (t) => [-X, 0.95 + (Z - 0.95) * t, 3]], [120, (t) => [X, Z - 2 * Z * t, 4]]]; // the last three only carry the soil of the bed
    for (const [n, at] of runs) {
      const rows = n === 132 || n === 82 ? 96 : 6, base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const [x, z, side] = at(i / n), left = side & 1, bare = side > 1, full = bare ? 0 : G.landEdge(x, z) > -0.05 ? landTop(x, z) + 0.01 : Math.min(landTop(x, z), 6.9);
        const slope = left ? sstep(0.95, 0.35, z) : sstep(-3.2, -3.8, x), h = bare ? top(x, z) : bedTop(x, z) + (full - bedTop(x, z)) * slope; // slumps to the bed behind its last stones
        for (let k = 0; k <= rows; k++) { const y = (h * k) / rows, d = bare ? 0 : hollow(x, y, z); pos.push(left ? x + d : x, y, left ? z : z + d); aS.push(side === 4 ? 100 + z : left ? 80 + z : 40 - x, y, h, d); bed.push(frontBed(x, z) + (bare ? 0 : slope * 9)); }
      }
      for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) { const a = base + i * (rows + 1) + k, b = a + rows + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const p = Float32Array.from(pos), ix = Uint32Array.from(idx), nr = vertexNormals(p, ix), out = nr[2] > 0 || nr[(40 * ((layout.openFloor ? 6 : rows) + 1) + (layout.openFloor ? 3 : 40)) * 3 + 2] > 0 ? -1 : 1;
    if (out < 0) for (let i = 0; i < nr.length; i++) nr[i] = -nr[i];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('normal', new BufferAttribute(nr, 3)); g.setAttribute('aS', new BufferAttribute(Float32Array.from(aS), 4)); g.setAttribute('aBed', new BufferAttribute(Float32Array.from(bed), 1)); g.setIndex(new BufferAttribute(ix, 1));
    placeSplit(world, g, M.bank, 'bank', { shadow: false, order: -1 });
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
  world.place(early(new Mesh(sg, M.section)), 'both', { shadow: false });

  // ---- real stones and pellets, half sunk: the coarse ones everywhere on the path, the fine ones only near the camera ----
  const fine = { mats: [], seeds: [], home: [] }, coarse = { mats: [], seeds: [], home: [] }, q = new Quaternion(), e = new Euler(), v = new Vector3(), s = new Vector3();
  const put = (set, x, z, rad, sand, sink = 0.1, y = frontBed(x, z) + (sand ? ripple(x, z) * RISE : 0)) => {
    x = Math.max(-X + rad, Math.min(X - rad, x)); z = Math.max(-Z + rad, Math.min(Z - rad, z));
    e.set((r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.5);
    set.mats.push(new Matrix4().compose(v.set(x, y - rad * sink, z), q.setFromEuler(e), s.set(rad * (0.85 + 0.4 * r()), rad * (0.55 + 0.25 * r()), rad * (0.7 + 0.25 * r()))));
    set.seeds.push([r(), sand ? 1 : 0, r(), r()]); set.home.push(x, z, (frontBed(x + 0.05, z) - frontBed(x - 0.05, z)) * 10, (frontBed(x, z + 0.05) - frontBed(x, z - 0.05)) * 10);
  };
  for (let i = 0; i < 3200; i++) { // the strip behind the front pane
    const x = (r() * 2 - 1) * X, z = Z - 0.4 * r() ** 2.2, ed = G.pathEdge(x, z) + (r() - 0.5) * 0.35;
    put(fine, x, z, ed > 0 ? 0.008 + 0.016 * r() ** 2 : 0.006 + 0.008 * r() ** 2, ed <= 0);
  }
  for (let t = 0, n = 0; t < 90000 && n < 1900; t++) { // the ragged border of the path, with strays rolled onto the sand
    const x = layout.openFloor ? (r() * 2 - 1) * X : -4 + r() * 12.4, z = (r() * 2 - 1) * Z, d = G.pathEdge(x, z);
    if (d < -0.03 - 0.3 * r() ** 14 || d > 0.3 * r()) continue;
    put(fine, x, z, 0.008 + 0.018 * r() ** 3, false); n++;
  }
  for (let t = 0, n = 0; t < 90000 && n < 8600; t++) { // stones of the path: loose patches, gathered along its edges and against whatever stands in it
    const x = layout.openFloor ? (r() * 2 - 1) * X : -4 + r() * 13, z = (r() * 2 - 1) * Z, d = G.pathEdge(x, z); if (d > -0.02) continue;
    const near = world.solid(x, G.bed(x, z), z); if (near < 0.01) continue;
    if (r() > 0.25 + 0.6 * sstep(0.42, 0.62, noise3(x * 1.7, 6, z * 1.7)) + 0.4 * sstep(-0.5, -0.05, d) + 0.4 * sstep(0.35, 0, near)) continue;
    const lee = near < 0.22 || d > -0.16; // the few larger ones lie at the edge and against stone and wood
    if (n % 6 === 0) put(coarse, x, z, lee && r() < 0.16 ? 0.03 + 0.022 * r() : 0.013 + 0.015 * r() ** 2.2, true, 0.38 + 0.25 * r()); else put(fine, x, z, 0.007 + 0.008 * r() ** 1.5, true, 0.3 + 0.25 * r());
    n++;
  }
  /** The upper part of a rounded, slightly uneven stone. Rings run down from the crown and end below its waist. */
  const dome = (seg, rings, seed) => {
    const p = [0, 1, 0], ix = [], id = (k, j) => 1 + k * seg + (j % seg);
    for (let k = 0; k < rings; k++) for (let j = 0; j < seg; j++) {
      const a = ((k + 1) / rings) * 1.92, b = ((j + (k % 2) / 2) / seg) * 6.2832, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b), w = 1 + 0.34 * (noise3(x * 1.3 + seed, y * 1.3, z * 1.3) - 0.5);
      p.push(x * w, y * w, z * w);
    }
    for (let j = 0; j < seg; j++) ix.push(0, id(0, j + 1), id(0, j));
    for (let k = 0; k < rings - 1; k++) for (let j = 0; j < seg; j++) { const a = id(k, j), b = id(k, j + 1), c = id(k + 1, j), d = id(k + 1, j + 1); if (k % 2) ix.push(a, b, d, a, d, c); else ix.push(a, b, c, b, d, c); }
    const g = new BufferGeometry(), pos = Float32Array.from(p), index = Uint32Array.from(ix);
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(vertexNormals(pos, index), 3)); g.setIndex(new BufferAttribute(index, 1));
    return g;
  };
  const small = dome(7, 2, 3), large = dome(10, 4, 8), wide = 10;
  small.userData = { short: new Uint32Array(3), shortAt: 0.0045 }; // from afar the baked tile says the same
  const cone = []; for (let j = 0; j < wide; j += 2) { const a = 1 + wide + j, b = 1 + wide + ((j + 2) % wide), c = a + 2 * wide, d = b + 2 * wide; cone.push(0, b, a, a, b, c, b, d, c); }
  large.userData = { short: Uint32Array.from(cone), shortAt: 0.0055 };
  for (const [g, set] of [[small, fine], [large, coarse]]) {
    const m = world.instances(g, M.grain, set.mats, set.seeds, 3); m.geometry.setAttribute('iHome', new InstancedBufferAttribute(Float32Array.from(set.home), 4));
    world.place(m, 'wet', { mirror: false, shadow: false });
  }

  // ---- leaf litter ----
  const lg = new BufferGeometry(), lp = [], ln = [], lu = [], li = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 4; j++) { const u = i / 10, w = j / 4 - 0.5; lp.push((u - 0.5) * 1.0, 0.1 * Math.sin(u * 5) + 0.55 * w * w * (0.5 + u) - 0.02, w * 0.44); ln.push(0, 1, 0); lu.push(u, j / 4); }
  for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; li.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
  lg.setAttribute('position', new BufferAttribute(Float32Array.from(lp), 3)); lg.setAttribute('normal', new BufferAttribute(Float32Array.from(ln), 3)); lg.setAttribute('uv', new BufferAttribute(Float32Array.from(lu), 2)); lg.setIndex(li); lg.computeVertexNormals();
  const wetL = [], dryL = [];
  for (let t = 0; t < (layout.leaves ? 60000 : 4000) && wetL.length + dryL.length < (layout.leaves ?? 85); t++) {
    const x = (r() * 2 - 1) * (X - 0.4), z = (r() * 2 - 1) * (Z - 0.4), land = G.landEdge(x, z) > 0.2, y = land ? G.land(x, z) : G.bed(x, z), d = world.solid(x, y + 0.1, z), pe = G.pathEdge(x, z);
    if (d < 0.04 || (!land && G.landEdge(x, z) > -0.2)) continue;
    if (!layout.leaves && !land && (pe < -0.5 || d > 0.35 + 0.9 * r() ** 3 && Math.abs(pe) > 0.25)) continue;
    if (land && dryL.length > 32 || !land && wetL.length > (layout.leaves ?? 48)) continue;
    const n = G.normal(land ? G.land : G.bed, x, z), size = 0.18 + 0.4 * r() ** 1.6;
    q.setFromUnitVectors(new Vector3(0, 1, 0), v.set(n[0] + (r() - 0.5) * 0.5, n[1], n[2] + (r() - 0.5) * 0.5).normalize()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), r() * 6.283));
    (land ? dryL : wetL).push(new Matrix4().compose(v.set(x, y + 0.025, z), q, s.set(size, size * (0.5 + r()), size * (0.8 + r() * 0.5))));
  }
  if (wetL.length) world.place(world.instances(lg, M.leaf, wetL, null, 5), 'wet');
  if (dryL.length) world.place(world.instances(lg, M.leaf, dryL, null, 6), 'both');

  // Light volume: fill the ground, dark soil and bright sand.
  // The cells against the glass stay open, so room light reaches the section.
  for (let x = -11.5; x < 11.6; x += 0.25) for (let z = -4.0; z < 4.05; z += 0.25) {
    const land = G.landEdge(x, z) > 0, y1 = (land ? G.land(x, z) : G.bed(x, z)) - 0.14, c = !land && G.pathEdge(x, z) < 0 ? [0.42, 0.35, 0.25] : [0.035, 0.026, 0.018];
    for (let y = y1; y > Math.max(-0.1, y1 - (land ? 9 : 0.5)); y -= 0.25) if (!land || (z > -4.5 + world.hollow(x, y, -Z) + 0.15 && x > -12 + world.hollow(-X, y, Math.min(0.9, z)) + 0.15)) world.occ.splat(x, y, z, 0.14, 5, c);
  }
}
