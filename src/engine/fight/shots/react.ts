/**
 * What a person does who is hit: the place that is hit goes with the push, a still moment, then stagger, hold the place, sink to a knee,
 * fall, or stand up again. Never a wound. Others duck, look, or take cover.
 */
import type { Actor, Side } from '../../actor.ts';
import { add, clamp, dot, len, lerp3, mul, norm, rightOf, forwardOf, seeded, sub, type Vec3 } from '../../math.ts';
import { ahead, getUp, launch, topple } from '../falls.ts';
import type { Hit } from '../moves.ts';
import { Fighter } from '../rig.ts';
import { flat } from '../space.ts';
import { Held } from '../../held/held.ts';
import { gunnersOf } from './gunner.ts';

/** Where somebody is hit. With `left` or `right` in front you choose the side: 'left leg'. There is no head: a hat or helmet is hit. */
export type HitPart = 'shoulder' | 'arm' | 'hand' | 'chest' | 'belly' | 'back' | 'leg' | 'hat' | (string & {});
/** What follows. Without it: from the power and the place. */
export type HitAnswer = 'graze' | 'flinch' | 'stagger' | 'hold' | 'kneel' | 'fall' | 'up' | 'none';
export const HIT_ANSWERS: HitAnswer[] = ['graze', 'flinch', 'stagger', 'hold', 'kneel', 'fall', 'up', 'none'];
const PARTS = ['shoulder', 'arm', 'hand', 'chest', 'belly', 'back', 'leg', 'hat'];

export interface Struck { who: Actor; frame: number; part: string; side: Side; dir: Vec3; power: number; answer: HitAnswer; wears?: string; hits: Hit[]; /** Free again for other orders. */ end: number }
export interface TakeHitOptions {
  /** Frame of the contact. */ at: number;
  /** Where the push goes. Or `from`: where it comes from. */ dir?: Vec3; from?: Vec3;
  part?: HitPart; power?: number; answer?: HitAnswer; wears?: 'armour' | 'vest' | 'helmet';
  /** Kneels, lies or holds the place until this frame. Without it to the end. */ until?: number;
  seed?: number;
  /** The thing in the hand stays there. */ keeps?: boolean;
}
const read = (part: string): { name: string; side?: Side } => {
  const w = part.toLowerCase();
  const name = PARTS.find((p) => w.includes(p)) ?? (/(knee|thigh|foot|shin)/.test(w) ? 'leg' : /(helmet|cap|head)/.test(w) ? 'hat' : /(stomach|waist|hip)/.test(w) ? 'belly' : undefined);
  if (!name) throw new Error(`Unknown part "${part}". Use one of: ${PARTS.join(', ')}, with "left" or "right" in front if you like.`);
  return { name, side: /\bleft\b/.test(w) ? 'L' : /\bright\b/.test(w) ? 'R' : undefined };
};
/** The place with its side: the side that is nearer to where the shot comes from. */
export function sidedPart(a: Actor, part: HitPart, from: Vec3, t: number): string {
  const q = read(part);
  if (q.side) return part;
  const c = a.bodyAt(t);
  const r = dot(flat(sub(c.root, from)), rightOf(c.torsoYaw));
  return `${r > 0.12 ? 'left' : 'right'} ${q.name}`;
}
/** Middle of a part of the body on a frame. */
export function partAt(a: Actor, part: HitPart, t: number): Vec3 {
  const { name, side = 'R' } = read(part);
  const p = a.pose(t);
  const b = a.build;
  const f = forwardOf(p.torsoYaw);
  const up = sub(p.torsoTop, p.hips);
  const [arm, leg] = side === 'L' ? [p.armL, p.legL] : [p.armR, p.legR];
  switch (name) {
    case 'shoulder': return lerp3(arm.a, p.torsoTop, 0.22);
    case 'arm': return lerp3(arm.a, arm.mid, 0.8);
    case 'hand': return arm.end;
    case 'belly': return add(add(p.hips, mul(up, 0.3)), mul(f, b.depth * 0.9));
    case 'back': return add(add(p.hips, mul(up, 0.68)), mul(f, -b.depth * 0.85));
    case 'leg': return lerp3(leg.a, leg.mid, 0.72);
    case 'hat': return add(p.headCenter, [0, b.head * 1.02, 0]);
    default: return add(add(p.hips, mul(up, 0.68)), mul(f, b.depth * 0.85));
  }
}
const mirror = (s: Side): Side => (s === 'L' ? 'R' : 'L');

