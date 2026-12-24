/** Long wood, spears and things that break: moves for both hands. */
import { add, dot, mul, norm, sub, type Vec3 } from '../../math.ts';
import { answerOf, defineMove, type Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { plant } from '../steps.ts';
import { dirTo } from '../strikes.ts';
import { guard } from '../stances.ts';
import { inHand } from './arm.ts';
import { defineCut, meetingPoint, swing, type CutDef } from './cuts.ts';

const POLE = ['staff', 'spear'];
const WOOD = { hit: ['stagger', 'spin', 'down', 'fly'], avoid: ['parry', 'parry', 'duck', 'back'] };
const pole = { with: POLE, distance: 1.55, answers: WOOD, frames: { wind: 13, recover: 11 } };
// The front hand leads the pole, the back hand drives it.
defineCut('staff swing', { y: [0.12, 0.3, 0.94], v: [-1, -0.15, 0.15], swing: 1.6, through: 1.5, load: [0.32, 0.42, -0.02], elbow: [1, 0, -0.5], wind: { hip: -0.9, twist: -0.45, lean: 0.0, h: -0.1 }, land: { hip: -0.05, twist: 0.35, lean: 0.24, h: -0.12, shiftF: 0.08 }, spot: [0.12, 0.72, 0.4] },
  { ...pole, words: ['swings the staff', 'staff to the head', 'pole swing'], power: 0.6, direction: [-0.9, -0.1, 0.4], often: 1.4 });
defineCut('staff backswing', { y: [-0.12, 0.25, 0.95], v: [1, -0.1, 0.15], swing: 1.5, through: 1.4, load: [-0.02, 0.36, 0.2], elbow: [0.7, -0.2, 0.3], wind: { hip: 0.25, twist: 0.5, lean: 0.04, h: -0.12 }, land: { hip: -0.55, twist: -0.25, lean: 0.24, h: -0.12, shiftF: 0.08 }, spot: [-0.12, 0.62, 0.42] },
  { ...pole, words: ['staff backhand', 'swings it back'], power: 0.55, direction: [0.9, -0.1, 0.4], often: 1.3 });
defineCut('staff overhead', { y: [0, 0.22, 0.97], v: [0, -1, 0.2], swing: 1.9, through: 1.1, load: [0.16, 0.62, 0.06], elbow: [0.9, 0, -0.1], wind: { hip: -0.4, twist: -0.2, lean: -0.1, h: -0.03 }, land: { hip: -0.2, twist: 0.1, lean: 0.32, h: -0.14, shiftF: 0.08 }, spot: [0, 0.82, 0.42] },
  { ...pole, words: ['brings the staff down', 'pole down'], frames: { wind: 14, recover: 12 }, power: 0.65, direction: [0, -0.9, 0.4], answers: { hit: ['stagger', 'down', 'knees'], avoid: ['parry', 'parry', 'sidestep', 'back'] } });
defineCut('staff sweep', { y: [0.15, -0.42, 0.9], v: [-1, 0, 0.15], swing: 1.6, through: 1.5, load: [0.32, 0.3, 0.02], elbow: [1, 0, -0.4], wind: { hip: -0.8, twist: -0.4, lean: 0.2, h: -0.2 }, land: { hip: 0, twist: 0.35, lean: 0.42, h: -0.24, shiftF: 0.06 }, spot: [0.05, -0.36, 0.34] },
  { ...pole, words: ['sweeps the legs', 'low staff', 'leg sweep with the staff'], frames: { wind: 14, recover: 13 }, power: 0.55, direction: [-0.9, 0.1, 0.3], answers: { hit: ['trip', 'trip'], avoid: ['hop', 'hop', 'back', 'parry'] } });
defineCut('spear thrust', { y: [-0.03, 0.0, 1], v: [0, 0, 1], load: [0.2, 0.26, -0.12], elbow: [0.6, -0.5, -0.8], thrust: true, wind: { hip: -0.9, twist: -0.35, lean: 0.02, h: -0.13, shiftF: -0.08 }, land: { hip: -0.05, twist: 0.35, lean: 0.3, h: -0.17, shiftF: 0.12 }, spot: [0, 0.38, 0.42] },
  { ...pole, words: ['pokes', 'staff thrust', 'poke with the staff', 'stabs with the spear', 'staff poke'], frames: { wind: 12, recover: 11 }, power: 0.5, direction: [0, 0, 1], answers: { hit: ['stagger', 'fold', 'fly'], avoid: ['parry', 'sidestep', 'back', 'parry'] }, often: 1.2 });
defineCut('whirling staff', { y: [0.12, 0.2, 0.96], v: [-1, -0.05, 0.15], swing: 1.4, load: [0.26, 0.34, 0.08], elbow: [1, 0, -0.4], spin: 1, wind: { hip: -0.4, twist: -0.35, lean: 0.04, h: -0.13 }, land: { hip: -0.05, twist: 0.35, lean: 0.18, h: -0.12, shiftF: 0.08 }, spot: [0.1, 0.62, 0.4] },
  { ...pole, words: ['spinning staff', 'staff spin strike'], frames: { wind: 19, recover: 14 }, power: 0.8, direction: [-0.9, 0.1, 0.45], often: 0.7, answers: { hit: ['spin', 'down', 'fly'], avoid: ['duck', 'duck', 'back', 'parry'] } });

// ---------------------------------------------------------------- what is heavy
defineCut('mace swing', { y: [0.35, 0.3, 0.88], v: [-0.95, -0.25, 0.15], swing: 2.4, load: [0.42, 0.5, -0.12], elbow: [1, 0, -0.5], strike: 5, wind: { hip: -1.0, twist: -0.6, lean: -0.05, h: -0.13 }, land: { hip: 0.25, twist: 0.5, lean: 0.28, h: -0.13, shiftF: 0.1 }, spot: [0.1, 0.55, 0.46] },
  { with: ['mace'], words: ['swings the mace', 'heavy swing', 'axe swing'], frames: { wind: 17, recover: 15 }, power: 0.8, direction: [-0.85, 0.05, 0.5], often: 1.3, answers: { hit: ['spin', 'down', 'fly', 'fly'], avoid: ['duck', 'back', 'parry', 'sidestep'] } });
const SMASH: CutDef = { y: [0.02, -0.1, 0.99], v: [0, -1, 0.1], swing: 2.9, load: [0.14, 0.86, -0.04], elbow: [0.9, 0.2, 0], strike: 5, arc: 0.12, at: 0.8, wind: { hip: -0.4, twist: -0.25, lean: -0.24, h: 0.0 }, land: { hip: 0, twist: 0.15, lean: 0.62, h: -0.2, shiftF: 0.08 }, spot: [0, 0.3, 0.3] };
/** Down with all the weight: whatever stands there is broken. */
defineMove('smash', {
  styles: ['sword'], with: ['mace', 'staff'], words: ['smashes', 'smashes the ground', 'mace down', 'breaks the ground'], distance: 1.35, frames: { wind: 21, recover: 20 }, zone: 'weapon', kind: 'slam', direction: [0, -1, 0.2], power: 0.95, part: 'end', often: 0.8,
  answers: { hit: ['down', 'fly'], avoid: ['sidestep', 'back', 'sidestep'] },
  contact: (a, b, h, ans) => meetingPoint(a, b, h, ans?.avoids ? SMASH.spot : [0, 0.8, 0.4], !ans?.avoids),
  misses: (_a, _b, _h, ans) => !!ans.avoids,
  perform: (a, b, t, c) => {
    const r = swing(c.missed ? SMASH : { ...SMASH, y: [0, 0.25, 0.97], spot: [0, 0.8, 0.4], at: undefined, land: { ...SMASH.land, lean: 0.36, h: -0.12 } })(a, b, t, c);
    if (!c.missed) return r;
    const tool = inHand(a, c.hit)!;
    const d = c.dir;
    const land = c.hit + 2;
    const root = a.rootAt(c.hit);
    // The head goes into the ground before the one who was there a moment ago.
    const g = (tool.weapon.thick ?? 0.03) * 0.75;
    const spot: Vec3 = [root[0] + d[0] * 0.98, a.actor.groundAt(root[0] + d[0] * 0.98, root[2] + d[2] * 0.98) + g, root[2] + d[2] * 0.98];
    a.cut(c.hit + 0.01);
    a.set(c.hit, land, { lean: 0.86, h: a.build.hip * 0.6, neckF: -0.1, twist: 0.1, hip: 0, alive: 0 }, 'in');
    const y = norm(add(d, [0, -0.32, 0]));
    const H = add(spot, mul(y, -tool.long * 0.82));
    a.hand(tool.hand, c.hit, land, H, { ease: 'linear', elbow: [0.8, -0.3, -0.3] });
    tool.turn(c.hit, land, () => ({ y, x: [0, -1, 0] }), 'linear');
    if (tool.weapon.grip2 === undefined) a.hand(tool.hand === 'L' ? 'R' : 'L', c.hit - 3, land, { right: -tool.k * a.m * 0.34, up: 0.3, forward: -0.05 });
    a.pulse('h', land, 0.03, 2, 0, 5).pulse('squash', land, -0.05, 1, 1, 6);
    // It has to be pulled out again.
    a.set(land + 12, land + 24, { lean: 0.2 });
    guard(a, land + 14, land + 27);
    const hits: Hit[] = [{ frame: land, at: spot, dir: [0, -1, 0], power: 0.95, kind: 'crash', by: a.name }];
    return { at: r.at, end: land + 24, hits };
  },
});
/**
 * Two come down on one at the same moment, from both sides. The pole is held over the head and stops both blades; then it is
 * pushed up, and both are thrown back. `t` is the first frame, both must stand about 1.4 m away.
 */
export function stopTwo(hero: Fighter, f: Fighter, g: Fighter, t: number): { hits: Hit[]; end: number; hit: number } {
  const pole = inHand(hero, t)!;
  const h = Math.round(t + 15);
  const c = hero.rootAt(t);
  const out = (x: Fighter): Vec3 => dirTo(hero, x, t);
  const [df, dg] = [out(f), out(g)];
  // Across the view, from one of them to the other.
  const y = norm([dg[0] - df[0], 0, dg[2] - df[2]]);
  const eye = hero.view;
  const open = Math.atan2(eye[0], eye[2]);
  const y0 = hero.value('yaw', t);
  const yaw = y0 + Math.atan2(Math.sin(open - y0), Math.cos(open - y0));
  hero.cut(t);
  hero.key('alive', t, t + 2, 0).key('yaw', t, h - 3, yaw).key('look', t, h, 0.4);
  hero.set(t, h - 1, { h: hero.build.hip - 0.17, lean: 0.02, hip: 0, twist: 0, sway: 0 }, 'out');
  plant(hero, t, 11, { at: [c[0], c[2]], yaw, wide: 1.35 });
  const top = hero.bones(h).headBase;
  const middle: Vec3 = add([top[0], top[1] + hero.build.head * 0.86, top[2]], mul(norm([eye[0], 0, eye[2]]), 0.22));
  // The hand that leads is on its own side, the pole points to the other one.
  const right = dot(mul(y, 1), hero.bones(h).body.r) * (pole.hand === 'R' ? 1 : -1) > 0;
  const way = right ? mul(y, -1) : y;
  const len2 = (pole.long - pole.weapon.end) / 2;
  const H = sub(middle, mul(way, len2));
  hero.hand(pole.hand, t, h - 2, H, { ease: 'out', elbow: [1, -0.4, 0.1] });
  pole.turn(t, h - 2, () => ({ y: way, x: [0, 1, 0] }), 'out');
  pole.both(t, t + 3, 1);
  const hits: Hit[] = [];
  const chop: CutDef = { y: [0.0, 0.3, 0.95], v: [0, -1, 0.2], swing: 2.3, load: [0.15, 0.88, 0.0], arc: 0.1, elbow: [0.9, 0.1, 0.1], wind: { lean: -0.12, h: -0.02, hip: -0.35, twist: -0.2 }, land: { h: -0.1, lean: 0.26, shiftF: 0.06, hip: -0.05, twist: 0.15 }, spot: [0, 0.8, 0.4] };
  for (const [x, d] of [[f, df], [g, dg]] as const) {
    const mine = inHand(x, t);
    if (!mine) continue;
    x.foe = hero;
    x.cut(t);
    const at = add(add(middle, mul(y, dot(y, d) * 0.34)), [0, pole.thick + mine.thick, 0]);
    const r = swing(chop)(x, hero, t, { hit: h, at, dir: mul(d, -1), gap: 1.3, power: 0.7, answer: 'parry', missed: false });
    mine.latch({ t0: h - 2.5, t1: h + 15, foe: pole, n: [0, 1, 0] });
    // They press down, he does not give way.
    x.cut(h + 1);
    x.hand(mine.hand, h, h + 1, x.handAt(h, mine.hand));
    x.face('effort', h + 2, 0.4);
    hits.push({ frame: h, at: r.at ?? at, dir: [0, -1, 0], power: 0.7, kind: 'clash', by: x.name, on: hero.name });
  }
  hero.face('effort', h - 2, 0.4);
  hero.pulse('h', h, -0.05, 2, 6, 5).pulse('squash', h, -0.03, 2, 4, 6);
  const push = h + 13;
  hero.set(push - 3, push + 1, { h: hero.build.hip - 0.01, lean: -0.05 }, 'in');
  hero.hand(pole.hand, push - 3, push + 1, add(H, [0, 0.13, 0]), { ease: 'in', elbow: [1, -0.4, 0.1] });
  for (const [x, d] of [[f, df], [g, dg]] as const) {
    const hit: Hit = { frame: push + 1, at: add(add(middle, [0, 0.13, 0]), mul(y, dot(y, d) * 0.34)), dir: norm(add(d, [0, 0.35, 0])), power: 0.62, kind: 'clash', by: hero.name, on: x.name };
    const r = answerOf('down').perform(x, hero, hit, null as never);
    x.free = r.free ?? push + 30;
    hits.push(hit, ...(r.hits ?? []));
  }
  hero.face('angry', push + 2, 0.4);
  guard(hero, push + 8, push + 19);
  return { hits, end: push + 14, hit: h };
}
