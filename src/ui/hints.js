// Hints for the first quiet minutes: one sign glows for a few seconds, right on the control it is about. Each comes once and never again,
// and only while a hand is there. Whoever just watches, or has found a thing alone, sees nothing.
import { store, recall } from './look.js';

const LONG = 5200, SEEN = 2500; // how long a sign glows, and how long it must have glowed to count, in milliseconds
export function createHints({ $, cls, rig, hold }) {
  const done = new Set((recall('localStorage', 'dioHints') ?? '').split(' ')), use = (k) => { if (!done.has(k)) { done.add(k); store('localStorage', 'dioHints', [...done].join(' ').trim()); } };
  const bare = () => !cls.contains('open') && !cls.contains('choosing'), on = () => cls.contains('open');
  // sign: [where it glows, seconds of the visit before it, when it fits]
  const PLAN = {
    light: ['#more', 40, bare], warmth: ['label:has(#warmth)', 0, on], level: ['label:has(#level)', 0, on],
    height: ['#rise', 60, () => bare() && drags > 2 && rig.mode === 'still'], full: ['#full', 120, () => bare() && !$('#full').hidden && !document.fullscreenElement],
  };
  let held = false, now = null, since = 0, free = 0, moved = -9e9, drags = 0, opened = 0;
  const end = () => { if (now) $(PLAN[now][0]).classList.remove('hint'); now = null; };
  // Found without help: no hint needed.
  $('#more').addEventListener('click', () => { use('light'); opened = performance.now(); free = 0; }); // the settings have signs of their own, and need not wait for the last one
  for (const k of ['warmth', 'level']) $(`#${k}`).addEventListener('input', (e) => { if (e.isTrusted) use(k); });
  document.addEventListener('fullscreenchange', () => use('full'));
  addEventListener('keydown', (e) => { moved = -9e9; if (['KeyE', 'KeyQ'].includes(e.code)) use('height'); });
  addEventListener('pointermove', (e) => { if (e.isTrusted) moved = performance.now(); });
  $('#view').addEventListener('pointerdown', () => { held = true; }); addEventListener('pointercancel', () => { held = false; });
  $('#view').addEventListener('pointerup', (e) => { held = false; if (e.button === 2 || e.shiftKey) use('height'); drags++; moved = performance.now(); });
  const self = {
    begun: 0, get now() { return now; },
    update(t) {
      if (cls.contains('opening')) return; self.begun ||= t;
      if (now) {
        const on = t - since; if (on < LONG && PLAN[now][2]() && !cls.contains('idle') && !(done.has(now) && on > 400)) return;
        if (on > SEEN) use(now); end(); free = t + (cls.contains('open') ? 6000 : 45000); return;
      }
      if (held || t < free || t - moved > 1200 || cls.contains('idle') || cls.contains('bare') || cls.contains('feeding') || (cls.contains('open') && t - opened < 2500)) return;
      now = Object.keys(PLAN).find((k) => !done.has(k) && t - self.begun > PLAN[k][1] * 1000 && PLAN[k][2]()) ?? null;
      if (now) { since = t; $(PLAN[now][0]).classList.add('hint'); hold(t + LONG); }
    },
  };
  return self;
}
