/**
 * The body of a fighter, from the ground up: hips, chest, shoulders, hands and feet each have a line of moves in time, and a
 * later move takes over smoothly from whatever is running. The whole body can tip over, fly and lie. An actor who fights hands
 * the body over for that time (`actor.perform`), and gets it back where the fight left it.
 *
 * Words used here: a fighter stands sideways. `lead` is the side in front. `front` and `back` name hands and feet by that, and
 * every `right` coordinate is written for a left lead and mirrored for a right lead.
 */
import type { Actor, Build, Core, FootPose, LimbPose, Pose, Side } from '../actor.ts';
import { add, clamp, dist, dot, EASE, forwardOf, lerp, lerp3, len, mul, norm, ramp, rightOf, sub, twoBone, wrapPi, type EaseName, type Vec3 } from '../math.ts';
import { poseAboard } from '../aboard.ts';
import { headAngles, squared, turned, within } from '../rest.ts';
import { chestYaw, cross, flatFrame, flipped, flatDist, inFrame, spun, swing, tilted, yawOf, type Frame3 } from './space.ts';
import { stanceOf, type Idle, type Stance } from './stances.ts';
import type { Answer, Hit, Move, MoveCall, Performed, StanceName } from './moves.ts';

/** Numbers that a move can write. Angles are radians, distances metres. */
export const BODY = {
  /** Direction faced, and the turn of the hips and of the chest over the hips, to the left. */
  yaw: 0, hip: 0, twist: 0,
  /** Bent forward, bent to the right. */
  lean: 0, sway: 0,
  /** Height of the hips above the ground, and the hips pushed forward or right of the feet. */
  h: 0.67, shiftF: 0, shiftR: 0,
  /** The whole body tipped: forward, to the right, and turned about its own length. Lying on the back is flip -90 degrees. */
  flip: 0, tilt: 0, spin: 0,
  /** Neck: bent forward and right. Head: turned left, nodded down, tipped, on top of looking at the other one. */
  neckF: 0, neckR: 0, headYaw: 0, headPitch: 0, headRoll: 0,
  /** 1 looks at the other one, 0 lets the head go with the body. */
  look: 1,
  /** Living guard, 0 to 1: bouncing, breathing, small circles of the hands. */
  alive: 1,
  /** 1 keeps arms and free legs outside the body of the others. 0 while they hold each other. */
  solid: 1,
  squash: 1,
} as const;
/**
 * Solid things of the place, for falls against a wall or through a table, and for whoever climbs and jumps over them. `facing` points out of the
 * wall, `size` is half of the top. `blocks` have a flat top for hands and feet: a car, a crate, a low wall; `at` is the middle of the bottom,
 * `size` wide, high, deep, `turn` in radians to the left. `rails` are bars to jump from, to swing on and to vault, at the height of both ends.
 */
export interface Place { walls?: { at: Vec3; facing: Vec3; wide?: number; high?: number }[]; tables?: { at: Vec3; height: number; size?: number }[]; blocks?: { at: Vec3; size: Vec3; turn?: number }[]; rails?: { from: Vec3; to: Vec3 }[] }
export type Part = keyof typeof BODY;
export type Half = 'front' | 'back';
/**
 * Where a hand or foot goes: a point in the world, a function of the frame, or a point on the body, measured from the hips along
 * the leaning trunk: `right` (mirrored with the lead), `up`, `forward`. `chest: true` lets it turn with the shoulders.
 */
export type Aim = Vec3 | ((t: number) => Vec3) | { right: number; up: number; forward: number; chest?: boolean };
/** A foot: where its ball is, where it points from heel to toe, and how much it carries (1 stands, 0 is free). */
export interface FootAt { p: Vec3; d: Vec3; g: number }
export interface Bones { root: Vec3; yaw: number; body: Frame3; pelvis: Frame3; trunk: Frame3; chest: Frame3; hips: Vec3; top: Vec3; neck: Vec3; headBase: Vec3; feet: Record<Side, FootAt>; squash: number; lean: number; sway: number; flip: number }

/** How a movement begins and ends: a name, or a curve of your own from 0 to 1. */
export type Ease = EaseName | ((u: number) => number);
const curve = (e: Ease) => (typeof e === 'function' ? e : EASE[e]);
export interface Go<T> { t0: number; t1: number; to: T | ((t: number) => T); ease: Ease; arc: number }
/** Moves in time. A later one takes over from the running one. */
export class Track<T> {
  list: Go<T>[] = [];
  base: (t: number) => T;
  mix: (a: T, b: T, w: number) => T;
  constructor(base: T | ((t: number) => T), mix: (a: T, b: T, w: number) => T) {
    this.base = typeof base === 'function' ? (base as (t: number) => T) : () => base;
    this.mix = mix;
  }
  add(g: Go<T>): void {
    let i = this.list.length;
    while (i > 0 && this.list[i - 1].t0 > g.t0) i--;
    this.list.splice(i, 0, g);
  }
  cut(t: number): void { this.list = this.list.filter((g) => g.t0 < t - 1e-6); }
  private first(t: number): number {
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].t0 < t && this.list[i].t1 <= t) return i;
    return -1;
  }
  at(t: number, lift?: (v: T, h: number) => T): T {
    const from = this.first(t);
    const val = (g: Go<T>): T => (typeof g.to === 'function' ? (g.to as (t: number) => T)(t) : g.to);
    let v = from < 0 ? this.base(t) : val(this.list[from]);
    for (let i = from + 1; i < this.list.length; i++) {
      const g = this.list[i];
      if (g.t0 >= t) break;
      const u = clamp((t - g.t0) / Math.max(1e-6, g.t1 - g.t0), 0, 1);
      v = this.mix(v, val(g), curve(g.ease)(u));
      if (g.arc && lift) v = lift(v, g.arc * Math.sin(Math.PI * u));
    }
    return v;
  }
  /** The moves that shape frame `t`: the last finished one and all running ones. */
  active(t: number): Go<T>[] { return this.list.slice(Math.max(0, this.first(t))).filter((g) => g.t0 < t); }
  copy(): Go<T>[] { return [...this.list]; }
}
/**
 * How somebody does what a move or an answer asks for: larger or smaller than it is written. Everything is measured from the own guard:
 * 1 is as written, 0 would not leave the guard. `wind` until `go`, `land` at the contact, `after` until `end`. See `skill/manner.ts`.
 */
