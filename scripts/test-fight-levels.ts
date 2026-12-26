/**
 * Levels, arts and minds in numbers. Every check is a function that says what is wrong; at the end each of them is given something that was
 * broken on purpose, and has to notice it.
 */
import fs from 'node:fs';
import '../src/engine/fight/all.ts';
import { FACE } from '../src/engine/actor.ts';
import { inHand } from '../src/engine/fight/blades/arm.ts';
import { mob } from '../src/engine/fight/mob.ts';
import { allMoves, answerOf, defineAct, defineAnswer, doubles, findAct, moveOf } from '../src/engine/fight/moves.ts';
import { Fighter } from '../src/engine/fight/rig.ts';
import { defineStance } from '../src/engine/fight/stances.ts';
import { fight, type Fight } from '../src/engine/fight/script.ts';
import { ableOf } from '../src/engine/fight/skill/able.ts';
import { allArts, artProblems, defineArt } from '../src/engine/fight/skill/arts.ts';
import { defineLevel, LADDER, levelOf, numbersAt, type Level } from '../src/engine/fight/skill/levels.ts';
import { decide, headOf, RULES, spar } from '../src/engine/fight/skill/mind.ts';
import { patternNames } from '../src/engine/fight/skill/patterns.ts';
import { fighter, mergeFights, powers } from '../src/engine/fight/skill/profile.ts';
import { natural, WHO } from '../src/engine/fight/skill/who.ts';
import { role, ROLES, roleClass, type RoleName } from '../src/engine/presets/roles.ts';
import { oldFights } from './fight/old-fights.ts';
import { bodies, bout, count, elsewhere, outline, pair, shape, type Counted } from './fight/measures.ts';

