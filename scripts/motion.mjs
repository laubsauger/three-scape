// Frames while the camera drifts, to judge ghosting and sway. node scripts/motion.mjs view out
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [view = 'hero', out = 'shots/motion'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto(`http://localhost:5199/?view=${view}&hdr=0`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 60000 });
await p.waitForTimeout(6000);
await p.mouse.move(800, 450); await p.mouse.down();
for (let i = 0; i < 40; i++) await p.mouse.move(800 + i * 8, 450);
await p.screenshot({ path: `${out}/a.png` }); await p.mouse.up();
await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/b.png` });
await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/c.png` });
console.log(await p.evaluate(() => JSON.stringify(window.__dio.stats())));
await b.close();
