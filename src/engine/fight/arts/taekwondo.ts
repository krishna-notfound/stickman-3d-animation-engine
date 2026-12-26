/** Taekwondo: sideways, hopping, the hands low, and the legs do the talking. */
import { launch } from '../falls.ts';
import { landOn } from '../leaps.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Hit } from '../moves.ts';
import type { Fighter, FootAt, Half } from '../rig.ts';
import { yawOf } from '../space.ts';
import { defineStance } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, fitted, headSpot, rightOfDir } from '../strikes.ts';
import { defineArt } from '../skill/arts.ts';
import { add, ahead, clear, gait, guard, HALVES, mul, near, norm, reachable, sideOf, sub, trunkSpot, type Spot } from './kit.ts';
import type { Vec3 } from '../../math.ts';

defineStance('taekwondo', {
  front: [0.02, 0.2, 0.35, 0.35], back: [-0.02, -0.21, 1.15, 0.45], low: 0.05, turn: 1.3, lean: -0.06, twist: 0.1,
  hands: { front: [-0.1, 0.12, 0.24], back: [-0.02, 0.4, 0.2] }, elbows: { front: [0.6, -0.6, -0.5], back: [0.8, -0.8, 0] }, alive: 0.6,
  goes: gait({ length: 0.34, lift: 0.05, hop: 0.06, body: (a, t0, t1) => { a.pulse('h', t0 + (t1 - t0) * 0.15, 0.06, (t1 - t0) * 0.35, 0, (t1 - t0) * 0.4, 'out'); } }),
  // Up and down on the balls of the feet, a hop every eleven frames, not quite even.
  idle: (t, seed) => { const u = ((t + seed * 4.3) / 11) % 1; const up = u < 0.55 ? Math.sin((u / 0.55) * Math.PI) : 0; const down = u >= 0.55 ? Math.sin(((u - 0.55) / 0.45) * Math.PI) : 0; return { hop: 0.035 * up, body: { h: 0.045 * up - 0.03 * down }, front: [0, -0.02 * up, 0], back: [0, -0.025 * up, 0] }; },
});
defineStyle('taekwondo', { stance: 'taekwondo', tempo: 0.9 });

const UP: Vec3 = [0, 1, 0];
/** The sole on a point, the toes along `d`. */
const sole = (a: Fighter, p: Vec3, d: Vec3): FootAt => ({ p: add(p, mul(d, a.build.foot * 0.5)), d, g: 0 });
/** The heel on a point. */
const heel = (a: Fighter, p: Vec3, d: Vec3): FootAt => ({ p: add(p, mul(d, a.build.foot)), d, g: 0 });
const place = (b: Fighter, H: number, dir: Vec3, gap: number): Spot => { const r = b.rootAt(H); return [r[0] - dir[0] * gap, r[2] - dir[2] * gap]; };
const v3 = (p: Spot): Vec3 => [p[0], 0, p[1]];
/** The kicking foot comes down, the other one after it, and he is in his stance. */
function down(a: Fighter, foot: Half, t: number, land: number, at: Spot, yaw: number, knee: Vec3 = [0.25, 0, 1]): number {
  const e = spot(a, foot, at, yaw);
  const o: Half = foot === 'front' ? 'back' : 'front';
  a.foot(foot, t, land, a.stand(e.at[0], e.at[1], e.yaw, e.heel), { knee });
  const w = spot(a, o, at, yaw);
  a.step(o, land + 1, land + 7, w.at, w.yaw, { heel: w.heel, height: 0.03 });
  a.go(t, land, at).pulse('h', land - 1, -0.05, 2, 1, 6);
  guard(a, t - 2, land + 3);
  return land + 3;
}

