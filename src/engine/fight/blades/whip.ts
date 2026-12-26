/** The whip: a lash that follows its handle like water, cracks in the air, and winds itself round the weapon of the other one. */
import { add, clamp, dot, lerp3, mul, norm, ramp, sub, type Vec3 } from '../../math.ts';
import { defineMove, type Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { turnAbout } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, shuffle } from '../steps.ts';
import { dirTo, headSpot, lunge, rightOfDir } from '../strikes.ts';
import { loseIt } from './acts.ts';
import { inHand, whenArmed } from './arm.ts';
import { square } from './space.ts';
import type { Tool } from './tool.ts';

const LONG = 1.65;
const N = 26;
/** For some frames the end of the lash is somewhere on purpose: at a point, or wound round a weapon. */
interface Reach { t0: number; hit: number; out: number; at: (t: number) => Vec3; round?: Tool; along?: number }
const reaches = (tool: Tool): Reach[] => ((tool as unknown as { reaches?: Reach[] }).reaches ??= []);

/** Gives a tool its lash: every piece follows the handle a little later than the one before it, and what is slow hangs down. */
export function lashed(tool: Tool): void {
  tool.lash = (t) => {
    const s = tool.at(t);
    const o = tool.ownerAt(t);
    const b = o.bones(t);
    const root = add(s.at, mul(s.y, tool.long));
    const piece = LONG / N;
    const free: Vec3[] = [root];
    const held = tool.inHand(t);
    const out = norm(add(mul(b.body.r, 0.8 * tool.k), mul(b.body.f, 0.5)));
    let p = root;
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      const late = t - u * 5.5;
      const [y, y0] = held ? [tool.at(late).y, tool.at(late - 1).y] : [s.y, s.y];
      const quick = Math.acos(clamp(dot(y, y0), -1, 1));
      const alive = Math.max(ramp(quick, 0.08, 0.4), (1 - u) ** 5 * 0.9);
      const floor = o.actor.groundAt(p[0], p[2]) + 0.014;
      // On the ground it lies in a loose curl.
      const lies = turnAbout(out, [0, 1, 0], (u - 0.3) * 3.4 * tool.k);
      const down: Vec3 = p[1] > floor + 0.03 ? norm([lies[0] * 0.12, -1, lies[2] * 0.12]) : lies;
      let d = norm(add(mul(y, alive), mul(down, 1 - alive)));
      if (p[1] + d[1] * piece < floor) d = norm([d[0] || lies[0], (floor - p[1]) / piece, d[2] || lies[2]]);
      p = add(p, mul(d, piece));
      free.push(p);
    }
    const r = reaches(tool).find((q) => t > q.t0 && t < q.out + 6);
    if (!r) return free;
    const w = ramp(t, r.t0, r.hit, 'in') * (1 - ramp(t, r.out, r.out + 6));
    const goal = r.at(t);
    const way = sub(goal, root);
    const side = norm(add([0, 1, 0], mul(rightOfDir(norm([way[0], 0.0001, way[2]])), 0.3 * tool.k)));
    // It arrives as a wave that runs out to the end, and is straight when it is there.
    const run = clamp((t - r.t0) / (r.hit - r.t0), 0, 1);
    const bow = t < r.hit ? 0.55 * (1 - run) : 0.02 * Math.sin((t - r.hit) * 1.9) - (r.round ? 0 : 0.03);
    const turns = r.round ? 3 : 0;
    const wound = r.round ? 0.34 : 0;
    const spot = r.round && r.round.inHand(t) ? r.round.at(t) : null;
    return free.map((q, i) => {
      const u = i / N;
      let g: Vec3;
      if (u <= 1 - wound) { const v = u / (1 - wound); g = add(lerp3(root, goal, v), mul(side, bow * Math.sin(v * Math.PI) * (0.4 + v))); } else {
        const v = (u - 1 + wound) / wound;
        const y = spot?.y ?? [0, 1, 0];
        const e = norm(square(mul(norm(way), -1), y));
        g = add(add(goal, mul(y, (v - 0.4) * 0.12)), mul(turnAbout(e, y, v * turns * Math.PI * 2 * ramp(t, r.hit - 1, r.hit + 3)), 0.044));
      }
      return lerp3(q, g, w);
    });
  };
}
const crack = (a: Fighter, b: Fighter, t: number, hit: number, tool: Tool): void => {
  const k = tool.k * a.m;
  const go = hit - 6;
  a.key('alive', t, t + 3, 0);
  a.set(t, go - 1, { hip: -0.85, twist: -0.45, lean: -0.12, h: a.build.hip - 0.07 }, 'out').set(go - 1, hit - 1, { hip: 0.1, twist: 0.45, lean: 0.26, h: a.build.hip - 0.12, shiftF: 0.08 }, 'in');
  a.hand(tool.hand, t, go - 1, { right: 0.36 * k, up: 0.78, forward: -0.14 }, { ease: 'out', elbow: [1, 0.1, -0.4] }).hand(tool.hand, go, hit - 2, { right: 0.12 * k, up: 0.5, forward: 0.48 }, { ease: 'in', elbow: [0.8, -0.3, 0] });
  a.hand(tool.hand === 'L' ? 'R' : 'L', t, go, { right: -0.24 * k, up: 0.3, forward: 0.3 }).hand(tool.hand === 'L' ? 'R' : 'L', go, hit, { right: -0.34 * k, up: 0.24, forward: -0.04 });
  const d = dirTo(a, b, hit);
  tool.turn(t, go - 1, { y: [0.2, 0.5, -0.85] }, 'out').turn(go, hit - 2, () => ({ y: norm(add(d, [0, 0.12, 0])), x: [0, -1, 0] }), 'in');
};
const FAR = { distance: 2.15, frames: { wind: 19, recover: 14 }, with: ['whip'], styles: ['sword'] };
defineMove('whip crack', {
  ...FAR, words: ['cracks the whip', 'whips', 'whip', 'lash'], zone: 'head', kind: 'shot', direction: [0, -0.2, 1], power: 0.45, often: 1.4,
  answers: { hit: ['flinch', 'stagger', 'down'], avoid: ['duck', 'back', 'hop', 'sidestep'] },
  // It cracks in the air before the face. Nobody is touched.
  contact: (a, b, h) => add(headSpot(b, h, dirTo(a, b, h), 0, 0, 0.1), [0, 0.04, 0]),
  misses: () => true,
  perform: (a, b, t, c) => {
    const tool = inHand(a, t)!;
    lunge(a, b, t, c);
    crack(a, b, t, c.hit, tool);
    reaches(tool).push({ t0: c.hit - 4, hit: c.hit, out: c.hit + 1, at: () => c.at });
    // Drawn back at once: that is what makes it crack.
    a.hand(tool.hand, c.hit, c.hit + 4, { right: 0.24 * tool.k * a.m, up: 0.42, forward: 0.3 }, { ease: 'out' });
    tool.turn(c.hit, c.hit + 5, { y: [0.1, 0.75, 0.6] }, 'out');
    guard(a, c.hit + 6, c.hit + 16);
    return { end: c.hit + 12, hits: [{ frame: c.hit, at: c.at, dir: c.dir, power: 0.5, kind: 'clash', by: a.name }] };
  },
});
/** Round the blade, a pull from both sides, and the weapon is gone. */
defineMove('whip pull', {
  ...FAR, words: ['wraps the whip', 'whip round the sword', 'whips the sword away', 'pulls the sword away', 'whip wraps'], zone: 'weapon', kind: 'clash', direction: [0, 0.2, -1], power: 0.8, holds: true, often: 0, part: 'end',
  answers: { hit: ['disarmed'], avoid: [] },
  contact: (_a, b, h) => { const w = inHand(b, h); if (!w) return b.bodyAt(h, 0.7); const s = w.at(h); return add(s.at, mul(s.y, w.long * 0.5)); },
  perform: (a, b, t, c) => {
    const tool = inHand(a, t)!;
    const his = inHand(b, c.hit);
    lunge(a, b, t, c);
    crack(a, b, t, c.hit, tool);
    if (!his) { reaches(tool).push({ t0: c.hit - 4, hit: c.hit, out: c.hit + 1, at: () => c.at }); guard(a, c.hit + 6, c.hit + 16); return { end: c.hit + 12, free: c.hit + 4 }; }
    b.cut(c.hit - 4);
    const loose = c.hit + 30;
    const mid = (f: number): Vec3 => { const s = his.at(f); return add(s.at, mul(s.y, his.long * 0.5)); };
    reaches(tool).push({ t0: c.hit - 4, hit: c.hit, out: loose, at: (f) => mid(Math.min(f, loose)), round: his });
    const d = c.dir;
    // Both lean away from each other, once here and once there.
    const tug = (f: number) => 0.06 * Math.sin((f - c.hit - 4) * 0.33) * clamp((f - c.hit - 4) / 6, 0, 1);
    a.set(c.hit + 3, c.hit + 9, { lean: -0.22, hip: -0.5, twist: 0, h: a.build.hip - 0.17, shiftF: -0.08 });
    a.hand(tool.hand, c.hit + 2, c.hit + 9, (f) => { const q = a.bones(f); return add(add(q.hips, mul(q.trunk.u, 0.34)), add(mul(d, 0.36 - tug(f)), mul(q.body.r, 0.08 * tool.k))); }, { elbow: [0.8, -0.7, 0] });
    a.hand(tool.hand === 'L' ? 'R' : 'L', c.hit + 2, c.hit + 9, (f) => { const s = tool.planned(f); return add(a.handAt(f, tool.hand), mul(s.y, -0.075)); }, { elbow: [0.9, -0.6, 0] });
    tool.turn(c.hit + 2, c.hit + 8, () => ({ y: norm(add(d, [0, 0.12, 0])), x: [0, -1, 0] }));
    const p0 = b.rootAt(c.hit);
    b.face('shock', c.hit + 2, 1).face('effort', c.hit + 9, 0);
    b.set(c.hit + 2, c.hit + 9, { lean: -0.2, hip: -0.3, twist: 0.1, h: b.build.hip - 0.17, shiftF: -0.06, alive: 0 });
    b.hand(his.hand, c.hit + 2, c.hit + 9, (f) => { const q = b.bones(f); return add(add(q.hips, mul(q.trunk.u, 0.36)), add(mul(d, -0.4 - tug(f)), mul(q.body.r, 0.06 * his.k))); }, { elbow: [0.8, -0.7, 0] });
    his.turn(c.hit + 1, c.hit + 9, () => ({ y: norm([-d[0] * 0.62, 0.8, -d[2] * 0.62]), x: mul(d, -1) }));
    plant(b, c.hit + 4, 9, { wide: 1.3 });
    a.face('effort', c.hit + 6, 0.4);
    // One hard pull.
    a.set(loose - 3, loose + 2, { lean: -0.36, twist: -0.35, hip: -0.9 }, 'in');
    a.hand(tool.hand, loose - 3, loose + 2, { right: 0.32 * tool.k * a.m, up: 0.5, forward: -0.04 }, { ease: 'in', elbow: [1, 0, -0.5] });
    tool.turn(loose - 1, loose + 4, { y: [0.3, 0.75, 0.45] });
    const land = loseIt(b, loose, mul(d, -0.62), his);
    b.set(loose, loose + 5, { lean: 0.42, h: b.build.hip - 0.12, shiftF: 0.06 }, 'out');
    b.hand(his.hand, loose, loose + 4, (f) => add(b.shoulder(f, his.hand), add(mul(d, -0.46), [0, 0.02, 0])), { ease: 'out' });
    shuffle(b, loose + 1, [p0[0] - d[0] * 0.28, p0[2] - d[2] * 0.28], 10, { yaw: b.value('yaw', loose) });
    b.face('shock', loose + 1, 1.4).face('worried', loose + 22, 0);
    b.stance = 'unarmed';
    guard(b, loose + 14, loose + 26);
    guard(a, loose + 8, loose + 20);
    const hits: Hit[] = [{ frame: loose, at: mid(loose - 0.01), dir: mul(d, -1), power: 0.8, kind: 'clash', by: a.name, on: b.name }, { frame: land, at: add(his.tip(land + 0.01), [0, 0.1, 0]), dir: [0, -1, 0], power: 0.35, kind: 'block', by: a.name }];
    return { at: c.at, end: loose + 18, free: loose + 24, hits };
  },
});
whenArmed.push((t) => { if (t.weapon.as === 'whip') lashed(t); });
