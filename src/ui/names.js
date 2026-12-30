// Small names beside the animals, for whoever asks: a few at a time, the nearest that can really be seen. A touch on one and the camera goes there.
import { Vector3 } from 'three/webgpu';
import { HALF, WATER_Y, IOR } from '../config.js';

const KIND = { cardinal: 'Cardinal tetra', rummynose: 'Rummynose tetra', hatchet: 'Marbled hatchetfish', ram: 'Cockatoo cichlid', cory: 'Sterba’s corydoras', oto: 'Otocinclus', kuhli: 'Kuhli loach', amano: 'Amano shrimp', cherry: 'Cherry shrimp', snail: 'Nerite snail', frog: 'Mimic poison frog' };
const LOOK = 160; // ms between two looks at the picture
const FACES = [['z', 1, HALF.z], ['z', -1, HALF.z], ['x', 1, HALF.x], ['x', -1, HALF.x], ['y', 1, WATER_Y]];
const wet = (p) => Math.abs(p.x) < HALF.x && Math.abs(p.z) < HALF.z && p.y < WATER_Y && p.y > 0;

/** Where something in the water appears from outside, bent at the pane or the surface it is seen through; the same sum as in core/optics.js. False when it cannot be seen. */
const X = new Vector3(), lat = new Vector3();
export function apparent(P, C, out) {
  out.set(P.x, P.y, P.z);
  if (!wet(P)) return !wet(C);
  if (wet(C)) return true;
  for (const [k, s, d] of FACES) {
    const hC = s * C[k] - d, hP = d - s * P[k]; if (hC <= 0 || hP <= 0) continue;
    lat.set(P.x - C.x, P.y - C.y, P.z - C.z)[k] = 0;
    const D = Math.max(lat.length(), 1e-5); let x = (D * IOR * hC) / (hP + IOR * hC);
    for (let i = 0; i < 6; i++) { const r = D - x, a = Math.hypot(x, hC), b = Math.hypot(r, hP); x = Math.min(D, Math.max(0, x - (x / a - (IOR * r) / b) / ((hC * hC) / a ** 3 + (IOR * hP * hP) / b ** 3))); }
    X.copy(C).addScaledVector(lat, x / D)[k] = s * d;
    if (Math.abs(X.x) > HALF.x + 1e-3 || Math.abs(X.z) > HALF.z + 1e-3 || X.y > WATER_Y + 1e-3 || X.y < 0) continue;
    const l = Math.max(X.distanceTo(C), 1e-5); out.copy(X).sub(C).multiplyScalar((l + X.distanceTo(P)) / l).add(C); return true;
  }
  return false;
}

