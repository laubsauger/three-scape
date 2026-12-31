// Changing the tank: one icon, and a row of small pictures under the tank. The choice is kept, and the page opens with it next time.
import { TANKS, TANK } from '../scapes/index.js';
import { withoutView } from './share.js';
import './tanks.css';

export function createTanks(sound) {
  const q = new URLSearchParams(location.search), all = q.has('tanks') || !TANKS[TANK].ready, list = Object.entries(TANKS).filter(([, t]) => t.ready || all); // ?tanks shows the unfinished ones too
  const button = document.querySelector('#tank'), cls = document.body.classList; if (list.length < 2) return;
  button.hidden = false; button.setAttribute('aria-expanded', false);
  const tray = Object.assign(document.createElement('div'), { id: 'tanks', inert: true }); tray.setAttribute('role', 'radiogroup'); tray.setAttribute('aria-label', 'Choose a tank');
  let full = false;
  const show = (on) => {
    if (on && !full) { full = true; for (const im of tray.querySelectorAll('img')) im.src = im.dataset.src; } // fetched when somebody looks
    cls.toggle('choosing', on); tray.inert = !on; button.setAttribute('aria-expanded', on); button.setAttribute('aria-pressed', on);
    if (on) tray.querySelector('[aria-checked=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  const choose = (id) => {
    if (id === TANK) return show(false);
    let kept = false; if (TANKS[id].ready) try { localStorage.dioTank = id; kept = true; } catch { /* private window: carry it in the address */ }
    const to = withoutView(new URL(location.search, new URL('.', document.baseURI)).href); to.searchParams.delete('tank'); to.searchParams.delete('brood'); if (!kept) to.searchParams.set('tank', id);
    show(false); sound.carry(); document.querySelector('#veil').classList.add('on'); setTimeout(() => (to.href === location.href ? location.reload() : location.assign(to)), 900); // needs a fresh start: dim first
  };
  for (const [id, t] of list) {
    const b = document.createElement('button'), frame = document.createElement('span'), im = Object.assign(document.createElement('img'), { alt: '', draggable: false }), name = Object.assign(document.createElement('span'), { textContent: t.name }), mood = Object.assign(document.createElement('small'), { textContent: t.mood });
    im.dataset.src = `tanks/${id}.webp`; frame.append(im); b.append(frame, name, mood); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', id === TANK); b.addEventListener('click', () => choose(id)); tray.append(b);
  }
  document.body.append(tray);
  // Whoever has never opened it is told once, without words: the first time the controls come up after a move in the tank, the icon glows.
  let known = true; try { known = !!localStorage.dioTanks; } catch { /* storage is off: do not repeat it on every visit */ }
  const learn = () => { known = true; try { localStorage.dioTanks = 1; } catch { /* as above */ } };
  if (!known) { const hint = () => { if (known) return removeEventListener('pointermove', hint); if (cls.contains('opening') || cls.contains('bare') || cls.contains('idle')) return; learn(); removeEventListener('pointermove', hint); button.classList.add('hint'); button.addEventListener('animationend', () => button.classList.remove('hint'), { once: true }); }; addEventListener('pointermove', hint, { passive: true }); }
  button.addEventListener('click', () => { if (cls.contains('open')) document.querySelector('#more').click(); show(!cls.contains('choosing')); learn(); });
  document.querySelector('#more').addEventListener('click', () => show(false)); document.querySelector('#hide').addEventListener('click', () => show(false));
  document.querySelector('#view').addEventListener('pointerdown', () => { if (cls.contains('choosing')) show(false); });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || cls.contains('opening') || cls.contains('bare')) return;
    const on = cls.contains('choosing'), k = e.key.toLowerCase();
    if (k === 't' && !e.repeat) button.click();
    else if (on && k === 'escape') { e.stopImmediatePropagation(); show(false); button.focus({ preventScroll: true }); }
    else if (on && (k === 'arrowright' || k === 'arrowleft')) { e.preventDefault(); e.stopImmediatePropagation(); const l = [...tray.children], i = l.indexOf(document.activeElement); l[i < 0 ? l.findIndex((b) => b.getAttribute('aria-checked') === 'true') : (i + (k === 'arrowright' ? 1 : l.length - 1)) % l.length].focus(); }
  }, true);
}
