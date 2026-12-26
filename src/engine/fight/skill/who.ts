/**
 * What the ready people can do by nature. Only a start: a design, a script or `fighters` always says something else, and it counts only in a
 * fight that asks for levels. One line each, easy to change: level, arts, temper.
 *
 * 'krav maga | street' means: the first of these arts that exists.
 */
import { findArt } from './arts.ts';
import type { FightProfile, Godlike, LevelName, Temper } from './profile.ts';

type Line = [level: LevelName, arts: string, temper?: Temper, more?: { powers?: string[]; godlike?: Godlike; weak?: string[] }];
const NOBODY = 'street';
export const WHO: Record<string, Line> = {
  // 1 never learnt it
  child: ['beginner', NOBODY, 'playful'], schoolgirl: ['beginner', NOBODY, 'afraid'], clerk: ['beginner', NOBODY, 'afraid'], teacher: ['beginner', NOBODY, 'afraid'], manager: ['beginner', NOBODY, 'hot'],
  tycoon: ['beginner', NOBODY, 'afraid'], politician: ['beginner', NOBODY, 'afraid'], scientist: ['beginner', NOBODY, 'afraid'], doctor: ['beginner', NOBODY, 'calm'], bride: ['beginner', NOBODY, 'hot'],
  grandmother: ['beginner', NOBODY, 'hot'], clown: ['beginner', NOBODY, 'playful'], philosopher: ['beginner', NOBODY, 'calm'], artist: ['beginner', NOBODY, 'afraid'],
  // 2 the street
  shopkeeper: ['basic', 'street', 'hot'], chef: ['basic', 'street', 'hot'], student: ['basic', 'street', 'proud'], thief: ['basic', 'street', 'proud'], cowboy: ['basic', 'street', 'proud'], prisoner: ['basic', 'street', 'hot'],
  rockstar: ['basic', 'street', 'proud'], fisher: ['basic', 'street', 'hot'], farmer: ['basic', 'street', 'hot'], builder: ['basic', 'street', 'proud'], rabbit: ['basic', 'street', 'afraid'],
  // 3 trained
  officer: ['trained', 'krav maga | martial'], pilot: ['trained', 'krav maga | martial'], astronaut: ['trained', 'krav maga | martial', 'calm'], archer: ['trained', 'martial'], athlete: ['trained', 'parkour | boxing', 'proud'],
  pirate: ['trained', 'sword + street', 'playful'], dancer: ['trained', 'capoeira | martial', 'playful'], fox: ['trained', 'street', 'playful'],
  // 4 one art, very well
  detective: ['expert', 'boxing', 'calm'], viking: ['expert', 'wrestling | street + sword', 'hot'], knight: ['expert', 'sword', 'proud'], king: ['expert', 'sword', 'proud'], princess: ['expert', 'kalaripayattu | martial', 'calm'],
  robot: ['expert', 'martial', 'cold'], bear: ['expert', 'wrestling | street', 'calm', { powers: ['strength'] }],
  // 5 two arts and a weapon
  ninja: ['master', 'ninjutsu | martial + sword', 'calm'], 'blue ninja': ['master', 'ninjutsu | martial + sword', 'calm'], 'winter ninja': ['master', 'ninjutsu | martial + sword', 'calm'],
  warrior: ['master', 'sword + martial', 'calm'], monk: ['master', 'kung fu | martial', 'calm'], alien: ['master', 'martial', 'playful', { powers: ['energy'] }], ghost: ['master', 'martial', 'playful'],
  // 6 hands down
  // They know nothing else: `presets/akhara.ts`.
  pehlwan: ['expert', 'kushti', 'calm'], 'kalari fighter': ['expert', 'kalaripayattu', 'calm'], 'silambam fighter': ['expert', 'silambam', 'playful'], 'gatka player': ['expert', 'gatka', 'playful'],
  'ninja leader': ['legend', 'ninjutsu | martial + sword', 'proud'], elder: ['legend', 'kung fu | martial + street', 'calm'], mastermind: ['legend', 'martial + street', 'cold'],
  // 7 beyond people
  hero: ['godlike', 'hero + boxing', 'proud', { powers: ['strength', 'flight'], godlike: 'power' }], wizard: ['godlike', 'martial', 'calm', { powers: ['energy', 'fire'], godlike: 'power' }],

  // New people of the same table. A line may wait here for its character.
  goon: ['basic', 'street', 'hot'], soldier: ['trained', 'krav maga | martial', 'cold'], guard: ['trained', 'krav maga | martial'], 'karate student': ['trained', 'karate | martial'],
  'veteran soldier': ['expert', 'krav maga | martial', 'cold'], boxer: ['expert', 'boxing', 'proud'], 'muay thai fighter': ['expert', 'muay thai | martial', 'cold'], 'gang boss': ['expert', 'street + boxing', 'cold'], bodyguard: ['expert', 'krav maga | boxing', 'calm'],
  commando: ['master', 'krav maga | martial + ninjutsu | street', 'cold'], 'karate teacher': ['master', 'karate | martial', 'calm'], 'kalari teacher': ['master', 'kalaripayattu | martial + silambam | sword', 'calm'], assassin: ['master', 'ninjutsu | martial + sword', 'cold'],
  'calm old teacher': ['legend', 'kung fu | tiger | martial + wing chun | street', 'calm'], 'mass hero': ['godlike', 'mass hero | mass + boxing', 'proud', { powers: ['strength'], godlike: 'power' }], 'master of masters': ['godlike', 'kung fu | tiger | martial', 'calm', { godlike: 'still' }],
};
/** The profile of a ready role, with every art that exists. */
export function natural(role: string | undefined): FightProfile | undefined {
  const w = role ? WHO[role] : undefined;
  if (!w) return undefined;
  const arts = w[1].split('+').map((l) => l.split('|').map((x) => x.trim()).find((x) => findArt(x))).filter((x): x is string => !!x);
  return { level: w[0], arts: arts.length ? arts : [NOBODY], ...(w[2] ? { temper: w[2] } : {}), ...w[3] };
}
