/**
 * Wrestling: low, close, body against body. He goes under the other one, takes the legs, the back, the ground. Both bodies are written here,
 * so that nobody goes through anybody, and whoever is thrown lands where the other one put him.
 */
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { ahead, G, getUp, lies } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, findAct, type Hit, type MoveCall } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { defineArt } from '../skill/arts.ts';
import { flat, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, legSpot, lunge, rightOfDir } from '../strikes.ts';
import { at2, HALVES, headsRoom, near, side, smooth } from './street-kit.ts';
import { holdsLeg } from './thai.ts';
import './street-stances.ts';

const STYLE = ['wrestling'];
const still = (b: Fighter, t: number) => b.set(t, t + 4, { hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0, look: 0, headPitch: 0, headYaw: 0, headRoll: 0, neckR: 0 });
const slam = (b: Fighter, a: Fighter, f: number, dir: Vec3, power: number): Hit => ({ frame: f, at: add(b.rootAt(f), [0, 0.03, 0]), dir: norm(add(mul(dir, 0.4), [0, -1, 0])), power, kind: 'slam', by: a.name, on: b.name });
/** Away from the viewer (1 to the right of the way, or -1): the head goes there, so that both faces can be seen. */
const far = (a: Fighter, R: Vec3) => (R[0] * a.view[0] + R[2] * a.view[2] > 0 ? -1 : 1);
/** Arms and legs of somebody who lies on the back: spread, and moving a little. */
function sprawled(b: Fighter, t: number, until: number): void {
  HALVES.forEach((h, i) => { b.hand(h, t, t + 5 + i, { right: side(h) * 0.42, up: 0.5, forward: 0.1 }, { ease: 'out' }).hand(h, t + 7 + i, Math.max(t + 12, until), { right: side(h) * 0.4, up: 0.36 + 0.2 * i, forward: -0.09 }, { ease: 'in' }); b.foot(h, t, t + 5 + i, b.legAt(h, 0.16, -0.5, 0.3, [0.2, 0.2, 1]), { ease: 'out', knee: [0.4, 0, 1] }).foot(h, t + 6 + i, t + 13 + i, b.legAt(h, 0.14 + 0.05 * i, -0.62, 0.02, [0.5, -0.3, 1]), { ease: 'in', knee: [0.5, 0, 1] }); });
}

