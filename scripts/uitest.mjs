// Exercises the real page the way a visitor would and reports what broke.
// scripts/gpu.sh node scripts/uitest.mjs [query] [desk|names|hints|moods|share|phone|bare]   exit code 1 when something failed. Each part is one visit and takes about a minute.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('shots/ui', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const bad = []; let failed = 0;
const ok = (name, c, extra = '') => { if (!c) failed++; console.log(c ? 'ok  ' : 'FAIL', name, extra); };
async function visit(ctx) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => bad.push(e.stack.slice(0, 400))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.push(m.text().slice(0, 300)); });
  // Listen in on whatever reaches the loudspeaker.
  await p.addInitScript(() => { const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode) { const a = this.context.createAnalyser(); a.fftSize = 32768; c.call(this, a); window.__ear = { a, ctx: this.context }; } return c.call(this, to, ...r); }; });
  await p.goto(`http://localhost:5199/?${process.argv[2] || ''}`);
  await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 });
  return p;
}
const part = process.argv[3] || 'desk';
const has = (p, c) => p.evaluate((c) => document.body.classList.contains(c), c);
const cleared = (p) => p.waitForFunction(() => !document.body.classList.contains('opening'), null, { timeout: 60000 });
const loud = (p) => p.evaluate(() => { if (!window.__ear || __ear.ctx.state !== 'running') return -200; const d = new Float32Array(32768); __ear.a.getFloatTimeDomainData(d); return Math.round(10 * Math.log10(d.reduce((s, x) => s + x * x, 0) / d.length + 1e-20)); });
const cam = (p) => p.evaluate(() => ({ p: __dio.camera.position.toArray().map((v) => +v.toFixed(2)), mode: __dio.rig.mode, h: +__dio.lights.hour.toFixed(2), s: __dio.stats() }));
const seen = (p, s) => p.evaluate((s) => { for (let e = document.querySelector(s); e; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < 0.05) return false; } return true; }, s);
const nudge = async (p) => { await p.mouse.move(700 + Math.random() * 60, 420); await p.mouse.move(760 + Math.random() * 60, 440); };
// Waits for what should happen, not for a time: a busy machine is slow, a free one need not be kept waiting.
const until = async (p, fn, seconds = 12, arg) => { for (let i = 0; i < seconds * 5; i++) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(200); } return false; };
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.dioLook ?? '{}'));

