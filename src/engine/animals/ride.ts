/**
 * Riding: a person on an animal. The seat, the thighs, the feet and the hands follow the skin of the animal on every frame, and the
 * body moves with the gait: rising in the trot, rocking in the canter, low and forward over the neck in the gallop.
 */
import type { Actor, Carrier, Core, FootPose, Side } from '../actor.ts';
import { add, clamp, dist, dot, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, sub, wrapPi, type Vec3 } from '../math.ts';
import type { Creature } from './creature.ts';
import { sitOn, type Saddle } from '../held/saddle.ts';
import { stirrupAt, trunkAt } from './gear.ts';
import { onBone, skinAt, type AnimalPose } from './pose.ts';

export interface RideOptions {
  /** The side to get on and off: the animal's left, as usual, or its right. */
  side?: Side;
  /** How they get on: by the stirrup, with a running jump, or `none` to be there at once. At frame 0 they already sit. */
  mount?: 'step' | 'jump' | 'none';
  /** How they get off at the end: the same way back, a jump down, a fall, or `none` to stay seated until then and vanish from the animal. */
  dismount?: 'step' | 'jump' | 'fall' | 'none';
  /** What the hands do when nothing else is asked of them. */
  hands?: 'reins' | 'mane' | 'waist' | 'free';
  /** 0 is the first rider, 1 sits behind. */
  seat?: number;
  /** Rising in the trot and standing in the stirrups in the gallop. Off: the seat never leaves the animal. */
  rise?: boolean;
}
export interface Ride {
  /** Frame when they sit. */ seated: number;
  /** Frame when they begin to get off. */ off: number;
  /** Frame when they stand on the ground again. */ end: number;
}

/** How the rider's body answers a gait: how far the seat rises, how far the body leans, in metres and radians. */
export function riderAt(animal: Creature, t: number, rise = true): { up: number; lean: number; rock: number; gait: string } {
  const { g, k, phase } = animal.stride(t);
  const twoBeats = g.bob[0] === 2 && g.down < 0.5 && g.lands[0] !== g.lands[2];
  const run = clamp((animal.speedAt(t) / Math.max(1e-6, animal.look.size) - 0.17) / 0.07, 0, 1) * k * (g.down < 0.3 ? 1 : 0);
  // One beat up, one beat down.
  const post = twoBeats && rise && g.lands[0] === g.lands[3] ? k * (0.5 - 0.5 * Math.cos(2 * Math.PI * (phase - 0.08))) : 0;
  return {
    up: 0.085 * post + (rise ? 0.075 * run : 0),
    lean: 0.1 * post + 0.86 * run * (rise ? 1 : 0.4) + 0.05 * k,
    rock: g.rock[0] === 1 ? -0.55 * g.rock[1] * Math.cos(2 * Math.PI * (phase - g.rock[2])) * k * (1 - run * 0.7) : 0.02 * Math.sin(4 * Math.PI * phase) * k,
    gait: run > 0.5 ? 'light' : post > 0 ? 'rising' : 'sitting',
  };
}

export class Riding implements Carrier {
  from: number; until: number; wide = 0.3;
  private animal: Creature;
  private who: Actor;
  private o: Required<Pick<RideOptions, 'side' | 'mount' | 'dismount' | 'seat' | 'rise'>> & RideOptions;
  /** Frames: starts to get on, sits, starts to get off, stands. */
  readonly t: { on: number; seated: number; off: number; end: number };
  private version = -1;
  private correct: ((at: [number, number], yaw: number) => void) | null = null;

  constructor(animal: Creature, who: Actor, t: Riding['t'], o: Riding['o']) {
    this.animal = animal;
    this.who = who;
    this.o = o;
    this.t = t;
    this.from = t.on;
    this.until = t.end;
    if (Number.isFinite(t.end)) {
      const { at, yaw } = this.landing();
      this.correct = who.placeFrom(t.off, at, yaw);
      this.version = animal.version;
    }
  }
  /** The animal was given more moves after this ride was planned: set the rider down where it really is. */
  settle(): void {
    if (!this.correct || this.version === this.animal.version) return;
    this.version = this.animal.version;
    const { at, yaw } = this.landing();
    this.correct(at, yaw);
  }
  /** Where they stand after getting off. */
  private landing(): { at: [number, number]; yaw: number } {
    const p = this.animal.pose(this.t.end);
    const spot = standBeside(this.animal, this.t.end, this.o.side, this.o.dismount === 'fall' ? 0.95 : 0.34);
    return { at: spot, yaw: p.yaw + (this.o.dismount === 'fall' ? (this.o.side === 'L' ? -0.5 : 0.5) * Math.PI : 0) };
  }

