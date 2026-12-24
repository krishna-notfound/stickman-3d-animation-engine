/** Riders on every mount: how long their arms are and whether the hands hold the reins. */
import { actor } from '../src/engine/actor.ts';
import { dist } from '../src/engine/math.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
export const MOUNTS = ['horse', 'donkey', 'mule', 'camel', 'ox', 'bull', 'buffalo', 'zebu', 'elephant'];
export function reinsOf(kind: string, gait: 'stand' | 'walk' | 'trot' | 'canter' | 'gallop', wear = ['saddle', 'bridle']): { arm: number; off: number; at: number } {
  const a = animal(kind, { wear } as never);
  if (gait !== 'stand') a[`${gait}To`]([0, 40], 0);
  const who = actor();
  who.ride(a as never, 0);
  const out = { arm: 0, off: 0, at: 0 };
  for (let f = 24; f < 84; f += 2) {
    const [p, r] = [who.pose(f), a.reins(f)];
    for (const [arm, rein] of [[p.armL, r.L], [p.armR, r.R]] as const) {
      const n = dist(arm.a, arm.end) / (2 * p.build.arm);
      if (n > out.arm) [out.arm, out.at] = [n, f];
      out.off = Math.max(out.off, dist(arm.end, rein));
    }
  }
  return out;
}
