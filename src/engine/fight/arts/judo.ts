/** Judo and jiu-jitsu: open hands that look for cloth. First the balance is broken, then somebody flies. */
import { OUCH } from '../answers.ts';
import { getUp, lies } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { yawOf } from '../space.ts';
import { defineStance } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, fitted, legSpot, lunge, rightOfDir } from '../strikes.ts';
import { landing, over, slam } from '../throws.ts';
import { defineArt } from '../skill/arts.ts';
import { add, ahead, gait, guard, HALVES, lerp, mul, near, norm, sideOf, smooth, sub, type Spot } from './kit.ts';
import type { Vec3 } from '../../math.ts';

defineStance('judo', {
  front: [-0.13, 0.15, 0.0, 0], back: [0.14, -0.15, 0.45, 0], low: 0.07, turn: 0.15, lean: 0.12,
  hands: { front: [-0.18, 0.62, 0.42], back: [0.17, 0.32, 0.44] }, elbows: { front: [0.8, -0.7, -0.1], back: [0.8, -0.7, -0.1] }, alive: 0.6,
  // The soles do not leave the mat.
  goes: gait({ length: 0.36, lift: 0.01, body: (a, t0, t1, i) => { a.pulse('sway', t0, i % 2 ? -0.07 : 0.07, (t1 - t0) * 0.5, 0, (t1 - t0) * 0.6, 'inOut'); } }),
  // From one foot to the other, and the hands reach a little.
  idle: (t, seed) => { const q = t * 0.13 + seed; const w = Math.sin(q); return { body: { shiftR: 0.04 * w, sway: -0.05 * w, h: -0.01 * Math.abs(w) }, front: [0, 0.03 * Math.sin(q * 1.3), 0.05 * Math.max(0, Math.sin(q * 0.8))], back: [0, 0.03 * Math.cos(q * 1.3), 0.05 * Math.max(0, -Math.sin(q * 0.8))] }; },
});
defineStyle('judo', { stance: 'judo' });

/** Cloth over the chest of `b`, on his side `s` (1 is his right), where a hand of `a` can hold it: a child takes a giant by the belt. */
const lapel = (b: Fighter, s: number, a: Fighter) => { const up = Math.min(0.74, Math.max(0.1, (a.build.hip * 0.86 + a.build.shoulder + a.build.arm * 0.55 - b.build.hip * 0.92) / b.build.torso)); return (f: number): Vec3 => { const k = b.bones(f); return add(k.hips, add(mul(k.trunk.u, b.build.torso * up), add(mul(k.chest.f, b.build.depth * 0.95), mul(k.chest.r, s * b.build.chest * 0.7)))); }; };
/** Cloth at his elbow. */
const sleeve = (b: Fighter, side: 'L' | 'R') => (f: number): Vec3 => { const p = b.shoulder(f, side); const q = b.handAt(f, side); return add(p, mul(sub(q, p), 0.62)); };
/** Step in with both hands open: one takes the sleeve, one the collar. `q` is the side of the way on which the sleeve is. */
function grips(a: Fighter, b: Fighter, t: number, c: MoveCall, q: number): { own: 'L' | 'R'; pull: 'L' | 'R'; his: 'L' | 'R' } {
  const H = c.hit;
  // As far apart as four arms allow.
  c = { ...c, gap: c.gap * (0.4 + (0.3 * (a.build.arm + b.build.arm)) / 0.265) };
  const own0 = q > 0 ? 'R' : 'L'; const cloth = lapel(b, q > 0 ? -1 : 1, a);
  const back = a.mark();
  for (let i = 0; ; i++) {
    lunge(a, b, t, c, { land: 1.5 });
    a.key('alive', t, t + 3, 0).set(t, H - 2, { hip: 0, twist: 0, lean: 0.14, h: a.build.hip - 0.08 }).set(H - 2, H, { lean: 0.2 });
    // Round people hold each other from further away: so near that the arm is just long enough.
    const far = Math.hypot(...sub(cloth(H), a.shoulder(H, own0))) - a.build.arm * 2.1;
    if (far < 0.005 || i > 4 || c.missed) break;
    c = { ...c, gap: c.gap - far - 0.01 };
    back();
  }
  // Coming face to face, his right arm is on my left.
  const own = q > 0 ? 'R' : 'L'; const pull = q > 0 ? 'L' : 'R'; const his = pull === 'L' ? 'R' : 'L';
  a.hand(own, t, H - 3, { right: (own === a.lead ? -1 : 1) * 0.2, up: 0.62, forward: 0.3 }).hand(pull, t, H - 3, { right: (pull === a.lead ? -1 : 1) * 0.22, up: 0.4, forward: 0.32 });
  if (c.missed) { for (const h of HALVES) a.hand(h, H - 3, H, { right: sideOf(h) * 0.12, up: 0.5, forward: 0.46 }, { ease: 'in' }); guard(a, H + 3, H + 12); return { own, pull, his }; }
  a.hand(own, H - 3, H, lapel(b, q > 0 ? -1 : 1, a), { ease: 'in', elbow: [0.9, -0.4, 0] }).hand(pull, H - 3, H, sleeve(b, his), { ease: 'in', elbow: [0.9, -0.4, 0] });
  return { own, pull, his };
}
const none = (c: MoveCall): Performed => ({ end: c.hit + 11 });
/** To the side of the viewer, seen along the way: 1 is to the right. */
const viewSide = (a: Fighter, d: Vec3) => { const R = rightOfDir(d); return R[0] * a.view[0] + R[2] * a.view[2] >= 0 ? 1 : -1; };
const quiet = (b: Fighter, t: number) => b.set(t, t + 4, { hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, alive: 0, look: 0 });
const HELD = { hit: ['down'], avoid: ['sinks the hips', 'back', 'sidestep', 'hops off'] };
const chest = (a: Fighter, b: Fighter, h: number) => lapel(b, viewSide(a, dirTo(a, b, h)) > 0 ? -1 : 1, a)(h);

