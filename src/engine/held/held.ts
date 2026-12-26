/**
 * Clothes in the hands: hold up, put on, take off, shake, throw over a shoulder, hang on a hook, lay over an arm.
 *
 *   const jacket = held(him, 'leather jacket');
 *   const up = jacket.holdUp(20);
 *   const on = jacket.putOn(up.end + 12);     // from here on he wears it
 *
 * `<Figure actor={him}>` draws it, in the hands or worn. The cloth is simulated from its first frame and kept.
 */
import type { Actor, Pose, Side, Target } from '../actor.ts';
import { custom, nearest, SLOTS } from '../custom.ts';
import { mergeDesign } from '../design.ts';
import { HATS, type Art, type LimbCloth, type Look, type Wear } from '../draw.ts';
import { add, clamp, EASE, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, sub, type EaseName, type Vec3 } from '../math.ts';
import { beanOf, partSculpt, torsoFrame } from '../shape.ts';
import { paintOutfit } from '../solid/torso.ts';
import { cross } from '../solid/sculpt.ts';
import { tailor } from '../tailor.ts';
import { dressedArt, wearing } from '../wear.ts';
import { SLEEVE } from '../bands.ts';
import { armOf, garment, HEM, handOf, onBody, outOf, rectangle, scarf, scarfLine, type Pattern, type Style } from './shape.ts';
import { Simulation, type Hold } from './solver.ts';

/** A plain piece of cloth instead of something from the wardrobe. */
export interface ClothPiece { cloth: 'towel' | 'blanket' | (string & {}); size?: [number, number]; color?: string; /** The other side. */ lining?: string }
export interface HeldOptions {
  /** Where it is before the first act: in his hands from the start (default), on a hook, or lying somewhere. A hook is a point; put a real hook there. */
  from?: Vec3 | 'hands';
  /** First frame of the simulation. Default 0. */
  start?: number;
  wind?: Vec3;
}
export interface Act { start: number; end: number }

type HatWhere = (f: number, p: Pick<Pose, 'headCenter' | 'torsoYaw'>) => Vec3;
type Where = (f: number, p: Pose, style: Style) => Vec3;
/** A place of the cloth held somewhere for a while. */
interface Grip { at: string; to: Where; t0: number; in: number; t1: number; out: number; /** Pull instead of a firm hold, 0 to 1. */ firm: number; side?: Side; fist?: boolean }
interface Key { t: number; v: number; ease: EaseName }
class Curve {
  private keys: Key[];
  constructor(v = 0) { this.keys = [{ t: -1e6, v, ease: 'inOut' }]; }
  at(f: number): number {
    const k = this.keys;
    let i = 0;
    while (i < k.length - 1 && k[i + 1].t <= f) i++;
    const [a, b] = [k[i], k[i + 1]];
    return !b || a.t < -1e5 ? a.v : lerp(a.v, b.v, EASE[b.ease](clamp((f - a.t) / Math.max(1e-6, b.t - a.t), 0, 1)));
  }
  go(from: number, to: number, v: number, ease: EaseName = 'inOut'): void {
    const now = this.at(from);
    this.keys = this.keys.filter((k) => k.t < from);
    this.keys.push({ t: from, v: now, ease: 'inOut' }, { t: to, v, ease });
  }
  /** All values up to this frame are this one. */
  get last(): number { return this.keys[this.keys.length - 1].t; }
}

/** Something a hat is doing: how far from its place on the head, and how it is turned. */
export interface Hat { at: Vec3; turn: Vec3; /** 1 on the head, 0 away from it. */ on: number }

const TOWELS: Record<string, { size: [number, number]; color: string }> = { towel: { size: [0.42, 0.78], color: '#f2efe6' }, blanket: { size: [0.95, 1.1], color: '#5b7fb8' } };

export class Held {
  readonly actor: Actor;
  readonly name: string;
  readonly kind: 'clothes' | 'scarf' | 'hat' | 'cloth';
  readonly entry?: Wear;
  private piece?: ClothPiece;
  private o: HeldOptions;
  private grips: Grip[] = [];
  private sleeves = { L: new Curve(0), R: new Curve(0) };
  private body = new Curve(0);
  /** Which arm goes in first, for the order in which the cloth takes to the body. */
  private first: Side = 'R';
  /** Shirts without an opening come over the head: how high above its place. */
  private above = new Curve(1);
  /** And how far before the body, on its way there. */
  private ahead = new Curve(0);
  private over: { t0: number; t1: number }[] = [];
  private wornFrom: { t0: number; t1: number }[] = [];
  private hatKeys: { t0: number; t1: number; to: HatWhere; turn: Vec3; arc: number; on: number }[] = [];
  private rimHands: { sides: Side[]; t0: number; t1: number }[] = [];
  private sims = new Map<Style, { sim: Simulation; pattern: Pattern; from: number; to: number }[]>();
  private front = new Map<string, Vec3>();
  private born: number;
  private wornAtStart: boolean;

  constructor(actor: Actor, what: string | Wear | ClothPiece, o: HeldOptions = {}) {
    this.actor = actor;
    this.o = o;
    this.born = o.start ?? 0;
    if (typeof what === 'object' && 'cloth' in what) {
      this.piece = what as ClothPiece;
      this.name = this.piece.cloth;
      this.kind = 'cloth';
      this.wornAtStart = false;
    } else {
      const wear: Wear = typeof what === 'string' ? { style: what } : (what as Wear);
      this.name = wear.style;
      const mine = wearing(actor.look).find((w) => w.name === wear.style);
      const hat = (HATS as readonly string[]).includes(wear.style) || !!custom('hat', wear.style);
      const def = custom('wear', wear.style);
      if (!def && !hat) {
        const all = [...HATS.filter((h) => h !== 'none')];
        const near = nearest(wear.style, all);
        throw new Error(`held: "${wear.style}" cannot be held. Use something from the wardrobe worn on the head, neck, torso or over it, a hat (${all.join(', ')}), or plain cloth such as { cloth: 'towel' }.${near ? ` Did you mean "${near}"?` : ''}`);
      }
      const on = def ? SLOTS[def.slot].on : 'head';
      if (on === 'hand' || on === 'foot') throw new Error(`held: "${wear.style}" is worn on a hand or foot, which cannot be shown coming off yet.`);
      this.kind = on === 'head' ? 'hat' : wear.style === 'scarf' ? 'scarf' : 'clothes';
      const old = actor.look.hat?.style === wear.style ? actor.look.hat : undefined;
      this.entry = { ...(old ?? {}), ...(mine?.options ?? {}), ...wear };
      this.wornAtStart = false;
    }
    actor.held.push(this);
  }

  // ---------------------------------------------------------------- what the figure wears

  /** Is it worn in the ordinary way on this frame? Then the figure itself draws it. */
  isWorn(f: number): boolean {
    return this.wornFrom.some((w) => f >= w.t0 && f < w.t1);
  }
  /** Is it drawn as loose cloth on this frame? */
  shows(f: number): boolean {
    return !this.isWorn(f) && f >= this.born;
  }
  private get look(): Look {
    return mergeDesign(this.actor.look, { wear: [{ ...this.entry! }] }, 'held');
  }
  private touch(): void {
    this.sims.clear();
    this.front.clear();
  }

  // ---------------------------------------------------------------- acts

  /** Set by takeOff: he wears it until then. */
  private wasOn(t: number): void {
    if (!this.wornFrom.length && !this.grips.length && !this.hatKeys.length) {
      this.wornFrom.push({ t0: -Infinity, t1: t });
      this.wornAtStart = true;
      this.body = new Curve(1);
      this.sleeves = { L: new Curve(1), R: new Curve(1) };
      this.above = new Curve(0);
    } else {
      const now = this.wornFrom[this.wornFrom.length - 1];
      if (now && now.t1 > t) now.t1 = t;
    }
    this.touch();
  }
  private grip(at: string, to: Where | Side, t0: number, o: { in?: number; until?: number; out?: number; firm?: number; fist?: boolean } = {}): Grip {
    const side = typeof to === 'string' ? to : undefined;
    const g: Grip = { at, to: side ? (f, p, style) => handOf(p, side, style) : (to as Where), t0, in: o.in ?? 8, t1: o.until ?? Infinity, out: o.out ?? 5, firm: o.firm ?? 1, side, fist: o.fist ?? !!side };
    this.grips.push(g);
    this.touch();
    return g;
  }
  private letGo(t: number, out = 5, which: (g: Grip) => boolean = () => true): void {
    for (const g of this.grips) if (g.t1 > t && g.t0 < t && which(g)) { g.t1 = t; g.out = out; }
    this.touch();
  }
  /** Before the first act it is somewhere: in his hands, or on its hook. */
  private begin(t: number, at: string[], sides: Side[] = ['L', 'R']): void {
    if (this.grips.length || this.wornFrom.length) return;
    const from = this.o.from ?? 'hands';
    if (from === 'hands') {
      // Held before the belly, so that long things do not lie on the floor.
      const b = this.actor.build;
      const two = at.length > 1;
      const high = this.kind === 'cloth' ? b.torso * 0.5 : b.torso * 0.3;
      at.forEach((p, i) => {
        const k = sides[i] === 'R' ? 1 : -1;
        this.actor.handFrom(sides[i], { right: k * (two ? Math.min(0.24, this.reachWide * 0.4) : 0.3), up: high, forward: b.depth + 0.17 });
        this.grip(p, sides[i], -1e6, { in: 1 });
      });
    }
    else {
      this.grip(this.kind === 'cloth' ? 'middle' : 'collar', () => from, -1e6, { in: 1, until: t + 2, out: 4 });
    }
  }
  private get corners(): [string, string] {
    return ['left', 'right'];
  }
  private pointOf(right: number, up: number, forward: number): Target {
    return { right, up, forward };
  }

