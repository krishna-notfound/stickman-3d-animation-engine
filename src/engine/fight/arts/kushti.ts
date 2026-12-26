/**
 * Kushti, the wrestling of the akhara: two heavy people on red earth. No blow at all. Head beside head, one hand on the neck and
 * one on the arm, then a throw with the whole weight, and it is over when both shoulders lie on the ground.
 * Here one move writes both bodies, because the one who is thrown follows the hands of the other.
 */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { getUp, lies, limp } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { defineArt } from '../skill/arts.ts';
import { flat, yawOf } from '../space.ts';
import { defineStance, guard, stanceOf } from '../stances.ts';
import { plant, spot, travel } from '../steps.ts';
import { bodySpot, dirTo, lunge, rightOfDir } from '../strikes.ts';
import { landing, over } from '../throws.ts';
import { footing, ground, HALVES, near, quiet, side, slam, smooth } from './indian.ts';

/** Bent forward from the hips, feet wide, both hands open before the knees. */
defineStance('kushti', { front: [-0.18, 0.16, -0.15, 0], back: [0.2, -0.18, 0.5, 0], low: 0.17, turn: 0.15, lean: 0.62, twist: 0, hands: { front: [-0.2, 0.42, 0.4], back: [0.2, 0.32, 0.36] }, elbows: { front: [0.8, -0.7, 0], back: [0.8, -0.7, 0] }, alive: 0.5 });

// They stand bent forward with the heads almost together: nearer than `start` no wrestler walks, from there he shoots in.
const STYLE = { styles: ['kushti'], kind: 'throw' as const, holds: true, zone: 'body' as const, start: 1.25 };
const HELD = { hit: ['down'], avoid: ['back', 'sidestep', 'sinks and widens'] };
const chest = (a: Fighter, b: Fighter, h: number) => bodySpot(b, h, dirTo(a, b, h), 0.75);
const empty = (c: MoveCall): Performed => ({ end: c.hit + 12 });
/** The place beside the neck of somebody, on the side of a hand. */
const nape = (b: Fighter, f: number, dir: Vec3, k: number): Vec3 => { const q = b.bones(f); return add(add(q.top, mul(q.neck, 0.03)), add(mul(dir, b.build.chest * 0.75), mul(rightOfDir(dir), k * b.build.chest * 0.7))); };
/** The upper arm of somebody who reaches forward. Found from the shoulder alone: his hand may be asking for mine at the same moment. */
const elbowOf = (b: Fighter, f: number, h: Half): Vec3 => { const c = b.bones(f); return add(b.shoulder(f, h), add(mul(c.trunk.f, b.build.arm * 0.62), add(mul(c.trunk.u, -b.build.arm * 0.42), mul(c.trunk.r, (b.side(h, f) === 'R' ? 1 : -1) * 0.03)))); };

/** Shoot in with both hands open: one to the neck, one to the arm. The heads go past each other. */
function seize(a: Fighter, b: Fighter, t: number, c: MoveCall, o: { low?: number } = {}): void {
  lunge(a, b, t, c, { wide: 1.15 });
  const go = c.hit - 4;
  a.key('alive', t, t + 3, 0);
  a.set(t, go, { hip: -0.2, twist: 0, lean: 0.5, h: a.build.hip - 0.2 - (o.low ?? 0), neckF: -0.1 }, 'out');
  a.set(go, c.hit, { lean: 0.36, hip: 0, shiftF: 0.04, neckR: -0.2, sway: -0.12 }, 'in');
  for (const h of HALVES) a.hand(h, t, go, { right: side(h) * 0.26, up: 0.5, forward: 0.26 }, { ease: 'out' });
  // The arm that is further from the viewer goes to the neck, the nearer one to the elbow: so nothing lies over the faces.
  a.hand('front', go, c.hit, (f) => nape(b, f, c.dir, -0.9 * a.mAt(f)), { ease: 'in', elbow: [0.9, -0.4, 0] });
  a.hand('back', go, c.hit, (f) => elbowOf(b, f, 'back'), { ease: 'in', elbow: [0.9, -0.7, 0] });
  if (c.missed) guard(a, c.hit + 3, c.hit + 13);
}

