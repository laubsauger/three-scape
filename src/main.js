import { WebGPURenderer, Scene, PerspectiveCamera, PCFShadowMap, NoToneMapping, LinearSRGBColorSpace, HalfFloatType } from 'three/webgpu';
import { pmremTexture, positionWorld } from 'three/tsl';
import { skyDown } from './core/medium.js';
import { TIERS, LAYER } from './config.js';
import { U, setWater } from './core/env.js';
import { createWater } from './core/water.js';
import { createGlass } from './core/glass.js';
import { compileInBackground } from './core/pipelines.js';
import { createWarm } from './core/warm.js';
import { createTouch } from './core/touch.js';
import { createLights } from './core/lights.js';
import { createFrame } from './core/frame.js';
import { buildWorld } from './scene/world.js';
import { createRig } from './ui/camera.js';
import { createOpening } from './ui/opening.js';
import { createUI } from './ui/ui.js';
import { createSound } from './ui/sound.js';
import { store, recall, shared } from './ui/look.js';
import { honourBlendModes } from './core/material.js';
import { createTanks } from './ui/tanks.js';
import { SCAPE as layout } from './scapes/index.js';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector('#view');
const sound = createSound(), opening = createOpening(sound), noGpu = 'This is a picture of the tank. A current Chrome, Edge or Safari shows it alive.';
const halt = new Promise(() => {}); // no error, just the picture
if (!navigator.gpu) { opening.fail(noGpu, true); await halt; }
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) { opening.fail(noGpu, true); await halt; }
const MISSING = /imported module|module script|light bake|preload/i; // a part that is no longer there, see index.html
const broken = (e) => { if (!window.__dio?.ready && !(MISSING.test(e.reason?.message ?? e.message) && window.again())) opening.fail('The tank could not be filled. Reload the page to try again.'); };
addEventListener('error', broken); addEventListener('unhandledrejection', broken);
const shotMode = q.has('shot');
const mobile = matchMedia('(pointer: coarse)').matches;
// Which level of detail: asked for in the address, chosen in the settings, or found out by itself. A level whose loading ended in a crash
// (phones close a page that takes too much memory) is not tried again, and one that ran too slowly is left alone for a day.
const LEVELS = ['low', 'medium', 'high', 'ultra'], below = (t) => LEVELS[Math.max(0, LEVELS.indexOf(t) - 1)];
const known = (t) => (LEVELS.includes(t) ? t : null), forget = (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } };
const eased = (t) => store('localStorage', 'dioEased', JSON.stringify([t, Date.now()]));
if (mobile && !shotMode && known(recall('localStorage', 'dioTrying'))) { eased(below(recall('localStorage', 'dioTrying'))); forget('dioTier'); }
const [easy, since] = (() => { try { return JSON.parse(recall('localStorage', 'dioEased')) ?? []; } catch { return []; } })();
const chosen = q.has('tier') ? known(q.get('tier')) ?? 'high' : shotMode ? null : known(recall('localStorage', 'dioTier'));
const tierName = chosen ?? ((!shotMode && Date.now() - since < 864e5 && known(easy)) || (mobile || adapter.info.vendor === 'intel' ? 'medium' : 'ultra'));
if (mobile && !shotMode) { store('localStorage', 'dioTrying', tierName); addEventListener('pagehide', () => forget('dioTrying')); }
const tier = { ...TIERS[tierName], name: tierName };
const lim = adapter.limits;
// Screens with headroom show glints and lamp light brighter than white. ?hdr=0 or ?hdr=1 overrides.
const hdr = q.has('hdr') ? q.get('hdr') !== '0' : !shotMode && matchMedia('(dynamic-range: high)').matches;
const veil = document.querySelector('#veil'), caption = document.querySelector('#caption');
const renderer = new WebGPURenderer({
  canvas, antialias: false, powerPreference: 'high-performance', trackTimestamp: q.has('gpu'), ...(hdr && { outputType: HalfFloatType }),
  requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(32, lim.maxSampledTexturesPerShaderStage), maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize },
});
await renderer.init(); honourBlendModes(renderer);
// A lost graphics device cannot be revived in place. Start over, but give up when it keeps happening.
renderer.onDeviceLost = (info) => {
  console.error('graphics device lost', info?.message);
  const recent = JSON.parse(sessionStorage.dioLost ?? '[]').filter((t) => Date.now() - t < 600000);
  if (recent.length >= 3) { veil.classList.add('on'); document.body.classList.remove('opening'); caption.classList.add('on', 'must'); caption.textContent = 'The graphics driver keeps stopping. Reload to try again.'; return; }
  sessionStorage.dioLost = JSON.stringify([...recent, Date.now()]);
  setTimeout(() => location.reload(), 1500);
};
renderer.toneMapping = NoToneMapping;
renderer.outputColorSpace = LinearSRGBColorSpace; // the film stage writes sRGB itself
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const scene = new Scene();
const camera = new PerspectiveCamera(27, 1, 0.12, 260);
const lights = createLights(renderer, tier);
scene.add(lights.group);
setWater(layout.chemistry); layout.look?.(U, lights); lights.setHour(shared.hour ?? layout.hour ?? 13);
const env = (dir, rough) => pmremTexture(lights.env, dir, rough);
scene.environment = lights.env; scene.environmentNode = pmremTexture(lights.env).mul(skyDown(positionWorld)); // mirrored light has come down through the water as well
scene.environmentIntensity = 0.35;

