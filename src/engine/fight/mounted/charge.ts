/** A line of riders against people on foot. */
import type { Actor } from '../../actor.ts';
import { add, clamp, dist, mul, norm, rightOf, seeded, type Vec3 } from '../../math.ts';
import type { P2 } from '../../animals/track.ts';
import type { Arming } from '../blades/arm.ts';
import { shieldOf } from '../blades/arm.ts';
import { answerOf, moveOf, type Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { yawOf } from '../space.ts';
import { bodySpot } from '../strikes.ts';
import { beatNear, blow } from './blows.ts';
import { mounted, type Mount } from './couch.ts';
import { endOnFoot, onFoot, takePlace, thrown } from './foot.ts';
import { Book, type MountedFight } from './result.ts';
import type { Rider, RiderOptions } from './rider.ts';
import { nearestTo, send, type Pace } from './ways.ts';

export interface ChargeOptions {
  from: number;
  /** Weapon of the riders who have none: 'sword and shield', 'spear' ... */
  weapon?: RiderOptions['weapon'];
  /** Weapon of the people who stand and block. The others hold a stick. */
  foeWeapon?: Arming;
  gait?: Pace;
  /** Metres that they run on behind the last one. */
  beyond?: number;
  rise?: boolean;
  /** Metres between two riders of a row. */
  lane?: number;
  names?: { riders?: string[]; foes?: string[] };
  seed?: number;
}
/** Where a troop stands: rows of riders behind each other, for `at` and `facing` of the horses. */
export function formation(n: number, o: { at: [number, number]; facing: number; rows?: number; lane?: number; row?: number }): { at: [number, number]; facing: number }[] {
  const rows = o.rows ?? (n > 8 ? 3 : n > 4 ? 2 : 1);
  const per = Math.ceil(n / rows);
  const [f, r] = [[Math.sin(o.facing), Math.cos(o.facing)], rightOf(o.facing)];
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / per);
    const inRow = Math.min(per, n - row * per);
    const x = ((i % per) - (inRow - 1) / 2) * (o.lane ?? 2.4);
    const y = -row * (o.row ?? 3.6);
    return { at: [o.at[0] + r[0] * x + f[0] * y, o.at[1] + r[2] * x + f[1] * y] as [number, number], facing: o.facing };
  });
}
/** The frame before `pass` at which somebody is as far as arm and spear reach. */
export function thrustAt(by: Rider, f: Fighter, pass: number): number {
  const want = by.weapon!.long + 0.27;
  let [best, least] = [pass - 4, Infinity];
  for (let t = pass - 12; t <= pass; t++) { const d = Math.abs(dist(by.shoulder(t, 'back'), f.bodyAt(t, 0.7)) - 0.25 - want); if (d < least) [best, least] = [t, d]; }
  return best;
}
export function charge(riders: Mount[], foes: Actor[], o: ChargeOptions): MountedFight {
  if (!riders.length || !foes.length) throw new Error('charge: give at least one rider and one person on foot: charge([{ who, on }], [foe], { from: 0 }).');
  const book = new Book();
  const r = seeded((o.seed ?? 1) * 911 + 3);
  const troop = riders.map((m, i) => mounted(m, o.names?.riders?.[i] ?? `r${i + 1}`, o.weapon ?? 'sword and shield', (o.seed ?? 1) + i));
  book.riders = troop;
  const T = o.from;
  const mean = (l: Vec3[]): Vec3 => mul(l.reduce((s, v) => add(s, v), [0, 0, 0] as Vec3), 1 / l.length);
  const [me, them] = [mean(troop.map((x) => x.horse.rootAt(T))), mean(foes.map((f) => f.rootAt(T)))];
  const dir = norm([them[0] - me[0], 0, them[2] - me[2]]);
  const right = rightOf(yawOf(dir));
  const along = (p: Vec3) => (p[0] - them[0]) * dir[0] + (p[2] - them[2]) * dir[2];
  const across = (p: Vec3) => (p[0] - them[0]) * right[0] + (p[2] - them[2]) * right[2];
  const place = (x: number, y: number): P2 => [them[0] + dir[0] * x + right[0] * y, them[2] + dir[2] * x + right[2] * y];

  // ---- the lanes: every row runs in the same ones, so that there is room between them
  const lane = o.lane ?? 2.4;
  const order = [...troop].sort((a, b) => along(b.horse.rootAt(T)) - along(a.horse.rootAt(T)));
  const rows: Rider[][] = [];
  for (const x of order) { const last = rows[rows.length - 1]; if (last && along(last[0].horse.rootAt(T)) - along(x.horse.rootAt(T)) < 1.6) last.push(x); else rows.push([x]); }
  const most = Math.max(...rows.map((l) => l.length));
  const lanes = Array.from({ length: most }, (_, i) => (i - (most - 1) / 2) * lane);
  const D = -Math.max(...troop.map((x) => along(x.horse.rootAt(T))));
  if (D < 3) throw new Error(`charge: the first rider stands ${D.toFixed(1)} m before the people. Give them 6 m or more, 9 for a full gallop.`);
  const gait: Pace = o.gait ?? (D > 6 ? 'gallop' : 'canter');
  const behind = Math.max(...foes.map((f) => along(f.rootAt(T)))) + (o.beyond ?? 8);
  const laneOf = new Map<Rider, number>();
  const ends: number[] = [];
  rows.forEach((row, n) => {
    row.sort((a, b) => across(a.horse.rootAt(T)) - across(b.horse.rootAt(T)));
    // A short row takes the lanes that are nearest to where it stands.
    const free = [...lanes];
    while (free.length > row.length) { const m = mean(row.map((x) => x.horse.rootAt(T))); if (Math.abs(free[0] - across(m)) > Math.abs(free[free.length - 1] - across(m))) free.shift(); else free.pop(); }
    row.forEach((x, i) => {
      const y = free[i];
      laneOf.set(x, y);
      const x0 = along(x.horse.rootAt(T));
      const wait = 1 + Math.floor(r() * 4) + n * 2;
      const end = send(x.horse, [place(x0 * 0.62, y), place(-1.5, y), place(behind - n * 2.6, y)], T + wait, gait);
      ends.push(end);
      x.carry(T + wait + 2, T + wait + 18, x.kind === 'spear' && x.weapon!.weapon.name !== 'banner' ? 'couched' : x.weapon?.weapon.name === 'banner' ? 'raised' : 'high');
      x.actor.face('angry', T, 0.3);
      x.carry(end - 8, end + 8, 'rest');
    });
  });
  const animals = troop.map((x) => x.horse);
  const last = Math.max(...ends);
  book.say(`the riders charge`, T, last, troop[0].name);

  // ---- everybody on foot
  let end = last;
  const front = rows[0];
  const plans = foes.map((who, i) => {
    const p = who.rootAt(T);
    const [x, y] = [along(p), across(p)];
    const by = [...front].sort((a, b) => Math.abs(laneOf.get(a)! - y) - Math.abs(laneOf.get(b)! - y))[0];
    return { who, i, x, y, by, passes: nearestTo(by.horse, place(x, laneOf.get(by)!) as [number, number], T, last).frame };
  }).sort((a, b) => a.passes - b.passes);
  const wish = Math.floor(r() * 3);
  const stand: { x: number; y: number }[] = [];
  plans.forEach((q, n) => {
    const { by } = q;
    const L = laneOf.get(by)!;
    const spear = by.kind === 'spear';
    const free = by.weapon && by.weapon.weapon.as !== 'bow' && by.weapon.weapon.name !== 'banner';
    // Those who can be struck stand on the side of the weapon.
    const sideOut = by.m;
    let how: 'blocks' | 'dives' | 'blown' = (['blocks', 'dives', 'blown'] as const)[(n + wish) % 3];
    const hitAt = q.passes - (spear ? 4 : 0);
    if (how === 'blocks' && (!free || by.busy > hitAt - 9 || hitAt - T < 26)) how = 'blown';
    if (how !== 'blocks' && free && n === 0 && by.busy < hitAt - 9 && hitAt - T >= 26) how = 'blocks';
    const s = how === 'blocks' ? sideOut : Math.sign(q.y - L) || (r() < 0.5 ? 1 : -1);
    let y = how === 'blocks' ? L + s * 1.02 : how === 'blown' ? L + s * 1.1 : L + clamp(q.y - L, -0.55, 0.55);
    let x = q.x;
    // Not two in one place.
    for (let k = 0; k < 6 && stand.some((v) => Math.hypot(v.x - x, v.y - y) < 0.95); k++) x += 0.5;
    stand.push({ x, y });
    const f = onFoot(book, q.who, T, { name: o.names?.foes?.[q.i] ?? `f${q.i + 1}`, seed: q.i + 5, weapon: how === 'blocks' ? o.foeWeapon ?? 'sword and shield' : 'stick', foe: by });
    f.others = [];
    const back = yawOf(mul(dir, -1));
    const ready = takePlace(f, T + 3 + Math.floor(r() * 5), place(x, y), back);
    const pass = nearestTo(by.horse, place(x, L) as [number, number], T, last).frame;
    const gone = Math.max(...rows.map((row) => Math.max(...row.map((v) => nearestTo(v.horse, place(x, laneOf.get(v)!) as [number, number], T, last).frame)))) + 14;
    const out = mul(right, s);
    const name = f.name;
    if (how === 'blocks') {
      const hit = spear ? thrustAt(by, f, pass) : beatNear(by.horse, pass, 1);
      by.others = [...by.others, f];
      f.key('alive', hit - 10, hit - 6, 0).set(hit - 9, hit - 2, { h: f.build.hip - 0.1, lean: 0.12 });
      const sh = shieldOf(f, hit);
      // The shield goes up toward the rider.
      if (sh) {
        const up = (t: number) => { const c = f.bones(t).body; return add(f.shoulder(t, 'front'), add(mul(c.f, 0.3), add(mul(out, -0.2), [0, 0.2, 0]))); };
        f.hand('front', hit - 12, hit - 4, up);
        const n0 = norm(add(mul(dir, -0.75), add(mul(out, -0.55), [0, 0.42, 0])));
        const ed: Vec3 = norm([n0[2], 0, -n0[0]]);
        const up0: Vec3 = [n0[1] * ed[2] - n0[2] * ed[1], n0[2] * ed[0] - n0[0] * ed[2], n0[0] * ed[1] - n0[1] * ed[0]];
        sh.turn(hit - 12, hit - 4, () => ({ y: up0[1] < 0 ? mul(up0, -1) : up0, x: up0[1] < 0 ? mul(ed, -1) : ed }));
      }
      const mark = (): Vec3 => { if (!sh) return bodySpot(f, hit, dir, 0.6, 0.02); const v = sh.at(hit); const z: Vec3 = [v.x[1] * v.y[2] - v.x[2] * v.y[1], v.x[2] * v.y[0] - v.x[0] * v.y[2], v.x[0] * v.y[1] - v.x[1] * v.y[0]]; return add(v.at, mul(z, 0.125)); };
      const P = mark();
      const b = blow(by, hit, P, { then: 'high', wind: 15, way: spear ? 'thrust' : 'down', stops: spear ? 0 : 1 });
      void b;
      const power = 0.6 + 0.4 * r();
      const h: Hit = book.hit({ frame: hit, at: P, dir: norm(add(dir, mul(out, 0.45))), power, kind: 'block', by: by.name, on: name });
      if (power > 0.72) { const t = thrown(book, f, hit, add(dir, mul(out, 0.5)), 0.9, { animals, until: gone + 60, by: by.name, air: 15, power: 0.7 }); book.say(`${by.name} strikes the shield of ${name}, who flies`, hit - 14, t.still, by.name, hit, power); book.moment(hit, P, 'heavy', by.name, name); }
      else { const m = answerOf('stagger').perform(f, by, { ...h, dir: norm(add(mul(dir, 0.6), mul(out, 0.7))), power: 0.45 }, moveOf('hook')); f.free = m.free ?? hit + 24; book.say(`${by.name} strikes the shield of ${name}, who staggers`, hit - 14, f.free, by.name, hit, power); }
    } else if (how === 'dives') {
      const t0 = Math.max(ready + 1, pass - 17 - Math.floor(r() * 4));
      const goal = L + s * lane / 2;
      const lat = Math.abs(goal - y);
      const d = add(mul(out, lat), mul(dir, Math.max(0.75, lat * 0.9)));
      const t = thrown(book, f, t0, d, Math.max(0.55, Math.hypot(d[0], d[2]) - 0.3), { animals, until: gone + 60, dive: true, air: 13, power: 0.35 });
      book.say(`${name} dives out of the way`, t0 - 6, t.still, name);
      book.moment(t0 + 6, f.rootAt(t0 + 6), 'dodge', by.name, name, 10);
    } else {
      const t0 = pass + 1;
      const t = thrown(book, f, t0, add(mul(dir, 0.95), mul(out, 0.35)), 0.6, { animals, until: gone + 60, by: by.name, air: 13, power: 0.45 });
      book.say(`the wind of ${by.name} knocks ${name} over`, t0 - 4, t.still, by.name);
    }
    end = Math.max(end, endOnFoot(f, gone, o.rise ?? true));
  });
  return book.finish(end + 6);
}
export type { Fighter };
