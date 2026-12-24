/** The horse: the example for every other kind. A design in metres, named coats, and a class that adds only what a horse does. */
import { mergeAnimal, mixAnimals, type AnimalChanges, type AnimalDesign } from '../design.ts';
import type { AnimalOptions } from '../creature.ts';
import { Hoofed } from '../families.ts';

export const HORSE: AnimalDesign = {
  kind: 'horse',
  size: 1.15,
  build: {
    hip: 0.95, withers: 0.95, length: 0.71,
    track: [0.115, 0.115],
    trunk: [
      [-0.3, 0.05, 0.05, 0.05, 0.06], [-0.26, 0.04, 0.11, 0.11, 0.13], [-0.15, 0.03, 0.165, 0.17, 0.19], [0.05, 0.01, 0.195, 0.215, 0.2],
      [0.3, 0, 0.195, 0.185, 0.215], [0.55, 0, 0.2, 0.172, 0.245], [0.8, 0, 0.19, 0.21, 0.25], [1, 0, 0.175, 0.225, 0.235],
      [1.16, -0.01, 0.15, 0.17, 0.2], [1.26, -0.02, 0.1, 0.1, 0.13], [1.3, -0.02, 0.05, 0.05, 0.07],
    ],
    fore: { blade: 0.27, arm: 0.32, cannon: 0.244 },
    hind: { thigh: 0.3, shin: 0.345, cannon: 0.28 },
    foreThick: [0.1, 0.066, 0.036, 0.036],
    hindThick: [0.165, 0.112, 0.043, 0.037],
    foot: { kind: 'hoof', size: 0.052, high: 0.115, color: '#3b2c2a' },
    neck: { at: [0.06, 0.02], length: 0.57, angle: 0.86, arch: 0.09, rings: [[0, 0, 0.135, 0.2, 0.2], [0.25, 0, 0.115, 0.15, 0.17], [0.55, 0, 0.09, 0.115, 0.125], [0.85, 0, 0.08, 0.1, 0.1], [1, -0.01, 0.075, 0.085, 0.09]] },
    head: {
      length: 0.5, angle: 0.72,
      rings: [[-0.17, -0.02, 0.055, 0.055, 0.055], [-0.08, -0.01, 0.095, 0.095, 0.11], [0.12, 0, 0.115, 0.108, 0.145], [0.32, 0, 0.106, 0.096, 0.135], [0.58, 0, 0.078, 0.072, 0.08], [0.82, 0, 0.08, 0.068, 0.06], [0.95, -0.004, 0.078, 0.062, 0.054], [1.03, -0.008, 0.048, 0.038, 0.038]],
      jaw: [0.38, 0.95, 0.06],
    },
    ears: { at: [-0.03, 0.62], length: 0.17, wide: 0.042, up: 1.25, out: 0.24, shape: 'leaf' },
    tail: { length: 0.82, angle: 0.75, curl: 0.85, thick: [0.035, 0.066, 0.012], hair: true },
    reach: 0.36,
  },
  coat: { color: '#8f4f2a', belly: '#a5663c', points: '#33211f', muzzle: '#4a2f2a', mane: '#2b1c1e' },
  face: { eye: [0.27, 0.34], eyeSize: 0.044, nose: [0.93, 0.016] },
  mane: { kind: 'crest', high: [0.1, 0.19] },
};

/** Named coats of horses. */
export const HORSE_COATS: Record<string, AnimalChanges['coat']> = {
  bay: { color: '#8f4f2a', belly: '#a5663c', points: '#33211f', muzzle: '#4a2f2a', mane: '#2b1c1e' },
  chestnut: { color: '#b5622f', belly: '#c9804b', points: null, muzzle: '#8a4a2c', mane: '#d08a4a', mark: 'blaze', socks: '#fbf4ea' },
  black: { color: '#3a3238', belly: '#463d44', points: '#2a2327', muzzle: '#241d21', mane: '#1f191d', mark: 'star' },
  white: { color: '#f3ede3', belly: '#ffffff', points: null, muzzle: '#d9b9b0', mane: '#e2d8c9' },
  grey: { color: '#a9a9b4', belly: '#c9c9d1', points: '#6a6872', muzzle: '#5c5963', mane: '#55525d', pattern: { kind: 'dapple', color: '#c2c2cc', amount: 0.7, size: 1.2 } },
  palomino: { color: '#dba956', belly: '#edcb8b', points: null, muzzle: '#b98a58', mane: '#fbf0d8', mark: 'blaze', socks: '#fbf4ea' },
  pinto: { color: '#f5efe5', belly: '#ffffff', points: null, muzzle: '#d9b9b0', mane: '#4a2b20', pattern: { kind: 'patches', color: '#95532d', seed: 4, amount: 0.6 } },
};

export class Horse extends Hoofed {
  static design: AnimalChanges = HORSE;
  static coats = HORSE_COATS;
  voice = 'neigh';

  /** Throw up the head and neigh. */
  neigh(t: number): number {
    this.pulse('tail', t, 0.3, 8, 18, 12);
    return this.call(t, { kind: 'neigh', frames: 38, loud: 1.2 });
  }
  /** Blow through the nose. */
  snort(t: number): number {
    this.pulse('face', t, 0.3, 5, 2, 8).pulse('jaw', t + 4, 0.1, 2, 3, 4).pulse('neck', t, -0.1, 5, 3, 8);
    this.sounds.push({ frame: t + 4, kind: 'snort', until: t + 12 });
    return t + 16;
  }
}
/** Smaller than a horse, with long ears, a short standing mane and a tail like that of a cow. */
export const DONKEY = mergeAnimal(HORSE, {
  kind: 'donkey', size: 0.86,
  build: { neck: { length: 0.49, angle: 0.74 }, head: { length: 0.51 }, ears: { length: 0.3, wide: 0.052, up: 1.2, out: 0.3 }, tail: { length: 0.55, thick: [0.026, 0.016, 0.012], hair: false, tuft: [0.42, 0.034] } },
  coat: { color: '#9a918c', belly: '#e9e1d6', points: null, muzzle: '#efe7db', mane: '#4b4340', socks: '#d9d0c4' },
  mane: { kind: 'stand', high: [0.07, 0.08] },
});
export class Donkey extends Horse {
  static design: AnimalChanges = DONKEY;
  static coats = { grey: DONKEY.coat, brown: { ...DONKEY.coat, color: '#7b5a45', mane: '#3a2a24' } };
  voice = 'bray';
  energy = 0.8;
}
export class Mule extends Donkey {
  static design: AnimalChanges = mixAnimals(HORSE, DONKEY).extend({ kind: 'mule', coat: { color: '#6d4a35', muzzle: '#c9a98c', points: '#3a2a26', socks: null } });
}
/** A horse in one line: `horse({ coat: 'bay', at: [0, 0], wear: ['saddle', 'bridle'] })`. */
export const horse = (o?: AnimalOptions): Horse => new Horse(o);
