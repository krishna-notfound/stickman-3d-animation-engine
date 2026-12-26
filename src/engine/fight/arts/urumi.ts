/**
 * The urumi, the flexible sword of Kerala: a band of thin steel, longer than an arm, that is only a sword as long as it moves.
 * It follows the hand like water and springs open like a tape measure. Nobody is ever touched by it: it cracks in the air beside
 * him, it draws its circles round the one who holds it, and the other one keeps his distance or gives up.
 */
import { add, clamp, dot, lerp3, len, mul, norm, ramp, sub, type Vec3 } from '../../math.ts';
import { defineAct, defineMove } from '../moves.ts';
import { defineArmedStance, inHand, whenArmed } from '../blades/arm.ts';
import { square } from '../blades/space.ts';
import type { Tool, TrailPoint } from '../blades/tool.ts';
import { defineWeapon } from '../blades/weapons.ts';
import { pushedOut, type Fighter } from '../rig.ts';
import { cross, turnAbout } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, shuffle } from '../steps.ts';
import { dirTo, headSpot, lunge, rightOfDir } from '../strikes.ts';
import { ground } from './indian.ts';
import { wheels } from './silambam.ts';

defineWeapon('urumi', { as: 'whip', long: 0.09, end: 0.1, blunt: true, words: ['flexible sword', 'whip sword', 'chuttuval', 'steel belt'], ribbon: 0.017, color: '#7c3b2a', accent: '#dfe6ee', sculpt: (s, c) => {
  s.tube([[0, -0.085, 0], [0, 0.03, 0]], 0.0165, { color: c.color, ink: 1 }, { sides: 12 });
  for (const y of [-0.055, -0.02, 0.012]) s.tube([[0, y - 0.004, 0], [0, y + 0.004, 0]], 0.0185, { color: '#5b2a1e', ink: 0 }, { sides: 12 });
  // A round guard, a bow over the knuckles, a knob at the end.
  s.lathe([[0.001, 0.032], [0.042, 0.032], [0.045, 0.038], [0.042, 0.044], [0.001, 0.044]], { color: '#e4b43f', ink: 1, shine: 0.8 }, { sides: 20 });
  s.ball([0, -0.092, 0], 0.022, { color: '#e4b43f', ink: 1, shine: 0.8 });
  s.tube([[0, 0.04, 0], [0, 0.09, 0]], 0.012, { color: '#93a5b8', ink: 0.9, shine: 0.9 }, { sides: 10 });
} });
/** Metres of steel, pieces, and how many frames the end is behind the hand. */
const LONG = 1.32;
const N = 34;
const LATE = 5.6;
/** For some frames the end is at a point in the air. */
interface Reach { t0: number; hit: number; out: number; at: Vec3 }
const reaches = (t: Tool): Reach[] => ((t as unknown as { reaches?: Reach[] }).reaches ??= []);

