/**
 * Muay Thai and kickboxing: upright, the front foot light, and then whole heavy bones. The shin goes through the leg, not against it; knees
 * and elbows from near; in the clinch both forearms lie on the neck and the head is pulled down to the knee.
 */
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { ahead, topple, tripped } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type MoveCall, type Performed } from '../moves.ts';
import type { FootAt, Fighter, Half } from '../rig.ts';
import { between, flat, yawOf } from '../space.ts';
import { guard, standing } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot, kick, lunge, rightOfDir, type KickShape } from '../strikes.ts';
import { arriving, at2, HALVES, headsRoom, near, overlap, side, smooth } from './street-kit.ts';

const STYLE = ['muay thai'];
const UP: Vec3 = [0, 1, 0];
/** The place on the thigh of the front leg, on the side from which the kick comes. `up` is the share of the way from the knee to the hip. */
/** Where the knee of the back leg really is on a frame. */
const kneeOf = (a: Fighter, f: number): Vec3 => { const p = a.look(f); return a.side('back', f) === 'R' ? p.legR.mid : p.legL.mid; };
export function thighSpot(b: Fighter, t: number, dir: Vec3, way: number, h: Half = 'front', up = 0.35): Vec3 {
  const c = b.bones(t); const s = b.side(h, t); const k = s === 'R' ? 1 : -1;
  const hip = add(c.hips, mul(c.pelvis.r, k * b.build.waist * 0.45)); const f = b.footAt(h, t); const ankle = sub(f.p, mul(f.d, b.build.foot));
  // The knee of a standing leg is a little before the line from hip to ankle.
  const knee = add(mul(add(hip, ankle), 0.5), mul(c.pelvis.f, 0.1));
  return add(add(knee, mul(sub(hip, knee), up)), add(mul(rightOfDir(dir), way * 0.018), mul(dir, -0.01)));
}
/** A kick that lands with the shin: the foot goes on past the target. `past` is how far, in metres along the leg. */
function shin(s: KickShape, past = 0.13) {
  const go = kick(s);
  return arriving((a: Fighter, b: Fighter, t: number, c: MoveCall): Performed => {
    const r = b.rootAt(c.hit); const hip: Vec3 = [r[0] - c.dir[0] * c.gap, a.actor.groundAt(r[0], r[2]) + a.build.hip, r[2] - c.dir[2] * c.gap];
    const leg = norm(sub(c.at, hip));
    // Behind the shin lies half its thickness, and the foot hangs on beyond.
    let foot = add(add(c.at, mul(leg, past)), mul(rightOfDir(c.dir), 0.03 * a.m)); const undo = a.mark();
    // Looked at, and put right: the bone itself has to be at the place, for every length of leg.
    for (let i = 0; ; i++) {
      const done = go(a, b, t, { ...c, at: foot }) as Performed; const p = a.look(c.hit); const l = a.side(s.foot, c.hit) === 'R' ? p.legR : p.legL; const n = between(l.mid, l.end, c.at, c.at); const v = sub(c.at, add(l.mid, mul(sub(l.end, l.mid), n.s)));
      if (i >= 3 || n.d < 0.012) return { ...done, at: c.at };
      foot = add(foot, mul(v, 0.9)); undo();
    }
  });
}
const SWING: KickShape['arms'] = { front: [-0.16, 0.62, 0.34], back: [0.4, 0.02, -0.16] };

