/**
 * The registry of fight moves, answers and styles.
 *
 * A move is written once with `defineMove`. `fight()` and the beat reader (`'a jab > b ducks'`) find it by its name and its
 * styles, so a new folder of moves (blades, for example) needs no change here: it only registers its own.
 */
import { nearest } from '../custom.ts';
import type { Vec3 } from '../math.ts';
import type { Fighter } from './rig.ts';
import type { FightOptions, Ring } from './script.ts';

export type HitKind = 'punch' | 'kick' | 'slam' | 'blade' | 'clash' | 'block' | 'throw' | 'fall' | 'step' | 'blast' | 'burn' | 'shot' | 'crash';
/** Something that hits something. Camera, sparks, dust and sound of others hang on this list. */
export interface Hit { frame: number; at: Vec3; /** Where the force goes. */ dir: Vec3; /** 0 to 1; above 0.8 it ends something. */ power: number; kind: HitKind; by?: string; on?: string; missed?: boolean }

/** How a fighter stands ready. More with `defineStance`. */
export type StanceName = 'boxer' | 'street' | 'martial' | 'swordsman' | 'hero' | 'calm' | (string & {});
/** Which kind of fight a move belongs to. `sword` moves come from `fight/blades/`. */
export type StyleName = 'street' | 'boxing' | 'martial' | 'sword' | 'hero' | 'mass' | (string & {});
/** Where a move lands. `weapon` is the blade or stick of the other one, `none` is a move without a target. */
export type Zone = 'head' | 'chin' | 'body' | 'legs' | 'weapon' | 'none';

/** What the other one does. The first line is taken when the move lands, the second when it does not. */
export type AnswerName =
  | 'flinch' | 'snap' | 'fold' | 'stagger' | 'spin' | 'knees' | 'fly' | 'down' | 'trip' | 'wall' | 'table' | 'dizzy' | 'faint' | 'giveup'
  | 'block' | 'parry' | 'duck' | 'lean' | 'back' | 'sidestep' | 'roll' | 'hop' | 'catch' | 'clash'
  | (string & {});

/** Everything a move is told when it is performed. */
export interface MoveCall {
  /** Frame of the contact. The move began `frames.wind` frames before. */
  hit: number;
  /** Where to land, in the world: on the skin of the other one, or where they would have been when they get out of the way. */
  at: Vec3;
  /** Flat direction from the one who acts to the other one. */
  dir: Vec3;
  /** Metres between the two on the frame `hit`. Whoever moves has to come to this distance. */
  gap: number;
  /** 0 to 1. `'a hook!!'` gives more, `'a jab?'` less. */
  power: number;
  /** The answer chosen for the other one. */
  answer: AnswerName;
  missed: boolean;
}

export interface MoveDef {
  /** The fights it is used in. */
  styles: StyleName[];
  /** Other words the beat reader understands. */
  words?: string[];
  /** Metres between the middles of the two on the frame of the contact, for people of normal size. */
  distance: number;
  /** Metres between the two when it begins, for a run or a leap. Without it, `distance` and a little more. */
  start?: number;
  /** Frames before the contact (anticipation and strike), and after it until the next move may begin. */
  frames: { wind: number; recover: number };
  zone: Zone;
  /** Where the force goes, seen from the one who acts: [right, up, forward]. A lead with the right side mirrors `right`. */
  direction: Vec3;
  /** Usual power, 0 to 1. */
  power: number;
  kind: HitKind;
  /** Answers that suit it: when it lands, by growing power, and when it does not. `fight()` chooses from these. */
  answers: { hit: AnswerName[]; avoid: AnswerName[] };
  /** How often `fight()` picks it: 1 is usual. 0 is only by name. */
  often?: number;
  /** 'open' for the first move, 'end' for the last. */
  part?: 'open' | 'any' | 'end';
  /**
   * Write the movement of `a`, from `c.hit - frames.wind` on, so that fist, foot or blade is at `c.at` on frame `c.hit`.
   * Write nothing for `b`: the answer does that. (Throws are the exception: they set `holds` and move both.)
   */
  perform: (a: Fighter, b: Fighter, t: number, c: MoveCall) => Performed | void;
  /** It moves both people by itself, so no answer is played. */
  holds?: boolean;
  /** Kinds of weapon it is done with. Whoever has none is given one before the fight begins. */
  with?: string[];
  /** Called after `perform` of the one who strikes and before an answer that gives way: blades meet first, then somebody staggers. */
  before?: (a: Fighter, b: Fighter, hit: Hit) => void;
  /** Whether it goes past without touching anything. Without it: when the answer avoids and records no contact. */
  misses?: (a: Fighter, b: Fighter, hit: number, answer: Answer) => boolean;
  /** Own place for the contact, when a zone is not enough. Called before `perform`. */
  contact?: (a: Fighter, b: Fighter, hit: number, answer?: Answer) => Vec3;
}
/** Optional corrections by the move or the answer: the real point, when it is over, and further hits (a fall, a second blow). */
export interface Performed { at?: Vec3; /** Frame when the one who acted is free again. */ end?: number; /** Frame when the other one is free again. */ free?: number; /** Frame when the other one can be hit again: combinations go on before `free`. */ open?: number; hits?: Hit[] }

