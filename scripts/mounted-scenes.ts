// The fights that are drawn and measured. Every one takes a seed.
import '../src/engine/fight/all.ts';
import '../src/engine/fight/mounted/all.ts';
import { role } from '../src/engine/presets/roles.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { joust } from '../src/engine/fight/mounted/joust.ts';
import { duel } from '../src/engine/fight/mounted/duel.ts';
import { charge, formation } from '../src/engine/fight/mounted/charge.ts';
import { archers } from '../src/engine/fight/mounted/archers.ts';
import type { MountedFight } from '../src/engine/fight/mounted/result.ts';

const R = Math.PI / 2;
export const steed = (x: number, z: number, left = false, kind = 'horse', wear = ['saddle', 'bridle']) => animal(kind, { at: [x, z], facing: left ? -R : R, wear, seed: Math.round(x * 3 + z) + 40 });
export const man = (name: string, seed = 1, at: [number, number] = [0, 0], facing = R) => role(name as never, { at, facing, seed });
const foes = (n: number, seed: number) => Array.from({ length: n }, (_, i) => man(['thief', 'pirate', 'viking', 'builder', 'farmer'][i % 5], i + seed, [(i % 3) * 1.6 + ((i * seed) % 4) * 0.3, (i - (n - 1) / 2) * 1.15], -R));
export const SCENES: Record<string, (seed?: number) => MountedFight> = {
  joust: (seed = 1) => joust({ who: man('knight'), on: steed(-9, 0) }, { who: man('king', 2), on: steed(9, 0, true) }, { from: 4, winner: 'a', seed }),
  joust2: (seed = 1) => joust({ who: man('knight'), on: steed(-8 - (seed % 3) * 0.7, 0) }, { who: man('king', 2), on: steed(8 + (seed % 4) * 0.5, 0, true) }, { from: 4, winner: seed % 2 ? 'b' : 'a', passes: 2, seed }),
  duel: (seed = 1) => duel({ who: man('warrior'), on: steed(-4 - (seed % 3) * 0.5, 0) }, { who: man('knight', 2), on: steed(4, 0.3 * (seed % 2), true) }, { from: 4, winner: seed % 2 ? 'a' : 'b', blows: 4, seed }),
  passes: (seed = 1) => duel({ who: man('warrior'), on: steed(-8, 0) }, { who: man('knight', 2), on: steed(8.5, 0, true) }, { from: 4, how: 'pass', winner: seed % 2 ? 'a' : 'b', blows: 2, seed }),
  charge: (seed = 1) => charge(formation(3, { at: [-10, 0], facing: R }).map((p, i) => ({ who: man(['knight', 'warrior', 'king'][i], i + seed), on: steed(p.at[0], p.at[1]) })), foes(5, seed), { from: 4, seed }),
  troop: (seed = 1) => charge(formation(3 + (seed * 5) % 10, { at: [-10, 0], facing: R }).map((p, i) => ({ who: man(['knight', 'warrior', 'king'][i % 3], i + seed), on: steed(p.at[0], p.at[1]) })), foes(3 + (seed * 3) % 7, seed), { from: 4, seed, weapon: seed % 3 ? undefined : 'spear' }),
  archers: (seed = 1) => archers([0, 1].slice(0, 1 + (seed % 2)).map((i) => ({ who: man(['archer', 'warrior'][i], i + seed), on: steed(-9 - i * 2.5, i) })), foes(2 + (seed % 2), seed), { from: 2, arrows: 3, seed }),
  elephant: (seed = 1) => { const e = steed(-6, 0, false, 'elephant', ['howdah']); return archers([{ who: man('archer', seed), on: e, weapon: 'bow', drives: false }, { who: man('farmer', seed + 1), on: e, seat: -1, weapon: null }], foes(2, seed), { from: 2, how: 'stand', arrows: 2, seed }); },
};
