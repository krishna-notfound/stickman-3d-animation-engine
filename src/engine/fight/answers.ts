/** What the other one does: getting hit in many ways, and getting out of the way. */
import { defineExpression } from '../actor.ts';
import { defineEyes } from '../custom.ts';
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { ahead, getUp, kneel, launch, limp, topple, tripped } from './falls.ts';
import { defineAnswer, type Hit } from './moves.ts';
import type { Fighter, Half } from './rig.ts';
import { flat, turnAbout, yawOf } from './space.ts';
import { guard } from './stances.ts';
import { facing, plant, shuffle } from './steps.ts';
import { dirTo, rightOfDir } from './strikes.ts';

/** The moment of the blow: eyes pressed shut. */
defineEyes('pain', (b) => {
  // Two short lines that meet toward the nose: > <
  const { ctx } = b;
  const [w, h] = [b.R * 0.15 * b.w, b.R * 0.12];
  const s = -b.side;
  ctx.strokeStyle = b.ink;
  ctx.lineWidth = b.line * 1.15;
  ctx.beginPath();
  ctx.moveTo(b.x - s * w, b.y - h);
  ctx.lineTo(b.x + s * w * 0.8, b.y + h * 0.1);
  ctx.lineTo(b.x - s * w, b.y + h * 1.2);
  ctx.stroke();
});
export const OUCH = defineExpression('ouch', { eyes: 'pain', mouth: 'grit', brow: -0.3, tilt: -0.6 });
const HALVES: Half[] = ['front', 'back'];
/** The direction of a blow as the body feels it: forward, to its right (for a left lead) and up. */
const felt = (b: Fighter, t: number, d: Vec3) => { const q = b.bones(t).body; return { f: dot(d, q.f), r: dot(d, q.r) * b.m, u: d[1] }; };

/** The head is thrown away from the blow, turns with it, and swings back later than the body. */
export function snapHead(b: Fighter, t: number, d: Vec3, k: number, hold = 1): void {
  const q = felt(b, t, d);
  const out = 7 + 6 * k;
  b.pulse('neckF', t, clamp(q.f, -1, 1) * 0.62 * k - Math.max(0, q.u) * 0.3 * k, 2, hold, out).pulse('neckR', t, q.r * 0.6 * k, 2, hold, out);
  b.pulse('headPitch', t, q.f * 0.55 * k - Math.max(0, q.u) * 0.7 * k, 2, hold + 1, out + 2).pulse('headYaw', t, -q.r * 1.1 * k, 2, hold + 1, out + 2).pulse('headRoll', t, q.r * 0.35 * k, 2.5, hold, out + 3);
  // A small swing past the middle.
  b.pulse('neckF', t + 4 + hold, -q.f * 0.14 * k, out * 0.6, 0, 8, 'inOut').pulse('headPitch', t + 6 + hold, -q.f * 0.16 * k, out * 0.6, 0, 8, 'inOut');
}
const sore = (b: Fighter, t: number, power: number, after = 'angry') => { b.face(OUCH, t, 1 + power); b.face(after, t + 8 + Math.round(power * 12), 0); };
const loose = (b: Fighter, t: number, k: number) => HALVES.forEach((h, i) => b.hand(h, t, t + 3 + i, { right: (h === 'front' ? -1 : 1) * (0.26 + 0.14 * k), up: 0.34 + 0.16 * k * (i ? 1 : 0.6), forward: 0.26 + 0.1 * k }, { ease: 'out' }));
/** Where a blow carries somebody: along its way, but always away from the one who hit. */
export const drift = (b: Fighter, a: Fighter, hit: Hit): Vec3 => { const f = flat(hit.dir); const q = dirTo(a, b, hit.frame); return norm([f[0] * 0.45 + q[0] * 0.75, 0, f[2] * 0.45 + q[2] * 0.75]); };
const glide = (u: number) => u * (2 - u);
const spotBack = (b: Fighter, t: number, d: Vec3, k: number) => ahead(b.rootAt(t), flat(d), k);

/** Where they would have been on a frame, moved by `k`: read before anything is cut. */
const planned = (b: Fighter, h: number, d: Vec3, k: number) => { const p = ahead(b.rootAt(h), d, k); return p; };

