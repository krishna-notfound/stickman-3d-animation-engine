/**
 * Clothes of a ninja, each a piece of the wardrobe of its own: suit, hood with only the eyes open, wrapped forearms, split-toe shoes with
 * wrapped shins, and a cloth sash. And three ways to move: `ninja run`, `edge walk`, `prowl`.
 */
import { defineWalk } from '../actor.ts';
import { defineWearable } from '../custom.ts';
import { character } from '../design.ts';
import { lerp, type Vec3 } from '../math.ts';
import { curve } from '../solid/sculpt.ts';

const PI = Math.PI;
defineWearable('ninja suit', { slot: 'torso', color: '#363d51', accent: '#5d667e', tags: ['ninja', 'japan', 'night', 'warrior', 'history'], about: 'Dark crossed jacket and gathered trousers', make: (t) => {
  t.fill();
  // The left side lies over the right one.
  t.patch([[-0.2, 1.08], [-0.02, 0.74], [0.2, 1.08]], t.option('under', t.tone(t.color, -0.4)), 0);
  t.line([[-0.34, 1.06], [-0.16, 0.8], [0.12, 0.46], [0.4, 0.2]], t.accent, 1.9).line([[0.34, 1.06], [0.15, 0.8], [0.0, 0.62]], t.accent, 1.9);
  t.skirt(t.color, { from: 0.12, to: -0.14, flare: 0.028, open: 0.12 });
  t.sleeves(t.color, { length: 0.8, wide: 1.35 }).trousers(t.color, { length: 0.86, wide: 1.55 });
} });
defineWearable('ninja hood', { slot: 'head', line: -1.2, color: '#363d51', accent: '#b9404a', tags: ['ninja', 'japan', 'night', 'warrior', 'mask'], about: 'Hood and mask, only the eyes are free. Options: band (a cloth round the forehead in the accent colour), plate (metal on it)', make: (t) => {
  const s = t.solid;
  if (!s) return;
  // The largest smooth thing on a ninja: with the few corners that are enough for a small drawn piece, its outline is a polygon.
  const detail = s.detail;
  s.detail = Math.max(1, detail);
  // How far round the face the slit is open, and where its edges run: straight above the eyes, lower at the nose.
  const W = 1.02;
  const open = (a: number) => Math.min(1, Math.max(0, (W - Math.abs(a)) / 0.3));
  // Behind the corners of the slit the hood falls over the mask, down to the neck.
  const down = (a: number) => { const q = Math.min(1, Math.max(0, (Math.abs(a) - W) / 0.55)); return q * q * (3 - 2 * q); };
  const top = (a: number) => lerp(lerp(0.07, 0.3, Math.sqrt(open(a))), -1.2, down(a));
  const low = (a: number) => lerp(0.07, -0.2, Math.sqrt(open(a))) - 0.03 * Math.max(0, Math.cos(a * 2.4)) * open(a);
  // The seam lies at the back.
  const round = (u: number) => lerp(-PI, PI, u);
  const fold = (a: number, v: number) => 0.01 * Math.sin(a * 5 + v * 4);
  const cap = (r: number) => (u: number, v: number): Vec3 => { const a = round(u); return t.on(a, lerp(1.55, top(a), v), r + (r > 1 ? fold(a, v) : 0)); };
  // The mask goes down over nose and mouth to the throat. Under the hood it lies closer, or the ink of its rim comes through as a thin line.
  const mask = (r: number) => (u: number, v: number): Vec3 => { const a = round(u); const nose = 0.05 * Math.max(0, Math.cos(a * 2)) * Math.sin(Math.min(1, v * 1.6) * PI) * (Math.abs(a) < 0.78 ? 1 : 0); return t.on(a, lerp(low(a), -1.32, v), r + (r > 1 ? fold(a, v) + nose - 0.06 * down(a) : 0)); };
  s.slab(mask(1.1), mask(0.99), { color: t.tone(t.color, -0.1) }, 72, 14);
  // The hood is put on after it.
  s.slab(cap(1.135), cap(0.99), { color: t.color }, 72, 16);
  s.detail = detail;
  // Loose cloth round the neck, closed below: it goes down into the chest. As a ring one looked into its hole from under the chin, like an open mouth.
  s.lathe([[0.001, -0.74], [0.44, -0.78], [0.53, -0.88], [0.55, -0.97], [0.51, -1.06], [0.45, -1.14], [0.4, -1.22], [0.001, -1.25]], { color: t.tone(t.color, -0.08), ink: 0.5 }, { sides: 28, warp: (p) => [p[0], p[1] - 0.075 * p[2], p[2] + 0.02] });
  const band = t.option<string | boolean>('band', false);
  if (band) {
    const c = typeof band === 'string' ? band : t.accent;
    t.ring(c, { from: 0.36, to: 0.6, size: 1.175 });
    // Its knot at the back, with two ends.
    s.ball(t.on(PI, 0.47, 1.2), [0.1, 0.08, 0.06], { color: c, ink: 0.7 }, { detail: 14 });
    for (const k of [-1, 1]) s.tube(curve(8, (u) => { const q = t.on(PI + k * 0.12, 0.44, 1.2); return [q[0] + k * 0.16 * u, q[1] - 0.62 * u, q[2] - 0.22 * Math.sin(u * 2.4)]; }), (u) => 0.075 + 0.03 * u, { color: c, ink: 0.7 }, { flat: 0.3, up: [0, 0, 1], sides: 10 });
    if (t.options.plate) { const f = (r: number) => (u: number, v: number): Vec3 => t.on(lerp(-0.42, 0.42, u), lerp(0.37, 0.59, v), r); s.slab(f(1.22), f(1.155), { color: typeof t.options.plate === 'string' ? t.options.plate : '#c3ccd8', ink: 0.7, shine: 0.9 }, 14, 4); }
  }
} });
/** Bands of cloth laid one over the other round the end of a limb. Each lies 2.5 mm over the one below it, so the first one begins close to the skin. */
const wrapped = (t: { cuff: (c: string, o: { from: number; to: number; radius: number; flare: number; gap?: number }) => unknown; tone: (c: string, f: number) => string; color: string }, from: number, to: number, radius: number, n: number) => {
  for (let i = 0; i < n; i++) { const w = (to - from) / n; t.cuff(i % 2 ? t.tone(t.color, -0.16) : t.color, { from: from + i * w, to: from + (i + 1) * w + 0.002, radius: radius + 0.0012 * i, flare: 0.0015, gap: 0.004 }); }
};
defineWearable('arm wraps', { slot: 'wrist', color: '#8b93a6', tags: ['ninja', 'japan', 'warrior', 'sport', 'history'], about: 'Cloth wound round the forearms', make: (t) => { wrapped(t, 0.032, 0.17, 0.0285, 5); } });
defineWearable('tabi', { slot: 'feet', color: '#272c3b', accent: '#8b93a6', tags: ['ninja', 'japan', 'history'], about: 'Soft shoes with a split toe and wrapped shins. Option: wraps (false leaves the shins free)', make: (t) => {
  t.shoes(t.color, 1.3);
  if (t.options.wraps !== false) { const own = { cuff: t.cuff, tone: t.tone, color: t.accent }; wrapped(own, 0.02, 0.185, 0.034, 4); }
  const s = t.solid;
  if (!s) return;
  // The big toe stands apart.
  s.ball([-0.017, 0.002, 0.128], [0.017, 0.02, 0.027], { color: t.color, ink: 0.7 }, { detail: 14 });
  s.ball([0.014, 0.0, 0.122], [0.024, 0.019, 0.028], { color: t.color, ink: 0.7 }, { detail: 14 });
} });
defineWearable('sash belt', { slot: 'waist', color: '#8c2f3b', tags: ['ninja', 'japan', 'history', 'pirate', 'warrior', 'sport'], about: 'Broad cloth sash, tied at the side with two ends', make: (t) => {
  t.belt(t.color, { h: 0.15, wide: 0.062, buckle: false });
  t.line([[-PI, 0.17], [-0.4, 0.14], [0.7, 0.19]], t.tone(t.color, -0.25), 0.7);
  const s = t.solid;
  if (!s) return;
  s.ball(t.on(-0.72, 0.15, 0.03), [0.03, 0.026, 0.018], { color: t.tone(t.color, 0.08), ink: 0.7 }, { yaw: -0.72, detail: 14 });
  s.hang = true;
  for (const [a, h] of [[-0.84, -0.34], [-0.6, -0.24]]) s.tube(curve(9, (u) => { const q = t.on(a, Math.max(0.05, lerp(0.12, h, u)), 0.034 + 0.03 * u); return [q[0], lerp(t.on(0, 0.12)[1], t.on(0, 0)[1] + h * 0.5, u), q[2]]; }), (u) => 0.021 + 0.009 * u, { color: t.color, ink: 0.7 }, { flat: 0.35, up: [Math.sin(a), 0, Math.cos(a)], sides: 10 });
  s.hang = false;
} });

