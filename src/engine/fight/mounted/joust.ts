/** Two riders with lances gallop at each other. One of them ends on the ground, dizzy and unhurt. */
import { add, mul, norm, rightOf, type Vec3 } from '../../math.ts';
import { headSpot } from '../strikes.ts';
import { bodySpot } from '../strikes.ts';
import { couch, jolt, mounted, shatter, type Mount } from './couch.ts';
import { unhorse } from './leave.ts';
import { Book, type MountedFight } from './result.ts';
import type { Rider } from './rider.ts';
import { meet, type Pace } from './ways.ts';

export interface JoustOptions {
  from: number;
  /** Who stays in the saddle. */
  winner?: 'a' | 'b' | 'none';
  /** How many times they ride at each other, 1 to 3. The last one decides. */
  passes?: number;
  names?: [string, string];
  /** The one who fell gets up again. */
  rise?: boolean;
  gait?: Pace;
  seed?: number;
}
/** Metres between the two lines on which they run. */
const LANE = 1.35;
/** Where the lance meets somebody: the middle of the shield, or the chest. */
const markOn = (on: Rider, dir: Vec3) => (t: number): Vec3 => { const s = on.shieldFace(t); return s ? s.at : bodySpot(on, t, dir, 0.62, 0.03); };

export function joust(A: Mount, B: Mount, o: JoustOptions): MountedFight {
  const book = new Book();
  const [an, bn] = o.names ?? ['a', 'b'];
  const seed = o.seed ?? 1;
  const [a, b] = [mounted(A, an, 'lance and long shield', seed), mounted(B, bn, 'lance and long shield', seed + 3)];
  book.riders = [a, b];
  for (const r of [a, b]) { r.foe = r === a ? b : a; r.others = [r === a ? b : a]; r.actor.face('angry', o.from, 0.3).lookAt((f) => r.foe!.headAt(f), o.from); }
  const passes = Math.max(1, Math.min(3, o.passes ?? 1));
  let t = o.from;
  let end = t;
  for (let n = 0; n < passes; n++) {
    const last = n === passes - 1 && o.winner !== 'none';
    if (n) for (const r of [a, b]) for (const w of r.windows.keys()) void w;
    // The lances cross over the necks of the horses: each has the shield on the side of the other one.
    const m = meet(a.horse, b.horse, { from: t, lane: LANE, pass: 'left', ahead: 1.62, gait: o.gait, beyond: 7 });
    const hit = m.hit;
    const dirs: [Vec3, Vec3] = [m.dir, mul(m.dir, -1)];
    book.say(`${an} and ${bn} gallop at each other`, m.a.start, hit, an);
    for (const r of [a, b]) r.shield(hit - 26, hit - 12, [-0.62, 0.05, 0.78]);
    const win = o.winner === 'b' ? b : a;
    [a, b].forEach((r, i) => {
      const foe = i ? a : b;
      const d = dirs[i];
      const lost = last && r !== win;
      // The lance of the one who loses passes over the shoulder of the other one.
      const mark = lost ? (f: number) => add(headSpot(foe, f, d, 0, 0), add(mul(rightOf(Math.atan2(d[0], d[2])), 0.42), [0, 0.12, 0])) : markOn(foe, d);
      const c = couch(r, hit, mark, { lifts: lost ? 1.4 : undefined });
      const dir = norm(add(d, mul(rightOf(Math.atan2(d[0], d[2])), -0.35)));
      const power = last ? 1 : 0.7;
      book.hit({ frame: hit, at: c.at, dir, power: lost ? 0.3 : power, kind: 'block', by: r.name, on: foe.name, ...(lost ? { missed: true } : {}) });
    });
    if (!last) {
      const broken = passes > 1 && n < passes - 1;
      [a, b].forEach((r, i) => { jolt(r, hit, dirs[1 - i], 0.9); });
      book.moment(hit, markOn(b, dirs[0])(hit), 'clash', an, bn);
      book.say(`both lances meet the shields`, hit - 6, hit + 14, an, hit, 0.7);
      end = Math.max(m.a.end, m.b.end);
      if (!broken) { for (const [i, r] of [a, b].entries()) shatter(book, r, hit, dirs[i]); end += 12; }
      t = Math.round(end + 8);
      continue;
    }
    const lose = win === a ? b : a;
    const wd = dirs[win === a ? 0 : 1];
    shatter(book, win, hit, add(wd, mul(rightOf(Math.atan2(wd[0], wd[2])), 0.5)));
    // Back over the croup, and a little away from the line of the other horse.
    const push = norm(add(mul(wd, 1), mul(rightOf(Math.atan2(wd[0], wd[2])), -0.55)));
    const u = unhorse(lose, hit, push, { by: win.name, rise: o.rise ?? true, dist: 1.05, clear: [win.horse, lose.horse], book });
    book.foes.push(u.fighter);
    book.hits.push(...u.hits);
    book.moment(hit, markOn(win === a ? b : a, wd)(hit), 'finish', win.name, lose.name, 24);
    book.say(`${win.name} throws ${lose.name} out of the saddle`, hit - 6, u.still, win.name, hit, 1);
    jolt(win, hit, mul(wd, -1), 0.35);
    // The horse without a rider runs on, stops and looks back.
    const [we, le] = win === a ? [m.a.end, m.b.end] : [m.b.end, m.a.end];
    lose.horse.lookAt((f) => u.fighter.headAt(f), le + 4);
    end = Math.max(we, u.fighter.free, u.still + 20);
    win.carry(we - 10, we + 6, 'raised');
    win.actor.face('happy', we, 0.8);
    book.say(`${win.name} lifts the lance`, we - 10, we + 30, win.name);
    end = Math.max(end, we + 30);
  }
  return book.finish(end);
}
