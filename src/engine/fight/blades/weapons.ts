/**
 * Things to fight with, as data. A weapon is written once with `defineWeapon` and then exists in ink and solid, in the hand,
 * in its sheath, in the air and on the ground.
 *
 * Its own space: the middle of the grip is at 0, the tip goes up (+Y), the edge looks to +X, the flat side to +Z. Metres.
 */
import { nearest } from '../../custom.ts';
import { lerp, type Vec3 } from '../../math.ts';
import { curve, Sculpt, tone, type Paint } from '../../solid/sculpt.ts';

/** Which moves a weapon is used with. */
export type WeaponKind = 'sword' | 'dagger' | 'staff' | 'spear' | 'mace' | 'whip' | 'bow' | 'shield' | 'arrow';
export interface WeaponColors { color?: string; accent?: string }
export interface WeaponDef {
  as: WeaponKind;
  /** From the middle of the grip to the tip, and to the other end. */
  long: number; end: number;
  /** Two hands: where the second one holds, along Y. Leave out for one hand. */
  grip2?: number;
  /** Radius of the grip, for the fingers. */
  round?: number;
  /** Half of the thickness where it meets others. */
  thick?: number;
  /** Blunt: it may touch a body. Sharp things only ever meet other things. */
  blunt?: boolean;
  /** The part of its length that is polished metal: a glint runs along it. */
  metal?: [number, number];
  /** Half of the width of the metal there, and how far it bends back at a height. */
  wide?: number; bend?: (y: number) => number;
  /** It has a sheath, worn at the belt or on the back. */
  sheath?: { color: string; accent?: string; wide?: number };
  /** Shields: half of the width and of the height. */
  face?: [number, number];
  /** What it is carried in, if not a sheath: a holster, two loops of leather (the default), or a pouch. */
  cover?: 'sheath' | 'holster' | 'loops' | 'pouch';
  /** A lash that is a flat band of steel, half as wide as this, instead of a round cord. */
  ribbon?: number;
  /** Loops: where they hold it, along Y. */
  hold?: [number, number];
  /** A gun: its barrel points up, its grip stands out to -X. And how far its barrel or stock lies beside the grip, toward +X. */
  gun?: boolean; mid?: number;
  color: string; accent?: string;
  /** Other names. */
  words?: string[];
  sculpt: (s: Sculpt, c: { color: string; accent: string }) => void;
}
export interface Weapon extends WeaponDef { name: string; /** Made smaller or larger, to suit a child or a giant. */ scale?: number }
const weapons = new Map<string, Weapon>();
/** Add a weapon: size, colours and shape. `defineWeapon('ladle', { as: 'mace', long: 0.4, end: 0.1, blunt: true, color: '#c9d3df', sculpt: (s, c) => { ... } })`. */
export function defineWeapon(name: string, def: WeaponDef): string { weapons.set(name, { ...def, name }); return name; }
export const weaponNames = (): string[] => [...weapons.keys()];
export function weaponOf(word: string): Weapon {
  const k = word.toLowerCase().trim();
  const w = weapons.get(k) ?? [...weapons.values()].find((v) => v.words?.includes(k));
  if (w) return w;
  const near = nearest(k, weaponNames());
  throw new Error(`Unknown weapon "${word}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${weaponNames().join(', ')}. Or make your own with defineWeapon('${word}', ...).`);
}
const sizes = new Map<string, { of: Weapon; made: Weapon }>();
/** The same weapon in another size, with all its measures. */
export function sized(w: Weapon, k: number): Weapon {
  if (Math.abs(k - 1) < 0.005) return w;
  k = Math.round(k * 100) / 100;
  const name = `${w.name}*${k}`;
  const had = sizes.get(name);
  if (had?.of === w) return had.made;
  const m = (v?: number) => (v === undefined ? undefined : v * k);
  const made: Weapon = { ...w, name, scale: (w.scale ?? 1) * k, long: w.long * k, end: w.end * k, grip2: m(w.grip2), round: m(w.round), thick: m(w.thick), mid: m(w.mid), wide: m(w.wide), metal: w.metal && [w.metal[0] * k, w.metal[1] * k], bend: w.bend && ((y) => w.bend!(y / k) * k) };
  sizes.set(name, { of: w, made });
  return made;
}
const shapes = new Map<string, Sculpt>();
/** The finished shape of a weapon in its colours. Built once. */
export function weaponShape(w: Weapon, c: WeaponColors = {}): Sculpt {
  const color = c.color ?? w.color;
  const accent = c.accent ?? w.accent ?? tone(color, -0.3);
  const key = `${w.name}|${color}|${accent}`;
  let s = shapes.get(key);
  if (!s) { s = new Sculpt(w.scale ?? 1); w.sculpt(s, { color, accent }); shapes.set(key, s); }
  return s;
}

