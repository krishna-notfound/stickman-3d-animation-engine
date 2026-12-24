/** Two riders with blades: they circle round each other shoulder to shoulder, or pass at a gallop, and the blades meet. */
import { nearest } from '../../custom.ts';
import { add, lerp3, mul, norm, rightOf, seeded, sub, type Vec3 } from '../../math.ts';
import type { P2 } from '../../animals/track.ts';
import { beatNear, blow, type BlowWay } from './blows.ts';
import { jolt, mounted, type Mount } from './couch.ts';
import { unhorse } from './leave.ts';
import { Book, type MountedFight } from './result.ts';
import type { Rider, RiderOptions } from './rider.ts';
import { ghost, meet, passing, send, type Pace } from './ways.ts';

export interface DuelOptions {
  from: number;
  /** `circle` round each other, or `pass` at full speed and turn again. */
  how?: 'circle' | 'pass';
  /** How many times the blades meet (circle), or how many times they pass. */
  blows?: number;
  winner?: 'a' | 'b' | 'none';
  names?: [string, string];
  weapons?: RiderOptions['weapon'];
  gait?: Pace;
  rise?: boolean;
  seed?: number;
}
/** The blades of two riders meet at one point between them on the frame `hit`. */
export function clash(book: Book, a: Rider, b: Rider, hit: number, o: { high?: number; power?: number; stops?: number; wind?: number; along?: Vec3; stay?: boolean } = {}): Vec3 {
  const [p, q] = [a.shoulder(hit, 'back'), b.shoulder(hit, 'back')];
  const M = add(lerp3(p, q, 0.5), [0, o.high ?? 0, 0]);
  // Each blade stays on the side it comes from: they touch and do not pass through each other.
  const d = o.along ?? norm(sub(a.horse.rootAt(hit + 1), a.horse.rootAt(hit - 1)));
  const t = [a, b].map((r) => r.weapon!.thick);
  const stops = o.stops ?? 2;
  const ways: [BlowWay, BlowWay] = (o.high ?? 0) < -0.12 ? ['down', 'up'] : ['down', 'down'];
  const reach = (r: Rider) => (r.weapon!.weapon.as === 'mace' ? 0.5 : r.weapon!.long * 0.62);
  // Each keeps clear of the body of the other one, which moves with its own blow: a second look settles both.
  const jobs = [a, b].map((r, i) => { const [back, busy] = [r.mark(), r.busy]; return () => { back(); r.busy = busy; blow(r, hit, add(M, mul(d, i ? t[1] : -t[0])), { way: ways[i], along: reach(r), stops, wind: o.wind, stay: o.stay }); }; });
  for (let i = 0; i < 2; i++) for (const j of jobs) j();
  book.hit({ frame: hit, at: M, dir: norm(sub(q, p)), power: o.power ?? 0.6, kind: 'clash', by: a.name, on: b.name });
  return M;
}
/** One loses the weapon and the seat, to the side away from the other one. */
function throwDown(book: Book, win: Rider, lose: Rider, hit: number, at: Vec3, rise: boolean): number {
  const away = norm(sub(lose.horse.rootAt(hit), win.horse.rootAt(hit)));
  const u = unhorse(lose, hit + 1, away, { by: win.name, rise, dist: 1.0, air: 20, power: 0.7, clear: [win.horse, lose.horse], book });
  book.foes.push(u.fighter);
  book.hits.push(...u.hits);
  book.moment(hit, at, 'finish', win.name, lose.name, 26);
  book.say(`${win.name} strikes the weapon away and ${lose.name} falls`, hit - 10, u.still, win.name, hit, 1);
  return Math.max(u.fighter.free, u.still + 20);
}
export function duel(A: Mount, B: Mount, o: DuelOptions): MountedFight {
  const how = o.how ?? 'circle';
  if (!['circle', 'pass'].includes(how)) throw new Error(`duel: how "${how}" is not known. Use circle or pass.${nearest(how, ['circle', 'pass']) ? ` Did you mean "${nearest(how, ['circle', 'pass'])}"?` : ''}`);
  const book = new Book();
  const [an, bn] = o.names ?? ['a', 'b'];
  const seed = o.seed ?? 1;
  const r = seeded(seed * 613 + 7);
  const [a, b] = [mounted(A, an, o.weapons ?? 'sword and shield', seed), mounted(B, bn, o.weapons ?? 'sword and shield', seed + 3)];
  book.riders = [a, b];
  for (const x of [a, b]) { x.foe = x === a ? b : a; x.others = [x.foe]; x.actor.face('angry', o.from, 0.3).lookAt((f) => x.foe!.headAt(f), o.from); }
  const win = o.winner === 'b' ? b : a;
  const lose = win === a ? b : a;
  const decided = o.winner !== 'none';
  const rise = o.rise ?? true;
  let end = o.from;

  if (how === 'pass') {
    const n = Math.max(1, Math.min(4, o.blows ?? 2));
    let t = o.from;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1 && decided;
      const m = meet(a.horse, b.horse, { from: t, lane: 1.5, pass: 'right', ahead: 0.25, gait: o.gait });
      for (const x of [a, b]) x.carry(m.a.start + 4, m.a.start + 18, 'high');
      const M = clash(book, a, b, m.hit, { high: 0.12 - 0.3 * r(), power: last ? 1 : 0.75, along: m.dir });
      book.say(`${an} and ${bn} pass, the blades meet`, m.a.start, m.hit + 10, an, m.hit, last ? 1 : 0.75);
      end = Math.max(m.a.end, m.b.end);
      if (last) { end = Math.max(end, throwDown(book, win, lose, m.hit, M, rise)); lose.horse.lookAt((f) => lose.actor.headPoint(f), m.b.end); }
      else book.moment(m.hit, M, 'clash', an, bn);
      t = Math.round(end + 6);
    }
    return book.finish(end + 20);
  }

  // ---- round each other, the arms with the swords inside
  const [p, q] = [a.horse.rootAt(o.from), b.horse.rootAt(o.from)];
  const D = Math.hypot(q[0] - p[0], q[2] - p[2]);
  if (D < 4.5) throw new Error(`duel: the two animals stand ${D.toFixed(1)} m apart. Give them 5 to 12 m to come together.`);
  const dir: Vec3 = [(q[0] - p[0]) / D, 0, (q[2] - p[2]) / D];
  const right = rightOf(Math.atan2(dir[0], dir[2]));
  const C: Vec3 = lerp3(p, q, 0.5);
  const big = Math.max(a.horse.look.build.length * a.horse.size, b.horse.look.build.length * b.horse.size) / 0.82;
  const R = 1.15 * big;
  const blows = Math.max(1, Math.min(7, o.blows ?? 4));
  const every = 25;
  const gait = o.gait ?? 'trot';
  const turn = (sign: 1 | -1, laps: number): P2[] => {
    const at = (w: number): P2 => { const v = add(C, add(mul(right, -sign * R * Math.cos(w)), mul(dir, sign * R * Math.sin(w)))); return [v[0], v[2]]; };
    const line = (s: number): P2 => { const v = add(C, add(mul(right, -sign * R), mul(dir, sign * s))); return [v[0], v[2]]; };
    const n = Math.round(laps * 8);
    const out = add(mul(right, sign * Math.sin((n * Math.PI) / 4)), mul(dir, sign * Math.cos((n * Math.PI) / 4)));
    const e = at((n * Math.PI) / 4);
    return [line(-1.5 * big), ...Array.from({ length: n + 1 }, (_, i) => at((i * Math.PI) / 4)), [e[0] + out[0] * 4.5, e[1] + out[2] * 4.5]];
  };
  // How long a lap takes, asked from a copy that runs it.
  const T = o.from + 2;
  const laps0 = 2;
  const enter = (h: Rider['horse'], way: P2[]) => { const g = ghost(h); const e = send(g, way, T, gait); const first = passing(g, way[1], T, e); return { in: first, lap: passing(g, way[9], first + 12, e) - first }; };
  const [ga, gb] = [enter(a.horse, turn(1, laps0)), enter(b.horse, turn(-1, laps0))];
  const lap = (ga.lap + gb.lap) / 2;
  const laps = Math.max(0.75, Math.ceil(((blows - 1) * every + 18) / lap * 8) / 8);
  const meetAt = Math.max(ga.in, gb.in);
  const ea = send(a.horse, turn(1, laps), T + meetAt - ga.in, gait);
  const eb = send(b.horse, turn(-1, laps), T + meetAt - gb.in, gait);
  book.say(`${an} and ${bn} close in and circle`, T, meetAt, an);
  let h = meetAt;
  for (let i = 0; i < blows; i++) {
    const hit = beatNear(a.horse, h + (i ? 0 : 1), 3);
    const last = i === blows - 1 && decided;
    const high = last ? 0.05 : [0.16, -0.22, 0.02, -0.12][(i + Math.floor(r() * 3)) % 4];
    const M = clash(book, i % 2 ? b : a, i % 2 ? a : b, hit, { high, power: last ? 1 : 0.5 + 0.25 * r(), wind: 13, along: norm(sub((i % 2 ? b : a).horse.rootAt(hit + 1), (i % 2 ? b : a).horse.rootAt(hit - 1))) });
    book.say(`${i % 2 ? bn : an} strikes, the blades meet`, hit - 13, hit + 8, i % 2 ? bn : an, hit);
    if (last) end = throwDown(book, win, lose, hit, M, rise);
    else if (i === 1 || i === blows - 2) book.moment(hit, M, 'clash', an, bn, 9);
    if (!last) jolt(i % 2 ? a : b, hit, mul(norm(sub((i % 2 ? b : a).horse.rootAt(hit), (i % 2 ? a : b).horse.rootAt(hit))), -1), 0.35);
    h = hit + every;
  }
  end = Math.max(end, ea, eb);
  if (decided) { lose.horse.lookAt((f) => lose.actor.headPoint(f), eb); win.carry(ea - 6, ea + 8, 'raised'); win.actor.face('happy', ea, 0.6); }
  return book.finish(end + 24);
}
