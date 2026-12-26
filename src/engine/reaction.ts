/**
 * How people answer something that happens: `reactTo({ dada, maya }, { at: 60, place: plane, kind: 'danger', strength: 0.8 })`.
 * Everybody notices it at an own moment, eyes first, does something that belongs to them, looks again or at somebody else, comes back
 * slowly and is changed afterwards. It is written once, as a score of small movements, and played by an actor (`play`) or laid over a
 * figure of a crowd (`overlay`). Only the frame number and a seed count. Runs in Node too.
 */
import { defineExpression, EXPRESSIONS, isSomebody, type Actor, type Build, type Channel, type Pose, type Side, type Somebody } from './actor.ts';
import { nearest } from './custom.ts';
import { add, clamp, dist, dot, forwardOf, lerp, lerp3, mul, ramp, rightOf, seeded, sub, twoBone, wrapPi, type EaseName, type Vec3 } from './math.ts';
import { humanNeck, keepNeck } from './neck.ts';

export type EventKind = 'danger' | 'joy' | 'shame' | 'surprise' | 'loss' | 'joke' | (string & {});
export interface Occasion {
  /** Frame on which it happens. */ at: number;
  /** Where: a point, somebody, or a place that moves. */ place: Vec3 | Somebody | ((f: number) => Vec3);
  kind: EventKind;
  /** 0.2 a cup breaks, 0.5 usual, 1 an explosion near by. */ strength?: number;
  /** Heard by everybody at once. Else those who look there see it first, and the others learn it from them. Left out: from the kind. */ loud?: boolean;
  /** Frames for which it stays worth looking at. */ long?: number;
  /** They may run away: only where there is room for it. */ flee?: boolean;
  seed?: number;
}
/** What one person does instead: words (`'goes on reading'`), or more exactly. */
export interface Own { does?: string; /** For what is done with or to somebody. */ whom?: Actor | string; /** Frames later (or earlier) than by themselves. */ late?: number; /** 0 afraid, 1 brave. */ brave?: number; /** How large, 1 is normal. */ much?: number; /** The face that stays. */ after?: string; /** Hands that are free, whatever they seem to hold: 'L', 'R', 'both', 'none'. */ hands?: Side | 'both' | 'none' }
export type But = Record<string, string | Own>;

// ---------------------------------------------------------------- the score

/** A place for a hand. On the body: metres right, up, forward from the hips. On the head: head radii from its middle, turned with it. On somebody: their back or arm. */
export type Spot3 = { on: 'body' | 'head'; right: number; up: number; forward: number } | { on: 'other'; who: Actor; right: number; up: number; forward: number } | { on: 'way'; to: (f: number) => Vec3 };
interface Pulse { ch: Channel; t: number; v: number; in: number; hold: number; out: number; ease: EaseName }
interface Reach { side: Side; t: number; in: number; end: number; out: number; to: Spot3; ease: EaseName }
export interface Score {
  name: string; does: string;
  /** First frame on which the eyes move. */ notice: number; /** They begin to do their own thing. */ start: number; /** Quiet again. */ end: number;
  size: number; pulses: Pulse[]; reaches: Reach[]; faces: { t: number; e: string }[]; looks: { t: number; at: ((f: number) => Vec3) | Spot3 | 'before'; /** Only a glance at somebody beside them: the body stays. */ aside?: boolean }[];
  /** Steps, for whoever has the feet free. */ feet: { t: number; go: 'turn' | 'back' | 'run' | 'near'; by: number; far: number }[];
}
/** What the score has to know of somebody. All places are in their own metres: of the world, or of the vehicle they sit in. */
export interface Body {
  name: string; build: Build; yaw: number; head: Vec3; root: Vec3; seed: number;
  seated: boolean; lying: boolean; asleep: boolean; /** The trunk belongs to something else: a fight, a fall. */ bound: boolean; feet: boolean;
  free: Record<Side, boolean>; child: boolean; old: boolean; brave: number; energy: number;
  /** A place of the world in the own metres. */ mine: (p: Vec3, f: number) => Vec3;
  /** The actor, when it is one. */ self?: Actor;
  /** Who is beside them. */ near?: { name: string; who?: Actor; d: number; /** 1 on their right. */ side: number; child: boolean; head: (f: number) => Vec3 };
}

// A few faces more, so that four frightened people do not have one face.
defineExpression('flinching', { eyes: 'closed', mouth: 'clench', brow: -0.4, tilt: -0.5 });
defineExpression('agape', { eyes: 'wide', mouth: 'parted', brow: 0.85, tilt: -0.6, droop: 0.6 });
defineExpression('holds breath', { eyes: 'staring', mouth: 'firm', brow: 0.75, tilt: -0.35, droop: 0.5 });
defineExpression('tense', { eyes: 'normal', mouth: 'clench', brow: -0.25, tilt: -0.55, droop: 0.6 });
defineExpression('puzzled', { eyes: 'normal', mouth: 'uneasy', brow: 0.55, tilt: 0.45 });
defineExpression('hollow', { eyes: 'heavy', mouth: 'firm', brow: 0.15, tilt: -0.55, droop: 0.8 });
defineExpression('relieved', { eyes: 'closed', mouth: 'parted', brow: 0.45, tilt: -0.5 });
const FACES: Record<string, { first: string[]; then: string[]; after: string[] }> = {
  danger: { first: ['alarmed', 'agape', 'holds breath', 'shock', 'tense'], then: ['afraid', 'tense', 'uneasy', 'agape', 'alarmed'], after: ['uneasy', 'hollow', 'tense', 'afraid'] },
  joy: { first: ['agape', 'curious', 'holds breath'], then: ['happy', 'laugh', 'smile', 'love'], after: ['smile', 'happy', 'smile'] },
  shame: { first: ['holds breath', 'agape'], then: ['uneasy', 'sad', 'worried'], after: ['uneasy', 'sad'] },
  surprise: { first: ['agape', 'holds breath', 'shock'], then: ['puzzled', 'curious', 'uneasy'], after: ['curious', 'puzzled', 'neutral'] },
  loss: { first: ['holds breath', 'agape', 'afraid'], then: ['sad', 'hollow', 'afraid', 'uneasy'], after: ['sad', 'hollow', 'weeping', 'uneasy'] },
  joke: { first: ['curious', 'holds breath', 'puzzled'], then: ['laugh', 'happy', 'laugh', 'smile'], after: ['smile', 'happy', 'smug'] },
};
/** Heard at once, how much it shakes the body, and what stays in it afterwards. */
const NATURE: Record<string, { loud: boolean; jolt: number; stays: Partial<Record<Channel, number>>; down: boolean }> = {
  danger: { loud: true, jolt: 1, stays: { bendL: 0.3, bendR: 0.22, squash: -0.012, crouch: 0.012 }, down: false },
  joy: { loud: true, jolt: 0.25, stays: { squash: 0.018, lean: -0.03 }, down: false },
  shame: { loud: false, jolt: 0.25, stays: { headPitch: 0.16, lean: 0.07, squash: -0.02 }, down: true },
  surprise: { loud: false, jolt: 0.6, stays: { lean: 0.03 }, down: false },
  loss: { loud: false, jolt: 0.2, stays: { headPitch: 0.17, lean: 0.12, squash: -0.03 }, down: true },
  joke: { loud: true, jolt: 0.1, stays: { squash: 0.012 }, down: false },
};
/** Another kind of event: `defineOccasion('disgust', { faces: { first: [...], then: [...], after: [...] }, jolt: 0.4 })`. Acts say with `defineReaction` that they fit to it. */
export function defineOccasion(kind: string, o: { faces: { first: string[]; then: string[]; after: string[] }; loud?: boolean; jolt?: number; stays?: Partial<Record<Channel, number>>; down?: boolean }): string {
  FACES[kind] = o.faces; NATURE[kind] = { loud: o.loud ?? false, jolt: o.jolt ?? 0.4, stays: o.stays ?? {}, down: o.down ?? false }; return kind;
}