// ---------------------------------------------------------------- tools for shapes
const STEEL = '#dfe6ee';
const STEEL_DARK = '#93a5b8';
const GOLD = '#e4b43f';
const WOOD = '#9a6236';
const ink = (color: string, i = 1, shine = 0): Paint => ({ color, ink: i, shine });
/**
 * A blade of two halves, a light one with the edge and a darker one with the back, so that its flat side reads from every side.
 * `wide(t)` is the whole width along the way, `bend(t)` how far it curves toward its back.
 */
export function blade(s: Sculpt, o: { from: number; to: number; wide: (t: number) => number; thick?: number; bend?: (t: number) => number; color?: string; dark?: string; ridge?: number }): void {
  const n = 18;
  const th = (o.thick ?? 0.016) / 2;
  const ridge = o.ridge ?? 0;
  for (const side of [1, -1]) {
    const rings: Vec3[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = Math.max(0.0015, o.wide(t) / 2);
      const x = -(o.bend?.(t) ?? 0);
      const y = lerp(o.from, o.to, t);
      const mid = x + ridge * w;
      const k = th * Math.min(1, w / 0.008);
      rings.push([[x + side * w, y, 0], [mid + side * (w - side * ridge * w) * 0.5, y, k * 0.55], [mid - side * 0.002, y, k], [mid - side * 0.002, y, -k], [mid + side * (w - side * ridge * w) * 0.5, y, -k * 0.55]]);
    }
    s.rings(rings, ink(side > 0 ? o.color ?? STEEL : o.dark ?? STEEL_DARK, 1, 0.9));
  }
}
const pointed = (w: number, from = 0.86, belly = 0) => (t: number) => w * (t < from ? 1 + belly * Math.sin((t / from) * Math.PI) : Math.sqrt(Math.max(0, 1 - ((t - from) / (1 - from)) ** 2)) * 0.98 + 0.02);
const grip = (s: Sculpt, y0: number, y1: number, color: string, r = 0.015, wraps = 4) => {
  s.tube([[0, y0, 0], [0, y1, 0]], r, ink(color));
  for (let i = 0; i < wraps; i++) { const y = lerp(y0, y1, (i + 0.7) / (wraps + 0.4)); s.tube(curve(12, (t) => [Math.cos(t * Math.PI * 2) * r * 1.02, y + 0.004 * Math.sin(t * Math.PI * 2), Math.sin(t * Math.PI * 2) * r * 1.02]).slice(0, 12), 0.0032, { color: tone(color, -0.35), ink: 0 }, { loop: true, sides: 6 }); }
};
const ringAt = (s: Sculpt, y: number, r: number, tube: number, p: Paint) => s.tube(curve(16, (t) => [Math.cos(t * Math.PI * 2) * r, y, Math.sin(t * Math.PI * 2) * r]).slice(0, 16), tube, p, { loop: true, sides: 8 });
const pole = (s: Sculpt, y0: number, y1: number, r: number, color: string) => s.tube(curve(8, (t) => [0, lerp(y0, y1, t), 0]), r, ink(color), { sides: 12 });

