/**
 * Creature: the base of every animal. Like an actor, it takes commands with frame numbers and gives a full pose for any frame.
 * Footsteps are planned first: a foot on the ground never moves, the body travels over it.
 */
import { DEFAULT_BUILD } from '../design.ts';
import { EXPRESSIONS, isSomebody, POSES, type Actor, type Expression, type Somebody } from '../actor.ts';
import { nearest } from '../custom.ts';
import { add, clamp, dist, EASE, forwardOf, lerp, lerp3, mul, norm, pushed, ramp, rightOf, sub, wrapPi, type EaseName, type Vec3 } from '../math.ts';
import type { Being } from '../bodies.ts';
import { bumpInto, type Bump, type BumpOptions } from '../bump.ts';
import { freeGoal, join, letTouch, round, type Company } from '../company.ts';
import { animalLife, joined, smallLooks, type Extra, type Feeling, type Matter, type Plan } from '../life.ts';
import { mergeAnimal, young, type AnimalChanges, type AnimalDesign, type AnimalFaceState, type FinishedAnimal } from './design.ts';
import { ANIMAL_GAITS, LEGS, mixGaits, type AnimalGait, type AnimalGaitName, type LegName } from './gaits.ts';
import { gearNames, gearOf, trunkAt } from './gear.ts';
import { skinAt, stationAt, type AnimalPose } from './pose.ts';
import { onHead } from './skin.ts';
import { rideOn, riderAt, type Ride, type RideOptions } from './ride.ts';
import { makePace, makeWay, paceAt, speedAt, type P2, type Pace, type Way } from './track.ts';

/** Every channel can be keyed directly. Angles are radians, distances are metres of a grown animal. */
export const ANIMAL_CHANNELS = {
  /** Rise of the neck, turn to its left; nose down, head to its left, head tilted to its left. */
  neck: 0, side: 0, face: 0, turn: 0, tilt: 0,
  /** Lower the forehand and the hindquarters (below zero lifts them), and which end keeps its place: 0 the hips, 1 the withers. */
  front: 0, hind: 0, anchor: 0.5,
  roll: 0, bend: 0, arch: 0, lift: 0, shift: 0, aside: 0,
  /** Ears back (up to 1), and out. Tail up, to its left, and wagging (how wide). */
  ears: 0, earOut: 0, tail: 0, tailSide: 0, wag: 0,
  jaw: 0, brow: 0, browTilt: 0, gazeX: 0, gazeY: 0, sweat: 0, breath: 1,
  /** Shaking of the whole skin, as after a bath. */
  shake: 0,
  /** Wings open (1), and beating (how wide). */
  wings: 0, flap: 0,
} as const;
export type AnimalChannel = keyof typeof ANIMAL_CHANNELS;

export type AnimalMood = 'calm' | 'happy' | 'proud' | 'curious' | 'angry' | 'scared' | 'sad' | 'sleepy' | 'playful' | 'hurt' | 'shocked' | 'hungry' | 'sly' | (string & {});
/** Mood of an animal: the face of the people, with the ears, the tail and the neck, which say more. */
export const ANIMAL_MOODS: Record<string, { face: Expression; ears: number; earOut?: number; tail: number; neck: number; brow?: number; tilt?: number; /** Mouth open, in radians. */ jaw?: number }> = {
  calm: { face: 'neutral', ears: 0, tail: 0, neck: 0 },
  happy: { face: 'happy', ears: -0.15, tail: 0.25, neck: 0.06 },
  proud: { face: 'smug', ears: -0.25, tail: 0.35, neck: 0.22 },
  curious: { face: 'curious', ears: -0.35, tail: 0.1, neck: 0.12 },
  angry: { face: 'angry', ears: 1, tail: -0.1, neck: -0.12 },
  scared: { face: 'shock', ears: 0.55, earOut: 0.3, tail: -0.35, neck: 0.2 },
  sad: { face: 'sad', ears: 0.45, earOut: 0.45, tail: -0.2, neck: -0.3 },
  sleepy: { face: 'bored', ears: 0.2, earOut: 0.5, tail: -0.1, neck: -0.28 },
  playful: { face: 'smile', ears: -0.3, tail: 0.5, neck: 0.05 },
  hurt: { face: 'dizzy', ears: 0.6, earOut: 0.4, tail: -0.25, neck: -0.2 },
  shocked: { face: 'shock', ears: -0.4, tail: 0.3, neck: 0.25, jaw: 0.42 },
  hungry: { face: 'smile', ears: -0.35, tail: 0.2, neck: -0.05, jaw: 0.16 },
  sly: { face: 'smug', ears: 0.35, tail: 0.05, neck: -0.14 },
};
export function defineAnimalMood(name: string, m: Partial<(typeof ANIMAL_MOODS)[string]>): string {
  ANIMAL_MOODS[name] = { ...ANIMAL_MOODS.calm, ...m };
  return name;
}

export type Point = Vec3 | ((f: number) => Vec3) | Somebody;
interface Key { t: number; v: number; ease: EaseName }
interface Pulse { ch: AnimalChannel; t: number; v: number; in: number; hold: number; out: number; ease: EaseName }
export interface Footfall { leg: LegName; lift: number; land: number; at: Vec3; yaw: number; /** Extra height, for jumps. */ high: number }
interface Go { kind: 'go'; t0: number; t1: number; way: Way; pace: Pace; gait: AnimalGait; name: string; speed: number; jumps: Jump[]; next?: Go; prev?: Go }
interface Jump { s: number; long: number; high: number; t0: number; t1: number }
interface Turn { kind: 'turn'; t0: number; t1: number; at: P2; from: number; to: number }
interface Leap { kind: 'leap'; t0: number; t1: number; go: number; land: number; a: P2; b: P2; from: number; to: number; y0: number; y1: number; top: number }
/** Through the air: `pos` is where the feet would stand, also after landing on something that moves, such as a hand. */
export interface Fly { kind: 'fly'; t0: number; t1: number; pos: (t: number) => Vec3; yaw: (t: number) => number; /** Still in the air at its end, circling. */ open?: boolean; perch: boolean }
type Move = Go | Turn | Leap | Fly;
/** A foot that leaves its place for a while: `at` is in the frame of its end of the body, or in the world. */
export interface FreeFoot { leg: LegName; t: number; in: number; until: number; out: number; /** Left, up and forward from below the joint, in metres of a grown animal; `y` is the height above the ground. */ at: (f: number) => Vec3; pitch: number; world?: boolean }
interface Reach { t: number; in: number; until: number; out: number; at: (f: number) => Vec3 }
export const SPOTS = ['neck', 'shoulder', 'back', 'flank', 'rump', 'belly', 'udder', 'chest', 'forehead', 'cheek', 'muzzle', 'tail'] as const;
export type AnimalSpot = (typeof SPOTS)[number];
/** One time of a foot on the ground: from the frame it touches until the frame it leaves. */
export interface AnimalStep { leg: LegName; frame: number; until: number; at: Vec3; dir: Vec3; load: number; size: [halfLength: number, halfWidth: number]; kind: string }
export type AnimalSound = { frame: number; kind: string; until: number };

export interface AnimalOptions {
  at?: [number, number]; facing?: number; seed?: number;
  /** Changes to the look: `{ coat: { color: '#f4efe6' }, wear: ['bell'] }`, or a finished design. */
  look?: AnimalChanges;
  /** Short ways to say the most common changes. */
  size?: number; wear?: AnimalChanges['wear'];
  /** A named coat of this kind ('bay'), or a colour. */
  coat?: string;
  /** 0 is newborn, 1 grown. */
  age?: number;
  mood?: AnimalMood;
  /** Height of the ground. */
  ground?: (x: number, z: number) => number;
  style?: '2d' | '3d';
  /** No small life of its own: no flicking ears, no swishing tail. */
  still?: boolean;
}

export type AnimalClass<T extends Creature = Creature> = (new (o?: AnimalOptions) => T) & { design?: AnimalChanges; coats?: Record<string, AnimalChanges['coat']> };

/** The design of a class: that of its parents first, then its own changes. */
export function animalDesign(type: { name: string; design?: AnimalChanges }): FinishedAnimal {
  const chain: AnimalChanges[] = [];
  for (let c = type as { name: string; design?: AnimalChanges } | null; c && c !== Function.prototype; c = Object.getPrototypeOf(c)) if (Object.hasOwn(c, 'design') && c.design) {
    chain.unshift(c.design);
    // A finished design stands for itself: what it took off (`horns: null`) must not come back from a parent.
    if (typeof (c.design as { extend?: unknown }).extend === 'function') break;
  }
  let d = mergeAnimal({} as AnimalDesign, chain[0] ?? {}, type.name);
  for (const c of chain.slice(1)) d = mergeAnimal(d, c, `${type.name}.design`);
  if (!d.build) throw new Error(`${type.name}: this class has no build. Extend a kind such as Horse, or give it a full design.`);
  return d;
}

const G = (9.8 / 900) * 0.8;
/** Places round a point, evenly spread, for feeling the ground below a part of the body. */
const AROUND = Array.from({ length: 22 }, (_, i) => [Math.sin(i * 2.399963) * 0.46 * Math.sqrt((i + 1) / 22), Math.cos(i * 2.399963) * 0.46 * Math.sqrt((i + 1) / 22)] as const);

/** Where somebody or something holds a small animal: under its body, and the way it looks. */
export interface Hold { from: number; until: number; at: (t: number) => { at: Vec3; yaw: number; pitch?: number; roll?: number } }

export abstract class Creature {
  static design: AnimalChanges | undefined = undefined;
  /** Named coats of this kind, for the option `coat`. */
  static coats: Record<string, AnimalChanges['coat']> | undefined = undefined;

