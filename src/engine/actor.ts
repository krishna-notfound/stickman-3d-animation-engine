/**
 * Actor: write a performance as a list of commands, then read a full 3D pose
 * for any frame with `pose(frame)`.
 *
 * Rules that keep movement believable:
 *  - Footsteps are planned first. A planted foot never moves; the body travels over it.
 *  - `pose()` is a pure function of the frame number, so Remotion can render frames in any order.
 *  - Eyes move first, the head follows, then the body.
 */
import type { Look } from './draw.ts';
import {
  add, clamp, dist, dot, forwardOf, lerp, lerp3, monotone, mul, ramp, rightOf, sub, twoBone, wrapPi, EASE,
  type EaseName, type Vec3,
} from './math.ts';

export type Side = 'L' | 'R';
export type Eyes = 'normal' | 'wide' | 'happy' | 'closed' | 'squint' | 'wink' | 'angry';
export type Mouth = 'flat' | 'smile' | 'grin' | 'open' | 'gasp' | 'worry' | 'grit' | 'frown';

/** Body sizes in metres. Change these to get tall, short, wide or thin characters. */
export interface Build {
  hip: number; leg: number; foot: number; torso: number; waist: number; chest: number; depth: number;
  head: number; arm: number; shoulder: number;
}
export const DEFAULT_BUILD: Build = {
  hip: 0.67, leg: 0.345, foot: 0.125, torso: 0.5, waist: 0.165, chest: 0.115, depth: 0.115,
  head: 0.265, arm: 0.265, shoulder: 0.42,
};

/** Every channel can be keyed directly in code. Angles are radians, distances are metres. */
export const CHANNELS = {
  yaw: 0, lean: 0, sway: 0, twist: 0, crouch: 0, lift: 0, shiftF: 0, shiftR: 0, squash: 1,
  headYaw: 0, headPitch: 0, headRoll: 0, headPop: 0,
  swingL: 0.05, swingR: 0.05, outL: 0.2, outR: 0.2, bendL: 0.3, bendR: 0.3,
  gazeX: 0, gazeY: 0, brow: 0, browTilt: 0, mouthOpen: 0, sweat: 0,
} as const;
export type Channel = keyof typeof CHANNELS;

/** World point, body-relative point ({right, up, forward} from the hips), or a function of the frame. */
export type Target = Vec3 | { right: number; up: number; forward: number } | ((t: number) => Vec3);

export interface FootPose { ankle: Vec3; toe: Vec3; planted: boolean }
export interface LimbPose { a: Vec3; mid: Vec3; end: Vec3 }
export interface Pose {
  frame: number; build: Build; root: Vec3; yaw: number; hips: Vec3; torsoTop: Vec3; torsoYaw: number; squash: number;
  headCenter: Vec3; headYaw: number; headPitch: number; headRoll: number; headPop: number; hairLag: number;
  armL: LimbPose; armR: LimbPose; legL: LimbPose; legR: LimbPose; footL: FootPose; footR: FootPose;
  face: { eyes: Eyes; mouth: Mouth; brow: number; browTilt: number; gazeX: number; gazeY: number; mouthOpen: number; blink: boolean; sweat: number };
}

export interface Give { start: number; take: number; end: number; from: Side; side: Side }
export interface Strike { start: number; hit: number; end: number; side: Side; tool: number }
/** How far a tool leans forward from upright when it lands. */
const TOOL_HIT = 1.3;
/** Forward lean of a tool during a strike: tipped back on the wind-up, whipped forward on the hit. */
export function toolAngle(s: Strike, f: number): number {
  const back = lerp(0.35, -0.75, ramp(f, s.start, s.hit - 6));
  const hit = lerp(back, TOOL_HIT, ramp(f, s.hit - 3, s.hit, 'in'));
  return lerp(hit, 0.35, ramp(f, s.end - 12, s.end));
}

export type WalkStyle = 'walk' | 'sneak' | 'run' | 'tired' | 'strut';
interface Gait { step: number; frames: number; lift: number; lean: number; crouch: number; arms: number; width: number; air: number }
export const GAITS: Record<WalkStyle, Gait> = {
  walk: { step: 0.62, frames: 12, lift: 0.075, lean: 0.07, crouch: 0, arms: 1, width: 0.055, air: 0 },
  sneak: { step: 0.44, frames: 17, lift: 0.17, lean: 0.3, crouch: 0.1, arms: 0.25, width: 0.07, air: 0 },
  run: { step: 0.8, frames: 7, lift: 0.2, lean: 0.27, crouch: 0.03, arms: 1.5, width: 0.04, air: 1.6 },
  tired: { step: 0.4, frames: 17, lift: 0.035, lean: 0.24, crouch: 0.05, arms: 0.35, width: 0.08, air: 0 },
  strut: { step: 0.6, frames: 14, lift: 0.11, lean: -0.06, crouch: 0, arms: 1.35, width: 0.03, air: 0 },
};

export const EXPRESSIONS: Record<string, { eyes: Eyes; mouth: Mouth; brow: number; tilt: number; sweat?: number }> = {
  neutral: { eyes: 'normal', mouth: 'flat', brow: 0, tilt: 0 },
  happy: { eyes: 'happy', mouth: 'grin', brow: 0.5, tilt: 0 },
  smile: { eyes: 'normal', mouth: 'smile', brow: 0.3, tilt: 0 },
  smug: { eyes: 'squint', mouth: 'smile', brow: 0.35, tilt: 0.12 },
  shock: { eyes: 'wide', mouth: 'gasp', brow: 1, tilt: -0.2 },
  worried: { eyes: 'normal', mouth: 'worry', brow: 0.5, tilt: -0.8, sweat: 1 },
  angry: { eyes: 'angry', mouth: 'grit', brow: -0.5, tilt: 0.9 },
  bored: { eyes: 'squint', mouth: 'flat', brow: -0.1, tilt: 0 },
  sad: { eyes: 'normal', mouth: 'frown', brow: 0.3, tilt: -0.8 },
  curious: { eyes: 'normal', mouth: 'flat', brow: 0.7, tilt: 0.2 },
  laugh: { eyes: 'closed', mouth: 'open', brow: 0.6, tilt: 0 },
  asleep: { eyes: 'closed', mouth: 'flat', brow: -0.1, tilt: -0.1 },
};
export type Expression = keyof typeof EXPRESSIONS;