export interface Manner { t0: number; go: number; hit: number; end: number; wind: number; land: number; after: number; /** The body in the guard. */ rest: Partial<Record<Part, number>>; /** The hand that goes back for the blow, and where it waits in the guard. */ hand?: { side: Side; rest: (t: number) => Vec3 }; cut?: number }
/** What the level of a fighter does to a blow and to an answer. `exchange()` asks it; without it everything is as written. */
export interface Ways {
  /** Place on the ladder in the art he uses now, 0 to 1. */
  readonly rank: number;
  /** What his blows do, 0 to 1. */
  readonly force: number;
  /** Frames of the wind-up. */
  wind(m: Move, frames: number): number;
  strike(a: Fighter, b: Fighter, m: Move, t: number, c: MoveCall, perform: () => Performed): Performed;
  answer(b: Fighter, a: Fighter, m: Move, hit: Hit, answer: Answer, perform: (size?: number) => Performed): Performed;
  /** Called when both have their part of a blow: nobody's head may end up in the other one. */
  apart(a: Fighter, b: Fighter, hit: number, until: number): void;
  /** His own way to stand in a stance. */
  stand(s: Stance): Stance;
  /** Faces: ready, striking, after a blow that landed. */
  face(when: 'ready' | 'strike' | 'after'): [string, number];
}
interface Nudge { side: Side; t: number; v: Vec3; in: number; hold: number; out: number; cut?: number }
interface Pulse { ch: Part; t: number; v: number; in: number; hold: number; out: number; ease: EaseName; cut?: number }
const NONE: { w: number; is: Idle }[] = [];
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');
const mixFeet = (a: FootAt, b: FootAt, w: number): FootAt => ({ p: lerp3(a.p, b.p, w), d: swing(a.d, b.d, clamp(w, 0, 1)), g: lerp(a.g, b.g, clamp(w, 0, 1)) });
/** Something that is planned together with the body: a sword in the hand, a shield. */
export interface Along { cut(t: number): void; mark(): () => void; /** The body goes back to its guard. */ guard?(t0: number, t1: number): void; /** The fight is over and the actor goes on. */ done?(t: number): void }
/** Any change of any fighter, so that nobody keeps a picture of the others that is not true any more. */
let version = 0;
const mirrored: Partial<Record<Part, true>> = { hip: true, twist: true, sway: true, shiftR: true, tilt: true, spin: true, neckR: true, headYaw: true, headRoll: true };

/** A manner ends within four frames when the plan is thrown away. */
const uncut = (m: { cut?: number }, t: number) => (m.cut === undefined ? 1 : 1 - ramp(t, m.cut, m.cut + 4));
const winding = (m: Manner, t: number) => ramp(t, m.t0, m.t0 + 3) * (1 - ramp(t, m.go - 1, m.hit - 0.5));
/** The factor on a frame: from 1 to `wind`, over to `land` at the contact, to `after`, and back to 1. */
const mannered = (m: Manner, t: number): number => {
  const hits = ramp(t, m.go - 1, m.hit - 0.5) * (1 - ramp(t, m.hit, m.hit + 3));
  const after = ramp(t, m.hit, m.hit + 3) * (1 - ramp(t, m.end - 4, m.end + 5));
  return 1 + ((m.wind - 1) * winding(m, t) + (m.land - 1) * hits + (m.after - 1) * after) * uncut(m, t);
};

/** A point with a radius, moved out of one body. `k` below 1 moves it only a part of the way. */
export function pushedOut(q: Vec3, r: number, c: Pick<Bones, 'hips' | 'trunk' | 'chest' | 'headBase' | 'squash'>, b: Build, k = 1): Vec3 {
  const head = b.head * Math.min(b.headWide ?? 1, b.headTall ?? 1) + r;
  const away = (n: Vec3, most: number, d: number) => { if (d < most) q = add(q, mul(d < 1e-4 ? c.chest.f : mul(n, 1 / d), (most - d) * k)); };
  const u = clamp(dot(sub(q, c.hips), c.trunk.u) / (b.torso * c.squash), 0, 1);
  const n = sub(q, add(c.hips, mul(c.trunk.u, u * b.torso * c.squash)));
  const l = Math.max(1e-6, len(n));
  const w = b.waist * (1 - u) + b.chest * u;
  const h = b.depth * (b.waist / 0.165) * (1.12 - 0.26 * u);
  away(n, Math.hypot((dot(n, c.chest.r) / l) * w, (dot(n, c.chest.f) / l) * h, (dot(n, c.trunk.u) / l) * 0.05) + r, l);
  const m = sub(q, c.headBase);
  away(m, head, len(m));
  return q;
}

