// The presentation around the tank: three slim lamps on wires, and a dark polished floor that fades out around the glass.
// Everything outside the water shares one physical material, steered by a vertex attribute, so it compiles once.
import { BufferGeometry, BufferAttribute, Mesh, Group, MeshPhysicalNodeMaterial, MeshBasicNodeMaterial, DoubleSide, Vector3, CylinderGeometry, PlaneGeometry } from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, bool, attribute, varying, uv, texture, positionWorld, positionLocal, normalWorldGeometry, cameraPosition, cameraViewMatrix, screenSize, cameraProjectionMatrix,
  normalize, dot, reflect, length, max, mix, abs, exp, step, select, smoothstep, fract, luminance, output,
} from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, TANK, WATER_Y, LAYER, LAMPS, TABLE_Y } from '../config.js';
import { U } from '../core/env.js';
import { outsideMask, refractedClip } from '../core/optics.js';
import { bake } from '../core/bake.js';
import { tfbm, tworley } from '../core/noise.js';

/** The luminous face of each lamp: length along x, width along z. It lies at LAMPS.y and looks straight down. */
export const EMITTER = { l: 6.0, w: 0.6 };
const BOARD = { x: HALF.x + 0.3, z: HALF.z + 0.3 }, FLOOR_Y = TABLE_Y;
// What a vertex belongs to: attribute `look` = grey albedo, roughness, share of stone, kind.
const KIND = { plain: 0, floor: 1, pane: 2, lamp: 3, wire: 4 };

// ---- One material for everything solid outside the water ----
/** The halo that core/frame.js paints behind everything. The floor fades into it, so no horizon shows. */
const voidGlow = Fn(() => {
  const C = cameraPosition, l = length(C), away = smoothstep(4, 20, l), ray = normalize(positionWorld.sub(C));
  const off = float(1).sub(dot(ray, normalize(vec3(0, 5, 0).sub(C)))).mul(l.mul(l)).mul(0.0085), tint = U.keyColor.mul(0.35).add(U.skyColor.mul(1.5)).add(U.winColor.mul(0.2)).toVar();
  const halo = exp(off.mul(-1.15)).mul(away).add(float(1).sub(away).mul(0.35)).mul(U.halo);
  return mix(vec3(luminance(tint)), tint, 0.6).mul(vec3(0.0030, 0.0028, 0.0026)).mul(halo.mul(0.55).add(exp(off.mul(-4.2)).mul(away).mul(1.3)));
});