/** Low and long, both arms laid back behind the body. */
defineWalk('ninja run', { step: 0.86, frames: 7, lift: 0.17, lean: 0.46, crouch: 0.09, arms: 0.12, width: 0.03, air: 1.6, back: 1.15 }, 'run');
/** One foot before the other on a ridge, a beam or a rope, the arms out for balance. */
defineWalk('edge walk', { step: 0.36, frames: 13, lift: 0.075, lean: 0.03, crouch: 0.045, arms: 0.15, width: 0, air: 0, out: 1.05, sway: 0.05 });
/** Bent low, every foot set down with care. */
defineWalk('prowl', { step: 0.5, frames: 14, lift: 0.1, lean: 0.38, crouch: 0.16, arms: 0.3, width: 0.075, air: 0 }, 'sneak');

const kit = (o: { suit: string; line: string; wraps: string; shoes: string; sash: string; hood?: Record<string, unknown>; carry?: { weapon: string; at?: 'back' | 'hip' | 'low back' | 'pouch'; cover?: string; color?: string; accent?: string; strap?: string }[]; build?: string }) => character({
  build: o.build ?? { waist: 0.145, chest: 0.115, depth: 0.105 }, hair: { style: 'none', color: '#000000' }, art: { hands: o.shoes },
  wear: [{ style: 'ninja suit', color: o.suit, accent: o.line }, { style: 'ninja hood', color: o.suit, accent: o.sash, ...o.hood }, { style: 'arm wraps', color: o.wraps }, { style: 'tabi', color: o.shoes, accent: o.wraps }, { style: 'sash belt', color: o.sash }],
  carry: o.carry ?? [{ weapon: 'ninja sword', at: 'back', strap: o.shoes }, { weapon: 'throwing star', cover: o.shoes }],
} as never);
/** Four ready ninjas. They are roles too: `role('ninja')`, `role('ninja leader')`. */
export const NINJAS = {
  ninja: kit({ suit: '#363d51', line: '#5d667e', wraps: '#8b93a6', shoes: '#232836', sash: '#9b3442' }),
  'blue ninja': kit({ suit: '#2c4a80', line: '#5a7fc0', wraps: '#9fb2d6', shoes: '#1c2d52', sash: '#d9dfea' }),
  'winter ninja': kit({ suit: '#e6ecf3', line: '#aab8c9', wraps: '#c2cfdd', shoes: '#7f90a5', sash: '#5b7391' }),
  'ninja leader': kit({ suit: '#8f2733', line: '#d9a441', wraps: '#2b2830', shoes: '#231f27', sash: '#2b2830', hood: { band: '#2b2830', plate: '#e2b04a' }, carry: [{ weapon: 'ninja sword', at: 'back', strap: '#231f27', cover: '#231f27', accent: '#e2b04a', color: '#7a1f2a' }, { weapon: 'wakizashi', at: 'low back', cover: '#231f27', accent: '#e2b04a', color: '#7a1f2a', strap: '#231f27' }, { weapon: 'throwing star', cover: '#231f27' }] }),
};