/** Tipped onto one heel, chest to chest, and the leg that carries him is mown away from under him. */
defineMove('big reap', {
  styles: ['judo'], words: ['osoto gari', 'great reap', 'reaps the leg', 'outer reap'], needs: 0.25, holds: true, distance: 0.72, frames: { wind: 13, recover: 46 }, zone: 'body', direction: [0, 0, 1], power: 0.75, kind: 'throw', part: 'end', answers: HELD, contact: chest,
  perform: (a, b, t, c) => {
    const H = c.hit;
    const q = viewSide(a, c.dir);
    const g = grips(a, b, t, c, q);
    if (c.missed) return none(c);
    const R = mul(rightOfDir(c.dir), q);
    const P = b.rootAt(H);
    const A = a.rootAt(H);
    const yaw = near(a.value('yaw', H), yawOf(c.dir));
    const ht = a.build.hip;
    b.cut(H);
    b.face('shock', H, 1.2);
    quiet(b, H);
    const yb = near(b.value('yaw', H), yawOf(mul(c.dir, -1)));
    b.key('yaw', H, H + 6, yb);
    // 1. The balance: a short tug forward, then up and back over his heel.
    b.set(H, H + 5, { lean: 0.24, h: b.build.hip - 0.04 }, 'out').set(H + 6, H + 15, { lean: -0.34, h: b.build.hip - 0.02, neckF: -0.1 }, 'inOut');
    b.hand(g.his, H, H + 5, (f) => add(b.shoulder(f, g.his), add(mul(c.dir, -0.36), add([0, -0.12, 0], mul(R, -0.12)))), { ease: 'out' });
    const other = g.his === 'L' ? 'R' : 'L';
    b.hand(other, H, H + 6, (f) => add(a.shoulder(f, g.own), [0, -0.02, 0]), { ease: 'out' });
    const heel = ahead(P, c.dir, 0.08);
    b.go(H + 5, H + 14, heel);
    const near1: Half = b.side('front') === g.his ? 'front' : 'back';
    const far1: Half = near1 === 'front' ? 'back' : 'front';
    // The free foot leaves the ground first: everything stands on the one that is taken.
    const s1 = (b.side(near1) === 'R' ? 1 : -1) * 0.1;
    b.step(near1, H + 6, H + 11, [heel[0] - Math.cos(yb) * s1, heel[1] + Math.sin(yb) * s1], yb, { height: 0.03 });
    b.foot(far1, H + 10, H + 17, b.legAt(far1, 0.16, -0.5, 0.26, [0, 0.3, 1]), { knee: [0.4, 0.2, 1] });
    // 2. He himself: past him with one long step, shoulder to shoulder, the heads side by side.
    const beside = add(ahead3(P, c.dir, -0.06), mul(R, -0.42));
    // First aside, then past him: nobody walks through anybody.
    const aside = add(ahead3(P, c.dir, -0.5), mul(R, -0.44));
    a.go(H + 1, H + 8, [aside[0], aside[2]], 'inOut').go(H + 6, H + 14, [beside[0], beside[2]], 'inOut').key('yaw', H + 3, H + 12, yaw);
    const reap = g.own; const stand = g.pull;
    a.step(stand, H + 4, H + 11, [beside[0] + c.dir[0] * 0.1 - R[0] * 0.07, beside[2] + c.dir[2] * 0.1 - R[2] * 0.07], yaw - 0.15 * q, { height: 0.05 });
    a.set(H + 3, H + 13, { h: ht - 0.09, lean: 0.1, sway: 0, look: 0.4 });
    // The leg swings through between them, high in front, and comes back like a scythe.
    const R2 = H + 20;
    const swingAt = (an: number, out: number) => (f: number) => { const k = a.bones(f); const joint = add(k.hips, mul(k.pelvis.r, (reap === 'R' ? 1 : -1) * a.build.waist * 0.45)); const L = a.build.leg * 1.9; const p = add(joint, add(mul(c.dir, Math.sin(an) * L), add([0, -Math.cos(an) * L, 0], mul(R, out)))); return { p, d: norm(add(mul(c.dir, Math.cos(an) * 0.6), [0, Math.sin(an) - 0.5, 0])), g: 0 }; };
    a.foot(reap, H + 9, H + 16, swingAt(0.95, 0.05), { ease: 'inOut', knee: [0.1, 0.2, 1] });
    // On the frame of the reap the foot is at his calf, from behind.
    const calf = (() => { const f = b.footAt(near1, R2 - 1); return add(sub(f.p, mul(f.d, b.build.foot)), add([0, 0.13, 0], mul(c.dir, 0.05))); })();
    a.foot(reap, H + 16, R2, { p: calf, d: norm(add(mul(c.dir, 0.5), [0, -0.6, 0])), g: 0 }, { ease: 'in', knee: [0.1, 0, 1] }).foot(reap, R2, R2 + 6, swingAt(-1.35, 0.05), { ease: 'out', knee: [0.1, 0, 1] });
    a.set(H + 15, R2, { lean: 0.38, h: ht - 0.07 }, 'in').set(R2, R2 + 7, { lean: 1.08, h: ht - 0.12, neckF: -0.2 }, 'out');
    const land = R2 + 10;
    // 3. Legs one way, head the other way: for a moment he lies on the air.
    const y0 = b.build.hip - 0.02;
    const y1 = lies(b);
    b.key('flip', R2 - 1, land - 1, -Math.PI / 2, 'inOut');
    b.key('h', R2 - 0.5, R2 - 0.49, (f) => { const u = Math.min(1, Math.max(0, (f - R2 + 0.5) / (land - R2 + 0.5))); return lerp(y0, y1, u ** 1.7) + 0.05 * Math.sin(Math.PI * u); }, 'linear');
    b.go(R2, land, ahead([heel[0], 0, heel[1]], c.dir, 0.2), 'inOut');
    b.set(R2 - 1, R2 + 4, { lean: 0.32, neckF: 0.25 }).set(land - 3, land, { lean: 0, neckF: 0.05 });
    b.foot(near1, R2 - 0.5, R2 + 4, b.legAt(near1, 0.1, -0.42, 0.5, [0.2, 0.4, 1]), { ease: 'out', knee: [0.2, 0.2, 1] }).foot(far1, R2, R2 + 6, b.legAt(far1, 0.16, -0.5, 0.42, [0.2, 0.3, 1]), { ease: 'out', knee: [0.3, 0.2, 1] });
    b.face(OUCH, land - 2, 1.4);
    const free = landing(b, land, c.dir, 0.06);
    // Keeps the sleeve to the end: it is what saves the head of the other one.
    b.hand(g.his, land - 1, land + 2, (f) => add(b.shoulder(f, g.his), add(mul(c.dir, -0.12), [0, 0.34, 0])), { ease: 'out' }).hand(g.his, land + 12, land + 18, { right: (b.side('front') === g.his ? -1 : 1) * 0.4, up: 0.4, forward: -0.09 }, { ease: 'in' });
    a.hand(g.pull, R2 - 2, R2 + 3, (f) => b.handAt(f, g.his), { elbow: [0.8, 0.2, -0.5] }).hand(g.own, R2, R2 + 6, (f) => add(b.bodyAt(f, 0.72), [0, b.build.depth, 0]), { elbow: [0.8, 0.2, -0.4] });
    const up = land + 9;
    const e: Spot = ahead(beside, c.dir, -0.5);
    const y2 = near(yaw, yawOf(sub(b.rootAt(land), [e[0], 0, e[1]])));
    a.step(reap, land - 1, land + 5, ahead(beside, c.dir, -0.26), yaw, { height: 0.04 });
    a.set(land, up, { lean: 0.55, h: ht - 0.1, neckF: 0 });
    a.go(up, up + 11, e).key('yaw', up, up + 10, y2).key('look', up, up + 5, 1);
    guard(a, up, up + 11);
    plant(a, up + 1, 11, { at: e, yaw: y2 });
    return { at: a.handAt(H, g.own), end: up + 11, free, hits: [{ frame: R2, at: calf, dir: mul(c.dir, -1), power: 0.45, kind: 'kick', by: a.name, on: b.name }, slam(b, a, land, c.dir, Math.max(0.75, c.power))] };
  },
});
const ahead3 = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1], p[2] + d[2] * k];