/** What an act can use. Times are frames after its beginning, sizes are for a normal strength. */
export class Part {
  readonly s: Score; readonly b: Body; readonly t: number; readonly k: number; /** Frames of the main pose. */ readonly hold: number; readonly rnd: () => number;
  /** Where it happens from their own body: 1 before them, 1 on their right; and the angle to it. */ readonly ahead: number; readonly right: number; readonly angle: number;
  /** The side nearer to it. */ readonly near: Side; readonly other: Side; private place: (f: number) => Vec3; private whom?: Body['near'];
  constructor(s: Score, b: Body, t: number, hold: number, place: (f: number) => Vec3, rnd: () => number) {
    this.s = s; this.b = b; this.t = t; this.k = s.size; this.hold = hold; this.place = place; this.rnd = rnd; this.whom = b.near;
    const d = sub(b.mine(place(t), t), b.head); const flat = Math.hypot(d[0], d[2]) || 1; this.ahead = dot(d, forwardOf(b.yaw)) / flat; this.right = dot(d, rightOf(b.yaw)) / flat; this.angle = wrapPi(Math.atan2(d[0], d[2]) - b.yaw);
    this.near = this.right > 0.05 || (this.right > -0.05 && b.seed % 2 === 0) ? 'R' : 'L'; this.other = this.near === 'R' ? 'L' : 'R';
  }
  /** A small movement that comes and goes. `raw`: not larger for a stronger event. */
  p(ch: Channel, dt: number, v: number, into = 5, hold = this.hold, out = 22, ease: EaseName = 'inOut'): this {
    if (this.b.bound && !/^(head|gaze|brow|mouth)/.test(ch)) return this; if (this.b.lying && /lean|sway|crouch|lift|twist|shift/.test(ch)) return this;
    // Who sits bends from the hips; the knees have nothing to give.
    if (this.b.seated && (ch === 'crouch' || ch === 'lift')) return this;
    v *= 0.62 + 0.45 * Math.min(1.1, this.k); if (Math.abs(v) > 0.003) this.s.pulses.push({ ch, t: this.t + dt, v, in: into, hold: Math.max(0, hold), out, ease }); return this;
  }
  free(s: Side): boolean { return this.b.free[s] && !this.b.bound; }
  /** A free hand of the two, the wished one first. */
  pick(s: Side): Side | null { return this.free(s) ? s : this.free(s === 'R' ? 'L' : 'R') ? (s === 'R' ? 'L' : 'R') : null; }
  /** A hand goes somewhere, stays, and comes back. A hand that holds something keeps it: it only twitches. */
  hand(s: Side, dt: number, to: Spot3, o: { in?: number; hold?: number; out?: number; ease?: EaseName } = {}): this {
    if (!this.free(s)) return this; const into = o.in ?? 7; this.s.reaches.push({ side: s, t: this.t + dt, in: into, end: this.t + dt + into + Math.max(2, o.hold ?? this.hold), out: o.out ?? 16, to, ease: o.ease ?? 'inOut' }); return this;
  }
  onHead(s: Side, dt: number, right: number, up: number, forward: number, o?: { in?: number; hold?: number; out?: number }): this { return this.hand(s, dt, { on: 'head', right: right * (s === 'R' ? 1 : -1), up, forward }, o); }
  onBody(s: Side, dt: number, right: number, up: number, forward: number, o?: { in?: number; hold?: number; out?: number; ease?: EaseName }): this { const z = this.b.build.shoulder / 0.42; return this.hand(s, dt, { on: 'body', right: right * (s === 'R' ? z : -z), up: up * z, forward: forward * z }, o); }
  /** The arm goes straight to where it happens. */
  pointAt(s: Side, dt: number): this { return this.hand(s, dt, { on: 'way', to: this.place }, { in: 7, ease: 'back' }); }
  /** The one they do it with or to. */
  get beside(): NonNullable<Body['near']> | undefined { return this.whom; }
  lookAt(what: 'event' | 'other' | 'down' | 'up' | 'away', dt: number): this {
    const { build } = this.b; const place = this.place; const mine = this.whom?.head; const low = build.shoulder * 0.2; const s = this.right > 0 ? -1 : 1;
    if (what === 'other' && !mine) return this;
    this.s.looks.push({ t: this.t + dt, aside: what === 'other', at: what === 'event' ? place : what === 'other' ? mine! : { on: 'body', right: what === 'away' ? s * 0.8 : s * 0.12, up: what === 'up' ? 1.7 : what === 'away' ? low + 0.2 : low, forward: what === 'up' ? 0.9 : what === 'away' ? 0.6 : 0.5 } }); return this;
  }
  face(e: string, dt: number): this { this.s.faces.push({ t: Math.round(this.t + dt), e }); return this; }
  step(go: 'turn' | 'back' | 'run' | 'near', dt: number, far = 0.3, by = 0): this { if (this.b.feet) this.s.feet.push({ t: this.t + dt, go, far, by }); return this; }
}
export interface ReactionDef {
  /** To which kinds it fits, and how often. */ fits: Partial<Record<EventKind, number>>;
  /** Other ways to say it: `'goes on reading'`, `'hides behind papa'`. */ words?: RegExp;
  /** How well it suits somebody: 0 cannot, 1 normal. */ suits?: (b: Body, size: number) => number;
  /** Frames of the main pose, for strength 1. */ long?: number;
  /** Not startled first: who is calm, or stands frozen. */ jolt?: number;
  /** The face meanwhile. Left out: one that fits the event and is not that of the neighbour. */ face?: string;
  play: (r: Part) => void;
}
const hands = (b: Body) => (b.free.L ? 1 : 0) + (b.free.R ? 1 : 0); const one = (b: Body) => (hands(b) ? 1 : 0); const two = (b: Body) => (hands(b) === 2 ? 1 : 0);
const REACTIONS: Record<string, ReactionDef> = {
  // ---- danger
  ducks: { fits: { danger: 1.1 }, words: /duck|cower|crouch|covers (his|her|their)? ?head/, long: 26, suits: (b, k) => (1.5 - b.brave) * (0.4 + k), play: (r) => {
    r.p('crouch', 0, 0.17, 6, r.hold, 20).p('lean', 0, r.b.seated ? 0.4 : 0.32, 6, r.hold, 24).p('headPitch', 1, 0.34, 5, r.hold - 6, 18).p('sway', 0, -r.right * 0.16, 7, r.hold, 24);
    r.onHead(r.near, 0, 0.66, 0.84, -0.12, { in: 6, hold: r.hold - 2 }).onHead(r.other, 3, 0.54, 0.92, -0.25, { in: 7, hold: r.hold - 9, out: 20 }); r.lookAt('down', 1).lookAt('event', r.hold - 5); } },
  freezes: { fits: { danger: 1, surprise: 0.8, shame: 0.5, loss: 0.5 }, words: /freez|stiff|rooted|petrified/, long: 46, jolt: 0.35, suits: (b) => (b.old ? 1.4 : 1) * (1.2 - 0.4 * b.brave), play: (r) => {
    // Only the breath stops and the elbows come in. The eyes do the rest.
    r.p('squash', 0, 0.035, 5, r.hold, 26).p('lean', 0, -0.07 * r.ahead, 6, r.hold, 30).p('bendL', 1, 0.65, 6, r.hold, 26).p('bendR', 0, 0.9, 6, r.hold + 4, 30).p('swingL', 1, 0.1, 6, r.hold, 26); r.p('squash', r.hold + 8, -0.03, 10, 4, 18).p('headPitch', r.hold + 8, 0.1, 10, 4, 16); } },
  shields: { fits: { danger: 1 }, words: /shield|guards? (his|her|their)? ?face|arm (up )?before/, long: 24, suits: (b, k) => one(b) * (0.5 + 0.7 * k), play: (r) => {
    const s = r.pick(r.near); if (s) r.onHead(s, 0, 0.42, 0.3, 1.42, { in: 5 }); r.onBody(s === 'R' ? 'L' : 'R', 2, 0.26, 0.24, 0.2, { in: 8, hold: r.hold + 5 });
    r.p('lean', 0, -r.ahead * 0.24, 5, r.hold, 24).p('sway', 0, -r.right * 0.26, 5, r.hold, 24).p('twist', 0, -Math.sign(r.angle || 1) * 0.2, 6, r.hold, 24).p('headPitch', 0, 0.16, 5, r.hold - 4, 14).p('crouch', 0, 0.06, 6, r.hold, 20); } },
  grabs: { fits: { danger: 0.7 }, words: /grab|protect|holds? .*(child|close|him|her)|pulls? .* (close|down)/, long: 60, suits: (b) => (!b.near || !one(b) || (!b.feet && b.near.d > b.build.arm * 2.1 + 0.2) ? 0 : b.near.child && !b.child ? 5 : b.child ? 2.4 : b.near.d < 0.75 ? 0.7 : 0.25), play: (r) => {
    const n = r.beside; if (!n) return; const s: Side = n.side > 0 ? 'R' : 'L'; const o: Side = s === 'R' ? 'L' : 'R'; const up = r.b.child ? 0.3 : 0.55;
    const at = (right: number, forward: number): Spot3 => (n.who ? { on: 'other', who: n.who, right, up, forward } : { on: 'body', right: n.side * Math.min(0.5, n.d * 0.85), up: r.b.build.shoulder * 0.9, forward: 0.12 });
    const low = n.child && !r.b.child; if (!low && n.d > 0.52) r.step('near', 2, Math.min(0.5, n.d - 0.46)); r.lookAt('other', 2).p('sway', 0, n.side * (low ? 0.1 : 0.18), 7, r.hold, 26).p('lean', 0, low ? 0.16 : 0.14, 7, r.hold, 26).p('crouch', 0, low ? 0.24 : 0.04, 8, r.hold, 26).p('twist', 0, -n.side * 0.3, 7, r.hold, 24);
    r.hand(s, 0, at(n.side * 0.02, -0.13), { in: 7 }).hand(o, 3, at(-n.side * 0.13, 0.1), { in: 9, hold: r.hold - 10 }); r.lookAt('event', 16).lookAt('other', r.hold - 14); } },
  clings: { fits: { danger: 0.8, loss: 0.3 }, words: /cling|holds? on|grips?|clutch/, long: 56, suits: (b) => two(b) * (b.seated ? 1.4 : 0.8) * (b.child || b.old ? 1.5 : 1), play: (r) => {
    // The edge of the seat, or the own coat.
    if (r.b.seated) r.onBody(r.near, 0, 0.23, 0.03, 0.1, { in: 5 }).onBody(r.other, 2, 0.22, 0.04, 0.14, { in: 6, hold: r.hold + 6 }); else r.onBody(r.near, 0, 0.05, 0.33, 0.17, { in: 6 }).onBody(r.other, 2, 0.02, 0.26, 0.19, { in: 6, hold: r.hold + 5 });
    r.p('squash', 0, -0.045, 5, r.hold, 24).p('lean', 0, -r.ahead * 0.12, 6, r.hold, 24).p('sway', 0, -r.right * 0.13, 6, r.hold, 24).p('headPitch', 2, 0.1, 6, r.hold, 20).p('crouch', 0, 0.05, 6, r.hold, 20); } },
  points: { fits: { danger: 0.55, surprise: 0.8, joy: 0.3 }, words: /points?|shows/, long: 34, suits: (b) => one(b) * (b.brave + 0.3) * (b.child ? 1.4 : 1) * (b.old ? 0.6 : 1), play: (r) => {
    const s = r.pick(r.near); const n = r.beside;
    // With somebody close on that side the arm stays bent: nobody points through a face.
    if (s && n && n.d < 1 && n.side * r.right > 0.25) r.onBody(s, 2, 0.12, 0.5, 0.34, { in: 7 }); else if (s) r.pointAt(s, 2); r.p('lean', 2, r.ahead * 0.12, 7, r.hold, 20).p('sway', 2, r.right * 0.14, 7, r.hold, 20); r.lookAt('other', 14).lookAt('event', 28); } },
  'leans in': { fits: { danger: 0.45, surprise: 1, joke: 0.2, joy: 0.2 }, words: /leans? (in|out|forward|to)|peers?|stares? out|presses/, long: 58, jolt: 0.5, suits: (b, k) => (0.3 + b.brave) * (1.3 - 0.6 * k), play: (r) => {
    r.p('lean', 2, 0.1 + r.ahead * 0.22, 12, r.hold, 26).p('sway', 2, r.right * 0.24, 12, r.hold, 26).p('headPop', 6, 0.02, 8, r.hold, 14); const s = r.pick(r.near);
    // One hand over the eyes, or on the ledge before them.
    if (s && r.b.seed % 2) r.onHead(s, 6, 0.98, 0.36, 0.86, { in: 10, hold: r.hold - 12 }); else if (s) r.onBody(s, 5, 0.2, 0.3, 0.36, { in: 10, hold: r.hold - 6 }); } },
  'covers mouth': { fits: { danger: 0.6, surprise: 0.7, loss: 0.9, shame: 0.4 }, words: /mouth|gasp/, long: 48, suits: one, play: (r) => {
    const s = r.pick(r.other)!; r.onHead(s, 2, 0.04, -0.4, 1.12, { in: 8 }); if (r.b.seed % 3 === 0) r.onHead(s === 'R' ? 'L' : 'R', 6, 0.12, -0.62, 1.1, { in: 9, hold: r.hold - 10 }); else r.onBody(s === 'R' ? 'L' : 'R', 6, 0.02, 0.2, 0.2, { in: 9, hold: r.hold - 2 }); r.p('lean', 2, -r.ahead * 0.07, 8, r.hold, 24).p('headPitch', 4, 0.08, 8, r.hold, 20); } },
  'covers ears': { fits: { danger: 0.35 }, words: /ears?/, long: 30, suits: (b, k) => two(b) * k * (b.child ? 2.4 : 0.8), face: 'flinching', play: (r) => {
    r.onHead('L', 0, 1.02, -0.05, 0.05, { in: 5 }).onHead('R', 1, 1.02, -0.05, 0.05, { in: 5, hold: r.hold + 3 }).p('headPitch', 0, 0.24, 5, r.hold, 16).p('crouch', 0, 0.1, 6, r.hold, 20).p('lean', 0, 0.16, 6, r.hold, 22); } },
  'steps back': { fits: { danger: 0.8, surprise: 0.6, shame: 0.3 }, words: /steps? back|backs? (off|away)|recoil/, long: 26, suits: (b) => (b.feet ? 1.2 : 0), play: (r) => {
    const n = r.beside; r.step('back', 1, (n && n.d < 0.95 && n.side * r.right < -0.25 ? 0.13 : 0.34) * (0.6 + 0.5 * r.k)).p('lean', 0, -r.ahead * 0.2, 5, r.hold, 24).p('sway', 0, -r.right * 0.18, 5, r.hold, 24); r.onBody(r.near, 1, 0.24, 0.36, 0.32, { in: 7 }).onBody(r.other, 4, 0.32, 0.22, 0.12, { in: 8, hold: r.hold - 6 }); } },
  runs: { fits: { danger: 0 }, words: /runs?|flees?/, long: 60, suits: (b) => (b.feet ? 1 : 0), play: (r) => { r.step('run', 4, 3.4 * (0.7 + 0.5 * r.k), (r.rnd() - 0.5) * 1.1).lookAt('away', 3).lookAt('event', 34); } },
  'goes on': { fits: { danger: 0.25, joy: 0.3, shame: 0.5, surprise: 0.4, loss: 0.25, joke: 0.5 }, words: /goes on|keeps?|carries on|ignores?|does not (care|notice|look)|unmoved|reads?|eats?|calm/, long: 16, jolt: 0.25, face: 'curious', suits: (b, k) => (0.2 + b.brave) * clamp(1.4 - 1.5 * k, 0.08, 1.4), play: (r) => { r.lookAt('down', r.hold + 4).lookAt('event', r.hold + 58).lookAt('down', r.hold + 82); r.face('neutral', r.hold + 5); } },
  'sleeps on': { fits: {}, words: /sleep/, jolt: 0, face: 'asleep', play: (r) => { r.p('headRoll', 4, 0.12, 14, 20, 20).lookAt('down', 0); } },
  // ---- joy
  jumps: { fits: { joy: 1 }, words: /jump|hop/, long: 40, suits: (b, k) => (b.old ? 0.15 : 1) * (b.feet ? 1 : 0) * (b.child ? 1.8 : 0.9) * (0.3 + k), play: (r) => { for (let i = 0; i < 3; i++) r.p('crouch', i * 13, 0.09, 4, 0, 4).p('lift', i * 13 + 6, 0.13 - i * 0.03, 4, 0, 5, 'out').p('crouch', i * 13 + 13, 0.06, 2, 0, 5); r.onBody('R', 4, 0.4, 0.84, 0.1, { in: 6 }).onBody('L', 6, 0.42, 0.74, 0.12, { in: 7, hold: r.hold - 8 }); } },
  claps: { fits: { joy: 1, joke: 0.3 }, words: /clap|applau/, long: 44, suits: two, play: (r) => { for (const [s, k] of [['L', 0], ['R', 0]] as const) for (let i = 0; i < 6; i++) { r.onBody(s, k + i * 7, 0.17, 0.42, 0.27, { in: 4, hold: 1, out: 5 }); r.onBody(s, k + i * 7 + 4, 0.02, 0.42, 0.29, { in: 3, hold: 0, out: i < 5 ? 5 : 16 }); } r.p('squash', 0, 0.02, 8, r.hold, 16); } },
  'raises a fist': { fits: { joy: 0.9 }, words: /fists?|triumph|yes!/, long: 26, suits: one, play: (r) => { const s = r.pick('R')!; r.onBody(s, 0, 0.2, 0.3, 0.26, { in: 6, hold: 1, out: 4 }).onBody(s, 7, 0.4, 0.86, 0.12, { in: 5 }); r.p('lean', 0, 0.12, 6, 1, 5).p('lean', 8, -0.1, 5, r.hold, 20).p('crouch', 0, 0.07, 6, 0, 5); } },
  'smiles quietly': { fits: { joy: 0.6, joke: 0.5 }, words: /smiles?/, long: 40, face: 'smile', jolt: 0, suits: (b) => (b.old ? 2 : 0.7), play: (r) => { r.p('headRoll', 4, 0.12 * (r.b.seed % 2 ? 1 : -1), 12, r.hold, 24).p('squash', 6, 0.03, 14, 8, 22).lookAt('other', 26).lookAt('event', 56); } },
  'wipes eyes': { fits: { joy: 0.35, loss: 0.7 }, words: /wipes?|tears?/, long: 34, suits: (b) => one(b) * (b.old ? 1.6 : 0.8), play: (r) => { const s = r.pick('R')!; r.onHead(s, 10, 0.36, 0.3, 1.06, { in: 10, hold: 9, out: 5 }).onHead(s, 34, 0.34, 0.26, 1.06, { in: 8, hold: 8, out: 18 }); r.p('headPitch', 8, 0.2, 10, r.hold, 22).p('tears', 6, 0.5, 8, r.hold, 20).lookAt('down', 8).lookAt('event', 60); } },
  'hugs neighbour': { fits: { joy: 0.6 }, words: /hugs?|embrac/, long: 44, suits: (b) => (b.near && b.near.d < 0.95 && one(b) ? 1 : 0), play: (r) => { const n = r.beside; if (!n) return; const s: Side = n.side > 0 ? 'R' : 'L'; const up = 0.66; r.hand(s, 0, n.who ? { on: 'other', who: n.who, right: -n.side * 0.05, up, forward: -0.15 } : { on: 'body', right: n.side * 0.45, up: 0.36, forward: 0.1 }, { in: 9 }).p('sway', 0, n.side * 0.2, 9, r.hold, 22).lookAt('other', 2).lookAt('event', 40); } },
  // ---- shame
  'hides face': { fits: { shame: 1, loss: 0.8 }, words: /hides?|buries/, long: 54, suits: two, play: (r) => { r.onHead('L', 4, 0.32, 0.34, 1.08, { in: 10 }).onHead('R', 7, 0.32, 0.27, 1.1, { in: 10, hold: r.hold + 6 }).p('headPitch', 4, 0.4, 12, r.hold, 28).p('lean', 4, 0.2, 14, r.hold, 30).p('squash', 8, -0.04, 12, r.hold, 24).lookAt('down', 2); } },
  'looks away': { fits: { shame: 1.1, joke: 0.3 }, words: /looks? away|turns? away/, long: 56, play: (r) => { r.lookAt('away', 6).p('twist', 8, (r.right > 0 ? 1 : -1) * 0.22, 12, r.hold, 26).p('headPitch', 8, 0.16, 10, r.hold, 22).p('sway', 8, -r.right * 0.08, 12, r.hold, 24).lookAt('event', r.hold - 6).lookAt('away', r.hold + 10); } },
  'scratches neck': { fits: { shame: 0.8, joke: 0.15, surprise: 0.3 }, words: /scratch|neck|rubs/, long: 40, suits: one, play: (r) => { const s = r.pick('R')!; r.onHead(s, 4, 0.8, -0.72, -0.5, { in: 11 }).p('headRoll', 6, s === 'R' ? 0.18 : -0.18, 10, r.hold, 20).p('headPitch', 6, 0.12, 10, r.hold, 20); for (let i = 0; i < 4; i++) r.p(s === 'R' ? 'outR' : 'outL', 16 + i * 7, 0.08, 3, 0, 4); r.lookAt('down', 8); } },
  shrinks: { fits: { shame: 0.9, danger: 0.4 }, words: /shrink|small/, long: 60, suits: (b) => (b.child ? 1.8 : 0.8), play: (r) => { r.p('squash', 2, -0.08, 12, r.hold, 28).p('crouch', 2, 0.07, 12, r.hold, 26).p('lean', 2, 0.14, 12, r.hold, 28).p('headPitch', 4, 0.22, 10, r.hold, 24).onBody('L', 5, 0.02, 0.14, 0.2, { in: 10 }).onBody('R', 7, 0.03, 0.17, 0.21, { in: 10 }).lookAt('down', 4).lookAt('event', r.hold - 16); } },
  // ---- surprise
  'looks twice': { fits: { surprise: 0.9, joke: 0.3 }, words: /twice|double take/, long: 20, jolt: 0, face: 'agape', play: (r) => { r.face('neutral', 0).lookAt('down', 8).lookAt('event', 20).p('headPop', 20, 0.06, 2, 2, 8).p('lean', 20, -r.ahead * 0.16, 3, 8, 16, 'out').p('sway', 20, -r.right * 0.14, 3, 8, 16, 'out').face('agape', 21); } },
  // ---- loss
  sinks: { fits: { loss: 1 }, words: /sinks?|slumps?|collaps/, long: 90, jolt: 0, play: (r) => { r.p('squash', 10, -0.09, 26, r.hold, 40).p('lean', 10, r.b.seated ? 0.38 : 0.3, 30, r.hold, 44).p('headPitch', 16, 0.42, 26, r.hold, 40).p('crouch', 12, 0.13, 28, r.hold, 40).p('swingL', 12, 0.12, 24, r.hold, 30).p('swingR', 14, 0.16, 24, r.hold, 30); if (r.b.seated) r.onBody('L', 14, 0.09, 0.03, 0.26, { in: 20 }).onBody('R', 18, 0.1, 0.03, 0.27, { in: 20 }); r.lookAt('down', 14); } },
  comforts: { fits: { loss: 1.1, shame: 0.2 }, words: /comfort|consol|hand on/, long: 80, jolt: 0, suits: (b) => (b.near && b.near.d < 1.15 && one(b) ? (b.child ? 0.4 : 1.5) : 0), play: (r) => { const n = r.beside; if (!n) return; const s: Side = n.side > 0 ? 'R' : 'L'; r.lookAt('other', 12).hand(s, 18, n.who ? { on: 'other', who: n.who, right: -n.side * 0.13, up: 0.74, forward: 0.09 } : { on: 'body', right: n.side * n.d * 0.85, up: 0.38, forward: 0.14 }, { in: 16, out: 22 }).p('sway', 16, n.side * 0.17, 16, r.hold, 26).p('lean', 16, 0.1, 16, r.hold, 26).p('headRoll', 20, n.side * 0.12, 14, r.hold, 24); } },
  'shakes head': { fits: { loss: 0.7, shame: 0.2, danger: 0.1 }, words: /shakes?/, long: 50, jolt: 0, play: (r) => { for (let i = 0; i < 4; i++) r.p('headYaw', 12 + i * 12, (i % 2 ? -0.3 : 0.3) * (1 - i * 0.15), 5, 1, 6); r.p('headPitch', 10, 0.2, 12, r.hold, 26).p('lean', 8, 0.08, 14, r.hold, 26).lookAt('down', 8); } },
  'holds head': { fits: { loss: 0.8, danger: 0.3 }, words: /(holds?|hands? (on|to)) (his |her |their )?(head|temple)/, long: 64, suits: two, play: (r) => { r.onHead('L', 6, 0.98, 0.42, -0.1, { in: 12 }).onHead('R', 9, 0.98, 0.46, -0.14, { in: 12, hold: r.hold + 5 }).p('headPitch', 6, 0.26, 12, r.hold, 26).p('lean', 6, 0.16, 14, r.hold, 28).lookAt('down', 10); } },
  // ---- a joke
  laughs: { fits: { joke: 1.2, joy: 0.6 }, words: /laugh/, long: 46, jolt: 0, face: 'laugh', play: (r) => { r.p('lean', 4, r.b.seed % 2 ? -0.17 : 0.24, 8, r.hold, 20).p('headPitch', 4, r.b.seed % 2 ? -0.25 : 0.12, 8, r.hold, 18); for (let i = 0; i < r.hold - 4; i += 7) r.p('squash', 5 + i, 0.035, 3, 0, 4).p('mouthOpen', 5 + i, 0.7, 2, 1, 4); r.onBody('L', 5, 0.03, 0.17, 0.19, { in: 8 }); if (r.b.seed % 2 === 0) r.onBody('R', 8, 0.12, 0.05, 0.3, { in: 8 }); } },
  giggles: { fits: { joke: 0.9 }, words: /giggl|chuckl/, long: 42, jolt: 0, face: 'happy', suits: (b) => one(b) * (b.child ? 1.8 : 0.8), play: (r) => { const s = r.pick(r.other)!; r.onHead(s, 5, 0.1, -0.5, 1.12, { in: 8 }).p('headPitch', 5, 0.2, 8, r.hold, 16).p('squash', 5, -0.03, 8, r.hold, 16); for (let i = 0; i < r.hold; i += 5) r.p('squash', 7 + i, 0.025, 2, 0, 3); r.lookAt('other', 12).lookAt('event', 34); } },
  'slaps knee': { fits: { joke: 0.6 }, words: /knee|slaps?/, long: 30, jolt: 0, face: 'laugh', suits: one, play: (r) => { const s = r.pick('R')!; for (const i of [0, 1]) r.onBody(s, 4 + i * 16, 0.2, 0.42, 0.34, { in: 5, hold: 1, out: 4 }).onBody(s, 10 + i * 16, 0.13, -0.03, 0.24, { in: 3, hold: 3, out: 7 }); r.p('lean', 6, 0.3, 7, r.hold, 20); for (let i = 0; i < r.hold; i += 7) r.p('mouthOpen', 6 + i, 0.7, 2, 1, 4); } },
  'does not get it': { fits: { joke: 0.5 }, words: /not (get|understand)/, long: 40, jolt: 0, face: 'puzzled', play: (r) => { r.p('headRoll', 4, 0.22, 10, r.hold, 14).lookAt('other', 12).lookAt('event', 30).face('laugh', r.hold + 16).p('lean', r.hold + 16, -0.16, 6, 20, 16); for (let i = 0; i < 20; i += 7) r.p('mouthOpen', r.hold + 18 + i, 0.6, 2, 1, 4); } },
};
/** A reaction of your own: `defineReaction('drops the tray', { fits: { surprise: 0.5 }, play: (r) => r.onBody('R', 0, 0.3, 0.5, 0.2).p('lean', 0, -0.2) })`. */
export function defineReaction(name: string, def: ReactionDef): string { REACTIONS[name] = def; return name; }
export const reactionNames = (): string[] => Object.keys(REACTIONS);
const named = (text: string): string => {
  const t = text.trim().toLowerCase(); if (REACTIONS[t]) return t; const hit = Object.entries(REACTIONS).find(([, d]) => d.words?.test(t)); if (hit) return hit[0];
  const near = nearest(t, reactionNames()); throw new Error(`reactTo: nobody knows how one '${text}'.${near ? ` Did you mean '${near}'?` : ''} Use one of: ${reactionNames().join(', ')}. Your own: defineReaction().`);
};

