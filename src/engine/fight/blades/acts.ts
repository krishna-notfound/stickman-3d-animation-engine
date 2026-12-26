/** What people do with a weapon between the blows: draw it, turn it, rest it, throw it, find another one, point it at somebody. */
import { add, clamp, dot, forwardOf, lerp, lerp3, mul, norm, rightOf, sub, type Vec3 } from '../../math.ts';
import { answerOf, defineAct, defineAnswer, defineMove, defineStyle, type Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { cross, turnAbout } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, shuffle, travel } from '../steps.ts';
import { dirTo, rightOfDir } from '../strikes.ts';
import { armsOf, inHand, shieldOf, stanceWith, type Arms } from './arm.ts';
import { composeBlades } from './compose.ts';
import { meet, swing } from './cuts.ts';
import { square, type Spot } from './space.ts';
import { Tool } from './tool.ts';
import { weaponOf } from './weapons.ts';
import { coverOf } from './covers.ts';
import { alongIt, carriedWay, gripOn, keeps, pulled, viaOf, type Pull } from '../../carry/gear.ts';
import type { Trunk } from '../../carry/places.ts';

const other = (s: 'L' | 'R') => (s === 'L' ? 'R' : 'L');
/** Take the stance that belongs to what is in the hand now. */
export const takeStance = (f: Fighter, t: number, g?: 'high' | 'low' | 'back'): void => { f.stance = stanceWith(f, t, g); };

