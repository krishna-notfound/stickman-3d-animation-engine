/** Who sits under a roof stays inside, with hat and all, calm and thrown about; who has room is left alone. node scripts/test-inside.ts */
import { Actor, type Pose } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import '../src/engine/presets/roles.ts';
import { heldIn, insideOf } from '../src/engine/inside.ts';
import { cabin, headIn, headOutline, roomOf, stoodAt, type Room } from '../src/engine/room.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
const HATS = { bare: {}, cowboy: { hat: { style: 'cowboy', color: '#7a5a3a' } }, turban: { hat: { style: 'turban', color: '#e8952e' } } };
const jolt = (p: Pose, t: number, far = 0.16) => { const [x, y] = [far * Math.sin(t * 0.7), far * Math.sin(t * 0.9 + 1)]; p.headCenter = [p.headCenter[0] + x, p.headCenter[1] + y, p.headCenter[2]]; p.torsoTop = [p.torsoTop[0] + x * 0.7, p.torsoTop[1] + y * 0.7, p.torsoTop[2]]; };
/** Somebody on a seat, thrown about, held in the room or not. */
const rider = (build: string, wear: object, room: Room | null, o: { late?: boolean; far?: number } = {}): Actor => {
  const a = new Actor({ look: character({ build, ...wear } as never), at: [0, 0], facing: Math.PI / 2, seed: 3 });
  a.sit(-20, { height: 0.42 });
  const kept = room && !o.late ? insideOf(a, room) : null;
  const later = room && o.late ? heldIn(a, () => room) : null;
  a.override(0, Infinity, (p, t) => { const k = kept ?? later?.(); if (k?.asks(p)) return; k?.bend(p); const was = k ? stoodAt(p) : null; jolt(p, t, o.far); if (was) k!.hold(p, was, t); });
  return a;
};
const deepest = (a: Actor, room: Room) => { let deep = -9; for (let f = 0; f < 90; f += 3) { const p = a.pose(f); deep = Math.max(deep, headIn(room, headOutline(a.look, p.build), p.headCenter, p).deep); } return deep; };
/** How high a head stands over its middle, with what is on it. The outline is 48 ways round by 24 up. */
const above = (a: Actor, p: Pose): number => headOutline(a.look, p.build).r.reduce((m, r, i) => Math.max(m, r * Math.sin(((Math.floor(i / 48) + 0.5) / 24 - 0.5) * Math.PI)), 0);
/** A cabin whose roof lies `free` above the head of this one as it sits. */
const over = (build: string, wear: object, free: number): Room => { const a = rider(build, wear, null, { far: 0 }); const p = a.pose(0); return cabin([p.headCenter[0] - 0.9, 0, -0.8], [p.headCenter[0] + 0.9, p.headCenter[1] + above(a, p) + free, 0.8]); };

for (const [hat, wear] of Object.entries(HATS)) {
  let [held, loose] = [-9, -9];
  for (const build of ['normal', 'tall', 'kid', 'boss']) { const room = over(build, wear, 0.03); held = Math.max(held, deepest(rider(build, wear, room), room)); loose = Math.max(loose, deepest(rider(build, wear, null), room)); }
  check(`${hat}: thrown about under a low roof, the head stays inside`, held < 0, `${cm(-held)} left`);
  check(`${hat}: broken on purpose: without it the head goes through`, loose > 0.03, `${cm(loose)} through the roof`);
}
{ const room = over('tall', HATS.cowboy, -0.05); const a = rider('tall', HATS.cowboy, room, { far: 0 }); const free = rider('tall', HATS.cowboy, null, { far: 0 });
  check('too tall by a hand: bends, and fits', deepest(a, room) < 0 && a.pose(0).headCenter[1] < free.pose(0).headCenter[1] - 0.03 && !a.problems.length, `${cm(free.pose(0).headCenter[1] - a.pose(0).headCenter[1])} lower`); }
{ const room = over('tall', HATS.cowboy, -0.4); const a = rider('tall', HATS.cowboy, room); a.pose(0); check('who does not fit at all is told so', a.problems.length > 0, a.problems[0]?.slice(0, 120)); }
{ const room = cabin([-3, 0, -3], [3, 4, 3]); const [a, b] = [rider('normal', {}, room, { far: 0 }), rider('normal', {}, null, { far: 0 })]; let off = 0; for (let f = 0; f < 60; f += 4) off = Math.max(off, Math.hypot(...a.pose(f).headCenter.map((v, i) => v - b.pose(f).headCenter[i]))); check('with room enough nothing changes', off < 1e-3, cm(off)); }
{ const room = over('normal', HATS.turban, 0.03); const at = (f: number) => (a: Actor) => JSON.stringify(a.pose(f).headCenter); const [a, b, c] = [rider('normal', HATS.turban, room), rider('normal', HATS.turban, room), rider('normal', HATS.turban, room, { late: true })]; const list = [40, 3, 77, 12, 41, 0]; const one = list.map((f) => at(f)(a)); const two = [...list].reverse().map((f) => at(f)(b)).reverse(); check('a frame depends only on its number, and a room that is known later holds the same', one.every((v, i) => v === two[i] && v === at(list[i])(c))); }
{ const plate = roomOf([{ name: 'a plate', pos: [-1, 1, -1, 1, 1, -1, 1, 1, 1, -1, 1, 1], index: [0, 1, 2, 0, 2, 3] }], { x: [-0.5, 0.5], y: [0, 2], z: [-0.5, 0.5] }); const lies = Array.from({ length: plate.count }, (_, i) => Math.abs(plate.at[i * 3 + 1] - 1) < 1e-6 && Math.abs(plate.at[i * 3]) <= 0.5001).every(Boolean); check('triangles of a model become points, only those in the box', lies && plate.count > 1000 && plate.names[0] === 'a plate', plate.count); }
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
