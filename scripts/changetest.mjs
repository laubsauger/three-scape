// Goes from tank to tank as a visitor does, with the music on: the piece must go on where it was, and every tank must open without an error.
// node scripts/changetest.mjs [url]
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=document-user-activation-required'] });
const p = await b.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 }); let bad = 0;
const ok = (name, x, more = '') => { if (!x) bad++; console.log(x ? 'ok  ' : 'FAIL', name, more); };
p.on('pageerror', (e) => ok('no errors', false, e.stack.slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error') ok('no errors', false, m.text().slice(0, 300)); });
const inside = () => p.waitForFunction(() => window.__dio?.ready && !document.querySelector('#load'), null, { timeout: 240000 });
const heard = () => p.evaluate(() => { const el = __dio.sound.players()[0]; return { ...__dio.sound.state, t: el?.currentTime, long: el?.duration, awake: __dio.sound.awake }; });
await p.goto(process.argv[2] ?? 'http://localhost:5199/'); await p.waitForSelector('#load.ask', { timeout: 60000 }); await p.mouse.click(700, 400); await inside(); await p.waitForTimeout(2000);
let was = await heard(); ok('the music plays in the first tank', was.music, JSON.stringify(was));
const tanks = await p.locator('#tanks button').count(); ok('several tanks to choose from', tanks > 1, tanks);
for (let i = 1; i <= tanks; i++) {
  await p.mouse.move(600 + i, 300); await p.keyboard.press('t'); await p.waitForTimeout(1200); if (i === 1) await p.screenshot({ path: 'shots/ui/tanks.png' });
  const one = p.locator('#tanks button').nth(i % tanks), name = await one.innerText(); was = await heard(); const t0 = Date.now(); await one.click();
  await p.waitForTimeout(1500); await p.waitForFunction(() => window.__dio?.sound); await inside(); const load = (Date.now() - t0) / 1000; await p.waitForTimeout(6000);
  const s = await heard(), over = was.t + load + 8 > was.long, q = await p.evaluate(() => { const s = __dio.stats(); return `${s.fps} fps, drawn ${s.drawn}, ${s.tier}`; }); ok(name, s.awake && (was.music && !over ? s.music && s.piece === was.piece && s.t >= was.t - 1 : true), `open after ${load.toFixed(1)} s, ${was.piece} ${was.t?.toFixed(1)} s, then ${s.piece} ${s.t?.toFixed(1)} s, ${q}`);
}
await b.close(); process.exit(bad ? 1 : 0);
