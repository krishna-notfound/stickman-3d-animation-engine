/** Holding somebody and throwing them. Here one move writes both bodies: the one who is thrown follows the hands of the other. */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { OUCH, drift } from './answers.ts';
import { ahead, G, launch, lies, limp } from './falls.ts';
import { defineAnswer, defineMove, type Hit, type MoveCall, type Performed } from './moves.ts';
import type { Half } from './rig.ts';
import type { Fighter } from './rig.ts';
import { flat, yawOf } from './space.ts';
import { guard } from './stances.ts';
import { plant } from './steps.ts';
import { bodySpot, dirTo, lunge } from './strikes.ts';

const HALVES: Half[] = ['front', 'back'];
const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
const still = (b: Fighter, t: number) => b.set(t, t + 4, { hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0, look: 0, headPitch: 0, headYaw: 0, headRoll: 0, neckR: 0 });
export const slam = (b: Fighter, a: Fighter, f: number, dir: Vec3, power: number): Hit => ({ frame: f, at: add(b.rootAt(f), [0, 0.03, 0]), dir: norm(add(mul(dir, 0.4), [0, -1, 0])), power, kind: 'slam', by: a.name, on: b.name });

/** The grab: step in, the front hand on the arm, the back one on the chest. */
export function grab(a: Fighter, b: Fighter, t: number, c: MoveCall): void {
  lunge(a, b, t, c, { wide: 1.1 });
  a.key('alive', t, t + 3, 0);
  a.set(t, c.hit - 3, { hip: -0.2, twist: 0, lean: 0.1, h: a.build.hip - 0.1 });
  a.set(c.hit - 3, c.hit, { lean: 0.24, hip: 0 });
  for (const h of HALVES) a.hand(h, t, c.hit - 3, { right: h === 'front' ? -0.24 : 0.24, up: 0.46, forward: 0.26 }).hand(h, c.hit - 3, c.hit, h === 'front' ? (f) => b.handAt(f, 'front') : c.at, { ease: 'in', elbow: [0.7, -0.5, 0] });
  if (c.missed) { guard(a, c.hit + 3, c.hit + 12); return; }
}
/** After a grab that found nobody. */
const empty = (c: MoveCall): Performed => ({ end: c.hit + 11 });

/** `b` goes over `a` in an arc from where they are to `to`, turning over forward, and lands on the back. */
export function over(a: Fighter, b: Fighter, t0: number, t1: number, to: [number, number], top: number): void {
  const c = b.bones(t0);
  const from = c.root;
  const y0 = c.hips[1] - from[1];
  const T = t1 - t0;
  const yaw = b.value('yaw', t0);
  const u = (f: number) => clamp((f - t0) / T, 0, 1);
  // Slowly up, quickly down.
  const w = (f: number) => 0.55 * u(f) + 0.45 * u(f) ** 2;
  b.go(t0, t0 + 0.01, (f) => [lerp(from[0], to[0], w(f)), lerp(from[2], to[1], w(f))], 'linear');
  b.key('h', t0, t0 + 0.01, (f) => lerp(y0, lies(b), u(f) ** 2) + top * Math.sin(Math.PI * Math.min(1, u(f) * 1.02)) ** 1.1, 'linear');
  const f0 = b.value('flip', t0);
  b.key('flip', t0, t0 + 0.01, (f) => lerp(f0, Math.PI * 1.5, smooth(u(f) * 0.96 + 0.04)), 'linear').key('flip', t1, t1 + 0.01, -Math.PI / 2, 'linear');
  b.key('yaw', t0, t0 + 3, yaw);
  still(b, t0);
  b.set(t0, t0 + 6, { lean: 0.45, neckF: 0.2 }).set(t1 - 5, t1, { lean: 0, neckF: 0 });
  limp(b, t0, t0 + 5, { arms: 0.5 });
}
export function landing(b: Fighter, t: number, d: Vec3, slide: number): number {
  const P = b.rootAt(t);
  const hop = 8;
  b.pulse('squash', t - 0.5, -0.16, 1.5, 1, 7);
  b.key('h', t, t + 0.01, (f) => { const u = clamp(f - t, 0, hop); return lies(b) + G * 0.8 * u * (hop - u); }, 'linear');
  b.go(t, t + hop + 8, ahead(P, d, slide), 'out');
  HALVES.forEach((h, i) => {
    b.foot(h, t - 1, t + 5 + i, b.legAt(h, 0.14, -0.5, 0.36, [0.2, 0.2, 1]), { ease: 'out', knee: [0.4, 0, 1] }).foot(h, t + 6 + i, t + 12 + i, b.legAt(h, 0.12 + 0.05 * i, -0.64, 0.02, [0.5, -0.3, 1]), { ease: 'in', knee: [0.5, 0, 1] });
    b.hand(h, t - 1, t + 4 + i, { right: h === 'front' ? -0.46 : 0.46, up: 0.55, forward: 0.2 }, { ease: 'out' }).hand(h, t + 5 + i, t + 11 + i, { right: h === 'front' ? -0.4 : 0.36, up: h === 'front' ? 0.56 : 0.3, forward: -0.09 }, { ease: 'in' });
  });
  b.down = true;
  b.face(OUCH, t, 1.6).face('dizzy', t + 12, 0);
  return t + hop + 10;
}

