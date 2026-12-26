/**
 * Ninjutsu of the cinema: not seen, one blow, gone. A long line seen from the side with one straight arm; or a shadow close to the ground.
 * He strikes out of the run, from behind, from above and out of smoke. What runs, rolls and climbs is shared with parkour (`free-kit.ts`).
 */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH, drift, snapHead } from '../answers.ts';
import { ahead, kneel, lies, lieFlat, topple } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, type Hit, type MoveCall, type Performed } from '../moves.ts';
import { pushedOut, type Fighter } from '../rig.ts';
import { flatDist, yawOf } from '../space.ts';
import { defineStance, guard } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot, rightOfDir } from '../strikes.ts';
import { changedSides, comesDown, HALVES, hipsTo, lowerSpot, near, on, openTo, palm, part, roll, run, runTime, side, sizeOf, skid, slid, slide, smooth, ways, type Spot } from './free-kit.ts';
import { inHand } from '../blades/arm.ts';
import { Tool } from '../blades/tool.ts';
import { weaponOf } from '../blades/weapons.ts';
import { defineArt } from '../skill/arts.ts';
import { armsFor, rushes, rushOn } from './parkour.ts';

defineStance('ninjutsu', { front: [0.0, 0.44, 0.05, 0], back: [0.05, -0.33, 1.35, 0], low: 0.2, turn: 1.25, lean: -0.06, twist: 0.12, hands: { front: [-0.02, 0.46, 0.57], back: [0.08, 0.42, 0.28] }, elbows: { front: [0.2, -1, 0], back: [0.7, -0.5, -0.5] }, alive: 0.12 });
defineStance('shadow', { front: [-0.1, 0.25, 0.1, 0], back: [0.13, -0.24, 0.7, 0.6], low: 0.3, turn: 0.35, lean: 0.85, hands: { front: [-0.3, 0.2, -0.36], back: [0.26, 0.2, -0.42] }, elbows: { front: [0.4, 0.5, -0.2], back: [0.4, 0.5, -0.2] }, alive: 0.08 });

/** To the right of the way, on the side of the viewer: 1 or -1. */
export const open = (f: Fighter, d: Vec3): number => { const r = rightOfDir(d); return Math.sign(r[0] * f.view[0] + r[2] * f.view[2]) || 1; };
/** How long it takes to run in from so far, on top of a wind-up of `wind`. */
export const runsIn = (wind: number, stop: number) => (metres: number): number => Math.max(0, runTime(Math.max(0.2, metres - stop)) - wind);

// ---------------------------------------------------------------- one blow in passing
/** He stands as if nothing had happened. Then the knees know it. */
defineAnswer('falls late', { down: true, words: ['falls later', 'stands and falls', 'does not know it yet'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  b.face(OUCH, t, 1.2).face('shock', t + 5, 0);
  const d = drift(b, a, hit);
  b.set(t, t + 2, { twist: 0.25, h: b.build.hip - 0.05 }, 'out').set(t + 2, t + 8, { lean: 0.05, twist: 0, hip: -0.1, h: b.build.hip - 0.005, alive: 0, look: 0, sway: 0 }, 'inOut');
  b.pulse('sway', t, 0.1, 2, 0, 5);
  for (const h of HALVES) b.hand(h, t, t + 9, { right: side(h) * 0.27, up: 0.05, forward: 0.13 }, { elbow: [1, 0, -0.4] });
  plant(b, t + 2, 8, { yaw: b.value('yaw', t), wide: 0.7 });
  // Nothing moves but the eyes. One knee gives, once.
  // Whoever has a sword puts it away first.
  const go = t + (inHand(a, t) ? 56 : 27);
  b.pulse('h', go - 9, -0.07, 3, 0, 5, 'inOut').pulse('sway', go - 9, 0.12, 4, 0, 8, 'inOut').pulse('headPitch', go - 12, 0.3, 6, 6, 8, 'inOut');
  b.face('dizzy', go - 8, 0);
  // On the face, where the other one came from: who struck is behind him now.
  const r = topple(b, go, mul(d, -1), { frames: 19, power: 0.4, by: hit.by, bounce: 0.18 });
  return { free: r.still, hits: r.hits };
} });
/** How deep he runs, as a part of the height of his hips: deeper for somebody small. */
const lowFor = (a: Fighter, at: Vec3): number => clamp(0.17 + (a.build.hip * 0.83 + a.build.shoulder * 0.86 + a.actor.groundAt(at[0], at[2]) - at[1] - a.build.arm * 0.8) / a.build.hip, 0.17, 0.42);
/** How far beside a place he has to run, so that an arm of `long` arms reaches it from the height of his shoulder. */
const besides = (a: Fighter, at: Vec3, long: number, most: number): number => { const y = a.build.hip * (1 - lowFor(a, at)) + a.build.shoulder * 0.86 + a.actor.groundAt(at[0], at[2]) - at[1]; return clamp(Math.sqrt(Math.max(0.01, (long * a.build.arm) ** 2 - y * y)), a.build.arm * 0.4, a.build.arm * most); };
/** Runs through him: beside him on the frame `hit`, `aside` metres nearer to the viewer, and on. Returns where he goes on from. */
export function runPast(a: Fighter, b: Fighter, t: number, c: MoveCall, o: { aside: number; before: number; after: number; arms?: 'back' | 'pump' | 'none' }): { d: Vec3; end: number; s: number } {
  const s = open(a, c.dir);
  const r = b.rootAt(c.hit);
  const at = add(add(r, mul(rightOfDir(c.dir), s * o.aside)), mul(c.dir, -o.before));
  const flying = rushes(a, t);
  run(a, t, [at[0], at[2]], { flying, frames: c.hit - t, arms: o.arms ?? armsFor(a), low: lowFor(a, c.at) });
  const d = c.dir;
  run(a, c.hit, on(at, d, o.after), { flying: true, frames: Math.max(5, Math.round(o.after / 0.17)), arms: 'none', keep: true });
  changedSides(a, b);
  return { d, end: c.hit + Math.max(5, Math.round(o.after / 0.17)), s };
}
/** A child is mostly head: there is no breast that an arm could reach beside it. */
const allHead = (b: Fighter) => b.build.torso <= b.build.head * 1.52;
defineMove('passing blow', {
  styles: ['ninjutsu'], words: ['strikes in passing', 'runs past and strikes', 'hits in passing', 'cuts through', 'blow in passing'], kind: 'punch', distance: 0.42, start: [1.5, 9], runUp: runsIn(6, 0.3), frames: { wind: 6, recover: 34 }, zone: 'body', direction: [0.5, 0, 0.8], power: 0.85, part: 'end', needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['stagger', 'spin', 'falls late', 'falls late'], avoid: ['sidestep', 'roll', 'back', 'duck', 'block'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); const spotAt = (up: number) => bodySpot(b, h, d, up, 0.03, 0.95 * open(a, d)); if (allHead(b)) return headSpot(b, h, d, 1.1 * open(a, d), 0.1); return pushedOut(lowerSpot(b, h, d, spotAt(0.72), a.build.hip + a.build.torso * 0.72, spotAt), 0.02, b.bones(h), b.build); },
  perform: (a, b, t, c) => {
    const p = runPast(a, b, t, c, { aside: allHead(b) ? b.build.head + a.build.arm * 1.4 : b.build.chest * 1.1 + besides(a, c.at, 1.72, 1.2), before: 0.12, after: 0.95 });
    const hand = a.side('front') === (p.s > 0 ? 'L' : 'R') ? 'front' : 'back';
    const other = hand === 'front' ? 'back' : 'front';
    const m = side(hand);
    // The arm lies folded across the chest, opens like a blade, and stays there, long, behind him.
    a.hand(hand, c.hit - 8, c.hit - 3, { right: -m * 0.12, up: 0.46, forward: 0.24 }, { elbow: [0.9, -0.2, 0.4] }).hand(hand, c.hit - 3, c.hit, c.at, { ease: 'in', elbow: [0.8, -0.3, 0.2] });
    a.hand(hand, c.hit, c.hit + 4, { right: m * 0.5, up: 0.38, forward: -0.3 }, { ease: 'out', elbow: [0.6, 0.2, -0.4] });
    a.set(c.hit - 6, c.hit - 2, { twist: -0.35 * m * -1, lean: 0.5 }).set(c.hit - 2, c.hit + 3, { twist: 0.45 * m * -1, lean: 0.42 }, 'out');
    // Down in a long line with the back to him. Nobody looks round.
    const e = p.end;
    const at = a.rootAt(e);
    const stop = on(at, p.d, 0.62);
    const yaw = near(a.value('yaw', e), yawOf(p.d));
    const N = 10;
    const mine = a.m;
    const go = (f: number) => on(at, p.d, 0.62 * (1 - (1 - part(f, e, e + N)) ** 2));
    a.go(e, e + 0.01, go, 'linear');
    a.set(e, e + 6, { h: a.build.hip * 0.52, lean: 0.62, hip: -0.35, twist: 0, look: 0, neckF: 0.12, headPitch: 0.2 }, 'out');
    a.foot('front', e, e + 4, (f) => { const q = on(go(f), p.d, 0.36 * sizeOf(a)); return a.stand(q[0], q[1], yaw - 0.1 * mine, 0); }, { arc: 0.03 }).foot('back', e, e + 5, (f) => { const q = on(go(f), p.d, -0.42 * sizeOf(a)); return a.stand(q[0], q[1], yaw - 0.7 * mine, 0.7); }, { arc: 0.02 });
    a.hand(hand, e, e + 6, { right: m * 0.34, up: 0.56, forward: -0.42 }, { elbow: [0.6, 0.2, -0.4] }).hand(other, c.hit - 4, e + 4, { right: -m * 0.1, up: 0.3, forward: 0.32 }, { elbow: [0.8, -0.4, 0] });
    for (const [h, x, turn, heel] of [['front', 0.36, 0.1, 0], ['back', -0.42, 0.7, 0.7]] as const) { const q = on(stop, p.d, x * sizeOf(a)); a.foot(h, e + N, e + N + 0.01, a.stand(q[0], q[1], yaw - turn * a.m, heel), { ease: 'linear' }); }
    // A long stillness, then slowly up.
    const up = e + N + 16;
    guard(a, up, up + 14);
    a.key('look', up, up + 1, 0);
    plant(a, up + 1, 12, { at: stop, yaw });
    return { at: c.at, end: up + 12, hits: [{ frame: e + 1, at: palm(a, at[0], at[2], 0.02), dir: p.d, power: 0.3, kind: 'step', by: a.name }] };
  },
});

