/**
 * Cuts, thrusts and how they are met. A cut is data: which way the blade points when it arrives, which way it travels, and how
 * far it was swung. The power comes from the ground: the back foot pushes, hip, chest, hand, and the tip last and fastest.
 * The two blades cross exactly at one point on the frame of the hit, and stay on their own sides before and after.
 */
import { add, clamp, dot, len, mul, norm, sub, type Vec3 } from '../../math.ts';
import { defineAnswer, defineMove, answerOf, type Hit, type MoveCall, type MoveDef, type Performed } from '../moves.ts';
import type { Fighter, Part } from '../rig.ts';
// The answers of empty hands have to be entered before this file takes them over.
import '../answers.ts';
import { between, cross, turnAbout } from '../space.ts';
import { guard } from '../stances.ts';
import { shuffle } from '../steps.ts';
import { bodySpot, dirTo, headSpot, lunge, rightOfDir } from '../strikes.ts';
import { inHand, shieldOf } from './arm.ts';
import { lines, square } from './space.ts';
import { missileOf, stopMissile } from './missile.ts';
import type { Tool } from './tool.ts';
import type { WeaponKind } from './weapons.ts';

const UP: Vec3 = [0, 1, 0];
type Body = Partial<Record<Part, number>>;
export interface CutDef {
  /** At the contact: where the blade points and where it travels, as [right, up, forward] for the right hand. */
  y: Vec3; v: Vec3;
  /** Angle of the swing before the contact, and after it when nothing was in the way. Radians. */
  swing?: number; through?: number;
  /** The hand before it goes: right, up, forward of the hips. */
  load: Vec3;
  elbow?: Vec3;
  wind: Body; land: Body;
  /** Frames of the cut itself. */
  strike?: number;
  /** Height and side of the contact on the other one: [right, up from the hips, toward the one who cuts]. */
  spot: Vec3;
  /** Lifts the hand on its way. */
  arc?: number;
  /** Which part of its length arrives, 0 to 1, when the usual one does not fit. */
  at?: number;
  /** Goes straight along the blade. */
  thrust?: boolean;
  /** Whole turns of the body before it arrives. */
  spin?: number;
}
/** The three directions of an attack: to the right of the weapon hand, up, forward. */
export const frameOf = (dir: Vec3, k: number) => { const R = mul(rightOfDir(dir), k); return (v: Vec3): Vec3 => add(mul(R, v[0]), add([0, v[1], 0], mul(dir, v[2]))); };

/** Where two weapons meet, or where the body would be hit by something blunt. */
export function meetingPoint(a: Fighter, b: Fighter, hit: number, s: Vec3, touches: boolean): Vec3 {
  const d = dirTo(a, b, hit);
  const k = inHand(a, hit)?.k ?? a.m;
  if (touches) {
    const c = b.bones(hit);
    const up = s[1] / b.build.torso;
    if (s[1] > 0.52) return headSpot(b, hit, d, clamp(s[0] * k * 3, -1.1, 1.1), clamp((0.75 - s[1]) * 2.2, -0.7, 0.5), 0.012);
    void c;
    return bodySpot(b, hit, d, clamp(up, 0.1, 0.9), 0.012, clamp(s[0] * k * 3, -1, 1));
  }
  const c = b.bones(hit);
  const f = frameOf(d, k)([s[0], 0, 0]);
  return add([c.root[0], c.hips[1] + s[1] * (b.build.torso / 0.5), c.root[2]], add(f, mul(d, -s[2])));
}

