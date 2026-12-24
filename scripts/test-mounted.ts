// Fights on horseback, measured with numbers: node scripts/test-mounted.ts [scene] [seeds]
import assert from 'node:assert/strict';
import { charge } from '../src/engine/fight/mounted/charge.ts';
import { man, SCENES, steed } from './mounted-scenes.ts';
import { measureMounted, type MountedMeasured } from '../src/engine/fight/mounted/check.ts';
import { offBeat } from '../src/engine/fight/mounted/blows.ts';
import type { MountedFight } from '../src/engine/fight/mounted/result.ts';
import { add, mul, type Vec3 } from '../src/engine/math.ts';

/** Metres that nobody can see. */
const MOST: Record<keyof MountedMeasured, number> = { seat: 0.012, reins: 0.03, hit: 0.03, inHorse: 0.04, inBody: 0.06, person: 0.07, horses: 0.03, slide: 0.03, hoof: 0.02, jump: 0.08 };
const [only, many = '10'] = process.argv.slice(2);
let bad = 0;
const check = (name: string, go: () => void) => { try { go(); console.log(`ok    ${name}`); } catch (e) { bad++; console.log(`FAIL  ${name}\n      ${(e as Error).message.split('\n').slice(0, 6).join('\n      ')}`); } };
const faults = (m: MountedMeasured) => Object.entries(m).filter(([k, v]) => v.worst > MOST[k as keyof MountedMeasured]).map(([k, v]) => `${k} ${v.worst.toFixed(3)} m at frame ${v.frame}, ${v.what}`);

