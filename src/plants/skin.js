// What a leaf looks like from a hand's breadth away, for all plants above and below the water. Baked once at load.
import { Fn, Loop, float, floor, fract, int, mix, smoothstep, uv, vec2, vec4 } from 'three/tsl';
import { bake } from '../core/bake.js';
import { hash1, hash2 } from '../core/noise.js';

/** Tiling texture: r cells domed between the finest veins, g the net of small veins, b mottling, a patches of wet. The mipmaps take each of them away in time. */
export let skin = null;
export const prepareSkin = (renderer) => { skin ??= bake(renderer, 1024, Fn(() => {
  const cells = (per, seed, id) => {
    const p = uv().mul(per), i = floor(p).toVar(), f = fract(p).toVar(), best = vec2(9, 9).toVar();
    Loop({ start: int(-1), end: int(1), condition: '<=', name: `y${id}` }, ({ [`y${id}`]: y }) => {
      Loop({ start: int(-1), end: int(1), condition: '<=', name: `x${id}` }, ({ [`x${id}`]: x }) => {
        const o = vec2(float(x), float(y)), d = o.add(hash2(i.add(o).add(per).mod(per).add(seed)).mul(0.8).add(0.1)).sub(f).length().toVar();
        best.assign(d.lessThan(best.x).select(vec2(d, best.x), vec2(best.x, best.y.min(d))));
      });
    });
    return best.y.sub(best.x);
  };
  const noise = (per, seed) => {
    const p = uv().mul(per), i = floor(p), f = fract(p), s = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y) => hash1(i.add(vec2(x, y)).mod(per).add(seed));
    return mix(mix(h(0, 0), h(1, 0), s.x), mix(h(0, 1), h(1, 1), s.x), s.y);
  };
  return vec4(smoothstep(0, 0.45, cells(24, 2.3, 'a')), smoothstep(0.1, 0.02, cells(7, 5.7, 'b')), noise(4, 1.3).mul(0.5).add(noise(9, 4.1).mul(0.32)).add(noise(21, 7.7).mul(0.18)), noise(3, 11.9).mul(0.6).add(noise(8, 17.3).mul(0.4)));
})(), { name: 'leaf skin' }); };
