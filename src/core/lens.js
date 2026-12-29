// Thin-lens depth of field, gathered at full resolution. In-focus texels pass through untouched, which the half-resolution
// stock effect cannot do: it softens the whole picture.
import { Fn, vec2, vec4, float, screenUV, Loop, If, uniformArray, mix, smoothstep, abs, clamp, select, min, cos, sin, screenCoordinate, interleavedGradientNoise } from 'three/tsl';
import { Vector2 } from 'three/webgpu';

const TAPS = 60, GOLDEN = 2.39996323;

/**
 * src: texture with linear eye depth in alpha. focus: world units. aperture: blur radius in pixels of a point infinitely far away.
 * maxRadius: pixels.
 */
export function lensBlur(src, size, focus, aperture, maxRadius) {
  const disc = uniformArray(Array.from({ length: TAPS }, (_, i) => { const r = Math.sqrt((i + 0.7) / TAPS), a = i * GOLDEN; return new Vector2(r * Math.cos(a), r * Math.sin(a)); }));
  const coc = (z) => min(abs(float(1).sub(focus.div(z))).mul(aperture), maxRadius);
  return Fn(() => {
    const c = src.sample(screenUV).level(0).toVar(), z = c.a.abs().max(0.05).toVar(), own = coc(z).toVar();
    const sum = c.rgb.toVar(), n = float(1).toVar(), px = vec2(1).div(size);
    // A small turn per pixel hides the fixed sample pattern; the film grain covers what is left.
    const a = interleavedGradientNoise(screenCoordinate.xy).mul(6.2832).toVar(), ca = cos(a).toVar(), sa = sin(a).toVar();
    // Search only as far as anything in this picture can spread.
    If(aperture.greaterThan(0.6), () => {
      Loop(TAPS, ({ i }) => {
        const d = disc.element(i).toVar(), o = vec2(d.x.mul(ca).sub(d.y.mul(sa)), d.x.mul(sa).add(d.y.mul(ca))).mul(maxRadius).toVar();
        const s = src.sample(screenUV.add(o.mul(px))).level(0).toVar(), r = o.length();
        // Things behind this point must not bleed over it when it is sharp.
        const b = coc(s.a.abs().max(0.05)).toVar();
        b.assign(select(s.a.abs().greaterThan(z.mul(1.01)), clamp(b, 0, own.mul(1.6)), b));
        const w = smoothstep(r.sub(0.75), r.add(0.75), b).toVar();
        // Bright points keep their shape as soft discs, without fireflies.
        sum.addAssign(mix(sum.div(n), s.rgb.min(24), w)); n.addAssign(1);
      });
    });
    return vec4(sum.div(n), 1);
  })();
}
