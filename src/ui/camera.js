// Camera rig: hands-on orbit and flight, plus a director that keeps finding something worth watching.
import { Vector3 } from 'three/webgpu';
import { HALF, WATER_Y, TANK } from '../config.js';

const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const fovOf = (mm) => (2 * Math.atan(10.125 / mm) * 180) / Math.PI;

export function createRig({ camera, canvas, world, layout, frame, veil }) {
  const pos = new Vector3(), tgt = new Vector3(), wantP = new Vector3(), wantT = new Vector3();
  let paused = false, mm = 50, wantMm = 50, focus = 40, wantFocus = 40, mode = 'still', smooth = 6, t = 0, shot = null, fading = 0, idle = 0;
  const keys = new Set();
  const v = new Vector3(), right = new Vector3(), up = new Vector3(), fwd = new Vector3();
  const inTank = (p) => Math.abs(p.x) < HALF.x && Math.abs(p.z) < HALF.z && p.y < TANK.h && p.y > 0;

  const load = (n) => { const s = layout.views[n] || layout.views.hero; return { p: new Vector3(...s.p).divideScalar(10), t: new Vector3(...s.t).divideScalar(10), mm: s.mm, f: s.f / 10 }; };
  const jump = (s) => { pos.copy(s.p); wantP.copy(s.p); tgt.copy(s.t); wantT.copy(s.t); mm = wantMm = s.mm; focus = wantFocus = s.f ?? s.p.distanceTo(s.t); frame.reset(); api.onCut?.(); };
  // One curtain for every cut: a newer cut or a hand on the camera cancels the older one.
  let timer = 0;
  const curtain = (wait, fn) => { clearTimeout(timer); veil(true); fading = 1; timer = setTimeout(() => { fading = 0; fn(); veil(false); }, wait); };
  // An animal somebody asked for: the camera glides there and stays with it until a hand takes over.
  let chase = null;
  const cancel = () => { if (fading) { clearTimeout(timer); veil(false); fading = 0; } };

  // Walk along the line of sight until something solid is met.
  function pickFocus() {
    fwd.copy(wantT).sub(wantP).normalize();
    let d = 0.4;
    for (let i = 0; i < 90; i++) {
      v.copy(wantP).addScaledVector(fwd, d);
      if (inTank(v)) {
        const s = Math.min(world.solid(v.x, v.y, v.z), v.y - world.ground.bed(v.x, v.z));
        if (s < 0.06) return d;
        d += Math.max(0.08, s * 0.8);
      } else d += 0.4;
      if (d > 90) break;
    }
    return wantP.distanceTo(wantT);
  }
  function aperture() {
    // Thin lens at about f/22 on a 24 mm high sensor, in pixels. World units are 10 cm.
    const hpx = canvas.height;
    frame.ui.aperture.value = ((mm * mm) / (22 * Math.max(20, focus * 100 - mm))) / 24 * hpx * 0.5;
    frame.ui.maxBlur.value = Math.min(frame.ui.aperture.value, hpx / 75);
  }
  // Read the picture itself: this sees leaves and animals, and distances as the water bends them.
  // Under water a photographer focuses on the animal that fills most of the middle of the frame.
  // One that brushes past the lens is not the subject, and a new one has to stay for half a second before the focus goes to it.
  let star = null, doubt = 0;
  function subject() {
    if (!inTank(pos) || pos.y > WATER_Y) return null;
    let best = 0.035, pick = null;
    for (const a of world.life?.agents ?? []) {
      if (chase && a !== chase.a) continue; // the one that was asked for, not its bigger neighbour
      v.set(a.x, a.y, a.z); const d = v.distanceTo(pos); v.project(camera);
      if (v.z > 1 || Math.abs(v.x) > 0.6 || Math.abs(v.y) > 0.8 || d < (chase?.a === a ? 0.5 : 1.3)) continue;
      const size = (a.len / d) * (1 - 0.6 * Math.hypot(v.x, v.y)) * (a === star?.a ? 1.6 : 1);
      if (size > best) { best = size; pick = { a, d, u: v.x * 0.5 + 0.5, v: 0.5 - v.y * 0.5 }; }
    }
    if (pick?.a !== star?.a && ++doubt < 4) return undefined;
    doubt = 0; return (star = pick);
  }
  let probing = false;
  function autofocus(dt) {
    if ((idle += dt) < 0.15 || probing) return;
    idle = 0;
    const s = subject(); if (s === undefined) return;
    probing = true;
    (s ? frame.probe(s.u, s.v) : frame.probe()).then((all) => {
      // Animals come with a negative depth. One that only swims through the middle does not pull the focus; the one being watched does.
      const aim = s?.d ?? ((shot?.follow || chase) && pos.distanceTo(tgt) * (inTank(pos) ? 1 : 0.88)), calm = aim ? [] : all.filter((z) => z > 0);
      const d = calm.length > all.length * 0.1 ? calm : all.map(Math.abs).sort((a, b) => a - b), near = d[Math.floor(d.length * 0.3)];
      const f = aim ? d.reduce((a, b) => (Math.abs(b - aim) < Math.abs(a - aim) ? b : a), near) : near;
      // Nothing but the void in the middle, or no picture yet (a depth of nought): keep what we had.
      if (f > 0.05 && f < 90) wantFocus = aim ? f : Math.max(1.3, f);
    }).catch(() => {}).finally(() => { probing = false; });
  }
  function keepClear(p) {
    p.y = Math.max(p.y, Math.abs(p.x) < HALF.x + 3 && Math.abs(p.z) < HALF.z + 3 ? 0.15 : -0.25);
    if (!inTank(p)) return;
    const g = world.ground, floor = () => { p.y = Math.max(p.y, 0.28 + (g.isLand(p.x, p.z) ? Math.max(g.bed(p.x, p.z), g.land(p.x, p.z)) : g.bed(p.x, p.z))); };
    floor();
    for (let i = 0; i < 4; i++) {
      const d = world.solid(p.x, p.y, p.z);
      if (d > 0.3) break;
      const e = 0.05;
      v.set(world.solid(p.x + e, p.y, p.z) - world.solid(p.x - e, p.y, p.z), world.solid(p.x, p.y + e, p.z) - world.solid(p.x, p.y - e, p.z), world.solid(p.x, p.y, p.z + e) - world.solid(p.x, p.y, p.z - e)).normalize();
      p.addScaledVector(v, 0.31 - d);
      floor();
    }
  }

  // ---- director ----
  const orbit = (s, deg, dolly) => {
    const a = (deg * Math.PI) / 180, o = s.p.clone().sub(s.t);
    return s.t.clone().add(new Vector3(o.x * Math.cos(a) + o.z * Math.sin(a), o.y, -o.x * Math.sin(a) + o.z * Math.cos(a)).multiplyScalar(dolly));
  };
  // How the piece begins: low from the right corner, along the trunk. This view stays, and only breathes a little nearer.
  const home = load('home'), OPENING = { name: 'home', a: home.p, b: layout.openFloor ? home.p.clone().lerp(home.t, 0.055) : new Vector3(12.9, 3.35, 25.9), ta: home.t, tb: layout.openFloor ? home.t.clone() : new Vector3(-1.4, 5.1, 0), mm: home.mm, dur: 90 };
  // What the tour shows after that, and how often: mostly the calm views from the front and three quarters. The surface is a rare guest.
  // turn: degrees round the spot looked at, dur: seconds.
  const TOUR = {
    hero: { often: 3, turn: 5, dur: 80 }, home: { often: 3, turn: 5, dur: 80 }, left: { often: 2.5, turn: 5, dur: 75 }, inside: { often: 2, turn: 4, dur: 70 },
    macro: { often: 1.5, turn: 5, dur: 65 }, arch: { often: 1.5, dur: 75 }, animal: { often: 1.5, dur: 60 },
    crossing: { often: 0.4, turn: 3, dur: 60, surface: true }, high: { often: 0.4, turn: 4, dur: 70, surface: true }, split: { often: 0.2, turn: 2, dur: 60, surface: true },
  };
  let begun = false, sinceSurface = 0, side = 1;
  const recent = [];
  function compose() {
    const hot = world.life?.interesting?.();
    const pick = Object.entries(TOUR).filter(([n, c]) => !recent.includes(n) && !(c.surface && sinceSurface < 5) && !(n === 'animal' && !hot));
    let r = Math.random() * pick.reduce((q, [, c]) => q + c.often, 0), n = pick[0][0];
    for (const [k, c] of pick) { n = k; if ((r -= c.often) <= 0) break; }
    const { turn = 0, dur, surface } = TOUR[n];
    recent.push(n); if (recent.length > 3) recent.shift(); sinceSurface = surface ? 0 : sinceSurface + 1; side = -side;
    if (n === 'animal') {
      const h = new Vector3().copy(hot.position), p = new Vector3(h.x + side * 2.5, Math.min(10, Math.max(1.4, h.y + 0.8)), HALF.z + 10);
      return { name: n, a: p, b: p.clone().add(new Vector3(-side * 1.2, 0.1, -0.6)), ta: h, tb: h.clone(), follow: hot, mm: 80, dur };
    }
    if (n === 'arch') return { name: n, a: new Vector3(6.2, 2.1, 3.3), b: new Vector3(4.2, 2, 2.4), ta: new Vector3(1.6, 2.1, -1.5), tb: new Vector3(1.8, 2.3, -2.6), mm: 24, dur };
    const k = load(n);
    return { name: n, a: orbit(k, -turn * side, 1.02), b: orbit(k, turn * side, 0.98), ta: k.t, tb: k.t, mm: k.mm, dur };
  }
  /** The camera may travel there: nothing but the air of the room lies on the straight way. */
  function open(a, b) {
    for (let i = 0; i <= 40; i++) { v.lerpVectors(a, b, i / 40); if (Math.abs(v.x) < HALF.x + 1 && Math.abs(v.z) < HALF.z + 1 && v.y < TANK.h + 1) return false; }
    return true;
  }
  /** A slow small move that starts where the camera stands: how a shared view that was drifting goes on. */
  function breath() {
    const a = pos.clone(), t = tgt.clone(), b = orbit({ p: a, t }, inTank(a) ? 2 : 3, 0.985); keepClear(b);
    return { name: 'shared', a, b: inTank(a) === inTank(b) ? b : a.clone(), ta: t, tb: t.clone(), mm, dur: 60 };
  }
  const begin = (s, cut) => { shot = s; t = 0; if (cut) { jump({ p: s.a.clone(), t: s.ta.clone(), mm: s.mm }); wantFocus = focus = s.follow ? pos.distanceTo(tgt) : pickFocus(); } };
  let held = false;
  function nextShot() {
    if (held) { held = false; begin(breath()); return; }
    if (!begun) { begun = true; sinceSurface = 0; recent.length = 0; recent.push('home'); begin({ ...OPENING, a: home.p.clone() }, true); return; }
    const s = compose(); keepClear(s.a); keepClear(s.b);
    // A slow walk to the next view where the way is free, else a soft dip through the dark.
    if (open(pos, s.a)) {
      const from = { p: pos.clone(), t: tgt.clone(), mm };
      begin({ a: from.p, b: s.a, ta: from.t, tb: s.ta, mm: from.mm, mmb: s.mm, follow: null, dur: Math.min(30, 14 + from.p.distanceTo(s.a) * 0.5), next: s });
    } else curtain(1600, () => begin(s, true));
  }
  function direct(dt) {
    if (!shot) { if (!fading) nextShot(); if (!shot) return; }
    t += dt;
    // Starts and ends at rest, and never pushes: speed and push are both nought at either end.
    const u = Math.min(1, t / shot.dur), e = ease(u);
    wantP.lerpVectors(shot.a, shot.b, e);
    if (shot.follow) { const h = world.life.interesting(); if (h.label === shot.follow.label) shot.follow = h; } // the same animals still, or stay where they were
    if (shot.follow?.position) wantT.lerp(v.copy(shot.follow.position), (1 - Math.exp(-dt * 0.35)) * ease(Math.min(1, t / 8))); else wantT.lerpVectors(shot.ta, shot.tb, e);
    wantMm = shot.mm + ((shot.mmb ?? shot.mm) - shot.mm) * e;
    if (u >= 1 && !fading) { if (shot.next) begin(shot.next); else nextShot(); }
  }

  /** Where to watch an animal from: a long lens in front of the pane, or an arm's length away under water. */
  function stand(c, out) {
    const { a } = c; if (c.in) return out.set(a.x, a.y, a.z).addScaledVector(c.from, Math.max(1.5, a.len * 4.5));
    const o = c.axis === 'z' ? 'x' : 'z'; out[c.axis] = c.side * (HALF[c.axis] + 7); out[o] = a[o] + c.lean; out.y = Math.min(10, Math.max(1.2, a.y + 0.7)); return out;
  }
  function stalk(dt) {
    if (!Number.isFinite(chase.a.x + chase.a.y + chase.a.z)) { chase = null; return; }
    const k = 1 - Math.exp(-dt * 1.6); wantP.lerp(stand(chase, up), k); if (chase.seen(up)) wantT.lerp(up, k); wantMm += ((chase.in ? 40 : 95) - wantMm) * k; smooth = 2.4;
  }

  // ---- window: the screen is the front pane, and the eye moves behind an off-axis frustum so the pane stays put ----
  const eye = new Vector3(), wantEye = new Vector3(), look = { x: 0, y: 0, z: 0, live: false };
  let clock = 0, eyeSet = false;
  function pane() {
    let h = TANK.h - 0.5, w = h * camera.aspect;
    if (w > TANK.w - 0.3) { w = TANK.w - 0.3; h = w / camera.aspect; }
    return { w, h, y: h > TANK.h - 0.6 ? TANK.h / 2 : Math.max(h / 2 + 0.2, Math.min(TANK.h - h / 2 - 0.2, 5.2)) };
  }
  function windowed(dt) {
    clock += dt;
    const p = pane(), D = p.h * 2.7;
    // With no tracked head the pointer leans the view, and a slow drift keeps the depth alive.
    const a = look.live ? 0 : 1;
    wantEye.set(
      (look.x + a * (Math.sin(clock * 0.11) * 0.16 + Math.sin(clock * 0.047 + 1) * 0.12)) * p.h,
      p.y + (look.y + a * Math.sin(clock * 0.083 + 2) * 0.05) * p.h,
      HALF.z + D * Math.max(0.45, Math.min(1.8, 1 + look.z)),
    );
    wantEye.x = Math.max(-p.h * 1.6, Math.min(p.h * 1.6, wantEye.x)); wantEye.y = Math.max(0.4, Math.min(TANK.h + 5, wantEye.y));
    if (!eyeSet) { eye.copy(wantEye); eyeSet = true; } else eye.lerp(wantEye, 1 - Math.exp(-dt * (look.live ? 14 : 2.2)));
    const d = eye.z - HALF.z, n = camera.near, k = n / d;
    camera.position.copy(eye); camera.quaternion.identity(); camera.updateMatrixWorld();
    camera.fov = (2 * Math.atan(p.h / 2 / d) * 180) / Math.PI;
    camera.projectionMatrix.makePerspective((-p.w / 2 - eye.x) * k, (p.w / 2 - eye.x) * k, (p.y + p.h / 2 - eye.y) * k, (p.y - p.h / 2 - eye.y) * k, n, camera.far, camera.coordinateSystem, camera.reversedDepth);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    pos.copy(eye); wantP.copy(eye); tgt.set(eye.x, eye.y, 0); wantT.copy(tgt);
    frame.ui.focus.value = focus = d + 4; mm = 50; aperture();
  }
  canvas.addEventListener('pointermove', (e) => { if (mode === 'window' && !look.live) { look.x = (e.clientX / innerWidth - 0.5) * 1.5; look.y = (0.5 - e.clientY / innerHeight) * 0.5; } });

  // ---- input ----
  let drag = null;
  const pointers = new Map();
  let pinch = 0;
  const takeOver = () => { chase = null; if (mode === 'drift') { api.setMode('still'); } cancel(); idle = 0; };
  // One rule everywhere: the scene follows the hand. In front of the glass it turns round the spot that was grabbed; inside the
  // tank the eye itself turns, just as fast as the picture is pulled. Which of the two holds is settled when the hand goes down.
  const Y = new Vector3(0, 1, 0), grip = new Vector3(), spin = { x: 0, y: 0, at: 0 };
  let within = false;
  const perPixel = () => (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
  /** The spot under the cursor: rock, wood, ground, or else the middle of the tank along that line. */
  function spot(x, y, out) {
    out.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    fwd.copy(out);
    const o = camera.position;
    for (let d = 0.3, i = 0; i < 160 && d < 95; i++) {
      v.copy(o).addScaledVector(fwd, d);
      if (inTank(v)) {
        const s = Math.min(world.solid(v.x, v.y, v.z), v.y - world.ground.bed(v.x, v.z));
        if (s < 0.06) return out.copy(v);
        d += Math.max(0.08, s * 0.8);
      } else d += 0.4;
    }
    const s = Math.max(1.5, v.set(0, 4.5, 0).sub(o).dot(fwd));
    return out.copy(o).addScaledVector(fwd, inTank(o) ? Math.min(s, 6) : s).clamp(v.set(-HALF.x, 0, -HALF.z), new Vector3(HALF.x, TANK.h, HALF.z));
  }
  function grab(x, y) {
    within = inTank(wantP); spin.x = spin.y = 0;
    spot(x, y, grip);
    const d = wantP.distanceTo(grip);
    // From far away the whole tank turns like something on a table, not round one of its ends.
    if (!within) grip.lerp(v.set(0, 5, 0), Math.min(0.85, Math.max(0, (d - 10) / 25)));
    // The point looked at lies as deep as the spot held. Moving it along the line of sight does not change the picture.
    basis(); wantT.copy(wantP).addScaledVector(fwd, Math.max(1.5, d));
  }
  const turn = (dx, dy) => {
    basis();
    const pitch = Math.asin(Math.min(1, Math.max(-1, fwd.y))), k = within ? perPixel() : 0.0034, lim = within ? [-1.35, 1.35] : [-1.4, 0.45];
    const a = within ? dx * k : -dx * k, b = Math.min(lim[1], Math.max(lim[0], pitch + (within ? dy : -dy) * k)) - pitch;
    if (within) { wantT.sub(wantP).applyAxisAngle(right, b).applyAxisAngle(Y, a).add(wantP); return; }
    const tilt = (q) => q.sub(grip).applyAxisAngle(right, b).applyAxisAngle(Y, a).add(grip);
    tilt(wantP); tilt(wantT);
    // Never into the glass or the ground by turning: slide outwards along the line from the spot held.
    v.copy(wantP).sub(grip).normalize();
    for (let i = 0; i < 60 && (Math.abs(wantP.x) < HALF.x + 0.6 && Math.abs(wantP.z) < HALF.z + 0.6 && wantP.y < TANK.h + 0.6); i++) { wantP.addScaledVector(v, 0.2); wantT.addScaledVector(v, 0.2); }
  };
  const basis = () => { fwd.copy(wantT).sub(wantP).normalize(); right.crossVectors(fwd, v.set(0, 1, 0)).normalize(); up.crossVectors(right, fwd); };
  const pan = (dx, dy) => { basis(); const k = wantP.distanceTo(wantT) * perPixel(); v.copy(right).multiplyScalar(-dx * k).addScaledVector(up, dy * k); wantP.add(v); wantT.add(v); };
  // Towards the spot under the cursor, and through the glass when it lies in the water. Away again, straight back along the same line.
  const dolly = (k, x = innerWidth / 2, y = innerHeight / 2) => {
    spot(x, y, grip);
    const d = Math.max(0.5, wantP.distanceTo(grip)), step = k < 1 ? Math.min(d * (1 - k), Math.max(0, d - 1.4)) : Math.min(6, Math.max(0.15, d * (1 - 1 / k))) * -1;
    v.copy(grip).sub(wantP).normalize().multiplyScalar(step); wantP.add(v); wantT.add(v);
    if (wantP.length() > 48) { v.copy(wantP); wantP.setLength(48); wantT.add(wantP).sub(v); }
  };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); drag = { pan: e.button === 2 || e.shiftKey, moved: 0, held: false }; pinch = 0; spin.x = spin.y = 0; });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p || mode === 'window') return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < 4) return;
    takeOver(); smooth = 14;
    if (!drag.held) { drag.held = true; wantP.copy(pos); wantT.copy(tgt); wantMm = mm; grab(e.clientX, e.clientY); }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) dolly(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; pan(dx / 2, dy / 2);
    } else if (drag.pan) pan(dx, dy); else {
      turn(dx, dy);
      const now = performance.now(), dt = Math.max(4, now - spin.at) / 1000, w = Math.min(1, dt * 14); spin.at = now;
      spin.x += (dx / dt - spin.x) * w; spin.y += (dy / dt - spin.y) * w;
    }
  });
  let tap = { at: 0, x: 0, y: 0 };
  const endPointer = (e) => { pointers.delete(e.pointerId); if (performance.now() - spin.at > 70) spin.x = spin.y = 0; 
    if (!drag || drag.moved >= 4 || e.type !== 'pointerup') return;
    const now = performance.now(), twice = now - tap.at < 340 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30;
    tap = { at: twice ? 0 : now, x: e.clientX, y: e.clientY };
    if (twice && mode !== 'window') api.view('home'); else api.onTap?.(e);
  };
  canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (mode === 'window') return; takeOver(); smooth = 7; spin.x = spin.y = 0; dolly(Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.0022), e.clientX, e.clientY); }, { passive: false });
  addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.target.closest?.('input')) keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

  const api = {
    onTap: null, onMode: null, onCut: null,
    blink(fn) { if (!fading) curtain(700, fn); },
    get mode() { return mode; }, get following() { return chase?.a ?? null; }, get inside() { return inTank(pos); }, target: tgt,
    /** Where the viewer's head is, in screen heights from the middle of the screen; z as a change of distance. Used by head tracking. */
    look,
    setMode(m) {
      if (m === mode) return;
      const was = mode; mode = m; shot = chase = null; cancel();
      if (m === 'drift') nextShot();
      else if (m === 'window') { eyeSet = false; look.x = look.y = look.z = 0; paused = true; curtain(700, () => { paused = false; frame.reset(); }); }
      else if (was === 'window') jump(load('hero'));
      api.onMode?.(m);
    },
    /** Glide to a named view; cut when asked or when the way would lead through things. */
    view(name, cut = false) {
      const s = load(name);
      if (mode !== 'still') api.setMode('still');
      cancel(); chase = null; spin.x = spin.y = 0;
      if (cut) { jump(s); return; }
      let far = inTank(s.p) !== inTank(pos);
      for (let i = 1; i < 24 && !far; i++) { v.lerpVectors(pos, s.p, i / 24); far = inTank(v) !== inTank(pos) || (inTank(v) && world.solid(v.x, v.y, v.z) < 0.15); }
      if (far) { curtain(450, () => jump(s)); return; }
      wantP.copy(s.p); wantT.copy(s.t); wantMm = s.mm; wantFocus = s.f; smooth = 1.6;
    },
    /** Goes to an animal and stays with it. `seen(out)` gives the place where it appears. */
    follow(a, seen) {
      if (mode !== 'still') api.setMode('still');
      cancel(); spin.x = spin.y = 0; wantP.copy(pos); wantT.copy(tgt); wantMm = mm;
      const c = { a, seen, side: 1, axis: 'z', lean: 0, in: inTank(pos) && pos.y < WATER_Y && a.y < WATER_Y, from: new Vector3() };
      if (c.in) c.from.copy(pos).sub(a).setY(Math.max(0.15, Math.min(0.8, pos.y - a.y))).normalize();
      else { // from the pane one already stands at, the front one if in doubt
        if (Math.abs(pos.x) - HALF.x > Math.max(0, Math.abs(pos.z) - HALF.z)) c.axis = 'x';
        c.side = c.axis === 'z' && pos.z > -HALF.z ? 1 : Math.sign(pos[c.axis]); const o = c.axis === 'z' ? 'x' : 'z'; c.lean = Math.max(-2, Math.min(2, (pos[o] - a[o]) * 0.3));
        let through = false; for (let i = 1; i < 24 && !through; i++) through = inTank(v.lerpVectors(pos, stand(c, up), i / 24));
        if (through) { curtain(450, () => { chase = c; stand(c, wantP); seen(wantT); jump({ p: wantP.clone(), t: wantT.clone(), mm: 95 }); smooth = 1.2; }); return; }
      }
      chase = c; smooth = 1.2;
    },
    /** The opening shot again, as on a first visit. */
    restart() { if (mode !== 'drift') api.setMode('drift'); cancel(); begun = false; shot = null; curtain(700, nextShot); },
    lens(x) { wantMm = x; },
    /** Where the camera stands, to stand there again: see share.js. A drift or a chase is caught as it is at this moment. */
    where: () => (mode === 'window' ? 'window' : { p: pos.toArray(), t: tgt.toArray(), mm }),
    /** Drifts on from here, without a cut. */
    wander() { held = true; api.setMode('drift'); held = false; },
    /** Stands there at once and stays. A later drift goes on from here. */
    place({ p, t, mm }) { if (mode !== 'still') api.setMode('still'); cancel(); chase = null; begun = true; jump({ p: new Vector3(...p), t: new Vector3(...t), mm }); wantFocus = focus = pickFocus(); },
    /** For stills: focus without moving. */
    settle(dt) { autofocus(dt); focus = wantFocus; frame.ui.focus.value = focus; aperture(); },
    update(dt) {
      if (mode === 'window' && !paused) { windowed(dt); return; }
      if (mode === 'drift' && (keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') || keys.has('KeyQ') || keys.has('KeyE'))) takeOver();
      if (mode === 'drift') { if (!fading || shot) direct(dt); } else {
        const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), h = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
        if (f || s || h) {
          cancel(); chase = null;
          basis(); smooth = 5;
          const sp = (inTank(wantP) ? 2.2 : 9) * dt;
          v.copy(fwd).multiplyScalar(f * sp).addScaledVector(right, s * sp); v.y += h * sp;
          wantP.add(v); wantT.add(v);
        }
        if (chase && !fading) stalk(dt);
        // Let go in motion and it glides out.
        if (!pointers.size && Math.abs(spin.x) + Math.abs(spin.y) > 6) { const e = Math.exp(-dt * 5); turn(Math.max(-900, Math.min(900, spin.x)) * dt * 0.6, Math.max(-900, Math.min(900, spin.y)) * dt * 0.6); spin.x *= e; spin.y *= e; }
        // Nobody gets lost in the dark: only when no part of the tank is in the picture any more does it drift back in.
        if (!pointers.size && !inTank(wantP)) {
          basis(); const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect; let seen = false;
          for (let i = 0; i < 27 && !seen; i++) { v.set((i % 3 - 1) * HALF.x, (Math.floor(i / 3) % 3) * TANK.h / 2, (Math.floor(i / 9) - 1) * HALF.z).sub(wantP); const z = v.dot(fwd); seen = z > 0 && Math.abs(v.dot(right)) < z * tx && Math.abs(v.dot(up)) < z * ty; }
          if (!seen) wantT.lerp(v.set(0, 5, 0), 1 - Math.exp(-dt * 0.8));
        }
        right.copy(wantP); keepClear(wantP); wantT.add(right.subVectors(wantP, right));
      }
      const k = 1 - Math.exp(-dt * (mode === 'drift' ? 4 : smooth));
      pos.lerp(wantP, k); tgt.lerp(wantT, k); mm += (wantMm - mm) * k;
      autofocus(dt);
      focus += (wantFocus - focus) * (1 - Math.exp(-dt * 2.5));
      camera.position.copy(pos);
      // Idle breath: a hand-held millimetre, not a wobble.
      camera.fov = fovOf(mm) * (camera.aspect < 1.5 ? Math.min(2.2, 1.5 / camera.aspect) : 1);
      // Tall screens: past a point a wider lens only distorts, so step back instead.
      const back = 1.5 / camera.aspect / 2.2;
      if (back > 1 && !inTank(pos)) camera.position.sub(tgt).multiplyScalar(back).add(tgt);
      camera.lookAt(tgt); camera.updateProjectionMatrix();
      frame.ui.focus.value = focus;
      aperture();
    },
  };
  api.view('hero', true);
  return api;
}
