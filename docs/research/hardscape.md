# Hardscape and substrate: procedural recipes

**Provenance.** `[S#]` = sourced, list at end. `[P]` = I sampled or observed it in a retailer product photo (S1). **Every other number is my estimate**, including all recipe values and budgets.

`[P]` colours are the 30/50/70 luminance percentiles of studio photos; shadow and highlight ends are left out. Units: mm unless noted. λ = feature wavelength, A = peak amplitude.

## 1. Recommended set

**Ryuoh ("Seiryu") stone + horn wood + Amazonia-type soil + La Plata-type sand.**

- **Colour separation:** cool grey stone, red-brown wood, near-black soil, pale sand, all distinct from green plants.
- **Shape contrast:** angular fractured slabs against flowing, tapered limbs.
- **Generator fit:** Ryuoh is planes, cracks, pits and veins; horn wood is swept tubes. Red moor needs dozens of thin roots, Ohko deep undercuts everywhere.
- **Precedent:** ADA sells Ryuoh for iwagumi [S2] and advises combining several horn wood pieces [S3]; Amano built an arch from four [S4].

Caveat: Ryuoh is limestone and can harden water [S5]; irrelevant to the render. Much "Seiryu" sold outside Japan is really Ryuoh: greyer, fewer veins [S6]. Expose `veinAmount` for the showier look.

**Layout:** 1 hero stone (≈350 high), 2 secondary (≈200), 5 to 8 supporting (60 to 120), 30 to 60 chips (5 to 30) at the feet. Four to six wood pieces from one or two overlapped bases, tips leaning with the current. Align bedding and vein direction across all stones.

## 2. Shared material rules

### Wetness
Water in pores darkens rough material because light reflects internally and is absorbed more. Lagarde's real-time fit [S7]:

```
porosity = saturate((roughness - 0.5) / 0.4)
factor   = mix(1.0, 0.2, porosity)      // full wet; dielectric
albedo  *= mix(1.0, factor, wet)
```

The 0.2 floor is severe on dark soil. Start from these multipliers instead, and raise saturation 10 to 20% when wet.

| Material | Dry rough. | Wet film rough. | Submerged rough. | Wet albedo × |
|---|---|---|---|---|
| Ryuoh matrix | 0.80 | 0.25 | 0.65 | 0.60 |
| Calcite vein | 0.45 | 0.15 | 0.40 | 0.90 |
| Ohko | 0.95 | 0.40 | 0.85 | 0.50 |
| Lava | 0.95 | 0.45 | 0.90 | 0.55 |
| Horn wood | 0.80 | 0.30 | 0.70 | 0.50 |
| Aqua soil | 0.95 | 0.50 | 0.95 | 0.55 |
| Quartz sand | 0.60 | 0.20 | 0.50 | 0.75 |

**Submerged is not "shiny wet".** Underwater there is no air film, and relative IOR is ≈1.5/1.33 = 1.128, so F0 drops from 0.04 to ≈0.0036 (computed). Set `iorNode` to 1.128 below water, 1.5 above. Highlights nearly vanish; caustics and diffuse light do the work. Biofilm may drop roughness to 0.35.

### Vertical zones
Drive with `h = worldY - waterY`, perturbed by ±6 of λ40 noise.

| h | Look |
|---|---|
| > +120 | Dry albedo; lichen on stone, silvered wood |
| +30 to +120 | Damp gradient; moss on up-facing and creviced areas |
| 0 to +30 | Wet film, wet = 1; capillary edge is irregular, higher on wood and in cracks |
| −5 to +15 | Stain line: dark olive-brown `#2B2A1C` at 50%, plus a broken 1 to 2 mm mineral rim `#C9C4B2` at the top edge |
| < −5 | Submerged: algae and biofilm rules |

The dark band is real: on a rocky English lake, cyanobacteria dominated to about 30 cm above water, lichens and bryophytes above that, and the band grew with wind exposure [S8]. A tank has tiny waves, so I compress it to centimetres.

