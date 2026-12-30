// The water as a participating medium, plus every light term that depends on where a point sits in the tank.
import { Vector3, Texture, Data3DTexture, RGBAFormat, HalfFloatType, LinearFilter, ClampToEdgeWrapping, DataUtils } from 'three/webgpu';
import { Fn, If, min, vec2, vec3, vec4, float, texture, texture3D, positionWorld, smoothstep, max, mix, exp, select, normalWorld, step, sin, cos, dot, luminance } from 'three/tsl';
import { TANK, HALF, WATER_Y, LAMPS, FILTER } from '../config.js';
import { SCAPE } from '../scapes/index.js';
import { U } from './env.js';
import { vApparent, waterEntry } from './optics.js';

// ---- Light volume: directional-ish sky visibility and bounce, baked per layout (see lightvolume.js) ----
export const VOL = { x: 96, y: 44, z: 36 };
const volume = (v) => Object.assign(new Data3DTexture(new Uint16Array(VOL.x * VOL.y * VOL.z * 4).fill(DataUtils.toHalfFloat(v)), VOL.x, VOL.y, VOL.z), { format: RGBAFormat, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, wrapR: ClampToEdgeWrapping, unpackAlignment: 1, needsUpdate: true });
export const volumeTex = volume(1), lampVolumeTex = volume(0);
const toVol = (p) => p.add(vec3(HALF.x, 0, HALF.z)).div(vec3(TANK.w, TANK.h, TANK.d));
/** rgb: bounced, tinted light per unit of sky light. a: plain sky visibility. */
export const sampleVolume = (p) => texture3D(volumeTex, toVol(p)).level(0);
/** rgb: lamp light after bouncing off sand, leaves and stone, per unit of key light. */
export const sampleLampBounce = (p) => texture3D(lampVolumeTex, toVol(p)).level(0).rgb;

const OPEN = !!SCAPE.openSea; // seen from inside the liquid there are no walls behind the panes, only more of it
const WASH_TOP = SCAPE.washTop ?? 0.7; // how far above the surface the glow behind the water still shows, seen through air alone
export const depthBelow = (p) => max(float(WATER_Y).sub(p.y), 0);
export const extinction = U.absorb.add(U.scatter);
export const transmit = (len) => exp(extinction.mul(len).negate());

// ---- Caustics: two focus depths packed in one texture, set by caustics.js ----
export const causticTexture = texture(new Texture());
export const setCausticTexture = (t) => { causticTexture.value = t; };
export const causticAt = Fn(([p, l]) => {
  const d = depthBelow(p);
  // Slide back up the refracted light direction to the surface point the light came through.
  const h = l.xz.div(1.333).toVar();
  const wl = vec3(h.x, 0, h.y).div(float(1).sub(h.dot(h)).sqrt()).toVar();
  const s = p.xz.sub(wl.xz.mul(d)).div(vec2(TANK.w, TANK.d)).add(0.5).toVar();
  const rim = s.sub(0.5).abs().toVar();
  const inMap = smoothstep(0.497, 0.485, rim.x).mul(smoothstep(0.495, 0.465, rim.y));
  s.assign(s.clamp(0.004, 0.996));
  const k = d.div(WATER_Y).clamp(0, 1).toVar();
  // Moonlight draws only the broad, slow ripples. And a lamp has a width, a spot a smaller one: fine lines near the surface, soft ones on the ground.
  const lod = U.moon.mul(3.2), lodFar = max(lod, d.mul(LAMPS.aim ? 0.12 : 0.19).min(1.4));
  const near = causticTexture.sample(vec2(s.x, s.y.mul(0.5))).level(lod).rgb;
  const far = causticTexture.sample(vec2(s.x, s.y.mul(0.5).add(0.5))).level(lodFar).rgb;
  const c = mix(vec3(1), mix(near, far, smoothstep(0.35, 0.95, k)), smoothstep(0.0, 0.3, k));
  return mix(vec3(1), c, U.caustic.mul(inMap)).max(0.12);
}).setLayout({ name: 'causticAt', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }, { name: 'l', type: 'vec3' }] });

