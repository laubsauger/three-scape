// Compiles draw pipelines beside the page instead of inside a frame. A first visit has about 240 of them to build, which
// would block everything for more than a minute. Until a pipeline is ready, whatever uses it is left out of the picture.
export function compileInBackground(device) {
  const real = new WeakMap(), waiting = new Set(), create = device.createRenderPipelineAsync.bind(device);
  const now = device.createRenderPipeline.bind(device);
  device.createRenderPipeline = (d) => {
    if (d.layout === 'auto') return now(d); // three's own small helpers ask such a pipeline for its layout at once
    const stand = { label: d.label };
    const p = create(d).then((x) => real.set(stand, x), (e) => console.error(`pipeline ${d.label}: ${e.message}`)).finally(() => waiting.delete(p));
    waiting.add(p);
    return stand;
  };
  const P = GPURenderPassEncoder.prototype, set = P.setPipeline, off = new WeakSet();
  P.setPipeline = function (p) {
    const x = p instanceof GPURenderPipeline ? p : real.get(p);
    if (x) { off.delete(this); set.call(this, x); } else off.add(this);
  };
  for (const k of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) { const f = P[k]; P[k] = function (...a) { if (!off.has(this)) f.apply(this, a); }; }
  return { get waiting() { return waiting.size; } };
}
