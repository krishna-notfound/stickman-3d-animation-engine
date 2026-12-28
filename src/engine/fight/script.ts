/**
 * The easy layer. `fight(a, b, { style: 'street', from: 30, seconds: 10, winner: 'a' })` writes a whole fight.
 * `fight(a, b, { from: 30, beats: ['a jab', 'b blocks', 'b hook > a ducks', 'a uppercut!! b flies'] })` performs your own list.
 * Both return the list of beats as text, so a written fight can be printed, changed by hand, and performed again.
 */
// Whoever asks for a fight needs every move, and first of all, so that they are always entered in the same order.
import './all.ts';
import { together } from '../aboard.ts';
import type { Actor } from '../actor.ts';
import { nearest } from '../custom.ts';
import { add, clamp, lerp, mul, norm, rightOf, seeded, type Vec3 } from '../math.ts';
import { getUp } from './falls.ts';
import { boltsOf, type Bolt } from './hero.ts';
import { allActs, allAnswers, allMoves, answerOf, findAct, findAnswer, findMove, movesOf, styleOf, type AnswerName, type Hit, type Move, type MoveCall, type StanceName, type StyleName, type Zone } from './moves.ts';
import { Fighter, type Place } from './rig.ts';
import { arm, armsOf, inHand, weaponsOf, type Arming } from './blades/arm.ts';
import { draw } from './blades/acts.ts';
import { untangle } from './blades/check.ts';
import type { Tool } from './blades/tool.ts';
import { ableOf, type Able, type Wish } from './skill/able.ts';
import { waysOf } from './skill/manner.ts';
import type { Because, Stakes, Why } from './skill/mind.ts';
import { composeMinds, type PatternName } from './skill/patterns.ts';
import { flatDist } from './space.ts';
import { headsApart } from './heads.ts';
import { carriedAway, overrun, wayOf } from './arts/street-kit.ts';
import { decision, fromBody, noteBout } from '../gaze.ts';
import { guard, stanceOf } from './stances.ts';
import { circle, facing, plant, shuffle, travel } from './steps.ts';
import { bodySpot, dirTo, headSpot, legSpot, rightOfDir } from './strikes.ts';

/** One beat as it was performed. */
export interface Beat { text: string; frame: number; end: number; /** Frame of the contact, or where it would have been. */ hit?: number; by: string; move?: string; answer?: string; power?: number }
/** A moment worth a close shot, a freeze or slow motion: from before the blow until its effect can be seen. */
export interface Best { frame: number; from: number; to: number; at: Vec3; why: 'finish' | 'heavy' | 'dodge' | 'catch' | 'clash' | 'throw'; by: string; on: string }
export interface Fight {
  hits: Hit[]; beats: Beat[]; end: number; best: Best[];
  a: Fighter; b: Fighter;
  /** Every weapon of the fight: `at(frame)`, `trail(frame)`. Draw them with `<Weapons of={fight} frame={f} />`. */
  arms: Tool[];
  /** Energy and fire that left somebody's hands: where they are on every frame, for whoever draws them. */
  bolts: Bolt[];
  /** The beats as text, to print, to change and to give back as `beats`. */
  script: string[];
  /** How it ended. `gone`: he does not get up again. */
  winner?: string; gone?: boolean;
  /** Every decision with its reason, for whoever films it, writes under it or checks it. Empty without levels. */
  why: Why[];
}
export interface FightOptions {
  style?: StyleName;
  /** First frame. Both should stand still then. */
  from: number;
  /** About how long, when no beats are given. */
  seconds?: number;
  winner?: 'a' | 'b' | 'none';
  mood?: 'comic' | 'serious';
  seed?: number;
  /** Your own list. See `fightWords()` for everything it understands. */
  beats?: string[];
  /** Names used in the beats and in the hits, instead of 'a' and 'b'. */
  names?: [string, string];
  stances?: [StanceName, StanceName];
  /** Direction to the viewer, so that chests and faces stay open to the camera. +Z is usual. */
  view?: Vec3;
  /** Walls and tables to be thrown against or through: `{ walls: [{ at, facing }], tables: [{ at, height }] }`. */
  place?: Place;
  /** What each of them fights with: `['sword', 'sword and shield']`, or one for both. See `weaponNames()`. */
  weapons?: Arming | [Arming | null, Arming | null];
  /** The one who lost gets up again at the end. */
  rise?: boolean;
  /** He has not noticed the other one and goes on standing as he stands, with the back to him for example, until something touches him or he does something himself. For attacks out of the dark. */
  unaware?: 'a' | 'b';
  /**
   * Who they are for this one fight, laid over what their designs say: `['ninja master', { level: 'beginner' }]`. As soon as one of the two has a
   * profile, or one of the three below is given, both fight with level, art and mind. Without any of it everything is as it always was.
   */
  fighters?: [Wish | null | undefined, (Wish | null)?];
  /** How serious it is: `friendly` ends with a hand, `serious` with somebody on the ground, `deadly` can end with somebody who does not get up. Never blood. */
  stakes?: Stakes;
  /** The shape of the fight: see `patternNames()`. Without it the one that suits the two is found. */
  pattern?: PatternName;
  /** Why the weaker one wins, when the script wants it: it is shown before. */
  because?: Because;
}

