/** The one who shoots or throws: raises the arm, aims, pulls the trigger, takes the kick through hand, arm and shoulder, and lowers it again. */
import type { Actor, Side } from '../../actor.ts';
import { add, clamp, dot, len, lerp3, mul, norm, ramp, rightOf, forwardOf, seeded, sub, type Vec3 } from '../../math.ts';
import { cross } from '../space.ts';
import type { Tool } from '../blades/tool.ts';
import type { WeaponColors } from '../blades/weapons.ts';
import { gunColors, gunOf, missileOf, sizedGun, wornColors, wornName, type Gun, type GunColors, type GunName, type MissileShape } from './guns.ts';

/** Where a gun is: its grip, the way of the barrel, and its upper side. */
export interface GunSpot { at: Vec3; x: Vec3; y: Vec3 }
export interface GunnerOptions {
  /** The arm that is carried: `false` leaves it in its holster and uses another one. */
  worn?: boolean;
  side?: Side;
  /** Both hands on a pistol. */
  both?: boolean;
  /** What the arm does before and after: 'down' hangs, 'aim' stays on the target, 'hip' shoots from the hip. */
  rest?: 'down' | 'aim';
  colors?: Partial<GunColors>;
  /** Frames for raising the arm. A quick draw is 6. */
  raise?: number;
}
interface Fired { frame: number; aim: (t: number) => Vec3; seed: number }
/** The frames after a shot, 0 to 1: at once there, slowly gone. */
export const kickCurve = (u: number, soft = 4.2): number => (u <= 0 ? 0 : u < 1.3 ? u / 1.3 : Math.exp(-(u - 1.3) / soft));
const HOLD = 20;
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');
const gunners = new WeakMap<Actor, Gunner[]>();
export const gunnersOf = (a: Actor): Gunner[] => gunners.get(a) ?? [];

export class Gunner {
  readonly actor: Actor;
  readonly gun: Gun;
  readonly side: Side;
  readonly o: GunnerOptions;
  readonly colors: GunColors;
  readonly fired: Fired[] = [];
  /** It has fallen out of the hand. */
  private lost: { frame: number; at: GunSpot; v: Vec3; land: number; floor: number } | null = null;
  /** What hangs on the body and is drawn, used and put back: its number in `carry`, and the frame from which the arm has it. */
  readonly holster: number | null;
  readonly paint: WeaponColors;
  private groups: { /** Taken over here from the hand that has drawn it. */ start?: () => GunSpot; from: number; last: number; pulses: { hold: number; t: number; in: number }[] }[] = [];

