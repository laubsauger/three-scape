// Everything you hear, made on the spot: the score, the seep, bubbles, the room, and the water closing over your ears.
import { HALF, WATER_Y, TANK } from '../config.js';
import { createScore, mood } from './score.js';

const SEEP = [-9.5, 6.8, 1];
const ramp = (p, v, t, tau) => p.setTargetAtTime(v, t, tau);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** The desk. Works on a live or an offline context; `make` turns a note description into two channels of samples. */
export async function createMix(ctx, make, seed) {
  await ctx.audioWorklet.addModule(new URL('./water-worklet.js', import.meta.url));
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); for (const x of ['frequency', 'Q', 'gain', 'detune']) b[x].automationRate = 'k-rate'; return b; }; // per sample they would cost more than all the rest
  const limiter = new AudioWorkletNode(ctx, 'limiter', { outputChannelCount: [2] }); limiter.connect(ctx.destination);
  const out = G(1.4, limiter), master = G(0, out), clean = F('highpass', 30, 0.6, master);
  // Under water: two gentle slopes together, and a little closeness in the low middle.
  const body = F('peaking', 210, 0.7, clean), lid2 = F('lowpass', 18000, 0.5, body), lid = F('lowpass', 18000, 0.6, lid2); body.gain.value = 0;
  const music = G(1, lid), water = G(1, lid);
  // One hall for the score and for the far bank of the pond.
  const hall = ctx.createConvolver(); hall.normalize = false;
  const [hl, hr] = await make({ kind: 'hall', seed: seed ?? (Math.random() * 1e9) | 0 }, ctx.sampleRate), ir = ctx.createBuffer(2, hl.length, ctx.sampleRate);
  ir.copyToChannel(hl, 0); ir.copyToChannel(hr, 1); hall.buffer = ir;
  // Old tape: the pitch of the whole score leans by two or three cents, far too slowly to count.
  const tape = ctx.createDelay(0.1), tone = F('lowpass', 5200, 0.4, tape); tape.delayTime.value = 0.03; tape.connect(music);
  for (const [f, a] of [[0.11, 0.0016], [0.37, 0.0003]]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(G(a, tape.delayTime)); o.start(); }
  const colour = ctx.createOscillator(); colour.frequency.value = 0.017; colour.connect(G(900, tone.frequency)); colour.start();
  hall.connect(G(0.5, lid));
  const sendM = G(1, hall), sendW = G(1, hall);

  const wet = new AudioWorkletNode(ctx, 'water', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [1, 1, 2], processorOptions: { seed } });
  const pan = ctx.createStereoPanner(), near = G(0.5, pan), bright = F('lowpass', 4200, 0.5, near), pan2 = ctx.createStereoPanner(), tank = G(0.4, pan2), air = G(0.5, water);
  pan.connect(water); pan2.connect(water); wet.connect(bright, 0); wet.connect(tank, 1); wet.connect(air, 2);
  near.connect(G(0.35, sendW)); tank.connect(G(0.3, sendW));
  const levels = { music: 1, water: 1 };
  return {
    ctx, master, wet,
    set(k, v, tau = 0.15) { levels[k] = v; const t = ctx.currentTime; ramp((k === 'music' ? music : water).gain, v, t, tau); ramp((k === 'music' ? sendM : sendW).gain, v, t, tau); },
    play(e, [l, r], at) {
      const b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1);
      const s = ctx.createBufferSource(), p = ctx.createStereoPanner(), k = { felt: 0.36, glass: 0.2, bowed: 0.13, bowl: 0.2, toad: 0.05, cricket: 0.025 }[e.kind];
      s.buffer = b; p.pan.value = e.pan ?? 0; s.connect(p);
      const dry = G(e.water ? k * 0.12 : k, e.water ? water : tone), send = G(k * e.send, e.water ? sendW : sendM); p.connect(dry); p.connect(send); s.start(at);
      s.onended = () => { p.disconnect(); dry.disconnect(); send.disconnect(); };
    },
    /** Where the ears are. `place` is { pos, right } in tank units. */
    listen({ pos: [x, y, z], right }, dark, tau = 0.5) {
      const t = ctx.currentTime, inside = Math.abs(x) < HALF.x && Math.abs(z) < HALF.z && y > 0 && y < TANK.h, under = inside && y < WATER_Y;
      const d = [SEEP[0] - x, SEEP[1] - y, SEEP[2] - z], r = Math.hypot(...d), side = (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / Math.max(r, 0.5);
      const close = 1 / (1 + (r / 13) ** 1.3), line = Math.exp(-(((y - WATER_Y) / 1.3) ** 2)) * clamp(1.6 - Math.max(Math.abs(x) - HALF.x, Math.abs(z) - HALF.z, 0) / 10, 0, 1);
      ramp(lid.frequency, under ? 620 : 18000, t, under ? 0.16 : 0.35); ramp(lid2.frequency, under ? 900 : 18000, t, under ? 0.16 : 0.35); ramp(body.gain, under ? 3.5 : 0, t, 0.4);
      ramp(near.gain, 0.16 + 0.55 * close + 0.18 * line, t, tau); ramp(bright.frequency, 3000 + 3400 * clamp(close + line * 0.6, 0, 1), t, tau);
      ramp(tank.gain, under ? 0.95 : 0.2 + 0.3 * close, t, tau); ramp(air.gain, (under ? 1.5 : 0.55) * (1 - 0.25 * dark), t, tau);
      ramp(pan.pan, clamp(side * 0.75, -0.75, 0.75) * clamp(r / 4, 0.2, 1), t, tau); ramp(pan2.pan, clamp((-x * right[0] - z * right[2]) / 30, -0.4, 0.4), t, tau);
    },
  };
}