const water = createWater(renderer, tier);
scene.add(water.mesh(env));
// How the time to the first picture is shared out, in seconds on a current laptop. The line of light follows this plan,
// and its pace follows how fast this computer has really been so far.
const PLAN = [
  ['hardscape', 3.4, 'Stones and driftwood are finding their place.'], ['aquatic', 2.5, 'The plants are taking root.'], ['emersed', 2.6], ['life', 1.8, 'The fish are waking up.'], ['atmos', 1.3],
  ['light', 0.9, 'The lamps are warming up.'], ['frames', 0.5], ['shaders', 4, 'The water is settling. Almost there.'],
], whole = PLAN.reduce((a, x) => a + x[1], 0), began = performance.now();
/** Step `name` has begun; `share` of it is known to be done. */
function stage(name, share = 0) {
  const i = PLAN.findIndex((x) => x[0] === name), [, cost, words] = PLAN[i], done = PLAN.slice(0, i).reduce((a, x) => a + x[1], 0), pace = done ? Math.min(6, Math.max(0.3, (performance.now() - began) / 1000 / done)) : 1;
  opening.progress((done + cost * Math.min(0.97, share + 0.6 * (1 - share) + (share ? 0 : 0.35))) / whole, cost * pace * (1 - share));
  if (words && !share) opening.say(layout.words?.[name] ?? words);
}
let world = null;
const frame = createFrame({ renderer, scene, camera, tier, water, lights, culler: { prepare: (...a) => world?.culler.prepare(...a) } });
water.uni.mirror.value = frame.targets.mirror.texture; water.uni.depth.value = frame.targets.main.depthTexture; water.uni.shafts.value = frame.targets.vol.texture; water.uni.mirrorDepth.value = frame.targets.mirror.depthTexture;
scene.add(createGlass({ env, fresnel: water.fresnel, mirrorTex: water.uni.mirror, beams: water.beams }));

frame.ui.headroom.value = hdr ? 1 : 0;
let scale = 1, ratio = 0;
// The scene is drawn small and jittered, and the filter builds it up at the pixels of the display. What is drawn grows only up to 1.5 per point.
// Small screens and low levels still get a picture worth looking at: one drawn pixel per point, or half a million in all.
// A tank that is light to draw may ask for more pixels: layout.detail.
const share = () => Math.min(1, Math.max(tier.scale * (layout.detail ?? 1) * Math.min(devicePixelRatio, 1.5) / Math.min(devicePixelRatio, 2), Math.sqrt(Math.min(5e5, innerWidth * innerHeight) / (innerWidth * innerHeight)) / (Math.min(devicePixelRatio, 2) * tier.pixelRatio)));
function resize() {
  ratio = devicePixelRatio;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * tier.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false); frame.ui.scale = share() * scale;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frame.reset();
}
addEventListener('resize', resize); resize();
// Pipelines take longest of all on a first visit, so each part of the tank asks for its own as soon as it stands.
const pipelines = compileInBackground(renderer.backend.device);
camera.position.set(2, 5, 30); camera.lookAt(0, 4, 0);
const warm = createWarm({ scene, frame, lights, pipelines }); warm();
world = await buildWorld({ renderer, scene, layout, tier, lights, water, env, warm }, (n) => stage(n));
world.touch = createTouch(renderer);
frame.ground = world.life?.agents.filter((a) => a.grounded || a.species === 'cory' || a.species === 'kuhli') ?? [];
const rig = createRig({ camera, canvas, world, layout, frame, veil: (on) => veil.classList.toggle('on', on) });
createTanks(sound);
// More than about 40 frames a second shows little that is new in a calm tank and heats the device. So it draws on every second or third refresh, whatever divides
// the rate of this screen evenly (120 to 40, 60 to 30, 50 stays): frames that come at an uneven beat look worse than fewer. Who wants more can ask for 60.
const gaps = []; let tick = 0, beat = 1000 / 60, every = 1;
function aim() {
  const off = (k) => Math.abs(1000 / (beat * k) - goal); every = 1;
  for (let k = 2; 1000 / (beat * k) > 29; k++) if (off(k) < off(every)) every = k;
}
let goal = 40; // frames a second, see listen()
const ui = createUI({ smooth: (on) => { goal = on ? 60 : 40; gaps.length = 0; aim(); }, rig, world, lights, camera, canvas, sound, tierName, auto: !chosen, frame });
let manual = shotMode;
function setView(name) { rig.view(name, true); rig.update(0); }
setView(q.get('view') || (shotMode ? 'hero' : 'home')); if (shared.cam?.p) { rig.place(shared.cam); rig.update(0); }

