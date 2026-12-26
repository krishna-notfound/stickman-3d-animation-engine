/**
 * A hug in which both faces can be read and no arm lies over one. The tall one comes down to the small one; one head rests in front, the
 * other behind and above it, both a little open to the viewer. They pat, hold tighter, close their eyes; and afterwards a hand stays.
 */
import type { Actor, Side } from './actor.ts';
import { keepNeck } from './neck.ts';
import { add, clamp, dist, forwardOf, lerp3, mul, ramp, rightOf, wrapPi, type Vec3 } from './math.ts';

export interface HugOptions { /** Direction from them to the camera, radians: 0 is +z. */ viewer?: number; /** `false`: let go of each other at the end, no hand stays. Else for how many frames: 110. */ stays?: false | number }
export function hugOf(a: Actor, b: Actor, t: number, hold: number, o: HugOptions = {}): { close: number; end: number } {
  const gap = dist(a.rootAt(t), b.rootAt(t));
  if (gap > 0.7) a.problems.push(`hug at frame ${Math.round(t)}: the two are ${gap.toFixed(1)} m apart. Walk to within 0.55 m first.`);
  const close = t + 14; const end = close + hold; const high = (q: Actor) => q.build.hip + q.build.shoulder; const viewer = o.viewer ?? 0;
  // In front, nearer to the viewer: the small one, or the one who is hugged.
  const [front, behind] = high(a) < high(b) - 0.05 ? [a, b] : [b, a]; const over = high(behind) - high(front); const uneven = over > 0.1;
  const downOf = (q: Actor) => (q === behind ? (uneven ? Math.min(0.27, over * 0.68) : 0) : uneven ? 0 : 0.1);
  for (const [me, you, late] of [[a, b, 0], [b, a, 4]] as [Actor, Actor, number][]) {
    const yaw = me.channel('yaw', t); const near = me === front; const s0 = t + late; const stay = end - s0 - 13;
    // Which of the own sides looks to the viewer: heads part to both sides, the front one to the camera.
    const open = wrapPi(viewer - yaw); const mine = open > 0 ? -1 : 1; const side = near ? mine : -mine;
    const back = you.build.depth * (you.build.waist / 0.165) * 0.95 + 0.035; const pats = near ? [] : [close + hold * 0.3, close + hold * 0.3 + 9, close + hold * 0.62];
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1; const outer = k === mine;
      // The arms go round the back under the chin: one a little higher, one lower.
      const level = high(me) - downOf(me) - (you.build.hip - downOf(you)) + (outer ? -0.1 : 0.02); const up = clamp(level, 0.1, you.build.shoulder * (outer ? 0.62 : 0.82));
      const round = (f: number): Vec3 => {
        const c = you.bodyAt(f); const pat = outer ? Math.max(0, ...pats.map((p) => Math.sin(Math.PI * clamp((f - p) / 8, 0, 1)))) : 0;
        return add(add(c.hips, mul(c.axis, up + 0.03 * pat)), add(mul(rightOf(c.torsoYaw), -k * 0.07), mul(forwardOf(c.torsoYaw), -back - 0.06 * pat)));
      };
      me.hand(s, s0, { right: 0.4 * k, up: me.build.shoulder, forward: 0.3 }, { frames: 8, ease: 'out' });
      me.hand(s, s0 + 6, round, { frames: 9, until: end + (outer ? 0 : 5), out: 14 });
      // What was, stays: the hand on the far side lies on a shoulder for a while, until one of them goes.
      if (!near && !outer && o.stays !== false) {
        const on = (f: number): Vec3 => {
          const c = you.bodyAt(f); const p = add(add(c.hips, mul(c.axis, you.build.shoulder + 0.05)), mul(rightOf(c.torsoYaw), -k * you.build.chest * 0.9)); const rest = me.bodyPoint(f, 0.2 * k, 0.05, 0.05);
          return lerp3(p, rest, ramp(dist(me.rootAt(f), you.rootAt(f)), 0.85, 1.15));
        };
        me.hand(s, end + 4, on, { frames: 12, until: end + 4 + (o.stays ?? 110), out: 20 });
      }
    }
    const down = downOf(me); if (down) me.pulse('crouch', s0 - 4, down, 14, stay + 4, 18);
    me.pulse('lean', s0, near ? 0.07 : uneven ? 0.12 : 0.03, 13, stay, 14).pulse('sway', s0, 0.2 * side, 13, stay, 14);
    // The head: in front it nestles against the chest, behind it lies over the other one. Both show the face.
    me.pulse('headYaw', s0 + 2, clamp(open, -1.35, 1.35) * (near ? 0.3 : 0.84), 13, stay, 16).pulse('headRoll', s0 + 2, near ? 0.12 * side : -0.2 * side, 14, stay, 14).pulse('headPitch', s0 + 2, near ? 0.06 : 0.1, 13, stay, 14);
    // A neck turns only so far: the chest opens to the viewer too.
    if (!near) me.pulse('twist', s0 + 2, clamp(open, -1, 1) * 0.3, 14, stay, 16);
    keepNeck(me, s0, end + (o.stays === false ? 0 : o.stays ?? 110) + 40);
    me.face('love', s0 + 8, 0.5).face('tender', close + hold * (near ? 0.22 : 0.36), 0).face('love', close + hold * (near ? 0.78 : 0.86), 0); me.note('hug', s0, end);
    // They hold tighter, rock a little, breathe out.
    const tight = close + hold * (near ? 0.42 : 0.48); me.pulse('squash', tight, -0.045, 7, hold * 0.16, 12).pulse('lean', tight, 0.05, 8, hold * 0.16, 12).pulse('headRoll', tight, near ? 0.1 * side : -0.08 * side, 9, hold * 0.2, 12).pulse('squash', close + hold * 0.74, 0.035, 9, 2, 14);
    for (let f = close + 4, i = 0; f < end - 12; f += 20, i++) me.pulse('shiftR', f, (i % 2 ? -0.018 : 0.018) * mine * (near ? 1 : -1), 10, 0, 10);
    // Afterwards they look at each other, and are not quite who they were.
    if (o.stays !== false) me.lookAt(you, end + (near ? 5 : 2)).lookAt(null, end + (o.stays ?? 110) + 24).face('smile', end + (near ? 34 : 46), 0).pulse('lean', end + 6, near ? 0.03 : 0.1, 14, (o.stays ?? 110) - 20, 26).pulse('squash', end + 4, 0.02, 14, o.stays ?? 110, 40);
  }
  return { close, end: end + 16 };
}
export type { Side };
