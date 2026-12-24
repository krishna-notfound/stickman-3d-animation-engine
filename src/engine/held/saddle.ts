/**
 * Clothes of a rider. A skirt or the tails of a coat lie over the back of the animal and the legs and fall down on both sides; a cape
 * falls over the croup; in a gallop all of it blows back. Riding leaves here where the animal is, `drape` in `shape.ts` asks for it.
 */
import type { Pose } from '../actor.ts';
import { add, clamp, dot, lerp, lerp3, mul, norm, sub, type Vec3 } from '../math.ts';

/** What a rider sits on, seen from the seat. */
export interface Saddle {
  /** How much they sit: 0 beside the animal, 1 in the seat. */
  sits: number;
  /** The highest point of the seat's middle, the way it looks, its left and up. */
  at: Vec3; ahead: Vec3; left: Vec3; up: Vec3;
  /** How high the seat lies above the skin, and how large the animal is. */
  high: number; size: number;
  /** A place on the skin: metres ahead of the seat along the back, and metres down round the body, to the left (+) or right (-). */
  skin: (ahead: number, round: number) => { at: Vec3; out: Vec3 };
  /** How far the back goes on, before and behind the seat. */
  front: number; back: number;
  /** Air that comes from ahead: 0 at a walk, 1 in a full gallop. */
  wind: number;
}
const seats = new WeakMap<Vec3, () => Saddle>();
const made = new WeakMap<Vec3, Saddle>();
/** Called by riding for the hips of a frame. It is worked out only when somebody wears something that hangs. */
export const sitOn = (hips: Vec3, s: () => Saddle): void => { seats.set(hips, s); };
/** The animal under this body, if there is one. */
export function saddleOf(p: { hips: Vec3 }): Saddle | undefined {
  let v = made.get(p.hips);
  if (!v) { const s = seats.get(p.hips); if (s) made.set(p.hips, (v = s())); }
  return v;
}

const soft = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const along = (l: { a: Vec3; mid: Vec3; end: Vec3 }, t: number): Vec3 => [0, 1, 2].map((i) => {
  const c = l.mid[i] * 1.4 - (l.a[i] + l.end[i]) * 0.2;
  return (1 - t) ** 2 * l.a[i] + 2 * t * (1 - t) * c + t * t * l.end[i];
}) as Vec3;
/** How far cloth lies above the skin beside the saddle, and above the line of a leg. */
const SKIN = 0.03;
const LEG = 0.05;
/** A value that never goes over a limit and comes to it softly. */
const upTo = (x: number, most: number) => { const a = most * 0.7; return x <= a ? x : a + (most - a) * (1 - Math.exp(-(x - a) / (most - a))); };

const laid = new WeakMap<object, ReturnType<typeof layer>>();
/** The skin with the saddle on it and the legs beside it: a point where cloth can lie. */
export function lying(p: Pose, S: Saddle): ReturnType<typeof layer> {
  // Every card and shadow of a frame asks for the same.
  let v = laid.get(p.hips);
  if (!v) laid.set(p.hips, (v = layer(p, S)));
  return v;
}
function layer(p: Pose, S: Saddle): (ahead: number, round: number, off?: number) => { at: Vec3; out: Vec3 } {
  const legs = [p.legL, p.legR].map((l) => Array.from({ length: 13 }, (_, i) => along(l, 0.12 + (0.88 * i) / 12)));
  // The skin on a grid, worked out where it is needed.
  const step = 0.045;
  const rows = new Map<number, { at: Vec3; out: Vec3 }>();
  const knot = (i: number, j: number) => {
    const k = (i + 200) * 1000 + j + 400;
    let v = rows.get(k);
    if (!v) rows.set(k, (v = S.skin(i * step, j * step)));
    return v;
  };
  const skin = (a: number, c: number) => {
    const [x, y] = [a / step, c / step];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [q00, q10, q01, q11] = [knot(i, j), knot(i + 1, j), knot(i, j + 1), knot(i + 1, j + 1)];
    const mix = (k: 'at' | 'out') => lerp3(lerp3(q00[k], q10[k], x - i), lerp3(q01[k], q11[k], x - i), y - j);
    return { at: mix('at'), out: norm(mix('out')) };
  };
  return (a, c, off = 0) => {
    a = a > 0 ? upTo(a, S.front) : -upTo(-a, S.back);
    const s = skin(a, c);
    // The seat is high in front and behind.
    const seat = S.high * (1 - soft(Math.abs(c), 0.05 * S.size, 0.2 * S.size)) * (1 - soft(Math.abs(a), 0.19 * S.size, 0.27 * S.size));
    // The leather beside the seat is thick.
    const flap = S.high > 0 ? 0.03 * S.size * (1 - soft(Math.abs(c), 0.3 * S.size, 0.4 * S.size)) * (1 - soft(Math.abs(a), 0.2 * S.size, 0.3 * S.size)) : 0;
    let lift = SKIN + flap + seat * (1 + 1.1 * soft(Math.abs(a), 0.06 * S.size, 0.16 * S.size));
    const here = add(s.at, mul(s.out, lift));
    let need = 0;
    for (const q of legs[c > 0 ? 0 : 1]) {
      const [dx, dy, dz] = [q[0] - here[0], q[1] - here[1], q[2] - here[2]];
      const h = dx * s.out[0] + dy * s.out[1] + dz * s.out[2];
      const beside = Math.max(0, dx * dx + dy * dy + dz * dz - h * h);
      const over = h + LEG;
      if (over <= 0) continue;
      const wide = 0.1 + Math.max(0, h) * 0.5;
      need = Math.max(need, over * Math.exp(-Math.max(0, beside - 0.0009) / (wide * wide)));
    }
    lift += need + off;
    return { at: add(s.at, mul(s.out, lift)), out: s.out };
  };
}

