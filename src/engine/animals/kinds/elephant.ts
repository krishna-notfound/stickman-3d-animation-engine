/** Elephants: the Indian one with small ears and a high head, the African one with ears like Africa, and a calf. */
import type { AnimalPose } from '../pose.ts';
import type { Point } from '../creature.ts';
import { mergeAnimal, ringAt, young, type AnimalChanges, type AnimalPart } from '../design.ts';
import { Hoofed } from '../families.ts';
import { defineGait } from '../gaits.ts';
import { onBone, spin } from '../pose.ts';
import { add, lerp, lerp3, mul, norm, ramp, sub, type Vec3 } from '../../math.ts';
import { tone } from '../../solid/sculpt.ts';
import { bothSides, legs, through } from './bits.ts';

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
    ...legs({ hip: 1.82, withers: 1.86, foot: 0.2, bendF: 0.002, bendH: 0.006 }),
    foreThick: [0.3, 0.2, 0.17, 0.185], hindThick: [0.36, 0.215, 0.175, 0.185],
    foot: { kind: 'pad', size: 0.215, high: 0.2 },
    neck: { at: [0.1, 0.12], length: 0.55, angle: 0.3, arch: 0, rings: [[0, 0, 0.44, 0.44, 0.5], [0.5, 0, 0.4, 0.4, 0.44], [1, 0, 0.36, 0.34, 0.38]] },
    head: {
      length: 0.78, angle: 0.95,
      rings: [[-0.3, 0.02, 0.18, 0.16, 0.2], [-0.12, 0.05, 0.34, 0.3, 0.36], [0.2, 0.03, 0.38, 0.32, 0.38], [0.5, 0.01, 0.31, 0.25, 0.3], [0.78, 0, 0.24, 0.2, 0.2], [1, 0, 0.19, 0.18, 0.17], [1.06, 0, 0.16, 0.15, 0.14]],
      jaw: [0.32, 0.86, 0.13],
    },
    ears: { at: [-0.1, 0.8], length: 0.74, wide: 0.4, up: -2.45, out: 0.75, shape: 'fan' },
    tail: { length: 1.0, angle: 1.35, curl: 0.15, thick: [0.06, 0.035, 0.025], tuft: [0.2, 0.06] },
    nose: { length: 1.55, thick: [0.185, 0.07] },
    reach: 0.42,
  },
  coat: { color: '#8d929f', belly: '#9aa0ad', tail: '#4c4e59', ears: '#868b99' },
  face: { eye: [0.42, 0.3], eyeSize: 0.068, brows: true, white: true, front: 0.7 },
  parts: { domes: domes('#8d929f'), tusks: tusks(0.5) },
});

export const AFRICAN_ELEPHANT = ELEPHANT.extend({
  kind: 'african elephant', size: 1.12,
  build: { ears: { length: 1.1, wide: 0.66, out: 0.9, up: -2.35 }, trunk: ELEPHANT.build.trunk.map(([p, m, h, u, d], i) => [p, m + (i > 2 && i < 5 ? -0.07 : 0.03), h, u, d] as const) },
  coat: { color: '#8a8480', belly: '#98918c', ears: '#807a77', tail: '#4b4644' },
  parts: { domes: null, tusks: tusks(0.78, 0.06) },
});

export const ELEPHANT_CALF = young(ELEPHANT, 0.12).extend({ kind: 'elephant calf', coat: { color: tone('#8d929f', 0.12), belly: '#aab0bd', ears: '#969ba9' }, parts: { tusks: null, domes: domes(tone('#8d929f', 0.12)) } });

/** The walk of something heavy: long, level, the feet just off the ground. */
defineGait('plod', { liftF: 0.055, liftH: 0.04, bob: [2, 0.006, 0.1], nod: [2, 0.035, 0.42], roll: 0.035 }, 'walk');
defineGait('hurry', { liftF: 0.085, liftH: 0.06 }, 'amble');
const JOINTS = 11;
interface NoseMove { t: number; in: number; until: number; out: number; /** A point for the tip, or how far it curls up: 1 is over the head. */ to?: (f: number) => Vec3; curl?: number }