/** Where a move would land. */
function target(a: Fighter, b: Fighter, m: Move, hit: number, answer?: ReturnType<typeof answerOf>): Vec3 {
  if (m.contact) return m.contact(a, b, hit, answer);
  const d = dirTo(a, b, hit);
  const by: Record<Zone, () => Vec3> = { head: () => headSpot(b, hit, d), chin: () => headSpot(b, hit, d, 0, 0.9), body: () => bodySpot(b, hit, d), legs: () => legSpot(b, hit), weapon: () => add(b.bodyAt(hit, 0.7), mul(d, -0.45)), none: () => b.bodyAt(hit) };
  return by[m.zone]();
}
/** The middle one in the list for usual power, the last for full power. */
export function answerFor(m: Move, power: number, avoid = false): AnswerName {
  const l = avoid ? m.answers.avoid : m.answers.hit;
  if (!l.length) return avoid ? 'back' : 'flinch';
  return l[clamp(Math.floor(power * l.length * 0.999), 0, l.length - 1)];
}
const windOf = (m: Move, quick = 1): number => (quick >= 1 ? m.frames.wind : Math.max(8, Math.round(m.frames.wind * quick)));
/** The wind-up of this one: a beginner needs longer, a master less. */
export const windFor = (a: Fighter, m: Move, quick = 1): number => (a.ways ? a.ways.wind(m, windOf(m, quick)) : windOf(m, quick));
export interface Blow { hit: Hit; hits: Hit[]; end: number; free: number; start: number }
/** One move and its answer. `t` is the first frame of the anticipation. */
export function exchange(a: Fighter, b: Fighter, m: Move, t: number, o: { answer?: AnswerName; power?: number; /** Less anticipation, for a blow that grows out of the last one: 0.7 is quick. */ quick?: number } = {}): Blow {
  const power = clamp(o.power ?? m.power, 0.05, 1);
  const hit = Math.round(t + windFor(a, m, o.quick) + (m.runUp?.(flatDist(a.rootAt(t), b.rootAt(t)), a) ?? 0));
  const name = o.answer ?? answerFor(m, power);
  const answer = answerOf(name);
  a.foe = b;
  if (name === 'catch') for (const f of [a, b]) f.key('solid', hit - 3, hit, 0).key('solid', hit + 22, hit + 30, 1);
  a.cut(t);
  const dir = dirTo(a, b, hit);
  const [r, u, f] = m.direction;
  const force = norm(add(mul(rightOfDir(dir), r * a.m), add([0, u, 0], mul(dir, f))));
  let at = target(a, b, m, hit, answer);
  if (answer.meet) at = answer.meet(b, a, at, dir, hit);
  const missed = m.misses ? m.misses(a, b, hit, answer) : !!answer.avoids && !answer.kind;
  const call: MoveCall = { hit, at, dir, gap: m.distance, power, answer: name, missed, ...(a.ways ? { rank: a.ways.rank } : {}) };
  const done = a.ways ? a.ways.strike(a, b, m, t, call, () => m.perform(a, b, t, call) || {}) : m.perform(a, b, t, call) || {};
  const h: Hit = { frame: hit, at: done.at ?? at, dir: force, power, kind: answer.kind ?? m.kind, by: a.name, on: b.name, ...(missed ? { missed: true } : {}) };
  a.free = done.end ?? hit + m.frames.recover;
  // Seen from the viewer, the arm passes before the other one or behind, by the side on which it arrives.
  const side = b.bones(hit);
  const out = h.at[1] > side.top[1] ? h.at[0] * a.view[0] + h.at[2] * a.view[2] - side.headBase[0] * a.view[0] - side.headBase[2] * a.view[2] : 0;
  if (!m.holds) a.layer(hit - 5, hit + 7, out < -0.08 ? -0.24 : 0.28);
  if (m.holds && !missed) {
    // They hold each other: nobody is pushed away until it is over.
    const last = Math.max(a.free, done.free ?? 0);
    for (const f of [a, b]) f.key('solid', hit - 4, hit, 0).key('solid', last - 8, last, 1); b.free = done.free ?? a.free; return { hit: h, hits: [h, ...(done.hits ?? [])], end: a.free, free: b.free, start: t }; }
  if (!answer.avoids) m.before?.(a, b, h);
  const r2 = b.ways ? b.ways.answer(b, a, m, h, answer, (size) => answer.perform(b, a, h, m, size)) : answer.perform(b, a, h, m);
  const turned = missed && !!a.ways && !answer.holdsBoth && carriedAway(a.ways.rank, m, power) ? overrun(a, b, hit + 2, wayOf(a, b, hit)) + 2 : 0;
  if (a.ways && !answer.holdsBoth) a.ways.apart(a, b, hit, hit + 16);
  b.free = r2.free ?? hit + 12;
  b.open = r2.open ?? b.free;
  if (r2.end) a.free = r2.end;
  if (turned) a.free = turned;
  return { hit: h, hits: [h, ...(done.hits ?? []), ...(r2.hits ?? [])], end: a.free, free: b.free, start: t };
}

