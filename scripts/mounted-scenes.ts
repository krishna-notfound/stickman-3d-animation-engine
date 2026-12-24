// The fights that are drawn and measured. Every one takes a seed.
import '../src/engine/fight/all.ts';
import '../src/engine/fight/mounted/all.ts';
import { role } from '../src/engine/presets/roles.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { joust } from '../src/engine/fight/mounted/joust.ts';
import { duel } from '../src/engine/fight/mounted/duel.ts';
import { charge, formation } from '../src/engine/fight/mounted/charge.ts';
import { archers } from '../src/engine/fight/mounted/archers.ts';
import { jumpOff, jumpOffAndFight, leapAcross, overTheHead, pickUp } from '../src/engine/fight/mounted/stunts.ts';
import { Rider } from '../src/engine/fight/mounted/rider.ts';
import { Book } from '../src/engine/fight/mounted/result.ts';
import { beatNear, blow } from '../src/engine/fight/mounted/blows.ts';
import { against } from '../src/engine/fight/mounted/against.ts';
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
  off: (seed = 1) => { const b = new Book(); const h = steed(-8, 0); h.gallopTo([14, 0], 0); const r = new Rider(man('warrior', seed), h, { name: 'a', weapon: 'sword' }); b.riders.push(r); const j = jumpOff(r, 38 + seed, { side: seed % 2 ? 'R' : 'L' }); b.foes.push(j.fighter); b.hits.push(...j.hits); return b.finish(j.end); },
  across: (seed = 1) => { const b = new Book(); const [h, g] = [steed(-8, 0), steed(-8 + (seed % 3) * 0.2, seed % 2 ? 1.25 : -1.25)]; h.gallopTo([14, 0], 0); g.gallopTo([14, seed % 2 ? 1.25 : -1.25], 0); const r = new Rider(man('warrior', seed), h, { name: 'a' }); b.riders.push(r); const j = leapAcross(r, g, 36 + seed); b.riders.push(j.rider); return b.finish(j.end + 30); },
  pick: (seed = 1) => { const b = new Book(); const h = steed(-7, 0); h.canterTo([10, 0], 0); const r = new Rider(man('cowboy', seed), h, { name: 'a' }); b.riders.push(r); const j = pickUp(r, man('princess', seed + 4, [-1, seed % 2 ? 1.0 : -1.0], R), { from: 2, name: 'b' }); b.riders.push(j.rider); console.log('pick', j.meet, j.end, j.miss.toFixed(3)); return b.finish(j.end + 30); },
  head: (seed = 1) => { const b = new Book(); const h = steed(-6, 0); const e = h.canterTo([0, 0], 0); const r = new Rider(man('cowboy', seed), h, { name: 'a' }); b.riders.push(r); const j = overTheHead(r, Math.round(e) - 3); b.foes.push(j.fighter); b.hits.push(...j.hits); return b.finish(j.fighter.free + 6); },
  foot: (seed = 1) => against({ who: man('warrior', seed), on: steed(-7, 0) }, man('viking', seed + 1, [0, 0.4 * (seed % 3)], -R), { from: 2, passes: 1 + (seed % 3), winner: 'rider', seed, weapon: seed % 4 === 3 ? 'spear' : seed % 4 === 2 ? 'mace' : 'sword' }),
  pull: (seed = 1) => against({ who: man('knight', seed), on: steed(-7, 0) }, man('hero', seed + 1, [0, 0.4 * (seed % 3)], -R), { from: 2, passes: 1 + (seed % 2), winner: 'foe', seed }),
  camels: (seed = 1) => duel({ who: man('warrior', seed), on: steed(-5, 0, false, 'camel') }, { who: man('pirate', seed + 1), on: steed(5, 0, true, 'camel') }, { from: 4, winner: 'a', blows: 3, seed }),
  // Every weapon in every gait: points beside, before and behind, high and low.
  gaits: (seed = 1) => {
    const b = new Book();
    const h = steed(0, 0, false, seed === 9 ? 'camel' : 'horse');
    const gait = (['standTo', 'walkTo', 'trotTo', 'canterTo', 'gallopTo'] as const)[seed % 5];
    if (gait !== 'standTo') h[gait]([gait === 'walkTo' ? 12 : 60, 0], 0);
    const weapon = ['sword', 'mace', 'sword and shield', 'spear', 'talwar'][(seed * 3) % 5];
    const r = new Rider(man('warrior', seed), h, { name: 'a', weapon });
    b.riders.push(r);
    const spear = weapon === 'spear';
    const points: [number, number, number, 'down' | 'up' | 'back' | 'thrust'][] = spear ? [[1.3, 1.3, 0.7, 'thrust'], [1.45, 1.7, 0.2, 'thrust'], [1.2, 1.1, 0.9, 'thrust']] : [[0.35, 1.35, 0.85, 'down'], [0.2, 0.95, 0.85, 'down'], [0.45, 1.75, -0.85, 'down'], [-0.75, 1.6, 0.6, 'back'], [0.1, 1.0, 0.85, 'up']];
    points.forEach(([x, y, z, way], i) => { const f = beatNear(h, 36 + i * 32, 4); const p = h.rootAt(f); const at: [number, number, number] = [p[0] + x, y + (seed === 9 ? 0.35 : 0), p[2] + z]; blow(r, f, at, { way }); b.hit({ frame: f, at, dir: [1, 0, 0], power: 0.6, kind: 'blade', by: 'a', on: 'a point' }); });
    return b.finish(36 + points.length * 32);
  },
  offFight: (seed = 1) => { const h = steed(-8, 0); h.canterTo([9, 0], 0); return jumpOffAndFight({ who: man('warrior', seed), on: h }, man('viking', seed + 1, [4.5, 1.2], -R), { at: 34, seconds: 6, winner: 'a', seed, side: 'R' }); },
};
