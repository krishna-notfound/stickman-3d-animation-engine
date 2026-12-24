/** One rider against one person on foot: passes, a blow that is ducked, one on the shield, and an end for one of them. */
import type { Actor } from '../../actor.ts';
import { add, mul, norm, rightOf, seeded, type Vec3 } from '../../math.ts';
import type { P2 } from '../../animals/track.ts';
import type { Arming } from '../blades/arm.ts';
import { answerOf, moveOf } from '../moves.ts';
import { yawOf } from '../space.ts';
import { beatNear, blow } from './blows.ts';
import { mounted, type Mount } from './couch.ts';
import { braces, endOnFoot, onFoot, takePlace, thrown, thrustAt } from './foot.ts';
import { unhorse } from './leave.ts';
import { Book, type MountedFight } from './result.ts';
import { nearestTo, paceFor, send, type Pace } from './ways.ts';

export interface AgainstOptions {
  from: number;
  /** The rider, or the one on foot, who pulls the other one out of the saddle. */
  winner?: 'rider' | 'foe';
  passes?: number;
  weapon?: Arming; foeWeapon?: Arming;
  gait?: Pace;
  names?: [string, string];
  rise?: boolean;
  seed?: number;
}
export function against(R: Mount, F: Actor, o: AgainstOptions): MountedFight {
  const book = new Book();
  const [rn, fn] = o.names ?? ['rider', 'foe'];
  const seed = o.seed ?? 1;
  const r = mounted(R, rn, o.weapon ?? 'sword', seed);
  book.riders = [r];
  const rnd = seeded(seed * 577 + 5);
  const f = onFoot(book, F, o.from, { name: fn, seed: seed + 9, weapon: o.foeWeapon ?? 'sword and shield', foe: r });
  r.foe = f;
  r.others = [f];
  f.others = [];
  r.actor.face('angry', o.from, 0.3).lookAt((t) => f.headAt(t), o.from);
  const spear = r.kind === 'spear';
  const n = Math.max(1, Math.min(4, o.passes ?? 2));
  let t = o.from;
  let end = t;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const p = r.horse.rootAt(t);
    const q = f.rootAt(Math.max(t, f.free));
    const D = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const dir: Vec3 = norm([q[0] - p[0], 0, q[2] - p[2]]);
    const right = rightOf(yawOf(dir));
    const lane = mul(right, -r.m * 0.98);
    const on = (u: number): P2 => [q[0] + dir[0] * u + lane[0], q[2] + dir[2] * u + lane[2]];
    // The one on foot turns to the rider while the animal comes.
    const ready = takePlace(f, Math.max(t + 2, f.free), [q[0], q[2]], yawOf(mul(dir, -1)));
    const go = send(r.horse, [on(-D * 0.5), on(0), on(last ? 6.5 : 4.4)], Math.max(t + 1, ready - 24), o.gait ?? paceFor(D * 0.8));
    const start = Math.max(t + 1, ready - 24);
    const pass = nearestTo(r.horse, on(0) as [number, number], start, go).frame;
    const hit = spear ? thrustAt(r, f, pass, dir) : beatNear(r.horse, pass, 1);
    const out = mul(right, r.m);
    r.carry(Math.max(start, r.busy) + 2, Math.max(start, r.busy) + 16, spear ? 'couched' : 'high');
    end = go;
    if (last && o.winner === 'foe') {
      // Under the blow, both hands on the arm that struck, and the animal runs on alone.
      const top = add(f.headAt(hit - 8), [0, 0.12, 0]);
      f.set(hit - 9, hit - 2, { h: f.build.hip - 0.24, lean: 0.3 }).key('alive', hit - 9, hit - 6, 0);
      const b = blow(r, hit, add(top, mul(out, -0.12)), { stay: true, wind: 14, way: spear ? 'thrust' : 'down' });
      book.hit({ frame: hit, at: b.at, dir, power: 0.6, kind: r.kind === 'mace' ? 'slam' : 'blade', by: rn, on: fn, missed: true });
      const grab = hit + 2;
      for (const h of ['front', 'back'] as const) f.hand(h, hit - 5, grab, (g) => add(add(r.bones(Math.min(g, grab)).hips, mul(r.bones(Math.min(g, grab)).trunk.u, h === 'front' ? 0.12 : 0.3)), mul(out, 0.17)), { ease: 'inOut' });
      f.set(grab - 2, grab + 6, { h: f.build.hip - 0.06, lean: -0.15 });
      const u = unhorse(r, grab, norm(add(mul(dir, -1), mul(out, -0.12))), { by: fn, rise: o.rise ?? true, dist: 0.7, air: 19, clear: [r.horse], book });
      f.hand('front', grab + 4, grab + 12, { right: -0.2, up: 0.3, forward: 0.3 }).hand('back', grab + 4, grab + 12, { right: 0.2, up: 0.3, forward: 0.3 });
      f.free = grab + 24;
      f.face('effort', hit - 6, 0.6).face('smug', u.land + 8, 0.4);
      book.foes.push(u.fighter);
      book.hits.push({ frame: grab, at: r.bones(grab).hips, dir: mul(dir, -1), power: 0.9, kind: 'throw', by: fn, on: rn }, ...u.hits);
      book.moment(grab, r.bones(grab).hips, 'throw', fn, rn, 20);
      book.say(`${fn} ducks and pulls ${rn} out of the saddle`, hit - 10, u.still, fn, grab, 0.9);
      end = Math.max(go, u.fighter.free, endOnFoot(f, u.still + 10, true));
      return book.finish(end + 6);
    }
    if (!last && (i % 2 === 0) === rnd() < 0.7) {
      const top = add(f.headAt(hit - 10), [0, 0.14, 0]);
      const h = book.hit({ frame: hit, at: top, dir, power: 0.6, kind: 'blade', by: rn, on: fn, missed: true });
      f.set(hit - 8, hit - 2, { h: f.build.hip - 0.34, lean: 0.5, shiftF: -0.05 }).key('alive', hit - 8, hit - 5, 0).set(hit + 5, hit + 15, { h: f.build.hip - 0.06, lean: 0.1, shiftF: 0 });
      blow(r, hit, top, { wind: 14, way: spear ? 'thrust' : 'down' });
      f.face('shock', hit - 8, 1);
      f.free = hit + 18;
      book.moment(hit, h.at, 'dodge', rn, fn);
      book.say(`${rn} strikes, ${fn} ducks`, hit - 14, hit + 14, rn, hit, 0.6);
    } else {
      const P = braces(f, r, hit, dir, out);
      blow(r, hit, P, { wind: 14, way: spear ? 'thrust' : 'down', stops: spear ? 0 : 1 });
      const h = book.hit({ frame: hit, at: P, dir: norm(add(dir, mul(out, 0.45))), power: last ? 1 : 0.65, kind: 'block', by: rn, on: fn });
      if (last) {
        const w = thrown(book, f, hit, add(dir, mul(out, 0.6)), 1.1, { animals: [r.horse], until: go + 40, by: rn, air: 17, power: 0.8 });
        book.moment(hit, P, 'finish', rn, fn, 22);
        book.say(`${rn} strikes the shield, ${fn} flies`, hit - 14, w.still, rn, hit, 1);
        r.carry(go - 8, go + 6, 'raised');
        end = Math.max(go, endOnFoot(f, Math.max(go, w.still + 14), o.rise ?? true));
        return book.finish(end + 20);
      }
      const m = answerOf('stagger').perform(f, r, { ...h, dir: norm(add(mul(dir, 0.5), mul(out, 0.8))), power: 0.45 }, moveOf('hook'));
      f.free = m.free ?? hit + 24;
      book.moment(hit, P, 'heavy', rn, fn);
      book.say(`${rn} strikes the shield, ${fn} staggers`, hit - 14, f.free, rn, hit, 0.65);
    }
    t = Math.round(Math.max(go, f.free) + 4);
  }
  return book.finish(end);
}