  /**
   * Hold it up with both hands and look at it. It hangs from the two hands. Returns when it hangs there.
   * `up` is the height of the hands above the hips, `forward` their distance; `aside` moves it to one side, so the face stays free.
   */
  holdUp(t: number, o: { up?: number; forward?: number; aside?: number; wide?: number; frames?: number } = {}): Act {
    const a = this.actor;
    const b = a.build;
    const n = o.frames ?? 12;
    if (this.kind === 'hat') return this.hatTo(t, n, { right: o.aside ?? 0, up: o.up ?? b.torso * 0.62, forward: o.forward ?? 0.36 }, 'holdUp');
    const [l, r] = this.corners;
    const half = (o.wide ?? this.reachWide) / 2;
    const [up, fwd, side] = [o.up ?? b.torso * 0.74, o.forward ?? b.depth * (b.waist / 0.165) + 0.25, o.aside ?? 0];
    const first = !this.grips.length && !this.wornFrom.length;
    this.begin(t, [l, r]);
    for (const [k, s, p] of [[-1, 'L', l], [1, 'R', r]] as const) {
      a.hand(s, t, this.pointOf(k * half + side, up, fwd), { frames: n, ease: 'inOut', arc: 0.03 });
      if (first && this.o.from && this.o.from !== 'hands') this.reach(s, p, t, n);
      else if (!first) this.takeHold(s, p, t + n * 0.5);
    }
    if (!first) this.letGo(t + n * 0.5 + 6, 4, (g) => !((g.side === 'L' && g.at === l) || (g.side === 'R' && g.at === r)));
    a.lookAt({ right: side, up: up * 0.7, forward: fwd }, t + 3);
    a.note('holdUp', t, t + n);
    return { start: t, end: t + n };
  }
  /** The hand takes a place of the cloth: the cloth comes to it within a few frames. */
  private takeHold(s: Side, at: string, t: number, frames = 7): void {
    if (this.grips.some((g) => g.side === s && g.at === at && g.t1 > t)) return;
    this.letGo(t + frames * 0.4, frames * 0.5, (g) => (g.side === s) !== (g.at === at));
    this.grip(at, s, t, { in: frames });
  }
  private reach(s: Side, at: string, t: number, n: number): void {
    this.grip(at, s, t + n * 0.3, { in: n * 0.5 });
  }
  /** Between the two hands that hold it up. */
  private get reachWide(): number {
    return this.kind === 'cloth' ? this.size[0] * 0.86 : this.kind === 'scarf' ? 0.34 : this.shoulders;
  }
  /** From one shoulder of a garment to the other, along its back. */
  private get shoulders(): number {
    const B = beanOf(this.actor.build);
    let d = 0;
    for (let i = 0; i < 16; i++) d += Math.hypot(...sub(B.spot(1.45 + (i / 16) * (Math.PI * 2 - 2.9), 0.87), B.spot(1.45 + ((i + 1) / 16) * (Math.PI * 2 - 2.9), 0.87)));
    return d * 0.97;
  }
  private get size(): [number, number] {
    return this.piece?.size ?? TOWELS[this.name]?.size ?? [0.42, 0.78];
  }

  /** Two quick snaps, so that the cloth waves and dust would fly. Hold it up first. */
  shake(t: number, o: { times?: number; power?: number } = {}): Act {
    const a = this.actor;
    const times = o.times ?? 2;
    const k = o.power ?? 1;
    const n = 11;
    const [l, r] = this.corners;
    this.begin(t, [l, r]);
    const half = (this.kind === 'cloth' ? this.size[0] * 0.9 : this.shoulders) / 2;
    const [up, fwd] = [a.build.torso * 0.74, a.build.depth * (a.build.waist / 0.165) + 0.25];
    for (let i = 0; i < times; i++) {
      const f = t + i * n;
      for (const [q, s] of [[-1, 'L'], [1, 'R']] as const) {
        a.hand(s, f, this.pointOf(q * half, up + 0.12 * k, fwd - 0.04), { frames: 5, ease: 'out' });
        a.hand(s, f + 5, this.pointOf(q * half, up - 0.05 * k, fwd + 0.05), { frames: 3, ease: 'in' });
        if (i === times - 1) a.hand(s, f + 9, this.pointOf(q * half, up, fwd), { frames: 8 });
      }
      a.pulse('lean', f + 4, 0.1 * k, 4, 0, 5);
    }
    a.note('shake', t, t + times * n + 6);
    return { start: t, end: t + times * n + 8 };
  }

  /**
   * Put it on, one arm after the other. Shirts without an opening go over the head, scarves round the neck, hats on the head.
   * It ends exactly as the worn one, and from `end` on the figure wears it.
   */
  putOn(t: number, o: { first?: Side; frames?: number } = {}): Act {
    if (this.kind === 'cloth') throw new Error(`putOn(${t}): a ${this.name} is not something to wear. Use throwOver(), or a shawl or poncho from the wardrobe.`);
    if (this.kind === 'hat') return this.hatOn(t, o.frames ?? 22);
    if (this.kind === 'scarf') return this.scarfOn(t, o.frames ?? 34);
    return this.isOpen ? this.jacketOn(t, o.first ?? 'R', (o.frames ?? 66) / 66) : this.shirtOn(t, (o.frames ?? 50) / 50);
  }
  /** Take it off. Afterwards it hangs from the hand that is not `first`; put it somewhere with the next act. */
  takeOff(t: number, o: { first?: Side; frames?: number } = {}): Act {
    this.wasOn(t);
    if (this.kind === 'cloth') return this.lower(t);
    if (this.kind === 'hat') return this.hatOff(t, o.frames ?? 20);
    if (this.kind === 'scarf') return this.scarfOff(t, o.frames ?? 26);
    return this.isOpen ? this.jacketOff(t, o.first ?? 'L', (o.frames ?? 58) / 58) : this.shirtOff(t, (o.frames ?? 44) / 44);
  }

  /** How far round the front it is open, in radians. */
  get opening(): number {
    let open: number | undefined;
    const w = wearing(this.look).find((q) => q.name === this.name);
    w?.def.make?.(tailor({ look: this.look, layer: 0, info: { ...w.options, options: w.options }, cover: (v) => (open = Math.min(open ?? 9, v)) }));
    return open ?? 0;
  }
  private get isOpen(): boolean {
    return this.opening > 0.02;
  }

