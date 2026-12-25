/** What a weapon is carried in: a scabbard, a holster, loops of leather, a pouch. Shapes only, in the space of the weapon: grip at 0, tip up. */
import { clamp, lerp, type Vec3 } from '../../math.ts';
import { curve, Sculpt, tone, type Paint } from '../../solid/sculpt.ts';
import type { Weapon, WeaponColors } from './weapons.ts';

export type CoverKind = 'sheath' | 'holster' | 'loops' | 'pouch';
/** The mouth of the cover, along the weapon from its grip. A weapon is free when its tip has passed it. */
export const mouthOf = (w: Weapon): number => (coverOf(w) === 'sheath' ? 0.07 * (w.scale ?? 1) : coverOf(w) === 'holster' ? 0.03 : 0);
export const coverOf = (w: Weapon): CoverKind => w.cover ?? (w.sheath ? 'sheath' : 'loops');

/** The scabbard of a blade: it follows the curve of the steel. */
export function sheathSculpt(s: Sculpt, w: Weapon, colors: WeaponColors): void {
  const k = 1 / (w.scale ?? 1);
  const long = w.long * k;
  const c = { color: colors.color ?? w.sheath!.color, accent: colors.accent ?? w.sheath!.accent ?? tone(w.sheath!.color, 0.3) };
  const bend = (y: number) => -(w.bend?.(y / k) ?? 0) * k;
  const wide = (w.wide ?? 0.024) * k * (w.sheath!.wide ?? 1) + 0.014;
  const tube = (from: number, to: number, r: (t: number) => number, color: string, ink: number, shine = 0) => s.tube(curve(12, (t) => { const y = lerp(from, to, t); return [bend(y), y, 0]; }), r, { color, ink, shine }, { flat: 0.5, up: [0, 0, 1], sides: 14 });
  tube(0.075, long + 0.005, (t) => wide * (1 - 0.35 * Math.max(0, (t - 0.75) / 0.25) ** 2), c.color, 1);
  tube(0.07, 0.12, () => wide + 0.005, c.accent, 0.9, 0.7);
  tube(long - 0.07, long + 0.012, (t) => (wide + 0.004) * (0.9 - 0.4 * t), c.accent, 0.9, 0.7);
  tube(0.2, 0.225, () => wide + 0.005, c.accent, 0.7, 0.7);
}
/** The bending limbs and the string of a bow. `q` is how far it is drawn, 0 to 1. */
export function bowSculpt(s: Sculpt, color: string, accent: string, q: number): void {
  const tips: Vec3[] = [];
  for (const k of [1, -1]) {
    const [tx, ty] = [-0.1 - 0.17 * q, 0.56 - 0.075 * q];
    const p = (t: number): Vec3 => [0.05 * Math.sin(t * Math.PI * 0.9) * (1 - 0.6 * q) + tx * t * t + 0.035 * Math.max(0, t - 0.82) * 5, k * lerp(0.05, ty, t), 0];
    s.tube(curve(14, p), (t) => 0.0185 - 0.0095 * t, { color, ink: 1 }, { sides: 10, flat: 1.2 });
    s.ball(p(1), 0.0125, { color: accent, ink: 0.8, shine: 0.6 });
    tips.push(p(0.97));
  }
  const nock: Vec3 = [Math.min(tips[0][0], tips[1][0]) - 0.01 - 0.27 * q, 0, 0];
  s.tube([tips[0], nock, tips[1]], 0.0055, { color: '#efe6d2', ink: 0.35 }, { sides: 6 });
}

const LEATHER = '#6b4329';
const paint = (color: string, ink = 0.8, shine = 0.2): Paint => ({ color, ink, shine });
/** Everything that stays on the body when the weapon is drawn. */
export function coverSculpt(s: Sculpt, w: Weapon, colors: WeaponColors = {}, rings: readonly number[] = w.hold ?? [0.1, 0.34], inner: 1 | -1 = 1): void {
  const kind = coverOf(w);
  if (kind === 'sheath') return sheathSculpt(s, w, colors);
  const color = colors.color ?? w.sheath?.color ?? LEATHER;
  const accent = colors.accent ?? '#d9b45a';
  if (kind === 'holster') {
    // Open at the top; the grip stands out of it. It is as long as the barrel.
    const L = w.long / (w.scale ?? 1);
    const X = (w.mid ?? 0.004) / (w.scale ?? 1);
    const at = (t: number): Vec3 => [lerp(X, X - 0.004, t), lerp(0.045, L + 0.02, t), 0];
    s.tube(curve(8, at), (t) => 0.047 - 0.014 * t, paint(color, 1, 0.3), { flat: 0.56, up: [0, 0, 1], sides: 14 });
    s.tube([[X, 0.042, 0], [X, 0.066, 0]], 0.051, paint(tone(color, -0.2), 0.8, 0.3), { flat: 0.56, up: [0, 0, 1], sides: 14 });
    s.ball([X, 0.085, 0.024], [0.012, 0.012, 0.006], paint(accent, 0.5, 0.9), { detail: 10 });
  } else if (kind === 'pouch') {
    s.ball([0, 0, 0], [0.055, 0.05, 0.03], paint(color, 1, 0.2), { square: 0.5, detail: 18 });
    s.ball([0, 0.024, 0.006], [0.058, 0.026, 0.031], paint(tone(color, -0.18), 0.9, 0.2), { square: 0.45, detail: 18 });
    s.ball([0, 0.006, 0.036], [0.01, 0.01, 0.006], paint(accent, 0.5, 0.9), { detail: 10 });
  } else {
    // Two rings of leather that hold a pole, a gun or an axe, on a strip that lies on the body: so they hang on something when they are empty.
    const X = (w.mid ?? 0) / (w.scale ?? 1);
    const [lo, hi] = [Math.min(...rings) - 0.04, Math.max(...rings) + 0.04];
    s.tube([[X, lo, inner * 0.034], [X, hi, inner * 0.034]], 0.026, paint(tone(color, -0.12), 0.8, 0.2), { flat: 0.3, up: [0, 0, 1], sides: 10 });
    for (const y of rings) s.tube(curve(14, (t) => [X + Math.cos(t * Math.PI * 2) * 0.027, y, Math.sin(t * Math.PI * 2) * 0.027]).slice(0, 14), 0.011, paint(color, 0.8, 0.2), { loop: true, sides: 7 });
  }
}
/** Rounded for storing: a bow is built in 24 steps of its draw. */
export const bowStep = (d: number): number => Math.round(clamp(d, 0, 1) * 24) / 24;
