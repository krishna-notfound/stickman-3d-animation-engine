/**
 * Somebody who fights from the back of an animal. The seat is that of `actor.ride()`; on top of it this rider sits more upright,
 * turns and leans out of the saddle, holds the reins in one hand and a weapon in the other, which swings in the rhythm of the
 * animal. A `Rider` is also a `Fighter`, so everything that reads fighters (weapons, answers, measures) reads riders too.
 */
import type { Actor, Core, FootPose, Side } from '../../actor.ts';
import type { Creature } from '../../animals/creature.ts';
import { stationAt, skinAt } from '../../animals/pose.ts';
import { Riding } from '../../animals/ride.ts';
import { add, clamp, dist, dot, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, sub, type Vec3 } from '../../math.ts';
import { arm, armsOf, type Arming } from '../blades/arm.ts';
import { Tool } from '../blades/tool.ts';
import { Fighter, type Bones, type Ease, type Half } from '../rig.ts';
import { flatFrame, inFrame } from '../space.ts';

export interface RiderOptions {
  name?: string;
  /** What is in the hands: 'sword', 'sword and shield', 'lance', 'spear', 'mace', 'bow', 'banner' ... or nothing. */
  weapon?: Arming | null;
  /** The hand with the weapon. The other one holds the reins. */
  hand?: Side;
  /** 0 in the saddle, 1 behind it. */
  seat?: number;
  /** From when to when they sit there. Without it always. */
  from?: number; until?: number;
  /** Drives the animal (the usual), or is only carried, like an archer in a howdah. */
  drives?: boolean;
  seed?: number;
}
/** How a weapon is carried: beside the hip, ready to strike, under the arm, pointed at the enemy, or lifted to the sky. */
export type Carry = 'rest' | 'high' | 'couched' | 'forward' | 'raised';
/** A direction or a place beside the rider: [out to the side of the weapon, up, forward], in the frame of the animal. */
export type Beside = Vec3;
const FAR = 1e6;

/** The seat of a fighting rider: that of riding, with the trunk and the hands of the fight. */
class FightSeat extends Riding {
  private r: Rider;
  private seen = '';
  constructor(r: Rider, from: number, until: number, seat: number, hands: 'reins' | 'waist' | 'free') {
    super(r.horse, r.actor, { on: -FAR, seated: -FAR, off: Infinity, end: Infinity }, { side: 'L', seat, rise: false, mount: 'none', dismount: 'none', hands });
    this.r = r;
    // The seat can be asked for its places before somebody sits there: for the way through the air to it.
    this.from = from <= 0 ? -FAR : from;
    this.until = until;
    this.wide = r.horse.look.build.trunk[4]?.[2] ?? 0.25;
  }
  /** Something of the plan has changed: nothing old is kept. Asked before every look at the body. */
  settle(): void {
    const now = `${this.r.version()}|${this.r.horse.version}`;
    if (now === this.seen) return;
    this.seen = now;
    (this.r.actor as unknown as { coreCache: Map<number, Core> }).coreCache.clear();
  }
  body(t: number, own: Core): Core { return this.r.bend(super.body(t, own), t); }
  hand(t: number, s: Side, own: Vec3): Vec3 {
    // Somebody who sits behind with empty hands holds on to the one in front.
    if (this.r.seatNo > 0 && !this.r.weapon) return super.hand(t, s, own);
    const w = this.r.reining(t, s);
    const held = w > 0 ? this.r.rein(t, s) : own;
    return w >= 1 ? held : lerp3(this.r.handSpot(t, s), held, w);
  }
}

export class Rider extends Fighter {
  readonly horse: Creature;
  readonly seatNo: number;
  readonly drives: boolean;
  readonly from: number;
  /** Frame when they leave the animal. */
  off: number;
  /** Frame from which the arm with the weapon is free for the next blow. */
  busy = -Infinity;
  private seat: FightSeat;
  /** How much each hand holds the reins, 0 to 1, written by `reins`. */
  private reinKeys: Record<Side, { t0: number; t1: number; v: number }[]> = { L: [], R: [] };
  /** Weapons are drawn between these frames only: a broken lance, or a sword that somebody else goes on with. */
  readonly windows = new Map<Tool, [number, number]>();

