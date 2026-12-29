// Leaf shading for land plants: ageing, paler undersides, veins as relief, light through the blade, wet gloss, faint air movement.
import {
  attribute, vec3, float, color, mix, smoothstep, abs, sin, cos, fract, positionLocal, positionWorld, normalWorldGeometry,
  cameraPosition, dot, normalize, cross, dFdx, dFdy, sign, positionGeometry, varying, mx_noise_float, fwidth, exp, select, max, Fn, Loop, int, vec2, vec4, uv, floor, atan, texture, normalLocal, cameraProjectionMatrix, screenSize, screenCoordinate, interleavedGradientNoise, log2, exp2, bool,
} from 'three/tsl';
import { WATER_Y } from '../config.js';
import { pressed, slack, roomOf, roomNode } from './pane.js';
import { U } from '../core/env.js';
import { tankMaterial, path } from '../core/material.js';
import { DYING, FILM, dusty, living, natural, shaded, through as lit } from './natural.js';
import { bake } from '../core/bake.js';
import { currentAt } from '../core/medium.js';
import { touchAt } from '../core/touch.js';
import { hash1, hash2 } from '../core/noise.js';

// ---- Movement in the slow air under the lamps ----
// Every plant moves the way its build lets it. All terms are plain sines of the time, so last frame's place costs no memory.
//   lean   the whole plant gives to the draught (grasses, stalks)          bob    a frond rises and sinks on its own weight
//   swing  a hanging thread is a pendulum, its lower part follows later    nod    a blade nods about its base and turns on its stalk
/** Slow draught, -1..1. ph shifts it from plant to plant; neighbours move nearly together. */
const draught = (t, ph) => { const a = t.mul(0.9).add(ph); return vec3(sin(a).add(sin(a.mul(1.7).add(1)).mul(0.3)), 0, cos(a.mul(0.8).add(1)).mul(0.55)); };
/** Mostly calm. Two slow waves of unequal length meet about once a minute: then a soft gust passes along the tank. */
const gust = (t, p) => smoothstep(0.9, 1.9, sin(t.mul(0.11).sub(p.x.mul(0.09))).add(sin(t.mul(0.173).sub(p.x.mul(0.12)).add(1.3)))).mul(0.45).add(0.25);
const PACE = 0.6; // of all swaying
const SWING = 0.075;
/**
 * Offset at time t. s: phase, open (0 sheltered .. 1 free), flex, lean, bob, swing (flex of the thread, 0 for none), pace of the pendulum,
 * nod: two amplitudes along the leaf normal `axis`, rnd: leaf random. Terms given as the number 0 are left out of the shader.
 */
const drift = (s, now) => {
  const t = now.mul(PACE), p = positionLocal, ph = s.phase.mul(2.2).add(p.x.mul(0.35)).add(p.z.mul(0.3)), g = gust(now, p);
  let d = vec3(0);
  if (s.lean) d = d.add(draught(t, ph).mul(s.flex).mul(s.lean));
  if (s.bob) { const b = t.mul(0.75).add(ph.mul(1.6)); d = d.add(vec3(cos(b.mul(0.7)).mul(0.25), sin(b).add(sin(b.mul(1.9)).mul(0.2)), sin(b.mul(0.6).add(2)).mul(0.2)).mul(s.flex).mul(s.bob)); }
  if (s.nod) d = d.add(s.axis.mul(sin(t.mul(0.62).add(s.rnd.mul(6.28)).add(ph)).mul(s.nod[0]).add(sin(t.mul(0.43).add(s.rnd.mul(17)).add(ph)).mul(s.nod[1]))));
  d = d.mul(s.open); // threads and vines carry the shelter in their flex, so stem and leaves stay together
  if (s.swing) { const b = t.mul(s.pace).add(s.phase.mul(2.6)).sub(s.swing.max(0).sqrt().mul(1.1)); d = d.add(vec3(sin(b), 0, cos(b.mul(0.83).add(s.phase.mul(9))).mul(0.7)).mul(s.swing).mul(SWING)); }
  return d.mul(g);
};
/** Amplitudes of the nod at (u, v) of a blade, or of the tilt of a round leaf on a central stalk. The same in the shader and for the drops. */
export const nodAt = (m, u, v) => (m.round ? [v * Math.sin(Math.PI * u) * m.nod, v * Math.cos(Math.PI * u) * m.nod] : [v * v * m.nod, u * v * (m.turn || 0)]);
/** Resting place to moving place, and the world position of the last frame for temporal AA. push: how far animals press it aside. */
const moved = (at, push, room, swell = null) => {
  let q = positionLocal.add(at(U.time)); if (push) q = q.add(push);
  if (swell) q = q.add(swell);
  return { position: pressed(q.toVar(), room), prevWorld: positionWorld.add(at(U.time.sub(U.dt)).sub(at(U.time)).mul(slack(positionWorld, room))) };
};
/**
 * m (option `move` of plantMaterial): lean, bob, nod, turn in units per unit of flex or of scale; swing: a hanging thread; round: disc leaf;
 * give, most: how far animals push it, flex * give up to most; vine: instances carry iHang, the flex of the stem they hang on;
 * stems: merged stems with their own flex, whose hanging roots (part 2) follow the water.
 */
