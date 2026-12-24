/**
 * What an animal looks like: sizes of the body in metres, coat, face and gear. Everything is plain data, so one kind
 * grows out of another: `HORSE.extend({ coat: { color: '#f4efe6' }, size: 0.8 })`. A change lists only what differs.
 */
import type { Pose } from '../actor.ts';
import { nearest } from '../custom.ts';
import { clamp, lerp, seeded, type Vec3 } from '../math.ts';
import type { Sculpt } from '../solid/sculpt.ts';

/**
 * One ring of a body part: where it is along the part, how far its middle lies above the line of the part, half its width,
 * and how far it reaches up and down from its middle. The place is a share of the length, the rest is in metres.
 */
export type Ring = readonly [place: number, middle: number, half: number, up: number, down: number];

/** Sizes in metres of a grown animal. The body hangs between two joints: the hip, and the withers above the forelegs. */
export interface AnimalBuild {
  /** Height of the hip joint and of the withers joint (inside the body, not its top line), and the distance between them. */
  hip: number; withers: number; length: number;
  /** Half the distance between left and right feet, hind and fore. */
  track: readonly [hind: number, fore: number];
  /** Rings of the trunk from the rump to the chest. Place 0 is at the hip joint, 1 at the withers joint; it may go beyond both. */
  trunk: readonly Ring[];
  /** Foreleg: shoulder blade (inside the body), forearm to the knee, cannon to the fetlock. Hind leg: thigh, shin to the hock, cannon. */
  fore: { blade: number; arm: number; cannon: number };
  hind: { thigh: number; shin: number; cannon: number };
  /** Half thickness at the top, the middle joint, the bone below it and the joint above the foot. */
  foreThick: readonly [number, number, number, number];
  hindThick: readonly [number, number, number, number];
  foot: { kind: 'hoof' | 'cloven' | 'paw' | 'pad' | 'claw'; /** Half length and width. */ size: number; /** From the ground to the joint above the foot. */ high: number; color?: string };
  /** `at`: root of the neck, forward and up from the withers joint. `angle`: its rise at rest, in radians. `arch`: how much it curves. */
  neck: { at: readonly [forward: number, up: number]; length: number; angle: number; arch: number; rings: readonly Ring[] };
  /** Rings along the face, from the back of the skull (0) to the nose (1). `angle`: how far the nose points down at rest. */
  head: { length: number; angle: number; rings: readonly Ring[]; /** Lower jaw: from and to along the face, and its depth. */ jaw: readonly [from: number, to: number, deep: number] };
  ears: { at: readonly [place: number, aside: number]; length: number; wide: number; /** Rise and spread at rest, in radians. */ up: number; out: number; shape: 'leaf' | 'round' | 'point' | 'hang' | 'fan' | 'none' };
  tail: { length: number; /** Direction at the root, radians below straight back, and how much it curls downwards on its way. */ angle: number; curl: number; /** Half thickness at root, middle and end. */ thick: readonly [number, number, number]; /** Hair at the end: length share and half thickness. */ tuft?: readonly [number, number]; hair?: boolean; stiff?: number; /** Feathers of a bird: half width at the end. */ fan?: number; /** Long curved feathers of a rooster: how many. */ plume?: number };
  /** Wings of a bird: length of one wing and its depth, in metres. */
  wings?: { span: number; chord: number; /** 0 is broad with fingers, 1 long and pointed. */ point?: number };
  /** An elephant's trunk: length and half thickness at both ends. */
  nose?: { length: number; thick: readonly [number, number] };
  /** How far a foot reaches before and behind its place while it is on the ground. Speed follows from it. */
  reach: number;
}

export type CoatPlace = 'trunk' | 'neck' | 'head' | 'legF' | 'legH' | 'tail';
/** Colour of a spot of the coat. `u` runs along the part (rump to chest, down to the foot, to the nose), `v` round it: 0 belly, 0.25 left, 0.5 back, 0.75 right. */
export type CoatPaint = (place: CoatPlace, u: number, v: number, d: AnimalDesign) => string | null;
export type CoatPattern = { kind: 'patches' | 'stripes' | 'spots' | 'rosettes' | 'dapple' | 'saddle'; color: string; seed?: number; /** 0 to 1. */ amount?: number; size?: number };
export interface Coat {
  color: string;
  belly?: string; /** Lower legs. */ points?: string; muzzle?: string; socks?: string; mane?: string; tail?: string; ears?: string;
  /** Wings, and their long feathers. */
  wing?: string; feather?: string;
  /** White mark on the face. */
  mark?: 'blaze' | 'star' | 'bald';
  markColor?: string;
  pattern?: CoatPattern | null;
  /** Your own painting, asked first. Return null for the ordinary coat. */
  paint?: CoatPaint;
}

