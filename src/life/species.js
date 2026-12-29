// Fish as data: body stations and fins from docs/research/critters.md. Lengths are fractions of the standard length;
// s runs from 0 at the snout to 1 at the tail base, y is height above that line.
export const S = [0, 0.05, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.72, 0.85, 1.0];
const st = (t) => t.trim().split(/\s+/).map(Number);

// Fins. Median: s0..s1 base, h height at front and h1 at the rear, ang ray angle at front and rear (degrees from tailward).
export const FISH = {
  cardinal: {
    label: 'Cardinal tetra', count: 60, len: 0.33, rings: 34, seg: 22, cols: 1,
    U: st('.008 .045 .078 .105 .128 .135 .128 .108 .078 .050 .045'), D: st('.008 .040 .075 .105 .130 .138 .132 .110 .072 .048 .045'), W: st('.008 .030 .050 .060 .064 .062 .056 .047 .033 .020 .010'),
    exp: 2.2, snout: 0.012, mouth: 0.045, gill: 0.245, eye: [0.085, 0.015, 0.087],
    dorsal: { s0: 0.48, s1: 0.6, h: 0.2, h1: 0.1, a0: 62, a1: 32, rays: 11, seg: 5 },
    anal: { s0: 0.62, s1: 0.84, h: 0.13, h1: 0.055, a0: 62, a1: 28, rays: 19, seg: 3 },
    caudal: { len: 0.27, fork: 0.56, spread: 33, rays: 19, seg: 7 },
    pectoral: { s: 0.25, y: -0.045, len: 0.15, w: 34, rays: 10, seg: 4, droop: 0.25 }, pelvic: { s: 0.47, len: 0.13, w: 26, rays: 7, seg: 3 },
    adipose: { s: 0.86, len: 0.045 },
  },
  rummynose: {
    label: 'Rummynose tetra', count: 24, len: 0.42, rings: 36, seg: 24, cols: 1,
    U: st('.008 .042 .074 .100 .122 .130 .124 .106 .078 .052 .047'), D: st('.008 .040 .072 .098 .120 .126 .120 .100 .068 .046 .045'), W: st('.008 .032 .052 .060 .062 .060 .055 .046 .032 .020 .010'),
    exp: 2.2, snout: 0.006, mouth: 0.05, gill: 0.245, eye: [0.085, 0.015, 0.083],
    dorsal: { s0: 0.49, s1: 0.6, h: 0.2, h1: 0.1, a0: 60, a1: 32, rays: 11, seg: 5 },
    anal: { s0: 0.63, s1: 0.82, h: 0.13, h1: 0.055, a0: 60, a1: 28, rays: 18, seg: 3 },
    caudal: { len: 0.28, fork: 0.56, spread: 34, rays: 19, seg: 8 },
    pectoral: { s: 0.25, y: -0.045, len: 0.15, w: 34, rays: 10, seg: 4, droop: 0.25 }, pelvic: { s: 0.48, len: 0.13, w: 26, rays: 7, seg: 3 },
    adipose: { s: 0.86, len: 0.045 },
  },
  ram: {
    label: 'Bolivian ram', count: 2, len: 0.7, rings: 72, seg: 48, cols: 2,
    U: st('.012 .088 .165 .215 .242 .243 .225 .188 .132 .084 .076'), D: st('.012 .066 .112 .146 .176 .185 .175 .145 .100 .074 .072'), W: st('.012 .042 .060 .069 .075 .073 .064 .050 .032 .018 .010'),
    exp: 2.05, snout: -0.02, mouth: 0.045, gill: 0.3, eye: [0.135, 0.07, 0.078],
    dorsal: { s0: 0.3, s1: 0.86, h: 0.17, h1: 0.2, a0: 78, a1: 24, rays: 25, seg: 7, spines: 15, crest: 0.1 },
    anal: { s0: 0.62, s1: 0.84, h: 0.12, h1: 0.2, a0: 62, a1: 18, rays: 11, seg: 6 },
    caudal: { len: 0.3, fork: -0.1, spread: 25, rays: 18, seg: 9 },
    pectoral: { s: 0.33, y: -0.03, len: 0.21, w: 46, rays: 12, seg: 6, droop: 0.1 }, pelvic: { s: 0.36, len: 0.27, w: 20, rays: 6, seg: 6, point: 1 },
  },
  cory: {
    label: "Sterba's corydoras", count: 8, len: 0.6, rings: 64, seg: 44, cols: 2,
    U: st('.020 .110 .180 .235 .260 .245 .210 .175 .135 .095 .085'), D: st('.020 .060 .085 .095 .100 .100 .095 .085 .070 .060 .065'), W: st('.020 .100 .135 .150 .150 .135 .115 .090 .060 .032 .016'),
    exp: 2.7, snout: -0.05, mouth: 0.035, gill: 0.26, eye: [0.15, 0.125, 0.07], barbels: true,
    dorsal: { s0: 0.38, s1: 0.54, h: 0.25, h1: 0.12, a0: 68, a1: 35, rays: 8, seg: 6, spines: 1 },
    anal: { s0: 0.74, s1: 0.8, h: 0.14, h1: 0.08, a0: 55, a1: 30, rays: 7, seg: 4 },
    caudal: { len: 0.29, fork: 0.42, spread: 30, rays: 14, seg: 8 },
    pectoral: { s: 0.24, y: -0.075, len: 0.22, w: 34, rays: 9, seg: 5, droop: 0.22, spines: 1 }, pelvic: { s: 0.46, len: 0.14, w: 36, rays: 6, seg: 4 },
    adipose: { s: 0.82, len: 0.05 },
  },
  oto: {
    label: 'Otocinclus', count: 6, len: 0.36, rings: 44, seg: 30, cols: 1,
    U: st('.012 .045 .075 .095 .105 .100 .085 .070 .055 .045 .042'), D: st('.010 .030 .045 .055 .060 .060 .055 .048 .042 .038 .038'), W: st('.030 .075 .100 .110 .105 .092 .075 .058 .042 .028 .014'),
    exp: 2.3, snout: -0.025, mouth: 0.02, gill: 0.23, eye: [0.13, 0.05, 0.06],
    dorsal: { s0: 0.4, s1: 0.5, h: 0.2, h1: 0.1, a0: 66, a1: 38, rays: 8, seg: 5, spines: 1 },
    anal: { s0: 0.62, s1: 0.67, h: 0.14, h1: 0.09, a0: 45, a1: 30, rays: 6, seg: 4 },
    caudal: { len: 0.25, fork: 0.2, spread: 24, rays: 16, seg: 6 },
    pectoral: { s: 0.24, y: -0.04, len: 0.2, w: 32, rays: 7, seg: 5, droop: 0.12, spines: 1 }, pelvic: { s: 0.38, len: 0.14, w: 34, rays: 6, seg: 4 },
  },
  hatchet: {
    label: 'Marbled hatchetfish', count: 7, len: 0.34, rings: 44, seg: 32, cols: 1,
    U: st('.010 .030 .040 .045 .050 .055 .060 .060 .050 .040 .035'), D: st('.015 .080 .200 .320 .420 .450 .390 .280 .130 .050 .040'), W: st('.012 .035 .050 .055 .050 .042 .036 .030 .024 .016 .010'),
    exp: 2.2, keel: true, snout: 0.02, mouth: 0.04, gill: 0.235, eye: [0.09, -0.005, 0.1],
    dorsal: { s0: 0.66, s1: 0.76, h: 0.13, h1: 0.07, a0: 52, a1: 28, rays: 10, seg: 4 },
    anal: { s0: 0.56, s1: 0.92, h: 0.12, h1: 0.045, a0: 50, a1: 25, rays: 30, seg: 3 },
    caudal: { len: 0.25, fork: 0.5, spread: 30, rays: 19, seg: 6 },
    pectoral: { s: 0.27, y: -0.03, len: 0.42, w: 26, rays: 11, seg: 7, droop: -0.35 }, pelvic: { s: 0.55, len: 0.05, w: 26, rays: 5, seg: 2 },
  },
};
