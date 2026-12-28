/** People and animals who know of each other: ways round, bumps, life between two acts; things given with two hands or over a counter; round bodies and hair. node scripts/test-together.ts */
import { away, topOf, type Slab } from '../src/engine/across.ts';
import { backInto, poseAboard, ridesIn, type Mat } from '../src/engine/aboard.ts';
import { actor, FACE, type Actor, type Pose } from '../src/engine/actor.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import type { Creature } from '../src/engine/animals/creature.ts';
import { meeting, piecesOf, type Being } from '../src/engine/bodies.ts';
import { mayTouch } from '../src/engine/company.ts';
import { BUILDS, character, designProblems } from '../src/engine/design.ts';
import { combedLine, fringed } from '../src/engine/draw.ts';
import { fight } from '../src/engine/fight/script.ts';
import '../src/engine/fight/all.ts';
import { openPalm } from '../src/engine/held/grips.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';
import { sitBeside } from '../src/engine/moves.ts';
import { ROLES } from '../src/engine/presets/roles.ts';
import { together } from '../src/engine/scene.ts';
import { buildPigtail } from '../src/engine/solid/head.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
const frames = (n: number) => Array.from({ length: n }, (_, f) => f);
const deepest = (a: Being, b: Being, n: number) => Math.max(...frames(n).map((f) => meeting(piecesOf(a, f), piecesOf(b, f)).deep));
const flat = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0] - q[0], p[p.length - 1] - q[q.length - 1]);

// ---- ways
const two = () => ({ a: actor({ look: ROLES.student, at: [-2, 0], seed: 1 }), b: actor({ look: ROLES.manager, at: [0, 0.05], seed: 2 }), cat: animal('cat', { at: [-2, 0.2], facing: 1.57, seed: 3 }) as Creature });
const go = () => { const s = two(); return { ...s, t: [s.a.walkTo([2, 0], 0), s.cat.gallopTo([2, 0.2], 0)] }; };
const [alone, now] = [go(), together(go, { frames: 120 })];
check('made alone, everybody goes straight on as ever', alone.a.company === null && Math.max(...frames(80).map((f) => Math.abs(alone.a.rootAt(f)[2]))) < 0.02 && deepest(alone.a, alone.b, 80) > 0.3);
check('together they go round each other, in the same time, to the same place', Math.abs(now.t[0] - alone.t[0]) < 0.01 && Math.abs(now.t[1] - alone.t[1]) < 0.01 && flat(now.a.rootAt(200), [2, 0]) < 0.01 && flat(now.cat.rootAt(200), [2, 0.2]) < 0.03, [now.t, alone.t]);
const trunks = Math.max(...frames(90).map((f) => { const [p, q] = [now.a, now.b].map((x) => piecesOf(x, f).filter((k) => k.part !== 'head')); return meeting(p, q).deep; }));
check('and no body touches another', deepest(now.cat, now.b, 90) < 0 && trunks < 0 && deepest(now.a, now.b, 90) < 0.07, `room for the cat ${cm(-deepest(now.cat, now.b, 90))}, for the person ${cm(-trunks)}, large heads ${cm(-deepest(now.a, now.b, 90))}`);
const into = together(() => { const s = two(); const t = s.a.walkTo([0, 0.05], 0); return flat(s.a.rootAt(t), [0, 0.05]); });
check('a goal inside somebody ends before them', into > 0.2 && into < 0.6, cm(into));
const crate = together(() => { const a = actor({ at: [-2, 0], seed: 1 }); const t = a.walkTo([2, 0], 0); return frames(Math.ceil(t)).filter((f) => { const p = a.rootAt(f); return Math.abs(p[0]) < 0.42 && Math.abs(p[2]) < 0.42; }).length; }, { solids: [{ name: 'crate', at: [0, 0.5, 0], size: [0.8, 1, 0.8] }] });
check('round a crate as well', crate === 0, crate);
{ const a = actor({ at: [0, 0], facing: FACE.right }); const t = a.walkTo([3, 0], 0, { style: 'run' }); check('goesUntil arrives on that frame', Math.abs(a.goesUntil(t + 10) - t - 10) < 0.6 && flat(a.rootAt(t + 10), [3, 0]) < 0.01 && !a.problems.length, a.problems.join()); a.goesUntil(400); check('and says when the way is too short for it', a.problems.some((p) => p.includes('m farther'))); }

