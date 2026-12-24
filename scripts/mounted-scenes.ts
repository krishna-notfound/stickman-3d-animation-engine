// The fights that are drawn and measured. Every one takes a seed.
import '../src/engine/fight/all.ts';
import '../src/engine/fight/mounted/all.ts';
import { role } from '../src/engine/presets/roles.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { joust } from '../src/engine/fight/mounted/joust.ts';
import { duel } from '../src/engine/fight/mounted/duel.ts';
import type { MountedFight } from '../src/engine/fight/mounted/result.ts';

const R = Math.PI / 2;
export const steed = (x: number, z: number, left = false, kind = 'horse', wear = ['saddle', 'bridle']) => animal(kind, { at: [x, z], facing: left ? -R : R, wear, seed: Math.round(x * 3 + z) + 40 });
export const man = (name: string, seed = 1, at: [number, number] = [0, 0], facing = R) => role(name as never, { at, facing, seed });
export const SCENES: Record<string, (seed?: number) => MountedFight> = {
  joust: (seed = 1) => joust({ who: man('knight'), on: steed(-9, 0) }, { who: man('king', 2), on: steed(9, 0, true) }, { from: 4, winner: 'a', seed }),
  joust2: (seed = 1) => joust({ who: man('knight'), on: steed(-8 - (seed % 3) * 0.7, 0) }, { who: man('king', 2), on: steed(8 + (seed % 4) * 0.5, 0, true) }, { from: 4, winner: seed % 2 ? 'b' : 'a', passes: 2, seed }),
  duel: (seed = 1) => duel({ who: man('warrior'), on: steed(-4 - (seed % 3) * 0.5, 0) }, { who: man('knight', 2), on: steed(4, 0.3 * (seed % 2), true) }, { from: 4, winner: seed % 2 ? 'a' : 'b', blows: 4, seed }),
  passes: (seed = 1) => duel({ who: man('warrior'), on: steed(-8, 0) }, { who: man('knight', 2), on: steed(8.5, 0, true) }, { from: 4, how: 'pass', winner: seed % 2 ? 'a' : 'b', blows: 2, seed }),
};
