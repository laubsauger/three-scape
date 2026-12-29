// Flat-interface refraction done per vertex. Contents are rendered once for every optical path that reaches the
// camera (through the front pane, through a side pane, down through the surface, or directly) and once more per
// mirroring wall for total internal reflection. Each vertex is moved to the place where the refracted ray makes it
// appear, so depth compression, shifted corners and Snell's window come out right instead of being faked on screen.
import { Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, vec3, vec4, float, uniform, positionWorld, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, varying,
  Loop, Break, If, renderGroup, bool, select, normalize, length, dot, max, min, abs, step,
} from 'three/tsl';
import { HALF, WATER_Y, IOR } from '../config.js';
import { U } from './env.js';

const g = (v) => uniform(v).setGroup(renderGroup);
export const path = {
  mode: g(0), // 0 direct, 1 refracted through `plane`
  plane: g(new Vector4(0, 0, 1, HALF.z)), // xyz normal towards the camera side, w offset
  nCam: g(1),
  nObj: g(IOR),
  mirrorOn: g(0),
  mirror: g(new Vector4(0, 1, 0, WATER_Y)),
  wet: g(1), // 1 draws the part below the waterline, 0 the part above it
  camWet: g(0),
  air: g(1), // 1 when the path leaves the lens in air, 0 when it leaves it in water
  split: g(0), // 1 while the lens itself straddles the waterline
};

export const mirrorPoint = Fn(([p]) => p.sub(path.mirror.xyz.mul(dot(p, path.mirror.xyz).sub(path.mirror.w).mul(2).mul(path.mirrorOn))));

// Returns the interface point X in xyz (the camera itself when the path is direct).
export const interfacePoint = Fn(([P, C]) => {
  const n = path.plane.xyz;
  const hC = max(dot(C, n).sub(path.plane.w), 1e-4).toVar();
  const hP = max(path.plane.w.sub(dot(P, n)), 1e-4).toVar();
  const rel = P.sub(C).toVar();
  const lat = rel.sub(n.mul(dot(rel, n))).toVar();
  const D = max(length(lat), 1e-5).toVar();
  const x = D.mul(path.nObj).mul(hC).div(path.nCam.mul(hP).add(path.nObj.mul(hC))).toVar();
  Loop(5, () => {
    const a = x.mul(x).add(hC.mul(hC)).sqrt();
    const r = D.sub(x);
    const b = r.mul(r).add(hP.mul(hP)).sqrt();
    const f = path.nCam.mul(x).div(a).sub(path.nObj.mul(r).div(b));
    const df = path.nCam.mul(hC).mul(hC).div(a.mul(a).mul(a)).add(path.nObj.mul(hP).mul(hP).div(b.mul(b).mul(b)));
    const go = f.div(max(df, 1e-6)).toVar();
    x.assign(x.sub(go).clamp(0, D));
    If(abs(go).lessThan(a.mul(3e-4)), () => { Break(); }); // the next step would move nothing by more than a hundredth of a pixel
  });
  return C.add(lat.div(D).mul(x)).sub(n.mul(hC));
});

// xyz apparent position, w path length on the object side of the interface.
export const apparent = Fn(([Pin, C]) => {
  const P = mirrorPoint(Pin).toVar();
  const out = vec4(P, length(P.sub(C))).toVar();
  If(path.mode.greaterThan(0.5).and(dot(P, path.plane.xyz).lessThan(path.plane.w)), () => {
    const X = interfacePoint(P, C).toVar();
    const a = X.sub(C).toVar();
    const l = max(length(a), 1e-5).toVar();
    const s = length(P.sub(X)).toVar();
    out.assign(vec4(C.add(a.div(l).mul(l.add(s))), s));
  });
  return out;
}).setLayout({ name: 'apparent', type: 'vec4', inputs: [{ name: 'Pin', type: 'vec3' }, { name: 'C', type: 'vec3' }] });

export const vApparent = varying(apparent(positionWorld, cameraPosition), 'vApparent');
export const refractedClip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(vApparent.xyz, 1));

const vNow = varying(U.viewProj.mul(vec4(vApparent.xyz, 1)), 'vClipNow');
const vPrev = varying(U.prevViewProj.mul(vec4(apparent(positionWorld, U.prevCamera).xyz, 1)), 'vClipPrev');
export const velocityNode = vNow.xy.div(vNow.w).sub(vPrev.xy.div(vPrev.w));
/** Velocity for things that move on their own: pass the world position they had last frame. */
export const velocityFrom = (prevWorld) => {
  const p = varying(U.prevViewProj.mul(vec4(apparent(prevWorld, U.prevCamera).xyz, 1)));
  return vNow.xy.div(vNow.w).sub(p.xy.div(p.w));
};

