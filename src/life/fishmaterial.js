// Skin, eyes and fins. Everything is evaluated from the fish's rest pose, so patterns stay glued while it bends.
import {
  Fn, vec2, vec3, vec4, float, color, varying, attribute, mix, smoothstep, abs, sin, cos, exp, dot, cross, normalize, floor, fract, max, min, fwidth,
  normalWorldGeometry, positionWorld, cameraPosition, select, sqrt, pow, length, hash, tanh, saturate, luminance, sign, step, dFdx, dFdy,
} from 'three/tsl';
import { PIVOT, PART, DOME, eyeFrame, tailEnd } from './fishmesh.js';
import { multi } from './rig.js';
import { ambientAt, lampAt, lampPos, skyDown } from '../core/medium.js';
import { U } from '../core/env.js';
import { platelets, spectrum } from './guanine.js';
import { n3 } from './noise.js';

import { SCAPE as SC } from '../scapes/index.js';
const gauss = (x, c, w) => exp(x.sub(c).div(w).pow2().negate());
const box = (x, a, b, e) => smoothstep(a - e, a + e, x).mul(smoothstep(b + e, b - e, x));
/** Distance from (s, y) to the line between two points, for painted stripes. */
const toLine = (s, y, a, b, c, d) => { const p = vec2(s.sub(a), y.sub(b)), v = vec2(c - a, d - b); return length(p.sub(v.mul(dot(p, v).div(v.dot(v)).clamp(0, 1)))); };

/** A fold in the skin between two points: how deep it is at this place, and the slope of its sides. */
const crease2 = (s, y, a, b, c, d, w) => {
  const p = vec2(s.sub(a), y.sub(b)).toVar(), v = vec2(c - a, d - b), off = p.sub(v.mul(dot(p, v).div(v.dot(v)).clamp(0, 1))).toVar(), l = length(off).toVar();
  return { d: smoothstep(w, 0, l), g: off.div(w).mul(smoothstep(w * 2, w * 0.4, l)) };
};
// Pores of the sense organs on a cichlid's head, below the eye, down the edge of the cheek, along the jaw and on the brow: s, y.
const PITS = [[0.083, 0.02], [0.103, -0.014], [0.135, -0.031], [0.172, -0.027], [0.207, -0.004], [0.23, -0.034], [0.236, -0.063], [0.216, -0.09], [0.182, -0.103], [0.062, -0.031], [0.094, -0.056], [0.132, -0.082], [0.068, 0.052], [0.098, 0.088]];

/**
 * Overlapping scales, a little uneven, fading out before they can alias. grad: slope (tailward, around), rim: the clear free edge, a fine line,
 * shade: the thin shadow it throws on the next scale, net: a broad dark edge as in a net pattern, id: tone of the scale around 0.5,
 * raw: evenly spread 0..1, c: place on the scale in skin units, r: distance from its middle.
 */
export const scales = (s0, arc0, count, grow) => { // grow: places in a stretched skin, where scales are smaller, and by how much. Slopes stay in skin units
  const s = grow ? grow.s : s0, arc = grow ? grow.arc : arc0, odd = grow ? 0.08 : 0; // odd: no two scales are equally large
  const size = (c) => pow(pow(abs(c.x).mul(2), 1.55).add(pow(abs(c.y).mul(2), 1.55)), 1 / 1.55).mul(0.5); // the part you see is a rounded rhombus, not a disc
  const sway = vec2(n3(s.mul(11), arc.mul(11), 2), n3(s.mul(11), arc.mul(11), 9)).mul(grow ? 0.3 : 0.16);
  const a = s.mul(count).add(sway.x).toVar(), b = arc.mul(count * 0.9).add(sway.y).toVar();
  const row = floor(a.mul(2)).toVar();
  const cell = (r) => {
    const off = fract(r.mul(0.5)); // 0 or 0.5
    const col = floor(b.sub(off).add(0.5));
    return vec4(a.sub(r.mul(0.5)), b.sub(col).sub(off), r, col);
  };
  const c0 = cell(row).toVar(), c1 = cell(row.add(1)).toVar(), r0 = size(c0).toVar(), over = r0.lessThan(odd ? hash(c0.z.mul(23).add(c0.w.mul(71)).add(7000)).sub(0.5).mul(odd).add(0.5) : 0.5).toVar();
  const c = select(over, c0, c1).toVar(), r = size(c).toVar();
  const px = max(fwidth(s), fwidth(arc)).mul(count).toVar(), keep = smoothstep(0.5, 0.2, px).toVar();
  const w = px.mul(1.2).max(0.045).toVar(), free = smoothstep(0.02, 0.3, c.x).mul(keep).toVar();
  const rim = smoothstep(w.mul(1.7), w.mul(0.5), float(0.5).sub(r)).mul(free).mul(float(0.045).div(w).sqrt()).toVar();
  const shade = select(over, 0, smoothstep(0.16, 0, r0.sub(0.5))).mul(keep).toVar();
  const raw = hash(c.z.mul(57).add(c.w.mul(131)).add(9000)).toVar();
  return { grad: vec2(c.x.mul(0.42).add(rim.mul(0.5)).sub(shade.mul(0.25)), c.y.mul(0.5)).mul(keep), rim, shade, net: smoothstep(0.33, 0.5, r).mul(free), raw, id: raw.sub(0.5).mul(0.45).add(0.5), keep, r, c: c.xy.div(grow ? grow.dense.mul(vec2(count, count * 0.9)) : vec2(count, count * 0.9)) };
};

