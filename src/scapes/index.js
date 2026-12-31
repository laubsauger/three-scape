// The tanks. Each one is a layout with its own light and animals; only the chosen one is loaded.
// `ready`: offered to everybody. The others open by address only (?tank=tea) until they are finished.
export const TANKS = {
  bank: { name: 'The Bank That Let Go', mood: 'lush, awake', ready: true, load: () => import('../scene/layout.js') },
  tea: { name: 'Black Tea', mood: 'golden, still', ready: true, load: () => import('./tea.js') },
  forest: { name: 'The Standing Wood', mood: 'deep, sheltered', ready: true, load: () => import('./forest.js') },
  stones: { name: 'Wind Over Grass', mood: 'open, light', ready: true, load: () => import('./stones.js') },
  blue: { name: 'The Blue Shore', mood: 'wide, cool', ready: true, load: () => import('./blue.js') },
  tide: { name: 'Low Tide', mood: 'warm, drowsy', ready: true, load: () => import('./tide.js') },
  far: { name: 'Far From Here', mood: 'strange, tender', ready: true, load: () => import('./far.js') },
};
const query = new URLSearchParams(globalThis.location?.search ?? ''), asked = query.get('tank') ?? globalThis.document?.documentElement.dataset.tank; // each tank also has a page of its own, /tea/, see vite.config.js
let last; try { last = localStorage.dioTank; } catch { /* storage is off */ }
const has = (id) => id != null && Object.hasOwn(TANKS, id);
/** The tank in the address wins, then the last one chosen here, then the first.
 *  An address that asks for a stage of the brood without naming a tank means the first one: not every pair has a cave. */
export const TANK = has(asked) ? asked : !query.has('brood') && has(last) && TANKS[last].ready ? last : 'bank';
export const SCAPE = (await TANKS[TANK].load()).default;