  /** The gaits this kind uses, from slow to fast. */
  gaits: { walk: AnimalGaitName; trot: AnimalGaitName; canter: AnimalGaitName; run: AnimalGaitName } = { walk: 'walk', trot: 'trot', canter: 'canter', run: 'gallop' };
  /** The sound it makes, for the log of sounds. */
  voice = 'call';
  /** 1 is normal, more is livelier. */
  energy = 1;

  readonly look: FinishedAnimal;
  readonly style?: '2d' | '3d';
  readonly size: number;
  readonly log: { t: number; kind: string; until: number }[] = [];
  readonly problems: string[] = [];
  /** Sounds with their frame, for whatever plays them. Hoof beats are in `beats()`. */
  readonly sounds: AnimalSound[] = [];
  background = false;
  /** Everybody who was made in the same `together()`. Null for whoever was made alone: see company.ts. */
  readonly company: Company | null;
  /** People who ride it now or later. Set by `ride()`. */
  readonly riders: { who: Actor; from: number; until: number; seat: number; hands: boolean }[] = [];
  /** The legs of this body, and where each hangs: before or behind the middle, left or right. */
  protected legs: readonly LegName[] = LEGS;
  protected still: boolean;
  protected seed: number;
  protected ground: (x: number, z: number) => number;
  protected flat: boolean;
  private keys: Partial<Record<AnimalChannel, Key[]>> = {};
  private pulses: Partial<Record<AnimalChannel, Pulse[]>> = {};
  private moods: { t: number; m: AnimalMood }[] = [];
  private looks: { t: number; at: ((f: number) => Vec3) | null }[] = [];
  private moves: Move[] = [];
  protected free: FreeFoot[] = [];
  private reaches: Reach[] = [];
  private start: { x: number; z: number; yaw: number };
  private falls: Record<string, Footfall[]> | null = null;
  private clocks: { t0: number; t1: number; phase: Float32Array }[] = [];
  private poses = new Map<number, AnimalPose>();
  /** What the body adds by itself between its acts, for those made in `together()` (life.ts). */
  private life?: { version: number; plan: Plan & { mouth: boolean }; of: Map<number, Extra> };
  private alive = false;
  private stays: [number, number][] = [];

  constructor(o: AnimalOptions = {}) {
    const type = new.target as unknown as AnimalClass & { name: string };
    let d = animalDesign(type);
    if (o.coat) {
      const coats = Creature.coatsOf(type);
      if (o.coat in coats) d = d.extend({ coat: coats[o.coat] });
      else if (o.coat.startsWith('#')) d = d.extend({ coat: { color: o.coat } });
      else {
        const near = nearest(o.coat, Object.keys(coats));
        throw new Error(`${type.name}: there is no coat "${o.coat}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${Object.keys(coats).join(', ')}, or a colour like "#8a5630".`);
      }
    }
    if (o.look) d = typeof (o.look as { extend?: unknown }).extend === 'function' ? (o.look as FinishedAnimal) : d.extend(o.look);
    if (o.age !== undefined && o.age < 1) d = young(d, o.age);
    if (o.wear) d = d.extend({ wear: o.wear });
    if (o.size) d = d.extend({ size: d.size * o.size });
    for (const g of d.wear ?? []) gearOf(g.style);
    this.look = d;
    this.size = d.size;
    this.style = o.style;
    this.seed = o.seed ?? 1;
    this.still = o.still ?? false;
    this.ground = o.ground ?? (() => 0);
    this.flat = !o.ground;
    const [x, z] = o.at ?? [0, 0];
    this.start = { x, z, yaw: o.facing ?? 0 };
    this.company = join(this);
    if (this.company && o.ground) this.ground = this.company.on(o.ground);
    if (o.mood) this.mood(o.mood, -1e6);
  }
  static coatsOf(type: unknown): Record<string, AnimalChanges['coat']> {
    let out: Record<string, AnimalChanges['coat']> = {};
    for (let c = type as { coats?: typeof out } | null; c && c !== Function.prototype; c = Object.getPrototypeOf(c)) if (Object.hasOwn(c, 'coats')) out = { ...c.coats, ...out };
    return out;
  }

  // ---------------------------------------------------------------- low level