// Each skin returns { c albedo, r roughness, m metalness, mir: silver that mirrors the water around it, gp: guanine platelets (reflected wavelength
// at normal incidence in nm, colour purity, soft lobe, sparkle), lift: how far they lean towards the lamps, thru: light let through thin flesh, up: tilt of
// the platelets towards the lamps, relief }. Albedos stay under about 0.4: midday is exposed for wood and leaves.
const SKIN = {
  cardinal(x) {
    const { s, y, ps, py, sc, light, seed, wave, fine, dust } = x;
    const back = mix(vec3(0.02, 0.022, 0.009), vec3(0.03, 0.031, 0.014), sc.id).mul(fine.mul(0.25).add(1));
    const c = mix(vec3(0.13, 0.125, 0.115), vec3(0.05, 0.04, 0.024), smoothstep(-0.06, 0.03, y)).toVar();
    c.assign(mix(c, back, smoothstep(0.052, 0.085, py.add(fine.mul(0.008)))));
    c.mulAssign(x.cells(y.sub(0.13), 0.09).mul(0.55).oneMinus()); // black cells dust the back
    // Red runs from the gill cover to the tail base and swallows the belly behind the anus. It is laid down in cells: dense in the middle, open at the border.
    const lower = mix(-0.07, -0.1, smoothstep(0.36, 0.56, ps)).add(wave.mul(0.012)), low = py.sub(lower).add(fine.mul(0.012)).add(dust.mul(0.008));
    const red = smoothstep(-0.022, 0.03, low).mul(smoothstep(0.04, 0.018, py.add(wave.mul(0.005)))).mul(smoothstep(0.17, 0.27, ps.add(fine.mul(0.02)))).toVar();
    const redC = mix(vec3(0.105, 0.0008, 0.0008), vec3(0.2, 0.0022, 0.0014), sc.id.sub(0.5).mul(0.8).add(0.5).add(fine.mul(0.45)).add(dust.mul(0.4)).clamp(0, 1)).mul(mix(float(0.78), 1.08, smoothstep(-0.02, 0.06, low)));
    red.mulAssign(smoothstep(-0.75, 0.1, fine.add(dust.mul(0.7)).add(low.mul(9))).mul(0.45).add(0.55)); // cells of colour in a clear skin, not a coat of paint
    c.assign(mix(c, mix(vec3(0.13, 0.05, 0.04), redC, light.mul(0.6).add(0.4)), red.mul(light.mul(0.3).add(0.7))));
    // The blue line: crystals in the skin, scale by scale. Its width swells and shrinks, both ends run out in single scales.
    const cy = py.sub(0.046).add(s.sub(0.45).mul(s.sub(0.45)).mul(0.07)).add(wave.mul(0.0035)).toVar();
    const w = float(0.0225).mul(smoothstep(0.05, 0.16, s)).mul(smoothstep(0.99, 0.72, s).mul(0.75).add(0.25)).mul(wave.mul(0.22).add(1)).add(smoothstep(0.004, 0.02, fwidth(y)).mul(0.005)).toVar();
    const e = abs(cy).sub(w).toVar(), soft = fwidth(y).mul(0.7).add(0.0055).toVar();
    const ends = smoothstep(0.055, 0.1, ps).mul(smoothstep(0.97, 0.86, ps.add(sc.id.sub(0.5).mul(0.16)).add(fine.mul(0.02))));
    const stripe = smoothstep(soft, soft.negate(), e.add(fine.mul(0.004)).add(dust.mul(0.003))).mul(ends).toVar();
    c.assign(mix(c, vec3(0.006, 0.014, 0.024), stripe.mul(0.9)));
    c.mulAssign(x.cells(e.sub(0.004), 0.013).mul(ends).mul(0.75).oneMinus());
    const sil = smoothstep(0.03, -0.03, y).mul(red.oneMinus()).toVar();
    // Glassy belly: the silver bladder and the dark gut lie under the skin and slide against it as you move.
    const in1 = x.deep(0.045), glass = smoothstep(-0.035, -0.075, y).mul(smoothstep(0.2, 0.27, s)).mul(smoothstep(0.66, 0.5, s)).mul(red.oneMinus()).toVar();
    const gut = smoothstep(1.1, 0.6, length(vec2(in1.x.sub(0.33).div(0.075), in1.y.add(0.078).div(0.028)))), egg = smoothstep(1.05, 0.7, length(vec2(in1.x.sub(0.43).div(0.06), in1.y.add(0.06).div(0.03))));
    c.assign(mix(c, mix(mix(vec3(0.10, 0.075, 0.055), vec3(0.045, 0.022, 0.014), gut), vec3(0.24, 0.23, 0.2), egg.mul(0.7)), glass.mul(0.5)));
    const lam = mix(460, 622, light).add(sc.id.sub(0.5).mul(22)).add(wave.mul(16)).add(seed.sub(0.5).mul(14)).sub(smoothstep(0.55, 0.95, s).mul(16)); // at night the stacks close up and the line sinks into violet
    const core = cy.div(w).clamp(-1, 1).pow2().mul(0.55).oneMinus().mul(sc.raw.sub(0.5).mul(sc.keep).mul(0.28).add(1)).mul(fine.mul(0.4).add(dust.mul(0.25)).add(1)).mul(sc.shade.mul(0.28).oneMinus()); // brightest along the middle, uneven from scale to scale
    const gp = vec4(mix(560, lam, smoothstep(0, 0.12, stripe)), smoothstep(0, 0.12, stripe).mul(0.85).add(0.15), stripe.mul(0.27).mul(core).mul(light.mul(0.75).add(0.25)).add(sil.mul(0.07)).add(red.mul(0.012)), stripe.mul(core).mul(1.7).add(sil.mul(0.5)).add(red.mul(0.2)));
    const tail = smoothstep(0.8, 1.02, s);
    // Glass: the back and the edge of the belly let light through. In it lie the backbone with its ribs, and the silver sac that lets nothing pass.
    const plate = box(s, 0.21, 0.5, 0.035).mul(smoothstep(-0.03, -0.055, y)).toVar(), sheer = smoothstep(0.055, 0.1, y).mul(0.75).max(smoothstep(0.012, -0.02, low).mul(plate.oneMinus())).mul(smoothstep(0.17, 0.26, s)).toVar();
    const bone = gauss(in1.y, 0.014, 0.0075).mul(sin(in1.x.mul(230)).mul(0.18).add(0.82)).mul(box(s, 0.26, 0.93, 0.03)).max(smoothstep(0.3, 0.05, abs(fract(in1.x.mul(36).add(abs(in1.y.sub(0.014)).mul(10))).sub(0.5))).mul(smoothstep(0.5, 0.2, fwidth(s.mul(36)))).mul(smoothstep(0.075, 0.03, abs(in1.y.sub(0.014)))).mul(0.4)).toVar();
    return { c, gp: gp.add(vec4(0, 0, plate.mul(0.05), plate.mul(0.7))), sheer, bone, organ: plate, band: stripe.mul(light.mul(0.8).add(0.2)), lift: stripe.mul(0.5).add(0.5), thru: mix(vec3(0.16, 0.13, 0.1).mul(glass), vec3(0.12, 0.004, 0.003), tail.mul(0.3)), r: mix(float(0.44), 0.3, sil), m: float(0), mir: sil.mul(0.35).mul(glass.oneMinus()).max(plate.mul(0.75)), up: float(0.16).add(red.mul(0.12)), relief: mix(float(0.17), 0.12, stripe), rim: 0.6 };
  },
  rummynose(x) {
    const { s, y, ps, py, sc, light, mood, wave, fine, dust, far, seed } = x, own = fract(seed.mul(17.3));
    const c = mix(vec3(0.115, 0.12, 0.115), vec3(0.046, 0.054, 0.04), smoothstep(-0.08, 0.01, y)).toVar();
    c.assign(mix(c, vec3(0.022, 0.025, 0.009), smoothstep(0.02, 0.085, py.add(fine.mul(0.012)))));
    c.mulAssign(far.mul(smoothstep(-0.03, 0.05, y)).mul(0.62).oneMinus()); // a darker back keeps the outline when the fish is small
    c.mulAssign(mix(vec3(0.72, 0.74, 0.72), vec3(1.1, 1.1, 1.04), own).mul(wave.mul(0.12).add(1))); // no two are equally pale
    const line = gauss(py.add(wave.mul(0.004)), 0.004, 0.017).mul(box(s, 0.3, 0.88, 0.05)).mul(far).toVar(); // from afar the scales of the flank run together into one soft silver line
    c.mulAssign(far.mul(0.28).oneMinus()); c.assign(mix(c, vec3(0.26, 0.275, 0.235), line.mul(0.75)));
    const thread = gauss(py.add(wave.mul(0.003)), 0.022, 0.0085).mul(smoothstep(0.25, 0.4, s)).mul(fine.mul(0.5).add(0.85)).toVar();
    c.assign(mix(c, vec3(0.2, 0.24, 0.12), thread.mul(0.6))); // green-gold line
    // Clear flesh: the silver sac over the guts ends mid-body, behind it the spine shows as a dark thread.
    const sac = smoothstep(0.52, 0.42, s.add(y.mul(0.5))).mul(smoothstep(0.045, 0.0, y)).toVar(), clear = sac.oneMinus().mul(smoothstep(0.09, 0.04, y)).toVar();
    c.assign(mix(c, vec3(0.05, 0.058, 0.04), clear.mul(0.65))); c.mulAssign(gauss(y, 0.008, 0.007).mul(clear).mul(0.45).oneMinus());
    c.mulAssign(sc.id.mul(0.3).add(0.82).add(fine.mul(0.1)));
    // The red ends without a border: scale by scale, then in single cells.
    const edge = ps.sub(0.245).add(abs(y).mul(0.25)).add(wave.mul(0.03)).add(sc.id.sub(0.5).mul(0.06)).add(fine.mul(0.022)).add(dust.mul(0.03));
    const red = smoothstep(0.075, -0.07, edge).toVar();
    const vivid = light.mul(0.5).add(0.5).mul(mix(float(1), 0.35, mood)).toVar();
    c.assign(mix(c, mix(vec3(0.17, 0.085, 0.06), vec3(0.24, 0.004, 0.004), vivid), red.mul(vivid.mul(0.3).add(0.68))));
    c.assign(mix(c, vec3(0.006), smoothstep(0.91, 0.975, ps.add(fine.mul(0.02))).mul(gauss(py, 0, 0.03)).mul(0.95)));
    const sil = smoothstep(0.075, 0.03, y).mul(red.oneMinus()).mul(sac.mul(0.6).add(0.4)).mul(far.mul(line.mul(1.8).sub(0.6)).add(1)).mul(own.mul(0.4).add(0.75)).toVar();
    const in1 = x.deep(0.05), rib = smoothstep(0.35, 0.05, abs(fract(in1.x.mul(38).add(abs(in1.y).mul(9))).sub(0.5))).mul(smoothstep(0.5, 0.2, fwidth(s.mul(38)))); // ribs and vertebrae in the clear half
    c.mulAssign(rib.mul(clear).mul(smoothstep(0.06, 0.02, abs(in1.y))).mul(0.3).oneMinus());
    const gp = vec4(sc.id.mul(44).add(wave.mul(16)).add(618), float(0.24).add(thread.mul(0.36)), sil.mul(0.13).add(thread.mul(0.12)), sil.mul(1.9).add(red.mul(0.12)));
    const bone = gauss(in1.y, 0.01, 0.007).mul(sin(in1.x.mul(230)).mul(0.18).add(0.82)).mul(box(s, 0.28, 0.93, 0.03)).max(rib.mul(smoothstep(0.075, 0.03, abs(in1.y))).mul(0.4)), away = red.oneMinus().mul(smoothstep(0.2, 0.3, s));
    return { c, gp, sheer: clear.mul(0.45).max(smoothstep(0.05, 0.095, y).mul(0.65)).max(smoothstep(-0.075, -0.1, y).mul(smoothstep(0.45, 0.55, s))).mul(away), bone, organ: sac.mul(away), thru: vec3(0.3, 0.32, 0.18).mul(clear).mul(red.oneMinus()).mul(0.14), r: mix(float(0.44), 0.27, sil), m: sil.mul(0.45), mir: sil.mul(mix(0.12, 0.8, smoothstep(-0.1, 0.045, y))).mul(n3(s.mul(9), y.mul(16), x.seed.mul(31)).mul(0.5).add(0.8)), up: float(0.1), relief: float(0.2), rim: 0.6 };
  },
  // Cockatoo dwarf cichlid. mood: 0 calm, up to 1 frightened (bars), down to -1 brood dress. The female is dull yellow and turns lemon yellow with ink black marks.
  ram(x) {
    const { s, y, py, arc, sc, light, mood, seed, female, wave, fine, dust } = x;
    const brood = mood.negate().clamp(0, 1).toVar(), stress = mood.max(0).max(light.oneMinus().mul(0.5)).toVar(), dress = female.mul(brood).toVar();
    const cloud = n3(s.mul(7), y.mul(8), seed.mul(11).add(x.side)).toVar();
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
    c.mulAssign(sc.net.mul(mix(float(0.5), 0.24, dress)).mul(fine.mul(0.8).add(dust.mul(0.6)).add(0.9).clamp(0.2, 1.2)).mul(smoothstep(0.24, 0.32, s)).oneMinus()); // dark cells gather along the scale edges
    // Black: band along the flank, stripes on cheek, lore and forehead, a spot at the tail.
    const j = fine.mul(0.009).add(dust.mul(0.008)).toVar(), pen = (d, w) => smoothstep(w + 0.0065, w - 0.0055, d.add(j)).max(x.cells(d.sub(w), 0.016).mul(0.55));
    const band = smoothstep(0.029, 0.008, abs(py.sub(0.012).add(wave.mul(0.006)).add(s.sub(0.6).mul(0.012))).add(j.mul(1.6))).max(x.cells(abs(py.sub(0.012)).sub(0.02), 0.022).mul(0.5)).mul(smoothstep(0.19, 0.22, s)).toVar();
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
    const worm = smoothstep(0.2, 0, abs(n3(s.mul(30), y.mul(44), seed.mul(13).add(x.side)))).mul(smoothstep(-0.25, 0.35, fine.add(dust.mul(0.5)))).mul(box(s, 0.14, 0.28, 0.03)).mul(smoothstep(0.03, -0.01, y)).mul(0.5);
    const pearl = smoothstep(0.5, 0.36, sc.r).mul(smoothstep(-0.3, 0.25, sc.c.x.mul(COUNT.ram)).mul(0.6).add(0.4)).mul(n3(s.mul(70), arc.mul(260), seed.mul(9)).mul(0.5).add(1)).mul(sc.keep).add(sc.keep.oneMinus().mul(0.35)).mul(sc.id.mul(0.7).add(cloud.mul(0.8)).add(0.35).clamp(0, 1)).mul(smoothstep(0.285, 0.33, s)).mul(smoothstep(0.13, 0.07, y));
    const blue = pearl.mul(0.75).max(worm).mul(light.mul(0.8).add(0.2)).mul(ink.mul(0.85).oneMinus()).mul(mix(float(1), 0.2, female)).toVar(), clearInk = ink.mul(0.9).oneMinus();
    const gp = vec4(mix(sc.id.mul(46).add(cloud.mul(24)).add(594), 720, female), mix(float(0.62), 0.4, female), blue.mul(0.075).add(0.006).mul(clearInk), blue.mul(0.75).add(0.14).mul(clearInk));
    return { c, gp, ink, lift: float(0.7), r: sc.id.mul(0.12).add(0.35), m: float(0), mir: clearInk.mul(0.03), up: float(0.08), relief: float(0.32), rim: 0.5 };
  },
  cory(x) {
    const { s, y, arc, light, seed, P, RN, N, V, far, grain } = x;
    const mott = n3(s.mul(13), arc.mul(13), seed.mul(20).add(x.side)).toVar(), fine = n3(s.mul(60), arc.mul(60), seed.mul(9)).toVar(), dust = n3(s.mul(170), arc.mul(170), seed.mul(5)).toVar();
    // Two rows of bony plates that lock into each other along the flank. Each plate lies over the next one and has a thin rim.
    const mid = y.sub(0.018).add(sin(s.mul(157)).mul(0.0022)).toVar(), low = step(mid, 0).toVar(), body = smoothstep(0.25, 0.28, s).toVar();
    const k = s.mul(25).sub(abs(mid).mul(12)).add(low.mul(0.5)).toVar(), f = fract(k).toVar(), fw = fwidth(s.mul(25)).add(fwidth(y).mul(12)).toVar(), keep = smoothstep(0.7, 0.3, fw).mul(body).toVar();
    const id = hash(floor(k).mul(2).add(low).add(200)).toVar(), w = fw.mul(0.6).max(0.026);
    const joint = smoothstep(w.mul(2), w.mul(0.6), min(f, f.oneMinus())).max(smoothstep(0.0024, 0.0006, abs(mid).sub(fwidth(y).mul(0.4))).mul(0.8)).mul(keep).toVar();
    const lip = smoothstep(0.7, 0.9, f).mul(smoothstep(1, 0.95, f)).mul(keep).toVar(); // the free rear rim, a little paler
    const cream = vec3(0.25, 0.2, 0.13), dark = mix(vec3(0.024, 0.019, 0.013), vec3(0.013, 0.012, 0.009), smoothstep(0.02, 0.2, y)).toVar();
    // Dots sit in space, jittered, and are laid flat onto the skin. So they run over the forehead without a mirror line.
    const G = P.mul(34).toVar(), i0 = floor(G.sub(0.5)).toVar(), n = normalize(RN).toVar(), near = float(9).toVar();
    for (let a = 0; a < 8; a++) {
      const c = i0.add(vec3(a & 1, (a >> 1) & 1, a >> 2)).toVar(), h = hash(c.x.mul(7).add(c.y.mul(131)).add(c.z.mul(1709)).add(seed.mul(60).floor().mul(11)).add(40000)).toVar();
      const v = G.sub(c.add(0.5)).sub(vec3(h, fract(h.mul(17.3)), fract(h.mul(91.7))).sub(0.5).mul(0.5)).toVar(), up = dot(v, n).toVar();
      near.assign(min(near, length(v.sub(n.mul(up))).add(smoothstep(0.42, 0.62, abs(up)).mul(3)).add(fract(h.mul(331)).mul(0.13))));
    }
    const px = fwidth(s).mul(34).max(0.05), spot = mix(smoothstep(px.mul(0.7).add(0.33), float(0.33).sub(px.mul(0.7)), near.add(fine.mul(0.06))), 0.3, smoothstep(0.45, 1, px)).toVar();
    // Flank: pale dashes in rows, broken up without a beat, between dark lines.
    const rows = y.mul(27).add(mott.mul(0.55)).add(s.mul(1.4)).toVar(), run = n3(s.mul(17).add(floor(rows).mul(0.37)), floor(rows).mul(0.61), seed.mul(7)).toVar();
    const er = fwidth(rows).mul(0.8).add(0.05), dash = smoothstep(er, er.negate(), abs(fract(rows).sub(0.5)).sub(run.mul(0.34).add(0.2)).add(fine.mul(0.07))).toVar();
    const head = smoothstep(0.36, 0.27, s.sub(y.mul(0.5)).add(mott.mul(0.03))).max(smoothstep(0.125, 0.165, y.add(mott.mul(0.02)))).toVar();
    const mark = mix(dash, spot, head).toVar(), under = smoothstep(-0.03, -0.075, y.add(mott.mul(0.02))).toVar();
    const c = mix(dark, cream, mark.mul(mix(float(0.88), 0.7, smoothstep(0.05, 0.2, y)))).toVar();
    // Smaller still, the rows run together into a few broad ones, which a pixel can still hold.
    const tiny = smoothstep(0.0085, 0.013, grain), broad = smoothstep(0.1, 0.4, abs(fract(y.mul(12).add(mott.mul(0.35)).add(s.mul(0.7))).sub(0.5))).mul(run.mul(0.5).add(0.7)).clamp(0, 1);
    // Dots finer than a pixel would only add up to the colour of the sand. From afar the eye sees a slate back and flank over a pale belly.
    c.assign(mix(c, mix(vec3(0.105, 0.093, 0.073), vec3(0.018, 0.0205, 0.0195), smoothstep(-0.06, 0.1, y)).mul(mix(mark, broad, tiny.mul(head.oneMinus())).mul(1.9).add(0.35)).mul(mott.mul(0.5).add(1)), far.mul(0.8)));
    c.assign(mix(c, mix(cream, vec3(0.27, 0.215, 0.15), fine.add(0.5)), under));
    c.mulAssign(mott.mul(0.3).add(fine.mul(0.2)).add(dust.mul(0.22)).add(0.95)); c.mulAssign(id.sub(0.5).mul(0.24).mul(keep).add(1));
    c.assign(mix(c, c.add(vec3(0.03, 0.025, 0.014)), lip.mul(0.6)));
    c.mulAssign(joint.mul(0.5).oneMinus()); c.mulAssign(light.mul(0.25).add(0.75));
    // Bronze green gloss on the plates and the gill cover, strongest on the dark parts of the upper flank.
    const gloss = smoothstep(-0.07, 0.0, y).mul(smoothstep(0.2, 0.09, y)).mul(mark.mul(0.6).oneMinus()).mul(mix(float(0.45), 1, body)).mul(joint.oneMinus()).toVar();
    return { c, id, r: float(0.34).add(joint.mul(0.25)).add(dust.mul(0.12)).add(under.mul(0.14)), m: float(0), mir: float(0.03), gp: vec4(id.sub(0.5).mul(34).add(mott.mul(30)).add(676), 0.34, gloss.mul(0.016).add(0.004), gloss.mul(0.16).add(0.05)), lift: float(0.6), up: float(0.1), relief: float(0),
      g: vec2(0.89, abs(mid).div(mid.add(1e-5)).mul(-0.42)).mul(f.sub(0.45).mul(0.13).add(lip.mul(0.24)).sub(smoothstep(0.1, 0, f).mul(0.12)).mul(keep)).add(vec2(fine, dust).mul(0.055)) };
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
    const band = smoothstep(0.0185, 0.012, abs(y.sub(0.002)).add(fine.mul(0.006)).add(x.dust.mul(0.004)).add(mott.mul(0.004))).toVar();
    c.assign(mix(c, vec3(0.009, 0.007, 0.005), band.mul(0.94)));
    c.assign(mix(c, vec3(0.012, 0.009, 0.006), smoothstep(1.1, 0.8, length(vec2(s.sub(0.975).div(0.04), y.div(0.036)))).mul(0.9)));
    c.mulAssign(seam.mul(0.28).oneMinus()); c.mulAssign(light.mul(0.2).add(0.8));
    // Below it is thin-skinned: the gut shows through as a dusky coil, the rest is a warm cream. This is the side it shows on the glass.
    const under = smoothstep(-0.5, -0.85, normalize(x.RN).y).toVar(), coil = length(vec2(s.sub(0.41).div(0.15), arc.abs().sub(0.128).div(0.06))).toVar();
    const gut = smoothstep(1, 0.55, coil.add(mott.mul(0.3))).mul(sin(coil.mul(17).add(mott.mul(2))).mul(0.12).add(0.8)).mul(under).toVar(), freckle = smoothstep(0.25, 0.6, fine.add(mott.mul(0.6))).mul(under).toVar();
    c.mulAssign(mix(vec3(1), vec3(0.86, 0.72, 0.62), under)); c.assign(mix(c, vec3(0.05, 0.034, 0.02), gut.mul(0.6).max(freckle.mul(0.35)))); c.mulAssign(seam.mul(under).mul(0.3).oneMinus());
    return { c, id, gp: vec4(mott.mul(40).add(640), 0.3, body.mul(0.012).add(0.006), 0.16), thru: vec3(0.075, 0.066, 0.052).mul(smoothstep(-0.02, -0.04, y)).mul(under.mul(0.45).oneMinus()).mul(gut.mul(0.6).max(freckle.mul(0.4)).oneMinus()), r: mix(float(0.42), 0.6, under).add(seam.mul(0.12)), m: float(0), up: float(0.05), relief: float(0),
      g: pl.sub(0.5).mul(vec2(0.12, 0.09)).add(vec2(smoothstep(0.4, 0.5, pl.x).mul(0.16), 0)).mul(keep).add(vec2(fine, mott).mul(0.05)) };
  },
  kuhli(x) { // mood: 1 is fright, the bands go pale
    const { s, y, arc, sc, light, mood, seed, N, V } = x;
    const wob = n3(s.mul(9), arc.mul(9), seed.mul(23)).toVar(), mott = n3(s.mul(34), arc.mul(34), seed.mul(11)).toVar(), dust = n3(s.mul(150), arc.mul(150), seed.mul(3)).toVar();
    const down = smoothstep(0.045, -0.034, y).toVar();
    // Salmon ground, dusky on the back, pale along the belly.
    const c = mix(mix(vec3(0.26, 0.12, 0.055), vec3(0.14, 0.066, 0.03), smoothstep(0.015, 0.05, y)), vec3(0.3, 0.19, 0.125), smoothstep(-0.012, -0.042, y)).toVar();
    c.mulAssign(mott.mul(0.2).add(dust.mul(0.2)).add(0.95));
    // Dark bands: broad on the back, tapering down the flank, open below. No two have the same width, and wide ones are lighter in the middle.
    const q = s.mul(13.5).add(seed.mul(0.4)).add(wob.mul(0.3)).toVar(), id = hash(floor(q).add(floor(seed.mul(50)).mul(17)).add(300)), d = abs(fract(q).sub(0.5)).toVar();
    const half = mix(float(0.36), 0.2, down).add(id.sub(0.5).mul(0.13)).add(mott.mul(0.035)).toVar(), e = fwidth(q).mul(0.7).add(0.022);
    const band = smoothstep(half.add(e), half.sub(e), d).mul(smoothstep(-0.041, -0.026, y.add(wob.mul(0.008)))).mul(smoothstep(0.1, 0.13, s)).toVar();
    const face = smoothstep(0.013, 0.007, abs(s.sub(0.06).add(y.mul(0.25)).add(wob.mul(0.004)))).mul(smoothstep(-0.026, -0.012, y)).max(smoothstep(0.014, 0.01, abs(s.sub(0.107).add(wob.mul(0.006)))).mul(smoothstep(-0.015, 0.008, y))); // one through the eye, one on the nape
    const ink = band.max(face).max(smoothstep(0.965, 0.985, s)).mul(mood.clamp(0, 1).mul(0.4).oneMinus()).toVar();
    const brown = mix(vec3(0.026, 0.0125, 0.007), vec3(0.06, 0.028, 0.014), smoothstep(0.24, 0.04, d).mul(id.mul(0.8)).mul(band)).mul(mott.mul(0.35).add(1));
    c.assign(mix(c, brown, ink.mul(0.95))); c.mulAssign(light.mul(0.25).add(0.75));
    const slime = pow(float(1).sub(dot(N, V).abs()), 2).toVar(); // wet skin with a faint pink and violet film
    return { c, r: float(0.33).add(mott.mul(0.05)), m: float(0), gp: vec4(wob.mul(60).add(610), 0.4, slime.mul(0.03).add(0.012), float(0.14).mul(ink.mul(0.6).oneMinus())), thru: vec3(0.09, 0.035, 0.02).mul(ink.oneMinus()).mul(0.6), up: float(0.05), relief: float(0.07), rim: 0.1 };
  },
  hatchet(x) {
    const { s, y, ps, py, sc, light, seed, fine, dust, far } = x, own = (k) => fract(seed.mul(k)); // every fish has its own bars: some strong, some faint, none in quite the same place
    const c = mix(vec3(0.06, 0.057, 0.05), vec3(0.045, 0.04, 0.028), smoothstep(-0.35, -0.05, y)).toVar();
    c.assign(mix(c, vec3(0.045, 0.036, 0.017), smoothstep(-0.03, 0.022, y)));
    c.mulAssign(sc.id.mul(0.14).add(0.85));
    const nz = n3(s.mul(9), y.mul(9), seed.mul(17).add(x.side)).mul(0.055).add(fine.mul(0.02)).add(dust.mul(0.012)).toVar();
    // Bands run down and forward to the keel.
    const d = ps.add(py.mul(0.38)).add(nz);
    const bands = max(gauss(d, 0.18, 0.02).mul(own(13.7).mul(0.6).add(0.4)), max(gauss(d, own(29.3).mul(0.03).add(0.295), own(7.9).mul(0.018).add(0.022)).mul(own(41.1).mul(0.4).add(0.6)), max(gauss(d, own(53.9).mul(0.04).add(0.45), own(17.1).mul(0.016).add(0.02)).mul(own(61.7).mul(0.6).add(0.4)), gauss(s.add(nz), own(23.3).mul(0.04).add(0.7), 0.026).mul(own(37.7).mul(0.7).add(0.1))))).mul(smoothstep(-0.01, -0.05, y));
    const mar = smoothstep(0.12, 0.95, bands.add(dust.mul(0.3))).max(smoothstep(0.35, 0.7, n3(s.mul(17), y.mul(13), seed.mul(3).add(4))).mul(0.7).mul(smoothstep(-0.03, -0.09, y)));
    c.assign(mix(c, vec3(0.007, 0.006, 0.004), mar.mul(far.mul(-0.25).add(0.93))));
    c.assign(mix(c, color(0x2b2419), gauss(y, -0.013, 0.008).mul(smoothstep(0.24, 0.3, s)).mul(0.8)));
    c.assign(mix(c, vec3(0.36, 0.28, 0.1), gauss(y, 0.006, 0.007).mul(smoothstep(0.2, 0.27, s))));
    c.mulAssign(light.mul(0.15).add(0.85));
    const sil = mar.oneMinus().mul(smoothstep(0.02, -0.02, y));
    const gp = vec4(n3(s.mul(4), y.mul(6), seed.mul(5)).mul(60).add(sc.id.mul(26)).add(520), 0.3, sil.mul(0.2), sil.mul(2.1).add(gauss(y, 0.006, 0.007).mul(0.8)));
    return { c, gp, lift: float(0.55), r: mix(float(0.45), 0.29, sil), m: sil.mul(0.35), mir: sil.mul(mix(0.06, 0.42, smoothstep(-0.36, -0.03, y))).mul(n3(s.mul(7), y.mul(9), seed.mul(31)).mul(0.5).add(0.8)), up: float(0.08), relief: float(0.2), rim: 0.5 };
  },
};
const COUNT = { cardinal: 32, rummynose: 33, ram: 25, cory: 26, oto: 26, hatchet: 31, kuhli: 85 };
const IRIS = { // ring near the pupil, upper iris, lower iris
  cardinal: [0x3c5c60, 0x18a4c4, 0x2a3032], rummynose: [0x8a6430, 0xa03018, 0x5c4438], ram: [0xe8c878, 0x8a4a26, 0xb88c4a],
  cory: [0xa8845a, 0x3e3020, 0x66523a], oto: [0xe6c070, 0x7d6434, 0xc0a468], hatchet: [0xe8dca0, 0x5d5430, 0x9a9880], kuhli: [0x6a4a30, 0x2a1a10, 0x3e2a1c], ...SC.iris,
};

