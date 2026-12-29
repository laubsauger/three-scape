// The lens must always hold something sharp. Animals carry a negative depth in the picture, and once sent the focus behind the camera.
// node scripts/focustest.mjs [--tanks bank,tea] [--follow] : needs the dev server.
import { chromium } from 'playwright-core';
const at = process.argv.indexOf('--tanks'), tanks = (at > 0 ? process.argv[at + 1] : 'bank').split(','); let bad = 0;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const tank of tanks) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => { bad++; console.log('FAIL error', e.message); });
  await p.goto(`http://localhost:5199/?tier=medium&tank=${tank}`); await p.waitForFunction(() => window.__dio?.ready && !document.querySelector('#load'), null, { timeout: 240000 });
  await p.evaluate(() => { __dio.frame.ui.dof.value = 1; });
  // Every quarter second: where the focus is, and the blur in pixels of the sharpest of nine places in the picture, or of the animal that is followed.
  const watch = (name, seconds, animal = false) => p.evaluate(async ([name, seconds, animal]) => {
    const { frame, rig } = __dio, u = frame.ui, focus = [], blur = []; await new Promise((r) => setTimeout(r, 3500));
    for (let i = 0; i < seconds * 4; i++) {
      let z = []; for (const x of [0.2, 0.5, 0.8]) for (const y of [0.25, 0.5, 0.75]) { const d = (await frame.probe(x, y)).map(Math.abs).filter((d) => d < 90); z.push(...d.filter((_, k) => k % 16 === 0)); }
      if (animal) { const a = rig.following, far = a ? __dio.camera.position.distanceTo(a) : 0; z = (await frame.probe()).filter((d) => d < 0).map(Math.abs).filter((d) => d > far * 0.65 && d < far * 1.1); if (!z.length) { await new Promise((r) => setTimeout(r, 250)); continue; } }
      const f = u.focus.value, c = z.map((z) => Math.min(Math.abs(1 - f / z) * u.aperture.value, u.maxBlur.value)).sort((a, b) => a - b);
      focus.push(f); blur.push(c[Math.floor(c.length * 0.1)] ?? 0); await new Promise((r) => setTimeout(r, 250));
    }
    return { name, lo: Math.min(...focus, 99), hi: Math.max(...focus, 0), lost: blur.filter((x) => x > 1.5).length, n: blur.length, worst: Math.max(0, ...blur) };
  }, [name, seconds, animal]);
  const say = (r) => { if (!r.n) { console.log('--  ', tank, r.name.padEnd(16), 'hidden behind something, not measured'); return; } const ok = r.lo > 0.2 && !r.lost; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', tank, r.name.padEnd(16), `focus ${r.lo.toFixed(1)} to ${r.hi.toFixed(1)}, blurred ${r.lost} of ${r.n}, worst ${r.worst.toFixed(1)} px`); };
  if (!process.argv.includes('--follow')) for (const view of ['hero', 'home', 'left', 'macro', 'inside']) { await p.evaluate((v) => __dio.rig.view(v, true), view); say(await watch(view, 6)); if (view === 'inside') await p.screenshot({ path: `shots/focus-${tank}-${process.env.TAG ?? 'now'}.png` }); }
  const kinds = await p.evaluate(() => [...new Set(__dio.world.life.agents.map((a) => a.species))]);
  for (const from of ['hero', 'inside']) for (const kind of kinds.slice(0, 3)) {
    await p.evaluate(([from, kind]) => { const { rig, world } = __dio; rig.view(from, true); const a = world.life.agents.find((a) => a.species === kind); rig.follow(a, (o) => { o.set(a.x, a.y, a.z); return true; }); }, [from, kind]); say(await watch(`${kind}, ${from}`, 5, true));
  }
  await p.close();
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'all sharp'); process.exit(bad ? 1 : 0);