const motion = (m, swell) => {
  const A = attribute('aA', 'vec4'), B = attribute('aB', 'vec4'), S = attribute('iSeed', 'vec4');
  if (m.stems) {
    const deep = float(WATER_Y).sub(positionLocal.y).max(0), wet = select(B.y.sub(2).abs().lessThan(0.5), deep.mul(deep).mul(0.045).min(0.26), 0);
    const s = { phase: B.z, open: float(1), flex: A.z, swing: A.z, pace: float(0.7) };
    return moved((t) => drift(s, t).add(currentAt(positionLocal, t.sub(deep.mul(0.42))).mul(wet)), touchAt(positionLocal).mul(A.z.mul(1.2).add(wet.mul(2)).min(0.9)), restRoom(), swell);
  }
  const flex = A.z.mul(S.w), hang = m.vine ? attribute('iHang', 'float') : 0, leaf = select(B.y.lessThan(0.5), S.w, 0), u = A.x.mul(Math.PI);
  const nod = m.nod && (m.round ? [sin(u).mul(A.y).mul(leaf).mul(m.nod), cos(u).mul(A.y).mul(leaf).mul(m.nod)] : [A.y.mul(A.y).mul(leaf).mul(m.nod), A.x.mul(A.y).mul(leaf).mul(m.turn)]);
  const s = { phase: fract(S.x), open: floor(S.z).div(8), flex, lean: m.lean, bob: m.bob, swing: m.swing ? flex.mul(floor(S.z).div(8)) : hang, pace: m.swing ? mix(float(1.25), float(0.6), fract(S.z)) : float(0.7), nod, axis: normalize(normalLocal), rnd: B.z };
  let give = flex.mul(m.give || 0).min(m.most ?? 0.5); if (m.vine) give = give.add(hang.mul(1.2)).min(0.9);
  return moved((t) => drift(s, t), m.give ? touchAt(positionLocal).mul(give) : null, rootRoom(), swell);
};
/** The same movement for a water drop: everything its leaf does at that spot, stored per drop. */
export const dropMotion = () => {
  const S = attribute('iSeed', 'vec4'), W = attribute('iSway', 'vec4'), N = attribute('iNod', 'vec4');
  const s = { phase: fract(S.x), open: S.y, flex: S.w, lean: W.x, bob: W.y, swing: S.z, pace: W.z, nod: [N.x, N.y], rnd: N.z, axis: attribute('iAxis', 'vec3') };
  return moved((t) => drift(s, t), touchAt(positionLocal).mul(N.w), rootRoom());
};
/** Room to the glass (pane.js): plants carry that of their root in the whole part of the phase, in steps of 0.01; merged meshes use the resting place. */
export const packRoom = (phase, x, z) => Math.floor(roomOf(x, z) * 100) + Math.min(0.99, phase % 1);
const rootRoom = () => floor(attribute('iSeed', 'vec4').x).div(100), restRoom = () => roomNode(positionGeometry);
/** Half a pixel in world units at a local position (the land plants stand at the origin, so local is world). */
const halfPixel = (p) => cameraPosition.sub(p).length().div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
/** World-space relief from a height in world units. */
export const relief = (h) => {
  const N = normalize(normalWorldGeometry), dx = dFdx(positionWorld), dy = dFdy(positionWorld);
  const r1 = cross(dy, N), r2 = cross(N, dx), det = dot(dx, r1);
  const g = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det));
  return normalize(N.mul(max(abs(det), 1e-9)).sub(g));
};
/** Threads swell to at least a pixel across, so a far one stays a line instead of a row of dots. */
const thick = () => {
  const w = attribute('aB', 'vec4').w, k = attribute('iSeed', 'vec4').w, r = w.mul(select(k.lessThan(0.001), 1, k));
  return normalize(normalLocal).mul(select(w.greaterThan(0), halfPixel(positionLocal).mul(0.95).min(0.022).sub(r).max(0), 0));
};
/** 1 where one repeat of a pattern coordinate covers several pixels, 0 where it is lost inside one. */
export const calm = (x) => smoothstep(0.75, 0.25, fwidth(x));
/** A line at x = 0 that keeps its mean brightness when it gets thinner than a pixel. */
const line = (x, w) => { const f = fwidth(x).max(1e-5); return smoothstep(f.mul(0.7).add(w), w * 0.25, abs(x)).mul(float(w).div(f).min(1)); };
/** Lines at every half repeat of x. */
const lines = (x, w) => { const f = fwidth(x).max(1e-5); return mix(float(w), smoothstep(f.mul(0.7).add(w), w * 0.25, abs(fract(x).sub(0.5))), calm(x)); };

/** What a leaf looks like from a hand's breadth away: r cells domed between the finest veins, g the net of small veins, b mottling, a patches of wet. The mipmaps take each of them away in time. */
let skin = null;
export const prepareSkin = (renderer) => { skin = bake(renderer, 1024, Fn(() => {
  const cells = (per, seed, id) => {
    const p = uv().mul(per), i = floor(p).toVar(), f = fract(p).toVar(), best = vec2(9, 9).toVar();
    Loop({ start: int(-1), end: int(1), condition: '<=', name: `y${id}` }, ({ [`y${id}`]: y }) => {
      Loop({ start: int(-1), end: int(1), condition: '<=', name: `x${id}` }, ({ [`x${id}`]: x }) => {
        const o = vec2(float(x), float(y)), d = o.add(hash2(i.add(o).add(per).mod(per).add(seed)).mul(0.8).add(0.1)).sub(f).length().toVar();
        best.assign(d.lessThan(best.x).select(vec2(d, best.x), vec2(best.x, best.y.min(d))));
      });
    });
    return best.y.sub(best.x);
  };
  const noise = (per, seed) => {
    const p = uv().mul(per), i = floor(p), f = fract(p), s = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y) => hash1(i.add(vec2(x, y)).mod(per).add(seed));
    return mix(mix(h(0, 0), h(1, 0), s.x), mix(h(0, 1), h(1, 1), s.x), s.y);
  };
  return vec4(smoothstep(0, 0.45, cells(24, 2.3, 'a')), smoothstep(0.1, 0.02, cells(7, 5.7, 'b')), noise(4, 1.3).mul(0.5).add(noise(9, 4.1).mul(0.32)).add(noise(21, 7.7).mul(0.18)), noise(3, 11.9).mul(0.6).add(noise(8, 17.3).mul(0.4)));
})(), { name: 'leaf skin' }); };

