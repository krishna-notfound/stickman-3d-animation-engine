/** What somebody does with the weapon that was just taken: he could, and he does not. Each one is a beat of its own. */
import { add, mul, norm, sub, type Vec3 } from '../../math.ts';
import { snapHead } from '../answers.ts';
import { defineAct, type Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { guard } from '../stances.ts';
import { plant, shuffle } from '../steps.ts';
import { dirTo } from '../strikes.ts';
import { stuckAt } from './acts.ts';
import { inHand, stanceWith } from './arm.ts';
import { square } from './space.ts';
import type { Tool } from './tool.ts';
import { owns } from './ways.ts';

const need = (f: Fighter, t: number, what: string): Tool => { const w = inHand(f, t); if (!w) throw new Error(`"${f.name} ${what}" at frame ${Math.round(t)}: ${f.name} has nothing in the hand.`); return w; };
/** The hand is empty now, and he stands like it. */
const empty = (f: Fighter, t: number): void => { f.stance = stanceWith(f, t); guard(f, t + 6, t + 17); };

defineAct('hands it back', { words: ['gives it back', 'gives the sword back', 'returns the sword', 'gives him the sword back', 'hands him the weapon'], perform: (f, o, t) => {
  const tool = need(f, t, 'hands it back');
  const d = dirTo(f, o, t);
  const [here, there] = [f.rootAt(t), o.rootAt(t)];
  const D = Math.hypot(there[0] - here[0], there[2] - here[2]);
  const come = Math.max(0, D - 1.02);
  const at = t + 16;
  shuffle(f, t, [here[0] + d[0] * Math.min(come, 0.6), here[2] + d[2] * Math.min(come, 0.6)], 14);
  if (come > 0.6) shuffle(o, t + 2, [there[0] - d[0] * (come - 0.6), there[2] - d[2] * (come - 0.6)], 14);
  tool.both(t, t + 3, 0);
  // The grip first: it lies across his palm, and the point looks at himself.
  const mid = (q: number): Vec3 => { const [p, r] = [f.bodyAt(q, 0.66), o.bodyAt(q, 0.66)]; return add(mul(add(p, r), 0.5), [0, 0.02, 0]); };
  const grip = 0.16;
  const y = norm(add(mul(d, -0.92), [0, 0.12, 0]));
  tool.slip(t + 2, t + 9, grip);
  tool.turn(t, at - 4, () => ({ y, x: [0, 1, 0] }));
  f.hand(tool.hand, t, at - 3, (q) => add(mid(q), mul(y, grip * 0.5)), { elbow: [0.7, -0.7, 0] });
  f.set(t, at, { lean: 0.14, h: f.build.hip - 0.03, hip: 0, twist: 0, alive: 0 }).face('smug', t + 4, 0.3);
  o.face('shock', t + 8, 1).key('alive', t, t + 4, 0);
  const his = o.side('back');
  tool.seize(o, his, at + 6, at + 14, 0, { reach: 9 });
  tool.pass(at + 14, his, o);
  owns(o, tool);
  o.stance = stanceWith(o, at + 14);
  o.hand(his, at + 16, at + 26, { right: 0.24 * tool.k * o.m, up: 0.3, forward: 0.28 });
  guard(o, at + 24, at + 35); o.face('worried', at + 18, 0);
  // An open hand, a small nod, and a step back.
  f.pulse('headPitch', at + 15, 0.22, 5, 4, 7, 'inOut');
  empty(f, at + 15);
  const p = f.rootAt(at + 16); shuffle(f, at + 18, [p[0] - d[0] * 0.4, p[2] - d[2] * 0.4], 12);
  o.free = Math.max(o.free, at + 30);
  return at + 30;
} });
defineAct('throws it away', { words: ['throws the sword away', 'throws the knife away', 'tosses it aside', 'needs no weapon'], perform: (f, _o, t) => {
  const tool = need(f, t, 'throws it away');
  const k = tool.k * f.m; const go = t + 13; const v = f.view;
  tool.both(t, t + 2, 0);
  f.set(t, t + 8, { lean: -0.04, hip: -0.1, twist: 0.1, h: f.build.hip - 0.02, alive: 0 }).face('bored', t + 2, 0.3);
  // A look at it, and away over the shoulder.
  f.hand(tool.hand, t, t + 7, { right: 0.2 * k, up: 0.36, forward: 0.32 }).hand(tool.hand, t + 9, go, { right: 0.36 * k, up: 0.62, forward: -0.1 }, { ease: 'in' });
  f.pulse('headPitch', t, 0.2, 5, 4, 5, 'inOut');
  const p = f.rootAt(t); const back = mul(f.bones(t).body.f, -1);
  const at: [number, number] = [p[0] + back[0] * 1.5 + v[0] * 0.3, p[2] + back[2] * 1.5 + v[2] * 0.3];
  const way = norm([back[0], 0, back[2]]); const g = f.actor.groundAt(at[0], at[1]);
  const lie = { at: sub([at[0], g + 0.025, at[1]], mul(way, tool.long * 0.35)), y: way, x: norm(square([0, 1, 0], way)) };
  tool.fly(go, go + 22, tool.weapon.blunt || tool.long < 0.5 ? lie : stuckAt(f, at, tool, way), { turns: 1, stuck: !tool.weapon.blunt && tool.long >= 0.5, lift: 1, aside: mul(v, 0.3) });
  f.hand(tool.hand, go, go + 7, { right: 0.24 * k, up: 0.3, forward: 0.3 }, { ease: 'out' });
  empty(f, go + 2);
  return go + 16;
} });
defineAct('strikes with the flat side', { words: ['flat side', 'slaps him with the blade', 'taps him with the sword'], perform: (f, o, t) => {
  const tool = need(f, t, 'strikes with the flat side');
  const h = t + 15; const d = dirTo(f, o, t); const [p, q] = [f.rootAt(t), o.rootAt(t)];
  const D = Math.hypot(q[0] - p[0], q[2] - p[2]); const want = 0.42 * (f.build.arm / 0.265) + tool.long * 0.72 + o.build.head;
  if (Math.abs(D - want) > 0.08) shuffle(f, t, [p[0] + d[0] * (D - want), p[2] + d[2] * (D - want)], 11);
  // Down on the hat, with the wide side of the steel, not with the edge.
  const top = add(o.headAt(h), [0, o.build.head * (o.build.headTall ?? 1) + tool.thick + 0.004, 0]);
  const y = norm(add(d, [0, 0.04, 0])); const flat = norm(square(f.bones(h).body.r, y));
  const H = sub(top, mul(y, tool.long * 0.78));
  tool.both(t, t + 2, 0);
  f.hand(tool.hand, t, h - 5, { right: 0.18 * tool.k * f.m, up: 0.82, forward: 0.1 }, { ease: 'out' }).hand(tool.hand, h - 4, h, H, { ease: 'in' }).hand(tool.hand, h + 1, h + 6, add(H, [0, 0.12, 0]), { ease: 'out' });
  tool.turn(t, h - 5, { y: [0, 0.85, -0.35] }).turn(h - 4, h, () => ({ y, x: flat }), 'in');
  f.set(h - 4, h, { lean: 0.2 }, 'in').face('smug', h + 2, 0.4);
  const hit: Hit = { frame: h, at: top, dir: [0, -1, 0], power: 0.3, kind: 'slam', by: f.name, on: o.name };
  if (!o.down) { o.cut(h); snapHead(o, h, [d[0] * 0.3, -0.9, d[2] * 0.3], 0.5, 2); o.pulse('h', h, -0.08, 2, 2, 8).pulse('squash', h, -0.07, 1, 1, 6); o.face('ouch', h, 1.4).face('worried', h + 12, 0); guard(o, h + 10, h + 20); o.free = Math.max(o.free, h + 20); }
  guard(f, h + 9, h + 20); plant(f, h + 9, 10);
  return { end: h + 18, hits: [hit] };
} });
