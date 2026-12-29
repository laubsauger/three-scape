// Skin, eyes and fins. Everything is evaluated from the fish's rest pose, so patterns stay glued while it bends.
import {
  Fn, vec2, vec3, vec4, float, color, varying, attribute, mix, smoothstep, abs, sin, cos, exp, dot, cross, normalize, floor, fract, max, min, fwidth,
  normalWorldGeometry, positionWorld, cameraPosition, select, sqrt, pow, length, hash, saturate, luminance, sign, step,
} from 'three/tsl';
import { PIVOT, PART, DOME, eyeFrame } from './fishmesh.js';
import { multi } from './rig.js';
import { ambientAt } from '../core/medium.js';
import { platelets } from './guanine.js';
import { n3 } from './noise.js';

const gauss = (x, c, w) => exp(x.sub(c).div(w).pow2().negate());
const box = (x, a, b, e) => smoothstep(a - e, a + e, x).mul(smoothstep(b + e, b - e, x));
/** Distance from (s, y) to the line between two points, for painted stripes. */
const toLine = (s, y, a, b, c, d) => { const p = vec2(s.sub(a), y.sub(b)), v = vec2(c - a, d - b); return length(p.sub(v.mul(dot(p, v).div(v.dot(v)).clamp(0, 1)))); };

/** Overlapping scales. Returns { grad: vec2 (tailward, around), rim, id } with everything faded out before it can alias. */
export const scales = (s, arc, count) => {
  const a = s.mul(count).toVar(), b = arc.mul(count * 0.9).toVar();
  const row = floor(a.mul(2)).toVar();
  const cell = (r) => {
    const off = fract(r.mul(0.5)); // 0 or 0.5
    const col = floor(b.sub(off).add(0.5));
    return vec4(a.sub(r.mul(0.5)), b.sub(col).sub(off), r, col);
  };
  const c0 = cell(row).toVar(), c1 = cell(row.add(1)).toVar();
  const c = select(length(c0.xy).lessThan(0.5), c0, c1).toVar();
  const r = length(c.xy);
  const px = max(fwidth(a), fwidth(b));
  const keep = smoothstep(0.5, 0.2, px).toVar();
  const rim = smoothstep(0.36, 0.49, r).mul(smoothstep(-0.05, 0.25, c.x)).mul(keep).toVar();
  return { grad: vec2(c.x.mul(0.9).add(rim.mul(0.55)), c.y.mul(0.9)).mul(keep), rim, id: hash(c.z.mul(57).add(c.w.mul(131)).add(9000)), keep, r };
};

