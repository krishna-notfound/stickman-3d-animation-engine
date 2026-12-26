/**
 * Climbing by hand and foot: a ladder, into a cockpit, onto a truck, out of a carriage. One foot and the hand across from it move at a time;
 * the body comes after them and stands over the foot that carries.
 *   const l = ladder({ at: [2, 0], facing: FACE.right, height: 2.4 });
 *   const up = climbLadder(a, l, t);                              // walks to its foot, climbs, stands on top. { down: true } comes down again
 *   const inside = climbBy(a, t, { feet: [[1, 0.35, 0.1]], grips: [[1.1, 1.2, 0.3]], to: [1.3, 0.7, 0] });   // running board, handle, floor of the cab
 *   const out = climbBy(a, t2, { feet: [[1, 0.35, 0.1]], grips: [[1.1, 1.2, 0.3]], to: [0.6, 0, 0], back: true });   // backwards out, as from a high cab
 * Points are in the metres the actor lives in: of the world, or of the vehicle that carries them.
 */
import type { Actor, Carrier, FootPose, Side } from './actor.ts';
import { add, clamp, dist, forwardOf, lerp, lerp3, monotone, mul, ramp, rightOf, sub, wrapPi, type Vec3 } from './math.ts';

export interface ClimbOptions {
  /** Where the feet go one after the other, before they stand at `to`. */ feet?: Vec3[];
  /** What the hands can hold: they take whatever is in reach. */ grips?: Vec3[];
  /** Where they stand at the end, with the height of that floor. */ to: Vec3;
  /** Where they look while climbing. Left out: toward the way, or the way they look now with `back`. */ facing?: number;
  /** Something low between here and there: the feet go so many metres over the floor. */ over?: number;
  /** Comes down backwards, face to the ladder. */ back?: boolean;
  /** Frames for each step. */ frames?: number;
  first?: Side;
  /** Half the width of the floor at `to`, when the place does not know it: inside it they stand up there, over its edge they jump down. */ room?: number;
}
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');
/** Returns the frame when they stand. */
const climbs = new WeakMap<Actor, { from: number; until: number; grips: Vec3[]; high: number }[]>();
/** When somebody climbs, by what, and how many metres: for checks. A climb of more than half a metre needs a hand on something. */
export const climbsOf = (who: Actor) => climbs.get(who) ?? [];
export function climbBy(who: Actor, t: number, o: ClimbOptions): number {
  const F = o.frames ?? 13 / who.trait('quickness');
  const now = who.bodyAt(t);
  const way = Math.atan2(o.to[0] - now.root[0], o.to[2] - now.root[2]);
  const yaw = o.facing ?? (o.back ? now.yaw : way);
  t = who.freeAt(t);
  // From a high seat: the feet hang where they are, and the seat ends under way.
  const sat = who.sitsAt(t);
  if (!sat && Math.abs(wrapPi(yaw - now.yaw)) > 0.2) t = who.turnTo(yaw, t);
  const done = who.begin();
  const c0 = sat ? who.middle(t) : who.bodyAt(t); const hung = sat ? who.pose(t) : null; const mine = (q: FootPose): FootPose => ({ ...q, ankle: who.mine(q.ankle, t), toe: who.mine(q.toe, t) });
  const p0 = hung ? { footL: mine(hung.footL), footR: mine(hung.footR) } : { footL: who.footAt(t, 'L'), footR: who.footAt(t, 'R') };
  if (sat) { who.standUp(t); /** On the edge they turn round to the ladder. */ if (Math.abs(wrapPi(yaw - now.yaw)) > 0.2) who.move('yaw', t, t + F * 1.9, now.yaw + wrapPi(yaw - now.yaw)); }
  const [f, r] = [forwardOf(yaw), rightOf(yaw)];
  const b = who.build;
  const stand = (s: Side): Vec3 => add(o.to, mul(r, s === 'R' ? 0.09 : -0.09));
  const holds = [...(o.feet ?? [])];
  const first = o.first ?? (holds[0] && (holds[0][0] - c0.root[0]) * r[0] + (holds[0][2] - c0.root[2]) * r[2] < -0.02 ? 'L' : 'R');
  type Move = { s: Side; from: Vec3; to: Vec3; a: number; b: number; /** Which way the toes point, before and after. */ y0: number; y1: number };
  const toesOf = (p: FootPose) => Math.atan2(p.toe[0] - p.ankle[0], p.toe[2] - p.ankle[2]);
  const toes: Record<Side, number> = { L: toesOf(p0.footL), R: toesOf(p0.footR) };
  const feet: Record<Side, Vec3> = { L: sub(p0.footL.ankle, [0, 0.022, 0]), R: sub(p0.footR.ankle, [0, 0.022, 0]) };
  const moves: Move[] = []; const hips: { t: number; at: Vec3 }[] = [{ t, at: c0.hips }];
  const taken: Record<Side, { t: number; at: Vec3 | null }[]> = { L: [], R: [] };
  if (sat) for (const s of ['L', 'R'] as const) moves.push({ s, from: feet[s], to: feet[s], a: t - 2, b: t - 1, y0: toes[s], y1: toes[s] });
  const steps = holds.length + 2;
  for (let k = 0; k < steps; k++) {
    const s = k % 2 ? other(first) : first;
    const to = k < holds.length ? holds[k] : stand(s);
    const stays = feet[other(s)];
    const a = t + k * F;
    const y1 = k < holds.length ? yaw : yaw + (s === 'R' ? -0.35 : 0.35);
    moves.push({ s, from: feet[s], to, a: a + F * 0.12, b: a + F * 0.82, y0: toes[s], y1 });
    toes[s] = y1;
    // While a foot is on its way the body rises over the other one, or bends its knee until the new foot has the ground.
    const y = Math.min(stays[1] + b.hip * 0.985, to[1] + b.leg * 1.94);
    const near = lerp3(stays, to, k === steps - 1 ? 0.5 : 0.35);
    const hang = o.grips?.length && k < steps - 1 ? -0.1 : 0;
    hips.push({ t: a + F * 0.8, at: [near[0] + f[0] * hang, y, near[2] + f[2] * hang] });
    // The hand across goes ahead to the best hold; where it cannot reach one, the other hand does. What is out of reach is let go.
    const at = hips[hips.length - 1].at; const up = to[1] >= feet[s][1] - 0.02;
    const shoulder = (h: Side): Vec3 => add(add(at, [0, b.shoulder, 0]), mul(r, h === 'R' ? b.chest * 0.92 : -b.chest * 0.92));
    const best = (h: Side): Vec3 | null => { const want = add(shoulder(h), add(mul(f, 0.26), [0, up ? 0.12 : -0.1, 0])); return (o.grips ?? []).filter((g) => dist(g, shoulder(h)) < b.arm * 2.1).sort((p, q) => dist(p, want) - dist(q, want))[0] ?? null; };
    const holding = (h: Side) => taken[h][taken[h].length - 1]?.at ?? null;
    if (k < steps - 1) {
      const across = other(s); const mine = best(across);
      if (mine) taken[across].push({ t: a, at: mine }); else { const his = best(s); if (his && !holding(s)) taken[s].push({ t: a, at: his }); }
    }
    for (const h of ['L', 'R'] as const) { const g = holding(h); if (g && dist(g, shoulder(h)) > b.arm * 2.2) taken[h].push({ t: a + F * 0.3, at: null }); }
    feet[s] = to;
  }
  const end = t + steps * F;
  for (const h of ['L', 'R'] as const) taken[h].push({ t: end - F * 0.9, at: null });
  who.floorAt(o.to, o.room ?? 0.3);
  who.pulse('lean', t + 2, o.back ? 0.05 : 0.14, 8, Math.max(0, end - t - 18), 10);
  who.placeFrom(end, [o.to[0], o.to[2]], yaw);
  const last = who.bodyAt(end + 0.5).hips;
  hips.push({ t: end, at: last });
  const body = (at: number): Vec3 => [0, 1, 2].map((i) => monotone(hips.map((q) => ({ t: q.t, v: q.at[i] })), at)) as Vec3;
  const carrier: Carrier = {
    from: t, until: end - 0.02, wide: 0,
    body: (at, own) => { const d = sub(body(at), own.hips); const go = (p: Vec3) => add(p, d); return { ...own, root: go(own.root), hips: go(own.hips), torsoTop: go(own.torsoTop), headBase: go(own.headBase) }; },
    foot: (at, s, own): FootPose => {
      let m: Move | undefined; for (const q of moves) if (q.s === s && at >= q.a) m = q;
      if (!m) return own;
      const u = clamp((at - m.a) / (m.b - m.a), 0, 1);
      const rise = m.to[1] - m.from[1];
      const p = lerp3(m.from, m.to, ramp(u, 0, 1));
      // Up first and then over the edge; on the way down first over it and then down.
      p[1] = lerp(m.from[1], m.to[1], rise > 0.02 ? ramp(u, 0, 0.68) : rise < -0.02 ? ramp(u, 0.3, 1) : ramp(u, 0, 1)) + (o.over ? (0.05 + o.over) * ramp(u, 0, 0.45) * (1 - ramp(u, 0.55, 1)) : 0.05 * Math.sin(Math.PI * u));
      const swing = Math.sin(Math.PI * u);
      const pitch = -0.55 * swing * (rise < 0 ? 0.6 : 1);
      const ankle: Vec3 = [p[0], p[1] + 0.022, p[2]];
      return { ankle, toe: add(ankle, add(mul(forwardOf(m.y0 + wrapPi(m.y1 - m.y0) * ramp(u, 0, 1)), b.foot * Math.cos(pitch)), [0, b.foot * Math.sin(pitch), 0])), planted: u >= 1, floor: u >= 1 ? m.to[1] : Math.min(m.from[1], m.to[1]) };
    },
    knee: (_t, s) => add(add(f, mul(r, s === 'R' ? 0.22 : -0.22)), [0, sat ? 0.9 : 0, 0]),
    hand: (at, s, own) => {
      let p = own;
      for (const q of taken[s]) if (at > q.t) p = lerp3(p, q.at ?? own, ramp(at, q.t, q.t + F * 0.7));
      return p;
    },
  };
  who.carriedBy(carrier);
  if (hung) {
    // The knees go over from the seat into the step.
    const q = who.pose(t); const off = ([['legL', hung.legL, q.legL], ['legR', hung.legR, q.legR]] as const).map(([k, a, z]) => [k, sub(who.mine(a.mid, t), who.mine(z.mid, t))] as const);
    who.override(t, t + 14, (p, at) => { const w = 1 - ramp(at, t, t + 14); for (const [k, d] of off) p[k].mid = add(p[k].mid, mul(d, w)); });
  }
  climbs.set(who, [...climbsOf(who), { from: t, until: end, grips: o.grips ?? [], high: Math.abs(o.to[1] - Math.min(...[p0.footL.ankle[1], p0.footR.ankle[1]])) }]);
  who.note('climb', t, end);
  done(t, end);
  return end;
}

