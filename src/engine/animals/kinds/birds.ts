/** Birds: hen, rooster, chick, pigeon, crow, parrot, eagle, sparrow. One body, stretched and coloured. */
import type { Sculpt } from '../../solid/sculpt.ts';
import { Bird } from '../bird.ts';
import type { AnimalChanges, AnimalDesign, AnimalPartInfo, Ring } from '../design.ts';
import { mergeAnimal } from '../design.ts';

const ball: readonly Ring[] = [[-0.42, 0, 0.012, 0.012, 0.012], [-0.3, 0, 0.026, 0.026, 0.026], [0, 0.002, 0.037, 0.037, 0.037], [0.35, 0.002, 0.038, 0.037, 0.037], [0.7, 0, 0.03, 0.028, 0.029], [0.95, 0, 0.018, 0.016, 0.017], [1, 0, 0.01, 0.01, 0.01]];

export const HEN: AnimalDesign = {
  kind: 'hen',
  size: 1,
  build: {
    hip: 0.165, withers: 0.205, length: 0.12,
    track: [0.034, 0.034],
    trunk: [[-1.05, 0.05, 0.014, 0.014, 0.014], [-0.85, 0.04, 0.04, 0.032, 0.034], [-0.4, 0.014, 0.07, 0.056, 0.062], [0.1, 0, 0.084, 0.066, 0.08], [0.6, -0.004, 0.084, 0.066, 0.086], [1, -0.004, 0.072, 0.058, 0.078], [1.3, 0, 0.046, 0.04, 0.05], [1.42, 0.004, 0.018, 0.018, 0.02]],
    fore: { blade: 0.01, arm: 0.01, cannon: 0.01 },
    hind: { thigh: 0.055, shin: 0.075, cannon: 0.062 },
    foreThick: [0.01, 0.01, 0.01, 0.01],
    hindThick: [0.046, 0.034, 0.0095, 0.009],
    foot: { kind: 'claw', size: 0.034, high: 0.022, color: '#e8a33a' },
    neck: { at: [0.02, 0.016], length: 0.125, angle: 1.2, arch: 0.05, rings: [[0, 0, 0.06, 0.05, 0.055], [0.4, 0, 0.044, 0.038, 0.042], [0.8, 0, 0.034, 0.03, 0.032], [1, 0, 0.03, 0.028, 0.03]] },
    head: { length: 0.07, angle: 0.08, rings: ball, jaw: [0.45, 0.7, 0.006] },
    ears: { at: [0, 0.5], length: 0.01, wide: 0.005, up: 1, out: 0, shape: 'none' },
    tail: { length: 0.12, angle: -0.55, curl: 0.1, thick: [0.03, 0.03, 0.03], fan: 0.058, stiff: 0.7 },
    wings: { span: 0.24, chord: 0.12, point: 0.1 },
    reach: 0.062,
  },
  coat: { color: '#c9713a', belly: '#e0935a', points: '#e8a33a', wing: '#a9542b', feather: '#6b3322', tail: '#4a2a22' },
  face: { eye: [0.36, 0.34], eyeSize: 0.0115, brows: false, beak: { long: 0.034, high: 0.0125, hook: 0.2, color: '#f0b04a' }, front: 0.3 },
};
const comb = (n: number, high: number) => (s: Sculpt, i: AnimalPartInfo) => {
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    s.ball([0, 0.036 + high * 0.55, 0.05 - t * 0.062], [0.0065, high * (0.75 + 0.5 * Math.sin(Math.PI * (0.25 + t * 0.6))), 0.013], { color: i.color, ink: 0.7 }, { pitch: -0.3 + t * 0.6 });
  }
};
const wattle = (long: number) => (s: Sculpt, i: AnimalPartInfo) => {
  for (const k of [1, -1]) s.ball([k * 0.011, -0.036 - long * 0.5, 0.05], [0.008, long, 0.011], { color: i.color, ink: 0.7 });
};
const RED = '#d5342e';
export const HEN_PARTS: AnimalDesign['parts'] = { comb: { on: 'head', color: RED, sculpt: comb(4, 0.013) }, wattle: { on: 'head', color: RED, sculpt: wattle(0.012) } };
export const HENS = mergeAnimal(HEN, { parts: HEN_PARTS as AnimalChanges['parts'] });

