# Critters: species, motion and behaviour

**How to read the numbers.** `[n]` = taken from source n at the end. **E** = my estimate, for tuning by eye. All body stations, fin counts and hex colours are E: I found no usable published measurements. Untagged fish facts are general knowledge, unchecked.

Units: SL = standard length (snout to tail base), BL = body length, s = position along SL (0 snout, 1 tail base). Tank 240 x 90 x 110 cm; assumed water depth about 55 cm.

## 1. Community

| Role | Species | Count E | Adult size | Temp C |
|---|---|---|---|---|
| Large school | Cardinal tetra, *Paracheirodon axelrodi* | 60 | 30-35 mm SL [1][2] | 23-29 [1], 23-27 [2] |
| Contrast school | Rummynose, *Petitella* (ex *Hemigrammus*) *bleheri* | 24 | 36-50 mm SL [3][4] | 23-26 [3] |
| Centrepiece pair | Bolivian ram, *Mikrogeophagus altispinosus* | 1 m + 1 f | 56-80 mm SL [5][6] | 24-28 [5], 22-26 [6] |
| Bottom group | Sterba's cory, *Corydoras sterbai* | 9 | 60-68 mm [7] | 24-28 [7] |
| Algae, fish | *Otocinclus vittatus* | 10 | 33-42 mm [8][9] | 21-26 [8] |
| Algae, shrimp | Amano, *Caridina multidentata* | 8 | about 50 mm [10] | 18-27 [10] |
| Colour shrimp | Cherry, *Neocaridina davidi* | 25 | 20-30 mm E | 20-26 [11] |
| Snail | Zebra nerite, *Vittina natalensis* | 7 | to 25 mm [12] | 22-25.5 or 18-29 [12] |
| Surface | Marbled hatchetfish, *Carnegiella strigata* | 12 | 35 mm SL [13][14] | 24-28 [14] |
| Land | Mimic poison frog, *Ranitomeya imitator* | 1 pair | 13-20 mm snout-vent [15] | low-mid 70s F, 21-24 [16] |
| Land, tiny | Springtails, *Folsomia candida* | 200+ | to 3 mm [17] | - |
| Air, rare guest | Glasswing, *Greta oto* | 0-1 | wingspan 47-61 mm [18] | - |

"Big schooling fish" is read as the large school; large-bodied schoolers would threaten the shrimp.

### Compatibility, honestly

- **Temperature: narrow window.** Run water at 25 C. Rummynose and otos top out at 26 [3][8]; cories and rams start at 24 [5][7].
- **Water chemistry conflicts.** Tetras and hatchets want soft acidic water; nerite shells erode in it and cherries prefer it harder. About pH 6.5-6.8 is a compromise.
- **Rams and shrimp.** Adult Amanos are usually left alone; advice on cherries is mixed, and shrimplets get eaten [19]. In the sim, adults always escape.
- **Rams are delicate.** Poor food competitors, need fine sand [5], aggressive while spawning [20]. One pair only. Cories will raid their eggs at night.
- **Frog above deep water is the weakest link.** Dart frogs swim badly; advice for a related species is water no deeper than the frog is tall [21]. A real build needs a barrier. In the scene: a shallow shelf, exits everywhere, frog never deeper than 1 cm, air about 23-24 C.
- **Butterfly is artistic licence:** a visitor through the open top. **No dragonfly:** larvae hunt small fish, adults need open territory.
- **Hatchetfish jump** when badly frightened [13]; a real tank needs a lid.

## 2. Shared fish model

**Coordinates.** `x` = s along SL; `y` = height above the snout-to-tail-base line; U and D are half-heights above and below that line; W is half-width. Loft a superellipse through 11 stations: exponent 2.2 for tetras, 2.6 ram, 3 cory belly. Hatchetfish: pinch W toward the keel: `w(y) = W * (1 - (|y|/D)^1.5)` below the line.

**Body wave.** `z(s,t) = SL * A(s) * sin(2*pi*(s/lambda - f*t))` with
`A(s) = 0.02 - 0.0825 s + 0.1625 s^2`, fitted to a steadily swimming saithe [22]. That is 0.02 at the snout, about 0.01 near s = 0.25, 0.10 at the tail; wavelength about 1 BL [22]. Scale by gait: 0.5 idle, 1.0 cruise, 1.3 burst (E). Bend a constant-length spine; do not shear vertices sideways.