// Each skin returns { c albedo, r roughness, m metalness, mir: silver that mirrors the water around it, gp: guanine platelets (reflected wavelength
// at normal incidence in nm, colour purity, soft lobe, sparkle), lift: how far they lean towards the lamps, thru: light let through thin flesh, up: tilt of
// the platelets towards the lamps, relief }. Albedos stay under about 0.4: midday is exposed for wood and leaves.
const SKIN = {
  cardinal(x) {
    const { s, y, sc, light, V, N, seed } = x;
    const back = mix(vec3(0.014, 0.016, 0.007), vec3(0.02, 0.021, 0.009), sc.id);
    const c = mix(vec3(0.13, 0.125, 0.115), vec3(0.05, 0.04, 0.024), smoothstep(-0.06, 0.03, y)).toVar();
    c.assign(mix(c, back, smoothstep(0.055, 0.085, y)));
    // Red runs from the gill cover to the tail base and swallows the belly behind the anus.
    const lower = mix(-0.075, -0.13, smoothstep(0.36, 0.56, s));
    const red = smoothstep(lower.sub(0.02), lower.add(0.02), y).mul(smoothstep(0.034, 0.02, y)).mul(smoothstep(0.17, 0.27, s)).mul(smoothstep(1.03, 0.97, s)).toVar();
    const redC = mix(vec3(0.2, 0.0009, 0.0009), vec3(0.23, 0.0014, 0.001), sc.id);
    c.assign(mix(c, mix(vec3(0.13, 0.05, 0.04), redC, light.mul(0.6).add(0.4)), red.mul(light.mul(0.3).add(0.7))));
    const w = smoothstep(0.055, 0.15, s).mul(smoothstep(0.95, 0.8, s)).mul(smoothstep(0.004, 0.02, fwidth(y)).mul(0.006).add(0.0245));
    const cy = y.sub(0.045).add(s.sub(0.45).mul(s.sub(0.45)).mul(0.04));
    const stripe = smoothstep(w.add(0.004), w.sub(0.004), abs(cy)).mul(step(0.002, w)).toVar();
    c.assign(mix(c, vec3(0.006, 0.012, 0.03), stripe));
    const sil = smoothstep(0.03, -0.03, y).mul(red.oneMinus()).toVar();
    // Glassy belly: the silver bladder and the dark gut lie under the skin and slide against it as you move.
    const in1 = x.deep(0.045), glass = smoothstep(-0.035, -0.075, y).mul(smoothstep(0.2, 0.27, s)).mul(smoothstep(0.66, 0.5, s)).mul(red.oneMinus()).toVar();
    const gut = smoothstep(1.1, 0.6, length(vec2(in1.x.sub(0.33).div(0.075), in1.y.add(0.078).div(0.028)))), egg = smoothstep(1.05, 0.7, length(vec2(in1.x.sub(0.43).div(0.06), in1.y.add(0.06).div(0.03))));
    c.assign(mix(c, mix(mix(vec3(0.10, 0.075, 0.055), vec3(0.045, 0.022, 0.014), gut), vec3(0.24, 0.23, 0.2), egg.mul(0.7)), glass.mul(0.5)));
    const lam = mix(450, 580, light).add(sc.id.sub(0.5).mul(9)).add(seed.sub(0.5).mul(12)); // at night the stacks close up and the stripe sinks into violet
    const gp = vec4(mix(560, lam, smoothstep(0, 0.12, stripe)), smoothstep(0, 0.12, stripe).mul(0.85).add(0.15), stripe.mul(0.4).mul(light.mul(0.75).add(0.25)).add(sil.mul(0.07)).add(red.mul(0.015)), stripe.mul(1.5).add(sil.mul(0.5)).add(red.mul(0.16)));
    const tail = smoothstep(0.8, 1.02, s);
    return { c, gp, lift: stripe.mul(0.5).add(0.5), thru: mix(vec3(0.16, 0.13, 0.1).mul(glass), vec3(0.12, 0.004, 0.003), tail.mul(0.8)), r: mix(float(0.44), 0.3, sil), m: float(0), mir: sil.mul(0.35).mul(glass.oneMinus()), up: float(0.16).add(red.mul(0.12)), relief: mix(float(0.16), 0.07, stripe) };
  },
  rummynose(x) {
    const { s, y, sc, light, mood } = x;
    const c = mix(vec3(0.115, 0.12, 0.115), vec3(0.046, 0.054, 0.04), smoothstep(-0.08, 0.01, y)).toVar();
    c.assign(mix(c, vec3(0.022, 0.025, 0.009), smoothstep(0.02, 0.085, y)));
    c.assign(mix(c, vec3(0.2, 0.24, 0.12), gauss(y, 0.022, 0.009).mul(smoothstep(0.25, 0.4, s)).mul(0.6))); // green-gold line
    // Clear flesh: the silver sac over the guts ends mid-body, behind it the spine shows as a dark thread.
    const sac = smoothstep(0.52, 0.42, s.add(y.mul(0.5))).mul(smoothstep(0.045, 0.0, y)).toVar(), clear = sac.oneMinus().mul(smoothstep(0.09, 0.04, y)).toVar();
    c.assign(mix(c, vec3(0.05, 0.058, 0.04), clear.mul(0.65))); c.mulAssign(gauss(y, 0.008, 0.007).mul(clear).mul(0.45).oneMinus());
    c.mulAssign(sc.id.mul(0.3).add(0.82));
    const edge = s.sub(0.225).add(abs(y).mul(0.25)).add(sc.id.sub(0.5).mul(0.03));
    const red = smoothstep(0.05, -0.035, edge).toVar();
    const vivid = light.mul(0.5).add(0.5).mul(mix(float(1), 0.35, mood)).toVar();
    c.assign(mix(c, mix(vec3(0.17, 0.085, 0.06), vec3(0.24, 0.004, 0.004), vivid), red.mul(vivid.mul(0.3).add(0.68))));
    c.assign(mix(c, vec3(0.006), smoothstep(0.91, 0.975, s).mul(gauss(y, 0, 0.03)).mul(0.95)));
    const sil = smoothstep(0.075, 0.03, y).mul(red.oneMinus()).mul(sac.mul(0.6).add(0.4)).toVar();
    const in1 = x.deep(0.05), rib = smoothstep(0.35, 0.05, abs(fract(in1.x.mul(38).add(abs(in1.y).mul(9))).sub(0.5))).mul(smoothstep(0.5, 0.2, fwidth(s.mul(38)))); // ribs and vertebrae in the clear half
    c.mulAssign(rib.mul(clear).mul(smoothstep(0.06, 0.02, abs(in1.y))).mul(0.3).oneMinus());
    const gp = vec4(sc.id.mul(90).add(525), float(0.28).add(gauss(y, 0.022, 0.012).mul(0.5)), sil.mul(0.11).add(gauss(y, 0.022, 0.01).mul(0.22)), sil.mul(1.6).add(red.mul(0.12)));
    return { c, gp, thru: vec3(0.3, 0.32, 0.18).mul(clear).mul(red.oneMinus()).mul(0.14), r: mix(float(0.44), 0.27, sil), m: sil.mul(0.45), mir: sil.mul(mix(0.12, 0.8, smoothstep(-0.1, 0.045, y))).mul(n3(s.mul(9), y.mul(16), x.seed.mul(31)).mul(0.5).add(0.8)), up: float(0.1), relief: float(0.2), rim: 0.38 };
  },
  // Cockatoo dwarf cichlid. mood: 0 calm, up to 1 frightened (bars), down to -1 brood dress. The female is dull yellow and turns lemon yellow with ink black marks.
  ram(x) {
    const { s, y, arc, sc, light, mood, seed, female } = x;
    const brood = mood.negate().clamp(0, 1).toVar(), stress = mood.max(0).max(light.oneMinus().mul(0.5)).toVar(), dress = female.mul(brood).toVar();
    const cloud = n3(s.mul(7), y.mul(8), seed.mul(11)).toVar(), fine = n3(s.mul(46), y.mul(46), seed.mul(5)).toVar(), dust = n3(s.mul(150), arc.mul(150), seed.mul(3)).toVar();
    const up = y.add(cloud.mul(0.018)).toVar();
    // Male: olive back, blue-grey flank, buff belly, yellow lower face.
    const he = mix(vec3(0.115, 0.092, 0.042), vec3(0.06, 0.074, 0.064), smoothstep(0.32, 0.8, s.add(cloud.mul(0.08)))).toVar();
    he.assign(mix(he, vec3(0.19, 0.135, 0.05), smoothstep(-0.035, -0.12, up).mul(smoothstep(0.8, 0.5, s))));
    he.assign(mix(he, vec3(0.23, 0.135, 0.014), smoothstep(0.03, -0.05, up).mul(smoothstep(0.33, 0.18, s))));
    he.assign(mix(he, vec3(0.03, 0.028, 0.013), smoothstep(0.03, 0.12, up).mul(0.9)));
    const she = mix(mix(vec3(0.16, 0.115, 0.034), vec3(0.2, 0.145, 0.045), smoothstep(-0.02, -0.11, up)), vec3(0.29, 0.165, 0.003), dress).toVar();
    she.mulAssign(smoothstep(0.05, 0.15, up).mul(mix(float(0.65), 0.4, dress)).oneMinus());
    const c = mix(he, she, female).toVar();
    c.mulAssign(sc.id.mul(0.22).add(0.87).add(fine.mul(0.14)).add(dust.mul(0.16)));
    c.mulAssign(sc.rim.mul(mix(float(0.6), 0.28, dress)).mul(smoothstep(0.24, 0.32, s)).oneMinus()); // dark net of scale edges
    // Black: band along the flank, stripes on cheek, lore and forehead, a spot at the tail.
    const j = fine.mul(0.006).add(sc.id.sub(0.5).mul(0.007)).toVar(), pen = (d, w) => smoothstep(w + 0.004, w - 0.004, d.add(j));
    const band = pen(abs(y.sub(0.012).add(s.sub(0.6).mul(0.012))), 0.0185).mul(smoothstep(0.19, 0.22, s)).toVar();
    band.mulAssign(mix(cloud.mul(0.3).add(0.72), gauss(s, 0.47, 0.05).mul(0.9).add(0.3), dress)); // in brood dress it shrinks towards one spot
    const cheek = pen(toLine(s, y, 0.17, 0.02, 0.262, -0.098), 0.0115), lore = pen(toLine(s, y, 0.13, 0.036, 0.035, 0.006), 0.007), brow = pen(toLine(s, y, 0.165, 0.08, 0.2, 0.16), 0.0075);
    const tail = smoothstep(1.1, 0.8, length(vec2(s.sub(0.975).div(0.03), y.div(0.042))).add(fine.mul(0.15)));
    const ink = band.max(cheek.mul(0.94)).max(lore.mul(0.8)).max(brow.mul(0.75)).max(tail.mul(0.85)).toVar();
    // Three thin stripes along the belly scales mark the male, faint bars a frightened fish.
    const row = abs(fract(arc.add(0.031).div(0.0245)).sub(0.5));
    ink.assign(ink.max(smoothstep(0.2, 0.32, row).mul(box(arc, -0.104, -0.031, 0.004)).mul(box(s, 0.33, 0.72, 0.05)).mul(female.oneMinus()).mul(0.5)));
    const bars = smoothstep(0.32, 0.12, abs(fract(s.add(y.mul(0.1)).add(j).mul(8.2)).sub(0.5))).mul(smoothstep(0.24, 0.3, s)).mul(smoothstep(-0.12, -0.02, y));
    ink.assign(ink.max(bars.mul(stress.mul(0.5).add(0.08))));
    c.mulAssign(ink.mul(0.96).oneMinus());
    c.assign(mix(c, vec3(0.2, 0.1, 0.028), smoothstep(0.075, 0.03, s).mul(smoothstep(0.02, 0.0, y)).mul(0.6))); // thick pale lips
    c.mulAssign(light.mul(0.35).add(0.65));
    // Metal: blue-green on the scale centres of the male and in worm lines over his cheeks, a little gold on her.
    const worm = smoothstep(0.1, 0.02, abs(n3(s.mul(40), y.mul(40), seed.mul(13)))).mul(box(s, 0.13, 0.29, 0.015)).mul(smoothstep(0.03, -0.01, y));
    const pearl = smoothstep(0.42, 0.12, sc.r).mul(sc.keep).add(sc.keep.oneMinus().mul(0.35)).mul(sc.id.mul(0.7).add(cloud.mul(0.8)).add(0.35).clamp(0, 1)).mul(smoothstep(0.27, 0.36, s)).mul(smoothstep(0.13, 0.07, y));
    const blue = pearl.mul(0.75).max(worm).mul(light.mul(0.8).add(0.2)).mul(ink.mul(0.85).oneMinus()).mul(mix(float(1), 0.2, female)).toVar(), clearInk = ink.mul(0.9).oneMinus();
    const gp = vec4(mix(sc.id.mul(40).add(cloud.mul(24)).add(598), 720, female), mix(float(0.62), 0.4, female), blue.mul(0.075).add(0.006).mul(clearInk), blue.mul(0.75).add(0.14).mul(clearInk));
    return { c, gp, ink, lift: float(0.7), r: sc.id.mul(0.12).add(0.35), m: float(0), mir: clearInk.mul(0.03), up: float(0.08), relief: float(0.24), rim: 0.22 };
  },
  cory(x) {
    const { s, y, arc, light, seed } = x;
    // Two rows of bony plates meeting in chevrons at mid-flank.
    const body = smoothstep(0.24, 0.29, s);
    const k = s.mul(25).sub(abs(y.add(-0.015)).mul(13)).toVar();
    const f = fract(k), fw = fwidth(k), keep = smoothstep(0.5, 0.15, fw);
    const seam = max(smoothstep(0.84, 0.97, f), smoothstep(0.08, 0.0, f)).mul(body).mul(keep).toVar();
    const cream = vec3(0.27, 0.215, 0.14);
    const dark = vec3(0.018, 0.014, 0.011);
    const c = mix(cream, vec3(0.12, 0.092, 0.052), smoothstep(-0.02, 0.2, y)).toVar();
    // Flank: dark dots fused into rows. Head and back: the negative, cream dots on dark.
    const jig = n3(s.mul(21), y.mul(24), seed.mul(30)).mul(0.5);
    const rows = y.mul(24).add(jig.mul(0.9)).add(s.mul(1.5));
    const beads = sin(s.mul(118).add(floor(rows).mul(2.4)).add(jig.mul(3))).mul(0.3);
    const stripe = smoothstep(-0.18, 0.12, sin(fract(rows).mul(6.283)).add(beads).sub(0.12));
    c.assign(mix(c, dark, stripe.mul(smoothstep(0.24, 0.34, s)).mul(smoothstep(-0.085, -0.03, y))));
    const head = smoothstep(0.36, 0.25, s.add(y.mul(-0.5))).mul(smoothstep(-0.065, -0.02, y)).max(smoothstep(0.14, 0.2, y).mul(0.85)).toVar();
    const q = vec2(s.mul(38), arc.mul(38)).toVar(), i = floor(q), g = fract(q).sub(0.5);
    const h1 = hash(i.x.mul(17).add(i.y.mul(91)).add(4000)), h2 = hash(i.x.mul(29).add(i.y.mul(53)).add(7000));
    const dot1 = smoothstep(0.36, 0.24, length(g.sub(vec2(h1, h2).sub(0.5).mul(0.35)))).mul(step(0.12, h1));
    c.assign(mix(c, mix(dark, vec3(0.30, 0.25, 0.17), dot1), head));
    c.assign(mix(c, vec3(0.09, 0.12, 0.05), pow(float(1).sub(dot(x.N, x.V).abs()), 2.5).mul(0.4)));
    c.mulAssign(float(1).sub(seam.mul(0.45)));
    c.mulAssign(light.mul(0.25).add(0.75));
    return { c, r: mix(float(0.36), 0.62, seam), m: float(0), mir: float(0.05), gp: vec4(n3(s.mul(9), y.mul(9), seed.mul(9)).mul(40).add(555), 0.4, body.mul(0.05).add(0.03), 0.3), up: float(0.12), relief: float(0), g: vec2(f.sub(0.5).mul(0.42).mul(body).mul(keep), 0) };
  },
  oto(x) {
    const { s, y, arc, light, seed, N } = x;
    const mott = n3(s.mul(16), arc.mul(22), seed.mul(20).add(x.side)).toVar(), fine = n3(s.mul(70), arc.mul(70), seed.mul(9)).toVar();
    // Bony plates in rows, each row half a plate ahead of the next, with a narrow seam all round.
    const ro = arc.div(0.037).add(0.5).toVar(), row = floor(ro), pl = vec2(fract(s.mul(25).add(row.mul(0.5))), fract(ro)).toVar(), body = smoothstep(0.23, 0.27, s).toVar();
    const px = max(fwidth(s.mul(25)), fwidth(ro)), keep = smoothstep(0.45, 0.15, px).mul(body).toVar(), id = hash(floor(s.mul(25).add(row.mul(0.5))).mul(31).add(row.mul(57)).add(4000));
    const d = pl.sub(0.5).abs().toVar(), seam = smoothstep(0.38, 0.49, max(d.x, d.y)).mul(keep).toVar();
    // Olive back with darker saddles, a pale thread, the black band from snout to tail, a cream belly.
    const top = mix(vec3(0.095, 0.08, 0.038), vec3(0.042, 0.037, 0.018), smoothstep(0.03, 0.1, y)).toVar();
    top.mulAssign(smoothstep(0.1, 0.4, sin(s.mul(33).add(mott.mul(2.4))).mul(0.5).add(mott.mul(0.7))).mul(smoothstep(0.02, 0.06, y)).mul(0.5).oneMinus());
    const c = mix(vec3(0.2, 0.175, 0.125), top, smoothstep(-0.026, 0.004, y)).toVar();
    c.assign(mix(c, vec3(0.24, 0.2, 0.12), gauss(y, 0.026, 0.005).mul(smoothstep(0.97, 0.8, s)).mul(0.65)));
    c.mulAssign(id.mul(0.22).mul(keep).add(0.89).add(fine.mul(0.16)).add(mott.mul(0.12)));
    const band = smoothstep(0.0185, 0.012, abs(y.sub(0.002)).add(fine.mul(0.0035)).add(mott.mul(0.004))).toVar();
    c.assign(mix(c, vec3(0.009, 0.007, 0.005), band.mul(0.94)));
    c.assign(mix(c, vec3(0.012, 0.009, 0.006), smoothstep(1.1, 0.8, length(vec2(s.sub(0.975).div(0.04), y.div(0.036)))).mul(0.9)));
    c.mulAssign(seam.mul(0.28).oneMinus()); c.mulAssign(light.mul(0.2).add(0.8));
    const under = smoothstep(-0.55, -0.85, N.y);
    return { c, id, gp: vec4(mott.mul(40).add(640), 0.3, body.mul(0.012).add(0.006), 0.16), thru: vec3(0.075, 0.066, 0.052).mul(smoothstep(-0.02, -0.04, y)), r: mix(float(0.42), 0.6, under).add(seam.mul(0.12)), m: float(0), up: float(0.05), relief: float(0),
      g: pl.sub(0.5).mul(vec2(0.12, 0.09)).add(vec2(smoothstep(0.4, 0.5, pl.x).mul(0.16), 0)).mul(keep).add(vec2(fine, mott).mul(0.05)) };
  },
  hatchet(x) {
    const { s, y, sc, light, seed } = x;
    const c = mix(vec3(0.06, 0.057, 0.05), vec3(0.045, 0.04, 0.028), smoothstep(-0.35, -0.05, y)).toVar();
    c.assign(mix(c, vec3(0.045, 0.036, 0.017), smoothstep(-0.03, 0.022, y)));
    c.mulAssign(sc.id.mul(0.2).add(0.8));
    const nz = n3(s.mul(9), y.mul(9), seed.mul(17)).mul(0.055).add(n3(s.mul(34), y.mul(34), seed.mul(7)).mul(0.022)).toVar();
    // Bands run down and forward to the keel.
    const d = s.add(y.mul(0.38)).add(nz);
    const bands = max(gauss(d, 0.18, 0.02), max(gauss(d, 0.31, 0.034), max(gauss(d, 0.47, 0.03), gauss(s.add(nz), 0.72, 0.026).mul(0.8)))).mul(smoothstep(-0.01, -0.05, y));
    const mar = smoothstep(0.3, 0.75, bands).max(smoothstep(0.35, 0.7, n3(s.mul(17), y.mul(13), seed.mul(3).add(4))).mul(0.7).mul(smoothstep(-0.03, -0.09, y)));
    c.assign(mix(c, vec3(0.007, 0.006, 0.004), mar.mul(0.93)));
    c.assign(mix(c, color(0x2b2419), gauss(y, -0.013, 0.008).mul(smoothstep(0.24, 0.3, s)).mul(0.8)));
    c.assign(mix(c, vec3(0.36, 0.28, 0.1), gauss(y, 0.006, 0.007).mul(smoothstep(0.2, 0.27, s))));
    c.mulAssign(light.mul(0.15).add(0.85));
    const sil = mar.oneMinus().mul(smoothstep(0.02, -0.02, y));
    const gp = vec4(n3(s.mul(4), y.mul(6), seed.mul(5)).mul(60).add(sc.id.mul(26)).add(520), 0.3, sil.mul(0.2), sil.mul(2.1).add(gauss(y, 0.006, 0.007).mul(0.8)));
    return { c, gp, lift: float(0.55), r: mix(float(0.45), 0.29, sil), m: sil.mul(0.35), mir: sil.mul(mix(0.06, 0.42, smoothstep(-0.36, -0.03, y))).mul(n3(s.mul(7), y.mul(9), seed.mul(31)).mul(0.5).add(0.8)), up: float(0.08), relief: float(0.2), rim: 0.36 };
  },
};
const COUNT = { cardinal: 32, rummynose: 33, ram: 25, cory: 26, oto: 26, hatchet: 31 };
const IRIS = { // ring near the pupil, upper iris, lower iris
  cardinal: [0xcfe0d8, 0x2fb7b0, 0xb9c0b8], rummynose: [0xe8b04a, 0xb8371f, 0xc9a08a], ram: [0xf6cc62, 0xb4501c, 0xd69a3a],
  cory: [0xe8b35c, 0x7a5a30, 0xb08a50], oto: [0xe6c070, 0x7d6434, 0xc0a468], hatchet: [0xe8dca0, 0x5d5430, 0x9a9880],
};

