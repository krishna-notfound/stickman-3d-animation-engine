/** Bear, monkey, rabbit and mouse. */
import { mergeAnimal, young } from '../design.ts';
import { belly, layers } from './coats.ts';
import { legs } from './bits.ts';
import { CAT, TIGER, whiskers } from './cats.ts';

export const BEAR = TIGER.extend({
  kind: 'bear', size: 1.12,
  build: {
    hip: 0.76, withers: 0.78, length: 0.86, track: [0.16, 0.16],
    trunk: [
      [-0.29, 0.02, 0.1, 0.1, 0.14], [-0.2, 0.02, 0.24, 0.24, 0.24], [0.05, 0.03, 0.3, 0.27, 0.28], [0.38, 0.01, 0.32, 0.27, 0.32],
      [0.68, 0.02, 0.32, 0.29, 0.33], [0.93, 0.04, 0.28, 0.29, 0.29], [1.12, 0.02, 0.21, 0.22, 0.23], [1.25, 0.01, 0.13, 0.14, 0.15],
    ],
    foreThick: [0.16, 0.115, 0.098, 0.1], hindThick: [0.2, 0.12, 0.1, 0.102],
    foot: { kind: 'paw', size: 0.105, high: 0.1, color: '#4b3024' },
    neck: { angle: 0.25, length: 0.32, rings: [[0, 0.02, 0.23, 0.23, 0.24], [0.5, 0.01, 0.205, 0.2, 0.205], [1, 0, 0.18, 0.165, 0.17]] },
    head: { length: 0.45, rings: [[-0.24, 0.01, 0.1, 0.1, 0.1], [-0.12, 0.02, 0.18, 0.16, 0.16], [0.16, 0.025, 0.215, 0.175, 0.18], [0.42, 0.005, 0.17, 0.13, 0.15], [0.6, -0.018, 0.1, 0.075, 0.095], [0.88, -0.022, 0.082, 0.062, 0.075], [1, -0.022, 0.05, 0.04, 0.045]] },
    ears: { at: [0.02, 0.5], length: 0.115, wide: 0.075, up: 1.1, out: 0.7, shape: 'round' },
    tail: { length: 0.09, angle: 0.6, curl: 0, thick: [0.05, 0.05, 0.035] },
  },
  coat: { color: '#7d4f35', belly: null, muzzle: '#d9ab7c', ears: '#6a412b', paint: null },
  face: { eye: [0.42, 0.45], eyeSize: 0.04, tip: 0.044, noseColor: '#241a1d', brows: true },
  parts: { whiskers: null },
});
export const BLACK_BEAR = BEAR.extend({ kind: 'sloth bear', size: 0.95, coat: { color: '#3a3336', ears: '#2c2629', muzzle: '#cdb291', paint: (place, u, v) => (place === 'neck' && Math.min(v, 1 - v) < 0.2 && Math.abs(u - 0.15 - Math.min(v, 1 - v) * 1.6) < 0.09 ? '#f0dfc0' : null) }, build: { foot: { color: '#2c2629' } } });

export const MONKEY = mergeAnimal({
  kind: 'monkey', size: 1,
  build: {
    hip: 0.42, withers: 0.43, length: 0.32, track: [0.06, 0.06],
    trunk: [
      [-0.3, 0, 0.035, 0.035, 0.045], [-0.2, 0, 0.075, 0.072, 0.075], [0.08, 0.005, 0.088, 0.08, 0.09], [0.42, 0, 0.092, 0.08, 0.1],
      [0.75, 0, 0.1, 0.085, 0.11], [1, 0.002, 0.092, 0.082, 0.1], [1.18, 0.002, 0.065, 0.065, 0.075], [1.3, 0.002, 0.04, 0.042, 0.046],
    ],
    ...legs({ hip: 0.42, withers: 0.43, foot: 0.04, bendF: 0.03, bendH: 0.06 }),
    foreThick: [0.044, 0.03, 0.025, 0.026], hindThick: [0.06, 0.034, 0.026, 0.028],
    foot: { kind: 'paw', size: 0.036, high: 0.04, color: '#e7b594' },
    neck: { at: [0.035, 0.03], length: 0.09, angle: 0.75, arch: 0, rings: [[0, 0, 0.06, 0.06, 0.062], [0.5, 0, 0.052, 0.052, 0.054], [1, 0, 0.05, 0.048, 0.05]] },
    head: {
      length: 0.17, angle: 0.05,
      rings: [[-0.34, 0.012, 0.045, 0.045, 0.042], [-0.18, 0.018, 0.086, 0.082, 0.07], [0.2, 0.02, 0.1, 0.092, 0.08], [0.55, 0.005, 0.082, 0.068, 0.07], [0.74, -0.012, 0.06, 0.042, 0.052], [0.94, -0.018, 0.047, 0.03, 0.04], [1, -0.018, 0.028, 0.018, 0.024]],
      jaw: [0.48, 0.93, 0.03],
    },
    ears: { at: [0.16, 0.88], length: 0.062, wide: 0.04, up: 0.2, out: 1.25, shape: 'round' },
    tail: { length: 0.55, angle: -0.6, curl: -1.6, thick: [0.02, 0.016, 0.012] },
    reach: 0.14,
  },
  coat: {
    color: '#9a6b45', muzzle: '#f0c3a0', ears: '#f0c3a0',
    paint: layers(belly('#e0b88f', { wide: 0.34 }), (place, u, v) => {
      if (place !== 'head') return null;
      const d = Math.abs(v - 0.5);
      // A heart-shaped face: two round fields over the eyes that meet above the nose.
      return u > 0.5 && (Math.hypot((u - 0.62) * 1.3, d - 0.13) < 0.16 || u > 0.68) ? '#f0c3a0' : null;
    }),
  },
  face: { eye: [0.6, 0.5], eyeSize: 0.0215, nose: [0.9, 0.006], noseColor: '#7b4a38', brows: true, front: 1.2 },
});
export const LANGUR = MONKEY.extend({
  kind: 'langur', size: 1.2,
  build: { tail: { length: 0.8, angle: -0.9, curl: 1.9, thick: [0.02, 0.016, 0.018] } },
  coat: { color: '#c9c2ba', muzzle: '#2b2528', ears: '#2b2528', paint: layers(belly('#efe9df', { wide: 0.32 }), (place, u, v) => (place === 'head' && u > 0.52 - 0.1 * Math.cos((v - 0.5) * 9) * 0.5 ? '#2b2528' : null)) },
  face: { eyeColor: '#0f0b0d', brows: false }, 
});