const swing = (m: CutDef) => (a: Fighter, b: Fighter, t: number, c: MoveCall): Performed => {
  const tool = inHand(a, t) ?? inHand(a, c.hit);
  if (!tool) throw new Error(`${a.name} has no weapon in the hand at frame ${Math.round(t)}. Give one with weapons: [...], or let them pick one up.`);
  const S = m.strike ?? 4;
  const go = c.hit - S;
  const V = frameOf(c.dir, tool.k);
  const h = a.build.hip;
  const body = (v: Body): Body => ({ ...v, ...(v.h === undefined ? {} : { h: h + v.h }) });
  const y = norm(V(m.y));
  const v = m.thrust ? y : norm(square(V(m.v), y));
  const N = m.thrust ? norm(cross(y, UP)) : cross(y, v);
  const P = c.at;
  const long = tool.weapon.as === 'staff' || tool.weapon.as === 'spear';
  const g2 = tool.weapon.grip2 !== undefined && !a.gear.oneHand ? tool.weapon.grip2 : undefined;
  if (g2 !== undefined) tool.both(t, t + 3, 1);
  // Blades meet in their stronger half, a miss is measured at the tip.
  const lands = !!tool.weapon.blunt && !c.missed && !answerOf(c.answer).avoids;
  const s = tool.long * (m.at ?? (m.thrust ? (c.missed ? 0.92 : lands ? 1 : long ? 0.86 : 0.7) : c.missed ? 0.86 : lands ? 0.86 : long ? 0.8 : 0.62));
  const H = sub(P, mul(y, s));
  const size = a.build.arm / 0.265;
  const back = a.mark();
  let gap = c.gap;
  for (let i = 0; i < 9; i++) {
    lunge(a, b, t, { ...c, gap }, { close: c.missed ? 10 : 8 });
    a.key('alive', t, t + 3, 0);
    a.set(t, go - 1.5, body(m.wind), 'out');
    const { hip, h: high, shiftF, ...upper } = body(m.land);
    for (const [ch, x] of [['hip', hip], ['h', high], ['shiftF', shiftF]] as const) if (x !== undefined) a.key(ch, go - 1.5, c.hit - 0.8, x);
    a.set(go - 0.6, c.hit, upper, 'in');
    const reach = (from: Vec3, to: Vec3) => len(sub(to, from));
    const far = reach(a.shoulder(c.hit, tool.hand), H) - 0.465 * size;
    const far2 = g2 === undefined ? -9 : reach(a.shoulder(c.hit, tool.hand === 'L' ? 'R' : 'L'), add(H, mul(y, long ? 0.14 : g2))) - 0.5 * size;
    const miss = Math.max(far, far2);
    if (Math.abs(miss) < 0.012 || i === 8) break;
    gap = clamp(gap - miss * 0.95, 0.75, 3);
    back();
  }
  const elbow = m.elbow ?? [0.7, -0.6, -0.4];
  if (m.spin) {
    const yaw = a.value('yaw', c.hit);
    a.key('yaw', t, t + 3, yaw - 0.2 * a.m).key('yaw', t + 3, c.hit, yaw + m.spin * tool.k * Math.PI * 2, 'fall').key('yaw', c.hit + 1, c.hit + 1.01, yaw, 'linear');
    a.key('look', t + 3, t + 5, 0).key('look', go, c.hit + 1, 1);
  }
  // The hand is loaded first, the blade falls back behind it.
  const loaded = t + (go - t) * 0.72;
  const [lr, lu, lf] = m.load;
  a.hand(tool.hand, t, loaded, { right: lr * tool.k * a.m, up: lu, forward: lf }, { ease: 'out', elbow });
  a.hand(tool.hand, go, c.hit, H, { ease: (u) => u ** 1.7, elbow, arc: m.arc ?? 0 });
  const T = m.swing ?? 2.5;
  const O = m.through ?? 1.9;
  const hold = c.missed ? 0 : 1;
  const angle = (f: number) => (f <= c.hit ? -T * (1 - clamp((f - go) / S, 0, 1) ** 2) : c.missed ? O * (1 - (1 - clamp((f - c.hit) / 6, 0, 1)) ** 2) : -0.34 * (0.5 + 0.5 * c.power) * (1 - (1 - clamp((f - c.hit - hold) / 4, 0, 1)) ** 2));
  if (m.thrust) {
    const ready = norm(add(y, V([0.05, 0.12, 0])));
    tool.turn(t, loaded, () => ({ y: ready, x: V([0, -1, 0]) }), 'out');
    tool.turn(go - 1, c.hit, () => ({ y, x: V([0, -1, 0]) }));
  } else {
    const way = (f: number) => ({ y: turnAbout(y, N, angle(f)), x: turnAbout(v, N, angle(f)) });
    tool.turn(t, loaded, () => way(go), 'out');
    tool.turn(go, go + 0.01, way, 'linear');
  }
  a.pivot('back', go - 1.5, c.hit, a.value('yaw', c.hit) - 0.3 * a.m, 0.75);
  // The free arm goes against the cut.
  if (g2 === undefined && !shieldOf(a, t)) { const f = tool.hand === 'L' ? 'R' : 'L'; const w = -tool.k * a.m; a.hand(f, t, loaded, { right: 0.18 * w, up: 0.34, forward: 0.3 }).hand(f, go - 1, c.hit + 1, { right: 0.36 * w, up: 0.3, forward: -0.06 }, { ease: 'inOut' }); }
  // Where the blade really is then, for the one who has to meet it.
  const real = tool.at(c.hit);
  const X = c.missed ? P : add(real.at, mul(real.y, s));
  tool.cutting = { hit: c.hit, at: X, y: real.y, v: norm(square(v, real.y)) };
  if (m.thrust) tool.cutting.v = real.y;
  if (c.missed) {
    // Nothing there: the swing carries on, and the body has to catch it.
    const past = add(H, m.thrust ? mul(y, 0.06) : add(mul(v, 0.3), mul(c.dir, -0.05)));
    a.hand(tool.hand, c.hit, c.hit + 6, past, { ease: 'out', elbow });
    a.pulse('lean', c.hit - 1, 0.12, 4, 2, 8).pulse('twist', c.hit, 0.35, 4, 2, 8);
    guard(a, c.hit + 7, c.hit + 18);
    return { at: P, end: c.hit + 14 };
  }
  a.hand(tool.hand, c.hit, c.hit + 1 + hold, H).hand(tool.hand, c.hit + 1 + hold, c.hit + 6, add(H, add(mul(v, -0.05), mul(c.dir, -0.07))), { ease: 'out', elbow });
  if (m.thrust) tool.turn(c.hit + 1, c.hit + 6, () => ({ y: norm(add(y, V([-0.5, 0.35, 0]))), x: V([0, -1, 0]) }), 'out');
  a.pulse('lean', c.hit, -0.06, 2, 2, 6);
  guard(a, c.hit + 6, c.hit + 15);
  return { at: X, end: c.hit + 11 };
};

