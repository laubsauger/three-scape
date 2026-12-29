// Leaf shading for land plants: ageing, paler undersides, veins as relief, light through the blade, wet gloss, faint air movement.
import {
  attribute, vec3, float, color, mix, smoothstep, abs, sin, cos, fract, positionLocal, positionWorld, normalWorldGeometry,
  cameraPosition, dot, normalize, cross, dFdx, dFdy, sign, varying, mx_noise_float, fwidth, exp, select, max, Fn, Loop, int, vec2, vec4, uv, floor, atan, texture, normalLocal, cameraProjectionMatrix, screenSize, screenCoordinate, interleavedGradientNoise,
} from 'three/tsl';
import { HALF } from '../config.js';
import { U } from '../core/env.js';
import { tankMaterial } from '../core/material.js';
import { bake } from '../core/bake.js';
import { hash1, hash2 } from '../core/noise.js';

/** Air movement. Same field for leaves and the drops that sit on them. */
export const breeze = (p) => {
  const t = U.time, a = p.x.mul(0.9).add(p.z.mul(0.7)), gust = sin(t.mul(0.23).sub(p.x.mul(0.25))).mul(0.45).add(0.6);
  return vec3(
    sin(t.mul(1.7).sub(a)).mul(0.6).add(sin(t.mul(3.1).add(p.y.mul(3)).add(a)).mul(0.25)),
    sin(t.mul(2.3).add(p.x.mul(2.1)).add(p.z)).mul(0.35),
    cos(t.mul(1.3).add(a.mul(1.3))).mul(0.5),
  ).mul(gust).mul(0.045);
};
/** Leaves flatten against the glass instead of passing through it, and keep their order: all of them fit into the last millimetre. */
const FILM = 0.011;
const press = (x, half) => { const d = float(half).sub(abs(x)); return sign(x).mul(float(half).sub(select(d.greaterThan(FILM), d, exp(d.sub(FILM).mul(6)).mul(FILM)))); };
const inside = (q) => vec3(press(q.x, HALF.x), q.y, press(q.z, HALF.z));
/** Sway, kept behind the glass. */
export const swayed = (flex) => inside(positionLocal.add(breeze(positionLocal).mul(flex)).toVar());
/** Half a pixel in world units at a local position (the land plants stand at the origin, so local is world). */
const halfPixel = (p) => cameraPosition.sub(p).length().div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
/** World-space relief from a height in world units. */
export const relief = (h) => {
  const N = normalize(normalWorldGeometry), dx = dFdx(positionWorld), dy = dFdy(positionWorld);
  const r1 = cross(dy, N), r2 = cross(N, dx), det = dot(dx, r1);
  const g = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det));
  return normalize(N.mul(max(abs(det), 1e-9)).sub(g));
};
/** Sway for threads: tubes swell to at least a pixel across, so a far thread stays a line instead of a row of dots. */
const thick = (flex) => {
  const w = attribute('aB', 'vec4').w, k = attribute('iSeed', 'vec4').w, r = w.mul(select(k.lessThan(0.001), 1, k));
  return swayed(flex).add(normalize(normalLocal).mul(select(w.greaterThan(0), halfPixel(positionLocal).mul(0.95).min(0.022).sub(r).max(0), 0)));
};
/** 1 where one repeat of a pattern coordinate covers several pixels, 0 where it is lost inside one. */
export const calm = (x) => smoothstep(0.75, 0.25, fwidth(x));
/** A line at x = 0 that keeps its mean brightness when it gets thinner than a pixel. */
const line = (x, w) => { const f = fwidth(x).max(1e-5); return smoothstep(f.mul(0.7).add(w), w * 0.25, abs(x)).mul(float(w).div(f).min(1)); };
/** Lines at every half repeat of x. */
const lines = (x, w) => { const f = fwidth(x).max(1e-5); return mix(float(w), smoothstep(f.mul(0.7).add(w), w * 0.25, abs(fract(x).sub(0.5))), calm(x)); };

/**
 * dark/mid/light: albedo range, young/old: age ends, back, stem, parts {2,3,4: hex}, bark: stem roughness
 * pool: part 4 is standing water, sheen: 0..1 extra wetness everywhere
 * thin: geometry with Geo.thin, hanging threads and grass
 * ragged: part 2 (the felt under moss) ends in a torn edge
 * quilt: 0..1, fine net of veins in a large leaf
 * wax: 0..1, a smooth cuticle over the veins, rim: soft light in the outline of moss cushions
 * vein: 'pinnate' | 'radial' | 'parallel' | 'fan' | 'none', veinN, veinTint, rough, trans (0..1), mask(c) -> bool, paint(col, c) -> col
 */