defineMove('running cut', {
  styles: ['ninjutsu blade'], with: ['sword', 'dagger'], words: ['cuts in passing', 'runs past and cuts', 'cut in passing', 'one cut'], kind: 'blade', distance: 0.62, start: [1.8, 9], runUp: runsIn(6, 0.4), frames: { wind: 6, recover: 30 }, zone: 'body', direction: [0.4, 0, 0.9], power: 0.95, part: 'end', needs: 0.5, asWritten: true, often: 0,
  answers: { hit: ['falls late', 'falls late'], avoid: ['sidestep', 'roll', 'back', 'parry', 'block'] },
  misses: (_a, b, h, ans) => !!ans.avoids && !(ans.kind && inHand(b, h)),
  // The flat of the blade passes along the belt: nobody is cut open.
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.3, 0.045),
  perform: (a, b, t, c) => {
    const tool = inHand(a, t);
    if (!tool) throw new Error(`${a.name} has no weapon in the hand at frame ${Math.round(t)}. Give one with weapons: [...], or let them pick one up.`);
    // He passes on the side of the viewer, or nobody sees the blade. `R` leads from him to the other one.
    const s = open(a, c.dir);
    const w = tool.hand === 'R' ? 1 : -1;
    const R = mul(rightOfDir(c.dir), -s);
    const W = mul(rightOfDir(c.dir), w);
    const k = sizeOf(b);
    const r = b.rootAt(c.hit);
    void k;
    // As far beside him as arm and blade ask for.
    const reach = Math.min(tool.long * 0.62, 0.42);
    const at = add([c.at[0], 0, c.at[2]], add(mul(R, -(reach + besides(a, c.at, 1.72, 1.5) * (W[0] * R[0] + W[2] * R[2] > 0 ? 1 : 0.62))), mul(c.dir, -0.22)));
    void r;
    run(a, t, [at[0], at[2]], { flying: rushes(a, t), frames: c.hit - t, arms: 'none', lean: 0.55, low: lowFor(a, c.at) });
    const N = 6;
    run(a, c.hit, on(at, c.dir, 1.0), { flying: true, frames: N, arms: 'none', keep: true });
    changedSides(a, b);
    const hand = tool.hand;
    const free = hand === 'R' ? 'L' : 'R';
    tool.both(t, t + 3, 0);
    // The blade trails behind him while he runs, then lies across the way of the other one.
    a.hand(hand, t, t + 6, { right: 0.24 * w * a.m, up: 0.06, forward: -0.24 }, { elbow: [0.7, 0, -1] }).hand(free, t, t + 6, { right: -0.2 * w * a.m, up: 0.36, forward: 0.3 });
    tool.turn(t, t + 6, () => ({ y: norm(add(mul(c.dir, -1), add(mul(W, 0.25), [0, 0.12, 0]))), x: [0, -1, 0] }));
    const y = norm(add(mul(R, 1), mul(c.dir, -0.06)));
    a.hand(hand, c.hit - 5, c.hit, sub(c.at, mul(y, reach)), { ease: 'in', elbow: [0.8, -0.2, -0.4] });
    const turnAt = (f: number) => { const q = f < c.hit ? 1.9 * (1 - part(f, c.hit - 5, c.hit)) : -1.5 * part(f, c.hit, c.hit + 5); return { y: norm(add(mul(y, Math.cos(q)), mul(c.dir, -Math.sin(q)))), x: norm(add(mul(c.dir, Math.cos(q)), mul(y, Math.sin(q)))) }; };
    tool.turn(c.hit - 5, c.hit - 3, turnAt, 'inOut');
    a.hand(hand, c.hit, c.hit + 5, { right: 0.36 * w * a.m, up: 0.42, forward: 0.42 }, { ease: 'out', elbow: [0.8, 0, -0.2] });
    const e = c.hit + N;
    const yaw = near(a.value('yaw', e), yawOf(c.dir));
    const p = a.rootAt(e);
    const mine = a.m;
    const go = (f: number) => on(p, c.dir, 0.55 * (1 - (1 - part(f, e, e + 9)) ** 2));
    a.go(e, e + 0.01, go, 'linear').set(e, e + 6, { h: a.build.hip * 0.54, lean: 0.52, hip: -0.3, twist: 0, look: 0, headPitch: 0.15 }, 'out');
    for (const [h, x, turn, heel] of [['front', 0.4, 0.1, 0], ['back', -0.4, 0.7, 0.7]] as const) {
      a.foot(h, e + (h === 'front' ? 0 : 0.5), e + 5, (f) => { const q = on(go(f), c.dir, x * sizeOf(a)); return a.stand(q[0], q[1], yaw - turn * mine, heel); }, { arc: 0.03 });
      const q = on(go(e + 9), c.dir, x * sizeOf(a));
      a.foot(h, e + 9, e + 9.01, a.stand(q[0], q[1], yaw - turn * a.m, heel), { ease: 'linear' });
    }
    a.hand(free, c.hit, e + 5, { right: -0.4 * w * a.m, up: 0.3, forward: -0.24 }, { elbow: [0.8, 0.2, -0.4] });
    tool.turn(e, e + 5, () => ({ y: norm(add(c.dir, add(mul(W, 0.35), [0, 0.1, 0]))), x: [0, -1, 0] }), 'out');
    return { at: c.at, end: e + 17, hits: [{ frame: e + 1, at: palm(a, p[0], p[2], 0.02), dir: c.dir, power: 0.3, kind: 'step', by: a.name }] };
  },
});