/** Archers stay where they are, unless they are too close. */
const bowGap = (r: Ring): number | undefined => ([r.a, r.b].some((f) => armsOf(f)?.kind === 'bow') ? clamp(flatDist(r.a.rootAt(r.t), r.b.rootAt(r.t)), 3.4, 6.5) : undefined);
/** Beats that are done with a weapon need one, also when nobody said which. */
function needed(o: FightOptions, names: [string, string]): string | undefined {
  for (const [i, text] of (o.beats ?? []).entries()) for (const c of clauses(text, names, i)) { const k = look(findMove, c.words)?.with?.[0]; if (k) return k; }
  return undefined;
}
interface Clause { who: 0 | 1; words: string; power: number }
/** The two people and the clock. `fight()` uses it; use it yourself for full control. */
export class Ring {
  a: Fighter; b: Fighter;
  hits: Hit[] = []; beats: Beat[] = []; best: Best[] = [];
  t: number;
  tempo: number;
  /** The last blow, for combinations. */
  private fromAbove: Fighter | null = null;
  private last: { who: Fighter; next: number } | null = null;
  names: [string, string];
  /** What the two can do, when they fight with level, art and mind. */
  able?: [Able, Able]; why: Why[] = [];
  /** Who has won, when the two have found it out by themselves, and whether the other one does not get up any more. */
  won?: Fighter; gone?: boolean;
  /** Frames before the next attack may start after the last one landed. */
  constructor(A: Actor, B: Actor, o: FightOptions) {
    const style = styleOf(o.style ?? 'street');
    this.names = o.names ?? ['a', 'b'];
    this.t = o.from;
    this.tempo = style.tempo ?? 1;
    const view = o.view ?? [0, 0, 1];
    const [p, q] = [A, B].map((x) => x.mine(x.rootAt(o.from), o.from));
    const make = (x: Actor, i: 0 | 1, from: Vec3, to: Vec3) => {
      const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]);
      const right = rightOf(yaw);
      return new Fighter(x, o.from, { name: this.names[i], lead: right[0] * view[0] + right[2] * view[2] >= -0.2 ? 'L' : 'R', stance: o.stances?.[i] ?? style.stance, seed: (o.seed ?? 1) + i * 3 });
    };
    this.a = make(A, 0, p, q);
    this.b = make(B, 1, q, p);
    this.a.place = this.b.place = o.place ?? {};
    this.a.foe = this.b;
    this.b.foe = this.a;
    this.a.view = this.b.view = [view[0], view[1], view[2]];
    if (o.unaware) (o.unaware === 'a' ? this.a : this.b).unaware = true;
    this.a.others = [this.b];
    this.b.others = [this.a];
    if (o.fighters || o.stakes || o.pattern || o.because || A.look.fights || B.look.fights) {
      const able: [Able, Able] = [ableOf(A, o.fighters?.[0], o.style), ableOf(B, o.fighters?.[1], o.style)]; this.able = able;
      for (const [i, f] of [this.a, this.b].entries()) { f.gear.able = able[i]; f.stance = o.stances?.[i] ?? able[i].art.stance; f.ways = waysOf(f); }
    }
    const gives = Array.isArray(o.weapons) ? o.weapons : [o.weapons, o.weapons];
    for (const [i, f] of [this.a, this.b].entries()) { const w = gives[i] === undefined ? style.weapons ?? needed(o, this.names) : gives[i]; if (w) arm(f, w); }
  }
  fighter(i: 0 | 1): Fighter { return i ? this.b : this.a; }
  other(f: Fighter): Fighter { return f === this.a ? this.b : this.a; }
  /** Both take their stance, at a good distance. Returns when ready. */
  ready(t = this.t, gap = 1.6, enters?: { who: Fighter; air: boolean }): number {
    const D = flatDist(this.a.rootAt(t), this.b.rootAt(t));
    if (enters) gap = D;
    let end = t;
    for (const [f, delay] of [[this.a, 0], [this.b, 5]] as const) {
      if (enters?.air && enters.who === f) { this.fromAbove = f; continue; }
      if (f.unaware) { f.key('look', t - 1, t, 0).key('alive', t - 1, t, 0.25); f.free = t; continue; }
      const o = this.other(f);
      const p = f.rootAt(t);
      const d = dirTo(f, o, t);
      const go = (D - gap) / 2;
      let e = t + delay;
      f.key('look', t, t + 6, 1);
      if (go > 0.7) e = travel(f, e, [p[0] + d[0] * go, p[2] + d[2] * go], { style: go > 2 ? 'run' : 'stalk', yaw: f.value('yaw', t) + near(Math.atan2(d[0], d[2]) - f.value('yaw', t)) });
      else { shuffle(f, e, [p[0] + d[0] * go, p[2] + d[2] * go], 13, { yaw: Math.atan2(d[0], d[2]) }); e += 13; }
      guard(f, e - 8, e + 6);
      f.face(...swapped(f.ways?.face('ready') ?? ['angry', 0.4], e - 4));
      f.free = e + 4;
      end = Math.max(end, f.free);
    }
    return (this.t = enters ? enters.who.free : end);
  }
  /** Turn to each other again and close or open the distance, when it is needed. */
  settle(f: Fighter, t: number, gap?: number): number {
    const o = this.other(f);
    const D = flatDist(f.rootAt(t), o.rootAt(t));
    const turn = Math.abs(near(facing(f, t) - f.value('yaw', t)));
    const want = gap ?? D;
    if (Math.abs(D - want) < 0.12 && turn < 0.3) return t;
    const d = dirTo(f, o, t);
    const p = f.rootAt(t);
    const k = D - want;
    // They have changed sides: whoever turns round now has the other side in front, or the viewer sees only a back.
    if (f.gear.sides && turn > 1) f.turnLead(t, rightOf(facing(f, t))[0] * f.view[0] + rightOf(facing(f, t))[2] * f.view[2] >= -0.2 ? 'L' : 'R');
    const to: [number, number] = [p[0] + d[0] * k, p[2] + d[2] * k];
    guard(f, t, t + 8);
    if (Math.abs(k) > 0.62) return travel(f, t, to, { style: o.unaware ? 'stalk' : k > 1.6 ? 'run' : 'walk', yaw: f.value('yaw', t) + near(Math.atan2(d[0], d[2]) - f.value('yaw', t)) });
    shuffle(f, t, to, 9);
    return t + 9;
  }
  /** One attack with its answer. */
  strike(who: Fighter, m: Move, o: { answer?: AnswerName; power?: number; text?: string; quick?: number } = {}): Blow {
    const wind = windFor(who, m, o.quick);
    const on = this.other(who);
    if (who.rushing?.at === who.free && !m.runUp) who.free = who.rushing.stops;
    // The same one again: the next blow grows out of the last one, before the guard is back.
    const flows = this.last && this.last.who === who && !on.down;
    let t = flows ? this.last!.next : Math.max(this.t, who.free);
    // Cuts that follow each other are quick, also when nobody asked for it.
    if (flows && m.with && o.quick === undefined) return this.strike(who, m, { ...o, quick: 0.72 });
    if (who.down) t = getUp(who, t, 'quick');
    // Put away before: it comes out again first.
    if (m.with && !inHand(who, t)) t = who.free = draw(who, t);
    if (on.down) { on.free = getUp(on, Math.max(on.free, this.t), 'normal'); t = Math.max(t, on.free); }
    // Nobody is hit twice in the same instant: the last blow has to be seen first.
    t = Math.max(t, (flows ? on.open : on.free - 4) - wind);
    const D = flatDist(who.rootAt(t), on.rootAt(t + wind));
    if (m.start) { const [lo, hi] = typeof m.start === 'number' ? [m.start - 0.35, m.start + 0.35] : m.start; if (D < lo || D > hi) t = this.settle(who, t, typeof m.start === 'number' ? m.start : clamp(D, lo + 0.1, hi - 0.1)); else if (typeof m.start !== 'number' && Math.abs(near(facing(who, t) - who.value('yaw', t))) > 1.2) t = this.settle(who, t, D); }
    else if (D > m.distance + 0.5 || Math.abs(near(facing(who, t) - who.value('yaw', t))) > 0.6 || D < (who.ways ? Math.min(0.72, m.distance - 0.1) : 0.4)) t = Math.max(t, this.settle(who, t, clamp(D, m.distance, m.distance + 0.3)));
    if (Math.abs(near(facing(on, t) - on.value('yaw', t))) > 0.6 && on.free < t + 4 && on.lost < t + wind && !on.unaware) this.settle(on, Math.max(t - 2, on.free));
    t = Math.round(t);
    const r = exchange(who, on, m, t, o);
    on.unaware = who.unaware = false;
    const [f0, k0] = who.ways?.face('strike') ?? ['effort', 0.4]; const [f1, k1] = who.ways?.face('after') ?? ['angry', 0];
    who.face(f0, r.hit.frame - 5, k0);
    who.face(f1, r.hit.frame + 9, k1);
    this.hits.push(...r.hits);
    const answer = o.answer ?? answerFor(m, o.power ?? m.power);
    const P = r.hit.power;
    this.beats.push({ text: o.text ?? this.say(who, m.name, answer, P, m), frame: t, end: Math.max(r.end, r.free), hit: r.hit.frame, by: who.name, move: m.name, answer, power: P });
    const why = m.kind === 'throw' ? 'throw' : answer === 'catch' ? 'catch' : r.hit.kind === 'clash' && P > 0.6 ? 'clash' : r.hit.missed ? (P > 0.55 ? 'dodge' : null) : on.down ? 'finish' : P >= 0.7 && r.hit.kind !== 'block' ? 'heavy' : null;
    if (why) this.best.push({ frame: r.hit.frame, from: r.hit.frame - 5, to: r.hit.frame + (why === 'finish' ? 16 : 9), at: r.hit.at, why, by: who.name, on: on.name });
    // After a blow that is stopped or misses, the other one may answer at once.
    this.last = m.holds || on.down || answer === 'catch' || answerOf(answer).holdsBoth ? null : { who, next: m.kind === 'punch' ? r.hit.frame + 3 : m.with ? r.hit.frame + (r.hit.missed ? 9 : 5) : r.end - 2 };
    this.t = answerOf(answer).avoids ? Math.min(r.end, r.hit.frame + 6) : r.end;
    return r;
  }
  private say(who: Fighter, move: string, answer: string, power: number, m: Move): string {
    const mark = power >= 0.88 ? '!!' : power > m.power + 0.12 ? '!' : power < m.power - 0.12 ? '?' : '';
    return `${who.name} ${move}${mark} > ${this.other(who).name} ${answer}`;
  }
  /** The end without a blow: one of them gives up, and the other one is good enough to stop. */
  surrender(f: Fighter, to: Fighter): void {
    const t = Math.round(Math.max(this.t, f.free)) + 2;
    const r = answerOf('giveup').perform(f, to, { frame: t, at: f.bodyAt(t, 0.6), dir: dirTo(to, f, t), power: 0.3, kind: 'fall', by: to.name, on: f.name }, movesOf('street')[0]);
    f.free = r.free ?? t + 24;
    this.best.push({ frame: t, from: t - 12, to: t + 24, at: f.bodyAt(t, 0.7), why: 'finish', by: to.name, on: f.name });
    this.beats.push({ text: `${f.name} giveup`, frame: t, end: f.free, by: f.name, answer: 'giveup' });
    to.free = Math.max(to.free, f.free);
    this.t = f.free;
  }
  /** Something one of them does alone. */
  act(who: Fighter, name: string, amount?: number, together = false): number {
    const d = findAct(name)!;
    this.last = null;
    if (who.rushing?.at === who.free && !d.flows) who.free = who.rushing.stops;
    const was = this.beats[this.beats.length - 1];
    const t = Math.round(d.grows && was?.by === who.name && was.hit !== undefined ? was.hit + 2 : Math.max(together ? 0 : this.t, who.free));
    const r = d.perform(who, this.other(who), t, amount);
    who.unaware = false;
    const end = typeof r === 'number' ? r : r.end;
    if (typeof r !== 'number') this.hits.push(...(r.hits ?? []));
    who.free = end;
    this.beats.push({ text: `${who.name} ${d.name}${amount ? ` ${amount}` : ''}`, frame: t, end, by: who.name });
    this.t = together ? Math.max(this.t, end) : end;
    return end;
  }
  finish(until: number, stays: (f: Fighter) => boolean): void {
    // With levels and arts people stand in many ways: bent, near, getting up under each other. Old fights stay as they are.
    if (this.able) headsApart(this.a, this.b, this.a.start, until, this.hits.filter((h) => !h.missed).map((h) => h.frame));
    const tools = weaponsOf([this.a, this.b]);
    if (tools.length > 1) for (let i = 0; i < 3 && untangle(tools, this.a.start, until); i++);
    for (const f of [this.a, this.b]) f.hold(f.down && stays(f) ? 1e6 : Math.max(until, f.free), f === this.fromAbove ? { in: 0 } : {});
    // Asks for the whole pose, so it comes after the fight is part of the actor.
    for (const t of tools) t.reachOrLetGo(this.a.start, until);
  }
}
const near = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
const swapped = ([e, k]: [string, number], t: number): [string, number, number] => [e, t, k];

