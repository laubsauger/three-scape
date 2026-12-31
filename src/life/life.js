// Entry point: builds every animal, runs their minds, and offers the small public API on world.life.
import { WATER_Y, HALF } from '../config.js';
import { rng } from '../core/noise.js';
import { U } from '../core/env.js';
import { createRig, MAX } from './rig.js';
import { FISH, youngOf } from './species.js';
import * as kinds from './species.js';
import { fishBody, fishFins } from './fishmesh.js';
import { bodyPose, finPose } from './fishpose.js';
import { bodySurface, finSurface } from './fishmaterial.js';
import * as small from './smallmesh.js';
import { createNav } from './nav.js';
import { quat, makeAgent, needs, swim, writeFish, startle, clamp, current, dist, setState } from './brain.js';
import * as school from './school.js';
import * as bottom from './bottom.js';
import * as walk from './walkers.js';
import * as land from './land.js';
import { createBits } from './bits.js';
import { MOTION, waveSize } from './motion.js';
import { createGrains } from './grains.js';
import { makeLoaches, thinkLoach, moveLoach, spineAt, writeLoach } from './loach.js';
import { collide, dodge, offWalls, remeasure } from './collide.js';
import { mood } from './thicket.js';
import { createLeaves } from './leaves.js';
import { createDen, createBrood, EGGS, FRY, YOUNG } from './den.js';

const KINDS = Object.entries(new URLSearchParams(location.search).has('loach') ? { ...FISH, ...kinds.WAITING } : FISH); // ?loach lets those out who still wait for their looks
const BODY = { cardinal: [0.2, 0.09], rummynose: [0.22, 0.1], ram: [0.26, 0.25], cory: [0.14, 0.08], oto: [0.1, 0.1], hatchet: [0.12, 0.03], kuhli: [0.1, 0.1] }; // margin, distance kept from the surface
const NAMES = { ram: ['Bruno', 'Alma'], cory: ['Pip', 'Moss', 'Tilda', 'Bean', 'Otis', 'Juno', 'Fern', 'Rollo'], oto: ['Dot', 'Dash', 'Suki', 'Nib', 'Wren', 'Ink'], kuhli: ['Noodle', 'Ribbon', 'Ziti', 'Eddy', 'Loop', 'Twist', 'Lace'], snail: ['Marble', 'Humbug', 'Zebedee', 'Pearl', 'Onyx', 'Stripe'], frog: ['Kiko', 'Sol'] };

