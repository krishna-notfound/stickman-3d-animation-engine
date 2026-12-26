/**
 * Fighting out of a run, with the place as the weapon: over tables, cars and bent backs, along walls, under arms and through legs. Nobody
 * of this art strikes while he stands. The things come from `place: { walls, tables, blocks, rails }`; hands and feet are really on them.
 */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { lieFlat, lies } from '../falls.ts';
import { defineArt } from '../skill/arts.ts';
import { defineAct, defineAnswer, defineMove, moveOf, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { FootAt, Half } from '../rig.ts';
import type { Fighter } from '../rig.ts';
import { bodySpot, dirTo, headSpot, legSpot, rightOfDir } from '../strikes.ts';
import { flatDist, yawOf } from '../space.ts';
import { defineStance, guard } from '../stances.ts';
import { plant } from '../steps.ts';
import { blockAhead, changedSides, comesDown, HALVES, hipsTo, near, on, palm, part, roll, run, runTime, side, sizeOf, skid, slid, slide, smooth, wallsNear, type Spot, type Wall } from './free-kit.ts';

defineStance('parkour', { front: [-0.09, 0.14, 0.1, 0.25], back: [0.1, -0.13, 0.5, 0.5], low: 0.06, turn: 0.3, lean: 0.17, hands: { front: [-0.2, 0.12, 0.17], back: [0.2, 0.12, 0.13] }, alive: 0.8 });

export const rushes = (f: Fighter, t: number) => f.rushing?.at === t;
/** The way he is going, or toward the other one. */
export const heading = (f: Fighter, o: Fighter, t: number): Vec3 => dirTo(f, o, t);
/** He is at full speed now. If nothing follows, he skids to a stop and turns to the other one. */
export function rushOn(f: Fighter, t: number, d: Vec3): number {
  const alone = !f.foe;
  const open = Math.sign(rightOfDir(d)[0] * f.view[0] + rightOfDir(d)[2] * f.view[2]) || 1;
  const stops = Math.round(skid(f, t, d, { yaw: alone ? yawOf(d) - 0.95 * open : yawOf(dirTo(f, f.foe!, t)) }));
  f.rushing = { at: t, stops };
  return t;
}
const dust = (f: Fighter, t: number, power = 0.2, kind: Hit['kind'] = 'step'): Hit => { const p = f.rootAt(t); return { frame: Math.round(t), at: [p[0], f.actor.groundAt(p[0], p[2]) + 0.02, p[2]], dir: [0, -1, 0], power, kind, by: f.name }; };

/** Runs until he is `gap` metres before something. Returns the frame. */
function runUp(f: Fighter, t: number, d: Vec3, D: number, o: { arms?: 'back' | 'pump'; last?: Half } = {}): number {
  if (D < 0.35) return t;
  return run(f, t, on(f.rootAt(t), d, D), { flying: rushes(f, t), arms: o.arms ?? armsFor(f), last: o.last }).end;
}
/** Ninjas run with the arms behind them. */
export const armsFor = (f: Fighter): 'back' | 'pump' => (f.stance === 'ninjutsu' || f.stance === 'shadow' ? 'back' : 'pump');

defineAct('runs', { styles: ['parkour', 'ninjutsu'], words: ['runs on', 'sprints', 'keeps running'], flows: true, enters: true, perform: (f, o, t, n) => {
  const d = heading(f, o, t);
  const D = n ?? Math.max(1, flatDist(f.rootAt(t), o.rootAt(t)) - 1.6);
  const flying = rushes(f, t);
  f.cut(t);
  const r = run(f, t, on(f.rootAt(t), d, Math.min(D, 40)), { flying, arms: armsFor(f) });
  return rushOn(f, r.end, d);
} });
defineAct('rolls forward', { styles: ['parkour', 'ninjutsu'], words: ['shoulder roll', 'roll forward', 'dives and rolls', 'rolls on'], flows: true, perform: (f, o, t, n) => {
  const d = heading(f, o, t);
  const flying = rushes(f, t);
  f.cut(t);
  const r = roll(f, t, d, { flying, dist: n });
  return { end: rushOn(f, r.up, d), hits: [dust(f, t + 6)] };
} });
defineAct('slides', { styles: ['parkour', 'ninjutsu'], words: ['slide', 'slides on the hip'], flows: true, perform: (f, o, t, n) => {
  const d = heading(f, o, t);
  f.cut(t);
  const s = slide(f, t, d, { dist: n });
  return { end: rushOn(f, s.up, d), hits: [dust(f, s.down, 0.3), dust(f, s.down + 7, 0.25)] };
} });

/** Something is missing in the place: said once, in plain words, and he does the nearest thing without it. */
export function missing(f: Fighter, t: number, what: string, need: string): void {
  const say = `${what} at frame ${Math.round(t)}: ${need}`;
  if (!f.actor.problems.includes(say)) f.actor.problems.push(say);
}
/** Metres before the edge where he leaves the ground. */
const OFF = 0.66;
export interface Over { near: number; far: number; top: number }
/**
 * Over something with a flat top, out of a run: both hands on it, the body level behind them, the knees through between the arms, and on. `t` is
 * the frame on which he leaves the ground, `OFF` metres before the edge. `hands` says where along the way they are.
 */
export function vault(f: Fighter, t: number, d: Vec3, b: Over, o: { beyond?: number; speed?: number; at?: (h: Half, frame: number) => Vec3 } = {}): { touch: number; leave: number; land: number; at: Spot; hands: Record<Half, Vec3> } {
  const k = sizeOf(f);
  const p = f.rootAt(t);
  const L = b.far - b.near;
  const D = b.far + (o.beyond ?? 0.62 * k);
  const T = clamp(Math.round(D / (o.speed ?? 0.15)), 12, 24);
  const land = t + T;
  const yaw = near(f.value('yaw', t), yawOf(d));
  const c = f.bones(t);
  const g = f.actor.groundAt(p[0], p[2]);
  const y0 = c.hips[1];
  // The breast hangs an arm above the top.
  const Y = Math.max(g + b.top + 0.4 * k, y0 + 0.05);
  const to = on(p, d, D);
  const y1 = f.actor.groundAt(to[0], to[1]) + f.build.hip * 0.74;
  const [ua, ub] = [(b.near + 0.1) / D, clamp((b.far - 0.02) / D, 0.45, 0.8)];
  const high = (u: number) => (u < ua ? Y - (Y - y0) * (1 - u / ua) ** 2 : u < ub ? Y : Y - (Y - y1) * ((u - ub) / (1 - ub)) ** 2);
  const start = dotFlat(sub(c.hips, p), d);
  f.key('alive', t, t + 1, 0).key('yaw', t, t + 3, yaw);
  const mid = t + T * clamp((b.near + Math.min(L * 0.55, 0.7) - 0.1) / D, 0.3, 0.72);
  f.set(t, mid - 2, { lean: 1.32, hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, neckF: -0.42, look: 0, flip: 0, tilt: 0 }, 'out');
  f.set(mid, mid + (land - mid) * 0.55, { lean: 0.12, neckF: 0 }, 'inOut').set(land - 3, land + 1, { lean: 0.42, look: 1 });
  hipsTo(f, t, t + 0.01, (q) => { const u = part(q, t, land); const x = on(p, d, D * u + start * (1 - u)); return [x[0], high(u), x[1]]; });
  // Both palms are on it as long as the shoulders are near enough.
  const R = rightOfDir(d);
  const along = b.near + clamp(L * 0.55, 0.03, 0.72);
  const hands = {} as Record<Half, Vec3>;
  for (const h of HALVES) { const q = on(p, d, along); const s = side(h) * f.m * 0.17 * k; hands[h] = [q[0] + R[0] * s, g + b.top + 0.034, q[1] + R[2] * s]; }
  const spotOf = (h: Half) => (o.at ? (q: number) => o.at!(h, q) : hands[h]);
  const reach = (q: number) => Math.max(...HALVES.map((h) => { const x = o.at ? o.at(h, q) : hands[h]; const s = f.shoulder(q, h); return Math.hypot(x[0] - s[0], x[1] - s[1], x[2] - s[2]); }));
  let [touch, leave] = [0, 0];
  for (let q = t + 1; q < land; q += 0.5) if (reach(q) < f.build.arm * 2.06) { if (!touch) touch = q; leave = q; } else if (touch) break;
  if (!touch) { touch = mid - 1; leave = mid + 1; }
  touch = Math.min(touch, leave - 1.5);
  for (const h of HALVES) {
    f.hand(h, t, Math.max(t + 2, touch), spotOf(h), { ease: 'inOut', arc: 0.13 * k, elbow: [0.5, -0.3, -0.9] }).hand(h, leave, leave + 6, { right: side(h) * 0.34, up: 0.12, forward: -0.3 }, { ease: 'inOut', elbow: [0.5, -0.1, -0.9] }).hand(h, land - 3, land + 2, { right: side(h) * 0.3, up: 0.3, forward: 0.2 });
    // Behind him, then folded under the breast, then ahead of him.
    f.foot(h, t, t + 3, f.legAt(h, 0.07, -0.42 * k, -0.42 * k, [0, -0.6, -1]), { ease: 'out', knee: [0.2, 0, 1] });
    f.foot(h, t + 2.5, mid + 0.5, f.legAt(h, 0.09, -0.25 * k, -0.1 * k, [0, -0.7, 0.2]), { ease: 'inOut', knee: [0.3, 0.4, 1] });
    f.foot(h, mid + 0.5, mid + (land - mid) * 0.55, f.legAt(h, 0.07, -0.34 * k, 0.4 * k, [0, -0.1, 1]), { ease: 'inOut', knee: [0.15, 1, 0.6] });
    const s = (f.side(h) === 'R' ? 1 : -1) * 0.07 * k;
    const x = on(p, d, D + (h === 'front' ? 0.16 : -0.05) * k);
    f.foot(h, land - 5, land + (h === 'front' ? 0 : 2), f.stand(x[0] - Math.cos(yaw) * s, x[1] + Math.sin(yaw) * s, yaw, 0.1), { ease: 'inOut' });
  }
  f.pulse('h', land, -0.07 * k, 2, 0, 5);
  return { touch, leave, land, at: to, hands };
}
const dotFlat = (a: Vec3, b: Vec3) => a[0] * b[0] + a[2] * b[2];

defineAct('vaults', { styles: ['parkour'], words: ['vault', 'vaults over', 'jumps the table', 'over the table', 'over the car', 'over the railing'], flows: true, enters: true, perform: (f, o, t) => {
  const d = heading(f, o, t);
  const b = blockAhead(f, f.rootAt(t), d, 9);
  f.cut(t);
  if (!b || b.top > 1.25) { missing(f, t, 'vaults', 'nothing lies ahead that is lower than 1.25 m. Give it with place: { blocks: [{ at, size: [wide, high, deep] }] }, tables or rails. He rolls instead.'); const r = roll(f, t, d, { flying: rushes(f, t) }); return rushOn(f, r.up, d); }
  const go = runUp(f, t, d, b.near - OFF * sizeOf(f));
  const n = f.rootAt(go);
  const p0 = f.rootAt(t);
  const done = dotFlat(sub(n, p0), d);
  const v = vault(f, go, d, { near: b.near - done, far: b.far - done, top: b.block.at[1] + b.block.size[1] - f.actor.groundAt(n[0], n[2]) });
  return { end: rushOn(f, v.land, d), hits: [{ frame: Math.round(v.touch), at: v.hands.front, dir: [0, -1, 0], power: 0.25, kind: 'step', by: f.name }, dust(f, v.land)] };
} });

// ---------------------------------------------------------------- walls
/** The wall he can run along: not across his way. */
const alongWall = (f: Fighter, t: number, d: Vec3): { w: Wall; way: Vec3 } | null => {
  const l = wallsNear(f, f.rootAt(t), 4).filter((w) => Math.abs(dotFlat(w.n, d)) < 0.72)[0];
  if (!l) return null;
  const a: Vec3 = [l.n[2], 0, -l.n[0]];
  return { w: l, way: mul(a, Math.sign(dotFlat(a, d)) || 1) };
};
/**
 * Runs up to a wall, three steps along it with the body lying away from it, and off again. `leave` writes the last part; without it he comes down
 * and runs on. Returns the frame of the jump off the wall, and where the hips are then.
 */
export function wallRun(f: Fighter, t: number, w: Wall, way: Vec3, o: { steps?: number; high?: number; before?: number; arms?: 'back' | 'pump'; speed?: number; frames?: number } = {}): { up: number; off: number; hips: Vec3; steps: Hit[] } {
  const k = sizeOf(f);
  const p = f.rootAt(t);
  const n = w.n;
  const face = (x: Vec3): number => (x[0] - w.at[0]) * n[0] + (x[2] - w.at[2]) * n[2];
  const out = 0.5 * k;
  // The way to the wall: slanting, not less than a step ahead.
  const ahead = o.before ?? Math.max(1.1, Math.abs(face(p) - out) * 1.25);
  const E: Vec3 = add(add(p, mul(way, ahead)), mul(n, out + 0.12 - face(p)));
  const r = run(f, t, [E[0], E[2]], { flying: rushes(f, t), arms: o.arms ?? armsFor(f), last: 'back', frames: o.frames });
  const up = r.end;
  const yaw = near(f.value('yaw', up), yawOf(way));
  const steps = o.steps ?? 3;
  const F = 5.4;
  const v = o.speed ?? 0.145 * (0.5 + 0.5 * k);
  const first = up + 4.5;
  const off = Math.round(first + steps * F);
  const c = f.bones(up).hips;
  const g = f.actor.groundAt(E[0], E[2]);
  const base = add(E, mul(n, out - face(E)));
  const top = (o.high ?? 1.36) * (0.45 + 0.55 * k);
  const from = dotFlat(sub(c, base), way);
  const hips = (q: number): Vec3 => { const s = from + v * (q - up); const u = part(q, up, first + 1); const x = part(q, first, off); const y = lerp(c[1], g + top - 0.1, 1 - (1 - u) ** 2) + 0.12 * Math.sin(Math.PI * x) + 0.05 * x; const l = lerp(face(c), out, smooth(u)); return add(add([base[0], y, base[2]], mul(way, s)), mul(n, l - face(base))); };
  const R = rightOfDir(way);
  const tip = Math.sign(dotFlat(R, n)) * f.m;
  f.key('alive', up, up + 1, 0).key('yaw', up, up + 3, yaw).key('tilt', up, first + 0.5, 1.0 * tip, 'inOut');
  f.set(up, first, { lean: 0.3, hip: 0, twist: 0, sway: 0, neckF: 0, neckR: -0.85 * tip, look: 0.5 });
  hipsTo(f, up, up + 0.01, hips);
  let h: Half = r.last === 'front' ? 'back' : 'front';
  const hits: Hit[] = [];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [first + i * F, first + (i + 1) * F];
    const x = hips(a + F * 0.55);
    const s = add(add(x, mul(n, 0.032 - face(x))), [0, -0.3 * k, 0]);
    const at: FootAt = { p: add(s, mul(way, 0.06 * k)), d: norm(add(way, [0, 0.12, 0])), g: 0 };
    f.foot(h, i < 2 ? up + i * 3 : a - F * 1.3, i < 2 ? up + i * 3 + 2.5 : a - F * 0.62, f.legAt(h, 0.05, -0.34 * k, i ? -0.22 * k : 0.2 * k, [0, -0.6, 0.6]), { knee: [0.2, 0.4, 1] });
    f.foot(h, a - F * 0.6, a, at, { ease: 'inOut', knee: [0.1, 0.3, 1] }).foot(h, b, b + 3, f.legAt(h, 0.05, -0.4 * k, -0.34 * k, [0, -0.8, -0.6]), { ease: 'inOut', knee: [0.2, 0, 1] });
    hits.push({ frame: Math.round(a), at: at.p, dir: mul(n, -1), power: 0.2, kind: 'step', by: f.name });
    h = h === 'front' ? 'back' : 'front';
  }
  if ((o.arms ?? armsFor(f)) === 'pump') for (const q of HALVES) f.hand(q, up, first, { right: side(q) * 0.44, up: 0.52, forward: q === 'front' ? 0.2 : -0.12 }, { ease: 'out', elbow: [0.8, 0.2, -0.5] });
  return { up, off, hips: hips(off), steps: hits };
}
/** From where the hips are now, through the air to the feet at `to`. The body rights itself on the way. */
export function dropTo(f: Fighter, t: number, to: Spot, T: number, o: { yaw?: number; low?: number; over?: number } = {}): number {
  const k = sizeOf(f);
  const c = f.bones(t).hips;
  const land = t + T;
  const y1 = f.actor.groundAt(to[0], to[1]) + f.build.hip * (o.low ?? 0.6);
  const yaw = near(f.value('yaw', t), o.yaw ?? f.value('yaw', t));
  f.key('yaw', t, land - 2, yaw).key('tilt', t, t + T * 0.75, 0).key('flip', t, t + T * 0.75, 0);
  f.set(t, t + T * 0.6, { lean: 0.1, neckR: 0, sway: 0, hip: 0, twist: 0, look: 0.6 }).set(land - 4, land + 1, { lean: 0.6, look: 1 });
  hipsTo(f, t, t + 0.01, (q) => { const u = part(q, t, land); return [lerp(c[0], to[0], u), lerp(c[1], y1, u) + 4 * (o.over ?? 0.12) * u * (1 - u), lerp(c[2], to[1], u)]; });
  for (const h of HALVES) {
    f.foot(h, t, t + T * 0.45, f.legAt(h, 0.09, h === 'front' ? -0.36 * k : -0.5 * k, h === 'front' ? 0.26 * k : -0.2 * k, [0, -0.7, 0.6]), { ease: 'out', knee: [0.3, 0.5, 1] });
    const s = (f.side(h) === 'R' ? 1 : -1) * 0.1 * k;
    const x = on(to, [Math.sin(yaw), 0, Math.cos(yaw)], (h === 'front' ? 0.16 : -0.12) * k);
    f.foot(h, land - 5, land + (h === 'front' ? 0 : 1), f.stand(x[0] - Math.cos(yaw) * s, x[1] + Math.sin(yaw) * s, yaw, h === 'front' ? 0 : 0.3), { ease: 'inOut' });
    f.hand(h, t, t + T * 0.5, { right: side(h) * 0.42, up: 0.6, forward: 0.1 }, { ease: 'out', elbow: [0.8, 0.2, -0.4] }).hand(h, land - 2, land + 3, { right: side(h) * 0.3, up: 0.22, forward: 0.22 });
  }
  f.go(land, land + 0.01, to, 'linear').key('h', land, land + 0.01, f.build.hip * (o.low ?? 0.6), 'linear').pulse('h', land, -0.06 * k, 2, 0, 6);
  return land;
}
defineAct('wall run', { styles: ['parkour', 'ninjutsu'], words: ['runs along the wall', 'runs on the wall', 'over the wall'], flows: true, enters: true, perform: (f, o, t, n) => {
  const d = heading(f, o, t);
  const w = alongWall(f, t, d);
  f.cut(t);
  if (!w) { missing(f, t, 'wall run', 'no wall within 4 m beside his way. Give it with place: { walls: [{ at, facing }] }, facing out of the wall. He leaps instead.'); const r = roll(f, t, d, { flying: rushes(f, t) }); return rushOn(f, r.up, d); }
  const r = wallRun(f, t, w.w, w.way, { steps: n ?? 3 });
  const to = add(add(r.hips, mul(w.way, 1.25 * sizeOf(f))), mul(w.w.n, 0.45));
  const land = dropTo(f, r.off, [to[0], to[2]], 11, { yaw: yawOf(w.way) });
  return { end: rushOn(f, land, w.way), hits: [...r.steps, dust(f, land, 0.3)] };
} });

