/**
 * The ladder, as numbers in one table. A level changes two things: how a body does what a move asks for (`skill/manner.ts`), and what
 * the head behind it sees and chooses (`skill/mind.ts`). Nothing else knows the names of levels, so a new one is one line:
 *
 *   defineLevel('street king', { rank: 0.55, about: 'learnt it outside', guard: 0.4, bait: 0.7 })
 *
 * Everything left out is mixed from the two neighbours on the ladder.
 */
import { nearest } from '../../custom.ts';
import { clamp, lerp } from '../../math.ts';
import type { LevelName } from './profile.ts';

/** All shares are 0 to 1. Factors are 1 for a move as it is written. Frames are at 30 a second. */
export interface LevelNumbers {
  // ---- the body
  /** Length of the wind-up. The longer it is, the earlier the other one sees the blow. */
  wind: number;
  /** How far body and fist go back in it. */
  swing: number;
  /** How far the body goes into the blow, and after it: above 1 it falls behind its own fist. */
  land: number; after: number;
  /** 1 stands like a tree, 0 stumbles after every miss. */
  balance: number;
  /** Time until the guard is back, and frames of it in which he only holds the last picture of the blow, as he was taught. */
  recover: number; holds: number;
  /** 0 the hands hang open, 1 they are where they belong, also the one that does not strike. */
  guard: number;
  /** Restless bouncing while he waits. */
  nerves: number;
  /** Metres between the skin and a blow that he lets pass. */
  margin: number;
  /** What a blow does, 0 to 1: chosen from the answers of the move. */
  force: number;
  /** Price of every blow in breath. */
  breath: number;
  // ---- the head
  /** Frames after the beginning of a blow until he sees it. Below 0 he knows it before. */
  sees: number;
  /** Share of wrong answers although there was time. */
  wrong: number;
  /** So often he has to see the same blow before he waits for it. 9 is never. */
  reads: number;
  /** Blows in one breath, fewest and most. */
  combo: [number, number];
  /** Share of his blows that go wide by themselves. */
  misses: number;
  /** What he does when he sees it in time, as weights: takes it on the arms, goes out of the way, leads it past him. */
  block: number; evade: number; parry: number;
  /** Answers at once after a blow that did not land. */
  counter: number;
  /** Feints and opens a door on purpose, goes round, breaks the rhythm, uses the force of the other one. */
  bait: number; angle: number; rhythm: number; borrow: number;
  /** Uses walls, tables and what lies about. Goes for the hand with the weapon, and takes it. */
  place: number; disarm: number;
  /** Changes between his arts when something does not work: 0 never, 0.5 between two phrases, 1 inside a phrase. */
  changes: number;
  /** How many of his kind strike at the same time when they are many. */
  together: number;
  /** 1 shows nothing, 0 shows everything. */
  calm: number;
}
export interface Level extends LevelNumbers { name: string; rank: number; words: string[]; about: string }
export type LevelDef = Partial<LevelNumbers> & { rank: number; words?: string[]; about?: string };

const levels = new Map<string, Level>();
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const mix = (a: Level, b: Level, w: number): LevelNumbers => {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(a) as (keyof Level)[]) {
    const [x, y] = [a[k], b[k]];
    if (typeof x === 'number') out[k] = lerp(x, y as number, w);
    else if (k === 'combo') out[k] = [0, 1].map((i) => Math.round(lerp(a.combo[i], b.combo[i], w)));
  }
  delete out.rank;
  return out as unknown as LevelNumbers;
};
/** The numbers of any place on the ladder, 0 to 1. */
export function numbersAt(rank: number): LevelNumbers {
  const l = LADDER.map((n) => levels.get(key(n))!);
  const r = clamp(rank, l[0].rank, l[l.length - 1].rank);
  const i = Math.max(1, l.findIndex((q) => q.rank >= r));
  return mix(l[i - 1], l[i], (r - l[i - 1].rank) / (l[i].rank - l[i - 1].rank));
}
export function defineLevel(name: LevelName, def: LevelDef): string {
  const full = levels.size < LADDER.length ? (def as LevelNumbers & LevelDef) : { ...numbersAt(def.rank), ...def };
  levels.set(key(name), { words: [], about: '', ...full, name });
  return name;
}
/** The seven steps. The numbers of the head are the research of 25 December 2026 (a jab takes 7 frames, nobody sees one in less than 6, so whoever stops it has read it before). */
export const LADDER: LevelName[] = ['beginner', 'basic', 'trained', 'expert', 'master', 'legend', 'godlike'];
const step = (name: string, about: string, words: string[], n: LevelNumbers) => defineLevel(name, { rank: LADDER.indexOf(name) / 6, about, words, ...n });
step('beginner', 'Never learnt it: eyes shut, swings from far behind, falls after the own fist', ['untrained', 'novice', 'nobody', 'civilian', 'helpless', 'level 1'], {
  wind: 1.5, swing: 1.7, land: 1.4, after: 2.6, balance: 0, recover: 1.9, holds: 0, guard: 0, nerves: 2, margin: 0.2, force: 0.1, breath: 1.5,
  sees: 14, wrong: 0.5, reads: 9, combo: [1, 1], misses: 0.4, block: 0.5, evade: 0.5, parry: 0, counter: 0, bait: 0, angle: 0, rhythm: 0, borrow: 0, place: 0, disarm: 0, changes: 0, together: 1, calm: 0 });