// ---------------------------------------------------------------- who does what, and when

const pickOf = <T,>(list: T[], i: number): T => list[((i % list.length) + list.length) % list.length];
/** Writes the scores for all people of one event. Pure: bodies in, scores out, in the order of `bodies`. */
export function scoresOf(bodies: Body[], e: Occasion, but: But = {}): Score[] {
  const nature = NATURE[e.kind]; const faces = FACES[e.kind];
  if (!nature) { const near = nearest(e.kind, Object.keys(NATURE)); throw new Error(`reactTo: unknown kind '${e.kind}'.${near ? ` Did you mean '${near}'?` : ''} Use one of: ${Object.keys(NATURE).join(', ')}. Your own: defineOccasion().`); }
  for (const k of Object.keys(but)) if (!bodies.some((b) => b.name === k)) throw new Error(`reactTo: there is no '${k}' among them. They are: ${bodies.map((b) => b.name).slice(0, 12).join(', ')}.`);
  const strength = clamp(e.strength ?? 0.6, 0.05, 1.5); const loud = e.loud ?? nature.loud; const place = placeOf(e.place); const n = bodies.length; const long = e.long ?? 110;
  const all = bodies.map((b, i) => {
    const rnd = seeded(((e.seed ?? 1) * 97 + i * 31 + b.seed * 7 + Math.round(e.at)) * 1013); for (let k = 0; k < 3; k++) rnd();
    const own: Own = typeof but[b.name] === 'string' ? { does: but[b.name] as string } : (but[b.name] as Own | undefined) ?? {}; const p = b.mine(place(e.at), e.at); const d = dist(p, b.head); const far = 5 + 34 * strength;
    const off = Math.abs(wrapPi(Math.atan2(p[0] - b.head[0], p[2] - b.head[2]) - b.yaw)); const brave = clamp(own.brave ?? b.brave, 0, 1);
    const size = clamp(strength ** 0.75 * (0.45 + 0.75 / (1 + (d / far) ** 2)) * (1.22 - 0.44 * brave) * (own.much ?? 1), 0.12, 1.4);
    // Who is near, looks there and is young sees it first. Behind the back a silent thing is learned from the others.
    return { b: { ...b, brave }, i, rnd, own, d, size, order: d * (loud ? 0.12 : 0.3) + (loud ? 0 : off > 1.3 ? 9 : off * 2) + (b.old ? 2 : 0) + (b.asleep ? 40 : 0) - (b.child ? 0.8 : 0) + rnd() * 3.5 };
  });
  const turnOf = [...all].sort((x, y) => x.order - y.order); const span = loud ? Math.min(20, 2.7 * (n - 1)) : Math.min(46, 7 * (n - 1)); const used = new Map<string, number>(); const worn = new Map<string, number>();
  const seenOf = new Map<number, Score>(); let last = -Infinity;
  turnOf.forEach((q, rank) => {
    const { b, rnd, own, size } = q; const gap = n > 1 ? span / (n - 1) : 0; const base = e.at + (loud ? 2 + Math.min(9, q.d / 11.4) : 5);
    // Never two on one frame, while there are few enough of them to be told apart.
    let notice = Math.round(base + gap * rank + (rnd() - 0.5) * gap * 0.5 + (b.old ? 1 : 0)); if (n <= 9 && notice < last + 2) notice = last + 2; last = Math.max(last, notice); notice += own.late ?? 0;
    const free: Record<Side, boolean> = own.hands === undefined ? b.free : { L: own.hands === 'L' || own.hands === 'both', R: own.hands === 'R' || own.hands === 'both' }; const body: Body = { ...b, free };
    if (own.whom && typeof own.whom !== 'string') body.near = besideOf(body, own.whom, 'whom', notice); else if (own.whom) { const w = all.find((x) => x.b.name === own.whom); if (w?.b.self) body.near = besideOf(body, w.b.self, w.b.name, notice); }
    // The best fitting thing that nobody else did yet.
    const said = own.does ? named(own.does) : null;
    const does = said ?? Object.entries(REACTIONS).map(([name, d]) => ({ name, v: (d.fits[e.kind] ?? 0) * (d.suits?.(body, size) ?? 1) * (0.45 + rnd()) * 0.3 ** (used.get(name) ?? 0) })).concat(b.asleep && size < 0.75 ? [{ name: 'sleeps on', v: 9 }] : e.flee && size > 0.5 && b.feet ? [{ name: 'runs', v: (1.3 - b.brave) * 1.4 * (0.3 + rnd()) * 0.8 ** (used.get('runs') ?? 0) }] : []).sort((x, y) => y.v - x.v)[0].name;
    used.set(does, (used.get(does) ?? 0) + 1); const def = REACTIONS[does]; const jolt = nature.jolt * (def.jolt ?? 1) * size; const quiet = jolt < 0.12;
    const start = notice + Math.round((quiet ? 5 + rnd() * 9 : 3 + 3 * jolt + rnd() * 4) * (b.old ? 1.25 : 1)); const hold = Math.round((def.long ?? 40) * (0.72 + 0.42 * size) * (0.86 + rnd() * 0.3));
    const s: Score = { name: b.name, does, notice, start, end: start + hold + 34, size, pulses: [], reaches: [], faces: [], looks: [], feet: [] };
    if (does === 'sleeps on') { def.play(new Part(s, body, start, hold, place, rnd)); seenOf.set(q.i, s); return; }
    const r0 = new Part(s, body, notice, hold, place, rnd);
    // First the fright, and it pulls together: head down, neck short, elbows to the ribs, away from it. The two arms never alike.
    if (!quiet) {
      const [v, w] = [0.55 + rnd() * 0.5, 0.35 + rnd() * 0.5]; const [L, R] = rnd() < 0.5 ? [v, w] : [w, v];
      r0.p('headPitch', 0, 0.3 * jolt, 3, 2, 10, 'out').p('squash', 0, -0.055 * jolt, 3, 3, 12, 'out').p('crouch', 0, 0.06 * jolt, 4, 2, 12, 'out').p('lean', 0, (0.07 - r0.ahead * 0.17) * jolt, 5, 2, 14, 'out').p('sway', 0, -r0.right * 0.16 * jolt, 5, 2, 14, 'out');
      if (body.free.L) r0.p('bendL', 0, 1.25 * L * jolt, 3, 4, 14, 'out').p('swingL', 0, 0.3 * L * jolt, 3, 4, 14, 'out'); if (body.free.R) r0.p('bendR', 1, 1.25 * R * jolt, 3, 4, 14, 'out').p('swingR', 1, 0.3 * R * jolt, 3, 4, 14, 'out');
    }
    const fresh = (list: string[]): string => { const l = [...list].sort((x, y) => (worn.get(x) ?? 0) - (worn.get(y) ?? 0)); const least = worn.get(l[0]) ?? 0; const best = l.filter((x) => (worn.get(x) ?? 0) === least); const f = pickOf(best, Math.floor(rnd() * 97)); worn.set(f, (worn.get(f) ?? 0) + 1); return f; };
    if (jolt > 0.45 && rnd() < 0.55) r0.face('flinching', 0).face(fresh(faces.first), 5 + Math.round(rnd() * 3)); else r0.face(def.jolt === 0 && def.face ? def.face : fresh(faces.first), 1 + Math.round(rnd() * 2));
    r0.lookAt('event', 0);
    const r = new Part(s, body, start, hold, place, rnd); const low = /ducks|covers|shields|steps|runs/.test(does);
    // Eyes, head, and then the trunk: turned in the seat, or with real steps.
    const turned = Math.abs(r.angle); if (turned > 0.5 && does !== 'runs') r.p('twist', low ? hold - 4 : 4 + rnd() * 5, clamp(r.angle * 0.3, -0.5, 0.5) * (body.feet && turned > 1 ? 0.4 : 1), 10, long * 0.7, 34);
    if (turned > 1 && size > 0.2 && !/runs|goes on/.test(does)) r.step('turn', Math.round((low ? hold - 2 : 6) + rnd() * 7), 0, r.angle * 0.84);
    r.face(def.face ?? fresh(faces.then), def.face && def.jolt === 0 ? 1 : 7 + Math.round(rnd() * 8)); def.play(r);
    if (def.face !== 'neutral' && does !== 'goes on') r.face(own.after ?? fresh(faces.after), hold + 10 + Math.round(rnd() * 22)); else if (own.after) r.face(own.after, hold + 30);
    // Did you see that? A look at somebody else, and back.
    const planned = s.looks.some((l) => l.t > start && l.at === body.near?.head); const again = start + hold * 0.55 + rnd() * 26;
    if (!planned && body.near && rnd() < 0.7 && !/goes on|hides|looks/.test(does)) r.lookAt('other', again - start).lookAt('event', again - start + 17 + rnd() * 12);
    // It is over: some look down, some at each other, and only then where they looked before.
    const over = Math.max(hold + 34, long * (0.75 + rnd() * 0.5)); r.lookAt(nature.down || rnd() < 0.5 || !body.near ? 'down' : 'other', over); s.looks.push({ t: start + over + 42 + rnd() * 40, at: 'before' }); s.end = Math.round(start + over);
    // About half of those who turned round come back to what they did before.
    if (s.feet.some((g) => g.go === 'turn') && rnd() < 0.55) r.step('turn', over + 12 + rnd() * 34, 0, -r.angle * (0.55 + rnd() * 0.3));
    // Breath, and what stays.
    for (let i = 0; i < 4 && nature.jolt > 0.5 && size > 0.35; i++) r.p('squash', hold + 6 + i * 13, 0.026 - i * 0.004, 5, 0, 7);
    if (does !== 'goes on') for (const [ch, v] of Object.entries(nature.stays)) r.p(ch as Channel, hold, v, 30, 170, 90);
    s.looks.sort((x, y) => x.t - y.t); s.faces.sort((x, y) => x.t - y.t); seenOf.set(q.i, s);
  });
  return bodies.map((_, i) => seenOf.get(i)!);
}
const placeOf = (p: Occasion['place']): ((f: number) => Vec3) => (typeof p === 'function' ? p : isSomebody(p) ? (f) => p.headPoint(f) : () => p as Vec3);
function besideOf(b: Pick<Body, 'root' | 'yaw' | 'build'>, who: Actor, name: string, t: number): NonNullable<Body['near']> {
  const q = who.bodyAt(t).root; const d = sub(q, b.root); return { name, who, d: Math.hypot(d[0], d[2]), side: dot(d, rightOf(b.yaw)) >= 0 ? 1 : -1, child: childOf(who.build), head: (f) => who.headPoint(f) };
}
const tall = (b: Build): number => b.hip + b.torso + b.head * 1.9; const childOf = (b: Build): boolean => tall(b) < 1.45;
const GREY = (c?: string): boolean => { const m = /^#(..)(..)(..)/.exec(c ?? ''); if (!m) return false; const v = m.slice(1).map((x) => parseInt(x, 16)); return Math.min(...v) > 130 && Math.max(...v) - Math.min(...v) < 30; };
/** Old, by what one sees of them: grey hair or a white beard. */
export const oldOf = (l: { hair?: { color?: string } | null; beard?: string | null }): boolean => GREY(l.hair?.color) || GREY(l.beard ?? undefined);
export { childOf };
/** Deeds after which something is in the hands, and those that end it. */
const HOLDS = /pickUp|liftUp|receive|take$|takeOut|carry|draws|wields|push|reins|drink|hangOn/; const DROPS = /putDown|throwAt|give$|sheathes|drop/;

/** What an actor is doing on a frame, as the score wants to know it. */
export function bodyOf(a: Actor, name: string, t: number): Body {
  const c = a.bodyAt(t); const seat = a['seatAt'](t); const carried = a['carrierAt'](t); const rides = a.rides.some((r) => r.on(t)); const lying = Boolean(c.rest && c.rest.w > 0.4) || a['flats'].some((q) => t > q.t0 && t < q.out + q.back); const bound = Boolean(a['performed'](t));
  const seated = Boolean(carried) || (seat !== null && seat.w > 0.5); const face = EXPRESSIONS[a['expression'](t)]; const act = [...a.log].filter((e) => e.t <= t && (HOLDS.test(e.kind) || DROPS.test(e.kind))).sort((x, y) => y.t - x.t)[0]; const full = act ? HOLDS.test(act.kind) && (Number.isFinite(act.until) ? !/drink|push|reins/.test(act.kind) || act.until > t : true) : false;
  // A hand on a wheel, a rail or a thing of the world is busy. One that only lies somewhere on the own body is free, unless they took something.
  const busy = (s: Side): boolean => a['hands'][s].some((h) => t >= h.t && t < h.end && !(h as { ours?: true }).ours && (typeof h.target === 'function' || Array.isArray(h.target) || full));
  const E = a.trait('energy'); const r = seeded(a['seed'] * 131 + 17); r();
  return { name, build: a.build, yaw: c.yaw, head: c.headBase, root: c.root, seed: a['seed'], seated, lying, bound, asleep: face.eyes === 'closed' && face.mouth === 'flat', feet: !seated && !lying && !bound && !rides && isFree(a, t), free: { L: !lying && !busy('L'), R: !lying && !busy('R') }, child: childOf(a.build), old: oldOf(a.look), brave: clamp(0.25 + r() * 0.5 + (E - 1) * 0.15, 0.05, 0.95), energy: E, mine: (p, f) => a.mine(p, f), self: a };
}
/** True when the feet are free from a frame on: no walk, no turn, not sitting or lying. */
export const isFree = (a: Actor, t: number): boolean => a['busyUntil'] <= t && a['lastFoot']('L').land <= t && a['lastFoot']('R').land <= t && a.channel('crouch', t) < 0.16;

/** Real steps to a place nearby without turning. The foot on that side goes first, the body follows, the other foot closes. */
export function sideStep(a: Actor, to: [number, number], t: number, frames = 5): number {
  const from = a.rootAt(t);
  const go: Vec3 = [to[0] - from[0], 0, to[1] - from[2]];
  const yaw = a.channel('yaw', t);
  const first: Side = dot(go, rightOf(yaw)) >= 0 ? 'R' : 'L';
  const second: Side = first === 'R' ? 'L' : 'R';
  const end = t + frames * 2;
  const goal: Vec3 = [to[0], 0, to[1]];
  a.step(first, t + 0.5, t + frames, a['stancePoint'](goal, yaw, first), a['toeOut'](yaw, first), 0.055, 0.35);
  a.step(second, t + frames * 0.95, end - 0.5, a['stancePoint'](goal, yaw, second), a['toeOut'](yaw, second), 0.045, 0.35);
  a['pathX'].push({ t, v: from[0] }, { t: t + frames, v: lerp(from[0], to[0], 0.55) }, { t: end, v: to[0] });
  a['pathZ'].push({ t, v: from[2] }, { t: t + frames, v: lerp(from[2], to[1], 0.55) }, { t: end, v: to[1] });
  a['busyUntil'] = end;
  a['touch']();
  // The body leans over the foot that carries it. With a wide step sideways that changes at once when a foot lands, so it is spread over some frames.
  const right = rightOf(yaw);
  const load = (f: number) => {
    const l = a['foot'](f, 'L', 0), r = a['foot'](f, 'R', 0), root = a.rootAt(f);
    return l.planted === r.planted ? 0 : dot(sub((l.planted ? l : r).ankle, root), right) * 0.35;
  };
  const t0 = Math.floor(t) - 4, all = Array.from({ length: Math.ceil(end) + 9 - t0 }, (_, i) => load(t0 + i));
  for (let i = 4; i < all.length - 4; i++) {
    let mean = 0;
    for (let k = -4; k <= 4; k++) mean += (all[i + k] * (5 - Math.abs(k))) / 25;
    if (Math.abs(mean - all[i]) > 0.003) a.pulse('shiftR', t0 + i - 1, mean - all[i], 1, 0, 1, 'linear');
  }
  return end;
}

// ---------------------------------------------------------------- an actor plays it

const did = new WeakMap<Actor, [number, number][]>();
/** Is this actor just answering something with `reactTo`? Then nothing else gives them a fright. */
export const reacting = (a: Actor, f: number): boolean => Boolean(did.get(a)?.some(([p, q]) => f >= p - 16 && f <= q));
/** Where a hand of the score is, in the own metres of an actor. */
function reachPoint(a: Actor, to: Spot3, s: Side, f: number, yaw: number): Vec3 {
  if (to.on === 'body') return a.bodyPoint(f, to.right, to.up, to.forward); const c = a.bodyAt(f);
  if (to.on === 'way') { const sh = a['shoulder'](f, s); const d = sub(a.mine(to.to(f), f), sh); return add(sh, mul(d, (a.build.arm * 1.92) / Math.max(0.01, Math.hypot(...d)))); }
  if (to.on === 'other') {
    const o = to.who.bodyAt(f); const b = to.who.build; const p = add(add(o.hips, mul(o.axis, b.torso * o.squash * to.up)), add(mul(rightOf(yaw), to.right), mul(forwardOf(yaw), to.forward + Math.sign(to.forward) * b.depth * 0.6)));
    // Who has gone away is let go.
    const gone = ramp(dist(a['shoulder'](f, s), p), a.build.arm * 2.2, a.build.arm * 3); return gone ? lerp3(p, a.bodyPoint(f, s === 'R' ? 0.2 : -0.2, 0.08, 0.1), gone) : p;
  }
  // Where the head really is: on a human neck, as it will be drawn.
  const look = a['lookAngles'](f, c); const h = humanNeck({ hips: c.hips, torsoTop: c.torsoTop, torsoYaw: c.torsoYaw, headCenter: c.headBase, headYaw: c.torsoYaw + look.headYaw + a.channel('headYaw', f), headPitch: clamp(look.headPitch + a.channel('headPitch', f) + c.lean * 0.45, -0.7, 0.8), headRoll: a.channel('headRoll', f) + c.sway * 0.6, build: a.build, face: { gazeX: 0, gazeY: 0 } } as Pose); return onHead(h.headCenter, h.headYaw, h.headPitch, a.build, to);
}
/** Up to the top or the side of a head, and down again, a hand makes a bow to the outside and does not wipe over the own face. */
const bow = (r: Reach, f: number, b: Build): number => { if (r.to.on !== 'head' || r.to.up < 0 || Math.abs(r.to.right) < 0.45) return 0; const u = f < r.end ? ramp(f, r.t, r.t + r.in, 'linear') : 1 - ramp(f, r.end, r.end + r.out, 'linear'); return Math.sin(Math.PI * u) * b.head * 1.15 * Math.sign(r.to.right); };
/** A place on a head: right, up and forward in head radii. The head is an egg, and nods. */
function onHead(at: Vec3, yaw: number, pitch: number, b: Build, to: { right: number; up: number; forward: number }): Vec3 {
  const R = b.head; const [u, w] = [to.up * R * (b.headTall ?? 1), to.forward * R]; const [y, z] = [u * Math.cos(pitch) - w * Math.sin(pitch), w * Math.cos(pitch) + u * Math.sin(pitch)];
  return add(add(at, mul(rightOf(yaw), to.right * R * (b.headWide ?? 1))), add(mul(forwardOf(yaw), z), [0, y, 0]));
}
/** Bends an arm out of the way of a head: what it goes too deep is moved outwards, elbow and hand together. */
export function roundHead(l: { a: Vec3; mid: Vec3; end: Vec3 }, c: Vec3, r: number, w = 1): void {
  for (let n = 0; n < 3; n++) for (const [p, q, k] of [[l.mid, l.end, 1], [l.a, l.mid, 0]] as const) {
    const d = sub(q, p); const u = clamp(dot(sub(c, p), d) / Math.max(1e-9, dot(d, d)), 0, 1); const v = sub(add(p, mul(d, u)), c); const far = Math.hypot(...v); if (far >= r) continue;
    const out = mul(v, ((r - far) * w) / Math.max(0.02, far)); l.mid = add(l.mid, mul(out, k ? 1 - 0.5 * u : 1)); if (k) l.end = add(l.end, mul(out, 0.5 + 0.5 * u));
  }
}
const OURS = Symbol('reaction'); type Marked<T> = T & { [OURS]?: true };
/** An entry in a list by time that gives back whatever was there without us, also when it is planned later. */
function giveBack<T extends { t: number }, K extends keyof T>(list: T[], t: number, key: K, none: T[K]): T {
  const e = { t, [OURS]: true } as Marked<T>;
  Object.defineProperty(e, key, { enumerable: true, get: () => { let v = none; for (const x of list as Marked<T>[]) if (!x[OURS] && x.t < t) v = x[key]; return v; } });
  return e;
}
const byTime = (a: { t: number }, b: { t: number }) => a.t - b.t;
/** A face for a while. A face the scene sets inside that time wins. */
export function faceFor(a: Actor, e: string, t: number, until: number, accent = 0.6): void {
  if (!EXPRESSIONS[e]) throw new Error(`Unknown expression "${e}". Use one of: ${Object.keys(EXPRESSIONS).join(', ')}`);
  const list = a['faces'];
  // Taking over from our own last face, so it does not come back in between.
  for (let i = list.length - 1; i >= 0; i--) if ((list[i] as Marked<object>)[OURS] && list[i].t >= t && list[i].t <= until) list.splice(i, 1);
  list.push({ t, e, [OURS]: true } as (typeof list)[number], giveBack(list, until, 'e', a.trait('restFace')));
  list.sort(byTime);
  if (accent) a.pulse('headPop', t - 1, 0.05 * accent, 2, 0, 6);
}
/** Look at something for a while, then back to what they were looking at. */
export function lookFor(a: Actor, target: Vec3 | ((f: number) => Vec3), t: number, until: number): void {
  const list = a['looks'];
  list.push({ t, target, [OURS]: true } as (typeof list)[number], giveBack(list, until, 'target', null));
  list.sort(byTime);
}

/** Lets an actor play a score, on top of whatever else they do. What the scene orders after the event wins: its faces, its looks. */
export function play(a: Actor, s: Score, beside?: Actor): void {
  for (const p of s.pulses) a.pulse(p.ch, p.t, p.v, p.in, p.hold, p.out, p.ease);
  for (const r of s.reaches) { const list = a['hands'][r.side]; list.push({ t: r.t, in: r.in, end: r.end, out: r.out, target: (f: number) => { const q = reachPoint(a, r.to, r.side, f, a.bodyAt(f).yaw); const k = bow(r, f, a.build); const y = a.bodyAt(f).torsoYaw; return k ? add(q, add(mul(rightOf(y), k), mul(forwardOf(y), -Math.abs(k) * 0.9))) : q; }, ease: r.ease, arc: 0.02, ours: true } as (typeof list)[number]); list.sort(byTime); }
  const said = (list: { t: number }[]) => Math.min(Infinity, ...list.filter((x) => !(x as Marked<object>)[OURS] && x.t >= s.notice - 1).map((x) => x.t)); const [faces, looks] = [a['faces'], a['looks']]; const [f1, l1] = [said(faces), said(looks)];
  for (const f of s.faces) if (f.t < f1) { faces.push({ t: f.t, e: f.e, [OURS]: true } as (typeof faces)[number]); a.pulse('headPop', f.t - 1, 0.03, 2, 0, 6); }
  for (const l of s.looks) if (l.t < l1) looks.push(l.at === 'before' ? giveBack(looks, l.t, 'target', null) : ({ t: l.t, target: typeof l.at === 'function' ? l.at : { right: (l.at as { right: number }).right, up: (l.at as { up: number }).up, forward: (l.at as { forward: number }).forward }, [OURS]: true } as (typeof looks)[number]));
  faces.sort(byTime); looks.sort(byTime); a.changed();
  for (const g of [...s.feet].sort(byTime)) {
    const t = Math.max(g.t, a['busyUntil'] + 0.5); if (!isFree(a, t)) continue; const yaw = a.channel('yaw', t); const root = a.rootAt(t); const look = s.looks.find((l) => typeof l.at === 'function')?.at as ((f: number) => Vec3) | undefined; if (!look) continue; const d = sub(root, look(t)); const l = Math.hypot(d[0], d[2]) || 1; const away = Math.atan2(d[0], d[2]);
    if (g.go === 'turn') a.turnTo(yaw + g.by, t, 10 + (a['seed'] % 5)); else if (g.go === 'near') { if (beside) { const q = sub(beside.rootAt(t), root); const m = Math.hypot(q[0], q[2]) || 1; sideStep(a, [root[0] + (q[0] / m) * g.far, root[2] + (q[2] / m) * g.far], t, 5); } } else if (g.go === 'back') sideStep(a, [root[0] + (d[0] / l) * g.far, root[2] + (d[2] / l) * g.far], t, 5.5);
    else { let w = away + g.by; if (beside) { const q = sub(beside.rootAt(t), root); const to = Math.atan2(q[0], q[2]); const off = wrapPi(w - to); if (Math.hypot(q[0], q[2]) < 1.6 && Math.abs(off) < 1.15) w = to + (off < 0 ? -1.15 : 1.15); } a.walkTo([root[0] + Math.sin(w) * g.far, root[2] + Math.cos(w) * g.far], a.turnTo(w, t, 8) - 3, { style: 'run' }); }
  }
  // On the way to the head and back the arms go round it, and round that of a neighbour.
  const busy = s.reaches.filter((r) => r.to.on !== 'way' || beside); if (busy.length) a.override(s.notice, s.end + 40, (p, f) => { const own = humanNeck({ ...p }).headCenter; for (const [k, l] of [['L', p.armL], ['R', p.armR]] as const) { const w = Math.max(0, ...busy.filter((r) => r.side === k && f > r.t && f < r.end + r.out).map((r) => ramp(f, r.t, r.t + 3) * (1 - ramp(f, r.end + r.out - 3, r.end + r.out)))); if (!w) continue; if (busy.some((r) => r.side === k && r.to.on === 'head' && f > r.t && f < r.end + r.out)) p.atHead = { ...p.atHead, [k]: true }; if (beside) roundHead(l, beside.headPoint(f), beside.build.head * 0.95, w); roundHead(l, own, p.build.head * 0.92, w); } });
  keepNeck(a, s.notice, s.end + 240); a.note(`reacts: ${s.does}`, s.notice, s.end); did.set(a, [...(did.get(a) ?? []), [s.notice, s.end]]);
}

// ---------------------------------------------------------------- a figure without orders of its own

const at = (s: Score, ch: Channel, f: number): number => { let v = 0; for (const p of s.pulses) if (p.ch === ch && f > p.t && f < p.t + p.in + p.hold + p.out) v += p.v * ramp(f, p.t, p.t + p.in, p.ease) * (1 - ramp(f, p.t + p.in + p.hold, p.t + p.in + p.hold + p.out)); return v; };
const neckTime = (s: Score, f: number): number => ramp(f, s.notice - 1, s.notice + 6) * (1 - ramp(f, s.end + 160, s.end + 198));
/** Lays a score over a finished pose that stands anywhere: people of a crowd, whose movement comes from a shared sheet. The feet stay. */
export function overlay(p: Pose, s: Score, f: number, neck = true): Pose {
  if (f <= s.notice - 1) return p; const v = (ch: Channel) => at(s, ch, f); const b = p.build; const [lean, sway, twist, squash] = [v('lean'), v('sway'), v('twist'), v('squash')]; const down = Math.max(0, v('crouch')) - v('lift'); const h0 = p.hips; const F = forwardOf(p.yaw), R = rightOf(p.yaw);
  const hips = add(h0, add([0, -down, 0], mul(F, -0.2 * Math.max(0, lean)))); const [ct, st] = [Math.cos(twist), Math.sin(twist)];
  // Turned about the hips: twist, then bent to the front and to the side.
  const dir = (q: Vec3): Vec3 => { const t: Vec3 = [q[0] * ct + q[2] * st, q[1] * (1 + squash), -q[0] * st + q[2] * ct]; let [x, y, z] = [dot(t, R), t[1], dot(t, F)]; [y, z] = [y * Math.cos(lean) - z * Math.sin(lean), z * Math.cos(lean) + y * Math.sin(lean)]; [x, y] = [x * Math.cos(sway) + y * Math.sin(sway), y * Math.cos(sway) - x * Math.sin(sway)]; return add(add(mul(R, x), mul(F, z)), [0, y, 0]); };
  const move = (q: Vec3): Vec3 => add(hips, dir(sub(q, h0)));
  p.torsoTop = move(p.torsoTop); p.headCenter = move(p.headCenter); const arms = { L: { a: move(p.armL.a), mid: move(p.armL.mid), end: move(p.armL.end) }, R: { a: move(p.armR.a), mid: move(p.armR.mid), end: move(p.armR.end) } }; p.hips = hips; p.torsoYaw += twist; p.squash += squash; p.armL = arms.L; p.armR = arms.R;
  p.headYaw += twist + v('headYaw'); p.headPitch += v('headPitch') + lean * 0.45; p.headRoll += v('headRoll') + sway * 0.6; if (neck) humanNeck(p, neckTime(s, f)); const up = norm3(sub(p.torsoTop, p.hips)); const front = dir(forwardOf(p.torsoYaw - twist)); const right = dir(rightOf(p.torsoYaw - twist));
  for (const k of ['L', 'R'] as const) {
    const g = k === 'R' ? 1 : -1; const l = arms[k]; const [bend, swing] = [v(k === 'L' ? 'bendL' : 'bendR'), v(k === 'L' ? 'swingL' : 'swingR')]; let end = l.end;
    if (bend || swing) end = add(end, add(mul(front, b.arm * (0.55 * Math.sin(Math.min(1.6, bend)) + 0.8 * swing)), [0, b.arm * 0.5 * (1 - Math.cos(Math.min(1.9, bend))), 0]));
    for (const r of s.reaches) { if (r.side !== k || f <= r.t || f >= r.end + r.out) continue; const w = ramp(f, r.t, r.t + r.in, r.ease) * (1 - ramp(f, r.end, r.end + r.out)); const to = r.to; if (to.on === 'head') p.atHead = { ...p.atHead, [k]: true }; const q = to.on === 'head' ? add(onHead(p.headCenter, p.headYaw, p.headPitch, b, to), add(mul(rightOf(p.torsoYaw), bow(r, f, b)), mul(forwardOf(p.torsoYaw), -0.9 * Math.abs(bow(r, f, b))))) : to.on === 'way' ? add(l.a, mul(norm3(sub(to.to(f), l.a)), b.arm * 1.92)) : to.on === 'body' ? add(p.hips, add(mul(up, to.up), add(mul(right, to.right), mul(front, to.forward)))) : end; end = lerp3(end, q, w); }
    const moved = dist(end, l.end) > 0.004; const ik = moved ? twoBone(l.a, end, b.arm, b.arm, add(mul(right, g * 0.75), add(mul(front, -0.6), [0, -0.45, 0])), 1.15) : l; const limb = { a: l.a, mid: ik.mid, end: ik.end }; if (moved) roundHead(limb, p.headCenter, b.head * 0.92); if (k === 'L') p.armL = limb; else p.armR = limb;
  }
  if (Math.abs(down) > 0.002 || lean) for (const [leg, foot] of [['legL', 'footL'], ['legR', 'footR']] as const) { const hip = add(p[leg].a, sub(hips, h0)); if (down < 0) { p[foot] = { ...p[foot], ankle: add(p[foot].ankle, [0, -down, 0]), toe: add(p[foot].toe, [0, -down, 0]) }; } const ik = twoBone(hip, p[foot].ankle, b.leg, b.leg, add(F, mul(R, (leg === 'legR' ? 1 : -1) * 0.22)), 1.2); p[leg] = { a: hip, mid: ik.mid, end: ik.end }; }
  let e: string | undefined; for (const x of s.faces) if (x.t <= f) e = x.e; if (e && f < s.end + 200) { const q = EXPRESSIONS[e]; p.face = { ...p.face, eyes: q.eyes, mouth: q.mouth, brow: q.brow, browTilt: q.tilt, mouthOpen: Math.max(p.face.mouthOpen * 0.3, v('mouthOpen')), blink: false }; } return p;
}
/** Turns eyes and head of a finished pose to where the score looks: for whoever has nobody else to do it, such as the people of a place. */
export function lookOver(p: Pose, s: Score, f: number): Pose {
  let [y, x, ey, ex, w] = [0, 0, 0, 0, 0]; const own = p.headYaw - p.torsoYaw;
  for (const l of s.looks) {
    if (f < l.t) break; let to: Vec3 | null = null; if (typeof l.at === 'function') to = l.at(f); else if (l.at !== 'before' && l.at.on === 'body') to = add(p.hips, add(mul(rightOf(p.torsoYaw), l.at.right), add(mul(forwardOf(p.torsoYaw), l.at.forward), [0, l.at.up, 0])));
    const [e, h] = [ramp(f, l.t, l.t + 2, 'out'), ramp(f, l.t + 2, l.t + 10)]; const d: Vec3 = to ? sub(to, p.headCenter) : [0, 0, 0]; const yaw = to ? wrapPi(Math.atan2(d[0], d[2]) - p.torsoYaw) : 0; const down = to ? -Math.atan2(d[1], Math.hypot(d[0], d[2])) : 0;
    ex = lerp(ex, clamp(yaw, -1.5, 1.5), e); ey = lerp(ey, clamp(down, -0.9, 0.9), e); y = lerp(y, clamp(yaw, -1.2, 1.2) * 0.82, h); x = lerp(x, clamp(down, -0.6, 0.7) * 0.6, h); w = lerp(w, to ? 1 : 0, h);
  }
  p.headYaw = p.torsoYaw + lerp(own, y, w); p.headPitch = lerp(p.headPitch, x, w); p.face = { ...p.face, gazeX: lerp(p.face.gazeX, clamp((ex - y) / 0.55, -1, 1), Math.max(w, 0.01)), gazeY: lerp(p.face.gazeY, clamp((ey - x) / 0.5, -1, 1), Math.max(w, 0.01)) }; return p;
}
/**
 * Somebody who does one thing over and over at a place, and stops when something happens near by: the same actor, on the frames of the
 * scene. `timeOf` says which moment of the round belongs to a frame; it stands still while they look. Null when nothing reaches them.
 */
export function answering(a: Actor, events: Occasion[], o: { timeOf: (f: number) => number; seed: number; /** On the way: only head and face. */ walks?: boolean }): (Actor & { /** The moment of the round on a frame of the scene. */ round: (f: number) => number }) | null {
  const all = events.flatMap((e) => { const t = o.timeOf(e.at); const b = bodyOf(a, 'they', t); const r = seeded(o.seed * 733 + 5); r(); const body: Body = { ...b, seed: o.seed, bound: Boolean(o.walks), feet: false }; const [s] = scoresOf([body], { ...e, seed: (e.seed ?? 1) + o.seed * 7 }, { they: { late: Math.round(r() * 13) } }); return s.size < 0.17 ? [] : [s]; });
  if (!all.length) return null; const held = (f: number): number => { if (o.walks) return o.timeOf(f); let back = 0; for (const s of all) back += clamp(f - s.notice, 0, s.end + 20 - s.notice); return o.timeOf(f - back); };
  const w = Object.create(a) as Actor & { round: (f: number) => number }; w.round = held; w.pose = (f: number) => { const p = a.pose(held(f)); const out: Pose = { ...p, face: { ...p.face } }; for (const s of all) if (f >= s.notice && f < s.end + 200) { overlay(out, s, f, false); lookOver(out, s, f); humanNeck(out, neckTime(s, f)); } out.frame = f; return out; };
  w.rootAt = (f: number) => a.rootAt(held(f)); w.headPoint = (f: number) => a.headPoint(held(f)); w.handPoint = (f: number, side: Side) => { const p = w.pose(f); return (side === 'L' ? p.armL : p.armR).end; }; return w;
}
const norm3 = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(...a) || 1));