// ---------------------------------------------------------------- blows
/** To the side of the viewer, seen along the way: 1 right, -1 left. */
const openSide = (f: Fighter, d: Vec3): number => { const r = rightOfDir(d); return Math.sign(r[0] * f.view[0] + r[2] * f.view[2]) || 1; };
/** The thing it needs is not there: a flying kick out of the same run. */
function plainKick(a: Fighter, b: Fighter, t: number, c: MoveCall): Performed {
  const m = moveOf('flying kick');
  const off = c.hit - m.frames.wind;
  const far = flatDist(a.rootAt(t), b.rootAt(c.hit));
  if (off > t + 3 && far > 2.4) run(a, t, on(a.rootAt(t), c.dir, far - 2.1), { flying: rushes(a, t), frames: off - t, arms: armsFor(a) });
  return m.perform(a, b, Math.max(t, off), { ...c, gap: m.distance }) || {};
}
/** Both soles on a point, side by side. */
const soles = (a: Fighter, h: Half, at: Vec3, d: Vec3, toe: Vec3): FootAt => { const z = (a.side(h) === 'R' ? 1 : -1) * 0.06; const R = rightOfDir(d); return { p: add(add(at, mul(R, z)), mul(toe, a.build.foot * 0.5)), d: toe, g: 0 }; };