/** The leg goes up once and comes twice: into the ribs, back to the knee, and over the shoulder at the head. */
defineMove('double kick', {
  styles: ['taekwondo'], words: ['double round kick', 'kicks twice', 'body and head kick'], needs: 0.33, stretch: [0.85, 1.4], distance: 0.8, frames: { wind: 23, recover: 13 }, zone: 'head', direction: [-0.85, 0, 0.5], power: 0.7, kind: 'kick',
  answers: { hit: ['snap', 'spin', 'down', 'fly'], avoid: ['duck', 'lean', 'block', 'drunken sway'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0.95 * a.m, 0.4, 0.02), 'foot', { side: 0.75 * a.m, off: 0.02 }),
  // The ribs answer at once; what follows belongs to the answer.
  perform: (a, b, t, c) => { const r = twice(a, b, t, c); const one = c.hit - 9; const s = rightOfDir(c.dir); const k = b.bones(one).body.r; b.pulse('sway', one, (s[0] * k[0] + s[2] * k[2]) * a.m > 0 ? -0.2 * b.m : 0.2 * b.m, 2, 1, 6).pulse('lean', one, 0.16, 2, 1, 6).pulse('h', one, -0.03, 2, 1, 5); return r; },
});
const twice = fitted({ foot: 'back' }, (a, b, t, c) => {
    const H = c.hit;
    const one = H - 9;
    const W = one - t;
    const ht = a.build.hip;
    const to = place(b, H, c.dir, c.gap);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const R = mul(rightOfDir(c.dir), a.m);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.5, yaw).go(t, one - 2, to, 'inOut');
    a.step('front', t, t + W * 0.42, ahead(v3(to), c.dir, 0.02), yaw - 0.4 * a.m, { height: 0.03 }).pivot('front', one - 5, one, yaw + 1.2 * a.m, 0.5);
    a.set(t, t + W * 0.4, { h: ht - 0.06, lean: 0.06, hip: -0.6, twist: 0 }, 'out').set(t + W * 0.4, one - 3, { hip: 0.3, lean: -0.1, sway: -0.12, h: ht - 0.02 });
    const hip1 = { hip: 1.2, lean: -0.3, sway: -0.36, h: ht + 0.0, twist: -0.75, shiftF: 0.06 };
    a.set(one - 3, one, hip1, 'in').set(one + 1, H - 3, { lean: -0.34, sway: -0.42, h: ht + 0.01 }).set(H - 3, H, { hip: 1.28, lean: -0.44, sway: -0.54, h: ht + 0.05 }, 'in');
    const toe = norm(add(mul(c.dir, 0.78), add([0, 0.25, 0], mul(R, 0.5))));
    const ribs = reachable(a, b, one, bodySpot(b, one, c.dir, 0.42, 0.02, 0.75 * a.m), 'foot', { side: 0.75 * a.m, off: 0.02, hop: -0.1 });
    const K: Vec3 = [1, 0.6, 0.5];
    const chamber = a.legAt('back', 0.24, -0.04, 0.12, [0, -0.7, 0.7]);
    a.foot('back', t + W * 0.4, one - 3, chamber, { knee: K, arc: 0.03 });
    a.foot('back', one - 3, one, sole(a, ribs, toe), { ease: 'in', knee: K }).foot('back', one, one + 1.4, sole(a, add(ribs, mul(R, -0.03)), toe), { ease: 'out', knee: K });
    a.foot('back', one + 1.4, H - 3.4, a.legAt('back', 0.26, 0.04, 0.14, [0, -0.6, 0.8]), { ease: 'inOut', knee: [1, 0.8, 0.5] });
    a.foot('back', H - 3.4, H - 1.5, sole(a, add(c.at, add(mul(R, 0.3), add([0, -0.12, 0], mul(c.dir, -0.15)))), toe), { ease: 'in', knee: [0.5, 1, 0.5] }).foot('back', H - 1.5, H, sole(a, c.at, toe), { ease: 'linear', knee: [0.5, 1, 0.5] });
    const far = c.missed ? 2.2 : 1;
    a.foot('back', H, H + 2, sole(a, add(c.at, add(mul(R, -0.22 * far), [0, -0.02, 0])), toe), { ease: 'out', knee: [0.5, 1, 0.5] });
    a.hand('front', t, one - 2, { right: -0.24, up: 0.3, forward: 0.2 }).hand('front', one - 3, one, { right: -0.3, up: 0.42, forward: 0.2 }).hand('back', one - 3, one, { right: 0.36, up: 0.08, forward: -0.18 }, { elbow: [0.8, -0.4, -0.3] });
    a.foot('back', H + 2, H + 6, a.legAt('back', 0.18, -0.12, 0.14, [0, -0.7, 0.7]), { knee: K });
    const end = down(a, 'back', H + 6, H + 11, ahead(v3(to), c.dir, 0.06), yaw);
    return { at: c.at, end: end - 1, hits: [{ frame: one, at: ribs, dir: norm(add(mul(R, -0.85), mul(c.dir, 0.4))), power: 0.4, kind: 'kick', by: a.name, on: b.name }] };
});

