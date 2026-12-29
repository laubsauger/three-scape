// Runs the animals' minds in the page at high speed, without rendering, and reports what goes wrong.
// node scripts/lifesim.mjs [--hours 4] [--start 5] [--q "only=hardscape,life"]   Exits 1 on NaN, escapes, burials or stuck animals.
import { chromium } from 'playwright-core';
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const t = s.trim(), i = t.indexOf(' '); return i < 0 ? [t, true] : [t.slice(0, i), t.slice(i + 1)]; }));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack).slice(0, 800)));
await p.goto(`http://localhost:5199/?shot=1&tier=medium&${args.q || 'only=hardscape,life'}`); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 90000 });
await p.evaluate(() => { window.__dio.renderer.setAnimationLoop(null); });
const total = { bad: {}, states: {}, stuck: {}, events: {}, ms: 0, steps: 0, max: 0, spacing: [] }; const H = Number(args.hours || 4), T0 = Number(args.start ?? 5);
// The clock runs fast so a few simulated hours cover the whole day; bodies still move in real seconds.
for (let c = 0, N = H * 6; c < N; c++) {
  const r = await p.evaluate(([c, N, T0]) => {
    const L = window.__dio.world.life, M = L.M, nav = M.nav, dt = 1 / 30, o = { bad: {}, states: {}, stuck: {}, events: {}, ms: 0, steps: 0, max: 0 }; const add = (k, a, e = '') => { const key = `${k}:${a.species}`; o.bad[key] = o.bad[key] || { n: 0, eg: `${a.name} ${a.state} [${[a.x, a.y, a.z].map((v) => +v.toFixed(2))}] ${e}` }; o.bad[key].n++; };
    L.sim.mute = true; L.sim.onEvent = (t) => { o.events[t] = (o.events[t] || 0) + 1; };
    const move = L.agents.map((a) => ({ x: a.x, y: a.y, z: a.z, far: 0 }));
    for (let s = 0; s < 18000; s++) {
      if (s % 900 === 0) { const h = (T0 + ((c + s / 18000) / N) * 24) % 24; L.sim.hour = h; L.sim.day = Math.max(0.01, Math.min(1, Math.min((h - 6.5) / 3, (21 - h) / 3))); }
      if (s === 6000) L.feed(M.rand() * 16 - 8, M.rand() * 6 - 3, c % 3 === 2 ? 'wafer' : 'flakes');
      if (s === 14000 && c % 2) L.startle({ x: M.rand() * 16 - 8, y: 3, z: 1 }, 1);
      const t = performance.now(); L.step(dt); const e = performance.now() - t; o.ms += e; o.steps++; if (e > o.max) o.max = e;
      if (s % 30) continue;
      L.agents.forEach((a, i) => {
        const v = [a.x, a.y, a.z, a.speed, a.amp, a.bend, a.yaw, a.pitch, ...a.q, ...Object.values(a.anim || {})]; if (v.some((q) => !Number.isFinite(q))) return add('NaN', a);
        if (!a.air && a.species === 'hatchet' && a.y > 6.6 && !(a.y < 6.6)) add('above water', a);
        if (Math.abs(a.x) > 12 || Math.abs(a.z) > 4.5 || a.y < 0 || a.y > (a.species === 'frog' ? 11 : a.species === 'snail' ? 7.2 : typeof a.air === 'object' && a.air ? 8 : 6.62)) add('outside', a);
        if (a.swims && a.species !== 'oto') { const h = nav.hard(a.x, a.y, a.z), k = a.y - nav.bedAt(a.x, a.z); if (h < -0.02) add('in solid', a, h.toFixed(2)); if (k < 0.02) add('under bed', a, k.toFixed(2)); }
        o.states[a.species] ||= {}; o.states[a.species][a.state] = (o.states[a.species][a.state] || 0) + 1;
        const m = move[i]; m.far = Math.max(m.far, Math.hypot(a.x - m.x, a.y - m.y, a.z - m.z));
      });
    }
    L.agents.forEach((a, i) => { const lim = a.species === 'snail' ? 0.02 : a.species === 'frog' ? 0.05 : 0.25; if (move[i].far < lim && M.day > 0.3) o.stuck[a.species] = [(o.stuck[a.species]?.[0] || 0) + 1, `${a.name} ${a.state} moved ${move[i].far.toFixed(2)} in 10 min at [${[a.x, a.y, a.z].map((v) => +v.toFixed(2))}]`]; });
    return o;
  }, [c, N, T0]);
  for (const k in r.bad) { const q = (total.bad[k] ||= { n: 0, eg: r.bad[k].eg }); q.n += r.bad[k].n; } for (const s in r.states) for (const k in r.states[s]) { total.states[s] ||= {}; total.states[s][k] = (total.states[s][k] || 0) + r.states[s][k]; }
  for (const k in r.stuck) { const q = (total.stuck[k] ||= [0, r.stuck[k][1]]); q[0] += r.stuck[k][0]; } for (const k in r.events) total.events[k] = (total.events[k] || 0) + r.events[k]; total.ms += r.ms; total.steps += r.steps; total.max = Math.max(total.max, r.max);
}
await b.close();
console.log(`simulated ${(total.steps / 30 / 3600).toFixed(1)} h, ${(total.ms / total.steps).toFixed(3)} ms per step (max ${total.max.toFixed(1)})`);
console.log('PROBLEMS (animal-seconds)', Object.keys(total.bad).length ? '' : 'none'); for (const k in total.bad) console.log(' ', k, total.bad[k].n, total.bad[k].eg);
console.log('STUCK (animal x 10 min)', Object.keys(total.stuck).length ? '' : 'none'); for (const k in total.stuck) console.log(' ', k, ...total.stuck[k]);
console.log('STATES %'); for (const s in total.states) { const n = Object.values(total.states[s]).reduce((a, q) => a + q, 0); console.log(' ', s, Object.entries(total.states[s]).sort((a, q) => q[1] - a[1]).map(([k, v]) => `${k} ${((v / n) * 100).toFixed(1)}`).join(', ')); }
console.log('EVENTS'); for (const [k, v] of Object.entries(total.events).sort((a, q) => q[1] - a[1])) console.log(' ', v, k);
process.exit(Object.keys(total.bad).length || Object.keys(total.stuck).length ? 1 : 0);
