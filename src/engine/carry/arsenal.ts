/** More weapons that people wear: the ones a fighter does not begin with in the hand. Grip at 0, tip up, the edge or the barrel's sights to +X. */
import { lerp, type Vec3 } from '../math.ts';
import { curve, tone, type Paint, type Sculpt } from '../solid/sculpt.ts';
import { blade, defineWeapon } from '../fight/blades/weapons.ts';
// Pistol, revolver, rifle, shotgun and the others: the ones that shoot are the ones that are worn.
import './guns.ts';

const p = (color: string, ink = 1, shine = 0): Paint => ({ color, ink, shine });
const STEEL = '#dfe6ee';
const wrapped = (s: Sculpt, y0: number, y1: number, color: string, dark: string, n: number, r = 0.0155) => {
  s.tube([[0, y0, 0], [0, y1, 0]], r, p(color));
  for (let i = 0; i < n; i++) { const y = lerp(y0, y1, (i + 0.7) / (n + 0.4)); s.tube(curve(12, (t) => [Math.cos(t * 6.2832) * r * 1.02, y + 0.005 * Math.sin(t * 12.566), Math.sin(t * 6.2832) * r * 1.02]).slice(0, 12), 0.0032, p(dark, 0), { loop: true, sides: 6 }); }
};
/** The blades of one family: `bend` is how far the tip lies behind the grip. */
const samurai = (s: Sculpt, c: { color: string; accent: string }, o: { long: number; bend: number; end: number; wraps: number; guard?: 'round' | 'square' }) => {
  const w = 0.048;
  blade(s, { from: 0.045, to: o.long, wide: (t) => (t < 0.93 ? w : w * Math.sqrt(Math.max(0, 1 - ((t - 0.93) / 0.07) ** 2))), bend: (t) => o.bend * t * t - (t > 0.93 ? (t - 0.93) * 0.1 : 0), ridge: -0.3 });
  if (o.guard === 'square') s.ball([0, 0.04, 0], [0.046, 0.0075, 0.046], p(c.accent, 1, 0.6), { square: 0.95, detail: 16 });
  else s.lathe([[0.001, 0.034], [0.04, 0.034], [0.043, 0.039], [0.04, 0.045], [0.001, 0.045]], p(c.accent, 1, 0.7), { sides: 22 });
  wrapped(s, -o.end + 0.012, 0.03, c.color, tone(c.color, -0.45), o.wraps);
  s.ball([0, -o.end + 0.005, 0], [0.018, 0.014, 0.018], p(c.accent, 0.9, 0.7));
};
const bent = (long: number, bend: number) => (y: number) => bend * Math.max(0, (y - 0.045) / (long - 0.045)) ** 2;

defineWeapon('wakizashi', { as: 'sword', long: 0.5, end: 0.13, words: ['short sword', 'shortsword', 'small sword'], metal: [0.08, 0.44], wide: 0.022, bend: bent(0.5, 0.03), color: '#2c3550', accent: '#c9a24a', sheath: { color: '#1f2438', accent: '#a8443a', wide: 0.8 }, sculpt: (s, c) => samurai(s, c, { long: 0.5, bend: 0.03, end: 0.13, wraps: 5 }) });
defineWeapon('nodachi', { as: 'sword', long: 1.18, end: 0.28, grip2: -0.17, words: ['odachi', 'very long sword', 'great sword', 'greatsword'], metal: [0.09, 1.08], wide: 0.023, bend: bent(1.18, 0.12), color: '#4b3566', accent: '#d9b45a', sheath: { color: '#33224a', accent: '#d9b45a', wide: 0.85 }, sculpt: (s, c) => samurai(s, c, { long: 1.18, bend: 0.12, end: 0.28, wraps: 11 }) });
// Straight and a little shorter, with a square guard: it can be drawn from the back.
defineWeapon('ninja sword', { as: 'sword', long: 0.66, end: 0.2, grip2: -0.12, words: ['ninjato', 'ninja katana', 'shinobi sword'], metal: [0.09, 0.6], wide: 0.022, bend: bent(0.66, 0.012), color: '#23252f', accent: '#5a6072', sheath: { color: '#15171f', accent: '#5a6072', wide: 0.85 }, sculpt: (s, c) => samurai(s, c, { long: 0.66, bend: 0.012, end: 0.2, wraps: 8, guard: 'square' }) });

defineWeapon('throwing star', { as: 'dagger', long: 0.075, end: 0.075, words: ['shuriken', 'ninja star', 'star'], cover: 'pouch', thick: 0.008, round: 0.006, color: '#8d9ab0', accent: STEEL, sculpt: (s, c) => {
  // Four points round a hole. It lies flat in the plane of the hand.
  const ring = (k: number, z: number): Vec3[] => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; const r = [0.08, 0.043, 0.026, 0.043][i % 4] * k; return [Math.sin(a) * r, Math.cos(a) * r, z]; });
  s.rings([ring(0.96, -0.004), ring(1, 0), ring(0.96, 0.004), ring(0.55, 0.008)], p(c.color, 0.9, 0.9));
  s.lathe([[0.008, 0], [0.013, 0], [0.013, 0.0095], [0.008, 0.0095]], p(c.accent, 0, 0.8), { sides: 14, loop: true, warp: (q) => [q[0], q[2], q[1]] });
} });