// ---- a touch and what follows
const hit = together(() => { const b = actor({ look: ROLES.shopkeeper, at: [1.5, 0], facing: 0, seed: 2 }), cat = animal('cat', { at: [-1.5, 0.1], facing: 1.57, seed: 3 }) as Creature; const h = cat.bumps(b, 60, { on: [5, 0] }); return { b, cat, h }; });
const gap = (f: number) => -meeting(piecesOf(hit.cat, f), piecesOf(hit.b, f)).deep;
check('a bump meets on its frame, not before and not deep', gap(60) < 0.02 && gap(60) > -0.045 && gap(52) > 0.1, [52, 60].map((f) => cm(gap(f))).join(' '));
check('it is wanted, and only then', mayTouch(hit.cat, hit.b, 60) && !mayTouch(hit.cat, hit.b, 5) && hit.h.power >= 0.28);
check('the one who is hit gives way and stands again', dist(hit.b.pose(68).headCenter, hit.b.pose(50).headCenter) > 0.02 && hit.h.calm > 60);
{ const s = together(() => { const b = actor({ look: ROLES.manager, at: [0, 0], seed: 2 }); b.sit(0, { height: 0.45 }); const a = actor({ look: ROLES.student, at: [2, 0.6], seed: 1 }); const t = sitBeside(a, b, 40); return { a, b, t }; }, { frames: 200 }); const d = meeting(piecesOf(s.a, s.t + 10), piecesOf(s.b, s.t + 10)).deep; check('sits down beside somebody, near and not in them', d < 0.03 && d > -0.35 && !s.a.problems.length, `${cm(-d)} between them ${s.a.problems.join()}`); }

// ---- life between two acts
const stand = (life?: boolean) => together(() => ({ a: actor({ at: [0, 0], seed: 2 }), b: actor({ at: [1.2, 0], seed: 5 }) }), { frames: 300, life });
const [lives, still, plain] = [stand().a, stand(false).a, actor({ at: [0, 0], seed: 2 })];
const moves = (a: Actor) => Math.max(...frames(200).map((f) => dist(a.pose(f).headCenter, a.pose(0).headCenter)));
check('nobody freezes', moves(lives) > 0.015 && moves(lives) < 0.15, cm(moves(lives)));
check('`life: false` and people made alone stand as before', JSON.stringify(still.pose(77)) === JSON.stringify(plain.pose(77)));
let quick = 0, foot = 0; for (const f of frames(299)) { const [p, q] = [lives.pose(f), lives.pose(f + 1)]; quick = Math.max(quick, dist(p.headCenter, q.headCenter)); foot = Math.max(foot, dist(p.footL.ankle, q.footL.ankle)); }
check('it is calm: no jump, the feet do not slide', quick < 0.012 && foot < 1e-9, `${cm(quick)} a frame`);
{ const once = JSON.stringify(lives.pose(77)); lives.pose(200); check('the same frame is always the same', once === JSON.stringify(lives.pose(77))); }
{ const a = actor({ seed: 6 }).hold(50, 150); a.lives(); check('a pose held on purpose is held', dist(a.pose(80).hips, a.pose(120).hips) < 0.004); check('hold for one channel is as before', actor({}).key('lean', 10, 0.3).hold('lean', 20).channel('lean', 30) === 0.3); }

