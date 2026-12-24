/** Birds: they walk with a nodding head, peck, take off, fly, glide, circle, and land on the ground or on somebody. */
import type { Actor } from '../actor.ts';
import { add, clamp, dist, forwardOf, lerp, lerp3, mul, norm, ramp, sub, wrapPi, type Vec3 } from '../math.ts';
import { Creature, type Point } from './creature.ts';
import type { LegName } from './gaits.ts';
import { boneAt, onBone, turnBone, type AnimalLeg, type AnimalPose } from './pose.ts';
import type { P2 } from './track.ts';
import { Walker } from './quadruped.ts';

export interface FlyOptions { /** Rise above the higher of both ends, in metres. */ high?: number; frames?: number; /** Direction it looks after landing. */ facing?: number }

export class Bird extends Walker {
  protected legs: readonly LegName[] = ['LH', 'RH'];
  gaits: Walker['gaits'] = { walk: 'walk', trot: 'walk', canter: 'walk', run: 'trot' };
  voice = 'chirp';
  /** Frames of one wing beat, speed in metres per frame, and how much of the way it glides (0 to 1). */
  beat = 6;
  airSpeed = 0.17;
  glide = 0.15;
  /** Head pushed forward at every step, as pigeons and hens do. */
  nods = true;

  /** Fly to a place on the ground, to a point such as a branch, or to somebody's hand or shoulder, which it then stays on. Returns the frame of landing. */
  flyTo(to: P2 | Point, t: number, o: FlyOptions = {}): number {
    t = this.freeFrom(t, 'flyTo');
    const ground = Array.isArray(to) && to.length === 2;
    const goal: (f: number) => Vec3 = ground ? () => [to[0] as number, this.ground(to[0] as number, to[1] as number), to[1] as number] : this.pointOf(to as Point);
    const from = this.feetAt(t);
    const yaw0 = this.placeAt(t).yaw;
    let T = o.frames ?? 0;
    // Where a moving goal will be decides how long it takes, so ask twice.
    if (!T) for (let i = 0; i < 3; i++) T = Math.max(20, 14 + dist(from, goal(t + T)) / this.airSpeed);
    const end = t + T;
    const B = goal(end);
    const D = Math.hypot(B[0] - from[0], B[2] - from[2]);
    const high = o.high ?? Math.min(1.6, 0.25 + D * 0.14);
    const top = Math.max(from[1], B[1]) + high;
    const d: Vec3 = D > 0.01 ? [(B[0] - from[0]) / D, 0, (B[2] - from[2]) / D] : forwardOf(yaw0);
    const P1: Vec3 = [from[0] + d[0] * D * 0.2, lerp(from[1], top, 1.15), from[2] + d[2] * D * 0.2];
    const P2: Vec3 = [B[0] - d[0] * D * 0.34, lerp(B[1], top, 0.85), B[2] - d[2] * D * 0.34];
    const course = Math.atan2(d[0], d[2]);
    const last = o.facing ?? course;
    const pos = (f: number): Vec3 => {
      if (f >= end) return goal(f);
      const x = clamp((f - t) / T, 0, 1);
      const u = lerp(x, x * x * (3 - 2 * x), 0.8);
      const v = 1 - u;
      return [0, 1, 2].map((i) => v ** 3 * from[i] + 3 * v * v * u * P1[i] + 3 * v * u * u * P2[i] + u ** 3 * B[i]) as Vec3;
    };
    // The feet stand on the goal, and the middle of the body is a little before them.
    const lead = this.look.build.length * this.size * 0.5;
    const middle = (f: number): Vec3 => add(pos(f), mul(forwardOf(yaw(f)), lead * ramp(f, t, end)));
    const yaw = (f: number) => yaw0 + wrapPi(course - yaw0) * ramp(f, t - 2, t + 9) + wrapPi(last - course) * ramp(f, end - 10, end);
    this.pulse('front', t - 7, 0.02, 5, 1, 3).pulse('hind', t - 7, 0.03, 5, 1, 3);
    this.sounds.push({ frame: t, kind: 'wings', until: end });
    this.note('fly', t, end);
    this.flights.push({ t0: t, t1: end, circle: false });
    return this.fly({ t0: t, t1: end, pos: middle, yaw, perch: !ground });
  }
  /** Circle in the air. At frame 0 it is already up there. Returns the frame from which it can do something else. */
  soar(middle: Vec3, t: number, until: number, o: { radius?: number; frames?: number; left?: boolean } = {}): number {
    const R = o.radius ?? 3;
    const per = o.frames ?? Math.max(60, (2 * Math.PI * R) / this.airSpeed / 1.2);
    const k = o.left ? 1 : -1;
    const a0 = this.random(5) * 6.28;
    const round = (f: number): Vec3 => { const a = a0 + (k * (f - Math.max(0, t)) * 2 * Math.PI) / per; return [middle[0] + Math.cos(a) * R, middle[1] + 0.12 * R * Math.sin(f * 0.031 + this.seed), middle[2] - Math.sin(a) * R]; };
    const yaw = (f: number) => { const a = a0 + (k * (f - Math.max(0, t)) * 2 * Math.PI) / per; return a + (k > 0 ? Math.PI : 0); };
    let from = t;
    if (t > 0) from = this.flyTo(round, t, { facing: yaw(t + 40) });
    this.pulse('roll', from - 6, k * 0.32, 20, until - from, 20);
    this.flights.push({ t0: t <= 0 ? -1e6 : from, t1: until, circle: true });
    this.note('soar', t, until);
    return this.fly({ t0: t <= 0 ? -1e6 : from, t1: until, pos: round, yaw, perch: false, open: true });
  }
  private flights: { t0: number; t1: number; circle: boolean }[] = [];
  /** How far it is in the air: 0 on its feet, 1 flying, and how it uses its wings. */
  private airborne(t: number): { w: number; flap: number; flare: number; climb: number } {
    const f = [...this.flights].reverse().find((q) => t >= q.t0);
    if (!f || (t > f.t1 + 5 && !f.circle)) return { w: 0, flap: 0, flare: 0, climb: 0 };
    if (f.circle) {
      // Long glides, now and then a few beats.
      const some = this.twitch(t, 61, 90, 40, 0.75);
      return { w: 1, flap: 0.75 * some + (this.glide < 0.4 ? 0.6 : 0), flare: 0, climb: 0 };
    }
    const w = ramp(t, f.t0 - 3, f.t0 + 3) * (1 - ramp(t, f.t1, f.t1 + 5));
    const u = (t - f.t0) / (f.t1 - f.t0);
    const climb = 1 - ramp(u, 0.1, 0.45);
    const flare = ramp(u, 0.72, 0.95);
    const rest = this.glide > 0.02 ? ramp(Math.sin((t - f.t0) * 0.16 + 2), 1 - 2 * this.glide, 1.02 - 1.6 * this.glide) : 0;
    return { w, flap: Math.max(climb, flare * 0.9, 1 - rest), flare, climb };
  }
  /** The point its feet are on. */
  feetAt(t: number): Vec3 {
    const f = this.flightAt(t);
    if (f) return f.pos(t);
    const p = this.placeAt(t);
    return [p.x, this.ground(p.x, p.z), p.z];
  }
  protected airAt(t: number): ReturnType<Creature['airAt']> {
    const a = super.airAt(t);
    if (a.base === null) return a;
    const b = this.look.build;
    const s = this.airborne(t);
    // It stands upright, flies level, and brakes with a raised breast.
    const level = (b.withers - b.hip) * this.size;
    const L = b.length * this.size;
    const beat = 0.05 * L * s.flap * s.w * -Math.cos((2 * Math.PI * t) / this.beat);
    return { ...a, fore: a.fore + s.w * (-level * 0.9 + L * (0.45 * s.climb + 0.75 * s.flare)) + beat, hind: a.hind + beat };
  }
  protected headBob(_t: number, phase: number, k: number): number {
    if (!this.nods) return 0;
    const x = phase * 2 - Math.floor(phase * 2);
    // Back at the speed of the body, then a quick push.
    return k * this.look.build.reach * this.size * 0.5 * (x < 0.68 ? 0.5 - x / 0.68 : -0.5 + ramp(x, 0.68, 1));
  }
  protected legPose(t: number, name: LegName, F: ReturnType<Walker['frame']>): AnimalLeg {
    const f = this.flightAt(t);
    if (!f) return super.legPose(t, name, F);
    const b = this.look.build;
    const z = this.size;
    const k = name[0] === 'L' ? 1 : -1;
    const s = this.airborne(t);
    const at = f.pos(t);
    const flat = forwardOf(F.yaw);
    const left: Vec3 = [flat[2], 0, -flat[0]];
    const stands = add(add(at, mul(left, k * b.track[0] * z)), mul(flat, -b.length * 0.5 * z));
    // In the air the legs lie back under the tail; before landing they reach forward.
    const out = s.flare;
    const tucked = onBone(F.hips, k * b.track[0] * z, -b.hip * z * lerp(0.42, 0.9, out), b.hip * z * lerp(-0.62, 0.45, out));
    const to = lerp3(stands, tucked, clamp(s.w * 1.2, 0, 1) * (t >= f.t1 && !f.open ? 1 - ramp(t, f.t1, f.t1 + 3) : 1) * ramp(t, f.t0, f.t0 + 5) * (f.open ? 1 : 1 - ramp(t, f.t1 - 4, f.t1)));
    const foot = turnBone(boneAt(to, flat, [0, 1, 0]), s.w * lerp(1.2, -0.3, out) * (1 - ramp(t, f.t1 - 4, f.t1)));
    const top = onBone(F.hips, k * b.track[0] * z * 0.92, 0, 0);
    const joint = onBone(foot, 0, b.foot.high * z, -b.foot.size * z * 0.42);
    const joints = this.legTo(top, joint, F.hips, false, 1.3);
    const seat = onBone(foot, 0, 0, 0);
    return { name, joints, foot: { ...foot, at: add(seat, sub(joints[3], joint)) }, planted: false, floor: this.ground(to[0], to[2]) };
  }
  protected computePose(t: number): AnimalPose {
    const p = super.computePose(t);
    const w = this.look.build.wings;
    if (!w) return p;
    const s = this.airborne(t);
    const open = clamp(s.w + this.channel('wings', t), 0, 1);
    const flap = s.flap * s.w + this.channel('flap', t);
    const phase = (2 * Math.PI * t) / this.beat;
    const [up, late] = [Math.sin(phase) * 0.85 * flap + 0.12, Math.sin(phase - 0.9) * 0.6 * flap - 0.05];
    const S = w.span * this.size;
    const W = p.withers;
    const body = p.trunk[Math.round(p.trunk.length * 0.72)];
    const wing = (k: 1 | -1): Vec3[] => {
      const root = onBone(body, k * body.half * 0.72, body.up * 0.55, 0);
      const ray = (a: number, back: number): Vec3 => norm(add(add(mul(W.x, k * Math.cos(a)), mul(W.y, Math.sin(a))), mul(W.z, back)));
      const e = add(root, mul(ray(up, 0.18), S * 0.3));
      const h = add(e, mul(ray(up * 0.7 + late * 0.5, 0.12), S * 0.3));
      const tip = add(h, mul(ray(late * 1.35, -0.32), S * 0.4));
      // Folded: along the side of the body to above the tail.
      const side = (q: number, y: number, x: number): Vec3 => add(root, add(mul(W.z, -S * q), add(mul(W.y, S * y), mul(W.x, k * S * x))));
      const shut = [root, side(0.16, -0.005, 0.035), side(0.36, -0.02, 0.035), side(0.6, -0.05, -0.02)];
      return [root, e, h, tip].map((q, i) => lerp3(shut[i], q, open));
    };
    p.wings = { L: wing(1), R: wing(-1), fold: 1 - open };
    return p;
  }

