// The arches of the far sea: strands of something between horn and coral that wind about each other, melt together and part again.
import { Vector3 } from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uv, attribute, positionWorld, normalWorldGeometry, mix, smoothstep, step, abs, floor, fract, normalize, color, cross, sin, min, max } from 'three/tsl';
import { noise3, hash1, rng } from '../core/noise.js';
import { tankMaterial } from '../core/material.js';
import { WATER_Y, HALF } from '../config.js';
import { groundSkin, awake, swell } from './glow.js';
import { buildSubstrate } from '../scene/substrate.js';
import { vertexNormals, relief, levels, mergeParts, placeSplit, proxy, fb, bakeSurface, cellular, natural, sstep } from '../scene/meshkit.js';

const cat = (a, b, c, d, t) => a.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
/** Even points along a strand: [x, y, z, radius] in world units. */
export function smooth(pts, step, ring) {
  const P = pts.map((p) => p.map((v) => v / 10)), n = P.length, fine = [];
  const at = (i) => (ring ? P[((i % (n - 1)) + n - 1) % (n - 1)] : i < 0 ? P[0].map((v, k) => 2 * v - P[1][k]) : i >= n ? P[n - 1].map((v, k) => 2 * v - P[n - 2][k]) : P[i]);
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 12; k++) fine.push(cat(at(i - 1), at(i), at(i + 1), at(i + 2), k / 12));
  fine.push(P[n - 1]);
  const s = [0]; for (let i = 1; i < fine.length; i++) s.push(s[i - 1] + Math.hypot(...[0, 1, 2].map((k) => fine[i][k] - fine[i - 1][k])));
  const L = s[s.length - 1], m = Math.max(6, Math.round(L / step)), out = [];
  for (let i = 0, j = 0; i <= m; i++) { const w = (L * i) / m; while (j < s.length - 2 && s[j + 1] < w) j++; const t = (w - s[j]) / Math.max(1e-6, s[j + 1] - s[j]); out.push(fine[j].map((v, k) => v + (fine[j + 1][k] - v) * t)); }
  return { pts: out, L };
}

