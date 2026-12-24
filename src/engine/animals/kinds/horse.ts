/** The horse: the example for every other kind. A design in metres, named coats, and a class that adds only what a horse does. */
import type { AnimalChanges, AnimalDesign } from '../design.ts';
import type { AnimalOptions } from '../creature.ts';
import { Hoofed } from '../families.ts';

export const HORSE: AnimalDesign = {
  kind: 'horse',
  size: 1,
  build: {
    hip: 0.95, withers: 0.95, length: 0.74,
    track: [0.115, 0.115],
    trunk: [
      [-0.3, 0.05, 0.05, 0.05, 0.06], [-0.26, 0.04, 0.11, 0.11, 0.13], [-0.15, 0.03, 0.165, 0.165, 0.19], [0.05, 0.01, 0.195, 0.21, 0.21],
      [0.3, 0, 0.2, 0.19, 0.245], [0.55, 0, 0.205, 0.18, 0.275], [0.8, 0, 0.195, 0.215, 0.275], [1, 0, 0.18, 0.225, 0.25],
      [1.16, -0.01, 0.15, 0.17, 0.2], [1.26, -0.02, 0.1, 0.1, 0.13], [1.3, -0.02, 0.05, 0.05, 0.07],
    ],
    fore: { blade: 0.27, arm: 0.34, cannon: 0.25 },
    hind: { thigh: 0.34, shin: 0.37, cannon: 0.29 },
    foreThick: [0.105, 0.075, 0.04, 0.038],
    hindThick: [0.17, 0.12, 0.045, 0.04],
    foot: { kind: 'hoof', size: 0.052, high: 0.115, color: '#3b2c2a' },
    neck: { at: [0.06, 0.02], length: 0.57, angle: 0.86, arch: 0.09, rings: [[0, 0, 0.135, 0.2, 0.2], [0.25, 0, 0.115, 0.15, 0.17], [0.55, 0, 0.09, 0.115, 0.125], [0.85, 0, 0.08, 0.1, 0.1], [1, -0.01, 0.075, 0.085, 0.09]] },
    head: {
      length: 0.47, angle: 0.72,
      rings: [[-0.16, -0.02, 0.05, 0.05, 0.05], [-0.08, -0.01, 0.085, 0.085, 0.1], [0.12, 0, 0.1, 0.092, 0.135], [0.32, 0, 0.094, 0.085, 0.125], [0.58, 0, 0.07, 0.066, 0.076], [0.82, 0, 0.068, 0.06, 0.056], [0.95, -0.004, 0.066, 0.054, 0.05], [1.02, -0.008, 0.042, 0.034, 0.034]],
      jaw: [0.38, 0.95, 0.052],
    },
    ears: { at: [-0.03, 0.62], length: 0.15, wide: 0.036, up: 1.25, out: 0.24, shape: 'leaf' },
    tail: { length: 0.74, angle: 0.75, curl: 0.85, thick: [0.035, 0.066, 0.012], hair: true },
    reach: 0.36,
  },
  coat: { color: '#8f4f2a', belly: '#a5663c', points: '#33211f', muzzle: '#4a2f2a', mane: '#2b1c1e' },
  face: { eye: [0.27, 0.34], eyeSize: 0.032, nose: [0.93, 0.013] },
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
/** A horse in one line: `horse({ coat: 'bay', at: [0, 0], wear: ['saddle', 'bridle'] })`. */
export const horse = (o?: AnimalOptions): Horse => new Horse(o);