// ---------------------------------------------------------------- meeting a weapon with a weapon
const pole0 = (t: Tool) => t.weapon.as === 'staff' || t.weapon.as === 'spear';
/** Put the own blade in the way of the other one, so that they cross exactly at `hit.at`. Returns false when there is nothing to do it with. */
export function meet(b: Fighter, a: Fighter, hit: Hit, o: { from?: number; give?: number; ahead?: number } = {}): boolean {
  const h = hit.frame;
  for (let i = 0; ; i++) {
    const back = b.mark();
    const his = inHand(a, h);
    const latches = his ? [...his.latches] : [];
    if (!cross1(b, a, hit, o)) { back(); return false; }
    // Moving into the way changes where both bodies are, and a blade goes round bodies: look again where it really is.
    const [p, q] = [his!.at(h), inHand(b, h)!.at(h)];
    const l = lines(p.at, p.y, q.at, q.y);
    const X = add(p.at, mul(p.y, l.s));
    const off = Math.max(len(sub(X, hit.at)), Math.abs(len(sub(X, add(q.at, mul(q.y, l.t)))) - inHand(b, h)!.thick - his!.thick));
    if (off < 0.02 || i >= 4) return true;
    const cut = his!.cutting!;
    const s = clamp(dot(sub(cut.at, p.at), p.y), 0.3 * his!.long, 0.92 * his!.long);
    back();
    his!.latches = latches;
    his!.cutting = { ...cut, at: add(p.at, mul(p.y, s)), y: p.y, v: norm(square(cut.v, p.y)) };
  }
}
function cross1(b: Fighter, a: Fighter, hit: Hit, o: { from?: number; give?: number }): boolean {
  const h = hit.frame;
  const t = Math.max(h - (o.from ?? 7), b.start);
  const mine = inHand(b, h);
  const his = inHand(a, h);
  const cut = his?.cutting;
  if (!mine || !his || !cut) return false;
  const back = norm(mul(dirTo(a, b, h), -1));
  const W = frameOf(back, mine.k);
  const R = W([1, 0, 0]);
  // From which side of my weapon it comes.
  const q = dot(cut.v, R) > 0 ? -1 : 1;
  const c = b.bones(h);
  const low = cut.at[1] < c.hips[1] + 0.02;
  const ways: Vec3[] = low ? [[-0.12 * q, -0.75, 0.62], [0.35, -0.72, 0.6]] : cut.v[1] < -0.8 ? [[-0.92, 0.22, 0.36], [-0.8, 0.5, 0.35]] : cut.v[1] > 0.5 ? [[-0.2, -0.55, 0.8], [-0.5, 0.05, 0.86]] : [[0.12 * q, 0.86, 0.48], [-0.35, 0.8, 0.5]];
  // A pole stops what comes low with its other end.
  if (low && pole0(mine)) ways.unshift([0.1, 0.92, 0.3]);
  if (pole0(mine) && cut.v[1] > 0.5) ways.splice(0, ways.length, [0.1, 0.9, 0.3]);
  if (pole0(mine)) ways.push([-0.75, 0.6, 0.28], [-0.3, 0.95, 0.1], [0.45, 0.88, 0.15], [-0.95, 0.2, 0.25]);
  const foe = a.bones(h);
  b.cut(t);
  b.key('alive', t, t + 2, 0);
  b.set(t, h - 1, { hip: -0.1, twist: 0.1 * q, lean: low ? 0.24 : 0.08, h: b.build.hip - (low ? 0.16 : 0.11), sway: 0 }, 'out');
  const size = b.build.arm / 0.265;
  const pole = mine.weapon.as === 'staff' || mine.weapon.as === 'spear';
  const g2 = mine.weapon.grip2 !== undefined && !b.gear.oneHand ? (pole ? 0.14 : mine.weapon.grip2) : undefined;
  const root = b.rootAt(t);
  let best: { cost: number; y: Vec3; H: Vec3; n: Vec3; move: Vec3 } | null = null;
  for (const [i, w] of ways.entries()) {
    const y = norm(W(w));
    let n = cross(cut.y, y);
    if (len(n) < 0.25) continue;
    n = norm(n);
    if (dot(n, cut.v) > 0) n = mul(n, -1);
    const X = sub(cut.at, mul(n, mine.thick + his.thick));
    const end = low && pole && w[1] > 0;
    for (let s = end ? -0.46 : 0.24; s <= (end ? -0.2 : 0.72); s += 0.04) {
      const H = sub(X, mul(y, s * mine.long));
      const d = sub(H, b.shoulder(h, mine.hand));
      const l = len(d);
      const d2 = g2 === undefined ? 0 : len(sub(add(H, mul(y, g2)), b.shoulder(h, mine.hand === 'L' ? 'R' : 'L')));
      const short = Math.max(0, l - 0.5 * size, d2 - 0.51 * size) + Math.max(0, 0.2 * size - l);
      const under = Math.max(0, b.actor.groundAt(H[0], H[2]) + 0.03 - Math.min(H[1] + y[1] * mine.long, H[1] - y[1] * mine.weapon.end));
      // Not into the one who strikes.
      const tip = add(H, mul(y, mine.long));
      const near = Math.max(0, a.build.head + 0.06 - between(H, tip, foe.headBase, foe.headBase).d) + Math.max(0, 0.2 - between(H, tip, foe.hips, foe.top).d);
      const cost = short * 12 + near * 12 + under * 12 + Math.abs(l - 0.38 * size) + (end ? 0 : Math.abs(s - 0.46) * 0.5) + i * 0.05;
      if (!best || cost < best.cost) best = { cost, y, H, n, move: short > 0 ? mul(norm([d[0], 0, d[2]]), l > 0.4 * size ? short * 1.1 : -short) : [0, 0, 0] };
    }
  }
  if (!best) return false;
  const { y, H, n, move } = best;
  if (len(move) > 0.015) shuffle(b, t, [root[0] + move[0], root[2] + move[2]], h - t, { yaw: b.value('yaw', t), ease: 'out' });
  b.hand(mine.hand, t, h - 0.5, H, { ease: 'out', elbow: [0.75, -0.7, -0.1] });
  mine.turn(t, h - 0.5, () => ({ y, x: n }), 'out');
  if (g2 !== undefined) mine.both(t, t + 3, 1);
  else if (!shieldOf(b, h)) b.hand(mine.hand === 'L' ? 'R' : 'L', t, h, { right: -mine.k * b.m * 0.26, up: 0.26, forward: 0.06 });
  his.latch({ t0: h - 2.5, t1: h + 9, foe: mine, n });
  // The blow is felt: hand and blade are driven back a little.
  const k = (o.give ?? 1) * (0.5 + hit.power);
  b.hand(mine.hand, h, h + 3, add(H, add(mul(cut.v, 0.05 * k), mul(back, -0.05 * k))), { ease: 'out', elbow: [0.75, -0.7, -0.1] });
  hit.at = cut.at;
  hit.kind = 'clash';
  return true;
}