const boxMin = vec3(-HALF.x, 0, -HALF.z);
const boxMax = vec3(HALF.x, WATER_Y, HALF.z);

// Where a ray enters the water block: xyz per-axis entry distances, w exit distance.
export const waterEntry = Fn(([C, dir]) => {
  const inv = vec3(1).div(select(abs(dir).lessThan(1e-6), vec3(1e-6), dir));
  const a = boxMin.sub(C).mul(inv);
  const b = boxMax.sub(C).mul(inv);
  const t0 = min(a, b);
  const t1 = max(a, b);
  return vec4(t0, min(t1.x, min(t1.y, t1.z)));
}).setLayout({ name: 'waterEntry', type: 'vec4', inputs: [{ name: 'C', type: 'vec3' }, { name: 'dir', type: 'vec3' }] });

/** Near the surface the eye sits behind a small glass dome of this radius. A line of sight starts in air or in water by where it leaves
 *  the dome, so the waterline runs over the lens and slides out of the picture before the eye is a dome's radius away from the surface. */
export const PORT = 0.34;
/** The surface where it touches the dome, seen from an eye h above it: flat for an eye right on the line. The drawn surface takes the same shape there (water.js). */
export const portWave = (p, h) => p.x.mul(5).add(p.y.mul(3)).add(U.time.mul(1.9)).sin().mul(0.012).add(p.x.mul(11).sub(p.y.mul(7)).add(U.time.mul(2.7)).sin().mul(0.005)).mul(h.abs().mul(10).min(1));
/** Height of a line of sight above the water where it leaves the dome. */
export const portLine = Fn(([C, dir]) => {
  const p = C.add(dir.mul(PORT)).toVar();
  return p.y.sub(WATER_Y).sub(portWave(p.xz, C.y.sub(WATER_Y)));
}).setLayout({ name: 'portLine', type: 'float', inputs: [{ name: 'C', type: 'vec3' }, { name: 'dir', type: 'vec3' }] });

/** From under water: does this line of sight leave through the open surface, not beside it through a pane? */
const throughTop = (C, dir) => { const X = C.add(dir.mul(length(vApparent.xyz.sub(C)).sub(vApparent.w))); return abs(X.x).lessThan(HALF.x).and(abs(X.z).lessThan(HALF.z)); };

// Keeps a fragment only on the pixels whose line of sight really takes the optical path being rendered.
export const pathMask = Fn(() => {
  const keep = bool(true).toVar();
  const y = positionWorld.y;
  const wet = path.wet.greaterThan(0.5);
  keep.assign(wet.and(y.lessThanEqual(WATER_Y + 0.004)).or(wet.not().and(y.greaterThan(WATER_Y - 0.004))));
  const C = cameraPosition;
  const A = vApparent.xyz;
  const dir = normalize(A.sub(C)).toVar();
  const air = path.air.greaterThan(0.5);
  If(path.split.greaterThan(0.5), () => { keep.assign(keep.and(portLine(C, dir).greaterThan(0).equal(air))); });
  If(air, () => {
    const e = waterEntry(C, dir).toVar();
    const tEnter = max(e.x, max(e.y, e.z)).toVar();
    const hits = tEnter.lessThan(e.w).and(tEnter.greaterThan(0));
    If(wet, () => {
      const n = abs(path.plane.xyz);
      const mine = dot(e.xyz, n);
      keep.assign(keep.and(hits).and(mine.greaterThanEqual(tEnter.sub(1e-3))));
    }).Else(() => {
      // Air contents vanish behind the water block: there the surface underside mirrors instead.
      // Mirrored air contents only exist where the line of sight comes down onto the surface.
      const top = hits.and(e.y.greaterThanEqual(tEnter.sub(1e-3))).and(C.y.greaterThan(WATER_Y));
      keep.assign(keep.and(select(path.mirrorOn.greaterThan(0.5), top, hits.and(tEnter.lessThan(length(A.sub(C)))).not())));
    });
  }).ElseIf(wet.not(), () => { keep.assign(keep.and(throughTop(C, dir))); });
  If(path.mirrorOn.greaterThan(0.5).and(wet), () => {
    // The unfolded ray must cross the mirroring wall inside that wall, not beside it.
    const m = path.mirror;
    const P = mirrorPoint(positionWorld).toVar();
    const onPane = C.add(dir.mul(max(length(A.sub(C)).sub(vApparent.w), 0)));
    const X = select(path.mode.greaterThan(0.5), onPane, C).toVar();
    const dX = dot(X, m.xyz).sub(m.w);
    const dP = dot(P, m.xyz).sub(m.w);
    const Q = X.add(P.sub(X).mul(dX.div(dX.sub(dP)))).toVar();
    const free = vec3(1).sub(abs(m.xyz));
    const lo = Q.greaterThanEqual(boxMin.sub(0.02)).or(free.lessThan(0.5)).all();
    const hi = Q.lessThanEqual(boxMax.add(0.02)).or(free.lessThan(0.5)).all();
    keep.assign(keep.and(lo).and(hi));
  });
  return keep;
});