  constructor(actor: Actor, gun: GunName, o: GunnerOptions = {}) {
    this.actor = actor;
    this.o = o;
    const plain = gunOf(gun);
    const i = o.worn === false ? -1 : holsterFor(actor, plain, o.side);
    this.holster = i < 0 ? null : i;
    const h = i < 0 ? null : actor.wears().holsters[i];
    // The very one that is worn: its size, its colours, its side.
    this.gun = h ? sizedGun(plain, h.weapon.scale ?? 1) : plain;
    this.side = o.side ?? (h && plain.hold !== 'bow' ? (h.k > 0 ? 'R' : 'L') : 'R');
    this.paint = h ? { color: h.entry.color, accent: h.entry.accent } : {};
    this.colors = gunColors(plain, { ...wornColors(plain, this.paint), ...o.colors });
    gunners.set(actor, [...gunnersOf(actor), this]);
  }
  /** 0 when the arm has just been taken over from the hand that drew it, 1 a few frames later and always for what was never worn. */
  takenOver(t: number): number { const g = [...this.groups].reverse().find((q) => t >= q.from - 0.01); return g?.start ? ramp(t, g.from, g.from + 8) : 1; }
  /** The worn thing itself, and whether this gunner moves it on a frame. */
  get tool(): Tool | null { return this.holster === null ? null : this.actor.wears().own(this.holster, -Infinity); }
  has(t: number): boolean { return this.holster === null || this.pouch !== null || !!this.tool?.takenAt(t); }
  /** Draws it, if it hangs on the body, so that the arm has it on frame `by`. Returns where it is taken over. */
  private fetch(by: number): (() => GunSpot) | undefined {
    if (this.holster === null) return undefined;
    const tool = this.actor.wears().own(this.holster, by);
    if (tool.takenAt(by)) return undefined;
    const bySide = this.actor.wears().holsters[this.holster].place;
    let t0 = by;
    if (tool.whereAt(by).kind === 'worn') {
      // From the hip the muzzle comes free and rises at once; what hangs on the back is swung forward first.
      const whole = bySide !== 'thigh' && bySide !== 'hip';
      const quick = (this.o.raise ?? 11) <= 7;
      const need = (q: 'fast' | 'normal') => ({ fast: whole ? 14 : 6, normal: whole ? 31 : 15 })[q];
      const speed = quick || by - need('normal') < 0 ? 'fast' : 'normal';
      if (by - need(speed) < 0) tool.take(-1e6).turn(-1e6, -1e6 + 1, { y: [0.05, -0.94, 0.34], x: [0, 0.34, 0.94] });
      else { const d = this.actor.draws(by - need(speed), { weapon: this.holster, speed, hold: 'low' }); t0 = whole ? Math.max(by, d.end) : d.free; }
    }
    let kept: GunSpot | undefined;
    const start = (): GunSpot => (kept ??= ((s) => ({ at: s.at, x: s.y, y: s.x }))(tool.whereAt(t0 - 0.02).kind === 'hand' ? tool.at(t0 - 0.02) : tool.sheathAt(t0)));
    // Read once, before it is taken: afterwards the tool asks here.
    start();
    tool.give(t0, (t) => { const s = this.gunAt(t); return { at: s.at, y: s.x, x: s.y }; }, (t) => { for (const h of this.hands) if (h !== tool.hand) this.actor.releaseHand(h, t, 8); });
    return start;
  }
  private get raise(): number { return this.o.raise ?? { one: 11, shoulder: 14, mount: 1, bow: 22, throw: 15 }[this.gun.hold]; }
  /** One more shot. Shots close to each other are one: the arm stays up. */
  add(frame: number, aim: (t: number) => Vec3, seed: number): void {
    this.fired.push({ frame, aim, seed });
    this.fired.sort((a, b) => a.frame - b.frame);
    if (this.gun.hold === 'mount') return;
    const a = this.actor;
    const g = this.groups[this.groups.length - 1];
    const s = this.side === 'R' ? 1 : -1;
    if (g && frame - this.raise - 4 <= g.last + HOLD) { for (const p of g.pulses) p.hold += frame - g.last; g.last = frame; } else {
      const from = frame - this.raise - 5;
      const start = this.pouch === null ? this.fetch(from) : undefined;
      const list = a['pulses'] as unknown as { hold: number; t: number; in: number }[];
      const n = list.length;
      if (this.gun.hold === 'shoulder' || this.gun.hold === 'bow') { a.pulse('twist', from, (this.gun.hold === 'bow' ? -0.75 : -0.42) * s, this.raise, HOLD + 5, 13).pulse('lean', from, 0.05, this.raise, HOLD + 5, 13); if (this.gun.hold === 'shoulder') a.pulse('headRoll', from + 3, 0.14 * s, this.raise, HOLD + 2, 12); }
      if (this.gun.hold === 'one') a.pulse('twist', from, 0.22 * s, this.raise, HOLD + 5, 13);
      if (this.gun.hold === 'throw') a.pulse('twist', from, -0.42 * s, 7, 2, 6).pulse('twist', frame - 2, 0.4 * s, 3, 4, 12).pulse('lean', frame - 3, 0.2, 4, 4, 12);
      const made = this.gun.hold === 'throw' ? [] : list.slice(n);
      this.groups.push({ from, last: frame, pulses: made, start });
      for (const h of this.hands) a.hand(h, from, (t) => this.handAt(h, t), { frames: 4, until: Infinity });
    }
    // The push goes on into the body: first the shoulder, then the back and the head, then the knees.
    const k = this.gun.kick * (this.gun.every < 4 ? 0.7 : 1);
    if (k > 0) {
      const big = this.gun.hold === 'shoulder' ? 1 : 0.62;
      a.pulse('twist', frame + 0.6, -0.26 * s * k * big, 2, 0, 6 + 6 * k, 'out').pulse('lean', frame + 1, -0.15 * k * big, 2.4, 0, 8 + 6 * k, 'out').pulse('headPitch', frame + 1.4, -0.12 * k * big, 2.2, 0, 8, 'out');
      if (k > 0.5) a.pulse('crouch', frame + 1.5, 0.028 * k * big, 3, 0, 9, 'out').pulse('shiftF', frame + 1, -0.035 * k * big, 3, 1, 12, 'out');
    }
  }
  get hands(): Side[] { return this.gun.hold === 'shoulder' || this.gun.hold === 'bow' || this.o.both ? [this.side, other(this.side)] : [this.side]; }
  /** 0 at rest, 1 on the target. */
  up(t: number): number {
    let w = 0;
    this.groups.forEach((g, i) => {
      const down = this.o.rest === 'aim' && i === this.groups.length - 1 ? 0 : ramp(t, g.last + HOLD - 4, g.last + HOLD + 12);
      w = Math.max(w, ramp(t, g.from + 2, g.from + 1 + this.raise) * (1 - down));
    });
    return w;
  }
  /** Where it is aimed. Between two shots it moves on to the next one. */
  aimAt(t: number): Vec3 {
    const n = this.fired.findIndex((f) => f.frame >= t);
    const next = this.fired[n < 0 ? this.fired.length - 1 : n];
    const last = n > 0 ? this.fired[n - 1] : null;
    if (!last || next.frame - last.frame > this.raise + HOLD + 4) return next.aim(Math.min(t, next.frame));
    const go = Math.min(7, (next.frame - last.frame) * 0.7);
    return lerp3(last.aim(last.frame), next.aim(Math.min(t, next.frame)), ramp(t, next.frame - go, next.frame - Math.min(2, go * 0.3)));
  }
  /** How far the last shots still push: back and up. */
  kicked(t: number): { back: number; up: number; side: number } {
    let [back, up, side] = [0, 0, 0];
    for (const f of this.fired) { const u = t - f.frame; if (u <= 0 || u > 40) continue; const k = kickCurve(u, 2.2 + 3.4 * this.gun.kick); const r = seeded(f.seed * 7 + 5); back += k * (0.018 + 0.075 * this.gun.kick); up += k * this.gun.jump * (0.85 + 0.3 * r()); side += k * this.gun.jump * (r() - 0.5) * 0.3; }
    return { back: Math.min(back, 0.12), up: Math.min(up, this.gun.jump * 1.5), side };
  }
  private frame(t: number): { sh: Vec3; far: Vec3; hips: Vec3; r: Vec3; f: Vec3; reach: number } {
    const a = this.actor;
    const c = a.middle(t);
    return { sh: a['shoulder'](t, this.side) as Vec3, far: a['shoulder'](t, other(this.side)) as Vec3, hips: c.hips, r: mul(rightOf(c.torsoYaw), this.side === 'R' ? 1 : -1), f: forwardOf(c.torsoYaw), reach: a.build.arm * 2 };
  }
  /** Stars hang in a pouch: the hand fetches one, and the pouch stays where it is. */
  private get pouch(): number | null { return this.holster !== null && this.actor.wears().holsters[this.holster].place === 'pouch' ? this.holster : null; }
  /** Between two aims it hangs beside the leg; just drawn, it comes from where the hand has freed it. */
  private resting(t: number, rest: GunSpot): GunSpot { const g = [...this.groups].reverse().find((q) => t >= q.from - 0.01); if (!g?.start || t > g.from + this.raise) return rest; const s = g.start(); return blend({ ...s, at: rest.at }, rest, ramp(t, g.from + this.raise * 0.6, g.from + this.raise)); }
  private on(q: ReturnType<Gunner['frame']>, right: number, up: number, forward: number): Vec3 { return add(q.hips, add(mul(q.r, right), add(mul(q.f, forward), [0, up, 0]))); }
  /** The gun in the hand on a frame, before anything corrects it for the drawn hand. */
  private held(t: number): GunSpot {
    const q = this.frame(t);
    const w = this.up(t);
    const k = this.kicked(t);
    const goal = this.fired.length ? this.aimAt(t) : add(q.sh, mul(q.f, 4));
    const hold = this.gun.hold;
    const spotOf = (way: Vec3): GunSpot => {
      const side = norm(cross(way, [0, 1, 0]));
      const up = cross(side, way);
      // The kick turns it about the hand: the barrel jumps.
      const x = norm(add(mul(way, Math.cos(k.up)), add(mul(up, Math.sin(k.up)), mul(side, k.side))));
      return { at: [0, 0, 0], x, y: norm(sub(up, mul(x, dot(up, x)))) };
    };
    if (hold === 'mount') return { ...spotOf(norm(sub(goal, q.sh))), at: q.sh };
    const m = this.gun.muzzle[1];
    if (hold === 'shoulder') {
      // The end of the stock lies in the shoulder; the barrel goes from there to the target.
      const butt = add(q.sh, add(mul(q.f, 0.055), add(mul(q.r, -0.03), [0, 0.012, 0])));
      const long = -(this.gun.butt?.[0] ?? -0.25);
      const way = norm(sub(sub(goal, [0, m, 0]), butt));
      const aim = spotOf(way);
      aim.at = add(add(butt, mul(aim.x, long)), mul(way, -k.back * 0.55));
      // Carried across the body, barrel up.
      const x = norm(add(mul(q.r, -0.5), add(mul(q.f, 0.32), [0, 0.8, 0])));
      const rest: GunSpot = { at: this.on(q, 0.13, 0.05, 0.2), x, y: norm(sub(q.f, mul(x, dot(q.f, x)))) };
      return blend(this.resting(t, rest), aim, w);
    }
    const way0 = norm(sub(sub(goal, [0, m, 0]), q.sh));
    const both = this.o.both;
    const hand = both ? add(lerp3(q.sh, q.far, 0.42), mul(way0, q.reach * 0.86)) : add(q.sh, mul(way0, q.reach * 0.95));
    const way = norm(sub(sub(goal, [0, m, 0]), hand));
    const aim = spotOf(way);
    aim.at = add(hand, add(mul(way, -k.back), [0, k.up * 0.085, 0]));
    const x = norm(add(mul(q.f, 0.34), add(mul(q.r, 0.05), [0, -0.94, 0])));
    const rest: GunSpot = { at: this.on(q, 0.235, -0.0, 0.06), x, y: norm(sub(q.f, mul(x, dot(q.f, x)))) };
    return blend(this.resting(t, rest), aim, w);
  }
  /** Where the hand of the drawn body is. The gun is put there, so that it never leaves the hand. */
  gunAt(t: number, hand?: Vec3): GunSpot {
    if (this.lost && t >= this.lost.frame) return this.falling(t);
    const s = this.held(t);
    return this.gun.hold === 'mount' ? s : { ...s, at: hand ?? this.actor.handPoint(t, this.side) };
  }
  muzzleAt(t: number, hand?: Vec3): Vec3 { return onGun(this.gunAt(t, hand), this.gun.muzzle); }
  /** Way of the grip: 0 the arm waits, 1 the string is drawn or the arm is far back. */
  drawn(t: number): number {
    let v = 0;
    for (const f of this.fired) if (t <= f.frame + 0.01) v = Math.max(v, ramp(t, f.frame - this.raise * 0.62, f.frame - 4));
    return v;
  }
  handAt(h: Side, t: number): Vec3 {
    const q = this.frame(t);
    const w = this.up(t);
    const hold = this.gun.hold;
    if (hold === 'bow') {
      const goal = this.aimAt(t);
      const way = norm(sub(goal, q.far));
      const bow = lerp3(this.on(q, -0.23, 0.02, 0.1), add(q.far, mul(way, q.reach * 0.95)), w);
      if (h !== this.side) return bow;
      const cheek = add(bow, mul(way, -(0.13 + 0.33 * this.drawn(t))));
      const near = this.fired.reduce<number | null>((m, f) => (t > f.frame && t < f.frame + 14 ? f.frame : m), null);
      // The hand jumps back when the string has left it.
      const free = near === null ? 0 : 1 - Math.exp(-(t - near) / 1.4);
      const let_ = add(bow, add(mul(way, -0.52), add(mul(q.r, 0.1), [0, -0.02, 0])));
      return lerp3(this.on(q, 0.22, 0, 0.08), near === null ? cheek : lerp3(cheek, let_, free), w);
    }
    if (hold === 'throw') {
      const f = this.fired.find((v) => t <= v.frame + 16) ?? this.fired[this.fired.length - 1];
      const way = norm(sub(f.aim(f.frame), q.sh));
      const back = add(q.sh, add(mul(way, -0.2), add(mul(q.r, 0.16), [0, 0.24, 0])));
      const go = add(q.sh, mul(way, q.reach * 0.96));
      const low = add(q.sh, add(mul(way, q.reach * 0.62), add(mul(q.r, -0.14), [0, -0.3, 0])));
      const rest = this.on(q, 0.22, 0.02, 0.09);
      const u = t - f.frame;
      if (u <= -4) {
        const p = this.pouch;
        if (p === null) return lerp3(rest, back, ramp(t, f.frame - this.raise, f.frame - 5));
        return lerp3(lerp3(rest, this.actor.wears().spot(p, t), ramp(t, f.frame - this.raise - 4, f.frame - this.raise + 3)), back, ramp(t, f.frame - this.raise + 4, f.frame - 5));
      }
      if (u <= 0) { const v = ((u + 4) / 4) ** 1.6; const top = add(q.sh, add(mul(way, 0.12), [0, 0.42, 0])); return lerp3(lerp3(back, top, v), lerp3(top, go, v), v); }
      return u < 5 ? lerp3(go, low, 1 - (1 - u / 5) ** 2) : lerp3(low, rest, ramp(u, 6, 16));
    }
    const s = this.held(t);
    if (this.lost && t >= this.lost.frame) return lerp3(s.at, this.on(q, 0.24, -0.02, 0.07), ramp(t, this.lost.frame + 4, this.lost.frame + 16));
    if (h === this.side) return s.at;
    const g = this.gun.second ?? [0.02, -0.02, 0];
    let x = g[0];
    if (hold === 'shoulder') {
      x += this.slideAt(t, true);
      // As far forward as this arm can reach.
      while (x > 0.1 && len(sub(onGun(s, [x, g[1], 0]), q.far)) > q.reach * 0.98) x -= 0.01;
    }
    return onGun(s, [x, g[1], 0]);
  }
  /** Metres the slide or bolt is back. `hand` for the pump that the second hand moves: a self-loading bolt moves alone. */
  slideAt(t: number, hand = false): number {
    const m = this.gun.moves;
    if (!m || (hand && m.from === undefined)) return 0;
    let x = 0;
    for (const f of this.fired) { const u = t - f.frame; if (u < 0 || u > Math.min(m.home, 60) + 1) { if (m.home > 1e6 && u > 0) x = -m.back; continue; } x = Math.min(x, -m.back * ramp(u, m.from ?? 0, m.at, 'out') * (1 - ramp(u, m.at, m.home))); if (m.home > 1e6) x = -m.back * ramp(u, 0, m.at); }
    return x;
  }
  /** Turn of the drum, and the finger on the trigger: 0 free, 1 pulled. */
  drumAt(t: number): number { let n = 0; for (const f of this.fired) n += ramp(t, f.frame - 5, f.frame - 1); return n * (Math.PI / 3); }
  finger(t: number): number { let v = 0; for (const f of this.fired) v = Math.max(v, ramp(t, f.frame - Math.min(4, this.gun.every * 0.7), f.frame) * (1 - ramp(t, f.frame + 1.5, f.frame + 5))); return v; }
  /** What is thrown is in the hand until it flies; the next one is there again a little later. */
  holds(t: number): boolean {
    if (this.gun.hold !== 'throw' && this.gun.hold !== 'bow' && this.gun.name !== 'crossbow') return true;
    const next = this.fired.find((f) => f.frame > t);
    const last = [...this.fired].reverse().find((f) => f.frame <= t);
    return !!next && (this.pouch === null || t > next.frame - this.raise + 3) && (!last || t > last.frame + Math.min(16, (next.frame - last.frame) * 0.45));
  }
  /** It falls out of the hand on this frame, turns, and lies on the ground. */
  drop(t: number, push: Vec3 = [0, 0, 0]): this {
    if (this.lost && this.lost.frame <= t) return this;
    const at = this.gunAt(t - 0.01);
    const v: Vec3 = [push[0] * 0.05, 0.035 + 0.03 * Math.abs(push[1]), push[2] * 0.05];
    const floor = this.actor.groundAt(at.at[0], at.at[2]) + 0.018;
    let land = 1;
    while (land < 60 && at.at[1] + v[1] * land - G * land * land > floor) land++;
    this.lost = { frame: t, at, v, land: t + land, floor };
    return this;
  }
  private falling(t: number): GunSpot {
    const l = this.lost!;
    const u = Math.min(t, l.land) - l.frame;
    const after = Math.max(0, t - l.land);
    const slide = u + (1 - Math.exp(-after / 5)) * 3;
    const hop = after > 0 && after < 7 ? 0.0032 * after * (7 - after) : 0;
    const at: Vec3 = [l.at.at[0] + l.v[0] * slide, Math.max(l.floor, l.at.at[1] + l.v[1] * u - G * u * u) + hop, l.at.at[2] + l.v[2] * slide];
    // It comes to lie on its side: the barrel flat, the upper side level.
    const w = ramp(t, l.frame, l.land + 5, 'linear');
    const flat = norm([l.at.x[0] + 0.3, 0, l.at.x[2] + 0.2]);
    const x = norm(lerp3(l.at.x, flat, w));
    const y0 = lerp3(l.at.y, norm(cross(flat, [0, 1, 0])), w);
    return { at, x, y: norm(sub(y0, mul(x, dot(y0, x)))) };
  }
  get lostAt(): { frame: number; land: number } | null { return this.lost; }
  /** What it shoots or throws, in its size and colours. */
  get missile(): MissileShape | null { return this.gun.missile ? missileOf(this.gun.missile, this.gun.hold === 'throw' ? this.gun.size ?? 1 : 1, this.gun.hold === 'throw' ? this.paint : {}) : null; }
}
/** The number of the holster in which this kind of gun hangs, or -1. */
export function holsterFor(a: Actor, gun: Gun, side?: Side): number {
  if (!a.look.carry?.length || gun.hold === 'mount') return -1;
  const name = wornName(gun);
  return a.wears().holsters.findIndex((h) => h.weapon.name.split('*')[0] === name && !h.entry.empty && (!side || gun.hold !== 'one' || (h.k > 0 ? 'R' : 'L') === side));
}
/** The gun somebody carries, for a shot that names none. */
export function carriedGun(a: Actor): GunName | undefined { for (const h of a.look.carry?.length ? a.wears().holsters : []) if (h.weapon.gun) return h.weapon.name.split('*')[0]; return undefined; }
export const G = 0.0052;
export const onGun = (s: GunSpot, p: Vec3): Vec3 => add(s.at, add(mul(s.x, p[0]), add(mul(s.y, p[1]), mul(cross(s.x, s.y), p[2]))));
function blend(a: GunSpot, b: GunSpot, w: number): GunSpot {
  if (w <= 0) return a;
  if (w >= 1) return b;
  let x = lerp3(a.x, b.x, w);
  // Two opposite ways would meet in nothing: go round over the upper side.
  if (len(x) < 0.2) x = add(x, mul(a.y, 0.4));
  x = norm(x);
  const y = lerp3(a.y, b.y, w);
  const q = sub(y, mul(x, dot(y, x)));
  return { at: lerp3(a.at, b.at, clamp(w, 0, 1)), x, y: len(q) < 0.05 ? b.y : norm(q) };
}
/** The gun of this one: the one they have already, or a new one. */
export function gunnerFor(a: Actor, gun: GunName, o: GunnerOptions = {}): Gunner {
  const name = gunOf(gun).name;
  return gunnersOf(a).find((g) => g.gun.name === name && (!o.side || g.side === o.side)) ?? new Gunner(a, gun, o);
}
