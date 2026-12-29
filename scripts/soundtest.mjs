// The sound as a visitor meets it: silent until asked for, short pieces in small groups, then minutes of quiet, water only on request,
// muffled below the surface, credits with links. Needs the dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), asked = []; let bad = 0;
const ok = (name, x, more = '') => { if (!x) bad++; console.log(x ? 'ok  ' : 'FAIL', name, more); };
p.on('request', (r) => { if (/\/sound\//.test(r.url())) asked.push(r.url().split('/').pop()); });
p.on('response', (r) => { if (/\/sound\//.test(r.url()) && r.status() >= 400) ok('every recording is there', false, r.url()); });
p.on('pageerror', (e) => ok('no errors', false, e.message));
const state = () => p.evaluate(() => __dio.sound.state), files = () => [...new Set(asked)];
// The page may be slow on a busy machine, so wait for what should happen instead of for a time.
const until = async (what, seconds = 15) => { for (let i = 0; i < seconds * 4; i++) { const s = await state(); if (what(s)) return s; await p.waitForTimeout(250); } return state(); };
const toEnd = (which) => p.evaluate((which) => { for (const a of __dio.sound.players()) if (a.src.includes(which) && a.duration) a.currentTime = a.duration - 2; }, which);

await p.goto(`${process.argv[2] ?? 'http://localhost:5199/'}?tier=medium`); await p.waitForTimeout(5500);
ok('the opening names the musician, and nobody else', await p.evaluate(() => { const t = document.querySelector('#load p')?.textContent; return !t || !/Zabriskie/.test(t) || t === 'Music by Chris Zabriskie.'; }));
await p.waitForFunction(() => window.__dio?.ready && !document.querySelector('#load'), null, { timeout: 240000 });
ok('nothing is fetched before it is asked for', asked.length === 0, asked.join());
await p.mouse.move(600, 400); await p.mouse.move(620, 420); await p.locator('#sound').click();
let s = await until((s) => s.music); const first = s.piece;
ok('a piece begins within seconds', s.music && !!first, JSON.stringify(s)); ok('only that one is fetched, and no water', files().length === 1 && files()[0] === first && !s.water.length, files().join());

// A whole group, and the quiet after it.
const heard = [first]; let breath = null;
for (let n = 0; n < 4; n++) {
  await p.waitForTimeout(700); await toEnd('prelude'); s = await until((s) => !s.music && s.wait > 0);
  if (s.left <= 0) break;
  breath = s.wait; await p.evaluate(() => __dio.sound.skip()); s = await until((s) => s.music); heard.push(s.piece);
}
ok('one to three pieces in a row', heard.length <= 3, heard.join()); ok('with a short breath between', breath === null || (breath > 4 && breath <= 14), breath ?? 'a group of one'); ok('then minutes of quiet', s.left <= 0 && s.wait > 170 && s.wait <= 420, s.wait);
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
await p.locator('#credits').click(); await p.waitForTimeout(500);
const links = (h) => p.locator(`#names a[href*="${h}"]`).count();
ok('the credits link title, source and licence', await links('by/4.0') === 1 && await links('by/3.0') === 1 && await links('bandcamp.com/album/preludes') === 1 && await links('archive.org/details/aporee') === 1);
await p.screenshot({ path: 'shots/ui/credits.png' }); await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('Escape closes them, not the panel', await p.evaluate(() => !document.querySelector('#names').open && document.body.classList.contains('open')));
await b.close(); process.exit(bad ? 1 : 0);