/** Coming down to the ground it turns along it in a bow as wide as a plate, instead of standing on it with a corner. */
const landing = (d: Vec3, high: number): Vec3 => {
  const r = 0.17;
  const most = high >= r ? 1 : Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, high) / r) ** 2));
  if (d[1] >= -most) return d;
  const flat = Math.hypot(d[0], d[2]);
  const k = Math.sqrt(1 - most * most) / Math.max(1e-5, flat);
  return flat < 1e-4 ? [Math.sqrt(1 - most * most), -most, 0] : [d[0] * k, -most, d[2] * k];
};
function band(tool: Tool): void {
  const free = (t: number): Vec3[] => {
    const s = tool.at(t);
    const o = tool.owner;
    const b = o.bones(t);
    const piece = LONG / N;
    const held = tool.inHand(t);
    let p = add(s.at, mul(s.y, tool.long));
    const out: Vec3[] = [p];
    const side = norm(add(mul(b.body.r, 0.75 * tool.k), mul(b.body.f, 0.65)));
    let last = s.y;
    let ways: Vec3[] = [];
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      // The hand of a moment ago leads this piece, and how fast it was says whether the piece flies or hangs.
      const t1 = t - u * LATE;
      const [y, y0] = held ? [tool.at(t1).y, tool.at(t1 - 1).y] : [s.y, s.y];
      const quick = Math.acos(clamp(dot(y, y0), -1, 1));
      const flies = ramp(quick, 0.05, 0.3);
      // Steel does not hang like a rope: it bends in one large bow, and rests on its end.
      const floor = o.actor.groundAt(p[0], p[2]) + 0.012;
      const bow = norm(lerp3(lerp3(s.y, side, 0.35 * u), p[1] > floor + 0.05 ? [side[0] * 0.25, -1, side[2] * 0.25] : turnAbout(side, [0, 1, 0], (u - 0.5) * 2.6 * tool.k), clamp(u * 1.7, 0, 1) ** 0.8));
      let d = norm(add(mul(y, flies), mul(bow, 1 - flies)));
      // Never a corner: stiff steel.
      const bend = Math.acos(clamp(dot(d, last), -1, 1));
      if (bend > 0.24) { const axis = cross(last, d); d = turnAbout(last, len(axis) < 1e-4 ? [0, 0, 1] : norm(axis), 0.24); }
      d = landing(d, p[1] - floor);
      last = d;
      let q = add(p, mul(d, piece));
      // Round the one who holds it, and never into anybody else.
      if (u > 0.12) { const own = o.bones(t); q = pushedOut(q, 0.05, own, o.build); }
      for (const e of o.others) { const c = e.bones(t); if (Math.abs(c.root[0] - q[0]) + Math.abs(c.root[2] - q[2]) < 1.6) q = pushedOut(q, 0.09, c, e.build); }
      const way = norm(sub(q, p));
      ways.push(way);
      p = add(p, mul(way, piece));
    }
    // Steel takes no corner, not at the ground and not at a shoulder: the directions are drawn smooth, the pieces keep their length.
    for (let k = 0; k < 5; k++) ways = ways.map((d, i) => (i ? norm(add(mul(d, 0.5), add(mul(ways[i - 1], 0.25), mul(ways[Math.min(N - 1, i + 1)], 0.25)))) : d));
    for (const d of ways) { const q = out[out.length - 1]; out.push(add(q, mul(landing(d, q[1] - o.actor.groundAt(q[0], q[2]) - 0.012), piece))); }
    return out;
  };
  const kept = new Map<number, { v: number; l: Vec3[] }>();
  tool.lash = (t) => {
    const id = Math.round(t * 1000);
    const had = kept.get(id);
    if (had && had.v === tool.owner.version()) return had.l;
    let l = free(t);
    const r = reaches(tool).find((q) => t > q.t0 && t < q.out + 7);
    if (r) {
      const w = ramp(t, r.t0, r.hit, 'in') * (1 - ramp(t, r.out, r.out + 7));
      const root = l[0];
      const way = sub(r.at, root);
      const up = norm(add([0, 1, 0], mul(rightOfDir(norm([way[0], 0.0001, way[2]])), 0.35 * tool.k)));
      const run = clamp((t - r.t0) / (r.hit - r.t0), 0, 1);
      const wave = t < r.hit ? 0.5 * (1 - run) : 0.05 * Math.sin((t - r.hit) * 1.7);
      l = l.map((q, i) => { const u = i / N; return lerp3(q, add(lerp3(root, r.at, u), mul(up, wave * Math.sin(u * Math.PI) * (0.4 + u))), w); });
    }
    if (kept.size > 900) kept.clear();
    kept.set(id, { v: tool.owner.version(), l });
    return l;
  };
  // The light in the air comes from the band, not from its short handle.
  tool.trail = (t: number, o: { frames?: number; steps?: number } = {}): TrailPoint[] => {
    if (!tool.inHand(t)) return [];
    const n = o.frames ?? 2.4;
    const per = o.steps ?? 4;
    const M = Math.round(n * per);
    const out: TrailPoint[] = [];
    let last: Vec3 | null = null;
    for (let i = M; i >= 0; i--) { const l = tool.lash!(t - i / per); const tip = l[N]; const speed: number = last ? len(sub(tip, last)) * per : 0; out.push({ tip, mid: l[Math.round(N * 0.72)], age: i / M, speed }); last = tip; }
    if (out.length > 1) out[0].speed = out[1].speed;
    return out.some((q) => q.speed > 0.09) ? out : [];
  };
}
whenArmed.push((t) => { if (t.weapon.name.split('*')[0] === 'urumi') band(t); });
/** Low, the hand with the steel out to the side, the free one far before the body to measure the distance. */
defineArmedStance('urumi', { front: [-0.1, 0.36, 0.1, 0], back: [0.13, -0.32, 1.1, 0], low: 0.2, turn: 0.55, lean: 0.06, twist: 0, hands: { front: [-0.1, 0.44, 0.46], back: [0.42, 0.34, 0.02] }, elbows: { front: [0.5, -0.8, 0], back: [1, -0.2, -0.5] }, alive: 0.3 }, ['whip'], { y: [0.75, 0.1, 0.35] });