export class Fighter {
  readonly actor: Actor;
  readonly name: string;
  readonly start: number;
  /** The side in front, and since when: what was planned before a change keeps its own side. */
  private leads: { t: number; side: Side }[];
  /** The other one: looked at, and faced by `face()`. */
  foe: Fighter | null = null;
  /** Everybody else in the fight, whose bodies are solid for this one. */
  others: Fighter[] = [];
  stance: StanceName;
  /** From this frame on not even the breath moves: he does not get up again. */
  stillFrom = Infinity;
  /** Frame until which this one is busy. */
  free: number;
  /** Frame from which this one can be hit again. */
  open = -Infinity;
  /** Frame until which he does not know where the other one is: turned round by his own swing, sand in the eyes. Nobody turns him back, and he can be hit. */
  lost = -Infinity;
  /** Lies on the ground since the last fall. */
  down = false;
  place: Place = {};
  /** Has not noticed the other one: he stands as he stood, does not turn round and does not raise his hands, until something touches him or he does something. */
  unaware = false;
  /** In full run on the frame `at`: what grows out of a run goes on from there, everything else waits until he has come to a stop. */
  rushing?: { at: number; stops: number };
  /** Room for what others hang on a fighter: a sword, a shield, a cape. The fight itself never reads it. */
  gear: Record<string, unknown> = {};
  /** What is planned together with the body, see `blades/`. */
  readonly along: Along[] = [];
  /** Set by `hold`: from when until when the body belongs wholly to the fight. */
  held?: { from: number; until: number };
  /** Direction to the viewer. */
  view: Vec3 = [0, 0, 1];
  /** Ink drawings are flat cards: who lies before whom during a blow. */
  private layers: { t0: number; t1: number; v: number }[] = [];
  layer(t0: number, t1: number, v: number): this { this.layers = [...this.layers.filter((l) => l.t1 <= t0), { t0, t1, v }]; return this; }
  /** Called for each frame after the body is placed, to correct hands that hold something. */
  readonly after: ((pose: Pose, t: number) => void)[] = [];
  /** What the stances do while they wait, each from its guard on. */
  private idles: { t: number; fn?: Stance['idle']; full: number }[] = [];
  /** How his level moves him. Nothing set: exactly as every move is written. */
  ways?: Ways;
  private manners: Manner[] = [];
  private nudges: Nudge[] = [];
  private parts: Record<Part, Track<number>>;
  private roots: Track<Vec3>;
  private hands: Record<Side, Track<Vec3>>;
  private elbows: Record<Side, Track<Vec3>>;
  private feet: Record<Side, Track<FootAt>>;
  private knees: Record<Side, Track<Vec3>>;
  private pulses: Pulse[] = [];
  private faces: { t: number; e: string; accent: number }[] = [];
  private cache = new Map<number, Bones>();
  private seed: number;

  constructor(actor: Actor, t: number, o: { name?: string; lead?: Side; stance?: StanceName; seed?: number } = {}) {
    this.actor = actor;
    this.name = o.name ?? 'a';
    this.start = t;
    this.free = t;
    this.leads = [{ t: -Infinity, side: o.lead ?? 'L' }];
    this.stance = o.stance ?? 'street';
    this.seed = o.seed ?? 1;
    const p = poseAboard(actor, t);
    const b = actor.build;
    const num = (v: number) => new Track<number>(v, lerp);
    this.parts = Object.fromEntries(Object.entries(BODY).map(([k, v]) => [k, num(v)])) as Record<Part, Track<number>>;
    this.parts.h.base = () => b.hip;
    this.parts.yaw.base = () => p.yaw;
    this.roots = new Track<Vec3>([p.root[0], 0, p.root[2]], lerp3);
    const L = b.foot;
    const foot = (f: FootPose, s: Side) => new Track<FootAt>({ p: [f.toe[0], f.toe[1], f.toe[2]], d: norm(sub(f.toe, f.ankle)), g: 1 }, mixFeet);
    void L;
    this.feet = { L: foot(p.footL, 'L'), R: foot(p.footR, 'R') };
    const rest = (s: Side) => new Track<Vec3>((f: number) => { const c = this.bones(f); return inFrame(c.hips, c.trunk, (s === 'R' ? 1 : -1) * 0.2, 0.0, 0.1); }, lerp3);
    this.hands = { L: rest('L'), R: rest('R') };
    this.elbows = { L: new Track<Vec3>([0.55, -0.65, -0.5], lerp3), R: new Track<Vec3>([0.55, -0.65, -0.5], lerp3) };
    this.knees = { L: new Track<Vec3>([0.25, 0, 1], lerp3), R: new Track<Vec3>([0.25, 0, 1], lerp3) };
  }

  // ---------------------------------------------------------------- names of sides
  /** The side in front, L or R. Change it with `turnLead`. */
  get lead(): Side { return this.leads[this.leads.length - 1].side; }
  turnLead(t: number, side: Side): this { if (side !== this.lead) this.leads.push({ t, side }); return this; }
  private leadAt(t: number): Side { for (let i = this.leads.length - 1; i > 0; i--) if (this.leads[i].t <= t) return this.leads[i].side; return this.leads[0].side; }
  /** 1 for a left lead, -1 for a right one. `mAt` is for functions of the frame. */
  get m(): number { return this.lead === 'L' ? 1 : -1; }
  mAt(t: number): number { return this.leadAt(t) === 'L' ? 1 : -1; }
  side(h: Half | Side, t?: number): Side { const l = t === undefined ? this.lead : this.leadAt(t); return h === 'front' ? l : h === 'back' ? other(l) : h; }
  get build() { return this.actor.build; }