export const lampPos = LAMPS.x.map((x, i) => new Vector3(x, LAMPS.y, LAMPS.zs?.[i] ?? LAMPS.z));
const inFootprint = (p) => p.x.abs().lessThan(HALF.x + 0.02).and(p.z.abs().lessThan(HALF.z + 0.02));
const MOON = [0.18, 1.1, 0.25]; // at night the middle lamp is the moon, so light and shadow have one direction
const K = 60; // pendants are wide, so their light falls off more gently than from a point
/** Share of U.keyColor that lamp i sends to p: spread of the reflector, distance, and the water crossed on the way with its caustics. */
export const lampAt = LAMPS.x.map((_, i) => Fn(([p]) => {
  const L = vec3(lampPos[i]), v = p.sub(L).toVar(), dist = v.length().toVar(), l = v.div(dist).toVar();
  let spread0 = (LAMPS.aim ? float(1) : l.y.negate().max(0).pow(1.6)).mul((112 + K) / 1).div(dist.mul(dist).add(K));
  if (LAMPS.aim) { const a = new Vector3(...LAMPS.aim[i]).sub(lampPos[i]).normalize(), [ci, co] = LAMPS.cone[i]; const s = l.dot(vec3(a)).max(0); spread0 = spread0.mul(smoothstep(co, ci, s)).mul(vec3(...LAMPS.tint[i])); }
  const spread = spread0;
  const breath = sin(U.time.mul(0.031 + i * 0.007).add(i * 2)).mul(0.04).add(1);
  const out = vec3(1).toVar();
  If(p.y.lessThan(WATER_Y), () => {
    If(inFootprint(p), () => {
      const d = depthBelow(p);
      out.assign(transmit(d.mul(1.1)).mul(causticAt(p, l)).mul(0.96));
    }).Else(() => {
      // Outside the tank: light that came through the water arrives green, dancing and a little weaker.
      const e = waterEntry(L, l), t0 = max(e.x, max(e.y, e.z)), t1 = min(e.w, dist), len = t1.sub(t0).max(0);
      out.assign(select(len.greaterThan(0.01), transmit(len.mul(1.3)).mul(mix(vec3(1), causticAt(L.add(l.mul(t1)), l), 0.7)).mul(0.8), vec3(1)));
    });
  });
  return out.mul(spread).mul(breath).mul(mix(float(LAMPS.power[i]), MOON[i], U.moon));
}).setLayout({ name: `lampAt${i}`, type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] }));
export const windowAt = Fn(([p]) => select(inFootprint(p), transmit(depthBelow(p).mul(1.7).add(select(p.y.lessThan(WATER_Y), float(HALF.x).sub(p.x).max(0).mul(0.5), 0))), vec3(1)));

/** What the water leaves of light from the open top on its way down to p. */
export const skyDown = (p) => select(inFootprint(p), transmit(depthBelow(p).mul(1.25)), vec3(1));