  /** Share of being on the animal: 0 on the ground, 1 in the seat. */
  private on(t: number): { u: number; way: 'step' | 'jump' | 'fall' } {
    const { on, seated, off, end } = this.t;
    if (t < seated) return { u: (t - on) / Math.max(1e-6, seated - on), way: this.o.mount === 'jump' ? 'jump' : 'step' };
    if (t > off && end > off) return { u: 1 - (t - off) / (end - off), way: this.o.dismount === 'none' ? 'step' : this.o.dismount };
    return { u: 1, way: 'step' };
  }

  /** The seated body, before anything else. */
  private seated(t: number): Core {
    const w = this.who;
    const b = w.build;
    const s = this.animal.seat(t, this.o.seat);
    const r = riderAt(this.animal, t, this.o.rise);
    const yaw = Math.atan2(s.dir[0], s.dir[2]);
    const fwd = forwardOf(yaw);
    const side = rightOf(yaw);
    const breathe = w.channel('squash', t);
    // The hip joints are a hand above the leather; the seat of the trousers touches it.
    const gap = 0.034 * breathe;
    let hips = add(add(s.at, mul(s.up, gap)), add([0, r.up + w.channel('lift', t), 0], mul(fwd, r.up * 0.45)));
    const slope = Math.asin(clamp(s.dir[1], -1, 1));
    // The back stays upright while the animal goes up and down below it; when it rears, the rider leans to the neck.
    // Never so far that the face is in the mane.
    // Who sits behind somebody stays upright, or the face would be in the back before it.
    const behind = this.o.seat > 0 && this.animal.riders.some((q) => q.seat === this.o.seat - 1 && t >= q.from && t <= q.until);
    const lean = Math.min((behind ? r.lean * 0.42 + r.rock * 0.5 - 0.12 : r.lean + r.rock) + w.channel('lean', t) + slope * 0.1 + 0.02, Math.max(0.98, r.lean + 0.1) - Math.max(0, slope) * 1.25);
    const sway = w.channel('sway', t) + clamp(dot(s.up, side), -0.5, 0.5) * 0.4;
    hips = add(hips, mul(side, w.channel('shiftR', t)));
    const cl = Math.cos(lean);
    const axis: Vec3 = add(add(mul(fwd, Math.sin(lean)), mul(side, Math.sin(sway) * cl)), [0, cl * Math.cos(sway), 0]);
    const headAxis = norm(add(axis, [0, 0.55 + lean * 0.4, 0]));
    const torsoTop = add(hips, mul(axis, b.torso * breathe));
    const torsoYaw = yaw + w.channel('twist', t);
    const ground = this.animal.pose(t).root[1];
    return {
      root: [hips[0], ground, hips[2]], yaw, front: forwardOf(torsoYaw), side: rightOf(torsoYaw), rest: null, hips, torsoTop, torsoYaw, squash: breathe, lean: lean * 0.1, sway, axis,
      air: 0, relL: 0, relR: 0, headBase: add(torsoTop, mul(headAxis, b.head * 0.84)),
    };
  }

