# Plants: species and generation specs

Tank 240×90×110cm. Assumed waterline about 65cm above the glass base, leaving 45cm of air.

**Reading the numbers.** `[n]` = sourced (list at end; † = read only through a search summary, not the page itself). **Everything without `[n]` is my estimate**: all hex colours, roughness, motion, triangle budgets, counts, and most densities. Lengths in cm unless stated. Hex values are sRGB *albedo*, not lit appearance; let `Color.setHex` linearise them. L x W = length x width.

## 1. Shared rules

**Wet versus dry shading.** Leaf tissue has IOR ~1.45. Normal-incidence Fresnel is ~3.4% in air but only ~0.18% against water (1.33). Submerged leaves therefore lose almost all gloss. Set `ior ≈ 1.09` below water and `1.45` above, switched per fragment by height against the water surface. Trapped gas stays mirror-bright.

**Leaf material inputs:** front/back albedo, thickness, vein mask, age, seed. Transmitted colour = front albedo, yellower and more saturated. Transmission weight: Rotala/Ludwigia/Vallisneria 0.5-0.6, Monte Carlo/crypt 0.35, Java fern 0.3, Anubias/Bucephalandra 0.1, maidenhair 0.5, bromeliad 0.25.

**Shared leaf builder.** `leaf(L, W, widthCurve, fold, camber, tipCurl, ruffleAmp, ruffleFreq, twist, nx, ny)`. Ruffle must be real geometry with amplitude rising as `|u|^3` toward the margin. Veins and blisters go in the normal/height map.

**Motion.** Bend along the arc, preserving length. Offset = steady lean + travelling wave + tip flutter, sampled from one shared flow field. References: velocity peak near 0.6Hz in aquatic canopies [1†]; a flume model gave 1.25Hz (whole-plant sway) and 2.35Hz (whip mode) for a lone plant, and 1.02Hz across with 2.05Hz along the flow in a patch, i.e. figure-of-eight paths [2]. That model was beads on string at ≥0.1 m/s; tank flow is slower, so I go lower.

**Pearling.** Oxygen made faster than water can dissolve it; strong flow suppresses it; streams from cuts are separate [3†]. Drive by light-hours: none in the morning, peak late afternoon. Beads 0.3-1.2mm, mostly on undersides, margins and tips; release at ~1.5mm. Best on Monte Carlo, Rotala, moss.

**LOD.** L0 full mesh (< 60cm from camera), L1 about 30% of triangles (60-150cm), L2 crossed curved cards or merged clump (> 150cm). Dither transitions; preserve total leaf area.

## 2. Underwater species

### U1. *Eleocharis acicularis* 'Mini' (hairgrass): front carpet, right two thirds
- **Size:** height 3-7, culms up to 10 [4†]; culm 0.3-0.5mm thick. Density 400-700 culms/100cm².
- **Structure:** bare arching culms [4†], no blades, in tufts of 5-12 every 0.5-1.5 along underground runners.
- **Outline:** round section, tapering over the last 15%. Tip curves 20-60°.
- **Wet/dry:** submerged soft and arched; emersed shorter, stiffer, upright.
- **Colour:** `#5E8F2E`-`#8DB84A`; base `#B9C77A`; new `#A6CF5C`; 3-5% dead `#A98F55`.
- **Surface:** roughness 0.6, slight translucency. Sparse beads at tips.
- **Motion:** 0.5-0.9Hz, tip travel 0.3-0.8cm, waves cross the lawn.
- **Recipe:** 3-sided tapered tube, 5 segments (30 tris); clump of 24 = 720. ~730 clumps over 3500cm². L1: 2-segment ribbons, half the count at double width. L2: shell or cards.