/** Is there something on the way to him that can be vaulted? */
const hasBlock = (a: Fighter): boolean => { const o = a.foe; if (!o) return false; const p = a.rootAt(a.free); const q = o.rootAt(a.free); const b = blockAhead(a, p, dirTo(a, o, a.free)); return !!b && b.far < flatDist(p, q) - 0.15 && b.top <= 1.25 && b.near >= 0.3; };
/** What the flying kick needs, when the thing is missing: `wind` frames are there already. */
const plainRun = (m: number, wind: number) => 22 - wind + (m > 2.5 ? runTime(m - 2.1) : 0);
defineMove('vault kick', {
  styles: ['parkour'], words: ['kicks over the table', 'both feet over the table', 'kick over the car', 'vaults and kicks'], kind: 'kick', distance: 0.72, start: [1.9, 9], runUp: (m, a) => (hasBlock(a) ? Math.max(0, runTime(m - 0.66) - 10) : plainRun(m, 10)), frames: { wind: 10, recover: 20 }, zone: 'body', direction: [0, 0.25, 1], power: 0.9, part: 'end', needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['fly', 'down', 'fly', 'fly'], avoid: ['sidestep', 'roll', 'duck'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.8, 0.02),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const d = c.dir;
    const p = a.rootAt(t);
    const r = b.rootAt(H);
    const far = flatDist(p, r);
    const block = blockAhead(a, p, d);
    const k = sizeOf(a);
    if (!block || block.far > far - 0.15 || block.top > 1.25 || block.near < 0.3) { missing(a, t, 'vault kick', 'nothing to put the hands on lies between the two. Give it with place: { blocks: [{ at, size }] } or tables. He leaps without it.'); return plainKick(a, b, t, c); }
    const leg = a.build.leg * 2 * 1.02;
    // Sitting on the air behind his hands, both legs through between the arms.
    const hipAt = add(add(c.at, mul(d, -leg * 0.96)), [0, -0.04, 0]);
    const off0 = Math.max(0, block.near - OFF * k);
    const D = flatDist(p, hipAt);
    const off = Math.round(H - clamp((D - off0) / 0.15, 7, 14));
    if (off > t + 3 && off0 > 0.3) run(a, t, on(p, d, off0), { flying: rushes(a, t), frames: off - t, arms: 'pump' });
    const f0 = a.bones(off);
    const yaw = near(a.value('yaw', off), yawOf(d));
    a.key('alive', off, off + 1, 0).key('yaw', off, off + 3, yaw);
    const T = H - off;
    const land = H + 9;
    const down = add(r, mul(d, c.missed ? 0.3 : -0.3));
    const y1 = a.actor.groundAt(down[0], down[2]) + a.build.hip * 0.66;
    const clear = a.actor.groundAt(p[0], p[2]) + block.top + 0.24;
    a.set(off, off + T * 0.55, { lean: 0.95, flip: 0, hip: 0, twist: 0, sway: 0, neckF: -0.3, look: 1 }, 'out').set(off + T * 0.55, H, { lean: -0.25, flip: -0.55, neckF: 0.3 }, 'in').set(H + 2, land - 2, { flip: 0, lean: 0.3, neckF: 0 });
    hipsTo(a, off, off + 0.01, (f) => {
      if (f <= H) { const u = part(f, off, H); const y = lerp(f0.hips[1], hipAt[1], 1 - (1 - u) ** 2); const x = lerp3a(f0.hips, hipAt, u); return [x[0], Math.max(y, u > 0.4 ? Math.min(clear, hipAt[1]) : 0), x[2]]; }
      const u = part(f, H, land); return [lerp(hipAt[0], down[0], u), lerp(hipAt[1], y1, u) + 0.35 * u * (1 - u), lerp(hipAt[2], down[2], u)];
    });
    const R = rightOfDir(d);
    const along = clamp(block.near + (block.far - block.near) * 0.6, block.near + 0.04, D - 0.02);
    for (const h of HALVES) {
      const q = on(p, d, along); const z = side(h) * a.m * 0.2 * k;
      const grip: Vec3 = [q[0] + R[0] * z, block.block.at[1] + block.block.size[1] + 0.034, q[1] + R[2] * z];
      a.hand(h, off, off + 4, grip, { ease: 'inOut', elbow: [0.5, -0.3, -0.9] }).hand(h, H + 1, H + 6, { right: side(h) * 0.4, up: 0.5, forward: 0.1 }, { ease: 'out' }).hand(h, land - 2, land + 3, { right: side(h) * 0.26, up: 0.3, forward: 0.26 });
      a.foot(h, off, off + T * 0.6, a.legAt(h, 0.1, -0.24 * k, 0.02, [0, -0.6, 0.6]), { ease: 'inOut', knee: [0.35, 0.7, 1] });
      const toe = norm(add(mul(d, 0.25), [0, 1, 0]));
      a.foot(h, off + T * 0.6, H, soles(a, h, c.at, d, toe), { ease: 'in', knee: [0.2, 1, 0.4] }).foot(h, H, H + 2, soles(a, h, add(c.at, mul(d, c.missed ? 0.16 : 0.05)), d, toe), { ease: 'out', knee: [0.2, 1, 0.4] });
      const x = on(down, d, h === 'front' ? 0.15 : -0.13); const w = (a.side(h) === 'R' ? 1 : -1) * 0.12;
      a.foot(h, H + 2, land + (h === 'front' ? 0 : 1), a.stand(x[0] + R[0] * w, x[1] + R[2] * w, yaw, 0), { ease: 'inOut' });
    }
    a.pulse('h', land, -0.08, 2, 1, 6);
    a.go(land, land + 0.01, [down[0], down[2]], 'linear').key('h', land, land + 0.01, a.build.hip * 0.66, 'linear');
    guard(a, land + 3, land + 13);
    plant(a, land + 4, 9, { at: [down[0], down[2]], yaw });
    return { at: add(c.at, mul(R, (a.side('front') === 'R' ? 1 : -1) * 0.06)), end: comesDown(a, land, land + 11, c.rank), hits: [{ frame: off + 3, at: a.handAt(off + 3, 'front'), dir: [0, -1, 0], power: 0.25, kind: 'step', by: a.name }] };
  },
});
const lerp3a = (a: Vec3, b: Vec3, w: number): Vec3 => [lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)];

