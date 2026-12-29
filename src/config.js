// World units: 1 unit = 10 cm. Origin is the tank centre on the tank floor. y is up, +z faces the default viewer.
export const TANK = { w: 24, h: 11, d: 9, glass: 0.15 };
export const HALF = { x: TANK.w / 2, z: TANK.d / 2 };
import { SCAPE } from './scapes/index.js';
export const WATER_Y = SCAPE.water ?? 6.6;
export const IOR = 1.333;

// Object layers. The frame renders tank contents once per optical path, so every tank object says which volumes it is in.
export const LAYER = { DEFAULT: 0, WET: 1, DRY: 2, MIRROR: 3, SURFACE: 4, SHADOW: 5 };

export const TIERS = {
  still: { pixelRatio: 1, scale: 0.85, shadow: 2048, mirror: 0.6, volumetricSteps: 8, airSteps: 6, density: 1.0, sim: [512, 192] },
  ultra: { pixelRatio: 1.0, scale: 0.77, shadow: 3072, mirror: 0.75, volumetricSteps: 10, airSteps: 10, density: 1.0, sim: [768, 288] },
  high: { pixelRatio: 0.9, scale: 0.67, shadow: 2048, mirror: 0.6, volumetricSteps: 6, airSteps: 8, density: 0.8, sim: [512, 192] },
  medium: { pixelRatio: 0.75, scale: 0.6, shadow: 1024, mirror: 0.5, volumetricSteps: 5, airSteps: 5, density: 0.55, sim: [384, 144] },
  low: { pixelRatio: 0.7, scale: 0.6, shadow: 1024, mirror: 0.35, volumetricSteps: 4, airSteps: 4, density: 0.35, sim: [256, 96] },
};

/** The light fixture: pendants on a steel arch. x positions, height of the light opening, z, size and power share of each. */
// A scape can bring its own rig: rig.lamps = [{ x, z, power, aim: [x, y, z], cone: [inner, outer] degrees, tint: [r, g, b] }]
export const RIG = SCAPE.rig ?? {};
const LAMPS0 = { x: [-7.4, 0, 7.4], y: 17.2, z: -0.3, size: { w: 4.6, h: 0.7, d: 2.6 }, power: [0.8, 1.15, 1] };
export const LAMPS = RIG.lamps ? { ...LAMPS0, y: RIG.y ?? LAMPS0.y, x: RIG.lamps.map((l) => l.x), zs: RIG.lamps.map((l) => l.z), power: RIG.lamps.map((l) => l.power), aim: RIG.lamps.map((l) => l.aim), cone: RIG.lamps.map((l) => (l.cone ?? [30, 44]).map((d) => Math.cos(d * Math.PI / 180))), tint: RIG.lamps.map((l) => l.tint ?? [1, 1, 1]) } : LAMPS0;
/** Top of the table the tank stands on. */
export const TABLE_Y = -0.42;
/** Outflow of the filter: where the glass pipe ends and which way it blows (dx, dz of length 1). */
export const FILTER = { x: 7.9, y: 6, z: -3.7, dx: -0.929, dz: 0.371 };
