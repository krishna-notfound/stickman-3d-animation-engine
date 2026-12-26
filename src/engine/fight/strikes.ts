/**
 * Hand to hand: punches and kicks. The order is always the same, and it is what gives a blow weight: go down and turn away
 * (anticipation), push from the ground, hip first, then chest and shoulder, the fist last and fastest, one frame of full
 * stretch on the skin of the other one, a little further, and back to the guard in overlapping parts.
 */
import { add, clamp, dot, len, mul, norm, sub, type Vec3 } from '../math.ts';
import { defineMove, type MoveCall, type MoveDef, type Performed } from './moves.ts';
import type { FootAt, Half, Part } from './rig.ts';
import { Fighter } from './rig.ts';
import { flatDist, yawOf } from './space.ts';
import { guard } from './stances.ts';
import { spot } from './steps.ts';

const UP: Vec3 = [0, 1, 0];
export const FIST = 0.036;
/** To the right of a flat direction. */
export const rightOfDir = (d: Vec3): Vec3 => [-d[2], 0, d[0]];

/** A spot on the skin of `b` for somebody who comes along `dir`. `side` goes round to the right of the way, `down` lower. */
export function headSpot(b: Fighter, t: number, dir: Vec3, side = 0, down = 0.3, off = FIST * 0.6): Vec3 {
  const n = add(mul(dir, -Math.cos(side) * Math.cos(down)), add(mul(rightOfDir(dir), Math.sin(side) * Math.cos(down)), mul(UP, -Math.sin(down))));
  return add(b.headAt(t), mul(n, b.build.head + off));
}
export function bodySpot(b: Fighter, t: number, dir: Vec3, up = 0.42, off = FIST * 0.7, side = 0): Vec3 {
  const c = b.bones(t);
  const w = b.build;
  const n = norm(add(mul(dir, -Math.cos(side)), mul(rightOfDir(dir), Math.sin(side))));
  const wide = (w.waist * (1 - up) + w.chest * up) * 0.95;
  const deep = w.depth * (w.waist / 0.165) * (1.12 - 0.2 * up);
  return add(b.bodyAt(t, up), mul(n, Math.hypot(dot(n, c.chest.r) * wide, dot(n, c.chest.f) * deep) + off));
}
/** The belly, or the face of somebody who is bent over it. */
export const bellySpot = (b: Fighter, t: number, dir: Vec3, up: number, off?: number): Vec3 => (b.value('lean', t) > 0.38 ? headSpot(b, t, dir, 0, 0.75) : bodySpot(b, t, dir, up, off));
export const legSpot = (b: Fighter, t: number, h: Half = 'front', up = 0.2): Vec3 => { const f = b.footAt(h, t).p; const c = b.bones(t).hips; return add(f, mul(sub(c, f), up)); };

