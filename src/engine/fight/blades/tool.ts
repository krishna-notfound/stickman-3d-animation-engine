/**
 * One weapon in a fight, from its sheath to the hand, through the air and into the ground. The hand is moved by the fighter;
 * the weapon says which way it points, follows the hand exactly, keeps out of bodies, and stays on its own side of the
 * weapon it meets. `at(frame)` is where it is, `trail(frame)` where it has just been.
 *
 * It belongs to somebody only for a time. Every change stands on one frame in one list: in the scabbard, in whose hand and in which
 * one, in the air, on the ground. Ask `ownerAt(frame)`, `handOn(frame)`, `heldBy(fighter, frame)`; `owner` and `hand` are only what was
 * planned last. While two pull at it, one leads it and the other one holds on: `seize`.
 */
import { poseAboard } from '../../aboard.ts';
import type { Pose, Side } from '../../actor.ts';
import { add, clamp, dot, forwardOf, len, lerp3, mul, norm, ramp, rightOf, sub, twoBone, type EaseName, type Vec3 } from '../../math.ts';
import { torsoFrame } from '../../shape.ts';
import { solidHand } from '../../solid/limbs.ts';
import { G } from '../falls.ts';
import { pushedOut, Track, type Along, type Ease, type Fighter, type Go } from '../rig.ts';
import { cross, turnAbout, type Frame3 } from '../space.ts';
import { carried, edgeFor, lines, nearestOn, quatOf, slerp, spun, square, type Quat, type Spot } from './space.ts';
import { weaponOf, type Weapon, type WeaponColors } from './weapons.ts';
import { spotOf, type GearState, type Holster } from '../../carry/places.ts';
import { stateOf, type Pull } from '../../carry/gear.ts';

/** Which way a weapon points: to its tip and with its edge, as [right, up, forward] of the body, written for the right hand. */
export interface Way { y: Vec3; x?: Vec3 }
type Turn = (q: Frame3, t: number) => Quat;
type Where =
  | { kind: 'hand'; side: Side; /** Whose, if it is not the first one who had it. */ by?: Fighter; /** It is the second weapon of this one, in the free hand. */ off?: boolean }
  | { kind: 'worn'; on: 'belt' | 'back' }
  | { kind: 'air'; from: number; to: (t: number) => Spot; until: number; turns: number; lift: number; /** It stays where it comes down. */ rests?: boolean; /** How far it swings out on its way, to pass beside somebody. */ aside?: Vec3 }
  | { kind: 'follows'; at: (t: number) => Spot; quiet?: boolean }
  | { kind: 'gone' }
  | { kind: 'lies'; spot: Spot; stuck: boolean; since: number };
/** While two weapons touch: this one stays on the side `n` of the other one. */
export interface Latch { t0: number; t1: number; foe: Tool; n: Vec3; /** Added afterwards, where two weapons would have passed through each other. */ found?: boolean }
/** A hand of somebody else on it, at a place along its length. */
export interface Grasp { by: Fighter; side: Side; t0: number; t1: number; at: (t: number) => number }
export interface TrailPoint { tip: Vec3; mid: Vec3; /** 0 now, 1 at the end of the trail. */ age: number; /** Metres that the tip moves in one frame. */ speed: number }

/** How a hand holds each stance, filled by `defineReady`. */
const READY = new Map<string, { main: Way; off?: Way }>();
export const defineReady = (stance: string, main: Way, off?: Way): void => void READY.set(stance, { main, off });
const REST: Way = { y: [0.12, -0.55, 0.8] };
/** On the way down it goes out to the side, along the body: nobody falls onto his own blade. */
const FALLS: Way = { y: [0.5, 1, 0] };

/** The trunk and head of somebody, during the fight and after it. */
function trunkOf(o: Fighter, t: number): Parameters<typeof pushedOut>[2] {
  if (!o.held || (t >= o.held.from && t <= o.held.until)) return o.bones(t);
  const c = o.actor.middle(t);
  const q = { r: c.side, u: c.axis, f: c.front };
  return { hips: c.hips, trunk: q, chest: q, headBase: c.headBase, squash: c.squash };
}
/** Further than this from the line of the forearm no wrist can bend. */
const WRIST = 2.25;