function shoulder(high: boolean) {
  return (a: Fighter, b: Fighter, t: number, c: MoveCall): Performed => {
    grab(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.2);
    const yaw = a.value('yaw', H);
    const p = a.rootAt(H);
    const q = b.rootAt(H);
    // Pulled off balance, the back turned under him, low; then the hips go up and the arms down.
    const inTo = ahead(p, c.dir, 0.2);
    const turn = a.m * Math.PI * (high ? 1 : 0.8);
    a.key('yaw', H + 1, H + 9, yaw + turn).go(H + 1, H + 9, inTo);
    for (const [h, k] of [['back', 0], ['front', 4]] as const) {
      const s = (a.side(h) === 'R' ? 1 : -1) * 0.14;
      const y = yaw + turn;
      a.step(h, H + 1 + k, H + 5 + k, [inTo[0] - Math.cos(y) * s, inTo[1] + Math.sin(y) * s], y, { height: 0.05 });
    }
    a.set(H + 1, H + 9, { h: a.build.hip * 0.66, lean: 0.35, hip: 0, twist: 0, look: 0 });
    a.set(H + 9, H + 17, { h: a.build.hip * 0.95, lean: 0.95 }, 'inOut').set(H + 17, H + 24, { h: a.build.hip * 0.72, lean: 0.85 }, 'in');
    // Both hold the same arm.
    const grip = (f: number): Vec3 => { const k = a.bones(f); const w = smooth((f - H - 8) / 14); return add(k.hips, add(mul(k.trunk.u, lerp(0.5, 0.42, w)), add(mul(k.trunk.f, lerp(0.22, 0.42, w)), mul(k.trunk.r, 0.1 * a.mAt(f))))); };
    a.hand('front', H, H + 7, grip, { elbow: [0.8, -0.3, 0] }).hand('back', H, H + 8, (f) => add(grip(f), mul(a.bones(f).trunk.r, 0.1 * a.mAt(f))), { elbow: [0.8, -0.3, 0] });
    b.set(H, H + 8, { lean: 0.35, h: b.build.hip - 0.03, look: 0, alive: 0, hip: 0, twist: 0 });
    b.go(H, H + 8, ahead(q, c.dir, -0.1));
    b.hand('front', H, H + 5, grip).hand('back', H, H + 6, { right: 0.36, up: 0.5, forward: 0.2 });
    const d = mul(c.dir, -1);
    const [t0, t1] = [H + 8, H + 24];
    const to = ahead([inTo[0], 0, inTo[1]], d, 1.42);
    over(a, b, t0, t1, to, high ? 0.72 : 0.42);
    b.hand('front', t0, t0 + 2, grip).hand('front', t1 - 5, t1, { right: -0.4, up: 0.6, forward: 0.2 });
    const free = landing(b, t1, d, 0.16);
    a.hand('front', t1 - 2, t1 + 4, { right: -0.2, up: 0.1, forward: 0.3 }).hand('back', t1 - 2, t1 + 4, { right: 0.2, up: 0.1, forward: 0.3 });
    a.key('look', t1, t1 + 5, 1);
    guard(a, t1 + 6, t1 + 18);
    plant(a, t1 + 6, 11, { at: inTo, yaw: yaw + turn + near(0, yawOf(d) - yaw - turn) });
    a.key('yaw', t1 + 6, t1 + 16, yaw + turn + near(0, yawOf(d) - yaw - turn));
    return { at: c.at, end: t1 + 16, free, hits: [slam(b, a, t1, d, c.power)] };
  };
}
const HELD = { hit: ['down'], avoid: ['back', 'sidestep'] };
const chest = (a: Fighter, b: Fighter, h: number) => bodySpot(b, h, dirTo(a, b, h), 0.75);
defineMove('shoulder throw', { needs: 0.3, styles: ['martial', 'street', 'mass'], words: ['throws over the shoulder', 'judo throw', 'throw'], kind: 'throw', holds: true, distance: 0.72, frames: { wind: 11, recover: 40 }, zone: 'body', direction: [0, 0, -1], power: 0.8, part: 'end', often: 0.8, answers: HELD, contact: chest, perform: shoulder(true) });
defineMove('hip throw', { needs: 0.3, styles: ['martial', 'street'], words: ['throws over the hip'], kind: 'throw', holds: true, distance: 0.7, frames: { wind: 11, recover: 40 }, zone: 'body', direction: [0, 0, -1], power: 0.65, often: 0.5, answers: HELD, contact: chest, perform: shoulder(false) });

