// Takes the pictures that stand behind the fogged glass of the opening (src/ui/opening.js) from the running dev server.
// node scripts/stills.mjs [--url http://localhost:5199/]   Run it again whenever the hero view has changed.
// Per hour of day: a sharp one, src/ui/stills/<n>.webp, a much wider one, <n>w.webp,
// for upright and very wide screens, and that same view tiny, written into index.html for the first paint.
// Animals are left out: a frozen fish would jump when the live tank takes over.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const HOURS = [0, 7, 13, 18.5, 21.5]; // same order as STOPS in src/ui/opening.js
const at = process.argv.indexOf('--url'), base = at > 0 ? process.argv[at + 1] : 'http://localhost:5199/';
const root = new URL('..', import.meta.url), dir = new URL('src/ui/stills/', root), page_ = new URL('index.html', root);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 872 } });
page.on('pageerror', (e) => { console.error(String(e)); process.exit(1); });
await page.goto(`${base}?shot=1&only=hardscape,aquatic,emersed,atmos`);
await page.waitForFunction(() => window.__dio?.ready, null, { timeout: 90000 });
const desk = await browser.newPage();
const webp = (png, w, h, quality) => desk.evaluate(async ([src, w, h, quality]) => {
  const im = await createImageBitmap(await (await fetch(src)).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); c.getContext('2d').drawImage(im, 0, 0);
  return c.toDataURL('image/webp', quality);
}, [`data:image/png;base64,${png.toString('base64')}`, w, h, quality]);
const shoot = async (w, h, wide) => {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
  const half = await page.evaluate((wide) => { const { camera: c, setView, frame } = window.__dio; setView('hero'); if (wide) { c.fov = 45; c.updateProjectionMatrix(); frame.reset(); } const t = Math.tan((c.fov * Math.PI) / 360); return [t * c.aspect, t]; }, wide);
  await page.waitForTimeout(2200);
  return [await page.screenshot(), half.map((x) => +x.toFixed(4))];
};
mkdirSync(dir, { recursive: true });
const tiny = []; let sharp, wide;
for (const [i, hour] of HOURS.entries()) {
  await page.evaluate((h) => window.__dio.setHour(h), hour);
  const [a, ha] = await shoot(1920, 872, false), [b, hb] = await shoot(1200, 772, true);
  sharp = ha; wide = hb;
  const file = Buffer.from((await webp(a, 1920, 872, 0.72)).split(',')[1], 'base64');
  writeFileSync(new URL(`${i}.webp`, dir), file);
  writeFileSync(new URL(`${i}w.webp`, dir), Buffer.from((await webp(b, 900, 579, 0.6)).split(',')[1], 'base64'));
  tiny.push(await webp(b, 112, 72, 0.6));
  console.log(`${hour} h: ${(file.length / 1024).toFixed(0)} KB sharp, ${(tiny[i].length / 1024).toFixed(1)} KB inline`);
}
await browser.close();
const html = readFileSync(page_, 'utf8'), mark = /\/\*stills\*\/[^\n]*/;
if (!mark.test(html)) { console.error('index.html has no /*stills*/ line'); process.exit(1); }
writeFileSync(page_, html.replace(mark, () => `/*stills*/ load.glow = ${JSON.stringify({ sharp, wide, tiny })};`));
