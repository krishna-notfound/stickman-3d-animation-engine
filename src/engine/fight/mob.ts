/**
 * One against many, as in mass cinema: they stand round him, come one after another or two at once, and are thrown to all
 * sides. He stays calm. `mob(hero, foes, { from, seconds })` writes it; everything comes back as from `fight()`.
 */
// Whoever asks for a fight needs every move, and first of all, so that they are always entered in the same order.
import './all.ts';
import { noteBout } from '../gaze.ts';
import { poseAboard, together } from '../aboard.ts';
import type { Actor } from '../actor.ts';
import { arm, armsOf, inHand, stanceWith, weaponsOf, type Arming } from './blades/arm.ts';
import { draw, pickUp } from './blades/acts.ts';
import { untangle } from './blades/check.ts';
import { movesWith } from './blades/compose.ts';
import { stopTwo } from './blades/heavy.ts';
import { takesFor } from './blades/takes.ts';
import type { Tool } from './blades/tool.ts';
import { add, clamp, mul, rightOf, seeded, type Vec3 } from '../math.ts';
import { depthIn } from './check.ts';
import { getUp } from './falls.ts';
import { groundPunch, heroLanding } from './hero.ts';
import { doAct, answerOf, moveOf, movesOf, styleOf, type AnswerName, type Hit, type StyleName } from './moves.ts';
import { Fighter, type Place } from './rig.ts';
import { exchange, type Beat, type Best } from './script.ts';
import { flatDist } from './space.ts';
import { guard } from './stances.ts';
import { facing, plant, shuffle, travel } from './steps.ts';
import { dirTo } from './strikes.ts';
import type { Wish } from './skill/able.ts';
import { writeMany } from './skill/many.ts';
import type { Stakes, Why } from './skill/mind.ts';

export interface MobOptions {
  from: number; seconds?: number; seed?: number; mood?: 'comic' | 'serious';
  /** Moves of the hero, and how the others fight. */
  style?: StyleName; foesStyle?: StyleName;
  /** How it ends: a fist in the ground that throws all who still stand, the last one alone, or nobody dares any more. */
  finish?: 'ground punch' | 'last one' | 'run away';
  /** He comes down from the sky into the middle. */
  enters?: 'lands';
  /** What they fight with: `{ hero: 'staff', foes: ['sword', 'stick'] }`. The list is used again and again for more foes. */
  weapons?: { hero?: Arming; foes?: Arming | (Arming | null)[] };
  /**
   * He takes their weapons and uses them: how often he goes for it, 0 to 1, when somebody comes at him with one and his own hand is empty. He strikes
   * the next ones with it, throws it at another, and is empty-handed again. Whoever lost his weapon is not the same any more: he hesitates, looks for
   * another one, or runs. Without it nobody loses anything.
   */
  steals?: number;
  /** Radius of the ring round him. */
  ring?: number;
  /** How often one who fell gets up and tries again. */
  again?: number;
  view?: Vec3; place?: Place; names?: { hero: string; foes?: string[] };
  /**
   * Who they are for this one fight: `{ hero: 'master boxing', foes: ['basic', 'trained'] }`, the list is used again and again. As soon as somebody
   * has a profile, or `stakes` or `winner` is given, all fight with level, art and mind: then he can be hit, and he can lose.
   */
  fighters?: { hero?: Wish; foes?: Wish | (Wish | null)[] };
  stakes?: Stakes;
  /** Who is left standing. Without it levels and number decide. */
  winner?: 'hero' | 'foes';
}
export interface Mob { hits: Hit[]; beats: Beat[]; end: number; best: Best[]; hero: Fighter; foes: Fighter[]; script: string[]; /** Every weapon of the fight, for `<Weapons of={...} />`. */ arms: Tool[]; /** Every decision with its reason. Empty without levels. */ why: Why[]; /** Who is left standing, in a fight with levels. */ winner?: 'hero' | 'foes' }

const near = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
/** Places round the hero: both sides and behind, never between him and the viewer. */
export function ringPlaces(n: number, view: number): number[] {
  const wide = [80, -80, 114, -114, 48, -48, 146, -146, 97, -97, 63, -63];
  return Array.from({ length: n }, (_, i) => view + ((wide[i % wide.length] + Math.floor(i / wide.length) * 11) * Math.PI) / 180);
}