/** Somebody is hit. `shot()` calls it; for a stone, a club or an arrow without a shooter call it yourself. */
export function takeHit(a: Actor, o: TakeHitOptions): Struck {
  const t = o.at;
  const from = o.from ?? sub(a.rootAt(t), mul(o.dir ?? [1, 0, 0], 3));
  const part = sidedPart(a, o.part ?? 'shoulder', from, t);
  const { name, side = 'R' } = read(part);
  const dir = norm(o.dir ?? sub(partAt(a, part, t), from));
  const power = clamp(o.power ?? 0.6, 0.1, 1);
  const shielded = o.wears !== undefined;
  const answer: HitAnswer = o.answer ?? (shielded ? 'flinch' : power < 0.35 ? 'graze' : name === 'hat' ? 'flinch' : name === 'leg' ? 'kneel' : power < 0.62 ? 'hold' : power < 0.85 ? 'kneel' : 'fall');
  const out: Struck = { who: a, frame: t, part, side, dir, power, answer, wears: o.wears, hits: [], end: t };
  if (answer === 'none') return out;

  // What was in the hand falls: always from a hand that is hit, else when the blow is heavy.
  if (!o.keeps && !shielded) for (const g of gunnersOf(a)) if (g.gun.hold !== 'mount' && ((name === 'hand' || name === 'arm') && g.side === side || ['kneel', 'fall', 'up'].includes(answer))) g.drop(t + (name === 'hand' ? 1 : 4), dir);

  const lead: Side = 'L';
  const b = new Fighter(a, t - 1, { stance: 'calm', lead, seed: o.seed ?? 1, name: 'hit' });
  const p0 = a.pose(t - 1);
  const core = a.bodyAt(t - 1);
  // Exactly as they stood a moment before: nothing may jump on the frame of the hit.
  b.set(t - 3, t - 2.9, { h: p0.hips[1] - p0.root[1], lean: core.lean, sway: core.sway, twist: Math.atan2(Math.sin(core.torsoYaw - core.yaw), Math.cos(core.torsoYaw - core.yaw)), alive: 0, look: 0, headYaw: p0.headYaw - core.torsoYaw, headPitch: p0.headPitch });
  b.hand('L', t - 3, t - 2.9, p0.armL.end).hand('R', t - 3, t - 2.9, p0.armR.end);
  const c0 = b.bones(t);
  const [qf, qr] = [dot(flat(dir), c0.body.f), dot(flat(dir), c0.body.r)];
  const s = side === 'R' ? 1 : -1;
  const free = mirror(side);
  const k = (answer === 'graze' ? 0.35 : shielded ? 0.6 : 0.55) + power * 0.7;
  const serious = answer !== 'graze' && !shielded;
  b.face('alarmed', t, 0.6).face(shielded ? 'alarmed' : 'strained', t + 5, 0);

  // 1. The place goes with the push, in two frames.
  const place = (f: number): Vec3 => {
    const c = b.bones(f);
    const chest = (up: number, fwd: number) => add(c.hips, add(mul(c.trunk.u, b.build.torso * up), mul(c.chest.f, b.build.depth * fwd)));
    if (name === 'shoulder') return add(lerp3(b.shoulder(f, side), chest(0.92, 0), 0.25), mul(c.chest.f, 0.055));
    if (name === 'arm' || name === 'hand') { const [x, y] = [b.shoulder(f, side), b.handAt(f, side)]; return add(lerp3(x, y, name === 'hand' ? 0.86 : 0.45), mul(c.chest.f, 0.03)); }
    if (name === 'leg') { const foot = b.footAt(side, f).p; return add(lerp3(c.hips, foot, 0.34), add(mul(c.body.f, 0.1), mul(c.body.r, s * 0.05))); }
    if (name === 'hat') return add(c.headBase, add(mul(c.chest.r, -s * b.build.head * 0.6), [0, b.build.head * 1.5, 0]));
    return chest(name === 'belly' ? 0.32 : 0.62, 1.15);
  };
  const turn = name === 'shoulder' || name === 'arm' || name === 'hand' ? s * qf * (name === 'shoulder' ? 0.85 : 0.5) * k : 0;
  const L0 = core.lean, S0 = core.sway;
  if (name === 'leg') {
    b.set(t, t + 3, { h: b.build.hip - 0.1 * k, sway: S0 + s * 0.2 * k, lean: L0 + 0.22 * k, twist: -s * 0.15 }, 'out');
  } else {
    b.set(t, t + 2.4, { twist: turn, lean: L0 + (name === 'belly' ? 0.42 : qf * 0.3) * k, sway: S0 + qr * 0.3 * k, shiftF: qf * 0.05 * k, shiftR: qr * 0.05 * k, h: b.build.hip - 0.035 * k }, 'out');
  }
  // The head is late: it stays where it was, and then nods after the body.
  b.pulse('neckF', t, -qf * 0.24 * k, 2.4, 1, 8).pulse('neckR', t, -qr * 0.24 * k, 2.4, 1, 8).pulse('headPitch', t + 3, 0.22 * k, 5, 2, 10, 'inOut');
  if (name === 'hand' || name === 'arm') b.hand(side, t, t + 2.4, { right: s * 0.42, up: 0.5, forward: qf * 0.34 + 0.1 }, { ease: 'out' });
  else if (name !== 'leg') b.hand(side, t, t + (answer === 'graze' ? 5.5 : 3.4), { right: s * (0.36 + 0.1 * k), up: 0.24 + 0.16 * k, forward: qf * 0.2 + 0.06 }, { ease: 'out' });
  b.hand(free, t + 0.6, t + 4.5, { right: -s * (0.3 + 0.08 * k), up: 0.2 + 0.1 * k, forward: 0.12 }, { ease: 'out' });

  // 2. A still moment: from frame 3 to 5 nothing moves. 3. What follows.
  const go = t + 5;
  const holdIt = (at: number, F = 9) => { b.hand(free, at, at + F, place, { ease: 'inOut', elbow: [0.7, -0.3, 0.4] }); if (name === 'shoulder' || name === 'arm') b.hand(side, at, at + F + 2, { right: s * 0.2, up: 0.02, forward: 0.13 }); else if (name !== 'leg') b.hand(side, at + 2, at + F + 2, name === 'hand' ? { right: s * 0.06, up: 0.2, forward: 0.24 } : { right: s * 0.13, up: 0.14, forward: 0.2 }); };
  // Pain has a rhythm: slow heavy breath in the back and the shoulders.
  const breathe = (at: number, until: number, size = 1) => { for (let q = at, i = 0; q < until && i < 40; q += 23, i++) b.pulse('lean', q, 0.035 * size, 9, 1, 12, 'inOut').pulse('h', q + 2, -0.008 * size, 9, 1, 11, 'inOut').pulse('headPitch', q + 3, 0.05 * size, 9, 1, 12, 'inOut'); };
  const fallHit = (h: Hit[]) => out.hits.push(...h.map((x) => ({ ...x, by: undefined, on: undefined })));
  const steps = (n: number, D: number, F = 6.5): number => {
    const P = b.rootAt(t);
    const d = flat(dir);
    const yaw = b.value('yaw', t);
    const glide = (u: number) => u * (2 - u);
    b.go(go - 2, go - 2 + n * F, ahead(P, d, D), glide);
    // The foot that is behind on this way goes first.
    let foot: Side = dot(sub(b.footAt('L', t).p, P), d) < dot(sub(b.footAt('R', t).p, P), d) ? 'R' : 'L';
    if (name === 'leg') foot = free;
    for (let i = 0; i < n; i++) {
      const w = glide(Math.min(1, (i + 1.6) / n));
      const last = i >= n - 2;
      const q = ahead(P, d, D * w + (last ? 0 : 0.05));
      const z = (foot === 'R' ? 1 : -1) * (0.11 + 0.03 * (i % 2));
      b.step(foot, go - 2 + i * F, go - 2 + (i + 1) * F - 0.6, [q[0] - Math.cos(yaw) * z + Math.sin(yaw) * (last ? (foot === 'L' ? 0.06 : -0.05) : 0), q[1] + Math.sin(yaw) * z + Math.cos(yaw) * (last ? (foot === 'L' ? 0.06 : -0.05) : 0)], yaw + (foot === 'R' ? -0.3 : 0.3), { height: 0.055 });
      b.pulse('h', go - 2 + (i + 1) * F - 1, -0.035, 2, 0, F - 2).pulse('sway', go - 2 + i * F, (foot === 'R' ? 0.09 : -0.09) * k, F * 0.5, 0, F * 0.7, 'inOut');
      foot = mirror(foot);
    }
    return go - 2 + n * F;
  };
  const bent = (at: number, F: number, deep = 1) => b.set(at, at + F, { lean: (name === 'belly' ? 0.52 : 0.26) * deep, twist: turn * 0.35, sway: name === 'leg' ? s * 0.12 : s * 0.05, h: b.build.hip - 0.055 * deep, shiftF: 0, shiftR: 0, hip: 0 });
  const calm = (at: number, F: number) => b.set(at, at + F, { lean: 0, twist: 0, sway: 0, h: b.build.hip - 0.005, shiftF: 0, shiftR: 0, hip: 0, headYaw: 0, headPitch: 0, alive: 0.25 });
  const kneelDown = (at: number, F = 11): number => {
    // One knee: the leg that was hit, or the one behind.
    const knee: Side = name === 'leg' ? side : 'R';
    const foot = mirror(knee);
    const z = (q: Side) => (q === 'R' ? 1 : -1) * 0.1;
    const yaw = b.value('yaw', at);
    const P = b.rootAt(at);
    const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const at2 = (fwd: number, w: number): [number, number] => [P[0] + f[0] * fwd - Math.cos(yaw) * w, P[2] + f[2] * fwd + Math.sin(yaw) * w];
    const back = at2(-b.build.leg * 0.92 - b.build.foot, z(knee));
    b.set(at, at + F, { h: b.build.leg * 1.05, lean: 0.4, twist: turn * 0.3, sway: s * 0.06, hip: 0, shiftF: 0, shiftR: 0, alive: 0 }, 'in');
    b.go(at, at + F, at2(0, 0));
    b.foot(knee, at, at + F, { p: [back[0], a.groundAt(back[0], back[1]) + 0.022, back[1]], d: norm([-f[0], -0.12, -f[2]]), g: 0 }, { ease: 'inOut', knee: [0.12, -0.5, 1] });
    const front = at2(b.build.leg * 0.92, z(foot));
    b.step(foot, at + 1, at + F - 2, front, yaw + (foot === 'R' ? -0.12 : 0.12), { height: 0.04 });
    // The weight arrives, and one more small sinking.
    b.pulse('h', at + F, -0.045, 2, 1, 8).pulse('lean', at + F, 0.14, 2.5, 1, 9).pulse('headPitch', at + F + 1, 0.2, 3, 1, 9);
    out.hits.push({ frame: Math.round(at + F), at: [back[0], a.groundAt(back[0], back[1]) + 0.02, back[1]], dir: [0, -1, 0], power: 0.35, kind: 'step' });
    return at + F + 2;
  };
  const forever = t + 4000;
  let end = t + 24;
  if (answer === 'graze') {
    // Looks at the place, a hand goes there, and that was all.
    b.pulse('headYaw', t + 6, -s * 0.55, 6, 12, 9, 'inOut').pulse('headPitch', t + 6, 0.3, 6, 12, 9, 'inOut');
    calm(t + 9, 14);
    holdIt(t + 6, 7);
    end = o.until ?? t + 44;
    b.hand(side, end - 16, end - 3, { right: s * 0.19, up: 0, forward: 0.07 }).hand(free, end - 14, end - 1, { right: -s * 0.19, up: 0, forward: 0.07 });
  } else if (name === 'hat') {
    const hat = a.look.hat?.style;
    if (hat && hat !== 'none' && !shielded) new Held(a, hat).flyOff(t, [dir[0] * 0.075, 0.05, dir[2] * 0.075]);
    // Down, both hands up, and only then a look.
    b.set(t + 1, t + 6, { h: b.build.hip * 0.72, lean: 0.35, headPitch: 0.35, twist: 0, sway: 0 }, 'out');
    for (const h of ['L', 'R'] as Side[]) b.hand(h, t + 1, t + 7, (f) => { const c = b.bones(f); return add(c.headBase, add(mul(c.chest.r, (h === 'R' ? 1 : -1) * b.build.head * 0.75), [0, b.build.head * 1.25, 0])); }, { ease: 'out', elbow: [1, 0.2, 0.2] });
    calm(t + 32, 20);
    end = o.until ?? t + 62;
    for (const h of ['L', 'R'] as Side[]) b.hand(h, t + 34, t + 50, { right: (h === 'R' ? 1 : -1) * 0.19, up: 0, forward: 0.07 });
  } else if (answer === 'flinch') {
    // Armour: one step back, the eyes go down to the dent, a hand feels it.
    const e = steps(1 + Math.round(power), 0.12 + 0.2 * power);
    bent(e, 7, 0.5);
    b.pulse('headPitch', e + 3, 0.42, 8, 16, 10, 'inOut').pulse('headYaw', e + 3, -s * 0.25, 8, 16, 10, 'inOut');
    b.hand(free, e + 2, e + 11, place, { elbow: [0.7, -0.3, 0.4] }).hand(side, e, e + 10, { right: s * 0.19, up: 0, forward: 0.07 });
    calm(e + 24, 12);
    end = o.until ?? Math.round(e + 44);
    b.hand(free, end - 15, end - 2, { right: -s * 0.19, up: 0, forward: 0.07 });
  } else if (answer === 'stagger' || answer === 'hold') {
    const n = answer === 'stagger' ? 2 + Math.round(power * 2) : 1 + Math.round(power);
    const e = steps(n, 0.17 * n * (0.7 + 0.5 * power));
    bent(e - 3, 9);
    holdIt(t + 8);
    end = o.until ?? (answer === 'stagger' ? Math.round(e + 46) : forever);
    breathe(e + 8, Math.min(end, e + 600));
    if (answer === 'stagger' && end < forever) { calm(end - 18, 16); b.hand(side, end - 16, end - 3, { right: s * 0.19, up: 0, forward: 0.07 }).hand(free, end - 14, end - 1, { right: -s * 0.19, up: 0, forward: 0.07 }); }
  } else if (answer === 'kneel') {
    const e = name === 'leg' ? go + 1 : steps(2, 0.3 * (0.7 + 0.5 * power));
    holdIt(e - 1);
    const down = kneelDown(e, name === 'leg' ? 9 : 12);
    end = o.until ?? forever;
    breathe(down + 6, Math.min(end, down + 600), 1.2);
    if (end < forever) { getUp(b, end - 30, 'normal', { guard: false }); calm(end - 18, 16); }
  } else {
    // A step that no longer carries, then down along the push.
    const heavy = power > 0.92;
    const e = heavy ? go - 1 : steps(1, 0.2);
    b.key('look', t, t + 2, 0);
    const f = heavy ? launch(b, e, dir, { dist: 0.55, air: 12, shape: 'fold', bounce: 0.22, slide: 0.12, power: 0.75 }) : topple(b, e, dir, { frames: 17, driven: true, power: 0.55, bounce: 0.22 });
    fallHit(f.hits);
    const lying = Math.ceil(f.still) + 4;
    b.hand(free, lying, lying + 13, place, { elbow: [0.7, 0.2, 0.5] });
    if (serious) b.face('strained', f.land, 0.4);
    if (answer === 'up') {
      const up = Math.round(o.until ? Math.max(lying + 18, o.until - 80) : lying + 30);
      const stood = getUp(b, up, 'slow', { guard: false });
      bent(stood - 14, 12, 0.7);
      b.hand(free, stood - 12, stood, place, { elbow: [0.7, -0.3, 0.4] }).hand(side, stood - 12, stood, { right: s * 0.2, up: 0.02, forward: 0.1 });
      end = Math.round(o.until ?? stood + 30);
      breathe(stood + 4, end);
    } else { end = o.until ?? forever; breathe(lying + 16, lying + 500, 0.5); }
  }
  // Over: the face lets go again.
  if (end < forever) b.face('worried', end - 14, 0).face(a.restFace, end + 6, 0);
  b.hold(end, { in: 1 });
  out.end = end >= forever ? Math.round(t + 60) : end;
  a.log.push({ t, kind: 'hit', until: out.end, what: part });
  return out;
}

