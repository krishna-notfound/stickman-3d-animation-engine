/** What people do between the blows, and the ready styles. Stillness is what makes the fast parts fast. */
import { add, mul } from '../math.ts';
import { getUp } from './falls.ts';
import { defineAct, defineStyle } from './moves.ts';
import type { Fighter, Half } from './rig.ts';
import { guard } from './stances.ts';
import { circle, plant, shuffle } from './steps.ts';
import { dirTo } from './strikes.ts';

const HALVES: Half[] = ['front', 'back'];
const side = (h: Half) => (h === 'front' ? -1 : 1);
const step = (f: Fighter, o: Fighter, t: number, k: number, F: number) => { const d = dirTo(f, o, t); const p = f.rootAt(t); return shuffle(f, t, [p[0] + d[0] * k, p[2] + d[2] * k], F); };

defineAct('waits', { words: ['pause', 'pauses', 'wait', 'stares', 'sizes up'], perform: (f, _o, t, n) => { f.pulse('lean', t, 0.04, 8, 4, 10, 'inOut'); return t + (n ? n * 30 : 18); } });
defineAct('circles', { words: ['circle', 'circles round', 'walks round'], perform: (f, o, t, n) => {
  let a = (n ? (n * Math.PI) / 180 : 0.55) * (f.m > 0 ? 1 : -1);
  if (!n) {
    // Round the other one, but never so far that one of them stands with the back to the viewer.
    const p = f.rootAt(t);
    const c = o.rootAt(t);
    const depth = (x: number) => { const q = Math.atan2(p[0] - c[0], p[2] - c[2]) + x; return Math.abs(Math.sin(q) * f.view[0] + Math.cos(q) * f.view[2]); };
    if (depth(a) > 0.45) a = depth(-a) < depth(a) ? -a : a * 0.4;
  }
  return circle(f, t, a, { frames: n ? undefined : 26 });
} });
defineAct('closes in', { words: ['steps in', 'comes closer', 'advances'], perform: (f, o, t, n) => { step(f, o, t, n ?? 0.4, 11); return t + 11; } });
defineAct('backs off', { words: ['retreats', 'moves away'], perform: (f, o, t, n) => { step(f, o, t, -(n ?? 0.5), 13); return t + 13; } });
defineAct('feints', { words: ['feint', 'fakes'], perform: (f, _o, t) => { f.hand('front', t, t + 3, { right: -0.1, up: 0.56, forward: 0.46 }, { ease: 'in' }).pulse('lean', t, 0.12, 3, 0, 6).pulse('h', t, -0.05, 3, 0, 6); guard(f, t + 4, t + 11); return t + 10; } });
defineAct('taunts', { words: ['taunt', 'waves over', 'come on', 'provokes'], perform: (f, _o, t) => {
  f.face('smug', t, 0.6);
  f.set(t, t + 8, { lean: -0.1, h: f.build.hip - 0.02, hip: -0.15, twist: 0 });
  // The palm up, and twice the fingers: come.
  f.hand('front', t, t + 8, (q) => { const c = f.bones(q); const w = q > t + 8 && q < t + 26 ? Math.max(0, Math.sin(((q - t - 8) / 9) * Math.PI * 2)) : 0; return add(add(c.hips, mul(c.trunk.u, 0.36 + 0.09 * w)), add(mul(c.trunk.f, 0.42 - 0.13 * w), mul(c.trunk.r, -0.12 * f.mAt(q)))); }, { elbow: [0.3, -1, 0] });
  f.hand('back', t, t + 8, { right: 0.2, up: 0.1, forward: 0.04 }, { elbow: [1, 0, -0.6] });
  f.pulse('headPitch', t + 10, -0.16, 5, 8, 6).pulse('headRoll', t + 9, 0.14, 5, 9, 6);
  guard(f, t + 28, t + 38);
  f.face('angry', t + 32, 0);
  return t + 34;
} });
defineAct('cracks knuckles', { words: ['cracks fists', 'fist in palm'], perform: (f, _o, t) => {
  for (const h of HALVES) f.hand(h, t, t + 8, (q) => { const c = f.bones(q); const w = Math.exp(-Math.max(0, q - t - 12) * 0.5) * (q > t + 12 ? 0 : 0.12); return add(add(c.hips, mul(c.trunk.u, 0.34)), add(mul(c.trunk.f, 0.3), mul(c.trunk.r, side(h) * f.mAt(q) * (0.03 + w)))); }, { elbow: [1, -0.1, 0] });
  f.pulse('neckR', t + 14, 0.35, 4, 3, 5).pulse('neckR', t + 24, -0.35, 4, 3, 5);
  guard(f, t + 34, t + 43);
  return t + 40;
} });
defineAct('gets up', { words: ['stands up', 'rises', 'get up'], perform: (f, _o, t) => { if (!f.down) return t; const e = getUp(f, t, 'normal'); f.face('angry', e - 12, 0.6); return e; } });
defineAct('gets up slowly', { words: ['struggles up', 'rises slowly'], perform: (f, _o, t) => { if (!f.down) return t; const e = getUp(f, t, 'slow'); f.face('effort', t + 6, 0.3).face('angry', e - 8, 0.6); return e; } });
defineAct('springs up', { words: ['kip up', 'kips up', 'leaps up'], perform: (f, _o, t) => { if (!f.down) return t; const e = getUp(f, t, 'kip'); f.face('angry', t + 10, 1); return e; } });
defineAct('breathes', { words: ['catches breath', 'pants'], perform: (f, _o, t) => {
  f.set(t, t + 12, { lean: 0.02, hip: -0.1, twist: 0, h: f.build.hip - 0.01, look: 1, alive: 0.1 });
  for (const h of HALVES) f.hand(h, t + (h === 'front' ? 0 : 3), t + 14, { right: side(h) * 0.2, up: 0.0, forward: 0.06 });
  plant(f, t + 2, 12, { wide: 0.8 });
  for (let i = 0; i < 3; i++) f.pulse('squash', t + 10 + i * 16, 0.05, 7, 0, 8, 'inOut').pulse('headPitch', t + 10 + i * 16, -0.1, 7, 0, 8, 'inOut');
  return t + 40;
} });
defineAct('dusts hands', { words: ['dusts off', 'claps the dust off'], perform: (f, _o, t) => {
  f.set(t, t + 10, { lean: -0.05, hip: 0, twist: 0, h: f.build.hip - 0.005, alive: 0.1 });
  plant(f, t, 10, { wide: 0.8 });
  for (const h of HALVES) f.hand(h, t, t + 9, (q) => { const c = f.bones(q); const w = Math.sin(((q - t - 9) / 6) * Math.PI) * side(h); return add(add(c.hips, mul(c.trunk.u, 0.36 + 0.07 * w)), add(mul(c.trunk.f, 0.28), mul(c.trunk.r, side(h) * f.mAt(q) * 0.035))); }, { elbow: [1, -0.3, 0] });
  for (const h of HALVES) f.hand(h, t + 28, t + 38, { right: side(h) * 0.2, up: 0.0, forward: 0.06 });
  f.face('smug', t + 6, 0.4);
  return t + 38;
} });
defineAct('cheers', { words: ['celebrates', 'wins'], perform: (f, _o, t) => {
  f.face('happy', t + 4, 1);
  f.set(t, t + 8, { lean: -0.12, hip: 0, twist: 0, h: f.build.hip, look: 0, alive: 0 });
  plant(f, t, 9, { wide: 0.9 });
  for (const h of HALVES) f.hand(h, t + 2, t + 9, (q) => { const c = f.bones(q); const w = Math.sin(((q - t) / 7) * Math.PI); return add(add(c.hips, mul(c.trunk.u, 0.92 + 0.05 * w)), add(mul(c.trunk.r, side(h) * f.mAt(q) * 0.34), mul(c.trunk.f, 0.06))); }, { ease: 'back', elbow: [1, 0.2, -0.2] });
  for (let i = 0; i < 3; i++) f.pulse('h', t + 9 + i * 9, -0.06, 3, 0, 5, 'inOut');
  return t + 38;
} });
defineAct('adjusts cuff', { words: ['adjusts the cuff', 'fixes the sleeve', 'straightens the shirt'], perform: (f, _o, t) => {
  f.set(t, t + 9, { lean: -0.04, hip: 0, twist: 0, h: f.build.hip, look: 0.2, alive: 0 });
  plant(f, t, 9, { wide: 0.8 });
  const wrist = (q: number) => { const c = f.bones(q); return add(add(c.hips, mul(c.trunk.u, 0.24)), add(mul(c.trunk.f, 0.31), mul(c.trunk.r, -0.03 * f.mAt(q)))); };
  f.hand('front', t, t + 9, wrist, { elbow: [1, -0.4, 0] });
  f.hand('back', t + 2, t + 10, (q) => { const c = f.bones(q); return add(wrist(q), add(mul(c.trunk.r, (-0.075 + 0.02 * Math.sin((q - t) * 0.9)) * f.mAt(q)), mul(c.trunk.f, 0.0))); }, { elbow: [1, -0.4, 0] });
  f.pulse('headPitch', t + 4, 0.25, 6, 14, 8);
  f.face('bored', t + 2, 0.2);
  for (const h of HALVES) f.hand(h, t + 30, t + 40, { right: side(h) * 0.2, up: 0.0, forward: 0.06 });
  f.key('look', t + 28, t + 34, 1);
  return t + 38;
} });

defineStyle('street', { stance: 'street' });
defineStyle('boxing', { stance: 'boxer', tempo: 0.9 });
defineStyle('martial', { stance: 'martial' });
defineStyle('hero', { stance: 'hero' });
defineStyle('mass', { stance: 'street' });