  /** What clothes need to know of the animal: its back, its flanks and the air of the ride. */
  private under(t: number, sits: number): Saddle {
    const p = this.animal.pose(t);
    const s = this.animal.seat(t, this.o.seat);
    const place = this.animal.seatPlace(this.o.seat);
    const long = Math.max(0.05, dist(p.hips.at, p.withers.at));
    const step = 0.02;
    // The way down over the skin at a place of the back, one point for every two centimetres.
    const ways = new Map<number, { at: Vec3; out: Vec3 }[]>();
    const way = (ahead: number, side: Side) => {
      const key = Math.round(ahead * 1000) * 2 + (side === 'L' ? 1 : 0);
      let list = ways.get(key);
      if (list) return list;
      const ring = trunkAt(p, place + ahead / long);
      const k = side === 'L' ? 1 : -1;
      list = [skinAt(ring, 0.5)];
      let last = list[0];
      let gone = 0;
      for (let v = 0.006; v < 0.24; v += 0.006) {
        const q = skinAt(ring, 0.5 - k * v);
        const d = dist(q.at, last.at);
        while (gone + d >= list.length * step) { const u = (list.length * step - gone) / d; list.push({ at: lerp3(last.at, q.at, u), out: lerp3(last.out, q.out, u) }); }
        gone += d;
        last = q;
      }
      ways.set(key, list);
      return list;
    };
    // From the widest part of the body it hangs straight down.
    const skin = (ahead: number, round: number) => {
      const list = way(ahead, round >= 0 ? 'L' : 'R');
      const x = Math.abs(round) / step;
      const i = Math.floor(x);
      if (i < list.length - 1) return { at: lerp3(list[i].at, list[i + 1].at, x - i), out: norm(lerp3(list[i].out, list[i + 1].out, x - i)) };
      const end = list[list.length - 1];
      return { at: add(end.at, [0, -(x - list.length + 1) * step, 0]), out: norm([end.out[0], 0, end.out[2]]) };
    };
    // Air follows the speed a little late, so cloth rises and sinks softly.
    let v = 0;
    for (const [d, w] of [[0, 0.3], [4, 0.3], [8, 0.25], [12, 0.15]]) v += w * this.animal.speedAt(t - d);
    const high = s.at[1] - skinAt(trunkAt(p, place), 0.5).at[1];
    return { sits, at: s.at, ahead: s.dir, left: p.hips.x, up: s.up, high: Math.max(0, high), size: this.animal.size, skin, front: Math.max(0.1, (0.98 - place) * long), back: (place + 0.3) * long, wind: ramp(v, 0.035, 0.24, 'linear') };
  }

  body(t: number, own: Core): Core {
    const c = this.sitting(t, own);
    // On a platform with a floor they sit as on the ground.
    if (!this.animal.platform) sitOn(c.hips, () => this.under(t, ramp(this.on(t).u, 0.72, 1)));
    return c;
  }
  private sitting(t: number, own: Core): Core {
    const S = this.seated(t);
    const { u, way } = this.on(t);
    if (u >= 1) return S;
    const b = this.who.build;
    const p = this.animal.pose(t);
    const k = this.o.side === 'L' ? 1 : -1;
    const left = p.hips.x;
    let hips: Vec3;
    let lean: number;
    if (way === 'step') {
      // Foot in the stirrup, up beside the animal, leg over the back, down into the seat.
      const stirrup = this.footSeated(t, this.o.side).ankle;
      const seatSide = trunkAt(p, 0.5).half + b.depth + 0.05;
      const beside = add(add(S.hips, mul(left, k * seatSide)), [0, Math.max(stirrup[1] + b.leg * 1.62 - S.hips[1], 0.02), 0]);
      const over = add(S.hips, [0, 0.17, 0]);
      hips = lerp3(own.hips, beside, ramp(u, 0.2, 0.52));
      hips = lerp3(hips, over, ramp(u, 0.5, 0.82));
      hips = lerp3(hips, S.hips, ramp(u, 0.8, 1));
      lean = lerp(own.lean, S.lean, u) + 0.42 * Math.sin(Math.PI * ramp(u, 0.15, 0.95));
    } else if (way === 'jump') {
      const top = Math.max(S.hips[1], own.hips[1]) + 0.24;
      const m = ramp(u, 0.06, 0.94, 'linear');
      hips = lerp3(own.hips, S.hips, m);
      hips[1] = m < 0.62 ? lerp(own.hips[1], top, 1 - (1 - m / 0.62) ** 2) : lerp(top, S.hips[1], ((m - 0.62) / 0.38) ** 2);
      lean = lerp(own.lean, S.lean, u) + 0.35 * Math.sin(Math.PI * u);
    } else {
      // Thrown off: the seat lets go, and the body falls to where it will lie.
      const m = 1 - u;
      hips = lerp3(S.hips, own.hips, m);
      hips[1] = lerp(S.hips[1], own.hips[1], m * m) + 0.3 * Math.sin(Math.PI * Math.min(1, m * 1.15)) * (1 - m);
      lean = lerp(S.lean, own.lean, ramp(m, 0.1, 1));
    }
    const m = way === 'fall' ? ramp(1 - u, 0, 0.8) : 1 - ramp(u, 0.1, 0.6);
    const yaw = S.yaw + wrapPi(own.yaw - S.yaw) * m;
    const fwd = forwardOf(yaw);
    const side = rightOf(yaw);
    const cl = Math.cos(lean);
    const axis: Vec3 = way === 'fall' ? norm(lerp3(S.axis, own.axis, ramp(1 - u, 0.15, 1))) : add(mul(fwd, Math.sin(lean)), [0, cl, 0]);
    const torsoTop = add(hips, mul(axis, b.torso * S.squash));
    return { ...S, root: lerp3(own.root, [hips[0], S.root[1], hips[2]], ramp(u, 0, 0.6)), yaw, torsoYaw: yaw, front: fwd, side, hips, axis, lean: lean * 0.3, torsoTop, headBase: add(torsoTop, mul(norm(add(axis, [0, 0.5, 0])), b.head * 0.84)) };
  }

