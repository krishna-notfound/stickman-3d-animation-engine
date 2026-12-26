/**
 * What a fight tells. A pattern is a list of tasks, not of blows: "three attempts, each bigger". Level, art, weapon and temper fill in the
 * blows, so one pattern gives many fights. The parts are always the same: a promise, a first exchange, trouble, understanding, a turn, one
 * great blow, and what is left. `definePattern` adds one, `pattern: 'trap'` in `fight()` asks for one, and otherwise the one is taken that
 * suits the two best.
 */
import { nearest } from '../../custom.ts';
import { answerOf, findMove, type Move } from '../moves.ts';
import type { FightOptions, Ring } from '../script.ts';
import { composeBlades, Duel, outs, outsOf, REASONS, type Because, type Corner } from './mind.ts';

/** What is known about the two before it begins. `gap`: steps by which the winner stands higher, below 0 the weaker one wins. */
export interface Pair { gap: number; seconds: number; armed: [boolean, boolean]; stakes: string; none: boolean; high: number; might: boolean; still: boolean; places: boolean; reasons: Because[] }
/** `share`: part of the time that is left for it, for tasks that can be long or short. */
export type Task = { do: TaskName; share?: number; who?: 'w' | 'l'; n?: number };
export interface PatternDef { about: string; /** How well it suits them: 0 never, 1 well, 3 made for it. */ fits: (p: Pair) => number; tasks: (p: Pair) => Task[]; words?: string[];
  /** Where it grows when there is more time than its tasks need: these come again and again before that task. Without it, free exchanges before the trouble. */
  grows?: { before: TaskName; with: Task[] } }
export interface Pattern extends PatternDef { name: string }
export type PatternName = 'duel' | 'equals' | 'lesson' | 'calm' | 'trap' | 'too strong' | 'one blow' | 'underdog' | 'hunt' | 'cat and mouse' | (string & {});
type Do = (d: Duel, k: { who: Corner; until: number; n?: number }) => void;
export type TaskName = keyof typeof TASKS | (string & {});

const patterns = new Map<string, Pattern>();
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
export function definePattern(name: string, def: PatternDef): string { patterns.set(key(name), { ...def, name }); return name; }
export const patternNames = (): string[] => [...patterns.values()].map((p) => p.name);
export function patternOf(word: string): Pattern {
  const p = patterns.get(key(word)) ?? [...patterns.values()].find((q) => q.words?.some((w) => key(w) === key(word)));
  if (p) return p;
  const near = nearest(word, patternNames());
  throw new Error(`Unknown pattern "${word}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${patternNames().join(', ')}. Or make your own with definePattern('${word}', { ... }).`);
}