// ---------------------------------------------------------------- from behind, from above, out of the smoke
const facesAway = (b: Fighter, d: Vec3, t: number): boolean => { const f = ways(b.value('yaw', t)); return f[0] * d[0] + f[2] * d[2] > 0.25; };
/** Round him to his back, close and low, on the side of the viewer. He turns too late. `t` to `t + F`. */
function round(a: Fighter, b: Fighter, t: number, F: number, gap: number, ends: (yaw: number) => Vec3): void {
  const c = b.rootAt(t);
  const p = a.rootAt(t);
  const yaw = b.value('yaw', t);
  const back = yaw + Math.PI + 0;
  const from = Math.atan2(p[0] - c[0], p[2] - c[2]);
  const eye = Math.atan2(a.view[0], a.view[2]);
  // Through the side of the viewer.
  const mid = near(from, eye);
  const to = near(mid, back);
  const D = Math.hypot(p[0] - c[0], p[2] - c[2]);
  const ang = (u: number) => (u < 0.5 ? lerp(from, mid, smooth(u * 2) * 0.5 + u) : lerp(mid, to, u * 2 - 1));
  const rad = (u: number) => lerp(D, Math.max(gap, 0.58), Math.min(1, u * 1.8)) + (u > 0.75 ? (gap - Math.max(gap, 0.58)) * smooth(u * 4 - 3) : 0);
  const turned = yaw + near(0, Math.atan2(Math.sin(ang(0.5)), Math.cos(ang(0.5))) - yaw) * 0.35;
  const last = ends(turned);
  const at = (f: number): Spot => { const u = part(f, t, t + F); const w = smooth((u - 0.5) / 0.5); return [lerp(c[0] + Math.sin(ang(u)) * rad(u), last[0], w), lerp(c[2] + Math.cos(ang(u)) * rad(u), last[2], w)]; };
  a.go(t, t + 0.01, at, 'linear').key('yaw', t, t + 3, (f) => { const q = at(f); const y0 = a.value('yaw', t - 1); return near(y0, Math.atan2(c[0] - q[0], c[2] - q[1])); });
  a.set(t, t + 4, { h: a.build.hip * 0.7, lean: 0.6, look: 1 }).set(t + F - 4, t + F, { h: a.build.hip - 0.08, lean: 0.25 });
  const n = 4;
  for (let i = 0; i < n; i++) { const h = i % 2 ? 'front' as const : 'back' as const; const land = t + ((i + 1) * F) / n; const q = at(land + 1); const y = Math.atan2(c[0] - q[0], c[2] - q[1]); const x = (a.side(h) === 'R' ? 1 : -1) * 0.1; a.step(h, land - (F / n) * 1.3 < t ? t : land - (F / n) * 1.3, land, [q[0] - Math.cos(y) * x, q[1] + Math.sin(y) * x], y, { height: 0.06 }); }
  // He sees only where the other one has been.
  b.cut(t + 3);
  b.key('yaw', t + 5, t + F, turned).key('look', t + 2, t + 5, 1).key('headYaw', t + 4, t + F, 0);
  b.face('shock', t + 5, 0.6);
}
/** Lies as if asleep, on the back, the head where the hands of the other one lay it down. */
defineMove('silent takedown', {
  styles: ['ninjutsu'], words: ['takes him from behind', 'takedown from behind', 'grabs from behind', 'silent grab'], kind: 'throw', holds: true, distance: 0.42, start: [0.36, 1.9], frames: { wind: 13, recover: 62 }, runUp: (m, a) => (a.foe && facesAway(a.foe, dirTo(a, a.foe, a.free), a.free) ? Math.max(0, Math.round((m - 0.8) * 12)) : 6), zone: 'body', direction: [0, -0.3, -1], power: 0.35, part: 'end', needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['down'], avoid: ['sidestep', 'back'] },
  contact: (_a, b, h) => headSpot(b, h, mul(ways(b.value('yaw', h)), -1), 0, 0.5, 0.02),
  perform: (a, b, t, c): Performed => {
    const H = c.hit;
    const kb = sizeOf(b);
    const gap = 0.36 * (0.5 + 0.5 * kb);
    a.key('alive', t, t + 2, 0);
    const behind = facesAway(b, dirTo(a, b, t), t);
    // A little to the far side, so that the two heads lie beside each other and his face is seen.
    const place = (yaw: number): Vec3 => { const x = ways(yaw); return add(add(b.rootAt(t), mul(x, -gap)), mul(rightOfDir(x), -0.24 * kb * open(a, x))); };
    if (!behind) round(a, b, t, H - t, gap, place);
    const F = ways(b.value('yaw', H));
    const s = open(a, F);
    const R = mul(rightOfDir(F), s);
    const r = b.rootAt(H);
    const A0 = place(b.value('yaw', H));
    if (behind) {
      const p = a.rootAt(t);
      const D = flatDist(p, A0);
      const yaw = near(a.value('yaw', t), yawOf(F));
      a.go(t, H - 1, [A0[0], A0[2]], 'inOut').key('yaw', t, t + 5, yaw);
      const n = Math.max(2, Math.round(D / 0.42));
      for (let i = 0; i < n; i++) { const h = (n - i) % 2 ? 'back' as const : 'front' as const; const u = (i + 1) / n; const q = on(add(p, mul(sub(A0, p), smooth(u))), F, h === 'front' ? 0.1 : -0.12); const x = (a.side(h) === 'R' ? 1 : -1) * 0.1; a.step(h, t + ((H - 2 - t) * i) / n, t + ((H - 2 - t) * (i + 1)) / n, [q[0] - Math.cos(yaw) * x, q[1] + Math.sin(yaw) * x], yaw, { height: 0.07 }); }
      // Up out of the dark behind him, the hands first.
      a.set(t, H - 6, { h: a.build.hip * 0.82, lean: 0.5, hip: 0, twist: 0, look: 1 }).set(H - 6, H, { h: a.build.hip - 0.03, lean: 0.12 });
    } else { a.go(H - 1, H, [A0[0], A0[2]], 'linear'); }
    const yawA = near(a.value('yaw', H), yawOf(F));
    a.key('yaw', H - 1, H + 2, yawA);
    const nearHand = (a.side('front') === 'R' ? 1 : -1) * Math.sign(R[0] * -Math.cos(yawA) + R[2] * Math.sin(yawA)) > 0 ? 'front' as const : 'back' as const;
    const farHand = nearHand === 'front' ? 'back' as const : 'front' as const;
    a.set(H - 5, H + 2, { sway: 0, neckR: 0 });
    const lean = Math.sign(-Math.cos(yawA) * R[0] + Math.sin(yawA) * R[2]) * a.m;
    a.key('neckR', H - 5, H + 1, -0.4 * lean);
    // One hand over the mouth, the other arm round the chest.
    const mouth = (f: number): Vec3 => { const q = b.bones(f); return add(q.headBase, mul(norm(add(mul(q.trunk.f, 0.86), add(mul(R, 0.5), mul(q.trunk.u, -0.42)))), b.build.head + 0.02)); };
    const chest = (f: number): Vec3 => { const q = b.bones(f); return add(add(q.hips, mul(q.trunk.u, b.build.torso * 0.72)), add(mul(q.trunk.f, b.build.depth + 0.03), mul(R, 0.02))); };
    a.hand(nearHand, t + (H - t) * 0.3, H - 4, { right: side(nearHand) * 0.36, up: 0.66, forward: 0.2 }, { ease: 'out', elbow: [1, 0.2, 0] }).hand(nearHand, H - 4, H, mouth, { ease: 'in', elbow: [1, 0.1, 0.1] });
    a.hand(farHand, t + (H - t) * 0.3, H - 4, { right: side(farHand) * 0.36, up: 0.5, forward: 0.2 }, { ease: 'out', elbow: [1, 0.2, 0] }).hand(farHand, H - 4, H + 1, chest, { ease: 'in', elbow: [1, 0, 0.1] });
    if (c.missed) { guard(a, H + 3, H + 13); plant(a, H + 3, 10); return { end: H + 12 }; }
    for (const f of [a, b]) f.key('solid', H - 4, H, 0);
    const seized = a.look(H)[a.side(nearHand) === 'L' ? 'armL' : 'armR'].end;
    // He: on the toes, both hands at the arm that holds him, one kick at the air. Then the arms fall.
    b.cut(H);
    b.face('shock', H, 1.6).face('worried', H + 9, 0).face('asleep', H + 21, 0);
    const pull = H + 20;
    b.set(H, H + 3, { lean: -0.22, hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, h: b.build.hip + 0.01, alive: 0, look: 0, neckF: -0.12, headPitch: 0, headYaw: 0 }, 'out');
    for (const h of HALVES) b.hand(h, H + 1, H + 5, (f) => { const w = a.look === undefined ? c.at : a.handAt(f, nearHand); const q = b.bones(f); return add(add(w, mul(q.trunk.u, -0.09 - (h === 'front' ? 0 : 0.05))), add(mul(q.trunk.f, 0.02), mul(q.trunk.r, 0.05 * side(h) * b.mAt(f)))); }, { ease: 'out', elbow: [1, -0.3, 0.2] });
    const f0 = HALVES.map((h) => b.footAt(h, H));
    b.foot('front', H + 4, H + 8, b.legAt('front', 0.08, -0.4 * kb, 0.4 * kb, [0, 0.2, 1]), { ease: 'out', knee: [0.2, 0.8, 1] }).foot('front', H + 10, H + 14, { ...f0[0], g: 0 }, { ease: 'inOut' });
    b.pulse('sway', H + 4, 0.1, 3, 0, 4).pulse('sway', H + 10, -0.1, 3, 0, 5).pulse('squash', H + 12, -0.03, 4, 0, 5);
    for (const h of HALVES) b.hand(h, H + 17 + (h === 'front' ? 0 : 3), H + 27, (f) => { const q = b.shoulder(f, h); return [q[0], Math.max(q[1] - b.build.arm * 1.9, b.actor.groundAt(q[0], q[2]) + 0.036), q[2]]; }, { ease: 'fall', elbow: [0.5, -0.4, -0.5] });
    b.pulse('headRoll', H + 20, 0.5, 6, 200, 8, 'inOut').pulse('headPitch', H + 20, 0.25, 6, 18, 8, 'inOut');
    // Laid down backward over his heels, slowly, without a sound.
    const down = pull + 26;
    const w = (f: number) => smooth(part(f, pull, down));
    const root = b.rootAt(pull);
    const hip0 = b.build.hip;
    b.go(pull, pull + 0.01, (f) => on(root, F, -0.62 * kb * Math.sin((w(f) * Math.PI) / 2)), 'linear');
    b.key('flip', pull, pull + 0.01, (f) => (-Math.PI / 2) * w(f), 'linear').key('h', pull, pull + 0.01, (f) => lies(b) + (hip0 - lies(b)) * Math.cos((w(f) * Math.PI) / 2) ** 0.9, 'linear').set(pull, down, { lean: 0, neckF: 0.12 });
    HALVES.forEach((h, i) => { const heel = sub(f0[i].p, mul(f0[i].d, b.build.foot)); b.foot(h, pull + 2, pull + 12 + i * 3, { p: add([heel[0], b.actor.groundAt(heel[0], heel[2]), heel[2]], [0, b.build.foot * 0.95, 0]), d: norm(add([0, 1, 0], mul(F, 0.35))), g: 0 }, { knee: [0.3, 0.3, 1] }); });
    b.down = true;
    // The other one goes back with him, deeper and deeper, the hands under the arms, and lets go only on the ground.
    const A1 = add(add(r, mul(F, -(0.62 + b.build.torso + b.build.head * 1.5) * kb - 0.2)), mul(R, -0.03));
    a.go(pull - 2, down, [A1[0], A1[2]], 'inOut');
    const steps = [['back', 0.02, 0.36, 0.34], ['front', 0.3, 0.66, 0.68], ['back', 0.6, 1.0, 1.0]] as const;
    for (const [h, u0, u1, x] of steps) { const q = on(add(A0, mul(sub(A1, A0), x)), F, h === 'front' ? 0.12 : -0.2); const z = (a.side(h) === 'R' ? 1 : -1) * 0.13; a.step(h, pull + (down - pull) * u0, pull + (down - pull) * u1, [q[0] - Math.cos(yawA) * z, q[1] + Math.sin(yawA) * z], yawA, { heel: h === 'back' ? 0.7 : 0, height: 0.05 }); }
    const q1 = on(A1, F, 0.12); const z1 = (a.side('front') === 'R' ? 1 : -1) * 0.15;
    a.step('front', down - 2, down + 5, [q1[0] - Math.cos(yawA) * z1, q1[1] + Math.sin(yawA) * z1], yawA, { height: 0.04 });
    a.set(pull, down, { h: a.build.hip * 0.5, lean: 0.8, neckF: 0.2 }).key('neckR', pull, down, 0);
    a.key('look', H, H + 4, 0.6);
    const sideA = { front: a.side('front'), back: a.side('back') };
    for (const h of HALVES) a.hand(h, pull, pull + 7, (f) => { const q = b.shoulder(f, sideA[h]); return add(q, add(mul(F, 0.02), [0, -0.05, 0])); }, { elbow: [1, -0.2, -0.2] }).hand(h, down + 2, down + 12, { right: side(h) * 0.24, up: 0.12, forward: 0.3 });
    // Still for a moment. A look over the shoulder, and up.
    const up = down + 12;
    a.pulse('headYaw', down + 4, 0.9, 5, 8, 6, 'inOut');
    const off = on(A1, F, -0.34);
    guard(a, up + 4, up + 20);
    a.go(up + 4, up + 17, off);
    plant(a, up + 4, 14, { at: off, yaw: yawA, first: 'back' });
    b.face('asleep', down, 0);
    return { at: seized, end: up + 18, free: down + 4, hits: [{ frame: down, at: [...b.rootAt(down)] as Vec3, dir: [0, -1, 0], power: 0.12, kind: 'fall', by: a.name, on: b.name }] };
  },
});