/** The same for what hangs on the design (`carry`): it runs out of its own scabbard, on the back, at the hip or in the boot. */
function drawWorn(f: Fighter, t: number, tool: Tool): number {
  const h = tool.place!;
  const main = tool.hand;
  const via = viaOf(h);
  const [grab, free] = [t + 7, t + 13];
  const show = free + (via ? 9 : 7);
  const k = f.side(main) === f.side('back') ? 1 : -1;
  const low = h.place === 'boot';
  const tall = f.build.torso / 0.5;
  const pull: Pull = { grab, free, out: true };
  tool.pulls.push(pull);
  const trunk = (q: number) => ({ ...f.core(q), build: f.build }) as unknown as Trunk;
  const w = (q: number) => (q <= grab ? 0 : pulled(pull, q));
  f.key('alive', t, t + 3, 0);
  f.set(t, grab, low ? { lean: 0.7, h: f.build.hip * 0.6 } : h.place === 'back' ? { lean: 0.08, twist: 0.1 } : { lean: 0.1, twist: 0.25 * k, h: f.build.hip - 0.06 });
  if (coverOf(h.weapon) === 'sheath' && !low && !shieldOf(f, t)) f.hand(other(main), t, grab, (q) => keeps(h, tool.sheathAt(q)), { elbow: [1, -0.3, -0.4] });
  f.hand(main, t, grab, (q) => gripOn(h, f.build, tool.sheathAt(q), 0, trunk(q)), { elbow: h.place === 'back' ? [1, 0.6, 0] : [0.9, -0.2, 0.3] });
  tool.take(grab, main);
  tool.guided.push({ t0: grab, t1: free });
  const blade = (q: number) => alongIt(h, f.actor, tool.sheathAt(q), w(q));
  tool.turn(grab - 0.02, grab - 0.01, blade, 'linear');
  f.hand(main, grab, grab + 0.01, (q) => gripOn(h, f.build, tool.sheathAt(q), w(q), trunk(q)), { ease: 'linear', elbow: [1, 0.5, 0] });
  f.set(grab, free, { lean: 0, twist: -0.12 * k, h: f.build.hip - 0.03 }, 'in');
  // A wide arc, so that everybody has seen it. From the back it goes over the shoulder.
  const R = (v: { right: number; up: number; forward: number }) => ({ right: v.right * k * Math.min(1, tall), up: v.up * tall, forward: v.forward * Math.min(1, tall) });
  if (via) {
    f.hand(main, free, free + 5, R(via.hand), { ease: via.late ? 'in' : 'out', elbow: [1, 0.2, -0.2] });
    const body = (q: number) => f.bones(q).body;
    tool.turn(free, free + 4, carriedWay(f.actor, tool, via.ways.slice(0, 1), free, body), 'in').turn(free + 4, show, carriedWay(f.actor, tool, via.ways, free, body), 'linear');
  } else {
    f.hand(main, free, show, R({ right: 0.36, up: 0.62, forward: 0.2 }), { ease: 'out', elbow: [1, -0.2, -0.3] });
    tool.turn(free, show, { y: [0.45, 0.85, 0.1] }, 'out');
  }
  if (!shieldOf(f, t)) f.hand(other(main), free + 1, show, { right: -0.24 * k, up: 0.14, forward: 0.08 });
  f.face('angry', grab, 0.5);
  takeStance(f, show);
  guard(f, show + 1, show + 12);
  plant(f, show, 11);
  return show + 12;
}
function putAwayWorn(f: Fighter, t: number, tool: Tool): number {
  const h = tool.place!;
  const main = tool.hand;
  const via = viaOf(h);
  const found = t + (via ? 18 : 14);
  const inn = found + 14;
  const k = f.side(main) === f.side('back') ? 1 : -1;
  const tall = f.build.torso / 0.5;
  const low = h.place === 'boot';
  const pull: Pull = { grab: found, free: inn, out: false, slow: true };
  tool.both(t, t + 4, 0);
  tool.pulls.push(pull);
  tool.guided.push({ t0: found, t1: inn });
  const trunk = (q: number) => ({ ...f.core(q), build: f.build }) as unknown as Trunk;
  const w = (q: number) => (q <= found ? 1 : pulled(pull, q));
  const blade = (q: number) => alongIt(h, f.actor, tool.sheathAt(q), w(q));
  f.set(t, found, low ? { lean: 0.7, h: f.build.hip * 0.6, alive: 0 } : { lean: 0.05, twist: 0, hip: -0.1, h: f.build.hip - 0.02, sway: 0, alive: 0 });
  plant(f, t, 12, { wide: 0.8 });
  if (coverOf(h.weapon) === 'sheath' && !low && !shieldOf(f, t)) f.hand(other(main), t, found - 2, (q) => keeps(h, tool.sheathAt(q)), { elbow: [1, -0.3, -0.4] });
  const mid = via ? t + 9 : t + 1;
  if (via) {
    f.hand(main, t, mid, { right: via.hand.right * k * Math.min(1, tall), up: via.hand.up * tall, forward: via.hand.forward * Math.min(1, tall) }, { ease: 'in', elbow: [1, 0.3, -0.2] });
    const body = (q: number) => f.bones(q).body;
    tool.turn(t, mid, carriedWay(f.actor, tool, via.ways, found, body), 'in').turn(mid, found - 4, carriedWay(f.actor, tool, via.ways.slice(0, 1), found, body), 'linear').turn(found - 4, found, blade, 'out');
  } else tool.turn(t, found - 3, blade);
  f.hand(main, mid, found, (q) => gripOn(h, f.build, tool.sheathAt(q), w(q), trunk(q)), { ease: via ? 'out' : 'inOut', elbow: h.place === 'back' ? [1, 0.8, 0] : [0.9, 0.2, 0.2] });
  f.hand(main, found, found + 0.01, (q) => gripOn(h, f.build, tool.sheathAt(q), w(q), trunk(q)), { ease: 'linear', elbow: h.place === 'back' ? [1, 0.8, 0] : [0.9, 0.2, 0.2] });
  tool.sheathe(inn);
  f.pulse('headPitch', inn - 3, 0.1, 5, 6, 6);
  f.face('bored', inn - 2, 0.2);
  if (low) f.set(inn, inn + 12, { lean: 0.03, h: f.build.hip - 0.02 });
  for (const s of ['front', 'back'] as const) if (!shieldOf(f, t) || f.side(s) === main) f.hand(s, inn + 2, inn + 12, { right: s === 'front' ? -0.2 : 0.2, up: 0.0, forward: 0.07 });
  return inn + 12;
}
/** The sword comes out of its sheath: hand to the grip, a long pull, a turn over the head, and the guard. */
export function draw(f: Fighter, t: number, tool = armsOf(f)?.main): number {
  if (!tool || tool.whereAt(t).kind !== 'worn') return t;
  if (tool.place) return drawWorn(f, t, tool);
  const main = tool.hand;
  const back = tool.worn === 'back';
  const grab = t + 8;
  const out = grab + 6;
  const k = f.side(main) === f.side('back') ? 1 : -1;
  f.key('alive', t, t + 3, 0);
  f.set(t, grab, back ? { lean: 0.1, twist: 0.25, hip: 0 } : { lean: 0.16, twist: -0.1 + 0.5 * k, hip: 0.15 * k, h: f.build.hip - 0.09 });
  if (!shieldOf(f, t)) f.hand(other(main), t, grab, (q) => { const s = tool.sheathAt(q); return add(s.at, mul(s.y, back ? 0.2 : 0.13)); }, { elbow: [1, -0.3, -0.4] });
  f.hand(main, t, grab, (q) => tool.sheathAt(q).at, { elbow: back ? [1, 0.6, 0] : [0.9, -0.2, 0.3] });
  tool.take(grab, main);
  // Along the sheath until most of the blade is free.
  tool.turn(grab - 0.02, grab - 0.01, (q) => tool.sheathAt(q), 'linear');
  const pull = back ? 0.36 : 0.48;
  tool.guided.push({ t0: grab, t1: out });
  f.hand(main, grab, grab + 0.01, (q) => { const s = tool.sheathAt(q); const u = clamp((q - grab) / (out - grab), 0, 1); return sub(s.at, mul(s.y, pull * u * u)); }, { ease: 'linear', elbow: back ? [1, 0.8, 0] : [0.9, 0.2, 0.2] });
  f.set(grab, out, back ? { lean: -0.02, twist: -0.1 } : { lean: 0, twist: -0.35 * k, hip: -0.2 * k }, 'in');
  // A wide arc, so that everybody has seen it.
  const show = out + 7;
  f.hand(main, out, show, { right: 0.36 * k, up: 0.62, forward: 0.2 }, { ease: 'out', elbow: [1, -0.2, -0.3] });
  tool.turn(out, show, { y: [0.45, 0.85, 0.1] }, 'out');
  if (!shieldOf(f, t)) f.hand(other(main), out, show, { right: -0.24 * k, up: 0.14, forward: 0.08 });
  f.face('angry', grab, 0.5);
  takeStance(f, show);
  guard(f, show + 3, show + 14);
  plant(f, show, 11);
  return show + 13;
}
/** Back into the sheath: the eyes stay on the other one. */
export function putAway(f: Fighter, t: number, tool = armsOf(f)?.main): number {
  if (!tool || !tool.inHand(t) || !tool.worn) return t;
  if (tool.place) return putAwayWorn(f, t, tool);
  const main = tool.hand;
  const back = tool.worn === 'back';
  tool.both(t, t + 4, 0);
  const at = t + 14;
  const inn = at + 9;
  const pull = back ? 0.36 : 0.5;
  tool.guided.push({ t0: at, t1: inn });
  f.set(t, at, { lean: 0.05, twist: 0, hip: -0.1, h: f.build.hip - 0.02, sway: 0, alive: 0 });
  plant(f, t, 12, { wide: 0.8 });
  if (!shieldOf(f, t)) f.hand(other(main), t, at, (q) => { const s = tool.sheathAt(q); return add(s.at, mul(s.y, back ? 0.2 : 0.13)); }, { elbow: [1, -0.3, -0.4] });
  f.hand(main, t + 2, at, (q) => { const s = tool.sheathAt(q); return sub(s.at, mul(s.y, pull)); }, { elbow: back ? [1, 0.8, 0] : [0.9, 0.2, 0.2] });
  tool.turn(t, at, (q) => tool.sheathAt(q));
  f.hand(main, at, inn, (q) => tool.sheathAt(q).at, { ease: 'inOut', elbow: back ? [1, 0.8, 0] : [0.9, 0, 0.2] });
  tool.sheathe(inn);
  f.pulse('headPitch', at - 3, 0.1, 5, 6, 6);
  f.face('bored', inn - 2, 0.2);
  for (const h of ['front', 'back'] as const) if (!shieldOf(f, t) || f.side(h) === main) f.hand(h, inn + 3, inn + 13, { right: h === 'front' ? -0.2 : 0.2, up: 0.0, forward: 0.07 });
  return inn + 12;
}
defineAct('draws', { words: ['draws the sword', 'draws his sword', 'draws her sword', 'unsheathes', 'pulls the sword'], styles: ['sword'], perform: (f, _o, t) => draw(f, t) });
defineAct('sheathes', { words: ['puts the sword away', 'sheathes the sword', 'puts it away'], styles: ['sword'], perform: (f, _o, t) => putAway(f, t) });
for (const g of ['high', 'low', 'back'] as const) defineAct(`${g} guard`, { words: [`guard ${g}`, `raises the guard ${g}`], styles: ['sword'], perform: (f, _o, t) => { takeStance(f, t, g); guard(f, t, t + 11); plant(f, t, 10); return t + 11; } });
defineAct('middle guard', { words: ['guard', 'guard middle', 'takes the guard', 'en garde'], styles: ['sword'], perform: (f, _o, t) => { takeStance(f, t); guard(f, t, t + 11); plant(f, t, 10); return t + 11; } });

