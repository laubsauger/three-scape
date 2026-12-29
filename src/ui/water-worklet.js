// Water as it is in nature: trickling is thousands of small bubbles, each ringing at the pitch of its size for a few milliseconds.
// Outputs: 0 the seep (mono), 1 lone bubbles in the tank (mono), 2 air of the room (stereo). Nothing is sampled, nothing loops.
const N = 40;
class Water extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super();
    let s = (o?.seed ?? Math.random() * 2 ** 31) | 0;
    this.rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    // per bubble: x, y (rotating pair), cos, sin, amplitude, decay, output, frequency, rise per block
    this.b = Array.from({ length: N }, () => ({ x: 1, y: 0, c: 1, s: 0, a: 0, d: 0, o: 0, f: 0, up: 1, wait: 0 }));
    this.flow = 0.5; this.goal = 0.5; this.next = 0; this.lone = 2; this.train = 0; this.size = 500; this.air = [0, 0, 0, 0, 0, 0];
    this.port.onmessage = ({ data }) => { for (let i = 0; i < data.plips; i++) this.add(1, 520 + this.rand() * 900, 0.16 + 0.12 * this.rand(), 1, Math.floor((0.02 + i * 0.05 + this.rand() * 0.09) * sampleRate)); };
  }
  add(o, f, a, rise, wait = Math.floor(this.rand() * 128)) {
    const b = this.b.find((q) => q.a < 1e-5); if (!b) return;
    const r = 3 / f, d = 0.13 / r + 0.0072 * r ** -1.5; // bubble radius in metres, and its damping
    const w = (2 * Math.PI * f) / sampleRate;
    Object.assign(b, { x: 1, y: 0, c: Math.cos(w), s: Math.sin(w), a, d: Math.exp(-d / sampleRate), o, f, up: 1 + (rise * 0.09 * d * 128) / sampleRate, wait });
  }
  process(_, [seep, tank, air]) {
    const dt = 128 / sampleRate, R = this.rand, out = [seep[0], tank[0]];
    // The flow swells and thins over seconds, as a wet rock drips in runs.
    if ((this.next -= dt) < 0) { this.goal = 0.25 + R() * 0.75; this.next = 1.5 + R() * 6; }
    this.flow += (this.goal - this.flow) * dt * 0.7;
    if (R() < 46 * this.flow * dt) { const f = 420 * 2 ** (3.3 * (0.55 * R() + 0.45 * R())); this.add(0, f, (0.05 + 0.2 * R() ** 3) * (900 / (f + 500)), R() < 0.35 ? 1 : 0); }
    if ((this.lone -= dt) < 0) { // now and then a short string of bubbles, each a little smaller than the last
      if (this.train <= 0) { this.train = 1 + Math.floor(R() * R() * 7); this.size = 300 + R() * 420; }
      this.add(1, this.size * (0.94 + R() * 0.14), 0.1 + 0.16 * R(), 1); this.size *= 1.03;
      this.lone = --this.train > 0 ? 0.07 + R() * 0.16 : 2.5 + R() * R() * 16;
    }
    for (const b of this.b) {
      if (b.a < 1e-5) continue;
      const d = out[b.o]; let i = 0;
      if (b.wait >= 128) { b.wait -= 128; continue; }
      for (i = b.wait, b.wait = 0; i < 128; i++) { d[i] += b.y * b.a * 2.2; const t = b.x * b.c - b.y * b.s; b.y = b.x * b.s + b.y * b.c; b.x = t; b.a *= b.d; }
      if (b.up > 1 && b.f < 4200) { b.f *= b.up; const w = (2 * Math.PI * b.f) / sampleRate; b.c = Math.cos(w); b.s = Math.sin(w); }
    }
    const g = Math.exp((-2 * Math.PI * 240) / sampleRate), h = Math.exp((-2 * Math.PI * 70) / sampleRate), q = this.air;
    for (let c = 0; c < 2; c++) for (let i = 0, d = air[c]; i < 128; i++) { q[c] = q[c] * g + (R() * 2 - 1) * (1 - g); q[c + 2] = q[c + 2] * g + q[c] * (1 - g); q[c + 4] = q[c + 4] * h + q[c + 2] * (1 - h); d[i] = (q[c + 2] - q[c + 4]) * 0.16; }
    return true;
  }
}
registerProcessor('water', Water);

/** Looks 5 ms ahead and leans back before a peak arrives, so nothing ever clips. Below the ceiling it does nothing at all. */
class Limiter extends AudioWorkletProcessor {
  constructor() { super(); this.n = Math.ceil(0.005 * sampleRate); this.buf = [new Float32Array(this.n), new Float32Array(this.n)]; this.i = 0; this.g = 1; this.hold = 0; this.want = 1; }
  process([inp], [out]) {
    const n = this.n, ceil = 0.7, fall = 1 - Math.exp(-5 / n), rise = 1 - Math.exp(-1 / (0.4 * sampleRate));
    if (!inp.length) return true;
    const l = inp[0], r = inp[1] ?? l;
    for (let i = 0; i < l.length; i++) {
      const p = Math.max(Math.abs(l[i]), Math.abs(r[i])), w = p > ceil ? ceil / p : 1;
      if (w <= this.want) { this.want = w; this.hold = n * 2; } else if (this.hold-- < 0) this.want = 1;
      this.g += (this.want - this.g) * (this.want < this.g ? fall : rise);
      const k = this.i; out[0][i] = Math.max(-0.75, Math.min(0.75, this.buf[0][k] * this.g)); out[1][i] = Math.max(-0.75, Math.min(0.75, this.buf[1][k] * this.g));
      this.buf[0][k] = l[i]; this.buf[1][k] = r[i]; this.i = (k + 1) % n;
    }
    return true;
  }
}
registerProcessor('limiter', Limiter);