  /** The way of a hanging leg over the skin: `down` metres from the seat, at the same place of the trunk or further forward. */
  private overSkin(p: AnimalPose, place: number, s: Side, down: number, off: number): { at: Vec3; out: Vec3 } {
    const ring = trunkAt(p, place);
    const k = s === 'L' ? 1 : -1;
    let gone = 0;
    let v = 0.5;
    let q = skinAt(ring, v, off);
    // Along the skin until it falls straight down, and from there with the weight of the leg.
    while (gone < down && v > 0.26) {
      v -= 0.012;
      const n = skinAt(ring, 0.5 - k * (0.5 - v), off);
      gone += dist(n.at, q.at);
      q = n;
    }
    return { at: add(q.at, [0, -Math.max(0, down - gone), 0]), out: q.out };
  }
  private footSeated(t: number, s: Side): FootPose {
    const b = this.who.build;
    const p = this.animal.pose(t);
    const k = s === 'L' ? 1 : -1;
    const seat = this.animal.seatPlace(this.o.seat);
    const z = p.hips.z;
    const stirrup = this.o.seat === 0 && this.animal.stirrups;
    const run = riderAt(this.animal, t, this.o.rise);
    if (this.animal.platform) {
      const c = this.animal.seat(t, this.o.seat);
      const at = add(c.at, add(mul(c.dir, 0.2), add(mul(p.hips.x, 0.07 * -k), mul(c.up, 0.03 + (k > 0 ? 0.03 : 0)))));
      return { ankle: at, toe: add(at, mul(norm(add(mul(p.hips.x, -k), mul(c.dir, 0.35))), b.foot)), planted: false, floor: at[1] };
    }
    let ankle: Vec3;
    if (stirrup) ankle = add(stirrupAt(p, k as 1 | -1), add([0, 0.012, 0], mul(norm([z[0], 0, z[2]]), -b.foot * 0.72)));
    else ankle = add(this.overSkin(p, seat + 0.14, s, b.leg * 1.86, 0.035).at, mul(z, -0.02 - run.lean * 0.05));
    ankle[1] = Math.max(ankle[1], this.animal.floor(ankle[0], ankle[2]) + 0.04);
    const flat = norm([z[0], 0, z[2]]);
    const dir = norm(add(add(flat, mul(p.hips.x, 0.22 * k)), [0, stirrup ? 0.16 : -0.22, 0]));
    return { ankle, toe: add(ankle, mul(dir, b.foot)), planted: false, floor: this.animal.floor(ankle[0], ankle[2]) };
  }
  foot(t: number, s: Side, own: FootPose): FootPose {
    const { u, way } = this.on(t);
    if (u <= 0) return own;
    const S = this.footSeated(t, s);
    if (u >= 1) return S;
    const mix = (w: number, arc: Vec3): FootPose => {
      const h = Math.sin(Math.PI * clamp(w, 0, 1));
      const ankle = add(lerp3(own.ankle, S.ankle, w), mul(arc, h));
      const toe = add(ankle, mul(norm(lerp3(sub(own.toe, own.ankle), sub(S.toe, S.ankle), w)), this.who.build.foot));
      return { ankle, toe, planted: w <= 0 && own.planted, floor: own.floor };
    };
    if (way === 'fall') return mix(1 - ramp(1 - u, 0.05, 0.9), [0, 0.18, 0]);
    const p = this.animal.pose(t);
    const near = s === this.o.side;
    if (way === 'jump' && near) return mix(ramp(u, 0.08, 0.9), mul(p.hips.x, (s === 'L' ? 1 : -1) * 0.12));
    if (near) return mix(ramp(u, 0, 0.24), [0, 0.07, 0]);
    // The far leg goes over the hindquarters.
    const k = this.o.side === 'L' ? 1 : -1;
    const rump = trunkAt(p, way === 'jump' ? 0.3 : 0.12);
    const above = onBone(rump, 0, rump.up + 0.13, 0);
    const beside = onBone(rump, k * (rump.half + 0.2), rump.up * 0.2, 0);
    const a = way === 'jump' ? [0.02, 0.36, 0.62, 1] : [0.26, 0.5, 0.72, 1];
    let ankle = lerp3(own.ankle, beside, ramp(u, a[0], a[1]));
    ankle = lerp3(ankle, above, ramp(u, a[1] - 0.06, a[2]));
    ankle = lerp3(ankle, S.ankle, ramp(u, a[2], a[3]));
    // Round the outside of the far flank, not through it.
    ankle = add(ankle, mul(p.hips.x, -k * 0.16 * Math.sin(Math.PI * ramp(u, a[2], a[3]))));
    const dir = norm(lerp3(sub(own.toe, own.ankle), sub(S.toe, S.ankle), ramp(u, a[0], a[3])));
    return { ankle, toe: add(ankle, mul(dir, this.who.build.foot)), planted: u < a[0] && own.planted, floor: own.floor };
  }
  knee(t: number, s: Side): Vec3 | null {
    const { u } = this.on(t);
    const p = this.animal.pose(t);
    const k = s === 'L' ? 1 : -1;
    if (this.animal.platform) return add(mul(p.hips.x, k), add(mul(p.hips.z, 0.45), [0, 0.42, 0]));
    const seat = this.animal.seatPlace(this.o.seat);
    const b = this.who.build;
    // The knee lies on the skin, in front of the seat.
    const S = this.seated(t);
    const hip = add(S.hips, mul(rightOf(S.yaw), (s === 'R' ? 1 : -1) * b.waist * 0.45));
    const foot = this.footSeated(t, s).ankle;
    const at = this.overSkin(p, seat + 0.36, s, b.leg * 0.86, 0.045).at;
    const pole = norm(sub(at, lerp3(hip, foot, 0.5)));
    const seatedPole = add(pole, mul(p.hips.x, k * 0.3));
    if (u >= 1) return seatedPole;
    const own = add(forwardOf(S.yaw), mul(p.hips.x, 0.3 * k));
    return lerp3(own, seatedPole, ramp(u, 0.3, 1));
  }
  /** Where a hand holds: the reins above the withers, the mane, or whoever sits in front. */
  private grip(t: number, s: Side): Vec3 | null {
    const how = this.o.hands ?? (this.o.seat ? 'waist' : this.animal.has('bridle') ? 'reins' : 'mane');
    if (how === 'free') return null;
    const k = s === 'L' ? 1 : -1;
    if (how === 'waist') {
      const front = this.animal.riders.find((r) => r.seat === this.o.seat - 1 && t >= r.from && t <= r.until)?.who;
      if (front) {
        const q = front.pose(t);
        const y = norm(sub(q.torsoTop, q.hips));
        const [r, f] = [rightOf(q.torsoYaw), forwardOf(q.torsoYaw)];
        const b = front.build;
        const deep = b.depth * (b.waist / 0.165) * 1.12 + 0.03;
        // Round the waist: hands in front, or as far round as the arms reach.
        const S = this.seated(t);
        const me = this.who.build;
        const from = add(add(S.hips, mul(S.axis, me.shoulder)), mul(rightOf(S.torsoYaw), -k * me.chest * 0.9));
        const wide = b.waist + 0.03;
        let at: Vec3 = q.hips;
        for (let a = Math.asin(0.055 / wide); a < 2.2; a += 0.06) {
          at = add(add(q.hips, mul(y, 0.17)), add(mul(r, -k * Math.sin(a) * wide), mul(f, Math.cos(a) * deep)));
          if (dist(from, at) < me.arm * 1.94) break;
        }
        return at;
      }
    }
    if (how === 'mane' && !this.animal.platform) return this.animal.grip(t, s, this.o.seat);
    if (this.animal.platform) { const S = this.seated(t); return add(S.hips, add(mul(forwardOf(S.yaw), 0.2), add(mul(rightOf(S.yaw), k * -0.13), [0, 0.1, 0]))); }
    return this.animal.reins(t)[s];
  }
  hand(t: number, s: Side, own: Vec3): Vec3 {
    const g = this.grip(t, s);
    const { u, way } = this.on(t);
    if (u >= 1) return g ?? own;
    if (way === 'fall') return g ? lerp3(own, g, 1 - ramp(1 - u, 0, 0.55)) : own;
    // Getting on: one hand on the neck, the other on the back.
    const p = this.animal.pose(t);
    const near = s === this.o.side;
    const top = near ? this.animal.grip(t, s, 0) : skinAt(trunkAt(p, this.animal.seatPlace(0) - 0.2), 0.5, 0.05 + this.animal.seatHigh * 0.9).at;
    const held = lerp3(own, top, ramp(u, 0, way === 'jump' ? 0.46 : 0.18));
    return g ? lerp3(held, g, ramp(u, near ? 0.86 : 0.56, near ? 1 : 0.84)) : lerp3(held, own, ramp(u, 0.8, 1));
  }
}
/** A place on the ground beside the seat. */
export function standBeside(animal: Creature, t: number, side: Side, gap = 0.34): [number, number] {
  const p = animal.pose(t);
  const s = trunkAt(p, 0.55);
  const k = side === 'L' ? 1 : -1;
  const at = add(s.at, mul(norm([p.hips.x[0], 0, p.hips.x[2]]), k * (s.half + gap)));
  return [at[0], at[2]];
}