/** Taken on the arms, or, when a blade comes at empty hands, with a jump out of its way: nobody stops steel with his skin. */
const arms = (d: Duel, from: Corner): string => (d.held(from) && !d.held(from.foe) ? 'back' : 'block');
/** Frames that the last blow, the fall and the look at it take. */
const END = 92;
/** The blow that somebody will do again and again: strong, clear, and possible to get out of the way of. */
const signature = (d: Duel, c: Corner): Move => { const open = d.openings(c); return open.length ? d.from(open) : d.pick(c, (m) => d.middle(m) && m.zone !== 'legs' && outs(m).some((n) => !answerOf(n).kind)); };
const attempt = (d: Duel, c: Corner, i: number, lands?: boolean, last = false) => {
  // Against somebody who knows how to take it, the last and greatest blow is the one that costs him the weapon.
  const open = last && lands !== true ? d.openings(c) : [];
  const m = open.length ? d.from(open) : d.pick(c, (q) => (i === 0 ? d.light(q) : i === 1 ? d.middle(q) : q.power >= 0.55 && !q.holds && d.stands(q) && !q.start));
  return d.blow(c, m, { lands, power: Math.min(0.86, m.power + 0.08 * i), grab: last ? 1 : 0.2 });
};
/** Tasks that only a longer fight has time for. */
const only = (yes: boolean, ...l: Task[]): Task[] => (yes ? l : []);
const TASKS = {
  /** Who is that? They measure each other, and what will matter is shown. */
  promise: (d, k) => { const first = d.chance(0.5) ? d.w : d.l; const next = first.foe; if (first.able.eye.rank > 0.9) d.act(first, 'stands still', { together: true }); else d.does(first, 'opens', true); if (k.until - d.t > 40) { if (next.able.eye.calm > 0.8) d.act(next, 'stands still', { together: true }); else d.does(next, 'opens', true); } d.still(8); },
  /** Free play: whoever is better has more of it. Rows of blows with stillness between them, a feint, a change of the art. */
  exchange: (d, k) => {
    // Somebody has the better start. Later it turns.
    const better = k.who; let c = better; let n = 0;
    while (d.t < k.until && n++ < 9) {
      if (c.head.fails >= 2 && c.able.eye.changes > 0 && d.chance(c.able.eye.changes)) d.change(c);
      const bait = c.head.fails > 0 && d.chance(c.able.eye.bait);
      if (bait && d.left() > END + 60) { d.act(c, 'feints'); d.why(c, 'feint', 'the guard has stood right, so he shows it one blow and gives another'); }
      const g = d.row(c, { feint: bait, open: c === better ? -2 : 2 });
      if (c.foe.f.down) d.up(c.foe);
      if (d.t >= k.until) break;
      // Who waits for the usual beat is late.
      const breaks = !g.countered && d.chance(c.able.eye.rhythm * 0.35);
      if (breaks) { d.still(5); d.why(c, 'rhythm', 'half a beat earlier than one would think'); d.row(c, { n: 1, open: -4 }); }
      d.apart(); c = c.foe;
    }
  },
  /** The same blow from both, and both stop it: they are alike. */
  mirror: (d) => { const m = d.pick(d.a, (q) => d.light(q) && outs(q).includes('block')); const same = (c: Corner) => (c === d.a || (!d.held(c) && !m.with) ? m : d.pick(c, d.light)); d.blow(d.a, same(d.a), { lands: false }); d.blow(d.b, same(d.b), { lands: false, rule: [d.b, 'mirror', 'the same blow, the same answer: they are alike'] }); d.still(14); },
  /** A blow is shown that will come again. It works, and nobody has understood it yet. */
  habit: (d, k) => { const c = k.who; const m = (d.habit = signature(d, c)); d.makeRoom(c, 1); const works = c.able.eye.rank > c.foe.able.eye.rank - 0.1; d.blow(c, m, works ? { lands: true, rule: [c, 'shows the habit', `the ${m.name} works, he will do it again`] } : { answer: arms(d, c), rule: [c, 'shows the habit', `the ${m.name} nearly works, he will do it again`] }); if (k.until - d.t > 30) { d.still(12); } },
  /** The later winner takes the worst of it, and goes down. */
  trouble: (d, k) => {
    const [w, l] = [k.who, k.who.foe]; if (!d.habit) d.habit = signature(d, l);
    const steps = Math.round((w.able.eye.rank - l.able.eye.rank) * 6); d.makeRoom(l, 2);
    if (steps >= 2) {
      // Somebody who stands far above him does not go down. But for a moment he has to give ground.
      d.blow(l, d.pick(l, d.middle), { lands: false, rule: [l, 'pressure', 'throws himself at him'] });
      d.blow(l, d.habit, { answer: arms(d, l), power: 0.8, rule: [l, 'habit', `the ${d.habit.name} pushes him back, it was close`] }); d.act(w, 'backs off'); return;
    }
    const m = d.habit; const down = m.answers.hit.filter((n) => answerOf(n).down); const falls = d.left() > END + 120;
    if (steps >= 1) d.blow(l, d.pick(l, d.light), { lands: false }); else d.blow(l, d.pick(l, d.light), { lands: true, rule: [l, 'pressure', 'has him where he wants him'] });
    d.blow(l, m, { answer: falls ? (down.length ? d.from(down.filter((n) => n !== 'fly' || d.stakes !== 'friendly').concat(down.length > 1 ? [] : ['down'])) : 'down') : undefined, lands: true, power: 0.72, rule: [l, 'habit', `again the ${m.name}, and again it lands`] });
    if (w.f.down) { w.f.free = Math.max(w.f.free, d.t) + 6; if (d.left() > END + 100 && l.able.eye.rank < 0.6) d.does(l, 'teases', true); d.up(w, d.chance(0.5)); }
  },
  /** Nothing moves, and somebody understands. */
  understand: (d, k) => { d.act(k.who, 'studies him'); d.why(k.who, 'understands', d.habit ? `the shoulder goes down before the ${d.habit.name}` : 'sees how the other one breathes'); d.still(k.until - d.t > 30 ? 16 : 8); },
  /** The same blow comes once more. This time he knows it. */
  caught: (d, k) => {
    const [w, l] = [k.who, k.who.foe]; const m = d.habit ?? signature(d, l); const r = w.able.eye.rank;
    const l2 = outsOf(w.able, m).filter((n) => n !== 'block' && (n !== 'catch' || r > 0.3) && (d.held(w) || !d.held(l) || !answerOf(n).kind));
    const grabs = d.takes(w, m);
    if (grabs.length && d.chance(0.4 + 0.6 * w.able.eye.disarm)) {
      const g = d.from(grabs); d.blow(l, m, { answer: g.way.name, rule: [w, 'weapon hand', `the ${m.name} once more: this time he takes the ${g.tool.weapon.name}`] });
      d.still(18, [w, 'weapon hand', 'now he has it, and both look at it']); return;
    }
    const { blow } = d.blow(l, m, { answer: l2.length ? d.from(l2) : 'back', power: Math.min(0.86, m.power + 0.1), rule: [w, 'habit', `the ${m.name} for the ${d.ring.beats.filter((b) => b.move === m.name && b.by === l.f.name).length + 1}. time: he is not there any more`] });
    d.ring.best.push({ frame: blow.hit.frame, from: blow.hit.frame - 12, to: blow.hit.frame + 10, at: blow.hit.at, why: 'dodge', by: l.f.name, on: w.f.name });
    if (d.left() > END + 24 && !l.f.down) d.blow(w, d.pick(w, (q) => d.middle(q) && q.frames.wind <= 14), { lands: true, rule: [w, 'counter', 'this was the opening he has waited for'] });
  },
  /** A big blow of the other one goes into the empty, and now he has the word. */
  turn: (d, k) => { const w = k.who; const open = d.openings(w.foe); const m = open.length ? d.from(open) : d.pick(w.foe, d.big); d.blow(w.foe, m, { lands: false, grab: 1 }); if (d.left() > END + 30) for (let i = 0; i < 2; i++) d.blow(w, d.pick(w, i ? d.middle : d.light), { row: i, lands: true, rule: i ? [w, 'row', 'does not let him breathe'] : [w, 'counter', 'goes in before the arm is back'] }); },
  /** Attempts, each bigger, and each answered with less. */
  attempts: (d, k) => {
    const c = k.who; const n = k.n ?? 3;
    for (let i = 0; i < n && (i === 0 || d.t < k.until || d.left() > END + 60 * (n - i)); i++) { attempt(d, c, i, false, i === n - 1); if (!c.f.down && !d.held(c) && d.held(c.foe)) { d.still(18, [c.foe, 'weapon hand', 'now he has it, and both look at it']); break; } if (i < n - 1) { d.still(12 + d.r() * 10); if (i === 0 && c.able.eye.calm < 0.5) d.act(c, 'circles', { together: true }); } }
  },
  /** He gets a door that is open. The weight is already behind it. */
  bait: (d, k) => { const w = k.who; const armed = d.held(w); if (!armed) d.act(w, 'opens the guard', { together: true }); d.why(w, 'bait', 'opens the guard on purpose'); d.blow(w.foe, d.pick(w.foe, d.middle), { lands: false, rule: [w, 'bait', 'the blow comes exactly where he wanted it'] }); if (d.left() > END + 10) d.blow(w, d.pick(w, (q) => d.middle(q) && q.frames.wind <= 14), { lands: true, rule: [w, 'counter', 'behind the door he stood ready'] }); },
  /** Something small that says who he is. */
  gesture: (d, k) => { d.act(k.who, d.held(k.who) ? 'waits' : k.who.able.temper === 'playful' ? 'taunts' : 'adjusts cuff'); },
  tease: (d, k) => { d.does(k.who, 'teases'); },
  still: (d, k) => { d.still((k.n ?? 0.8) * 30, [k.who, 'waits', 'nobody begins']); },
  circles: (d, k) => { d.act(k.who, 'circles', { together: true }); d.ring.t = Math.max(d.a.f.free, d.b.f.free); },
  /** Only a push. That is what hurts him. */
  push: (d, k) => { const c = k.who; if (d.held(c)) { attempt(d, c, 1, true); return; } d.blow(c, findMove('push')!, { answer: 'down', power: 0.4, rule: [c, 'mercy', 'a hand is enough'] }); c.foe.f.free += 4; },
  up: (d, k) => { d.up(k.who, true); },
  /** He has to touch him only once. */
  touch: (d, k) => { const c = k.who; d.act(c, 'feints'); d.blow(c, d.pick(c, (m) => d.light(m) && m.zone !== 'legs'), { answer: 'flinch', power: 0.2, rule: [c, 'learnt', 'shows one blow and gives another: the teacher feels it'] }); d.still(18); },
  breathe: (d) => { d.act(d.a, 'breathes', { together: true }); d.act(d.b, 'breathes', { together: true }); d.ring.t = Math.max(d.a.f.free, d.b.f.free); for (const c of [d.a, d.b]) d.why(c, 'saves power', 'both need air'); },
  change: (d, k) => { if (!d.change(k.who)) TASKS.understand(d, k); },
  /** He is stronger and sure of it. One moment he does not look. */
  pride: (d, k) => { const c = k.who; d.does(c, 'teases', true); d.why(c, 'pride', 'he thinks it is over, and shows it'); const w = c.foe; w.f.free = Math.max(w.f.free, c.f.free - 14); d.ring.t = Math.max(w.f.free, c.f.free - 14); c.f.free = Math.min(c.f.free, d.ring.t + 4); d.blow(w, d.pick(w, d.middle), { lands: true, rule: [w, 'pride', 'he did not look any more'] }); },
  /** The stronger one has given too much. */
  tired: (d, k) => { const c = k.who; c.head.breath = Math.min(c.head.breath, 22); d.still(26, [c, 'tired', 'has thrown too many blows, his hands sink']); attempt(d, c, 2, false); d.still(10); },
  /** There is one thing he can really do, and nobody has seen it. */
  one: (d, k) => { const w = k.who; const m = d.pick(w, (q) => q.power >= 0.5 && q.power < 0.9 && d.stands(q) && !q.holds && !q.start); d.act(w, 'stands still', { together: true }); d.still(10); d.blow(w, m, { lands: true, power: 0.8, rule: [w, 'one thing he can', `the ${m.name} is the one blow he has done ten thousand times`] }); },
  /** Something else happens for a moment, and he looks there. */
  aside: (d, k) => { const c = k.who; d.act(c, 'looks aside', { together: true }); d.why(c, 'help', 'somebody calls, and he looks away'); const w = c.foe; const t = Math.max(w.f.free, c.f.free - 14); d.ring.t = w.f.free = t; c.f.free = Math.min(c.f.free, t + 3); d.blow(w, d.pick(w, d.middle), { lands: true, rule: [w, 'help', 'uses the one second'] }); },
  /** He is driven step by step to what stands there. */
  drive: (d, k) => { const w = k.who; const n = d.thing(w.foe); for (let i = 0; i < 2 && d.left() > END + 20; i++) d.blow(w, w.able.art.from?.length || d.held(w) ? d.pick(w, d.middle) : findMove('push')!, { lands: true, rule: [w, 'place', n ? `one step nearer to the ${n}` : 'takes his ground away'] }); },
  /** Something lies there, and he takes it. */
  weapon: (d, k) => { const w = k.who; if (d.held(w)) { d.disarm(w); return; } d.act(w, 'finds a stick'); d.why(w, 'weapon', 'takes what lies there'); },
  disarm: (d, k) => { d.disarm(k.who); },
  finish: (d) => { if (!d.none) d.finish(); },
  /** Seen from far away, nothing has happened. */
  giveup: (d) => { if (d.none) return; const { w, l } = d; if (d.stakes === 'deadly') { d.finish(); return; } if (l.f.down) d.up(l, true); d.still(10); d.ring.surrender(l.f, w.f); d.why(l, 'gives up', 'has understood that it makes no sense'); },
  left: (d) => { d.after(); },
} satisfies Record<string, Do>;
const tasks: Record<string, Do> = { ...TASKS };
/** A task of your own for `definePattern`. It is given the duel, who does it, and until when. */
export function defineTask(name: string, go: Do): string { tasks[name] = go; return name; }

