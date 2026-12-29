<p align="center">
  <a href="https://laubsauger.github.io/three-scape/">
    <img src="docs/media/hero.jpg" width="100%" alt="A long glass tank in a dark room. An old tree trunk leans from a mossy bank down into the water, among plants and small bright fish.">
  </a>
</p>

<h1 align="center">three-scape</h1>

<p align="center">
  A living fish tank for your browser.<br>
  <a href="https://laubsauger.github.io/three-scape/"><b>Open the tank</b></a>
</p>

<p align="center"><sub>by <a href="https://www.instagram.com/floflup/">floflup</a></sub></p>

A river bank has given way. An old trunk slid into the water and stayed there, and over the years everything grew over it. That is the scene. It stands in a glass tank 2.4 metres long, half land and half water, with 167 animals in it.

Put it on full screen, touch it once for the piano, and leave it running. It follows your clock, so it is morning in there when it is morning where you are.

<p align="center">
  <img src="docs/media/school.webp" width="100%" alt="A school of cardinal tetras swimming under the trunk.">
</p>

## Who lives there

| | |
|---|---|
| **In open water** | 60 cardinal tetras and 24 rummynose tetras, in schools that split up and find each other again |
| **Just below the surface** | 7 marbled hatchetfish, waiting for insects |
| **Around the cave** | A pair of cockatoo dwarf cichlids |
| **On the sand** | 8 Sterba's corydoras, digging |
| **On leaves, wood and glass** | 52 shrimp, 6 otocinclus and 6 snails, grazing on algae |
| **On land** | 2 poison frogs, and now and then a glasswing butterfly |

Nobody follows a fixed path. Each animal gets hungry, tired, curious or scared, and decides what to do about it. The corydoras really move the sand, so a place they like becomes a hollow.

<table>
  <tr>
    <td width="50%"><img src="docs/media/cory.jpg" alt="A corydoras on the sand."></td>
    <td width="50%"><img src="docs/media/shrimp.jpg" alt="A shrimp among the plants."></td>
  </tr>
</table>

## A day in the tank

<table>
  <tr>
    <td width="33%"><img src="docs/media/day.jpg" alt="The tank at one in the afternoon."></td>
    <td width="33%"><img src="docs/media/evening.jpg" alt="The tank in warm evening light."></td>
    <td width="33%"><img src="docs/media/night.jpg" alt="The tank at night, in faint moonlight."></td>
  </tr>
  <tr>
    <td align="center"><sub>13:00</sub></td>
    <td align="center"><sub>18:30</sub></td>
    <td align="center"><sub>23:00</sub></td>
  </tr>
</table>

The lamps warm up in the evening, and at night there is only a little moonlight. If you don't want to wait, drag the time yourself or let a whole day pass in 24 minutes.

## Things to try

Drag to look around, scroll or pinch to come closer, and double tap to go back. Tap the glass and the fish will notice.

| Key | |
|---|---|
| `F` | Feed them |
| `1` to `7` | Go to a viewpoint: whole tank, waterline, under water, half and half, above, close, from the side |
| `W` `A` `S` `D` `Q` `E` | Fly |
| `Space` | Let the camera drift by itself |
| `G` | Window: your screen becomes the front glass |
| `N` | Show names. Click one to follow that animal |
| `M` | Music |
| `Enter` | Full screen |
| `H` | Hide everything but the tank. `Esc` brings it back |
| `O` | Time, light, sound and picture quality |

It needs a browser with WebGPU, such as a current Chrome, Edge or Safari, and a decent graphics chip. The first visit takes a while to load.

## How it works

It is built with [three.js](https://threejs.org/) and WebGPU. The stones, wood, plants, animals and their textures are all made by code when the page loads. There are no downloaded models or textures.

- **Looking through water.** Light bends where it enters the tank, so things look closer and corners don't line up. The tank is drawn once for every way light can reach your eye, through the front, the side or the surface, and the bending is worked out for each point. Go under water and look up to see the whole room squeezed into a circle. [`optics.js`](src/core/optics.js)
- **The surface.** It is a small wave simulation. The light ripples on the sand come from those same waves, so a ring on the surface also crosses the ground. [`water.js`](src/core/water.js)
- **The animals.** Each one weighs its needs about once a second. Schools only share a rough idea of where to go, and every fish reacts to its real neighbours. [`src/life`](src/life)
- **The ground.** Sand, gravel and soil can be dug and pushed, and they slide when a slope gets too steep. [`sand.js`](src/scene/sand.js)
- **The layout.** The composition follows the ideas of Takashi Amano, who made planted aquariums an art, without copying one of his tanks. The notes on plants, animals and stone are in [`docs/research`](docs/research).

## Run it yourself

```bash
git clone https://github.com/laubsauger/three-scape.git
cd three-scape
npm install
npm run dev
```

Then open <http://localhost:5199>. `npm run build` puts a static site into `dist`.

## Credits

Made by [floflup](https://www.instagram.com/floflup/).

The piano is [Preludes](https://chriszabriskie.bandcamp.com/album/preludes) by Chris Zabriskie, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), levelled and compressed for streaming.

The lapping water, off until you turn it on, is [Shoreline, Schull, Co. Cork, Ireland - Lapping Waves and Boats](https://archive.org/details/aporee_48964_55753) by Benjamin Burns, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), cut, softened and compressed. Details are in [CREDITS.md](CREDITS.md).

The code is under the [MIT licence](LICENSE).
