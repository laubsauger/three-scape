// Times frames with the GPU flushed, switching parts off one at a time. node scripts/prof.mjs [query]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log(String(e)));
await p.goto(`http://localhost:5199/?${process.argv[2] || ''}`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 120000 });
await p.waitForTimeout(3000);
console.log(await p.evaluate(async () => {
  const d = window.__dio, dev = d.renderer.backend.device, out = {};
  d.renderer.setAnimationLoop(null);
  const run = async (name, fn, n = 25) => {
    for (let i = 0; i < 4; i++) fn(); await dev.queue.onSubmittedWorkDone();
    const t = performance.now(); let cpu = 0;
    for (let i = 0; i < n; i++) { const c = performance.now(); fn(); cpu += performance.now() - c; await dev.queue.onSubmittedWorkDone(); }
    out[name] = `${((performance.now() - t) / n).toFixed(1)} ms (cpu ${(cpu / n).toFixed(1)})`;
  };
  const full = () => { d.U.time.value += 0.016; d.water.update(0.016); d.world.update(0.016, d.camera); d.frame.render(); };
  for (const v of ['hero', 'inside', 'high']) { d.setView(v); await run(`full ${v}`, full); }
  d.setView('hero');
  await run('frame only', () => d.frame.render());
  await run('water', () => d.water.update(0.016));
  await run('world.update', () => d.world.update(0.016, d.camera));
  for (const k of Object.keys(d.frame.skip)) { d.frame.skip[k] = true; await run(`frame without ${k}`, () => d.frame.render()); d.frame.skip[k] = false; }
  return out;
}));
await b.close();
