/** Elephants: the Indian one with small ears and a high head, the African one with ears like Africa, and a calf. */
import { mergeAnimal, young, type AnimalPart } from '../design.ts';
import { tone } from '../../solid/sculpt.ts';
import { bothSides, through } from './bits.ts';
import type { Vec3 } from '../../math.ts';

/** Tusks out of the upper lip, curving forward and up. */
export const tusks = (long = 0.62, r = 0.05, color = '#f7efd9'): AnimalPart => ({
  on: 'head', color,
  sculpt: (s, i) => bothSides((m) => {
    const line = through(([[0.17, -0.12, 0.56], [0.2, -0.05, 0.56 + long * 0.55], [0.17, 0.12, 0.56 + long * 0.85], [0.13, 0.32, 0.56 + long]] as Vec3[]).map(m), 14);
    s.tube(line, (t) => r * (1 - 0.72 * t ** 1.6), { color: i.color, shine: 0.3 }, { sides: 10 });
  }),
});
/** The two bumps on top of an Indian elephant's head. */
export const domes = (color: string): AnimalPart => ({
  on: 'head', color,
  sculpt: (s, i) => bothSides((m) => s.ball(m([0.12, 0.24, 0.12]), [0.17, 0.16, 0.2], { color: i.color })),
});

export const ELEPHANT = mergeAnimal({
  kind: 'elephant', size: 1,
  build: {
    hip: 1.82, withers: 1.86, length: 1.45, track: [0.33, 0.33],
    trunk: [
      [-0.36, 0.0, 0.16, 0.16, 0.3], [-0.28, -0.02, 0.42, 0.4, 0.55], [-0.05, 0.03, 0.62, 0.56, 0.74], [0.25, 0.06, 0.74, 0.66, 0.9],
      [0.55, 0.06, 0.76, 0.68, 0.92], [0.85, 0.02, 0.64, 0.6, 0.8], [1.08, 0, 0.5, 0.5, 0.62], [1.22, 0, 0.32, 0.34, 0.4],
    ],
    fore: { blade: 0.56, arm: 0.66, cannon: 0.52 }, hind: { thigh: 0.72, shin: 0.56, cannon: 0.44 },
    foreThick: [0.3, 0.2, 0.17, 0.185], hindThick: [0.36, 0.215, 0.175, 0.185],
    foot: { kind: 'pad', size: 0.215, high: 0.2 },
    neck: { at: [0.1, 0.12], length: 0.55, angle: 0.3, arch: 0, rings: [[0, 0, 0.44, 0.44, 0.5], [0.5, 0, 0.4, 0.4, 0.44], [1, 0, 0.36, 0.34, 0.38]] },
    head: {
      length: 0.78, angle: 0.95,
      rings: [[-0.3, 0.02, 0.18, 0.16, 0.2], [-0.12, 0.05, 0.34, 0.3, 0.36], [0.2, 0.03, 0.38, 0.32, 0.38], [0.5, 0.01, 0.31, 0.25, 0.3], [0.78, 0, 0.24, 0.2, 0.2], [1, 0, 0.19, 0.18, 0.17], [1.06, 0, 0.16, 0.15, 0.14]],
      jaw: [0.32, 0.86, 0.13],
    },
    ears: { at: [0.02, 0.95], length: 0.68, wide: 0.42, up: -0.75, out: 0.95, shape: 'fan' },
    tail: { length: 1.0, angle: 1.35, curl: 0.15, thick: [0.06, 0.035, 0.025], tuft: [0.2, 0.06] },
    nose: { length: 1.55, thick: [0.185, 0.07] },
    reach: 0.42,
  },
  coat: { color: '#8d929f', belly: '#9aa0ad', tail: '#4c4e59', ears: '#868b99' },
  face: { eye: [0.36, 0.2], eyeSize: 0.05, brows: true },
  parts: { domes: domes('#8d929f'), tusks: tusks(0.5) },
});

export const AFRICAN_ELEPHANT = ELEPHANT.extend({
  kind: 'african elephant', size: 1.12,
  build: { ears: { length: 1.02, wide: 0.66, out: 1.05, up: -0.6 }, trunk: ELEPHANT.build.trunk.map(([p, m, h, u, d], i) => [p, m + (i > 2 && i < 5 ? -0.07 : 0.03), h, u, d] as const) },
  coat: { color: '#8a8480', belly: '#98918c', ears: '#807a77', tail: '#4b4644' },
  parts: { domes: null, tusks: tusks(0.78, 0.06) },
});

export const ELEPHANT_CALF = young(ELEPHANT, 0.12).extend({ kind: 'elephant calf', coat: { color: tone('#8d929f', 0.12), belly: '#aab0bd', ears: '#969ba9' }, parts: { tusks: null, domes: domes(tone('#8d929f', 0.12)) } });