// ---------------------------------------------------------------- the grip
/** Head beside head, neck and arm in the hands of the other. They push, give way, go round, and let go of each other. */
defineMove('kushti grip', {
  ...STYLE, words: ['locks up', 'tie up', 'grapples', 'head to head', 'neck and arm grip'], distance: 0.62, frames: { wind: 12, recover: 52 }, direction: [0, 0, 1], power: 0.35, part: 'open', answers: { ...HELD, hit: ['stagger'] }, contact: chest, stretch: [0.9, 1.3],
  perform: (a, b, t, c) => {
    seize(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    const F = 50;
    const end = H + F;
    const from = Math.max(H - 6, b.start);
    b.cut(from);
    const d0 = c.dir;
    const mid = mul(add(a.rootAt(H), b.rootAt(H)), 0.5);
    const gap = 0.245 + 0.16 * (a.build.leg + b.build.leg) / 0.69;
    // Once this way, once that way: whoever is stronger at the moment drives the other one over the ground.
    const push = (f: number) => { const u = (f - H) / F; return 0.2 * Math.sin(u * Math.PI * 2) * Math.min(1, u * 5) * Math.min(1, (1 - u) * 5); };
    const turn = (f: number) => 0.32 * a.mAt(f) * smooth((f - H - 6) / (F - 16));
    const way = (f: number): Vec3 => { const q = turn(f); const y = yawOf(d0) + q; return [Math.sin(y), 0, Math.cos(y)]; };
    const m = (f: number) => add(mid, mul(way(f), push(f)));
    a.go(H, H + 4, (f) => ground(m(f), way(f), -gap));
    b.go(from, H + 3, (f) => ground(m(Math.max(H, f)), way(Math.max(H, f)), gap));
    const [ya, yb] = [a.value('yaw', H), b.value('yaw', from)];
    a.key('yaw', H, H + 4, (f) => ya + turn(f) + near(0, yawOf(d0) - ya)).key('yaw', end - 0.02, end - 0.01, ya + 0.32 * a.m + near(0, yawOf(d0) - ya), 'linear');
    b.key('yaw', from, H + 3, (f) => yb + near(0, yawOf(mul(d0, -1)) - yb) + turn(f)).key('yaw', end - 0.02, end - 0.01, yb + near(0, yawOf(mul(d0, -1)) - yb) + 0.32 * a.m, 'linear');
    // Both lean into it. The one who gives way stands more upright, the one who drives is lower.
    for (const [x, k] of [[a, 1], [b, -1]] as const) {
      const t0 = x === a ? H : from;
      const drive = (f: number) => clamp(push(f) * 4 * k, -1, 1);
      x.key('alive', t0, t0 + 3, 0).key('look', t0, H + 3, 0.2);
      x.key('lean', t0, H + 4, (f) => 0.6 + 0.14 * drive(f)).key('h', t0, H + 4, (f) => x.build.hip - 0.17 - 0.035 * drive(f) - 0.012 * Math.sin(f * 0.55 + k));
      x.set(t0, H + 4, { hip: 0, twist: 0, shiftF: -0.1, sway: -0.34, neckR: -0.5, neckF: 0.06, headRoll: 0 });
      const o = x === a ? b : a;
      const dir = (f: number) => mul(way(f), k);
      x.hand('front', t0, H + 2, (f) => nape(o, f, dir(f), -0.95 * x.mAt(f)), { elbow: [0.95, -0.5, 0] });
      x.hand('back', t0, H + 3, (f) => elbowOf(o, f, 'back'), { elbow: [0.9, -0.75, 0] });
      // Both faces a little to the viewer, or one of them shows only hair.
      x.key('headYaw', t0, H + 6, -0.5);
      x.face('effort', H + 2, 0.5);
    }
    // Feet that dig in: short steps, the back foot first when they are driven.
    for (const [x, s] of [[a, -1], [b, 1]] as const) {
      const t0 = x === a ? H + 1 : Math.max(from + 1, H - 3);
      let i = 0;
      for (let f = t0; f < end - 7; f += 8.5, i++) {
        const h: Half = i % 2 ? 'front' : 'back';
        const land = f + 7;
        const at = ground(m(Math.min(end, land + 4)), way(land + 4), s * gap);
        const q = spot(x, h, at, x.value('yaw', Math.min(end - 0.1, land + 4)), 1.2);
        x.step(h, f, land, q.at, q.yaw, { height: 0.03, heel: h === 'back' ? 0.35 : 0 });
      }
    }
    // One jerk, and they are apart.
    for (const [x, k] of [[a, -1], [b, 1]] as const) {
      const p = ground(m(end), way(end), k * (gap + 0.08));
      x.go(end, end + 8, p, 'out').set(end, end + 6, { sway: 0, neckR: 0, look: 1, headYaw: 0 });
      guard(x, end, end + 10);
      plant(x, end + 1, 9, { at: p });
      x.face('angry', end + 4, 0.2);
    }
    return { at: c.at, end: end + 9, free: end + 9 };
  },
});

// ---------------------------------------------------------------- throws
/** One knee on the ground, the other foot flat before it. */
function onKnee(a: Fighter, t0: number, t1: number, at: [number, number], yaw: number, o: { down?: Half; wide?: number } = {}): void {
  const down = o.down ?? 'back';
  const up: Half = down === 'back' ? 'front' : 'back';
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const s = (h: Half) => (a.side(h) === 'R' ? 1 : -1) * (o.wide ?? 0.14);
  const p = ground(at, f, 0.26, s(up));
  a.foot(up, t0, t1, a.stand(p[0], p[1], yaw + 0.1 * a.m), { ease: 'inOut', knee: [0.35, 0.2, 1] });
  const q = ground(at, f, -0.3 * (a.build.leg / 0.345), s(down));
  a.foot(down, t0, t1, { p: [q[0], a.actor.groundAt(q[0], q[1]) + 0.03, q[1]], d: norm([f[0] * 0.5, -0.85, f[2] * 0.5]), g: 0 }, { ease: 'inOut', knee: [0.15, -0.5, 1] });
}
/** Up from the knee, slowly: he has carried somebody. */
function off(a: Fighter, t: number, F: number, at: [number, number], yaw: number): number {
  a.go(t, t + F, at).key('yaw', t, t + F * 0.8, yaw);
  guard(a, t, t + F);
  plant(a, t, F * 0.9, { at, yaw });
  return t + F;
}
/**
 * Dhobi paat, the washerman: both hands on one arm, the back turned under him, down on one knee, and he is beaten on the ground
 * over the shoulder like a wet cloth.
 */
defineMove('dhobi paat', {
  ...STYLE, words: ['washerman throw', 'arm over the shoulder', 'dhobi pachhad'], needs: 0.2, distance: 0.72, frames: { wind: 12, recover: 46 }, direction: [0, 0, -1], power: 0.9, part: 'end', answers: HELD, contact: chest,
  perform: (a, b, t, c) => {
    seize(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.2);
    a.face('effort', H + 6, 0.6);
    const yaw = a.value('yaw', H);
    const [p, q] = [a.rootAt(H), b.rootAt(H)];
    const turn = a.m * Math.PI * 0.97;
    const y = yaw + turn;
    const d = mul(c.dir, -1);
    const inTo = ground(p, c.dir, 0.16);
    // In with the back foot, round, and under his chest.
    a.key('yaw', H + 1, H + 10, y).go(H + 1, H + 10, inTo).key('look', H, H + 6, 0);
    for (const [h, k] of [['back', 0], ['front', 4]] as const) { const s = (a.side(h) === 'R' ? 1 : -1) * 0.16; a.step(h, H + 1 + k, H + 6 + k, [inTo[0] - Math.cos(y) * s, inTo[1] + Math.sin(y) * s], y, { height: 0.05 }); }
    a.set(H + 1, H + 10, { h: a.build.hip * 0.64, lean: 0.42, hip: 0, twist: 0, sway: 0, neckR: 0, neckF: 0.2, shiftF: 0 });
    // The arm lies over the shoulder, held by both hands; it is pulled down to the knee.
    const pull = (f: number): Vec3 => { const k = a.bones(f); const w = smooth((f - H - 10) / 13); return add(k.hips, add(mul(k.trunk.u, lerp(0.5, 0.3, w)), add(mul(k.trunk.f, lerp(0.2, 0.4, w)), mul(k.trunk.r, 0.08 * a.mAt(f))))); };
    a.hand('front', H, H + 7, pull, { elbow: [0.8, -0.4, 0] }).hand('back', H, H + 8, (f) => add(pull(f), mul(a.bones(f).trunk.r, 0.09 * a.mAt(f))), { elbow: [0.8, -0.4, 0] });
    b.set(H, H + 9, { lean: 0.5, h: b.build.hip - 0.02, look: 0, alive: 0, hip: 0, twist: 0, sway: 0 }).go(H, H + 9, ground(q, c.dir, -0.12));
    b.hand('front', H, H + 5, pull).hand('back', H, H + 7, { right: 0.4, up: 0.5, forward: 0.2 });
    const [t0, t1] = [H + 9, H + 25];
    // Down on the knee while the other one goes over.
    onKnee(a, H + 10, H + 18, ground(inTo, d, 0.06), y, { down: 'back' });
    a.go(H + 10, H + 18, ground(inTo, d, 0.06)).set(H + 10, H + 18, { h: a.build.leg * 1.12, lean: 0.95 }, 'inOut').set(H + 18, H + 25, { lean: 1.12 }, 'in');
    const to = ground([inTo[0], 0, inTo[1]], d, 1.36);
    over(a, b, t0, t1, to, 0.62);
    b.hand('front', t0, t0 + 2, pull).hand('front', t1 - 4, t1, { right: -0.4, up: 0.62, forward: 0.16 });
    const free = landing(b, t1, d, 0.1);
    // He stays on the knee for a moment, both hands still closed.
    a.pulse('h', t1, -0.03, 2, 1, 6).key('look', t1 + 3, t1 + 9, 1);
    a.hand('front', t1 - 2, t1 + 4, { right: -0.14, up: 0.12, forward: 0.4 }).hand('back', t1 - 2, t1 + 4, { right: 0.14, up: 0.12, forward: 0.4 });
    const end = off(a, t1 + 12, 16, ground(inTo, d, 0.02), y + near(0, yawOf(d) - y));
    return { at: c.at, end, free, hits: [slam(b, a, t1, d, 0.95)] };
  },
});

/** Kneels over somebody who lies on the back, and presses both shoulders to the ground. He fights against it, less and less. */
function pinned(a: Fighter, b: Fighter, t: number, o: { from: number; hold?: number }): { end: number; hits: Hit[] } {
  const hold = o.hold ?? 44;
  const end = t + hold;
  // His own place on the ground: hips, and the way to the head.
  const lie = (f: number) => { const q = b.bones(f); return { hips: q.hips, up: flat(q.trunk.u) }; };
  const z = lie(t);
  const y0 = a.value('yaw', o.from);
  const yaw = y0 + near(0, yawOf(z.up) - y0);
  const at = ground([z.hips[0], 0, z.hips[2]], z.up, 0.08);
  a.key('yaw', o.from, t - 1, yaw).go(o.from, t, at);
  a.set(o.from, t, { h: a.build.leg * 0.98, lean: 0.74, hip: 0, twist: 0, sway: 0, neckR: 0, neckF: 0.1, shiftF: 0, look: 0.6, alive: 0 }, 'inOut');
  // Both knees beside his hips, the shins on the ground.
  HALVES.forEach((h, i) => {
    const k = a.side(h) === 'R' ? 1 : -1;
    const q = ground(at, z.up, -a.build.leg * 0.86 - a.build.foot, k * (b.build.waist + 0.05));
    a.foot(h, o.from + i * 2, t - 1 + i, { p: [q[0], a.actor.groundAt(q[0], q[1]) + 0.024, q[1]], d: norm([-z.up[0], -0.1, -z.up[2]]), g: 0 }, { ease: 'inOut', knee: [0.55, -0.4, 1] });
    const on = (f: number): Vec3 => { const c = b.bones(f); const w = b.side(h) === a.side(h) ? 1 : 1; return add(add(c.hips, mul(c.trunk.u, b.build.shoulder * 0.98)), add(mul(rightOfDir(z.up), k * b.build.chest * 0.9 * w), [0, b.build.depth * 0.7 + 0.02, 0])); };
    a.hand(h, t - 6, t, on, { ease: 'in', elbow: [0.8, 0.1, -0.5] });
  });
  // He bridges and kicks, twice, and the second time it is not much any more. Then an arm falls on the ground.
  b.set(t, t + 2, { alive: 0, look: 0 });
  for (const [i, k] of [1, 0.55].entries()) {
    const s = t + 5 + i * 14;
    b.pulse('h', s, 0.1 * k, 4, 2, 5, 'inOut').pulse('lean', s, -0.16 * k, 4, 2, 5, 'inOut').pulse('headYaw', s, (i ? 0.5 : -0.5) * k, 4, 2, 5, 'inOut');
    a.pulse('h', s + 1, 0.045 * k, 4, 2, 5, 'inOut').pulse('lean', s + 6, 0.08, 3, 2, 6, 'inOut');
    for (const h of HALVES) b.foot(h, s - 1, s + 4, b.legAt(h, 0.15, -0.42, h === 'front' ? 0.22 : 0.04, [0.2, -0.6, 0.8]), { knee: [0.4, 0, 1] }).foot(h, s + 6, s + 12, b.legAt(h, 0.14, -0.64, 0.02, [0.5, -0.3, 1]), { ease: 'in', knee: [0.5, 0, 1] });
  }
  for (const h of HALVES) b.hand(h, t, t + 5, (f) => a.handAt(f, a.side(h) === b.side(h) ? 'back' : 'front'), { elbow: [0.9, 0.1, 0.3] }).hand(h, t + 27, t + 33, { right: side(h) * 0.42, up: 0.4 + 0.1 * side(h), forward: -0.08 }, { ease: 'in' });
  b.face(OUCH, t, 1).face('effort', t + 5, 0.5).face('worried', t + 30, 0);
  a.face('effort', t - 2, 0.6);
  b.down = true;
  return { end, hits: [{ frame: t, at: add(b.bodyAt(t, 0.8), [0, 0.04, 0]), dir: [0, -1, 0], power: 0.45, kind: 'slam', by: a.name, on: b.name }, { frame: t + 33, at: b.bodyAt(t + 33, 0.8), dir: [0, -1, 0], power: 0.25, kind: 'fall', on: b.name }] };
}
/** After the pin: he gets off, stands, and looks down with respect. */
function leave(a: Fighter, b: Fighter, t: number): number {
  const p = a.rootAt(t);
  const yaw = a.value('yaw', t);
  const back = mul(flat(b.bones(t).trunk.u), -1);
  // Over the legs and away, so that nobody stands on him.
  const at = ground(p, back, 0.62, 0.36 * (b.view[0] * back[2] - b.view[2] * back[0] > 0 ? 1 : -1));
  a.set(t, t + 9, { h: a.build.hip * 0.72, lean: 0.62 }, 'inOut');
  for (const h of HALVES) a.hand(h, t, t + 8, { right: side(h) * 0.24, up: 0.12, forward: 0.3 });
  return off(a, t + 1, 22, at, yaw);
}
/**
 * Dhak, over the hip: one arm round the neck, the hip in front of him, and both go down; the one who throws ends above.
 * With all his strength (`!!`) he stays there until both shoulders are flat.
 */
defineMove('dhak', {
  ...STYLE, words: ['neck and hip throw', 'throws over the hip by the neck', 'headlock throw'], needs: 0.17, distance: 0.66, frames: { wind: 12, recover: 48 }, direction: [0, 0, -1], power: 0.8, part: 'end', answers: HELD, contact: chest,
  perform: (a, b, t, c) => {
    seize(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.2);
    a.face('effort', H + 4, 0.6);
    const yaw = a.value('yaw', H);
    const [p, q] = [a.rootAt(H), b.rootAt(H)];
    const d = mul(c.dir, -1);
    const turn = a.m * Math.PI * 0.72;
    const y = yaw + turn;
    const inTo = ground(p, c.dir, 0.14);
    a.key('yaw', H + 1, H + 10, y).go(H + 1, H + 10, inTo).key('look', H, H + 6, 0);
    for (const [h, k] of [['back', 0], ['front', 4]] as const) { const s = (a.side(h) === 'R' ? 1 : -1) * 0.2; a.step(h, H + 1 + k, H + 6 + k, [inTo[0] - Math.cos(y) * s, inTo[1] + Math.sin(y) * s], y, { height: 0.05 }); }
    a.set(H + 1, H + 10, { h: a.build.hip * 0.7, lean: 0.25, hip: 0, twist: 0, sway: 0.1, neckR: 0, neckF: 0.15, shiftF: 0 }).set(H + 10, H + 17, { h: a.build.hip * 0.86, lean: 0.75, sway: 0.2 }, 'inOut');
    // The arm stays round the neck all the way down.
    a.hand('back', H, H + 5, (f) => nape(b, f, mul(flat(b.bones(f).body.f), -1), 0), { elbow: [1, 0, 0.2] });
    a.hand('front', H, H + 6, (f) => elbowOf(b, f, 'back'), { elbow: [0.8, -0.4, 0] });
    b.set(H, H + 9, { lean: 0.45, h: b.build.hip - 0.03, look: 0, alive: 0, hip: 0, twist: 0, sway: 0 }).go(H, H + 9, ground(q, c.dir, -0.12));
    b.hand('back', H, H + 6, (f) => add(a.bodyAt(f, 0.75), mul(a.bones(f).body.r, 0.12))).hand('front', H, H + 7, { right: -0.36, up: 0.5, forward: 0.24 });
    const [t0, t1] = [H + 9, H + 24];
    over(a, b, t0, t1, ground([inTo[0], 0, inTo[1]], d, 0.98), 0.3);
    const free = landing(b, t1, d, 0.02);
    const hits: Hit[] = [slam(b, a, t1, d, 0.85)];
    if (c.power >= 0.88) {
      // Down with him, and over him.
      const r = pinned(a, b, t1 + 11, { from: H + 19 });
      hits.push(...r.hits);
      return { at: c.at, end: leave(a, b, r.end), free: r.end + 6, hits };
    }
    a.set(H + 17, t1 + 2, { h: a.build.hip * 0.62, lean: 0.95, sway: 0 }, 'in');
    onKnee(a, H + 17, t1, inTo, y + near(0, yawOf(d) - y), { down: 'back' });
    a.key('yaw', H + 15, t1, y + near(0, yawOf(d) - y));
    a.hand('back', t1 + 2, t1 + 9, { right: 0.2, up: 0.1, forward: 0.36 }).hand('front', t1 + 2, t1 + 9, { right: -0.2, up: 0.1, forward: 0.36 });
    a.key('look', t1 + 2, t1 + 8, 1);
    return { at: c.at, end: off(a, t1 + 10, 16, ground(inTo, d, -0.1), y + near(0, yawOf(d) - y)), free, hits };
  },
});
/** Kalajangh: under his arm, one hand through between the legs, and up with him across the shoulders. Then he is rolled off. */
defineMove('kalajangh', {
  ...STYLE, words: ['shoulder carry', 'fireman carry', 'fireman throw', 'lifts him on the shoulders'], needs: 0.33, distance: 0.5, frames: { wind: 13, recover: 66 }, direction: [0, 1, 0], power: 0.95, part: 'end', often: 0.8, answers: HELD, contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.25),
  perform: (a, b, t, c) => {
    seize(a, b, t, c, { low: 0.14 });
    if (c.missed) return empty(c);
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.4);
    a.face('effort', H + 2, 0.7);
    const p = a.rootAt(H);
    const yaw = a.value('yaw', H);
    const [under, up, go] = [H + 10, H + 27, H + 46];
    // Toward the viewer, so that the one who lies across can be seen from end to end.
    const open = yaw + near(0, Math.atan2(a.view[0], a.view[2]) - yaw) * 0.94;
    const at = ground(p, c.dir, 0.3);
    a.go(H, under, at).set(H, under, { h: a.build.hip * 0.52, lean: 1.05, hip: 0, twist: 0, sway: 0, neckF: -0.1, neckR: -0.1, look: 0 }, 'inOut');
    footing(a, H, under - 1, at, yaw, { wide: 1.35, first: 'front' });
    a.key('yaw', H + 5, up - 2, open);
    plant(a, under + 2, 12, { at, yaw: open, wide: 1.5 });
    // Heavy: first the back, then the legs, with a halt halfway.
    a.key('h', under, up, (f) => { const u = clamp((f - under) / (up - under), 0, 1); const w = u < 0.45 ? 0.4 * smooth(u / 0.45) : 0.4 + 0.6 * smooth((u - 0.52) / 0.48); return lerp(a.build.hip * 0.52, a.build.hip - 0.05, w); }, 'linear');
    a.set(under, up, { lean: 0.24, neckF: 0.5, neckR: 0 });
    // Across the shoulders, behind the neck: the head on one side, the legs on the other.
    const across = (f: number): Vec3 => { const k = a.bones(f); return add(k.top, add([0, lies(b) * 0.55 + 0.02, 0], mul(k.body.f, -a.build.chest - 0.05))); };
    const by = b.value('yaw', H);
    const head = mul(c.dir, -1);
    b.go(H + 3, up - 5, (f) => { const k = across(f); const w = ground([k[0], 0, k[2]], head, -0.2); return w; }).key('h', H + 4, up - 5, (f) => across(f)[1] - b.actor.groundAt(across(f)[0], across(f)[2])).key('flip', H + 2, up - 6, Math.PI / 2 - 0.05).key('yaw', H, up - 4, by + near(0, yawOf(head) - by));
    b.set(H, H + 6, { hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0, look: 0, headPitch: 0, headYaw: 0, headRoll: 0, neckR: 0, lean: 0.35 }).set(H + 8, up, { lean: 0.22, neckF: 0.15 });
    // One arm between his legs, one hand on his arm.
    const mine = (h: Half) => (a.side(h) === 'R' ? 1 : -1);
    limp(b, H + 2, H + 9);
    for (const h of HALVES) {
      const k = mine(h);
      a.hand(h, H + 1, under, (f) => add(b.bones(f).hips, add(mul(b.bones(f).body.u, h === 'back' ? -0.2 : 0.3), mul(a.bones(f).body.f, 0.05))), { elbow: [0.8, -0.4, 0.2] });
      a.hand(h, under + 2, up - 3, (f) => { const q = b.bones(f); const s = Math.sign(q.trunk.u[0] * a.bones(f).body.r[0] + q.trunk.u[2] * a.bones(f).body.r[2]) || 1; return add(add(q.hips, mul(q.trunk.u, s * k > 0 ? 0.4 : -0.16)), add(mul(a.bones(f).body.f, 0.13), [0, -0.05, 0])); }, { elbow: [0.9, -0.5, 0.3] });
      b.hand(h, up - 4, up + 2, (f) => { const q = b.bones(f); return add(b.shoulder(f, h), add([0, -0.42, 0], add(mul(q.trunk.u, 0.16 + 0.1 * Math.sin(f * 0.7 + k)), mul(rightOfDir(head), 0.08 * k)))); });
      b.foot(h, up - 4, up + 2, (f) => { const q = b.bones(f); const w = Math.sin(f * 0.62 + k * 1.5); return { p: add(q.hips, add(mul(q.trunk.u, -0.56), add([0, -0.18 - 0.09 * w, 0], mul(rightOfDir(head), 0.09 * k)))), d: norm(add(mul(q.trunk.u, -0.5), [0, -0.8, 0])), g: 0 }; });
    }
    // He carries him: the ground feels every step.
    a.pulse('h', up + 5, -0.045, 3, 1, 5, 'inOut').pulse('h', up + 13, -0.045, 3, 1, 5, 'inOut').pulse('sway', up + 2, 0.06, 5, 1, 6, 'inOut').pulse('sway', up + 10, -0.06, 5, 1, 6, 'inOut');
    // Down on the side of the head, out of the knees.
    const s = Math.sign(head[0] * Math.cos(open) * -1 + head[2] * Math.sin(open)) || 1;
    a.set(go - 7, go - 1, { h: a.build.hip - 0.2, sway: -0.2 * s * a.m }, 'inOut').set(go - 1, go + 4, { h: a.build.hip - 0.09, sway: 0.42 * s * a.m, lean: 0.4 }, 'out');
    b.cut(go);
    b.face(OUCH, go, 1);
    // He rolls off: round his own length, from the belly to the back, while he falls.
    const T = 14;
    const land = go + T;
    const q0 = b.bones(go);
    const [h0, y1] = [q0.hips[1] - q0.root[1], b.value('yaw', go)];
    b.go(go, land, ground(q0.root, head, 0.62), 'linear');
    b.key('h', go, go + 0.01, (f) => { const u = clamp((f - go) / T, 0, 1); return lerp(h0, lies(b), u * u) + 0.12 * Math.sin(Math.PI * Math.min(1, u * 1.3)); }, 'linear');
    b.key('flip', go, go + 5, Math.PI / 2).key('spin', go + 1, land - 1, Math.PI, 'inOut');
    b.set(go, go + 5, { lean: -0.12, neckF: 0.1 }, 'out');
    // Lying on the back said in the usual way: the same picture, from the other side.
    b.key('flip', land, land + 0.01, -Math.PI / 2, 'linear').key('spin', land, land + 0.01, 0, 'linear').key('yaw', land, land + 0.01, y1 + Math.PI, 'linear');
    limp(b, go, go + 4, { arms: 0.7 });
    const still = landing(b, land, head, 0.12);
    a.cut(go + 4);
    for (const h of HALVES) a.hand(h, go + 4, go + 10, { right: side(h) * 0.3, up: 0.4, forward: 0.4 }, { ease: 'out' });
    const goal = open + near(0, yawOf(head) - open);
    const end = off(a, go + 14, 18, ground(at, head, -0.12), goal);
    a.key('look', go + 6, go + 14, 1);
    return { at: c.at, end, free: still, hits: [{ frame: go, at: b.bodyAt(go, 0.4), dir: head, power: 0.8, kind: 'throw', by: a.name, on: b.name }, slam(b, a, land, head, 0.9)] };
  },
});
/** Both legs taken, he goes down on the back, and the other one is above him at once: both shoulders on the ground, won. */
defineMove('chit', {
  ...STYLE, words: ['pins him', 'both shoulders down', 'pins the shoulders', 'chit kar', 'takes the legs and pins'], needs: 0.17, distance: 0.52, frames: { wind: 14, recover: 80 }, direction: [0, 0.1, 1], power: 0.95, part: 'end', often: 0.9, answers: HELD, contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.12),
  perform: (a, b, t, c) => {
    const go = c.hit - 5;
    lunge(a, b, t, c, { wide: 1.2 });
    a.key('alive', t, t + 3, 0);
    a.set(t, go, { h: a.build.hip * 0.62, lean: 0.95, hip: 0, twist: 0, neckF: -0.2 }, 'out').set(go, c.hit, { h: a.build.hip * 0.5, lean: 1.1, shiftF: 0.06, neckR: -0.35, sway: -0.1 }, 'in');
    const thigh = (f: number, h: Half): Vec3 => { const q = b.bones(f); const k = a.side(h) === 'R' ? 1 : -1; return add(q.hips, add(mul(q.body.u, -0.2), add(mul(q.body.r, -k * (b.build.waist * 0.8)), mul(q.body.f, -0.05)))); };
    for (const h of HALVES) a.hand(h, t, go, { right: side(h) * 0.26, up: 0.4, forward: 0.3 }, { ease: 'out' });
    if (c.missed) { guard(a, c.hit + 4, c.hit + 15); return empty(c); }
    for (const h of HALVES) a.hand(h, go, c.hit, (f) => thigh(f, h), { ease: 'in', elbow: [0.9, -0.3, 0] });
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.3);
    a.face('effort', H, 0.7);
    const q = b.rootAt(H);
    const land = H + 15;
    const y0 = b.bones(H).hips[1] - q[1];
    const yb = b.value('yaw', H);
    // Lifted a little, and laid on the back.
    b.key('yaw', H, H + 4, yb + near(0, yawOf(mul(c.dir, -1)) - yb)).go(H, land, ground(q, c.dir, 0.42), 'linear');
    b.key('h', H, H + 0.01, (f) => { const u = clamp((f - H) / 15, 0, 1); return lerp(y0, lies(b), u ** 1.6) + 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.2; }, 'linear').key('flip', H + 1, land - 1, -Math.PI / 2, 'inOut');
    quiet(b, H);
    b.set(H, H + 5, { lean: 0.35, neckF: 0.3 }).set(land - 4, land, { lean: 0, neckF: 0 });
    HALVES.forEach((h) => { b.hand(h, H, H + 7, { right: side(h) * 0.44, up: 0.66, forward: 0.2 }, { ease: 'out' }).hand(h, land - 1, land + 4, { right: side(h) * 0.42, up: 0.6, forward: -0.06 }, { ease: 'in' }); b.foot(h, H, H + 6, b.legAt(h, 0.17, -0.38, 0.4, [0.2, -0.2, 1]), { ease: 'out', knee: [0.5, 0, 1] }).foot(h, land, land + 6, b.legAt(h, 0.2, -0.56, 0.12, [0.4, 0, 1]), { ease: 'in', knee: [0.6, 0, 1] }); });
    b.pulse('squash', land - 0.5, -0.14, 1.5, 1, 6);
    b.down = true;
    a.set(H, H + 7, { h: a.build.hip * 0.72, lean: 0.75, neckR: -0.1, sway: 0 });
    a.go(H, H + 8, ground(a.rootAt(H), c.dir, 0.22));
    a.step('back', H + 1, H + 8, ground(a.rootAt(H), c.dir, 0.3, 0.2 * a.m), a.value('yaw', H), { height: 0.05 });
    const r = pinned(a, b, land + 8, { from: H + 9 });
    return { at: c.at, end: leave(a, b, r.end), free: r.end + 6, hits: [slam(b, a, land, c.dir, 0.8), ...r.hits] };
  },
});