**Tail beat against speed.** Bainbridge: `U/L = 0.75 f - 1`, valid above about 5 Hz [23]. One beat carries a fish 0.6-0.8 BL [24]. Below 5 Hz use `f = U/(0.65 L)` and blend (E). Integrate phase; `sin(f(t)*t)` jumps when f changes.

**Burst and coast (tetras).** Measured in rummynose relatives, *H. rhodostomus*, about 30 mm long:

- Each kick picks a heading, accelerates briefly, then glides straight; speed decays as `exp(-t/0.8 s)`; active speed is about 140 mm/s, and kicks are about 0.5 s apart [25].
- Kick length is `l = v0*tau0*(1 - exp(-tau/tau0))` [25].
- Light matters: at 50 lx a lone fish kicks every 0.51 s and travels 62 mm; at 0.5 lx, every 0.31 s and 31 mm. Peak speed barely changes [26].
- Random heading change is about 0.35 rad per kick [26].

That is about 4 BL/s, in bare arenas. For a calm tank use a third to half, kick intervals 0.6-1.4 s (E).

**Social forces, same species [25].** Repulsion under 1 BL. Alignment dominates to about 2.5 BL and saturates near 3 BL. Attraction dominates beyond, peaking at 6-7 BL. Walls repel within 2 BL. Neighbours ahead count more. In U-turns each fish attends to only one or two neighbours, which keep changing [27]. Nearest-neighbour distance in a group of 25 is 45-50 mm, about 1.5 BL [26]. Schooling needs light above about 1.5 lx [28]; schools loosen at night by themselves.

**Startle (C-start).** Latency 5-20 ms [29]. Then (E): C-bend 25 ms, counter-stroke 25 ms, exit at 12-20 BL/s, decay over 0.4 s, freeze or tight school 5-40 s. Spread neighbour to neighbour at 30-60 ms per fish; 10-20% do not react.

**Turns (E).** Cruise: head leads, body follows its path, 60-120 deg/s. Pivot: one pectoral brakes, 200-400 deg/s. Bank 5-15 deg.

**Always on (E).** Gill cover 1.5-3 Hz, mouth in sync; eye saccade every 1-4 s, leading turns by 80-150 ms; pectoral sculling under 0.7 BL/s; +/-3 deg pitch noise; drift with the current.

### Stations (all E)

s = 0, .05, .12, .20, .30, .40, .50, .60, .72, .85, 1.0

```
cardinal  U .008 .045 .078 .105 .128 .135 .128 .108 .078 .050 .045
          D .008 .040 .075 .105 .130 .138 .132 .110 .072 .048 .045
          W .008 .034 .056 .066 .070 .068 .062 .052 .036 .022 .012
rummynose U .008 .042 .074 .100 .122 .130 .124 .106 .078 .052 .047
          D .008 .040 .072 .098 .120 .126 .120 .100 .068 .046 .045
          W .008 .036 .058 .066 .068 .066 .060 .050 .035 .022 .012
ram       U .010 .085 .155 .205 .235 .240 .225 .190 .135 .085 .080
          D .010 .060 .110 .150 .180 .185 .175 .145 .100 .075 .075
          W .010 .055 .085 .100 .105 .098 .085 .065 .042 .024 .014
cory      U .020 .110 .180 .235 .260 .245 .210 .175 .135 .095 .085
          D .020 .060 .085 .095 .100 .100 .095 .085 .070 .060 .065
          W .020 .100 .135 .150 .150 .135 .115 .090 .060 .032 .016
oto       U .012 .045 .075 .095 .105 .100 .085 .070 .055 .045 .042
          D .010 .030 .045 .055 .060 .060 .055 .048 .042 .038 .038
          W .030 .075 .100 .110 .105 .092 .075 .058 .042 .028 .014
hatchet   U .010 .030 .040 .045 .050 .055 .060 .060 .050 .040 .035
          D .015 .080 .200 .320 .420 .450 .390 .280 .130 .050 .040
          W .012 .035 .050 .055 .050 .042 .036 .030 .024 .016 .010
```

### Fins and eyes (all E)

Format: base span in s, height or length in SL, rays. Roman capitals are spines.

