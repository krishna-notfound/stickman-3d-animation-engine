/**
 * The street: nobody taught him anything, and he knows everything that hurts. Blows from behind the ear that take him along when they miss,
 * sand, the forehead, a boot behind. Serious or very funny, as the script wants it.
 */
import { defineExpression } from '../../actor.ts';
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { ahead, lies } from '../falls.ts';
import { answerOf, defineAct, defineAnswer, defineMove, defineStyle } from '../moves.ts';
import type { Along, Fighter, Half } from '../rig.ts';
import { defineArt } from '../skill/arts.ts';
import { flat, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { facing, plant, shuffle, spot } from '../steps.ts';
import { bellySpot, dirTo, headSpot, kick, legSpot, lunge, punch, rightOfDir } from '../strikes.ts';
import { again, arriving, at2, givesFloor, HALVES, near, overlap, overrun, side, smooth, wayOf } from './street-kit.ts';
import './boxer.ts';
import './street-stances.ts';

const STYLE = ['brawl'];
/** Eyes and mouth shut tight, he hits where he believes somebody is. */
const BLIND = defineExpression('swings blindly', { eyes: 'closed', mouth: 'grit', brow: 0.5, tilt: -0.7 });

const haymaker = arriving(punch({ hand: 'back', strike: 4.6, hold: 3, wind: { hip: -1.25, twist: -0.85, lean: -0.24, h: -0.06, shiftF: -0.13, sway: 0.2 }, land: { hip: 0.55, twist: 0.95, lean: 0.33, h: -0.13, shiftF: 0.14, sway: -0.14 }, load: [0.46, 0.62, -0.26], elbow: [1, 0.15, -0.6], by: [0.34, 0.08, -0.16], drive: 1.4, through: [-0.3, -0.1, 0.06], lunge: { wide: 1.25 } }));
defineMove('wild swing', {
  styles: STYLE, words: ['wild haymaker', 'swings wildly', 'blow from behind the ear', 'swings with everything'], kind: 'punch', distance: 0.85, frames: { wind: 18, recover: 16 }, zone: 'head', direction: [-0.85, -0.05, 0.5], power: 0.8, often: 2, stretch: [0.7, 1.5], answers: { hit: ['spin', 'stagger', 'down', 'fly'], avoid: ['duck', 'weave', 'back', 'lean', 'block and hit', 'catch'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.75 * a.m, 0.1),
  // Nothing there: he goes round with it, and shows his back.
  perform: (a, b, t, c) => { const done = haymaker(a, b, t, c); return c.missed ? { at: c.at, end: overrun(a, b, c.hit + 2, wayOf(a, b, c.hit)) + 2 } : done; },
});
/** Both arms go round like the sails of a mill, the eyes are shut, and he walks. */
defineMove('windmill', {
  styles: STYLE, words: ['windmills', 'flails', 'arms like a windmill', 'swings both arms'], kind: 'punch', distance: 0.86, frames: { wind: 34, recover: 14 }, zone: 'head', direction: [0, -0.7, 0.7], power: 0.5, often: 0.6, asWritten: true, answers: { hit: ['flinch', 'stagger', 'down'], avoid: ['holds him off', 'back', 'sidestep', 'block', 'lean'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, -0.2),
  perform: arriving((a, b, t, c) => {
    const P = 11; const L = a.build.arm * 1.86; const yaw = near(a.value('yaw', t), yawOf(c.dir)); const m = a.m; const hip = a.build.hip;
    const stops = c.answer === 'holds him off'; const until = c.hit + (stops ? 46 : 5);
    // Small steps toward him while the arms turn; the last turn comes down on his head.
    const r = b.rootAt(c.hit); const shoulder = a.actor.groundAt(r[0], r[2]) + hip - 0.09 + a.build.shoulder * 0.94; const gap = stops ? c.gap * (0.5 + 0.5 * (a.build.arm / 0.265)) + 0.16 : clamp(Math.hypot(c.at[0] - r[0], c.at[2] - r[2]) + Math.sqrt(Math.max(0.02, (a.build.arm * 1.98) ** 2 - (c.at[1] - shoulder) ** 2)) + 0.05, 0.58, 1.1); const to = ahead(r, c.dir, -gap); const p = a.rootAt(t);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + 6, yaw).go(t, c.hit, to, 'inOut'); a.face(BLIND, t + 3, 1);
    const at = (f: number): [number, number] => { const u = smooth((f - t) / (c.hit - t)); return [lerp(p[0], to[0], u), lerp(p[2], to[1], u)]; };
    for (let f = t + 2, i = 0; f < until - 3; f += 5.5, i++) { const h: Half = i % 2 ? 'front' : 'back'; const o = at(f + 7); const k = f > c.hit - 9 ? (i % 4 < 2 ? 0.03 : -0.03) : 0; const s = spot(a, h, [o[0] + c.dir[0] * k, o[1] + c.dir[2] * k], yaw, 0.8); a.step(h, f, f + 5, s.at, yaw - 0.2 * m, { height: 0.06 }); a.pulse('h', f + 4, -0.025, 2, 0, 3); }
    a.set(t, t + 8, { lean: stops ? 0.3 : 0.2, neckF: stops ? 0.35 : 0, headPitch: 0.35, hip: 0, twist: 0, h: hip - 0.09, sway: 0, look: 0.4 });
    a.key('twist', t + 4, t + 8, (f) => 0.35 * Math.sin(((f - c.hit) / P) * Math.PI * 2 + 0.6)).key('sway', t + 4, t + 8, (f) => 0.07 * Math.sin(((f - c.hit) / P) * Math.PI * 2));
    // The striking hand is level in front when the frame of the hit comes: it falls from above. The other one is half a turn behind.
    HALVES.forEach((h, i) => a.hand(h, t, t + 7, (f) => { const q = a.bones(f); const w = ((f - c.hit) / P) * Math.PI * 2 + (i ? 0 : Math.PI) - 0.35; const s = a.side(h, f) === 'R' ? 1 : -1; const d = add(mul(q.body.f, Math.cos(w)), [0, -Math.sin(w), 0]); return add(a.shoulder(f, h), add(mul(d, L), mul(q.body.r, s * 0.06))); }, { ease: 'inOut', elbow: [0.8, 0, -0.4] }));
    if (!c.missed) a.hand('back', c.hit - 2.5, c.hit, c.at, { ease: 'linear', elbow: [0.6, -0.2, -0.4] }).hand('back', c.hit, c.hit + 3, add(c.at, [0, -0.1, 0]), { ease: 'out' });
    if (stops) { a.face('worried', until - 6, 0.5); a.set(until - 8, until, { lean: 0.42, h: hip - 0.12 }); for (const h of HALVES) a.hand(h, until - 4, until + 4, { right: side(h) * 0.12, up: 0.02, forward: 0.3 }); for (const k of [0, 14]) a.pulse('squash', until + 2 + k, 0.05, 6, 0, 7, 'inOut').pulse('headPitch', until + 2 + k, -0.2, 6, 0, 7, 'inOut'); }
    const e = until + (stops ? 30 : 2); guard(a, e, e + 11); plant(a, e, 10, { at: at2(a.rootAt(until)), yaw });
    return { at: c.at, end: e + 9 };
  }),
});
/** The oldest joke: one hand on his forehead, and the arms are too short. */
defineAnswer('holds him off', { avoids: true, holdsBoth: true, needs: 0.3, time: 9, words: ['hand on his forehead', 'keeps him at arm length', 'holds his head'], against: (m) => m.name === 'windmill', perform: (b, a, hit) => {
  const h = hit.frame; const t = Math.max(h - 10, b.start); const p = b.rootAt(h); const to = dirTo(b, a, h); const long = 46;
  b.cut(t); b.go(t, h - 2, at2(p)); plant(b, t, 9, { at: at2(p), yaw: near(b.value('yaw', t), yawOf(to)), wide: 1.1 });
  b.set(t, h - 3, { lean: -0.16, hip: -0.75, twist: -0.3, h: b.build.hip - 0.05, sway: 0, alive: 0, look: 1, headPitch: 0 }, 'inOut');
  const brow = (f: number): Vec3 => add(a.headAt(f), add(mul(to, -(a.build.head + 0.02)), [0, 0.07, 0]));
  b.hand('front', t, h - 3, brow, { ease: 'inOut', elbow: [0.3, -0.6, 0] }).hand('back', t + 2, h, { right: 0.2, up: 0.02, forward: -0.03 }, { elbow: [1, 0, -0.6] });
  // Looks at the viewer, looks back, looks at his nails.
  b.face('bored', h - 4, 0.4); b.pulse('headYaw', h + 8, 1.0 * (b.view[0] * -to[2] + b.view[2] * to[0] >= 0 ? -1 : 1) * b.m * -1, 6, 10, 6, 'inOut');
  b.hand('back', h + 24, h + 31, { right: 0.18, up: 0.46, forward: 0.24 }, { elbow: [0.8, -0.8, 0] }).hand('back', h + 40, h + 46, { right: 0.2, up: 0.02, forward: -0.03 }, { elbow: [1, 0, -0.6] }); b.pulse('headPitch', h + 27, 0.25, 5, 6, 6, 'inOut');
  guard(b, h + long + 6, h + long + 16); b.face('smug', h + long, 0.2);
  return { free: h + long + 8 };
} });

/** What is thrown and has no body of its own: it belongs to the plan, and is given to the actor only when the fight is final. */
interface Puff { t: number; at: Vec3; size: number; color: string; life: number }
function puffsOf(a: Fighter): Puff[] {
  const had = a.gear.puffs as { list: Puff[] } | undefined; if (had) return had.list;
  const box = { list: [] as Puff[] }; a.gear.puffs = box;
  const along: Along = { cut: (t) => { box.list = box.list.filter((q) => q.t < t); }, mark: () => { const was = [...box.list]; return () => { box.list = [...was]; }; }, done: () => { for (const q of box.list) a.actor.smokes.push({ t: q.t, at: [q.at[0], q.at[1] - 0.85 * q.size, q.at[2]], color: q.color, size: q.size, seed: Math.round(q.t), life: q.life }); } };
  a.along.push(along);
  Object.defineProperty(box, 'push', { value: (q: Puff) => box.list.push(q) });
  return box.list;
}
const throwSand = (a: Fighter, from: Vec3, to: Vec3, t: number, hit: number) => { puffsOf(a); const box = a.gear.puffs as { list: Puff[] }; const F = hit - t; for (let i = 0; i <= 4; i++) { const u = i / 4; const p: Vec3 = [lerp(from[0], to[0], u), lerp(from[1], to[1], u) + 0.16 * Math.sin(Math.PI * u), lerp(from[2], to[2], u)]; box.list.push({ t: t + F * u, at: p, size: 0.07 + 0.13 * u * u, color: '#d6b277', life: 11 + 9 * u }); } };
defineMove('sand in the eyes', {
  styles: STYLE, words: ['sand', 'throws sand', 'throws dirt', 'dust in the eyes', 'handful of dirt'], kind: 'step', distance: 1.12, frames: { wind: 18, recover: 10 }, zone: 'head', direction: [0, 0.1, 1], power: 0.25, often: 0.4, asWritten: true, answers: { hit: ['blinded'], avoid: ['duck', 'covers his eyes', 'back'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.02, 0.01),
  perform: (a, b, t, c) => {
    const W = c.hit - t; const m = a.m; const hip = a.build.hip; const low = t + W * 0.42; const go = c.hit - 8; const out = c.hit - 4;
    lunge(a, b, t, c);
    // Down on one knee as if he had enough, the hand in the dirt; then up and across his face.
    a.key('alive', t, t + 3, 0).set(t, low - 1, { h: hip * 0.5, lean: 0.75, hip: -0.5, twist: -0.25, sway: 0.15, headPitch: -0.3 }, 'inOut').set(low + 1, go, { h: hip * 0.72, lean: 0.4, twist: -0.4 }).set(go, out + 1, { h: hip - 0.06, lean: 0.12, hip: -0.1, twist: 0.45, sway: -0.05, headPitch: 0 }, 'out');
    const p = a.bones(low); const side0 = add(a.rootAt(low), add(mul(p.body.r, 0.24 * m), mul(p.body.f, 0.16))); const ground: Vec3 = [side0[0], a.actor.groundAt(side0[0], side0[2]) + 0.036, side0[2]];
    a.hand('back', t, low - 1, ground, { ease: 'inOut', elbow: [0.8, 0.2, -0.6] }).hand('back', low - 1, low + 1, add(ground, mul(c.dir, 0.07)), { ease: 'linear', elbow: [0.8, 0.2, -0.6] });
    a.hand('back', low + 1, go, { right: 0.36, up: 0.18, forward: -0.1 }, { ease: 'inOut', elbow: [0.8, -0.4, -0.6] }).hand('back', go, out, { right: 0.06, up: 0.7, forward: 0.46 }, { ease: 'in', elbow: [0.7, -0.4, -0.3] }).hand('back', out, c.hit + 3, { right: -0.2, up: 0.8, forward: 0.36 }, { ease: 'out', elbow: [0.8, 0, 0] });
    a.hand('front', t, low, { right: -0.24, up: 0.5, forward: 0.32 });
    a.face('worried', t, 0.4).face('smug', c.hit, 0.6);
    throwSand(a, add(a.handAt(out, 'back'), mul(c.dir, 0.08)), c.missed ? add(c.at, mul(c.dir, 0.5)) : c.at, out, c.hit);
    guard(a, c.hit + 5, c.hit + 14);
    return { at: c.at, end: c.hit + 9 };
  },
});
/** Sees nothing for a good second: rubs the eyes, turns the wrong way, strikes once at nobody. */
defineAnswer('blinded', { words: ['cannot see', 'rubs his eyes', 'sand in his eyes'], perform: (b, a, hit) => {
  const t = hit.frame; const yaw = b.value('yaw', t); const p = b.rootAt(t); const d = flat(hit.dir); const v = b.view[0] * -Math.cos(yaw) + b.view[2] * Math.sin(yaw) >= 0 ? 1 : -1;
  b.cut(t); b.face(OUCH, t, 1.3); b.key('alive', t, t + 2, 0).key('look', t, t + 3, 0);
  b.set(t, t + 4, { lean: -0.24, neckF: -0.2, headPitch: 0.1, hip: -0.2, twist: 0, h: b.build.hip - 0.06, sway: 0 }, 'out').set(t + 6, t + 13, { lean: 0.32, neckF: 0.12, headPitch: 0.3 });
  const eyes = (h: Half) => (f: number): Vec3 => { const c = b.bones(f); const s = b.side(h, f) === 'R' ? 1 : -1; const rub = 0.02 * Math.sin((f - t) * 1.1 + s); return add(c.headBase, add(mul(c.body.f, b.build.head * 0.98), add(mul(c.body.r, s * (0.075 + rub)), mul(c.trunk.u, 0.03)))); };
  for (const h of HALVES) b.hand(h, t + 1, t + 6, eyes(h), { ease: 'out', elbow: [0.9, -0.5, 0.2] });
  // Two steps to nowhere, turning away.
  const e1 = ahead(p, d, 0.2); const e2 = ahead([e1[0], 0, e1[1]], rightOfDir(d), 0.16 * v); const turn = 0.7 * v * b.m * -1;
  shuffle(b, t + 2, e1, 9, { yaw }); shuffle(b, t + 14, e2, 10, { yaw: yaw + turn });
  // One wild blow at nobody.
  b.hand('back', t + 23, t + 28, { right: 0.4, up: 0.5, forward: -0.1 }, { elbow: [1, 0, -0.5] }).hand('back', t + 28, t + 32, { right: -0.1, up: 0.5, forward: 0.5 }, { ease: 'in' }).set(t + 23, t + 28, { twist: -0.5 }).set(t + 28, t + 33, { twist: 0.6, lean: 0.4 }, 'in').hand('back', t + 34, t + 39, eyes('back'));
  b.lost = t + 42; b.face('ouch', t + 24, 0.4).face('worried', t + 40, 0).face('angry', t + 54, 0);
  b.key('yaw', t + 42, t + 52, near(yaw + turn, facing(b, t + 42))).key('look', t + 42, t + 48, 1); guard(b, t + 42, t + 53); plant(b, t + 42, 10, { at: e2, yaw: near(yaw + turn, facing(b, t + 42)) });
  return { free: t + 46, open: t + 12 };
} });
defineAnswer('covers his eyes', { avoids: true, time: 5, words: ['shields his eyes', 'arm before the eyes', 'turns his face away'], against: (m) => m.name === 'sand in the eyes', perform: (b, _a, hit) => {
  const h = hit.frame; const t = Math.max(h - 6, b.start); const p = b.rootAt(h);
  b.cut(t); b.go(t, h, at2(p)); plant(b, t, 6, { at: at2(p), yaw: b.value('yaw', t) });
  b.set(t, h - 1, { lean: -0.12, hip: -0.9, twist: -0.3, headYaw: 0.6, headPitch: 0.25, h: b.build.hip - 0.09, alive: 0 }, 'out');
  b.hand('front', t, h - 1, (f) => { const c = b.bones(f); return add(c.headBase, add(mul(c.body.f, b.build.head + 0.03), add(mul(c.body.r, 0.1 * b.mAt(f)), [0, 0.06, 0]))); }, { ease: 'out', elbow: [1, 0.2, 0.2] });
  b.face('effort', t, 0.4).face('angry', h + 9, 0); guard(b, h + 6, h + 14);
  return { free: h + 7 };
} });

/** A boot where the back ends. From behind it is a joke, from the front a kick to the belly. */
defineMove('boot behind', {
  styles: STYLE, words: ['kick in the behind', 'kicks him in the pants', 'boots him from behind', 'kick in the seat'], kind: 'kick', distance: 0.88, frames: { wind: 13, recover: 11 }, zone: 'body', direction: [0, 0.35, 0.95], power: 0.5, often: 0.3, answers: { hit: ['sent running', 'sent running', 'fold'], avoid: ['back', 'sidestep'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); const c = b.bones(h); return dot(c.body.f, d) > 0.2 ? add(c.hips, add(mul(d, -b.build.waist * 0.82), [0, -0.03, 0])) : bellySpot(b, h, d, 0.2, 0.03); },
  perform: kick({ foot: 'back', strike: 3.4, hold: 4, wind: { hip: -0.2, lean: 0.1, h: -0.05 }, land: { hip: 0.3, lean: -0.34, h: 0.0, shiftF: 0.12, twist: -0.3 }, chamber: [0.03, -0.26, -0.02], knee: [0.1, 0.6, 1], kneeLand: [0.05, 0.8, 0.6], toes: [0.75, 0.65, 0], through: [0, 0.06, 0.12], arms: { front: [-0.4, 0.42, 0.1], back: [0.42, 0.3, -0.12] }, down: 0.14 }),
});
/** Up on the toes, both hands where it hurts, and away he runs with stiff legs. */
defineAnswer('sent running', { words: ['holds his behind', 'jumps forward', 'runs with his hands on his behind'], perform: (b, a, hit, move) => {
  const t = hit.frame; const d = flat(hit.dir); const yaw = near(b.value('yaw', t), yawOf(d)); const p = b.rootAt(t); const hip = b.build.hip;
  // From the front it was the belly, and nobody runs away from that with his hands behind him.
  if (dot(b.bones(t).body.f, d) < 0) return answerOf('fold').perform(b, a, hit, move);
  b.cut(t); b.face('shock', t, 1.8).face(OUCH, t + 8, 0.6);
  b.key('alive', t, t + 1, 0).key('look', t, t + 2, 0).key('yaw', t, t + 5, yaw);
  // Lifted off the ground, the belly in front, then five quick little steps.
  const N = 5; const S = 4; const D = 0.95 + 0.3 * hit.power; const w = (f: number) => { const u = clamp((f - t) / (N * S + 5), 0, 1); return u * (2 - u); };
  b.go(t, t + 0.01, (f) => ahead(p, d, D * w(f)), 'linear');
  b.set(t, t + 3, { lean: -0.38, shiftF: 0.14, hip: 0, twist: 0, sway: 0, h: hip + 0.05, neckF: -0.2, headPitch: -0.35 }, 'out').set(t + 6, t + 14, { lean: -0.16, h: hip - 0.01, headPitch: -0.1, neckF: 0 });
  for (const h of HALVES) b.hand(h, t + 1, t + 7, (f) => { const c = b.bones(f); return add(c.hips, add(mul(c.body.f, -b.build.waist * 0.95), add(mul(c.body.r, (b.side(h, f) === 'R' ? 1 : -1) * 0.075), [0, 0.0, 0]))); }, { ease: 'out', elbow: [1, 0.2, -0.8] });
  for (let i = 0; i < N; i++) { const h: Half = i % 2 ? 'front' : 'back'; const f0 = t + 2 + i * S; const q = ahead(p, d, D * w(f0 + S + 2) + 0.04); const s = (b.side(h) === 'R' ? 1 : -1) * 0.09; b.step(h, f0, f0 + S, [q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s], yaw, { height: 0.12, heel: 0.7 }); b.pulse('h', f0 + S - 1, 0.03, 2, 0, 3).pulse('sway', f0, i % 2 ? -0.09 : 0.09, 2, 0, 3); }
  const e = t + 2 + N * S + 4; b.lost = e;
  // Then he turns round, one hand still there.
  const home = near(yaw, yawOf(dirTo(b, a, t)) + 0); b.key('yaw', e, e + 11, home).key('look', e + 2, e + 8, 1); b.face('angry', e + 6, 0.8);
  guard(b, e + 4, e + 15); plant(b, e, 11, { at: ahead(p, d, D), yaw: home });
  return { free: e + 13, open: t + 14 };
} });
/** The top of the head: from the front for somebody who stands, from above for somebody who is bent. */
const onHead = (a: Fighter, b: Fighter, h: number): Vec3 => headSpot(b, h, dirTo(a, b, h), 0, b.bones(h).lean > 0.38 ? -1.05 : -0.5, 0.03);
/** Both fists together, from over the head, on whoever is bent in front of him. */
defineMove('double hammer', {
  styles: STYLE, words: ['both fists down', 'hammers him down', 'axe handle', 'clubs him with both hands'], kind: 'punch', distance: 0.76, frames: { wind: 13, recover: 14 }, zone: 'head', direction: [0, -1, 0.25], power: 0.75, part: 'end', often: 0.4, needs: 0.08, answers: { hit: ['stagger', 'face down', 'face down'], avoid: ['sidestep', 'back', 'block'] },
  contact: (a, b, h) => onHead(a, b, h),
  perform: arriving((a, b, t, c) => {
    const hip = a.build.hip; const go = c.hit - 4; const undo = a.mark();
    // Whoever is bent over his belly does not come up again before it: he has no breath for that.
    if (b.bones(t).lean > 0.35 && !b.down && !c.missed) { b.cut(t + 0.5); b.key('alive', t + 1, t + 2, 0).set(t + 1, t + 6, { lean: 0.62, h: b.build.hip - 0.13, neckF: 0.2, headPitch: 0.2 }); c = { ...c, at: again(a, b, c, (q) => onHead(a, b, q)) }; }
    // On the toes for somebody who stands, deep behind it for somebody who is bent.
    const high = c.at[1] - a.actor.groundAt(c.at[0], c.at[2]) > hip + a.build.shoulder + 0.1;
    for (let i = 0, gap = c.gap; i < 10; i++) {
      undo(); lunge(a, b, t, { ...c, gap }, { wide: 1.15 });
      a.key('alive', t, t + 3, 0).set(t, go - 1, { hip: 0, twist: 0, lean: -0.24, h: hip + 0.01, neckF: -0.1, shiftF: -0.04 }, 'out').set(go - 1, c.hit, high ? { lean: 0.2, h: hip + 0.02, neckF: -0.25, shiftF: 0.08 } : { lean: 0.62, h: hip - 0.13, neckF: -0.25, shiftF: 0.1 }, 'in');
      const miss = Math.hypot(...sub(c.at, a.shoulder(c.hit, 'back'))) - a.build.arm * 2; const over = overlap(a, b, c.hit) + 0.01; if (miss < 0.01 && over < 0.005 && (miss > -0.16 || i > 4)) break; gap = clamp(over > 0.005 ? gap + over : gap - (miss > 0 ? miss : miss + 0.1) * 0.9, 0.42, 1.1);
    }
    HALVES.forEach((h, i) => { const k = side(h) * a.m * 0.028; const R = rightOfDir(c.dir); a.hand(h, t, go, (f) => { const q = a.bones(f); return add(q.headBase, add(mul(q.trunk.u, a.build.head * 1.08), add(mul(q.trunk.f, -0.06), mul(q.trunk.r, k)))); }, { ease: 'out', elbow: [1, 0.3, 0.1] }).hand(h, go, c.hit, add(c.at, add(mul(R, k), [0, i * 0.02, 0])), { ease: 'in', elbow: [0.9, 0, 0] }).hand(h, c.hit, c.hit + 3, add(c.at, add(mul(R, k), add(mul(c.dir, 0.03), [0, -0.12, 0]))), { ease: 'out', elbow: [0.9, 0, 0] }); });
    guard(a, c.hit + 4, c.hit + 15);
    return { at: c.at, end: c.hit + 13 };
  }),
});
/** Struck from above: down like a sack, flat on the face, the arms too late. */
defineAnswer('face down', { down: true, words: ['falls on his face', 'flattened', 'flat on his face'], perform: (b, a, hit) => {
  const t = hit.frame; b.cut(t); b.face(OUCH, t, 1.6);
  b.pulse('headPitch', t, 0.5, 2, 2, 6).pulse('squash', t, -0.08, 1.5, 0, 5);
  // The legs shoot away backward and the chest falls where he stood: so he does not fall into the one who struck.
  const F = 10; const land = t + F; const p = b.rootAt(t); const d = dirTo(a, b, t); const near0 = Math.hypot(a.rootAt(t)[0] - p[0], a.rootAt(t)[2] - p[2]); const back = ahead(p, d, clamp(0.36 + b.build.torso + b.build.head * 1.84 - near0, 0.5, 1.1)); const low = lies(b);
  b.set(t, t + 3, { lean: Math.max(0.5, b.bones(t).lean), hip: 0, twist: 0, sway: 0, alive: 0, look: 0, shiftF: 0 }, 'out').go(t, land, back, 'out').key('h', t, land, low, 'in').key('flip', t, land, Math.PI / 2, 'in').set(land - 5, land, { lean: 0, neckF: 0 });
  HALVES.forEach((h, i) => { b.foot(h, t + 1 + i, land + i, b.legAt(h, 0.13, -0.66, 0.03, [0.35, -1, 0.35]), { ease: 'inOut', knee: [0.5, 0, -0.2] }); b.hand(h, t, t + 5, { right: side(h) * 0.26, up: 0.5, forward: 0.32 }, { ease: 'out' }).hand(h, land - 3, land + 2 + i, { right: side(h) * 0.36, up: i ? 0.2 : 0.62, forward: 0.09 }, { ease: 'in', elbow: [0.6, 0, 0.4] }); });
  b.pulse('squash', land - 0.5, -0.13, 1.5, 1, 6).pulse('h', land + 1, 0.05, 3, 0, 4); b.face('dizzy', land + 6, 0); b.down = true;
  const end = givesFloor(a, b, t - 3, 1.5);
  return { free: land + 12, ...(end ? { end } : {}), hits: [{ frame: land, at: add(b.rootAt(land), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.6, kind: 'fall', by: hit.by, on: b.name }] };
} });
defineMove('shin kick', {
  styles: STYLE, words: ['kicks the shin', 'kick against the shin', 'toe to the shin'], kind: 'kick', distance: 0.82, frames: { wind: 9, recover: 9 }, zone: 'legs', direction: [0, 0, 1], power: 0.3, often: 0.7, part: 'open', answers: { hit: ['hops in pain'], avoid: ['hop', 'back', 'shin check'] },
  contact: (_a, b, h) => add(legSpot(b, h, 'front', 0.3), mul(dirTo(_a, b, h), -0.03)),
  perform: kick({ foot: 'back', strike: 3, hold: 1, wind: { lean: 0.06, h: -0.03, hip: -0.1 }, land: { lean: -0.06, h: -0.02, hip: 0.25, shiftF: 0.06, twist: -0.2 }, chamber: [0.04, -0.52, -0.2], knee: [0.1, 0.2, 1], toes: [0.95, 0.2, 0], through: [0, 0.03, 0.03], down: 0.05 }),
});
/** The shin in both hands, on one leg: three hops, each one smaller than the shout. */
defineAnswer('hops in pain', { words: ['holds his shin', 'hops on one leg', 'dances on one leg'], perform: (b, a, hit) => {
  const t = hit.frame; const yaw = b.value('yaw', t); const p = b.rootAt(t); const away = dirTo(a, b, t); const hip = b.build.hip;
  b.cut(t); b.face(OUCH, t, 1.5); b.key('alive', t, t + 1, 0).key('look', t, t + 4, 0.2);
  b.foot('front', t, t + 5, b.legAt('front', 0.03, -0.24, 0.24, [0, -0.35, 1]), { ease: 'out', knee: [0.5, 0.9, 0.9] });
  b.set(t, t + 5, { lean: 0.34, h: hip - 0.07, hip: 0, twist: 0, sway: -0.12, neckF: 0.1 }, 'out').go(t, t + 5, ahead(p, away, 0.05));
  // Both hands round the shin, wherever it goes.
  for (const [h, up] of [['front', 0.07], ['back', -0.03]] as const) b.hand(h, t + 1, t + 6, (f) => { const c = b.bones(f); const ft = b.footAt('front', f); const ankle = sub(ft.p, mul(ft.d, b.build.foot)); return add(ankle, add(mul(norm(sub(add(c.hips, mul(c.body.f, 0.34)), ankle)), 0.07 + up), mul(c.body.f, 0.02))); }, { ease: 'out', elbow: [0.9, -0.2, 0] });
  const N = 3; const S = 9;
  for (let i = 0; i < N; i++) { const f0 = t + 6 + i * S; const c = ahead(p, away, 0.05 + 0.11 * (i + 1)); const s = spot(b, 'back', c, yaw, 0.35); b.step('back', f0, f0 + 6, s.at, s.yaw, { height: 0.09 }).go(f0, f0 + 6, c).pulse('h', f0, 0.09, 3, 0, 3.5, 'inOut').pulse('h', f0 + 6, -0.05, 1.5, 0, 3); b.pulse('sway', f0, i % 2 ? -0.14 : 0.14, 3, 0, 5, 'inOut').pulse('headPitch', f0, -0.3, 3, 0, 5, 'inOut'); }
  const e = t + 6 + N * S; b.face('angry', e + 4, 0.5); const c = ahead(p, away, 0.05 + 0.11 * N); const s = spot(b, 'front', c, yaw); b.step('front', e, e + 6, s.at, s.yaw, { height: 0.02 }); const s2 = spot(b, 'back', c, yaw); b.step('back', e + 6, e + 11, s2.at, s2.yaw, { heel: s2.heel });
  guard(b, e, e + 11);
  return { free: e + 9, open: t + 12 };
} });

defineAct('rolls up his sleeves', { words: ['rolls up sleeves', 'pushes up the sleeves', 'sleeves up'], perform: (f, _o, t) => {
  f.face('angry', t, 0.4); f.set(t, t + 7, { lean: -0.08, hip: -0.1, twist: 0, h: f.build.hip - 0.015, sway: 0 });
  // Worked out from the body, not from the other hand: two hands that look for each other never find an end.
  const arm = (h: Half, q: number, k: number): Vec3 => { const c = f.bones(q); const out = add(add(c.hips, mul(c.trunk.u, 0.36)), add(mul(c.trunk.f, 0.4), mul(c.trunk.r, side(h) * f.mAt(q) * 0.17))); return add(out, mul(sub(f.shoulder(q, h), out), k)); };
  const roll = (h: Half, t0: number) => { const o: Half = h === 'front' ? 'back' : 'front'; f.hand(h, t0, t0 + 6, (q) => arm(h, q, 0), { elbow: [0.6, -1, -0.2] }).hand(o, t0, t0 + 6, (q) => arm(h, q, 0.22), { elbow: [0.9, -0.3, 0] }).hand(o, t0 + 7, t0 + 12, (q) => arm(h, q, 0.62), { ease: 'out', elbow: [0.9, -0.2, 0] }); f.pulse('headPitch', t0 + 2, 0.2, 4, 5, 4, 'inOut'); };
  roll('front', t); roll('back', t + 14); f.pulse('neckR', t + 27, 0.3, 4, 2, 5, 'inOut'); guard(f, t + 28, t + 38);
  return t + 36;
} });
defineStyle('brawl', { stance: 'brawler' });
defineArt('street', {
  words: ['street brawl', 'brawl', 'brawling', 'street fight', 'desi', 'gali', 'dirty'],
  about: 'Whatever helps: blows from behind the ear, the head, the knee, sand; a miss takes him round himself',
  stance: 'brawler',
  moves: { 'wild swing': 2.4, push: 1.6, headbutt: 1, slap: 0.8, 'overhand right': 0.8, 'body blow': 1, 'shin kick': 0.8, 'front kick': 0.8, tackle: 0.6, stomp: 0.4, 'double hammer': 0.5, 'sand in the eyes': 0.35, windmill: 0.2 },
  answers: { block: 2, back: 2, duck: 1.2, lean: 0.8, sidestep: 0.6, 'covers his eyes': 1.5, 'holds him off': 2 },
  combos: [['push', 'wild swing'], ['push', 'push', 'wild swing'], ['shin kick', 'wild swing'], ['body blow', 'double hammer'], ['headbutt', 'push'], ['stomp', 'headbutt']],
  finishes: ['wild swing', 'double hammer', 'headbutt', 'tackle'],
  distance: 1.45, rest: [12, 26], circles: 0.35,
  acts: { opens: ['rolls up his sleeves', 'cracks knuckles', 'taunts'], between: ['circles', 'backs off', 'breathes'], teases: ['taunts'], wins: ['dusts hands', 'breathes'] },
  weak: { body: 1.15, legs: 1.1 },
});
