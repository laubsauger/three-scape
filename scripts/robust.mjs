// Things that go wrong in an hours-long piece. Each check states the harm it prevents.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let failed = 0; const ok = (name, c, extra = '') => { if (!c) failed++; console.log(c ? 'ok  ' : 'FAIL', name, extra); };
const open = async (init, size = { width: 1200, height: 675 }, q = 'hdr=0') => { const p = await b.newPage({ viewport: size }); if (init) await p.addInitScript(init); await p.goto(`http://localhost:5199/?${q}`); return p; };
const ready = (p) => p.waitForFunction(() => window.__dio?.ready, null, { timeout: 45000 });

{ const p = await open(() => { GPU.prototype.requestAdapter = async () => null; }); await p.waitForTimeout(1500);
  ok('no adapter: visitor is told why nothing appears', await p.evaluate(() => document.querySelector('#load p.on')?.textContent.includes('WebGPU'))); await p.close(); }

const p = await open(null, undefined, 'hdr=0&tier=nonsense&still=1'); await ready(p);
ok('unknown quality setting still loads', true);
const pos = () => p.evaluate(() => __dio.camera.position.toArray());
await p.keyboard.press('3'); await p.keyboard.press('1'); await p.waitForTimeout(3500);
ok('the last view asked for wins', (await pos())[2] > 10, await pos());
await p.keyboard.press('Space'); await p.mouse.move(600, 300); await p.mouse.down(); await p.mouse.move(700, 300, { steps: 5 }); await p.mouse.up();
const x = await pos(); await p.waitForTimeout(2500); const y = await pos();
ok('a hand on the camera cancels the pending cut', Math.abs(Math.hypot(...y) - Math.hypot(...x)) < 3 && await p.evaluate(() => __dio.rig.mode === 'still' && !document.querySelector('#veil').classList.contains('on')), JSON.stringify([x, y]));
await p.keyboard.press('1'); await p.waitForTimeout(1500);
await p.keyboard.down('q'); await p.waitForTimeout(4000); await p.keyboard.up('q');
ok('flying down stops at the floor without tilting', await p.evaluate(() => __dio.rig.target.y > -6), await p.evaluate(() => __dio.rig.target.y));
const jump = await p.evaluate(() => { const r = []; for (const h of [23.9995, 0.0005]) { __dio.lights.setHour(h); r.push([__dio.lights.exposure, ...__dio.U.keyDir.value.toArray()]); } return Math.max(...r[0].map((v, i) => Math.abs(v - r[1][i]))); });
ok('midnight passes without a jump', jump < 0.01, jump);
await p.evaluate(() => { __dio.U.time.value = 10801; }); await p.waitForTimeout(2500);
ok('shader time starts over before it grows coarse', await p.evaluate(() => __dio.U.time.value < 10));
await p.evaluate(() => { const d = __dio.renderer.backend.device; d.destroy?.(); __dio.renderer.onDeviceLost({ message: 'test' }); });
await p.waitForTimeout(3500); await ready(p); ok('a lost graphics device reloads the piece', await p.evaluate(() => JSON.parse(sessionStorage.dioLost).length >= 1)); await p.close();

const t = await open(null, { width: 390, height: 844 }, 'hdr=0&still=1&tier=medium'); await ready(t); await t.waitForTimeout(2500); await t.screenshot({ path: 'shots/ui/phone.png' }); await t.close();

// A 50 Hz display: smaller pictures do not help, so sharpness must come back.
const f = await open(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => { const due = Math.floor(performance.now() / 20 + 1) * 20; const wait = () => (performance.now() >= due ? cb(due) : setTimeout(wait, 0)); return setTimeout(wait, Math.max(0, due - performance.now() - 3)); }; }, { width: 800, height: 450 }, 'hdr=0&still=1'); await ready(f);
await f.waitForTimeout(30000); const s = await f.evaluate(() => __dio.stats()); ok('a slow display keeps full sharpness', s.scale === 1, JSON.stringify(s));
await b.close(); process.exit(failed ? 1 : 0);