const GN0 = (k, N) => normalize(N.add(vec3(0, k.lift || 0.4, 0)));
const BAND = 0.95; // how strongly the blue line answers to soft light
const FLESHY = { cardinal: 0x7a1410, rummynose: 0x8a8a50, ram: 0x4a4636, hatchet: 0x9a9060, cory: 0x5a4a34, oto: 0x6a5a3a, kuhli: 0x7a4028, ...SC.flesh };
export function bodySurface(name, sp, rig, base) {
  const PUP = { cardinal: 0.62, rummynose: 0.59, hatchet: 0.54, ram: 0.46, cory: 0.62 }[name] || 0.5; // pupil radius, 1 is the rim of the iris
  const NOTCH = { cardinal: 0.07, rummynose: 0.08, cory: 0.08, oto: 0.05, kuhli: 0, ram: 0.17, hatchet: 0.13 }[name] ?? 0.12; // how far the pupil runs out in front
  const SMALL = name === 'cardinal' || name === 'rummynose'; // their eyes are a few pixels wide: no drawn ring, a stronger glint
  const CUT = tailEnd(sp), EY = eyeFrame(sp), ax = (v) => vec3(...v);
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
      const plated = name === 'cory' || name === 'oto', bare = () => ({ grad: vec2(0), rim: float(0), shade: float(0), net: float(0), id: float(0.5), raw: float(0.5), keep: float(0), r: float(0.3), c: vec2(0) }); // catfish wear plates, not scales
      // The cichlid's rows follow its outline: they draw together towards the tail and the nape, and the scales shrink there, at the back and at the belly.
      let grow; if (name === 'ram') {
        const near = s.sub(0.27).div(0.1), end = s.sub(1.02).div(0.16), sech = (q) => { const e = exp(q).toVar(); return e.add(e.reciprocal()).mul(0.5).pow(2).reciprocal(); };
        const taper = mix(1, 1.55, smoothstep(0.5, 1, s)).mul(mix(1.3, 1, smoothstep(0.2, 0.46, s))).toVar(), up = arc.mul(taper).toVar();
        grow = { s: s.add(tanh(near).mul(0.07)).add(tanh(end).mul(0.055)).add(arc.mul(arc).mul(0.5)).toVar(), arc: up.add(up.pow(3).mul(5)).toVar(), dense: vec2(sech(near).mul(0.7).add(sech(end).mul(0.34)).add(1), taper.mul(up.mul(up).mul(15).add(1))).toVar() };
      }
      const sc = plated ? bare() : scales(s, arc, COUNT[name], grow), cheek = plated ? bare() : scales(s, arc, COUNT[name] * 1.5), headMask = smoothstep(-0.002, 0.002, s.sub(sp.gill).add(y.add(0.01).pow2().mul(1.6))).toVar();
      if (name === 'ram') { const settle = smoothstep(sp.gill, sp.gill + 0.08, s); sc.raw = mix(0.45, sc.raw, settle).toVar(); sc.id = mix(0.5, sc.id, settle); } // behind the gill cover no scale stands out
      sc.id = mix(cheek.id.sub(0.5).mul(0.4).add(0.5), sc.id, headMask).toVar(); sc.r = mix(cheek.r, sc.r, headMask).toVar();
      // Where the line of sight meets a layer some way under the skin, in skin coordinates.
      const deep = (d) => vec2(s.sub(dot(V, T).mul(d)), y.sub(V.y.sub(dot(V, N).mul(N.y)).mul(d)));
      // How much of the fish one pixel covers, whichever way it faces. far: 0 from about 250 pixels length on, 1 below 100.
      const grain = sqrt(length(cross(dFdx(P), dFdy(P))).mul(dot(N, V).abs())).toVar(), far = smoothstep(0.004, 0.0095, grain).toVar();
      const x = { deep, far, grain, s, y, arc, sc, N, V, P, RN, light: s5.y, mood: s5.x, seed: s5.w, female: s2.w, side: sign(P.z) };
      // Pigment sits in the scales. So a pattern is looked up part of the way towards the middle of each scale, with a small error of its own:
      // its borders step from scale to scale, and no two fish, nor the two sides of one, get the same.
      const own = s5.w.mul(37).add(x.side.mul(4.3)).toVar(), hold = plated ? float(0) : mix(cheek.keep.mul(name === 'ram' ? 0.25 : 1), sc.keep, headMask).mul(name === 'ram' ? 0.26 : 0.6).toVar(), lie = plated ? vec2(0) : mix(cheek.c, sc.c, headMask);
      x.ps = s.sub(lie.x.mul(hold)).add(hold.mul(sc.id.sub(0.5)).mul(0.02)).toVar(); x.py = y.sub(lie.y.mul(hold)).add(hold.mul(sc.id.sub(0.5)).mul(0.016)).toVar();
      x.wave = n3(s.mul(6), y.mul(6), own).toVar(); x.fine = n3(s.mul(48), arc.mul(48), own).toVar(); x.dust = n3(s.mul(170), arc.mul(170), own).toVar();
      // Single pigment cells, thickest where d (distance from a border) is 0 and gone at w.
      x.cells = (d, w) => smoothstep(0.12, 0.42, x.dust.add(x.fine.mul(0.35))).mul(smoothstep(w, 0, abs(d)));
      const k0 = SKIN[name](x), kk = SC.skins?.[name], k = kk ? { ...k0, thru: undefined, sheer: undefined, band: undefined, mir: float(0), ...kk({ ...x, id: k0.id, base: k0, vec3, float, mix, smoothstep, gauss, box, abs, sin, fract, n3, step, max, min, vec2, vec4, length, toLine }) } : k0;
      if (kk && !k.thru) delete k.thru;
      const c = vec3(k.c).toVar(), r = float(k.r).toVar(), m = float(k.m).toVar();
      c.mulAssign(vec3(s5.w.sub(0.5).mul(0.1).add(1), 1, float(0.5).sub(s5.w).mul(0.1).add(1)));
      const id2 = fract(sc.raw.mul(13.7)).toVar(), patch = vec2(n3(s.mul(17), arc.mul(26), s5.w.mul(40)), n3(s.mul(17), arc.mul(26), s5.w.mul(40).add(7)));
      const glint = vec2(sc.raw, id2).sub(0.5).mul(0.1).mul(sc.keep).add(patch.mul(mix(0.16, 0.05, sc.keep))).mul({ cory: 0.3, oto: 0.3, kuhli: 0.3, ram: 0.75, rummynose: 0.7 }[name] || 0.8).toVar();
      if (!k.g) { // growth rings and radial grooves of a scale, and pigment cells along its free edge, for the closest looks only
        const zoom = smoothstep(0.05, 0.018, fwidth(s).mul(COUNT[name])).mul(headMask).toVar(), fineZoom = smoothstep(0.013, 0.005, fwidth(s).mul(COUNT[name])).mul(headMask).toVar();
        const ridge = sc.r.mul(170).add(x.fine.mul(5)).add(x.dust.mul(0.8)).toVar(), worn = smoothstep(0.1, 0.3, sc.r).mul(x.fine.mul(0.9).add(0.45).clamp(0, 1)).toVar(), mel = smoothstep(0.35, 0.75, n3(s.mul(COUNT[name] * 9), arc.mul(COUNT[name] * 9), 3)).mul(smoothstep(0.24, 0.42, sc.r));
        c.mulAssign(float(1).add(sin(ridge).mul(worn).mul(0.02).mul(fineZoom)));
        // The rings are fine ridges, worn away in places. They tilt the light a little, so a highlight breaks into hair-thin arcs.
        glint.addAssign(sc.c.mul(COUNT[name]).mul(cos(ridge)).mul(worn).mul(0.05).mul(fineZoom)); glint.addAssign(vec2(x.dust, x.fine).mul(0.05).mul(zoom)); c.mulAssign(mel.mul(0.4).mul(zoom).oneMinus());
      }
      // Lateral line: one pored tube per scale.
      const LL = { cardinal: [0.27, 0.42, 0.018], rummynose: [0.27, 0.45, 0.012], ram: [0.32, 0.93, 0.078] }[name];
      if (LL) {
        const ly = name === 'ram' ? y.sub(mix(0.078, 0.002, smoothstep(0.6, 0.68, s))) : y.sub(LL[2]), cellX = fract(s.mul(COUNT[name])).sub(0.5), ow = 1 / COUNT[name];
        const pore = (grow ? smoothstep(0.1, 0.05, length(sc.c.mul(grow.dense).mul(COUNT[name]))).mul(step(abs(ly.sub(sc.c.y)).mul(grow.dense.y), ow * 0.45)) : smoothstep(0.16, 0.08, length(vec2(cellX, ly.div(ow))))).mul(smoothstep(LL[0], LL[0] + 0.02, s)).mul(smoothstep(LL[1], LL[1] - 0.02, s)).mul(sc.keep);
        c.mulAssign(pore.mul(0.55).oneMinus());
      }
      const body = select(aux.x.lessThan(0.3), 1, 0), root = smoothstep(0.9, CUT - 0.015, s.add(x.fine.mul(0.02))).mul(body).toVar();
      c.assign(mix(c, (name === 'ram' ? mix(color(FLESH.ram), color(FLESH.she), s2.w) : color(FLESH[name])).mul(0.6), root.mul(0.9))); // the skin runs out over the root of the tail fin
      // A scale is a clear plate: pale and glossy at its free edge, with a thin shadow on the next one below.
      c.mulAssign(sc.shade.mul(k.rim ?? 0.8).mul(headMask).mul(0.32).oneMinus()); c.addAssign(c.mul(0.25).add(vec3(0.009, 0.01, 0.009)).mul(sc.rim.mul(k.rim ?? 0.8).mul(headMask)));
      // Creases: gill slit, mouth, eye socket.
      const ge = float(sp.gill).sub(y.add(0.01).pow2().mul(1.6));
      const slit = smoothstep(name === 'ram' ? 0.0075 : 0.012, 0.0, abs(s.sub(ge).sub(0.004))).mul(smoothstep(-0.13, -0.08, y)).mul(smoothstep(sp.U[3] * 0.6, sp.U[3] * 0.15, y)).mul(sp.sucker ? smoothstep(-0.92, -0.6, normalize(RN).y) : 1).toVar(); // catfish are closed below
      c.assign(mix(c, c.mul(0.3).add(vec3(0.03, 0.002, 0.002).mul(s4.w)), slit.mul(name === 'ram' ? 0.75 : 0.36)));
      if (name === 'ram') { // the gill cover is a plate of its own: a thin soft skin along its edge, and a shadow under it that widens with every breath
        const high = smoothstep(sp.U[3] * 0.62, sp.U[3] * 0.2, y), from = s.sub(ge).toVar();
        c.assign(mix(c, vec3(0.15, 0.105, 0.062), smoothstep(-0.02, -0.006, from).mul(step(from, 0)).mul(high).mul(0.4)));
        c.mulAssign(smoothstep(s4.w.mul(0.022).add(0.014), 0, from).mul(step(0, from)).mul(high).mul(0.5).oneMinus());
      }
      const inMouth = smoothstep(-0.03, -0.15, aux.z).mul(body).mul(sp.sucker ? 0 : 1).toVar(); // the folded skin behind the lips
      const gape = smoothstep(0.0032, 0.0008, abs(arc)).mul(smoothstep(sp.mouth * 1.12, sp.mouth * 0.92, s)).mul(smoothstep(0.001, 0.007, s)).mul(body).mul(sp.sucker ? 0 : 1).max(inMouth).toVar();
      c.assign(mix(c, mix(vec3(0.03, 0.008, 0.006), vec3(0.006, 0.002, 0.002), inMouth), gape.mul(0.85)));
      const socket = length(vec2(s.sub(sp.eye[0]), y.sub(sp.eye[1]))).div(sp.eye[2] * 0.5);
      c.mulAssign(smoothstep(1.12, 0.95, socket).mul(smoothstep(-0.03, 0.03, y.sub(sp.eye[1])).mul(0.22).add(0.42)).add(smoothstep(1.7, 1.05, socket).mul(0.2)).mul(body).oneMinus()); // a thin dark rim that runs out into the skin
      const g = (k.g ? vec2(k.g).mul(root.oneMinus()).add(sc.grad.mul(k.relief)) : sc.grad.mul(k.relief)).add(glint).mul(headMask).toVar();
      g.x.addAssign(slit.mul(0.5)); g.y.addAssign(gape.mul(inMouth.oneMinus()).mul(arc.sign()).mul(0.3));
      // Nostrils, the crease of the preopercle and small sunken scales on the cheek.
      const no = vec2(s.sub(sp.eye[0] - sp.eye[2] * 0.74), y.sub(sp.eye[1] + sp.eye[2] * 0.12)), nr = length(name === 'cory' ? vec3(no, abs(P.z).sub(0.062)) : no).div(sp.eye[2] * 0.095); // on a broad head they need a place across it too
      const nostril = smoothstep(1.15, 0.7, nr).mul(body).toVar();
      c.mulAssign(nostril.mul(0.88).oneMinus()); g.addAssign(no.div(sp.eye[2] * 0.1).mul(smoothstep(2.2, 1.2, nr)).mul(0.35).mul(body));
      const pre = s.sub(mix(sp.gill, sp.eye[0] + sp.eye[2] * 0.5, 0.42)).add(y.sub(sp.eye[1]).mul(0.35));
      const crease = smoothstep(0.008, 0, abs(pre)).mul(smoothstep(sp.eye[1] + 0.01, sp.eye[1] - 0.03, y)).mul(smoothstep(-0.13, -0.09, y)).toVar();
      c.mulAssign(crease.mul(0.18).oneMinus()); g.x.addAssign(pre.clamp(-0.012, 0.012).div(0.012).mul(smoothstep(0.02, 0.008, abs(pre))).mul(0.3).mul(crease.greaterThan(0).select(1, 0)));
      const onCheek = smoothstep(sp.eye[0] + 0.01, sp.eye[0] + 0.05, s).mul(headMask.oneMinus()).mul(smoothstep(1.25, 1.6, socket)).mul(name === 'cory' || name === 'oto' || name === 'kuhli' ? 0 : 0.6).toVar(); if (name === 'ram') onCheek.mulAssign(smoothstep(0.17, 0.29, s.sub(y.mul(0.35))).mul(0.75));
      g.addAssign(cheek.grad.mul(onCheek).mul(0.22)); c.mulAssign(cheek.shade.mul(onCheek).mul(0.3).oneMinus());
      // Skin of the head is smooth with fine pores.
      g.addAssign(vec2(n3(s.mul(90), arc.mul(90), 1), n3(s.mul(90), arc.mul(90), 5)).mul(0.05).mul(headMask.oneMinus()).mul(smoothstep(0.03, 0.006, fwidth(s))));
      const naked = headMask.oneMinus().mul(body).toVar(), slimy = float(1).toVar();
      if (!plated && name !== 'kuhli') { // Bare skin of the head: a matt coat of slime, in which every highlight breaks up, and fine pores.
        slimy.assign(mix(float(1), smoothstep(-0.18, 0.3, n3(s.mul(34), arc.mul(40), own).add(x.dust.mul(0.45))).mul(0.75).add(0.12), naked));
        const pq = vec2(s, arc).mul(150).toVar(), pi = floor(pq), ph = hash(pi.x.mul(37).add(pi.y.mul(311)).add(50000)).toVar(), pd = length(fract(pq).sub(0.5).add(vec2(ph, fract(ph.mul(37))).sub(0.5).mul(0.5)));
        const pore = smoothstep(0.24, 0.08, pd).mul(step(0.55, fract(ph.mul(91)))).mul(smoothstep(0.35, 0.12, fwidth(pq.x))).mul(naked).toVar();
        c.mulAssign(pore.mul(0.2).oneMinus()); r.assign(mix(r, x.dust.mul(0.12).add(0.52), naked));
        g.addAssign(vec2(n3(s.mul(38), arc.mul(38), 21), n3(s.mul(38), arc.mul(38), 25)).mul(naked).mul(0.07));
      }
      if (name === 'ram') {
        const near = vec2(9).toVar(); const kx = sp.gill / 0.31, ky = sp.D[3] / 0.124, py = (b) => sp.eye[1] + (b - 0.047) * ky; // laid out on the cockatoo cichlid, fitted to any other head
        for (const [a, b] of PITS) { const v = vec2(s.sub(a * kx), y.sub(py(b))).toVar(); near.assign(select(dot(v, v).lessThan(dot(near, near)), v, near)); }
        const pr = length(near).div(0.0028).toVar(), pit = smoothstep(1.15, 0.5, pr).mul(naked).toVar();
        c.mulAssign(pit.mul(0.62).oneMinus()); c.addAssign(c.mul(smoothstep(0.5, 0, abs(pr.sub(1.5)))).mul(0.16).mul(naked)); g.addAssign(near.div(0.0028).mul(smoothstep(1.7, 0.9, pr)).mul(0.2).mul(naked));
        // Folds: upper jaw, corner of the mouth, lower jaw, and the seam between the two plates of the gill cover.
        for (const [a, b, e, d, w, k2] of [[0.058, 0.026, 0.078, -0.012, 0.0034, 0.5], [0.066, -0.008, 0.088, -0.03, 0.003, 0.55], [0.05, -0.036, 0.15, -0.088, 0.003, 0.3], [0.252, -0.036, 0.292, -0.078, 0.003, 0.3]]) {
          const q = crease2(s, y, a * kx, py(b), e * kx, py(d), w); c.mulAssign(q.d.mul(k2).mul(naked).oneMinus()); g.addAssign(q.g.mul(k2 * 0.4).mul(naked));
        }
      }
      const n = normalize(N.add(T.mul(g.x)).add(B.mul(g.y)).add(vec3(0, 1, 0).mul(k.up).mul(N.y.abs().oneMinus()))).toVar();

      // Eye: a clear dome over a flat metal iris that lies level with the skin, so iris and pupil shift under the glass as you move round.
      const X = T.negate(), eyeSide = select(isEye, aux.w, 1).toVar(), Zb = normalize(cross(X, vec3(0, 1, 0))).mul(eyeSide).toVar(), Yb = cross(Zb, X).mul(eyeSide).toVar(); // the head: forward, up, out on this side
      const [ef, eu, eo] = [EY.f, EY.u, EY.o].map((v) => X.mul(v[0]).add(Yb.mul(v[1])).add(Zb.mul(v[2])).toVar());
      const rn = normalize(RN).mul(vec3(1, 1, eyeSide)).toVar(), ed = vec3(dot(rn, ax(EY.f)), dot(rn, ax(EY.u)), dot(rn, ax(EY.o))).toVar();
      const into = vec3(dot(V, ef), dot(V, eu), dot(V, eo).max(0.3)).toVar(); // clamped, so a grazing look does not run off under the rim
      const disc = ed.xy.sub(into.xy.mul(ed.z.mul(DOME).sub(0.1).max(0).div(into.z))).toVar(); // where this line of sight meets the iris
      const h = disc.sub(vec2(sin(s4.x), sin(s4.y)).mul(0.42)).toVar(), hr = length(h).toVar(), hd = h.div(hr.max(0.01)).toVar();
      const nose = hd.x.mul(0.96).sub(hd.y.mul(0.28)).max(0), ang = hr.mul(hd.y.mul(hd.y).mul(name === 'cory' ? 0.24 : 0.03).add(1)).sub(nose.pow(5).mul(NOTCH)).toVar(), soft = fwidth(ang).max(0.012).toVar(); // a pear: round, with a small gap in front of the lens
      const iris = mix(color(IRIS[name][2]), color(IRIS[name][1]), smoothstep(-0.25, 0.45, disc.y)).toVar();
      // Radial fibres in two sizes over a mottled ground: noise along the direction only, so it has no seam.
      const fib = n3(hd.x.mul(8), hd.y.mul(8).add(ang.mul(1.4)), s5.w.mul(9)).toVar(), hair = n3(hd.x.mul(22), hd.y.mul(22).add(ang.mul(2)), s5.w.mul(9).add(2)).toVar(), mot = n3(disc.x.mul(9), disc.y.mul(9), s5.w.mul(5).add(3)).toVar();
      iris.mulAssign(fib.mul(0.26).add(hair.mul(0.2)).add(mot.mul(0.6)).add(0.85).max(0.12)); iris.assign(mix(iris, color(IRIS[name][0]), smoothstep(0.2, 0.6, hair.mul(0.6).add(mot)).mul(0.4)));
      const inner = smoothstep(PUP + 0.1, PUP + 0.045, ang).toVar(), rimR = length(disc.mul(vec2(1, 1.05))).add(mot.mul(0.05)).add(smoothstep(0.1, 0.9, disc.y).mul(0.06)).toVar(), limb = smoothstep(0.86, 1.02, rimR).toVar(), fleck = smoothstep(0.12, 0.42, n3(disc.x.mul(27), disc.y.mul(27), s5.w.mul(3).add(5)).add(mot.mul(0.35))).toVar(); // fleck: loose grains of metal
      iris.assign(mix(iris, color(IRIS[name][0]).mul(hair.mul(0.35).add(1.05)), inner.mul(smoothstep(-0.5, 0.25, mot.add(fib.mul(0.5)))).mul(SMALL ? 0.35 : 0.75))); iris.addAssign(color(IRIS[name][0]).mul(fleck).mul(0.3)); iris.mulAssign(smoothstep(0.55, 0.95, length(disc)).mul(0.5).oneMinus());
      const blue = name === 'cardinal' && !SC.skins?.cardinal; // only the real one wears its line across the eye
      const belt = blue ? smoothstep(0.02, 0.24, disc.y.add(mot.mul(0.12))).mul(smoothstep(0.98, 0.78, disc.y)) : float(1); // the blue line runs on through the upper half of the eye, the rest is dark
      if (name === 'cory') iris.mulAssign(far.mul(0.7).add(1)); // the pale ring keeps the eye in sight from afar
      if (blue) iris.mulAssign(belt.mul(0.9).add(0.35));
      if (name === 'ram') iris.mulAssign(smoothstep(0.34, 0.1, abs(disc.x.add(disc.y.mul(0.35)).add(mot.mul(0.12)))).mul(0.7).oneMinus().mul(smoothstep(0.05, 0.6, disc.y.add(mot.mul(0.25))).mul(0.45).oneMinus())); // the face stripe runs through the eye
      if (name === 'oto') iris.mulAssign(smoothstep(0.34, 0.16, abs(disc.y.add(0.1))).mul(0.55).oneMinus().mul(0.62));
      iris.mulAssign(smoothstep(0.35, 1.0, disc.y).mul(0.45).oneMinus()); // the lid shades it from above
      const hole = smoothstep(soft, soft.negate(), ang.sub(PUP + 0.015)).toVar();
      const irisN = normalize(eo.add(ef.mul(hd.x).add(eu.mul(hd.y)).mul(fib.mul(0.5).add(hair.mul(0.28)).add(0.3)))).toVar(); // a shallow cone, crumpled along the fibres
      const lens = smoothstep(PUP * 0.55, PUP, ang).mul(smoothstep(0, 0.5, hd.y.negate())).mul(vec3(0.006, 0.01, 0.013)); // the edge of the ball lens in the pupil
      const brow = smoothstep(0.8, 1.0, rimR.add(fib.mul(0.05))).mul(hole.oneMinus()).mul(name === 'kuhli' || name === 'oto' ? 0.5 : 0.8).toVar(); // clear skin with the colours of the head runs in over the rim
      const metal = hole.oneMinus().mul(limb.oneMinus()).mul(brow.oneMinus()).toVar();
      const ec = mix(mix(iris.mul(0.34), c.mul(0.22), brow).mul(limb.mul(0.72).oneMinus()), lens.mul(0.6).add(0.0006), hole).toVar();
      if (name === 'kuhli') ec.assign(mix(ec.mul(0.6), c, 0.35)); // a fold of clear skin lies over the eye
      const eye = select(isEye, 1, 0);
      const nn = normalize(mix(n, irisN.add(vec3(0, 0.3, 0)), eye));
      // What the silver mirrors and what the platelets send back: the light of the water in that direction.
      const flat = eye.oneMinus().mul(sp.sucker ? 1 : body), R = V.negate().reflect(normalize(mix(n, irisN, eye))), seen = ambientAt(positionWorld, R).toVar();
      // Glassy fish: less paint and less mirror, more of what lies behind them, most where we look along the skin. So their outline is clear all round.
      const sheer = k.sheer ? pow(dot(N, V).abs().oneMinus(), 1.3).mul(0.55).add(0.45).mul(k.sheer).max(pow(dot(N, V).abs().oneMinus(), 2).mul(smoothstep(0.24, 0.36, s)).mul(0.8)).mul(body).mul(far.mul(0.7).oneMinus()).toVar() : float(0);
      const fres = pow(float(1).sub(dot(n, V).max(0)), 4).mul(0.3).add(0.02); // a coat of slime makes the whole fish wet
      const e2 = seen.mul(vec3(1, 0.98, 0.9)).mul(float(k.mir || 0).mul(sc.id.mul(0.3).add(0.7)).mul(sc.shade.mul(0.4).oneMinus()).mul(0.8).mul(sheer.mul(0.5).oneMinus()).add(fres)).toVar();
      // Sucker: pale lips set with papillae in rings, and the dark slit of the mouth. Feelers keep their own colour.
      let sucker = name === 'kuhli' ? vec3(0.2, 0.1, 0.055) : mix(vec3(0.15, 0.115, 0.085), vec3(0.23, 0.165, 0.115), aux.y);
      if (sp.sucker) {
        const q = vec2(aux.z.mul(30).add(floor(aux.y.mul(9)).mul(0.5)), aux.y.mul(9)), knob = smoothstep(0.5, 0.15, length(fract(q).sub(0.5))).mul(smoothstep(0.95, 0.8, aux.y)).mul(smoothstep(0.18, 0.3, aux.y)).mul(smoothstep(0.6, 0.2, fwidth(q.y)));
        const lip = mix(vec3(0.17, 0.128, 0.102), vec3(0.24, 0.195, 0.16), knob).mul(mix(1, 0.65, smoothstep(0.85, 1, aux.y))), hole = smoothstep(0.24, 0.13, length(vec2(cos(aux.z.mul(6.2832)).mul(1.9), sin(aux.z.mul(6.2832))).mul(aux.y)));
        sucker = select(isDisc, mix(lip, vec3(0.02, 0.007, 0.006), hole), vec3(0.2, 0.15, 0.1));
      }
      const thru = vec3(k.thru || vec3(0)).toVar(); if (sp.sucker) thru.mulAssign(select(isBarbel, sucker.mul(vec3(3.1, 3.7, 4.1)), 1));
      const behind = k.thru ? ambientAt(positionWorld, V.negate()).toVar() : null; if (k.thru) e2.addAssign(thru.mul(behind)); // light that comes through the fish
      // Polished gill cover, and the ring of the iris, are guanine too.
      const oper = smoothstep(sp.eye[0] + sp.eye[2] * 0.45, sp.eye[0] + sp.eye[2] * 0.8, s).mul(headMask.oneMinus()).mul(smoothstep(-0.13, -0.07, y)).mul(smoothstep(sp.U[3] * 0.75, sp.U[3] * 0.2, y)).mul({ rummynose: 0.35, kuhli: 0, cory: 0.25 }[name] ?? 1);
      const GP = mix(vec4(k.gp).add(vec4(0, 0, oper.mul(0.05).mul(slimy), oper.mul(0.35).mul(slimy))), vec4(mot.mul(45).add(blue ? 610 : 720), blue ? belt.mul(0.35).add(0.5) : 0.5, inner.mul(SMALL ? 0 : 0.1).add(0.12).mul(metal).mul(belt.mul(0.85).add(0.15)), metal.mul(fleck.mul(1.5).add(0.3)).mul(belt.mul(0.85).add(0.15))), eye).toVar(); GP.w.addAssign(smoothstep(0.08, 0.5, N.y).mul(mix(float(0.4), sc.raw.mul(0.45).add(0.18), sc.keep.mul(headMask))).mul(body).mul(slimy).mul({ cory: 0.5, oto: 0.3, kuhli: 0.3 }[name] ?? 1.3)); GP.zw.mulAssign(root.oneMinus()); if (name === 'cory') GP.zw.mulAssign(far.mul(0.6).oneMinus()); // single scales of the back flash under the lamps
      GP.zw.mulAssign(slit.mul(0.4).max(gape).max(nostril).max(smoothstep(1.16, 1.0, socket).mul(body)).mul(0.9).oneMinus());
      const Ng = normalize(N.sub(T.mul(dot(N, T)).mul(smoothstep(0.03, 0.012, abs(s.sub(ge))).mul(body)))).toVar(); // crystals and slime run on over the step of the gill cover
      const sky0 = ambientAt(positionWorld, vec3(0, 1, 0)).toVar(), sky = sky0.max(U.skyColor.mul(skyDown(positionWorld)).mul(0.5)).toVar(), // in the shade of a leaf a wet skin still mirrors the bright surface further off
        sheen = platelets(GN0(k, Ng), GP, V, vec3(0, 1, 0)).mul(sky).mul(mix(float(1), sc.raw.pow(3).mul(1.1).add(0.72).add(x.dust.mul(0.35)).add(x.fine.mul(0.35)), sc.keep.mul(headMask).mul(body)).max(0.2)).toVar(); // no two scales are equally bright, and none is even
      e2.addAssign(sheen.mul(1.6).mul(root.oneMinus()));
      // The wet coat carries a soft light along the back. Under it every scale is tilted its own way, and the back is curved from head to tail:
      // while the fish turns, a bright spot runs along it from scale to scale.
      const hv = normalize(V.add(vec3(0, 1, 0))).toVar(), coat = pow(dot(normalize(Ng.add(T.mul(x.wave.mul(0.06).add(g.x.mul(naked)).add(sc.c.x.mul(sc.keep.mul(headMask)).mul(COUNT[name] * 0.16)))).add(B.mul(x.fine.mul(0.05).add(g.y.mul(naked)).add(sc.c.y.mul(sc.keep.mul(headMask)).mul(COUNT[name] * 0.12))))), hv).max(0), 30).mul(name === 'cory' ? far.mul(-0.17).add(0.25) : { kuhli: 0.15, oto: 0.2 }[name] ?? 0.5).mul(root.oneMinus()).mul(slimy);
      const gl = normalize(Ng.add(T.mul(s.sub(0.45).mul(0.9).add(sc.raw.sub(0.5).mul(0.34).mul(sc.keep)).add(sc.c.x.mul(COUNT[name] * 0.22)))).add(B.mul(id2.sub(0.5).mul(0.26).mul(sc.keep)))), gh = dot(gl, hv).max(0).toVar();
      const run = mix(pow(gh, 40).mul(0.3), pow(gh, 160), sc.keep).mul(smoothstep(0.15, 0.55, N.y)).mul(smoothstep(0.16, 0.26, s)).mul(plated ? 1 : headMask).mul(smoothstep(1, 0.88, s)).mul(sc.shade.oneMinus()).mul({ cory: 0.5, oto: 0.3, kuhli: 0.3 }[name] ?? 3);
      e2.addAssign(sky.mul(mix(vec3(1, 0.97, 0.88), spectrum(GP.x).mul(1.3), 0.3).mul(run).add(coat)).mul(body).mul(gape.oneMinus()));
      // Light that has gone through the flesh. Blue and green are lost within millimetres, so thin places glow warm against a lamp: the edge of the
      // belly, the root of the tail, and the free rear edge of the gill cover, which is only a plate. Pigment holds it back. The far side of a fish
      // always lies in its own shadow, so this takes the lamps without shadows and asks the surroundings how open the place is.
      const lid = smoothstep(0.075, 0.012, ge.sub(s)).mul(step(s, ge)).mul(smoothstep(sp.eye[0] + sp.eye[2] * 0.5, sp.eye[0] + sp.eye[2] * 0.9, s));
      const wide = mix(abs(P.z).mul(2).max(0.03), 0.02, lid.mul(0.8)), warm = exp(wide.mul(vec3(-24, -62, -95))).mul(vec3(1, 0.62, 0.42)).toVar(), open = luminance(sky0).div(luminance(U.skyColor).max(1e-4)).clamp(0, 1);
      const seep = vec3(0).toVar(), pass = float(1).toVar(), against = float(0).toVar();
      if (k.sheer) {
        pass.assign(k.bone.mul(0.7).add(k.organ.mul(0.85)).clamp(0, 0.92).oneMinus());
        c.mulAssign(sheer.mul(0.88).oneMinus()); e2.addAssign(behind.mul(vec3(0.17, 0.185, 0.16)).mul(sheer).mul(pass)); warm.assign(mix(warm.mul(0.6), vec3(0.15, 0.15, 0.12), sheer).mul(pass));
      }
      if (k.band) { // Crystals show their colour by any light, not only the lamps': from below it is the deep blue and violet of a flat angle.
        const flatly = dot(N, V).abs().toVar(); e2.addAssign(seen.max(sky.mul(0.5)).mul(spectrum(GP.x.mul(mix(float(0.7), 0.81, flatly).add(sc.raw.sub(0.5).mul(0.045))).max(442))).mul(k.band).mul(sc.raw.mul(0.9).add(0.55)).mul(x.fine.mul(0.5).add(1)).mul(sc.shade.mul(0.5).oneMinus()).mul(BAND));
      }
      lampPos.forEach((at, i) => { const L = normalize(vec3(at).sub(positionWorld)).toVar(); against.addAssign(pow(dot(V, L).negate().max(0), 2)); seep.addAssign(U.keyColor.mul(lampAt[i](positionWorld)).mul(dot(N, L).mul(-0.5).add(0.5).mul(0.005).add(pow(dot(V, L).negate().max(0), 2).mul(0.026)))); });
      e2.addAssign(seep.mul(open).mul(warm).mul(c.mul(7).add(0.12).min(1)).mul(name === 'cory' ? far.mul(-0.25).add(0.35) : { oto: 0.6, ...SC.seep }[name] ?? 1));
      if (k.sheer) c.mulAssign(k.bone.mul(0.75).max(k.organ.mul(0.4)).mul(against.min(1)).mul(body).oneMinus()); // against the light the backbone and the sac stand dark in the fish
      // The wet cornea mirrors the water around it and carries one small window of light, whatever the lamps do.
      const Re = V.negate().reflect(normalize(N.add(vec3(0, 0.12, 0)))).toVar(), glass = pow(float(1).sub(dot(N, V).max(0)), 3).mul(0.35).add(0.03);
      const win = dot(Re, normalize(V.mul(0.75).add(vec3(0.12, 1, 0.1)))).toVar(); // the bright window, a soft sheen of the surface around it, and a faint second image from the back of the lens
      // The three lamps, small and hard, high on the dome, and between them the bright rippled surface.
      const Rl = V.negate().reflect(N).toVar(), spark = float(0).toVar();
      for (const at of lampPos) { const d = dot(Rl, normalize(vec3(at).sub(positionWorld))).toVar(), e = fwidth(d).min(0.02); spark.addAssign(smoothstep(float(0.9935).sub(e), 0.9975, d).add(smoothstep(0.96, 1, d).pow(3).mul(0.04))); }
      const swell = smoothstep(-0.05, 0.35, n3(Rl.x.mul(5), Rl.z.mul(5).add(U.time.mul(0.25)), 3)).mul(smoothstep(0.45, 0.85, Rl.y)).mul(0.3);
      const wet = ambientAt(positionWorld, Re).mul(glass).add(sky.mul(smoothstep(0.955, 1, win).pow(2).mul(SMALL ? 4 : 1.5).add(spark.mul(7)).add(swell).add(smoothstep(0.55, 0.95, win).mul(0.05)).add(smoothstep(0.985, 0.996, dot(Re, normalize(V.mul(0.75).add(vec3(-0.35, -0.55, -0.1))))).mul(0.25)))).add(seen.max(sky.mul(0.5)).mul(iris).mul(metal).mul(1.1));
      const ao = mix(0.42, 1, smoothstep(-0.95, 0.5, N.y)).mul(slit.mul(0.6).oneMinus()).mul(gape.mul(0.7).oneMinus()).mul(smoothstep(1.3, 1.0, socket).mul(0.22).mul(flat).oneMinus());
      return { c: mix(select(isBarbel, sucker, c), ec, eye), n: nn, r: mix(r, 0.045, eye), m: mix(m, 0, eye), e: e2.mul(flat).add(wet.add(sheen).mul(eye)), ao: ao.mul(crease.mul(0.3).oneMinus()), sp: mix(float(0.16), 0, eye), a: smoothstep(0, 0.002, float(CUT).add(sc.raw.sub(0.5).mul(0.012)).add(x.fine.mul(plated ? 0.035 : 0.01)).add(x.dust.mul(plated ? 0.02 : 0)).sub(plated ? 0.012 : 0).sub(s.sub(sc.c.x.mul(0.8)))).mul(select(s.greaterThan(CUT - 0.08).and(dot(N, V).lessThan(0)), 0, 1)).add(eye).add(aux.x.greaterThan(4).select(1, 0)), // the last scales end one by one, and the far side does not show between them
        gn: normalize(mix(normalize(Ng.add(T.mul(glint.x.mul(2.4))).add(B.mul(glint.y.mul(2.4))).add(T.mul(sc.grad.x.mul(0.16))).add(vec3(0, 1, 0).mul(k.lift || 0.4))), irisN, eye)), gp: GP, tr: thru.mul(flat).add(FLESHY[name] && smoothstep(0.72, 1.0, s).mul(flat).mul(color(FLESHY[name]).mul(0.25)).mul(sheer.oneMinus())) };
    });
  };
}

