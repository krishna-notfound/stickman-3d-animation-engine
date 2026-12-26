/** What one person can do in one fight: the profile of the design, what was said for this fight laid over it, and every word looked up. */
import type { Actor } from '../../actor.ts';
import type { Fighter } from '../rig.ts';
import type { StyleName } from '../moves.ts';
import { allArts, artOf, findArt, powerOf, type Art, type Power } from './arts.ts';
import { findLevel, levelOf, numbersAt, type Level } from './levels.ts';
import { natural } from './who.ts';
import { mergeFights, type FightChanges, type FightProfile, type Godlike, type State, type Temper } from './profile.ts';
import { nearest } from '../../custom.ts';

/** How a fighter is given for one fight: words in any order ('ninja master', 'beginner', 'boxing + judo expert'), a profile, or a piece from `fighter()`. */
export type Wish = string | FightChanges | { fights: FightChanges };
export interface Able {
  /** Sees, thinks, keeps calm: the level of his best art. */
  eye: Level;
  /** What he knows, the first one is home. `hands` is the level in the art he uses now. */
  arts: { art: Art; level: Level }[]; now: number;
  readonly art: Art; readonly hands: Level;
  powers: Power[]; temper?: Temper; godlike?: Godlike;
  /** Factors on the chance that something gets through: from the art he uses now, and his own. */
  weak(word: string): number;
}
const TEMPERS: Temper[] = ['calm', 'hot', 'playful', 'proud', 'cold', 'afraid'];
const own = new Set(['legs', 'head', 'body', 'chin', 'punch', 'kick', 'throw', 'blade', 'near', 'far']);

/** 'ninja master', 'advanced boxing + judo': levels, arts and tempers in any order. */
export function readWish(w: Wish | null | undefined): FightChanges | undefined {
  if (!w) return undefined;
  if (typeof w !== 'string') return 'fights' in w ? (w as { fights: FightChanges }).fights : (w as FightChanges);
  const out: FightChanges = {};
  const arts: string[] = [];
  let words = w.toLowerCase().split(/[\s,+&]+/).filter((x) => x && x !== 'and' && x !== 'in' && x !== 'of');
  while (words.length) {
    // The longest run of words that is known counts: 'kung fu', 'street king'.
    let n = Math.min(3, words.length);
    for (; n > 0; n--) {
      const x = words.slice(0, n).join(' ');
      // `street` is a level and an art: the art is meant.
      if (findArt(x)) { arts.push(findArt(x)!.name); break; }
      if (findLevel(x)) { out.level = findLevel(x)!.name; break; }
      if ((TEMPERS as string[]).includes(x)) { out.temper = x as Temper; break; }
    }
    if (!n) {
      const all = [...allArts().flatMap((a) => [a.name, ...(a.words ?? [])]), ...['beginner', 'basic', 'intermediate', 'trained', 'advanced', 'expert', 'master', 'legend', 'godlike'], ...TEMPERS];
      const near = nearest(words[0], all);
      throw new Error(`Fighter "${w}": "${words[0]}" is neither a level nor an art.${near ? ` Did you mean "${near}"?` : ''} Arts: ${allArts().map((a) => a.name).join(', ')}. Levels: beginner, basic, trained, expert, master, legend, godlike.`);
    }
    words = words.slice(n);
  }
  if (arts.length) out.arts = arts;
  return out;
}
/** What such a person can do by nature, then the design, then what was said for this fight: the last word wins. */
export const profileOf = (a: Actor, wish?: Wish | null): FightProfile | undefined => {
  const own = a.look.fights;
  // Somebody who has learnt something is no longer what his job says, except for what he did not say.
  const base = own?.arts?.length ? { ...natural(a.role), arts: undefined, level: own.level ?? natural(a.role)?.level } : natural(a.role);
  return titled(mergeFights(mergeFights(base && Object.fromEntries(Object.entries(base).filter(([, v]) => v !== undefined)), own), readWish(wish)));
};
/** `fighter('veteran')`: a title is a level and no art. */
function titled(p: FightProfile | undefined): FightProfile | undefined {
  const isTitle = (l: NonNullable<FightProfile['arts']>[number]) => { const n = typeof l === 'string' ? l : l.art; return !findArt(n) && !!findLevel(n); };
  const t = p?.arts?.find(isTitle); if (!p || !t) return p;
  const arts = p.arts!.filter((l) => !isTitle(l)).map((l) => (typeof l === 'string' ? l : l.art)); const { arts: _, ...rest } = p; void _;
  return { ...rest, ...(arts.length ? { arts } : {}), level: findLevel(typeof t === 'string' ? t : t.art)!.name };
}
/** Steps up or down, by what he is today. */
const PUSH: Record<State, number> = { tired: -1, hurt: -1, angry: -1, drunk: -1, protects: 1, 'own weapon': 1 };
function today(l: Level, states: State[] = []): Level {
  if (!states.length) return l;
  for (const s of states) if (!(s in PUSH)) throw new Error(`Unknown state "${s}". Did you mean "${nearest(s, Object.keys(PUSH))}"? Use some of: ${Object.keys(PUSH).join(', ')}.`);
  const by = Math.max(-1, Math.min(1, states.reduce((n, s) => n + PUSH[s], 0)));
  if (!by && !states.includes('angry')) return l;
  const rank = Math.max(0, Math.min(1, l.rank + by / 6));
  const n = numbersAt(rank);
  return { ...l, ...n, rank, ...(states.includes('angry') ? { force: Math.min(1, l.force + 0.16), calm: 0.05 } : {}) };
}

/** The art that a style of the old kind belongs to, for people who bring none. */
const HOME: Record<string, string> = { street: 'street', boxing: 'boxing', martial: 'martial', hero: 'hero', mass: 'mass', sword: 'sword' };
export function ableOf(a: Actor, wish?: Wish | null, style?: StyleName): Able {
  const p = profileOf(a, wish) ?? {};
  if (p.temper && !TEMPERS.includes(p.temper)) throw new Error(`Unknown temper "${p.temper}". Did you mean "${nearest(p.temper, TEMPERS)}"? Use one of: ${TEMPERS.join(', ')}.`);
  const level = p.level ? today(levelOf(p.level), p.today) : undefined;
  const given = (p.arts ?? []).map((l) => (typeof l === 'string' ? { art: l } : l)) as { art: string; level?: string }[];
  const arts = (given.length ? given : [{ art: HOME[style ?? 'street'] ?? 'street' }]).map((l) => ({ art: artOf(l.art), level: today(l.level ? levelOf(l.level) : p.level ? levelOf(p.level) : levelOf('trained'), p.today) }));
  const best = arts.reduce((m, l) => (l.level.rank > m.rank ? l.level : m), arts[0].level);
  const mine: Record<string, number> = Object.fromEntries((p.weak ?? []).map((w) => [w, 1.5]));
  for (const w of Object.keys(mine)) if (!own.has(w)) throw new Error(`Unknown weakness "${w}". Use one of: ${[...own].join(', ')}.`);
  return {
    eye: level && level.rank > best.rank ? level : best, arts, now: 0,
    get art() { return this.arts[this.now].art; }, get hands() { return this.arts[this.now].level; },
    powers: (p.powers ?? []).map(powerOf), temper: p.temper, godlike: p.godlike,
    weak(word) { return (this.art.weak?.[word] ?? 1) * (mine[word] ?? 1); },
  };
}
export const ableIn = (f: Fighter): Able | undefined => f.gear.able as Able | undefined;
