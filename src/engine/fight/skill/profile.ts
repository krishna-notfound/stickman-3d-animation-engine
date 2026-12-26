/**
 * What somebody can do in a fight, as plain data that belongs to a design and is inherited like clothes:
 *
 *   ROLES.thief.extend(fighter('ninja', 'master'))                     a thief who fights as a master ninja
 *   ROLES.hero.extend(fighter('boxing', 'expert')).extend(powers('fire'))   the powers of a hero, and an art
 *   class Teacher extends roleClass('monk') { static design = fighter('kung fu', 'master') }
 *   fight(a, b, { fighters: ['ninja master', { level: 'beginner' }] })      for one fight only, laid over the design
 *
 * Who decides what, when several come together (`mergeFights`):
 *   arts      add up. The newest is the first one: its stance, guard and walk are used, the others are what he changes into.
 *   level     said together with arts it belongs to these arts, and the older arts keep theirs. Said alone it is for everything.
 *             Eyes and mind (reaction, reading, calm) are always those of the best art.
 *   powers    add up.   everything else   the last word wins.   `null` takes something away.
 * Words are checked where they are known: in `fight()`. A wrong one stops with the nearest right one.
 *
 * This file is part of every design, so nothing of the fight itself may be imported here.
 */
/** The ladder. `brawler intermediate advanced` and others are understood too, see `skill/levels.ts`. */
export type LevelName = 'beginner' | 'basic' | 'trained' | 'expert' | 'master' | 'legend' | 'godlike' | (string & {});
export type ArtName = 'street' | 'boxing' | 'kung fu' | 'brawl' | (string & {});
export type PowerName = 'fire' | 'energy' | 'strength' | 'flight' | 'speed' | 'shockwave' | (string & {});
/** How he is while he fights. `calm` hardly shows anything, `hot` attacks too much, `playful` teases, `proud` shows it, `cold` ends it soon, `afraid` keeps away. */
export type Temper = 'calm' | 'hot' | 'playful' | 'proud' | 'cold' | 'afraid';
/** Two ways to be godlike: `still` hardly moves, `power` breaks the ground. `both` is still until it is serious. */
export type Godlike = 'still' | 'power' | 'both';
/** How he is today. It moves the level by one step at most, whatever comes together. */
export type State = 'tired' | 'hurt' | 'angry' | 'protects' | 'drunk' | 'own weapon';
/** An art, or an art with the level he has in it. */
export type Learnt = ArtName | { art: ArtName; level?: LevelName };

/** Everything is optional: whatever is missing is usual. */
export interface FightProfile {
  level?: LevelName;
  arts?: Learnt[];
  powers?: PowerName[];
  temper?: Temper;
  godlike?: Godlike;
  /** What he is bad at, on top of what his art is bad at: 'legs', 'kick', 'throw', 'near', 'far'. */
  weak?: string[];
  /** How he is today: ['tired'], ['protects', 'hurt']. */
  today?: State[];
}
export type FightChanges = { [K in keyof FightProfile]?: FightProfile[K] | null };
/** A profile with every art and its level written out. */
export interface Skill extends Omit<FightProfile, 'arts' | 'level'> { level?: LevelName; arts: { art: ArtName; level?: LevelName }[] }

const open = (l: Learnt): { art: ArtName; level?: LevelName } => (typeof l === 'string' ? { art: l } : l);
const same = (a: string, b: string) => a.toLowerCase().trim() === b.toLowerCase().trim();
/** One profile laid over another. The rules stand at the top of this file. */
export function mergeFights(base: FightProfile | undefined, more: FightChanges | null | undefined): FightProfile | undefined {
  if (more === null) return undefined;
  if (!more) return base;
  const out: FightProfile = { ...base };
  const arts = (base?.arts ?? []).map(open);
  if (more.arts === null) delete out.arts;
  else if (more.arts?.length) {
    const fresh = more.arts.map(open).map((l) => ({ art: l.art, level: l.level ?? more.level ?? arts.find((q) => same(q.art, l.art))?.level }));
    const old = arts.filter((l) => !fresh.some((q) => same(q.art, l.art))).map((l) => ({ art: l.art, level: l.level ?? base?.level }));
    out.arts = [...fresh, ...old];
  } else if (more.level && arts.length) out.arts = arts.map((l) => ({ art: l.art }));
  if (more.powers) out.powers = [...new Set([...more.powers, ...(base?.powers ?? [])])];
  if (more.weak) out.weak = [...new Set([...more.weak, ...(base?.weak ?? [])])];
  for (const k of ['level', 'powers', 'temper', 'godlike', 'weak', 'today'] as const) {
    if (more[k] === null) delete out[k];
    else if (k !== 'powers' && k !== 'weak' && more[k] !== undefined) (out as Record<string, unknown>)[k] = more[k];
  }
  return out;
}
/** A ready piece for `extend`, for the `look` of an actor or for `static design`: an art, a level, or both, in any order. */
export function fighter(art: ArtName | ArtName[], level?: LevelName, more: Omit<FightProfile, 'arts' | 'level'> = {}): { fights: FightProfile } {
  return { fights: { ...(level ? { level } : {}), arts: Array.isArray(art) ? art : [art], ...more } };
}
/** The powers of a hero as a piece of their own, so that they go with any art and any level. */
export const powers = (...names: PowerName[]): { fights: FightProfile } => ({ fights: { powers: names } });
/** What can be written in `fights`, for the check of a design. */
export const FIGHT_KEYS = ['level', 'arts', 'powers', 'temper', 'godlike', 'weak', 'today'];
export function fightProblems(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (typeof v !== 'object' || Array.isArray(v)) return ['fights must be an object like { level: "master", arts: ["boxing"] }, or fighter("boxing", "master")'];
  const bad = Object.keys(v).filter((k) => !FIGHT_KEYS.includes(k)).map((k) => `fights.${k} does not exist. Use: ${FIGHT_KEYS.join(', ')}`);
  for (const k of ['arts', 'powers', 'weak', 'today']) { const l = (v as Record<string, unknown>)[k]; if (l !== undefined && l !== null && !Array.isArray(l)) bad.push(`fights.${k} must be a list, like ["${l}"]`); }
  return bad;
}