/**
 * size: [half width, length] of a usual leaf. With it the leaf gets the baked skin, a smooth outline, and:
 * bite: share of leaves with a bite out of the margin, burn: share with a dry brown tip, wavy: 0..1 unevenness of the margin,
 * solid: 0..1, a thick leaf that lets light through at the margin only
 * dark/mid/light: albedo range, young/old: age ends, back, stem, parts {2,3,4: hex}, bark: stem roughness
 * pool: part 4 is standing water, sheen: 0..1 extra wetness everywhere
 * thin: geometry with Geo.thin, hanging threads and grass
 * ragged: part 2 (the felt under moss) ends in a torn edge
 * quilt: 0..1, fine net of veins in a large leaf
 * wax: 0..1, a smooth cuticle over the veins, rim: soft light in the outline of moss cushions
 * clear: 0..0.25, how much of the blade is see-through between veins and towards the edges
 * move: how it sways and gives way, see motion(); without it the plant lies still
 * vein: 'pinnate' | 'radial' | 'parallel' | 'fan' | 'none', veinN, veinTint, rough, trans (0..1), mask(c) -> bool, paint(col, c) -> col
 */
export function plantMaterial(o) {
  const A = varying(attribute('aA', 'vec4')), B = varying(attribute('aB', 'vec4')), S = varying(attribute('iSeed', 'vec4'));
  const u = A.x, v = A.y, au = abs(u), part = B.y, C = (h) => color(h);
  const isLeaf = part.lessThan(0.5);
  const back = dot(normalWorldGeometry, cameraPosition.sub(positionWorld)).lessThan(0);
  // Leaves with a size take their noise from the baked skin: two reads instead of three noise functions.
  const place = o.size && vec2(u.mul(o.size[0]), v.mul(o.size[1])).mul(S.w), own = o.size && vec2(B.z.mul(7.3).add(S.x.mul(3.1)), B.z.mul(4.7).add(S.x.mul(1.9)));
  const low = o.size && texture(skin, place.mul((o.mottle || 9) / 4).add(own)).toVar(), near = o.size && texture(skin, place.mul(4.6).add(own)).toVar();
  const n1 = o.size ? low.z : mx_noise_float(positionWorld.mul(o.mottle || 9)).mul(0.5).add(0.5);
  // Damage of this leaf, worked out per corner: x place of the bite, y its radius (negative: left half), z length of the dry tip.
  const fate = o.size && varying((() => {
    const b = attribute('aB', 'vec4'), s = attribute('iSeed', 'vec4').x, q = fract(b.z.mul(91.7).add(s.mul(13.3))), q2 = fract(q.mul(57.3)), q3 = fract(q.mul(23.1));
    return vec3(q2.mul(0.55).add(0.22), select(q.lessThan(o.bite || 0), q3.mul(0.6).add(0.5).mul(Math.min(0.09, o.size[0] * 0.6)).mul(select(q2.greaterThan(0.5), 1, -1)), 0), select(q3.lessThan(o.burn || 0), q2.mul(0.16).add(0.05), 0));
  })()).toVar();
  const c = { A, B, S, u, v, au, part, back, n1 };
  const tone = fract(B.z.mul(7.13).add(S.x)).mul(0.55).add(n1.mul(0.45));
  let col = mix(C(o.dark), C(o.mid), smoothstep(0.05, 0.55, tone));
  col = mix(col, C(o.light), smoothstep(0.5, 1, tone));
  // Slow drifts of hue across a colony, then age.
  col = col.mul(mix(vec3(0.86, 0.95, 1.1), vec3(1.16, 1.03, 0.8), S.y));
  col = mix(col, C(o.young), smoothstep(0.6, 1, B.x).mul(0.7));
  col = mix(col, C(o.old || 0x7a6428), smoothstep(0.3, 0.0, B.x.add(n1.sub(0.5).mul(0.35))).mul(0.9));
  let dry = null, h = float(0), vein = float(0), rib = float(0), cav = float(1);
  const N = o.veinN || 7, net = o.vein === 'parallel' ? 0.15 : 1; // grasses and bromeliads have no net between their veins
  if (o.vein === 'pinnate') {
    // Side veins leave the midrib in turn, left and right, and bend towards the tip.
    const w = (o.size ? v.mul(N).sub(au.mul(au.mul(0.35).add(0.75)).mul(o.veinSlant ?? 0.8)).add(select(u.greaterThan(0), 0.37, 0)).add(low.w.sub(0.5).mul(0.35)) : v.mul(N).sub(au.mul(o.veinSlant ?? 0.8))).toVar(), cell = fract(w.add(0.5)).sub(0.5);
    rib = line(u, o.ribW ?? 0.05); vein = max(rib, lines(w, o.veinW ?? 0.09).mul(smoothstep(1, 0.7, au)).mul(0.6));
    h = cell.mul(cell).mul(-4).add(1).mul(0.02).mul(smoothstep(0, 0.15, au)).mul(calm(w)).sub(line(u, 0.12).mul(0.012));
    // The blade swells between sunken veins: grooves stay dark whatever the lamps do.
    cav = mix(float(0.88), cell.mul(cell).mul(-2).add(1.12), calm(w)).mul(line(u, 0.16).mul(-0.3).add(1)).mul(smoothstep(0, 0.4, v).mul(0.45).add(0.55));
  } else if (o.vein === 'radial') {
    vein = lines(u.mul(N * 0.5), 0.055).mul(smoothstep(0.02, 0.15, v)).mul(smoothstep(1, 0.75, v));
    const cell = fract(u.mul(N * 0.5)).sub(0.5); // the blade bulges softly between the rays
    cav = mix(float(0.9), cell.mul(cell).mul(1.2).add(0.8), calm(u.mul(N * 0.5)));
    h = cell.mul(cell).mul(4).oneMinus().mul(-0.01).mul(smoothstep(0.1, 0.5, v)).mul(calm(u.mul(N * 0.5)));
  } else if (o.vein === 'parallel') {
    vein = lines(u.mul(N), 0.16).mul(0.5);
    h = vein.mul(-0.0008).mul(calm(u.mul(N)));
  } else if (o.vein === 'fan') {
    vein = lines(u.mul(N), 0.15).mul(smoothstep(0.2, 0.6, v)).mul(0.5);
    h = vein.mul(0.002).mul(calm(u.mul(N)));
  }
  if (o.vein && o.vein !== 'none') col = mix(col, C(o.veinTint || o.light), vein.mul(o.veinAmt ?? 0.45));
  if (o.size) {
    col = col.mul(near.x.sub(0.6).mul(net * 0.24).add(1)).mul(near.y.mul(net * 0.2).add(1));
    h = h.add(near.x.mul(0.00045).sub(near.y.mul(0.0008)).mul(net));
    if (o.burn) { dry = smoothstep(-0.02, 0.03, v.add(n1.sub(0.5).mul(0.16)).add(au.mul(0.05)).sub(fate.z.oneMinus())).mul(select(fate.z.greaterThan(0), 0.9, 0)).toVar(); col = mix(col, color(0x6b5236).mul(n1.mul(0.8).add(0.35)), dry); }
  } else if (o.quilt) { // small cells between the side veins, gone before they reach pixel size
    const n = mx_noise_float(vec3(u.mul(9), v.mul(24), B.z.mul(20))).toVar(), near = smoothstep(0.012, 0.004, fwidth(positionWorld).length());
    col = col.mul(n.mul(near).mul(o.quilt).mul(0.7).add(1)); h = h.add(n.mul(0.004).mul(near).mul(o.quilt));
  }
  const front = col.mul(cav);
  const under = C(o.back || o.light).mul(n1.mul(0.3).add(0.62));
  let leaf = select(back, mix(under, front, o.backMix ?? 0.25), o.paint ? o.paint(front, c) : front);
  let stem = C(o.stem || 0x5a4a2c).mul(n1.mul(0.6).add(0.65));
  let all = select(isLeaf, leaf, stem);
  for (const k of Object.keys(o.parts || {})) {
    const f = o.parts[k];
    all = select(part.sub(Number(k)).abs().lessThan(0.5), typeof f === 'function' ? f(c) : C(f), all);
  }
  // Far leaflets thinner than a pixel would sparkle: some drop out, the threads they sit on stay.
  const kept = B.w.greaterThanEqual(0).or(B.w.negate().mul(S.w).div(halfPixel(positionWorld)).mul(1.1).greaterThan(B.z.mul(0.9).add(0.1)));
  const ao = A.w.toVar();
  // A few leaves on their way out, then dust and algae.
  if (!o.thin) all = mix(mix(all, DYING, isLeaf.and(fract(B.z.mul(63.1).add(S.x.mul(17.3))).greaterThan(0.96)).and(B.x.lessThan(0.6)).select(0.8, 0).mul(natural)), FILM.mul(1.3), dusty(B.x, v).mul(isLeaf.select(n1.mul(0.9).add(0.3), 0)));
  all = mix(vec3(dot(all, vec3(0.25, 0.65, 0.1))), all, o.sat ?? 1.12).max(0.002).mul(vec3(1.06, 1, 0.88)).mul((o.gain ?? 0.8) * 1.25).mul(ao.mul(0.75).add(0.25)).toVar(); // the heart of a plant is dark in any light
  all = living(shaded(all, ao.oneMinus()), smoothstep(0.6, 1, B.x));
  // A film of water breaks the gloss into wet and dry patches.
  const wet = o.thin ? float(0.4) : o.size ? smoothstep(0.38, 0.68, low.w) : smoothstep(0.35, 0.75, mx_noise_float(positionWorld.mul(o.wetScale || 5).add(7)).mul(0.5).add(0.5));
  const rough = float(o.rough ?? 0.45).mul(mix(1.12, 0.62, wet.add(o.sheen ?? 0).min(1))).mul(o.size ? vein.mul(0.5).add(near.y.mul(0.2 * net)).sub(near.x.mul(0.16 * net)).add(1.04) : 1); // veins are matt, the skin between them shines
  // Light through the blade: thin margins let through a bright yellow green, midrib and veins stay dark (absorption along the thickness).
  const t = float(o.trans ?? 0.4), thickness = float(0.95).sub(au.mul(au).mul(0.6)).add(rib.mul(2.2)).add(vein.mul(o.size ? 1.9 : 1.1)).add(o.size ? near.y.mul(0.55).sub(near.x.mul(0.18)).mul(net) : 0).toVar();
  const hue = all.div(max(all.x, max(all.y, all.z)).add(0.01)).clamp(0.03, 1);
  let through = hue.pow(vec3(thickness.mul(0.9).add(0.3))).mul(exp(thickness.mul(-1.05))).mul(o.size ? vec3(1.3, 1.1, 0.48) : vec3(1.12, 1.05, 0.62)).mul(t).mul(o.size ? 0.78 : 0.62);
  through = mix(through, lit(all, thickness).mul(t).mul(3.4), natural);
  if (dry) through = through.mul(dry.mul(-0.75).add(1)); // dead tissue lets little light through
  if (o.solid) through = through.mul(mix(1, smoothstep(0.62, 1, au.max(v.mul(v).mul(0.98))), o.solid));
  if (o.rim) { const e = abs(dot(normalize(normalWorldGeometry), normalize(cameraPosition.sub(positionWorld)))).oneMinus(); through = through.mul(e.mul(e).mul(o.rim).add(0.6)); }
  // The outline between the rows of the mesh becomes a curve, uneven as grown margins are, with a bite here and there.
  let whole = null;
  if (o.size) {
    const rows = floor(B.w), k = B.w.sub(rows).sub(0.1).max(0), p = fract(v.mul(rows)).mul(2).sub(1), f = v.mul(6.283).add(B.z.mul(40)).add(select(u.greaterThan(0), 2, 0));
    let edge = au.lessThan(k.mul(p).mul(p).oneMinus().sub(sin(f.mul(5.3)).add(sin(f.mul(11.9))).mul(0.25).add(0.5).mul((o.wavy ?? 0.4) * 0.09)));
    if (o.bite) {
      const R = abs(fate.y), x = float(1).sub(u.mul(sign(fate.y))).mul(o.size[0]), y = v.sub(fate.x).mul(o.size[1]), d = vec2(x, y).length().sub(R).min(vec2(x, y.sub(R.mul(0.95))).length().sub(R.mul(0.62)));
      edge = edge.and(R.lessThan(0.001).or(d.greaterThan(0)));
      all = mix(all, color(0x6a4a26).mul(0.7), select(R.greaterThan(0.001).and(isLeaf), smoothstep(0.012, 0.002, d).mul(0.8), 0)).toVar();
    }
    whole = B.w.lessThan(1).or(edge);
  }
  const cut = whole && o.mask ? whole.and(o.mask(c)) : whole || (o.mask ? o.mask(c) : null);
  const m = tankMaterial({
    name: o.name, color: all,
    roughness: select(part.sub(4).abs().lessThan(0.5).and(o.pool ? true : false), 0.04, select(isLeaf, select(back, rough.add(0.3), rough), select(part.sub(2).abs().lessThan(0.5), float(o.partRough ?? 0.5), float(o.stemRough ?? 0.5)))).clamp(0.04, 1),
    specular: o.specular ? float(o.specular) : mix(float(0.05), float(o.gloss ?? 1), ao),
    normal: o.vein && o.vein !== 'none' ? relief(h.mul(select(isLeaf, 1, 0)).mul(S.w).mul(o.relief ?? 0.5)) : undefined,
    ...(o.move ? motion(o.move, o.thin ? thick() : null) : { position: pressed(o.thin ? positionLocal.add(thick()) : positionLocal, rootRoom()) }),
    clearcoat: o.wax ? select(isLeaf.and(back.not()), float(o.wax), 0) : undefined, clearcoatRoughness: o.wax ? mix(float(0.2), float(0.07), wet) : undefined,
    translucency: through.mul(select(part.lessThan(0.5).or(part.greaterThan(1.5)), 1, 0.05)).mul(ao.mul(0.6).add(0.4)),
    ao, mask: o.thin ? kept : cut || o.ragged ? isLeaf.and(cut || true).or(part.greaterThan(0.5).and(o.ragged
      ? part.sub(2).abs().greaterThan(0.5).or(v.lessThan(mx_noise_float(positionWorld.mul(38)).mul(0.45).add(0.82))) : true)) : undefined,
  });
  if (o.size && !o.mask) m.maskShadowNode = bool(true); // nobody sees a bite in the shadow, and shadows without holes are cheaper
  if (o.clear) {
    // See-through by chance: a changing share of the pixels is left out and the temporal filter melts it into real transparency. Not in shadows or mirrors.
    const holes = select(isLeaf, vein.max(rib).min(1).oneMinus().mul(smoothstep(0.1, 1, au.max(v.mul(v))).mul(0.6).add(0.4)).mul(o.clear), 0);
    const own = floor(vec2(B.z.mul(61), S.x.mul(83).add(B.z.mul(17)))), noise = fract(interleavedGradientNoise(screenCoordinate.xy.add(own)).add(U.frame.mul(0.61803)));
    m.maskNode = m.maskNode.and(path.mirrorOn.greaterThan(0.5).or(noise.greaterThan(holes)));
  }
  m.userData.move = o.move; // emersed.js gives the drops on its leaves the same movement
  return m;
}
/** Dense moss seen between the needles: a dark felt of tiny shoots. */
export const felt = (deep, high) => () => {
  // Like the coat, the grain grows with the size of a pixel. A mean colour would turn far cushions into flat bright pads.
  const l = tufts(halfPixel(positionWorld).mul(2)).toVar(), k = exp2(l.floor().negate()).mul(75).toVar();
  const n = mix(mx_noise_float(positionWorld.mul(k)), mx_noise_float(positionWorld.mul(k.mul(0.5))), smoothstep(0.25, 0.75, l.fract()));
  return mix(color(deep), color(high), smoothstep(-0.25, 0.55, n));
};

