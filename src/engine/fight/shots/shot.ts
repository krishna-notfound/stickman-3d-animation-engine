/**
 * A shot from beginning to end in one word: `shot({ from: raju, to: door, at: 40, gun: 'pistol' })`.
 * It works out when the bullet arrives, where it meets the thing and which mark it leaves; who is hit reacts. `<Shots>` draws it.
 */
import type { Actor } from '../../actor.ts';
import { add, clamp, len, mul, norm, seeded, sub, type Vec3 } from '../../math.ts';
import type { Hit } from '../moves.ts';
import { cross } from '../space.ts';
import { gunOf, type Gun, type GunName } from './guns.ts';
import { carriedGun, Gunner, gunnerFor, type GunnerOptions } from './gunner.ts';
import { partAt, sidedPart, takeHit, type HitAnswer, type HitPart, type Struck } from './react.ts';
import { stuffOf, type Stuff, type StuffName } from './stuff.ts';
import { Target } from './target.ts';

export type How = 'bullet' | 'stick' | 'cut' | 'notch' | 'bash' | 'graze';
/** One place where something has arrived, and the mark that stays there. */
export interface Landing {
  frame: number; how: How; at: Vec3; normal: Vec3; /** Where it was going. */ dir: Vec3;
  stuff: Stuff & { name: string };
  /** Radius of the hole in metres. */ hole: number;
  power: number; seed: number; gun?: Gun;
  /** A thing that moves takes the mark along. In its own space. */ on?: Target; local?: { at: Vec3; normal: Vec3; dir: Vec3; from: Vec3 };
  /** A person: the mark is a small tear in the clothes. */ who?: Struck;
  /** Small ones beside a first one: no dust of their own. */ small?: boolean;
  /** Length and way of a cut, in the picture of the surface: 0 lies, 1.57 stands. */ long?: number; slant?: number;
  /** It met nothing where it should have. */ lost?: boolean;
}
export interface Round { frame: number; arrive: number; from: Vec3; seed: number; gun: Gun; gunner?: Gunner; landings: Landing[]; /** Flies on to here when nothing is hit. */ past?: Vec3; /** Where it starts on this frame, for guns without a person. */ muzzle?: (f: number) => Vec3; way: Vec3 }
export interface Heard { frame: number; /** What happens, in one word: gunshot, metal, glass, case, fall ... */ sound: string; of?: string; at: Vec3; power: number }
export interface Shot {
  rounds: Round[]; landings: Landing[]; gunner?: Gunner;
  /** Frame of the first shot, of the first and the last hit, and when the one who was hit is free again. */
  fire: number; hit: number; last: number; end: number;
  /** For the camera, effects and others who read hits. */
  hits: Hit[];
  /** Everything that can be heard, by frame. */
  sounds: Heard[];
  struck?: Struck;
  /** Where the empty cases fall. */ floor: (x: number, z: number) => number;
  /** What is wrong with it, in plain words. See `checkShots`. */ asked: ShotOptions;
}
export interface ShotOptions extends GunnerOptions {
  /** Who shoots, or the end of a barrel: a point, or a point for each frame. */
  from: Actor | Vec3 | ((f: number) => Vec3);
  /** What is hit: a thing from `target()`, a person, or a point. For a point say also what is there, with `on`. */
  to: Target | Actor | Vec3 | ((f: number) => Vec3);
  /** Frame of the shot. */
  at: number;
  /** Without it the one that is carried (`carry` in the design), else a pistol. */
  gun?: GunName;
  /** What the thing at a point is made of: metal, wood, stone, glass, sand, water, cloth ... 'nothing' flies past into the distance. */
  on?: StuffName | 'nothing';
  /** Where its surface looks, when `to` is a point: up for ground, else back toward the gun along the nearest wall. */
  normal?: Vec3;
  /** Place on a thing, from its middle, in metres. */
  aim?: Vec3;
  /** Several shots: how many, frames between them, and how far they lie apart in metres. */
  times?: number; every?: number; spread?: number;
  /** Size of the mark, 1 is true to life. For a very wide picture 2. */
  size?: number;
  power?: number;
  /** A person: where, and what follows. */
  part?: HitPart; answer?: HitAnswer; wears?: 'armour' | 'vest' | 'helmet';
  /** Kneels, lies or holds the place until this frame. Without it to the end. */
  until?: number;
  seed?: number;
}
export const isActor = (v: unknown): v is Actor => typeof v === 'object' && v !== null && typeof (v as Actor).pose === 'function';
const flat = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[2]); return l < 1e-6 ? [0, 0, 1] : [v[0] / l, 0, v[2] / l]; };
/** The surface at a bare point: ground looks up, a wall looks along the axis that is nearest to the gun. */
export function guessNormal(dir: Vec3, s: Stuff): Vec3 {
  if (s.ground || dir[1] < -0.8) return [0, 1, 0];
  const f = flat(dir);
  return Math.abs(f[0]) >= Math.abs(f[2]) ? [-Math.sign(f[0]), 0, 0] : [0, 0, -Math.sign(f[2])];
}
const seedOf = (o: { seed?: number }, frame: number, p: Vec3): number => Math.abs(Math.round((o.seed ?? 1) * 977 + frame * 31 + p[0] * 127 + p[1] * 311 + p[2] * 73)) + 1;

