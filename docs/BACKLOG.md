# Backlog

What the owner asked for, in their order of weight. Tick only after it is on the live page and has been looked at there.

## Animals
- [ ] Movement that is alive, not on rails: thrust from tail beats, burst and coast, turns that start at the head and run down the body, small springy pitch and roll, fins that follow late, a rhythm of its own for every animal; the cichlid no longer tips over
- [ ] Shrimp: right anatomy, tail clear of the ground, sizes from young to full grown, out in the open on leaves, moss, wood and sand; walk, graze, swim, squabble
- [ ] Shrimp and snails walk on plants; no animal passes through a plant
- [ ] Fish do not pass through each other: whole-body distance, visible dodge
- [ ] Schools travel the whole tank and keep apart; no corner stays unused for an hour
- [ ] Startles near the ground throw up soil
- [ ] Pair with a clearly different male and female (cockatoo dwarf cichlids), clean mouth, living eyes, a brooding cave they use
- [ ] Finer textures, meshes and anatomy on all fish; otocinclus on the glass; corydoras armour
- [ ] Corydoras travel, swim naturally, dig for real
- [ ] Surface fish less robotic
- [ ] Kuhli loaches that come out at dusk
- [x] Snails stay as they are

## Plants
- [ ] Thin leaves slightly see-through at every level of detail
- [ ] Moss and other plants keep their look when zoomed out; no visible switch
- [ ] Moss and small plants cast shadows on wood and stone
- [ ] Sway by leaf area, shelter behind stone; leaves give way to animals
- [ ] Grass tips without jitter

## Ground
- [ ] Physical ground: dig, push, slide, settle
- [ ] Finer gravel, scaled against the small fish
- [ ] Sandy clearing behind the log on the left, with the cave

- [ ] Every surface has real relief: grains are grains, no flat texture on soil, sand, rock or wood

## Composition
- [ ] Our own scape, true to Amano's principles: one clearly dominant father stone, a mother stone that answers it, smaller accents, grain running one way, focal points near the golden section, open space as the counterweight
- [ ] A feeling of moisture above the water: wet stone and leaves, dew, slow drops
- [ ] Light playing through the plants, above and below the water

## Water and light
- [ ] Very clear water, a trace of fine dust that swirls behind fish
- [ ] Reflection from below: darker, softer, finer ripples; wet edge where wood meets water
- [ ] Few bubbles
- [ ] Light shafts
- [ ] Contact shadows that show at normal distance

## Page
- [ ] Zooming out keeps the direction; free flight
- [ ] First seconds of loading brighter; control hints on every load
- [ ] "Reset to default" as a plain button
- [ ] 60 frames per second and full sharpness on a MacBook; culling keeps up with the added life

- [ ] Sound: the two chosen recordings, streamed when needed, off until turned on, water muffled below the surface; artists named while loading, full credits with links in the menu and in a credits file

## Wishes from the night of 29 December
- [ ] Corydoras graze calmly most of the time, glide and wriggle, each in its own rhythm, close to their group
- [ ] Whole bodies touch: shrimp and snails against fish, tails included; a slow touch makes a shrimp step aside, a fast one makes it dart
- [ ] Food is hunted while it sinks; leftovers are found later
- [ ] The male cichlid holds a territory and defends the cave, shoos corydoras, does not bump into wood; large flowing fins
  - Built on 30 December (`src/life/den.js`, `src/life/bottom.js`), to be looked at on the live page: the cave is measured from the drawn stones, so both can swim in; she cleans the roof, lays, fans and leads the young out, he keeps a post beside the entrance, looks in, goes round his borders, and shows his fins before he chases. A round of brood takes about two hours and goes on by the clock. The young forage by themselves and sometimes stray; she takes strays up in her mouth and sets them down in the cave, from where they swim back. Fifteen stay until they are half grown, in three loose groups with a neighbourhood of their own. He goes to meet whoever comes near, and the schools open round him without a fright. How he sends somebody off is decided from moment to moment by his heat, who it is and how close: broadside, head-on with the gills flared, a rush that stops short, a push with the closed mouth or a nip (`press` in bottom.js). Bodies keep apart with tail and fins, the young included (collide.js, den.js). Each of the young has its own coat: females sandy yellow, males paler, the strongest with a first red (`who` in smallmesh.js). `?tank=bank&brood=ready|spawn|eggs|wrigglers|fry|young` starts at a stage. A tank whose pair should have a cleft names one in its layout: `den: { p: [x, z], yaw }`
- [ ] Snail foot softly lit from behind, with waves of muscle; leaves dip under weight
- [ ] Sand: structure from afar, one material on top and at the glass, warmth on the cut face; dug gravel stays gravelly
- [ ] Caustics soft and fine, never like a low resolution; later one pattern per lamp
- [ ] Moss keeps its structure at a distance; cave entrance open to the eye and dark inside
- [ ] Moonlit night, slow dusk and dawn
- [ ] Light moods: warm evening, daylight, plant LED, moonlight, with a fine slider
- [ ] Gentle introduction to warmth, brightness, camera height and full screen
- [ ] Quality levels that say what they do; phones; a friendly page without WebGPU
- [x] The tank keeps its history between visits, with a reset that asks once
- [x] A link to one view: tank, camera, light, table, lamps and lens blur (`src/ui/share.js`). It never touches the visitor's own settings
- [ ] Several tanks to choose from, the last one opens next time
- [ ] Rings where a hand touches the water
- [ ] A plain page for each tank: idea, animals, plants, light, and pictures that can be made again

## Later
- [ ] Time tracker and optional cleaning: in the browser only, prompts off until wanted, algae film wiped with slow strokes, automatic cleaning as a choice
- [x] Different scapes to switch between, each with its own fish, in warmer and colder moods
- [ ] Re-roll: a new scape grown from a seed, following the same principles
- [ ] Hands in the tank: plant, pull out, trim, move stones and sand
- [ ] Own scape from an empty tank, saved and shared as a link
- [ ] Window mode that follows the head by webcam
- [ ] Faster loading (measured cold on a busy Mac: ready after 24 to 32 s instead of 29 to 37 s). The work is kept in `shots/notes/faster-loading.patch (only on the Mac, not in the repository)`, made on 29 December at 05:50; it no longer applies cleanly to `main.js` and `hardscape.js` and has to be merged by hand:
  - `src/core/warm.js` (new): after each part of the tank is built, tiny stand-ins with the same materials are drawn once, so their pipelines are asked for while building goes on
  - `src/core/pipelines.js`: a `background` switch (off while textures are baked, or a bake misses its pipeline); front and back of the same glassy thing are compiled one after the other
  - `src/scene/hardscape.js` and `src/scene/world.js`: call `world.warm()` after each part; all modules are fetched at once; the light bake starts before the animals. Keep the rethrow for modules that could not be loaded
  - `src/main.js`: the frame, the glass and the picture size are set up before `buildWorld`, rig, UI and first view after it; `pipelines.background = true` at the end. Keep the choice of the quality level, the governor and the page without WebGPU as they are now
  - Before it goes in: at least five cold loads in a row without an error, with animals and random seeds (no `?shot`), since two loads failed when it was first tried. The likely cause, shrimp without a place, has been fixed in `life.js` since, but that was not proven
  - Then still to gain: about 8 s of waiting for pipelines after the build; stones and wood built in a worker; lighter shaders for the mirror picture
