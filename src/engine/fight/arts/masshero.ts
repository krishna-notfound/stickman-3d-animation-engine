/**
 * The hero of South Indian mass cinema: he takes his time. He walks as if the street belonged to him, he puts his sleeve in order
 * while they surround him, he looks up once and nobody moves any more. Then one kick, and five fly.
 * `mass` is the old style and stays as it is; this is `mass hero`, for two people as a style or an art, and for a crowd `massFight()`.
 */
import type { Actor } from '../../actor.ts';
import { noteBout } from '../../gaze.ts';
import { add, clamp, mul, norm, rightOf, seeded, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { getUp, launch } from '../falls.ts';
import { answerOf, defineAct, defineAnswer, defineMove, defineStyle, doAct, moveOf, type Hit } from '../moves.ts';
import { Fighter, type Half, type Place } from '../rig.ts';
import { exchange, type Beat, type Best, type FightOptions, type Ring } from '../script.ts';
import type { Mob } from '../mob.ts';
import { ableOf, type Wish } from '../skill/able.ts';
import { defineArt } from '../skill/arts.ts';
import { flat, yawOf } from '../space.ts';
import { defineStance, guard, stanceOf } from '../stances.ts';
import { plant, shuffle, spot, travel } from '../steps.ts';
import { bodySpot, dirTo, headSpot, kick, punch } from '../strikes.ts';
import { ground, HALVES, near, reachable, reached, shoulderHigh, side, smooth } from './indian.ts';

/** Nothing raised, chest open, one foot a little ahead: he does not need a guard. */
defineStance('mass hero', { front: [-0.13, 0.12, -0.1, 0], back: [0.14, -0.08, 0.5, 0], low: 0.02, turn: 0.2, lean: -0.06, twist: 0, hands: { front: [-0.27, 0.0, 0.08], back: [0.27, 0.0, 0.04] }, elbows: { front: [1, -0.4, -0.5], back: [1, -0.4, -0.5] }, alive: 0.15 });

const alone = { styles: ['mass hero'] };
const thud = (f: Fighter, t: number, at: [number, number], power: number): Hit => ({ frame: Math.round(t), at: [at[0], f.actor.groundAt(at[0], at[1]) + 0.02, at[1]], dir: [0, 1, 0], power, kind: 'step', by: f.name });

// ---------------------------------------------------------------- alone
/**
 * Slow steps, one after the other, each of them set down like a stamp. Shoulders and arms roll against the legs, the head is low
 * and the eyes look out from under the brows. `F` is the length of a step in frames.
 */
export function massWalk(f: Fighter, t: number, to: [number, number], o: { F?: number; yaw?: number; dust?: number; still?: boolean } = {}): { end: number; hits: Hit[] } {
  const p = f.rootAt(t);
  const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
  if (D < 0.05) return { end: t, hits: [] };
  const F = o.F ?? 15;
  const stride = 0.44 * (f.build.leg / 0.345);
  const n = Math.max(2, Math.round(D / stride));
  const d: Vec3 = [(to[0] - p[0]) / D, 0, (to[1] - p[2]) / D];
  const yaw = near(f.value('yaw', t), yawOf(d));
  const end = t + n * F;
  const hits: Hit[] = [];
  f.stance = 'mass hero';
  f.key('alive', t, t + 4, 0).key('yaw', t, t + F * 0.7, yaw);
  f.set(t, t + F, { lean: -0.07, neckF: 0.16, h: f.build.hip - 0.015, hip: 0, shiftF: 0, shiftR: 0 });
  f.key('headPitch', t, t + F, 0.2);
  // The body waits a moment over every foot before it goes on.
  f.go(t, t + 0.01, (q) => { const u = clamp((q - t) / F, 0, n); const i = Math.floor(u); const w = i + (u - i) * 0.35 + 0.65 * smooth(u - i); return ground(p, d, (Math.min(n, w) / n) * D); }, 'linear');
  const first: Half = f.footAt('front', t).p[0] * d[0] + f.footAt('front', t).p[2] * d[2] <= f.footAt('back', t).p[0] * d[0] + f.footAt('back', t).p[2] * d[2] ? 'front' : 'back';
  for (let i = 0; i < n; i++) {
    const h: Half = i % 2 ? (first === 'front' ? 'back' : 'front') : first;
    const k = f.side(h) === 'R' ? 1 : -1;
    const [lift, land] = [t + i * F + F * 0.08, t + (i + 0.82) * F];
    const last = i >= n - 1;
    const q = last ? ground(to, d, h === 'front' ? 0.1 : -0.02, k * 0.13) : ground(p, d, ((i + 1.42) / n) * D, k * 0.085);
    f.step(h, lift, land, q, yaw - k * -0.12, { height: 0.075, ease: (u) => (u < 0.72 ? 0.9 * smooth(u / 0.72) : 0.9 + 0.1 * ((u - 0.72) / 0.28)) });
    hits.push(thud(f, land, q, o.dust ?? 0.3));
    // The shoulder of the other side comes along, the hips drop into the step.
    const s = side(h);
    f.key('twist', lift, land, s * -0.24).key('sway', lift, land, s * 0.05).pulse('h', land - 2, -0.028, 3, 1, 6, 'inOut');
    for (const g of HALVES) f.hand(g, lift, land + 1, { right: side(g) * 0.28, up: 0.02 + (g === h ? 0 : 0.05), forward: g === h ? -0.17 : 0.24 }, { elbow: [1, -0.4, -0.6] });
  }
  // The second foot closes, and he stands.
  if (o.still !== false) {
    const h: Half = n % 2 ? (first === 'front' ? 'back' : 'front') : first;
    const goal = near(yaw, o.yaw ?? yaw);
    const s = spot(f, h, to, goal);
    f.step(h, end - F * 0.1, end + F * 0.6, s.at, s.yaw, { height: 0.04 });
    const g = spot(f, h === 'front' ? 'back' : 'front', to, goal);
    f.step(h === 'front' ? 'back' : 'front', end + F * 0.6, end + F * 1.1, g.at, g.yaw, { height: 0.03 });
    f.key('yaw', end - 2, end + F * 0.8, goal);
    guard(f, end, end + F * 0.9);
    return { end: Math.round(end + F * 1.1), hits };
  }
  return { end, hits };
}
defineAct('slow walk', { ...alone, words: ['mass walk', 'walks slowly', 'walks in slowly', 'hero walk', 'mass entry'], enters: true, perform: (f, o, t, n) => {
  const d = dirTo(f, o, t);
  const p = f.rootAt(t);
  const far = Math.hypot(o.rootAt(t)[0] - p[0], o.rootAt(t)[2] - p[2]);
  return massWalk(f, t, ground(p, d, n ?? Math.max(0.45, far - 1.55)), { yaw: yawOf(d) });
} });
/** The head hangs, everybody waits. Then it comes up, slowly, and the eyes are the last thing to arrive. */
export function lookUp(f: Fighter, t: number, o: { hold?: number; frames?: number } = {}): { up: number; end: number } {
  const [down, hold, F] = [10, o.hold ?? 14, o.frames ?? 18];
  f.stance = 'mass hero';
  f.key('alive', t, t + 4, 0).set(t, t + down, { neckF: 0.34, headPitch: 0.62, look: 0, lean: 0.02, hip: 0, twist: 0, sway: 0 });
  guard(f, t, t + down, { only: 'hands' });
  plant(f, t, down);
  const up = t + down + hold;
  f.key('neckF', up, up + F, 0.02).key('headPitch', up, up + F, -0.06).key('look', up + F * 0.35, up + F, 1).key('lean', up, up + F, -0.07);
  f.face('bored', t, 0).face('angry', up + F * 0.7, 0.3);
  return { up: Math.round(up + F * 0.8), end: Math.round(up + F + 6) };
}
defineAct('looks up', { ...alone, words: ['raises his head', 'lifts the head', 'raises the eyes', 'mass look'], perform: (f, _o, t) => lookUp(f, t).end });
/** Rolls one sleeve up, three times round, without hurry. */
defineAct('rolls up the sleeve', { ...alone, words: ['rolls the sleeve', 'folds the sleeve', 'sleeve up', 'rolls up his sleeves'], perform: (f, _o, t) => {
  f.set(t, t + 9, { lean: -0.05, hip: 0, twist: 0, h: f.build.hip - 0.005, look: 0.15, alive: 0 });
  plant(f, t, 9);
  const k = (q: number) => f.mAt(q);
  const wrist = (q: number): Vec3 => { const c = f.bones(q); return add(add(c.hips, mul(c.trunk.u, 0.31)), add(mul(c.trunk.f, 0.36), mul(c.trunk.r, -0.1 * k(q)))); };
  f.hand('front', t, t + 9, wrist, { elbow: [1, -0.5, 0.1] });
  // Up along the forearm in three strokes, back a little between them.
  const along = (q: number) => { const u = clamp((q - t - 11) / 24, 0, 1) * 3; const i = Math.min(2, Math.floor(u)); return 0.14 + (i + smooth((u - i) * 1.4)) * 0.17 - 0.06 * Math.sin(clamp((u - i - 0.7) / 0.3, 0, 1) * Math.PI); };
  const elbow = (q: number): Vec3 => { const a = f.shoulder(q, 'front'); const w = wrist(q); const c = f.bones(q); const m = mul(add(a, w), 0.5); const l = Math.hypot(...sub(w, a)); const out = Math.sqrt(Math.max(0, f.build.arm ** 2 - (l / 2) ** 2)); return add(m, mul(norm(add(mul(c.trunk.r, -0.75 * k(q)), mul(c.trunk.u, -0.6))), out)); };
  f.hand('back', t + 2, t + 11, (q) => add(lerpV(wrist(q), elbow(q), along(q)), mul(f.bones(q).trunk.u, 0.045)), { elbow: [1, -0.3, 0] });
  f.pulse('headPitch', t + 4, 0.3, 7, 22, 9).pulse('headYaw', t + 4, 0.18, 7, 22, 9);
  f.face('bored', t + 2, 0.2);
  guard(f, t + 38, t + 49, { only: 'hands' });
  f.key('look', t + 36, t + 44, 1);
  return t + 46;
} });
const lerpV = (a: Vec3, b: Vec3, w: number): Vec3 => add(a, mul(sub(b, a), w));
/** A place at the face, in front of the eyes: right, up and forward in heads. */
const atFace = (f: Fighter, q: number, r: number, u: number, w: number): Vec3 => { const c = f.bones(q); const R = f.build.head; return add(c.headBase, add(mul(c.body.r, r * R * f.mAt(q)), add(mul(c.neck, u * R), mul(c.body.f, w * R)))); };
/** One hand at the shades, a small push, the chin comes up. Made for somebody who wears some; without any it is a hand at the brow. */
defineAct('straightens the shades', { ...alone, words: ['adjusts the shades', 'adjusts his shades', 'shades', 'sunglasses', 'straightens the glasses', 'pushes up the glasses'], perform: (f, _o, t) => {
  f.set(t, t + 9, { lean: -0.05, hip: 0, twist: 0, h: f.build.hip - 0.005, alive: 0, look: 0.35 });
  plant(f, t, 9);
  f.key('headPitch', t, t + 9, 0.24);
  f.hand('back', t, t + 11, (q) => atFace(f, q, 0.62, 0.14 + 0.09 * smooth((q - t - 14) / 5), 0.98), { ease: 'inOut', elbow: [0.9, -0.5, 0.2] }).hand('front', t, t + 10, { right: -0.27, up: 0, forward: 0.06 }, { elbow: [1, -0.3, -0.5] });
  f.key('headPitch', t + 14, t + 20, -0.12, 'out');
  f.face('bored', t + 3, 0);
  f.hand('back', t + 27, t + 38, { right: 0.27, up: 0, forward: 0.04 }, { elbow: [1, -0.4, -0.5] });
  f.key('headPitch', t + 30, t + 40, 0).key('look', t + 28, t + 36, 1);
  return t + 38;
} });
/** Two fingers at the end of the moustache, twice round, and one corner of the mouth goes up. */
defineAct('twirls the moustache', { ...alone, words: ['moustache', 'twirls his moustache', 'meesai'], perform: (f, _o, t) => {
  f.set(t, t + 9, { lean: -0.07, hip: 0, twist: 0, h: f.build.hip - 0.005, alive: 0 });
  plant(f, t, 9);
  f.hand('back', t, t + 11, (q) => { const w = q > t + 12 && q < t + 34 ? ((q - t - 12) / 11) * Math.PI * 2 : 0; return atFace(f, q, 0.42 + 0.05 * Math.sin(w), -0.36 + 0.06 * (1 - Math.cos(w)), 0.96); }, { elbow: [1, -0.5, 0] });
  f.hand('front', t, t + 11, (q) => { const c = f.bones(q); return add(c.hips, add(mul(c.body.r, -(f.build.waist + 0.05) * f.mAt(q)), add(mul(c.body.u, 0.05), mul(c.body.f, 0.03)))); }, { elbow: [1, 0.1, -0.4] });
  f.pulse('headRoll', t + 12, 0.16, 6, 16, 8).pulse('headPitch', t + 12, -0.12, 6, 16, 8);
  f.face('smug', t + 14, 0.3);
  guard(f, t + 36, t + 47, { only: 'hands' });
  return t + 44;
} });
/** The hem of the lungi comes up from the shins with a flick, and is tucked in at the waist: now it is serious. */
defineAct('tucks up the lungi', { ...alone, words: ['folds the lungi', 'folds up the mundu', 'tucks the mundu', 'lungi up', 'mundu', 'folds the dhoti'], perform: (f, _o, t) => {
  f.key('alive', t, t + 3, 0);
  plant(f, t, 9, { wide: 1.25 });
  // Down to the hem, a flick with the heel, up with both hands, and over the belly.
  f.set(t, t + 10, { lean: 0.42, h: f.build.hip - 0.12, hip: 0, twist: 0, look: 0.8, neckF: -0.1 }, 'inOut').set(t + 13, t + 19, { lean: -0.06, h: f.build.hip - 0.02, neckF: 0 }, 'out');
  for (const h of HALVES) {
    const s = side(h);
    f.hand(h, t, t + 10, { right: s * 0.17, up: -0.26, forward: 0.24 }, { elbow: [0.9, 0, -0.4] });
    f.hand(h, t + 13, t + 18, { right: s * 0.2, up: 0.12, forward: 0.3 }, { ease: 'out', elbow: [1, 0, -0.4] });
    f.hand(h, t + 21, t + 27, { right: s * -0.05, up: 0.05, forward: 0.2 }, { elbow: [1, -0.2, -0.2] });
    f.hand(h, t + 31, t + 39, (q) => { const c = f.bones(q); return add(c.hips, add(mul(c.body.r, s * (f.build.waist + 0.05) * f.mAt(q)), add(mul(c.body.u, 0.06), mul(c.body.f, 0.03)))); }, { elbow: [1, 0.1, -0.5] });
  }
  f.pulse('squash', t + 27, -0.03, 2, 0, 5);
  f.face('angry', t + 16, 0.5);
  guard(f, t + 48, t + 58, { only: 'hands' });
  return t + 54;
} });

// ---------------------------------------------------------------- blows
/** The knee comes up slowly and stays. Then the foot is simply at his chest, and he is somewhere else. */
defineMove('mass kick', {
  styles: ['mass hero'], words: ['one kick', 'hero kick', 'five fly', 'slow kick'], needs: 0.33, kind: 'kick', distance: 0.98, frames: { wind: 24, recover: 20 }, zone: 'body', direction: [0, 0.2, 1], power: 1, part: 'end', often: 1.2,
  answers: { hit: ['fly', 'fly far', 'fly far'], avoid: ['back', 'sidestep', 'roll'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return reachable(a, b, h, d, a.build.hip, a.build.leg * 1.6, bodySpot(b, h, d, 0.72, 0.02)); },
  perform: kick({ foot: 'back', strike: 3, hold: 9, wind: { hip: -0.05, lean: -0.1, h: -0.01, twist: 0 }, land: { hip: 0.4, lean: -0.3, h: 0.0, shiftF: 0.1, twist: -0.35 }, chamber: [0.03, 0.1, 0.24], knee: [0.05, 1, 1], kneeLand: [0.05, 1, 0.4], toes: [0.3, 0.95, 0], through: [0, 0.01, 0.07], arms: { front: [-0.3, 0.02, 0.0], back: [0.3, 0.02, -0.05] }, down: 0.14 }),
});
/** He looks somewhere else. The back of his hand knows the way. */
defineMove('backhand without looking', {
  styles: ['mass hero'], words: ['does not even look', 'without looking', 'mass backhand'], needs: 0.3, distance: 0.84, frames: { wind: 12, recover: 14 }, zone: 'head', kind: 'punch', direction: [0.95, 0, 0.35], power: 0.75, stretch: [0.9, 1.3],
  answers: { hit: ['spin', 'down', 'fly'], avoid: ['duck', 'lean', 'back'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return reachable(a, b, h, d, shoulderHigh(a, 0.03), a.build.arm * 2, headSpot(b, h, d, -0.75 * a.m, 0.1)); },
  perform: (a, b, t, c) => {
    const r = punch({ hand: 'front', strike: 3.6, hold: 5, wind: { hip: 0.12, twist: 0.35, lean: -0.05, h: -0.03 }, land: { hip: -0.5, twist: -0.5, lean: 0.04, h: -0.04, shiftF: 0.06 }, load: [0.1, 0.42, 0.2], elbow: [0.9, 0.1, 0.5], by: [-0.2, 0.0, -0.18], through: [0.34, 0.02, 0.0], open: true })(a, b, t, c);
    // The eyes go to the viewer before the blow, and stay there until he lies.
    a.key('look', t, t + (c.hit - t) * 0.5, 0).key('headYaw', t, t + (c.hit - t) * 0.6, -1.0).key('look', c.hit + 14, c.hit + 22, 1).key('headYaw', c.hit + 14, c.hit + 22, 0);
    a.face('bored', t, 0);
    return { ...r, end: c.hit + 18 };
  },
});
/** He goes on walking. Whoever stands in the way is hit by a shoulder. */
defineMove('walks through him', {
  styles: ['mass hero'], words: ['walks through', 'shoulder in passing', 'keeps walking', 'walks on'], needs: 0.4, kind: 'slam', distance: 0.5, start: 1.6, frames: { wind: 30, recover: 22 }, zone: 'body', direction: [0.35, 0.1, 1], power: 0.8, often: 0.8,
  answers: { hit: ['spin', 'fly', 'fly'], avoid: ['sidestep', 'back'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.85, 0, 0.5 * a.m),
  perform: (a, b, t, c) => {
    const p = a.rootAt(t);
    const out = (h: Half) => (a.side(h) === 'R' ? 1 : -1);
    /** Where the shoulder meets his chest, and how far it still is. */
    const meets = (): { at: Vec3; far: number } => {
      const s = a.shoulder(c.hit, 'front'); const q = b.bones(c.hit); const w = b.build;
      const u = clamp((s[1] - q.hips[1]) / (w.torso * Math.max(0.3, q.trunk.u[1])), 0.05, 1);
      const m = add(q.hips, mul(q.trunk.u, w.torso * u));
      const v = flat(sub(s, m)); const [x, z] = [v[0] * q.chest.r[0] + v[2] * q.chest.r[2], v[0] * q.chest.f[0] + v[2] * q.chest.f[2]];
      const thick = Math.hypot(x * (w.waist * (1 - u) + w.chest * u), z * w.depth * (w.waist / 0.165) * (1.12 - 0.26 * u));
      return { at: add(m, mul(v, thick)), far: Math.hypot(s[0] - m[0], s[2] - m[2]) - thick - 0.045 };
    };
    return reached(a, c.gap, (gap) => {
      const r = b.rootAt(c.hit);
      // A little beside him, so that shoulder meets chest and head passes head.
      const beside = -0.3 * out('front');
      const on = ground([r[0], 0, r[2]], c.dir, -gap, beside);
      const v: Vec3 = norm([on[0] - p[0], 0, on[1] - p[2]]);
      const past = ground(on, v, 0.3);
      const way = Math.hypot(past[0] - p[0], past[1] - p[2]);
      const F = (c.hit - t) / 2;
      const yaw = near(a.value('yaw', t), yawOf(v));
      a.key('alive', t, t + 3, 0).key('yaw', t, t + F * 0.6, yaw).set(t, t + F, { lean: -0.03, h: a.build.hip - 0.02, hip: 0, neckF: 0.12 });
      const D = Math.hypot(on[0] - p[0], on[1] - p[2]);
      a.go(t, t + 0.01, (q) => { const u = (q - t) / (c.hit - t); return ground(p, v, u <= 1 ? D * u : D + (way - D) * (1 - (1 - clamp((u - 1) / 0.72, 0, 1)) ** 2)); }, 'linear');
      const steps: [Half, number, number, number][] = [['back', t + 1, t + F * 0.95, 0.5], ['front', t + F, c.hit - 1, 1], ['back', c.hit + 1, c.hit + F * 0.75, 1.6]];
      for (const [h, lift, land, u] of steps) a.step(h, lift, land, ground(p, v, u <= 1 ? D * u + 0.14 : way + 0.02, out(h) * 0.09), yaw, { height: 0.06 });
      a.step('front', c.hit + F * 0.75, c.hit + F * 1.2, ground(past, v, 0.12, out('front') * 0.12), yaw, { height: 0.04 });
      for (const [h, lift, land] of steps) for (const g of HALVES) a.hand(g, lift, land, { right: side(g) * 0.27, up: 0.02, forward: g === h ? -0.16 : 0.2 }, { elbow: [1, -0.4, -0.6] });
      // The shoulder goes in like a door.
      a.set(c.hit - 7, c.hit, { twist: 0.55, lean: 0.12, sway: -0.06 }, 'in').set(c.hit + 2, c.hit + 12, { twist: 0, lean: -0.05, sway: 0 }).key('look', c.hit - 8, c.hit - 3, 0);
      guard(a, c.hit + F * 0.7, c.hit + F * 1.3);
      a.key('look', c.hit + F * 1.3, c.hit + F * 2, 1);
      return { at: meets().at, end: Math.round(c.hit + F * 1.3) };
    }, () => meets().far, { least: 0.02, most: 1.2 });
  },
});
/** The blow lands on his chest, and the hand that hit is the only thing that is hurt. He looks down at the place, then at the man. */
defineAnswer('does not move', { avoids: true, own: true, kind: 'block', words: ['stands like a wall', 'does not even move', 'nothing happens', 'lets it hit'], time: 0, needs: 0.6, meet: (b, _a, at, d) => (at[1] > b.actor.groundAt(at[0], at[2]) + b.build.hip + b.build.torso * 0.95 ? bodySpot(b, Math.max(b.free, b.start), flat(d), 0.8) : at), perform: (b, a, hit) => {
  const h = hit.frame;
  b.cut(h - 1);
  b.key('alive', h - 1, h, 0);
  b.pulse('squash', h, -0.012, 1, 0, 3);
  b.key('headPitch', h + 7, h + 14, 0.34).key('look', h + 7, h + 12, 0.3).key('headPitch', h + 24, h + 33, -0.04).key('look', h + 24, h + 30, 1);
  b.face('bored', h - 2, 0);
  // The other one: back from the wall, the hand shaken, a look at it.
  const fist = (['front', 'back'] as const).slice().sort((x, y) => Math.hypot(...sub(a.handAt(h, x), hit.at)) - Math.hypot(...sub(a.handAt(h, y), hit.at)))[0];
  a.cut(h + 3);
  const d = dirTo(b, a, h);
  const p = a.rootAt(h + 3);
  a.face(OUCH, h + 4, 1.2).face('worried', h + 18, 0);
  a.set(h + 3, h + 9, { lean: 0.32, hip: 0, twist: 0, h: a.build.hip - 0.1, look: 0.3, alive: 0, shiftF: 0 }, 'out');
  shuffle(a, h + 5, ground(p, d, 0.34), 11, { yaw: a.value('yaw', h) });
  a.hand(fist, h + 3, h + 9, (q) => { const c = a.bones(q); const w = q < h + 30 ? Math.sin((q - h - 9) * 1.5) * 0.045 : 0; return add(add(c.hips, mul(c.trunk.u, 0.24 + w)), add(mul(c.trunk.f, 0.27), mul(c.trunk.r, side(fist) * 0.1 * a.mAt(q)))); }, { ease: 'out', elbow: [0.9, -0.5, -0.2] });
  a.hand(fist === 'front' ? 'back' : 'front', h + 6, h + 13, (q) => { const c = a.bones(q); return add(add(c.hips, mul(c.trunk.u, 0.2)), add(mul(c.trunk.f, 0.25), mul(c.trunk.r, side(fist) * 0.02 * a.mAt(q)))); }, { elbow: [0.9, -0.5, -0.2] });
  a.pulse('headPitch', h + 10, 0.4, 5, 10, 8);
  guard(a, h + 32, h + 42);
  return { free: h + 26, open: h + 12, end: h + 40 };
} });

// ---------------------------------------------------------------- two people
/** He gives him three tries. The first is a joke, the second hurts the fist, and the third is the last. */
function composeMass(ring: Ring, o: FightOptions, variant: number): void {
  const r = seeded((o.seed ?? 1) * 5003 + 17 + variant * 101);
  const goal = o.from + (o.seconds ?? 12) * 30;
  const win = o.winner === 'b' ? ring.b : ring.a;
  const lose = ring.other(win);
  const from = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
  const left = () => goal - Math.max(ring.t, win.free, lose.free);
  lose.stance = 'street';
  const STYLE = ['rolls up the sleeve', 'straightens the shades', 'twirls the moustache', 'adjusts cuff'];
  if (left() > 330) ring.act(lose, 'taunts', undefined, true);
  if (left() > 250) ring.act(win, 'looks up'); 
  const tries = [['swing', 'duck'], ['cross', 'does not move'], ['hook', 'lean'], ['cross', 'catch'], ['front kick', 'sidestep'], ['jab', 'lean']] as const;
  let i = Math.floor(r() * 2);
  while (left() > 150) {
    const [m, a] = tries[i++ % tries.length];
    ring.strike(lose, moveOf(m), { answer: a });
    if (left() > 215 && i % 2) ring.act(win, STYLE.splice(Math.floor(r() * STYLE.length), 1)[0] ?? 'waits');
    else if (left() > 190) { ring.strike(win, moveOf(from(['slap', 'backhand without looking'])), { answer: 'spin', power: 0.6 }); }
  }
  const last = moveOf(from(['mass kick', 'mass kick', 'backhand without looking', 'walks through him']));
  const blow = ring.strike(win, last, { answer: last.name === 'mass kick' ? 'fly far' : 'fly', power: 1 });
  win.free = Math.max(win.free, blow.hit.frame + 24);
  ring.t = win.free;
  ring.act(win, from(['straightens the shades', 'adjusts cuff', 'twirls the moustache']));
}
defineStyle('mass hero', { stance: 'mass hero', compose: composeMass, gap: 1.7 });
defineArt('mass hero', {
  words: ['south hero', 'mass cinema', 'mass star', 'thalaiva', 'south indian hero'],
  about: 'Walks slowly, puts his sleeve in order, one kick and five fly',
  stance: 'mass hero',
  moves: { 'mass kick': 2, 'backhand without looking': 1.6, 'walks through him': 0.9, slap: 1.3, swing: 0.8, uppercut: 0.7, 'body blow': 0.6, lift: 0.5, 'spin throw': 0.4, headbutt: 0.4 },
  answers: { 'does not move': 1.6, catch: 3, lean: 2, sidestep: 1.4, block: 0.8, duck: 0.5 },
  combos: [['slap', 'backhand without looking'], ['body blow', 'uppercut'], ['slap', 'mass kick']],
  finishes: ['mass kick', 'backhand without looking', 'lift', 'walks through him'],
  distance: 1.6, rest: [20, 38], circles: 0.05,
  acts: { opens: ['looks up', 'rolls up the sleeve', 'tucks up the lungi'], between: ['waits', 'straightens the shades'], teases: ['twirls the moustache', 'adjusts cuff', 'straightens the shades'], wins: ['straightens the shades', 'adjusts cuff', 'twirls the moustache'] },
  weak: { legs: 1.2 },
});


// ---------------------------------------------------------------- one against a crowd
export interface MassOptions {
  /** First frame. The hero stands outside of the ring or in the middle of it. */
  from: number;
  /** About how long. With less than ten seconds there is no single attack before the great kick. */
  seconds?: number; seed?: number;
  /** Where it happens: the middle of the ring. Without it, where he stands. From further away he comes in, slowly. */
  at?: [number, number];
  /** Radius of the ring round him. */
  ring?: number;
  /** How good he is: 'master', 'expert mass hero'. From expert on nobody touches him; below that he takes one blow first; a beginner wonders himself. */
  hero?: Wish;
  /** What he does with his hands while they wait: names of acts. */
  gestures?: string[];
  /** He walks away at the end, toward the viewer. */
  leaves?: boolean;
  view?: Vec3; place?: Place; names?: { hero: string; foes?: string[] };
}
const nearest0 = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
/** Two who come from both sides at the same moment: a hand behind each head, and the heads meet before his chest. */
export function headsTogether(hero: Fighter, f: Fighter, g: Fighter, t: number): { hits: Hit[]; end: number; hit: number } {
  const h = Math.round(t + 16);
  const c = hero.rootAt(t);
  const eye = flat(hero.view);
  const goal = near(hero.value('yaw', t), yawOf(eye));
  const R = rightOf(goal);
  const M: Vec3 = add([c[0], 0, c[2]], mul(eye, 0.47));
  const high = hero.actor.groundAt(M[0], M[2]) + hero.build.hip + 0.3;
  hero.cut(t);
  hero.key('alive', t, t + 3, 0).key('yaw', t, t + 9, goal).key('look', t, t + 6, 0);
  hero.set(t, h - 4, { h: hero.build.hip - 0.03, lean: -0.05, hip: 0, twist: 0, sway: 0, neckF: 0, headPitch: 0.05 }, 'inOut').set(h - 4, h, { h: hero.build.hip - 0.1, lean: 0.16 }, 'in');
  plant(hero, t, 10, { at: [c[0], c[2]], yaw: goal, wide: 1.4 });
  const hits: Hit[] = [];
  for (const x of [f, g]) {
    // On which side of him this one stands.
    const k = Math.sign((x.rootAt(t)[0] - c[0]) * R[0] + (x.rootAt(t)[2] - c[2]) * R[2]) || 1;
    const out = mul(R, k);
    const y0 = x.value('yaw', t);
    const yaw = near(y0, yawOf(mul(out, -1)));
    x.cut(t);
    x.key('alive', t, t + 3, 0).key('yaw', t, h - 3, yaw);
    // They still come running, and then they are led.
    const at = ground([M[0], 0, M[2]], out, x.build.head + 0.36 + 0.06);
    x.go(t, h, at, 'inOut');
    const F = (h - t) / 2;
    x.step('front', t, t + F, spot(x, 'front', ground(at, out, 0.12), yaw).at, yaw, { height: 0.06 }).step('back', t + F, h - 1, spot(x, 'back', at, yaw).at, yaw - 0.4 * x.m, { height: 0.05, heel: 0.4 });
    x.set(t, h - 6, { h: x.build.hip - 0.1, lean: 0.35, hip: 0, twist: 0, sway: 0, look: 0 });
    // As far down as the head has to go, found from the body.
    let lean = 0.85; let low = 0.2;
    const back = x.mark();
    const want = add([M[0], high, M[2]], mul(out, x.build.head * 0.985));
    for (let i = 0; i < 8; i++) {
      back();
      x.set(h - 6, h, { lean, h: x.build.hip - low, neckF: 0.25, neckR: 0, shiftF: 0 }, 'in');
      const q = sub(x.headAt(h), want);
      const over = q[0] * out[0] + q[2] * out[2];
      if (Math.abs(q[1]) < 0.01 && Math.abs(over) < 0.01) break;
      lean = clamp(lean + over * 1.4, 0.3, 1.35);
      low = clamp(low + q[1] * 0.8, 0.02, 0.4);
    }
    for (const s of HALVES) x.hand(s, t, h - 6, { right: side(s) * 0.22, up: 0.5, forward: 0.36 }).hand(s, h - 6, h, { right: side(s) * 0.34, up: 0.3, forward: 0.12 }, { ease: 'out' });
    x.face('angry', t, 0.6).face('shock', h - 7, 1.2);
    // The hand of the hero lies at the back of this head, from the moment they are near enough.
    const mine: Half = hero.side('front') === (k > 0 ? 'R' : 'L') ? 'front' : 'back';
    const palm = (q: number): Vec3 => { const p = x.headAt(q); return add(p, mul(norm(add(mul(out, 0.85), add(mul(eye, -0.6), [0, 0.12, 0]))), x.build.head + 0.02)); };
    hero.hand(mine, t, h - 8, { right: side(mine) * 0.52, up: 0.46, forward: 0.12 }, { ease: 'out', elbow: [0.8, -0.4, -0.4] }).hand(mine, h - 8, h - 5, palm, { ease: 'inOut', elbow: [0.9, 0.1, -0.5] });
    hero.hand(mine, h + 3, h + 12, { right: side(mine) * 0.36, up: 0.22, forward: 0.14 }, { ease: 'out', elbow: [0.9, -0.3, -0.4] });
    const hit: Hit = { frame: h, at: [M[0], high, M[2]], dir: out, power: 0.7, kind: 'slam', by: hero.name, on: x.name };
    // Forehead on forehead for two frames, or nobody sees it.
    const r = answerOf('down').perform(x, hero, { ...hit, frame: h + 2 }, null as never);
    x.face('dizzy', h + 12, 0);
    x.free = r.free ?? h + 34;
    hits.push(hit, ...(r.hits ?? []));
  }
  hero.face('bored', t, 0);
  hero.key('look', h + 8, h + 16, 1);
  guard(hero, h + 13, h + 24);
  plant(hero, h + 14, 9, { at: [c[0], c[2]], yaw: goal });
  return { hits, end: h + 22, hit: h };
}
/**
 * The great scene. They stand round him and come closer; he looks up, and everybody stops. One is brave. Two try it together. Then
 * all who are left, at once: one kick, and they fly to all sides. Three to eight foes; give them any arts and clothes.
 */
export function massFight(H: Actor, F: Actor[], o: MassOptions): Mob {
  if (F.length < 2) throw new Error('massFight(hero, foes, ...): give at least two foes. For one use fight(a, b, { style: \'mass hero\' }).');
  const r = seeded((o.seed ?? 1) * 4007 + 11);
  const view = flat(o.view ?? [0, 0, 1]);
  const eye = yawOf(view);
  const t0 = o.from;
  const goal = t0 + (o.seconds ?? 16) * 30;
  const name = o.names?.hero ?? 'hero';
  const lead = (yaw: number) => { const q = rightOf(yaw); return q[0] * view[0] + q[2] * view[2] >= -0.2 ? 'L' as const : 'R' as const; };
  const hero = new Fighter(H, t0, { name, stance: 'mass hero', seed: o.seed ?? 1, lead: lead(H.pose(t0).yaw) });
  const able = ableOf(H, o.hero ?? (H.look.fights ? undefined : 'master mass hero'), 'mass hero');
  const rank = able.hands.rank;
  const here = hero.rootAt(t0);
  const c: [number, number] = o.at ?? [here[0], here[2]];
  // Both sides and behind him. Never between him and the viewer.
  const wide = [84, -84, 118, -118, 56, -56, 150, -150, 100, -100, 70, -70].slice(0, F.length).map((d) => eye + (d * Math.PI) / 180);
  const R = o.ring ?? 2.25 + Math.max(0, F.length - 5) * 0.12;
  const free = [...wide];
  const foes = F.map((x, i) => {
    const p = x.rootAt(t0);
    const from = Math.atan2(p[0] - c[0], p[2] - c[1]);
    free.sort((u, v) => Math.abs(nearest0(u - from)) - Math.abs(nearest0(v - from)));
    const at = free.shift()!;
    const f = new Fighter(x, t0, { name: o.names?.foes?.[i] ?? `foe${i + 1}`, stance: 'street', seed: i * 3 + 2, lead: lead(at + Math.PI) });
    f.gear.spot = at;
    // Not one line on each side: whoever stands further back or further in front stands further out too.
    f.gear.far = 1 + 0.42 * Math.abs(Math.cos(at - eye)) + 0.06 * (i % 3);
    return f;
  });
  const all = [hero, ...foes];
  for (const f of all) { f.others = all.filter((q) => q !== f); f.foe = f === hero ? foes[0] : hero; f.place = o.place ?? {}; f.view = view; }
  const out: Mob = { hits: [], beats: [], best: [], end: t0, hero, foes, script: [], arms: [], why: [] };
  const say = (text: string, frame: number, end: number, by: string, more: Partial<Beat> = {}) => out.beats.push({ text, frame: Math.round(frame), end: Math.round(end), by, ...more });
  const special = (frame: number, from: number, to: number, at: Vec3, why: Best['why'], on: string) => out.best.push({ frame, from, to, at, why, by: name, on });
  const ringAt = (f: Fighter, rad: number): [number, number] => [c[0] + Math.sin(f.gear.spot as number) * rad * (f.gear.far as number), c[1] + Math.cos(f.gear.spot as number) * rad * (f.gear.far as number)];
  const toHim = (f: Fighter, at: [number, number], t: number) => near(f.value('yaw', t), Math.atan2(c[0] - at[0], c[1] - at[1]));

  // 1. They take their places, and close the ring step by step. He comes in, or stands there with his head down.
  let ready = t0;
  foes.forEach((f, i) => {
    const s = t0 + 2 + i * 3;
    const to = ringAt(f, R);
    const p = f.rootAt(s);
    const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
    const e = D > 0.6 ? travel(f, s, to, { style: D > 2.4 ? 'run' : 'walk', yaw: toHim(f, to, s) }) : (shuffle(f, s, to, 12, { yaw: toHim(f, to, s) }), s + 12);
    guard(f, e, e + 10);
    f.face('angry', e, 0.4);
    f.free = e + 8;
    ready = Math.max(ready, f.free);
  });
  let t = t0 + 4;
  if (Math.hypot(here[0] - c[0], here[2] - c[1]) > 0.5) {
    const w = massWalk(hero, t0 + 4, c, { yaw: near(yawOf([c[0] - here[0], 0, c[1] - here[2]]), eye + 0.5 * hero.m) });
    out.hits.push(...w.hits);
    say(`${name} slow walk`, t0 + 4, w.end, name);
    t = hero.free = w.end;
  }
  // Half to the side, so that his face is seen.
  const open = near(hero.value('yaw', t), eye + 0.5 * hero.m);
  hero.key('look', t, t + 6, 0);
  if (Math.abs(nearest0(open - hero.value('yaw', t))) > 0.2) { shuffle(hero, t, c, 12, { yaw: open }); }
  const start = Math.max(t, Math.min(ready, t + 30));
  const look = lookUp(hero, start, { hold: 20, frames: 20 });
  const stop = look.up;
  say(`${name} looks up`, start, look.end, name);
  // Closer, in three short moves, all of them, one after the other. Then he looks up, and it is as if somebody had stopped the film.
  for (const [i, f] of foes.entries()) {
    for (let k = 0; k < 3; k++) {
      const s = Math.max(f.free, start + k * 11 + (i % 3) * 3);
      if (s > stop - 9) break;
      const to = ringAt(f, R - 0.13 * (k + 1));
      shuffle(f, s, to, 8, { yaw: toHim(f, to, s) });
      f.free = s + 9;
    }
    const s = stop + 1 + Math.floor(r() * 3);
    f.key('alive', s, s + 1, 0);
    if (rank >= 0.3) {
      // Bent back, the hands a little higher, the eyes wide. Then nothing.
      f.set(s, s + 4, { lean: -0.14, h: f.build.hip - 0.09, neckF: -0.12, shiftF: -0.03 }, 'out');
      for (const h of HALVES) { const g = stanceOf(f.stance).hands[h]; f.hand(h, s, s + 4, { right: g[0] * 1.3, up: g[1] + 0.12, forward: g[2] * 0.72 }, { ease: 'out' }); }
      f.face('shock', s, 0.9);
    } else f.face('smug', s + 6, 0.4);
  }
  const still = stop + (rank >= 0.3 ? 30 : 12);
  special(stop, stop - 16, still, hero.headAt(stop), 'heavy', 'all');
  say('nobody moves', stop + 2, still, foes[0].name);
  hero.free = Math.max(look.end, still - 6);
  t = still;
  // The two in the front take half a step back, without knowing it.
  foes.slice(0, 2).forEach((f) => { const p = f.rootAt(still - 8); const d = dirTo(hero, f, still); shuffle(f, still - 8, ground(p, d, 0.16), 10, { yaw: f.value('yaw', still) }); f.free = Math.max(f.free, still + 3); });
  for (const f of foes) { guard(f, still + 2 + r() * 8, still + 16); f.face('angry', still + 10, 0.3); f.free = Math.max(f.free, still + 14); }

  const standing = () => foes.filter((f) => !f.down);
  const left = () => goal - t;
  const END = 235;
  const gestures = [...(o.gestures ?? ['rolls up the sleeve', 'straightens the shades', 'adjusts cuff'])];
  const comes = (f: Fighter, s: number, gap: number): number => {
    const h = hero.rootAt(s + 14);
    const q = f.gear.spot as number;
    // Whoever is behind him comes round to the side.
    const w = eye + clamp(nearest0(q - eye), -1.75, 1.75);
    f.face('angry', s, 0.8);
    return travel(f, s, [h[0] + Math.sin(w) * gap, h[2] + Math.cos(w) * gap], { style: 'run' });
  };
  const turnTo = (f: Fighter, s: number) => {
    hero.foe = f;
    const goal1 = near(hero.value('yaw', s), yawOf(dirTo(hero, f, s + 8)));
    if (Math.abs(goal1 - hero.value('yaw', s)) < 0.3) return;
    const p = hero.rootAt(s);
    hero.turnLead(s, lead(goal1));
    shuffle(hero, s, [p[0], p[2]], 10, { yaw: goal1 });
    guard(hero, s, s + 10);
  };
  /** Others whom somebody hits while he flies: they go down with him. */
  const bowls = (f: Fighter, from: number) => {
    for (const g of standing()) {
      if (g === f) continue;
      for (let k = Math.round(from) + 3; k < f.free; k++) {
        const [p, q] = [f.bones(k), g.bones(k)];
        if (p.hips[1] < 0.3 || Math.hypot(p.hips[0] - q.hips[0], p.hips[2] - q.hips[2]) > 0.5) continue;
        const hit: Hit = { frame: k, at: q.top, dir: dirTo(hero, g, k), power: 0.5, kind: 'slam', by: f.name, on: g.name };
        const e = answerOf('down').perform(g, hero, hit, moveOf('cross'));
        g.free = e.free ?? k + 30;
        out.hits.push(hit, ...(e.hits ?? []));
        say(`${f.name} knocks ${g.name} over`, k, g.free, f.name, { hit: k, power: 0.5 });
        break;
      }
    }
  };
  const gesture = () => { const g = gestures.shift(); if (!g) return; const s = Math.round(Math.max(hero.free, t)); hero.free = doAct(g, hero, foes[0], s, out.hits); say(`${name} ${g}`, s, hero.free, name); t = hero.free; };
  let last = 1;
  const side0 = (f: Fighter) => Math.sign(Math.sin((f.gear.spot as number) - eye)) || 1;

  // 2. One is brave.
  for (let n = 0; standing().length > 3 && left() > END + 110 && n < 3; n++) {
    const f = standing().filter((q) => side0(q) === -last)[0] ?? standing()[0];
    last = side0(f);
    const m = moveOf(['swing', 'cross', 'hook'][n % 3]);
    const s0 = Math.round(Math.max(f.free, t));
    const e = Math.round(Math.max(comes(f, s0, m.distance + 0.3), hero.free));
    turnTo(f, Math.max(hero.free, s0 + 4));
    const answer = rank >= 0.6 && n === 0 && m.name !== 'swing' ? 'does not move' : rank < 0.4 && n === 0 ? 'stagger' : n % 2 ? 'catch' : rank >= 0.6 ? 'does not move' : 'lean';
    const x = exchange(f, hero, m, e, { answer });
    out.hits.push(...x.hits);
    say(`${f.name} ${m.name} > ${name} ${answer}`, x.start, x.end, f.name, { hit: x.hit.frame, move: m.name, answer, power: x.hit.power });
    if (answer === 'does not move') special(x.hit.frame, x.hit.frame - 5, x.hit.frame + 24, x.hit.at, 'catch', f.name);
    const b = moveOf(n % 2 ? 'slap' : 'backhand without looking');
    const s = Math.round(Math.max(hero.free, answer === 'does not move' ? x.hit.frame + 34 : x.hit.frame + 6));
    const y = exchange(hero, f, b, s, { answer: rank >= 0.33 ? 'fly' : 'down', power: 0.9 });
    out.hits.push(...y.hits);
    say(`${name} ${b.name}!! > ${f.name} fly`, y.start, Math.max(y.end, y.free), name, { hit: y.hit.frame, move: b.name, answer: 'fly', power: 0.9 });
    special(y.hit.frame, y.hit.frame - 5, y.hit.frame + 14, y.hit.at, 'heavy', f.name);
    bowls(f, y.hit.frame);
    t = hero.free;
    if (left() > END + 60) gesture();
    // 3. Two of them, from both sides at the same moment.
    const [p, q] = [standing().find((g) => side0(g) > 0), standing().find((g) => side0(g) < 0)];
    if (n === 0 && p && q && standing().length > 3 && left() > END + 90) {
      const s1 = Math.round(Math.max(p.free, q.free, hero.free - 8));
      const s2 = Math.round(Math.max(comes(p, s1, 1.35), comes(q, s1, 1.35), hero.free));
      const z = headsTogether(hero, p, q, s2);
      out.hits.push(...z.hits);
      hero.free = z.end;
      say(`${name} knocks the heads of ${p.name} and ${q.name} together`, s1, z.end, name, { hit: z.hit, power: 0.8 });
      special(z.hit, z.hit - 7, z.hit + 14, z.hits[0].at, 'heavy', p.name);
      t = hero.free;
      if (left() > END + 70) gesture();
    }
  }
  // Whoever lies gets up again, and the ring closes once more. He lets them.
  let again = t;
  for (const f of foes) {
    if (!f.down) continue;
    const s = Math.max(f.free + 2, t - 24) + r() * 8;
    f.face('angry', s + 20, 0.4);
    f.free = getUp(f, s, r() < 0.35 ? 'slow' : 'normal');
    const to = ringAt(f, R - 0.2);
    const p = f.rootAt(f.free);
    if (Math.hypot(to[0] - p[0], to[1] - p[2]) > 0.3) f.free = travel(f, f.free, to, { style: Math.hypot(to[0] - p[0], to[1] - p[2]) > 1.6 ? 'run' : 'walk', yaw: toHim(f, to, f.free) });
    guard(f, f.free - 2, f.free + 8);
    f.free += 6;
    again = Math.max(again, f.free);
    say(`${f.name} gets up`, s, f.free, f.name);
  }
  if (again > t + 40) gesture();
  t = Math.max(t, Math.min(again - 4, t + 110));
  // 4. All of them, from everywhere. The knee comes up, slowly.
  const up = standing();
  if (up.length) {
    const first = up.slice().sort((x, y) => Math.abs(Math.abs(nearest0((x.gear.spot as number) - eye)) - 1.5) - Math.abs(Math.abs(nearest0((y.gear.spot as number) - eye)) - 1.5))[0];
    const s0 = Math.round(Math.max(t, ...up.map((f) => Math.min(f.free, t + 30))));
    const m = moveOf('mass kick');
    turnTo(first, Math.max(hero.free, s0));
    const e = comes(first, s0 + 8, m.distance + 0.35);
    const s = Math.round(Math.max(hero.free, e - 10, s0 + 12));
    const x = exchange(hero, first, m, s, { answer: rank >= 0.33 ? 'fly far' : 'fly', power: 1 });
    const hit = x.hit.frame;
    out.hits.push(...x.hits);
    // The others run too, each from his own side, and nobody arrives.
    for (const [i, f] of up.entries()) {
      if (f === first) continue;
      const from = Math.round(Math.max(f.free, hit - 24 + (i % 3) * 3));
      const q = f.gear.spot as number;
      const h = hero.rootAt(hit);
      const gap = 1.25 + 0.22 * (i % 3);
      f.face('angry', from, 1);
      f.cut(from);
      const a = travel(f, from, [h[0] + Math.sin(q) * gap, h[2] + Math.cos(q) * gap], { style: 'run', frames: Math.max(12, hit + 2 - from) });
      void a;
      const D = Math.hypot(f.rootAt(hit)[0] - h[0], f.rootAt(hit)[2] - h[2]);
      if (rank < 0.33 && D > 1.4) {
        // Not everybody believes in it: those who are further away stop, look, and run.
        const d = dirTo(hero, f, hit);
        const p = f.rootAt(hit + 4);
        f.cut(hit + 4);
        f.face('shock', hit + 4, 1.3).face('worried', hit + 14, 0);
        f.free = travel(f, hit + 14, ground(p, d, 5), { style: 'run', turn: true });
        continue;
      }
      const k = Math.round(hit + 1 + D * 1.4);
      const d = dirTo(hero, f, k);
      const w = clamp(1.25 - D / 3.4, 0.4, 1);
      f.cut(k);
      f.face(OUCH, k, 1.6);
      const l = launch(f, k, d, { dist: 1.3 + 1.7 * w, air: Math.round(18 + 9 * w), power: 0.6 + 0.4 * w, by: name, shape: i % 2 ? 'arch' : 'fold', turns: w > 0.72 && i % 3 === 1 ? 1 : 0, twist: i % 3 === 2 ? Math.PI * 2 : 0 });
      f.face('dizzy', l.land + 6, 0);
      f.free = l.still;
      out.hits.push({ frame: k, at: f.bodyAt(k, 0.6), dir: norm(add(d, [0, 0.45, 0])), power: 0.3 + 0.2 * w, kind: 'kick', by: name, on: f.name }, ...l.hits);
    }
    say(`${name} mass kick!! > all fly`, s, hit + 40, name, { hit, move: 'mass kick', answer: 'fly far', power: 1 });
    special(hit, hit - 14, hit + 26, x.hit.at, 'finish', 'all');
    // He stays on one leg until the last of them lies.
    hero.free = Math.max(hero.free, hit + 40);
  }
  // 5. Nobody stands. One small thing with the hand, and he walks away.
  t = Math.round(hero.free) + 4;
  const o1 = near(hero.value('yaw', t), eye + 0.3 * hero.m);
  hero.key('look', t, t + 8, 0);
  const p1 = hero.rootAt(t);
  shuffle(hero, t, [p1[0], p1[2]], 14, { yaw: o1 });
  guard(hero, t, t + 14);
  t += 16;
  const final = rank < 0.33 ? 'breathes' : 'straightens the shades';
  hero.free = doAct(final, hero, foes[0], t, out.hits);
  hero.key('look', t, t + 4, 0);
  say(`${name} ${final}`, t, hero.free, name);
  if (o.leaves !== false) {
    const s = Math.round(hero.free) - 6;
    const w = massWalk(hero, s, ground([p1[0], 0, p1[2]], view, 1.5, 0.35 * hero.m), { yaw: eye });
    out.hits.push(...w.hits);
    say(`${name} walks away`, s, w.end, name);
    hero.key('look', s, s + 4, 0);
    hero.free = w.end;
  }
  out.end = Math.round(hero.free + 6);
  out.hits.sort((x, y) => x.frame - y.frame);
  out.beats.sort((x, y) => x.frame - y.frame);
  out.best.sort((x, y) => x.frame - y.frame);
  out.script = out.beats.map((b) => b.text);
  hero.hold(out.end);
  for (const f of foes) f.hold(f.down ? 1e6 : Math.max(out.end, f.free));
  noteBout({ from: t0, end: out.end, who: [H, ...F], names: [hero.name, ...foes.map((f) => f.name)], hits: out.hits, beats: out.beats });
  return out;
}