/** One against many. See `MobOptions`; every hit, beat and good moment comes back as from `fight()`. */
export function mob(H: Actor, F: Actor[], o: MobOptions): Mob {
  if (!F.length) throw new Error('mob(hero, foes, ...): give at least one foe. For two people use fight(a, b, ...).');
  together([H, ...F], o.from, 'mob()');
  const wish = o.seconds ?? 14;
  const minds = !!(o.fighters || o.stakes || o.winner || H.look.fights || F.some((x) => x.look.fights));
  const write = minds ? writeMany : writeOld;
  const off = (m: Mob) => (m.end - o.from) / 30 - wish;
  // Written several times, with more or less in the middle and other choices, until the length is right and nobody stands in
  // somebody else. The first one that is good is taken, so the same wish always gives the same fight.
  const faults = (m: Mob) => Math.max(0, Math.abs(off(m)) - 1) + 12 * crowded(m, o.from) + (o.steals ? 100 * inSomebody(m, o.from) : 0);
  let best = write(H, F, o, 0);
  let least = faults(best);
  for (let i = 1, ask = wish - off(best) * 0.75; i < (o.steals ? 30 : 12) && least > 0.6; i++) {
    const other = write(H, F, { ...o, seconds: Math.max(4, ask) }, i >> 1);
    const n = faults(other);
    if (Math.abs(off(other)) > 1) ask -= off(other) * 0.5;
    if (n < least) [best, least] = [other, n];
  }
  if (best.arms.length > 1) for (let i = 0; i < 3 && untangle(best.arms, o.from, best.end); i++);
  best.hero.hold(best.end, o.enters === 'lands' ? { in: 0 } : {});
  for (const f of best.foes) f.hold(f.down ? 1e6 : Math.max(best.end, f.free));
  for (const t of best.arms) t.reachOrLetGo(o.from, best.end);
  noteBout({ from: o.from, end: best.end, who: [H, ...F], names: [best.hero.name, ...best.foes.map((f) => f.name)], hits: best.hits, beats: best.beats });
  return best;
}
/** How deep a sharp blade is in somebody who does not hold it, in metres. A neighbour who stumbles past must not run into it. */
function inSomebody(m: Mob, from: number): number {
  const all = [m.hero, ...m.foes]; let worst = 0;
  for (const t of m.arms) { if (t.weapon.blunt) continue;
    for (let f = from; f < m.end; f++) { // Every frame: a blade that has to give way does it in one.
      if (!t.inHand(f)) continue;
      const s = t.at(f); const own = t.ownerAt(f); const held = t.graspsAt(f);
      const blade = { name: 'blade', a: add(s.at, mul(s.y, 0.05)), b: add(s.at, mul(s.y, t.long)), r: 0 };
      for (const x of all) { if (x === own || held.some((g) => g.by === x)) continue; const h = x.bones(f).hips; if (Math.hypot(h[0] - s.at[0], h[2] - s.at[2]) < t.long + 0.4) worst = Math.max(worst, depthIn(x.look(f), blade)); }
    } }
  return worst;
}
/** How deep two heads or bodies stand in each other, in metres, beyond what cannot be seen. */
function crowded(m: Mob, from: number): number {
  const all = [m.hero, ...m.foes];
  const held = m.beats.filter((b) => b.move && (moveOf(b.move).holds || b.answer === 'catch' || b.text.includes('each other')));
  let worst = 0;
  for (let f = from; f < m.end; f += 3) {
    if (held.some((b) => f >= b.frame && f <= b.end)) continue;
    const c = all.map((x) => x.bones(f));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      if (c[i].trunk.u[1] < 0.5 || c[j].trunk.u[1] < 0.5) continue;
      const [p, q] = [c[i].headBase, c[j].headBase];
      worst = Math.max(worst, all[i].build.head + all[j].build.head - Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), 0.3 - Math.hypot(c[i].hips[0] - c[j].hips[0], c[i].hips[2] - c[j].hips[2]));
    }
  }
  return Math.max(0, worst - 0.05);
}
function writeOld(H: Actor, F: Actor[], o: MobOptions, variant: number): Mob {
  const r = seeded((o.seed ?? 1) * 6007 + 5 + variant * 101);
  const view = o.view ?? [0, 0, 1];
  const eye = Math.atan2(view[0], view[2]);
  const t0 = o.from;
  const goal = t0 + (o.seconds ?? 14) * 30;
  const name = o.names?.hero ?? 'hero';
  const lead = (x: Actor, yaw: number) => { const q = rightOf(yaw); void x; return q[0] * view[0] + q[2] * view[2] >= -0.2 ? 'L' as const : 'R' as const; };
  const c = H.mine(H.rootAt(t0), t0);
  const hero = new Fighter(H, t0, { name, stance: 'calm', seed: o.seed ?? 1, lead: lead(H, poseAboard(H, t0).yaw) });
  // Everybody takes the free place that is nearest to where they come from.
  const places = ringPlaces(F.length, eye);
  const left = [...places];
  const foes = F.map((x, i) => {
    const p = x.mine(x.rootAt(t0), t0);
    const from = Math.atan2(p[0] - c[0], p[2] - c[2]);
    left.sort((u, v) => Math.abs(near(u - from)) - Math.abs(near(v - from)));
    const spot = left.shift()!;
    const f = new Fighter(x, t0, { name: o.names?.foes?.[i] ?? `foe${i + 1}`, stance: styleOf(o.foesStyle ?? 'street').stance, seed: i * 3 + 2, lead: lead(x, spot + Math.PI) });
    f.gear.spot = spot;
    f.gear.falls = 0;
    return f;
  });
  const all = [hero, ...foes];
  for (const f of all) { f.others = all.filter((q) => q !== f); f.foe = f === hero ? foes[0] : hero; f.place = o.place ?? {}; f.view = [view[0], view[1], view[2]]; }
  if (o.weapons?.hero) arm(hero, o.weapons.hero);
  if (o.weapons?.foes) foes.forEach((f, i) => { const l = Array.isArray(o.weapons!.foes) ? o.weapons!.foes : [o.weapons!.foes!]; const w = l[i % l.length]; if (w) arm(f, w, { drawn: true }); });
  const armed = !!o.weapons?.hero;
  /** How he waits: empty hands hang, a weapon stays ready. */
  const waits = (t: number) => (armed ? stanceWith(hero, t) : 'calm');
  const out: Mob = { hits: [], beats: [], best: [], end: t0, hero, foes, script: [], arms: [], why: [] };
  const say = (text: string, frame: number, end: number, by: string, more: Partial<Beat> = {}) => out.beats.push({ text, frame, end, by, ...more });
  const R = o.ring ?? 2.3;
  const at = (f: Fighter, rad = R): [number, number] => { const q = f.gear.spot as number; const h = hero.rootAt(Math.max(t0, hero.free)); return [h[0] + Math.sin(q) * rad, h[2] + Math.cos(q) * rad]; };

  // 1. They come from all sides and close the ring. He looks from one to the next.
  let t = t0;
  if (o.enters === 'lands') {
    const e = heroLanding(hero, t0, { hold: 26 });
    out.hits.push(...e.hits);
    out.best.push({ frame: e.hit, from: e.hit - 8, to: e.hit + 14, at: e.hits[0].at, why: 'heavy', by: name, on: name });
    say(`${name} lands`, t0, e.end, name);
    hero.free = e.end;
    t = e.hit + 8;
  }
  let ready = t;
  foes.forEach((f, i) => {
    const s = t + 3 + i * 4;
    const p = f.rootAt(s);
    const to = at(f);
    const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
    const yaw = Math.atan2(c[0] - to[0], c[2] - to[1]);
    const e = D > 0.6 ? travel(f, s, to, { style: D > 2.2 ? 'run' : 'walk', yaw: f.value('yaw', s) + near(yaw - f.value('yaw', s)) }) : (shuffle(f, s, to, 12, { yaw }), s + 12);
    guard(f, e - 6, e + 8);
    f.face('angry', e - 6, 0.4);
    f.free = e + 6;
    ready = Math.max(ready, f.free);
  });
  if (armed && armsOf(hero)!.main!.whereAt(hero.free).kind === 'worn') { hero.free = draw(hero, Math.max(hero.free, t + 8)); hero.stance = waits(hero.free); } else if (hero.free <= t) {
    hero.stance = waits(t);
    guard(hero, t, t + 12);
    plant(hero, t, 11);
    hero.face('bored', t + 4, 0.2);
    for (const [k, s] of [[0, 0.6], [1, -0.6]] as const) hero.pulse('headYaw', t + 12 + k * 20, s, 6, 10, 7, 'inOut');
    hero.free = t + 20;
  }
  say('they surround him', t0, ready, name);
  hero.stance = waits(ready);
  t = Math.max(ready - 6, hero.free);
  /** The others shift their weight, a small step in and out, so that the ring breathes. */
  const breathe = (from: number, to: number, busy: Fighter[]) => { for (const f of foes) if (!busy.includes(f) && !f.down) for (let q = Math.max(from, f.free) + r() * 14; q < to - 12; q += 22 + r() * 16) f.pulse('lean', q, 0.05 + r() * 0.05, 7, 2, 8, 'inOut').pulse('h', q, -0.025, 6, 2, 8, 'inOut'); };
  const pool = (armed && !o.style ? movesWith(hero, ready).filter((m) => !m.holds && (m.often ?? 1) > 0) : movesOf(o.style ?? 'mass')).filter((m) => m.answers.hit.some((n) => answerOf(n).down) && m.name !== 'tackle' && m.name !== 'mega punch');
  const fists = movesOf(o.foesStyle ?? 'street').filter((m) => m.power >= 0.4 && !m.holds && !m.start && m.kind !== 'slam' && m.name !== 'headbutt' && m.name !== 'knee');
  const theirsOf = (f: Fighter, at: number) => (inHand(f, at) ? movesWith(f, at).filter((m) => !m.holds && !m.start && (m.often ?? 1) > 0 && m.distance < 3 && m.frames.wind <= 17) : fists);
  const used: string[] = [];
  const pick = <T extends { name: string; often?: number }>(l: T[]): T => { const l2 = l.filter((m) => !used.slice(-3).includes(m.name)); const q = l2.length ? l2 : l; let x = r() * q.reduce((s, m) => s + (m.often ?? 1), 0); const m = q.find((v) => (x -= v.often ?? 1) <= 0) ?? q[0]; used.push(m.name); return m; };
  const record = (who: Fighter, on: Fighter, m: string, answer: string, e: ReturnType<typeof exchange>) => {
    out.hits.push(...e.hits);
    say(`${who.name} ${m}${e.hit.power >= 0.88 ? '!!' : ''} > ${on.name} ${answer}`, e.start, Math.max(e.end, e.free), who.name, { hit: e.hit.frame, move: m, answer, power: e.hit.power });
    if (who === hero && e.hit.power > 0.7) out.best.push({ frame: e.hit.frame, from: e.hit.frame - 5, to: e.hit.frame + 12, at: e.hit.at, why: moveOf(m).kind === 'throw' ? 'throw' : 'heavy', by: who.name, on: on.name });
  };
  const standing = () => foes.filter((f) => !f.down);
  /** Runs in from the ring, to arrive at a distance on a frame. */
  const comeIn = (f: Fighter, begin: number, gap: number): number => {
    const h = hero.rootAt(begin + 12);
    // Whoever comes from behind runs round to his side: the viewer wants to see his face, not his back.
    const p = f.rootAt(begin);
    const from = near(Math.atan2(p[0] - h[0], p[2] - h[2]) - eye);
    // As far round as the others leave room.
    const free = (q: number): boolean => foes.every((g) => {
      if (g === f) return true;
      for (let k = 0; k <= 8; k++) { const u = k / 8; const x = [p[0] + (h[0] + Math.sin(q) * gap - p[0]) * u, p[2] + (h[2] + Math.cos(q) * gap - p[2]) * u]; for (const e of [0, 12, 24, 36]) { const r = g.bones(begin + e).hips; if (Math.hypot(x[0] - r[0], x[1] - r[2]) < 0.72) return false; } }
      return true;
    });
    const most = [1.5, 1.75, 2.0, 2.3].find((m) => Math.abs(from) <= m || free(eye + clamp(from, -m, m))) ?? 9;
    const q = eye + clamp(from, -most, most);
    const d: Vec3 = [-Math.sin(q), 0, -Math.cos(q)];
    f.face('angry', begin, 0.8);
    return travel(f, begin, [h[0] - d[0] * gap, h[2] - d[2] * gap], { style: 'run' });
  };
  /** The nearest in time: who stands, is free, and did not come last. */
  let last: Fighter | null = null;
  /** Somebody lies on the way to him. */
  const barred = (f: Fighter): boolean => {
    const [p, h] = [f.rootAt(f.free), hero.rootAt(hero.free)];
    const L = Math.hypot(h[0] - p[0], h[2] - p[2]);
    return foes.some((q) => { if (q === f || !q.down) return false; const m = q.bodyAt(q.free, 0.2); const u = clamp(((m[0] - p[0]) * (h[0] - p[0]) + (m[2] - p[2]) * (h[2] - p[2])) / Math.max(1e-6, L * L), 0, 1); return Math.hypot(p[0] + (h[0] - p[0]) * u - m[0], p[2] + (h[2] - p[2]) * u - m[2]) < 0.55; });
  };
  /** He shows his face again, half to the side, when he stands with the back to the viewer. */
  const open1 = (s: number, frames = 10): void => {
    const away = near(hero.value('yaw', s) - eye);
    if (Math.abs(away) < 1.75) return;
    const goal = hero.value('yaw', s) + near(eye + Math.sign(away) * 1.0 - hero.value('yaw', s));
    const p = hero.rootAt(s);
    shuffle(hero, s, [p[0], p[2]], frames, { yaw: goal });
    guard(hero, s, s + frames);
    hero.free = Math.max(hero.free, s + frames - 3);
  };
  const next = (): Fighter | undefined => {
    const l = standing().filter((f) => f !== last || standing().length === 1).sort((x, y) => x.free - y.free || (x.gear.falls as number) - (y.gear.falls as number));
    if (!l.length) return undefined;
    // From the other side than the last one, so that he has to turn.
    const side = last ? Math.sign(Math.sin((last.gear.spot as number) - eye)) : 0;
    const early = l.filter((f) => f.free <= Math.max(l[0].free, t) + 4);
    const other = (f: Fighter) => Math.sign(Math.sin((f.gear.spot as number) - eye)) !== side;
    return (last = early.find((f) => other(f) && !barred(f)) ?? early.find((f) => !barred(f)) ?? l.find((f) => !barred(f)) ?? early.find(other) ?? early[0]);
  };

  // ---- weapons that change hands, only when `steals` asks for it
  const steals = o.steals ?? 0;
  if (steals && armed) throw new Error('mob({ steals }): the hero takes the weapons of the others, so he begins with empty hands. Leave out weapons.hero.');
  const holds = (f: Fighter, q = f.free) => inHand(f, Math.max(q, t0));
  /** How often he has struck with what he has taken. */
  let struck = 0;
  /** What somebody does who had a weapon a moment ago. Returns true when he does not attack now. */
  const lostHis = (f: Fighter, q: number): boolean => {
    if (!f.gear.lost || holds(f)) return false;
    f.gear.lost = false;
    const now = Math.round(Math.max(q, f.free));
    const lying = weaponsOf(all).filter((w) => w.liesAt(now) && flatDist(w.at(now).at, f.rootAt(now)) < 2.6 && flatDist(w.at(now).at, hero.rootAt(now)) > 0.9);
    const x = r();
    if (lying.length && x < 0.6) { f.free = pickUp(f, now, lying[0]); say(`${f.name} finds another weapon`, now, f.free, f.name); return true; }
    if (x < 0.3 && standing().length > 2) {
      const d = dirTo(hero, f, now); const p = f.rootAt(now);
      f.face('shock', now, 1.2).face('worried', now + 10, 0);
      f.free = travel(f, now + 8, [p[0] + d[0] * 6, p[2] + d[2] * 6], { style: 'run', turn: true });
      f.gear.out = true; f.down = true; say(`${f.name} runs away`, now, f.free, f.name); return true;
    }
    // Two steps back, a look at the others: does nobody go first?
    const d = dirTo(hero, f, now); const p = f.rootAt(now);
    f.face('worried', now, 1);
    shuffle(f, now, [p[0] + d[0] * 0.35, p[2] + d[2] * 0.35], 12);
    f.pulse('headYaw', now + 12, 0.7, 5, 6, 5, 'inOut').pulse('headYaw', now + 28, -0.7, 5, 6, 5, 'inOut');
    f.free = now + 44; say(`${f.name} hesitates`, now, f.free, f.name); return true;
  };
  // 2. One after another.
  const tries = o.again ?? 1;
  const END = o.finish === 'run away' ? 95 : 140;
  let round = 0;
  while (goal - t > END && round < 40) {
    const f = next();
    if (!f) break;
    round++;
    const calm = r();
    const begin = Math.round(Math.max(f.free, hero.free - 16, t - 14));
    if (round % 3 === 2 && armed && ['staff', 'spear'].includes(inHand(hero, begin)?.weapon.as ?? '') && goal - t > END + 60) {
      const s0 = Math.sign(Math.sin((f.gear.spot as number) - eye));
      const g = standing().filter((q) => q !== f && inHand(q, q.free) && Math.sign(Math.sin((q.gear.spot as number) - eye)) === -s0).sort((x, y) => x.free - y.free)[0];
      if (g && inHand(f, f.free)) {
        const b2 = Math.round(Math.max(begin, g.free, hero.free));
        const s = Math.round(Math.max(comeIn(f, b2, 1.5), comeIn(g, b2, 1.5)));
        hero.free = Math.max(hero.free, s);
        const e = stopTwo(hero, f, g, s);
        hero.free = e.end;
        for (const x of [f, g]) x.gear.falls = (x.gear.falls as number) + 1;
        out.hits.push(...e.hits);
        for (const x of [f, g]) bowl(x, e.hit + 14);
        say(`${name} stops ${f.name} and ${g.name}`, b2, e.end, name, { hit: e.hit, power: 0.8 });
        out.best.push({ frame: e.hit, from: e.hit - 6, to: e.hit + 18, at: e.hits[0].at, why: 'clash', by: name, on: f.name });
        t = hero.free;
        last = g;
        rise(t);
        continue;
      }
    }
    if (round % 4 === 0 && !armed && standing().length >= 3 && goal - t > END + 60) {
      // Two at once from both sides. He is not there any more, and they hit each other.
      const s0 = Math.sign(Math.sin((f.gear.spot as number) - eye));
      const g = standing().filter((q) => q !== f && Math.sign(Math.sin((q.gear.spot as number) - eye)) === -s0).sort((x, y) => x.free - y.free)[0];
      // One with a sword and one without would be no fair picture: then he takes them one after the other.
      if (g && !(steals && !!holds(f) !== !!holds(g))) {
        const b2 = Math.round(Math.max(begin, g.free, hero.free - 4));
        const [e1, e2] = [comeIn(f, b2, 1.25), comeIn(g, b2, 1.25)];
        const s = Math.round(Math.max(e1, e2));
        const m = moveOf('cross');
        // Down and out toward the viewer, at the last moment.
        const h = hero.rootAt(s);
        const hit = s + m.frames.wind;
        const to: [number, number] = [h[0] + Math.sin(eye) * 0.85, h[2] + Math.cos(eye) * 0.85];
        hero.cut(hit - 11);
        const y1 = hero.value('yaw', hit - 11);
        travel(hero, hit - 11, to, { style: 'walk', frames: 11, yaw: y1 + near(eye + 0.7 * hero.m - y1) });
        hero.key('look', hit - 11, hit - 5, 0).key('look', hit + 14, hit + 22, 1);
        hero.set(hit - 10, hit - 5, { h: hero.build.hip * 0.62, lean: 0.4 }).set(hit, hit + 10, { h: hero.build.hip, lean: 0 });
        guard(hero, hit + 2, hit + 14, { only: 'hands' });
        hero.face('smug', hit + 4, 0.4);
        hero.free = hit + 14;
        for (const x of [f, g]) x.foe = x === f ? g : f;
        const [wf, wg] = steals ? [holds(f, s), holds(g, s)] : [undefined, undefined];
        if (wf && wg && wf.weapon.as !== 'dagger' && wg.weapon.as !== 'dagger') {
          // Both strike where he stood: weapon meets weapon, and one of them flies.
          const cut = moveOf(['staff', 'spear'].includes(wf.weapon.as) ? 'staff overhead' : 'overhead cut');
          const x = exchange(f, g, cut, Math.round(hit - cut.frames.wind), { answer: 'disarmed', power: 0.8 });
          g.gear.lost = true;
          const shock = answerOf('stagger').perform(f, g, { frame: x.hit.frame + 6, at: f.bodyAt(x.hit.frame + 6, 0.7), dir: dirTo(g, f, x.hit.frame), power: 0.5, kind: 'clash', by: g.name, on: f.name }, cut);
          f.free = shock.free ?? x.end;
          for (const q of [f, g]) q.foe = hero;
          out.hits.push(...x.hits);
          say(`${f.name} and ${g.name} strike each other's weapon`, b2, Math.max(f.free, g.free), name, { hit: x.hit.frame, move: cut.name, answer: 'disarmed', power: 0.8 });
          out.best.push({ frame: x.hit.frame, from: x.hit.frame - 8, to: x.hit.frame + 14, at: x.hit.at, why: 'dodge', by: name, on: f.name });
          t = hero.free; last = g; rise(t);
          continue;
        }
        const ea = exchange(f, g, m, s, { answer: 'fly', power: 0.7 });
        // The second one of the pair strikes on the same frame.
        g.cut(s);
        const other = exchange(g, f, m, s, { answer: 'fly', power: 0.7 });
        const fall = answerOf('fly').perform(g, f, ea.hit, m);
        g.free = fall.free ?? ea.free;
        for (const x of [f, g]) { x.foe = hero; x.gear.falls = (x.gear.falls as number) + 1; }
        out.hits.push(ea.hit, other.hit, ...(fall.hits ?? []), ...other.hits.slice(1));
        say(`${f.name} and ${g.name} hit each other`, b2, Math.max(f.free, g.free), name, { hit: ea.hit.frame, move: 'cross', answer: 'fly', power: 0.7 });
        out.best.push({ frame: ea.hit.frame, from: ea.hit.frame - 8, to: ea.hit.frame + 14, at: ea.hit.at, why: 'dodge', by: name, on: f.name });
        t = hero.free;
        last = g;
        rise(t);
        continue;
      }
    }
    if (steals && lostHis(f, begin)) continue;
    hero.foe = f;
    const mine = steals ? holds(hero, Math.max(hero.free, begin)) : undefined;
    if (mine) {
      // With what he has taken: twice, and then it flies at somebody else.
      if (struck >= 2) {
        const s = Math.round(Math.max(hero.free, f.free - 10));
        turnTo(hero, f, s);
        const x = exchange(hero, f, moveOf('throw it'), Math.round(Math.max(s, hero.free)), { answer: 'down', power: 0.8 });
        f.gear.falls = (f.gear.falls as number) + 1; record(hero, f, 'throw it', 'down', x); struck = 0; hero.stance = 'calm';
      } else {
        const m = pick(movesWith(hero, hero.free).filter((q) => !q.holds && !q.start && (q.often ?? 1) > 0 && q.distance < 3 && q.answers.hit.some((n) => answerOf(n).down)));
        const e = comeIn(f, begin, m.distance + 0.25);
        // Steel on steel, or he goes down before it: nobody is cut.
        const s = Math.round(Math.max(e - 4, hero.free)); turnTo(hero, f, s);
        const met = holds(f); const answer: AnswerName = met ? 'disarmed' : 'down';
        const x = exchange(hero, f, m, Math.round(Math.max(s, hero.free)), { answer, power: clamp(m.power + 0.15, 0.5, 1) });
        if (met) f.gear.lost = true; else f.gear.falls = (f.gear.falls as number) + 1;
        record(hero, f, m.name, answer, x); struck++;
      }
      open1(hero.free); t = hero.free; rise(t); continue;
    }
    if (steals && holds(f) && r() < steals) {
      const at = Math.max(hero.free, begin);
      const blows = movesWith(f, f.free).filter((m) => !m.start && m.distance < 3).map((m) => ({ m, name: m.name, l: takesFor(hero, f, at, m) })).filter((q) => q.l.length);
      if (blows.length) {
        const { m, l } = pick(blows); const c = l[Math.floor(r() * l.length)];
        const e = comeIn(f, begin, m.distance + 0.3); const s = Math.round(Math.max(e, hero.free - m.frames.wind + 9));
        turnTo(hero, f, s);
        const x = exchange(f, hero, m, s, { answer: c.way.name });
        f.gear.lost = true; if (f.down) f.gear.falls = (f.gear.falls as number) + 1; struck = 0;
        record(f, hero, m.name, c.way.name, x);
        out.best.push({ frame: x.hit.frame, from: x.hit.frame - 6, to: x.hit.frame + c.holds + 8, at: x.hit.at, why: 'catch', by: name, on: f.name });
        t = hero.free; rise(t); continue;
      }
    }
    if (calm < 0.45) {
      // He waits for the blow, gives it nothing, and answers.
      const m = pick(theirsOf(f, f.free));
      const e = comeIn(f, begin, m.distance + 0.3);
      const s = Math.round(Math.max(e, hero.free - m.frames.wind + 7));
      const answer: AnswerName = pick((armed ? (['parry', 'parry', 'duck', 'parry'] as const) : (['block', 'lean', 'duck', 'catch', 'parry'] as const)).filter((n) => m.answers.avoid.includes(n)).map((n) => ({ name: n as string })).concat(m.answers.avoid.includes('block') ? [] : [{ name: 'back' }])).name;
      turnTo(hero, f, s);
      const x = exchange(f, hero, m, s, { answer });
      f.face('effort', x.hit.frame - 5, 0.4);
      record(f, hero, m.name, answer, x);
      const m2 = pick(pool.filter((q) => !q.start && (armed || q.distance < 0.98)));
      const s2 = Math.round(Math.max(hero.free, answer === 'catch' ? 0 : x.hit.frame + 5));
      strikeOut(f, m2.name, s2);
    } else {
      // Faster than him: he is met on the way.
      const m = pick(pool.filter((q) => !q.start || r() < 0.4));
      const e = comeIn(f, begin, (typeof m.start === 'number' ? m.start : m.start?.[0] ?? m.distance) + (m.start ? 0 : 0.25));
      strikeOut(f, m.name, Math.round(Math.max(e - Math.min(6, m.frames.wind - 7), hero.free)));
    }
    open1(hero.free);
    t = hero.free;
    if (round % 3 === 0 && goal - t > END + 70 && t + 6 < Math.min(...standing().map((q) => q.free + 60))) {
      const a = armed ? 'spins it' : r() < 0.6 ? 'adjusts cuff' : 'cracks knuckles';
      hero.free = doAct(a, hero, f, t + 2, out.hits);
      say(`${name} ${a}`, t + 2, hero.free, name);
      t = hero.free - 8;
    }
    rise(t);
  }
  function turnTo(h: Fighter, f: Fighter, s: number): void {
    const from = Math.max(h.free, s - 12);
    h.foe = f;
    if (Math.abs(near(facing(h, s) - h.value('yaw', from))) < 0.35) return;
    const p = h.rootAt(from);
    h.turnLead(from, lead(h.actor, facing(h, s)));
    shuffle(h, from, [p[0], p[2]], Math.max(7, s - from + 4), { yaw: facing(h, s) });
    guard(h, from, from + 9);
  }
  function strikeOut(f: Fighter, move: string, s: number): void {
    const m = moveOf(move);
    turnTo(hero, f, s);
    const ends = m.answers.hit.filter((n) => answerOf(n).down);
    const wall = (o.place?.walls?.length ?? 0) > 0 && !m.holds && r() < 0.3;
    // Mostly far away: there has to be room for the next one.
    const answer = wall ? 'wall' : ends.includes('fly') && r() < 0.8 ? 'fly' : ends[Math.floor(r() * ends.length)] ?? 'fly';
    const x = exchange(hero, f, m, s, { answer, power: clamp(m.power + 0.15, 0.5, 1) });
    hero.face('angry', x.hit.frame - 6, 0.5).face('bored', x.hit.frame + 16, 0);
    // Between two blows he stands as if nothing had happened.
    f.gear.falls = (f.gear.falls as number) + 1;
    record(hero, f, m.name, answer, x);
    bowl(f, x.hit.frame);
  }
  /** Somebody who flies into others takes them along, like a ball the pins. */
  function bowl(f: Fighter, from: number): void {
    for (const g of foes) {
      if (g === f || g.down) continue;
      for (let k = from + 3; k < f.free; k++) {
        const [p, q] = [f.bones(k), g.bones(k)];
        if (p.hips[1] < 0.3 || Math.hypot(p.hips[0] - q.hips[0], p.hips[2] - q.hips[2]) > 0.5) continue;
        if (k < g.free - 2) break;
        const d = dirTo(hero, g, k);
        const hit: Hit = { frame: k, at: q.top, dir: d, power: 0.5, kind: 'slam', by: f.name, on: g.name };
        const e = answerOf('down').perform(g, hero, hit, moveOf('cross'));
        g.free = e.free ?? k + 30;
        g.gear.falls = (g.gear.falls as number) + 1;
        out.hits.push(hit, ...(e.hits ?? []));
        say(`${f.name} knocks ${g.name} over`, k, g.free, f.name, { hit: k, power: 0.5 });
        break;
      }
    }
  }
  /** Who fell gets up again and goes back to the ring, some of them. */
  function rise(now: number): void {
    for (const f of foes) {
      if (!f.down || (f.gear.falls as number) > tries || f.gear.out) continue;
      if (now < f.free - 30) continue;
      const s = f.free + 4 + r() * 16;
      f.free = getUp(f, s, r() < 0.4 ? 'slow' : 'normal');
      // The point up while he gets on his feet: somebody may stand beside him.
      if (o.steals) inHand(f, s)?.turn(s, s + 6, { y: [0.05, 0.99, 0.05] }).turn(f.free - 8, f.free, { y: [0, 0.9, 0.4] });
      f.face('angry', f.free - 6, 0.5);
      const D = flatDist(f.rootAt(f.free), hero.rootAt(f.free));
      const p = f.rootAt(f.free);
      const h = hero.rootAt(Math.max(f.free, hero.free));
      // Beside the others, not into them.
      const want = Math.atan2(p[0] - h[0], p[2] - h[2]);
      const taken = foes.filter((q) => q !== f && !q.gear.out).map((q) => q.gear.spot as number);
      f.gear.spot = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2].map((d) => want + d).find((d) => taken.every((q) => Math.abs(near(q - d)) > 0.42)) ?? want;
      if (Math.abs(D - R) > 0.5) { f.free = travel(f, f.free, at(f), { style: 'walk' }); guard(f, f.free - 5, f.free + 7); }
      say(`${f.name} gets up`, s, f.free, f.name);
    }
  }
  breathe(t0 + 20, Math.min(goal, t + 200), []);

  // 3. The end. What he has taken he does not need for it.
  if (steals && holds(hero, hero.free)) { const s = Math.round(Math.max(t, hero.free)); hero.free = doAct('throws it away', hero, foes[0], s, out.hits); hero.stance = 'calm'; say(`${name} throws it away`, s, hero.free, name); }
  t = Math.max(t, hero.free);
  const up = standing();
  if (up.length && (o.finish ?? (armed ? 'last one' : 'ground punch')) === 'ground punch') {
    // All who are left come at once.
    const s = Math.max(t, ...up.map((f) => Math.min(f.free, t + 40)));
    // The face to the viewer for the great moment.
    const open = hero.value('yaw', s) + near(eye + 0.5 * hero.m - hero.value('yaw', s));
    const here = hero.rootAt(s);
    shuffle(hero, s, [here[0], here[2]], 10, { yaw: open });
    const x0 = Math.round(s) + 10;
    const g = groundPunch(hero, x0, [], {});
    let n = 0;
    for (const f of up) if (f.free <= g.hit - 12) {
      const far = flatDist(f.rootAt(x0), hero.rootAt(x0));
      const from = Math.max(f.free, x0 + 2);
      // Who is close already jumps back when he sees what is coming.
      if (far < 1.7) { const d = dirTo(hero, f, x0); const p = f.rootAt(from); if (far < 1.4) shuffle(f, from, [p[0] + d[0] * (1.6 - far), p[2] + d[2] * (1.6 - far)], 10); f.face('shock', from, 1); f.free = Math.max(f.free, from + 10); continue; }
      const e = comeIn(f, from, 1.6 + 0.3 * (n++ % 3)); f.set(e - 4, e + 4, { lean: 0.3 }); f.free = Math.max(f.free, e); }
    // Once more, now that everybody has come: the wave takes them where they are.
    const g2 = groundPunch(hero, x0, up, { radius: 4 });
    out.hits.push(...g2.hits);
    say(`${name} ground punch`, x0, g2.end, name, { hit: g2.hit, power: 1 });
    out.best.push({ frame: g2.hit, from: g2.hit - 10, to: g2.hit + 22, at: g2.hits[0].at, why: 'finish', by: name, on: 'all' });
    t = g2.end;
  } else if (up.length && o.finish === 'run away') {
    up.forEach((f, i) => {
      const s = Math.max(f.free, t + 4 + i * 4);
      f.face('shock', s, 1.4).face('worried', s + 10, 0);
      const d = dirTo(hero, f, s);
      const p = f.rootAt(s);
      shuffle(f, s, [p[0] + d[0] * 0.3, p[2] + d[2] * 0.3], 9);
      f.free = travel(f, s + 14, [p[0] + d[0] * 6, p[2] + d[2] * 6], { style: 'run', turn: true });
    });
    say('the others run away', t, t + 60, name);
    t += 30;
  } else for (const f of up) {
    const m = armed ? pick(pool.filter((q) => !q.start && q.answers.hit.includes('fly'))) : moveOf(f === up[up.length - 1] ? 'mega punch' : 'swing');
    const e = comeIn(f, Math.max(f.free, t - 10), armed ? m.distance + 0.15 : 1.3);
    const s = Math.round(Math.max(e - 14, hero.free));
    turnTo(hero, f, s);
    const answer = armed ? 'fly' : m.name === 'swing' ? 'down' : 'fly far';
    record(hero, f, m.name, answer, exchange(hero, f, m, s, { answer, power: 1 }));
    t = hero.free;
  }
  // Nobody stands. He puts his clothes in order and walks out toward the viewer.
  let s = Math.max(t, hero.free) + 4;
  const open = hero.value('yaw', s) + near(eye + 0.35 * hero.m - hero.value('yaw', s));
  hero.key('look', s, s + 8, 0);
  const q = hero.rootAt(s);
  shuffle(hero, s, [q[0], q[2]], 13, { yaw: open });
  guard(hero, s, s + 13);
  s += 14;
  const last1 = !armed ? 'adjusts cuff' : ['staff', 'spear'].includes(inHand(hero, s)?.weapon.as ?? '') ? 'leans on it' : 'rests it on the shoulder';
  hero.free = doAct(last1, hero, foes[0], s, out.hits);
  say(`${name} ${last1}`, s, hero.free, name);
  out.arms = weaponsOf(all);
  out.end = Math.round(hero.free + 4);
  out.hits.sort((x, y) => x.frame - y.frame);
  out.beats.sort((x, y) => x.frame - y.frame);
  out.best.sort((x, y) => x.frame - y.frame);
  out.script = out.beats.map((b) => b.text);
  return out;
}