/** Tiling relief of moss shoots seen from above: r height of the leaflet star, g shoot random. */
const shoots = (renderer) => bake(renderer, 512, Fn(() => {
  const per = 26, p = uv().mul(per), i = floor(p).toVar(), f = fract(p).toVar(), best = vec3(0).toVar();
  Loop({ start: int(-1), end: int(1), condition: '<=', name: 'sy' }, ({ sy: y }) => {
    Loop({ start: int(-1), end: int(1), condition: '<=', name: 'sx' }, ({ sx: x }) => {
      const o = vec2(float(x), float(y)), c = i.add(o).add(per).mod(per).toVar(), k = hash1(c.add(3.3)).toVar();
      const d = o.add(hash2(c)).sub(f).toVar(), ray = cos(atan(d.y, d.x).mul(6).add(k.mul(40))).mul(0.5).add(0.5);
      const h = float(1).sub(d.length().div(ray.mul(0.55).add(0.5))).max(0).mul(k.mul(0.35).add(0.65)).toVar();
      best.assign(h.greaterThan(best.x).select(vec3(h, k, ray), best));
    });
  });
  return vec4(best, 1);
})(), { name: 'moss shoots' });

/** Feather moss lying flat: r height of overlapping pinnate fronds, g frond random. */
const fronds = (renderer) => bake(renderer, 512, Fn(() => {
  const per = 5, p = uv().mul(per), i = floor(p).toVar(), f = fract(p).toVar(), best = vec3(0).toVar();
  Loop({ start: int(-1), end: int(1), condition: '<=', name: 'fy' }, ({ fy: y }) => {
    Loop({ start: int(-1), end: int(1), condition: '<=', name: 'fx' }, ({ fx: x }) => {
      Loop({ start: int(0), end: int(24), condition: '<', name: 'fk' }, ({ fk: k }) => {
        const o = vec2(float(x), float(y)), c = i.add(o).add(per).mod(per).add(float(k).mul(11.7)).toVar(), q = hash1(c.add(3.3)).toVar();
        const d = f.sub(o).sub(hash2(c)).toVar(), a = q.mul(6.2832), g = d.x.mul(cos(a)).add(d.y.mul(sin(a))).add(0.1).toVar();
        // Every frond is bent, and no leaflet is like the next. Even combs side by side read as a herringbone.
        const off = d.y.mul(cos(a)).sub(d.x.mul(sin(a))).add(g.mul(g).mul(q.sub(0.5)).mul(0.55)).toVar(), b = abs(off).toVar(), right = select(off.greaterThan(0), 1, 0);
        const t = g.div(0.95).toVar(), wide = float(0.25).mul(t.oneMinus()).mul(smoothstep(0, 0.22, t)).toVar();
        const leaflet = g.sub(b.mul(q.mul(0.7).add(0.5))).mul(q.mul(4).add(8)).add(right.mul(0.43)).toVar(), own = hash1(vec2(floor(leaflet).add(right.mul(37)), q.mul(91))).toVar();
        const comb = cos(fract(leaflet).sub(0.5).mul(6.2832)).mul(0.5).add(0.5).mul(own.mul(0.6).add(0.4)), stem = smoothstep(0.016, 0.004, b);
        const inside = t.greaterThan(0).and(t.lessThan(1)).and(b.lessThan(wide.mul(own.mul(0.5).add(0.6))));
        const h = select(inside, max(comb.mul(0.42).add(0.42).mul(b.div(wide.max(0.001)).mul(-0.45).add(1)), stem.mul(0.72)).mul(q.mul(0.4).add(0.6)), 0).toVar();
        best.assign(h.greaterThan(best.x).select(vec3(h, q, t), best));
      });
    });
  });
  return vec4(best.x.max(0.24), best.yz, 1);
})(), { name: 'moss fronds' });