/** Put somebody on an animal. Called by `actor.ride()`. */
export function rideOn(animal: Creature, who: Actor, from: number, until: number, o: RideOptions = {}): Ride {
  const side = o.side ?? 'L';
  const seat = o.seat ?? 0;
  const rise = o.rise ?? animal.has('saddle');
  const still = from <= 0;
  const moving = !still && animal.speedAt(from) > 0.004;
  const mount = still ? 'none' : o.mount ?? (moving ? 'jump' : 'step');
  const dismount = o.dismount ?? 'step';
  let on = from;
  if (mount !== 'none') {
    // They walk to its side first, and turn to the way it looks.
    const spot = standBeside(animal, from, side);
    const now = who.rootAt(from);
    const p = animal.pose(from);
    if (Math.hypot(spot[0] - now[0], spot[1] - now[2]) > 0.06 && !moving) {
      // Somebody on the other side goes round the head of the animal.
      const k = side === 'L' ? 1 : -1;
      const across = (now[0] - p.root[0]) * p.hips.x[0] + (now[2] - p.root[2]) * p.hips.x[2];
      if (across * k < 0.1) {
        const f = forwardOf(p.yaw);
        const nose = add(p.head.at, mul(f, 0.75 * animal.size));
        on = who.walkTo([nose[0], nose[2]], on);
      }
      on = who.walkTo(spot, on);
      on = who.turnTo(p.yaw, on + 1) + 1;
    } else if (!moving) on = who.turnTo(p.yaw, from);
  }
  const seated = mount === 'none' ? from : on + (mount === 'jump' ? 21 : 44);
  if (until <= seated) throw new Error(`ride: from frame ${from} until ${until} is too short. Getting on alone takes until frame ${Math.ceil(seated)}.`);
  const end = Number.isFinite(until) ? until + (dismount === 'none' ? 0.01 : dismount === 'jump' ? 21 : dismount === 'fall' ? 17 : 42) : until;
  const r = new Riding(animal, who, { on: still ? -1e6 : on, seated: still ? -1e6 : seated, off: until, end }, { ...o, side, seat, rise, mount: mount === 'none' ? 'none' : mount, dismount });
  animal.riders.push({ who, from: still ? -1e6 : seated, until, seat, hands: (o.hands ?? (seat ? 'waist' : animal.has('bridle') ? 'reins' : 'mane')) === 'reins' });
  r.wide = animal.look.build.trunk[4]?.[2] ?? 0.25;
  who.carriedBy(r);
  if (dismount === 'fall' && Number.isFinite(until)) who.fallOver(until + 3);
  else if (dismount === 'jump' && Number.isFinite(until)) who.pulse('crouch', until + 18, 0.17, 4, 2, 10).pulse('lean', until + 18, 0.2, 4, 2, 10);
  animal.changed();
  return { seated: still ? 0 : seated, off: until, end };
}
