// Times the opening as a visitor gets it, with an empty cache: node scripts/open.mjs [url] [seconds] [name]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5199/', limit = Number(process.argv[3] ?? 90), name = process.argv[4] ?? 'open';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), t0 = Date.now(), s = () => ((Date.now() - t0) / 1000).toFixed(1);
// The system keeps compiled shaders for good. --cold nudges a number in each shader, so that all are new, as on a first visit.
if (process.argv.includes('--cold')) await p.addInitScript(() => { const f = GPUDevice.prototype.createShaderModule, r = Math.random() * 1e-4; GPUDevice.prototype.createShaderModule = function (d) { const at = d.code.indexOf('fn main'); return f.call(this, { ...d, code: at < 0 ? d.code : d.code.slice(0, at) + d.code.slice(at).replace(/\b(\d+\.\d+)\b/, (m) => (Number(m) + r).toFixed(9)) }); }; });
mkdirSync('shots/live', { recursive: true });
p.on('pageerror', (e) => console.log(s(), 'PAGEERROR', String(e).slice(0, 300)));
p.on('console', (m) => { if (m.type() !== 'warning' || /device|lost|valid/i.test(m.text())) console.log(s(), m.type(), m.text().slice(0, 220)); });
p.on('requestfailed', (r) => console.log(s(), 'FAILED', r.url())); p.on('response', (r) => { if (r.status() >= 400) console.log(s(), r.status(), r.url()); });
await p.goto(url, { waitUntil: 'commit' });
let shot = 0, was = '';
while ((Date.now() - t0) / 1000 < limit) {
  await p.waitForTimeout(400);
  const st = await p.evaluate(() => JSON.stringify({ step: document.querySelector('#step')?.textContent, load: document.querySelector('#load')?.className ?? 'gone', ready: !!window.__dio?.ready, fps: window.__dio?.ready ? Math.round(__dio.stats().fps / 5) * 5 : 0 })).catch((e) => 'busy');
  if (st !== was) { console.log(s(), st); was = st; }
  if (shot < 8 && (Date.now() - t0) / 1000 > [1, 4, 8, 11, 14, 17, 20, 23][shot]) await p.screenshot({ path: `shots/live/${name}${shot++}.png`, timeout: 60000 }).catch(() => {});
  if (st.includes('"gone"')) { await p.waitForTimeout(1500); await p.screenshot({ path: `shots/live/${name}-end.png` }); console.log(s(), 'CLEAR'); break; }
}
await b.close();
