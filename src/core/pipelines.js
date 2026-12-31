// Compiles draw pipelines beside the page instead of inside a frame. A first visit has about 240 of them to build, which
// would block everything for more than a minute. Until a pipeline is ready, whatever uses it is left out of the picture.
export function compileInBackground(device) {
  const real = new WeakMap(), twins = new WeakMap(), waiting = new Set(), create = device.createRenderPipelineAsync.bind(device);
  const now = device.createRenderPipeline.bind(device);
  /** While `background` is off, pipelines are made at once: a texture is baked with a single draw, which must not be left out. */
  const state = { background: false, get waiting() { return waiting.size; } };
  device.createRenderPipeline = (d) => {
    if (!state.background || d.layout === 'auto') return now(d); // three's own small helpers ask such a pipeline for its layout at once
    const stand = { label: d.label };
    // The front and the back of a glassy thing are two pipelines from the same shaders. One after the other, the second is nearly free.
    const own = { ...d, multisample: { ...d.multisample } }, key = d.vertex.module, twin = twins.get(key);
    const made = twin && twin[0] === d.fragment?.module ? twin[1].then(() => create(own), () => create(own)) : create(own);
    twins.set(key, [d.fragment?.module, made]);
    const p = made.then((x) => real.set(stand, x), (e) => console.error(`pipeline ${d.label}: ${e.message}`)).finally(() => waiting.delete(p));
    waiting.add(p);
    return stand;
  };
  const P = GPURenderPassEncoder.prototype, set = P.setPipeline, off = new WeakSet();
  P.setPipeline = function (p) {
    const x = p instanceof GPURenderPipeline ? p : real.get(p);
    if (x) { off.delete(this); set.call(this, x); } else off.add(this);
  };
  for (const k of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) { const f = P[k]; P[k] = function (...a) { if (!off.has(this)) f.apply(this, a); }; }
  return state;
}
