/**
 * How a body walks: the ways of walking, and what hips, shoulders, arms and feet do at every moment of a stride.
 *
 * One clock drives it all: the phase. It is 0 when the walk begins and grows by 1 with every step; at each whole number a heel touches the
 * ground. Between two of them: the body sinks on the new leg (down), rides over it (passing), rises (up) and falls into the next contact.
 *  - The hip of the leading leg goes forward, the shoulders turn against it, the head stays with the way ahead.
 *  - The hips stand over the foot that carries, and the side without a foot hangs a little.
 *  - An arm swings from the shoulder, against the leg of its side; the forearm trails behind it. How far it swings never bends the elbow more.
 *  - The heel lands first, the foot rolls over the toe, and passes the other one low above the ground.
 */
import { DEFAULT_BUILD } from './design.ts';
import { clamp, lerp, ramp } from './math.ts';

export type WalkStyle = 'walk' | 'stroll' | 'sneak' | 'run' | 'sprint' | 'tired' | 'old' | 'strut' | 'soldier' | 'march' | 'hurry' | 'sidle' | 'ducked' | (string & {});
export interface Gait {
  /** Step length in metres, and frames for each step. */
  step: number; frames: number;
  /** How high the feet lift, forward lean, how low the body sinks, and arm swing (1 is normal). */
  lift: number; lean: number; crouch: number; arms: number;
  /** Distance of each foot from the middle line, and frames off the ground between steps. */
  width: number; air: number;
  /** Body rock from side to side, how much more the body goes up and down than usual, and head bob on every step. */
  sway?: number; bounce?: number; nod?: number;
  /** Arms laid back behind the body, or held out to the sides for balance, in radians. */
  back?: number; out?: number;
  /** Bend of the elbow in radians while the arm hangs back, and how much it bends more in front. Left out: loose for a walk, a right angle for a run. */
  elbow?: number; fold?: number;
  /** 0 to 1: how high the knee comes up in front. 0.2 is a usual walk, 1 a parade or a creep. */
  knee?: number;
  /** Turn of the hips and, against it, of the shoulders, in radians. */
  hips?: number; chest?: number;
  /** 0 to 1: how far the hips go over the foot that carries. */
  weight?: number;
  /** Part of a step in which both feet are on the ground. A run has none. */
  both?: number;
  /** Feet turned out, in radians. */
  toes?: number;
  /** How far the trunk leans into every step and comes back, in radians, and how far the head hangs all the time. */
  pump?: number; bow?: number;
  /** Everybody alike, as in a parade: neither seed nor body changes it. */
  strict?: boolean;
}
export const GAITS: Record<string, Gait> = {
  walk: { step: 0.62, frames: 12, lift: 0.075, lean: 0.07, crouch: 0, arms: 1, width: 0.055, air: 0 },
  stroll: { step: 0.5, frames: 15, lift: 0.06, lean: 0, crouch: 0, arms: 0.75, width: 0.06, air: 0, sway: 0.03, weight: 0.8, toes: 0.2 },
  hurry: { step: 0.7, frames: 9, lift: 0.09, lean: 0.17, crouch: 0.01, arms: 1.05, width: 0.04, air: 0, elbow: 0.65, both: 0.1, pump: 0.05 },
  sneak: { step: 0.44, frames: 17, lift: 0.17, lean: 0.3, crouch: 0.1, arms: 0.4, width: 0.07, air: 0, knee: 1, elbow: 0.9, fold: 0.5, both: 0.3, pump: 0.06 },
  run: { step: 0.8, frames: 7, lift: 0.2, lean: 0.22, crouch: 0.02, arms: 1.5, width: 0.04, air: 2 },
  sprint: { step: 1.05, frames: 6, lift: 0.26, lean: 0.34, crouch: 0.03, arms: 1.9, width: 0.03, air: 2.2, knee: 0.55, pump: 0.05 },
  tired: { step: 0.4, frames: 17, lift: 0.035, lean: 0.2, crouch: 0.04, arms: 0.45, width: 0.08, air: 0, nod: 0.05, both: 0.32, weight: 0.8, elbow: 0.1, fold: 0.15, bow: 0.16, pump: 0.05, bounce: -0.01 },
  old: { step: 0.4, frames: 17, lift: 0.03, lean: 0.27, crouch: 0.055, arms: 0.4, width: 0.085, air: 0, both: 0.36, elbow: 0.6, fold: 0.2, hips: 0.06, chest: 0.06, toes: 0.25, sway: 0.03, bounce: -0.02, pump: 0.02 },
  strut: { step: 0.6, frames: 14, lift: 0.08, lean: -0.05, crouch: 0, arms: 1.25, width: 0.045, air: 0, chest: 0.28, hips: 0.15, weight: 0.9, out: 0.1, toes: 0.2, bounce: 0.022, pump: 0.055 },
  soldier: { step: 0.6, frames: 14, lift: 0.08, lean: -0.01, crouch: 0, arms: 1.15, width: 0.045, air: 0, elbow: 0.1, fold: 0.12, chest: 0.1, hips: 0.07, weight: 0.4, pump: 0.02 },
  sidle: { step: 0.48, frames: 9, lift: 0.07, lean: 0, crouch: 0.012, arms: 0.3, width: 0.09, air: 0, out: -0.13, weight: 0.5, pump: 0, bounce: -0.015 },
  ducked: { step: 0.44, frames: 11, lift: 0.09, lean: 0.3, crouch: 0.1, arms: 0.35, width: 0.075, air: 0, knee: 0.3, elbow: 0.7, both: 0.25, pump: 0.02, bounce: -0.015 },
  march: { step: 0.6, frames: 15, lift: 0.13, lean: -0.02, crouch: 0, arms: 2.9, width: 0.045, air: 0, elbow: 0.05, fold: 0.03, knee: 0.75, chest: 0.09, hips: 0.05, weight: 0.35, toes: 0.05, pump: 0.015, strict: true },
};

