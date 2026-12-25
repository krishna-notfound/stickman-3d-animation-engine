/**
 * One weapon in a fight, from its sheath to the hand, through the air and into the ground. The hand is moved by the fighter;
 * the weapon says which way it points, follows the hand exactly, keeps out of bodies, and stays on its own side of the
 * weapon it meets. `at(frame)` is where it is, `trail(frame)` where it has just been.
 */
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
  | { kind: 'hand'; side: Side }
  | { kind: 'worn'; on: 'belt' | 'back' }
  | { kind: 'air'; from: number; to: (t: number) => Spot; until: number; turns: number; lift: number; /** How far it swings out on its way, to pass beside somebody. */ aside?: Vec3 }
  | { kind: 'follows'; at: (t: number) => Spot; quiet?: boolean }
  | { kind: 'gone' }
  | { kind: 'lies'; spot: Spot; stuck: boolean; since: number };
/** While two weapons touch: this one stays on the side `n` of the other one. */
export interface Latch { t0: number; t1: number; foe: Tool; n: Vec3; /** Added afterwards, where two weapons would have passed through each other. */ found?: boolean }
export interface TrailPoint { tip: Vec3; mid: Vec3; /** 0 now, 1 at the end of the trail. */ age: number; /** Metres that the tip moves in one frame. */ speed: number }

