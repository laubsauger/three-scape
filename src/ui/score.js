// The composer. It thinks in breaths: a short line of notes, then a long rest, over bowed tones that change one voice at a time.
// Nothing is stored or repeated; what stays is a key for some minutes, a chord for a minute or two, and a memory of the last line.
import { rng } from './notes.js';

const JUST = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8]; // pure intervals above the root: long tones do not beat
// Steps with their weight in a melody, and the chords (first tone lies at the bottom) that suit the colour.
const MODES = {
  lydian: { steps: { 0: 1, 2: 1, 4: 1, 6: 0.22, 7: 1.1, 9: 0.9, 11: 0.4 }, chords: [[0, 7, 2, 4], [0, 7, 9, 4], [2, 9, 6, 0], [4, 7, 11, 2], [9, 4, 0, 7], [7, 2, 9, 11]] },
  open: { steps: { 0: 1, 2: 1.1, 4: 0.7, 7: 1.2, 9: 1 }, chords: [[0, 7, 2, 9], [5, 0, 9, 7], [7, 2, 9, 0], [9, 4, 7, 0], [2, 9, 7, 0]] },
  dorian: { steps: { 0: 1, 2: 0.9, 3: 0.9, 5: 0.8, 7: 1.1, 9: 0.35, 10: 0.8 }, chords: [[0, 7, 3, 10], [5, 0, 9, 7], [3, 10, 7, 2], [10, 5, 2, 9], [0, 7, 2, 5]] },
  dusk: { steps: { 0: 1, 3: 0.9, 5: 0.9, 7: 1, 10: 0.9, 2: 0.3 }, chords: [[0, 7, 2, 10], [8, 3, 0, 7], [10, 5, 2, 0], [5, 0, 7, 3], [3, 10, 7, 5]] },
};
// hour, rest between breaths (s), step between notes (s), lowest and highest note, touch, share of glass, bowed level, chance of a bass note, modes
const DAY = [
  [0, 46, 3.6, 48, 69, 0.26, 0.3, 0.85, 0.5, { dusk: 1, dorian: 0.4 }],
  [4.5, 42, 3.4, 50, 72, 0.28, 0.45, 0.8, 0.35, { dusk: 0.6, open: 0.6 }],
  [7.5, 17, 2.3, 57, 82, 0.42, 0.42, 0.62, 0.35, { lydian: 1, open: 0.5 }],
  [12.5, 21, 2.0, 55, 81, 0.46, 0.26, 0.5, 0.45, { open: 1, lydian: 0.6 }],
  [16.5, 20, 2.3, 53, 79, 0.42, 0.22, 0.62, 0.55, { open: 1, dorian: 0.3 }],
  [19, 22, 2.6, 50, 76, 0.38, 0.2, 0.8, 0.6, { dorian: 1, open: 0.4 }],
  [21.8, 36, 3.2, 48, 72, 0.3, 0.3, 0.88, 0.5, { dusk: 1, dorian: 0.6 }],
  [24, 46, 3.6, 48, 69, 0.26, 0.3, 0.85, 0.5, { dusk: 1, dorian: 0.4 }],
];
export function mood(h) {
  let i = 0; while (h >= DAY[i + 1][0] && i < DAY.length - 2) i++;
  const a = DAY[i], b = DAY[i + 1], u = (h - a[0]) / (b[0] - a[0]), m = (k) => a[k] + (b[k] - a[k]) * u, modes = {};
  for (const [r, w] of [[a, 1 - u], [b, u]]) for (const k in r[9]) modes[k] = (modes[k] ?? 0) + r[9][k] * w;
  return { rest: m(1), step: m(2), lo: m(3), hi: m(4), touch: m(5), glass: m(6), bow: m(7), bass: m(8), modes, dark: Math.min(1, Math.max(0, (Math.abs(h - 12.8) - 7.6) / 1.8)) };
}