/** Puts one mark on a thing or on a bare point. */
export function land(o: { frame: number; how: How; from: Vec3; to: Vec3; hole: number; power: number; seed: number; gun?: Gun; on?: Target; stuff?: Stuff & { name: string }; normal?: Vec3; small?: boolean; long?: number; slant?: number }): Landing {
  const dir = norm(sub(o.to, o.from));
  if (o.on) {
    const T = o.on;
    const [p, d] = [T.toLocal(o.from, o.frame), T.wayToLocal(dir, o.frame)];
    const m = T.meet(p, d);
    // Without a known shape it lies where it was aimed, until the model is measured.
    const local = m ?? { at: T.toLocal(o.to, o.frame), normal: T.wayToLocal(guessNormal(dir, T.stuff), o.frame) };
    const l: Landing = { frame: o.frame, how: o.how, at: T.toWorld(local.at, o.frame), normal: T.wayToWorld(local.normal, o.frame), dir, stuff: T.stuff, hole: o.hole * T.stuff.size, power: o.power, seed: o.seed, gun: o.gun, on: T, local: { ...local, dir: d, from: p }, small: o.small, long: o.long, slant: o.slant, lost: !m && T.shaped };
    T.marks.push(l);
    return l;
  }
  const stuff = o.stuff!;
  return { frame: o.frame, how: o.how, at: o.to, normal: norm(o.normal ?? guessNormal(dir, stuff)), dir, stuff, hole: o.hole * stuff.size, power: o.power, seed: o.seed, gun: o.gun, small: o.small, long: o.long, slant: o.slant };
}
/** Where a mark is on a later frame: it goes along with its thing. */
export function placeOf(l: Landing, f: number): { at: Vec3; normal: Vec3; dir: Vec3 } {
  if (!l.on || !l.local) return { at: l.at, normal: l.normal, dir: l.dir };
  const m = l.on.measured?.(l.local.from, l.local.dir) ?? l.local;
  return { at: l.on.toWorld(m.at, f), normal: l.on.wayToWorld(m.normal, f), dir: l.on.wayToWorld(l.local.dir, f) };
}