  // ---------------------------------------------------------------- writing
  private touch(): this { version++; this.cache.clear(); if (this.idles.length) this.still.clear(); return this; }
  /** Counts every change of anybody. */
  version(): number { return version; }
  /** Say that something carried by somebody has changed. */
  changed(): this { version++; return this; }
  /** A number of the body goes to `v` between two frames. `right` numbers are written for a left lead. */
  key(ch: Part, t0: number, t1: number, v: number | ((t: number) => number), ease: Ease = 'inOut'): this {
    const k = mirrored[ch] ? this.m : 1;
    this.parts[ch].add({ t0, t1, to: typeof v === 'function' ? (t) => k * v(t) : v * k, ease, arc: 0 });
    return this.touch();
  }
  /** Several at once: `set(10, 16, { lean: 0.3, h: 0.55 }, 'in')`. */
  set(t0: number, t1: number, v: Partial<Record<Part, number>>, ease: Ease = 'inOut'): this {
    for (const [k, x] of Object.entries(v)) this.key(k as Part, t0, t1, x as number, ease);
    return this;
  }
  /** Add something for a moment, on top of everything. */
  pulse(ch: Part, t: number, v: number, inF = 3, hold = 0, out = 8, ease: EaseName = 'out'): this {
    this.pulses.push({ ch, t, v: v * (mirrored[ch] ? this.m : 1), in: inF, hold, out, ease });
    return this.touch();
  }
  /** From here on the guard waits in its own way: see `Stance.idle`. `full` is how lively this guard is. */
  waits(t: number, fn: Stance['idle'], full: number): this {
    const last = this.idles[this.idles.length - 1];
    if (last?.fn === fn && (last || !fn)) return this;
    this.idles.push({ t, fn, full });
    return this.touch();
  }
  private still = new Map<number, { w: number; is: Idle }[]>();
  /** The waiting of a frame and how much of it there is: `alive` goes to 0 when a blow begins, and this with it. */
  private idleAt(t: number): { w: number; is: Idle }[] {
    if (!this.idles.length) return NONE;
    const id = Math.round(t * 100); let v = this.still.get(id); if (v) return v;
    let k = this.idles.length - 1; while (k >= 0 && this.idles[k].t >= t) k--;
    // A new way to wait grows over the old one: nobody's knee is up within one frame.
    const now = this.idles[k]; const before = this.idles[k - 1]; const grown = now ? clamp((t - now.t) / 15, 0, 1) : 0; const alive = this.value('alive', t);
    v = ([[now, grown], [before, 1 - grown]] as const).flatMap(([q, g]) => { const w = q?.fn ? Math.min(g, clamp(alive / q.full, 0, 1)) : 0; return w > 0.001 ? [{ w: w * w * (3 - 2 * w), is: q!.fn!(t, this.seed) }] : []; });
    this.still.set(id, v); return v;
  }
  /** From now on, until its end, everything is done in this manner. */
  manner(m: Manner): this { this.manners.push(m); return this.touch(); }
  /** What is planned from `t` on begins `wait` frames later and takes `k` times as long: he holds his last picture, and then is back sooner. */
  pace(t: number, k: number, wait = 0): this {
    const on = (x: number) => t + wait + (x - t) * k;
    for (const l of [...Object.values(this.parts), this.roots, ...[this.hands, this.elbows, this.feet, this.knees].flatMap((x) => [x.L, x.R])] as { list: Go<unknown>[] }[]) l.list = l.list.map((g) => (g.t0 < t ? g : { ...g, t0: on(g.t0), t1: on(g.t1) }));
    return this.touch();
  }
  /** Less overshoot in the manner that is running, because there is no room for it. */
  calmer(k: number): this { const m = this.manners[this.manners.length - 1]; if (m) this.manners[this.manners.length - 1] = { ...m, after: m.after * k }; return this.touch(); }
  /** Forget the manners that begin at `t` or later: to try another one. */
  unmanner(t: number): this { this.manners = this.manners.filter((m) => m.t0 < t - 1e-6); return this.touch(); }
  /** A hand is somewhere else for a moment, on top of everything: [right, up, forward] of the body, `right` written for a left lead. */
  nudge(h: Half | Side, t: number, v: Vec3, inF = 3, hold = 0, out = 8): this { this.nudges.push({ side: this.side(h), t, v: [v[0] * this.m, v[1], v[2]], in: inF, hold, out }); return this.touch(); }
  aim(a: Aim): (t: number) => Vec3 {
    if (typeof a === 'function') return a;
    if (Array.isArray(a)) return () => a;
    const m = this.m;
    return (t) => { const c = this.bones(t); return inFrame(c.hips, a.chest ? c.chest : c.trunk, a.right * m, a.up * c.squash, a.forward); };
  }
  /** A hand goes somewhere and stays there. `elbow` is where it points: [outward, up, forward]. */
  hand(h: Half | Side, t0: number, t1: number, to: Aim, o: { ease?: Ease; arc?: number; elbow?: Vec3 } = {}): this {
    const s = this.side(h);
    this.hands[s].add({ t0, t1, to: this.aim(to), ease: o.ease ?? 'inOut', arc: o.arc ?? 0 });
    this.elbows[s].add({ t0, t1, to: o.elbow ?? [0.55, -0.65, -0.5], ease: 'inOut', arc: 0 });
    return this.touch();
  }
  /** A free foot: a kick, or a leg in the air. `d` is where the toes point. `knee`: [outward, up, forward]. */
  foot(h: Half | Side, t0: number, t1: number, to: FootAt | ((t: number) => FootAt), o: { ease?: Ease; arc?: number; knee?: Vec3 } = {}): this {
    const s = this.side(h);
    this.feet[s].add({ t0, t1, to, ease: o.ease ?? 'inOut', arc: o.arc ?? 0 });
    this.knees[s].add({ t0, t1, to: o.knee ?? [0.25, 0, 1], ease: 'inOut', arc: 0 });
    return this.touch();
  }
  /** A foot at a place on the body, for tucked or flying legs: outward, up and forward of the hips, tipped with the whole body. */
  legAt(h: Half | Side, out: number, up: number, forward: number, toe: Vec3 = [0, -0.4, 1]): (t: number) => FootAt {
    const k = this.side(h) === this.lead ? -this.m : this.m;
    return (t) => { const c = this.bones(t); return { p: inFrame(c.hips, c.body, out * k, up, forward), d: norm(add(mul(c.body.r, toe[0] * k), add(mul(c.body.u, toe[1]), mul(c.body.f, toe[2])))), g: 0 }; };
  }
  /** A foot flat on the ground, or with the heel up by `heel` radians. */
  stand(x: number, z: number, yaw: number, heel = 0): FootAt {
    const f = forwardOf(yaw);
    return { p: [x, this.actor.groundAt(x, z) + 0.022, z], d: [f[0] * Math.cos(heel), -Math.sin(heel), f[2] * Math.cos(heel)], g: 1 };
  }
  /** A step: the foot leaves the ground at `lift` and stands at `land`. */
  step(h: Half | Side, lift: number, land: number, at: [number, number], yaw: number, o: { heel?: number; height?: number; ease?: Ease } = {}): this {
    return this.foot(h, lift, land, this.stand(at[0], at[1], yaw, o.heel ?? 0), { arc: o.height ?? 0.05, ease: o.ease });
  }
  /** Turn a standing foot on its ball. */
  pivot(h: Half | Side, t0: number, t1: number, yaw: number, heel = 0): this {
    const p = this.footAt(h, t0).p;
    return this.foot(h, t0, t1, this.stand(p[0], p[2], yaw, heel), { ease: 'out' });
  }
  /** Move the middle of the body over the ground. Feet are planned apart: see `travel` in steps.ts. */
  go(t0: number, t1: number, to: [number, number] | ((t: number) => [number, number]), ease: Ease = 'inOut'): this {
    const at = (p: [number, number]): Vec3 => [p[0], 0, p[1]];
    this.roots.add({ t0, t1, to: typeof to === 'function' ? (t: number) => at(to(t)) : at(to), ease, arc: 0 });
    return this.touch();
  }
  /** An expression from a frame on. It is given to the actor at the end, so an interrupted plan leaves no trace. */
  face(e: string, t: number, accent = 1): this { this.faces.push({ t, e, accent }); return this; }
  /** Changes the faces that are planned between two frames: somebody calm does not show a shock. */
  recast(t0: number, t1: number, to: (e: string) => string): this { this.faces = this.faces.map((q) => (q.t >= t0 && q.t <= t1 && to(q.e) !== q.e ? { t: q.t, e: to(q.e), accent: 0 } : q)); return this; }
  /** Forget everything planned from `t` on. What runs at that moment is taken over by whatever is written next. */
  cut(t: number): this {
    for (const k of Object.values(this.parts)) k.cut(t);
    this.roots.cut(t);
    for (const s of ['L', 'R'] as const) for (const k of [this.hands, this.elbows, this.feet, this.knees]) k[s].cut(t);
    for (const k of this.along) k.cut(t);
    if (this.idles.length) this.idles = this.idles.filter((q) => q.t < t);
    this.faces = this.faces.filter((q) => q.t < t);
    this.pulses = this.pulses.filter((p) => p.t < t).map((p) => (p.t + p.in + p.hold + p.out > t && p.cut === undefined ? { ...p, cut: t } : p));
    if (this.manners.length) this.manners = this.manners.filter((m) => m.t0 < t).map((m) => (m.end > t && m.cut === undefined ? { ...m, cut: t } : m));
    if (this.nudges.length) this.nudges = this.nudges.filter((p) => p.t < t).map((p) => (p.t + p.in + p.hold + p.out > t && p.cut === undefined ? { ...p, cut: t } : p));
    return this.touch();
  }
  /** Remember the plan, to try something and take it back. */
  mark(): () => void {
    const parts = Object.values(this.parts).map((k) => [k, k.copy()] as const);
    const more = [this.roots, ...(['L', 'R'] as const).flatMap((s) => [this.hands[s], this.elbows[s], this.feet[s], this.knees[s]])].map((k) => [k as Track<unknown>, k.copy() as Go<unknown>[]] as const);
    const along = this.along.map((k) => k.mark());
    const [pulses, layers, faces, leads, down, free, stance, lost] = [[...this.pulses], [...this.layers], [...this.faces], [...this.leads], this.down, this.free, this.stance, this.lost];
    const idles = this.idles;
    const [manners, nudges] = [this.manners, this.nudges];
    return () => {
      for (const [k, l] of parts) k.list = [...l];
      for (const [k, l] of more) k.list = [...l];
      for (const back of along) back();
      this.pulses = [...pulses];
      this.layers = [...layers];
      this.faces = [...faces];
      this.leads = [...leads];
      this.idles = [...idles];
      this.manners = [...manners];
      this.nudges = [...nudges];
      Object.assign(this, { down, free, stance, lost });
      this.touch();
    };
  }

