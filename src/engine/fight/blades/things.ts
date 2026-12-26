/** Things of the place that become weapons: a bucket, a bench, a ladder. Each one has a place where a fist can hold it, and strikes with the side that hurts least. */
import type { Vec3 } from '../../math.ts';
import { curve, tone, type Paint, type Sculpt } from '../../solid/sculpt.ts';
import { defineAct } from '../moves.ts';
import { pickUp, putBehind } from './acts.ts';
import { defineWeapon } from './weapons.ts';

const p = (color: string, ink = 1, shine = 0): Paint => ({ color, ink, shine });
const bar = (s: Sculpt, a: Vec3, b: Vec3, r: number, paint: Paint) => s.tube([a, b], r, paint, { sides: 10 });

defineWeapon('bucket', { as: 'mace', long: 0.41, end: 0.03, blunt: true, thick: 0.1, words: ['pail', 'balti'], color: '#8fa3b5', accent: '#6b7b8c', sculpt: (s, c) => {
  // Hangs on its handle: the fist closes round the wood in the middle.
  s.tube(curve(14, (t) => { const a = Math.PI * t; return [Math.cos(a) * 0.118, 0.15 - Math.sin(a) * 0.15, 0]; }), 0.0065, p(c.accent, 0.9, 0.7), { sides: 8 });
  s.tube([[0, -0.028, 0], [0, 0.028, 0]], 0.0145, p('#9a6236', 0.8));
  s.lathe([[0.112, 0.14], [0.122, 0.14], [0.124, 0.15], [0.092, 0.4], [0.001, 0.408], [0.001, 0.398], [0.084, 0.392], [0.112, 0.15]], p(c.color, 1, 0.7), { sides: 30 });
  for (const [y, r] of [[0.19, 0.1185], [0.34, 0.1005]] as const) s.tube(curve(24, (t) => [Math.cos(t * Math.PI * 2) * r, y, Math.sin(t * Math.PI * 2) * r]).slice(0, 24), 0.0055, p(c.accent, 0.4, 0.6), { loop: true, sides: 6 });
  for (const k of [-1, 1]) s.ball([k * 0.121, 0.158, 0], [0.012, 0.02, 0.016], p(c.accent, 0.8, 0.6), { detail: 10 });
} });
defineWeapon('bench', { as: 'staff', long: 0.62, end: 0.4, grip2: 0.3, blunt: true, thick: 0.06, words: ['wooden bench', 'form'], color: '#a8693a', accent: '#c98a52', sculpt: (s, c) => {
  // Both hands on the bar between the legs; the seat goes ahead and takes the blow, or gives it.
  bar(s, [0, -0.38, 0], [0, 0.6, 0], 0.0165, p(c.color));
  s.ball([0.2, 0.11, 0], [0.022, 0.51, 0.125], p(c.accent), { square: 0.75, detail: 26 });
  for (const y of [-0.3, 0.52]) for (const z of [-0.085, 0.085]) bar(s, [0.19, y, z], [-0.13, y + (y > 0 ? 0.035 : -0.035), z * 1.2], 0.0175, p(c.color));
  for (const y of [-0.3, 0.52]) bar(s, [0, y, -0.095], [0, y, 0.095], 0.0125, p(tone(c.color, -0.12)));
} });
defineWeapon('ladder', { as: 'staff', long: 0.95, end: 0.72, grip2: 0.42, blunt: true, thick: 0.04, words: ['wooden ladder', 'seedhi'], color: '#b57b42', accent: '#8a5a30', sculpt: (s, c) => {
  // Carried by one rail, the other one hangs below it: a blow comes with the whole wide side, and everybody sees the rungs.
  for (const z of [0, -0.27]) bar(s, [0, -0.715, z], [0, 0.945, z], 0.0175, p(c.color));
  for (let i = 0; i < 7; i++) { const y = -0.6 + i * 0.24; bar(s, [0, y, -0.004], [0, y, -0.266], 0.0125, p(c.accent)); }
} });
for (const what of ['bucket', 'bench', 'ladder', 'chair']) defineAct(`finds a ${what}`, { words: [`picks up a ${what}`, `grabs a ${what}`, `takes a ${what}`, `finds the ${what}`], perform: (f, _o, t) => pickUp(f, t, putBehind(f, t, what)) });