| | Dorsal | Anal | Pectoral / pelvic base | Caudal | Adipose | Eye: s, y, diameter |
|---|---|---|---|---|---|---|
| Cardinal | .48-.60, h .20, 11 | .62-.84, h .13 to .05, 19 | .25 / .47 | forked, .26, 19 | .86 | .085, +.015, .10 |
| Rummynose | .49-.60, h .20, 11 | .63-.82, h .13 to .05, 18 | .25 / .48 | forked, .27, 19 | .86 | .085, +.015, .095 |
| Ram | .30-.86, h .16, front spines .22, XV+10 | .62-.84, h .16, III+8 | .33 / .36 (pelvic .28 long) | lyre, .30, streamers to .50 | none | .13, +.07, .11 |
| Cory | .38-.54, h .24, I+7 | .74-.80, h .13, 7 | .24 (stout spine) / .46 | forked, .28, 14 | .82, with spine | .15, +.13, .065 |
| Oto | .40-.50, h .20, I+7 | .62-.67, h .14, 6 | .24 / .38 | shallow fork, .24, 16 | none | .13, +.05, .06 |
| Hatchet | .66-.76, h .13, 10 | .55-.92, h .12 to .04, 30 | .27, wing .45 long / tiny, .55 | forked, .24, 19 | none | .09, 0, .12 |

Fins: ray ribs, clear membrane (alpha 0.15-0.4), lagging trailing edge (spring, 60-120 ms), animated spread (folded when fast, open when braking or displaying).

## 3. Species sheets

Hex values are albedo under neutral light, E throughout.

### Cardinal tetra

**Colour.** Back `#4A4A32` olive-brown above y = +.07. Iridescent stripe from the eye to s = .88, centre y = +.045, half-width .022, tapering at both ends. Red `#D3202B` beneath it, gill cover to tail base, y = +.02 to -.09 (in the neon tetra it covers only the rear half). Belly silver `#D9D6CC`, s .15-.45, y < -.09. Fins clear; caudal has a faint red base. Iris blue-green on top, silver below.

**Stripe physics.** The colour comes from stacks of guanine crystals, and changing the crystals' tilt shifts it ("Venetian blind") [30][31]. In the neon tetra, a close relative, the peak is about 490 nm when light-adapted and about 400 nm when dark-adapted [31]. At night the stripe turns deep violet and the red fades [32]. Shader (E):

```
lambda0 = mix(400, 490, lightAdapt)          // lightAdapt: 5-15 min time constant
lambda  = lambda0 * sqrt(1 - (1.33*sin(theta)/1.5)^2)
```

Use theta between view direction and a platelet normal tilted 10-20 deg from the skin. Ramp: 490 `#19D8CF`, 465 `#1F9BFF`, 440 `#3F62F0`, 400 `#4A2E9E`; fade to dark below 400. Mirror-like, so neighbours flash at different moments. Scale-sized cells, +/-4 deg normal jitter. At night red saturation -60%.

**Scales.** About 32 along the body, edges barely visible. **Sex.** Females deeper-bellied (D x 1.12, W x 1.15).

**Motion.** Burst-coast, cruise 0.8-1.5 BL/s, burst 12 (E). **Behaviour.** Mid-water shoaler [2], 15-35 cm above the sand. Loose: 1.5-3 BL spacing, 2-4 subgroups, tight when startled. Males spar side by side for 2-5 s, fins spread. At night hangs nearly still, low among stems (E).

### Rummynose tetra

**Colour.** Head `#D5281E`, solid to the gill cover and fading out by s = .30. The red reaching past the gills is the species mark [3]. Body silver-olive `#B9BBA0`, back `#77775A`, faint green-gold sheen `#C8D6A8`. Black bar at the end of the tail base, not extended forward [3]. Caudal white `#F2F1EA` with one black oblique bar per lobe plus the black centre [3]. Anal fin clear [3].

**Mood channel.** Red fades noticeably in poor condition [3]. Drive saturation from stress: 1.0 calm, 0.35 frightened, 0.5 at night. Recovers over 10-20 min (E).

**Scales.** About 33 along the body, satin silver with fine dark edges. **Sex.** Females rounder [3].

**Motion and behaviour.** Cruise 1.2-2 BL/s, burst 14 (E). Active swimmers that shoal closely [3]. The travellers: laps along the open front, group U-turns started by one fish, spacing 1.3-1.8 BL, polarisation 0.7-0.9 (E). Yet a 2026 comparison of five tetras found them only *intermediate* in polarisation, spaced wider than black neons [33]: let the school bunch, stall and re-form.