defineMove('spin throw', {
  needs: 0.33,
  styles: ['mass', 'hero'], words: ['giant swing', 'spins and throws', 'swings round'], kind: 'throw', holds: true, distance: 0.72, frames: { wind: 11, recover: 55 }, zone: 'body', direction: [0, 0.2, 1], power: 0.95, part: 'end', often: 0.6, answers: HELD, contact: chest,
  perform: (a, b, t, c) => {
    grab(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.4);
    const yaw = a.value('yaw', H);
    const start = H + 10;
    const turns = 2;
    const N = 42;
    const out = start + N;
    const p = a.rootAt(H);
    // By the feet, round and round, faster and faster.
    const m = a.m;
    const angle = (f: number) => { const u = clamp((f - H - 4) / (out - H - 4), 0, 1.06); return turns * Math.PI * 2 * (0.6 * u + 0.4 * u * u) * m; };
    a.key('yaw', H + 4, H + 4.01, (f) => (yaw + angle(f)) * 1, 'linear');
    a.set(H, H + 9, { lean: -0.05, h: a.build.hip - 0.14, hip: 0, twist: 0, look: 0 }).set(start, out, { lean: -0.38 });
    const way = (f: number): Vec3 => { const y = yaw + angle(f); return [Math.sin(y), 0, Math.cos(y)]; };
    const held = (f: number): Vec3 => add(a.rootAt(f), mul(way(f), 1.14));
    b.go(H + 2, H + 10, (f) => { const q = held(f); return [q[0], q[2]]; });
    still(b, H);
    const by = b.value('yaw', H);
    b.key('yaw', H + 2, H + 4, (f) => by + near(0, yawOf(mul(c.dir, -1)) - by) + angle(f), 'linear').key('flip', H + 1, H + 10, -Math.PI / 2 + 0.12).key('h', H + 1, H + 10, (f) => 0.62 + 0.3 * clamp((f - start) / N, 0, 1) + 0.05 * Math.sin(angle(f) * 1)).set(H + 1, H + 8, { lean: -0.1 });
    for (const h of HALVES) {
      const s = a.side(h) === 'R' ? 1 : -1;
      const grip = (f: number): Vec3 => { const k = a.bones(f); return add(add(k.hips, mul([0, 1, 0], 0.26 + 0.12 * clamp((f - start) / N, 0, 1))), add(mul(way(f), 0.46), mul(k.body.r, 0.09 * s))); };
      a.hand(h, H + 1, H + 8, grip, { elbow: [0.5, -0.8, 0] });
      const mine = b.side('front') === (s > 0 ? 'L' : 'R') ? 'front' : 'back';
      b.foot(mine, H + 1, H + 9, (f) => ({ p: add(grip(f), add(mul(way(f), -0.04), [0, 0.06, 0])), d: norm(add([0, 1, 0], mul(way(f), -0.4))), g: 0 }), { knee: [0.3, 0, 1] });
      b.hand(h, H + 2, H + 12, (f) => { const k = b.bones(f); return add(b.shoulder(f, h), add(mul(k.trunk.u, 0.4), mul(k.chest.r, (b.side(h, f) === 'R' ? 1 : -1) * 0.2))); });
    }
    // Small steps round.
    for (let f = H + 4, i = 0; f < out - 2; i++) {
      const n = Math.max(3.4, 7 - i * 0.5);
      const h: Half = i % 2 ? 'front' : 'back';
      const y = yaw + angle(f + n);
      const s = (a.side(h) === 'R' ? 1 : -1) * 0.15;
      a.step(h, f, f + n * 0.92, [p[0] - Math.cos(y) * s, p[2] + Math.sin(y) * s], y, { height: 0.04 });
      f += n;
    }
    const w = yaw + angle(out);
    const go: Vec3 = [Math.cos(w) * a.m * 0.35 + Math.sin(w), 0, -Math.sin(w) * a.m * 0.35 + Math.cos(w)];
    const d = flat(go);
    b.cut(out);
    const r = launch(b, out, d, { dist: 2.3, air: 20, power: 0.95, by: a.name, shape: 'arch' });
    b.face('dizzy', r.land + 6, 0);
    a.cut(out);
    a.key('yaw', out, out + 10, w + near(0, yawOf(d) - w), 'out').set(out, out + 5, { lean: 0.3, look: 0.6 }, 'out');
    for (const h of HALVES) a.hand(h, out, out + 5, { right: h === 'front' ? -0.2 : 0.2, up: 0.5, forward: 0.5 }, { ease: 'out' });
    plant(a, out + 2, 12, { yaw: w + near(0, yawOf(d) - w) });
    for (let i = 0; i < 3; i++) a.pulse('sway', out + 8 + i * 8, i % 2 ? -0.1 : 0.1, 4, 0, 5, 'inOut');
    guard(a, out + 12, out + 26);
    return { at: c.at, end: out + 24, free: r.still, hits: [{ frame: out, at: b.bodyAt(out, 0.4), dir: norm(add(d, [0, 0.2, 0])), power: 0.9, kind: 'throw', by: a.name, on: b.name }, ...r.hits] };
  },
});
defineMove('lift', {
  needs: 0.33,
  styles: ['mass', 'hero'], words: ['lifts and throws', 'lifts overhead', 'body slam', 'picks up'], kind: 'throw', holds: true, distance: 0.72, frames: { wind: 11, recover: 50 }, zone: 'body', direction: [0, 1, 0.3], power: 0.95, part: 'end', often: 0.6, answers: HELD, contact: chest,
  perform: (a, b, t, c) => {
    grab(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    b.cut(H);
    b.face('shock', H, 1.4);
    const [up, go] = [H + 16, H + 36];
    const p = a.rootAt(H);
    const yaw = b.value('yaw', H);
    // Down, under him, and up over the head. He lies across the view, so that both can be seen.
    a.go(H, H + 7, ahead(p, c.dir, 0.12)).set(H, H + 7, { h: a.build.hip * 0.62, lean: 0.4, hip: 0, twist: 0 }).set(H + 7, up, { h: a.build.hip, lean: -0.08, look: 0 }, 'inOut');
    plant(a, H + 1, 7, { at: ahead(p, c.dir, 0.12), wide: 1.25 });
    still(b, H);
    const top = a.build.hip + a.build.torso + a.build.head * 1.82 + lies(b) * 0.9;
    b.go(H + 2, up, (f) => { const k = a.bones(f).headBase; return [k[0], k[2]]; }).key('h', H + 4, up, (f) => top - (a.build.hip - a.bones(f).hips[1]), 'inOut').key('flip', H + 3, up, -Math.PI / 2, 'inOut').key('yaw', H + 3, up, yaw).set(H + 3, up, { lean: -0.12 });
    limp(b, H + 2, H + 9);
    for (const h of HALVES) {
      const s = a.side(h) === 'R' ? 1 : -1;
      a.hand(h, H + 1, H + 8, (f) => add(b.bodyAt(f, h === 'front' ? 0.55 : 0.15), mul(a.bones(f).body.r, 0.12 * s)));
      a.hand(h, H + 8, up, (f) => { const k = a.bones(f); return add(add(k.headBase, [0, a.build.head * 0.98, 0]), add(mul(k.body.r, 0.27 * s), mul(k.body.f, 0.02))); }, { elbow: [1, 0, -0.2] });
      // Kicking and waving up there.
      b.hand(h, up, up + 5, (f) => { const k = b.bones(f); return add(b.shoulder(f, h), add(mul(k.chest.r, (b.side(h, f) === 'R' ? 1 : -1) * 0.36), mul(k.trunk.f, 0.18 * Math.sin(f * 0.9 + s)))); });
      b.foot(h, up, up + 5, (f) => { const k = b.bones(f); const w = Math.sin(f * 0.8 + s * 1.6); return { p: add(k.hips, add(mul(k.body.u, -0.6), add(mul(k.body.f, 0.05 + 0.14 * w), mul(k.body.r, (b.side(h, f) === 'R' ? 1 : -1) * 0.1)))), d: norm(add(mul(k.body.u, -0.5), mul(k.body.f, 1))), g: 0 }; });
    }
    a.pulse('h', up + 6, -0.05, 4, 2, 5, 'inOut');
    a.set(go - 8, go - 3, { lean: -0.3, h: a.build.hip - 0.12 }).set(go - 3, go + 2, { lean: 0.5, h: a.build.hip - 0.05 }, 'in');
    b.cut(go);
    b.face(OUCH, go, 1);
    const r = launch(b, go, c.dir, { dist: 1.9, air: 19, power: 1, by: a.name, shape: 'arch' });
    b.face('dizzy', r.land + 6, 0);
    a.cut(go + 0.5);
    for (const h of HALVES) a.hand(h, go, go + 4, { right: h === 'front' ? -0.16 : 0.16, up: 0.62, forward: 0.46 }, { ease: 'out' });
    a.key('look', go, go + 5, 1);
    guard(a, go + 10, go + 24);
    return { at: c.at, end: go + 22, free: r.still, hits: [{ frame: go, at: b.bodyAt(go, 0.4), dir: c.dir, power: 0.85, kind: 'throw', by: a.name, on: b.name }, ...r.hits] };
  },
});
defineMove('suplex', {
  needs: 0.33,
  styles: ['mass', 'street'], words: ['throws over the head', 'throws backwards'], kind: 'throw', holds: true, distance: 0.62, frames: { wind: 11, recover: 44 }, zone: 'body', direction: [0, 0.6, -1], power: 0.9, part: 'end', often: 0.4, answers: HELD, contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.3),
  perform: (a, b, t, c) => {
    grab(a, b, t, c);
    if (c.missed) return empty(c);
    const H = c.hit;
    // The head goes beside the other one, not into it.
    a.set(H - 5, H - 1, { sway: -0.47, neckR: -0.23 });
    b.cut(H);
    b.face('shock', H, 1.4);
    const p = a.rootAt(H);
    // Bends back and to the side, and the other one comes down behind the free shoulder.
    a.set(H, H + 8, { h: a.build.hip * 0.62, lean: 0.3, sway: -0.47, neckR: -0.23, hip: 0, twist: 0, look: 0 }).set(H + 8, H + 20, { h: a.build.hip * 0.95, lean: -0.39, neckF: 0.3, sway: -0.6, neckR: -0.52 }, 'inOut').go(H + 6, H + 18, ahead(p, c.dir, 0.16));
    const d = mul(c.dir, -1);
    const [t0, t1] = [H + 7, H + 25];
    b.set(H, t0, { lean: 0.28, hip: 0, twist: 0, look: 0, alive: 0 });
    over(a, b, t0, t1, ahead(p, d, 1.71), 1.2);
    for (const h of HALVES) { const s = a.side(h) === 'R' ? 1 : -1; a.hand(h, H + 1, H + 6, (f) => add(b.bodyAt(f, 0.12), mul(b.bones(f).body.r, -0.16 * s)), { elbow: [1, -0.2, 0] }).hand(h, H + 19, H + 24, { right: h === 'front' ? -0.4 : 0.4, up: 0.8, forward: 0.1 }, { ease: 'out' }); }
    const free = landing(b, t1, d, 0.2);
    // Catches himself with a step back, and looks round at the work.
    const e = ahead(p, d, 0.12);
    const yaw = a.value('yaw', H);
    a.step('back', H + 17, H + 23, ahead(p, d, 0.42), yaw - 0.6 * a.m, { height: 0.06 }).go(H + 18, H + 28, e).set(t1, t1 + 9, { lean: 0.12, neckF: 0, sway: 0, neckR: 0 });
    const goal = yaw + near(0, yawOf(d) - yaw);
    a.key('yaw', t1 + 7, t1 + 18, goal).key('look', t1 + 6, t1 + 12, 1);
    guard(a, t1 + 8, t1 + 20);
    plant(a, t1 + 7, 12, { at: e, yaw: goal });
    return { at: c.at, end: t1 + 18, free, hits: [slam(b, a, t1, d, 0.9)] };
  },
});