/** Lets himself fall under him, one foot on the belly: the more the other one pushes, the further he flies. */
defineMove('circle throw', {
  styles: ['judo'], words: ['tomoe nage', 'throws over the foot', 'stomach throw', 'sacrifice throw'], needs: 0.4, holds: true, distance: 0.72, frames: { wind: 13, recover: 62 }, zone: 'body', direction: [0, 0.2, -1], power: 0.85, kind: 'throw', part: 'end', often: 0.6, answers: HELD, contact: chest,
  perform: (a, b, t, c) => {
    const H = c.hit;
    const q = viewSide(a, c.dir);
    const g = grips(a, b, t, c, q);
    if (c.missed) return none(c);
    const back = mul(c.dir, -1);
    const A = a.rootAt(H);
    const P = b.rootAt(H);
    const yaw = near(a.value('yaw', H), yawOf(c.dir));
    b.cut(H);
    b.face('angry', H, 0.4).face('shock', H + 9, 1.5);
    quiet(b, H);
    const yb = near(b.value('yaw', H), yawOf(back));
    b.key('yaw', H, H + 5, yb);
    // He pushes; the push finds nobody. Both feet run after the hands.
    const sit = H + 13;
    const bAt = ahead(P, back, 0.2);
    b.go(H, sit, bAt, 'inOut').set(H, H + 6, { lean: 0.16, h: b.build.hip - 0.05 }).set(H + 7, sit + 1, { lean: 0.42, h: b.build.hip - 0.01, neckF: 0.05 }, 'inOut');
    for (const [i, h] of (['front', 'back'] as const).entries()) { const s = (b.side(h) === 'R' ? 1 : -1) * 0.13; const p = ahead(P, back, 0.24 + (i ? -0.12 : 0.02)); b.step(h, H + 1 + i * 5, H + 7 + i * 5, [p[0] - Math.cos(yb) * s, p[1] + Math.sin(yb) * s], yb, { height: 0.04, heel: i ? 0.6 : 0.2 }); }
    // One step under him, the seat goes down behind the heel, and the back rolls on.
    const s = g.pull; const push = g.own;
    const seat = ahead(P, back, 0.42);
    a.key('yaw', H, H + 5, yaw).go(H, sit, seat, 'inOut');
    a.step(s, H + 1, H + 7, ahead(P, back, 0.2), yaw, { height: 0.04 });
    a.set(H, H + 6, { h: a.build.hip - 0.16, lean: 0.12, look: 0.5, hip: 0, twist: 0 }).set(H + 4, sit - 2, { h: 0.17, lean: 0.3, neckF: 0.2, sway: a.side('front') === s ? -0.45 : 0.45, neckR: a.side('front') === s ? -0.2 : 0.2 }, 'inOut').set(sit + 3, sit + 9, { sway: 0, neckR: 0 });
    const T0 = sit;
    const T1 = sit + 19;
    a.key('flip', sit - 4, sit + 8, -Math.PI / 2 - 0.12, 'inOut').key('h', sit, sit + 5, lies(a)).set(sit, sit + 8, { lean: 0.22, neckF: 0.35 }).go(sit, sit + 9, ahead([seat[0], 0, seat[1]], back, 0.06));
    // The foot lies on his belly and follows it over the top until the leg is long.
    const belly = (f: number) => { const k = b.bones(f); const p = add(k.hips, add(mul(k.trunk.u, 0.14), mul(k.trunk.f, b.build.depth * 1.12))); return p; };
    const free0 = T0 + 9;
    const last = belly(free0);
    a.foot(push, H + 7, sit, (f) => ({ p: belly(Math.min(f, free0)), d: norm(add(b.bones(Math.min(f, free0)).trunk.u, mul(b.bones(Math.min(f, free0)).trunk.f, -0.1))), g: 0 }), { ease: 'inOut', knee: [0.2, 0.6, 1] });
    a.foot(push, free0, free0 + 5, (f) => { const k = a.bones(f); return { p: add(k.hips, add([0, a.build.leg * 1.86, 0], mul(back, 0.16))), d: norm(add(mul(back, 0.6), [0, 0.8, 0])), g: 0 }; }, { ease: 'out', knee: [0.1, 0, 1] });
    void last;
    a.foot(s, sit + 2, sit + 9, a.legAt(s, 0.12, -0.42, 0.34, [0, 0.2, 1]), { knee: [0.3, 0.5, 1] });
    // Both hands pull until he is over the head.
    const letGo = T0 + 10;
    const hold = (h: 'L' | 'R') => (h === g.pull ? sleeve(b, g.his) : lapel(b, q > 0 ? -1 : 1, a));
    const his2 = g.his === 'L' ? 'R' : 'L';
    for (const [h, on] of [[g.his, g.pull], [his2, g.own]] as const) b.hand(h, H, H + 5, (f) => { const k = a.bones(f); return add(a.shoulder(f, on), add(mul(k.trunk.f, a.build.depth + 0.03), mul(k.trunk.u, 0.02))); });
    for (const h of ['L', 'R'] as const) { const grip = hold(h); a.hand(h, H, H + 0.01, grip, { ease: 'linear', elbow: [0.8, -0.4, 0] }).hand(h, letGo, letGo + 5, { right: (h === a.lead ? -1 : 1) * 0.3, up: 0.84, forward: 0.14 }, { ease: 'out' }); }
    // As far as two people lying head to head are long.
    const to = ahead([seat[0], 0, seat[1]], back, 0.36 + a.build.torso + b.build.torso + (a.build.head + b.build.head) * 1.92);
    over(a, b, T0, T1, to, 1.05);
    const free = landing(b, T1, back, 0.24);
    // Over the shoulder after him, and up: he stands before the other one has counted his bones.
    a.down = true;
    const e = getUp(a, T1 + 5, 'quick');
    a.face('effort', sit, 0.5).face('smug', T1 + 4, 0.3).face('angry', e, 0);
    return { at: a.handAt(H, g.own), end: e, free, hits: [{ frame: T0 + 3, at: belly(T0 + 3), dir: norm(add(back, [0, 1, 0])), power: 0.4, kind: 'throw', by: a.name, on: b.name }, slam(b, a, T1, back, Math.max(0.8, c.power))] };
  },
});

