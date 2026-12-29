// Lamp rig, window, room environment and the day cycle.
import {
  DirectionalLight, SpotLight, Group, Mesh, BoxGeometry, SphereGeometry, PlaneGeometry, CylinderGeometry, MeshStandardNodeMaterial, MeshBasicNodeMaterial,
  Scene, PMREMGenerator, BackSide, Color, Vector3,
} from 'three/webgpu';
import { vec3, float, positionWorld, positionLocal, uniform, mix, smoothstep, abs, uv, fract, length, vec2, color } from 'three/tsl';
import { LAMPS, LAYER } from '../config.js';
import { U } from './env.js';
import { lampAt, lampPos, windowAt } from './medium.js';

const kelvin = (k, out = new Color()) => { // approximate black body, linear, normalised to luminance 1
  const t = k / 100;
  let r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  out.setRGB(Math.min(255, Math.max(0, r)) / 255, Math.min(255, Math.max(0, g)) / 255, Math.min(255, Math.max(0, b)) / 255, 'srgb');
  const l = 0.2126 * out.r + 0.7152 * out.g + 0.0722 * out.b;
  return out.multiplyScalar(1 / l);
};
// hour, lamp level, lamp K, window level, window K, sky fill, fill K, exposure
// At night the lamps burn low and warm: a lit tank in a dark room, never moonlit grey.
const DAY = [
  [0, 0.19, 3200, 0.02, 3300, 0.15, 5200, 3.1],
  [5.2, 0.19, 3200, 0.02, 3300, 0.15, 5200, 3.1],
  [6.6, 0.14, 3300, 0.42, 3900, 0.42, 9500, 2.2],
  [8.5, 0.45, 4000, 0.55, 3900, 0.35, 6300, 1.9],
  [11, 1, 4300, 0.14, 5200, 0.55, 5600, 1.62],
  [15, 1, 4200, 0.18, 4900, 0.55, 5600, 1.62],
  [17.5, 0.5, 3500, 0.5, 3300, 0.42, 5000, 1.8],
  [19.3, 0.14, 2900, 0.42, 2800, 0.2, 5800, 2.3],
  [21, 0.19, 3100, 0.03, 3300, 0.15, 5200, 2.9],
  [22.2, 0.19, 3200, 0.02, 3300, 0.15, 5200, 3.1],
  [24, 0.19, 3200, 0.02, 3300, 0.15, 5200, 3.1],
];

