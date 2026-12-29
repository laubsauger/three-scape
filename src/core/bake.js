// Bakes a TSL expression of uv() into a tiling, mipmapped texture on the GPU at load.
import { RenderTarget, QuadMesh, NodeMaterial, RepeatWrapping, HalfFloatType, UnsignedByteType, LinearMipmapLinearFilter, LinearFilter, NoBlending } from 'three/webgpu';

export function bake(renderer, size, node, { half = false, name = 'baked' } = {}) {
  const [w, h] = Array.isArray(size) ? size : [size, size];
  const rt = new RenderTarget(w, h, {
    type: half ? HalfFloatType : UnsignedByteType, depthBuffer: false, generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
  });
  rt.texture.name = name;
  rt.texture.anisotropy = 16;
  const m = new NodeMaterial();
  m.blending = NoBlending;
  m.depthTest = m.depthWrite = false;
  m.fragmentNode = node;
  const q = new QuadMesh(m);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  q.render(renderer);
  renderer.setRenderTarget(prev);
  m.dispose();
  return rt.texture;
}