### U2. *Micranthemum tweediei* 'Monte Carlo': carpet, front left and spilling over rock
- **Size:** mat 1-3 [5], 3-5+ in Tropica's listing [6†]. Leaves 3-6mm, stem 0.5mm, internode 3-6mm. ~1500 leaves/100cm².
- **Structure:** opposite pairs, each rotated 90°; creeping, overlapping stems that hang over hardscape [5].
- **Outline:** roundish to elliptic [5]; nearly stalkless; faint midrib; smooth edge; slightly cupped.
- **Wet/dry:** emersed is flatter, firmer and glossier.
- **Colour:** front `#6FA52F`-`#94C64B`; back `#A3C878`; new tips `#B8DC62`; shaded lower layers `#5B6E2A`, yellowing.
- **Surface:** roughness 0.55. Pearls most.
- **Motion:** nearly still; 1-2mm shimmer at 0.6-1Hz on upper shoots.
- **Recipe:** 5×5cm patch, ~375 leaves of 8 tris plus stems = 3.5k. 6 variants, 100 patches conformed to terrain normals. Darken by depth in mat. L2: displaced heightfield with leaf normal map.

### U3. *Cryptocoryne wendtii* (brown and green): midground rosettes, shaded wood edges
- **Size:** submerged leaves to 10-15 [7†], plant to 30 tall, 20 wide [8†]. Blade 7-10×1.8-3, petiole 4-7×0.25. 8-18 leaves per rosette; 1-2 rosettes/100cm².
- **Structure:** spiral rosette, ~137.5° per leaf; runners make daughter plants 3-8 away.
- **Outline:** lanceolate, widest at 30-35%, rounded to slightly heart-shaped base, long point. Strong midrib plus 2-3 pairs of arching side veins. Margin undulate [9†]; use 5-9 waves per side, 2-4mm. Can look blistered [9†].
- **Wet/dry:** submerged blades lie at 20-50°, tips recurved, browner; emersed are flatter, greener, upright [9†].
- **Colour:** brown form front `#5A4024`-`#7D5A33`, green form `#4F7030`-`#6E8E3E`; back `#8A5A48`-`#A9786A`; new `#8C9A4A` or `#A5653F`; old `#3F3320`. Petiole and midrib brown [7†], `#6B4030`.
- **Surface:** roughness 0.5; blister height 0.5-1mm between veins.
- **Motion:** 0.3-0.5Hz; tips 0.5-1.5cm.
- **Recipe:** 6×16 grid (192 tris)×14 + petioles = 3.2k. 45 plants in drifts of 5-9, 8 variants. L1: 2×8 grid.

### U4. *Anubias barteri* var. *nana*: epiphyte, wood forks and shaded rock joints
- **Size:** blade to 6×2.8-3; petiole to 5, a little over half blade length [10†]. Rhizome 0.6-1.0 thick; internode 0.4-0.8.
- **Structure:** creeping, rooting rhizome [10†]; leaves alternate, twisted to face light; branches every 5-10cm. Roots 1-1.5mm grip wood, some dangle 3-8.
- **Outline:** ovate-elliptic, pointed, widest below the middle [10†]. Sunken midrib; 5-7 fine side veins per half curving forward. Edge wavy (1mm); blade slightly convex.
- **Wet/dry:** same shape; emersed glossy.
- **Colour:** front `#2F5A24`-`#45752F`; back `#6F9450`; new `#83B048`; old `#26431F` with algae `#1E3018`. Rhizome `#6C8440`, roots `#B9B48C` to `#6A5B3C`.
- **Surface:** thick, near opaque; roughness 0.35 in air, 0.5 below.
- **Motion:** almost rigid. 0.2-0.4Hz, tips < 3mm.
- **Recipe:** 8×12 grid (192)×10 + rhizome + 8 root tubes = 2.6k. 35 below water, 6 emersed at the waterline.