/**
 * Where a point of a skirt lies on a rider. `ring` is the half width and depth of the waist. A point is given by its direction
 * (`ux` to the left, `uz` ahead), its distance from the middle and how far down the cloth it is, in metres.
 */
export function overSaddle(p: Pose, S: Saddle, ring: [number, number]): (ux: number, uz: number, d: number, down: number) => Vec3 {
  const lie = lying(p, S);
  // From the waist down to the seat the cloth goes round the hips.
  const drop = Math.max(0, dot(sub(p.hips, S.at), S.up));
  return (ux, uz, d, down) => {
    const L = Math.max(0, down - drop * 0.6);
    const w = S.wind;
    // Folds of the skirt: how far a point stands out from the smooth waist.
    const fold = Math.sin(Math.atan2(ux, uz) * 9) * 0.012 * soft(L, 0.05, 0.3);
    const loose = soft(L, 0.06, 0.42);
    // Spread out like an apron: far down at the sides, less far before and behind.
    const side = Math.sign(ux) * Math.abs(ux) ** 0.55;
    const fore = Math.sign(uz) * Math.abs(uz) ** 0.8;
    const c = side * (ring[0] + L * 0.98);
    let a = fore * (ring[1] + 0.02 + L * (uz > 0 ? 0.36 : 0.44));
    // The thighs carry it ahead a little.
    a += 0.08 * soft(Math.abs(c), 0.12, 0.3) * (1 - soft(Math.abs(c), 0.4, 0.7)) * (1 - w * 0.6);
    const beat = Math.sin(p.frame * 0.82 - L * 9 + ux * 1.7 + uz);
    a -= w * loose * (0.1 + 0.3 * L + 0.035 * beat) * (uz > 0.5 ? 0.6 : 1);
    const free = soft(Math.abs(c) + (a < 0 ? -a : 0), 0.22, 0.6);
    const off = fold + w * loose * free * (0.05 + 0.03 * beat + (uz < 0 ? 0.1 * L : 0)) + Math.max(0, d - ring[0]) * 0.05;
    return lie(a, c, Math.max(-0.008, off)).at;
  };
}

/** How a loose piece hangs that is no skirt: from which height, and the way of its middle line in the space of the body. */
export type Trail = { way: 'cape'; top: number; mid: (y: number) => number } | { way: 'scarf'; top: number; low: number; az: number; line: (t: number) => Vec3; ring: (az: number) => Vec3 };