// ---------------------------------------------------------------- the one line for a scene

/** An animal: it is frightened and makes off, or lifts the head and looks. */
interface Animalish { startle?: (t: number) => number; flee?: (from: Vec3, t: number, far?: number) => number; lookAt: (p: Vec3 | null, t: number) => unknown; rootAt: (t: number) => Vec3; headPoint: (t: number) => Vec3 }
/** A crowd that answers by itself: an army of `src/crowd`. */
export interface Answers { answer(e: Occasion, but?: But): Score[] }
export type Everybody = Actor | Actor[] | Record<string, Actor | Animalish> | Answers;
const isActor = (v: unknown): v is Actor => typeof v === 'object' && v !== null && 'pose' in v && 'pulse' in v && 'trait' in v;
/** What `reactTo` gives back: who does what, from when to when. */
export interface Reactions { scores: Score[]; of: (name: string) => Score; /** In words, for looking at it before drawing. */ tell: () => string[]; /** Frame on which the last one is quiet again. */ end: number }
/**
 * Everybody answers what happens, each in the own way and at the own time. Give it after their other orders.
 * `reactTo({ dada, maya, raju }, { at: 60, place: plane, kind: 'danger', strength: 0.8 }, { dada: 'goes on reading', maya: { does: 'grabs', whom: raju } })`.
 * One actor, a list, a record, animals too, or a whole army. What hands hold stays in them, who sits or is belted stays there.
 */
