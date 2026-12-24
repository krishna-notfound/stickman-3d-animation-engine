/**
 * Coats: small functions that colour an animal, stacked with `layers`. The first one that answers wins.
 *
 *   coat: layers(socks('#ffffff', 0.6), patches('#2b2226', { seed: 3 }), belly('#fff3df'))
 *
 * `u` runs along the part. `v` runs round it: 0 belly, 0.25 left, 0.5 back, 0.75 right.
 */
import { clamp, seeded } from '../../math.ts';

export type CoatPlace = 'trunk' | 'neck' | 'head' | 'legF' | 'legH' | 'tail';
/** A colour, or null for the base colour of the animal. */
export type CoatLayer = (place: CoatPlace, u: number, v: number) => string | null;
type Places = { on?: readonly CoatPlace[] };

const has = (o: Places, usual: readonly CoatPlace[], place: CoatPlace) => (o.on ?? usual).includes(place);
/** Distance round the part from `v` to `w`, 0 to 0.5. */
const round = (v: number, w: number) => {
  const d = Math.abs(v - w) % 1;
  return Math.min(d, 1 - d);
};
/** How far from the back: 0 on the spine, 1 in the middle of the belly. */
const down = (v: number) => round(v, 0.5) * 2;
const PLACE_SEED: Record<CoatPlace, number> = { trunk: 0, neck: 101, head: 202, legF: 303, legH: 404, tail: 505 };
/** A soft wave without a visible beat, about -1 to 1. */
const wave = (x: number, k: number) => 0.6 * Math.sin(x * 2.1 + k * 1.7) + 0.4 * Math.sin(x * 4.7 + k * 3.1);

/** Several coats on top of each other, the topmost first. */
export const layers = (...coats: CoatLayer[]): CoatLayer => (place, u, v) => {
  for (const c of coats) {
    const color = c(place, u, v);
    if (color) return color;
  }
  return null;
};

/** One colour for whole parts. */
export const whole = (color: string, on: readonly CoatPlace[]): CoatLayer => (place) => (on.includes(place) ? color : null);

/** Light underside. `wide` is how far it reaches up the sides, 0 to 1. */
export const belly = (color: string, o: { wide?: number } & Places = {}): CoatLayer => (place, u, v) =>
  has(o, ['trunk', 'neck'], place) && (place !== 'trunk' || u > 0.1) && down(v) > 1 - (o.wide ?? 0.3) + 0.022 * wave(u * 2.6, 1) ? color : null;

/** Dark back, like a blanket. `deep` is how far it hangs down the sides, 0 to 1. */
export const back = (color: string, o: { deep?: number; from?: number; to?: number } & Places = {}): CoatLayer => (place, u, v) => {
  if (!has(o, ['trunk'], place) || u < (o.from ?? 0) || u > (o.to ?? 1)) return null;
  return down(v) < (o.deep ?? 0.5) + 0.025 * wave(u * 3, 2) ? color : null;
};

/** Feet and lower legs in another colour. `from` is where they begin: 0 at the top of the leg, 1 at the ground. */
export const socks = (color: string, from = 0.6, o: Places = {}): CoatLayer => (place, u, v) =>
  has(o, ['legF', 'legH'], place) && u > from + 0.025 * Math.sin(v * Math.PI * 4) ? color : null;

/** The end of the part: a dark muzzle on the head, a tuft on the tail. */
export const tip = (color: string, place: CoatPlace, from: number): CoatLayer => (p, u) => (p === place && u > from ? color : null);

/** A stripe down the middle of the face. */
export const blaze = (color: string, o: { wide?: number; from?: number; to?: number } = {}): CoatLayer => (place, u, v) =>
  place === 'head' && u > (o.from ?? 0.1) && u < (o.to ?? 1) && round(v, 0.5) < (o.wide ?? 0.07) * (0.75 + 0.5 * u) ? color : null;

