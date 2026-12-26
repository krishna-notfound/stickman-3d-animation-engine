/** The Asian arts: is each one known by its outline, does every blow touch, does nobody go through anybody, and do the checks find what is broken? Run: node scripts/test-f-asia.ts */
import assert from 'node:assert/strict';
import '../src/engine/fight/all.ts';
import { actor, FACE, type Actor, type Pose } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import { measure, type Measured } from '../src/engine/fight/check.ts';
import { allMoves, findAct, type Move } from '../src/engine/fight/moves.ts';
import { fight, type Fight, type FightOptions } from '../src/engine/fight/script.ts';
import { artOf, artProblems, movesOfArt } from '../src/engine/fight/skill/arts.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';

let bad = 0;
const test = (name: string, fn: () => string | void) => { const t = performance.now(); try { const say = fn(); console.log(`PASS  ${name}${say ? `: ${say}` : ''} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`FAIL  ${name}: ${String((e as Error).message).slice(0, 900)}`); } };
const cm = (v: number) => (v * 100).toFixed(1);
const ARTS = ['karate', 'taekwondo', 'tiger', 'crane', 'monkey', 'drunken', 'wing chun', 'judo'];
const MINE = allMoves().filter((m) => m.styles.some((s) => ARTS.includes(s)));
type Make = { build?: string; gap?: number; ground?: (x: number, z: number) => number; back?: boolean };
const pair = (o: Make & { other?: string } = {}): [Actor, Actor] => [0, 1].map((i) => actor({ at: [(i ? 1 : -1) * (o.gap ?? 1.7) / 2, 0], facing: i ? FACE.left : FACE.right, seed: 1 + i, ground: o.ground, look: character({ build: ((i ? o.other : o.build) ?? 'normal') as 'kid', outfit: { style: 'plain', color: '#7f9bc4' } }) })) as [Actor, Actor];
/** One blow with one answer, by the left one or, `back`, by the right one. */
const bout = (m: Move | string, ans: string, o: Make & { other?: string } = {}, more: Partial<FightOptions> = {}): { f: Fight; hit: number; c: Measured } => {
  const [a, b] = pair(o); const name = typeof m === 'string' ? m : m.name; const st = typeof m === 'string' ? 'karate' : m.styles[0];
  const [x, y] = o.back ? ['b', 'a'] : ['a', 'b'];
  const f = fight(a, b, { from: 0, stances: o.back ? ['street', st] : [st, 'street'], beats: [`${x} ${name} > ${y} ${ans}`, `${x} waits`], ...more });
  return { f, hit: f.beats[0].hit!, c: measure(f.a, f.b, f.hits, 8, f.end) };
};
const answers = (m: Move) => [...new Set([...m.answers.hit, ...m.answers.avoid])];
/** What is over the limit, in words. Who holds somebody may be nearer to him. */
const over = (c: Measured, m: Move, k = 1): string => {
  const l: [string, number, number][] = [['reach', c.reach.worst, 0.02], ['through', c.through.worst, m.holds ? 0.2 : 0.075], ['crowd', c.crowd.worst, m.holds ? 0.18 : 0.08], ['slide', c.slide.worst, 0.005], ['jump', c.jump.worst, 0.8], ['sunk', c.sunk.worst, 0.01]];
  if (c.miss.least < 9) l.push(['miss', -c.miss.least, 0]);
  return l.filter(([n, v, most]) => v > most * (n === 'miss' ? 1 : k)).map(([n, v]) => `${n} ${cm(v)}`).join(', ');
};

// ---------------------------------------------------------------- how they stand
const stands = (s: string, seed = 1): [Actor, Fight] => { const [a, b] = pair(); void seed; const f = fight(a, b, { from: 0, stances: [s, 'street'], beats: Array(6).fill('a waits') }); return [a, f]; };
/** The outline from the side: where head, hands, elbows, knees and feet are, seen from the middle between the feet. */
const outline = (p: Pose): Vec3[] => { const x = p.root[0]; return [p.headCenter, p.torsoTop, p.hips, p.legL.mid, p.legR.mid, p.legL.end, p.legR.end, p.armL.end, p.armR.end, p.armL.mid, p.armR.mid].map((v) => [v[0] - x, v[1], 0]); };
const apart = (p: Vec3[], q: Vec3[]) => { const d = p.map((v, i) => dist(v, q[i])); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); };
test('eight outlines, each one its own, also beside the old stances', () => {
  const all = [...ARTS, 'street', 'boxer', 'martial'].map((s) => ({ s, o: [24, 36, 48].map((t) => outline(stands(s)[0].pose(t))) }));
  let least = 9; let who = '';
  for (const p of all) for (const q of all) if (p.s < q.s && (ARTS.includes(p.s) || ARTS.includes(q.s))) { const d = Math.min(...p.o.flatMap((x) => q.o.map((y) => apart(x, y)))); if (d < least) [least, who] = [d, `${p.s} and ${q.s}`]; }
  assert.ok(least > 0.055, `${who} are only ${cm(least)} cm apart`);
  assert.equal(apart(all[0].o[0], all[0].o[0]), 0);
  // Broken on purpose: a tiger that stands like a karateka is found.
  assert.ok(apart(all[0].o[0], outline(stands('karate')[0].pose(30))) < 0.055, 'the same art twice counts as two');
  return `nearest: ${who}, ${cm(least)} cm`;
});
const moved = (a: Actor, from: number, to: number) => { let m = 0; for (let t = from; t < to; t++) m = Math.max(m, dist(a.pose(t).headCenter, a.pose(from).headCenter)); return m; };
test('karate and Wing Chun do not move, drunken style never stops', () => {
  const [k, w, d] = ['karate', 'wing chun', 'drunken'].map((s) => moved(stands(s)[0], 26, 90));
  assert.ok(k < 0.012 && w < 0.012, `karate ${cm(k)}, Wing Chun ${cm(w)}`); assert.ok(d > 0.12, `drunken ${cm(d)}`);
  return `heads move ${cm(k)}, ${cm(w)} and ${cm(d)} cm`;
});
test('taekwondo hops, comes down on the same spots, and no foot slides', () => {
  const [a, f] = stands('taekwondo'); let high = 0; let slide = 0; let down = 0;
  for (let t = 26; t < 90; t++) { const [p, q] = [a.pose(t), a.pose(t - 1)]; high = Math.max(high, p.footL.toe[1]); if (p.footL.planted) down++; for (const k of ['footL', 'footR'] as const) if (p[k].planted && q[k].planted) slide = Math.max(slide, dist(p[k].toe, q[k].toe)); }
  void f; assert.ok(high > 0.045 && down > 15 && slide < 0.001, `${cm(high)} high, ${down} frames down, slides ${cm(slide)}`);
  return `${cm(high - 0.022)} cm high`;
});
test('the crane stands on one leg, and both feet are on the ground when it strikes', () => {
  const [a] = stands('crane'); const p = a.pose(40); const up = Math.max(p.footL.toe[1], p.footR.toe[1]); assert.ok(up > 0.2 && Math.min(p.footL.toe[1], p.footR.toe[1]) < 0.03, `foot ${cm(up)}`);
  const r = bout(MINE.find((m) => m.name === 'wing strike')!, 'snap'); const q = r.f.a.actor.pose(r.hit); assert.ok(Math.max(q.footL.toe[1], q.footR.toe[1]) < 0.06); return `foot ${cm(up)} cm high`;
});

// ---------------------------------------------------------------- the arts as data
test('the arts name only what exists, and every new move belongs to one', () => {
  const bads = ARTS.flatMap((s) => artProblems(artOf(s))); assert.deepEqual(bads, []);
  const named = new Set(ARTS.flatMap((s) => movesOfArt(artOf(s)).map((q) => q.move.name))); const lost = MINE.filter((m) => !named.has(m.name) && m.often !== 0).map((m) => m.name); assert.deepEqual(lost, []);
  for (const s of ARTS) for (const w of Object.values(artOf(s).acts ?? {}).flat()) assert.ok(findAct(w!), `${s}: ${w}`);
  assert.ok(artProblems({ ...artOf('karate'), moves: { 'revers punch': 1 } }).length > 0, 'a wrong word is not found');
  return `${MINE.length} moves`;
});
test('"b knees" is what happens to him, not the blow with the knee', () => {
  const { f } = bout('knife hand', 'knees'); assert.equal(f.beats[0].answer, 'knees'); assert.ok(!f.beats.some((q) => q.move === 'knee'));
  const [a, b] = pair(); assert.ok(fight(a, b, { from: 0, beats: ['a jab > b snap', 'b knee > a fold'] }).beats.some((q) => q.move === 'knee'), 'the blow is lost');
});

// ---------------------------------------------------------------- every blow
test('every move with every answer named for it: contact, nobody inside anybody, feet, speed, misses', () => {
  const list: string[] = []; let n = 0; let [reach, thr] = [0, 0];
  for (const m of MINE) for (const s of answers(m)) { const { c } = bout(m, s); n++; reach = Math.max(reach, c.reach.worst); thr = Math.max(thr, c.through.worst); const o = over(c, m); if (o) list.push(`${m.name} > ${s}: ${o}`); }
  assert.deepEqual(list, []); return `${n} pairs, contact within ${cm(reach)} cm`;
});
test('the measure finds a fist beside the spot, a sliding foot and two in one place', () => {
  const m = MINE.find((q) => q.name === 'reverse punch')!; const { f, hit } = bout(m, 'fold');
  const wrong = f.hits.map((h) => (h.frame === hit ? { ...h, at: [h.at[0], h.at[1] + 0.06, h.at[2]] as Vec3 } : h)); assert.match(over(measure(f.a, f.b, wrong, 8, f.end), m), /reach/);
  const [a, b] = pair(); const g = fight(a, b, { from: 0, stances: ['karate', 'karate'], beats: ['a waits', 'a waits', 'a waits'] }); g.a.go(20, 26, [0.6, 0]); assert.match(over(measure(g.a, g.b, [], 8, 30), m), /crowd/);
  const p = f.a.actor.pose.bind(f.a.actor); const slid = { ...f.a, actor: { hidden: () => false, pose: (t: number) => { const q = p(t); return { ...q, footL: { ...q.footL, planted: true, toe: [q.footL.toe[0] + t * 0.01, q.footL.toe[1], q.footL.toe[2]] }, footR: q.footR }; } } } as unknown as typeof f.a; assert.match(over(measure(slid, f.b, [], 8, 20), m), /slide/);
});
/** How deep hands, feet and head are in the ground under them: on a slope the ground under a head is not that under the feet. */
const under = (f: Fight, g: (x: number, z: number) => number) => { let deep = 0; for (let t = 8; t < f.end; t += 2) for (const a of [f.a, f.b]) { const p = a.actor.pose(t); for (const v of [p.armL.end, p.armR.end, p.legL.end, p.legR.end, p.footL.toe, p.footR.toe]) deep = Math.max(deep, g(v[0], v[2]) - v[1]); } return deep; };
test('to the left as to the right, on a slope, from near and from far', () => {
  const list: string[] = []; const slope = (x: number, z: number) => 0.1 * x + 0.03 * z;
  const WAYS: [string, Make][] = [['from the right', { back: true }], ['on a slope', { ground: slope }], ['from 0.8 m', { gap: 0.8 }], ['from 2.6 m', { gap: 2.6 }]];
  for (const m of MINE) for (const [w, o] of WAYS) { const { c, f } = bout(m, m.answers.hit[m.answers.hit.length - 1], o); const e = over(w === 'on a slope' ? { ...c, sunk: { worst: under(f, slope), frame: 0 } } : c, m, w === 'on a slope' ? 1.5 : 1.25); if (e) list.push(`${m.name} ${w}: ${e}`); }
  assert.deepEqual(list, []);
});
test('six bodies against each other', () => {
  // A child against giants is allowed more: what cannot be reached is not reached.
  const B = ['normal', 'tall', 'round', 'thin', 'boss', 'kid']; const list: string[] = []; let n = 0;
  for (const m of MINE) for (const x of B) for (const y of B) { const kid = x === 'kid' || y === 'kid'; const { c } = bout(m, m.answers.hit[m.answers.hit.length - 1], { build: x, other: y }); n++; const e = over(c, m, kid ? 99 : 2); if (e) list.push(`${m.name} (${x}, ${y}): ${e}`); if (kid && c.reach.worst > 0.22) list.push(`${m.name} (${x}, ${y}): reach ${cm(c.reach.worst)}`); }
  assert.deepEqual(list, []); return `${n} pairs`;
});
test('at every level the blow is on its spot on its frame', () => {
  const list: string[] = [];
  for (const m of MINE) for (const level of ['beginner', 'basic', 'expert', 'master', 'legend', 'godlike']) { const { c } = bout(m, m.answers.hit[0], {}, { fighters: [{ level }, { level: 'trained' }] } as Partial<FightOptions>); if (c.reach.worst > 0.025 || c.slide.worst > 0.012) list.push(`${m.name}, ${level}: reach ${cm(c.reach.worst)}, slide ${cm(c.slide.worst)}`); }
  assert.deepEqual(list, []);
});
test('hip and standing foot really turn with the turning kicks', () => {
  const turn = (name: string, wait: number) => { const m = MINE.find((q) => q.name === name) ?? allMoves().find((q) => q.name === name)!; const { f, hit } = bout(m, m.answers.hit[0]); const dir = (t: number) => { const q = f.a.footAt('front', t).d; return Math.atan2(q[0], q[2]); }; const d = dir(hit) - dir(hit - wait); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
  const [d, b] = [turn('double kick', 18), turn('back kick', 15)]; assert.ok(d > 0.7 && b > 0.9, `double kick ${d.toFixed(2)}, back kick ${b.toFixed(2)}`); assert.ok(turn('reverse punch', 9) < 0.5, 'a punch counts as a turning kick');
  return `double kick ${Math.round(d * 57)}, back kick ${Math.round(b * 57)} degrees`;
});
test('after the reverse punch nothing moves for ten frames', () => { const { f, hit } = bout(MINE.find((m) => m.name === 'reverse punch')!, 'fly'); const m = Math.max(...[3, 5, 7, 9, 10].map((k) => dist(f.a.actor.pose(hit + k).armR.end, f.a.actor.pose(hit + 3).armR.end))); assert.ok(m < 0.02, `${cm(m)} cm`); return `${cm(m)} cm`; });
test('the thrown one lands on his back behind the one who threw him, and lies outside of him', () => {
  const { f } = bout(MINE.find((m) => m.name === 'circle throw')!, 'down'); const end = f.end; const [p, q] = [f.a.actor.pose(end), f.b.actor.pose(end)];
  assert.ok(q.hips[0] < p.hips[0] - 0.5 || q.hips[0] < -1, `he lies at ${q.hips[0].toFixed(2)}`); assert.ok(q.hips[1] < 0.25); assert.ok(p.hips[1] > 0.45, 'the thrower does not stand');
});

// ---------------------------------------------------------------- whole fights
test('every art against every other one, at mixed levels, with clean contact', () => {
  const list: string[] = []; let n = 0; let blows = 0; const L = ['basic', 'trained', 'expert', 'master'];
  for (const [i, x] of ARTS.entries()) for (const [j, y] of [...ARTS, 'boxing', 'street'].entries()) { if (j <= i) continue; const [a, b] = pair({ gap: 2 }); const f = fight(a, b, { from: 0, seconds: 9, seed: i * 10 + j, winner: (i + j) % 2 ? 'a' : 'b', fighters: [`${x} ${L[(i + j) % 4]}`, `${y} ${L[(i * 2 + j) % 4]}`] } as unknown as FightOptions); n++; const c = measure(f.a, f.b, f.hits, 8, f.end);
    // My own blows exactly; the old ones come to a crouching monkey as well as they can.
    const mine = f.beats.filter((q) => MINE.some((m) => m.name === q.move)).map((q) => q.hit); const own = measure(f.a, f.b, f.hits.filter((h) => mine.includes(h.frame)), 8, 9); blows += mine.length; if (own.reach.worst > 0.03) list.push(`${x} v ${y}: ${f.beats.find((q) => q.hit === own.reach.frame)?.text}: reach ${cm(own.reach.worst)}`);
    if (c.reach.worst > 0.12 || c.slide.worst > 0.02) list.push(`${x} v ${y}: ${f.beats.find((q) => q.hit === c.reach.frame)?.text}: reach ${cm(c.reach.worst)} slide ${cm(c.slide.worst)}`); if (!f.beats.some((q) => q.move)) list.push(`${x} v ${y}: nothing happens`); }
  assert.deepEqual(list, []); assert.ok(blows > n, `only ${blows} blows of these arts in ${n} fights`); return `${n} fights, ${blows} blows of these arts`;
});
test('the same frame is the same picture, in any order', () => {
  const make = () => { const [a, b] = pair(); fight(a, b, { from: 0, stances: ['monkey', 'drunken'], beats: ['a monkey ride', 'b cup strike > a hops off', 'b falls on him'] }); return [a, b]; };
  const [p, q] = [make(), make()]; const at = [5, 210, 60, 140, 33, 98, 61, 177]; const say = (l: Actor[], t: number) => JSON.stringify(l.map((a) => { const v = a.pose(t); return [v.headCenter, v.armL, v.armR, v.legL, v.legR, v.headYaw]; }));
  const one = at.map((t) => say(p, t)); const two = [...at].reverse().map((t) => say(q, t)).reverse(); assert.deepEqual(one, two);
});
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
