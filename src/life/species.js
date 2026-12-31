// Fish as data: body stations and fins from docs/research/critters.md. Lengths are fractions of the standard length;
// s runs from 0 at the snout to 1 at the tail base, y is height above that line.
export const S = [0, 0.05, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.72, 0.85, 1.0];
const st = (t) => t.trim().split(/\s+/).map(Number);

// coarse: how much further the far versions are cut down, so a finer near mesh costs nothing at a distance.
// Fins. Median: s0..s1 base, h height at front and h1 at the rear, ang ray angle at front and rear (degrees from tailward).
export const FISH = {
  cardinal: {
    label: 'Cardinal tetra', count: 60, len: 0.33, rings: 70, seg: 40, cols: 2, coarse: 0.28,
    U: st('.008 .045 .078 .105 .128 .135 .128 .108 .078 .050 .045'), D: st('.008 .040 .075 .105 .130 .138 .132 .110 .072 .048 .045'), W: st('.008 .030 .050 .060 .064 .062 .056 .047 .033 .020 .010'),
    exp: 2.2, snout: 0.012, mouth: 0.045, gill: 0.245, eye: [0.085, 0.015, 0.087],
    dorsal: { s0: 0.48, s1: 0.6, h: 0.2, h1: 0.1, a0: 62, a1: 32, rays: 11, seg: 5 },
    anal: { s0: 0.62, s1: 0.84, h: 0.13, h1: 0.055, a0: 62, a1: 28, rays: 19, seg: 3 },
    caudal: { len: 0.27, fork: 0.56, spread: 33, rays: 19, seg: 7 },
    pectoral: { s: 0.25, y: -0.045, len: 0.15, w: 34, rays: 10, seg: 4, droop: 0.25 }, pelvic: { s: 0.47, len: 0.13, w: 26, rays: 7, seg: 3 },
    adipose: { s: 0.86, len: 0.045 },
  },
  rummynose: {
    label: 'Rummynose tetra', count: 24, len: 0.42, rings: 70, seg: 40, cols: 2, coarse: 0.32,
    U: st('.008 .042 .074 .100 .122 .130 .124 .106 .078 .052 .047'), D: st('.008 .040 .072 .098 .120 .126 .120 .100 .068 .046 .045'), W: st('.008 .032 .052 .060 .062 .060 .055 .046 .032 .020 .010'),
    exp: 2.2, snout: 0.006, mouth: 0.05, gill: 0.245, eye: [0.085, 0.015, 0.083],
    dorsal: { s0: 0.49, s1: 0.6, h: 0.2, h1: 0.1, a0: 60, a1: 32, rays: 11, seg: 5 },
    anal: { s0: 0.63, s1: 0.82, h: 0.13, h1: 0.055, a0: 60, a1: 28, rays: 18, seg: 3 },
    caudal: { len: 0.28, fork: 0.56, spread: 34, rays: 19, seg: 8 },
    pectoral: { s: 0.25, y: -0.045, len: 0.15, w: 34, rays: 10, seg: 4, droop: 0.25 }, pelvic: { s: 0.48, len: 0.13, w: 26, rays: 7, seg: 3 },
    adipose: { s: 0.86, len: 0.045 },
  },
  ram: { // the pair keeps its old key: cockatoo dwarf cichlids, one mesh for both. `she` holds the short round fins of the female
    label: 'Cockatoo cichlid', count: 2, len: 0.66, rings: 112, seg: 64, cols: 4, coarse: 0.5,
    U: st('.013 .064 .110 .139 .155 .158 .150 .132 .104 .079 .073'), D: st('.015 .060 .098 .124 .141 .146 .140 .122 .094 .073 .071'), W: st('.015 .046 .066 .077 .079 .075 .066 .053 .036 .021 .011'),
    exp: 2.1, snout: -0.004, mouth: 0.066, gill: 0.31, eye: [0.152, 0.047, 0.086],
    dorsal: { s0: 0.28, s1: 0.86, h: 0.1, h1: 0.3, a0: 74, a1: 20, rays: 23, seg: 14, spines: 16, crest: 0.23 },
    anal: { s0: 0.63, s1: 0.85, h: 0.08, h1: 0.27, a0: 60, a1: 14, rays: 10, seg: 10 },
    caudal: { len: 0.26, fork: 0.2, spread: 21, rays: 18, seg: 16, streamer: 0.17, at: 0.74, wide: 0.19 },
    pectoral: { s: 0.34, y: -0.035, len: 0.2, w: 46, rays: 12, seg: 8, droop: 0.1 }, pelvic: { s: 0.37, len: 0.31, w: 20, rays: 6, seg: 10, point: 1 },
    she: { dorsal: 0.085, anal: 0.1, caudal: 0.235, pelvic: 0.15 },
  },
  cory: {
    label: "Sterba's corydoras", count: 8, len: 0.6, rings: 96, seg: 60, cols: 3, coarse: 0.52,
    U: st('.020 .110 .180 .235 .260 .245 .210 .175 .135 .095 .085'), D: st('.020 .060 .085 .095 .100 .100 .095 .085 .070 .060 .065'), W: st('.020 .100 .135 .150 .150 .135 .115 .090 .060 .032 .016'),
    exp: 2.7, snout: -0.05, mouth: 0.035, gill: 0.26, eye: [0.15, 0.125, 0.07],
    barbels: 1, feelers: { r: 0.0062, hang: 1, at: [[0.024, 0.012, 0.03, 0.15, 0.3], [0.036, 0.016, 0.042, 0.115, -0.12]] }, // barbels: how far they sway. at: behind the snout, below it, to the side, length, lean forward
    dorsal: { s0: 0.38, s1: 0.54, h: 0.25, h1: 0.12, a0: 68, a1: 35, rays: 8, seg: 6, spines: 1 },
    anal: { s0: 0.74, s1: 0.8, h: 0.14, h1: 0.08, a0: 55, a1: 30, rays: 7, seg: 4 },
    caudal: { len: 0.29, fork: 0.42, spread: 30, rays: 14, seg: 8 },
    pectoral: { s: 0.24, y: -0.075, len: 0.22, w: 34, rays: 9, seg: 5, droop: 0.22, spines: 1 }, pelvic: { s: 0.46, len: 0.14, w: 36, rays: 6, seg: 4 },
    adipose: { s: 0.82, len: 0.05 },
  },
  oto: { // flat: the belly is a plate that lies on glass and leaves. sucker: the mouth is a disc on the underside, built on its own
    label: 'Otocinclus', count: 6, len: 0.36, rings: 80, seg: 52, cols: 2, coarse: 0.36, flat: 5, sucker: { s: 0.074, len: 0.05, wide: 0.056 },
    U: st('.016 .052 .080 .098 .106 .101 .088 .073 .058 .047 .044'), D: st('.010 .030 .040 .045 .047 .047 .046 .044 .041 .038 .038'), W: st('.036 .078 .100 .110 .106 .092 .075 .058 .042 .028 .014'),
    exp: 2.3, snout: -0.012, mouth: 0.02, gill: 0.23, eye: [0.135, 0.046, 0.054],
    dorsal: { s0: 0.4, s1: 0.5, h: 0.2, h1: 0.1, a0: 66, a1: 38, rays: 8, seg: 8, spines: 1 },
    anal: { s0: 0.62, s1: 0.67, h: 0.14, h1: 0.09, a0: 45, a1: 30, rays: 6, seg: 6 },
    caudal: { len: 0.25, fork: 0.2, spread: 24, rays: 16, seg: 10 },
    pectoral: { s: 0.24, y: -0.036, len: 0.2, w: 34, rays: 7, seg: 8, droop: 0.06, spines: 1 }, pelvic: { s: 0.38, len: 0.14, w: 36, rays: 6, seg: 6 },
  },
  hatchet: {
    label: 'Marbled hatchetfish', count: 7, len: 0.34, rings: 72, seg: 48, cols: 2, coarse: 0.44,
    U: st('.010 .030 .040 .045 .050 .055 .060 .060 .050 .040 .035'), D: st('.015 .080 .200 .320 .420 .450 .390 .280 .130 .050 .040'), W: st('.012 .035 .050 .055 .050 .042 .036 .030 .024 .016 .010'),
    exp: 2.2, keel: true, snout: 0.02, mouth: 0.04, gill: 0.235, eye: [0.092, -0.006, 0.084],
    dorsal: { s0: 0.66, s1: 0.76, h: 0.13, h1: 0.07, a0: 52, a1: 28, rays: 10, seg: 4 },
    anal: { s0: 0.56, s1: 0.92, h: 0.12, h1: 0.045, a0: 50, a1: 25, rays: 30, seg: 3 },
    caudal: { len: 0.25, fork: 0.5, spread: 30, rays: 19, seg: 6 },
    pectoral: { s: 0.27, y: -0.03, len: 0.42, w: 26, rays: 11, seg: 7, droop: -0.35 }, pelvic: { s: 0.55, len: 0.05, w: 26, rays: 5, seg: 2 },
  },
};

