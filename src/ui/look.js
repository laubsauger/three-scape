import { readView } from './share.js';
// What a visitor has chosen, kept from visit to visit. The opening needs the sound of it long before the interface is there.
export const DEFAULTS = { sound: true, heard: false, volume: 0.64, water: 0, warmth: 0, level: 1, table: true, fixture: true, dof: false, smooth: false, stats: false, names: false, mood: null };
/** The light moods: an hour out of the day each. The plant light also changes the lamps. index.html knows these hours too, for the first picture. */
export const MOODS = { evening: 18.6, day: 13, plant: 13, moon: 23.5 };
// Storage may be closed (private windows); then choices last for this visit.
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } };
export const store = (where, k, v) => { try { window[where].setItem(k, v); } catch { /* see above */ } }, recall = (where, k) => { try { return window[where].getItem(k); } catch { return null; } };

const saved = load('dioLook');
delete saved.music; if (!('heard' in saved)) delete saved.water; if (!saved.heard) delete saved.sound; // written by earlier versions: nobody chose that
const own = { ...DEFAULTS, ...saved };
/** What the address asks for. It holds for this visit only: the visitor's own choices stay as they are, until a hand changes something here. */
export const shared = readView(location.search, DEFAULTS), lent = { ...shared.set };
export const look = { ...own, ...lent }, keep = () => {
  for (const k in lent) if (look[k] !== lent[k]) delete lent[k];
  const mine = { ...look }; for (const k in lent) mine[k] = own[k];
  store('localStorage', 'dioLook', JSON.stringify(mine));
};
/** From here on these are the visitor's own, also where they equal what the address said. */
export const adopt = (...keys) => { for (const k of keys.length ? keys : Object.keys(lent)) delete lent[k]; };

/** Browsers allow sound only after a touch or a key. These events count, and are meant. */
export const TOUCHES = ['pointerdown', 'pointerup', 'keydown'];
export const deliberate = (e) => e.isTrusted && !e.repeat && !e.target.closest?.('#tone,a') && !['m', 'M', 'Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !(e.type === 'pointerdown' && e.pointerType !== 'mouse');