// ---------------------------------------------------------------- reading beats
const MARK = /(!+|\?)\s*$/;
function clauses(text: string, names: [string, string], line: number): Clause[] {
  const who = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const parts = text.split(new RegExp(`\\s*(?:>|→|;|,)\\s*|(?<=[!?])\\s+(?=(?:${who})\\s)`, 'i')).map((s) => s.trim()).filter(Boolean);
  let last: 0 | 1 = 0;
  return parts.map((p, i) => {
    const m = p.match(new RegExp(`^(${who}|both)\\b\\s*(.*)$`, 'i'));
    if (!m && !i) throw new Error(`Beat ${line + 1} "${text}": begin with who does it, "${names[0]}" or "${names[1]}". For example "${names[0]} jab > ${names[1]} ducks".`);
    const me = (m ? (m[1].toLowerCase() === names[1].toLowerCase() ? 1 : 0) : 1 - last) as 0 | 1;
    let words = m ? m[2] : p;
    if (m?.[1].toLowerCase() === 'both') words = `both ${words}`;
    const mark = words.match(MARK)?.[1] ?? '';
    last = me;
    return { who: me, words: words.replace(MARK, '').trim(), power: mark === '?' ? -0.25 : mark.length >= 2 ? 1 : mark.length ? 0.25 : 0 };
  });
}
const SMALL = /^(?:does|gives|throws|lands|goes|a|an|the|with|his|her|their|is|gets|big|hard)\s+/i;
const bare = (s: string) => { let w = s; while (SMALL.test(w)) w = w.replace(SMALL, ''); return w; };
const look = <T>(find: (w: string) => T | undefined, words: string): T | undefined => find(words) ?? find(bare(words)) ?? find(words.replace(/\s*\d+.*$/, '')) ?? find(bare(words).replace(/\s*\d+.*$/, ''));
function unknown(text: string, words: string, line: number): Error {
  const all = [...allMoves(), ...allAnswers(), ...allActs()].map((m) => m.name);
  const n = nearest(bare(words), all);
  return new Error(`Beat ${line + 1} "${text}": "${words}" is not known.${n ? ` Did you mean "${n}"?` : ''}\nMoves: ${allMoves().map((m) => m.name).join(', ')}.\nAnswers: ${allAnswers().map((m) => m.name).join(', ')}.\nAlone: ${allActs().map((m) => m.name).join(', ')}.`);
}
/** Everything the beat reader understands, by kind. */
export const fightWords = (style?: StyleName): { moves: string[]; answers: string[]; alone: string[] } => ({ moves: (style ? movesOf(style) : allMoves()).map((m) => m.name), answers: allAnswers().map((m) => m.name), alone: allActs().map((m) => m.name) });