/** The shield takes it: its face turned square against the way of the blade. */
export function shieldUp(b: Fighter, a: Fighter, hit: Hit): boolean {
  const h = hit.frame;
  const sh = shieldOf(b, h);
  const cut = inHand(a, h)?.cutting;
  if (!sh || !cut) return false;
  const t = Math.max(h - 7, b.start);
  const back = norm(mul(dirTo(a, b, h), -1));
  const n = mul(cut.v, -1);
  const low = cut.at[1] < b.bones(h).hips[1];
  b.cut(t);
  b.key('alive', t, t + 2, 0);
  b.set(t, h - 1, { hip: -0.45, twist: 0, lean: low ? 0.3 : 0.14, h: b.build.hip - (low ? 0.2 : 0.13), sway: 0 }, 'out');
  // The face of the shield is a hand's width before the fist.
  const H = sub(cut.at, mul(n, 0.118 + inHand(a, h)!.thick));
  const root = b.rootAt(t);
  for (let i = 0; i < 3; i++) {
    const d = sub(H, b.shoulder(h, sh.hand));
    const over = len(d) - 0.5 * (b.build.arm / 0.265);
    if (over < 0.01) break;
    const p = b.rootAt(h);
    const f = norm([d[0], 0, d[2]]);
    shuffle(b, t, [p[0] + f[0] * over * 1.15, p[2] + f[2] * over * 1.15], h - t, { yaw: b.value('yaw', t), ease: 'out' });
  }
  void root;
  const up: Vec3 = Math.abs(n[1]) > 0.8 ? back : UP;
  const y = norm(square(up, n));
  const z = n;
  const x = cross(y, z);
  b.hand(sh.hand, t, h - 0.5, H, { ease: 'out', elbow: [0.7, -0.8, -0.1] });
  sh.turn(t, h - 0.5, () => ({ y, x }), 'out');
  const m = inHand(b, h);
  if (m) { b.hand(m.hand, t, h, { right: 0.3 * m.k * b.m, up: 0.24, forward: 0.02 }); m.turn(t, h, { y: [0.35, 0.75, 0.3] }); }
  const k = 0.5 + hit.power;
  b.hand(sh.hand, h, h + 3, add(H, add(mul(cut.v, 0.05 * k), mul(back, -0.05 * k))), { ease: 'out', elbow: [0.7, -0.8, -0.1] });
  hit.at = cut.at;
  hit.kind = 'block';
  return true;
}

