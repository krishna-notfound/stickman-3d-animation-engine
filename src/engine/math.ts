/** Small vector, easing and IK helpers. Everything here is a pure function. */

export type Vec3 = [number, number, number];

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: Vec3, b: Vec3): number => len(sub(a, b));
export const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l < 1e-9 ? [0, 0, 0] : mul(a, 1 / l);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
export const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Ground-plane directions. Yaw 0 faces +Z, yaw +90 degrees faces +X. */
export const forwardOf = (yaw: number): Vec3 => [Math.sin(yaw), 0, Math.cos(yaw)];
/** The character's own right-hand side. */
export const rightOf = (yaw: number): Vec3 => [-Math.cos(yaw), 0, Math.sin(yaw)];

export type EaseName = 'linear' | 'in' | 'fall' | 'out' | 'inOut' | 'snap' | 'back' | 'step';

export const EASE: Record<EaseName, (t: number) => number> = {
  linear: (t) => t,
  in: (t) => t * t * t,
  /** Constant acceleration, like gravity. */
  fall: (t) => t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => t * t * (3 - 2 * t),
  /** Slow start, then nearly all the travel in the last third. For strikes. */
  snap: (t) => t ** 5,
  /** Small overshoot, then settle. */
  back: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  step: (t) => (t >= 1 ? 1 : 0),
};

/** 0 before `a`, 1 after `b`, eased between. */
/**
 * A flight that somebody pushes off for and lands from: `free` is the way through the air between two frames. Nobody has full speed at once, so it
 * begins `push` frames before the feet leave and ends softly after they are down. Metres over time, the same in the air.
 */
export function pushed(free: (t: number) => number, go: number, land: number, t: number, push = 4, give = 4): number {
  const join = (a: number, pa: number, va: number, b: number, pb: number, vb: number) => { const n = b - a; const u = clamp((t - a) / n, 0, 1); const [u2, u3] = [u * u, u * u * u]; return (2 * u3 - 3 * u2 + 1) * pa + (u3 - 2 * u2 + u) * n * va + (3 * u2 - 2 * u3) * pb + (u3 - u2) * n * vb; };
  const speed = (q: number) => (free(q + 0.5) - free(q - 0.5));
  const [a, b] = [go + 2.5, land - 1.5];
  if (t < a) return join(go - push, free(go), 0, a, free(a), speed(a));
  if (t > b && give > 0) return join(b, free(b), speed(b), land + give, free(land), 0);
  return free(t);
}
export const ramp = (t: number, a: number, b: number, ease: EaseName = 'inOut'): number =>
  b <= a ? (t >= a ? 1 : 0) : EASE[ease](clamp((t - a) / (b - a), 0, 1));

/**
 * Two-bone IK in 3D. `pole` is the direction the joint should bend toward.
 * A target slightly out of reach stretches the limb by up to `stretch`.
 */
export function twoBone(
  root: Vec3,
  target: Vec3,
  l1: number,
  l2: number,
  pole: Vec3,
  stretch = 1.12,
): { mid: Vec3; end: Vec3 } {
  const d = sub(target, root);
  const D = Math.max(1e-5, len(d));
  const dir = mul(d, 1 / D);
  const k = clamp(D / (l1 + l2), 1, stretch);
  const a = l1 * k;
  const b = l2 * k;
  const reach = clamp(D, Math.abs(a - b) + 1e-4, a + b - 1e-4);
  const along = (a * a - b * b + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  let p = sub(pole, mul(dir, dot(pole, dir)));
  if (len(p) < 1e-4) p = [0, 0, 1];
  p = norm(p);
  return {
    mid: add(root, add(mul(dir, along), mul(p, off))),
    end: D <= a + b ? target : add(root, mul(dir, reach)),
  };
}

/**
 * The path of something thrown, dropped or knocked away: a true arc under gravity between two frames.
 * `const at = flight(hand, [1, 0.1, 0], 60, 78)`, then draw the object at `at(f)`. It stays where it lands.
 */
export const flight = (from: Vec3, to: Vec3, start: number, land: number) => (f: number): Vec3 => {
  const T = Math.max(1, land - start);
  const u = clamp(f - start, 0, T);
  const p = lerp3(from, to, u / T);
  p[1] += (9.8 / 900 / 2) * u * (T - u);
  return p;
};

/** Smooth interpolation through (t, v) knots that never overshoots them. */
export function monotone(knots: { t: number; v: number }[], t: number): number {
  const n = knots.length;
  if (n === 0) return 0;
  if (t <= knots[0].t) return knots[0].v;
  if (t >= knots[n - 1].t) return knots[n - 1].v;
  let i = 0;
  while (i < n - 2 && t >= knots[i + 1].t) i++;
  const slope = (j: number) => (knots[j + 1].v - knots[j].v) / Math.max(1e-6, knots[j + 1].t - knots[j].t);
  const tangent = (j: number) => {
    if (j === 0 || j === n - 1) return 0;
    const s0 = slope(j - 1);
    const s1 = slope(j);
    return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
  };
  const h = knots[i + 1].t - knots[i].t;
  const u = (t - knots[i].t) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * knots[i].v +
    (u3 - 2 * u2 + u) * h * tangent(i) +
    (-2 * u3 + 3 * u2) * knots[i + 1].v +
    (u3 - u2) * h * tangent(i + 1)
  );
}

/** Seeded random generator. Never use Math.random() in a Remotion render. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
