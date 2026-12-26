/**
 * The mind: what each of the two sees, remembers, thinks of and does. One rule makes most of the ladder:
 *
 *   time = wind-up of the blow - the frame at which he sees it - 2 for every earlier blow of the row
 *
 * An answer is possible when it needs no more than that. Everything clever changes this number: a habit that is known gives time, a feint
 * and a broken rhythm take it away. `patterns.ts` says what a fight tells; here is decided how each part of it goes. Every decision is
 * noted with its reason in `ring.why`. All of it happens while the fight is written, from its seed; nothing is left for the drawing.
 */
import type { Build } from '../../actor.ts';
import { clamp, seeded } from '../../math.ts';
import { allAnswers, allMoves, answerCount, answerOf, findAct, findMove, moveOf, type AnswerName, type Move } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import type { Blow, FightOptions, Ring } from '../script.ts';
import { flatDist } from '../space.ts';
import { guard } from '../stances.ts';
import { plant } from '../steps.ts';
import { dirTo } from '../strikes.ts';
import { inHand } from '../blades/arm.ts';
import { composeBlades, movesWith } from '../blades/compose.ts';
import { takesFor, type Chance } from '../blades/takes.ts';
import { movesOfArt } from './arts.ts';
import type { Able } from './able.ts';
import { idleAs, windOf } from './manner.ts';

/** How serious it is. `friendly`: nobody is hurt, it ends with a hand. `serious`: somebody stays down or gives up. `deadly`: somebody may not get up again. Never blood. */
export type Stakes = 'friendly' | 'serious' | 'deadly';
/** What lets the weaker one win. It is shown before it counts. */
export type Because = 'place' | 'habit' | 'help' | 'weapon' | 'pride' | 'tired' | 'one thing he can';
export const REASONS: Because[] = ['habit', 'pride', 'tired', 'one thing he can', 'place', 'weapon', 'help'];
/** One decision: when, who, by which rule, and why, in a few plain words. */
export interface Why { frame: number; by: string; rule: string; text: string }

/** Frames an answer needs once the blow has been seen. */
const TIME: Record<string, number> = { block: 4, parry: 5, lean: 5, back: 5, duck: 6, sidestep: 7, hop: 7, roll: 9, catch: 8, 'flips away': 11, disarmed: 99, clash: 5 };
export const timeOf = (n: AnswerName): number => answerOf(n).time ?? TIME[n] ?? 6;
const ways = new WeakMap<Move, { of: number; l: AnswerName[] }>(); const mine = new WeakMap<object, Map<Move, { of: number; rank: number; l: AnswerName[] }>>();
/** What can be done against a blow at all: what the move names, what its way and height allow, and answers that say they work against it. */
export function outs(m: Move): AnswerName[] {
  const n = answerCount(); const had = ways.get(m); if (had?.of === n) return had.l;
  const s = new Set<AnswerName>(m.answers.avoid);
  const straight = Math.abs(m.direction[0]) < 0.4; const near = !m.with && !m.holds && !m.start;
  if (near && m.kind === 'punch') { if (straight && m.zone !== 'legs' && m.name !== 'push') { s.add('parry'); s.add('sidestep'); } if (m.zone === 'head' && m.power < 0.9) { s.add('lean'); s.add('duck'); if (m.power >= 0.4) s.add('catch'); } s.add('block'); }
  if (near && m.kind === 'kick') { if (m.zone === 'body' && straight) s.add('sidestep'); if (m.zone !== 'legs') s.add('block'); s.add('back'); }
  for (const a of allAnswers()) if (a.avoids && a.against?.(m)) s.add(a.name);
  s.delete('disarmed');
  const l = [...s]; ways.set(m, { of: n, l }); return l;
}

/** What this one can do against it: what his level reaches, and nothing that belongs to an art he never learnt (`own`). */
export function outsOf(able: Able, m: Move): AnswerName[] {
  const n = answerCount(); const rank = able.eye.rank; let of = mine.get(able.art); if (!of) mine.set(able.art, (of = new Map())); const had = of.get(m); if (had?.of === n && had.rank === rank) return had.l;
  const l = outs(m).filter((x) => { const a = answerOf(x); return (a.needs ?? 0) <= rank + 0.01 && (!a.own || able.art.answers?.[x] !== undefined); }); of.set(m, { of: n, rank, l }); return l;
}

/** What one of them knows and feels while the fight goes on. */
export interface Head {
  able: Able; name: string;
  /** His size, when there is a body: a child does not aim at the head of a king. */
  body?: Build;
  /** Strength left, and how firmly he still stands: 100 to 0. */
  breath: number; balance: number;
  /** The last blows of the other one, newest last, and what he answered to the last of them. */
  seen: string[]; answered: AnswerName[];
  /** Attacks in a row that led to nothing. */
  fails: number;
}
export const headOf = (able: Able, name: string, body?: Build): Head => ({ able, name, body, breath: 100, balance: 100, seen: [], answered: [], fails: 0 });
/** Switches for the checks: one rule less, to see what it is worth. */
export interface Rules { habit?: boolean; feint?: boolean; angle?: boolean; rhythm?: boolean; weak?: boolean; tired?: boolean }
export const RULES: Required<Rules> = { habit: true, feint: true, angle: true, rhythm: true, weak: true, tired: true };