/** The very name of an answer: 'knees' is what happens to him, and not the blow 'knee' with an s. */
const named = (words: string): boolean => { const w = bare(words).toLowerCase(); return allAnswers().some((a) => a.name === w) && !allMoves().some((m) => m.name === w); };
/** Perform a list of beats in a ring. */
export function playBeats(ring: Ring, beats: string[]): void {
  const list = beats.flatMap((text, line) => clauses(text, ring.names, line).map((c) => ({ ...c, text, line })));
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const f = ring.fighter(c.who);
    const next = list[i + 1];
    const m = look(findMove, c.words);
    if (m) {
      // The next line belongs to it when it is the other one's answer.
      // On the same line an answer called by its own name is an answer, also when a move sounds like it: 'a cross > b knees'.
      const exact = next?.line === c.line ? allAnswers().find((q) => q.name === bare(next.words).toLowerCase()) : undefined;
      const answer = next && next.who !== c.who ? exact ?? (named(next.words) || !look(findMove, next.words) ? look(findAnswer, next.words) : undefined) : undefined;
      const own = ring.able ? m.power * (0.45 + 0.9 * f.ways!.force) : m.power;
      let power = c.power === 1 ? 1 : clamp(own + c.power, 0.1, 1);
      if (answer?.down && !answer.avoids && power < 0.7 && answer.name === 'fly') power = 0.7;
      ring.strike(f, m, { answer: answer?.name ?? (c.power < 0 ? answerFor(m, 0.3, true) : undefined), power });
      if (answer) i++;
      continue;
    }
    const act = look(findAct, c.words);
    if (act) { ring.act(f, act.name, Number(c.words.match(/\d+(\.\d+)?/)?.[0]) || undefined); continue; }
    const alone = look(findAnswer, c.words);
    if (alone) {
      // An answer without a blow: ducks, falls or gives up by themselves.
      const o = ring.other(f);
      const t = Math.round(Math.max(ring.t, f.free)) + 6;
      const r = alone.perform(f, o, { frame: t, at: f.bodyAt(t, 0.5), dir: mul(dirTo(f, o, t), -1), power: 0.5, kind: 'fall', by: o.name, on: f.name }, movesOf('street')[0]);
      f.free = r.free ?? t + 20;
      ring.hits.push(...(r.hits ?? []));
      ring.beats.push({ text: `${f.name} ${alone.name}`, frame: t, end: f.free, by: f.name, answer: alone.name });
      ring.t = f.free;
      continue;
    }
    throw unknown(c.text, c.words, c.line);
  }
}

