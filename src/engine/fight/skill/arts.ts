/**
 * An art is a way of fighting, written as data in a file of its own (`fight/arts/boxing.ts` is the shortest full example): how he
 * stands and goes, which moves he knows and likes, what he answers with, his combinations, how he ends it, and what he is bad at.
 * It never says how good he is (`skill/levels.ts`) and never what happens (`skill/mind.ts`). Every art can meet every other one.
 */
import { nearest } from '../../custom.ts';
import { taken, allAnswers, allMoves, findAct, findAnswer, findMove, moveOf, movesOf, type Move, type StanceName, type StyleName } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import type { ArtName } from './profile.ts';

export interface ArtDef {
  /** Other names, also in other languages: ['muay thai', 'thai boxing']. */
  words?: string[];
  about: string;
  /** How he stands (`defineStance`), and what else he changes into between two phrases. */
  stance: StanceName; stances?: StanceName[];
  /** The art is known by its hands (crane, tiger, drunken): the higher levels, who else take a hand behind the back, leave them as they are. */
  keepsHands?: boolean;
  /** All moves of these fights with their usual weight, and then single moves with an own weight: 0 never, 1 usual, 3 his favourite. */
  from?: StyleName[]; moves?: Record<string, number>;
  /** Answers he likes when a blow comes. What is not named here has weight 0.4, as long as the blow allows it. */
  answers?: Record<string, number>;
  /** Blows that grow out of each other. The first ones are tried first when the distance is right. */
  combos?: string[][];
  /** Moves that end a fight, best first. Without them the hardest moves he knows. */
  finishes?: string[];
  /** Metres between the two when he waits: near for a wrestler (1.1), far for a kicker (1.9). */
  distance: number;
  /** Frames of stillness between two phrases, and how much he goes round the other one instead of standing (0 to 1). */
  rest?: [number, number]; circles?: number;
  /** What he does alone (`defineAct`): before it begins, between two phrases, to tease, when he has won. */
  acts?: { opens?: string[]; between?: string[]; teases?: string[]; wins?: string[] };
  /** What the body does by itself while he waits in his stance from `t0` to `t1`: a tapping foot, hops, a swaying trunk. Only `pulse`, `nudge` and `face`: a blow may come at any time. */
  idle?: (f: Fighter, t0: number, t1: number) => void;
  /** Kinds of weapon that belong to it, best first: ['staff', 'sword']. For whoever chooses the weapons of a fight; nobody draws one by himself. */
  weapons?: string[];
  /**
   * What gets through more easily, as a factor on the chance: 1.5 is a real weakness, 0.6 a strength. Words: a zone (head chin body legs), a
   * kind (punch kick throw blade), `near`, `far`, or the name of a move. Whoever is good enough finds it out and uses it.
   */
  weak?: Record<string, number>;
}
export interface Art extends ArtDef { name: string }

const arts = new Map<string, Art>();
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const known = new WeakMap<Art, { move: Move; weight: number }[]>();
export function defineArt(name: ArtName, def: ArtDef): string { taken('defineArt', name, arts.get(key(name))); arts.set(key(name), { ...def, name }); return name; }
export const findArt = (word: string): Art | undefined => arts.get(key(word)) ?? [...arts.values()].find((a) => a.words?.some((w) => key(w) === key(word)));
export const allArts = (): Art[] => [...arts.values()];
export const artNames = (): string[] => allArts().map((a) => a.name);
export function artOf(word: ArtName): Art {
  const a = findArt(word);
  if (a) return a;
  const near = nearest(word, allArts().flatMap((q) => [q.name, ...(q.words ?? [])]));
  throw new Error(`Unknown art "${word}".${near ? ` Did you mean "${findArt(near)!.name}"?` : ''} Use one of: ${artNames().join(', ')}. Or make your own with defineArt('${word}', { ... }).`);
}
/** The moves of an art with their weights. Looked up once. */
export function movesOfArt(a: Art): { move: Move; weight: number }[] {
  let l = known.get(a);
  if (!l) {
    const m = new Map<string, { move: Move; weight: number }>();
    for (const s of a.from ?? []) for (const q of movesOf(s)) if ((q.often ?? 1) > 0) m.set(q.name, { move: q, weight: q.often ?? 1 });
    for (const [w, weight] of Object.entries(a.moves ?? {})) { const q = moveOf(w); if (weight > 0) m.set(q.name, { move: q, weight }); else m.delete(q.name); }
    known.set(a, (l = [...m.values()]));
  }
  return l;
}
/** Everything in an art that nobody knows, for the check: a wrong move, answer, act. */
export function artProblems(a: Art): string[] {
  const bad: string[] = [];
  const look = (what: string, word: string, find: (w: string) => unknown, all: string[]) => { if (!find(word)) { const n = nearest(word, all); bad.push(`${a.name}: the ${what} "${word}" does not exist.${n ? ` Did you mean "${n}"?` : ''}`); } };
  const moves = allMoves().map((m) => m.name);
  for (const w of [...Object.keys(a.moves ?? {}), ...(a.combos ?? []).flat(), ...(a.finishes ?? [])]) look('move', w, findMove, moves);
  for (const w of Object.keys(a.answers ?? {})) look('answer', w, findAnswer, allAnswers().map((m) => m.name));
  for (const w of Object.values(a.acts ?? {}).flat()) look('act', w!, findAct, []);
  if (!bad.length && !movesOfArt(a).length) bad.push(`${a.name}: has no moves`);
  return bad;
}

// ---------------------------------------------------------------- powers
/** What a power adds to any art and any level: moves that are used seldom and at the great moments, and things done alone. */
export interface PowerDef { words?: string[]; about: string; moves?: Record<string, number>; acts?: string[]; /** Comes in with one of these: 'lands', 'flies over'. */ enters?: string[] }
export interface Power extends PowerDef { name: string }
const powers = new Map<string, Power>();
export function definePower(name: string, def: PowerDef): string { powers.set(key(name), { ...def, name }); return name; }
export const powerNames = (): string[] => [...powers.values()].map((p) => p.name);
export function powerOf(word: string): Power {
  const p = powers.get(key(word)) ?? [...powers.values()].find((q) => q.words?.some((w) => key(w) === key(word)));
  if (p) return p;
  const near = nearest(word, [...powers.values()].flatMap((q) => [q.name, ...(q.words ?? [])]));
  throw new Error(`Unknown power "${word}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${powerNames().join(', ')}. Or make your own with definePower('${word}', { ... }).`);
}