### Growth and dirt layers (apply in this order)
1. **Cavity darkening:** albedo × mix(0.45, 1, cavity). Bake cavity (0 = recess, 1 = exposed) from height minus blurred height, radius 8.
2. **Sediment/detritus:** mask = smoothstep(0.55, 0.85, N.y) × (1 − cavity)^0.5 × λ30 noise. Colour `#4A3B28` to `#6B5A40`, roughness 1. Flattens normals by 60%. Add instanced flecks 1 to 4 long, `#3A2A1A`.
3. **Diatom film:** `#7A5B2E`, 10 to 25% on lit surfaces; powdery and wipes off easily [S9].
4. **Green algae:** film `#4F6128` following light; clustered spots Ø 1 to 3, `#2F5A1E`.
5. **Wood biofilm:** white, slimy to cottony, on new wood, fading in 2 to 6 weeks [S9]. Shell 0.5 to 2, `#D9DAD0`, alpha 0.15 to 0.35, on cut ends and tips; 5% cover.
6. **Moss (above and below):** instanced sprigs 4 to 12 on N.y > 0.3, dense in cracks; base tint `#2E3B14`, tips `#7C9A3A`.
7. **Crustose lichen (dry zone, stone):** Worley discs 8 to 40, relief 0.3, scalloped edge, `#A9B09A`, `#C2B75E`, `#5F6B62`; cover ≤15%.

### Texturing
No UVs on stone. Use `triplanarTexture` (present in 0.188 [S10]) with rest-pose object coordinates and two detail scales: 256 mm and 64 mm tiles at 1024². Hex-tiling hides repetition at three samples per lookup [S11]; triplanar makes that nine, so use it only on soil and sand. Bake noise; avoid per-pixel fBm.

## 3. Stones

### Ryuoh / Seiryu (hero)
**Look.** Blue-grey to slate limestone, angular, white calcite veins, deep surface crevices [S5, S6]. Photos [P] show two surfaces on one stone: smooth, faintly curved fracture faces, and crumpled skin with sharp pale ridges, elongated pits and brown dirt in the grooves.

**Fracture/erosion.** Breaks into crisp-edged wedges and slabs; dissolution then eats pits and flutes into exposed skin. Rain flutes on limestone are packed channels, at most a few cm wide [S12].

**Palette.**
- Ryuoh, warm batch [P]: `#4F4939 #6A6351 #847D69`
- Dark batch [P]: `#403E40 #5B595A #797777`
- Use 65% dark, 35% warm at λ150. For Seiryu, shift hue toward `#56616A`.
- Vein `#D8D5CA` to `#F0EDE4`; groove dirt `#4A3A24`; rare rust patch `#8A5A2C`.

| Scale | Relief |
|---|---|
| Large (100 to 500) | 7 to 12 cutting planes, tapered peak, one dominant lean of 10 to 25°; 1 to 3 through-cracks |
| Medium (10 to 100) | Bedding ledges λ35, A6; solution pits 8 to 25 long, 3 to 10 deep, stretched 2.5:1 along bedding |
| Micro (<10) | Sharp ridges λ6, A1.2; grain λ1, A0.15 |

**Recipe.**
1. SDF in a worker: smooth-max of planes (k = 4), domain-warped by λ120, A18.
2. Subtract cracks: thin warped slabs, width 3 to 10, depth 20 to 60, V-shaped.
3. Subtract pits: anisotropic Worley F1, λ18, scaled (2.5, 1, 1) in bedding space, masked to `skin` areas.
4. Surface nets at 3 to 4 mm cells, project vertices onto the SDF, then subdivide to 2 mm where curvature or proximity demands.
5. Displace along the normal:

```
skin  = smoothstep(-0.1, 0.25, fbm(p/90))         // crumpled vs fracture face
ridge = 1 - abs(noise(warp(p, 8)/12))             // sharp crests
d = 6*ledge(dot(p,bed)/35) + skin*(4*pow(ridge,3) - 5*pit) + 1.2*skin*ridged(p/6)
d += (1-skin) * 0.6*fbm(p/25)                     // calm faces matter
```

