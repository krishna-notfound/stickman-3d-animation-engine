/** More birds: duck, duckling, owl, and the peacock that opens its train. */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { tone } from '../../solid/sculpt.ts';
import { mergeAnimal, type AnimalChanges, type AnimalPart, type Ring } from '../design.ts';
import { defineGear } from '../gear.ts';
import type { Hoop, Loft, LoftPaint } from '../loft.ts';
import { boneAt, cross, onBone, type AnimalPose, type Bone } from '../pose.ts';
import { Bird } from '../bird.ts';
import { HEN, PIGEON } from './birds.ts';

/** Skin between the toes. */
const web = (color: string): AnimalPart => ({
  on: 'footLH', color,
  sculpt: (s, i) => {
    const r = i.design.build.foot.size * 1.05;
    s.slab((u, v) => { const a = (u - 0.5) * 1.35; return [Math.sin(a) * r * v, 0.0045, Math.cos(a) * r * v]; }, (u, v) => { const a = (u - 0.5) * 1.35; return [Math.sin(a) * r * v, 0.0008, Math.cos(a) * r * v]; }, { color: i.color, ink: 0.4 }, 8, 3);
  },
});

export const DUCK = mergeAnimal(HEN, {
  kind: 'duck', size: 1.12,
  build: {
    hip: 0.13, withers: 0.14, length: 0.15, track: [0.042, 0.042],
    trunk: [[-0.95, 0.06, 0.012, 0.012, 0.012], [-0.7, 0.036, 0.045, 0.034, 0.034], [-0.25, 0.01, 0.08, 0.056, 0.066], [0.25, 0, 0.093, 0.062, 0.078], [0.7, 0, 0.09, 0.062, 0.08], [1.05, 0.004, 0.07, 0.054, 0.068], [1.28, 0.01, 0.042, 0.038, 0.044], [1.38, 0.012, 0.016, 0.018, 0.018]],
    hind: { thigh: 0.045, shin: 0.055, cannon: 0.034 }, foot: { size: 0.044, high: 0.018, color: '#f08a2c' },
    neck: { at: [0.03, 0.02], length: 0.15, angle: 1.25, arch: 0.12, rings: [[0, 0, 0.052, 0.046, 0.05], [0.35, 0, 0.034, 0.032, 0.034], [0.75, 0, 0.028, 0.027, 0.028], [1, 0, 0.028, 0.027, 0.028]] },
    head: { length: 0.082 }, tail: { length: 0.06, angle: -0.75, fan: 0.03 }, wings: { span: 0.25, chord: 0.11, point: 0.6 }, reach: 0.048,
  },
  coat: { color: '#fbf7ee', belly: '#ffffff', points: '#f08a2c', wing: '#f3ede0', feather: '#ddd3c0', tail: '#f3ede0' },
  face: { eye: [0.42, 0.34], eyeSize: 0.0125, beak: { long: 0.056, high: 0.0125, hook: -0.1, wide: 2.1, color: '#f5a02e' } },
  parts: { webL: web('#f08a2c'), webR: { ...web('#f08a2c'), on: 'footRH' } },
});
/** Mallard drake: green head, white ring, brown chest. */
export const DRAKE: AnimalChanges['coat'] = {
  color: '#b9b2a8', belly: '#d8d2c8', wing: '#8d8074', feather: '#3f6fb0', tail: '#3a3335',
  paint: (place, u) => (place === 'head' ? '#23704f' : place === 'neck' ? (u > 0.5 ? '#23704f' : u > 0.38 ? '#fbf7ee' : '#7a4a33') : place === 'trunk' && u > 0.8 ? '#7a4a33' : null),
};
export const DUCKLING = DUCK.extend({
  kind: 'duckling', size: 0.5,
  build: { neck: { length: 0.075 }, head: { length: 0.11, rings: HEN.build.head.rings.map(([p, m, h, u, d]): Ring => [p, m, h * 1.65, u * 1.65, d * 1.65]) }, wings: { span: 0.13 }, tail: { length: 0.035 } },
  coat: { color: '#ffd84d', belly: '#ffe67f', wing: '#f6c63a', feather: '#eab52e', tail: '#f0bf35' }, face: { eyeSize: 0.019, beak: { long: 0.05 } },
});