// A sharp picture at 30 frames is calmer than a blurred one at 60: resolution is given up late, never far, and comes back soon
// after a busy spell. Smaller tiers run on weaker machines and may go lower.
function listen(now) {
  gaps.push(now - tick); tick = now; if (gaps.length < 60) return;
  beat = Math.max(2, gaps.sort((a, b) => a - b)[12]); gaps.length = 0; // a busy frame makes some gaps longer, never shorter
  aim();
}
const FLOOR = tierName === 'ultra' ? 0.85 : 0.72;
let slow = 0, calm = 0, weary = 0, wait = 20, raised = false;
function setScale(s) { scale = s; frame.ui.scale = share() * s; slow = calm = 0; }
function pace(dt) {
  slow = ms > 36 ? slow + dt : 0; calm = ms < Math.max(27, every * beat * 1.04) ? calm + dt : 0;
  // At an even beat nobody can tell how much is left in reserve. So full sharpness is tried again, and more rarely each time it did not last.
  if (slow > 5 && scale * 0.85 >= FLOOR - 0.01) { if (raised) wait = Math.min(600, wait * 3); raised = false; setScale(scale * 0.85); }
  else if (calm > wait && scale < 1) { raised = true; setScale(Math.min(1, scale / 0.85)); }
  // Below 22 frames for a minute although nothing is left to give: the next visit starts one level lower.
  weary = ms > 45 && scale * 0.85 < FLOOR - 0.01 ? weary + dt : 0; if (weary > 60 && !chosen) { eased(below(tierName)); weary = -1e9; }
}
// Shader time is a 32-bit float: after hours its steps grow coarse. Start it over at a camera cut, where nobody can tell.
const rewind = () => { U.time.value = 0; water.rewind(); frame.reset(); };
rig.onCut = () => { if (U.time.value > 3600) rewind(); };

pipelines.background = true;
let dark = 0, last = performance.now(), ms = 16, n = 0, still = 0, asked = 0, told = 0;
stage('frames');
renderer.setAnimationLoop((now) => {
  if (!shotMode) { listen(now); if (still && now - last < (every - 0.5) * beat) return; }
  const raw = now - last, dt = Math.min(0.05, Math.max(0, raw / 1000)); last = now;
  if (raw < 400) ms += (raw - ms) * 0.05;
  // The first frames ask for every pipeline. Then wait for them, and only then show the tank.
  if (still === 0 && n >= 8) { if (!asked) { asked = pipelines.waiting || 1; stage('shaders'); }
    if (pipelines.waiting) { const x = 1 - pipelines.waiting / asked; if (x > told + 0.08) { told = x; stage('shaders', x); } return; }
    opening.progress(1, 0.3); if (shared.cam === 'window') rig.setMode('window'); else if (shared.cam && shared.drift) rig.wander(); else if (!shotMode && !q.has('still') && !shared.cam) rig.setMode('drift'); still = n; frame.reset(); }
  U.time.value += dt; U.dt.value = dt;
  if (!manual) { ui.update(dt, now); rig.update(dt); } else rig.settle(dt);
  water.update(dt * (layout.pace ?? 1)); // a heavy liquid on a small world takes its time
  world.update(dt, camera); world.touch.update(dt);
  // Under water at night the eye adapts to the dark.
  dark += ((rig.inside ? lights.night * 0.25 : 0) - dark) * (1 - Math.exp(-dt * 1.2));
  frame.ui.exposure.value = lights.exposure * 0.72 * (1 + dark); frame.ui.night.value = lights.night; frame.ui.vivid.value = lights.plant * (1 - lights.night) * 0.16; frame.ui.balance.value.copy(lights.balance);
  frame.render();
  n++;
  if (!shotMode && n > 160) pace(dt);
  if (devicePixelRatio !== ratio) resize();
  if (U.time.value > 10800) rig.blink(rewind);
  if (still && n === still + 6) { window.__dio.ready = true; forget('dioTrying'); opening.done(shotMode); }
});
if (shotMode) document.body.classList.add('bare');
window.__dio = {
  scene,
  ready: false, setView, setHour: (h) => lights.setHour(h), U, camera, renderer, world, water, lights, frame, rig, ui, sound,
  stats: () => ({ fps: +(1000 / ms).toFixed(1), limit: +(1000 / (every * beat)).toFixed(1), calls: renderer.info.render.drawCalls, tris: renderer.info.render.triangles, scale,
    // Drawn is what the graphics chip really works out; the filter builds the picture up from it. The governor holds a smaller one, or is idle.
    drawn: [canvas.width, canvas.height].map((x) => Math.round(x * frame.ui.scale)), screen: [innerWidth, innerHeight].map((x) => Math.round(x * devicePixelRatio)), governor: scale < 0.999 ? 'lowered' : 'idle', tier: tierName }),
};
