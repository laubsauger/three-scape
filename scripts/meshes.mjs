// Lists what costs triangles.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const p = await b.newPage(); await p.goto(`http://localhost:5199/?shot=1&${process.argv[2] || ''}`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 45000 });
console.log(await p.evaluate(() => { const o = []; __dio.scene.traverse((m) => { if (m.isMesh) { const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3; o.push([m.material.name, Math.round(t), m.count ?? 1, Math.round(t * (m.count ?? 1) / 1000) + 'k', m.layers.mask, g.index ? 'i' : 'n']); } }); return o.sort((a, b) => parseInt(b[3]) - parseInt(a[3])).slice(0, 60).map((x) => x.join(' ')).join('\n') + '\n' + o.length; }));
await b.close();