/** Large soft patches, as on a cow. `amount` is the share that is covered, about. */
export function patches(color: string, o: { seed?: number; amount?: number; size?: number; /** Length of the part divided by its girth. */ long?: number } & Places = {}): CoatLayer {
  const { seed = 1, amount = 0.45, size = 0.2, long = 0.62 } = o;
  const spots = new Map<CoatPlace, { u: number; v: number; r: number; k: number }[]>();
  const find = (place: CoatPlace) => {
    let list = spots.get(place);
    if (list) return list;
    const r = seeded(seed * 977 + PLACE_SEED[place]);
    const n = Math.max(2, Math.round((amount * long) / (Math.PI * size * size * 0.8)));
    list = [];
    // Each new patch takes the emptiest of a few places, so they never melt into one.
    for (let i = 0; i < n; i++) {
      let best = { u: 0, v: 0, r: 0, k: 0 };
      let far = -1;
      for (let t = 0; t < 8; t++) {
        const c = { u: r(), v: r(), r: size * (0.7 + 0.6 * r()), k: r() * 9 };
        const d = Math.min(9, ...list.map((q) => Math.hypot((q.u - c.u) * long, round(q.v, c.v))));
        if (d > far) [far, best] = [d, c];
      }
      list.push(best);
    }
    spots.set(place, list);
    return list;
  };
  return (place, u, v) => {
    if (!has(o, ['trunk', 'neck'], place)) return null;
    for (const p of find(place)) {
      const dx = (u - p.u) * long;
      const dy = ((v - p.v + 1.5) % 1) - 0.5;
      const a = Math.atan2(dy, dx);
      if (Math.hypot(dx, dy) < p.r * (1 + 0.2 * Math.sin(a * 2 + p.k) + 0.13 * Math.sin(a * 3 + p.k * 2))) return color;
    }
    return null;
  };
}

/** Small spots in even rows, shifted from row to row. `ring` leaves the middle of each spot in another colour. */
export function spots(color: string, o: { rows?: number; size?: number; long?: number; ring?: string; /** Only this far down from the back, 0 to 1. */ reach?: number; seed?: number } & Places = {}): CoatLayer {
  const { rows = 12, size = 0.3, long = 0.62, reach = 1, seed = 5 } = o;
  return (place, u, v) => {
    if (!has(o, ['trunk', 'neck'], place) || down(v) > reach) return null;
    const y = v * rows;
    const j = Math.floor(y);
    const x = u * long * rows + (j % 2 ? 0.5 : 0);
    const i = Math.floor(x);
    const r = seeded(seed * 131 + i * 71 + (((j % rows) + rows) % rows) * 997 + PLACE_SEED[place]);
    const [cx, cy, s] = [0.5 + (r() - 0.5) * 0.34, 0.5 + (r() - 0.5) * 0.34, size * (0.75 + 0.5 * r())];
    const d = Math.hypot(x - i - cx, y - j - cy);
    if (d > s) return null;
    return o.ring && d < s * 0.5 ? o.ring : color;
  };
}

/** Pointed stripes that start on the back and run out on the sides; rings round legs and tail. */
export function stripes(color: string, o: { count?: number; wide?: number; /** How far down they reach, 0 to 1. */ reach?: number; rings?: number } & Places = {}): CoatLayer {
  const { count = 9, wide = 0.42, reach = 0.78, rings = 5 } = o;
  return (place, u, v) => {
    if (!has(o, ['trunk', 'neck', 'legF', 'legH', 'tail'], place)) return null;
    const limb = place === 'legF' || place === 'legH' || place === 'tail';
    const n = limb ? rings : place === 'neck' ? Math.max(2, Math.round(count * 0.35)) : count;
    const d = down(v);
    const x = u * n + (limb ? 0 : 0.16 * wave(d * 3 + Math.floor(u * n), 4));
    const i = Math.floor(x);
    // Every second stripe is shorter, which is what makes it a tiger and not a football shirt.
    const end = limb ? 1.4 : reach * (i % 2 ? 0.68 : 1);
    const w = wide * clamp(1 - d / end, 0, 1) ** 0.6;
    return Math.abs(x - i - 0.5) < w / 2 ? color : null;
  };
}