/** Name your own way of walking. Anything left out is taken from `from` (the normal walk). */
export function defineWalk(name: string, gait: Partial<Gait>, from: WalkStyle = 'walk'): string {
  GAITS[name] = { ...GAITS[from], ...gait };
  return name;
}

/** What a way of walking has to know about the one who walks. `mood`: -1 sad, 1 happy. `own`: a number from 0 to 1 that belongs to this one. */
export interface Walker { build: { waist: number; chest: number; leg: number; belly?: number }; energy: number; quickness: number; mood: number; own: number; /** Radians that the arms have to stand further out than usual, to pass clothes and what hangs at the hip. */ room?: number }
/**
 * The same way of walking on another body: heavy people rock and set their feet apart, children bounce, who is quick leans into it, who is
 * sad drags the feet and hangs the head. Length and time of a step stay, so nobody arrives at another moment.
 */
export function suited(g: Gait, who: Walker): Gait {
  if (g.strict) return g;
  const run = g.air > 0;
  const heavy = clamp((((who.build.waist + (who.build.belly ?? 0)) / DEFAULT_BUILD.waist + who.build.chest / DEFAULT_BUILD.chest) / 2 - 1.06) / 0.34, 0, 1.2);
  const small = clamp((0.3 - who.build.leg) / 0.085, 0, 1);
  const [glad, sad] = [Math.max(0, who.mood), Math.max(0, -who.mood)];
  // Short legs have to go faster to keep up: that is no hurry.
  const fast = clamp(who.quickness * Math.min(1, who.build.leg / DEFAULT_BUILD.leg) - 1.05, 0, 0.5);
  const lively = clamp(who.energy - 1, -0.4, 0.6);
  // Three numbers of this one, from -1 to 1.
  const [a, b, c] = [7.13, 13.7, 29.9].map((k) => ((who.own * k) % 1) * 2 - 1);
  return {
    ...g,
    lift: g.lift * (1 - 0.2 * heavy) * (1 - 0.35 * sad), lean: g.lean + 0.22 * fast + 0.05 * sad - 0.03 * heavy,
    arms: g.arms * (1 - 0.15 * heavy + 0.2 * small - 0.35 * sad + 0.13 * a), width: g.width * (1 + 0.08 * b) + 0.035 * heavy + 0.01 * small,
    sway: (g.sway ?? 0) + 0.075 * heavy + 0.03 * small + 0.012 * c, out: (g.out ?? 0) + 0.08 * heavy + 0.12 * small + 0.03 * a + (who.room ?? 0),
    weight: Math.min(1.1, (g.weight ?? 0.6) + 0.35 * heavy), bounce: (g.bounce ?? 0) + 0.016 * heavy + 0.024 * small + 0.02 * lively + 0.016 * glad - 0.012 * sad,
    nod: (g.nod ?? 0) + 0.02 * small + 0.012 * glad, bow: (g.bow ?? 0) + 0.24 * sad,
    elbow: elbowOf(g)[0] + (run ? 0 : 0.9 * fast) + 0.06 * b, fold: elbowOf(g)[1],
    both: (g.both ?? 0.18) + 0.05 * heavy, toes: (g.toes ?? 0.1) + 0.12 * heavy + 0.05 * c, pump: (g.pump ?? (run ? 0.045 : 0.035)) * (1 + 0.3 * lively + 0.3 * heavy),
  };
}