/** How a hand holds each stance, filled by `defineReady`. */
const READY = new Map<string, { main: Way; off?: Way }>();
export const defineReady = (stance: string, main: Way, off?: Way): void => void READY.set(stance, { main, off });
const REST: Way = { y: [0.12, -0.55, 0.8] };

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
  owner: Fighter;
  /** The hand that leads it. The second hand of a long grip is the other one. */
  hand: Side;
  readonly off: boolean;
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
  /** The last cut, for whoever parries it. */
  cutting?: { hit: number; at: Vec3; y: Vec3; v: Vec3 };
  private cache = new Map<number, Spot>();
  /** Counts up with every change, so that nothing old is kept. */
  private seen = -1;

  constructor(owner: Fighter, weapon: string | Weapon, o: { hand: Side; off?: boolean; worn?: 'belt' | 'back'; place?: Holster; drawn?: boolean; colors?: WeaponColors }) {
    this.weapon = typeof weapon === 'string' ? weaponOf(weapon) : weapon;
    this.colors = o.colors ?? {};
    this.owner = owner;
    this.hand = o.hand;
    this.off = !!o.off;
    this.worn = o.worn;
    this.place = o.place;
    this.turns = [];
    this.turnBase = this.way(REST);
    this.where = [{ t: -Infinity, w: o.drawn || !o.worn ? { kind: 'hand', side: o.hand } : { kind: 'worn', on: o.worn } }];
    this.two = new Track<number>(0, (a, b, w) => a + (b - a) * w);
    owner.along.push(this);
    owner.after.push((p, t) => this.hold(p, t));
  }
  /** 1 for the right hand, -1 for the left one. */
  get k(): number { return this.hand === 'R' ? 1 : -1; }
  get long(): number { return this.weapon.long; }
  /** Half of the thickness where weapons meet. */
  get thick(): number { return Math.min(0.02, this.weapon.thick ?? 0.012); }

  // ---------------------------------------------------------------- planning
  private stir(): this { this.owner.changed(); this.cache.clear(); return this; }
  cut(t: number): void {
    this.ways = this.ways.filter((g) => g.t0 < t - 1e-6);
    this.two.cut(t);
    this.where = this.where.filter((g) => g.t < t - 1e-6);
    this.latches = this.latches.map((l) => (l.t1 > t ? { ...l, t1: t } : l)).filter((l) => l.t1 > l.t0);
    this.stir();
  }
  mark(): () => void {
    const [ways, two, where, latches, hand, owner, loose] = [[...this.ways], this.two.copy(), [...this.where], [...this.latches], this.hand, this.owner, this.loose];
    return () => { this.ways = [...ways]; this.two.list = [...two]; this.where = [...where]; this.latches = [...latches]; this.loose = loose; this.hand = hand; this.owner = owner; this.stir(); };
  }
  guard(t0: number, t1: number): void {
    if (this.whereAt(t0).kind !== 'hand') return;
    const r = READY.get(this.owner.stance);
    this.turn(t0, t1, (this.off ? r?.off : r?.main) ?? REST);
    if (this.weapon.grip2 !== undefined && !this.off) this.both(t0 + (t1 - t0) * 0.4, t1, this.owner.gear.oneHand ? 0 : 1);
  }
  done(t: number): void { if (this.inHand(t) && !this.owner.down) this.turn(t, t + 14, this.off ? { y: [0, 1, 0], x: [1, 0, 0] } : ['staff', 'spear', 'bow'].includes(this.weapon.as) ? { y: [0.08, 0.98, 0.1] } : REST); }
  /** How much the second hand holds on. */
  heldByBoth(t: number): number { return this.weapon.grip2 === undefined || this.off || !this.inHand(t) ? 0 : this.holds(t); }
  private holds(t: number): number { return this.loose.reduce((w, [a, b]) => w * (1 - ramp(t, a - 5, a) * (1 - ramp(t, b, b + 6))), clamp(this.two.at(t), 0, 1)); }
  /** Looks at the finished movement: wherever the second hand cannot reach the shaft it lets go in time, and takes hold again after. */
  reachOrLetGo(from: number, to: number): this {
    if (this.weapon.grip2 === undefined || this.off) return this;
    this.loose = [];
    this.stir();
    const list: [number, number][] = [];
    for (let f = from; f <= to; f++) {
      if (this.heldByBoth(f) < 0.99) continue;
      const p = this.owner.actor.pose(f);
      const s = this.at(f);
      const v = sub((this.hand === 'L' ? p.armR : p.armL).end, s.at);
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
  /** From this frame on it is in a hand. */
  take(t: number, side: Side = this.hand, by: Fighter = this.owner): this {
    if (by !== this.owner) {
      this.owner.along.splice(this.owner.along.indexOf(this), 1);
      by.along.push(this);
      by.after.push((p, q) => { if (q >= t) this.hold(p, q); });
      this.owner = by;
    }
    this.hand = side;
    return this.put(t, { kind: 'hand', side });
  }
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
    this.put(t0, { kind: 'air', from: t0, to: typeof to === 'function' ? to : () => to, until: t1, turns: o.turns ?? 2, lift: o.lift ?? 1, aside: o.aside });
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
  planned(t: number): { y: Vec3; x: Vec3 } { const r = this.turnAt(this.owner.bones(t).body, t); return { y: spun(r, [0, 1, 0]), x: spun(r, [1, 0, 0]) }; }
  /** Where it is for a body in this pose, when it is in the hand. */
  private solve(p: Pose, t: number): Spot {
    const at = (this.hand === 'L' ? p.armL : p.armR).end;
    const o = this.owner;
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
      const arm = norm(sub(at, (this.hand === 'L' ? p.armL : p.armR).mid));
      const bent = Math.acos(clamp(dot(arm, y), -1, 1));
      if (bent > WRIST) to(turnAbout(y, norm(bent > 3.1 ? edgeFor(y, x) : cross(y, arm)), bent - WRIST));
      to(this.clear(at, y, t, p));
      const l = this.latches.find((m) => t >= m.t0 && t <= m.t1);
      if (l && l.foe.inHand(t)) for (let i = 0; i < 2; i++) { const b = this.beside(at, y, t, l); if (i && dot(b, y) > 0.99999) break; to(b); to(this.clear(at, y, t, p)); }
    }
    if (led > 0 && led < 1) { const r2 = slerp(quatOf(y, norm(square(x, y))), quatOf(y0, x0), led); y = spun(r2, [0, 1, 0]); x = spun(r2, [1, 0, 0]); if (this.weapon.as !== 'shield') { const n = norm(this.clear(at, y, t, p)); x = carried(x, y, n); y = n; } }
    return { at, y, x: norm(square(x, y)) };
  }
  /** Turned just as far that it passes outside of every body, and over the ground. */
  private clear(at: Vec3, y: Vec3, t: number, p: Pose): Vec3 {
    const [lo, hi] = [-this.weapon.end, this.weapon.long];
    const F = torsoFrame(p);
    const own = { hips: p.hips, trunk: { r: F.x, u: F.y, f: F.z }, chest: { r: mul(F.x, -1), u: F.y, f: F.z }, headBase: p.headCenter, squash: p.squash };
    const all: [Parameters<typeof pushedOut>[2], Fighter['build'], number][] = [[own, p.build, 0.014]];
    const room = this.weapon.blunt ? Math.min(0.02, (this.weapon.thick ?? 0.012) * 0.5) : 0.03;
    for (const o of this.owner.others) { const c = trunkOf(o, t); if (Math.abs(c.hips[0] - at[0]) + Math.abs(c.hips[2] - at[2]) < 3) all.push([c, o.build, room]); }
    const ground = this.owner.actor.groundAt(at[0], at[2]) + 0.012;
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
        const from = c === own ? 0.12 : lo;
        const top = add(c.hips, mul(c.trunk.u, b.torso * c.squash));
        for (const [u, v] of [[c.headBase, c.headBase], [c.hips, top]] as const) {
          const s = nearestOn(at, y, from, hi, u, v);
          const q = add(at, mul(y, s));
          push(s, sub(pushedOut(q, r, c, b), q));
        }
      }
      for (const s of [hi, lo]) { const e = at[1] + y[1] * s; if (e < ground) push(s, [0, ground - e, 0]); }
      if (moved < 0.003) break;
    }
    return y;
  }
  /** Beside the other weapon, never through it. */
  private beside(at: Vec3, y: Vec3, t: number, l: Latch): Vec3 {
    const o = l.foe.at(t);
    const need = this.thick + l.foe.thick;
    const w = l.found ? 1 : 1 - ramp(t, l.t1 - 2, l.t1);
    for (let i = 0; i < 4; i++) {
      const { s, t: u } = lines(at, y, o.at, o.y);
      if ((s < 0.05 && s > -0.1) || s < -this.weapon.end || s > this.weapon.long * 1.05 || u < -l.foe.weapon.end || u > l.foe.weapon.long * 1.05) return y;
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
    const main = this.hand === 'L' ? p.armL : p.armR;
    main.end = solidHand({ ...p, headPop: 0 }, this.hand);
    const g = this.takenAt(t) ? undefined : this.weapon.grip2;
    const k = g === undefined || this.off ? 0 : this.holds(t);
    if (k <= 0) return;
    const s = this.solve(p, t);
    const arm = this.hand === 'L' ? p.armR : p.armL;
    const goal = add(s.at, mul(s.y, this.slide(s, arm.a, p)));
    const pole = sub(arm.mid, mul(add(arm.a, arm.end), 0.5));
    const ik = twoBone(arm.a, lerp3(arm.end, goal, k), p.build.arm, p.build.arm, add(pole, [0, -0.02, 0]), 1.15);
    arm.mid = ik.mid;
    arm.end = ik.end;
  }
  /** Where the second hand holds: at its place, or as far along a pole as the arm needs. */
  private slide(s: Spot, shoulder: Vec3, p: Pose): number {
    const g = this.weapon.grip2!;
    if (this.weapon.as !== 'staff' && this.weapon.as !== 'spear') return g;
    const v = sub(s.at, shoulder);
    const b = dot(v, s.y);
    const R = p.build.arm * 2 * 0.985;
    const d = b * b - (dot(v, v) - R * R);
    const [lo, hi] = d <= 0 ? [-b, -b] : [-b - Math.sqrt(d), -b + Math.sqrt(d)];
    return clamp(clamp(g, lo, hi), Math.min(0.11, g), 0.62);
  }
  /** The place of the second hand along the weapon on a frame, for the fingers. */
  secondAt(p: Pose, s: Spot): number { return dot(sub((this.hand === 'L' ? p.armR : p.armL).end, s.at), s.y); }
  /** The place of the sheath, and of the weapon while it is in it. */
  sheathAt(t: number): Spot {
    const o = this.owner;
    // Only the trunk is asked for, so that a hand may be sent to the grip.
    return this.wornOn(!o.held || (t >= o.held.from && t <= o.held.until) ? { ...o.core(t), build: o.build } as unknown as Pose : this.place ? { ...o.actor.bodyAt(t), build: o.build } as unknown as Pose : o.actor.pose(t), t);
  }
  /** Is it out, and what does its scabbard do? For a weapon that hangs on the design. */
  coverState(t: number): GearState { return stateOf(this.place!, this.owner.build, this.pulls, t, this.whereAt(t).kind !== 'worn'); }
  private wornOn(p: Pose, t: number): Spot {
    if (this.place) return spotOf(this.place, p, this.coverState(t), this.owner.actor.groundAt(p.hips[0], p.hips[2]));
    const F = torsoFrame(p);
    // `x` of the body points to its left.
    const k = this.hand === 'R' ? 1 : -1;
    const b = p.build;
    const at = (v: Vec3): Vec3 => add(F.at, add(mul(F.x, v[0] * k), add(mul(F.y, v[1]), mul(F.z, v[2]))));
    const dir = (v: Vec3): Vec3 => norm(sub(at(v), F.at));
    const deep = b.depth * (b.waist / 0.165);
    if (this.worn === 'back') { const y = dir([0.58, -0.81, 0.02]); return { at: at([-0.21 * (b.chest / 0.115), b.torso * 1.02, -deep * 0.95 - 0.055]), y, x: edgeFor(y, dir([0.8, 0.6, 0])) }; }
    const grip = at([b.waist * 1.0 + 0.045, 0.1, 0.1]);
    let y = dir([0.16, -0.6, -0.78]);
    // Nobody who lies has it in the ground.
    const low = this.owner.actor.groundAt(grip[0], grip[2]) + 0.03;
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
    if (w.kind === 'hand') return this.solve(this.owner.body(t), t);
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
    const from = this.solve(this.owner.body(w.from), w.from);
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
