// One family of line icons, all of our own. 24 unit grid, one stroke weight, round ends; solid dots only for things that glow or float.
// Aperture: each blade runs along one side of a hexagon and on to the rim.
const blades = Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3, r = 4, x = 12 + r * Math.cos(a), y = 12 + r * Math.sin(a), d = a + (2 * Math.PI) / 3; return `M${x.toFixed(2)} ${y.toFixed(2)}L${(x + 9.49 * Math.cos(d)).toFixed(2)} ${(y + 9.49 * Math.sin(d)).toFixed(2)}`; }).join('');
const rays = Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, p = (r) => `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`; return `M${p(6.4)}L${p(8.5)}`; }).join('');
const P = (d) => `<path d="${d}"/>`, C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, D = (x, y, r = 0.95) => `<circle class="dot" cx="${x}" cy="${y}" r="${r}"/>`;
const wave = (y, x0 = 3) => P(`M${x0} ${y}c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0`);
const fish = (x, y) => P(`M${x} ${y}c2.9-4.5 7.4-4.5 10.4 0-3 4.5-7.5 4.5-10.4 0z`) + P(`M${x + 10.4} ${y}l3.4-2.9v5.8z`);
const speaker = P('M3.5 9.75v4.5h3.25L11.5 18V6L6.75 9.75z');
const dots = (n) => { let s = ''; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += D(12 + (i - (n - 1) / 2) * (13 / n), 12 + (j - (n - 1) / 2) * (13 / n), 1.9 / Math.sqrt(n) / (n > 2 ? 1.25 : 1)); return s; };
const ICONS = {
  sound: speaker + P('M14.75 9.25a4 4 0 0 1 0 5.5') + P('M17.25 6.75a7.4 7.4 0 0 1 0 10.5'),
  mute: speaker + P('M15.5 9.75l4.5 4.5m0-4.5l-4.5 4.5'),
  full: P('M4 8.75V4h4.75M15.25 4H20v4.75M20 15.25V20h-4.75M8.75 20H4v-4.75'),
  shrink: P('M8.75 4v4.75H4M20 8.75h-4.75V4M15.25 20v-4.75H20M4 15.25h4.75V20'),
  tank: P('M6 6.75h12v10.5H6z') + P('M6 10h12M3 9v6M21 9v6'),
  hide: P('M3.5 9.5c2.2 3.6 5 5.4 8.5 5.4s6.3-1.8 8.5-5.4M12 14.9v3.35M7 13.35l-1.75 2.8M17 13.35l1.75 2.8'),
  more: P('M3.5 8.25h8.9M17.1 8.25h3.4M3.5 15.75h3.4M11.6 15.75h8.9') + C(14.75, 8.25, 2.35) + C(9.25, 15.75, 2.35),
  close: P('M6 6l12 12M18 6L6 18'),
  clock: C(12, 12, 8.25) + P('M12 7.25V12l3.25 2.25'),
  lapse: P('M2.75 19.5h18.5M4 16.5a8 8 0 0 1 8.7-7.97M19.3 13.2a8 8 0 0 1 .7 3.3') + C(16.7, 9.9, 2.1),
  drift: P('M3 15.5c2.6-8 6.2-8.6 7.4-4.2 1.2 4.6 4.4 5.6 6 1.4.8-2 1.6-3.2 2.8-3.7') + D(20.3, 8.6, 1.35),
  hero: P('M3 6.5h18v11H3z') + P('M3 10.25h18'),
  crossing: wave(15) + P('M12 12.5V7.5M12 9.250C12 6.3 10 4.5 7 4.5c0 2.95 2 4.750 5 4.750zM12 8c0-2.3 1.6-3.750 4.250-3.750C16.250 6.550 14.650 8 12 8zM9.5 18.750h5'),
  inside: wave(5.5) + fish(5, 14.5),
  split: C(12, 12, 8.25) + P('M3.9 12.2c1.5-1.2 2.6-1.2 4 0s2.7 1.2 4.1 0 2.7-1.2 4.1 0 2.5 1.2 4 0'),
  above: P('M7.75 7h8.5L21 14.5H3z') + P('M3 14.5v3.25h18V14.5'),
  macro: P('M5.75 18.25C4.25 10.25 9.5 4.75 19.25 4.75c0 9.75-5.5 15-13.5 13.5zM4 20l8.75-8.75'),
  left: P('M4 8.25l5.5-2.75v11.25L4 20z') + P('M9.5 5.5L20.5 7.25v8.25L9.5 16.75'),
  window: P('M3 5h18v14H3zM8.5 9.5h7v5h-7zM3 5l5.5 4.5M21 5l-5.5 4.5M3 19l5.5-4.5M21 19l-5.5-4.5'),
  track: C(12, 9.25, 3.25) + P('M6 19c.7-3.5 2.9-5.25 6-5.25s5.3 1.75 6 5.25M4.75 6.75L2.5 9l2.25 2.25M19.25 6.75L21.5 9l-2.25 2.25'),
  warmth: P('M12.6 3.5c.3 3.7 4.9 5.6 4.9 10.7a5.5 5.5 0 0 1-11 0c0-2.3 1-4 2.5-5.3.2 1.5.7 2.4 1.6 2.9-.3-3.2.3-5.9 2-8.3z'),
  level: C(12, 12, 3.5) + P(rays),
  table: P('M3 8.25h18M5.25 8.25V19M18.75 8.25V19') + P('M8.5 8.25v5.5c2.3.9 4.7.9 7 0v-5.5'),
  fixture: P('M12 3v5M5.75 14c.4-3.7 2.8-6 6.25-6s5.85 2.3 6.25 6zM8 17.25l-.9 2.75M12 17.25V20M16 17.25l.9 2.75'),
  dof: C(12, 12, 8.25) + P(blades),
  music: C(7.25, 17, 2.5) + C(16.5, 15, 2.5) + P('M9.75 17V6.5L19 4.5V15'),
  water: P('M12 3.75c3.7 4.3 5.5 7.3 5.5 10.25a5.5 5.5 0 0 1-11 0C6.5 11.05 8.3 8.05 12 3.75z'),
  feed: fish(5, 16.25) + D(8, 4.5) + D(12.75, 7.25) + D(16.75, 4) + D(9, 9, 0.75),
  stats: P('M3.5 19.5h17M3.5 15.5l4.25-6 4 3.25 4-7.25 4.5 5'),
  names: P('M12.5 3.75h7.75v7.75l-9 9-7.75-7.75z') + D(16.5, 7.5),
  camera: '<rect x="4" y="4" width="16" height="16" rx="4.6"/>' + C(12, 12, 3.8) + D(16.5, 7.5, 1),
  auto: P('M5.5 18.5L12 5l6.5 13.5M8 13.25h8'), low: D(12, 12, 1.6),
  medium: dots(2), high: dots(3), ultra: dots(4),
};
export const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
