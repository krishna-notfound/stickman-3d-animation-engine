/** Dogs: the street dog of India, a shepherd, a dachshund, and a puppy. */
import { mergeAnimal, young } from '../design.ts';
import { back, belly, layers, patches, tip } from './coats.ts';
import { legs } from './bits.ts';

export const DOG = mergeAnimal({
  kind: 'dog', size: 1,
  build: {
    hip: 0.46, withers: 0.45, length: 0.42, track: [0.075, 0.075],
    trunk: [
      [-0.26, 0.02, 0.035, 0.04, 0.05], [-0.18, 0.01, 0.085, 0.085, 0.09], [0.05, 0.005, 0.105, 0.1, 0.105], [0.35, 0.005, 0.108, 0.1, 0.115],
      [0.65, 0, 0.125, 0.105, 0.15], [0.92, 0, 0.12, 0.105, 0.155], [1.15, 0.005, 0.095, 0.095, 0.12], [1.3, 0.01, 0.055, 0.06, 0.07],
    ],
    ...legs({ hip: 0.46, withers: 0.45, foot: 0.055, bendF: 0.012, bendH: 0.055 }),
    foreThick: [0.062, 0.038, 0.03, 0.032], hindThick: [0.082, 0.042, 0.029, 0.032],
    foot: { kind: 'paw', size: 0.04, high: 0.055 },
    neck: { at: [0.05, 0.035], length: 0.2, angle: 0.85, arch: 0.1, rings: [[0, 0, 0.09, 0.09, 0.105], [0.5, 0, 0.073, 0.072, 0.08], [1, 0, 0.066, 0.06, 0.066]] },
    head: {
      length: 0.28, angle: 0.18,
      rings: [[-0.16, 0.015, 0.045, 0.045, 0.045], [-0.05, 0.02, 0.095, 0.085, 0.085], [0.2, 0.025, 0.112, 0.1, 0.095], [0.4, 0.012, 0.092, 0.076, 0.082], [0.56, -0.008, 0.058, 0.045, 0.054], [0.78, -0.014, 0.046, 0.035, 0.042], [0.96, -0.014, 0.036, 0.029, 0.032], [1.02, -0.014, 0.02, 0.018, 0.018]],
      jaw: [0.36, 0.93, 0.034],
    },
    ears: { at: [0.1, 0.42], length: 0.1, wide: 0.043, up: 1.05, out: 0.55, shape: 'point' },
    tail: { length: 0.3, angle: -0.95, curl: -1.5, thick: [0.026, 0.028, 0.018] },
    reach: 0.17,
  },
  coat: { color: '#d39a56', muzzle: '#fbf1df', socks: '#fbf1df', ears: '#b87a3c', paint: layers(tip('#fbf1df', 'tail', 0.72), belly('#fbf1df', { wide: 0.34 })) },
  face: { eye: [0.38, 0.46], eyeSize: 0.028, tip: 0.026, noseColor: '#241a1d', front: 0.9 },
});

export const SHEPHERD = DOG.extend({
  kind: 'shepherd', size: 1.22,
  build: { ears: { length: 0.125, wide: 0.045, up: 1.25, out: 0.35 }, tail: { length: 0.36, angle: 0.8, curl: -0.5, thick: [0.028, 0.05, 0.018] }, neck: { angle: 0.75, rings: [[0, 0, 0.1, 0.1, 0.12], [0.5, 0, 0.09, 0.085, 0.1], [1, 0, 0.075, 0.066, 0.078]] } },
  coat: { color: '#c98f4e', muzzle: '#30262a', socks: '#c98f4e', ears: '#30262a', paint: layers(back('#30262a', { deep: 0.52, to: 0.96 }), back('#30262a', { deep: 0.5, on: ['neck', 'tail'] })) },
});

export const DACHSHUND = DOG.extend({
  kind: 'dachshund', size: 0.72,
  build: {
    hip: 0.27, withers: 0.27, length: 0.62, reach: 0.09,
    ...legs({ hip: 0.27, withers: 0.27, foot: 0.055, bendF: 0.01, bendH: 0.04 }),
    trunk: DOG.build.trunk.map(([p, m, h, u, d]) => [p * 0.88 + 0.05, m, h * 0.98, u * 0.95, d * 0.92] as const),
    ears: { at: [0.1, 0.62], length: 0.16, wide: 0.055, up: -0.95, out: 1.1, shape: 'hang' },
    tail: { length: 0.3, angle: -0.35, curl: -0.5, thick: [0.024, 0.017, 0.01] },
    head: { length: 0.31 }, neck: { angle: 0.7 },
  },
  coat: { color: '#7c4527', muzzle: '#a8683d', socks: '#a8683d', ears: '#5d3019', paint: belly('#a8683d', { wide: 0.25 }) },
});

export const PUPPY = young(DOG, 0.1).extend({
  kind: 'puppy',
  build: { ears: { at: [0.1, 0.5], length: 0.11, wide: 0.05, up: -0.4, out: 1.0, shape: 'hang' }, tail: { length: 0.2, angle: -0.8, curl: -0.4, thick: [0.026, 0.024, 0.014] } },
  coat: { color: '#fbf1df', ears: '#7a4a2b', muzzle: '#fbf1df', socks: '#fbf1df', paint: layers(tip('#7a4a2b', 'tail', 0.6), patches('#7a4a2b', { seed: 6, amount: 0.3, size: 0.2, on: ['trunk'] }), (place, u, v) => (place === 'head' && v < 0.47 && v > 0.14 && u < 0.62 ? '#7a4a2b' : null)) },
});