  constructor(actor: Actor, horse: Creature, o: RiderOptions = {}) {
    const hand = o.hand ?? 'R';
    super(actor, Math.max(0, o.from ?? 0), { name: o.name ?? 'rider', lead: hand === 'R' ? 'L' : 'R', stance: 'calm', seed: o.seed ?? 1 });
    this.horse = horse;
    this.seatNo = o.seat ?? 0;
    this.drives = o.drives ?? this.seatNo === 0;
    this.from = o.from ?? 0;
    this.off = o.until ?? Infinity;
    this.seat = new FightSeat(this, this.from, this.off, this.seatNo, this.drives ? 'reins' : this.seatNo > 0 ? 'waist' : 'free');
    actor.carriedBy(this.seat);
    horse.riders.push({ who: actor, from: this.from <= 0 ? -FAR : this.from, until: this.off, seat: this.seatNo, hands: this.drives });
    horse.changed();
    // The hand of the weapon waits beside the hip, the other one on the thigh.
    this.rest(-2, -1);
    if (o.weapon) this.arm(o.weapon);
    actor.override(this.from <= 0 ? -FAR : this.from, FAR, (p, t) => { if (t <= this.off) for (const fn of this.after) fn(p, t); });
    if (this.drives) { this.reins('back', -2, -1, o.weapon ? 0 : 1); this.reins('front', -2, -1, 1); knot(this); }
  }
  /** Weapons in the hands, drawn already. */
  arm(what: Arming): void {
    const w = typeof what === 'string' ? what.replace(/^\s*lance\b/i, 'jousting lance') : { ...what, main: what.main.replace(/^\s*lance$/i, 'jousting lance') };
    const a = arm(this, w, { drawn: true });
    for (const t of a.all) this.windows.set(t, [-Infinity, Infinity]);
    // A bow is held by the hand of the reins: then those lie on the neck.
    this.carry(-2, -1);
    if (a.off) this.shield(-2, -1);
    this.others = [];
  }
  get weapon(): Tool | undefined { return armsOf(this)?.main; }
  get guardTool(): Tool | undefined { return armsOf(this)?.off; }
  get kind(): string { return this.weapon?.weapon.as ?? 'none'; }
  /** 1 when the weapon is in the right hand. */
  get out(): number { return this.m; }

  // ---------------------------------------------------------------- the body on the seat
  /** The seated body with the trunk of the fight: more upright than somebody who only rides, turned, and leaning out. */
  bend(S: Core, t: number): Core {
    const f = forwardOf(S.yaw);
    const r = rightOf(S.yaw);
    const calm = 0.55;
    // A big animal sways its riders less than the numbers of a horse say.
    const lean = clamp(Math.asin(clamp(dot(S.axis, f), -1, 1)) * calm + this.value('lean', t), -0.75, 1.15);
    const sway = clamp(Math.asin(clamp(dot(S.axis, r) / Math.max(0.2, Math.cos(lean)), -1, 1)) + this.value('sway', t), -1, 1);
    const cl = Math.cos(lean);
    const axis: Vec3 = add(add(mul(f, Math.sin(lean)), mul(r, Math.sin(sway) * cl)), [0, cl * Math.cos(sway), 0]);
    const torsoYaw = S.yaw + this.value('twist', t);
    // The weight goes to the other side of the saddle, along the leather.
    const hips = add(S.hips, mul(r, this.value('shiftR', t)));
    const b = this.build;
    const torsoTop = add(hips, mul(axis, b.torso * S.squash));
    const headAxis = norm(add(axis, [0, 0.55 + Math.abs(lean) * 0.4, 0]));
    return { ...S, hips, axis, sway, lean: lean * 0.1, torsoYaw, front: forwardOf(torsoYaw), side: rightOf(torsoYaw), torsoTop, headBase: add(torsoTop, mul(headAxis, b.head * 0.84)) };
  }
  bones(t: number): Bones {
    if (!this.seat) return super.bones(t);
    const c = this.actor.middle(t);
    const body = flatFrame(c.yaw);
    const trunk = { r: rightOf(c.yaw), u: c.axis, f: forwardOf(c.yaw) };
    const foot = (s: Side) => { const p = this.seat.foot(t, s, null as never); return { p: p.toe, d: norm(sub(p.toe, p.ankle)), g: 0 }; };
    return { root: c.root, yaw: c.yaw, body, pelvis: body, trunk, chest: { r: c.side, u: c.axis, f: c.front }, hips: c.hips, top: c.torsoTop, neck: norm(sub(c.headBase, c.torsoTop)), headBase: c.headBase, get feet() { return { L: foot('L'), R: foot('R') }; }, squash: c.squash, lean: 0, sway: 0, flip: 0 } as Bones;
  }
  body(t: number) { return this.actor.pose(t); }
  /** A point beside the shoulder of a hand, in the frame of the animal. */
  besideShoulder(t: number, h: Half | Side, d: Beside, far = 1): Vec3 { const c = this.bones(t).body; return inFrame(this.shoulder(t, h), c, d[0] * far * this.m, d[1] * far, d[2] * far); }
  /** A direction in the world. */
  dir(t: number, d: Beside): Vec3 { const c = this.bones(t).body; return norm(inFrame([0, 0, 0], c, d[0] * this.m, d[1], d[2])); }

