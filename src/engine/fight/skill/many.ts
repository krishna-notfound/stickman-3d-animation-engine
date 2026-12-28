/**
 * One against many, with minds. The same people, places and falls as in `mob()`, but nobody is sure of anything: how many dare to strike at once,
 * whether he sees them, and whether he is still standing at the end, comes from the levels.
 *
 *   places   the level of the group says how many are near and how many strike together; the others keep the ring and do something
 *   trouble  one bad moment for everybody up to master; above that nobody gets that near
 *   weapons  what is taken from one is used against the next
 */
import { poseAboard } from '../../aboard.ts';
import type { Actor } from '../../actor.ts';
import { clamp, rightOf, seeded, type Vec3 } from '../../math.ts';
import { arm, armsOf, inHand, stanceWith, weaponsOf } from '../blades/arm.ts';
import { draw } from '../blades/acts.ts';
import { takesFor } from '../blades/takes.ts';
import { getUp } from '../falls.ts';
import { groundPunch, heroLanding } from '../hero.ts';
import { ringPlaces, type Mob, type MobOptions } from '../mob.ts';
import { doAct, answerOf, findAct, moveOf, type AnswerName, type Hit, type Move } from '../moves.ts';
import { Fighter } from '../rig.ts';
import { exchange, type Beat, type Blow } from '../script.ts';
import { flatDist } from '../space.ts';
import { guard } from '../stances.ts';
import { facing, plant, shuffle, travel } from '../steps.ts';
import { dirTo } from '../strikes.ts';
import { ableOf, type Able } from './able.ts';
import { waysOf, windOf } from './manner.ts';
import { choices, decide, headOf, outsOf, pay, type Choice, type Head } from './mind.ts';

const near = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
interface One { f: Fighter; head: Head; spot: number; falls: number; out?: boolean }
/** What a crowd weighs against one: everybody counts by his level, and together they are more than one after the other. */
export function load(hero: Able, foes: Able[]): number {
  const h = hero.eye.rank * 6; return foes.reduce((s, f) => s + 1.75 ** (f.eye.rank * 6 - h), 0) * (0.75 + 0.05 * foes.length);
}
/** Whether he can do it, as a chance: 1 for a legend among beginners, near 0 for a beginner among trained ones. */
export const odds = (hero: Able, foes: Able[]): number => clamp(1.32 - 0.62 * load(hero, foes) + (hero.eye.rank > 0.9 ? 1 : 0), 0.02, 1);

