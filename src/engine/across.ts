/** Something solid between two people who give each other something: a counter, a table, a wall as high as the chest. */
import { clamp, type Vec3 } from './math.ts';

/** A box of the place: middle, size and turn about the vertical, as the solids of a place are told. */
export interface Slab { name?: string; at: readonly number[]; size: readonly number[]; turn?: number }

const local = (s: Slab, p: Vec3): [number, number] => {
  const [x, z] = [p[0] - s.at[0], p[2] - s.at[2]];
  const [c, n] = [Math.cos(s.turn ?? 0), Math.sin(s.turn ?? 0)];
  return [x * c - z * n, x * n + z * c];
};
const world = (s: Slab, [x, z]: [number, number], y: number): Vec3 => {
  const [c, n] = [Math.cos(s.turn ?? 0), Math.sin(s.turn ?? 0)];
  return [s.at[0] + x * c + z * n, y, s.at[2] - x * n + z * c];
};
export const topOf = (s: Slab): number => s.at[1] + s.size[1] / 2;
/** Metres from a point to the nearest part of it, 0 inside. */
export function away(s: Slab, p: Vec3): number {
  const [x, z] = local(s, p);
  return Math.hypot(Math.max(0, Math.abs(x) - s.size[0] / 2), Math.max(0, Math.abs(z) - s.size[2] / 2), Math.max(0, p[1] - topOf(s), s.at[1] - s.size[1] / 2 - p[1]));
}
/** The nearest place on its top, a little in from the edge. */
export function onTop(s: Slab, p: Vec3, edge = 0.06): Vec3 {
  const [x, z] = local(s, p);
  const [w, d] = [Math.max(0, s.size[0] / 2 - edge), Math.max(0, s.size[2] / 2 - edge)];
  return world(s, [clamp(x, -w, w), clamp(z, -d, d)], topOf(s));
}
/** What stands between two people at the height of their arms. The one that takes most of the way counts. */
export function between(list: readonly Slab[], a: Vec3, b: Vec3): Slab | null {
  let best: Slab | null = null;
  let most = 0.08;
  for (const s of list) {
    const up = topOf(s) - Math.max(a[1], b[1]);
    if (up < 0.35 || up > 1.3 || s.at[1] - s.size[1] / 2 - Math.min(a[1], b[1]) > 1) continue;
    let n = 0;
    for (let i = 1; i < 40; i++) {
      const p: Vec3 = [a[0] + ((b[0] - a[0]) * i) / 40, topOf(s), a[2] + ((b[2] - a[2]) * i) / 40];
      if (away(s, p) < 0.001) n++;
    }
    const long = (n / 40) * Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (long > most) [best, most] = [s, long];
  }
  return best;
}
/** A counter of which only the height is known: from before the one to before the other. */
export function counter(a: Vec3, b: Vec3, top: number): Slab {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  return { name: 'the counter', at: [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) + top / 2, (a[2] + b[2]) / 2], size: [2, top, Math.max(0.1, Math.hypot(dx, dz) - 0.5)], turn: Math.atan2(dx, dz) };
}
