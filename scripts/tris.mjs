// What each optical path really draws. node scripts/tris.mjs [view]: total and per mesh, in thousands of triangles, and vertex reuse.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(`http://localhost:5199/?shot=1&hdr=0`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 90000 });
await p.evaluate((v) => window.__dio.setView(v), process.argv[2] || 'hero'); await p.waitForTimeout(1500);
const r = await p.evaluate(() => {
  const d = window.__dio, rows = {};
  d.scene.traverse((m) => { if (!m.isMesh || !m.visible || !m.parent?.visible && m.parent !== d.scene) return;});
  // slot groups: whichever are drawn this frame
  const seen = [];
  const gs = d.scene.children.filter((g) => g.isGroup && g.children.some((c) => c.geometry && (c.layers.mask & 14)));
  gs.forEach((g, si) => g.children.forEach((c) => { if (!c.visible || !c.geometry) return;
    const ix = c.geometry.index?.array, n = c.isInstancedMesh ? c.count : 1, tc = Math.min(c.geometry.drawRange.count, ix ? ix.length : c.geometry.attributes.position.count);
    if (!ix) return;
    const cache = new Map(); let miss = 0; const L = Math.min(tc, 60000);
    for (let i = 0; i < L; i++) { const v = ix[i]; if (!cache.has(v)) { miss++; cache.set(v, i); if (cache.size > 24) cache.delete(cache.keys().next().value); } }
    seen.push([si, c.name || c.material.name, Math.round(tc / 3 * n / 1000), +(miss / (L / 3)).toFixed(2)]); }));
  const tot = {}; for (const [s, n, t] of seen) tot[s] = (tot[s] ?? 0) + t;
  const by = {}; for (const [s, n, t] of seen) if (s < 5) by[n] = (by[n] ?? 0) + t;
  return { perPath: tot, mainByName: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x.join(' ')).join(', ') };
});
console.log(r);
await b.close();