export function buildLife(world) {
  const LY = world.layout, POSED = LY.arrange && new URLSearchParams(location.search).has('posed'); LY.fish?.(FISH, MOTION, BODY, NAMES); remeasure(); // a tank casts its own animals in the parts written here, and leaves out what it has no use for
  const fixed = new URLSearchParams(location.search).has('shot'); // pictures and tests repeat, visitors never meet the same crowd
  const rand = rng(fixed ? 20261228 % 9973 + 11 : (Date.now() % 1e9) + 1), rig = createRig(world), nav = createNav(world);
  const agents = [], by = Object.fromEntries([...KINDS.map(([n]) => n), 'kuhli', 'amano', 'cherry', 'snail', 'frog'].map((n) => [n, []])), cells = Array.from({ length: 28 * 12 }, () => []), hits = [], log = [], lights = [];
  const sim = { hour: null, day: null, mute: false };
  const M = { rig,
    world, nav, rand, layout: world.layout, agents, by, foods: world.foods, shoals: [], t: 100, clock: U.time.value, day: 1, hour: 13, flow: 1, excite: 0, viewer: null,
    near(x, y, z, r) { // spatial hash lookup; the returned array is reused
      const out = [], a = Math.max(0, Math.floor(x - r + 14)), b = Math.min(27, Math.floor(x + r + 14)), c = Math.max(0, Math.floor(z - r + 6)), d = Math.min(11, Math.floor(z + r + 6)), r2 = r * r;
      for (let i = a; i <= b; i++) for (let k = c; k <= d; k++) { const l = cells[i * 12 + k]; for (let q = 0; q < l.length; q++) { const o = l[q]; if ((o.x - x) ** 2 + (o.y - y) ** 2 + (o.z - z) ** 2 < r2) out.push(o); } }
      return out;
    },
    ripple: (x, z, r, h) => { if (!sim.mute) world.water.ripple(x, z, r, h); },
    flowAt: (x, y, z) => current(x, y, z, M.t, M.flow, [0, 0, 0]),
    log(text) { const l = log[log.length - 1]; if (log.slice(-6).some((e) => e.text === text && M.t - e.t < 45)) return; log.push({ t: M.t, hour: M.hour, text }); if (log.length > 40) log.shift(); if (sim.onEvent) sim.onEvent(text); },
    highlight(at, radius, label, score, seconds) { hits.push({ at, radius, label, score, from: M.t, to: M.t + seconds }); if (hits.length > 12) hits.shift(); },
    ate(a, f) { M.excite = Math.min(1, M.excite + 0.02); a.lastFood = [f.x, f.y, f.z]; },
    detach(a) { if (a.species === 'oto') return; },
  };
  const cm = world.cm, L = world.layout;
  M.hot = Object.values(L.spots).map(cm).filter((p) => p[1] < WATER_Y - 1);
  const settle = (p, room) => { const o = [...p]; for (let i = 0; i < 400; i++) { const x = p[0] + Math.cos(i * 2.4) * i * 0.008, z = p[2] + Math.sin(i * 2.4) * i * 0.008; if (Math.abs(x) < HALF.x - 0.6 && Math.abs(z) < HALF.z - 0.6 && nav.hard(x, nav.bedAt(x, z) + room * 0.7, z) > room) { o[0] = x; o[2] = z; break; } } o[1] = nav.bedAt(o[0], o[2]); return o; };
  M.shadeSpots = nav.shaded(rand, 6); M.ramHome = settle(cm(L.spots.archFloor), 0.55); M.coryPile = nav.floorSpot(6.4, 2.2); M.cave = settle(cm(L.spots.cave), 0.35); M.cave[1] += 0.45;
  const cleft = () => { const { p, yaw } = LY.den, x = p[0] / 10, z = p[1] / 10, t = (yaw * Math.PI) / 180, dir = [Math.sin(t), Math.cos(t)], on = (f, h) => [x + dir[0] * f, nav.bedAt(x + dir[0] * f, z + dir[1] * f) + h, z + dir[1] * f]; return { mouth: on(0.75, 0.35), inside: on(0, 0.3), stone: on(1.2, 0), dir }; };
  const cave = world.cave ?? (LY.den && by.ram ? cleft() : null); // built by the stones of the layout, or a gap found among them: den { p: x, z in cm, yaw: where it looks, 0 is the front }
  if (cave && FISH.ram.count === 2) { const { inside, stone } = cave; M.ramHome = [stone[0], Math.max(stone[1], nav.bedAt(stone[0], stone[2])), stone[2]]; M.cave = inside; M.den = createDen(M, cave); } // the brooding cave of the cichlids
  const hatch = [5.2, 1.4]; M.hatchHome = hatch; M.leaves = createLeaves({ leaves: world.leaves, leafUp: world.leafUp, nav });

  // ---- populate ----
  const place = (a, p) => { a.x = p[0]; a.y = p[1]; a.z = p[2]; return a; };
  const add = (a, group) => { agents.push(a); (by[group || a.species] ||= []).push(a); return a; };
  for (const [name, sp] of KINDS) {
    const base = rig.alloc(sp.count); sp.base = base;
    for (let i = 0; i < sp.count; i++) {
      const a = makeAgent(M, name, i, base + i, sp.len, rand);
      a.swims = true; a.gait = MOTION[name]; [a.margin, a.top] = BODY[name]; a.name = NAMES[name]?.[i] || `${sp.label} ${i + 1}`; a.q = [0, 0, 0, 1]; add(a);
    }
  }
  M.shoals.push(...school.makeShoals(M, 'cardinal', by.cardinal, LY.shoals ?? 4), ...school.makeShoals(M, 'rummynose', by.rummynose, 2));
  M.shoals.forEach((s, i) => { const c = LY.shoalAt?.[i] ?? [[3.5, 2.6, 2.6], [-1.5, 3, 2.9], [6, 3.4, 1.2], [1.6, 2, 0.6], [7, 3, 3], [-4, 3.2, 3.2]][i]; for (const a of by[s.species]) if (a.shoal === s) { for (let t = 0; t < 40; t++) { place(a, [c[0] + (rand() - 0.5) * 2.2, c[1] + (rand() - 0.5) * 1.2, clamp(c[2] + (rand() - 0.5) * 1.6, -3.9, 3.9)]); if (nav.clear(a.x, a.y, a.z) > 0.25) break; } } s.x = c[0]; s.y = c[1]; s.z = c[2]; });
  by.ram.forEach((a, i) => { place(a, [M.ramHome[0] + (i ? 0.5 : -0.5), M.ramHome[1] + 0.6, M.ramHome[2] + 0.5]); a.female = i; a.len = FISH.ram.len * (i ? 0.78 : 1.1); a.mate = by.ram[1 - i]; if (i) a.margin = 0.15; });
  by.cory.forEach((a, i) => { place(a, [M.coryPile[0] + Math.cos(i * 0.8) * 0.8, 0, M.coryPile[2] + Math.sin(i * 0.8) * 0.6]); a.y = nav.bedAt(a.x, a.z) + 0.08; a.low = true; });
  by.hatchet.forEach((a, i) => place(a, [hatch[0] + (rand() - 0.5) * 3, WATER_Y - 0.2 - rand() * 0.2, hatch[1] + (rand() - 0.5) * 2]));
  const settleOn = (a, n) => { const t = rand() * 6.28; a.h = [Math.cos(t), Math.sin(t) * 0.3, Math.sin(t)]; walk.attach(a, n); n.user = a; };
  const scatter = (a, ok0) => {
    const ok = (n) => n.flat > 0.62 && n.open && ok0(n); for (let t = 0; t < 4000; t++) { const n = nav.nodes[(rand() * nav.nodes.length) | 0]; if (ok(n) && !n.user) return settleOn(a, n); }
    const n = nav.nodes.find((q) => q.wet === (a.species !== 'frog') && !q.user && q.open); if (n) settleOn(a, n); // the wished places are all taken: any free one will do, nobody stays without
  };
  by.oto.forEach((a, i) => { a.rideOn = 0.05 * a.len + 0.004; a.swims = true; scatter(a, (n) => walk.otoOk(n) && (i < 2 ? n.kind === 'glass' && n.nz < -0.5 : n.kind === 'hard' && n.z > -1.5 && n.ny > -0.2) && n.y < WATER_Y - 0.8); });
  const AMANO = LY.amano ?? 12, CHERRY = LY.cherry ?? 40, bins = new Array(24).fill(0), binOf = (n) => clamp(Math.floor((n.x + HALF.x) / 3), 0, 7) + 8 * clamp(Math.floor((n.z + HALF.z) / 3), 0, 2), wanted = new Set();
  const shrimp = (species, n, len) => { const base = rig.alloc(n); for (let i = 0; i < n; i++) { const a = makeAgent(M, species, i, base + i, len, rand); a.name = `${species === 'amano' ? 'Amano' : 'Cherry'} shrimp ${i + 1}`; a.q = [0, 0, 0, 1]; a.anim = { flex: 0.16, swim: 0, walk: rand() * 6, walkA: 0, pick: rand() * 6, pickA: 1, beat: 0 }; if (species === 'cherry') a.female = i % 5 < 3 ? 1 : 0; a.len *= species === 'amano' ? 0.72 + rand() * 0.4 : rand() < 0.35 ? 0.42 + rand() * 0.3 : a.female ? 0.95 + rand() * 0.2 : 0.78 + rand() * 0.12; // half-grown ones, males, big females
       a.tint = species === 'amano' ? 0 : 1; a.clear = species === 'amano' ? 0.85 + rand() * 0.15 : a.female ? rand() * 0.22 : 0.5 + rand() * 0.25; a.saddle = a.female && rand() < 0.4 ? 1 : 0; a.berried = a.female && !a.saddle && rand() < 0.35 ? 1 : 0; a.rideOn = small.SHRIMP_RIDE * a.len; { const low = Math.min(...bins.filter((_, k) => !wanted.has(k))); let got = false; scatter(a, (n) => { const ok = !n.user && walk.shrimpOk(n) && n.y < WATER_Y - 0.6 && n.ny > 0.1 && bins[binOf(n)] === low; if (ok) { got = true; bins[binOf(n)]++; } return ok; }); if (!got) { bins.forEach((v, k) => { if (v === low) wanted.add(k); }); scatter(a, (n) => walk.shrimpOk(n) && n.y < WATER_Y - 0.6); } } /* all over the tank from the start */ if (rand() < 0.4) walk.startOnLeaf(M, a); add(a); } return base; };
  const shrimpBase = shrimp('amano', AMANO, 0.46); shrimp('cherry', CHERRY, 0.25);
  const shell = makeAgent(M, 'shell', 0, rig.alloc(1), 0.25, rand); Object.assign(shell, { q: [0, 0, 0, 1], nx: 0, ny: 1, nz: 0, h: [1, 0, 0], gone: true, life: 0, tint: 2, clear: 0.95, saddle: 0, berried: 0, anim: { flex: 0.2, swim: 0, walk: 0, walkA: 0, pick: 0, pickA: 0, beat: 0 } }); M.shell = shell;
  M.castShell = (a) => { Object.assign(shell, { x: a.x + a.nx * a.ride, y: a.y + a.ny * a.ride, z: a.z + a.nz * a.ride, len: a.len, gone: false, life: 420, q: [...a.q], seed: a.seed }); };
  walk.snailGround(M); const SNAILS = LY.snails ?? 6, snailBase = rig.alloc(SNAILS); for (let i = 0; i < SNAILS; i++) { const a = makeAgent(M, 'snail', i, snailBase + i, 0.2, rand); Object.assign(a, { name: NAMES.snail[i], q: [0, 0, 0, 1], rideOn: 0, tuck: 0, wave: rand() * 9 }); scatter(a, (n) => n.wet && n.ways && (i < 3 ? n.kind === 'glass' && n.nz < 0.5 : n.kind === 'hard' && n.z > -1) && n.y < 5 && n.y > 0.6); if (!a.node) scatter(a, (n) => n.wet && n.ways); if (!a.node) scatter(a, (n) => n.wet && n.kind !== 'bed'); if (i % 3 === 2) walk.snailOnLeaf(M, a); add(a); }
  const loachShade = []; for (const a of (by.kuhli ||= [])) { a.swims = false; for (const s of [0.26, 0.74]) loachShade.push({ species: 'kuhli', loach: a, s }); } // they have a way of moving of their own
  M.landNodes = land.landNodes(M); if (M.landNodes.length < 5) M.landNodes = nav.nodes.filter((n) => !n.wet);
  M.perches = nav.nodes.filter((n) => n.kind === 'hard' && n.y > WATER_Y + 0.6 && n.y < 10.4 && n.ny > 0.75); if (!M.perches.length) M.perches = M.landNodes; if (!M.landNodes.length) M.landNodes = M.perches = nav.nodes.slice(0, 40);
  const FROGS = LY.openFloor ? 0 : 2, frogBase = rig.alloc(FROGS); for (let i = 0; i < FROGS; i++) { const a = makeAgent(M, 'frog', i, frogBase + i, 0.21, rand); const front = M.landNodes.filter((n) => n.z > -2.2), n = (front.length ? front : M.landNodes)[(rand() * (front.length || M.landNodes.length)) | 0]; Object.assign(a, { name: NAMES.frog[i], female: i, q: [0, 0, 0, 1], h: [0.6, 0, 0.8], nx: n.nx, ny: n.ny, nz: n.nz, x: n.x, y: n.y, z: n.z, anim: { leap: 0, crouch: 0, throat: 0, head: 0, breath: 0 } }); add(a); }
  M.butterfly = land.makeButterfly(M, rig.alloc(1)); const bitBase = rig.alloc(200), walkers = loachShade, shadeBase = rig.alloc(walkers.length); M.bits = createBits(M, bitBase, 200); land.initTails(M);
  M.puff = (x, z, n) => { if (!sim.mute) M.bits.puff(x, z, n); }; M.bubbles = (x, y, z) => { if (!sim.mute) M.bits.bubbles(x, y, z); }; M.scent = M.bits.scent; M.crumble = M.bits.crumble;
  const GRAINS = 480, grainBase = rig.alloc(GRAINS); M.grains = createGrains(M, grainBase, GRAINS); M.gang = bottom.makeGang(M); if (by.kuhli.length) makeLoaches(M, by.kuhli);
  const broodBase = M.den && by.ram.length === 2 ? rig.alloc(EGGS + FRY + YOUNG) : -1; if (broodBase >= 0) M.brood = createBrood(M, broodBase);

  // ---- draw ----
  const skinOf = (k) => ({ color: k.c, roughness: k.r, metalness: k.m, normal: k.n, emissive: k.e, ao: k.ao, specular: k.sp, mask: k.a.greaterThan(0.5), translucency: k.tr, plates: [k.gn, k.gp], solid: true });
  for (const [name, sp] of KINDS) {
    const where = name === 'hatchet' ? 'both' : 'wet';
    rig.draw({ name: `${name} body`, geometry: fishBody(sp), base: sp.base, count: sp.count, where, pose: bodyPose(sp), surface: (T) => skinOf(bodySurface(name, sp, rig, sp.base)(T)) });
    rig.draw({ name: `${name} fins`, geometry: fishFins(sp), base: sp.base, count: sp.count, where, pose: finPose(sp), surface: finSurface(name, sp, rig, sp.base), shadow: false, order: 1 });
  }
  rig.draw({ name: 'shrimp inner', geometry: small.shrimpInner(), base: shrimpBase, count: AMANO + CHERRY, pose: small.shrimpPose, surface: small.shrimpSurface(rig, shrimpBase, true), shadow: false });
  rig.draw({ name: 'shrimp shell', geometry: small.shrimpShell(), base: shrimpBase, count: AMANO + CHERRY + 1, pose: small.shrimpPose, surface: small.shrimpSurface(rig, shrimpBase, false), order: 2 });
  rig.draw({ name: 'nerites', geometry: small.snailGeo(), base: snailBase, count: SNAILS, where: 'both', pose: small.snailPose, surface: small.snailSurface(rig, snailBase) });
  rig.draw({ name: 'frogs', geometry: small.frogGeo(), base: frogBase, count: FROGS, where: 'both', pose: small.frogPose, surface: small.frogSurface(rig, frogBase) });
  const fly = rig.draw({ name: 'glasswing', geometry: small.butterflyGeo(), base: M.butterfly.slot, count: 1, where: 'dry', pose: small.butterflyPose, surface: small.butterflySurface(), mirror: false, order: 3 });
  rig.draw({ name: 'bits', geometry: small.bitGeo(), base: bitBase, count: 200 + walkers.length, where: 'both', pose: small.bitPose, surface: small.bitSurface(rig, bitBase), mirror: false, shadow: false, order: 1 });

  rig.draw({ name: 'grains', geometry: small.grainGeo(), base: grainBase, count: GRAINS, pose: small.grainPose, surface: small.grainSurface(rig, grainBase), mirror: false, shadow: false });

  let nursery = null; if (M.brood) {
    const eggs = rig.draw({ name: 'cichlid eggs', geometry: small.eggGeo(), base: broodBase, count: EGGS, pose: small.eggPose, surface: small.eggSurface(rig, broodBase), mirror: false, shadow: false });
    const fry = rig.draw({ name: 'young cichlids', geometry: small.fryGeo(), base: broodBase + EGGS, count: FRY, pose: small.fryPose, surface: small.frySurface(rig, broodBase + EGGS), mirror: false, shadow: false, order: 1 });
    // Half grown they are small copies of their parents: the same body, mouth and skin, with a larger eye, a shorter snout and short soft fins.
    const kid = youngOf(FISH.ram), kids = broodBase + EGGS + FRY, body = { geometry: fishBody(kid), pose: bodyPose(kid), skin: bodySurface('ram', kid, rig, kids) };
    const young = rig.draw({ name: 'half-grown cichlids', geometry: body.geometry, base: kids, count: YOUNG, pose: body.pose, surface: (T) => skinOf(body.skin(T)) });
    const youngFins = rig.draw({ name: 'half-grown fins', geometry: fishFins(kid), base: kids, count: YOUNG, pose: finPose(kid), surface: finSurface('ram', kid, rig, kids), shadow: false, order: 1 });
    nursery = { eggs, fry, young, youngFins };
  }

  // ---- the director of rare events ----
  const day = () => M.day > 0.25, dusk = () => Math.abs(M.hour - 19.5) < 1.5 || Math.abs(M.hour - 7) < 1;
  const EVENTS = [ // name, per hour, condition, action, big
    ['spar', 45, day, () => school.spar(M)], ['display', 40, day, () => school.display(M)], ['flash', 16, () => day() && M.t - (M.scareT || 0) > 60, () => school.flash(M)], ['ram tiff', 26, day, () => bottom.ramTiff(M)], ['cory dash', 0.7, () => true, () => { const c = by.cory.filter((a) => a.state !== 'air dash').slice(0, 2); c.forEach((a) => bottom.airDash(M, a)); M.log('The corys dashed up for air together'); M.highlight(() => [c[0].x, c[0].y, c[0].z], 1.2, 'Corys gulp air', 0.8, 7); return true; }],
    ['ram display', 1.5, day, () => bottom.ramDisplay(M)], ['moult', 0.3, () => M.day < 0.3 || rand() < 0.3, () => walk.startMoult(M), 1], ['frenzy', 0.4, () => M.moulted > 0 && M.t - M.moulted < 1800, () => walk.frenzy(M)],
    ['insect', 6, () => M.hour > 6 && M.hour < 21.5, () => M.bits.insect()], ['insect dusk', 9, dusk, () => M.bits.insect()], ['jump', 0.05, () => day() && !sim.mute, () => school.jump(M, by.hatchet[(rand() * by.hatchet.length) | 0]), 1], ['jump scared', 60, () => by.hatchet.some((a) => a.fear > 0.9), () => school.jump(M, by.hatchet.find((a) => a.fear > 0.9))],
    ['call', 3, () => dusk() || Math.abs(M.hour - 9) < 1, () => land.callBout(M)], ['call day', 0.6, day, () => land.callBout(M)], ['glasswing', 0.25, day, () => land.visit(M), 1],
  ];
  const WHO = { spar: 'cardinal', 'ram tiff': 'ram', 'ram display': 'ram', 'cory dash': 'cory', jump: 'hatchet', call: 'frog', 'call day': 'frog', glasswing: 'frog' }; // who has to be there
  for (let i = EVENTS.length - 1; i >= 0; i--) if (by[WHO[EVENTS[i][0]]]?.length === 0) EVENTS.splice(i, 1);
  let quiet = 0, lastBig = -999;
  const direct = (dt) => { quiet += dt; const boost = quiet > 480 ? Math.min(3, 1 + (quiet - 480) / 240) : 1; for (const [n, rate, ok, go, big] of EVENTS) if (rand() < (rate * boost * dt) / 3600 && ok() && !(big && M.t - lastBig < 180) && go()) { if (n !== 'insect' && n !== 'insect dusk') quiet = 0; if (big) lastBig = M.t; } };

  // ---- the loop ----
  const THINK = { cardinal: school.thinkSchool, rummynose: school.thinkSchool, hatchet: school.thinkHatchet, ram: bottom.thinkRam, cory: bottom.thinkCory, oto: walk.thinkOto, amano: walk.thinkShrimp, cherry: walk.thinkShrimp, snail: walk.thinkSnail, frog: land.thinkFrog, kuhli: thinkLoach };
  const STEER = { cardinal: school.steerSchool, rummynose: school.steerSchool, hatchet: school.steerHatchet, ram: bottom.steerRam, cory: bottom.steerCory };
  const MOVE = { oto: walk.moveOto, amano: walk.moveShrimp, cherry: walk.moveShrimp, snail: walk.moveSnail, frog: land.moveFrog, kuhli: moveLoach };
  const out = [0, 0, 0];
  /** The known way out did not help: whichever way has the most room for its body, a little differently each time. */
  const gap = (a) => {
    let best = null, bs = -9; for (let i = 0; i < 26; i++) {
      const t = i * 2.4, v = ((i + 0.5) / 26) * 1.7 - 0.7, h = Math.sqrt(1 - v * v), x = Math.cos(t) * h, z = Math.sin(t) * h; let room = 9; for (const d of [0.2, 0.4, 0.65, 0.9]) room = Math.min(room, nav.hard(a.x + x * d, a.y + v * d, a.z + z * d) + 0.02 * d);
      const s = Math.min(room, 0.4) + 0.3 * Math.min(1, nav.hard(a.x + x * 0.9, a.y + v * 0.9, a.z + z * 0.9)) + a.rand() * 0.12 * a.deadEnds; if (s > bs) { bs = s; best = [x, v, z]; }
    } return best;
  };
  const unstick = (a) => { if (a.tight) { a.mark = null; return; } // wants to go somewhere, gets nowhere: take the known way out for a few seconds
    if (!a.mark || M.t - a.mark[3] > 9) { if (a.mark && a.trying > 5 && Math.hypot(a.x - a.mark[0], a.y - a.mark[1], a.z - a.mark[2]) < 0.35) { a.deadEnds = (a.deadEnds || 0) + 1; a.exit = a.deadEnds > 1 && a.species !== 'cory' ? gap(a) : a.species === 'cory' ? a.exit : null; a.free = M.t + 5 + a.rand() * 4; a.until = 0; if (a.species === 'cory') a.goal = null; } else a.deadEnds = 0; a.mark = [a.x, a.y, a.z, M.t]; a.trying = 0; }
    if (a.ws > (a.species === 'cory' ? 1 : 0.3) && !(a.pausing > 0) && !(a.species === 'hatchet' && a.state !== 'regroup')) a.trying++;
  };
  /** An animal whose numbers broke goes back to its last good place, still and straight, and the others never notice. */
  function recover(a) {
    if (!a.broke) console.error(`life: ${a.name || a.species} (${a.state}) lost its position: ${Object.entries(a).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v)).map(([k]) => k).join(' ')}`);
    a.broke = (a.broke || 0) + 1; const g = a.good || [0, 3, 0, 0], bad = (v) => Array.isArray(v) && v.some((q) => typeof q === 'number' && !Number.isFinite(q));
    for (const k in a) { if (typeof a[k] === 'number' && Number.isNaN(a[k])) a[k] = 0; else if (k !== 'good' && bad(a[k])) a[k] = k === 'q' || k === 'fq' ? [0, 0, 0, 1] : k === 'h' ? [1, 0, 0] : k === 'trail' ? [] : null; }
    if (a.anim) for (const k in a.anim) if (!Number.isFinite(a.anim[k])) a.anim[k] = 0;
    [a.x, a.y, a.z, a.yaw] = g; a.speed = a.yr = a.pr = a.rr = a.pitch = a.roll = a.bend = a.bendB = a.amp = a.sx = a.sy = a.sz = a.gv = a.vx = a.vy = a.vz = a.escV = 0; a.h1 = a.h2 = a.yaw; a.h2v = a.sway = a.swayV = 0; a.pl = 1e9; a.tx = a.x; a.ty = a.y; a.tz = a.z; a.until = 0; a.pk = null; if (!a.nx && !a.ny && !a.nz) a.ny = 1;
    if (a.shoal && !Number.isFinite(a.shoal.x + a.shoal.y + a.shoal.z)) { a.shoal.x = a.x; a.shoal.y = a.y; a.shoal.z = a.z; }
  }
  let slowT = 0, eventT = 0, lastDay = 1;
  function step(dt) {
    nav.follow(dt); M.t += dt; M.clock = U.time.value; M.day = sim.day ?? world.lights.daylight; M.hour = sim.hour ?? world.lights.hour; M.flow = U.flow.value; M.excite *= Math.exp(-dt / 25);
    if (M.day - lastDay > 0.3 || lastDay - M.day > 0.3) { for (const a of by.cardinal) if (rand() < 0.3) startle(M, a, a.x + rand() - 0.5, a.z + rand() - 0.5, 0.6, rand() * 0.2); lastDay = M.day; } // a sudden switch frightens everyone
    lastDay += (M.day - lastDay) * Math.min(1, dt * 0.5);
    for (const a of agents) if (Number.isFinite(a.x + a.y + a.z + a.yaw)) { const g = (a.good ||= [0, 0, 0, 0]); g[0] = a.x; g[1] = a.y; g[2] = a.z; g[3] = a.yaw; } else recover(a);
    for (let i = 0; i < cells.length; i++) if (cells[i].length) cells[i].length = 0;
    for (const a of agents) { if (a.species === 'snail' || a.species === 'frog') continue; cells[clamp(Math.floor(a.x + 14), 0, 27) * 12 + clamp(Math.floor(a.z + 6), 0, 11)].push(a); }
    if ((slowT += dt) > 0.5) { school.thinkShoals(M); bottom.thinkGang(M); slowT = 0; }
    if ((eventT += dt) > 1) { direct(eventT); eventT = 0; for (let i = 0; i < 40; i++) { const n = nav.nodes[(rand() * nav.nodes.length) | 0]; n.algae = Math.min(1, n.algae + 0.1); } }
    M.bits.update(dt); M.grains.update(dt); M.brood?.update(dt); land.moveTails(M, dt); land.moveButterfly(M, dt);
    if (shell.life > 0) { shell.life -= dt; const c = M.flowAt(shell.x, shell.y, shell.z), f = nav.bedAt(shell.x, shell.z) + 0.05; if (shell.y > f && nav.hard(shell.x, shell.y, shell.z) > 0.03) { shell.y -= dt * 0.06; shell.x = clamp(shell.x + c[0] * 0.05 * dt, -11.8, 11.8); shell.z = clamp(shell.z + c[2] * 0.05 * dt, -4.4, 4.4); } if (shell.life <= 0) shell.gone = true; }
    for (const a of agents) {
      a.stateT += dt;
      if (M.t > a.nextThink) { needs(M, a, 1); THINK[a.species](M, a); mood(M, a); if (STEER[a.species]) unstick(a); a.nextThink = M.t + 0.85 + a.rand() * 0.3; }
      const mv = MOVE[a.species]; if (mv) { mv(M, a, dt); continue; }
      if (a.air && a.species === 'hatchet') { school.flyHatchet(M, a, dt); }
      else if (M.t > a.nextSteer) { STEER[a.species](M, a); if (!a.tight) dodge(M, a); if (a.shoal && M.den) bottom.respect(M, a); if (M.leaves && !a.air && !a.tight) M.leaves.steer(a);
        if (a.species === 'cardinal' || a.species === 'rummynose') { a.lost = nav.reachable(a.x, a.y, a.z) ? 0 : (a.lost || 0) + 1; if (a.lost > 30) { a.free = M.t + 4; a.lost = 0; a.deep = (a.deep || 0) + 1; } else if (!a.lost) a.deep = 0; } // drifted into a dead end behind the rocks
        if (a.free > M.t && (a.exit && a.species !== 'cory' ? ([out[0], out[1], out[2]] = a.exit) : nav.wayOut(a.x, a.y, a.z, out))) { a.hover = false; a.face = null; a.wx = out[0]; a.wy = out[1]; a.wz = out[2]; a.ws = 1.1; } a.nextSteer = M.t + 0.075 + a.rand() * 0.02; }
      if (a.air && a.species === 'hatchet') { const x = a.x, y = a.y, z = a.z; swim(M, a, dt); a.x = x; a.y = y; a.z = z; a.spread = 0; a.pecOpen = 0; } else swim(M, a, dt);
      if (a.species === 'cory') { bottom.ground(M, a, dt); const h = nav.hard(a.x, a.y, a.z); if (h < 0.03) { nav.grad(a.x, a.y, a.z, out, nav.hard); const k = Math.min((0.03 - h) * (1 - Math.exp(-dt * 16)), 2 * dt); a.x += out[0] * k; a.y += Math.max(0, out[1]) * k; a.z += out[2] * k; } } // sinking onto the sand never ends inside a stone
      if (a.speed > 1.7 && M.t > (a.stirT || 0)) { const h = a.y - nav.live(a.x, a.z), k = clamp((a.speed * a.len - 0.7) / 2.6, 0.03, 1) * clamp(1.25 - h / 0.5, 0, 1); a.stirT = M.t + 0.14 + 0.1 * a.seed; if (k > 0.02) bottom.stir(M, a, k); } // the faster and the closer over the ground, the more it whirls up
      else if (a.swims && a.amp * a.freq > 1.6 && M.t > (a.stirT || 0) && a.y - nav.live(a.x, a.z) < 0.12 + a.len * 0.2) { a.stirT = M.t + 0.3 + 0.2 * a.seed; bottom.stir(M, a, Math.min(0.1, 0.03 * a.amp * a.freq * a.len)); } // a tail that beats close over the sand lifts the finest of it
      const deep = WATER_Y - a.y; if (deep < 0.5 && !a.air && a.speed * a.len > 0.3 && M.t > (a.wakeT || 0)) { a.wakeT = M.t + 0.17; M.ripple(a.x, a.z, 0.14 + a.len * 0.25, Math.min(0.03, 0.016 * a.speed * a.len) * (a.species === 'hatchet' ? 0.65 : 1) * (1 - deep / 0.5)); } // the water bulges over a fish close under it
    }
    collide(M, dt);
    for (const a of agents) if (a.swims && !a.air && !a.attached && !a.fly) offWalls(M, a, dt);
    if (M.den) for (const a of by.ram) if (a.tight) M.den.hold(a, a.len * 0.06, a.len * 0.15, 1 - Math.exp(-dt * 20));
    if (M.leaves) for (const a of agents) if (a.swims && !a.air && !a.attached && !a.fly && !a.tight) M.leaves.push(a, dt);
    for (const a of agents) if (a.swims && !a.air && !a.attached) { a.y = Math.min(a.y, WATER_Y - 0.02); if (a.low) a.y = Math.max(a.y, nav.live(a.x, a.z) + 0.03); }
  }
  // Everybody who moves through plants or stands in them, whatever species a tank has cast. Not who sits on a leaf: that one carries it.
  const P1 = [0, 0, 0], P2 = [0, 0, 0], touching = [], bulk = {}, WALKER = { amano: [0.08, 0.06], cherry: [0.08, 0.06], snail: [0.15, 0.17], kuhli: [0.04, 0.04], frog: [0.08, 0.08] };
  const bulkOf = (n) => (bulk[n] ??= WALKER[n] || (FISH[n]?.U ? [Math.max(...FISH[n].U.map((u, i) => (u + FISH[n].D[i]) / 2)), Math.max(...FISH[n].W)] : [0.08, 0.08])); // half height and half width, per length
  /** Tells the plants and the fine dust who is moving where, the nearest to the eye first. */
  function touch(c) {
    touching.length = 0;
    for (const a of agents) {
      if (a.gone || a.leafOn || a.state === 'buried' || (a.y > WATER_Y + 0.3 && !a.fly) || !(a.swims || a.fly || a.trail || a.anim || a.species === 'snail')) continue;
      const v = a.trail ? a.speed || 0 : a.swims && !a.fly && !a.attached ? a.speed * a.len : 0, o = (a.mass ||= {}), [h, w] = bulkOf(a.species), q = a.q, L = a.len;
      o.d = (a.x - c.x) ** 2 + (a.y - c.y) ** 2 + (a.z - c.z) ** 2; o.r = L * h; o.b = L * w; o.x = a.x; o.y = a.y; o.z = a.z; o.ax = o.ay = o.az = 0;
      const beat = a.swims && !a.air && !a.attached ? 6.283 * waveSize(1) * a.amp * a.freq * L * Math.cos((0.9 - a.phase) * 6.283) : 0; // the tail throws the water, and what hangs in it, from side to side
      o.vx = (v ? Math.cos(a.yaw) * v : a.vx || 0) - Math.sin(a.yaw) * beat; o.vy = v ? Math.sin(a.pitch) * v : a.vy || 0; o.vz = (v ? Math.sin(a.yaw) * v : a.vz || 0) + Math.cos(a.yaw) * beat;
      if (a.trail) { // a loach winds: two pieces, each straight enough
        const t = (a.mass2 ||= {}), put = (o, s, e) => { spineAt(a, s, P1); spineAt(a, e, P2); o.x = (P1[0] + P2[0]) / 2; o.y = (P1[1] + P2[1]) / 2; o.z = (P1[2] + P2[2]) / 2; o.ax = (P1[0] - P2[0]) / 2; o.ay = (P1[1] - P2[1]) / 2; o.az = (P1[2] - P2[2]) / 2; };
        Object.assign(t, o); put(o, 0.03, 0.45); put(t, 0.45, 0.9); touching.push(t);
      } else if (q) { // from the tail root to a little before the nose: the bow wave parts the leaves before the body is there
        const X = 1 - 2 * (q[1] * q[1] + q[2] * q[2]), Y = 2 * (q[0] * q[1] + q[3] * q[2]), Z = 2 * (q[0] * q[2] - q[3] * q[1]), fore = 0.28 * L + Math.min(0.4, v * 0.12), aft = a.swims ? 0.5 * L : 0.34 * L, m = (fore - aft) / 2, l = (fore + aft) / 2;
        o.x += X * m; o.y += Y * m; o.z += Z * m; o.ax = X * l; o.ay = Y * l; o.az = Z * l;
      }
      touching.push(o);
    }
    touching.sort((p, q) => p.d - q.d); world.touch.set(touching);
  }
  function write() {
    const d = rig.data;
    for (const [n] of KINDS) for (const a of by[n]) if (n === 'oto') walk.writeCling(a, d, writeFish); else if (n === 'kuhli') writeLoach(a, d); else writeFish(a, d);
    for (const a of by.amano) walk.writeShrimp(a, d); for (const a of by.cherry) walk.writeShrimp(a, d); walk.writeShrimp(shell, d);
    for (const a of by.snail) walk.writeSnail(a, d); for (const a of by.frog) land.writeFrog(a, d); land.writeButterfly(M.butterfly, d); M.bits.write(d); if (M.brood) { M.brood.write(d); for (const k in nursery) nursery[k].hidden = !M.brood.shows[k === 'youngFins' ? 'young' : k]; } /* only what is there costs a draw */ M.bits.shades(d, shadeBase, walkers); M.grains.write(d, d.length / 2); fly.hidden = M.butterfly.state === 'away';
  }
  const viewer = { x: 0, y: 0, z: 0, calm: 0 }; let cpu = 0, paused = false;
  world.onUpdate((dt0, camera) => {
    const dt = clamp(dt0 || 0, 0, 0.05); // the first animation frame can carry a negative step
    if (paused || dt <= 0) { rig.settle(); return; }
    const t0 = performance.now(), c = camera.position;
    // A camera that lunges through the water is an animal too.
    const v = Math.hypot(c.x - viewer.x, c.y - viewer.y, c.z - viewer.z) / Math.max(dt, 1e-3); if (M.viewer && v > 9 && v < 200 && Math.abs(c.x) < HALF.x && Math.abs(c.z) < HALF.z && c.y < WATER_Y && rand() < dt * 2) life.startle(c, 0.6);
    viewer.x = c.x; viewer.y = c.y; viewer.z = c.z; M.viewer = [c.x, c.y, c.z];
    rig.begin(); if (!POSED) step(dt); else M.clock = U.time.value; if (world.touch) touch(c); write(); rig.end(camera); cpu += (performance.now() - t0 - cpu) * 0.03;
  });

  const moveLeaves = world.litter?.loose.length ? world.litter.start(M) : null; if (moveLeaves) world.onUpdate((dt) => { if (!paused && !POSED && dt > 0) moveLeaves(clamp(dt, 0, 0.04)); });
  let shown = null, shownT = -99;
  const life = world.life = {
    agents, M, sim, step, rig, feel: touch, max: MAX,
    /** Drops food through the surface at x, z. */
    feed(x, z, kind = 'flakes') { M.bits.feed(x, z, kind); M.excite = 1; for (const a of agents) if (a.swims && a.bold > 0.55) a.hunger = Math.max(a.hunger, 0.35); M.log(kind === 'wafer' ? 'A wafer is sinking to the bottom' : 'Flakes are drifting on the surface'); M.highlight(() => { const f = M.foods[0]; return f ? [f.x, Math.min(f.y, WATER_Y - 0.3), f.z] : [x, 5, z]; }, 1.6, 'Feeding time', 1.1, 22); },
    startle(p, strength = 1) { const R = 1.5 + strength * 2.5; for (const a of agents) { const d = dist(a, p); if (d < R && a.rand() < 0.88) startle(M, a, p.x, p.z, strength * clamp(1.25 - d / R, 0.3, 1), d * 0.09 + a.rand() * 0.03); } M.log('Something startled the fish'); },
    get events() { return log; },
    /** The best thing to look at now, steady enough for a slow camera. */
    interesting() {
      for (let i = hits.length - 1; i >= 0; i--) if (hits[i].to < M.t) hits.splice(i, 1);
      const live = hits.slice().sort((p, q) => q.score - p.score)[0];
      if (live) { if (shown !== live) { shown = live; shownT = M.t; } }
      else if (!shown || !shown.idle || M.t - shownT > 24 + shown.seed * 20) {
        const g = (l, r, label) => ({ idle: true, seed: rand(), at: () => { let x = 0, y = 0, z = 0; for (const a of l) { x += a.x; y += a.y; z += a.z; } return [x / l.length, y / l.length, z / l.length]; }, radius: r, label });
        const s = M.shoals.filter((q) => q.size > 6)[(rand() * M.shoals.filter((q) => q.size > 6).length) | 0] ?? M.shoals[0], one = (l) => [l[(rand() * l.length) | 0]];
        const o = [[0.3, () => ({ idle: true, seed: rand(), at: () => [s.x, s.y, s.z], radius: 1.8, label: LY.fish ? FISH[s.species].label : s.species === 'cardinal' ? 'Cardinal tetras' : 'Rummynose tetras' })], [0.18, () => g(by.ram, 1, LY.fish ? FISH.ram.label : 'The cichlid pair'), by.ram], [0.16, () => g(one(by.cory), 0.8, 'Corydoras on the sand'), by.cory], [0.1, () => g(one(by.amano), 0.45, 'An Amano shrimp at work'), by.amano], [0.1, () => g(one(by.cherry), 0.35, 'A cherry shrimp grazing'), by.cherry], [0.08, () => g(one(by.hatchet), 0.7, 'Hatchetfish under the surface'), by.hatchet], [0.05, () => g(one(by.oto), 0.4, 'An oto rasping'), by.oto], [0.05, () => g(one(by.snail), 0.35, 'A nerite'), by.snail]].filter((q) => q[2]?.length !== 0);
        const loose = by.kuhli.filter((a) => a.state !== 'hide' && a.state !== 'buried'); if (M.day < 0.2 && loose.length) o.push([0.25, () => g(one(loose), 0.8, 'A kuhli loach')]);
        if (M.day > 0.2 && by.frog.length) o.push([0.1, () => g(one(by.frog), 0.45, 'A mimic poison frog')]);
        let k = rand() * o.reduce((p, q) => p + q[0], 0), i = 0; while (i < o.length - 1 && (k -= o[i][0]) > 0) i++; shown = o[i][1](); shownT = M.t;
      }
      const p = shown.at(); return { position: { x: p[0], y: p[1], z: p[2] }, radius: shown.radius, label: shown.label };
    },
    list: () => agents.map((a) => ({ species: a.species, name: a.name, state: a.state, position: { x: a.x, y: a.y, z: a.z }, heading: a.h ? Math.atan2(a.h[2], a.h[0]) : a.yaw, length: a.len, needs: { hunger: a.hunger, energy: a.energy, fear: a.fear, curiosity: a.curious } })),
    stats: () => ({ cpu: +cpu.toFixed(3), triangles: rig.tris(), animals: agents.length, nodes: nav.nodes.length, land: M.landNodes.length }),
    pause(v = true) { paused = v; },
  };
  for (let i = 0; i < (LY.settle ?? 240); i++) { sim.mute = true; step(1 / 30); } sim.mute = false; log.length = 0; hits.length = 0; // let everybody find their place
  if (POSED) LY.arrange(by, M, nav); if (POSED) for (const a of agents) if (a.swims && a.species !== 'oto') quat(a.yaw, a.pitch, 0, a.q);
  write(); rig.settle();
  console.log('life', JSON.stringify(life.stats()));
}