/** Come to the right distance: the front foot lands with the blow, the back one follows after it. */
export function lunge(a: Fighter, b: Fighter, t: number, c: MoveCall, o: { land?: number; close?: number; from?: number; stay?: Half; wide?: number } = {}): void {
  const r = b.rootAt(c.hit);
  const to: [number, number] = [r[0] - c.dir[0] * c.gap, r[2] - c.dir[2] * c.gap];
  const now = a.rootAt(t);
  const yaw = yawOf(c.dir);
  const y0 = a.value('yaw', t);
  const turn = y0 + Math.atan2(Math.sin(yaw - y0), Math.cos(yaw - y0));
  const D = Math.hypot(to[0] - now[0], to[1] - now[2]);
  const land = c.hit - (o.land ?? 0.6);
  const go = o.from ?? Math.max(t, land - 5 - D * 5);
  a.go(go, c.hit, to, 'inOut');
  a.key('yaw', t, c.hit - 1, turn);
  const off = (h: Half) => { const s = spot(a, h, to, turn, o.wide); const p = a.footAt(h, t).p; return Math.hypot(p[0] - s.at[0], p[2] - s.at[1]); };
  if (o.stay !== 'front' && off('front') > 0.05) { const s = spot(a, 'front', to, turn, o.wide); a.step('front', go, land, s.at, s.yaw, { height: 0.03 + D * 0.06 }); }
  if (o.stay !== 'back' && off('back') > 0.05) {
    const s = spot(a, 'back', to, turn, o.wide);
    // A long way: the back foot cannot wait for the end.
    if (D > 0.3) { const w = Math.max(0.55, 1 - 0.3 / D); const p = spot(a, 'back', [now[0] + (to[0] - now[0]) * w, now[2] + (to[1] - now[2]) * w], turn); a.step('back', Math.max(t, go - 2), go + (land - go) * 0.6, p.at, p.yaw, { heel: 0.5, height: 0.03 }); }
    a.step('back', c.hit + 2, c.hit + (o.close ?? 8), s.at, s.yaw, { heel: s.heel, height: 0.03 });
  }
}
/** Two big heads cannot be in one place: the one who hits takes his back a little. */
export function room(a: Fighter, b: Fighter, t: number): void {
  const over = (a.build.head + b.build.head) * 1.01 - len(sub(a.headAt(t), b.headAt(t)));
  if (over > 0) a.pulse('neckF', t - 8, -Math.min(0.7, over * 3), 5, 5, 7, 'inOut').pulse('lean', t - 8, -Math.min(0.35, over * 1.1), 5, 5, 7, 'inOut');
}
/** Bring the body closer, or further away, until fist or foot can just reach. */
function fitted(limb: { hand?: Half; foot?: Half; /** Metres from the shoulder, for a bent arm. */ reach?: number }, write: (a: Fighter, b: Fighter, t: number, c: MoveCall) => Performed | void) {
  return (a: Fighter, b: Fighter, t: number, c: MoveCall): Performed | void => {
    const back = a.mark();
    const skull = b.headAt(c.hit);
    const out = sub(c.at, skull);
    const far = len(out);
    let round = 0;
    let gap = c.gap * (0.5 + 0.25 * (a.build.arm / 0.265 + b.build.head / 0.265));
    for (let i = 0; ; i++) {
      const done = write(a, b, t, { ...c, gap });
      room(a, b, c.hit);
      let miss: number;
      if (limb.hand) miss = len(sub(c.at, a.shoulder(c.hit, limb.hand))) - (limb.reach ? limb.reach * (a.build.arm / 0.265) : a.build.arm * 2 * 1.04);
      else {
        const f = a.footAt(limb.foot!, c.hit);
        const k = a.bones(c.hit);
        const joint = add(k.hips, mul(k.pelvis.r, (a.side(limb.foot!) === 'R' ? 1 : -1) * a.build.waist * 0.45));
        miss = len(sub(sub(f.p, mul(f.d, a.build.foot)), joint)) - a.build.leg * 2 * 1.04;
      }
      if (Math.abs(miss) < 0.012 || (miss < 0 && miss > (limb.hand ? -0.035 : -0.06)) || (i >= 9 && round >= 3)) return done;
      // Arms too short to get round this head: the blow lands nearer to the front of it.
      if (i >= 9) { i = 3; round++; 
        // And lower, when the head is too high for them; in the end it is the chest.
        const low = a.shoulder(c.hit, 'back')[1] < skull[1] - 0.35 ? -0.7 * round : 0;
        if (far < b.build.head + 0.2) c = { ...c, at: round < 3 ? add(skull, mul(norm(add(mul(out, 1 / far), add(mul(c.dir, -0.6 * round), [0, low, 0]))), far)) : low ? bodySpot(b, c.hit, c.dir, 0.85) : c.at };
      }
      gap = Math.max(0.42, gap - (miss > 0 ? miss * 1.1 : (miss + 0.015) * 0.9));
      back();
    }
  };
}
type Body = Partial<Record<Part, number>>;

export interface PunchShape {
  hand: Half;
  /** Frames of the strike itself, and frames the full stretch is held. */
  strike?: number; hold?: number;
  wind: Body; land: Body;
  /** Where the fist waits before it goes: right, up, forward. */
  load: Vec3;
  /** The elbow while striking, and how far the fist swings out sideways or up on its way. */
  elbow?: Vec3; by?: Vec3;
  /** Heel of the back foot turns out and up. */
  drive?: number;
  /** Where the fist goes after the contact, on the way [right, up, forward]. */
  through?: Vec3;
  open?: boolean;
  lunge?: { wide?: number; close?: number };
}
export function punch(s: PunchShape) {
  return fitted({ hand: s.hand }, (a, b, t, c) => {
    const S = s.strike ?? 3;
    const go = c.hit - S;
    const k = 0.75 + 0.5 * c.power;
    const h = a.build.hip;
    const body = (v: Body, x: number): Body => ({ ...v, ...(v.h === undefined ? {} : { h: h + v.h * x }) });
    lunge(a, b, t, c, s.lunge);
    // Away first: quick, then a moment of stillness before it goes.
    const back = t + (go - t) * 0.62;
    a.set(t, back, body(s.wind, k), 'out');
    a.key('alive', t, t + 3, 0);
    a.hand(s.hand, t, back, { right: s.load[0], up: s.load[1], forward: s.load[2] }, { ease: 'out', elbow: s.elbow });
    // Ground, hip, chest, fist.
    const { hip, h: high, shiftF, ...upper } = body(s.land, 1);
    for (const [ch, v] of [['hip', hip], ['h', high], ['shiftF', shiftF]] as const) if (v !== undefined) a.key(ch, go - 1.5, c.hit - 0.6, v, 'inOut');
    a.set(go - 0.6, c.hit, upper, 'in');
    if (s.by) {
      const mid = add(c.at, add(mul(rightOfDir(c.dir), s.by[0] * a.m), add(mul(UP, s.by[1]), mul(c.dir, s.by[2]))));
      a.hand(s.hand, go, c.hit - S * 0.45, mid, { ease: 'in', elbow: s.elbow });
      a.hand(s.hand, c.hit - S * 0.45, c.hit, c.at, { ease: 'linear', elbow: s.elbow });
    } else a.hand(s.hand, go, c.hit, c.at, { ease: 'in', elbow: s.elbow });
    if (s.drive) a.pivot('back', go - 1.5, c.hit, yawOf(c.dir) - 0.15 * a.m, 0.55 + 0.35 * s.drive);
    // Through the target, further when there was nothing.
    const far = c.missed ? 2.4 : 1;
    const q = s.through ?? [0, 0, 0.05];
    const past = add(c.at, add(mul(rightOfDir(c.dir), q[0] * a.m * far), add(mul(UP, c.missed ? 0.03 : q[1]), mul(c.dir, q[2] * far))));
    const hold = (s.hold ?? 2) + (c.missed ? 1 : 0);
    a.hand(s.hand, c.hit, c.hit + hold, past, { ease: 'out', elbow: s.elbow });
    a.pulse('lean', c.hit - 1, 0.07 * far, 3, hold, 6);
    const end = c.hit + Math.max(5, hold + 4 + 5 * c.power);
    guard(a, c.hit + hold, end + 2);
    return { at: c.at, end };
  });
}