### U5. *Bucephalandra* sp. 'Kedagang': epiphyte accent, front rocks near camera
- **Size:** leaf 4-5.5×0.8-1.2 including a 0.6-1.0 petiole [11]. Clump 5-10 tall [11]. Rhizome 0.3-0.5 thick; 15-30 leaves per clump.
- **Structure:** creeping to ascending rhizome that branches into multi-headed clumps [11].
- **Outline:** narrow elliptic; midrib visible, side veins almost not. Margin gently undulate, 3-5 waves, 1mm.
- **Wet/dry:** same shape; submerged darker with stronger sheen; emersed greener.
- **Colour:** front very dark brown-green with bluish sheen and silvery dots; back silvery white to pale violet; young stalks and rhizome tips wine-red [11]. Use `#24332A`-`#3B3F2C`, sheen `#4A7FA0`, back `#A9A6B0`, stalk `#7A2230`, new `#7A5A3A`.
- **Surface:** dots are 0.1-0.2mm, ~40/cm², in the texture. View-dependent sheen, strength 0.15-0.3.
- **Motion:** rigid; 1-2mm.
- **Recipe:** 4×12 grid (96)×20 + rhizome = 2.4k. 50 clumps.

### U6. *Microsorum (Leptochilus) pteropus* 'Narrow'/'Trident' (Java fern): upper wood, behind Anubias
- **Size:** species lamina (3.5)8-30×(0.2)1.5-5.5 [12†]; use 12-22×1.2-2.0; stipe 2-6; rhizome 0.4-0.6. 12-25 fronds per clump.
- **Structure:** creeping rhizome with fronds in two loose rows; fronds simple to three-lobed [13†].
- **Outline:** strap, tapering both ends. 'Trident': 1-2 pairs of side lobes at 30-50% length, 40-60% as long as the centre, 35-50° off axis. Raised dark midrib; one row of large vein cells is diagnostic [14†]. Edge wavy (2mm). Plantlets form at tips, especially submerged [14†]: add to 8% of fronds.
- **Wet/dry:** submerged thinner, arching; emersed leathery, brown sori beneath.
- **Colour:** front `#3C6A2B`-`#5B8A38`; back `#6E9350`; new `#92BC58`, translucent; old `#34481F` with `#2A2415` blotches; midrib `#2E3A1C`.
- **Surface:** roughness 0.5; pebbled quilting 0.3-0.6mm between veins.
- **Motion:** semi-stiff; 0.3-0.5Hz; tips 1-2.5cm.
- **Recipe:** 4×20 grid (160)×18 + rhizome + hair roots = 3.2k. 40 clumps.

