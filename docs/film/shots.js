// The film: every shot with its hour, length and camera path, so that pictures and film can be made again at any time.
// node scripts/film.mjs --cut wide|tall [--only eye,night] [--look]   Units are tank units (10 cm). u runs from 0 to 1 over the shot.
// find: runs before the shot until it returns something true. cam: returns { p, t, fov }, fov being the upright angle.
const glide = (u) => u * u * (3 - 2 * u);
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

/** A pull back that feels even: the picture grows by the same share every second. */
const grow = (a, b, k) => a * (b / a) ** k;

const move = (a, b) => (d, s, u) => { const k = glide(u); return { p: mix(a.p, b.p, k), t: mix(a.t, b.t, k), fov: a.fov + ((b.fov ?? a.fov) - a.fov) * k }; };

export const SHOTS = [
  {
    name: 'eye', sec: 9, hour: 13, warm: 2,
    // A cichlid that shows its side near the front pane, with nothing in between.
    find: (d, s) => {
      const M = d.world.life.M;
      const ok = d.world.life.agents.filter((a) => a.species === 'ram' && !a.female && a.z > 1.2 && Math.abs(Math.cos(a.yaw)) > 0.93 && a.y > 0.8 && M.nav.clear(a.x, a.y, Math.min(4.2, a.z + 0.6)) > 0.12 && M.nav.clear(a.x, a.y, Math.min(4.2, a.z + 1.2)) > 0.1);
      s.fish = ok.sort((a, b) => b.z - a.z)[0]; return !!s.fish;
    },
    cam: (d, s, u, dt) => {
      const f = s.fish, k = glide(Math.min(1, Math.max(0, (u - 0.3) / 0.7))), head = [f.x + Math.cos(f.yaw) * 0.17, f.y + 0.03, f.z];
      s.at = s.at ? mix(s.at, head, 1 - Math.exp(-dt * 3)) : head;
      const tall = grow(s.tall ? 0.95 : 0.52, s.tall ? 30 : 15.5, k), z = grow(4.4, 41, k), t = mix(s.at, [0.6, 5.3, 0], k ** 2.4);
      return { p: [t[0] + 0.5 * (1 - k), t[1] + 0.2 + 0.4 * k, s.at[2] + z], t, fov: (2 * Math.atan(tall / 2 / z) * 180) / Math.PI };
    },
  },
  { name: 'school', sec: 4.5, hour: 13, warm: 3, cam: move({ p: [8.4, 2.2, 3.4], t: [0, 3.0, -1.2], fov: 46 }, { p: [7.2, 2.5, 3.1], t: [-0.6, 3.1, -1.2], fov: 46 }) },
  {
    name: 'cory', sec: 4.5, hour: 12, warm: 1,
    find: (d, s) => { s.fish = d.world.life.agents.filter((a) => a.species === 'cory' && a.z > 0.8 && Math.abs(Math.sin(a.yaw)) < 0.8 && d.world.life.M.nav.clear(a.x, a.y + 0.2, Math.min(4.2, a.z + 1)) > 0.15).sort((a, b) => b.z - a.z)[0]; return !!s.fish; },
    cam: (d, s, u, dt) => { const f = s.fish, at = [f.x, f.y + 0.08, f.z]; s.at = s.at ? mix(s.at, at, 1 - Math.exp(-dt * 1.6)) : at; const [x, y, z] = s.at; return { p: [x + 1.1 - 0.5 * u, y + 0.35, z + 1.9], t: [x, y + 0.05, z], fov: s.tall ? 50 : 30 }; },
  },
  {
    name: 'food', sec: 5.5, hour: 14, warm: 4, begin: (d) => { d.world.life.feed(3.6, 1.6); d.world.life.feed(4.2, 1.9); },
    cam: move({ p: [5.6, 4.9, 4.0], t: [3.7, 5.6, 1.4], fov: 44 }, { p: [5.3, 4.8, 4.0], t: [3.7, 5.4, 1.4], fov: 44 }),
  },
  {
    name: 'shrimp', sec: 4, hour: 13, warm: 1,
    find: (d, s) => { s.fish = d.world.life.agents.filter((a) => (a.species === 'amano' || a.species === 'cherry') && a.ny > 0.6 && a.y > 0.6 && a.z > 0 && [0.4, 0.8, 1.2].every((q) => d.world.life.M.nav.clear(a.x + q * 0.4, a.y + q * 0.45, a.z + q) > 0.12)).sort((a, b) => b.len - a.len)[0]; return !!s.fish; },
    cam: (d, s, u, dt) => { const f = s.fish, at = [f.x, f.y + 0.05, f.z]; s.at = s.at ? mix(s.at, at, 1 - Math.exp(-dt * 1.5)) : at; const [x, y, z] = s.at; return { p: [x + 0.55 - 0.25 * u, y + 0.42, z + 1.05], t: [x, y, z], fov: s.tall ? 46 : 28 }; },
  },
  { name: 'leaves', sec: 4, hour: 9, warm: 1, cam: move({ p: [-3.2, 8.2, 6.6], t: [-7.6, 8.3, 0], fov: 30 }, { p: [-4.2, 8.0, 6.2], t: [-7.8, 8.2, 0], fov: 30 }) },
  {
    name: 'night', sec: 12, hour: (u) => 17.5 + 5.7 * glide(Math.min(1, u / 0.72)), warm: 2,
    cam: (d, s, u) => { const k = glide(u); return s.tall ? { p: [6 - 2 * k, 4.6, 34], t: [0.4, 5.2, 0], fov: 46 - 3 * k } : { p: [10.5 - 1.6 * k, 4.4, 29.5 - 1.2 * k], t: [-0.3, 5.3, 0], fov: 29 }; },
  },
];
export { glide, mix, grow };