/** He ducks, and that was wrong: two hands on his back, and the other one is over him. `!!` pushes him flat on his face. */
defineMove('over his back', {
  styles: ['parkour'], words: ['vaults over his back', 'jumps over his back', 'over him'], kind: 'slam', holds: true, distance: 0.4, start: [1.75, 9], runUp: (m) => Math.max(0, runTime(m - 0.4) - 11), frames: { wind: 11, recover: 16 }, zone: 'body', direction: [0, -0.7, -0.6], power: 0.55, needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['stagger'], avoid: ['sidestep', 'roll'] },
  contact: (a, b, h) => add(b.rootAt(h), add(mul(dirTo(a, b, h), -0.3), [0, 0.8 * sizeOf(b), 0])),
  perform: (a, b, t, c): Performed => {
    const H = c.hit;
    const d = c.dir;
    const kb = sizeOf(b);
    const p = a.rootAt(t);
    const r = b.rootAt(H);
    const far = flatDist(p, r);
    // He bends under it in time.
    const q = Math.max(b.start, H - 11);
    b.cut(q);
    b.face('shock', q, 1);
    const yb = near(b.value('yaw', q), yawOf(mul(d, -1)));
    b.key('yaw', q, q + 5, yb).key('alive', q, q + 2, 0).set(q, H - 2, { lean: 1.22, h: b.build.hip * 0.84, hip: 0, twist: 0, sway: 0, look: 0, neckF: 0.7 }, 'out');
    for (const h of HALVES) b.hand(h, q, H - 3, { right: side(h) * 0.2, up: 0.56, forward: 0.16 }, { ease: 'out', elbow: [1, 0.2, 0.3] });
    plant(b, q, 8, { at: [r[0], r[2]], yaw: yb, wide: 1.3 });
    const back = (f: number, u = 0.62): Vec3 => { const z = b.bones(f); return add(add(z.hips, mul(z.trunk.u, b.build.torso * u)), mul(z.trunk.f, -(b.build.depth * 0.95 + 0.03))); };
    const top = back(H)[1] - a.actor.groundAt(r[0], r[2]);
    const o: Over = { near: far - 0.95 * kb, far: far + 0.16 * kb, top };
    const go = Math.max(0, o.near - OFF * sizeOf(a));
    // The hands arrive on the frame of the hit.
    let off = Math.max(t, H - 6);
    let v = { touch: H, leave: H + 3, land: H + 10, at: [0, 0] as Spot, hands: {} as Record<Half, Vec3> };
    const undo = a.mark();
    // Said once: the side in front may change later, the hands may not.
    const mine = a.m;
    const R = rightOfDir(d);
    for (let i = 0; i < 4; i++) {
      if (off > t + 2) run(a, t, on(p, d, go), { flying: rushes(a, t), frames: off - t, arms: armsFor(a) });
      const s = flatDist(p, a.rootAt(off));
      v = vault(a, off, d, { near: o.near - s, far: o.far - s, top }, { at: (h, f) => add(back(f), mul(R, side(h) * mine * 0.1)) });
      const late = Math.round(v.touch - H);
      if (Math.abs(late) < 1 || i === 3) break;
      off = Math.max(t, off - late);
      undo();
    }
    changedSides(a, b);
    // The weight goes through his knees; then he is pushed the other way.
    b.pulse('h', H - 1, -0.09, 3, 1, 6, 'inOut');
    const hard = c.power >= 0.85;
    const w = Math.round(Math.max(H + 3, v.leave));
    const f1 = mul(d, -1);
    let free: number;
    const hits: Hit[] = [dust(a, v.land)];
    if (hard) {
      b.face(OUCH, w + 6, 1.4);
      b.key('flip', w, w + 9, Math.PI / 2, 'in').set(w, w + 9, { lean: 0, neckF: 0, look: 0 }).key('h', w, w + 9, lies(b), 'in').go(w, w + 11, on(r, f1, 0.55), 'out');
      lieFlat(b, w + 3, w + 10, false);
      b.down = true;
      hits.push({ frame: w + 9, at: add(b.rootAt(w + 9), [0, 0.02, 0]), dir: [f1[0], -1, f1[2]], power: 0.55, kind: 'fall', by: a.name, on: b.name });
      free = w + 16;
    } else {
      // Three small steps after his own nose, then he straightens and looks round.
      const e = on(r, f1, 0.62);
      b.go(w, w + 15, e, 'out').set(w, w + 6, { lean: 0.95, h: b.build.hip * 0.86 }).set(w + 8, w + 17, { lean: 0.1, neckF: 0, h: b.build.hip - 0.04 });
      const seq: [Half, number, number][] = [['back', 0, 0.42], ['front', 4, 0.7], ['back', 9, 0.6]];
      for (const [h, s, x] of seq) { const z = (b.side(h) === 'R' ? 1 : -1) * 0.1; const g = on(r, f1, x); b.step(h, w + s, w + s + 6, [g[0] - Math.cos(yb) * z, g[1] + Math.sin(yb) * z], yb, { height: 0.07 }); }
      for (const h of HALVES) b.hand(h, w, w + 6, { right: side(h) * 0.44, up: 0.5, forward: 0.24 }, { ease: 'out' });
      b.pulse('headYaw', w + 14, 0.9, 5, 4, 5, 'inOut').pulse('headYaw', w + 27, -0.9, 5, 3, 5, 'inOut');
      b.face('worried', w + 12, 0.4);
      guard(b, w + 20, w + 32);
      free = w + 30;
    }
    for (const f of [a, b]) f.key('solid', H - 4, H, 0);
    const pressed = a.look(H).armL.end;
    const end = rushOn(a, v.land, d);
    return { at: pressed, end, free, hits };
  },
});
defineMove('slide kick', {
  styles: ['parkour', 'ninjutsu'], words: ['sliding kick', 'slides into the legs', 'sliding tackle', 'slides and kicks'], kind: 'kick', distance: 0.74, start: [2.0, 9], runUp: (m) => Math.max(0, runTime(m - 1.9) - 0), frames: { wind: 11, recover: 22 }, zone: 'legs', direction: [0.3, 0.1, 1], power: 0.6, needs: 0.17, asWritten: true, often: 0,
  answers: { hit: ['trip'], avoid: ['hop', 'sidestep', 'flips away'] },
  contact: (_a, b, h) => add(legSpot(b, h, 'front', 0.08), [0, 0.05, 0]),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const d = c.dir;
    const k = sizeOf(a);
    const s = openSide(a, d);
    const T = 14;
    const ts = H - 10 > t + 3 ? H - 10 : t;
    const p = a.rootAt(t);
    // A little beside him, so that the leg and not the body meets him.
    const hip = add(add([c.at[0], 0, c.at[2]], mul(d, -a.build.leg * 1.97)), mul(rightOfDir(d), 0.16 * s));
    const u = (H - ts) / (5 + T + 6);
    const share = slid(u);
    const D = ts === t ? flatDist(p, hip) / share : (c.missed ? 2.9 : 2.0) * k;
    const first = D * share;
    const start = add(hip, mul(d, -first));
    if (ts > t + 3) run(a, t, [start[0], start[2]], { flying: rushes(a, t), frames: ts - t, arms: armsFor(a) });
    // It ends at his legs: a short brake, and a little back while he gets up, or the other one would fall on him.
    const v = first / Math.max(1, H - ts);
    const way = (f: number) => (f <= H ? v * (f - ts) : first + 0.16 * smooth((f - H) / 5) - 0.42 * smooth((f - H - 6) / 9));
    const q = slide(a, ts, d, c.missed ? { dist: D, frames: T } : { frames: T, way });
    // The straight leg finds the ankle exactly on the frame.
    const lead: Half = 'back';
    const toe = norm(add(mul(d, 0.5), [0, 0.86, 0]));
    a.foot(lead, H - 4, H, { p: add(c.at, mul(toe, a.build.foot * 0.4)), d: toe, g: 0 }, { ease: 'in', knee: [0.1, 1, 0.2] });
    if (!c.missed) a.foot(lead, H, H + 5, (f) => { const z = a.bones(f); const x = add(z.hips, add(mul(d, a.build.leg * 1.9), mul(rightOfDir(d), -0.1 * s))); return { p: [x[0], a.actor.groundAt(x[0], x[2]) + 0.16, x[2]], d: toe, g: 0 }; }, { ease: 'out', knee: [0.1, 1, 0.2] });
    else a.foot(lead, H, H + 3, (f) => { const z = a.bones(f); const x = add(z.hips, mul(d, a.build.leg * 1.95)); return { p: [x[0], a.actor.groundAt(x[0], x[2]) + 0.12, x[2]], d: toe, g: 0 }; }, { ease: 'out', knee: [0.1, 1, 0.2] });
    // The slide has written its own way up after that.
    const at = on(q.at, d, 0);
    const yaw = near(a.value('yaw', q.rise), yawOf(d));
    for (const h of HALVES) { const x = on(at, d, h === 'front' ? 0.14 * k : -0.18 * k); const z = (a.side(h) === 'R' ? 1 : -1) * 0.09 * k; a.foot(h, h === 'front' ? q.rise - 1.5 : q.rise + 0.5, q.up + (h === 'front' ? -1 : 1), a.stand(x[0] - Math.cos(yaw) * z, x[1] + Math.sin(yaw) * z, yaw, h === 'front' ? 0 : 0.6), { ease: 'inOut' }); }
    const hits: Hit[] = [dust(a, q.down, 0.3), dust(a, q.down + 6, 0.25)];
    if (c.missed) { changedSides(a, b); return { at: c.at, end: rushOn(a, q.up, d), hits }; }
    guard(a, q.up + 1, q.up + 11);
    plant(a, q.up + 2, 9, { at, yaw });
    return { at: c.at, end: q.up + 9, hits };
  },
});
/** Frames and metres of a wall run before a kick. */
const onWall = (m: number) => { const steps = m > 5.2 ? 3 : 2; const frames = 4.5 + 5.4 * steps; const speed = clamp((m - 1.75) / (frames + 6), 0.1, 0.145); const before = Math.max(0.75, m - frames * speed - 0.95); return { steps, frames, speed, before, run: runTime(before) }; };
defineMove('wall run kick', {
  styles: ['parkour', 'ninjutsu'], words: ['kicks from the wall', 'runs along the wall and kicks', 'kick from the wall run'], kind: 'kick', distance: 0.8, start: [3.2, 11], runUp: (m, a) => { if (a.foe && !alongWall(a, a.free, dirTo(a, a.foe, a.free))) return plainRun(m, 9); const w = onWall(m); return Math.round(w.run + w.frames); }, frames: { wind: 9, recover: 20 }, zone: 'head', direction: [0, -0.15, 1], power: 0.95, part: 'end', needs: 0.5, asWritten: true, often: 0,
  answers: { hit: ['fly', 'down', 'fly', 'fly far'], avoid: ['roll', 'duck', 'sidestep'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, -0.05, 0.025),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const w = alongWall(a, t, c.dir);
    if (!w) { missing(a, t, 'wall run kick', 'no wall within 4 m beside the way. Give it with place: { walls: [{ at, facing }] }. He leaps from the ground instead.'); return plainKick(a, b, t, c); }
    const k = sizeOf(a);
    const p = a.rootAt(t);
    const r = b.rootAt(H);
    const plan = onWall(dotFlat(sub(r, p), w.way));
    const q = wallRun(a, t, w.w, w.way, { steps: plan.steps, before: plan.before, speed: plan.speed, frames: plan.run });
    const off = q.off;
    // Off the wall with the body turning over the room, one leg long.
    const from = q.hips;
    const d = norm([c.at[0] - from[0], 0, c.at[2] - from[2]]);
    const yaw = near(a.value('yaw', off), yawOf(d));
    const leg = a.build.leg * 2.03;
    const hipAt = add(add(c.at, mul(d, -leg * 0.97)), [0, -0.17 * k, 0]);
    const land = H + 10;
    const down = add(r, mul(d, c.missed ? 0.35 : -0.34));
    const y1 = a.actor.groundAt(down[0], down[2]) + a.build.hip * 0.6;
    a.key('yaw', off, H - 3, yaw).key('tilt', off, H - 2, 0).key('look', off, H - 3, 1);
    a.set(off, H - 3, { lean: -0.05, hip: -0.8, twist: 0.3, neckR: 0, sway: 0 }).set(H - 3, H, { lean: -0.5, hip: -1.3 }, 'in');
    hipsTo(a, off, off + 0.01, (f) => {
      if (f <= H) { const u = part(f, off, H); const x = lerp3a(from, hipAt, u); return [x[0], x[1] + 0.32 * u * (1 - u), x[2]]; }
      const u = part(f, H, land); return [lerp(hipAt[0], down[0], u), lerp(hipAt[1], y1, u * u * 0.6 + u * 0.4), lerp(hipAt[2], down[2], u)];
    });
    const R = rightOfDir(d);
    const toe = norm(add(mul(d, 0.15), add([0, 0.5, 0], mul(R, 0.85 * a.m))));
    const kick = (x: Vec3): FootAt => ({ p: add(x, mul(toe, a.build.foot * 0.5)), d: toe, g: 0 });
    a.foot('front', off, H - 3, a.legAt('front', 0.06, -0.12 * k, 0.28 * k, [0, -0.3, 1]), { knee: [0.6, 1, 0.5] }).foot('front', H - 3, H, kick(c.at), { ease: 'in', knee: [1, 0.5, 0.4] }).foot('front', H, H + 2, kick(add(c.at, mul(d, c.missed ? 0.2 : 0.03))), { knee: [1, 0.5, 0.4] });
    a.foot('back', off, off + 6, a.legAt('back', 0.05, -0.24 * k, -0.1 * k, [0, -1, -0.4]), { knee: [0.3, 0, 1] });
    a.hand('front', off, off + 6, { right: -0.28, up: 0.3, forward: 0.24 }, { ease: 'out' }).hand('back', off, off + 6, { right: 0.46, up: 0.52, forward: -0.08 }, { ease: 'out', elbow: [1, 0, -0.5] });
    a.set(H + 2, land - 2, { hip: -0.2, lean: 0.35, twist: 0 });
    for (const h of HALVES) { const x = on(down, d, h === 'front' ? 0.17 : -0.15); const z = (a.side(h) === 'R' ? 1 : -1) * 0.13; a.foot(h, H + 2, land + (h === 'front' ? 0 : 1), a.stand(x[0] + R[0] * z, x[1] + R[2] * z, yaw, 0), { ease: 'inOut' }); }
    a.go(land, land + 0.01, [down[0], down[2]], 'linear').key('h', land, land + 0.01, a.build.hip * 0.6, 'linear').pulse('h', land, -0.07, 2, 1, 6);
    guard(a, land + 4, land + 14);
    plant(a, land + 5, 9, { at: [down[0], down[2]], yaw });
    return { at: c.at, end: comesDown(a, land, land + 12, c.rank), hits: [...q.steps, dust(a, land, 0.3)] };
  },
});