6. **Veins:** `v = abs(noise(warp(p,30)/70))`; mask `1 - smoothstep(w, w*1.6, v)` with physical width 0.5 to 4, broken by λ60 noise. Add a perpendicular hairline set. Veins stand 0.3 proud on skin, flush on fracture faces.
7. **Ridge paling:** albedo mix to `#AFA895` by positive curvature × skin × 0.5.
8. Detail normal: λ3 and λ1. POM on stone only for hero close-up, depth 2.5, 12 steps.

**Triangles.** Hero 200k, secondary 60k, supporting 12k, chips 200 (instanced, 4 variants). LODs at 1/4 and 1/16.

### Ohko / dragon stone
**Look.** Clay-rich sedimentary mudstone, light and brittle, greenish-brown to tan and ochre, with scale-like skin and holes where softer debris washed out [S13]. Photos [P] show overlapping flake-like scales pointing one way, thin raised lips, and teardrop pockets between.

**Palette [P]:** `#502D0D #643F18 #7A5326`, crest `#9F7A4A`; add olive `#5E5A34` patches; pocket clay `#A07A4C`.

**Relief.** Large: lumpy blocks, A30 at λ150. Medium: pockets 8 to 40 wide, 5 to 30 deep, elongated 2:1, inclined 30 to 50° so they undercut. Micro: lips 1 to 2 thick, striations λ2, A0.3.

**Recipe.** Ellipsoid/box SDF; subtract tilted ellipsoids at Worley sites (two sizes, 35% merged); add shingle height `fract(along/22 + cellId)` with A5; sharpen lips by ridged noise at pocket rims. Needs SDF geometry; heightfields cannot undercut. Clay layer fills pocket floors (cavity < 0.3, N.y > 0). 180k hero.

### Others

| Stone | Shape and texture | Palette | Recipe delta |
|---|---|---|---|
| Manten | Rugged, structured, mixed colours [S14]; charcoal-grey, angular [S15] | `#4A4744 #635C52 #80705A` | Ryuoh, no veins, blockier planes; crack network λ40, 2 wide, 4 deep |
| Hakkai | Mostly described as smooth, rounded, blue/green-grey, grooved [S16]; sources conflict | `#4C5A58 #65716B #848C82` | Rounded SDF (k = 40), meandering grooves 3 to 6 wide, 2 to 4 deep |
| Frodo | Mostly described as grey-brown, heavily fissured, "cracked skin", slightly hardening [S14]; one source differs | `#5C564E #7A7267 #9A9184` | Worley F2−F1 cracks at λ60 and λ18, depth 8 and 2 |
| Lava | Porous, light | Red [P] `#2E2024 #433034 #60474A`; black [P] `#34332F #484641 #5F5D57` | Rounded lump; spherical vesicles, power-law Ø 0.5 to 12, 40 to 55% area; largest in mesh, rest POM depth 2 |
| River pebble | Smooth water-worn ovoids 5 to 60 | `#6E6A63 #8D8577 #A8937A #4B4C4E` | Superellipsoid axes 1:0.75:0.5, A3% at λ=size; speckle λ0.8; 320 to 1.3k tris, instanced |

## 4. Woods

### Horn wood (hero)
**Look.** ADA describes few branches, straight and curved runs, wild natural texture, brown to reddish hues [S3, S17]. Photo [P]: dark, matte, fibrous; wavy grain around knots; ragged flattened sections, hollows, blunt stubs.

**Palette.** Dry `#5A4034 #6F5140 #8A6A54`; groove `#2A1C16`; submerged `#3B2A20 #4D3527`; silvered dry tips `#8E8478`. Photo through bag [P]: `#3B2C2C #684E46`.

**Shape language.** Base Ø 60 to 110, tip Ø 6 to 14, length 350 to 700. Strong non-linear taper: `r(t) = mix(R, r1, pow(t, 0.7))`. Cross-section is a 3 to 5 lobed oval, aspect 1.3 to 2.2, rotating 90 to 270° along the length. The twist is the signature. Zero to three branches at 25 to 50°, each with a swollen collar. Ends taper, splinter or stop in a rounded stub; never a flat cylinder cap.