/** Standing upright, as if by the way: the sole meets the ankle just as the weight wants to go there. */
defineMove('foot sweep', {
  styles: ['judo'], words: ['ankle sweep', 'de ashi barai', 'sweeps the ankle'], needs: 0.2, distance: 0.72, frames: { wind: 13, recover: 14 }, zone: 'legs', direction: [-1, 0, 0.15], power: 0.5, kind: 'kick',
  answers: { hit: ['trip'], avoid: ['hop', 'back', 'lifts the leg'] },
  contact: (a, b, h) => add(legSpot(b, h, 'front', 0.08), mul(rightOfDir(dirTo(a, b, h)), 0.035 * a.m)),
  perform: fitted({ foot: 'back' }, (a, b, t, c) => {
    const H = c.hit;
    const W = H - t;
    const r = b.rootAt(H);
    const to: Spot = [r[0] - c.dir[0] * c.gap, r[2] - c.dir[2] * c.gap];
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const ht = a.build.hip;
    const R = mul(rightOfDir(c.dir), a.m);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.5, yaw).go(t, H - 2, to, 'inOut');
    a.step('front', t, t + W * 0.45, ahead([to[0], 0, to[1]], c.dir, 0.05), yaw + 0.5 * a.m, { height: 0.02 });
    a.set(t, H - 4, { h: ht - 0.09, lean: 0.12, hip: -0.3, twist: 0, sway: 0 }).set(H - 4, H, { h: ht - 0.05, lean: -0.1, hip: 0.75, twist: -0.8, sway: -0.12 }, 'in');
    a.foot('back', t + W * 0.4, H - 3, (f) => { const k = a.bones(f); const p = add([k.root[0], 0, k.root[2]], add(mul(c.dir, 0.02), mul(R, 0.34))); return { p: [p[0], a.actor.groundAt(p[0], p[2]) + 0.05, p[2]], d: norm(add(c.dir, [0, 0.2, 0])), g: 0 }; }, { knee: [0.3, 0, 1] });
    const d = norm(add(mul(c.dir, 1), add([0, 0.25, 0], mul(R, 0.2))));
    const on = (p: Vec3) => ({ p: add(p, mul(d, a.build.foot * 0.45)), d, g: 0 });
    a.foot('back', H - 3, H, on(c.at), { ease: 'in', knee: [0.3, 0, 1] }).foot('back', H, H + 5, on(add(c.at, add(mul(R, -0.4), [0, 0.12, 0]))), { ease: 'out', knee: [0.3, 0, 1] });
    // The hands turn him the other way, like a wheel.
    a.hand('front', t, H - 3, { right: -0.16, up: 0.62, forward: 0.44 }).hand('back', t, H - 3, { right: 0.18, up: 0.4, forward: 0.44 });
    a.hand('front', H - 3, H + 4, { right: -0.38, up: 0.16, forward: 0.2 }, { ease: 'out' }).hand('back', H - 3, H + 4, { right: 0.06, up: 0.7, forward: 0.4 }, { ease: 'out' });
    const e = spot(a, 'back', to, yaw);
    a.foot('back', H + 6, H + 12, a.stand(e.at[0], e.at[1], e.yaw, e.heel), { knee: [0.25, 0, 1] });
    guard(a, H + 6, H + 15);
    plant(a, H + 13, 6, { at: to, yaw });
    return { at: c.at, end: H + 14 };
  }),
});