/** Over the bent back of somebody who comes flying in low: hands on his back, legs apart, and he runs on into nothing. */
defineAnswer('leapfrogs', { avoids: true, own: true, time: 12, needs: 0.33, words: ['jumps over him', 'vaults over him', 'leaps over his back'], against: (m) => m.name === 'tackle' || (m.kind === 'slam' && !m.holds), perform: (b, a, hit) => {
  const h = hit.frame;
  const t = Math.max(h - 12, b.start);
  b.cut(t);
  const k = sizeOf(b);
  const up = t + 4;
  const F = 20;
  const h0 = b.build.hip;
  b.key('alive', t, t + 2, 0).set(t, up, { h: h0 - 0.2, lean: 0.4, hip: 0, twist: 0 }, 'out').set(up, up + 5, { lean: 0.95, neckF: -0.2 }, 'out').set(up + 11, up + F, { lean: 0.35, neckF: 0 });
  b.key('h', up, up + 0.01, (f) => { const x = clamp(f - up, 0, F); return lerp(h0 - 0.2, h0 - 0.2, x / F) + 0.0066 * k * x * (F - x); }, 'linear');
  const p = b.rootAt(t);
  const d = mul(dirTo(a, b, h), -1);
  const mine = a.m;
  // Over him and past him: the other one stops where he has stood.
  const far = 1.15 * (0.5 + 0.5 * sizeOf(a));
  b.go(up, up + F, on(p, d, far), 'linear');
  for (const q of HALVES) {
    const back = (f: number): Vec3 => { const z = a.bones(f); return add(add(z.hips, mul(z.trunk.u, a.build.torso * 0.5)), add(mul(z.trunk.f, -(a.build.depth + 0.03)), mul(z.trunk.r, side(q) * mine * -0.08))); };
    b.hand(q, t, up, { right: side(q) * 0.3, up: 0.6, forward: 0.2 }).hand(q, h - 2, h + 1, (f) => { const x = back(f); const s = b.shoulder(f, q); const v = sub(x, s); const l = Math.hypot(...v); return l > b.reach ? add(s, mul(v, b.reach / l)) : x; }, { ease: 'inOut', elbow: [1, 0, -0.2] }).hand(q, h + 5, h + 10, { right: side(q) * 0.44, up: 0.56, forward: 0.06 }, { ease: 'out' });
    b.foot(q, up, up + 6, b.legAt(q, 0.42 * k, -0.34 * k, 0.12, [0.6, -0.2, 0.8]), { ease: 'out', knee: [1, 0.3, 0.5] });
    const x = on(on(p, d, far), d, q === 'front' ? 0.12 : -0.12); const yaw = b.value('yaw', t); const s = (b.side(q) === 'R' ? 1 : -1) * 0.12;
    b.foot(q, up + 9, up + F, b.stand(x[0] - Math.cos(yaw) * s, x[1] + Math.sin(yaw) * s, yaw, 0), { ease: 'in' });
  }
  b.pulse('h', up + F, -0.1, 2, 1, 7);
  b.key('solid', t, up, 0).key('solid', up + F, up + F + 4, 1);
  b.face('smug', h + 4, 0.4);
  changedSides(a, b);
  guard(b, up + F + 2, up + F + 12);
  return { free: up + F + 8 };
} });
defineArt('parkour', {
  words: ['free running', 'freerunning', 'traceur', 'chase fighter'],
  about: 'No blow without a run, and none without the place: over tables, along walls, through legs, and on',
  stance: 'parkour',
  moves: { 'vault kick': 1.5, 'over his back': 1.5, 'slide kick': 2, 'wall run kick': 1.5, 'rolls in and rises': 1.2, 'flying kick': 1, 'wall kick': 0.6, 'front kick': 1.2, push: 1.5, sweep: 0.8, 'side kick': 0.8, elbow: 0.5 },
  answers: { 'slides under': 2.5, leapfrogs: 3, 'flips away': 2, roll: 2.5, sidestep: 2, duck: 2, hop: 2, back: 1.5, block: 0.3, parry: 0.5, catch: 0.1 },
  combos: [['push', 'front kick'], ['over his back', 'slide kick'], ['slide kick', 'rolls in and rises'], ['push', 'side kick'], ['front kick', 'sweep']],
  finishes: ['vault kick', 'wall run kick', 'flying kick', 'slide kick'],
  distance: 2.0, rest: [4, 14], circles: 0.9,
  acts: { opens: ['looks for a way'], between: ['circles', 'looks for a way', 'cartwheels', 'backs off'], teases: ['looks for a way'], wins: ['waves him goodbye'] },
  weak: { near: 1.4, throw: 1.4, body: 1.2, far: 0.7 },
});
defineAct('looks for a way', { styles: ['parkour'], words: ['looks at the wall', 'looks round for a way', 'measures the wall'], perform: (f, _o, t) => {
  // Not at him: at the place. Then the knees are already bent.
  const p = f.rootAt(t);
  const things: Vec3[] = [...(f.place.walls ?? []).map((w) => add(w.at, [0, 1.6, 0])), ...(f.place.blocks ?? []).map((b) => add(b.at, [0, b.size[1], 0])), ...(f.place.tables ?? []).map((b) => add(b.at, [0, b.height, 0]))].sort((a, b) => Math.hypot(a[0] - p[0], a[2] - p[2]) - Math.hypot(b[0] - p[0], b[2] - p[2]));
  const yaw = f.value('yaw', t);
  const q = things[0];
  const turnTo = q ? clamp(near(0, Math.atan2(q[0] - p[0], q[2] - p[2]) - yaw), -1.2, 1.2) : 0.8 * f.m;
  f.pulse('headYaw', t + 1, turnTo * f.m, 5, 9, 5, 'inOut').pulse('headPitch', t + 1, q ? -0.18 : 0, 5, 9, 5, 'inOut').pulse('twist', t + 2, clamp(turnTo, -0.4, 0.4) * f.m, 6, 8, 6, 'inOut');
  f.pulse('h', t + 13, -0.09, 5, 2, 6, 'inOut').nudge('front', t + 2, [0, 0.1, 0.05], 5, 6, 6);
  f.face('smug', t + 12, 0.3);
  return t + 24;
} });
defineAct('waves him goodbye', { styles: ['parkour'], words: ['waves goodbye', 'waves', 'waves from above'], perform: (f, _o, t) => {
  f.face('happy', t + 2, 0.8);
  f.set(t, t + 9, { lean: -0.04, hip: 0, twist: 0, h: f.build.hip - 0.02, alive: 0.2 });
  plant(f, t, 9, { wide: 0.9 });
  f.hand('back', t, t + 9, (q) => { const c = f.bones(q); const w = Math.sin((q - t) * 0.62); return add(add(c.hips, mul(c.trunk.u, 0.82 - 0.03 * Math.abs(w))), add(mul(c.trunk.r, (0.3 + 0.1 * w) * f.mAt(q)), mul(c.trunk.f, 0.12))); }, { ease: 'out', elbow: [1, -0.5, 0] });
  f.hand('front', t, t + 9, { right: -0.2, up: 0.02, forward: 0.05 });
  return t + 44;
} });