/** Turns of the wrist beside the body: `n` circles in `F` frames. */
export function twirl(f: Fighter, t: number, n = 2, F = 11): number {
  const tool = inHand(f, t);
  if (!tool) return t;
  const long = tool.weapon.as === 'staff' || tool.weapon.as === 'spear';
  if (tool.weapon.grip2 !== undefined) tool.both(t, t + 3, 0);
  const k = tool.k * f.m;
  const to: Vec3 = long ? [0.12, 0.34, 0.5] : [0.4, 0.3, 0.26];
  f.key('alive', t, t + 3, 0);
  f.set(t, t + 5, { lean: 0.02, twist: long ? 0.15 : -0.1, hip: -0.1, h: f.build.hip - 0.05 });
  f.hand(tool.hand, t, t + 5, (q) => { const c = f.bones(q); const a = ((q - t) / F) * Math.PI * 2; return add(add(c.hips, mul(c.body.u, to[1] + 0.035 * Math.cos(a))), add(mul(c.body.r, to[0] * k), mul(c.body.f, to[2] + 0.035 * Math.sin(a)))); }, { elbow: [0.9, -0.7, -0.2] });
  if (tool.weapon.grip2 !== undefined) f.hand(other(tool.hand), t, t + 5, { right: -0.28 * k, up: 0.2, forward: 0.02 });
  const end = t + 4 + n * F;
  // A wheel at the side of the body for a sword, before it for a staff.
  const wheel = (q: number) => {
    const c = f.bones(q).body;
    const u = clamp((q - t) / (end - t), 0, 1);
    const a = (0.12 - n * u - 0.06 * Math.sin(u * Math.PI)) * Math.PI * 2;
    const R = mul(c.r, tool.k);
    const axis = long ? norm(add(c.f, mul(R, 0.35))) : norm(add(R, mul(c.f, 0.22)));
    const y = turnAbout(norm(square(add(c.u, mul(c.f, 0.3)), axis)), axis, long ? a : -a);
    return { y, x: cross(axis, y) };
  };
  tool.turn(t, t + 4, wheel, 'inOut').turn(t + 4, t + 4.01, wheel, 'linear');
  guard(f, end, end + 9);
  return end + 8;
}
defineAct('spins it', { words: ['spins the sword', 'twirls', 'spins the staff', 'flourish', 'flourishes', 'twirls the sword', 'spins the blade'], perform: (f, _o, t, n) => twirl(f, t, n ?? 2) });
defineAct('rests it on the shoulder', { words: ['shoulders it', 'on the shoulder', 'shoulders the sword', 'sword on the shoulder'], perform: (f, _o, t, n) => {
  const tool = inHand(f, t);
  if (!tool) return t;
  const k = tool.k * f.m;
  tool.both(t, t + 4, 0);
  f.set(t, t + 12, { lean: -0.05, hip: -0.1, twist: 0, h: f.build.hip - 0.01, alive: 0.15 });
  plant(f, t, 11, { wide: 0.8 });
  // It lies on the shoulder and points up behind the head.
  f.hand(tool.hand, t, t + 12, { right: 0.26 * k, up: 0.3, forward: 0.23 }, { elbow: [0.5, -1, 0.1] });
  tool.turn(t, t + 12, { y: [0.32, 0.42, -0.85], x: [0, 0.9, 0.4] });
  if (!shieldOf(f, t)) f.hand(other(tool.hand), t + 2, t + 13, { right: -0.18 * k, up: 0.1, forward: 0.05 }, { elbow: [1, 0, -0.5] });
  f.face('smug', t + 5, 0.4);
  return t + 13 + (n ? n * 30 : 18);
} });
defineAct('leans on it', { words: ['rests it on the ground', 'leans on the sword', 'leans on the staff', 'point on the ground'], perform: (f, _o, t, n) => {
  const tool = inHand(f, t);
  if (!tool) return t;
  const k = tool.k * f.m;
  const L = Math.min(tool.long, tool.weapon.as === 'staff' ? tool.weapon.end : tool.long);
  const up = tool.weapon.as === 'staff';
  tool.both(t, t + 4, 0);
  f.set(t, t + 12, { lean: 0.07, sway: 0.05, hip: -0.05, twist: 0, h: f.build.hip - 0.015, alive: 0.1 });
  plant(f, t, 11, { wide: 0.8 });
  // The point stays where it touches the ground, and the hand rests on the grip.
  const spot = (q: number): Vec3 => { const c = f.bones(q); const g = add(c.root, add(mul(c.body.r, 0.24 * k), mul(c.body.f, 0.26))); return [g[0], f.actor.groundAt(g[0], g[2]) + L * 0.985 + 0.012, g[2]]; };
  f.hand(tool.hand, t, t + 12, spot, { elbow: [0.8, -0.6, -0.3] });
  tool.turn(t, t + 12, up ? { y: [0.04, 1, 0.03] } : { y: [0.0, -1, 0.0], x: [1, 0, 0] });
  if (!shieldOf(f, t)) f.hand(other(tool.hand), t + 2, t + 13, { right: -0.18 * k, up: 0.08, forward: 0.05 }, { elbow: [1, 0, -0.5] });
  return t + 13 + (n ? n * 30 : 16);
} });
defineAct('salutes', { words: ['greets', 'salutes with the sword', 'bows with the sword'], perform: (f, _o, t) => {
  const tool = inHand(f, t);
  if (!tool) return t;
  const k = tool.k * f.m;
  f.set(t, t + 9, { lean: 0, hip: -0.05, twist: 0, h: f.build.hip, alive: 0 });
  plant(f, t, 10, { wide: 0.7 });
  f.hand(tool.hand, t, t + 9, { right: 0.06 * k, up: 0.3, forward: 0.38 }, { elbow: [0.8, -0.6, 0] });
  tool.turn(t, t + 9, { y: [0, 1, 0.06], x: [1, 0, 0] });
  f.hand(tool.hand, t + 18, t + 25, { right: 0.36 * k, up: 0.05, forward: 0.26 }, { ease: 'out' });
  tool.turn(t + 18, t + 25, { y: [0.45, -0.5, 0.75] }, 'out');
  f.pulse('headPitch', t + 20, 0.25, 5, 5, 7).pulse('lean', t + 20, 0.1, 5, 5, 7);
  guard(f, t + 33, t + 43);
  return t + 42;
} });
defineAct('changes hands', { words: ['changes the hand', 'other hand', 'throws it into the other hand', 'tosses it over'], perform: (f, _o, t) => {
  const arms = armsOf(f);
  const tool = inHand(f, t);
  if (!arms || !tool || shieldOf(f, t)) return t;
  const [from, to] = [tool.hand, other(tool.hand) as 'L' | 'R'];
  const k = tool.k * f.m;
  const [go, catches] = [t + 6, t + 15];
  tool.both(t, t + 2, 0);
  f.key('alive', t, t + 3, 0);
  f.hand(from, t, go, { right: 0.17 * k, up: 0.3, forward: 0.36 }, { ease: 'inOut' }).hand(from, go, go + 6, { right: 0.26 * k, up: 0.3, forward: 0.26 }, { ease: 'out' });
  f.hand(to, t + 3, catches, { right: -0.17 * k, up: 0.3, forward: 0.36 });
  tool.turn(t, go, { y: [0, 1, 0.1], x: [0, 0, 1] });
  f.pulse('headYaw', go, -0.2 * k * f.m, 4, 5, 5);
  tool.fly(go, catches, (q) => { const c = f.bones(q); const y: Vec3 = [0, 1, 0]; void y; return { at: f.handAt(q, to), y: norm(add(c.body.u, mul(c.body.f, 0.1))), x: c.body.f }; }, { turns: 0, lift: 0.8 });
  tool.take(catches, to);
  tool.turn(catches - 0.02, catches - 0.01, (q) => { const c = f.bones(q); return { y: norm(add(c.body.u, mul(c.body.f, 0.1))), x: c.body.f }; }, 'linear');
  f.pulse('h', catches, -0.03, 2, 1, 5);
  f.turnLead(catches, other(to));
  takeStance(f, catches);
  guard(f, catches + 2, catches + 12);
  plant(f, catches + 1, 11);
  return catches + 12;
} });
defineAct('throws and catches it', { words: ['tosses it up', 'throws the sword up', 'tosses the sword'], perform: (f, _o, t) => {
  const tool = inHand(f, t);
  if (!tool) return t;
  const k = tool.k * f.m;
  const [go, back] = [t + 8, t + 30];
  const spot: Vec3 = [0.3, 0.34, 0.3];
  tool.both(t, t + 2, 0);
  f.key('alive', t, t + 3, 0).key('look', go, go + 2, 0.2).key('look', back, back + 5, 1);
  f.set(t, t + 6, { h: f.build.hip - 0.13, lean: 0.12 }, 'out').set(t + 6, go + 1, { h: f.build.hip, lean: -0.04 }, 'out');
  f.hand(tool.hand, t, t + 6, { right: spot[0] * k, up: 0.12, forward: spot[2] }, { ease: 'out' }).hand(tool.hand, t + 6, go, { right: spot[0] * k, up: 0.5, forward: spot[2] }, { ease: 'in' }).hand(tool.hand, go, back - 3, { right: spot[0] * k, up: spot[1], forward: spot[2] });
  tool.turn(t, go, { y: [0.05, 0.92, 0.35] });
  f.pulse('headPitch', go, -0.55, 4, 8, 9, 'inOut');
  tool.fly(go, back, (q) => ({ at: f.handAt(q, tool.hand), y: norm(add(f.bones(q).body.u, mul(f.bones(q).body.f, 0.35))), x: f.bones(q).body.f }), { turns: 2, lift: 1 });
  tool.take(back, tool.hand);
  tool.turn(back - 0.02, back - 0.01, (q) => ({ y: norm(add(f.bones(q).body.u, mul(f.bones(q).body.f, 0.35))), x: f.bones(q).body.f }), 'linear');
  f.hand(tool.hand, back, back + 3, { right: spot[0] * k, up: spot[1] - 0.08, forward: spot[2] }, { ease: 'out' }).pulse('h', back, -0.04, 2, 1, 6);
  f.face('smug', back + 2, 0.4);
  guard(f, back + 6, back + 16);
  return back + 14;
} });

