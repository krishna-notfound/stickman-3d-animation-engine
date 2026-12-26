/** What the arts of the street, the ring and the mat share: small helpers, and the swing that turns its owner round. */
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH, snapHead } from '../answers.ts';
import { ahead } from '../falls.ts';
import { overlap } from '../heads.ts';
import { defineAct, findAnswer, type Hit, type Move, type MoveCall, type MoveDef } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { between, flat, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { facing, plant, shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, rightOfDir } from '../strikes.ts';

export const HALVES: Half[] = ['front', 'back'];
/** -1 for the hand in front, 1 for the one behind: `right` is written for a left lead. */
export const side = (h: Half) => (h === 'front' ? -1 : 1);
export const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
export const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
export const at2 = (p: Vec3): [number, number] => [p[0], p[2]];
/** 1 when the viewer sees the right side of somebody who looks along `d`, -1 when the left one: whatever dodges to this side stays in front of the arm. */
export const open = (f: Fighter, d: Vec3): number => (dot(rightOfDir(d), f.view) >= 0 ? 1 : -1);
/** The same as a number for the body of `f`, written for a left lead: `sway: 0.4 * toView(f, t)` bends toward the viewer. */
export const toView = (f: Fighter, t: number): number => { const y = f.value('yaw', t); return (-Math.cos(y) * f.view[0] + Math.sin(y) * f.view[2] >= 0 ? 1 : -1) * f.m; };
/** Moves the root of somebody so that a point of the body comes to a place, flat over the ground: the feet follow. */
export function bringTo(f: Fighter, t0: number, t1: number, now: Vec3, goal: Vec3, most = 0.4): [number, number] {
  const r = f.rootAt(t1); const v = [goal[0] - now[0], goal[2] - now[2]]; const l = Math.hypot(v[0], v[1]); const k = l > most ? most / l : 1;
  const to: [number, number] = [r[0] + v[0] * k, r[2] + v[1] * k];
  f.go(t0, t1, to, 'inOut');
  return to;
}
/** The one who attacked is hit himself, on frame `t`: his plan ends, the head or the belly answers, and he is busy for a moment. Returns the frame when he is free. */
export function takes(a: Fighter, t: number, d: Vec3, k: number, low = false): number {
  a.cut(t);
  a.key('alive', t, t + 2, 0);
  if (low) { a.set(t, t + 3, { h: a.build.hip - 0.12, hip: -0.15, twist: 0, shiftF: -0.1 * k, shiftR: 0, sway: 0 }, 'out').set(t, t + 5, { lean: 0.55 * k, neckF: 0.25, headPitch: 0.2 }, 'out'); a.face('shock', t, 1.2); }
  else { snapHead(a, t, d, k, 2); a.set(t, t + 3, { lean: -0.2 * k, twist: 0.1, hip: -0.3, sway: 0, shiftF: 0, shiftR: 0, h: a.build.hip - 0.07 }, 'out'); a.face(OUCH, t, 1.2); }
  for (const h of HALVES) a.hand(h, t, t + 4, low ? { right: side(h) * 0.07, up: 0.17, forward: 0.18 } : { right: side(h) * 0.3, up: 0.4, forward: 0.24 }, { ease: 'out' });
  const p = a.rootAt(t); const to = ahead(p, flat(d), 0.16 + 0.12 * k); const yaw = a.value('yaw', t);
  a.go(t, t + 7, to, 'out'); plant(a, t + 1, 8, { at: to, yaw, first: 'back', height: 0.03 });
  a.face('angry', t + 14, 0);
  guard(a, t + 9 + 4 * k, t + 20 + 4 * k);
  return Math.round(t + 15 + 4 * k);
}
/** Somebody is going to fall forward: the one who struck sees it, and goes back to give him the floor. Returns when he stands, or nothing when there is room. */
export function givesFloor(a: Fighter, b: Fighter, t: number, want = 1.42): number | undefined {
  const [p, q] = [a.rootAt(t + 9), b.rootAt(t + 9)]; const need = want - Math.hypot(p[0] - q[0], p[2] - q[2]); if (need <= 0.08) return undefined;
  const f0 = Math.max(a.free, t + 5); return shuffle(a, f0, ahead(a.rootAt(f0), dirTo(b, a, t), need), 11, { yaw: a.value('yaw', f0) }) + 1;
}
/** The place of the contact once more, after the move itself has moved the other one: on the skin, or where the chosen answer stops it. */
export const again = (a: Fighter, b: Fighter, c: MoveCall, on: (t: number) => Vec3): Vec3 => { const p = on(c.hit); const meet = findAnswer(c.answer)?.meet; return meet ? meet(b, a, p, c.dir, c.hit) : p; };
/** How far the nearest bone of `a` is from a place on a frame: fists, forearms, shins, feet, knees. */
export function reachOf(a: Fighter, t: number, at: Vec3): number {
  const p = a.look(t); const on = (u: Vec3, v: Vec3) => between(u, v, at, at).d;
  return Math.min(...[p.armL, p.armR].map((l) => on(l.mid, l.end)), ...[p.legL, p.legR].map((l) => on(l.mid, l.end)), on(p.footL.ankle, p.footL.toe), on(p.footR.ankle, p.footR.toe));
}
/** A head may be too high for a child, and a slope too steep: then the same blow goes to the chest, the belly, the thigh, whatever it can reach without falling into him. */
export function arriving(perform: MoveDef['perform']): MoveDef['perform'] {
  return (a, b, t, c) => {
    const undo = a.mark(); const rate = (at: Vec3) => reachOf(a, c.hit, at) + Math.max(0, overlap(a, b, c.hit) - 0.01) * 0.8;
    const first = perform(a, b, t, c); if (c.missed) return first;
    let best = { at: c.at, far: rate((first && first.at) ?? c.at) }; if (best.far < 0.035) return first;
    for (const up of [0.86, 0.62, 0.38, 0.12]) { const at = again(a, b, c, (q) => bodySpot(b, q, c.dir, up)); if (at[1] > c.at[1] + 0.02) continue; undo(); const r = perform(a, b, t, { ...c, at }); const far = rate((r && r.at) ?? at); if (far < best.far) best = { at, far }; if (far < 0.03) return r; }
    undo(); return perform(a, b, t, { ...c, at: best.at });
  };
}
/** The head of the other one, or whatever of him these arms can reach when it is too high: his chest, his belly. */
export function headOr(a: Fighter, b: Fighter, t: number, dir: Vec3, spot0: Vec3): Vec3 {
  const r = b.rootAt(t); const floor = a.actor.groundAt(r[0], r[2]); const shoulder = floor + a.build.hip - 0.08 + a.build.shoulder;
  if (spot0[1] - shoulder < a.build.arm * 1.35) return spot0;
  return bodySpot(b, t, dir, clamp((shoulder + a.build.arm * 0.9 - r[1] - b.build.hip) / b.build.torso, 0.03, 0.82));
}
export const counted = (b: Fighter, a: Fighter, frame: number, at: Vec3, dir: Vec3, power: number, kind: Hit['kind'] = 'punch'): Hit => ({ frame, at, dir: norm(dir), power, kind, by: b.name, on: a.name });

/**
 * Nothing was there: the swing takes its owner along. He turns by `turn` radians in the way of the blow, runs past on crossing feet, the
 * arms rowing, and stands with his back to the other one, who has all the time in the world. For every art: call it from two frames after a
 * blow that missed, or write the beat `'a overruns'` after it. Returns the frame when he has stopped, still turned away.
 */
export function overrun(a: Fighter, b: Fighter, t: number, way: number, o: { turn?: number; run?: number } = {}): number {
  const turn = (o.turn ?? 2.5) * way; const yaw = a.value('yaw', t); const p = a.rootAt(t); const d: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  // As far as there is room: the other one may still stand there, bent under the arm, or he has stepped aside and the way is free.
  const q0 = sub(b.rootAt(t + 7), p); const ahead0 = q0[0] * d[0] + q0[2] * d[2]; const free = Math.abs(q0[0] * d[2] - q0[2] * d[0]) > 0.42 || ahead0 < 0 || ahead0 > 1.3;
  const run = o.run ?? (free ? 0.7 : clamp(ahead0 - 0.72, 0, 0.7));
  const R = mul(rightOfDir(d), -way); const past = 0.05;
  const end = t + 18;
  const w = (f: number) => { const u = clamp((f - t) / 16, 0, 1); return u * (2 - u); };
  a.cut(t);
  a.key('alive', t, t + 2, 0).key('look', t, t + 4, 0);
  a.go(t, t + 0.01, (f) => { const k = w(f); return [p[0] + d[0] * run * k + R[0] * past * smooth(k * 1.6), p[2] + d[2] * run * k + R[2] * past * smooth(k * 1.6)]; }, 'linear');
  a.key('yaw', t, t + 0.01, (f) => yaw + turn * w(f), 'linear');
  const at = (f: number): Vec3 => { const k = w(f); return [p[0] + d[0] * run * k + R[0] * past * smooth(k * 1.6), 0, p[2] + d[2] * run * k + R[2] * past * smooth(k * 1.6)]; };
  a.set(t, t + 5, { lean: 0.5, sway: 0.2 * way * a.m, hip: 0, twist: 0.35 * way * a.m, h: a.build.hip - 0.09, shiftF: 0.05, shiftR: 0, neckF: 0.1 }, 'out').set(t + 7, t + 15, { lean: 0.22, sway: -0.16 * way * a.m, twist: 0, h: a.build.hip - 0.05 });
  // Four steps, the first ones much too short and crossing.
  const S = 4.4; const first: Half = a.footAt('back', t).g < 1 ? 'front' : 'back';
  for (let i = 0; i < 4; i++) {
    const h: Half = i % 2 ? (first === 'back' ? 'front' : 'back') : first; const f = t + (i + 1.25) * S; const c = at(Math.min(end, f + 2)); const y = yaw + turn * w(f + 1);
    const cross = i < 2 ? -0.05 : 0.13; const s = (a.side(h) === 'R' ? 1 : -1) * cross;
    a.step(h, t + i * S + 0.3, f, [c[0] - Math.cos(y) * s + Math.sin(y) * (i === 3 ? 0.1 : 0.04), c[2] + Math.sin(y) * s + Math.cos(y) * (i === 3 ? 0.1 : 0.04)], y, { height: 0.1, heel: i < 3 ? 0.4 : 0 });
    a.pulse('h', f - 1, -0.045, 2, 0, 4);
  }
  // The arms row for balance, one up while the other one is down.
  HALVES.forEach((h, i) => a.hand(h, t, t + 4 + i, (f) => { const c = a.bones(f); const q = (f - t) * 0.55 + i * Math.PI; const s = a.side(h, f) === 'R' ? 1 : -1; const k = 1 - 0.55 * smooth((f - t - 10) / 12); return add(a.shoulder(f, h), add(mul(c.trunk.r, s * 0.4 * k), add(mul(c.trunk.u, lerp(-0.2, 0.05 + 0.26 * Math.sin(q), k)), mul(c.trunk.f, 0.1 + 0.16 * Math.cos(q) * k)))); }, { ease: 'out' }));
  a.face('shock', t + 1, 1.4).face('worried', t + 15, 0);
  // He looks left and right for the one who was there.
  a.pulse('headYaw', t + 19, 0.7, 4, 3, 4, 'inOut').pulse('headYaw', t + 28, -0.7, 4, 3, 5, 'inOut');
  a.lost = t + 36;
  // Nobody used it: he finds him again by himself. Whatever is planned for him before that takes the place of this.
  const e = at(end); a.key('yaw', t + 36, t + 47, facing(a, t + 36)).key('look', t + 37, t + 43, 1).go(t + 36, t + 46, at2(e)); plant(a, t + 36, 11, { at: at2(e), yaw: facing(a, t + 36), height: 0.07 }); guard(a, t + 38, t + 48); a.face('angry', t + 46, 0);
  return end;
}
/** Which way a blow turns its owner: 1 to the left. A swing to the left takes him to the left; a straight one follows the shoulder that struck. */
export function wayOf(a: Fighter, b: Fighter, t: number): number {
  const v = sub(a.handAt(t, 'back'), a.handAt(t - 5, 'back')); const f = sub(a.handAt(t, 'front'), a.handAt(t - 5, 'front')); const back = Math.hypot(...v) >= Math.hypot(...f);
  const q = back ? v : f; const s = dot(q, rightOfDir(dirTo(a, b, t)));
  return Math.abs(s) > 0.12 ? -Math.sign(s) : back ? a.m : -a.m;
}
/** Whoever has not learnt it is taken along by his own big blow when nobody is there: a beginner by each one, somebody from the street by the biggest. In every art. */
export const carriedAway = (rank: number, m: Move, power: number): boolean => m.kind === 'punch' && !m.with && !m.holds && !m.start && !m.asWritten && m.name !== 'wild swing' && ((rank < 0.1 && power >= 0.45) || (rank < 0.2 && power >= 0.72));
defineAct('overruns', { grows: true, words: ['turns himself round', 'is turned by his own swing', 'runs past', 'loses his balance', 'swings himself round'], perform: (f, o, t, n) => overrun(f, o, t, wayOf(f, o, t), n ? { turn: (n * Math.PI) / 180 } : {}) });
defineAct('looks for him', { words: ['turns round', 'finds him again', 'turns back'], perform: (f, _o, t) => {
  const yaw = facing(f, t); f.lost = -Infinity;
  f.key('look', t + 2, t + 9, 1).key('yaw', t, t + 11, yaw, 'inOut');
  f.set(t, t + 8, { sway: 0, twist: 0, hip: 0, lean: 0.05, h: f.build.hip - 0.05 });
  const p = f.rootAt(t); f.go(t, t + 10, at2(p));
  plant(f, t, 11, { at: at2(p), yaw, height: 0.07 }); guard(f, t + 4, t + 13); f.face('shock', t + 6, 0.8).face('angry', t + 16, 0);
  return t + 13;
} });
export { headsRoom, overlap } from '../heads.ts';
export { yawOf, spot };