let failed = 0;
const check = (name: string, ok: boolean, more = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more ? `: ${more}` : ''}`); };
const mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);
const throws = (go: () => unknown): string => { try { go(); return ''; } catch (e) { return (e as Error).message; } };

// ---------------------------------------------------------------- 0. every name has one owner
check('no move, act or art of the engine has the name of another one', !doubles.length, doubles.join(', '));
{ const both = allMoves().flatMap((m) => (m.words ?? []).filter((w) => findAct(w) && w !== 'picks up').map((w) => `${m.name}: ${w}`));   // 'picks up' is meant twice: a man, or a thing
  check('no word of a move is taken from an act', !both.length, both.join(', ')); }
{ const say = console.warn; const heard: string[] = []; console.warn = (x: string) => void heard.push(x); defineAct('bows', findAct('bows')!); console.warn = say; check('broken: a name that is taken is said in one line', heard.length === 1 && heard[0].includes("'bows'") && !heard[0].includes('\n')); }

// ---------------------------------------------------------------- 1. nothing old has changed
const kept = JSON.parse(fs.readFileSync('scripts/fight/old-fights.json', 'utf8')) as Record<string, string>;
const now = oldFights({ role, FACE, fight, mob });
const differs = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]);
check(`${Object.keys(kept).length} fights without a profile are the same, pose by pose`, !differs(kept, now).length, differs(kept, now).join(', '));
/** How far a hand is somewhere else when the frames of the same fight are asked from the end to the beginning, in metres. */
const order = (): number => { const ask = (back: boolean) => { const [a, b] = pair(); const f = fight(a, b, { from: 0, beats: ['a jab > b parry', 'b jab > a parry', 'a waits'] }); const l = Array.from({ length: f.end }, (_, t) => t); if (back) l.reverse(); const out: number[][] = []; for (const t of l) out[t] = [a, b].flatMap((x) => { const p = x.pose(t); return [...p.armL.end, ...p.armR.end]; }); return out; }; const [x, y] = [ask(false), ask(true)]; return Math.max(...x.flatMap((l, t) => l.map((v, i) => Math.abs(v - y[t][i])))); };
check('a picture does not depend on the order in which frames are asked, also without levels', order() < 1e-9, `${(order() * 1000).toFixed(2)} mm`);
{ const was = Fighter.prototype.handAt; let n = 0; Fighter.prototype.handAt = function (t, h) { const p = was.call(this, t, h); return [p[0], p[1] - 1e-5 * n++, p[2]]; }; check('broken: a hand that sinks with every question is found', order() > 1e-3, `${(order() * 1000).toFixed(1)} mm`); Fighter.prototype.handAt = was; }

// ---------------------------------------------------------------- 2. inheritance
const say = (a: ReturnType<typeof role>, w?: string) => { const x = ableOf(a, w); return `${x.arts.map((l) => `${l.art.name} ${l.level.name}`).join(' + ')} | ${x.eye.name}`; };
check('an art and a level are inherited by a design', say(role('thief', { look: fighter('boxing', 'master') })) === 'boxing master | master', say(role('thief', { look: fighter('boxing', 'master') })));
const mixed = role('hero', { look: ROLES.hero.extend(fighter('boxing', 'master')).extend(fighter('martial', 'beginner')) });
check('several arts add up, each keeps its level, the eye has the best one', say(mixed).startsWith('martial beginner + boxing master | master'), say(mixed));
class Teacher extends roleClass('monk') { static design = fighter('martial', 'legend'); }
check('a class passes it on', say(new Teacher()).endsWith('| legend'), say(new Teacher()));
check('a title is a level: recruit, veteran, commando', say(role('thief', { look: fighter('veteran') })).endsWith('| expert') && say(role('thief'), 'commando').endsWith('| master') && say(role('thief'), 'recruit boxing') === 'boxing basic + street basic | basic', say(role('thief'), 'recruit boxing'));
check('what is said for one fight lies over the design', say(role('thief', { look: fighter('boxing', 'master') }), 'street basic').startsWith('street basic + boxing master'));
check('powers add up and null takes them away', mergeFights(mergeFights({ powers: ['fire'] }, powers('strength').fights), {})!.powers!.length === 2 && !mergeFights({ powers: ['fire'] }, { powers: null })!.powers);
const p0 = role('thief');
const wrong = [['bxing master', 'boxing'], ['boxing mastr', 'master']].map(([w, right]) => throws(() => ableOf(p0, w)).includes(`"${right}"`)).concat([throws(() => ableOf(p0, { level: 'mastre' })).includes('"master"'), throws(() => ableOf(p0, { arts: ['boxng'] })).includes('"boxing"'), throws(() => ableOf(p0, { powers: ['fier'] })).includes('"fire"'), throws(() => bout({ pattern: 'trapp', fighters: ['basic'] })).includes('"trap"'), throws(() => ROLES.thief.extend({ fights: { lvel: 'x' } as never })).includes('lvel')]);
check('every wrong word stops with the nearest right one', wrong.every(Boolean), wrong.join(' '));
check('every ready role has a natural level with an art that exists', (Object.keys(ROLES) as RoleName[]).every((n) => WHO[n] && ableOf(role(n)).arts.length > 0) && Object.keys(WHO).every((n) => natural(n)!.arts!.length > 0 && levelOf(natural(n)!.level!)), (Object.keys(ROLES) as RoleName[]).filter((n) => !WHO[n]).join(', '));
const tired = ableOf(p0, { level: 'master', today: ['tired', 'hurt', 'drunk'] });
check('how he is today moves him by one step at most', Math.abs(tired.eye.rank - 5 / 6 + 1 / 3) < 0.35 && Math.round((levelOf('master').rank - tired.eye.rank) * 6) === 1, tired.eye.rank.toFixed(2));
check('no art names a move, an answer or an act that does not exist', !allArts().flatMap(artProblems).length, allArts().flatMap(artProblems).join('; '));
{ const own = 'test slip'; defineAnswer(own, { ...answerOf('lean'), own: true, time: 1, against: () => true }); defineArt('test art', { about: 'has an answer that nobody else has', stance: 'martial', from: ['martial'], answers: { [own]: 8 }, distance: 1.5 }); let mine = 0; let leaks = 0; for (let seed = 1; seed <= 8; seed++) for (const pattern of [undefined, 'trap', 'calm', 'hunt']) for (const q of bout({ seed, pattern, fighters: ['master test art', 'expert boxing'] }).beats) if (q.answer === own) { if (q.by === 'b') mine++; else leaks++; } check('an answer that belongs to one art is used there and nowhere else', mine > 5 && !leaks, `${mine} times, ${leaks} by others`); }
defineLevel('test level', { rank: 0.42 });
check('an own level is mixed from its neighbours', Math.abs(levelOf('test level').sees - numbersAt(0.42).sees) < 1e-9 && levelOf('test level').sees < levelOf('trained').sees && levelOf('test level').sees > levelOf('expert').sees);

// ---------------------------------------------------------------- 3. the ladder in written fights
const SEEDS = 24;
type Ladder = Record<string, Counted & { wins: number }>;
const climb = (levels: string[], seeds = SEEDS): Ladder => Object.fromEntries(levels.map((l) => {
  const all = Array.from({ length: seeds }, (_, i) => bout({ seed: i + 1, fighters: [`${l} martial`, 'trained street'] })); const c = all.map((f) => count(f, 'a')); const sum = (k: keyof Counted) => c.reduce((s, x) => s + x[k], 0);
  const met = sum('taken') + sum('stopped') + sum('evaded'); const away = c.filter((x) => x.evaded);
  return [l, { blows: sum('blows'), taken: sum('taken') / met, stopped: sum('stopped') / met, evaded: sum('evaded') / met, missed: sum('missed'), wind: mean(c.filter((x) => x.blows).map((x) => x.wind)), metres: mean(away.map((x) => x.metres)), room: mean(away.map((x) => x.room)), wins: all.filter((f) => f.winner === 'a').length / seeds }];
}));
const ladder = climb(LADDER);
const list = (k: keyof Counted | 'wins') => LADDER.map((l) => ladder[l][k]);
/** Goes one way over the ladder, but for `slack`, and by a real amount from the bottom to the top. */
const steps = (l: number[], up: boolean, slack: number, whole: number) => l.every((x, i) => !i || (up ? x - l[i - 1] : l[i - 1] - x) > -slack) && (up ? l[l.length - 1] - l[0] : l[0] - l[l.length - 1]) > whole;
const pc = (l: number[]) => l.map((x) => `${Math.round(x * 100)}%`).join(' ');
check('a higher level wins more often without a winner being named', steps(list('wins'), true, 0.07, 0.6), pc(list('wins')));
check('and takes fewer blows', steps(list('taken'), false, 0.08, 0.5), pc(list('taken')));
check('and goes out of the way of more', steps(list('evaded'), true, 0.09, 0.4), pc(list('evaded')));
check('and gives less away before a blow', steps(list('wind'), false, 0.03, 0.6), list('wind').map((x) => x.toFixed(2)).join(' '));
check('and lets a blow pass nearer', mean(list('metres').slice(0, 3)) > 1.25 * mean(list('metres').slice(4)), list('metres').map((x) => `${Math.round(x * 100)} cm`).join(' '));

// ---------------------------------------------------------------- 4. neighbours look different
/** The same blow, measured on the body: how far it goes back, how far it falls after, where the free hand is, how long it takes, how he stands. */
const LOOKS = { 'wind-up in frames': 1, 'fist goes back': 0.012, 'trunk goes back': 0.02, 'trunk after it': 0.02, 'free hand': 0.02, 'back in the guard': 1, 'hands while waiting': 0.03, 'height while waiting': 0.004, 'lean while waiting': 0.02 };
function looks(level: string | Level): Record<string, number> {
  const [a, b] = pair('student', 'thief', 0.85); const f = fight(a, b, { from: 0, fighters: [typeof level === 'string' ? level : { level: level.name }, 'trained'], beats: ['a waits', 'a cross > b flinch', 'a waits'] });
  const q = f.beats[1]; const h = q.hit!; const A = f.a; const s = A.side('back'); const o = A.side('front');
  const rel = (t: number, side: 'L' | 'R') => { const c = A.bones(t); const p = A.handAt(t, side); const v = [p[0] - c.hips[0], p[1] - c.hips[1], p[2] - c.hips[2]]; return { f: v[0] * c.body.f[0] + v[1] * c.body.f[1] + v[2] * c.body.f[2], u: v[1] }; };
  const wind = Array.from({ length: h - q.frame }, (_, i) => q.frame + i); const wait = q.frame - 4;
  return { 'wind-up in frames': h - q.frame, 'fist goes back': Math.min(...wind.map((t) => rel(t, s).f)), 'trunk goes back': Math.min(...wind.map((t) => A.value('lean', t))), 'trunk after it': Math.max(...[1, 2, 3, 4, 5, 6].map((i) => A.value('lean', h + i))), 'free hand': rel(h, o).u, 'back in the guard': f.beats[2].frame - h, 'hands while waiting': rel(wait, o).u, 'height while waiting': A.value('h', wait), 'lean while waiting': A.value('lean', wait) };
}
const differ = (x: Record<string, number>, y: Record<string, number>) => Object.entries(LOOKS).filter(([k, least]) => Math.abs(x[k] - y[k]) >= least).map(([k]) => k);
const seen = LADDER.map((l) => looks(l));
const pairs = LADDER.slice(1).map((l, i) => ({ name: `${LADDER[i]} and ${l}`, d: differ(seen[i], seen[i + 1]) }));
check('neighbours on the ladder differ in at least four measured things', pairs.every((p) => p.d.length >= 4), pairs.map((p) => `${p.name} ${p.d.length}`).join(', '));

/**
 * Told at first glance: how much of the outline is somewhere else, in the second best of four moments (just before, at, and twice after the contact).
 * A quarter is what beginner and basic always had, and those two nobody ever mixed up.
 */
const BLOWS = { punch: ['a cross > b stagger', 0], kick: ['a round kick > b block', 0], dodge: ['a cross > b lean', 1] } as const;
const glance = (x: string, y: string, blow: keyof typeof BLOWS, art: string, who: RoleName = 'student'): number => {
  const [beat, i] = BLOWS[blow];
  const [p, q] = [x, y].map((level) => { const pr = pair(i ? 'thief' : who, i ? who : 'thief', 0.85); const me = { level, arts: [art] }; const f = fight(pr[0], pr[1], { from: 0, fighters: i ? ['trained', me] : [me, 'trained'], beats: ['a waits', beat, 'a waits'] }); const h = f.beats[1].hit!; return [-3, 0, 4, 8].map((t) => outline(pr[i].pose(h + t))); });
  return p.map((o, k) => elsewhere(o, q[k])).sort((m, n) => n - m)[1];
};
const MIDDLE = [['trained', 'expert'], ['expert', 'master'], ['trained', 'master']]; const same: string[] = []; let least = 1;
const told = (x: string, y: string, blow: keyof typeof BLOWS, art: string, who?: RoleName) => { const v = glance(x, y, blow, art, who); least = Math.min(least, v); if (v < 0.25) same.push(`${x} and ${y}, ${blow}, ${art}${who ? `, ${who}` : ''} ${Math.round(v * 100)}%`); };
for (const [x, y] of MIDDLE) for (const blow of Object.keys(BLOWS) as (keyof typeof BLOWS)[]) { for (const art of ['street', 'boxing', 'karate', 'muay thai', 'wrestling']) told(x, y, blow, art); for (const who of ['child', 'viking', 'giant', 'tycoon'] as RoleName[]) if (ROLES[who as 'child']) told(x, y, blow, 'street', who); }
check('trained, expert and master are told at first glance in one punch, kick or dodge: five arts, all bodies', !same.length, same.length ? same.join('; ') : `least ${Math.round(least * 100)}% of the outline elsewhere`);
defineLevel('nearly trained', { rank: 0.35 }); check('broken: a level that looks like its neighbour is found', glance('trained', 'nearly trained', 'punch', 'street') < 0.25, `${Math.round(100 * glance('trained', 'nearly trained', 'punch', 'street'))}%`);
/** The rhythm of the same punch: frames in which the striking hand stays after the contact, metres he is further away 12 frames later, and frames until he does not move any more. */
const rhythm = (level: string) => { const [a, b] = pair('student', 'thief', 0.85); const f = fight(a, b, { from: 0, fighters: [level, 'trained'], beats: ['a waits', 'a cross > b stagger', 'a waits'] }); const h = f.beats[1].hit!; const s = f.a.side('back'); const hand = (t: number) => f.a.handAt(t, s); const far = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); let stays = 0; while (stays < 15 && far(hand(h + 2), hand(h + 2 + stays + 1)) < 0.03) stays++; let still = 0; const calm = (t: number) => far(hand(t), hand(t + 1)) < 0.015 && far(f.a.headAt(t), f.a.headAt(t + 1)) < 0.015; while (still < 24 && ![0, 1, 2, 3, 4, 5].every((i) => calm(h + still + i))) still++; return { stays, out: f.a.rootAt(h)[0] - f.a.rootAt(h + 12)[0], still, foe: far(f.b.headAt(h + still), f.b.headAt(h + still + 4)) }; };
const [t3, t4, t5] = ['trained', 'expert', 'master'].map(rhythm);
check('trained holds the end of his blow, an expert is gone, a master stands still while the other one still falls', t3.stays >= 4 && t4.stays < 3 && t5.stays < 3 && t4.out > 0.28 && t3.out < 0.1 && t5.out < 0.1 && t5.still <= 8 && t3.still > 8 && t5.foe > 0.05, `holds ${t3.stays} ${t4.stays} ${t5.stays} frames, back ${[t3, t4, t5].map((x) => Math.round(x.out * 100)).join(' ')} cm, still after ${[t3, t4, t5].map((x) => x.still).join(' ')} frames, the other one then moves ${Math.round(t5.foe * 100)} cm`);

/** How high the foot is over the own hip, and how far the two stand apart, on the contact of a high kick. */
const kicks = (level: string) => { const [a, b] = pair('student', 'thief', 0.85); const f = fight(a, b, { from: 0, fighters: [level, 'trained'], beats: ['a waits', 'a round kick > b block'] }); const h = f.beats[1].hit!; const c = f.a.bones(h); const [p, q] = [f.a.rootAt(h), f.b.rootAt(h)]; return { high: Math.max(c.feet.L.p[1], c.feet.R.p[1]) - c.hips[1], gap: Math.hypot(p[0] - q[0], p[2] - q[2]) }; };
const high = LADDER.map(kicks); check('a kick is as high at the top of the ladder as in the middle', high.slice(2).every((x) => x.high > 0.92 * high[2].high && x.gap > 0.92 * high[2].gap), high.map((x) => `${Math.round(x.high * 100)}/${Math.round(x.gap * 100)}`).join(' '));

/** Height of the hips and bend of the back while waiting, for an art that stands as given. */
defineStance('test deep', { front: [-0.2, 0.3, 0, 0], back: [0.2, -0.3, 0.6, 0], low: 0.24, turn: 0.4, lean: 0.4, hands: { front: [-0.2, 0.3, 0.4], back: [0.2, 0.3, 0.3] }, alive: 0.3 }); defineArt('test deep art', { about: 'lives in the depth', stance: 'test deep', from: ['martial'], distance: 1.5 });
const stands = (who: string) => { const [a, b] = pair('student', 'thief', 0.85); const f = fight(a, b, { from: 0, fighters: [who, 'trained'], beats: ['a waits', 'a waits'] }); const t = f.beats[1].frame; return { h: f.a.value('h', t), lean: f.a.value('lean', t) }; };
const depth = LADDER.slice(2).map((l) => stands(`${l} test deep art`)); const tall = stands('master boxing'); const flat = stands('trained boxing');
check('a low art stays low and bent up to the top, an upright one is straightened', depth.every((x) => Math.abs(x.h - depth[0].h) < 0.05 && Math.abs(x.lean - depth[0].lean) < 0.08) && tall.lean < flat.lean - 0.04, depth.map((x) => `${(x.h * 100).toFixed(0)}/${x.lean.toFixed(2)}`).join(' '));

/** Fastest joint in one frame while two people only stand and wait: feet and knees from the first frame on (they may take one step into the stance, up to 11 cm), arms as soon as they are up in the guard. */
const waiting = (art: string, level: string) => { const [a, b] = pair('student', 'thief', 0.85); const f = fight(a, b, { from: 10, fighters: [{ arts: [art], level }, { arts: [art], level }], beats: ['a waits', 'b waits', 'a waits', 'b waits'] }); let worst = 0; let at = 0; for (const x of [a, b]) for (let t = 6; t < f.end - 8; t++) { const [p, q] = [x.pose(t), x.pose(t + 1)]; for (const k of ['armL', 'armR', 'legL', 'legR'] as const) if (t > 36 || k.startsWith('leg')) for (const e of ['mid', 'end'] as const) { const d = Math.hypot(...p[k][e].map((v, i) => v - q[k][e][i])); const own = t > 36 ? d : d * 0.75; if (own > worst) { worst = own; at = t; } } } return { art, level, worst, at }; };
const calm = allArts().flatMap((x) => ['trained', 'master'].map((l) => waiting(x.name, l))).sort((x, y) => y.worst - x.worst);
check('while they wait nobody jumps from one frame to the next, in every art', calm[0].worst < 0.085, calm.slice(0, 3).map((x) => `${x.art} ${x.level} ${(x.worst * 100).toFixed(1)} cm @${x.at}`).join(', '));

// ---------------------------------------------------------------- 5. cleverness
const dice = (n: number) => { let x = n; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
/** The same blow again and again: from which one on is it answered as a known one, in more than half of the cases? */
const catches = (level: string): number => { const [A, D] = [ableOf(p0, 'trained street'), ableOf(p0, `${level} street`)]; const m = moveOf('hook'); for (let i = 1; i <= 6; i++) { let n = 0; for (let k = 1; k <= 200; k++) { const d = headOf(D, 'd'); d.seen = Array.from({ length: i - 1 }, () => m.name); if (decide(headOf(A, 'h'), d, m, 0, dice(k * 7919 + 3), {}).rule === 'habit') n++; } if (n > 100) return i; } return 0; };
check('a habit is caught: trained at the 4th blow, expert at the 3rd, master at the 2nd, those below never', catches('trained') === 4 && catches('expert') === 3 && catches('master') === 2 && !catches('basic') && !catches('beginner'), ['beginner', 'basic', 'trained', 'expert', 'master'].map((l) => `${l} ${catches(l)}`).join(', '));
{
  // Clever without being fast: the body and the eyes of level 3, only the rules of level 6.
  const [t, l] = [levelOf('trained'), levelOf('legend')];
  defineLevel('clever', { ...t, words: [], rank: t.rank, reads: 1, counter: l.counter, bait: l.bait, angle: l.angle, rhythm: l.rhythm, borrow: l.borrow, combo: t.combo, wrong: l.wrong });
  const win = (x: string, y: string, n = 400) => { const [a, b] = [ableOf(p0, x), ableOf(p0, y)]; let k = 0; for (let s = 1; s <= n; s++) if (spar(a, b, s).winner === 0) k++; return k / n; };
  const c = win('clever street', 'trained street');
  check('with the same body and the same speed the clever one wins at least 70%', c >= 0.7, `${Math.round(c * 100)}%`);
  const arts = allArts().filter((x) => x.name !== 'sword' && !x.name.startsWith('test ') && !x.weapons?.length).map((x) => x.name); const n = Math.max(40, Math.min(200, Math.round(6000 / arts.length ** 2)));
  const table = (level: string) => arts.map((x) => arts.map((y) => win(`${level} ${x}`, `trained ${y}`, n))); const [even, up] = [table('trained'), table('expert')]; const mean1 = (t: number[][]) => t.map((r) => mean(r));
  const odd = [...mean1(even).map((w, i) => ({ t: `${arts[i]} wins ${Math.round(w * 100)}% at the same level`, ok: w > 0.3 && w < 0.7 })), ...mean1(up).map((w, i) => ({ t: `${arts[i]} one step up wins ${Math.round(w * 100)}%`, ok: w > 0.6 && w < 0.95 })), ...even.flatMap((r, i) => r.map((w, j) => ({ t: `${arts[i]} against ${arts[j]} ${Math.round(w * 100)}%`, ok: w > 0.15 && w < 0.85 })))].filter((q) => !q.ok);
  check('every art can meet every art: open at the same level, and one step more is an advantage but no certainty', !odd.length, odd.length ? odd.map((q) => q.t).join(', ') : `${arts.length} arts, even ${pc([Math.min(...mean1(even)), Math.max(...mean1(even))])}, one step ${pc([Math.min(...mean1(up)), Math.max(...mean1(up))])}`);
}

// ---------------------------------------------------------------- 6. is it boring?
const many = (o: Parameters<typeof bout>[0], n: number, who?: [RoleName, RoleName]): Fight[] => Array.from({ length: n }, (_, i) => bout({ seed: i + 1, ...o }, who));
const fifty = many({ seconds: 20, fighters: ['expert martial', 'expert street'] }, 50);
const dull = (l: Fight[]): string[] => {
  const s = l.map(shape); const bad: string[] = []; const texts = l.map((f) => f.script.join('/')); if (new Set(texts).size < l.length) bad.push(`${l.length - new Set(texts).size} fights are the same`);
  const much = (name: string, ok: (x: ReturnType<typeof shape>) => boolean, share: number) => { const n = s.filter((x) => !ok(x)).length; if (n > share * l.length) bad.push(`${name} in ${n} of ${l.length}`); };
  much('the same blow and answer more than twice', (x) => x.twice <= 2, 0.12); much('more than five blows of one of them', (x) => x.streak <= 5, 0.12); much('the lead never changes', (x) => x.leads >= 1, 0.1); much('fewer than three still moments', (x) => x.stills >= 3, 0.1); much('an even rhythm', (x) => x.spread >= 4, 0.1); much('fewer than two rules seen', (x) => [...x.rules].filter((r) => !['pattern', 'sees', 'too late', 'wrong', 'because'].includes(r)).length >= 2, 0.02); much('a wrong length', (x) => Math.abs(x.seconds - 20) < 2.5, 0.06);
  return bad;
};
const S = fifty.map(shape);
check('fifty seeds give fifty fights that are not dull', !dull(fifty).length, dull(fifty).join('; ') || `blows ${mean(S.map((x) => x.blows)).toFixed(1)}, changes of the lead ${mean(S.map((x) => x.leads)).toFixed(1)}, still moments ${mean(S.map((x) => x.stills)).toFixed(1)} in 20 s`);
const alike = (() => { let w = 0; for (let i = 1; i < fifty.length; i++) { const [a, b] = [fifty[i - 1].script, fifty[i].script]; w += a.filter((x) => b.includes(x)).length / a.length; } return w / (fifty.length - 1); })();
check('two seeds beside each other share under half of the beats', alike < 0.5, pc([alike]));
const shapes = patternNames().map((n) => ({ n, f: bout({ pattern: n, seconds: 14, seed: 3, fighters: ['master', 'trained'] }) }));
check('every pattern can be asked for by name', shapes.every((x) => x.f.why.some((w) => w.text.startsWith(`${x.n}:`)) && x.f.beats.length >= (x.n === 'one blow' ? 4 : 5)), patternNames().join(', '));
const times = patternNames().flatMap((pattern) => [5, 9, 15, 26].map((seconds) => { const f = bout({ pattern, seconds, seed: 5, fighters: ['master', 'trained'] }); return { pattern, seconds, off: (f.end - 8) / 30 - seconds, ends: !!f.winner && f.beats.length > 1 }; }));
check('every pattern fills 5 seconds and 26 seconds', times.every((x) => Math.abs(x.off) < 2.6 && x.ends), times.filter((x) => Math.abs(x.off) >= 2.6 || !x.ends).map((x) => `${x.pattern} ${x.seconds} s ${x.off > 0 ? '+' : ''}${x.off.toFixed(1)}`).join(', ') || `worst ${Math.max(...times.map((x) => Math.abs(x.off))).toFixed(1)} s`);
const reasons = (['habit', 'pride', 'tired', 'one thing he can', 'help'] as const).map((because) => bout({ winner: 'b', because, seed: 4, seconds: 14, fighters: ['master', 'basic'] }));
check('the weaker one can win, and the reason is shown before the end', reasons.every((f) => f.winner === 'b' && f.why.some((w) => w.rule === 'because') && f.why.some((w) => ['habit', 'pride', 'tired', 'one thing he can', 'help'].includes(w.rule) && w.frame < f.end - 60)));

// ---------------------------------------------------------------- 7. how serious
const ends = (stakes: 'friendly' | 'serious' | 'deadly', seed: number, w?: string) => bout({ stakes, seed, fighters: ['master', 'trained'], ...(w ? { weapons: w } : {}) });
check('friendly: nobody is sent flying, and nobody stays down', [1, 2, 3, 4, 5, 6].every((s) => { const f = ends('friendly', s); return !f.beats.some((q) => ['fly', 'fly far', 'wall', 'table'].includes(q.answer ?? '')) && !f.a.down && !f.b.down && !f.gone; }));
check('deadly: he lies still with closed eyes, and nobody cheers', [1, 2, 3, 4].every((s) => { const f = ends('deadly', s, s % 2 ? 'katana' : undefined); const l = f.winner === 'a' ? f.b : f.a; const [p, q] = [l.actor.pose(f.end + 30), l.actor.pose(f.end + 60)]; return !!f.gone && l.down && p.face.eyes === 'closed' && Math.hypot(...p.headCenter.map((v, i) => v - q.headCenter[i])) < 0.0005 && !f.script.some((x) => /cheers|dusts hands|taunts$/.test(x.split(' / ').pop()!) && x.startsWith(f.winner!) && f.beats.find((b) => b.text === x)!.frame > f.end - 60); }));

{
  // Empty hands against a blade: who takes it, and what for. Nobody ever holds a thing that somebody else holds.
  const blades = (level: string) => Array.from({ length: 12 }, (_, i) => bout({ seed: i + 1, seconds: 14, fighters: [`${level} martial`, 'trained sword'], weapons: [null, i % 2 ? 'katana' : 'dagger'] })); const has = (f: Fight, who: 'a' | 'b', t: number) => !!inHand(f[who], t);
  const taking = ['basic', 'trained', 'master', 'legend'].map((l) => blades(l)); const lost = taking.map((l) => l.filter((f) => !has(f, 'b', f.end - 40)).length); const used = taking[2].concat(taking[3]).filter((f) => has(f, 'a', f.end - 40));
  check('a master takes the blade and uses it against him, a beginner of the street never does', lost[0] === 0 && lost[1] < lost[2] && lost[2] >= 8 && lost[3] >= 9 && used.length >= 14, `lost in ${lost.join(', ')} of 12; ${used.length} of 24 end with it in the other hand`);
  const bare = [...taking.flat(), ...['trap', 'hunt', 'duel', 'calm'].flatMap((pattern) => [1, 2, 3].map((seed) => bout({ seed, pattern, winner: 'a', fighters: ['master martial', 'trained sword'], weapons: [null, 'katana'] })))].flatMap((f) => f.beats.filter((q) => q.hit && q.move && moveOf(q.move).with && moveOf(q.move).kind === 'blade' && ['block', 'parry', 'catch'].includes(q.answer!) && !has(f, q.by === 'a' ? 'b' : 'a', q.hit - 2)).map((q) => q.text));
  check('nobody stops steel with bare arms', !bare.length, [...new Set(bare)].slice(0, 4).join(', '));
  // How near does steel come to somebody who gets out of its way? Measured along the whole blade, with legs.
  const steel = (f: Fight, hit: number): number => { let w = 9; const x = inHand(f.b, hit); if (!x) return 9; for (let t = hit - 2; t <= hit + 4; t++) { const s = x.at(t); const c = f.a.bones(t); for (let k = 0; k <= 10; k++) { const p = s.at.map((v, i) => v + (s.y[i] * x.long * k) / 10); for (const [u, v, r] of [[c.hips, c.top, f.a.build.waist * 0.8], [c.headBase, c.headBase, f.a.build.head], [c.hips, c.feet.L.p, 0.04], [c.hips, c.feet.R.p, 0.04]] as const) { const d = v.map((n, i) => n - u[i]); const L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; const z = L < 1e-9 ? 0 : Math.min(1, Math.max(0, p.reduce((n, y, i) => n + (y - u[i]) * d[i], 0) / L)); w = Math.min(w, Math.hypot(...p.map((y, i) => y - u[i] - d[i] * z)) - r); } } } return w; };
  const passes = (f: Fight) => f.beats.filter((q) => q.hit && q.move && moveOf(q.move).with && q.by === 'b' && ['back', 'lean', 'sidestep', 'duck'].includes(q.answer!));
  const blade = ['trap', 'hunt', 'calm'].flatMap((pattern) => [1, 2, 3, 4].map((seed) => bout({ seed, pattern, winner: 'a', fighters: ['legend martial', 'trained sword'], weapons: [null, 'katana'] }))); const near = blade.flatMap((f) => passes(f).map((q) => steel(f, q.hit!)));
  check('steel passes everybody who gets out of its way, with room for a robe', near.length > 8 && Math.min(...near) > 0.08, `${near.length} times, nearest ${(Math.min(...near) * 100).toFixed(1)} cm`);
  { const f = blade.find((x) => passes(x).length)!; const q = passes(f)[0]; const c = f.b.rootAt(q.hit!); const p = f.a.rootAt(q.hit!); f.a.go(q.hit! - 5, q.hit! - 1, [p[0] + (c[0] - p[0]) * 0.4, p[2] + (c[2] - p[2]) * 0.4]); check('broken: somebody who walks into the blade is noticed', steel(f, q.hit!) < 0.08, `${(steel(f, q.hit!) * 100).toFixed(1)} cm`); }
  const twice = taking.flat().filter((f) => { for (let t = 20; t < f.end; t += 3) if (f.arms.length < 2 && has(f, 'a', t) && has(f, 'b', t)) return true; return false; }).length;
  const floats = taking.flat().map((f) => { let w = 0; for (const x of f.arms) for (let t = 20; t < f.end; t += 3) { const o = x.ownerAt(t); if (!x.inHand(t) || !o || !x.heldBy(o, t)) continue; const p = o.actor.pose(t); const g = x.at(t); const h = [p.armL.end, p.armR.end].map((q) => { const v = q.map((n, i) => n - g.at[i]); const along = v[0] * g.y[0] + v[1] * g.y[1] + v[2] * g.y[2]; return Math.abs(along) > 0.08 ? 9 : Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - along ** 2)); }); w = Math.max(w, Math.min(...h)); } return w; });
  check('no weapon is in two hands of two people, and none floats beside the hand', !twice && Math.max(...floats) < 0.03, `worst ${(Math.max(...floats) * 100).toFixed(1)} cm`);
}

// ---------------------------------------------------------------- 8. bodies
const PEOPLE: [RoleName, RoleName][] = [['athlete', 'thief'], ['child', 'king'], ['monk', 'viking'], ['ninja', 'officer'], ['grandmother', 'cowboy']];
const sets = PEOPLE.flatMap((who, i) => [['beginner', 'trained'], ['basic', 'basic'], ['expert', 'master'], ['godlike', 'expert']].flatMap((fighters, j) => [1, 2].map((seed) => bout({ fighters: fighters as [string, string], seed: seed + i * 7 + j, seconds: 13 }, who))));
/** The yardstick is the engine as it was, with the same people: a child against a king was never easy. Nothing may be worse than that by more than a hair. */
const before = PEOPLE.flatMap((who) => ['street', 'martial'].flatMap((style) => [1, 2, 3, 4].map((seed) => { const [a, b] = pair(...who); return bodies(fight(a, b, { from: 8, seconds: 13, style, seed, winner: seed % 2 ? 'a' : 'b' })); })));
const KINDS = { reach: 0.01, through: 0.01, crowd: 0.01, slide: 0.005, jump: 0.05, sunk: 0.01 } as const;
const spread = (l: ReturnType<typeof bodies>[], k: keyof typeof KINDS) => { const v = l.map((x) => x[k].worst).sort((x, y) => x - y); return [v[Math.floor(v.length * 0.9)], v[v.length - 1]]; };
const limits = (l: Fight[]): string[] => { const m = l.map(bodies); return (Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap((k) => { const [n, o] = [spread(m, k), spread(before, k)]; return n[0] > o[0] + KINDS[k] || n[1] > o[1] + 2 * KINDS[k] ? [`${k} 90% ${(n[0] * 100).toFixed(1)} cm, worst ${(n[1] * 100).toFixed(1)} (before ${(o[0] * 100).toFixed(1)}, ${(o[1] * 100).toFixed(1)})`] : []; }); };
check(`${sets.length} fights of five pairs: nobody goes through anybody, feet do not slide, no joint jumps`, !limits(sets).length, limits(sets).join('; '));
const touch = sets.map((f) => ({ f, q: f.hits.filter((h) => !h.missed && (h.kind === 'punch' || h.kind === 'kick')) }));
const far = (f: Fight) => { const m = bodies({ ...f, hits: f.hits.filter((h) => !(f.beats.some((b) => b.hit === h.frame && /knee|elbow|hammer|passing/.test(b.move ?? '')))) } as Fight); return m.reach.worst; };
const offs = touch.map((x) => far(x.f)).sort((a, b) => a - b);
const all = sets.map((f) => bodies(f).reach.worst);
check('blows that land touch the skin', offs[Math.floor(offs.length * 0.9)] < 0.03 && Math.max(...all) < 0.062, `90% ${(offs[Math.floor(offs.length * 0.9)] * 100).toFixed(1)} cm, worst ${(Math.max(...all) * 100).toFixed(1)} with knee and elbow, which are measured at the joint`);
{
  const f = () => bout({ seed: 9, fighters: ['expert', 'basic'], seconds: 12 }); const [x, y] = [f(), f()]; const times = Array.from({ length: 60 }, (_, i) => 10 + i * 5); const P = (g: Fight, t: number) => JSON.stringify([g.a.actor.pose(t), g.b.actor.pose(t)].map((p) => [p.hips, p.headCenter, p.armL.end, p.armR.end, p.footL.toe, p.footR.toe]));
  const one = times.map((t) => P(x, t)); const back = [...times].reverse().map((t) => P(y, t)).reverse(); check('drawn forwards or backwards, every frame is the same', one.every((v, i) => v === back[i]));
}
const t0 = performance.now(); for (let s = 1; s <= 10; s++) bout({ seconds: 20, seed: s, fighters: ['expert', 'trained'] }); const ms = (performance.now() - t0) / 10;
check('a fight of 20 seconds is written in well under a second', ms < 400, `${Math.round(ms)} ms`);

// ---------------------------------------------------------------- 9. one against many
const crowdOf = (hero: string, foes: string, n: number, seed: number) => { const H = role('student', { at: [0, 0], facing: 0.3 }); const F = Array.from({ length: n }, (_, i) => role('thief', { at: [i % 2 ? 4 + i * 0.4 : -4 - i * 0.4, -0.4 * i], facing: i % 2 ? FACE.left : FACE.right, seed: i + 2 })); return mob(H, F, { from: 0, seconds: 14, seed, fighters: { hero, foes } }); };
const taken = (hero: string) => { let on = 0; let hit = 0; let wins = 0; for (let s = 1; s <= 8; s++) { const m = crowdOf(hero, 'basic', 4, s); if (m.winner === 'hero') wins++; for (const b of m.beats) if (b.move && b.answer && b.text.includes('> hero ')) { on++; if (!answerOf(b.answer).avoids) hit++; } } return { hit: hit / on, wins }; };
const crowd = ['basic', 'trained', 'expert', 'master', 'legend', 'godlike'].map(taken);
check('against four he is hit, and the more seldom the higher he stands', crowd[0].hit > 0.4 && crowd[2].hit > 0.05 && steps(crowd.map((x) => x.hit), false, 0.08, 0.4), pc(crowd.map((x) => x.hit)));
check('and he can lose', crowd[0].wins <= 2 && crowd[5].wins === 8, crowd.map((x) => `${x.wins}/8`).join(' '));

{
  // Found by the builders of the Indian arts. One: one has a staff, the other one nothing, and both shall show the same blow.
  const uneven = [1, 2, 3, 4, 5, 6].map((seed) => throws(() => bout({ seed, pattern: 'equals', fighters: ['trained sword', 'trained street'], weapons: seed % 2 ? ['staff', null] : [null, 'staff'] }))).filter(Boolean);
  check('two equals of whom only one has a weapon', !uneven.length, uneven[0] ?? '');
  // Two: something done alone may give back more than a number, such as a hit on the ground. A crowd must still know when it is over.
  defineAct('test stamp', { perform: (f, _o, t) => ({ end: t + 20, hits: [{ frame: t + 8, at: f.rootAt(t), dir: [0, -1, 0], power: 0.4, kind: 'step', by: f.name }] }) }); defineArt('test stamper', { about: 'stamps when he is happy', stance: 'martial', from: ['martial'], distance: 1.5, acts: { opens: ['test stamp'], between: ['test stamp'], teases: ['test stamp'], wins: ['test stamp'] } });
  const stamps = [1, 2, 3].map((seed) => crowdOf('legend test stamper', 'basic', 3, seed)); check('a crowd ends on a number, whatever he does alone', stamps.every((m) => Number.isFinite(m.end) && m.hero.actor.pose(m.end).hips.every(Number.isFinite) && m.hits.some((h) => h.kind === 'step')), stamps.map((m) => m.end).join(' '));
}

/** Share of a fight in which one of them stands before the other one for the viewer. `side` 2: seen from the side of the fight, where it is always so. */
const hides = (f: Fight, side: 0 | 2 = 0): number => { let n = 0; let all = 0; for (let t = 30; t < f.end; t += 3) { all++; if (Math.abs(f.a.rootAt(t)[side] - f.b.rootAt(t)[side]) < 0.4) n++; } return n / all; };
{ const l = ['master street', 'legend street'].flatMap((x) => many({ seconds: 13, fighters: [x, 'trained street'] }, 20, ['monk', 'viking'])); const v = l.map((f) => hides(f)); check('who fights well goes round the other one, and still nobody hides him from the viewer', mean(v) < 0.03 && Math.max(...v) < 0.3 && mean(l.map((f) => hides(f, 2))) > 0.5, `${(mean(v) * 100).toFixed(1)}% of the time, worst fight ${Math.round(Math.max(...v) * 100)}%`); }

// ---------------------------------------------------------------- 10. does each check notice something broken?
check('broken: another old fight is noticed', differs(kept, { ...now, 'street 1': 'x' }).join() === 'street 1');
{ const l = [...LADDER].reverse(); check('broken: a ladder that is upside down is noticed', !steps(l.map((x) => ladder[x].taken), false, 0.08, 0.5) && !steps(l.map((x) => ladder[x].wins), true, 0.07, 0.6) && !steps(l.map((x) => ladder[x].wind), false, 0.03, 0.6) && !steps(l.map((x) => ladder[x].evaded), true, 0.09, 0.4)); }
defineLevel('twin', { ...levelOf('trained'), words: [], rank: levelOf('trained').rank }); check('broken: two levels that look alike are noticed', differ(looks('trained'), looks('twin')).length < 4);
RULES.habit = false; check('broken: without memory no habit is caught', (() => { const D = ableOf(p0, 'master street'); const d = headOf(D, 'd'); d.seen = ['hook', 'hook', 'hook']; return decide(headOf(ableOf(p0, 'trained street'), 'h'), d, moveOf('hook'), 0, dice(5), {}).rule !== 'habit'; })()); RULES.habit = true;
check('broken: the same fight fifty times is dull', dull(Array.from({ length: 50 }, () => fifty[0])).some((x) => x.includes('the same')));
check('broken: old fights are too even or too long in one hand', dull(Array.from({ length: 12 }, (_, i) => { const [a, b] = pair(); return fight(a, b, { from: 8, seconds: 20, seed: i + 1 }); })).length > 0);
{ const f = bout({ seed: 2, fighters: ['expert', 'trained'] }); const b = f.b.rootAt(120); f.a.cut(90); f.a.go(90, 110, [b[0] - 0.1, b[2]]).go(150, 160, [b[0] - 1, b[2]]); const x = limits([f]).join(' ');
  const g = bout({ seed: 2, fighters: ['expert', 'trained'] }); g.b.actor.override(80, 100, (p, t) => { p.footL.planted = true; p.footL.toe = [p.footL.toe[0] + (t - 80) * 0.03, p.footL.toe[1], p.footL.toe[2]]; }); const y = limits([g]).join(' '); check('broken: a body in the other one and a foot that slides are noticed', /crowd|through/.test(x) && y.includes('slide'), `${x} | ${y}`); }
{ const f = bout({ seed: 2, fighters: ['expert', 'trained'] }); const h = f.hits.find((q) => !q.missed && q.kind === 'punch' && f.beats.some((b) => b.hit === q.frame && !/knee|elbow|hammer|passing/.test(b.move ?? '')))!; h.at = [h.at[0], h.at[1] + 0.3, h.at[2]]; check('broken: a blow that stops in the air is noticed', far(f) > 0.1); }
console.log(failed ? `\n${failed} failed` : '\nAll passed'); process.exit(failed ? 1 : 0);
