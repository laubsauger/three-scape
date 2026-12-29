// Exercises the real page the way a visitor would and reports what broke.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('shots/ui', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const bad = [];
p.on('pageerror', (e) => bad.push(e.stack.slice(0, 400))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.push(m.text().slice(0, 300)); });
await p.goto(`http://localhost:5199/?${process.argv[2] || ''}`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 45000 });
const cam = () => p.evaluate(() => ({ p: __dio.camera.position.toArray().map((v) => +v.toFixed(2)), mode: __dio.rig.mode, h: +__dio.lights.hour.toFixed(2), s: __dio.stats() }));
const ok = (name, c, extra = '') => console.log(c ? 'ok  ' : 'FAIL', name, extra);
await p.waitForTimeout(3500);
const a = await cam(); ok('starts drifting', a.mode === 'drift');
const now = new Date(); ok('follows the clock', Math.abs(a.h - now.getHours() - now.getMinutes() / 60) < 0.1, a.h);
await p.screenshot({ path: 'shots/ui/drift.png' });
await p.mouse.move(800, 400); await p.mouse.down(); await p.mouse.move(1000, 380, { steps: 8 }); await p.mouse.up();
await p.waitForTimeout(500); ok('dragging takes over', (await cam()).mode === 'still');
for (const v of ['Whole tank', 'Under water', 'Half and half', 'Above']) { await p.mouse.move(700 + Math.random() * 50, 500); await p.getByRole('button', { name: v }).click(); await p.waitForTimeout(1500); console.log('    ', v, JSON.stringify(await cam())); }
const s = await p.locator('#day').boundingBox(); await p.mouse.click(s.x + s.width * 0.75, s.y + 10); await p.waitForTimeout(400);
ok('day strip sets the hour', Math.abs((await cam()).h - 18) < 0.3, (await cam()).h);
await p.keyboard.press('1'); await p.waitForTimeout(2500);
await p.getByRole('button', { name: 'Feed' }).click(); await p.mouse.click(1000, 390); await p.waitForTimeout(1500);
console.log('     food', await p.evaluate(() => __dio.world.foods.length));
await p.mouse.wheel(0, -600); await p.keyboard.down('w'); await p.waitForTimeout(900); await p.keyboard.up('w'); console.log('     after zoom and W', JSON.stringify(await cam()));
await p.waitForTimeout(4200); ok('panel hides when idle', await p.evaluate(() => document.body.classList.contains('idle')));
await p.screenshot({ path: 'shots/ui/evening.png' });
ok('no errors', !bad.length, bad.slice(0, 5).join('\n'));
await b.close();
