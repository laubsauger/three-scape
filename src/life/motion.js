// How each kind moves, in body lengths and seconds, so that another tank with other fish only needs another entry.
//   drive     'burst' swims in bouts of tail strokes with glides between them, 'row' paddles with the pectorals and adds the tail when in a hurry
//   tau       a glide loses speed with this time constant          stride   body lengths won with one full tail beat
//   hz        slowest and fastest tail beat                        amp      size of a gentle and of a hard stroke
//   glide     tail swing left while gliding or paddling             wag      sitting or digging, the tail still works: size, beats/s, seconds between bouts
//   strokes   half beats in a bout, fewest and most                again    the next bout starts when the speed has sunk to this share of the wish
//   over      the bout ends at this multiple of the wish           steady   above this wish the tail never stops
//   turn      fastest calm turn, rad/s       gain, quick  how hard it steers and how fast the turn builds up: low quick against gain overshoots
//   coastTurn share of the steering left while gliding
//   snap      a turn wider than `at` is done as a C-bend and a kick: rad/s, seconds
//   lag       seconds by which each half of the body follows the one in front of it, at one length a second
//   tail      spring of the tail end: rad/s, damping                 flex     widest bend of each half, rad
//   pitch, pitchHz, pitchDamp, roll, rollHz, rollDamp   the body tips only as far as it climbs, on soft springs
//   scull     fastest shift without swimming         hold  size of the drift back and forth on the spot, length/s
//   fins      spring of the loose fin edges: rad/s, damping
//   pecHz, scullFin    beat of the pectorals and how much they work when it hangs still       drift  how far the water carries it
//   look      eyes lead the body by this, s           pause    seconds between hesitations, shortest and longest
//   wander    small corrections of the course, rad    blink    seconds between blinks, 0 for none
//   arc       tightest circle on its way, body lengths          spin   what it can turn without swimming, rad/s: under way, on the spot, rowed with the pectorals   slip  how well it shifts sideways while it hangs
//   idle      hanging on the spot the tail still sculls: size, beats/s         curl   how far the back of the body bends slowly by itself, rad
/** The wave that runs down the body, s 0 at the snout to 1 at the tail tip, sideways in body lengths at amplitude 1. A measured curve (saithe), and from `from` on
 *  the soft rear: it swings wider and the wave gets shorter there, so the tail follows in an S instead of as a stiff paddle. fishpose.js draws it, collide.js feels it. */
export const WAVE = { from: 0.45, whip: 0.2, swirl: 0.6 };
export const waveSize = (s) => { const u = Math.max(0, s - WAVE.from); return (s * s * 0.1625 - s * 0.0825 + 0.02 + u * u * WAVE.whip) * 1.25; };
export const waveAt = (s) => { const u = Math.max(0, s - WAVE.from); return s + u * u * WAVE.swirl; };
const base = {
  drive: 'burst', tau: 0.75, stride: 0.62, hz: [4.6, 13], amp: [0.56, 1.15], glide: 0.08, wag: [0, 1, 9], strokes: [1.5, 4], again: [0.52, 1], over: [1.08, 1.6], steady: 2.4,
  turn: 2.8, gain: 4.2, quick: 7, coastTurn: 0.3, snap: { at: 1.15, rate: 8, time: 0.13 }, lag: 0.09, tail: [14, 0.3], idle: [0.22, 1.4], curl: 0.12, arc: 0.42, spin: [0.32, 1.25], slip: 0.35, flex: 1.25,
  pitch: 0.4, pitchHz: 6.5, pitchDamp: 0.5, roll: 0.1, rollHz: 8, rollDamp: 0.35, scull: 0.4, hold: 0.06, fins: [13, 0.28],
  pecHz: 3.2, scullFin: 0.7, drift: 1, look: 0.1, pause: [5, 18], wander: 0.05, blink: 0,
};
export const MOTION = {
  cardinal: { ...base, pecHz: 3.4, scullFin: 0.8 },
  rummynose: { ...base, tau: 0.8, turn: 2.5, pecHz: 3.2, scullFin: 0.6, strokes: [1.5, 3.5], over: [1.08, 1.5], wander: 0.035, pause: [9, 30] },
  ram: { ...base, drive: 'row', tau: 0.6, stride: 0.6, hz: [2.4, 7], strokes: [2, 4], over: [1.1, 1.4], again: [0.55, 0.85], steady: 3, rowUp: 0.95, amp: [0.8, 1.25], glide: 0.32, idle: [0.42, 0.85], curl: 0.28, arc: 0.4, spin: [0.32, 1.05], turn: 1.7, gain: 3.4, quick: 5.2, coastTurn: 0.75,
    snap: { at: 1.7, rate: 6, time: 0.19 }, lag: 0.13, tail: [8.5, 0.37], pitch: 0.32, pitchHz: 4.6, pitchDamp: 0.52, roll: 0.07, rollHz: 5, hold: 0.075, fins: [5.2, 0.2], pecHz: 1.7, scullFin: 1, drift: 0.5, look: 0.2, pause: [3, 11], wander: 0.06, flow: 1 },
  cory: { ...base, even: { hz: [1.3, 1.15], amp: [0.27, 0.15], pull: 2, pace: [0.6, 1.25], every: [0.5, 2.8] }, tau: 0.42, hz: [3.6, 8], amp: [0.95, 1.6], glide: 0.14, wag: [0.42, 2.6, 5], strokes: [2, 4.5], again: [0.1, 0.8], over: [1.35, 2], turn: 3.4, gain: 4.2, quick: 7, coastTurn: 0.6, snap: { at: 9, rate: 9, time: 0.12 }, lag: 0.1, tail: [12, 0.34], idle: [0.14, 1.1], curl: 0.2, pitch: 0.8, roll: 0.06, hold: 0, pecHz: 1.6, scullFin: 0.25, drift: 0, pause: [2, 9], blink: [3, 14] },
  oto: { ...base, tau: 0.5, turn: 3, pitch: 0.7, pecHz: 1.5, scullFin: 0.2, drift: 0, hold: 0 },
  hatchet: { ...base, tau: 0.4, strokes: [1, 3], hz: [5, 12], again: [0.35, 0.9], over: [1.2, 1.6], turn: 2.6, coastTurn: 0.6, snap: { at: 2, rate: 9, time: 0.1 }, pitch: 0.3, pecHz: 6.2, scullFin: 0.8, spin: [0.5, 1.9], slip: 0.9, drift: 0.8, scull: 0.6 },
};
/** Everyone is a little different: slower or quicker beat, longer glide, wider stroke. Fixed for life. */
export function own(a) {
  const h = (k) => { const s = Math.sin(a.seed * 917.3 + k * 78.233) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return { beat: 1 + 0.12 * h(1), amp: 1 + 0.15 * h(2), tau: 1 + 0.2 * h(3), turn: 1 + 0.15 * h(4), pace: 1 + 0.25 * h(5), hold: 1 + 0.35 * h(6), t0: h(7) * 500, t1: h(8) * 500 };
}
