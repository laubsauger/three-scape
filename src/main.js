import { WebGPURenderer, Scene, PerspectiveCamera, PCFShadowMap, NoToneMapping, LinearSRGBColorSpace, HalfFloatType } from 'three/webgpu';
import { pmremTexture } from 'three/tsl';
import { TIERS, LAYER } from './config.js';
import { U } from './core/env.js';
import { createWater } from './core/water.js';
import { createGlass } from './core/glass.js';
import { createLights } from './core/lights.js';
import { createFrame } from './core/frame.js';
import { buildWorld } from './scene/world.js';
import { createRig } from './ui/camera.js';
import { createUI } from './ui/ui.js';
import { createSound } from './ui/sound.js';
import layout from './scene/layout.js';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector('#view');
if (!navigator.gpu) { document.body.classList.add('no-gpu'); throw new Error('WebGPU is not available'); }
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) { document.body.classList.add('no-gpu'); throw new Error('No WebGPU adapter'); }
const broken = (e) => { if (!window.__dio?.ready) document.querySelector('#step').textContent = `The tank could not be filled: ${e.reason?.message ?? e.message ?? 'unknown error'}`; };
addEventListener('error', broken); addEventListener('unhandledrejection', broken);
const shotMode = q.has('shot');
const mobile = matchMedia('(pointer: coarse)').matches;
const wanted = q.get('tier') || (!shotMode && localStorage.dioTier) || (mobile ? 'medium' : adapter.info.vendor === 'intel' ? 'medium' : 'ultra');
const tierName = Object.hasOwn(TIERS, wanted) ? wanted : 'high';
const tier = { ...TIERS[tierName], name: tierName };
const lim = adapter.limits;
// Screens with headroom show glints and lamp light brighter than white. ?hdr=0 or ?hdr=1 overrides.
const hdr = q.has('hdr') ? q.get('hdr') !== '0' : !shotMode && matchMedia('(dynamic-range: high)').matches;
const renderer = new WebGPURenderer({
  canvas, antialias: false, powerPreference: 'high-performance', trackTimestamp: q.has('gpu'), ...(hdr && { outputType: HalfFloatType }),
  requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(32, lim.maxSampledTexturesPerShaderStage), maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize },
});
await renderer.init();
// A lost graphics device cannot be revived in place. Start over, but give up when it keeps happening.
renderer.onDeviceLost = (info) => {
  console.error('graphics device lost', info?.message);
  const recent = JSON.parse(sessionStorage.dioLost ?? '[]').filter((t) => Date.now() - t < 600000);
  if (recent.length >= 3) { document.querySelector('#load').classList.remove('done'); document.querySelector('#step').textContent = 'The graphics driver keeps stopping. Reload to try again.'; return; }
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
lights.setHour(Number(q.get('hour') ?? 13));
const env = (dir, rough) => pmremTexture(lights.env, dir, rough);
scene.environment = lights.env;
scene.environmentIntensity = 0.35;

const water = createWater(renderer, tier);
scene.add(water.mesh(env));
const world = await buildWorld({ renderer, scene, layout, tier, lights, water, env }, (n) => { const t = { hardscape: 'Setting stone and wood', aquatic: 'Planting the bed', emersed: 'Greening the bank', life: 'Waking the fish', atmos: 'Letting the water settle' }[n]; if (t) document.querySelector('#step').textContent = t; });
const frame = createFrame({ renderer, scene, camera, tier, water, lights, culler: world.culler });
water.uni.mirror.value = frame.targets.mirror.texture;
scene.add(createGlass({ env, fresnel: water.fresnel, mirrorTex: water.uni.mirror }));

const veil = document.querySelector('#veil');
frame.ui.headroom.value = hdr ? 1 : 0;
const rig = createRig({ camera, canvas, world, layout, frame, veil: (on) => veil.classList.toggle('on', on) });
const sound = createSound();
const ui = createUI({ rig, world, lights, camera, canvas, sound, tierName });
let manual = shotMode, scale = 1, ratio = 0;
function setView(name) { rig.view(name, true); rig.update(0); }
function resize() {
  ratio = devicePixelRatio;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * tier.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frame.reset();
}
addEventListener('resize', resize); resize(); setView(q.get('view') || 'hero');

// Hold the frame rate by trading resolution, slowly enough that nobody sees it happen. If a smaller picture is not
// faster, the display itself sets the pace (50 Hz, power saving): give the resolution back and accept that pace.
let budget = 18.8, slow = 0, calm = 0, wait = 60, trial = null;
function setScale(s) { scale = s; frame.ui.scale = tier.scale * s; slow = calm = 0; }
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

let last = performance.now(), ms = 16, n = 0;
const load = document.querySelector('#load');
renderer.setAnimationLoop((now) => {
  const raw = now - last, dt = Math.min(0.05, Math.max(0, raw / 1000)); last = now;
  if (raw < 400) ms += (raw - ms) * 0.05;
  U.time.value += dt; U.dt.value = dt;
  if (!manual) { ui.update(dt, now); rig.update(dt); } else rig.settle(dt);
  water.update(dt);
  world.update(dt, camera);
  frame.ui.exposure.value = lights.exposure * 0.72; frame.ui.night.value = lights.night; frame.ui.balance.value.copy(lights.balance);
  frame.render();
  n++;
  if (!shotMode && n > 120) pace(dt);
  if (devicePixelRatio !== ratio) resize();
  if (U.time.value > 10800) rig.blink(rewind);
  if (n === 8) { window.__dio.ready = true; load.classList.add('done'); if (shotMode) load.remove(); else if (!q.has('still')) rig.setMode('drift'); }
});
if (shotMode) { document.body.classList.add('bare'); load.style.transition = 'none'; }
window.__dio = {
  scene,
  ready: false, setView, setHour: (h) => lights.setHour(h), U, camera, renderer, world, water, lights, frame, rig, ui,
  stats: () => ({ fps: +(1000 / ms).toFixed(1), calls: renderer.info.render.drawCalls, tris: renderer.info.render.triangles, scale }),
};
