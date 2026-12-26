/**
 * A human neck. The head is measured against the trunk that carries it, not against the world: it nods, leans back, tilts and turns only
 * as far as a neck does, softly towards the end, whatever added up before (looks, fright, lean, swing). Further than that the trunk has to
 * bend. The middle of the head stays over the neck. Our heads are large and round, so a little is much.
 */
import type { Actor, Pose } from './actor.ts';
import { add, clamp, dot, forwardOf, lerp3, mul, norm, ramp, sub, wrapPi, type Vec3 } from './math.ts';
import { headAngles, headFrame } from './rest.ts';

const DEG = Math.PI / 180;
/** Radians against the trunk: nod down, lean back, tilt to a side, turn. */
export const NECK_LIMITS = { down: 20 * DEG, back: 22 * DEG, tilt: 16 * DEG, turn: 65 * DEG };
export interface NeckAngles { yaw: number; pitch: number; roll: number }
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The trunk as three directions: its left, up along the back, forward out of the chest. */
function trunkOf(p: Pose): { X: Vec3; U: Vec3; F: Vec3 } {
  const U = norm(sub(p.torsoTop, p.hips));
  // From shoulder to shoulder: true in a loop and upside down too, where a direction over the ground says nothing.
  if (p.armL && p.armR) { const s = sub(p.armL.a, p.armR.a); const x = sub(s, mul(U, dot(s, U))); if (Math.hypot(...x) > 0.02) { const X = norm(x); return { X, U, F: cross(X, U) }; } }
  let f = forwardOf(p.torsoYaw); if (Math.abs(dot(f, U)) > 0.97) f = [0, dot(f, U) > 0 ? -1 : 1, 0]; const F = norm(sub(f, mul(U, dot(f, U)))); return { X: cross(U, F), U, F };
}
/** How the head stands on the trunk: yaw to the left, pitch down, roll to the right. */
export function neckOf(p: Pose): NeckAngles {
  const { X, U, F } = trunkOf(p); const h = headFrame(p.headYaw, p.headPitch, p.headRoll); const own = (v: Vec3): Vec3 => [dot(v, X), dot(v, U), dot(v, F)]; return headAngles({ F: own(h.F), U: own(h.U) });
}
/** Free up to six tenths, then softer and softer: it never comes to the limit with a jerk. */
const soft = (v: number, most: number): number => { const a = Math.abs(v); const free = most * 0.6; return a <= free ? v : Math.sign(v) * (free + (most - free) * Math.tanh((a - free) / (most - free))); };
/** Radians beyond what a neck can do; 0 is human. */
export function beyondNeck(p: Pose): number { const n = neckOf(p); const L = NECK_LIMITS; return Math.max(0, n.pitch - L.down, -n.pitch - L.back, Math.abs(n.roll) - L.tilt, Math.abs(n.yaw) - L.turn); }
/** Sets the head of a finished pose on a human neck. `w` 0 to 1 blends it in. What the neck cannot turn, the eyes do. */
export function humanNeck(p: Pose, w = 1, /** Tipped over by a plane that rolls, not because they lie down. */ rides = false): Pose {
  if (w <= 0 || (p.tipped && !rides) || p.rest) return p; const t = trunkOf(p); const n = neckOf(p); const L = NECK_LIMITS; const q = { yaw: soft(n.yaw, L.turn), pitch: soft(n.pitch, n.pitch > 0 ? L.down : L.back), roll: soft(n.roll, L.tilt) };
  const m = { yaw: n.yaw + wrapPi(q.yaw - n.yaw) * w, pitch: n.pitch + (q.pitch - n.pitch) * w, roll: n.roll + (q.roll - n.roll) * w }; const h = headFrame(m.yaw, m.pitch, m.roll); const out = (v: Vec3): Vec3 => add(add(mul(t.X, v[0]), mul(t.U, v[1])), mul(t.F, v[2]));
  const F = out(h.F), U = out(h.U); const a = headAngles({ F, U }); p.headYaw += wrapPi(a.yaw - p.headYaw); p.headPitch = a.pitch; p.headRoll = a.roll; if (rides && Math.max(Math.abs(a.pitch), Math.abs(a.roll)) > 0.62) p.tipped = true;
  // Over the neck: the middle goes four tenths of the way that the crown goes.
  p.headCenter = lerp3(p.headCenter, add(p.torsoTop, mul(norm(lerp3(t.U, U, 0.42)), p.build.head * 0.84)), w);
  p.face = { ...p.face, gazeX: clamp(p.face.gazeX + (n.yaw - m.yaw) * 0.9, -1, 1), gazeY: clamp(p.face.gazeY + (n.pitch - m.pitch) * 0.9, -1, 1) }; return p;
}
const kept = new WeakMap<Actor, [number, number][]>();
/** From one frame to another this actor has such a neck. Call it after everything that carries them. Twice is the same as once. */
export function keepNeck(a: Actor, from: number, until: number): void {
  const list = kept.get(a) ?? []; const had = list.length; list.push([from, until]); kept.set(a, list); const weight = (f: number) => Math.max(0, ...list.map(([x, y]) => (Number.isFinite(x) ? ramp(f, x - 4, x + 3) : 1) * (Number.isFinite(y) ? 1 - ramp(f, y, y + 24) : 1)));
  // Only one of them, and always the last thing that happens to the pose.
  const all = a['overrides']; if (had) { const i = all.findIndex((o) => (o as { neck?: true }).neck); if (i >= 0) all.push(...all.splice(i, 1)); return; }
  all.push({ t0: -Infinity, t1: Infinity, neck: true, fn: (p: Pose, f: number) => void humanNeck(p, weight(f), a.rides.some((r) => r.on(f))) } as (typeof all)[number]);
}