**Weathering.** Softer earlywood erodes before latewood, giving corrugated grain [S18]. So: narrow hard ridges, wider soft valleys, checks along the grain.

**Recipe.**
1. Centreline: Catmull-Rom, 6 to 9 points, curvature noise λ200, slight upward or downstream bias.
2. Sweep with parallel-transport frames; grid spacing 2 to 2.5. Join branches in SDF (smooth-min k = 15) and remesh, or bury joints under moss.
3. Store `grain = (u: angle·r, v: length)`, with u offset by twist. All detail uses this space, so the grain visibly spirals.
4. Deflect grain round 3 to 8 knots: add `±0.6·Rk·exp(-d²/Rk²)` to u, Rk = 10 to 25.
5. Displace:

```
d = 7*fbm(vec2(u/70, v/220))              // flutes, muscle-like lobes
  + 1.4*ridgeAsym(u/5 + 0.6*fbm(v/60))    // eroded grain, long along v
  - 9*check(u/30, v/160)                  // cracks 1-4 wide, 40-200 long
  - 12*hollow                             // 1-3 rot pockets, ragged lip
  + 0.25*fiber(u/0.8, v/25)               // normal map only
```

6. Colour by ridge height; near-black in checks. Bark remnants on ≤10%: raised 2, `#3A2E26`.
7. Anisotropic highlight along v in the wet-film zone only, 0.3.

**Triangles.** Main limb 90k, others 25k to 40k, twigs 2k. Detail height tile 1024² in (u, v), covering 80 × 320.

### Other woods

| Wood | Description | Palette | Recipe delta |
|---|---|---|---|
| Red moor / spider | Dense root-like tangle, reddish-brown [S19]. Photo [P]: pale smooth roots kinking abruptly from a gnarly stump, dark bark strips | [P] `#754112 #935C1E #B07A32`; submerged × 0.55 | Space colonisation, 40 to 120 roots, Ø 25 to 3, kinks every 30 to 60; grain A0.3; 80k total |
| Malaysian | Dark, dense, smooth weathered [S19] | `#2E1E16 #432B1E #5A3B28` | Horn recipe, base Ø 120+, low flutes, ridge A0.5, more hollows |
| Manzanita | Pale, smooth, gnarled branches [S19] | `#8A5F45 #B08A6A #C9AE90` | Recursive forks at 35 to 60°, Ø 30 to 5, almost no grain |

## 5. Substrate

### Facts

| Material | Grain | Look |
|---|---|---|
| Amazonia normal | ≈3 to 5 per one low-confidence source [S20]; I suggest 2 to 5, mean 3.2 | Photo [P]: matte near-spheres, similar size, `#454549 #4E4E52 #58585C` through plastic |
| Amazonia powder | ≈1 [S21], another shop says 1 to 2 | Same, finer; for top layers and foregrounds |
| La Plata sand | Sellers disagree: <3 [S22] or 1 to 4 [S1, S23]; I suggest 0.6 to 2.5 | White to pale cereal. Photo [P]: translucent white, beige and grey mix, `#9D9294 #B2A7A8 #C4B9B9` |
| Colorado sand | No reliable size found; suggest 0.5 to 2 | Warm with a slight red cast [S24]: `#A5795A #BC9D7D #8A5E48` |

Soil granules are softly baked and shed fines [S25]. Submerged soil: `#1E1814 #2B221B #3A2E24`, 4% paler tan grains. Sand grains: 60% `#CFC4B2`, 25% `#E6DFD2`, 10% `#A08F7C`, 5% `#5B5550`. Sand is sub-angular, soil round: separate meshes.

### Bed profile
One guide: about 40 front to 80 to 100 rear; 15 to 25 coarse base, 40 to 60 normal soil, 10 to 20 powder cap [S20]. Use 40 to 110. Keep slopes under 30° unless stones retain them. Heightfield: slope + λ250, A8 + λ60, A2; raise 5 to 15 against stones on the upslope side, scoop 3 on the current-facing side. Plane grid 3 mm near, 8 mm rear: ≈120k triangles.

