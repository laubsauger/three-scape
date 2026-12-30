# Far From Here: look book
Lengths in cm, lamp and glow positions in dm. Hex is sRGB for `color(0x…)`; triples are linear. First settings, not yet rendered.

## 1 Colour and light
As seen, by share of picture:
- 40% liquid, plum dusk: `#4B3559` falling to `#1D1523`
- 22% air, brass to umber: `#86764F` to `#1C1813`
- 18% black horn, meadow: `#171613` to `#38342B`
- 13% path, worn crests: `#A5998A` lit, `#6B5F68` shaded
- 6% light held in tissue: `#BBAA78`
- 1% celadon, iridescence: `#8FA693`

**Anti-meat law:** in every albedo G ≥ R, except honey (G ≥ 0.7 R). The liquid removes green; warm pigment becomes flesh in it.

- absorb `[0.046, 0.070, 0.026]`, scatter `0.0030`, haze `[0.30, 0.13, 0.17]`.
- backWash `[0.11, 0.07, 0.13]`: this, not haze, gives the liquid its hue. End it at the liquid line (a1-hero shows a strip above).
- backPool `[0.24, 0.18, 0.085]`, backAt `[-2.6, 7.2]`, backReach `[4.2, 2.6]`: low sun inside the great arch. mist 0.00009, godray 0.8, halo 0.35.
- sandTone multiplies tan sand: `[0.50, 0.58, 0.62]`; paneTint `[0.55, 0.62, 0.72]`.
- Star: x 9, z -8, power 4.0, aim `[-4, 6.2, 0]`, cone 9/25, tint `[1.10, 0.98, 0.84]`.
- Second: x -9, z -3, power 0.9, aim `[-5, 3, 1]`, tint `[1.0, 1.0, 0.92]`. Front fill: 0.35, tint `[0.90, 0.95, 1.08]`.
- Lit crest to shaded face 8:1.

Violet against straw is a quiet complementary pair no neighbour tank owns, and it follows from chemistry. No glowing plants, cyan or pink.

## 2 Composition
One leaning arch, crown at 32% from the left, steep left leg, long right descent. Eye: crown, right leg, Gate, pale path. The Gate idles under the arch, near `[-8, 36, 0]`. Above height 15, x 38–76 stays empty except for one train. A stands 37 above the liquid, E 13; Moorings hang between.

```
A [-80,8]→[36,-14] H96 n6 r3.2 gap5.4 twist1.5 skew-24 bow6 splay1.9 bridges5
M [82,-20]→[111,12] H36 n4 r2.1 gap2.6 skew5 splay1.8 bridges2   foreshortened
C [-104,22]→[-80,31] H21
D [-113,-37]→[-66,-41] H48 r1.5   submerged ghost
E [76,-42]→[114,-38] H72 r1.5 skew-8
R centre [58,22] R13, lying, tilted, at most 9 high
```
- Strand radius factors 1.55, 1.0, 0.85, 0.55, 0.45, 0.35. Gaps along 35% of A.
- Foot swelling `0.55*foot` → `0.18*foot`.
- Meadow deep left, thin crescent right. Path 44 wide in front, 9 behind the arch.
- Scale: sand ring 0.3, Penny 3, Gate 19, arch 116.

## 3 Materials
- **Horn:** base `#25241F`, furrow `#0F100E`, worn crest `#AEB09C` on 12% of area only (upward, outward edges). Fibres run *along* the strand, twisted 12°; growth steps relief only, 1 mm. Roughness 0.62, crests 0.36. Thin bridges (<0.8 radius) translucent `#4A4526`. In air: celadon crust `#7F8C78` 15%, broken salt line. Clearcoat only in the first 4 above the liquid.
- **Sand:** ring fragments 0.1–0.3 and whole tiny rings; roughness 0.85.
- **Hoops:** height 2.5–8, blade 0.18, flat and tapered to 0.09 at the crown. `#1C211B`, translucency `#59602E`, roughness 0.42. Leans ±25°; bare gaps between clumps.
- **Harps:** 6 groups, 7–11 nested arches, height 9–30, spacing 0.9–1.8, thickness 0.3→0.12 inner; shared holdfasts. `#3C3A20`, backlit honey `#B08A45`.
- **Coin leaves:** diameter 2–4.5, 9–16 on a looped stalk; rim 0.14 `#6C6A45`; film `#C9C9A6`, alpha 0.30, thickening to 0.6 at rim, radial veins, some tears. Iridescence 0.3, 280–420 nm, at grazing angles.
- Membranes: alpha rises with Fresnel; edge width varies ±40%.

## 4 Creatures
No faces, but attention: the *opening* turns toward what interests it. R = ring radius, r = tube radius. Size ±18%, tempo ±12%.

