// The instruments. Every note is worked out from its partials, once, and never used again. Runs in a worker so the picture never waits.
const TAU = Math.PI * 2;
export const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** One ringing mode: a sine that dies in two stages, as a real string or bowl does once its energy has spread. */
function mode(out, sr, f, a, tau, pan, phase, after = 0.25) {
  if (f > sr * 0.42 || a < 1e-5) return;
  const w = (TAU * f) / sr, c = Math.cos(w), s = Math.sin(w), d1 = Math.exp(-1 / (tau * 0.4 * sr)), d2 = Math.exp(-1 / (tau * 1.5 * sr));
  const l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4), n = out[0].length, L = out[0], R = out[1];
  let x = Math.cos(phase), y = Math.sin(phase), e1 = a * (1 - after), e2 = a * after;
  for (let i = 0; i < n; i++) {
    const v = y * (e1 + e2); L[i] += v * l; R[i] += v * r;
    const t = x * c - y * s; y = x * s + y * c; x = t; e1 *= d1; e2 *= d2;
    if (e1 + e2 < 2e-6) break;
  }
}
const buffer = (sec, sr) => [new Float32Array(Math.ceil(sec * sr)), new Float32Array(Math.ceil(sec * sr))];
/** Smooth start and end for a struck note: nothing may begin or stop on a step. */
function shape(out, sr, attack, release) {
  const a = Math.ceil(attack * sr), r = Math.ceil(release * sr), n = out[0].length;
  for (const d of out) {
    for (let i = 0; i < a; i++) d[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
    for (let i = 0; i < r; i++) d[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / r);
  }
  return out;
}

const KINDS = {
  // Upright piano with a strip of felt before the hammers: hardly any upper partials, a soft knock, two strings a hair apart.
  felt({ f, v = 0.5 }, sr, rand) {
    const tau = Math.min(4.6, Math.max(0.9, 2.9 * (220 / f) ** 0.5)), out = buffer(Math.min(13, tau * 4.2), sr), B = 0.00022 * (f / 220) ** 0.8, soft = 420 + 900 * v;
    for (let n = 1; n < 26; n++) {
      const fn = n * f * Math.sqrt(1 + B * n * n); if (fn > 5200) break;
      const a = Math.abs(Math.sin((n * Math.PI) / 8.4)) * n ** -0.55 * Math.exp(-fn / soft) * 2.3, t = tau / (1 + (n - 1) * 0.24 + (fn / 2400) ** 2), cents = 0.00018 + 0.0002 * rand();
      const w = 0.12 + 0.03 * n;
      mode(out, sr, fn * (1 - cents), a * 0.55, t, -w, rand() * 0.6); mode(out, sr, fn * (1 + cents), a * 0.45, t * 1.1, w, rand() * 0.6);
    }
    const k = Math.exp((-TAU * 150) / sr); let p = 0, q = 0;
    for (let i = 0, n = Math.floor(0.12 * sr); i < n; i++) { p = p * k + (rand() * 2 - 1) * (1 - k); q = q * k + p * (1 - k); const x = q * 0.9 * v * Math.exp(-i / (0.022 * sr)); out[0][i] += x; out[1][i] += x; }
    return shape(out, sr, 0.007 + 0.011 * (1 - v), 0.7);
  },
  // Rubbed glass, tuned like a good vibraphone bar so its overtones are octaves. Two modes per partial make it breathe.
  glass({ f, v = 0.5 }, sr, rand) {
    const tau = Math.min(3.6, 2.7 * (520 / f) ** 0.4), out = buffer(tau * 4, sr);
    for (const [r, a, t] of [[1, 0.62, 1], [2.002, 0.1 * v, 0.5], [4.01, 0.055 * v, 0.22], [6.71, 0.012 * v, 0.08]]) {
      const beat = 0.12 + rand() * 0.22; // in Hz, slower than a breath
      mode(out, sr, f * r - beat, a, tau * t, -0.35, rand(), 0.4); mode(out, sr, f * r + beat, a * 0.7, tau * t, 0.35, rand(), 0.4);
    }
    return shape(out, sr, 0.022 + 0.03 * (1 - v), 0.9);
  },
  // A bronze bowl, low and far off. Struck with wool, so the bright modes barely wake.
  bowl({ f, v = 0.5 }, sr, rand) {
    const out = buffer(17, sr);
    for (const [r, a, t] of [[1, 0.7, 5], [2.0, 0.16, 3.4], [2.99, 0.09, 2.2], [5.18, 0.012, 0.7]]) { const b = 0.16 + rand() * 0.2; mode(out, sr, f * r - b, a * v, t, -0.25, rand(), 0.5); mode(out, sr, f * r + b, a * v * 0.8, t, 0.25, rand(), 0.5); }
    return shape(out, sr, 0.06, 2.5);
  },
  // Two players on gut strings, bows barely moving. Every partial swells on its own, so the colour never stands still.
  bowed({ f, v = 0.5, len = 18 }, sr, rand) {
    const out = buffer(len, sr), n = out[0].length, step = 64, up = len * (0.32 + 0.1 * rand()), down = len * 0.44, count = Math.min(11, Math.max(2, Math.floor(1900 / f)));
    for (let side = 0; side < 2; side++) {
      const d = out[side], o = out[1 - side], drift = rand() * 6.28, rate = 0.07 + rand() * 0.05, vib = 4.3 + rand() * 0.5, off = (side ? 1 : -1) * 0.0011;
      for (let k = 1; k <= count; k++) {
        const base = k ** -1.15 * Math.exp((-k * f) / 760) * v * 0.7, p1 = rand() * 6.28, p2 = rand() * 6.28, r1 = 0.05 + rand() * 0.08, r2 = 0.13 + rand() * 0.12, late = Math.min(0.4, k * 0.03);
        let ph = rand() * 6.28, amp = 0;
        for (let i = 0; i < n; i += step) {
          const t = i / sr, u = Math.min(1, Math.max(0, (t - late * up) / (up * (1 - late)))), w = Math.min(1, (len - t) / down), env = Math.sin(u * Math.PI / 2) ** 2 * Math.sin(w * Math.PI / 2) ** 2;
          const cents = 1 + off + 0.0011 * Math.sin(TAU * rate * t + drift) + 0.0012 * u * Math.sin(TAU * vib * t + drift);
          const goal = base * env * (1 + 0.3 * Math.sin(TAU * r1 * t + p1) + 0.18 * Math.sin(TAU * r2 * t + p2)), w0 = (TAU * k * f * cents) / sr, c = Math.cos(w0), s = Math.sin(w0), da = (goal - amp) / step;
          let x = Math.cos(ph), y = Math.sin(ph); const m = Math.min(step, n - i);
          for (let j = 0; j < m; j++) { amp += da; const z = y * amp; d[i + j] += z; o[i + j] += z * 0.35; const q = x * c - y * s; y = x * s + y * c; x = q; }
          ph = (ph + w0 * step) % TAU;
        }
      }
      // the hair of the bow: a trace of air around the tone
      const g = Math.exp((-TAU * 900) / sr), h = Math.exp((-TAU * 220) / sr); let a = 0, b = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, e = Math.sin(Math.min(1, t / up) * Math.PI / 2) ** 2 * Math.sin(Math.min(1, (len - t) / down) * Math.PI / 2) ** 2; a = a * g + (rand() * 2 - 1) * (1 - g); b = b * h + a * (1 - h); d[i] += (a - b) * 0.016 * v * e; }
    }
    return shape(out, sr, 0.05, 0.2);
  },
  // A midwife toad: one round, flute-like pip.
  toad({ f, v = 0.5 }, sr, rand) {
    const out = buffer(0.26, sr), n = out[0].length; let ph = 0; const bend = 0.985 + rand() * 0.01;
    for (let i = 0; i < n; i++) { const t = i / n, e = Math.sin(Math.PI * Math.min(1, t * 1.02) ** 0.6) ** 2; ph += (TAU * f * (bend + (1 - bend) * Math.min(1, t * 5))) / sr; const x = (Math.sin(ph) + 0.04 * Math.sin(2 * ph)) * e * v; out[0][i] = x; out[1][i] = x; }
    return shape(out, sr, 0.02, 0.05);
  },
  // A tree cricket: a warm, slow trill rather than a scratch.
  cricket({ f, v = 0.5, len = 3 }, sr, rand) {
    const out = buffer(len, sr), n = out[0].length; let ph = 0, pulse = 0; const rate = 21 + rand() * 4;
    for (let i = 0; i < n; i++) { const t = i / n; ph += (TAU * f * (1 + 0.002 * Math.sin(pulse * 0.13))) / sr; pulse += (TAU * rate) / sr; const x = Math.sin(ph) * (0.5 - 0.5 * Math.cos(pulse)) ** 2 * Math.sin(Math.PI * t) * v; out[0][i] = x; out[1][i] = x; }
    return out;
  },
  // The room everything rings in: a long hall whose highs fall away early. Unit energy, so the send level is the wet level.
  hall({ len = 5.2 }, sr, rand) {
    const out = buffer(len, sr), n = out[0].length, pre = Math.floor(0.028 * sr);
    for (const d of out) {
      let a = 0, b = 0, sum = 0, mean = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr, k = Math.exp((-TAU * (420 + 5200 * Math.exp(-t * 1.15))) / sr);
        a = a * k + (rand() * 2 - 1) * (1 - k); b = b * k + a * (1 - k);
        const hi = 1 / Math.sqrt((1 - k) / (1 + k)); // keep the level even while the filter closes
        d[i] = b * hi * (1 - Math.exp(-t / 0.045)) * (0.55 * Math.exp(-t * 6.9 / 2.6) + 0.45 * Math.exp(-t * 6.9 / 6.2)) * Math.min(1, (len - 0.03 - t) / 1.2);
        mean += d[i];
      }
      mean /= n - pre; for (let i = pre; i < n; i++) { d[i] -= mean * Math.min(1, (n - i) / sr) * Math.min(1, (i - pre) / 2000); sum += d[i] * d[i]; }
      const g = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= g;
    }
    return out;
  },
};
export function synth(e, sr) {
  const out = KINDS[e.kind](e, sr, rng(e.seed | 0));
  if (e.kind === 'hall') return out;
  // A touch of 0.5 peaks at 0.5 on every instrument and every key; only the deepest keys are held back a little.
  let p = 0; for (const d of out) for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
  const g = ((e.v ?? 0.5) * Math.min(1, (e.f / 150) ** 0.35)) / Math.max(p, 1e-6); for (const d of out) for (let i = 0; i < d.length; i++) d[i] *= g;
  return out;
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  onmessage = ({ data: { id, e, sr } }) => { const out = synth(e, sr); postMessage({ id, out }, out.map((d) => d.buffer)); };
}