/** One walk from its first step to the last. */
export interface Stride {
  t0: number; /** Frames of one step, and how many. */ F: number; steps: number;
  /** The leg that steps first: 1 right, -1 left. */ first: 1 | -1;
  g: Gait; /** Length of one step in metres. */ S: number; /** Length of the whole leg. */ leg: number; /** Height of the hips of somebody who stands. */ hip: number;
  /** 1 walks where he looks, -1 backwards, 0 sideways. */ along: number;
  arms: number;
}
/** What a walk does to the middle of the body. Lengths in metres, angles in radians; `w` is how far it has taken over. */
export interface Going { w: number; right: number; up: number; forward: number; hips: number; drop: number; chest: number; tilt: number; sway: number; lean: number; nod: number; /** The head comes after the body, up and down. */ late: number; squash: number; /** Loose hair and cloth stay behind. */ trail: number }

const TAU = Math.PI * 2;
const steady = (n: number, a: number, b: number): number => ramp(n, 0, a) * (1 - ramp(n, b - a, b));
/** Bend of the elbow behind, and how much more in front. Arms that are laid back stay long. */
const elbowOf = (g: Gait): [number, number] => { const run = g.air > 0 && !g.back; return [g.elbow ?? (run ? 1.3 : g.back ? 0.3 : 0.16), g.fold ?? (run ? 0.25 : g.back ? 0.05 : 0.42)]; };
/** Part of a step in which the body is carried by nobody. */
const airOf = (s: Stride): number => clamp(s.g.air / s.F, 0, 0.6);

/** Lifting, landing and rolling of the foot that lands at `t1`. */
export function footOf(s: Pick<Stride, 'F' | 'g' | 'along'> & { aside?: boolean }, t1: number): { lift: number; land: number; roll: number; kick: number; clear: number; heel: number; strike: number } {
  const { g, F } = s;
  // Aside: small flat steps, one foot after the other.
  if (s.aside) return { lift: t1 - F * 0.88, land: t1 - 0.4, roll: F * 0.3, kick: g.lift * 0.25, clear: g.lift * 0.3, heel: 0.2, strike: 0 };
  const both = g.both ?? 0.18;
  const run = g.air > 0;
  const knee = g.knee ?? (run ? 0.3 : 0.2);
  return {
    lift: run ? t1 - F - g.air : t1 - F * (1 - both), land: t1 - 0.4, roll: F * (run ? 0.35 : 0.42 + both),
    kick: g.lift * (run ? 0.95 : 0.4), clear: g.lift * knee,
    // Who runs lands on the whole foot, who walks backwards on the toes.
    strike: run || s.along < -0.3 ? 0 : 0.34,
    heel: s.along < -0.3 ? 0.35 : clamp(0.5 + g.step * 0.75, 0.55, 1.15),
  };
}
/** Height of a foot on its way through the air, over the line from where it was to where it lands. Behind the body it comes up most. */
export const footHeight = (u: number, kick: number, clear: number): number => kick * Math.sin(Math.PI * u ** 0.62) ** 1.4 + clear * Math.sin(Math.PI * u ** 0.92);