export class Tool implements Along {
  readonly weapon: Weapon;
  readonly colors: WeaponColors;
  /** Who has it at the end of what is planned so far. For a frame ask `ownerAt`. */
  owner: Fighter;
  /** Who had it first: the scabbard stays there. */
  readonly home: Fighter;
  private readonly homeHand: Side;
  /** The hand that leads it, at the end of what is planned so far. The second hand of a long grip is the other one. */
  hand: Side;
  off: boolean;
  private readonly homeOff: boolean;
  /** Everybody whose plan moves it. */
  private readonly joined: Set<Fighter>;
  /** It has been in more than one hand. */
  moved = false;
  /** Hands of others that hold on to it. */
  grasps: Grasp[] = [];
  /** Where along its length the hand holds it: 0 is the grip. Only for what is caught somewhere else. */
  private slips?: Track<number>;
  /** Where its sheath hangs. */
  readonly worn?: 'belt' | 'back';
  /** Its place on the design of its owner: then the person is drawn with the scabbard. */
  readonly place?: Holster;
  /** Every time it runs out of its scabbard or back in. */
  readonly pulls: Pull[] = [];
  private where: { t: number; w: Where }[];
  private turns: Track<Quat>[];
  private turnBase: Turn;
  private ways: { t0: number; t1: number; to: Turn; ease: Ease }[] = [];
  /** How much the second hand holds on, 0 to 1. */
  private two: Track<number>;
  /** From when to when the arm is too short for its place on the shaft: the second hand is open then. */
  private loose: [number, number][] = [];
  /** How far a bow is drawn, 0 to 1, and the way of a lash from the handle to its end. */
  pull: (t: number) => number = () => 0;
  lash?: (t: number) => Vec3[];
  latches: Latch[] = [];
  /** While it slides in or out of the sheath, which way it points is decided there. */
  guided: { t0: number; t1: number }[] = [];
  /** Somebody else moves and draws it for a while: a gun with its own slide, trigger and kick, between the holster and the holster. */
  readonly taken: { from: number; until: number; at: (t: number) => Spot; end?: (t: number) => void }[] = [];
  /** From when to when it rolls through open fingers: no wrist holds it back then. For the wheels of a staff or a stick. `near` is where the second hand holds meanwhile, along the shaft. */
  rolls: { t0: number; t1: number; near?: number }[] = [];
  /** The last cut, for whoever parries it. */
  cutting?: { hit: number; at: Vec3; y: Vec3; v: Vec3 };
  private cache = new Map<number, Spot>();
  /** Counts up with every change, so that nothing old is kept. */
  private seen = -1;

  constructor(owner: Fighter, weapon: string | Weapon, o: { hand: Side; off?: boolean; worn?: 'belt' | 'back'; place?: Holster; drawn?: boolean; colors?: WeaponColors }) {
    this.weapon = typeof weapon === 'string' ? weaponOf(weapon) : weapon;
    this.colors = o.colors ?? {};
    this.owner = this.home = owner;
    this.joined = new Set([owner]);
    this.hand = this.homeHand = o.hand;
    this.off = this.homeOff = !!o.off;
    this.worn = o.worn;
    this.place = o.place;
    this.turns = [];
    this.turnBase = this.way(REST);
    this.where = [{ t: -Infinity, w: o.drawn || !o.worn ? { kind: 'hand', side: o.hand } : { kind: 'worn', on: o.worn } }];
    this.two = new Track<number>(0, (a, b, w) => a + (b - a) * w);
    owner.along.push(this);
    owner.after.push((p, t) => { if (this.ownerAt(t) === owner) this.hold(p, t); });
  }
  /** 1 for the right hand, -1 for the left one. */
  get k(): number { return this.hand === 'R' ? 1 : -1; }
  get long(): number { return this.weapon.long; }
  /** Half of the thickness where weapons meet. */
  get thick(): number { return Math.min(0.02, this.weapon.thick ?? 0.012); }