// ---------------------------------------------------------------- writing a fight
/**
 * Writes or performs a fight between two people who stand somewhere near each other. Distance, turning, getting up and
 * rhythm are looked after. Everything is in normal time: slow motion is applied outside, `best` says where.
 */
export function fight(A: Actor, B: Actor, o: FightOptions): Fight {
  together([A, B], o.from, 'fight()');
  const style = styleOf(o.style ?? 'street');
  const perform = (seconds?: number, variant = 0): Ring => {
    const ring = new Ring(A, B, o);
    // An entrance as the first beat: a leap or a dash needs the whole way.
    const first = o.beats?.length ? clauses(o.beats[0], ring.names, 0)[0] : undefined;
    const act = first && (look(findAct, first.words) ?? (look(findMove, first.words)?.runUp ? { enters: true as const } : undefined));
    let t = ring.ready(o.from, bowGap(ring) ?? style.gap ?? (armsOf(ring.a) || armsOf(ring.b) ? 1.9 : 1.6), act?.enters ? { who: ring.fighter(first!.who), air: act.enters === 'air' } : undefined);
    const prepare = style.prepare ?? (armsOf(ring.a) || armsOf(ring.b) ? styleOf('sword').prepare : undefined);
    for (const f of [ring.a, ring.b]) if (prepare) { f.free = prepare(f, ring.other(f), Math.max(o.from, f.free - 4)); t = Math.max(t, f.free); }
    ring.t = act?.enters ? ring.t : Math.max(ring.t, t);
    if (o.beats) playBeats(ring, o.beats);
    else (ring.able ? composeMinds : style.compose ?? compose)(ring, { ...o, seconds }, variant);
    return ring;
  };
  const wish = o.seconds ?? 10;
  let ring = perform(wish);
  // Written several times, with more or less in the middle and other choices, until the length is right and every blow arrives.
  // The first good one is taken, so the same wish always gives the same fight.
  if (!o.beats) {
    const off = (q: Ring) => (Math.max(q.t, q.a.free, q.b.free) - o.from) / 30 - wish;
    const faults = (q: Ring) => Math.max(0, Math.abs(off(q)) - 0.7) + 15 * short(q);
    let least = faults(ring);
    for (let i = 1, ask = wish - off(ring) * 0.7; i < 12 && least > 0.35; i++) {
      const other = perform(Math.max(3, ask), i >> 1);
      const n = faults(other);
      if (Math.abs(off(other)) > 0.7) ask -= off(other) * 0.5;
      if (n < least) [ring, least] = [other, n];
    }
  }
  const won = ring.able && !o.beats ? ring.won ?? null : o.winner === 'none' ? null : o.winner === 'b' ? ring.b : o.winner === 'a' ? ring.a : ring.a.down && !ring.b.down ? ring.b : ring.b.down && !ring.a.down ? ring.a : null;
  const lost = won && ring.other(won).down ? ring.other(won) : null; const over = lost && decision(ring.hits, lost.name);
  let end = Math.max(ring.t, ring.a.free, ring.b.free);
  // Whoever has lost the other one finds him again before it is over.
  for (const f of [ring.a, ring.b]) if (!f.down && f.lost > end - 14) end = f.lost + 14;
  if (won && lost && over) end = Math.max(end, makeRoom(won, lost, over));
  if (won && style.finish) end = Math.max(end, style.finish(won, ring.other(won), won.free, true));
  if (o.rise && !ring.gone) for (const f of [ring.a, ring.b]) if (f.down) { f.free = getUp(f, f.free + 12, 'slow'); end = Math.max(end, f.free); }
  end = Math.round(end + 6);
  ring.finish(end, () => !o.rise || !!ring.gone);
  ring.hits.sort((x, y) => x.frame - y.frame);
  for (const f of [ring.a, ring.b]) f.actor.log.push({ t: o.from, kind: 'fight', until: end });
  noteBout({ from: o.from, end, who: [A, B], names: ring.names, hits: ring.hits, beats: ring.beats, ...(won && lost && over ? { ...over, winner: won.actor, fallen: lost.actor } : {}) });
  return { hits: ring.hits, beats: ring.beats, end, best: ring.best, bolts: [...boltsOf(ring.a), ...boltsOf(ring.b)], arms: weaponsOf([ring.a, ring.b]), a: ring.a, b: ring.b, script: ring.beats.map((b) => b.text), why: ring.why.sort((x, y) => x.frame - y.frame), ...(ring.won ? { winner: ring.won.name, gone: !!ring.gone } : {}) };
}

