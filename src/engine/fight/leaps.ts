/** Moves that leave the ground or go down to it: sweep, flying kick, flying punch, tackle, and flips. */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { ahead, G, getUp, lies } from './falls.ts';
import { defineAct, defineAnswer, defineMove, type MoveCall } from './moves.ts';
import type { FootAt, Half } from './rig.ts';
import type { Fighter } from './rig.ts';
import { yawOf } from './space.ts';
import { guard } from './stances.ts';
import { plant, spot } from './steps.ts';
import { bodySpot, dirTo, headSpot, legSpot, rightOfDir } from './strikes.ts';

const HALVES: Half[] = ['front', 'back'];
const side = (h: Half) => (h === 'front' ? -1 : 1);
const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));

/** Hips on a true arc from their height now to `y1`, higher by `over` in the middle. Returns the frames in the air. */
export function arc(a: Fighter, t: number, T: number, y1: number, g = G): void {
  const c = a.bones(t);
  const y0 = c.hips[1] - c.root[1];
  a.key('h', t, t + 0.01, (f) => { const u = clamp(f - t, 0, T); return lerp(y0, y1, u / T) + (g / 2) * u * (T - u); }, 'linear');
}
/** Both feet take the landing: deep in the knees, then up again. */
export function landOn(a: Fighter, t: number, at: [number, number], yaw: number, o: { low?: number; wide?: number; from?: number } = {}): void {
  HALVES.forEach((h, i) => { const s = spot(a, h, at, yaw, o.wide ?? 1.1); a.foot(h, o.from ?? t - 6, t + i, a.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'inOut' }); });
  a.set(t, t + 3, { h: a.build.hip * (o.low ?? 0.6), lean: 0.4 }, 'out');
}

defineMove('sweep', {
  needs: 0.3, asWritten: true,
  styles: ['martial', 'street', 'mass'], words: ['leg sweep', 'sweeps the legs'], kind: 'kick', distance: 0.86, frames: { wind: 15, recover: 14 }, zone: 'legs', direction: [-1, 0, 0.1], power: 0.55, often: 0.7,
  answers: { hit: ['trip'], avoid: ['hop', 'back'] },
  contact: (_a, b, h) => add(legSpot(b, h, 'front', 0.02), [0, 0.05, 0]),
  perform: (a, b, t, c) => {
    const r = b.rootAt(c.hit);
    const gap = c.gap * (a.build.leg / 0.345);
    const to: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const drop = t + 7;
    const m = a.m;
    a.go(t, drop, to).key('alive', t, t + 3, 0);
    const base = ahead([to[0], 0, to[1]], c.dir, 0.04);
    a.step('front', t, t + 5, base, yaw - 0.4 * a.m, { height: 0.03 });
    a.pivot('front', t + 5, c.hit - 7, yaw - (0.37 * Math.PI * 2 + 0.4) * a.m, 0.7);
    // Down on one leg, a hand on the ground, and the other leg goes round like a hand of a clock.
    a.set(t + 1, drop, { h: 0.27, lean: 0.62, hip: 0, twist: -0.3, sway: 0 }, 'inOut');
    const turn = (f: number) => { const u = clamp((f - (c.hit - 7)) / 17, 0, 1); return u * u * (3 - 2 * u); };
    const at = turn(c.hit);
    // Turned away first, like a spring.
    a.key('yaw', t + 1, c.hit - 7, yaw - at * Math.PI * 2 * a.m, 'inOut');
    a.key('yaw', c.hit - 7, c.hit - 6.99, (f) => yaw + (turn(f) - at) * Math.PI * 2 * m, 'linear');
    const ring = (f: number): FootAt => {
      const aim = sub(c.at, [base[0], 0, base[1]]);
      const R = Math.hypot(aim[0], aim[2]);
      const q = Math.atan2(aim[0], aim[2]) + (turn(f) - at) * Math.PI * 2 * m;
      const d: Vec3 = [Math.sin(q), 0, Math.cos(q)];
      const p = add([base[0], 0, base[1]], mul(d, R + 0.05));
      return { p: [p[0], a.actor.groundAt(p[0], p[2]) + 0.06, p[2]], d: norm(add(d, [0, 0.35, 0])), g: 0 };
    };
    a.foot('back', t + 3, c.hit - 5, ring, { knee: [0.7, 0.5, 0.6] });
    for (let i = 0; i < 4; i++) a.pivot('front', c.hit - 7 + i * 4, c.hit - 3 + i * 4, yaw + ((turn(c.hit - 3 + i * 4) - at) * Math.PI * 2 - 0.4) * a.m, 0.7);
    a.hand('front', t + 2, drop, { right: -0.24, up: 0.32, forward: 0.3 }, { elbow: [0.6, 0.2, -0.6] }).hand('back', t + 2, drop, { right: 0.36, up: 0.5, forward: -0.06 }, { elbow: [1, 0.2, -0.6] });
    const e = c.hit + 10;
    a.key('yaw', e, e + 0.01, yaw - at * Math.PI * 2 * a.m, 'linear').key('yaw', e + 0.02, e + 9, yaw);
    guard(a, e - 1, e + 11);
    plant(a, e, 10, { at: to, yaw, first: 'back' });
    return { at: c.at, end: e + 9 };
  },
});