export interface KickShape {
  foot: Half;
  strike?: number; hold?: number;
  wind: Body; land: Body;
  /** The bent leg before it shoots out: outward, up, forward of the hips. */
  chamber: Vec3; knee: Vec3; kneeLand?: Vec3;
  /** Toes on the contact: along the kick, up, and to the right. */
  toes: Vec3;
  /** Direction the standing foot turns to on the strike, to the right. */
  turn?: number; rise?: number;
  /** Whole turns to the left before the kick arrives. */
  spin?: number;
  by?: Vec3; through?: Vec3;
  arms?: { front?: Vec3; back?: Vec3 };
  /** Where the kicking foot comes down: forward of the middle, metres. */
  down?: number;
}
export function kick(s: KickShape) {
  const stands: Half = s.foot === 'front' ? 'back' : 'front';
  return fitted({ foot: s.foot }, (a, b, t, c) => {
    const S = s.strike ?? 3;
    const go = c.hit - S;
    const h = a.build.hip;
    const body = (v: Body): Body => ({ ...v, ...(v.h === undefined ? {} : { h: h + v.h }) });
    const r = b.rootAt(c.hit);
    const to: [number, number] = [r[0] - c.dir[0] * c.gap, r[2] - c.dir[2] * c.gap];
    const now = a.rootAt(t);
    const yaw0 = a.value('yaw', t);
    const yaw = yaw0 + Math.atan2(Math.sin(yawOf(c.dir) - yaw0), Math.cos(yawOf(c.dir) - yaw0));
    const lift = t + (go - t) * 0.38;
    if (s.spin) { a.key('yaw', t, lift, yaw - 0.35 * a.m * Math.sign(s.spin), 'inOut').key('yaw', lift, c.hit, yaw + s.spin * a.m * Math.PI * 2, 'fall').key('yaw', c.hit + 1, c.hit + 1.01, yaw, 'linear'); a.key('look', lift, lift + 2, 0).key('look', go - 1, c.hit, 1); }
    else a.key('yaw', t, lift + 1, yaw);
    a.key('alive', t, t + 3, 0);
    // The standing foot steps under the body first.
    a.go(t, go, to, 'inOut');
    const base: [number, number] = [to[0] + c.dir[0] * 0.02, to[1] + c.dir[2] * 0.02];
    const p = a.footAt(stands, t).p;
    if (Math.hypot(p[0] - base[0], p[2] - base[1]) > 0.07) a.step(stands, t, lift + 0.5, base, yaw - 0.4 * a.m, { height: 0.03 });
    if (s.spin) for (let i = 1; i <= 4; i++) a.pivot(stands, lift + ((c.hit - lift) * (i - 1)) / 4 + 0.5, lift + ((c.hit - lift) * i) / 4 + 0.5, yaw + (s.spin * Math.PI * 2 * (i / 4) ** 2 - (s.turn ?? 0.6)) * a.m, 0.6);
    else a.pivot(stands, go - 1, c.hit, yaw - (s.turn ?? 0.6) * a.m, s.rise ?? 0.25);
    a.set(t, lift, { h: h - 0.06, lean: 0.08 }, 'out');
    a.set(lift, go, body(s.wind), 'inOut');
    const [kx, ky, kz] = s.chamber;
    a.foot(s.foot, lift, go, a.legAt(s.foot, kx, ky, kz, [0, -0.7, 0.7]), { ease: 'inOut', knee: s.knee, arc: 0.03 });
    a.set(go - 1, c.hit, body(s.land), 'in');
    const R = mul(rightOfDir(c.dir), a.m);
    const d = norm(add(mul(c.dir, s.toes[0]), add(mul(UP, s.toes[1]), mul(R, s.toes[2]))));
    // The middle of the sole meets the target.
    const on = (q: Vec3): FootAt => ({ p: add(q, mul(d, a.build.foot * 0.5)), d, g: 0 });
    const knee = s.kneeLand ?? s.knee;
    if (s.by) {
      const mid = add(c.at, add(mul(R, s.by[0]), add(mul(UP, s.by[1]), mul(c.dir, s.by[2]))));
      a.foot(s.foot, go, c.hit - S * 0.45, on(mid), { ease: 'in', knee });
      a.foot(s.foot, c.hit - S * 0.45, c.hit, on(c.at), { ease: 'linear', knee });
    } else a.foot(s.foot, go, c.hit, on(c.at), { ease: 'in', knee });
    for (const q of ['front', 'back'] as const) { const v = s.arms?.[q]; if (v) a.hand(q, go - 2, c.hit, { right: v[0], up: v[1], forward: v[2] }, { ease: 'inOut', elbow: [0.8, -0.4, -0.3] }); }
    const far = c.missed ? 2.2 : 1;
    const q = s.through ?? [0, 0, 0.05];
    const hold = s.hold ?? 2;
    a.foot(s.foot, c.hit, c.hit + hold, on(add(c.at, add(mul(R, q[0] * far), add(mul(UP, q[1] * far), mul(c.dir, q[2] * far))))), { ease: 'out', knee });
    // Bend the knee before the foot comes down: a kick that is taken back in control.
    const bent = c.hit + hold + 4;
    a.foot(s.foot, c.hit + hold, bent, a.legAt(s.foot, kx * 0.7, ky - 0.08, kz, [0, -0.7, 0.7]), { ease: 'inOut', knee: s.knee });
    const land = bent + 4;
    const root: [number, number] = [to[0] + c.dir[0] * (s.down ?? 0), to[1] + c.dir[2] * (s.down ?? 0)];
    a.go(c.hit + hold + 1, land, root);
    const e = spot(a, s.foot, root, yaw);
    a.foot(s.foot, bent, land, a.stand(e.at[0], e.at[1], e.yaw, e.heel), { ease: 'inOut', knee: [0.25, 0, 1] });
    const w = spot(a, stands, root, yaw);
    a.step(stands, land + 1, land + 7, w.at, w.yaw, { heel: w.heel, height: 0.03 });
    a.pulse('h', land - 1, -0.05, 2, 1, 6);
    guard(a, c.hit + hold, land + 1);
    return { at: c.at, end: land + 1 };
  });
}

