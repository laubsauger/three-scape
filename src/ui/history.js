// What the animals have done to the ground outlasts the visit. One small record for each tank, in the browser's own database; without one, every visit begins afresh.
import { TANK } from '../scapes/index.js';

const VERSION = 1, EVERY = 60000; // raise VERSION when the record changes shape: older ones are then left alone and written over
const ask = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = r.onblocked = () => no(r.error); });
const db = globalThis.indexedDB ? (async () => { const r = indexedDB.open('dioarama', 1); r.onupgradeneeded = () => r.result.createObjectStore('tanks'); return ask(r); })() : Promise.reject();
const at = async (mode, f) => ask(f((await db).transaction('tanks', mode).objectStore('tanks')));
const kept = at('readonly', (s) => s.get(TANK)).catch(() => null); // asked for while the tank is still being built, so nobody waits for it

export function createHistory(world) {
  const { sand } = world; let ready = false, due = 0, last = '';
  const print = (b) => { let h = b.length; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return String(h); };
  const save = () => { if (!ready) return; const bytes = sand.save(), p = print(bytes); if (p === last) return; last = p; at('readwrite', (s) => s.put({ version: VERSION, at: Date.now(), sand: bytes }, TANK)).catch(() => {}); };
  if (sand?.save) kept.then((r) => { if (r?.version === VERSION && sand.load(r.sand)) { last = print(sand.save()); sand.mend(); } ready = true; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', save);
  return {
    has: !!sand?.save, save,
    update(now) { due ||= now + EVERY; if (now > due) { due = now + EVERY; (globalThis.requestIdleCallback ?? setTimeout)(save); } },
    /** The ground as it was first laid. */
    clear() { sand.reset(); last = ''; save(); },
  };
}