// ---------------------------------------------------------------- not to be thrown
/** The hips go back and down, the feet apart, and the hands press his head to the ground: nothing to take hold of. */
defineAnswer('sinks and widens', { avoids: true, own: true, words: ['sprawls low', 'sinks and stands wide', 'widens'], time: 6, against: (m) => m.kind === 'throw' || m.zone === 'legs', perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 8, b.start);
  const p = b.rootAt(t);
  const d = dirTo(a, b, h);
  const yaw = b.value('yaw', t);
  const to = ground(p, d, 0.34 * clamp(size, 0.7, 1.3));
  b.cut(t);
  b.key('alive', t, t + 2, 0);
  b.go(t, h, to, 'out').set(t, h, { h: b.build.hip - 0.3, lean: 0.95, hip: 0, twist: 0, sway: 0, neckF: -0.2, shiftF: -0.08 }, 'out');
  footing(b, t, h, to, yaw, { wide: 1.6, first: 'back', height: 0.03 });
  for (const q of HALVES) b.hand(q, t, h, { right: side(q) * 0.14, up: 0.5, forward: 0.34 }, { ease: 'out', elbow: [0.9, -0.3, 0] });
  b.face('effort', h - 4, 0.4);
  guard(b, h + 8, h + 20);
  plant(b, h + 9, 10, { at: to, yaw });
  return { free: h + 14 };
} });