const define = (name: string, d: Omit<MoveDef, 'kind'> & { kind?: MoveDef['kind'] }) => defineMove(name, { kind: 'punch', ...d } as MoveDef);
const LIGHT = { hit: ['flinch', 'snap', 'stagger'], avoid: ['block', 'parry', 'lean', 'back'] };
const HEAVY = { hit: ['snap', 'stagger', 'spin', 'down', 'fly'], avoid: ['duck', 'lean', 'block', 'back', 'catch'] };

// ---------------------------------------------------------------- hands
define('jab', {
  styles: ['hero', 'street', 'boxing', 'martial', 'mass'], distance: 0.95, frames: { wind: 7, recover: 6 }, zone: 'head', direction: [0, 0, 1], power: 0.25, answers: LIGHT, often: 1.6, part: 'open',
  contact: (_, b, h) => headSpot(b, h, dirTo(_, b, h), 0, 0.3),
  perform: punch({ hand: 'front', strike: 2.5, hold: 1, wind: { hip: -0.6, twist: -0.12, lean: 0.06, h: -0.09 }, land: { hip: -0.75, twist: -0.25, lean: 0.24, h: -0.1, shiftF: 0.07 }, load: [-0.12, 0.42, 0.24], elbow: [0.35, -0.9, -0.2], through: [0, 0, 0.03] }),
});
define('cross', {
  styles: ['hero', 'street', 'boxing', 'martial', 'mass'], words: ['straight', 'punch', 'right'], distance: 0.92, frames: { wind: 10, recover: 9 }, zone: 'head', direction: [0, 0, 1], power: 0.5, answers: HEAVY, often: 1.3,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.28),
  perform: punch({ hand: 'back', wind: { hip: -0.85, twist: -0.3, lean: 0.0, h: -0.11, shiftF: -0.06, sway: 0.08 }, land: { hip: 0.12, twist: 0.55, lean: 0.34, h: -0.1, shiftF: 0.12, sway: -0.06 }, load: [0.2, 0.44, 0.08], elbow: [0.5, -0.7, -0.4], drive: 1, through: [0, -0.02, 0.07] }),
});
define('hook', {
  styles: ['hero', 'street', 'boxing', 'mass'], distance: 0.8, frames: { wind: 11, recover: 10 }, zone: 'head', direction: [0.9, 0.05, 0.35], power: 0.6, answers: HEAVY,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), -1.0 * a.m, 0.12),
  perform: punch({ hand: 'front', strike: 3.4, wind: { hip: 0.15, twist: 0.35, lean: 0.12, h: -0.14, sway: -0.14, shiftF: -0.02 }, land: { hip: -0.95, twist: -0.6, lean: 0.16, h: -0.07, sway: 0.1, shiftF: 0.05 }, load: [-0.34, 0.4, 0.1], elbow: [1, 0.35, -0.3], by: [-0.26, -0.03, -0.1], through: [0.24, 0.02, 0.03] }),
});
define('swing', {
  styles: ['hero', 'street', 'mass'], words: ['haymaker', 'overhand', 'big punch'], distance: 0.85, frames: { wind: 15, recover: 14 }, zone: 'head', direction: [-0.8, -0.1, 0.55], power: 0.75, answers: { hit: ['spin', 'stagger', 'down', 'fly'], avoid: ['duck', 'lean', 'back', 'catch'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.75 * a.m, 0.1),
  perform: punch({ hand: 'back', strike: 4, hold: 3, wind: { hip: -1.0, twist: -0.65, lean: -0.12, h: -0.12, shiftF: -0.1, sway: 0.16 }, land: { hip: 0.35, twist: 0.8, lean: 0.3, h: -0.12, shiftF: 0.12, sway: -0.1 }, load: [0.44, 0.6, -0.14], elbow: [1, 0.2, -0.5], by: [0.32, 0.06, -0.14], drive: 1, through: [-0.26, -0.08, 0.06], lunge: { wide: 1.25 } }),
});
define('uppercut', {
  needs: 0.1,
  styles: ['street', 'boxing', 'martial', 'hero', 'mass'], distance: 0.74, frames: { wind: 13, recover: 13 }, zone: 'chin', direction: [0, 0.85, 0.5], power: 0.85, answers: { hit: ['snap', 'stagger', 'down', 'fly'], avoid: ['lean', 'back', 'block'] }, part: 'end',
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.95),
  perform: punch({ hand: 'back', strike: 3.5, hold: 3, wind: { hip: -0.8, twist: -0.35, lean: 0.34, h: -0.24, sway: 0.14 }, land: { hip: 0.2, twist: 0.5, lean: -0.04, h: 0.0, shiftF: 0.1, sway: -0.08 }, load: [0.2, 0.05, 0.06], elbow: [0.4, -0.8, -0.3], by: [0.02, -0.22, -0.1], drive: 1.4, through: [0, 0.22, 0.03] }),
});
define('body blow', {
  styles: ['hero', 'street', 'boxing', 'martial', 'mass'], words: ['gut punch', 'bodyshot', 'body punch'], distance: 0.72, frames: { wind: 10, recover: 10 }, zone: 'body', direction: [0, 0.1, 1], power: 0.55, answers: { hit: ['flinch', 'fold', 'fold', 'fly'], avoid: ['block', 'back'] },
  contact: (a, b, h) => bellySpot(b, h, dirTo(a, b, h), 0.42),
  perform: punch({ hand: 'back', wind: { hip: -0.8, twist: -0.25, lean: 0.2, h: -0.17, sway: 0.1 }, land: { hip: 0.1, twist: 0.45, lean: 0.36, h: -0.19, shiftF: 0.08 }, load: [0.2, 0.16, 0.02], elbow: [0.4, -0.5, -0.7], drive: 1, through: [0, 0.02, 0.06] }),
});
define('elbow', {
  needs: 0.15,
  styles: ['martial', 'street'], distance: 0.74, frames: { wind: 9, recover: 10 }, zone: 'head', direction: [-0.8, 0.1, 0.5], power: 0.6, answers: HEAVY, often: 0.5,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.3 * a.m, 0.3),
  // The arm is folded, and the forearm behind the elbow arrives, flat across the face.
  perform: fitted({ hand: 'back', reach: 0.36 }, (a, b, t, c) => {
    const go = c.hit - 3;
    lunge(a, b, t, c);
    const hip = a.build.hip;
    a.key('alive', t, t + 3, 0);
    a.set(t, go - 1, { hip: -0.85, twist: -0.4, lean: 0.04, h: hip - 0.1 }, 'out').hand('back', t, go - 1, { right: 0.26, up: 0.5, forward: 0.12 }, { ease: 'out', elbow: [1, 0.3, -0.5] });
    a.set(go - 1, c.hit - 0.5, { hip: 0.3, h: hip - 0.05, shiftF: 0.08 }).set(go, c.hit, { twist: 0.7, lean: 0.12 }, 'in');
    const R = mul(rightOfDir(c.dir), a.m);
    a.hand('back', go, c.hit, add(c.at, add(mul(R, -0.08), mul(c.dir, 0.04))), { ease: 'in', elbow: [1, 0.35, 0.6] });
    a.hand('back', c.hit, c.hit + 3, add(c.at, add(mul(R, -0.3), mul(c.dir, -0.04))), { ease: 'out', elbow: [1, 0.35, 0.6] });
    a.pivot('back', go - 1, c.hit, yawOf(c.dir) - 0.1 * a.m, 0.9);
    guard(a, c.hit + 3, c.hit + 12);
    return { end: c.hit + 10 };
  }),
});
define('slap', {
  styles: ['street', 'mass'], words: ['tight slap', 'thappad'], distance: 0.88, frames: { wind: 13, recover: 12 }, zone: 'head', direction: [-0.95, 0, 0.3], power: 0.45, answers: { hit: ['snap', 'spin', 'spin'], avoid: ['duck', 'lean', 'catch'] }, often: 0.5,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 1.05 * a.m, 0.1),
  perform: punch({ hand: 'back', strike: 3.6, hold: 4, wind: { hip: -0.7, twist: -0.6, lean: -0.05, h: -0.03, sway: 0.1 }, land: { hip: 0.1, twist: 0.6, lean: 0.2, h: -0.04, shiftF: 0.06 }, load: [0.55, 0.62, -0.05], elbow: [0.8, -0.3, -0.5], by: [0.3, 0.02, -0.12], drive: 0.5, through: [-0.4, 0.02, 0.02], open: true }),
});
define('headbutt', {
  asWritten: true,
  styles: ['street', 'mass'], distance: 0.72, frames: { wind: 11, recover: 11 }, zone: 'head', direction: [0, -0.1, 1], power: 0.55, answers: { hit: ['snap', 'stagger', 'down'], avoid: ['back', 'block'] }, often: 0.35,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, -0.25, 0),
  perform: (a, b, t, c) => {
    const go = c.hit - 3;
    a.key('alive', t, t + 3, 0);
    a.set(t, go - 1, { lean: -0.22, neckF: -0.35, headPitch: -0.3, h: a.build.hip - 0.07 }, 'out');
    for (const h of ['front', 'back'] as const) a.hand(h, t, go, { right: h === 'front' ? -0.2 : 0.2, up: 0.3, forward: 0.14 }, { ease: 'out' });
    // The distance is found from the heads: both foreheads touch on the frame of the hit.
    const back = a.mark();
    let gap = c.gap;
    for (let i = 0; i < 6; i++) {
      back();
      lunge(a, b, t, { ...c, gap });
      a.set(go, c.hit, { lean: 0.42, neckF: 0.35, headPitch: 0.35, shiftF: 0.08 }, 'in');
      const miss = flatDist(a.headAt(c.hit), b.headAt(c.hit)) - (a.build.head + b.build.head) * 0.975 - (c.answer === 'block' ? 0.13 : 0);
      if (Math.abs(miss) < 0.006) break;
      gap -= miss;
    }
    guard(a, c.hit + 2, c.hit + 12);
    return { at: add(a.headAt(c.hit), mul(norm(sub(b.headAt(c.hit), a.headAt(c.hit))), a.build.head)), end: c.hit + 10 };
  },
});
define('push', {
  styles: ['street', 'mass'], words: ['shove'], distance: 0.8, frames: { wind: 10, recover: 9 }, zone: 'body', direction: [0, 0.1, 1], power: 0.35, answers: { hit: ['stagger', 'stagger', 'down', 'fly'], avoid: ['sidestep', 'back'] }, often: 0.5, part: 'open',
  // A wrestler stands so low that his head is before his chest. (Old fights have nobody who stands like that.)
  contact: (a, b, h) => (b.ways && b.value('lean', h) > 0.38 ? headSpot(b, h, dirTo(a, b, h), 0, 0) : bodySpot(b, h, dirTo(a, b, h), 0.72)),
  perform: fitted({ hand: 'back' }, (a, b, t, c) => {
    const go = c.hit - 3;
    lunge(a, b, t, c);
    a.key('alive', t, t + 3, 0);
    a.set(t, go, { hip: -0.1, twist: 0, lean: -0.06, h: a.build.hip - 0.12 }, 'out');
    a.set(go, c.hit, { hip: 0, twist: 0, lean: 0.36, shiftF: 0.1, h: a.build.hip - 0.08 }, 'in');
    for (const h of ['front', 'back'] as const) {
      const k = a.side(h) === 'R' ? 1 : -1;
      const at = add(c.at, mul(rightOfDir(c.dir), 0.09 * k));
      a.hand(h, t, go, { right: h === 'front' ? -0.12 : 0.12, up: 0.4, forward: 0.16 }, { ease: 'out' });
      a.hand(h, go, c.hit, at, { ease: 'in' }).hand(h, c.hit, c.hit + 4, add(at, mul(c.dir, 0.12)), { ease: 'out' });
    }
    guard(a, c.hit + 4, c.hit + 12);
    return { at: a.handAt(c.hit, 'back'), end: c.hit + 9 };
  }),
});

