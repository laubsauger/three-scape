// Tries the navigation with a real mouse: does the scene follow the hand, in front of the glass and inside, and does a double click lead home?
// scripts/gpu.sh node scripts/navtest.mjs [url]   Pictures: shots/nav
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); let n = 0, bad = 0;
mkdirSync('shots/nav', { recursive: true });
p.on('pageerror', (e) => { bad++; console.log('PAGEERROR', String(e).slice(0, 300)); });
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', what, more); };
await p.goto((process.argv[2] ?? 'http://localhost:5199/') + '?hour=13');
await p.waitForFunction(() => window.__dio?.ready && !document.querySelector('#load'), null, { timeout: 170000 });
const cam = () => p.evaluate(() => { const c = __dio.camera, m = c.matrixWorld.elements; return { p: c.position.toArray(), f: [-m[8], -m[9], -m[10]], mode: __dio.rig.mode }; });
const pic = (s) => p.screenshot({ path: `shots/nav/${n++}-${s}.png` });
/** Screen place of a world point, in pixels. */
const at = (q) => p.evaluate((q) => { const v = __dio.camera.position.clone().set(...q).project(__dio.camera); return [(v.x + 1) * 720, (1 - v.y) * 450]; }, q);
const drag = async (x, y, dx, dy) => { await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 20; i++) { await p.mouse.move(x + (dx * i) / 20, y + (dy * i) / 20); await p.waitForTimeout(16); } await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(900); };
const wheel = async (x, y, d, k) => { await p.mouse.move(x, y); for (let i = 0; i < k; i++) { await p.mouse.wheel(0, d); await p.waitForTimeout(40); } await p.waitForTimeout(1000); };
const r = (a) => a.map((x) => +x.toFixed(1)).join(' ');
await pic('start');
const front = [0, 3, 4.4]; // on the front glass, nearer than what is held
let a = await at(front); await drag(720, 480, 250, 0); let c = await at(front); ok('outside: a drag to the right takes the front to the right', c[0] > a[0] + 30, `${r(a)} to ${r(c)}`); await pic('right');
a = await at(front); await drag(720, 480, 0, 120); c = await at(front); ok('outside: a drag down takes the front down', c[1] > a[1] + 10, `${r(a)} to ${r(c)}`); await pic('down');
await drag(720, 480, 0, -120);
const before = await cam(); await wheel(800, 560, -100, 22); let s = await cam(); ok('the wheel goes in through the glass', Math.abs(s.p[2]) < 4.5 && Math.abs(s.p[0]) < 12, `${r(before.p)} to ${r(s.p)}`); await pic('inside');
const ahead = s.p.map((v, i) => v + s.f[i] * 5);
a = await at(ahead); await drag(720, 450, 200, 0); c = await at(ahead); ok('inside: the scene stays under the hand, sideways', Math.abs(c[0] - a[0] - 200) < 60, `moved ${(c[0] - a[0]).toFixed(0)} of 200`);
a = await at(ahead); await drag(720, 450, 0, 120); c = await at(ahead); ok('inside: the scene stays under the hand, up and down', Math.abs(c[1] - a[1] - 120) < 40, `moved ${(c[1] - a[1]).toFixed(0)} of 120`); await pic('inside-turned');
await wheel(720, 450, 100, 30); s = await cam(); ok('the wheel comes out again', Math.hypot(s.p[0] / 12, s.p[2] / 4.5) > 1, r(s.p)); await pic('out');
a = await at([0, 5, 0]); ok('and the tank is in view', a[0] > 200 && a[0] < 1240 && a[1] > 100 && a[1] < 800, r(a));
await drag(300, 500, 700, 0); await drag(300, 500, 700, 0); s = await cam(); ok('all the way round, never through the glass', Math.abs(s.p[0]) > 12 || Math.abs(s.p[2]) > 4.5, r(s.p)); await pic('behind');
await p.mouse.dblclick(720, 450); await p.waitForTimeout(3500); s = await cam(); ok('a double click leads home', Math.hypot(s.p[0] - 14, s.p[1] - 3.1, s.p[2] - 27) < 1.5, r(s.p)); await pic('home');
await b.close(); console.log(bad ? `${bad} FAILED` : 'all fine'); process.exit(bad ? 1 : 0);