  /** Counts changes, so that riders can follow later ones. */
  version = 0;
  private readonly born = ++POSES.born;
  protected touch(): this {
    this.version++;
    if (this.born <= POSES.cast) POSES.plans++;
    this.poses.clear();
    this.falls = null;
    return this;
  }
  /** Reach a value on a channel at a frame. */
  key(ch: AnimalChannel, t: number, v: number, ease: EaseName = 'inOut'): this {
    const list = (this.keys[ch] ??= [{ t: -1e6, v: ANIMAL_CHANNELS[ch], ease: 'inOut' }]);
    list.push({ t, v, ease });
    list.sort((a, b) => a.t - b.t);
    return this.touch();
  }
  /** Move a channel from its present value to `v` between two frames. */
  move(ch: AnimalChannel, from: number, to: number, v: number, ease: EaseName = 'inOut'): this {
    return this.key(ch, from, this.keyed(ch, from)).key(ch, to, v, ease);
  }
  /** Add `v` to a channel for a while: `in` frames up, `hold`, `out` frames back. Pulses stack. */
  pulse(ch: AnimalChannel, t: number, v: number, inF = 5, hold = 0, out = 8, ease: EaseName = 'inOut'): this {
    (this.pulses[ch] ??= []).push({ ch, t, v, in: inF, hold: Math.max(0, hold), out, ease });
    return this.touch();
  }
  private keyed(ch: AnimalChannel, t: number): number {
    const list = this.keys[ch];
    if (!list) return ANIMAL_CHANNELS[ch];
    let i = 0;
    while (i < list.length - 1 && list[i + 1].t <= t) i++;
    if (i === list.length - 1) return list[i].v;
    const [a, b] = [list[i], list[i + 1]];
    return a.t < -1e5 ? a.v : lerp(a.v, b.v, EASE[b.ease](clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1)));
  }
  channel(ch: AnimalChannel, t: number): number {
    let v = this.keyed(ch, t);
    const list = this.pulses[ch];
    if (list) for (const p of list) if (t > p.t && t < p.t + p.in + p.hold + p.out) v += p.v * ramp(t, p.t, p.t + p.in, p.ease) * (1 - ramp(t, p.t + p.in + p.hold, p.t + p.in + p.hold + p.out));
    return this.alive ? v + (this.ownLife(t)[ch] ?? 0) : v;
  }
  /** Stay like this on purpose, as before a jump: only the breath goes on. */
  hold(t: number, until = Infinity): this { this.stays.push([t, until]); return this.touch(); }
  /** From now on it lives between its acts. `together()` asks for it when all is planned. */
  lives(o: { matters: Matter[]; near: { who: unknown; at: (f: number) => Vec3 }[]; until: number } = { matters: [], near: [], until: 0 }): this {
    if (this.still) return this;
    const until = Math.min(o.until, (this.looks[0]?.t ?? Infinity) - 14);
    const goes = (f: number) => this.moves.some((m) => m.kind !== 'turn' && f > m.t0 - 8 && f < m.t1 - 4);
    if (until > 20) for (const l of smallLooks({ seed: this.seed + 3, here: (f) => { const p = this.placeAt(f); return { at: [p.x, 0, p.z], yaw: p.yaw }; }, talks: goes }, o.matters.filter((m) => m.who !== this), o.near.filter((n) => n.who !== this), until)) { const { t, at } = l; this.looks.push({ t, at }); }
    this.looks.sort((a, b) => a.t - b.t);
    this.alive = true;
    return this.touch();
  }
  private ownLife(t: number): Extra {
    let l = this.life;
    if (!l || l.version !== this.version) this.life = l = { version: this.version, plan: this.lifePlan(), of: new Map() };
    let e = l.of.get(t);
    if (!e) { if (l.of.size > 400) l.of.clear(); l.of.set(t, (e = animalLife(l.plan, t))); }
    return e;
  }
  private lifePlan(): Plan & { mouth: boolean } {
    const busy: Plan['busy'] = [], ends: Plan['ends'] = [];
    for (const m of this.moves) { busy.push({ from: m.t0, to: m.t1, much: 0.85 }); if (m.kind === 'go' && !m.next) ends.push({ t: m.t1 - 2, speed: m.speed, turn: 0, ran: m.t1 - m.t0 }); }
    for (const r of this.reaches) { busy.push({ from: r.t, to: Math.min(r.until + r.out, 1e6), much: 0.9 }); }
    for (const [ch, list] of Object.entries(this.pulses)) if (['neck', 'side', 'face', 'front', 'hind', 'arch', 'shake', 'roll'].includes(ch)) for (const p of list!) { const much = Math.round(clamp((Math.abs(p.v) - 0.05) / 0.2, 0, 0.9) * 5) / 5; busy.push({ from: p.t, to: p.t + p.in, much }, { from: p.t + p.in + p.hold, to: p.t + p.in + p.hold + p.out, much }); }
    const feels = (m: AnimalMood): Feeling => (['happy', 'playful', 'hungry'].includes(m) ? 'glad' : ['sad', 'sleepy', 'hurt'].includes(m) ? 'sad' : ['scared', 'angry', 'shocked'].includes(m) ? 'tense' : 'calm');
    return {
      seed: this.seed + 0.37 * this.start.x + 0.71 * this.start.z, energy: this.energy, child: false, busy: joined(busy.filter((b) => b.to > -1e4)), ends, sits: [], holds: this.stays,
      lies: this.log.filter((l) => l.kind === 'lieDown').map((l): [number, number] => [l.t, l.until]), moods: this.moods.map((m) => ({ t: m.t, is: feels(m.m) })),
      mouth: (this.pulses.jaw ?? []).some((p) => p.hold > 40),
    };
  }
  protected note(kind: string, t: number, until: number): void {
    this.log.push({ t, kind, until });
  }
  /** Take a foot off its place for a while. */
  protected foot(leg: LegName, t: number, at: Vec3 | ((f: number) => Vec3), o: { in?: number; until?: number; out?: number; pitch?: number; world?: boolean } = {}): this {
    this.free.push({ leg, t, in: o.in ?? 8, until: o.until ?? Infinity, out: o.out ?? 8, at: typeof at === 'function' ? at : () => at, pitch: o.pitch ?? 0, world: o.world });
    return this.touch();
  }

  // ---------------------------------------------------------------- going places

  /** Frames per stride and speed of a gait for this body, in metres per frame. */
  protected tempo(g: AnimalGait): { frames: number; speed: number } {
    const b = this.look.build;
    // Small animals are quick, but not quicker than thirty pictures a second can show.
    const frames = Math.max(g.frames * Math.sqrt((b.withers * this.size) / 0.95), 5.5 + g.frames * 0.14);
    return { frames, speed: (2 * b.reach * (g.far ?? 1) * this.size) / (g.down * frames) };
  }
  private last(): Move | undefined {
    return this.moves[this.moves.length - 1];
  }
  /** The frame from which it is free to go somewhere again. */
  get free_at(): number {
    return this.last()?.t1 ?? 0;
  }
  protected gaitNamed(name: string): AnimalGait {
    const g = ANIMAL_GAITS[name];
    if (g) return g;
    const near = nearest(name, Object.keys(ANIMAL_GAITS));
    throw new Error(`Unknown gait "${name}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${Object.keys(ANIMAL_GAITS).join(', ')}. Or make your own with defineGait('${name}', ...).`);
  }
  /**
   * Go to a place, or through several places. Returns the frame of arrival. A move that starts on the frame the last one ended goes on
   * without a stop: `h.gallopTo([8, 2], h.trotTo([3, 0], 10))` changes from trot to gallop on the way.
   * Made in `together()` it goes round people and things in the way, in the same time. `past: b` brushes past b, `between: b` runs
   * through between the legs of b, who makes room.
   */
  go(goalOf: P2 | P2[] | Somebody, t: number, o: { gait?: AnimalGaitName; /** Metres per second. */ speed?: number; frames?: number; /** Direction on arrival. */ facing?: number; jumps?: { at: P2; high: number }[]; /** Before somebody it goes to: metres left between them. */ gap?: number; /** Close past this one, on purpose. */ past?: Somebody; /** Through between the legs of this person. */ between?: Actor; /** These are not avoided. */ leave?: readonly Being[] } = {}): number {
    const to = isSomebody(goalOf) ? this.upTo(goalOf, t, o) : goalOf;
    if (!to) return t;
    const name = o.gait ?? this.gaits.walk;
    let g = this.gaitNamed(name);
    let points = (Array.isArray(to[0]) ? to : [to]) as P2[];
    if (o.between) points = this.underLegs(o.between, points, t);
    t = Math.max(t, this.moves.length ? Math.min(t + 1, this.checkFree(t, name)) : t);
    let now = this.placeAt(t);
    const goal = points[0];
    const D = Math.hypot(goal[0] - now.x, goal[1] - now.z);
    if (D < 0.03 && points.length === 1) return t;
    // What lies behind is first turned to, on the spot.
    const off = wrapPi(Math.atan2(goal[0] - now.x, goal[1] - now.z) - now.yaw);
    const chained = this.contiguous(t);
    if (Math.abs(off) > (chained ? 2.2 : 1.25) || (Math.abs(off) > 0.5 && D < this.look.build.length * this.size * 1.2)) {
      t = this.turnTo(now.yaw + off - Math.sign(off) * (D < this.look.build.length * this.size * 1.5 ? 0 : 0.5), t);
      now = this.placeAt(t);
    }
    const beat = this.tempo(g);
    let speed = beat.speed;
    if (o.speed) {
      const k = o.speed / 30 / speed;
      speed = o.speed / 30;
      g = { ...g, frames: g.frames * clamp(k, 0.3, 3) ** -0.5 };
    }
    const wayOver = (p: P2[]) => makeWay([now.x, now.z], now.yaw, p, Math.max(0.9, 2.2 * this.look.build.length * this.size) * clamp(speed / 0.05, 0.8, 2.6), o.facing);
    let way = wayOver(points);
    const before = this.contiguous(t);
    const start = g.start * Math.sqrt(beat.frames / g.frames);
    let v0 = 0;
    let frames = o.frames;
    if (this.company && !o.jumps && !this.holdAt(t)) {
      // Round whoever stands there, in the time of the way that was asked for.
      const skip = [o.past, o.between, isSomebody(goalOf) ? goalOf : null, ...(o.leave ?? [])];
      const [v, up] = [before ? 0.92 * Math.min(before.speed, speed) : 0, before ? Math.min(14, start) : start];
      const asked = makePace(way.long, speed, up, start * 0.95, v, 0, o.frames);
      const paced = (w: Way) => makePace(w.long, speed, up, start * 0.95, v, 0, w.long < way.long * 1.15 ? asked.frames : undefined);
      const end = points[points.length - 1];
      const goal = freeGoal(this, this.company, points[points.length - 2] ?? [now.x, now.z], end, t + asked.frames, skip);
      if (goal[0] !== end[0] || goal[1] !== end[1]) points = [...points.slice(0, -1), goal];
      const free = round(this, this.company, points, (p) => { const w = wayOver(p); const q = paced(w); return { from: t, until: t + q.frames, at: (f) => { const a = w.at(paceAt(q, clamp(f - t, 0, q.frames))); return [a.x, a.z]; } }; }, skip);
      if (free) { const w = wayOver(free); frames ??= w.long < way.long * 1.15 ? asked.frames : undefined; way = w; } else if (goal !== end) way = wayOver(points);
    }
    if (before) {
      // Meet at a speed between the two.
      v0 = 0.92 * Math.min(before.speed, speed);
      before.pace = makePace(before.way.long, before.speed, before.pace.up, Math.min(before.pace.frames * 0.4, 14), before.pace.v0, v0, before.pace.frames);
    }
    const jumps = o.jumps ?? [];
    const pace = makePace(way.long, speed, v0 ? Math.min(14, start) : start, start * 0.95, v0, 0, frames);
    const m: Go = { kind: 'go', t0: t, t1: t + pace.frames, way, pace, gait: g, name, speed, jumps: [] };
    for (const j of jumps) m.jumps.push(this.planJump(m, j.at, j.high));
    if (before) {
      before.next = m;
      m.prev = before;
    }
    this.moves.push(m);
    this.note(name, t, m.t1);
    this.touch();
    if (o.past) letTouch(this, o.past as Actor, t, m.t1);
    if (o.between) {
      // Who stands there parts the legs just before, and closes them behind it.
      const f = this.nearestAt(o.between, m.t0, m.t1);
      const long = this.look.build.length * this.size * 1.4;
      const n = Math.ceil(long / Math.max(0.01, this.speedAt(f)));
      o.between.partLegs(Math.max(0, f - n / 2 - 9), f + n / 2 + 4, this.look.build.trunk[4][2] * this.size + 0.03);
      letTouch(this, o.between, f - n - 6, f + n + 6);
    }
    return m.t1;
  }
  /**
   * Runs into somebody, so that they touch exactly on frame `t`, and both feel it: a cat at the shins makes a man hop and wobble. It goes on to `on`.
   * Give the other one the own commands first. Frame, place and direction of the touch come back.
   */
  bumps(who: Being, t: number, o?: BumpOptions): Bump { const hit = bumpInto(this, who, t, o); this.note('bumps', t, t + 12); return hit; }
  /** Frames it needs to a place in a gait, when it does not stop there. */
  timeTo(to: P2, t: number, gait: AnimalGaitName = this.gaits.walk): number { const now = this.placeAt(t); const { speed } = this.tempo(this.gaitNamed(gait)); return Math.hypot(to[0] - now.x, to[1] - now.z) / speed + (this.contiguous(t) ? 0 : this.gaitNamed(gait).start * 0.5); }
  /** Remembers what is planned until now. The function that comes back forgets everything that was added since. */
  mark(): () => void {
    const [moves, last, said, log] = [this.moves.length, this.last(), this.problems.length, this.log.length];
    const pace = last?.kind === 'go' ? last.pace : null;
    return () => { this.moves.length = moves; if (last?.kind === 'go') { last.pace = pace!; last.next = undefined; } this.problems.length = said; this.log.length = log; this.touch(); };
  }
  /** The frame on which it is nearest to somebody. */
  nearestAt(who: Somebody, from: number, until: number): number {
    let [at, least] = [from, Infinity];
    for (let f = from; f <= until; f++) { const [p, q] = [this.placeAt(f), who.rootAt(f)]; const d = Math.hypot(p.x - q[0], p.z - q[2]); if (d < least) [at, least] = [f, d]; }
    return at;
  }
  /** The way with two more points: before and behind the legs of somebody, in the direction they look. */
  private underLegs(who: Actor, points: P2[], t: number): P2[] {
    const p = who.rootAt(t);
    const f = forwardOf(who.bodyAt(t).yaw);
    const now = this.placeAt(t);
    const k = (now.x - p[0]) * f[0] + (now.z - p[2]) * f[2] > 0 ? 1 : -1;
    const far = Math.max(0.3, this.look.build.length * this.size * 1.3);
    return [[p[0] + f[0] * far * k, p[2] + f[2] * far * k], [p[0] - f[0] * far * k, p[2] - f[2] * far * k], ...points];
  }
  /** Keep going until this frame: the last way gets as slow or as quick as it must, so that nobody waits in the middle of a chase. `cat.gallopTo([4, 0], 0); cat.goesUntil(60);` */
  goesUntil(until: number): number {
    const m = this.last(); if (m?.kind !== 'go' || Math.abs(until - m.t1) < 0.5) return m?.t1 ?? until;
    const k = (until - m.t0) / (m.t1 - m.t0), p = m.pace; const t1 = m.t0 + (m.t1 - m.t0) * clamp(k, 0.7, 1.5);
    if (k > 1.5) this.problems.push(`the way up to frame ${Math.round(m.t1)} is too short to go on until frame ${Math.round(until)}. Give it a goal ${((until - m.t0) * m.speed - m.way.long).toFixed(1)} m farther.`);
    if (k < 0.7) this.problems.push(`the way up to frame ${Math.round(m.t1)} is too long to be there at frame ${Math.round(until)}. Let it begin ${Math.round(m.t1 - until)} frames earlier, take a quicker gait, or give it a nearer goal.`);
    const note = this.log.filter((l) => l.t === m.t0 && l.until === m.t1).pop(); if (note) note.until = t1;
    m.pace = makePace(m.way.long, m.speed, p.up, p.down, p.v0, 0, t1 - m.t0); m.t1 = t1;
    return this.touch(), t1;
  }
  /** The spot before somebody, so that the nose is `gap` metres away, or null when it is there already. */
  private upTo(who: Somebody, t: number, o: { gait?: AnimalGaitName; speed?: number; gap?: number }): P2 | null {
    const b = this.look.build;
    const nose = (b.length * 0.5 + b.neck.at[0] + b.neck.length * 0.7 + b.head.length * 0.8) * this.size;
    const now = this.placeAt(t);
    const v = o.speed ? o.speed / 30 : this.tempo(this.gaitNamed(o.gait ?? this.gaits.walk)).speed;
    let there = t;
    let to: P2 = [now.x, now.z];
    for (let i = 0; i < 6; i++) {
      const p = who.rootAt(there);
      const d = Math.hypot(now.x - p[0], now.z - p[2]);
      const stop = nose + (who.roomFor?.([now.x, 0, now.z], there) ?? 0.2) + (o.gap ?? 0.3);
      if (d - stop < 0.03) return null;
      to = [p[0] + ((now.x - p[0]) / d) * stop, p[2] + ((now.z - p[2]) / d) * stop];
      there = t + (d - stop) / v + 8;
    }
    return to;
  }
  /** How far from its middle somebody stands who comes from `from`: its outline, long ways and across. */
  roomFor(from: Vec3, t: number): number {
    const b = this.look.build;
    const p = this.placeAt(t);
    const d: Vec3 = norm([from[0] - p.x, 0, from[2] - p.z]);
    const f = forwardOf(p.yaw);
    const c = d[0] * f[0] + d[2] * f[2];
    const long = (b.length * 0.5 + (c > 0 ? b.neck.at[0] + b.neck.length * 0.7 + b.head.length * 0.8 : 0.12)) * this.size;
    const wide = Math.max(b.trunk[4][2], b.track[0]) * this.size;
    return (long * wide) / Math.max(1e-6, Math.hypot(wide * c, long * Math.sqrt(Math.max(0, 1 - c * c))));
  }
  private contiguous(t: number): Go | undefined {
    const l = this.last();
    return l?.kind === 'go' && Math.abs(t - l.t1) <= 1.01 ? l : undefined;
  }
  private checkFree(t: number, what: string): number {
    const l = this.last();
    if (!l) return t;
    if (t < l.t1 - 1.01) {
      this.problems.push(`${what} at frame ${Math.round(t)} starts before the last move ends at frame ${Math.round(l.t1)}. Start it later.`);
      return l.t1;
    }
    return Math.max(t, Math.abs(t - l.t1) <= 1.01 ? l.t1 : t);
  }
  walkTo(to: P2 | P2[] | Somebody, t: number, o: Parameters<Creature['go']>[2] = {}): number {
    return this.go(to, t, { gait: this.gaits.walk, ...o });
  }
  trotTo(to: P2 | P2[] | Somebody, t: number, o: Parameters<Creature['go']>[2] = {}): number {
    return this.go(to, t, { gait: this.gaits.trot, ...o });
  }
  canterTo(to: P2 | P2[] | Somebody, t: number, o: Parameters<Creature['go']>[2] = {}): number {
    return this.go(to, t, { gait: this.gaits.canter, ...o });
  }
  /** As fast as it can. */
  gallopTo(to: P2 | P2[] | Somebody, t: number, o: Parameters<Creature['go']>[2] = {}): number {
    return this.go(to, t, { gait: this.gaits.run, ...o });
  }
  runTo(to: P2 | P2[] | Somebody, t: number, o: Parameters<Creature['go']>[2] = {}): number {
    return this.gallopTo(to, t, o);
  }
  /** Turn on the spot with real steps. Returns the end frame. */
  turnTo(yaw: number, t: number, frames?: number): number {
    t = this.checkFree(t, 'turnTo');
    const now = this.placeAt(t);
    const d = wrapPi(yaw - now.yaw);
    if (Math.abs(d) < 0.03) return t;
    const long = frames ?? Math.max(10, Math.abs(d) * 21 * Math.sqrt(this.look.build.withers * this.size));
    this.moves.push({ kind: 'turn', t0: t, t1: t + long, at: [now.x, now.z], from: now.yaw, to: now.yaw + d });
    // The head goes first and the body bends after it.
    this.pulse('side', t - 3, clamp(d, -1, 1) * 0.5, 7, long * 0.4, long * 0.6).pulse('bend', t, clamp(d, -1, 1) * 0.4, long * 0.35, long * 0.2, long * 0.45);
    this.note('turn', t, t + long);
    return this.touch(), t + long;
  }
  /** Turn toward somebody or something. */
  turnToward(p: Point, t: number): number {
    const q = this.pointOf(p)(t);
    const now = this.placeAt(t);
    this.lookAt(p, t - 2);
    return this.turnTo(Math.atan2(q[0] - now.x, q[2] - now.z), t);
  }
  /** Jump to a place, higher or lower: onto a wall, over a ditch. Heights are those of the ground. Returns the frame of standing again. */
  leapTo(to: P2, t: number, o: { height?: number } = {}): number {
    t = this.checkFree(t, 'leapTo');
    let now = this.placeAt(t);
    // Nobody lands in somebody.
    if (this.company) to = freeGoal(this, this.company, [now.x, now.z], to, t + 25);
    const D = Math.hypot(to[0] - now.x, to[1] - now.z);
    if (D > 0.1) {
      const yaw = Math.atan2(to[0] - now.x, to[1] - now.z);
      if (Math.abs(wrapPi(yaw - now.yaw)) > 0.25) t = this.turnTo(yaw, t);
      now = this.placeAt(t);
    }
    const z = this.look.build.withers * this.size;
    const [y0, y1] = [this.ground(now.x, now.z), this.ground(to[0], to[1])];
    const top = Math.max(y0, y1) + (o.height ?? 0.12 * z + 0.12 * D);
    const go = t + 9;
    const up = Math.sqrt((2 * (top - y0)) / G);
    const land = go + up + Math.sqrt((2 * Math.max(0, top - y1)) / G);
    this.moves.push({ kind: 'leap', t0: t, t1: land + 9, go, land, a: [now.x, now.z], b: to, from: now.yaw, to: now.yaw, y0, y1, top });
    const k = 1 / Math.max(0.3, this.size);
    if (this.company) {
      this.springs(t, go, land, z, k, D, top - y1);
      this.note('leap', t, land + 9);
      return this.touch(), land + 9;
    }
    this.pulse('hind', t, 0.14 * z * k, 7, 1, 3).pulse('front', t, 0.1 * z * k, 6, 0, 4).pulse('front', land - 2, 0.12 * z * k, 4, 1, 9).pulse('hind', land + 1, 0.12 * z * k, 4, 1, 9);
    this.pulse('arch', t, 0.3, 7, 1, 4).pulse('ears', t, -0.3, 5, 4, 10);
    this.note('leap', t, land + 9);
    return this.touch(), land + 9;
  }
  /** A leap with weight: down on the hind legs, long out of them, round in the air, the front paws reach for the ground and take it, the back swings after. */
  private springs(t: number, go: number, land: number, z: number, k: number, D: number, fall: number): void {
    const air = land - go;
    // As deep as the speed of the fall asks for.
    const v = Math.sqrt(2 * G * Math.max(0.02, fall));
    const deep = (n: number) => clamp((v * n) / 3, 0.02, 0.42 * z) * k;
    const hard = clamp(v / 0.07, 0.6, 1.4);
    // Down and back, with a look at where it goes; the tail counts.
    this.pulse('hind', t, 0.24 * z * k, 7, 0.5, 2.5).pulse('front', t, 0.1 * z * k, 6, 0, 4).pulse('shift', t, -0.05 * z * k, 6, 1, 3).pulse('arch', t, 0.55, 7, 0, 3);
    // Out of it: long and stretched, then gathered.
    this.pulse('arch', go - 2, -0.4, 3, 1, air * 0.3).pulse('arch', go + air * 0.3, 0.45, air * 0.25, 0, air * 0.35).pulse('neck', go - 2, 0.22, 4, air * 0.5, 6);
    // The head stays up and looks at the landing.
    this.pulse('face', go + air * 0.45, -0.3, air * 0.3, 0, 8).pulse('ears', t, -0.3, 5, 4, 10).pulse('ears', land, 0.5, 2, 2, 8).pulse('tail', t + 4, 0.6, 7, air * 0.5, 14);
    // The front takes the weight first, the hindquarters come in under it, everything gives and comes up again a little too far.
    this.pulse('front', land - 2, deep(6) * 0.72, 6, 0, 9, 'out').pulse('front', land + 11, -0.04 * z * k * hard, 5, 0, 7);
    this.pulse('hind', land + 2, deep(6), 6, 0, 10, 'out').pulse('hind', land + 16, -0.03 * z * k * hard, 5, 0, 7);
    this.pulse('arch', land, 0.4 * hard, 4, 0, 8).pulse('neck', land - 1, -0.25 * hard, 4, 0, 8).pulse('shift', land, Math.min(0.06, 0.03 * D) * hard * z * k * 4, 4, 0, 10).pulse('tailSide', land + 1, 0.3, 5, 0, 12);
  }
  /** Gallop to a place and jump over things on the way: `h.jumpOver([10, 0], 0, [{ at: [5, 0], high: 0.7 }])`. */
  jumpOver(to: P2 | P2[], t: number, over: { at: P2; high: number }[], o: Parameters<Creature['go']>[2] = {}): number {
    return this.go(to, t, { gait: this.gaits.run, ...o, jumps: over });
  }
  private planJump(m: Go, at: P2, high: number): Jump {
    let [s, best] = [0, Infinity];
    for (let i = 0; i <= 200; i++) {
      const q = m.way.at((m.way.long * i) / 200);
      const d = Math.hypot(q.x - at[0], q.z - at[1]);
      if (d < best) [s, best] = [(m.way.long * i) / 200, d];
    }
    if (best > 0.6) this.problems.push(`jumpOver: the way passes ${best.toFixed(1)} m beside the thing at [${at}]. Put it on the way, or add a point of the way there.`);
    // Rise of the body so that folded legs clear the top.
    const rise = Math.max(0.12, high - 0.28 * this.look.build.withers * this.size + 0.1);
    const air = 2 * Math.sqrt((2 * rise) / G);
    const tAt = (d: number) => {
      let [lo, hi] = [0, m.pace.frames];
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (paceAt(m.pace, mid) < d) lo = mid;
        else hi = mid;
      }
      return m.t0 + lo;
    };
    const mid = tAt(s);
    if (mid - air / 2 < m.t0 + 8 || mid + air / 2 > m.t1 - 4) this.problems.push(`jumpOver: there is not enough room to run up to the thing at [${at}], or to land behind it.`);
    return { s, long: 0, high: rise, t0: mid - air / 2, t1: mid + air / 2 };
  }

  // ---------------------------------------------------------------- where it is

  private holds: Hold[] = [];
  /** Somebody carries it: it hangs in their arms instead of standing. */
  heldBy(h: Hold): this {
    this.holds.push(h);
    return this.touch();
  }
  protected holdAt(t: number): Hold | undefined {
    return this.holds.find((h) => t >= h.from && t < h.until);
  }
  /** Does somebody or something hold it in the arms? */
  isHeld(t: number): boolean { return !!this.holdAt(t); }
  /** Be somewhere else from a frame on, unseen: after being carried, or out of a box. */
  placeFrom(t: number, at: [number, number], yaw: number): this {
    this.moves.push({ kind: 'turn', t0: t, t1: t, at, from: yaw, to: yaw });
    return this.touch();
  }
  /** Add a flight. Birds use this. */
  protected fly(m: Omit<Fly, 'kind'>): number {
    this.moves.push({ kind: 'fly', ...m });
    this.touch();
    return m.t1;
  }
  protected flightAt(t: number): Fly | undefined {
    const m = this.moveAt(t);
    return m?.kind === 'fly' ? m : undefined;
  }
  protected freeFrom(t: number, what: string): number {
    return this.checkFree(t, what);
  }
  private moveAt(t: number): Move | undefined {
    let m: Move | undefined;
    for (const q of this.moves) if (q.t0 <= t) m = q;
    else break;
    return m;
  }
  /** A place `ahead` metres before the middle of the body, on the way it goes. */
  protected placeAt(t: number, ahead = 0): { x: number; z: number; yaw: number } {
    const held = this.holdAt(t);
    if (held) { const h = held.at(t); const f = forwardOf(h.yaw); return { x: h.at[0] + f[0] * ahead, z: h.at[2] + f[2] * ahead, yaw: h.yaw }; }
    const straight = (x: number, z: number, yaw: number) => {
      const f = forwardOf(yaw);
      return { x: x + f[0] * ahead, z: z + f[2] * ahead, yaw };
    };
    const m = this.moveAt(t);
    if (!m) return straight(this.start.x, this.start.z, this.start.yaw);
    if (m.kind === 'turn') return straight(m.at[0], m.at[1], m.from + (m.to - m.from) * ramp(t, m.t0, m.t1));
    if (m.kind === 'leap') {
      const free = (q: number) => clamp((q - m.go) / (m.land - m.go), 0, 1);
      const u = this.company ? pushed(free, m.go, m.land, t, 4, 6) : free(t);
      return straight(lerp(m.a[0], m.b[0], u), lerp(m.a[1], m.b[1], u), m.from);
    }
    if (m.kind === 'fly') {
      const p = m.pos(t);
      return straight(p[0], p[2], m.yaw(t));
    }
    let s = paceAt(m.pace, Math.min(t - m.t0, m.pace.frames)) + ahead;
    let w: Go = m;
    while (s > w.way.long && w.next) [s, w] = [s - w.way.long, w.next];
    while (s < 0 && w.prev) [s, w] = [s + w.prev.way.long, w.prev];
    return w.way.at(s);
  }
  /** Speed in metres per frame. */
  speedAt(t: number): number {
    const m = this.moveAt(t);
    if (m?.kind === 'go') return t <= m.t1 ? speedAt(m.pace, t - m.t0) : 0;
    if (m?.kind === 'fly' && (t < m.t1 || m.open)) { const [a, b] = [m.pos(t - 0.5), m.pos(t + 0.5)]; return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
    return 0;
  }
  /** How it goes at this moment: the gait, how much of it, and the moment of the stride. */
  protected gaitAt(t: number): { g: AnimalGait; k: number; phase: number } {
    const m = this.moveAt(t);
    const rest = { g: ANIMAL_GAITS.walk, k: 0, phase: this.phaseAt(t) };
    if (!m || t > m.t1 + 12) return rest;
    const fade = 1 - ramp(t, m.t1 - 4, m.t1 + 8);
    if (m.kind === 'turn') return { g: this.gaitNamed(this.gaits.walk), k: 0.4 * ramp(t, m.t0, m.t0 + 5) * fade, phase: rest.phase };
    if (m.kind !== 'go') return rest;
    const { g } = this.goGait(m, t);
    const v = m.next && t >= m.t1 ? 1 : clamp(speedAt(m.pace, clamp(t - m.t0, 0, m.pace.frames)) / Math.max(1e-6, m.speed), 0, 1.1);
    return { g, k: Math.min(1, v * 1.25), phase: rest.phase };
  }
  private goGait(m: Go, t: number): { g: AnimalGait } {
    let g = m.gait;
    const run = m.name === this.gaits.run && m.name !== this.gaits.canter;
    if (run && this.gaits.canter !== m.name) {
      // A gallop begins and ends as a canter.
      const v = speedAt(m.pace, clamp(t - m.t0, 0, m.pace.frames)) / Math.max(1e-6, m.speed);
      const near = m.jumps.some((j) => t > j.t0 - 24 && t < j.t1 + 12);
      g = near ? g : mixGaits(this.gaitNamed(this.gaits.canter), g, ramp(v, 0.45, 0.72));
    }
    if (m.prev && t < m.t0 + 7) g = mixGaits(m.prev.gait, g, 0.5 + 0.5 * ramp(t, m.t0, m.t0 + 7));
    else if (m.next && t > m.t1 - 7) g = mixGaits(g, m.next.gait, 0.5 * ramp(t, m.t1 - 7, m.t1));
    return { g };
  }

  private plan(): Record<string, Footfall[]> {
    if (this.falls) return this.falls;
    const out: Record<string, Footfall[]> = {};
    for (const leg of this.legs) out[leg] = [{ leg, lift: -1e6, land: -1e6, ...this.homeOf(leg, -1e6), high: 0 }];
    this.falls = out;
    this.clocks = [];
    // Moves that follow each other without a pause share one clock.
    const groups: Move[][] = [];
    for (const m of this.moves) {
      const g = groups[groups.length - 1];
      const p = g?.[g.length - 1];
      const air = (q: Move) => q.kind === 'leap' || q.kind === 'fly';
      if (p && !air(m) && !air(p) && m.t0 - p.t1 <= 1.01) g.push(m);
      else groups.push([m]);
    }
    groups.forEach((group, i) => {
      const until = groups[i + 1]?.[0].t0 ?? Infinity;
      const m = group[0];
      if (m.kind === 'leap') this.planLeap(m, out);
      else if (m.kind === 'fly') for (const leg of this.legs) out[leg].push({ leg, lift: m.t0, land: m.open ? 1e6 : m.t1, ...this.homeOf(leg, m.t1), high: 0.05 });
      else this.planSteps(group as (Go | Turn)[], out, until);
    });
    return out;
  }
  private planLeap(m: Leap, out: Record<string, Footfall[]>): void {
    for (const leg of this.legs) {
      const fore = leg[1] === 'F';
      const late = leg[0] === 'R' ? 1.5 : 0;
      const lift = (fore ? m.go - 2 : m.go + 1.5) + late * 0.5;
      const land = (fore ? m.land - 1.5 : m.land + 2.5) + late;
      out[leg].push({ leg, lift, land, ...this.homeOf(leg, m.land + 9), high: 0.12 });
    }
  }
  private planSteps(group: (Go | Turn)[], out: Record<string, Footfall[]>, until: number): void {
    const [T0, T1] = [group[0].t0, group[group.length - 1].t1];
    const dt = 0.25;
    const at = (t: number) => group.find((m) => t <= m.t1) ?? group[group.length - 1];
    const gaitOf = (t: number): AnimalGait => {
      const m = at(t);
      return m.kind === 'go' ? this.goGait(m, t).g : this.gaitNamed(this.gaits.walk);
    };
    const rateOf = (t: number): number => {
      const m = at(t);
      const g = gaitOf(t);
      const own = 1 / this.tempo(g).frames;
      // Turning on the spot takes quick, short steps.
      return m.kind === 'turn' ? own * 1.45 : own;
    };
    // Jumps: the clock stands nearly still between the push of the hind feet and the landing of the first fore foot.
    const pins: { ta: number; tb: number; pa: number; pb: number }[] = [];
    for (const m of group) if (m.kind === 'go') for (const j of m.jumps) {
      const g = m.gait;
      const lead = Math.min(5, (j.t1 - j.t0) * 0.2);
      pins.push({ ta: j.t0 + lead - 1, tb: j.t1 - lead, pa: g.lands[1] + g.down, pb: g.lands[2] });
    }
    const n = Math.ceil((T1 - T0 + 40) / dt);
    const phase = new Float32Array(n + 1);
    const begin = gaitOf(T0).begin ?? 0.02;
    phase[0] = begin;
    let from = 0;
    let p = begin;
    const run = (a: number, b: number, k: number) => {
      for (let i = a + 1; i <= b; i++) {
        p += rateOf(T0 + (i - 0.5) * dt) * dt * k;
        phase[i] = p;
      }
    };
    for (const q of pins) {
      const [a, b] = [Math.round((q.ta - T0) / dt), Math.round((q.tb - T0) / dt)];
      if (a <= from || b >= n) continue;
      let sum = 0;
      for (let i = from + 1; i <= a; i++) sum += rateOf(T0 + (i - 0.5) * dt) * dt;
      const goal = Math.max(1, Math.round(p + sum - q.pa)) + q.pa;
      run(from, a, Math.max(0.2, (goal - p) / Math.max(1e-6, sum)));
      const end = Math.floor(p) + (q.pb > q.pa % 1 ? 0 : 1) + q.pb;
      const p0 = p;
      for (let i = a + 1; i <= b; i++) phase[i] = lerp(p0, end, (i - a) / (b - a));
      p = end;
      from = b;
    }
    run(from, n, 1);
    this.clocks.push({ t0: T0, t1: T0 + n * dt, phase });

    const b = this.look.build;
    for (const leg of this.legs) {
      const list = out[leg];
      const i = LEGS.indexOf(leg);
      let down = true;
      let first = true;
      let lift = 0;
      let hold = false;
      let forced = false;
      const far = 1.32 * this.look.build.reach * this.size;
      /** How far the body has gone beyond a foot on the ground. */
      const behind = (t: number, g: AnimalGait) => {
        const p = this.placeAt(t, (leg[1] === 'F' ? 0.5 : -0.5) * this.look.build.length * this.size);
        const e = list[list.length - 1].at;
        return ((p.x - e[0]) * Math.sin(p.yaw) + (p.z - e[2]) * Math.cos(p.yaw)) / (g.far ?? 1);
      };
      const land = (t: number, g: AnimalGait) => {
        // The body stands right over the foot a little before the middle of its time on the ground: it reaches further back than forward.
        const mid = Math.min(t + g.down * this.tempo(g).frames * 0.44, T1);
        const home = this.homeOf(leg, mid);
        const fore = leg[1] === 'F';
        const out = (g.spread ?? 0) * (fore ? -0.35 : 1) * b.track[fore ? 1 : 0] * this.size * (leg[0] === 'L' ? 1 : -1) * (this.legs.length > 2 ? 1 : 0);
        const [x, z] = [home.at[0] + Math.cos(home.yaw) * out, home.at[2] - Math.sin(home.yaw) * out];
        list.push({ leg, lift, land: t, at: [x, out ? this.ground(x, z) : home.at[1], z], yaw: home.yaw, high: 0 });
        down = true;
        first = false;
      };
      for (let s = 0; s <= n; s++) {
        const t = T0 + s * dt;
        if (t >= until - 1 && down) break;
        const g = gaitOf(Math.min(t, T1));
        const c = phase[s] - g.lands[i];
        const share = c - Math.floor(c);
        if (forced && share >= g.down) forced = false;
        if (down) {
          if (share < g.down) {
            hold = false;
            // When the rhythm changes, a foot may be left behind: then it lifts early.
            if (s % 2 === 0 && share > g.down * 0.5 && t < T1 - 3 && t - list[list.length - 1].land > 2 && behind(t, g) > far) {
              lift = t;
              down = false;
              forced = true;
            }
          }
          else if (t < T1 - 3 && !hold) {
            const rest = ((1 - share) / Math.max(1e-6, rateOf(t))) ;
            if (first && s === 0 && rest < 5) hold = true;
            else if (t - list[list.length - 1].land > 1) {
              lift = t;
              down = false;
            }
          }
        } else if (!forced && share < g.down * 0.9 && t - lift > 2.5) land(t, g);
        else if (t >= until - 1) land(until - 1, g);
        if (down && t > T1 + 1) break;
      }
      if (!down) land(T0 + n * dt, gaitOf(T1));
    }
    // Close up: a foot that did not come to rest in its place takes one more small step.
    let free = T1;
    for (const leg of this.legs) {
      const l = out[leg][out[leg].length - 1];
      const home = this.homeOf(leg, T1);
      const off = Math.hypot(l.at[0] - home.at[0], l.at[2] - home.at[2]);
      if (off < 0.035 * this.size * this.look.build.withers) continue;
      const lift = Math.max(l.land + 1, free);
      if (lift + 9 > until - 1) continue;
      out[leg].push({ leg, lift, land: lift + 8, ...home, high: 0 });
      free = lift + 5;
    }
  }
  /** Moment of the stride. */
  private phaseAt(t: number): number {
    this.plan();
    for (let i = this.clocks.length - 1; i >= 0; i--) {
      const c = this.clocks[i];
      if (t < c.t0) continue;
      const x = clamp((t - c.t0) / 0.25, 0, c.phase.length - 1);
      const k = Math.min(c.phase.length - 2, Math.floor(x));
      return lerp(c.phase[k], c.phase[k + 1], x - k);
    }
    return 0;
  }
  /** Where a foot stands when the body stands still at the place of this frame. */
  protected homeOf(leg: LegName, t: number): { at: Vec3; yaw: number } {
    const b = this.look.build;
    const fore = leg[1] === 'F';
    const p = this.placeAt(t, (fore ? 0.5 : -0.5) * b.length * this.size);
    const k = (leg[0] === 'L' ? -1 : 1) * b.track[fore ? 1 : 0] * this.size;
    const r = rightOf(p.yaw);
    const [x, z] = [p.x + r[0] * k, p.z + r[2] * k];
    return { at: [x, this.ground(x, z), z], yaw: p.yaw };
  }
  /** The steps of a foot: when it lifts, when and where it lands. */
  footfalls(leg: LegName): readonly Footfall[] {
    return this.plan()[leg];
  }
  /** Every landing of a foot between two frames, for sound and dust. Shape of a hit with `kind: 'step'`. */
  beats(from = 0, until = Infinity): { frame: number; at: Vec3; dir: Vec3; power: number; kind: 'step'; by: LegName }[] {
    const all = this.legs.flatMap((l) => this.footfalls(l)).filter((e) => e.land >= from && e.land <= until && e.land > -1e5);
    return all.map((e) => ({ frame: e.land, at: e.at, dir: [0, 1, 0] as Vec3, power: clamp(0.12 + this.speedAt(e.land) * 2.2 * this.size + e.high, 0.1, 0.75), kind: 'step' as const, by: e.leg })).sort((a, b) => a.frame - b.frame);
  }
  /** Weight in kilograms, worked out from the size of the trunk. */
  get weight(): number {
    const b = this.look.build;
    const t = b.trunk;
    let v = 0;
    for (let i = 1; i < t.length; i++) v += (t[i][0] - t[i - 1][0]) * b.length * Math.PI * ((t[i][2] + t[i - 1][2]) / 2) * ((t[i][3] + t[i - 1][3] + t[i][4] + t[i - 1][4]) / 4);
    return Math.round(v * 1250 * this.size ** 3);
  }
  /**
   * The footsteps as data, for ground that gives way, dust and sound: every time a foot is on the ground between two frames.
   * `at` is the middle of the foot, `dir` the way it points, `load` the most it carries in kilograms, `size` half its length and width in metres.
   */
  steps(from = 0, until = Infinity): AnimalStep[] {
    const f = this.look.build.foot;
    const s = f.size * this.size;
    const size: [number, number] = f.kind === 'paw' ? [s * 1.15, s * 0.9] : f.kind === 'claw' ? [s, s * 0.7] : [s * 1.06, s];
    const kg = this.weight + this.riders.length * 65;
    return this.legs.flatMap((leg) => {
      const list = this.footfalls(leg);
      return list.map((e, i): AnimalStep => {
        const leave = list[i + 1]?.lift ?? Infinity;
        const { g, k } = this.gaitAt(e.land + 1);
        // The shorter a foot is down, the more it carries at once; standing, each carries its quarter.
        const push = (kg / this.legs.length) * lerp(1, Math.PI / 2 / (2 * g.down), Math.min(1, k)) * (e.high ? 1.8 : 1) * (this.legs.length > 2 ? (leg[1] === 'F' ? 1.15 : 0.85) : 1);
        return { leg, frame: e.land, until: leave, at: e.at, dir: forwardOf(e.yaw), load: Math.round(push), size, kind: f.kind };
      });
    }).filter((e) => e.until >= from && e.frame <= until).sort((a, b) => a.frame - b.frame);
  }
  /** Extra height of the forehand and the hindquarters in a jump, and how far the legs are folded. */
  protected airAt(t: number): { fore: number; hind: number; tuck: number; base: number | null } {
    const held = this.holdAt(t);
    if (held) { const y = held.at(t).at[1] - this.look.build.hip * this.size; return { fore: y + (this.look.build.hip - this.look.build.withers) * this.size, hind: y, tuck: 0, base: 0 }; }
    const m = this.moveAt(t);
    const none = { fore: 0, hind: 0, tuck: 0, base: null };
    if (!m) return none;
    if (m.kind === 'leap') {
      const arc = (q: number) => {
        if (q <= m.go) return m.y0;
        if (q >= m.land) return m.y1;
        const up = Math.sqrt((2 * (m.top - m.y0)) / G);
        const from = m.go + up;
        return m.top - ((q - from) ** 2 * G) / 2 * (q > from ? (2 * (m.top - m.y1)) / G / Math.max(1e-6, (m.land - from) ** 2) : 1);
      };
      const lead = Math.min(3, (m.land - m.go) * 0.16);
      const high = (q: number) => (this.company ? pushed(arc, m.go, m.land, q, 4, 0) : arc(q));
      let [a, b] = [high(t + lead), high(t - lead)];
      if (this.company) {
        // A cat never stands on its head: going up the front leads, coming down the hindquarters follow, at most this steep.
        const most = 0.6 * this.look.build.length * this.size;
        const soft = (d: number) => most * Math.tanh(d / most);
        const flat = this.look.build.hip * this.size - this.look.build.withers * this.size;
        const up = 1 - ramp(t, m.go + Math.sqrt((2 * (m.top - m.y0)) / G) - 3, m.go + Math.sqrt((2 * (m.top - m.y0)) / G) + 3);
        const d = soft(a - b - flat) + flat;
        [a, b] = [lerp(a, b + d, up), lerp(a - d, b, up)];
      }
      return { fore: a, hind: b, tuck: ramp(t, m.go, m.go + 6) * (1 - ramp(t, m.land - 6, m.land)), base: 0 };
    }
    if (m.kind === 'fly') { const y = m.pos(t)[1]; return { fore: y, hind: y, tuck: 0, base: 0 }; }
    if (m.kind !== 'go') return none;
    for (const j of m.jumps) {
      const lead = Math.min(5, (j.t1 - j.t0) * 0.2);
      if (t < j.t0 - lead || t > j.t1 + lead) continue;
      const arc = (q: number) => { const u = clamp((q - j.t0) / (j.t1 - j.t0), 0, 1); return j.high * 4 * u * (1 - u); };
      const [a, b] = [arc(t + lead), arc(t - lead)];
      return { fore: a, hind: b, tuck: clamp(Math.max(a, b) / j.high, 0, 1), base: null };
    }
    return none;
  }
  /** Height of the ground under a part of the body, softened so that steps do not make it jump. */
  protected level(x: number, z: number): number {
    if (this.flat) return 0;
    const here = this.ground(x, z);
    let sum = here;
    for (const [a, b] of AROUND) {
      const h = this.ground(x + a * this.size, z + b * this.size);
      sum += Math.abs(h - here) > 0.6 ? here : h;
    }
    return sum / (AROUND.length + 1);
  }

  // ---------------------------------------------------------------- attention, mood, voice

  protected pointOf(p: Point): (f: number) => Vec3 {
    if (typeof p === 'function') return p;
    if (Array.isArray(p)) return () => p;
    return (f) => p.headPoint(f);
  }
  /** Look at a point, a person or an animal; `null` looks ahead again. The ears turn there first. */
  lookAt(p: Point | null, t: number): this {
    this.looks.push({ t, at: p && this.pointOf(p) });
    this.looks.sort((a, b) => a.t - b.t);
    return this.touch();
  }
  /** Change the mood: face, ears, tail and neck together. */
  mood(m: AnimalMood, t: number): this {
    if (!ANIMAL_MOODS[m]) {
      const near = nearest(m, Object.keys(ANIMAL_MOODS));
      throw new Error(`Unknown mood "${m}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${Object.keys(ANIMAL_MOODS).join(', ')}. Or make your own with defineAnimalMood('${m}', ...).`);
    }
    this.moods.push({ t, m });
    this.moods.sort((a, b) => a.t - b.t);
    if (t > -1e5) this.note(`mood "${m}"`, t, t + 8);
    return this.touch();
  }
  protected moodAt(t: number): { value: (pick: (m: (typeof ANIMAL_MOODS)[string]) => number) => number; face: Expression; since: number } {
    let i = -1;
    while (i < this.moods.length - 1 && this.moods[i + 1].t <= t) i++;
    const now = ANIMAL_MOODS[i < 0 ? 'calm' : this.moods[i].m];
    const before = ANIMAL_MOODS[i < 1 ? 'calm' : this.moods[i - 1].m];
    const since = i < 0 ? -1e6 : this.moods[i].t;
    const k = i < 0 ? 1 : ramp(t, since, since + 8);
    return { value: (pick) => lerp(pick(before), pick(now), k), face: now.face, since };
  }
  /** Make its sound: the mouth opens, the neck stretches, and the sound is written down with its frame. Returns the end frame. */
  call(t: number, o: { frames?: number; kind?: string; loud?: number } = {}): number {
    const n = o.frames ?? 26;
    const k = o.loud ?? 1;
    this.sounds.push({ frame: t + 3, kind: o.kind ?? this.voice, until: t + n - 4 });
    this.pulse('neck', t, 0.16 * k, 6, n - 14, 10).pulse('face', t, -0.35 * k, 6, n - 14, 10).pulse('jaw', t + 2, 0.42 * k, 4, n - 12, 7);
    for (let f = t + 6; f < t + n - 6; f += 4) this.pulse('jaw', f, -0.14 * k, 2, 0, 2);
    this.note(o.kind ?? this.voice, t, t + n);
    return t + n;
  }

  /** Bring the mouth to a point and keep it there: to eat, drink, sniff or lick. */
  reachTo(p: Point, t: number, o: { frames?: number; until?: number; out?: number } = {}): this {
    this.reaches.push({ t, in: o.frames ?? 14, until: o.until ?? Infinity, out: o.out ?? 14, at: this.pointOf(p) });
    return this.touch();
  }
  protected reachAt(t: number): { at: Vec3; w: number } | null {
    let w = 0;
    let at: Vec3 | null = null;
    for (const r of this.reaches) {
      if (t <= r.t || t >= r.until + r.out) continue;
      const k = ramp(t, r.t, r.t + r.in) * (1 - ramp(t, r.until, r.until + r.out));
      const p = r.at(t);
      at = at ? lerp3(at, p, k) : p;
      w = Math.max(w, k);
    }
    return at && { at, w };
  }
  protected lookState(t: number, from: Vec3, yaw: number): { yaw: number; pitch: number; ear: number; eyeX: number; eyeY: number } {
    let [hy, hp, ey, ep, ear] = [0, 0, 0, 0, 0];
    for (const l of this.looks) {
      if (t < l.t - 3) break;
      let [y, p] = [0, 0];
      if (l.at) {
        const d = sub(l.at(t), from);
        y = wrapPi(Math.atan2(d[0], d[2]) - yaw);
        p = Math.atan2(d[1], Math.hypot(d[0], d[2]));
      }
      const [e, h] = [ramp(t, l.t, l.t + 3, 'out'), ramp(t, l.t + 2, l.t + 13)];
      ey = lerp(ey, clamp(y, -2.2, 2.2), e);
      ep = lerp(ep, clamp(p, -0.9, 0.9), e);
      hy = lerp(hy, clamp(y, -1.9, 1.9), h);
      hp = lerp(hp, clamp(p, -0.8, 0.8), h);
      ear = lerp(ear, l.at ? 1 : 0, ramp(t, l.t - 3, l.t + 2));
    }
    return { yaw: hy, pitch: hp, ear, eyeX: clamp((ey - hy) / 0.5, -1, 1), eyeY: clamp(-(ep - hp) / 0.5, -1, 1) };
  }
  protected random(n: number): number {
    return Math.abs(Math.sin(n * 12.9898 + this.seed * 78.233) * 43758.5453) % 1;
  }
  /** Small things that happen by themselves now and then: 0 most of the time, up to 1 for `long` frames. */
  protected twitch(t: number, salt: number, every: number, long: number, chance = 0.6): number {
    if (this.still) return 0;
    const slot = Math.floor(t / every);
    const at = slot * every + this.random(slot * 7 + salt) * (every - long);
    if (this.random(slot * 13 + salt + 5) > chance || t < at || t > at + long) return 0;
    return Math.sin((Math.PI * (t - at)) / long);
  }
  protected faceAt(t: number): AnimalFaceState {
    const mood = this.moodAt(t);
    const e = EXPRESSIONS[mood.face];
    const eased = (pick: (x: typeof e) => number) => mood.value((m) => pick(EXPRESSIONS[m.face]));
    const period = 97 + ((this.seed * 17) % 41);
    const blink = e.eyes !== 'wide' && (t + this.seed * 37) % period < 3;
    return { eyes: e.eyes, mouth: e.mouth, brow: eased((x) => x.brow) + this.channel('brow', t), browTilt: eased((x) => x.tilt) + this.channel('browTilt', t), gazeX: 0, gazeY: 0, mouthOpen: 0, blink, sweat: Math.max(e.sweat ?? 0, this.channel('sweat', t)), tears: e.tears ?? 0 };
  }

  // ---------------------------------------------------------------- reading it

  protected abstract computePose(t: number): AnimalPose;
  /** The full pose at a frame. The same frame always gives the same pose. */
  pose(t: number): AnimalPose {
    const k = Math.round(t * 100);
    let p = this.poses.get(k);
    if (!p) {
      if (this.poses.size > 600) this.poses.clear();
      this.poses.set(k, (p = this.computePose(k / 100)));
    }
    return p;
  }
  rootAt(t: number): Vec3 {
    const p = this.placeAt(t);
    return [p.x, this.level(p.x, p.z), p.z];
  }
  yawAt(t: number): number {
    return this.placeAt(t).yaw;
  }
  headPoint(t: number): Vec3 {
    const h = this.pose(t).head;
    return add(h.at, mul(h.z, this.look.build.head.length * this.size * 0.35));
  }
  /** The head as a point with its direction. */
  head(t: number): { at: Vec3; dir: Vec3; up: Vec3 } {
    const h = this.pose(t).head;
    return { at: this.headPoint(t), dir: h.z, up: h.y };
  }
  /** Between the teeth: where a stick, a fish or a key is held. See `<InMouth>`. */
  mouthPoint(t: number): Vec3 {
    const { head } = this.pose(t), long = this.look.build.head.length * this.size;
    return add(add(head.at, mul(head.z, long * 0.86)), mul(head.y, long * -0.2));
  }
  /** The teeth close on something and stay a little open around it until it lets go. */
  bite(from: number, until = 1e6): this {
    return this.pulse('jaw', from - 5, 0.3, 5, until - from, 6);
  }
  /** Hands of the first rider who holds the reins, for drawing them. */
  handsAt(t: number): { L: Vec3; R: Vec3 } | null {
    const r = this.riders.find((q) => q.hands && t >= q.from && t <= q.until);
    if (!r) return null;
    const p = r.who.pose(t);
    const [L, R, at] = [p.armL.end, p.armR.end, this.reins(t)];
    // A hand that is raised with a sword or a flag has given its rein to the other one. With none left they lie on the neck.
    const [l, q] = [ramp(dist(L, at.L), 0.1, 0.24), ramp(dist(R, at.R), 0.1, 0.24)];
    if (l >= 1 && q >= 1) return null;
    return { L: lerp3(L, R, l * (1 - q)), R: lerp3(R, L, q * (1 - l)) };
  }
  /** Something outside changed what is drawn. */
  changed(): this {
    return this.touch();
  }
  /** The gait at a frame, how much of it, and the moment of the stride: for whoever moves with it. */
  stride(t: number): { g: AnimalGait; k: number; phase: number } {
    return this.gaitAt(t);
  }
  /** Height of the ground. */
  floor(x: number, z: number): number {
    return this.ground(x, z);
  }

  // ---------------------------------------------------------------- carrying people

  /** Where somebody sits: 0 at the hips, 1 at the withers. The second rider sits behind the first. */
  seatPlace(n = 0): number {
    const worn = this.look.wear?.map((g) => gearOf(g.style).seat).filter((s) => !!s).pop();
    const bare = this.has('saddle') || worn ? worn!.place : 0.58;
    return bare - n * (0.33 / (this.look.build.length * this.size));
  }
  /** How far the seat lies above the back, in metres. */
  get seatHigh(): number {
    return Math.max(0, ...(this.look.wear ?? []).map((g) => gearOf(g.style).seat?.high ?? 0)) * this.size;
  }
  /** It carries a platform on which people sit with folded legs. */
  get platform(): boolean {
    return !!this.look.wear?.some((g) => gearOf(g.style).seat?.floor);
  }
  get stirrups(): boolean {
    return !!this.look.wear?.some((g) => gearOf(g.style).stirrups);
  }
  /** The seat: the point that carries the rider, the way it faces, and up. */
  seat(t: number, n = 0): { at: Vec3; dir: Vec3; up: Vec3 } {
    const s = trunkAt(this.pose(t), this.seatPlace(n));
    const high = n ? Math.min(this.seatHigh, 0.02 * this.size) : this.seatHigh;
    return { at: add(s.at, mul(s.y, s.up + high)), dir: s.z, up: s.y };
  }
  /** On a long or low neck the reins are held nearer, where the arms of the rider reach with bent elbows. */
  private inReach(t: number, s: { at: Vec3; dir: Vec3; up: Vec3 }, at: Vec3): Vec3 {
    const b = this.riders.find((r) => !r.seat && t >= r.from && t <= r.until)?.who.build ?? DEFAULT_BUILD;
    const r = riderAt(this, t, this.has('saddle'));
    // The lean of the seated body, as in ride.ts.
    const slope = Math.asin(clamp(s.dir[1], -1, 1));
    const lean = Math.min(r.lean + r.rock + slope * 0.1 + 0.02, Math.max(0.98, r.lean + 0.1) - Math.max(0, slope) * 1.25);
    const f = norm([s.dir[0], 0, s.dir[2]]);
    const shoulders = add(add(s.at, [0, 0.034 + r.up + Math.cos(lean) * b.shoulder, 0]), mul(f, r.up * 0.45 + Math.sin(lean) * b.shoulder));
    const d = sub(at, shoulders);
    const l = Math.hypot(...d);
    // Each hand lies a little inside of its shoulder.
    const most = Math.sqrt((b.arm * 1.86) ** 2 - (b.chest * 0.92 - 0.055) ** 2);
    return l <= most ? at : add(shoulders, mul(d, most / l));
  }
  /** Where the hands hold the reins: above the withers, giving with the neck. */
  reins(t: number): { L: Vec3; R: Vec3; at: Vec3; dir: Vec3 } {
    const p = this.pose(t);
    const s = this.seat(t);
    const ahead = clamp((this.speedAt(t) / this.size - 0.17) / 0.07, 0, 1);
    const neck = stationAt(p.neck, 2.6);
    const over = add(neck.at, mul(neck.y, neck.up + 0.055));
    const lap = add(s.at, add(mul(s.dir, 0.3), mul(s.up, 0.2)));
    const at = this.inReach(t, s, lerp3(lap, over, 0.25 + 0.6 * ahead));
    const x = p.withers.x;
    return { L: add(at, mul(x, 0.055)), R: add(at, mul(x, -0.055)), at, dir: s.dir };
  }
  /**
   * A point on the coat to touch, with the direction out of it: `neck shoulder back flank rump belly chest forehead cheek muzzle udder tail`.
   * `slide` moves along the hair, from -1 to 1: for stroking and brushing.
   */
  spot(t: number, name: AnimalSpot, side: 'L' | 'R' = 'L', slide = 0): { at: Vec3; out: Vec3 } {
    const p = this.pose(t);
    const k = side === 'L' ? 1 : -1;
    const n = p.neck.length - 1;
    // On a tall animal the hand goes to where a person can reach.
    const on = (place: number, v: number, far = 0.16) => {
      const s = trunkAt(p, place - slide * Math.min(far, 0.2 / (p.build.length * this.size)));
      let q = skinAt(s, v);
      const top = p.root[1] + 1;
      for (let i = 1; i < 24 && q.at[1] > top && Math.abs(v - 0.5) > 0.06; i++) q = skinAt(s, lerp(v, 0.5 - k * 0.32, i / 23));
      return q;
    };
    switch (name) {
      case 'neck': return skinAt(stationAt(p.neck, n * (0.45 - slide * 0.24)), 0.5 - k * 0.2);
      case 'shoulder': return on(0.95, 0.5 - k * 0.2, 0.1);
      case 'back': return on(0.55, 0.5 - k * 0.04, 0.24);
      case 'flank': return on(0.45, 0.5 - k * 0.21, 0.26);
      case 'rump': return on(0, 0.5 - k * 0.13, 0.13);
      case 'belly': return on(0.5, 0.5 - k * 0.42);
      case 'udder': return on(0.1, 0.5 - k * 0.44, 0.02);
      case 'chest': return skinAt(p.trunk[p.trunk.length - 3], k * 0.03);
      case 'forehead': return onHead(p, 0.24 + slide * 0.1, 0.5 - k * 0.02);
      case 'cheek': return onHead(p, 0.36 + slide * 0.12, 0.5 - k * 0.27);
      case 'muzzle': return onHead(p, 0.9, 0.5 - k * 0.04);
      case 'tail': return { at: p.tail[2] ?? p.tail[0], out: [0, 1, 0] };
      default: throw new Error(`There is no spot "${name}" on an animal. Use one of: ${SPOTS.join(', ')}.`);
    }
  }
  /** Where a rope is tied: the ring of the halter, or the side of the neck before the shoulder. */
  tieAt(t: number, side: 'L' | 'R' = 'L'): Vec3 {
    const p = this.pose(t);
    if (this.has('halter')) return onHead(p, 0.62, 0, 0.012 * this.size).at;
    return skinAt(stationAt(p.neck, 0.8), side === 'L' ? 0.27 : 0.73, 0.012).at;
  }
  /** A handful of mane, or the skin before the seat when there is none. */
  grip(t: number, side: 'L' | 'R', n = 0): Vec3 {
    const p = this.pose(t);
    const k = side === 'L' ? 1 : -1;
    if (n > 0) return skinAt(trunkAt(p, this.seatPlace(n) + 0.3), 0.5 - k * 0.08, 0.034).at;
    return skinAt(stationAt(p.neck, 1.7), 0.5 - k * 0.045, 0.034 + 0.02 * this.size).at;
  }
  /** Take somebody on the back. Use `hero.ride(animal, from, until)`. */
  carry(who: Actor, from: number, until: number, o?: RideOptions): Ride {
    return rideOn(this, who, from, until, o);
  }

  /** Does it wear this? */
  has(gear: string): boolean {
    return !!this.look.wear?.some((g) => g.style === gear);
  }
  static gear = gearNames;
}

