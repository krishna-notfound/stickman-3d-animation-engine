/** Checks of fights with weapons. Run with `npm test`. `BREAK=meet|cut|through|grip|past|feet|pure|effects` breaks one rule on purpose. */
import '../src/engine/fight/all.ts';
import { actor, type Actor, type Pose } from '../src/engine/actor.ts';
import { measureBlades } from '../src/engine/fight/blades/check.ts';
import { Tool } from '../src/engine/fight/blades/tool.ts';
import { defineWeapon, weaponNames, weaponOf, weaponShape } from '../src/engine/fight/blades/weapons.ts';
import { depthIn, measure } from '../src/engine/fight/check.ts';
import { drawEffects, EFFECT_COLORS } from '../src/engine/fight/effects/draw.ts';
import { Flat } from '../src/engine/fight/effects/flat.ts';
import { mob } from '../src/engine/fight/mob.ts';
import { allMoves, findAct } from '../src/engine/fight/moves.ts';
import { fight, type FightOptions } from '../src/engine/fight/script.ts';
import { add, clamp, dist, dot, len, mul, sub, type Vec3 } from '../src/engine/math.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
const broken = process.env.BREAK;
type Loose = { solve: (p: Pose, t: number) => { at: Vec3; y: Vec3; x: Vec3 }; clear: (at: Vec3, y: Vec3) => Vec3; beside: (at: Vec3, y: Vec3) => Vec3; keepOff: () => boolean };
const P = Tool.prototype as unknown as Loose;
if (broken === 'meet') { const v = P.solve; P.solve = function (p, t) { const s = v.call(this, p, t); return (this as unknown as Tool).owner.name === 'b' ? { ...s, y: [s.y[0], s.y[1] * 0.7, s.y[2] + 0.3].map((x) => x) as Vec3 } : s; }; }
if (broken === 'cut') P.clear = (_at, y) => y;
if (broken === 'through') { P.beside = (_at, y) => y; P.keepOff = () => false; }
if (broken === 'past') { const v = Tool.prototype.fly; Tool.prototype.fly = function (a, b, c, o) { return v.call(this, a, b, c, { ...o, aside: undefined }); }; }
if (broken === 'grip') { const v = P.solve; P.solve = function (p, t) { const s = v.call(this, p, t); return { ...s, at: [s.at[0], s.at[1] + 0.03, s.at[2]] }; }; }
const pair = (gap = 2, seed = 1): [Actor, Actor] => [actor({ at: [-gap / 2, 0], facing: Math.PI / 2, seed }), actor({ at: [gap / 2, 0], facing: -Math.PI / 2, seed: seed + 5 })];
if (broken === 'feet') { const { Fighter } = await import('../src/engine/fight/rig.ts'); const v = Fighter.prototype.footAt; Fighter.prototype.footAt = function (h, t) { const f = v.call(this, h, t); return { ...f, p: [f.p[0] + Math.sin(t) * 0.01, f.p[1], f.p[2]] }; }; }