let p;
if (part === 'desk') {
const desk = await b.newContext({ viewport: { width: 1600, height: 900 } });
p = await visit(desk);
await cleared(p); await until(p, () => document.body.classList.contains('idle')); await p.waitForTimeout(1100);
ok('starts by itself, drifting', (await cam(p)).mode === 'drift');
const now = new Date(), diff = Math.abs((await cam(p)).h - now.getHours() - now.getMinutes() / 60); ok('follows the clock', Math.min(diff, 24 - diff) < 0.1, (await cam(p)).h);
ok('untouched it stays silent', await p.evaluate(() => !window.__ear));
ok('at rest there is only the tank', await has(p, 'idle') && !await seen(p, '#quiet') && !await seen(p, '#panel') && !await seen(p, '#caption'));
await p.screenshot({ path: 'shots/ui/rest.png' });
await nudge(p); await p.waitForTimeout(1200);
ok('a movement brings the small controls, and only those', await seen(p, '#full') && await seen(p, '#hide') && !await seen(p, '#panel'));

// Sound: wakes with the first touch, comes in slowly, goes quickly.
await p.mouse.down(); await p.mouse.move(900, 430, { steps: 8 }); await p.mouse.up();
await p.waitForTimeout(500); ok('dragging takes over the camera', (await cam(p)).mode === 'still');
let l; const loudOn = await p.evaluate(() => !document.querySelector('#sound').hidden); // sound is switched off in src/ui/credits.js
if (loudOn) {
await until(p, () => __dio.sound.state.music); await p.waitForTimeout(2000); l = await loud(p);
ok('the first touch wakes the music, softly', l > -70 && l < -18, `${l} dB`);
await p.keyboard.press('m'); await p.waitForTimeout(1300); l = await loud(p); ok('M mutes', l < -90, `${l} dB`); ok('and that is remembered', (await stored(p)).sound === false);
await nudge(p); await p.locator('#sound').click(); await until(p, () => __dio.sound.state.music); await p.waitForTimeout(1200); l = await loud(p); ok('the icon brings it back', l > -60, `${l} dB`);
}

// The margin.
await nudge(p); await p.locator('#more').click(); await p.waitForTimeout(1500);
const pic = await p.locator('#view').boundingBox(), foot = await p.locator('#row').boundingBox();
ok('the picture draws back and nothing covers it', pic.width < 1500 && foot.y >= pic.y + pic.height && (await p.locator('#views').boundingBox()).x >= pic.x + pic.width, JSON.stringify(pic));
ok('every control is on the screen and has a name', await p.evaluate(() => [...document.querySelectorAll('#quiet button:not([hidden]),#panel button:not([hidden]),#panel input,#day')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && !!(e.getAttribute('aria-label') || e.textContent.trim())); })));
await p.screenshot({ path: 'shots/ui/open.png' });
let last = (await cam(p)).p;
for (const v of ['Under water', 'Half and half', 'Above', 'Whole tank']) { await p.getByRole('button', { name: v, exact: true }).click(); await until(p, (l) => __dio.camera.position.distanceTo({ x: l[0], y: l[1], z: l[2] }) > 2, 5, last); await p.waitForTimeout(500); const c = await cam(p); ok(`goes to: ${v}`, Math.hypot(...c.p.map((x, i) => x - last[i])) > 2, JSON.stringify(c)); last = c.p; }
const s = await p.locator('#day').boundingBox(); await p.mouse.click(s.x + s.width * 0.75, s.y + 20); await p.waitForTimeout(400);
ok('the day strip sets the hour', Math.abs((await cam(p)).h - 18) < 0.3, (await cam(p)).h);
await p.locator('[data-link=clock]').click(); await until(p, () => { const d = Math.abs(__dio.lights.hour - new Date().getHours() - new Date().getMinutes() / 60); return Math.min(d, 24 - d) < 0.2; }); const d2 = Math.abs((await cam(p)).h - (new Date().getHours() + new Date().getMinutes() / 60)); ok('one touch returns to the clock', Math.min(d2, 24 - d2) < 0.3, (await cam(p)).h);
for (const [k, get] of [['warmth', () => __dio.lights.warmth], ['level', () => __dio.lights.level]]) if (await p.locator(`#${k}`).isVisible()) { const x = await p.evaluate(get); await p.locator(`#${k}`).focus(); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight'); const y = await p.evaluate(get); ok(`${k} reaches the lamps and is remembered`, y > x && Math.abs((await stored(p))[k] - y) < 1e-6, `${x} > ${y}`); } else ok(`${k} is offered`, false);
if (await p.locator('#dof').isVisible()) { const x = await p.evaluate(() => __dio.frame.ui.dof.value); await p.locator('#dof').click(); ok('lens blur switches', await p.evaluate(() => __dio.frame.ui.dof.value) !== x); await p.locator('#dof').click(); }
if (await p.locator('#table').isVisible()) { await p.locator('#table').click(); ok('the table choice is remembered', (await stored(p)).table === false); await p.locator('#table').click(); }

// The calm rate is there to spare the device, so more of it must be asked for, and really arrive.
{ const was = (await cam(p)).s.limit; await p.locator('#smooth').click(); await p.waitForTimeout(2500); const s = (await cam(p)).s; ok('more frames come only when asked for, and it is remembered', was < 51 && s.limit > was * 1.4 && (await stored(p)).smooth === true, `${was} > ${s.limit}`); }
// Statistics: silent until asked for, and then they must agree with what the engine does.
ok('statistics are off by default', !await seen(p, '#gauge'));
await p.keyboard.press('i'); await p.waitForTimeout(2500);
{ const g = await p.evaluate(() => ({ t: document.querySelector('#gauge').innerText, s: __dio.stats() })), n = (g.t.match(/(\d+) per second, lowest (\d+)/) ?? []).slice(1).map(Number);
  ok('I shows them: frames now and lowest, drawn size, screen, quality', n.length === 2 && n[1] <= n[0] && n[0] > 0 && g.t.includes(g.s.screen.join(' × ')) && /\d+ × \d+/.test(g.t) && g.s.drawn[0] < g.s.screen[0], g.t.replace(/\s+/g, ' ')); }
ok('the entry in the settings shows it too, and it is remembered', await p.evaluate(() => document.querySelector('#stats').getAttribute('aria-pressed') === 'true') && (await stored(p)).stats === true);
await p.keyboard.press('i'); ok('I again takes them away', !await seen(p, '#gauge'));

// Who made it comes first, then the recordings.
await p.locator('#credits').click(); await p.waitForTimeout(500); ok('the credits open with the maker', await p.evaluate(() => { const d = document.querySelector('#credit'), a = d.querySelector('a'); return d.open && a.href === 'https://www.instagram.com/floflup/' && a.target === '_blank' && a.rel === 'noopener'; })); await p.screenshot({ path: 'shots/ui/credits.png' }); await p.keyboard.press('Escape'); await p.waitForTimeout(300);

// Reset: everything a visitor can change goes back, and the opening shot starts again.
await p.locator('#warmth').focus(); await p.keyboard.press('End'); await p.locator('#dof').click(); await p.locator('#fixture').click();
await p.locator('#reset').click(); await p.waitForTimeout(2500);
{ const r = await p.evaluate(() => ({ w: __dio.lights.warmth, dof: __dio.frame.ui.dof.value, smooth: document.querySelector('#smooth').getAttribute('aria-pressed') })), c = await cam(p); ok('reset brings the defaults and the opening view back', r.w === 0 && r.dof === 0 && r.smooth === 'false' && c.mode === 'drift' && Math.hypot(c.p[0] - 14, c.p[1] - 3.1, c.p[2] - 27) < 2, JSON.stringify([r, c])); }

// Food, also on the smaller picture.
await p.keyboard.press('1'); await p.waitForTimeout(2500);
const food = () => p.evaluate(() => __dio.world.foods.length); const f0 = await food();
await p.locator('#feed').click(); await p.mouse.click(pic.x + pic.width * 0.62, pic.y + pic.height * 0.46); await p.waitForTimeout(1500); ok('a touch on the water feeds', await food() > f0, `${f0} > ${await food()}`);
await p.locator('#feed').click(); await p.keyboard.press('Escape'); await p.waitForTimeout(1300); ok('Escape brings the full picture back', (await p.locator('#view').boundingBox()).width === 1600);
await p.mouse.move(800, 400); await p.mouse.wheel(0, -600); await p.keyboard.down('w'); await p.waitForTimeout(900); await p.keyboard.up('w'); ok('wheel and W move in', (await cam(p)).p[2] < 40, JSON.stringify(await cam(p)));

// Window mode: whole screen and back.
await p.keyboard.press('g'); await p.waitForTimeout(1500); ok('window mode takes the whole screen', (await cam(p)).mode === 'window' && await p.evaluate(() => !!document.fullscreenElement));
ok('head tracking is offered only if it exists', await p.evaluate(() => document.querySelector('#track').hidden === !__dio.rig.track));
await p.keyboard.press('g'); await p.waitForTimeout(1200); ok('and leaves with it', (await cam(p)).mode === 'still' && await p.evaluate(() => !document.fullscreenElement));

await desk.close();
}