export const OWL = PIGEON.extend({
  kind: 'owl', size: 1.35,
  build: {
    hip: 0.12, withers: 0.178, length: 0.078, hind: { thigh: 0.04, shin: 0.045, cannon: 0.034 },
    trunk: [[-1.0, 0.02, 0.014, 0.014, 0.014], [-0.7, 0.01, 0.05, 0.04, 0.04], [-0.1, 0, 0.078, 0.066, 0.066], [0.6, 0, 0.088, 0.07, 0.078], [1.2, 0, 0.082, 0.064, 0.074], [1.7, 0, 0.062, 0.05, 0.056], [1.95, 0, 0.03, 0.028, 0.03]],
    neck: { at: [0.012, 0.03], length: 0.05, angle: 1.35, arch: 0, rings: [[0, 0, 0.07, 0.06, 0.064], [0.5, 0, 0.068, 0.06, 0.064], [1, 0, 0.066, 0.06, 0.062]] },
    head: { length: 0.085, angle: 0, rings: [[-0.75, 0, 0.022, 0.022, 0.022], [-0.6, 0.002, 0.052, 0.046, 0.046], [-0.15, 0.006, 0.08, 0.068, 0.062], [0.35, 0.006, 0.084, 0.07, 0.064], [0.72, 0.003, 0.074, 0.06, 0.056], [0.92, 0, 0.055, 0.044, 0.042], [0.98, 0, 0.026, 0.022, 0.022]] },
    tail: { length: 0.09, angle: 0.25, fan: 0.035 }, wings: { span: 0.34, chord: 0.15, point: 0.1 }, foot: { size: 0.026, color: '#e0b05a' },
  },
  coat: {
    color: '#9a6b42', belly: '#ecd6b0', points: '#d8b98a', wing: '#80552f', feather: '#5d3b22', tail: '#6d4728', ears: '#80552f',
    paint: (place, u, v) => {
      const d = Math.min(Math.abs(v - 0.5), 0.5);
      if (place === 'head') return u > 0.82 ? '#f3e2c2' : null;
      if (place === 'trunk' && d > 0.24) return Math.abs(((u * 9 + (Math.floor(v * 22) % 2) * 0.5) % 1) - 0.5) < 0.17 && Math.abs(((v * 22) % 1) - 0.5) < 0.27 ? '#80552f' : '#ecd6b0';
      return null;
    },
  },
  face: { eye: [0.83, 0.42], eyeSize: 0.0225, white: true, front: 4, brows: true, eyeColor: '#1a1216', beak: { long: 0.024, high: 0.012, hook: 1, color: '#e9b03f' } },
  parts: {
    tufts: { on: 'head', color: '#80552f', sculpt: (s, i) => { for (const k of [1, -1]) s.tube([[k * 0.042, 0.055, 0.035], [k * 0.06, 0.082, 0.03], [k * 0.074, 0.108, 0.018]], (t) => 0.017 * (1 - 0.8 * t), { color: i.color }, { sides: 7 }); } },
  },
});