/** Frame offsets and weights used to smooth the arm swing. */
const PENDULUM: [number, number][] = [[-5, 0.12], [-3.5, 0.2], [-2, 0.24], [-0.5, 0.2], [1, 0.14], [2.5, 0.1]];

interface Key { t: number; v: number; ease: EaseName }
interface Pulse { ch: Channel; t: number; v: number; in: number; hold: number; out: number; ease: EaseName }
interface FootEvent { lift: number; land: number; pos: Vec3; yaw: number; height: number; heel: number }
interface HandMove { t: number; in: number; end: number; out: number; target: Target; ease: EaseName; arc: number }
interface Gaze { t: number; target: Target | null }

export interface ActorOptions { /** A character from CAST, character() or extra(). */ look?: Look & { build?: Partial<Build> }; at?: [number, number]; facing?: number; build?: Partial<Build>; seed?: number; ground?: (x: number, z: number) => number }

/** Named directions for `facing` and `turnTo`, as seen by a camera on the +Z side. */
export const FACE = { camera: 0, right: Math.PI / 2, left: -Math.PI / 2, away: Math.PI, cameraRight: 0.75, cameraLeft: -0.75 };

export class Actor {
  readonly build: Build;
  readonly look: Look;
  /** What this actor does and when. The scene checker reads it. */
  readonly log: { t: number; kind: string; until: number }[] = [];
  /** Mistakes noticed while directing, in plain words. */
  readonly problems: string[] = [];
  /** Set for crowd members, which the scene checker treats as scenery. */
  background = false;
  private keys: Partial<Record<Channel, Key[]>> = {};
  private pulses: Pulse[] = [];
  private feet: Record<Side, FootEvent[]>;
  private pathX: { t: number; v: number }[];
  private pathZ: { t: number; v: number }[];
  private hands: Record<Side, HandMove[]> = { L: [], R: [] };
  private looks: Gaze[] = [];
  private faces: { t: number; e: Expression }[] = [];
  private speech: { t0: number; t1: number; level: (t: number) => number }[] = [];
  private overrides: { t0: number; t1: number; fn: (p: Pose, t: number) => void }[] = [];
  private armSwing: { t0: number; t1: number; amount: number }[] = [];
  private ground: (x: number, z: number) => number;
  private seed: number;
  private busyUntil = -Infinity;
  private tips: { t0: number; t1: number; side: Side }[] = [];
  private coreCache = new Map<number, ReturnType<Actor['computeCore']>>();

  constructor(o: ActorOptions = {}) {
    this.build = { ...DEFAULT_BUILD, ...o.look?.build, ...o.build };
    this.look = o.look ?? { hair: { style: 'short', color: '#3a2620' }, hat: { style: 'none', color: '#000000' }, outfit: { style: 'plain', color: '#6d7a92' } };
    this.ground = o.ground ?? (() => 0);
    this.seed = o.seed ?? 1;
    const [x, z] = o.at ?? [0, 0];
    const yaw = o.facing ?? 0;
    this.keys.yaw = [{ t: -1e6, v: yaw, ease: 'inOut' }];
    this.pathX = [{ t: -1e6, v: x }];
    this.pathZ = [{ t: -1e6, v: z }];
    const plant = (s: Side): FootEvent => ({ lift: -1e6, land: -1e6, pos: this.stancePoint([x, 0, z], yaw, s), yaw: this.toeOut(yaw, s), height: 0, heel: 0 });
    this.feet = { L: [plant('L')], R: [plant('R')] };
  }

  // ---------------------------------------------------------------- low level

  /** Reach value `v` on a channel at frame `t`, easing from the previous key. */
  key(ch: Channel, t: number, v: number, ease: EaseName = 'inOut'): this {
    const list = (this.keys[ch] ??= [{ t: -1e6, v: CHANNELS[ch], ease: 'inOut' }]);
    list.push({ t, v, ease });
    list.sort((a, b) => a.t - b.t);
    return this.touch();
  }
  /** Hold the current value until `t`, so the next key starts moving from there. */
  hold(ch: Channel, t: number): this {
    return this.key(ch, t, this.keyed(ch, t));
  }
  /** Move a channel from its current value to `v` between two frames. */
  move(ch: Channel, from: number, to: number, v: number, ease: EaseName = 'inOut'): this {
    return this.hold(ch, from).key(ch, to, v, ease);
  }
  /** Add `v` to a channel for a moment: `in` frames up, `hold`, `out` frames back. Pulses stack. */
  pulse(ch: Channel, t: number, v: number, inF = 5, hold = 0, out = 8, ease: EaseName = 'inOut'): this {
    this.pulses.push({ ch, t, v, in: inF, hold, out, ease });
    return this.touch();
  }
  /** Change any part of the finished pose directly between two frames. */
  override(t0: number, t1: number, fn: (pose: Pose, t: number) => void): this {
    this.overrides.push({ t0, t1, fn });
    return this;
  }
  /** Put a hand on a target. It stays until `releaseHand`, or until another hand move replaces it. */
  hand(side: Side, t: number, target: Target, o: { frames?: number; ease?: EaseName; arc?: number; until?: number; out?: number } = {}): this {
    const inF = o.frames ?? 8;
    const list = this.hands[side];
    const last = list[list.length - 1];
    if (last && t < last.t) this.problems.push(`hand ${side}: a move at frame ${Math.round(t)} was added after one at frame ${Math.round(last.t)}. Give commands in time order.`);
    if (last && last.end > t + inF) {
      last.end = t + inF;
      last.out = 1;
    }
    list.push({ t, in: inF, end: o.until ?? Infinity, out: o.out ?? 10, target, ease: o.ease ?? 'inOut', arc: o.arc ?? 0 });
    return this.touch();
  }
  releaseHand(side: Side, t: number, frames = 10): this {
    const last = this.hands[side][this.hands[side].length - 1];
    if (last) {
      last.end = Math.min(last.end, t);
      last.out = frames;
    }
    return this.touch();
  }

  // ---------------------------------------------------------------- locomotion