export function reactTo(who: Everybody, e: Occasion, but: But = {}): Reactions {
  const done = (scores: Score[]): Reactions => ({ scores, end: Math.max(0, ...scores.map((s) => s.end)), of: (name) => { const s = scores.find((x) => x.name === name); if (!s) throw new Error(`reactTo: there is no '${name}' among them.`); return s; }, tell: () => [...scores].sort((x, y) => x.notice - y.notice).map((s) => `${s.name}: sees it on ${s.notice}, ${s.does} from ${s.start}, quiet on ${s.end}`) });
  if (typeof (who as Answers).answer === 'function') return done((who as Answers).answer(e, but));
  const list: [string, Actor | Animalish][] = isActor(who) ? [['they', who]] : Array.isArray(who) ? who.map((a, i) => [a.role && who.filter((x) => x.role === a.role).length === 1 ? a.role : `${i + 1}`, a]) : Object.entries(who as Record<string, Actor | Animalish>); const people = list.filter((x): x is [string, Actor] => isActor(x[1]));
  // Two who fight have eyes for nothing else. When it ends soon they answer then, else they fight on.
  const free = people.map(([, a]) => { const p = a['performed'](e.at)?.p; return p ? p.until + 3 : e.at; }); const fighting = people.filter((_, i) => free[i] > e.at + 90); people.splice(0, people.length, ...people.filter((x) => !fighting.includes(x))); const from = new Map(people.map(([n, a]) => { const p = a['performed'](e.at)?.p; return [n, p ? p.until + 3 : e.at]; }));
  but = Object.fromEntries([...new Set([...Object.keys(but), ...[...from].filter(([, t]) => t > e.at).map(([n]) => n)])].filter((n) => !fighting.some(([k]) => k === n)).map((n) => { const v = but[n]; const o: Own = typeof v === 'string' ? { does: v } : v ?? {}; const wait = (from.get(n) ?? e.at) - e.at; return [n, wait ? { ...o, late: (o.late ?? 0) + wait } : o]; }));
  const bodies = people.map(([name, a]) => bodyOf(a, name, from.get(name)!)); bodies.forEach((b, i) => { const near = people.filter((_, k) => k !== i).map(([name, a]) => besideOf(b, a, name, e.at)).filter((q) => q.d < 1.5).sort((x, y) => x.d - y.d + ((x.child ? -0.5 : 0) - (y.child ? -0.5 : 0)) * (b.child ? 0 : 1)); if (near.length) b.near = near[0]; });
  const own: But = Object.fromEntries(Object.entries(but).map(([k, v]) => [isActor(who) && !people.some(([n]) => n === k) ? 'they' : k, v])); const scores = scoresOf(bodies, e, own); scores.forEach((s, i) => play(people[i][1], s, bodies[i].near?.who)); noteOccasion(e, people.map((x) => x[1]));
  const place = placeOf(e.place); list.filter((x) => !isActor(x[1])).forEach(([name, q], i) => { const a = q as Animalish; const d = dist(a.rootAt(e.at), place(e.at)); const k = (e.strength ?? 0.6) / (1 + (d / 25) ** 2); const t = e.at + 1 + Math.round(d / 11.4) + (i % 4) * 2; const scared = NATURE[e.kind].jolt > 0.5 && k > 0.12; if (scared && e.flee && a.flee) a.flee(place(e.at), t, 6 + 6 * k); else if (scared) a.startle?.(t); if (!(scared && e.flee)) { a.lookAt(place(t), t + 2); a.lookAt(null, t + 70 + i * 9); } scores.push({ name, does: scared ? (e.flee ? 'flees' : 'startles') : 'looks', notice: t, start: t, end: t + 40, size: k, pulses: [], reaches: [], faces: [], looks: [], feet: [] }); });
  for (const [name] of fighting) scores.push({ name, does: 'fights on', notice: e.at, start: e.at, end: e.at, size: 0, pulses: [], reaches: [], faces: [], looks: [], feet: [] }); return done(scores);
}

const events = new WeakMap<Actor, { e: Occasion; place: (f: number) => Vec3 }[]>();
const noteOccasion = (e: Occasion, who: Actor[]): void => { const x = { e, place: placeOf(e.place) }; for (const a of who) events.set(a, [...(events.get(a) ?? []), x]); };
/** What people of a scene answered: whoever stands around looks there too, see gaze.ts. */
export const occasionsOf = (actors: Iterable<Actor>): { e: Occasion; place: (f: number) => Vec3 }[] => [...new Set([...actors].flatMap((a) => events.get(a) ?? []))];