if (part === 'names') {
const desk = await b.newContext({ viewport: { width: 1600, height: 900 } });
p = await visit(desk); await cleared(p);
// Names: nobody sees them unless asked. Then a few, on the animal itself, and a touch takes the camera there until a hand takes over.
await p.keyboard.press('1'); await p.waitForTimeout(1500);
const tags = () => p.evaluate(() => [...document.querySelectorAll('#tags button.on')].map((b) => { const r = b.getBoundingClientRect(); return { text: b.innerText.replace(/\n/g, ', '), x: r.x + r.width / 2, y: r.bottom, h: r.height }; }));
ok('no names by default', !(await tags()).length && !await seen(p, '#tags'));
await nudge(p); await p.locator('#names').click(); await until(p, () => document.querySelectorAll('#tags button.on').length > 1); await p.waitForTimeout(900);
{ const t = await tags(); ok('one touch shows a few names', t.length > 0 && t.length <= 5 && t.every((q) => q.h >= 44), JSON.stringify(t)); await p.screenshot({ path: 'shots/ui/names.png' }); }
if ((await tags()).length) {
  await p.evaluate(() => document.querySelector('#tags button.on').click()); await until(p, () => __dio.camera.fov < 14); await p.waitForTimeout(1500);
  const f = await p.evaluate(() => { const a = __dio.rig.following, t = __dio.rig.target, c = __dio.camera.position; return a && { who: a.name, off: Math.hypot(a.x - t.x, a.y - t.y), far: Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z), fov: __dio.camera.fov }; });
  ok('a touch on a name takes the camera to the animal', !!f && f.off < 2 && f.far < 22 && f.fov < 15, JSON.stringify(f)); await p.screenshot({ path: 'shots/ui/follow.png' });
  await p.mouse.move(500, 300); await p.mouse.down(); await p.mouse.move(560, 310, { steps: 6 }); await p.mouse.up(); ok('a drag ends that', await p.evaluate(() => __dio.rig.following === null));
}
ok('the names say what an animal is, not who', await p.evaluate(() => { const own = new Set(__dio.world.life.agents.map((a) => a.name)); return [...document.querySelectorAll('#tags button')].every((b) => !own.has(b.firstChild.data)); }));
// A story belongs to its animal. It stands below the name, and there is never a line of its own over the tank.
await p.keyboard.press('1'); await p.waitForTimeout(2500);
{ const told = await p.evaluate(() => { const L = __dio.world.life, c = __dio.camera.position, a = [...document.querySelectorAll('#tags button.on')].length && L.agents.filter((q) => q.species === 'cardinal').sort((x, y) => Math.hypot(x.x - c.x, x.z - c.z) - Math.hypot(y.x - c.x, y.z - c.z))[0]; if (!a) return false; L.M.log('Otis has something to do'); L.M.highlight(() => [a.x, a.y, a.z], 1, 'Cardinals sparring', 0.1, 20); return true; });
  await until(p, () => [...document.querySelectorAll('#tags small')].some((s) => s.textContent), 5); const t = await p.evaluate(() => ({ line: document.querySelector('#caption').textContent, tags: [...document.querySelectorAll('#tags small')].map((s) => s.textContent).filter(Boolean) })); console.log('note', 'story beside its animal, if that one can be seen:', told, JSON.stringify(t.tags)); ok('no line about it over the tank', !/Otis|Cardinals/.test(t.line), t.line); }