### Bolivian ram

**Colour.** Front body yellow `#D9B24A` fading to olive-grey `#8E8F78` at the rear. Black vertical band through the eye. Six faint crossbars, the third with a dark centre [34], which reads as a flank spot (s .42, y +.03, radius .05). First dorsal spines black; dorsal and caudal edged pinkish red `#D9566A`; anal and pelvic fins red `#C2473F` with bright blue dots `#6FC3E8` [34]. Faint pale-blue flecks only; strong blue spangle is *M. ramirezi* [5].

**Pattern states.** Calm: flank spot only. Stressed: six bars visible [20]. Brooding female: yellow, eye stripe and spot all intensify [20]. Night: grey, blotchy, bars at 50%. Blend over 2-10 s.

**Scales.** About 28 rows, each with a visible edge. **Sex.** Male slightly larger, with longer fin tips [5]; female stouter [20].

**Motion.** Pectoral rowing at 1-2.5 Hz with a still body, up to 1 BL/s; tail only for chases, burst 8-10 BL/s. Hovers, tilts and reverses. Glide 10-20 cm, stop, look 1-4 s, pitch down 40 deg, take sand, chew, spill it from the gills (E). **Zone.** 0-15 cm above the sand; home territory 50-70 cm across around a flat stone.

**Behaviour.** Sifts substrate for food [34]. Courtship lasts days: lateral displays, mouthing the stone; 100-300 eggs in about an hour; female fans, male guards; hatching in 48 h [20]. Both parents move the fry between pits [5]. Threat ladder: fins up, lateral display, tail beat, short chase to the border; almost no contact.

### Sterba's cory

**Colour.** Base `#2E2A26` on head and back, belly `#D8C7A6`. Head: round cream spots `#EFE6CF`, .012-.02 across. Flank: dark spots merging into 4-5 horizontal rows on cream. Pectoral and pelvic spines orange `#F08A1C`. Green-bronze sheen `#7C8B5A` at grazing angles.

**Surface.** No ordinary scales: two rows of overlapping bony plates, about 24 above and 21 below in related species [35]. Draw vertical chevrons meeting at mid-flank. Short barbels. The eye swivels down in a quick "wink". **Sex.** Female broader from above (W x 1.2).

**Motion.** Short scurries of 5-20 cm at 1-3 BL/s, tail 4-7 Hz, then a pause resting on the pelvic fins. Snout probing at 3-5 Hz with sand puffs (E).

**Air breathing.** Fast vertical dash, gulp, straight back. 1-45 breaths per hour, more around meals [36]. Usually not synchronised; cohesive groups breathe more [37]. Use 4-8 per fish per hour, 20% chance a neighbour follows (E).

**Behaviour.** In *C. aeneus*, nudges rise during coordinated movement, and fish that notice a threat first nudge others [38]. Pile rests in shade; busiest at dawn and dusk. Spawning (*C. aeneus*): male and female form a T, 100-200 eggs over 2-3 h [39], carried in her pelvic fins and stuck to glass or leaves.

### Otocinclus

**Colour.** Back `#8A7B55` with darker mottling, belly `#E9E2CF`. Black band `#1E1A16` from snout to tail, y 0 +/- .025, with a distinct white line above it, which separates *vittatus* from *macrospilus* [9]. Dark blotch at tail base. Matt bony plates. **Sex.** Female wider from above [9].

**Motion.** Clamped by the sucker mouth 85% of the time. Rasps at 2-3 Hz, 2-5 mm forward per stroke, then hops 5-30 cm (E). Rests on glass and broad leaves [8]. Occasionally darts up for air [9]. Mouth disc visible through glass. Very shy [9]; clusters of 2-4. Leaves bend under it.

### Marbled hatchetfish

**Colour.** Silver-gold `#C9BE93`, back `#5B5338`. Dark marbling `#2B2419` in diagonal bands on the lower body [13]: three main bands running down and forward to the keel, edges broken with noise. Thin gold line `#E3D08A` from gill to tail. Strong silver mirror on the keel. **Sex.** Rounder fish presumed female [13].

