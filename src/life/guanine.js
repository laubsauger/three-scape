// Light from guanine: stacks of thin crystal plates in fish skin and fish eyes. They work as a Bragg mirror, so the colour that comes
// back depends on the angle between lamp, plate and eye: it slides from green over cyan and blue to violet as that angle opens.
import { vec3, vec4, float, exp, dot, normalize, sqrt, pow, mix, positionViewDirection, cameraViewMatrix } from 'three/tsl';

const bell = (x, c, w) => exp(x.sub(c).div(w).pow2().negate());
/** Linear RGB of a narrow band of light, l in nm. */
export const spectrum = (l) => vec3(bell(l, 618, 48).add(bell(l, 418, 26).mul(0.3)), bell(l, 538, 46).mul(0.85), bell(l, 458, 36));

/**
 * n: mean plate normal, gp: wavelength at normal incidence (nm), colour purity, soft lobe, sparkle. V and L point away from the surface,
 * all in one space. Returns reflectance.
 */
export const platelets = (n, gp, V, L) => {
  const H = normalize(V.add(L)).toVar(), c = dot(V, H).max(0), h = dot(n, H).max(0).toVar();
  const l = gp.x.mul(sqrt(float(1).sub(float(1).sub(c.mul(c)).div(1.85))));
  const lobe = pow(h, mix(float(20), 7, gp.y)).mul(gp.z).add(pow(h, 110).mul(gp.w));
  return mix(vec3(1, 0.96, 0.88), spectrum(l).mul(1.5), gp.y).mul(lobe).mul(0.24);
};

/** Adds the plates to a tank material: every lamp gets its own reflection, shadowed and coloured like the rest of its light. */
export function addPlatelets(m, normalWorld, gp) {
  m.plateNormal = normalWorld; m.plates = gp; // seen by the renderer's cache key
  const make = m.setupLightingModel.bind(m);
  m.setupLightingModel = (...a) => {
    const model = make(...a), direct = model.direct.bind(model);
    model.direct = (input, builder) => {
      direct(input, builder);
      const n = normalize(cameraViewMatrix.transformDirection(normalWorld));
      input.reflectedLight.directSpecular.addAssign(input.lightColor.mul(platelets(n, gp, positionViewDirection, input.lightDirection)).mul(dot(n, input.lightDirection).smoothstep(-0.05, 0.25)));
    };
    return model;
  };
}