/** How far the train is open: the tail lifted high opens it. */
const openOf = (pose: AnimalPose): number => {
  const d = norm(sub(pose.tail[pose.tail.length - 1], pose.tail[0]));
  const x = clamp((d[1] + 0.05) / 0.75, 0, 1);
  return x * x * (3 - 2 * x);
};
defineGear('train', {
  about: 'the long feathers of a peacock, which open when the tail is lifted', color: '#2f8f5b', accent: '#e2b13c',
  draw: (o: Loft, pose, g) => {
    const z = pose.size;
    const open = openOf(pose);
    const root = pose.tail[0];
    const dir = norm(sub(pose.tail[pose.tail.length - 1], root));
    const x = pose.hips.x;
    const face = norm(cross(x, dir));
    const paint = (color: string, ink = 0.6): LoftPaint => ({ color, ink });
    for (const [row, n, long] of [[0, 15, 0.92], [1, 12, 0.62]] as const) for (let i = 0; i < n; i++) {
      const s = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
      const a = s * lerp(0.07, 1.62, open);
      const len = long * z * (1 - 0.1 * s * s * open) * (1 + 0.05 * (i % 2));
      const out = norm(add(mul(dir, Math.cos(a)), mul(x, Math.sin(a))));
      // Closed feathers lie on each other and sag to the ground; the open wheel leans a little forward at its rim.
      const lift = (row ? 0.014 : 0) * z + (1 - open) * 0.012 * z * (1 - s * s);
      const at = (q: number): Vec3 => {
        const p = add(add(root, mul(out, len * q)), add(mul(face, lift - open * 0.1 * len * q * q), mul(pose.lag, 0.25 * q * q)));
        p[1] -= (1 - open) * 0.12 * len * q * q;
        p[1] = Math.max(p[1], (pose.legs[0]?.floor ?? pose.root[1]) + (0.012 + (row ? 0.012 : 0) + (1 - s * s) * 0.01) * z);
        return p;
      };
      const side = norm(cross(face, out));
      const w = lerp(0.6, 1, open);
      const blade = (q: number, half: number): Hoop => ({ c: at(q), x: mul(side, half * w * z), u: mul(face, 0.005 * z) });
      o.tube([blade(0.05, 0.008), blade(0.35, 0.014), blade(0.62, 0.028), blade(0.8, 0.058), blade(0.92, 0.062), blade(1, 0.028)], 6, paint((i + row) % 2 ? g.color : tone(g.color, 0.16)));
      const eye = (r: number, color: string, up: number, q: number) => {
        const B: Bone = boneAt(add(at(q), mul(face, up * z)), face, out);
        o.ball(B, r * 0.82 * w * z, r * z, 0.004 * z, { color, ink: 0 }, 9, 3);
        o.ball({ ...B, at: add(at(q), mul(face, -up * z)) }, r * 0.82 * w * z, r * z, 0.004 * z, { color: tone(color, -0.25), ink: 0 }, 7, 3);
      };
      eye(0.042, g.accent, 0.004, 0.88);
      eye(0.028, '#2b7fd0', 0.007, 0.89);
      eye(0.014, '#1d2350', 0.01, 0.9);
    }
  },
});
export const PEACOCK = mergeAnimal(HEN, {
  kind: 'peacock', size: 1.75,
  build: {
    neck: { length: 0.2, angle: 1.22, arch: 0.08, rings: [[0, 0, 0.058, 0.05, 0.056], [0.35, 0, 0.038, 0.034, 0.038], [0.75, 0, 0.026, 0.025, 0.026], [1, 0, 0.025, 0.024, 0.025]] },
    head: { length: 0.066 }, tail: { length: 0.09, angle: 0.3, curl: 0, fan: 0.03 }, hind: { thigh: 0.065, shin: 0.085, cannon: 0.075 }, hip: 0.19, withers: 0.225, foot: { color: '#a08a78' }, wings: { span: 0.27, chord: 0.12, point: 0.2 },
  },
  coat: { color: '#2467c4', belly: '#1d57ab', points: '#a08a78', wing: '#c9a878', feather: '#8a5f3a', tail: '#7a5a3a', paint: (place, u) => (place === 'trunk' && u < 0.55 ? '#2f8f5b' : place === 'head' && u > 0.42 && u < 0.62 ? '#f3f0ea' : null) },
  face: { eyeSize: 0.0105, beak: { long: 0.027, high: 0.0095, color: '#cfc4b4' } },
  parts: {
    comb: null as never, wattle: null as never,
    crest: { on: 'head', color: '#2467c4', accent: '#2fb0a0', sculpt: (s, i) => { for (const k of [-2, -1, 0, 1, 2]) { const e: Vec3 = [k * 0.004, 0.082 - 0.003 * k * k, 0.002 - k * 0.011]; s.tube([[0, 0.028, 0.012], [e[0] * 0.5, 0.055, 0.008 - k * 0.005], e], 0.0022, { color: i.color, ink: 0.3 }, { sides: 5 }); s.ball(e, [0.0045, 0.0075, 0.0065], { color: i.accent, ink: 0.5 }, { detail: 8 }); } } },
  },
  wear: ['train'],
});

export class Duck extends Bird { static design: AnimalChanges = DUCK; static coats = { white: {}, mallard: DRAKE, brown: { color: '#a07a52', belly: '#c9a77c', wing: '#7d5c3c', feather: '#5b412b', tail: '#7d5c3c' } }; voice = 'quack'; beat = 4; airSpeed = 0.22; nods = false; }
export class Duckling extends Duck { static design: AnimalChanges = DUCKLING; voice = 'cheep'; energy = 1.6; }
export class Owl extends Bird { static design: AnimalChanges = OWL; voice = 'hoot'; beat = 11; airSpeed = 0.18; glide = 0.4; nods = false; }
export class Peacock extends Bird {
  static design: AnimalChanges = PEACOCK;
  static coats = { blue: {}, white: { color: '#fbf8f0', belly: '#ffffff', wing: '#f0e9dc', feather: '#ddd3c2', tail: '#f0e9dc', paint: null as never } };
  voice = 'mew';
  beat = 7;
  /** Open the train and let it tremble, until a frame. Returns the frame when it is closed again. */
  display(t: number, until: number): number {
    this.pulse('tail', t, 1.75, 22, until - t - 22, 20);
    for (let f = t + 34; f < until - 24; f += 46) this.pulse('shake', f, 0.12, 5, 18, 6);
    this.note('display', t, until + 20);
    return until + 20;
  }
}
export const MORE_BIRDS = { duck: Duck, duckling: Duckling, owl: Owl, peacock: Peacock };
