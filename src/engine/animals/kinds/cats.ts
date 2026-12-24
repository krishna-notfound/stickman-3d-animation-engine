/** The cat family: house cat, tiger, lion with a mane, lioness. */
import { mergeAnimal, young, type AnimalPart } from '../design.ts';
import { belly, layers, stripes, tip, whole } from './coats.ts';
import { bothSides, legs } from './bits.ts';
import type { Vec3 } from '../../math.ts';

/** Whiskers beside the nose. `at` is their root on the left, `long` their length, in metres. */
export const whiskers = (at: Vec3, long: number, color = '#3a2c2e'): AnimalPart => ({
  on: 'head', color,
  sculpt: (s, i) => bothSides((m) => {
    for (const k of [-1, 0, 1]) s.tube([0, 0.5, 1].map((t): Vec3 => m([at[0] + long * t, at[1] + long * (0.02 - 0.16 * k * 1 + 0.32 * k * t * 0.5 - 0.1 * t * t), at[2] - long * (0.1 + 0.05 * k) * t * 2])), (t) => long * 0.022 * (1 - 0.6 * t), { color: i.color, ink: 0 }, { sides: 5 });
  }),
});
/** Two long teeth that show when the mouth opens. `at` is the root of the left one. */
export const fangs = (at: Vec3, long: number, color = '#fffaf0'): AnimalPart => ({
  on: 'head', color,
  sculpt: (s, i) => bothSides((m) => { s.tube([0, 0.5, 1].map((t): Vec3 => m([at[0], at[1] - long * t, at[2] - long * 0.12 * t * t])), (t) => long * 0.2 * (1 - 0.8 * t), { color: i.color, ink: 0.4 }, { sides: 7 }); }),
});
/** Marks of a tiger or tabby on the brow: short bars that point to the nose. */
const browBars = (color: string) => (place: string, u: number, v: number): string | null => {
  if (place !== 'head') return null;
  const d = Math.abs(v - 0.5);
  if (u < 0.52 && u > 0.1 && Math.abs(d - 0.062) < 0.017) return color;
  if (u < 0.58 && d < 0.018) return color;
  // Bars on the cheeks, pointed toward the eyes.
  return d > 0.17 && d < 0.4 && u < 0.52 && Math.abs(((u * 6.2 + 0.4) % 1) - 0.5) < 0.2 * (1 - Math.abs(d - 0.32) / 0.17) ? color : null;
};

export const CAT = mergeAnimal({
  kind: 'cat', size: 1,
  build: {
    hip: 0.25, withers: 0.235, length: 0.25, track: [0.04, 0.036],
    trunk: [
      [-0.26, 0, 0.022, 0.022, 0.03], [-0.17, 0, 0.055, 0.05, 0.056], [0.08, 0.004, 0.068, 0.056, 0.066], [0.4, 0, 0.069, 0.056, 0.072],
      [0.7, -0.002, 0.068, 0.054, 0.074], [0.95, 0, 0.06, 0.052, 0.068], [1.15, 0, 0.046, 0.046, 0.054], [1.28, 0.002, 0.028, 0.03, 0.034],
    ],
    ...legs({ hip: 0.25, withers: 0.235, foot: 0.032, bendF: 0.02, bendH: 0.08 }),
    foreThick: [0.034, 0.022, 0.018, 0.02], hindThick: [0.05, 0.026, 0.018, 0.02],
    foot: { kind: 'paw', size: 0.023, high: 0.032 },
    neck: { at: [0.035, 0.018], length: 0.095, angle: 0.75, arch: 0.05, rings: [[0, 0, 0.045, 0.045, 0.05], [0.5, 0, 0.04, 0.04, 0.044], [1, 0, 0.038, 0.036, 0.04]] },
    head: {
      length: 0.122, angle: 0.08,
      rings: [[-0.3, 0.006, 0.03, 0.03, 0.03], [-0.16, 0.008, 0.058, 0.05, 0.05], [0.18, 0.01, 0.076, 0.062, 0.062], [0.5, 0.004, 0.07, 0.054, 0.057], [0.7, -0.005, 0.05, 0.036, 0.043], [0.88, -0.013, 0.036, 0.021, 0.029], [0.97, -0.014, 0.02, 0.012, 0.017]],
      jaw: [0.45, 0.9, 0.022],
    },
    ears: { at: [0.06, 0.46], length: 0.062, wide: 0.032, up: 1.3, out: 0.42, shape: 'point' },
    tail: { length: 0.3, angle: -0.75, curl: -0.6, thick: [0.017, 0.016, 0.013] },
    reach: 0.085,
  },
  coat: { color: '#e88f3c', belly: '#fff1dc', muzzle: '#fff1dc', socks: '#fff1dc', paint: layers(browBars('#b85f1f'), belly('#fff1dc', { wide: 0.32 }), stripes('#b85f1f', { count: 7, wide: 0.36, reach: 0.6, rings: 4 })) },
  face: { eye: [0.52, 0.42], eyeSize: 0.0195, tip: 0.0085, noseColor: '#d9707a', brows: false, front: 1 },
  parts: { whiskers: whiskers([0.03, -0.012, 0.106], 0.075) },
});
export const KITTEN = young(CAT, 0.1).extend({ kind: 'kitten' });