/** Diffuse light arriving at a surface point with world normal n. */
export const ambientAt = Fn(([p, n]) => {
  const v = sampleVolume(p.add(n.mul(0.22))).toVar();
  const d = depthBelow(p);
  const up = n.y.mul(0.5).add(0.5);
  const sky = U.skyColor.mul(transmit(d.mul(1.25))).mul(v.a.mul(up.mul(0.8).add(0.2)));
  const bounce = U.skyColor.mul(v.rgb).mul(transmit(d.mul(1.4))).mul(0.55);
  const inScatter = U.fogColor.mul(U.skyColor).mul(step(0.001, d)).mul(v.a.mul(0.5).add(0.12)).mul(0.35);
  // Taken a little way out along the normal, so a face picks up the colour of what it looks at.
  const lamp = U.keyColor.mul(sampleLampBounce(p.add(n.mul(0.4)))).mul(U.gi).mul(0.6 / Math.PI);
  // The room lights what stands close behind a pane and faces it, so the tank can be looked at from every side.
  const gx = p.x.mul(n.x.sign()).sub(HALF.x), gz = p.z.mul(n.z.sign()).sub(HALF.z), wetTo = (g) => select(d.greaterThan(0), transmit(g.negate().max(0)), vec3(1)); // the way from the pane to here, through water below the surface
  const pane = wetTo(gx).mul(n.x.abs().mul(exp(gx.div(2.5)))).add(wetTo(gz).mul(n.z.abs().mul(exp(gz.div(2.5)))));
  // Behind the back and beside the ends stand soft lamps, a little above the eye. Their light wraps round what it meets and is lost within
  // a hand's breadth, so from the front only a rim of it shows.
  const soft = (l, d) => n.dot(vec3(...l)).add(0.3).div(1.3).max(0).mul(exp(d.div(-1.8))).mul(wetTo(d.negate()));
  const fill = soft([0.28, 0.5, -0.82], p.z.add(HALF.z).max(0)).add(soft([0.82, 0.5, -0.28], float(HALF.x).sub(p.x).max(0))).add(soft([-0.82, 0.5, -0.28], p.x.add(HALF.x).max(0)));
  return sky.add(bounce).add(lamp).add(inScatter).add(U.roomColor.mul(skyDown(p).mul(float(1).sub(up.mul(0.4))).add(pane.mul(24)))).add(U.fillColor.mul(fill));
}).setLayout({ name: 'ambientAt', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }, { name: 'n', type: 'vec3' }] });

/** Light scattered towards the eye along a stretch of water that ends at p, without the shafts (those come from the volumetric pass).
 *  It gathers with the way and takes the colour of the tank's own water, so far things turn paler in clear water and darker and redder in brown water. */
export const inscatter = Fn(([p, len]) => {
  const d = depthBelow(p);
  const src = mix(U.fogColor, vec3(0.28), 0.25).mul(U.skyColor.add(U.keyColor.mul(0.1))).mul(transmit(d.mul(0.8)));
  return src.mul(U.veil).mul(vec3(1).sub(transmit(len))).div(extinction); // haze far off has itself crossed the water in front of it
}).setLayout({ name: 'inscatter', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }, { name: 'len', type: 'float' }] });
/** What a mirror shows where nothing stands in it: the water up to the next wall, along R from the point p that lies `len` from the eye. w: that way. */
export const openWater = Fn(([p, R, len]) => {
  const s = min(p, vec3(HALF.x, WATER_Y, HALF.z).sub(0.001)).add(R.mul(0.002)), on = waterEntry(s, R).w.max(0);
  return vec4(inscatter(s.add(R.mul(on)), len.add(on)), on);
});
/** Applies the water between the eye and this fragment. */
export const throughWater = Fn(([rgb]) => {
  const len = select(positionWorld.y.lessThan(WATER_Y + 0.004), vApparent.w, 0);
  return rgb.mul(transmit(len)).add(inscatter(positionWorld, len));
});