const GN0 = (k, N) => normalize(N.add(vec3(0, k.lift || 0.4, 0)));
const FLESHY = { cardinal: 0x7a1410, rummynose: 0x8a8a50, ram: 0x4a4636, hatchet: 0x9a9060, cory: 0x5a4a34, oto: 0x6a5a3a };
export function bodySurface(name, sp, rig, base) {
  const PUP = { cardinal: 0.58, rummynose: 0.56, hatchet: 0.54, ram: 0.46 }[name] || 0.5; // pupil radius, 1 is the rim of the iris
  const EY = eyeFrame(sp), ax = (v) => vec3(...v);
  return (T0) => {
    const st = rig.state(base);
    const P = varying(attribute('position', 'vec3')), aux = varying(attribute('aux', 'vec4')), RN = varying(attribute('normal', 'vec3'));
    const s5 = varying(st(5)), s4 = varying(st(4)), s2 = varying(st(2));
    const isEye = aux.x.sub(1).abs().lessThan(0.3), isBarbel = aux.x.greaterThan(4), isDisc = aux.x.greaterThan(PART.disc - 0.5);
    return multi({ c: 'vec3', n: 'vec3', r: 'float', m: 'float', e: 'vec3', ao: 'float', sp: 'float', a: 'float', gn: 'vec3', gp: 'vec4', tr: 'vec3' }, () => {
      const s = float(PIVOT).sub(P.x).toVar(), y = P.y.toVar(), arc = aux.w.toVar();
      const N = normalize(normalWorldGeometry).toVar(), T = normalize(T0).toVar(), B = normalize(cross(N, T)).toVar();
      const V = normalize(cameraPosition.sub(positionWorld)).toVar();
      // The head has its own small scales. Tone and shimmer change over with them at the gill cover, so the two patterns never overlap.
      const sc = scales(s, arc, COUNT[name]), cheek = scales(s, arc, COUNT[name] * 1.5), headMask = smoothstep(-0.006, 0.006, s.sub(sp.gill).add(y.add(0.01).pow2().mul(1.6))).toVar();
      sc.id = mix(cheek.id.sub(0.5).mul(0.4).add(0.5), sc.id, headMask).toVar(); sc.r = mix(cheek.r, sc.r, headMask).toVar();
      // Where the line of sight meets a layer some way under the skin, in skin coordinates.
      const deep = (d) => vec2(s.sub(dot(V, T).mul(d)), y.sub(V.y.sub(dot(V, N).mul(N.y)).mul(d)));
      const x = { deep, s, y, arc, sc, N, V, light: s5.y, mood: s5.x, seed: s5.w, female: s2.w, side: sign(P.z) };
      const k = SKIN[name](x);
      const c = vec3(k.c).toVar(), r = float(k.r).toVar(), m = float(k.m).toVar();
      c.mulAssign(vec3(s5.w.sub(0.5).mul(0.1).add(1), 1, float(0.5).sub(s5.w).mul(0.1).add(1)));
      const id2 = fract(sc.id.mul(13.7)), patch = vec2(n3(s.mul(17), arc.mul(26), s5.w.mul(40)), n3(s.mul(17), arc.mul(26), s5.w.mul(40).add(7)));
      const glint = vec2(sc.id, id2).sub(0.5).mul(0.1).mul(sc.keep).add(patch.mul(mix(0.16, 0.05, sc.keep))).mul({ cory: 0.3, oto: 0.3, ram: 0.75, rummynose: 0.7 }[name] || 1).toVar();
      if (!k.g) { // growth rings and radial grooves of a scale, and pigment cells along its free edge, for the closest looks only
        const zoom = smoothstep(0.035, 0.012, fwidth(s).mul(COUNT[name])).mul(headMask).toVar();
        const rings = sin(sc.r.mul(95)).mul(smoothstep(0.1, 0.2, sc.r)), mel = smoothstep(0.35, 0.75, n3(s.mul(COUNT[name] * 9), arc.mul(COUNT[name] * 9), 3)).mul(smoothstep(0.24, 0.42, sc.r));
        c.mulAssign(float(1).add(rings.mul(0.06).mul(zoom))); c.mulAssign(mel.mul(0.4).mul(zoom).oneMinus());
      }
      // Lateral line: one pored tube per scale.
      const LL = { cardinal: [0.27, 0.42, 0.018], rummynose: [0.27, 0.45, 0.012], ram: [0.32, 0.93, 0.078] }[name];
      if (LL) {
        const ly = name === 'ram' ? y.sub(mix(0.078, 0.002, smoothstep(0.6, 0.68, s))) : y.sub(LL[2]), cellX = fract(s.mul(COUNT[name])).sub(0.5), ow = 1 / COUNT[name];
        const pore = smoothstep(0.16, 0.08, length(vec2(cellX, ly.div(ow)))).mul(smoothstep(LL[0], LL[0] + 0.02, s)).mul(smoothstep(LL[1], LL[1] - 0.02, s)).mul(sc.keep);
        c.mulAssign(pore.mul(0.55).oneMinus());
      }
      const body = select(aux.x.lessThan(0.3), 1, 0);
      c.assign(mix(c, color(FIN[name][1]).mul(0.6), smoothstep(0.94, 1.0, s).mul(body).mul(0.6))); // scales thin out onto the tail
      if (name !== 'oto' && name !== 'cory') c.mulAssign(float(1).sub(sc.rim.mul(k.rim || 0.3).mul(headMask))); // catfish wear plates, not scales
      // Creases: gill slit, mouth, eye socket.
      const ge = float(sp.gill).sub(y.add(0.01).pow2().mul(1.6));
      const slit = smoothstep(0.012, 0.0, abs(s.sub(ge).sub(0.004))).mul(smoothstep(-0.13, -0.08, y)).mul(smoothstep(sp.U[3] * 0.6, sp.U[3] * 0.15, y)).toVar();
      c.assign(mix(c, c.mul(0.3).add(vec3(0.03, 0.002, 0.002).mul(s4.w)), slit.mul(0.36)));
      const inMouth = smoothstep(-0.03, -0.15, aux.z).mul(body).mul(sp.sucker ? 0 : 1).toVar(); // the folded skin behind the lips
      const gape = smoothstep(0.0032, 0.0008, abs(arc)).mul(smoothstep(sp.mouth * 1.12, sp.mouth * 0.92, s)).mul(smoothstep(0.001, 0.007, s)).mul(body).mul(sp.sucker ? 0 : 1).max(inMouth).toVar();
      c.assign(mix(c, mix(vec3(0.03, 0.008, 0.006), vec3(0.006, 0.002, 0.002), inMouth), gape.mul(0.85)));
      const socket = length(vec2(s.sub(sp.eye[0]), y.sub(sp.eye[1]))).div(sp.eye[2] * 0.5);
      c.mulAssign(float(1).sub(smoothstep(1.16, 0.98, socket).mul(0.8).mul(body)));
      const g = (k.g ? vec2(k.g).add(sc.grad.mul(k.relief)) : sc.grad.mul(k.relief)).add(glint).mul(headMask).toVar();
      g.x.addAssign(slit.mul(0.5)); g.y.addAssign(gape.mul(inMouth.oneMinus()).mul(arc.sign()).mul(0.3));
      // Nostrils, the crease of the preopercle and small sunken scales on the cheek.
      const no = vec2(s.sub(sp.eye[0] - sp.eye[2] * 0.74), y.sub(sp.eye[1] + sp.eye[2] * 0.12)), nr = length(no).div(sp.eye[2] * 0.095);
      const nostril = smoothstep(1.15, 0.7, nr).mul(body).toVar();
      c.mulAssign(nostril.mul(0.88).oneMinus()); g.addAssign(no.div(sp.eye[2] * 0.1).mul(smoothstep(2.2, 1.2, nr)).mul(0.35).mul(body));
      const pre = s.sub(mix(sp.gill, sp.eye[0] + sp.eye[2] * 0.5, 0.42)).add(y.sub(sp.eye[1]).mul(0.35));
      const crease = smoothstep(0.008, 0, abs(pre)).mul(smoothstep(sp.eye[1] + 0.01, sp.eye[1] - 0.03, y)).mul(smoothstep(-0.13, -0.09, y)).toVar();
      c.mulAssign(crease.mul(0.18).oneMinus()); g.x.addAssign(pre.clamp(-0.012, 0.012).div(0.012).mul(smoothstep(0.02, 0.008, abs(pre))).mul(0.3).mul(crease.greaterThan(0).select(1, 0)));
      const onCheek = smoothstep(sp.eye[0] + 0.01, sp.eye[0] + 0.05, s).mul(headMask.oneMinus()).mul(smoothstep(1.25, 1.6, socket)).mul(name === 'cory' || name === 'oto' ? 0 : 0.6).toVar();
      g.addAssign(cheek.grad.mul(onCheek).mul(0.22)); c.mulAssign(cheek.rim.mul(onCheek).mul(0.35).oneMinus());
      // Skin of the head is smooth with fine pores.
      g.addAssign(vec2(n3(s.mul(90), arc.mul(90), 1), n3(s.mul(90), arc.mul(90), 5)).mul(0.05).mul(headMask.oneMinus()).mul(smoothstep(0.03, 0.006, fwidth(s))));
      const n = normalize(N.add(T.mul(g.x)).add(B.mul(g.y)).add(vec3(0, 1, 0).mul(k.up).mul(N.y.abs().oneMinus()))).toVar();

      // Eye: a clear dome over a flat metal iris that lies level with the skin, so iris and pupil shift under the glass as you move round.
      const X = T.negate(), eyeSide = select(isEye, aux.w, 1).toVar(), Zb = normalize(cross(X, vec3(0, 1, 0))).mul(eyeSide).toVar(), Yb = cross(Zb, X).mul(eyeSide).toVar(); // the head: forward, up, out on this side
      const [ef, eu, eo] = [EY.f, EY.u, EY.o].map((v) => X.mul(v[0]).add(Yb.mul(v[1])).add(Zb.mul(v[2])).toVar());
      const rn = normalize(RN).mul(vec3(1, 1, eyeSide)).toVar(), ed = vec3(dot(rn, ax(EY.f)), dot(rn, ax(EY.u)), dot(rn, ax(EY.o))).toVar();
      const into = vec3(dot(V, ef), dot(V, eu), dot(V, eo).max(0.3)).toVar(); // clamped, so a grazing look does not run off under the rim
      const disc = ed.xy.sub(into.xy.mul(ed.z.mul(DOME).sub(0.1).max(0).div(into.z))).toVar(); // where this line of sight meets the iris
      const h = disc.sub(vec2(sin(s4.x), sin(s4.y)).mul(0.42)).toVar(), hr = length(h).toVar(), hd = h.div(hr.max(0.01)).toVar();
      const ang = hr.sub(smoothstep(0.3, 1, hd.x).mul(0.05)).toVar(), soft = fwidth(ang).max(0.012).toVar(); // the pupil runs out to a point in front
      const iris = mix(color(IRIS[name][2]), color(IRIS[name][1]), smoothstep(-0.25, 0.45, disc.y)).toVar();
      // Radial fibres in two sizes over a mottled ground: noise along the direction only, so it has no seam.
      const fib = n3(hd.x.mul(8), hd.y.mul(8).add(ang.mul(1.4)), s5.w.mul(9)).toVar(), hair = n3(hd.x.mul(22), hd.y.mul(22).add(ang.mul(2)), s5.w.mul(9).add(2)).toVar(), mot = n3(disc.x.mul(9), disc.y.mul(9), s5.w.mul(5).add(3)).toVar();
      iris.mulAssign(fib.mul(0.4).add(hair.mul(0.22)).add(mot.mul(0.6)).add(0.85).max(0.12)); iris.assign(mix(iris, color(IRIS[name][0]), smoothstep(0.2, 0.6, hair.mul(0.6).add(mot)).mul(0.4)));
      const inner = smoothstep(PUP + 0.1, PUP + 0.045, ang).toVar(), limb = smoothstep(0.74, 0.93, length(disc)).toVar();
      iris.assign(mix(iris, color(IRIS[name][0]).mul(hair.mul(0.35).add(1.05)), inner.mul(0.85)));
      if (name === 'ram') iris.mulAssign(smoothstep(0.24, 0.12, abs(disc.x.add(disc.y.mul(0.3)))).mul(0.62).oneMinus()); // the face stripe runs through the eye
      if (name === 'oto') iris.mulAssign(smoothstep(0.34, 0.16, abs(disc.y.add(0.1))).mul(0.55).oneMinus().mul(0.62));
      iris.mulAssign(smoothstep(0.35, 1.0, disc.y).mul(0.45).oneMinus()); // the lid shades it from above
      const hole = smoothstep(soft, soft.negate(), ang.sub(PUP + 0.015)).toVar();
      const irisN = normalize(eo.add(ef.mul(hd.x).add(eu.mul(hd.y)).mul(fib.mul(0.5).add(hair.mul(0.28)).add(0.3)))).toVar(); // a shallow cone, crumpled along the fibres
      const lens = smoothstep(PUP * 0.55, PUP, ang).mul(smoothstep(0, 0.5, hd.y.negate())).mul(vec3(0.006, 0.01, 0.013)); // the edge of the ball lens in the pupil
      const metal = hole.oneMinus().mul(limb.oneMinus()).toVar();
      const ec = mix(mix(iris.mul(0.34), vec3(0.004, 0.0035, 0.003), limb), lens.add(0.0012), hole).toVar();
      const eye = select(isEye, 1, 0);
      const nn = normalize(mix(n, irisN.add(vec3(0, 0.3, 0)), eye));
      // What the silver mirrors and what the platelets send back: the light of the water in that direction.
      const flat = eye.oneMinus().mul(sp.sucker ? 1 : body), R = V.negate().reflect(normalize(mix(n, irisN, eye))), seen = ambientAt(positionWorld, R).toVar();
      const fres = pow(float(1).sub(dot(n, V).max(0)), 4).mul(0.12);
      const e2 = seen.mul(vec3(1, 0.98, 0.9)).mul(float(k.mir || 0).mul(sc.id.mul(0.5).add(0.6)).mul(sc.rim.mul(0.5).oneMinus()).mul(0.5).add(fres)).toVar();
      // Sucker: pale lips set with papillae in rings, and the dark slit of the mouth. Feelers keep their own colour.
      let sucker = vec3(0.3, 0.2, 0.12);
      if (sp.sucker) {
        const q = vec2(aux.z.mul(30).add(floor(aux.y.mul(9)).mul(0.5)), aux.y.mul(9)), knob = smoothstep(0.5, 0.15, length(fract(q).sub(0.5))).mul(smoothstep(0.95, 0.8, aux.y)).mul(smoothstep(0.18, 0.3, aux.y)).mul(smoothstep(0.6, 0.2, fwidth(q.y)));
        const lip = mix(vec3(0.17, 0.128, 0.102), vec3(0.24, 0.195, 0.16), knob).mul(mix(1, 0.65, smoothstep(0.85, 1, aux.y))), hole = smoothstep(0.24, 0.13, length(vec2(cos(aux.z.mul(6.2832)).mul(1.9), sin(aux.z.mul(6.2832))).mul(aux.y)));
        sucker = select(isDisc, mix(lip, vec3(0.02, 0.007, 0.006), hole), vec3(0.2, 0.15, 0.1));
      }
      const thru = vec3(k.thru || vec3(0)).toVar(); if (sp.sucker) thru.mulAssign(select(isBarbel, sucker.mul(3.6), 1));
      if (k.thru) e2.addAssign(thru.mul(ambientAt(positionWorld, V.negate()))); // light that comes through the fish
      // Polished gill cover, and the ring of the iris, are guanine too.
      const oper = smoothstep(sp.eye[0] + sp.eye[2] * 0.45, sp.eye[0] + sp.eye[2] * 0.8, s).mul(headMask.oneMinus()).mul(smoothstep(-0.13, -0.07, y)).mul(smoothstep(sp.U[3] * 0.75, sp.U[3] * 0.2, y)).mul(name === 'rummynose' ? 0.35 : 1);
      const GP = mix(vec4(k.gp).add(vec4(0, 0, oper.mul(0.05), oper.mul(0.35))), vec4(mot.mul(45).add(name === 'cardinal' ? 540 : 720), 0.5, inner.mul(0.1).add(0.12).mul(metal), metal.mul(0.7)), eye).toVar(); GP.zw.mulAssign(gape.max(nostril).max(smoothstep(1.3, 1.05, socket).mul(body)).mul(0.9).oneMinus());
      const sky = ambientAt(positionWorld, vec3(0, 1, 0)).toVar(), sheen = platelets(GN0(k, N), GP, V, vec3(0, 1, 0)).mul(sky).toVar();
      e2.addAssign(sheen.mul(1.6));
      // The wet cornea mirrors the water around it and carries one small window of light, whatever the lamps do.
      const Re = V.negate().reflect(normalize(N.add(vec3(0, 0.12, 0)))).toVar(), glass = pow(float(1).sub(dot(N, V).max(0)), 3).mul(0.35).add(0.03);
      const wet = ambientAt(positionWorld, Re).mul(glass).add(sky.mul(smoothstep(0.984, 0.992, dot(Re, normalize(V.mul(0.75).add(vec3(0.12, 1, 0.1)))))).mul(5)).add(seen.mul(iris).mul(metal).mul(0.7));
      const ao = mix(0.42, 1, smoothstep(-0.95, 0.5, N.y)).mul(slit.mul(0.6).oneMinus()).mul(gape.mul(0.7).oneMinus()).mul(smoothstep(1.3, 1.0, socket).mul(0.4).mul(flat).oneMinus());
      return { c: mix(select(isBarbel, sucker, c), ec, eye), n: nn, r: mix(r, 0.045, eye), m: mix(m, 0, eye), e: e2.mul(flat).add(wet.add(sheen).mul(eye)), ao: ao.mul(crease.mul(0.3).oneMinus()), sp: mix(float(0.16), 0, eye), a: smoothstep(0, 0.002, float(1.004).add(cos(y.mul(sp.caudal.rays * 5.5 * 6.283)).mul(0.007)).sub(s)).add(eye).add(aux.x.greaterThan(4).select(1, 0)), // the flesh ends in low scallops between the tail rays
        gn: normalize(mix(normalize(N.add(T.mul(glint.x.mul(2.4))).add(B.mul(glint.y.mul(2.4))).add(T.mul(sc.grad.x.mul(0.16))).add(vec3(0, 1, 0).mul(k.lift || 0.4))), irisN, eye)), gp: GP, tr: thru.mul(flat).add(FLESHY[name] && smoothstep(0.72, 1.0, s).mul(flat).mul(color(FLESHY[name]).mul(0.25))) };
    });
  };
}