/** Where a sculpted part sits. It is written in metres in the frame of that bone: +x its left, +y up, +z to the nose, origin at the joint. */
export type BoneName = 'head' | 'jaw' | 'earL' | 'earR' | 'neck' | 'withers' | 'back' | 'hips' | 'tail' | 'footLF' | 'footRF' | 'footLH' | 'footRH';
export interface AnimalPartInfo { design: AnimalDesign; color: string; accent: string; [option: string]: unknown }
export interface AnimalPart {
  on: BoneName;
  sculpt: (s: Sculpt, info: AnimalPartInfo) => void;
  color?: string; accent?: string;
  /** Turns the part about its bone, in radians, for this frame. A fourth number is its size: 0.001 hides it. */
  move?: (o: { frame: number; lag: Vec3 }) => Vec3 | [number, number, number, number];
}
export interface AnimalGear { style: string; color?: string; accent?: string; [option: string]: unknown }

export interface AnimalFace {
  /** Place of the eyes along the face and up its side (0 at the side, 1 on top), and their half height in metres. */
  eye: readonly [place: number, up: number]; eyeSize: number; eyeColor?: string;
  /** Eyes with white round the pupil, which can be read on a dark coat. */
  white?: boolean;
  /** `false` leaves out the line of the mouth. */
  mouth?: false;
  /** How far the eyes face forward: 0.3 for a cow with eyes at the sides, 1 for a cat or a monkey. */
  front?: number;
  brows?: boolean;
  /** Nostrils along the face, and their size. */
  nose?: readonly [place: number, size: number]; noseColor?: string;
  /** Beak: length, half height at its root and how much it is hooked. */
  beak?: { long: number; high: number; hook?: number; /** Half width against the height: 0.72 is a pointed beak, 1.5 the bill of a duck. */ wide?: number; color: string };
  /** Big dark nose tip of dogs and cats: half width. */
  tip?: number;
}

export interface AnimalDesign {
  kind: string;
  /** 1 is a grown animal as given in `build`. */
  size: number;
  build: AnimalBuild;
  coat: Coat;
  face: AnimalFace;
  /** Hair along the neck: height at the poll and at the withers, in metres. `ring` is a lion's. */
  mane?: { high: readonly [number, number]; kind: 'crest' | 'ring' | 'stand' };
  /** Horns, humps, combs and whatever else a kind has, by name. */
  parts?: Record<string, AnimalPart>;
  wear?: AnimalGear[];
}

type Change<T> = T extends readonly unknown[] ? T : T extends (...a: never[]) => unknown ? T : T extends object ? { [K in keyof T]?: Change<T[K]> | null } : T;
/** Changes to a design. Nested parts merge, `null` removes something, and `wear` puts gear on top of what is there. */
export type AnimalChanges = Omit<Change<AnimalDesign>, 'wear'> & { wear?: (string | (AnimalGear & { remove?: boolean }))[] | null };
export type FinishedAnimal = AnimalDesign & { extend: (c: AnimalChanges) => FinishedAnimal };

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);
function deep(a: Plain, b: Plain): Plain {
  const out: Plain = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (v === undefined) continue;
    if (v === null) delete out[k];
    else if (isPlain(v)) out[k] = deep(isPlain(out[k]) ? (out[k] as Plain) : {}, v);
    else out[k] = v;
  }
  return out;
}
const KEYS = ['kind', 'size', 'build', 'coat', 'face', 'mane', 'parts', 'wear'];
const HEX = /^#[0-9a-f]{6}$/i;

/** Lay changes over a design. The first design stays as it is. */
export function mergeAnimal(base: AnimalDesign, changes: AnimalChanges = {}, who = 'extend()'): FinishedAnimal {
  for (const k of Object.keys(changes)) if (!KEYS.includes(k)) {
    const near = nearest(k, KEYS);
    throw new Error(`${who}: "${k}" is not part of an animal.${near ? ` Did you mean "${near}"?` : ''} Use: ${KEYS.join(', ')}`);
  }
  for (const [k, v] of Object.entries(changes.coat ?? {})) if (typeof v === 'string' && k !== 'mark' && !HEX.test(v)) throw new Error(`${who}: coat.${k} "${v}" must be a six-digit colour like "#8a5630"`);
  const { wear, ...rest } = changes;
  const out = deep(base as unknown as Plain, rest as Plain) as unknown as AnimalDesign;
  if (wear === null) out.wear = [];
  else if (wear) {
    out.wear = [...(base.wear ?? [])];
    for (const w of wear) {
      const { remove, ...g } = typeof w === 'string' ? { style: w, remove: false } : w;
      const i = out.wear.findIndex((q) => q.style === g.style);
      if (remove) i >= 0 && out.wear.splice(i, 1);
      else if (i >= 0) out.wear[i] = { ...out.wear[i], ...g };
      else out.wear.push(g);
    }
  }
  Object.defineProperty(out, 'extend', { value: (c: AnimalChanges) => mergeAnimal(out, c), enumerable: false });
  return out as FinishedAnimal;
}

