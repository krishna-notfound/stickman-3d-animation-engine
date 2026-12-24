/** Archers on horses, camels or elephants, who shoot at people with shields. */
import type { Actor } from '../../actor.ts';
import { add, mul, norm, rightOf, seeded, sub, type Vec3 } from '../../math.ts';
import { shieldOf } from '../blades/arm.ts';
import type { Fighter } from '../rig.ts';
import { yawOf } from '../space.ts';
import { shoot } from './bow.ts';
import { mounted, type Mount } from './couch.ts';
import { endOnFoot, onFoot, takePlace } from './foot.ts';
import { Book, type MountedFight } from './result.ts';
import { nearestTo, send, type Pace } from './ways.ts';

export interface ArchersOptions {
  from: number;
  /** `past`: they gallop past and shoot forward, to the side and backwards. `stand`: the animals stay where they are. */
  how?: 'past' | 'stand';
  /** Arrows of each archer. */
  arrows?: number;
  /** Metres between the way of the animals and the people. */
  away?: number;
  gait?: Pace;
  names?: { riders?: string[]; foes?: string[] };
  seed?: number;
}
export function archers(riders: Mount[], foes: Actor[], o: ArchersOptions): MountedFight {
  if (!riders.length || !foes.length) throw new Error('archers: give at least one archer and one person to shoot at.');
  const book = new Book();
  const r = seeded((o.seed ?? 1) * 331 + 11);
  const troop = riders.map((m, i) => mounted(m, o.names?.riders?.[i] ?? `r${i + 1}`, 'bow', (o.seed ?? 1) + i));
  book.riders = troop;
  const T = o.from;
  const past = (o.how ?? 'past') === 'past';
  const mean = (l: Vec3[]): Vec3 => mul(l.reduce((s, v) => add(s, v), [0, 0, 0] as Vec3), 1 / l.length);
  const them = mean(foes.map((f) => f.rootAt(T)));
  const ends = new Map<object, number>();
  const shooters = troop.filter((x) => x.kind === 'bow');
  if (!shooters.length) throw new Error("archers: nobody has a bow. Leave the weapon out, or give weapon: 'bow'.");
  // ---- the way: past the people, on the side of the bow
  const leads = [...new Set(troop.map((x) => x.horse))].sort((a, b) => dot2(b, them, T) - dot2(a, them, T));
  leads.forEach((h, i) => {
    const p = h.rootAt(T);
    const d = norm([them[0] - p[0], 0, them[2] - p[2]]);
    if (!past) { ends.set(h, T); return; }
    const out = rightOf(yawOf(d));
    const D = Math.hypot(them[0] - p[0], them[2] - p[2]);
    const away = (o.away ?? 3.2) + (i % 3) * 1.9;
    const on = (u: number): [number, number] => [p[0] + d[0] * u + out[0] * away, p[2] + d[2] * u + out[2] * away];
    ends.set(h, send(h, [on(D * 0.45), on(D), on(D + 7.5)], T + 1 + i * 4, o.gait ?? 'gallop'));
  });
  const last = Math.max(T, ...ends.values());
  // ---- the people behind their shields
  const people = foes.map((who, i) => {
    const f = onFoot(book, who, T, { name: o.names?.foes?.[i] ?? `f${i + 1}`, seed: i + 7, weapon: 'sword and shield', foe: shooters[i % shooters.length] });
    const p = f.rootAt(T);
    const q = shooters[i % shooters.length].horse.rootAt(T + 40);
    takePlace(f, T + 2 + i, [p[0], p[2]], yawOf(sub(q, p)));
    return f;
  });
  let end = last;
  const each = Math.max(1, Math.min(4, o.arrows ?? (past ? 2 : 2)));
  const turned = new Map<Fighter, number>();
  // One after the other in time, so that everybody on foot can lift the shield for the next arrow.
  const jobs = shooters.flatMap((x, i) => {
    const h = x.horse;
    const go = ends.get(h)!;
    const at = past ? nearestTo(h, [them[0], them[2]], T, go).frame : T + 40;
    const first = Math.max(T + 28, at - 14 - (each - 1) * 15);
    return Array.from({ length: each }, (_, n) => ({ x, n, i, t: first + n * 30 + i * 5 + Math.floor(r() * 4) }));
  }).sort((a, b) => a.t - b.t);
  for (const { x, n, i, t } of jobs) {
    const f = people[(i + n) % people.length];
    // The shield follows the archer; the arrow stays in it.
    const from = Math.max(turned.get(f) ?? 0, t - 18);
    const sh = shieldOf(f, t);
    const c0 = (g: number) => f.shoulder(g, 'front');
    const way = (g: number) => norm(sub(x.bones(g).top, c0(g)));
    if (sh) {
      const fix = t + 4;
      const w = (g: number) => way(Math.min(g, fix));
      const edge = (g: number): Vec3 => { const n0 = w(g); return norm([n0[2], 0, -n0[0]]); };
      const upright = (g: number): Vec3 => { const [n0, e] = [w(g), edge(g)]; const u: Vec3 = [n0[1] * e[2] - n0[2] * e[1], n0[2] * e[0] - n0[0] * e[2], n0[0] * e[1] - n0[1] * e[0]]; return u[1] < 0 ? mul(u, -1) : u; };
      f.hand('front', from, t - 6, (g) => add(c0(g), add(mul(w(g), 0.42), [0, 0.06, 0])));
      sh.turn(from, t - 6, (g) => ({ y: upright(g), x: edge(g) }));
      const y0 = f.value('yaw', from);
      const want = yawOf(way(t));
      f.key('yaw', from, t - 4, y0 + Math.max(-0.8, Math.min(0.8, Math.atan2(Math.sin(want - y0), Math.cos(want - y0)))));
    }
    const spot = [0.1 * (r() - 0.5), 0.14 * (r() - 0.3)];
    const mark = (g: number): Vec3 => { if (!sh) return f.bodyAt(g, 0.6); const q = sh.at(g); const z: Vec3 = [q.x[1] * q.y[2] - q.x[2] * q.y[1], q.x[2] * q.y[0] - q.x[0] * q.y[2], q.x[0] * q.y[1] - q.x[1] * q.y[0]]; return add(add(q.at, mul(z, 0.11)), add(mul(q.x, spot[0]), mul(q.y, spot[1]))); };
    const s = shoot(book, x, t, mark, { on: f.name });
    turned.set(f, s.land + 4);
    f.pulse('lean', s.land, -0.1, 2, 1, 8).pulse('h', s.land, -0.03, 2, 0, 7).face('effort', s.land - 2, 0.6);
    x.foe = f;
    x.actor.lookAt((g) => f.bodyAt(g, 0.7), t - 20);
    book.say(`${x.name} shoots at ${f.name}, the shield stops it`, s.release - 24, s.land + 8, x.name, s.land, 0.4);
    if (n === each - 1) book.moment(s.release, x.bones(s.release).top, 'heavy', x.name, f.name, s.land - s.release + 6);
    end = Math.max(end, s.end + 6, s.land + 14);
  }
  for (const f of people) end = Math.max(end, endOnFoot(f, end, true));
  return book.finish(end + 4);
}
const dot2 = (h: { rootAt: (t: number) => Vec3 }, to: Vec3, t: number) => { const p = h.rootAt(t); return -Math.hypot(p[0] - to[0], p[2] - to[2]); };