// ---------------------------------------------------------------- the patterns
definePattern('duel', { about: 'Open: they test each other, one gets into trouble, understands, and turns it', words: ['open', 'free'], fits: (p) => (p.gap >= 0 && p.gap <= 2 ? 1.6 : 0.3), tasks: (p) => (p.seconds < 8.5
  ? [{ do: 'exchange', share: 0.5 }, { do: 'turn', who: 'w' }, { do: 'finish' }, { do: 'left' }]
  : [{ do: 'promise', share: 0.1 }, { do: 'exchange', share: p.seconds < 13 ? 0.2 : 0.3 }, { do: 'trouble', who: 'w' }, { do: 'understand', who: 'w' }, ...only(p.seconds > 16, { do: 'exchange', share: 0.45 }, { do: 'habit', who: 'l' }), { do: 'caught', who: 'w' }, { do: 'finish' }, { do: 'left' }]) });
definePattern('equals', { about: 'A mirror: the same blow, the same answer, until somebody finds something new', words: ['two equals', 'mirror', 'rivals'], fits: (p) => (Math.abs(p.gap) === 0 ? 1.8 : 0), tasks: (p) => [{ do: 'circles', who: 'w' }, { do: 'mirror' }, { do: 'exchange', share: p.seconds > 14 ? 0.4 : 0.15 }, ...(p.seconds > 15 ? only(true, { do: 'breathe' }) : only(true, { do: 'still', n: 0.6 })), { do: 'trouble', who: 'w' }, { do: 'change', who: 'w' }, { do: 'turn', who: 'w' }, { do: 'finish' }, { do: 'left' }] });
definePattern('lesson', { about: 'Student and teacher: three attempts, each bigger; then he touches him once', words: ['teacher', 'student and teacher', 'training'], fits: (p) => (p.gap >= 2 && p.stakes === 'friendly' ? 3 : 0), grows: { before: 'push', with: [{ do: 'attempts', who: 'l', n: 1 }, { do: 'circles', who: 'l' }, { do: 'attempts', who: 'l', n: 1 }, { do: 'still', who: 'w', n: 0.7 }] }, tasks: (p) => [{ do: 'still', who: 'w', n: 0.5 }, { do: 'attempts', who: 'l', n: p.seconds > 16 ? 4 : 3, share: 0.45 }, { do: 'push', who: 'w' }, { do: 'up', who: 'l' }, { do: 'circles', who: 'l' }, ...only(p.seconds > 16, { do: 'attempts', who: 'l', n: 1, share: 0.2 }), { do: 'touch', who: 'l' }, { do: 'left' }] });
definePattern('calm', { about: 'The one who hardly moves: every attempt is bigger, every answer smaller', words: ['calm master', 'the calm old man', 'master'], fits: (p) => (p.gap >= 3 ? 2.4 : p.gap === 2 && p.still ? 1.6 : 0), grows: { before: 'gesture', with: [{ do: 'attempts', who: 'l', n: 1 }, { do: 'still', who: 'l', n: 0.8 }, { do: 'attempts', who: 'l', n: 1 }, { do: 'circles', who: 'l' }] }, tasks: (p) => [{ do: 'tease', who: 'l' }, { do: 'attempts', who: 'l', n: p.seconds > 14 ? 4 : 3, share: 0.6 }, { do: 'gesture', who: 'w' }, { do: 'attempts', who: 'l', n: 1, share: 0.2 }, { do: 'push', who: 'w' }, { do: 'still', who: 'w', n: 0.5 }, { do: p.stakes === 'deadly' ? 'finish' : 'giveup' }, { do: 'left' }] });
definePattern('trap', { about: 'The same blow lands twice. The third time it is waited for', words: ['the trap', 'habit'], fits: (p) => (p.gap >= 0 && p.gap <= 1 && p.seconds >= 9 ? 1.4 : 0), tasks: (p) => [{ do: 'promise', share: 0.08 }, { do: 'habit', who: 'l', share: 0.2 }, ...only(p.seconds > 15, { do: 'exchange', share: 0.25 }), { do: 'trouble', who: 'w' }, { do: 'understand', who: 'w' }, { do: 'caught', who: 'w' }, ...only(p.seconds > 13, { do: 'bait', who: 'w' }), { do: 'finish' }, { do: 'left' }] });
definePattern('too strong', { about: 'Force against cleverness: every blow breaks something, none hits. Less is more', words: ['strong', 'power against skill'], fits: (p) => (p.might ? 1.5 : 0), grows: { before: 'caught', with: [{ do: 'attempts', who: 'l', n: 1 }, { do: 'exchange', who: 'l', share: 0.4 }, { do: 'attempts', who: 'w', n: 1 }, { do: 'still', who: 'w', n: 0.7 }] }, tasks: (p) => [{ do: 'promise', share: 0.1 }, { do: 'attempts', who: 'l', n: 2, share: 0.3 }, { do: 'habit', who: 'w', share: 0.15 }, { do: 'attempts', who: 'l', n: p.seconds > 14 ? 2 : 1, share: 0.25 }, { do: 'still', who: 'w', n: 0.6 }, { do: 'caught', who: 'w' }, { do: 'finish' }, { do: 'left' }] });
definePattern('one blow', { about: 'Silence is the fight. One comes, one is there', words: ['silence', 'samurai'], fits: (p) => (p.high >= 0.66 && p.gap >= 0 && p.gap <= 1 && p.seconds <= 13 ? 1.5 : 0), grows: { before: 'attempts', with: [{ do: 'circles', who: 'w' }, { do: 'still', who: 'l', n: 2.2 }, { do: 'circles', who: 'l' }, { do: 'still', who: 'w', n: 2.8 }] }, tasks: (p) => [{ do: 'still', who: 'w', n: 1 }, { do: 'circles', who: 'l' }, { do: 'still', who: 'l', n: Math.min(3, Math.max(0.8, (p.seconds - 7.5) / 2)) }, { do: 'attempts', who: 'l', n: 1, share: 0.1 }, { do: 'finish' }, { do: 'still', who: 'w', n: 0.6 }, { do: 'left' }] });
definePattern('underdog', { about: 'The weaker one wins, and one has seen why', words: ['the weaker one wins', 'david'], fits: (p) => (p.gap < 0 ? 3 : 0), tasks: (p) => {
  const by: Record<Because, Task[]> = { habit: [{ do: 'habit', who: 'l' }, { do: 'trouble', who: 'w' }, { do: 'understand', who: 'w' }, { do: 'caught', who: 'w' }], pride: [{ do: 'trouble', who: 'w' }, { do: 'pride', who: 'l' }], tired: [{ do: 'trouble', who: 'w' }, { do: 'attempts', who: 'l', n: 2, share: 0.3 }, { do: 'tired', who: 'l' }], 'one thing he can': [{ do: 'trouble', who: 'w' }, { do: 'understand', who: 'w' }, { do: 'one', who: 'w' }], place: [{ do: 'trouble', who: 'w' }, { do: 'turn', who: 'w' }, { do: 'drive', who: 'w' }], weapon: [{ do: 'trouble', who: 'w' }, { do: 'weapon', who: 'w' }, { do: 'turn', who: 'w' }], help: [{ do: 'trouble', who: 'w' }, { do: 'aside', who: 'l' }] };
  const all = p.reasons.flatMap((x, i) => (i ? by[x].filter((q) => q.do !== 'trouble' && q.do !== 'understand') : by[x]));
  return [{ do: 'promise', share: 0.08 }, { do: 'exchange', who: 'l', share: p.seconds > 14 ? 0.35 : 0.12 }, ...all, { do: 'finish' }, { do: 'left' }];
} });