await p.keyboard.press('n'); await p.waitForTimeout(1200); ok('N takes the names away', !await seen(p, '#tags'));

// Hidden stays hidden.
await nudge(p); await p.locator('#hide').click(); await p.waitForTimeout(700);
ok('one line tells the way back', await seen(p, '#caption') && /Escape/.test(await p.locator('#caption').textContent())); await p.screenshot({ path: 'shots/ui/hidden.png' });
await until(p, () => !document.querySelector('#caption').classList.contains('on')); await nudge(p); await p.waitForTimeout(1200);
ok('hidden stays hidden when the mouse moves', !await seen(p, '#quiet') && !await seen(p, '#caption'));
await p.keyboard.press('h'); await p.waitForTimeout(1200); ok('H brings it back', await seen(p, '#quiet'));
ok('and it leaves again at rest', await until(p, () => document.body.classList.contains('idle'), 8));
await desk.close();
}

// Hints: nothing for whoever only watches, one at a time for a hand, each once.
if (part === 'hints') {
const desk = await b.newContext({ viewport: { width: 1600, height: 900 } });
p = await visit(desk); await cleared(p); const lit = () => p.evaluate(() => [...document.querySelectorAll('.hint')].map((e) => e.id || e.querySelector('input').id).join()), later = () => p.evaluate(() => { __dio.ui.hints.begun -= 3e5; });
await later(); await p.waitForTimeout(5000); ok('no hint while somebody only watches', !await lit() && await has(p, 'idle'));
await nudge(p); ok('a hand finds the settings glowing', await until(p, () => __dio.ui.hints.now === 'light', 3), await lit()); await p.waitForTimeout(800); await p.screenshot({ path: 'shots/ui/hint-light.png' });
await p.waitForTimeout(6500); await nudge(p); await p.waitForTimeout(400); ok('one is enough for a while, and rest stays rest', !await lit());
await p.locator('#more').click(); await p.waitForTimeout(3000); await nudge(p); ok('among the settings: warmth', await until(p, () => __dio.ui.hints.now === 'warmth', 3), await lit()); await p.waitForTimeout(800); await p.screenshot({ path: 'shots/ui/hint-warmth.png' });
await p.locator('#level').focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(12000); await nudge(p); await p.waitForTimeout(500); ok('a slider somebody found alone needs none', !await lit() && await p.evaluate(() => /level/.test(localStorage.dioHints)));
await p.evaluate(() => { localStorage.dioHints += ' full'; }); await p.reload(); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); await cleared(p); await later();
for (let i = 0; i < 4; i++) { await p.mouse.move(700, 420); await p.mouse.down(); await p.mouse.move(720 + i * 9, 424, { steps: 3 }); await p.mouse.up(); }
await nudge(p); ok('next visit: not the old ones, but height for a hand that turns the tank', await until(p, () => __dio.ui.hints.now === 'height', 3), await lit()); await p.waitForTimeout(900); await p.screenshot({ path: 'shots/ui/hint-height.png' });
const show = async (k) => { await p.evaluate((k) => { localStorage.dioHints = ['light', 'warmth', 'level', 'height', 'full'].filter((x) => x !== k).join(' '); }, k); await p.reload(); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); await cleared(p); await later(); await nudge(p); };
const y = (await cam(p)).p[1]; await p.keyboard.down('e'); await p.waitForTimeout(700); await p.keyboard.up('e'); ok('and E does rise', (await cam(p)).p[1] > y + 0.2);
await show('full'); ok('full screen, for whoever has not found it', await until(p, () => __dio.ui.hints.now === 'full', 3)); await p.waitForTimeout(800); await p.screenshot({ path: 'shots/ui/hint-full.png' });
await show('level'); await p.locator('#more').click(); await p.waitForTimeout(2700); await nudge(p); ok('brightness, among the settings', await until(p, () => __dio.ui.hints.now === 'level', 3)); await p.waitForTimeout(800); await p.screenshot({ path: 'shots/ui/hint-level.png' });
await desk.close();
}