export interface ScareOptions { /** 'duck' makes itself small, 'look' turns and stares, 'cover' goes down and stays there. Without it everybody by distance and character. */ how?: 'duck' | 'look' | 'cover'; until?: number; seed?: number; amount?: number }
/** Everybody else, when a shot falls: they flinch, duck, look for it, take cover. Nearer ones sooner and deeper, never all on one frame. */
export function scare(who: Actor[] | Record<string, Actor>, s: { fire: number; last?: number; rounds: { from: Vec3; frame: number }[] } | { frame: number; at: Vec3 }, o: ScareOptions = {}): { actor: Actor; at: number; how: string; end: number }[] {
  const [frame, at, last] = 'rounds' in s ? [s.fire, s.rounds[0].from, s.last ?? s.fire] : [s.frame, s.at, s.frame];
  const list = Array.isArray(who) ? who : Object.values(who);
  return list.map((a, i) => {
    const r = seeded((o.seed ?? 1) * 131 + i * 17 + Math.round(frame));
    const near = clamp(1.25 - len(sub(a.rootAt(frame), at)) / 14, 0.35, 1) * (o.amount ?? 1);
    const t = Math.round(frame + 2 + (1 - near) * 5 + r() * 3);
    const how = o.how ?? (near > 0.75 ? (r() < 0.55 ? 'cover' : 'duck') : r() < 0.5 ? 'duck' : 'look');
    const out = o.until ?? Math.max(last + 30, t + 34) + Math.round(r() * 12);
    const F = 4 + Math.round(r() * 2);
    const deep = { look: 0.03, duck: 0.17, cover: 0.27 }[how] * near;
    a.face('alarmed', t);
    a.pulse('crouch', t, deep * 1.15, F, 2, 8).pulse('crouch', t + F, deep, 6, Math.max(2, out - t - F - 6), 16);
    a.pulse('lean', t, (how === 'look' ? 0.08 : 0.34) * near, F, Math.max(2, how === 'look' ? 4 : out - t - F), 14);
    a.pulse('headPitch', t, how === 'look' ? 0.05 : 0.3, F, 8, 9);
    if (how !== 'look') for (const h of ['L', 'R'] as Side[]) {
      const q = h === 'R' ? 1 : -1;
      const over = r() * 0.08;
      a.hand(h, t + (h === 'R' ? 1 : 0), (f) => { const c = a.middle(f); return add(c.headBase, add(mul(rightOf(c.torsoYaw), q * a.build.head * 0.86), add(mul(forwardOf(c.torsoYaw), 0.1), [0, a.build.head * (0.9 + over), 0]))); }, { frames: F + 1, ease: 'out', until: how === 'cover' ? out : t + 24 + Math.round(r() * 10), out: 13 });
    }
    a.lookAt(at, t + 7 + Math.round(r() * 5));
    a.face('worried', out - 6, 0).face(a.restFace, out + 24, 0);
    return { actor: a, at: t, how, end: out + 16 };
  });
}
