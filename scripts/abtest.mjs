// Best-of-many frame times for a few settings, alternating so background load hits all of them alike.
// node scripts/abtest.mjs '{"base":"","small":"d.frame.ui.scale=0.4"}' [view] [query]  (each value is run before its frames; base resets scale)
import { chromium } from 'playwright-core';
const [cases, view = 'hero', query = ''] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log(String(e)));
await p.goto(`http://localhost:5199/?shot=1&still=1&hdr=0&${query}`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 90000 });
await p.waitForTimeout(1500);
console.log(await p.evaluate(async ([cases, view]) => {
  const d = window.__dio, dev = d.renderer.backend.device, out = {}, s0 = d.frame.ui.scale;
  d.renderer.setAnimationLoop(null); d.setView(view);
  const fn = () => { d.U.time.value += 0.016; d.water.update(0.016); d.world.update(0.016, d.camera); d.frame.render(); };
  for (let round = 0; round < 6; round++) for (const [k, code] of Object.entries(cases)) {
    d.frame.ui.scale = s0; for (const q in d.frame.skip) d.frame.skip[q] = false;
    (0, eval)(`((d)=>{${code}})`)(d);
    for (let i = 0; i < 6; i++) fn(); await dev.queue.onSubmittedWorkDone();
    for (let i = 0; i < 12; i++) { const t = performance.now(); fn(); const c = performance.now() - t; await dev.queue.onSubmittedWorkDone(); (out[k] ??= []).push([performance.now() - t, c]); }
  }
  for (const k in out) { const a = out[k].map((x) => x[0]).sort((x, y) => x - y), c = out[k].map((x) => x[1]).sort((x, y) => x - y); out[k] = `best tenth ${a[Math.floor(a.length / 10)].toFixed(1)}  median ${a[a.length >> 1].toFixed(1)}  cpu ${c[c.length >> 1].toFixed(1)}`; }
  return out;
}, [JSON.parse(cases), view]));
await b.close();
