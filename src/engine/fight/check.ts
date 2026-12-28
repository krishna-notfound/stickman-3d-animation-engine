/** Measures a fight: does everything that hits really touch, does a miss miss, do bodies stay outside each other, do feet stand still. */
import { poseAboard } from '../aboard.ts';
import type { Pose } from '../actor.ts';
import { add, dist, dot, len, lerp3, mul, norm, sub, type Vec3 } from '../math.ts';
import { torsoFrame } from '../shape.ts';
import type { Hit } from './moves.ts';
import type { Fighter } from './rig.ts';
import { between } from './space.ts';

type Rod = { name: string; a: Vec3; b: Vec3; r: number };
/** The limbs of a drawn body, as rods. Limbs are drawn as one curve, so they are measured along that curve. */
export function rods(p: Pose): Rod[] {
  const out: Rod[] = [];
  for (const [name, l] of [['arm', p.armL], ['arm', p.armR], ['leg', p.legL], ['leg', p.legR]] as const) {
    const c = lerp3(l.mid, lerp3(l.a, l.end, 0.5), -0.4);
    const at = (t: number): Vec3 => add(mul(l.a, (1 - t) ** 2), add(mul(c, 2 * t * (1 - t)), mul(l.end, t * t)));
    // The part next to the own body cannot reach anybody.
    for (const [u, v] of [[0.35, 0.68], [0.68, 1]]) out.push({ name, a: at(u), b: at(v), r: 0.02 });
  }
  for (const f of [p.footL, p.footR]) out.push({ name: 'foot', a: f.ankle, b: f.toe, r: 0.025 });
  return out;
}
/** How deep a rod is inside a body, in metres. */
export function depthIn(p: Pose, q: Rod): number {
  const b = p.build;
  const head = b.head * Math.min(b.headWide ?? 1, b.headTall ?? 1);
  let deep = head + q.r - between(q.a, q.b, p.headCenter, p.headCenter).d;
  const s = between(q.a, q.b, p.hips, p.torsoTop);
  const F = torsoFrame(p);
  const near = sub(lerp3(q.a, q.b, s.s), lerp3(p.hips, p.torsoTop, s.t));
  const n = len(near) < 1e-6 ? F.z : norm(near);
  const wide = b.waist * (1 - s.t) + b.chest * s.t;
  const thick = b.depth * (b.waist / 0.165) * (1.12 * (1 - s.t) + 0.86 * s.t);
  deep = Math.max(deep, Math.hypot(dot(n, F.x) * wide, dot(n, F.z) * thick, dot(n, F.y) * 0.05) + q.r - s.d);
  return deep;
}
export interface Measured {
  /** Worst distance from the fist, foot or head to the point of the hit, on the frame of the hit. */
  reach: { worst: number; frame: number };
  /** Deepest limb inside the other body, in metres. */
  through: { worst: number; frame: number; what: string };
  /** Bodies inside each other. */
  crowd: { worst: number; frame: number };
  /** Movement of a foot that stands, per frame. */
  slide: { worst: number; frame: number };
  /** Fastest joint, metres per frame. */
  jump: { worst: number; frame: number; what: string };
  /** Deepest joint under the ground. */
  sunk: { worst: number; frame: number };
  /** Least room between a blow that misses and the skin. */
  miss: { least: number; frame: number };
}
/** Measures everything between two frames. `skip` leaves out frames in which they hold each other. */
export function measure(a: Fighter, b: Fighter, hits: Hit[], from: number, to: number, skip: (f: number) => boolean = () => false): Measured {
  const m: Measured = { reach: { worst: 0, frame: 0 }, through: { worst: 0, frame: 0, what: '' }, crowd: { worst: -9, frame: 0 }, slide: { worst: 0, frame: 0 }, jump: { worst: 0, frame: 0, what: '' }, sunk: { worst: -9, frame: 0 }, miss: { least: 9, frame: 0 } };
  const ends = (p: Pose): Vec3[] => [p.armL.end, p.armR.end, p.legL.end, p.legR.end, p.footL.toe, p.footR.toe];
  for (const h of hits) {
    const who = h.by === a.name ? a : b;
    const on = who === a ? b : a;
    if (!['punch', 'kick', 'blade', 'clash', 'block'].includes(h.kind)) continue;
    const p = poseAboard(who.actor, h.frame);
    if (h.missed) {
      const q = poseAboard(on.actor, h.frame);
      const room = Math.min(...rods(p).filter((r) => between(r.a, r.b, h.at, h.at).d < 0.1).map((r) => -depthIn(q, r)));
      if (room < m.miss.least) m.miss = { least: room, frame: h.frame };
      continue;
    }
    const all = [...rods(p).map((r) => between(r.a, r.b, h.at, h.at).d), dist(p.headCenter, h.at) - p.build.head, dist(p.armL.mid, h.at), dist(p.armR.mid, h.at), dist(p.legL.mid, h.at), dist(p.legR.mid, h.at)];
    const d = Math.max(0, Math.min(...all) - 0.0);
    if (d > m.reach.worst) m.reach = { worst: d, frame: h.frame };
  }
  let last: [Pose, Pose] | null = null;
  // Whoever is hidden in smoke goes from one place to the other unseen: there is nothing to measure on these frames.
  const unseen = (x: Fighter, f: number) => x.actor.hidden(f) || x.actor.hidden(f - 1);
  for (let f = from; f <= to; f++) {
    const [p, q] = [poseAboard(a.actor, f), poseAboard(b.actor, f)];
    if (!skip(f) && !unseen(a, f) && !unseen(b, f)) {
      for (const [x, y, name] of [[p, q, a.name], [q, p, b.name]] as const) for (const r of rods(x)) { const d = depthIn(y, r); if (d > m.through.worst) m.through = { worst: d, frame: f, what: `${name} ${r.name}` }; }
      const heads = p.build.head + q.build.head - dist(p.headCenter, q.headCenter);
      const bodies = (p.build.waist + q.build.waist) * 0.8 - between(p.hips, p.torsoTop, q.hips, q.torsoTop).d;
      const c = Math.max(heads, bodies);
      if (c > m.crowd.worst) m.crowd = { worst: c, frame: f };
    }
    for (const [i, x] of [p, q].entries()) {
      if (unseen(i ? b : a, f)) continue;
      const y0 = Math.min(x.footL.floor ?? 0, x.footR.floor ?? 0);
      const low = Math.max(...ends(x).map((v) => y0 + 0.015 - v[1]), y0 + x.build.head * 0.9 - x.headCenter[1], y0 + 0.08 - x.hips[1]);
      if (low > m.sunk.worst) m.sunk = { worst: low, frame: f };
      if (!last) continue;
      const o = last[i];
      for (const k of ['footL', 'footR'] as const) if (x[k].planted && o[k].planted) { const d = dist(x[k].toe, o[k].toe); if (d > m.slide.worst) m.slide = { worst: d, frame: f }; }
      const J = (v: Pose): [string, Vec3][] => [['hips', v.hips], ['neck', v.torsoTop], ['head', v.headCenter], ['elbow', v.armL.mid], ['elbow', v.armR.mid], ['hand', v.armL.end], ['hand', v.armR.end], ['knee', v.legL.mid], ['knee', v.legR.mid], ['foot', v.legL.end], ['foot', v.legR.end]];
      const [u, v] = [J(o), J(x)];
      u.forEach(([name, w], n) => { const d = dist(w, v[n][1]); if (d > m.jump.worst) m.jump = { worst: d, frame: f, what: `${i ? b.name : a.name} ${name}` }; });
    }
    last = [p, q];
  }
  return m;
}
