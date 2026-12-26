/**
 * One person alone who runs, climbs, rolls and flips through a place: `freerun(hero, { from: 0, to: [9, 0], place, beats: ['runs 3', 'vaults',
 * 'rolls', 'runs 2', 'runs up the wall'] })`. The same words as in a fight, joined without a stop, for chases and for whoever trains alone.
 */
import '../all.ts';
import { Actor } from '../../actor.ts';
import { nearest } from '../../custom.ts';
import type { Vec3 } from '../../math.ts';
import { allActs, findAct, type Hit, type StanceName } from '../moves.ts';
import { Fighter, type Place } from '../rig.ts';
import { openTo, type Spot } from './free-kit.ts';

export interface FreerunOptions {
  /** First frame. He may stand or come out of a walk. */
  from: number;
  /** Where the way leads. Without it, ahead. */
  to?: Spot;
  /** `'runs 3'`, `'vaults'`, `'rolls'`, ... or `{ to: [x, z] }` for a corner. See `freerunWords()`. */
  beats: (string | { to: Spot })[];
  place?: Place;
  view?: Vec3; stance?: StanceName; seed?: number;
  /** How he stands at the end. 'runs' gives him back in full run, for a cut. */
  ends?: 'guard' | 'runs';
}
export interface Freerun { end: number; hits: Hit[]; beats: { text: string; frame: number; end: number }[]; who: Fighter }
export const freerunWords = (): string[] => allActs().filter((a) => a.styles?.includes('parkour') || a.styles?.includes('ninjutsu') || a.styles?.includes('capoeira')).map((a) => a.name);

export function freerun(actor: Actor, o: FreerunOptions): Freerun {
  const p = actor.rootAt(o.from);
  const yaw = actor.pose(o.from).yaw;
  const far = (from: Spot, to: Spot): Spot => { const [x, z] = [to[0] - from[0], to[1] - from[1]]; const l = Math.hypot(x, z) || 1; return [to[0] + (x / l) * 60, to[1] + (z / l) * 60]; };
  const first = o.to ?? [p[0] + Math.sin(yaw), p[2] + Math.cos(yaw)] as Spot;
  // Somebody far away whom nobody sees gives the direction.
  const goal = (to: Spot, at: Spot) => { const q = far(at, to); return new Fighter(new Actor({ at: q, facing: 0 }), o.from, { name: 'goal' }); };
  const f = new Fighter(actor, o.from, { name: 'a', stance: o.stance ?? 'parkour', seed: o.seed ?? 1 });
  f.place = o.place ?? {};
  if (o.view) f.view = o.view;
  let ghost = goal(first, [p[0], p[2]]);
  openTo(f, o.from - 1, Math.atan2(first[0] - p[0], first[1] - p[2]));
  const hits: Hit[] = [];
  const beats: Freerun['beats'] = [];
  let t = o.from;
  f.key('look', t - 1, t, 0);
  for (const b of o.beats) {
    if (typeof b !== 'string') { const at = f.rootAt(t); ghost = goal(b.to, [at[0], at[2]]); continue; }
    const words = b.replace(/\s*\d+(\.\d+)?.*$/, '').trim();
    const act = findAct(words);
    if (!act) { const n = nearest(words, freerunWords()); throw new Error(`freerun: "${words}" is not known.${n ? ` Did you mean "${n}"?` : ''} Use one of: ${freerunWords().join(', ')}.`); }
    const r = act.perform(f, ghost, t, Number(b.match(/\d+(\.\d+)?/)?.[0]) || undefined);
    const end = typeof r === 'number' ? r : r.end;
    if (typeof r !== 'number') hits.push(...(r.hits ?? []));
    beats.push({ text: b, frame: t, end });
    t = f.free = end;
  }
  if (o.ends !== 'runs' && f.rushing?.at === t) t = f.rushing.stops;
  f.hold(t + 4, { in: 5 });
  actor.log.push({ t: o.from, kind: 'freerun', until: t + 4 });
  return { end: t + 4, hits, beats, who: f };
}
