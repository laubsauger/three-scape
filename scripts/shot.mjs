// Real-GPU screenshots of the running dev server through installed Chrome.
// node scripts/shot.mjs --views hero,macro --hour 13 --size 1920x1080 --out shots/r1 [--q "a=b"] [--wait 3]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean)
  .map((s) => { const i = s.trim().indexOf(' '); const t = s.trim(); return i < 0 ? [t, true] : [t.slice(0, i), t.slice(i + 1)]; }));
const [w, h] = (args.size || '1920x1080').split('x').map(Number);
const out = args.out || 'shots';
const base = args.url || 'http://localhost:5199/';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errors = 0;
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') { if (errors++ < 12) console.log(`[${m.type()}]`, m.text().slice(0, 900)); }
  else if (args.log) console.log('[log]', m.text().slice(0, 400));
});
page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) console.log('[http]', r.status(), r.url()); });
let ready = false;
page.on('pageerror', (e) => { if (!ready) setTimeout(() => process.exit(1), 300); errors++; console.log('[pageerror]', (e.stack || String(e)).slice(0, 1200)); });
const hours = String(args.hour ?? '13').split(',');
await page.goto(`${base}?shot=1&hour=${hours[0]}&${args.q || ''}`);
try {
  await page.waitForFunction(() => window.__dio?.ready, null, { timeout: Number(args.timeout || 45) * 1000 });
} catch { console.log('NOT READY'); await page.screenshot({ path: `${out}/failed.png` }); await browser.close(); process.exit(1); }
ready = true;
for (const hour of hours) {
  for (const v of (args.views || 'hero').split(',')) {
    await page.evaluate(([v, hour]) => { window.__dio.setHour(Number(hour)); window.__dio.setView(v); }, [v, hour]);
    if (args.eval) await page.evaluate(args.eval);
    await page.waitForTimeout(Number(args.wait || 2.5) * 1000);
    const f = `${out}/${v}${hours.length > 1 ? `-${hour}` : ''}.png`;
    await page.screenshot({ path: f });
    console.log(f, JSON.stringify(await page.evaluate(() => window.__dio.stats?.())));
  }
}
if (args.result) console.log(JSON.stringify(await page.evaluate(args.result)));
console.log('errors/warnings:', errors);
await browser.close();