**Motion.** Hangs 0-4 cm below the surface, horizontal, pectorals fluttering at 5-8 Hz. Holds station into the current with small slips back. Dash 6-10 BL/s (E). **Behaviour.** Takes insects at the surface [13]; each strike needs a ripple ring. Spacing 2-4 BL. Jumps are an extreme threat response; fins do not flap in the air [13]. Jump arc 10-20 cm, 0.25-0.4 s (E). Night: drifts motionless, paler.

### Shrimp

**Build.** Carapace 35% of length, six abdominal segments bent at the third, tail fan, long antennae (0.6-1.0 BL), stalked eyes, 2 pairs of small claws, 3 of walking legs, 5 of swimmerets.

- **Amano.** Clear grey-tan `#B9AE94`, transmission 0.5, rows of rust dots `#7A3B2A`, pale back stripe, dark gut line. Female larger, with dashes rather than dots in the lower row.
- **Cherry.** Female `#C81E1E`, opaque and larger, yellow-green saddle when mature [11]. Male smaller, paler `#D9655A`, 40% clear. Berried females fan 20-30 eggs.

**Motion.** Walking 0.3-1 BL/s in a rippling gait. Claw-to-mouth picking 3-5 Hz per claw, alternating and never stopping. Swimming: swimmerets in a back-to-front wave, 4-8 Hz, body level, 1-3 BL/s (E). Escape: abdomen flexes in about 30 ms, measured in a dock shrimp [40]; shoots backwards 5-10 BL and then sinks with legs spread (E).

**Behaviour.** Cherries graze biofilm most of the time [11]. Amanos grab a pellet and swim off with it. Moult: hides, flicks out in under a second, leaves a clear drifting shell. A female moult sends males into frantic searching loops. More active at night.

### Zebra nerite

**Shape.** Half-dome shell, 18-22 mm, gold `#C9992E` with black zigzag stripes `#17120C` running across the growth direction. Pale eroded tip, grey foot, thin tentacles.

**Motion.** A 1 cm pond snail reached 2 mm/s [41]; use 0.3-1.2 mm/s, steady (E). Shell lags and rocks +/-3 deg; tentacles sweep at 0.3 Hz. Leaves a clean track in the algae mask. Climbs above the waterline at night and returns.

### Mimic poison frog

**Look.** Striped morph, the most widespread [42]. Black `#0E0D0B`; three yellow-orange back stripes `#F2B31B`; legs blue-green `#4FA6A0` with a black net pattern. Moist gloss, roughness 0.2-0.3, fine granules. Eye black, 2.2 mm. Toe discs. Throat pulses 2-4 Hz.

**Motion.** Hop 2-6 cm in 0.15-0.25 s, freeze 2-20 s; head snaps to prey, toes tap, tongue strike 0.1 s (E). Climbs leaves and glass.

**Behaviour.** Active by day, with peaks early and late [42]. Call note about 0.7 s in the striped morph [15]; repeat every 5-15 s in bouts (E). Male guards eggs and carries tadpoles to plant pools; female feeds them unfertilised eggs [42]. Needs a bromeliad with visible water; sleeps in a leaf axil.

### Tiny life

- **Springtails.** White `#ECE9E0`, 1-3 mm, walk 2-5 mm/s in short runs. Jump: about 1 m/s take-off reached in under 2 ms, measured in a different, globular species [43]. Show a single-frame vanish and reappearance 2-6 cm away (E). They float on the surface film; hatchetfish eat them.
- **Glasswing.** Clear wings, barely reflective thanks to wax nanopillars [18]; brown-orange border `#5A2E18`, white bar near the front tip. Flap 8-12 Hz, bobbing 2-4 cm, 0.3-0.8 m/s; rests wings closed 1-10 min, sips flowers (E).

## 4. Behaviour architecture

**Three layers.** (1) *Motor*: gait, collision, fins; every frame. (2) *Steering*: flocking, target seeking, current; 10-20 Hz, on the GPU for schools. (3) *Mind*: needs and state choice; 1-2 Hz, staggered, CPU.

**Traits, fixed at birth (E).** Boldness, activity, sociability, aggression, size +/-8%, hue +/-3%, favourite spot, handedness of turns. Save them between visits.

**Needs, 0-1 (E).**