export function plantMaterial(o) {
  const A = varying(attribute('aA', 'vec4')), B = varying(attribute('aB', 'vec4')), S = varying(attribute('iSeed', 'vec4'));
  const u = A.x, v = A.y, au = abs(u), part = B.y, C = (h) => color(h);
  const isLeaf = part.lessThan(0.5);
  const back = dot(normalWorldGeometry, cameraPosition.sub(positionWorld)).lessThan(0);
  const n1 = mx_noise_float(positionWorld.mul(o.mottle || 9)).mul(0.5).add(0.5);
  const c = { A, B, S, u, v, au, part, back, n1 };
  const tone = fract(B.z.mul(7.13).add(S.x)).mul(0.55).add(n1.mul(0.45));
  let col = mix(C(o.dark), C(o.mid), smoothstep(0.05, 0.55, tone));
  col = mix(col, C(o.light), smoothstep(0.5, 1, tone));
  // Slow drifts of hue across a colony, then age.
  col = col.mul(mix(vec3(0.86, 0.95, 1.1), vec3(1.16, 1.03, 0.8), S.y));
  col = mix(col, C(o.young), smoothstep(0.6, 1, B.x).mul(0.7));
  col = mix(col, C(o.old || 0x7a6428), smoothstep(0.3, 0.0, B.x.add(n1.sub(0.5).mul(0.35))).mul(0.9));
  let h = float(0), vein = float(0), rib = float(0), cav = float(1);
  const N = o.veinN || 7;
  if (o.vein === 'pinnate') {
    const w = v.mul(N).sub(au.mul(o.veinSlant ?? 0.8)).toVar(), cell = fract(w.add(0.5)).sub(0.5);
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
  if (o.quilt) { // small cells between the side veins, gone before they reach pixel size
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
  all = mix(vec3(dot(all, vec3(0.25, 0.65, 0.1))), all, o.sat ?? 1.12).max(0.002).mul(vec3(1.06, 1, 0.88)).mul((o.gain ?? 0.8) * 1.25).mul(ao.mul(0.75).add(0.25)).toVar(); // the heart of a plant is dark in any light
  // A film of water breaks the gloss into wet and dry patches.
  const wet = o.thin ? float(0.4) : smoothstep(0.35, 0.75, mx_noise_float(positionWorld.mul(o.wetScale || 5).add(7)).mul(0.5).add(0.5));
  const rough = float(o.rough ?? 0.45).mul(mix(1.12, 0.62, wet.add(o.sheen ?? 0).min(1)));
  // Light through the blade: thin margins let through a bright yellow green, midrib and veins stay dark (absorption along the thickness).
  const t = float(o.trans ?? 0.4), thickness = float(0.95).sub(au.mul(au).mul(0.6)).add(rib.mul(2.2)).add(vein.mul(1.1)).toVar();
  const hue = all.div(max(all.x, max(all.y, all.z)).add(0.01)).clamp(0.03, 1);
  let through = hue.pow(vec3(thickness.mul(0.9).add(0.3))).mul(exp(thickness.mul(-1.05))).mul(vec3(1.12, 1.05, 0.62)).mul(t).mul(0.62);
  if (o.rim) { const e = abs(dot(normalize(normalWorldGeometry), normalize(cameraPosition.sub(positionWorld)))).oneMinus(); through = through.mul(e.mul(e).mul(o.rim).add(0.6)); }
  return tankMaterial({
    name: o.name, color: all,
    roughness: select(part.sub(4).abs().lessThan(0.5).and(o.pool ? true : false), 0.04, select(isLeaf, select(back, rough.add(0.3), rough), select(part.sub(2).abs().lessThan(0.5), float(o.partRough ?? 0.5), float(o.stemRough ?? 0.5)))).clamp(0.04, 1),
    specular: o.specular ? float(o.specular) : mix(float(0.05), float(o.gloss ?? 1), ao),
    normal: o.vein && o.vein !== 'none' ? relief(h.mul(select(isLeaf, 1, 0)).mul(S.w).mul(o.relief ?? 0.5)) : undefined,
    position: o.thin ? thick(attribute('aA', 'vec4').z.mul(attribute('iSeed', 'vec4').w)) : swayed(attribute('aA', 'vec4').z.mul(attribute('iSeed', 'vec4').w)),
    clearcoat: o.wax ? select(isLeaf.and(back.not()), float(o.wax), 0) : undefined, clearcoatRoughness: o.wax ? mix(float(0.2), float(0.07), wet) : undefined,
    translucency: through.mul(select(part.lessThan(0.5).or(part.greaterThan(1.5)), 1, 0.05)).mul(ao.mul(0.6).add(0.4)),
    ao, mask: o.thin ? kept : o.mask || o.ragged ? isLeaf.and(o.mask ? o.mask(c) : true).or(part.greaterThan(0.5).and(o.ragged
      ? part.sub(2).abs().greaterThan(0.5).or(v.lessThan(mx_noise_float(positionWorld.mul(38)).mul(0.45).add(0.82))) : true)) : undefined,
  });
}
/** Dense moss seen between the needles: a dark felt of tiny shoots. */
export const felt = (deep, high) => () => {
  const px = fwidth(positionWorld).length(), n = mx_noise_float(positionWorld.mul(75)).mul(0.6).mul(smoothstep(0.011, 0.004, px)).add(mx_noise_float(positionWorld.mul(170)).mul(0.6).mul(smoothstep(0.005, 0.002, px)));
  // From far off the gaps between the shoots close: the felt takes the colour of the moss.
  return mix(mix(color(deep), color(high), smoothstep(-0.25, 0.65, n)), color(high).mul(1.35), smoothstep(0.007, 0.016, px));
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
      Loop({ start: int(0), end: int(30), condition: '<', name: 'fk' }, ({ fk: k }) => {
        const o = vec2(float(x), float(y)), c = i.add(o).add(per).mod(per).add(float(k).mul(11.7)).toVar(), q = hash1(c.add(3.3)).toVar();
        const d = f.sub(o).sub(hash2(c)).toVar(), a = q.mul(6.2832), g = d.x.mul(cos(a)).add(d.y.mul(sin(a))).add(0.1).toVar(), b = abs(d.y.mul(cos(a)).sub(d.x.mul(sin(a)))).toVar();
        const t = g.div(0.95).toVar(), wide = float(0.17).mul(t.oneMinus()).mul(smoothstep(0, 0.18, t)).toVar();
        const comb = cos(g.sub(b.mul(0.9)).mul(72)).mul(0.5).add(0.5), stem = smoothstep(0.022, 0.006, b);
        const inside = t.greaterThan(0).and(t.lessThan(1)).and(b.lessThan(wide));
        const h = select(inside, max(comb.mul(0.75).add(0.15).mul(b.div(wide.max(0.001)).mul(-0.4).add(1)), stem.mul(0.9)).mul(q.mul(0.5).add(0.5)), 0).toVar();
        best.assign(h.greaterThan(best.x).select(vec3(h, q, t), best));
      });
    });
  });
  return vec4(best.x.max(0.2), best.yz, 1);
})(), { name: 'moss fronds' });

