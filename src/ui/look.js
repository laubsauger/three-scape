// What a visitor has chosen, kept from visit to visit. The opening needs the sound of it long before the interface is there.
export const DEFAULTS = { sound: true, heard: false, volume: 0.64, water: 0, warmth: 0, level: 1, table: true, fixture: true, dof: false, stats: false, names: false, mood: null };
/** The light moods: an hour out of the day each. The plant light also changes the lamps. index.html knows these hours too, for the first picture. */
export const MOODS = { evening: 18.6, day: 13, plant: 13, moon: 23.5 };
// Storage may be closed (private windows); then choices last for this visit.
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } };
export const store = (where, k, v) => { try { window[where].setItem(k, v); } catch { /* see above */ } }, recall = (where, k) => { try { return window[where].getItem(k); } catch { return null; } };

const saved = load('dioLook');
delete saved.music; if (!('heard' in saved)) delete saved.water; if (!saved.heard) delete saved.sound; // written by earlier versions: nobody chose that
export const look = { ...DEFAULTS, ...saved }, keep = () => store('localStorage', 'dioLook', JSON.stringify(look));

/** Browsers allow sound only after a touch or a key. These events count, and are meant. */
export const TOUCHES = ['pointerdown', 'pointerup', 'keydown'];
export const deliberate = (e) => e.isTrusted && !e.repeat && !e.target.closest?.('#tone,a') && !['m', 'M', 'Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !(e.type === 'pointerdown' && e.pointerType !== 'mouse');