/** Pixel size (world units) from which the far mesh of the coat is good enough. */
export const COAT_FAR = 0.0125;
/** Cushions of moss: domes of two sizes that meet in dark creases. r height and g random of the large ones, b and a of the small ones. */
const domes = (renderer) => bake(renderer, 512, Fn(() => {
  const field = (per, seed, id) => {
    const p = uv().mul(per), i = floor(p).toVar(), f = fract(p).toVar(), best = vec3(9, 9, 0).toVar(); // nearest, second nearest, random
    Loop({ start: int(-1), end: int(1), condition: '<=', name: `y${id}` }, ({ [`y${id}`]: y }) => {
      Loop({ start: int(-1), end: int(1), condition: '<=', name: `x${id}` }, ({ [`x${id}`]: x }) => {
        const o = vec2(float(x), float(y)), c = i.add(o).add(per).mod(per).add(seed).toVar(), k = hash1(c.add(3.3)).toVar(), d = o.add(hash2(c).mul(0.8).add(0.1)).sub(f).length().div(k.mul(0.4).add(0.8)).toVar();
        best.assign(d.lessThan(best.x).select(vec3(d, best.x, k), vec3(best.x, best.y.min(d), best.z)));
      });
    });
    const e = best.y.sub(best.x).div(0.8).min(1).oneMinus(); // 0 in the crease between two cushions, round towards the middle
    return vec2(e.mul(e).oneMinus(), best.z);
  };
  return vec4(field(8, 1.7, 'a'), field(21, 9.1, 'b'));
})(), { name: 'moss domes' });

