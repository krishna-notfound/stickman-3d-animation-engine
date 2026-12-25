/** Throwing stars out of the pouch: a short flick, a flat spinning flight, and the star sticks where it was aimed. */
import type { Actor, Side } from '../actor.ts';
import { add, dist, forwardOf, mul, norm, sub, type Vec3 } from '../math.ts';
import { Tool } from '../fight/blades/tool.ts';
import { cross } from '../fight/space.ts';
import { sized, weaponOf } from '../fight/blades/weapons.ts';
import type { Gear } from './gear.ts';
import { STAR } from './guns.ts';

export interface StarThrow { release: number; hit: number; at: Vec3; side: Side }
/** `count` stars, one after the other every `gap` frames. The target is a point of the world: a post, a door, a shield. Returns when each leaves the hand and when it hits. */
export function throwStars(a: Actor, gear: Gear, stand: ConstructorParameters<typeof Tool>[0], target: Vec3 | ((n: number) => Vec3), t: number, o: { count?: number; gap?: number; side?: Side; speed?: number; stick?: boolean } = {}): StarThrow[] {
  const side = o.side ?? 'R';
  const k = side === 'R' ? 1 : -1;
  const gap = Math.max(9, o.gap ?? 11);
  const tall = a.build.torso / 0.5;
  const at = (n: number) => (typeof target === 'function' ? target(n) : add(target, [0.05 * Math.sin(n * 2.3), 0.09 * n, 0.05 * Math.cos(n * 2.3) - 0.05]));
  const pouch = gear.holsters.findIndex((h) => h.weapon.name.startsWith('throwing star'));
  const w = sized(weaponOf('throwing star'), STAR * Math.min(1, tall));
  const list: StarThrow[] = [];
  a.lookAt(at(0), t - 3);
  for (let n = 0; n < (o.count ?? 1); n++) {
    // Each hand gets its orders one after the other.
    const s = n ? Math.max(t + n * gap, list[n - 1].release + 1) : t;
    const [grab, release] = [s + (n ? 3 : 6), s + (n ? 8 : 13)];
    const star = new Tool(stand, w, { hand: side, drawn: true });
    // Out of the pouch at the hip, across the chest, and away with a turn of the wrist.
    a.hand(side, s, (q) => { const h = pouch >= 0 ? gear.spot(pouch, q) : null; return h ?? a.bodyPoint(q, 0.2 * k, 0.1 * tall, -0.02); }, { frames: grab - s });
    a.hand(side, grab, { right: -0.12 * k * tall, up: 0.52 * tall, forward: 0.2 * tall }, { frames: release - grab - 3, ease: 'out' });
    a.hand(side, release - 3, { right: 0.24 * k * tall, up: 0.5 * tall, forward: 0.42 * tall }, { frames: 3, ease: 'in' });
    a.hand(side, release, { right: 0.4 * k * tall, up: 0.4 * tall, forward: 0.3 * tall }, { frames: 5, ease: 'out', until: release + 6, out: 9 });
    a.pulse('twist', s, -0.3 * k, release - s - 3, 0, 4).pulse('twist', release - 3, 0.35 * k, 3, 2, 8).pulse('crouch', s, 0.05, 6, release - s, 8);
    const goal = at(n);
    const from = a.handPoint(release, side);
    const hit = release + Math.max(4, Math.round(dist(from, goal) / (o.speed ?? 0.62)));
    const way = norm(sub(goal, from));
    star.hide(-1e6);
    star.take(grab, side);
    star.turn(grab - 2, grab - 1, { y: [0, 0.3, 1], x: [1, 0, 0] }, 'linear');
    // It flies flat, edge ahead, and stops with one point in the wood.
    // Tipped to one side, so that it is a star and not a line for whoever stands beside.
    const level = norm(Math.abs(way[1]) > 0.9 ? forwardOf(0) : cross([0, 1, 0], way));
    const flat = norm(add(mul(level, 0.72), mul(cross(way, level), 0.69)));
    const rest = { at: sub(goal, mul(way, w.long * 0.5)), y: way, x: flat };
    const T = hit - release;
    const start = from;
    star.follow(release, (q) => {
      const u = Math.min(1, Math.max(0, (q - release) / T));
      const p: Vec3 = [start[0] + (rest.at[0] - start[0]) * u, start[1] + (rest.at[1] - start[1]) * u + 0.02 * T * u * (1 - u) * 0.6, start[2] + (rest.at[2] - start[2]) * u];
      const turn = (1 - u) * T * 1.9;
      const [c, d] = [Math.cos(turn), Math.sin(turn)];
      return { at: p, y: norm(add(mul(way, c), mul(flat, d))), x: norm(sub(mul(flat, c), mul(way, d))) };
    });
    if (o.stick !== false) star.lay(hit, rest, false); else star.hide(hit);
    gear.loose.push(star);
    list.push({ release, hit, at: goal, side });
  }
  a.note('throwAt', t, list[list.length - 1].release + 6);
  return list;
}