function material(renderer, feet) {
  // Cords of fibre that run along the strand, part and close again; a season shows as a low step across them; long pores where it was fed.
  const T = bakeSurface(renderer, [2048, 1024], Fn(() => {
    const p = uv(), bend = fb(p.mul(vec2(3, 4)), vec2(3, 4), 4).sub(0.5).toVar(), v = p.y.add(bend.mul(0.075)).toVar();
    const cord = (n, o, sharp) => { const k = v.mul(n).add(o).toVar(), i = floor(k).toVar(), f = fract(k).toVar(), h = hash1(vec2(i.add(n).mod(n), o * 9 + 2)); return vec2(h, smoothstep(0, sharp, min(f, f.oneMinus()))); };
    const a = cord(4, 0.2, 0.36).toVar(), b = cord(13, 0.55, 0.5).toVar(), fib = fb(vec2(p.x, v).mul(vec2(5, 80)), vec2(5, 80), 4).toVar(), broad = fb(p.mul(vec2(3, 3)), vec2(3), 5, 0.6).toVar();
    const w = p.x.add(fb(p.mul(vec2(4, 6)), vec2(4, 6), 4).sub(0.5).mul(0.09)).mul(9).toVar(), grow = smoothstep(0, 0.9, fract(w)).mul(smoothstep(1, 0.94, fract(w))).toVar();
    const pt = cellular(vec2(p.x.mul(12), v.mul(34)), vec2(12, 34)).toVar(), pore = smoothstep(0.3, 0.12, pt.x).mul(step(0.86, pt.z)).toVar();
    // Fine cracks run with the fibre and jump across it; between them the horn has grown in little plates.
    const kc = cellular(vec2(p.x.mul(10).add(bend.mul(1.5)), v.mul(52)), vec2(10, 52)).toVar(), crack = smoothstep(0.1, 0.02, kc.y.sub(kc.x)).mul(smoothstep(0.35, 0.6, broad)).toVar(), knob = smoothstep(0.5, 0.1, cellular(vec2(p.x.mul(44), v.mul(66)), vec2(44, 66)).x).mul(smoothstep(0.62, 0.45, broad));
    const h = float(0.12).add(a.y.mul(0.2)).add(a.x.mul(0.1)).add(b.y.mul(0.11)).add(b.x.mul(0.07)).add(fib.sub(0.5).mul(0.3)).add(grow.mul(0.025)).add(broad.sub(0.5).mul(0.25)).sub(pore.mul(0.34)).sub(crack.mul(0.3)).add(knob.mul(0.12));
    return vec4(h.clamp(0, 1), broad, fib, pore);
  })(), { w: 2, h: 1.2, relief: 0.05, name: 'grown' });
  const A = attribute('aA', 'vec4'), B = attribute('aB', 'vec4'), Q = attribute('aT', 'vec4'); // A: along, around 0..1, cavity, tone. B: repeats round, melted, dead, thickness
  const N = normalize(normalWorldGeometry), t = normalize(Q.xyz), s = normalize(cross(N, t)), st = vec2(A.x.div(2).add(A.w.mul(7)), A.y.mul(B.x).add(A.x.mul(0.17))).toVar();
  const f = T.a.sample(st).toVar(), g = T.b.sample(st).toVar(), slow = T.a.sample(st.mul(vec2(0.23, 1)).add(0.31)).toVar(), h = f.w, n = f.x, y = positionWorld.y;
  const rag = slow.x.sub(0.5).mul(0.5).add(h.sub(0.5).mul(0.2)), wet = smoothstep(0.02, -0.06, y.sub(WATER_Y).add(rag.mul(0.15))).toVar(), damp = smoothstep(0.75, 0.05, y.sub(WATER_Y).add(rag.mul(0.8))).toVar();
  const cav = A.z.clamp(-1.5, 1.5);
  // Horn: olive black in the furrows, worn to pale bone where it stands out. Never warm: in this sea warm pigment turns to flesh.
  const wear = h.add(cav.mul(0.13)).add(N.y.mul(0.07)).add(slow.x.sub(0.5).mul(0.55)).toVar();
  let c = mix(color(0x11120f), color(0x34352d), smoothstep(0.2, 0.55, h)); c = mix(c, color(0x6c6d5e), smoothstep(0.55, 0.88, wear)); c = mix(c, color(0xb4b59e), smoothstep(0.78, 1.05, wear).mul(0.9));
  c = mix(c, color(0x0c0d0b), smoothstep(0.1, 1.3, cav.negate().add(h.oneMinus().sub(0.55).mul(0.8))).mul(0.85));
  c = mix(c, color(0x8d8e80).mul(h.mul(0.6).add(0.35)), B.z.mul(0.7)); // the dead ones have bleached
  c = c.mul(n.sub(0.5).mul(0.9).add(1)).mul(mix(1, 0.8, wet)).mul(damp.mul(wet.oneMinus()).mul(-0.4).add(1));
  // Where the sea stands it leaves a broken salt line; under it a dark film, and dust on whatever faces up.
  const rim = y.sub(WATER_Y).add(rag.mul(0.3)); c = mix(c, color(0xc3c3b2), smoothstep(0.05, 0, abs(rim.sub(0.62))).mul(smoothstep(0.45, 0.62, n)).mul(0.45));
  c = mix(c, color(0x7f8c78).mul(h.add(0.45)), smoothstep(0.56, 0.7, slow.y.mul(0.6).add(slow.x.mul(0.5)).add(N.y.mul(0.08))).mul(smoothstep(0.3, 1.2, y.sub(WATER_Y))).mul(0.7)); // a thin green crust, only up in the air
  c = mix(c, color(0x4c4d48).mul(0.7), smoothstep(0.35, 0.95, N.y).mul(smoothstep(0.7, 0.35, h)).mul(wet).mul(0.7));
  c = feet(c, positionWorld, st.mul(vec2(2, 1.2)), h, n, slow.x, N.y, float(1)).xyz;
  const nn = normalize(N.add(t.mul(g.x.sub(0.5).mul(2.8))).add(s.mul(g.y.sub(0.5).mul(2.8)))), film = damp.mul(wet.oneMinus());
  // At night the pores and cracks of the old horn give light, in drifts, bluer the higher they lie.
  const vein = smoothstep(0.32, 0.12, h).mul(0.6).add(f.w.mul(1.5)).mul(smoothstep(0.42, 0.66, slow.y.mul(0.6).add(slow.x.mul(0.5)))).mul(swell(positionWorld.xz.add(y.mul(0.8)), 0.8, 0.8).mul(0.85).add(0.15)), lum = mix(vec3(0.02, 0.42, 0.5), vec3(0.16, 0.16, 0.75), smoothstep(1, 8, y)).mul(vein).mul(awake(0.75)).mul(1.1);
  return tankMaterial({ name: 'grown', solid: true, emissive: lum, color: c.max(0.003), normal: nn, ao: f.z.mul(0.65).add(0.35).mul(smoothstep(-1.4, 0.4, cav).mul(0.65).add(0.35)), roughness: mix(float(0.68), 0.4, smoothstep(0.5, 0.85, wear)), specular: mix(0.35, 0.6, smoothstep(0.45, 0.8, h)), clearcoat: film.mul(0.6), clearcoatRoughness: float(0.16) });
}