const FLESH = { cardinal: 0x8a1a18, rummynose: 0x55564a, ram: 0x3a382c, cory: 0x453a2e, oto: 0x3a3024, hatchet: 0x5e573f };
const FIN = { // membrane colour, ray colour, membrane alpha, ray alpha
  cardinal: [0x74808a, 0x9ca29c, 0.05, 0.36], rummynose: [0x7c827c, 0xa2a69c, 0.05, 0.36], ram: [0x8a8f7c, 0x6e6a50, 0.34, 0.8],
  cory: [0x857a66, 0x6d5b3e, 0.42, 0.8], oto: [0x9a937e, 0xa89a74, 0.045, 0.5], hatchet: [0x858068, 0x8a8466, 0.05, 0.38],
};
export function finSurface(name, sp, rig, base) {
  return () => {
    const F = varying(attribute('faux', 'vec4')), H = varying(attribute('fbase', 'vec4'));
    const s5 = varying(rig.state(base)(5)), she = sp.she && varying(rig.state(base)(2)).w, vShe = sp.she && varying(attribute('she', 'float'));
    const part = H.w, is = (k) => abs(part.sub(k)).lessThan(0.3);
    const f = Fn(() => {
      const v = (she ? mix(F.y, vShe, she) : F.y).toVar(), u = F.x.toVar(), t = F.w;
      const [mc, rc, ma, ra] = FIN[name];
      const w = mix(0.2, 0.1, v);
      const rib = (x, wd) => { const fw = fwidth(x).max(0.001), d = abs(fract(x.add(0.5)).sub(0.5)); return mix(smoothstep(wd.add(fw), wd.sub(fw).max(0), d), wd.mul(2), smoothstep(0.35, 0.8, fw)); };
      // Rays split in two towards the margin and are jointed.
      const spiny = name === 'ram' ? select(is(PART.median).and(u.lessThan(sp.dorsal.spines - 0.5)), 0, 1).toVar() : float(1); // spines do not branch
      const fork = smoothstep(0.38, 0.95, v).mul(0.21).mul(spiny), fork2 = smoothstep(0.66, 1, v).mul(0.085).mul(spiny);
      const du = fract(u.add(0.5)).sub(0.5), fw = fwidth(u).max(0.001), wd = w.mul(mix(1, 0.55, fork2.mul(11)));
      const split = smoothstep(wd.mul(0.7).add(fw), wd.mul(0.7).sub(fw).max(0), abs(abs(abs(du).sub(fork)).sub(fork2)));
      const ray = mix(split, float(0.3), smoothstep(0.35, 0.8, fw)).toVar();
      const joints = smoothstep(0.5, 0.2, fwidth(v.mul(16))).mul(step(0.86, fract(v.mul(16)))).mul(0.3);
      const c = mix(color(mc), color(rc), ray).mul(float(1).sub(joints.mul(ray))).toVar();
      const a = mix(float(ma), ra, ray).mul(mix(1.1, name === 'ram' ? 0.92 : 0.72, v)).mul(smoothstep(1.0, name === 'ram' ? 0.985 : 0.95, v).mul(0.85).add(0.15)).toVar();
      const rootFade = smoothstep(0.25, 0.0, v);
      const caudal = is(PART.caudal).toVar();
      const m = abs(t.mul(2).sub(1)).toVar();
      if (name === 'cardinal') {
        const red = select(caudal, smoothstep(0.75, 0.1, v), rootFade.mul(select(is(PART.anal), 0.8, 0.1)));
        c.assign(mix(c, vec3(0.2, 0.004, 0.006), red.mul(0.85))); a.addAssign(red.mul(0.45).mul(s5.y.mul(0.5).add(0.5)));
      }
      if (name === 'rummynose') {
        const bar = smoothstep(0.13, 0.09, abs(v.sub(0.52).add(m.sub(0.6).mul(0.22)))).mul(smoothstep(0.2, 0.36, m)).toVar();
        const mid = smoothstep(0.19, 0.13, m).mul(smoothstep(0.98, 0.85, v));
        const black = bar.max(mid);
        c.assign(select(caudal, mix(color(0xb4b6aa), vec3(0.004), black), c));
        a.assign(select(caudal, mix(mix(float(0.12), 0.5, ray).mul(smoothstep(1.0, 0.93, v)), 0.95, black), a));
      }
      if (name === 'ram') {
        const med = is(PART.median), anal = is(PART.anal), pel = is(PART.pelvic), pec = is(PART.pectoral), brood = s5.x.negate().clamp(0, 1).mul(she).toVar(), k = t.mul(2).sub(1).toVar();
        const web = n3(u.mul(5), v.mul(24), s5.w.mul(20)).toVar();
        // His: smoky blue webs, orange towards the margins, black webs between the first spines.
        const he = mix(color(0x7f958c), color(rc), ray.mul(0.6)).mul(web.mul(0.3).add(0.95)).toVar();
        const red = color(0xe0501a), lobe = smoothstep(0.22, 0.5, m).toVar();
        he.assign(mix(he, red, select(caudal, lobe.mul(smoothstep(0.06, 0.3, v)).mul(0.92), select(med, smoothstep(0.35, 0.85, v).mul(0.85), select(pel, 0.75, select(anal, smoothstep(0.55, 0.95, v).mul(0.6), 0))))));
        const rows = smoothstep(0.34, 0.16, length(vec2(du, fract(v.mul(11).add(floor(u.add(0.5)).mul(0.5))).sub(0.5)))).mul(smoothstep(0.5, 0.2, fwidth(v.mul(11))));
        he.assign(mix(he, color(0x2c3a40), rows.mul(select(caudal, lobe.oneMinus(), select(anal.or(med), smoothstep(0.7, 0.4, v), 0))).mul(0.55)));
        // Eye spots of the tail, black with a pale edge, more of them in the upper lobe.
        let spots = float(9);
        for (const [a, b, q] of [[-0.6, 0.36, 0.07], [-0.76, 0.52, 0.06], [-0.48, 0.55, 0.055], [-0.68, 0.72, 0.045], [0.6, 0.4, 0.065], [0.72, 0.6, 0.05]]) spots = spots.min(length(vec2(k.sub(a).mul(0.62), v.sub(b))).div(q));
        spots = spots.add(web.mul(0.4)).toVar(); const eyeSpot = select(caudal, smoothstep(1.08, 0.9, spots), 0).toVar(), halo = select(caudal, smoothstep(1.5, 1.25, spots), 0);
        he.assign(mix(mix(he, color(0xe8c48a), halo.mul(0.55)), vec3(0.004), eyeSpot));
        he.assign(mix(he, color(0x9cc4cc), smoothstep(0.94, 0.985, v).mul(select(pec.or(pel), 0, 0.55)))); // thin pale margin
        // Hers: clear yellow, black on the first webs of the back and the front of the belly fins.
        const hers = mix(color(0xb09a58), color(0xe8b414), brood).mul(web.mul(0.18).add(0.95)).mul(ray.mul(0.2).oneMinus()).toVar();
        hers.assign(mix(hers, color(0xe07a28), smoothstep(0.86, 0.95, v).mul(select(med.or(caudal), 0.6, 0))));
        c.assign(mix(he, hers, she));
        const tar = select(med, smoothstep(mix(float(3.4), 2.6, she), mix(float(2.4), 1.8, she), u).mul(mix(smoothstep(0.95, 0.6, v), 1, she)), select(pel, smoothstep(1.3, 0.5, u).mul(she.mul(brood.mul(0.5).add(0.5))), 0)).toVar();
        c.assign(mix(c, vec3(0.005), tar.mul(0.94)));
        a.addAssign(select(pec, -0.2, mix(select(caudal, lobe.mul(0.4), 0.22), brood.mul(0.2).add(0.02), she))); a.assign(max(a, tar.max(eyeSpot).mul(0.94)));
      }
      if (name === 'cory') {
        const spine = smoothstep(0.9, 0.3, u).mul(select(is(PART.pectoral).or(is(PART.pelvic)), 1, 0));
        const org = select(is(PART.pectoral).or(is(PART.pelvic)), smoothstep(4.5, 0.2, u).mul(0.75), 0);
        c.assign(mix(c, color(0xc06a18), spine.max(org))); a.assign(max(a, spine.max(org.mul(0.75))));
        const q = vec2(v.mul(6), t.mul(select(caudal, 9, 5))), i = floor(q), d = length(fract(q).sub(0.5));
        const dots = smoothstep(0.42, 0.25, d).mul(select(caudal.or(is(PART.median)), 1, 0)).mul(step(0.18, hash(i.x.mul(13).add(i.y.mul(37)).add(100))));
        c.assign(mix(c, color(0x2e2a26), dots.mul(0.85))); a.assign(max(a, dots.mul(0.68)));
        a.assign(max(a, smoothstep(0.8, 0.3, u).mul(select(is(PART.median), 0.9, 0))));
      }
      if (name === 'oto') {
        const dots = smoothstep(0.32, 0.2, abs(fract(v.mul(5).add(select(caudal, m.mul(1.2), 0))).sub(0.5))).mul(ray).toVar(); // bands of dark dashes on the rays, glass between them
        c.assign(mix(c, color(0x35281a), dots.mul(0.6))); a.addAssign(dots.mul(0.12));
        c.assign(mix(c, color(0x1e1a16), select(caudal, smoothstep(0.22, 0.02, v), 0)));
      }
      if (name === 'hatchet') c.assign(mix(c, color(0x3a3020), select(is(PART.pectoral), smoothstep(1.2, 0.3, u).mul(0.7), rootFade.mul(0.5))));
      // The first ray of every fin is the stout one.
      const lead = max(smoothstep(0.075, 0.02, t).mul(select(caudal, 0, 1)), smoothstep(0.88, 0.96, m).mul(select(caudal, 1, 0))).mul(smoothstep(1, 0.75, v).mul(0.4).add(0.6)).toVar();
      a.assign(max(a, lead.mul(0.6))); c.mulAssign(lead.mul(0.3).oneMinus());
      if (she) a.mulAssign(smoothstep(1.0, 0.985, v)); // the fin of the female ends here, inside the mesh of the male
      const flesh = select(caudal, smoothstep(0.2, name === 'ram' ? 0.0 : 0.06, v), 0); // the muscle of the tail base runs a little way into the fin
      c.assign(mix(c, she ? mix(color(0x77704e), color(0x9c7a34), she) : color(FLESH[name]), flesh)); a.assign(mix(a, 1, flesh));
      return vec4(c, a.clamp(0, 0.98));
    })().toVar();
    // tankMaterial turns blades towards the viewer; undo that sign for the upward tilt so both faces catch the lamps.
    const N0 = normalize(normalWorldGeometry), sg = select(dot(N0, cameraPosition.sub(positionWorld)).greaterThanEqual(0), 1, -1), N = N0.mul(sg);
    return { color: f.rgb.mul(0.6), alpha: f.a, depthWrite: true, mask: f.a.greaterThan(0.04), roughness: float(0.3), translucency: f.rgb.mul(0.7), normal: normalize(N.add(vec3(0, 0.2, 0).mul(N.y.abs().oneMinus()))).mul(sg) };
  };
}