/** Comes down on somebody from a roof, a wall, a crate, or out of a leap: both feet on the shoulders, and he folds up under him. */
defineMove('drops on him', {
  styles: ['ninjutsu'], words: ['drop from above', 'jumps on him', 'falls on him from above', 'lands on his shoulders'], kind: 'kick', holds: true, distance: 0.05, start: [0.5, 4.5], runUp: (m) => Math.round(m * 2.2), frames: { wind: 20, recover: 46 }, zone: 'head', direction: [0, -1, 0.2], power: 0.85, part: 'end', needs: 0.5, asWritten: true, often: 0,
  answers: { hit: ['down'], avoid: ['roll', 'sidestep'] },
  contact: (_a, b, h) => { const q = b.bones(h); return add(q.top, mul(q.trunk.f, -0.05)); },
  perform: (a, b, t, c): Performed => {
    const H = c.hit;
    const k = sizeOf(a);
    const r = b.rootAt(H);
    const p = a.rootAt(t);
    const top = c.at[1];
    const d = c.dir;
    const s = open(a, d);
    const yaw = near(a.value('yaw', t), yawOf(d));
    const crouch = a.build.hip * 0.42;
    const T = Math.round(clamp(12 + flatDist(p, r) * 2.4, 13, 22));
    const off = H - T;
    a.key('alive', t, t + 2, 0).key('yaw', t, t + 6, yaw);
    a.set(t, off - 2, { h: crouch, lean: 0.8, hip: 0, twist: 0, sway: 0, look: 1 }, 'inOut').set(off - 2, off + 3, { lean: 0.1 }, 'out').set(H - 6, H, { lean: 0.35 });
    plant(a, t, Math.max(4, off - t - 4), { at: [p[0], p[2]], yaw, wide: 1 });
    for (const h of HALVES) a.hand(h, t, off - 2, { right: side(h) * 0.24, up: 0.1, forward: -0.34 }, { ease: 'out' }).hand(h, off - 2, off + 5, { right: side(h) * 0.26, up: 0.74, forward: h === 'front' ? 0.36 : -0.4 }, { ease: 'out', elbow: [0.7, 0.3, -0.4] }).hand(h, H - 3, H + 2, { right: side(h) * 0.3, up: 0.56, forward: h === 'front' ? 0.4 : -0.38 });
    // The feet stand on the shoulders, one on each side of the head.
    const from = a.bones(off).hips;
    const seat = (f: number): Vec3 => { const q = b.bones(f); return add(q.top, [0, -0.02, 0]); };
    const onHim = add(seat(H), [0, crouch, 0]);
    const apex = Math.max(from[1], onHim[1]) + 0.42;
    const g = (8 * (apex - (from[1] + onHim[1]) / 2)) / (T * T);
    const ride = H + 11;
    const E = on(r, d, 0.02);
    hipsTo(a, off, off + 0.01, (f) => {
      if (f <= H) { const u = part(f, off, H); return [lerp(from[0], onHim[0], u), lerp(from[1], onHim[1], u) + (g / 2) * u * (1 - u) * T * T, lerp(from[2], onHim[2], u)]; }
      const u = part(f, H, ride); const w = u * u; const y1 = a.actor.groundAt(E[0], E[1]) + a.build.hip * 0.66;
      return [lerp(onHim[0], E[0], u), lerp(onHim[1], y1, w), lerp(onHim[2], E[1], u)];
    });
    const R = rightOfDir(d);
    HALVES.forEach((h) => {
      const z = (a.side(h) === 'R' ? 1 : -1);
      const foot = (f: number) => { const q = seat(f); return { p: add(add(q, mul(R, z * (b.build.chest * 0.75 + 0.03))), add(mul(d, 0.05), [0, 0.035, 0])), d: norm(add(d, [0, -0.15, 0])), g: 0 }; };
      a.foot(h, off, off + T * 0.4, a.legAt(h, 0.1, -0.46 * k, -0.2 * k, [0, -0.9, 0.3]), { ease: 'out', knee: [0.4, 0.3, 1] }).foot(h, off + T * 0.4, H, foot, { ease: 'inOut', knee: [0.6, 0.5, 1] });
      const q = on(E, d, h === 'front' ? 0.2 * k : -0.12 * k);
      a.foot(h, H + 6, ride, a.stand(q[0] + R[0] * z * 0.2 * k, q[1] + R[2] * z * 0.2 * k, yaw - z * 0.35, 0), { ease: 'in', knee: [0.7, 0.3, 1] });
    });
    if (c.missed) { guard(a, ride, ride + 12); plant(a, ride + 1, 10, { at: E, yaw }); return { end: ride + 11 }; }
    b.cut(H);
    b.face(OUCH, H, 1.8).face('asleep', H + 20, 0);
    const by = b.value('yaw', H);
    const bf = ways(by);
    // Straight down first, then flat on the front.
    b.set(H, H + 5, { h: b.build.hip * 0.5, lean: 0.5, hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, alive: 0, look: 0, neckF: 0.35, headPitch: 0.2 }, 'out').pulse('squash', H, -0.1, 2, 1, 6);
    b.key('flip', H + 3, H + 11, Math.PI / 2, 'in').key('h', H + 5, H + 11, lies(b), 'in').set(H + 6, H + 11, { lean: 0, neckF: 0, headPitch: 0 }).go(H + 2, H + 11, on(r, bf, 0.2));
    for (const h of HALVES) b.hand(h, H, H + 4, { right: side(h) * 0.42, up: 0.5, forward: 0.2 }, { ease: 'out' });
    lieFlat(b, H + 6, H + 12, false);
    b.down = true;
    // Three points on the ground. Then only the head comes up.
    a.set(ride - 3, ride + 2, { lean: 0.8, look: 0, headPitch: 0.35, hip: 0 }, 'out').pulse('h', ride, -0.05, 2, 1, 7);
    const m = on(E, d, 0.42 * k);
    a.hand('front', ride - 5, ride, palm(a, m[0] + R[0] * s * 0.3, m[1] + R[2] * s * 0.3), { ease: 'in', elbow: [0.6, 0.2, -0.5] }).hand('back', ride - 5, ride + 1, { right: 0.36, up: 0.52, forward: -0.36 }, { ease: 'out', elbow: [0.5, 0.4, -0.6] });
    a.set(ride + 13, ride + 21, { headPitch: -0.1 }, 'inOut');
    const back = on(E, d, -0.75);
    const up = ride + 24;
    guard(a, up, up + 13);
    a.go(up, up + 13, back);
    plant(a, up, 13, { at: back, yaw, first: 'back', height: 0.12 });
    return { at: add(a.footAt('front', H).p, [0, -0.02, 0]), end: up + 12, free: H + 16, hits: [{ frame: H + 11, at: add(b.rootAt(H + 11), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.55, kind: 'fall', by: a.name, on: b.name }] };
  },
});

// ---------------------------------------------------------------- smoke
interface Puff { t: number; at: Vec3 | null; gone?: boolean }
/** Smoke and hiding are planned like everything else, and given to the actor only when the fight is finished. */
function puffs(f: Fighter): Puff[] {
  const had = f.gear.puffs as { list: Puff[] } | undefined;
  if (had) return had.list;
  const own = { list: [] as Puff[] };
  f.gear.puffs = own;
  f.along.push({ cut: (t) => { const l = own.list.filter((p) => p.t < t); const last = l[l.length - 1]; // Whatever is planned anew while he is gone: from then on he is there again. Nobody may stay invisible because a plan was thrown away.
    if (last?.gone) l.push({ t: Math.max(t - 7, last.t + 0.01), at: null, gone: false }); own.list.length = 0; own.list.push(...l); }, mark: () => { const l = [...own.list]; return () => { own.list.length = 0; own.list.push(...l); }; }, done: () => { for (const p of own.list.sort((x, y) => x.t - y.t)) f.actor.puff(p.t, p.at, p.gone); } });
  return own.list;
}
/** The hand goes down and something bursts at his feet; when the smoke is full nobody is in it. Returns the frame from which he is gone. */
export function burst(f: Fighter, t: number): number {
  const at = f.rootAt(t);
  const go = t + 5;
  f.key('alive', t, t + 2, 0);
  f.hand('front', t, t + 3, { right: -0.32, up: 0.62, forward: 0.2 }, { ease: 'inOut', elbow: [1, 0, 0] }).hand('front', t + 2, go, { right: -0.22, up: 0.0, forward: 0.32 }, { ease: 'inOut', elbow: [1, 0, 0] });
  f.set(t + 2, go + 2, { h: f.build.hip * 0.7, lean: 0.55, look: 1 }, 'out');
  puffs(f).push({ t: go, at: [...at], gone: true });
  return go + 7;
}
/** Somewhere else and still in a second cloud, small: there he is. */
export function comesOut(f: Fighter, gone: number, t: number, at: Spot, yaw: number, o: { smoke?: boolean } = {}): number {
  openTo(f, gone, yaw);
  f.go(gone + 0.5, gone + 0.51, at, 'linear').key('yaw', gone + 0.5, gone + 0.51, yaw, 'linear');
  const sh = f.build.hip * 0.62;
  f.set(gone + 0.5, gone + 0.51, { h: sh, lean: 0.62, hip: -0.3, twist: 0, sway: 0, flip: 0, tilt: 0, spin: 0, look: 1, neckF: 0 }, 'linear');
  for (const h of HALVES) { const s = spot(f, h, at, yaw, 1); f.foot(h, gone + 0.5, gone + 0.51, f.stand(s.at[0], s.at[1], s.yaw, s.heel), { ease: 'linear' }); f.hand(h, gone + 0.5, gone + 0.51, { right: side(h) * 0.3, up: 0.24, forward: -0.3 }, { ease: 'linear' }); }
  // `puff` shows him seven frames after the burst.
  const p = f.actor.groundAt(at[0], at[1]);
  puffs(f).push({ t: t - 7, at: o.smoke === false ? null : [at[0], p, at[1]], gone: false });
  return t;
}
/** Behind him, on the other side than he looks. */
const behindHim = (b: Fighter, t: number, gap: number): { at: Spot; yaw: number } => { const r = b.rootAt(t); const f = ways(b.value('yaw', t)); return { at: on(r, f, -gap), yaw: b.value('yaw', t) }; };
/** He looks for somebody who is not there: left, right, left. */
export function looksRound(b: Fighter, t: number, n = 2): number {
  b.face('shock', t, 0.8).face('worried', t + 12, 0);
  b.key('look', t, t + 2, 0);
  b.set(t, t + 6, { hip: -0.1, twist: 0, lean: -0.02, h: b.build.hip - 0.03 });
  for (let i = 0; i < n * 2; i++) { const k = i % 2 ? 1 : -1; b.pulse('headYaw', t + 2 + i * 11, 0.95 * k, 5, 3, 5, 'inOut').pulse('twist', t + 2 + i * 11, 0.3 * k, 6, 2, 5, 'inOut'); }
  for (const h of HALVES) b.hand(h, t + 2, t + 10, { right: side(h) * 0.28, up: 0.26, forward: 0.24 });
  return t + 4 + n * 22;
}
defineAct('finds nobody', { styles: ['ninjutsu'], words: ['searches him', 'where is he', 'looks for him in vain'], perform: (f, _o, t, n) => { const e = looksRound(f, t, n ?? 2); f.key('look', e - 4, e + 2, 1); guard(f, e, e + 8); return e; } });
defineAct('smoke', { styles: ['ninjutsu'], words: ['smoke bomb', 'smoke and behind him', 'vanishes behind him', 'throws smoke'], perform: (f, o, t, n) => {
  const gone = burst(f, t);
  const b = behindHim(o, gone, n ?? 1.05);
  const there = comesOut(f, gone, gone + 23, b.at, near(f.value('yaw', gone), b.yaw), { smoke: false });
  changedSides(f, o);
  if (o.free <= gone + 4 && !o.unaware) { o.cut(gone + 1); looksRound(o, gone + 1, 1); o.free = gone + 26; o.unaware = true; }
  return { end: there + 10, hits: [{ frame: t + 5, at: f.bodyAt(t + 5, 0.1), dir: [0, 1, 0], power: 0.4, kind: 'blast', by: f.name }] };
} });
defineAct('vanishes', { styles: ['ninjutsu'], words: ['disappears', 'is gone', 'gone in smoke'], perform: (f, _o, t) => { const g = burst(f, t); return { end: g + 34, hits: [{ frame: t + 5, at: f.bodyAt(t + 5, 0.1), dir: [0, 1, 0], power: 0.4, kind: 'blast', by: f.name }] }; } });
/** The blow goes through smoke, and he stands behind. */
defineAnswer('smoke', { avoids: true, own: true, time: 9, needs: 0.5, against: (m) => !m.holds && m.kind !== 'shot', words: ['is smoke', 'only smoke'], perform: (b, a, hit) => {
  const t = Math.max(hit.frame - 12, b.start);
  b.cut(t);
  const gone = burst(b, t);
  const q = behindHim(a, hit.frame + 6, 1.05);
  const there = comesOut(b, gone, gone + 26, q.at, near(b.value('yaw', gone), q.yaw), { smoke: false });
  changedSides(a, b);
  // Falls half through the cloud, and looks for him.
  const e = looksRound(a, hit.frame + 8, 1);
  a.unaware = true;
  return { free: there + 4, open: there + 13, end: e, hits: [{ frame: t + 5, at: b.bodyAt(t + 5, 0.1), dir: [0, 1, 0], power: 0.4, kind: 'blast', by: b.name }] };
} });

// ---------------------------------------------------------------- not to be heard
defineAct('sneaks up', { styles: ['ninjutsu'], words: ['creeps up', 'sneaks behind him', 'creeps closer'], enters: true, perform: (f, o, t, n) => {
  f.cut(t);
  const D = Math.max(0, flatDist(f.rootAt(t), o.rootAt(t)) - (n ?? 1.0));
  const d = dirTo(f, o, t);
  const p = f.rootAt(t);
  const yaw = near(f.value('yaw', t), yawOf(d));
  openTo(f, t, yaw);
  f.key('alive', t, t + 3, 0).key('yaw', t, t + 8, yaw);
  const low = f.build.hip * 0.66;
  f.set(t, t + 10, { h: low, lean: 0.72, hip: 0, twist: 0, sway: 0, look: 1 });
  for (const h of HALVES) f.hand(h, t, t + 10, (q) => { const c = f.bones(q); return add(c.hips, add(mul(c.trunk.r, side(h) * f.mAt(q) * 0.27), add(mul(c.trunk.u, 0.3 + 0.03 * Math.sin(q * 0.3 + side(h))), mul(c.trunk.f, 0.2)))); }, { elbow: [1, 0.3, -0.5] });
  const count = Math.max(2, Math.round(D / 0.34));
  const F = 9;
  let s = t + 4;
  let stop = 0;
  for (let i = 0; i < count; i++) {
    // Half way the other one turns his head. A shadow does not breathe.
    if (i === Math.ceil(count / 2) && o.unaware && count > 3) { stop = s; o.pulse('headYaw', s + 1, 1.15, 7, 10, 8, 'inOut').pulse('twist', s + 1, 0.3, 8, 8, 9, 'inOut'); f.pulse('h', s, -0.09, 3, 22, 6, 'inOut'); s += 30; }
    const h = i % 2 ? 'back' as const : 'front' as const;
    const [u0, u1] = [i / count, (i + 1) / count];
    f.go(s, s + F, on(p, d, D * u1), 'inOut');
    const q = on(p, d, D * u1 + (h === 'front' ? 0.16 : 0.1));
    const x = (f.side(h) === 'R' ? 1 : -1) * 0.09;
    void u0;
    f.step(h, s, s + F * 0.85, [q[0] - Math.cos(yaw) * x, q[1] + Math.sin(yaw) * x], yaw, { height: 0.11, ease: 'inOut' });
    f.pulse('h', s, 0.03, F * 0.5, 0, F * 0.5, 'inOut');
    s += F;
  }
  if (o.unaware) o.free = Math.max(o.free, stop + 20);
  return Math.round(s + 1);
} });
defineAct('stands in the shadow', { styles: ['ninjutsu'], words: ['waits in the dark', 'does not move', 'crouches in the dark', 'shadow'], perform: (f, _o, t, n) => {
  const e = t + (n ? n * 30 : 40);
  f.key('alive', t, t + 4, 0).set(t, t + 9, { h: f.build.hip * 0.52, lean: 0.75, hip: -0.35, twist: 0, look: 1 }, 'inOut');
  plant(f, t, 9, { wide: 1.35 });
  f.hand('front', t, t + 9, (q) => { const c = f.bones(q); const x = add(c.hips, add(mul(c.body.f, 0.34), mul(c.body.r, -0.12 * f.mAt(q)))); return palm(f, x[0], x[2]); }, { elbow: [0.6, 0.2, -0.4] }).hand('back', t, t + 10, { right: 0.3, up: 0.42, forward: -0.34 }, { elbow: [0.5, 0.4, -0.6] });
  guard(f, e - 8, e + 3);
  return Math.round(e);
} });
/** From a roof, or from above the picture, down behind him: deep in the knees, one hand on the ground, not a sound. As the first beat he is not seen before. */
defineAct('drops in', { styles: ['ninjutsu'], words: ['drops behind him', 'comes from above', 'drops from the ceiling', 'lands without a sound'], enters: 'air', perform: (f, o, t, n) => {
  const high = f.actor.groundAt(f.rootAt(t)[0], f.rootAt(t)[2]) - o.actor.groundAt(o.rootAt(t)[0], o.rootAt(t)[2]) > 0.8;
  const p = f.rootAt(t);
  const d = dirTo(f, o, t);
  const to = high || n ? on(o.rootAt(t), d, -(n ?? 1.0)) : [p[0], p[2]] as Spot;
  const yaw = near(f.value('yaw', t), yawOf(d));
  openTo(f, t - 1, yaw);
  const T = 15;
  const land = t + T;
  const g = f.actor.groundAt(to[0], to[1]);
  const y0 = high ? f.bones(t).hips[1] : g + 3.6;
  const y1 = g + f.build.hip * 0.42;
  const e = high ? 'inOut' as const : 'linear' as const;
  const t0 = high ? t : t - 0.5;
  f.key('alive', t0, t0 + 0.01, 0, 'linear').key('yaw', t0, t0 + (high ? 4 : 0.01), yaw, e).set(t0, t0 + (high ? 5 : 0.01), { lean: 0.15, hip: 0, twist: 0, flip: 0, look: 1 }, e);
  hipsTo(f, t0, t0 + 0.01, (q) => { const u = part(q, t, land); return [lerp(high ? p[0] : to[0], to[0], u), y0 + (high ? 0.5 * u * (1 - u) : 0) + (y1 - y0) * u * (0.45 + 0.55 * u), lerp(high ? p[2] : to[1], to[1], u)]; });
  for (const h of HALVES) {
    const z = (f.side(h) === 'R' ? 1 : -1) * 0.17;
    const q = on(to, ways(yaw), h === 'front' ? 0.14 : -0.12);
    f.foot(h, t0, t0 + (high ? 5 : 0.01), f.legAt(h, 0.12, -0.44, h === 'front' ? 0.14 : -0.1, [0, -1, 0.35]), { ease: e, knee: [0.4, 0.3, 1] }).foot(h, land - 5, land, f.stand(q[0] - Math.cos(yaw) * z, q[1] + Math.sin(yaw) * z, yaw + z * -1.6, 0), { ease: 'in', knee: [0.7, 0.3, 1] });
    f.hand(h, t0, t0 + (high ? 5 : 0.01), { right: side(h) * 0.44, up: 0.74, forward: -0.1 }, { ease: e, elbow: [0.4, 0.2, -0.8] });
  }
  f.set(land - 3, land + 3, { lean: 0.95 }, 'out').pulse('h', land, -0.05, 3, 2, 10, 'inOut');
  const m = on(to, ways(yaw), 0.4 * sizeOf(f));
  f.hand('front', land - 4, land + 1, palm(f, m[0], m[1]), { ease: 'inOut', elbow: [0.6, 0.2, -0.4] }).hand('back', land - 4, land + 4, { right: 0.4, up: 0.4, forward: -0.3 }, { ease: 'out', elbow: [0.5, 0.3, -0.6] });
  f.pulse('headYaw', land + 7, 0.5, 5, 4, 5, 'inOut');
  const up = land + 22;
  guard(f, up, up + 13);
  plant(f, up + 1, 12, { at: to, yaw });
  return { end: up + 12, hits: [{ frame: land, at: palm(f, to[0], to[1], 0.02), dir: [0, -1, 0], power: 0.1, kind: 'step', by: f.name }] };
} });

// ---------------------------------------------------------------- out of the roll, and from far away
defineMove('rolls in and rises', {
  styles: ['ninjutsu', 'parkour'], words: ['rolls and strikes', 'roll and uppercut', 'rolls under and hits', 'rising blow'], kind: 'punch', distance: 0.66, start: [1.75, 8], runUp: (m) => (m > 2.2 ? runTime(m - 1.95) : 0), frames: { wind: 22, recover: 14 }, zone: 'chin', direction: [0, 0.8, 0.5], power: 0.8, part: 'end', needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['snap', 'stagger', 'down', 'fly'], avoid: ['lean', 'back', 'sidestep', 'hop'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return lowerSpot(b, h, d, headSpot(b, h, d, 0, 0.95), a.build.hip + a.build.shoulder + a.build.arm * 1.3, (up) => bodySpot(b, h, d, up)); },
  perform: (a, b, t, c) => {
    const H = c.hit;
    const r = b.rootAt(H);
    const undo = a.mark();
    let gap = c.gap * (0.5 + 0.5 * sizeOf(a));
    for (let i = 0; ; i++) {
      const E = on(r, c.dir, -gap);
      const p = a.rootAt(t);
      const D = flatDist(p, [E[0], 0, E[1]]);
      const go = H - 22;
      const R = Math.min(D, 1.3);
      let flying = rushes(a, t);
      if (go > t + 3) { run(a, t, on(p, c.dir, D - R), { flying, frames: go - t, arms: armsFor(a) }); flying = true; }
      const q = roll(a, Math.max(t, go), c.dir, { dist: R / (0.4 + 0.6 * sizeOf(a)), frames: 13, flying });
      const up = q.up;
      a.go(up, H, E);
      const yaw = near(a.value('yaw', up), yawOf(c.dir));
      // Everything goes up at once: the back leg, the hip, the open hand under the chin.
      a.set(up - 1, H - 1, { h: a.build.hip - 0.01, lean: 0.05, hip: 0.25, twist: 0.4, shiftF: 0.1, look: 0.4 }, 'in');
      a.hand('back', up - 5, H - 3, { right: 0.18, up: 0.04, forward: 0.16 }, { elbow: [0.3, -0.9, -0.3] }).hand('back', H - 3, H, c.at, { ease: 'in', elbow: [0.3, -1, 0] }).hand('back', H, H + 3, add(c.at, [c.dir[0] * 0.03, c.missed ? 0.3 : 0.2, c.dir[2] * 0.03]), { ease: 'out', elbow: [0.3, -1, 0] });
      a.hand('front', up - 4, H, { right: -0.26, up: 0.06, forward: -0.16 }, { elbow: [0.6, 0, -1] });
      a.pivot('back', H - 3, H, yaw - 0.2 * a.m, 0.9);
      const miss = Math.hypot(...sub(c.at, a.shoulder(H, 'back'))) - a.build.arm * 2.06;
      if (Math.abs(miss) < 0.015 || i > 7) break;
      gap = clamp(gap - miss * 0.9, 0.42, 1.1);
      undo();
    }
    guard(a, H + 4, H + 15);
    plant(a, H + 5, 9);
    return { at: c.at, end: comesDown(a, H + 5, H + 13, c.rank), hits: [{ frame: H - 17, at: palm(a, a.rootAt(H - 17)[0], a.rootAt(H - 17)[2], 0.02), dir: c.dir, power: 0.15, kind: 'step', by: a.name }] };
  },
});
const STARS = 1.7;
defineMove('throwing star', {
  styles: ['ninjutsu'], words: ['throws a star', 'throws stars', 'stars', 'shuriken'], kind: 'shot', distance: 2.6, start: [1.7, 12], runUp: (m) => Math.max(3, Math.round(m / 0.62)), frames: { wind: 13, recover: 12 }, zone: 'body', direction: [0, 0, 1], power: 0.45, part: 'open', needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['flinch', 'snap', 'stagger'], avoid: ['duck', 'sidestep', 'back', 'parry', 'block', 'roll', 'hop'] },
  misses: (_a, b, h, ans) => !!ans.avoids && !(ans.kind && inHand(b, h)) && ans.name !== 'block',
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.78, 0.03),
  perform: (a, b, t, c) => {
    // With a sword in one hand the other one throws.
    const busy = inHand(a, t);
    const hand = busy ? (busy.hand === 'R' ? 'L' as const : 'R' as const) : a.side('back');
    const h = a.side('front') === hand ? 'front' as const : 'back' as const;
    const m = side(h);
    const from0 = add(a.rootAt(t), [0, 1, 0]);
    const T = clamp(Math.round(Math.hypot(...sub(c.at, from0)) / 0.62), 3, 24);
    const loose = c.hit - T;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    a.key('alive', t, t + 2, 0).key('yaw', t, loose - 4, yaw);
    if (busy) busy.both(t, t + 2, 0);
    a.set(t, loose - 4, { hip: 0.5 * m * -1 - 0.4, twist: 0.35 * m * -1, lean: 0.05, h: a.build.hip - 0.14 }, 'out').set(loose - 4, loose, { hip: 0.35 * m, twist: 0.45 * m, lean: 0.3, h: a.build.hip - 0.17 }, 'in');
    // From the hip across the chest, and out flat with the wrist.
    a.hand(h, t, t + (loose - t) * 0.4, { right: m * 0.2, up: 0.06, forward: -0.04 }, { elbow: [1, -0.2, -0.4] }).hand(h, t + (loose - t) * 0.4, loose - 4, { right: -m * 0.16, up: 0.52, forward: 0.2 }, { ease: 'out', elbow: [1, 0, 0.3] }).hand(h, loose - 4, loose, { right: m * 0.16, up: 0.48, forward: 0.47 }, { ease: 'in', elbow: [0.8, -0.2, 0.2] }).hand(h, loose, loose + 5, { right: m * 0.42, up: 0.4, forward: 0.28 }, { ease: 'out', elbow: [0.8, -0.2, 0] });
    if (!busy) a.hand(h === 'front' ? 'back' : 'front', t, loose, { right: -m * 0.3, up: 0.24, forward: -0.16 }, { elbow: [0.8, 0, -0.6] });
    const s = spot(a, 'front', add(a.rootAt(t), mul(c.dir, 0.16)), yaw);
    a.go(loose - 6, loose, on(a.rootAt(t), c.dir, 0.16)).step('front', loose - 7, loose - 1, s.at, s.yaw, { height: 0.06 });
    a.pivot('back', loose - 5, loose, yaw - 0.4 * a.m, 0.7);
    const n = c.power >= 0.9 ? 3 : 1;
    const arms = (a.gear.arms ??= { all: [], kind: 'dagger' }) as { all: Tool[] };
    const hits: Hit[] = [];
    for (let i = 0; i < n; i++) {
      const star = new Tool(a, weaponOf('throwing star'), { hand, drawn: true, size: STARS } as never);
      a.after.pop();
      a.along.pop();
      const leaves = loose + (i ? i * 1 : 0);
      const start = a.handAt(loose, hand);
      const fan = (i === 1 ? 0.13 : i === 2 ? -0.13 : 0);
      const way0 = norm(sub(c.at, start));
      const way = norm(add(way0, add(mul(rightOfDir(c.dir), fan), [0, fan * 0.4, 0])));
      const level = norm([-way[2], 0, way[0]]);
      const up: Vec3 = [0, 1, 0];
      const flat = norm(add(mul(level, 0.72), mul(up, 0.69)));
      const speed = Math.hypot(...sub(c.at, start)) / T;
      star.hide(-1e6);
      const inHandAt = (f: number) => ({ at: a.handAt(f, hand), y: way, x: flat });
      if (!i) star.follow(t + (loose - t) * 0.4, inHandAt, true);
      // One that hits falls down before him; one that misses goes on into a wall or the ground.
      const lands = i === 0 && !c.missed;
      const P = (f: number): Vec3 => add(start, mul(way, speed * (f - loose)));
      let stop = c.hit;
      if (!lands) { const w = (a.place.walls ?? []).map((q) => { const nn = norm([q.facing[0], 0, q.facing[2]]); const v = -(way[0] * nn[0] + way[2] * nn[2]); return v > 0.05 ? ((start[0] - q.at[0]) * nn[0] + (start[2] - q.at[2]) * nn[2]) / v : 1e9; }).filter((x) => x > 0).sort((x, y) => x - y)[0] ?? 1e9; stop = loose + Math.min(w, 5.5) / speed; }
      const fall = (f: number) => (lands || stop - loose < 5.4 / speed ? 0 : 0.5 * 0.006 * Math.max(0, f - c.hit) ** 2);
      const ground = (q: Vec3) => a.actor.groundAt(q[0], q[2]) + 0.05;
      if (!lands) for (let f = c.hit; f < stop; f += 0.5) { const q = P(f); if (q[1] - fall(f) < ground(q)) { stop = f; break; } }
      const spin = (f: number) => { const q = (stop - f) * 1.9; return { y: norm(add(mul(way, Math.cos(q)), mul(flat, Math.sin(q)))), x: norm(sub(mul(flat, Math.cos(q)), mul(way, Math.sin(q)))) }; };
      // It rings and drops: a small bow through the air down to his feet.
      const g0 = b.rootAt(c.hit);
      const g: Spot = [g0[0] - c.dir[0] * 0.42 + a.view[0] * 0.3, g0[2] - c.dir[2] * 0.42 + a.view[2] * 0.3];
      const lie = { at: [g[0], b.actor.groundAt(g[0], g[1]) + 0.012, g[1]] as Vec3, y: norm([c.dir[0], 0.05, c.dir[2]]) as Vec3, x: norm([-c.dir[2], 0, c.dir[0]]) as Vec3 };
      const drop = (f: number) => { const u = part(f, c.hit, c.hit + 14); const x = P(c.hit); const q = (1 - u) * 22; return u >= 1 ? lie : { at: [lerp(x[0], lie.at[0], u), lerp(x[1], lie.at[1], u * u) + 0.3 * u * (1 - u), lerp(x[2], lie.at[2], u)] as Vec3, y: norm(add(mul(lie.y, Math.cos(q)), mul(up, Math.sin(q)))), x: norm(sub(mul(up, Math.cos(q)), mul(lie.y, Math.sin(q)))) }; };
      star.follow(leaves, (f) => { if (lands && f > c.hit) return drop(f); const q = Math.min(f, stop); const x = P(q); return { at: [x[0], Math.max(x[1] - fall(q), ground(x) - 0.03), x[2]], ...spin(q) }; });
      a.gear.missile = { tool: star, hit: c.hit, at: c.at, dir: way, land: Math.round(stop) };
      if (!lands) hits.push({ frame: Math.round(stop), at: add(P(stop), [0, -fall(stop), 0]), dir: way, power: 0.2, kind: 'block', by: a.name });
      arms.all.push(star);
    }
    guard(a, loose + 5, loose + 15);
    plant(a, loose + 6, 9);
    return { at: c.at, end: Math.max(loose + 13, c.hit + 2), hits: [{ frame: loose, at: a.handAt(loose, hand), dir: c.dir, power: 0.15, kind: 'shot', by: a.name }, ...hits] };
  },
});
/** Flat on the ground and through between his legs, while he jumps; up again behind him, and he looks for him between his own knees. */
export function underHim(a: Fighter, b: Fighter, t: number, H: number, d: Vec3, o: { jumps: boolean }): { end: number; hits: Hit[] } {
  const k = sizeOf(a);
  const pre = 10;
  const ts = H - pre > t + 3 ? H - pre : t;
  const T = 15;
  const u = (H - ts) / (5 + T + 6);
  const share = slid(u);
  const r = b.rootAt(H);
  const p = a.rootAt(t);
  const far = flatDist(p, r);
  // Without a run the slide itself is as long as it has to be.
  const D = ts === t ? clamp(far / share, 2 * k, 4.4) : 2.75 * k;
  const first = D * share;
  if (ts > t + 3) run(a, t, on(p, d, far - first), { flying: rushes(a, t), frames: ts - t, arms: armsFor(a) });
  const s = slide(a, ts, d, { dist: D, frames: T, flat: true });
  a.key('solid', ts, H - 5, 0).key('solid', s.up - 2, s.up + 4, 1);
  changedSides(a, b);
  if (o.jumps) {
    // Up with the knees apart, down again, and then the question.
    const q = H - 7;
    b.cut(q);
    const up = q + 4;
    const F = 15;
    b.key('alive', q, q + 2, 0).set(q, up, { h: b.build.hip - 0.16, lean: 0.25 }, 'out');
    b.key('h', up, up + 0.01, (f) => { const x = clamp(f - up, 0, F); return lerp(b.build.hip - 0.16, b.build.hip - 0.1, x / F) + 0.0097 * x * (F - x); }, 'linear');
    const stand = HALVES.map((h) => b.footAt(h, q));
    HALVES.forEach((h, i) => { b.foot(h, up, up + 5, b.legAt(h, 0.26, -0.3, h === 'front' ? 0.26 : -0.16, [0.3, -0.5, 0.7]), { ease: 'out', knee: [0.8, 0.6, 0.6] }).foot(h, up + 9, up + F, stand[i], { ease: 'in' }).hand(h, up - 1, up + 5, { right: side(h) * 0.46, up: 0.6, forward: 0.12 }, { ease: 'out' }); });
    b.face('shock', q, 0.9);
    const down = up + F;
    b.set(down, down + 3, { h: b.build.hip - 0.16, lean: 0.3 }, 'out');
    b.set(down + 4, down + 11, { h: b.build.hip - 0.05, lean: 1.55, neckF: 1.0, hip: 0, twist: 0, look: 0 }, 'inOut');
    for (const h of HALVES) b.hand(h, down + 3, down + 11, (f) => { const f2 = b.footAt(h, f).p; const c = b.bones(f).hips; return add(lerp3v(f2, c, 0.52), mul(ways(b.value('yaw', f)), 0.05)); }, { elbow: [1, 0, 0] });
    b.face('worried', down + 9, 0.4);
    guard(b, down + 20, down + 30);
    b.free = down + 26;
  }
  return { end: s.up, hits: [{ frame: s.down, at: palm(a, a.rootAt(s.down)[0], a.rootAt(s.down)[2], 0.02), dir: d, power: 0.3, kind: 'step', by: a.name }, { frame: s.down + 7, at: palm(a, a.rootAt(s.down + 7)[0], a.rootAt(s.down + 7)[2], 0.02), dir: d, power: 0.25, kind: 'step', by: a.name }] };
}
const lerp3v = (a: Vec3, b: Vec3, w: number): Vec3 => [lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)];
defineAct('slides under', { styles: ['ninjutsu', 'parkour'], words: ['slides under him', 'slides between his legs', 'slides through his legs', 'through his legs'], flows: true, enters: true, perform: (f, o, t) => {
  const d = dirTo(f, o, t);
  const far = flatDist(f.rootAt(t), o.rootAt(t));
  const flying = rushes(f, t);
  f.cut(t);
  if (flying) f.rushing = { at: t, stops: t };
  const H = Math.round(t + 10 + (far > 1.75 ? Math.max(5, runTime(far - 1.35, { flying })) : 0));
  const r = underHim(f, o, t, H, d, { jumps: true });
  return { end: rushOn(f, r.end, d), hits: r.hits };
} });
defineAnswer('slides under', { avoids: true, own: true, time: 10, needs: 0.33, words: ['slides through', 'slides away under him'], against: (m) => !!m.start && m.kind !== 'shot' && m.kind !== 'slam' && m.zone !== 'legs', perform: (b, a, hit) => {
  const t = Math.max(hit.frame - 11, b.start);
  b.cut(t);
  const d = dirTo(b, a, hit.frame);
  b.face('smug', t + 20, 0);
  const r = underHim(b, a, t, hit.frame, d, { jumps: false });
  return { free: Math.round(skid(b, r.end, d, { yaw: yawOf(mul(d, -1)) })), hits: r.hits };
} });