export function createScore(seed = (Math.random() * 2 ** 31) | 0) {
  const R = rng(seed), pick = (list, weight) => { let s = 0; const w = list.map((x) => (s += Math.max(0, weight(x)))); const r = R() * s; return list[Math.max(0, w.findIndex((x) => r < x))]; };
  const near = (x, s) => Math.exp(-(x * x) / (2 * s * s));
  let root = 48 + Math.floor(R() * 12), mode = 'open', chord = [0, 7, 2, 9], keyUntil = 0, chordUntil = 0, line = 0, bow = 0, wild = 0, last = 67, shape = [], voices = [], started = false;
  let ringing = []; // what is still in the air: { m, until }
  const pc = (m) => (((m - root) % 12) + 12) % 12;
  const freq = (m) => { const d = m - root, o = Math.floor(d / 12); return 440 * 2 ** ((root - 69) / 12 + o) * JUST[d - o * 12]; };
  // How well a note sits with everything that still rings. Seconds and sevenths close by are what tires the ear.
  const sits = (m, t) => { let s = 1; for (const r of ringing) { if (r.until < t) continue; const d = Math.abs(m - r.m), k = d % 12; if (d === 1 || d === 13) s *= 0.01; else if (d === 2) s *= 0.55; else if (k === 11 || k === 1) s *= 0.3; else if (k === 6) s *= 0.2; else if (d === 0) s *= 0.5; } return s; };
  const ring = (m, t, dur) => { ringing = ringing.filter((r) => r.until > t - 30); ringing.push({ m, until: t + dur }); };

  function newKey(t, q) {
    const old = new Set(Object.keys(MODES[mode].steps).map((s) => (root + +s) % 12)), options = [];
    for (const k in q.modes) for (let d = -5; d <= 6; d++) { const r = 46 + ((root + d - 46 + 24) % 12), shared = Object.keys(MODES[k].steps).filter((s) => old.has((r + +s) % 12)).length / Object.keys(MODES[k].steps).length; options.push({ k, r, w: q.modes[k] * shared ** 5 * (d === 0 ? 0.35 : 1) }); }
    const n = pick(options, (o) => o.w); root = n.r; mode = n.k; chord = pick(MODES[mode].chords, (c) => (c[0] === 0 ? 3 : 1)); chordUntil = t + 60 + R() * 50; keyUntil = t + 300 + R() * 330;
  }
  function newChord(t) {
    chord = pick(MODES[mode].chords, (c) => { const k = c.filter((x) => chord.includes(x)).length; return k === 4 ? 0 : [0, 0.1, 1, 0.8][k]; });
    chordUntil = t + 50 + R() * 70;
  }
  const tones = (lo, hi, set) => { const out = []; for (let m = Math.ceil(lo); m <= hi; m++) if (set.includes(pc(m))) out.push(m); return out; };
  const seedOf = () => (R() * 2 ** 31) | 0;

  /** Low bowed tones: two voices, each moving to the closest tone of the chord of the moment. */
  function bowed(t, q, out) {
    const len = 17 + R() * 8, v = q.bow * (0.8 + 0.3 * R()), dark = q.dark;
    const low = pick(tones(36 + 3 * (1 - dark), 50, chord.slice(0, 2)), (m) => near(m - (voices[0] ?? 43), 5) * sits(m, t) * (pc(m) === chord[0] ? 2 : 1));
    out.push({ t, kind: 'bowed', f: freq(low), v: v * 0.62, len, pan: -0.25, send: 0.55, seed: seedOf() }); ring(low, t, len);
    const c = tones(low + 7, 66 - 5 * dark, chord).filter((m) => m - low < 24);
    if (c.length && R() < 0.8) { const m = pick(c, (x) => near(x - (voices[1] ?? 57), 4) * sits(x, t + 4) + 1e-6), at = t + 2.5 + R() * 4; out.push({ t: at, kind: 'bowed', f: freq(m), v: v * 0.42, len: len - 1, pan: 0.3, send: 0.7, seed: seedOf() }); ring(m, at, len); voices[1] = m; }
    voices[0] = low;
    return len;
  }
  /** One breath: a few notes that rise and settle, and end on a tone of the chord. Sometimes it answers the breath before. */
  function breath(t, q, out) {
    const echo = shape.length > 2 && R() < 0.3, n = echo ? shape.length : 2 + Math.floor(R() * (q.dark > 0.5 ? 2.4 : 4.6)), glass = R() < q.glass, steps = MODES[mode].steps, all = tones(q.lo, q.hi, Object.keys(steps).map(Number));
    const arch = R() < 0.6 ? 1 : -1, mid = (q.lo + q.hi) / 2, from = last + (mid - last) * 0.5; let prev = null, now = t; const moves = [];
    if (R() < q.bass) { const m = pick(tones(36, 52, chord.slice(0, 2)), (x) => sits(x, t) * (pc(x) === chord[0] ? 3 : 1) + 1e-6); out.push({ t: Math.max(0, t - 0.03), kind: 'felt', f: freq(m), v: q.touch * 0.85, pan: -0.15, send: 0.3, seed: seedOf() }); ring(m, t, 7); if (R() < 0.6) now += q.step * (0.5 + R() * 0.5); }
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 1, aim = echo && i && prev != null ? prev + shape[i] : from + arch * Math.sin(u * Math.PI) * 6, end = i === n - 1;
      const m = pick(all, (x) => near(x - aim, echo ? 1.6 : 4) * (prev == null ? 1 : near(x - prev, 4.5) * (x === prev ? 0.06 : 1)) * sits(x, now) * (chord.includes(pc(x)) ? (end ? 5 : 1.8) : end ? 0.15 : 1) * steps[pc(x)] + 1e-9);
      const v = q.touch * (0.72 + 0.4 * Math.sin(u * Math.PI)) * (0.88 + 0.24 * R());
      out.push({ t: now + R() * 0.03, kind: glass ? 'glass' : 'felt', f: freq(m), v, pan: Math.max(-0.5, Math.min(0.5, (m - 66) / 34)), send: glass ? 0.75 : 0.42, seed: seedOf() });
      ring(m, now, glass ? 6 : 4.5); moves.push(prev == null ? 0 : m - prev);
      // Now and then a second tone below, rolled rather than struck together.
      if ((end || R() < 0.12) && R() < 0.5) { const c = tones(m - 16, m - 3, chord); if (c.length) { const x = pick(c, (y) => near(m - y - 8, 4) * sits(y, now) + 1e-9), at = now + 0.05 + R() * 0.09; out.push({ t: at, kind: glass ? 'glass' : 'felt', f: freq(x), v: v * 0.62, pan: -0.1, send: 0.5, seed: seedOf() }); ring(x, at, 5); } }
      prev = m; now += q.step * (0.62 + R() * R() * 1.3) * (i >= n - 2 ? 1.35 : 1);
    }
    last = prev; if (!echo) shape = moves;
    return now;
  }
  /** Night on the bank: toads that answer each other, or one cricket. A minute of it, then many minutes of nothing. */
  function chorus(t, q, out) {
    const toads = R() < 0.6, v = 0.5 + 0.5 * q.dark;
    if (toads) {
      const base = [0, 7, 2].map((s) => { let f = freq(root + s); while (f < 1050) f *= 2; return f; });
      base.forEach((f, i) => { let at = t + i * 5 + R() * 6; const end = t + 35 + R() * 45, pace = 3.1 + R() * 3.5, pan = [-0.75, 0.65, -0.3][i]; while (at < end) { out.push({ t: at, kind: 'toad', f, v: v * (0.5 + 0.3 * R()) * [1, 0.7, 0.45][i], pan, send: 1, water: true, seed: seedOf() }); at += pace * (0.8 + 0.5 * R()) + (R() < 0.12 ? 9 : 0); } });
    } else { let at = t; const f = 2350 + R() * 300, k = 3 + Math.floor(R() * 5); for (let i = 0; i < k; i++) { const len = 2.4 + R() * 3; out.push({ t: at, kind: 'cricket', f, v: v * 0.22, len, pan: 0.7, send: 1, water: true, seed: seedOf() }); at += len + 2 + R() * 8; } }
  }

  return {
    get root() { return root; }, get mode() { return mode; },
    /** All notes that begin before `until`, in seconds. Call with a growing time. */
    write(until, hour, now = 0) {
      const out = [], q = mood(hour);
      if (!started) { started = true; line = now + 2.2; bow = now + 0.8; wild = now + 60 + R() * 160; newKey(now, q); }
      // After a sleep of the page there is nothing to catch up with.
      if (line < now - 5) line = now + 2; if (bow < now - 5) bow = now + 1; if (wild < now - 5) wild = now + 60;
      while (Math.min(line, bow) < until) {
        if (bow <= line) {
          const len = bowed(bow, q, out); bow += len * (0.72 + 0.3 * R()) + (R() < 0.3 ? 8 + R() * 14 : 0);
        } else {
          if (line > keyUntil) { // let the old key fade before the new one speaks, and mark the turn with a bowl
            newKey(line, q); ringing = []; line = Math.max(line, bow) + 9; bow = line + 1;
            out.push({ t: line, kind: 'bowl', f: freq(root) / (root > 52 ? 2 : 1), v: 0.42, pan: 0.1, send: 0.6, seed: seedOf() }); line += 5 + R() * 4; continue;
          }
          if (line > chordUntil) newChord(line);
          line = breath(line, q, out) + q.rest * (0.45 + 0.5 * R() + 1.1 * R() ** 5);
        }
      }
      while (wild < until) { if (q.dark > 0.25) chorus(wild, q, out); wild += 170 + R() * 420; }
      return out.sort((a, b) => a.t - b.t);
    },
    /** A tone that fits what is sounding, for the moment food touches the water. */
    drop(t) { const m = pick(tones(69, 86, chord), (x) => sits(x, t) * near(x - 77, 5) + 1e-9); return { kind: 'glass', f: freq(m), v: 0.3, send: 0.9, seed: seedOf(), m }; },
  };
}