definePattern('hunt', { about: 'He is taken apart, quietly and in order; when nothing is left he throws himself at him', words: ['taken apart', 'the hunt'], fits: (p) => (p.gap >= 1 ? 1.5 : 0), tasks: (p) => [{ do: 'promise', share: 0.1 }, { do: 'attempts', who: 'l', n: 1, share: 0.1 }, { do: 'bait', who: 'w' }, { do: 'still', who: 'l', n: 0.5 }, ...only(p.seconds > 14, { do: 'exchange', share: 0.4 }), { do: 'change', who: 'w' }, { do: 'trouble', who: 'w' }, { do: 'turn', who: 'w' }, { do: 'finish' }, { do: 'left' }] });
definePattern('cat and mouse', { about: 'He could end it at once, and does not want to yet', words: ['plays with him'], fits: (p) => (p.gap >= 2 && !p.still ? 2 : p.gap >= 2 ? 1 : 0), grows: { before: 'touch', with: [{ do: 'attempts', who: 'l', n: 1 }, { do: 'circles', who: 'l' }, { do: 'attempts', who: 'l', n: 1 }, { do: 'tease', who: 'w' }] }, tasks: (p) => [{ do: 'attempts', who: 'l', n: 2, share: 0.35 }, { do: 'tease', who: 'w' }, { do: 'attempts', who: 'l', n: p.seconds > 13 ? 2 : 1, share: 0.3 }, { do: 'touch', who: 'w' }, { do: 'attempts', who: 'l', n: 1, share: 0.1 }, { do: 'finish' }, { do: 'left' }] });

