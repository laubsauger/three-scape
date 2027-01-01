// Lamp rig, window, room environment and the day cycle.
import {
  DirectionalLight, SpotLight, Group, Mesh, BoxGeometry, SphereGeometry, PlaneGeometry, CylinderGeometry, MeshStandardNodeMaterial, MeshBasicNodeMaterial,
  Scene, PMREMGenerator, BackSide, Color, Vector3, SpotLightNode,
} from 'three/webgpu';
import { Fn, vec3, float, positionWorld, positionLocal, uniform, mix, smoothstep, uv, fract, floor, length, min, dot, sin, step, select, hash, vec2, cos, If, texture, interleavedGradientNoise, screenCoordinate } from 'three/tsl';
import { LAMPS, LAYER, RIG } from '../config.js';
import { U } from './env.js';
import { lampAt, lampPos, windowAt } from './medium.js';
import { path } from './optics.js';

// Soft shadow edge: five points on a disk that turns from pixel to pixel. Three of them settle it wherever they agree; the other two only count in the edge. One does in mirrors.
const disk = Array.from({ length: 5 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 5), a = i * 2.399963229728653; return [Math.cos(a) * r, Math.sin(a) * r]; });
const softEdge = Fn(({ depthTexture, shadowCoord, shadow }) => {
  const w = shadow.radius / shadow.mapSize.x; // fixed, and a number costs nothing to keep up to date
  const phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318530718).toVar(), c = cos(phi).toVar(), s = sin(phi).toVar(), out = float(0).toVar();
  const at = (i) => { const [x, y] = disk[i]; return texture(depthTexture, shadowCoord.xy.add(vec2(c.mul(x).sub(s.mul(y)), s.mul(x).add(c.mul(y))).mul(w))).compare(shadowCoord.z); };
  If(path.mirrorOn.greaterThan(0.5), () => { out.assign(at(1)); }).Else(() => {
    const a = at(1).add(at(3)).add(at(4)).toVar();
    If(a.lessThan(0.001).or(a.greaterThan(2.999)), () => { out.assign(a.div(3)); }).Else(() => { out.assign(a.add(at(0)).add(at(2)).div(5)); });
  });
  return out;
});

const kelvin = (k, out = new Color()) => { // approximate black body, linear, normalised to luminance 1
  const t = k / 100;
  let r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  out.setRGB(Math.min(255, Math.max(0, r)) / 255, Math.min(255, Math.max(0, g)) / 255, Math.min(255, Math.max(0, b)) / 255, 'srgb');
  const l = 0.2126 * out.r + 0.7152 * out.g + 0.0722 * out.b;
  return out.multiplyScalar(1 / l);
};
// hour, lamp level, lamp K, window level, window K, sky fill, fill K, exposure
// At night the lamps go down to a faint, cool moonlight, as the lamps of real tanks do. In between lie sunset and the blue hour.
const DAY = [
  [0, 0.1, 19000, 0, 8000, 0.14, 16000, 4],
  [4.8, 0.1, 19000, 0, 8000, 0.14, 16000, 4],
  [5.8, 0.09, 10000, 0.08, 7500, 0.17, 13000, 3.3],
  [6.8, 0.12, 4600, 0.36, 4200, 0.34, 9500, 2.2],
  [7.7, 0.5, 4000, 0.55, 3900, 0.38, 6300, 1.85],
  [9.2, 1, 4250, 0.2, 5000, 0.55, 5600, 1.62],
  [15, 1, 4200, 0.18, 4900, 0.55, 5600, 1.62],
  [17.5, 0.5, 3500, 0.5, 3300, 0.42, 5000, 1.8],
  [19.3, 0.14, 2900, 0.42, 2800, 0.2, 5800, 2.3],
  [20.4, 0.12, 3400, 0.14, 3800, 0.17, 8000, 2.6],
  [21.6, 0.1, 8500, 0.03, 7000, 0.15, 13000, 3.6],
  [22.6, 0.1, 19000, 0, 8000, 0.14, 16000, 4],
  [24, 0.1, 19000, 0, 8000, 0.14, 16000, 4],
];