/** He turns his back, looks over the shoulder, and the heel goes straight out behind him, like the kick of a horse. */
defineMove('back kick', {
  styles: ['taekwondo'], words: ['dwi chagi', 'kicks backward', 'mule kick', 'donkey kick'], needs: 0.33, distance: 0.95, frames: { wind: 16, recover: 14 }, zone: 'body', direction: [0, 0.08, 1], power: 0.85, kind: 'kick', part: 'end', stretch: [0.8, 1.4],
  answers: { hit: ['fold', 'slides back', 'fly'], avoid: ['sidestep', 'back', 'block'] },
  contact: (a, b, h) => reachable(a, b, h, trunkSpot(b, h, dirTo(a, b, h), 0.5, 0.025), 'foot', { off: 0.025 }),
  perform: fitted({ foot: 'back' }, (a, b, t, c) => {
    const H = c.hit;
    const W = H - t;
    const ht = a.build.hip;
    const to = place(b, H, c.dir, c.gap);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const turn = yaw - a.m * Math.PI;
    const R = mul(rightOfDir(c.dir), a.m);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.22, yaw + 0.12 * a.m).key('yaw', t + W * 0.2, H - 3, turn, 'inOut');
    // First the head: he sees where it goes before the leg does.
    a.key('look', t + W * 0.2, t + W * 0.4, 0).key('look', t + W * 0.5, H - 2, 1);
    a.go(t, H - 3, to, 'inOut');
    const base = ahead(v3(to), c.dir, 0.06);
    a.step('front', t, t + W * 0.4, base, yaw - 0.8 * a.m, { height: 0.03, heel: 0.3 }).pivot('front', t + W * 0.42, H - 1, turn - 0.2 * a.m, 0.5);
    a.set(t, t + W * 0.35, { h: ht - 0.1, lean: 0.12, hip: 0, twist: 0, sway: 0 }, 'inOut').set(t + W * 0.4, H - 3, { lean: 0.3, h: ht - 0.05, twist: -0.25 });
    a.set(H - 3, H, { lean: 0.98, h: ht + 0.0, shiftF: 0.05, neckF: -0.25, twist: -0.35 }, 'in');
    a.foot('back', t + W * 0.4, H - 3, a.legAt('back', 0.02, -0.26, 0.2, [0, -0.8, 0.5]), { knee: [0.05, 0.8, 1] });
    const d = norm(add([0, -0.96, 0], add(mul(c.dir, -0.12), mul(R, 0.1))));
    a.foot('back', H - 3, H, sole(a, c.at, d), { ease: 'in', knee: [0.1, -0.4, 1] }).foot('back', H, H + 3, sole(a, add(c.at, mul(c.dir, c.missed ? 0.16 : 0.035)), d), { ease: 'out', knee: [0.1, -0.4, 1] });
    a.hand('front', t + W * 0.3, H - 2, { right: -0.18, up: 0.34, forward: 0.22 }).hand('back', t + W * 0.3, H - 2, { right: 0.1, up: 0.42, forward: 0.22 }).hand('front', H - 3, H, { right: -0.26, up: 0.3, forward: 0.24 }).hand('back', H - 3, H, { right: 0.24, up: 0.14, forward: -0.1 });
    // Bent again before it comes down, and the turn goes on until he faces him.
    const off = H + 7;
    a.foot('back', H + 3, off, a.legAt('back', 0.06, -0.3, 0.16, [0, -0.8, 0.5]), { knee: [0.05, 0.8, 1] }).set(H + 3, off + 2, { lean: 0.15, h: ht - 0.05, neckF: 0, twist: 0, shiftF: 0 });
    const y2 = yaw - a.m * Math.PI * 2;
    a.key('yaw', H + 5, H + 14, y2, 'inOut').pivot('front', H + 5, H + 13, y2 - 0.35 * a.m, 0.5);
    const end = down(a, 'back', off, H + 13, ahead(v3(to), c.dir, -0.06), y2);
    return { at: c.at, end };
  }),
});