/** The void is not quite empty: a dim halo stays behind the tank from every side, so dark leaves keep an outline. */
export const voidAt = Fn(([C, ray]) => {
  const l = C.length(), away = smoothstep(4, 20, l);
  const off = float(1).sub(dot(ray, vec3(0, 5, 0).sub(C).normalize())).mul(l.mul(l)).mul(0.0085);
  const halo = exp(off.mul(-1.15)).mul(away).add(float(1).sub(away).mul(0.35)).mul(U.halo);
  const tint = U.keyColor.mul(0.35).add(U.skyColor.mul(1.5)).add(U.winColor.mul(0.2)).toVar();
  const tB = float(-HALF.z - 0.3).sub(C.z).div(ray.z.min(-1e-4)), hB = C.add(ray.mul(tB)).toVar(), dB = hB.sub(U.backAt).div(U.backReach.add(vec3(0, 0, 1))).xy.toVar();
  const w = waterEntry(C, ray).toVar(), through = step(0, w.w.sub(max(w.x, max(w.y, w.z)).max(0))).toVar(), wet = through.max(U.backSky); // it is the water that glows, not the air over it
  const back = U.backPool.mul(exp(dB.dot(dB).negate())).mul(smoothstep(HALF.x + 0.2, HALF.x - 4, hB.x.abs())).add(U.backWash.mul(transmit(float(WATER_Y).sub(hB.y).max(0))).mul(smoothstep(-0.5, WATER_Y, hB.y).pow(1.6).mul(0.93).add(0.07)).mul(smoothstep(HALF.x + 0.3, HALF.x - 3, hB.x.abs()).mul(0.4).add(0.6)).mul(step(hB.y, mix(float(WASH_TOP), 0.7, through).add(WATER_Y))).mul(step(hB.x.abs(), HALF.x)));
  const inside = step(C.x.abs(), HALF.x).mul(step(C.z.abs(), HALF.z)).mul(step(C.y, WATER_Y)).toVar();
  return mix(vec3(luminance(tint)), tint, 0.6).mul(vec3(0.0030, 0.0028, 0.0026)).mul(halo.mul(0.55).add(exp(off.mul(-4.2)).mul(away).mul(1.3))).add(back.mul(step(ray.z, 0)).mul(wet).mul(OPEN ? inside.oneMinus() : 1)).add(OPEN ? U.backWash.mul(mix(vec3(SCAPE.openSea), vec3(1), U.moon)).mul(ray.y.mul(0.45).add(0.8).clamp(0.45, 1.25)).mul(inside) : vec3(0));
});

// ---- Current ----
/** Strength of the filter's jet at the surface, 1 in front of the pipe: it widens and tires along its way. */
export const jetAt = Fn(([xz]) => {
  const q = xz.sub(vec2(FILTER.x, FILTER.z)).toVar(), s = q.x.mul(FILTER.dx).add(q.y.mul(FILTER.dz)).toVar(), w = q.x.mul(-FILTER.dz).add(q.y.mul(FILTER.dx)), r = s.max(0).mul(0.22).add(0.7);
  return exp(w.mul(w).div(r.mul(r)).negate()).mul(smoothstep(-0.8, 0.3, s)).div(s.max(0).mul(0.11).add(1));
});
/**
 * Slow water velocity at p; roughly -1..1 before U.flow. The same field moves plants, motes and fish.
 * The filter drives it: a jet under the surface from the back right corner to the left, a return along the bed, eddies on top.
 */
export const currentAt = Fn(([p, t]) => {
  const a = p.x.mul(0.33).sub(t.mul(0.55)).add(p.z.mul(0.21));
  const b = p.z.mul(0.47).add(t.mul(0.37)).add(p.y.mul(0.31));
  const c = p.x.mul(0.81).add(p.y.mul(0.4)).sub(t.mul(1.13));
  const jet = jetAt(p.xz).mul(smoothstep(3.2, 6, p.y)).toVar();
  const gust = sin(t.mul(0.11).add(p.x.mul(0.12))).mul(0.35).add(0.8);
  return vec3(
    sin(a).mul(0.4).add(sin(c).mul(0.22)).add(mix(float(0.6), -0.55, smoothstep(1.5, 5.5, p.y))).sub(jet.mul(1.1)),
    cos(b.add(a)).mul(0.12),
    cos(b).mul(0.4).add(jet.mul(0.35)).add(sin(c.mul(1.3).add(1)).mul(0.22)),
  ).mul(gust).mul(U.flow);
}).setLayout({ name: 'currentAt', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }, { name: 't', type: 'float' }] });
