/**
 * How four-legged animals move their feet. A gait is a clock: every foot lands at its own moment of the stride
 * and stays down for a share of it. Order and timing are those of real animals.
 */
import { lerp } from '../math.ts';

/** Left and right, hind and fore. The order of every list of legs in this folder. */
export const LEGS = ['LH', 'RH', 'LF', 'RF'] as const;
export type LegName = (typeof LEGS)[number];

/** A wave in time with the stride: how many times per stride, how large, and where in the stride it is highest (0 to 1). */
export type Wave = readonly [times: number, size: number, top: number];
export interface AnimalGait {
  /** Moment of landing in the stride, 0 to 1, for the left hind, right hind, left fore and right fore foot. */
  lands: readonly [number, number, number, number];
  /** Share of the stride that a foot is on the ground. */
  down: number;
  /** Frames for one stride of an animal as large as a horse, at 30 frames a second. Smaller animals are quicker. */
  frames: number;
  /** How high fore and hind feet are lifted, in leg lengths. */
  liftF: number; liftH: number;
  /** Rise of the body, nose up and down, round and hollow back, and nod of the neck. Sizes in leg lengths or radians. */
  bob: Wave; rock: Wave; flex: Wave; nod: Wave;
  /** Rolling from side to side, once per stride. */
  roll: number;
  /** Neck and head: how much lower and further forward than at rest, in radians. */
  neck: number; face: number;
  /** How far a foot swings past its mark before it comes down, and how much further than in the walk it reaches (1). */
  sweep?: number; far?: number;
  /** At full speed the hind feet come down outside the fore feet, so that they can pass them. In half widths of the stance. */
  spread?: number;
  /** Lower body, in leg lengths: for stalking. */
  low?: number;
  /** Frames to reach full speed, and the moment of the stride in which it begins. */
  start: number; begin?: number;
}

export const ANIMAL_GAITS: Record<string, AnimalGait> = {
  // Four beats: left hind, left fore, right hind, right fore. Two or three feet are always down.
  walk: { lands: [0, 0.5, 0.25, 0.75], down: 0.63, frames: 27, liftF: 0.13, liftH: 0.09, bob: [2, 0.012, 0.1], rock: [2, 0.012, 0.3], flex: [2, 0.01, 0], nod: [2, 0.06, 0.42], roll: 0.03, neck: -0.12, face: 0.04, start: 10, begin: 0.39 },
  // The same order, long and swinging, with one foot always down: how elephants hurry.
  amble: { lands: [0, 0.5, 0.21, 0.71], down: 0.52, frames: 22, liftF: 0.13, liftH: 0.09, bob: [2, 0.014, 0.15], rock: [2, 0.02, 0.3], flex: [2, 0.01, 0], nod: [2, 0.05, 0.4], roll: 0.04, neck: -0.05, face: 0.05, start: 14, begin: 0.25 },
  // Diagonal pairs, with a moment in the air between them.
  trot: { lands: [0, 0.5, 0.5, 0], down: 0.4, frames: 19, liftF: 0.22, liftH: 0.15, bob: [2, 0.042, 0.46], rock: [2, 0.008, 0.2], flex: [2, 0.012, 0.4], nod: [2, 0.02, 0.45], roll: 0.012, neck: 0.06, face: -0.12, start: 14, begin: 0.41 },
  // Both legs of one side together: camels.
  pace: { lands: [0, 0.5, 0.05, 0.55], down: 0.46, frames: 23, liftF: 0.15, liftH: 0.12, bob: [2, 0.024, 0.48], rock: [2, 0.012, 0.2], flex: [2, 0.01, 0.4], nod: [2, 0.05, 0.4], roll: 0.07, neck: -0.1, face: 0.05, start: 14, begin: 0.47 },
  // Three beats, right fore leading: left hind; right hind with left fore; right fore; air.
  canter: { lands: [0, 0.3, 0.3, 0.57], down: 0.33, frames: 18, liftF: 0.3, liftH: 0.2, bob: [1, 0.04, 0.92], rock: [1, 0.12, 0.02], flex: [1, 0.09, 0.95], nod: [1, 0.12, 0.5], roll: 0.015, neck: -0.12, face: -0.04, start: 18, sweep: 0.08 },
  // Four quick beats, right fore leading: left hind, right hind, left fore, right fore; then air with the legs gathered.
  gallop: { lands: [0, 0.11, 0.36, 0.49], down: 0.235, frames: 13, liftF: 0.36, liftH: 0.27, bob: [1, 0.042, 0.88], rock: [1, 0.085, 0.06], flex: [1, 0.17, 0.92], nod: [1, 0.14, 0.52], roll: 0.01, neck: -0.5, face: -0.12, start: 22, sweep: 0.11, far: 1.14, spread: 0.2 },
  // The gallop of dogs and cats: hind and fore turn round, with air twice in every stride.
  sprint: { lands: [0, 0.09, 0.56, 0.47], down: 0.2, frames: 12, liftF: 0.3, liftH: 0.27, bob: [2, 0.034, 0.84], rock: [1, 0.09, 0.1], flex: [1, 0.36, 0.9], nod: [1, 0.12, 0.55], roll: 0.008, neck: -0.4, face: -0.05, start: 14, sweep: 0.12, far: 1.12, spread: 0.7 },
  // Hind feet together, fore feet nearly together: rabbits, squirrels, deer in flight.
  bound: { lands: [0, 0.03, 0.5, 0.56], down: 0.24, frames: 15, liftF: 0.36, liftH: 0.3, bob: [2, 0.075, 0.87], rock: [1, 0.15, 0.14], flex: [1, 0.36, 0.86], nod: [1, 0.12, 0.6], roll: 0, neck: 0, face: 0, start: 8, spread: 0.7 },
  // The walk of a hunter: low, slow, every paw set down with care.
  stalk: { lands: [0, 0.5, 0.25, 0.75], down: 0.76, frames: 46, liftF: 0.14, liftH: 0.1, bob: [2, 0.006, 0.1], rock: [2, 0.006, 0.3], flex: [2, 0.01, 0], nod: [2, 0.01, 0.4], roll: 0.03, neck: -0.75, face: 0.35, low: 0.2, start: 12, begin: 0.52 },
};
export type AnimalGaitName = 'walk' | 'amble' | 'trot' | 'pace' | 'canter' | 'gallop' | 'sprint' | 'bound' | 'stalk' | (string & {});

