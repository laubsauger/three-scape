// The grain of living things in the far sea: cells packed along fibres. Baked once, so that it stays sharp close up and turns quietly into its mean far away.
import { Fn, vec2, vec4, float, uv, smoothstep, step, abs, fract, fwidth, clamp } from 'three/tsl';
import { bakeSurface, cellular, fb } from '../scene/meshkit.js';

let made = null;
/** a: tone of the cell, grain, hollow, height. b.z: pits. One tile is one unit of whatever the caller lays it along; fibres run along x. */
export const tissue = (renderer) => (made ??= bakeSurface(renderer, 1024, Fn(() => {
  const p = uv(), warp = fb(p.mul(vec2(4, 6)), vec2(4, 6), 4).sub(0.5).toVar(), q = vec2(p.x.add(warp.mul(0.02)), p.y.add(warp.mul(0.05))).toVar();
  const cell = cellular(q.mul(vec2(22, 40)), vec2(22, 40)).toVar(), small = cellular(q.mul(vec2(58, 96)), vec2(58, 96)).toVar(), fib = fb(q.mul(vec2(6, 120)), vec2(6, 120), 4).toVar(), slow = fb(p.mul(vec2(3, 5)), vec2(3, 5), 5, 0.6).toVar();
  const body = smoothstep(0.62, 0.1, cell.x).toVar(), fine = smoothstep(0.6, 0.15, small.x), pit = smoothstep(0.2, 0.1, cell.x).mul(step(0.8, cell.z)).toVar();
  const h = body.mul(0.42).add(fine.mul(0.16)).add(fib.sub(0.5).mul(0.42)).add(slow.sub(0.5).mul(0.25)).add(0.2).sub(pit.mul(0.45));
  return vec4(h.clamp(0, 1), cell.z.mul(0.45).add(slow.mul(0.55)), fib.mul(0.6).add(small.z.mul(0.4)), pit);
})(), { w: 1, h: 1, relief: 0.03, name: 'tissue' }));

/** A fine line at every whole number of x, w wide (half, in x). Where it gets thinner than a pixel it stays a pixel wide and grows fainter instead: no dots, no crawling. */
export const thread = (x, w) => { const f = fwidth(x).max(1e-5).toVar(), W = float(w).toVar(), wide = W.max(f.mul(0.6)).toVar(), d = abs(fract(x.add(0.5)).sub(0.5)); return smoothstep(wide.add(f.mul(0.6)), wide.sub(f.mul(0.6)).max(0), d).mul(clamp(W.div(wide), 0, 1)).mul(smoothstep(1.1, 0.5, f)).add(W.mul(2).min(1).mul(smoothstep(0.5, 1.1, f))); };
