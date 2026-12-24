/** Animals without legs: a snake whose body follows the track of its head, a cobra that rises, and fish. */
import { add, clamp, forwardOf, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { mergeAnimal, ringAt, type AnimalChanges, type AnimalPart } from '../design.ts';
import { defineGait, type LegName } from '../gaits.ts';
import { Walker } from '../quadruped.ts';
import { boneAt, cross, onBone, turnBone, type AnimalPose, type Station } from '../pose.ts';
import { plate } from './bits.ts';

defineGait('slither', { down: 0.5, frames: 34, liftF: 0, liftH: 0, bob: [1, 0, 0], rock: [1, 0, 0], flex: [1, 0, 0], nod: [1, 0, 0], roll: 0, neck: 0, face: 0, start: 10 });
defineGait('swim', { down: 0.5, frames: 26, liftF: 0, liftH: 0, bob: [1, 0, 0], rock: [1, 0, 0], flex: [1, 0, 0], nod: [1, 0, 0], roll: 0, neck: 0, face: 0, start: 10 });

const NO_LEGS = {
  track: [0.02, 0.02] as const, fore: { blade: 0.01, arm: 0.01, cannon: 0.01 }, hind: { thigh: 0.01, shin: 0.01, cannon: 0.01 },
  foreThick: [0.001, 0.001, 0.001, 0.001] as const, hindThick: [0.001, 0.001, 0.001, 0.001] as const, foot: { kind: 'hoof' as const, size: 0.02, high: 0.01 },
};
/** A forked tongue that comes out now and then. */
const tongue: AnimalPart = {
  on: 'head', color: '#d5342e',
  sculpt: (s, i) => { for (const k of [1, -1]) s.tube([[0, -0.009, 0.095], [0, -0.009, 0.15], [k * 0.011, -0.006, 0.175]], 0.0034, { color: i.color, ink: 0.35 }, { sides: 5 }); },
  move: ({ frame }) => { const c = frame % 74; return [0, 0, 0, c < 16 && c % 8 < 5 ? 1 : 0.001]; },
};
export const SNAKE = mergeAnimal({
  kind: 'snake', size: 1,
  build: {
    ...NO_LEGS, hip: 0.04, withers: 0.04, length: 1.35, reach: 0.16,
    trunk: [[0, 0, 0.00465, 0.00465, 0.00465], [0.08, 0, 0.01395, 0.01395, 0.01395], [0.3, 0, 0.03255, 0.031, 0.031], [0.6, 0, 0.0434, 0.0403, 0.0403], [0.85, 0, 0.03875, 0.0372, 0.0372], [1, 0, 0.02945, 0.0279, 0.0279]],
    neck: { at: [0, 0], length: 0.22, angle: 0, arch: 0, rings: [[0, 0, 0.02945, 0.0279, 0.0279], [0.5, 0, 0.02713, 0.02635, 0.02635], [1, 0, 0.0279, 0.02635, 0.02635]] },
    head: { length: 0.115, angle: 0, rings: [[-0.3, 0, 0.0186, 0.0186, 0.0186], [-0.05, 0, 0.0341, 0.02945, 0.02635], [0.3, 0.001, 0.0465, 0.0341, 0.0279], [0.65, 0, 0.03875, 0.0279, 0.02325], [0.93, -0.001, 0.02635, 0.01705, 0.01705], [1.02, -0.002, 0.0124, 0.0093, 0.0093]], jaw: [0.2, 0.95, 0.014] },
    ears: { at: [0, 0.5], length: 0.01, wide: 0.005, up: 1, out: 0, shape: 'none' },
    tail: { length: 0, angle: 0, curl: 0, thick: [0.003, 0.003, 0.003] },
  },
  coat: { color: '#6fae45', belly: '#e9e2a0', paint: (place, u, v) => { const d = Math.abs(v - 0.5); return place === 'trunk' && d < 0.2 ? (Math.abs(((u * 15) % 1) - 0.5) + d * 1.5 < 0.36 ? '#3f7a2c' : null) : null; } },
  face: { eye: [0.5, 0.45], eyeSize: 0.0155, white: true, front: 0.7, brows: false, nose: [0.93, 0.0032] },
  parts: { tongue },
});
export const COBRA = SNAKE.extend({
  kind: 'cobra', size: 1.15,
  build: { neck: { length: 0.36, rings: [[0, 0, 0.031, 0.0279, 0.0279], [0.3, 0, 0.0372, 0.0248, 0.0248], [0.52, 0, 0.0961, 0.0186, 0.0186], [0.7, 0, 0.1178, 0.01705, 0.01705], [0.86, 0, 0.0806, 0.02015, 0.02015], [1, 0, 0.0341, 0.0248, 0.0248]] } },
  coat: { color: '#8a6238', belly: '#efd9a6', paint: (place, u, v) => { const d = Math.abs(v - 0.5); if (place === 'neck' && d < 0.25 && Math.abs(Math.hypot((u - 0.7) * 3.2, (d - 0.085) * 7) - 0.36) < 0.11) return '#f6e9c4'; return place === 'trunk' && d < 0.3 && Math.abs(((u * 11) % 1) - 0.5) < 0.12 ? '#6b4826' : null; } },
});

export class Snake extends Walker {
  static design: AnimalChanges = SNAKE;
  protected legs: readonly LegName[] = [];
  gaits: Walker['gaits'] = { walk: 'slither', trot: 'slither', canter: 'slither', run: 'slither' };
  voice = 'hiss';
  /** How high the front is held at rest: 0 on the ground, 1 upright. */
  proud = 0.12;

  /** Rise like a cobra before a flute. Returns the frame when it is up. */
  riseUp(t: number, until = Infinity, high = 1): number {
    this.pulse('front', t, -high, 18, Number.isFinite(until) ? until - t - 18 : 1e6, 16);
    this.note('rise', t, t + 18);
    return t + 18;
  }
  /** Sway from side to side, risen. */
  sway(t: number, until: number, wide = 0.5): number {
    for (let f = t, k = 1; f + 40 <= until + 1; f += 40, k = -k) this.pulse('side', f, wide * k, 20, 0, 20);
    this.note('sway', t, until);
    return until;
  }
  /** Shoot forward with open mouth. The bite is at `hit`. */
  strike(t: number): { hit: number; end: number } {
    this.pulse('front', t, -0.25, 8, 2, 4).pulse('front', t + 10, 0.35, 4, 3, 14).pulse('shift', t + 10, 0.16, 4, 3, 14).pulse('jaw', t + 8, 0.9, 4, 3, 5);
    this.note('strike', t, t + 32);
    return { hit: t + 14, end: t + 32 };
  }
  private way: number[] = [];
  protected touch(): this {
    this.way = [];
    return super.touch();
  }
  /** How far it has crept until a frame, in metres. Waves driven by this stand still when the snake does. */
  private crept(t: number): number {
    if (t <= 0) return 0;
    const w = this.way;
    if (!w.length) w.push(0);
    for (let i = w.length; i <= Math.ceil(t); i++) {
      const [p, q] = [this.placeAt(i - 1), this.placeAt(i)];
      w.push(w[i - 1] + Math.hypot(q.x - p.x, q.z - p.z));
    }
    const i = Math.floor(t);
    return lerp(w[i], w[Math.min(w.length - 1, i + 1)], t - i);
  }
  protected frame(t: number): ReturnType<Walker['frame']> {
    // Rising is told through the channel `front`, which must not lift the ground from under it.
    const f = super.frame(t);
    const y = this.level(f.hips.at[0], f.hips.at[2]) + this.look.build.hip * this.size;
    const flat = forwardOf(f.yaw);
    const base = (b: typeof f.hips) => boneAt([b.at[0], y, b.at[2]], flat, [0, 1, 0]);
    return { ...f, hips: base(f.hips), withers: base(f.withers) };
  }
  protected computePose(t: number): AnimalPose {
    const p = super.computePose(t);
    const b = this.look.build;
    const z = this.size;
    const L = b.length * z;
    const wave = 0.4 * z;
    const phase = this.crept(t) / wave;
    const shift = this.channel('shift', t) * z;
    // Every part passes where the one before it passed: the waves stand still on the ground.
    const spot = (s: number): Vec3 => {
      const q = this.placeAt(t, L / 2 - s + shift * Math.exp(-s / (0.25 * L)));
      const f = forwardOf(q.yaw);
      const wide = 0.085 * L * Math.min(1, 0.25 + s / (0.3 * L)) * (1 - 0.35 * (s / L));
      const x = wide * Math.sin(2 * Math.PI * (phase - s / wave));
      return [q.x + f[2] * x, this.ground(q.x + f[2] * x, q.z - f[0] * x), q.z - f[0] * x];
    };
    const N = p.trunk.length;
    p.trunk = p.trunk.map((_, i): Station => {
      const place = i / (N - 1);
      const s = (1 - place) * L;
      const [, half, up, down] = ringAt(b.trunk, place);
      const at = spot(s);
      return { ...boneAt([at[0], at[1] + down * z, at[2]], sub(spot(s - 0.012 * L), spot(s + 0.012 * L)), [0, 1, 0]), half: half * z, up: up * z, down: down * z };
    });
    const rise = clamp(this.proud - this.channel('front', t), -0.1, 1.15);
    const start = p.trunk[N - 1];
    const long = b.neck.length * z;
    const n = p.neck.length;
    let at = start.at;
    let dir = start.z;
    const flat = norm([start.z[0], 0, start.z[2]]);
    const lean = this.channel('side', t);
    const look = this.lookState(t, add(at, [0, long * rise, 0]), Math.atan2(flat[0], flat[2]));
    p.neck = p.neck.map((_, i): Station => {
      const q = i / (n - 1);
      if (i) {
        // Up from the ground, straight, and forward again under the head.
        const a = rise * 1.5 * Math.sin(Math.PI * Math.min(1, 0.12 + q * 1.02)) ** 0.55;
        const s = lean * Math.sin(q * Math.PI * 0.75) + look.yaw * 0.4 * q;
        const f = forwardOf(Math.atan2(flat[0], flat[2]) + s);
        dir = [f[0] * Math.cos(a), Math.sin(a), f[2] * Math.cos(a)];
        at = add(at, mul(norm(dir), long / (n - 1)));
      }
      const [, half, up, down] = ringAt(b.neck.rings, q);
      return { ...boneAt(at, dir, cross(norm(dir), [flat[2], 0, -flat[0]])), half: half * z, up: up * z, down: down * z };
    });
    const f = forwardOf(Math.atan2(flat[0], flat[2]) + lean * 0.5 + look.yaw * 0.8 + this.channel('turn', t));
    p.head = turnBone(boneAt(add(at, mul(dir, 0.01 * z)), f, [0, 1, 0]), -look.pitch * 0.7 + this.channel('face', t) + 0.12 * rise, 0, this.channel('tilt', t));
    p.withers = { at: start.at, x: start.x, y: start.y, z: start.z };
    p.hips = { ...p.trunk[Math.round(N * 0.4)] };
    p.legs = [];
    p.tail = [p.trunk[0].at];
    return p;
  }
}
export class Cobra extends Snake { static design: AnimalChanges = COBRA; proud = 0.85; }

const fin = (outline: [number, number][], at: Vec3, thick: number) => (s: Parameters<AnimalPart['sculpt']>[0], i: Parameters<AnimalPart['sculpt']>[1]) => plate(s, at, outline, [0, 0, 1], [0, 1, 0], thick, i.color);
const FIN = '#e8622a';
export const FISH = mergeAnimal({
  kind: 'fish', size: 1,
  build: {
    ...NO_LEGS, hip: 0.4, withers: 0.4, length: 0.2, reach: 0.12,
    trunk: [[-0.62, 0, 0.008, 0.02, 0.02], [-0.4, 0, 0.018, 0.034, 0.032], [0, 0, 0.04, 0.066, 0.062], [0.45, 0, 0.05, 0.08, 0.074], [0.85, 0, 0.048, 0.07, 0.066], [1.05, 0, 0.042, 0.056, 0.054]],
    neck: { at: [0, 0], length: 0.03, angle: 0, arch: 0, rings: [[0, 0, 0.046, 0.064, 0.061], [0.5, 0, 0.044, 0.06, 0.058], [1, 0, 0.042, 0.055, 0.053]] },
    head: { length: 0.075, angle: 0, rings: [[-0.3, 0, 0.042, 0.056, 0.054], [0, 0, 0.042, 0.052, 0.051], [0.45, -0.001, 0.036, 0.038, 0.04], [0.8, -0.003, 0.025, 0.023, 0.026], [1, -0.004, 0.014, 0.012, 0.014]], jaw: [0.55, 0.96, 0.011] },
    ears: { at: [0, 0.5], length: 0.01, wide: 0.005, up: 1, out: 0, shape: 'none' },
    tail: { length: 0.05, angle: 0, curl: 0, thick: [0.006, 0.004, 0.003] },
  },
  coat: { color: '#f58a33', belly: '#ffd9a0', paint: (place, u, v) => { const d = Math.abs(v - 0.5); return place === 'trunk' && u > 0.18 && u < 0.86 && d < 0.36 && d > 0.05 && Math.abs(Math.hypot(((u * 11 + (Math.floor(v * 26) % 2) * 0.5) % 1) - 0.5, ((v * 26) % 1) - 0.5) - 0.42) < 0.07 ? '#d96a22' : null; } },
  face: { eye: [0.42, 0.18], eyeSize: 0.0125, white: true, front: 0.15, brows: false },
  parts: {
    tail: { on: 'tail', color: FIN, sculpt: (s, i) => plate(s, [0, 0, 0], [[-0.02, 0.012], [0.03, 0.04], [0.085, 0.082], [0.1, 0.07], [0.078, 0.02], [0.072, 0], [0.078, -0.02], [0.1, -0.07], [0.085, -0.082], [0.03, -0.04], [-0.02, -0.012]], [0, 0, 1], [0, 1, 0], 0.007, i.color) },
    top: { on: 'withers', color: FIN, sculpt: fin([[-0.15, 0.03], [-0.15, 0.085], [-0.1, 0.118], [-0.045, 0.122], [0.01, 0.075], [0.005, 0.05]], [0, 0, 0], 0.006) },
    low: { on: 'hips', color: FIN, sculpt: fin([[0, -0.04], [-0.02, -0.092], [0.015, -0.098], [0.06, -0.055]], [0, 0, 0], 0.006) },
    ...Object.fromEntries(([1, -1] as const).map((k) => [k > 0 ? 'sideL' : 'sideR', { on: 'withers', color: FIN, sculpt: (s, i) => plate(s, [k * 0.044, -0.015, 0.0], [[0, 0.016], [0.045, 0.03], [0.072, 0.012], [0.066, -0.016], [0.03, -0.022], [0, -0.012]], norm([k * 0.62, -0.22, -0.75]), norm([k * 0.2, 0.97, -0.1]), 0.006, i.color), move: ({ frame }) => [0, k * 0.28 * Math.sin(frame * 0.23), 0] } as AnimalPart])),
  },
});
export class Fish extends Walker {
  static design: AnimalChanges = FISH;
  static coats = { orange: {}, blue: { color: '#3f86d8', belly: '#cfe6ff', paint: null as never }, silver: { color: '#a9b7c6', belly: '#eef3f7', paint: null as never } };
  protected legs: readonly LegName[] = [];
  gaits: Walker['gaits'] = { walk: 'swim', trot: 'swim', canter: 'swim', run: 'swim' };
  voice = 'bubble';
  /** Swim at another height above the ground, in metres, from `t` on. */
  depth(high: number, t: number, frames = 30): this {
    return this.move('lift', t, t + frames, high / this.size - this.look.build.withers);
  }
  protected computePose(t: number): AnimalPose {
    const p = super.computePose(t);
    const fast = clamp(this.speedAt(t) / (0.02 * this.size), 0, 1);
    const L = this.look.build.length * this.size;
    const float = 0.012 * this.size * Math.sin(t * 0.07 + this.seed);
    const W = p.withers;
    // The wave of swimming grows toward the tail.
    const sway = (at: Vec3): Vec3 => {
      const d = sub(at, W.at);
      const s = Math.max(0, -(d[0] * W.z[0] + d[1] * W.z[1] + d[2] * W.z[2]) / L);
      const x = L * lerp(0.05, 0.13, fast) * s ** 1.6 * Math.sin(t * lerp(0.16, 0.42, fast) - s * 1.5);
      return add(at, [W.x[0] * x, W.x[1] * x + float, W.x[2] * x]);
    };
    const bend = <T extends { at: Vec3; z: Vec3; y: Vec3 }>(b: T): T => {
      const at = sway(b.at);
      return { ...b, ...boneAt(at, sub(sway(add(b.at, mul(b.z, 0.01 * L))), at), b.y) };
    };
    p.trunk = p.trunk.map(bend);
    p.neck = p.neck.map(bend);
    p.head = bend(p.head);
    p.hips = bend(p.hips);
    const root = p.trunk[0];
    p.tail = p.tail.map((_, i) => onBone(root, 0, 0, -0.006 * this.size * i));
    p.withers = bend(p.withers);
    p.legs = [];
    return p;
  }
}
export const LEGLESS = { snake: Snake, cobra: Cobra, fish: Fish };