/** Has a body but no behaviour yet, so it is not in FISH: life.js starts everyone listed there. To let it live, move the entry over. */
export const WAITING = {
  kuhli: { // waves: body waves between head and tail. Any number turns on the eel spine in fishpose.js, which can also curl up
    label: 'Kuhli loach', count: 5, len: 0.8, rings: 130, seg: 36, cols: 2, coarse: 0.36, waves: 1.6,
    U: st('.013 .027 .037 .044 .049 .051 .051 .050 .048 .044 .038'), D: st('.013 .025 .033 .040 .046 .049 .049 .048 .046 .042 .038'), W: st('.014 .026 .032 .036 .039 .040 .039 .037 .032 .023 .010'),
    exp: 2.1, snout: -0.006, mouth: 0.02, gill: 0.135, eye: [0.058, 0.017, 0.0125],
    barbels: 0.3, feelers: { r: 0.0025, at: [[0.004, 0.0, 0.006, 0.036, 0.9], [0.008, 0.002, 0.012, 0.042, 0.5], [0.02, 0.008, 0.018, 0.045, -0.1], [0.024, 0.016, 0.008, 0.026, -0.3]] },
    dorsal: { s0: 0.67, s1: 0.715, h: 0.058, h1: 0.04, a0: 58, a1: 30, rays: 8, seg: 6 },
    anal: { s0: 0.79, s1: 0.83, h: 0.05, h1: 0.034, a0: 52, a1: 28, rays: 7, seg: 6 },
    caudal: { len: 0.095, fork: 0.04, spread: 15, rays: 14, seg: 8 },
    pectoral: { s: 0.15, y: -0.024, len: 0.066, w: 40, rays: 8, seg: 6, droop: 0.12 }, pelvic: { s: 0.6, len: 0.036, w: 34, rays: 6, seg: 4 },
  },
};

