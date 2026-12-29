import { WebGPURenderer, Scene, PerspectiveCamera, PCFShadowMap, NoToneMapping, LinearSRGBColorSpace, HalfFloatType } from 'three/webgpu';
import { pmremTexture } from 'three/tsl';
import { TIERS, LAYER } from './config.js';
import { U } from './core/env.js';
import { createWater } from './core/water.js';
import { createGlass } from './core/glass.js';
import { compileInBackground } from './core/pipelines.js';
import { createTouch } from './core/touch.js';
import { createLights } from './core/lights.js';
import { createFrame } from './core/frame.js';
import { buildWorld } from './scene/world.js';
import { createRig } from './ui/camera.js';
import { createOpening } from './ui/opening.js';
import { createUI } from './ui/ui.js';
import { createSound } from './ui/sound.js';
import { createTanks } from './ui/tanks.js';
import { SCAPE as layout } from './scapes/index.js';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector('#view');
const opening = createOpening(), noGpu = 'This tank needs a browser with WebGPU, such as a current Chrome, Edge or Safari.';
if (!navigator.gpu) { opening.fail(noGpu); throw new Error('WebGPU is not available'); }
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) { opening.fail(noGpu); throw new Error('No WebGPU adapter'); }
const MISSING = /imported module|module script|light bake|preload/i; // a part that is no longer there, see index.html
const broken = (e) => { if (!window.__dio?.ready && !(MISSING.test(e.reason?.message ?? e.message) && window.again())) opening.fail('The tank could not be filled. Reload the page to try again.'); };
addEventListener('error', broken); addEventListener('unhandledrejection', broken);
const shotMode = q.has('shot');
const mobile = matchMedia('(pointer: coarse)').matches;
const wanted = q.get('tier') || (!shotMode && localStorage.dioTier) || (mobile ? 'medium' : adapter.info.vendor === 'intel' ? 'medium' : 'ultra');
const tierName = Object.hasOwn(TIERS, wanted) ? wanted : 'high';
const tier = { ...TIERS[tierName], name: tierName };
const lim = adapter.limits;
// Screens with headroom show glints and lamp light brighter than white. ?hdr=0 or ?hdr=1 overrides.
const hdr = q.has('hdr') ? q.get('hdr') !== '0' : !shotMode && matchMedia('(dynamic-range: high)').matches;
const veil = document.querySelector('#veil'), caption = document.querySelector('#caption');
const renderer = new WebGPURenderer({
  canvas, antialias: false, powerPreference: 'high-performance', trackTimestamp: q.has('gpu'), ...(hdr && { outputType: HalfFloatType }),
  requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(32, lim.maxSampledTexturesPerShaderStage), maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize },
});
await renderer.init();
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
layout.look?.(U, lights); lights.setHour(Number(q.get('hour') ?? layout.hour ?? 13));
const env = (dir, rough) => pmremTexture(lights.env, dir, rough);
scene.environment = lights.env;
scene.environmentIntensity = 0.35;

const water = createWater(renderer, tier);
scene.add(water.mesh(env));
// How the time to the first picture is shared out, in seconds on a current laptop. The line of light follows this plan,
// and its pace follows how fast this computer has really been so far.
const PLAN = [
  ['hardscape', 4.2, 'Stones and driftwood are finding their place.'], ['aquatic', 1.4, 'The plants are taking root.'], ['emersed', 1.4], ['life', 1, 'The fish are waking up.'], ['atmos', 0.6],
  ['light', 1.6, 'The lamps are warming up.'], ['frames', 2.4], ['shaders', 8, 'The water is settling. Almost there.'],
], whole = PLAN.reduce((a, x) => a + x[1], 0), began = performance.now();
/** Step `name` has begun; `share` of it is known to be done. */
function stage(name, share = 0) {
  const i = PLAN.findIndex((x) => x[0] === name), [, cost, words] = PLAN[i], done = PLAN.slice(0, i).reduce((a, x) => a + x[1], 0), pace = done ? Math.min(6, Math.max(0.3, (performance.now() - began) / 1000 / done)) : 1;
  opening.progress((done + cost * Math.min(0.97, share + 0.6 * (1 - share) + (share ? 0 : 0.35))) / whole, cost * pace * (1 - share));
  if (words && !share) opening.say(words);
}
const world = await buildWorld({ renderer, scene, layout, tier, lights, water, env }, (n) => stage(n));
world.touch = createTouch(renderer);
const frame = createFrame({ renderer, scene, camera, tier, water, lights, culler: world.culler });
water.uni.mirror.value = frame.targets.mirror.texture; water.uni.depth.value = frame.targets.main.depthTexture; water.uni.shafts.value = frame.targets.vol.texture; water.uni.mirrorDepth.value = frame.targets.mirror.depthTexture;
scene.add(createGlass({ env, fresnel: water.fresnel, mirrorTex: water.uni.mirror, beams: water.beams }));