// ---------------------------------------------------------------- hit
defineAnswer('flinch', { perform: (b, _a, hit) => {
  const [t, k] = [hit.frame, 0.55 + hit.power];
  b.cut(t);
  snapHead(b, t, hit.dir, k * 0.7);
  const q = felt(b, t, hit.dir);
  b.set(t, t + 2, { lean: 0.02 + q.f * 0.2 * k, sway: q.r * 0.14 * k, twist: -q.r * 0.2 * k }, 'out').pulse('h', t, -0.03, 2, 0, 6);
  sore(b, t, 0.1);
  guard(b, t + 4, t + 12);
  shuffle(b, t + 1, spotBack(b, t, hit.dir, 0.1 * k), 8, { yaw: b.value('yaw', t) });
  return { free: t + 9, open: t + 5 };
} });
defineAnswer('snap', { perform: (b, a, hit) => {
  const [t, k] = [hit.frame, 0.7 + hit.power * 0.7];
  b.cut(t);
  snapHead(b, t, hit.dir, k, 2);
  const q = felt(b, t, hit.dir);
  b.set(t, t + 3, { lean: q.f * 0.38 * k, sway: q.r * 0.26 * k, twist: -q.r * 0.45 * k, hip: -0.4 - q.r * 0.2, shiftF: q.f * 0.06 }, 'out').pulse('h', t, -0.05, 3, 1, 9);
  b.key('alive', t, t + 2, 0);
  loose(b, t, k * 0.6);
  sore(b, t, 0.4);
  // Caught by the back foot one moment later.
  shuffle(b, t + 1, spotBack(b, t, drift(b, a, hit), 0.24 * k), 9, { yaw: b.value('yaw', t), ease: 'out' });
  guard(b, t + 9, t + 20);
  return { free: t + 15, open: t + 8 };
} });
defineAnswer('fold', { perform: (b, _a, hit) => {
  const [t, k] = [hit.frame, 0.7 + hit.power * 0.6];
  b.cut(t);
  // Hips are driven back, the chest falls over them, both feet are dragged.
  b.set(t, t + 3, { h: b.build.hip - 0.14, hip: -0.15, twist: 0, shiftF: -0.12 * k, look: 0.3, alive: 0 }, 'out').set(t + 0.5, t + 6, { lean: 0.62 * k, neckF: 0.3, headPitch: 0.25 }, 'out');
  b.go(t, t + 5, spotBack(b, t, hit.dir, 0.48 * k), 'out');
  const yaw = b.value('yaw', t);
  plant(b, t + 0.2, 5.5, { at: spotBack(b, t, hit.dir, 0.48 * k), yaw, first: 'back', height: 0.03 });
  for (const h of HALVES) b.hand(h, t, t + 5, { right: h === 'front' ? -0.05 : 0.07, up: 0.16, forward: 0.17 }, { ease: 'out', elbow: [1, -0.2, 0] });
  b.face('shock', t, 1.4).face('worried', t + 16, 0);
  const up = t + 12 + Math.round(8 * hit.power);
  b.pulse('squash', t + 7, 0.03, 4, 0, 5);
  guard(b, up, up + 13);
  return { free: up + 9, open: t + 10 };
} });
defineAnswer('stagger', { perform: (b, a, hit) => {
  const [t, k] = [hit.frame, 0.6 + hit.power * 0.8];
  b.cut(t);
  const q = felt(b, t, hit.dir);
  if (hit.at[1] > b.shoulder(t, 'front')[1]) snapHead(b, t, hit.dir, k, 2);
  const steps = 2 + Math.round(hit.power * 2);
  const F = 6.5;
  const yaw = b.value('yaw', t);
  const D = 0.27 * k * steps;
  const from = b.rootAt(t);
  const d = drift(b, a, hit);
  // The body is ahead of the feet, and the feet run after it.
  b.go(t, t + steps * F, ahead(from, d, D), glide);
  b.set(t, t + 3, { lean: q.f * 0.42 * k, sway: q.r * 0.2 * k, twist: -q.r * 0.4 * k, hip: -0.15, h: b.build.hip - 0.07, alive: 0 }, 'out');
  for (let i = 0; i < steps; i++) {
    const h: Half = i % 2 ? 'front' : 'back';
    const w = glide(Math.min(1, (i + 1.7) / steps));
    const at = ahead(from, d, D * w + (h === 'back' ? 0.14 : -0.02));
    const s = (b.side(h) === 'R' ? 1 : -1) * (0.1 + 0.05 * (i % 2));
    b.step(h, t + i * F + 0.5, t + (i + 1) * F, [at[0] - Math.cos(yaw) * s, at[1] + Math.sin(yaw) * s], yaw - (h === 'back' ? 0.7 : 0.2) * b.m, { height: 0.07 });
    b.pulse('sway', t + i * F, (i % 2 ? -0.16 : 0.16) * k, F * 0.5, 0, F * 0.7, 'inOut').pulse('h', t + (i + 1) * F - 1, -0.05, 2, 0, F - 2);
  }
  // Arms look for balance, one after the other.
  HALVES.forEach((h, i) => b.hand(h, t, t + 4 + i * 2, (f) => { const c = b.bones(f); const w = (f - t) * 0.42 + i * Math.PI; const s = b.side(h, f) === 'R' ? 1 : -1; return add(b.shoulder(f, h), add(mul(c.trunk.r, s * (0.36 + 0.06 * Math.sin(w))), add(mul(c.trunk.u, 0.02 + 0.2 * Math.sin(w)), mul(c.trunk.f, 0.16 + 0.12 * Math.cos(w))))); }, { ease: 'out' }));
  sore(b, t, 0.6);
  const end = t + steps * F;
  guard(b, end, end + 13);
  plant(b, end + 2, 11, { at: ahead(from, d, D), yaw: facing(b, end) });
  b.key('yaw', end, end + 10, facing(b, end));
  return { free: end + 11, open: t + 11 };
} });
defineAnswer('spin', { perform: (b, a, hit) => {
  const [t, k] = [hit.frame, 0.7 + hit.power * 0.6];
  b.cut(t);
  const q = felt(b, t, hit.dir);
  const way = Math.abs(q.r) < 0.15 ? 1 : -Math.sign(q.r) * b.m;
  snapHead(b, t, hit.dir, k, 1);
  const yaw = b.value('yaw', t);
  const F = 17;
  const d = drift(b, a, hit);
  const from = b.rootAt(t);
  const D = 0.5 * k;
  b.key('yaw', t, t + F, yaw + way * Math.PI * 2, 'out').go(t, t + F, ahead(from, d, D), 'out');
  b.set(t, t + 4, { lean: 0.12, sway: 0.18, hip: 0, twist: 0, h: b.build.hip - 0.06, alive: 0, look: 0 }, 'out');
  // Three quick steps round, on the balls of the feet.
  for (let i = 0; i < 4; i++) {
    const h: Half = i % 2 ? 'front' : 'back';
    const u = (i + 1.4) / 4.4;
    const w = 1 - (1 - Math.min(1, u)) ** 3;
    const y = yaw + way * Math.PI * 2 * w;
    const c = ahead(from, d, D * w);
    const s = (b.side(h) === 'R' ? 1 : -1) * 0.12;
    b.step(h, t + i * 4.2 + 0.5, t + (i + 1) * 4.2, [c[0] - Math.cos(y) * s, c[1] + Math.sin(y) * s], y, { heel: 0.5, height: 0.05 });
  }
  for (const h of HALVES) b.hand(h, t, t + 7, { right: (h === 'front' ? -1 : 1) * 0.44, up: 0.36, forward: -0.05 }, { ease: glide, elbow: [0.2, -0.3, -1] });
  b.face(OUCH, t, 1.4).face('dizzy', t + 9, 0).face('angry', t + F + 18, 0);
  b.key('look', t + F, t + F + 6, 1);
  guard(b, t + F + 2, t + F + 14);
  plant(b, t + F + 1, 11, { at: ahead(from, d, D), yaw: yaw + way * Math.PI * 2 });
  return { free: t + F + 12, open: t + F - 3 };
} });
defineAnswer('knees', { down: true, words: ['knees give way', 'crumples'], perform: (b, _a, hit) => {
  const t = hit.frame;
  b.cut(t);
  snapHead(b, t, hit.dir, 0.8, 2);
  b.face(OUCH, t, 1.4).face('dizzy', t + 7, 0);
  b.set(t, t + 4, { lean: -0.12, sway: 0.1, alive: 0, look: 0.2 }, 'out');
  for (const h of HALVES) b.hand(h, t, t + 9, { right: h === 'front' ? -0.17 : 0.17, up: -0.04, forward: 0.05 });
  const on = kneel(b, t + 7, 11);
  b.set(t + 8, on + 4, { lean: 0.2, neckF: 0.35, headPitch: 0.3, sway: 0 });
  // A long moment on the knees, then forward onto the face.
  const go = on + 14;
  b.pulse('sway', on + 2, 0.14, 7, 0, 7, 'inOut');
  const P = b.rootAt(go);
  const yaw = b.value('yaw', go);
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  b.key('flip', go, go + 11, Math.PI / 2, 'in').key('h', go, go + 11, 0.12, 'in').go(go, go + 11, ahead(P, f, 0.25), 'in');
  b.set(go, go + 9, { lean: 0, neckF: 0, headPitch: 0, look: 0 });
  b.pulse('h', go + 11, 0.03, 3, 0, 4);
  HALVES.forEach((h, i) => { b.hand(h, go + 3, go + 12 + i, { right: h === 'front' ? -0.3 : 0.24, up: h === 'front' ? 0.6 : 0.1, forward: 0.1 }, { ease: 'in' }); b.foot(h, go + 2, go + 12, b.legAt(h, 0.12, -0.66, 0.03, [0.35, -1, 0.35]), { knee: [0.5, 0, -0.2] }); });
  b.down = true; for (const k of b.along) k.guard?.(go, go + 8);
  return { free: go + 20, hits: [{ frame: go + 11, at: add(b.rootAt(go + 11), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.45, kind: 'fall', on: b.name, by: hit.by }] };
} });
defineAnswer('fly', { down: true, words: ['flies', 'is thrown back', 'flies back'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  const low = hit.at[1] < b.shoulder(t, 'front')[1];
  const up = Math.max(0, hit.dir[1]);
  const dist = 0.7 + 1.9 * hit.power;
  if (!low) snapHead(b, t, hit.dir, 1, 3);
  b.face(low ? 'shock' : OUCH, t, 2);
  const r = launch(b, t, drift(b, a, hit), { dist: dist * (1 - 0.35 * up), air: 13 + 8 * hit.power + 9 * up, turns: up > 0.5 && hit.power > 0.85 ? 1 : 0, shape: low ? 'fold' : 'arch', power: hit.power, by: hit.by });
  b.face('dizzy', r.land + 4, 0);
  return { free: r.still, hits: r.hits };
} });
defineAnswer('down', { down: true, words: ['falls', 'goes down', 'knocked down'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  snapHead(b, t, hit.dir, 0.9, 4);
  b.face(OUCH, t, 1.6);
  const r = topple(b, t, drift(b, a, hit), { frames: 15, driven: true, power: 0.4 + hit.power * 0.3, by: hit.by });
  b.face('dizzy', r.land + 3, 0);
  return { free: r.still, hits: r.hits };
} });
defineAnswer('taken down', { down: true, words: ['is tackled', 'goes down with him'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  b.face('shock', t, 1.6);
  const r = launch(b, t, dirTo(a, b, t), { dist: 1.15, air: 12, shape: 'fold', power: 0.6, by: hit.by, slide: 0.3 });
  b.face(OUCH, r.land, 1).face('dizzy', r.land + 10, 0);
  return { free: r.still, hits: r.hits };
} });
defineAnswer('trip', { down: true, words: ['is swept', 'trips'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  b.face('shock', t, 1.6);
  // The legs come toward the one who took them, so the body falls across the view.
  const r = tripped(b, t, mul(dirTo(a, b, t), -1), { by: hit.by });
  b.face(OUCH, r.land, 1).face('dizzy', r.land + 12, 0);
  return { free: r.still, hits: r.hits };
} });
defineAnswer('dizzy', { words: ['sees stars', 'wobbles'], perform: (b, _a, hit) => {
  const t = hit.frame;
  b.cut(t);
  snapHead(b, t, hit.dir, 0.7, 2);
  b.face(OUCH, t, 1.2).face('dizzy', t + 7, 0).face('angry', t + 58, 0);
  const wave = (k: number, p: number) => (f: number) => k * Math.sin((f - t) * 0.2 + p) * clamp((f - t) / 10, 0, 1);
  b.key('alive', t, t + 2, 0).key('sway', t + 1, t + 9, wave(0.22, 0)).key('lean', t + 1, t + 9, wave(0.14, 1.4)).key('neckR', t + 1, t + 9, wave(0.3, -0.7)).key('headRoll', t + 1, t + 9, wave(0.3, -1)).key('h', t, t + 9, b.build.hip - 0.09).key('look', t, t + 5, 0);
  for (const h of HALVES) b.hand(h, t, t + 10, { right: h === 'front' ? -0.22 : 0.24, up: 0.06, forward: 0.12 });
  shuffle(b, t + 8, spotBack(b, t, hit.dir, 0.16), 14, { yaw: b.value('yaw', t) });
  guard(b, t + 52, t + 64);
  return { free: t + 60, open: t + 14 };
} });
defineAnswer('faint', { down: true, words: ['faints', 'passes out'], perform: (b, _a, hit) => {
  const t = hit.frame;
  b.cut(t);
  b.face('dizzy', t + 2, 1);
  b.set(t, t + 10, { lean: 0, hip: 0, twist: 0, h: b.build.hip, alive: 0, look: 0, sway: 0.08 });
  b.pulse('sway', t + 10, -0.18, 8, 0, 8, 'inOut');
  for (const h of HALVES) b.hand(h, t, t + 12, { right: h === 'front' ? -0.17 : 0.17, up: -0.04, forward: 0.02 });
  const r = topple(b, t + 24, hit.dir, { frames: 20, power: 0.45, by: hit.by });
  b.face('asleep', r.land - 2, 0);
  return { free: r.still, hits: r.hits };
} });
defineAnswer('giveup', { down: true, words: ['gives up', 'surrenders', 'begs'], perform: (b, _a, hit) => {
  const t = hit.frame + 4;
  b.cut(hit.frame);
  b.face('worried', t, 1.4);
  for (const h of HALVES) b.hand(h, t, t + 8, { right: h === 'front' ? -0.34 : 0.34, up: 0.72, forward: 0.2 }, { ease: 'out' });
  b.set(t, t + 8, { lean: -0.1, hip: 0, twist: 0, look: 1 });
  const on = kneel(b, t + 14, 11);
  b.set(on - 4, on + 6, { lean: 0.12 });
  for (const h of HALVES) b.hand(h, on, on + 8, (f) => { const c = b.bones(f); const s = b.side(h, f) === 'R' ? 1 : -1; return add(add(c.hips, mul(c.trunk.u, 0.42 + 0.02 * Math.sin(f * 0.6))), add(mul(c.trunk.f, 0.3), mul(c.trunk.r, 0.022 * s))); });
  b.down = true;
  return { free: on + 10 };
} });

// ---------------------------------------------------------------- not hit
/** Give way a little under a blow that is stopped. */
const give = (b: Fighter, t: number, hit: Hit, k: number) => { const q = felt(b, t, hit.dir); b.pulse('lean', t, q.f * 0.2 * k, 2, 1, 8).pulse('h', t, -0.03, 2, 1, 7); b.go(t, t + 6, spotBack(b, t, hit.dir, 0.12 * k), 'out'); plant(b, t + 1, 8, { at: spotBack(b, t, hit.dir, 0.12 * k), yaw: b.value('yaw', t), first: 'back', height: 0.02 }); };

defineAnswer('block', { avoids: true, kind: 'block', words: ['guards', 'covers', 'cross block', 'crosses the arms', 'crossed forearms', 'blocks with both arms'], meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.11)), perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 6, b.start);
  const stay = planned(b, h, dirTo(a, b, h), 0);
  b.cut(t);
  const d = flat(hit.dir);
  const high = hit.at[1] > b.shoulder(h, 'front')[1] - 0.12;
  const R = rightOfDir(d);
  b.set(t, h - 1, { hip: -0.25, twist: 0, lean: high ? 0.02 : 0.2, h: b.build.hip - 0.11, alive: 0 }, 'out');
  // The head behind the arms, not in them: whoever still leaned back when the blow began stands further away now.
  const lean = sub(b.headAt(h), b.rootAt(h));
  const way = dirTo(a, b, h);
  if (high) { const k = dot(sub(hit.at, [stay[0], 0, stay[1]]), way) + b.build.head + 0.12 - dot(lean, way); stay[0] += way[0] * k; stay[1] += way[2] * k; }
  if (Math.hypot(stay[0] - b.rootAt(h)[0], stay[1] - b.rootAt(h)[2]) > 0.03) shuffle(b, t, stay, h - t, { yaw: b.value('yaw', h) });
  // Both forearms stand where the blow arrives: the front one takes it, the other one is behind it.
  HALVES.forEach((q, i) => {
    const k = b.side(q) === 'R' ? -1 : 1;
    const up = high ? 0.12 : -0.02;
    b.hand(q, t, h - 1, add(hit.at, add(mul(R, 0.055 * k), add([0, up + i * 0.02, 0], mul(d, 0.045 + i * 0.03)))), { ease: 'out', elbow: [0.45, -1, 0.35] });
  });
  // Then the arms go with the body.
  HALVES.forEach((q) => b.hand(q, h + 1, h + 5, { right: q === 'front' ? -0.05 : 0.07, up: high ? 0.62 : 0.36, forward: 0.3 }, { ease: 'out', elbow: [0.45, -1, 0.35] }));
  b.face('effort', t, 0.4).face('angry', h + 10, 0);
  give(b, h, hit, (0.6 + hit.power) * size);
  guard(b, h + 6, h + 14);
  return { free: h + 8 };
} });
defineAnswer('parry', { avoids: true, kind: 'block', words: ['deflects', 'slaps away'], meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.12)), perform: (b, a, hit) => {
  const h = hit.frame;
  const t = Math.max(h - 5, b.start);
  b.cut(t);
  const d = flat(hit.dir);
  const R = mul(rightOfDir(d), -b.m);
  // The front hand meets the wrist from the side and takes it past the head.
  b.hand('front', t, h, add(hit.at, add(mul(R, -0.06), mul(d, -0.02))), { ease: 'in', elbow: [0.4, -1, 0.1] });
  const past = add(hit.at, add(mul(R, 0.24), mul(d, -0.04)));
  b.hand('front', h, h + 4, past, { ease: 'out' });
  a.hand(handOf(a, h, hit.at), h, h + 4, add(past, add(mul(R, 0.06), mul(d, 0.03))), { ease: 'out' });
  b.set(t, h + 2, { twist: 0.35, sway: -0.16, lean: 0.05, h: b.build.hip - 0.1 }).pulse('headYaw', h, 0.2, 3, 2, 6);
  b.face('smug', h + 2, 0.3).face('angry', h + 16, 0);
  guard(b, h + 5, h + 13);
  return { free: h + 5 };
} });
/** The hand of `a` that is nearest to a point. */
export const handOf = (a: Fighter, t: number, at: Vec3): Half => { const far = (h: Half) => { const v = sub(a.handAt(t, h), at); return dot(v, v); }; return far('front') < far('back') ? 'front' : 'back'; };
defineAnswer('duck', { avoids: true, sized: true, words: ['ducks', 'goes under'], perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 7, b.start);
  const to = planned(b, h, dirTo(a, b, h), 0.38 * size);
  b.cut(t);
  const q = felt(b, h, hit.dir);
  const away = Math.abs(q.r) > 0.3 ? -Math.sign(q.r) : 1;
  // Straight down with the knees, under the arm, and up on the other side.
  b.set(t, h - 1.5, { h: b.build.hip * (1 - 0.58 * Math.min(1, size)), lean: 0.7 * size, sway: 0.1 * away * size, hip: -0.2, neckF: 0.12 * size, headPitch: -0.35 * size, alive: 0 }, 'out');
  b.set(h + 1, h + 6, { sway: -0.2 * away * size });
  for (const k of HALVES) b.hand(k, t, h - 1, { right: k === 'front' ? -0.13 : 0.13, up: 0.42, forward: 0.3 }, { ease: 'out' });
  b.go(t, h - 1, to);
  plant(b, t, h + 1 - t, { at: to, yaw: b.value('yaw', t), wide: 1.35, height: 0.02 });
  b.face('shock', t, 0.5).face('smug', h + 5, 0);
  guard(b, h + 7, h + 15);
  plant(b, h + 9, 7, { at: to, yaw: b.value('yaw', t) });
  return { free: h + 9 };
} });
defineAnswer('lean', { avoids: true, sized: true, words: ['leans back', 'sways back', 'dodges'], perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 6, b.start);
  const to = planned(b, h, dirTo(a, b, h), 0.05 * size);
  b.cut(t);
  b.set(t, h - 0.5, { lean: -0.34 * size, neckF: -0.2 * size, headPitch: 0.25 * size, hip: -0.7, h: b.build.hip - 0.12 * size, shiftF: -0.05 * size, alive: 0 }, 'out');
  b.hand('front', t, h, { right: -0.2, up: 0.14, forward: 0.32 }).hand('back', t, h, { right: 0.3, up: 0.2, forward: 0.12 });
  b.go(t, h, to);
  plant(b, t, 7, { at: to, yaw: b.value('yaw', t), first: 'back', wide: 1.2, height: 0.02 });
  b.face('shock', t + 1, 0.8).face('smug', h + 6, 0);
  guard(b, h + 4, h + 14);
  return { free: h + 9 };
} });
defineAnswer('back', { avoids: true, sized: true, words: ['steps back', 'jumps back', 'backs off'], perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 8, b.start);
  const to = planned(b, h, dirTo(a, b, h), 0.28 * size);
  b.cut(t);
  shuffle(b, t, to, h - t, { ease: 'out', yaw: b.value('yaw', t), height: 0.05 });
  b.set(t, h, { lean: -0.1, alive: 0 });
  for (const k of HALVES) b.hand(k, t, h, { right: k === 'front' ? -0.2 : 0.22, up: 0.44, forward: 0.28 });
  guard(b, h + 2, h + 9);
  return { free: h + 4 };
} });
defineAnswer('sidestep', { avoids: true, sized: true, words: ['steps aside', 'sidesteps'], perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 8, b.start);
  const p = b.rootAt(h);
  b.cut(t);
  // Toward the open side of the viewer, a quarter round the one who attacks.
  const d = flat(hit.dir);
  const s = Math.sign(rightOfDir(d)[2]) || 1;
  const to: [number, number] = [p[0] + rightOfDir(d)[0] * 0.5 * size * s + d[0] * 0.05, p[2] + rightOfDir(d)[2] * 0.5 * size * s + d[2] * 0.05];
  const c = a.rootAt(h);
  shuffle(b, t, to, h - t, { yaw: Math.atan2(c[0] - to[0], c[2] - to[1]), ease: 'out' });
  b.set(t, h, { lean: 0.05, h: b.build.hip - 0.1, alive: 0 });
  guard(b, h, h + 8);
  return { free: h + 3 };
} });
defineAnswer('hop', { avoids: true, words: ['jumps over', 'jumps', 'hops'], perform: (b, _a, hit) => {
  const h = hit.frame;
  const t = Math.max(h - 11, b.start);
  b.cut(t);
  // Low first, then both knees up to the chest.
  const up = t + 4;
  const T = 13;
  b.set(t, up, { h: b.build.hip - 0.17, lean: 0.3, alive: 0 }, 'out');
  b.key('h', up, up + 0.01, (f) => { const u = clamp(f - up, 0, T); return lerp(b.build.hip - 0.17, b.build.hip - 0.12, u / T) + G2 * u * (T - u); }, 'linear');
  b.set(up, up + 5, { lean: 0.12 });
  const [L, R] = HALVES.map((k) => b.footAt(k, t));
  HALVES.forEach((k, i) => { b.foot(k, up, up + 5, b.legAt(k, 0.13, -0.27, 0.14, [0, -0.5, 0.8]), { ease: 'out' }); b.foot(k, up + 7, up + T, i ? R : L, { ease: 'in' }); b.hand(k, up - 1, up + 5, { right: i ? 0.42 : -0.42, up: 0.5, forward: 0.2 }, { ease: 'out' }); });
  b.face('shock', t, 0.5).face('smug', h + 8, 0);
  b.set(up + T, up + T + 2, { h: b.build.hip - 0.18, lean: 0.25 }, 'out');
  guard(b, up + T + 2, up + T + 10);
  return { free: up + T + 5 };
} });
const G2 = (9.8 / 900) * 0.62;
defineAnswer('catch', { avoids: true, holdsBoth: true, kind: 'block', words: ['catches', 'catches the fist'], meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.14)), perform: (b, a, hit) => {
  const h = hit.frame;
  const t = Math.max(h - 5, b.start);
  b.cut(t);
  const d = flat(hit.dir);
  const hand = handOf(a, h, hit.at);
  // The palm is simply there. Then nothing moves, except the one who hit.
  b.hand('back', t, h, add(hit.at, mul(d, 0.045)), { ease: 'in', elbow: [0.7, -0.6, 0.1] }).hand('front', t, h, { right: -0.2, up: 0.02, forward: 0.08 });
  b.set(t, h, { lean: 0.02, hip: -0.1, twist: 0.2, h: b.build.hip - 0.04, alive: 0 });
  a.cut(h);
  const hold = 20;
  // Bent slowly down.
  const down = add(hit.at, add([0, -0.2, 0], mul(d, -0.03)));
  a.hand(hand, h, h + 1, hit.at).hand(hand, h + 7, h + hold - 2, down, { ease: 'inOut' });
  b.hand('back', h, h + 1, add(hit.at, mul(d, 0.045))).hand('back', h + 7, h + hold - 2, add(down, mul(d, 0.045)), { ease: 'inOut' });
  a.set(h + 1, h + hold, { lean: 0.4, sway: 0.25, h: a.build.hip - 0.2, neckF: -0.1, hip: -0.1, twist: 0.3, shiftF: 0 });
  for (let i = 0; i < 4; i++) a.pulse('sway', h + 3 + i * 4, i % 2 ? 0.07 : -0.07, 2, 0, 2);
  a.face('shock', h + 3, 1).face('worried', h + 10, 0);
  b.face('bored', t, 0.4);
  a.hand(hand, h + hold, h + hold + 6, { right: hand === 'front' ? -0.2 : 0.2, up: 0.3, forward: 0.2 }, { ease: 'out' });
  guard(a, h + hold + 3, h + hold + 14);
  plant(a, h + hold + 3, 11);
  guard(b, h + hold, h + hold + 9);
  return { free: h + hold, end: h + hold + 13 };
} });
defineAnswer('roll', { avoids: true, words: ['rolls away', 'rolls under', 'rolls'], perform: (b, _a, hit) => {
  // Backwards over the shoulder, and on the feet again.
  const h = hit.frame;
  const t = Math.max(h - 8, b.start);
  b.cut(t);
  const d = flat(hit.dir);
  const P = b.rootAt(t);
  const yaw = b.value('yaw', t);
  const F = 20;
  const u0 = t + 5;
  b.set(t, u0, { h: 0.3, lean: 0.55, hip: 0, twist: 0, alive: 0, look: 0 }, 'inOut');
  b.go(t, u0 + F, ahead(P, d, 1.15), 'inOut');
  b.key('flip', u0 - 1, u0 + F - 3, -Math.PI * 2, 'linear').key('flip', u0 + F - 2.9, u0 + F - 2.89, 0, 'linear');
  b.key('h', u0, u0 + 5, 0.2).key('h', u0 + F * 0.55, u0 + F - 2, 0.36).set(u0, u0 + 4, { lean: 0.85, neckF: 0.5 });
  for (const k of HALVES) {
    b.foot(k, t + 3, u0 + 4, b.legAt(k, 0.09, -0.14, 0.3, [0, -0.4, 1]), { knee: [0.2, 1, 0.6] });
    b.hand(k, t, u0 + 3, { right: k === 'front' ? -0.16 : 0.16, up: 0.24, forward: 0.32 });
    const q = ahead(P, d, 1.15 + (k === 'front' ? -0.16 : 0.18));
    const s = (b.side(k) === 'R' ? 1 : -1) * 0.12;
    b.foot(k, u0 + F - 7, u0 + F - 1, b.stand(q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s, yaw), { ease: 'inOut' });
  }
  b.set(u0 + F - 5, u0 + F, { lean: 0.4, neckF: 0, look: 1 });
  guard(b, u0 + F, u0 + F + 9);
  plant(b, u0 + F + 1, 8, { at: ahead(P, d, 1.15), yaw });
  return { free: u0 + F + 8 };
} });
export { getUp, norm, turnAbout, yawOf, limp };
