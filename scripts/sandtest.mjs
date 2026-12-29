// The ground must neither lose nor make matter, and must come to rest no steeper than its kind can stand. No browser needed.
// node scripts/sandtest.mjs
import { createSand, SIZE, SPAN, SLOPE } from '../src/scene/sand.js';
import { createGround } from '../src/scene/ground.js';
import layout from '../src/scene/layout.js';

const [W, H] = SIZE, CX = SPAN[0] / W, CZ = SPAN[1] / H;
let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info}`); if (!ok) failed++; };
const flat = (edge) => createSand(() => ({ y: 1, edge, gap: 9, land: -9 }));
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
  check(`${name}: a too steep pit comes to rest at its slope`, before > 0.1 && excess(s, own) < 0.01, `${before.toFixed(2)} -> ${excess(s, own).toFixed(3)}`);
  check(`${name}: nothing left to do`, s.busy === 0, `busy ${s.busy}`);
}
{ const a = flat(-2), b = flat(2); for (const s of [a, b]) { s.fill(0, 0, 0.5, 0.5); run(s, 12); } check('soil stands steeper than sand', b.offset(0, 0) > a.offset(0, 0) + 0.02, `${b.offset(0, 0).toFixed(3)} > ${a.offset(0, 0).toFixed(3)}`); }
{ const s = flat(-2), v = s.fill(0, 0, 0.3, 0.2); check('fill adds what it says', Math.abs(s.volume() - v) < 1e-9 && v > 0); s.push(0, 0, 1, 0, 0.4, 0.15); check('push keeps volume and carries it ahead', Math.abs(s.volume() - v) < 1e-9 && s.offset(1.2, 0) > 0.05, s.offset(1.2, 0).toFixed(3)); }
{ const s = flat(-2); s.dig(1, 1, 0.12, 0.05); const a = -s.offset(1, 1); run(s, 60); const m = -s.offset(1, 1); run(s, 360); const b = -s.offset(1, 1);
  check('a small mark fades over minutes, not seconds', a > 0.02 && m > a * 0.35 && b < a * 0.25, [a, m, b].map((x) => x.toFixed(4)).join(' -> ')); check('and loses no volume', Math.abs(s.volume()) < 1e-9);
  const t = flat(-2); t.dig(1, 1, 0.6, 0.3); run(t, 12); const c = t.offset(1, 1); run(t, 600); check('a pit made on purpose stays', Math.abs(t.offset(1, 1) - c) < 0.002); }
{ // loose stones: a pit pushes them to its rim and no further, they stay there, and none is pressed into glass or stone
  const s = flat(-2), at = (x, z) => { const c = Math.floor((x + 12) / CX) + W * Math.floor((z + 4.5) / CZ), hx = ((c % W) + 0.5) * CX - 12, hz = (Math.floor(c / W) + 0.5) * CZ - 4.5; return Math.hypot(hx + s.drift[c * 2], hz + s.drift[c * 2 + 1]); };
  s.dig(0, 0, 0.5, 0.3); const near = at(0.2, 0.1), far = at(0.9, 0); check('a pit rolls its stones to the rim', near > 0.45 && near < 0.62 && Math.abs(far - 0.9) < CX, `${near.toFixed(2)}, ${far.toFixed(2)}`);
  run(s, 600); check('and they stay', Math.abs(at(0.2, 0.1) - near) < 1e-6);
  const t = flat(-2); t.push(0, 0, 1, 0, 0.3, 0.15); let sx = 0; for (let c = 0; c < W * H; c++) sx += t.drift[c * 2]; check('a push carries stones ahead', sx > 1, sx.toFixed(1));
  const w = createSand((x) => ({ y: 1, edge: -2, gap: x, land: -9 })); for (let i = 0; i < 300; i++) w.dig(0.2 + (i % 7) * 0.1, (i % 11) * 0.4 - 2, 0.4, 0.2); let bad = 0, most = 0;
  for (let c = 0; c < W * H; c++) { const [a, b] = [w.drift[c * 2], w.drift[c * 2 + 1]]; most = Math.max(most, Math.hypot(a, b)); if (a || b) { const x = ((c % W) + 0.5) * CX - 12 + a; if (x < -0.05 || Math.abs((Math.floor(c / W) + 0.5) * CZ - 4.5 + b) > 4.25) bad++; } } check('stones keep out of stone and glass', !bad && most <= 0.6 + 1e-6, `furthest ${most.toFixed(2)}`); }
{ // corners, panes, and clumsy hands on the real ground
  const g = createGround(layout), s = createSand((x, z) => ({ y: g.bed(x, z), edge: g.pathEdge(x, z), gap: 9, land: g.landEdge(x, z) })); let v = 0, q = 1; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) { const x = r() * 26 - 13, z = r() * 10 - 5, k = i % 3; if (k === 0) s.dig(x, z, 0.05 + r(), r()); else if (k === 1) s.push(x, z, r() * 4 - 2, r() * 4 - 2, 0.05 + r() * 0.6, r() * 0.4); else v += s.fill(x, z, 0.05 + r() * 0.8, r()); s.step(1 / 60); }
  const load = run(s, 40); let out = 0, edge = 0; for (let c = 0; c < W * H; c++) { if (s.off[c] < s.lo[c] - 1e-6 || s.off[c] > s.hi[c] + 1e-6 || s.rest[c] + s.off[c] < 0.05) out++; const x = Math.abs(((c % W) + 0.5) * CX - 12), z = Math.abs((((c / W) | 0) + 0.5) * CZ - 4.5); if ((x > 11.7 || z > 4.2) && s.off[c]) edge++; }
  check('400 wild strokes: volume', Math.abs(s.volume() - v) < 1e-7, `${v.toFixed(3)} poured`); check('limits hold everywhere', !out && !edge); check('it settles', s.busy === 0, `busy ${s.busy}, slowest frame ${load.worst.toFixed(2)} ms, mean ${load.mean.toFixed(3)} ms`);
}
{ const s = flat(-2); run(s, 1); const idle = run(s, 5); for (let i = 0; i < 6; i++) s.dig(-6 + i * 2, 0, 0.6, 0.4); const load = run(s, 1.5); console.log(`     idle ${idle.mean.toFixed(4)} ms; six deep pits at once: mean ${load.mean.toFixed(3)} ms, slowest ${load.worst.toFixed(2)} ms`);
  const t = flat(-2); t.dig(0, 0, 0.6, 0.3); const p = [0, 0.2, 1, 3].map((w, i, a) => { if (i) run(t, w - a[i - 1]); return `${w}s ${t.offset(0, 0).toFixed(3)} steep ${excess(t, own).toFixed(2)}`; }); console.log('     pit 0.6 / 0.3:', p.join(' | ')); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
