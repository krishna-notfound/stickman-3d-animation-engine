/** How people walk. The limits are those of real people, a little wider for cartoons: a fist at the chin, a stiff trunk, a floating foot or two people in each other fail. */
import { actor, FACE, GAITS, stairs, type Actor, type Pose, type WalkStyle } from '../src/engine/actor.ts';
import { climbBy, climbLadder, ladder } from '../src/engine/climb.ts';
import { character } from '../src/engine/design.ts';
import '../src/engine/wardrobe.ts';
import { inStep, ownRhythm } from '../src/engine/rhythm.ts';
import { dist, dot, forwardOf, rightOf, sub, wrapPi, type Vec3 } from '../src/engine/math.ts';
import { role } from '../src/engine/presets/roles.ts';
import { measure } from './walk-measure.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const mm = (v: number) => `${(v * 1000).toFixed(0)} mm`;
const steady = (style: WalkStyle, o: Parameters<typeof actor>[0] = {}) => { const a = actor({ at: [0, 0], facing: FACE.right, ...o }); const end = a.walkTo([12, 0], 0, { style }); return { a, end, F: GAITS[style].frames / (o.quickness ?? 1) }; };
const FEET = ['footL', 'footR'] as const;
/** The fastest joint, measured from the hips. */
const jumps = (a: Actor, from: number, to: number) => { let most = 0; let at = 0; for (let f = from; f < to; f++) { const [p, q] = [a.pose(f), a.pose(f + 1)]; const J = (x: Pose): Vec3[] => [x.headCenter, x.hips, x.armL.end, x.armR.end, x.legL.end, x.legR.end, x.armL.mid, x.armR.mid]; const B = J(q); J(p).forEach((v, i) => { const d = dist(v, B[i]); if (d > most) { most = d; at = f; } }); } return { most, at }; };

