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
      const tall = grow(s.tall ? 0.95 : 0.52, s.tall ? 19 : 15.5, k), z = grow(4.4, 41, k), t = mix(s.at, [0.6, 5.3, 0], k ** 2.4);
      return { p: [t[0] + 0.5 * (1 - k), t[1] + 0.2 + 0.4 * k, s.at[2] + z], t, fov: (2 * Math.atan(tall / 2 / z) * 180) / Math.PI };
    },
  },
  {
    name: 'school', sec: 4.5, hour: 13, warm: 3, clear: 0.02,
    // The thick of the cardinals, wherever they are, seen from the front with the tank behind them.
    pick: (d) => { const c = d.world.life.agents.filter((a) => a.species === 'cardinal'), near = (a) => c.filter((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1.5).length; return c.map((a) => [near(a), a]).filter(([n, a]) => n > 16 && a.z > -2 && a.y > 1.6).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, a]) => a); },
    cam: (d, s, u, dt) => {
      const c = d.world.life.agents.filter((a) => a.species === 'cardinal' && Math.hypot(a.x - s.fish.x, a.y - s.fish.y, a.z - s.fish.z) < 1.8), at = ['x', 'y', 'z'].map((k) => c.reduce((n, a) => n + a[k], 0) / c.length);
      s.at = s.at ? mix(s.at, at, 1 - Math.exp(-dt * 1.2)) : at; const [x, y, z] = s.at; return { p: [x + 1.6 - 0.9 * glide(u), y - 0.25, Math.min(4.2, z + 4.4)], t: [x, y, z], fov: s.tall ? 60 : 40 };
    },
  },
  {
    name: 'cory', sec: 4.5, hour: 12, warm: 1,
    pick: (d) => d.world.life.agents.filter((a) => a.species === 'cory' && a.z > 0.3 && a.y < 1.6 && Math.sin(a.yaw) < 0.3).map((a, i, l) => [l.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 1.4).length, a]).filter(([n]) => n > 2).sort((a, b) => b[0] - a[0]).map(([, a]) => a),
    cam: (d, s, u, dt) => { const f = s.fish, at = [f.x, f.y + 0.08, f.z]; s.at = s.at ? mix(s.at, at, 1 - Math.exp(-dt * 1.6)) : at; const [x, y, z] = s.at; return { p: [x + 1.1 - 0.5 * u, y + 0.4, z + 2.3], t: [x, y + 0.05, z], fov: s.tall ? 50 : 30 }; },
  },
  {
    name: 'food', sec: 5.5, hour: 14, warm: 4, begin: (d) => { d.world.life.feed(3.6, 1.6); d.world.life.feed(4.2, 1.9); },
    cam: move({ p: [5.6, 4.9, 4.0], t: [3.7, 5.6, 1.4], fov: 44 }, { p: [5.3, 4.8, 4.0], t: [3.7, 5.4, 1.4], fov: 44 }),
  },
  {
    name: 'shrimp', /* on the sand if possible, where it stands out */ sec: 4, hour: 13, warm: 1,
    pick: (d) => d.world.life.agents.filter((a) => (a.species === 'amano' || a.species === 'cherry') && a.ny > 0.5 && a.z > -1).sort((a, b) => Math.hypot(a.x - 3.2, a.z - 1.4) - Math.hypot(b.x - 3.2, b.z - 1.4)).slice(0, 8),
    cam: (d, s, u, dt) => { const f = s.fish, at = [f.x, f.y + 0.05, f.z]; s.at = s.at ? mix(s.at, at, 1 - Math.exp(-dt * 1.5)) : at; const [x, y, z] = s.at; return { p: [x + 0.55 - 0.25 * u, y + 0.42, z + 1.05], t: [x, y, z], fov: s.tall ? 46 : 28 }; },
  },
  { name: 'leaves', sec: 4, hour: 9, warm: 1, cam: move({ p: [-3.2, 8.2, 6.6], t: [-7.6, 8.3, 0], fov: 30 }, { p: [-4.2, 8.0, 6.2], t: [-7.8, 8.2, 0], fov: 30 }) },
  { name: 'path', sec: 5, hour: 13, warm: 2, cam: (d, s, u) => { const k = glide(u); return s.tall ? { p: [5.4 - 1.2 * k, 3, 20 - 1.5 * k], t: [2.2, 2.9, 0], fov: 30 } : { p: [6.6 - 1.2 * k, 3, 22 - 1.8 * k], t: [3 - 0.4 * k, 2.6, 0], fov: 24 }; } },
  // The other tanks: --tank tea --only tank
  { name: 'tank', sec: 3.4, hour: 13, warm: 4, only: true, cam: (d, s, u) => (s.tall ? { p: [3.6 - 2 * u, 4.6, 31 - 1.5 * u], t: [1.4 - 0.5 * u, 5.2, 0], fov: 27 } : { p: [5.2 - 1.6 * u, 4.4, 27 - 1.2 * u], t: [0, 4.7, 0], fov: 25 }) },
  {
    name: 'night', sec: 12, hour: (u) => 17.5 + 5.7 * glide(Math.min(1, u / 0.72)), warm: 2,
    cam: (d, s, u) => { const k = glide(u); return s.tall ? { p: [6 - 2 * k, 4.6, 34], t: [0.4, 5.2, 0], fov: 33 - 2 * k } : { p: [10.5 - 1.6 * k, 4.4, 29.5 - 1.2 * k], t: [-0.3, 5.3, 0], fov: 29 }; },
  },
];
export { glide, mix, grow };