**Sand path:** pale S-curve, 180 wide at front to 50 at rear for forced perspective. Never alpha-blend the border: choose per grain by ID noise over a 15 band, plus small stones and stray soil grains.

**Front-glass section** (sells the realism):
- Bottom: grey-white pumice 4 to 12 (`#9A948A`), then normal soil, then powder cap.
- Interfaces wander ±4 at λ80; fines sift 3 to 8 down into the coarser layer.
- Grains touch the glass: small flat contact spots, darker gaps, 1 to 3% trapped bubbles (Ø 0.5 to 2), sparse pale roots Ø 0.4.
- Green algae in the lit top 15, 20% opacity.

### Grain tile bake (once, at startup)
Render one tile per material: 2048² covering 256 × 256 mm (0.125 mm/px, so a 3 mm grain is 24 px). Powder and sand: 128 mm.
1. Jittered hex grid, wrap-around, three stacked layers. Per pixel test the 3×3 neighbours in each layer; keep the highest ellipsoid.
2. Per grain: radius log-normal (σ 0.18 soil, 0.35 sand), axis ratio 0.8 to 1 (soil) or 0.55 to 1 (sand), random tilt, height jitter 0.3r. Sand: cut by 3 to 5 planes.
3. Output RGBA8: height, normal.x, normal.z, grain ID. Range over 4 mm gives 0.016 mm per step, adequate. Mipmapped cost ≈22 MB. Fade ID to average colour once a grain is <2 px.
4. AO = `pow(height, 0.6)`; this is what separates grains.

### Parallax occlusion
Three 0.188 ships only single-step `parallaxUV` [S10], which swims at grazing angles. The bed is near-horizontal, so skip tangents and march in world XZ:

```
V = normalize(cameraPosition - positionWorld)
uvStep = -V.xz / max(V.y, 0.15) * depth / tileSize / steps   // depth 3.2 soil, 1.5 sand
march down until rayH < h(uv); refine with 3 secant steps
```

- Use 8 steps top-down to 32 at grazing. Few linear steps plus three secant refinements reportedly suffice [S26].
- Sample with `.grad(dFdx(uv0), dFdy(uv0))` taken **before** the loop, avoiding seams.
- That write-up reports `Break` missing and chained `If` broken in r184, and uses a branchless `done` mask [S26]. `Break` exists in the installed 0.188 [S10]; inspect the generated WGSL before trusting it.
- Self-shadow: 6 steps toward the key light within 400 of camera.
- Skip `depthNode` unless plant intersections look wrong; it defeats early-Z.
- Fade depth to 0 between 500 and 900 from camera, leaving normal + AO.
- POM never changes silhouettes; hide edges with instances.

### Real grains
Instanced meshes, drawn over a POM base sunk by one grain radius:

| Zone | Soil count (3.2 mm) | Mesh |
|---|---|---|
| Front glass face, 1200 × 50 | ≈7k | 80-tri icosphere, displaced, 6 variants |
| Top strip, 30 behind glass | ≈4k | Same |
| Ring around stone and wood feet | ≈3k | 80 or 20 tri |
| Camera ring, radius 150, when inside | ≈4k | 320 tri nearest 500, else 80 |

Area density ≈ 11 to 13 grains/cm² (hex packing, computed). Total ≈18k, ≈1.5M triangles worst case; 20-tri LOD beyond 300 roughly halves it. Powder at 1 mm is ≈115/cm², so powder and sand stay POM, plus ≈3k larger instanced grains.

**Seamless mix:** take instance position, radius, tilt and colour hash from the **same grain table** as the bake. Where an instance exists, it covers its own baked twin. Scale instances 0 to 1 over 40 at the zone edge. Compute rebuilds the camera ring on 20 mm cell changes.

## 6. Budget

