/**
 * Things that animals pull: a cart with two wheels, and a plough. They follow the animal like real ones, by the point where they are hitched,
 * and the wheels turn by the distance they roll. The path is worked out once, from the first frame, and kept.
 */
import type { Actor, Carrier, Core, FootPose, Side } from '../actor.ts';
import { add, clamp, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, sub, wrapPi, type Vec3 } from '../math.ts';
import type { Creature } from './creature.ts';
import { drawPoint } from './gear.ts';
import type { Ride } from './ride.ts';

export interface CartOptions {
  /** Radius of the wheels, distance between them, length of the shafts from the axle to the animal, and size of the box, in metres. */
  wheel?: number; wide?: number; shaft?: number; long?: number;
  ground?: (x: number, z: number) => number;
  color?: string; accent?: string;
  /** Hitched to this many animals side by side. They are given as a list. */
}
export interface TrailPoint { x: number; z: number; yaw: number; /** Metres rolled since the start. */ gone: number }

/** Anything pulled along behind: keeps its distance from the hitch and turns after it. */
export class Trailer {
  readonly team: Creature[];
  /** From the hitch to the axle or the share. */
  readonly long: number;
  protected ground: (x: number, z: number) => number;
  private trail: TrailPoint[] = [];
  private version = '';
  constructor(team: Creature | Creature[], long: number, ground?: (x: number, z: number) => number) {
    this.team = Array.isArray(team) ? team : [team];
    this.long = long;
    this.ground = ground ?? ((x, z) => this.team[0].floor(x, z));
  }
  /** The middle between all points where it is fastened, without the shaking of the steps. */
  private hitch(f: number): { x: number; z: number; yaw: number } {
    let [x, z, s, c] = [0, 0, 0, 0];
    for (const a of this.team) {
      const p = a.rootAt(f);
      const yaw = a.yawAt(f);
      const back = a.look.build.length * a.size * 0.7;
      x += (p[0] - Math.sin(yaw) * back) / this.team.length;
      z += (p[2] - Math.cos(yaw) * back) / this.team.length;
      s += Math.sin(yaw);
      c += Math.cos(yaw);
    }
    return { x, z, yaw: Math.atan2(s, c) };
  }
  /** Where its axle is on a frame. Any frame gives the same answer in any order. */
  at(f: number): TrailPoint {
    const now = this.team.map((a) => a.version).join();
    if (now !== this.version) {
      this.version = now;
      const h = this.hitch(0);
      this.trail = [{ x: h.x - Math.sin(h.yaw) * this.long, z: h.z - Math.cos(h.yaw) * this.long, yaw: h.yaw, gone: 0 }];
    }
    const step = 0.5;
    const n = Math.max(0, Math.ceil(f / step)) + 1;
    while (this.trail.length <= n) {
      const p = this.trail[this.trail.length - 1];
      const h = this.hitch(this.trail.length * step);
      const yaw = p.yaw + wrapPi(Math.atan2(h.x - p.x, h.z - p.z) - p.yaw);
      const [x, z] = [h.x - Math.sin(yaw) * this.long, h.z - Math.cos(yaw) * this.long];
      this.trail.push({ x, z, yaw, gone: p.gone + (x - p.x) * Math.sin(yaw) + (z - p.z) * Math.cos(yaw) });
    }
    const x = clamp(f / step, 0, n - 1);
    const i = Math.floor(x);
    const [a, b] = [this.trail[i], this.trail[i + 1]];
    const k = x - i;
    return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), yaw: lerp(a.yaw, b.yaw, k), gone: lerp(a.gone, b.gone, k) };
  }
  /** The points on the animals, left and right, for shafts, chains and ropes. */
  ties(f: number): { L: Vec3; R: Vec3 }[] {
    return this.team.map((a) => { const p = a.pose(f); return { L: drawPoint(p, 1), R: drawPoint(p, -1) }; });
  }
}