const old = { parry: answerOf('parry'), block: answerOf('block'), catch: answerOf('catch') };
const armed = (b: Fighter, a: Fighter, h: number) => !!inHand(b, h) && !!inHand(a, h)?.cutting;
for (const name of ['parry', 'block'] as const) defineAnswer(name, {
  ...old[name],
  words: [...(old[name].words ?? []), ...(name === 'parry' ? ['parries', 'meets it', 'stops it'] : [])],
  meet: (b, a, at, d, h) => (a.gear.arms || a.gear.missile ? at : old[name].meet!(b, a, at, d, h)),
  perform: (b, a, hit, m, size) => {
    const h = hit.frame;
    const shot = missileOf(a, h);
    if (shot) { const r = stopMissile(b, a, hit, shot, name); if (r) return r; }
    const shield = !!shieldOf(b, h) && !!inHand(a, h)?.cutting && (name === 'block' || !inHand(b, h) || h % 2 === 0);
    if (!shield && !armed(b, a, h)) return old[name].perform(b, a, hit, m, size);
    if (shield) shieldUp(b, a, hit); else meet(b, a, hit);
    b.face('effort', h - 5, 0.3);
    b.pulse('lean', h, -0.1 * hit.power, 2, 1, 7).pulse('h', h, -0.03, 2, 1, 7);
    const p = b.rootAt(h);
    shuffle(b, h + 1, [p[0] + hit.dir[0] * 0.08, p[2] + hit.dir[2] * 0.08], 8, { yaw: b.value('yaw', h) });
    guard(b, h + 6, h + 14);
    return { free: h + 8, open: h + 5 };
  },
});

