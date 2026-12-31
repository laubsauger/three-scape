// Stone, wood and ground. Everything here is generated from the layout.
import { buildSubstrate } from './substrate.js';
import { buildRocks } from './rocks.js';
import { buildWood } from './wood.js';
import { natural } from './meshkit.js';

export function buildHardscape(world) {
  world.natural = natural;
  for (const [name, f] of [['substrate', buildSubstrate], ['rocks', buildRocks], ['wood', buildWood]]) {
    const t = performance.now(); f(world); console.log(`  ${name}: ${(performance.now() - t).toFixed(0)} ms`); world.warm();
  }
}