  private jacketOn(t: number, first: Side, q: number): Act {
    const a = this.actor;
    const b = a.build;
    const second: Side = first === 'R' ? 'L' : 'R';
    const [k1, k2] = first === 'R' ? [1, -1] : [-1, 1];
    const [near, far] = first === 'R' ? ['right', 'left'] : ['left', 'right'];
    const T = (n: number) => t + n * q;
    this.first = first;
    this.begin(t, [far === 'left' ? 'left' : 'right', far === 'left' ? 'right' : 'left'], [second, first]);
    // The other hand takes the shoulder of the first sleeve and brings it to that side.
    this.takeHold(second, near, T(0), 7 * q);
    a.hand(second, T(0), this.pointOf(k1 * 0.17, 0.5 * b.torso, 0.3), { frames: 9 * q });
    this.letGo(T(6), 4, (g) => g.side === first);
    // First arm: back, into the sleeve, and up.
    a.hand(first, T(5), this.pointOf(k1 * 0.36, 0.3 * b.torso, 0.06), { frames: 8 * q });
    a.hand(first, T(15), this.pointOf(k1 * 0.52, 0.62 * b.torso, 0.1), { frames: 13 * q });
    a.hand(second, T(12), this.pointOf(k1 * b.chest * 1.15, b.shoulder * 0.98, 0.16), { frames: 14 * q });
    this.sleeves[first].go(T(9), T(27), 1, 'inOut');
    a.lookAt({ right: k1 * 0.42, up: 0.45 * b.torso, forward: 0.1 }, T(2));
    a.pulse('twist', T(8), -0.22 * k1, 10 * q, 8 * q, 12 * q).pulse('lean', T(8), 0.08, 8 * q, 8 * q, 12 * q);
    this.letGo(T(27), 6, (g) => g.side === second);
    // The rest swings round behind the back to the other side.
    const swing: Where = (f, p) => {
      const F = torsoFrame(p);
      const u = ramp(f, T(25), T(38));
      // From the side of the first arm, past the back.
      const angle = lerp(k1 * -1.9, k1 * -4.35, u);
      const r = lerp(0.3, 0.27, u) + b.waist * 0.35;
      const up = b.torso * lerp(0.62, 0.72, u) + 0.05 * Math.sin(Math.PI * u);
      return [0, 1, 2].map((i) => F.at[i] + F.y[i] * up + (F.x[i] * Math.sin(angle) + F.z[i] * Math.cos(angle)) * r) as Vec3;
    };
    this.grip(far, swing, T(24), { in: 6 * q, until: T(39), out: 5 * q, firm: 0.8 });
    this.body.go(T(24), T(56), 1, 'linear');
    // Second arm reaches back into its sleeve.
    a.hand(second, T(29), this.pointOf(k2 * 0.33, 0.42 * b.torso, -0.2), { frames: 10 * q });
    a.hand(second, T(41), this.pointOf(k2 * 0.5, 0.62 * b.torso, 0.1), { frames: 13 * q });
    a.hand(first, T(32), this.pointOf(k1 * 0.3, 0.2 * b.torso, 0.2), { frames: 14 * q });
    this.sleeves[second].go(T(37), T(54), 1, 'inOut');
    a.lookAt({ right: k2 * 0.4, up: 0.2, forward: 0.1 }, T(28));
    a.pulse('twist', T(28), 0.24 * k1, 9 * q, 8 * q, 12 * q).pulse('sway', T(36), 0.06 * k1, 8 * q, 4 * q, 10 * q);
    // A tug at both edges, and it sits.
    for (const [k, s] of [[-1, 'L'], [1, 'R']] as const) {
      a.hand(s, T(54), this.pointOf(k * 0.1, b.torso * 0.62, b.depth + 0.075), { frames: 8 * q });
      a.hand(s, T(63), this.pointOf(k * 0.12, b.torso * 0.5, b.depth + 0.085), { frames: 4 * q, until: T(74), out: 12 });
    }
    a.lookAt(null, T(56));
    a.pulse('squash', T(62), 0.04, 4, 1, 8).pulse('headPitch', T(54), 0.18, 7, 8 * q, 9);
    const end = Math.round(T(66));
    this.letGo(T(50), 5);
    this.wornFrom.push({ t0: end, t1: Infinity });
    a.note('putOn', t, end);
    this.touch();
    return { start: t, end };
  }

  private jacketOff(t: number, first: Side, q: number): Act {
    const a = this.actor;
    const b = a.build;
    const second: Side = first === 'R' ? 'L' : 'R';
    const [k1, k2] = first === 'R' ? [1, -1] : [-1, 1];
    const [near, far] = first === 'R' ? ['right', 'left'] : ['left', 'right'];
    const T = (n: number) => t + n * q;
    this.first = second;
    // Both hands take the edges and open it; the first shoulder comes out, then the arm.
    for (const [k, s] of [[-1, 'L'], [1, 'R']] as const) a.hand(s, T(-9), this.pointOf(k * 0.11, b.torso * 0.66, b.depth + 0.075), { frames: 9 });
    a.hand(second, T(1), this.pointOf(k1 * b.chest * 0.7, b.shoulder * 0.98, 0.17), { frames: 8 * q });
    this.grip(near, second, T(6), { in: 6 * q, until: T(24), out: 5 });
    a.hand(first, T(2), this.pointOf(k1 * 0.42, 0.25 * b.torso, -0.12), { frames: 10 * q });
    a.hand(first, T(18), this.pointOf(k1 * 0.3, 0.34 * b.torso, 0.2), { frames: 10 * q });
    this.sleeves[first].go(T(8), T(24), 0, 'inOut');
    this.body.go(T(5), T(30), 0, 'linear');
    a.hand(second, T(14), this.pointOf(k1 * 0.24, 0.55 * b.torso, 0.02), { frames: 9 * q });
    a.pulse('twist', T(3), 0.25 * k1, 9 * q, 8 * q, 10 * q);
    const swing: Where = (f, p) => {
      const F = torsoFrame(p);
      const u = ramp(f, T(18), T(34));
      const angle = lerp(k1 * 1.9, k1 * 4.2, u);
      const r = 0.24 + b.waist * 0.35;
      const up = b.torso * lerp(0.75, 0.6, u);
      return [0, 1, 2].map((i) => F.at[i] + F.y[i] * up + (F.x[i] * -Math.sin(angle) + F.z[i] * Math.cos(angle)) * r) as Vec3;
    };
    this.grip(near, swing, T(20), { in: 5 * q, until: T(33), out: 5, firm: 0.75 });
    // The free hand pulls the other sleeve off by its shoulder.
    a.hand(first, T(28), this.pointOf(k2 * b.chest * 1.1, b.shoulder * 0.96, 0.17), { frames: 9 * q });
    this.grip(far, first, T(34), { in: 5 * q });
    a.hand(second, T(28), this.pointOf(k2 * 0.42, 0.45 * b.torso, 0.12), { frames: 9 * q });
    a.hand(first, T(39), this.pointOf(k2 * 0.05, 0.62 * b.torso, 0.36), { frames: 14 * q });
    this.sleeves[second].go(T(36), T(51), 0, 'inOut');
    a.pulse('twist', T(34), -0.2 * k1, 8 * q, 8 * q, 10 * q);
    a.hand(second, T(47), this.pointOf(k2 * 0.24, 0.2 * b.torso, 0.14), { frames: 10 * q, until: T(58) });
    a.lookAt({ right: k2 * 0.3, up: 0.6 * b.torso, forward: 0.2 }, T(26)).lookAt(null, T(58));
    const end = Math.round(T(58));
    a.note('takeOff', t, end);
    this.touch();
    return { start: t, end };
  }