export interface Choice { answer: AnswerName; lands: boolean; rule: string; text: string; /** He has time left to strike back at once. */ counter: boolean }
/** One blow of `h` against `d`: does he see it, what does he do, and why. Pure: only the heads and the dice. */
export function decide(h: Head, d: Head, m: Move, row: number, r: () => number, x: { feint?: boolean; /** Comes from the side, or half a beat off. */ angle?: boolean; off?: boolean; open?: number; allowed?: (n: AnswerName) => boolean; armed?: boolean } = {}): Choice {
  const [A, D] = [h.able, d.able]; const eye = D.eye;
  const soft = m.answers.hit.filter((n) => !answerOf(n).down);
  const tired = RULES.tired ? clamp((45 - d.breath) / 45, 0, 1) : 0;
  const slack = A.hands.misses * (1 + (RULES.tired ? clamp((40 - h.breath) / 40, 0, 1) : 0)) * (A.temper === 'hot' ? 1.4 : 1);
  if (!m.holds && !m.with && !m.start && r() < slack * (row ? 0.6 : 1)) { const far = m.zone !== 'head' && m.zone !== 'chin' ? true : r() < 0.4; return { answer: far ? 'short' : 'wide', lands: false, rule: 'misses', text: far ? 'too far away, it does not reach' : 'swings past, nobody had to move', counter: r() < eye.counter * 0.8 }; }
  const same = d.seen.filter((n) => n === m.name).length;
  const knows = RULES.habit && eye.reads > 0 && eye.reads < 9 && same >= eye.reads;
  const weak = RULES.weak ? D.weak(m.zone) * D.weak(m.kind) * D.weak(m.name) : 1;
  let time = windOf(A, m, m.frames.wind) - eye.sees - 2 * row + (knows ? 6 : 0) + (x.open ?? 0) - 2 * Math.max(0, weak - 1) - 3 * tired;
  // Whoever does not see a feint cannot fall for it, and whoever is better sees through it.
  const fooled = !!x.feint && RULES.feint && eye.rank > 0.2 && eye.rank <= A.eye.rank + 0.02;
  if (fooled) time -= 6;
  // From the side he has to turn first; against the beat he is late. Whoever thinks like that himself is not surprised.
  const turned = !!x.angle && RULES.angle && eye.angle <= A.eye.angle + 0.02; const late = !!x.off && RULES.rhythm && eye.rhythm <= A.eye.rhythm + 0.02;
  if (turned) time -= 6; if (late) time -= 3;
  const can = outsOf(D, m).filter((n) => { return timeOf(n) - (n === 'block' && eye.rank >= 0.33 ? 4 : 0) <= time && (n !== 'catch' || eye.rank >= 0.33) && (!x.allowed || x.allowed(n)); });
  const wrong = clamp(eye.wrong * (knows ? 0.4 : 1) * Math.sqrt(weak) * (D.temper === 'hot' ? 1.4 : 1) + 0.25 * tired, 0, 0.95);
  const soFar = clamp(m.power * (0.5 + 0.7 * A.hands.force) * (weak > 1.2 ? 1.2 : 1), 0, 0.999);
  const hit = (rule: string, text: string): Choice => ({ answer: soft.length ? soft[Math.floor(soFar * soft.length)] : 'stagger', lands: true, rule, text, counter: false });
  if (!can.length) return fooled ? hit('feint', 'guards the wrong place') : turned ? hit('angle', 'has to turn first, and that is too late') : late ? hit('rhythm', 'waits for a beat that does not come') : row ? hit('row', `the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][row]} blow is faster than his guard`) : weak > 1.2 ? hit('weakness', `his art never learnt to guard ${m.zone === 'legs' ? 'the legs' : 'against that'}`) : hit('too late', 'sees it too late');
  if (r() < wrong) return tired > 0.4 ? hit('tired', 'too tired to get out of the way') : hit('wrong', 'sees it, and does the wrong thing');
  // The higher he stands, the less he moves: he does not dive under what he can let pass.
  const thrift = (n: AnswerName) => (['duck', 'roll', 'flips away', 'hop'].includes(n) ? 1 - 0.85 * eye.rank ** 2 : n === 'back' ? 1 - 0.5 * eye.rank : 1);
  const like = (n: AnswerName) => thrift(n) * (D.art.answers?.[n] ?? 0.4) * (n === 'leads past' ? eye.borrow * 2.2 : n === 'block' ? eye.block : answerOf(n).kind ? eye.parry : eye.evade) * (d.answered.slice(-2).includes(n) ? 0.3 : 1) + 0.004;
  let q = r() * can.reduce((s, n) => s + like(n), 0);
  const answer = can.find((n) => (q -= like(n)) <= 0) ?? can[can.length - 1];
  const counter = !answerOf(answer).holdsBoth && (knows || time >= timeOf(answer) + 2) && r() < eye.counter * (D.temper === 'calm' || D.temper === 'afraid' ? 0.8 : 1);
  const n = ['', 'once', 'twice', 'three times'][Math.min(3, same)];
  return knows ? { answer, lands: false, rule: 'habit', text: `has seen the ${m.name} ${n} and waits for it`, counter }
    : answer === 'leads past' ? { answer, lands: false, rule: 'borrow', text: 'does not stop the force, he shows it the way', counter: false }
    : { answer, lands: false, rule: eye.sees <= 0 ? 'reads' : 'sees', text: eye.sees < 0 ? 'has moved before the blow began' : eye.sees === 0 ? 'reads it in the shoulder' : time - timeOf(answer) < 2 ? 'sees it just in time' : 'sees it coming', counter };
}
/** What a blow costs the one who gives it, and does to the one who takes it. */
export function pay(h: Head, d: Head, m: Move, c: Choice, weight = 1): void {
  h.breath = Math.max(0, h.breath - (m.kind === 'blast' || m.kind === 'burn' ? 35 : m.kind === 'kick' ? 5 : m.holds ? 9 : 1 + 4 * m.power) * h.able.hands.breath * (c.rule === 'misses' ? 1.6 : 1));
  d.seen = [...d.seen, m.name].slice(-6);
  d.answered = [...d.answered, c.answer].slice(-4);
  if (c.lands) { d.balance = Math.max(0, d.balance - 34 * m.power * weight * (0.45 + 0.75 * h.able.hands.force) * (1.25 - 0.5 * d.able.eye.rank)); h.fails = 0; } else h.fails++;
}
/** Can he get there at all? A knee needs hips that are high enough, and a high kick or an elbow a head that is not far above the own one. */
export function reaches(a: Build | undefined, b: Build | undefined, m: Move): boolean {
  if (!a || !b || m.with) return true;
  if (m.kind === 'kick' && m.distance < 0.6 && m.zone === 'body') return b.hip <= a.hip * 1.06;
  return !((m.zone === 'head' || m.zone === 'chin') && (m.kind === 'kick' || m.distance < 0.76) && b.hip + b.torso > (a.hip + a.torso) * 1.3);
}
/** The moves somebody has now, with what he likes and what helps against this one. */
export function choices(h: Head, d: Head, held?: string): { move: Move; weight: number }[] {
  const mine = movesOfArt(h.able.art).filter((q) => (q.move.needs ?? 0) <= h.able.hands.rank + 0.01 && reaches(h.body, d.body, q.move));
  let l = mine.filter((q) => (held ? q.move.with?.includes(held) : !q.move.with));
  if (held && !l.length) l = allMoves().filter((m) => m.with?.includes(held) && (m.often ?? 1) > 0 && !m.holds).map((move) => ({ move, weight: move.often ?? 1 }));
  // From expert on he goes where the other one is weak.
  if (RULES.weak && h.able.eye.rank >= 0.45) l = l.map((q) => ({ move: q.move, weight: q.weight * d.able.weak(q.move.zone) * d.able.weak(q.move.kind) * d.able.weak(q.move.name) }));
  return l;
}
/** How hard and how quick the usual blow of an art is. An art of long kicks is no worse than one of quick hands, it has the reach; so the forecast evens this out. */
const usual = new WeakMap<object, { power: number; wind: number }>();
function usually(h: Head, held?: string): { power: number; wind: number } {
  const id = h.able.art; const had = held ? undefined : usual.get(id); if (had) return had;
  const l = movesOfArt(id).filter((q) => !q.move.start && (held ? q.move.with?.includes(held) : !q.move.with)); const all = l.reduce((s, q) => s + q.weight, 0) || 1;
  const v = l.length ? { power: l.reduce((s, q) => s + q.weight * q.move.power, 0) / all, wind: l.reduce((s, q) => s + q.weight * q.move.frames.wind, 0) / all } : { power: 0.5, wind: 10 };
  if (!held) usual.set(id, v); return v;
}
/**
 * The two against each other in numbers only, before anything is written: who would win this time? Few blows decide it, as in life, so one step
 * more is an advantage and no certainty.
 */
