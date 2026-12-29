// The sound as a visitor meets it: silent until asked for, short pieces one after the other without end, water only on request,
// muffled below the surface, credits with links. Needs the dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), asked = []; let bad = 0;
const ok = (name, x, more = '') => { if (!x) bad++; console.log(x ? 'ok  ' : 'FAIL', name, more); };
p.on('request', (r) => { if (/\/sound\//.test(r.url())) asked.push(r.url().split('/').pop()); });
p.on('response', (r) => { if (/\/sound\//.test(r.url()) && r.status() >= 400) ok('every recording is there', false, r.url()); });
const seen = new Set(); p.on('pageerror', (e) => { if (!seen.has(e.message)) { seen.add(e.message); ok('no errors', false, e.stack.slice(0, 500)); } });
const state = () => p.evaluate(() => __dio.sound.state), files = () => [...new Set(asked)];
// The page may be slow on a busy machine, so wait for what should happen instead of for a time.
const until = async (what, seconds = 15) => { for (let i = 0; i < seconds * 4; i++) { const s = await state(); if (what(s)) return s; await p.waitForTimeout(250); } return state(); };
const toEnd = (which) => p.evaluate((which) => { for (const a of __dio.sound.players()) if (a.src.includes(which) && a.duration) a.currentTime = a.duration - 2; }, which);

const url = `${process.argv[2] ?? 'http://localhost:5199/'}?tier=medium`, inside = () => p.waitForFunction(() => window.__dio?.ready && !document.querySelector('#load'), null, { timeout: 240000 });
// What reaches the loudspeaker, noted by the audio thread itself: the page may be busy, the music must not care.
await p.addInitScript(() => {
  const c = AudioNode.prototype.connect; window.__heard = []; window.__els = [];
  const P = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { __els.push(this); this.addEventListener('waiting', () => __heard.push(['waiting', Math.round(performance.now())])); return P.call(this); };
  AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode) { const a = this.context.createAnalyser(); a.fftSize = 2048; c.call(this, a); window.__ear = a; } return c.call(this, to, ...r); };
});
const db = () => p.evaluate(() => { if (!window.__ear) return -200; const d = new Float32Array(2048); __ear.getFloatTimeDomainData(d); return Math.round(10 * Math.log10(d.reduce((s, x) => s + x * x, 0) / 2048 + 1e-20)); });

// A louder level left behind by an earlier version, never chosen: it must not count.
await p.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.dioLook = JSON.stringify({ sound: false, music: 0.8, water: 0.8 }); } });
await p.goto(url); await p.waitForSelector('#load.ask', { timeout: 60000 }); ok('the opening asks for a touch without words', await p.locator('#ask').getAttribute('aria-label') === 'Play music' && !(await p.locator('#ask').innerText()).trim());
ok('the musician stands below, after the maker', await p.evaluate(() => /Music by Chris Zabriskie\.?$/.test(document.querySelector('#load cite').textContent.trim())));
await p.screenshot({ path: 'shots/ui/touch.png' }); ok('at most the beginning of one piece is fetched before', files().length <= 1, files().join());
await p.evaluate(() => { addEventListener('pointerdown', (e) => { window.__lag = performance.now() - e.timeStamp; }, true); }); await p.mouse.click(430, 330); await p.waitForTimeout(700); await p.screenshot({ path: 'shots/ui/ring.png' }); ok('the icon shows that it is on', await p.evaluate(() => document.querySelector('#load').classList.contains('heard')));
ok('the touch sends rings', await p.locator('#load em').count() > 0, `answered after ${Math.round(await p.evaluate(() => window.__lag))} ms`);
await p.waitForTimeout(4000); ok('and the music begins while the tank still fills', await p.evaluate(() => !!document.querySelector('#load') && __els[0]?.currentTime > 1) && await db() > -80, `${await db()} dB`);
{ const a = await p.evaluate(() => [performance.now() / 1000, __els[0].currentTime]); await inside(); const z = await p.evaluate(() => [performance.now() / 1000, __els[0].currentTime]), off = (z[0] - a[0]) - (z[1] - a[1]); ok('it plays on without a stop until the tank is there', Math.abs(off) < 0.25 && !(await p.evaluate(() => __heard.length)), `${(z[1] - a[1]).toFixed(1)} s of music in ${(z[0] - a[0]).toFixed(1)} s`); }
ok('at the soft level, whatever an earlier version left behind', await p.evaluate(() => Math.abs(__dio.sound.levels.music - 0.64) < 0.01));
let s = await until((s) => s.music); const first = s.piece;
ok('a piece plays', s.music && !!first, JSON.stringify(s)); ok('only that one is fetched, and no water', files().length === 1 && files()[0] === first && !s.water.length, files().join());

// The music never ends: more pieces than there are in the deck, so it has to be dealt anew, and only a breath between any two.
const heard = [first], breaths = [];
for (let n = 0; n < 21; n++) {
  await toEnd('prelude'); s = await until((s) => !s.music && s.wait > 0); breaths.push(s.wait);
  await p.evaluate(() => __dio.sound.skip()); s = await until((s) => s.music && s.piece !== heard.at(-1)); if (!s.music) break; heard.push(s.piece);
}
ok('it plays on past the last piece', heard.length === 22 && new Set(heard).size < heard.length, `${heard.length} pieces, ${new Set(heard).size} different`); ok('never more than a breath of quiet', breaths.every((x) => x > 4 && x <= 14), breaths.map((x) => x.toFixed(0)).join());
ok('no early repeats', await p.evaluate(async () => { const { deck } = await import('/src/ui/sound.js'); const next = deck(Array.from({ length: 23 }, (_, i) => i), 14), seq = Array.from({ length: 2300 }, next); return new Set(seq.slice(0, 23)).size === 23 && seq.every((x, i) => !seq.slice(Math.max(0, i - 14), i).includes(x)); }));

// Water, for those who ask for it.
await p.evaluate(() => __dio.sound.skip()); await until((s) => s.music);
await p.keyboard.press('o'); await p.waitForTimeout(1500); await p.locator('#water').focus(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
s = await until((s) => s.water.some(([, off, t]) => !off && t > 0.5)); ok('the slider brings the water', s.water.length === 1 && !s.water[0][1], JSON.stringify(s.water));
const one = s.water[0]?.[0]; await p.evaluate(() => { for (const a of __dio.sound.players()) if (a.src.includes('shore')) a.currentTime = a.duration - 4; }); s = await until((s) => s.water.length === 2, 8);
ok('one stretch hands over to another', s.water.length === 2 && s.water[1][0] !== one, JSON.stringify(s.water));
await p.evaluate(() => __dio.rig.view('inside')); s = await until((s) => s.under); ok('below the surface it is muffled', s.under);
await p.mouse.move(500, 300); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('m'); const at = Date.now(); s = await until((s) => !s.music && s.water.every(([, off]) => off), 5); ok('M stops everything', !s.music && s.water.every(([, off]) => off), `${Date.now() - at} ms`);
await p.waitForTimeout(2500); s = await state(); ok('and it stays stopped', !s.music && s.water.every(([, off]) => off) && await p.evaluate(() => !__dio.sound.awake), JSON.stringify(s));
if (!await p.evaluate(() => document.body.classList.contains('open'))) { await p.keyboard.press('o'); await p.waitForTimeout(1500); }
ok('the settings say in words what is heard', /Sound\s+Piano\s+Lapping water/.test(await p.locator('#ears').innerText()), JSON.stringify(await p.locator('#ears').innerText())); await p.screenshot({ path: 'shots/ui/ears.png' });
await p.locator('#credits').click(); await p.waitForTimeout(500);
const links = (h) => p.locator(`#credit a[href*="${h}"]`).count();
ok('the credits link title, source and licence', await links('by/4.0') === 1 && await links('by/3.0') === 1 && await links('bandcamp.com/album/preludes') === 1 && await links('archive.org/details/aporee') === 1);
await p.screenshot({ path: 'shots/ui/credits.png' }); await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('Escape closes them, not the panel', await p.evaluate(() => !document.querySelector('#credit').open && document.body.classList.contains('open')));

// The needle at the icon, and what is remembered.
const stored = () => p.evaluate(() => JSON.parse(localStorage.dioLook));
await p.keyboard.press('Escape'); await p.waitForTimeout(1200); await p.mouse.move(700, 400); await p.mouse.move(720, 420); await p.locator('#sound').hover(); await p.waitForTimeout(600);
ok('the volume appears at the icon', await p.locator('#volume').isVisible() && await p.locator('#volume').evaluate((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height > 100 && r.top >= 0; })); await p.screenshot({ path: 'shots/ui/volume.png' });
{ const r = await p.locator('#volume').boundingBox(); await p.mouse.move(r.x + 22, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x + 22, r.y + 12, { steps: 5 }); await p.mouse.up(); const up = await stored(); ok('dragged up it is louder, and on', up.volume > 0.8 && up.sound === true, JSON.stringify(up)); await p.keyboard.press('ArrowDown'); ok('arrow keys work', (await stored()).volume < up.volume);
  await p.mouse.move(r.x + 22, r.y + 16); await p.mouse.down(); await p.mouse.move(r.x + 22, r.y + r.height + 10, { steps: 6 }); await p.mouse.up(); ok('dragged to nothing it is off', (await stored()).sound === false && await p.evaluate(() => !__dio.sound.on)); }
await p.keyboard.press('m'); ok('switched on again it can be heard', (await stored()).volume > 0.5 && await p.evaluate(() => __dio.sound.on)); await p.keyboard.press('m');
asked.length = 0; await p.reload(); await p.waitForTimeout(3000); await p.mouse.click(430, 330); await p.waitForTimeout(400); const rings = await p.locator('#load em').count(); await inside(); await p.mouse.click(600, 400); await p.waitForTimeout(2000);
ok('whoever switched it off gets the rings in silence', rings > 0 && !asked.length && await p.evaluate(() => !__dio.sound.on), asked.join());
// Nobody touches anything: the tank opens in silence, and the first click in it brings the music.
await p.evaluate(() => { localStorage.dioLook = '{}'; }); await p.reload(); await inside(); ok('without a touch it opens in silence', await p.evaluate(() => !__dio.sound.on)); await p.waitForTimeout(500);
await p.evaluate(() => { const w = __dio.world.water, r = w.ripple; w.ripple = function (x, z, s, a) { if (s === 0.4) window.__ring = [x, z]; return r.call(this, x, z, s, a); }; }); await p.mouse.click(640, 420); s = await until((s) => s.music);
ok('the first click in the tank brings the music, and a ring on the water', s.music && await p.evaluate(() => !!window.__ring), JSON.stringify(await p.evaluate(() => window.__ring))); await p.waitForTimeout(500); ok('the volume shows itself with it', await p.locator('#volume').isVisible()); await p.screenshot({ path: 'shots/ui/volume-first.png' });
await b.close(); process.exit(bad ? 1 : 0);