  /** Over the head: shirts, jumpers and dresses. */
  private shirtOn(t: number, q: number): Act {
    const a = this.actor;
    const b = a.build;
    const T = (n: number) => t + n * q;
    this.begin(t, this.corners);
    const top = (f: number) => this.above.at(f);
    // Both hands lift it over the head, then draw it down.
    const high = 1.05 * b.torso + b.head * 1.75;
    this.above.go(T(-2), T(-1), -0.2 * b.torso, 'step');
    this.ahead.go(T(-2), T(-1), b.depth + 0.25, 'step');
    this.above.go(T(0), T(14), high, 'inOut');
    this.ahead.go(T(6), T(16), 0, 'inOut');
    this.above.go(T(17), T(40), 0, 'inOut');
    this.over.push({ t0: T(0), t1: T(44) });
    this.body.go(T(0), T(8), 1, 'inOut');
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      const hem = (f: number): Vec3 => a.bodyPoint(f, k * lerp(b.head * 0.9, b.waist * 0.95, ramp(top(f), b.torso, 0)), clamp(b.torso * 0.86 + top(f) * 0.86, b.torso * 0.5, b.torso + b.head * 1.9), 0.13 + this.ahead.at(f));
      a.hand(s, T(0), hem, { frames: 16 * q, until: T(46), out: 12 });
      this.sleeves[s].go(T(26), T(42), 1, 'inOut');
    }
    this.letGo(T(3), 8);
    a.lookAt({ right: 0, up: b.torso + 0.5, forward: 0.4 }, T(4)).lookAt(null, T(26));
    a.pulse('squash', T(6), 0.05, 8, 8, 10).pulse('headPitch', T(40), 0.16, 6, 4, 8);
    const end = Math.round(T(50));
    this.wornFrom.push({ t0: end, t1: Infinity });
    a.note('putOn', t, end);
    this.touch();
    return { start: t, end };
  }
  private shirtOff(t: number, q: number): Act {
    const a = this.actor;
    const b = a.build;
    const T = (n: number) => t + n * q;
    this.over.push({ t0: t, t1: T(44) });
    this.above.go(T(4), T(22), 1.05 * b.torso + b.head * 1.75, 'inOut');
    this.ahead.go(T(21), T(31), b.depth + 0.25, 'inOut');
    this.above.go(T(24), T(38), -0.2 * b.torso, 'inOut');
    this.body.go(T(35), T(43), 0, 'inOut');
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      a.hand(s, T(-8), this.pointOf(k * b.waist * 0.8, 0.06, b.depth + 0.06), { frames: 8 });
      a.hand(s, T(3), (f) => a.bodyPoint(f, k * lerp(b.waist * 0.9, b.head * 0.9, ramp(this.above.at(f), 0, b.torso)), clamp(0.06 + this.above.at(f) * 0.92, 0.06, b.torso + b.head * 1.9), 0.14), { frames: 4 });
      this.sleeves[s].go(T(6), T(20), 0, 'inOut');
      this.grip(s === 'L' ? 'left' : 'right', s, T(24), { in: 14 * q });
      // Over the head they change from the hem to the shoulders, and bring it down before the chest.
      a.hand(s, T(18), (f) => a.bodyPoint(f, k * this.shoulders * 0.48, clamp(0.87 * b.torso + this.above.at(f), 0.6 * b.torso, b.torso + b.head * 1.9), 0.04 + this.ahead.at(f)), { frames: 6 * q });
      a.hand(s, T(38), this.pointOf(k * this.shoulders * 0.5, 0.7 * b.torso, b.depth + 0.27), { frames: 6 * q });
    }
    const end = Math.round(T(44));
    a.note('takeOff', t, end);
    this.touch();
    return { start: t, end };
  }

  private scarfOn(t: number, n: number): Act {
    const a = this.actor;
    const b = a.build;
    const q = n / 34;
    const T = (k: number) => t + k * q;
    this.begin(t, this.corners);
    this.takeHold('L', 'left', T(0));
    this.takeHold('R', 'right', T(0));
    // Up, over the head and down on the neck; then one end goes round.
    for (const [k, s] of [[-1, 'L'], [1, 'R']] as const) {
      a.hand(s, T(0), this.pointOf(k * 0.31, b.torso + b.head * 1.75, 0.16), { frames: 9 * q, ease: 'out' });
      a.hand(s, T(9), this.pointOf(k * 0.27, b.torso * 0.9, 0.03), { frames: 7 * q });
      a.hand(s, T(17), this.pointOf(k * -0.02 + 0.03, b.torso * 0.86, b.depth + 0.12), { frames: 7 * q });
      a.hand(s, T(25), this.pointOf(k * 0.07, b.torso * 0.62, b.depth + 0.09), { frames: 6 * q, until: T(36), out: 10 });
    }
    this.grip('middle', (f, p) => add(p.torsoTop, add(mul(torsoFrame(p).z, -b.depth - 0.04), [0, lerp(b.head * 2.1, -0.02, ramp(f, T(6), T(15), 'inOut')), 0])), T(3), { in: 6 * q, until: T(22), out: 8 * q });
    this.body.go(T(12), T(33), 1, 'linear');
    this.letGo(T(26), 6, (g) => !!g.side);
    a.pulse('headPitch', T(6), 0.2, 6, 4, 8);
    const end = Math.round(T(34));
    this.wornFrom.push({ t0: end, t1: Infinity });
    a.note('putOn', t, end);
    this.touch();
    return { start: t, end };
  }
  private scarfOff(t: number, n: number): Act {
    const a = this.actor;
    const b = a.build;
    const q = n / 26;
    const T = (k: number) => t + k * q;
    // Both hands take it at the neck, lift it over the head and bring it down in front.
    this.over.push({ t0: T(2), t1: T(20) });
    for (const [k, s] of [[-1, 'L'], [1, 'R']] as const) {
      a.hand(s, T(-8), this.pointOf(k * 0.12, b.torso * 0.84, b.depth + 0.06), { frames: 8 });
      this.grip(s === 'L' ? 'left' : 'right', s, T(1), { in: 5 * q });
      a.hand(s, T(2), this.pointOf(k * 0.29, b.torso + b.head * 1.8, 0.14), { frames: 8 * q });
      a.hand(s, T(11), this.pointOf(k * 0.17, b.torso * 0.7, b.depth + 0.25), { frames: 12 * q });
    }
    this.grip('middle', (f, p) => { const u = ramp(f, T(2), T(10)), v = ramp(f, T(10), T(20)); return add(p.torsoTop, add(mul(torsoFrame(p).z, lerp(-b.depth - 0.04, 0.42, v)), [0, lerp(-0.02, b.head * 2.15, u) * (1 - v), 0])); }, T(0), { in: 3, until: T(17), out: 6 * q, fist: false });
    this.body.go(T(1), T(9), 0, 'linear');
    a.pulse('headPitch', T(2), 0.22, 6, 4, 8);
    const end = Math.round(T(26));
    a.note('takeOff', t, end);
    this.touch();
    return { start: t, end };
  }

  private slung = { from: 0, to: 0, k: 1 };
  /** Over the shoulder. Jackets hang there from one hand, a towel or scarf lies half in front and half behind. */
  throwOver(t: number, o: { side?: Side; frames?: number } = {}): Act {
    const a = this.actor;
    const b = a.build;
    const s = o.side ?? 'R';
    const k = s === 'R' ? 1 : -1;
    const q = (o.frames ?? 18) / 18;
    const T = (n: number) => t + n * q;
    const flat = this.kind === 'cloth' || this.kind === 'scarf';
    if (this.kind === 'hat') throw new Error(`throwOver(${t}): a hat does not lie on a shoulder. Use holdUp, putOn or hangOn.`);
    this.begin(t, flat ? this.corners : ['collar'], flat ? undefined : [s]);
    if (!flat) this.takeHold(s, 'collar', T(0), 6);
    else this.takeHold(s, 'middle', T(0), 6);
    this.letGo(T(3), 4, (g) => g.side !== s);
    a.hand(s, T(0), this.pointOf(k * 0.34, b.torso * 0.75, 0.34), { frames: 5 * q });
    a.hand(s, T(5), this.pointOf(k * (b.chest + 0.12), b.torso + 0.2, 0.08), { frames: 6 * q });
    a.hand(s, T(11), flat ? this.pointOf(k * (b.chest * 0.95), b.shoulder + 0.015, b.depth * 0.75 + 0.05) : this.pointOf(k * b.chest * 0.85, b.shoulder + 0.045, b.depth * 0.45), { frames: 6 * q, ease: 'in', until: flat ? T(22) : undefined, out: 12 });
    if (s === 'R') a.releaseHand('L', T(3), 10);
    else a.releaseHand('R', T(3), 10);
    const shoulder: Where = (f, p) => { const F = torsoFrame(p); return [0, 1, 2].map((i) => F.at[i] + F.x[i] * -k * b.chest * 0.82 + F.y[i] * (b.shoulder + 0.035) * F.tall) as Vec3; };
    if (flat) {
      this.grip('across', shoulder, T(12), { in: 6 * q });
      this.letGo(T(17), 4, (g) => !!g.side);
    } else {
      // It swings past the head and hangs down the back, as wide as on a hanger; the hand keeps its collar on the shoulder.
      const [from, to] = [T(3), T(14)];
      const blades: Where = (f, p) => {
        const F = torsoFrame(p);
        const u = ramp(f, from, to);
        const [x, y, z] = [b.chest * 0.62 + 0.24 * Math.sin(Math.PI * u), lerp(b.torso * 0.6, b.shoulder - 0.045, u) + 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.1)), lerp(b.depth + 0.22, -b.depth - 0.05, u)];
        return [0, 1, 2].map((i) => F.at[i] - F.x[i] * k * x * F.fat + F.y[i] * y * F.tall + F.z[i] * z * F.fat) as Vec3;
      };
      this.slung = { from, to, k };
      this.grip('blades', blades, from, { in: 4 * q, firm: 0.8, fist: false });
      // On the way the whole garment, sleeves too, stays in shape. Then it is only led softly and can sway.
      this.grip('all', blades, from, { in: 5 * q, until: T(20), out: 16, firm: 0.62, fist: false });
      this.grip('all', blades, T(14), { in: 6 * q, firm: 0.14, fist: false });
    }
    a.pulse('twist', T(3), -0.2 * k, 6, 3, 9);
    const end = Math.round(T(18));
    a.note('throwOver', t, end);
    this.touch();
    return { start: t, end };
  }

  /** Lay it over the bent forearm. */
  foldOver(t: number, o: { side?: Side; frames?: number } = {}): Act {
    const a = this.actor;
    const b = a.build;
    const s = o.side ?? 'L';
    const other: Side = s === 'L' ? 'R' : 'L';
    const k = s === 'R' ? 1 : -1;
    const q = (o.frames ?? 22) / 22;
    const T = (n: number) => t + n * q;
    if (this.kind === 'hat') throw new Error(`foldOver(${t}): a hat cannot be laid over an arm. Use holdUp or hangOn.`);
    this.begin(t, [this.kind === 'clothes' ? 'collar' : 'middle'], [other]);
    this.takeHold(other, this.kind === 'clothes' ? 'waist' : 'middle', T(0), 6);
    a.hand(s, T(0), this.pointOf(k * -0.02 + k * 0.05, b.torso * 0.42, b.depth + 0.25), { frames: 10 * q });
    a.hand(other, T(0), this.pointOf(k * 0.12, b.torso * 0.82, 0.34), { frames: 9 * q });
    a.hand(other, T(10), this.pointOf(k * 0.14, b.torso * 0.5, 0.26), { frames: 7 * q, until: T(20), out: 12 });
    this.grip('across', (f, p, style) => { const path = armOf(p, s, style); return add(path[Math.round((path.length - 1) * 0.76)], [0, 0.034, 0]); }, T(9), { in: 7 * q, fist: false });
    this.letGo(T(17), 4, (g) => !!g.side);
    const end = Math.round(T(22));
    a.note('foldOver', t, end);
    this.touch();
    return { start: t, end };
  }

  /** Hang it on a hook at a point of the world. The hand brings it there and lets go; it swings and settles. */
  hangOn(hook: Vec3, t: number, o: { side?: Side; frames?: number } = {}): Act {
    const a = this.actor;
    const q = (o.frames ?? 20) / 20;
    const T = (n: number) => t + n * q;
    const s = o.side ?? (a.nearSide(hook, t));
    if (this.kind === 'hat') return this.hatHang(hook, t, s, q);
    const at = this.kind === 'clothes' ? 'collar' : 'middle';
    this.begin(t, [at], [s]);
    this.takeHold(s, at, T(0), 6);
    this.letGo(T(2), 4, (g) => g.side !== s);
    const other: Side = s === 'L' ? 'R' : 'L';
    a.releaseHand(other, T(2), 10);
    a.lookAt(hook, T(-3), { aboard: true });
    a.hand(s, T(0), add(hook, [0, 0.07, 0]), { frames: 11 * q, arc: 0.05 });
    a.hand(s, T(12), hook, { frames: 4 * q, until: T(18), out: 12 });
    this.grip(at, () => hook, T(14), { in: 2, fist: false });
    this.letGo(T(17), 2, (g) => !!g.side);
    a.lookAt(null, T(24));
    const end = Math.round(T(20));
    a.note('hangOn', t, end);
    this.touch();
    return { start: t, end };
  }
  /** Down to the side, in one hand. */
  lower(t: number, o: { side?: Side; frames?: number } = {}): Act {
    const a = this.actor;
    const s = o.side ?? 'R';
    const k = s === 'R' ? 1 : -1;
    const n = o.frames ?? 14;
    if (this.kind === 'hat') return this.hatTo(t, n, { right: k * 0.3, up: 0.02, forward: 0.12 }, 'lower', s);
    const at = this.kind === 'clothes' ? 'collar' : 'middle';
    this.begin(t, [at], [s]);
    this.takeHold(s, at, t, 7);
    const other: Side = s === 'L' ? 'R' : 'L';
    this.letGo(t + 5, 4, (g) => g.side !== s);
    a.releaseHand(other, t + 5, 10);
    a.hand(s, t, this.pointOf(k * 0.36, 0.14, 0.14), { frames: n });
    a.lookAt(null, t + 4);
    a.note('lower', t, t + n);
    return { start: t, end: t + n };
  }
  /** Let go. It falls to the floor and stays there. */
  drop(t: number): Act {
    this.letGo(t, 1);
    this.actor.releaseHand('L', t + 1).releaseHand('R', t + 1);
    this.actor.note('drop', t, t + 14);
    return { start: t, end: t + 14 };
  }

  // ---------------------------------------------------------------- hats

  /** Moves a hat to a place before the body, both hands (or one) at its rim. */
  private hatTo(t: number, n: number, to: { right: number; up: number; forward: number }, name: string, one?: Side): Act {
    const a = this.actor;
    const R = a.build.head;
    // The place is that of the middle of the hat; its own middle sits above the middle of the head.
    const where: HatWhere = (f) => add(a.bodyPoint(f, to.right, to.up, to.forward), [0, -R * 0.75, 0]);
    if (!this.hatKeys.length) {
      // In both hands before the belly, from the first picture.
      this.hatKeys.push({ t0: -1e6, t1: -1e6 + 1, to: (f) => add(a.bodyPoint(f, 0, a.build.torso * 0.3, 0.34), [0, -R * 0.75, 0]), turn: [0.12, 0, 0], arc: 0, on: 0 });
      for (const s of ['L', 'R'] as const) a.handFrom(s, (f) => this.rimAt(f, s));
      this.rimHands.push({ sides: ['L', 'R'], t0: -1e6, t1: t });
    }
    this.hatKeys.push({ t0: t, t1: t + n, to: where, turn: [0.12, 0, 0], arc: 0, on: 0 });
    this.rims(t, one ? n : 3, one);
    a.note(name, t, t + n);
    this.touch();
    return { start: t, end: t + n };
  }
  /** Hands at the rim, wherever the hat is. */
  private rims(t: number, n: number, one?: Side, until?: number): void {
    const a = this.actor;
    for (const s of one ? [one] : (['L', 'R'] as const)) a.hand(s, t, (f) => this.rimAt(f, s), { frames: n, until, out: 12 });
    const before = this.rimHands.some((r) => r.t1 >= t && r.t0 < t);
    for (const r of this.rimHands) r.t1 = Math.min(r.t1, t);
    this.rimHands.push({ sides: one ? [one] : ['L', 'R'], t0: t + (before ? 0 : n * 0.5), t1: until ?? Infinity });
    if (one) a.releaseHand(one === 'L' ? 'R' : 'L', t, 8);
  }
  private rimAt(f: number, s: Side): Vec3 {
    const a = this.actor;
    const yaw = a.chestYaw(f);
    const h = this.hatAt(f, { headCenter: a.headPoint(f), torsoYaw: yaw });
    const k = s === 'R' ? 1 : -1;
    const R = a.build.head * (a.build.headWide ?? 1);
    return add(add(h.at, mul(rightOf(yaw), k * R * 1.08)), add(mul(forwardOf(yaw), R * 0.28), [0, R * 0.5, 0]));
  }
  private hatOn(t: number, n: number): Act {
    const a = this.actor;
    const R = a.build.head;
    if (!this.hatKeys.length) this.hatTo(t, 1, { right: 0, up: a.build.torso * 0.62, forward: 0.36 }, 'holdUp');
    const q = n / 22;
    const head: HatWhere = (_, p) => p.headCenter;
    // Up before the face and over it, then down on the head.
    this.hatKeys.push({ t0: t, t1: t + 12 * q, to: (f, p) => add(p.headCenter, add([0, R * 0.95, 0], mul(forwardOf(p.torsoYaw), R * 0.12))), turn: [-0.22, 0, 0], arc: 0.24, on: 0 });
    this.hatKeys.push({ t0: t + 12 * q, t1: t + 20 * q, to: head, turn: [0, 0, 0], arc: 0, on: 1 });
    this.rims(t, 7, undefined, t + 24 * q);
    a.pulse('headPitch', t + 9 * q, 0.14, 8 * q, 2, 9).pulse('squash', t + 19 * q, -0.03, 2, 0, 7);
    const end = Math.round(t + n);
    this.wornFrom.push({ t0: end, t1: Infinity });
    a.note('putOn', t, end);
    this.touch();
    return { start: t, end };
  }
  private hatOff(t: number, n: number): Act {
    const a = this.actor;
    const R = a.build.head;
    const q = n / 20;
    this.hatKeys.push({ t0: -1e6, t1: -1e6 + 1, to: (_, p) => p.headCenter, turn: [0, 0, 0], arc: 0, on: 1 });
    this.rims(t - 8, 8);
    this.hatKeys.push({ t0: t, t1: t + 8 * q, to: (_, p) => add(p.headCenter, add([0, R * 0.95, 0], mul(forwardOf(p.torsoYaw), R * 0.15))), turn: [-0.2, 0, 0], arc: 0, on: 0 });
    this.hatKeys.push({ t0: t + 8 * q, t1: t + 20 * q, to: (f) => add(a.bodyPoint(f, 0, a.build.torso * 0.5, 0.36), [0, -R * 0.75, 0]), turn: [0.12, 0, 0], arc: 0.2, on: 0 });
    const end = Math.round(t + n);
    a.note('takeOff', t, end);
    this.touch();
    return { start: t, end };
  }
  /** Knocked, shot or blown off the head: it turns over once in the air and lies on the ground. `v` is its speed in metres a frame. */
  flyOff(t: number, v: Vec3 = [0.05, 0.06, 0]): Act {
    if (this.kind !== 'hat') throw new Error(`held: flyOff is for hats, and "${this.name}" is not one.`);
    const a = this.actor;
    const R = a.build.head;
    const from = a.headPoint(t);
    const low = (x: number, z: number) => a.groundAt(x, z) - R * 0.42;
    const g = 0.0034;
    let n = 1;
    while (n < 90 && from[1] + v[1] * n - g * n * n > low(from[0] + v[0] * n, from[2] + v[2] * n)) n++;
    const way: HatWhere = (f) => { const u = clamp(f - t, 0, n); const s = u + (1 - Math.exp(-Math.max(0, f - t - n) / 4)) * 2.5; const [x, z] = [from[0] + v[0] * s, from[2] + v[2] * s]; const hop = f - t - n; return [x, Math.max(low(x, z), from[1] + v[1] * u - g * u * u) + (hop > 0 && hop < 6 ? 0.004 * hop * (6 - hop) : 0), z]; };
    this.hatKeys.push({ t0: -1e6, t1: -1e6 + 1, to: (_, p) => p.headCenter, turn: [0, 0, 0], arc: 0, on: 1 }, { t0: t, t1: t + 1, to: way, turn: [0, 0, 0], arc: 0, on: 0 }, { t0: t + 1, t1: t + n + 3, to: way, turn: [0.08, 0, -Math.PI * 2], arc: 0, on: 0 });
    this.wornFrom.push({ t0: -Infinity, t1: t });
    a.note('drop', t, t + n);
    this.touch();
    return { start: t, end: t + n + 6 };
  }
  private hatHang(hook: Vec3, t: number, s: Side, q: number): Act {
    const a = this.actor;
    const R = a.build.head;
    if (!this.hatKeys.length) this.hatTo(t, 1, { right: 0, up: a.build.torso * 0.62, forward: 0.36 }, 'holdUp');
    // The hook goes under the crown.
    this.hatKeys.push({ t0: t, t1: t + 12 * q, to: () => add(hook, [0, -R * 0.72, 0]), turn: [0.18, 0, 0], arc: 0.06, on: 0 });
    this.rims(t, 5, s, t + 14 * q);
    a.lookAt(hook, t - 3, { aboard: true }).lookAt(null, t + 20 * q);
    const end = Math.round(t + 18 * q);
    a.note('hangOn', t, end);
    this.touch();
    return { start: t, end };
  }
  /** Where a hat is: the middle of the head it would sit on, and its turn against the head. */
  hatAt(f: number, p: Pick<Pose, 'headCenter' | 'torsoYaw'> = this.actor.pose(f)): Hat {
    let at: Vec3 | undefined;
    let turn: Vec3 = [0, 0, 0];
    let on = 0;
    for (const k of this.hatKeys) {
      if (f < k.t0 && at) break;
      const w = k.t1 <= k.t0 + 1 ? 1 : ramp(f, k.t0, k.t1);
      const to = k.to(f, p);
      at = at ? add(lerp3(at, to, w), [0, k.arc * Math.sin(Math.PI * w), 0]) : to;
      turn = lerp3(turn, k.turn, w);
      on = lerp(on, k.on, w);
    }
    return { at: at ?? p.headCenter, turn, on };
  }

  // ---------------------------------------------------------------- the cloth itself

  /** Sleeves of this garment by itself, not those of the shirt under it. */
  get sleeve(): LimbCloth | undefined {
    if (!this.entry || this.kind !== 'clothes') return undefined;
    return (this.own ??= dressedArt(mergeDesign({ ...this.actor.look, wear: undefined }, { wear: [{ ...this.entry }] }, 'held'))).sleeves;
  }
  private own?: Art;
  private makePattern(): Pattern {
    const b = this.actor.build;
    if (this.kind === 'cloth') {
      const color = this.piece!.color ?? TOWELS[this.name]?.color ?? '#f2efe6';
      return rectangle(...this.size, color, this.piece!.lining ?? color);
    }
    if (this.kind === 'scarf') return scarf(this.look, b, this.name);
    const shirt = dressedArt(dressing(this.actor.look, this.entry!, false)).sleeves;
    return garment(this.look, b, { ...this.actor.look.art, sleeves: this.sleeve }, this.name, this.opening, shirt ? SLEEVE * (shirt.wide ?? 1) * 1.04 + 0.004 : 0);
  }
  /** Points of the cloth that a name stands for. */
  private pick(p: Pattern, at: string): number[] {
    const s = p.sheet;
    if (!s) {
      const n = p.cloth.n;
      return at === 'left' ? [Math.round(n * 0.2)] : at === 'right' ? [Math.round(n * 0.8)] : at === 'across' ? [Math.round(n / 2) - 1, Math.round(n / 2), Math.round(n / 2) + 1] : [Math.round(n / 2)];
    }
    const id = (i: number, j: number) => j * s.nu + i;
    if (!s.az.length) {
      const [r, c] = [s.nv - 1, Math.floor(s.nu / 2)];
      if (at === 'left') return [id(s.nu - 1, r)];
      if (at === 'right') return [id(0, r)];
      if (at === 'across') return Array.from({ length: s.nu }, (_, i) => id(i, Math.round(s.nv * 0.52)));
      return [id(c, r)];
    }
    const near = (az: number, h: number) => {
      let [best, d] = [0, 9];
      for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) { const e = Math.abs(Math.atan2(Math.sin(s.az[i] - az), Math.cos(s.az[i] - az))) + Math.abs(s.h[j] - h) * 3; if (e < d) [best, d] = [id(i, j), e]; }
      return best;
    };
    if (at === 'left') return [near(1.45, 0.87)];
    if (at === 'right') return [near(-1.45, 0.87)];
    if (at === 'across') return [near(Math.PI, 0.45), near(2.3, 0.45), near(-2.3, 0.45)];
    if (at === 'yoke') return [near(Math.PI, 0.7), near(2.5, 0.7), near(-2.5, 0.7)];
    if (at === 'all') return Array.from({ length: p.cloth.n }, (_, i) => i);
    if (at === 'blades') return [near(Math.PI, 0.62), near(2.4, 0.62), near(-2.4, 0.62), near(1.9, 0.72), near(-1.9, 0.72)];
    if (at === 'waist') return [near(Math.PI, 0.45)];
    return [near(Math.PI, 0.94)];
  }

  private stages(): { from: number; to: number }[] {
    // While it is worn there is nothing to simulate.
    const out: { from: number; to: number }[] = [];
    let at = this.wornAtStart ? NaN : this.born;
    for (const w of this.wornFrom) {
      if (!Number.isNaN(at) && w.t0 > at) out.push({ from: at, to: w.t0 });
      at = w.t1;
    }
    if (Number.isFinite(at)) out.push({ from: at, to: Infinity });
    return out;
  }
  private simFor(f: number, style: Style): { sim: Simulation; pattern: Pattern } {
    let list = this.sims.get(style);
    if (!list) this.sims.set(style, (list = this.stages().map((s) => ({ ...s, pattern: this.makePattern(), sim: undefined as never }))));
    const e = list.find((s) => f >= s.from && f <= s.to) ?? list[list.length - 1];
    e.sim ??= this.simulate(e.pattern, e.from, style);
    return e;
  }

  private simulate(p: Pattern, start: number, style: Style): Simulation {
    const n = p.cloth.n;
    const points = new Map<string, number[]>();
    const { to, firm } = { to: new Float64Array(n * 3), firm: new Float64Array(n) };
    const order = p.sheet?.az.length ? p.sheet.az.map((az) => this.delay(az)) : [];
    const hold = (f: number): Hold => {
      const pose = this.actor.pose(f);
      to.fill(0);
      firm.fill(0);
      const pull = (i: number, q: Vec3, w: number) => {
        if (w <= 0) return;
        const all = firm[i] + w;
        for (let k = 0; k < 3; k++) to[i * 3 + k] = (to[i * 3 + k] * firm[i] + q[k] * w) / all;
        firm[i] = all;
      };
      // The body it is put on.
      const on = clamp(this.body.at(f), 0, 1);
      if (on > 0 && p.cloth.n) this.dressed(p, pose, f, on, order, style, pull);
      for (const t of p.tubes) if (t.side) {
        const go = clamp(this.sleeves[t.side].at(f), 0, 1);
        if (go <= 0 || this.overHead(f)) continue;
        const path = armOf(pose, t.side, style, this.actor.look.art?.limb ?? 1);
        const m = path.length - 1;
        for (let i = 0; i < t.n; i++) {
          // It slides from the hand up to the shoulder. What the hand has not reached yet hangs free.
          const s = (1 - go) * 1.03 + (t.reach! * i) / (t.n - 1);
          const x = clamp(s, 0, 1) * m;
          const k = Math.min(m - 1, Math.floor(x));
          const w = clamp(1 - (s - 1) * 14, 0, 1) * ramp(go, 0, 0.12);
          if (w > 0) pull(t.first + i, lerp3(path[k], path[k + 1], x - k), w >= 0.999 && go >= 0.12 ? 1 : w * 0.9);
        }
      }
      const kept = new Set<number>();
      // Hands first: what they hold firmly nothing else can pull away.
      for (const g of [...this.grips].sort((a, b) => (b.side ? 1 : 0) - (a.side ? 1 : 0))) {
        const w = g.firm * (g.t0 < -1e5 ? 1 : ramp(f, g.t0, g.t0 + g.in)) * (Number.isFinite(g.t1) ? 1 - ramp(f, g.t1, g.t1 + g.out) : 1);
        if (w <= 0) continue;
        let list = points.get(g.at);
        if (!list) points.set(g.at, (list = this.pick(p, g.at)));
        const q = g.to(f, pose, style);
        const spread = list.length > 1 ? this.along(list, p, pose, g.at) : undefined;
        list.forEach((i, j) => {
          if (kept.has(i)) return;
          const v = spread ? add(q, spread[j]) : q;
          if (w >= 0.999) { firm[i] = 0; pull(i, v, 1); kept.add(i); } else pull(i, v, w * w * 1.2);
        });
      }
      for (let i = 0; i < n; i++) firm[i] = Math.min(1, firm[i]);
      // While it is being put on, the body gives it its shape.
      const busy = on > 0 || this.sleeves.L.at(f) > 0 || this.sleeves.R.at(f) > 0;
      const left = p.sheet?.az.length && !busy ? this.facing(p, pose, f) : undefined;
      return { to, firm, front: left, floor: pose.root[1], wind: this.o.wind, push: outOf(pose, { style, head: !this.overHead(f), arms: this.arms(f) }) };
    };
    // The first shape: as worn when it is taken off, otherwise hanging from where it is held.
    const first = new Float64Array(n * 3);
    const h0 = hold(start);
    const held = Array.from({ length: n }, (_, i) => i).filter((i) => h0.firm[i] > 0.5);
    const pose = this.actor.pose(start);
    if (held.length > n * 0.6) {
      for (let i = 0; i < n * 3; i++) first[i] = h0.to[i];
      return new Simulation(p.cloth, start, first, hold);
    }
    const F = torsoFrame(pose);
    const anchor = held[0] ?? 0;
    const at: Vec3 = held.length ? [0, 1, 2].map((k) => held.reduce((m, i) => m + h0.to[i * 3 + k], 0) / held.length) as Vec3 : add(pose.hips, mul(F.z, 0.4));
    const c: Vec3 = held.length ? [0, 1, 2].map((k) => held.reduce((m, i) => m + p.cloth.rest[i * 3 + k], 0) / held.length) as Vec3 : [0, 1, 2].map((k) => p.cloth.rest[anchor * 3 + k]) as Vec3;
    const f = forwardOf(pose.yaw);
    const x: Vec3 = [f[2], 0, -f[0]];
    for (let i = 0; i < n; i++) {
      const q = sub([p.cloth.rest[i * 3], p.cloth.rest[i * 3 + 1], p.cloth.rest[i * 3 + 2]], c);
      for (let k = 0; k < 3; k++) first[i * 3 + k] = at[k] + x[k] * q[0] + (k === 1 ? q[1] : 0) + f[k] * q[2];
    }
    return new Simulation(p.cloth, start, first, hold, { settle: 45 });
  }

  /** The points of a line of cloth that lies over a shoulder or arm, beside one another. */
  private along(list: number[], p: Pattern, pose: Pose, at: string): Vec3[] {
    const r = p.cloth.rest;
    const mid = (list.length - 1) / 2;
    const F = torsoFrame(pose);
    if (at === 'across' && p.sheet?.az.length === 0) {
      // Gathered a little: over a shoulder, from the neck outward.
      const wide = Math.abs(r[list[list.length - 1] * 3] - r[list[0] * 3]);
      const dir = this.lies(pose);
      return list.map((_, i) => { const u = (i - mid) / Math.max(1, mid); return add(mul(dir, u * Math.min(wide / 2, 0.075)), mul(F.z, 0.014 * Math.sin(i * 2.4))); });
    }
    // The upper back of a jacket keeps its width.
    if (at === 'blades') return list.map((i) => mul(F.x, r[i * 3] * 0.95));
    if (at === 'all') {
      // Flat as on a hanger. Its hem comes after its collar.
      const u = ramp(pose.frame, this.slung.from, this.slung.to + 3);
      const lag = 1.1 * Math.sin(Math.PI * u) * (1 - u * 0.4);
      const tuck = ramp(pose.frame, this.slung.from, this.slung.from + 5) * (1 - ramp(pose.frame, this.slung.to, this.slung.to + 6));
      const top = beanOf(pose.build).spot(0, 0.62)[1];
      const sheet = p.sheet!.nu * p.sheet!.nv;
      return list.map((i) => {
        const down = top - r[i * 3 + 1];
        // The sleeve beside the head is drawn in, or it would catch on the body.
        const x = r[i * 3] * (i < sheet ? 0.95 : r[i * 3] * this.slung.k > 0 ? 1.12 - 0.95 * tuck : 1.12);
        const z = i < sheet ? r[i * 3 + 2] * 0.3 + 0.02 : -0.012;
        return add(add(mul(F.x, x), mul(F.y, -down * Math.cos(lag))), mul(F.z, z + Math.max(0, down) * Math.sin(lag)));
      });
    }
    return list.map(() => [0, 0, 0]);
  }
  /** Direction of the edge the cloth lies over: along the shoulder, or along the forearm. */
  private lies(pose: Pose): Vec3 {
    const over = [...this.grips].reverse().find((g) => g.at === 'across' && g.t0 <= pose.frame + 1);
    if (!over) return torsoFrame(pose).x;
    const q = over.to(pose.frame, pose, '2d');
    for (const l of [pose.armL, pose.armR]) { const d = sub(l.end, l.mid); const near = Math.min(...[0.3, 0.5, 0.7].map((t) => Math.hypot(...sub(lerp3(l.mid, l.end, t), q)))); if (near < 0.09) return norm(d); }
    return torsoFrame(pose).x;
  }
  private arms(f: number): Side[] {
    // Cloth touches the arms only when it hangs over them.
    return this.grips.some((g) => g.at === 'across' && f >= g.t0 && f < g.t1) && !this.over.length ? ['L', 'R'] : [];
  }
  private overHead(f: number): boolean {
    return this.over.some((o) => f >= o.t0 && f <= o.t1);
  }
  /** When each column takes to the body: from the first shoulder over the back to the other, the front edges last. 0 to 1. */
  private delay(az: number): number {
    const k = this.first === 'R' ? -1 : 1;
    // Angle from the first shoulder, going round the back.
    let a = (az - (k * Math.PI) / 2) * k;
    a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return a <= Math.PI ? 0.55 * (a / Math.PI) : a > Math.PI * 1.5 ? 0.5 : 0.75;
  }
  /** Where the front of a garment looks that hangs from the hands: across the line between its shoulders. */
  private facing(p: Pattern, pose: Pose, f: number): Vec3 {
    const s = p.sheet!;
    const grips = this.grips.filter((g) => (g.at === 'left' || g.at === 'right') && f >= g.t0 && f <= g.t1);
    const [l, r] = [grips.find((g) => g.at === 'left'), grips.find((g) => g.at === 'right')];
    const ahead = forwardOf(pose.torsoYaw);
    void s;
    if (!l || !r) return ahead;
    const d = sub(l.to(f, pose, '2d'), r.to(f, pose, '2d'));
    const n = cross(norm([d[0], 0, d[2]]), [0, 1, 0]);
    return Math.hypot(...n) < 0.5 ? ahead : norm(n);
  }

  /** Pulls the cloth to its place on the body. */
  private dressed(p: Pattern, pose: Pose, f: number, on: number, order: number[], style: Style, pull: (i: number, q: Vec3, w: number) => void): void {
    const b = this.actor.build;
    const F = torsoFrame(pose);
    const body = onBody(pose, F);
    const c = p.cloth;
    if (this.kind === 'scarf') {
      const line = scarfLine(beanOf(b), (this.entry!.length as number | undefined) ?? 0.52);
      const t = p.tubes[0];
      for (let i = 0; i < t.n; i++) {
        const u = i / (t.n - 1);
        // The nape first, then both ways round.
        const late = Math.abs(u - 0.27) / 0.73;
        const w = clamp((on * 1.4 - late) / 0.4, 0, 1);
        pull(t.first + i, body(line(u)), w * w * (3 - 2 * w));
      }
      return;
    }
    const s = p.sheet!;
    const B = beanOf(b);
    const over = this.overHead(f);
    const up = over ? this.above.at(f) : 0;
    const fore = over ? this.ahead.at(f) : 0;
    const R = b.head * Math.max(b.headWide ?? 1, 1);
    for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) {
      const k = j * s.nu + i;
      const q: Vec3 = [c.rest[k * 3], c.rest[k * 3 + 1], c.rest[k * 3 + 2]];
      if (s.h[0] >= 0 && j < HEM.length) {
        // Without tails the hem goes round the lower edge of the body, as worn shirts do.
        const e = B.spot(s.az[i], Math.max(0.004, s.h[j]), 0.003);
        const w = clamp(1 - Math.abs(up) / 0.06, 0, 1) * clamp(1 - fore / 0.06, 0, 1);
        q[0] += (e[0] - q[0]) * w;
        q[1] += (e[1] - 0.003 * (1 - j / HEM.length) - q[1]) * w;
        q[2] += (e[2] - q[2]) * w;
      }
      if (Math.abs(up) > 1e-4 || fore > 1e-4) {
        // Lifted, and wide enough for the head where it passes it.
        const y = q[1] + up;
        const e = (y - b.torso - b.head * 0.84) / (R * 1.04);
        // Just below the head the cloth is still pulled wide.
        const skirt = e <= -0.6 ? 0.8 * clamp(1 - (-0.6 - e) * 1.1, 0, 1) : Math.sqrt(Math.max(0, 1 - e * e));
        const need = skirt * R * 1.05 * clamp(1 - fore / 0.12, 0, 1);
        const d = Math.hypot(q[0], q[2]) || 1;
        // The neck of the shirt slides over the head softly, not in one step.
        const wide = Math.max(d, need);
        const lifted: Vec3 = [(q[0] / d) * wide, y, (q[2] / d) * wide + fore];
        const at = [0, 1, 2].map((n) => F.at[n] + F.x[n] * lifted[0] * F.fat + F.y[n] * lifted[1] * F.tall + F.z[n] * lifted[2] * F.fat) as Vec3;
        pull(k, y < -0.04 && fore < 0.01 ? body(lifted) : at, on > 0.97 ? 1 : on * 0.92);
        continue;
      }
      const w = over ? on : clamp((on * 1.25 - order[i]) / 0.25, 0, 1);
      pull(k, body(q), w * w * (3 - 2 * w));
    }
    if (over) for (const t of p.tubes) {
      // Sleeves come down with it and take the arms on the way.
      const go = clamp(this.sleeves[t.side!].at(f), 0, 1);
      const path = armOf(pose, t.side!, style, this.actor.look.art?.limb ?? 1);
      const m = path.length - 1;
      const k = t.side === 'L' ? 1 : -1;
      const top = body([k * b.chest * 0.95, b.shoulder + up, fore]);
      for (let i = 0; i < t.n; i++) {
        const x = ((t.reach! * i) / (t.n - 1)) * m;
        const n = Math.min(m - 1, Math.floor(x));
        const own = lerp3(path[n], path[n + 1], x - n);
        if (i === 0 && go < 1) pull(t.first, lerp3(top, own, go), 0.9 * on);
        else pull(t.first + i, own, go * go);
      }
    }
  }

  /** The way out of the chest at an angle round the body, in the world. */
  outAt(f: number, az: number): Vec3 {
    const F = torsoFrame(this.actor.pose(f));
    return add(mul(F.x, Math.sin(az)), mul(F.z, Math.cos(az)));
  }
  /** The cloth on a frame: its pattern, every point, and which hands hold it. */
  at(f: number, style: Style): { pattern: Pattern; x: Float32Array; worn: number; inside: Record<Side, number>; fists: Side[] } {
    const { sim, pattern } = this.simFor(f, style);
    const on = clamp(this.body.at(f), 0, 1);
    const fists = [...new Set(this.grips.filter((g) => g.fist && g.side && f >= g.t0 + g.in * 0.5 && f <= g.t1 + 1).map((g) => g.side!))];
    return { pattern, x: sim.at(f), worn: this.kind === 'scarf' ? on : on * Math.min(1, this.sleeves.L.at(f), this.sleeves.R.at(f)), inside: { L: clamp(this.sleeves.L.at(f), 0, 1), R: clamp(this.sleeves.R.at(f), 0, 1) }, fists };
  }
  /** The sculpted collar, buttons and tails of a garment. */
  detailMesh(p: Pattern, coarse: boolean) {
    return partSculpt(p.details!.part, this.actor.build, coarse)?.mesh();
  }
  /** Paints this garment alone, as it looks when it is worn. */
  paint(ctx: CanvasRenderingContext2D, art: Art): void {
    paintOutfit(ctx, this.look, this.actor.build, art, this.name);
  }
  /** The place held by a hand, and how far the cloth is from it. For checks. */
  misses(f: number, style: Style): number {
    const { x, pattern } = this.at(f, style);
    const pose = this.actor.pose(f);
    let worst = 0;
    for (const g of this.grips) {
      if (!g.side || f < g.t0 + g.in + 3 || f > g.t1) continue;
      const i = this.pick(pattern, g.at)[0];
      worst = Math.max(worst, Math.hypot(...sub([x[i * 3], x[i * 3 + 1], x[i * 3 + 2]], g.to(f, pose, style))));
    }
    return worst;
  }
  /** Hands at the rim of a hat. */
  fistsAt(f: number): Side[] {
    return (['L', 'R'] as const).filter((s) => this.rimHands.some((r) => r.sides.includes(s) && f >= r.t0 && f < r.t1));
  }
  /** How far the cloth is from where it lies when it is worn, at most, in metres. For checks. */
  offBody(f: number, style: Style): number {
    const { x, pattern } = this.at(f, style);
    const pose = this.actor.pose(f);
    let worst = 0;
    const far = (i: number, q: Vec3) => { worst = Math.max(worst, Math.hypot(x[i * 3] - q[0], x[i * 3 + 1] - q[1], x[i * 3 + 2] - q[2])); };
    this.dressed(pattern, pose, f, 1, pattern.sheet?.az.map(() => 0) ?? [], style, (i, q) => far(i, q));
    for (const t of pattern.tubes) if (t.side) {
      const path = armOf(pose, t.side, style, this.actor.look.art?.limb ?? 1);
      for (let i = 0; i < t.n; i++) { const u = ((t.reach! * i) / (t.n - 1)) * (path.length - 1); const k = Math.min(path.length - 2, Math.floor(u)); far(t.first + i, lerp3(path[k], path[k + 1], u - k)); }
    }
    return worst;
  }
  /** The design of the wearer with or without this piece. */
  dressOf(base: Look, f: number, on = this.isWorn(f)): Look {
    if (!this.entry) return base;
    return dressing(base, this.entry, on);
  }
}

const looks = new WeakMap<Look, Map<string, Look>>();
/** A design with a piece put on or taken off, the same object every time. */
function dressing(base: Look, entry: Wear, on: boolean): Look {
  let m = looks.get(base);
  if (!m) looks.set(base, (m = new Map()));
  const key = `${on}|${JSON.stringify(entry)}`;
  let v = m.get(key);
  if (!v) {
    // Under a shirt that comes off there is a white vest.
    const bare = custom('wear', entry.style)?.slot === 'torso' ? { outfit: { style: 'plain', color: '#f1ede2' } } : {};
    const has = base.wear?.some((w) => w.style === entry.style) || base.hat?.style === entry.style;
    v = on ? (has ? base : mergeDesign(base, { wear: [{ ...entry }] }, 'held')) : has ? mergeDesign(base, { ...bare, wear: [{ style: entry.style, remove: true }] }, 'held') : base;
    m.set(key, v);
  }
  return v;
}

/** Give an actor a piece of clothing or cloth to handle. Name something from the design, anything from the wardrobe, or `{ cloth: 'towel' }`. */
export const held = (actor: Actor, what: string | Wear | ClothPiece, o?: HeldOptions): Held => new Held(actor, what, o);