// ---------------------------------------------------------------- legs
define('front kick', {
  styles: ['hero', 'street', 'martial', 'mass'], words: ['kick', 'teep', 'push kick'], kind: 'kick', distance: 0.95, frames: { wind: 13, recover: 11 }, zone: 'body', direction: [0, 0.1, 1], power: 0.6, answers: { hit: ['fold', 'stagger', 'fly'], avoid: ['back', 'block', 'sidestep'] },
  contact: (a, b, h) => bellySpot(b, h, dirTo(a, b, h), 0.4, 0.02),
  perform: kick({ foot: 'back', wind: { hip: -0.1, lean: -0.05, h: -0.03, twist: 0 }, land: { hip: 0.35, lean: -0.3, h: 0.0, shiftF: 0.1, twist: -0.3 }, chamber: [0.02, -0.18, 0.26], knee: [0.1, 0.8, 1], kneeLand: [0.05, 1, 0.4], toes: [0.35, 0.95, 0], through: [0, 0, 0.09], arms: { front: [-0.3, 0.3, 0.16], back: [0.34, 0.2, -0.1] }, down: 0.12 }),
});
define('side kick', {
  needs: 0.3,
  styles: ['martial', 'hero'], kind: 'kick', distance: 1.0, frames: { wind: 14, recover: 12 }, zone: 'body', direction: [0, 0.05, 1], power: 0.75, answers: { hit: ['fold', 'stagger', 'fly'], avoid: ['back', 'sidestep', 'block'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.55, 0.025),
  perform: kick({ foot: 'front', hold: 4, wind: { hip: -1.2, lean: 0, h: -0.04, sway: 0.1 }, land: { hip: -1.45, lean: -0.5, h: 0.0, shiftF: 0.1, twist: 0.35 }, chamber: [0.1, -0.12, 0.2], knee: [1, 0.5, 0.4], toes: [0.12, 0.25, 0.95], turn: 1.9, rise: 0.1, through: [0, 0, 0.05], arms: { front: [-0.2, 0.36, 0.22], back: [0.14, 0.42, 0.22] } }),
});
define('round kick', {
  styles: ['martial', 'street', 'mass'], words: ['roundhouse', 'high kick'], kind: 'kick', distance: 0.8, frames: { wind: 14, recover: 13 }, zone: 'head', direction: [-0.85, 0, 0.5], power: 0.8, answers: { hit: ['spin', 'down', 'fly'], avoid: ['duck', 'lean', 'block', 'back'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.95 * a.m, 0.4, 0.02),
  perform: kick({ foot: 'back', strike: 4, hold: 2, wind: { hip: 0.1, lean: -0.1, h: -0.02, sway: -0.15 }, land: { hip: 1.25, lean: -0.42, h: 0.05, sway: -0.5, shiftF: 0.08, twist: -0.75 }, chamber: [0.24, -0.02, 0.12], knee: [1, 0.6, 0.5], kneeLand: [0.5, 1, 0.5], toes: [0.78, 0.25, 0.5], turn: -1.2, rise: 0.5, by: [0.34, -0.14, -0.16], through: [-0.22, -0.02, 0], arms: { front: [-0.3, 0.45, 0.2], back: [0.36, 0.1, -0.16] }, down: 0.15 }),
});
define('spin kick', {
  needs: 0.33, stretch: [0.8, 1.4],
  styles: ['martial', 'hero', 'mass'], words: ['spinning kick', 'spinning back kick', 'turning kick', 'tornado kick'], kind: 'kick', distance: 0.8, frames: { wind: 19, recover: 14 }, zone: 'head', direction: [-0.85, 0.05, 0.5], power: 0.9, part: 'end', often: 0.8,
  answers: { hit: ['spin', 'down', 'fly', 'fly'], avoid: ['duck', 'lean', 'back'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.95 * a.m, 0.35, 0.02),
  perform: kick({ foot: 'back', spin: 1, strike: 4, hold: 2, wind: { hip: 0.2, lean: 0.1, h: -0.04, sway: -0.1 }, land: { hip: 1.25, lean: -0.42, h: 0.06, sway: -0.45, shiftF: 0.08, twist: -0.75 }, chamber: [0.22, -0.2, 0.1], knee: [1, 0.4, 0.5], kneeLand: [0.5, 1, 0.5], toes: [0.78, 0.25, 0.5], turn: -1.2, rise: 0.5, by: [0.34, -0.12, -0.16], through: [-0.22, -0.02, 0], arms: { front: [-0.36, 0.45, 0.1], back: [0.4, 0.3, -0.1] }, down: 0.15 }),
});
define('knee', {
  asWritten: true,
  styles: ['martial', 'street', 'mass'], words: ['knee strike'], kind: 'kick', distance: 0.51, frames: { wind: 10, recover: 10 }, zone: 'body', direction: [0, 0.6, 0.8], power: 0.6, answers: { hit: ['fold', 'fold', 'down'], avoid: ['back', 'sidestep'] }, often: 0.3,
  contact: (a, b, h) => bellySpot(b, h, dirTo(a, b, h), 0.25, 0.02),
  perform: (a, b, t, c) => {
    const go = c.hit - 3;
    const undo = a.mark();
    let gap = c.gap;
    const body = () => {
    lunge(a, b, t, { ...c, gap }, { stay: 'back' });
    a.key('alive', t, t + 3, 0);
    a.set(t, go - 2, { hip: -0.4, lean: 0.0, h: a.build.hip - 0.09 }, 'out').set(go - 2, c.hit, { hip: 0.35, lean: -0.5, h: a.build.hip + 0.02, shiftF: 0.2 }, 'in');
    // The shin hangs back under the knee, and the knee is at the target.
    a.foot('back', go - 2, c.hit, (f) => { const k = a.bones(f); const s = a.side('back', f) === 'R' ? 1 : -1; const joint = add(k.hips, mul(k.pelvis.r, s * a.build.waist * 0.45)); const to = norm(sub(c.at, joint)); const at = add(add(joint, mul(to, a.build.leg)), add(mul(UP, -a.build.leg * 0.82), mul(c.dir, -a.build.leg * 0.5))); return { p: at, d: norm(add(mul(UP, -1), mul(c.dir, 0.25))), g: 0 }; }, { ease: 'fall', knee: [0, 0.5, 1] });
    };
    // The thigh is as long as it is: the distance is found from it.
    for (let i = 0; i < 7; i++) {
      undo();
      body();
      room(a, b, c.hit);
      const k = a.bones(c.hit);
      const joint = add(k.hips, mul(k.pelvis.r, (a.side('back') === 'R' ? 1 : -1) * a.build.waist * 0.45));
      const miss = len(sub(c.at, joint)) - a.build.leg * 0.72;
      if (Math.abs(miss) < 0.01) break;
      gap = clamp(gap - miss * 0.9, 0.3, 1.1);
    }
    for (const h of ['front', 'back'] as const) a.hand(h, t, go, { right: h === 'front' ? -0.24 : 0.24, up: 0.62, forward: 0.3 }).hand(h, go, c.hit, { right: h === 'front' ? -0.3 : 0.3, up: 0.2, forward: 0.04 }, { ease: 'in' });
    a.pivot('front', go, c.hit, yawOf(c.dir), 0.5);
    const e = spot(a, 'back', a.rootAt(c.hit + 1), yawOf(c.dir));
    a.step('back', c.hit + 3, c.hit + 9, e.at, a.value('yaw', c.hit) - 0.85 * a.m, { heel: e.heel });
    guard(a, c.hit + 3, c.hit + 12);
    return { end: c.hit + 10 };
  },
});
define('stomp', {
  styles: ['street', 'mass'], kind: 'kick', words: ['foot stomp'], distance: 0.6, frames: { wind: 11, recover: 9 }, zone: 'legs', direction: [0, -1, 0.1], power: 0.35, answers: { hit: ['flinch', 'hop'], avoid: ['back'] }, often: 0.25,
  contact: (_, b, h) => add(b.footAt('front', h).p, [0, 0.035, 0]),
  perform: kick({ foot: 'front', strike: 3, hold: 3, wind: { lean: 0.05, h: 0, hip: -0.1 }, land: { lean: 0.22, h: -0.1, hip: -0.2 }, chamber: [0, -0.22, 0.28], knee: [0.1, 0.6, 1], toes: [1, -0.05, 0], through: [0, 0, 0], down: -0.1 }),
});

/** Flat direction between the two on a frame. */
export function dirTo(a: Fighter, b: Fighter, t: number): Vec3 {
  const d = sub(b.rootAt(t), a.rootAt(t));
  const l = Math.hypot(d[0], d[2]);
  return l < 1e-4 ? [1, 0, 0] : [d[0] / l, 0, d[2] / l];
}
export { fitted, clamp };