export { still };

// ---------------------------------------------------------------- against things
defineAnswer('wall', { down: true, words: ['hits the wall', 'against the wall', 'into the wall'], perform: (b, a, hit) => {
  const t = hit.frame;
  const d = drift(b, a, hit);
  const p = b.rootAt(t);
  // The nearest wall on the way.
  const found = (b.place.walls ?? []).map((w) => { const n = flat(w.facing); const v = -(d[0] * n[0] + d[2] * n[2]); const far = ((p[0] - w.at[0]) * n[0] + (p[2] - w.at[2]) * n[2] - b.build.head * 0.72) / Math.max(1e-4, v); return { n, v, far }; }).filter((w) => w.v > 0.25 && w.far > 0.15 && w.far < 5).sort((x, y) => x.far - y.far)[0];
  b.cut(t);
  b.face(OUCH, t, 1.6);
  if (!found) { const r = launch(b, t, d, { dist: 1 + 1.6 * hit.power, power: hit.power, by: hit.by }); return { free: r.still, hits: r.hits }; }
  const T = Math.max(6, Math.round(found.far * 6));
  const on = t + T;
  const to = ahead(p, d, found.far);
  const yaw = near(b.value('yaw', t), yawOf(found.n));
  const y0 = b.bones(t).hips[1] - p[1];
  still(b, t);
  b.go(t, on, to, 'linear').key('yaw', t, on, yaw).set(t, t + 3, { lean: 0.5 }, 'out').set(on - 3, on, { lean: -0.08, flip: 0, neckF: 0.35 }, 'in');
  b.key('h', t, t + 0.01, (f) => { const u = clamp(f - t, 0, T); return lerp(y0, 0.74, u / T) + (G / 2) * u * (T - u); }, 'linear');
  limp(b, t, t + 4);
  // Flat against it for a moment, then down along it until they sit.
  b.pulse('squash', on - 0.5, -0.1, 1.5, 2, 6);
  HALVES.forEach((h, i) => { b.hand(h, on - 2, on + 1, { right: h === 'front' ? -0.44 : 0.44, up: 0.62, forward: -0.04 }, { ease: 'out' }); b.foot(h, on - 2, on + 1, b.legAt(h, 0.16, -0.62, 0.06, [0.4, -0.8, 0.6])); b.hand(h, on + 9, on + 21 + i * 2, { right: h === 'front' ? -0.26 : 0.26, up: -0.02, forward: 0.12 }); b.foot(h, on + 6, on + 19 + i, b.legAt(h, 0.12 + 0.04 * i, -0.02, 0.62, [0.4, 1, 0.3]), { knee: [0.3, 1, 0.2] }); });
  b.key('h', on, on + 0.01, 0.74, 'linear').key('h', on + 5, on + 18, 0.11, 'fall').go(on + 5, on + 18, ahead([to[0], 0, to[1]], found.n, 0.1)).set(on + 8, on + 22, { lean: 0.12, neckF: 0.4, headPitch: 0.25, headRoll: 0.2 });
  b.face('dizzy', on + 10, 0);
  b.down = true;
  const at = add(b.bodyAt(on, 0.6), mul(found.n, -b.build.head * 0.72));
  return { free: on + 26, hits: [{ frame: on, at, dir: mul(found.n, -1), power: clamp(hit.power * 1.05, 0, 1), kind: 'crash', by: hit.by, on: b.name }, { frame: on + 18, at: add(b.rootAt(on + 18), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.25, kind: 'fall', by: hit.by, on: b.name }] };
} });
defineAnswer('table', { down: true, words: ['through the table', 'crashes through the table', 'onto the table'], perform: (b, a, hit) => {
  const t = hit.frame;
  const p = b.rootAt(t);
  const table = [...(b.place.tables ?? [])].sort((x, y) => Math.hypot(x.at[0] - p[0], x.at[2] - p[2]) - Math.hypot(y.at[0] - p[0], y.at[2] - p[2]))[0];
  b.cut(t);
  b.face('shock', t, 1.8);
  if (!table) { const r = launch(b, t, drift(b, a, hit), { dist: 1 + 1.6 * hit.power, power: hit.power, by: hit.by }); return { free: r.still, hits: r.hits }; }
  const v = sub(table.at, p);
  const far = Math.hypot(v[0], v[2]);
  const d = flat(v);
  const r = launch(b, t, d, { dist: far, air: Math.round(15 + far * 4), onto: table.height, power: 0.9, by: hit.by, bounce: 0, slide: 0 });
  // The top holds for two frames, breaks, and he goes on to the ground.
  const on = r.land;
  b.key('h', on + 1, on + 9, lies(b), 'fall').set(on + 1, on + 5, { lean: 0.5, neckF: 0.3 }, 'out').set(on + 7, on + 12, { lean: 0, neckF: 0 });
  HALVES.forEach((h) => { b.foot(h, on, on + 5, b.legAt(h, 0.14, -0.42, 0.46, [0.2, 0.3, 1]), { ease: 'out' }).foot(h, on + 9, on + 16, b.legAt(h, 0.12, -0.64, 0.02, [0.5, -0.3, 1]), { ease: 'in', knee: [0.5, 0, 1] }); b.hand(h, on, on + 5, { right: h === 'front' ? -0.4 : 0.4, up: 0.6, forward: 0.3 }, { ease: 'out' }).hand(h, on + 9, on + 15, { right: h === 'front' ? -0.4 : 0.36, up: 0.4, forward: -0.09 }, { ease: 'in' }); });
  b.pulse('squash', on + 8, -0.12, 1.5, 1, 6);
  b.face(OUCH, on, 1.5).face('dizzy', on + 16, 0);
  return { free: on + 18, hits: [{ frame: on, at: [table.at[0], b.rootAt(on)[1] + table.height, table.at[2]], dir: norm(add(d, [0, -1.2, 0])), power: 1, kind: 'crash', by: hit.by, on: b.name }, { frame: on + 9, at: add(b.rootAt(on + 9), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.6, kind: 'fall', by: hit.by, on: b.name }] };
} });