export interface WheelPoint { side: Side; /** The middle of the wheel, and where it touches the ground. */ hub: Vec3; at: Vec3; radius: number; /** How far it has turned, in radians. */ turn: number; /** Half width of the rim, and the load on it in kilograms. */ wide: number; load: number }
export class Cart extends Trailer {
  readonly o: Required<Omit<CartOptions, 'ground'>>;
  /** Slope of the shafts when everything stands still. */
  private readonly rise: number;
  private people: { who: Actor; from: number; until: number }[] = [];
  constructor(team: Creature | Creature[], o: CartOptions = {}) {
    const first = Array.isArray(team) ? team[0] : team;
    const shaft = o.shaft ?? 0.75 * first.look.build.length * first.size + 0.45;
    super(team, shaft, o.ground);
    const p = drawPoint(first.pose(0), 1);
    this.rise = (p[1] - (o.wheel ?? 0.36)) / shaft;
    this.o = { wheel: 0.36, wide: 0.92, long: 1.05, color: '#b07a45', accent: '#c8473a', ...o, shaft };
  }
  /** The two wheels on a frame: for drawing, and for ground that gives way. */
  wheels(f: number): WheelPoint[] {
    const p = this.at(f);
    const r = rightOf(p.yaw);
    return (['L', 'R'] as const).map((side) => {
      const k = side === 'R' ? 1 : -1;
      const [x, z] = [p.x + r[0] * k * this.o.wide * 0.5, p.z + r[2] * k * this.o.wide * 0.5];
      const y = this.ground(x, z);
      const riders = this.people.filter((q) => f >= q.from && f <= q.until).length;
      return { side, hub: [x, y + this.o.wheel, z], at: [x, y, z], radius: this.o.wheel, turn: p.gone / this.o.wheel, wide: 0.03, load: 45 + riders * 32 };
    });
  }
  /** Path of both wheels between two frames, one point per `every` frames. */
  tracks(from: number, until: number, every = 1): { L: Vec3[]; R: Vec3[] } {
    const out: { L: Vec3[]; R: Vec3[] } = { L: [], R: [] };
    for (let f = from; f <= until; f += every) for (const w of this.wheels(f)) out[w.side].push(w.at);
    return out;
  }
  /** The body: middle of the axle, its directions, and the end of the shafts at the animal. */
  body(f: number): { at: Vec3; x: Vec3; y: Vec3; z: Vec3; ties: { L: Vec3; R: Vec3 }[] } {
    const [l, r] = this.wheels(f);
    const at = lerp3(l.hub, r.hub, 0.5);
    const ties = this.ties(f);
    const all = ties.flatMap((t) => [t.L, t.R]);
    const mid = mul(all.reduce((s, p) => add(s, p), [0, 0, 0] as Vec3), 1 / all.length);
    // The box stays level and only nods with the animal; the shafts rise to it.
    const pull = sub(mid, at);
    const flat = Math.hypot(pull[0], pull[2]);
    const z = norm([pull[0], flat * (0.02 + 0.12 * (pull[1] / flat - this.rise)), pull[2]]);
    const across = norm(sub(l.hub, r.hub));
    const y = norm([z[1] * across[2] - z[2] * across[1], z[2] * across[0] - z[0] * across[2], z[0] * across[1] - z[1] * across[0]]);
    return { at, x: across, y, z, ties };
  }
  /** Where somebody sits: 0 in front with the reins, 1 behind. */
  seat(f: number, n = 0): Vec3 {
    const b = this.body(f);
    return add(b.at, add(mul(b.y, 0.36), add(mul(b.z, n ? -0.28 : 0.3), mul(b.x, n > 1 ? -0.22 : n ? 0.22 : 0))));
  }
  /** Take somebody along: `hero.ride(cart, 0, 200)`. They sit from the first frame of the ride. */
  carry(who: Actor, from: number, until: number, o: { seat?: number } = {}): Ride {
    const n = o.seat ?? 0;
    const start = from <= 0 ? -1e6 : from;
    const end = Number.isFinite(until) ? until + 20 : until;
    const yawOf = (t: number) => { const { z } = this.body(t); return Math.atan2(z[0], z[2]) + (n ? Math.PI : 0); };
    const beside = (t: number): [number, number] => { const b = this.body(t); const s = this.seat(t, n); return [s[0] - b.x[0] * 0.85, s[2] - b.x[2] * 0.85]; };
    const correct = Number.isFinite(until) ? who.placeFrom(until, beside(end), yawOf(end)) : null;
    let version = '';
    const on = (t: number) => (Number.isFinite(until) ? 1 - ramp(t, until, end) : 1);
    const sit = (t: number): Core => {
      const s = this.seat(t, n);
      const yaw = yawOf(t);
      const b = who.build;
      const breathe = who.channel('squash', t);
      const hips = add(s, [0, 0.036, 0]);
      const lean = 0.06 + who.channel('lean', t);
      const sway = who.channel('sway', t);
      const f = forwardOf(yaw);
      const r = rightOf(yaw);
      const axis: Vec3 = add(add(mul(f, Math.sin(lean)), mul(r, Math.sin(sway))), [0, Math.cos(lean) * Math.cos(sway), 0]);
      const top = add(hips, mul(axis, b.torso * breathe));
      const torsoYaw = yaw + who.channel('twist', t);
      return { root: [hips[0], this.ground(hips[0], hips[2]), hips[2]], yaw, front: forwardOf(torsoYaw), side: rightOf(torsoYaw), rest: null, hips, torsoTop: top, torsoYaw, squash: breathe, lean: 0, sway, axis, air: 0, relL: 0, relR: 0, headBase: add(top, [axis[0] * b.head * 0.5, b.head * 0.84, axis[2] * b.head * 0.5]) };
    };
    const foot = (t: number, s: Side): FootPose => {
      const c = sit(t);
      const f = forwardOf(c.yaw);
      // Behind, the legs hang over the edge; in front they rest on the board.
      const ankle = add(add(c.hips, add(mul(f, who.build.leg * (n ? 1.12 : 1.2)), mul(rightOf(c.yaw), s === 'R' ? 0.1 : -0.1))), [0, -who.build.leg * (n ? 1 : 0.92), 0]);
      return { ankle, toe: add(ankle, mul(norm(add(f, [0, n ? -0.35 : 0.1, 0])), who.build.foot)), planted: false, floor: this.ground(ankle[0], ankle[2]) };
    };
    const c: Carrier = {
      from: start, until: end, wide: 0.12,
      settle: () => {
        const now = this.team.map((a) => a.version).join();
        if (!correct || now === version) return;
        version = now;
        correct(beside(end), yawOf(end));
      },
      body: (t, own) => {
        const w = on(t);
        const S = sit(t);
        if (w >= 1) return S;
        const mixed = (a: Vec3, b: Vec3, lift = 0): Vec3 => { const p = lerp3(a, b, w); p[1] += lift * Math.sin(Math.PI * w); return p; };
        return { ...S, root: mixed(own.root, S.root), hips: mixed(own.hips, S.hips, 0.22), torsoTop: mixed(own.torsoTop, S.torsoTop, 0.22), headBase: mixed(own.headBase, S.headBase, 0.22), yaw: own.yaw, torsoYaw: own.torsoYaw, front: own.front, side: own.side };
      },
      foot: (t, s, own) => { const w = on(t); const S = foot(t, s); return w >= 1 ? S : { ...own, ankle: add(lerp3(own.ankle, S.ankle, w), [0, 0.2 * Math.sin(Math.PI * w), 0]), toe: add(lerp3(own.toe, S.toe, w), [0, 0.2 * Math.sin(Math.PI * w), 0]), planted: w <= 0 }; },
      knee: (t) => add(forwardOf(yawOf(t)), [0, 0.9, 0]),
      hand: (t, s, own) => {
        const w = on(t);
        const S = sit(t);
        const k = s === 'R' ? 1 : -1;
        const lap = add(S.hips, add(mul(forwardOf(S.yaw), n ? 0.2 : 0.34), add(mul(rightOf(S.yaw), k * (n ? 0.2 : 0.07)), [0, n ? 0.05 : 0.2, 0])));
        return lerp3(own, lap, w);
      },
    };
    who.carriedBy(c);
    this.people.push({ who, from: start, until });
    return { seated: Math.max(0, from), off: until, end };
  }
  /** Hands of the driver, for the reins. */
  driver(f: number): { L: Vec3; R: Vec3 } | null {
    const p = this.people[0];
    if (!p || f < p.from || f > p.until) return null;
    const q = p.who.pose(f);
    return { L: q.armL.end, R: q.armR.end };
  }
}

