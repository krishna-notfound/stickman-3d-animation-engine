/** Heads are as wide as shoulders here: what keeps them out of each other, while two hold each other and all the rest of the time. */
import { add, clamp, dot, mul, norm, sub, type Vec3 } from '../math.ts';
import type { Fighter } from './rig.ts';
import { between } from './space.ts';

/** How deep two bodies are in each other on a frame, in metres: heads, and a head in the trunk of the other one. Below 0 there is room. */
export function overlap(a: Fighter, b: Fighter, t: number): number {
  const [p, q] = [a.bones(t), b.bones(t)]; const heads = a.build.head + b.build.head - Math.hypot(...sub(p.headBase, q.headBase));
  const inTrunk = (h: Vec3, r: number, o: typeof p, w: number) => r + w * 0.9 - between(h, h, o.hips, o.top).d;
  return Math.max(heads, inTrunk(p.headBase, a.build.head, q, b.build.waist), inTrunk(q.headBase, b.build.head, p, a.build.waist), (a.build.waist + b.build.waist) * 0.8 - between(p.hips, p.top, q.hips, q.top).d);
}
/**
 * While two hold each other their big heads need room, and none belongs into the trunk of the other one: wherever they come too near between two
 * frames, both bend away from each other a little. Called when everything else of the hold is written. `keep` is a frame that must not change.
 */
export function headsRoom(a: Fighter, b: Fighter, from: number, to: number, o: { most?: number; rounds?: number } = {}): void {
  const most = o.most ?? 0.02; const bend = (f: Fighter, t: number, n: Vec3, k: number) => { const q = f.bones(t).body; const long = f.build.torso + f.build.head * 0.84; const g = clamp(k / long, 0, 0.34); f.pulse('sway', t - 6, dot(n, q.r) * g * f.mAt(t), 5, 3, 8, 'inOut').pulse('lean', t - 6, dot(n, q.f) * g, 5, 3, 8, 'inOut'); };
  for (let i = 0; i < (o.rounds ?? 14); i++) {
    let worst = most; let at = -1; let who: 'heads' | 'a' | 'b' = 'heads'; let way: Vec3 = [0, 0, 1];
    for (let t = from; t <= to; t += 1) {
      const [p, q] = [a.bones(t), b.bones(t)]; const v = sub(p.headBase, q.headBase); const l = Math.hypot(...v); const h = a.build.head + b.build.head - l; if (h > worst) { worst = h; at = t; who = 'heads'; way = l < 0.02 ? [0, 0, 1] : mul(v, 1 / l); }
      for (const [x, y, name, me, him] of [[p, q, 'a', a, b], [q, p, 'b', b, a]] as const) { const n = between(x.headBase, x.headBase, y.hips, y.top); const on = add(y.hips, mul(sub(y.top, y.hips), n.t)); const d = sub(x.headBase, on); const m = Math.max(0.01, Math.hypot(...d)); const deep = me.build.head + him.build.waist * 0.72 - m; if (deep > worst) { worst = deep; at = t; who = name; way = mul(d, 1 / m); } }
    }
    if (at < 0) return;
    // Sideways is the way that is seen least and hurts nothing that is held.
    const side0 = norm(add(way, mul(a.view, 0.35 * (dot(way, a.view) >= 0 ? 1 : -1))));
    if (who !== 'b') bend(a, at, side0, worst * (who === 'heads' ? 0.75 : 1.2)); if (who !== 'a') bend(b, at, mul(side0, who === 'heads' ? -1 : 1), worst * (who === 'heads' ? 0.75 : 1.2));
  }
}
/**
 * The whole fight once more, when everything is written: wherever two heads come into each other between the blows, because both stand bent or
 * one gets up under the nose of the other one, they bend apart in good time. `hits` are the frames of contacts: there nothing may change.
 */
export function headsApart(a: Fighter, b: Fighter, from: number, to: number, hits: number[]): void {
  const R = a.build.head + b.build.head; const MOST = 0.02; const busy = (t: number) => hits.some((h) => Math.abs(h - t) < 3);
  for (let round = 0; round < 5; round++) {
    const deep: number[] = []; for (let t = from; t <= to; t++) { const [p, q] = [a.headAt(t), b.headAt(t)]; deep.push(R - Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }
    const tops = deep.map((d, i) => ({ d, t: from + i })).filter((x) => x.d > MOST && !busy(x.t)).sort((x, y) => y.d - x.d); const done: number[] = [];
    for (const { d, t } of tops) {
      if (done.some((x) => Math.abs(x - t) < 12)) continue; done.push(t);
      const [p, q] = [a.headAt(t), b.headAt(t)]; const v = sub(p, q); const l = Math.hypot(...v); const n = norm(add(l < 0.02 ? [0, 0, 1] : mul(v, 1 / l), mul(a.view, 0.4 * (dot(v, a.view) >= 0 ? 1 : -1))));
      const before = Math.max(...hits.filter((h) => h <= t), -1e9); const after = Math.min(...hits.filter((h) => h > t), 1e9); const [inF, out] = [clamp(t - before - 1, 1, 6), clamp(after - t - 4, 1, 9)];
      for (const [f, s] of [[a, 1], [b, -1]] as const) { if (Math.abs(f.value('flip', t)) > 0.7) continue; const c = f.bones(t).body; const g = clamp((d * 0.8) / (f.build.torso + f.build.head * 0.84), 0, 0.36) * s; f.pulse('sway', t - inF - 1, dot(n, c.r) * g * f.mAt(t), inF, 3, out, 'inOut').pulse('lean', t - inF - 1, dot(n, c.f) * g, inF, 3, out, 'inOut'); }
    }
    if (!done.length) return;
  }
}