// ---------------------------------------------------------------- without a weapon, and with another one
/** Give the weapon in the hand a place on the ground: the tip in the earth, the grip up. */
export function stuckAt(f: Fighter, at: [number, number], tool: Tool, way: Vec3): Spot {
  const g = f.actor.groundAt(at[0], at[1]);
  const y = norm(add([0, -1, 0], mul(way, -0.32)));
  // Deep enough to stand by itself.
  const x = norm(square(cross([0, 1, 0], y), y));
  return { at: sub([at[0], g - 0.09, at[1]], mul(y, tool.long)), y, x };
}
export function lyingAt(f: Fighter, at: [number, number], tool: Tool, yaw: number): Spot {
  const y = forwardOf(yaw);
  return { at: sub([at[0], f.actor.groundAt(at[0], at[1]) + Math.max(0.02, Math.min(0.06, tool.weapon.thick ?? 0.02)), at[1]], mul(y, tool.long * 0.35)), y, x: rightOf(yaw) };
}
/** Something that lies there from the beginning, for somebody to find: a stick, a pan, a bottle. */
export function findable(tool: Tool, spot: Spot, stuck = false): void { tool.lay(-1e5, spot, stuck); }

/** Go to a weapon that lies or stands somewhere, take it, and be ready with it. */
export function pickUp(f: Fighter, t: number, tool: Tool, o: { quick?: boolean } = {}): number {
  const s = tool.at(t);
  const main = armsOf(f)?.main?.hand ?? f.side('back');
  const c = f.rootAt(t);
  const far = Math.hypot(s.at[0] - c[0], s.at[2] - c[2]);
  const d: Vec3 = far < 1e-3 ? forwardOf(f.value('yaw', t)) : [(s.at[0] - c[0]) / far, 0, (s.at[2] - c[2]) / far];
  const stop: [number, number] = [s.at[0] - d[0] * 0.36, s.at[2] - d[2] * 0.36];
  let q = t;
  f.key('look', t, t + 4, 0.15);
  if (Math.abs(far - 0.36) > 0.12) q = travel(f, t, stop, { style: far > 1.3 ? 'run' : 'walk', turn: true, yaw: undefined });
  const grab = Math.round(q + (o.quick ? 6 : 9));
  const high = s.at[1] - f.actor.groundAt(s.at[0], s.at[2]);
  f.set(q, grab, high < 0.4 ? { h: f.build.hip * 0.5, lean: 1.0, twist: 0, hip: 0, alive: 0 } : { h: f.build.hip - 0.1, lean: 0.25, twist: 0, hip: 0, alive: 0 });
  f.hand(main, q, grab, s.at, { elbow: [0.6, -0.2, -0.6] });
  tool.take(grab, main, f);
  tool.turn(grab - 0.02, grab - 0.01, () => ({ y: s.y, x: s.x }), 'linear');
  const arms: Arms = armsOf(f) ?? { all: [], kind: tool.weapon.as };
  arms.main = tool;
  arms.kind = tool.weapon.as;
  if (!arms.all.includes(tool)) arms.all.push(tool);
  f.gear.arms = arms;
  takeStance(f, grab);
  const k = tool.k * f.m;
  // Up with it, a short look, and the guard toward the other one.
  f.hand(main, grab + 1, grab + 9, { right: 0.3 * k, up: 0.34, forward: 0.26 });
  tool.turn(grab + 1, grab + 10, { y: [0.3, 0.9, 0.2] });
  f.key('look', grab + 4, grab + 9, 1);
  const goal = f.foe ? dirTo(f, f.foe, grab + 10) : d;
  const y0 = f.value('yaw', grab);
  const yaw = y0 + Math.atan2(Math.sin(Math.atan2(goal[0], goal[2]) - y0), Math.cos(Math.atan2(goal[0], goal[2]) - y0));
  f.key('yaw', grab + 1, grab + 10, yaw);
  guard(f, grab + 7, grab + 18);
  plant(f, grab + 2, 11, { yaw });
  f.face('angry', grab + 8, 0.6);
  return grab + 17;
}
const lost = (f: Fighter): Tool | undefined => {
  const all = [f, ...f.others].flatMap((q) => armsOf(q)?.all ?? []);
  const own = (armsOf(f)?.all ?? []).filter((t) => t.liesAt(1e5));
  return own[own.length - 1] ?? all.find((t) => t.liesAt(1e5));
};
defineAct('picks it up', { words: ['picks up', 'picks up the sword', 'takes it back', 'gets the sword', 'grabs it'], perform: (f, _o, t) => { const w = lost(f); return w ? pickUp(f, t, w) : t; } });