function solidMaterial(renderer) {
  // Honed basalt: soft clouds, a breath of crystal, hardly a pore. rg slope, b tone, a depth of the pore.
  const height = Fn(([q]) => {
    const w = tworley(q.mul(74), 74).toVar(), pore = smoothstep(0.26, 0.06, w.x).mul(step(0.988, w.z));
    return vec2(tfbm(q.mul(14), 14).mul(0.62).add(tfbm(q.mul(110), 110).mul(0.3)).sub(pore.mul(0.3)), pore);
  });
  const stone = bake(renderer, 2048, Fn(() => {
    const q = uv(), e = 1 / 2048, h = height(q).toVar();
    return vec4(height(q.add(vec2(e, 0))).x.sub(h.x).mul(-1.6).add(0.5), height(q.add(vec2(0, e))).x.sub(h.x).mul(-1.6).add(0.5), tfbm(q.mul(4), 4).mul(0.6).add(tfbm(q.mul(19), 19).mul(0.3)).add(tfbm(q.mul(170), 170).mul(0.1)), h.y);
  })(), { name: 'basalt' });

  const m = new MeshPhysicalNodeMaterial(); m.name = 'studio solid';
  m.vertexNode = refractedClip; m.maskNode = outsideMask(); m.maskShadowNode = bool(true);
  const look = attribute('look', 'vec4'), kind = look.w, is = (k) => step(abs(kind.sub(k)), 0.5), p = positionWorld;
  // Wires keep about a pixel of width and lose light instead.
  const axis = attribute('axis', 'vec3'), away = length(cameraPosition.sub(vec3(axis.x, positionLocal.y, axis.y)));
  const wide = max(away.div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).mul(1.1).div(axis.z.max(1e-3)), 1), isWire = step(1e-4, axis.z);
  m.positionNode = mix(positionLocal, vec3(positionLocal.x.sub(axis.x).mul(wide).add(axis.x), positionLocal.y, positionLocal.z.sub(axis.y).mul(wide).add(axis.y)), isWire);
  const thin = varying(mix(float(1), float(1).div(wide), isWire));

  const N = normalize(normalWorldGeometry).toVar(), V = normalize(p.sub(cameraPosition)).toVar(), a = abs(N);
  const T = select(a.x.greaterThan(max(a.y, a.z)), vec3(0, 0, 1), vec3(1, 0, 0)), B = select(a.y.greaterThan(max(a.x, a.z)), vec3(0, 0, 1), vec3(0, 1, 0));
  // Two cuts of the stone at odd angles and sizes, laid into each other along broad clouds: nothing comes back at a regular step.
  const cut = (deg, size, o) => { const c = Math.cos((deg * Math.PI) / 180), k = Math.sin((deg * Math.PI) / 180); return texture(stone, vec2(uv().x.mul(c).sub(uv().y.mul(k)), uv().x.mul(k).add(uv().y.mul(c))).div(size).add(o)).toVar(); };
  const broad = cut(-23, 31, 0.31).z.mul(0.6).add(cut(61, 13.7, 0.12).z.mul(0.4)).toVar(), s1 = cut(17, 6.1, 0), s2 = cut(-52, 4.3, 0.57), near = cut(8, 1.3, 0.2), pick = smoothstep(0.42, 0.58, broad).toVar();
  const s = vec4(mix(s1, s2, pick).mul(0.7).add(near.mul(0.3)).xyz, mix(s1.w, s2.w, pick)).toVar();
  const n = normalize(N.add(T.mul(s.x.sub(0.5)).add(B.mul(s.y.sub(0.5))).mul(look.z.mul(0.8)))).toVar();
  m.normalNode = normalize(cameraViewMatrix.transformDirection(n));
  // Where the light cannot reach: around the glass, and where the stone meets the floor.
  const gap = (x, z) => length(max(abs(p.xz).sub(vec2(x, z)), 0));
  const onTop = smoothstep(TABLE_Y - 0.06, TABLE_Y - 0.01, p.y).mul(look.z), floor = is(KIND.floor);
  const contact = float(1).sub(exp(gap(BOARD.x, BOARD.z).mul(-5)).mul(0.55).add(exp(gap(BOARD.x, BOARD.z).mul(-1.1)).mul(0.3)).mul(onTop))
    .mul(float(1).sub(exp(gap(BOARD.x, BOARD.z).mul(-3)).mul(0.8).mul(floor)))
    .mul(mix(1, smoothstep(FLOOR_Y - 0.1, FLOOR_Y + 1.6, p.y).mul(0.75).add(0.25), look.z.mul(floor.oneMinus()))).toVar();
  const far = smoothstep(33, 13, length(p.xz.div(vec2(1.3, 1)))), fade = mix(float(1), far, floor).toVar();
  const tone = mix(float(1), s.z.sub(0.5).mul(1.1).add(broad.sub(0.5).mul(1.7)).add(1).max(0.25).mul(s.w.mul(-0.6).add(1)), look.z);
  const albedo = vec3(1, 0.985, 0.96).mul(look.x).mul(tone).toVar();
  m.colorNode = albedo.mul(mix(contact.mul(0.8).add(0.2), contact, floor)).mul(fade).mul(thin);
  m.roughnessNode = look.y.add(s.z.sub(0.5).mul(0.3).add(s.w.mul(0.3)).mul(look.z)).clamp(0.08, 1); m.metalnessNode = float(0);
  m.specularIntensityNode = fade.mul(contact).mul(thin); m.aoNode = contact;

  // Polished stone shows the lit tank when the eye is low; matt metal only a soft edge of light.
  const r = reflect(V, n).toVar(), F = float(1).sub(dot(n, V).abs()).pow(5).mul(0.55).add(0.035);
  const side = p.z.sign(), t = p.z.abs().sub(HALF.z).max(0.02).div(r.z.mul(side).negate().max(0.02)), hx = abs(p.x.add(r.x.mul(t))), hy = p.y.add(r.y.mul(t));
  const seen = smoothstep(HALF.x + 0.8, HALF.x - 1.2, hx).mul(smoothstep(-0.2, 0.9, hy)).mul(smoothstep(WATER_Y + 1.5, WATER_Y - 2, hy)).mul(step(HALF.z, p.z.abs())).mul(step(0.02, r.z.mul(side).negate())).mul(onTop);
  const edge = smoothstep(0.1, 0.95, r.y).mul(0.5).add(smoothstep(0.6, 0.97, dot(r, normalize(vec3(-0.75, 0.3, 0.55)))));
  const room = U.skyColor.add(U.keyColor.mul(0.05)).toVar(), lit = mix(vec3(luminance(room)), room, 0.35).toVar(), // the night sky is too blue for stone
    dy = p.y.sub(LAMPS.y);
  const lip = smoothstep(0.1, 0, dy).mul(is(KIND.lamp)).mul(mix(0.12, 1, smoothstep(EMITTER.w / 2 + 0.12, EMITTER.w / 2 + 0.06, (LAMPS.zs ?? [LAMPS.z]).map((z) => p.z.sub(z).abs()).reduce((a, b) => a.min(b)))));
  const pane = smoothstep(-0.05, -0.012, p.y).mul(0.10).add(smoothstep(-0.11, -0.155, p.y).mul(0.05)).add(0.012).mul(is(KIND.pane));
  m.emissiveNode = lit.mul(vec3(0.07, 0.10, 0.075)).mul(seen).mul(F)
    .add(albedo.mul(lit).mul(vec3(0.42, 0.92, 0.62)).mul(0.25).mul(exp(gap(HALF.x, HALF.z).mul(-0.62))).mul(onTop))
    .add(albedo.mul(lit).mul(n.y.mul(0.5).add(0.5).mul(0.12).add(dot(n, normalize(vec3(-0.45, 0.25, 0.85))).max(0).mul(0.16)).add(0.03)).mul(look.z).mul(fade))
    .add(lit.mul(edge).mul(F).mul(mix(0.3, 0.45, is(KIND.lamp))).mul(floor.oneMinus())).mul(contact)
    .add(U.keyColor.mul(lip).mul(0.035)).add(vec3(0.035, 0.085, 0.068).mul(lit).mul(pane))
    .add(lit.mul(0.16).mul(is(KIND.wire)).mul(thin).mul(smoothstep(44, 18, p.y))).add(voidGlow().mul(fade.oneMinus()));
  // Moonlight through the window turns dark stone into a blue slab: keep its shape, take its colour and most of its light.
  const c = output.rgb, blue = smoothstep(0.1, 0.5, c.b.sub(c.r).div(c.b.max(1e-4)));
  m.outputNode = vec4(mix(c, vec3(luminance(c)).mul(0.2), blue), output.a);
  return m;
}

