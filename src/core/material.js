// The one material factory for everything inside the tank. It adds optical paths, water, tank lighting and thin-leaf
// light transmission, so species and hardscape modules only describe their own surface.
import { MeshPhysicalNodeMaterial, PhysicalLightingModel, DoubleSide, FrontSide } from 'three/webgpu';
import {
  vec3, vec4, float, bool, output, positionWorld, positionLocal, normalWorldGeometry, normalWorld, cameraViewMatrix,
  dot, sign, pow, dFdx, dFdy, positionViewDirection, normalize, cameraPosition, mrt, select, normalView, transformDirection,
} from 'three/tsl';
import { refractedClip, pathMask, vApparent, velocityFrom, velocityNode, path } from './optics.js';
import { throughWater, ambientAt } from './medium.js';

class TankLighting extends PhysicalLightingModel {
  constructor(m, ...a) { super(...a); this.m = m; }
  direct(input, builder) {
    const t = this.m.translucency;
    if (t) {
      const { lightDirection, lightColor, reflectedLight } = input;
      // Light entering the far side leaves diffusely through the blade, tinted by it.
      const back = dot(normalView.negate(), lightDirection).max(0).mul(0.75).add(dot(normalView, lightDirection).abs().mul(0.06));
      // Part of it keeps its direction, so a blade held against a lamp lights up, and only then.
      const glow = pow(dot(positionViewDirection, lightDirection).negate().max(0), 3).mul(dot(normalView, lightDirection).abs().mul(0.7).add(0.3)).mul(0.9);
      reflectedLight.directDiffuse.addAssign(lightColor.mul(back.add(glow)).mul(t).mul(1 / Math.PI));
    }
    super.direct(input, builder);
  }
}
class TankNodeMaterial extends MeshPhysicalNodeMaterial {
  static get type() { return 'TankNodeMaterial'; }
  setupLightingModel() {
    return new TankLighting(this, this.useClearcoat, this.useSheen, this.useIridescence, this.useAnisotropy, false, false);
  }
}

/**
 * o.color        vec3 node, linear albedo
 * o.roughness    float node
 * o.normal       world-space vec3 node (default: geometry normal)
 * o.position     LOCAL-space vec3 node (default positionLocal). For instanced meshes positionLocal already has the instance transform.
 * o.prevWorld    world position last frame, for things that swim or sway (temporal AA)
 * o.alive        an animal: it leaves no trail in the temporal filter
 * o.translucency vec3 node; makes the surface a thin blade lit from behind
 * o.ao           float node, cavity occlusion for ambient light
 * o.solid        true for closed hard bodies (rock, wood, soil): normals are never flipped
 * o.mask         bool node, false discards (also in shadows)
 * o.shadowMask  bool node, the same for shadows only, where they differ (thin cloth would only shade itself)
 * o.specular, o.metalness, o.clearcoat, o.clearcoatRoughness, o.iridescence, o.iridescenceThickness, o.emissive: nodes
 */
export function tankMaterial(o = {}) {
  const m = new TankNodeMaterial();
  m.name = o.name || 'tank';
  m.side = DoubleSide;
  m.shadowSide = DoubleSide;
  m.colorNode = o.color || vec3(0.5);
  m.roughnessNode = o.roughness || float(0.6);
  m.metalnessNode = o.metalness || float(0);
  if (o.specular) m.specularIntensityNode = o.specular;
  if (o.clearcoat) { m.clearcoatNode = o.clearcoat; m.clearcoatRoughnessNode = o.clearcoatRoughness || float(0.1); }
  if (o.iridescence) { m.iridescenceNode = o.iridescence; m.iridescenceIORNode = float(1.6); m.iridescenceThicknessNode = o.iridescenceThickness || float(300); }
  if (o.emissive) m.emissiveNode = o.emissive;
  if (o.position) m.positionNode = o.position;
  m.translucency = o.translucency || null;

  let n = o.normal ? normalize(o.normal) : normalize(normalWorldGeometry);
  if (!o.solid) {
    // Winding is unreliable here (mirrored passes flip it), so blades face whoever looks at them.
    const toEye = cameraPosition.sub(positionWorld);
    const s = dot(normalize(normalWorldGeometry), toEye).greaterThanEqual(0).select(1, -1);
    n = n.mul(s);
  }
  n = n.toVar();
  m.normalNode = normalize(cameraViewMatrix.transformDirection(n));
  // Relief finer than a pixel becomes roughness, otherwise its highlights sparkle and crawl.
  const nx = dFdx(n), ny = dFdy(n), rough = m.roughnessNode;
  m.roughnessNode = rough.mul(rough).add(dot(nx, nx).add(dot(ny, ny)).mul(0.35).min(0.2)).sqrt();

  let amb = ambientAt(positionWorld, n);
  if (o.translucency) amb = amb.add(ambientAt(positionWorld, n.negate()).mul(o.translucency.div(m.colorNode.max(0.02)).min(1)).mul(0.6));
  // lightMapNode is divided by nothing in the physical model; IrradianceNode feeds it straight into irradiance.
  m.lightMapNode = amb.mul(Math.PI).mul(o.ao || float(1));
  m.aoNode = o.ao || null;

  m.vertexNode = refractedClip;
  m.maskNode = o.mask ? o.mask.and(pathMask()) : pathMask();
  m.maskShadowNode = o.shadowMask || o.mask || bool(true);
  m.outputNode = vec4(throughWater(output.rgb), 1);
  if (o.prevWorld) m.mrtNode = mrt({ velocity: vec4(velocityFrom(o.prevWorld), 0, 1), normal: vec4(normalView.mul(0.5).add(0.5), o.alive ? 0 : 0.25) }); // alpha: 0 an animal, 0.15 the fringe of a slow animal, 0.25 a swaying plant, 1 what stands still. See the temporal pass in frame.js
  return m;
}
/**
 * three.js blends the extra targets (normal, velocity) the same way for every material: it only asks the MRT node of the pass. Here a material
 * that brings its own rule with setBlendMode gets it, so that something half clear can leave what lies behind it alone.
 */
export function honourBlendModes(renderer) {
  const u = renderer.backend.pipelineUtils, make = u.createRenderPipeline;
  u.createRenderPipeline = function (object, ...rest) {
    const pass = object.context.mrt, own = object.material.mrtNode?.blendModes;
    if (!pass || !own) return make.call(this, object, ...rest);
    const was = pass.blendModes; pass.blendModes = { ...was, ...own };
    try { return make.call(this, object, ...rest); } finally { pass.blendModes = was; }
  };
}
export { path, vApparent, velocityNode };
