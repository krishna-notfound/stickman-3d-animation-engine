/** Checks of fights. Run with `npm test`. Each one measures a rule that makes a fight believable. `BREAK=reach|solid|feet|pure` breaks one on purpose. */
import '../src/engine/fight/all.ts';
import { actor, type Actor, type Pose } from '../src/engine/actor.ts';
import { measure } from '../src/engine/fight/check.ts';
import { allActs, allAnswers, allMoves, defineMove, moveOf } from '../src/engine/fight/moves.ts';
import { exchange, fight, fightWords, type FightOptions } from '../src/engine/fight/script.ts';
import { Fighter } from '../src/engine/fight/rig.ts';
import { bodySpot, dirTo, headSpot } from '../src/engine/fight/strikes.ts';
import { dist, len, sub, type Vec3 } from '../src/engine/math.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
const broken = process.env.BREAK;
const pair = (gap = 2, o: { seed?: number; build?: object } = {}): [Actor, Actor] => [actor({ at: [-gap / 2, 0], facing: Math.PI / 2, seed: o.seed ?? 1 }), actor({ at: [gap / 2, 0], facing: -Math.PI / 2, seed: (o.seed ?? 1) + 5, build: o.build })];
if (broken === 'reach') { const m = moveOf('cross'); defineMove('cross', { ...m, perform: (a, b, t, c) => m.perform(a, b, t, { ...c, at: [c.at[0], c.at[1] + 0.2, c.at[2]] }) }); }
if (broken === 'solid') { const v = Fighter.prototype.value; Fighter.prototype.value = function (k, t) { return k === 'solid' ? 0 : v.call(this, k, t); }; }
if (broken === 'feet') { const v = Fighter.prototype.footAt; Fighter.prototype.footAt = function (h, t) { const f = v.call(this, h, t); return { ...f, p: [f.p[0] + Math.sin(t) * 0.01, f.p[1], f.p[2]] }; }; }
const joints = (p: Pose): Vec3[] => [p.hips, p.torsoTop, p.headCenter, p.armL.mid, p.armL.end, p.armR.mid, p.armR.end, p.legL.mid, p.legL.end, p.legR.mid, p.legR.end, p.footL.toe, p.footR.toe];