/** Elephants do with the trunk what others do with the mouth, and flap their ears to keep cool. */
export class Elephant extends Hoofed {
  static design: AnimalChanges = ELEPHANT;
  voice = 'trumpet';
  energy = 0.6;
  gaits: Hoofed['gaits'] = { walk: 'plod', trot: 'hurry', canter: 'hurry', run: 'hurry' };
  private nose: NoseMove[] = [];

  /** Bring the tip of the trunk to a point and keep it there until `until`. */
  reachTo(p: Point, t: number, o: { frames?: number; until?: number; out?: number } = {}): this {
    this.nose.push({ t, in: o.frames ?? 18, until: o.until ?? Infinity, out: o.out ?? 18, to: this.pointOf(p) });
    return this.touch();
  }
  /** Raise and curl the trunk: 1 is over the head, 0.5 straight ahead. */
  curlNose(t: number, until: number, high = 1): this {
    this.nose.push({ t, in: 14, until, out: 16, curl: high });
    return this.touch();
  }
  /** Tip of the trunk at a frame: hang things there that it holds. */
  noseTip(t: number): Vec3 {
    const n = this.pose(t).nose!;
    return n[n.length - 1];
  }
  /** Pick something up with the trunk. From `grab` on, draw the thing at `at(f)`. */
  take(p: Point, t: number, o: { until?: number } = {}): { grab: number; at: (f: number) => Vec3 } {
    const grab = t + 20;
    const line = this.pose(grab).nose!;
    const far = Math.hypot(...sub(this.pointOf(p)(grab), line[0])) - this.look.build.nose!.length * this.size;
    if (far > 0) this.problems.push(`take at frame ${t}: the trunk is ${far.toFixed(2)} m too short. Walk closer first.`);
    this.reachTo(p, t, { frames: 18, until: grab + 4 });
    this.curlNose(grab + 4, o.until ?? Infinity, 0.42);
    this.note('take', t, grab);
    return { grab, at: (f) => this.noseTip(f) };
  }
  /** From the trunk into the mouth. */
  private mouth = (f: number): Vec3 => {
    const p = this.posing ?? this.pose(f);
    return onBone(p.head, 0, -0.3 * p.size, 0.56 * p.build.head.length * p.size);
  };
  private posing: AnimalPose | null = null;
  graze(t: number, until: number): number {
    for (let f = t; f + 70 <= until; f += 76) this.eat(() => this.before(f + 20, 0.7), f, f + 70);
    this.note('graze', t, until);
    return until;
  }
  eat(p: Point, t: number, until: number): number {
    this.reachTo(p, t, { frames: 18, until: t + 26, out: 14 });
    this.reachTo(this.mouth, t + 30, { frames: 16, until: until - 12, out: 12 });
    this.pulse('jaw', t + 38, 0.35, 8, 2, 8);
    for (let f = t + 56; f < until; f += 10) this.pulse('jaw', f, 0.16, 4, 0, 5);
    this.note('eat', t, until);
    return until;
  }
  drink(t: number, until: number, p?: Point): number {
    return this.eat(p ?? (() => this.before(t, 0.75)), t, until);
  }
  /** Raise the trunk and call. */
  trumpet(t: number): number {
    this.curlNose(t, t + 34, 1).pulse('earOut', t, 0.75, 8, 24, 12);
    return this.call(t + 4, { kind: 'trumpet', frames: 40, loud: 1.1 });
  }
  /** Blow water: draw drops from `at(f)` along `dir(f)` between the two frames. */
  spray(t: number, target?: Point): { from: number; until: number; end: number; at: (f: number) => Vec3; dir: (f: number) => Vec3 } {
    this.curlNose(t, t + 44, target ? 0.55 : 1.12);
    if (target) this.lookAt(target, t);
    this.sounds.push({ frame: t + 16, kind: 'spray', until: t + 44 });
    this.note('spray', t, t + 60);
    return { from: t + 16, until: t + 44, end: t + 60, at: (f) => this.noseTip(f), dir: (f) => { const n = this.pose(f).nose!; return norm(sub(n[n.length - 1], n[n.length - 3])); } };
  }
  /** Fan with the ears. */
  flap(t: number, times = 3): number {
    for (let i = 0; i < times; i++) this.pulse('earOut', t + i * 16, 0.6, 7, 0, 8);
    this.note('flap', t, t + times * 16);
    return t + times * 16;
  }