/**
 * The continuous moss body: shell k of n is drawn as instance with iSeed.x = k / n; the shoots thin out towards the tips.
 * aA.z picks the species: flat feather moss below 0.4, cushion moss in the middle, hair-cap above 0.62.
 */
export function coatMaterial(renderer, shells) {
  const A = varying(attribute('aA', 'vec4')), s0 = varying(attribute('iSeed', 'vec4')).x, n = abs(normalWorldGeometry), stars = shoots(renderer), flat = fronds(renderer);
  const lying = n.y.greaterThan(n.x.max(n.z)), side = n.x.greaterThan(n.z);
  const tri = (t, k) => { const q = positionWorld.mul(k); return select(lying, texture(t, q.xz), select(side, texture(t, q.zy), texture(t, q.xy))); };
  // A shell is a slab, not a sheet: each pixel samples another depth of it and temporal AA blends them, which hides the steps.
  const dither = fract(interleavedGradientNoise(screenCoordinate.xy).add(fract(U.time.mul(37.17)))).toVar();
  const s = s0.add(dither.sub(0.5).mul(1.4 / shells).mul(select(s0.lessThan(0.01), 0, 1))).toVar();
  const big = mx_noise_float(positionWorld.mul(0.9)).toVar(), mid = mx_noise_float(positionWorld.mul(4.3)).toVar(), fine = mx_noise_float(positionWorld.mul(19)).toVar();
  const sp = A.z.add(fine.mul(0.09)).add(mid.mul(0.06)), feather = smoothstep(0.42, 0.38, sp).toVar(), hair = smoothstep(0.6, 0.65, sp).toVar();
  const shoot = mix(tri(stars, 2.7), tri(flat, 1.6), feather);
  // Far away the shoots close into one carpet; the grain must stay, or moss turns into felt cloth.
  const soft = smoothstep(0.012, 0.055, fwidth(positionWorld).length()).toVar();
  const tx = mix(shoot.xyz, vec3(0.55, 0.5, 0.5), soft.mul(0.55)).toVar();
  // The mat frays: islands at the border, bark showing through wherever it is thin.
  const clump = tri(stars, 0.47).x.mul(1.5).min(1).toVar();
  const bound = mid.mul(0.55).add(mx_noise_float(positionWorld.mul(9)).mul(0.5)).add(fine.mul(0.35)).add(0.3).clamp(0.05, 0.93).toVar(), fray = A.x.greaterThan(bound);
  // Beyond the mat a dark film of young shoots and rhizoids thins out into bark and stone.
  const film = A.x.mul(2.4).add(fine.mul(0.7)).add(mid.mul(0.5)).greaterThan(dither);
  const lift = s.mul(0.5).add(tx.x.mul(0.65)).toVar();
  const leaf = (deep, body, tip) => mix(mix(color(deep), color(body), smoothstep(0.05, 0.6, lift)), color(tip), smoothstep(0.55, 1.1, lift.add(tx.y.sub(0.5).mul(0.35))));
  let c = mix(leaf(0x10180b, 0x3a5528, 0x71894c), leaf(0x12180a, 0x43562a, 0x7c8a4a), smoothstep(-0.18, 0.22, big));
  c = mix(c, leaf(0x1a2410, 0x3d5026, 0x68793c).mul(mix(float(0.42), float(1), smoothstep(0.05, 0.4, lift))), feather);
  c = mix(c, leaf(0x0c140b, 0x2c4527, 0x5d7a48), hair);
  const mat = c.mul(mid.mul(0.4).add(0.88)).mul(A.w.mul(0.75).add(0.25)).mul(mix(clump.mul(0.7).add(0.45), float(0.95), feather.max(soft.mul(0.7)))).mul(normalWorldGeometry.y.mul(0.3).add(0.78)).mul(smoothstep(-0.05, 0.4, A.x.sub(bound)).mul(0.4).add(0.6)).mul(fine.mul(0.35).add(1));
  const lively = mix(vec3(dot(mat, vec3(0.25, 0.65, 0.1))), mat, 1.1).max(0.002).mul(vec3(1.03, 1, 0.9));
  const col = mix(mix(color(0x1b150c), color(0x28300f), fine.add(0.5).clamp(0, 1)), lively, smoothstep(-0.24, 0.1, A.x.sub(bound))).toVar();
  const ao = A.w.max(feather.mul(0.8)).mul(lift.mul(0.75).add(0.3)).mul(clump.max(soft).mul(0.5).add(0.55)).min(1);
  const rim = abs(dot(normalize(normalWorldGeometry), normalize(cameraPosition.sub(positionWorld)))).oneMinus().toVar();
  return tankMaterial({
    name: 'mosscoat', color: col, roughness: mix(float(0.85), float(0.5), lift.min(1)), specular: lift.mul(0.55).min(0.6), ao,
    normal: relief(tx.x.mul(0.008).add(mid.mul(0.008))),
    position: (() => {
      const a = attribute('aA', 'vec4'), k = attribute('iSeed', 'vec4').x, tall = mix(mix(float(0.012), a.y.mul(0.016).add(0.018), smoothstep(0.36, 0.44, a.z)), float(0.042), smoothstep(0.58, 0.66, a.z));
      const q = positionLocal.add(attribute('normal', 'vec3').mul(k.mul(tall).mul(a.x.mul(0.8).add(0.2)))).toVar();
      return inside(vec3(q.x, q.y.sub(k.mul(k).mul(0.004)), q.z).add(breeze(q).mul(k.mul(0.14))));
    })(),
    // Shoot tips scatter light sideways: a soft rim where the cushion turns away from the eye.
    translucency: col.mul(vec3(1.25, 1.15, 0.5)).mul(s.mul(0.3).add(rim.mul(rim).mul(lift.min(1)).mul(0.9))),
    mask: select(s0.lessThan(0.01), film, fray.and(tx.x.mul(mix(clump.mul(0.6).add(0.5), float(1), feather)).greaterThan(s.mul(0.72).add(0.02)))),
  });
}