/** Down under the hands, the shoulder into the belly, both legs held behind the knees: up he goes, and both go down, the wrestler on top. */
defineMove('double leg', {
  styles: STYLE, words: ['double leg takedown', 'shoots in', 'takes both legs', 'leg tackle', 'takedown'], kind: 'throw', holds: true, distance: 0.42, start: 1.4, frames: { wind: 16, recover: 44 }, zone: 'legs', direction: [0, 0.2, 1], power: 0.75, often: 2, needs: 0.1, answers: { hit: ['down'], avoid: ['sprawl', 'sidestep', 'back'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.12, 0),
  perform: (a, b, t, c) => {
    const H = c.hit; const W = H - t; const hip = a.build.hip; const R = rightOfDir(c.dir); const v = far(a, R); const yaw = near(a.value('yaw', t), yawOf(c.dir)); const r = b.rootAt(H); const p = a.rootAt(t);
    const deep = 0.5 + a.build.torso * 0.62; const at: [number, number] = [r[0] - c.dir[0] * deep + R[0] * 0.24 * v, r[2] - c.dir[2] * deep + R[2] * 0.24 * v];
    // First only the level changes; then one long step with the knee over the ground.
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.4, yaw).go(t + W * 0.25, H, at, 'fall');
    a.set(t, t + W * 0.4, { lean: 0.8, h: hip * 0.66, hip: 0, twist: 0, sway: 0, neckF: -0.3, headPitch: -0.25 }, 'out').set(t + W * 0.45, H, { lean: 1.12, h: hip * 0.6, neckF: -0.35 }, 'in');
    const D = Math.hypot(at[0] - p[0], at[1] - p[2]); const foot = (h: Half, k: number): [number, number] => { const s = (a.side(h) === 'R' ? 1 : -1) * 0.09; return [p[0] + ((at[0] - p[0]) / Math.max(0.01, D)) * k - Math.cos(yaw) * s, p[2] + ((at[1] - p[2]) / Math.max(0.01, D)) * k + Math.sin(yaw) * s]; };
    a.step('front', t + W * 0.3, t + W * 0.72, foot('front', D + 0.12), yaw, { height: 0.05 }).step('back', t + W * 0.62, H + 1, foot('back', D - 0.24), yaw, { height: 0.04, heel: 0.9 });
    const thigh = (h: Half, f: number): Vec3 => { const q = b.bones(f); const s = a.side(h, f) === 'R' ? 1 : -1; return add(add(q.hips, mul(R, s * b.build.waist * 1.02)), add(mul(q.body.u, -0.24), mul(c.dir, 0.05))); };
    for (const h of HALVES) a.hand(h, t, t + W * 0.5, { right: side(h) * 0.24, up: 0.34, forward: 0.4 }, { elbow: [0.9, -0.2, 0] });
    if (c.missed) {
      // Nobody there: hands on the ground, and he has to begin again.
      for (const h of HALVES) a.hand(h, H - 4, H + 2, { right: side(h) * 0.2, up: 0.62, forward: 0.42 }, { ease: 'in' });
      a.set(H, H + 6, { lean: 1.2, h: hip * 0.55 }); guard(a, H + 9, H + 20); plant(a, H + 8, 12, { at: at2(a.rootAt(H)), yaw });
      return { end: H + 18 };
    }
    for (const h of HALVES) a.hand(h, H - 4, H, (f) => thigh(h, f), { ease: 'in', elbow: [1, -0.1, 0.1] });
    // --- he has him
    b.cut(H); b.face('shock', H, 1.4); still(b, H);
    const up = H + 11; const down = H + 23; const yb = near(b.value('yaw', H), yawOf(mul(c.dir, -1)));
    a.set(H + 1, up, { h: hip * 0.98, lean: 0.12, neckF: 0, headPitch: 0, sway: 0.3 * v * a.m, neckR: 0.2 * v * a.m }, 'inOut').go(H, up, ahead([at[0], 0, at[1]], c.dir, 0.12));
    plant(a, H + 2, 8, { at: ahead([at[0], 0, at[1]], c.dir, 0.12), yaw, wide: 1.15 });
    const top = hip * 0.98 + a.build.shoulder * 0.96; const y0 = b.bones(H).hips[1] - r[1];
    // Over the shoulder like a sack: his belly lies on it, head and arms hang behind.
    const on = ahead([at[0], 0, at[1]], c.dir, 0.24); const B0 = b.rootAt(H);
    b.go(H, H + 0.01, (f) => { const w = smooth((f - H) / (up - H)); return [lerp(B0[0], on[0], w), lerp(B0[2], on[1], w)]; }, 'linear').key('h', H, H + 0.01, (f) => lerp(y0, top + b.build.waist * 0.5, smooth((f - H) / (up - H))), 'linear').key('yaw', H, H + 5, yb);
    b.set(H + 1, up, { lean: 1.25, neckF: 0.3, flip: 0.12 });
    for (const h of HALVES) { b.hand(h, H, H + 8, (f) => { const q = b.bones(f); return add(b.shoulder(f, h), add(mul(q.trunk.u, 0.3), add([0, -0.24, 0], mul(q.body.r, side(h) * b.mAt(f) * 0.06)))); }); b.foot(h, H + 2, up, (f) => { const q = b.bones(f); const w = 0.1 * Math.sin(f * 0.8 + (h === 'front' ? 0 : 2.4)); return { p: add(q.hips, add(mul(c.dir, 0.2 + w), add([0, -0.5, 0], mul(q.body.r, side(h) * b.mAt(f) * 0.08)))), d: norm(add([0, -1, 0], mul(c.dir, 0.3))), g: 0 }; }, { knee: [0.2, 0, 1] }); }
    // Three steps with him, and down together.
    const land = ahead(B0, c.dir, 0.72); const y1 = lies(b);
    a.step('back', up - 1, up + 5, spot(a, 'back', ahead([at[0], 0, at[1]], c.dir, 0.66), yaw).at, yaw, { height: 0.06 }).step('front', up + 4, up + 9, spot(a, 'front', ahead([at[0], 0, at[1]], c.dir, 1.02), yaw).at, yaw, { height: 0.06 });
    const beside = ahead(add([at[0], 0, at[1]], mul(R, 0.06 * v)), c.dir, 0.98);
    a.go(up, down, beside, 'in').set(up, down - 4, { lean: 0.5, h: hip * 0.9 }).set(down - 5, down, { lean: 1.05, h: hip * 0.5, sway: 0.2 * v * a.m, neckR: 0 }, 'in');
    b.go(up, down, land, 'in').key('flip', up, down, -Math.PI / 2, 'fall').key('h', up, up + 0.01, (f) => { const u = clamp((f - up) / (down - up), 0, 1); return lerp(top + b.build.waist * 0.5, y1, u * u) + 0.1 * Math.sin(Math.PI * u); }, 'linear').set(up + 3, down, { lean: 0, neckF: 0 }, 'in');
    for (const h of HALVES) a.hand(h, down - 5, down, (f) => add(b.bodyAt(f, h === 'front' ? 0.75 : 0.5), add([0, b.build.depth * 0.9 + 0.03, 0], mul(R, (a.side(h, f) === 'R' ? 1 : -1) * 0.1))), { ease: 'inOut', elbow: [0.9, 0, -0.2] });
    for (const h of HALVES) b.foot(h, up + 2, down - 1, b.legAt(h, 0.14, -0.56, 0.2, [0.1, -0.2, 1]), { ease: 'inOut', knee: [0.3, 0, 1] }).hand(h, up + 2, down - 1, { right: side(h) * 0.4, up: 0.6, forward: 0.16 }, { ease: 'inOut' });
    b.pulse('squash', down - 0.5, -0.14, 1.5, 1, 7); b.face(OUCH, down, 1.5).face('dizzy', down + 14, 0); sprawled(b, down, down + 14); b.down = true;
    a.foot('back', down - 5, down + 1, { p: [beside[0] - c.dir[0] * 0.42 + R[0] * 0.1 * a.m, a.actor.groundAt(beside[0], beside[1]) + 0.03, beside[1] - c.dir[2] * 0.42 + R[2] * 0.1 * a.m], d: norm(add(mul(c.dir, 0.3), [0, -1, 0])), g: 0 }, { knee: [0.3, -0.4, 1] });
    a.key('look', down - 6, down, 0.6);
    // A look down at him, then up again and one step away.
    const e = ahead([beside[0], 0, beside[1]], c.dir, -0.72);
    a.set(down + 7, down + 14, { lean: 0.6, h: hip * 0.66 }); guard(a, down + 12, down + 24); a.go(down + 11, down + 22, e); plant(a, down + 10, 13, { at: e, yaw });
    b.layer(H - 2, down + 6, 0.28); headsRoom(a, b, H + 2, down + 10);
    return { at: c.at, end: down + 22, free: down + 20, hits: [slam(b, a, down, c.dir, 0.72)] };
  },
});

/** One leg is enough: the ankle comes up to his hip, and the other one has to dance. */
defineMove('single leg', {
  styles: STYLE, words: ['single leg takedown', 'picks the leg', 'grabs the ankle', 'takes one leg'], kind: 'throw', holds: true, distance: 0.72, frames: { wind: 14, recover: 50 }, zone: 'legs', direction: [0, 0.2, 1], power: 0.6, often: 1.4, needs: 0.2, answers: { hit: ['down'], avoid: ['sprawl', 'back', 'hop'] },
  contact: (_a, b, h) => legSpot(b, h, 'front', 0.16),
  perform: (a, b, t, c) => {
    const H = c.hit; const W = H - t; const hip = a.build.hip; const undo = a.mark(); const aside = far(a, rightOfDir(c.dir)) * a.m; const ankle = (): Vec3 => { const f = b.footAt('front', H); return add(sub(f.p, mul(f.d, b.build.foot)), [0, 0.05, 0]); };
    for (let i = 0, gap = c.gap; i < 7; i++) {
      undo(); lunge(a, b, t, { ...c, gap }, { wide: 1.2 });
      a.key('alive', t, t + 3, 0).set(t, t + W * 0.5, { lean: 0.8, h: hip * 0.68, hip: -0.1, twist: 0, sway: 0, neckF: -0.3 }, 'out').set(t + W * 0.5, H, { lean: 1.12, h: hip * 0.56, hip: 0, neckF: -0.35, sway: 0.36 * aside, neckR: 0.3 * aside }, 'inOut');
      const miss = Math.hypot(...sub(ankle(), a.shoulder(H, 'front'))) - a.reach * 0.96; if (c.missed || Math.abs(miss) < 0.015 || (miss < 0 && miss > -0.12)) break; gap = clamp(gap - miss, 0.34, 1.2);
    }
    for (const [h, y] of [['front', 0.045], ['back', -0.03]] as const) { a.hand(h, t, H - 5, { right: side(h) * 0.16, up: 0.3, forward: 0.42 }); if (c.missed) a.hand(h, H - 5, H + 1, { right: side(h) * 0.12, up: 0.42, forward: 0.46 }, { ease: 'in' }); else a.hand(h, H - 5, H, add(ankle(), [0, y - 0.05, 0]), { ease: 'in', elbow: [0.8, -0.2, 0] }); }
    if (c.missed) { a.set(H, H + 5, { lean: 1.15 }); guard(a, H + 6, H + 17); plant(a, H + 6, 11); return { end: H + 15 }; }
    a.set(H + 1, H + 9, { lean: 0.15, h: hip - 0.08, neckF: 0, hip: -0.1, sway: 0, neckR: 0 }, 'inOut'); plant(a, H + 1, 7, { wide: 1.15 });
    const r = holdsLeg(a, b, H, 'front', mul(c.dir, -1), { hops: 4 }); headsRoom(a, b, H - 7, H + 12);
    b.down = true;
    return { at: ankle(), end: r.free, free: r.end, hits: r.hits };
  },
});