| Need | Rises | Falls |
|---|---|---|
| Hunger | 0 to 1 in 6-8 h | per bite |
| Fear | events | half-life 20 s; 3 min for otos |
| Fatigue | activity, night | resting |
| Social | distance to group | near group |
| Curiosity | sameness | new object, visitor |
| Territory (ram) | intruder within 35 cm | after display |
| Breeding | days, good food | after spawning |
| Air (cory, oto) | exertion, depth | gulp |

**Utility.** `score = base(species, hour) * product(curves(needs)) * trait * distance falloff + noise(0.05)`. Switch only if another state wins by 15%; minimum dwell 2-10 s. Pick randomly among the top 3, weighted by score. Fear above 0.7 interrupts everything.

**Slow variables that prevent loops.** Mood per animal (hours), relationship per pair (-1 to 1, changed by spats and shared rest), last 5 food places, leader score, algae map, breeding calendar. Seed from date and time.

**Perception (E).** Vision: 300 deg field, 60 cm range by day, 10 cm at 0.5 lx, blocked by plants and stone. Lateral line: 1.5 BL all round. Smell: a coarse scent grid moved by the current; main cue for shrimp, cories and snails. Viewer: fast pointer or camera moves raise fear; stillness raises curiosity.

**States by species.**

| Species | States |
|---|---|
| Cardinal | drift-shoal, relocate, pick, spar, tighten, startle, settle, sleep-hover |
| Rummynose | travel, U-turn, mill, pick, inspect, startle, sleep-hover |
| Ram | patrol, sift, inspect, display, chase, court, clean stone, spawn, guard, fan, lead fry, sleep |
| Cory | forage, scurry, nudge, air dash, pile rest, wink, spawn, startle |
| Oto | rasp, hop, cluster rest, air dash, freeze |
| Hatchet | hold station, slip, strike, regroup, jump, night drift |
| Shrimp | graze, walk, swim, steal, moult, hide, male search, tail-flip |
| Snail | graze, climb, rest, retract, fall and right itself |
| Frog | sit, stalk, strike, hop, call, court, guard, carry tadpole, soak, sleep |
| Glasswing | enter, flutter, sip, rest, leave |

**Between species.** Rams displace cories from the stone; cories ignore the first two displays. Otos shift when an Amano walks over them. Cardinal startles reach rummynose at half strength. Relaxed tetras lower the rams' fear; schooling fish can reduce ram shyness [5].

**Day rhythm, linked to clock (E).**

| Phase | What changes |
|---|---|
| Dawn, 40 min | cories first; tetra colour returns; frog calls; schools form above 1.5 lx |
| Day | rummynose laps, sparring, ram patrol; midday lull with shade resting |
| Dusk, 40 min | second frog peak; cories busy; hatchets strike most; schools sink and loosen |
| Night | fish pale, 10-20% speed; Amanos, snails and springtails take over; one cardinal in ten shifts per minute |

A sudden light change causes a startle.

### Rare events (rates E, per hour, while conditions hold)

Poisson process with cooldown and preconditions. A director raises rates up to 3x after 8 quiet minutes and never plays two large events within 3 minutes.

| Event | /h | Condition |
|---|---|---|
| Cardinal sparring bout | 12 | day |
| Whole-school flash startle | 1.0 | day |
| Two or more cories dash for air together | 2 | any |
| Ram display to the glass | 1.5 | day |
| Ram pair stone cleaning | 0.5 | breeding > .6 |
| Ram spawning | 0.02 | breeding > .9; then 5-8 days of brood story |
| Cory T-position spawning | 0.03 | after "water change" or rain |
| Shrimp moult | 0.3 | mostly night |
| Male shrimp search frenzy | 0.1 | after female moult |
| Amano steals pellet from cory | 3 | food present |
| Hatchet insect strike | 6 | dusk 15 |
| Hatchet jump | 0.05 | fear > .9 |
| Frog calling bout | 3 | dawn, dusk |
| Frog hunts springtails | 4 | day |
| Frog carries tadpole | 0.02 | breeding story |
| Glasswing visit, 5-15 min | 0.25 | day |
| Shrimplets appear in moss | 0.02 | permanent population change |

### Feeding sequence (E)

