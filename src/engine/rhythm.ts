/**
 * The rhythm of several walkers: all in step, or everybody in an own one. Only the time and the leg; who walks where is not decided here.
 *   const step = inStep(men, 6);                                         // for a way of 6 metres that all of them walk
 *   men.forEach((a, i) => a.walkTo([goals[i][0], goals[i][1]], t, step)); // same leg, same moment, all halt at step.halt(t)
 *   friends.forEach((a, i) => { const own = ownRhythm(a, `A-${i}`); a.walkTo(goals[i], t + own.late, own); });
 */
import type { Actor, Side } from './actor.ts';
import { DEFAULT_BUILD } from './design.ts';
import { clamp } from './math.ts';
import { GAITS, type WalkStyle } from './walk.ts';

/** Give these to `walkTo` as they are. */
export interface Rhythm { style: WalkStyle; frames: number; first: Side }
/**
 * One rhythm for everybody. `metres` is the way that each of them walks; it has to be the same for all, also round corners (`via`), or the
 * places in the formation change. Long and short legs take the same step.
 */
export function inStep(group: Actor[], metres: number, o: Partial<Rhythm> = {}): Rhythm & { steps: number; /** The frame when all of them stand. */ halt: (t: number) => number } {
  const style = o.style ?? 'march';
  const g = GAITS[style] ?? GAITS.march;
  const leg = group.length ? group.reduce((n, a) => n + a.build.leg, 0) / group.length / DEFAULT_BUILD.leg : 1;
  const frames = o.frames ?? g.frames;
  const steps = Math.max(1, Math.round(metres / (g.step * leg)));
  return { style, frames, first: o.first ?? 'L', steps, halt: (t) => t + (steps + 1) * frames };
}
/**
 * A rhythm that belongs to one person and is the same in every scene: the pace a little quicker or slower, an own leg, and a few frames
 * later. `id` is any name or number: 'A-12'. Two people with different IDs do not stay in step.
 */
export function ownRhythm(who: Actor, id: string | number, o: Partial<Rhythm> = {}): Rhythm & { late: number } {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  // Neighbours in a list have names that hardly differ: mix them well.
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
  const part = (n: number) => ((h >>> n) & 255) / 255;
  const style = o.style ?? who.trait('walkStyle');
  const g = GAITS[style] ?? GAITS.walk;
  // Short legs go quicker, so that a child keeps up.
  const leg = clamp(who.build.leg / DEFAULT_BUILD.leg, 0.65, 1.15);
  return { style, frames: o.frames ?? (g.frames * (0.92 + 0.16 * part(0)) * leg) / clamp(who.trait('quickness'), 0.9, 1.15), first: o.first ?? (part(8) < 0.5 ? 'L' : 'R'), late: Math.round(9 * part(16)) };
}
