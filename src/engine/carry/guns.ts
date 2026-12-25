/**
 * What shoots or is thrown: its weight, its kick, its flash, what moves on it, and its shape. The barrel points to +X, up is +Y, the palm is
 * at 0. In metres. This is the only shape there is: in the holster, in the hand, shooting and on the ground it is the same one, because
 * every gun is entered here as a weapon to wear as well.
 */
import { nearest } from '../custom.ts';
import type { Vec3 } from '../math.ts';
import { curve, tone, type Paint, type Sculpt } from '../solid/sculpt.ts';
import { bowSculpt } from '../fight/blades/covers.ts';
import { defineWeapon, weaponOf, type Weapon, type WeaponColors } from '../fight/blades/weapons.ts';

export type GunName = 'pistol' | 'revolver' | 'rifle' | 'shotgun' | 'machine gun' | 'plane gun' | 'bow' | 'crossbow' | 'star' | 'knife' | 'stone' | (string & {});
export type Missile = 'arrow' | 'bolt' | 'star' | 'knife' | 'stone';
export interface Gun {
  name: string;
  words?: string[];
  /** How it is held: one hand, at the shoulder, on a mount that carries it, as a bow, or thrown. */
  hold: 'one' | 'shoulder' | 'mount' | 'bow' | 'throw';
  /** 0 to 1: how hard it pushes the one who shoots. A light gun jumps more, a heavy one pushes more. */
  kick: number; jump: number;
  /** Length of the flash in metres; 0 has none. */
  flash: number;
  smoke: number;
  /** Metres that the bullet flies in one frame of the film. Slower than real, so that cause and effect are seen one after the other. */
  speed: number;
  /** Radius of the hole it makes in sheet metal. Small: a hole is as wide as a finger. */
  hole: number;
  /** Shotgun: how many small ones, and how far apart after one metre. */
  pellets?: number; open?: number;
  muzzle: Vec3;
  /** Where the empty case comes out, how long and thick it is, and how many frames after the shot. */
  out?: { at: Vec3; long: number; r: number; color: string; late: number };
  /** Second hand, and the end that lies against the shoulder. */
  second?: Vec3; butt?: Vec3;
  /** What moves: metres that it slides back, and when it is back and home again, in frames after the shot. */
  moves?: { back: number; at: number; home: number; from?: number };
  /** The drum of a revolver. */
  drum?: { at: Vec3; r: number; long: number };
  /** Fewest frames between two shots. */
  every: number;
  /** Stays stuck where it hits. */
  missile?: Missile;
  /** Does not turn: a needle with feathers. Turns in the way of the flight, for what is thrown. */
  spin?: number;
  body: (s: Sculpt, c: GunColors) => void;
  /** The part that slides. */
  slide?: (s: Sculpt, c: GunColors) => void;
  /** Colours: of the metal, and of the grip or the stock. */
  metal?: string; grip?: string;
  /** Its name as something to wear, when it is another one. Guns on a mount are not worn. */
  worn?: string;
  /** Smaller or larger than life, as it hangs on this body. */
  size?: number;
}
export interface GunColors { metal: string; grip: string; light: string }
export const GUN_COLORS: GunColors = { metal: '#3b3f49', grip: '#6d4527', light: '#7d8494' };
/** Colours of one gun. `metal` and `grip` as somebody has chosen them; the bright parts follow the metal. */
export const gunColors = (g: Gun, o: Partial<GunColors> = {}): GunColors => { const metal = o.metal ?? g.metal ?? GUN_COLORS.metal; return { metal, grip: o.grip ?? g.grip ?? GUN_COLORS.grip, light: o.light ?? (metal === GUN_COLORS.metal ? GUN_COLORS.light : tone(metal, 0.33)) }; };
/** In a design `color` is what one sees first: the metal of a pistol, the wood of a rifle. */
export const wornColors = (g: Gun, c: WeaponColors): Partial<GunColors> => (g.hold === 'one' ? { metal: c.color, grip: c.accent } : { metal: c.accent, grip: c.color });

