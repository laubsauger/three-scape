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
  - 31 December: leaves used to tremble and jump around every fish, even one that only passed. They now yield slowly, by no more than the animal is wide, and come back without swinging; a tetra or shrimp hardly moves them. Numbers in `GIVE` (`src/core/touch.js`), checked by `scripts/touchtest.mjs`; to be looked at on the live page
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
- [x] Faster loading, 31 December (built and served on the Mac, busy, first visit without any shaders kept by the system): the first tank is ready after 22 s instead of 29 s, Low Tide after 13 s instead of 30 s; second visit 13 s instead of 15 s and 11 s instead of 25 s
  - `src/core/near.js`: only shapes that can be nearest are asked for their distance; `src/core/warm.js`: after each part of the tank is built, tiny stand-ins with the same materials are drawn once, so that their pipelines are compiled while building goes on; the lamps' shadows are written into each shader once instead of twice
  - tried and left out: giving the mirrors the same three pictures as the main view, so that both share pipelines. Saves about 3 s more on a first visit, costs 1 to 3 frames per second inside the first tank
  - what is left: about 120 s of compile work for the first tank, spread over the cores. Fewer different materials would help most