/** Nobody lies under the feet of the winner: when the loser comes down there, the winner takes a step back in time. Returns when both feet stand. */
function makeRoom(won: Fighter, lost: Fighter, over: { decided: number; landed: number }): number {
  const rest = Math.max(over.landed + 8, won.free, lost.free) + 4; const body = lost.look(rest); const root = won.rootAt(rest);
  const toes = (['L', 'R'] as const).map((s) => won.footAt(s, rest).p);
  // A head is much thicker than a leg: a foot beside its middle is a foot in the face.
  const need = Math.max(0.34 - Math.min(fromBody(root, body).d, ...toes.map((p) => fromBody(p, body).d)), lost.build.head + 0.24 - Math.min(...toes.map((p) => flatDist(p, body.headCenter))));
  // Somebody who walks or jumps away by himself needs no help, and a foot that is put on the loser on purpose stays there.
  if (need <= 0.02 || (['L', 'R'] as const).some((s) => won.footAt(s, rest).p[1] - won.actor.groundAt(root[0], root[2]) > 0.08)) return 0;
  const t = Math.round(Math.max(over.decided + 12, Math.min(over.landed - 13, won.free))); const at = won.rootAt(t); if (flatDist(won.rootAt(t), won.rootAt(rest)) > 0.12) return 0;
  const away = dirTo(lost, won, over.decided); const go = Math.min(0.75, need + 0.1);
  return shuffle(won, t, [at[0] + away[0] * go, at[2] + away[2] * go], 13, { yaw: won.value('yaw', t) }) + 2;
}

/** The blow that stays furthest from its target, in metres beyond what the eye forgives. */
function short(ring: Ring): number {
  let worst = 0;
  for (const h of ring.hits) {
    if (h.missed || (h.kind !== 'punch' && h.kind !== 'kick' && h.kind !== 'block')) continue;
    const a = h.by === ring.a.name ? ring.a : ring.b;
    const far = (p: Vec3) => Math.hypot(p[0] - h.at[0], p[1] - h.at[1], p[2] - h.at[2]);
    const c = a.bones(h.frame);
    const reach = Math.min(far(a.handAt(h.frame, 'L')), far(a.handAt(h.frame, 'R')), far(a.footAt('L', h.frame).p), far(a.footAt('R', h.frame).p), far(c.headBase) - a.build.head);
    const tooFar = (['L', 'R'] as const).map((s) => { const p = a.handAt(h.frame, s); const q = a.shoulder(h.frame, s); return far(p) < 0.05 ? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - a.build.arm * 2.3 : 0; });
    if (reach < 0.05) worst = Math.max(worst, ...tooFar);
  }
  return Math.max(0, worst - 0.02);
}
/**
 * The shape of a good fight: they measure each other, test, exchange, the one who will win gets into trouble, turns it round,
 * and ends it with one clear blow. Fast parts are short and stand between still ones.
 */
