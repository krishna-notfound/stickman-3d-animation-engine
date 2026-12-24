/** What flies: arrows, thrown spears and knives. They stick in shields and in the ground, are cut out of the air, and never hit anybody. */
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { defineMove, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { cross, turnAbout, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, shuffle, spot } from '../steps.ts';
import { dirTo, headSpot, bodySpot } from '../strikes.ts';
import { armsOf, inHand, shieldOf, stanceWith } from './arm.ts';
import { square, type Spot } from './space.ts';
import { Tool } from './tool.ts';

export interface Missile { tool: Tool; hit: number; at: Vec3; dir: Vec3; land: number }
/** What somebody has thrown or shot, on its way to arrive on this frame. */
export const missileOf = (a: Fighter, h: number): Missile | undefined => { const m = a.gear.missile as Missile | undefined; return m && Math.abs(m.hit - h) < 1.5 ? m : undefined; };

/** A light fall, so that an arrow drops a little on its way, and more behind it. */
const FALL = 0.0042;
/** From `from` at frame `t0` through `at` on frame `hit`, and on until it is in the ground. */
export function throwThrough(f: Fighter, tool: Tool, t0: number, from: Vec3, hit: number, at: Vec3, o: { turns?: number; fall?: number } = {}): Missile {
  const T = hit - t0;
  const g = o.fall ?? FALL;
  const v: Vec3 = [(at[0] - from[0]) / T, (at[1] - from[1]) / T + (g * T) / 2, (at[2] - from[2]) / T];
  const p = (t: number): Vec3 => { const q = t - t0; return [from[0] + v[0] * q, from[1] + v[1] * q - (g * q * q) / 2, from[2] + v[2] * q]; };
  const way = (t: number): Vec3 => norm([v[0], v[1] - g * (t - t0), v[2]]);
  let land = hit;
  while (land < hit + 90 && p(land)[1] > f.actor.groundAt(p(land)[0], p(land)[2]) + 0.02) land++;
  const axis = norm(cross([0, 1, 0], way(t0)));
  // A knife turns, an arrow and a spear fly with the point ahead.
  const n = o.turns ?? 0;
  const c = tool.long * 0.98;
  const place = (t: number): Spot => {
    const q = Math.min(t, land);
    const y = n ? turnAbout(way(q), axis, (1 - (q - t0) / (land - t0)) * Math.PI * 2 * -n) : way(q);
    const tip = p(q);
    return { at: sub(tip, mul(y, q >= land ? c - 0.09 : n ? lerp(tool.long * 0.4, c, clamp((q - land + 4) / 4, 0, 1)) : c)), y, x: norm(cross(y, axis)) };
  };
  tool.follow(t0, place);
  const stuck = place(land);
  tool.lay(land, stuck, true);
  const m: Missile = { tool, hit, at, dir: way(hit), land };
  f.gear.missile = m;
  return m;
}

/** The shield takes it, or the blade knocks it out of the air. */
export function stopMissile(b: Fighter, a: Fighter, hit: Hit, m: Missile, how: 'parry' | 'block'): Performed | null {
  const h = hit.frame;
  const t = Math.max(h - 9, b.start);
  const sh = shieldOf(b, h);
  const mine = inHand(b, h);
  if (!sh && !mine) return null;
  const back = mul(m.dir, -1);
  const size = b.build.arm / 0.265;
  b.cut(t);
  b.key('alive', t, t + 2, 0);
  b.face('effort', t, 0.4);
  if (sh && (how === 'block' || !mine)) {
    b.set(t, h - 2, { hip: -0.45, twist: 0, lean: 0.12, h: b.build.hip - 0.15 }, 'out');
    const H = add(m.at, mul(back, -0.12));
    const d = sub(H, b.shoulder(h, sh.hand));
    const over = Math.hypot(...d) - 0.48 * size;
    if (over > 0.01) { const p = b.rootAt(h); shuffle(b, t, [p[0] - m.dir[0] * -over * Math.sign(dot(d, m.dir) || 1) * 1, p[2] - m.dir[2] * -over * Math.sign(dot(d, m.dir) || 1)], h - t, { yaw: b.value('yaw', t), ease: 'out' }); }
    const y = norm(square([0, 1, 0], back));
    b.hand(sh.hand, t, h - 1, H, { ease: 'out', elbow: [0.7, -0.8, -0.1] });
    sh.turn(t, h - 1, () => ({ y, x: cross(y, back) }), 'out');
    b.hand(sh.hand, h, h + 2, add(H, mul(m.dir, 0.05)), { ease: 'out', elbow: [0.7, -0.8, -0.1] });
    // From now on it belongs to the shield.
    const s = sh.at(h);
    const q = m.tool.at(h - 0.001);
    const z = cross(s.x, s.y);
    const rel = (v: Vec3): Vec3 => [dot(v, s.x), dot(v, s.y), dot(v, z)];
    const [o, u, w] = [rel(sub(q.at, s.at)), rel(q.y), rel(q.x)];
    m.tool.follow(h, (f) => { const n = sh.at(f); const c = cross(n.x, n.y); const out = (v: Vec3): Vec3 => add(mul(n.x, v[0]), add(mul(n.y, v[1]), mul(c, v[2]))); const k = 0.1 * Math.exp(-0.3 * (f - h)) * Math.sin((f - h) * 1.7); return { at: add(n.at, out(o)), y: norm(add(out(u), mul(n.y, k))), x: out(w) }; }, true);
    hit.kind = 'block';
  } else {
    const k = mine!.k;
    const R = mul(norm(cross([0, 1, 0], back)), -1 * k);
    b.set(t, h - 1, { hip: 0.1, twist: 0.35, lean: 0.06, h: b.build.hip - 0.12 }, 'in');
    // A short cut across the way of it: the middle of the blade is there on the frame.
    const y = norm(add([0, 0.86, 0], add(mul(back, 0.4), mul(R, -0.15))));
    const N = norm(cross(y, mul(R, -1)));
    const H = sub(m.at, mul(y, mine!.long * 0.5));
    const d = sub(H, b.shoulder(h, mine!.hand));
    const over = Math.hypot(...d) - 0.48 * size;
    if (over > 0.01) { const p = b.rootAt(h); const f = norm([d[0], 0, d[2]]); shuffle(b, t, [p[0] + f[0] * over * 1.1, p[2] + f[2] * over * 1.1], h - t, { yaw: b.value('yaw', t), ease: 'out' }); }
    const angle = (f: number) => (f < h ? -1.5 * (1 - clamp((f - h + 3) / 3, 0, 1)) : 0.9 * (1 - (1 - clamp((f - h) / 5, 0, 1)) ** 2));
    const way = (f: number) => ({ y: turnAbout(y, N, angle(f)), x: turnAbout(mul(R, -1), N, angle(f)) });
    b.hand(mine!.hand, t, h - 3, add(H, mul(R, 0.16)), { ease: 'out', elbow: [0.9, -0.5, -0.2] }).hand(mine!.hand, h - 3, h, H, { ease: 'in', elbow: [0.9, -0.5, -0.2] }).hand(mine!.hand, h, h + 5, add(H, mul(R, -0.22)), { ease: 'out', elbow: [0.9, -0.5, -0.2] });
    mine!.turn(t, h - 3, () => way(h - 3), 'out').turn(h - 3, h - 2.99, way, 'linear');
    // It tumbles away and lies there.
    const P = b.rootAt(h);
    const side = mul(b.view, 0.5);
    const g: [number, number] = [P[0] - m.dir[0] * 0.55 + side[0], P[2] - m.dir[2] * 0.55 + side[2]];
    const yaw = yawOf(m.dir) + 0.9;
    const lie: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    m.tool.fly(h, h + 19, { at: sub([g[0], b.actor.groundAt(g[0], g[1]) + 0.02, g[1]], mul(lie, m.tool.long * 0.4)), y: lie, x: [0, 1, 0] }, { turns: 1.5 });
    hit.kind = 'clash';
  }
  hit.at = m.at;
  guard(b, h + 8, h + 18);
  b.face('smug', h + 6, 0.3).face('angry', h + 26, 0);
  return { free: h + 12, open: h + 8 };
}
/** They fly past: whoever does not get out of the way is only frightened. */
const PAST = { hit: ['stagger', 'down', 'faint'], avoid: ['block', 'parry', 'duck', 'sidestep', 'back'] };
const goal = (a: Fighter, b: Fighter, h: number, ducks: boolean): Vec3 => { const d = dirTo(a, b, h); return ducks ? headSpot(b, h, d, 0, 0, 0.02) : bodySpot(b, h, d, 0.72, 0.12); };

defineMove('shoot', {
  styles: ['sword'], with: ['bow'], words: ['shoots', 'shoots an arrow', 'fires', 'arrow', 'lets the arrow fly'], distance: 5, frames: { wind: 50, recover: 16 }, zone: 'body', kind: 'shot', direction: [0, 0, 1], power: 0.6, answers: PAST,
  contact: (a, b, h, ans) => { const p = goal(a, b, h, ans?.name === 'duck'); return ans?.avoids ? p : add(headSpot(b, h, dirTo(a, b, h), 0, 0, 0.0), add(mul(b.view, b.build.head + 0.11), [0, 0.05, 0])); },
  misses: (a, b, h, ans) => !(ans.kind && (shieldOf(b, h) || inHand(b, h))),
  perform: (a, b, t, c) => {
    const bow = inHand(a, t);
    if (!bow || bow.weapon.as !== 'bow') throw new Error(`${a.name} has no bow. Give one with weapons: ['bow', ...].`);
    const D = Math.hypot(c.at[0] - a.rootAt(t)[0], c.at[2] - a.rootAt(t)[2]);
    const T = clamp(Math.round(D / 0.52), 3, 14);
    const loose = c.hit - T;
    const k = bow.hand === 'R' ? 1 : -1;
    const draws = bow.hand === 'R' ? 'L' as const : 'R' as const;
    const yaw = a.value('yaw', t) + Math.atan2(Math.sin(yawOf(c.dir) - a.value('yaw', t)), Math.cos(yawOf(c.dir) - a.value('yaw', t)));
    const [quiver, nock, full] = [t + 10, t + 20, t + 34];
    a.key('alive', t, t + 4, 0).key('yaw', t, t + 9, yaw);
    a.set(t, t + 14, { hip: -0.95, twist: -0.25, lean: -0.02, h: a.build.hip - 0.03, sway: 0 });
    plant(a, t, 10, { yaw, wide: 1.25 });
    // The arm with the bow goes up slowly to the line, and stays there.
    const size = a.build.arm / 0.265;
    const aimAt = (f: number): Vec3 => add(a.shoulder(f, bow.hand), mul(aim, 0.475 * size));
    const s0 = add(a.shoulder(full, bow.hand), mul(c.dir, 0.475 * size));
    const way0 = sub(c.at, s0);
    const aim = norm([way0[0] / T, way0[1] / T + (FALL * T) / 2, way0[2] / T]);
    a.hand(bow.hand, t, t + 14, (f) => add(a.shoulder(f, bow.hand), add(mul(c.dir, 0.36 * size), [0, -0.22, 0])), { elbow: [0.6, -0.7, 0] }).hand(bow.hand, nock + 1, full - 3, aimAt, { elbow: [0.7, -0.6, 0] });
    const R = norm(cross([0, 1, 0], aim));
    const up = norm(add(cross(aim, R), mul(R, 0.16 * k)));
    bow.turn(t, t + 14, () => ({ y: norm(add(up, mul(c.dir, 0.5))), x: c.dir })).turn(nock, full - 4, () => ({ y: up, x: aim }));
    // An arrow from the back, onto the string, and back to the cheek.
    const arrow = new Tool(a, 'arrow', { hand: draws, off: true, drawn: true });
    armsOf(a)!.all.push(arrow);
    a.after.pop();
    a.along.pop();
    arrow.hide(-1e5);
    const pull = (f: number) => (f < full - 13 ? 0 : f < loose ? Math.min(1, ((f - full + 13) / 13) ** 0.8) * 1 : 0);
    const old = bow.pull;
    bow.pull = (f) => (f < t ? old(f) : f >= loose && f < loose + 8 ? -0.09 * Math.sin((f - loose) * 2.2) * Math.exp(-(f - loose) * 0.4) : f > c.hit + 10 ? 0 : pull(f));
    const string = (f: number): Vec3 => add(a.handAt(f, bow.hand), mul(bow.planned(f).x, -0.11 - 0.44 * Math.max(0, pull(f))));
    const back = (f: number): Vec3 => { const q = a.bones(f); return add(q.top, add(mul(q.chest.r, 0.2 * -k), add(mul(q.trunk.u, 0.03), mul(q.chest.f, -0.16)))); };
    a.hand(draws, t + 2, quiver, back, { elbow: [1, 0.5, 0.2] });
    a.hand(draws, quiver + 1, nock, (f) => string(f), { elbow: [0.9, 0.1, -0.4], arc: 0.04 });
    const inFist = (f: number): Vec3 => { const p = a.look(f); return (draws === 'L' ? p.armL : p.armR).end; };
    arrow.follow(quiver, (f) => {
      const at = inFist(f);
      const s = bow.at(f);
      const w = clamp((f - quiver - 1) / (nock - quiver - 1), 0, 1);
      const on = norm(sub(add(s.at, mul(s.y, 0.012)), at));
      const y = norm(add(mul([0, 1, 0], 1 - w), mul(w > 0.05 ? on : aim, w * 1.4)));
      return { at, y, x: norm(square([0, 1, 0.01], y)) };
    }, true);
    // Everything is still. Then only the string moves.
    a.pulse('squash', full - 6, 0.03, 8, loose - full, 4, 'inOut');
    const start = arrow.at(loose - 0.001);
    const from = add(start.at, mul(start.y, arrow.long * 0.98));
    const m = throwThrough(a, arrow, loose, from, c.hit, c.at);
    a.gear.missile = m;
    a.hand(draws, loose, loose + 4, (f) => add(a.shoulder(f, draws), add(mul(c.dir, -0.3), [0, 0.1, 0])), { ease: 'out', elbow: [1, 0.1, -0.6] });
    a.hand(bow.hand, loose, loose + 2, (f) => add(aimAt(f), mul(aim, 0.02)), { ease: 'out', elbow: [0.7, -0.6, 0] });
    a.pulse('lean', loose, -0.04, 2, 2, 7);
    guard(a, Math.max(loose + 12, c.hit + 3), Math.max(loose + 24, c.hit + 15));
    const hits: Hit[] = [{ frame: loose, at: from, dir: aim, power: 0.3, kind: 'shot', by: a.name }];
    if (c.missed) hits.push({ frame: m.land, at: add(arrow.tip(m.land + 0.01), [0, 0.09, 0]), dir: m.dir, power: 0.25, kind: 'block', by: a.name });
    return { at: c.at, end: Math.max(loose + 18, c.hit + 9), hits };
  },
});
/** The weapon itself is thrown. Whoever did it has empty hands afterwards. */
defineMove('throw it', {
  styles: ['sword'], with: ['dagger', 'spear', 'mace', 'sword'], words: ['throws it', 'throws the spear', 'throws the knife', 'throws the dagger', 'throws the axe', 'hurls it', 'throws the sword'], distance: 3.6, start: 3.2, frames: { wind: 30, recover: 16 }, zone: 'body', kind: 'shot', direction: [0, 0, 1], power: 0.7, answers: PAST, often: 0,
  contact: (a, b, h, ans) => { const p = goal(a, b, h, ans?.name === 'duck'); return ans?.avoids ? p : add(headSpot(b, h, dirTo(a, b, h), 0, 0, 0.0), add(mul(b.view, b.build.head + 0.14), [0, 0.04, 0])); },
  misses: (a, b, h, ans) => !(ans.kind && (shieldOf(b, h) || inHand(b, h))),
  perform: (a, b, t, c: MoveCall) => {
    const tool = inHand(a, t);
    if (!tool) throw new Error(`${a.name} has nothing to throw at frame ${Math.round(t)}.`);
    const long = tool.weapon.as === 'spear';
    const D = Math.hypot(c.at[0] - a.rootAt(t)[0], c.at[2] - a.rootAt(t)[2]);
    const T = clamp(Math.round(D / 0.36), 4, 16);
    const loose = c.hit - T;
    const k = tool.k * a.m;
    const back = t + (loose - t) * 0.62;
    const yaw = a.value('yaw', t) + Math.atan2(Math.sin(yawOf(c.dir) - a.value('yaw', t)), Math.cos(yawOf(c.dir) - a.value('yaw', t)));
    tool.both(t, t + 3, 0);
    a.key('alive', t, t + 3, 0).key('yaw', t, back, yaw);
    a.set(t, back, { hip: -0.95, twist: -0.45, lean: -0.2, h: a.build.hip - 0.12, shiftF: -0.1 }, 'out').set(loose - 4, loose, { hip: 0.15, twist: 0.5, lean: 0.38, h: a.build.hip - 0.1, shiftF: 0.12 }, 'in');
    a.hand(tool.hand, t, back, { right: 0.34 * k, up: 0.72, forward: -0.22 }, { ease: 'out', elbow: [1, 0.1, -0.3] }).hand(tool.hand, loose - 4, loose, { right: 0.14 * k, up: 0.74, forward: 0.42 }, { ease: 'in', elbow: [0.8, 0, 0.1] }).hand(tool.hand, loose, loose + 6, { right: -0.1 * k, up: 0.16, forward: 0.36 }, { ease: 'out' });
    a.hand(tool.hand === 'L' ? 'R' : 'L', t, back, { right: -0.16 * k, up: 0.5, forward: 0.42 }).hand(tool.hand === 'L' ? 'R' : 'L', loose - 3, loose + 2, { right: -0.34 * k, up: 0.2, forward: -0.1 });
    tool.turn(t, back, long ? () => ({ y: norm(add(c.dir, [0, 0.06, 0])), x: [0, -1, 0] }) : { y: [0.1, 0.6, -0.75], x: [0, 0.75, 0.6] }, 'out');
    tool.turn(loose - 4, loose, () => ({ y: norm(add(c.dir, [0, long ? 0.05 : 0.5, 0])), x: [0, -1, 0] }), 'in');
    const s = spot(a, 'front', add(a.rootAt(t), mul(c.dir, 0.22)), yaw);
    a.go(back, loose, [a.rootAt(t)[0] + c.dir[0] * 0.22, a.rootAt(t)[2] + c.dir[2] * 0.22]);
    a.step('front', back - 2, loose - 1, s.at, s.yaw, { height: 0.08 });
    a.pivot('back', loose - 5, loose, yaw - 0.2 * a.m, 0.9);
    const q = tool.at(loose - 0.001);
    const m = throwThrough(a, tool, loose, add(q.at, mul(q.y, tool.long * (long ? 0.98 : 0.4))), c.hit, c.at, { turns: long ? 0 : Math.max(1, Math.round(T / 7)), fall: 0.006 });
    a.stance = stanceWith(a, loose + 1);
    guard(a, loose + 8, loose + 19);
    plant(a, loose + 9, 10);
    const hits: Hit[] = [{ frame: loose, at: q.at, dir: c.dir, power: 0.3, kind: 'shot', by: a.name }];
    if (c.missed) hits.push({ frame: m.land, at: add(tool.tip(m.land + 0.01), [0, 0.09, 0]), dir: m.dir, power: 0.4, kind: 'block', by: a.name });
    return { at: c.at, end: Math.max(loose + 17, c.hit + 8), hits };
  },
});