/** Something between two animals: `mixAnimals(HORSE, DONKEY)` is a mule. Sizes are averaged; the coat and extras are those of the first. */
export function mixAnimals(a: AnimalDesign, b: AnimalDesign, k = 0.5): FinishedAnimal {
  const mix = (x: unknown, y: unknown): unknown => {
    if (typeof x === 'number' && typeof y === 'number') return lerp(x, y, k);
    if (Array.isArray(x) && Array.isArray(y) && x.length === y.length) return x.map((v, i) => mix(v, y[i]));
    if (isPlain(x) && isPlain(y)) return Object.fromEntries(Object.entries(x).map(([key, v]) => [key, key in y ? mix(v, y[key]) : v]));
    return x;
  };
  return mergeAnimal({ ...a, size: lerp(a.size, b.size, k), build: mix(a.build, b.build) as AnimalBuild, face: mix(a.face, b.face) as AnimalFace });
}

/** A calf, foal or puppy of the same kind: smaller, with long legs, a short face and big eyes. `age` 0 is newborn, 1 grown. */
export function young(d: AnimalDesign, age = 0.2): FinishedAnimal {
  const k = 1 - clamp(age, 0, 1);
  const b = d.build;
  const fat = 1 - 0.22 * k;
  const ring = ([p, m, h, u, w]: Ring): Ring => [p, m, h * fat, u * fat, w * fat];
  return mergeAnimal({
    ...d,
    size: d.size * (1 - 0.48 * k),
    build: {
      ...b,
      length: b.length * (1 - 0.14 * k),
      trunk: b.trunk.map(ring),
      neck: { ...b.neck, length: b.neck.length * (1 - 0.1 * k), rings: b.neck.rings.map(ring) },
      head: { ...b.head, length: b.head.length * (1 + 0.12 * k), rings: b.head.rings.map(([p, m, h, u, w]): Ring => [p, m, h * (1 + 0.3 * k), u * (1 + 0.3 * k), w * (1 + 0.26 * k)]) },
      ears: { ...b.ears, length: b.ears.length * (1 + 0.25 * k), wide: b.ears.wide * (1 + 0.25 * k) },
      tail: { ...b.tail, length: b.tail.length * (1 - 0.4 * k) },
    },
    face: { ...d.face, eyeSize: d.face.eyeSize * (1 + 0.55 * k) },
    mane: d.mane && { ...d.mane, high: [d.mane.high[0] * (1 - 0.5 * k), d.mane.high[1] * (1 - 0.5 * k)] },
  });
}