for (const style of ['walk', 'stroll', 'hurry', 'strut', 'tired', 'old', 'soldier'] as const) for (const energy of [0.7, 1, 1.4]) {
  const { a, F } = steady(style, { energy }); const m = measure(a, Math.round(F * 4), Math.round(F * 10));
  const bad: string[] = [];
  if (m.elbow > (style === 'hurry' ? 80 : 60)) bad.push(`elbow bent ${m.elbow.toFixed(0)} degrees`);
  if (m.hand > (style === 'hurry' ? 0.88 : 0.76)) bad.push(`hand at ${(m.hand * 100).toFixed(0)} % of the shoulder`);
  if (m.turn < (style === 'old' ? 4 : 9)) bad.push(`shoulders turn ${m.turn.toFixed(0)} degrees`);
  if (m.head > m.turn * 0.5) bad.push('the head turns with the shoulders');
  if (m.bob < 0.015 || m.bob > 0.12) bad.push(`hips go up and down ${mm(m.bob)}`);
  if (m.side < 0.035) bad.push(`weight goes from leg to leg by ${mm(m.side)}`);
  if (m.both < 0.1 || m.both > 0.5 || m.none > 0) bad.push(`both feet down ${(m.both * 100).toFixed(0)} %`);
  if (m.slide > 0.001 || m.sink > 0) bad.push(`slides ${mm(m.slide)}, sinks ${mm(m.sink)}`);
  if (m.stretch > 1.06) bad.push(`legs stretched to ${m.stretch.toFixed(2)}`);
  check(`${style}, energy ${energy}`, !bad.length, bad.join('; ') || `elbow ${m.elbow.toFixed(0)}, hand ${(m.hand * 100).toFixed(0)} %, shoulders ${m.turn.toFixed(0)}, hips ${mm(m.bob)} up and ${mm(m.side)} aside, both feet ${(m.both * 100).toFixed(0)} %`);
}
for (const style of ['run', 'sprint'] as const) {
  const { a, F } = steady(style); const m = measure(a, Math.round(F * 4), Math.round(F * 10));
  check(style, m.hand < 1.02 && m.elbow > 60 && m.elbow < 115 && m.none > 0.15 && m.none < 0.45 && m.both === 0 && m.slide < 0.001, `hand ${(m.hand * 100).toFixed(0)} %, elbow ${m.elbow.toFixed(0)}, in the air ${(m.none * 100).toFixed(0)} %`);
}
{ // Hips against shoulders, and the lowest place comes after the heel has landed.
  const { a, F } = steady('walk'); let against = 0; let n = 0; let low = [9, 0]; const t0 = F * 4;
  for (let f = t0; f < t0 + 2 * F; f++) { const p = a.pose(f); const hip = Math.atan2(dot(sub(p.legR.a, p.legL.a), forwardOf(p.yaw)), 1); const chest = Math.sin(wrapPi(p.torsoYaw - p.yaw)); if (Math.abs(chest) > 0.04) { n++; if (hip * chest < 0) against++; } if (f < t0 + F && p.hips[1] < low[0]) low = [p.hips[1], (f - t0) / F]; }
  check('hips and shoulders turn against each other', against === n && n > 8, `${against} of ${n}`); check('the body sinks after the heel has landed', low[1] > 0.02 && low[1] < 0.35, `lowest at ${low[1].toFixed(2)} of the step`);
}
{ // Different people, nobody was told how.
  const of = (o: Parameters<typeof actor>[0]) => { const { a, F } = steady('walk', o); return measure(a, Math.round(F * 4), Math.round(F * 10)); };
  const [usual, heavy, sad, glad] = [of({}), of({ look: character({ build: 'round', outfit: { style: 'plain', color: '#777777' } }) }), of({ restFace: 'sad' }), of({ restFace: 'happy' })];
  check('heavy people rock more', heavy.side > usual.side * 1.2, `${mm(usual.side)} and ${mm(heavy.side)}`); check('sad people lift the feet less than happy ones', sad.foot < glad.foot - 0.005 && sad.bob < glad.bob, `${mm(sad.foot)} and ${mm(glad.foot)}`);
}
{ // Hands pass outside of clothes and body.
  const LOOKS = { dress: character({ outfit: { style: 'plain', color: '#aa5566' }, wear: [{ style: 'dress' }] }), round: character({ build: 'round', outfit: { style: 'plain', color: '#777777' } }), kid: character({ build: 'kid', outfit: { style: 'plain', color: '#777777' } }), boss: character({ build: 'boss', outfit: { style: 'plain', color: '#777777' } }) };
  for (const [name, look] of Object.entries(LOOKS)) { let least = 9; const { a, F } = steady('walk', { look }); for (let f = Math.round(F * 4); f < F * 8; f++) { const p = a.pose(f); const c = a.bodyAt(f); for (const h of [p.armL.end, p.armR.end]) { const d = sub(h, p.hips); if (d[1] < -0.02) continue; least = Math.min(least, Math.hypot(dot(d, rightOf(c.yaw)) / a.build.waist, dot(d, forwardOf(c.yaw)) / a.build.depth)); } } check(`${name}: hands outside of the body`, least > 1.02, least.toFixed(2)); }
}
{ // In step.
  const men = Array.from({ length: 10 }, (_, i) => actor({ at: [-Math.floor(i / 3), (i % 3) * 0.8], facing: FACE.right, seed: i + 1, build: i % 3 === 1 ? { leg: 0.38, hip: 0.74 } : {} })); const step = inStep(men, 6); const ends = men.map((a) => a.walkTo([a.rootAt(0)[0] + 6, a.rootAt(0)[2]], 5, step));
  const end = step.halt(5); let apart = 0; let off = 0; const g = (a: Actor, f: number) => dist(a.rootAt(f), men[0].rootAt(f));
  for (let f = 0; f <= end; f++) { const all = men.map((a) => a.pose(f)); for (const p of all) for (const k of FEET) if (p[k].planted !== all[0][k].planted) off++; for (const a of men) apart = Math.max(apart, Math.abs(g(a, f) - g(a, 0))); }
  const m = measure(men[0], 65, 125);
  check('in step: the same leg, everybody keeps the place and halts together', off === 0 && apart < 0.01 && ends.every((e) => Math.abs(e - end) < 1e-6), `${off} feet out of step, places move ${mm(apart)}`); check('marching arms are long and swing high', m.elbow < 12 && m.before > 0.36, `elbow ${m.elbow.toFixed(0)}, ${mm(m.before)} before the body`);
}
{ // Everybody in the own rhythm, and in the same one every time.
  const all = Array.from({ length: 8 }, (_, i) => actor({ at: [0, i], facing: FACE.right, seed: i + 1 })); all.forEach((a, i) => { const r = ownRhythm(a, `A-${i + 1}`); a.walkTo([8, i], r.late, r); }); let same = 0; let n = 0;
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { let alike = 0; for (let f = 30; f < 130; f += 2) if (all[i].pose(f).footL.planted === all[j].pose(f).footL.planted) alike++; n++; if (alike > 46) same++; }
  check('own rhythm: hardly two of them walk in step', same <= n * 0.12, `${same} of ${n} pairs`); check('own rhythm belongs to the ID', JSON.stringify(ownRhythm(all[0], 'A-1')) === JSON.stringify(ownRhythm(all[0], 'A-1')) && ownRhythm(all[0], 'A-1').frames !== ownRhythm(all[0], 'A-2').frames);
}
{ // Slopes: the whole foot on the ground.
  const hill = (x: number) => Math.max(0, x * 0.3); let worst = 0; const a = actor({ at: [-2, 0], facing: FACE.right, ground: hill }); const end = a.walkTo([4, 0], 0);
  for (let f = 0; f < end + 10; f++) { const p = a.pose(f); for (const k of FEET) if (p[k].planted) worst = Math.max(worst, hill(p[k].toe[0]) + 0.022 - p[k].toe[1]); } check('uphill: no toes in the ground', worst < 0.012, mm(worst));
}
{ // Stairs.
  const s = stairs({ at: [0, 0], facing: FACE.right, count: 5 }); for (const down of [false, true]) { const a = actor({ at: down ? [1.7, 0] : [-0.3, 0], facing: down ? FACE.left : FACE.right, ground: s.ground }); const end = a.climb(s, 0, { down }); let sink = 0; let slide = 0; for (let f = 0; f < end; f++) { const [p, q] = [a.pose(f), a.pose(f + 1)]; for (const k of FEET) { sink = Math.max(sink, s.ground(p[k].ankle[0], p[k].ankle[2]) - p[k].ankle[1]); if (p[k].planted && q[k].planted) slide = Math.max(slide, Math.min(dist(p[k].ankle, q[k].ankle), dist(p[k].toe, q[k].toe))); } } const j = jumps(a, 0, end); const up = Math.min(...FEET.map((k) => a.pose(end + 10)[k].ankle[1])) - 0.022; check(`stairs ${down ? 'down' : 'up'}`, sink < 0.03 && slide < 0.001 && j.most < 0.2 && Math.abs(up - (down ? 0 : s.top)) < 0.01, `heel ${mm(sink)} in a step, slides ${mm(slide)}, fastest ${mm(j.most)}, stands at ${up.toFixed(2)}`); }
}
{ // Ladder and cab: feet and hands are on what carries them.
  const l = ladder({ at: [0, 0], facing: FACE.right, height: 2.4 }); const a = actor({ at: [-1, 0], facing: FACE.right });
  const up = climbLadder(a, l, 0); const down = climbLadder(a, l, up + 20, { down: true }); const far = (p: Vec3) => Math.min(...l.rungs.map((r) => dist(p, r)), ...l.rails.flatMap(([b, c]) => Array.from({ length: 40 }, (_, i) => dist(p, [0, 1, 2].map((k) => b[k] + ((c[k] - b[k]) * i) / 39) as Vec3))));
  let held = 0; let free = 0; for (let f = 40; f < up - 40; f++) { const p = a.pose(f); if (Math.min(far(p.armL.end), far(p.armR.end)) < 0.03) held++; else free++; }
  const [j, k] = [jumps(a, 0, up + 10), jumps(a, up + 10, down + 10)];
  check('ladder: always a hand on it', free <= 2 && held > 20, `${free} of ${free + held} frames without`); check('ladder: up and down without a jump', j.most < 0.24 && k.most < 0.24, `${mm(j.most)} at ${j.at}, ${mm(k.most)} at ${k.at}`);
  check('ladder: stands on top, and at the foot again', Math.abs(a.rootAt(up + 10)[1] - 2.4) < 0.01 && Math.abs(a.rootAt(down + 5)[1]) < 0.01, `${a.rootAt(up + 10)[1].toFixed(2)} ${a.rootAt(down + 5)[1].toFixed(2)}`);
  const b = actor({ at: [0, 0], facing: FACE.right }); const inside = climbBy(b, 0, { feet: [[0.42, 0.37, 0]], grips: [[0.66, 1.4, -0.3]], to: [1, 0.74, 0] }); const out = climbBy(b, inside + 10, { feet: [[0.42, 0.37, 0]], grips: [[0.66, 1.4, -0.3]], to: [0, 0, 0], back: true }); const m = jumps(b, 0, out + 15);
  check('into a cab and out of it', m.most < 0.24 && Math.abs(b.rootAt(inside + 5)[1] - 0.74) < 0.01 && Math.abs(b.rootAt(out + 5)[1]) < 0.01, `fastest ${mm(m.most)} at ${m.at}, ${b.rootAt(inside + 5)[1].toFixed(2)} and ${b.rootAt(out + 5)[1].toFixed(2)} m high`);
}
{ // Backwards: also without sliding, the arms still against the legs.
  const a = actor({ at: [0, 0], facing: FACE.right }); const end = a.walkTo([-4, 0], 0, { turn: false }); const m = measure(a, 24, end - 20); let against = 0; let n = 0;
  for (let f = 24; f < end - 24; f++) { const p = a.pose(f); const leg = dot(sub(p.legR.end, p.legL.end), forwardOf(p.yaw)); const arm = dot(sub(p.armR.end, p.armL.end), forwardOf(p.yaw)); if (Math.abs(leg) > 0.2) { n++; if (leg * arm < 0) against++; } } check('backwards', m.slide < 0.001 && against >= n * 0.9 && Math.abs(wrapPi(a.pose(40).yaw - FACE.right)) < 0.01, `slides ${mm(m.slide)}, arms against legs ${against} of ${n}`);
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