**Threaders** ×44, in 5 trains of 5–8, the rest loners. R 1.1–2.3, r 0.17 R. Body `#C4C489`, alpha 0.38, roughness 0.22. Inside: dark looped gut 0.2 r wide, 14–22 unequal gold-rimmed beads on the inner edge, fine comb rows. Iridescence 0.25 on combs only.
- Leapfrog 4.8 s: rear shrinks to 0.72 R over 1.4 (ease in-out), slips through in 0.8 at 9 cm/s; front widens to 1.22 R and slows to 3. r scales R^-0.5. Combs roll inside-forward, once in 3.2 s.
- Lag: opening turns first, path 0.35 s later, 2-lobed wobble (6% R, 1.1 s, decays 2.5 s) after each pass. Followers trail by 0.4–0.7 s, 0.6 lateral noise.
- Signature: a whole train passes through itself, then coasts 3 s.

**The Gate** ×1. R 9.5, r 0.9, 11 soft swellings; veil 26 long, a sleeve that narrows to 0.75 R, then rolls inward at its lip (0.4) and returns inside. Rim `#7E805A`; veil `#D2CFB0`, alpha 0.10–0.28, 22 branching veins, iridescence 0.35.
- Breath 7.5 s: R ±5%, open 3, close 4.5. Drifts 1.4 cm/s. Veil waves travel at 6 cm/s, growing 0.3→2.2; tail lags body by 2.8 s.
- Signature, every 80–120 s: Gate turns to a coming train 5 s ahead, widens 12% in 1.6; each ring sends a ripple down the veil at 14 cm/s, 0.25 s after passing.

**Stilts** ×3. Body R 4.2, r 0.75, height 11; dish tilts ±6°. Six legs at uneven 60°±8: each a hairpin of two 0.16 strands, fused at one soft knee, 14 long, foot loop 0.8. Shell `#30332A`, pale joints.
- Leg cycle 3.6 s: planted 2.7, swing 0.9 (lift 25%, arc 2.2 high). Phase wave round the body; 1–2 feet up. Step 4.5; body 1.25 cm/s. Planted feet never slide.
- Body lags feet 0.3 s, dips 0.25. Changes direction without turning: rests 1.2 s, wave restarts from another leg.
- Signature: stands over a settled Penny, lowers 4 in 3 s, touches it with one foot; the Penny gets up.

**Pennies** ×9. R 1.6, width 0.35, open centre 0.55 R, 7–9 uneven spokes joined as loops. Bone `#BCBFAA`, umber pores, roughness 0.5.
- Rolls at 4–7 cm/s, spin exactly v/R, leans into curves up to 18°. Settles in 2.8 s: tilt falls (1−t/T)^0.4, wobble 1→5 Hz, dead stop.
- Rests 15–60 s; rises in three growing rocks (0.7 s each).
- Signature: two settle a beat apart.

**Moorings** ×5, y 74–94. R 3–5, r 0.32 R, lopsided. Skin `#A9A783`, alpha 0.35, wrinkled inside, 8 seams, iridescence 0.3. Double thread 0.08 radius, 3–4 beads, loops 5 under the liquid, dimpling it.
- Bob 9–13 s, 1.2 high; sway 2.5; slack thread lags 0.9 s mid, 1.6 at the end.
- Signature: a plum bead climbs the thread in 8 s; the ring sinks 1.5 as it arrives.

**Breathers** ×4. R 4, r 1.4, flattened 0.6, half sunk. Leathery, not fleshy: `#34362B`, 40 fine radial folds, thin straw lip; roughness 0.7, clearcoat 0.
- Cycle 24 s ±4: fill 7 (height +18%), hold 1.2, lip closes 0.3, puff 0.35, sag 3 with one rebound, rest.
- Bubble ring: R 1.6→4.2, r 0.45 falling as R^-0.5, rises 8→5 cm/s, wobble 3-lobed, silvery. At the liquid line it opens as one circular ripple.
- Signature: a loner Threader slips through the ring; its ripple rocks a Mooring thread.

**Speech:** celadon `#8FA693` pulse runs once round one body in 1.8 s; answered 2–5 s later within 25. Emissive peak ≤20% of lit sand; one conversation per 30–50 s.

## 5 Ten likely failures
1. *Meat:* bands across strands, red furrows, wet coat. G ≥ R, long fibres, matte horn.
2. *Bubblegum:* liquid saturation above 45%. Lower backWash first.
3. *Avatar:* the picture must work with emissive off.
4. *Black hole meadow:* add backlit straw rims, not brighter albedo.
5. *Perfect tori:* vary r ±12% around, 2–4% out of round, one scar each.
6. *Arch forest:* no crossing outlines in home view; protect the empty window.
7. *Glass toys:* gut, beads and cloudiness inside; no uniform rims.
8. *Everything loops:* 40% always rest; no shared phases.
9. *Weightless motion:* heavy drag, slow stops; only Pennies stop dead.
10. *Clutter:* the thumbnail reads as three shapes: brass air, plum liquid, dark arch.