/** Name your own gait. Anything left out is taken from `from`. */
export function defineGait(name: string, gait: Partial<AnimalGait>, from: AnimalGaitName = 'walk'): string {
  ANIMAL_GAITS[name] = { ...ANIMAL_GAITS[from], ...gait };
  return name;
}

const wrap1 = (x: number) => x - Math.floor(x);
/** The short way round a clock. */
export const lerpTurn = (a: number, b: number, k: number): number => a + (wrap1(b - a + 0.5) - 0.5) * k;
const wave = (a: Wave, b: Wave, k: number): Wave => (a[0] === b[0] ? [a[0], lerp(a[1], b[1], k), lerpTurn(a[2], b[2], k)] : k < 0.5 ? [a[0], a[1] * (1 - 2 * k), a[2]] : [b[0], b[1] * (2 * k - 1), b[2]]);
/** A gait between two others, for changing from one to the next. */
export function mixGaits(a: AnimalGait, b: AnimalGait, k: number): AnimalGait {
  if (k <= 0 || a === b) return a;
  if (k >= 1) return b;
  const n = (key: 'down' | 'frames' | 'liftF' | 'liftH' | 'roll' | 'neck' | 'face' | 'start') => lerp(a[key], b[key], k);
  return {
    lands: a.lands.map((x, i) => lerpTurn(x, b.lands[i], k)) as unknown as AnimalGait['lands'],
    down: n('down'), frames: n('frames'), liftF: n('liftF'), liftH: n('liftH'), roll: n('roll'), neck: n('neck'), face: n('face'), start: n('start'), sweep: lerp(a.sweep ?? 0.055, b.sweep ?? 0.055, k), far: lerp(a.far ?? 1, b.far ?? 1, k), spread: lerp(a.spread ?? 0, b.spread ?? 0, k), low: lerp(a.low ?? 0, b.low ?? 0, k),
    bob: wave(a.bob, b.bob, k), rock: wave(a.rock, b.rock, k), flex: wave(a.flex, b.flex, k), nod: wave(a.nod, b.nod, k),
  };
}
export const waveAt = (w: Wave, phase: number): number => w[1] * Math.cos(2 * Math.PI * (w[0] * phase - w[2] * w[0]));