// ---------------------------------------------------------------- before and after
const dust = (f: number, at: Vec3, power: number, by: string): Hit => ({ frame: Math.round(f), at, dir: [0, 1, 0], power, kind: 'step', by });
/** Earth of the akhara in both palms, rubbed: the hands are dry then. Quiet, not a show. */
defineAct('earth in the palms', { words: ['takes earth', 'rubs earth', 'earth on the hands'], styles: ['kushti'], perform: (f, _o, t) => {
  const p = f.rootAt(t);
  const yaw = f.value('yaw', t);
  const d: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  f.key('alive', t, t + 3, 0).key('look', t, t + 8, 0);
  footing(f, t, t + 9, [p[0], p[2]], yaw, { wide: 1.35, height: 0.03 });
  f.set(t, t + 13, { h: f.build.hip * 0.5, lean: 0.85, hip: 0, twist: 0, sway: 0, neckF: 0.1 }, 'inOut');
  for (const h of HALVES) {
    const g = ground(p, d, 0.42, side(h) * 0.09 * f.m);
    f.hand(h, t, t + 13, [g[0], f.actor.groundAt(g[0], g[1]) + 0.045, g[1]], { elbow: [0.8, 0, -0.3] });
    // Closed over it, lifted, and rubbed palm on palm.
    f.hand(h, t + 18, t + 30, (q) => { const c = f.bones(q); const w = Math.sin((q - t - 26) * 0.62) * (q > t + 26 ? 1 : 0) * side(h); return add(add(c.hips, mul(c.trunk.u, 0.36 + 0.045 * w)), add(mul(c.trunk.f, 0.36), mul(c.trunk.r, side(h) * f.mAt(q) * 0.034))); }, { elbow: [1, -0.4, 0] });
  }
  f.set(t + 18, t + 32, { h: f.build.hip - 0.12, lean: 0.3, neckF: 0.05 });
  f.key('look', t + 34, t + 42, 1);
  const end = t + 50;
  guard(f, end, end + 10);
  plant(f, end, 9);
  return { end: end + 9, hits: [dust(t + 13, add(ground3(f, ground(p, d, 0.42)), [0, 0.02, 0]), 0.22, f.name), dust(t + 33, f.handAt(t + 33, 'front'), 0.16, f.name)] };
} });
const ground3 = (f: Fighter, q: [number, number]): Vec3 => [q[0], f.actor.groundAt(q[0], q[1]), q[1]];
/** One thigh lifted and slapped with the open hand, the foot stamps down; then the other one. The ground hears it. */
defineAct('thigh slap', { words: ['slaps the thigh', 'slaps his thighs', 'jaangh thokna', 'taal thokna', 'challenges'], styles: ['kushti'], perform: (f, _o, t) => {
  const p = f.rootAt(t);
  const yaw = f.value('yaw', t);
  const at: [number, number] = [p[0], p[2]];
  const hits: Hit[] = [];
  f.key('alive', t, t + 3, 0).face('angry', t + 4, 0.6);
  footing(f, t, t + 8, at, yaw, { wide: 1.1, height: 0.03 });
  f.set(t, t + 8, { hip: 0, twist: 0, lean: 0.1, h: f.build.hip - 0.08, shiftF: 0, neckF: 0 });
  let e = t + 8;
  for (const h of ['front', 'back'] as const) {
    const o: Half = h === 'front' ? 'back' : 'front';
    const k = f.side(h) === 'R' ? 1 : -1;
    const [high, slap, stamp] = [e + 9, e + 14, e + 21];
    // The weight on the other leg, the knee as high as the hip, the hand far up behind the head.
    f.set(e, high, { shiftR: -side(h) * 0.09, h: f.build.hip - 0.03, lean: -0.06, sway: -side(h) * 0.1 }, 'inOut').set(high, slap, { lean: 0.26, sway: side(h) * 0.12 }, 'in').set(stamp - 3, stamp, { shiftR: 0, h: f.build.hip - 0.2, lean: 0.34, sway: 0 }, 'in');
    f.foot(h, e, high, f.legAt(h, 0.13, -0.24, 0.3, [0, -0.8, 0.6]), { ease: 'inOut', knee: [0.45, 0.9, 1] });
    f.hand(h, e, high, { right: side(h) * 0.24, up: 0.82, forward: -0.36 }, { ease: 'out', elbow: [1, 0.2, -0.4] });
    f.hand(o, e, high, { right: -side(h) * 0.34, up: 0.12, forward: 0.0 }, { elbow: [1, 0, -0.5] });
    // The middle of the thigh, from above and outside.
    const thigh = (q: number): Vec3 => { const c = f.bones(q); const a = add(c.hips, mul(c.pelvis.r, k * f.build.waist * 0.45)); const g = f.footAt(h, q); const ank = sub(g.p, mul(g.d, f.build.foot)); const m = mul(add(a, ank), 0.5); const v = sub(ank, a); const L = Math.min(f.build.leg * 1.99, Math.hypot(...v)); const out = Math.sqrt(Math.max(0, f.build.leg ** 2 - (L / 2) ** 2)); const w = norm(add(mul(c.body.f, 1), mul(c.body.u, 0.85))); const knee = add(m, mul(norm(sub(w, mul(v, (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / (L * L)))), out)); return add(add(a, mul(sub(knee, a), 0.62)), add(mul(c.body.u, 0.055), mul(c.body.r, k * 0.02))); };
    f.hand(h, high, slap, thigh, { ease: 'in', elbow: [1, -0.1, -0.4] }).hand(h, slap + 2, slap + 8, { right: side(h) * 0.42, up: 0.3, forward: 0.12 }, { ease: 'out', elbow: [1, 0, -0.4] });
    hits.push({ frame: slap, at: thigh(slap), dir: [0, -1, 0], power: 0.4, kind: 'block', by: f.name });
    const s = spot(f, h, at, yaw, 1.25);
    f.foot(h, stamp - 5, stamp, f.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'in' });
    f.pulse('squash', stamp, -0.04, 1, 1, 5);
    hits.push(dust(stamp, ground3(f, s.at), 0.45, f.name));
    e = stamp + 3;
  }
  f.face('smug', e, 0.2);
  guard(f, e + 6, e + 17);
  plant(f, e + 7, 9);
  return { end: e + 17, hits };
} });
const flatDistTo = (o: Fighter, t: number, p: [number, number]) => { const q = o.rootAt(t); return Math.hypot(q[0] - p[0], q[2] - p[1]); };
/** The one who has won gives his hand to the one who lies there, and pulls him up. That belongs to it. */
defineAct('helps him up', { words: ['helps up', 'gives him the hand', 'gives him a hand', 'offers a hand', 'pulls him up', 'lifts him up'], perform: (f, o, t) => {
  if (!o.down) return t + 1;
  t = Math.max(t, o.free);
  const q = o.bones(t);
  // Beside his knees, on the side of the feet, looking at him. Whoever lies on his face gets up toward the other side: there he stands before the head.
  const prone = q.trunk.f[1] < -0.3; const up = mul(flat(q.trunk.u), prone ? -1 : 1);
  const at = ground([q.hips[0], 0, q.hips[2]], up, prone ? -(o.build.torso + o.build.head * 2 + 0.22) : -0.78);
  const yaw = near(f.value('yaw', t), yawOf(up));
  const e = Math.hypot(at[0] - f.rootAt(t)[0], at[1] - f.rootAt(t)[2]) > 0.12 ? travel(f, t, at, { style: 'walk', yaw }) : t;
  f.key('alive', e, e + 3, 0).key('yaw', e - 2, e + 4, yaw);
  const [reach, hold, pull] = [e + 10, e + 15, e + 34];
  footing(f, e, e + 8, at, yaw, { wide: 1.2 });
  f.set(e, reach, { h: f.build.hip - 0.24, lean: 0.85, hip: 0, twist: 0.15, sway: 0, neckF: -0.1, look: 1 });
  const meet = (u: number): Vec3 => { const g = ground(at, up, lerp(0.56, 0.42, u), prone ? 0.24 * f.m * (1 - u) : 0); return [g[0], f.actor.groundAt(g[0], g[1]) + lerp(0.46, 0.86, u), g[1]]; };
  f.hand('back', e, reach, meet(0), { elbow: [0.6, -0.8, 0] }).hand('front', e, reach, { right: -0.16, up: 0.02, forward: 0.2 }, { elbow: [1, 0, -0.6] });
  f.face('happy', e + 4, 0.4);
  o.cut(e);
  for (const x of [f, o]) x.stance = 'calm';
  const end = getUp(o, hold, 'normal');
  o.face('worried', e + 4, 0).face('happy', end - 6, 0.6);
  // The hands find each other, and stay together until he stands.
  o.hand('back', e + 6, hold, meet(0), { elbow: [0.6, -0.6, 0] });
  const w = (g: number) => smooth((g - hold) / (pull - hold));
  // Getting up moves the hands by itself; as long as he is held, this one belongs to the other.
  for (let g0 = hold; g0 < pull; g0 += 1) o.hand('back', g0, g0 + 0.01, (g) => meet(w(g)), { ease: 'linear', elbow: [0.6, -0.6, 0] });
  for (const x of [f, o]) { const v = stanceOf('calm').hands.back; x.hand('back', pull, pull + 11, { right: v[0], up: v[1], forward: v[2] }); }
  f.hand('back', hold, hold + 0.01, (g) => meet(w(g)), { ease: 'linear', elbow: [0.6, -0.6, 0] });
  f.set(hold, pull, { h: f.build.hip - 0.05, lean: 0.12, shiftF: -0.06 });
  // Back, as far as the other one comes forward.
  const away = ground(at, up, Math.min(0, flatDistTo(o, end, at) - 0.86));
  f.go(hold + 4, pull + 2, away);
  f.step('front', hold + 4, hold + 12, ground(away, up, 0.1, -0.1 * f.m), yaw, { height: 0.04 }).step('back', hold + 11, hold + 19, ground(away, up, -0.12, 0.11 * f.m), yaw - 0.4 * f.m, { height: 0.04 });
  o.free = end + 1;
  guard(f, end + 2, end + 13);
  plant(f, end + 2, 10);
  return Math.round(end + 13);
} });