/** Run-up, leap, one long picture in the air, and a landing in the knees. */
function flying(limb: 'foot' | 'fist') {
  return (a: Fighter, b: Fighter, t: number, c: MoveCall) => {
    const r = b.rootAt(c.hit);
    const p = a.rootAt(t);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const off = c.hit - 10;
    const T = 17;
    const land = off + T;
    a.key('alive', t, t + 3, 0).key('yaw', t, t + 5, yaw);
    // Two quick steps, then everything goes up.
    const far = Math.hypot(r[0] - p[0], r[2] - p[2]);
    const jump = far - c.gap - 0.55;
    const F = (off - t) / 2;
    a.go(t, off, ahead(p, c.dir, Math.max(0.1, jump)), 'fall');
    a.set(t, off - 3, { lean: 0.42, hip: 0, twist: 0, h: a.build.hip - 0.1 }).set(off - 3, off, { h: a.build.hip - 0.17, lean: 0.25 });
    const foot = (h: Half, k: number) => { const q = ahead(p, c.dir, k); const s = (a.side(h) === 'R' ? 1 : -1) * 0.07; return [q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s] as [number, number]; };
    a.step('back', t, t + F, foot('back', Math.max(0.1, jump) * 0.62), yaw, { height: 0.1, heel: 0.3 }).step('front', t + F * 0.9, off - 1, foot('front', Math.max(0.1, jump) + 0.1), yaw, { height: 0.1, heel: 0.5 });
    a.hand('front', t, off - 2, { right: -0.24, up: 0.1, forward: -0.24 }).hand('back', t, off - 2, { right: 0.24, up: 0.1, forward: -0.24 });
    const from = a.rootAt(off);
    const hitAt = add(r, mul(c.dir, -c.gap));
    const stop = add(r, mul(c.dir, -c.gap - (c.missed ? -0.1 : 0.12)));
    a.go(off, c.hit, [hitAt[0], hitAt[2]], 'linear').go(c.hit, land, [stop[0], stop[2]], 'out');
    void from;
    arc(a, off, T, a.build.hip * 0.72, G * (limb === 'foot' ? 1.5 : 1.25));
    if (limb === 'foot') {
      a.set(off, c.hit - 3, { lean: -0.05, hip: -0.9, twist: 0.3 }).set(c.hit - 3, c.hit, { lean: -0.55, hip: -1.35, twist: 0.3 }, 'in');
      a.foot('front', off, c.hit - 3, a.legAt('front', 0.06, -0.12, 0.3, [0, -0.3, 1]), { knee: [0.6, 1, 0.5] });
      const d = norm(add(mul(c.dir, 0.15), add([0, 0.5, 0], mul(rightOfDir(c.dir), 0.85 * a.m))));
      const on = (q: Vec3): FootAt => ({ p: add(q, mul(d, a.build.foot * 0.5)), d, g: 0 });
      a.foot('front', c.hit - 3, c.hit, on(c.at), { ease: 'in', knee: [1, 0.5, 0.4] }).foot('front', c.hit, c.hit + 2, on(add(c.at, mul(c.dir, c.missed ? 0.2 : 0.03))), { knee: [1, 0.5, 0.4] });
      a.foot('back', off + 1, off + 6, a.legAt('back', 0.05, -0.2, -0.12, [0, -1, -0.4]), { knee: [0.3, 0, 1] });
      a.hand('front', off, off + 7, { right: -0.26, up: 0.3, forward: 0.26 }).hand('back', off, off + 7, { right: 0.44, up: 0.5, forward: -0.06 }, { elbow: [1, 0, -0.5] });
    } else {
      a.set(off, c.hit - 3, { lean: -0.2, hip: -0.7, twist: -0.6 }).set(c.hit - 3, c.hit, { lean: 0.42, hip: 0.2, twist: 0.6 }, 'in');
      a.hand('back', off, c.hit - 3, { right: 0.36, up: 0.62, forward: -0.24 }, { ease: 'out', elbow: [1, 0.2, -0.6] }).hand('back', c.hit - 3, c.hit, c.at, { ease: 'in', elbow: [0.6, -0.2, -0.6] });
      a.hand('back', c.hit, c.hit + 3, add(c.at, add(mul(c.dir, c.missed ? 0.2 : 0.04), [0, -0.05, 0])), { ease: 'out' }).hand('front', off, off + 7, { right: -0.3, up: 0.4, forward: 0.2 });
      a.foot('front', off, off + 6, a.legAt('front', 0.06, -0.34, 0.24, [0, -0.8, 0.8]), { knee: [0.1, 0.4, 1] }).foot('back', off + 1, off + 7, a.legAt('back', 0.08, -0.42, -0.34, [0, -0.6, -1]), { knee: [0.2, 0, 1] });
    }
    landOn(a, land, [stop[0], stop[2]], yaw, { from: c.hit + 2 });
    guard(a, land + 5, land + 15);
    plant(a, land + 6, 9, { at: [stop[0], stop[2]], yaw });
    return { at: c.at, end: land + 13 };
  };
}
/** Try a flying move closer or higher until fist or foot reaches. */
function reaching(limb: 'foot' | 'fist') {
  const go = flying(limb);
  return (a: Fighter, b: Fighter, t: number, c: MoveCall) => {
    const back = a.mark();
    let gap = c.gap;
    for (let i = 0; ; i++) {
      const out = go(a, b, t, { ...c, gap });
      const k = a.bones(c.hit);
      const f = a.footAt('front', c.hit);
      const miss = limb === 'foot'
        ? Math.hypot(...sub(sub(f.p, mul(f.d, a.build.foot)), add(k.hips, mul(k.pelvis.r, (a.side('front') === 'R' ? 1 : -1) * a.build.waist * 0.45)))) - a.build.leg * 2.04
        : Math.hypot(...sub(c.at, a.shoulder(c.hit, 'back'))) - a.build.arm * 2.08;
      if (Math.abs(miss) < 0.015 || i > 8) return out;
      gap = clamp(gap - miss * 0.95, 0.4, 1.4);
      back();
    }
  };
}
defineMove('flying kick', {
  needs: 0.33,
  styles: ['martial', 'hero', 'mass'], words: ['jump kick', 'leaps and kicks', 'flying side kick'], kind: 'kick', distance: 0.95, start: 2.1, frames: { wind: 22, recover: 18 }, zone: 'body', direction: [0, 0.18, 1], power: 0.95, part: 'end', often: 0.7,
  answers: { hit: ['fly'], avoid: ['roll', 'sidestep'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.82, 0.025),
  perform: reaching('foot'),
});
defineMove('flying punch', {
  needs: 0.33,
  styles: ['hero', 'mass'], words: ['superman punch', 'jump punch', 'leaps and punches'], kind: 'punch', distance: 0.85, start: 2.1, frames: { wind: 22, recover: 16 }, zone: 'head', direction: [0, -0.15, 1], power: 0.95, part: 'end', often: 0.8,
  answers: { hit: ['down', 'fly', 'fly'], avoid: ['roll', 'sidestep', 'back'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, -0.1),
  perform: reaching('fist'),
});
defineMove('wall kick', {
  needs: 0.5,
  styles: ['martial', 'hero', 'mass'], words: ['kicks off the wall', 'runs up the wall', 'jumps off the wall'], kind: 'kick', distance: 0.95, frames: { wind: 40, recover: 18 }, zone: 'head', direction: [0, -0.1, 1], power: 0.95, part: 'end', often: 0,
  answers: { hit: ['fly', 'down', 'fly far'], avoid: ['roll', 'sidestep'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.1, 0.025),
  perform: (a, b, t, c) => {
    const p = a.rootAt(t);
    // The nearest wall that he can run to. Without one it is a plain flying kick, from where he stands.
    const wall = (a.place.walls ?? []).map((w) => { const n = norm([w.facing[0], 0, w.facing[2]]); return { n, far: (p[0] - w.at[0]) * n[0] + (p[2] - w.at[2]) * n[2] }; }).filter((w) => w.far > 0.5 && w.far < 3.6).sort((x, y) => x.far - y.far)[0];
    if (!wall) return reaching('foot')(a, b, c.hit - 22, c);
    const on = c.hit - 14;
    const up = on - 6;
    const yaw0 = a.value('yaw', t);
    const yawW = near(yaw0, yawOf(mul(wall.n, -1)));
    const run = wall.far - 0.95;
    const F = up - t;
    a.key('alive', t, t + 3, 0).key('yaw', t, t + 7, yawW).key('look', t, t + 5, 0);
    const d = mul(wall.n, -1);
    a.go(t, up, ahead(p, d, run), 'inOut').set(t, up - 4, { lean: 0.35, hip: 0, twist: 0, h: a.build.hip - 0.08 });
    const n = Math.max(2, Math.round(run / 0.7) + 1);
    for (let i = 0; i < n; i++) {
      const h: Half = (n - i) % 2 ? 'back' : 'front';
      const q = ahead(p, d, run * Math.min(1, (i + 1.3) / n));
      const s = (a.side(h) === 'R' ? 1 : -1) * 0.07;
      a.step(h, t + (i * F) / n, t + ((i + 1) * F) / n, [q[0] - Math.cos(yawW) * s, q[1] + Math.sin(yawW) * s], yawW, { height: 0.12, heel: 0.3 });
    }
    for (const h of HALVES) a.hand(h, t + 2, up, { right: side(h) * 0.24, up: 0.14, forward: -0.24 }).hand(h, up, up + 5, { right: side(h) * 0.3, up: 0.7, forward: 0.2 }, { ease: 'out' });
    // One foot on the wall, knee deep, and back over the room with a half turn.
    const near0 = ahead(p, d, wall.far - 0.42);
    a.go(up, on, near0, 'linear').key('h', up, on, 0.98, 'out').set(up, on, { lean: 0.1, flip: -0.25 });
    const spotW = add([p[0], a.actor.groundAt(p[0], p[2]) + 0.86, p[2]], mul(d, wall.far - 0.03));
    const sole: FootAt = { p: [spotW[0], spotW[1] + 0.1, spotW[2]], d: norm(add([0, 1, 0], mul(d, 0.12))), g: 0 };
    a.foot('front', up, on, sole, { knee: [0.3, 1, 0.4] }).foot('front', on, on + 3, sole, { knee: [0.3, 1, 0.4] }).foot('back', up, on, a.legAt('back', 0.08, -0.4, -0.1, [0, -1, 0]));
    const r = b.rootAt(c.hit);
    const yaw = yawW + near(0, yawOf(c.dir) - yawW);
    const gap = 0.74;
    const at: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
    const stop: [number, number] = [r[0] - c.dir[0] * (c.missed ? 0.3 : 0.66), r[2] - c.dir[2] * (c.missed ? 0.3 : 0.66)];
    const push = on + 3;
    const land = c.hit + 9;
    a.go(push, c.hit, at, 'linear').go(c.hit, land, stop, 'out').key('yaw', push - 1, c.hit - 3, yaw).key('look', push + 2, c.hit - 2, 1);
    const T = land - push;
    a.key('h', push, push + 0.01, (f) => { const u = clamp(f - push, 0, T); return lerp(0.98, a.build.hip * 0.72, u / T) + G * 0.8 * u * (T - u); }, 'linear');
    a.set(push, push + 4, { flip: 0.1, lean: 0 }).set(c.hit - 4, c.hit, { flip: 0, lean: -0.5, hip: -1.3, twist: 0.3 }, 'in');
    a.foot('front', push, c.hit - 3, a.legAt('front', 0.06, -0.1, 0.3, [0, -0.3, 1]), { knee: [0.6, 1, 0.5] });
    const toe = norm(add(mul(c.dir, 0.15), add([0, 0.5, 0], mul(rightOfDir(c.dir), 0.85 * a.m))));
    const kickAt = (q: Vec3): FootAt => ({ p: add(q, mul(toe, a.build.foot * 0.5)), d: toe, g: 0 });
    a.foot('front', c.hit - 3, c.hit, kickAt(c.at), { ease: 'in', knee: [1, 0.5, 0.4] }).foot('front', c.hit, c.hit + 2, kickAt(add(c.at, mul(c.dir, c.missed ? 0.2 : 0.03))), { knee: [1, 0.5, 0.4] });
    a.foot('back', push, push + 6, a.legAt('back', 0.05, -0.24, -0.1, [0, -1, -0.4]), { knee: [0.3, 0, 1] });
    a.hand('front', push, push + 7, { right: -0.28, up: 0.3, forward: 0.24 }).hand('back', push, push + 7, { right: 0.44, up: 0.5, forward: -0.06 }, { elbow: [1, 0, -0.5] });
    landOn(a, land, stop, yaw, { from: c.hit + 2 });
    guard(a, land + 5, land + 15);
    plant(a, land + 6, 9, { at: stop, yaw });
    return { at: c.at, end: land + 13 };
  },
});
defineMove('tackle', {
  styles: ['street', 'mass'], words: ['spear', 'charges', 'rams'], kind: 'slam', distance: 0.5, start: 1.9, frames: { wind: 17, recover: 34 }, zone: 'body', direction: [0, 0.12, 1], power: 0.7, often: 0.5,
  answers: { hit: ['taken down'], avoid: ['sidestep'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.3, 0),
  perform: (a, b, t, c) => {
    const r = b.rootAt(c.hit);
    const p = a.rootAt(t);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    // Head beside the hip of the other one, the shoulder in the belly.
    const R = rightOfDir(c.dir);
    const aside = mul(R, 0.27 * (R[2] > 0 ? -1 : 1));
    const gap = c.gap + 0.24;
    const at = add(add(r, mul(c.dir, -gap)), aside);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + 5, yaw).go(t + 2, c.hit, [at[0], at[2]], 'fall');
    a.set(t, c.hit - 5, { lean: 0.6, h: a.build.hip - 0.17, hip: 0, twist: 0 }).set(c.hit - 5, c.hit, { lean: 1.28, h: 0.62 }).key('look', c.hit - 5, c.hit, 0.2);
    const way = norm(sub(at, [p[0], 0, p[2]]));
    const D = Math.hypot(at[0] - p[0], at[2] - p[2]);
    const foot = (h: Half, k: number) => { const s = (a.side(h) === 'R' ? 1 : -1) * 0.07; return [p[0] + way[0] * k - Math.cos(yaw) * s, p[2] + way[2] * k + Math.sin(yaw) * s] as [number, number]; };
    const F = (c.hit - t) / 3;
    a.step('back', t, t + F, foot('back', D * 0.32), yaw, { height: 0.1, heel: 0.4 }).step('front', t + F * 0.9, t + F * 2, foot('front', D * 0.72), yaw, { height: 0.1, heel: 0.4 }).step('back', t + F * 1.9, c.hit, foot('back', D * 0.98), yaw, { height: 0.09, heel: 0.6 });
    for (const h of HALVES) a.hand(h, t, c.hit - 5, { right: side(h) * 0.22, up: 0.2, forward: 0.1 }).hand(h, c.hit - 5, c.hit, { right: side(h) * 0.26, up: 0.66, forward: 0.08 }, { elbow: [1, 0, 0.2] });
    if (c.missed) {
      // Nothing there: stumbles on and catches himself.
      const e = ahead(at, c.dir, 0.55);
      a.go(c.hit, c.hit + 9, e, 'out').step('front', c.hit, c.hit + 6, ahead(at, c.dir, 0.7), yaw, { height: 0.1 });
      a.set(c.hit + 6, c.hit + 14, { lean: 0.4 });
      guard(a, c.hit + 12, c.hit + 22);
      plant(a, c.hit + 11, 11, { at: e, yaw });
      return { end: c.hit + 22 };
    }
    // Goes down with him, on the front, and gets up first.
    const e = ahead(at, c.dir, 0.62);
    a.go(c.hit, c.hit + 11, e, 'out').key('flip', c.hit, c.hit + 10, Math.PI / 2).set(c.hit, c.hit + 10, { lean: 0, look: 0 }).key('h', c.hit, c.hit + 10, lies(a), 'fall');
    HALVES.forEach((h) => { a.foot(h, c.hit + 1, c.hit + 10, a.legAt(h, 0.12, -0.64, 0.03, [0.35, -1, 0.35])); a.hand(h, c.hit + 5, c.hit + 11, { right: side(h) * 0.24, up: 0.6, forward: 0.1 }); });
    a.down = true;
    return { at: c.at, end: getUp(a, c.hit + 14, 'quick') };
  },
});

// ---------------------------------------------------------------- flips
/** A flip over one's own length: low, both feet off, tucked, long again for the landing. `dir` 1 is forward. */
export function flip(a: Fighter, t: number, way: 1 | -1, o: { dist?: number; high?: number; tuck?: boolean } = {}): number {
  const yaw = a.value('yaw', t);
  const d: Vec3 = [Math.sin(yaw) * way, 0, Math.cos(yaw) * way];
  const T = 17;
  const up = t + 7;
  const p = a.rootAt(t);
  const to = ahead(p, d, o.dist ?? 1);
  a.key('alive', t, t + 3, 0);
  a.set(t, up - 1, { h: a.build.hip * 0.62, lean: 0.5, hip: 0, twist: 0, shiftF: 0, sway: 0 }, 'inOut');
  for (const h of HALVES) a.hand(h, t, up - 2, { right: side(h) * 0.24, up: 0.0, forward: -0.26 }).hand(h, up - 2, up + 3, { right: side(h) * 0.24, up: 0.84, forward: 0.16 }, { ease: 'out' }).hand(h, up + 4, up + 8, { right: side(h) * 0.12, up: 0.1, forward: 0.3 }).hand(h, up + T - 4, up + T + 1, { right: side(h) * 0.42, up: 0.42, forward: 0.16 });
  a.set(up - 1, up + 2, { lean: way > 0 ? 0.3 : -0.25, look: 0 }, 'out').set(up + 3, up + 7, { lean: 0.75, neckF: 0.3 }).set(up + T - 5, up + T, { lean: 0.35, neckF: 0, look: 1 });
  arc(a, up, T, a.build.hip * 0.62, G * (o.high ?? 1.35));
  a.go(up, up + T, to, 'linear');
  a.key('flip', up, up + 0.01, (f) => { const u = clamp((f - up) / (T - 1), 0, 1); return way * Math.PI * 2 * (0.15 * u + 0.85 * u * u * (3 - 2 * u)); }, 'linear').key('flip', up + T, up + T + 0.01, 0, 'linear');
  for (const h of HALVES) a.foot(h, up, up + 6, a.legAt(h, 0.09, -0.16, 0.24, [0, -0.6, 0.7]), { ease: 'inOut', knee: [0.2, 0.6, 1] });
  landOn(a, up + T, to, yaw, { from: up + T - 6, low: 0.6 });
  guard(a, up + T + 4, up + T + 13);
  plant(a, up + T + 5, 8, { at: to, yaw });
  return up + T + 11;
}
defineAct('backflip', { words: ['flips back', 'somersaults back', 'flip'], perform: (f, _o, t, n) => flip(f, t, -1, { dist: n }) });
defineAct('frontflip', { words: ['flips forward', 'somersault'], perform: (f, _o, t, n) => flip(f, t, 1, { dist: n ?? 0.8 }) });
defineAnswer('flips away', { avoids: true, words: ['backflips', 'flips out'], perform: (b, _a, hit) => {
  const t = Math.max(hit.frame - 11, b.start);
  b.cut(t);
  b.face('smug', t + 20, 0);
  return { free: flip(b, t, -1, { dist: 1.05 }) };
} });
