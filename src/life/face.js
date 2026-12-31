// The face of a fish: breath, bites, yawns, and eyes that look about.
import { clamp } from './brain.js';
const TAU = Math.PI * 2, ease = (k, dt) => 1 - Math.exp(-k * dt);
/** A soft swell once per turn: opens quicker than it closes, rests in between. */
const swell = (p) => { const s = 0.5 + 0.5 * Math.sin(p + 0.35 * Math.sin(p)); return s * s * (1.5 - 0.5 * s); };

export function face(M, a, dt) {
  const sp = a.gait, sucks = a.species === 'oto';
  // Eyes: quick small jumps from one thing to the next, and they run ahead of a turn.
  if (M.t > a.et) { a.et = M.t + 0.4 + a.rand() ** 2 * 2.6; const w = a.rand() < 0.3 ? 0.15 : 1; a.etx = (a.rand() - 0.5) * 0.85 * w; a.ety = (a.rand() - 0.55) * 0.65 * w; }
  const turn = clamp((a.lookTo || 0) * 0.45 + a.yr * 0.08, -0.5, 0.5), lead = a.glance > 0 ? turn * 1.3 + a.etx : turn; let ety = a.ety;
  if (sp.blink) { if (!(a.blinkT > M.t - 30)) a.blinkT = M.t + a.rand() * sp.blink[1]; if (M.t > a.blinkT) { ety = -1.15; if (M.t > a.blinkT + 0.13) a.blinkT = M.t + (a.rand() < 0.15 ? 0.2 : sp.blink[0] + a.rand() * (sp.blink[1] - sp.blink[0])); } } // corydoras roll the eye down for a moment
  a.ex += (a.etx - lead - a.ex) * ease(24, dt); a.ey += (ety - a.pitch * 0.5 - a.ey) * ease(ety < -1 ? 45 : 24, dt);

  // Out of breath: builds up in a sprint and takes a quarter of a minute to go.
  const work = clamp(Math.max(a.speed - 1, 0) * 0.45 + (a.esc > 0 ? 1 : 0) + a.fear * 0.5, 0, 1); a.puff = (a.puff || 0) + (work - (a.puff || 0)) * ease(work > (a.puff || 0) ? 0.9 : 0.07, dt);
  const was = a.breath, slow = sucks ? 1 : 0.6 * Math.max(0.6, (0.33 / a.len) ** 0.35) * (a.resting ? 0.7 : 1) * (1 + 1.1 * a.puff); // large fish breathe slower than small ones
  a.breath += dt * a.breathRate * slow * (1 + 0.12 * Math.sin(M.t * 0.31 + a.seed * 40)) * TAU;
  if (Math.floor(a.breath / TAU) !== Math.floor(was / TAU)) a.deepT = (0.7 + 0.5 * a.rand()) * (a.rand() < 0.06 ? 0.25 : 1); // no two breaths alike, now and then it all but skips one
  a.deepB = (a.deepB ?? 0.8) + ((a.deepT ?? 0.8) - (a.deepB ?? 0.8)) * ease(3, dt);
  // Water goes in at the mouth and out at the gills: the cover follows the jaw by a third of a breath.
  const air = a.deepB * (0.75 + 0.5 * a.puff + 0.2 * a.seed), draw = swell(a.breath) * air, blow = swell(a.breath - 2.1) * air;

  if (a.bite >= 1) a.munch = Math.max(a.munch || 0, 0.8 + a.rand() * 1.6); a.bite = Math.max(0, a.bite - dt * 4.5);
  a.munch = Math.max(0, (a.munch || 0) - dt); const chew = Math.min(1, a.munch * 2) * swell(a.breath * 2.7 + a.seed * 9) * 0.55; // chews on it for a moment
  // Now and then a long yawn, mostly from one that hangs about: one or two in some minutes in the whole tank, hardly ever from a school fish.
  if (a.yawn > 0) a.yawn -= dt; else if (!sucks && a.len > 0.3 && a.speed < 0.7 && a.fear < 0.2 && a.rand() < dt / ((a.shoal ? 12000 : 2500) * (a.resting ? 0.6 : 1))) a.yawn = 1.5 + a.rand() * 0.8;
  const y = a.yawn > 0 ? Math.sin(Math.min(1, a.yawn / 1.6) * Math.PI) ** 2 : 0;
  a.wide = (a.wide || 0) + ((a.gape || 0) - (a.wide || 0)) * ease(a.gape ? 14 : 30, dt); const flare = a.flare || 0;
  a.mouth = Math.max(0.03 + 0.42 * draw, Math.sin(Math.min(1, a.bite) * Math.PI) * 1.15, chew, y * 1.5, a.wide * 1.7) + (a.chew ? 0.25 + 0.25 * Math.sin(a.breath * 2.3) : 0) + flare * 0.3;
  a.gill = 0.08 + 0.95 * blow + a.bite * 0.4 + y * 0.9 + flare * 0.9; if (y) a.spread = Math.max(a.spread, y * 0.95);
}