// ---- every move with every answer that suits it
{
  const worst = { reach: [0, ''], through: [0, ''], slide: [0, ''], sunk: [-9, ''], miss: [9, ''] } as Record<string, [number, string]>;
  let n = 0;
  for (const m of allMoves()) for (const ans of new Set([...m.answers.hit, ...m.answers.avoid])) {
    const [a, b] = pair(1.4);
    const text = `a ${m.name} > b ${ans}`;
    const r = fight(a, b, { from: 0, beats: [text] });
    const q = r.beats[0];
    const c = measure(r.a, r.b, r.hits, 10, r.end + 10, m.holds || ans === 'catch' || ans === 'taken down' ? (f) => f >= q.frame && f < q.hit! + 70 : undefined);
    n++;
    for (const [k, v] of [['reach', c.reach.worst], ['through', c.through.worst], ['slide', c.slide.worst], ['sunk', c.sunk.worst]] as const) if (v > worst[k][0]) worst[k] = [v, `${text} at ${v === c.through.worst ? c.through.frame - q.hit! : 0}`];
    if (c.miss.least < worst.miss[0]) worst.miss = [c.miss.least, text];
  }
  check('at the frame of a hit the fist, foot or head is on the skin', worst.reach[0] < 0.06, `${n} pairs, worst ${cm(worst.reach[0])} (${worst.reach[1]})`);
  check('no limb goes through a body before or after', worst.through[0] < 0.075, `worst ${cm(worst.through[0])} (${worst.through[1]})`);
  check('a miss misses, but not by much', worst.miss[0] > 0.02, `least room ${cm(worst.miss[0])} (${worst.miss[1]})`);
  check('a foot that stands does not slide', worst.slide[0] < 0.004, `worst ${cm(worst.slide[0])} (${worst.slide[1]})`);
  check('nobody sinks into the ground', worst.sunk[0] < 0.01, `worst ${cm(worst.sunk[0])} (${worst.sunk[1]})`);
}
// ---- whole fights
{
  const styles = ['street', 'boxing', 'martial', 'hero', 'mass'];
  const seeds = 20;
  const w = { reach: 0, through: 0, crowd: 0, slide: 0, jump: 0, sunk: -9 };
  const where: Record<string, string> = {};
  let [short, long, ended, fast, total, beats] = [99, 0, 0, 0, 0, 0];
  for (const style of styles) for (let seed = 1; seed <= seeds; seed++) {
    const [a, b] = pair(2, { seed });
    const winner = seed % 2 ? 'a' : 'b';
    const o: FightOptions = { style, from: 0, seconds: 10, seed, winner, mood: seed % 3 ? 'serious' : 'comic' };
    const t0 = performance.now();
    const r = fight(a, b, o);
    fast = Math.max(fast, performance.now() - t0);
    const held = r.beats.filter((q) => q.move && (moveOf(q.move).holds || q.answer === 'catch' || q.answer === 'taken down'));
    const c = measure(r.a, r.b, r.hits, 0, r.end + 10, (f) => held.some((q) => f >= q.frame && f <= q.end));
    for (const k of ['reach', 'through', 'crowd', 'slide', 'jump', 'sunk'] as const) if (c[k].worst > w[k]) { w[k] = c[k].worst; where[k] = `${style} seed ${seed} frame ${c[k].frame}`; }
    total++;
    beats += r.beats.length;
    short = Math.min(short, r.end / 30);
    long = Math.max(long, r.end / 30);
    if ((winner === 'a' ? r.b : r.a).down && !(winner === 'a' ? r.a : r.b).down) ended++;
  }
  check('whole fights: blows arrive', w.reach < 0.1, `${total} fights, ${beats} beats, worst ${cm(w.reach)} (${where.reach})`);
  check('whole fights: limbs stay outside', w.through < 0.075, `worst ${cm(w.through)} (${where.through})`);
  check('whole fights: heads and bodies keep apart', w.crowd < 0.18, `worst ${cm(w.crowd)} (${where.crowd})`);
  check('whole fights: standing feet do not slide', w.slide < 0.004, `worst ${cm(w.slide)} (${where.slide})`);
  check('whole fights: no jumps', w.jump < 1.05, `fastest joint ${cm(w.jump)} per frame (${where.jump})`);
  check('whole fights: nobody in the ground', w.sunk < 0.01, `worst ${cm(w.sunk)} (${where.sunk})`);
  check('the one who should win stands, the other one lies', ended === total, `${ended} of ${total}`);
  check('a fight of 10 seconds takes about that', short > 7.5 && long < 14.5, `${short.toFixed(1)} to ${long.toFixed(1)} s`);
  check('writing a fight is quick', fast < 400, `slowest ${fast.toFixed(0)} ms`);
}
// ---- pure
{
  const [a, b] = pair();
  const r = fight(a, b, { from: 12, style: 'martial', seconds: 8, seed: 4 });
  const frames = Array.from({ length: r.end + 30 }, (_, i) => i);
  const there = frames.map((f) => JSON.stringify([a.pose(f), b.pose(f)]));
  const [c, d] = pair();
  fight(c, d, { from: 12, style: 'martial', seconds: 8, seed: broken === 'pure' ? 5 : 4 });
  const wrong = [...frames].sort((x, y) => ((x * 7919) % 997) - ((y * 7919) % 997)).filter((f) => JSON.stringify([c.pose(f), d.pose(f)]) !== there[f]).length;
  check('a fight is the same in any order of frames', wrong === 0, `${wrong} of ${frames.length} frames differ`);
}
// ---- the actor before and after
{
  const [a, b] = pair(2.4);
  const go = a.walkTo([-0.8, 0], 0);
  const r = fight(a, b, { from: go + 4, beats: ['a jab > b block', 'b hook > a duck', 'a cross > b stagger'] });
  const end = a.walkTo([-2.4, 0.4], r.end + 16);
  let [jump, slide] = [0, 0];
  for (let f = 1; f < end + 20; f++) {
    const [p, q] = [a.pose(f - 1), a.pose(f)];
    if (f < go + 8 || f > r.end - 6) joints(p).forEach((v, i) => (jump = Math.max(jump, dist(v, joints(q)[i]))));
    for (const k of ['footL', 'footR'] as const) if (p[k].planted && q[k].planted) slide = Math.max(slide, Math.min(dist(p[k].toe, q[k].toe), dist(p[k].ankle, q[k].ankle)));
  }
  check('into a fight and out of it without a jump', jump < 0.26 && slide < 0.004 && dist(a.rootAt(end + 10), [-2.4, 0, 0.4]) < 0.02 && !a.problems.length, `fastest joint ${cm(jump)}, feet ${cm(slide)}, ${a.problems.join(' ') || 'no problems'}`);
}
// ---- people of other sizes
{
  let worst = 0;
  let what = '';
  for (const build of [{ hip: 0.5, leg: 0.26, torso: 0.4, shoulder: 0.33, arm: 0.21, head: 0.28 }, { waist: 0.27, depth: 0.2 }, { hip: 0.8, leg: 0.41, torso: 0.56, shoulder: 0.48, arm: 0.31 }]) for (const m of allMoves().filter((q) => !q.holds)) {
    const [a, b] = pair(1.4, { build });
    const r = fight(a, b, { from: 0, beats: [`a ${m.name}`, `b ${m.name}`] });
    const c = measure(r.a, r.b, r.hits, 0, 1);
    if (c.reach.worst > worst) { worst = c.reach.worst; what = `${m.name} ${JSON.stringify(build).slice(0, 30)}`; }
  }
  check('a child, a wide man and a tall one are hit where they are', worst < 0.16, `worst ${cm(worst)} (${what})`);
}
// ---- words
{
  const say = (f: () => unknown) => { try { f(); return ''; } catch (e) { return String(e); } };
  const run = (...beats: string[]) => { const [a, b] = pair(); return fight(a, b, { from: 0, beats }); };
  const r = run('a jab', 'b blocks', 'b hook > a ducks', 'a uppercut!! b flies');
  check('beats are read as people write them', r.beats.length === 3 && r.beats[0].answer === 'block' && r.beats[1].answer === 'duck' && r.beats[2].answer === 'fly' && r.beats[2].power === 1, r.script.join(' | '));
  const again = run(...r.script);
  check('a script that comes out can go in again', again.script.join() === r.script.join() && again.end === r.end, again.script.join(' | '));
  const bad = say(() => run('a jabb > b ducks'));
  check('an unknown word is explained', bad.includes('jab') && bad.includes('Beat 1'), bad.split('\n')[0]);
  check('a beat without a name is explained', say(() => run('jab')).includes('begin with who'), say(() => run('jab')).slice(0, 90));
  const all = fightWords();
  let lost = '';
  for (const w of [...all.moves.map((m) => `a ${m}`), ...all.answers.map((m) => `a jab > b ${m}`), ...all.alone.map((m) => `a ${m}`)]) { const e = say(() => run(w)); if (e) lost += `${w}: ${e.slice(0, 80)} `; }
  check('every move, answer and act can be written', !lost, lost || `${all.moves.length} moves, ${all.answers.length} answers, ${all.alone.length} acts`);
  check('hits have a place, a direction of length 1 and a power', r.hits.every((h) => h.at.every(Number.isFinite) && Math.abs(len(h.dir) - 1) < 1e-6 && h.power > 0 && h.power <= 1 && Number.isInteger(h.frame)), `${r.hits.length} hits`);
}
// ---- walls and tables
{
  const [a, b] = pair(1.4);
  const r = fight(a, b, { from: 0, place: { walls: [{ at: [2.6, 0, 0], facing: [-1, 0, 0] }] }, beats: ['a front kick!! > b wall'] });
  let inside = 0;
  for (let f = 0; f < r.end; f++) inside = Math.max(inside, ...joints(b.pose(f)).map((v) => v[0] - 2.6), b.pose(f).headCenter[0] + b.build.head - 2.68);
  const crash = r.hits.find((h) => h.kind === 'crash');
  check('thrown against a wall, not into it', !!crash && Math.abs(crash.at[0] - 2.6) < 0.06 && inside < 0.02, `contact ${crash?.at[0].toFixed(2)}, ${cm(inside)} inside`);
  const [c, d] = pair(1.4);
  const t = fight(c, d, { from: 0, place: { tables: [{ at: [2.4, 0, 0], height: 0.6 }] }, beats: ['a uppercut!! > b table'] });
  const on = t.hits.find((h) => h.kind === 'crash')!;
  check('through a table at the frame of the crash', !!on && Math.abs(d.pose(on.frame).hips[1] - 0.6 - 0.12) < 0.04 && dist(d.pose(t.end).hips, [2.4, 0.12, 0]) < 0.15, `hips ${cm(d.pose(on.frame).hips[1])} high on the hit`);
}
// ---- a move from somewhere else plugs in
{
  defineMove('poke', { styles: ['test'], distance: 0.9, frames: { wind: 6, recover: 6 }, zone: 'head', direction: [0, 0, 1], power: 0.3, kind: 'blade', answers: { hit: ['flinch'], avoid: ['back'] }, perform: (a, _b, t, c) => { a.hand('front', t, c.hit, c.at).go(t, c.hit, [c.at[0] - c.dir[0] * 0.5, c.at[2] - c.dir[2] * 0.5]); } });
  const [a, b] = pair(1.2);
  const [x, y] = [new Fighter(a, 0, { name: 'a' }), new Fighter(b, 0, { name: 'b', lead: 'R' })];
  x.foe = y; y.foe = x;
  const r = exchange(x, y, moveOf('poke'), 4);
  check('a move of another folder is played and recorded', r.hit.kind === 'blade' && r.hit.frame === 10 && dist(r.hit.at, headSpot(y, 10, dirTo(x, y, 10))) < 0.05, `${r.hit.kind} at frame ${r.hit.frame}`);
  void bodySpot; void sub; void allActs; void allAnswers;
}
console.log(failed ? `\n${failed} checks of fights failed` : '\nAll checks of fights passed');
process.exit(failed ? 1 : 0);
