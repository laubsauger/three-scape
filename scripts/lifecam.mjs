// Close-ups of animals. node scripts/lifecam.mjs --who cardinal:0,ram:1 --dist 1.2 --angle side|front|top|back --out shots/life/x [--frames 4 --gap 60] [--hour 13] [--size 1200x700] [--crop]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const t = s.trim(), i = t.indexOf(' '); return i < 0 ? [t, true] : [t.slice(0, i), t.slice(i + 1)]; }));
const [w, h] = (args.size || '1200x700').split('x').map(Number), out = args.out || 'shots/life/cam'; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } }); let errs = 0;
p.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && errs++ < 8) console.log(`[${m.type()}]`, m.text().slice(0, 1200)); }); p.on('pageerror', (e) => console.log('[pageerror]', (e.stack || String(e)).slice(0, 900)));
await p.goto(`http://localhost:5199/?shot=1&hour=${args.hour || 13}&${args.q || 'only=hardscape,life'}`);
await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 90000 });
if (args.run) await p.evaluate(args.run);
for (const who of (args.who || 'cardinal:0').split(',')) {
  const [species, i] = who.split(':');
  await p.evaluate(([species, i, D, angle, still]) => { // rides along with the animal so it stays framed
    const d = window.__dio, life = d.world.life, list = life.agents.filter((a) => a.species === species), c = d.camera;
    let a = list[Number(i)] || list[0]; if (i === 'best') a = list.slice().sort((x, y) => (y.z - x.z) - 0.4 * (Math.abs(Math.cos(x.yaw)) - Math.abs(Math.cos(y.yaw))))[0];
    c.fov = 26; c.updateProjectionMatrix(); d.frame.ui.aperture.value = 0; window.__rate = 1;
    if (window.__ride) cancelAnimationFrame(window.__ride);
    const nav = life.M.nav; let off = null, cur = null;
    const f = () => { window.__ride = requestAnimationFrame(f); const q = a.q, r = a.attached ? a.ride || 0 : 0, k = D * a.len, up = a.attached || species === 'frog' ? [a.nx, a.ny, a.nz] : [0, 1, 0];
      const px = a.x + (a.nx || 0) * r, py = a.y + (a.ny || 0) * r + (species === 'frog' ? 0.05 : 0), pz = a.z + (a.nz || 0) * r;
      const X = [1 - 2 * (q[1] ** 2 + q[2] ** 2), 2 * (q[0] * q[1] + q[3] * q[2]), 2 * (q[0] * q[2] - q[3] * q[1])], Z = [X[1] * up[2] - X[2] * up[1], X[2] * up[0] - X[0] * up[2], X[0] * up[1] - X[1] * up[0]];
      const w = { side: [0, 0.12, 1], front: [0.85, 0.2, 0.6], top: [0, 1, 0.35], back: [-0.8, 0.2, 0.6], low: [0, -0.3, 1] }[angle], n = Math.hypot(...w);
      const at = (s) => [0, 1, 2].map((i) => [px, py, pz][i] + (X[i] * w[0] + up[i] * w[1] + Z[i] * w[2] * s) / n * k);
      if (off === null) { const m = (s) => { const p = at(s); let lo = 9; for (let t = 0.25; t <= 1; t += 0.25) lo = Math.min(lo, nav.clear(px + (p[0] - px) * t, py + (p[1] - py) * t, pz + (p[2] - pz) * t)); return lo + (Math.abs(p[2] - pz) > 0 && p[2] < pz ? -0.05 : 0); }; off = m(1) > m(-1) ? 1 : -1; }
      const o = at(off); c.position.set(...o); c.lookAt(px, py, pz); d.frame.ui.focus.value = k; }; f(); }, [species, i ?? '0', Number(args.dist || 4), args.angle || 'side']);
  await p.waitForTimeout(Number(args.wait || 900));
  for (let k = 0; k < Number(args.frames || 1); k++) { const f = `${out}/${species}-${i ?? 0}-${args.angle || 'side'}${args.frames ? '-' + k : ''}.png`; await p.screenshot({ path: f }); console.log(f); if (args.gap) await p.waitForTimeout(Number(args.gap)); }
}
console.log('errors/warnings', errs, JSON.stringify(await p.evaluate(() => ({ ...window.__dio.world.life.stats(), ...window.__dio.stats() }))));
await b.close();