| Item | LOD0 triangles |
|---|---|
| Stones (hero, 2, 7) | ≈400k |
| Chips | ≈12k |
| Wood | ≈230k |
| Bed + grains | ≈1.0M to 1.6M |
| **Total** | **≈1.7M to 2.2M**, before LOD and shadow passes |

Shadow passes: LOD1, front-strip grains only. Pack cavity, skin and vein masks into vertex colour.

**Accept when:** an untextured clay render still reads as this stone and wood; no glossy highlights underwater; calm fracture faces sit beside busy skin; soil at 100 mm shows separate spheres and real gaps.

## Sources
- S1 Aquasabi product photos and listings: [stones](https://www.aquasabi.de/aquascaping-hardscape-stones), [wood](https://www.aquasabi.de/aquascaping-hardscape-driftwood), [La Plata](https://www.aquasabi.de/ADA-La-Plata-Sand)
- S2 [ADA stones](https://www.adana.co.jp/en/contents/products/materials/detail01.html)
- S3 [ADA driftwood](https://www.adana.co.jp/en/contents/products/materials/detail02.html)
- S4 [Amano, TFH](https://www.tfhmagazine.com/articles/aquatic-plants/driftwood-structure-in-the-nature-aquarium-full-article)
- S5 [Bantam, Seiryu](https://bantam.earth/seiryu-stone-mini-landschaft/)
- S6 [Terrarium Tribe, Seiryu](https://terrariumtribe.com/seiryu-stone/)
- S7 [Lagarde, wet surfaces](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/)
- S8 [Devoke Water study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4284480) †
- S9 [Gensou, biofilm](https://gensou.sg/?p=23907), [Aquifarm](https://aquifarm.com/white-spots-on-driftwood-in-aquarium) †
- S10 Installed `three` 0.188 source: `AccessorsUtils.js`, `LoopNode.js`, `TriplanarTextures.js`, `TextureNode.js`
- S11 [Mikkelsen, hex-tiling](https://jcgt.org/published/0011/03/05/paper.pdf) †
- S12 [Rillenkarren study](https://doaj.org/article/a35426d6094840f8a4dc610f1b599c79) †
- S13 [Bantam, Ohko](https://bantam.earth/?p=2270)
- S14 [Aquasabi hardscape wiki](https://aquasabi.com/aquascaping-wiki/aquascaping/hardscape), [Frodo](https://www.aquasabi.com/Frodo-Stones) †
- S15 [Gensou, rocks](https://gensou.sg/?p=42051)
- S16 [Glass Aqua, Hakkai](https://shop.glassaqua.com/products/hakkai-stone-accent-rocks) †
- S17 [ADA, Ryu-boku](https://www.adana.co.jp/en/aquajournal/ada-layout-material-ryu-boku/)
- S18 [Wood weathering rates](https://wfs.swst.org/index.php/wfs/article/view/1252) †
- S19 [Gensou, woods](https://gensou.sg/?p=42050)
- S20 [Gensou, Amazonia](https://gensou.sg/?p=32452)
- S21 [Garnelio, powder](https://www.garnelio.de/en/ada-aqua-soil-powder-amazonia), [Online Aquarium Spullen](https://www.onlineaquariumspullen.nl/en/go/product/57769319) †
- S22 [Sydney Discus World](https://www.sydneydiscusworld.com/ada-la-plata-sand-2kg/)
- S23 [Indohobby](https://www.indohobby.com/ada-la-plata-sand.html)
- S24 [Aquasabi, Colorado](https://aquasabi.com/ADA-Colorado-Sand) †
- S25 [Aquasabi wiki, Amazonia](https://www.aquasabi.de/aquascaping-wiki-en_substrate_ada-aqua-soil-amazonia)
- S26 [Cinevva, POM in TSL](https://app.cinevva.com/blog/2026-05-05-open-world-browser-part-20-parallax-occlusion)

† Read only as a search-result summary, not the full page (page blocked, gone, or not opened). Treat as weaker evidence. S12 and S18 summaries pooled several papers, so attribution is approximate.