/** Seconds that a task takes, about. */
const COST: Record<string, number> = { promise: 2, exchange: 2.5, mirror: 2, habit: 1, trouble: 2.8, understand: 1.7, caught: 1.4, turn: 1.6, attempts: 1.35, bait: 1.7, gesture: 1.3, tease: 1.2, still: 0.9, circles: 0.9, push: 1.3, up: 1.9, touch: 1.7, breathe: 1.5, change: 0.9, pride: 1.6, tired: 2.2, one: 1.6, aside: 1.6, drive: 1.6, weapon: 3, disarm: 0.8, finish: 2.1, giveup: 3, left: 1.6 };
/** What a short fight does without, first to last. What is needed to understand it stays the longest. */
const SPARE: TaskName[] = ['breathe', 'gesture', 'tease', 'circles', 'promise', 'change', 'still', 'up', 'bait', 'habit', 'exchange', 'push', 'attempts', 'mirror', 'touch', 'understand', 'trouble', 'caught', 'turn'];
const cost = (k: Task): number => (k.do === 'still' ? k.n ?? 0.8 : (COST[k.do] ?? 1.5) * (k.do === 'attempts' ? k.n ?? 3 : 1));
/** Leaves out what has no time, so that a fight of five seconds is one idea and not half of six. */
function shortened(list: Task[], seconds: number): Task[] {
  let l = [...list]; const sum = () => l.reduce((s, k) => s + cost(k), 0);
  for (const what of SPARE) while (sum() > seconds + 0.6 && l.length > 2) {
    const i = l.findIndex((k) => k.do === what); if (i < 0) break;
    if (what === 'attempts' && (l[i].n ?? 3) > 1) l = l.map((k, j) => (j === i ? { ...k, n: (k.n ?? 3) - 1 } : k)); else l = l.filter((_, j) => j !== i);
  }
  return l;
}