export interface SharePoint { frame: number; /** Point of the share. */ at: Vec3; /** The way it goes. */ dir: Vec3; /** How deep it is in the ground, in metres: 0 when it stands or is lifted. */ depth: number; /** Half width of the furrow. */ wide: number }
/** A plough behind one or two animals. The handles are for the person who walks behind it. */
export class Plough extends Trailer {
  readonly depth: number;
  private lifted: [number, number][] = [];
  constructor(team: Creature | Creature[], o: { long?: number; depth?: number; ground?: (x: number, z: number) => number } = {}) {
    const first = Array.isArray(team) ? team[0] : team;
    super(team, o.long ?? 1.05 * first.size + 0.35, o.ground);
    this.depth = o.depth ?? 0.09;
  }
  /** Lift it out of the ground between two frames, for turning at the end of a field. */
  lift(from: number, until: number): this {
    this.lifted.push([from, until]);
    return this;
  }
  private down(f: number): number {
    let w = ramp(this.at(f).gone, 0.02, 0.35);
    for (const [a, b] of this.lifted) w *= 1 - ramp(f, a - 6, a) * (1 - ramp(f, b, b + 6));
    return w;
  }
  /** The share on a frame: what cuts the ground. */
  share(f: number): SharePoint {
    const p = this.at(f);
    const w = this.down(f);
    const y = this.ground(p.x, p.z);
    return { frame: f, at: [p.x, y + lerp(0.1, -this.depth, w), p.z], dir: forwardOf(p.yaw), depth: this.depth * w, wide: 0.07 };
  }
  /** Its path between two frames. */
  furrow(from: number, until: number, every = 1): SharePoint[] {
    const out: SharePoint[] = [];
    for (let f = from; f <= until; f += every) out.push(this.share(f));
    return out;
  }
  /** Where the hands hold it. */
  handle(f: number, side: Side): Vec3 {
    const s = this.share(f);
    const r = rightOf(this.at(f).yaw);
    return add(add(s.at, add(mul(s.dir, -0.52), [0, 0.74 + this.depth, 0])), mul(r, side === 'R' ? 0.16 : -0.16));
  }
  /** Let somebody walk behind and hold it. Give the animals their way first. */
  heldBy(who: Actor, t: number, until: number): number {
    for (const s of ['L', 'R'] as const) who.hand(s, t, (f) => this.handle(f, s), { frames: 10, until });
    who.pulse('lean', t, 0.2, 10, until - t - 10, 12);
    let f = t;
    while (f < until - 6) {
      const g = Math.min(until, f + 26);
      const p = this.at(g);
      const d = forwardOf(p.yaw);
      const goal: [number, number] = [p.x - d[0] * 0.82, p.z - d[2] * 0.82];
      const now = who.rootAt(f);
      const long = Math.hypot(goal[0] - now[0], goal[1] - now[2]);
      if (long < 0.15) { f = g; continue; }
      const strides = Math.max(1, Math.round(long / 0.62));
      f = who.walkTo(goal, f, { frames: (g - f) / (strides + 1), armSwing: 0 });
    }
    return f;
  }
}
/** `const c = cart(horse); hero.ride(c, 0, 200);` */
export const cart = (team: Creature | Creature[], o?: CartOptions): Cart => new Cart(team, o);
export const plough = (team: Creature | Creature[], o?: ConstructorParameters<typeof Plough>[1]): Plough => new Plough(team, o);
