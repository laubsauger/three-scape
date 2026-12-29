// Does any underwater plant stand or sway through the glass? Builds the real planting in Node and tests every vertex against the four panes.
// node scripts/glass.mjs      per species: how many vertices would pass without the shader's soft press, and how many still do. Exit code 1 if any.
globalThis.location = { search: '?only=hardscape,aquatic', href: 'http://x/' }; globalThis.window = globalThis; globalThis.self ??= globalThis;
const T = await import('three/webgpu'), T2 = await import('three/tsl'), { buildWorld } = await import('../src/scene/world.js'), layout = (await import('../src/scene/layout.js')).default, { TIERS, HALF } = await import('../src/config.js'), { GAP, KNEE, pressedAt } = await import('../src/plants/pane.js');
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any), apply: () => any, set: () => true }), log = console.log, scene = new T.Scene();
console.log = console.warn = () => {};
try { await buildWorld({ renderer: any, scene, layout, tier: TIERS.ultra, lights: any, env: any, water: { surfAt: () => T2.vec3(0) } }, () => {}); } catch (e) { if (!/Worker/.test(e)) throw e; } // the last step needs a browser; the plants stand by then
// Sway at rest, and in the strongest current either way with a fish pushing: units per unit of flex in x and z.
const FLOW = [2.6 * 1.4, 1.12 * 1.4], PUSH = 0.35, rows = {}, v = new T.Vector3(), m4 = new T.Matrix4(), over = (x, z) => Math.max(Math.abs(x) - HALF.x, Math.abs(z) - HALF.z); let sum = 0;
scene.traverse((m) => {
  const a = m.geometry?.attributes; if (!m.isMesh || !/^aq_/.test(m.name)) return; // shadow casters too: they use the same material
  const row = (rows[m.name.replace(/(_\d+)+$/, '')] ??= { vertices: 0, rest: 0, sway: 0, worst: -9, left: 0 }), pearl = /pearls/.test(m.name), leaf = a.lf && a.iSeed;
  for (let c = 0; c < (m.isInstancedMesh ? m.count : 1); c++) {
    if (m.isInstancedMesh) m.getMatrixAt(c, m4); else m4.identity(); m4.premultiply(m.matrixWorld);
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(m4); row.vertices++;
      const o = over(v.x, v.z), f = leaf ? a.aux.getX(i) : 0, push = (PUSH * f) / (f + 0.02) + (leaf ? 0.02 : 0); row.worst = Math.max(row.worst, o); if (o > 0) row.rest++;
      let out = o > 0 && !leaf, was = false; if (pearl) { const q = pressedAt([v.x, v.y, v.z]); out = over(q[0], q[2]) > 0; }
      if (leaf) for (const [sx, sz] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const p = [v.x + sx * (FLOW[0] * f + push), v.y, v.z + sz * (FLOW[1] * f + push)], room = Math.floor(a.iSeed.getW(a.iSeed.isInstancedBufferAttribute ? c : i)) / 100, q = pressedAt(p, room || GAP + KNEE);
        if (over(p[0], p[2]) > 0) was = true; if (over(q[0], q[2]) > 0) out = true;
      }
      if (was) row.sway++; if (out) { row.left++; sum++; }
    }
  }
});
for (const [n, r] of Object.entries(rows).sort((a, b) => b[1].worst - a[1].worst)) log(`${n.padEnd(24)} vertices ${String(r.vertices).padStart(8)}   past the glass unpressed: at rest ${r.rest}, swaying ${r.sway}, farthest ${r.worst.toFixed(2)}   pressed: ${r.left}`);
log(`plant vertices through the glass: ${sum}`); process.exit(sum ? 1 : 0);
