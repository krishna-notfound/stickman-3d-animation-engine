/**
 * The arts of the street and the ring: does every blow arrive, does nobody go through anybody, do feet stand, for six bodies, both sides, all
 * levels, near and far; do the old fights stay the same. `node scripts/test-f-street.ts` in seconds, with `--all` every pair of bodies with every move.
 */
import assert from 'node:assert/strict';
import '../src/engine/fight/all.ts';
import { actor, FACE, type Actor } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import { add, dist, type Vec3 } from '../src/engine/math.ts';
import { measure, type Measured } from '../src/engine/fight/check.ts';
import { answerOf, defineMove, findAct, findAnswer, findMove, moveOf, type Move } from '../src/engine/fight/moves.ts';
import { answerFor, fight, type Fight, type FightOptions } from '../src/engine/fight/script.ts';
import { artOf, artProblems, movesOfArt } from '../src/engine/fight/skill/arts.ts';
import { kick, punch } from '../src/engine/fight/strikes.ts';
import { facing } from '../src/engine/fight/steps.ts';
import { bodies, bout } from './fight/measures.ts';
import { oldFights } from './street-print.ts';

const all = process.argv.includes('--all'); let n = 0; let bad = 0;
const test = (name: string, fn: () => void) => { const t = Date.now(); try { fn(); n++; console.log(`ok   ${name} (${Date.now() - t} ms)`); } catch (e) { bad++; console.log(`FAIL ${name}: ${(e as Error).message.slice(0, 1500)}`); } };
const ARTS = ['boxing', 'muay thai', 'krav maga', 'street', 'wrestling'];
const MINE = ['snap jab', 'straight right', 'lead hook', 'liver hook', 'short uppercut', 'overhand right', 'flurry', 'low kick', 'body kick', 'teep', 'spinning elbow', 'long knee', 'flying knee', 'clinch knees', 'palm heel', 'burst', 'wild swing', 'windmill', 'sand in the eyes', 'boot behind', 'double hammer', 'shin kick', 'double leg', 'single leg', 'round the back', 'back suplex', 'sleeper hold'];
const HOME: Record<string, string> = {}; for (const a of [...ARTS].reverse()) for (const { move } of movesOfArt(artOf(a))) HOME[move.name] = artOf(a).stance;
const BODIES = ['normal', 'tall', 'round', 'kid', 'thin', 'boss'];
const look = (b: string) => (b === 'normal' ? {} : { look: character({ build: b as never }) });
const pair = (p = 'normal', q = 'normal', gap = 1.4, more: object = {}): [Actor, Actor] => [actor({ at: [-gap / 2, 0], facing: FACE.right, seed: 1, ...look(p), ...more }), actor({ at: [gap / 2, 0], facing: FACE.left, seed: 2, ...look(q), ...more })];
const run = (move: string, answer: string, o: { a?: string; b?: string; gap?: number; more?: object; opts?: Partial<FightOptions> } = {}): { f: Fight; m: Measured; hit: number } => {
  const [a, b] = pair(o.a, o.b, o.gap, o.more); const st = HOME[move] ?? 'street';
  const f = fight(a, b, { from: 0, stances: [st, 'street'], beats: [`a ${move} > b ${answer}`, 'a waits'], ...o.opts } as FightOptions); const hit = f.beats[0].hit!; const def = moveOf(move); const held = def.holds || answerOf(answer).holdsBoth || ['catches the leg', 'sprawl', 'holds him off'].includes(answer);
  return { f, hit, m: measure(f.a, f.b, f.hits, 8, f.end + 6, held ? (t) => t >= hit - 6 && t < hit + 90 : undefined) };
};
/** What the eye would not forgive, in words. `loose` is for bodies that are not made for each other: a child and a giant. */
const faults = (r: { m: Measured }, move: Move, loose = 1, quick = 0.8): string[] => {
  const cm = (v: number) => (v * 100).toFixed(1); const m = r.m; const out: string[] = [];
  if (m.reach.worst > 0.03 * loose && move.name !== 'sand in the eyes') out.push(`does not arrive by ${cm(m.reach.worst)} cm`);
  if (m.through.worst > 0.055 * loose) out.push(`${m.through.what} goes ${cm(m.through.worst)} cm into the other one`);
  if (m.crowd.worst > 0.045 * loose) out.push(`bodies are ${cm(m.crowd.worst)} cm in each other`);
  if (m.slide.worst > 0.005) out.push(`a foot slides ${cm(m.slide.worst)} cm a frame`);
  if (m.jump.worst > quick) out.push(`${m.jump.what} jumps ${cm(m.jump.worst)} cm in a frame`);
  if (m.sunk.worst > 0.012) out.push(`${cm(m.sunk.worst)} cm under the ground`);
  if (m.miss.least < 0.0) out.push(`a miss touches by ${cm(-m.miss.least)} cm`);
  return out;
};
const none = (list: string[]) => assert.equal(list.length, 0, `${list.length} faults:\n  ${list.slice(0, 14).join('\n  ')}`);