export function buildGround(world) {
  world.natural = natural; world.groundSkin = groundSkin; buildSubstrate(world);
  const { layout, ground } = world, r = rng(5), parts = [], v = new Vector3(), groups = {};
  for (const w of layout.wood) { const S = smooth(w.pts, w.pts[3][3] > 1.6 ? 0.075 : 0.05, w.ring); Object.assign(S, { w, tone: r() }); (groups[w.group] ||= []).push(S); }
  for (const list of Object.values(groups)) for (const S of list) {
    const { pts, w, tone } = S, m = pts.length, rad = Math.max(...pts.map((p) => p[3])), sides = Math.max(10, Math.min(22, Math.round(rad * 38 + 6))), nv = m * (sides + 1), pos = new Float32Array(nv * 3), A = new Float32Array(nv * 4), B = new Float32Array(nv * 4), Q = new Float32Array(nv * 4), idx = [];
    let ref = null, along = 0; const rep = Math.max(1, Math.round((6.283 * rad) / 1.2)), rest = list.filter((o) => o !== S), lump = r() * 90;
    // Frames carried along the strand. A closed one gets back to where it started by turning the rest away bit by bit.
    const F = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)], t = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); ref ||= Math.abs(t.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0); const x = new Vector3().crossVectors(t, ref).normalize(), y = new Vector3().crossVectors(x, t); ref = y.clone(); return [t, x, y]; });
    for (let i = 0; i < m; i++) {
      const p = pts[i], [t, x, y] = F[i]; if (i) along += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      const close = rest.map((o) => { let best = 0, d = 1e9; for (let k = 0; k < o.pts.length; k += 2) { const e = (o.pts[k][0] - p[0]) ** 2 + (o.pts[k][1] - p[1]) ** 2 + (o.pts[k][2] - p[2]) ** 2; if (e < d) { d = e; best = k; } } return [o.pts, best, Math.sqrt(d)]; }).filter(([o, k, d]) => d < p[3] + o[k][3] + 0.5);
      for (let j = 0; j <= sides; j++) {
        const a = ((j % sides) / sides) * 6.2832, c = Math.cos(a), s = Math.sin(a); v.copy(x).multiplyScalar(c).addScaledVector(y, s);
        const bump = 1 + 0.2 * (noise3(along * 1.3 + lump, c * 1.2, s * 1.2) - 0.5) + 0.1 * (noise3(along * 5.2, c * 2.4 + lump, s * 2.4) - 0.5) + 0.09 * Math.sin(a * 2 + along * 0.9 + lump) + 0.05 * Math.sin(a * 5 - along * 1.3 + lump * 3) + 0.05 * (noise3(along * 11 + lump, 3, 1) - 0.5);
        let R = p[3] * bump; const px = p[0] + v.x * R, py = p[1] + v.y * R, pz = p[2] + v.z * R; let melt = 0;
        // Where two strands come close the hollow between them is filled: a soft union.
        for (const [o, k] of close) for (let e = Math.max(0, k - 6); e <= Math.min(o.length - 1, k + 6); e += 2) { const d = Math.hypot(o[e][0] - px, o[e][1] - py, o[e][2] - pz) - o[e][3], K = 0.17 + 0.5 * Math.min(p[3], o[e][3]), h = Math.max(0, K - Math.abs(d)) / K; melt = Math.max(melt, h * h * K * 0.27); }
        R += melt; const i3 = (i * (sides + 1) + j) * 3, i4 = (i3 / 3) * 4;
        pos[i3] = Math.max(-HALF.x + 0.03, Math.min(HALF.x - 0.03, p[0] + v.x * R)); pos[i3 + 1] = Math.max(0.03, p[1] + v.y * R); pos[i3 + 2] = Math.max(-HALF.z + 0.03, Math.min(HALF.z - 0.03, p[2] + v.z * R));
        A[i4] = along; A[i4 + 1] = j / sides; A[i4 + 3] = tone; B[i4] = rep; B[i4 + 1] = melt; B[i4 + 2] = w.dead ?? 0; B[i4 + 3] = p[3]; Q[i4] = t.x; Q[i4 + 1] = t.y; Q[i4 + 2] = t.z;
        if (i < m - 1 && j < sides) { const g = i * (sides + 1) + j, h = g + sides + 1; idx.push(g, h, g + 1, h, h + 1, g + 1); }
      }
      if (i % 2 === 0) world.occ.splat(p[0], p[1], p[2], p[3] * 0.9, 3, [0.15, 0.15, 0.12]);
    }
    const ix = Uint32Array.from(idx), nrm = vertexNormals(pos, ix);
    for (let i = 0; i < m; i++) { const a = i * (sides + 1) * 3, b = a + sides * 3; for (let k = 0; k < 3; k++) nrm[a + k] = nrm[b + k] = (nrm[a + k] + nrm[b + k]) / 2; } // no seam along the strand
    // Outwards, whichever way the winding came out.
    { const o = 20 % m, i3 = o * (sides + 1) * 3, d = nrm[i3] * (pos[i3] - pts[o][0]) + nrm[i3 + 1] * (pos[i3 + 1] - pts[o][1]) + nrm[i3 + 2] * (pos[i3 + 2] - pts[o][2]); if (d < 0) { for (let i = 0; i < nrm.length; i++) nrm[i] = -nrm[i]; for (let i = 0; i < ix.length; i += 3) { const e = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = e; } } }
    const cv = relief(pos, nrm, ix, 8); for (let i = 0; i < nv; i++) A[i * 4 + 2] = cv[i] / (0.1 * rad);
    const part = levels({ pos, nrm, idx: ix, attrs: { aA: A, aB: B, aT: Q } }, rad, world.buried); parts.push(part);
    world.hard.push({ id: w.id, kind: 'wood', mesh: proxy(part) });
  }
  placeSplit(world, mergeParts(parts), material(world.renderer, world.feet.spare), 'grown', { order: -2 });
}
