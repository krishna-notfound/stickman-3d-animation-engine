/** Measures a movement for faults: `jumps` (a joint is somewhere else within a fiftieth of a frame), `jerks` (its speed changes more in one frame than a body can),
 * sliding feet, hands and elbows in the own trunk, feet under the floor. test-moves.ts holds the limits. */
import type { Actor, Pose } from '../src/engine/actor.ts';
import { add, dist, dot, forwardOf, mul, rightOf, sub, type Vec3 } from '../src/engine/math.ts';

export interface Faults { jump: number; jumpAt: string; jerk: number; jerkAt: string; slide: number; slideAt: number; inside: number; insideAt: string; sink: number; stretch: number; /** From hip to ankle, as a part of the whole leg: over 1 it is drawn longer than it is. */ leg: number; legAt: number; speed: number; speedAt: string }
const JOINTS: Record<string, (p: Pose) => Vec3> = {
  hips: (p) => p.hips, chest: (p) => p.torsoTop, head: (p) => p.headCenter, face: (p) => add(p.headCenter, mul(forwardOf(p.headYaw), 0.3)), front: (p) => add(p.torsoTop, mul(forwardOf(p.torsoYaw), 0.2)), elbowL: (p) => p.armL.mid, elbowR: (p) => p.armR.mid, handL: (p) => p.armL.end, handR: (p) => p.armR.end,
  kneeL: (p) => p.legL.mid, kneeR: (p) => p.legR.mid, footL: (p) => p.legL.end, footR: (p) => p.legR.end, toeL: (p) => p.footL.toe, toeR: (p) => p.footR.toe,
};
/** How deep a point is in the trunk, in metres. The trunk is an oval, narrow at the chest. */
export function inTrunk(p: Pose, q: Vec3): number {
  const up = sub(p.torsoTop, p.hips); const tall = Math.hypot(...up); const y = mul(up, 1 / tall); const d = sub(q, p.hips); const h = dot(d, y) / tall; if (h < 0.05 || h > 0.8) return 0;
  const [x, z] = [dot(d, rightOf(p.torsoYaw)), dot(sub(d, mul(y, h * tall)), forwardOf(p.torsoYaw))]; const k = h; const b = p.build; const wide = b.waist + (b.chest - b.waist) * k; const deep = b.depth * (b.waist / 0.165) * (1 - 0.3 * k); const r = Math.hypot(x / wide, z / deep); return r >= 1 ? 0 : (1 - r) * Math.min(wide, deep);
}
export function faults(a: Actor, from: number, to: number): Faults {
  const f: Faults = { jump: 0, jumpAt: '', jerk: 0, jerkAt: '', slide: 0, slideAt: 0, inside: 0, insideAt: '', sink: 0, stretch: 0, leg: 0, legAt: 0, speed: 0, speedAt: '' }; const e = 0.02;
  const all = new Map<number, Pose>(); const at = (t: number) => { let p = all.get(t); if (!p) all.set(t, (p = a.pose(t))); return p; };
  for (let t = Math.floor(from); t <= to; t++) {
    const [o, p, q] = [at(t - 1), at(t), at(t + 1)]; const near = [a.pose(t - e), a.pose(t + e), a.pose(t + 0.5), a.pose(t + 0.5 + e)];
    for (const [name, J] of Object.entries(JOINTS)) {
      const jump = Math.max(dist(J(near[0]), J(p)), dist(J(p), J(near[1])), dist(J(near[2]), J(near[3]))); if (jump > f.jump) { f.jump = jump; f.jumpAt = `${name} ${t}`; }
      const [v0, v1] = [sub(J(p), J(o)), sub(J(q), J(p))]; const jerk = dist(v0, v1); if (jerk > f.jerk) { f.jerk = jerk; f.jerkAt = `${name} ${t}`; } const s = Math.hypot(...v1); if (s > f.speed) { f.speed = s; f.speedAt = `${name} ${t}`; }
    }
    for (const k of ['footL', 'footR'] as const) { if (p[k].planted && q[k].planted) { const s = Math.min(dist(p[k].ankle, q[k].ankle), dist(p[k].toe, q[k].toe)); if (s > f.slide) { f.slide = s; f.slideAt = t; } } f.sink = Math.max(f.sink, (p[k].floor ?? 0) - p[k].ankle[1], (p[k].floor ?? 0) - p[k].toe[1]); }
    for (const [n, v] of [['handL', p.armL.end], ['handR', p.armR.end], ['elbowL', p.armL.mid], ['elbowR', p.armR.mid], ['kneeL', p.legL.mid], ['kneeR', p.legR.mid]] as const) { const d = inTrunk(p, v); if (d > f.inside) { f.inside = d; f.insideAt = `${n} ${t}`; } }
    for (const l of [p.legL, p.legR]) { const d = dist(l.a, l.end) / (2 * a.build.leg); if (d > f.leg) { f.leg = d; f.legAt = t; } }
    f.stretch = Math.max(f.stretch, ...[p.legL, p.legR].map((l) => (dist(l.a, l.mid) + dist(l.mid, l.end)) / (2 * a.build.leg)), ...[p.armL, p.armR].map((l) => (dist(l.a, l.mid) + dist(l.mid, l.end)) / (2 * a.build.arm)));
  }
  return f;
}