export function shot(given: ShotOptions): Shot {
  // On a whole frame: between two of them the barrel has already jumped when the flash is drawn, and the flash hangs in the air beside it.
  const o = { ...given, at: Math.round(given.at), every: given.every && Math.max(1, Math.round(given.every)) };
  const person = isActor(o.from) ? o.from : null;
  const asked = gunOf(o.gun ?? (person && carriedGun(person)) ?? 'pistol');
  // In the size in which it hangs on this person.
  const gunner = person ? gunnerFor(person, asked.name, o) : undefined;
  const gun = gunner?.gun ?? asked;
  const goal = isActor(o.to) ? o.to : null;
  const thing = o.to instanceof Target ? o.to : null;
  const times = Math.max(1, Math.round(o.times ?? 1));
  const every = Math.max(1, o.every ?? gun.every);
  const S = o.size ?? 1;
  const power = o.power ?? clamp(0.45 + gun.kick * 0.5, 0.3, 1);
  const part = goal ? sidedPart(goal, o.part ?? 'shoulder', person ? person.headPoint(o.at) : typeof o.from === 'function' ? o.from(o.at) : (o.from as Vec3), o.at) : '';
  const point = (f: number): Vec3 => (goal ? partAt(goal, part, f) : thing ? thing.toWorld(o.aim ?? [0, 0, 0], f) : typeof o.to === 'function' ? o.to(f) : (o.to as Vec3));
  const muzzle = typeof o.from === 'function' ? o.from : !person ? () => o.from as Vec3 : undefined;
  const nothing = o.on === 'nothing' || (!thing && !goal && o.on === undefined);
  const stuff = nothing || thing || goal ? undefined : stuffOf(o.on as string);
  const rounds: Round[] = [];
  const all: Landing[] = [];
  let struck: Struck | undefined;
  // First every order to the one who shoots, then the ways, because the body turns with the orders.
  const plan = Array.from({ length: times }, (_, i) => {
    const frame = o.at + i * every;
    const p0 = point(frame);
    const seed = seedOf(o, frame, p0) + i * 13;
    const r = seeded(seed * 3 + 1);
    const wide = i === 0 ? 0 : o.spread ?? (times > 1 ? 0.07 : 0);
    const [a, q] = [r() * Math.PI * 2, wide * Math.sqrt(0.15 + 0.85 * r())];
    return { frame, seed, off: [Math.cos(a) * q, Math.sin(a) * q] as const };
  });
  const aimed = (p: Vec3, from: Vec3, off: readonly [number, number]): Vec3 => {
    const d = norm(sub(p, from));
    const side = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    return add(p, add(mul(side, off[0]), mul(cross(side, d), off[1])));
  };
  if (gunner) for (const n of plan) gunner.add(n.frame, (t) => aimed(point(t), person!.headPoint(t), n.off), n.seed);
  for (const n of plan) {
    const from = gunner ? gunner.muzzleAt(n.frame) : muzzle!(n.frame);
    // A thing or a person that moves is met where it is when the bullet comes.
    let arrive = n.frame + 1;
    for (let k = 0; k < 3; k++) arrive = n.frame + Math.max(1, Math.round(len(sub(point(arrive), from)) / gun.speed));
    const to = aimed(point(arrive), from, n.off);
    const way = norm(sub(to, from));
    const round: Round = { frame: n.frame, arrive, from, seed: n.seed, gun, gunner, landings: [], muzzle, way };
    const how: How = gun.missile && gun.missile !== 'stone' ? 'stick' : gun.missile === 'stone' ? 'bash' : 'bullet';
    const base = { frame: arrive, how, from, hole: gun.hole * S, power, seed: n.seed, gun };
    if (nothing) round.past = add(from, mul(way, 90));
    else if (goal) {
      const armour = o.wears !== undefined;
      const first = !struck;
      const s = first ? takeHit(goal, { at: arrive, dir: way, part, power, answer: o.answer, wears: o.wears, until: o.until, from, seed: n.seed }) : struck!;
      struck ??= s;
      const at = partAt(goal, part, arrive);
      round.landings.push({ ...base, at, normal: mul(way, -1), dir: way, stuff: stuffOf(armour ? 'armour' : 'clothes'), how: s.answer === 'graze' ? 'graze' : how, who: s });
    } else if (gun.pellets) {
      const far = len(sub(to, from));
      const r = seeded(n.seed * 5 + 3);
      for (let i = 0; i < gun.pellets; i++) {
        const a = i * 2.4 + r();
        const q = i ? (gun.open ?? 0.03) * Math.min(far, 9) * Math.sqrt((i + r() * 0.6) / gun.pellets) * S : 0;
        round.landings.push(land({ ...base, to: aimed(to, from, [Math.cos(a) * q, Math.sin(a) * q]), on: thing ?? undefined, stuff, normal: o.normal, small: i % 3 !== 0 }));
      }
    } else round.landings.push(land({ ...base, to, on: thing ?? undefined, stuff, normal: o.normal }));
    all.push(...round.landings);
    rounds.push(round);
  }
  const body = person ?? goal;
  const floor = (x: number, z: number) => (body ? body.groundAt(x, z) : 0);
  const s: Shot = {
    rounds, landings: all, gunner, struck, floor, asked: o,
    fire: rounds[0].frame, hit: rounds[0].arrive, last: rounds[rounds.length - 1].arrive, end: struck?.end ?? rounds[rounds.length - 1].arrive + 24,
    hits: [...all.filter((l) => !l.small).map((l) => ({ frame: l.frame, at: l.at, dir: l.dir, power: l.power, kind: 'shot' as const })), ...(struck?.hits ?? [])],
    sounds: [],
  };
  s.sounds = heard(s);
  return s;
}
export interface HitThingOptions {
  /** What is struck: a thing from `target()`, or a point with `on`. */
  to: Target | Vec3; at: number; on?: StuffName; normal?: Vec3; aim?: Vec3;
  /** With what: a blade cuts, an axe leaves a notch, a club, hammer, fist or foot leaves a dent. */
  with?: 'sword' | 'knife' | 'axe' | 'club' | 'hammer' | 'fist' | 'kick' | (string & {});
  /** Where the blow comes from: a point, or who strikes. */
  from: Vec3 | Actor;
  power?: number; size?: number;
  /** A cut: metres long, and its slant: 0 lies, 1.57 stands. */
  long?: number; slant?: number; seed?: number;
}
const TOOLS: Record<string, { how: How; hole: number; long?: number }> = { sword: { how: 'cut', hole: 0.008, long: 0.3 }, knife: { how: 'cut', hole: 0.006, long: 0.13 }, axe: { how: 'notch', hole: 0.024, long: 0.15 }, club: { how: 'bash', hole: 0.034 }, hammer: { how: 'bash', hole: 0.028 }, fist: { how: 'bash', hole: 0.036 }, kick: { how: 'bash', hole: 0.046 } };
/** The same answer for a blow with a sword, a club or a fist: `hitThing({ from: raju, to: fence, at: hit.frame, with: 'axe' })`. */
export function hitThing(o: HitThingOptions): Shot {
  const tool = TOOLS[o.with ?? 'club'] ?? (/blade|sword|talwar|katana|sabre|cut/.test(o.with ?? '') ? TOOLS.sword : /axe/.test(o.with ?? '') ? TOOLS.axe : TOOLS.club);
  const thing = o.to instanceof Target ? o.to : undefined;
  const to = thing ? thing.toWorld(o.aim ?? [0, 0, 0], o.at) : (o.to as Vec3);
  const from: Vec3 = isActor(o.from) ? (() => { const p = o.from.bodyAt(o.at).torsoTop; return [p[0], to[1] + 0.05, p[2]] as Vec3; })() : o.from;
  const S = o.size ?? 1;
  const power = o.power ?? 0.6;
  const seed = seedOf(o, o.at, to);
  const l = land({ frame: o.at, how: tool.how, from, to, hole: tool.hole * S * (0.7 + 0.5 * power), power, seed, on: thing, stuff: thing ? undefined : stuffOf(o.on ?? 'wood'), normal: o.normal, long: (o.long ?? tool.long ?? 0) * S, slant: o.slant });
  const who = isActor(o.from) ? o.from : null;
  const s: Shot = { rounds: [], landings: [l], floor: (x, z) => (who ? who.groundAt(x, z) : 0), fire: o.at, hit: o.at, last: o.at, end: o.at + 20, hits: [{ frame: o.at, at: l.at, dir: l.dir, power, kind: ['metal', 'steel', 'armour'].includes(l.stuff.name) ? 'clash' : 'block' }], sounds: [], asked: { from: o.from, to: o.to, at: o.at, on: o.on } };
  s.sounds = heard(s);
  return s;
}
/** Each thing that can be heard, with its frame, for a list of effects. */
export function heard(s: Shot): Heard[] {
  const out: Heard[] = [];
  for (const r of s.rounds) {
    const quiet = !r.gun.flash;
    out.push({ frame: r.frame, sound: quiet ? (r.gun.hold === 'throw' ? 'throw' : 'bowstring') : 'gunshot', of: r.gun.name, at: r.from, power: quiet ? 0.5 : 0.5 + 0.5 * r.gun.kick });
    if (r.gun.moves?.from !== undefined) out.push({ frame: r.frame + r.gun.moves.at, sound: 'pump', of: r.gun.name, at: r.from, power: 0.5 });
    if (r.gun.out && r.gun.every > 3) out.push({ frame: r.frame + Math.round(r.gun.out.late) + 15, sound: 'case', of: r.gun.name, at: [r.from[0], s.floor(r.from[0], r.from[2]), r.from[2]], power: 0.25 });
  }
  const falls = new Set<Target>();
  for (const l of s.landings) {
    if (l.small) continue;
    out.push({ frame: l.frame, sound: l.who && l.stuff.name === 'armour' ? 'clank' : l.how === 'stick' && l.stuff.sticks ? 'stick' : l.stuff.sound, of: l.stuff.name, at: l.at, power: l.power });
    if (l.on && l.on.falls !== null && !falls.has(l.on) && l.on.falls === l.frame && l.stuff.mark === 'glass') { falls.add(l.on); out.push({ frame: l.frame + 2, sound: 'glass falls', of: l.stuff.name, at: l.at, power: 0.9 }); }
    if (l.stuff.leaks) out.push({ frame: l.frame + 1, sound: l.stuff.leaks === 'air' ? 'air' : 'water', of: l.stuff.name, at: l.at, power: 0.5 });
  }
  for (const h of s.struck?.hits ?? []) out.push({ frame: h.frame, sound: h.kind === 'fall' ? 'fall' : 'body', at: h.at, power: h.power });
  return out.sort((a, b) => a.frame - b.frame);
}