  // ---------------------------------------------------------------- planning
  private stir(): this { this.owner.changed(); this.cache.clear(); return this; }
  cut(t: number): void { this.cutBy(this.home, t); }
  /** Somebody forgets what they had planned. Only what is in the own hand is forgotten with it: what flies goes on, and what somebody else has taken stays there. */
  private cutBy(f: Fighter, t: number): void {
    const w = this.whereAt(t - 1e-4);
    const had = w.kind === 'hand' ? this.ownerAt(t - 1e-4) : w.kind === 'worn' ? this.home : null;
    const later = this.where.filter((g) => g.t >= t - 1e-6);
    // The next hand of somebody else: both have agreed on it.
    const next = later.find((g) => g.w.kind === 'hand' && (g.w.by ?? this.home) !== f)?.t ?? Infinity;
    if (had !== f && (had || this.moved)) return;
    const gone = (x: number) => x >= t - 1e-6 && x < next - 0.03;
    this.ways = this.ways.filter((g) => !gone(g.t0));
    this.two.list = this.two.list.filter((g) => !gone(g.t0));
    if (had && next === Infinity) this.where = this.where.filter((g) => g.t < t - 1e-6);
    // In the air or on the ground: they do not pick it up any more. It comes down all the same (see `liesAt`), and what they were about to catch is caught.
    else if (!had && next === Infinity && !(w.kind === 'air' && later[0]?.w.kind === 'hand')) this.where = this.where.filter((g) => g.t < t - 1e-6);
    this.latches = this.latches.map((l) => (l.t1 > t && l.t0 < next ? { ...l, t1: Math.max(t, Math.min(l.t0, t)) } : l)).filter((l) => l.t1 > l.t0);
    if (this.rolls.length) this.rolls = this.rolls.filter((g) => g.t0 < t || g.t0 >= next).map((g) => (g.t0 >= next ? g : { ...g, t1: Math.min(g.t1, t) }));
    const last = [...this.where].reverse().find((g) => g.w.kind === 'hand')?.w as { side: Side; by?: Fighter; off?: boolean } | undefined;
    if (this.moved) { this.owner = last?.by ?? this.home; this.hand = last?.side ?? this.homeHand; this.off = last?.off ?? this.homeOff; }
    this.stir();
  }
  mark(): () => void {
    const [ways, two, where, latches, hand, owner, loose, off, moved, grasps, slips] = [[...this.ways], this.two.copy(), [...this.where], [...this.latches], this.hand, this.owner, this.loose, this.off, this.moved, [...this.grasps], this.slips?.copy()];
    const rolls = [...this.rolls];
    return () => { this.ways = [...ways]; this.two.list = [...two]; this.where = [...where]; this.latches = [...latches]; this.loose = loose; this.rolls = [...rolls]; this.hand = hand; this.owner = owner; this.off = off; this.moved = moved; this.grasps = [...grasps]; if (this.slips) this.slips.list = [...(slips ?? [])]; this.stir(); };
  }
  guard(t0: number, t1: number): void { this.guardBy(this.home, t0, t1); }
  private guardBy(f: Fighter, t0: number, t1: number): void {
    if (this.whereAt(t0).kind !== 'hand' || this.ownerAt(t0) !== f) return;
    const r = READY.get(f.stance);
    const off = this.offAt(t0);
    this.turn(t0, t1, f.down ? FALLS : (off ? r?.off : r?.main) ?? REST);
    if (this.weapon.grip2 !== undefined && !off) this.both(t0 + (t1 - t0) * 0.4, t1, f.gear.oneHand ? 0 : 1);
  }
  done(t: number): void { this.doneBy(this.home, t); }
  private doneBy(f: Fighter, t: number): void { if (this.heldBy(f, t) && !f.down) this.turn(t, t + 14, this.offAt(t) ? { y: [0, 1, 0], x: [1, 0, 0] } : ['staff', 'spear', 'bow'].includes(this.weapon.as) ? { y: [0.08, 0.98, 0.1] } : REST); }
  /** Somebody new may move it: their plan and their body know it from now on. */
  private join(f: Fighter): void {
    if (this.joined.has(f)) return;
    this.joined.add(f);
    f.along.push({ cut: (t) => this.cutBy(f, t), mark: () => this.mark(), guard: (a, b) => this.guardBy(f, a, b), done: (t) => this.doneBy(f, t) });
    f.after.push((p, t) => { if (this.ownerAt(t) === f) this.hold(p, t); });
  }
  /** How much the second hand holds on. */
  heldByBoth(t: number): number { return this.weapon.grip2 === undefined || this.offAt(t) || !this.inHand(t) ? 0 : this.holds(t); }
  private holds(t: number): number { return this.loose.reduce((w, [a, b]) => w * (1 - ramp(t, a - 5, a) * (1 - ramp(t, b, b + 6))), clamp(this.two.at(t), 0, 1)); }
  /** Looks at the finished movement: wherever the second hand cannot reach the shaft it lets go in time, and takes hold again after. */
  reachOrLetGo(from: number, to: number): this {
    if (this.weapon.grip2 === undefined || (this.off && !this.moved)) return this;
    this.loose = [];
    this.stir();
    const list: [number, number][] = [];
    for (let f = from; f <= to; f++) {
      if (this.heldByBoth(f) < 0.99) continue;
      const p = poseAboard(this.ownerAt(f).actor, f);
      const s = this.at(f);
      const v = sub((this.handOn(f) === 'L' ? p.armR : p.armL).end, s.at);
      if (len(sub(v, mul(s.y, dot(v, s.y)))) < 0.004) continue;
      const last = list[list.length - 1];
      if (last && f - last[1] < 16) last[1] = f; else list.push([f, f]);
    }
    this.loose = list.map(([a, b]) => [a - 1, b + 1]);
    return this.stir();
  }
  private way(w: Way): Turn {
    const k = this.k;
    return (q) => { const d = (v: Vec3): Vec3 => add(mul(q.r, v[0] * k), add(mul(q.u, v[1]), mul(q.f, v[2]))); const y = norm(d(w.y)); return quatOf(y, edgeFor(y, w.x && d(w.x), q)); };
  }
  /** Points somewhere: a way of the body, or a function of the frame that gives directions in the world. */
  turn(t0: number, t1: number, to: Way | ((t: number) => { y: Vec3; x: Vec3 }), ease: Ease = 'inOut'): this {
    const f: Turn = typeof to === 'function' ? (_q, t) => { const w = to(t); const y = norm(w.y); return quatOf(y, edgeFor(y, w.x)); } : this.way(to);
    let i = this.ways.length;
    while (i > 0 && this.ways[i - 1].t0 > t0) i--;
    this.ways.splice(i, 0, { t0, t1, to: f, ease });
    return this.stir();
  }
  /** The second hand takes hold (1) or lets go (0). */
  both(t0: number, t1: number, w: number): this { this.two.add({ t0, t1, to: w, ease: 'inOut', arc: 0 } as Go<number>); return this.stir(); }
  private put(t: number, w: Where): this { this.where = [...this.where.filter((g) => g.t < t - 1e-6), { t, w }]; return this.stir(); }
  /** From this frame on it is in a hand, also in the hand of somebody else. Before that frame nothing changes. */
  take(t: number, side: Side = this.hand, by: Fighter = this.owner, o: { off?: boolean } = {}): this {
    const off = o.off ?? this.off;
    if (by !== this.owner || side !== this.hand || off !== this.off) {
      this.moved = true;
      this.join(by);
      // Whoever moved it until now has let go, and it does not lean on other weapons any more.
      for (const g of this.taken) if (g.until > t && g.from < t) { g.until = t; g.end?.(t); }
      if (by !== this.owner) this.latches = this.latches.map((l) => (l.t1 > t ? { ...l, t1: t } : l)).filter((l) => l.t1 > l.t0);
      this.owner = by;
    }
    this.hand = side;
    this.off = off;
    return this.put(t, { kind: 'hand', side, by, off });
  }
  /**
   * Out of the hand of one into the hand of another on this frame, without a jump: it points where it pointed, and the new hand holds it
   * at `at` along its length. That hand has to be there already, see `seize`. Later it slides to the grip by itself, in `slide` frames.
   */
  pass(t: number, side: Side, by: Fighter, o: { off?: boolean; at?: number; slide?: number; /** Frame on which it begins to slide. */ from?: number } = {}): this {
    const was = () => { const s = this.at(t - 0.03); return { y: s.y, x: s.x }; };
    this.take(t, side, by, o);
    this.both(t - 0.02, t - 0.01, 0);
    this.turn(t - 0.02, t - 0.01, was, 'linear');
    if (o.at || this.slips) { this.slip(t - 0.02, t - 0.01, o.at ?? 0); if (o.at) this.slip(o.from ?? t + 1, (o.from ?? t + 1) + (o.slide ?? 8), 0); }
    return this;
  }
  /** The hand that leads it moves along it: 0 is the grip. */
  slip(t0: number, t1: number, at: number): this { (this.slips ??= new Track<number>(0, (a, b, w) => a + (b - a) * w)).add({ t0, t1, to: at, ease: 'inOut', arc: 0 }); return this.stir(); }
  /** Where along its length the leading hand holds it on a frame. */
  slipAt(t: number): number { return this.slips ? this.slips.at(t) : 0; }
  /** Somebody else takes hold of it while it is still led by its owner: from `t0` on the hand is on it, `at` metres from the grip, until `t1`. The hand comes there in `reach` frames. */
  seize(by: Fighter, side: Side, t0: number, t1: number, at: number | ((t: number) => number), o: { reach?: number; elbow?: Vec3; ease?: Ease } = {}): this {
    const f = typeof at === 'function' ? at : () => at;
    const on = (t: number): Vec3 => { const q = Math.min(t, t1 - 0.03); const s = this.at(q); return add(s.at, mul(s.y, f(q))); };
    by.hand(side, t0 - (o.reach ?? 5), t0, on, { ease: o.ease ?? 'inOut', elbow: o.elbow });
    const g: Grasp = { by, side, t0, t1, at: f };
    this.grasps.push(g);
    by.after.push((p, t) => {
      if (t < t0 || t >= t1 || !this.grasps.includes(g) || !this.graspHolds(g, t)) return;
      const arm = side === 'L' ? p.armL : p.armR;
      const ik = twoBone(arm.a, on(t), p.build.arm, p.build.arm, add(sub(arm.mid, mul(add(arm.a, arm.end), 0.5)), [0, -0.02, 0]), 1.15);
      arm.mid = ik.mid; arm.end = ik.end;
    });
    return this.stir();
  }
  /** Whether that hand is still there: nobody holds on to what is in the own hand or has gone. */
  private graspHolds(g: Grasp, t: number): boolean { return this.inHand(t) && this.ownerAt(t) !== g.by; }
  /** The hands of others that are on it on a frame. */
  graspsAt(t: number): Grasp[] { return this.grasps.filter((g) => t >= g.t0 && t < g.t1 && this.graspHolds(g, t)); }
  /** From this frame on it is moved and drawn by somebody else. */
  give(t: number, at: (t: number) => Spot, end?: (t: number) => void): this { this.giveBack(t); this.taken.push({ from: t, until: Infinity, at, end }); return this.stir(); }
  /** And back again: it goes on from where it is held then. */
  giveBack(t: number): this {
    const g = this.takenAt(t) ?? this.taken.find((q) => q.until === Infinity);
    if (!g) return this;
    const s = g.at(t);
    g.until = t;
    g.end?.(t);
    return this.turn(t - 0.02, t - 0.01, () => ({ y: s.y, x: s.x }), 'linear');
  }
  takenAt(t: number) { return this.taken.find((g) => t >= g.from && t < g.until); }
  sheathe(t: number): this { return this.put(t, this.worn ? { kind: 'worn', on: this.worn } : { kind: 'hand', side: this.hand }); }
  /** Leaves the hand at `t0` and turns through the air until `t1`. */
  fly(t0: number, t1: number, to: Spot | ((t: number) => Spot), o: { turns?: number; stuck?: boolean; lift?: number; aside?: Vec3 } = {}): this {
    this.put(t0, { kind: 'air', from: t0, to: typeof to === 'function' ? to : () => to, until: t1, turns: o.turns ?? 2, lift: o.lift ?? 1, rests: typeof to !== 'function', aside: o.aside });
    if (typeof to !== 'function') this.where.push({ t: t1, w: { kind: 'lies', spot: to, stuck: !!o.stuck, since: t1 } });
    return this.stir();
  }
  /** Lies or stands somewhere from a frame on. */
  lay(t: number, spot: Spot, stuck = false): this { return this.put(t, { kind: 'lies', spot, stuck, since: -1e6 }); }
  /** Goes where a function says: an arrow on the string, or in somebody's shield. */
  follow(t: number, at: (t: number) => Spot, quiet = false): this { return this.put(t, { kind: 'follows', at, quiet }); }
  /** Not there yet, or not any more: an arrow in the quiver. */
  hide(t: number): this { return this.put(t, { kind: 'gone' }); }
  /** From `t0` to `t1` this one stays on the side `n` of the other weapon. */
  latch(l: Latch): this {
    // Only one of two yields to the other, or nobody could be placed.
    l.foe.latches = l.foe.latches.map((m) => (m.foe === this && m.t1 > l.t0 - 0.01 ? { ...m, t1: l.t0 - 0.01 } : m)).filter((m) => m.t1 > m.t0);
    this.latches = this.latches.filter((m) => m.t0 < l.t0).map((m) => ({ ...m, t1: Math.min(m.t1, l.t0) }));
    this.latches.push(l);
    return this.stir();
  }