/** Something lies behind them, on the side away from the other one, and has been there since the beginning. */
export function putBehind(f: Fighter, t: number, what: string, far = 1.5): Tool {
  const arms: Arms = armsOf(f) ?? { all: [], kind: weaponOf(what).as };
  f.gear.arms = arms;
  const tool = new Tool(f, what, { hand: arms.main?.hand ?? f.side('back'), drawn: true });
  const P = f.rootAt(t);
  const d = f.foe ? mul(dirTo(f, f.foe, t), -1) : f.bones(t).body.f;
  findable(tool, lyingAt(f, [P[0] + d[0] * far - f.view[0] * 0.25, P[2] + d[2] * far - f.view[2] * 0.25], tool, Math.atan2(d[0], d[2]) + 0.9));
  arms.all.push(tool);
  return tool;
}
for (const what of ['stick', 'umbrella', 'frying pan', 'broom', 'bottle', 'staff', 'sword']) defineAct(`finds a ${what}`, { words: [`picks up a ${what}`, `grabs a ${what}`, `takes a ${what}`, `finds the ${what}`], perform: (f, _o, t) => pickUp(f, t, putBehind(f, t, what)) });

/** The blade leaves the hand, turns through the air and sticks in the ground. */
/** Which way round its owner a flying weapon goes: on the side of the viewer, and further the nearer it starts. */
function past(b: Fighter, h: number, tool: Tool): Vec3 {
  const at = tool.at(h).at;
  const c = b.bones(h).headBase;
  const now = (at[0] - c[0]) * b.view[0] + (at[2] - c[2]) * b.view[2];
  return mul(b.view, Math.max(0.12, b.build.head + 0.34 - now));
}
export function loseIt(b: Fighter, h: number, way: Vec3, tool = inHand(b, h)): number {
  if (!tool) return h;
  const air = 25;
  const P = b.rootAt(h);
  const back = norm([way[0], 0, way[2]]);
  // To the side of the viewer, where everybody can see it stand.
  const v = b.view;
  const at: [number, number] = [P[0] + back[0] * 1.45 + v[0] * 0.34, P[2] + back[2] * 1.45 + v[2] * 0.34];
  const sticks = !tool.weapon.blunt;
  tool.both(h - 1, h, 0);
  tool.fly(h, h + air, sticks ? stuckAt(b, at, tool, back) : lyingAt(b, at, tool, Math.atan2(back[0], back[2]) + 0.6), { turns: 2, stuck: sticks, lift: 1.15, aside: past(b, h, tool) });
  return h + air;
}
/** Fist or foot against the wrist of the hand with the weapon. */
const bareHanded = (a: Fighter, b: Fighter, h: number): boolean => !inHand(a, h) && !!inHand(b, h);
const wristOf = (b: Fighter, h: number, side: 'L' | 'R', dir: Vec3): Vec3 => add(b.handAt(h, side), add(mul(dir, -0.045), [0, -0.03, 0]));
defineAnswer('disarmed', { avoids: true, kind: 'clash', words: ['loses the sword', 'loses it', 'is disarmed', 'drops the sword', 'disarm'], meet: (b, a, at, d, h) => (bareHanded(a, b, h) ? wristOf(b, h, inHand(b, h)!.hand, d) : at), perform: (b, a, hit) => {
  const h = hit.frame;
  if (!inHand(b, h)) throw new Error(`"${b.name} disarmed" at frame ${Math.round(h)}: ${b.name} has nothing in the hand.`);
  if (bareHanded(a, b, h)) { b.cut(h); hit.kind = 'block'; }
  else if (!meet(b, a, hit, { give: 0 })) return answerOf('back').perform(b, a, hit, null as never);
  const tool = inHand(b, h)!;
  const main = tool.hand;
  hit.power = Math.max(hit.power, 0.8);
  const land = loseIt(b, h + 1, hit.dir[0] || hit.dir[2] ? dirTo(a, b, h) : hit.dir);
  // The empty hand flies up after it, and looks at itself.
  b.hand(main, h + 1, h + 5, { right: 0.4 * tool.k * b.m, up: 0.72, forward: 0.12 }, { ease: 'out' });
  b.hand(main, h + 14, h + 22, { right: 0.12 * tool.k * b.m, up: 0.42, forward: 0.32 });
  b.face('shock', h + 2, 1.4).face('worried', h + 26, 0);
  b.set(h + 1, h + 5, { lean: -0.16, twist: -0.3, sway: 0.08 }, 'out');
  b.key('look', h + 5, h + 8, 0.35).key('look', h + 20, h + 25, 1);
  b.stance = 'unarmed';
  const p = b.rootAt(h);
  const d = dirTo(a, b, h);
  shuffle(b, h + 2, [p[0] + d[0] * 0.35, p[2] + d[2] * 0.35], 11, { yaw: b.value('yaw', h) });
  b.set(h + 18, h + 26, { lean: 0.04, twist: 0, sway: 0, h: b.build.hip - 0.05, hip: -0.2 });
  b.hand(main === 'L' ? 'R' : 'L', h + 16, h + 25, { right: -0.22 * tool.k * b.m, up: 0.3, forward: 0.28 });
  b.hand(main, h + 26, h + 34, { right: 0.22 * tool.k * b.m, up: 0.3, forward: 0.28 });
  return { free: h + 32, open: h + 14, hits: tool.weapon.blunt ? [] : [{ frame: land, at: add(tool.tip(land + 0.01), [0, 0.1, 0]), dir: [0, -1, 0], power: 0.35, kind: 'block', by: a.name, on: b.name }] };
} });