const seeds: Record<string, number> = { joust: 1, joust2: 3, duel: 10, passes: 2, charge: 10, troop: 10, archers: 10, gaits: 10, foot: 6, pull: 4, off: 2, across: 3, pick: 2, head: 1, camels: 1, elephant: 1 };
for (const [name, n] of Object.entries(seeds)) {
  if (only && only !== 'broken' && !name.startsWith(only)) continue;
  if (only === 'broken') break;
  for (let k = 1; k <= Math.min(n, +many); k++) check(`${name}, seed ${k}`, () => {
    const s = SCENES[name](k);
    const wrong = faults(measureMounted(s, 0, s.end));
    assert.equal(wrong.length, 0, wrong.join('\n'));
    assert.deepEqual(s.actors.flatMap((a) => a.problems), []);
    assert.deepEqual(s.horses.flatMap((a) => a.problems), []);
    for (const h of s.hits) assert.ok(h.at.every(Number.isFinite) && h.power >= 0 && h.power <= 1 && h.frame <= s.end, `hit at frame ${h.frame}`);
  });
}
if (!only || only === 'broken') {
  check('the same frame gives the same picture, in any order', () => {
    const shot = (s: MountedFight, f: number) => JSON.stringify([s.actors.map((a) => { const p = a.pose(f); return [p.hips, p.armL.end, p.armR.end, p.footL.toe, p.headCenter]; }), s.arms.map((t) => t.at(f)), s.horses.map((h) => h.handsAt(f))]);
    for (const name of ['joust', 'duel', 'charge', 'archers']) {
      const [a, b] = [SCENES[name](3), SCENES[name](3)];
      const frames = [0, 17, 33, 48, 52, 53, 60, 77, 95, 110];
      const one = frames.map((f) => shot(a, f));
      assert.deepEqual([...frames].reverse().map((f) => shot(b, f)).reverse(), one, name);
      assert.deepEqual(a.script, b.script);
    }
  });
  check('blows of riders fall when the body of the animal comes down', () => {
    const off: number[] = [];
    for (const [name, k] of [['duel', 2], ['joust', 1], ['charge', 1], ['charge', 2], ['gaits', 3], ['gaits', 4]] as const) { const s = SCENES[name](k); for (const h of s.hits) { const r = s.riders.find((x) => x.name === h.by); if (r && !h.missed && ['clash', 'block', 'blade'].includes(h.kind)) off.push(offBeat(r.horse, h.frame)); } }
    const mean = off.reduce((a, b) => a + b, 0) / off.length;
    assert.ok(off.length > 10 && mean < 0.35, `${off.length} blows, ${mean.toFixed(2)} away from the beat; by chance it is 0.5`);
  });
  check('an empty option is the usual weapon, null is none', () => {
    const one = (weapon?: null) => charge([{ who: man('king'), on: steed(-9, 0), weapon }], [man('thief', 2, [0, 0], -Math.PI / 2)], { from: 2 }).riders[0].weapon?.weapon.name;
    assert.equal(one(undefined), 'sword');
    assert.equal(one(null), undefined);
  });
  // Every measure has to notice its own fault, or it says nothing.
  const broken = (name: string, key: keyof MountedMeasured, scene: string, spoil: (s: MountedFight) => void, from: number, to: number) => check(`the measure notices: ${name}`, () => {
    const whole = measureMounted(SCENES[scene](1), from, to)[key].worst;
    const s = SCENES[scene](1);
    spoil(s);
    const m = measureMounted(s, from, to)[key].worst;
    assert.ok(whole <= MOST[key] && m > MOST[key], `whole ${whole.toFixed(3)}, broken ${m.toFixed(3)}, allowed ${MOST[key]}`);
  });
  const shift = (v: Vec3, by: Vec3) => add(v, by);
  broken('a rider who floats over the saddle', 'seat', 'joust', (s) => { s.riders[0].actor.override(0, 1e6, (p) => { p.hips = shift(p.hips, [0, 0.05, 0]); }); }, 20, 40);
  broken('reins that hang beside the hand', 'reins', 'joust', (s) => { const h = s.horses[0]; const own = h.handsAt.bind(h); h.handsAt = (t) => { const q = own(t); return q && { L: shift(q.L, [0, 0.06, 0]), R: q.R }; }; }, 20, 30);
  broken('a lance that stops before the shield', 'hit', 'joust', (s) => { const h = s.hits.find((x) => !x.missed)!; h.at = shift(h.at, [0, 0.12, 0]); }, 50, 53);
  broken('a sword in the own horse', 'inHorse', 'duel', (s) => { const r = s.riders[0]; r.weapon!.turn(20, 21, (t) => ({ y: r.dir(t, [-0.6, -1, 0]), x: [0, 0, 1] })); }, 22, 30);
  broken('two horses in one place', 'horses', 'joust', (s) => { const [a, b] = s.horses; b.pose = a.pose.bind(a); }, 20, 22);
  broken('a rider who sits in another horse', 'person', 'joust', (s) => { const [a, b] = s.riders; const own = b.actor.pose.bind(b.actor); b.actor.pose = (t) => { const p = own(t); const q = a.horse.pose(t); return { ...p, hips: q.trunk[8].at, torsoTop: add(q.trunk[8].at, [0, 0.3, 0]) }; }; }, 20, 22);
  broken('hooves that slide', 'slide', 'joust', (s) => { const h = s.horses[0]; const own = h.pose.bind(h); h.pose = (t) => { const p = own(t); return { ...p, legs: p.legs.map((l) => ({ ...l, foot: { ...l.foot, at: shift(l.foot.at, [0.05 * t, 0, 0]) } })) }; }; }, 20, 34);
  broken('somebody who lies under a hoof', 'hoof', 'joust', (s) => { const f = s.foes[0]; const own = f.actor.pose.bind(f.actor); const e = s.horses[0].beats(75, 100)[0]; f.actor.pose = (t) => { const p = own(t); const d: Vec3 = [e.at[0] - p.hips[0], 0, e.at[2] - p.hips[2]]; return { ...p, hips: shift(p.hips, d), torsoTop: shift(p.torsoTop, d) }; }; }, 74, 100);
  broken('a body that jumps', 'jump', 'joust', (s) => { const a = s.riders[0].actor; const own = a.pose.bind(a); a.pose = (t) => { const p = own(t); return t > 30 ? { ...p, hips: shift(p.hips, mul([0, 0, 1], 0.7)) } : p; }; }, 25, 35);
}
console.log(bad ? `\n${bad} failed` : '\nAll fine.');
process.exit(bad ? 1 : 0);