export function createLights(renderer, tier) {
  const group = new Group();
  // Three pendants. Each is a real spot light with its own shadow; medium.js shapes the light and sends it through the water.
  const lamps = lampPos.map((p, i) => {
    const l = new SpotLight(0xffffff, 1, 0, 0.82, 0.5, 0);
    l.position.copy(p); l.target.position.set(p.x * 0.96, 0, p.z);
    l.castShadow = true;
    l.shadow.mapSize.set(tier.shadow, tier.shadow);
    Object.assign(l.shadow.camera, { near: 4.6, far: 21 });
    l.shadow.camera.layers.set(LAYER.SHADOW);
    l.shadow.bias = -0.0002; l.shadow.normalBias = 0.012; l.shadow.radius = 1.7;
    l.shadow.autoUpdate = false;
    l.colorNode = Object.assign(() => U.keyColor.mul(lampAt[i](positionWorld)), { getCacheKey: () => i + 1 });
    group.add(l, l.target);
    return l;
  });

  const win = new DirectionalLight(0xffffff, 1);
  win.castShadow = true;
  win.shadow.mapSize.set(2048, 2048);
  Object.assign(win.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 60 });
  win.shadow.camera.layers.set(LAYER.SHADOW);
  win.shadow.bias = -0.0012; win.shadow.normalBias = 0.05; win.shadow.radius = 4;
  win.shadow.autoUpdate = false;
  win.colorNode = U.winColor.mul(windowAt(positionWorld));
  win.target.position.set(0, 5, 0);
  group.add(win, win.target);
  // Every light must see all layers, or passes that draw a single layer would lose it.
  for (const l of [...lamps, win, group]) l.layers.enableAll();

  // Room for reflections: black studio, lamp strips, one tall soft window.
  const room = new Scene();
  const rm = new MeshBasicNodeMaterial({ side: BackSide });
  const up = positionLocal.normalize().y;
  rm.colorNode = U.roomColor.mul(smoothstep(-1, 1, up).mul(1.2).add(0.25));
  room.add(new Mesh(new SphereGeometry(60, 32, 16), rm));
  const lm = new MeshBasicNodeMaterial(); lm.colorNode = U.keyColor.mul(3.2);
  // Behind each lamp its light washes over the dark ceiling, so reflections fade out instead of ending at an edge.
  const wash = new MeshBasicNodeMaterial({ side: BackSide, transparent: true, depthWrite: false }); wash.colorNode = U.keyColor; wash.opacityNode = smoothstep(0.5, 0, length(uv().sub(0.5))).pow(2).mul(0.16);
  { const m = new Mesh(new PlaneGeometry(58, 34).rotateX(-Math.PI / 2), wash); m.position.set(0, LAMPS.y + 1, LAMPS.z); room.add(m); }
  for (const x of LAMPS.x) { const m = new Mesh(new BoxGeometry(6, 0.1, 0.7), lm); m.position.set(x, LAMPS.y - 5, LAMPS.z); room.add(m); }
  const wm = new MeshBasicNodeMaterial(); wm.colorNode = U.winColor.mul(0.9).add(U.skyColor.mul(0.05));
  for (const [dx, dy] of [[-1, 0.5], [1, 0.5], [-1, -0.5], [1, -0.5]]) {
    const m = new Mesh(new BoxGeometry(0.2, 8.4, 6.4), wm); m.position.set(33, 9 + dy * 9, 6 + dx * 3.5); room.add(m);
  }
  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(room, 0.01, 0.1, 200);
  let lastEnv = -99, exposure = 1, hour = 13, warmth = 0, level = 1;
  // Equal steps in mired look like equal steps of warmth.
  const tint = (k) => 1e6 / Math.max(60, 1e6 / k + (warmth > 0 ? 170 : 75) * warmth);

  const row = (h) => { let i = 0; while (h > DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], t = (h - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t); return a.map((v, k) => (k === 2 || k === 4 || k === 6 ? 1 / (1 / v + (1 / b[k] - 1 / v) * s) : v + (b[k] - v) * s)); };
  const c = new Color(), balance = new Color();
  return {
    /** The eye adapts to the colour of the light, but only in part: evening stays warm, moonlight cool. */
    balance,
    /** 1 when only the low lamps burn, 0 by day. */
    get night() { const r = row(hour); return Math.min(1, Math.max(0, (0.32 - r[1] - r[3]) / 0.08)); },
    group, lamps, win,
    /** Taste: warmth -1 (cool) .. 1 (warm), level as a factor on the lamps and the fill. */
    get warmth() { return warmth; }, set warmth(v) { warmth = v; lastEnv = -99; this.setHour(hour); },
    get level() { return level; }, set level(v) { level = v; lastEnv = -99; this.setHour(hour); },
    get env() { return envRT.texture; }, get exposure() { return exposure; }, get hour() { return hour; },
    /** CSS colour of the light at an hour, for the day strip. */
    swatch(h) {
      const r = row(h % 24), a = kelvin(r[2], c).multiplyScalar(r[1]), k = new Color().copy(a).add(kelvin(r[4], c).multiplyScalar(r[3])).add(kelvin(r[6], c).multiplyScalar(r[5] * 0.25));
      const m = Math.max(k.r, k.g, k.b), l = Math.min(1, m) ** 0.45; k.multiplyScalar(l / m);
      return `rgb(${[k.r, k.g, k.b].map((x) => Math.round(Math.min(1, Math.max(0, x)) ** 0.8 * 235)).join(',')})`;
    },
    /** 0 in the depth of night, 1 in full lamp light. Animals use this. */
    get daylight() { return Math.min(1, Math.max(0, (row(hour)[1] - 0.06) / 0.5)); },
    setHour(h) {
      hour = ((h % 24) + 24) % 24;
      const r = row(hour);
      U.keyColor.value.copy(kelvin(tint(r[2]), c)).multiplyScalar(level * r[1] * 17);
      U.winColor.value.copy(kelvin(r[4], c)).multiplyScalar(r[3] * 9);
      U.skyColor.value.copy(kelvin(tint(r[6]), c)).multiplyScalar(level * r[5] * 0.45);
      exposure = r[7];
      const k = kelvin(tint(r[2]), c); balance.setRGB(k.r ** -0.38, k.g ** -0.38, Math.max(k.b, 0.05) ** -0.3);
      balance.multiplyScalar(1 / (0.2126 * balance.r * k.r + 0.7152 * balance.g * k.g + 0.0722 * balance.b * k.b));
      // The eye has adapted to the lamps, so the dark room is judged by the same balance and stays neutral, never blue.
      U.roomColor.value.setRGB(0.017 / balance.r, 0.021 / balance.g, 0.02 / balance.b).multiplyScalar(0.12 + 0.88 * r[5]);
      U.keyDir.value.set(-0.05, -1, -0.12).normalize();
      const e = Math.sin(Math.PI * Math.min(1, Math.max(0, (hour - 5.5) / 14.5)));
      // Morning sun rakes along the tank, evening sun comes round to the front.
      const pm = Math.min(1, Math.max(0, (hour - 12) / 6));
      U.winDir.value.set(-0.9 + 0.25 * pm, -0.22 - 0.5 * e, -0.2 - 0.5 * pm).normalize();
      win.position.copy(win.target.position).addScaledVector(U.winDir.value, -30);
      if (Math.abs(hour - lastEnv) > 0.12) { pmrem.fromScene(room, 0.01, 0.1, 200, { renderTarget: envRT }); lastEnv = hour; return true; }
      return false;
    },
  };
}