interface Behind { frame: number; /** The way both look. */ dir: Vec3; a: [number, number]; b: [number, number]; yawA: number; yawB: number }
/** Under the arm and round him in a half circle, on the side of the viewer; then the chest on his back and both arms round him. `high` is where the arms close, 0 hips to 1 neck. */
function roundTheBack(a: Fighter, b: Fighter, t: number, c: MoveCall, high: number): Behind {
  const H = c.hit; const hip = a.build.hip; const R = rightOfDir(c.dir); const v = -far(a, R); const N = 15; const e = H + N;
  lunge(a, b, t, { ...c, gap: c.missed ? 0.8 : 0.66 });
  a.key('alive', t, t + 3, 0).set(t, H, { lean: 0.6, h: hip * 0.74, hip: 0, twist: 0, sway: 0, neckF: -0.2 }, 'inOut');
  for (const h of HALVES) a.hand(h, t, H - 3, { right: side(h) * 0.2, up: 0.44, forward: 0.36 });
  const r = b.rootAt(H); const p = a.rootAt(H); const yawB = b.value('yaw', H); const dir: Vec3 = [Math.sin(yawB), 0, Math.cos(yawB)];
  const out: Behind = { frame: e, dir, a: [r[0], r[2]], b: [r[0], r[2]], yawA: a.value('yaw', H), yawB };
  if (c.missed) { for (const h of HALVES) a.hand(h, H - 3, H, { right: side(h) * 0.1, up: 0.5, forward: 0.46 }, { ease: 'in' }); a.set(H, H + 5, { lean: 0.7 }); guard(a, H + 6, H + 16); plant(a, H + 9, 9); return out; }
  // The arm nearest to the viewer is lifted out of the way.
  const grab: Half = (a.side('front') === 'R' ? 1 : -1) === v ? 'front' : 'back'; const arm: Half = (b.side('front') === 'R' ? 1 : -1) === (dot(b.bones(H).body.r, R) * v > 0 ? 1 : -1) ? 'front' : 'back';
  a.hand(grab, H - 3, H, (f) => b.handAt(f, arm), { ease: 'in', elbow: [0.8, 0, 0] });
  b.cut(H); b.face('shock', H, 1); b.key('alive', H, H + 1, 0).go(H, H + 1, at2(r)); b.hand(arm, H, H + 6, { right: side(arm) * 0.34, up: 0.86, forward: 0.12 }, { ease: 'inOut', elbow: [1, 0.3, 0] });
  b.set(H, H + 6, { lean: 0.1, hip: 0, twist: 0, h: b.build.hip - 0.04, sway: 0, look: 0.3 }); b.pulse('headYaw', H + 5, 0.9 * v * (dot(b.bones(H).body.r, R) > 0 ? -1 : 1) * b.m, 5, 5, 6, 'inOut'); plant(b, H + 1, 9, { at: at2(r), yaw: yawB });
  // He goes past on the side of the viewer and stays before him, also when the other one flies over his head.
  a.layer(H - 3, e + 90, 0.28);
  const near0 = (a.build.depth + b.build.depth) * 1.12 + 0.05; const R0 = Math.hypot(p[0] - r[0], p[2] - r[2]); const from = Math.atan2(p[0] - r[0], p[2] - r[2]); const goal = Math.atan2(-dir[0], -dir[2]);
  // From before him to behind him, over the side of the viewer.
  const mid = Math.atan2(R[0] * v, R[2] * v); const s = Math.sign(Math.atan2(Math.sin(mid - from), Math.cos(mid - from))) || 1; let turn = Math.atan2(Math.sin(goal - from), Math.cos(goal - from)); if (Math.sign(turn) !== s && Math.abs(turn) > 0.6) turn += s * Math.PI * 2; if (Math.abs(turn) > Math.PI * 1.4) turn -= Math.sign(turn) * Math.PI * 2;
  const w = (f: number) => smooth((f - H) / N); const at = (f: number): [number, number] => { const q = from + turn * w(f); const wide = lerp(R0, near0, w(f)) + 0.2 * Math.sin(Math.PI * w(f)); return [r[0] + Math.sin(q) * wide, r[2] + Math.cos(q) * wide]; };
  a.go(H, H + 0.01, at, 'linear'); const y0 = a.value('yaw', H); const face = (f: number) => { const [q, n] = [at(f), at(f + 0.5)]; const look = Math.atan2(r[0] - q[0], r[2] - q[1]); const go = Math.atan2(n[0] - q[0], n[1] - q[1]); return look + Math.atan2(Math.sin(go - look), Math.cos(go - look)) * 0.72 * Math.sin(Math.PI * clamp((f - H) / N, 0, 1)); };
  // Bent forward along his way, past the hip and not into it; at the end he looks where the other one looks.
  let last = y0; const yaws: number[] = []; for (let i = 0; i <= N; i++) { last = near(last, i === N ? yawB : face(H + i)); yaws.push(last); }
  a.key('yaw', H, H + 0.01, (f) => { const u = clamp(f - H, 0, N); const i = Math.min(N - 1, Math.floor(u)); return lerp(yaws[i], yaws[i + 1], u - i); }, 'linear');
  a.set(H, H + 7, { lean: 0.85, h: hip * 0.62, neckF: -0.1, look: 0.5 }, 'inOut').set(H + 9, e + 1, { lean: high > 0.6 ? 0.06 : 0.3, h: high > 0.6 ? hip - 0.03 : hip * 0.74, neckF: 0 });
  for (let i = 0; i < 4; i++) { const h: Half = i % 2 ? 'front' : 'back'; const f1 = H + (i + 1) * (N / 4); const q = at(f1 + 1.5); const y = yaws[Math.min(N, Math.round(f1 - H))]; const k = (a.side(h) === 'R' ? 1 : -1) * 0.12; a.step(h, f1 - N / 4 + 0.2, f1, [q[0] - Math.cos(y) * k, q[1] + Math.sin(y) * k], y, { height: 0.04, heel: 0.3 }); }
  a.hand(grab, H + 1, H + 7, { right: side(grab) * 0.2, up: 0.5, forward: 0.3 });
  // The arms close in front of him, one hand over the other.
  const lock = (f: number, h: Half): Vec3 => { const q = b.bones(f); const k = a.side(h, f) === 'R' ? 1 : -1; const wide = lerp(b.build.waist, b.build.chest, high); return add(add(q.hips, mul(q.trunk.u, b.build.torso * high)), add(mul(q.trunk.f, wide * 0.92 + (h === 'front' ? 0.02 : -0.01)), mul(q.trunk.r, k * 0.05))); };
  for (const h of HALVES) a.hand(h, e - 7, e, (f) => lock(f, h), { ease: 'inOut', elbow: [1, -0.35, 0.1] });
  for (const x of [a, b]) x.key('solid', H - 2, H, 0);
  out.a = at(e); out.yawA = yaws[N];
  return out;
}
/** The head of the one behind looks past the ear of the one in front, to the viewer. */
const besideEar = (a: Fighter, b: Fighter, dir: Vec3, t0: number, t1: number, k = 1) => { const R = rightOfDir(dir); const v = (R[0] * a.view[0] + R[2] * a.view[2] >= 0 ? 1 : -1) * a.m; a.set(t0, t1, { sway: 0.3 * v * k, neckR: 0.34 * v * k, shiftR: 0.05 * v * k }); const w = v * a.m * b.m * (dot(b.bones(t1).body.r, R) >= 0 ? 1 : -1); b.set(t0, t1, { sway: -0.12 * w * k, neckR: -0.22 * w * k, neckF: 0.12 }); };