/** A flat piece with a soft edge: an outline in x and y, `h` is half of its thickness. */
export function plate(s: Sculpt, outline: [number, number][], h: number, paint: Paint, z = 0): Sculpt {
  const c: [number, number] = [outline.reduce((a, p) => a + p[0], 0) / outline.length, outline.reduce((a, p) => a + p[1], 0) / outline.length];
  const ring = (k: number, d: number): Vec3[] => outline.map(([x, y]) => { const l = Math.hypot(x - c[0], y - c[1]) || 1; const q = Math.max(0, 1 - k / l); return [c[0] + (x - c[0]) * q, c[1] + (y - c[1]) * q, z + d]; });
  const e = Math.min(0.003, h * 0.5);
  return s.rings([ring(e, -h), ring(0, -h + e), ring(0, h - e), ring(e, h)], paint);
}
const bar = (s: Sculpt, x0: number, x1: number, y: number, r: number, paint: Paint, z = 0) => s.tube([[x0 + r, y, z], [x1 - r, y, z]], r, paint, { sides: 12 });
const guard = (s: Sculpt, x: number, y: number, r: number, c: GunColors) => s.tube(curve(12, (t) => { const a = Math.PI * (0.02 - 1.04 * t); return [x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r, 0]; }), 0.0036, { color: c.metal, ink: 0.55 }, { sides: 6 });

const guns = new Map<string, Gun>();
const key = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '');
/** Everything written inside is turned: from the space of a gun into that of a weapon, whose tip points up and whose sights look to +X. */
function asWeapon(s: Sculpt, draw: () => void, map: (p: Vec3) => Vec3 = (p) => [p[1], p[0], -p[2]]): void {
  const was = s['warp'];
  s['warp'] = was ? (p) => was(map(p)) : map;
  draw();
  s['warp'] = was;
}
/** The drum in its place, unturned. */
export function drumSculpt(s: Sculpt, d: NonNullable<Gun['drum']>, c: GunColors, at: Vec3 = [0, 0, 0]): void {
  const n = 36;
  const ring = (x: number, k: number): Vec3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; const r = d.r * k * (1 - 0.14 * Math.max(0, Math.cos(a * 6)) ** 6); return [at[0] + x, at[1] + Math.cos(a) * r, at[2] + Math.sin(a) * r]; });
  s.rings([ring(-d.long / 2, 0.9), ring(-d.long / 2 + 0.004, 1), ring(d.long / 2 - 0.004, 1), ring(d.long / 2, 0.9)], { color: c.light, ink: 0.6, shine: 0.8 });
}
/** An own gun: `defineGun('cannon', { ...gunOf('shotgun'), kick: 1.4, flash: 0.9, body: (s, c) => { ... } })`. It can be worn as well: `carry: [{ weapon: 'cannon' }]`. */
export function defineGun(name: string, g: Omit<Gun, 'name' | 'size'> & { name?: string; size?: number }): string {
  const gun: Gun = { ...g, name, worn: g.missile && g.hold !== 'shoulder' ? g.worn : undefined, size: undefined };
  guns.set(key(name), gun);
  if (gun.hold !== 'one' && gun.hold !== 'shoulder') return name;
  const one = gun.hold === 'one';
  const c = gunColors(gun);
  const long = gun.muzzle[0];
  const back = one ? 0.045 : -(gun.butt?.[0] ?? -0.25);
  defineWeapon(name, {
    as: one ? 'mace' : 'staff', long, end: back, blunt: true, words: gun.words, gun: true, mid: gun.muzzle[1] * (one ? 0.92 : 0.7),
    ...(one ? { cover: 'holster' as const, thick: 0.018, round: 0.0165 } : { thick: 0.024, round: 0.0165, grip2: gun.second?.[0], hold: [-0.1, Math.min(0.36, long * 0.72)] as [number, number] }),
    color: one ? c.metal : c.grip, accent: one ? c.grip : c.metal,
    sculpt: (s, w) => { const q = gunColors(gun, wornColors(gun, w)); asWeapon(s, () => { gun.body(s, q); gun.slide?.(s, q); if (gun.drum) drumSculpt(s, gun.drum, q, gun.drum.at); }); },
  });
  return name;
}
/** The name under which it hangs on somebody. */
export const wornName = (g: Gun): string => g.worn ?? g.name;
const sizes = new Map<string, { of: Gun; made: Gun }>();
/** The same gun in the size in which it is worn, with all its measures. */
export function sizedGun(g: Gun, k = 1): Gun {
  if (Math.abs(k - 1) < 0.005) return g;
  const id = `${g.name}*${k}`;
  const had = sizes.get(id);
  if (had?.of === g) return had.made;
  const m = (v: Vec3): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
  const made: Gun = { ...g, size: k, muzzle: m(g.muzzle), second: g.second && m(g.second), butt: g.butt && m(g.butt), out: g.out && { ...g.out, at: m(g.out.at), long: g.out.long * k, r: g.out.r * k }, moves: g.moves && { ...g.moves, back: g.moves.back * k } };
  sizes.set(id, { of: g, made });
  return made;
}
export function gunOf(name: GunName): Gun {
  const k = key(name);
  const g = guns.get(k) ?? [...guns.values()].find((v) => v.words?.some((w) => key(w) === k));
  if (g) return g;
  const near = nearest(name, gunNames());
  throw new Error(`Unknown gun "${name}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${gunNames().join(', ')}.`);
}
export const gunNames = (): string[] => [...guns.values()].map((g) => g.name);