step('basic', 'Street courage: chin out, big angry swings, no guard after them', ['brawler', 'low', 'street', 'rookie', 'recruit', 'level 2'], {
  wind: 1.25, swing: 1.45, land: 1.2, after: 1.8, balance: 0.3, recover: 1.45, holds: 0, guard: 0.35, nerves: 1.4, margin: 0.15, force: 0.32, breath: 1.5,
  sees: 10, wrong: 0.3, reads: 9, combo: [1, 2], misses: 0.24, block: 0.5, evade: 0.5, parry: 0.03, counter: 0.12, bait: 0, angle: 0, rhythm: 0, borrow: 0, place: 0.3, disarm: 0.03, changes: 0, together: 1, calm: 0.12 });
step('trained', 'Learnt it: a clean stance, short rows of blows, the guard comes back', ['intermediate', 'medium', 'average', 'normal', 'student', 'soldier', 'level 3'], {
  wind: 1, swing: 1, land: 1, after: 1.1, balance: 0.65, recover: 1.1, holds: 4, guard: 0.95, nerves: 1, margin: 0.1, force: 0.48, breath: 1,
  sees: 8, wrong: 0.2, reads: 3, combo: [2, 3], misses: 0.12, block: 0.62, evade: 0.38, parry: 0.12, counter: 0.3, bait: 0.18, angle: 0.25, rhythm: 0.05, borrow: 0, place: 0.15, disarm: 0.15, changes: 0, together: 2, calm: 0.35 });
step('expert', 'Light feet, feints, makes the other one miss and strikes back at once', ['advanced', 'high', 'skilled', 'pro', 'professional', 'champion', 'veteran', 'level 4'], {
  wind: 0.9, swing: 0.72, land: 1, after: 0.8, balance: 0.88, recover: 0.9, holds: 0, guard: 0.95, nerves: 0.7, margin: 0.07, force: 0.64, breath: 0.85,
  sees: 6, wrong: 0.12, reads: 2, combo: [2, 4], misses: 0.06, block: 0.5, evade: 0.45, parry: 0.3, counter: 0.55, bait: 0.45, angle: 0.5, rhythm: 0.45, borrow: 0.3, place: 0.5, disarm: 0.4, changes: 0.5, together: 2, calm: 0.6 });
step('master', 'Little movement, a quiet face: does less, and does it first', ['sensei', 'guru', 'ustad', 'grandmaster', 'commando', 'level 5'], {
  wind: 0.8, swing: 0.15, land: 0.2, after: 0.1, balance: 1, recover: 0.65, holds: 0, guard: 1, nerves: 0.3, margin: 0.04, force: 0.8, breath: 0.7,
  sees: 3, wrong: 0.07, reads: 1, combo: [2, 4], misses: 0.03, block: 0.3, evade: 0.5, parry: 0.55, counter: 0.75, bait: 0.55, angle: 0.7, rhythm: 0.65, borrow: 0.6, place: 0.65, disarm: 0.8, changes: 1, together: 2, calm: 0.85 });
step('legend', 'Hands down, walks, and has answered before the blow is finished', ['grand', 'myth', 'legendary', 'level 6'], {
  wind: 0.7, swing: 0.2, land: 0.28, after: 0.25, balance: 1, recover: 0.6, holds: 0, guard: 1, nerves: 0.12, margin: 0.025, force: 0.9, breath: 0.55,
  sees: 0, wrong: 0.04, reads: 0, combo: [1, 5], misses: 0.01, block: 0.14, evade: 0.56, parry: 0.7, counter: 0.9, bait: 0.5, angle: 0.8, rhythm: 0.8, borrow: 0.8, place: 0.75, disarm: 0.93, changes: 1, together: 3, calm: 0.95 });
step('godlike', 'No effort at all: is simply not where the blow is', ['god', 'godly', 'divine', 'unbeatable', 'immortal', 'level 7'], {
  wind: 0.7, swing: 0.08, land: 0.1, after: 0.1, balance: 1, recover: 0.55, holds: 2, guard: 1, nerves: 0, margin: 0.015, force: 1, breath: 0.4,
  sees: -6, wrong: 0.01, reads: 0, combo: [1, 1], misses: 0, block: 0.04, evade: 0.66, parry: 0.8, counter: 0.96, bait: 0.25, angle: 0.8, rhythm: 0.9, borrow: 0.95, place: 0.7, disarm: 1, changes: 1, together: 3, calm: 1 });

export const findLevel = (word: string): Level | undefined => levels.get(key(word)) ?? [...levels.values()].find((l) => l.words.some((w) => key(w) === key(word)));
export const levelNames = (): string[] => [...levels.values()].map((l) => l.name);
export function levelOf(word: LevelName): Level {
  const l = findLevel(word);
  if (l) return l;
  const all = [...levels.values()].flatMap((q) => [q.name, ...q.words]);
  const near = nearest(word, all);
  throw new Error(`Unknown level "${word}".${near ? ` Did you mean "${findLevel(near)!.name}"?` : ''} Use one of: ${levelNames().join(', ')}. Or make your own with defineLevel('${word}', { rank: 0.5 }).`);
}