// ---------------------------------------------------------------- blade against blade, faces close
/** Both blades lock, both push, the hilts slide together, and one is thrown back. */
defineMove('bind', {
  styles: ['sword'], words: ['locks blades', 'binds', 'blades lock', 'pushes against the blade', 'lock'], distance: 1.3, frames: { wind: 14, recover: 40 }, zone: 'weapon', direction: [-0.3, -0.4, 0.8], power: 0.7, kind: 'clash', holds: true, often: 0.45, with: ['sword', 'staff'],
  answers: { hit: ['stagger'], avoid: [] },
  contact: (a, b, h) => { const c = b.bones(h); const d = dirTo(a, b, h); return add([c.root[0], c.hips[1] + 0.6, c.root[2]], mul(d, -0.5)); },
  perform: (a, b, t, c) => {
    const h = c.hit;
    const [A, B] = [inHand(a, h), inHand(b, h)];
    if (!A || !B) return {};
    const cut = { y: [0.18, 0.6, 0.78] as Vec3, v: [-0.6, -0.78, 0.1] as Vec3, swing: 2.4, load: [0.32, 0.74, -0.08] as Vec3, elbow: [1, 0, -0.4] as Vec3, wind: { hip: -0.8, twist: -0.4, lean: -0.05, h: -0.08 }, land: { h: -0.1, lean: 0.24, shiftF: 0.06, hip: 0.0, twist: 0.2 }, spot: [0, 0.6, 0.5] as Vec3 };
    swing(cut)(a, b, t, c);
    const hit: Hit = { frame: h, at: c.at, dir: c.dir, power: c.power, kind: 'clash' };
    meet(b, a, hit, { give: 0 });
    const hits: Hit[] = [];
    a.cut(h + 1);
    b.cut(h + 1);
    const hold = 40;
    const [s0, s1] = [h + 1, h + 10];
    const end = h + hold;
    // They come together until only the blades are between the faces.
    const [pa, pb] = [a.rootAt(h), b.rootAt(h)];
    const d = c.dir;
    const mid: Vec3 = [(pa[0] + pb[0]) / 2, 0, (pa[2] + pb[2]) / 2];
    const gap = Math.max(0.94, (a.build.head + b.build.head) * 1.78);
    const strong = (q: number) => 0.05 * Math.sin((q - s0) * 0.16) * clamp((q - s0) / 8, 0, 1);
    for (const [f, sgn] of [[a, -1], [b, 1]] as const) {
      shuffle(f, s0, [mid[0] + d[0] * sgn * (gap / 2), mid[2] + d[2] * sgn * (gap / 2)], 9, { yaw: f.value('yaw', h) });
      f.set(s0, s1, { lean: 0.2, hip: -0.05, twist: 0, h: f.build.hip - 0.12, sway: 0, shiftF: 0.03, alive: 0, neckF: -0.18 });
      f.key('look', s0, s1, 1);
      f.pulse('headPitch', s1, 0.08, 6, hold - 20, 6);
    }
    // One crossing point, felt by both hands: it trembles, and wanders to whoever is weaker.
    const n0 = norm(cross(A.at(h).y, B.at(h).y));
    const face = dot(n0, a.view) >= 0 ? n0 : mul(n0, -1);
    const side = dot(sub(A.at(h).at, B.at(h).at), face) >= 0 ? 1 : -1;
    const X0 = hit.at;
    const cross0 = (q: number): Vec3 => {
      const u = clamp((q - s0) / (s1 - s0), 0, 1);
      const e = u * u * (3 - 2 * u);
      const top = (a.bones(q).top[1] + b.bones(q).top[1]) / 2;
      const m: Vec3 = [mid[0] + d[0] * strong(q), top + 0.05 + 0.02 * Math.sin((q - s0) * 0.2), mid[2] + d[2] * strong(q)];
      const shake = clamp((q - s1) / 5, 0, 1) * 0.004;
      return add(lerp3(X0, m, e), [shake * Math.sin(q * 2.3), shake * Math.sin(q * 2.9 + 1), 0]);
    };
    const [ya0, yb0] = [A.at(h).y, B.at(h).y];
    const Va = (v: Vec3): Vec3 => add(mul(rightOfDir(d), v[0] * A.k), add([0, v[1], 0], mul(d, v[2])));
    const Vb = (v: Vec3): Vec3 => add(mul(rightOfDir(mul(d, -1)), v[0] * B.k), add([0, v[1], 0], mul(d, -v[2])));
    const lean = (q: number) => 0.1 * Math.sin((q - s0) * 0.13);
    const ways = [
      { f: a, tool: A, y0: ya0, y: (q: number) => norm(Va([-0.05, 0.86 + lean(q), 0.5])), s0: 0.62, s: 0.36, n: mul(face, side) },
      { f: b, tool: B, y0: yb0, y: (q: number) => norm(Vb([-0.05, 0.86 - lean(q), 0.5])), s0: 0, s: 0.36, n: mul(face, -side) },
    ];
    ways[1].s0 = Math.max(0.2, dot(sub(X0, B.at(h).at), yb0) / B.long);
    for (const w of ways) {
      const u = (q: number) => { const k = clamp((q - s0) / (s1 - s0), 0, 1); return k * k * (3 - 2 * k); };
      const y = (q: number) => norm(lerp3(w.y0, w.y(q), u(q)));
      // Hilts slide toward each other while they push.
      const far = (q: number) => w.tool.long * lerp(lerp(w.s0, w.s, u(q)), 0.27, clamp((q - s1) / (hold - 14), 0, 1));
      const at = (q: number) => sub(add(cross0(q), mul(w.n, w.tool.thick * 1.0)), mul(y(q), far(q)));
      w.f.hand(w.tool.hand, s0 - 0.02, s0, at, { ease: 'linear', elbow: [0.8, -0.8, 0.1] });
      w.tool.turn(s0 - 0.02, s0, (q) => ({ y: y(q), x: Math.abs(w.n[1]) < 0.9 ? mul(d, w.f === a ? 1 : -1) : w.n }), 'linear');
      if (w.tool.weapon.grip2 !== undefined) w.tool.both(s0, s0 + 1, 1);
      else if (!shieldOf(w.f, h)) {
        // The free hand helps from behind the grip.
        w.f.hand(other(w.tool.hand), s0, s1, (q) => add(at(q), add(mul(y(q), -0.075), mul(d, w.f === a ? -0.012 : 0.012))), { elbow: [0.9, -0.7, 0.1] });
      }
    }
    a.face('effort', h + 6, 0.4);
    b.face('effort', h + 9, 0.4);
    // A slow scrape, and then the push.
    hits.push({ frame: h + 18, at: cross0(h + 18), dir: [0, 1, 0], power: 0.25, kind: 'clash', by: a.name, on: b.name });
    a.set(end - 5, end - 1, { lean: 0.06, h: a.build.hip - 0.17 }, 'out').set(end - 1, end + 3, { lean: 0.4, h: a.build.hip - 0.1, shiftF: 0.1 }, 'in');
    const push: Hit = { frame: end + 1, at: cross0(end), dir: norm(add(d, [0, 0.15, 0])), power: 0.62, kind: 'clash', by: a.name, on: b.name };
    A.latch({ t0: end - 1, t1: end + 8, foe: B, n: ways[0].n });
    const r = answerOf('stagger').perform(b, a, push, null as never);
    b.face('shock', end + 2, 0.8).face('angry', end + 22, 0);
    a.hand(A.hand, end, end + 4, add(cross0(end), add(mul(d, 0.02), mul(ways[0].y(end), -0.4 * A.long))), { ease: 'out' });
    a.face('angry', end + 4, 0);
    guard(a, end + 6, end + 16);
    plant(a, end + 5, 10);
    hits.push(push);
    return { at: X0, end: end + 12, free: r.free, hits };
  },
});