export function spar(a: Able, b: Able, seed: number, held: [string?, string?] = []): { winner: 0 | 1; taken: [number, number]; blows: [number, number]; lead: number } {
  const r = seeded(seed * 6421 + 1301); for (let i = 0; i < 4; i++) r();
  const H = [headOf(a, 'a'), headOf(b, 'b')]; const taken: [number, number] = [0, 0]; const blows: [number, number] = [0, 0];
  // The day itself: somebody is awake, somebody slept badly. It is worth up to one step and a half, on both sides.
  // Whoever stands high has no bad days any more, only good ones.
  const day = [a, b].map((q) => { const v = r() + r() + r() - 1.5; return v < 0 ? v * (1 - q.eye.rank ** 4) : v; });
  const even = [usually(H[0], held[0]), usually(H[1], held[1])];
  let i: 0 | 1 = r() < 0.5 ? 0 : 1; let lead = 0; let ahead = 0;
  const strike = (k: 0 | 1, row: number, open: number): Choice | undefined => {
    const [h, d] = [H[k], H[1 - k]]; const l = choices(h, d, held[k]).filter((q) => !q.move.start); if (!l.length) return undefined;
    let x = r() * l.reduce((s, q) => s + q.weight, 0); const m = (l.find((q) => (x -= q.weight) <= 0) ?? l[0]).move;
    const c = decide(h, d, m, row, r, { feint: r() < h.able.eye.bait * 0.5, angle: !row && r() < h.able.eye.angle * 0.45, off: r() < h.able.eye.rhythm * 0.4, open: open + 4 * (day[1 - k] - day[k]) - 0.8 * (even[k].wind - 10) }); pay(h, d, m, c, (0.5 / even[k].power) ** 0.8); blows[k]++; if (c.lands) taken[1 - k]++;
    return c;
  };
  for (let n = 0; n < 6; n++) {
    const [lo, hi] = H[i].able.hands.combo; const N = lo + Math.floor(r() * (hi - lo + 1));
    for (let k = 0; k < N; k++) { const c = strike(i, k, 0); if (!c) break; if (c.counter) { strike((1 - i) as 0 | 1, 0, -7); break; } }
    const now = Math.sign(H[0].balance - H[1].balance); if (now && now !== ahead) { if (ahead) lead++; ahead = now; }
    i = (1 - i) as 0 | 1;
  }
  const score = (k: 0 | 1) => H[k].balance + OPEN * day[k] + 0.08 * H[k].breath;
  return { winner: score(0) >= score(1) ? 0 : 1, taken, blows, lead };
}
/** How much the day counts against the blows. With 0 one step more would win nearly always, and nobody would have to watch. */
export const OPEN = 56;

