// A view as an address: the tank, where the camera stands, the light and what stands around the tank. What the animals do is not in it.
// tea/?cam=14,3.1,27,-1.4,5.1,0,50&hour=18.6&warmth=0.2&table=0   The page of the tank gives a chat its picture (vite.config.js). ?tank=tea&cam=... works as well.
// cam: eye x,y,z, spot looked at x,y,z, lens in mm; or cam=window. Whatever equals the default is left out, and then the default holds for
// the visitor too. menu=open, tanks or hidden: what the controls show. names=1, stats=1: shown as well. drift=1: the camera wanders on from there.
// lapse=1: the day runs on from that hour. These are only written when they are so, and a link without them leaves them to the visitor.
// Picture quality and sound belong to whoever is watching, and full screen needs a touch: they are never sent.
import { TANK } from '../scapes/index.js';

const RANGE = { warmth: [-1, 1], level: [0.3, 1.6] }, ONOFF = ['table', 'fixture', 'dof'], SHOWN = ['names', 'stats'], GOING = ['drift', 'lapse'], MENUS = ['open', 'tanks', 'hidden'], HOURS = ['evening', 'day', 'plant', 'moon'];
const OURS = ['cam', 'mood', 'hour', ...Object.keys(RANGE), ...ONOFF, ...SHOWN, ...GOING, 'menu'];
const near = (x) => String(+x.toFixed(2)), clamp = (x, [a, b]) => Math.min(b, Math.max(a, x));

/** Reads an address. Anything that makes no sense is passed over, so a damaged link still opens a tank. */
export function readView(search, defaults) {
  const q = new URLSearchParams(search), num = (k) => { const t = q.get(k); return t?.trim() && Number.isFinite(+t) ? +t : null; }, out = { cam: null, hour: null, menu: null, set: {} };
  const cam = q.get('cam'), n = (cam ?? '').split(',').map((t) => (t.trim() ? +t : NaN));
  if (cam === 'window') out.cam = 'window';
  else if (n.length === 7 && n.every(Number.isFinite) && Math.hypot(n[0], n[1], n[2]) < 60 && Math.hypot(n[3], n[4], n[5]) < 100 && Math.hypot(n[0] - n[3], n[1] - n[4], n[2] - n[5]) > 0.05) out.cam = { p: n.slice(0, 3), t: n.slice(3, 6), mm: clamp(n[6], [12, 200]) };
  if (HOURS.includes(q.get('mood'))) out.set.mood = q.get('mood');
  else if (num('hour') !== null) { out.hour = ((num('hour') % 24) + 24) % 24; out.set.mood = null; }
  for (const k in RANGE) if (num(k) !== null) out.set[k] = clamp(num(k), RANGE[k]); else if (out.cam) out.set[k] = defaults[k];
  for (const k of ONOFF) if (['0', '1'].includes(q.get(k))) out.set[k] = q.get(k) === '1'; else if (out.cam) out.set[k] = defaults[k];
  for (const k of SHOWN) if (q.get(k) === '1') out.set[k] = true;
  for (const k of GOING) out[k] = q.get(k) === '1';
  if (MENUS.includes(q.get('menu'))) out.menu = q.get('menu');
  return out;
}

/** Writes one. `cam` as rig.where() gives it, `now`: { menu, drift, lapse }. */
export function writeView({ cam, hour, set, defaults, now = {}, tank = TANK, base = document.baseURI }) {
  const parts = [`cam=${cam === 'window' ? cam : [...cam.p, ...cam.t, cam.mm].map(near).join(',')}`, set.mood ? `mood=${set.mood}` : `hour=${near(hour)}`];
  for (const k in RANGE) if (near(set[k]) !== near(defaults[k])) parts.push(`${k}=${near(set[k])}`);
  for (const k of ONOFF) if (set[k] !== defaults[k]) parts.push(`${k}=${+set[k]}`);
  for (const k of SHOWN) if (set[k]) parts.push(`${k}=1`);
  for (const k of GOING) if (now[k]) parts.push(`${k}=1`);
  if (now.menu) parts.push(`menu=${now.menu}`);
  return `${new URL(`./${tank}/`, base)}?${parts.join('&')}`;
}

/** The address without a shared view: for another tank, where the camera would stand in the wrong place, and for a fresh start. */
export function withoutView(href) { const to = new URL(href); for (const k of OURS) to.searchParams.delete(k); return to; }