// ---------------------------------------------------------------- the end without a wound
/** One step, and the point stands before the chest of the other one. Nobody is touched. */
export function threaten(f: Fighter, o: Fighter, t: number): { end: number; at: Vec3 } {
  const tool = inHand(f, t);
  const d = dirTo(f, o, t);
  if (!tool) return { end: t + 1, at: o.bodyAt(t) };
  const c = o.bones(t + 14);
  const lying = c.trunk.u[1] < 0.6;
  const chest = add(o.bodyAt(t + 14, lying ? 0.7 : 0.62), lying ? [0, 0.1, 0] : [0, 0, 0]);
  const room = 0.05 + o.build.depth * 1.05;
  const y = lying ? norm(add(mul(d, 0.75), [0, -0.66, 0])) : norm(add(d, [0, -0.02, 0]));
  const tip = sub(chest, mul(y, room));
  const H = sub(tip, mul(y, tool.long));
  // Stand where the arm is nearly straight.
  const g2 = tool.weapon.grip2;
  const stand: [number, number] = [H[0] - d[0] * (g2 === undefined ? 0.42 : 0.36), H[2] - d[2] * (g2 === undefined ? 0.42 : 0.36)];
  const p = f.rootAt(t);
  const D = Math.hypot(stand[0] - p[0], stand[1] - p[2]);
  const yaw = f.value('yaw', t) + Math.atan2(Math.sin(Math.atan2(d[0], d[2]) - f.value('yaw', t)), Math.cos(Math.atan2(d[0], d[2]) - f.value('yaw', t)));
  const on = D > 0.62 ? travel(f, t, stand, { style: 'walk', yaw }) : (shuffle(f, t, stand, 13, { yaw }), t + 13);
  f.set(on - 9, on, { lean: 0.12, hip: 0.1, twist: 0.3, h: f.build.hip - 0.09, alive: 0 });
  f.hand(tool.hand, on - 9, on, H, { elbow: [0.6, -0.8, -0.2] });
  tool.turn(on - 9, on, () => ({ y, x: [0, -1, 0] }));
  if (g2 === undefined && !shieldOf(f, t)) f.hand(other(tool.hand), on - 9, on, { right: -0.26 * tool.k * f.m, up: 0.12, forward: -0.04 });
  f.face('angry', on - 6, 0.4);
  return { end: on + 4, at: tip };
}
defineAct('threatens', { words: ['points at the chest', 'point at the chest', 'sword at the chest', 'points the sword', 'holds the point at the chest'], styles: ['sword'], perform: (f, o, t) => {
  const r = threaten(f, o, t);
  // The other one sees it come, and does not move any more.
  if (!o.down) { o.cut(Math.max(t + 6, Math.min(o.free, r.end - 6))); o.set(r.end - 8, r.end, { lean: -0.13, neckF: -0.12, alive: 0 }); o.face('shock', r.end - 6, 0.8); }
  return r.end;
} });

defineStyle('sword', { stance: 'sword', weapons: 'sword', gap: 1.95, compose: composeBlades, prepare: (f, _o, t) => {
  const tool = armsOf(f)?.main;
  if (!tool) { f.stance = 'unarmed'; guard(f, t, t + 8); return t + 6; }
  // Not both at the same moment.
  const from = Math.round(t + (f.name === 'b' ? 5 : 0));
  if (tool.whereAt(from).kind === 'worn') return draw(f, from);
  takeStance(f, from);
  guard(f, from, from + 10);
  return from + 10;
} });