const TURN = 13;
/** Round and round over the head, a disc of light. `amount` is the number of circles. The hand has to be higher than the ears. */
export function halo(f: Fighter, tool: Tool, t0: number, t1: number, o: { turn?: number } = {}): void {
  const T = o.turn ?? TURN;
  const angle = (t: number) => ((Math.min(t, t1 + 3) - t0) / T) * Math.PI * 2;
  const k = tool.k;
  const way = (t: number) => {
    const c = f.bones(t).body;
    const q = angle(t);
    // Higher on the side of the head, lower on the side of the hand.
    const axis = norm(add([0, 1, 0], add(mul(c.r, 0.3 * k), mul(c.f, -0.12))));
    const y = turnAbout(norm(square(c.f, axis)), axis, q * k);
    return { y, x: cross(axis, y) };
  };
  f.key('alive', t0, t0 + 3, 0);
  f.hand(tool.hand, t0, t0 + 7, (t) => { const c = f.bones(t); const q = angle(t); const s = f.build.arm / 0.265; return add(add(c.hips, mul(c.body.u, 0.93 * (f.build.torso / 0.5))), add(mul(c.body.r, k * (0.24 + 0.05 * Math.sin(q)) * s), mul(c.body.f, (0.05 + 0.05 * Math.cos(q)) * s))); }, { elbow: [1, 0.2, 0.1] });
  f.key('sway', t0, t0 + 7, (t) => -0.06 - 0.05 * Math.sin(angle(t))).key('twist', t0, t0 + 7, (t) => -0.12 * Math.cos(angle(t)));
  tool.turn(t0, t0 + 6, way);
  tool.rolls.push({ t0: t0 + 1, t1: t1 + 3 });
}
defineAct('urumi circles', { words: ['whirls the urumi', 'circles over the head', 'urumi over the head', 'spins the urumi'], styles: ['kalari'], perform: (f, o, t, n) => {
  const tool = inHand(f, t);
  if (!tool?.lash) return t;
  const t1 = t + 6 + (n ?? 3) * TURN;
  halo(f, tool, t, t1);
  const p = f.rootAt(t);
  const d = dirTo(f, o, t);
  for (let i = 0; i < (n ?? 3); i++) shuffle(f, t + 4 + i * TURN, ground(p, d, i % 2 ? 0 : 0.18, (i % 2 ? 0.1 : -0.1) * f.m), TURN - 2, { yaw: f.value('yaw', t) });
  guard(f, t1, t1 + 11);
  return plant(f, t1, 10, { at: [p[0], p[2]], yaw: f.value('yaw', t) }) + 2;
} });
defineAct('urumi wheel', { words: ['urumi figure of eight', 'wheels the urumi', 'urumi on both sides'], styles: ['kalari'], perform: (f, _o, t, n) => {
  const tool = inHand(f, t);
  if (!tool?.lash) return t;
  const T = 12;
  const t1 = t + 5 + (n ?? 4) * T;
  wheels(f, tool, t, t1, (q) => -0.9 + ((q - t) / T) * Math.PI * 2, { one: true });
  f.set(t, t + 8, { lean: 0.04, h: f.build.hip - 0.06 });
  f.hand(tool.hand === 'L' ? 'R' : 'L', t, t + 8, { right: -0.24, up: 0.5, forward: 0.3 });
  guard(f, t1, t1 + 11);
  return plant(f, t1, 10) + 2;
} });
/** A full circle over the head, and out of it the end cracks a hand's width before his face. He is not touched, and he does not come closer. */
defineMove('urumi lash', {
  styles: ['kalari'], with: ['whip'], often: 0, words: ['cracks the urumi', 'urumi crack', 'urumi strike', 'steel lash'], needs: 0.45, distance: 1.95, frames: { wind: 26, recover: 18 }, zone: 'head', kind: 'shot', direction: [0, -0.15, 1], power: 0.6,
  answers: { hit: ['stagger', 'giveup', 'giveup'], avoid: ['duck', 'back', 'leaps away', 'roll'] },
  contact: (a, b, h) => add(headSpot(b, h, dirTo(a, b, h), 0, 0, 0.12), [0, 0.05, 0]),
  misses: () => true,
  perform: (a, b, t, c) => {
    const tool = inHand(a, t)!;
    if (!tool.lash) return;
    const go = c.hit - 6;
    halo(a, tool, t, go, { turn: 14 });
    lunge(a, b, t, c, { from: go - 2, wide: 1.2 });
    const k = tool.k * a.m;
    a.set(t, go, { h: a.build.hip - 0.12, lean: -0.05 }, 'inOut').set(go, c.hit, { h: a.build.hip - 0.24, lean: 0.34, hip: 0.1, twist: 0.4, shiftF: 0.1, sway: 0 }, 'in');
    a.hand(tool.hand, go, c.hit - 1, { right: 0.12 * k, up: 0.52, forward: 0.5 }, { ease: 'in', elbow: [0.8, -0.3, 0] });
    a.hand(tool.hand === 'L' ? 'R' : 'L', t, go, { right: -0.16 * k, up: 0.44, forward: 0.46 }).hand(tool.hand === 'L' ? 'R' : 'L', go, c.hit, { right: -0.4 * k, up: 0.3, forward: -0.12 });
    const aim = (q: number) => ({ y: norm(add(sub(c.at, a.handAt(Math.min(q, c.hit), tool.hand)), [0, 0.02, 0])), x: [0, -1, 0] as Vec3 });
    tool.turn(go, c.hit - 1, aim, 'in');
    reaches(tool).push({ t0: go + 1, hit: c.hit, out: c.hit + 1, at: c.at });
    // Drawn back at once, or it would come back by itself.
    a.hand(tool.hand, c.hit + 1, c.hit + 8, { right: 0.44 * k, up: 0.4, forward: 0.1 }, { ease: 'out', elbow: [1, -0.1, -0.5] });
    tool.turn(c.hit + 1, c.hit + 9, { y: [0.8, 0.45, 0.2] }, 'out');
    guard(a, c.hit + 9, c.hit + 20);
    return { end: c.hit + 16, hits: [{ frame: c.hit, at: c.at, dir: c.dir, power: 0.55, kind: 'clash', by: a.name }] };
  },
});
