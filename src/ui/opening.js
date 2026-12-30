// The opening: a picture of the tank comes into focus while the real one is built, with a few quiet words on what is going on.
// First paint is in index.html. The motion is CSS on the compositor, because this thread is busy for seconds at a time.
// The stills come from scripts/stills.mjs.
import { SOUND, maker } from './credits.js';
import { look, keep, shared, TOUCHES, deliberate } from './look.js';

export function createOpening(sound) {
  const load = document.querySelector('#load'), line = load.querySelector('p'), picture = load.querySelector('i'), track = load.querySelector('s'), bar = track.querySelector('s'), count = load.querySelector('small');
  const born = performance.now(), READ = 2600; // a line stays long enough to be read
  const haze = shared.cam ? 1.1 : 0; // the picture shows the opening view. A shared one is elsewhere, so it stays a little out of focus and gives way to the tank
  let over = null, next = null, since = born, timer = 0, shown = 0;
  const swap = () => {
    timer = 0; if (over || next === null || next === line.textContent) return;
    line.classList.add('off');
    setTimeout(() => { line.textContent = next; line.classList.remove('off'); since = performance.now(); }, 800);
  };
  const say = (text) => { next = text; if (!timer) timer = setTimeout(swap, Math.max(0, READ - (performance.now() - since))); };
  // Browsers want a touch before they play anything. A small drawing below the line asks for it, unless the music was switched off on an earlier visit.
  load.querySelector('cite').prepend(maker());
  const wants = SOUND && look.sound && !location.search.includes('shot');
  if (wants) {
    const ask = () => load.classList.add('ask'); sound.level('music', look.volume);
    if (!sound.carried) ask(); // from one tank to the next the music goes on by itself, where the browser allows it
    else { sound.set(true); setTimeout(() => { if (!sound.awake) { sound.set(false); ask(); } }, 700); }
  }
  // A touch sends rings over the picture and brings the music. Whoever does nothing gets in just the same.
  const touch = (e) => {
    if (!deliberate(e)) return;
    const [x, y] = e.type === 'keydown' ? [innerWidth / 2, innerHeight * 0.45] : [e.clientX, e.clientY];
    for (let i = 0; i < 3; i++) { const ring = document.createElement('em'); ring.style.left = `${x}px`; ring.style.top = `${y}px`; ring.addEventListener('animationend', () => ring.remove()); picture.after(ring); }
    if (wants && !sound.on) { look.heard = true; keep(); sound.set(true); load.classList.add('heard'); }
  };
  for (const t of TOUCHES) addEventListener(t, touch, true);
  const deaf = () => { for (const t of TOUCHES) removeEventListener(t, touch, true); };
  // The number is read off the line itself, so both always agree.
  const tick = setInterval(() => {
    const x = Math.max(shown, Math.round((new DOMMatrix(getComputedStyle(bar).transform).a || 0) * 100));
    if (x !== shown) { shown = x; count.textContent = `${x} %`; track.setAttribute('aria-valuenow', x); }
  }, 120);
  const waits = [[40, 'Good water takes its time. It opens by itself.'], [90, 'Still at it. A first visit takes the longest, the next one is quick.']].map(([s, text]) => setTimeout(() => say(text), s * 1000)); if (wants) waits.push(setTimeout(() => sound.prepare(), 1200));
  const rest = () => { clearInterval(tick); clearTimeout(timer); waits.forEach(clearTimeout); };
  return {
    say,
    /** Moves the line of light and the focus towards `p` (0..1). It runs fast at first and ever slower, so it never stands still when a step takes longer than `seconds`. */
    progress(p, seconds) {
      if (over) return;
      const t = `${(seconds * 2).toFixed(2)}s`;
      bar.style.transitionDuration = picture.style.transitionDuration = t;
      bar.style.transform = `scaleX(${p})`; picture.style.filter = `blur(${Math.max(haze, 2.7 * (1 - p) ** 1.4 + 0.15).toFixed(2)}vmax) brightness(${(1.2 - 0.2 * p).toFixed(2)}) saturate(${(1.1 - 0.1 * p).toFixed(2)})`;
    },
    /** The live tank is on screen, in the same view: the picture dissolves into it. */
    done(now = false) {
      // On a first visit the hints stay until they could be read, however fast the tank was.
      let seen = true; try { seen = !!localStorage.dioSeen; } catch { /* private mode: do not hold anyone up */ }
      const first = !seen && !now, left = first ? 10500 - performance.now() : 0;
      if (left > 0) return (over ??= new Promise((r) => setTimeout(r, left)).then(() => { over = null; return this.done(); }));
      return (over ??= new Promise((resolve) => {
        rest(); deaf(); if (first) try { localStorage.dioSeen = 1; } catch { /* private mode */ }
        const end = () => { load.remove(); document.body.classList.remove('opening'); resolve(); };
        if (now) return end();
        count.textContent = '100 %'; picture.style.transitionDuration = ''; picture.style.filter = `blur(${haze}vmax) brightness(1) saturate(1)`;
        load.classList.add('clear');
        setTimeout(end, 2600); // a timer, not an animation event: it also comes when the page is hidden
      }));
    },
    /** The tank cannot be shown: the picture stays, with one sentence on it. */
    fail(text, sharp = false) { if (!over) { rest(); if (sharp) { picture.style.filter = 'none'; const h = parseFloat(picture.style.backgroundSize.split(' ')[1]), x = (100 - h) / 2; if (h < 100) picture.style.maskImage = `linear-gradient(transparent ${x}%,#000 ${x + h * 0.2}%,#000 ${100 - x - h * 0.2}%,transparent ${100 - x}%)`; } deaf(); load.style.display = ''; load.classList.add('failed'); load.classList.remove('ask'); line.classList.remove('off'); line.textContent = text; } },
  };
}
