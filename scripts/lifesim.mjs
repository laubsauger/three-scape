// Runs the animals' minds in the page at high speed, without rendering, and reports what goes wrong.
// node scripts/lifesim.mjs [--hours 4] [--start 5] [--q "only=hardscape,life"]   Exits 1 on NaN, escapes, burials or stuck animals.
import { chromium } from 'playwright-core';
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const t = s.trim(), i = t.indexOf(' '); return i < 0 ? [t, true] : [t.slice(0, i), t.slice(i + 1)]; }));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack).slice(0, 800)));
await p.goto(`http://localhost:5199/?shot=1&tier=medium&${args.q || 'only=hardscape,life'}`); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 90000 });
await p.evaluate(() => { window.__dio.renderer.setAnimationLoop(null); });
console.log('from the first camera:', JSON.stringify(await p.evaluate(() => { const d = window.__dio; d.world.update(1 / 60, d.camera); return d.world.life.stats(); })));
// The tank in 12 x 4 x 3 cells; a cell counts when at least a seventh of it is open, reachable water.
const cells = await p.evaluate(async () => {
  window.__bodies = await import('/src/life/collide.js');
  const n = window.__dio.world.life.M.nav, ok = []; for (let c = 0; c < 144; c++) { let k = 0; for (let q = 0; q < 343; q++) { const x = -12 + ((c % 12) + ((q % 7) + 0.5) / 7) * 2, y = ((((c / 12) | 0) % 4) + ((((q / 7) | 0) % 7) + 0.5) / 7) * 1.65, z = -4.5 + (((c / 48) | 0) + (((q / 49) | 0) + 0.5) / 7) * 3; if (n.clear(x, y, z) > 0.3 && n.reachable(x, y, z)) k++; } ok.push(k > 49 ? 1 : 0); }
  return ok;
});
const map = {}, smooth = {}, apart = [0, 0, 0], cut = {}, sit = {};
const total = { bad: {}, states: {}, stuck: {}, events: {}, plants: {}, floor: [], ms: 0, steps: 0, max: 0, spacing: [] }; const H = Number(args.hours || 4), T0 = Number(args.start ?? 5);
// The clock runs fast so a few simulated hours cover the whole day; bodies still move in real seconds.
for (let c = 0, N = H * 6; c < N; c++) {
  const r = await p.evaluate(([c, N, T0]) => {
    const L = window.__dio.world.life, M = L.M, nav = M.nav, dt = 1 / 30, o = { bad: {}, states: {}, stuck: {}, events: {}, plants: {}, floor: {}, map: {}, smooth: {}, apart: [0, 0, 0], cut: {}, sit: {}, ms: 0, steps: 0, max: 0 }; const add = (k, a, e = '') => { const key = `${k}:${a.species}`; o.bad[key] = o.bad[key] || { n: 0, eg: `${a.name} ${a.state} [${[a.x, a.y, a.z].map((v) => +v.toFixed(2))}] ${e}` }; o.bad[key].n++; };
    L.sim.mute = true; L.sim.onEvent = (t) => { o.events[t] = (o.events[t] || 0) + 1; };
    const move = L.agents.map((a) => ({ x: a.x, y: a.y, z: a.z, far: 0 }));
    for (let s = 0; s < 18000; s++) {
      if (s % 900 === 0) { const h = (T0 + ((c + s / 18000) / N) * 24) % 24; L.sim.hour = h; L.sim.day = Math.max(0.01, Math.min(1, Math.min((h - 6.5) / 3, (21 - h) / 3))); }
      if (s === 6000) L.feed(M.rand() * 16 - 8, M.rand() * 6 - 3, c % 3 === 2 ? 'wafer' : 'flakes');
      if (s === 14000 && c % 2) L.startle({ x: M.rand() * 16 - 8, y: 3, z: 1 }, 1);
      const t = performance.now(); L.step(dt); const e = performance.now() - t; o.ms += e; o.steps++; if (e > o.max) o.max = e;
      if (s % 1500 < 300 && M.day > 0.3) for (const a of L.agents) if (a.swims && a.species !== 'oto' && !(a.esc > 0)) { // quality of motion, awake and at ease: how the turning rate and the speed change
        const q = (o.smooth[a.species] ||= { n: 0, jerk: 0, big: 0, even: 0, still: 0 }), v = [a.yr, a.speed]; if (a.seenAt === s - 1) { const j = Math.abs(v[0] - a.seenV[0]) / dt, u = Math.abs(v[1] - a.seenV[1]); q.n++; q.jerk += j; if (j > 25) q.big++; if (u < 0.002 && a.speed > 0.3) q.even++; if (Math.abs(a.yr) > 0.3 && j < 0.1) q.still++; } a.seenAt = s; a.seenV = v;
      }
      if (s % 10 === 0) { o.cut.n = (o.cut.n || 0) + 1; for (const [a, b, d] of window.__bodies.overlaps(M)) { for (const f of [a, b]) o.cut[f.species] = (o.cut[f.species] || 0) + 1; if (d > 0.03) o.cut.deep = (o.cut.deep || 0) + 1; const k = `${[a.species, b.species].sort().join('+')} ${a.state}/${b.state}`; o.cut[k] = (o.cut[k] || 0) + 1; } }
      if (s % 30) continue;
      for (const a of M.by.amano.concat(M.by.cherry)) { const top = M.world.canopy?.(a.x, a.z), k = a.fly ? 'swimming' : a.leafOn ? 'on a leaf' : a.node?.kind === 'hard' ? 'on wood and stone' : top !== undefined && Number.isFinite(top) && top > nav.bedAt(a.x, a.z) + 0.08 && a.y < top - 0.08 ? 'buried in the carpet' : nav.leaf(a.x, a.y + 0.1, a.z) > 0.6 ? 'among stems' : 'on open ground or carpet'; o.sit[k] = (o.sit[k] || 0) + 1; }
      { const C = M.shoals.filter((q) => q.size > 3), R = C.filter((q) => q.species === 'rummynose'), K = C.filter((q) => q.species === 'cardinal'); for (const r of R) { const d = Math.min(...K.map((k) => Math.hypot(k.x - r.x, k.y - r.y, k.z - r.z))); o.apart[0]++; o.apart[1] += d; if (d < 1.6) o.apart[2]++; } }
      for (const a of L.agents) if (a.species !== 'frog') { const m = (o.map[a.species] ||= new Array(144).fill(0)), i = Math.max(0, Math.min(11, Math.floor((a.x + 12) / 2))), j = Math.max(0, Math.min(3, Math.floor(a.y / 1.65))), k = Math.max(0, Math.min(2, Math.floor((a.z + 4.5) / 3))); m[i + 12 * (j + 4 * k)]++; }
      L.agents.forEach((a, i) => {
        const v = [a.x, a.y, a.z, a.speed, a.amp, a.bend, a.yaw, a.pitch, ...a.q, ...Object.values(a.anim || {})]; if (v.some((q) => !Number.isFinite(q))) return add('NaN', a);
        if (!a.air && a.species === 'hatchet' && a.y > 6.6 && !(a.y < 6.6)) add('above water', a);
        if (Math.abs(a.x) > 12 || Math.abs(a.z) > 4.5 || a.y < 0 || a.y > (a.species === 'frog' ? 11 : a.species === 'snail' ? 7.2 : typeof a.air === 'object' && a.air ? 8 : 6.62)) add('outside', a);
        if (a.swims && a.species !== 'oto') { const h = nav.hard(a.x, a.y, a.z), k = a.y - nav.live(a.x, a.z); if (h < -0.02) add('in solid', a, h.toFixed(2)); if (k < 0.02) add('under bed', a, k.toFixed(2)); }
        if (a.swims || a.air) { const p = (o.plants[a.species] ||= [0, 0, 0, 0]), l = nav.leaf(a.x, a.y, a.z); p[0]++; if (l > 0.3) p[1]++; if (l > 0.6) p[2]++; if (l > 1) p[3]++; }
        if (a.species === 'cory') o.floor[`${Math.round(a.x / 1.5)},${Math.round(a.z / 1.5)}`] = 1;
        o.states[a.species] ||= {}; o.states[a.species][a.state] = (o.states[a.species][a.state] || 0) + 1;
        const m = move[i]; m.far = Math.max(m.far, Math.hypot(a.x - m.x, a.y - m.y, a.z - m.z));
      });
    }
    L.agents.forEach((a, i) => { const lim = a.species === 'snail' ? 0.02 : a.species === 'frog' ? 0.05 : 0.25; if (move[i].far < lim && M.day > 0.3) o.stuck[a.species] = [(o.stuck[a.species]?.[0] || 0) + 1, `${a.name} ${a.state} moved ${move[i].far.toFixed(2)} in 10 min at [${[a.x, a.y, a.z].map((v) => +v.toFixed(2))}]`]; });
    return o;
  }, [c, N, T0]);
  for (const s in r.map) { const q = (map[s] ||= new Array(144).fill(0)); r.map[s].forEach((v, i) => { q[i] += v; }); } for (const s in r.smooth) { const q = (smooth[s] ||= {}); for (const k in r.smooth[s]) q[k] = (q[k] || 0) + r.smooth[s][k]; } r.apart.forEach((v, i) => { apart[i] += v; }); for (const k in r.cut) cut[k] = (cut[k] || 0) + r.cut[k]; for (const k in r.sit) sit[k] = (sit[k] || 0) + r.sit[k];
  total.floor.push(Object.keys(r.floor).length); for (const s in r.plants) { const q = (total.plants[s] ||= [0, 0, 0, 0]); r.plants[s].forEach((v, i) => { q[i] += v; }); }
  for (const k in r.bad) { const q = (total.bad[k] ||= { n: 0, eg: r.bad[k].eg }); q.n += r.bad[k].n; } for (const s in r.states) for (const k in r.states[s]) { total.states[s] ||= {}; total.states[s][k] = (total.states[s][k] || 0) + r.states[s][k]; }
  for (const k in r.stuck) { const q = (total.stuck[k] ||= [0, r.stuck[k][1]]); q[0] += r.stuck[k][0]; } for (const k in r.events) total.events[k] = (total.events[k] || 0) + r.events[k]; total.ms += r.ms; total.steps += r.steps; total.max = Math.max(total.max, r.max);
}
await b.close();
console.log(`simulated ${(total.steps / 30 / 3600).toFixed(1)} h, ${(total.ms / total.steps).toFixed(3)} ms per step (max ${total.max.toFixed(1)})`);
console.log('PROBLEMS (animal-seconds)', Object.keys(total.bad).length ? '' : 'none'); for (const k in total.bad) console.log(' ', k, total.bad[k].n, total.bad[k].eg);
console.log('STUCK (animal x 10 min)', Object.keys(total.stuck).length ? '' : 'none'); for (const k in total.stuck) console.log(' ', k, ...total.stuck[k]);
console.log('STATES %'); for (const s in total.states) { const n = Object.values(total.states[s]).reduce((a, q) => a + q, 0); console.log(' ', s, Object.entries(total.states[s]).sort((a, q) => q[1] - a[1]).map(([k, v]) => `${k} ${((v / n) * 100).toFixed(1)}`).join(', ')); }
console.log('IN PLANTS, % of time at density over 0.3 / 0.6 / 1'); for (const s in total.plants) { const [n, ...q] = total.plants[s]; console.log(' ', s, q.map((v) => ((v / n) * 100).toFixed(1)).join(' / ')); }
console.log('CORYDORAS: floor patches of 15 cm visited in each 10 min', total.floor.join(' '));
const open = cells.reduce((a, v) => a + v, 0), share = (m) => { const n = m.reduce((a, v) => a + v, 0), top = m.map((v, i) => [v, i]).sort((a, q) => q[0] - a[0]); const at = (i) => `x${-11 + (i % 12) * 2} y${(((((i / 12) | 0) % 4) + 0.5) * 1.65).toFixed(1)} z${-3 + ((i / 48) | 0) * 3}`; return `${m.filter((v, i) => cells[i] && v > 0).length} of ${open} open cells, busiest ${((top[0][0] / n) * 100).toFixed(1)}% (${at(top[0][1])}), top five ${((top.slice(0, 5).reduce((a, q) => a + q[0], 0) / n) * 100).toFixed(0)}%, by x ${Array.from({ length: 12 }, (_, x) => Math.round((m.reduce((a, v, i) => a + (i % 12 === x ? v : 0), 0) / n) * 100)).join(' ')}`; };
console.log('WHERE THEY ARE'); for (const s in map) console.log(' ', s, share(map[s]));
{ const swim = ['cardinal', 'rummynose', 'ram', 'hatchet', 'cory'], all = map.cardinal.map((_, i) => swim.reduce((a, s) => a + (map[s]?.[i] || 0), 0)); console.log('  all swimmers', share(all)); }
console.log(`  schools: rummynose to the nearest cardinal shoal ${(apart[1] / apart[0]).toFixed(2)} units on average, closer than 1.6 for ${((apart[2] / apart[0]) * 100).toFixed(0)}% of the time`);
{ const n = Object.values(sit).reduce((a, v) => a + v, 0); console.log('  shrimp:', Object.entries(sit).sort((a, q) => q[1] - a[1]).map(([k, v]) => `${k} ${((v / n) * 100).toFixed(0)}%`).join(', ')); }
{ const { n, deep = 0, ...by } = cut, count = { cardinal: 60, rummynose: 24, ram: 2, cory: 8, oto: 6, hatchet: 7 }; console.log('BODIES CUTTING INTO EACH OTHER, per 1000 frames and fish:', Object.keys(count).map((s) => `${s} ${(((by[s] || 0) / n / count[s]) * 1000).toFixed(2)}`).join(', '), `| deeper than 3 mm: ${((deep / n) * 1000).toFixed(1)} pairs per 1000 frames`); console.log('  mostly', Object.entries(by).filter(([k]) => k.includes('+')).sort((a, q) => q[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${((v / n) * 1000).toFixed(1)}`).join(', ')); }
console.log('MOTION by day: mean change of turning rate, % of frames with a jerk, % at dead even speed, % turning at a dead even rate'); for (const s in smooth) { const q = smooth[s]; console.log(' ', s, (q.jerk / q.n).toFixed(2), ((q.big / q.n) * 100).toFixed(2), ((q.even / q.n) * 100).toFixed(1), ((q.still / q.n) * 100).toFixed(1)); }
console.log('EVENTS'); for (const [k, v] of Object.entries(total.events).sort((a, q) => q[1] - a[1])) console.log(' ', v, k);
process.exit(Object.keys(total.bad).length || Object.keys(total.stuck).length ? 1 : 0);
