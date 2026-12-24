/** Shooting from the saddle: forward, to the side and backwards over the tail, with the reins on the neck. */
import { add, clamp, dist, dot, lerp3, mul, norm, ramp, sub, wrapPi, type Vec3 } from '../../math.ts';
import { weaponOf } from '../blades/weapons.ts';
import { Tool } from '../blades/tool.ts';
import { G } from '../falls.ts';
import { cross, yawOf } from '../space.ts';
import type { Book } from './result.ts';
import type { Rider } from './rider.ts';

/** Metres that an arrow flies in one frame. */
export const FAST = 0.95;
/** Where the string is, behind the grip of the bow, when it is drawn so far. */
const string = (d: number): number => -0.11 - 0.44 * d;
export interface Shot { release: number; land: number; end: number; arrow: Tool; /** Metres that the hand of the string misses its place at the full draw. */ miss: number }
/** The frame near `t` at which all four feet are in the air: then the hand is quiet. */
export function quietNear(r: Rider, t: number, most = 6): number {
  let [best, least] = [Math.round(t), Infinity];
  for (let f = Math.round(t); f <= t + most; f++) { const { g, k, phase } = r.horse.stride(f); const x = g.bob[0] * (phase - g.bob[2]); const d = k * Math.abs(x - Math.round(x)) * 8 + (f - t) * 0.2; if (d < least) [best, least] = [f, d]; }
  return best;
}
/**
 * One arrow, let go near the frame `t` (at least 26 frames after the last one). `mark` is where it ends: a point, or something that
 * moves, such as a shield. `sticks` keeps it there.
 */