### U7. *Rotala rotundifolia* green and 'H'ra': background/midground bushes, green left, orange-red as focal mass
- **Size:** submerged leaves to 2.2 long [15†]; use 1.2-2.0×0.2-0.4 (H'ra 0.15-0.25). Stems can reach 70 [15†]; trim to 20-40. Stem 1-1.5mm; internode 0.6-1.2, compressing to 0.2 at the tip. 25-40 stems/100cm².
- **Structure:** opposite pairs, each at right angles to the last [15†]; 2-4 side shoots from below each trim cut. H'ra creeps and overhangs [16†]: let outer stems lean 40-70°, then turn up.
- **Outline:** thin and lanceolate; midrib only; flat edge; lower leaves reflex 10-30°.
- **Wet/dry:** emersed leaves round, fleshy, bright green, 1-2 [15†]. At the surface, morph width/length from 0.2 to 0.9 over 3-4 nodes.
- **Colour:** green form `#7FA83C`-`#A5C653`, tips `#C9C766`. H'ra: base `#8A8A3A`, middle `#C2703A`, top `#D24F3A`-`#E07A5A`; back `#D98C80`; stem `#A8503C`. Redness follows light.
- **Surface:** very thin; roughness 0.5; strong backlit glow.
- **Motion:** stems 0.3-0.6Hz, tops 1.5-4cm.
- **Recipe:** ~60 leaves x 8-12 tris + stem = 900. 400 green, 300 H'ra. Mounded trimmed canopy; strip 60% of shaded lower leaves. L2: cards.

### U8. *Ludwigia palustris* 'Super Red': deep red accent, one off-centre group
- **Size:** blade 1.5-2.2 x up to 1.6; leaf with stalk 2-3.3; internode 1-2; shoot to 6.5 wide; height 20-50 [17]. 12-18 stems/100cm².
- **Structure:** decussate pairs, bushy, many side shoots [17].
- **Outline:** broad ovate-elliptic narrowing into the stalk; midrib plus 4-5 visible side veins; edge smooth.
- **Wet/dry:** emersed greener, thicker, glossy.
- **Colour:** deep to dark red submerged [17]: `#7A1C22`-`#A82A2C`; tips `#C8453A`; back `#B84A55`; lower leaves `#6B3A22`; veins `#D0605A`.
- **Motion:** 0.4-0.6Hz; tops 1-2cm.
- **Recipe:** ~34 leaves x 24 tris + stem = 1k. 150 stems. Keep under ~4% of frame.

### U9. *Vallisneria nana*: rear corners, tall flowing grass
- **Size:** 30-70 long in aquaria [18†], under 1 wide [18†]; use 0.3-0.6. 8-15 leaves per rosette, 2-4 rosettes/100cm².
- **Structure:** basal rosette, runners every 5-12cm in lines.
- **Outline:** parallel-sided ribbon, pointed tip. Genus: 3-5 long veins, edge smooth to toothed [19†]. 0-2 slow twists per leaf.
- **Wet/dry:** fully aquatic. At the surface leaves **trail along it**, never piercing it.
- **Colour:** front `#4E7F33`-`#79A548`; back same; base `#C4CF9A`; old `#7A6A35` with algae.
- **Surface:** roughness 0.45; faint cross-lines between veins.
- **Motion:** 0.15-0.4Hz; 4-12cm sway; phase travels base to tip.
- **Recipe:** 40 segments x 2 across (160 tris)×12 = 1.9k. 90 rosettes. L1 12 segments. Clamp height to live water surface.

### U10. *Taxiphyllum barbieri* (Java moss): branches, stone seams, waterline
- **Size:** plant mass to 10 [20†]. Relative *T. taxirameum*: stems to ~8, leaves 1.2-2.0×0.4-0.8mm [21]. Shoot width 2-3mm; 60-100 shoot tips/100cm².
- **Structure:** genus: flattened, two-rowed leaves, asymmetric ovate-lanceolate, finely toothed, no real midrib [21]. Irregular side shoots every 2-5mm at 40-70°.
- **Wet/dry:** submerged loose and lifting; emersed tight and yellower.
- **Colour:** `#3E6328`-`#5F8A38`; tips `#93B950`; interior `#26361A`; brown rhizoids beneath [22], `#4A3520`.
- **Surface:** one cell thick, translucent; roughness 0.7.
- **Motion:** 0.4-0.8Hz; tips 3-6mm; base fixed.
- **Recipe:** L0 shoot: 3cm axis + 8 branches, ~310 leaves x 2 tris = 630. ~4000 shoots, L0 for the nearest 10% only; others 3 curved cards baked from it. Grow along wood normals, drooping, over a dark shell.

### U11. *Limnobium laevigatum* (frogbit): floating, one rear corner
- **Size:** blade 2-5×0.8-4; stalk to 8.5 [23]. Rosette 6-9 across, 4-7 leaves; roots 5-20 long, 1mm, feathery.
- **Structure:** rosettes linked by surface runners [23].
- **Outline:** round to kidney-shaped, smooth edge, domed; spongy honeycomb pad to 1 thick below [23].
- **Colour:** top `#6FA03A`-`#8FBE50`, sometimes `#8A4A35` flecks; underside `#B9CF9A`; roots `#D8D6BE`; old `#C2A94A`.
- **Surface:** top waxy, water beads; roughness 0.35.
- **Motion:** rides surface normal and drift; roots lag 0.3-0.5 s.
- **Recipe:** leaves 120 tris x 5+14 root ribbons = 1.8k. 60 rosettes, ≤15% cover; meniscus at edges.

## 3. Above water

Air motion: 0.3-1Hz, very small, gusty. No travelling waves.

### A1. Cushion and fern moss (*Leucobryum glaucum*, *Thuidium delicatulum*): banks, wood tops
- **Size:** *Leucobryum* cushions 1.2-60 across [24†], leaves 3-9mm [25†]; use domes 4-12 wide, 2-5 high. *Thuidium* stems ~2.5 [26†], stem leaves ~1mm [27†], 2-3 times feather-branched [26†].
- **Colour:** *Leucobryum* dry `#A9C2A0`, wet `#6E9A5C`; *Thuidium* `#7C9A2F`-`#A9BC4A`, old `#7A6428`.
- **Surface:** wetness lowers roughness 0.9 to 0.5 and darkens 25%.
- **Recipe:** dome + 600 needle tufts (3 tris) per 10cm² near; shells beyond. *Thuidium* frond 400 tris. 35 cushions, 900 fronds.

### A2. *Adiantum raddianum* (maidenhair): shaded ledge, drooping to the water
- **Size:** lamina 12-30×6-18; final segments 5-17×3-16mm [28†]; use 18-25 long; stipe 8-15×0.1.
- **Structure:** 3-4 times divided at base [28†]; alternate branching; clump of 12-25.
- **Outline:** fan-shaped segments, stalk attached centrally [29†], outer edge with 2-4 shallow lobes, veins forking outward, no midrib.
- **Colour:** front `#6DA544`-`#8CC060`; back `#9CC583`; new `#C5D88A`, often pinkish; stalks wiry black [30†], `#1C1412`.
- **Surface:** matte (0.7), paper-thin, water-shedding.
- **Recipe:** 150-250 segments x 6 tris on ribbon stalks = 1.8k per frond. 8 clumps x 14 fronds. L1: whole pinna cards.

### A3. *Ficus pumila* (creeping fig): back wall and dry wood
- **Size:** juvenile leaves 1.5-2.5 long [31†]; width 1-1.8; stalk 0.3; internode 0.8-1.5; stem 1-1.5mm.
- **Structure:** alternate [31†], pressed into one plane on both sides of stem; clings by rootlets [31†]; forks every 4-8cm.
- **Outline:** heart-shaped to ovate, lopsided base; 3-4 vein pairs; flat or wrinkled [31†].
- **Colour:** front `#3F6B2C`-`#5C8A3A`; back `#86A56A`; new `#A9BC5A` to bronze `#A8694A`; stem `#6A4A30`.
- **Surface:** roughness 0.55, bumpy.
- **Recipe:** space-colonisation growth over the wall; ~1800 leaves x 16 tris, offset 1-4mm, tilted 5-25°.

### A4. *Neoregelia* 'Fireball' (bromeliad): the one warm accent, wood fork
- **Size:** rosette 15 [32†] to 30 [33†] across; use 12-16. Leaves 7-10×1.2-1.8, 12-18 per plant. Pups on 10-15 runners [32†].
- **Structure:** tight spiral; bases form a water-holding cup.
- **Outline:** strap, channelled (U-section), short point, 0.5mm edge spines (one retailer says none).
- **Colour:** strong light `#8E1F2A`-`#B5323A`; shade `#5E7A35`; base `#7D9A4A`; back paler with grey bands.
- **Surface:** glossy, 0.25; water disc in cup.
- **Recipe:** 6×12 grid x 15 = 2.2k. 6 plants, one runner chain. No motion.

### A5. *Restrepia antennifera* (miniature orchid): mossy branch
- **Size:** stems 10-15; one leaf each, to 9×4 [34†]; flower to 4 [34†]. Use leaves 5-6×2.5-3.
- **Structure:** tuft of 8-15 stems in papery, flattened sheaths; one leathery leaf at each top.
- **Colour:** leaf `#4B7336`-`#668C45`, back often purple-tinged `#7A5560`; sheath `#CFC3A0`; flower `#E0B050` striped or spotted `#7A1E2E`.
- **Recipe:** leaf 128 tris; flower 900 (long joined lower lip, hair-thin upper parts). 2.5k per clump, 4 clumps, 1-3 flowers each.

### A6. *Hydrocotyle verticillata* (pennywort): crosses the waterline
- **Size:** leaf 2-5 across; petiole to 26 [35†]; use 3 and 5-12. One leaf per node; internode 2-5; roots at nodes [35†].
- **Outline:** circular, stalk joined at the centre (peltate), scalloped edge [35†]; 8-12 radiating veins.
- **Colour:** front `#5E9A35`-`#82B84C`; back `#9BBF78`; pale hub `#C6D99A`; old `#C9B545`.
- **Surface:** glossy (0.3); holds round droplets.
- **Recipe:** 16×4 polar disc (112 tris) + petiole = 150. 220 leaves on 25 creeping stems.

### A7. *Acorus gramineus* (sweet flag): vertical tufts on the bank, feet wet
- **Size:** leaves 8-50×0.25-0.8 [36†]; use 12-25×0.4.
- **Structure:** marked flat fan with overlapping bases, no strong midrib [36†]; 6-10 leaves per fan.
- **Colour:** `#3F7030`-`#5F9440`; base `#D5D3A8` to pink; tips 5% `#A08850`.
- **Surface:** satin-gloss, 0.35.
- **Recipe:** folded ribbon, 12 segments x 2 = 48 tris; fan 400. 50 fans.

**Bank aroids:** reuse U3-U5 with emersed settings.

## 4. Budget check

All underwater near-meshes at once total ~2.4M triangles (Rotala 0.63M, hairgrass 0.53M, Monte Carlo 0.35M lead), plus moss 0.25M at 10% L0. Land plants add ~0.75M. With LOD, target ≤1.2M per view; shadows use L1/L2.

## 5. Build order by visual payoff

1. **Shared leaf builder, wet/dry material, flow bending.**
2. **Rotala, green and H'ra:** colour, mass, glow.
3. **Moss:** hides joins, links water to land.
4. **Hairgrass, then Monte Carlo:** sets scale.
5. **Vallisneria:** best motion per triangle.
6. **Anubias, Bucephalandra, Java fern:** one generator.
7. **Hydrocotyle and frogbit:** sell the waterline.
8. **Cryptocoryne.**
9. **Maidenhair, creeping fig, land moss.**
10. **Ludwigia, Acorus, bromeliad, orchid.**

## 6. Five mistakes that look fake

1. **Glossy leaves under water.** Fix IOR first.
2. **Opaque, one-colour leaves.** No transmission, paler back, age gradient, or damaged 5%.
3. **Independent wobble.** Real plants share a current, lean with it, and differ by stiffness; bases never slide.
4. **Clones scattered evenly.** Plants grow in drifts, along runners, toward light, with bare lower stems.
5. **Flat cards and floating contacts.** No edge waves, gripping roots or contact occlusion; leaves ignoring the water surface.

## 7. Gaps

Not found: leaf size for Monte Carlo and *T. barbieri*, leaf width for *C. wendtii*, exact width for *V. nana*, transmittance of submerged leaves.

## Sources

1. https://www.cambridge.org/core/services/aop-cambridge-core/content/view/7ABBBD9357EF116EB28506CF169CB056/S0022112020008587a_hi.pdf/large-eddy-simulation-of-the-fluid-structure-interaction-in-an-abstracted-aquatic-canopy-consisting-of-flexible-blades.pdf and https://arxiv.org/pdf/1411.0365 (search returned these together; which one carries the 0.6Hz figure is unconfirmed)
2. https://www.cambridge.org/core/product/103FF6A7FB280879EFF87D0592823D95/core-reader (first half read)
3. https://buceplant.com/blogs/aquascaping-guides-and-tips/how-to-achieve-pearling-plants-in-the-aquarium ; https://forum.aquariumcoop.com/topic/30047-pearling/
4. https://aquasabi.com/eleocharis-sp-mini ; https://tropica.com/en/articles/eleocharis-acicularis-mini/
5. https://www.aquasabi.de/Micranthemum-tweediei-Montecarlo-3_1
6. https://tropica.com/en/plants/plantdetails/4442/4442
7. https://core.ac.uk/download/229956105.pdf
8. https://theaquariumwiki.com/wiki/Cryptocoryne_wendtii
9. https://www.aquasabi.com/Cryptocoryne-wendtii-brown ; https://buceplant.com/a/amp-1/products/cryptocoryne-wendtii-brown ; https://www.ukaps.org/forum/posts/949/
10. https://cate-araceae.myspecies.info/taxonomy/term/1555/descriptions
11. https://www.aquasabi.de/Bucephalandra-sp-Kedagang_1
12. Zhang et al. 2024, https://doi.org/10.11646/phytotaxa.659.3.1 ; https://publication.plazi.org/GgServer/html/4B175324C952A510D1BAFB76FA49AA08
13. https://li01.tci-thaijo.org/index.php/tnh/article/download/103021/82565
14. https://portal.cybertaxonomy.org/flora-malesiana/cdm_dataportal/taxon/ebd78a4f-339b-43f4-8a93-144377089b38
15. https://www.aphis.usda.gov/plant_health/plant_pest_info/weeds/downloads/wra/Rotala-%20rotundifolia.pdf ; https://ask.ifas.ufl.edu/publication/AG381
16. https://tropica.com/en/plants/plantdetails/19550/19550
17. https://www.flowgrow.de/db/aquaticplants/ludwigia-palustris-super-red
18. https://dennerleplants.com/en/plants/plantdetails/Vallisneria-nana-(386)/27938 ; https://theaquariumwiki.com/wiki/Vallisneria_nana
19. https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:30023196-2/general-information
20. https://theaquariumwiki.com/wiki/Java_moss
21. https://www.anbg.gov.au/abrs/Mosses_online/Hypnaceae_Taxiphyllum.pdf
22. https://www.flowgrow.de/db/aquaticplants/taxiphyllum-barbieri
23. https://www.nwcb.wa.gov/weeds/south-american-spongeplant
24. https://illinoiswildflowers.info/mosses/plants/pincushion.html
25. https://mdc.mo.gov/node/288874
26. https://mdc.mo.gov/node/288059
27. https://plants.ces.ncsu.edu/plants/thuidium-delicatulum/
28. https://floraseries.landcareresearch.co.nz/taxa/6d493aaa-7ac1-4688-8026-aeaf75d7bf33
29. https://www.nzflora.info/factsheet/Taxon/Adiantum-raddianum.html
30. https://plants.ces.ncsu.edu/plants/adiantum-raddianum/common-name/pacific-maidenhair/
31. https://plants.ces.ncsu.edu/plants/ficus-pumila/ ; https://www.nzpcn.org.nz/flora/species/ficus-pumila/ ; https://hgic.clemson.edu/factsheet/climbing-fig/
32. https://tropiflora.com/products/neoregelia-fireball
33. https://www.rhs.org.uk/plants/80504/neoregelia-fireball/details
34. https://hortflora.rbg.vic.gov.au/taxon/ada93664-5340-11e7-b82b-005056b0018f ; https://www.monaconatureencyclopedia.com/restrepia-antennifera/?lang=en
35. https://vicflora.rbg.vic.gov.au/flora/taxon/35e7ef6d-18e9-4cdb-aeef-e103a883d5cd
36. https://cornellbotanicgardens.org/plant/slender-sweet-flag/