/** The same fish half grown: a big eye in a short head, a small mouth, and fins that have yet to grow. Fewer rings, for it is small. */
export function youngOf(sp) {
  const few = (f, k, k1 = k) => f && { ...f, h: f.h * k, ...(f.h1 && { h1: f.h1 * k1 }), rays: Math.max(6, Math.round(f.rays * 0.7)), seg: Math.min(f.seg, 6) }, [s, y, d] = sp.eye, soft = !!sp.she;
  return { ...sp, eyeAt: undefined, rings: 72, seg: 44, coarse: 0.7, mouth: sp.mouth * 0.88, eye: [s * 0.95, y, d * 1.24], dorsal: { ...few(sp.dorsal, 0.95, soft ? 0.5 : 0.95), ...(sp.dorsal.crest && { crest: 0.05 }) }, anal: few(sp.anal, 0.95, soft ? 0.5 : 0.95),
    caudal: { ...sp.caudal, len: sp.caudal.len * 0.86, rays: 14, seg: 8, ...(sp.caudal.streamer && { streamer: 0.03 }) }, pectoral: { ...sp.pectoral, rays: 9, seg: 5 }, pelvic: { ...sp.pelvic, len: sp.pelvic.len * (soft ? 0.55 : 1), rays: 5, seg: 5 }, ...(soft && { she: { dorsal: 0.085, anal: 0.09, caudal: 0.205, pelvic: 0.13 } }) };
}