export function shoot(book: Book, r: Rider, t: number, mark: Vec3 | ((t: number) => Vec3), o: { on?: string; sticks?: boolean; missed?: boolean; power?: number } = {}): Shot {
  const bow = r.weapon;
  if (!bow || bow.weapon.as !== 'bow') throw new Error(`${r.name}: shooting needs a bow. Give one: { weapon: 'bow' }.`);
  const end = typeof mark === 'function' ? mark : () => mark;
  const release = quietNear(r, Math.max(t, r.busy + 22));
  const t0 = release - 24;
  // The arrow flies in a flat arc, so it is aimed a little higher.
  const eye = add(r.bones(release).top, [0, -0.08, 0]);
  let land = release + 3;
  for (let i = 0; i < 4; i++) land = release + Math.max(2, Math.round(dist(eye, end(land)) / FAST));
  const T = land - release;
  const goal = end(land);
  const lift = (G / 2) * 0.8;
  const v0 = (from: Vec3): Vec3 => add(mul(sub(goal, from), 1 / T), [0, lift * T, 0]);
  const aim = (f: number): Vec3 => norm(v0(add(r.bones(f).top, [0, -0.08, 0])));
  /** How far round the target is, to the side of the bow (that is the left for most people). */
  const round = (f: number) => { const d = aim(f); return wrapPi(yawOf(d) - r.bones(f).yaw) * r.m; };
  // The chest stands square to the arrow, as far as the back allows.
  const twist = clamp(round(release) - 1.15, -1.05, 1.3);
  const back = round(release) > 1.9;
  r.key('alive', t0, t0 + 6, 0.2).key('alive', release - 8, release - 4, 0);
  r.key('twist', t0 + 4, release - 8, twist).key('lean', t0 + 4, release - 8, back ? -0.22 : 0.04).key('sway', t0 + 4, release - 8, back ? -0.12 : 0);
  // Both hands are needed: the reins lie on the neck.
  r.reins('front', t0, t0 + 6, 0).reins('back', t0, t0 + 1, 0);
  const arm = r.build.arm * 2;
  const grip = (f: number): Vec3 => add(r.shoulder(f, 'front'), mul(aim(f), arm * 0.97));
  const up = (d: Vec3): Vec3 => { const u: Vec3 = [0, 1, 0]; return norm(sub(u, mul(d, dot(u, d)))); };
  // Forward over the neck and back over the croup the bow is held aslant, its lower end outside, as horse archers do.
  const tilt = (f: number) => 0.12 + 0.95 * (1 - ramp(Math.abs(round(f)), 0.45, 1.2) + ramp(Math.abs(round(f)), 1.9, 2.6));
  bow.turn(t0 + 2, release - 10, (f) => { const d = aim(f); const u = up(d); const c = tilt(f); const q = r.bones(f).body.r; const a = mul(q, r.m); const s = norm(sub(a, mul(d, dot(a, d)))); return { y: norm(add(mul(u, Math.cos(c)), mul(s, Math.sin(c)))), x: d }; });
  r.hand('front', t0 + 2, release - 10, grip, { elbow: [0.7, -0.5, -0.3] });
  const before = bow.pull;
  const pull = (f: number) => (f < release ? ramp(f, release - 12, release - 4, 'inOut') : Math.max(0, 1 - (f - release) / 0.8) + 0.05 * Math.sin((f - release) * 2.4) * Math.exp(-(f - release) * 0.4) * (f > release + 0.8 ? 1 : 0));
  bow.pull = (f) => (f >= t0 ? pull(f) : before(f));
  // From the plan of the other hand, not from the drawn body: the two arms must not ask each other.
  const nock = (f: number): Vec3 => add(grip(f), mul(aim(f), string(pull(f))));
  // An arrow out of the quiver behind the hip, on the string, and back to the chin.
  const quiver = { right: 0.24, up: 0.02, forward: -0.16 };
  r.hand('back', t0, t0 + 7, quiver, { elbow: [0.8, -0.1, -1] }).hand('back', t0 + 7, release - 12, nock, { arc: 0.1, elbow: [0.9, 0.15, -0.5] });
  const loose = (f: number): Vec3 => add(r.shoulder(f, 'back'), mul(norm(add(mul(aim(release), -0.8), r.dir(f, [0.5, 0.1, 0]))), 0.42));
  r.hand('back', release, release + 3, loose, { ease: 'out', elbow: [0.9, 0.1, -0.5] });

  const arrow = new Tool(r, 'arrow', { hand: r.side('back'), off: true, drawn: true });
  r.after.pop();
  const len = weaponOf('arrow').long;
  const atHand = (f: number) => { const h = r.actor.arm(f, r.side('back')).end; const q = bow.at(f); const w = ramp(f, release - 15, release - 11); const y = norm(lerp3(r.dir(f, [0.1, 0.9, 0.3]), q.x, w)); return { at: h, y, x: norm(sub(q.y, mul(y, dot(q.y, y)))) }; };
  const s0 = add(grip(release), mul(aim(release), string(1)));
  const from = add(s0, mul(aim(release), len));
  const dir = (f: number) => { const u = clamp(f - release, 0, T); return norm(add(mul(sub(goal, from), 1 / T), [0, lift * (T - 2 * u), 0])); };
  const flown = (f: number): Vec3 => { const u = clamp(f - release, 0, T); return add(lerp3(from, goal, u / T), [0, lift * u * (T - u), 0]); };
  const hit = dir(land);
  const stuck = (f: number): Vec3 => add(end(f), mul(hit, 0.03));
  const side: Vec3 = norm(cross(hit, [0, 1, 0.01]));
  arrow.follow(-1e6, (f) => {
    if (f < release) return atHand(f);
    const y = f < land ? dir(f) : hit;
    const tip = f < land ? flown(f) : o.sticks === false ? add(goal, [0, 0, 0]) : stuck(f);
    // It trembles after it has stuck.
    const w = f > land ? 0.12 * Math.exp(-0.25 * (f - land)) * Math.sin((f - land) * 1.9) : 0;
    const q = norm(add(y, mul(side, w)));
    return { at: sub(tip, mul(q, len)), y: q, x: norm(cross(q, side)) };
  });
  book.tool(arrow, t0 + 6, Infinity);
  r.busy = release + 6;
  r.set(release + 6, release + 18, { twist: 0, lean: 0, sway: 0 });
  r.carry(release + 6, release + 18);
  if (r.drives) r.reins('front', release + 10, release + 20, 1);
  book.hit({ frame: land, at: goal, dir: hit, power: o.power ?? 0.4, kind: 'shot', by: r.name, on: o.on, ...(o.missed ? { missed: true } : {}) });
  return { release, land, end: release + 18, arrow, miss: dist(r.actor.arm(release - 1, r.side('back')).end, nock(release - 1)) };
}