/** The straight leg goes up beside his ear, stands there for a moment, and falls like an axe. */
defineMove('axe kick', {
  styles: ['taekwondo'], words: ['heel drop', 'naeryeo chagi', 'hammer kick', 'heel from above'], needs: 0.33, stretch: [0.9, 1.4], distance: 0.66, frames: { wind: 20, recover: 16 }, zone: 'head', direction: [0, -0.9, 0.3], power: 0.85, kind: 'kick', part: 'end',
  answers: { hit: ['snap', 'knees', 'down'], avoid: ['back', 'sidestep', 'block', 'lean'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0, -0.62, 0.02), 'foot', { hop: 0.42, off: 0.02 }),
  perform: fitted({ foot: 'back' }, (a, b, t, c) => {
    const H = c.hit;
    const W = H - t;
    const ht = a.build.hip;
    const to = place(b, H, c.dir, c.gap);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const off = H - 9;
    const T = 15;
    const start = ahead(v3(to), c.dir, -0.2);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.35, yaw).go(t, off, start, 'inOut').go(off, H, to, 'linear');
    a.step('front', t, t + W * 0.34, ahead(v3(start), c.dir, 0.06), yaw - 0.35 * a.m, { height: 0.04 });
    a.set(t, off - 1, { h: ht - 0.14, lean: 0.2, hip: -0.3, twist: 0 }, 'inOut');
    for (const h of HALVES) a.hand(h, t, off, { right: sideOf(h) * 0.24, up: 0.06, forward: -0.18 }).hand(h, off, H - 3, { right: sideOf(h) * 0.42, up: 0.42, forward: 0.06 }, { ease: 'out', elbow: [1, 0, -0.4] });
    // Just off the ground, so that the leg comes from above also on the tallest head.
    const joint = (f: number): Vec3 => { const k = a.bones(f); return add(k.hips, mul(k.pelvis.r, (a.side('back') === 'R' ? 1 : -1) * a.build.waist * 0.45)); };
    const high = Math.max(0, c.at[1] - a.rootAt(H)[1] - ht - a.build.leg * 1.5);
    a.key('h', off, off + 0.01, (f) => { const u = Math.min(1, Math.max(0, (f - off) / T)); return ht - 0.1 + (0.16 + high * 1.1) * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.8; }, 'linear');
    const L = a.build.leg * 1.96;
    // Up past the own ear, a breath of stillness, and down.
    const leg = (an: number): ((f: number) => FootAt) => (f) => { const j = joint(f); const dir = add(mul(c.dir, Math.cos(an)), mul(UP, Math.sin(an))); const d = norm(add(mul(c.dir, -Math.sin(an) * 0.9), mul(UP, Math.cos(an) * 0.9 + 0.15))); return { p: add(add(j, mul(dir, L)), mul(d, a.build.foot)), d, g: 0 }; };
    a.foot('back', off - 3, off + 0.5, leg(-0.75), { ease: 'in', knee: [0.1, 0.2, 1] }).foot('back', off + 0.5, H - 4, leg(1.36), { ease: 'out', knee: [0.1, 0.2, 1] });
    const d = norm(add(mul(UP, 0.55), mul(c.dir, 0.75)));
    a.foot('back', H - 3.4, H, heel(a, c.at, d), { ease: 'in', knee: [0.1, 0.4, 1] });
    a.set(off, H - 4, { lean: -0.52, hip: 0.35, twist: -0.3, shiftF: 0.06 }, 'out').set(H - 3.4, H, { lean: -0.2 }, 'in').set(H, H + 5, { lean: 0.3 }, 'out');
    // Through him, down to the ground.
    const land = off + T;
    const e = ahead(v3(to), c.dir, 0.0);
    a.foot('back', H, H + 3, heel(a, add(c.at, add([0, -0.26, 0], mul(c.dir, -0.13))), norm(add(mul(UP, 0.2), c.dir))), { ease: 'out', knee: [0.1, 0.3, 1] });
    a.foot('front', off, off + 5, a.legAt('front', 0.05, -0.5, -0.12, [0, -0.9, 0.5]), { ease: 'out' }).foot('front', H, land, a.stand(ahead(v3(e), c.dir, 0.1)[0], ahead(v3(e), c.dir, 0.1)[1], yaw - 0.35 * a.m, 0), { ease: 'inOut' });
    a.set(land, land + 3, { h: ht - 0.14 }, 'out');
    const end = down(a, 'back', H + 4, land + 5, ahead(v3(e), c.dir, -0.12), yaw);
    return { at: c.at, end: clear(a, b, c, end) };
  }),
});

