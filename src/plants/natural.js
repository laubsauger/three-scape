// The colour of living leaves, one rule for every plant above and below the water. A photographed leaf is far less pure than one thinks:
// in linear light a grown leaf has red : green 0.63 and blue : green 0.37 (foliage patch of the colour chart). Only young tips are fresher.
import { dot, float, mix, smoothstep, uniform, vec3 } from 'three/tsl';

/** 1: natural, 0: the pure greens as they are written in the species lists. */
export const natural = uniform(1);
/** Film of algae and dust on old leaves, wet wood and stone. Linear light. */
export const FILM = vec3(0.055, 0.06, 0.03);
/** Brown of a dying leaf. */
export const DYING = vec3(0.085, 0.062, 0.028);
const light = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722));

/** Pulls a green to the hue of a real leaf at the same brightness. young 0..1: fresher.  Yellow, brown and grey stay, red gets a little deeper. */
export const living = (c, young = 0) => {
  const g = c.y.max(1e-4), r = c.x.div(g), b = c.z.div(g), y = float(young);
  const leaf = vec3(r.max(r.mul(0.28).add(mix(0.47, 0.4, y))), 1, b.max(b.mul(0.3).add(mix(0.27, 0.19, y))));
  const calm = mix(c.mul(mix(1, 0.88, smoothstep(1.3, 2, r))), leaf.mul(light(c).div(light(leaf))), smoothstep(1.2, 0.85, r));
  return mix(c, calm, natural).toVar();
};
/** What a lamp behind the blade sends through it: the leaf's own colour, yellower and a little brighter, not purer. thick: 0..2 along the path of the light. */
export const through = (c, thick) => {
  const peak = c.x.max(c.y).max(c.z).max(0.004);
  return c.mul(vec3(1.6, 1.25, 0.95)).mul(c.div(peak).max(0.02).pow(vec3(thick.mul(0.45)))).mul(thick.mul(-1.35).exp());
};
/** Share of film: more with age (0 old .. 1 young) and towards the base (along 0 .. 1 tip). */
export const dusty = (age, along) => smoothstep(0.75, 0.1, age).mul(0.36).add(smoothstep(0.45, 0, along).mul(0.16)).add(0.05).mul(natural);
/** Leaves in the shade are greyer. shade 0..1 */
export const shaded = (c, shade) => mix(c, vec3(0.92, 1, 0.7).mul(light(c)), float(shade).mul(0.25).mul(natural));