// ---------------------------------------------------------------- blades
defineWeapon('sword', {
  as: 'sword', long: 0.76, end: 0.13, words: ['straight sword', 'longsword', 'tegha', 'khanda'], metal: [0.09, 0.7], wide: 0.034, color: '#7c3b2a', accent: GOLD, sheath: { color: '#6e2f26', accent: GOLD },
  sculpt: (s, c) => {
    blade(s, { from: 0.05, to: 0.76, wide: pointed(0.074, 0.84) });
    s.tube([[-0.085, 0.052, 0], [0, 0.044, 0], [0.085, 0.052, 0]], 0.0135, ink(c.accent, 1, 0.8));
    for (const k of [-1, 1]) s.ball([k * 0.09, 0.054, 0], 0.018, ink(c.accent, 1, 0.8));
    grip(s, -0.09, 0.035, c.color);
    s.ball([0, -0.112, 0], [0.026, 0.024, 0.022], ink(c.accent, 1, 0.8));
  },
});
defineWeapon('talwar', {
  as: 'sword', long: 0.74, end: 0.1, words: ['tulwar', 'sabre', 'saber', 'scimitar', 'curved sword', 'talvar'], metal: [0.08, 0.64], wide: 0.034, bend: (y) => 0.15 * Math.max(0, (y - 0.06) / 0.68) ** 2, color: '#8e2f2b', accent: GOLD, sheath: { color: '#8e2f2b', accent: GOLD },
  sculpt: (s, c) => {
    blade(s, { from: 0.045, to: 0.74, wide: (t) => pointed(0.07, 0.78)(t) * (1 + 0.22 * Math.max(0, Math.sin((t - 0.45) * 3.2))), bend: (t) => 0.15 * t * t, ridge: -0.25 });
    // The old hilt: a cross, a bow over the knuckles, and a disc at the end.
    s.tube([[-0.065, 0.045, 0], [0, 0.036, 0], [0.065, 0.045, 0]], 0.013, ink(c.accent, 1, 0.8));
    s.tube(curve(10, (t) => [0.065 + 0.012 * Math.sin(t * Math.PI), lerp(0.04, -0.075, t), 0]), 0.0075, ink(c.accent, 0.9, 0.8), { sides: 8 });
    grip(s, -0.07, 0.03, c.color, 0.0155, 3);
    s.lathe([[0.001, -0.094], [0.02, -0.092], [0.043, -0.084], [0.045, -0.077], [0.02, -0.07], [0.001, -0.069]], ink(c.accent, 1, 0.8), { sides: 20 });
    s.ball([0, -0.1, 0], 0.012, ink(c.accent, 0.8, 0.8));
  },
});
defineWeapon('katana', {
  as: 'sword', long: 0.8, end: 0.2, grip2: -0.125, words: ['samurai sword', 'two-handed sword'], metal: [0.09, 0.72], wide: 0.023, bend: (y) => 0.06 * Math.max(0, (y - 0.05) / 0.75) ** 2, color: '#2c3550', accent: '#c9a24a', sheath: { color: '#1f2438', accent: '#a8443a', wide: 0.8 },
  sculpt: (s, c) => {
    blade(s, { from: 0.045, to: 0.8, wide: (t) => (t < 0.93 ? 0.05 : 0.05 * Math.sqrt(Math.max(0, 1 - ((t - 0.93) / 0.07) ** 2))), bend: (t) => 0.06 * t * t - (t > 0.93 ? (t - 0.93) * 0.1 : 0), ridge: -0.3 });
    s.lathe([[0.001, 0.034], [0.04, 0.034], [0.043, 0.039], [0.04, 0.045], [0.001, 0.045]], ink(c.accent, 1, 0.7), { sides: 22 });
    grip(s, -0.185, 0.028, c.color, 0.0155, 8);
    s.ball([0, -0.19, 0], [0.017, 0.013, 0.017], ink(c.accent, 0.9, 0.7));
  },
});
defineWeapon('dagger', {
  as: 'dagger', long: 0.33, end: 0.09, words: ['knife', 'katar', 'dirk'], metal: [0.06, 0.29], wide: 0.02, color: '#4a3527', accent: GOLD, sheath: { color: '#4a3527', accent: GOLD },
  sculpt: (s, c) => {
    blade(s, { from: 0.035, to: 0.33, wide: (t) => 0.064 * (1 - t) ** 0.55 + 0.002 });
    s.tube([[-0.045, 0.036, 0], [0, 0.03, 0], [0.045, 0.036, 0]], 0.011, ink(c.accent, 1, 0.8));
    grip(s, -0.065, 0.025, c.color, 0.0145, 3);
    s.ball([0, -0.077, 0], 0.018, ink(c.accent, 1, 0.8));
  },
});