/** The middle of the body during a walk, or null when it is over. */
export function going(s: Stride, t: number): Going | null {
  const n = (t - s.t0) / s.F;
  if (n <= 0 || n >= s.steps) return null;
  const { g, leg, first } = s;
  const air = airOf(s);
  const w = steady(n, Math.min(s.steps / 2, Math.max(0.4, 4 / s.F)), s.steps);
  const size = clamp(s.S / 0.55 / (leg / (2 * DEFAULT_BUILD.leg)), 0.25, 1.3);
  const full = Math.min(1, n, s.steps - n);
  // The foot that lands now is first, then the other one: swings with a round of two steps, bobbing with a round of one.
  const lead = -first * Math.cos(Math.PI * n) * full * size * s.along;
  const over = -first * Math.sin(Math.PI * n) * steady(n, 0.4, s.steps);
  const k = leg / (2 * DEFAULT_BUILD.leg);
  const weight = g.weight ?? 0.6;
  const reach = Math.min(leg * 0.94, s.S * Math.abs(s.along) * (1 - air)) / 2;
  // As high as straight legs allow at the contact; then lower, on a knee that gives, and highest over the straight leg.
  const contact = Math.sqrt((leg * 0.985) ** 2 - reach ** 2) + 0.022 - s.hip;
  const low = air > 0 ? (1 - air) / 2 : 0.13;
  const range = Math.max(0.01, (air > 0 ? 0.028 + 0.05 * air : 0.03) + (g.bounce ?? 0) * 0.7) * k * clamp(size, 0.4, 1);
  const high = (late: number) => -Math.cos(TAU * (n - low - late));
  const up = contact + range * (0.15 + high(0));
  const speed = s.S / s.F;
  return {
    w,
    // Aside the way itself goes from foot to foot.
    right: over * (g.width * 0.55 + 0.02 * k) * weight * 1.35 * (0.2 + 0.8 * Math.abs(s.along)),
    up: Math.min(up, 0.03 * k + (air > 0 ? 0.05 : 0)) * w,
    forward: ((s.S * air) / 2) * s.along * steady(n, Math.min(s.steps / 2, 1.6), s.steps),
    hips: lead * (g.hips ?? 0.12),
    drop: over * 0.09 * weight,
    chest: -lead * (g.chest ?? 0.17),
    // The hip over the leg that stands is high, the shoulder above it low.
    tilt: over * 0.16 * weight,
    sway: over * ((g.sway ?? 0) + 0.025 * weight),
    // Into the step when the weight comes down, and back while the body rises.
    lean: (g.pump ?? (air > 0 ? 0.045 : 0.035)) * Math.cos(TAU * (n - 0.16)) * w * s.along,
    nod: ((0.016 + (g.nod ?? 0)) * Math.cos(TAU * (n - 0.16 - 2.5 / s.F)) + (g.bow ?? 0)) * w,
    late: range * 0.6 * (high(2 / s.F) - high(0)) * w,
    squash: 0.55 * range * high(0.04) * w,
    trail: (speed * 1.5 + 1.6 * range * Math.cos(TAU * (n - 0.45))) * w * Math.max(0, s.along),
  };
}

/** One arm during a walk: how far forward it swings, the bend of the elbow, and how much of it belongs to the walk. It swings out after the last step. */
export function armOf(s: Stride, t: number, side: 1 | -1): { w: number; swing: number; bend: number } | null {
  const n = (t - s.t0) / s.F;
  if (n <= 0 || n >= s.steps + 1) return null;
  const { g } = s;
  const run = g.air > 0;
  const w = ramp(n, 0, 0.7) * (1 - ramp(n, s.steps - 0.6, s.steps + 0.8));
  // The last step only closes the feet: the arms come to rest with it.
  const rest = 1 - 0.65 * ramp(n, s.steps - 0.9, s.steps + 0.3);
  const go = (late: number) => { const m = n - late; return side * s.first * Math.cos(Math.PI * m) * s.along * Math.min(1, Math.max(0, m + 0.3)); };
  const upper = go(0.06);
  const fore = go(run ? 0.12 : 0.2);
  // Past a right angle an arm that hangs from a shoulder does not swing.
  const wide = 1.05 * Math.tanh((s.arms * 0.42) / 1.05);
  const [elbow, fold] = elbowOf(g);
  return { w, swing: wide * (upper * rest + (run ? -0.3 : g.elbow !== undefined && g.elbow < 0.08 ? 0.12 : -0.06)), bend: lerp(elbow, elbow + fold * Math.min(1.3, Math.max(0.5, s.arms)), ((1 + fore) / 2) ** 1.4) };
}