/** What the other one does. `perform` writes only the movement of `b`, who is hit or gets out of the way. */
export interface AnswerDef {
  /** True for everything that keeps the move from landing. */
  avoids?: boolean;
  /** What is recorded instead of the kind of the move, for example 'block' or 'clash'. Nothing touches at a duck: leave it out. */
  kind?: HitKind;
  words?: string[];
  /** Where the move is stopped, instead of where it was going: the forearm before the face, the blade. */
  meet?: (b: Fighter, a: Fighter, at: Vec3, dir: Vec3) => Vec3;
  /** Movement of `b`. `hit` is what the move would do. Returns when `b` is free again, and further hits such as the fall. */
  perform: (b: Fighter, a: Fighter, hit: Hit, move: Move) => Performed;
  /** `b` lies on the ground afterwards, or leaves the fight. */
  down?: boolean;
}

/** A way of fighting: which stance, and what happens at the beginning. */
export interface StyleDef {
  stance: StanceName;
  /** Called once for each fighter before the first beat: draw a sword, raise the fists. Returns the frame when ready. */
  prepare?: (f: Fighter, other: Fighter, t: number) => number;
  /** Called after the last beat, for the winner and the loser. */
  finish?: (f: Fighter, other: Fighter, t: number, won: boolean) => number;
  /** Weapons that are given to both when none are chosen, and the distance at which they begin. */
  weapons?: string; gap?: number;
  /** Writes the whole choreography, instead of the usual one. */
  compose?: (ring: Ring, o: FightOptions, variant: number) => void;
  /** Frames of a beat: 1 is usual, less is faster. */
  tempo?: number;
}

/** Anything one person does alone between blows, for the beat reader: 'a circles', 'b gets up', 'a draws the sword'. */
export interface ActDef { words?: string[]; /** As the first beat it is an entrance: nobody comes closer before it. 'air' comes from above and is not seen before. */ enters?: true | 'air'; styles?: StyleName[]; /** Returns when they are free again. Set `down` on the fighter when they lie. */ perform: (f: Fighter, other: Fighter, t: number, amount?: number) => number | { end: number; hits?: Hit[] } }

export interface Move extends MoveDef { name: string }
export interface Answer extends AnswerDef { name: string }
export interface Style extends StyleDef { name: string }
export interface Act extends ActDef { name: string }

const moves = new Map<string, Move>();
const answers = new Map<string, Answer>();
const styles = new Map<string, Style>();
const acts = new Map<string, Act>();
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

export function defineMove(name: string, def: MoveDef): string { moves.set(name, { ...def, name }); return name; }
export function defineAnswer(name: string, def: AnswerDef): string { answers.set(name, { ...def, name }); return name; }
export function defineAct(name: string, def: ActDef): string { acts.set(name, { ...def, name }); return name; }
export function defineStyle(name: string, def: StyleDef): string { styles.set(name, { ...def, name }); return name; }

const seek = <T extends { name: string; words?: string[] }>(m: Map<string, T>, word: string): T | undefined => {
  const w = key(word);
  for (const s of [w, w.replace(/(e?s|ed)$/, ''), w.replace(/s$/, '')]) for (const v of m.values()) if (key(v.name) === s || v.words?.some((x) => key(x) === s)) return v;
  return undefined;
};
const need = <T extends { name: string; words?: string[] }>(m: Map<string, T>, kind: string, word: string): T => {
  const v = seek(m, word);
  if (v) return v;
  const near = nearest(word, [...m.keys()]);
  throw new Error(`Unknown ${kind} "${word}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${[...m.keys()].join(', ')}.`);
};
export const findMove = (word: string) => seek(moves, word);
export const findAnswer = (word: string) => seek(answers, word);
export const findAct = (word: string) => seek(acts, word);
export const allActs = (): Act[] => [...acts.values()];
export const moveOf = (word: string): Move => need(moves, 'fight move', word);
export const answerOf = (word: string): Answer => need(answers, 'answer', word);
export const styleOf = (word: string): Style => need(styles, 'fight style', word);
/** All moves of a style, in the order they were defined. */
export const movesOf = (style: StyleName): Move[] => [...moves.values()].filter((m) => m.styles.includes(style));
export const allMoves = (): Move[] => [...moves.values()];
export const allAnswers = (): Answer[] => [...answers.values()];
export const allStyles = (): Style[] => [...styles.values()];
