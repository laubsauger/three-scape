// Contact frames along an orbit. node scripts/orbit.mjs out r y0 y1 a0 a1 steps [hour] [eval]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [out, r, y0, y1, a0, a1, n, hour = 13, ev = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 300)));
await p.goto(`http://localhost:5199/?shot=1&hour=${hour}`); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 60000 });
if (ev) await p.evaluate(ev);
for (let i = 0; i < +n; i++) {
  const k = i / Math.max(1, n - 1), a = (+a0 + (a1 - a0) * k) * Math.PI / 180, y = +y0 + (y1 - y0) * k;
  await p.evaluate(([x, y, z]) => { const d = __dio; d.camera.position.set(x, y, z); d.camera.fov = 27; d.camera.lookAt(0, 4.6, 0); d.camera.updateProjectionMatrix(); d.frame.reset(); }, [Math.sin(a) * r, y, Math.cos(a) * r]);
  await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${String(i).padStart(2, '0')}.png` });
}
await b.close();