1. **Anticipation, -30 to 0 s.** Bold fish rise towards the pointer or at the usual time.
2. **Impact, 0 s.** Flakes land, ripple rings. Hatchets strike first.
3. **Rush, 1-5 s.** Bold cardinals first; seeing a neighbour feed recruits others. School order collapses. Dash in, bite, turn away, return; 1 in 6 bites fails.
4. **Fall, 5-40 s.** Flakes soften and sink at 1-3 cm/s, pellets at 5-8 cm/s, both with flutter. Rummynose sweep through as a group; rams take the edge and chase one intruder.
5. **Bottom, 20 s to 5 min.** Scent spreads. Cories dig and gulp air more often. Amanos arrive at 30-60 s and steal.
6. **Clean-up, 5-40 min.** Cherries gather on crumbs; nerites take an hour; otos mostly ignore it.
7. **Afterglow.** Bellies +4% D, slower swimming, schools re-form over 2-4 min. Overfeeding: interest drops, water clouds slightly. Nothing dies.

## 5. Six mistakes that make CG fish look fake

1. **Metronome tail.** Constant sine at constant speed. Fix: burst and coast, phase integration, still-bodied glides.
2. **Rubber stick.** Head swings as much as the tail. Fix: section 2 envelope, constant spine length.
3. **Sliding and pivoting** like a boat model. Fix: head leads, body follows the path, pectorals brake, banking.
4. **Painted iridescence.** Fix: angle-dependent narrow reflection, per-scale jitter, dark at wrong angles, day-night shift.
5. **Dead eyes, frozen small parts.** Fix: wet cornea over a deep pupil, saccades before turns, gills, mouth, lagging fin rays.
6. **Clone army** reacting on one frame. Fix: traits, size spread, reaction waves, stragglers, changing neighbours.

## 6. Gaps

- Kick and spacing data come from *H. rhodostomus*, not *P. bleheri*. No swimming measurements found for the other fish.
- Stripe wavelengths and night fading come from the neon tetra. The 490 and 400 nm values come from a search extract; I could not open the paper. No crystal tilt angles found.
- Husbandry figures are mostly from hobby sites, which disagree. Sources 1, 7, 8, 10-12, 15-19, 21-24, 27-32 and 34-43 were read wholly or partly as search extracts or summaries.
- Check silhouettes against photographs.

## Sources