/** Finds the pattern, gives every task its time, and writes the fight. */
export function composeMinds(ring: Ring, o: FightOptions, variant: number): void {
  const d = new Duel(ring, o, variant);
  const seconds = o.seconds ?? 10;
  // Bows and whips have a choreography of their own.
  if ([d.a, d.b].some((c) => ['bow', 'whip'].includes(d.held(c) ?? ''))) { composeBlades(ring, { ...o, winner: o.winner ?? (d.w === d.a ? 'a' : 'b') }, variant); d.why(d.w, 'weapon', 'keeps the distance that his weapon needs'); return; }
  const r = d.r; const places = !!(o.place?.walls?.length || o.place?.tables?.length);
  const steps = Math.min(2, Math.max(1, -d.gap));
  if (o.because && !REASONS.includes(o.because)) throw new Error(`Unknown reason "${o.because}". Did you mean "${nearest(o.because, REASONS)}"? Use one of: ${REASONS.join(', ')}.`);
  const possible = REASONS.filter((x) => (x !== 'place' || places) && (x !== 'weapon' || (!!d.held(d.l) && !!d.held(d.w))) && x !== 'help' && !(x === 'tired' && d.l.able.eye.rank > 0.9) && !(x === 'pride' && d.l.able.eye.rank > 0.8 && d.l.able.temper !== 'proud'));
  const reasons: Because[] = o.because ? [o.because] : [];
  if (d.gap < 0) while (reasons.length < steps && possible.some((x) => !reasons.includes(x))) reasons.push(d.from(possible.filter((x) => !reasons.includes(x))));
  d.because = reasons;
  const might = (c: Corner) => c.able.powers.length > 0 || c.able.godlike === 'power';
  const pair: Pair = { gap: d.gap, seconds, armed: [!!d.held(d.w), !!d.held(d.l)], stakes: d.stakes, none: d.none, high: Math.min(d.w.able.eye.rank, d.l.able.eye.rank), might: might(d.l) && !might(d.w), still: d.w.able.godlike === 'still' || d.w.able.temper === 'calm', places, reasons };
  let p: Pattern;
  if (o.pattern) p = patternOf(o.pattern);
  else if (o.because) p = patternOf('underdog');
  else { const l = [...patterns.values()].map((q) => ({ q, w: q.fits(pair) ** 1.5 })).filter((q) => q.w > 0); let x = r() * l.reduce((s, q) => s + q.w, 0); p = (l.find((q) => (x -= q.w) <= 0) ?? l[0]).q; }
  ring.why.push({ frame: Math.round(ring.t), by: d.w.f.name, rule: 'pattern', text: `${p.name}: ${p.about}` });
  if (d.gap < 0) ring.why.push({ frame: Math.round(ring.t), by: d.w.f.name, rule: 'because', text: `the weaker one wins: ${reasons.join(' and ')}` });
  const list = shortened(p.tasks(pair).filter((k) => !(d.none && ['finish', 'giveup', 'push'].includes(k.do))), seconds);
  const grows = p.grows ?? { before: (['trouble', 'caught', 'turn', 'push', 'finish', 'giveup', 'left'] as TaskName[]).find((n) => list.some((k) => k.do === n)) ?? 'left', with: [{ do: 'exchange', who: 'l', share: 0.3 }, { do: 'exchange', who: 'w', share: 0.3 }] };
  const at = Math.max(0, list.findIndex((k) => k.do === grows.before));
  for (const [i, k] of list.entries()) {
    if (i === at) {
      const rest = list.slice(i).reduce((s, q) => s + cost(q), 0) * 30; let n = 0;
      // As long as there is time for one more of them and for everything that has to come after it.
      while (d.left() > rest + 30 * Math.max(1, cost(grows.with[n % grows.with.length]) * 0.8) && n < 40) { const g = grows.with[n++ % grows.with.length]; tasks[g.do]?.(d, { who: g.who === 'l' ? d.l : d.w, until: Math.min(d.t + (d.left() - rest) * (g.share ?? 1), d.goal - rest), n: g.n }); }
    }
    const go = tasks[k.do]; if (!go) throw new Error(`Pattern "${p.name}": the task "${k.do}" does not exist. Did you mean "${nearest(k.do, Object.keys(tasks))}"? Use one of: ${Object.keys(tasks).join(', ')}.`);
    const free = Math.max(0, d.left() - END);
    go(d, { who: k.who === 'l' ? d.l : d.w, until: d.t + free * (k.share ?? 0), n: k.n });
  }
  ring.won = d.none ? undefined : d.w.f; ring.gone = d.l.gone;
}