defineArt('ninjutsu', {
  words: ['ninja', 'ninjitsu', 'shinobi', 'shadow fighter'],
  about: 'Not seen, one blow, gone: out of the run, from behind, from above, out of smoke',
  stance: 'ninjutsu', stances: ['shadow'],
  moves: { 'passing blow': 2, 'silent takedown': 1.2, 'rolls in and rises': 1.5, 'throwing star': 1.5, 'slide kick': 1, 'wall run kick': 0.6, 'drops on him': 0.7, 'running cut': 2, sweep: 1.6, elbow: 1.2, 'side kick': 1, jab: 0.6, 'spin kick': 0.6 },
  answers: { smoke: 2.5, 'flips away': 2, sidestep: 2, duck: 1.5, 'slides under': 1.5, roll: 1.5, back: 1, lean: 1, block: 0.3, catch: 0.2 },
  combos: [['throwing star', 'passing blow'], ['elbow', 'sweep'], ['jab', 'side kick'], ['throwing star', 'running cut'], ['jab', 'elbow', 'sweep']],
  finishes: ['passing blow', 'silent takedown', 'rolls in and rises', 'spin kick'],
  distance: 2.1, rest: [22, 46], circles: 0.4,
  // Before a blow he is stone.
  acts: { opens: ['stands in the shadow', 'waits'], between: ['waits', 'smoke', 'circles', 'backs off'], teases: ['stands in the shadow'], wins: ['stands in the shadow'] },
  weapons: ['sword', 'dagger'],
  weak: { body: 1.3, near: 1.25, throw: 1.2, far: 0.7 },
});
