# three-scape

A living planted aquarium and river bank, simulated in the browser with WebGPU and three.js.

- Everything is procedural: stone, wood, plants, animals, water, light and sound. No textures or models are downloaded.
- The tank is drawn once per path that light can take to the eye, so refraction, total internal reflection and Snell's window are real geometry rather than screen effects.
- The water surface is a simulation, and the caustics on the sand come from it.
- Fish, shrimp, snails and frogs follow their own needs: schooling, feeding, resting, fleeing.
- The hour follows your clock and can be changed by hand.

Needs a browser with WebGPU, such as current Chrome, Edge or Safari, and a decent GPU.

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist`. Every push to `main` deploys it to GitHub Pages.
