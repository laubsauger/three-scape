// What you hear: a few short piano pieces, then minutes of quiet, and so on. Lapping water only for those who ask for it.
// Every recording is streamed when its turn comes, so none of them weighs on the first load.
import { HALF, WATER_Y, TANK } from '../config.js';
import { MUSIC, WATER } from './credits.js';

const url = (file) => `${import.meta.env.BASE_URL}sound/${file}`;
const IN = 2.4, BREATH = [6, 14], REST = [180, 420], GROUP = [1, 2, 2, 3]; // seconds: how gently the first piece comes in (heard in full after three times as long), between two, and of quiet after a group
const LAP = 5, WATER_LEVEL = 0.4, MUSIC_LEVEL = 0.68; // the needle starts at 0.64 and so a good way below what the recordings could do
// seconds over which one stretch of water hands over to the next
const between = ([a, b]) => a + Math.random() * (b - a);
const inTank = ([x, y, z]) => Math.abs(x) < HALF.x && Math.abs(z) < HALF.z && y > 0 && y < TANK.h && y < WATER_Y;

/** Deals a list in a new order each round. What was among the last `apart` does not come back before `apart` others have. */
export function deck(list, apart) {
  let order = [], past = [];
  return () => {
    if (!order.length) { order = [...list]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
    const i = Math.max(0, order.findIndex((x) => !past.includes(x))), x = order.splice(i, 1)[0];
    past.push(x); if (past.length > apart) past.shift();
    return x;
  };
}

export function createSound() {
  let ctx = null, master = null, lids = null, on = false, sleep = 0, last = 0, under = false;
  let playing = null, heard = null, wait = 0, early = null, left = 0, waves = [], dry = 0;
  // Another tank means a fresh page. The piece goes on there where it was, or the quiet does.
  let kept = null; try { kept = JSON.parse(sessionStorage.dioMusic ?? 'null'); delete sessionStorage.dioMusic; if (!kept || Date.now() - kept.at > 60000 || (kept.file && !MUSIC.files.includes(kept.file))) kept = null; } catch { /* storage is off: it begins anew */ }
  if (kept) { wait = kept.wait; left = kept.left; }
  const opener = kept?.file ?? MUSIC.openers[Math.floor(Math.random() * MUSIC.openers.length)], nextPiece = deck(MUSIC.files.filter((x) => !MUSIC.busy.includes(x)), 14), nextWave = deck(WATER.files, 2), levels = { music: 1, water: 0 }, bus = {};
  const gainOf = (k) => levels[k] ** 2 * (k === 'water' ? WATER_LEVEL : MUSIC_LEVEL);
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const ramp = (p, v, tau) => p.setTargetAtTime(v, ctx.currentTime, tau);
  const player = (file, to, tau) => {
    const el = (file === opener && early) || new Audio(url(file)), gain = G(0, to), node = ctx.createMediaElementSource(el); node.connect(gain); ramp(gain.gain, 1, tau);
    return { el, gain, file, end() { el.pause(); el.removeAttribute('src'); el.load(); node.disconnect(); gain.disconnect(); } };
  };
  const play = (p) => { if (p.el.paused) p.el.play().catch(() => { /* offline or not allowed yet: the next tick tries again */ }); };
  const start = () => {
    ctx = new AudioContext({ latencyHint: 'playback' });
    master = G(0, ctx.destination);
    // Under water the highs are gone: two gentle slopes together.
    lids = [0, 1].map(() => { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = open(); b.Q.value = 0.5; return b; });
    lids[0].connect(lids[1]); lids[1].connect(master);
    for (const k in levels) bus[k] = G(gainOf(k), lids[0]);
    dive(0.01);
    setInterval(tick, 500);
  };
  const open = () => Math.min(18000, ctx.sampleRate / 2.05); // headsets on a call run at 16 kHz
  const dive = (tau) => { ramp(lids[0].frequency, under ? 700 : open(), tau); ramp(lids[1].frequency, under ? 1100 : open(), tau); };
  const rest = () => { for (const p of [playing, ...waves]) p?.el.pause(); };

  function music() {
    if (!levels.music) { playing?.el.pause(); return; }
    if (playing) {
      const { el } = playing;
      if (!el.ended && !el.error) { play(playing); return; }
      if (el.error) left = 0; else left--;
      playing.end(); playing = null; wait = between(left > 0 ? BREATH : REST);
    } else if ((wait -= 0.5) <= 0) {
      if (left <= 0) left = GROUP[Math.floor(Math.random() * GROUP.length)];
      const first = !heard; heard = first ? opener : nextPiece(); playing = player(heard, bus.music, first ? IN : 0.02); early = null;
      if (first && kept?.file) { const { el } = playing, go = () => { el.currentTime = Math.min(kept.t, el.duration - 1); }; if (el.readyState) go(); else el.addEventListener('loadedmetadata', go, { once: true }); }
      play(playing);
    }
  }
  function water() {
    if (!levels.water) { for (const w of waves) w.end(); waves = []; return; }
    waves = waves.filter((w) => { const over = w.el.ended || w.el.error; if (w.el.error) dry = ctx.currentTime + 60; if (over) w.end(); return !over; });
    for (const w of waves) play(w);
    const now = waves.at(-1), to = now && now.el.duration - now.el.currentTime;
    if (now ? !(to < LAP) : ctx.currentTime < dry) return;
    if (now) ramp(now.gain.gain, 0, LAP / 4);
    waves.push(player(nextWave(), bus.water, LAP / 5)); play(waves.at(-1));
  }
  function tick() { if (on && ctx.state === 'running') { music(); water(); } }

  const settle = async () => {
    clearTimeout(sleep);
    // The first piece starts in the very same step as the touch: while the tank is being built the next step may be seconds away.
    if (on && !ctx && !document.hidden) { start(); ramp(master.gain, 1, 0.05); ctx.resume(); music(); }
    if (on && !document.hidden) {
      await ctx.resume(); if (!on || document.hidden) return;
      ramp(master.gain, 1, 0.8); tick();
    } else if (ctx) {
      ramp(master.gain, 0, 0.1);
      sleep = setTimeout(() => { rest(); ctx.suspend(); }, 500);
    }
  };
  document.addEventListener('visibilitychange', () => { if (ctx) settle(); });
  return {
    get on() { return on; }, get levels() { return levels; },
    /** False while the browser still waits for a gesture. */
    get awake() { return ctx?.state === 'running'; },
    // For checks: what is heard at the moment, and the way to the next piece.
    get state() { return { piece: heard, music: !!playing && !playing.el.paused, wait, left, water: waves.map((w) => [w.file, w.el.paused, +w.el.currentTime.toFixed(1)]), under }; },
    /** Lets the browser fetch the beginning of the first piece, so that a touch is answered at once. */
    prepare() { if (!ctx && !early) { early = new Audio(); early.preload = 'auto'; early.src = url(opener); } },
    /** True when music was playing in the tank the visitor comes from. */
    carried: !!kept,
    /** Before the page changes: remember the place and fade out. */
    carry() { if (!on || ctx?.state !== 'running') return; try { sessionStorage.dioMusic = JSON.stringify({ file: playing?.file, t: playing?.el.currentTime, wait: playing ? 0 : wait, left, at: Date.now() }); } catch { /* as above */ } ramp(master.gain, 0, 0.25); },
    skip() { wait = 0; }, players: () => [playing, ...waves].filter(Boolean).map((p) => p.el),
    set(v) { on = v; settle(); return on; },
    level(k, v) { levels[k] = v; if (ctx) ramp(bus[k].gain, gainOf(k), 0.15); },
    update(camera, now) {
      if (now - last < 120) return; last = now;
      const u = inTank(camera.matrixWorld.elements.slice(12, 15)); if (u !== under) { under = u; if (ctx) dive(under ? 0.16 : 0.35); }
    },
  };
}
