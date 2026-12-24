/** Weapons for the saddle: a long lance for a joust, the piece that is left when it breaks, and a pole for a banner. */
import type { Vec3 } from '../../math.ts';
import { tone } from '../../solid/sculpt.ts';
import { defineWeapon } from '../blades/weapons.ts';

const GOLD = '#e4b43f';
/** Metres from the grip to the tip. */
export const LANCE = 1.72;
type S = Parameters<Parameters<typeof defineWeapon>[1]['sculpt']>[0];
/** Bands of the second colour round the pole. */
const bands = (s: S, from: number, to: number, r0: number, r1: number, color: string, accent: string) => {
  const n = Math.max(3, Math.round((to - from) / 0.13));
  for (let i = 0; i < n; i++) {
    const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
    const r = (y: number) => r0 + ((r1 - r0) * (y - from)) / (to - from);
    s.lathe([[0.001, a], [r(a), a], [r(b), b], [0.001, b]], { color: i % 2 ? accent : color, ink: 0.9 }, { sides: 12 });
  }
};
const grip = (s: S, color: string) => {
  s.lathe([[0.001, -0.42], [0.034, -0.42], [0.03, -0.1], [0.017, -0.05], [0.017, 0.05], [0.03, 0.09], [0.001, 0.09]], { color, ink: 1 }, { sides: 12 });
  // The cone before the hand.
  s.lathe([[0.02, 0.15], [0.03, 0.14], [0.085, 0.07], [0.09, 0.075], [0.034, 0.16]], { color: GOLD, ink: 1, shine: 0.7 }, { sides: 18 });
};
defineWeapon('jousting lance', {
  as: 'spear', long: LANCE, end: 0.42, blunt: true, thick: 0.02, round: 0.017, words: ['tilting lance', 'long lance', 'tournament lance'], color: '#c8463a', accent: '#f4ead2',
  sculpt: (s, c) => {
    grip(s, c.color);
    bands(s, 0.09, LANCE - 0.06, 0.03, 0.016, c.color, c.accent);
    // A crown instead of a point: it pushes and does not hurt.
    s.lathe([[0.001, LANCE - 0.07], [0.022, LANCE - 0.07], [0.034, LANCE - 0.03], [0.034, LANCE], [0.001, LANCE]], { color: '#b9c2cf', ink: 1, shine: 0.8 }, { sides: 10 });
  },
});
/** Where a lance breaks, from the grip. */
export const BREAK = 0.62;
const splinters = (s: S, y: number, up: 1 | -1, r: number) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const p: Vec3 = [Math.cos(a) * r * 0.6, y, Math.sin(a) * r * 0.6]; s.tube([p, [p[0] * 1.4, y + up * (0.05 + 0.035 * ((i * 7) % 3)), p[2] * 1.4]], 0.006, { color: '#e9c48c', ink: 0.6 }, { sides: 5 }); } };
defineWeapon('broken lance', { as: 'spear', long: BREAK + 0.1, end: 0.42, blunt: true, thick: 0.02, round: 0.017, color: '#c8463a', accent: '#f4ead2', sculpt: (s, c) => { grip(s, c.color); bands(s, 0.09, BREAK, 0.03, 0.026, c.color, c.accent); splinters(s, BREAK - 0.005, 1, 0.026); } });
defineWeapon('lance piece', { as: 'arrow', long: LANCE - BREAK, end: 0.12, blunt: true, thick: 0.02, color: '#c8463a', accent: '#f4ead2', sculpt: (s, c) => {
  const L = LANCE - BREAK;
  bands(s, 0, L - 0.06, 0.026, 0.016, c.color, c.accent);
  splinters(s, 0.005, -1, 0.026);
  s.lathe([[0.001, L - 0.07], [0.022, L - 0.07], [0.034, L - 0.03], [0.034, L], [0.001, L]], { color: '#b9c2cf', ink: 1, shine: 0.8 }, { sides: 10 });
} });
/** The pole of a banner. The cloth is drawn by `<Mounted>`, because it waves. */
export const POLE = 1.55;
defineWeapon('banner', { as: 'spear', long: POLE, end: 0.45, blunt: true, thick: 0.018, words: ['flag', 'standard'], color: '#8a5530', accent: '#c23b32', sculpt: (s, c) => {
  s.tube([[0, -0.45, 0], [0, 0.3, 0], [0, 0.9, 0], [0, POLE - 0.06, 0]], 0.0165, { color: c.color, ink: 1 }, { sides: 10 });
  s.lathe([[0.001, POLE - 0.08], [0.026, POLE - 0.07], [0.018, POLE - 0.04], [0.026, POLE - 0.02], [0.001, POLE]], { color: GOLD, ink: 1, shine: 0.8 }, { sides: 12 });
  s.tube([[0, POLE - 0.13, 0], [0, POLE - 0.1, 0]], 0.021, { color: tone(c.accent, -0.2), ink: 0.8 }, { sides: 10 });
} });
