# Rendering research: aquarium in Three.js 0.188 WebGPU

Date: 2026-12-28. Source of truth: `three@0.188.0` (npm latest; same version as in `node_modules`).

**How to read the claims**
- **[ran]**: I ran it in Chrome 159 headless on this M3 Max (30-core GPU).
- **[src]**: read in the 0.188 source, not run.
- **[est]**: estimate or design proposal, not run.

**Verdict on the renderer:** use `three/webgpu` plus TSL. I found no reason against it. We write the water, caustics, froxel volume, pane refraction and plant culling ourselves.

## 1. Recommended frame graph

| # | Pass | Notes |
|---|---|---|
| 1 | Compute: water heightfield, flow field, fish/boids, particles | fixed time step, 1-2 water steps |
| 2 | Compute: plant culling and LOD into indirect args | separate lists for camera and shadow |
| 3 | Shadow map, top light (2048) | can run every 2nd frame |
| 4 | Caustic map (1024, RGB) | light mesh from the heightfield |
| 5 | Compute: froxel inject and integrate (160x90x64) | reads 3 and 4 |
| 6 | Pre-pass: depth, normal, velocity | opaque only, pane refraction applied in the vertex stage |
| 7 | GTAO at half resolution (optional SSR/SSGI) | fed into 8 through context nodes |
| 8 | Beauty, opaque (HDR half float) | same vertex mapping as 6 |
| 9 | Mirror views at half resolution | side panes and water underside, low LOD |
| 10 | Medium: apply froxel volume to opaque colour | before any glass |
| 11 | Transparents, back to front | bubbles and particles, water surface, inner glass faces, outer glass faces |
| 12 | TRAA (or TAAU on lower tiers) | |
| 13 | Depth of field | after AA, so the input is stable |
| 14 | Bloom, then exposure and AgX tone map, then grain/vignette | tone map last |

`PassNode` order is resolved from the node graph. Our own compute and caustic passes are not: call them explicitly, in this order, before `renderPipeline.render()`.

## 2. Post pipeline

**Class.** `THREE.RenderPipeline`. `PostProcessing` is a deprecated alias since r183 ([migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)). `outputNode` gets tone mapping and colour space automatically unless `outputColorTransform = false`.

**Core setup [ran]**
```js
const pre = pass( scene, camera, { type: THREE.UnsignedByteType } );
pre.transparent = false;
pre.setMRT( mrt( {
  output: packNormalToRGB( normalView ),           // r185 name, was directionToColor
  velocity: vec3( velocity, velocityViewZ )        // z only needed for reprojectedBeauty
} ) );
const vt = pre.getTexture( 'velocity' );
vt.type = THREE.HalfFloatType; vt.format = THREE.RGBAFormat;   // RGFormat if xy only

const depth  = pre.getTextureNode( 'depth' );
const normal = sample( uv => unpackRGBToNormal( pre.getTextureNode().sample( uv ) ) );

const aoPass = ao( depth, normal, camera );
aoPass.resolutionScale = 0.5; aoPass.samples.value = 8;
aoPass.radius.value = 0.08; aoPass.useTemporalFiltering = true;

const beauty = pass( scene, camera );
beauty.contextNode = builtinAOContext( aoPass.getTextureNode().sample( screenUV ).r );

const aa = traa( beauty.getTextureNode(), depth, pre.getTextureNode( 'velocity' ), camera );
const lens = convertToTexture( dof( aa, pre.getViewZNode(), focus, range, bokeh ) );
pipeline.outputNode = lens.add( bloom( lens, 0.15, 0.6, 0.9 ) );
```

**Effect by effect**
- **GTAO.** AO goes through `builtinAOContext`, so it only darkens indirect light. In r188 multi-bounce AO weakens the result; raise `scale` (the official example uses 1.5). It relies on TRAA for denoising.
- **TRAA.** Needs `samples: 0` (no MSAA). It jitters the camera itself.
- **TAAU.** Same inputs, but with `beauty.setResolutionScale( 0.67 )`. This is the main quality lever for weaker GPUs. Follow it with `sharpen()`.
- **DoF.** Reads as 64 + 16 taps at half resolution, for near and far separately. The blur does not weight taps by their own circle of confusion [src], so sharp bright objects bleed into blurred neighbours. Replace it later if halos show on fish edges.
- **SSR.** Refactored in r188. It traces the previous frame via `reprojectedBeauty( beauty, pre )` and is consumed with `builtinIndirectSpecularContext`. The context skips materials with `transparent = true` [src]. It was the most expensive effect measured. Skip it by default: our strong reflections are planar and need off-screen data.
- **SSGI.** `ssgi()` returns GI via `getGINode()` and AO via `getAONode()`. There is no `getTextureNode()` [ran]. Ultra tier only.
- **SSS (screen-space contact shadows).** `sss( depth, camera, light )` supports one directional light only [src].
- **Tone mapping.** Compare AgX and Neutral on real greens and reds.