export const RABBIT = CAT.extend({
  kind: 'rabbit', size: 1,
  build: {
    hip: 0.13, withers: 0.115, length: 0.16, track: [0.042, 0.03], reach: 0.06,
    trunk: [
      [-0.42, 0.01, 0.028, 0.03, 0.035], [-0.28, 0.018, 0.066, 0.062, 0.06], [0.1, 0.024, 0.082, 0.072, 0.07], [0.5, 0.012, 0.075, 0.062, 0.066],
      [0.9, 0.004, 0.058, 0.05, 0.056], [1.15, 0.004, 0.042, 0.042, 0.046], [1.3, 0.004, 0.026, 0.028, 0.03],
    ],
    ...legs({ hip: 0.13, withers: 0.115, foot: 0.022, bendF: 0.05, bendH: 0.16 }),
    foreThick: [0.024, 0.017, 0.014, 0.015], hindThick: [0.05, 0.024, 0.016, 0.017],
    foot: { kind: 'paw', size: 0.02, high: 0.022 },
    neck: { at: [0.02, 0.022], length: 0.055, angle: 0.95, arch: 0, rings: [[0, 0, 0.04, 0.04, 0.045], [0.5, 0, 0.037, 0.037, 0.04], [1, 0, 0.036, 0.035, 0.037]] },
    head: { length: 0.115, angle: 0.22, rings: [[-0.28, 0.005, 0.025, 0.026, 0.025], [-0.14, 0.008, 0.045, 0.043, 0.042], [0.2, 0.01, 0.056, 0.05, 0.05], [0.52, 0.003, 0.05, 0.041, 0.045], [0.76, -0.004, 0.035, 0.028, 0.034], [0.94, -0.006, 0.026, 0.02, 0.024], [1.01, -0.006, 0.014, 0.011, 0.013]] },
    ears: { at: [-0.04, 0.3], length: 0.145, wide: 0.026, up: 1.4, out: 0.28, shape: 'leaf' },
    tail: { length: 0.022, angle: -0.5, curl: 0, thick: [0.02, 0.026, 0.022] },
  },
  coat: { color: '#efe7dc', belly: '#ffffff', muzzle: '#ffffff', ears: '#e4d8c8', tail: '#ffffff', socks: null, paint: null },
  face: { eye: [0.42, 0.25], eyeSize: 0.0165, tip: 0.0075, noseColor: '#e38a93', front: 0.35 },
  parts: { whiskers: whiskers([0.024, -0.008, 0.102], 0.055) },
});

export const MOUSE = RABBIT.extend({
  kind: 'mouse', size: 0.52,
  build: {
    ears: { at: [0.0, 0.5], length: 0.075, wide: 0.046, up: 1.0, out: 0.75, shape: 'round' },
    tail: { length: 0.3, angle: 0.25, curl: -0.5, thick: [0.011, 0.008, 0.004] },
    head: { length: 0.13, rings: [[-0.28, 0.003, 0.024, 0.024, 0.024], [-0.14, 0.006, 0.043, 0.04, 0.04], [0.2, 0.006, 0.05, 0.044, 0.045], [0.52, -0.001, 0.038, 0.031, 0.035], [0.78, -0.007, 0.022, 0.018, 0.022], [0.95, -0.009, 0.013, 0.011, 0.013], [1.01, -0.009, 0.008, 0.007, 0.008]] },
  },
  coat: { color: '#9c97a3', belly: '#e6dfe4', muzzle: '#c9c0c8', ears: '#8c8794', tail: '#e0a3a6' },
  face: { eye: [0.44, 0.4], eyeSize: 0.016, tip: 0.0095 },
  parts: { whiskers: whiskers([0.014, -0.01, 0.115], 0.05) },
});