/** Value of a part's rings at a place: middle, half width, up and down. Smooth between the rings. */
export function ringAt(rings: readonly Ring[], place: number): [number, number, number, number] {
  const n = rings.length;
  let i = 0;
  while (i < n - 2 && rings[i + 1][0] < place) i++;
  const [a, b] = [rings[i], rings[Math.min(n - 1, i + 1)]];
  const h = Math.max(1e-6, b[0] - a[0]);
  const t = clamp((place - a[0]) / h, 0, 1);
  const out: number[] = [];
  for (let k = 1; k < 5; k++) {
    const slope = (j: number): number => {
      if (j <= 0 || j >= n - 1) return j <= 0 ? (rings[1][k] - rings[0][k]) / (rings[1][0] - rings[0][0]) : (rings[n - 1][k] - rings[n - 2][k]) / (rings[n - 1][0] - rings[n - 2][0]);
      const s0 = (rings[j][k] - rings[j - 1][k]) / (rings[j][0] - rings[j - 1][0]);
      const s1 = (rings[j + 1][k] - rings[j][k]) / (rings[j + 1][0] - rings[j][0]);
      return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
    };
    const [t2, t3] = [t * t, t * t * t];
    out.push((2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * slope(i + 1));
  }
  return out as [number, number, number, number];
}

// ------------------------------------------------------------------ the coat

/** Soft lumps, the same for the same seed. Goes round `v` without a seam. */
function lumps(seed: number, n: number, uSize: number): { u: number; v: number; r: number }[] {
  const r = seeded(seed * 7919 + 13);
  return Array.from({ length: n }, (_, i) => ({ u: (i + 0.15 + r() * 0.7) / n, v: r(), r: uSize * (0.6 + r() * 0.8) }));
}
const lumpCache = new Map<string, { u: number; v: number; r: number }[]>();
const lumpsOf = (seed: number, n: number, size: number) => {
  const key = `${seed}|${n}|${size}`;
  let v = lumpCache.get(key);
  if (!v) lumpCache.set(key, (v = lumps(seed, n, size)));
  return v;
};
const round = (v: number) => v - Math.floor(v + 0.5);
/** Is this spot part of the pattern? */
function inPattern(p: CoatPattern, place: CoatPlace, u: number, v: number): boolean {
  const seed = (p.seed ?? 1) + ({ trunk: 0, neck: 11, head: 23, legF: 37, legH: 41, tail: 53 })[place];
  const amount = p.amount ?? 0.5;
  const size = p.size ?? 1;
  const wob = Math.sin(u * 23 + seed) * 0.012 + Math.sin(v * 31 + seed * 2) * 0.014 + Math.sin(u * 61 + v * 40) * 0.006;
  if (p.kind === 'stripes') {
    // Rings that start at the back, taper toward the belly and are a little crooked.
    const n = ({ trunk: 9, neck: 5, head: 5, legF: 7, legH: 8, tail: 7 })[place] / size;
    const down = Math.abs(round(v - 0.5)) * 2;
    const x = u * n + Math.sin(v * 9 + seed) * 0.16 + Math.sin(v * 21 + u * 5) * 0.07 + (v > 0.5 ? 0.1 : 0);
    const wide = (0.1 + 0.24 * amount) * (1 - 0.62 * down ** 1.6) * (0.8 + 0.35 * Math.sin(Math.floor(x) * 5.1 + seed));
    return Math.abs(round(x)) < wide && down < 0.94;
  }
  if (p.kind === 'saddle') return place === 'trunk' ? Math.abs(round(v - 0.5)) < 0.17 + 0.05 * Math.sin(u * 9) + wob : place === 'neck' || place === 'tail' ? Math.abs(round(v - 0.5)) < 0.12 + wob : false;
  const spots = p.kind === 'spots' || p.kind === 'rosettes' || p.kind === 'dapple';
  if (spots && place === 'head') return false;
  const n = spots ? Math.round((place === 'trunk' ? 46 : 16) * (0.5 + amount) / size) : place === 'trunk' ? Math.round(3 + amount * 4) : 1 + (seed % 2);
  if (!spots && place === 'head') return u < 0.62 && Math.abs(round(v - 0.5)) < 0.36 + wob && Math.abs(round(v - 0.5)) > 0.05 + wob * 0.5;
  if (!spots && (place === 'legF' || place === 'legH')) return u < 0.3 + 0.1 * Math.sin(seed) + wob * 2;
  const r = (spots ? 0.026 : 0.15 + 0.07 * amount) * size;
  for (const q of lumpsOf(seed, n, r)) {
    const d = Math.hypot(u - q.u, round(v - q.v) * (place === 'trunk' ? 0.95 : 0.7)) + (spots ? wob * 0.3 : wob * 1.6);
    if (d < q.r) return p.kind !== 'rosettes' || d > q.r * 0.45;
  }
  return false;
}

/** The colour of the coat at a spot. */
export function coatColor(d: AnimalDesign, place: CoatPlace, u: number, v: number): string {
  const c = d.coat;
  const own = c.paint?.(place, u, v, d);
  if (own) return own;
  const top = Math.abs(round(v - 0.5)) * 2;
  const wob = Math.sin(v * 25 + u * 9) * 0.02;
  if (place === 'head' && c.mark) {
    const wide = c.mark === 'blaze' ? 0.05 + 0.05 * Math.abs(u - 0.45) : c.mark === 'bald' ? 0.2 : Math.abs(u - 0.33) < 0.07 ? 0.1 * (1 - Math.abs(u - 0.33) / 0.07) : 0;
    if (top < wide * 2 + wob * 0.4 && u > (c.mark === 'star' ? 0.2 : 0.24) && u < 0.98) return c.markColor ?? '#fbf6ee';
  }
  if (place === 'head' && c.muzzle && u > 0.8 + wob + 0.05 * Math.cos(v * 2 * Math.PI)) return c.muzzle;
  if ((place === 'legF' || place === 'legH') && c.socks && u > 0.74 + wob) return c.socks;
  if (c.pattern && inPattern(c.pattern, place, u, v)) return c.pattern.color;
  if ((place === 'legF' || place === 'legH') && c.points && u > 0.5 + wob) return c.points;
  if (place === 'tail' && c.tail) return c.tail;
  if (c.belly && top > (place === 'trunk' ? 0.76 : place === 'head' || place === 'neck' ? 0.72 : 2) + wob) return c.belly;
  return c.color;
}

/** The face fields are those of the people, so moods, blinking and talking work the same way. */
export type AnimalFaceState = Pose['face'];
