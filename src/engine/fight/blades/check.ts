/** Measures a fight with weapons: do blades meet, does nobody get cut, does no blade pass through the other one, do hands hold on. */
import { poseAboard } from '../../aboard.ts';
import type { Pose } from '../../actor.ts';
import { add, clamp, dist, dot, len, mul, norm, sub, type Vec3 } from '../../math.ts';
import { depthIn } from '../check.ts';
import type { Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { between, cross } from '../space.ts';
import { lines, type Spot } from './space.ts';
import type { Tool } from './tool.ts';

export interface Worst { worst: number; frame: number; what: string }
export interface BladesMeasured {
  /** On the frame of a clash: how far the two weapons are from touching at the point of the hit. */
  meet: Worst;
  /** Deepest sharp weapon inside the body of another one, and blunt ones. */
  cut: Worst; blunt: Worst;
  /** Inside the own body. */
  self: Worst;
  /** Times that two weapons pass through each other. */
  through: { count: number; frames: number[] };
  /** The hand that leads and the second hand, away from the grip. */
  grip: Worst; second: Worst;
  /** Largest angle between the forearm and the weapon beyond straight ahead, in degrees. */
  wrist: Worst;
  /** Fastest turn of a weapon in one frame, degrees. */
  turn: Worst;
  /** Weapon under the ground, while it is held. */
  ground: Worst;
}
const seg = (t: Tool, s: Spot, from = -t.weapon.end): [Vec3, Vec3] => [add(s.at, mul(s.y, from)), add(s.at, mul(s.y, t.weapon.long))];
/** Two who lie on each other after a fall, or get up from there: a weapon under them touches both, and nobody is hit by it. */
const lies = (p: Pose): boolean => p.hips[1] - Math.min(p.footL.floor ?? 0, p.footR.floor ?? 0) < p.build.hip * 0.6;
/** On which side of the other one a weapon is, where they are close: positive, negative, or 0 when they do not cross. */
export function sideOf(a: Tool, b: Tool, f: number): { v: number; n: Vec3 } | null {
  const [p, q] = [a.at(f), b.at(f)];
  const l = lines(p.at, p.y, q.at, q.y);
  if (l.s < 0.04 || l.s > a.weapon.long * 0.97 || l.t < 0.04 || l.t > b.weapon.long * 0.97) return null;
  const n = cross(p.y, q.y);
  if (len(n) < 0.12) return null;
  return { v: dot(sub(add(p.at, mul(p.y, l.s)), add(q.at, mul(q.y, l.t))), norm(n)), n: norm(n) };
}
/** Whether a weapon has gone through the other one between two looks. */
const passed = (now: { v: number; n: Vec3 } | null, was: { v: number; n: Vec3 } | null): boolean => !!now && !!was && (dot(now.n, was.n) > 0 ? now.v * was.v < 0 && Math.abs(now.v - was.v) > 0.004 : now.v * was.v > 0 && Math.abs(now.v) + Math.abs(was.v) > 0.004 && dot(now.n, was.n) < -0.5);
/**
 * Looks at the finished fight from the first frame to the last, and wherever a weapon would pass through another one, the faster
 * of the two goes round instead. Called once, when everything is planned; the result is kept.
 */
export function untangle(tools: Tool[], from: number, to: number): number {
  const all = tools.filter((t) => !t.weapon.face && t.weapon.as !== 'arrow' && t.weapon.as !== 'bow');
  let n = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [a, b] = [all[i], all[j]];
    let was: { v: number; n: Vec3 } | null = null;
    for (let f = from; f <= to; f += 0.5) {
      if (!a.inHand(f) || !b.inHand(f) || a.ownerAt(f) === b.ownerAt(f)) { was = null; continue; }
      const now = sideOf(a, b, f);
      if (passed(now, was)) {
        const nA = mul(was!.n, Math.sign(was!.v) || 1);
        const moved = (t: Tool) => dot(t.at(f - 0.5).y, t.at(f).y);
        const [who, foe, side] = moved(a) <= moved(b) ? [a, b, nA] : [b, a, mul(nA, -1)];
        let g = f;
        let before = now;
        // Until they do not cross any more by themselves.
        while (g < f + 14) { g += 0.5; const s = sideOf(a, b, g); if (!s || passed(s, before)) break; before = s; }
        const l = { t0: f - 0.5, t1: g + 0.25, foe, n: side };
        if (who.keepOff(l) || foe.keepOff({ ...l, foe: who, n: mul(side, -1) })) n++;
        was = sideOf(a, b, f);
        continue;
      }
      was = now;
    }
  }
  return n;
}
export function measureBlades(people: Fighter[], tools: Tool[], hits: Hit[], from: number, to: number): BladesMeasured {
  const w = (): Worst => ({ worst: -1, frame: 0, what: '' });
  const m: BladesMeasured = { meet: w(), cut: w(), blunt: w(), self: w(), through: { count: 0, frames: [] }, grip: w(), second: w(), wrist: w(), turn: w(), ground: w() };
  const up = (k: Worst, v: number, frame: number, what: string) => { if (v > k.worst) Object.assign(k, { worst: v, frame, what }); };
  const byName = (n?: string) => people.find((p) => p.name === n);
  const held = (f: Fighter | undefined, t: number) => tools.filter((q) => f && (q.heldBy(f, t) || q.heldBy(f, t - 1.5)) && q.weapon.as !== 'arrow');
  for (const h of hits) {
    if (h.kind !== 'clash' || h.missed) continue;
    const [A, B] = [held(byName(h.by), h.frame), held(byName(h.on), h.frame)];
    // An arrow and a lash meet somewhere else than where the hand is.
    if (A.some((q) => q.weapon.as === 'bow' || q.weapon.as === 'whip') || (byName(h.by)?.gear.missile as { hit: number } | undefined)?.hit === h.frame) continue;
    let best = Infinity;
    for (const a of A) for (const b of B) {
      const [p, q] = [a.at(h.frame), b.at(h.frame)];
      if (b.weapon.face || a.weapon.face) { const [s, o] = b.weapon.face ? [b, a] : [a, b]; const c = s.at(h.frame); const z = cross(c.x, c.y); const e = seg(o, o.at(h.frame)); const k = between(e[0], e[1], add(c.at, mul(z, 0.05)), add(c.at, mul(z, 0.12))); best = Math.min(best, Math.max(0, k.d - Math.min(...s.weapon.face!))); continue; }
      const [u, v] = [seg(a, p), seg(b, q)];
      const k = between(...u, ...v);
      const on = dist(add(u[0], mul(sub(u[1], u[0]), k.s)), h.at);
      // Two that lie nearly along each other touch in many places: then only the distance counts.
      best = Math.min(best, Math.max(k.d - a.thick - b.thick, Math.abs(dot(p.y, q.y)) > 0.85 ? 0 : on - 0.045));
    }
    if (A.length && B.length) up(m.meet, best, h.frame, `${h.by} on ${h.on}`);
  }
  const last = new Map<Tool, Spot>();
  for (let f = from; f <= to; f++) {
    const poses = people.map((p) => [p, poseAboard(p.actor, f)] as const);
    for (const t of tools) {
      if (!t.inHand(f) || t.weapon.as === 'arrow') { last.delete(t); continue; }
      const s = t.at(f);
      const owner = t.ownerAt(f);
      const own = poseAboard(owner.actor, f);
      const hand = t.handOn(f);
      const arm = hand === 'L' ? own.armL : own.armR;
      const name = `${owner.name} ${t.weapon.name}`;
      up(m.grip, dist(arm.end, add(s.at, mul(s.y, t.slipAt(f)))), f, name);
      if (t.heldByBoth(f) > 0.99 && (!owner.held || f <= owner.held.until)) up(m.second, dist((hand === 'L' ? own.armR : own.armL).end, add(s.at, mul(s.y, t.secondAt(own, s, f)))), f, name);
      if (t.weapon.as !== 'shield') {
        up(m.wrist, (Math.acos(clamp(dot(norm(sub(arm.end, arm.mid)), s.y), -1, 1)) * 180) / Math.PI, f, name);
        const o = last.get(t);
        if (o) up(m.turn, (Math.acos(clamp(dot(o.y, s.y), -1, 1)) * 180) / Math.PI, f, name);
        const e = seg(t, s);
        const floor = owner.actor.groundAt(s.at[0], s.at[2]);
        up(m.ground, floor - Math.min(e[0][1], e[1][1]), f, name);
        const into = (p: Pose, a: number): number => depthIn(p, { name: 'blade', a: add(s.at, mul(s.y, a)), b: e[1], r: 0 });
        for (const [p, q] of poses) if (p === owner) up(m.self, into(q, 0.16), f, `${p.name} ${t.weapon.name}`); else if (lies(q) && lies(own)) continue; else up(t.weapon.blunt ? m.blunt : m.cut, into(q, 0), f, `${name} in ${p.name}`);
      }
      last.set(t, s);
    }
  }
  // Four looks at every frame: did one weapon change its side of the other one while they crossed?
  for (let i = 0; i < tools.length; i++) for (let j = i + 1; j < tools.length; j++) {
    const [a, b] = [tools[i], tools[j]];
    if ((a.owner === b.owner && !a.moved && !b.moved) || a.weapon.face || b.weapon.face || a.weapon.as === 'arrow' || b.weapon.as === 'arrow') continue;
    let was: { v: number; n: Vec3 } | null = null;
    for (let f = from; f <= to; f += 0.25) {
      const now = a.inHand(f) && b.inHand(f) && a.ownerAt(f) !== b.ownerAt(f) ? sideOf(a, b, f) : null;
      if (passed(now, was)) { m.through.count++; m.through.frames.push(f); }
      was = now;
    }
  }
  return m;
}