**Motion vectors for vertex-animated instances [ran].** `material.positionNode` runs after instancing and replaces `positionLocal`, but nothing applies it to `positionPrevious`. A swaying plant then gets a false constant velocity and smears. Mean velocity of a still-camera test scene was 0.047-0.054 NDC without the fix, below 0.001 with it.

```js
mat.positionNode = Fn( ( _, builder ) => {
  const root = positionLocal.sub( positionGeometry ).toVar();   // instance translation (no rotation/scale)
  const now  = sway( positionLocal, root, time );
  if ( builder.needsPreviousData() )
    positionPrevious.assign( sway( positionPrevious, root, prevTime ) );
  return now;
} )();
```
With rotated or scaled instances, take the root from an instanced attribute instead. Any state that drives vertices (flow field, fish pose) needs last frame's copy as well.

## 3. Water surface

**Simulation [ran].** Two `StorageTexture`s, RGBA half float: height, velocity, gradient xy. 512x512, two steps per frame.
```js
const step = ( src, dst ) => Fn( () => {
  const p = ivec2( globalId.xy );
  const at = ( x, y ) => textureLoad( src, p.add( ivec2( x, y ) ).clamp( ivec2( 0 ), ivec2( N - 1 ) ) ).x;
  const c = textureLoad( src, p ).toVar();
  const avg = at( 1, 0 ).add( at( -1, 0 ) ).add( at( 0, 1 ) ).add( at( 0, -1 ) ).mul( 0.25 );
  const v = c.y.add( avg.sub( c.x ).mul( 1.8 ) ).mul( 0.996 ).toVar();
  const g = vec2( at( 1, 0 ).sub( at( -1, 0 ) ), at( 0, 1 ).sub( at( 0, -1 ) ) ).mul( N / 2 / SIZE );
  textureStore( dst, uvec2( p ), vec4( c.x.add( v ), v, g ) );
} )().computeKernel( [ 8, 8 ] );
renderer.compute( stepAB, [ N / 8, N / 8, 1 ] );
```
- Clamped edges reflect waves, which is right for glass walls.
- Use square texels: for a 1.8 x 0.6 m tank use 768x256, not a stretched square.
- Add small wind detail as two scrolling normal layers in the material, not in the simulation.

**Meniscus.** Real height is about 2-3 mm with an exponential profile. Add `h0 * exp( -d / 0.0027 )` to the surface near walls, plus a thin mesh strip along the glass with a rounded normal. The bright/dark line it creates is a strong realism cue [est].

