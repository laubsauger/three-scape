// The panel: a strip of the day in its real lamp colours, a few words, and nothing else. It leaves when you stop moving.
import { WATER_Y, HALF } from '../config.js';
import { Vector3, Raycaster, Vector2 } from 'three/webgpu';

const $ = (s) => document.querySelector(s);
export function createUI({ rig, world, lights, camera, canvas, sound, tierName }) {
  let link = localStorage.dioLink ?? 'clock', hour = nowHour(), hideAt = performance.now() + 6000, feeding = false, saidAt = 0;
  function nowHour() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }

  // day strip
  const strip = $('#day'), knob = $('#knob'), label = $('#hour');
  const stops = [];
  for (let h = 0; h <= 24; h += 1) stops.push(`${lights.swatch(h)} ${(h / 24) * 100}%`);
  strip.style.background = `linear-gradient(90deg, ${stops.join(',')})`;
  const setHour = (h) => { hour = ((h % 24) + 24) % 24; };
  const fromEvent = (e) => { const b = strip.getBoundingClientRect(); setLink('hand'); setHour(Math.min(23.99, Math.max(0, ((e.clientX - b.left) / b.width) * 24))); };
  strip.addEventListener('pointerdown', (e) => { strip.setPointerCapture(e.pointerId); fromEvent(e); });
  strip.addEventListener('pointermove', (e) => { if (e.buttons) fromEvent(e); });
  strip.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key]; if (d) { e.stopPropagation(); setLink('hand'); setHour(hour + d); wake(); } });

  function setLink(l) { link = l; if (l !== 'hand') localStorage.dioLink = l; paint(); }
  const paint = () => {
    for (const b of document.querySelectorAll('[data-link]')) b.setAttribute('aria-pressed', b.dataset.link === link);
    $('#drift').setAttribute('aria-pressed', rig.mode === 'drift'); $('#feed').setAttribute('aria-pressed', feeding); $('#sound').setAttribute('aria-pressed', sound.on);
    document.body.classList.toggle('feeding', feeding);
  };
  document.querySelectorAll('[data-link]').forEach((b) => b.addEventListener('click', () => setLink(b.dataset.link)));
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => rig.view(b.dataset.view)));
  $('#drift').addEventListener('click', () => rig.setMode(rig.mode === 'drift' ? 'still' : 'drift'));
  $('#feed').addEventListener('click', () => { feeding = !feeding; paint(); if (feeding) say('Tap the water to drop food'); });
  $('#sound').addEventListener('click', () => { sound.toggle(); paint(); });
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  $('#full').addEventListener('click', full);
  const q = $('#quality'); q.value = tierName;
  q.addEventListener('change', () => { localStorage.dioTier = q.value; location.reload(); });
  rig.onMode = paint;

  const say = (text) => { const c = $('#caption'); c.textContent = text; c.classList.add('on'); saidAt = performance.now(); };
  const ray = new Raycaster(), hit = new Vector3();
  const dropAt = (x, z) => { world.life?.feed?.(x, z, 'flakes'); };
  rig.onTap = (e) => {
    ray.setFromCamera(new Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    const { origin: o, direction: d } = ray.ray;
    // From in front and below the rim the water top is edge-on, so take the point where the ray meets the tank's middle.
    let s = (WATER_Y - o.y) / d.y;
    hit.copy(o).addScaledVector(d, s);
    if (!(s > 0) || Math.abs(hit.z) > HALF.z) { s = (0.8 - o.z) / d.z; hit.copy(o).addScaledVector(d, s); }
    if (!(s > 0) || Math.abs(hit.x) > HALF.x || Math.abs(hit.z) > HALF.z) return;
    if (feeding) dropAt(hit.x, hit.z);
    else { world.life?.startle?.(hit.clone().setZ(Math.min(hit.z, HALF.z)), 0.35); if (Math.abs(hit.y - WATER_Y) < 0.6) world.water.ripple(hit.x, hit.z, 0.3, 0.04); }
  };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.target.closest?.('select')) return;
    const views = ['hero', 'crossing', 'inside', 'split', 'high', 'macro', 'left'];
    if (e.key >= '1' && e.key <= '7') rig.view(views[e.key - 1]);
    else if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); $('#drift').click(); }
    else if (e.key === 'f') dropAt(5.5 + Math.random() * 2 - 1, 1.8 + Math.random() - 0.5);
    else if (e.key === 'm') $('#sound').click();
    else if (e.key === 'c') setLink('clock');
    else if (e.key === 'Enter' && !e.target.closest?.('button')) full();
    else if (e.key === 'h') document.body.classList.toggle('bare');
    else return;
    wake();
  });
  const wake = () => { hideAt = performance.now() + 3800; document.body.classList.remove('idle'); };
  for (const ev of ['pointermove', 'pointerdown', 'focusin']) addEventListener(ev, wake);
  paint();

  let seen = 0;
  return {
    say, get hour() { return hour; },
    setHour(h) { link = 'hand'; setHour(h); paint(); },
    update(dt, now) {
      if (link === 'clock') { // glide to real time, then keep up with it
        const d = ((nowHour() - hour + 36) % 24) - 12; hour = (hour + d * Math.min(1, dt * 1.5) + 24) % 24;
      } else if (link === 'lapse') hour = (hour + dt / 60) % 24; // a day in 24 minutes
      if (Math.abs(hour - lights.hour) > 0.002) lights.setHour(hour);
      knob.style.left = `${(hour / 24) * 100}%`;
      const m = Math.floor(hour * 60 + 0.5) % 1440, text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      if (label.textContent !== text) { label.textContent = text; strip.setAttribute('aria-valuenow', hour.toFixed(2)); strip.setAttribute('aria-valuetext', text); }
      const ev = world.life?.events;
      if (ev?.length) { const last = ev[ev.length - 1], id = last.id ?? last.t ?? ev.length; if (id !== seen) { seen = id; say(last.text ?? String(last)); } }
      if (saidAt && now - saidAt > 7000) { $('#caption').classList.remove('on'); saidAt = 0; }
      if (now > hideAt && !document.activeElement?.closest?.('#panel select')) document.body.classList.add('idle');
    },
  };
}