// ---- Geometry helpers ----
/** Prepares a piece for the solid material. axis: [x, z, radius] of a wire. Texture coordinates are units on the face. */
function piece(geo, [grey, rough, stone, kind], axis = null) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, c = P.count, look = new Float32Array(c * 4), ax = new Float32Array(c * 3), t = new Float32Array(c * 2);
  for (let i = 0; i < c; i++) {
    const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)], [a, b, d] = [N.getX(i), N.getY(i), N.getZ(i)].map(Math.abs);
    look.set([grey, rough, stone, kind], i * 4); if (axis) ax.set(axis, i * 3);
    t.set(b >= a && b >= d ? [x, z] : a >= d ? [z, y + 3.7] : [x, y + 7.1], i * 2);
  }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  g.setAttribute('uv', new BufferAttribute(t, 2)); g.setAttribute('look', new BufferAttribute(look, 4)); g.setAttribute('axis', new BufferAttribute(ax, 3));
  return g;
}
const box = (w, h, d, x, y, z, r, look) => piece(new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z), look);
const rod = (r, y0, y1, x, z, look, seg = 12) => piece(new CylinderGeometry(r, r, y1 - y0, seg).translate(x, (y0 + y1) / 2, z), look);
const wire = (r, y0, y1, x, z, look) => piece(new CylinderGeometry(r, r, y1 - y0, 6, 1, true).translate(x, (y0 + y1) / 2, z), look, [x, z, r]);