/** Straight up, and both legs open like a pair of scissors: one foot for him, one for whoever stands behind. */
defineMove('split kick', {
  styles: ['taekwondo'], words: ['scissor split', 'splits in the air', 'kicks to both sides', 'double side kick'], needs: 0.5, distance: 0.82, frames: { wind: 18, recover: 18 }, zone: 'body', direction: [0, 0.2, 1], power: 0.85, kind: 'kick', part: 'end', often: 0.7, stretch: [0.95, 1.3],
  answers: { hit: ['fly', 'fly', 'slides back'], avoid: ['back', 'sidestep'] },
  contact: (a, b, h) => trunkSpot(b, h, dirTo(a, b, h), 0.86, 0.025),
  perform: fitted({ foot: 'front' }, (a, b, t, c) => {
    const H = c.hit;
    const off = H - 8;
    const ht = a.build.hip;
    const to = place(b, H, c.dir, c.gap);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const back = mul(c.dir, -1);
    a.key('alive', t, t + 3, 0).key('yaw', t, off, yaw).go(t, off, to, 'inOut');
    plant(a, t, (off - t) * 0.85, { at: to, yaw, wide: 0.8 });
    a.set(t, off - 1, { h: ht - 0.24, lean: 0.4, hip: -0.9, twist: 0 }, 'inOut');
    for (const h of HALVES) a.hand(h, t, off - 1, { right: sideOf(h) * 0.2, up: 0.0, forward: -0.24 }).hand(h, off - 1, off + 4, { right: sideOf(h) * 0.12, up: 0.86, forward: 0.16 }, { ease: 'out' });
    const T = 16;
    const y0 = ht - 0.24;
    const top = Math.max(ht + 0.24, c.at[1] - a.rootAt(H)[1] - 0.06);
    // Highest exactly on the frame of the kick.
    a.key('h', off, off + 0.01, (f) => { const u = Math.min(1, Math.max(0, (f - off) / T)); return y0 + (top - y0) * (1 - (2 * u - 1) ** 2) + (ht * 0.64 - y0) * u ** 6; }, 'linear');
    a.set(off, off + 4, { lean: 0.1, hip: -1.35 }).set(off + 4, H, { lean: 0.22, look: 0.7 }, 'in');
    for (const h of HALVES) a.foot(h, off, off + 4.5, a.legAt(h, 0.06, -0.2, 0.18, [0, -0.6, 0.8]), { ease: 'out', knee: [0.5, 0.8, 0.8] });
    const toes = (d: Vec3) => norm(add(UP, mul(d, 0.3)));
    a.foot('front', off + 4.5, H, sole(a, c.at, toes(c.dir)), { ease: 'in', knee: [0.6, 1, 0.4] }).foot('front', H, H + 3, sole(a, add(c.at, mul(c.dir, 0.03)), toes(c.dir)), { knee: [0.6, 1, 0.4] });
    // Whoever stands on the other side gets the other foot.
    const o = a.others.find((q) => { if (q === b || q.down) return false; const v = sub(q.rootAt(H), v3(to)); const l = Math.hypot(v[0], v[2]); return l > 0.45 && l < 1.15 && (v[0] * back[0] + v[2] * back[2]) / l > 0.8; });
    const other = (): Vec3 => { const k = a.bones(H); return add(k.hips, add(mul(back, a.build.leg * 1.95), [0, 0.02, 0])); };
    const spotO = o ? bodySpot(o, H, back, 0.8, 0.025) : null;
    a.foot('back', off + 4.5, H, (f) => sole(a, spotO ?? other(), toes(back)) ?? f, { ease: 'in', knee: [0.6, 1, 0.4] }).foot('back', H, H + 3, sole(a, spotO ?? other(), toes(back)), { knee: [0.6, 1, 0.4] });
    // The fists out over the shins.
    for (const h of HALVES) a.hand(h, off + 4, H, { right: 0.06 * sideOf(h), up: 0.34, forward: -sideOf(h) * 0.46 }, { ease: 'in', elbow: [0.4, 0.4, 0] }).hand(h, H + 4, off + T, { right: sideOf(h) * 0.34, up: 0.4, forward: 0.12 });
    landOn(a, off + T, to, yaw, { from: H + 3, low: 0.64 });
    guard(a, off + T + 4, off + T + 13);
    plant(a, off + T + 5, 8, { at: to, yaw });
    const hits: Hit[] = [];
    if (o && spotO) { o.cut(H); const l = launch(o, H, back, { dist: 1.7, power: 0.85, by: a.name, shape: 'fold' }); o.face('shock', H, 1.6).face('dizzy', l.land + 4, 0); o.free = l.still; hits.push({ frame: H, at: spotO, dir: back, power: c.power, kind: 'kick', by: a.name, on: o.name }, ...l.hits); }
    return { at: c.at, end: off + T + 11, hits };
  }),
});