/** Everything a pattern needs to write a fight. `w` wins, `l` loses, when there is a winner. */
export class Duel {
  readonly r: () => number;
  readonly a: Corner; readonly b: Corner; w: Corner; l: Corner;
  readonly ring: Ring; readonly o: FightOptions; readonly stakes: Stakes; readonly none: boolean; readonly start: number; readonly goal: number;
  because: Because[] = [];
  /** The blow that one of them will repeat until it is known. */
  habit?: Move;
  private used: string[] = [];
  /** Who struck last, and how many times without an answer. */
  private streak: { by?: Corner; n: number } = { n: 0 };
  constructor(ring: Ring, o: FightOptions, variant: number) {
    this.ring = ring; this.o = o; this.r = seeded((o.seed ?? 1) * 7919 + 71 + variant * 101); this.r();
    this.stakes = o.stakes ?? 'serious'; this.none = o.winner === 'none'; this.start = o.from; this.goal = o.from + (o.seconds ?? 10) * 30;
    const [a, b] = ([0, 1] as const).map((i) => new Corner(ring.fighter(i), headOf(ring.able![i], ring.names[i], ring.fighter(i).build)));
    this.a = a; this.b = b; a.foe = b; b.foe = a;
    const kinds = ([a, b] as const).map((c) => this.held(c));
    const i = o.winner === 'a' ? 0 : o.winner === 'b' ? 1 : spar(a.able, b.able, o.seed ?? 1, [kinds[0], kinds[1]]).winner;
    this.w = i ? b : a; this.l = i ? a : b;
  }
  // ---------------------------------------------------------------- asking
  get t(): number { return this.ring.t; }
  left(): number { return this.goal - this.ring.t; }
  /** Steps on the ladder between the two: above 0 the winner is the better one. */
  get gap(): number { return Math.round((this.w.able.eye.rank - this.l.able.eye.rank) * 6); }
  from<T>(l: readonly T[]): T { return l[Math.floor(this.r() * l.length) % l.length]; }
  chance(p: number): boolean { return this.r() < p; }
  held(c: Corner): string | undefined { return inHand(c.f, Math.max(this.ring.t, c.f.free))?.weapon.as; }
  why(c: Corner, rule: string, text: string, frame = this.ring.t): void { this.ring.why.push({ frame: Math.round(frame), by: c.f.name, rule, text }); }
  /** A move that fits, by what he likes, and not one of the last three. */
  pick(c: Corner, ok: (m: Move) => boolean): Move {
    const l = choices(c.head, c.foe.head, this.held(c)); const bent = this.ring.beats[this.ring.beats.length - 1]?.answer === 'fold';
    const fits = l.filter((q) => ok(q.move) && !(bent && q.move.zone === 'body' && !q.move.holds));
    const fresh = fits.filter((q) => !this.used.slice(-3).includes(q.move.name));
    const pool = fresh.length ? fresh : fits.length ? fits : l.length ? l : movesWith(c.f, this.ring.t).map((move) => ({ move, weight: 1 }));
    let x = this.r() * pool.reduce((s, q) => s + q.weight, 0);
    const m = (pool.find((q) => (x -= q.weight) <= 0) ?? pool[0]).move;
    this.used.push(m.name); return m;
  }
  stands = (m: Move): boolean => m.answers.hit.some((n) => !answerOf(n).down);
  light = (m: Move): boolean => this.stands(m) && m.power <= 0.56 && !m.holds && !m.start;
  middle = (m: Move): boolean => this.stands(m) && m.power > 0.44 && m.power < 0.86 && !m.holds && !m.start;
  big = (m: Move): boolean => m.power >= 0.6 && !m.holds && !m.start && this.stands(m);