  // ---------------------------------------------------------------- hands
  /** Where a free hand is: its plan, and the swing that the gait gives to the arm. */
  handSpot(t: number, s: Side): Vec3 {
    const p = super.handAt(t, s);
    const w = this.value('alive', t);
    if (w <= 0) return p;
    const { g, k, phase } = this.horse.stride(t);
    // The arm is loose: it comes down a little after the body, and forward when the forehand falls.
    const a = 2 * Math.PI * (g.bob[0] * (phase - g.bob[2]) - 0.17);
    return add(p, mul(add(mul([0, 1, 0], 0.045 * Math.cos(a)), mul(forwardOf(this.bones(t).yaw), 0.03 * Math.sin(a))), w * k));
  }
  handAt(t: number, h: Half | Side): Vec3 { if (!this.seat) return super.handAt(t, h); const p = this.actor.arm(t, this.side(h)); return p.end; }
  /** How much a hand holds the reins. */
  reining(t: number, s: Side): number {
    let v = 0;
    for (const k of this.reinKeys[s]) if (t >= k.t0) v = lerp(v, k.v, ramp(t, k.t0, k.t1));
    return v;
  }
  /** A hand takes the reins (1) or lets go (0). */
  reins(h: Half | Side, t0: number, t1: number, v: number): this {
    const s = this.side(h);
    this.reinKeys[s] = [...this.reinKeys[s].filter((k) => k.t0 < t0), { t0, t1, v }];
    return this.changed();
  }
  /** The place of the reins for this hand: side by side when both hold them, in the middle for one hand. */
  rein(t: number, s: Side): Vec3 {
    const q = this.horse.reins(t);
    const both = Math.min(this.reining(t, 'L'), this.reining(t, 'R'));
    const lifted = this.value('h', t) - this.build.hip;
    const at = add(lerp3(lerp3(q.at, q[s], 0.35), q[s], both), [0, lifted, 0]);
    // A camel carries its neck far and low: there the hands stay before the lap, as near to the neck as the arm allows.
    const S = this.shoulder(t, s);
    const most = this.build.arm * 2 * 0.93;
    if (dist(S, at) <= most) return at;
    const lap = this.lap(t);
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (dist(S, lerp3(lap, at, m)) <= most) lo = m; else hi = m; }
    return lerp3(lap, at, lo);
  }
  /** Before the lap, where hands rest on every animal. */
  lap(t: number): Vec3 { const s = this.horse.seat(t, this.seatNo); return add(s.at, add(mul(s.dir, 0.3), mul(s.up, 0.2))); }
  /** Where the reins end: in the hands that hold them, or on the neck. */
  reinsAt(t: number): { L: Vec3; R: Vec3 } {
    const p = this.actor.pose(t);
    const hand = { L: p.armL.end, R: p.armR.end };
    const [l, r] = [this.reining(t, 'L'), this.reining(t, 'R')];
    const n = this.horse.pose(t).neck;
    const lies = (s: Side) => skinAt(stationAt(n, 2.2), 0.5 - (s === 'L' ? 1 : -1) * 0.02, 0.012 * this.horse.size).at;
    // A hand that lets go gives its rein to the other one.
    const end = (s: Side): Vec3 => { const [mine, its] = s === 'L' ? [l, r] : [r, l]; const o = s === 'L' ? 'R' : 'L'; const other = lerp3(lies(s), hand[o], its); return lerp3(other, hand[s], mine); };
    return { L: end('L'), R: end('R') };
  }
  /** Both hands to where they rest without a weapon. */
  private rest(t0: number, t1: number): void {
    this.hand('back', t0, t1, { right: 0.24, up: 0.06, forward: 0.16 });
    this.hand('front', t0, t1, { right: -0.24, up: 0.06, forward: 0.16 });
  }
  /** Turn the weapon: a direction beside the rider, or a function of the frame that gives one in the world. */
  aimAt(tool: Tool, t0: number, t1: number, y: Beside | ((t: number) => Vec3), x?: Beside | ((t: number) => Vec3), ease: Ease = 'inOut'): this {
    const Y = typeof y === 'function' ? y : (t: number) => this.dir(t, y);
    const X = typeof x === 'function' ? x : x ? (t: number) => this.dir(t, x) : (t: number) => add(this.dir(t, [0, -0.3, 1]), [0, 0, 0]);
    tool.turn(t0, t1, (t) => ({ y: Y(t), x: X(t) }), ease);
    return this;
  }
  /** The weapon as it is carried between two blows. `high` for an attack, `couched` for a lance under the arm. */
  carry(t0: number, t1: number, how: Carry = 'rest'): this {
    const w = this.weapon;
    if (!w) return this;
    const as = w.weapon.as;
    this.key('alive', t0, t1, how === 'couched' ? 0.35 : 1);
    const put = (hand: { right: number; up: number; forward: number }, y: Beside, x?: Beside, elbow?: Vec3) => { this.hand('back', t0, t1, hand, { elbow }); this.aimAt(w, t0, t1, y, x); };
    if (how === 'raised') put({ right: 0.27, up: 1.02, forward: 0.1 }, [0.05, 1, 0.06], undefined, [0.9, 0.1, -0.2]);
    else if (as === 'bow') {
      // The lower end hangs beside the animal; on a platform it stays over the floor.
      const floor = this.horse.platform;
      this.hand('front', t0, t1, { right: -0.22, up: floor ? 0.36 : 0.12, forward: 0.3 });
      this.aimAt(w, t0, t1, floor ? [-0.45, 0.4, 0.8] : [0.42, 0.75, 0.45]);
      this.hand('back', t0, t1, { right: 0.22, up: 0.1, forward: 0.18 });
    } else if (as === 'spear') {
      if (how === 'couched') put({ right: 0.25, up: 0.24, forward: 0.13 }, [0.04, 0.03, 1], undefined, [0.9, -0.2, -0.6]);
      else if (how === 'high') put({ right: 0.27, up: 0.62, forward: 0.02 }, [0.05, -0.12, 1]);
      else put({ right: 0.3, up: 0.1, forward: 0.2 }, [0.12, 1, 0.12]);
    } else if (as === 'mace') put(how === 'high' ? { right: 0.3, up: 0.72, forward: 0 } : { right: 0.28, up: 0.26, forward: 0.12 }, how === 'high' ? [0.1, 0.9, -0.35] : [0.25, 0.9, -0.4]);
    else if (how === 'high') put({ right: 0.26, up: 0.8, forward: 0.08 }, [0.1, 0.95, 0.2]);
    else if (how === 'forward') put({ right: 0.2, up: 0.62, forward: 0.42 }, [0.05, 0.28, 1]);
    else put({ right: 0.3, up: 0.16, forward: 0.2 }, [0.14, 0.9, 0.3]);
    return this;
  }
  /**
   * The shield at the arm of the reins. `toward` is where its face looks: [away from the weapon is negative, up, forward].
   * With `lift` the arm holds it out before the body, and the reins hang for that time.
   */
  shield(t0: number, t1: number, toward?: Beside, lift?: number): this {
    const s = this.guardTool;
    if (!s) return this;
    // Without a wish it covers the side away from the weapon, half to the front.
    const d: Beside = toward ?? [-0.85, 0, 0.5];
    const n = (t: number) => this.dir(t, [d[0], 0, d[2]]);
    // Its face looks along x cross y, so the edge stands square on it.
    this.aimAt(s, t0, t1, (t) => norm(add([0, 1, 0], mul(n(t), -d[1]))), (t) => { const f = n(t); return [f[2], 0, -f[0]] as Vec3; });
    if (lift !== undefined) { this.hand('front', t0, t1, (t) => this.besideShoulder(t, 'front', add(mul(norm(d), 0.42), [0, -0.12 + lift, 0]))); this.reins('front', t0, t1, 0); }
    else if (this.drives) this.reins('front', t0, t1, 1);
    return this;
  }
  /** Where the front of the shield is, and where it looks. */
  shieldFace(t: number): { at: Vec3; n: Vec3 } | null {
    const s = this.guardTool;
    if (!s || !s.inHand(t)) return null;
    const q = s.at(t);
    const n: Vec3 = [q.x[1] * q.y[2] - q.x[2] * q.y[1], q.x[2] * q.y[0] - q.x[0] * q.y[2], q.x[0] * q.y[1] - q.x[1] * q.y[0]];
    return { at: add(q.at, mul(n, 0.115)), n };
  }

  // ---------------------------------------------------------------- getting off
  /** The seat lets go at this frame. What the body does then is the work of `leave.ts`. */
  release(t: number): void {
    this.off = t;
    this.seat.until = t;
    const r = this.horse.riders.find((q) => q.who === this.actor && q.seat === this.seatNo && q.from <= t);
    if (r) r.until = t;
    this.horse.changed();
    this.changed();
  }
  /** Where a foot is while they sit there. */
  footAtSeat(t: number, s: Side): FootPose { return this.seat.foot(t, s, null as never); }
  /** They sit on the animal on this frame. */
  sits(t: number): boolean { return t >= this.from && t <= this.off; }
}

const tied = new WeakSet<Creature>();
/** The reins of an animal go to the hand that really holds them. */
function knot(r: Rider): void {
  const h = r.horse;
  const list = (knots.get(h) ?? knots.set(h, []).get(h))!;
  list.push(r);
  if (tied.has(h)) return;
  tied.add(h);
  const own = h.handsAt.bind(h);
  h.handsAt = (t) => { const q = list.find((x) => x.sits(t)); return q ? q.reinsAt(t) : own(t); };
}
const knots = new WeakMap<Creature, Rider[]>();