// ---- every move with every answer, with the weapons it is made for
{
  const worst = { meet: [0, ''], cut: [-9, ''], blunt: [-9, ''], self: [-9, ''], grip: [0, ''], slide: [0, ''] } as Record<string, [number, string]>;
  const up = (k: string, v: number, text: string) => { if (v > worst[k][0]) worst[k] = [v, text]; };
  const sort: Record<string, string> = { sword: 'talwar', mace: 'mace', dagger: 'dagger', staff: 'staff', spear: 'spear', whip: 'whip', bow: 'bow' };
  let n = 0;
  for (const m of allMoves().filter((q) => q.with)) for (const kind of m.with!) for (const ans of new Set([...m.answers.hit, ...m.answers.avoid])) {
    const [a, b] = pair(m.distance > 3 ? 4.5 : 2);
    const text = m.holds ? `a ${m.name}` : `a ${m.name} > b ${ans}`;
    const r = fight(a, b, { from: 0, weapons: [sort[kind], 'sword and shield'], beats: [text] });
    const w = measureBlades([r.a, r.b], r.arms, r.hits, 0, r.end + 16);
    const c = measure(r.a, r.b, [], 0, r.end + 16);
    n++;
    for (const k of ['meet', 'cut', 'blunt', 'self', 'grip'] as const) up(k, w[k].worst, `${kind}: ${text} at ${w[k].frame - (r.beats[0].hit ?? 0)}`);
    up('slide', c.slide.worst, `${kind}: ${text}`);
  }
  check('at the frame of a clash the weapons touch, at the point of the hit', worst.meet[0] < 0.03, `${n} pairs, worst ${cm(worst.meet[0])} (${worst.meet[1]})`);
  check('nobody is cut: a sharp blade stays outside of the other one', worst.cut[0] < 0, `nearest ${cm(-worst.cut[0])} (${worst.cut[1]})`);
  check('blunt things touch, and do not go in', worst.blunt[0] < 0.03, `${cm(worst.blunt[0])} (${worst.blunt[1]})`);
  check('a weapon stays outside of the one who holds it', worst.self[0] < 0.03, `${cm(worst.self[0])} (${worst.self[1]})`);
  check('hand and weapon do not part', worst.grip[0] < 1e-6, `${cm(worst.grip[0])} (${worst.grip[1]})`);
  check('feet stand still under all this', worst.slide[0] < 0.004, `${cm(worst.slide[0])} (${worst.slide[1]})`);
}
// ---- whole fights, many seeds and weapons
{
  const sets: [string, string][] = [['sword', 'talwar'], ['katana', 'katana'], ['sword and shield', 'mace'], ['staff', 'staff'], ['spear', 'sword and long shield'], ['dagger', 'umbrella'], ['frying pan', 'broom'], ['whip', 'sword'], ['bow', 'sword and shield'], ['axe', 'chair']];
  const w: Record<string, number> = { meet: 0, cut: -9, blunt: -9, self: -9, grip: 0, second: 0, wrist: 0, slide: 0, jump: 0, sunk: -9 };
  const where: Record<string, string> = {};
  let [n, through, short, long, ended, slow, frames] = [0, 0, 99, 0, 0, 0, 0];
  const passes: string[] = [];
  const seeds = 6;
  for (const weapons of sets) for (let seed = 1; seed <= seeds; seed++) {
    const [a, b] = pair(weapons.includes('bow') ? 5 : 2, seed);
    const winner = seed % 2 ? 'a' : 'b';
    const o: FightOptions = { style: 'sword', weapons, from: 0, seconds: seed % 3 ? 20 : 11, seed, winner, mood: seed % 4 ? 'serious' : 'comic' };
    const t0 = performance.now();
    const r = fight(a, b, o);
    slow = Math.max(slow, performance.now() - t0);
    const m = measureBlades([r.a, r.b], r.arms, r.hits, 0, r.end + 16);
    const c = measure(r.a, r.b, [], 0, r.end + 16);
    const all: Record<string, { worst: number; frame: number }> = { ...m, through: undefined as never, slide: c.slide, jump: c.jump, sunk: c.sunk };
    for (const k of Object.keys(w)) if (all[k].worst > w[k]) { w[k] = all[k].worst; where[k] = `${weapons.join(' against ')}, seed ${seed}, frame ${all[k].frame}`; }
    through += m.through.count;
    if (m.through.count) passes.push(`${weapons.join('/')} ${seed}: ${m.through.frames.join(' ')}`);
    n++;
    frames += r.end;
    const s = r.end / 30 - o.seconds!;
    short = Math.min(short, s);
    long = Math.max(long, s);
    const [win, lose] = winner === 'a' ? [r.a, r.b] : [r.b, r.a];
    if (!win.down && lose.down) ended++;
  }
  check('whole fights: blades meet', w.meet < 0.05, `${n} fights, worst ${cm(w.meet)} (${where.meet})`);
  check('whole fights: nobody is cut', w.cut < 0, `nearest ${cm(-w.cut)} (${where.cut})`);
  check('whole fights: blunt things and the own body', w.blunt < 0.03 && w.self < 0.03, `${cm(w.blunt)} (${where.blunt}), ${cm(w.self)} (${where.self})`);
  check('whole fights: weapons do not pass through each other', through / (frames / 600) < 0.6, `${through} times in ${(frames / 1800).toFixed(0)} minutes (${passes.slice(0, 5).join('; ')})`);
  check('whole fights: the hand holds on, the second one too', w.grip < 1e-6 && w.second < 0.17, `${cm(w.grip)}, second hand ${cm(w.second)} (${where.second})`);
  check('whole fights: no wrist is broken', w.wrist < 160, `most ${w.wrist.toFixed(0)} degrees (${where.wrist})`);
  check('whole fights: feet, jumps, ground', w.slide < 0.004 && w.jump < 1.05 && w.sunk < 0.01, `slide ${cm(w.slide)} (${where.slide}), fastest ${cm(w.jump)} (${where.jump}), ${cm(w.sunk)} (${where.sunk})`);
  check('the one who should win stands, the other one gives up', ended === n, `${ended} of ${n}`);
  check('they last about as long as asked', short > -2.6 && long < 2.6, `${short.toFixed(1)} to ${long.toFixed(1)} s off`);
  check('writing a duel does not take long', slow < 2500, `slowest ${slow.toFixed(0)} ms`);
}
/** How far the second hand is from the shaft, over every frame on which it is said to hold. */
function secondHand(weapon: string, seed: number): { held: number; worst: number; frame: number } {
  const a = actor({ at: [-1, 0], facing: Math.PI / 2, seed });
  const b = actor({ at: [1, 0], facing: -Math.PI / 2, seed: seed + 5 });
  const r = fight(a, b, { from: 0, style: 'sword', weapons: [weapon, weapon], seed, seconds: 16, winner: seed % 2 ? 'a' : 'b' });
  const m = { held: 0, worst: 0, frame: 0 };
  for (const t of r.arms) {
    for (let f = 0; f <= r.end + 20; f++) {
      if (t.owner.held && f > t.owner.held.until) break;
      const own = t.owner.actor.pose(f);
      const hand = (t.hand === 'L' ? own.armR : own.armL).end;
      if (t.heldByBoth(f) < 0.99) continue;
      const s = t.at(f);
      const along = clamp(dot(sub(hand, s.at), s.y), -t.weapon.end, t.weapon.long);
      const d = dist(hand, add(s.at, mul(s.y, along)));
      m.held++;
      if (d > m.worst) { m.worst = d; m.frame = f; }
    }
  }
  return m;
}
// ---- the second hand of a long grip, on every frame: on the shaft, or open
{
  let [n, held, worst, where] = [0, 0, 0, ''];
  for (const w of ['staff', 'broom', 'spear', 'katana']) for (let seed = 1; seed <= 4; seed++) { const m = secondHand(w, seed); n++; held += m.held; if (m.worst > worst) [worst, where] = [m.worst, `${w} ${seed} at ${m.frame}`]; }
  check('the second hand lies on the shaft or lets go', worst < 0.006 && held > n * 400, `${n} fights, ${held} frames held with both, worst ${cm(worst)} (${where})`);
}
// ---- pure
{
  const make = (seed: number) => { const [a, b] = pair(); return { a, b, r: fight(a, b, { style: 'sword', from: 8, seconds: 14, seed }) }; };
  const seen = (q: ReturnType<typeof make>, f: number) => JSON.stringify([q.a.pose(f), q.b.pose(f), q.r.arms.map((t) => [t.at(f), t.trail(f)])]);
  const x = make(4);
  const frames = Array.from({ length: Math.floor((x.r.end + 20) / 3) }, (_, i) => i * 3);
  const there = frames.map((f) => seen(x, f));
  const y = make(broken === 'pure' ? 5 : 4);
  const wrong = frames.map((f, i) => ({ f, i })).sort((p, q) => ((p.f * 7919) % 997) - ((q.f * 7919) % 997)).filter(({ f, i }) => seen(y, f) !== there[i]).length;
  check('the same in any order of frames, blades and trails too', wrong === 0, `${wrong} of ${frames.length} frames differ`);
}
// ---- losing, sticking, finding, giving up
{
  const [a, b] = pair();
  const r = fight(a, b, { from: 0, weapons: ['sword', 'talwar'], beats: ['a cut > b disarmed', 'b picks it up', 'b cut > a parry', 'a overhead cut > b disarmed', 'a threatens', 'b gives up'] });
  const t = r.arms.find((q) => q.weapon.name === 'talwar')!;
  const h = r.hits[0].frame;
  let far = 0;
  for (let f = h - 6; f < h + 26; f += 0.5) far = Math.max(far, dist(t.tip(f), t.tip(f + 0.5)));
  const later = r.beats[1].frame - 1;
  const stuck = t.at(later);
  const tip = t.tip(later);
  check('a lost sword leaves the hand without a jump and sticks in the ground', !t.inHand(h + 5) && Math.abs(tip[1] + 0.09) < 0.01 && stuck.y[1] < -0.85 && far < 0.75, `tip ${cm(-tip[1])} deep, fastest ${cm(far * 2)} per frame`);
  // On its way it passes beside its owner, whatever knocked it away.
  let inside = -9;
  let which = '';
  for (const m of ['cut', 'backhand cut', 'overhead cut', 'rising cut', 'rising backhand', 'middle cut', 'low cut']) for (const how of ['disarmed']) {
    const [c, d] = pair();
    const q = fight(c, d, { from: 0, weapons: ['sword', 'talwar'], beats: [`a ${m} > b ${how}`, 'a low cut > b hop'] });
    const w = q.arms.find((x) => x.weapon.name === 'talwar')!;
    for (let f = q.hits[0].frame + 3; f < q.hits[0].frame + 26; f += 0.5) for (const p of [d.pose(f), c.pose(f)]) { const s = w.at(f); const deep = depthIn(p, { name: 'blade', a: [s.at[0] - s.y[0] * 0.1, s.at[1] - s.y[1] * 0.1, s.at[2] - s.y[2] * 0.1], b: w.tip(f), r: 0 }); if (deep > inside) { inside = deep; which = `${m}, ${f - q.hits[0].frame} frames after`; } }
  }
  check('a lost sword flies past its owner, not through', inside < 0.01, `${cm(inside)} inside (${which})`);
  const again = r.beats[2];
  check('picked up, it is held again', t.inHand(again.frame) && t.owner === r.b && r.beats[1].text === 'b picks it up', `in the hand at frame ${again.frame}`);
  const end = r.beats[4].end;
  const s = r.arms[0].tip(end);
  const room = dist(s, r.b.bodyAt(end, 0.62));
  check('at the end the point stands before the chest and does not touch it', room > 0.05 && room < 0.35 && r.b.down, `${cm(room)} from the middle of the chest`);
}
// ---- arrows
{
  const go = (answer: string) => { const [a, b] = pair(5); return fight(a, b, { from: 0, weapons: ['bow', 'sword and shield'], beats: [`a shoot > b ${answer}`] }); };
  const r = go('block');
  const h = r.beats[0].hit!;
  const [arrow, shield] = [r.arms.find((t) => t.weapon.as === 'arrow')!, r.arms.find((t) => t.weapon.as === 'shield')!];
  const rel = (f: number) => { const [p, q] = [arrow.tip(f), shield.at(f)]; const v = sub(p, q.at); return [dot(v, q.x), dot(v, q.y)]; };
  const [u, v] = [rel(h + 1), rel(h + 12)];
  check('an arrow sticks in the shield and goes with it', Math.hypot(...u) < 0.24 && Math.hypot(u[0] - v[0], u[1] - v[1]) < 0.05, `${cm(Math.hypot(...u))} from the middle of the shield`);
  const before = dist(arrow.tip(h - 2), arrow.tip(h - 1));
  check('it flies fast and leaves from the string', before > 0.3 && dist(arrow.at(r.hits[0].frame - 1).at, r.a.body(r.hits[0].frame - 1).armR.end) < 0.03, `${cm(before)} per frame`);
  const d = go('duck');
  const ar = d.arms.find((t) => t.weapon.as === 'arrow')!;
  let near = 9;
  for (let f = d.hits[0].frame; f < d.hits[0].frame + 60; f += 0.25) { const p = d.b.body(f); near = Math.min(near, dist(ar.tip(f), p.headCenter) - p.build.head); }
  check('a missed arrow flies over the head and into the ground', near > 0.02 && ar.tip(d.end + 60)[1] < 0.03, `${cm(near)} over the head`);
}
// ---- one with a staff against many with weapons
{
  const w = { cut: -9, meet: 0, slide: 0, grip: 0 };
  const where: Record<string, string> = {};
  let [n, stands, stops] = [0, 0, 0];
  for (const weapons of [{ hero: 'staff', foes: ['sword', 'stick', 'talwar', 'mace'] }, { hero: 'katana', foes: ['sword', 'staff'] }]) for (let seed = 1; seed <= 4; seed++) {
    const hero = actor({ at: [0, 0], facing: 0.3, seed });
    const foes = Array.from({ length: 4 }, (_, i) => actor({ at: [(i % 2 ? -1 : 1) * (4 + i * 0.6), -0.6 * (i % 3) + 0.2], facing: i % 2 ? Math.PI / 2 : -Math.PI / 2, seed: i + 2 }));
    const r = mob(hero, foes, { from: 0, seconds: 15, seed, weapons });
    const m = measureBlades([r.hero, ...r.foes], r.arms, r.hits, 0, r.end);
    for (const k of ['cut', 'meet', 'grip'] as const) if (m[k].worst > w[k]) { w[k] = m[k].worst; where[k] = `${weapons.hero}, seed ${seed}, frame ${m[k].frame}`; }
    for (const f of r.foes) w.slide = Math.max(w.slide, measure(r.hero, f, [], 0, r.end).slide.worst);
    n++;
    if (!r.hero.down && r.foes.every((f) => f.down)) stands++;
    stops += r.beats.filter((q) => q.text.includes('stops')).length;
  }
  check('one against four with weapons: nobody is cut, blades meet, feet stand', w.cut < 0.01 && w.meet < 0.05 && w.slide < 0.004 && w.grip < 1e-6, `nearest ${cm(-w.cut)} (${where.cut}), clash ${cm(w.meet)} (${where.meet})`);
  check('one against four with weapons: he stands at the end', stands === n && stops > 0, `${stands} of ${n}, two at once stopped ${stops} times`);
}
// ---- words and things
{
  const say = (f: () => unknown) => { try { f(); return ''; } catch (e) { return String(e); } };
  const run = (weapons: FightOptions['weapons'], ...beats: string[]) => { const [a, b] = pair(); return fight(a, b, { from: 0, weapons, beats }); };
  check('a wrong weapon is explained', say(() => run('swrod', 'a cut')).includes('Did you mean "sword"'), say(() => run('swrod', 'a cut')).slice(0, 80));
  const r = run(undefined, 'a cut > b parry');
  check('whoever has to cut is given a sword', r.arms.length === 2 && r.hits[0].kind === 'clash', `${r.arms.map((t) => t.weapon.name).join(' and ')}`);
  let lost = '';
  for (const n of ['draws', 'sheathes', 'high guard', 'low guard', 'back guard', 'middle guard', 'spins it', 'rests it on the shoulder', 'leans on it', 'salutes', 'changes hands', 'throws and catches it', 'picks it up', 'threatens']) { if (!findAct(n)) lost += `${n} `; const e = say(() => run(['katana', 'sword'], `a ${n}`, 'a cut > b parry')); if (e) lost += `${n}: ${e.slice(0, 90)} `; }
  check('every act with a weapon can be written', !lost, lost || '14 acts');
  defineWeapon('ladle', { as: 'mace', long: 0.45, end: 0.1, blunt: true, thick: 0.03, color: '#c9d3df', sculpt: (s, c) => { s.tube([[0, -0.09, 0], [0, 0.34, 0]], 0.012, { color: c.color }); s.ball([0.02, 0.4, 0], [0.06, 0.045, 0.06], { color: c.color, shine: 0.8 }); } });
  const l = run(['ladle', 'frying pan'], 'a overhead cut > b parry', 'b mace swing > a spin');
  check('a new weapon is a few lines', l.hits[0].kind === 'clash' && l.hits[1].kind === 'slam', `${l.hits.map((h) => h.kind).join(' ')}`);
  let odd = '';
  for (const n of weaponNames()) { const w = weaponOf(n); const s = weaponShape(w); const e = s.extent(); if (s.empty || (w.as !== 'bow' && (Math.abs(e.high - w.long) > 0.05 || Math.abs(e.low + w.end) > 0.05))) odd += `${n} ${e.low.toFixed(2)} to ${e.high.toFixed(2)}, said ${-w.end} to ${w.long}. `; }
  check('weapons are as long as they say', !odd, odd || `${weaponNames().length} weapons`);
}
// ---- effects
{
  const [a, b] = pair();
  const r = fight(a, b, { from: 0, style: 'sword', seconds: 14, seed: 2 });
  const draw = (f: number) => { const d = new Flat().begin([0, 1.4, 6], [0, 0.9, 0], 0.75); drawEffects(d, r, broken === 'effects' ? f + (f % 2 ? performance.now() % 3 : 0) : f, EFFECT_COLORS); return JSON.stringify(d); };
  const frames = Array.from({ length: r.end }, (_, i) => i);
  const first = frames.map(draw);
  const t0 = performance.now();
  const wrong = [...frames].reverse().filter((f) => draw(f) !== first[f]).length;
  const each = (performance.now() - t0) / frames.length;
  const clash = r.hits.find((h) => h.kind === 'clash')!;
  const busy = (f: number) => first[f].length;
  check('effects are the same in any order, and there when something happens', wrong === 0 && busy(clash.frame + 1) > busy(clash.frame - 12) + 500, `${wrong} differ, ${each.toFixed(2)} ms per frame`);
  void len;
}
console.log(failed ? `\n${failed} checks of weapons failed` : '\nAll checks of weapons passed');
process.exit(failed ? 1 : 0);