defineMove('low kick', {
  styles: STYLE, words: ['leg kick', 'kicks the thigh', 'chops the leg', 'thai low kick'], kind: 'kick', distance: 0.78, frames: { wind: 11, recover: 11 }, zone: 'legs', direction: [-0.8, -0.25, 0.5], power: 0.5, often: 2, needs: 0.17, answers: { hit: ['buckles', 'buckles', 'trip'], avoid: ['shin check', 'back', 'hop'] },
  contact: (a, b, h) => thighSpot(b, h, dirTo(a, b, h), a.m),
  // The hip turns over before the leg comes, and the whole leg falls into the thigh from above.
  perform: shin({ foot: 'back', strike: 4, hold: 2, wind: { hip: 0.1, lean: 0.02, h: -0.04, sway: -0.08, twist: -0.1 }, land: { hip: 1.15, lean: -0.1, h: -0.03, sway: -0.3, shiftF: 0.08, twist: -0.55 }, chamber: [0.3, -0.24, 0.02], knee: [1, 0.45, 0.6], kneeLand: [0.8, 0.8, 0.6], toes: [0.7, -0.3, 0.45], turn: -1.1, rise: 0.4, by: [0.36, 0.1, -0.16], through: [-0.2, -0.05, 0.02], arms: SWING, down: 0.1 }, 0.15),
});
defineMove('body kick', {
  styles: STYLE, words: ['middle kick', 'shin to the ribs', 'thai kick', 'kick to the ribs'], kind: 'kick', distance: 0.76, frames: { wind: 13, recover: 13 }, zone: 'body', direction: [-0.8, 0.1, 0.55], power: 0.72, often: 1.6, needs: 0.2, answers: { hit: ['fold', 'stagger', 'fly'], avoid: ['shin check', 'block', 'back', 'catches the leg'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.5, 0.02, 0.8 * a.m),
  perform: shin({ foot: 'back', strike: 4, hold: 3, wind: { hip: 0.1, lean: -0.05, h: -0.03, sway: -0.12 }, land: { hip: 1.3, lean: -0.3, h: 0.03, sway: -0.42, shiftF: 0.1, twist: -0.7 }, chamber: [0.28, -0.1, 0.08], knee: [1, 0.5, 0.5], kneeLand: [0.6, 1, 0.5], toes: [0.78, 0.1, 0.5], turn: -1.25, rise: 0.55, by: [0.36, -0.06, -0.16], through: [-0.2, 0.0, 0.03], arms: SWING, down: 0.14 }),
});
defineMove('teep', {
  styles: STYLE, words: ['foot jab', 'thai push kick', 'front foot push', 'keeps him away'], kind: 'kick', distance: 1.0, frames: { wind: 10, recover: 10 }, zone: 'body', direction: [0, 0.12, 1], power: 0.45, often: 1.4, part: 'open', needs: 0.12, answers: { hit: ['stagger', 'fold', 'down'], avoid: ['back', 'sidestep', 'block', 'catches the leg'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.34, 0.02),
  // The knee comes up first, then the hip pushes, and the body leans away from it.
  perform: arriving(kick({ foot: 'front', strike: 3.4, hold: 4, wind: { hip: -0.2, lean: -0.05, h: 0.0, twist: 0.1 }, land: { hip: -0.55, lean: -0.42, h: 0.02, shiftF: 0.16, twist: 0.3 }, chamber: [0.02, -0.08, 0.26], knee: [0.15, 0.9, 1], kneeLand: [0.1, 1, 0.4], toes: [0.3, 0.95, 0], turn: 0.7, rise: 0.35, through: [0, 0, 0.12], arms: { front: [-0.26, 0.4, 0.2], back: [0.2, 0.6, 0.26] }, down: 0.16 })),
});
/** Bone on bone: he turns about himself with the arm folded, the eyes first, and the elbow comes round with everything behind it. */
defineMove('spinning elbow', {
  styles: STYLE, words: ['spinning back elbow', 'turning elbow', 'elbow out of the turn'], kind: 'punch', distance: 0.7, frames: { wind: 16, recover: 13 }, zone: 'head', direction: [-0.85, 0, 0.5], power: 0.82, part: 'end', often: 0.4, needs: 0.45, asWritten: true, answers: { hit: ['spin', 'down', 'late knees', 'fly'], avoid: ['duck', 'weave', 'back', 'block'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.85 * a.m, 0.18),
  perform: arriving((a, b, t, c) => {
    const W = c.hit - t; const m = a.m; const hip = a.build.hip; const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const go = t + W * 0.3;
    const undo = a.mark(); let gap = c.gap;
    const body = () => {
      const r = b.rootAt(c.hit); const to: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      a.key('alive', t, t + 3, 0).go(t, c.hit, to, 'fall');
      // The front foot steps across, then both turn on their balls: to the left for a left lead, the back comes to the other one for a moment.
      a.key('yaw', t, go, yaw - 0.2 * m).key('yaw', go, c.hit, yaw + Math.PI * 2 * m, 'fall').key('yaw', c.hit + 1, c.hit + 1.01, yaw, 'linear');
      const cross = ahead([to[0], 0, to[1]], c.dir, -0.02); const R = mul(rightOfDir(c.dir), m);
      a.step('front', t, go + 1, [cross[0] + R[0] * 0.1 + c.dir[0] * 0.1, cross[1] + R[2] * 0.1 + c.dir[2] * 0.1], yaw + 0.7 * m, { height: 0.05 });
      for (let i = 1; i <= 3; i++) a.pivot('front', go + 1 + ((c.hit - go - 1) * (i - 1)) / 3, go + 1 + ((c.hit - go - 1) * i) / 3, yaw + (Math.PI * 2 * (i / 3) ** 1.6 - 0.3) * m, 0.6);
      const e = spot(a, 'back', to, yaw); a.step('back', go + (c.hit - go) * 0.35, c.hit - 0.6, e.at, yaw + Math.PI * 2 * m - 0.6 * m, { height: 0.07, heel: 0.8 });
      a.set(t, go, { hip: -0.8, twist: -0.3, lean: 0.1, h: hip - 0.12, sway: 0 }, 'inOut').set(go, c.hit - 3, { hip: -0.5, twist: -0.35, lean: 0.08, h: hip - 0.08 }).set(c.hit - 3, c.hit, { hip: 0.35, twist: 0.6, lean: 0.12, shiftF: 0.06, h: hip - 0.03 }, 'in');
      // The head runs before the body: it leaves last and arrives first.
      a.key('look', go, go + 2, 0).key('look', c.hit - 5, c.hit - 2, 1).pulse('headYaw', go + 1, 0.8, 3, 2, 5);
    };
    const R = mul(rightOfDir(c.dir), m);
    let aside: Vec3 = [0, 0, 0];
    const arms = () => { a.hand('back', t, go + 2, { right: 0.06, up: 0.5, forward: 0.2 }, { elbow: [1, 0.3, 0.1] }).hand('front', t, c.hit - 2, { right: -0.12, up: 0.56, forward: 0.24 }, { elbow: [0.5, -1, 0] });
    a.hand('back', c.hit - 4, c.hit, add(add(c.at, aside), add(mul(R, -0.1), mul(c.dir, 0.02))), { ease: 'in', elbow: [1, 0.4, 0.6] }).hand('back', c.hit, c.hit + 3, add(c.at, add(mul(R, -0.32), mul(c.dir, -0.06))), { ease: 'out', elbow: [1, 0.4, 0.6] }); };
    // The bone just behind the elbow has to arrive, whatever arms he has: tried nearer and nearer, and the best one is kept.
    const go2 = (): Vec3 => { undo(); body(); arms(); const over = (a.build.head + b.build.head) * 1.03 - Math.hypot(...sub(a.headAt(c.hit), b.headAt(c.hit))); if (over > 0) a.pulse('neckF', c.hit - 2.2, -Math.min(0.6, over * 2.4), 2.2, 3, 7, 'inOut').pulse('lean', c.hit - 2.2, -Math.min(0.2, over * 0.6), 2.2, 3, 7, 'inOut'); const q = a.look(c.hit); const l = a.side('back', c.hit) === 'R' ? q.armR : q.armL; return sub(c.at, add(mul(l.mid, 0.5), mul(l.end, 0.5))); };
    let best = { far: 9, gap, aside };
    for (let i = 0; i < 10; i++) { const v = go2(); const far = Math.hypot(...v); if (far < best.far) best = { far, gap, aside }; if (far < 0.012) break; const miss = dot(v, c.dir); gap = clamp(gap - miss * 0.6, 0.46, 1.1); aside = add(aside, mul(sub(v, mul(c.dir, miss)), 0.7)); }
    ({ gap, aside } = best); go2();
    const e = ahead(a.rootAt(c.hit), c.dir, -0.16); a.go(c.hit + 3, c.hit + 12, e);
    guard(a, c.hit + 4, c.hit + 14); plant(a, c.hit + 4, 9, { at: e, yaw });
    return { at: c.at, end: c.hit + 12 };
  }),
});

/** The knee on the frame of the hit: the joint of the knee at `c.at`, the shin folded back under it. */
const kneeAt = (a: Fighter, at: (f: number) => Vec3, dir: Vec3) => (f: number): FootAt => {
  const k = a.bones(f); const s = a.side('back', f) === 'R' ? 1 : -1; const joint = add(k.hips, mul(k.pelvis.r, s * a.build.waist * 0.45)); const to = norm(sub(at(f), joint));
  const d = norm(add(mul(UP, -1), mul(dir, -0.15)));
  return { p: add(add(add(joint, mul(to, a.build.leg)), add(mul(UP, -a.build.leg * 0.74), mul(dir, -a.build.leg * 0.62))), mul(d, a.build.foot)), d, g: 0 };
};
defineMove('long knee', {
  styles: STYLE, words: ['straight knee', 'thai knee', 'knee to the belly', 'steps in with the knee'], kind: 'kick', distance: 0.52, frames: { wind: 12, recover: 11 }, zone: 'body', direction: [0, 0.45, 0.9], power: 0.62, often: 1, needs: 0.12, asWritten: true, answers: { hit: ['fold', 'fold', 'down'], avoid: ['back', 'sidestep', 'block'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.3, 0.02),
  perform: arriving((a, b, t, c) => {
    const hip = a.build.hip; const undo = a.mark(); const W = c.hit - t; const yaw = near(a.value('yaw', t), yawOf(c.dir)); let up = 0;
    // The hip goes through, the trunk leans away from it, both hands come down past the thigh as if they pulled him onto it.
    for (let i = 0, gap = c.gap; i < 9; i++) {
      undo(); lunge(a, b, t, { ...c, gap }, { stay: 'back' });
      a.key('alive', t, t + 3, 0).set(t, t + W * 0.7, { hip: -0.45, lean: 0.06, h: hip - 0.1, twist: 0 }, 'out').set(t + W * 0.7, c.hit, { hip: 0.4, lean: -0.42, h: hip + 0.03 + up, shiftF: 0.18 }, 'in');
      a.foot('back', c.hit - 5, c.hit - 2, a.legAt('back', 0.08, -0.46, 0.0, [0, -0.9, -0.2]), { ease: 'inOut', knee: [0, 0.4, 1] }).foot('back', c.hit - 2, c.hit, kneeAt(a, () => c.at, c.dir), { ease: 'fall', knee: [0, 0.6, 1] });
      const v = sub(c.at, kneeOf(a, c.hit)); const miss = dot(v, c.dir); if (Math.abs(miss) < 0.012) break; gap = clamp(gap - miss * 0.9, 0.3, 1.1);
    }
    a.pivot('front', c.hit - 4, c.hit, yaw, 0.55);
    for (const h of HALVES) a.hand(h, t, c.hit - 4, { right: side(h) * 0.2, up: 0.66, forward: 0.42 }, { ease: 'out', elbow: [0.6, -1, 0] }).hand(h, c.hit - 3, c.hit + 1, { right: side(h) * 0.3, up: 0.2, forward: 0.1 }, { ease: 'in', elbow: [0.8, -0.4, -0.5] });
    const met = kneeOf(a, c.hit);
    // Taken back bent, and put down where it came from.
    a.foot('back', c.hit + 2, c.hit + 6, a.legAt('back', 0.08, -0.44, 0.1, [0, -0.7, 0.6]), { knee: [0.1, 0.4, 1] }); const e = spot(a, 'back', at2(a.rootAt(c.hit + 1)), yaw); a.step('back', c.hit + 6, c.hit + 10, e.at, e.yaw, { heel: e.heel, height: 0.02 });
    guard(a, c.hit + 3, c.hit + 12);
    return { at: add(mul(c.at, 0.2), mul(met, 0.8)), end: c.hit + 11 };
  }),
});
defineMove('flying knee', {
  styles: STYLE, words: ['jumping knee', 'leaps with the knee', 'knee out of the air'], kind: 'kick', distance: 0.5, start: 1.8, frames: { wind: 20, recover: 17 }, zone: 'chin', direction: [0, 0.55, 0.85], power: 0.95, part: 'end', often: 0.4, needs: 0.45, answers: { hit: ['fly', 'fly', 'late knees'], avoid: ['sidestep', 'roll', 'back'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, b.bones(h).lean > 0.38 ? 0.15 : 0.72, 0.035),
  perform: (a, b, t, c) => {
    const W = c.hit - t; const r = b.rootAt(c.hit); const yaw = near(a.value('yaw', t), yawOf(c.dir)); const hip = a.build.hip; const undo = a.mark();
    const off = c.hit - 7; const land = c.hit + 9; const T = land - off; const p = a.rootAt(t); let gap = c.gap; let away = 0.42; let top = c.at[1] - a.actor.groundAt(r[0], r[2]) - a.build.leg * 0.42;
    const foot = (h: Half, k: number): [number, number] => { const q = ahead(p, c.dir, k); const s = (a.side(h) === 'R' ? 1 : -1) * 0.07; return [q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s]; };
    const go = () => {
      const far = Math.hypot(r[0] - p[0], r[2] - p[2]); const jump = Math.max(0.08, far - gap - 0.42);
      a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.3, yaw).go(t, off, ahead(p, c.dir, jump), 'fall');
      a.set(t, off - 3, { lean: 0.38, hip: 0, twist: 0, h: hip - 0.1 }).set(off - 3, off, { h: hip - 0.17, lean: 0.16 });
      a.step('back', t, t + (off - t) * 0.5, foot('back', jump * 0.6), yaw, { height: 0.1, heel: 0.3 }).step('front', t + (off - t) * 0.45, off - 1, foot('front', jump + 0.1), yaw, { height: 0.1, heel: 0.5 });
      const on = ahead(r, c.dir, -gap); const past = c.missed && c.answer === 'sidestep'; const stop = ahead(r, c.dir, past ? 0.55 : c.missed ? -gap + 0.02 : -gap - 0.16);
      if (past) { const R = rightOfDir(c.dir); const aside = a.view[0] * R[0] + a.view[2] * R[2] >= 0 ? -0.34 : 0.34; stop[0] += R[0] * aside; stop[1] += R[2] * aside; }
      a.go(off, c.hit, on, 'linear').go(c.hit, land, stop, 'out');
      // Up over the standing leg: highest just after the hit.
      const y0 = hip - 0.17; const y1 = hip * 0.72; const u1 = c.hit - off; const g = (top - lerp(y0, y1, u1 / T)) / (0.5 * u1 * (T - u1));
      a.key('h', off, off + 0.01, (f) => { const u = clamp(f - off, 0, T); return lerp(y0, y1, u / T) + (g / 2) * u * (T - u); }, 'linear');
      a.set(off, c.hit - 3, { lean: -0.12, hip: -0.5 }).set(c.hit - 3, c.hit, { lean: -away, hip: 0.3, shiftF: 0.16 }, 'in');
      a.foot('back', off, c.hit - 3, a.legAt('back', 0.07, -0.44, -0.06, [0, -0.9, -0.3]), { ease: 'inOut', knee: [0, 0.4, 1] }).foot('back', c.hit - 3, c.hit, kneeAt(a, () => c.at, c.dir), { ease: 'fall', knee: [0, 0.6, 1] }).foot('front', off, off + 5, a.legAt('front', 0.06, -0.62, -0.12, [0, -1, 0.1]), { ease: 'out', knee: [0.2, 0, 1] });
    };
    // Nearer or further, higher or lower, until the knee is under the chin.
    for (let i = 0; i < 12; i++) { undo(); go(); const v = sub(c.at, kneeOf(a, c.hit)); const ahead0 = dot(v, c.dir); const over = overlap(a, b, c.hit); if (over > 0.015 && away < 0.8 && !c.missed) { away = Math.min(0.8, away + over * 1.5 + 0.02); } else if (Math.abs(ahead0) < 0.012 && Math.abs(v[1]) < 0.012) break; gap = clamp(gap - ahead0 * 0.9, 0.3, 1); top = clamp(top + v[1] * 0.9, hip * 0.9, hip + 0.75); }
    // Both hands behind the head: it is pulled down onto the knee.
    const neck = (f: number, h: Half): Vec3 => { const s = a.side(h, f) === 'R' ? 1 : -1; return add(b.headAt(Math.min(f, c.hit + 1)), add(mul(rightOfDir(c.dir), s * b.build.head * 0.86), add(mul(c.dir, b.build.head * 0.1), [0, 0.1, 0]))); };
    for (const h of HALVES) { a.hand(h, t, off - 1, { right: side(h) * 0.24, up: 0.12, forward: -0.2 }); if (c.missed) a.hand(h, off, c.hit, { right: side(h) * 0.26, up: 0.62, forward: 0.3 }, { ease: 'out' }); else a.hand(h, off, c.hit - 2, (f) => neck(f, h), { ease: 'inOut', elbow: [1, -0.2, 0.2] }).hand(h, c.hit, c.hit + 5, { right: side(h) * 0.34, up: 0.36, forward: 0.1 }, { ease: 'out' }); }
    const met = kneeOf(a, c.hit);
    a.foot('back', c.hit + 1, land - 2, a.legAt('back', 0.08, -0.4, 0.14, [0, -0.7, 0.7]), { knee: [0.1, 0.4, 1] });
    const e = a.rootAt(land); HALVES.forEach((h, i) => { const s = spot(a, h, at2(e), yaw, 1.1); a.foot(h, land - 6 + i * 2, land + i, a.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'inOut' }); });
    a.set(land, land + 3, { h: hip * 0.72, lean: 0.34, hip: -0.1, shiftF: 0 }, 'out');
    guard(a, land + 4, land + 13); plant(a, land + 5, 9, { at: at2(e), yaw });
    return { at: add(mul(c.at, 0.2), mul(met, 0.8)), end: land + 11 };
  },
});

/** Forearms on the neck, heads side by side, three knees, and he is thrown aside. */
defineMove('clinch knees', {
  styles: STYLE, words: ['clinch', 'clinch and knees', 'grabs the neck', 'plum', 'knees from the clinch'], kind: 'kick', holds: true, distance: 0.5, frames: { wind: 13, recover: 50 }, zone: 'body', direction: [0, 0.4, 1], power: 0.8, part: 'end', often: 0.5, needs: 0.33, answers: { hit: ['down'], avoid: ['back', 'sidestep', 'duck'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.9 * a.m, -0.1),
  perform: (a, b, t, c) => {
    const H = c.hit; const m = a.m; const hip = a.build.hip; const R = rightOfDir(c.dir); const v = R[0] * a.view[0] + R[2] * a.view[2] >= 0 ? 1 : -1;
    // Hands go in from both sides and close behind the head.
    const highest = a.actor.groundAt(at2(b.rootAt(H))[0], at2(b.rootAt(H))[1]) + hip - 0.06 + a.build.shoulder + a.build.arm * 1.2;
    // A child does not reach the neck of a giant: he hangs on to whatever is at his height.
    const hangs = b.headAt(H)[1] - b.build.head * 0.42 > highest;
    const grip = (f: number, h: Half): Vec3 => { const s = a.side(h, f) === 'R' ? 1 : -1; const q = b.bones(f); if (hangs) { const up = clamp((highest - 0.12 - q.hips[1]) / b.build.torso, 0.05, 0.9); return add(b.bodyAt(f, up), add(mul(R, s * b.build.waist * 1.02), mul(c.dir, -0.03))); } return add(q.headBase, add(mul(R, s * b.build.head * lerp(0.55, 0.7, smooth((f - H) / 6))), add(mul(c.dir, b.build.head * lerp(-0.72, 0.62, smooth((f - H) / 6))), mul(q.neck, -b.build.head * 0.42)))); };
    const undo = a.mark();
    // As near as his arms need it.
    for (let i = 0, gap = c.missed ? 0.7 : 0.62; i < 6; i++) {
      undo(); lunge(a, b, t, { ...c, gap }, { wide: 1.1 });
      a.key('alive', t, t + 3, 0).set(t, H - 3, { hip: -0.15, twist: 0, lean: 0.02, h: hip - 0.06 }).set(H - 3, H, { lean: 0.12 });
      for (const h of HALVES) a.hand(h, t, H - 4, { right: side(h) * 0.34, up: 0.62, forward: 0.3 }).hand(h, H - 4, H, (f) => grip(f, h), { ease: 'in', elbow: [0.8, -0.8, 0.3] });
      const miss = Math.max(...HALVES.map((h) => Math.hypot(...sub(grip(H, h), a.shoulder(H, h))))) - a.reach; if (c.missed || miss < 0.005) break; gap = Math.max(hangs ? 0.26 : 0.4, gap - miss - 0.01);
    }
    if (c.missed) { a.hand('front', H - 4, H + 1, { right: 0.02, up: 0.55, forward: 0.4 }).hand('back', H - 4, H + 1, { right: -0.02, up: 0.5, forward: 0.38 }); guard(a, H + 3, H + 12); return { end: H + 11 }; }
    const EVERY = 12; const N = 3; const first = H + 11; const last = first + (N - 1) * EVERY; const out = last + 9; const [backA, backB] = [a.mark(), b.mark()];
    const belly = (f: number): Vec3 => add(b.bodyAt(f, clamp(0.26 - (b.build.hip - a.build.hip) * 1.1, -0.15, 0.3)), mul(c.dir, -b.build.depth * 1.05));
    const hold = (D: number): { hits: NonNullable<Performed['hits']>; miss: number } => {
    b.cut(H); b.face('shock', H, 1.2);
    // Nose beside ear: he to the viewer, the other one behind.
    const p = a.rootAt(H); const q = ahead(p, c.dir, D); const yb = b.value('yaw', H); const away = (k: number, x: number): [number, number] => [q[0] + c.dir[0] * k + R[0] * x, q[1] + c.dir[2] * k + R[2] * x];
    a.set(H, H + 6, { sway: -0.3 * v * m, neckR: -0.12 * v * m, lean: 0.12, h: hip - 0.05, hip: 0, twist: 0, look: 0.3 });
    // The one who is held stands bent, his head at the breast of the other.
    b.key('alive', H, H + 2, 0).go(H, H + 6, away(0, 0)).set(H, H + 6, { lean: hangs ? 0.05 : 0.42, sway: (hangs ? 0.1 : 0.34) * (dot(b.bones(H).body.r, R) > 0 ? 1 : -1) * v * b.m, hip: 0, twist: 0, h: b.build.hip - 0.08, neckF: 0.12, headPitch: 0.3, look: 0 });
    plant(b, H + 1, 7, { at: away(0, 0), yaw: yb, first: 'back', wide: 1.15 });
    for (const h of HALVES) b.hand(h, H, H + 6, (f) => { const k = a.bones(f); const s = b.side(h, f) === 'R' ? -1 : 1; return add(k.hips, add(mul(k.trunk.u, 0.22), mul(R, s * a.build.waist * 1.05))); }, { elbow: [1, -0.4, 0] });
    const hits: NonNullable<Performed['hits']> = [];
    const home = spot(a, 'back', at2(p), a.value('yaw', H), 1.1);
    for (let i = 0; i < N; i++) {
      const f = first + i * EVERY; const k = i === N - 1 ? 1.35 : 1;
      a.set(f - 6, f - 3, { h: hip - 0.1, lean: 0.2 }).set(f - 3, f, { h: hip + 0.02, lean: -0.1, hip: 0.35, shiftF: 0.045 }, 'in').set(f + 2, f + 6, { h: hip - 0.05, lean: 0.12, hip: 0, shiftF: 0 });
      a.foot('back', f - 5, f, kneeAt(a, belly, c.dir), { ease: 'fall', knee: [0, 0.5, 1] }).foot('back', f + 1, f + 6, a.stand(home.at[0], home.at[1], home.yaw, 0.6), { ease: 'inOut', knee: [0.1, 0.4, 1] });
      a.pivot('front', f - 3, f, a.value('yaw', H), 0.6).pivot('front', f + 2, f + 5, a.value('yaw', H), 0);
      // Lifted off his heels by each one.
      b.pulse('lean', f, 0.2 * k, 2, 1, 7).pulse('h', f, 0.05 * k, 2, 0, 5).pulse('shiftF', f, -0.09 * k, 2, 1, 7).pulse('squash', f, -0.05 * k, 1.5, 0, 5).face(OUCH, f, 1).face('worried', f + 7, 0);
      hits.push({ frame: f, at: add(mul(belly(f), 0.25), mul(kneeOf(a, f), 0.75)), dir: norm(add(c.dir, [0, 0.7, 0])), power: i === N - 1 ? 0.75 : 0.5, kind: 'kick', by: a.name, on: b.name });
    }
    return { hits, miss: dot(sub(belly(first), kneeOf(a, first)), c.dir) };
    };
    // He is drawn so near that the knee is in the belly, whoever of them is taller.
    let near1 = 0.5; let { hits, miss } = hold(near1);
    for (let i = 0; i < 4 && Math.abs(miss) > 0.01; i++) { backA(); backB(); near1 = clamp(near1 - miss * 0.95, 0.34, 0.75); ({ hits, miss } = hold(near1)); }
    // Drawn figures are flat cards: the arms on the neck lie before him all the time, and never change places.
    a.layer(H - 4, out + 8, 0.28);
    headsRoom(a, b, H + 2, out - 1); for (const x of hits) x.at = add(mul(belly(x.frame), 0.25), mul(kneeOf(a, x.frame), 0.75));
    // One step back with the hip, and he lies where he stood.
    a.set(out - 5, out, { twist: 0.6 * v, lean: 0.05, h: hip - 0.1 }, 'in').set(out + 1, out + 9, { sway: 0, neckR: 0 });
    for (const h of HALVES) a.hand(h, out - 1, out + 5, { right: side(h) * 0.26, up: 0.34, forward: 0.4 }, { ease: 'out' });
    b.cut(out); b.face('dizzy', out + 2, 1);
    const r = topple(b, out, c.dir, { frames: 17, driven: true, power: 0.5, by: a.name });
    a.key('look', out, out + 5, 1); guard(a, out + 7, out + 18); plant(a, out + 6, 10, { yaw: a.value('yaw', H) });
    return { at: grip(H, 'back'), end: out + 15, free: r.still, hits: [...hits, ...r.hits] };
  },
});

// ---------------------------------------------------------------- answers
/** The leg that was kicked gives way under him; he hops off it, holds it, and stands lighter on it. */
defineAnswer('buckles', { words: ['leg gives way', 'the leg buckles', 'limps'], perform: (b, a, hit) => {
  const t = hit.frame; const k = 0.7 + hit.power * 0.6; const d = flat(hit.dir); const yaw = b.value('yaw', t);
  b.cut(t);
  const q = b.bones(t).body; const way = Math.sign(dot(hit.dir, q.r)) * b.m || 1; const p = b.rootAt(t);
  const f = b.footAt('front', t).p;
  // The foot is pushed off its place, the knee folds in, the hip drops after it and the trunk goes over the leg.
  b.foot('front', t, t + 4, { p: add(f, add(mul(d, 0.14 * k), [0, 0.03, 0])), d: norm(add(mul(q.f, 1), [0, -0.5, 0])), g: 0 }, { ease: 'out', knee: [-0.6, 0, 1] });
  b.set(t, t + 4, { h: b.build.hip - 0.17 * k, sway: 0.3 * way * k, lean: 0.36 * k, hip: -0.1, twist: -0.2 * way, alive: 0, headPitch: 0.25, look: 0.4 }, 'out');
  b.go(t, t + 6, [p[0] + d[0] * 0.12 * k, p[2] + d[2] * 0.12 * k], 'out');
  b.hand('front', t + 1, t + 6, (x) => { const c = b.bones(x); return add(c.hips, add(mul(c.pelvis.f, 0.16), add(mul(c.pelvis.r, side('front') * b.mAt(x) * 0.09), [0, -0.1, 0]))); }, { ease: 'out', elbow: [0.9, 0, -0.4] }).hand('back', t, t + 5, { right: 0.4, up: 0.42, forward: 0.06 }, { ease: 'out' });
  b.face(OUCH, t, 1.3).face('worried', t + 12, 0).face('angry', t + 26, 0);
  // Two hops on the good leg, then the sore one is put down carefully.
  const away = dirTo(a, b, t); const e: [number, number] = [p[0] + d[0] * 0.12 * k + away[0] * 0.24, p[2] + d[2] * 0.12 * k + away[2] * 0.24];
  for (const i of [0, 1]) { const f0 = t + 7 + i * 6; const w = (i + 1) / 2; const c0: [number, number] = [lerp(p[0] + d[0] * 0.12 * k, e[0], w), lerp(p[2] + d[2] * 0.12 * k, e[1], w)]; const s = spot(b, 'back', c0, yaw); b.step('back', f0, f0 + 5, s.at, s.yaw, { height: 0.05 }).go(f0, f0 + 5, c0).pulse('h', f0, 0.05, 2.5, 0, 3); }
  b.foot('front', t + 6, t + 11, b.legAt('front', 0.06, -0.52, 0.12, [0, -0.6, 0.8]), { knee: [0.1, 0.3, 1] });
  b.set(t + 8, t + 18, { h: b.build.hip - 0.07, sway: 0.1 * way, lean: 0.2 });
  const s = spot(b, 'front', e, yaw); b.step('front', t + 17, t + 22, s.at, s.yaw, { height: 0.04, heel: 0.5 });
  guard(b, t + 18, t + 28);
  return { free: t + 23, open: t + 10 };
} });
defineAnswer('shin check', { avoids: true, own: true, kind: 'block', time: 4, needs: 0.25, words: ['checks the kick', 'lifts the shin', 'checks with the shin'], against: (m) => m.kind === 'kick' && !m.with && !m.holds && !m.start && (m.zone === 'legs' || m.zone === 'body') && m.direction[1] > -0.8,
  meet: (b, a, at, _d, h) => { const to = dirTo(a, b, h); const low = at[1] - b.actor.groundAt(at[0], at[2]) < 0.62; return add([at[0], b.actor.groundAt(at[0], at[2]) + (low ? 0.5 : 0.72) * (b.build.leg / 0.345), at[2]], mul(to, low ? -0.17 : -0.2)); },
  perform: (b, a, hit) => {
    const h = hit.frame; const t = Math.max(h - 5, b.start); const p = b.rootAt(h); const yaw = b.value('yaw', h); const to = dirTo(a, b, h); const R = rightOfDir(to);
    b.cut(t);
    b.go(t, h, at2(p));
    // On one leg, the knee outside the elbow, toes up: a wall from the hip to the foot.
    const s = spot(b, 'back', ahead(p, to, -0.04), yaw); b.step('back', t, h - 1, s.at, s.yaw, { height: 0.015, heel: 0.15 });
    b.set(t, h - 1, { h: b.build.hip + 0.005, lean: -0.1, hip: -0.1, twist: 0.1, sway: 0, shiftF: -0.05, alive: 0 }, 'out');
    // The shin stands so that the kick meets its middle.
    const lean = norm(add(UP, mul(to, -0.18))); const L = b.build.leg; const mid = add(hit.at, mul(to, 0.03)); const ankle = add(mid, mul(lean, -L * 0.5)); const toes = norm(add(mul(to, -1), [0, 0.35, 0]));
    const foot: FootAt = { p: add(ankle, mul(toes, b.build.foot)), d: toes, g: 0 };
    b.foot('front', t, h - 0.6, foot, { ease: 'out', knee: [0.5, 1, 0.8] });
    for (const q of HALVES) b.hand(q, t, h - 1, { right: side(q) * 0.2, up: 0.62, forward: 0.32 }, { ease: 'out', elbow: [0.8, -1, 0.3] });
    b.face('effort', t, 0.3).face('angry', h + 10, 0);
    const push = add(mul(flat(hit.dir), 0.05), mul(R, 0)); b.foot('front', h, h + 3, { ...foot, p: add(foot.p, push) }, { ease: 'out', knee: [0.5, 1, 0.8] }).pulse('sway', h, 0.05, 2, 0, 5).pulse('h', h, -0.02, 2, 0, 5);
    // The one who kicked has the pain: bone on bone.
    a.pulse('sway', h, -0.12, 2, 1, 7);
    const e = spot(b, 'front', at2(p), yaw); b.step('front', h + 3, h + 9, e.at, e.yaw, { height: 0.03, heel: e.heel });
    guard(b, h + 3, h + 10);
    return { free: h + 6 };
  } });
/**
 * Somebody has the leg of the other one at his hip from frame `h` on: that one hops on the other leg with rowing arms, until the standing leg is
 * swept away as well. `to` is the flat way from the one who hops to the one who holds. For a caught kick, and for a leg that was picked up.
 */
export function holdsLeg(b: Fighter, a: Fighter, h: number, leg: Half, to: Vec3, o: { hops?: number } = {}): Performed {
  const N = o.hops ?? 3; const cut = h + 5 + N * 5; const R = rightOfDir(to); const yaw = b.value('yaw', h); const stands: Half = leg === 'back' ? 'front' : 'back';
  // The hands go under and over the ankle, and keep it at the hip.
  const f0 = a.footAt(leg, h); const ankle = sub(f0.p, mul(f0.d, a.build.foot)); const held = (f: number): Vec3 => { const c = b.bones(f); const w = smooth((f - h - 2) / 8); const goal = add(add(c.hips, [0, 0.2, 0]), add(mul(to, -0.27), mul(R, 0.1 * a.m))); const at = [0, 1, 2].map((i) => lerp(ankle[i], goal[i], w)) as Vec3;
    // Never further from his hip than the leg is long: the hands go where the foot can be.
    const k = a.bones(f); const joint = add(k.hips, mul(k.pelvis.r, (a.side(leg, f) === 'R' ? 1 : -1) * a.build.waist * 0.45)); const near2 = (p0: Vec3, from: Vec3, most: number): Vec3 => { const v = sub(p0, from); const l = Math.hypot(...v); return l > most ? add(from, mul(v, most / l)) : p0; };
    const far1 = [b.shoulder(f, 'front'), b.shoulder(f, 'back')]; let q = near2(at, joint, a.build.leg * 1.99); for (const x of far1) q = near2(q, x, b.build.arm * 1.96); return near2(q, joint, a.build.leg * 1.99); };
  for (const [q, y] of [['front', 0.045], ['back', -0.045]] as const) b.hand(q, h, h + 1, (f) => add(held(f), add([0, y, 0], mul(to, 0.02))), { ease: 'linear', elbow: [0.7, -0.7, 0] });
  a.cut(h); a.key('alive', h, h + 1, 0); a.layer(h - 5, cut + 24, -0.24);
  for (const x of [a, b]) x.key('solid', h - 2, h, 0);
  const toes = norm(add(mul(to, 0.35), [0, 0.95, 0]));
  a.foot(leg, h, h + 1, (f) => { const w = smooth((f - h) / 7); return { p: add(held(f), mul(norm(add(mul(f0.d, 1 - w), mul(toes, w))), a.build.foot)), d: norm(add(mul(f0.d, 1 - w), mul(toes, w))), g: 0 }; }, { ease: 'linear', knee: [0.1, 1, 0.5] });
  // He hops on the other leg, arms wide.
  const pa = a.rootAt(h); const ya = a.value('yaw', h); const st0 = a.footAt(stands, h).p; const under: [number, number] = [st0[0] * 0.7 + pa[0] * 0.3, st0[2] * 0.7 + pa[2] * 0.3];
  a.set(h, h + 6, { lean: -0.12, hip: 0, twist: 0, sway: 0, h: a.build.hip - 0.03, shiftF: 0, look: 1 }, 'out').go(h, h + 14, under);
  for (let i = 0; i < N; i++) { const g = h + 4 + i * 5; const c = ahead([under[0], 0, under[1]], to, i % 2 ? 0.05 : -0.03); a.step(stands, g, g + 4, [c[0], c[1]], ya, { height: 0.05 }).pulse('h', g, 0.045, 2, 0, 3).pulse('sway', g, i % 2 ? 0.16 : -0.16, 2, 0, 4); }
  HALVES.forEach((q, i) => a.hand(q, h, h + 5, (f) => { const c = a.bones(f); const w = (f - h) * 0.8 + i * 3; const s = a.side(q, f) === 'R' ? 1 : -1; return add(a.shoulder(f, q), add(mul(c.trunk.r, s * 0.38), add(mul(c.trunk.u, 0.1 + 0.2 * Math.sin(w)), mul(c.trunk.f, 0.1 + 0.1 * Math.cos(w))))); }, { ease: 'out' }));
  a.face('shock', h + 1, 1.4); b.face('smug', h + 4, 0.4);
  // One step in, the foot behind the standing leg, and it is gone.
  const st = a.footAt(stands, cut).p; const at: [number, number] = [st[0] + to[0] * 0.04, st[2] + to[2] * 0.04]; const D1 = clamp(b.build.leg * 1.54, 0.3, 0.6); const near1: [number, number] = [at[0] + to[0] * D1, at[1] + to[2] * D1];
  b.step('front', h + 8, h + 14, [near1[0] + R[0] * 0.05, near1[1] + R[2] * 0.05], yaw, { height: 0.05 }).go(h + 8, cut - 2, near1);
  b.foot('back', cut - 6, cut - 2, { p: [at[0] + R[0] * 0.22, b.actor.groundAt(at[0], at[1]) + 0.07, at[1] + R[2] * 0.22], d: norm(add(mul(to, -0.6), [0, 0.3, 0])), g: 0 }, { ease: 'inOut' }).foot('back', cut - 2, cut + 3, { p: [at[0] - R[0] * 0.24, b.actor.groundAt(at[0], at[1]) + 0.09, at[1] - R[2] * 0.24], d: norm(add(mul(to, -0.4), add(mul(R, -0.6), [0, 0.3, 0]))), g: 0 }, { ease: 'linear' });
  b.set(cut - 6, cut, { lean: -0.12, h: b.build.hip - 0.06, twist: 0.4 }, 'inOut');
  a.set(cut - 9, cut, { lean: -0.32 });
  a.cut(cut); a.face('shock', cut, 1.6); const r = tripped(a, cut, to, { by: b.name, power: 0.6 }); a.face(OUCH, r.land, 1).face('dizzy', r.land + 12, 0);
  for (const x of [a, b]) x.key('solid', cut + 6, cut + 14, 1);
  for (const q of HALVES) b.hand(q, cut, cut + 5, { right: side(q) * 0.26, up: 0.3, forward: 0.28 }, { ease: 'out' });
  guard(b, cut + 5, cut + 15); const e = ahead([near1[0], 0, near1[1]], to, 0.42); plant(b, cut + 3, 10, { at: e, yaw, first: 'back' }); b.go(cut, cut + 9, e, 'out');
  return { free: cut + 14, end: r.still, hits: [{ frame: cut, at: b.footAt('back', cut).p, dir: R, power: 0.5, kind: 'kick', by: b.name, on: a.name }, ...r.hits] };
}
/** The kick arrives, and stays: under the arm. One step forward, the standing leg is taken, and he sits on the floor. */
defineAnswer('catches the leg', { avoids: true, own: true, holdsBoth: true, kind: 'block', time: 8, needs: 0.42, words: ['catches the kick', 'catch the leg', 'takes the leg', 'catches the foot'], against: (m) => m.kind === 'kick' && m.zone === 'body' && !m.with && !m.holds && !m.start,
  meet: (b, a, at, _d, h) => add(at, mul(dirTo(a, b, h), -0.05)),
  perform: (b, a, hit) => {
    const h = hit.frame; const t = Math.max(h - 5, b.start); const p = b.rootAt(h); const to = dirTo(a, b, h); const yaw = b.value('yaw', h);
    const leg: Half = a.footAt('back', h).g < a.footAt('front', h).g ? 'back' : 'front';
    b.cut(t); b.go(t, h, ahead(p, to, 0.03)); plant(b, t, 6, { at: ahead(p, to, 0.03), yaw, wide: 1.15, height: 0.02 });
    b.set(t, h, { lean: 0.12, hip: -0.1, twist: 0, h: b.build.hip - 0.1, sway: 0, alive: 0 }, 'out').pulse('shiftF', h, -0.08, 2, 1, 7);
    const f0 = a.footAt(leg, h); const ankle = sub(f0.p, mul(f0.d, a.build.foot));
    for (const [q, y] of [['front', 0.045], ['back', -0.045]] as const) b.hand(q, t, h, add(ankle, add([0, y, 0], mul(to, 0.02))), { ease: 'in', elbow: [0.7, -0.7, 0] });
    return holdsLeg(b, a, h, leg, to);
  } });

defineAct('marches', { words: ['marches forward', 'walks him down', 'presses forward'], perform: (f, o, t, n) => {
  // Upright and slow, the knee high, always forward: whoever looks at it goes back by himself.
  const steps = n ?? 3; const F = 13; const yaw = near(f.value('yaw', t), yawOf(dirTo(f, o, t))); let q = f.rootAt(t); let e = t; const d = dirTo(f, o, t); const D = Math.hypot(o.rootAt(t)[0] - q[0], o.rootAt(t)[2] - q[2]); const k = clamp((D - 1.05) / steps, 0, 0.24);
  for (let i = 0; i < steps; i++) { const to = ahead(q, d, k); const s = spot(f, 'front', to, yaw); f.go(e, e + F, to); f.foot('front', e, e + 4, f.legAt('front', 0.09, -0.36, 0.2, [0, -0.6, 0.8]), { knee: [0.2, 0.8, 1], ease: 'out' }).foot('front', e + 4, e + 8, f.stand(s.at[0], s.at[1], s.yaw, s.heel), { ease: 'in' }); const b = spot(f, 'back', to, yaw); f.step('back', e + 8, e + F, b.at, b.yaw, { height: 0.03 }); f.nudge('front', e, [0, 0.05, 0], 4, 0, 6).nudge('back', e + 7, [0, 0.05, 0], 3, 0, 4); q = [to[0], 0, to[1]]; e += F; }
  return e;
} });
defineStyle('muay thai', { stance: 'nak muay', gap: 1.5 });