const FLESH = { cardinal: 0x9c1410, rummynose: 0x5c6150, ram: 0x565f58, she: 0x9c7a34, cory: 0x5c5642, oto: 0x564833, hatchet: 0x5e573f, kuhli: 0x2a170e , ...SC.flesh };
const FIN = { // membrane colour, ray colour, membrane alpha, ray alpha
  cardinal: [0x74808a, 0x9ca29c, 0.05, 0.36], rummynose: [0x7c827c, 0xa2a69c, 0.05, 0.36], ram: [0x8a8f7c, 0x6e6a50, 0.34, 0.8],
  cory: [0x857a66, 0x6d5b3e, 0.42, 0.8], oto: [0x9a937e, 0xa89a74, 0.045, 0.5], hatchet: [0x858068, 0x8a8466, 0.05, 0.38], kuhli: [0xa08a78, 0xa88468, 0.06, 0.42],
};
export function finSurface(name, sp, rig, base) {
  const END_V = (tailEnd(sp) - 0.97) / sp.caudal.len; // how far along the tail rays the body ends
  return () => {
    const F = varying(attribute('faux', 'vec4')), H = varying(attribute('fbase', 'vec4'));
    const s5 = varying(rig.state(base)(5)), she = sp.she && varying(rig.state(base)(2)).w, vShe = sp.she && varying(attribute('she', 'float'));
    const part = H.w, is = (k) => abs(part.sub(k)).lessThan(0.3);
    const f = Fn(() => {
      const v = (she ? mix(F.y, vShe, she) : F.y).toVar(), u = F.x.toVar(), t = F.w;
      const [mc, rc, ma, ra] = SC.fins?.[name] ?? FIN[name];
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
      if (SC.fins?.[name]) {} else if (name === 'cardinal') {
        const red = select(caudal, smoothstep(0.5, 0.08, v), rootFade.mul(select(is(PART.anal), 0.8, 0.1)));
        c.assign(mix(c, vec3(0.2, 0.004, 0.006), red.mul(0.85))); a.addAssign(red.mul(0.45).mul(s5.y.mul(0.5).add(0.5)));
      }
      if (name === 'rummynose' && !SC.fins?.[name]) {
        const bar = smoothstep(0.13, 0.09, abs(v.sub(0.52).add(m.sub(0.6).mul(0.22)))).mul(smoothstep(0.2, 0.36, m)).toVar();
        const mid = smoothstep(0.19, 0.13, m).mul(smoothstep(0.98, 0.85, v));
        const black = bar.max(mid);
        c.assign(select(caudal, mix(color(0xb4b6aa), vec3(0.004), black), c));
        a.assign(select(caudal, mix(mix(float(0.12), 0.5, ray).mul(smoothstep(1.0, 0.93, v)), 0.95, black), a));
      }
      if (name === 'ram' && !SC.fins?.ram) {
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
        a.addAssign(select(pec, -0.2, mix(select(caudal, lobe.mul(0.4), 0.22), brood.mul(0.2).add(0.02), she))); a.assign(select(pec, mix(0.03, 0.34, ray).mul(mix(1, 0.6, v)), a)); c.assign(mix(c, mix(color(0xa9ada0), color(0xb39a60), she), select(pec, 0.7, 0))); a.assign(max(a, tar.max(eyeSpot).mul(0.94)));
      }
      if (name === 'cory' && !SC.fins?.[name]) {
        const spine = smoothstep(0.9, 0.3, u).mul(select(is(PART.pectoral).or(is(PART.pelvic)), 1, 0));
        const org = select(is(PART.pectoral).or(is(PART.pelvic)), smoothstep(4.5, 0.2, u).mul(0.75), 0);
        c.assign(mix(c, color(0xc06a18), spine.max(org))); a.assign(max(a, spine.max(org.mul(0.75))));
        const q = vec2(v.mul(6), t.mul(select(caudal, 9, 5))), i = floor(q), d = length(fract(q).sub(0.5));
        const tiny = smoothstep(0.22, 0.6, max(fwidth(v.mul(6)), fwidth(t.mul(9)))).toVar(); // dots finer than a pixel: an even smoky fin
        const dots = mix(smoothstep(0.42, 0.25, d).mul(step(0.18, hash(i.x.mul(13).add(i.y.mul(37)).add(100)))), 0.42, tiny).mul(select(caudal.or(is(PART.median)), 1, 0));
        c.assign(mix(c, color(0x2e2a26), dots.mul(0.85))); a.assign(max(a, dots.mul(0.68)));
        a.assign(max(a, smoothstep(0.8, 0.3, u).mul(select(is(PART.median), 0.9, 0))));
        c.mulAssign(tiny.mul(0.45).oneMinus()); a.assign(mix(a, max(a, select(caudal.or(is(PART.median)), 0.46, 0)).min(0.6), tiny)); // what is above 0.65 is drawn with depth: a fin must not flicker between the two from pixel to pixel
      }
      if (name === 'oto') {
        const dots = smoothstep(0.32, 0.2, abs(fract(v.mul(5).add(select(caudal, m.mul(1.2), 0))).sub(0.5))).mul(ray).toVar(); // bands of dark dashes on the rays, glass between them
        c.assign(mix(c, color(0x35281a), dots.mul(0.6))); a.addAssign(dots.mul(0.12));
        c.assign(mix(c, color(0x1e1a16), select(caudal, smoothstep(0.22, 0.02, v), 0)));
      }
      if (name === 'hatchet' && !SC.fins?.[name]) c.assign(mix(c, color(0x3a3020), select(is(PART.pectoral), smoothstep(1.2, 0.3, u).mul(0.7), rootFade.mul(0.5))));
      // The first ray of every fin is the stout one.
      const lead = max(smoothstep(0.075, 0.02, t).mul(select(caudal, 0, 1)), smoothstep(0.88, 0.96, m).mul(select(caudal, 1, 0))).mul(smoothstep(1, 0.75, v).mul(0.4).add(0.6)).toVar();
      a.assign(max(a, lead.mul(0.6))); c.mulAssign(lead.mul(0.3).oneMinus());
      if ((name === 'cardinal' || name === 'rummynose') && !SC.fins?.[name]) { c.assign(mix(c, color(0xb4c0c2), lead.mul(select(caudal, 0.35, 0.85)))); a.assign(max(a, lead.mul(0.62))); } // milky front edge
      if (she) a.mulAssign(smoothstep(1.0, 0.985, v)); // the fin of the female ends here, inside the mesh of the male
      if (name === 'ram' && !SC.fins?.ram) { const stump = select(is(PART.pectoral), smoothstep(0.26, 0.1, v.sub(ray.mul(0.1))), 0).toVar(); c.assign(mix(c, mix(vec3(0.085, 0.07, 0.042), vec3(0.2, 0.13, 0.04), she), stump)); a.assign(mix(a, 0.97, stump)); a.mulAssign(select(is(PART.pectoral), smoothstep(-0.005, 0.075, v.sub(m.pow(4).mul(0.05))), 1)); } // the muscle that moves the fin
      const flesh = select(caudal, smoothstep(END_V + 0.3, END_V - 0.06, v.sub(ray.mul(0.1))), 0); // the muscle of the tail base runs a little way into the fin, furthest along the rays
      c.assign(mix(c, she ? mix(color(FLESH.ram), color(FLESH.she), she) : color(FLESH[name]), flesh)); a.assign(mix(a, 1, flesh));
      return vec4(c, a.clamp(0, 0.98));
    })().toVar();
    // tankMaterial turns blades towards the viewer; undo that sign for the upward tilt so both faces catch the lamps.
    const N0 = normalize(normalWorldGeometry), sg = select(dot(N0, cameraPosition.sub(positionWorld)).greaterThanEqual(0), 1, -1), N = N0.mul(sg);
    // The margin is so thin that it shows the colours of a soap film, changing with the angle.
    const V = normalize(cameraPosition.sub(positionWorld)), along = she ? mix(F.y, vShe, she) : F.y;
    const film = spectrum(dot(N, V).mul(170).add(H.y.mul(300)).add(430)).mul(ambientAt(positionWorld, N)).mul(smoothstep(0.55, 0.97, along)).mul(0.16);
    return { color: f.rgb.mul(0.6), alpha: f.a, airy: true, depthWrite: true, mask: f.a.greaterThan(0.012), roughness: float(0.3), translucency: f.rgb.mul(f.a.mul(-0.75).add(1.5)), // a thin film: lit from behind it glows in its own colour, the denser rays stay darker
      emissive: film, normal: normalize(N.add(vec3(0, 0.2, 0).mul(N.y.abs().oneMinus()))).mul(sg) };
  };
}
