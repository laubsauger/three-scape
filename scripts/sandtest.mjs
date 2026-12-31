// The ground must neither lose nor make matter, and must come to rest no steeper than its kind can stand. No browser needed.
// node scripts/sandtest.mjs
import { createSand, SIZE, SPAN, SLOPE } from '../src/scene/sand.js';
import { createGround } from '../src/scene/ground.js';
import layout from '../src/scene/layout.js';

const [W, H] = SIZE, CX = SPAN[0] / W, CZ = SPAN[1] / H;
let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info}`); if (!ok) failed++; };
const flat = (edge) => createSand(() => ({ y: 1, edge, gap: 9, land: -9 }));
/** How sharply the ground bends, all in all. */
const bent = (s) => { let sum = 0; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const c = j * W + i; sum += (4 * s.off[c] - s.off[c - 1] - s.off[c + 1] - s.off[c - W] - s.off[c + W]) ** 2; } return Math.sqrt(sum); };
const run = (s, seconds) => { let worst = 0, sum = 0; const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { const t = performance.now(); s.step(1 / 60); const d = performance.now() - t; worst = Math.max(worst, d); sum += d; } return { worst, mean: sum / n }; };
/** Steepest step between neighbours beyond what is allowed: the natural slope, or the slope the ground had at rest. */
const excess = (s, natural) => {
  let most = -9; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const x = i + a, z = j + b; if (x >= W || z < 0 || z >= H) continue;
    const c = j * W + i, e = z * W + x, r = s.rest[c] - s.rest[e], d = r + s.off[c] - s.off[e], run = Math.hypot(a * CX, b * CZ), from = d > 0 ? c : e;
    most = Math.max(most, (Math.abs(d) - Math.max(Math.abs(r), run * natural(s, from))) / run);
  } return most;
};
const own = (s, c) => SLOPE[['sand', 'gravel', 'soil'][s.kinds[c]]];

for (const [name, edge] of [['sand', -2], ['gravel', 0], ['soil', 2]]) {
  const s = flat(edge), v = s.dig(0, 0, 0.6, 0.45); check(`${name}: dig moves matter`, v > 0.05 && Math.abs(s.volume()) < 1e-9);
  s.dig(0.3, 0.1, 0.6, 0.45); const before = excess(s, own); run(s, 12);
  check(`${name}: volume kept while sliding`, Math.abs(s.volume()) < 1e-9, s.volume().toExponential(1));
  check(`${name}: a too steep pit comes to rest at its slope`, before > 0.1 && excess(s, own) < 0.02, `${before.toFixed(2)} -> ${excess(s, own).toFixed(3)}`);
  check(`${name}: nothing left to do`, s.busy === 0, `busy ${s.busy}`);
}
{ const a = flat(-2), b = flat(2); for (const s of [a, b]) { s.fill(0, 0, 0.5, 0.5); run(s, 12); } check('soil stands steeper than sand', b.offset(0, 0) > a.offset(0, 0) + 0.02, `${b.offset(0, 0).toFixed(3)} > ${a.offset(0, 0).toFixed(3)}`); }
{ const s = flat(-2), v = s.fill(0, 0, 0.3, 0.2); check('fill adds what it says', Math.abs(s.volume() - v) < 1e-9 && v > 0); s.push(0, 0, 1, 0, 0.4, 0.15); check('push keeps volume and carries it ahead', Math.abs(s.volume() - v) < 1e-9 && s.offset(1.2, 0) > 0.05, s.offset(1.2, 0).toFixed(3)); }
{ const s = flat(-2), lies = (u) => -u.offset(1, 1), told = (...v) => v.map((x) => x.toFixed(4)).join(' -> '); s.dig(1, 1, 0.12, 0.03); const a = lies(s); run(s, 20); const b = lies(s); run(s, 580); check('a single faint mark blurs away, over minutes', b > a * 0.6 && lies(s) < a * 0.25, told(a, b, lies(s))); check('and loses no volume', Math.abs(s.volume()) < 1e-9);
  const p = flat(-2); for (let i = 0; i < 12; i++) { p.push(0.4, 1, 1.2, 0, 0.14, 0.03); run(p, 20); } const g = lies(p); run(p, 1800); check('the same path again and again wears into a groove that lasts', g > a && lies(p) > g * 0.75, told(g, lies(p)));
  const kinds = [-2, -0.1, 3].map((e) => { const u = flat(e); u.dig(1, 1, 0.12, 0.03); const h = lies(u); run(u, 240); return lies(u) / h; }); check('gravel and soil hold a mark longer than sand', kinds[0] < kinds[1] && kinds[1] < kinds[2], kinds.map((k) => k.toFixed(2)).join(' '));
  const v = flat(-2); for (let i = 0; i < 9; i++) v.fill(-3.4 + i * 0.1, 1, 0.2, 0.1); run(v, 5); const top = () => v.offset(-3, 1), r0 = top(); run(v, 7200); check('the current rounds a ridge in hours, not minutes', top() < r0 * 0.95 && top() > r0 * 0.4, `${r0.toFixed(3)} -> ${top().toFixed(3)}`); }
{ // saving
  const g = createGround(layout), look = (x, z) => ({ y: g.bed(x, z), edge: g.pathEdge(x, z), gap: 9, land: g.landEdge(x, z) }), s = createSand(look), t = createSand(look); s.push(1, 2, 2.4, 0.5, 0.2, 0.08); s.dig(3.8, 3, 0.4, 0.2); run(s, 30); t.dig(-3, 3, 0.4, 0.2);
  const bytes = s.save(), ok = t.load(bytes); let far = 0; for (let c = 0; c < W * H; c++) far = Math.max(far, Math.abs(s.off[c] - t.off[c]), Math.abs(s.drift[c * 2] - t.drift[c * 2]), Math.abs(s.wear[c] - t.wear[c])); check('a saved ground comes back, in place of the present one', ok && far < 0.004, `${bytes.length} bytes, off by ${far.toFixed(4)}`);
  const seen = new Set(); t.flush((c) => seen.add(c)); let unseen = 0; for (let c = 0; c < W * H; c++) if (t.off[c] && !seen.has(c)) unseen++; check('and is drawn', !unseen && seen.size > 50); check('volume survives', Math.abs(t.volume()) < 1e-4, t.volume().toExponential(1));
  { t.reset(); const seen = new Set(); t.flush((c, h, f, x, z) => { if (h || f || x || z) seen.add(c); }); run(t, 5); check('laid afresh: level, stones back, drawn, and it stays so', !seen.size && !t.off.some(Boolean) && !t.drift.some(Boolean) && !t.wear.some(Boolean) && t.save().length < 3100); }
  const other = createSand((x, z) => ({ ...look(x, z), y: g.bed(x, z) + (Math.hypot(x - 5, z) < 1 ? 0.1 : 0) })); check('never into another layout, nor damaged', !other.load(bytes) && !other.off.some(Boolean) && !t.load(bytes.slice(0, -1)) && !t.load(new Uint8Array(5)) && !t.load(null)); }
{ const t = flat(-2); t.dig(1, 1, 0.6, 0.3); run(t, 12); const c = t.offset(1, 1), was = bent(t); run(t, 3600); check('a pit keeps most of its depth over an hour', t.offset(1, 1) < c * 0.6, `${c.toFixed(3)} -> ${t.offset(1, 1).toFixed(3)}`); check('and its flanks get softer', bent(t) < was * 0.95, `${was.toFixed(2)} -> ${bent(t).toFixed(2)}`); check('with its volume', Math.abs(t.volume()) < 1e-9); }
{ // six catfish at the same three spots for an hour: the ground is moved for good, but no spot is emptied or flooded
  const g = createGround(layout), s = createSand((x, z) => ({ y: g.bed(x, z), edge: g.pathEdge(x, z), gap: 9, land: g.landEdge(x, z) })); let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, spots = [[3.8, 3.3], [1.9, -1.4], [0.9, 1.3]]; let slow = 0;
  for (let i = 0; i < 3600 * 60; i++) {
    if (i % 40 === 0) { const [x, z] = spots[(i / 36000 | 0) % 3], a = r() * 6.28, px = x + (r() - 0.5) * 1.6, pz = z + (r() - 0.5) * 1.6, d = 0.015 + 0.05 * r(); s.dig(px, pz, 0.1 + 0.1 * r(), d); s.push(px, pz, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.14, d * 0.6); }
    const t = performance.now(); s.step(1 / 60); slow += performance.now() - t; if (i % 3 === 0) s.flush(() => {});
  }
  let low = 0, high = 0, close = 0, spent = 0; for (let c = 0; c < W * H; c++) { low = Math.min(low, s.off[c]); high = Math.max(high, s.off[c]); if (s.lo[c] < -0.05 && s.off[c] < s.lo[c] * 0.95) spent++; if (Math.abs(s.off[c]) > 0.01) close++; }
  check('an hour of digging: volume kept', Math.abs(s.volume()) < 1e-7, s.volume().toExponential(1)); check('no spot emptied or flooded', low > -0.42 && high < 0.42 && spent < 12, `${low.toFixed(2)} to ${high.toFixed(2)}, ${spent} cells dug out`); check('and it shows', close > 150, `${close} cells changed, ${(slow / 216000).toFixed(4)} ms a frame`);
}
{ // loose stones: a pit pushes them to its rim and no further, they stay there, and none is pressed into glass or stone
  const s = flat(-2), at = (x, z) => { const c = Math.floor((x + 12) / CX) + W * Math.floor((z + 4.5) / CZ), hx = ((c % W) + 0.5) * CX - 12, hz = (Math.floor(c / W) + 0.5) * CZ - 4.5; return Math.hypot(hx + s.drift[c * 2], hz + s.drift[c * 2 + 1]); };
  s.dig(0, 0, 0.5, 0.3); const near = at(0.2, 0.1), far = at(0.9, 0); check('a pit rolls its stones to the rim', near > 0.4 && near < 0.66 && Math.abs(far - 0.9) < CX, `${near.toFixed(2)}, ${far.toFixed(2)}`);
  run(s, 120); const lies = at(0.2, 0.1); run(s, 1800); check('and there they stay', Math.abs(at(0.2, 0.1) - lies) < 0.02 && Math.abs(lies - near) < 0.25, `${near.toFixed(2)}, ${lies.toFixed(2)}, ${at(0.2, 0.1).toFixed(2)}`);
  { const u = flat(-2); for (let i = 0; i < 8; i++) u.dig(0.55, 0, 0.35, 0.12); let m = 0; const x0 = u.drift.slice(); run(u, 60); for (let c = 0; c < W * H; c++) m = Math.max(m, Math.hypot(u.drift[c * 2] - x0[c * 2], u.drift[c * 2 + 1] - x0[c * 2 + 1])); check('undermined stones roll in', m > 0.03, m.toFixed(3)); }
  const t = flat(-2); t.push(0, 0, 1, 0, 0.3, 0.15); let sx = 0; for (let c = 0; c < W * H; c++) sx += t.drift[c * 2]; check('a push carries stones ahead', sx > 1, sx.toFixed(1));
  const w = createSand((x) => ({ y: 1, edge: -2, gap: x, land: -9 })); for (let i = 0; i < 300; i++) w.dig(0.2 + (i % 7) * 0.1, (i % 11) * 0.4 - 2, 0.4, 0.2); let bad = 0, most = 0;
  for (let c = 0; c < W * H; c++) { const [a, b] = [w.drift[c * 2], w.drift[c * 2 + 1]]; most = Math.max(most, Math.hypot(a, b)); if (a || b) { const x = ((c % W) + 0.5) * CX - 12 + a; if (x < -0.05 || Math.abs((Math.floor(c / W) + 0.5) * CZ - 4.5 + b) > 4.25) bad++; } } check('stones keep out of stone and glass', !bad && most <= 0.6 + 1e-6, `furthest ${most.toFixed(2)}`); }
{ // corners, panes, and clumsy hands on the real ground
  const g = createGround(layout), s = createSand((x, z) => ({ y: g.bed(x, z), edge: g.pathEdge(x, z), gap: 9, land: g.landEdge(x, z) })); let v = 0, q = 1; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) { const x = r() * 26 - 13, z = r() * 10 - 5, k = i % 3; if (k === 0) s.dig(x, z, 0.05 + r(), r()); else if (k === 1) s.push(x, z, r() * 4 - 2, r() * 4 - 2, 0.05 + r() * 0.6, r() * 0.4); else v += s.fill(x, z, 0.05 + r() * 0.8, r()); s.step(1 / 60); }
  const load = run(s, 40); let out = 0, edge = 0; for (let c = 0; c < W * H; c++) { if (s.off[c] < s.lo[c] - 1e-6 || s.off[c] > s.hi[c] + 1e-6 || s.rest[c] + s.off[c] < 0.05) out++; const x = Math.abs(((c % W) + 0.5) * CX - 12), z = Math.abs((((c / W) | 0) + 0.5) * CZ - 4.5); if ((x > 11.7 || z > 4.2) && s.off[c]) edge++; }
  check('400 wild strokes: volume', Math.abs(s.volume() - v) < 1e-7, `${v.toFixed(3)} poured`); check('limits hold everywhere', !out && !edge); check('it settles, but for high heaps that still even out', s.busy < 200, `busy ${s.busy}, slowest frame ${load.worst.toFixed(2)} ms, mean ${load.mean.toFixed(3)} ms`);
}
{ // the ground as it is seen: it trickles after what was moved, and no patch or stone ever jumps
  const s = createSand(() => ({ y: 1, edge: -2, gap: 9, land: -9 }), true), map = new Float32Array(W * H), roll = new Float32Array(W * H * 2); let jump = 0, hop = 0, first = 0, end = 0;
  const look = (f) => s.flush((c, h, _, x, z) => { if (Math.abs(h - map[c]) > 0.003) first++; jump = Math.max(jump, Math.abs(h - map[c])); hop = Math.max(hop, Math.hypot(x - roll[c * 2], z - roll[c * 2 + 1])); map[c] = h; roll[c * 2] = x; roll[c * 2 + 1] = z; end = f; });
  s.dig(0, 0, 0.2, 0.012); s.push(0, 0, 0.1, 0.28, 0.2, 0.0072); for (let f = 0; f < 600; f++) { s.step(1 / 60); if (f % 2) look(f); }
  let off = 0; for (let c = 0; c < W * H; c++) off = Math.max(off, Math.abs(map[c] - s.off[c])); check('a dig is seen to trickle, never to drop', jump < 0.004 && first < 6 && hop < 0.02, `most in one picture ${jump.toFixed(4)}, stones ${hop.toFixed(4)}`); check('and the seen ground ends where the matter is', off < 1e-3 && Math.abs(s.offset(0, 0)) > 0.004, off.toExponential(1));
  s.dig(1, 1, 0.3, 0.2); const t = createSand(() => ({ y: 1, edge: -2, gap: 9, land: -9 }), true); t.load(s.save()); check('a ground brought back is there at once', Math.abs(t.offset(1, 1) - s.off[Math.floor(13 / CX) + W * Math.floor(5.5 / CZ)]) < 0.03 && t.offset(1, 1) < -0.05); t.reset(); check('and so is a fresh one', t.offset(1, 1) === 0); }
{ const s = flat(-2); run(s, 1); const idle = run(s, 5); for (let i = 0; i < 6; i++) s.dig(-6 + i * 2, 0, 0.6, 0.4); const load = run(s, 1.5); console.log(`     idle ${idle.mean.toFixed(4)} ms; six deep pits at once: mean ${load.mean.toFixed(3)} ms, slowest ${load.worst.toFixed(2)} ms`);
  const t = flat(-2); t.dig(0, 0, 0.6, 0.3); const p = [0, 0.2, 1, 3].map((w, i, a) => { if (i) run(t, w - a[i - 1]); return `${w}s ${t.offset(0, 0).toFixed(3)} steep ${excess(t, own).toFixed(2)}`; }); console.log('     pit 0.6 / 0.3:', p.join(' | ')); }
{ // balance: a spot that is dug without end keeps a shallow dip, and trenches from before come back mended
  const s = flat(-2); for (let i = 0; i < 4000; i++) { s.dig(Math.sin(i * 2.4) * 0.5, Math.cos(i * 1.7) * 0.5, 0.17, 0.012); s.step(0.1); } let low = 0; for (const v of s.off) low = Math.min(low, v); check('endless digging in one spot stays shallow', low > -0.26, low.toFixed(3));
  const t = flat(-2); for (let i = 0; i < 40; i++) t.dig(-3 + i * 0.15, 0, 0.5, 0.45); run(t, 5); const v = t.volume(), was = Math.min(...t.off), bytes = t.save(), u = flat(-2); u.load(bytes); const t0 = performance.now(); u.mend(); const ms = performance.now() - t0; let far = 0; for (const h of u.off) far = Math.max(far, Math.abs(h)); check('old trenches are mended on return, nothing lost', far <= 0.16 && was < -0.25 && Math.abs(u.volume() - v) < 1e-3, `${was.toFixed(2)} -> ${far.toFixed(2)}, ${ms.toFixed(0)} ms`);
  const w = flat(-2); w.dig(0, 0, 0.3, 0.1); const h = w.offset(0, 0); w.mend(); check('small marks are left as they were', w.offset(0, 0) === h);
}
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