  // ---------------------------------------------------------------- reading
  value(ch: Part, t: number): number {
    const v = this.raw(ch, t);
    // However much somebody overshoots: a back bends so far and no further, unless the move itself has written it so.
    if (ch !== 'lean' || !this.manners.length || Math.abs(v) < 0.78) return v;
    const as = this.parts.lean.at(t); return v > 0 ? Math.min(v, Math.max(0.78, as)) : Math.max(v, Math.min(-0.6, as));
  }
  private raw(ch: Part, t: number): number {
    let v = this.parts[ch].at(t);
    for (const m of this.manners) { const r = m.rest[ch]; if (r !== undefined && t > m.t0 && t < m.end + 6) v = r + (v - r) * mannered(m, t); }
    for (const p of this.pulses) {
      if (p.ch !== ch || t <= p.t || t >= p.t + p.in + p.hold + p.out) continue;
      const w = ramp(t, p.t, p.t + p.in, p.ease) * (1 - ramp(t, p.t + p.in + p.hold, p.t + p.in + p.hold + p.out));
      v += p.v * w * (p.cut === undefined ? 1 : 1 - ramp(t, p.cut, p.cut + 4));
    }
    if (ch !== 'alive') for (const q of this.idleAt(t)) { const x = q.is.body?.[ch]; if (x) v += x * q.w * (mirrored[ch] ? this.mAt(t) : 1); }
    return v;
  }
  rootAt(t: number): Vec3 { return this.bones(t).root; }
  footAt(h: Half | Side, t: number): FootAt {
    const s = this.side(h, t);
    const f = this.feet[s].at(t, (v, y) => ({ ...v, p: [v.p[0], v.p[1] + y, v.p[2]] }));
    let g = f;
    for (const q of this.idleAt(t)) { const l = q.is.leg; if (l && this.side(l.which, t) === s) g = mixFeet(g, this.legAt(s, ...l.at, l.toe)(t), q.w); else if (q.is.hop) g = { ...g, p: [g.p[0], g.p[1] + q.is.hop * q.w, g.p[2]] }; }
    return g;
  }
  /** True when the foot stands still on the ground. */
  planted(h: Half | Side, t: number): boolean {
    if (this.idleAt(t).some((q) => (q.is.hop ?? 0) * q.w > 0.001 || (q.is.leg && this.side(q.is.leg.which, t) === this.side(h, t)))) return false;
    const now = this.feet[this.side(h, t)].active(t);
    if (!now.length) return true;
    // A foot that is still coming down on its own place does not stand yet.
    if (this.ways && now.some((g) => g.arc && g.t1 > t)) return false;
    const v = now.map((g) => (typeof g.to === 'function' ? null : g.to));
    return v.every((q) => q && q.g === 1 && dist(q.p, v[0]!.p) < 1e-6) && (now[0].t1 <= t || dist(this.footAt(h, t).p, v[0]!.p) < 1e-6);
  }
  /** The whole skeleton without arms and knees. */
  bones(t: number): Bones {
    const id = Math.round(t * 100);
    let c = this.cache.get(id);
    if (!c) this.cache.set(id, (c = this.solve(t)));
    return c;
  }
  private solve(t: number): Bones {
    const b = this.build;
    const v = (k: Part) => this.value(k, t);
    // His own life takes the place of the small bounce that everybody has.
    const life = this.idleAt(t);
    const alive = v('alive') * (1 - Math.min(1, life.reduce((n, q) => n + q.w, 0)));
    const beat = t * 0.36 + this.seed * 2.1;
    const yaw = v('yaw');
    const g = this.roots.at(t);
    const root: Vec3 = [g[0], this.actor.groundAt(g[0], g[2]), g[2]];
    const body = spun(tilted(flipped(flatFrame(yaw), v('flip')), v('tilt')), v('spin'));
    const pelvis = spun(body, v('hip'));
    const lean = v('lean') + alive * 0.012 * Math.sin(beat * 0.5);
    const sway = v('sway') + alive * 0.02 * Math.sin(beat * 0.5 + 1);
    const trunk = tilted(flipped(body, lean), sway);
    const chest = spun(trunk, v('hip') + v('twist') + alive * 0.03 * Math.sin(beat * 0.5));
    let hips = add(root, [0, v('h') + alive * 0.012 * (Math.sin(beat) - 1), 0]);
    // Bending forward pushes the hips back, so that the weight stays over the feet.
    hips = add(hips, add(mul(body.f, v('shiftF') - 0.17 * clamp(lean, -0.5, 1.2) * (1 - 0.3 * Math.abs(lean))), mul(body.r, v('shiftR') - 0.12 * sway)));
    const squash = v('squash') + 0.004 * Math.sin(t * 0.075 + this.seed * 1.7) * (this.stillFrom === Infinity ? 1 : 1 - ramp(t, this.stillFrom - 24, this.stillFrom));
    // A leg that stands cannot be longer than it is: the hips come down instead.
    let drop = 0;
    const feet = {} as Record<Side, FootAt>;
    // Free feet are measured from the hips, so these are known before the feet are asked.
    const c: Bones = { root, yaw, body, pelvis, trunk, chest, hips, top: hips, neck: trunk.u, headBase: hips, feet, squash, lean, sway, flip: v('flip') };
    this.cache.set(Math.round(t * 100), c);
    for (const s of ['L', 'R'] as const) {
      let f = this.footAt(s, t);
      for (const q of f.g >= 1 ? life : NONE) { const own = q.is.feet?.[s === this.leadAt(t) ? 'front' : 'back']; if (own) { const heel = Math.asin(clamp(-f.d[1], -1, 1)) + own[1] * q.w; const flat = norm([f.d[0], 0, f.d[2]]); f = { ...f, p: [f.p[0], f.p[1] + own[0] * q.w, f.p[2]], d: [flat[0] * Math.cos(heel), -Math.sin(heel), flat[2] * Math.cos(heel)] }; } }
      feet[s] = f;
      if (f.g <= 0) continue;
      const joint = add(hips, mul(pelvis.r, (s === 'R' ? 1 : -1) * b.waist * 0.45));
      let ankle = sub(f.p, mul(f.d, b.foot));
      // A leg that is left behind rolls over its toes first.
      const long = b.leg * 1.985;
      if (dist(joint, ankle) > long) {
        const up = mul(norm(sub(joint, f.p)), -1);
        let k = 1;
        for (let w = 0.125; w < 1; w += 0.125) if (dist(joint, sub(f.p, mul(swing(f.d, up, w), b.foot))) <= long) { k = w; break; }
        feet[s] = { ...f, d: swing(f.d, up, k * clamp(f.g, 0, 1)) };
        ankle = sub(f.p, mul(feet[s].d, b.foot));
      }
      const across = flatDist(joint, ankle);
      const most = ankle[1] + Math.sqrt(Math.max(0.03, (b.leg * 1.985) ** 2 - across ** 2));
      drop = Math.max(drop, (joint[1] - most) * f.g);
    }
    // Not lower than a deep lunge: past that the foot is dragged along.
    hips = [hips[0], Math.max(hips[1] - Math.min(drop, 0.15), root[1] + 0.1), hips[2]];
    c.hips = hips;
    c.top = add(hips, mul(trunk.u, b.torso * squash));
    const neckFrame = tilted(flipped(body, lean * 0.6 + v('neckF')), sway * 0.6 + v('neckR'));
    c.neck = neckFrame.u;
    c.headBase = add(c.top, mul(c.neck, b.head * 0.84));
    // A big head lies on the ground, not in it.
    c.headBase[1] = Math.max(c.headBase[1], root[1] + b.head * (b.headTall ?? 1) * 0.97);
    return c;
  }
  headAt(t: number): Vec3 { return this.bones(t).headBase; }
  /** Middle of the front of the body between hips (0) and neck (1). */
  bodyAt(t: number, up = 0.45): Vec3 { const c = this.bones(t); return add(c.hips, mul(c.trunk.u, this.build.torso * up)); }
  shoulder(t: number, h: Half | Side): Vec3 {
    const c = this.bones(t);
    return add(add(c.hips, mul(c.trunk.u, this.build.shoulder * c.squash)), mul(c.chest.r, (this.side(h, t) === 'R' ? 1 : -1) * this.build.chest * 0.92));
  }
  handAt(t: number, h: Half | Side): Vec3 {
    const s = this.side(h, t);
    let p = this.hands[s].at(t, (v, y) => add(v, mul(this.bones(t).body.u, y)));
    for (const m of this.manners) if (m.hand?.side === s && t > m.t0 && t < m.hit) { const r = m.hand.rest(t); const v = sub(p, r); const more = m.wind > 1 ? Math.min(m.wind - 1, 0.1 / Math.max(0.05, len(v))) : m.wind - 1; p = add(r, mul(v, 1 + more * winding(m, t) * uncut(m, t))); }
    for (const n of this.nudges) {
      if (n.side !== s || t <= n.t || t >= n.t + n.in + n.hold + n.out) continue;
      const w = ramp(t, n.t, n.t + n.in) * (1 - ramp(t, n.t + n.in + n.hold, n.t + n.in + n.hold + n.out)) * uncut(n, t);
      const c = this.bones(t).body;
      p = add(p, add(mul(c.r, n.v[0] * w), add(mul(c.u, n.v[1] * w), mul(c.f, n.v[2] * w))));
    }
    const life = this.idleAt(t); const alive = this.value('alive', t) * (1 - Math.min(1, life.reduce((n, q) => n + q.w, 0)));
    for (const q of life) { const x = q.is[s === this.leadAt(t) ? 'front' : 'back']; if (x) { const c = this.bones(t).trunk; p = add(p, add(mul(c.r, x[0] * q.w * this.mAt(t)), add(mul(c.u, x[1] * q.w), mul(c.f, x[2] * q.w)))); } }
    if (alive > 0) {
      const k = t * 0.36 + this.seed * 2.1 + (s === 'L' ? 0 : 2.2);
      return add(p, add([0, alive * 0.012 * Math.sin(k), 0], mul(this.bones(t).body.f, alive * 0.012 * Math.cos(k))));
    }
    return p;
  }
  /** How far this hand can go from its shoulder. */
  get reach(): number { return this.build.arm * 2 * 1.06; }