**Shading by side.** Air to water uses eta = 1/1.333, water to air 1.333.
- **From above:** Fresnel reflection of the light bar and environment, plus the refracted interior.
- **From below:** beyond 48.6 degrees from the normal, `refract()` returns zero, which means total internal reflection. Inside the cone (Snell's window) show the environment and light; outside show the mirrored interior. Use exact dielectric Fresnel, not Schlick, for the inside-out case, because Schlick misses the sharp edge.
- **Mirror source:** `reflector( { resolutionScale: 0.5 } )` works for the underside [ran]. Distort its UV by the surface normal.

**Camera crossing the surface.** Per pixel, decide the medium at the near plane by comparing the near-plane world position with the heightfield. Draw a dark meniscus band a few pixels wide at the crossing. Switch absorption and fog by that mask. Near plane about 1 cm. [est]

## 4. Glass and apparent depth

This decides whether the tank looks real. A person sees the tank compressed to about 3/4 of its depth, and sees **two different images** of the interior near a vertical edge, one through each pane.

**Options**

| Method | Correct depth and parallax | Two-pane effect | Cost |
|---|---|---|---|
| `transmission` material | no, bends the already rendered image | no | +0.5 ms measured, plus a frame copy and mips |
| Scale interior by 1/1.33 behind pane | only near normal incidence | possible | almost free |
| **Per-vertex Snell solve (recommended)** | yes for a flat interface | yes, one draw per visible pane | extra vertex work |

**Per-vertex solve [ran].** For eye height `h` above the pane, vertex depth `z` behind it and lateral distance `r`, find where the bent ray crosses the pane, at lateral distance `s`:

`s / sqrt(s² + h²) = n (r - s) / sqrt((r - s)² + z²)`

Start at `s = r h / (h + z/n)` and iterate Newton (slope `h² / (s² + h²)^1.5 + n z² / ((r - s)² + z²)^1.5`). Worst angular error over 20,000 random cases per run: about 3 degrees after 2 iterations, 0.27 after 3, 0.06 after 4. Use 4 on high, 3 on low. Then place the vertex on the eye-to-pane ray at apparent depth `z/n`, so rasterisation and depth ordering work as usual. Related: [clip-space planar refraction](https://itch.io/devlog/702862/introducing-clip-space-planar-refraction.amp).

```js
const refractPos = Fn( ( [ P ] ) => {               // pane plane z = paneZ, camera on +z side
  const h = eye.z.sub( paneZ ).max( 1e-4 ), z = paneZ.sub( P.z ).max( 1e-4 ).toVar();
  const d = P.xy.sub( eye.xy ).toVar(), r = d.length().max( 1e-6 ).toVar();
  const s = r.mul( h ).div( h.add( z.div( ior ) ) ).toVar();
  Loop( 4, () => { /* Newton step on the equation above, clamp s to [0, r] */ } );
  const Q = vec3( eye.xy.add( d.div( r ).mul( s ) ), paneZ );
  return eye.add( Q.sub( eye ).mul( h.add( z.div( ior ) ).div( h ) ) );
} );
interiorPass.contextNode = overrideNodes( [ [ modelViewProjection, b =>
  b.material.isShadowPassMaterial                    // REQUIRED, see trap 2
    ? cameraProjectionMatrix.mul( modelViewMatrix ).mul( positionLocal )
    : cameraProjectionMatrix.mul( cameraViewMatrix )
        .mul( vec4( refractPos( modelWorldMatrix.mul( positionLocal ).xyz ), 1 ) ) ] ] );
```
`positionWorld` stays the true position, so lighting, shadows, caustics and absorption remain correct.

**Consequences**
- `velocity` ignores this override. Write a custom velocity output: apply the same mapping to current and previous positions with current and previous eye. The public uniforms `velocity.currentProjectionMatrix`, `.previousProjectionMatrix`, `.previousCameraViewMatrix` and `.previousModelWorldMatrix` help, but only update when `velocity` itself is in the graph (I added `velocity.mul( 0 )`) [ran].
- Straight edges become curved, so large flat meshes (back wall, sand) need subdivision.
- View direction for specular highlights should be the in-water ray (from Q to P), not eye to P.

**Several panes [est].** A box is convex, so each pixel enters through exactly one face. Draw interior instances once per visible pane (front, one side, water top) and keep a fragment only if its camera ray enters through that pane. All copies then share one depth buffer, and GTAO/TRAA see a single image. For the water top use the mean water plane and add ripples as a screen-space offset. Cull by pane pyramid to avoid tripling vertices.

**Camera entering the tank.** Physically the picture jumps. Blend `ior` from 1.333 to 1 over the last 3-5 cm before the pane, and inside use an ordinary projection.

**Inner reflections.** Seen from the front, light reaches side panes at 41-90 degrees from their normal, and the critical angle to air is 48.6. Side panes therefore act as nearly perfect mirrors for most views. Render mirrored interiors at half resolution with the lowest LOD, and alternate left and right between frames on lower tiers.

**Look of the glass**
- Model panes as real 10-12 mm slabs with bevelled edges and clear silicone seams.
- Outer surface: Fresnel reflection only (F0 = 0.04), additive. Reflections come from the environment plus a planar light card.
- Edge tint: absorption by path length inside glass. Start with per-metre coefficients around (8, 2, 5) for standard glass and about a third for low-iron, then tune by eye [est]. Rays entering the polished edge travel far through glass, hence the green edge.

**Transparent order.** Three sorts per object by distance, which fails for nested boxes. Split into meshes and set `renderOrder`: far glass, water surface (when below the eye), bubbles, near inner face, near outer face. `oitPass()` exists for soft particles but does not support transmission or custom MRT [src].

## 5. Caustics

**Method [ran]:** [Evan Wallace's light mesh](https://medium.com/@evanwallace/rendering-realtime-caustics-in-webgl-2a99a29a0b2c). Take a 512x512 grid over the surface, refract the light at each vertex, move the vertex to where it hits a reference plane, and output old area divided by new area with additive blending.

```js
m.vertexNode = Fn( () => {
  const g = textureLoad( height, ivec2( uv().mul( N - 1 ) ) );
  const n = vec3( g.z.negate(), 1, g.w.negate() ).normalize();
  const r = refract( lightDir, n, float( 1 / iorChannel ) );
  const hit = uv().add( r.xz.div( r.y.negate() ).mul( depth.add( g.x ) ).div( SIZE ) );
  oldP.assign( uv() ); newP.assign( hit );            // varyingProperty( 'vec2', ... )
  return vec4( hit.mul( 2 ).sub( 1 ), 0, 1 );
} )();
// fragment: |cross( dFdx( oldP ), dFdy( oldP ) )| / |cross( dFdx( newP ), dFdy( newP ) )|, clamped
```
- Blending: `CustomBlending`, `OneFactor`/`OneFactor`, no depth. Target: 1024x1024 half float.
- **Chromatic split:** three draws with ior 1.330 / 1.334 / 1.339, one per channel. Visible and cheap.
- **Clamp** the ratio (I used 24), or fireflies reach bloom and TRAA.

**Depth.** One map is exact only at one depth. Render two or three and interpolate, or use one at mid depth and blur by mip level with distance from it.

**Applying it to every submerged material [ran].** `material.receivedShadowNode` receives the shadow term and can return a colour:
```js
mat.receivedShadowNode = shadow => shadow.mul( causticAt( positionWorld ) ).mul( absorb( lightPath ) );
```
This puts caustics on direct light only, inside the shadow, and works in standard lighting. Project along the refracted light direction, not straight down, once the light is off-axis. It needs `receiveShadow` and a shadow-casting light. The built-in alternative, `castShadowNode` with `shadowMap.transmitted = true`, is what the [official example](https://threejs.org/examples/webgpu_volume_caustics.html) uses, but with a caustic texture, not simulated light.

## 6. Participating medium

**Absorption.** Pure water, from [Pope and Fry data at OMLC](https://omlc.org/spectra/water/data/pope97.txt), converted to 1/m: 450 nm 0.009, 540 nm 0.047, 610 nm 0.26, 650 nm 0.34. Over a 0.5 m tank this is subtle. Start from (0.30, 0.05, 0.01) and offer an artistic multiplier of 1-4, plus optional tannin (absorbs blue, gives a warm tint).

Total path = light path in water (surface to point, divided by the cosine of the refracted light) + view path in water (point to pane, not to camera). Put the light part in `receivedShadowNode` and the view part in the froxel volume.

**Froxels [ran].** 160x90x64, exponential depth slices, two dispatches:
1. **Inject:** world position, shadow test, caustic lookup, light absorption, phase function.
2. **Integrate:** front to back along z into a second texture (scatter in rgb, transmittance in a).

Background: [Wronski, SIGGRAPH 2014](https://www.advances.realtimerendering.com/s2014/wronski/bwronski_volumetric_fog_siggraph2014.pdf).

```js
const vol = new THREE.Storage3DTexture( 160, 90, 64 );
vol.type = THREE.HalfFloatType; vol.format = THREE.RGBAFormat;
textureStore( vol, uvec3( globalId ), value );                       // write
texture3D( vol ).load( ivec3( ivec2( globalId.xy ), int( i ) ) );    // read in compute
const lit = textureLoad( shadow.map.depthTexture, texel ).r.greaterThan( zRef );  // no .compare() in compute
```
- `light.shadow.map` exists only after the first shadowed render. Create the froxel nodes after that.
- A single scalar transmittance loses colour. Compute view absorption analytically per channel from depth, and use the volume for scattering only.
- With pane refraction, froxel rays must bend at the pane too. Build the volume along the **refracted** ray and slice by distance behind the pane.
- My first image shows faint slice bands. Jitter slices per frame and reproject the volume.
- Froxels at 160x90 give soft beams. For crisp shafts, add a half-resolution 32-step raymarch (up to about +1 ms measured).

`GodraysNode` supports point and directional lights but samples only the shadow map, no caustics [src].

**Particles and bubbles**
- Suspended dust: 5-20k instanced sprites, position by compute from the flow field, lit by one shadow and one caustic lookup in the vertex stage.
- Bubbles: camera-facing quads with an analytic sphere normal. Air in water has total reflection near the rim: bright rim, inverted centre.
- Pearling: tiny instanced bubbles anchored to leaf points, growing, then handed to the free-bubble pool. Emission scales with light level.

## 7. Lights

**LED bar.** `RectAreaLight` uses LTC and must be initialised: `RectAreaLightNode.setLTC( RectAreaLightTexturesLib.init() )`. The docs say it has no shadow support, but the light node multiplies its colour by a shadow whenever `castShadow` is true. Giving it a directional shadow works [ran]:
```js
const d = new THREE.DirectionalLight();
rect.target = d.target; scene.add( d.target );
rect.shadow = d.shadow; rect.castShadow = true;      // undocumented, retest on each upgrade
```
Fallback if that breaks: a directional or spot light for diffuse and shadow, with the rect light only for highlights. Either way, make the shadow direction the refracted one inside water.

**Shadow map strategy**
- One tight orthographic map covering just the tank. 2048 over 1.8 m gives about 0.9 mm per texel.
- `PCFShadowMap` uses 5 samples with a per-pixel rotated disk [src], so it needs TRAA to look smooth.
- For contact-hardening penumbrae, supply `shadow.filterNode` with the signature `( { depthTexture, shadowCoord, shadow, depthLayer } ) => node` and do a blocker search.
- Swaying plants force updates, but every second frame is enough: `shadow.autoUpdate = false; shadow.needsUpdate = ( frame & 1 ) === 0`.
- Bias advice from before r183 is outdated; start near zero.

**Leaf translucency.** `MeshSSSNodeMaterial` adds view-dependent back lighting (`thicknessColorNode`, `thicknessPowerNode`, `thicknessScaleNode`...). It adds to `directDiffuse` using the shadowed `lightColor`, so caustics carry through. For flat leaves a wrapped back-face diffuse term with a green-yellow transmission colour is cheaper and more stable [est].

**Ambient in a black void.** Glass and water need something to reflect. Build a small private scene (light bar card, faint large softbox, soft window card, very dark gradient) and convert it with `new PMREMGenerator( renderer ).fromScene( envScene, 0.02 )`. Keep `scene.background` black. Rebuild only when time of day changes, and dispose the old target.

**Window light.** A second directional light plus the window card in the environment. A second shadow map at 1024, updated every few frames.

## 8. Vegetation

**Indirect draw and culling [ran].** The WebGPU backend issues `drawIndexedIndirect`; an array of offsets issues several draws, not a true multi-draw.
```js
const args = new THREE.IndirectStorageBufferAttribute( new Uint32Array( [ indexCount, 0, 0, 0, 0 ] ), 1 );
geometry.setIndirect( args );
const a = storage( args, 'uint', 5 ).toAtomic();
const reset = Fn( () => atomicStore( a.element( 1 ), uint( 0 ) ) )().compute( 1 );
const cull  = Fn( () => { If( visibleTest, () => {
  const slot = atomicAdd( a.element( 1 ), uint( 1 ) );
  visible.element( slot ).assign( instanceIndex );
} ); } )().compute( COUNT );
renderer.compute( [ reset, cull ] );
material.positionNode = positionGeometry.add( base.element( visible.element( instanceIndex ) ).xyz );
mesh.frustumCulled = false;
```
- Main and shadow passes draw the same mesh with the same args. Culling by the camera removes shadows from off-screen plants. Use a second mesh with its own list and layers for shadows.
- The tank is usually fully in view, so culling saves little. **LOD matters more**: 3 levels per species by projected size, with `lodDither()` for crossfades.

**Built-in GPU-driven option.** `MeshletDrawingPipeline` (`three/addons/pipelines/`) does culling, automatic LOD, shadows, custom `positionNode` and velocity. It is experimental, and was not faster on my plant scene (10.8 versus 9.8 ms best case) [ran]. Consider it for dense rocks and wood, not grass.

**Geometry versus alpha test.** Prefer geometry blades and leaves. Apple GPUs remove hidden opaque surfaces, and `discard` defeats that. Alpha test only for lacy species, through `maskNode`. Keep blades at least one pixel wide in the vertex stage, or TRAA flickers.

**Current.** One flow field in a small 3D storage texture (for example 64x32x32), written by compute from pump jets plus curl noise, and shared by plants, particles, bubbles and fish. Bend by height squared, preserve length, add a phase per instance. Keep the previous field for velocity.

## 9. Displacement and baking

- **Hardscape (rocks, wood):** real dense geometry. They are few, silhouettes matter, and shadows and caustics come out right. WebGPU has no tessellation shaders; displace once at load.
- **Sand and gravel:** displaced grid for large shape, instanced pebbles in the foreground, parallax occlusion mapping for the grain between.
- **POM in TSL [ran]:** `parallaxUV()` is only a single offset. Write the loop yourself: 8-32 steps by view angle, `If(...) Break()`, then one linear refinement. Compute `dFdx`/`dFdy` before the loop and sample with `.grad()`. Self-shadowing is a second march of 8 steps towards the light [est]. POM does not change depth, so contacts with objects look flat; skip it where the camera gets within a few centimetres.
- **Baking:** generate noise-based albedo, normal, roughness and height once into `StorageTexture`s (`generateMipmaps` and `mipmapsAutoUpdate` true), then sample normally. This also keeps the download small for GitHub Pages.

## 10. Fish

- Bend a rest mesh along its spine in `positionNode`. Per instance: position, heading, speed, swim phase, turn curvature, size, colour seed.
- Lateral offset: `A(x) * sin( k x - phase )`, with `A` small at the head and growing towards the tail. Add constant curvature for turns. **Rotate cross-sections** by the local spine angle instead of only shifting them, and rotate normals the same way.
- Integrate phase on the CPU or in compute (`phase += speed * dt`). `sin( time * speed )` jumps when speed changes.
- Pectoral, dorsal and tail fins: weights in a vertex attribute, driven with delay.
- Store previous phase and transform for `positionPrevious`.
- 200 fish at 5-8k triangles is about 1-1.6 M triangles; add a second LOD.

## 11. Budget at 2560x1440, 60 fps (16.7 ms)

**Test scene:** 960k plant triangles, 470k rock triangles, one 2048 shadow, physical materials, caustics. Values are differences between best-case times in interleaved runs. The Mac was busy with other GPU work: **medians were 3-5 times higher** than the minima. Treat measured numbers as lower bounds and retest on an idle machine.

| Pass | High tier (ms) | Basis |
|---|---|---|
| Water sim 512², 2 steps | 0.15 | measured |
| Caustics, 3 channels, 512² grid | 0.8 | measured |
| Froxels 160x90x64 | 0.2 | measured |
| Flow, fish, particles, culling | 0.5 | estimate |
| Pre-pass | 0.6 | measured 0.1-0.6 |
| Shadow + beauty, one pane | 2.7 | measured 2.4-3.1 |
| Pane refraction in vertex stage | 1.8 | measured 1.1-2.4 |
| Second and third pane copies | 1.5 | estimate |
| GTAO half, 8 samples | 2.8 | measured 1.9-3.1 |
| Mirrors, 2 at half resolution | 1.0 | one measured at 0.3-0.5, richer content expected |
| Water and glass shading | 1.0 | estimate |
| TRAA | 1.0 | measured 0-1.3 |
| DoF | 2.0 | measured 1.4-2.4 |
| Bloom | 0.8 | measured up to 1.4 |
| **Total** | **about 16.9** | slightly over budget |

Not included: SSR half (+3.8 to 5.1 measured), SSGI half with 1 slice x 8 steps (up to +0.6 measured, noisy), POM over the full screen (+0.4), a `transmission` pane (+0.5).

The high tier therefore needs savings from the start. Best candidates: shadows every second frame, TAAU at 0.75, DoF only in close-up or cinematic mode.

**Tiers [est]**

| | Ultra | High | Medium | Low |
|---|---|---|---|---|
| Internal scale | 1.0 | 0.75 + TAAU | 0.6 + TAAU | 0.5 + TAAU |
| GTAO samples | 16 | 8 | 8 | off, baked |
| Caustics | 3 channels, 2 depths | 3 channels | 1 draw, offset lookup | 1 draw, 256² |
| Pane copies | 3 | 2-3 | 1 + screen-space sides | 1 |
| Mirrors | every frame | alternate | underside only | environment only |
| DoF / SSGI | on / on | on / off | off / off | off / off |

Adapt automatically with `THREE.GPUTimer` (new in 0.188; `trackTimestamp` and `resolveTimestampsAsync` were removed): `timer.begin(); render(); const r = await timer.end(); r?.delta`.

## 12. Headless Chrome screenshots on macOS [ran]

- Works with installed Chrome 159 and `playwright-core`, `headless: true`, and **no special flags**. The adapter is the real GPU (`apple metal-3`, not fallback) and `timestamp-query` is available.
- `--use-angle=metal` and `--enable-unsafe-webgpu` were not needed. `--disable-gpu` gives a null adapter.
- The page must be a secure context: `http://127.0.0.1` is fine.
- `page.screenshot()` captured the WebGPU canvas correctly.
- Playwright's own browser for this version is not installed here. Pass `channel: 'chrome'`.

Have the app expose `window.__ready`, a fixed seed, a fixed clock and camera presets, and render about 32 frames first so TRAA converges. Fail the script on console errors: WGSL failures only show there and leave a black object.

For timing, single-frame timers were unreliable because the GPU lowers its clock between frames. Submit batches, await `device.queue.onSubmittedWorkDone()`, and interleave the variants being compared.

## 13. Traps

1. **`positionPrevious` is not updated by `positionNode`.** Plants and fish smear under TRAA. Assign it yourself.
2. **Shadow passes inherit a pass's `contextNode`.** With the refraction override, the shadow map was warped as well [ran]. Check `builder.material.isShadowPassMaterial`.
3. **`velocity` does not know about `modelViewProjection` overrides or `vertexNode`.** Supply your own.
4. **Depth textures cannot use `.compare()` in compute.** It generates invalid WGSL. Load and compare manually.
5. **`textureLoad()` on a 3D texture cuts coordinates to 2D.** Use `texture3D( t ).load( ivec3 )`.
6. **Indirect args are shared by main and shadow pass.** Camera culling deletes shadows. A related [open issue exists for BatchedMesh](https://github.com/mrdoob/three.js/issues/35087).
7. **`compileAsync()` does not compile shadow pipelines** ([issue 35086](https://github.com/mrdoob/three.js/issues/35086)). Render hidden frames behind the loading screen.
8. **Default device limits apply.** Observed: 16 sampled textures and 8 storage buffers per stage, 8 vertex buffers, 128 MiB storage binding, 32 bytes per sample across colour attachments. Shadow, caustic, environment, AO, froxel and material maps add up quickly. Pack channels, use texture arrays, or raise `requiredLimits` after checking the adapter.
9. **FRAME-type nodes update once per `frameId`,** which only three's internal animation loop advances. Rendering several times in one tick reuses old passes.
10. **AO, SSGI and SSR see the opaque pre-pass only.** Water and glass need their own reflections.
11. **Transparent surfaces have no velocity of their own.** Ripples reproject with whatever lies behind. Keep high-frequency sparkle modest, or draw it after TRAA.
12. **HDR spikes** from caustics and highlights cause fireflies. Clamp before TRAA and bloom.
13. **Old tutorials are wrong for 0.188:** `PostProcessing`, `directionToColor`, `PCFSoftShadowMap`, `label()`, `renderAsync`, `builtinGIContext` are renamed, removed or deprecated.
14. **StorageTexture read in the same frame:** [issue 33795](https://github.com/mrdoob/three.js/issues/33795) reports stale data in `RenderPipeline`. I could not reproduce it in 0.188.
15. **Every `transmission` surface copies the framebuffer.** Keep it off plants, bubbles and fish.

## 14. Not tested

Multi-pane compositing in one depth buffer, refracted froxel rays, camera crossing the surface, POM self-shadowing, TAAU on this content, any GPU other than this M3 Max, Safari and Firefox.

## Sources

- three.js 0.188.0 npm package; [r188 examples](https://github.com/mrdoob/three.js/tree/r188/examples)
- [Migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- [Chrome: WebGPU testing in headless mode](https://developer.chrome.com/blog/supercharge-web-ai-testing) (Linux-focused)
- Caustics, volumetric fog, refraction and water data: linked in place. The caustics and refraction pages were seen as search summaries, not read in full.
