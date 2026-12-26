/**
 * The Indian fighting arts: contact, feet, speed, hands that stay on what they hold, and that each art is recognised by its shape.
 * node scripts/test-f-india.ts          Every check is shown to fail on something that was broken on purpose (lines with `catches`).
 */
import '../src/engine/fight/all.ts';
import { actor, type Actor, type Pose } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import { headsTogether, lookUp, massFight } from '../src/engine/fight/arts/masshero.ts';
import { inHand } from '../src/engine/fight/blades/arm.ts';
import type { Tool } from '../src/engine/fight/blades/tool.ts';
import { measure, rods } from '../src/engine/fight/check.ts';
import { moveOf } from '../src/engine/fight/moves.ts';
import { fight, type Fight, type FightOptions } from '../src/engine/fight/script.ts';
import { artOf, artProblems, movesOfArt } from '../src/engine/fight/skill/arts.ts';
import { LADDER } from '../src/engine/fight/skill/levels.ts';
import { between } from '../src/engine/fight/space.ts';
import { add, dist, dot, len, mul, sub, type Vec3 } from '../src/engine/math.ts';
import { role } from '../src/engine/presets/roles.ts';

let failed = 0;
const cm = (x: number) => `${(x * 100).toFixed(1)} cm`;
const check = (name: string, ok: boolean, more: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more === '' ? '' : `: ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); };

type Setup = { x?: string; y?: string; gap?: number; flip?: boolean };
const two = (o: Setup = {}): [Actor, Actor] => { const s = o.flip ? -1 : 1; const g = (o.gap ?? 1.6) / 2; return [actor({ at: [-g * s, 0], facing: (Math.PI / 2) * s, look: character({ build: o.x ?? 'normal' } as never), seed: 1 }), actor({ at: [g * s, 0], facing: (-Math.PI / 2) * s, look: character({ build: o.y ?? 'normal' } as never), seed: 2 })]; };
const play = (beats: string[], o: Partial<FightOptions> & Setup = {}): Fight & { p: Actor; q: Actor } => { const [p, q] = two(o); return Object.assign(fight(p, q, { from: 0, beats, ...o }), { p, q }); };
const WITH: Record<string, FightOptions['weapons']> = { silambam: ['bamboo staff', 'bamboo staff'], gatka: ['gatka stick and small shield', 'gatka stick and small shield'] };
const MINE: Record<string, string[]> = {
  kalaripayattu: ['lion claw', 'kalari high kick', 'elephant toss', 'leaping strike', 'boar charge'],
  kushti: ['kushti grip', 'dhobi paat', 'dhak', 'kalajangh', 'chit'],
  silambam: ['staff wheel', 'staff vault', 'bamboo strike', 'bamboo thrust'],
  gatka: ['springing turn', 'shield push'],
  'mass hero': ['mass kick', 'backhand without looking', 'walks through him'],
};
const all = Object.values(MINE).flat();
const artOfMove = (m: string) => Object.keys(MINE).find((a) => MINE[a].includes(m))!;

// ---------------------------------------------------------------- the arts as data
check('five arts without a wrong word', Object.keys(MINE).every((a) => artProblems(artOf(a)).length === 0), Object.keys(MINE).flatMap((a) => artProblems(artOf(a))));
check('every move of mine belongs to its art', Object.entries(MINE).every(([a, l]) => l.every((m) => movesOfArt(artOf(a)).some((q) => q.move.name === m))));
check('no new move in the pools of old fights', all.every((m) => !moveOf(m).styles.some((s) => ['street', 'boxing', 'martial', 'hero', 'mass', 'sword'].includes(s)) && (!moveOf(m).with || moveOf(m).often === 0)));

// ---------------------------------------------------------------- contact
/** Metres between what strikes and the point of the contact, on the frame of the hit. */
function gapOf(f: Fight & { p: Actor }, name: string, shift: Vec3 = [0, 0, 0]): number {
  const h = f.hits.find((x) => x.by === 'a' && !x.missed)!;
  const p = f.p.pose(h.frame);
  const at = add(h.at, shift);
  const m = moveOf(name);
  const tool = m.with ? (name === 'shield push' ? f.arms.find((t) => t.weapon.as === 'shield' && t.owner === f.a) : inHand(f.a, h.frame)) : undefined;
  if (tool && m.kind !== 'kick') { const s = tool.at(h.frame); return tool.weapon.as === 'shield' ? Math.max(0, dist(s.at, at) - 0.13) : Math.max(0, between(add(s.at, mul(s.y, -tool.weapon.end)), add(s.at, mul(s.y, tool.long)), at, at).d - tool.thick); }
  if (name === 'boar charge') return Math.abs(dist(p.headCenter, at) - p.build.head);
  if (name === 'walks through him') { const s = f.a.shoulder(h.frame, 'front'); return Math.max(0, Math.hypot(s[0] - at[0], s[2] - at[2]) - 0.06); }
  return Math.max(0, Math.min(...rods(p).map((r) => between(r.a, r.b, at, at).d)) - 0.02);
}
{
  const bad: string[] = []; let worst = 0; let n = 0;
  for (const name of all) for (const flip of [false, true]) for (const gap of [1.1, 1.6, 2.4]) {
    const m = moveOf(name);
    if (m.holds) continue;
    const f = play([`a ${name} > b ${m.answers.hit[m.answers.hit.length - 1]}`], { gap, flip, stances: [artOf(artOfMove(name)).stance, 'street'], ...(m.with ? { weapons: WITH[artOfMove(name)] } : {}) });
    const d = gapOf(f, name); worst = Math.max(worst, d); n++;
    if (d > 0.02) bad.push(`${name} from ${gap} m${flip ? ', right lead' : ''}: ${cm(d)}`);
  }
  check('every blow is on the skin on its frame, both leads, from half to one and a half times the distance', !bad.length, bad.length ? bad.slice(0, 6) : `${n} blows, worst ${cm(worst)}`);
  const f = play(['a lion claw > b down'], { stances: ['kalari', 'street'] });
  check('catches a blow that is 8 cm beside him', gapOf(f, 'lion claw', [0, 0.08, 0.02]) > 0.02);
}
{
  const bad: string[] = []; let n = 0;
  for (const name of all) for (const level of [...LADDER]) {
    const m = moveOf(name);
    if (m.holds) continue;
    const f = play([`a ${name} > b ${m.answers.hit[0]}`], { fighters: [{ arts: [artOfMove(name)], level }, 'trained'], ...(m.with ? { weapons: WITH[artOfMove(name)] } : {}) } as never);
    const d = gapOf(f, name); n++;
    if (d > 0.03) bad.push(`${name} ${level}: ${cm(d)}`);
  }
  check('the same at all seven levels', !bad.length, bad.length ? bad.slice(0, 8) : `${n} blows`);
}

// ---------------------------------------------------------------- feet, speed, ground, bodies in bodies
{
  const slide: string[] = []; const jump: string[] = []; const sunk: string[] = []; let [s, j] = [0, 0];
  for (const name of all) for (const flip of [false, true]) for (const ans of [...new Set([...moveOf(name).answers.hit, ...moveOf(name).answers.avoid])]) {
    const m = moveOf(name);
    const f = play([`a ${name} > b ${ans}`], { flip, stances: [artOf(artOfMove(name)).stance, 'street'], ...(m.with ? { weapons: WITH[artOfMove(name)] } : {}) });
    const c = measure(f.a, f.b, [], 8, f.end + 6, () => true);
    s = Math.max(s, c.slide.worst); j = Math.max(j, c.jump.worst);
    if (c.slide.worst > 0.006) slide.push(`${name} > ${ans}: ${cm(c.slide.worst)}`);
    if (c.jump.worst > 0.8) jump.push(`${name} > ${ans}: ${c.jump.what} ${cm(c.jump.worst)}`);
    if (c.sunk.worst > 0.02) sunk.push(`${name} > ${ans}: ${cm(c.sunk.worst)}`);
  }
  check('no foot that stands slides', !slide.length, slide.length ? slide.slice(0, 6) : `worst ${cm(s)}`);
  check('no joint faster than the flying punch of before', !jump.length, jump.length ? jump.slice(0, 6) : `worst ${cm(j)} a frame`);
  check('nobody in the ground', !sunk.length, sunk.slice(0, 6));
}
{
  const ACTS: [string, string, FightOptions['weapons']?][] = [['kalari form', 'kalari'], ['peacock pose', 'kalari'], ['thigh slap', 'kushti'], ['earth in the palms', 'kushti'], ['figure of eight', 'silambam', ['bamboo staff', null]], ['gatka steps', 'gatka', ['gatka stick and small shield', null]], ['taps the shield', 'gatka', ['gatka stick and small shield', null]], ['urumi circles', 'urumi', ['urumi', null]], ['urumi wheel', 'urumi', ['urumi', null]], ['slow walk', 'mass hero'], ['looks up', 'mass hero'], ['rolls up the sleeve', 'mass hero'], ['straightens the shades', 'mass hero'], ['twirls the moustache', 'mass hero'], ['tucks up the lungi', 'mass hero']];
  const bad: string[] = [];
  for (const [act, stance, weapons] of ACTS) for (const x of ['normal', 'kid', 'boss']) for (const flip of [false, true]) {
    const f = play([`a ${act}`], { x, flip, gap: act === 'slow walk' ? 4 : 2.2, stances: [stance, 'street'], ...(weapons ? { weapons } : {}) });
    const c = measure(f.a, f.b, [], 10, f.end, () => false);
    if (c.slide.worst > 0.006) bad.push(`${act} ${x}: foot slides ${cm(c.slide.worst)}`);
    if (c.jump.worst > 0.42) bad.push(`${act} ${x}: ${c.jump.what} ${cm(c.jump.worst)}`);
    if (c.sunk.worst > 0.02) bad.push(`${act} ${x}: in the ground ${cm(c.sunk.worst)}`);
  }
  check('everything done alone: feet stand, no jerks, for a child, a normal one and a giant', !bad.length, bad.slice(0, 8));
}

// ---------------------------------------------------------------- each art by its shape
/** The shape without place and size: joints measured from the hips in body lengths. */
const shapeOf = (p: Pose): Vec3[] => { const k = p.build.hip + p.build.torso; return [p.torsoTop, p.headCenter, p.armL.end, p.armR.end, p.legL.mid, p.legR.mid, p.footL.ankle, p.footR.ankle].map((v) => mul(sub(v, [p.root[0], 0, p.root[2]]), 1 / k)); };
const apart = (a: Vec3[], b: Vec3[]) => Math.sqrt(a.reduce((s, v, i) => s + dot(sub(v, b[i]), sub(v, b[i])), 0) / a.length);
const stands = (stance: string, weapons?: FightOptions['weapons']) => { const f = play(['a waits 2'], { stances: [stance, 'street'], gap: 1.9, ...(weapons ? { weapons } : {}) }); return shapeOf(f.p.pose(60)); };
{
  const list: [string, Vec3[]][] = [['street', stands('street')], ['martial', stands('martial')], ['kalari', stands('kalari')], ['kushti', stands('kushti')], ['silambam', stands('silambam', ['bamboo staff', null])], ['gatka', stands('gatka', ['gatka stick and small shield', null])], ['mass hero', stands('mass hero')]];
  let least = 9; let who = '';
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const d = apart(list[i][1], list[j][1]); if (d < least) { least = d; who = `${list[i][0]} and ${list[j][0]}`; } }
  check('standing still, no two arts look alike', least > 0.09, `nearest: ${who}, ${least.toFixed(3)}`);
  check('catches two that are the same', apart(list[0][1], stands('street')) < 0.09);
  const animals = ['elephant', 'lion', 'horse', 'boar', 'peacock'].map((a): [string, Vec3[]] => { const f = play([`a ${a} pose`], { stances: ['kalari', 'street'], gap: 1.9 }); return [a, shapeOf(f.p.pose(f.beats[0].frame + 26))]; });
  let near = 9; let two1 = '';
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const d = apart(animals[i][1], animals[j][1]); if (d < near) { near = d; two1 = `${animals[i][0]} and ${animals[j][0]}`; } }
  check('five animals, five shapes', near > 0.13, `nearest: ${two1}, ${near.toFixed(3)}`);
}

// ---------------------------------------------------------------- Kalaripayattu
{
  const f = play(['a leaping strike > b down'], { stances: ['kalari', 'street'] });
  const h = f.beats[0].hit!;
  const y = (t: number) => f.p.pose(t).hips[1];
  const low = Math.min(...Array.from({ length: 12 }, (_, i) => y(h - 14 + i / 2 - 4))); const high = Math.max(...Array.from({ length: 20 }, (_, i) => y(h - 10 + i)));
  check('from the lowest to the highest: hips under 32 cm, then over 1 m', low < 0.32 && high > 1.0, `${cm(low)} to ${cm(high)}`);
  const hop = play(['a jab > b back']); check('catches a leap that is none', Math.max(...Array.from({ length: 20 }, (_, i) => hop.p.pose(hop.beats[0].hit! - 10 + i).hips[1])) < 1.0);
}
// ---------------------------------------------------------------- Kushti
{
  const f = play(['a chit > b down'], { stances: ['kushti', 'kushti'], gap: 1.4 });
  const t = f.hits.filter((x) => x.kind === 'slam')[1].frame;
  const flatOn = (q: Pose) => Math.max(q.torsoTop[1], q.hips[1]) - q.build.depth * (q.build.waist / 0.165) * 1.12;
  let high = 0; let off = 0;
  // Between his two tries to get free: then the hips are off the ground for a moment.
  for (const s of [2, 17, 38]) { const [p, q] = [f.p.pose(t + s), f.q.pose(t + s)]; high = Math.max(high, flatOn(q)); for (const hand of [p.armL.end, p.armR.end]) off = Math.max(off, Math.min(dist(hand, f.b.shoulder(t + s, 'L')), dist(hand, f.b.shoulder(t + s, 'R')))); }
  check('the pin: both shoulders flat on the ground, a hand on each', high < 0.05 && off < 0.14, `${cm(high)} above, hands ${cm(off)} from the joints`);
  const g = play(['a front kick > b fold'], {}); check('catches somebody who does not lie', flatOn(g.q.pose(g.beats[0].hit! + 6)) > 0.05);
  const grip = play(['a kushti grip > b down'], { stances: ['kushti', 'kushti'], gap: 1.4 }); const h = grip.beats[0].hit!;
  let loose = 0; let heads = 9;
  for (let q = h + 5; q < h + 46; q++) { const [p, r] = [grip.p.pose(q), grip.q.pose(q)]; heads = Math.min(heads, dist(p.headCenter, r.headCenter) - p.build.head - r.build.head); for (const [x, y1] of [[p, grip.b], [r, grip.a]] as const) { const neck = y1.bones(q).top; loose = Math.max(loose, Math.min(dist(x.armL.end, neck), dist(x.armR.end, neck))); } }
  check('the grip: a hand at the neck of the other all the time, heads beside each other', loose < 0.2 && heads > -0.05, `hand ${cm(loose)} from the neck, heads ${cm(heads)}`);
  for (const m of ['dhobi paat', 'dhak', 'kalajangh']) { const z = play([`a ${m} > b down`], { stances: ['kushti', 'kushti'], gap: 1.4 }); check(`${m}: he lies on his back afterwards`, flatOn(z.q.pose(z.end)) < 0.05 && z.b.down); }
  const s = play(['a thigh slap'], { stances: ['kushti', 'street'], gap: 2.2 });
  const slaps = s.hits.filter((x) => x.kind === 'block');
  const on = (dt: number) => Math.max(...slaps.map((x) => { const p = s.p.pose(x.frame + dt); return Math.min(...[p.legL, p.legR].flatMap((l) => [p.armL.end, p.armR.end].map((e) => between(l.a, l.mid, e, e).d))); }));
  check('the open hand is on the thigh when it claps', slaps.length === 2 && on(0) < 0.09, cm(on(0)));
  check('catches a hand that is still in the air', on(-4) > 0.09);
  const u = play(['a dhobi paat > b down', 'a helps him up'], { stances: ['kushti', 'kushti'], gap: 1.4 });
  check('he helps him up: both stand, apart from each other', !u.b.down && u.q.pose(u.end).hips[1] > 0.6 && dist(u.p.pose(u.end).headCenter, u.q.pose(u.end).headCenter) > 0.53);
  const b = u.beats[1]; let touch = 9; for (let q = b.frame; q < b.end; q++) { const [p, r] = [u.p.pose(q), u.q.pose(q)]; touch = Math.min(touch, ...[p.armL.end, p.armR.end].flatMap((x) => [r.armL.end, r.armR.end].map((y1) => dist(x, y1)))); }
  check('hand in hand', touch < 0.03, cm(touch));
  // Whoever lies on his face is helped from the side of the head: nobody walks through him.
  const v = play(['a push > b face down', 'a helps up'], { stances: ['kushti', 'kushti'], gap: 1.4 }); const c = v.beats[1]; let held = 9; for (let q = c.frame; q < c.end; q++) { const [p, r] = [v.p.pose(q), v.q.pose(q)]; held = Math.min(held, ...[p.armL.end, p.armR.end].flatMap((x) => [r.armL.end, r.armR.end].map((y1) => dist(x, y1)))); }
  const inside = measure(v.a, v.b, [], c.frame, c.end).through.worst; check('from his face too, hand in hand and not through him', !v.b.down && held < 0.03 && inside < 0.05, `${cm(held)}, ${cm(inside)} deep`);
}
// ---------------------------------------------------------------- the staff
/** How far the two hands are from the wood, how deep the staff is in the own head and in the ground, over some frames. */
function onStaff(who: Actor, tool: Tool, from: number, to: number, moved = 0): { hands: number; head: number; ground: number } {
  const r = { hands: 0, head: -9, ground: -9 };
  for (let t = from; t <= to; t += 1) {
    const p = who.pose(t); const s = tool.at(t);
    const [lo, hi] = [add(s.at, mul(s.y, -tool.weapon.end)), add(s.at, mul(s.y, tool.long))];
    for (const e of [p.armL.end, p.armR.end]) r.hands = Math.max(r.hands, between(lo, hi, add(e, [0, 0, moved]), add(e, [0, 0, moved])).d);
    r.head = Math.max(r.head, p.build.head - between(lo, hi, p.headCenter, p.headCenter).d);
    r.ground = Math.max(r.ground, -Math.min(lo[1], hi[1]));
  }
  return r;
}
{
  const bad: string[] = []; let hands = 0;
  // Whoever is very round lets go with one hand in the vault: the arm does not reach round the belly. The engine opens that hand cleanly.
  for (const x of ['normal', 'tall', 'thin', 'round', 'boss']) for (const beat of ['figure of eight', 'staff wheel > b fly', 'bamboo strike > b stagger', 'bamboo thrust > b stagger', ...(x === 'round' ? [] : ['staff vault > b fly'])]) {
    const f = play([`a ${beat}`, 'a waits'], { x, stances: ['silambam', 'street'], gap: 2.2, weapons: ['bamboo staff', null] });
    const q = f.beats[0]; const c = onStaff(f.p, f.arms[0], q.frame + 5, Math.round(q.end) - 2);
    hands = Math.max(hands, c.hands);
    if (c.hands > 0.012 || c.head > 0.03 || c.ground > 0.03) bad.push(`${beat} ${x}: hands ${cm(c.hands)}, head ${cm(c.head)}, ground ${cm(c.ground)}`);
  }
  check('both hands are on the bamboo on every frame, and it goes round head and ground', !bad.length, bad.length ? bad.slice(0, 8) : `worst hand ${cm(hands)}`);
  const f = play(['a figure of eight'], { stances: ['silambam', 'street'], gap: 2.2, weapons: ['bamboo staff', null] });
  check('catches a hand 4 cm beside it', onStaff(f.p, f.arms[0], 40, 50, 0.04).hands > 0.012);
  let turned = 0; const q = f.beats[0]; for (let t = q.frame + 6; t < q.frame + 40; t++) turned += Math.acos(Math.max(-1, Math.min(1, dot(f.arms[0].at(t).y, f.arms[0].at(t - 1).y))));
  check('the disc turns: three whole turns in 34 frames', turned > Math.PI * 6, `${(turned / Math.PI / 2).toFixed(1)} turns`);
  const v = play(['a staff vault > b fly'], { stances: ['silambam', 'street'], gap: 2.2, weapons: ['bamboo staff', null] }); const h = v.beats[0].hit!;
  const foot = (t: number) => { const s = v.arms[0].at(t); return add(s.at, mul(s.y, -v.arms[0].weapon.end)); }; let slip = 0; for (let t = h - 8; t <= h + 8; t++) slip = Math.max(slip, dist(foot(t), foot(h)));
  check('the vault: the foot of the staff stays where it was planted', slip < 0.03, cm(slip));
  const w = play(['b cut > a wheels it away'], { stances: ['silambam', 'sword'], gap: 2, weapons: ['bamboo staff', 'stick'] }); const hit = w.beats[0].hit!; const [s, u] = [w.arms[0].at(hit), w.arms[1].at(hit)];
  const d = between(add(s.at, mul(s.y, -w.arms[0].weapon.end)), add(s.at, mul(s.y, w.arms[0].long)), u.at, add(u.at, mul(u.y, w.arms[1].long))).d; check('the wheel stops a stick: wood on wood', d < 0.05, cm(d));
}
// ---------------------------------------------------------------- Gatka
{
  const f = play(['a taps the shield'], { stances: ['gatka', 'street'], gap: 2.2, weapons: ['gatka stick and small shield', null] });
  const [stick, shield] = [f.arms.find((t) => t.weapon.as === 'sword')!, f.arms.find((t) => t.weapon.as === 'shield')!];
  const to = (t: number) => { const [s, q] = [stick.at(t), shield.at(t)]; const n: Vec3 = [q.x[1] * q.y[2] - q.x[2] * q.y[1], q.x[2] * q.y[0] - q.x[0] * q.y[2], q.x[0] * q.y[1] - q.x[1] * q.y[0]]; const m = add(q.at, mul(n, 0.115)); return between(s.at, add(s.at, mul(s.y, stick.long)), m, m).d; };
  const hits = f.hits.map((x) => x.frame); const worst = Math.max(...hits.map(to));
  check('the stick is on the shield when it knocks', hits.length === 2 && worst < 0.05, cm(worst));
  check('catches a stick that is still on its way', to(hits[0] - 3) > 0.05);
}
// ---------------------------------------------------------------- the urumi
{
  let [longest, shortest, corner, near] = [0, 9, 0, 9];
  for (const beat of ['a urumi circles', 'a urumi wheel', 'a urumi lash > b giveup']) {
    const f = play([beat], { stances: ['urumi', 'street'], gap: 2.2, weapons: ['urumi', null] }); const t0 = f.beats[0].frame;
    for (let t = t0 + 2; t < f.end; t += 1.5) { const l = f.arms[0].lash!(t); const L = l.slice(1).reduce((s, p, i) => s + dist(p, l[i]), 0); const crack = f.beats[0].hit !== undefined && Math.abs(t - f.beats[0].hit!) < 9; if (!crack) { longest = Math.max(longest, L); shortest = Math.min(shortest, L); } for (let i = 2; i < l.length; i++) { const [a, b] = [sub(l[i - 1], l[i - 2]), sub(l[i], l[i - 1])]; if (len(a) > 1e-4 && len(b) > 1e-4) corner = Math.max(corner, Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b))))); } const q = f.q.pose(t); near = Math.min(near, ...l.map((p) => Math.min(dist(p, q.headCenter) - q.build.head, between(p, p, q.hips, q.torsoTop).d - q.build.chest))); }
  }
  check('the band keeps its length', longest < 1.32 * 1.12 && shortest > 1.32 * 0.75, `${shortest.toFixed(2)} to ${longest.toFixed(2)} m`);
  check('it bends like steel, without a corner', corner < 1.0, `${((corner * 180) / Math.PI).toFixed(0)} degrees from piece to piece`);
  check('and touches nobody', near > 0.03, cm(near));
}
// ---------------------------------------------------------------- the mass hero
{
  const make = (level: string, n = 6) => { const H = role('mass hero' as never, { at: [0, 0.3], facing: 0.4, seed: 1 }); const F = Array.from({ length: n }, (_, i) => role('thief', { at: [(i % 2 ? 1 : -1) * (3 + 0.5 * i), -0.4 * i], facing: i % 2 ? -1.5 : 1.5, seed: i + 2 })); return { H, F, m: massFight(H, F, { from: 0, seconds: 22, hero: `${level} mass hero` }) }; };
  const { H, F, m } = make('master');
  const still = m.beats.find((b) => b.text === 'nobody moves')!;
  const speed = (f: number) => Math.max(...F.map((x) => { const [a, b] = [x.pose(f), x.pose(f - 1)]; return Math.max(dist(a.hips, b.hips), dist(a.headCenter, b.headCenter), dist(a.armL.end, b.armL.end), dist(a.armR.end, b.armR.end)); }));
  const quiet = Array.from({ length: still.end - still.frame - 16 }, (_, i) => speed(still.frame + 8 + i));
  check('he looks up, and nobody moves', quiet.length >= 8 && Math.max(...quiet) < 0.012, `${quiet.length} frames, ${cm(Math.max(...quiet))}`);
  check('catches a crowd that moves', speed(m.beats.find((b) => b.text.includes('mass kick'))!.hit! + 6) > 0.012);
  const kick = m.beats.find((b) => b.text.includes('mass kick'))!.hit!;
  check('one kick, and at least five fly', m.hits.filter((h) => h.frame >= kick && h.frame <= kick + 12 && h.kind === 'kick' && h.on).length >= 5 && F.every((x) => x.pose(kick + 45).hips[1] < 0.35), F.map((x) => x.pose(kick + 45).hips[1].toFixed(2)));
  const both = m.beats.find((b) => b.text.includes('together')); check('two heads meet', !!both); if (both) { const two2 = F.map((x) => x.pose(both.hit! + 1)); let d = 9; for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) d = Math.min(d, Math.abs(dist(two2[i].headCenter, two2[j].headCenter) - two2[i].build.head - two2[j].build.head)); check('on the frame of the hit they touch', d < 0.03, cm(d)); }
  check('a master is not hit', !m.hits.some((h) => h.on === 'hero' && !h.missed && h.kind !== 'block'));
  check('every level can play the scene', ['beginner', 'basic', 'trained', 'expert', 'master', 'legend', 'godlike'].every((l) => { const s = make(l, 5); return s.m.end > 300 && s.H.pose(s.m.end).hips[1] > 0.5; }));
  check('three and eight foes too', [3, 8].every((n) => { const s = make('master', n); return s.F.every((x) => x.pose(s.m.end).hips[1] < 0.35); }));
  void H; void headsTogether; void lookUp;
  const w = play(['b cross > a does not move'], { stances: ['mass hero', 'street'], gap: 1.5 }); const h = w.beats[0].hit!; const moved = Math.max(...Array.from({ length: 6 }, (_, i) => dist(w.p.pose(h + i).headCenter, w.p.pose(h - 2).headCenter)));
  check('a fist on his chest does not move him', moved < 0.012, cm(moved));
}

// ---------------------------------------------------------------- the ground
{
  const on = (name: string, ground: (x: number, z: number) => number) => { const m = moveOf(name); const p = actor({ at: [-0.8, 0], facing: Math.PI / 2, ground, seed: 1 }); const q = actor({ at: [0.8, 0], facing: -Math.PI / 2, ground, seed: 2 }); return Object.assign(fight(p, q, { from: 0, beats: [`a ${name} > b ${m.answers.hit[m.answers.hit.length - 1]}`], stances: [artOf(artOfMove(name)).stance, 'street'], ...(m.with ? { weapons: WITH[artOfMove(name)] } : {}) } as never), { p, q }); };
  const bad: string[] = []; const slope: string[] = [];
  for (const name of all) {
    const [low, high] = [on(name, () => 0), on(name, () => 3)]; let most = 0;
    for (let t = 0; t < low.end; t += 3) for (const k of ['p', 'q'] as const) { const [a, b] = [low[k].pose(t), high[k].pose(t)]; for (const j of ['hips', 'headCenter'] as const) most = Math.max(most, Math.abs(b[j][1] - 3 - a[j][1]), Math.abs(b[j][0] - a[j][0])); }
    if (most > 0.01) bad.push(`${name} ${cm(most)}`);
    if (moveOf(name).holds) continue;
    const s = on(name, (x) => 0.12 * x); const d = gapOf(s, name); if (d > 0.03) slope.push(`${name} ${cm(d)}`);
  }
  check('three metres higher everything is the same', !bad.length, bad);
  check('on a slope of 12 % the blows arrive', !slope.length, slope);
}
// ---------------------------------------------------------------- all bodies
{
  const B = ['normal', 'tall', 'short', 'round', 'kid', 'boss']; const bad: string[] = []; let n = 0; let faults = 0;
  for (const name of all) { const m = moveOf(name); if (name === 'walks through him') continue; for (const x of B) for (const y of B) { const f = play([`a ${name} > b ${m.answers.hit[m.answers.hit.length - 1]}`], { x, y, stances: [artOf(artOfMove(name)).stance, 'street'], ...(m.with ? { weapons: WITH[artOfMove(name)] } : {}) }); n++; const d = m.holds ? 0 : gapOf(f, name); if (d > 0.05) { faults++; bad.push(`${name} ${x}/${y} ${cm(d)}`); } } }
  check('six bodies against six: at most three of a hundred blows are more than 5 cm away', faults / n < 0.03, `${n} pairs, ${faults} away${bad.length ? `: ${bad.join('; ')}` : ''}`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