/**
 * The continuous moss body: shell k of n is drawn as instance with iSeed.x = k / n; the shoots thin out towards the tips.
 * aA.z picks the species: flat feather moss below 0.4, cushion moss in the middle, hair-cap above 0.62.
 */
/** By how many doublings the tufts of the coat grow for a pixel of this size (world units). */
const tufts = (size) => log2(size.mul(4.5 / 0.0142)).clamp(0, 2.99);
export function coatMaterial(renderer, shells) {
  const A = varying(attribute('aA', 'vec4')), s0 = varying(attribute('iSeed', 'vec4')).x, n = abs(normalWorldGeometry), stars = shoots(renderer), flat = fronds(renderer), mounds = domes(renderer);
  const lying = n.y.greaterThan(n.x.max(n.z)), side = n.x.greaterThan(n.z);
  const tri = (t, k, at = positionWorld) => { const q = at.mul(k); return texture(t, select(lying, q.xz, select(side, q.zy, q.xy))); };
  // A shell is a slab, not a sheet: each pixel samples another depth of it and temporal AA blends them, which hides the steps.
  const dither = interleavedGradientNoise(screenCoordinate.xy.add(U.frame.mod(64).mul(5.588238))).toVar();
  const s = s0.add(dither.sub(0.5).mul(1 / shells).mul(select(s0.lessThan(0.01), 0, 1))).toVar();
  const big = mx_noise_float(positionWorld.mul(0.9)).toVar(), mid = mx_noise_float(positionWorld.mul(4.3)).toVar(), fine = mx_noise_float(positionWorld.mul(19)).toVar();
  const sp = A.z.add(fine.mul(0.09)).add(mid.mul(0.06)), feather = smoothstep(0.42, 0.38, sp).toVar(), hair = smoothstep(0.6, 0.65, sp).toVar();
  // Cushions 4 cm and 1.5 cm across carry the look at every distance: they are wider than a pixel even in the opening view.
  const mound = tri(mounds, 0.3, positionWorld.add(vec3(mid, fine, mid.add(fine).mul(-0.7)).mul(vec3(0.07, 0.035, 0.05)))).toVar(), swell = mix(float(1), float(0.72), feather).toVar(), heap = mound.x.mul(0.45).add(mound.z.mul(0.55)).toVar(), crease = smoothstep(0.1, 0.85, heap).toVar(), clump = heap.mul(1.15).min(1).toVar();
  // Each large cushion takes the shoot texture at one of three turns and scales, so no repeat runs on across the mat; the seams lie in the creases.
  const turn = select(mound.y.lessThan(0.36), vec2(1, 0), select(mound.y.lessThan(0.66), vec2(0.52, 0.71), vec2(-0.93, 0.72))).toVar();
  // Detail by size on screen: a shoot is 1.4 mm wide. Where that is less than 4.5 pixels, tufts of twice, four or eight times the size
  // take over, two sizes blended. So single tips stand out at every distance, where the mean of thousands would be smeared paint.
  const size = halfPixel(positionWorld).mul(2).toVar(), coarse = tufts(size).toVar(), step0 = coarse.floor().toVar(), far = smoothstep(0.002, 0.0055, size).toVar();
  const flatUv = (q) => { const p = select(lying, q.xz, select(side, q.zy, q.xy)); return vec2(p.x.mul(turn.x).sub(p.y.mul(turn.y)), p.x.mul(turn.y).add(p.y.mul(turn.x))); };
  const at = flatUv(positionWorld).toVar(), atX = flatUv(dFdx(positionWorld)).toVar(), atY = flatUv(dFdy(positionWorld)).toVar(); // own gradients: no seams where the size or the turn changes
  const shoot = (t, k) => texture(t, at.mul(k)).grad(atX.mul(k), atY.mul(k));
  const k0 = exp2(step0.negate()).mul(2.7).toVar(), tuft = mix(shoot(stars, k0), shoot(stars, k0.mul(0.5)), smoothstep(0.25, 0.75, coarse.sub(step0)));
  // Far away the shoots close into one carpet; the grain must stay, or moss turns into felt cloth.
  const soft = smoothstep(0.012, 0.055, fwidth(positionWorld).length()).toVar();
  const tx = mix(tuft, shoot(flat, 1.6), feather.mul(far.mul(-0.85).add(1))).xyz.toVar();
  // The mat frays: islands at the border, bark showing through wherever it is thin.
  // The depth is stored per vertex, so its outline would follow the triangles: noise moves it by a few millimetres either way.
  const steep = vec2(dFdx(A.x), dFdy(A.x)).length().div(fwidth(positionWorld).length().max(1e-5)).min(14), deep = A.x.add(mid.mul(0.6).add(fine.mul(0.9)).mul(steep).mul(0.08)).toVar();
  const bound = mid.mul(0.55).add(mx_noise_float(positionWorld.mul(9)).mul(0.5)).add(fine.mul(0.35)).add(0.3).clamp(0.14, 0.93).toVar(), edge = deep.sub(bound).toVar();
  // Towards the border only the tallest shoots are left, then none.
  // Where the mat curves out of sight the shoots stand apart too: a closed sheet would end there in one straight bright line.
  const rim = abs(dot(normalize(normalWorldGeometry), normalize(cameraPosition.sub(positionWorld)))).oneMinus().toVar(), brow = smoothstep(0.72, 0.96, rim).toVar();
  const sparse = float(0.3).sub(edge).max(0).mul(1.6).mul(soft.mul(-0.4).add(1)).add(brow.mul(0.25));
  // Beyond the mat a dark film of young shoots and rhizoids thins out into bark and stone. It must be gone where the sheet dips
  // under the wood, or that cut shows as a straight edge. The shoots themselves shape its border, a little noise softens it.
  const film = smoothstep(0.12, 0.62, A.x.add(fine.mul(0.16)).add(mid.mul(0.12))).greaterThan(tx.x.oneMinus().mul(0.65).add(dither.mul(0.35)).min(0.98)).and(tx.x.add(fine.mul(0.3)).greaterThan(brow.mul(0.75).sub(0.05)));
  // The first, third and fifth shell are missing in the far mesh. They dissolve before it takes over.
  const odd = s0.mul(shells).add(0.5).floor().mod(2).greaterThan(0.5), stays = odd.not().or(smoothstep(COAT_FAR * 0.55, COAT_FAR, size).lessThan(fract(dither.add(s0.mul(3.7)))));
  const lift = s.mul(0.5).add(tx.x.mul(0.65)).toVar();
  const leaf = (deep, body, tip) => mix(mix(color(deep), color(body), smoothstep(0.05, 0.6, lift)), color(tip), smoothstep(0.55, 1.1, lift.add(tx.y.sub(0.5).mul(0.35))));
  let c = mix(leaf(0x10180b, 0x3a5528, 0x71894c), leaf(0x12180a, 0x43562a, 0x7c8a4a), smoothstep(-0.18, 0.22, big));
  c = mix(c, leaf(0x1a2410, 0x3a4e25, 0x5f7238).mul(mix(float(0.42), float(1), smoothstep(0.15, 0.62, lift))), feather);
  c = mix(c, leaf(0x0c140b, 0x2c4527, 0x5d7a48), hair);
  const mat = c.mul(mid.mul(0.4).add(0.88)).mul(A.w.mul(0.75).add(0.25)).mul(mix(float(1), crease.mul(0.68).add(0.26), swell)).mul(mix(vec3(1.02, 0.86, 0.6), vec3(0.72, 0.92, 0.7), mound.y.mul(0.55).add(mound.w.mul(0.45)).sub(0.5).mul(0.9).add(fine.mul(0.3)).add(0.5).clamp(0, 1))).mul(normalWorldGeometry.y.mul(0.3).add(0.78)).mul(smoothstep(-0.05, 0.4, edge).mul(0.4).add(0.6)).mul(fine.mul(0.35).add(1));
  // From afar the shoots are gone and only cushions are left: their gaps must go dark, or the mat is flat green paint.
  const gap = mix(float(1), smoothstep(0.05, 0.6, mound.x.min(mound.z.mul(0.7).add(0.3))).mul(1.05).add(0.14), smoothstep(0.005, 0.014, size).mul(0.9)).toVar();
  const lively = mix(vec3(dot(mat, vec3(0.25, 0.65, 0.1))), mat, 1.1).max(0.002).mul(gap).mul(vec3(1.03, 1, 0.9));
  const plain = mix(mix(color(0x1c1f10), color(0x303d18), fine.add(0.5).clamp(0, 1)).mul(smoothstep(-0.5, -0.05, edge).mul(-0.6).add(1)), lively, smoothstep(-0.14, 0.08, edge)).toVar();
  const col = living(plain, 0.25);
  const ao = A.w.max(feather.mul(0.8)).mul(lift.mul(0.75).add(0.3)).mul(crease.mul(0.55).add(0.45)).mul(gap).min(1);
  const m = tankMaterial({
    name: 'mosscoat', color: col, roughness: mix(float(0.85), float(0.5), lift.min(1)), specular: lift.mul(0.55).min(0.6), ao,
    normal: relief(tx.x.mul(exp2(coarse.mul(0.8)).mul(0.008)).add(mid.mul(0.008)).add(mound.x.mul(0.05).add(mound.z.mul(0.024)).mul(swell))),
    position: (() => {
      const a = attribute('aA', 'vec4'), k = attribute('iSeed', 'vec4').x, tall = mix(mix(float(0.012), a.y.mul(0.016).add(0.018), smoothstep(0.36, 0.44, a.z)), float(0.042), smoothstep(0.58, 0.66, a.z));
      const q = positionLocal.add(attribute('normal', 'vec3').mul(k.mul(tall).mul(tufts(halfPixel(positionLocal).mul(2)).mul(0.45).add(1)).mul(a.x.mul(0.8).add(0.2)))).toVar();
      return pressed(vec3(q.x, q.y.sub(k.mul(k).mul(0.004)), q.z).add(draught(U.time.mul(PACE), q.x.mul(0.9).add(q.z.mul(0.7))).mul(k.mul(0.0025))), roomNode(positionGeometry).max(0.014)); // on the soil face: in front of the soil, behind the leaves
    })(),
    // Shoot tips scatter light sideways: a soft rim where the cushion turns away from the eye.
    translucency: col.mul(mix(vec3(1.25, 1.15, 0.5), vec3(1.2, 1.1, 0.85), natural)).mul(s.mul(0.3).add(rim.mul(rim).mul(lift.min(1)).mul(brow.mul(-0.7).add(0.9)))),
    mask: select(s0.lessThan(0.01), film, stays.and(tx.x.mul(mix(clump.mul(0.6).add(0.5), float(1), feather)).greaterThan(s.mul(0.72).add(0.02).add(sparse)))),
  });
  // In shadow maps the mat is one closed sheet a millimetre under its surface: no noise, and no shadow of the moss on itself.
  m.castShadowPositionNode = pressed(positionLocal.sub(attribute('normal', 'vec3').mul(0.012)), roomNode(positionGeometry).max(0.014));
  m.maskShadowNode = A.x.greaterThan(mx_noise_float(positionWorld.mul(9)).mul(0.4).add(0.42));
  return m;
}