/** One and a half turns in the air, the first leg only to climb on, and then the other one comes round at the height of the head. */
defineMove('540 kick', {
  styles: ['taekwondo'], words: ['tornado', '540', 'whirlwind kick', 'flying spin kick', 'flying tornado'], needs: 0.67, distance: 0.8, start: 1.35, frames: { wind: 30, recover: 18 }, zone: 'head', direction: [-0.9, 0, 0.45], power: 0.95, kind: 'kick', part: 'end', often: 0.5, stretch: [1, 1.25],
  answers: { hit: ['spin', 'fly', 'fly'], avoid: ['duck', 'roll', 'back'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0.95 * a.m, 0.25, 0.02), 'foot', { hop: 0.3, side: 0.75 * a.m, off: 0.02 }),
  perform: fitted({ foot: 'back' }, (a, b, t, c) => {
    const H = c.hit;
    const W = H - t;
    const off = H - 13;
    const T = 21;
    const ht = a.build.hip;
    const to = place(b, H, c.dir, c.gap);
    const P = a.rootAt(t);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const R = mul(rightOfDir(c.dir), a.m);
    const coil = yaw - 1.0 * a.m;
    const D = (to[0] - P[0]) * c.dir[0] + (to[1] - P[2]) * c.dir[2];
    a.key('alive', t, t + 3, 0).key('yaw', t, off - 1, coil, 'inOut');
    // One long step, down, and everything goes round.
    a.go(t, off, ahead(P, c.dir, D * 0.45), 'inOut').go(off, H, to, 'linear');
    a.step('front', t, t + (off - t) * 0.5, ahead(P, c.dir, D * 0.45 + 0.14), yaw - 0.7 * a.m, { height: 0.05 }).step('back', t + (off - t) * 0.4, t + (off - t) * 0.85, ahead(add(P, mul(R, 0.12)), c.dir, D * 0.45 - 0.14), coil - 0.3 * a.m, { height: 0.05, heel: 0.4 });
    a.set(t, off - 1, { h: ht - 0.22, lean: 0.34, hip: -0.2, twist: -0.4, sway: 0 }, 'inOut');
    for (const h of HALVES) a.hand(h, t, off - 1, { right: sideOf(h) * 0.36, up: 0.14, forward: h === 'front' ? 0.0 : -0.26 }).hand(h, off - 1, off + 5, { right: sideOf(h) * 0.08, up: 0.46, forward: 0.2 }, { ease: 'out' });
    const full = 2 * Math.PI + 1.0;
    a.key('yaw', off - 1, off - 0.99, (f) => coil * a.m + full * Math.min(1, Math.max(0, (f - off + 1) / (H - off + 1))) ** 0.92, 'linear').key('look', off, off + 2, 0).key('look', H - 4, H - 1, 1);
    const h1 = ht + 0.34;
    a.key('h', off, off + 0.01, (f) => { const u = Math.min(1, Math.max(0, (f - off) / T)); return (ht - 0.22) + (h1 - ht + 0.22) * (1 - Math.abs(2 * u - 1.06) ** 2.2) + (ht * 0.62 - ht + 0.22) * u ** 5; }, 'linear');
    a.set(off, off + 5, { lean: 0.05, hip: 0, twist: 0.2 }).set(H - 4, H, { hip: 1.2, lean: -0.42, sway: -0.45, twist: -0.75 }, 'in');
    // The first knee pulls him up; then the legs change.
    a.foot('front', off - 1, off + 6, a.legAt('front', 0.1, -0.14, 0.26, [0, -0.6, 0.8]), { ease: 'out', knee: [0.3, 0.9, 1] }).foot('front', off + 7, H, a.legAt('front', 0.06, -0.42, -0.16, [0, -1, 0.1]), { knee: [0.3, 0.2, 1] });
    a.foot('back', off, off + 8, a.legAt('back', 0.12, -0.36, -0.1, [0, -1, 0.2]), { knee: [0.4, 0.2, 1] });
    const toe = norm(add(mul(c.dir, 0.78), add([0, 0.2, 0], mul(R, 0.5))));
    a.foot('back', H - 4.5, H - 2, sole(a, add(c.at, add(mul(R, 0.4), add([0, -0.1, 0], mul(c.dir, -0.2)))), toe), { ease: 'in', knee: [1, 0.7, 0.5] }).foot('back', H - 2, H, sole(a, c.at, toe), { ease: 'linear', knee: [0.5, 1, 0.5] });
    a.foot('back', H, H + 2, sole(a, add(c.at, mul(R, c.missed ? -0.5 : -0.24)), toe), { ease: 'out', knee: [0.5, 1, 0.5] }).foot('back', H + 2, H + 6, a.legAt('back', 0.16, -0.36, 0.14, [0, -0.7, 0.7]), { knee: [0.6, 0.6, 1] });
    a.hand('front', H - 4, H, { right: -0.36, up: 0.42, forward: 0.1 }).hand('back', H - 4, H, { right: 0.4, up: 0.14, forward: -0.14 });
    const land = off + T;
    const y1 = yaw + 2 * Math.PI * a.m;
    a.key('yaw', H + 0.02, H + 0.03, y1, 'linear').set(H + 2, land, { hip: 0, lean: 0.3, sway: 0, twist: 0 });
    const s = spot(a, 'front', to, y1);
    a.foot('front', H + 2, land, a.stand(s.at[0], s.at[1], s.yaw, 0), { knee: [0.25, 0, 1] });
    const q = spot(a, 'back', to, y1);
    a.foot('back', H + 6, land + 2, a.stand(q.at[0], q.at[1], q.yaw, 0.3), { knee: [0.25, 0, 1] });
    a.set(land, land + 3, { h: ht * 0.64 }, 'out');
    guard(a, land + 4, land + 14);
    plant(a, land + 5, 9, { at: to, yaw: y1 });
    return { at: c.at, end: land + 11 };
  }),
});