export function createSound() {
  let ctx = null, mix = null, score = null, on = false, sleep = 0, starting = null, hour = 13, place = null, written = 0, jobs = 0, lastListen = 0, spare = [], worker = null;
  const levels = { music: 1, water: 1 }, waiting = new Map();
  const make = (e, sr) => new Promise((ok) => { waiting.set(++jobs, ok); worker.postMessage({ id: jobs, e, sr }); });
  const start = async () => {
    ctx = new AudioContext({ latencyHint: 'playback' });
    worker = new Worker(new URL('./notes.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.out); waiting.delete(data.id); };
    mix = await createMix(ctx, make); score = createScore();
    for (const k in levels) mix.set(k, levels[k] ** 2, 0.01);
    if (place) mix.listen(place, mood(hour).dark, 0.01);
    setInterval(tick, 500);
  };
  // Notes are written eight seconds ahead: enough for the worker, short enough to follow the hour.
  function tick() {
    if (!on || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (levels.music > 0 || mood(hour).dark > 0.25) for (const e of score.write(now + 8, hour, now)) { if (levels.music > 0 || e.water) make(e, ctx.sampleRate).then((d) => mix.play(e, d, Math.max(e.t, ctx.currentTime + 0.05))); }
    // Keep one tone ready for falling food.
    if (now > written) { written = now + 20; const e = score.drop(now); make(e, ctx.sampleRate).then((d) => { spare = [e, d]; }); }
  }
  const fade = (up) => { const t = ctx.currentTime, g = mix.master.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); if (up) g.setTargetAtTime(1, t + 0.05, 1.6); else g.setTargetAtTime(0, t, 0.08); };
  const settle = async () => {
    clearTimeout(sleep);
    if (on && !document.hidden) {
      ctx ?? (starting = start()); // The context has to be born inside the gesture, or the browser keeps it silent.
      const r = ctx.resume(); await starting; await r; if (!on || document.hidden) { ctx.suspend(); return; } fade(true); tick();
    } else if (mix) { fade(false); sleep = setTimeout(() => ctx.suspend(), 600); }
  };
  document.addEventListener('visibilitychange', () => { if (ctx) settle(); });
  const api = {
    get on() { return on; }, get levels() { return levels; },
    /** False while the browser still waits for a gesture. */
    get awake() { return ctx?.state === 'running'; },
    set(v) { on = v; settle(); return on; },
    toggle() { return api.set(!on); },
    level(k, v) { levels[k] = v; mix?.set(k, v * v); },
    update(h, camera, now) {
      hour = h;
      if (now - lastListen < 120) return; lastListen = now;
      const m = camera.matrixWorld.elements; place = { pos: [m[12], m[13], m[14]], right: [m[0], m[1], m[2]] };
      if (mix && on) mix.listen(place, mood(hour).dark);
    },
    /** Food touches the water: a few small plips and one quiet tone. */
    food() {
      if (!mix || !on) return; mix.wet.port.postMessage({ plips: 3 });
      if (spare.length && levels.music > 0) { mix.play({ ...spare[0], pan: 0.1 }, spare[1], ctx.currentTime + 0.12); spare = []; written = ctx.currentTime + 2.5; }
    },
    /** The frog on the bank calls: three or four round pips, far off. */
    toad() {
      if (!mix || !on || ctx.state !== 'running') return; let t = ctx.currentTime + 0.6; const f = 1050 + Math.random() * 250;
      for (let i = 3 + Math.floor(Math.random() * 2); i--; t += 1.8 + Math.random() * 1.6) { const at = t, e = { kind: 'toad', f, v: 0.4, pan: -0.6, send: 1, water: true, seed: (Math.random() * 1e9) | 0 }; make(e, ctx.sampleRate).then((d) => mix.play(e, d, at)); }
    },
  };
  return api;
}
