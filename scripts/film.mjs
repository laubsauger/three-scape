// Renders the shots of docs/film/shots.js frame by frame at a fixed time step, so the film runs smoothly however slow the machine is.
// node scripts/film.mjs --cut wide|tall [--only eye,night] [--look] [--tank tea] [--url http://localhost:5199/] [--out shots/film]
// --look saves the first, middle and last picture of each shot instead of a film.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { SHOTS } from '../docs/film/shots.js';
const arg = (n, or) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? or : process.argv[i + 1]; }, look = process.argv.includes('--look');
const cut = arg('cut', 'wide'), tank = arg('tank', ''), named = (n) => (tank ? tank : n), out = arg('out', 'shots/film'), only = arg('only', '')?.split(',').filter(Boolean), [W, H] = cut === 'tall' ? [1080, 1920] : [1920, 1080], FPS = 30;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: look ? 1 : 1.5 });
p.on('pageerror', (e) => console.log('[error]', String(e.stack).slice(0, 400)));
let sink; await p.exposeFunction('__take', (data, name) => sink(Buffer.from(data, 'base64'), name));
await p.goto(`${arg('url', 'http://localhost:5199/')}?shot=1&hdr=0&tier=ultra&hour=13${tank ? `&tank=${tank}` : ''}`); await p.waitForFunction(() => window.__dio?.ready, null, { timeout: 170000 });
await p.evaluate(() => {
  const d = window.__dio, C = d.camera; d.renderer.setAnimationLoop(null); d.frame.ui.scale = 1; d.frame.ui.aperture.value = 0;
  const tick = (dt, draw) => {
    d.U.time.value += dt; d.U.dt.value = dt; d.water.update(dt); d.world.update(dt, C); d.world.touch.update(dt);
    d.frame.ui.exposure.value = d.lights.exposure * 0.72; d.frame.ui.night.value = d.lights.night; d.frame.ui.balance.value.copy(d.lights.balance);
    if (draw) d.frame.render();
  };
  const place = (v) => { C.position.set(...v.p); C.fov = v.fov; C.up.set(0, 1, 0); C.lookAt(...v.t); C.updateProjectionMatrix(); C.updateMatrixWorld(); };
  const done = () => d.renderer.backend.device.queue.onSubmittedWorkDone();
  const grab = async (name) => { // the picture is only there until this task ends
    const blob = new Promise((r) => d.renderer.domElement.toBlob(r, 'image/jpeg', 0.97)); const u8 = new Uint8Array(await (await blob).arrayBuffer());
    let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); await window.__take(btoa(s), name);
  };
  window.__film = async (shot, tall, look, fps) => {
    const s = { tall }, dt = 1 / 60, hour = (u) => d.setHour(typeof shot.hour === 'function' ? shot.hour(u) : shot.hour); let waited = 0; hour(0);
    if (shot.find) while (!shot.find(d, s)) { tick(1 / 30); if ((waited += 1 / 30) > 240) return `${shot.name}: nothing found`; if (Math.round(waited * 30) % 60 === 0) await new Promise((r) => setTimeout(r)); }
    if (shot.pick) { // many candidates: the first one that the camera really sees, and not the leaf in front of it
      let seen = 0; for (let round = 0; round < 25 && !seen; round++) { for (let i = 0; round && i < 90; i++) tick(1 / 30); for (const f of shot.pick(d, s)) {
        s.fish = f; let sees = true; for (const u of [0, 1]) { if (!sees) break; s.at = null; const v = shot.cam(d, s, u, dt); place(v); d.frame.reset(); for (let i = 0; i < 6; i++) { tick(dt, true); await done(); }
        const far = Math.hypot(...v.p.map((x, i) => x - v.t[i])), depths = await d.frame.probe(0.5, 0.5), clear = depths.filter((z) => Math.abs(Math.abs(z) - far) < 0.35).length / depths.length, fore = depths.filter((z) => Math.abs(z) < far - 0.35).length / depths.length;
        sees = fore < 0.03 && clear > (shot.clear ?? 0.5); } if (sees) { seen = 1; break; }
      } }
      if (!seen) return `${shot.name}: nobody in clear view`; s.at = null;
    }
    shot.begin?.(d, s); const warm = Math.round((shot.warm ?? 1) * 60); place(shot.cam(d, s, 0, dt)); d.frame.reset();
    for (let i = 0; i < warm; i++) { place(shot.cam(d, s, 0, dt)); tick(dt, i > warm - 50); if (i % 4 === 0) await done(); }
    const n = Math.round(shot.sec * fps), per = Math.round(60 / fps), at = [0, n >> 1, n - 1];
    for (let i = 0; i < n; i++) {
      const near = !look || at.some((q) => q >= i && q - i < 8);
      for (let k = 0; k < per; k++) { const u = (i * per + k) / (n * per - 1); if (typeof shot.hour === 'function') hour(u); place(shot.cam(d, s, u, dt)); tick(dt, near); }
      if (!look || at.includes(i)) await grab(`${shot.name}_${String(i).padStart(4, '0')}`); else if (near) await done();
    }
    return `${shot.name}: ${n} frames, waited ${waited.toFixed(1)} s`;
  };
});
const src = (await import('node:fs')).readFileSync(new URL('../docs/film/shots.js', import.meta.url), 'utf8').replace(/^export \{.*$/m, '').replace('export const SHOTS', 'window.__shots');
await p.evaluate(`(() => { ${src} })()`);
for (const [i, shot] of SHOTS.entries()) {
  if (only.length ? !only.includes(shot.name) : shot.only) continue;
  let ff, end; const t0 = Date.now();
  if (look) sink = (buf, name) => writeFileSync(`${out}/${cut}_${tank}${name}.jpg`, buf);
  else {
    ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', `scale=${W}:${H}:flags=lanczos`, '-c:v', 'libx264', '-crf', '10', '-preset', 'fast', '-pix_fmt', 'yuv420p', `${out}/${cut}_${named(shot.name)}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    end = new Promise((r) => ff.on('close', r)); sink = (buf) => new Promise((r) => (ff.stdin.write(buf) ? r() : ff.stdin.once('drain', r)));
  }
  console.log(await p.evaluate(([i, tall, look, fps]) => window.__film(window.__shots[i], tall, look, fps), [i, cut === 'tall', look, FPS]), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (ff) { ff.stdin.end(); await end; }
}
await b.close();