/** Sleeve and collar, forehead towards forehead: they push, pull and turn like dancers, and each waits for the other one's weight. */
defineMove('grip fight', {
  styles: ['judo'], words: ['fights for the grip', 'they grapple', 'tug of war', 'kumi kata'], needs: 0.2, holds: true, distance: 0.74, frames: { wind: 14, recover: 66 }, zone: 'body', direction: [0, 0, -1], power: 0.35, kind: 'block', often: 0.7,
  answers: { hit: ['stagger'], avoid: ['back', 'sidestep', 'sinks the hips'] }, contact: chest,
  perform: (a, b, t, c) => {
    const H = c.hit;
    const q = viewSide(a, c.dir);
    const g = grips(a, b, t, c, q);
    if (c.missed) return none(c);
    const F = 48;
    const E = H + F;
    const A = a.rootAt(H);
    const P = b.rootAt(H);
    const M: Vec3 = [(A[0] + P[0]) / 2, 0, (A[2] + P[2]) / 2];
    const half = Math.hypot(A[0] - P[0], A[2] - P[2]) / 2;
    const R = rightOfDir(c.dir);
    b.cut(H);
    // Round each other to and fro, and with every tug the middle goes along.
    const w = (f: number) => smooth((f - H) / 7);
    const angle = (f: number) => 0.62 * Math.sin((f - H) * 0.132) * w(f) * (1 - smooth((f - E + 8) / 8));
    const tug = (f: number) => 0.13 * Math.sin((f - H) * 0.36) * w(f);
    const way = (f: number): Vec3 => norm(add(mul(c.dir, Math.cos(angle(f))), mul(R, Math.sin(angle(f)))));
    const place = (k: number) => (f: number): Spot => { const d = way(f); return [M[0] + c.dir[0] * tug(f) + d[0] * half * k, M[2] + c.dir[2] * tug(f) + d[2] * half * k]; };
    const y = [near(a.value('yaw', H), yawOf(c.dir)), near(b.value('yaw', H), yawOf(mul(c.dir, -1)))];
    for (const [i, f] of [a, b].entries()) {
      const at = place(i ? 1 : -1);
      f.go(H, H + 0.01, at, 'linear').key('yaw', H, H + 4, (x) => near(y[i], yawOf(mul(way(x), i ? -1 : 1))));
      f.set(H, H + 5, { hip: 0, twist: 0, alive: 0, shiftF: 0, shiftR: 0, look: 1, h: f.build.hip - 0.11 });
      f.key('lean', H, H + 5, (x) => 0.07 + (i ? 0.09 : -0.09) * Math.sin((x - H) * 0.36 + 0.5)).key('sway', H, H + 5, (x) => 0.12 * Math.sin((x - H) * 0.132 + (i ? 0.4 : 0)) * w(x) * f.mAt(x));
      for (let n = 0, x = H + 1 + i * 2; x < E - 3; n++, x += 6) {
        const h: Half = n % 2 ? 'back' : 'front';
        const p = at(x + 7); const yy = near(y[i], yawOf(mul(way(x + 7), i ? -1 : 1)));
        const s = spot(f, h, p, yy);
        f.step(h, x, x + 5.6, s.at, s.yaw, { height: 0.015 });
      }
      f.face('effort', H + 3, 0.4);
    }
    // Four hands, and every one has hold of something.
    const other = g.his === 'L' ? 'R' : 'L';
    a.hand(g.own, H, H + 0.01, lapel(b, q > 0 ? -1 : 1, a), { ease: 'linear', elbow: [0.9, -0.4, 0] });
    b.hand(other, H, H + 5, lapel(a, q > 0 ? -1 : 1, b), { elbow: [0.9, -0.4, 0] });
    // Sleeve against sleeve: the two lower hands meet between them.
    const low = (f: number): Vec3 => { const d = way(f); const p = a.rootAt(f); const o = b.rootAt(f); return [(p[0] + o[0]) / 2 - R[0] * q * 0.2 + d[0] * 0, a.bones(f).hips[1] + 0.3 + 0.03 * Math.sin((f - H) * 0.4), (p[2] + o[2]) / 2 - R[2] * q * 0.2]; };
    b.hand(g.his, H, H + 5, (f) => add(low(f), mul(way(f), -0.035)), { elbow: [0.9, -0.4, 0] });
    a.hand(g.pull, H, H + 5, (f) => add(low(f), mul(way(f), 0.05)), { elbow: [0.9, -0.4, 0] });
    // One tug too many: he comes along, and stands open.
    b.cut(E); a.cut(E);
    b.face('shock', E, 1);
    const b0 = b.rootAt(E);
    const to = ahead(b0, c.dir, -0.12);
    b.go(E, E + 6, to, 'out').set(E, E + 5, { lean: 0.6, neckF: 0.15, h: b.build.hip - 0.12, look: 0.4 }, 'out');
    plant(b, E + 0.5, 8, { at: to, yaw: b.value('yaw', E), first: 'front' });
    b.hand(g.his, E, E + 5, (f) => add(b.shoulder(f, g.his), add(mul(c.dir, -0.4), [0, -0.24, 0])), { ease: 'out' });
    a.go(E, E + 6, ahead(a.rootAt(E), c.dir, -0.24), 'out').set(E, E + 5, { lean: -0.16, h: a.build.hip - 0.17, hip: -0.3 }, 'out');
    plant(a, E + 0.5, 8, { at: ahead(a.rootAt(E), c.dir, -0.24), yaw: a.value('yaw', E), first: 'back' });
    for (const h of [g.own, g.pull]) a.hand(h, E, E + 4, { right: (h === a.lead ? -1 : 1) * 0.26, up: h === g.own ? 0.56 : 0.24, forward: 0.2 }, { ease: 'out' });
    guard(a, E + 8, E + 15);
    guard(b, E + 14, E + 25);
    return { at: a.handAt(H, g.own), end: E + 10, free: E + 22, open: E + 6 };
  },
});

