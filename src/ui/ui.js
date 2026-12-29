// The interface. Nothing moves: only the tank. A hand moves: four small icons. One more touch: the picture draws back like a print
// in its margin, and the margin holds the day in its real lamp colours, the viewpoints, the light and the sound.
import { WATER_Y, HALF } from '../config.js';
import { Vector3, Raycaster, Vector2 } from 'three/webgpu';
import { icon } from './icons.js';
import { createGauge } from './gauge.js';
import { SOUND, MUSIC, WATER } from './credits.js';

const $ = (s) => document.querySelector(s), all = (s) => document.querySelectorAll(s), cls = document.body.classList;
const VIEWS = ['hero', 'crossing', 'inside', 'split', 'high', 'macro', 'left'];
const DEFAULTS = { sound: false, heard: false, music: 0.8, water: 0, warmth: 0, level: 1, table: true, fixture: true, dof: false, stats: false };
// Storage may be closed (private windows); then choices last for this visit.
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } }, store = (where, k, v) => { try { window[where].setItem(k, v); } catch { /* see above */ } }, recall = (where, k) => { try { return window[where].getItem(k); } catch { return null; } };

export function createUI({ rig, world, lights, camera, canvas, sound, tierName, frame }) {
  const saved = load('dioLook'); if (!('heard' in saved)) delete saved.water; // from before there were recordings, when water was on by default
  const set = { ...DEFAULTS, ...saved }, keep = () => store('localStorage', 'dioLook', JSON.stringify(set));
  const eye = () => frame ?? window.__dio?.frame, coarse = matchMedia('(pointer: coarse)');
  let link = recall('localStorage', 'dioLink') === 'lapse' ? 'lapse' : 'clock', hour = nowHour(), hideAt = performance.now() + 5000, feeding = 0, saidAt = 0, applied = false, byKey = false, tracked = false, wentFull = false, hidden = !!recall('sessionStorage', 'dioHidden');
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
  function setLink(l) { link = l; store('localStorage', 'dioLink', l === 'lapse' ? 'lapse' : 'clock'); paint(); }

  // ---- light, setting, sound: [is it there yet, how to set it] ----
  const SLIDERS = {
    warmth: [() => 'warmth' in lights, (v) => { lights.warmth = v; }], level: [() => 'level' in lights, (v) => { lights.level = v; }],
    music: [() => SOUND, (v) => sound.level('music', v / DEFAULTS.music)], water: [() => SOUND, (v) => sound.level('water', v)],
  };
  const gauge = createGauge($('#gauge'));
  const SWITCHES = {
    stats: [() => true, (v) => gauge.show(v)],
    table: [() => world.studio?.set, (v) => world.studio.set('table', v)], fixture: [() => world.studio?.set, (v) => world.studio.set('fixture', v)],
    dof: [() => eye()?.ui?.dof, (v) => { eye().ui.dof.value = v ? 1 : 0; }],
  };
  for (const k in SLIDERS) {
    const el = $(`#${k}`), fill = () => el.style.setProperty('--v', `${((el.value - el.min) / (el.max - el.min)) * 100}%`);
    el.value = set[k]; fill();
    const change = (v) => { set[k] = v; el.value = v; fill(); if (SLIDERS[k][0]()) SLIDERS[k][1](v); keep(); };
    el.addEventListener('input', (e) => { change(+el.value); if (e.isTrusted && +el.value && !sound.on && (k === 'music' || k === 'water')) toSound(true); }); // whoever turns it up wants to hear it
    el.closest('label').addEventListener('dblclick', () => change(DEFAULTS[k])); // twice: back to how it was hung
  }
  for (const k in SWITCHES) $(`#${k}`).addEventListener('click', () => { set[k] = !set[k]; SWITCHES[k][1](set[k]); keep(); paint(); });
  const apply = () => { for (const [k, [has, put]] of Object.entries({ ...SLIDERS, ...SWITCHES })) if (has()) put(set[k]); };
  // Everything back to how a first visitor finds it: light, setting, clock, quality, drifting camera.
  $('#reset').addEventListener('click', () => {
    for (const k in DEFAULTS) if (k !== 'sound' && k !== 'heard') set[k] = DEFAULTS[k];
    for (const k in SLIDERS) { const el = $(`#${k}`); el.value = set[k]; el.dispatchEvent(new Event('input')); }
    keep(); apply(); setLink('clock');
    let tier = null; try { tier = localStorage.dioTier; localStorage.removeItem('dioTier'); } catch { /* private mode */ }
    if (tier) { $('#veil').classList.add('on'); setTimeout(() => location.reload(), 900); } else { rig.restart(); paint(); }
  });
  $('#sound').hidden = !SOUND;
  // Who made what is heard, with the links the licence asks for.
  const credits = $('#credits'), sheet = $('#names'); credits.hidden = !SOUND;
  if (SOUND) {
    const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noopener' });
    for (const [what, x] of [['Music', MUSIC], ['Water', WATER]]) {
      const p = document.createElement('p'), small = document.createElement('small');
      p.append(`${what}: `, link(x.source, x.title), ` by ${x.by}`); small.append(link(x.licence.url, x.licence.name), `. ${x.note}`); p.append(small); sheet.firstElementChild.append(p);
    }
    credits.addEventListener('click', () => sheet.showModal());
    sheet.addEventListener('click', (e) => { if (!e.target.closest('a')) sheet.close(); });
  }
  all('[data-tier]').forEach((b) => {
    b.setAttribute('aria-checked', b.dataset.tier === tierName);
    b.addEventListener('click', () => { if (b.dataset.tier === tierName) return; store('localStorage', 'dioTier', b.dataset.tier); $('#veil').classList.add('on'); setTimeout(() => location.reload(), 900); }); // needs a fresh start: dim first
  });

  const press = (id, on) => $(id).setAttribute('aria-pressed', !!on);
  function paint() {
    const windowed = rig.mode === 'window', isFull = !!document.fullscreenElement, isOpen = cls.contains('open');
    all('[data-link]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.link === link)); cls.toggle('clocked', link === 'clock'); cls.toggle('feeding', !!feeding);
    press('#drift', rig.mode === 'drift'); press('#window', windowed); press('#feed', feeding); press('#sound', sound.on);
    if (!windowed) tracked = false;
    $('#track').hidden = !(windowed && rig.track); press('#track', tracked);
    face($('#sound'), sound.on ? 'sound' : 'mute', 'Music'); cls.toggle('unheard', SOUND && !set.heard);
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
    if (W <= H) { // upright: keep the middle of the picture, where the tank is
      const h = Math.max(H * 0.28, Math.min(H * 0.58, H - foot.offsetHeight - 70)), cut = (H - h) / 2;
      put(0, 0, W, h); canvas.style.transform = `translate(0,${-cut}px)`; canvas.style.clipPath = `inset(${cut}px 0)`; s.setProperty('--cap', `${H - h + 14}px`);
      return;
    }
    // The controls wrap by the width they get, and that depends on the picture: a few rounds settle it.
    const top = Math.max(8, Math.min(36, H * 0.035)), low = H > 520 ? 26 : 4; let k = 0.8, side = 0;
    for (let i = 0; i < 4; i++) { side = (W - W * k) / 2; put(side, top, W * k, H * k); const cols = H * k > 9 * 36 + 18 ? 1 : 2; k = Math.max(0.42, Math.min((H - top - foot.offsetHeight - low) / H, 1 - (2 * (cols * 48 + 32)) / W)); }
    side = (W - W * k) / 2; put(side, top, W * k, H * k);
    canvas.style.transform = `translate(${side}px,${top}px) scale(${k})`; s.setProperty('--cap', `${H - top - H * k + 18}px`);
  }
  const open = (on) => { if (!on && $('#panel').contains(document.activeElement)) $('#more').focus({ preventScroll: true }); cls.toggle('open', on); paint(); hang(); wake(); };
  addEventListener('resize', hang);

  // ---- buttons ----
  all('[data-link]').forEach((b) => b.addEventListener('click', () => setLink(b.dataset.link)));
  all('[data-view]').forEach((b) => b.addEventListener('click', () => rig.view(b.dataset.view)));
  $('#drift').addEventListener('click', () => rig.setMode(rig.mode === 'drift' ? 'still' : 'drift'));
  const toSound = (on) => { set.sound = on; set.heard = true; keep(); sound.set(on); paint(); };
  // Judge by what the button showed when it was pressed: the press itself may already have woken the sound.
  let shown = null; for (const t of ['pointerdown', 'keydown']) $('#sound').addEventListener(t, () => { shown = sound.on; });
  $('#sound').addEventListener('click', () => { toSound(!(shown ?? sound.on)); shown = null; });
  // Browsers allow sound only after a touch or a key. The first one anywhere wakes it, unless it was muted before.
  const arm = (e) => { if (!SOUND || !set.sound || sound.awake || !e.isTrusted || e.target.closest?.('#sound') || ['m', 'Escape', 'Tab'].includes(e.key)) return; if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return; sound.set(true); paint(); };
  for (const t of ['pointerdown', 'pointerup', 'keydown']) addEventListener(t, arm, true);
  // The fogged glass of the opening is a frame of its own and keeps its touches, but the page is told that somebody was there.
  const stirred = () => { if (SOUND && set.sound && !sound.on && navigator.userActivation?.hasBeenActive) { sound.set(true); paint(); } };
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
  function hide(on) {
    hidden = on; store('sessionStorage', 'dioHidden', on ? '1' : ''); if (feeding) feed(false);
    if (on) open(false);
    cls.toggle('bare', on);
    if (on) { cls.add('idle'); say(coarse.matches ? 'Hold the picture to bring the controls back' : 'Press Escape to bring the controls back', true); } else { $('#caption').classList.remove('on', 'must'); saidAt = 0; wake(); }
  }
  if (hidden) cls.add('bare', 'idle');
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

  let seen = 0, glow = -9;
  return {
    say, get hour() { return hour; },
    setHour(h) { setLink('hand'); setHour(h); },
    update(dt, now) {
      gauge.update(now);
      if (!applied) { applied = true; apply(); paint(); }
      if (cls.contains('opening')) wake(); // the icons show themselves once when the glass has cleared
      if (link === 'clock') { // glide to real time, then keep up with it
        const d = ((nowHour() - hour + 36) % 24) - 12; hour = (hour + d * Math.min(1, dt * 1.5) + 24) % 24;
      } else if (link === 'lapse') hour = (hour + dt / 60) % 24; // a day in 24 minutes
      if (Math.abs(hour - lights.hour) > 0.002) lights.setHour(hour);
      sound.update(camera, now); stirred();
      const m = Math.floor(hour * 60 + 0.5) % 1440, text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      if (cls.contains('open')) { knob.style.left = `${(hour / 24) * 100}%`; $('#now').style.left = `${(nowHour() / 24) * 100}%`; }
      if (label.textContent !== text) { label.textContent = text; strip.setAttribute('aria-valuenow', hour.toFixed(2)); strip.setAttribute('aria-valuetext', text); }
      if (Math.abs(hour - glow) > 0.1) { glow = hour; document.documentElement.style.setProperty('--glow', `color-mix(in srgb, ${lights.swatch(hour)} 55%, #fff)`); }
      const ev = world.life?.events;
      if (ev?.length) { const last = ev[ev.length - 1], id = last.id ?? last.t ?? ev.length; if (id !== seen) { seen = id; if (!hidden && !cls.contains('idle')) say(last.text ?? String(last)); } }
      if (saidAt && now - saidAt > 6000) { $('#caption').classList.remove('on'); saidAt = 0; }
      if (feeding && now > feeding) feed(false);
      if (now > hideAt) { if (cls.contains('open')) { if (!byKey) open(false); } else cls.add('idle'); }
    },
  };
}
