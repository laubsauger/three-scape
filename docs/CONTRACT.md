# Module contract

Units: 1 = 10 cm. Tank x ±12, z ±4.5, y 0..11, water at y = 6.6 (`src/config.js`). Layout data is centimetres; use `world.cm([..])`.
Browser WebGPU only: `three/webgpu` and `three/tsl` 0.188 in `node_modules` (check API names there; it is newer than most docs).

Each module exports one build function taking `world` (see `src/scene/world.js`, read it first) and may only edit its own files.

- `tankMaterial({...})` from `src/core/material.js` is REQUIRED for everything inside the tank (its header lists options). It handles refraction paths,
  water absorption, caustics, shadows, mirrored passes and ambient light. Colours are linear albedo; use `color(0xRRGGBB)` from TSL for sRGB hex.
- Never read `cameraPosition`-based tricks that assume one pass: contents are drawn 2 to 5 times per frame (refraction, mirrors, shadow).
  So triangles cost about 3x. Set `mirror: false` / `shadow: false` in `world.place` for tiny dense items.
- `world.place(mesh, 'wet' | 'dry' | 'both', {mirror, shadow})`, `world.instances(geometry, material, matrices, seeds, seed)`
  (per-instance `attribute('iSeed','vec4')`), `world.ground.bed/land/isLand/landEdge/pathEdge/inZone/normal`, `world.hard`, `world.solid(x,y,z)`,
  `world.scatterOnHard(...)`, `world.occ.splat(...)` (register foliage and solids so the light volume darkens and tints them), `world.onUpdate(f)`.
- Sway: move vertices in the `position` option using `currentAt(positionWorldApprox, U.time)` from `src/core/medium.js`, scaled by a baked flexibility
  attribute that is 0 at the root and grows about quadratically. For instanced meshes `positionLocal` already includes the instance matrix.
- `bake(renderer, size, node, {half})` in `src/core/bake.js` renders tiling TSL textures at load; `src/core/noise.js` has CPU and tiling TSL noise.
- WebGPU allows 8 vertex buffers per draw: an InstancedMesh matrix uses 1, `iSeed` 1. Pack your attributes (interleave or vec4s).
- No downloads, no external assets, no new npm packages.

Look at it for real: a dev server runs at http://localhost:5199 (no hot reload; never kill or restart it).
`node scripts/shot.mjs --views hero,macro --q "only=hardscape,aquatic" --out shots/<yourname> --size 1600x900` then open the PNGs with Read.
Views are in `src/scene/layout.js`; for others pass `--eval "window.__dio.camera.position.set(x,y,z); window.__dio.camera.lookAt(x,y,z)"`.
`only=` limits which modules load, so another builder's unfinished file cannot break your page. Zoom in: crop with `sips` or place the camera close.
Judge like an art director, fix, and look again: at least four rounds. Report shader errors and warnings the script prints as bugs.