/** The hips drop a hand and go away, the feet stand wide: there is nothing to lift, and nobody to turn under. */
defineAnswer('sinks the hips', {
  avoids: true, own: true, words: ['drops his weight', 'stops the throw', 'gets heavy', 'blocks the throw'], needs: 0.25, time: 6,
  against: (m) => m.kind === 'throw' || m.zone === 'legs',
  perform: (b, a, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 6, b.start);
    const P = b.rootAt(h);
    b.cut(t);
    const d = dirTo(a, b, h);
    const to = ahead(P, d, 0.24);
    b.go(t, h, to, 'out').set(t, h, { h: b.build.hip - 0.24, lean: 0.5, hip: 0, twist: 0, shiftF: -0.08, alive: 0 }, 'out');
    plant(b, t, h - t, { at: to, yaw: b.value('yaw', t), wide: 1.6, height: 0.03 });
    // Both hands come down on his forearms.
    for (const k of HALVES) b.hand(k, t, h - 2, { right: sideOf(k) * 0.16, up: 0.6, forward: 0.3 }, { ease: 'out' }).hand(k, h - 2, h + 2, { right: sideOf(k) * 0.14, up: 0.16, forward: 0.42 }, { ease: 'in' });
    b.face('effort', h - 2, 0.5).face('angry', h + 12, 0);
    guard(b, h + 7, h + 16);
    plant(b, h + 7, 9, { at: to, yaw: b.value('yaw', t) });
    return { free: h + 7 };
  },
});
defineAct('pulls the belt tight', { words: ['tightens the belt', 'fixes the belt', 'ties the belt'], perform: (f, _o, t) => {
  f.set(t, t + 8, { lean: 0.02, hip: 0, twist: 0, h: f.build.hip - 0.02, alive: 0 });
  plant(f, t, 9, { wide: 0.9 });
  const at = (k: number, out: number) => ({ right: k * out, up: 0.06, forward: 0.17 });
  for (const h of HALVES) f.hand(h, t, t + 9, at(sideOf(h), 0.04), { elbow: [1, -0.1, 0] }).hand(h, t + 15, t + 18, at(sideOf(h), 0.27), { ease: 'in', elbow: [1, 0, -0.2] }).hand(h, t + 24, t + 29, at(sideOf(h), 0.06), { elbow: [1, -0.1, 0] }).hand(h, t + 31, t + 34, at(sideOf(h), 0.29), { ease: 'in', elbow: [1, 0, -0.2] });
  f.pulse('headPitch', t + 4, 0.25, 5, 8, 6).pulse('squash', t + 16, 0.02, 2, 0, 6).pulse('squash', t + 32, 0.025, 2, 0, 6);
  guard(f, t + 40, t + 49);
  plant(f, t + 40, 9);
  return t + 46;
} });

defineArt('judo', {
  words: ['jiu-jitsu', 'jujitsu', 'judoka', 'bjj'],
  about: 'Takes hold, breaks the balance, and then the ground does the rest',
  stance: 'judo', keepsHands: true,
  moves: { 'grip fight': 2.2, 'foot sweep': 2.4, 'big reap': 0.9, 'shoulder throw': 0.6, 'hip throw': 0.6, 'circle throw': 0.45, push: 1 },
  answers: { 'sinks the hips': 3, sidestep: 1.8, catch: 1, parry: 1, back: 0.8, roll: 0.8 },
  combos: [['grip fight', 'big reap'], ['grip fight', 'shoulder throw'], ['push', 'circle throw'], ['foot sweep', 'big reap'], ['grip fight', 'circle throw']],
  finishes: ['circle throw', 'shoulder throw', 'big reap'],
  distance: 1.2, rest: [12, 26], circles: 0.5,
  acts: { opens: ['formal bow', 'pulls the belt tight'], between: ['circles'], teases: ['pulls the belt tight'], wins: ['pulls the belt tight', 'bows'] },
  weak: { far: 1.4, punch: 1.45, kick: 1.35, blade: 1.3, throw: 0.8 },
});
