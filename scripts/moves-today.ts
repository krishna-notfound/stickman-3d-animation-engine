/** What the engine can do inside today, before anything new was built: node --disable-warning=ExperimentalWarning scripts/moves-today.ts */
import { actor, FACE, type Actor } from '../src/engine/actor.ts';
import { climbBy } from '../src/engine/climb.ts';
import { character } from '../src/engine/design.ts';
import '../src/engine/wardrobe.ts';
import { ROLES } from '../src/engine/presets/roles.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';
import * as M from '../src/engine/moves.ts';
import { faults } from './move-measure.ts';

const plain = { outfit: { style: 'plain', color: '#888888' } } as const;
export const BODIES = { normal: character(plain), child: character({ ...plain, build: 'kid' }), heavy: character({ ...plain, build: 'round' }), gown: character({ ...plain, wear: [{ style: 'gown' }] }), granny: ROLES.grandmother };
type Case = (make: (at: [number, number], facing: number, ground?: (x: number, z: number) => number) => Actor, k: number) => { a: Actor[]; from?: number; to: number; miss?: () => number; /** What moves with the hand, for the picture: angle of a leaf, metres of a drawer. */ leaf?: (f: number) => number };
const miss = (a: Actor, t: number, s: 'L' | 'R', p: Vec3) => () => dist(a.handPoint(t, s), p);
const door = (a: Actor, to: number, k: number, from = 0) => {
  const spec = { hinge: [0, 0, 0] as Vec3, handle: [0.704, 0.95 * k, 0] as Vec3, from, to }; const d = M.useDoor(a, spec, 5); const h = (f: number): Vec3 => { const w = Math.PI / 2 + d.angle(f); return [Math.sin(w) * 0.704, 0.95 * k, Math.cos(w) * 0.704]; };
  const last = d.lets - 0.5;
  return { a: [a], to: d.end + 12, leaf: d.angle, miss: () => Math.max(...[0, 0.35, 0.7, 1].map((u) => { const f = d.there + (last - d.there) * u; return Math.max(0, dist(a.handPoint(f, d.side), h(f)) - 0.031); })) };
};
/** Seven tenths of a grown body, a little more for a child with its large head. */
export const lowBeam = (k: number) => 1.2 * k + 0.5 * (1 - k);
/** `k` is the size of the body: 1 is a normal one. */
export const CASES: Record<string, Case> = {
  'sideways 1 m': (m) => { const a = m([0, 0], 0); return { a: [a], to: a.walkTo([1, 0], 5, { turn: false }) + 15 }; },
  'step of 15 cm': (m) => { const a = m([0, 0], 0); return { a: [a], to: a.walkTo([0, 0.15], 5) + 15 }; },
  'step back 40 cm': (m) => { const a = m([0, 0], 0); return { a: [a], to: a.walkTo([0, -0.4], 5, { turn: false }) + 15 }; },
  'turn 90': (m) => { const a = m([0, 0], 0); return { a: [a], to: a.turnTo(Math.PI / 2, 5) + 15 }; },
  'turn 180': (m) => { const a = m([0, 0], 0); return { a: [a], to: a.turnTo(Math.PI, 5) + 15 }; },
  'duck (crouch and lean)': (m, k) => { const a = m([0, 0], 0); a.pulse('crouch', 5, 0.2 * k, 9, 12, 10).pulse('lean', 5, 0.5, 9, 12, 10); return { a: [a], to: 50 }; },
  'walk while ducked': (m, k) => { const a = m([0, 0], FACE.right); a.pulse('crouch', 5, 0.16 * k, 9, 40, 10).pulse('lean', 5, 0.5, 9, 40, 10); return { a: [a], to: a.walkTo([2, 0], 5) + 15 }; },
  'over a sill (climbBy)': (m) => { const a = m([0, 0], FACE.right); return { a: [a], to: climbBy(a, 5, { feet: [[0.45, 0, 0.09]], to: [0.6, 0, 0] }) + 15 }; },
  'chair 0.45, up again': (m) => { const a = m([0, 0], 0); a.sit(5, { height: 0.45, until: 60 }); return { a: [a], to: 95 }; },
  'chair, standUp': (m) => { const a = m([0, 0], 0); a.sit(5, { height: 0.45 }); const t = a.standUp(60); return { a: [a], to: t + 20 }; },
  'stool 0.65': (m) => { const a = m([0, 0], 0); a.sit(5, { height: 0.65, back: 0.16, until: 60 }); return { a: [a], to: 95 }; },
  'low seat 0.2': (m) => { const a = m([0, 0], 0); a.sit(5, { height: 0.2, until: 60 }); return { a: [a], to: 95 }; },
  'floor 0.05': (m) => { const a = m([0, 0], 0); a.sit(5, { height: 0.05, until: 60 }); return { a: [a], to: 95 }; },
  'up before they sit': (m) => { const a = m([0, 0], 0); a.sit(5, { height: 0.45, until: 12 }); return { a: [a], to: 45 }; },
  'bed edge and lie': (m) => { const a = m([0, 0], 0); const r = a.lieOn(5, [0, 0.5, -0.6], {}); return { a: [a], to: r.down + 15 }; },
  'reach a point 40 cm': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.15 * k, 0.95 * k, 0.4 * k]; a.hand('R', 5, p, { until: 30 }); return { a: [a], to: 55, miss: miss(a, 25, 'R', p) }; },
  'reach a point 90 cm': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.15 * k, 0.95 * k, 0.9 * k]; a.hand('R', 5, p, { until: 30 }); return { a: [a], to: 55, miss: miss(a, 25, 'R', p) }; },
  'the same with bendTo': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.15 * k, 0.95 * k, 0.9 * k]; a.bendTo(p, 5, 30, { side: 'R' }).hand('R', 5, p, { frames: 14, until: 30, out: 14 }); return { a: [a], to: 60, miss: miss(a, 24, 'R', p) }; },
  'the same with standNear': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.15 * k, 0.95 * k, 0.9 * k]; const t = a.walkTo(a.standNear(p, 0), 5); a.hand('R', t, p, { frames: 12, until: t + 25 }); return { a: [a], to: t + 50, miss: miss(a, t + 20, 'R', p) }; },
  'high shelf': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.1 * k, 1.75 * k, 0.35 * k]; a.hand('R', 5, p, { frames: 12, until: 30 }); return { a: [a], to: 55, miss: miss(a, 25, 'R', p) }; },
  'pickUp from the floor': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.1 * k, 0.05, 0.4 * k]; const g = a.pickUp(p, 5, { side: 'R' }); return { a: [a], to: g.end + 15, miss: miss(a, g.grab, 'R', p) }; },
  'box up, 1 m, down': (m, k) => { const a = m([0, 0], FACE.right); const p: Vec3 = [0.42 * k, 0.5 * k, 0]; const g = a.liftUp(p, 5); const t = a.walkTo([1, 0], g.end); const q: Vec3 = [1 + 0.42 * k, 0.5 * k, 0]; const d = a.putDown(q, t + 2); return { a: [a], to: d.end + 20 }; },
  'give': (m, k) => { const a = m([-0.42 * k, 0], FACE.right); const b = m([0.42 * k, 0], FACE.left); const g = a.give(b, 5); return { a: [a, b], to: g.end + 20, miss: () => dist(a.handPoint(g.take, g.from), b.handPoint(g.take, g.side)) }; },
  'hand follows a door': (m, k) => { const a = m([0.45, 0.55 * k], Math.PI); const door = (f: number): Vec3 => { const u = Math.max(0, Math.min(1, (f - 18) / 24)); const s = u * u * (3 - 2 * u) * 1.4; return [0.75 * Math.cos(s), 0.95 * k, -0.75 * Math.sin(s)]; }; a.hand('L', 5, door, { frames: 10, until: 44 }); return { a: [a], to: 70, miss: () => Math.max(...[20, 28, 36, 42].map((f) => dist(a.handPoint(f, 'L'), door(f)))) }; },
  'sits, reaches 50 cm': (m, k) => { const a = m([0, 0], 0); a.sit(-40, { height: 0.45 }); const h = a.pose(0).hips; const p: Vec3 = [h[0] - 0.1, h[1] + 0.2 * k, h[2] + 0.5 * k]; a.hand('R', 5, p, { until: 30 }); return { a: [a], to: 55, miss: miss(a, 25, 'R', p) }; },
  'walk, then turn': (m) => { const a = m([0, 0], FACE.right); const t = a.walkTo([1.2, 0], 5); return { a: [a], to: a.turnTo(0, t) + 15 }; },
  'walk, turn, sit': (m) => { const a = m([0, 0], FACE.right); let t = a.walkTo([1.2, 0], 5); t = a.turnTo(0, t); a.sit(t, { height: 0.45 }); return { a: [a], to: t + 35 }; },
  'up and away': (m) => { const a = m([0, 0], 0); a.sit(-40, { height: 0.45 }); const t = a.standUp(10); return { a: [a], to: a.walkTo([1.2, 0.3], t) + 15 }; },
  'walk with one hand up': (m) => { const a = m([0, 0], FACE.right); a.hand('R', 12, { right: 0.2, up: 0.5, forward: 0.3 }, { until: 30 }); return { a: [a], to: a.walkTo([1.5, 0], 5) + 15 }; },
  'NEW turnRound 180': (m) => { const a = m([0, 0], 0); return { a: [a], to: M.turnRound(a, Math.PI, 5) + 15 }; },
  'NEW squeezeTo 1 m': (m) => { const a = m([0, 0], FACE.right); return { a: [a], to: M.squeezeTo(a, [1, 0], 5, { then: FACE.right }) + 15 }; },
  'NEW letPass': (m) => { const a = m([-0.5, 0], FACE.right); const b = m([0.5, 0], FACE.left); return { a: [a, b], to: M.letPass(a, b, 5) + 15 }; },
  'NEW stepBack': (m) => { const a = m([0, 0], 0); return { a: [a], to: M.stepBack(a, 5) + 15 }; },
  'NEW duckTo 1.2 m': (m, k) => { const a = m([0, 0], FACE.right); return { a: [a], to: M.duckTo(a, [1.4, 0], 5, { under: lowBeam(k) }) + 15 }; },
  'NEW stepOver 25 cm': (m, k) => { const a = m([0, 0], FACE.right); return { a: [a], to: M.stepOver(a, [0.6 * k, 0], 5, { high: 0.25 * k }) + 15 }; },
  'NEW reachTo 90 cm': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.15 * k, 0.95 * k, 0.9 * k]; const r = M.reachTo(a, p, 5); return { a: [a], to: r.end + 10, miss: miss(a, r.there, r.side, p) }; },
  'NEW reachTo a high shelf': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.1 * k, 1.72 * k, 0.6 * k]; const r = M.reachTo(a, p, 5); return { a: [a], to: r.end + 10, miss: miss(a, r.there, r.side, p) }; },
  'NEW reachTo a low drawer': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.1 * k, 0.25 * k, 0.6 * k]; const r = M.reachTo(a, p, 5); return { a: [a], to: r.end + 10, miss: miss(a, r.there, r.side, p) }; },
  'NEW reachTo behind': (m, k) => { const a = m([0, 0], 0); const p: Vec3 = [-0.1 * k, 0.9 * k, -0.7 * k]; const r = M.reachTo(a, p, 5); return { a: [a], to: r.end + 10, miss: miss(a, r.there, r.side, p) }; },
  'NEW reachTo from a seat': (m, k) => { const a = m([0, 0], 0); a.sit(-40, { height: 0.45 }); const h = a.middle(0).hips; const p: Vec3 = [h[0] - 0.1, h[1] + 0.2 * k, h[2] + 0.72 * k]; const r = M.reachTo(a, p, 5); return { a: [a], to: r.end + 10, miss: miss(a, r.there, r.side, p) }; },
  'NEW sitDown from 1 m': (m) => { const a = m([0.6, 1.2], Math.PI); return { a: [a], to: M.sitDown(a, { at: [0, 0.45, 0], facing: 0 }, 5) + 15 }; },
  'NEW sitDown in a row': (m) => { const a = m([1.2, 0.33], FACE.left); return { a: [a], to: M.sitDown(a, { at: [0, 0.45, 0], facing: 0, rest: true, arms: { y: 0.62, out: 0.25 } }, 5, { along: true, close: true }) + 15 }; },
  'NEW slideAlong 50 cm': (m) => { const a = m([0, 0], 0); a.sit(-40, { height: 0.45 }); return { a: [a], to: M.slideAlong(a, 5, 0.5) + 15 }; },
  'NEW legsIn': (m) => { const a = m([0, 0], 0); a.sit(-40, { height: 0.45 }); return { a: [a], to: M.legsIn(a, Math.PI / 2, 5) + 20 }; },
  'NEW useDoor pull': (m, k) => door(m([0.6, 1.1], Math.PI), 1.4, k), 'NEW useDoor push': (m, k) => door(m([0.6, 1.1], Math.PI), -1.4, k),
  'NEW useDoor shut': (m, k) => door(m([0.6, 1.1], Math.PI), 0, k, -1.3),
  'NEW useDrawer': (m, k) => { const a = m([0, 0.9], Math.PI); const at: Vec3 = [0, 0.72 * k, 0]; const d = M.useDrawer(a, { handle: at, out: [0, 0, 1], to: 0.32 * k }, 5); return { a: [a], to: d.end + 12, leaf: d.out, miss: () => Math.max(...[0, 0.3, 0.6, 1].map((u) => { const f = d.there + (d.moved - d.there) * u; return dist(a.handPoint(f, d.side), [0, at[1], d.out(f) + 0.02]); })) }; },
  'walk cut short by a walk': (m) => { const a = m([0, 0], FACE.right); a.walkTo([2, 0], 5); return { a: [a], to: a.walkTo([0.8, 0.8], a.cutAt(34)) + 15 }; },
  'turn cut short by a turn': (m) => { const a = m([0, 0], 0); a.turnTo(Math.PI / 2, 5); return { a: [a], to: a.turnTo(-0.5, a.cutAt(10)) + 15 }; },
};
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('moves-today.ts')) {
  const only = process.argv[2]; const cm = (v: number) => (v * 100).toFixed(1).padStart(5);
  console.log('movement, body            | jump cm      | jerk cm              | slide | in trunk             | sink | leg | hand misses cm');
  for (const [name, run] of Object.entries(CASES)) if (!only || name.includes(only)) for (const [body, look] of Object.entries(BODIES)) {
    const k = (look.build.hip! + look.build.torso!) / 1.17; let line = `${name}, ${body}`.padEnd(34);
    try {
      const r = run((at, facing, ground) => actor({ look, at, facing, ground, seed: 3 }), k);
      const all = r.a.map((a) => faults(a, r.from ?? 0, r.to)); const top = <K extends keyof (typeof all)[0]>(key: K) => all.reduce((p, q) => (q[key] > p[key] ? q : p));
      const [j, e, s, i] = [top('jump'), top('jerk'), top('slide'), top('inside')];
      line += `|${cm(j.jump)} ${j.jump > 0.02 ? j.jumpAt : ''}`.padEnd(18) + `|${cm(e.jerk)} ${e.jerk > 0.05 ? e.jerkAt : ''}`.padEnd(18) + `|${cm(s.slide)} |${cm(i.inside)} ${i.inside > 0.015 ? i.insideAt : ''}`.padEnd(26) + `|${cm(top('sink').sink)} | ${top('leg').leg.toFixed(2)}${top('leg').leg > 1.03 ? ` at ${top('leg').legAt}` : ''} | ${r.miss ? cm(r.miss()) : ''}`;
      const said = r.a.flatMap((a) => a.problems); if (said.length) line += `  SAYS: ${said[0].slice(0, 60)}`;
    } catch (err) { line += `ERROR ${(err as Error).message.slice(0, 100)}`; }
    console.log(line);
  }
}