/** For things outside the tank (draw them with `refractedClip`): never through the water block, whose own passes own those pixels, and from under water only through the surface. */
export const outsideMask = Fn(() => {
  const C = cameraPosition, d = vApparent.xyz.sub(C), l = length(d), dir = d.div(l).toVar(), e = waterEntry(C, dir);
  const t = max(e.x, max(e.y, e.z)), air = path.air.greaterThan(0.5);
  const side = path.split.lessThan(0.5).or(portLine(C, dir).greaterThan(0).equal(air));
  return side.and(select(air, t.greaterThan(0).and(t.lessThan(e.w)).and(t.lessThan(l)).not(), positionWorld.y.greaterThan(WATER_Y).and(throughTop(C, dir))));
});

// ---- JS side: which optical paths does this camera need? ----
const FACES = [
  { n: new Vector3(0, 0, 1), d: HALF.z }, { n: new Vector3(0, 0, -1), d: HALF.z },
  { n: new Vector3(1, 0, 0), d: HALF.x }, { n: new Vector3(-1, 0, 0), d: HALF.x },
  { n: new Vector3(0, 1, 0), d: WATER_Y },
];
export const inWater = (c) => Math.abs(c.x) < HALF.x && Math.abs(c.z) < HALF.z && c.y < WATER_Y && c.y > 0;

export function opticalPaths(c) {
  // Close to the surface both worlds are drawn, each with all it can see, and every pixel picks its side of the waterline.
  const split = Math.abs(c.x) < HALF.x && Math.abs(c.z) < HALF.z && Math.abs(c.y - WATER_Y) < 0.36, up = c.y > WATER_Y;
  const list = { main: [], mirror: [], camWet: inWater(c) || split, split };
  const side = (f) => c.dot(f.n) - f.d;
  const v4 = (f) => new Vector4(f.n.x, f.n.y, f.n.z, f.d);
  if (list.camWet) {
    list.main.push({ wet: 1, mode: 0 });
    if (split) list.main.push({ wet: 0, mode: 0 });
    // The surface as seen from the eye's own side: what lies beyond it, and what it mirrors.
    list.main.push(split && up ? { wet: 1, mode: 1, plane: v4(FACES[4]), nCam: 1, nObj: IOR } : { wet: 0, mode: 1, plane: new Vector4(0, -1, 0, -WATER_Y), nCam: IOR, nObj: 1 });
    for (const f of FACES) list.mirror.push({ wet: split && up && f.n.y ? 0 : 1, mode: 0, mirror: v4(f), dist: -side(f) });
  } else {
    const entry = FACES.filter((f) => side(f) >= 0);
    for (const f of entry) list.main.push({ wet: 1, mode: 1, plane: v4(f), nCam: 1, nObj: IOR });
    list.main.push({ wet: 0, mode: 0 });
    // Seen from above, the surface reflects whatever stands over it.
    if (c.y > WATER_Y) list.mirror.push({ wet: 0, mode: 0, mirror: v4(FACES[4]) });
    const vertical = entry.filter((f) => f.n.y === 0).sort((a, b) => side(b) / b.d - side(a) / a.d);
    for (const main of vertical) { // every pane one can look through shows its own reflections, so none pops in when the camera rounds a corner
      for (const f of FACES) {
        if (entry.includes(f) && f.n.y === 0) continue;
        if (Math.abs(f.n.dot(main.n)) > 0.5) continue; // the opposite pane is seen too squarely to mirror
        list.mirror.push({ wet: 1, mode: 1, plane: v4(main), nCam: 1, nObj: IOR, mirror: v4(f) });
      }
    }
  }
  return list;
}

export function setPath(p, camWet, split = false) {
  path.split.value = split ? 1 : 0;
  path.mode.value = p.mode;
  if (p.plane) path.plane.value.copy(p.plane);
  path.nCam.value = p.nCam ?? 1;
  path.nObj.value = p.nObj ?? 1;
  path.mirrorOn.value = p.mirror ? 1 : 0;
  if (p.mirror) path.mirror.value.copy(p.mirror);
  path.wet.value = p.wet;
  path.camWet.value = camWet ? 1 : 0;
  path.air.value = (p.mode ? p.nCam === 1 : !p.wet) ? 1 : 0;
}