/** The knee is up before the fist is on its way, and the sole keeps him where he is. */
defineAnswer('leg barrier', {
  avoids: true, own: true, words: ['stop kick', 'cut kick', 'keeps him away with the leg', 'raised leg'], needs: 0.3, time: 7,
  against: (m) => (m.kind === 'punch' || m.kind === 'throw') && (typeof m.start === 'number' ? m.start : m.start?.[0] ?? 0) < 1.2 && m.zone !== 'legs',
  perform: (b, a, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 8, b.start);
    const P = b.rootAt(h);
    b.cut(t);
    const d = dirTo(b, a, h);
    const yaw = near(b.value('yaw', t), yawOf(d));
    const ht = b.build.hip;
    // Just so far that the leg is nearly straight on his belly.
    const g = Math.hypot(a.rootAt(h)[0] - P[0], a.rootAt(h)[2] - P[2]);
    const to = ahead(P, d, g - 0.98 * (b.build.leg / 0.345));
    b.key('yaw', t, t + 4, yaw).go(t, h, to, 'out');
    b.step('back', t, t + 4, ahead(v3(to), d, -0.04), yaw - 1.4 * b.m, { height: 0.03 });
    b.foot('front', t, h - 3, b.legAt('front', 0.06, -0.1, 0.24, [0, -0.3, 1]), { ease: 'out', knee: [0.6, 1, 0.6] });
    b.set(t, h, { hip: -1.35, lean: -0.44, twist: 0.3, h: ht - 0.01, alive: 0, shiftF: 0.06 }, 'inOut');
    b.hand('front', t, h, { right: -0.16, up: 0.3, forward: 0.2 }).hand('back', t, h, { right: 0.12, up: 0.42, forward: 0.18 });
    const on = bodySpot(a, h, mul(d, 1), 0.32, 0.025);
    const toe = norm(add([0, 0.5, 0], add(mul(rightOfDir(d), 0.8 * b.m), mul(d, 0.2))));
    b.foot('front', h - 3, h, sole(b, on, toe), { ease: 'in', knee: [1, 0.6, 0.4] });
    // He runs into it, and is given back.
    const p = a.rootAt(h);
    const away = ahead(p, d, 0.22);
    a.go(h, h + 7, away, 'out').pulse('lean', h, 0.28, 2, 2, 9).pulse('h', h, -0.05, 2, 1, 7);
    a.face('shock', h, 1);
    plant(a, h + 2, 9, { at: away, yaw: a.value('yaw', h), first: 'back' });
    b.foot('front', h, h + 4, sole(b, add(on, mul(d, 0.16)), toe), { ease: 'out', knee: [1, 0.6, 0.4] });
    b.foot('front', h + 4, h + 9, b.legAt('front', 0.06, -0.18, 0.2, [0, -0.5, 0.9]), { knee: [0.6, 0.9, 0.7] });
    b.face('effort', h - 2, 0.3).face('smug', h + 4, 0.2).face('angry', h + 18, 0);
    const e = spot(b, 'front', to, yaw);
    b.foot('front', h + 9, h + 14, b.stand(e.at[0], e.at[1], e.yaw, e.heel));
    guard(b, h + 6, h + 15);
    plant(b, h + 14, 6, { at: to, yaw });
    return { free: h + 13, end: h + 11, hits: [{ frame: h, at: on, dir: d, power: 0.3, kind: 'kick', by: b.name, on: a.name }] };
  },
});
/** Stands on one leg, the other one goes up beside his ear and stays there. He looks at you all the time. */
defineAct('shows the leg', { words: ['stretches the leg', 'leg up', 'shows a high kick', 'warms the legs'], perform: (f, _o, t) => {
  const ht = f.build.hip;
  const p = f.rootAt(t);
  const y = f.value('yaw', t);
  const d: Vec3 = [Math.sin(y), 0, Math.cos(y)];
  f.set(t, t + 9, { alive: 0, h: ht - 0.03, hip: -1.2, lean: 0, twist: 0 });
  f.step('back', t, t + 6, [p[0], p[2]], y - 1.5 * f.m, { height: 0.03 });
  f.foot('front', t + 5, t + 13, f.legAt('front', 0.06, 0.02, 0.2, [0, -0.5, 0.9]), { knee: [0.5, 1, 0.8] });
  const up = (f0: number): FootAt => { const k = f.bones(f0); const l = f.build.leg * 1.97; const an = 1.18 + 0.02 * Math.sin(f0 * 0.5); const v = add(mul(d, Math.cos(an)), mul(UP, Math.sin(an))); const e = norm(add(mul(UP, 0.35), mul(d, -0.95))); return { p: add(add(k.hips, mul(v, l)), mul(e, f.build.foot)), d: e, g: 0 }; };
  f.foot('front', t + 13, t + 24, up, { ease: 'inOut', knee: [0.6, 0.6, 0.6] });
  f.set(t + 12, t + 24, { lean: -0.5, h: ht });
  f.hand('front', t, t + 14, { right: -0.1, up: 0.36, forward: 0.26 }).hand('back', t, t + 14, { right: 0.02, up: 0.42, forward: 0.2 });
  f.face('neutral', t + 6, 0).face('smug', t + 28, 0.3).face('angry', t + 58, 0);
  // Slowly back, under control: that is the difficult part.
  f.foot('front', t + 42, t + 51, f.legAt('front', 0.06, 0.0, 0.2, [0, -0.5, 0.9]), { knee: [0.5, 1, 0.8] });
  const e = spot(f, 'front', [p[0], p[2]], y);
  f.foot('front', t + 51, t + 58, f.stand(e.at[0], e.at[1], e.yaw, e.heel));
  guard(f, t + 48, t + 60);
  plant(f, t + 58, 7);
  return t + 62;
} });

defineArt('taekwondo', {
  words: ['tae kwon do', 'tkd'],
  about: 'Sideways and hopping, hands low: the foot does what others do with the hand',
  stance: 'taekwondo',
  moves: { 'round kick': 2, 'side kick': 2.4, 'double kick': 1.3, 'back kick': 1.7, 'axe kick': 0.7, 'front kick': 1, 'spin kick': 0.8, 'split kick': 0.4, '540 kick': 0.4, 'flying kick': 0.5 },
  answers: { 'leg barrier': 2.6, back: 2.5, lean: 1.5, sidestep: 1.2, hop: 1 },
  combos: [['double kick', 'back kick'], ['round kick', 'spin kick'], ['side kick', 'axe kick'], ['round kick', 'back kick'], ['front kick', 'double kick']],
  finishes: ['540 kick', 'axe kick', 'back kick', 'spin kick'],
  distance: 1.8, rest: [9, 22], circles: 0.5,
  acts: { opens: ['formal bow', 'shows the leg'], between: ['circles', 'backs off'], teases: ['shows the leg'], wins: ['bows', 'shows the leg'] },
  weak: { near: 1.3, throw: 1.2, legs: 1.1, kick: 0.8, far: 0.75 },
});
