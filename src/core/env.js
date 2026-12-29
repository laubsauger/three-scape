// Shared uniforms: the single source of truth for time, light and flow. Everything animated or lit reads from here.
import { uniform as uni, renderGroup } from 'three/tsl';
import { Vector3, Color, Matrix4 } from 'three/webgpu';

const uniform = (v) => uni(v).setGroup(renderGroup);

export const U = {
  time: uniform(0), // simulation seconds
  dt: uniform(0.016),
  frame: uniform(0),
  // Key light: the LED array above the tank. Direction points from the light towards the scene.
  keyDir: uniform(new Vector3(0.1, -1, -0.12).normalize()),
  keyColor: uniform(new Color(1, 1, 1)),
  // Soft window light, low and from the left.
  winDir: uniform(new Vector3(0.75, -0.45, -0.35).normalize()),
  winColor: uniform(new Color(0, 0, 0)),
  // Diffuse light coming down from the open top, and the faint light from the room.
  skyColor: uniform(new Color(0.3, 0.33, 0.36)),
  roomColor: uniform(new Color(0.02, 0.022, 0.026)),
  // Lamps out in the room, that light the back and the sides of the tank.
  fillColor: uniform(new Color(0, 0, 0)),
  moon: uniform(0), // 1 when the lamps have gone down to moonlight
  // Water medium, per unit (10 cm).
  absorb: uniform(new Vector3(0.0165, 0.0075, 0.0125)),
  scatter: uniform(0.0013),
  veil: uniform(new Vector3(0.0022, 0.0032, 0.0036)), // how fast haze gathers along the way; follows scatter, see setWater
  fogColor: uniform(new Color(0.16, 0.36, 0.34)),
  godray: uniform(2.2),
  gi: uniform(1.15), // strength of bounced lamp light
  mist: uniform(0.0002), // light caught by the humid air under the lamps
  caustic: uniform(1.8),
  // A light behind the tank: a soft pool (rgb, centre, reach) and an even wash behind the water, brighter towards the surface.
  backPool: uniform(new Color(0, 0, 0)), backAt: uniform(new Vector3(0, 5, 0)), backReach: uniform(new Vector3(8, 5, 0)), backWash: uniform(new Color(0, 0, 0)), backSky: uniform(0), /* 1: the glow is a sky and stands over the water too */
  halo: uniform(1), // soft glow in the void behind the tank
  flow: uniform(1), // global current strength
  viewProj: uniform(new Matrix4()),
  prevViewProj: uniform(new Matrix4()),
  prevCamera: uniform(new Vector3()),
};
/** What is dissolved in the water of a tank. Everything seen or lit through water follows from it: absorb takes light away per unit (10 cm) in red, green
 *  and blue, scatter makes beams and haze, haze is the colour of what floats in it. Read by transmit() and the light bake, so set it before the first picture. */
export function setWater({ absorb, scatter, haze } = {}) {
  if (absorb) U.absorb.value.set(...absorb);
  if (haze) U.fogColor.value.setRGB(...haze);
  if (scatter) { U.scatter.value = scatter; U.veil.value.set(0.0022, 0.0032, 0.0036).multiplyScalar(scatter / 0.0013); }
}