function compose(ring: Ring, o: FightOptions, variant: number): void {
  const r = seeded((o.seed ?? 1) * 7919 + 13 + variant * 101);
  const style = o.style ?? 'street';
  const pool = movesOf(style).filter((m) => (m.often ?? 1) > 0);
  if (!pool.length) throw new Error(`The style "${style}" has no moves yet. Use one of: ${['street', 'boxing', 'martial', 'hero', 'mass'].filter((s) => movesOf(s).length).join(', ')}.`);
  const start = o.from;
  const goal = start + (o.seconds ?? 10) * 30;
  const win = o.winner === 'b' ? ring.b : ring.a;
  const lose = ring.other(win);
  const comic = o.mood === 'comic';
  const used: string[] = [];
  /** A move that was not seen just before, by weight. */
  const pick = (ok: (m: Move) => boolean): Move => {
    // Somebody who is bent over is hit from below or on the head, not in the belly again.
    const bent = ring.beats[ring.beats.length - 1]?.answer === 'fold';
    const fits = (m: Move) => ok(m) && !(bent && m.zone === 'body' && !m.holds);
    let list = pool.filter((m) => fits(m) && !used.slice(-3).includes(m.name));
    if (!list.length) list = pool.filter(fits);
    if (!list.length) list = pool.filter(ok);
    if (!list.length) list = pool;
    let x = r() * list.reduce((s, m) => s + (m.often ?? 1), 0);
    const m = list.find((q) => (x -= q.often ?? 1) <= 0) ?? list[0];
    used.push(m.name);
    return m;
  };
  const from = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
  const avoid = (m: Move) => from(m.answers.avoid.length ? m.answers.avoid : ['back']);
  const soft = (m: Move): AnswerName[] => { const l = m.answers.hit.filter((n) => !answerOf(n).down); return l.length ? l : ['stagger']; };
  const stands = (m: Move) => m.answers.hit.some((n) => !answerOf(n).down);
  const light = (m: Move) => stands(m) && m.power <= 0.55 && !m.holds && !m.start;
  const middle = (m: Move) => stands(m) && m.power > 0.4 && m.power < 0.85 && !m.holds && !m.start;
  const left = () => goal - ring.t;
  const rest = (n: number) => { ring.t = Math.max(ring.t, ring.a.free, ring.b.free) + Math.round(n); };
  /** Frames for the last blow, the fall and the look at it. */
  const END = 86;
  /** Some quick blows of one of them in one breath. `lands` says which of them arrive. */
  const flurry = (w: Fighter, lands: boolean[], heavy = false) => lands.forEach((yes, i) => {
    const m = pick(heavy && i === lands.length - 1 ? middle : light);
    // While somebody still reels nobody can jump out of the way with grace: a guard is all there is time for.
    ring.strike(w, m, { answer: yes ? from(soft(m)) : i && m.answers.avoid.includes('block') ? 'block' : avoid(m) });
  });

  // 1. They measure each other.
  if (left() > END + 230) {
    const w = r() < 0.5 ? win : lose;
    ring.act(w, 'circles', undefined, true);
    if (left() > END + 300 && r() < 0.6) ring.act(ring.other(w), comic ? 'taunts' : 'waits');
  }
  // 2. Testing, then exchanges. Quick groups of blows stand between moments of stillness.
  let w = r() < 0.6 ? lose : win;
  const first = pick((q) => light(q) && q.part !== 'end');
  if (left() > END + 150) { ring.strike(w, first, { answer: avoid(first) }); w = ring.other(w); }
  for (let n = 0; left() > END + 150; n++) {
    flurry(w, n % 2 ? [false, true, true] : [true, false, r() < 0.7], true);
    w = ring.other(w);
    if (left() < END + 150) break;
    const x = r();
    if (x < 0.35) ring.act(w, 'backs off', undefined, true);
    else if (x < 0.6) ring.act(w, 'circles', undefined, true);
    else if (x < 0.75) ring.act(w, 'feints');
    else rest(10 + r() * 8);
  }
  // 3. Trouble: the later winner takes the worst of it.
  if (left() > END + 95) {
    flurry(lose, [true]);
    const m = pick((q) => middle(q) || (left() > END + 190 && q.power >= 0.6 && !q.holds));
    const falls = left() > END + 165;
    const down = m.answers.hit.filter((n) => answerOf(n).down);
    ring.strike(lose, m, { answer: falls ? from(down.length ? down : ['down']) : from(soft(m)), power: Math.max(0.6, Math.min(0.8, m.power)) });
    if (win.down) {
      // Everything is quiet for a moment, and the other one enjoys it.
      win.free = Math.max(win.free, ring.t) + 6;
      if (left() > END + 120) ring.act(lose, 'taunts', undefined, true);
      ring.act(win, r() < 0.5 ? 'springs up' : 'gets up');
    }
  }
  // 4. The turn: a big blow comes, and now it does not land.
  if (left() > END + 28) {
    const m = pick((q) => middle(q) && q.answers.avoid.length > 0);
    ring.strike(lose, m, { answer: m.answers.avoid.includes('catch') && left() > END + 70 && r() < 0.5 ? 'catch' : avoid(m) });
  }
  if (left() > END + 12) flurry(win, left() > END + 36 ? [true, true] : [true]);
  // 5. One clear end.
  if (o.winner === 'none') { rest(4); ring.act(win, 'backs off', undefined, true); ring.act(lose, 'backs off'); return; }
  const time = left() > 105 ? 99 : 45;
  const last = pick((q) => (q.part === 'end' && q.frames.recover <= time) || (q.power >= 0.7 && q.answers.hit.some((n) => answerOf(n).down)));
  const ends = last.answers.hit.filter((n) => answerOf(n).down);
  const blow = ring.strike(win, last, { answer: comic && !last.holds && r() < 0.35 ? 'faint' : from(ends.length ? ends : ['down']), power: 1 });
  // He looks at it before he moves.
  win.free = Math.max(win.free, blow.hit.frame + 26);
  ring.t = win.free;
  ring.act(win, comic ? 'cheers' : from(['breathes', 'dusts hands'] as const));
}
export { lerp, circle, plant, stanceOf };