// Light moods, the ground between visits, and the tank chooser.
if (part === 'moods') {
const desk = await b.newContext({ viewport: { width: 1600, height: 900 } });
p = await visit(desk); await cleared(p); await nudge(p); await p.locator('#more').click(); await p.waitForTimeout(1200);
const at = (h, led) => until(p, ([h, led]) => Math.abs(__dio.lights.hour - h) < 0.1 && Math.abs(__dio.lights.plant - led) < 0.01, 14, [h, led]);
for (const [m, h, led] of [['evening', 18.6, 0], ['day', 13, 0], ['plant', 13, 1], ['moon', 23.5, 0]]) { await p.locator(`[data-mood=${m}]`).click(); ok(`mood ${m}`, await at(h, led) && await p.locator(`[data-mood=${m}]`).getAttribute('aria-pressed') === 'true'); await p.waitForTimeout(1500); await p.screenshot({ path: `shots/ui/mood-${m}.png` }); }
// The ground: a dug place comes back with the next visit, and goes only after a second touch.
const dug = () => p.evaluate(() => { const g = __dio.world.sand.save(); return new DataView(g.buffer).getUint32(8); });
await p.evaluate(() => { const s = __dio.world.sand; for (let x = -6; x <= 8; x += 0.5) for (const z of [2, 2.8, 3.4]) s.dig(x, z, 0.4, 0.12); __dio.ui.history.save(); }); const before = await dug(); await p.waitForTimeout(600);
await p.reload(); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); const after = await dug(); ok('the ground comes back with the next visit', before > 50 && after > before * 0.7, `${before} > ${after}`); ok('and so does the mood, from the first picture on', await p.evaluate(() => Math.abs(__dio.lights.hour - 23.5) < 0.1));
await cleared(p); await nudge(p); await p.locator('#more').click(); await p.waitForTimeout(1200); await p.locator('#afresh').click(); await p.waitForTimeout(500); ok('one touch only asks', await dug() > after * 0.7 && /\?/.test(await p.locator('#afresh').textContent())); await p.screenshot({ path: 'shots/ui/afresh.png' });
await p.locator('#afresh').click(); ok('the second lays it afresh', await until(p, (n) => { const g = __dio.world.sand.save(); return new DataView(g.buffer).getUint32(8) < n; }, 6, after * 0.4), String(await dug())); await p.waitForTimeout(1500);
await p.locator('[data-link=clock]').click(); ok('the clock ends the mood', (await stored(p)).mood === null);
await p.goto('http://localhost:5199/?tanks&tier=low'); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); await cleared(p); await nudge(p); await p.locator('#tank').click(); await p.waitForTimeout(1000); await p.locator('#tanks button').nth(1).click(); await p.waitForURL(/tank=\w+/, { timeout: 8000, waitUntil: 'commit' }).catch(() => {});
ok('an unfinished tank is only in the address', /tank=\w+/.test(p.url()) && await p.evaluate(() => !localStorage.dioTank), p.url()); await desk.close();
}