export const TIGER = CAT.extend({
  kind: 'tiger',
  build: {
    hip: 0.8, withers: 0.8, length: 0.98, track: [0.13, 0.13],
    trunk: [
      [-0.25, 0, 0.07, 0.07, 0.1], [-0.17, 0, 0.17, 0.16, 0.18], [0.05, 0.01, 0.215, 0.185, 0.21], [0.38, -0.01, 0.225, 0.18, 0.24],
      [0.68, 0, 0.24, 0.19, 0.27], [0.92, 0.01, 0.23, 0.2, 0.26], [1.12, 0, 0.18, 0.17, 0.21], [1.24, 0, 0.11, 0.11, 0.13],
    ],
    ...legs({ hip: 0.8, withers: 0.8, foot: 0.1, bendF: 0.015, bendH: 0.05 }),
    foreThick: [0.125, 0.088, 0.075, 0.08], hindThick: [0.16, 0.088, 0.068, 0.074],
    foot: { kind: 'paw', size: 0.085, high: 0.1 },
    neck: { at: [0.1, 0.05], length: 0.34, angle: 0.42, arch: 0.04, rings: [[0, 0, 0.18, 0.18, 0.2], [0.5, 0, 0.16, 0.155, 0.17], [1, 0, 0.145, 0.135, 0.145]] },
    head: {
      length: 0.45, angle: 0.18,
      rings: [[-0.24, 0.01, 0.08, 0.08, 0.08], [-0.12, 0.02, 0.18, 0.155, 0.155], [0.16, 0.025, 0.238, 0.185, 0.2], [0.44, 0.012, 0.21, 0.155, 0.18], [0.66, -0.008, 0.145, 0.105, 0.135], [0.86, -0.022, 0.118, 0.078, 0.1], [0.97, -0.024, 0.07, 0.046, 0.056]],
      jaw: [0.4, 0.92, 0.07],
    },
    ears: { at: [0.02, 0.5], length: 0.115, wide: 0.075, up: 1.15, out: 0.6, shape: 'round' },
    tail: { length: 0.98, angle: 0.75, curl: -0.75, thick: [0.048, 0.042, 0.038] },
    reach: 0.3,
  },
  coat: { color: '#f08a2c', belly: '#fff3e0', muzzle: '#fff3e0', socks: null, ears: '#2b1f22', paint: layers(tip('#2b1f22', 'tail', 0.92), browBars('#2b1f22'), stripes('#2b1f22', { count: 10, wide: 0.42, reach: 0.86, rings: 6 }), belly('#fff3e0', { wide: 0.32 })) },
  face: { eye: [0.47, 0.42], eyeSize: 0.05, tip: 0.04 },
  parts: { whiskers: whiskers([0.1, -0.03, 0.38], 0.17), fangs: fangs([0.052, -0.085, 0.385], 0.05) },
});

export const LIONESS = TIGER.extend({
  kind: 'lioness', size: 1.03,
  build: { tail: { length: 0.92, thick: [0.038, 0.026, 0.02], tuft: [0.16, 0.055] } },
  coat: { color: '#dba75a', belly: '#f7e6c4', muzzle: '#f7e6c4', ears: '#c08d45', tail: '#5b3a22', paint: layers(whole('#dba75a', ['tail']), belly('#f7e6c4', { wide: 0.28 })) },
});
export const LION = LIONESS.extend({
  kind: 'lion', size: 1.1,
  build: { neck: { angle: 0.5 } },
  coat: { mane: '#8a4f24', paint: layers(whole('#dba75a', ['tail']), (place, u) => (place === 'neck' || (place === 'head' && u < 0.16) ? '#7a4520' : null), belly('#f7e6c4', { wide: 0.28 })) },
  mane: { high: [0.24, 0.2], kind: 'ring' },
  face: { brows: true },
});
