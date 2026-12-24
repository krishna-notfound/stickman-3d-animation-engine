/**
 * What goes round the end of a limb: the shaft of a boot, the cuff of a glove, a watch strap, bangles. They follow the bend
 * of the arm or leg and fit what is inside them, so nobody stands loosely in an open ring. Both styles use these numbers.
 */
import type { Art } from './draw.ts';
import { clamp, lerp, len, sub, type Vec3 } from './math.ts';

export interface Cuff {
  on: 'hand' | 'foot';
  color: string;
  /** Distances along the limb from its end upward, thickness and widening, in metres. */
  from: number; to: number; radius: number; flare: number;
  shine: number;
  /** The most room between it and the limb. */
  gap?: number;
}
export interface Band { cuff: Cuff; color: string; shine: number; at: Vec3[]; r: number[]; /** Lies under a wide sleeve. */ under: boolean; /** Where its upper edge is on the path, 0 to 1. */ top: number; /** Radius of what comes out of it. */ inner: number }
export interface Dressed { bands: Band[]; /** Wide trousers end here (0 to 1 on the path), bunched up on the boot. */ stop?: number; /** Trousers over the boot must be at least this wide at their end. */ bell?: number }

export const ARM = 0.0205;
export const LEG = 0.0215;
/** Radius of sleeves and trousers that are `wide: 1`. */
export const SLEEVE = 0.0275;
export const TROUSER = 0.0295;
/** Trousers thicker than this do not fit into a boot: they bunch up on its edge. */
const TUCK = 0.0365;

/** A limb as one smooth curve that passes near its joint. */
export function limbPath(l: { a: Vec3; mid: Vec3; end: Vec3 }, n = 22): Vec3[] {
  const c = [0, 1, 2].map((i) => l.mid[i] * 1.4 - (l.a[i] + l.end[i]) * 0.2);
  return Array.from({ length: n + 1 }, (_, k): Vec3 => {
    const t = k / n;
    return [0, 1, 2].map((i) => (1 - t) ** 2 * l.a[i] + 2 * t * (1 - t) * c[i] + t * t * l.end[i]) as Vec3;
  });
}

/** Radius of the trouser legs, or 0 for bare legs: a skirt over them lies that much higher. */
export const trouserRadius = (art: Art): number => (art.legs === false || !art.trousers ? 0 : TROUSER * (art.trousers.wide ?? 1) * Math.max(1, art.limb ?? 1));

/** Fits everything worn round the end of a limb. `path` runs from the shoulder or hip to the hand or foot. */
export function dressLimb(path: Vec3[], on: 'hand' | 'foot', art: Art): Dressed {
  const list = art.cuffs?.filter((c) => c.on === on) ?? [];
  if (!list.length) return { bands: [] };
  const n = path.length - 1;
  // Distance of every point of the path from the end of the limb.
  const far = new Array<number>(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) far[i] = far[i + 1] + len(sub(path[i], path[i + 1]));
  const whole = far[0];
  const spot = (s: number): { t: number; p: Vec3 } => {
    if (s <= 0) {
      // A little beyond the end, straight on.
      const d = sub(path[n], path[n - 1]);
      const k = -s / Math.max(1e-6, len(d));
      return { t: 1, p: [0, 1, 2].map((i) => path[n][i] + d[i] * k) as Vec3 };
    }
    let i = n;
    while (i > 1 && far[i - 1] < s) i--;
    const k = clamp((s - far[i]) / Math.max(1e-6, far[i - 1] - far[i]), 0, 1);
    return { t: (i - k) / n, p: [0, 1, 2].map((a) => lerp(path[i][a], path[i - 1][a], k)) as Vec3 };
  };
  const thick = Math.max(1, art.limb ?? 1);
  const bare = (on === 'hand' ? ARM : LEG) * (art.limb ?? 1);
  const cloth = on === 'hand' ? (art.arms === false ? undefined : art.sleeves) : art.legs === false ? undefined : art.trousers;
  const wide = cloth ? (on === 'hand' ? SLEEVE : TROUSER) * (cloth.wide ?? 1) * thick * 1.03 : 0;
  const end = cloth ? clamp(cloth.length ?? 0.9, 0.05, 1) * 0.97 : 0;
  const over = on === 'foot' && art.tuck === false;
  const shift = on === 'hand' ? Math.max(0, 0.03 * (art.handSize ?? 1) * Math.max(1, thick * 0.85) - Math.min(...list.map((c) => c.from))) : 0;
  const most = whole * (on === 'hand' ? 0.3 : 0.4);
  const top = Math.min(most, Math.max(...list.map((c) => c.to)) + shift);
  const covered = !!cloth && spot(top).t < end - 0.004;
  const tucks = on === 'foot' && covered && !over && top > 0.075;
  const loose = covered && !tucks && wide > TUCK;
  const inner = covered && !over && !loose ? (tucks ? Math.min(wide, TUCK) : wide) : bare;
  const bands = list.map((c): Band => {
    const [a, b] = [Math.min(most * 0.96, c.from + shift), Math.min(most, c.to + shift)];
    const steps = b - a > 0.06 ? 7 : 3;
    const at: Vec3[] = [];
    const r: number[] = [];
    // Pieces worn on one limb share one measure, so a rim stays a little wider than the shaft under it.
    const room = (s: number) => clamp(lerp(c.radius, c.radius + c.flare, clamp((s - a) / Math.max(1e-6, b - a), 0, 1)), inner + 0.0045, inner + (c.gap ?? 0.0095));
    for (let i = 0; i <= steps; i++) {
      const s = lerp(a, b, i / steps);
      at.push(spot(s).p);
      r.push(room(s));
    }
    return { cuff: c, color: c.color, shine: c.shine, at, r, under: over || loose, top: spot(b).t, inner };
  }).sort((p, q) => q.top - p.top);
  // A rim that lies on another piece stands out from it.
  for (let i = 1; i < bands.length; i++) for (let j = 0; j < i; j++) {
    const below = bands[j];
    if (bands[i].top < below.top && len(sub(bands[i].at[0], below.at[below.at.length - 1])) < 0.03) bands[i].r = bands[i].r.map((v) => Math.max(v, below.r[below.r.length - 1] + 0.0025));
  }
  const last = bands[bands.length - 1];
  return { bands, stop: tucks && wide > TUCK ? last.top + 0.012 : undefined, bell: over && covered ? Math.max(...bands.flatMap((b) => b.r)) + 0.008 : undefined };
}