export const ROOSTER = HENS.extend({
  kind: 'rooster', size: 1.22,
  build: { neck: { length: 0.155, rings: [[0, 0, 0.07, 0.06, 0.066], [0.4, 0, 0.052, 0.046, 0.05], [0.8, 0, 0.036, 0.032, 0.034], [1, 0, 0.03, 0.028, 0.03]] }, tail: { length: 0.17, angle: -0.95, fan: null as never, plume: 7 } },
  coat: { color: '#b8442a', belly: '#2f2a35', wing: '#8d2f22', feather: '#24452f', tail: '#1f5a45', paint: (place, u) => (place === 'neck' ? (u > 0.55 ? '#e8923a' : '#f0b13f') : place === 'head' ? '#e07a35' : null) },
  parts: { comb: { on: 'head', color: RED, sculpt: comb(5, 0.024) }, wattle: { on: 'head', color: RED, sculpt: wattle(0.02) } },
});
export const CHICK = mergeAnimal(HEN, {
  kind: 'chick', size: 0.5,
  build: { neck: { length: 0.07 }, head: { length: 0.1, rings: ball.map(([p, m, h, u, d]): Ring => [p, m, h * 1.6, u * 1.6, d * 1.6]) }, tail: { length: 0.05 }, wings: { span: 0.14 } },
  coat: { color: '#ffd84d', belly: '#ffe67f', wing: '#f6c63a', feather: '#eab52e', tail: '#f0bf35' }, face: { eyeSize: 0.018, beak: { long: 0.05, high: 0.017 } },
});
export const PIGEON = mergeAnimal(HEN, {
  kind: 'pigeon', size: 0.86,
  build: {
    hip: 0.12, withers: 0.155, hind: { thigh: 0.045, shin: 0.055, cannon: 0.04 },
    trunk: [[-1.2, 0.02, 0.014, 0.014, 0.014], [-0.9, 0.016, 0.036, 0.03, 0.03], [-0.3, 0.008, 0.06, 0.05, 0.052], [0.4, 0, 0.074, 0.06, 0.072], [1, 0, 0.066, 0.056, 0.076], [1.3, 0.004, 0.044, 0.04, 0.05], [1.42, 0.008, 0.018, 0.018, 0.02]],
    neck: { length: 0.09, angle: 1.1 }, tail: { length: 0.15, angle: 0.22, curl: 0, fan: 0.045 }, wings: { span: 0.34, chord: 0.12, point: 0.6 },
    foot: { size: 0.028, color: '#d9606a' }, reach: 0.05,
  },
  coat: { color: '#8f98ad', belly: '#a9b1c2', points: '#d9606a', wing: '#a4acbf', feather: '#5a6176', tail: '#6b7288', paint: (place, u) => (place === 'neck' ? (u < 0.4 ? '#5d8f86' : '#6f6b9c') : null) },
  face: { beak: { long: 0.026, high: 0.008, hook: 0.25, color: '#5b5560' }, eyeColor: '#1a1216', eyeSize: 0.0105 },
});
export const CROW = PIGEON.extend({
  kind: 'crow', size: 1.15,
  build: { tail: { length: 0.16 }, wings: { span: 0.4, chord: 0.14, point: 0.3 }, foot: { color: '#2b2730' } },
  coat: { color: '#3b3845', belly: '#4a4755', points: '#2b2730', wing: '#312e3a', feather: '#24212b', tail: '#2a2732', paint: (place) => (place === 'neck' ? '#6d6a78' : null) },
  face: { beak: { long: 0.05, high: 0.0145, hook: 0.3, color: '#26232c' }, eyeSize: 0.0125, white: true, eyeColor: '#1a1216' },
});
export const SPARROW = PIGEON.extend({
  kind: 'sparrow', size: 0.6,
  build: { neck: { length: 0.05 }, head: { length: 0.075, rings: ball.map(([p, m, h, u, d]): Ring => [p, m, h * 1.25, u * 1.25, d * 1.25]) }, tail: { length: 0.1 }, wings: { span: 0.24, point: 0.2 } },
  coat: { color: '#a9764a', belly: '#ead9c0', points: '#c99a75', wing: '#8a5a38', feather: '#5d3b28', tail: '#6d4730', paint: null as never }, face: { beak: { long: 0.04, high: 0.015, hook: 0.1, color: '#4a4048' }, eyeColor: '#1a1216', eyeSize: 0.014 },
});
export const PARROT = PIGEON.extend({
  kind: 'parrot', size: 1.05,
  build: { hip: 0.105, withers: 0.175, neck: { length: 0.065, angle: 1.25 }, head: { length: 0.08, rings: ball.map(([p, m, h, u, d]): Ring => [p, m, h * 1.22, u * 1.22, d * 1.22]) }, tail: { length: 0.24, angle: 0.75, fan: 0.024 }, wings: { span: 0.32, chord: 0.12, point: 0.7 }, foot: { color: '#8a8590' } },
  coat: { color: '#3fae4a', belly: '#7ccf57', points: '#8a8590', wing: '#2f9441', feather: '#2563a8', tail: '#2a8a44', paint: (place, u) => (place === 'neck' && u > 0.6 && u < 0.85 ? '#d94a5e' : null) },
  face: { beak: { long: 0.036, high: 0.02, hook: 1, color: '#e4402f' }, eyeColor: '#1a1216', eyeSize: 0.012, white: true },
});
export const EAGLE = PIGEON.extend({
  kind: 'eagle', size: 2.3,
  build: { hip: 0.125, withers: 0.185, hindThick: [0.046, 0.036, 0.013, 0.012], neck: { length: 0.08, angle: 1 }, tail: { length: 0.13, angle: 0.4, fan: 0.06 }, wings: { span: 0.48, chord: 0.17, point: 0.05 }, foot: { size: 0.034, color: '#f0b93a' } },
  coat: { color: '#6b452c', belly: '#7d5335', points: '#f0b93a', wing: '#5c3a26', feather: '#3c2619', tail: '#f4ede0', paint: (place, u) => (place === 'head' || (place === 'neck' && u > 0.45) ? '#f6f0e4' : null) },
  face: { beak: { long: 0.04, high: 0.0175, hook: 0.9, color: '#f4b52f' }, eyeColor: '#1a1216', brows: true, eyeSize: 0.011 },
});

export class Hen extends Bird { static design: AnimalChanges = HENS; voice = 'cluck'; beat = 5; airSpeed = 0.12; glide = 0; }
export class Rooster extends Hen { static design: AnimalChanges = ROOSTER; voice = 'crow'; }
export class Chick extends Hen { static design: AnimalChanges = CHICK; voice = 'cheep'; energy = 1.6; }
export class Pigeon extends Bird { static design: AnimalChanges = PIGEON; voice = 'coo'; beat = 5; airSpeed = 0.24; }
export class Crow extends Bird { static design: AnimalChanges = CROW; voice = 'caw'; beat = 8; airSpeed = 0.2; nods = false; }
export class Sparrow extends Bird { static design: AnimalChanges = SPARROW; beat = 4; nods = false; }
export class Parrot extends Bird { static design: AnimalChanges = PARROT; voice = 'squawk'; beat = 6; nods = false; }
export class Eagle extends Bird { static design: AnimalChanges = EAGLE; voice = 'screech'; beat = 15; airSpeed = 0.26; glide = 0.6; nods = false; }
export const BIRDS = { hen: Hen, rooster: Rooster, chick: Chick, pigeon: Pigeon, crow: Crow, sparrow: Sparrow, parrot: Parrot, eagle: Eagle };
