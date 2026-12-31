// Soft plants are no wall. They give way (core/touch.js), so whoever feels like it swims through and pushes them aside; the others go round.
// a.dare: 0 goes round, 1 goes straight through. a.thick: how deep it is among the leaves, 0 to 1. Broad leaves, wood and stone stay in the way, see leaves.js.
import { clamp } from './brain.js';

// How often a kind is in the mood for it, for how long (seconds), and how much a stand of plants draws it in then.
const TASTE = { cory: [0.28, 12, 0.35], ram: [0.35, 12, 0.1], cardinal: [0.14, 10, 0.7], rummynose: [0.05, 8, 0.4] };
const PUSHES = { chase: 1, drive: 1, bolt: 1, border: 0.8, patrol: 0.6, scurry: 0.9 }; // who has somewhere to be does not go round the grass

/** Called with every thought, about once a second. */
export function mood(M, a) {
  const s = TASTE[a.species], here = a.thick = clamp((M.nav.leaf(a.x, a.y, a.z) - 0.1) / 0.5, 0, 1); if (!s) return;
  const night = M.day < 0.12, small = !!a.shoal; let want = PUSHES[a.state] || 0, draw = 0;
  if (M.t > (a.slipT ?? (a.slipT = M.t + a.rand() * 40))) { // now and then one slips in, looks about and comes out on the other side
    const shy = small && (night || a.fear > 0.4), yes = a.rand() < s[0] * (0.5 + a.bold) * (shy ? 5 : 1); a.slip = yes ? M.t + s[1] * (0.6 + a.rand()) * (shy ? 2 : 1) : 0; a.slipT = (yes ? a.slip : M.t) + 12 + a.rand() * 25;
  }
  if (M.t < (a.slip || 0)) { want = 1; draw = s[2] * (1 - here); }
  a.dare = small && a.shoal.mode === 'travel' ? want * 0.3 : want; a.draw = draw; // a school under way keeps to the edge
}