  /** The same, added when everything else is planned: it never touches what is there. Returns false when there is no room for it. */
  keepOff(l: Latch): boolean {
    if (l.foe.latches.some((m) => m.foe === this && m.t0 < l.t1 && m.t1 > l.t0)) return false;
    const next = this.latches.filter((m) => m.t0 > l.t0 + 0.01).reduce((x, m) => Math.min(x, m.t0), Infinity);
    this.latches = [...this.latches.map((m) => (m.t0 <= l.t0 + 0.01 && m.t1 > l.t0 ? { ...m, t1: l.t0 - 0.01 } : m)).filter((m) => m.t1 > m.t0), { ...l, t1: Math.min(l.t1, next - 0.01), found: true }];
    this.stir();
    return true;
  }

  // ---------------------------------------------------------------- reading
  whereAt(t: number): Where { let w = this.where[0].w; for (const g of this.where) { if (g.t > t + 1e-6) break; w = g.w; } return w; }
  inHand(t: number): boolean { return this.whereAt(t).kind === 'hand'; }
  /** The last hand it was in until a frame, or the first one that ever had it. */
  private lastHand(t: number): { side: Side; by?: Fighter; off?: boolean } | undefined {
    let h: { side: Side; by?: Fighter; off?: boolean } | undefined;
    for (const g of this.where) { if (g.t > t + 1e-6) break; if (g.w.kind === 'hand') h = g.w; }
    return h;
  }
  /** Whose it is on a frame. In the air and on the ground: the last one who held it. */
  ownerAt(t: number): Fighter { return this.moved ? this.lastHand(t)?.by ?? this.home : this.home; }
  /** The hand that leads it on a frame, or did so last. */
  handOn(t: number): Side { return this.moved ? this.lastHand(t)?.side ?? this.homeHand : this.homeHand; }
  offAt(t: number): boolean { return this.moved ? this.lastHand(t)?.off ?? this.homeOff : this.homeOff; }
  /** It lies on the ground or is stuck in it, and nobody has it. Also when a flight is over whose landing nobody wrote down. */
  liesAt(t: number): boolean { const w = this.whereAt(t); return w.kind === 'lies' || (w.kind === 'air' && !!w.rests && t >= w.until); }
  /** It is in a hand of this one on a frame. */
  heldBy(f: Fighter, t: number): boolean { return this.inHand(t) && this.ownerAt(t) === f; }
  private turnAt(q: Frame3, t: number): Quat {
    let i = this.ways.length - 1;
    while (i >= 0 && !(this.ways[i].t0 < t && this.ways[i].t1 <= t)) i--;
    let v = i < 0 ? this.turnBase(q, t) : this.ways[i].to(q, t);
    for (i++; i < this.ways.length; i++) {
      const g = this.ways[i];
      if (g.t0 >= t) break;
      const u = clamp((t - g.t0) / Math.max(1e-6, g.t1 - g.t0), 0, 1);
      v = slerp(v, g.to(q, t), typeof g.ease === 'function' ? g.ease(u) : ramp(u, 0, 1, g.ease as EaseName));
    }
    return v;
  }
  /** Which way it is meant to point, without asking where the hands are: for the other hand that has to follow it. */
  planned(t: number): { y: Vec3; x: Vec3 } { const r = this.turnAt(this.ownerAt(t).bones(t).body, t); return { y: spun(r, [0, 1, 0]), x: spun(r, [1, 0, 0]) }; }
  /** Where it is for a body in this pose, when it is in the hand. */
  private solve(p: Pose, t: number): Spot {
    const main = this.handOn(t) === 'L' ? p.armL : p.armR;
    const at = main.end;
    const o = this.ownerAt(t);
    const slip = this.slipAt(t);
    const fights = !o.held || (t >= o.held.from && t <= o.held.until);
    const q: Frame3 = fights ? o.bones(t).body : { r: rightOf(p.torsoYaw), u: [0, 1, 0], f: forwardOf(p.torsoYaw) };
    const r = this.turnAt(q, t);
    let y = spun(r, [0, 1, 0]);
    let x = spun(r, [1, 0, 0]);
    const to = (d: Vec3) => { const n = norm(d); x = carried(x, y, n); y = n; };
    // Halfway in its sheath it can only point one way.
    const led = this.guided.reduce((w, g) => Math.max(w, ramp(t, g.t0 - 3, g.t0) * (1 - ramp(t, g.t1, g.t1 + 2))), 0);
    const [x0, y0] = [x, y];
    if (this.weapon.as !== 'shield' && led < 1) {
      const arm = norm(sub(at, main.mid));
      const bent = Math.acos(clamp(dot(arm, y), -1, 1));
      if (bent > WRIST && !this.rolls.some((g) => t >= g.t0 && t <= g.t1)) to(turnAbout(y, norm(bent > 3.1 ? edgeFor(y, x) : cross(y, arm)), bent - WRIST));
      to(this.clear(at, y, t, p, slip));
      const l = this.latches.find((m) => t >= m.t0 && t <= m.t1);
      if (l && l.foe.inHand(t)) for (let i = 0; i < 2; i++) { const b = this.beside(at, y, t, l, slip); if (i && dot(b, y) > 0.99999) break; to(b); to(this.clear(at, y, t, p, slip)); }
    }
    if (led > 0 && led < 1) { const r2 = slerp(quatOf(y, norm(square(x, y))), quatOf(y0, x0), led); y = spun(r2, [0, 1, 0]); x = spun(r2, [1, 0, 0]); if (this.weapon.as !== 'shield') { const n = norm(this.clear(at, y, t, p, slip)); x = carried(x, y, n); y = n; } }
    return { at: slip ? sub(at, mul(y, slip)) : at, y, x: norm(square(x, y)) };
  }
  /** Turned just as far that it passes outside of every body, and over the ground. */
  private clear(at: Vec3, y: Vec3, t: number, p: Pose, slip = 0): Vec3 {
    const owner = this.ownerAt(t);
    const [lo, hi] = slip ? [-this.weapon.end - slip, this.weapon.long - slip] : [-this.weapon.end, this.weapon.long];
    const F = torsoFrame(p);
    const own = { hips: p.hips, trunk: { r: F.x, u: F.y, f: F.z }, chest: { r: mul(F.x, -1), u: F.y, f: F.z }, headBase: p.headCenter, squash: p.squash };
    const all: [Parameters<typeof pushedOut>[2], Fighter['build'], number][] = [[own, p.build, 0.014]];
    const room = this.weapon.blunt ? Math.min(0.02, (this.weapon.thick ?? 0.012) * 0.5) : 0.03;
    for (const o of owner.others) { const c = trunkOf(o, t); if (Math.abs(c.hips[0] - at[0]) + Math.abs(c.hips[2] - at[2]) < 3) all.push([c, o.build, room]); }
    const ground = owner.actor.groundAt(at[0], at[2]) + 0.012;
    for (let i = 0; i < 9; i++) {
      let moved = 0;
      const push = (s: number, by: Vec3) => {
        const l = Math.hypot(...by);
        if (l < 1e-4 || Math.abs(s) < 0.1) return;
        moved = Math.max(moved, l);
        const k = Math.min(1, (0.5 * Math.abs(s)) / l);
        y = norm(add(y, mul(square(by, y), k / s)));
      };
      for (const [c, b, r] of all) {
        // What stands out behind the hand is long too on a staff that is held in its middle: it goes round the own head as well.
        const spans = c === own ? (this.weapon.end > 0.6 ? [[0.12, hi], [lo, -0.12]] : [[0.12, hi]]) : [[lo, hi]];
        const top = add(c.hips, mul(c.trunk.u, b.torso * c.squash));
        for (const [u, v] of [[c.headBase, c.headBase], [c.hips, top]] as const) {
          for (const [s0, s1] of spans) {
            const s = nearestOn(at, y, s0, s1, u, v);
            const q = add(at, mul(y, s));
            push(s, sub(pushedOut(q, r, c, b), q));
          }
        }
      }
      for (const s of [hi, lo]) { const e = at[1] + y[1] * s; if (e < ground) push(s, [0, ground - e, 0]); }
      if (moved < 0.003) break;
    }
    return y;
  }
  /** Beside the other weapon, never through it. */
  private beside(at: Vec3, y: Vec3, t: number, l: Latch, slip = 0): Vec3 {
    const [end, long] = slip ? [this.weapon.end + slip, this.weapon.long - slip] : [this.weapon.end, this.weapon.long];
    const o = l.foe.at(t);
    const need = this.thick + l.foe.thick;
    const w = l.found ? 1 : 1 - ramp(t, l.t1 - 2, l.t1);
    for (let i = 0; i < 4; i++) {
      const { s, t: u } = lines(at, y, o.at, o.y);
      if ((s < 0.05 && s > -0.1) || s < -end || s > long * 1.05 || u < -l.foe.weapon.end || u > l.foe.weapon.long * 1.05) return y;
      const gap = dot(sub(add(at, mul(y, s)), add(o.at, mul(o.y, u))), l.n);
      if (gap >= need - 1e-4) return y;
      y = norm(add(y, mul(l.n, ((need - gap) * w) / s)));
      if (w < 1) return y;
    }
    return y;
  }
  /** Called while the body is posed: the hand comes out of the own body, and the second hand goes to the grip. */
  private hold(p: Pose, t: number): void {
    const w = this.whereAt(t);
    if (w.kind !== 'hand') return;
    const side = this.handOn(t);
    const main = side === 'L' ? p.armL : p.armR;
    main.end = solidHand({ ...p, headPop: 0 }, side);
    const g = this.takenAt(t) ? undefined : this.weapon.grip2;
    const k = g === undefined || this.offAt(t) ? 0 : this.holds(t);
    if (k <= 0) return;
    const s = this.solve(p, t);
    const arm = side === 'L' ? p.armR : p.armL;
    const goal = add(s.at, mul(s.y, this.slide(s, arm.a, p, t)));
    const pole = sub(arm.mid, mul(add(arm.a, arm.end), 0.5));
    const ik = twoBone(arm.a, lerp3(arm.end, goal, k), p.build.arm, p.build.arm, add(pole, [0, -0.02, 0]), 1.15);
    arm.mid = ik.mid;
    arm.end = ik.end;
  }
  /** Where the second hand holds: at its place, or as far along a pole as the arm needs. */
  private slide(s: Spot, shoulder: Vec3, p: Pose, t: number): number {
    const g = this.rolls.reduce((v, q) => (q.near === undefined ? v : v + (q.near - v) * ramp(t, q.t0, q.t0 + 4) * (1 - ramp(t, q.t1, q.t1 + 4))), this.weapon.grip2!);
    if (this.weapon.as !== 'staff' && this.weapon.as !== 'spear') return g;
    const v = sub(s.at, shoulder);
    const b = dot(v, s.y);
    const R = p.build.arm * 2 * 0.985;
    const d = b * b - (dot(v, v) - R * R);
    const [lo, hi] = d <= 0 ? [-b, -b] : [-b - Math.sqrt(d), -b + Math.sqrt(d)];
    return clamp(clamp(g, lo, hi), Math.min(0.11, g), 0.62);
  }
  /** The place of the second hand along the weapon on a frame, for the fingers. */
  secondAt(p: Pose, s: Spot, t: number = p.frame): number { return dot(sub((this.handOn(t) === 'L' ? p.armR : p.armL).end, s.at), s.y); }
  /** The place of the sheath, and of the weapon while it is in it. */
  sheathAt(t: number): Spot {
    const o = this.home;
    // Only the trunk is asked for, so that a hand may be sent to the grip.
    return this.wornOn(!o.held || (t >= o.held.from && t <= o.held.until) ? { ...o.core(t), build: o.build } as unknown as Pose : this.place ? { ...o.actor.bodyAt(t), build: o.build } as unknown as Pose : o.body(t), t);
  }
  /** Is it out, and what does its scabbard do? For a weapon that hangs on the design. */
  coverState(t: number): GearState { return stateOf(this.place!, this.home.build, this.pulls, t, this.whereAt(t).kind !== 'worn'); }
  private wornOn(p: Pose, t: number): Spot {
    if (this.place) return spotOf(this.place, p, this.coverState(t), this.home.actor.groundAt(p.hips[0], p.hips[2]));
    const F = torsoFrame(p);
    // `x` of the body points to its left.
    const k = this.homeHand === 'R' ? 1 : -1;
    const b = p.build;
    const at = (v: Vec3): Vec3 => add(F.at, add(mul(F.x, v[0] * k), add(mul(F.y, v[1]), mul(F.z, v[2]))));
    const dir = (v: Vec3): Vec3 => norm(sub(at(v), F.at));
    const deep = b.depth * (b.waist / 0.165);
    if (this.worn === 'back') { const y = dir([0.58, -0.81, 0.02]); return { at: at([-0.21 * (b.chest / 0.115), b.torso * 1.02, -deep * 0.95 - 0.055]), y, x: edgeFor(y, dir([0.8, 0.6, 0])) }; }
    const grip = at([b.waist * 1.0 + 0.045, 0.1, 0.1]);
    let y = dir([0.16, -0.6, -0.78]);
    // Nobody who lies has it in the ground.
    const low = this.home.actor.groundAt(grip[0], grip[2]) + 0.03;
    if (grip[1] + y[1] * this.weapon.long < low) { const v = clamp((low - grip[1]) / this.weapon.long, -1, 0.9); const h = Math.hypot(y[0], y[2]) || 1; const k = Math.sqrt(1 - v * v) / h; y = [y[0] * k, v, y[2] * k]; }
    return { at: grip, y, x: edgeFor(y, dir([0, 0.8, -0.6])) };
  }
  /** Where it is on a frame. */
  at(t: number): Spot {
    const id = Math.round(t * 1000);
    if (this.seen !== this.owner.version()) { this.cache.clear(); this.seen = this.owner.version(); }
    const had = this.cache.get(id);
    if (had) return had;
    const s = this.find(t);
    if (this.cache.size > 4000) this.cache.clear();
    this.cache.set(id, s);
    return s;
  }
  private find(t: number): Spot {
    const g = this.takenAt(t);
    if (g) return g.at(t);
    const w = this.whereAt(t);
    if (w.kind === 'hand') return this.solve(this.ownerAt(t).body(t), t);
    if (w.kind === 'worn') return this.sheathAt(t);
    if (w.kind === 'follows') return w.at(t);
    if (w.kind === 'gone') return { at: [0, -50, 0], y: [0, 1, 0], x: [1, 0, 0] };
    if (w.kind === 'lies') {
      if (!w.stuck || t - w.since > 40) return w.spot;
      // It trembles after it has stuck.
      const d = t - w.since;
      const a = 0.22 * Math.exp(-0.16 * d) * Math.sin(d * 1.5);
      const tip = add(w.spot.at, mul(w.spot.y, this.weapon.long));
      const y = turnAbout(w.spot.y, w.spot.x, a);
      return { at: sub(tip, mul(y, this.weapon.long)), y, x: w.spot.x };
    }
    // From the hand, or up from the ground where it lay.
    const before = this.whereAt(w.from - 0.01);
    const from = before.kind === 'lies' || before.kind === 'air' ? this.at(w.from - 0.01) : this.solve(this.ownerAt(w.from).body(w.from), w.from);
    const to = w.to(t);
    const T = Math.max(1, w.until - w.from);
    const u = clamp((t - w.from) / T, 0, 1);
    // It turns about its heavy middle, which flies in an arc.
    const c = this.weapon.long * 0.32;
    const p = lerp3(add(from.at, mul(from.y, c)), add(to.at, mul(to.y, c)), u);
    p[1] += (G / 2) * w.lift * (u * T) * (T - u * T);
    if (w.aside) { const k = Math.sqrt(Math.max(0, Math.sin(Math.PI * u))); for (let i = 0; i < 3; i++) p[i] += w.aside[i] * k; }
    const way = sub(to.at, from.at);
    let axis = cross([0, 1, 0], [way[0], 0, way[2]]);
    if (Math.hypot(...axis) < 0.05) axis = from.x;
    axis = norm(square(norm(axis), to.y));
    const y1 = turnAbout(to.y, axis, -(1 - u) * Math.PI * 2 * w.turns);
    const y = norm(lerp3(from.y, y1, ramp(u, 0, 0.3)));
    const x = norm(square(lerp3(from.x, turnAbout(to.x, axis, -(1 - u) * Math.PI * 2 * w.turns), ramp(u, 0, 0.3)), y));
    return { at: sub(p, mul(y, c)), y, x };
  }
  /** What was worked out in a fight, in the world: for whoever draws it. A weapon outside of a fight is there already. */
  out(p: Vec3, t: number): Vec3 { return this.ownerAt(t).world?.(p, t) ?? p; }
  outside(s: Spot, t: number): Spot { const at = this.out(s.at, t); const way = (v: Vec3): Vec3 => sub(this.out(add(s.at, v), t), at); return at === s.at ? s : { at, y: way(s.y), x: way(s.x) }; }
  tip(t: number): Vec3 { const s = this.at(t); return add(s.at, mul(s.y, this.weapon.long)); }
  /** The way of the blade in the last frames, for a trail: from old to new. Empty while it moves slowly or is worn. */
  trail(t: number, o: { frames?: number; steps?: number } = {}): TrailPoint[] {
    const n = o.frames ?? 3.5;
    const per = o.steps ?? 5;
    const w = this.whereAt(t);
    if ((w.kind !== 'hand' && w.kind !== 'air' && !(w.kind === 'follows' && !w.quiet)) || this.weapon.as === 'shield' || this.weapon.as === 'bow') return [];
    const N = Math.round(n * per);
    const out: TrailPoint[] = [];
    let last: Vec3 | null = null;
    for (let i = N; i >= 0; i--) {
      const f = t - i / per;
      if (this.whereAt(f) !== w) continue;
      const s = this.at(f);
      const tip = add(s.at, mul(s.y, this.weapon.long * 0.985));
      const speed: number = last ? Math.hypot(tip[0] - last[0], tip[1] - last[1], tip[2] - last[2]) * per : 0;
      out.push({ tip, mid: add(s.at, mul(s.y, this.weapon.long * 0.45)), age: i / N, speed });
      last = tip;
    }
    if (out.length > 1) out[0].speed = out[1].speed;
    return out.some((q) => q.speed > 0.09) ? out : [];
  }
}
