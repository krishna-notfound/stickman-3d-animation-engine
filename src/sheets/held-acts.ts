/** Short performances with clothes in the hands: used by the held sheet and by the checks in scripts/test-engine.ts. */
import { actor, type Actor } from '../engine/actor.ts';
import { character } from '../engine/cast.ts';
import { held, type Held } from '../engine/held/held.ts';
import type { Wear } from '../engine/draw.ts';

export interface HeldAct { who: Actor; thing: Held; end: number; marks: Record<string, number>; hook?: [number, number, number] }
type Options = { facing?: number; style?: '2d' | '3d'; build?: string };
const under: Wear[] = [{ style: 'school shirt', color: '#f1e6cc', accent: '#a8642a' }, { style: 'trousers', color: '#4a5a7a' }, { style: 'boots' }];
const person = (o: Options, wear: Wear[], hair = 'short') => actor({ look: character({ build: (o.build ?? 'thin') as never, hair: { style: hair, color: '#6b4a34' }, wear }), facing: o.facing ?? 0, style: o.style, seed: 4 });
const jacket: Wear = { style: 'leather jacket', color: '#8a5230', accent: '#e8c890' };

const putOnWith = (piece: Wear, more: Wear[] = under) => (o: Options): HeldAct => {
  const who = person(o, [...more, piece]);
  const thing = held(who, piece.style);
  const up = thing.holdUp(6);
  const on = thing.putOn(up.end + 16);
  return { who, thing, end: on.end + 24, marks: { up: up.end, put: on.start, on: on.end } };
};
const takeOffWith = (piece: Wear, more: Wear[] = under) => (o: Options): HeldAct => {
  const who = person(o, [...more, piece]);
  const thing = held(who, piece.style);
  const off = thing.takeOff(14);
  const up = thing.holdUp(off.end + 6);
  return { who, thing, end: up.end + 20, marks: { off: off.start, free: off.end } };
};
export const HELD_ACTS: Record<string, (o: Options) => HeldAct> = {
  'jacket on': putOnWith(jacket),
  'jacket off': takeOffWith(jacket),
  'coat on': putOnWith({ style: 'trench coat' }),
  'coat off': takeOffWith({ style: 'trench coat' }),
  'shirt on': putOnWith({ style: 'tshirt', color: '#e4573f' }, [{ style: 'trousers' }, { style: 'sneakers' }]),
  'shirt off': takeOffWith({ style: 'sweater' }, [{ style: 'trousers' }, { style: 'sneakers' }]),
  'scarf on': putOnWith({ style: 'scarf' }),
  'scarf off': takeOffWith({ style: 'scarf' }),
  'cap on': putOnWith({ style: 'cap', color: '#c23b32' }),
  'helmet on': putOnWith({ style: 'space helmet' }),
  'hat off': takeOffWith({ style: 'straw hat' }),
  'jacket shake': (o) => { const who = person(o, [...under, jacket]); const thing = held(who, 'leather jacket'); const up = thing.holdUp(4); const s = thing.shake(up.end + 6); return { who, thing, end: s.end + 20, marks: { shake: s.start } }; },
  'jacket over': (o) => { const who = person(o, [...under, jacket]); const thing = held(who, 'leather jacket'); const up = thing.holdUp(4); const s = thing.throwOver(up.end + 8); const to = who.walkTo([who.rootAt(0)[0] + Math.sin(o.facing ?? 0) * 1.2, Math.cos(o.facing ?? 0) * 1.2], s.end + 10); return { who, thing, end: to + 12, marks: { over: s.start } }; },
  'jacket hook': (o) => { const who = person(o, [...under, jacket]); const thing = held(who, 'leather jacket'); const hook: [number, number, number] = [0.62, 1.32, 0.1]; const s = thing.hangOn(hook, 20, { side: 'L' }); return { who, thing, end: s.end + 40, marks: { hang: s.start }, hook }; },
  'jacket arm': (o) => { const who = person(o, [...under, jacket]); const thing = held(who, 'leather jacket'); const up = thing.holdUp(4); const s = thing.foldOver(up.end + 8); return { who, thing, end: s.end + 24, marks: { fold: s.start } }; },
  'towel over': (o) => { const who = person(o, under); const thing = held(who, { cloth: 'towel', color: '#f2efe6', lining: '#dfe6ee' }); const up = thing.holdUp(4); const s = thing.throwOver(up.end + 8); return { who, thing, end: s.end + 30, marks: { over: s.start } }; },
  'towel arm': (o) => { const who = person(o, under); const thing = held(who, { cloth: 'towel', color: '#7fb0c8' }); const s = thing.foldOver(10); return { who, thing, end: s.end + 30, marks: { fold: s.start } }; },
  'blanket shake': (o) => { const who = person(o, under); const thing = held(who, { cloth: 'blanket' }); const up = thing.holdUp(4); const s = thing.shake(up.end + 6); return { who, thing, end: s.end + 20, marks: { shake: s.start } }; },
};