  protected noseLine(t: number, pose: AnimalPose): Vec3[] {
    const b = this.look.build;
    const z = this.size;
    const H = pose.head;
    const [m] = ringAt(b.head.rings, 0.92);
    const root = onBone(H, 0, m * z, 0.9 * b.head.length * z);
    const step = (b.nose!.length * z) / (JOINTS - 1);
    const down = Math.asin(Math.max(-1, Math.min(1, -H.z[1])));
    // How the trunk hangs by itself, and how far it is curled up.
    let curl = 0;
    for (const q of this.nose) if (q.curl !== undefined) curl = lerp(curl, q.curl, ramp(t, q.t, q.t + q.in) * (1 - ramp(t, q.until, q.until + q.out)));
    const sway = 0.09 * Math.sin(t * 0.045 + this.seed) + 0.05 * Math.sin(t * 0.11 + this.seed * 3);
    const shape = (c: number): Vec3[] => {
      const line = [root];
      let dir = H.z;
      let a = down;
      for (let i = 1; i < JOINTS; i++) {
        const q = i / (JOINTS - 1);
        // At rest it falls straight and turns forward at the tip. Curled, it runs ahead, up, and back over the head.
        const hang = q < 0.7 ? 1.5 : 1.5 - (q - 0.7) * 3.4;
        const want = lerp(hang, 0.75 - 3.5 * c * q ** 0.8, Math.min(1, c * 2.2));
        a = lerp(a, want, 0.62);
        const flat = norm([H.z[0], 0, H.z[2]]);
        const f = spin(flat, [0, 1, 0], sway * q * (1 - 0.6 * Math.min(1, c)));
        dir = [f[0] * Math.cos(a), -Math.sin(a), f[2] * Math.cos(a)];
        line.push(add(line[i - 1], mul(dir, step)));
      }
      return line;
    };
    let line = shape(Math.max(0, curl));
    this.posing = pose;
    for (const q of this.nose) {
      if (!q.to || t <= q.t || t >= q.until + q.out) continue;
      const w = ramp(t, q.t, q.t + q.in) * (1 - ramp(t, q.until, q.until + q.out));
      const tip = line[JOINTS - 1];
      const goal = q.to(t);
      const at = lerp3(tip, goal, w);
      // Round the obstacle of its own chin: the way leads a little forward.
      const ahead = Math.sin(Math.PI * w) * 0.22 * b.nose!.length * z;
      const target = add(at, mul(norm([H.z[0], 0, H.z[2]]), ahead));
      const p = line.map((v) => [...v] as Vec3);
      for (let n = 0; n < 14; n++) {
        p[JOINTS - 1] = target;
        for (let i = JOINTS - 2; i >= 0; i--) p[i] = add(p[i + 1], mul(norm(sub(p[i], p[i + 1])), step));
        p[0] = root;
        for (let i = 1; i < JOINTS; i++) p[i] = add(p[i - 1], mul(norm(sub(p[i], p[i - 1])), step));
      }
      line = p;
    }
    this.posing = null;
    const thick = b.nose!.thick;
    return line.map((p, i) => [p[0], Math.max(p[1], this.ground(p[0], p[2]) + lerp(thick[0], thick[1], i / (JOINTS - 1)) * z + 0.005 * z), p[2]]);
  }
}
export class AfricanElephant extends Elephant { static design: AnimalChanges = AFRICAN_ELEPHANT; }
export class ElephantCalf extends Elephant { static design: AnimalChanges = ELEPHANT_CALF; energy = 1.2; }