test('the old fights are the same, joint by joint', () => {
  assert.deepEqual(oldFights(), { 'street 1': '77b4161a21', 'street 2': '183e5464cb', 'boxing 1': '9438e523f1', 'boxing 2': '672567fab5', 'martial 1': '7b7b307cbf', 'martial 2': '0bf4260adb', 'hero 1': '53111c2d19', 'hero 2': '4f004e089f', 'mass 1': '04fadff02d', 'mass 2': 'dd83f9042b', 'sword 1': 'd522eaf71b', 'sword 2': '6577386304', beats: '0040368a60', mob: '3b69c8b25c' });
});
test('no new move is in a pool of the old styles, and every art knows its words', () => {
  for (const m of MINE) for (const s of ['street', 'boxing', 'martial', 'hero', 'mass', 'sword']) assert.ok(!moveOf(m).styles.includes(s), `${m} is in ${s}`);
  for (const a of ARTS) assert.deepEqual(artProblems(artOf(a)), []);
  for (const a of ['overruns', 'looks for him', 'bobs', 'dances', 'touches gloves', 'shows the chin', 'shadow boxes', 'marches', 'looks round', 'calms him down', 'rolls up his sleeves', 'pins him']) assert.equal(findAct(a)?.name, a);
  for (const m of MINE) assert.equal(findMove(m)?.name, m);
  for (const a of ['slip', 'weave', 'shoulder roll', 'late knees', 'buckles', 'shin check', 'catches the leg', 'block and hit', 'holds him off', 'blinded', 'covers his eyes', 'sent running', 'hops in pain', 'sprawl', 'face down']) assert.equal(findAnswer(a)?.name, a);
  for (const a of ['cross block', 'crosses the arms', 'blocks with both arms']) assert.equal(findAnswer(a)?.name, 'block');
});
test('every move with every answer that suits it', () => { const list: string[] = []; for (const name of MINE) { const m = moveOf(name); for (const x of new Set([...m.answers.hit, ...m.answers.avoid])) list.push(...faults(run(name, x), m).map((w) => `${name} > ${x}: ${w}`)); } none(list); });
test('the new answers against the blows of other arts', () => {
  const list: string[] = []; const go = (answer: string, moves: string[]) => { for (const m of moves) list.push(...faults(run(m, answer), moveOf(m)).map((w) => `${m} > ${answer}: ${w}`)); };
  go('slip', ['jab', 'cross', 'snap jab', 'straight right', 'palm heel']); go('weave', ['hook', 'swing', 'slap', 'lead hook', 'wild swing', 'overhand right']); go('shoulder roll', ['jab', 'cross', 'straight right']);
  go('shin check', ['low kick', 'body kick', 'front kick', 'side kick']); go('block', ['cross', 'swing', 'uppercut', 'front kick', 'long knee']); go('catches the leg', ['front kick', 'side kick', 'body kick', 'teep']);
  go('block and hit', ['jab', 'cross', 'hook', 'swing', 'slap', 'body blow', 'straight right', 'lead hook', 'wild swing', 'palm heel']); go('sprawl', ['tackle', 'double leg', 'single leg']);
  none(list);
});
test(`six bodies${all ? ', every pair with every move' : ', a part of the pairs'}`, () => {
  const list: string[] = []; let i = 0;
  for (const name of MINE) for (const p of BODIES) for (const q of BODIES) { i++; if (!all && i % 7) continue; const m = moveOf(name); const x = answerFor(m, m.power); list.push(...faults(run(name, x, { a: p, b: q }), m, p === q ? 1.4 : 2.4).map((w) => `${p} ${name} ${q} ${x}: ${w}`)); }
  none(list);
});
test('against somebody who stands bent, high, open or square', () => { const list: string[] = []; for (const name of MINE) for (const st of ['pugilist', 'nak muay', 'ready hands', 'wrestler', 'brawler']) { const m = moveOf(name); list.push(...faults(run(name, answerFor(m, m.power), { opts: { stances: [HOME[name], st] } }), m, 1.5).map((w) => `${name}, ${st}: ${w}`)); } none(list); });
test('while they hold each other the heads have room, for ten pairs of bodies', () => {
  const list: string[] = []; const HOLDS: [string, string][] = [['clinch knees', 'nak muay'], ['double leg', 'wrestler'], ['double leg > b sprawl', 'wrestler'], ['single leg', 'wrestler'], ['round the back', 'wrestler'], ['back suplex', 'wrestler'], ['sleeper hold', 'wrestler'], ['body kick > b catches the leg', 'nak muay']];
  for (const [m, st] of HOLDS) for (const [p, q] of [['normal', 'normal'], ['tall', 'normal'], ['normal', 'tall'], ['round', 'normal'], ['normal', 'round'], ['kid', 'normal'], ['normal', 'kid'], ['kid', 'tall'], ['boss', 'thin'], ['thin', 'boss']]) {
    const [a, b] = pair(p, q); const f = fight(a, b, { from: 0, stances: [st, 'street'], beats: [`a ${m}`, 'a waits'] }); const h = f.beats[0].hit!; let worst = 0; let at = 0;
    for (let t = h - 6; t < f.end; t++) { const d = a.build.head + b.build.head - dist(f.a.headAt(t), f.b.headAt(t)); if (d > worst) { worst = d; at = t - h; } } if (worst > 0.07) list.push(`${p} ${m}, ${q}: heads ${(worst * 100).toFixed(1)} cm in each other, ${at} frames after the grip`);
  }
  none(list);
});
test('hands stay on what they hold', () => {
  const list: string[] = []; const off = (h: Vec3[], f: (p: Vec3) => number) => Math.max(...h.map(f)); const hands = (a: Actor, t: number) => { const p = a.pose(t); return [p.armL.end, p.armR.end]; };
  const skin = (b: Actor, t: number, p: Vec3) => { const q = b.pose(t); const head = Math.abs(dist(p, q.headCenter) - b.build.head); const trunk = Math.abs(Math.min(...[0, 0.25, 0.5, 0.75, 1].map((u) => dist(p, [0, 1, 2].map((i) => q.hips[i] + (q.torsoTop[i] - q.hips[i]) * u) as Vec3))) - b.build.waist * 0.8); return Math.min(head, trunk); };
  for (const [p, q] of [['normal', 'normal'], ['tall', 'normal'], ['normal', 'tall'], ['round', 'thin']]) {
    const go = (m: string, st: string, from: number, to: number, how: (f: Fight, t: number) => number, most: number) => { const [a, b] = pair(p, q); const f = fight(a, b, { from: 0, stances: [st, st], beats: [`a ${m}`, 'a waits'] }); const h = f.beats[0].hit!; let worst = 0; let at = 0; for (let t = h + from; t <= h + to; t++) { const d = how(f, t); if (d > worst) { worst = d; at = t - h; } } if (worst > most) list.push(`${p} ${m} ${q}: a hand is ${(worst * 100).toFixed(1)} cm off, ${at} frames after the grip`); };
    const ankle = (x: Actor, t: number, lead: 'L' | 'R') => { const v = x.pose(t); return lead === 'L' ? v.footL.ankle : v.footR.ankle; };
    go('single leg', 'wrestler', 2, 22, (f, t) => off(hands(f.a.actor, t), (h) => dist(h, ankle(f.b.actor, t, f.b.lead))), 0.09);
    go('teep > b catches the leg', 'nak muay', 2, 18, (f, t) => off(hands(f.b.actor, t), (h) => dist(h, ankle(f.a.actor, t, f.a.lead))), 0.09);
    go('clinch knees', 'nak muay', 7, 40, (f, t) => off(hands(f.a.actor, t), (h) => skin(f.b.actor, t, h)), 0.1);
    go('round the back', 'wrestler', 16, 28, (f, t) => off(hands(f.a.actor, t), (h) => skin(f.b.actor, t, h)), 0.1);
    go('sleeper hold', 'wrestler', 18, 46, (f, t) => off([f.a.actor.pose(t)[f.a.lead === 'L' ? 'armR' : 'armL'].end], (h) => skin(f.b.actor, t, h)), 0.1);
  }
  none(list);
});
test('the other side: seen from behind they stand with the right side in front, and it is the same', () => { const list: string[] = []; for (const name of MINE) { const m = moveOf(name); list.push(...faults(run(name, answerFor(m, m.power), { opts: { view: [0, 0, -1] } }), m).map((w) => `${name}: ${w}`)); } none(list); });
test('half the distance and one and a half', () => { const list: string[] = []; for (const name of MINE) for (const gap of [0.75, 2.3]) { const m = moveOf(name); list.push(...faults(run(name, answerFor(m, m.power), { gap }), m).map((w) => `${name} from ${gap} m: ${w}`)); } none(list); });
test('on a slope of 8 degrees', () => { const list: string[] = []; for (const name of MINE) { const m = moveOf(name); const ground = (x: number) => x * 0.14; const r = run(name, answerFor(m, m.power), { more: { ground } }); list.push(...faults(r, m, 2.2).filter((w) => !w.includes('under the ground')).map((w) => `${name}: ${w}`)); let low = 0; for (let t = 8; t < r.f.end; t++) for (const x of [r.f.a.actor, r.f.b.actor]) { const p = x.pose(t); for (const v of [p.armL.end, p.armR.end, p.legL.end, p.legR.end, p.footL.toe, p.footR.toe, p.hips]) low = Math.max(low, ground(v[0]) - v[1]); } if (low > 0.012) list.push(`${name}: ${(low * 100).toFixed(1)} cm in the slope`); } none(list); });
test('from beginner to godlike', () => {
  const list: string[] = []; for (const art of ARTS) for (const level of ['beginner', 'trained', 'godlike']) for (const { move } of movesOfArt(artOf(art))) { if (!MINE.includes(move.name)) continue; const x = answerFor(move, move.power); const r = run(move.name, x, { opts: { stances: undefined, fighters: [{ arts: [art], level }, 'trained'] } as never }); // Large blows of beginners are as quick as the old big ones: 87 cm in a frame.
    list.push(...faults(r, move, 1.7, 0.95).map((w) => `${level} ${move.name}: ${w}`)); }
  none(list);
});
test(`whole fights between the five arts at mixed levels${all ? '' : ', a few'}`, () => {
  // Written by the mind, nobody chose the pairs: nine of ten have to be clean, and none may be ugly.
  const list: { n: string; m: Measured }[] = []; const lv = ['beginner', 'basic', 'trained', 'expert', 'master', 'godlike']; let k = 0;
  for (const x of ARTS) for (const y of ARTS) { k++; if (!all && k % 2) continue; const f = bout({ fighters: [`${x} ${lv[k % 6]}`, `${y} ${lv[(k * 5 + 2) % 6]}`], seed: k, seconds: 13 }); list.push({ n: `${x} ${lv[k % 6]} / ${y} ${lv[(k * 5 + 2) % 6]}`, m: bodies(f) }); }
  for (const [key, most, worst] of [['through', 0.08, 0.16], ['crowd', 0.05, 0.16], ['reach', 0.05, 0.09], ['slide', 0.006, 0.012]] as const) { const l = [...list].sort((p, q) => q.m[key].worst - p.m[key].worst); const ninth = l[Math.floor(l.length * 0.1)]; assert.ok(ninth.m[key].worst < most && l[0].m[key].worst < worst, `${key}: nine of ten under ${(ninth.m[key].worst * 100).toFixed(1)} cm, worst ${(l[0].m[key].worst * 100).toFixed(1)} cm at frame ${l[0].m[key].frame} of ${l[0].n}`); }
});
test('a wild swing that finds nobody turns him round, and he is hit in the back', () => {
  for (const [first, last] of [['a wild swing > b duck', 'b push > a down'], ['a hook > b duck|a overruns', 'b push > a down'], ['a cross > b sidestep|a overruns', 'b boot behind > a sent running']]) {
    const [a, b] = pair(); const f = fight(a, b, { from: 0, stances: ['brawler', 'pugilist'], beats: [...first.split('|'), last] }); const t = f.beats[f.beats.length - 1].hit!; const body = f.a.bones(t).body.f; const d = f.a.rootAt(t); const e = f.b.rootAt(t); const l = Math.hypot(d[0] - e[0], d[2] - e[2]);
    assert.ok((body[0] * (d[0] - e[0]) + body[2] * (d[2] - e[2])) / l > 0.3, `${first}: his face is to the other one when the blow comes`);
    assert.ok(Math.abs(facing(f.a, t) - f.a.value('yaw', t)) > 1.2);
  }
});
test('five stances that nobody can mix up, and each one is alive without sliding', () => {
  const st = ['brawler', 'pugilist', 'nak muay', 'ready hands', 'wrestler', 'boxer', 'street']; const shape: Record<string, Vec3[]> = {};
  for (const s of st) {
    const [a, b] = pair('normal', 'normal', 1.6); const f = fight(a, b, { from: 0, stances: [s, s], beats: ['a waits 3'] }); const p = a.pose(40); const at = (v: Vec3): Vec3 => [v[0] - p.root[0], v[1], 0]; shape[s] = [p.armL.end, p.armR.end, p.torsoTop, p.headCenter, p.hips, p.footL.toe, p.footR.toe, p.armR.mid].map(at);
    let moves = 0; for (let t = 30; t < 90; t++) { const [q, r] = [a.pose(t), a.pose(t + 1)]; moves += dist(q.headCenter, r.headCenter) + dist(q.armL.end, r.armL.end); for (const k of ['footL', 'footR'] as const) if (q[k].planted && r[k].planted) assert.ok(dist(q[k].toe, r[k].toe) < 0.002, `${s} slides`); }
    assert.ok(moves > 0.18, `${s} stands like a post: ${moves.toFixed(2)}`); void f;
  }
  const five = st.slice(0, 5); for (const x of five) for (const y of st) if (x !== y) { const d = shape[x].reduce((sum, v, i) => sum + dist(v, shape[y][i]), 0); assert.ok(d > 0.22, `${x} and ${y} look alike: ${d.toFixed(2)}`); }
});
test('sand is thrown once, belongs to the fight that is kept, and is gone after a second', () => { const [a, b] = pair(); const f = fight(a, b, { from: 0, stances: ['brawler', 'brawler'], beats: ['a sand in the eyes > b blinded'] }); assert.equal(a.smokes.length, 5); const h = f.hits[0].frame; assert.ok(a.smokes.every((s) => s.t >= h - 5 && s.t <= h && (s.life ?? 52) < 25)); assert.ok(f.b.lost > h + 30); });
test('friendly begins with gloves that touch', () => { const [a, b] = pair('normal', 'normal', 2); const f = fight(a, b, { from: 0, stances: ['pugilist', 'pugilist'], beats: ['a touches gloves'] }); const h = f.hits[0]; const near = (p: Actor) => Math.min(dist(p.pose(h.frame).armL.end, h.at), dist(p.pose(h.frame).armR.end, h.at)); assert.ok(near(a) < 0.05 && near(b) < 0.05, `${near(a)} ${near(b)}`); });
test('the same wish gives the same pictures', () => { const print = () => { const [a, b] = pair(); const f = fight(a, b, { from: 0, style: 'street', seconds: 8, seed: 5, fighters: ['boxing expert', 'street basic'] }); return JSON.stringify([f.script, a.pose(60).armL, b.pose(90).headCenter, a.pose(150).hips]); }; assert.equal(print(), print()); });