frame.ui.headroom.value = hdr ? 1 : 0;
const rig = createRig({ camera, canvas, world, layout, frame, veil: (on) => veil.classList.toggle('on', on) });
const sound = createSound();
createTanks();
const ui = createUI({ rig, world, lights, camera, canvas, sound, tierName, frame });
let manual = shotMode, scale = 1, ratio = 0;
function setView(name) { rig.view(name, true); rig.update(0); }
// The scene is drawn small and jittered, and the filter builds it up at the pixels of the display. What is drawn grows only up to 1.5 per point.
const share = () => tier.scale * Math.min(devicePixelRatio, 1.5) / Math.min(devicePixelRatio, 2);
function resize() {
  ratio = devicePixelRatio;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * tier.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false); frame.ui.scale = share() * scale;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frame.reset();
}
addEventListener('resize', resize); resize(); setView(q.get('view') || (shotMode ? 'hero' : 'home'));

// Hold the frame rate by trading resolution, slowly enough that nobody sees it happen. If a smaller picture is not
// faster, the display itself sets the pace (50 Hz, power saving): give the resolution back and accept that pace.
let budget = 18.8, slow = 0, calm = 0, wait = 60, trial = null;
function setScale(s) { scale = s; frame.ui.scale = share() * s; slow = calm = 0; }
function pace(dt) {
  if (trial && (trial.t += dt) > 4) {
    if (ms > trial.ms * 0.95 && ms > budget) { if (scale > 0.75) { setScale(scale * 0.85); trial.t = 0; return; } budget = trial.ms * 1.12; setScale(trial.scale); }
    trial = null;
  }
  slow = ms > budget ? slow + dt : 0; calm = ms < budget * 0.93 ? calm + dt : 0;
  if (!trial && slow > 2.5 && scale > 0.62) { if (scale < 1) wait = Math.min(1800, wait * 2); trial = { ms, scale, t: 0 }; setScale(scale * 0.85); } else if (calm > wait && scale < 1) setScale(Math.min(1, scale / 0.85));
}
// Shader time is a 32-bit float: after hours its steps grow coarse. Start it over at a camera cut, where nobody can tell.
const rewind = () => { U.time.value = 0; water.rewind(); frame.reset(); };
rig.onCut = () => { if (U.time.value > 3600) rewind(); };

// Only from here on: textures baked while the world was built are drawn once, and must not miss their pipeline.
const pipelines = compileInBackground(renderer.backend.device);
let dark = 0, last = performance.now(), ms = 16, n = 0, still = 0, asked = 0, told = 0;
stage('frames');
renderer.setAnimationLoop((now) => {
  const raw = now - last, dt = Math.min(0.05, Math.max(0, raw / 1000)); last = now;
  if (raw < 400) ms += (raw - ms) * 0.05;
  // The first frames ask for every pipeline. Then wait for them, and only then show the tank.
  if (still === 0 && n >= 8) { if (!asked) { asked = pipelines.waiting || 1; stage('shaders'); }
    if (pipelines.waiting) { const x = 1 - pipelines.waiting / asked; if (x > told + 0.08) { told = x; stage('shaders', x); } return; }
    opening.progress(1, 0.3); if (!shotMode && !q.has('still')) rig.setMode('drift'); still = n; frame.reset(); }
  U.time.value += dt; U.dt.value = dt;
  if (!manual) { ui.update(dt, now); rig.update(dt); } else rig.settle(dt);
  water.update(dt);
  world.update(dt, camera); world.touch.update(dt);
  // Under water at night the eye adapts to the dark.
  dark += ((rig.inside ? lights.night * 0.8 : 0) - dark) * (1 - Math.exp(-dt * 1.2));
  frame.ui.exposure.value = lights.exposure * 0.72 * (1 + dark); frame.ui.night.value = lights.night; frame.ui.balance.value.copy(lights.balance);
  frame.render();
  n++;
  if (!shotMode && n > 160) pace(dt);
  if (devicePixelRatio !== ratio) resize();
  if (U.time.value > 10800) rig.blink(rewind);
  if (still && n === still + 6) { window.__dio.ready = true; opening.done(shotMode); }
});
if (shotMode) document.body.classList.add('bare');
window.__dio = {
  scene,
  ready: false, setView, setHour: (h) => lights.setHour(h), U, camera, renderer, world, water, lights, frame, rig, ui, sound,
  stats: () => ({ fps: +(1000 / ms).toFixed(1), calls: renderer.info.render.drawCalls, tris: renderer.info.render.triangles, scale,
    // Drawn is what the graphics chip really works out; the filter builds the picture up from it. The governor is testing a smaller one, holding one, or idle.
    drawn: [canvas.width, canvas.height].map((x) => Math.round(x * frame.ui.scale)), screen: [innerWidth, innerHeight].map((x) => Math.round(x * devicePixelRatio)), governor: trial ? 'trying' : scale < 0.999 ? 'lowered' : 'idle', tier: tierName }),
};