// ---- The lamps: a matt black bar each, two hair-thin wires and a cable that vanish upwards ----
function buildFixture(solid) {
  const g = new Group(), parts = [], faces = [], body = [0.014, 0.42, 0, KIND.lamp], { l, w } = EMITTER, W = l + 0.24, D = w + 0.24, H = 0.34, y = LAMPS.y;
  LAMPS.x.forEach((x, i) => {
    const z = LAMPS.zs?.[i] ?? LAMPS.z;
    // The rim stands a little below the luminous face, so the light seems to come from inside.
    const rim = 0.05;
    parts.push(box(W, H, D, x, y + 0.02 + H / 2, z, 0.045, body));
    for (const s of [-1, 1]) parts.push(box(W, 0.1, 0.1, x, y - rim + 0.05, z + s * (D / 2 - 0.05), 0.022, body), box(0.1, 0.1, D, x + s * (W / 2 - 0.05), y - rim + 0.05, z, 0.022, body));
    // Cooling fins along the back.
    for (let k = -3; k <= 3; k++) parts.push(box(W - 0.5, 0.09, 0.03, x, y + H + 0.055, z + k * 0.1, 0.01, body));
    for (const s of [-1, 1]) parts.push(rod(0.035, y + H, y + H + 0.17, x + s * (W / 2 - 0.4), z, body), wire(0.006, y + H + 0.1, 48, x + s * (W / 2 - 0.4), z, [0.3, 0.4, 0, KIND.wire]));
    parts.push(rod(0.05, y + H, y + H + 0.2, x + 0.5, z, body), wire(0.022, y + H + 0.1, 48, x + 0.5, z, [0.006, 0.6, 0, KIND.plain]));
    const f = new PlaneGeometry(l, w).rotateX(Math.PI / 2).translate(x, y, z), k = new Float32Array(f.attributes.position.count).fill(LAMPS.power[i]);
    f.setAttribute('power', new BufferAttribute(k, 1)); faces.push(f);
  });
  const shine = new MeshBasicNodeMaterial(); shine.name = 'studio light'; shine.side = DoubleSide; shine.vertexNode = refractedClip; shine.maskNode = outsideMask();
  // An opal cover over a row of emitters: even along the bar, a little warmer and weaker towards the edges and at a flat angle.
  const q = uv().sub(0.5).abs().mul(vec2(l, w)), rimD = vec2(l / 2, w / 2).sub(q), soft = smoothstep(0, 0.16, rimD.x.min(rimD.y)), c = positionWorld.sub(cameraPosition).normalize().y.abs();
  shine.colorNode = U.keyColor.mul(attribute('power', 'float')).mul(mix(vec3(1, 0.94, 0.84), vec3(1), soft)).mul(soft.mul(0.6).add(0.4)).mul(c.mul(0.55).add(0.45)).mul(1.5);
  const add = (geo, m) => { const e = new Mesh(geo, m); e.name = m.name; e.layers.set(LAYER.DEFAULT); e.frustumCulled = false; g.add(e); };
  add(mergeGeometries(parts), solid); add(mergeGeometries(faces), shine);
  return g;
}

// ---- What the glass stands on ----
function buildStand(solid) {
  const mesh = (parts, cast) => { const e = new Mesh(mergeGeometries(parts), solid); e.name = solid.name; e.layers.set(LAYER.DEFAULT); e.receiveShadow = true; if (cast) { e.castShadow = true; e.layers.enable(LAYER.SHADOW); } return e; };
  const y0 = TABLE_Y - 0.02, y1 = -0.2, stand = new Group();
  // Always there: a black board, a foam mat and the bottom pane, whose polished edge carries green light sideways.
  const foot = mesh([
    box(BOARD.x * 2, y1 - y0, BOARD.z * 2, 0, (y0 + y1) / 2, 0, 0.03, [0.009, 0.45, 0.14, KIND.plain]), box(TANK.w + 0.34, 0.05, TANK.d + 0.34, 0, y1 + 0.02, 0, 0.02, [0.006, 1, 0, KIND.plain]),
    box(TANK.w + 0.3, 0.15, TANK.d + 0.3, 0, -0.083, 0, 0.015, [0.010, 0.14, 0, KIND.pane]),
  ]);
  stand.add(mesh([piece(new PlaneGeometry(92, 76).rotateX(-Math.PI / 2).translate(0, FLOOR_Y, 0), [0.007, 0.3, 0.45, KIND.floor])]));
  return { foot, stand };
}

export function buildStudio(world) {
  const solid = solidMaterial(world.renderer), { foot, stand } = buildStand(solid), fixture = buildFixture(solid);
  world.scene.add(foot, stand, fixture);
  world.studio = { set(part, on) { if (part === 'table') stand.visible = on; else if (part === 'fixture') fixture.visible = on; } };
}