// ---------------------------------------------------------------- the moves
const EDGE = { hit: ['stagger', 'spin', 'down', 'fly'], avoid: ['parry', 'parry', 'duck', 'back'] };
const NEEDS: WeaponKind[] = ['sword', 'mace', 'dagger'];
export const BLADE_MOVES: string[] = [];
export function defineCut(name: string, cut: CutDef, d: Partial<MoveDef> & Pick<MoveDef, 'power' | 'direction'>): string {
  BLADE_MOVES.push(name);
  return defineMove(name, {
    styles: ['sword'], distance: 1.3, frames: { wind: 13, recover: 11 }, zone: 'weapon', kind: 'blade', answers: EDGE, with: NEEDS,
    contact: (a, b, h, ans) => meetingPoint(a, b, h, cut.spot, !!inHand(a, h)?.weapon.blunt && !ans?.avoids),
    before: (a, b, hit) => { if (inHand(a, hit.frame)?.weapon.blunt) { hit.kind = 'slam'; return; } if (!meet(b, a, hit, { give: 2 })) hit.missed = true; },
    misses: (a, b, h, answer) =>  (answer.avoids ? (!inHand(b, h) && !shieldOf(b, h)) || !answer.kind : !inHand(b, h) && !inHand(a, h)?.weapon.blunt),
    perform: swing(cut), ...d,
  });
}
const DOWN = { h: -0.12, lean: 0.3, shiftF: 0.08 };
defineCut('overhead cut', { y: [0.02, 0.3, 0.95], v: [0, -1, 0.25], swing: 2.5, through: 1.5, load: [0.15, 0.88, 0.0], arc: 0.1, elbow: [0.9, 0.1, 0.1], wind: { lean: -0.12, h: -0.02, hip: -0.35, twist: -0.2 }, land: { ...DOWN, hip: -0.05, twist: 0.15 }, spot: [0, 0.8, 0.56] },
  { words: ['overhead', 'chop', 'cuts down', 'head cut'], power: 0.65, direction: [0, -0.9, 0.4], frames: { wind: 15, recover: 11 }, answers: { hit: ['stagger', 'down', 'giveup'], avoid: ['parry', 'parry', 'sidestep', 'back'] } });
defineCut('cut', { y: [0.32, 0.5, 0.8], v: [-0.75, -0.65, 0.1], swing: 2.5, load: [0.32, 0.72, -0.1], elbow: [1, 0, -0.4], wind: { hip: -0.8, twist: -0.4, lean: -0.05, h: -0.08 }, land: { ...DOWN, hip: 0.1, twist: 0.4 }, spot: [0.1, 0.62, 0.48] },
  { words: ['slash', 'diagonal cut', 'right cut', 'cuts', 'strikes'], power: 0.5, direction: [-0.7, -0.6, 0.4], often: 1.5, part: 'open' });
defineCut('backhand cut', { y: [-0.32, 0.5, 0.8], v: [0.75, -0.65, 0.1], swing: 2.4, load: [-0.14, 0.52, 0.3], elbow: [0.6, -0.1, 0.6], wind: { hip: 0.25, twist: 0.55, lean: 0.05, h: -0.1 }, land: { ...DOWN, hip: -0.4, twist: -0.3 }, spot: [-0.1, 0.62, 0.48] },
  { words: ['backhand', 'left cut', 'reverse cut'], power: 0.5, direction: [0.7, -0.6, 0.4], often: 1.4 });
defineCut('middle cut', { y: [0.3, 0.08, 0.95], v: [-1, 0, 0.3], swing: 2.3, load: [0.4, 0.3, -0.06], elbow: [1, 0.1, -0.5], wind: { hip: -0.9, twist: -0.5, lean: 0.02, h: -0.12 }, land: { ...DOWN, lean: 0.2, hip: 0.15, twist: 0.45 }, spot: [0.08, 0.34, 0.5] },
  { words: ['side cut', 'belly cut', 'horizontal cut', 'waist cut'], power: 0.55, direction: [-0.95, 0, 0.3] });