  /** Pick at the ground. Returns the end frame. */
  peck(t: number, times = 3): number {
    for (let i = 0; i < times; i++) {
      const f = t + i * 13;
      const at = this.before(f, 0.35 * this.look.build.neck.length + 0.3 * this.look.build.head.length);
      this.reachTo(at, f, { frames: 4, until: f + 6, out: 5 }).pulse('front', f, 0.32 * this.look.build.withers, 4, 2, 5).pulse('hind', f, -0.05 * this.look.build.hip, 4, 2, 5);
    }
    this.note('peck', t, t + times * 13);
    return t + times * 13;
  }
  /** Beat the wings without leaving the ground. */
  flutter(t: number, frames = 24): number {
    this.pulse('wings', t, 1, 5, frames - 11, 6).pulse('flap', t, 0.9, 5, frames - 11, 6).pulse('neck', t, 0.2, 5, frames - 11, 6);
    this.note('flutter', t, t + frames);
    return t + frames;
  }
  /** Stretch up and crow. */
  crow(t: number): number {
    this.pulse('front', t, -0.12 * this.look.build.withers, 8, 26, 10).pulse('wings', t + 2, 0.28, 6, 6, 8);
    return this.call(t, { kind: 'crow', frames: 46, loud: 1.6 });
  }
  protected scare(t: number): void {
    this.mood('scared', t);
    this.pulse('wings', t, 1, 3, 4, 6);
  }
  /** Fly off from something. */
  flee(from: Point, t: number, far = 6): number {
    const p = this.pointOf(from)(t);
    const now = this.placeAt(t);
    const d = norm([now.x - p[0] + 0.01, 0, now.z - p[2]]);
    this.scare(t);
    return this.flyTo([now.x + d[0] * far, 2.6, now.z + d[2] * far] as Vec3, t + 3, { high: 1 });
  }
}
/** Something of a person for a bird to land on. Heads are wide, so an arm has to be held out to the side: `landOn()` does all of it. */
export function perchOn(who: Actor, where: 'hand' | 'arm' | 'head' = 'hand', side: 'L' | 'R' = 'R'): (t: number) => Vec3 {
  return (t) => {
    const p = who.pose(t);
    const arm = side === 'L' ? p.armL : p.armR;
    if (where === 'hand') return add(arm.end, [0, 0.034, 0]);
    if (where === 'head') return add(p.headCenter, [0, p.build.head * (p.build.headTall ?? 1) * 1.02, 0]);
    // On the forearm, along the curve in which arms are drawn.
    const u = 0.72;
    const c = lerp3(lerp3(arm.a, arm.end, 0.5), arm.mid, 1.4);
    const q = [0, 1, 2].map((i) => (1 - u) ** 2 * arm.a[i] + 2 * u * (1 - u) * c[i] + u * u * arm.end[i]) as Vec3;
    return add(q, [0, 0.02, 0]);
  };
}
