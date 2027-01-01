// The interface. Nothing moves: only the tank. A hand moves: four small icons. One more touch: the picture draws back like a print
// in its margin, and the margin holds the day in its real lamp colours, the viewpoints, the light and the sound.
import { WATER_Y, HALF } from '../config.js';
import { Vector3, Raycaster, Vector2 } from 'three/webgpu';
import { icon } from './icons.js';
import { createGauge, LEVEL } from './gauge.js';
import { createNames, apparent } from './names.js';
import { DEFAULTS, MOODS, look, keep, shared, adopt, store, recall, TOUCHES, deliberate } from './look.js';
import { writeView, withoutView } from './share.js';
import { createHints } from './hints.js';
import { createHistory } from './history.js';
import { SOUND, MUSIC, WATER, maker } from './credits.js';

const $ = (s) => document.querySelector(s), all = (s) => document.querySelectorAll(s), cls = document.body.classList;
const VIEWS = ['hero', 'crossing', 'inside', 'split', 'high', 'macro', 'left'];

export function createUI({ rig, world, lights, camera, canvas, sound, tierName, auto, frame, smooth }) {
  const set = look;
  const eye = () => frame ?? window.__dio?.frame, coarse = matchMedia('(pointer: coarse)');
  if (!Object.hasOwn(MOODS, set.mood ?? '')) set.mood = null;
  let link = set.mood ? 'mood' : shared.hour !== null ? (shared.lapse ? 'lapse' : 'hand') : recall('localStorage', 'dioLink') === 'lapse' ? 'lapse' : 'clock', hour = MOODS[set.mood] ?? shared.hour ?? nowHour(), plant = 0, hideAt = performance.now() + 5000, feeding = 0, saidAt = 0, applied = false, byKey = false, tracked = false, wentFull = false, hidden = !!recall('sessionStorage', 'dioHidden');
  function nowHour() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }

  for (const b of all('.i')) {
    b.innerHTML = icon(b.dataset.icon ?? b.dataset.view);
    if (b.tagName !== 'BUTTON') continue;
    b.setAttribute('aria-label', b.dataset.label); if (b.dataset.key) b.setAttribute('aria-keyshortcuts', b.dataset.key);
    // Fingers do not hover, so a touched icon says its name for a moment.
    b.addEventListener('click', () => { if (coarse.matches) { b.classList.add('named'); setTimeout(() => b.classList.remove('named'), 1500); } });
  }
  const face = (b, name, label) => { if (b.dataset.icon !== name) { b.dataset.icon = name; b.innerHTML = icon(name); } b.dataset.label = label; b.setAttribute('aria-label', label); };

  // ---- the day ----
  const strip = $('#day'), knob = $('#knob'), label = $('#hour');
  $('#band').style.background = `linear-gradient(90deg, ${Array.from({ length: 25 }, (_, h) => `${lights.swatch(h)} ${(h / 24) * 100}%`).join(',')})`;
  const setHour = (h) => { hour = ((h % 24) + 24) % 24; };
  const fromEvent = (e) => { const b = strip.getBoundingClientRect(); setLink('hand'); setHour(Math.min(23.99, Math.max(0, ((e.clientX - b.left) / b.width) * 24))); };
  strip.addEventListener('pointerdown', (e) => { strip.setPointerCapture(e.pointerId); fromEvent(e); });
  strip.addEventListener('pointermove', (e) => { if (e.buttons) fromEvent(e); });
  strip.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -0.25, ArrowDown: -0.25, ArrowRight: 0.25, ArrowUp: 0.25, PageDown: -2, PageUp: 2 }[e.key], to = { Home: 0, End: 23.75 }[e.key];
    if (d || to != null) { e.preventDefault(); setLink('hand'); setHour(to ?? hour + d); wake(); }
  });
  // An hour set by hand lasts until the clock is touched or the page comes back: the clock is where the piece lives.
  // A mood is chosen like a lamp: it stays, also for the next visit, until the clock, the strip or its own sign ends it.
  function setLink(l, mood = null) { link = l; adopt('mood'); if (set.mood !== mood || shared.set.mood !== undefined) { set.mood = mood; keep(); } store('localStorage', 'dioLink', l === 'lapse' ? 'lapse' : 'clock'); paint(); }

  // ---- light, setting, sound: [is it there yet, how to set it] ----
  const SLIDERS = {
    warmth: [() => 'warmth' in lights, (v) => { lights.warmth = v; }], level: [() => 'level' in lights, (v) => { lights.level = v; }],
    volume: [() => SOUND, (v) => sound.level('music', v)], water: [() => SOUND, (v) => sound.level('water', v)],
  };
  const gauge = createGauge($('#gauge'));
  // The camera goes to where the water shows the animal, not to where it is.
  const goTo = (a) => rig.follow(a, (out) => apparent(a, camera.position, out));
  const names = createNames({ el: $('#tags'), world, camera, frame, onPick: goTo });
  // What happens is told beside the animal it is about, only while names are shown. The camera hears of it the same way.
  const M = world.life?.M; if (M) { const h = M.highlight; M.highlight = (at, radius, label, score, seconds) => { names.tell(at, label, seconds); h(at, radius, label, score, seconds); }; }
  const SWITCHES = {
    smooth: [() => true, smooth], stats: [() => true, (v) => gauge.show(v)], names: [() => !!world.life, (v) => names.show(v)],
    table: [() => world.studio?.set, (v) => world.studio.set('table', v)], fixture: [() => world.studio?.set, (v) => world.studio.set('fixture', v)],
    dof: [() => eye()?.ui?.dof, (v) => { eye().ui.dof.value = v ? 1 : 0; }],
  };
  // The volume of the piano has two handles: the needle at its icon and a line among the settings.
  for (const k in SLIDERS) {
    const els = [$(`#${k}`), ...(k === 'volume' ? [$('#piano')] : [])], show = () => { for (const el of els) { el.value = set[k]; el.style.setProperty('--v', `${((el.value - el.min) / (el.max - el.min)) * 100}%`); } };
    show();
    const change = (v) => { set[k] = v; show(); if (SLIDERS[k][0]()) SLIDERS[k][1](v); keep(); };
    for (const el of els) {
      el.addEventListener('input', (e) => {
        const v = +el.value; change(v);
        if (e.isTrusted && (k === 'volume' ? !!v !== sound.on : k === 'water' && v && !sound.on)) toSound(!!v); // turned up it is heard, down to nothing it is off
        if (e.isTrusted && el.id === 'volume') needle();
      });
      el.closest('label').addEventListener('dblclick', () => change(DEFAULTS[k])); // twice: back to how it was hung
    }
  }
  for (const k in SWITCHES) $(`#${k}`).addEventListener('click', () => { set[k] = !set[k]; SWITCHES[k][1](set[k]); keep(); paint(); });
  const apply = () => { for (const [k, [has, put]] of Object.entries({ ...SLIDERS, ...SWITCHES })) if (has()) put(set[k]); };
  // Everything back to how a first visitor finds it: light, setting, clock, quality, drifting camera.
  $('#reset').addEventListener('click', () => {
    adopt(); window.history.replaceState(null, '', withoutView(location.href)); // a shared view ends here as well
    for (const k in DEFAULTS) if (k !== 'sound' && k !== 'heard') set[k] = DEFAULTS[k];
    for (const k in SLIDERS) { const el = $(`#${k}`); el.value = set[k]; el.dispatchEvent(new Event('input')); }
    keep(); apply(); setLink('clock');
    let tier = null; try { tier = localStorage.dioTier; localStorage.removeItem('dioTier'); } catch { /* private mode */ }
    if (tier) { $('#veil').classList.add('on'); setTimeout(() => location.reload(), 900); } else { rig.restart(); paint(); }
  });
  $('#sound').hidden = $('#ears').hidden = !SOUND;
  // Who made what is heard, with the links the licence asks for.
  const credits = $('#credits'), sheet = $('#credit'); credits.hidden = false; sheet.firstElementChild.append(maker());
  if (SOUND) {
    const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noopener' });
    for (const [what, x] of [['Music', MUSIC], ['Water', WATER]]) {
      const p = document.createElement('p'), small = document.createElement('small');
      p.append(`${what}: `, link(x.source, x.title), ` by ${x.by}`); small.append(link(x.licence.url, x.licence.name), `. ${x.note}`); p.append(small); sheet.firstElementChild.append(p);
    }
  }
  credits.addEventListener('click', () => sheet.showModal());
  sheet.addEventListener('click', (e) => { if (!e.target.closest('a')) sheet.close(); });
  all('[data-tier]').forEach((b) => {
    const mine = b.dataset.tier === (auto ? 'auto' : tierName); b.setAttribute('aria-checked', mine);
    b.addEventListener('click', () => { if (mine) return; store('localStorage', 'dioTier', b.dataset.tier); // 'auto' is no level, so it is found out again
      $('#veil').classList.add('on'); setTimeout(() => location.reload(), 900); }); // needs a fresh start: dim first
  });

  // ---- this view for somebody else ----
  // A phone offers its own ways to send something, everything else gets a copy. The icon itself says that it worked.
  let done = 0; const answer = (name, label) => { const b = $('#share'); face(b, name, label); b.classList.add('named'); clearTimeout(done); done = setTimeout(() => { b.classList.remove('named'); face(b, 'link', 'Copy a link to this view'); }, 2600); hideAt = Math.max(hideAt, performance.now() + 3000); };
  async function share() {
    const url = writeView({ cam: rig.where(), hour, set, defaults: DEFAULTS, now: { menu: hidden ? 'hidden' : cls.contains('open') ? 'open' : cls.contains('choosing') ? 'tanks' : null, drift: rig.mode === 'drift', lapse: link === 'lapse' } });
    if (coarse.matches && navigator.share) { try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); answer('check', 'Link copied'); if (hidden) say('Link copied', true); } catch { window.history.replaceState(null, '', url); answer('link', 'The link is in the address bar'); }
  }
  $('#share').addEventListener('click', share);

  // What the chosen level means, in one plain line.
  const MEANS = { low: 'fewer plants and softer shadows, the easiest on phone and battery', medium: 'more plants, finer shadows', high: 'nearly everything, for most laptops', ultra: 'every plant and the finest light, for strong computers' };
  let told = 0; const explain = (now) => {
    if (now - told < 1000 || !cls.contains('open')) return; told = now;
    const text = `${LEVEL[tierName]}${auto ? ', chosen for this device' : ''}: ${MEANS[tierName]}. At most ${Math.round(window.__dio.stats().limit)} frames a second.${window.__dio.stats().governor === 'lowered' ? ' A little softer just now, to stay smooth.' : ''}`; if ($('#doing').textContent !== text) $('#doing').textContent = text;
  };

  const press = (id, on) => $(id).setAttribute('aria-pressed', !!on);
  function paint() {
    const windowed = rig.mode === 'window', isFull = !!document.fullscreenElement, isOpen = cls.contains('open');
    all('[data-link]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.link === link)); all('[data-mood]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mood === set.mood)); cls.toggle('clocked', link === 'clock'); cls.toggle('feeding', !!feeding);
    press('#drift', rig.mode === 'drift'); press('#window', windowed); press('#feed', feeding); press('#sound', sound.on);
    if (!windowed) tracked = false;
    $('#track').hidden = !(windowed && rig.track); press('#track', tracked);
    face($('#sound'), sound.on ? 'sound' : 'mute', 'Music'); for (const e of ['#tone', '#ears']) $(e).classList.toggle('silent', !sound.on);
    face($('#full'), isFull ? 'shrink' : 'full', isFull ? 'Leave full screen' : 'Full screen'); $('#full').hidden = !document.fullscreenEnabled;
    face($('#more'), isOpen ? 'close' : 'more', isOpen ? 'Back to the tank' : 'Adjust'); $('#more').setAttribute('aria-expanded', isOpen);
    for (const k in SWITCHES) { $(`#${k}`).hidden = !SWITCHES[k][0](); press(`#${k}`, set[k]); }
    for (const k in SLIDERS) $(`#${k}`).closest('label').hidden = !SLIDERS[k][0]();
  }

  // ---- the print in its margin ----
  function hang() {
    const W = innerWidth, H = innerHeight, s = document.documentElement.style, foot = $('#foot');
    if (!cls.contains('open')) { canvas.style.transform = canvas.style.clipPath = ''; s.removeProperty('--cap'); return; }
    const put = (x, y, w, h) => { for (const [k, v] of Object.entries({ px: x, py: y, pw: w, ph: h })) s.setProperty(`--${k}`, `${v}px`); };
    const row = $('#row').style; row.maxHeight = '';
    if (W <= H) { // upright: keep the middle of the picture, where the tank is
      const h = Math.max(H * 0.28, Math.min(H * 0.58, H - foot.offsetHeight - 70)), cut = (H - h) / 2;
      const over = foot.offsetHeight + 70 + h - H; if (over > 0) row.maxHeight = `${$('#row').offsetHeight - over}px`; // the smallest phones: the lower rows scroll
      put(0, 0, W, h); canvas.style.transform = `translate(0,${-cut}px)`; canvas.style.clipPath = `inset(${cut}px 0)`; s.setProperty('--cap', `${H - h + 14}px`);
      return;
    }
    // The controls wrap by the width they get, and that depends on the picture: a few rounds settle it.
    const top = Math.max(8, Math.min(36, H * 0.035)), low = H > 520 ? 26 : 50; /* on a phone the icons have a strip of their own */ let k = 0.8, side = 0;
    for (let i = 0; i < 4; i++) { side = (W - W * k) / 2; put(side, top, W * k, H * k); const cols = H * k > 9 * 36 + 18 ? 1 : 2; k = Math.max(0.42, Math.min((H - top - foot.offsetHeight - low) / H, 1 - (2 * (cols * 48 + 32)) / W)); }
    const over = top + H * k + foot.offsetHeight + low - H; if (H <= 520 && over > 1) row.maxHeight = `${$('#row').offsetHeight - over}px`;
    side = (W - W * k) / 2; put(side, top, W * k, H * k);
    canvas.style.clipPath = ''; canvas.style.transform = `translate(${side}px,${top}px) scale(${k})`; s.setProperty('--cap', `${H - top - H * k + 18}px`);
  }
  const open = (on) => { if (!on && $('#panel').contains(document.activeElement)) $('#more').focus({ preventScroll: true }); cls.toggle('open', on); paint(); hang(); wake(); };
  addEventListener('resize', hang);

  // ---- buttons ----
  all('[data-link]').forEach((b) => b.addEventListener('click', () => setLink(b.dataset.link)));
  all('[data-mood]').forEach((b) => b.addEventListener('click', () => { const m = b.dataset.mood; if (set.mood === m) setLink('clock'); else setLink('mood', m); }));
  all('[data-view]').forEach((b) => b.addEventListener('click', () => rig.view(b.dataset.view)));
  $('#drift').addEventListener('click', () => rig.setMode(rig.mode === 'drift' ? 'still' : 'drift'));
  const toSound = (on) => { if (on && set.volume < 0.02) { $('#volume').value = DEFAULTS.volume; $('#volume').dispatchEvent(new Event('input')); } set.sound = on; set.heard = true; keep(); sound.set(on); paint(); };
  // Judge by what the button showed when it was pressed: the press itself may already have woken the sound.
  let shown = null; for (const t of ['pointerdown', 'keydown']) $('#sound').addEventListener(t, () => { shown = sound.on; });
  $('#sound').addEventListener('click', () => { toSound(!(shown ?? sound.on)); shown = null; if (coarse.matches) needle(); });
  // Fingers do not hover: a tap brings the volume for some seconds.
  let put = 0; function needle() { $('#tone').classList.add('on'); clearTimeout(put); put = setTimeout(() => $('#tone').classList.remove('on'), 4000); hideAt = Math.max(hideAt, performance.now() + 4500); }
  let woken = -9e9; const wakeSound = () => { set.heard = true; keep(); sound.set(true); woken = performance.now(); needle(); paint(); };
  const arm = (e) => { if (SOUND && set.sound && !sound.awake && deliberate(e)) wakeSound(); };
  for (const t of TOUCHES) addEventListener(t, arm, true);
  const goFull = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}), full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.fullscreenEnabled) goFull(); };
  $('#full').addEventListener('click', full);
  // The screen as the front glass. That only makes sense on the whole screen, so the two come and go together.
  const toWindow = () => {
    if (rig.mode === 'window') { rig.setMode('still'); if (wentFull && document.fullscreenElement) document.exitFullscreen(); return; }
    wentFull = !document.fullscreenElement && document.fullscreenEnabled; if (wentFull) goFull(); rig.setMode('window'); open(false);
  };
  $('#window').addEventListener('click', toWindow);
  $('#track').addEventListener('click', async () => { const want = !tracked; const got = await Promise.resolve(rig.track(want)).catch(() => false); tracked = want && got === true; if (want && !tracked) say('No camera to see you with'); paint(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && wentFull) { wentFull = false; if (rig.mode === 'window') rig.setMode('still'); } paint(); });
  const feed = (on) => { feeding = on ? performance.now() + 30000 : 0; paint(); if (on) say('Touch the water to scatter food'); };
  $('#feed').addEventListener('click', () => feed(!feeding));
  $('#more').addEventListener('click', () => open(!cls.contains('open')));
  $('#hide').addEventListener('click', (e) => { e.currentTarget.blur(); hide(true); });
  $('#back').addEventListener('click', () => { hide(false); $('#more').focus(); });
  rig.onMode = paint;

  // ---- hidden stays hidden: H, a long press or a double tap brings it back, and one line says so ----
  const say = (text, must = false) => { const c = $('#caption'); c.textContent = text; c.classList.toggle('must', must); c.classList.add('on'); saidAt = performance.now(); };
  function hide(on, own = true) { // what a link asks for ends with it, only a hand's choice stays for the session
    hidden = on; if (own) store('sessionStorage', 'dioHidden', on ? '1' : ''); if (feeding) feed(false);
    if (on) open(false);
    cls.toggle('bare', on);
    if (on) { cls.add('idle'); say(coarse.matches ? 'Hold the picture to bring the controls back' : 'Press Escape to bring the controls back', true); } else { $('#caption').classList.remove('on', 'must'); saidAt = 0; wake(); }
  }
  if (hidden) cls.add('bare', 'idle');
  /** The controls as a link asks for them, once the glass has cleared. Hidden ones say how to bring them back. */
  const show = (menu) => { if (hidden !== (menu === 'hidden')) hide(!hidden, false); if (menu === 'open') { open(true); byKey = true; /* it waits for a hand before it may close by itself */ } else if (menu === 'tanks' && !$('#tank').hidden) $('#tank').click(); };
  let hold = 0, tapAt = 0, spot = [0, 0];
  canvas.addEventListener('pointerdown', (e) => {
    const far = Math.hypot(e.clientX - spot[0], e.clientY - spot[1]) > 30; spot = [e.clientX, e.clientY]; clearTimeout(hold);
    if (!hidden || !e.isPrimary) return;
    if (e.timeStamp - tapAt < 340 && !far) { tapAt = 0; hide(false); return; }
    tapAt = e.timeStamp; hold = setTimeout(() => hide(false), 650);
  });
  canvas.addEventListener('pointermove', (e) => { if (e.buttons && Math.hypot(e.clientX - spot[0], e.clientY - spot[1]) > 8) { clearTimeout(hold); tapAt = 0; } });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => clearTimeout(hold));

  // ---- a hand on the water ----
  const ray = new Raycaster(), hit = new Vector3();
  const dropAt = (x, z) => { world.life?.feed?.(x, z, 'flakes'); };
  rig.onTap = (e) => {
    const b = canvas.getBoundingClientRect(); // the picture may hang smaller than the screen
    ray.setFromCamera(new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
    const { origin: o, direction: d } = ray.ray;
    // From in front and below the rim the water top is edge-on, so take the point where the ray meets the tank's middle.
    let s = (WATER_Y - o.y) / d.y;
    hit.copy(o).addScaledVector(d, s);
    if (!(s > 0) || Math.abs(hit.z) > HALF.z) { s = (0.8 - o.z) / d.z; hit.copy(o).addScaledVector(d, s); }
    if (!(s > 0) || Math.abs(hit.x) > HALF.x || Math.abs(hit.z) > HALF.z) return;
    if (feeding) { feeding = performance.now() + 30000; dropAt(hit.x, hit.z); }
    else if (performance.now() - woken < 1500) world.water.ripple(hit.x, hit.z, 0.4, 0.06); // the touch that brings the music
    else { world.life?.startle?.(hit.clone().setZ(Math.min(hit.z, HALF.z)), 0.35); if (Math.abs(hit.y - WATER_Y) < 0.6) world.water.ripple(hit.x, hit.z, 0.3, 0.04); }
  };

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || cls.contains('opening') || sheet.open) return;
    byKey = true;
    const k = e.key.toLowerCase(), onButton = e.target.closest?.('button');
    if (k >= '1' && k <= '7') rig.view(VIEWS[k - 1]);
    else if (e.code === 'Space' && !onButton) { e.preventDefault(); $('#drift').click(); }
    else if (k === 'f') dropAt(5.5 + Math.random() * 2 - 1, 1.8 + Math.random() - 0.5);
    else if (e.repeat) return;
    else if (k === 'm' && SOUND) toSound(!sound.on);
    else if (k === 'i') $('#stats').click();
    else if (k === 'n') $('#names').click();
    else if (k === 'l') $('#share').click();
    else if (k === 'c') setLink('clock');
    else if (k === 'g') toWindow();
    else if (k === 'o' && !hidden) open(!cls.contains('open'));
    else if (k === 'escape') { if (hidden) hide(false); else if (cls.contains('open')) open(false); }
    else if (k === 'enter' && !onButton) full();
    else if (k === 'h') hide(!hidden);
    else return;
    wake();
  });
  function wake() { hideAt = performance.now() + (cls.contains('open') ? 45000 : 3200); if (!hidden) cls.remove('idle'); }
  // Browsers also send a move when the page changes under a resting mouse. Only a real one counts.
  let mx = null, my = 0;
  addEventListener('pointermove', (e) => { const still = mx !== null && Math.abs(e.clientX - mx) + Math.abs(e.clientY - my) < 2; mx = e.clientX; my = e.clientY; if (!still) { byKey = false; wake(); } });
  for (const t of ['pointerdown', 'focusin', 'input']) addEventListener(t, wake);
  paint();

  const hints = createHints({ $, cls, rig, hold: (t) => { hideAt = Math.max(hideAt, t); } });
  $('#rise').innerHTML = icon(coarse.matches ? 'rise' : 'keys');
  // The camera goes by the place of a key, so the sign shows what is printed there. Browsers that cannot tell get the arrow alone.
  if (!coarse.matches) navigator.keyboard?.getLayoutMap?.().then((m) => { const t = [m.get('KeyE'), m.get('KeyQ')]; if (t.every(Boolean)) $('#rise svg').insertAdjacentHTML('beforeend', '<text x="4" y="9.5"></text><text x="4" y="19.5"></text>'); $('#rise').querySelectorAll('text').forEach((e, i) => { e.textContent = t[i].toUpperCase(); }); }).catch(() => {});
  // The ground keeps its paths from visit to visit. Laying it afresh cannot be undone, so the button asks once, in its own place.
  const history = createHistory(world), afresh = $('#afresh'), plain = afresh.textContent; let sure = 0;
  const calm = () => { clearTimeout(sure); sure = 0; afresh.textContent = plain; }; afresh.hidden = !history.has;
  afresh.addEventListener('click', () => { if (!sure) { afresh.textContent = 'Smooth out every trace?'; sure = setTimeout(calm, 6000); } else { calm(); rig.blink(() => history.clear()); } });
  afresh.addEventListener('blur', calm);
  let glow = -9, asked = false;
  return {
    say, hints, history, get hour() { return hour; },
    setHour(h) { setLink('hand'); setHour(h); },
    update(dt, now) {
      gauge.update(now); explain(now); names.update(now); hints.update(now);
      if (!applied) { applied = true; apply(); paint(); }
      if (cls.contains('opening')) wake(); else if (!asked) { asked = true; if (sound.on) needle(); if (shared.menu) show(shared.menu); } // the icons show themselves once when the glass has cleared, and the volume with them
      if (link === 'clock' || link === 'mood') { // glide to real time, then keep up with it; or to the hour of the mood
        const d = (((MOODS[set.mood] ?? nowHour()) - hour + 36) % 24) - 12; hour = (hour + d * Math.min(1, dt * 1.5) + 24) % 24;
      } else if (link === 'lapse') hour = (hour + dt / 60) % 24; // a day in 24 minutes
      if (Math.abs(hour - lights.hour) > 0.002) lights.setHour(hour);
      const led = set.mood === 'plant' ? 1 : 0; if (plant !== led) lights.plant = plant = plant < led ? Math.min(led, plant + dt / 3) : Math.max(led, plant - dt / 3);
      history.update(now); sound.update(camera, now);
      const m = Math.floor(hour * 60 + 0.5) % 1440, text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      if (cls.contains('open')) { knob.style.left = `${(hour / 24) * 100}%`; $('#now').style.left = `${(nowHour() / 24) * 100}%`; }
      if (label.textContent !== text) { label.textContent = text; strip.setAttribute('aria-valuenow', hour.toFixed(2)); strip.setAttribute('aria-valuetext', text); }
      if (Math.abs(hour - glow) > 0.1) { glow = hour; document.documentElement.style.setProperty('--glow', `color-mix(in srgb, ${lights.swatch(hour)} 55%, #fff)`); }
      if (saidAt && now - saidAt > 6000) { $('#caption').classList.remove('on'); saidAt = 0; }
      if (feeding && now > feeding) feed(false);
      if (now > hideAt) { if (cls.contains('open')) { if (!byKey) open(false); } else cls.add('idle'); }
    },
  };
}