// ---------------------------------------------------------------- every check sees what is broken on purpose
test('broken on purpose: each fault is found', () => {
  const base = moveOf('straight right'); const seen = (name: string, answer: string, word: string) => { const l = faults(run(name, answer), moveOf(name)); assert.ok(l.some((w) => w.includes(word)), `${name} should be found for "${word}", found: ${l.join('; ') || 'nothing'}`); };
  const shape = { hand: 'back' as const, wind: { hip: -0.8 }, land: { hip: 0.1, lean: 0.3 }, load: [0.2, 0.44, 0.08] as Vec3 };
  defineMove('broken short', { ...base, styles: ['broken'], perform: (a, b, t, c) => { const r = punch(shape)(a, b, t, c)!; return { ...r, at: add(c.at, [0, 0.12, 0]) }; } }); seen('broken short', 'snap', 'does not arrive');
  defineMove('broken deep', { ...base, styles: ['broken'], perform: (a, b, t, c) => { a.key('solid', t, t + 2, 0); b.key('solid', t, t + 2, 0); a.hand('back', c.hit - 3, c.hit, add(b.headAt(c.hit), [0.1, 0, 0])); a.go(t, c.hit, [b.rootAt(c.hit)[0] - 0.55, 0]); return { end: c.hit + 9 }; } }); seen('broken deep', 'snap', 'into the other one');
  defineMove('broken near', { ...base, styles: ['broken'], perform: (a, b, t, c) => { a.go(t, c.hit, [b.rootAt(c.hit)[0] - 0.2, 0]); return { end: c.hit + 9 }; } }); seen('broken near', 'snap', 'in each other');
  defineMove('broken slide', { ...base, styles: ['broken'], perform: (a, b, t, c) => { const r = punch(shape)(a, b, t, c); a.foot('front', c.hit + 1, c.hit + 2, (f) => a.stand(-0.3 + 0.01 * (f - c.hit), 0, 1.57)); const old = a.planted.bind(a); (a as { planted: typeof old }).planted = (h, f) => f > c.hit + 2 || old(h, f); return r; } }); seen('broken slide', 'snap', 'slides');
  defineMove('broken jump', { ...base, styles: ['broken'], perform: (a, b, t, c) => { const r = punch(shape)(a, b, t, c); a.hand('front', c.hit + 1, c.hit + 1.1, { right: -0.5, up: -0.1, forward: -0.4 }).hand('front', c.hit + 2, c.hit + 2.1, { right: 0.2, up: 0.9, forward: 0.3 }); return r; } }); seen('broken jump', 'snap', 'jumps');
  defineMove('broken low', { ...base, styles: ['broken'], perform: (a, b, t, c) => { const r = punch(shape)(a, b, t, c); a.after.push((p, f) => { if (f > c.hit + 5) p.hips = [p.hips[0], 0.01, p.hips[2]]; }); return r; } }); seen('broken low', 'snap', 'under the ground');
  defineMove('broken miss', { ...base, styles: ['broken'], misses: () => true, perform: (a, b, t, c) => { const r = punch(shape)(a, b, t, { ...c, missed: false }); a.key('solid', t, t + 2, 0); a.hand('back', c.hit - 1, c.hit, b.headAt(c.hit)); return r; } }); seen('broken miss', 'flinch', 'touches');
  void kick;
});
console.log(bad ? `\n${bad} of ${n + bad} failed` : `\nAll ${n} checks passed`);
process.exit(bad ? 1 : 0);