// three writes the light of a shaped lamp down twice, once with the shape and once without, for either side of the edge of its picture. All of the shadow
// went along both times, which made every shader of the tank half as long again. Here only the shape is chosen.
class Lamp extends SpotLight {}
class LampNode extends SpotLightNode {
  static get type() { return 'LampNode'; }
  setupDirect(builder) {
    const d = super.setupDirect(builder), inside = this.getLightCoord(builder).mul(2).sub(1).abs().lessThan(1).all();
    const light = d.lightColor.toVar(), shape = vec3(1).toVar();
    If(inside.and(light.x.greaterThan(0)), () => { shape.assign(this.light.shape); }); // in full shadow there is nothing to shape
    return { ...d, lightColor: light.mul(shape) };
  }
}

export function createLights(renderer, tier) {
  Lamp.registerNode(LampNode);
  const group = new Group();
  // Three pendants. Each is a real spot light with its own shadow; medium.js shapes the light and sends it through the water.
  const lamps = lampPos.map((p, i) => {
    const l = new Lamp(0xffffff, 1, 0, 0.82, 0.5, 0);
    l.position.copy(p); l.target.position.set(...(LAMPS.aim?.[i] ?? [p.x * 0.96, 0, p.z]));
    l.castShadow = true;
    l.shadow.mapSize.set(tier.shadow, tier.shadow);
    Object.assign(l.shadow.camera, { near: LAMPS.aim ? 0.6 : 4.6, far: LAMPS.aim ? 46 : 21 });
    l.shadow.camera.layers.set(LAYER.SHADOW);
    l.shadow.bias = -0.0002; l.shadow.normalBias = 0.012; l.shadow.radius = 1.7;
    l.shadow.filterNode = softEdge;
    l.shadow.autoUpdate = false;
    l.shape = U.keyColor.mul(lampAt[i](positionWorld));
    group.add(l, l.target);
    return l;
  });

  const win = new DirectionalLight(0xffffff, 1);
  win.castShadow = true;
  win.shadow.mapSize.set(2048, 2048);
  Object.assign(win.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 60 });
  win.shadow.camera.layers.set(LAYER.SHADOW);
  win.shadow.bias = -0.0012; win.shadow.normalBias = 0.05; win.shadow.radius = 4;
  win.shadow.filterNode = softEdge;
  win.shadow.autoUpdate = false;
  win.colorNode = U.winColor.mul(windowAt(positionWorld));
  win.target.position.set(0, 5, 0);
  group.add(win, win.target);
  // Every light must see all layers, or passes that draw a single layer would lose it.
  for (const l of [...lamps, win, group]) l.layers.enableAll();

  // Room for reflections: a dim living room worked out per direction, seen from the middle of the tank. Everything in it is broad and
  // soft, because it only ever shows as a faint picture on the glass: two shaded lamps, shelves, and daylight behind curtains.
  const uGlow = uniform(new Color()), uDay = uniform(new Color());
  const roomAt = Fn(([d]) => {
    const H = vec3(46, 15, 40), c = vec3(0, -6, 0), s = select(d.greaterThanEqual(0), vec3(1), vec3(-1)), t = H.mul(s).sub(c).div(s.mul(d.abs().max(1e-4))).toVar();
    const k = min(t.x, min(t.y, t.z)).toVar(), q = c.add(d.mul(k)).toVar(), onX = step(t.x, k), onY = step(t.y, k), onZ = float(1).sub(onX).sub(onY).max(0);
    const near = (x, y, z, r2) => { const v = q.sub(vec3(x, y, z)); return float(1).div(dot(v, v).div(r2).add(1)); };
    // Shelves along two walls: boards, and backs of books of many widths in quiet colours.
    const u = mix(q.x, q.z, onX), row = q.y.div(4.6), cell = floor(u.div(1.7)).add(floor(row).mul(37)), tone = hash(cell.add(500)), tall = hash(cell.add(900)).mul(0.35).add(0.55), up = fract(row);
    const books = smoothstep(tall, tall.sub(0.12), up).mul(smoothstep(0.02, 0.14, up)).mul(tone.mul(0.7).add(0.3));
    const shelf = onX.mul(step(d.x, 0)).mul(smoothstep(20, 10, q.z.add(8).abs())).add(onZ.mul(step(0, d.z)).mul(smoothstep(17, 9, q.x.add(14).abs()))).mul(smoothstep(8, 5, q.y));
    const wall = mix(vec3(0.46, 0.42, 0.37), vec3(0.2, 0.15, 0.11), onY.mul(step(d.y, 0))).mul(sin(q.x.mul(0.13).add(q.y.mul(0.09))).mul(sin(q.z.mul(0.11).add(1))).mul(0.18).add(0.9));
    const skin = mix(wall, mix(vec3(0.34, 0.2, 0.12), vec3(0.2, 0.24, 0.2), hash(cell.add(77))).mul(books).add(0.02), shelf);
    const lamp = near(-35, -5, 30, 90).add(near(32, -6, -33, 70).mul(0.6)).add(near(26, -5, 37, 50).mul(0.35));
    const day = near(46, 2, 13, 330).mul(0.5).add(near(12, 2, 40, 260).mul(0.3)).add(0.05);
    // The curtains let the light through in soft folds.
    const pane = (along, m, w) => smoothstep(w, w * 0.25, along.sub(m).abs()).mul(smoothstep(11, 2, q.y.sub(1.5).abs())).mul(sin(along.mul(1.9).add(sin(along.mul(0.7)))).mul(0.16).add(0.84));
    const curtain = pane(q.z, 13, 10).mul(onX).mul(step(0, d.x)).add(pane(q.x, 12, 9).mul(0.7).mul(onZ).mul(step(0, d.z)));
    const shade = near(-35, -4, 30, 5).pow(2).add(near(32, -5, -33, 4).pow(2).mul(0.7));
    return skin.mul(uGlow.mul(lamp).add(uDay.mul(day))).add(uGlow.mul(shade).mul(0.8)).add(uDay.mul(curtain).mul(0.22)).add(U.roomColor.mul(0.35));
  });
  const room = new Scene();
  const rm = new MeshBasicNodeMaterial({ side: BackSide });
  rm.colorNode = roomAt(positionLocal.normalize());
  room.add(new Mesh(new SphereGeometry(60, 32, 16), rm));
  const lm = new MeshBasicNodeMaterial(); lm.colorNode = U.keyColor.mul(3.2);
  // Behind each lamp its light washes over the dark ceiling, so reflections fade out instead of ending at an edge.
  const wash = new MeshBasicNodeMaterial({ side: BackSide, transparent: true, depthWrite: false }); wash.colorNode = U.keyColor; wash.opacityNode = smoothstep(0.5, 0, length(uv().sub(0.5))).pow(2).mul(0.16);
  { const m = new Mesh(new PlaneGeometry(58, 34).rotateX(-Math.PI / 2), wash); m.position.set(0, LAMPS.y + 1, LAMPS.z); room.add(m); }
  for (const x of LAMPS.x) { const m = new Mesh(new BoxGeometry(6, 0.1, 0.7), lm); m.position.set(x, LAMPS.y - 5, LAMPS.z); room.add(m); }
  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(room, 0.01, 0.1, 200);
  let lastEnv = -99, exposure = 1, hour = 13, warmth = 0, level = 1;
  // Equal steps in mired look like equal steps of warmth.
  const tint = (k) => 1e6 / Math.max(60, 1e6 / k + (warmth > 0 ? 170 : 75) * warmth);

  const row = (h) => { let i = 0; while (h > DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], t = (h - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t); return a.map((v, k) => (k === 2 || k === 4 || k === 6 ? 1 / (1 / v + (1 / b[k] - 1 / v) * s) : v + (b[k] - v) * s)); };
  const dark = (r) => { const t = Math.min(1, Math.max(0, (0.32 - r[1] - r[3]) / 0.2)); return t * t * (3 - 2 * t); };
  const c = new Color(), balance = new Color();
  // Colour of the lamps at 0, and of a plant LED at 1: a cleaner white with more red and a little more blue. More blue than this only makes everything cold. Moonlight stays moonlight.
  let plant = 0;
  const lampColor = (r) => { const p = plant * (1 - dark(r)); kelvin(tint(r[2] + (5600 - r[2]) * p), c); c.r *= 1 + 0.12 * p; c.b *= 1 + 0.06 * p; return c; };
  return {
    /** The eye adapts to the colour of the light, but only in part: evening stays warm, moonlight cool. */
    balance,
    /** 1 in moonlight, 0 by day. */
    get night() { return dark(row(hour)); },
    group, lamps, win,
    /** Taste: warmth -1 (cool) .. 1 (warm), level as a factor on the lamps and the fill. */
    get warmth() { return warmth; }, set warmth(v) { warmth = v; lastEnv = -99; this.setHour(hour); },
    get level() { return level; }, set level(v) { level = v; lastEnv = -99; this.setHour(hour); },
    /** 0: white lamps, 1: plant LEDs. Made to be glided: the room in the reflections is only drawn again at either end. */
    get plant() { return plant; }, set plant(v) { plant = Math.min(1, Math.max(0, v)); if (plant === 0 || plant === 1) lastEnv = -99; this.setHour(hour); },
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
      const r = row(hour), moon = dark(r);
      U.moon.value = moon;
      U.halo.value = 1 + 1.5 * moon; // dark wood and leaves still stand out against the room
      U.keyColor.value.copy(lampColor(r)).multiplyScalar(level * r[1] * 17);
      U.winColor.value.copy(kelvin(r[4], c)).multiplyScalar(r[3] * 9);
      U.skyColor.value.copy(kelvin(tint(r[6]), c)).multiplyScalar(level * r[5] * 0.45);
      exposure = r[7];
      const k = lampColor(r); const w = 1 - 0.7 * moon; balance.setRGB(k.r ** (-0.38 * w), k.g ** (-0.38 * w), Math.max(k.b, 0.05) ** (-0.3 * w));
      balance.multiplyScalar(1 / (0.2126 * balance.r * k.r + 0.7152 * balance.g * k.g + 0.0722 * balance.b * k.b));
      // The eye has adapted to the lamps, so the dark room is judged by the same balance and stays neutral, never blue.
      U.roomColor.value.setRGB(0.017 / balance.r, 0.021 / balance.g, 0.02 / balance.b).multiplyScalar(0.12 + 0.88 * r[5]);
      // Bright enough to see the back by, always well below the lamps of the tank.
      U.fillColor.value.copy(kelvin(tint(3800 + 5000 * moon), c)).multiplyScalar(level * (0.25 - 0.17 * moon + 0.95 * Math.min(1, r[1])));
      // The lamps of the room burn brighter towards evening. Both are set against the exposure, so the room stays equally dim at any hour.
      uGlow.value.copy(kelvin(2600, c)).multiplyScalar((1.1 - 0.6 * Math.min(1, r[1] + r[3])) * 0.8 * (1 - 0.8 * moon) / exposure);
      uDay.value.copy(kelvin(r[4], c)).multiplyScalar(r[3] * 3 / exposure);
      U.keyDir.value.set(-0.05, -1, -0.12).normalize();
      const e = Math.sin(Math.PI * Math.min(1, Math.max(0, (hour - 5.5) / 14.5)));
      // Morning sun rakes along the tank, evening sun comes round to the front.
      const pm = Math.min(1, Math.max(0, (hour - 12) / 6));
      U.winDir.value.set(-0.9 + 0.25 * pm, -0.22 - 0.5 * e, -0.2 - 0.5 * pm).normalize();
      if (RIG.sun) { U.winColor.value.copy(kelvin(RIG.sun.k, c)).multiplyScalar(RIG.sun.level * 9); U.winDir.value.set(...RIG.sun.dir).normalize(); }
      win.position.copy(win.target.position).addScaledVector(U.winDir.value, -30);
      if (Math.abs(hour - lastEnv) > 0.12) { pmrem.fromScene(room, 0.01, 0.1, 200, { renderTarget: envRT }); lastEnv = hour; return true; }
      return false;
    },
  };
}