  /** How far a point (with a radius) has to move to be outside of everybody else. */
  private outside(p: Vec3, r: number, t: number): Vec3 {
    let q = p;
    for (const o of this.others) {
      const c = o.bones(t);
      if (Math.abs(c.root[0] - p[0]) + Math.abs(c.root[2] - p[2]) > 2.4) continue;
      const k = Math.min(this.value('solid', t), o.value('solid', t));
      if (k <= 0) continue;
      q = pushedOut(q, r, c, o.build, k);
    }
    return q;
  }
  /** The finished body, written into the pose of the actor. */
  pose(p: Pose, t: number, w: number): void {
    const c = this.bones(t);
    const b = this.build;
    const low = (v: Vec3, r: number): Vec3 => { const y = this.actor.groundAt(v[0], v[2]) + r; return v[1] < y ? [v[0], y, v[2]] : v; };
    const arm = (s: Side): LimbPose => {
      const a = this.shoulder(t, s);
      const e = this.elbows[s].at(t);
      const k = s === 'R' ? 1 : -1;
      const pole = add(mul(c.trunk.r, e[0] * k), add(mul(c.trunk.u, e[1]), mul(c.trunk.f, e[2])));
      let hand = this.handAt(t, s);
      let ik = twoBone(a, low(hand, 0.036), b.arm, b.arm, pole, 1.15);
      if (this.others.length) for (let i = 0; i < 6; i++) {
        // The fist, and then the middle of the forearm, stay out of everybody.
        const e2 = this.outside(ik.end, 0.012, t);
        const m = lerp3(ik.mid, ik.end, 0.5);
        const m2 = this.outside(m, 0.008, t);
        const by = add(sub(e2, ik.end), mul(sub(m2, m), 1.2));
        if (len(by) < 0.004) break;
        hand = add(ik.end, by);
        ik = twoBone(a, low(hand, 0.036), b.arm, b.arm, pole, 1.15);
      }
      return { a, mid: low(ik.mid, 0.025), end: ik.end };
    };
    const leg = (s: Side): { limb: LimbPose; foot: FootPose } => {
      const f = c.feet[s];
      const k = s === 'R' ? 1 : -1;
      const a = add(c.hips, mul(c.pelvis.r, k * b.waist * 0.45));
      let ankle = low(sub(f.p, mul(f.d, b.foot)), 0.022);
      let e = this.knees[s].at(t); for (const q of this.idleAt(t)) if (q.is.leg && this.side(q.is.leg.which, t) === s) e = lerp3(e, q.is.leg.knee, q.w);
      const pole = add(mul(c.pelvis.r, e[0] * k), add(mul(c.pelvis.u, e[1]), mul(c.pelvis.f, e[2])));
      let ik = twoBone(a, ankle, b.leg, b.leg, pole, 1.1);
      if (this.others.length && f.g < 0.5) for (let i = 0; i < 5; i++) {
        const m = lerp3(ik.mid, ik.end, 0.55);
        const mid = add(ik.end, mul(f.d, b.foot * 0.5));
        const by = add(sub(this.outside(mid, 0.004, t), mid), sub(this.outside(m, 0.004, t), m));
        if (len(by) < 0.004) break;
        ik = twoBone(a, low(add(ik.end, by), 0.022), b.leg, b.leg, pole, 1.1);
      }
      // Pulled off its place by a blow: it is dragged, it does not stand.
      ankle = ik.end;
      const toe = low(add(ankle, mul(f.d, b.foot)), 0.022);
      const drags = f.g >= 1 && dist(toe, f.p) > 0.001;
      return { limb: { a, mid: low(ik.mid, 0.03), end: ankle }, foot: { ankle, toe, planted: !drags && f.p[1] - this.footAt(s, t).p[1] < 0.004 && this.planted(s, t), floor: this.actor.groundAt(ankle[0], ankle[2]) } };
    };
    const [L, R] = [leg('L'), leg('R')];
    const mixLimb = (q: LimbPose, n: LimbPose): LimbPose => (w >= 1 ? n : { a: lerp3(q.a, n.a, w), mid: lerp3(q.mid, n.mid, w), end: lerp3(q.end, n.end, w) });
    p.armL = mixLimb(p.armL, arm('L'));
    p.armR = mixLimb(p.armR, arm('R'));
    p.legL = mixLimb(p.legL, L.limb);
    p.legR = mixLimb(p.legR, R.limb);
    if (w >= 1) [p.footL, p.footR] = [L.foot, R.foot];
    else for (const [q, n] of [[p.footL, L.foot], [p.footR, R.foot]] as const) { q.ankle = lerp3(q.ankle, n.ankle, w); q.toe = lerp3(q.toe, n.toe, w); q.planted = q.planted && n.planted; }
    // The head: toward the other one as far as a neck allows, and then whatever the blow does to it.
    const look = clamp(this.value('look', t), 0, 1);
    const front = norm(add(mul(c.chest.f, 0.55), mul(c.body.f, 0.45)));
    let face = front;
    if (look > 0 && this.foe) face = norm(lerp3(front, within(front, norm(sub(this.foe.headAt(t), c.headBase)), 1.1), look));
    const h = turned(squared(face, c.neck), this.value('headYaw', t), this.value('headPitch', t), this.value('headRoll', t));
    const a = headAngles(h);
    if (w >= 1) { p.headCenter = c.headBase; p.headYaw = a.yaw; p.headPitch = a.pitch; p.headRoll = a.roll; }
    else { p.headCenter = lerp3(p.headCenter, c.headBase, w); p.headYaw += wrapPi(a.yaw - p.headYaw) * w; p.headPitch = lerp(p.headPitch, a.pitch, w); p.headRoll += wrapPi(a.roll - p.headRoll) * w; }
    const l = this.layers.find((q) => t >= q.t0 && t < q.t1);
    if (l) p.nearer = l.v;
    if (c.neck[1] < 0.8) p.tipped = true;
    if (c.trunk.u[1] < 0.6) p.tumbling = true;
    if (w >= 1) for (const fn of this.after) fn(p, t);
  }
  private seen = new Map<number, { v: number; p: Pose }>();
  /** The body alone on a frame, with everything that holds something, before the actor has it. For planning, and for weapons. */
  look(t: number): Pose {
    const id = Math.round(t * 1000);
    const had = this.seen.get(id);
    if (had && had.v === version) return had.p;
    const z: Vec3 = [0, 0, 0];
    const limb = (): LimbPose => ({ a: z, mid: z, end: z });
    const foot = (): FootPose => ({ ankle: z, toe: z, planted: false });
    const p = { frame: t, build: this.build, headPop: 0, hairLag: 0, headYaw: 0, headPitch: 0, headRoll: 0, headCenter: z, armL: limb(), armR: limb(), legL: limb(), legR: limb(), footL: foot(), footR: foot() } as unknown as Pose;
    const c = this.core(t);
    Object.assign(p, { root: c.root, yaw: c.yaw, hips: c.hips, torsoTop: c.torsoTop, torsoYaw: c.torsoYaw, squash: c.squash });
    this.pose(p, t, 1);
    if (this.seen.size > 6000) this.seen.clear();
    this.seen.set(id, { v: version, p });
    return p;
  }
  /** The body as it is seen on a frame: from the fight while it lasts, and otherwise from the actor. Like all of a fight in the metres of what carries them. */
  body(t: number): Pose { return !this.held || (t >= this.held.from && t <= this.held.until) ? this.look(t) : poseAboard(this.actor, t); }
  /** A point of the fight in the world. */
  world(p: Vec3, t: number): Vec3 { return this.actor.world(p, t); }
  /** What the actor asks for in the middle of its own work: where the body is. */
  core(t: number): Partial<Core> {
    const c = this.bones(t);
    return { root: c.root, yaw: c.yaw, hips: c.hips, torsoTop: c.top, torsoYaw: chestYaw(c.trunk.u, c.chest.f), squash: c.squash, lean: clamp(c.lean, -0.4, 0.4), sway: 0, axis: c.trunk.u, front: c.chest.f, side: c.chest.r, headBase: c.headBase, relL: 0, relR: 0 };
  }
  /** Take part from `from` until `until`; then the actor goes on from where this one stands. */
  hold(until: number, o: { in?: number; out?: number } = {}): this {
    for (const q of this.faces) this.actor.face(q.e, q.t, q.accent);
    if (this.foe) this.actor.lookAt(this.foe.actor, this.start - 4);
    this.held = { from: this.start + (o.in === 0 ? 0 : o.in ?? 7), until };
    for (const k of this.along) k.done?.(until);
    const c = this.bones(until);
    // The ball of the foot stays, the heel comes down.
    const foot = (s: Side) => { const f = this.footAt(s, until); const y = yawOf(f.d); return { heel: [f.p[0] - Math.sin(y) * this.build.foot, 0, f.p[2] - Math.cos(y) * this.build.foot] as Vec3, yaw: y }; };
    // Without a blend it begins one frame earlier: who comes from the sky is never seen standing there before.
    this.actor.perform({ from: this.start - (o.in === 0 ? 1 : 0), in: o.in === 0 ? 0.01 : o.in ?? 7, until, out: o.out ?? 14, core: (t) => this.core(t), pose: (p, t, w) => this.pose(p, t, w), end: { at: [c.root[0], c.root[2]], yaw: c.yaw, L: foot('L'), R: foot('R') } });
    return this;
  }
}
/** Direction from one to the other over the ground. */
export const toward = (a: Fighter, b: Fighter, t: number): Vec3 => { const d = sub(b.rootAt(t), a.rootAt(t)); const l = Math.hypot(d[0], d[2]); return l < 1e-4 ? forwardOf(a.value('yaw', t)) : [d[0] / l, 0, d[2] / l]; };
export { stanceOf, type Stance, cross, dot, len, rightOf };