// A link to a view: what one visitor sees, another one sees as well, and keeps the own settings all the same.
if (part === 'share') {
const state = () => p.evaluate(() => { const c = __dio.camera, l = __dio.lights, r = (v) => +v.toFixed(1); return JSON.stringify([c.position.toArray().map(r), c.quaternion.toArray().map(r), r(c.fov), __dio.rig.mode, l.hour.toFixed(1), l.warmth, l.level, document.querySelector('#table').getAttribute('aria-pressed')]); });
const one = await b.newContext({ viewport: { width: 1600, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
p = await visit(one); await cleared(p); await p.keyboard.press('3'); await p.waitForTimeout(3000); await p.evaluate(() => __dio.ui.setHour(18.3));
await nudge(p); await p.locator('#more').click(); await p.waitForTimeout(1200); await p.locator('#table').click(); await p.locator('#warmth').focus(); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500);
await p.locator('#share').click(); ok('the icon says that the link is copied', await until(p, () => document.querySelector('#share').dataset.label === 'Link copied', 3)); const link = await p.evaluate(() => navigator.clipboard.readText()), sent = await state(); ok('the link is short', link.length < 200, link); await one.close();
const own = JSON.stringify({ warmth: -0.8, level: 0.6, mood: 'moon' }), two = await b.newContext({ viewport: { width: 1600, height: 900 } });
await two.addInitScript((s) => { localStorage.dioLook ??= s; localStorage.dioTank ??= 'blue'; }, own); p = await two.newPage(); p.on('pageerror', (e) => bad.push(e.message)); await p.goto(link); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); await cleared(p); await p.waitForTimeout(1500);
ok('it opens to the same camera, light and table', await state() === sent, `${sent} > ${await state()}`); ok('and leaves the own settings alone', await p.evaluate((s) => localStorage.dioLook === s && localStorage.dioTank === 'blue', own)); await p.screenshot({ path: 'shots/ui/shared.png' }); await two.close();
}

// A phone, upright and on its side.
if (part === 'phone') {
const phone = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
p = await visit(phone); ok('phone: Auto starts light', (await cam(p)).s.tier === 'medium', JSON.stringify((await cam(p)).s)); ok('phone: and still at one drawn pixel per point', (await cam(p)).s.drawn[0] >= 385); await cleared(p); await p.waitForTimeout(500);
await p.touchscreen.tap(195, 420); await p.waitForTimeout(900); await p.locator('#more').tap(); await p.waitForTimeout(1500);
ok('phone: targets are 44 px high and on the screen', await p.evaluate(() => [...document.querySelectorAll('button.i:not([hidden]),#panel input,#day')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.height >= 44 && r.width >= 38 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight); })));
await p.screenshot({ path: 'shots/ui/phone.png' });
await p.locator('#sound').tap(); await p.waitForTimeout(700); ok('phone: a tap on the sound brings the volume for some seconds', await seen(p, '#volume') && await p.locator('#volume').evaluate((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.left >= 0 && r.right <= innerWidth && r.top >= 0; })); await p.screenshot({ path: 'shots/ui/phone-volume.png' }); await p.waitForTimeout(4600); ok('phone: and it goes again', !await seen(p, '#volume'));
await p.locator('#more').tap(); await p.waitForTimeout(1300); if (!await seen(p, '#quiet')) { await p.touchscreen.tap(195, 420); await p.waitForTimeout(900); } await p.locator('#names').tap(); await p.waitForTimeout(9000); await p.screenshot({ path: 'shots/ui/phone-names.png' }); await p.touchscreen.tap(195, 300); await p.waitForTimeout(900);
await p.locator('#hide').tap(); await p.waitForTimeout(900); ok('phone: the way back is by touch', /Hold/.test(await p.locator('#caption').textContent()));
await p.touchscreen.tap(195, 420); await p.waitForTimeout(900); ok('phone: one tap is not enough', !await seen(p, '#quiet'));
await p.evaluate(() => { const c = document.querySelector('#view'), e = (t) => c.dispatchEvent(new PointerEvent(t, { pointerId: 9, isPrimary: true, clientX: 195, clientY: 420, pointerType: 'touch', bubbles: true })); c.setPointerCapture = () => {}; e('pointerdown'); setTimeout(() => e('pointerup'), 900); });
await p.waitForTimeout(2000); ok('phone: a long press brings it back', await seen(p, '#quiet'));
await p.locator('#more').tap(); await p.waitForTimeout(1400);
for (const [n, w, h] of [['side', 844, 390], ['small', 320, 568], ['tablet', 820, 1180], ['tablet-side', 1180, 820]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(1600); const out = await p.evaluate(() => { const line = [...document.querySelectorAll('#quiet>button:not([hidden]),#tone>button')].map((e) => e.getBoundingClientRect()); // reachable: on the screen, if need be after scrolling, and not under the icons
  return [...document.querySelectorAll('#quiet button:not([hidden]),#panel button:not([hidden]),#row input,#day,#doing')].flatMap((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); if (!r.width) return []; const hit = !e.closest('#quiet') && line.some((q) => r.left < q.right && r.right > q.left && r.top < q.bottom - 2 && r.bottom > q.top + 2); return hit || r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5 ? [`${e.id || e.dataset.label} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`] : []; }); }); await p.evaluate(() => { document.querySelector('#row').scrollTop = 0; });
  ok(`${n}: everything is on the screen`, !out.length, out.join('; ')); await p.screenshot({ path: `shots/ui/${n}.png` }); }
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(1200); await p.locator('#credits').tap(); await p.waitForTimeout(700); await p.screenshot({ path: 'shots/ui/credits-phone.png' }); await p.locator('#credit button').tap();
// The sign for two fingers, for a hand that has turned the tank.
await p.evaluate(() => { localStorage.dioHints = 'light warmth level full'; }); await p.reload(); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); await cleared(p);
await p.evaluate(() => { __dio.ui.hints.begun -= 3e5; const c = document.querySelector('#view'), e = (t, x) => c.dispatchEvent(new PointerEvent(t, { pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: x, clientY: 400, bubbles: true })); c.setPointerCapture = () => {}; for (let i = 0; i < 4; i++) { e('pointerdown', 150); e('pointermove', 170); e('pointermove', 190); e('pointerup', 190); } });
ok('phone: the sign for two fingers', await until(p, () => __dio.ui.hints.now === 'height', 3)); await p.waitForTimeout(900); await p.screenshot({ path: 'shots/ui/hint-phone.png' }); await p.waitForTimeout(4500); await p.touchscreen.tap(195, 420); await p.waitForTimeout(700); await p.locator('#more').tap();
// The lightest level loads, and a choice survives the visit.
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(1200); await p.locator('[data-tier=low]').tap(); await p.waitForTimeout(2000); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 240000 }); ok('phone: the lightest level loads and is kept', (await cam(p)).s.tier === (new URLSearchParams(process.argv[2]).get('tier') ?? 'low'), JSON.stringify((await cam(p)).s));
await phone.close();
}

// A browser without WebGPU: a picture and a sentence, and nothing is broken.
if (part === 'bare') for (const [n, w, h] of [['desk', 1280, 800], ['phone', 390, 844]]) {
  const c = await b.newContext({ viewport: { width: w, height: h } }); p = await c.newPage(); p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
  await p.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined })); await p.goto('http://localhost:5199/'); await p.waitForSelector('#load.failed', { timeout: 60000 }); await p.waitForTimeout(3500);
  ok(`without WebGPU, ${n}: one sentence`, /picture of the tank/.test(await p.locator('#load p').textContent())); await p.screenshot({ path: `shots/ui/bare-${n}.png` }); await c.close();
}
ok('no errors', !bad.length, bad.slice(0, 5).join('\n'));
await b.close();
process.exit(failed ? 1 : 0);