// ---------------------------------------------------------------- wood and iron
defineWeapon('stick', { as: 'sword', long: 0.72, end: 0.1, blunt: true, thick: 0.016, words: ['branch', 'cane', 'club', 'danda'], color: WOOD, sculpt: (s, c) => {
  s.tube(curve(8, (t) => [0.008 * Math.sin(t * 7), lerp(-0.09, 0.71, t), 0.006 * Math.sin(t * 5 + 1)]), (t) => 0.0165 + 0.003 * Math.sin(t * 9), ink(c.color), { sides: 10 });
  s.tube([[0.006, 0.47, 0], [0.04, 0.52, 0.01]], 0.009, ink(c.color), { sides: 8 });
  for (const y of [0.18, 0.36, 0.6]) s.ball([0.002, y, 0.0125], [0.006, 0.011, 0.005], { color: c.accent, ink: 0 }, { detail: 9 });
} });
defineWeapon('staff', { as: 'staff', long: 0.98, end: 0.5, grip2: 0.4, blunt: true, thick: 0.018, words: ['lathi', 'long stick', 'pole', 'bo'], color: '#b57b42', accent: GOLD, sculpt: (s, c) => {
  pole(s, -0.49, 0.97, 0.0185, c.color);
  for (const y of [-0.46, -0.41, 0.89, 0.94]) ringAt(s, y, 0.0175, 0.006, ink(c.accent, 0.8, 0.6));
} });
defineWeapon('broom', { as: 'staff', long: 0.92, end: 0.5, grip2: 0.38, blunt: true, thick: 0.02, color: '#c98f4e', accent: '#e6c267', sculpt: (s, c) => {
  pole(s, -0.49, 0.72, 0.0165, c.color);
  s.lathe([[0.02, 0.68], [0.04, 0.71], [0.05, 0.75], [0.085, 0.92], [0.06, 0.93], [0.001, 0.93]], ink(c.accent), { sides: 18, warp: (p) => [p[0], p[1], p[2] * 0.5] });
  for (let i = -3; i <= 3; i++) s.tube([[i * 0.011, 0.76, 0.026], [i * 0.02, 0.91, 0.044]], 0.0028, { color: tone(c.accent, -0.35), ink: 0 }, { sides: 6 });
  s.lathe([[0.03, 0.715], [0.044, 0.72], [0.046, 0.735], [0.036, 0.74]], ink('#b3432f', 0.8), { sides: 16, warp: (p) => [p[0], p[1], p[2] * 0.6] });
} });
defineWeapon('spear', { as: 'spear', long: 1.2, end: 0.5, grip2: 0.4, thick: 0.017, words: ['lance', 'bhala', 'trident pole'], metal: [1.0, 1.18], wide: 0.028, color: '#8a5530', accent: '#c23b32', sculpt: (s, c) => {
  pole(s, -0.49, 0.99, 0.0165, c.color);
  blade(s, { from: 0.98, to: 1.2, wide: (t) => 0.075 * Math.sin(Math.PI * (0.18 + 0.82 * t)) ** 0.9 + 0.002, thick: 0.018 });
  ringAt(s, 0.965, 0.016, 0.01, ink(GOLD, 0.9, 0.8));
  // A tassel of thread.
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s.tube([[Math.cos(a) * 0.014, 0.95, Math.sin(a) * 0.014], [Math.cos(a) * 0.034, 0.91, Math.sin(a) * 0.034], [Math.cos(a) * 0.03, 0.855, Math.sin(a) * 0.03]], 0.0085, ink(i % 2 ? c.accent : tone(c.accent, -0.2), 0.6), { sides: 7 }); }
} });
defineWeapon('mace', { as: 'mace', long: 0.7, end: 0.14, blunt: true, thick: 0.1, words: ['gada', 'war hammer', 'hammer'], metal: [0.5, 0.66], wide: 0.09, color: GOLD, accent: '#b07a22', sculpt: (s, c) => {
  pole(s, -0.1, 0.45, 0.017, '#7b3a24');
  s.ball([0, 0.56, 0], [0.13, 0.125, 0.13], ink(c.color, 1, 0.8), { detail: 26 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI; s.tube(curve(20, (t) => { const b = t * Math.PI * 2; return [Math.cos(b) * Math.cos(a) * 0.131, 0.56 + Math.sin(b) * 0.126, Math.cos(b) * Math.sin(a) * 0.131]; }).slice(0, 20), 0.006, ink(c.accent, 0, 0.5), { loop: true, sides: 6 }); }
  s.lathe([[0.001, 0.68], [0.035, 0.68], [0.04, 0.695], [0.018, 0.71], [0.012, 0.735], [0.001, 0.745]], ink(c.accent, 1, 0.7), { sides: 16 });
  for (const y of [0.44, 0.41]) ringAt(s, y, 0.026, 0.012, ink(c.color, 0.9, 0.8));
  s.ball([0, -0.115, 0], 0.03, ink(c.color, 1, 0.8));
} });
defineWeapon('axe', { as: 'mace', long: 0.7, end: 0.16, thick: 0.02, words: ['parashu', 'battle axe', 'hatchet'], metal: [0.48, 0.68], wide: 0.05, color: '#80502c', accent: STEEL, sculpt: (s, c) => {
  s.tube(curve(8, (t) => [0.012 * Math.sin(t * Math.PI), lerp(-0.15, 0.68, t), 0]), 0.0175, ink(c.color), { sides: 11 });
  // The head: a fan that grows toward its round edge.
  const fan = (x0: number, x1: number, color: string) => { const rings: Vec3[][] = []; for (let i = 0; i <= 8; i++) { const u = lerp(x0, x1, i / 8); const x = 0.01 + 0.165 * u; const h = 0.045 + 0.09 * u ** 1.6; const th = 0.017 * (1 - u) + 0.0015; const n = 12; rings.push(Array.from({ length: n }, (_, k): Vec3 => { const a = (k / n) * Math.PI * 2; const v = Math.sin(a); return [x + (u > 0.55 ? 0.03 * (1 - v * v) * (u - 0.55) * 2 : 0), 0.58 + v * h, Math.cos(a) * th]; })); } s.rings(rings, ink(color, 1, 0.9)); };
  fan(0, 0.72, STEEL_DARK);
  fan(0.72, 1, c.accent);
  s.ball([-0.03, 0.58, 0], [0.035, 0.032, 0.02], ink(STEEL_DARK, 1, 0.8), { square: 0.4 });
} });

// ---------------------------------------------------------------- shields
const boss = (s: Sculpt, r: number, z: number, p: Paint) => s.ball([0, 0, z], [r, r, r * 0.6], p, { detail: 18 });
/** A bowl that looks to +Z, with the hand behind it. */
const dish = (s: Sculpt, r0: number, r1: number, deep: number, R: number, p: Paint, zoff = 0) => {
  const z = (r: number) => 0.045 + deep * (1 - (r / R) ** 2) + zoff;
  const prof: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const r = lerp(Math.max(0.001, r0), r1, i / 8); prof.push([r, z(r) + 0.007]); }
  for (let i = 8; i >= 0; i--) { const r = lerp(Math.max(0.001, r0), r1, i / 8); prof.push([r, z(r) - 0.007]); }
  s.lathe(prof, p, { sides: 34, warp: (q) => [q[0], q[2], q[1]], loop: r0 > 0.01 });
};
defineWeapon('shield', { as: 'shield', long: 0.25, end: 0.25, face: [0.25, 0.25], blunt: true, words: ['round shield', 'dhal', 'buckler'], metal: [-0.2, 0.2], wide: 0.2, color: '#a53a30', accent: GOLD, sculpt: (s, c) => {
  dish(s, 0, 0.225, 0.07, 0.25, ink(c.color, 1, 0.25));
  dish(s, 0.205, 0.25, 0.07, 0.25, ink(c.accent, 1, 0.7), 0.004);
  boss(s, 0.055, 0.122, ink(c.accent, 0.9, 0.8));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; s.ball([Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.103], [0.02, 0.02, 0.012], ink(c.accent, 0.7, 0.7), { detail: 12 }); }
  s.tube([[0, 0.06, 0.09], [0, 0.045, 0.01], [0, -0.045, 0.01], [0, -0.06, 0.09]], 0.012, ink('#5a3a28'));
} });
defineWeapon('long shield', { as: 'shield', long: 0.36, end: 0.42, face: [0.22, 0.4], blunt: true, words: ['tall shield', 'knight shield', 'kite shield'], color: '#2f5d8c', accent: '#e9e2d0', sculpt: (s, c) => {
  const at = (u: number, v: number, z: number, k = 1): Vec3 => { const y = lerp(-0.42, 0.34, v); const w = (v > 0.55 ? 0.21 : 0.21 * Math.sin((v / 0.55) * Math.PI * 0.5) ** 0.75 + 0.004) * k; const x = lerp(-w, w, u); return [x, y * k + (1 - k) * -0.03 + (v > 0.98 ? 0.02 * (1 - (x / 0.21) ** 2) : 0), 0.045 + 0.07 * (1 - (x / 0.21) ** 2) * Math.min(1, v * 2 + 0.3) + z]; };
  s.slab((u, v) => at(u, v, 0.008), (u, v) => at(u, v, -0.008), ink(c.accent, 1, 0.3), 14, 16);
  s.slab((u, v) => at(u, v, 0.013, 0.86), (u, v) => at(u, v, 0.0, 0.86), ink(c.color, 0.7, 0.2), 14, 16);
  s.slab((u, v) => { const p = at(0.5 + (u - 0.5) * 0.16, 0.06 + v * 0.88, 0.018, 0.86); return p; }, (u, v) => at(0.5 + (u - 0.5) * 0.16, 0.06 + v * 0.88, 0.006, 0.86), ink(c.accent, 0.5, 0.2), 4, 12);
  s.tube([[0, 0.06, 0.09], [0, 0.045, 0.01], [0, -0.045, 0.01], [0, -0.06, 0.09]], 0.012, ink('#5a3a28'));
} });