const GRIP: [number, number][] = [[-0.028, 0.04], [0.026, 0.04], [0.012, -0.05], [-0.046, -0.056]];
defineGun('pistol', {
  words: ['gun', 'handgun', 'automatic', 'blaster', 'tamancha'], hold: 'one', kick: 0.4, jump: 0.42, flash: 0.17, smoke: 0.45, speed: 15, hole: 0.0085, every: 5,
  muzzle: [0.176, 0.062, 0], out: { at: [0.045, 0.078, -0.014], long: 0.026, r: 0.0062, color: '#e0b04a', late: 1 }, moves: { back: 0.036, at: 1, home: 3.2 }, second: [0.012, -0.022, 0],
  body: (s, c) => { plate(s, GRIP, 0.0125, { color: c.grip, ink: 0.7 }); plate(s, [[-0.036, 0.034], [0.158, 0.034], [0.158, 0.05], [-0.036, 0.05]], 0.011, { color: c.metal, ink: 0.7, shine: 0.3 }); guard(s, 0.052, 0.034, 0.025, c); },
  slide: (s, c) => { plate(s, [[-0.042, 0.05], [0.17, 0.05], [0.17, 0.078], [-0.034, 0.08]], 0.0128, { color: c.light, ink: 0.7, shine: 0.8 }); bar(s, 0.15, 0.178, 0.063, 0.0068, { color: '#15161a', ink: 0 }); plate(s, [[0.03, 0.0785], [0.07, 0.0785], [0.07, 0.081], [0.03, 0.081]], 0.007, { color: '#1b1c21', ink: 0 }); s.ball([0.156, 0.083, 0], [0.006, 0.005, 0.003], { color: c.metal, ink: 0.4 }); },
});
defineGun('revolver', {
  words: ['sixshooter', 'colt'], hold: 'one', kick: 0.55, jump: 0.62, flash: 0.24, smoke: 0.8, speed: 15, hole: 0.01, every: 12,
  muzzle: [0.232, 0.071, 0], drum: { at: [0.036, 0.06, 0], r: 0.0215, long: 0.05 }, second: [0.012, -0.022, 0],
  body: (s, c) => {
    s.tube([[-0.012, 0.046, 0], [-0.022, 0.012, 0], [-0.03, -0.022, 0], [-0.05, -0.052, 0]], (t) => 0.014 + 0.005 * t * t, { color: c.grip, ink: 0.75 }, { sides: 12, flat: 1.1 });
    plate(s, [[-0.026, 0.036], [0.075, 0.03], [0.075, 0.044], [-0.026, 0.05]], 0.0095, { color: c.metal, ink: 0.6, shine: 0.4 });
    plate(s, [[-0.026, 0.078], [0.075, 0.08], [0.075, 0.088], [-0.02, 0.09]], 0.0075, { color: c.metal, ink: 0.6, shine: 0.4 });
    plate(s, [[-0.03, 0.036], [0.006, 0.036], [0.006, 0.088], [-0.02, 0.09]], 0.0095, { color: c.metal, ink: 0.6, shine: 0.4 });
    bar(s, 0.066, 0.232, 0.071, 0.0098, { color: c.light, ink: 0.7, shine: 0.8 }); bar(s, 0.07, 0.17, 0.052, 0.0055, { color: c.metal, ink: 0.5 }); bar(s, 0.226, 0.234, 0.071, 0.0055, { color: '#101114', ink: 0 });
    s.ball([0.222, 0.084, 0], [0.008, 0.006, 0.0025], { color: c.metal, ink: 0.4 }); guard(s, 0.05, 0.034, 0.024, c);
  },
});
const stock = (s: Sculpt, c: GunColors, back: number) => plate(s, [[0.03, 0.05], [-0.05, 0.048], [-0.15, 0.036], [back, 0.034], [back - 0.004, -0.066], [-0.17, -0.036], [-0.06, 0.008], [-0.022, -0.036], [0.004, -0.028], [0.03, 0.026]], 0.0155, { color: c.grip, ink: 0.8 });
defineGun('rifle', {
  words: ['musket', 'long gun', 'hunting gun', 'carbine', 'sniper', 'banduk'], hold: 'shoulder', kick: 0.62, jump: 0.2, flash: 0.32, smoke: 0.55, speed: 24, hole: 0.0085, every: 8,
  muzzle: [0.61, 0.058, 0], out: { at: [0.06, 0.07, -0.02], long: 0.05, r: 0.0062, color: '#e0b04a', late: 2 }, moves: { back: 0.05, at: 1.6, home: 4.5 }, second: [0.27, 0.03, 0], butt: [-0.27, 0, 0],
  body: (s, c) => { stock(s, c, -0.27); plate(s, [[0.02, 0.026], [0.36, 0.032], [0.36, 0.05], [0.02, 0.052]], 0.0145, { color: c.grip, ink: 0.8 }); bar(s, 0, 0.61, 0.058, 0.0088, { color: c.metal, ink: 0.6, shine: 0.6 }); plate(s, [[-0.02, 0.046], [0.13, 0.046], [0.13, 0.076], [-0.02, 0.076]], 0.012, { color: c.metal, ink: 0.6, shine: 0.4 }); guard(s, 0.036, 0.026, 0.024, c); s.ball([0.59, 0.071, 0], [0.007, 0.007, 0.0025], { color: c.metal, ink: 0.4 }); bar(s, 0.6, 0.612, 0.058, 0.005, { color: '#101114', ink: 0 }); },
  slide: (s, c) => { bar(s, 0.045, 0.1, 0.071, 0.0085, { color: c.light, ink: 0.5, shine: 0.9 }, -0.006); s.tube([[0.055, 0.071, -0.012], [0.05, 0.062, -0.034]], 0.0046, { color: c.light, ink: 0.5, shine: 0.9 }, { sides: 7 }); },
});
defineGun('shotgun', {
  words: ['pump gun', 'double barrel'], hold: 'shoulder', kick: 1, jump: 0.34, flash: 0.42, smoke: 1, speed: 13, hole: 0.0052, pellets: 9, open: 0.036, every: 24,
  muzzle: [0.55, 0.06, 0], out: { at: [0.06, 0.06, -0.02], long: 0.046, r: 0.0105, color: '#b8402c', late: 9 }, moves: { back: 0.085, at: 9, home: 15, from: 5 }, second: [0.27, 0.03, 0], butt: [-0.27, 0, 0],
  body: (s, c) => { stock(s, c, -0.27); bar(s, 0, 0.55, 0.062, 0.0125, { color: c.metal, ink: 0.65, shine: 0.6 }); bar(s, 0.02, 0.47, 0.037, 0.0095, { color: c.metal, ink: 0.6, shine: 0.4 }); plate(s, [[-0.02, 0.028], [0.12, 0.028], [0.12, 0.078], [-0.02, 0.078]], 0.0145, { color: c.metal, ink: 0.65, shine: 0.4 }); guard(s, 0.036, 0.028, 0.024, c); bar(s, 0.54, 0.552, 0.062, 0.008, { color: '#101114', ink: 0 }); },
  slide: (s, c) => { bar(s, 0.2, 0.34, 0.035, 0.0185, { color: c.grip, ink: 0.7 }); for (const x of [0.23, 0.25, 0.27, 0.29, 0.31]) s.tube(curve(12, (t) => [x, 0.035 + Math.cos(t * 6.2832) * 0.0186, Math.sin(t * 6.2832) * 0.0186]).slice(0, 12), 0.0016, { color: tone(c.grip, -0.4), ink: 0 }, { loop: true, sides: 5 }); },
});
defineGun('machine gun', {
  words: ['mg', 'tommy', 'submachine gun', 'smg'], hold: 'shoulder', kick: 0.26, jump: 0.12, flash: 0.26, smoke: 0.3, speed: 20, hole: 0.0085, every: 2,
  muzzle: [0.5, 0.06, 0], out: { at: [0.06, 0.072, -0.02], long: 0.036, r: 0.0062, color: '#e0b04a', late: 0.6 }, moves: { back: 0.04, at: 0.7, home: 1.7 }, second: [0.24, 0.022, 0], butt: [-0.24, 0, 0],
  body: (s, c) => { stock(s, c, -0.24); plate(s, [[-0.03, 0.03], [0.24, 0.03], [0.24, 0.08], [-0.03, 0.08]], 0.0155, { color: c.metal, ink: 0.7, shine: 0.4 }); bar(s, 0.2, 0.5, 0.06, 0.0125, { color: c.metal, ink: 0.65, shine: 0.6 }); for (const x of [0.28, 0.31, 0.34, 0.37, 0.4]) s.ball([x, 0.06, 0], [0.0045, 0.0165, 0.0165], { color: c.light, ink: 0.35, shine: 0.6 }); plate(s, [[0.1, 0.034], [0.135, 0.034], [0.155, -0.1], [0.12, -0.105]], 0.0105, { color: c.metal, ink: 0.7 }); guard(s, 0.036, 0.03, 0.024, c); plate(s, [[0.22, 0.012], [0.3, 0.012], [0.3, 0.042], [0.22, 0.042]], 0.0165, { color: c.grip, ink: 0.7 }); bar(s, 0.49, 0.503, 0.06, 0.007, { color: '#101114', ink: 0 }); },
  slide: (s, c) => s.ball([0.1, 0.085, 0], [0.011, 0.007, 0.006], { color: c.light, ink: 0.4, shine: 0.9 }),
});
defineGun('plane gun', {
  words: ['aircraft gun', 'turret', 'mounted gun', 'cannon'], hold: 'mount', kick: 0.3, jump: 0.05, flash: 0.75, smoke: 0.5, speed: 24, hole: 0.017, every: 2,
  muzzle: [0.9, 0, 0], out: { at: [0.1, -0.04, -0.03], long: 0.085, r: 0.009, color: '#e0b04a', late: 0.6 }, moves: { back: 0.05, at: 0.6, home: 1.6 },
  body: (s, c) => { plate(s, [[-0.15, -0.055], [0.22, -0.055], [0.22, 0.045], [-0.15, 0.045]], 0.034, { color: c.metal, ink: 0.9, shine: 0.4 }); bar(s, 0.2, 0.5, 0, 0.031, { color: c.light, ink: 0.8, shine: 0.6 }); },
  slide: (s, c) => { bar(s, 0.4, 0.9, 0, 0.0165, { color: c.metal, ink: 0.7, shine: 0.6 }); bar(s, 0.89, 0.903, 0, 0.0095, { color: '#101114', ink: 0 }); },
});

