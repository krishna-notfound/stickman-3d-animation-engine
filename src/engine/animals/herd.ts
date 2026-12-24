/** Many animals in one line. Each has its own size, coat, place and time, so that no two move alike. */
import { seeded, type Vec3 } from '../math.ts';
import { Bird } from './bird.ts';
import type { AnimalOptions, Creature } from './creature.ts';
import { animal } from './kinds/index.ts';
import type { Walker } from './quadruped.ts';

export interface HerdOptions extends AnimalOptions {
  /** Middle of the place where they are, and how wide it is. */
  at?: [number, number]; wide?: number;
  /** What they do: stand and graze, or go together to `to`. Birds fly there. */
  doing?: 'graze' | 'walk' | 'trot' | 'run';
  to?: [number, number];
  /** First and last frame. */
  from?: number; until?: number;
  /** Every how manieth is a young one. 0 is none. */
  young?: number;
  /** Several kinds or coats to choose from. */
  kinds?: string[]; coats?: string[];
}
/** `const cows = herd('cow', 12, { at: [0, -6], wide: 8 })`, then one `<Figure>` for each. */
export function herd(kind: string, n: number, o: HerdOptions = {}): Creature[] {
  const { at = [0, 0], wide = 1.1 * Math.sqrt(n) + 2, doing = o.to ? 'walk' : 'graze', to, from = 0, until = 600, young = 0, kinds = [kind], coats, seed = 1, facing, ...rest } = o;
  const r = seeded(seed * 101 + n);
  const probe = animal(kinds[0]);
  const long = (probe.look.build.length * 1.5 + 0.5) * probe.size;
  const way = to ? Math.atan2(to[0] - at[0], to[1] - at[1]) : facing;
  // Places that keep their distance: many tries, the best is kept.
  const spots: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    let best: [number, number] = [0, 0];
    let far = -1;
    for (let k = 0; k < 24; k++) {
      const p: [number, number] = [(r() - 0.5) * wide, (r() - 0.5) * wide * 0.62];
      // Side by side they need less room than one behind the other.
      const d = Math.min(9, ...spots.map((q) => { const [dx, dz] = [p[0] - q[0], p[1] - q[1]]; const f = way ?? 0; const along = dx * Math.sin(f) + dz * Math.cos(f); const side = dx * Math.cos(f) - dz * Math.sin(f); return Math.hypot(along / long, side / (long * 0.55)); }));
      if (d > far) [far, best] = [d, p];
    }
    spots.push(best);
  }
  return spots.map(([dx, dz], i) => {
    const small = young > 0 && i % young === young - 1;
    const a = animal(kinds[i % kinds.length], {
      ...rest, seed: seed * 17 + i * 3 + 1, at: [at[0] + dx, at[1] + dz], facing: way !== undefined ? way + (r() - 0.5) * 0.2 : r() * Math.PI * 2,
      size: (o.size ?? 1) * (0.92 + r() * 0.16), age: small ? 0.25 : o.age, coat: coats ? coats[Math.floor(r() * coats.length)] : o.coat,
    });
    a.background = true;
    let t = from + r() * (doing === 'graze' ? 20 : 14);
    if (a instanceof Bird) {
      if (to) a.flyTo([to[0] + dx, to[1] + dz], t);
      else while (t < until) { const p = a.rootAt(t); t = r() < 0.6 ? a.peck(t, 2 + Math.floor(r() * 3)) + r() * 40 : a.walkTo([p[0] + (r() - 0.5) * 0.9, p[2] + (r() - 0.5) * 0.9], t) + r() * 30; }
      return a;
    }
    const w = a as Walker;
    if (to) {
      const goal: [number, number] = [to[0] + dx, to[1] + dz];
      const bend: [number, number] = [(at[0] + to[0]) / 2 + dx + (r() - 0.5) * 0.7, (at[1] + to[1]) / 2 + dz + (r() - 0.5) * 0.7];
      t = w.go([bend, goal], t, { gait: doing === 'run' ? w.gaits.run : doing === 'trot' ? w.gaits.trot : w.gaits.walk });
      // Not all at the same speed, but all together: the pace is that of the kind.
    }
    while (t < until) {
      const what = r();
      if (what < 0.62) t = w.graze(t + 4, t + 80 + r() * 120);
      else if (what < 0.8) {
        const p = w.rootAt(t);
        const yaw = w.yawAt(t) + (r() - 0.5) * 1.2;
        const d = w.size * (0.6 + r() * 0.8);
        t = w.walkTo([p[0] + Math.sin(yaw) * d, p[2] + Math.cos(yaw) * d], t + 4);
      } else {
        const p = w.rootAt(t);
        w.lookAt([p[0] + (r() - 0.5) * 8, 1, p[2] + 4] as Vec3, t + 4).lookAt(null, t + 60);
        t += 70 + r() * 30;
      }
    }
    return a;
  });
}
