/** Where an animal goes: smooth ways on the ground, travelled with a speed that rises and falls, and jumps. Pure functions of the frame. */
import { clamp, forwardOf, lerp, wrapPi } from '../math.ts';

export type P2 = [x: number, z: number];
/** A way on the ground, measured in metres from its start. */
export interface Way { long: number; at: (s: number) => { x: number; z: number; yaw: number } }

/** A smooth way from a place and a direction to another place. Animals cannot turn on the spot while they go: they follow a curve. */
export function makeWay(from: P2, yaw: number, points: P2[], turn: number, facing?: number): Way {
  const pts: P2[] = [from, ...points];
  const curves: [P2, P2, P2, P2][] = [];
  let dir: P2 = [Math.sin(yaw), Math.cos(yaw)];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const D = Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const m0 = Math.min(D * 0.42, turn);
    const c0: P2 = [a[0] + dir[0] * m0, a[1] + dir[1] * m0];
    let end: P2;
    if (i < pts.length - 2) {
      // Through a point on the way, along the line between its neighbours.
      const c = pts[i + 2];
      const [u, v] = [[(b[0] - a[0]) / D, (b[1] - a[1]) / D], [c[0] - b[0], c[1] - b[1]]];
      const l = Math.max(1e-6, Math.hypot(v[0], v[1]));
      const s: P2 = [u[0] + v[0] / l, u[1] + v[1] / l];
      const k = Math.max(1e-6, Math.hypot(...s));
      end = [s[0] / k, s[1] / k];
    } else if (facing !== undefined) end = [Math.sin(facing), Math.cos(facing)];
    else {
      const d: P2 = [b[0] - c0[0], b[1] - c0[1]];
      const l = Math.max(1e-6, Math.hypot(...d));
      end = [d[0] / l, d[1] / l];
    }
    const m1 = Math.min(D * 0.38, turn * 1.2);
    curves.push([a, c0, [b[0] - end[0] * m1, b[1] - end[1] * m1], b]);
    dir = end;
  }
  const N = 48;
  const at = (c: [P2, P2, P2, P2], u: number, k: 0 | 1) => (1 - u) ** 3 * c[0][k] + 3 * u * (1 - u) ** 2 * c[1][k] + 3 * u * u * (1 - u) * c[2][k] + u ** 3 * c[3][k];
  const table: { s: number; x: number; z: number; yaw: number }[] = [];
  let s = 0;
  curves.forEach((c, n) => {
    for (let i = n ? 1 : 0; i <= N; i++) {
      const u = i / N;
      const [x, z] = [at(c, u, 0), at(c, u, 1)];
      const last = table[table.length - 1];
      if (last) s += Math.hypot(x - last.x, z - last.z);
      const dx = 3 * (1 - u) ** 2 * (c[1][0] - c[0][0]) + 6 * u * (1 - u) * (c[2][0] - c[1][0]) + 3 * u * u * (c[3][0] - c[2][0]);
      const dz = 3 * (1 - u) ** 2 * (c[1][1] - c[0][1]) + 6 * u * (1 - u) * (c[2][1] - c[1][1]) + 3 * u * u * (c[3][1] - c[2][1]);
      const here = Math.atan2(dx, dz);
      table.push({ s, x, z, yaw: last ? last.yaw + wrapPi(here - last.yaw) : yaw + wrapPi(here - yaw) });
    }
  });
  const long = s;
  return {
    long,
    at: (d) => {
      const edge = d <= 0 ? table[0] : d >= long ? table[table.length - 1] : null;
      if (edge) {
        const f = forwardOf(edge.yaw);
        const over = d - edge.s;
        return { x: edge.x + f[0] * over, z: edge.z + f[2] * over, yaw: edge.yaw };
      }
      let [lo, hi] = [0, table.length - 1];
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (table[mid].s <= d) lo = mid;
        else hi = mid;
      }
      const [a, b] = [table[lo], table[hi]];
      const k = clamp((d - a.s) / Math.max(1e-9, b.s - a.s), 0, 1);
      return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), yaw: lerp(a.yaw, b.yaw, k) };
    },
  };
}

/** Speed that rises softly from `v0` to a cruise and falls to `v1`, covering exactly `long` metres in `frames`. */
export interface Pace { frames: number; long: number; v0: number; v1: number; up: number; down: number; cruise: number }
export function makePace(long: number, speed: number, up: number, down: number, v0 = 0, v1 = 0, frames?: number): Pace {
  // Time for the distance: what the soft start and end lose is added at the end.
  const lost = ((speed - v0) * up + (speed - v1) * down) / 2;
  let T = frames ?? (long + lost) / speed;
  const room = up + down;
  if (frames === undefined && T < room) {
    // Too short to reach full speed.
    T = Math.max(6, room * Math.sqrt(clamp(long / Math.max(1e-6, speed * room * 0.5), 0.04, 1)));
  }
  if (up + down > T) [up, down] = [(up * T) / room, (down * T) / room];
  const cruise = (long - (v0 * up + v1 * down) / 2) / Math.max(1e-6, T - (up + down) / 2);
  return { frames: T, long, v0, v1, up, down, cruise };
}
const eased = (u: number) => u * u * u - (u * u * u * u) / 2;
/** Distance covered after `t` frames. */
export function paceAt(p: Pace, t: number): number {
  if (t <= 0) return p.v0 * t;
  if (t >= p.frames) return p.long + p.v1 * (t - p.frames);
  if (t < p.up) return p.v0 * t + (p.cruise - p.v0) * p.up * eased(t / p.up);
  const left = p.frames - t;
  if (left < p.down) return p.long - (p.v1 * left + (p.cruise - p.v1) * p.down * eased(left / p.down));
  return p.v0 * p.up + ((p.cruise - p.v0) * p.up) / 2 + p.cruise * (t - p.up);
}
export function speedAt(p: Pace, t: number): number {
  if (t < 0 || t > p.frames) return 0;
  const s = (u: number) => u * u * (3 - 2 * u);
  if (t < p.up) return lerp(p.v0, p.cruise, s(t / p.up));
  if (p.frames - t < p.down) return lerp(p.v1, p.cruise, s((p.frames - t) / p.down));
  return p.cruise;
}