/** What flies and stays stuck. The point is at 0, it came from -X. Arrow, star and knife are the very ones that people wear. */
export interface MissileShape { /** From its point to its other end, and from its point to the hand. */ long: number; grip: number; deep: number; body: (s: Sculpt) => void }
const fromWeapon = (name: string, tip: number, deep: number, k: number, c: WeaponColors, more?: (s: Sculpt) => void): MissileShape => {
  const w = weaponOf(name);
  return { long: (tip + w.end) * k, grip: tip * k, deep: deep * k, body: (s) => asWeapon(s, () => { w.sculpt(s, { color: c.color ?? w.color, accent: c.accent ?? w.accent ?? tone(w.color, -0.3) }); more?.(s); }, (p) => [(p[1] - tip) * k, p[0] * k, -p[2] * k]) };
};
/** A star is worn and thrown a little larger than life, or nobody sees what it is. */
export const STAR = 1.15;
export function missileOf(m: Missile, size = 1, c: WeaponColors = {}): MissileShape {
  if (m === 'arrow') return fromWeapon('arrow', 0.615, 0.05, size, c);
  if (m === 'star') return fromWeapon('throwing star', 0.08, 0.026, size === 1 ? STAR : size, c);
  if (m === 'knife') return fromWeapon('dagger', 0.33, 0.05, size, c);
  if (m === 'bolt') return { long: 0.3, grip: 0.3, deep: 0.06, body: (s) => { bar(s, -0.3, -0.025, 0, 0.0062, { color: '#8d6236', ink: 0.6 }); s.tube([[-0.036, 0, 0], [-0.003, 0, 0]], (t) => 0.0085 * (1 - t) + 0.0008, { color: '#8f97a5', ink: 0.5, shine: 0.9 }, { sides: 8 }); for (const k of [1, -1]) plate(s, [[-0.295, 0.005 * k], [-0.23, 0.005 * k], [-0.25, 0.021 * k], [-0.3, 0.021 * k]], 0.0022, { color: '#d9c7a2', ink: 0.45 }); } };
  return { long: 0.05, grip: 0.03, deep: 0, body: (s) => s.ball([-0.02, 0, 0], [0.026, 0.021, 0.022], { color: '#8d8a86', ink: 0.7 }, { square: 0.25, detail: 9, yaw: 0.4 }) };
}
/** The bow in its own space: the grip at 0, the string toward the archer. `q` is how far it is drawn, 0 to 1. */
export function bowShape(s: Sculpt, w: Weapon, c: WeaponColors, q: number): void { const color = c.color ?? w.color; const accent = c.accent ?? w.accent ?? tone(color, -0.3); w.sculpt(s, { color, accent }); bowSculpt(s, color, accent, q); }
const thrown = (missile: Missile, o: Partial<Gun>): Omit<Gun, 'name'> => ({ hold: 'throw', kick: 0, jump: 0, flash: 0, smoke: 0, speed: 0.55, hole: 0.008, every: 18, muzzle: [0, 0, 0], missile, body: () => undefined, ...o });
defineGun('star', thrown('star', { worn: 'throwing star', words: ['shuriken', 'throwing star', 'ninja star'], speed: 0.8, hole: 0.007, spin: 1.9 }));
defineGun('knife', thrown('knife', { worn: 'dagger', words: ['throwing knife', 'dagger', 'chaku'], speed: 0.6, hole: 0.008, spin: 1.15 }));
defineGun('stone', thrown('stone', { words: ['rock', 'pebble', 'patthar'], speed: 0.45, hole: 0.013, spin: 0.7 }));
defineGun('bow', { ...thrown('arrow', { words: ['arrow', 'longbow', 'teer', 'dhanush'], speed: 1.7, hole: 0.0065, every: 30 }), hold: 'bow', second: [0, 0, 0], muzzle: [0.05, 0.022, 0] });
defineGun('crossbow', {
  ...thrown('bolt', { words: ['bolt'], speed: 2.4, hole: 0.0075, every: 45 }), hold: 'shoulder', kick: 0.22, jump: 0.1, muzzle: [0.36, 0.064, 0], second: [0.2, 0.03, 0], butt: [-0.24, 0, 0], moves: { back: -0.15, at: 0.6, home: 1e9 },
  body: (s, c) => { stock(s, c, -0.24); plate(s, [[0.02, 0.024], [0.36, 0.034], [0.36, 0.056], [0.02, 0.056]], 0.0145, { color: c.grip, ink: 0.8 }); s.tube(curve(12, (t) => { const u = t * 2 - 1; return [0.34 - 0.085 * u * u, 0.05, u * 0.23]; }), (t) => 0.0105 - 0.005 * Math.abs(t * 2 - 1), { color: c.metal, ink: 0.7, shine: 0.5 }, { sides: 8 }); guard(s, 0.036, 0.024, 0.024, c); },
  slide: (s) => { s.tube([[0.258, 0.056, 0.226], [0.12, 0.061, 0], [0.258, 0.056, -0.226]], 0.003, { color: '#efe6d2', ink: 0.35 }, { sides: 5 }); },
});