// ---------------------------------------------------------------- far away
defineWeapon('bow', { as: 'bow', long: 0.56, end: 0.56, grip2: undefined, blunt: true, words: ['dhanush', 'longbow'], color: '#8a4b28', accent: GOLD, sculpt: (s, c) => {
  // The limbs and the string are drawn anew for every frame, because they bend. This is the grip.
  s.tube([[0.0, -0.06, 0], [0.004, 0, 0], [0.0, 0.06, 0]], 0.02, ink(tone(c.color, -0.3)));
  for (const y of [-0.065, 0.065]) ringAt(s, y, 0.017, 0.007, ink(c.accent, 0.8, 0.7));
} });
defineWeapon('arrow', { as: 'arrow', long: 0.6, end: 0.02, color: '#c99a5b', accent: '#c23b32', metal: [0.55, 0.6], wide: 0.008, sculpt: (s, c) => {
  s.tube([[0, 0, 0], [0, 0.55, 0]], 0.0085, ink(c.color, 0.8), { sides: 8 });
  s.rings([0, 0.35, 0.7, 1].map((t) => { const w = 0.026 * (1 - t) + 0.001; return [[w, 0.53 + 0.085 * t, 0], [0, 0.53 + 0.085 * t, 0.009 * (1 - t) + 0.001], [-w, 0.53 + 0.085 * t, 0], [0, 0.53 + 0.085 * t, -0.009 * (1 - t) - 0.001]] as Vec3[]; }), ink(STEEL_DARK, 0.9, 0.9));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const d = (r: number, y: number): Vec3 => [Math.cos(a) * r, y, Math.sin(a) * r]; s.tube([d(0.014, 0.035), d(0.019, 0.075), d(0.012, 0.125)], 0.011, ink(c.accent, 0.6), { flat: 0.25, sides: 8, up: d(1, 0) }); }
} });
defineWeapon('whip', { as: 'whip', long: 0.13, end: 0.13, blunt: true, words: ['hunter whip', 'rope'], color: '#5b3421', accent: '#8a5a36', sculpt: (s, c) => { grip(s, -0.12, 0.1, c.color, 0.016, 6); s.ball([0, -0.125, 0], 0.02, ink(c.accent)); ringAt(s, 0.1, 0.015, 0.007, ink(c.accent)); } });