  /** Walk to [x, z], starting at `t`. Returns the frame of arrival. */
  walkTo(to: [number, number], t: number, o: { style?: WalkStyle; turn?: boolean; frames?: number; armSwing?: number } = {}): number {
    const g = GAITS[o.style ?? 'walk'];
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const goal: Vec3 = [to[0], 0, to[1]];
    const D = dist(from, goal);
    if (D < 0.02) return t;
    if (t < this.busyUntil - 0.5) this.problems.push(`walkTo at frame ${Math.round(t)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
    const dir = Math.atan2(goal[0] - from[0], goal[2] - from[2]);
    let yaw = this.channel('yaw', t);
    if (o.turn !== false) {
      const delta = wrapPi(dir - yaw);
      if (Math.abs(delta) > 0.02) this.move('yaw', t - 2, t + g.frames * 0.7, yaw + delta);
      yaw += delta;
    }
    // Short legs take shorter steps.
    const strides = Math.max(1, Math.round(D / (g.step * (this.build.leg / DEFAULT_BUILD.leg))));
    const steps = strides + 1;
    const F = o.frames ?? g.frames;
    const at = (d: number) => lerp3(from, goal, d / D);
    // Start with whichever foot is further back.
    const f = forwardOf(dir);
    const behind = (s: Side) => dot(this.lastFoot(s).pos, f);
    let side: Side = behind('L') <= behind('R') ? 'L' : 'R';
    let prev = 0;
    this.pathX.push({ t, v: from[0] });
    this.pathZ.push({ t, v: from[2] });
    for (let k = 1; k <= steps; k++) {
      const last = k === steps;
      const d = Math.min(D, (D * k) / strides);
      const lat = last || k === strides ? 0.09 : g.width;
      const p = add(at(d), mul(rightOf(yaw), side === 'R' ? lat : -lat));
      const t1 = t + k * F;
      const early = g.air && k > 1 ? g.air : 0;
      this.step(side, t1 - F * 0.96 - early, t1 - 0.5, p, last ? this.toeOut(yaw, side) : yaw, g.lift * (last ? 0.6 : 1), last || k === 1 ? 0.6 : 1);
      const body = at((prev + d) / 2);
      this.pathX.push({ t: t1, v: body[0] });
      this.pathZ.push({ t: t1, v: body[2] });
      if (g.air) this.pulse('lift', t1 - F * 0.75, 0.05, F * 0.35, 0, F * 0.4);
      prev = d;
      side = side === 'L' ? 'R' : 'L';
    }
    const end = t + steps * F;
    // Settle the stance if the closing foot was not the last one to land.
    this.pulse('lean', t - 2, g.lean, 7, end - t - 9, 9);
    if (g.crouch) this.pulse('crouch', t - 2, g.crouch, 9, end - t - 10, 10);
    this.pulse('lean', end - 3, -0.035, 4, 0, 9);
    this.armSwing.push({ t0: t, t1: end, amount: o.armSwing ?? g.arms });
    this.busyUntil = end;
    this.note('walk', t, end);
    return this.touch(), end;
  }

  /** Turn on the spot with real steps. The head leads and the feet follow. Returns the end frame. */
  turnTo(yaw: number, t: number, frames = 10): number {
    const now = this.channel('yaw', t);
    const goal = now + wrapPi(yaw - now);
    if (Math.abs(goal - now) < 0.02) return t;
    if (t < this.busyUntil - 0.5) this.problems.push(`turnTo at frame ${Math.round(t)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
    this.busyUntil = t + frames + 1;
    const root: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    this.pulse('headYaw', t - 2, (goal - now) * 0.3, 4, 1, frames * 0.6);
    this.move('yaw', t, t + frames, goal);
    const first: Side = goal > now ? 'L' : 'R';
    const second: Side = first === 'L' ? 'R' : 'L';
    const mid = frames * 0.55;
    this.step(first, t + 1, t + mid, this.stancePoint(root, goal, first), this.toeOut(goal, first), 0.05, 0.3);
    this.step(second, t + mid, t + frames + 1, this.stancePoint(root, goal, second), this.toeOut(goal, second), 0.05, 0.3);
    this.pulse('crouch', t, 0.015, frames / 2, 0, frames / 2);
    return t + frames + 1;
  }

  /** Move one foot by hand: lift at one frame, land at another. */
  step(side: Side, lift: number, land: number, pos: Vec3, yaw = this.channel('yaw', land), height = 0.06, heel = 0.5): this {
    this.feet[side].push({ lift, land, pos: [pos[0], this.ground(pos[0], pos[2]), pos[2]], yaw, height, heel });
    this.feet[side].sort((a, b) => a.land - b.land);
    return this.touch();
  }

  // ---------------------------------------------------------------- attention and face

  /** Look at a point, another actor's head, or `null` to look ahead again. */
  lookAt(target: Target | Actor | null, t: number): this {
    const tg = target instanceof Actor ? (f: number) => target.headPoint(f) : target;
    this.looks.push({ t, target: tg });
    this.looks.sort((a, b) => a.t - b.t);
    return this.touch();
  }
  /** Change expression on one exact frame, with a small head accent. */
  face(e: Expression, t: number, accent = 1): this {
    if (!EXPRESSIONS[e]) throw new Error(`Unknown expression "${e}". Use one of: ${Object.keys(EXPRESSIONS).join(', ')}`);
    this.faces.push({ t, e });
    if (accent) this.note(`face "${e}"`, t, t + 8);
    this.faces.sort((a, b) => a.t - b.t);
    if (accent) this.pulse('headPop', t - 1, 0.05 * accent, 2, 0, 6);
    return this.touch();
  }
  /** Lip-sync. `level(frame)` returns loudness 0..1; without it, speech-like movement is generated. */
  talk(t0: number, t1: number, level?: (t: number) => number): this {
    const s = this.seed;
    const auto = (t: number) => {
      const syllable = Math.floor(t / 3);
      const r = Math.abs(Math.sin(syllable * 12.9898 + s * 78.233) * 43758.5453) % 1;
      return syllable % 7 === 6 ? 0 : 0.25 + 0.75 * r;
    };
    this.speech.push({ t0, t1, level: level ?? auto });
    this.note('talk', t0, t1);
    for (let t = t0 + 2; t < t1 - 8; t += 19) this.pulse('headPitch', t, 0.07, 4, 0, 8);
    return this;
  }

  // ---------------------------------------------------------------- action presets

  /** Bend down as far as needed, grab `target`, and stand up. Returns the grab and end frames. */
  pickUp(target: Vec3, t: number, o: { side?: Side; hold?: Target; frames?: number } = {}): { grab: number; end: number; side: Side } {
    const side = o.side ?? this.nearSide(target, t);
    const F = o.frames ?? 14;
    const need = this.reachFor(target, t, side);
    const grab = t + F;
    this.note('pickUp', t, grab + 4);
    this.lookAt(target, t - 6);
    this.pulse('lean', t - 3, -0.05, 3, 0, 4);
    this.pulse('lean', t, need.lean, F - 1, 4, 14);
    this.pulse('crouch', t, need.crouch, F - 1, 4, 14);
    this.hand(side, t + 1, target, { frames: F - 1, arc: 0.04 });
    this.hand(side, grab + 4, o.hold ?? { right: side === 'R' ? 0.24 : -0.24, up: 0.4, forward: 0.3 }, { frames: 13, arc: 0.03 });
    const other: Side = side === 'R' ? 'L' : 'R';
    this.pulse(other === 'R' ? 'swingR' : 'swingL', t, -0.75, F, 3, 14);
    return { grab, end: grab + 18, side };
  }

  /**
   * Wind up, hit `target` on an exact frame, hold, recover.
   * Set `tool` to the length of a held tool, and its tip lands on the target instead of the hand.
   * Pass the result to <HeldTool> to draw the tool.
   */
  strike(target: Vec3, t: number, o: { side?: Side; windup?: number; hold?: number; tool?: number } = {}): Strike {
    const side = o.side ?? this.nearSide(target, t);
    const w = o.windup ?? 14;
    const hit = t + w + 3;
    this.note('strike', t, hit + 4);
    const s = side === 'R' ? 1 : -1;
    const tool = o.tool ?? 0;
    const face = forwardOf(this.channel('yaw', t));
    const goal = target;
    // The hand stops short of the target by the length of the tool.
    if (tool) target = add(target, add(mul(face, -Math.sin(TOOL_HIT) * tool), [0, -Math.cos(TOOL_HIT) * tool, 0]));
    const need = this.reachFor(target, t, side);
    this.lookAt(goal, t - 3);
    this.hand(side, t, { right: 0.2 * s, up: 0.8, forward: -0.24 }, { frames: w - 6, ease: 'out' });
    this.hand(side, hit - 3, target, { frames: 3, ease: 'in' });
    this.pulse('lean', t, -0.2, w - 6, 6, 3);
    this.pulse('twist', t, -0.35 * s, w - 6, 6, 3);
    this.pulse('lean', hit - 3, Math.max(0.24, need.lean), 3, o.hold ?? 8, 12, 'in');
    this.pulse('crouch', hit - 3, Math.max(0.05, need.crouch), 3, o.hold ?? 8, 12, 'in');
    this.pulse('headPitch', hit, 0.16, 2, 3, 9);
    const end = hit + (o.hold ?? 8);
    this.releaseHand(side, end, 12);
    return { start: t, hit, end: end + 12, side, tool };
  }

  /**
   * Hand something to another actor. Both hands meet on the `take` frame, then the taker keeps it.
   * Draw the object with <Handed>, which moves it from one hand to the other.
   */
  give(to: Actor, t: number): Give {
    const a = this.rootAt(t);
    const b = to.rootAt(t);
    const gap = dist(a, b);
    if (gap > 1.25) this.problems.push(`give at frame ${Math.round(t)}: the two are ${gap.toFixed(1)} m apart. Bring them within 1.2 m first.`);
    const height = Math.min(this.build.hip + this.build.torso * 0.75, to.build.hip + to.build.torso * 0.9);
    const meet: Vec3 = [(a[0] + b[0]) / 2, height, (a[2] + b[2]) / 2 + 0.06];
    const from = this.nearSide(meet, t);
    const side = to.nearSide(meet, t);
    const take = t + 20;
    this.lookAt(to, t - 2);
    to.lookAt(meet, t + 6);
    this.hand(from, t, meet, { frames: 9, ease: 'back', until: take + 3, out: 11 });
    to.hand(side, t + 11, meet, { frames: 9 });
    to.hand(side, take + 5, { right: side === 'R' ? 0.16 : -0.16, up: 0.36, forward: 0.3 }, { frames: 11 });
    const lean = clamp((gap - 0.75) * 0.5, 0.03, 0.25);
    this.pulse('lean', t, lean, 9, 12, 10);
    to.pulse('lean', t + 11, lean, 9, 4, 10);
    this.note('give', t, take + 6);
    to.note('take', t + 11, take + 6);
    return { start: t, take, end: take + 16, from, side };
  }

  /** Drink from something held in `side`. The object tips by itself, beside the face so it stays visible. */
  drink(t: number, side: Side, frames = 26): { sip: number; end: number } {
    const s = side === 'R' ? 1 : -1;
    const sip = t + 10;
    const mouth = (f: number): Vec3 => {
      const c = this.core(f);
      const fwd = forwardOf(c.torsoYaw);
      return add(add(c.headBase, mul(fwd, this.build.head + 0.2)), [0, -this.build.head * 0.42, 0]);
    };
    this.hand(side, t, mouth, { frames: 10, arc: 0.05 });
    this.hand(side, sip + frames, { right: 0.18 * s, up: 0.34, forward: 0.28 }, { frames: 11 });
    this.pulse('headPitch', t + 5, -0.3, 7, frames - 4, 8);
    this.pulse('lean', t + 5, -0.1, 7, frames - 4, 8);
    this.tips.push({ t0: t + 5, t1: sip + frames, side });
    this.note('drink', t, sip + frames);
    return { sip, end: sip + frames + 11 };
  }
  /** How far a held object is tipped toward the face, 0 to 1. */
  tipAt(f: number, side: Side): number {
    let k = 0;
    for (const p of this.tips) if (p.side === side) k = Math.max(k, ramp(f, p.t0, p.t0 + 7) * (1 - ramp(f, p.t1, p.t1 + 7)));
    return k;
  }

  /** Point at something and hold. */
  point(target: Target, t: number, hold = 24, side?: Side): this {
    this.note('point', t, t + 6 + hold);
    const s = side ?? this.nearSide(this.resolve(target, t), t);
    const aim = (f: number): Vec3 => {
      const sh = this.shoulder(f, s);
      const d = sub(this.resolve(target, f), sh);
      return add(sh, mul(d, (this.build.arm * 1.92) / Math.max(0.01, dist([0, 0, 0], d))));
    };
    this.hand(s, t, aim, { frames: 6, ease: 'back', until: t + 6 + hold });
    this.pulse('lean', t, 0.07, 6, hold, 10);
    return this;
  }

  wave(t: number, waves = 3, side: Side = 'R'): this {
    this.note('wave', t, t + 18 + waves * 8);
    const s = side === 'R' ? 1 : -1;
    const end = t + 8 + waves * 8;
    const path = (f: number): Vec3 => this.bodyPoint(f, 0.4 * s + Math.sin(((f - t - 8) / 8) * Math.PI * 2) * 0.09, 0.82, 0.12);
    return this.hand(side, t, path, { frames: 8, ease: 'out', until: end }).pulse('sway', t, -0.05 * s, 8, end - t - 8, 10);
  }

  handsOnHips(t: number, until = Infinity): this {
    const o = { frames: 9, until };
    return this.hand('L', t, { right: -0.17, up: 0.12, forward: 0.06 }, o).hand('R', t + 1, { right: 0.17, up: 0.12, forward: 0.06 }, o);
  }

  /** One hand on the chin, the other supporting it. */
  think(t: number, until = Infinity, side: Side = 'R'): this {
    const s = side === 'R' ? 1 : -1;
    this.hand(side, t, { right: 0.06 * s, up: 0.5, forward: 0.23 }, { frames: 9, until });
    this.hand(side === 'R' ? 'L' : 'R', t + 2, { right: 0.08 * s, up: 0.2, forward: 0.2 }, { frames: 9, until });
    const h = Number.isFinite(until) ? until - t - 9 : 1e6;
    return this.pulse('headRoll', t + 2, 0.12 * s, 9, h, 10);
  }

  nod(t: number, times = 2): this {
    this.note('nod', t, t + times * 9);
    for (let i = 0; i < times; i++) this.pulse('headPitch', t + i * 9, 0.22, 4, 0, 5);
    return this;
  }
  shakeHead(t: number, times = 2): this {
    this.note('shakeHead', t, t + times * 10);
    for (let i = 0; i < times; i++) this.pulse('headYaw', t + i * 10, 0.35, 3, 0, 3).pulse('headYaw', t + i * 10 + 5, -0.35, 3, 0, 3);
    return this;
  }
  shrug(t: number): this {
    this.note('shrug', t, t + 24);
    const o = { frames: 6, until: t + 16, ease: 'back' as EaseName };
    this.hand('L', t, { right: -0.36, up: 0.36, forward: 0.16 }, o).hand('R', t, { right: 0.36, up: 0.36, forward: 0.16 }, o);
    return this.pulse('squash', t, 0.05, 5, 8, 8).pulse('headRoll', t, 0.12, 5, 8, 8);
  }

  /** Jump back in surprise, with a shocked face. */
  startle(t: number): this {
    this.note('startle', t, t + 24);
    this.face('shock', t, 1.6);
    this.pulse('crouch', t - 2, 0.06, 2, 0, 3).pulse('lift', t, 0.1, 3, 0, 4, 'out').pulse('lean', t, -0.24, 3, 7, 12, 'out').pulse('crouch', t + 7, 0.07, 2, 0, 8);
    const o = { frames: 4, until: t + 16, ease: 'out' as EaseName };
    return this.hand('L', t, { right: -0.38, up: 0.5, forward: 0.16 }, o).hand('R', t, { right: 0.38, up: 0.5, forward: 0.16 }, o);
  }

  laugh(t: number, frames = 36): this {
    this.note('laugh', t, t + frames);
    this.face('laugh', t);
    this.pulse('lean', t, -0.13, 6, frames - 12, 8);
    for (let i = 0; i < frames - 6; i += 7) this.pulse('squash', t + i, 0.035, 3, 0, 4).pulse('mouthOpen', t + i, 0.7, 2, 1, 4);
    return this.hand('L', t, { right: -0.08, up: 0.2, forward: 0.17 }, { until: t + frames }).hand('R', t + 1, { right: 0.08, up: 0.17, forward: 0.17 }, { until: t + frames });
  }

  jump(t: number, height = 0.35): this {
    this.note('jump', t, t + 30);
    const air = Math.round(9 + height * 14);
    this.pulse('crouch', t, 0.16, 6, 1, 3).pulse('lean', t, 0.16, 6, 1, 4);
    this.pulse('lift', t + 8, height, air / 2, 0, air / 2, 'out');
    this.pulse('crouch', t + 7 + air, 0.14, 3, 1, 9);
    this.pulse('outL', t + 7, 0.55, 5, air - 8, 8).pulse('outR', t + 7, 0.55, 5, air - 8, 8);
    return this.pulse('swingL', t + 7, 2.2, 5, air - 8, 8).pulse('swingR', t + 7, 2.2, 5, air - 8, 8);
  }

  /** Sit on something whose top is `height` metres high, `back` metres behind the feet. */
  sit(t: number, o: { height?: number; back?: number; until?: number } = {}): this {
    const drop = this.build.hip - (o.height ?? 0.45);
    const h = o.until === undefined ? 1e6 : o.until - t - 12;
    return this.pulse('crouch', t, drop, 12, h, 12).pulse('shiftF', t, -(o.back ?? 0.3), 12, h, 12).pulse('lean', t, 0.3, 7, 0, 8);
  }

  /** Lean into an object and push it with both hands. Combine with `walkTo`. */
  push(target: (t: number) => Vec3, t: number, until: number): this {
    const at = (s: number) => (f: number): Vec3 => add(target(f), mul(rightOf(this.channel('yaw', f)), 0.13 * s));
    this.hand('L', t, at(-1), { frames: 7, until }).hand('R', t, at(1), { frames: 7, until });
    return this.pulse('lean', t, 0.34, 8, until - t - 8, 10).pulse('crouch', t, 0.05, 8, until - t - 8, 10);
  }

  // ---------------------------------------------------------------- helpers for staging

  /** Where to stand so `target` is comfortably in reach, coming from the current side. */
  standNear(target: Vec3, t: number, gap = 0.34): [number, number] {
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const flat: Vec3 = [target[0], 0, target[2]];
    const d = sub(from, flat);
    const l = Math.max(1e-4, dist(from, flat));
    return [flat[0] + (d[0] / l) * gap, flat[2] + (d[2] / l) * gap];
  }
  /** World position of a hand, for attaching props. */
  handPoint(t: number, side: Side): Vec3 {
    const p = this.pose(t);
    return side === 'L' ? p.armL.end : p.armR.end;
  }
  rootAt(t: number): Vec3 {
    return this.core(t).root;
  }
  headPoint(t: number): Vec3 {
    return this.core(t).headBase;
  }

  // ---------------------------------------------------------------- evaluation

  /** The full 3D pose at a frame. Pure: the same frame always gives the same pose. */
  pose(t: number): Pose {
    const b = this.build;
    const c = this.core(t);
    const ch = (k: Channel) => this.channel(k, t);
    const fwd = forwardOf(c.yaw);
    const right = rightOf(c.yaw);

    // Loose parts react to acceleration a few frames late.
    let lagF = 0;
    let lagU = 0;
    for (let i = 1; i <= 16; i++) {
      const p0 = this.core(t - i + 1).torsoTop;
      const p1 = this.core(t - i).torsoTop;
      const p2 = this.core(t - i - 1).torsoTop;
      const a = add(sub(p0, p1), sub(p2, p1));
      const w = Math.exp(-0.24 * i) * Math.sin(0.5 * i);
      lagF += dot(a, fwd) * w;
      lagU += a[1] * w;
    }

    const look = this.lookAngles(t, c);
    const headYaw = c.torsoYaw + look.headYaw + ch('headYaw');
    const headPitch = clamp(look.headPitch + ch('headPitch') + c.lean * 0.45 - lagF * 2.2, -0.7, 0.8);
    const up: Vec3 = [0, 1, 0];
    const headCenter = add(c.headBase, add(mul(fwd, Math.sin(headPitch) * b.head * 0.35 - lagF * 0.5), mul(up, -lagU * 0.35)));

    const leg = (s: Side): { limb: LimbPose; foot: FootPose } => {
      const foot = this.foot(t, s, c.air);
      const hip = add(c.hips, mul(right, (s === 'R' ? 1 : -1) * b.waist * 0.45));
      const k = add(mul(fwd, 1), mul(right, (s === 'R' ? 1 : -1) * 0.22));
      const ik = twoBone(hip, foot.ankle, b.leg, b.leg, k, 1.2);
      return { limb: { a: hip, mid: ik.mid, end: ik.end }, foot };
    };
    const arm = (s: Side): LimbPose => {
      const sh = this.shoulder(t, s);
      const sg = s === 'R' ? 1 : -1;
      const tf = forwardOf(c.torsoYaw);
      const tr = rightOf(c.torsoYaw);
      const pole = add(mul(tr, sg * 0.75), add(mul(tf, -0.6), [0, -0.45, 0]));
      const ik = twoBone(sh, this.handAt(t, s), b.arm, b.arm, pole, 1.15);
      return { a: sh, mid: ik.mid, end: ik.end };
    };

    const L = leg('L');
    const R = leg('R');
    const e = EXPRESSIONS[this.expression(t)];
    let open = ch('mouthOpen');
    for (const s of this.speech) if (t >= s.t0 && t < s.t1) open = Math.max(open, s.level(t));
    const eased = (pick: (x: (typeof EXPRESSIONS)[string]) => number) => {
      const i = this.faceIndex(t);
      const cur = i < 0 ? EXPRESSIONS.neutral : EXPRESSIONS[this.faces[i].e];
      const prev = i < 1 ? EXPRESSIONS.neutral : EXPRESSIONS[this.faces[i - 1].e];
      return i < 0 ? pick(cur) : lerp(pick(prev), pick(cur), ramp(t, this.faces[i].t - 1, this.faces[i].t + 2, 'out'));
    };
    const pose: Pose = {
      frame: t, build: b, root: c.root, yaw: c.yaw, hips: c.hips, torsoTop: c.torsoTop, torsoYaw: c.torsoYaw, squash: c.squash,
      headCenter, headYaw, headPitch, headRoll: ch('headRoll') + c.sway * 0.6, headPop: ch('headPop'), hairLag: clamp(lagF * 7, -0.5, 0.5),
      armL: arm('L'), armR: arm('R'), legL: L.limb, legR: R.limb, footL: L.foot, footR: R.foot,
      face: {
        eyes: e.eyes, mouth: e.mouth, brow: eased((x) => x.brow) + ch('brow'), browTilt: eased((x) => x.tilt) + ch('browTilt'),
        gazeX: clamp(look.eyeX + ch('gazeX'), -1, 1), gazeY: clamp(look.eyeY + ch('gazeY'), -1, 1),
        mouthOpen: clamp(open, 0, 1), blink: this.blink(t), sweat: Math.max(e.sweat ?? 0, ch('sweat')),
      },
    };
    for (const o of this.overrides) if (t >= o.t0 && t <= o.t1) o.fn(pose, t);
    return pose;
  }

  /** Value of a channel at a frame, including pulses. */
  channel(ch: Channel, t: number): number {
    let v = this.keyed(ch, t);
    for (const p of this.pulses) {
      if (p.ch !== ch || t <= p.t || t >= p.t + p.in + p.hold + p.out) continue;
      v += p.v * ramp(t, p.t, p.t + p.in, p.ease) * (1 - ramp(t, p.t + p.in + p.hold, p.t + p.in + p.hold + p.out));
    }
    return v;
  }

  // ---------------------------------------------------------------- internals

  private note(kind: string, t: number, until: number): void {
    this.log.push({ t, kind, until });
  }
  /** How far a hand misses the world point it was sent to, or null when it has none. */
  handMiss(t: number, side: Side): number | null {
    for (let i = this.hands[side].length - 1; i >= 0; i--) {
      const h = this.hands[side][i];
      if (t <= h.t) continue;
      // Still travelling, or already released: nothing to measure.
      if (t < h.t + h.in || t > h.end || !Array.isArray(h.target)) return null;
      return dist(this.handPoint(t, side), h.target);
    }
    return null;
  }

  private touch(): this {
    this.coreCache.clear();
    return this;
  }
  private keyed(ch: Channel, t: number): number {
    const list = this.keys[ch];
    if (!list) return CHANNELS[ch];
    let i = 0;
    while (i < list.length - 1 && list[i + 1].t <= t) i++;
    if (i === list.length - 1) return list[i].v;
    const a = list[i];
    const b = list[i + 1];
    return a.t < -1e5 ? lerp(a.v, b.v, t >= b.t ? 1 : 0) : lerp(a.v, b.v, EASE[b.ease](clamp((t - a.t) / (b.t - a.t), 0, 1)));
  }
  private toeOut(yaw: number, s: Side): number {
    return yaw + (s === 'R' ? -0.35 : 0.35);
  }
  private stancePoint(root: Vec3, yaw: number, s: Side): Vec3 {
    const p = add(root, mul(rightOf(yaw), s === 'R' ? 0.09 : -0.09));
    return [p[0], this.ground(p[0], p[2]), p[2]];
  }
  private lastFoot(s: Side): FootEvent {
    return this.feet[s][this.feet[s].length - 1];
  }

  private foot(t: number, s: Side, air: number): FootPose {
    const list = this.feet[s];
    const L = this.build.foot;
    let i = 0;
    while (i < list.length - 1 && list[i + 1].lift <= t) i++;
    const cur = list[i];
    const next = list[i + 1];
    const place = (heel: Vec3, yaw: number, pitch: number): FootPose => ({
      ankle: [heel[0], heel[1] + 0.022, heel[2]],
      toe: add([heel[0], heel[1] + 0.022, heel[2]], add(mul(forwardOf(yaw), L * Math.cos(pitch)), [0, L * Math.sin(pitch), 0])),
      planted: true,
    });
    /** Heel raised while the toe stays exactly where it was. */
    const heelUp = (e: FootEvent, p: number): Vec3 => add(e.pos, add(mul(forwardOf(e.yaw), L * (1 - Math.cos(p))), [0, L * Math.sin(p), 0]));
    let out: FootPose;
    if (t < cur.land) {
      const prev = list[i - 1] ?? cur;
      const u = clamp((t - cur.lift) / Math.max(1e-6, cur.land - cur.lift), 0, 1);
      const m = u * u * (3 - 2 * u);
      const start = heelUp(prev, cur.heel * 0.85);
      const p = lerp3(start, cur.pos, m);
      p[1] += Math.sin(Math.PI * u) * cur.height;
      const pitch = lerp(-cur.heel * 0.85, cur.heel * 0.34, ramp(u, 0.1, 0.85));
      out = place(p, prev.yaw + wrapPi(cur.yaw - prev.yaw) * m, pitch);
      out.toe[1] = Math.max(out.toe[1], this.ground(out.toe[0], out.toe[2]) + 0.022);
      out.planted = false;
    } else {
      const slap = cur.land < -1e5 ? 0 : cur.heel * 0.34 * (1 - ramp(t, cur.land, cur.land + 3));
      const roll = next ? next.heel * 0.85 * ramp(t, next.lift - 5, next.lift, 'in') : 0;
      out = roll > 0.001 ? place(heelUp(cur, roll), cur.yaw, -roll) : place(cur.pos, cur.yaw, slap);
    }
    if (air > 0) {
      out.ankle = add(out.ankle, [0, air, 0]);
      out.toe = add(out.toe, [0, air - Math.min(0.05, air * 0.3), 0]);
      out.planted = false;
    }
    return out;
  }

  private core(t: number) {
    const k = Math.round(t * 100);
    let c = this.coreCache.get(k);
    if (!c) this.coreCache.set(k, (c = this.computeCore(t)));
    return c;
  }
  private computeCore(t: number) {
    const b = this.build;
    const yaw = this.channel('yaw', t);
    const fwd = forwardOf(yaw);
    const right = rightOf(yaw);
    const x = monotone(this.pathX, t);
    const z = monotone(this.pathZ, t);
    const fl = this.foot(t, 'L', 0);
    const fr = this.foot(t, 'R', 0);
    const gy = lerp(this.ground(x, z), (fl.ankle[1] + fr.ankle[1]) / 2 - 0.022, 0.15);
    const root: Vec3 = [x, gy, z];
    const lean = this.channel('lean', t);
    const sway = this.channel('sway', t);
    const crouch = this.channel('crouch', t);
    const air = this.channel('lift', t);
    // Lowest at the widest stride, highest as the legs pass.
    const spread = Math.hypot(fl.ankle[0] - fr.ankle[0], fl.ankle[2] - fr.ankle[2]);
    const drop = 0.17 * Math.max(0, spread - 0.18) ** 1.5;
    // Shift weight toward the foot that carries it.
    const lat = (f: FootPose) => dot(sub(f.ankle, root), right);
    const load = fl.planted === fr.planted ? 0 : (fl.planted ? lat(fl) : lat(fr)) * 0.35;
    const breathe = Math.sin(t * 0.075 + this.seed * 1.7) * 0.004;
    const hips = add(
      add(root, [0, b.hip - crouch - drop + air, 0]),
      add(mul(fwd, this.channel('shiftF', t) - 0.2 * Math.max(0, lean) * (1 - 0.35 * lean)), mul(right, this.channel('shiftR', t) + load)),
    );
    const squash = this.channel('squash', t) + breathe;
    const axis = this.axis(lean, sway, fwd, right);
    // Shoulders turn against the hips while walking.
    const relL = dot(sub(fl.ankle, root), fwd);
    const relR = dot(sub(fr.ankle, root), fwd);
    const torsoYaw = yaw + this.channel('twist', t) + clamp(relL - relR, -0.7, 0.7) * 0.16;
    const torsoTop = add(hips, mul(axis, b.torso * squash));
    const headAxis = this.axis(lean * 0.55, sway * 0.6, fwd, right);
    return { root, yaw, hips, torsoTop, torsoYaw, squash, lean, sway, axis, air, relL, relR, headBase: add(torsoTop, mul(headAxis, b.head * 0.84)) };
  }
  private axis(lean: number, sway: number, fwd: Vec3, right: Vec3): Vec3 {
    const cl = Math.cos(lean);
    return add(add(mul(fwd, Math.sin(lean)), mul(right, Math.sin(sway) * cl)), [0, cl * Math.cos(sway), 0]);
  }
  private shoulder(t: number, s: Side): Vec3 {
    const c = this.core(t);
    return add(add(c.hips, mul(c.axis, this.build.shoulder * c.squash)), mul(rightOf(c.torsoYaw), (s === 'R' ? 1 : -1) * this.build.chest * 0.92));
  }
  private bodyPoint(t: number, right: number, up: number, forward: number): Vec3 {
    const c = this.core(t);
    return add(add(c.hips, mul(c.axis, up)), add(mul(rightOf(c.torsoYaw), right), mul(forwardOf(c.torsoYaw), forward)));
  }
  private resolve(target: Target, t: number): Vec3 {
    if (typeof target === 'function') return target(t);
    return Array.isArray(target) ? target : this.bodyPoint(t, target.right, target.up, target.forward);
  }

  private handAt(t: number, s: Side): Vec3 {
    const b = this.build;
    const c = this.core(t);
    let amount = 0;
    for (const w of this.armSwing) amount += w.amount * ramp(t, w.t0, w.t0 + 7) * (1 - ramp(t, w.t1 - 5, w.t1 + 6));
    // Each arm swings with the opposite leg.
    // Averaging nearby frames turns the quick foot swing into a pendulum that trails it slightly.
    let rel = 0;
    if (amount > 0) {
      for (const [d, w] of PENDULUM) {
        const k = this.core(t + d);
        rel += w * clamp((s === 'L' ? k.relR : k.relL) / 0.3, -1.2, 1.2);
      }
      rel *= amount;
    }
    const swing = this.channel(s === 'L' ? 'swingL' : 'swingR', t) + rel * 0.62 + c.lean * 0.15;
    const bend = Math.max(0.05, this.channel(s === 'L' ? 'bendL' : 'bendR', t) + Math.max(0, rel) * 0.95 + Math.abs(rel) * 0.15);
    const out = this.channel(s === 'L' ? 'outL' : 'outR', t);
    const f = forwardOf(c.torsoYaw);
    const r = mul(rightOf(c.torsoYaw), s === 'R' ? 1 : -1);
    const seg = (a: number): Vec3 => add(add(mul(f, Math.sin(a) * Math.cos(out)), mul(r, Math.sin(out))), [0, -Math.cos(a) * Math.cos(out), 0]);
    let p = add(this.shoulder(t, s), add(mul(seg(swing), b.arm), mul(seg(swing + bend), b.arm)));
    for (const h of this.hands[s]) {
      if (t <= h.t) continue;
      const w = ramp(t, h.t, h.t + h.in, h.ease);
      const gone = Number.isFinite(h.end) ? ramp(t, h.end, h.end + h.out) : 0;
      if (gone >= 1) continue;
      const q = lerp3(p, this.resolve(h.target, t), w * (1 - gone));
      const travel = Math.sin(Math.PI * clamp(w, 0, 1));
      // Keep a moving hand in front of the body instead of passing through it.
      p = add(q, add([0, h.arc * travel, 0], mul(f, 0.05 * travel)));
    }
    return p;
  }
  private nearSide(target: Vec3, t: number): Side {
    const c = this.core(t);
    return dot(sub(target, c.root), rightOf(c.yaw)) >= -0.001 ? 'R' : 'L';
  }
  /** Smallest lean and crouch that let the hand touch the target. */
  private reachFor(target: Vec3, t: number, s: Side): { lean: number; crouch: number } {
    const b = this.build;
    const c = this.core(t);
    const fwd = forwardOf(c.yaw);
    const right = rightOf(c.yaw);
    let best = { lean: 0, crouch: 0 };
    let bestCost = Infinity;
    for (let lean = 0; lean <= 1.25; lean += 0.05) {
      for (let crouch = 0; crouch <= 0.4; crouch += 0.02) {
        const hips = add(add(c.root, [0, b.hip - crouch, 0]), mul(fwd, -0.2 * lean * (1 - 0.35 * lean)));
        const sh = add(add(hips, mul(this.axis(lean, 0, fwd, right), b.shoulder)), mul(right, (s === 'R' ? 1 : -1) * b.chest * 0.92));
        const miss = Math.max(0, dist(sh, target) - b.arm * 1.96);
        const cost = miss * 100 + lean * 0.5 + crouch * 1.3;
        if (cost < bestCost) {
          bestCost = cost;
          best = { lean, crouch };
        }
      }
    }
    return best;
  }

  private lookAngles(t: number, c: ReturnType<Actor['computeCore']>) {
    let hy = 0;
    let hp = 0;
    let ey = 0;
    let ep = 0;
    for (const l of this.looks) {
      if (t < l.t) break;
      let yaw = 0;
      let pitch = 0;
      if (l.target) {
        const d = sub(this.resolve(l.target, t), c.headBase);
        yaw = wrapPi(Math.atan2(d[0], d[2]) - c.torsoYaw);
        pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2]));
      }
      const e = ramp(t, l.t, l.t + 2, 'out');
      const h = ramp(t, l.t + 2, l.t + 10);
      ey = lerp(ey, clamp(yaw, -1.5, 1.5), e);
      ep = lerp(ep, clamp(pitch, -0.9, 0.9), e);
      hy = lerp(hy, clamp(yaw, -1.2, 1.2) * 0.82, h);
      hp = lerp(hp, clamp(pitch, -0.6, 0.7) * 0.6, h);
    }
    return { headYaw: hy, headPitch: hp, eyeX: clamp((ey - hy) / 0.55, -1, 1), eyeY: clamp((ep - hp) / 0.5, -1, 1) };
  }
  private faceIndex(t: number): number {
    let i = -1;
    while (i < this.faces.length - 1 && this.faces[i + 1].t <= t) i++;
    return i;
  }
  private expression(t: number): Expression {
    const i = this.faceIndex(t);
    return i < 0 ? 'neutral' : this.faces[i].e;
  }
  private blink(t: number): boolean {
    for (const l of this.looks) if (t >= l.t && t < l.t + 2) return true;
    const period = 83 + ((this.seed * 17) % 31);
    return (t + this.seed * 37) % period < 3;
  }
}

export const actor = (o?: ActorOptions): Actor => new Actor(o);