/** `base` is where its foot stands. The climber looks along `facing`; the top leans that way by `lean` metres for every metre of height. */
export interface Ladder { base: Vec3; facing: number; height: number; lean: number; wide: number; /** The middle of every rung, from below. */ rungs: Vec3[]; /** Both rails, from the foot to the top. */ rails: [Vec3, Vec3][]; top: Vec3 }
export function ladder(o: { at: [number, number]; y?: number; facing?: number; height: number; lean?: number; wide?: number; gap?: number }): Ladder {
  const { facing = Math.PI / 2, height, lean = 0.12, wide = 0.42, gap = 0.27, y = 0 } = o;
  const f = forwardOf(facing); const r = rightOf(facing);
  const on = (h: number, side = 0): Vec3 => [o.at[0] + f[0] * h * lean + r[0] * side, y + h, o.at[1] + f[2] * h * lean + r[2] * side];
  const n = Math.max(1, Math.round((height - 0.1) / gap)); const each = height / n;
  return { base: on(0), facing, height, lean, wide, rungs: Array.from({ length: n - 1 }, (_, i) => on((i + 1) * each)), rails: [-1, 1].map((k): [Vec3, Vec3] => [on(-0.02, (k * wide) / 2), on(height + 0.75, (k * wide) / 2)]), top: on(height) };
}
/** Up to the floor at the top, or down from it. Returns the frame when they stand. */
export function climbLadder(who: Actor, l: Ladder, t: number, o: { down?: boolean; frames?: number } = {}): number {
  const f = forwardOf(l.facing); const r = rightOf(l.facing);
  const before = add(l.base, mul(f, -0.3)); const above = add(l.top, mul(f, 0.26));
  const grips = [...l.rungs, ...l.rails.flatMap(([a, b]) => Array.from({ length: 12 }, (_, i) => lerp3(a, b, 1 - (i * 0.1) / l.height)).filter((p) => p[1] > l.top[1] - 0.05))].map((p) => p);
  // The ball of the foot stands on the rung, a little to its side.
  const feet = l.rungs.map((p, i): Vec3 => add(add(p, mul(f, -who.build.foot * 0.75)), mul(r, i % 2 ? -0.07 : 0.07)));
  if (o.down) {
    who.floorAt(above, 0.3);
    const at = who.middle(t).root;
    if (Math.hypot(at[0] - above[0], at[2] - above[2]) > 0.05) t = who.walkTo([above[0], above[2]], t);
    const down = [...feet].reverse().map((p, i, all): Vec3 => { const side = i % 2 ? -0.07 : 0.07; const m = l.rungs[all.length - 1 - i]; return add(add(m, mul(f, -who.build.foot * 0.75)), mul(r, side)); });
    return climbBy(who, t, { feet: down, grips, to: before, facing: l.facing, back: true, frames: o.frames, first: 'R', room: 0 });
  }
  const at = who.middle(t).root;
  if (Math.hypot(at[0] - before[0], at[2] - before[2]) > 0.05) t = who.walkTo([before[0], before[2]], t);
  return climbBy(who, t, { feet, grips, to: above, facing: l.facing, frames: o.frames, first: 'R' });
}
