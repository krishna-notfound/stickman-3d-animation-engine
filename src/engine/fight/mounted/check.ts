/** Measures a fight on horseback with numbers: contact with the seat and the reins, hits, and nothing that passes through anything. */
import type { Pose } from '../../actor.ts';
import type { Creature } from '../../animals/creature.ts';
import type { AnimalPose } from '../../animals/pose.ts';
import { add, clamp, dist, dot, lerp3, mul, sub, type Vec3 } from '../../math.ts';
import { depthIn } from '../check.ts';
import type { MountedFight } from './result.ts';

export interface Fault { worst: number; frame: number; what: string }
export interface MountedMeasured {
  /** Metres between the seat of a rider and the saddle, and between a hand and the reins it holds. */
  seat: Fault; reins: Fault;
  /** Metres between the weapon and the point of a hit. */
  hit: Fault;
  /** How deep a weapon goes into an animal, how deep into a person. */
  inHorse: Fault; inBody: Fault;
  /** How deep somebody on foot, flying or lying is in an animal. */
  person: Fault;
  /** How deep two animals stand in each other. */
  horses: Fault;
  /** How far a hoof slides while it is down, and how near one comes to somebody who lies: metres that are missing. */
  slide: Fault; hoof: Fault;
  /** The largest jump of a hand or a hip from one frame to the next, beyond what the animal does. */
  jump: Fault;
}
/** How deep a ball is in the trunk, the neck or the head of an animal. Below zero it is outside. */
export function depthInAnimal(p: AnimalPose, q: Vec3, r = 0): number {
  let deep = -Infinity;
  const far = Math.hypot(q[0] - p.root[0], q[2] - p.root[2]);
  if (far > 3.2 * p.size) return deep;
  for (const list of [p.trunk, p.neck]) for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    const d = sub(b.at, a.at);
    const l2 = dot(d, d);
    if (l2 < 1e-9) continue;
    const u = dot(sub(q, a.at), d) / l2;
    if (u < 0 || u > 1) continue;
    const v = sub(q, lerp3(a.at, b.at, u));
    const [x, y] = [dot(v, a.x), dot(v, a.y)];
    const half = a.half + (b.half - a.half) * u;
    const high = y > 0 ? a.up + (b.up - a.up) * u : a.down + (b.down - a.down) * u;
    // Along the line from the middle: how far the skin is there.
    const k = Math.hypot(x / half, y / high);
    const m = Math.hypot(x, y);
    deep = Math.max(deep, (k < 1e-6 ? Math.min(half, high) : m / k - m) + r);
  }
  const H = p.head;
  const L = p.build.head.length * p.size;
  const u = clamp(dot(sub(q, H.at), H.z), 0, L);
  deep = Math.max(deep, 0.085 * p.size - dist(q, add(H.at, mul(H.z, u))) + r);
  return deep;
}
const bodyPoints = (p: Pose): [Vec3, number][] => [
  [p.headCenter, p.build.head * 0.9], [lerp3(p.hips, p.torsoTop, 0.15), p.build.depth], [lerp3(p.hips, p.torsoTop, 0.5), p.build.depth], [lerp3(p.hips, p.torsoTop, 0.85), p.build.depth],
  ...[p.legL, p.legR].flatMap((l): [Vec3, number][] => [[l.mid, 0.02], [lerp3(l.mid, l.end, 0.5), 0.02], [l.end, 0.02]]), ...[p.armL, p.armR].flatMap((l): [Vec3, number][] => [[l.mid, 0.02], [l.end, 0.02]]),
];
export function measureMounted(s: MountedFight, from: number, to: number, step = 1): MountedMeasured {
  const zero = (): Fault => ({ worst: 0, frame: 0, what: '' });
  const m: MountedMeasured = { seat: zero(), reins: zero(), hit: zero(), inHorse: zero(), inBody: zero(), person: zero(), horses: zero(), slide: zero(), hoof: zero(), jump: zero() };
  const note = (k: keyof MountedMeasured, v: number, frame: number, what: string) => { if (v > m[k].worst) m[k] = { worst: v, frame, what }; };
  const name = (h: Creature) => `animal of ${s.riders.find((r) => r.horse === h)?.name ?? '?'}`;
  const last = new Map<object, Vec3[]>();
  const nameOf = new Map([...s.riders, ...s.foes].map((x) => [x.actor, x.name]));
  for (let f = Math.floor(from); f <= to; f += step) {
    const poses = new Map(s.actors.map((a) => [a, a.pose(f)]));
    const beasts = s.horses.map((h) => ({ h, p: h.pose(f) }));
    for (const r of s.riders) {
      if (!r.sits(f)) continue;
      const p = poses.get(r.actor)!;
      const seat = r.horse.seat(f, r.seatNo);
      // Up from the leather, whatever way the animal tips.
      const v = sub(p.hips, seat.at);
      note('seat', Math.max(0, Math.abs(dot(v, seat.up) - 0.034) - 0.012), f, r.name);
      note('seat', Math.max(0, Math.hypot(dot(v, seat.dir), v[0] * seat.dir[2] - v[2] * seat.dir[0]) - 0.07), f, `${r.name} slides over the saddle`);
      if (r.drives) for (const k of ['L', 'R'] as const) if (r.reining(f, k) >= 1) {
        const hand = (k === 'L' ? p.armL : p.armR).end;
        note('reins', dist(r.horse.handsAt(f)![k], hand), f, `${r.name} ${k}`);
        // Somewhere between the lap and the neck.
        const [lap, neck] = [r.lap(f), r.horse.reins(f).at];
        const way = sub(neck, lap);
        const u = clamp(dot(sub(hand, lap), way) / Math.max(1e-6, dot(way, way)), 0, 1);
        note('reins', Math.max(0, dist(add(lap, mul(way, u)), hand) - 0.09), f, `${r.name} ${k} away from the lap`);
      }
      for (const { h, p: b } of beasts) if (h !== r.horse && Math.hypot(b.root[0] - p.hips[0], b.root[2] - p.hips[2]) < 3.2 * b.size) for (const [q, w] of bodyPoints(p)) note('person', depthInAnimal(b, q, w), f, `${r.name} in the ${name(h)}`);
    }
    const free = s.actors.filter((a) => !s.riders.some((r) => r.actor === a && r.sits(f)));
    for (const a of free) {
      const p = poses.get(a)!;
      const who = nameOf.get(a);
      for (const { h, p: b } of beasts) {
        if (Math.hypot(b.root[0] - p.hips[0], b.root[2] - p.hips[2]) > 3.2 * b.size) continue;
        for (const [q, w] of bodyPoints(p)) note('person', depthInAnimal(b, q, w * 0.6), f, `${who} in the ${name(h)}`);
        const low = Math.max(p.hips[1], p.torsoTop[1]) - p.root[1] < 0.5;
        // The outline of somebody who lies, and the hooves near the ground.
        if (low) for (const l of b.legs) if (l.foot.at[1] - l.floor < 0.25) for (const [q, w] of bodyPoints(p)) if (Math.abs(q[1] - l.foot.at[1]) < 0.4) note('hoof', 0.05 * b.size + w - Math.hypot(q[0] - l.foot.at[0], q[2] - l.foot.at[2]), f, `${who} under the ${name(h)}`);
      }
    }
    for (const t of s.arms) {
      if (!s.shown(t, f) || t.weapon.as === 'arrow') continue;
      const q = t.at(f);
      const shield = t.weapon.as === 'shield';
      for (let i = 0; i <= 14; i++) {
        const y = -t.weapon.end + ((t.weapon.long + t.weapon.end) * i) / 14;
        const at = add(q.at, mul(q.y, y));
        if (!shield) for (const { h, p } of beasts) note('inHorse', depthInAnimal(p, at), f, `${t.weapon.name} of ${t.ownerAt(f).name} in the ${name(h)}`);
        if (!shield && Math.abs(y) > 0.12) for (const a of s.actors) if (a !== t.ownerAt(f).actor && Math.hypot(poses.get(a)!.hips[0] - at[0], poses.get(a)!.hips[2] - at[2]) < 1.6) note('inBody', depthIn(poses.get(a)!, { a: at, b: at, r: 0, name: 'w' } as never), f, `${t.weapon.name} of ${t.owner.name} in ${nameOf.get(a)}, ${t.whereAt(f).kind}`);
      }
    }
    for (let i = 0; i < beasts.length; i++) for (let j = i + 1; j < beasts.length; j++) if (Math.hypot(beasts[i].p.root[0] - beasts[j].p.root[0], beasts[i].p.root[2] - beasts[j].p.root[2]) < 3 * beasts[i].p.size) for (const [x, y] of [[beasts[i], beasts[j]], [beasts[j], beasts[i]]]) for (const n of [...x.p.trunk, ...x.p.neck]) note('horses', depthInAnimal(y.p, n.at, n.half * 0.85), f, `${name(x.h)} in the ${name(y.h)}`);
    for (const { h, p } of beasts) {
      const now = p.legs.map((l): Vec3 => l.foot.at);
      const old = last.get(h);
      if (old && step === 1) p.legs.forEach((l, i) => { const before = h.pose(f - 1).legs[i]; if (l.planted && before.planted) { const e = h.footfalls(l.name as never).filter((q) => q.land <= f - 1).pop(); if (e && e.land <= f - 1) note('slide', Math.max(0, Math.hypot(now[i][0] - old[i][0], now[i][2] - old[i][2]) - 0.012 * p.size), f, name(h)); } });
      last.set(h, now);
    }
    for (const a of s.actors) {
      const p = poses.get(a)!;
      const now = [p.hips, sub(p.armL.end, p.hips), sub(p.armR.end, p.hips), sub(p.headCenter, p.hips)];
      const old = last.get(a);
      if (old && step === 1) now.forEach((v, i) => note('jump', dist(v, old[i]) - (i ? (i === 3 ? 0.3 : 0.62) : 0.42), f, `${i ? (i === 3 ? 'head' : 'hand') : 'hips'} of ${nameOf.get(a)}`));
      last.set(a, now);
    }
  }
  for (const h of s.hits) if (!h.missed && ['block', 'blade', 'clash', 'slam'].includes(h.kind) && s.riders.some((r) => r.name === h.by && r.sits(h.frame))) {
    const own = s.arms.filter((t) => t.ownerAt(h.frame).name === h.by && t.weapon.as !== 'arrow' && s.shown(t, h.frame));
    let near = Infinity;
    for (const t of own) {
      const q = t.at(h.frame);
      const v = sub(h.at, q.at);
      const y = clamp(dot(v, q.y), -t.weapon.end, t.weapon.long);
      const off = dist(h.at, add(q.at, mul(q.y, y)));
      near = Math.min(near, t.weapon.as === 'shield' ? Math.max(0, off - 0.13) : off);
    }
    note('hit', near, h.frame, `${h.by} on ${h.on}`);
  }
  return m;
}