interface Space { at: Vec3; x: Vec3; y: Vec3; z: Vec3; fat: number; tall: number }
/** Capes and the ends of scarfs of a rider, for points in the space of the body. */
export function trailing(p: Pose, F: Space, S: Saddle): (t: Trail) => (q: Vec3) => Vec3 {
  const world = (q: Vec3): Vec3 => [0, 1, 2].map((k) => F.at[k] + F.x[k] * q[0] * F.fat + F.y[k] * q[1] * F.tall + F.z[k] * q[2] * F.fat) as Vec3;
  const back = norm([-S.ahead[0], 0, -S.ahead[2]]);
  const leans = Math.atan2(-dot(F.y, back), F.y[1]);
  const w = S.wind;
  const heading = (angle: number): Vec3 => add(mul(back, Math.sin(angle)), [0, -Math.cos(angle), 0]);
  let lie: ReturnType<typeof lying> | undefined;
  const cape = (t: Extract<Trail, { way: 'cape' }>) => {
    const H = 0.03;
    const N = 48;
    lie ??= lying(p, S);
    const line: { at: Vec3; out: Vec3; a: number; rests: number }[] = [];
    let at = world([0, t.top, t.mid(t.top)]);
    let touch = 0;
    for (let i = 0; i <= N; i++) {
      const s = i * H;
      // In the wind it stands off the back in a long soft wave.
      const wave = w * 0.12 * Math.sin(p.frame * 0.62 - s * 7) * soft(s, 0.05, 0.5);
      const angle = Math.max(leans, w * (1.36 + 0.1 * Math.sin(p.frame * 0.21)) * soft(s, -0.08, 0.34)) + wave + 0.1 * (1 - w) * soft(s, 0.1, 0.4);
      const a = dot(sub(at, S.at), S.ahead);
      let dir = heading(angle);
      if (a < 0.02 && a > -S.back) {
        const top = lie(a, 0, 0.012);
        const gap = dot(sub(at, top.at), S.up);
        // Close above the croup it turns and lies down on it, and slides back over it.
        const near = 1 - soft(gap, 0, 0.12);
        touch = Math.max(touch * 0.9, near);
        if (near > 0) {
          const level = mul(S.ahead, -1);
          dir = norm(lerp3(dir, level, near));
          if (gap < 0) at = add(at, mul(S.up, -gap));
        }
      } else touch *= 0.8;
      // Outward: away from the back of the rider.
      const n = Math.abs(dir[1]) > 0.995 ? back : norm(add(mul(back, -dir[1]), mul([0, 1, 0], dot(dir, back))));
      line.push({ at, out: n, a, rests: touch });
      at = add(at, mul(dir, H));
    }
    return (q: Vec3): Vec3 => {
      const s = Math.max(0, (t.top - q[1]) * F.tall);
      const k = Math.min(N - 1e-6, s / H);
      const i = Math.floor(k);
      const [A, B] = [line[i], line[i + 1]];
      const u = k - i;
      const m = lerp3(A.at, B.at, u);
      const out = norm(lerp3(A.out, B.out, u));
      const rests = lerp(A.rests, B.rests, u);
      // It wraps the shoulders at its top and opens further down.
      const deep = (t.mid(q[1]) - q[2]) * F.fat * lerp(1, 0.3, soft(s, 0.12, 0.45));
      const x = q[0] * F.fat;
      const ripple = w * 0.03 * soft(s, 0.15, 0.6) * Math.sin(p.frame * 0.8 - s * 8 + q[0] * 9);
      const free = add(add(m, mul(F.x, x)), mul(out, deep + ripple));
      // Before the first point of the line: where it is sewn.
      const sewn = world(q);
      const hung = lerp3(sewn, free, soft(s, 0, 0.1));
      if (rests < 0.01) return hung;
      const a = lerp(A.a, B.a, u);
      const flat = lie!(a, x, 0.012 + Math.max(0, deep) * 0.25);
      return lerp3(hung, flat.at, rests);
    };
  };
  const scarf = (t: Extract<Trail, { way: 'scarf' }>) => {
    const k = Math.sign(t.az) || 1;
    const blown = soft(w, 0.1, 0.8);
    const long = (t.top - t.low) * F.tall;
    const turn = Math.max(0.2, 0.85 - Math.abs(t.az));
    const r = Math.hypot(t.ring(t.az)[0], t.ring(t.az)[2]);
    const arc = turn * r * 1.15;
    /** Round the neck to the shoulder, and from there free in the air. */
    const way = (s: number): { at: Vec3; out: Vec3 } => {
      const az = t.az + k * turn * Math.min(1, s / arc);
      const p0 = t.ring(az);
      const out = norm(add(mul(F.x, Math.sin(az)), mul(F.z, Math.cos(az))));
      const c = world(p0);
      if (s <= arc) return { at: add(c, mul(out, 0.012)), out };
      const e = s - arc;
      const wave = 0.05 * soft(e, 0, 0.25) * Math.sin(p.frame * 0.9 - e * 13 + k);
      const lift = 0.02 * soft(e, 0, 0.2) * Math.sin(p.frame * 0.55 - e * 8);
      return { at: add(add(add(c, mul(out, 0.012 + 0.05 * soft(e, 0, 0.1) + wave)), mul(back, e)), [0, lift - e * 0.22, 0]), out };
    };
    return (q: Vec3): Vec3 => {
      const u = (t.top - q[1]) / (t.top - t.low);
      const rest = world(q);
      if (blown <= 0) return rest;
      const mid = t.line(u);
      const off: Vec3 = [q[0] - mid[0], 0, q[2] - mid[2]];
      const az = t.az;
      const across = off[0] * Math.cos(az) - off[2] * Math.sin(az);
      const thick = off[0] * Math.sin(az) + off[2] * Math.cos(az);
      const s = Math.max(0, u * long);
      const [a, b] = [way(s), way(s + 0.01)];
      const dir = norm(sub(b.at, a.at));
      const out = norm(sub(a.out, mul(dir, dot(a.out, dir))));
      const wide: Vec3 = [dir[1] * out[2] - dir[2] * out[1], dir[2] * out[0] - dir[0] * out[2], dir[0] * out[1] - dir[1] * out[0]];
      const there = add(a.at, add(mul(out, thick), mul(wide, across * -k)));
      return lerp3(rest, there, blown * soft(s, -0.01, 0.05));
    };
  };
  return (t) => (t.way === 'cape' ? cape(t) : scarf(t));
}
