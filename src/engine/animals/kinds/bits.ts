/**
 * Shapes that several kinds share: horns, tufts, combs, manes. All sizes in metres, in the frame of one bone:
 * +x the animal's left, +y up, +z to the nose.
 */
import { add, clamp, lerp, lerp3, mul, norm, sub, type Vec3 } from '../../math.ts';
import { cross, curve, tone, type Sculpt } from '../../solid/sculpt.ts';

const flip = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
/** Do something for the left side and again, mirrored, for the right. */
export const bothSides = (make: (mirror: (p: Vec3) => Vec3, side: 1 | -1) => void): void => {
  make((p) => p, 1);
  make(flip, -1);
};

/** A smooth line through a few points. */
export function through(points: Vec3[], n = 14): Vec3[] {
  const L = points.length - 1;
  return curve(n, (t) => {
    const x = t * L;
    const i = Math.min(L - 1, Math.floor(x));
    const u = x - i;
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(L, i + 2)]];
    return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)) as Vec3;
  });
}

export interface HornPaint { color: string; /** Painted or dark end. */ tip?: string; /** Where the end begins, 0 to 1. */ from?: number; /** Raised rings, as on a goat. */ rings?: number }
/** A pair of horns along the points of the left one, from the skull to the tip. */
export function horns(s: Sculpt, path: Vec3[], r: number, o: HornPaint): void {
  bothSides((m) => {
    const line = through(path.map(m), 16);
    const size = (t: number) => r * lerp(1, 0.16, t ** 1.15);
    const from = o.tip ? clamp(o.from ?? 0.62, 0.1, 0.95) : 1;
    const cut = Math.round(from * 16);
    s.tube(line.slice(0, cut + 1), (t) => size((t * cut) / 16), { color: o.color, shine: 0.35 }, { sides: 9 });
    if (o.tip && cut < 16) s.tube(line.slice(cut), (t) => size((cut + t * (16 - cut)) / 16) * 1.02, { color: o.tip, shine: 0.35 }, { sides: 9 });
    for (let i = 1; i <= (o.rings ?? 0); i++) {
      const t = (i / ((o.rings ?? 0) + 1)) * 0.8;
      const k = Math.round(t * 16);
      const dir = norm(sub(line[Math.min(16, k + 1)], line[Math.max(0, k - 1)]));
      hoop(s, line[k], dir, size(t) * 1.04, r * 0.13, { color: tone(o.color, -0.22), ink: 0.3 });
    }
  });
}

/** A ring round an axis. `tall` stretches it along `up`. */
export function hoop(s: Sculpt, at: Vec3, axis: Vec3, radius: number, thick: number, paint: Parameters<Sculpt['tube']>[2], o: { tall?: number; up?: Vec3; sides?: number; steps?: number } = {}): void {
  const n = norm(axis);
  let x = cross(o.up ?? (Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), n);
  x = norm(x);
  const y = cross(n, x);
  const steps = o.steps ?? 16;
  const pts = Array.from({ length: steps }, (_, i): Vec3 => {
    const a = (i / steps) * Math.PI * 2;
    return add(at, add(mul(x, Math.cos(a) * radius), mul(y, Math.sin(a) * radius * (o.tall ?? 1))));
  });
  s.tube(pts, thick, paint, { sides: o.sides ?? 6, loop: true });
}

/** Pointed locks of hair that start side by side and hang or stand along `dir`. */
export function locks(s: Sculpt, roots: Vec3[], dir: (i: number, t: number) => Vec3, r: number, color: string, o: { ink?: number; bend?: Vec3 } = {}): void {
  roots.forEach((p, i) => {
    const d = dir(i, roots.length > 1 ? i / (roots.length - 1) : 0.5);
    const b = o.bend ?? [0, 0, 0];
    s.tube([0, 0.25, 0.5, 0.75, 1].map((t): Vec3 => add(p, add(mul(d, t), mul(b, t * t)))), (t) => r * lerp(1, 0.18, t ** 1.4), { color, ink: o.ink ?? 0.7 }, { sides: 7 });
  });
}

/** A tuft at the end of a tail: a drop that points along `dir`. */
export function tuft(s: Sculpt, at: Vec3, dir: Vec3, long: number, r: number, color: string): void {
  const d = norm(dir);
  s.tube([-0.1, 0.12, 0.3, 0.5, 0.7, 0.86, 1].map((t): Vec3 => add(at, mul(d, t * long))), (t) => r * Math.max(0.12, Math.sin(Math.PI * clamp(0.1 + t * 0.9, 0, 1)) ** 0.8), { color }, { sides: 10 });
}

/** A flat fin, comb or feather through a closed outline in the plane of `x` and `y`, with rounded thickness. */
export function plate(s: Sculpt, at: Vec3, outline: [number, number][], x: Vec3, y: Vec3, thick: number, color: string, ink = 0.8): void {
  const n = norm(cross(x, y));
  const put = (k: number, h: number) => outline.map(([u, v]): Vec3 => add(at, add(add(mul(x, u * k), mul(y, v * k)), mul(n, h))));
  s.rings([put(0.9, -thick / 2), put(1, -thick / 4), put(1, thick / 4), put(0.9, thick / 2)], { color, ink });
}

/** A small bell with its clapper, hanging from `at`. */
export function bell(s: Sculpt, at: Vec3, r: number, color = '#e9b93f'): void {
  s.lathe([[0.001, 0.1], [0.3, 0.06], [0.52, -0.2], [0.62, -0.75], [0.86, -1.18], [0.9, -1.3], [0.7, -1.3], [0.001, -1.1]].map(([a, y]): [number, number] => [a * r, y * r]), { color, shine: 1 }, { sides: 14, warp: (p) => add(p, at) });
  s.ball(add(at, [0, -1.36 * r, 0]), r * 0.24, { color: tone(color, -0.45), ink: 0.5 }, { detail: 8 });
}

/** Flowers or beads along a loop. Two colours take turns. */
export function beads(s: Sculpt, path: Vec3[], r: number, colors: string[], o: { count?: number; ink?: number } = {}): void {
  const n = o.count ?? path.length;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * path.length;
    const k = Math.floor(x);
    s.ball(lerp3(path[k % path.length], path[(k + 1) % path.length], x - k), r, { color: colors[i % colors.length], ink: o.ink ?? 0.6 }, { detail: 7 });
  }
}

/**
 * Lengths of the leg bones for an animal that stands as it should. `bendF` and `bendH` say how much longer the bones are than the
 * height they fill: 0.002 is the column of an elephant, 0.02 a dog's foreleg, 0.08 the folded hind leg of a cat.
 */
export function legs(o: { hip: number; withers: number; foot: number; bendF?: number; bendH?: number; fore?: readonly [number, number, number]; hind?: readonly [number, number, number] }): { fore: { blade: number; arm: number; cannon: number }; hind: { thigh: number; shin: number; cannon: number } } {
  const [a, b, c] = o.fore ?? [0.3, 0.41, 0.29];
  const [d, e, f] = o.hind ?? [0.37, 0.35, 0.28];
  const F = ((o.withers - o.foot) * (1 + (o.bendF ?? 0.012))) / (a + b + c);
  const H = ((o.hip - o.foot) * (1 + (o.bendH ?? 0.03))) / (d + e + f);
  return { fore: { blade: a * F, arm: b * F, cannon: c * F }, hind: { thigh: d * H, shin: e * H, cannon: f * H } };
}