export function writeMany(H: Actor, F: Actor[], o: MobOptions, variant: number): Mob {
  const r = seeded((o.seed ?? 1) * 6007 + 31 + variant * 101); r();
  const view = o.view ?? ([0, 0, 1] as Vec3); const eye = Math.atan2(view[0], view[2]); const t0 = o.from; const goal = t0 + (o.seconds ?? 14) * 30;
  const name = o.names?.hero ?? 'hero'; const stakes = o.stakes ?? 'serious';
  const lead = (yaw: number) => { const q = rightOf(yaw); return q[0] * view[0] + q[2] * view[2] >= -0.2 ? 'L' as const : 'R' as const; };
  const wishes = o.fighters?.foes; const wishOf = (i: number) => (Array.isArray(wishes) ? wishes[i % wishes.length] : wishes);
  const make = (x: Actor, n: string, able: Able, seed: number, yaw: number): Fighter => { const f = new Fighter(x, t0, { name: n, stance: able.art.stance, seed, lead: lead(yaw) }); f.gear.able = able; f.ways = waysOf(f); return f; };
  const mine = ableOf(H, o.fighters?.hero, o.style === undefined ? 'street' : o.style);
  const hero = make(H, name, mine, o.seed ?? 1, poseAboard(H, t0).yaw); const me: One = { f: hero, head: headOf(mine, name, H.build), spot: 0, falls: 0 };
  const c = H.mine(H.rootAt(t0), t0); const left = ringPlaces(F.length, eye);
  const them: One[] = F.map((x, i) => {
    const p = x.mine(x.rootAt(t0), t0); const from = Math.atan2(p[0] - c[0], p[2] - c[2]); left.sort((u, v) => Math.abs(near(u - from)) - Math.abs(near(v - from))); const spot = left.shift()!;
    const able = ableOf(x, wishOf(i), o.foesStyle); const n = o.names?.foes?.[i] ?? `foe${i + 1}`;
    return { f: make(x, n, able, i * 3 + 2, spot + Math.PI), head: headOf(able, n, x.build), spot, falls: 0 };
  });
  const foes = them.map((x) => x.f); const all = [hero, ...foes];
  for (const f of all) { f.others = all.filter((q) => q !== f); f.foe = f === hero ? foes[0] : hero; f.place = o.place ?? {}; f.view = [view[0], view[1], view[2]]; }
  if (o.weapons?.hero) arm(hero, o.weapons.hero);
  if (o.weapons?.foes) foes.forEach((f, i) => { const l = Array.isArray(o.weapons!.foes) ? o.weapons!.foes : [o.weapons!.foes!]; const w = l[i % l.length]; if (w) arm(f, w, { drawn: true }); });
  const out: Mob = { hits: [], beats: [], best: [], end: t0, hero, foes, script: [], arms: [], why: [] };
  const say = (text: string, frame: number, end: number, by: string, more: Partial<Beat> = {}) => out.beats.push({ text, frame: Math.round(frame), end: Math.round(end), by, ...more });
  const why = (by: string, rule: string, text: string, frame: number) => out.why.push({ frame: Math.round(frame), by, rule, text });
  const chance = (p: number) => r() < p; const from = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
  const held = (x: One, t = x.f.free) => inHand(x.f, t)?.weapon.as;
  const R = o.ring ?? 2.3; const level = them.reduce((s, x) => s + x.head.able.eye.rank, 0) / them.length;
  const together = Math.round(them.reduce((s, x) => s + x.head.able.eye.together, 0) / them.length);
  // Can he do it? The dice are thrown once for the whole fight, not for every try to write it.
  const dice = seeded((o.seed ?? 1) * 9973 + 5); dice(); const wins = o.winner ? o.winner === 'hero' : dice() < odds(mine, them.map((x) => x.head.able));
  const at = (x: One, rad = R): [number, number] => { const h = hero.rootAt(Math.max(t0, hero.free)); return [h[0] + Math.sin(x.spot) * rad, h[2] + Math.cos(x.spot) * rad]; };
  const standing = () => them.filter((x) => !x.f.down && !x.out);
  const calm = mine.eye.calm;

  // ---------------------------------------------------------------- 1. they come
  let t = t0;
  if (o.enters === 'lands') { const e = heroLanding(hero, t0, { hold: 26 }); out.hits.push(...e.hits); out.best.push({ frame: e.hit, from: e.hit - 8, to: e.hit + 14, at: e.hits[0].at, why: 'heavy', by: name, on: name }); say(`${name} lands`, t0, e.end, name); hero.free = e.end; t = e.hit + 8; }
  let ready = t;
  them.forEach((x, i) => {
    const f = x.f; const s = t + 3 + i * 4; const p = f.rootAt(s); const to = at(x); const D = Math.hypot(to[0] - p[0], to[1] - p[2]); const yaw = Math.atan2(c[0] - to[0], c[2] - to[1]);
    const e = D > 0.6 ? travel(f, s, to, { style: D > 2.2 ? 'run' : 'walk', yaw: f.value('yaw', s) + near(yaw - f.value('yaw', s)) }) : (shuffle(f, s, to, 12, { yaw }), s + 12);
    guard(f, e - 6, e + 8); f.face(...faced(f, 'ready', e - 6)); f.free = e + 6; ready = Math.max(ready, f.free);
  });
  if (o.weapons?.hero && armsOf(hero)?.main?.whereAt(hero.free).kind === 'worn') { hero.free = draw(hero, Math.max(hero.free, t + 8)); hero.stance = stanceWith(hero, hero.free); }
  else if (hero.free <= t) { guard(hero, t, t + 12); plant(hero, t, 11); hero.face(...faced(hero, 'ready', t + 4)); for (const [k, s] of [[0, 0.6], [1, -0.6]] as const) hero.pulse('headYaw', t + 12 + k * 20, s, 6, 10, 7, 'inOut'); hero.free = t + 20; }
  say('they surround him', t0, ready, name); t = Math.max(ready - 6, hero.free);
  why(name, 'many', wins ? (load(mine, them.map((x) => x.head.able)) > 0.7 ? 'can do it, but it will cost something' : 'has seen more of them than this') : 'they are too many, or too good', t);

  // ---------------------------------------------------------------- pieces
  function faced(f: Fighter, when: 'ready' | 'strike' | 'after', frame: number): [string, number, number] { const [e, k] = f.ways!.face(when); return [e, frame, k]; }
  function turnTo(h: Fighter, f: Fighter, s: number): void {
    const u = Math.max(h.free, s - 12); h.foe = f; if (Math.abs(near(facing(h, s) - h.value('yaw', u))) < 0.35) return;
    const p = h.rootAt(u); h.turnLead(u, lead(facing(h, s))); shuffle(h, u, [p[0], p[2]], Math.max(7, s - u + 4), { yaw: facing(h, s) }); guard(h, u, u + 9);
  }
  /** Runs in from the ring. From behind he comes round to the side, so that his face is seen, as far as the others leave room. */
  function comeIn(f: Fighter, begin: number, gap: number): number {
    const h = hero.rootAt(begin + 12); const p = f.rootAt(begin); const u = near(Math.atan2(p[0] - h[0], p[2] - h[2]) - eye);
    const free = (q: number): boolean => foes.every((g) => { if (g === f) return true; for (let k = 0; k <= 8; k++) { const w = k / 8; const x = [p[0] + (h[0] + Math.sin(q) * gap - p[0]) * w, p[2] + (h[2] + Math.cos(q) * gap - p[2]) * w]; for (const e of [0, 12, 24, 36]) { const b = g.bones(begin + e).hips; if (Math.hypot(x[0] - b[0], x[1] - b[2]) < 0.72) return false; } } return true; });
    const most = [1.5, 1.75, 2.0, 2.3].find((m) => Math.abs(u) <= m || free(eye + clamp(u, -m, m))) ?? 9; const q = eye + clamp(u, -most, most);
    f.face(...faced(f, 'ready', begin)); return travel(f, begin, [h[0] + Math.sin(q) * gap, h[2] + Math.cos(q) * gap], { style: 'run' });
  }
  /** Back to his place, the eyes on him. */
  function goBack(x: One, s: number): void { const f = x.f; if (f.down) return; const b = Math.max(s, f.free); const to = at(x); const p = f.rootAt(b); if (Math.hypot(to[0] - p[0], to[1] - p[2]) < 0.5) return; f.foe = hero; f.free = travel(f, b, to, { style: 'walk', yaw: f.value('yaw', b) + near(facing(f, b) - f.value('yaw', b)) }); guard(f, f.free - 5, f.free + 7); }
  const barred = (x: One): boolean => { const [p, h] = [x.f.rootAt(x.f.free), hero.rootAt(hero.free)]; const L = Math.hypot(h[0] - p[0], h[2] - p[2]); return foes.some((q) => { if (q === x.f || !q.down) return false; const m = q.bodyAt(q.free, 0.2); const u = clamp(((m[0] - p[0]) * (h[0] - p[0]) + (m[2] - p[2]) * (h[2] - p[2])) / Math.max(1e-6, L * L), 0, 1); return Math.hypot(p[0] + (h[0] - p[0]) * u - m[0], p[2] + (h[2] - p[2]) * u - m[2]) < 0.55; }); };
  const used: string[] = [];
  const pick = (a: One, d: One, ok: (m: Move) => boolean): Move => { const l = choices(a.head, d.head, held(a)).filter((q) => ok(q.move)); const pool = l.length ? l : choices(a.head, d.head, held(a)); const fresh = pool.filter((q) => !used.slice(-3).includes(q.move.name)); const use = fresh.length ? fresh : pool; if (!use.length) return moveOf('push'); let x = r() * use.reduce((s, q) => s + q.weight, 0); const m = (use.find((q) => (x -= q.weight) <= 0) ?? use[0]).move; used.push(m.name); return m; };
  const plainly = (m: Move) => !m.holds && !m.start && m.zone !== 'weapon' && m.distance < 3 && m.answers.hit.some((n) => !answerOf(n).down) && (m.frames.wind <= 17);
  /** One blow of somebody against somebody, with everything that belongs to it. */
  function blow(a: One, d: One, m: Move, s: number, k: Choice, power?: number, rule?: [string, string, string]): Blow {
    const p = clamp((power ?? m.power * (0.62 + 0.5 * a.head.able.hands.force)) * (stakes === 'friendly' ? 0.75 : 1), 0.1, 1);
    const e = exchange(a.f, d.f, m, s, { answer: k.answer, power: p }); pay(a.head, d.head, m, k);
    a.f.face(...faced(a.f, 'strike', e.hit.frame - 5)).face(...faced(a.f, 'after', e.hit.frame + 10));
    out.hits.push(...e.hits); say(`${a.f.name} ${m.name}${p >= 0.88 ? '!!' : ''} > ${d.f.name} ${k.answer}`, e.start, Math.max(e.end, e.free), a.f.name, { hit: e.hit.frame, move: m.name, answer: k.answer, power: p });
    out.why.push(rule ? { frame: e.hit.frame, by: rule[0], rule: rule[1], text: rule[2] } : { frame: e.hit.frame, by: k.rule === 'misses' ? a.f.name : d.f.name, rule: k.rule, text: k.text });
    if (answerOf(k.answer).down && e.hit.power > 0.55) out.best.push({ frame: e.hit.frame, from: e.hit.frame - 5, to: e.hit.frame + 12, at: e.hit.at, why: m.kind === 'throw' ? 'throw' : 'heavy', by: a.f.name, on: d.f.name });
    return e;
  }
  /** Somebody who flies into others takes them along. */
  function bowl(f: Fighter, begin: number): void {
    for (const x of them) { const g = x.f; if (g === f || g.down) continue; for (let k = begin + 3; k < f.free; k++) { const [p, q] = [f.bones(k), g.bones(k)]; if (p.hips[1] < 0.3 || Math.hypot(p.hips[0] - q.hips[0], p.hips[2] - q.hips[2]) > 0.5) continue; if (k < g.free - 2) break;
      const hit: Hit = { frame: k, at: q.top, dir: dirTo(hero, g, k), power: 0.5, kind: 'slam', by: f.name, on: g.name }; const e = answerOf('down').perform(g, hero, hit, moveOf('cross')); g.free = e.free ?? k + 30; x.falls++; x.head.balance = 30; out.hits.push(hit, ...(e.hits ?? [])); say(`${f.name} knocks ${g.name} over`, k, g.free, f.name, { hit: k, power: 0.5 }); why(name, 'other foes', 'sends one of them into the next', k); break; } }
  }
  /** Who fell gets up again: those who are good, and not for ever. */
  function rise(now: number): void {
    for (const x of them) {
      const f = x.f; const tries = o.again ?? (x.head.able.eye.rank > 0.45 ? 2 : x.head.able.eye.rank > 0.25 ? 1 : 0.5); if (!f.down || x.out || x.falls > tries || now < f.free - 30) continue;
      const s = f.free + 4 + r() * 16; f.free = getUp(f, s, chance(0.4) ? 'slow' : 'normal'); x.head.balance = Math.max(x.head.balance, 35);
      const p = f.rootAt(f.free); const h = hero.rootAt(Math.max(f.free, hero.free)); const want = Math.atan2(p[0] - h[0], p[2] - h[2]); const taken = them.filter((q) => q !== x).map((q) => q.spot);
      x.spot = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2].map((d) => want + d).find((d) => taken.every((q) => Math.abs(near(q - d)) > 0.42)) ?? want;
      if (Math.abs(flatDist(p, h) - R) > 0.5) { f.free = travel(f, f.free, at(x), { style: 'walk' }); guard(f, f.free - 5, f.free + 7); } say(`${f.name} gets up`, s, f.free, f.name);
    }
  }
  /** Who has no place does something: shifts his weight, looks at his neighbour, wants to and does not dare. */
  function busy(a: number, b: number, not: One[]): void { for (const x of them) if (!not.includes(x) && !x.f.down) for (let q = Math.max(a, x.f.free) + r() * 14; q < b - 12; q += 22 + r() * 18) { x.f.pulse('lean', q, 0.05 + r() * 0.06, 7, 2, 8, 'inOut').pulse('h', q, -0.025, 6, 2, 8, 'inOut'); if (chance(0.25)) x.f.pulse('headYaw', q, chance(0.5) ? 0.5 : -0.5, 5, 7, 6, 'inOut'); } }
  let last: One | null = null;
  function next(not?: One, side?: number): One | undefined {
    const l = standing().filter((x) => x !== not && (x !== last || standing().length < 2)).sort((x, y) => x.f.free - y.f.free || x.falls - y.falls); if (!l.length) return undefined;
    const s = side ?? (last ? -Math.sign(Math.sin(last.spot - eye)) : 0); const early = l.filter((x) => x.f.free <= Math.max(l[0].f.free, t) + 6); const other = (x: One) => !s || Math.sign(Math.sin(x.spot - eye)) === s;
    return early.find((x) => other(x) && !barred(x)) ?? early.find((x) => !barred(x)) ?? l.find((x) => !barred(x)) ?? early[0];
  }
  const ends = (m: Move): AnswerName[] => { const l = m.answers.hit.filter((n) => answerOf(n).down); return stakes === 'friendly' ? l.filter((n) => n !== 'fly' && n !== 'fly far') : l; };
  /** His answer: one blow for those far below him, more for the others, and it need not work. */
  function reply(x: One, s: number, most = 9, open = 0): void {
    const steps = Math.round((mine.eye.rank - x.head.able.eye.rank) * 6); const [lo, hi] = mine.hands.combo; const n = Math.min(most, steps >= 2 ? 1 : lo + Math.floor(r() * (hi - lo + 1)));
    turnTo(hero, x.f, s);
    for (let i = 0; i < n + 1; i++) {
      const lastOne = i >= n - 1; const falls = x.head.balance < 45 || steps >= 3 || (lastOne && chance(0.45 + 0.2 * steps));
      const m = pick(me, x, (q) => (falls ? ends(q).length > 0 && !q.start && q.distance < 1.2 : plainly(q)) && (!q.holds || flatDist(hero.rootAt(s), x.f.rootAt(s)) < 1.2));
      let k = decide(me.head, x.head, m, i, r, { open: open - (i ? 0 : 3) });
      if (falls && (k.lands || steps >= 2)) { const l = ends(m); k = { ...k, answer: l.includes('fly') && chance(0.7) ? 'fly' : l.length ? from(l) : 'down', lands: true, rule: k.lands ? k.rule : 'force', text: k.lands ? k.text : 'saw it, and it did not help him' }; }
      const e = blow(me, x, m, Math.round(Math.max(s, hero.free)), k, falls ? clamp(m.power + 0.12, 0.45, 1) : undefined); s = hero.free;
      if (x.f.down) { x.falls++; bowl(x.f, e.hit.frame); return; }
      if (!k.lands && k.counter && i < n) { const m2 = pick(x, me, (q) => plainly(q) && q.frames.wind <= 13); const k2 = decide(x.head, me.head, m2, 0, r, { open: -5 }); blow(x, me, m2, Math.round(Math.max(x.f.free, e.hit.frame + 5)), k2); s = hero.free; if (k2.lands) break; }
      if (!k.lands && !answerOf(k.answer).kind) break;
    }
    goBack(x, Math.max(x.f.free, hero.free) + 4);
  }
  /** One of them strikes, and what he does about it. True when it has landed. */
  function attack(x: One, s: number, o2: { open?: number; lands?: boolean; answer?: AnswerName; feint?: boolean; rule?: [string, string, string] } = {}): { e: Blow; k: Choice; took: boolean } {
    const m = pick(x, me, plainly); turnTo(hero, x.f, s); const start = Math.round(Math.max(s, hero.free - windOf(x.head.able, m, m.frames.wind) + 5));
    const takes = held(x, start) && !held(me, start) && o2.lands !== true ? takesFor(hero, x.f, start, m).filter((w) => w.needs <= mine.hands.rank + 0.01) : [];
    let k = decide(x.head, me.head, m, 0, r, { open: o2.open, feint: o2.feint, allowed: (n) => !!held(me, start) || !held(x, start) || !answerOf(n).kind });
    if (o2.lands === true && !k.lands) { const soft = m.answers.hit.filter((n) => !answerOf(n).down); k = { answer: soft[soft.length - 1] ?? 'stagger', lands: true, rule: 'behind', text: 'did not see this one', counter: false }; }
    if (o2.lands === false && k.lands) { const l = outsOf(mine, m).filter((n) => (held(me, start) || !held(x, start) || !answerOf(n).kind)); k = { answer: l.length ? from(l) : 'back', lands: false, rule: 'sees', text: 'sees it just in time', counter: true }; }
    if (o2.answer) k = { ...k, answer: o2.answer, lands: !answerOf(o2.answer).avoids };
    const took = takes.length > 0 && !o2.answer && chance(mine.eye.disarm); if (took) { const w = from(takes); k = { answer: w.way.name, lands: false, rule: 'weapon hand', text: `takes the ${w.tool.weapon.name}, and now he has it`, counter: false }; }
    const e = blow(x, me, m, start, k, undefined, o2.rule); if (k.answer === 'leads past') bowl(x.f, e.hit.frame); return { e, k, took };
  }

  // ---------------------------------------------------------------- 2. waves
  const END = wins ? (o.finish === 'run away' ? 95 : 135) : 120;
  const weight = load(mine, them.map((x) => x.head.able)); let trouble = mine.eye.rank < 0.8 && weight > 0.3; let round = 0; let quiet = 0;
  busy(t0 + 20, Math.min(goal, t + 160), []);
  while (goal - t > END && round < 40) {
    const x = next(); if (!x) break; round++; last = x;
    const begin = Math.round(Math.max(x.f.free, hero.free - 16, t - 12)); const two = together >= 2 && standing().length >= 2 && chance(0.35 + 0.1 * together) ? next(x, -Math.sign(Math.sin(x.spot - eye))) : undefined;
    const reach = held(x) ? 1.5 : 1.15; const s = Math.round(comeIn(x.f, begin, reach));
    if (trouble && goal - t < (goal - t0) * 0.62 && goal - t > END + 80) {
      // One bad moment: he looks at the one before him, and the other one is behind him.
      trouble = false; const g = two ?? next(x) ?? x; const { e } = attack(x, s, { lands: false });
      const s2 = g === x ? e.hit.frame + 14 : Math.round(Math.max(comeIn(g.f, Math.max(g.f.free, begin), held(g) ? 1.5 : 1.15), e.hit.frame - 2));
      const down = goal - t > END + 150 && weight > 0.5; attack(g, s2, { lands: true, answer: down ? 'down' : undefined, rule: [g.f.name, 'behind', 'waits until he looks at somebody else'] }); why(name, 'trouble', down ? 'is on the ground, and they close in' : 'is hit, for the first time', hero.free);
      if (hero.down) { hero.free += 5; const up = mine.hands.rank > 0.4 ? 'springs up' : 'gets up'; const u0 = hero.free; hero.free = doAct(up, hero, x.f, u0, out.hits); say(`${name} ${up}`, u0, hero.free, name); }
      for (const q of [x, g]) goBack(q, Math.max(q.f.free, e.hit.frame + 20)); t = hero.free + 6; rise(t); continue;
    }
    // Two from both sides: whoever is good enough is simply not there any more.
    if (two && mine.eye.rank >= 0.48 && !held(me) && !held(x) && !held(two) && standing().length >= 3 && chance(0.45)) {
      const g = two; const s1 = Math.round(Math.max(s, comeIn(g.f, Math.max(g.f.free, begin), 1.25), hero.free)); const m = moveOf('cross'); const w = Math.max(windOf(x.head.able, m, 10), windOf(g.head.able, m, 10)); const hit = s1 + w; const h = hero.rootAt(hit - 11);
      hero.cut(hit - 11); const y1 = hero.value('yaw', hit - 11); travel(hero, hit - 11, [h[0] + Math.sin(eye) * 0.85, h[2] + Math.cos(eye) * 0.85], { style: 'walk', frames: 11, yaw: y1 + near(eye + 0.7 * hero.m - y1) });
      hero.set(hit - 10, hit - 5, { h: hero.build.hip * 0.66, lean: 0.35 }).set(hit, hit + 10, { h: hero.build.hip, lean: 0 }); guard(hero, hit + 2, hit + 14, { only: 'hands' }); hero.free = hit + 14;
      x.f.foe = g.f; g.f.foe = x.f; const a = exchange(x.f, g.f, m, hit - windOf(x.head.able, m, 10), { answer: 'fly', power: 0.65 }); g.f.cut(hit - windOf(g.head.able, m, 10)); const b = exchange(g.f, x.f, m, hit - windOf(g.head.able, m, 10), { answer: 'fly', power: 0.65 });
      const fall = answerOf('fly').perform(g.f, x.f, a.hit, m); g.f.free = fall.free ?? a.free; for (const q of [x, g]) { q.f.foe = hero; q.falls++; q.head.balance = 30; }
      out.hits.push(a.hit, b.hit, ...(fall.hits ?? []), ...b.hits.slice(1)); say(`${x.f.name} and ${g.f.name} hit each other`, begin, Math.max(x.f.free, g.f.free), name, { hit: a.hit.frame, move: 'cross', answer: 'fly', power: 0.65 }); why(name, 'other foes', 'stands between two, and steps out at the last moment', a.hit.frame); out.best.push({ frame: a.hit.frame, from: a.hit.frame - 8, to: a.hit.frame + 14, at: a.hit.at, why: 'dodge', by: name, on: x.f.name }); t = hero.free; rise(t); continue;
    }
    const one = attack(x, s, {}); let hurt = one.k.lands;
    if (two) {
      // The second one comes 8 to 10 frames later: he has only half of the time.
      const s2 = Math.round(Math.max(comeIn(two.f, Math.max(two.f.free, begin + 6), held(two) ? 1.5 : 1.15), one.e.hit.frame - 1)); const { k } = attack(two, s2, { open: -3 }); hurt = hurt || k.lands;
      if (!k.lands && !hurt) { reply(two, hero.free, 2); if (!x.f.down) goBack(x, x.f.free); } else for (const q of [x, two]) goBack(q, q.f.free + 6);
    } else if (hurt && !one.k.counter) { if (me.head.balance < 60 && chance(0.5)) reply(x, hero.free, 1, -2); else goBack(x, x.f.free + 5); }
    else reply(x, Math.max(hero.free, one.e.hit.frame + (one.took ? 14 : 4)), 9, one.k.lands ? 0 : -2);
    t = hero.free; quiet++;
    if (quiet >= 2 && goal - t > END + 50) {
      // Now nobody wants to be the next one. That is where one can breathe, and see who is left.
      quiet = 0; const rest = 16 + r() * 16; const act = calm > 0.7 && !held(me) && chance(0.6) ? (mine.art.acts?.teases ?? ['adjusts cuff'])[0] : undefined; if (act && findAct(act)) { const s3 = t + 4; hero.free = doAct(act, hero, x.f, s3, out.hits); say(`${name} ${act}`, s3, hero.free, name); } else { hero.free = Math.max(hero.free, t + rest); say(`${name} waits`, t, hero.free, name); }
      busy(t, hero.free + 20, []); me.head.breath = Math.min(100, me.head.breath + 10); why(standing()[0]?.f.name ?? name, 'hesitates', 'nobody wants to be the next one', t); t = hero.free - 6;
    }
    rise(t);
  }

  // ---------------------------------------------------------------- 3. the end
  t = Math.max(t, hero.free); let up = standing().sort((x, y) => x.head.able.eye.rank - y.head.able.eye.rank);
  if (!wins) {
    // They have him. Two hold the way, the best one ends it.
    const best = up[up.length - 1] ?? them[0]; if (best.f.down) { best.f.free = getUp(best.f, best.f.free, 'quick'); up = [best]; }
    const first = up.find((x) => x !== best); if (first) { const e = comeIn(first.f, Math.round(Math.max(first.f.free, t - 6)), held(first) ? 1.5 : 1.15); attack(first, Math.round(e), { lands: true, rule: [first.f.name, 'many', 'he cannot be everywhere'] }); }
    const m = pick(best, me, (q) => plainly(q) && ends(q).length > 0 && q.power >= 0.45); const e = Math.round(Math.max(comeIn(best.f, Math.round(Math.max(best.f.free, hero.free - 14)), held(best) ? 1.5 : 1.15), hero.free)); turnTo(hero, best.f, e); const l = ends(m);
    const armed = !!held(best); const answer = stakes === 'deadly' && armed ? 'struck down' : armed ? 'giveup' : l.length ? from(l) : 'down'; if (answer === 'giveup') { const h = answerOf('giveup').perform(hero, best.f, { frame: e + 6, at: hero.bodyAt(e, 0.6), dir: dirTo(best.f, hero, e), power: 0.3, kind: 'fall', by: best.f.name, on: name }, m); hero.free = h.free ?? e + 30; say(`${name} giveup`, e, hero.free, name); why(name, 'gives up', 'sees that it makes no sense any more', e); }
    else { const x = blow(best, me, m, e, { answer, lands: true, rule: 'many', text: 'has nobody left to look out for him', counter: false }, 0.95); if (stakes === 'deadly') hero.recast(x.hit.frame + 10, 1e9, () => 'asleep').face('asleep', hero.free, 0).key('alive', hero.free - 6, hero.free, 0), (hero.stillFrom = hero.free + 14); }
    for (const x of standing()) { const s = Math.max(x.f.free, hero.free - 20); x.f.face(stakes === 'deadly' ? 'grave' : 'smug', s, 0); guard(x.f, s, s + 14); x.f.free = s + 14; }
    out.end = Math.round(Math.max(hero.free, ...them.map((x) => x.f.free)) + 14);
  } else {
    const mighty = mine.powers.length > 0 || mine.godlike === 'power';
    const finish = o.finish ?? (!up.length ? undefined : mighty && !held(me) && stakes !== 'friendly' ? 'ground punch' : level < 0.3 && up.length >= 2 ? 'run away' : 'last one');
    if (up.length && finish === 'ground punch') {
      const s = Math.max(t, ...up.map((x) => Math.min(x.f.free, t + 40))); const y = hero.value('yaw', s) + near(eye + 0.5 * hero.m - hero.value('yaw', s)); const here = hero.rootAt(s); shuffle(hero, s, [here[0], here[2]], 10, { yaw: y }); const x0 = Math.round(s) + 10; const g = groundPunch(hero, x0, [], {}); let n = 0;
      for (const x of up) if (x.f.free <= g.hit - 12) { const f = x.f; const far = flatDist(f.rootAt(x0), hero.rootAt(x0)); const b = Math.max(f.free, x0 + 2); if (far < 1.7) { const d = dirTo(hero, f, x0); const p = f.rootAt(b); if (far < 1.4) shuffle(f, b, [p[0] + d[0] * (1.6 - far), p[2] + d[2] * (1.6 - far)], 10); f.face('shock', b, 1); f.free = Math.max(f.free, b + 10); continue; } const e = comeIn(f, b, 1.6 + 0.3 * (n++ % 3)); f.set(e - 4, e + 4, { lean: 0.3 }); f.free = Math.max(f.free, e); }
      const g2 = groundPunch(hero, x0, up.map((x) => x.f), { radius: 4 }); out.hits.push(...g2.hits); say(`${name} ground punch`, x0, g2.end, name, { hit: g2.hit, power: 1 }); why(name, 'power', 'has kept it for the moment when all are near', g2.hit); out.best.push({ frame: g2.hit, from: g2.hit - 10, to: g2.hit + 22, at: g2.hits[0].at, why: 'finish', by: name, on: 'all' }); t = g2.end;
    } else if (up.length && finish === 'run away') {
      up.forEach((x, i) => { const f = x.f; const s = Math.max(f.free, t + 4 + i * 4); f.face('shock', s, 1.4).face('worried', s + 10, 0); const d = dirTo(hero, f, s); const p = f.rootAt(s); shuffle(f, s, [p[0] + d[0] * 0.3, p[2] + d[2] * 0.3], 9); f.free = travel(f, s + 14, [p[0] + d[0] * 6, p[2] + d[2] * 6], { style: 'run', turn: true }); x.out = true; });
      say('the others run away', t, t + 60, name); why(up[0].f.name, 'gives up', 'has seen what happened to the others', t); t += 30;
    } else for (const [i, x] of up.entries()) {
      // The best one is the last one, and he gets a real blow.
      const e = comeIn(x.f, Math.round(Math.max(x.f.free, t - 10)), held(x) ? 1.5 : 1.2); if (i === up.length - 1 && Math.abs(mine.eye.rank - x.head.able.eye.rank) < 0.4 && goal - t > 70) attack(x, Math.round(e), { lands: false });
      const s = Math.round(Math.max(e - 6, hero.free)); const m = pick(me, x, (q) => ends(q).length > 0 && !q.start && !q.holds && q.zone !== 'weapon' && q.power >= (i === up.length - 1 ? 0.6 : 0.4)); turnTo(hero, x.f, s); const l = ends(m); const b = blow(me, x, m, Math.round(Math.max(s, hero.free)), { answer: l.length ? l[l.length - 1] : 'down', lands: true, rule: 'ends it in time', text: 'one for each of them', counter: false }, i === up.length - 1 ? 1 : 0.8); x.falls++; bowl(x.f, b.hit.frame); t = hero.free;
    }
    let s = Math.max(t, hero.free) + 4; const y = hero.value('yaw', s) + near(eye + 0.35 * hero.m - hero.value('yaw', s)); hero.key('look', s, s + 8, 0); const q = hero.rootAt(s); shuffle(hero, s, [q[0], q[2]], 13, { yaw: y }); guard(hero, s, s + 13); s += 14;
    const tired = me.head.breath < 45 || me.head.balance < 55; const acts = held(me, s) ? [['staff', 'spear'].includes(held(me, s)!) ? 'leans on it' : 'rests it on the shoulder'] : stakes === 'deadly' ? ['stands still'] : tired ? ['breathes'] : (mine.art.acts?.wins ?? ['adjusts cuff']).filter((a) => a !== 'cheers'); const act = from(acts.length ? acts : ['breathes']);
    hero.free = doAct(act, hero, foes[0], s, out.hits); say(`${name} ${act}`, s, hero.free, name); out.end = Math.round(hero.free + 4);
  }
  out.arms = weaponsOf(all); out.winner = wins ? 'hero' : 'foes';
  out.hits.sort((x, y) => x.frame - y.frame); out.beats.sort((x, y) => x.frame - y.frame); out.best.sort((x, y) => x.frame - y.frame); out.why.sort((x, y) => x.frame - y.frame); out.script = out.beats.map((b) => b.text);
  return out;
}