defineMove('round the back', {
  styles: STYLE, words: ['takes the back', 'goes behind him', 'slips behind', 'under the arm and behind him'], kind: 'throw', holds: true, distance: 0.7, frames: { wind: 12, recover: 50 }, zone: 'body', direction: [0, 0, 1], power: 0.6, often: 1, needs: 0.3, answers: { hit: ['down'], avoid: ['back', 'sidestep'] },
  contact: (a, b, h) => b.handAt(h, (b.side('front') === 'R' ? 1 : -1) === (dot(b.bones(h).body.r, rightOfDir(dirTo(a, b, h))) * -far(a, rightOfDir(dirTo(a, b, h))) > 0 ? 1 : -1) ? 'front' : 'back'),
  perform: (a, b, t, c) => {
    const q = roundTheBack(a, b, t, c, 0.35); if (c.missed) return { end: c.hit + 18 };
    const hip = a.build.hip; const e = q.frame; besideEar(a, b, q.dir, e - 6, e + 2);
    for (const h of HALVES) b.hand(h, e - 2, e + 4, (f) => add(a.handAt(f, b.side(h, f)), mul(q.dir, 0.03)), { elbow: [0.9, -0.5, 0] });
    b.face('worried', e, 0.6); b.pulse('sway', e + 3, 0.16, 3, 0, 4, 'inOut').pulse('sway', e + 9, -0.16, 3, 0, 4, 'inOut'); a.face('smug', e, 0.3);
    // Then the leg in his way and the whole weight on his back: down on the front, the wrestler on top.
    const go = e + 15; const F = 14; const land = go + F; b.cut(go); b.face('shock', go, 1.4);
    const p = b.rootAt(go); const d = q.dir;
    b.key('look', go, go + 2, 0).set(go, go + 5, { lean: 0.25, sway: 0, hip: 0, twist: 0 }).go(go, go + 0.01, (f) => { const w = clamp((f - go) / F, 0, 1) ** 2; return ahead(p, d, 0.55 * w); }, 'linear').key('flip', go, land, Math.PI / 2, 'in').key('h', go, land, lies(b), 'in').set(land - 3, land, { lean: 0 });
    for (const h of HALVES) { b.hand(h, go, go + 6, { right: side(h) * 0.24, up: 0.62, forward: 0.4 }, { ease: 'out' }).hand(h, land - 3, land + 1, { right: side(h) * 0.3, up: 0.62, forward: 0.1 }, { ease: 'in', elbow: [0.6, 0, 0.4] }); b.foot(h, go + 3, land, b.legAt(h, 0.12, -0.66, 0.03, [0.35, -1, 0.35]), { knee: [0.5, 0, -0.2] }); }
    b.pulse('squash', land - 0.5, -0.12, 1.5, 1, 6); b.face(OUCH, land, 1.4).face('worried', land + 14, 0); b.down = true;
    const pa = a.rootAt(go); a.set(go, go + 5, { lean: 0.3, sway: 0.1, neckR: 0, shiftR: 0 }).go(go, land, ahead(pa, d, 0.42), 'in').set(land - 7, land, { lean: 0.75, h: hip * 0.5 }, 'in');
    a.step('front', go + 1, go + 7, spot(a, 'front', ahead(pa, d, 0.3), q.yawA).at, q.yawA, { height: 0.05 });
    const kneeAt = ahead(pa, d, -0.05); a.foot('back', go + 6, land, { p: [kneeAt[0] - rightOfDir(d)[0] * 0.12 * -a.m, a.actor.groundAt(kneeAt[0], kneeAt[1]) + 0.03, kneeAt[1] - rightOfDir(d)[2] * 0.12 * -a.m], d: norm(add(mul(d, 0.3), [0, -1, 0])), g: 0 }, { knee: [0.3, -0.4, 1] });
    for (const h of HALVES) a.hand(h, go + 4, land, (f) => add(b.bodyAt(f, 0.8), add([0, b.build.depth * 0.95 + 0.03, 0], mul(rightOfDir(d), (a.side(h, f) === 'R' ? 1 : -1) * 0.12))), { elbow: [0.9, 0, -0.2] });
    const back = ahead(pa, d, 0.02); a.set(land + 9, land + 15, { lean: 0.5, h: hip * 0.7, sway: 0 }); guard(a, land + 13, land + 24); a.go(land + 12, land + 23, back); plant(a, land + 11, 12, { at: back, yaw: q.yawA });
    for (const x of [a, b]) x.key('solid', land + 12, land + 22, 1);
    headsRoom(a, b, c.hit - 8, land + 6);
    return { at: c.at, end: land + 22, free: land + 18, hits: [slam(b, a, land, d, 0.55)] };
  },
});
/** From behind, over the bridge: he takes him off the ground, bends back until the floor comes, and both lie. */
defineMove('back suplex', {
  styles: STYLE, words: ['german suplex', 'throws him over backwards from behind', 'bridge throw', 'over the bridge'], kind: 'throw', holds: true, distance: 0.7, frames: { wind: 12, recover: 66 }, zone: 'body', direction: [0, 1, -0.5], power: 0.95, part: 'end', often: 0.8, needs: 0.45, answers: { hit: ['down'], avoid: ['back', 'sidestep'] },
  contact: (a, b, h) => b.handAt(h, (b.side('front') === 'R' ? 1 : -1) === (dot(b.bones(h).body.r, rightOfDir(dirTo(a, b, h))) * -far(a, rightOfDir(dirTo(a, b, h))) > 0 ? 1 : -1) ? 'front' : 'back'),
  perform: (a, b, t, c) => {
    const q = roundTheBack(a, b, t, c, 0.25); if (c.missed) return { end: c.hit + 18 };
    const hip = a.build.hip; const e = q.frame; const d = q.dir; besideEar(a, b, d, e - 6, e + 2);
    for (const h of HALVES) b.hand(h, e - 2, e + 4, (f) => add(a.handAt(f, b.side(h, f)), mul(d, 0.03)), { elbow: [0.9, -0.5, 0] });
    b.face('worried', e, 1).face('shock', e + 8, 1.6);
    // Deep in the knees first: the hips under his hips.
    const dip = e + 9; const go = dip + 1; const F = 17; const land = go + F; const pa = a.rootAt(e); const back = mul(d, -1);
    a.set(e + 2, dip, { h: hip * 0.62, lean: 0.1, shiftF: 0.05 }, 'inOut'); plant(a, e + 1, 7, { at: at2(pa), yaw: q.yawA, wide: 1.25 }); b.set(e + 2, dip, { h: b.build.hip - 0.1 });
    // Over the arched chest, higher than both heads, and flat on the shoulders behind him.
    b.cut(go); still(b, go); b.key('look', go, go + 2, 0); const P = b.rootAt(go); const y0 = b.bones(go).hips[1] - P[1]; const u = (f: number) => clamp((f - go) / F, 0, 1); const w = (f: number) => 0.45 * u(f) + 0.55 * u(f) ** 2;
    const far0 = 1.0 + a.build.torso + (b.build.leg - 0.345); const to = ahead(pa, back, far0);
    b.go(go, go + 0.01, (f) => [lerp(P[0], to[0], w(f)), lerp(P[2], to[1], w(f))], 'linear').key('h', go, go + 0.01, (f) => lerp(y0, lies(b) + 0.03, u(f) ** 2) + 0.98 * Math.sin(Math.PI * Math.min(1, u(f) * 1.03)) ** 1.1, 'linear');
    // The head comes down first, the legs follow over it and fall last.
    b.key('flip', go, go + 0.01, (f) => -(Math.PI / 2) * smooth(u(f) * 1.45) - 0.85 * Math.sin(Math.PI * clamp((u(f) - 0.35) / 0.86, 0, 1)), 'linear').key('flip', land, land + 5, -Math.PI / 2, 'inOut').set(go, go + 5, { lean: 0.2, neckF: 0.35 }).set(land - 4, land, { lean: 0.25, neckF: 0.35 }).set(land + 1, land + 6, { lean: 0, neckF: 0 });
    for (const h of HALVES) { b.hand(h, go + 2, go + 8, { right: side(h) * 0.44, up: 0.62, forward: 0.1 }, { ease: 'out' }); b.foot(h, go, go + 6, b.legAt(h, 0.12, -0.58, h === 'front' ? 0.18 : 0.02, [0, -0.7, 0.7]), { ease: 'out' }); }
    sprawled(b, land, land + 12);
    b.pulse('squash', land - 0.5, -0.17, 1.5, 1, 8); b.key('h', land + 1, land + 1.01, (f) => { const k = clamp(f - land - 1, 0, 9); return lies(b) + G * 0.9 * k * (9 - k); }, 'linear'); b.go(land, land + 14, ahead([to[0], 0, to[1]], back, 0.18), 'out'); b.face(OUCH, land, 1.8).face('dizzy', land + 14, 0); b.down = true;
    // The bridge, on the toes, the head far back between the shoulders; then he catches himself with a long step and looks at the work.
    a.key('look', go, go + 3, 0).set(go, go + 10, { h: hip * 0.99, lean: -0.8, neckF: -0.55, sway: 0, neckR: 0, shiftF: 0.24, shiftR: 0 }, 'inOut');
    for (const h of HALVES) { const s = a.footAt(h, go).p; a.foot(h, go + 1, go + 8, a.stand(s[0], s[2], yawOf(a.footAt(h, go).d), 0.7), { ease: 'inOut' }); a.hand(h, go + 9, go + 14, { right: side(h) * 0.4, up: 0.84, forward: 0.1 }, { ease: 'out' }); }
    const e2 = ahead(pa, back, 0.2); const yaw2 = near(q.yawA, q.yawA + Math.PI * a.m); a.step('back', go + 11, land + 1, ahead(pa, back, 0.42), q.yawA - 0.5 * a.m, { height: 0.07 }).go(go + 10, land + 3, e2).set(go + 12, land + 5, { lean: 0.1, neckF: 0, shiftF: 0, h: hip - 0.08 }, 'inOut');
    a.key('yaw', land + 5, land + 17, yaw2).key('look', land + 8, land + 14, 1); plant(a, land + 5, 13, { at: e2, yaw: yaw2, first: 'front' });
    for (const h of HALVES) a.hand(h, land + 1, land + 9, { right: side(h) * 0.3, up: 0.2, forward: 0.2 });
    guard(a, land + 9, land + 20); for (const x of [a, b]) x.key('solid', land + 6, land + 14, 1);
    const up = land + 20;
    a.face('effort', go, 0.6).face('happy', up - 6, 0.4);
    headsRoom(a, b, c.hit - 8, go + 6);
    return { at: c.at, end: up, free: land + 24, hits: [{ frame: go + 3, at: b.bodyAt(go + 3, 0.2), dir: [0, 1, 0], power: 0.6, kind: 'throw', by: a.name, on: b.name }, slam(b, a, land, back, 0.95)] };
  },
});
/** An arm from behind, a second and a half, and he snores. Laid down softly: nobody is hurt. */
defineMove('sleeper hold', {
  styles: STYLE, words: ['sleeper', 'puts him to sleep', 'arm round the neck from behind', 'choke hold'], kind: 'throw', holds: true, distance: 0.7, frames: { wind: 12, recover: 110 }, zone: 'body', direction: [0, 0, -1], power: 0.6, part: 'end', often: 0.4, needs: 0.45, answers: { hit: ['down'], avoid: ['back', 'sidestep'] },
  contact: (a, b, h) => b.handAt(h, (b.side('front') === 'R' ? 1 : -1) === (dot(b.bones(h).body.r, rightOfDir(dirTo(a, b, h))) * -far(a, rightOfDir(dirTo(a, b, h))) > 0 ? 1 : -1) ? 'front' : 'back'),
  perform: (a, b, t, c) => {
    const q = roundTheBack(a, b, t, c, 0.86); if (c.missed) return { end: c.hit + 18 };
    const hip = a.build.hip; const e = q.frame; const d = q.dir; const R = rightOfDir(d); besideEar(a, b, d, e - 6, e + 2, 1.05);
    // One forearm under the chin, the other hand behind the head.
    const neck = (f: number): Vec3 => { const k = b.bones(f); return add(k.top, mul(k.trunk.f, b.build.chest * 1.0)); };
    a.hand('back', e - 5, e + 1, (f) => add(neck(f), mul(R, (a.side('back', f) === 'R' ? -1 : 1) * 0.12)), { elbow: [0.9, -0.2, 0.4] }).hand('front', e - 5, e + 2, (f) => { const k = b.bones(f); return add(k.headBase, add(mul(k.trunk.f, -b.build.head * 0.92), [0, -0.03, 0])); }, { elbow: [1, 0, -0.3] });
    b.face('shock', e, 1.4).face('worried', e + 14, 0.6);
    // Pulls at the arm, kicks, waves, slower and slower.
    const fight = (f: number) => clamp(1 - (f - e - 8) / 26, 0, 1);
    for (const h of HALVES) b.hand(h, e - 2, e + 4, (f) => { const k = b.bones(f); const s = b.side(h, f) === 'R' ? 1 : -1; const z = fight(f); return add(neck(f), add(mul(R, s * (0.1 + 0.2 * z * Math.max(0, Math.sin(f * 0.7 + s)))), add(mul(k.trunk.f, 0.05 + 0.14 * z * Math.max(0, Math.sin(f * 0.7 + s))), [0, 0.1 * z * Math.sin(f * 0.9 + s * 2) - 0.3 * (1 - z) ** 2, 0]))); }, { elbow: [0.9, -0.5, 0] });
    for (let i = 0; i < 4; i++) { const k = 1 - i / 5; b.pulse('sway', e + 5 + i * 7, (i % 2 ? -0.2 : 0.2) * k, 3, 0, 4, 'inOut').pulse('h', e + 5 + i * 7, 0.03 * k, 2, 0, 4); a.pulse('sway', e + 5 + i * 7, (i % 2 ? -0.08 : 0.08) * k, 3, 0, 4, 'inOut'); }
    b.set(e, e + 6, { lean: -0.12, h: b.build.hip - 0.05 }); a.set(e, e + 6, { lean: 0.04, h: hip - 0.06 });
    // The eyes fall shut, the knees go, and he is let down along the chest of the other one.
    const out = e + 34; const F = 26; const land = out + F; b.face('dizzy', out - 8, 0.3).face('asleep', out, 0);
    const P = b.rootAt(out); const pa = a.rootAt(out); const u = (f: number) => smooth((f - out) / F); const y0 = b.build.hip - 0.05;
    b.set(out, out + 8, { neckF: 0.4, headPitch: 0.35, look: 0 }).key('h', out, out + 0.01, (f) => lerp(y0, lies(b), u(f)), 'linear').key('flip', out + 4, land, -Math.PI / 2, 'inOut').go(out, land, ahead(P, d, 0.4)).set(land - 8, land, { lean: 0, neckF: 0.1, headPitch: 0 });
    for (const h of HALVES) { b.hand(h, out, out + 9, { right: side(h) * 0.22, up: 0.0, forward: 0.1 }).hand(h, land - 8, land + 2, h === 'front' ? { right: -0.34, up: 0.3, forward: -0.09 } : { right: 0.05, up: 0.24, forward: b.build.depth + 0.04 }); b.foot(h, out + 2, land, b.legAt(h, 0.1, -0.68, 0.03, [0.4, 0.3, 1])); }
    const step = ahead(pa, d, -0.78); a.go(out + 2, land, step); a.set(out, land - 6, { lean: 0.7, h: hip * 0.62, sway: 0, neckR: 0, shiftR: 0 }).set(land - 6, land, { lean: 0.95, h: hip * 0.5 }); for (let i = 0; i < 3; i++) { const h: Half = i % 2 ? 'front' : 'back'; const s = spot(a, h, ahead(pa, d, (-0.78 * (i + 1)) / 3), q.yawA, 1.1); a.step(h, out + 3 + i * 6, out + 9 + i * 6, s.at, s.yaw, { height: 0.03 }); }
    for (const h of HALVES) a.hand(h, out, out + 6, (f) => add(b.shoulder(f, b.side(h, f)), mul(d, -0.03)), { elbow: [0.8, -0.3, 0] });
    // A finger on the lips for the viewer: he sleeps.
    b.down = true; for (let i = 0; i < 3; i++) b.pulse('squash', land + 6 + i * 22, 0.05, 9, 1, 10, 'inOut');
    a.set(land + 3, land + 12, { lean: 0.02, h: hip - 0.02, look: 0.2, hip: 0 }); a.hand('front', land + 5, land + 13, (f) => { const k = a.bones(f); return add(k.headBase, add(mul(k.body.f, a.build.head + 0.03), [0, -0.1, 0])); }, { elbow: [0.6, -1, 0] }).hand('back', land + 3, land + 12, { right: 0.2, up: 0.02, forward: 0.04 });
    for (const x of [a, b]) x.key('solid', land, land + 8, 1); a.face('smug', land + 4, 0.4);
    headsRoom(a, b, c.hit - 8, land + 10);
    guard(a, land + 28, land + 38); plant(a, land + 3, 10, { at: step, yaw: q.yawA });
    return { at: c.at, end: land + 30, free: land + 10, hits: [{ frame: land, at: add(b.rootAt(land), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.15, kind: 'fall', by: a.name, on: b.name }] };
  },
});

/** The legs shoot back, the chest falls on his neck: whoever dived for the legs lies under it. */
defineAnswer('sprawl', { avoids: true, own: true, holdsBoth: true, time: 6, needs: 0.3, words: ['sprawls', 'drops flat', 'legs back', 'throws the legs back'], against: (m) => m.name === 'double leg' || m.name === 'single leg' || m.name === 'tackle' || m.name === 'sweep', perform: (b, a, hit, move) => {
  const h = hit.frame; const t = Math.max(h - 7, b.start); const p = b.rootAt(h); const to = dirTo(a, b, h); const yaw = b.value('yaw', h); const dive = move.kind === 'throw' || move.kind === 'slam'; const R = rightOfDir(to); const v = far(a, R);
  b.cut(t);
  // Hands down on his shoulders, both feet fly back and stand wide on the toes, the hips drop.
  const low = 0.44 * (b.build.hip / 0.67); const back = ahead(p, to, 0.52); const flipTo = 1.02;
  b.key('alive', t, t + 2, 0).set(t, t + 4, { h: b.build.hip * 0.8, lean: 0.5, hip: 0, twist: 0, sway: 0 }, 'inOut').set(t + 3, h + 2, { flip: flipTo, lean: 0.12, h: low, neckF: -0.4, look: 0.6 }, 'inOut').go(t + 2, h + 2, back, 'inOut');
  HALVES.forEach((q, i) => { const s = (b.side(q) === 'R' ? 1 : -1) * 0.2; const f = ahead(p, to, 0.52 + b.build.leg * 1.62); const at: Vec3 = [f[0] - Math.cos(yaw) * s, b.actor.groundAt(f[0], f[1]) + 0.022, f[1] + Math.sin(yaw) * s]; b.foot(q, t + 1 + i, h + 1 + i, { p: at, d: norm(add(mul(to, -0.35), [0, -1, 0])), g: 0 }, { ease: 'out', arc: 0.12, knee: [0.4, 0, 1] }); });
  if (dive) {
    // The one below is pressed flat, his face on the ground beside the knee.
    a.cut(h); a.layer(h - 5, h + 40, -0.24); a.face('shock', h, 1.2).face('worried', h + 10, 0); for (const x of [a, b]) x.key('solid', h - 3, h, 0);
    const g = ahead([p[0] + R[0] * 0.02 * v, 0, p[2] + R[2] * 0.02 * v], to, -0.62); a.key('alive', h, h + 1, 0).go(h, h + 6, g, 'out').set(h, h + 6, { flip: 1.36, lean: 0.12, h: lies(a) + 0.06, neckF: -0.25, sway: 0, hip: 0, twist: 0, look: 0 }, 'out');
    HALVES.forEach((q) => { a.hand(q, h, h + 6, { right: side(q) * 0.3, up: 0.66, forward: 0.06 }, { ease: 'out', elbow: [0.8, 0, 0.3] }); a.foot(q, h, h + 6, a.legAt(q, 0.13, -0.63, 0.04, [0.3, -1, 0.3]), { ease: 'out', knee: [0.5, 0, -0.2] }); });
    for (const q of HALVES) b.hand(q, t, h + 2, (f) => add(a.bodyAt(f, 0.72), add([0, a.build.depth + 0.05, 0], mul(R, (b.side(q, f) === 'R' ? -1 : 1) * 0.15))), { ease: 'inOut', elbow: [0.9, 0, -0.2] });
    b.pulse('h', h + 2, -0.04, 2, 0, 5); a.pulse('squash', h + 3, -0.1, 2, 1, 6);
    // He pushes himself up and is on his feet first.
    const up = h + 15; b.face('smug', h + 5, 0.3); a.down = true; const e = ahead([back[0], 0, back[1]], to, 0.24);
    b.set(up, up + 9, { flip: 0, lean: 0.4, h: b.build.hip * 0.72, neckF: 0 }).go(up, up + 11, e); HALVES.forEach((q, i) => { const s = spot(b, q, e, yaw); b.foot(q, up + 1 + i * 4, up + 7 + i * 4, b.stand(s.at[0], s.at[1], s.yaw, s.heel), { arc: 0.04 }); });
    guard(b, up + 7, up + 17); for (const x of [a, b]) x.key('solid', up + 6, up + 14, 1);
    headsRoom(a, b, h - 4, up + 8, { rounds: 8 });
    return { free: up + 13, end: getUp(a, up + 5, 'normal') };
  }
  for (const q of HALVES) b.hand(q, t, h + 1, { right: side(q) * 0.24, up: 0.62, forward: 0.36 }, { ease: 'out', elbow: [0.7, 0, -0.5] });
  const up = h + 8; const e: [number, number] = [back[0] - to[0] * 0.1, back[1] - to[2] * 0.1]; b.set(up, up + 8, { flip: 0, lean: 0.4, h: b.build.hip * 0.72, neckF: 0 }).go(up, up + 9, e); HALVES.forEach((q, i) => { const s = spot(b, q, e, yaw); b.foot(q, up + 1 + i * 3, up + 6 + i * 3, b.stand(s.at[0], s.at[1], s.yaw, s.heel), { arc: 0.04 }); }); guard(b, up + 6, up + 15);
  return { free: up + 11 };
} });
/** On somebody who lies there: the chest across his chest, and the hand counts on the ground. One, two, three. */
defineAct('pins him', { words: ['pin', 'pins', 'holds him down', 'shoulders to the ground', 'one two three'], perform: (f, o, t, n) => {
  if (!o.down) { f.pulse('lean', t, 0.04, 8, 4, 10, 'inOut'); return t + 18; }
  // On his knees he has given up already: nobody throws himself on him.
  if (Math.abs(o.value('flip', Math.max(t, o.free))) < 0.8) return findAct('cheers')!.perform(f, o, t);
  const q = o.bones(Math.max(t, o.free)); const chest = add(q.hips, mul(q.trunk.u, o.build.torso * 0.16)); const along = flat(sub(q.headBase, q.hips)); let side0 = rightOfDir(along); if (side0[0] * f.view[0] + side0[2] * f.view[2] > 0) side0 = mul(side0, -1);
  // He comes from the far side, so that both can be seen, and falls across.
  const p = f.rootAt(t); const stand: [number, number] = [chest[0] + side0[0] * 0.62, chest[2] + side0[2] * 0.62]; const way = Math.hypot(stand[0] - p[0], stand[1] - p[2]); const go = t + Math.round(clamp(way * 17, 8, 30)); const yaw = near(f.value('yaw', t), yawOf(mul(side0, -1)));
  f.key('look', t, t + 5, 0.4).go(t, go, stand, 'inOut').key('yaw', t + 2, go, yaw).set(t, t + 7, { lean: 0.35, h: f.build.hip - 0.12, hip: 0, twist: 0, sway: 0, alive: 0 });
  const steps = Math.max(2, Math.round(way / 0.42)); for (let i = 0; i < steps; i++) { const h: Half = (steps - i) % 2 ? 'back' : 'front'; const u = (i + 1) / steps; const c: [number, number] = [lerp(p[0], stand[0], u), lerp(p[2], stand[1], u)]; const s = spot(f, h, c, yaw, 0.9); f.step(h, t + ((go - t) * i) / steps, t + ((go - t) * (i + 1)) / steps, s.at, yaw, { height: 0.06 }); }
  const down = go + 9; const N = n ?? 3; const y = o.build.depth * 1.02 + f.build.depth * 0.9 + lies(o); const root: [number, number] = [chest[0] + side0[0] * (f.build.torso * 0.62), chest[2] + side0[2] * (f.build.torso * 0.62)];
  f.go(go, down, root, 'in').set(go, down, { flip: 1.32, lean: 0.1, h: y * 0.9, neckF: -0.45, look: 0 }, 'in');
  for (const x of [f, o]) x.key('solid', go, down - 2, 0);
  f.layer(go, down + 9 + N * 15 + 8, 0.28);
  HALVES.forEach((h) => { const s = (f.side(h) === 'R' ? 1 : -1) * 0.18; f.foot(h, go + 1, down + 1, { p: [root[0] + side0[0] * f.build.leg * 1.7 - Math.cos(yaw) * s, f.actor.groundAt(root[0], root[1]) + 0.022, root[1] + side0[2] * f.build.leg * 1.7 + Math.sin(yaw) * s], d: norm(add(mul(side0, -0.35), [0, -1, 0])), g: 0 }, { ease: 'inOut' }); });
  f.hand('front', go, down, (k) => add(o.bones(k).hips, add(mul(along, -0.2), add([0, o.build.depth * 1.35 + 0.05, 0], mul(side0, 0.04)))), { elbow: [0.9, 0.2, 0] });
  const beat = (i: number) => down + 9 + i * 15; const palm = (up: number): Vec3 => { const c = add(chest, add(mul(side0, -0.4 - o.build.waist * 0.5), mul(along, 0.24))); return [c[0], o.actor.groundAt(c[0], c[2]) + 0.036 + up, c[2]]; };
  f.hand('back', go, down + 2, palm(0.34), { ease: 'inOut', elbow: [0.5, 1, 0.3] }); const hits: Hit[] = [{ frame: down, at: chest, dir: [0, -1, 0], power: 0.4, kind: 'fall', by: f.name, on: o.name }];
  for (let i = 0; i < N; i++) { const b = beat(i); f.hand('back', b - 3, b, palm(0.0), { ease: 'in', elbow: [0.5, 1, 0.3] }).hand('back', b + 1, b + 7, palm(0.32), { ease: 'out', elbow: [0.5, 1, 0.3] }); hits.push({ frame: b, at: palm(0), dir: [0, -1, 0], power: 0.25, kind: 'step', by: f.name }); }
  // The one below tries it twice, and lets it be.
  o.pulse('squash', down - 0.5, -0.12, 1.5, 1, 6); o.face(OUCH, down, 1.2).face('worried', down + 10, 0); const last = beat(N - 1); if (N > 1) HALVES.forEach((h, i) => { for (const k of [0, 1]) o.foot(h, beat(k) - 2 + i * 3, beat(k) + 3 + i * 3, o.legAt(h, 0.15, -0.56, 0.2, [0, -0.2, 1]), { ease: 'out', knee: [0.3, 0.2, 1] }).foot(h, beat(k) + 4 + i * 3, beat(k) + 10 + i * 3, o.legAt(h, 0.12, -0.64, 0.03, [0.4, 0, 1]), { ease: 'in', knee: [0.4, 0, 1] }); });
  o.free = Math.max(o.free, last + 6); for (const x of [f, o]) x.key('solid', last + 6, last + 16, 1);
  // Up again, both arms in the air.
  const up = last + 6; const e: [number, number] = [root[0] + side0[0] * 0.34, root[1] + side0[2] * 0.34]; f.set(up, up + 9, { flip: 0, lean: 0.5, h: f.build.hip * 0.7, neckF: 0 }).go(up, up + 11, e); HALVES.forEach((h, i) => { const s = spot(f, h, e, yaw); f.foot(h, up + 1 + i * 4, up + 7 + i * 4, f.stand(s.at[0], s.at[1], s.yaw, 0), { arc: 0.05 }); });
  for (const h of HALVES) f.hand(h, up, up + 6, { right: side(h) * 0.24, up: 0.2, forward: 0.3 }).hand(h, up + 11, up + 18, { right: side(h) * 0.34, up: 0.92, forward: 0.06 }, { ease: 'back', elbow: [1, 0.2, -0.2] });
  f.set(up + 9, up + 17, { lean: -0.1, h: f.build.hip }).face('happy', up + 12, 1);
  return { end: up + 30, hits };
} });
defineStyle('wrestling', { stance: 'wrestler', gap: 1.4 });
defineArt('wrestling', {
  words: ['wrestler', 'ringen', 'freestyle wrestling', 'grappling', 'grappler', 'takedowns'],
  about: 'Bent low, under the hands of the other one: takes the legs, the back, and the ground',
  stance: 'wrestler',
  moves: { 'double leg': 1.6, 'single leg': 1.2, 'round the back': 1, push: 1.4, 'body blow': 1.1, elbow: 0.4, 'back suplex': 0.4, 'hip throw': 0.3, suplex: 0.3, tackle: 0.3, 'sleeper hold': 0.2 },
  answers: { sprawl: 3, duck: 2, sidestep: 1, 'catches the leg': 1.6, block: 1, back: 0.6 },
  combos: [['push', 'double leg'], ['push', 'single leg'], ['body blow', 'round the back']],
  finishes: ['back suplex', 'suplex', 'double leg', 'sleeper hold'],
  distance: 1.15, rest: [12, 26], circles: 0.8,
  acts: { opens: ['circles'], between: ['circles', 'closes in'], teases: ['circles'], wins: ['pins him', 'cheers'] },
  weak: { knee: 1.6, 'long knee': 1.6, 'flying knee': 1.8, head: 1.3, punch: 1.35, kick: 1.3, throw: 0.7, far: 1.35 },
});