export function createNames({ el, world, camera, frame, onPick }) {
  const at = new Vector3(), view = new Vector3(), tags = [], sight = new Map(); // agent > [looks in a row that found it (+) or not (-), when]
  let story = null, on = false, looked = 0, busy = false, turn = 0, wanted = [];
  const most = () => (innerWidth < 600 ? 3 : 5);
  /** Screen place of an animal, its eye depth and its size in pixels; null when it is out of the picture. */
  const place = (a) => {
    if (!apparent(a, camera.position, at)) return null;
    view.copy(at).applyMatrix4(camera.matrixWorldInverse); const z = -view.z; if (z < 0.3) return null;
    at.project(camera); if (Math.abs(at.x) > 0.94 || at.y > 0.9 || at.y < -0.92) return null;
    return { x: (at.x * 0.5 + 0.5) * innerWidth, y: (0.5 - at.y * 0.5) * innerHeight, u: at.x * 0.5 + 0.5, v: 0.5 - at.y * 0.5, z, size: (a.len / z / Math.tan((camera.fov * Math.PI) / 360)) * innerHeight * 0.5 };
  };
  for (let i = 0; i < 5; i++) {
    const b = document.createElement('button'), more = document.createElement('small'), tag = { b, more, a: null, since: 0 };
    b.append('', more); b.addEventListener('click', () => { if (tag.a) onPick(tag.a); }); b.tabIndex = -1; el.append(b); tags.push(tag);
  }
  const put = (tag, a, now) => { tag.a = a; tag.since = now; tag.b.classList.toggle('on', !!a); tag.b.tabIndex = a ? 0 : -1; if (a) { tag.b.firstChild.data = a.kind ?? KIND[a.species] ?? a.species; tell(tag, now); } };
  const tell = (tag, now) => { const text = story && story.a === tag.a && now < story.to ? story.text : ''; if (tag.more.textContent !== text) tag.more.textContent = text; };
  /** Asks the finished picture itself: animals carry a negative depth there, so leaves, stones and other fish in front all count. */
  async function look(a, p, now) {
    busy = true;
    try { const d = await frame.probe(p.u, p.v), hit = d.some((x) => x < 0 && Math.abs(-x - p.z) < 0.3 + a.len), s = sight.get(a)?.[0] ?? 0; sight.set(a, [hit ? Math.max(1, s + 1) : Math.min(-1, s - 1), now]); } catch { /* no picture yet */ } finally { busy = false; }
  }
  function choose(now) {
    const near = [], many = {}; for (const a of world.life.agents) { const p = place(a); if (p && (p.size > 14 || a === story?.a)) near.push([a, p]); }
    if (story && now > story.to) story = null;
    near.sort((p, q) => (q[0] === story?.a) - (p[0] === story?.a) || q[1].size - p[1].size);
    // One of a kind is enough: twelve times the same word tells nothing. Three of each are looked at, in case the nearest is behind a leaf.
    const named = new Set(tags.filter((t) => t.a).map((t) => t.a));
    wanted = near.filter(([a]) => named.has(a) || (many[a.species] = (many[a.species] ?? 0) + 1) <= 3).slice(0, 16);
    for (const t of tags) if (t.a) { if (!wanted.some(([a]) => a === t.a) || sight.get(t.a)?.[0] <= -2 || (story && story.a !== t.a && story.a.species === t.a.species)) { sight.delete(t.a); put(t, null, now); } else tell(t, now); }
    for (const [a, p] of wanted) {
      const s = sight.get(a), free = tags.filter((t) => t.a).length < most() && tags.find((t) => !t.a && now - t.since > 900); // the old name has to have faded
      if (!free) break;
      if (!(s?.[0] > 0) || now - s[1] > 3500 || tags.some((t) => { if (!t.a) return false; if (t.a.species === a.species) return true; const q = place(t.a); return q && Math.abs(q.x - p.x) < 170 && Math.abs(q.y - q.size / 4 - p.y + p.size / 4) < 46; })) continue;
      put(free, a, now);
    }
    if (sight.size > 80) sight.clear();
  }
  return {
    /** Something happens at a place: it is told below the name of the animal it is about, if there is one. */
    tell(at, text, seconds) { const p = at?.(); if (!on || !p) return; let best = 1.2, who = null; for (const a of world.life.agents) { const d = Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]); if (d < best) { best = d; who = a; } } if (who) story = { a: who, text, to: performance.now() + Math.max(8, seconds) * 1000 }; },
    show(v) { on = v && !!world.life; el.hidden = !on; if (!on) { for (const t of tags) put(t, null, 0); sight.clear(); story = null; } },
    update(now) {
      if (!on || document.body.matches('.open,.bare,.opening')) return;
      if (now - looked > LOOK) { looked = now; choose(now); if (!busy && wanted.length) { const shown = wanted.filter(([a]) => tags.some((t) => t.a === a)), list = turn++ % 2 && shown.length ? shown : wanted, [a, p] = list[(turn >> 1) % list.length]; look(a, p, now); } }
      for (const t of tags) if (t.a) { const p = place(t.a); if (p) t.b.style.transform = `translate(${Math.max(70, Math.min(innerWidth - 70, p.x)).toFixed(1)}px,${(p.y - Math.min(60, p.size * 0.28) - 4).toFixed(1)}px) translate(-50%,-100%)`; }
    },
  };
}