// ---- giving
const child = BUILDS.kid, round = BUILDS.fat;
for (const [name, far, from, to] of [['two grown ones at 1 m', 1, {}, {}], ['a child and a tall one', 0.9, child, BUILDS.tall], ['a round one to a child', 0.95, round, child]] as const) {
  const a = actor({ look: character({ build: from }), at: [-far / 2, 0], facing: FACE.right }), b = actor({ look: character({ build: to }), at: [far / 2, 0], facing: FACE.left }); const g = a.give(b, 10);
  const miss = dist(a.handPoint(g.take, g.from), b.handPoint(g.take, g.side)); check(`give, ${name}: the hands meet`, miss < 0.012 && !a.problems.length, `${cm(miss)} ${a.problems.join()}`);
}
{ const a = actor({ at: [-1.2, 0], facing: FACE.right }), b = actor({ at: [1.2, 0], facing: FACE.left }); a.give(b, 10); check('give, too far away: says how far and where to stand', /cm too far.*stands at \[/.test(a.problems.join()), a.problems.join()); }
{
  const a = actor({ at: [-0.5, 0], facing: FACE.right }), b = actor({ at: [0.5, 0], facing: FACE.left }); a.carry(0, { width: 0.4 }); const g = a.give(b, 30, { width: 0.4 });
  const mid = (who: Actor, f: number) => who.handPoint(f, 'L').map((v, i) => (v + who.handPoint(f, 'R')[i]) / 2) as Vec3;
  const apart = Math.max(...[0, 1, 2, 3, 4, 5].map((k) => Math.abs(dist(mid(a, g.take + k), mid(b, g.take + k)) - 0.1))); const jump = Math.max(...frames(Math.round(g.end)).map((f) => dist(g.at(f + 15), g.at(f + 16))));
  check('a tray: four hands hold it for a moment, and it never jumps', apart < 0.015 && jump < 0.08 && !a.problems.length, `${cm(apart)}, ${cm(jump)} a frame ${a.problems.join()}`);
}
for (const [name, deep, top, how] of [['0.6 m deep: from hand to hand', 0.6, 0.9, 'hands'], ['1.1 m deep: put down, it slides over', 1.1, 0.9, 'laid']] as const) {
  const box: Slab = { name: 'the counter', at: [0, top / 2, 0], size: [2, top, deep] }; const z = deep / 2 + 0.29;
  const a = actor({ at: [0, z], facing: Math.PI }), b = actor({ at: [0, -z], facing: 0 }); const g = a.give(b, 20, { over: box });
  let low = 9; for (const f of frames(Math.round(g.end) + 10)) for (const x of [a, b]) low = Math.min(low, away(box, x.pose(f).headCenter) - x.build.head);
  check(`over a counter ${name}, no head in the wood`, !!g.laid === (how === 'laid') && low > -0.02 && !a.problems.length && (!g.laid || Math.abs(g.laid.from[1] - topOf(box)) < 0.05), `${cm(low)} ${a.problems.join()}`);
}

// ---- a fight in something that moves
{
  const TURN = 2; const cart = (f: number): Mat => [Math.cos(TURN), 0, -Math.sin(TURN), 0, 0, 1, 0, 0, Math.sin(TURN), 0, Math.cos(TURN), 0, 40 + f * 0.3, 2, -25, 1];
  const ride = (a: Actor, where = cart) => { const move = ridesIn(a, where, () => true); const pose = a.pose.bind(a); a.pose = (f) => { const p: Pose = structuredClone(pose(f)); move(p, f); p.headYaw += TURN; p.torsoYaw += TURN; p.yaw += TURN; return p; }; return a; };
  const run = (rides: boolean) => { const l = [-1, 1].map((x, i) => actor({ look: ROLES.hero, at: [x, 0], facing: x < 0 ? FACE.right : FACE.left, seed: i + 3 })); if (rides) l.forEach((a) => ride(a)); return { l, F: fight(l[0], l[1], { from: 30, seed: 3, beats: ['a jab > b blocks', 'a front kick! > b stagger', 'a uppercut!! > b down'] }) }; };
  const [ground, moving] = [run(false), run(true)]; let worst = 0; for (let f = 0; f <= ground.F.end; f += 3) ground.l.forEach((a, i) => { const [p, q] = [a.pose(f), poseAboard(moving.l[i], f)]; for (const [v, w] of [[p.hips, q.hips], [p.armR.end, q.armR.end], [p.footL.toe, q.footL.toe]]) worst = Math.max(worst, dist(v, w)); });
  check('two who ride in the same thing fight as on the ground', worst < 0.02 && moving.F.end === ground.F.end, cm(worst));
  check('and are where the thing is', dist(backInto(cart(40), moving.l[0].pose(40).hips), ground.l[0].pose(40).hips) < 0.02);
  let said = ''; try { fight(ride(actor({ at: [-1, 0] })), ride(actor({ at: [1, 0] }), (f) => cart(f + 40)), { from: 10, seconds: 4 }); } catch (e) { said = (e as Error).message; } check('two in different things are refused, with the way out', /same thing/.test(said), said);
}

// ---- looks
check('bodies, hair and its options are known', !designProblems({ build: 'fat', hair: { style: 'pigtails', color: '#2b2226', tie: '#c33a32' } }).length && !designProblems({ hair: { style: 'short', color: '#2b2226', combed: 'left' } }).length && !designProblems({ hair: { style: 'bald', color: '#2b2226', fringe: true } }).length);
check('a bald head keeps its three tufts until it asks for more', !fringed({ style: 'bald', color: '#222222' }) && fringed({ style: 'bald', color: '#222222', fringe: true }));
check('combed hair opens the forehead at the parting and closes it at the side', combedLine(-0.5, -0.12) > 0.9 && combedLine(1.2, -0.12) < 0.1);
{ const look = character({ hair: { style: 'pigtails', color: '#2b2226' } }); const b = look.build as Parameters<typeof buildPigtail>[1]; check('both pigtails are there in 3D, others have none', !!buildPigtail(look, b, 1) && !!buildPigtail(look, b, -1) && !buildPigtail(character({}), b, 1)); }
check('own sizes of a body stay as they were given', character({ build: { waist: 0.285, depth: 0.19 } }).build.depth === 0.19 && character({ build: 'fat' }).build.belly === BUILDS.fat.belly);
{ const g = openPalm([0, 0, 1], 1, '#20161a', '#80707a'); g.computeBoundingBox(); check('an open palm: no finger stands over what lies on it', g.boundingBox!.max.y < 0.03 && g.boundingBox!.max.z > 0.08); }
{ const dog = animal('dog', { at: [0, 0], seed: 1 }) as Creature; dog.bite(20, 80); const [p, m] = [dog.pose(40), dog.mouthPoint(40)]; check('what a dog bites is at its mouth', dist(p.head.at, m) < 0.3 && m[1] > 0.1, cm(dist(p.head.at, m))); }
console.log(failed ? `\n${failed} failed` : '\nAll good');
process.exit(failed ? 1 : 0);