// ---------------------------------------------------------------- whatever is at hand
defineWeapon('umbrella', { as: 'sword', long: 0.66, end: 0.2, blunt: true, thick: 0.03, words: ['brolly', 'chhata'], color: '#274b6d', accent: '#8a5530', sculpt: (s, c) => {
  s.lathe([[0.012, 0.09], [0.03, 0.095], [0.036, 0.14], [0.03, 0.4], [0.014, 0.58], [0.006, 0.6]], ink(c.color), { sides: 16, warp: (p, a) => { const k = 1 + 0.16 * Math.sin(a * 6 + p[1] * 9); return [p[0] * k, p[1], p[2] * k]; } });
  ringAt(s, 0.2, 0.034, 0.006, ink(tone(c.color, 0.45), 0));
  s.tube([[0, 0.58, 0], [0, 0.65, 0]], 0.0065, ink(STEEL_DARK, 0.9, 0.7), { sides: 8 });
  s.tube([[0, 0.1, 0], [0, -0.13, 0], ...curve(8, (t): Vec3 => [0.036 - 0.036 * Math.cos(t * Math.PI), -0.13 - 0.04 * Math.sin(t * Math.PI), 0]).slice(1)], 0.012, ink(c.accent));
} });
defineWeapon('frying pan', { as: 'mace', long: 0.52, end: 0.1, blunt: true, thick: 0.03, words: ['pan', 'tawa', 'skillet'], metal: [0.24, 0.48], wide: 0.09, color: '#3c4350', accent: '#6f7a8c', sculpt: (s, c) => {
  s.tube([[0, -0.09, 0], [0, 0.23, 0]], 0.0145, ink('#7b3a24'));
  s.tube([[0, 0.19, 0], [0, 0.25, 0]], 0.012, ink(c.color, 1, 0.5));
  const side = (p: Vec3): Vec3 => [p[1], 0.37 + p[0], p[2]];
  s.lathe([[0.001, 0.012], [0.105, 0.012], [0.13, -0.028], [0.138, -0.03], [0.142, -0.022], [0.114, 0.024], [0.001, 0.026]], ink(c.color, 1, 0.6), { sides: 30, warp: side });
  s.lathe([[0.001, 0.004], [0.1, 0.004], [0.1, 0.013], [0.001, 0.013]], ink(c.accent, 0, 0.5), { sides: 28, warp: side });
} });
defineWeapon('bottle', { as: 'mace', long: 0.26, end: 0.07, blunt: true, thick: 0.04, color: '#3f8f5f', accent: '#efe5c8', metal: [0.08, 0.22], wide: 0.03, sculpt: (s, c) => {
  s.lathe([[0.001, -0.07], [0.015, -0.07], [0.0165, -0.05], [0.0145, -0.045], [0.0155, 0.03], [0.042, 0.075], [0.046, 0.1], [0.046, 0.245], [0.04, 0.255], [0.001, 0.25]], ink(c.color, 1, 0.8), { sides: 22 });
  s.lathe([[0.0475, 0.12], [0.049, 0.12], [0.049, 0.205], [0.0475, 0.205]], ink(c.accent, 0), { sides: 22, loop: true });
} });
defineWeapon('chair', { as: 'staff', long: 0.62, end: 0.12, grip2: undefined, blunt: true, thick: 0.05, words: ['stool'], color: '#a8693a', accent: '#c98a52', sculpt: (s, c) => {
  // Held by its back. The seat and the four legs go toward the other one.
  const r = 0.0165;
  for (const z of [-0.15, 0.15]) {
    s.tube([[0, -0.1, z], [0, 0.6, z]], r, ink(c.color), { sides: 10 });
    s.tube([[0.27, 0.24, z], [0.27, 0.6, z]], r, ink(c.color), { sides: 10 });
    s.tube([[0.0, 0.46, z], [0.27, 0.46, z]], 0.01, ink(c.color), { sides: 8 });
  }
  s.ball([0.135, 0.24, 0], [0.16, 0.02, 0.17], ink(c.accent), { square: 0.6, detail: 24 });
  for (const y of [-0.08, 0.0, 0.08]) s.tube([[0, y, -0.15], [0, y, 0.15]], y ? 0.012 : 0.014, ink(c.accent), { sides: 10 });
} });