  /** Nobody strikes more than four times without the other one: before it comes to that, the other one tries something. */
  makeRoom(c: Corner, need: number): void { if (this.streak.by === c && this.streak.n + need > 4 && !c.foe.f.down) this.blow(c.foe, this.pick(c.foe, this.light), { lands: false }); }
  // ---------------------------------------------------------------- doing
  /** Nothing moves but what the art does by itself. */
  still(n: number, rule?: [Corner, string, string]): void {
    const t = Math.max(this.ring.t, this.a.f.free, this.b.f.free); const end = Math.round(t + n);
    if (rule) this.why(rule[0], rule[1], rule[2], t);
    for (const c of [this.a, this.b]) if (!c.f.down && n >= 10) { c.able.art.idle?.(c.f, t, end); idleAs(c.f, c.able, t, end); }
    this.pant(t, end); this.ring.t = end;
    // Nobody begins before the silence is over.
    for (const c of [this.a, this.b]) if (!c.f.down) c.f.free = Math.max(c.f.free, end);
    for (const c of [this.a, this.b]) c.head.breath = Math.min(100, c.head.breath + (n / 30) * 8);
  }
  /** Whoever has no breath left shows it: the shoulders go, the hands sink. */
  private pant(t: number, end: number): void {
    for (const c of [this.a, this.b]) {
      const k = clamp((58 - c.head.breath) / 58, 0, 1) * (1 - c.able.eye.calm * 0.75); if (k < 0.12 || c.f.down) continue;
      for (let q = t; q < end - 8; q += 15) c.f.pulse('h', q, -0.035 * k, 6, 0, 8, 'inOut').pulse('lean', q, 0.1 * k, 6, 1, 8, 'inOut').pulse('squash', q, 0.035 * k, 6, 0, 8, 'inOut');
      for (const h of ['front', 'back'] as const) c.f.nudge(h, t, [0, -0.14 * k, -0.04], 6, Math.max(0, end - t - 8), 8);
    }
  }
  act(c: Corner, name: string, o: { together?: boolean; n?: number } = {}): void {
    if (!findAct(name)) return;
    // Nose to nose nobody walks round the other one or does up his cuffs.
    if (!c.f.down && !c.foe.f.down && !['backs off', 'helps him up', 'threatens'].includes(name) && flatDist(c.f.rootAt(Math.max(this.ring.t, c.f.free)), c.foe.f.rootAt(Math.max(this.ring.t, c.f.free))) < 1.05) this.ring.act(c.f, 'backs off', 0.5, true);
    const t = Math.max(this.ring.t, c.f.free);
    this.ring.act(c.f, name, o.n, o.together);
    const [e] = c.f.ways!.face('ready'); if (c.able.eye.calm > 0.55) c.f.recast(t, c.f.free + 2, (x) => (x === 'angry' ? e : x));
    c.head.breath = Math.min(100, c.head.breath + ((c.f.free - t) / 30) * 3);
  }
  /** One of the acts that his art has for this moment. */
  does(c: Corner, when: 'opens' | 'between' | 'teases' | 'wins', together = false): void {
    // Whoever is cold does not tease anybody. He waits, and that is worse.
    if (when === 'teases' && c.able.temper === 'cold') { this.act(c, 'stands still', { together }); return; }
    let l = c.able.art.acts?.[when] ?? { opens: ['circles'], between: ['circles'], teases: ['taunts'], wins: ['breathes'] }[when];
    if (when === 'wins' && this.stakes !== 'friendly') l = l.filter((x) => x !== 'cheers');
    if (when === 'wins' && this.stakes === 'deadly') l = ['stands still'];
    if (!this.held(c)) l = l.filter((x) => x !== 'spins it');
    this.act(c, l.length ? this.from(l) : 'waits', { together });
  }
  /** One blow. Without `lands` the two heads decide; with it the story has decided, and says why. */
  blow(c: Corner, m: Move, x: { row?: number; lands?: boolean; answer?: AnswerName; power?: number; quick?: number; feint?: boolean; angle?: boolean; off?: boolean; open?: number; /** How much this is the moment to take the weapon, 0 to 1. */ grab?: number; rule?: [Corner, string, string] } = {}): { blow: Blow; choice: Choice } {
    const d = c.foe; const armed = !!this.held(d);
    // What he had in mind may need a sword that he has lost since.
    if (m.with && !m.with.includes(this.held(c) ?? '')) m = this.pick(c, (q) => (m.power > 0.6 ? this.big(q) : this.middle(q)));
    const allowed = (n: AnswerName) => armed || !this.held(c) || !answerOf(n).kind;
    // Empty hands against a blade: whoever has learnt it does not step back, he takes it.
    const take = x.lands !== true && !x.answer ? this.take(d, m, x.grab ?? (x.lands === false ? 0.25 : 1)) : undefined;
    if (take) { x = { ...x, lands: undefined, answer: take.way.name, rule: [d, 'weapon hand', `takes the ${take.tool.weapon.name} out of the blow`] }; }
    let k = decide(c.head, d.head, m, x.row ?? 0, this.r, { feint: x.feint, angle: x.angle, off: x.off, open: x.open, allowed });
    const soft = m.answers.hit.filter((n) => !answerOf(n).down);
    if (x.lands === true && !k.lands) k = { answer: soft.length ? soft[clamp(Math.floor(m.power * soft.length), 0, soft.length - 1)] : 'stagger', lands: true, rule: 'story', text: 'gets through', counter: false };
    if (x.lands === false && (k.lands || k.rule === 'misses')) { const l = outsOf(d.able, m).filter((n) => allowed(n) && n !== 'catch' && !d.head.answered.slice(-1).includes(n)); const like = l.filter((n) => (d.able.art.answers?.[n] ?? 0) >= 1); k = { answer: this.from(like.length ? like : l.length ? l : ['back']), lands: false, rule: 'story', text: 'is not there any more', counter: false }; }
    if (x.answer) k = { ...k, answer: x.answer, lands: !answerOf(x.answer).avoids };
    // In a friendly bout nobody is sent through the air, and blows are held back.
    const soften = this.stakes === 'friendly' ? 0.72 : 1;
    const power = clamp((x.power ?? clamp(m.power * (0.62 + 0.5 * c.able.hands.force), 0.12, 0.86)) * soften, 0.08, 1);
    this.streak = this.streak.by === c ? { by: c, n: this.streak.n + 1 } : { by: c, n: 1 };
    const flows = (x.row ?? 0) > 0 && c.able.hands.rank >= 0.45;
    const blow = this.ring.strike(c.f, m, { answer: k.answer, power, quick: x.quick ?? (flows && !m.with ? 0.85 : undefined) });
    pay(c.head, d.head, m, k); this.used.push(m.name);
    const rule = x.rule; this.ring.why.push(rule ? { frame: blow.hit.frame, by: rule[0].f.name, rule: rule[1], text: rule[2] } : { frame: blow.hit.frame, by: k.rule === 'misses' ? c.f.name : d.f.name, rule: k.rule, text: k.text });
    return { blow, choice: k };
  }
  /** A row of blows of one of them, as his art likes them. It ends when it is answered. */
  row(c: Corner, o: { n?: number; feint?: boolean; open?: number; end?: Move; counter?: boolean } = {}): { landed: number; countered: boolean } {
    const [lo, hi] = c.able.hands.combo; const hot = c.able.temper === 'hot' ? 1 : 0;
    let n = o.n ?? clamp(lo + Math.floor(this.r() * (hi - lo + 1)) + (hot && this.chance(0.4) ? 1 : 0), 1, 5);
    // Nobody dances on: a tired one gives one blow.
    if (c.head.breath < 25) n = 1;
    if (this.streak.by === c) n = Math.min(n, 4 - this.streak.n);
    if (n < 1) return { landed: 0, countered: false };
    const grab = this.take(c, undefined);
    if (grab) {
      const m = moveOf(grab.way.name); this.why(c, 'weapon hand', `goes for the hand with the ${grab.tool.weapon.name}`); this.streak = { by: c, n: 1 };
      this.ring.strike(c.f, m, {}); c.head.fails = 0; return { landed: 1, countered: false };
    }
    // Whoever cannot take it yet kicks it out of the hand. Then it lies there for both.
    if (!this.held(c) && this.held(c.foe) && c.able.hands.rank >= 0.3 && this.left() > 150 && this.chance(c.able.eye.disarm * 0.75) && !['bow', 'staff', 'spear'].includes(this.held(c.foe)!)) {
      const m = moveOf('front kick'); const what = inHand(c.foe.f, Math.max(this.ring.t, c.foe.f.free))!.weapon.name;
      const { blow } = this.blow(c, m, { answer: 'disarmed', power: 0.6, rule: [c, 'weapon hand', `kicks the ${what} out of his hand`] });
      if (!this.held(c.foe)) {
        c.foe.f.stance = c.foe.able.art.stance; this.ring.t = Math.max(this.ring.t, blow.hit.frame + 10); this.still(16, [c, 'weapon hand', `the ${what} lies there, and both look at it`]);
        // The quicker mind is there first, and it is now his.
        const first = c.able.eye.rank + this.r() * 0.35 >= c.foe.able.eye.rank + this.r() * 0.35 ? c : c.foe; if (this.left() > 170 && this.chance(0.7)) { this.act(first, 'picks it up'); this.why(first, 'weapon hand', 'is there first'); }
      }
      return { landed: 1, countered: false };
    }
    // One idea for a row, not three: a feint, or out of the line, or against the beat.
    const angle = !o.feint && !this.held(c) && this.chance(c.able.eye.angle * 0.4) && flatDist(c.f.rootAt(Math.max(this.ring.t, c.f.free)), c.foe.f.rootAt(Math.max(this.ring.t, c.f.free))) > 1;
    if (angle) this.act(c, 'steps round', { together: true });
    const off = !o.feint && !angle && this.chance(c.able.eye.rhythm * 0.4); if (off && n > 1) this.still(4);
    const list = this.combo(c, n); let landed = 0;
    for (const [i, m] of list.entries()) {
      if (c.foe.f.down) break;
      const { choice, blow } = this.blow(c, m, { row: i, feint: o.feint && i === 0, angle: angle && i === 0, off, open: o.open });
      if (choice.lands) landed++;
      else if (o.counter !== false && choice.counter && this.left() > 40) { this.counter(c.foe, blow, choice); return { landed, countered: true }; }
      else if (!choice.lands && choice.answer !== 'block' && c.able.hands.rank < 0.5) break;
      if (answerOf(choice.answer).holdsBoth || ['roll', 'flips away'].includes(choice.answer) || (this.held(c.foe) && !this.held(c) && m.with)) break;
    }
    return { landed, countered: false };
  }
  /** The names of a row: one that his art knows, or single blows he likes. The last one is the heaviest. */
  private combo(c: Corner, n: number): Move[] {
    const l = new Set(choices(c.head, c.foe.head, this.held(c)).map((q) => q.move.name));
    const rows = (c.able.art.combos ?? []).map((q) => q.map((w) => findMove(w)!).filter(Boolean)).filter((q) => q.length >= 2 && q.every((m) => l.has(m.name)) && !(this.used[this.used.length - 1] === q[0].name));
    if (n >= 2 && rows.length && this.chance(0.75)) { const best = rows.filter((q) => q.length <= n + 1); const q = this.from(best.length ? best : rows).slice(0, n); if (q[0].power <= 0.75) return q; }
    return Array.from({ length: n }, (_, i) => this.pick(c, i && i === n - 1 ? this.middle : this.light));
  }
  /** Strikes into the opening that a blow has left. */
  counter(c: Corner, after: Blow, k: Choice): void {
    const m = this.pick(c, (q) => this.stands(q) && q.frames.wind <= 13 && !q.holds && !q.start && (k.answer !== 'duck' || q.zone !== 'legs'));
    this.why(c, 'counter', k.rule === 'habit' ? 'has waited for exactly this blow' : 'the arm is still out, the way is open', after.hit.frame + 4);
    this.blow(c, m, { open: -7, quick: 0.9 });
  }
  /** Another art: a pause, the feet change, and the other one has to begin again. */
  change(c: Corner): boolean {
    const a = c.able; if (a.arts.length < 2 || c.f.down || this.held(c)) return false;
    a.now = (a.now + 1) % a.arts.length; const t = Math.max(this.ring.t, c.f.free);
    c.f.stance = a.art.stance; guard(c.f, t, t + 13); c.f.free = plant(c.f, t, 13) + 1; c.head.fails = 0;
    this.why(c, 'changes the art', `${a.arts[(a.now + a.arts.length - 1) % a.arts.length].art.name} does not help here, now ${a.art.name}`, t);
    this.ring.beats.push({ text: `${c.f.name} waits`, frame: Math.round(t), end: Math.round(t + 14), by: c.f.name });
    this.still(8); return true;
  }
  /** Apart again, and quiet: without this there is no rhythm. */
  apart(c: Corner = this.chance(0.5) ? this.a : this.b): void {
    const art = c.able.art; const k = c.able.temper === 'cold' ? 0.6 : 1; const [lo, hi] = (art.rest ?? [10, 22]).map((n) => n * k);
    // Some arts have more than one way to stand: the animals of Kalari, the shadow of the ninja.
    if (art.stances?.length && !this.held(c) && !c.f.down && c.able.hands.rank < 0.9 && this.chance(0.4)) { const t = Math.max(this.ring.t, c.f.free); c.f.stance = this.from([art.stance, ...art.stances]); guard(c.f, t, t + 13); c.f.free = Math.max(plant(c.f, t, 13), t + 13); }
    if (this.chance(art.circles ?? 0.4)) this.act(c, 'circles', { together: true }); else if (this.chance(0.5)) this.does(c, 'between', true);
    this.still(Math.max(12, lo + this.r() * (hi - lo)));
  }
  /** He is nearer to a wall or a table than two metres. */
  thing(c: Corner): 'wall' | 'table' | undefined {
    const p = c.f.rootAt(Math.max(this.ring.t, c.f.free)); const d = dirTo(c.foe.f, c.f, this.ring.t); const place = c.f.place;
    if ((place.walls ?? []).some((w) => { const v = -(d[0] * w.facing[0] + d[2] * w.facing[2]); const far = (p[0] - w.at[0]) * w.facing[0] + (p[2] - w.at[2]) * w.facing[2]; return v > 0.4 && far > 0.2 && far / v < 3; })) return 'wall';
    return (place.tables ?? []).some((q) => { const v = [q.at[0] - p[0], q.at[2] - p[2]]; const far = Math.hypot(v[0], v[1]); return far < 2.6 && (v[0] * d[0] + v[1] * d[2]) / Math.max(0.01, far) > 0.5; }) ? 'table' : undefined;
  }
  /** Somebody is on the ground and gets up in his own way. */
  up(c: Corner, slow = false): void {
    if (!c.f.down) return; const r = c.able.hands.rank;
    this.act(c, slow || c.head.breath < 40 ? 'gets up slowly' : r > 0.45 && this.chance(0.6) ? 'springs up' : 'gets up');
    c.head.balance = Math.max(c.head.balance, 40);
  }
  /** The blow after which nobody asks who has won. */
  finish(o: { move?: Move; answer?: AnswerName; rule?: [Corner, string, string] } = {}): void {
    const [w, l] = [this.w, this.l]; const held = this.held(w);
    if (l.f.down) this.up(l, true);
    if (held) { this.finishArmed(o.rule); return; }
    const time = this.left() > 105 ? 99 : 48;
    const known = (n: string) => { const m = findMove(n); return m && !m.with && (m.needs ?? 0) <= w.able.hands.rank + 0.01 && m.frames.recover <= time && reaches(w.f.build, l.f.build, m) ? m : undefined; };
    const strong = w.able.powers.flatMap((p) => Object.keys(p.moves ?? {})).map(known).filter((m): m is Move => !!m);
    const own = (w.able.art.finishes ?? []).map(known).filter((m): m is Move => !!m && !this.used.slice(-2).includes(m.name));
    const might = w.able.godlike === 'power' || (strong.length > 0 && w.able.godlike !== 'still' && this.stakes !== 'friendly');
    const fits = this.stakes === 'friendly' ? own.filter((m) => !m.holds && !m.start && m.zone !== 'legs') : own;
    const m = o.move ?? (might && strong.length ? this.from(strong) : fits.length ? fits[Math.floor(this.r() ** 2 * fits.length)] : this.pick(w, (q) => q.power >= 0.45 && !q.holds));
    if (this.stakes === 'friendly') {
      const head = m.zone === 'head' || m.zone === 'chin' ? m : this.pick(w, (q) => (q.zone === 'head' || q.zone === 'chin') && !q.holds && !q.start && q.kind === 'punch');
      this.blow(w, head, { answer: 'spared', power: 0.6, rule: o.rule ?? [w, 'ends it in time', 'the fist stops a finger before the face: it is enough'] });
      this.ring.best.push({ frame: this.ring.beats[this.ring.beats.length - 1].hit!, from: this.ring.t - 50, to: this.ring.t, at: l.f.headAt(this.ring.t), why: 'finish', by: w.f.name, on: l.f.name });
      return;
    }
    const near = this.thing(l); const ends = m.answers.hit.filter((n) => answerOf(n).down);
    const still = w.able.godlike === 'still' || (w.able.eye.rank > 0.9 && !might);
    const answer = o.answer ?? (near && !m.holds && w.able.eye.place > 0.25 && this.chance(0.75) ? near : might && ends.includes('fly far') ? 'fly far' : still && !m.holds ? 'faint' : ends.length ? ends[clamp(Math.floor((0.35 + 0.65 * w.able.hands.force) * ends.length * this.r() ** 0.4), 0, ends.length - 1)] : 'down');
    const { blow } = this.blow(w, m, { answer, power: still ? 0.35 : 1, rule: o.rule ?? (near && answer === near ? [w, 'place', `has driven him to the ${near}`] : [w, 'ends it in time', 'he does not stand firmly any more']) });
    if (this.stakes === 'deadly') this.quiet(l, blow.hit.frame);
    w.f.free = Math.max(w.f.free, blow.hit.frame + 26); this.ring.t = w.f.free;
  }
  /** With a blade nobody is cut to pieces: it goes out of his hand and the point stands at his chest, or, when it is deadly, he sinks down. */
  private finishArmed(rule?: [Corner, string, string]): void {
    const [w, l] = [this.w, this.l]; const f = w.f;
    if (this.stakes === 'deadly') {
      if (this.held(l)) this.disarm(w, 1);
      const m = this.pick(w, (q) => q.power >= 0.5 && q.zone !== 'weapon' && q.zone !== 'legs');
      const { blow } = this.blow(w, m, { answer: 'struck down', power: 0.6, rule: rule ?? [w, 'ends it in time', 'one step, one cut, and nobody moves'] });
      this.quiet(l, blow.hit.frame); f.free = Math.max(f.free, blow.hit.frame + 40); this.ring.t = f.free; return;
    }
    if (this.held(l)) this.disarm(w, 1);
    this.ring.t = Math.max(this.ring.t, (this.ring.beats[this.ring.beats.length - 1].hit ?? 0) + 14);
    this.act(w, 'threatens');
    this.why(w, 'ends it in time', 'the point stands at the chest, nobody has to say anything');
    if (!l.f.down) { l.f.free = Math.min(l.f.free, f.free); this.ring.surrender(l.f, f); }
  }
  /** What `c` could do now to get the weapon of the other one: out of this blow, or without one by going for the hand. */
  takes(c: Corner, blow?: Move): Chance[] {
    if (this.held(c) || !this.held(c.foe)) return [];
    const rank = c.able.hands.rank; const t = Math.max(this.ring.t, c.foe.f.free);
    const time = blow ? windOf(c.foe.able, blow, blow.frames.wind) - c.able.eye.sees : 99;
    return takesFor(c.f, c.foe.f, t, blow).filter((w) => w.needs <= rank + 0.01 && w.time <= time);
  }
  /** Does he dare it? `p` below 1: this is not the moment for it yet. */
  private take(c: Corner, blow: Move | undefined, p = 1): Chance | undefined { const l = this.takes(c, blow); return l.length && this.chance(c.able.eye.disarm * p) ? this.from(l) : undefined; }
  /** The blows of `c` out of which the other one could take the weapon. */
  openings(c: Corner): Move[] { return this.held(c) && !this.held(c.foe) ? choices(c.head, c.foe.head, this.held(c)).map((q) => q.move).filter((m) => this.takes(c.foe, m).length > 0) : []; }
  /** The weapon of the other one flies away. */
  disarm(c: Corner, power = 0.8): void {
    const kind = this.held(c); if (!kind || !this.held(c.foe)) return;
    if (kind === 'whip') { this.ring.strike(c.f, moveOf('whip pull'), { power }); return; }
    const m = this.pick(c, (q) => q.zone === 'weapon' && q.power >= 0.45 && q.power <= 0.7 && q.frames.wind <= 16);
    this.blow(c, m, { answer: 'disarmed', power, rule: [c, 'weapon hand', 'does not aim at him, but at what he holds'] });
    c.foe.f.stance = c.foe.able.art.stance;
  }
  /** He does not get up again: the eyes closed, nothing breathes. */
  private quiet(c: Corner, hit: number): void { c.f.recast(hit + 10, 1e9, () => 'asleep').face('asleep', c.f.free, 0).key('alive', c.f.free - 6, c.f.free, 0); c.f.stillFrom = c.f.free + 14; c.gone = true; }
  /** What is left: he looks at it before he moves. */
  after(): void {
    const [w, l] = [this.w, this.l]; if (this.none) { this.act(this.a, 'backs off', { together: true }); this.act(this.b, 'backs off'); this.still(10); return; }
    if (this.stakes === 'friendly') {
      if (l.f.down && !this.held(w)) { this.act(w, 'helps him up'); this.why(w, 'respect', 'gives him the hand'); } else if (!l.f.down) { this.act(w, 'bows', { together: true }); this.act(l, 'bows', { together: true }); this.why(l, 'respect', 'knows what he was given'); }
      return;
    }
    // What he does now needs room, and that is not on somebody who lies there.
    const lies = Math.max(this.ring.t, w.f.free, l.f.free); if (l.f.down && flatDist(w.f.rootAt(lies), l.f.rootAt(lies)) < 1.05) this.act(w, 'backs off', { n: 0.4 });
    if (this.stakes === 'deadly') { w.f.face('grave', w.f.free, 0); this.act(w, 'stands still', { n: 1.2 }); this.why(w, 'quiet', 'nobody cheers'); return; }
    this.does(w, 'wins');
  }
}
/** One of the two, and the other one. */
export class Corner {
  readonly f: Fighter; readonly head: Head; foe!: Corner; gone = false;
  constructor(f: Fighter, head: Head) { this.f = f; this.head = head; }
  get able(): Able { return this.head.able; }
}
export { composeBlades, flatDist };