1. [Seriously Fish, cardinal](https://seriouslyfish.com/species/paracheirodon-axelrodi), [genus](https://seriouslyfish.com/genus/paracheirodon)
2. [FishBase, cardinal](https://fishbase.se/summary/8195)
3. [Seriously Fish, rummynose](https://seriouslyfish.com/species/hemigrammus-bleheri)
4. [Wikipedia, Petitella bleheri](https://en.wikipedia.org/wiki/Petitella_bleheri)
5. [Seriously Fish, Bolivian ram](https://seriouslyfish.com/species/mikrogeophagus-altispinosus)
6. [FishBase, Bolivian ram](https://fishbase.se/summary/15902)
7. [Aquarium Source, sterbai](https://www.aquariumsource.com/sterbai-cory/), [Shrimp Farm, sterbai](https://www.theshrimpfarm.com/posts/sterbas-cory-catfish-care/)
8. [Fishipedia, oto](https://www.fishi-pedia.com/fishes/otocinclus-vittatus), [Hepper, oto](https://hepper.com/otocinclus-catfish/)
9. [Seriously Fish, O. macrospilus](https://seriouslyfish.com/species/otocinclus-macrospilus), [FishBase, O. vittatus](https://www.fishbase.se/summary/50462)
10. [Aquatic Arts, Amano](https://aquaticarts.com/pages/amano-shrimp-care-guide)
11. [Wikipedia, Neocaridina](https://en.wikipedia.org/wiki/Neocaridina_davidi), [UF/IFAS](https://edis.ifas.ufl.edu/publication/IN1301/pdf)
12. [Wikipedia, Vittina natalensis](https://en.wikipedia.org/wiki/Vittina_natalensis), [Aquatic Arts](https://aquaticarts.com/pages/zebra-nerite-snail-care-guide), [Fish Tank Advisor](https://fishtankadvisor.com/nerite-snail/), [Fish Laboratory](https://www.fishlaboratory.com/?p=1988)
13. [Seriously Fish, hatchetfish](https://www.seriouslyfish.com/species/carnegiella-strigata)
14. [FishBase, hatchetfish](https://fishbase.se/summary/10736)
15. [Podraza et al., R. imitator](https://par.nsf.gov/servlets/purl/10567621), [Twomey et al. 2015, calls](https://people.ecu.edu/summersk/wp-content/pv-uploads/sites/1093/2018/07/Rimi-CallVar-Herpetologica.pdf)
16. [Josh's Frogs](https://joshsfrogs.com/sp/ranitomeya-imitator-intermedius-mimic-poison-frog-dart015)
17. [Wikipedia, Folsomia candida](https://en.wikipedia.org/wiki/Folsomia_candida)
18. [Wikipedia, Greta oto](https://en.wikipedia.org/wiki/Greta_oto), [Greta oto wing optics](https://research.coe.drexel.edu/mem/meso/pubs/Greta_oto_paper.pdf), [clearwing study](https://pmc.ncbi.nlm.nih.gov/articles/PMC8340268)
19. [Guidarium, ram and cherry](https://guidarium.com/compatibility/bolivian-ram-and-cherry-shrimp), [Hepper, Amano tank mates](https://www.hepper.com/tank-mates-for-amano-shrimp/)
20. [TFH, Bolivian ram](https://www.tfhmagazine.com/articles/freshwater/mikrogeophagus-altispinosus-a-colorful-butterfly-for-the-aquarium)
21. [Frogs & Co, D. auratus](https://frogsandco.com/dendrobates-auratus/)
22. [Undulating swimmer study with saithe envelope](https://arxiv.org/pdf/1604.01065), [carangiform wavelength](https://arxiv.org/pdf/2010.04748)
23. [USGS on Bainbridge 1958](https://www.umesc.usgs.gov/data_library/fisheries/fish_passage/bainbridge.html)
24. [Nature 1975](https://www.nature.com/articles/255725a0)
25. [Calovi et al. 2018, burst-and-coast](https://arxiv.org/abs/1703.03801)
26. [Xue et al. 2023, light and schooling](https://pmc.ncbi.nlm.nih.gov/articles/PMC10691717)
27. [Lei et al. 2020, few neighbours](https://pmc.ncbi.nlm.nih.gov/articles/PMC7098660)
28. [McKee et al. 2020 dataset](https://datadryad.org/dataset/doi:10.7280/D1N96K)
29. [Escape latency, citing Eaton & Hackett and Domenici](https://iris.cnr.it/retrieve/41795570-7d89-4caf-943a-9639d3667fd0/jeb245686.pdf)
30. [Neon tetra Bragg reflectors, 2024](https://arxiv.org/abs/2406.07819)
31. [Gur et al. 2015](https://weizmann.ac.il/molgen/gur/sites/molgen.gur/files/2024-10/Gur%20et%20al%202015B.pdf)
32. [Neon tetra day-night colour, 1983](https://link.springer.com/chapter/10.1007/978-94-009-7296-4_10), [Lythgoe & Shand 1982](https://pmc.ncbi.nlm.nih.gov/articles/PMC1251376)
33. [Swanson et al. 2026, five tetras](https://fishmorph.com/wp-content/uploads/2026/06/swanson-et-al.-2026-jeb.pdf)
34. [Wikipedia, Bolivian ram](https://en.wikipedia.org/wiki/Mikrogeophagus_altispinosus)
35. [Plazi, C. lacrimostigmata](https://tb.plazi.org/GgServer/html/0396A9671055FF8FFF0EDAB70FBC7F3D)
36. [Practical Fishkeeping, cory air gulps](https://www.practicalfishkeeping.co.uk/features/why-do-corydoras-take-gulps-from-the-surface)
37. [Pineda et al. 2020](https://archimer.ifremer.fr/doc/00661/77271/)
38. [Riley et al. 2019, flight](https://www.repository.cam.ac.uk/handle/1810/296538), [coordination](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6774991/)
39. [FishBase, C. aeneus reproduction](https://www.fishbase.se/Reproduction/7777)
40. [Caridean escape limits](https://cob.silverchair.com/jeb/article/143/1/245/5919/Size-Limits-in-Escape-Locomotion-of-Carridean)
41. [Water snail locomotion](https://arxiv.org/abs/0806.3651)
42. [Wikipedia, mimic poison frog](https://en.wikipedia.org/wiki/Mimic_poison_frog)
43. [Springtail jump, 2024](https://pubmed.ncbi.nlm.nih.gov/39211894/)