defineArt('kushti', {
  words: ['pehlwani', 'pehelwani', 'pahalwan', 'pehlwan', 'kushti wrestler', 'indian wrestling', 'akhara', 'dangal'],
  about: 'No blows: neck and arm, throws with the whole weight, both shoulders on the ground',
  stance: 'kushti', keepsHands: true,
  moves: { 'kushti grip': 2.6, 'dhobi paat': 1.6, dhak: 1.5, kalajangh: 1, chit: 1.1, lift: 0.5, tackle: 0.7, push: 0.8 },
  answers: { 'sinks and widens': 3, catch: 1.4, block: 1, back: 0.8, sidestep: 0.8 },
  combos: [['kushti grip', 'dhobi paat'], ['kushti grip', 'dhak'], ['push', 'chit'], ['kushti grip', 'kalajangh']],
  finishes: ['dhak', 'chit', 'dhobi paat', 'kalajangh'],
  distance: 1.35, rest: [12, 26], circles: 0.6,
  acts: { opens: ['earth in the palms', 'thigh slap'], between: ['circles', 'thigh slap'], teases: ['thigh slap'], wins: ['helps him up', 'thigh slap'] },
  // From foot to foot, the hands searching for the neck.
  idle: (f, t0, t1) => { let i = 0; for (let t = t0; t < t1 - 20; t += 22, i++) f.pulse('shiftR', t, i % 2 ? 0.05 : -0.05, 9, 3, 10, 'inOut').pulse('sway', t, i % 2 ? 0.08 : -0.08, 9, 3, 10, 'inOut').nudge(i % 2 ? 'front' : 'back', t + 2, [0, 0.1, 0.08], 6, 2, 8); },
  weak: { punch: 1.35, kick: 1.35, far: 1.4, near: 0.7, throw: 0.55 },
});