defineCut('middle backhand', { y: [-0.3, 0.08, 0.95], v: [1, 0, 0.3], swing: 2.2, load: [-0.18, 0.28, 0.26], elbow: [0.6, 0.1, 0.6], wind: { hip: 0.25, twist: 0.6, lean: 0.06, h: -0.12 }, land: { ...DOWN, lean: 0.2, hip: -0.45, twist: -0.35 }, spot: [-0.08, 0.34, 0.5] },
  { words: ['backhand side cut', 'middle left cut'], power: 0.5, direction: [0.95, 0, 0.3] });
defineCut('rising cut', { y: [0.25, -0.2, 0.92], v: [-0.6, 0.85, 0.1], swing: 2.2, through: 1.6, load: [0.36, -0.02, -0.06], elbow: [0.6, -0.8, -0.5], wind: { hip: -0.8, twist: -0.35, lean: 0.26, h: -0.2 }, land: { h: -0.07, lean: 0.1, shiftF: 0.08, hip: 0.1, twist: 0.35 }, spot: [0.05, 0.22, 0.5] },
  { words: ['upward cut', 'cuts up', 'rising slash'], power: 0.5, direction: [-0.5, 0.8, 0.3] });
defineCut('rising backhand', { y: [-0.25, -0.2, 0.92], v: [0.6, 0.85, 0.1], swing: 2.1, through: 1.6, load: [-0.16, 0.02, 0.2], elbow: [0.5, -0.7, 0.4], wind: { hip: 0.2, twist: 0.5, lean: 0.26, h: -0.2 }, land: { h: -0.07, lean: 0.1, shiftF: 0.08, hip: -0.4, twist: -0.3 }, spot: [-0.05, 0.22, 0.5] },
  { words: ['upward backhand', 'rising left cut'], power: 0.5, direction: [0.5, 0.8, 0.3] });
defineCut('low cut', { y: [0.25, -0.42, 0.87], v: [-1, 0, 0.25], swing: 2.2, load: [0.4, 0.12, -0.04], elbow: [0.9, -0.5, -0.4], wind: { hip: -0.85, twist: -0.45, lean: 0.22, h: -0.2 }, land: { h: -0.24, lean: 0.42, shiftF: 0.06, hip: 0.15, twist: 0.4 }, spot: [0.05, -0.3, 0.42] },
  { words: ['leg cut', 'cuts low', 'sweeping cut'], power: 0.45, direction: [-0.95, 0, 0.3], frames: { wind: 14, recover: 12 }, answers: { hit: ['stagger', 'trip'], avoid: ['hop', 'hop', 'parry', 'back'] } });
defineCut('thrust', { y: [-0.03, 0.02, 1], v: [0, 0, 1], load: [0.2, 0.22, -0.06], elbow: [0.5, -0.7, -0.6], thrust: true, wind: { hip: -0.7, twist: -0.3, lean: 0.04, h: -0.12, shiftF: -0.06 }, land: { h: -0.16, lean: 0.3, shiftF: 0.12, hip: 0.15, twist: 0.4 }, spot: [0, 0.34, 0.5] },
  { words: ['stab', 'lunge', 'lunges', 'thrusts'], power: 0.55, direction: [0, 0, 1], frames: { wind: 12, recover: 11 }, answers: { hit: ['stagger', 'down'], avoid: ['parry', 'sidestep', 'back', 'parry'] } });
defineCut('spinning cut', { y: [0.3, 0.12, 0.95], v: [-1, -0.1, 0.3], swing: 1.6, load: [0.36, 0.3, 0.1], elbow: [1, 0, -0.4], spin: 1, strike: 4, wind: { hip: -0.4, twist: -0.4, lean: 0.05, h: -0.14 }, land: { ...DOWN, lean: 0.18, hip: 0.1, twist: 0.4 }, spot: [0.08, 0.4, 0.5] },
  { words: ['spin cut', 'whirling cut', 'turning cut'], power: 0.75, direction: [-0.95, 0, 0.35], frames: { wind: 19, recover: 14 }, often: 0.7, answers: { hit: ['stagger', 'spin', 'fly', 'down'], avoid: ['duck', 'duck', 'back', 'parry'] } });
export { swing, type Tool };
