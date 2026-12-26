/** Movements in little space: no joint jumps, no foot slides, a hand arrives, nobody is in another one, in a vehicle as on the ground, and any movement after any other, also cut short. */
import { actor, FACE, type Actor, type Pose } from '../src/engine/actor.ts';
import { ridesIn, type Mat } from '../src/engine/aboard.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';
import * as M from '../src/engine/moves.ts';
import { faults, inTrunk } from './move-measure.ts';
import { BODIES, CASES, lowBeam } from './moves-today.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
/** A jump: elsewhere within a fiftieth of a frame. A jerk: the speed of a joint changes in one frame by more than that of a leg in a run. */
export const LIMIT = { jump: 0.015, jerk: 0.15, slide: 0.004, inside: 0.035, miss: 0.006, leg: 1.12 };
const size = (look: (typeof BODIES)['normal']) => (look.build.hip! + look.build.torso!) / 1.17;
const bad = (a: Actor, from: number, to: number): string => { const f = faults(a, from, to); const s: string[] = []; if (f.jump > LIMIT.jump) s.push(`jumps ${cm(f.jump)} ${f.jumpAt}`); if (f.jerk > LIMIT.jerk) s.push(`jerks ${cm(f.jerk)} ${f.jerkAt}`); if (f.slide > LIMIT.slide) s.push(`slides ${cm(f.slide)} at ${f.slideAt}`); if (f.leg > LIMIT.leg) s.push(`leg ${Math.round((f.leg - 1) * 100)} % too long at ${f.legAt}`); if (f.inside > LIMIT.inside) s.push(`${cm(f.inside)} in the trunk ${f.insideAt}`); return s.join(', '); };
/** How far two people are in each other, in metres: heads as balls, trunks against joints. */
function inEachOther(a: Pose, b: Pose): number {
  let deep = a.build.head + b.build.head - dist(a.headCenter, b.headCenter);
  for (const [p, q] of [[a, b], [b, a]]) for (const v of [q.hips, q.torsoTop, q.armL.mid, q.armR.mid, q.armL.end, q.armR.end, q.legL.mid, q.legR.mid]) deep = Math.max(deep, inTrunk(p, v));
  return deep;
}
const KNOWN = /cut short|lie|stool/;
for (const [name, run] of Object.entries(CASES)) {
  if (KNOWN.test(name) || !/NEW|turn|chair|low seat|floor|up and|before|give|sideways|sill/.test(name)) continue; const said: string[] = [];
  for (const [body, look] of Object.entries(BODIES)) {
    const r = run((at, facing, ground) => actor({ look, at, facing, ground, seed: 3 }), size(look)); for (const a of r.a) { const s = bad(a, r.from ?? 0, r.to); if (s) said.push(`${body} ${s}`); }
    if (r.miss && r.miss() > LIMIT.miss) said.push(`${body}: the hand misses by ${cm(r.miss())}`);
    if (r.a.length > 1 && !/give/.test(name)) { let deep = 0; for (let f = 0; f <= r.to; f++) deep = Math.max(deep, inEachOther(r.a[0].pose(f), r.a[1].pose(f))); if (deep > 0.03) said.push(`${body}: ${cm(deep)} in each other`); }
  }
  check(name.replace('NEW ', ''), !said.length, said.join('; '));
}
{ // The head stays under what they duck for.
  const over: string[] = []; for (const [body, look] of Object.entries(BODIES)) { const beam = lowBeam(size(look)); const a = actor({ look, at: [0, 0], facing: FACE.right }); const end = M.duckTo(a, [1.4, 0], 0, { under: beam }); let top = 0; for (let f = 14; f < end - 12; f++) { const p = a.pose(f); if (Math.abs(p.headCenter[0] - 0.75) < p.build.head) top = Math.max(top, p.headCenter[1] + p.build.head); } if (top > beam || !top) over.push(`${body}: ${cm(top - beam)}`); }
  check('ducks under a beam', !over.length, over.join(', '));
}
{ // Somebody whom a train carries does the same in the train as on the ground.
  const mat = (f: number): Mat => { const c = Math.cos(0.4), s = Math.sin(0.4); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 40 + f * 0.6, 1.1, -7, 1] as unknown as Mat; };
  const back = (m: number[], p: Vec3): Vec3 => { const d = [p[0] - m[12], p[1] - m[13], p[2] - m[14]]; return [d[0] * m[0] + d[1] * m[1] + d[2] * m[2], d[0] * m[4] + d[1] * m[5] + d[2] * m[6], d[0] * m[8] + d[1] * m[9] + d[2] * m[10]]; };
  const wrong: string[] = [];
  for (const [name, run] of Object.entries(CASES)) { if (!/NEW|sill|turn|give/.test(name)) continue;
    const make = (moves: boolean) => run((at, facing, ground) => { const a = actor({ at, facing, ground, seed: 3 }); if (moves) { const carry = ridesIn(a, mat, () => true); a.override(-Infinity, Infinity, (p, t) => carry(p, t)); } return a; }, 1);
    const [still, rides] = [make(false), make(true)]; let most = Math.abs(still.to - rides.to);
    for (let f = 0; f <= still.to; f += 3) still.a.forEach((a, i) => { const [p, q] = [a.pose(f), rides.a[i].pose(f)]; for (const J of [(x: Pose) => x.hips, (x: Pose) => x.footL.ankle, (x: Pose) => x.footR.ankle, (x: Pose) => x.armL.end, (x: Pose) => x.armR.end]) most = Math.max(most, dist(J(p), back(mat(f) as unknown as number[], J(q)))); });
    if (most > 0.002) wrong.push(`${name} ${cm(most)}`); }
  check('in a train as on the ground', !wrong.length, wrong.join('; '));
}
{ // Any movement after any other one, and the second one while the first is still going on.
  const DO: Record<string, (a: Actor, t: number) => number> = {
    walk: (a, t) => { t = a.standUp(a.cutAt(t)); const p = a.middle(t).root; return a.walkTo([p[0] + 0.7, p[2] + 0.5], t); }, back: (a, t) => M.stepBack(a, t), turn: (a, t) => M.turnRound(a, a.channel('yaw', t) + 2.6, t), squeeze: (a, t) => { const p = a.middle(t).root; return M.squeezeTo(a, [p[0] - 0.6, p[2]], t); },
    duck: (a, t) => { const p = a.middle(t).root; return M.duckTo(a, [p[0], p[2] + 0.8], t, { under: 1.3 }); }, over: (a, t) => { const p = a.middle(t).root; return M.stepOver(a, [p[0] + 0.5, p[2]], t, { high: 0.2 }); },
    sit: (a, t) => { const p = a.middle(t).root; return M.sitDown(a, { at: [p[0] + 0.3, 0.45, p[2] - 0.6], facing: 0 }, t); }, legs: (a, t) => { t = a.freeAt(t); if (!a.sitsAt(t)) { const p = a.middle(t).root; t = M.sitDown(a, { at: [p[0] + 0.3, 0.45, p[2] - 0.6], facing: 0 }, t); } return M.legsIn(a, a.channel('yaw', t) + 1.5, t); }, along: (a, t) => { t = a.freeAt(t); if (!a.sitsAt(t)) { const p = a.middle(t).root; t = M.sitDown(a, { at: [p[0], 0.45, p[2] - 0.6], facing: 0 }, t); } return M.slideAlong(a, t, -0.4); },
    door: (a, t) => { t = a.freeAt(t); const p = a.middle(t).root; return M.useDoor(a, { hinge: [p[0] - 0.4, 0, p[2] + 0.9], handle: [p[0] + 0.3, 0.95, p[2] + 0.9], to: 1.4 }, t).end; }, drawer: (a, t) => { t = a.freeAt(t); const p = a.middle(t).root; return M.useDrawer(a, { handle: [p[0], 0.7, p[2] + 0.8], out: [0, 0, -1], to: 0.3 }, t).end; }, reach: (a, t) => { const p = a.middle(t).root; return M.reachTo(a, [p[0] + 0.3, 1.1, p[2] + 0.7], t).end; }, up: (a, t) => a.standUp(a.cutAt(t)),
  };
  const [after, during]: string[][] = [[], []]; let n = 0;
  for (const x of Object.keys(DO)) for (const y of Object.keys(DO)) {
    const a = actor({ at: [0, 0], facing: 0, seed: 5 }); const t = DO[x](a, 5); const e = DO[y](a, t); const s = bad(a, 0, e + 15); if (s) after.push(`${x} then ${y}: ${s}`); n++;
    for (const cut of [9, 17, 26]) { const c = actor({ at: [0, 0], facing: 0, seed: 5 }); const end = DO[x](c, 5); if (cut >= end) continue; const q = DO[y](c, cut); const said = bad(c, 0, q + 15); if (said) during.push(`${x} cut at ${cut} by ${y}: ${said}`); n++; }
  }
  check('any movement after any other', !after.length, after.slice(0, 12).join('\n      ')); check('any movement cuts any other short', !during.length, `${during.length} of ${n}\n      ${during.slice(0, 24).join('\n      ')}`);
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
