/**
 * Where people wear a weapon. `carry: [{ weapon: 'katana', at: 'back' }]` in a design is all that is needed: the scabbard, its strap and the
 * weapon hang on the body, outside of whatever it wears, and go with it in both styles.
 * Pure functions: a place depends only on the pose. `x` points to the wearer's left, `y` up the trunk, `z` forward.
 */
import type { Build, Pose } from '../actor.ts';
import type { PartDef } from '../custom.ts';
import type { Look } from '../draw.ts';
import { add, clamp, dot, len, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { beanOf, partSculpt, torsoFrame, wornParts } from '../shape.ts';
import { edgeFor, type Spot } from '../fight/blades/space.ts';
import { coverOf, mouthOf } from '../fight/blades/covers.ts';
import { sized, weaponOf, type Weapon } from '../fight/blades/weapons.ts';
import { tailor } from '../tailor.ts';
import { STAR } from './guns.ts';
import './arsenal.ts';

export const CARRY_PLACES = ['back', 'hip', 'belt', 'low back', 'thigh', 'boot', 'pouch'] as const;
export type CarryPlace = (typeof CARRY_PLACES)[number];
/** One thing on the body. Only `weapon` is needed; the place that suits it is chosen. */
export interface Carry {
  weapon: string;
  /** `back` slanting over the shoulder, `hip`, `belt` in the front of the sash, `low back` level behind the waist, `thigh` a holster, `boot`, `pouch`. */
  at?: CarryPlace;
  /** Colour of the grip and its metal. */
  color?: string; accent?: string;
  /** Colour of the scabbard, holster or pouch, and of the strap. */
  cover?: string; strap?: string | false;
  /** The hand that draws it: a sword hangs on the other side. Default R. */
  hand?: 'L' | 'R';
  /** Only the cover: the weapon is lost, or already somewhere else. */
  empty?: boolean;
  /** 1 is life size for a grown person. Small people get small weapons by themselves. */
  size?: number;
}
export interface Holster {
  entry: Carry; index: number; weapon: Weapon; place: CarryPlace; /** 1: drawn with the right hand. */ k: 1 | -1;
  /** On the trunk: grip, way to the tip, way of the edge. */
  at: Vec3; y: Vec3; x: Vec3;
  /** Points away from the body where it lies. */
  out: Vec3;
  /** Where rings of leather hold it, along Y. */
  rings?: [number, number] | [number];
  /** Which side of it lies on the body: +1 or -1 along its third axis. */
  inner: 1 | -1;
}
/** What a draw does to the cover: how far it slides down its strap, and which way it points while the blade runs out. */
export interface GearState { out: boolean; slide: number; /** Moved on the trunk, in metres. */ shift?: Vec3; tilt?: Vec3; still: number; /** While the blade runs along its scabbard: how far it is out, in metres. */ run?: number }
export const AT_REST: GearState = { out: false, slide: 0, still: 0 };

/** Small things are drawn a little larger than life, or nobody sees what they are. */
const LARGER: Record<string, number> = { 'throwing star': STAR };
const SUITS: Record<string, CarryPlace> = { katana: 'hip', wakizashi: 'hip', nodachi: 'back', 'ninja sword': 'back', dagger: 'hip', 'throwing star': 'pouch', mace: 'hip' };
export const placeFor = (w: Weapon): CarryPlace => SUITS[w.name] ?? (w.cover === 'holster' ? 'thigh' : w.as === 'sword' || w.as === 'dagger' ? 'hip' : 'back');

/** What is wrong with a list of things to carry, in plain words. */
export function carryProblems(list: unknown): string[] {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) return [`carry must be a list: carry: [{ weapon: 'katana', at: 'back' }]`];
  const bad: string[] = [];
  for (const c of list as Carry[]) {
    if (!c || typeof c.weapon !== 'string') { bad.push(`carry: every entry needs a weapon: { weapon: 'katana', at: 'back' }`); continue; }
    try { const w = weaponOf(c.weapon); if (w.as === 'shield' || w.as === 'arrow') bad.push(`carry "${c.weapon}": ${w.as === 'arrow' ? "arrows hang in wear: [{ style: 'quiver' }]" : 'a shield is held, not worn'}`); } catch (e) { bad.push(`carry: ${(e as Error).message}`); }
    if (c.at !== undefined && !CARRY_PLACES.includes(c.at)) bad.push(`carry "${c.weapon}": at "${c.at}" does not exist. Use one of: ${CARRY_PLACES.join(', ')}`);
    for (const k of ['color', 'accent', 'cover', 'strap'] as const) if (c[k] && !/^#[0-9a-f]{6}$/i.test(String(c[k]))) bad.push(`carry "${c.weapon}": ${k} "${c[k]}" must be a six-digit colour like "#2c3550"`);
  }
  return bad;
}

/** How far a line of points must lie from the middle, along `n`, to be outside of trunk and clothes. */
function clearance(look: Look, b: Build, line: Vec3[], n: Vec3, r: number, cape: boolean): number[] {
  const B = beanOf(b);
  const cloud: Vec3[] = [];
  for (let i = 0; i < 40; i++) for (let j = 0; j <= 20; j++) cloud.push(B.spot((i / 40) * Math.PI * 2, j / 20, 0.004));
  for (const w of wornParts(look, b)) {
    if (w.on !== 'body' || w.name.startsWith('carry ')) continue;
    const s = partSculpt(w, b, true);
    if (!s) continue;
    const { pos, pieces } = s.mesh();
    for (const p of pieces) {
      // A sword hangs over a cape on the back, and under one everywhere else.
      if (p.trail && !cape) continue;
      for (let i = p.v0; i < p.v1; i++) cloud.push([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    }
  }
  const near = r + 0.012;
  return line.map((q) => {
    let far = -Infinity;
    for (const v of cloud) {
      const d = sub(v, q);
      const h = dot(d, n);
      const side = Math.hypot(d[0] - n[0] * h, d[1] - n[1] * h, d[2] - n[2] * h);
      if (side < near) far = Math.max(far, h);
    }
    return far === -Infinity ? 0 : far + r;
  });
}

const kept = new WeakMap<Look, WeakMap<Build, Holster[]>>();
/** Everything somebody carries, with its place on this body and over these clothes. Worked out once. */
export function holstersOf(look: Look, b: Build): Holster[] {
  if (!look.carry?.length) return [];
  let known = kept.get(look);
  if (!known) kept.set(look, (known = new WeakMap()));
  let list = known.get(b);
  if (!list) { known.set(b, (list = [])); list.push(...hang(look, b)); }
  return list;
}

function hang(look: Look, b: Build): Holster[] {
  const body = clamp((b.hip + b.torso) / 1.17, 0.55, 1.08);
  const many: Record<string, number> = {};
  return look.carry!.map((entry, index): Holster => {
    const plain = weaponOf(entry.weapon);
    const place = entry.at ?? placeFor(plain);
    const weapon = sized(plain, (entry.size ?? LARGER[plain.name] ?? 1) * (body > 1 ? 1 : body) * (place === 'boot' ? 0.66 : place === 'belt' ? 0.85 : 1));
    const side = entry.hand === 'L' ? -1 : 1;
    const nth = many[place + (place === 'back' ? '' : side)] = (many[place + (place === 'back' ? '' : side)] ?? 0) + 1;
    // The second one on the back crosses the first.
    const k = (place === 'back' && nth === 2 && !entry.hand ? -1 : side) as 1 | -1;
    const L = weapon.long;
    const cover = coverOf(weapon);
    const thick = cover === 'sheath' ? 0.022 : cover === 'pouch' ? 0.03 : cover === 'holster' ? 0.032 : Math.min(0.05, Math.max(0.03, (weapon.thick ?? 0.02) + 0.01));
    const deep = b.depth * (b.waist / 0.165);
    let at: Vec3; let y: Vec3; let x: Vec3; let out: Vec3; let rings: Holster['rings'] = cover === 'loops' ? weapon.hold ?? [0.1, 0.34] : undefined;
    if (place === 'back') {
      out = [0, 0, -1];
      if (cover === 'sheath') {
        // Out over the shoulder just so far that the grip is seen beside the head.
        const mouth: Vec3 = [-0.19 * (b.chest / 0.115), b.torso * 0.93, 0];
        const head: Vec3 = [0, b.torso + b.head * 0.84, 0];
        const R = b.head * Math.max(b.headWide ?? 1, b.headTall ?? 1) * 1.13;
        let a = 0.64;
        for (; a < 1.12; a += 0.03) { const d: Vec3 = [Math.sin(a), -Math.cos(a), 0]; const v = sub(head, mouth); if (Math.abs(v[0] * d[1] - v[1] * d[0]) > R) break; }
        y = [Math.sin(a), -Math.cos(a), 0];
        // Two on the back cross each other: one lies over the other.
        at = sub(mouth, mul(y, mouthOf(weapon)));
        x = [Math.cos(a), Math.sin(a), 0];
      } else {
        // A pole, an axe, a gun: its head beside the left ear, its foot at the right hip, where the hand finds it.
        let a = 0.6;
        const c: Vec3 = [0, b.torso * (weapon.as === 'bow' ? 0.56 : 0.6), 0];
        for (; a < 1.05; a += 0.03) if ((b.torso + b.head * 0.84 - c[1]) * Math.sin(a) > b.head * Math.max(b.headWide ?? 1, b.headTall ?? 1) * 1.09 + thick) break;
        y = [Math.sin(a), Math.cos(a), 0];
        const mid = weapon.as === 'bow' ? 0 : (L - weapon.end) / 2;
        // Low enough to be reached, high enough to miss the ground.
        at = sub(c, mul(y, clamp(mid, 0, 0.3)));
        x = [Math.cos(a), -Math.sin(a), 0];
      }
    } else if (place === 'low back') {
      out = [0, 0, -1];
      y = norm([1, -0.16, 0]);
      at = [-b.waist * 0.95 - 0.02, b.torso * 0.26, 0];
      x = [0.16, 1, 0];
    } else if (place === 'belt') {
      out = [0, 0, 1];
      y = norm([0.86, -0.5, 0]);
      at = [-0.09, b.torso * 0.5, 0];
      x = [-0.5, -0.86, 0];
    } else if (place === 'thigh' || (place === 'hip' && cover !== 'sheath')) {
      // On the side of the hand that draws it, hanging straight down.
      out = [-1, 0, 0];
      const up = cover === 'loops';
      y = up ? norm([0, 1, 0.14]) : norm([0, -1, 0.1]);
      // An axe or a mace hangs with its head on the belt and its handle beside the leg.
      at = [0, up ? b.torso * 0.12 - L * 0.6 : b.torso * 0.12, up ? -0.06 : 0.02];
      x = up ? [0, -0.14, 1] : [0, 0.1, 1];
      if (up) rings = [L * 0.58];
    } else if (place === 'pouch') {
      out = norm([-0.8, 0, -0.6]);
      y = [0, 1, 0];
      at = [0, b.torso * 0.17, 0];
      x = norm([-0.6, 0, 0.8]);
    } else if (place === 'boot') {
      out = [-1, 0, 0]; y = [0, -1, 0]; at = [-b.waist * k, -b.leg * 1.1, 0]; x = [0, 0, 1];
      return { entry, index, weapon, place, k, at, y, x, out: [-k, 0, 0], inner: 1 };
    } else {
      // The scabbard of a sword at the other hip, its edge up as with a katana, or hanging steeper with a straight sword.
      out = [1, 0, 0];
      const long = clamp(L / 0.8, 0, 1.3);
      const curved = /katana|wakizashi|nodachi|ninja/.test(plain.name);
      y = curved ? norm([0.1, -0.5 * long, -0.84]) : norm([0.1, -0.78, -0.6]);
      x = curved ? [0, 0.84, -0.5] : [0, -0.6, 0.78];
      at = [0, b.torso * 0.2 + (nth - 1) * 0.055, 0.075 - (nth - 1) * 0.045];
    }
    // Outside of the clothes along its whole length: the end near the hand first, then the far one.
    const n = out;
    const lo = cover === 'pouch' ? -0.03 : place === 'back' && cover !== 'sheath' ? -weapon.end : -weapon.end * 0.6;
    const S = Array.from({ length: 9 }, (_, i) => lerp(lo, L, i / 8));
    const free = clearance(look, b, S.map((s) => { const q = add(at, mul(y, s)); return sub(q, mul(n, dot(q, n))); }), n, thick, place === 'back');
    // On the back the fist has to find room between grip and shoulder.
    const gap = (place === 'back' && cover === 'sheath' ? 0.02 + (look.carry!.some((c) => c.at === 'low back') ? 0.045 : 0) : 0.006) + (place === 'back' || place === 'hip' ? (nth - 1) * (place === 'back' ? 0.05 : 0.046) : 0);
    const u = S.map((_, i) => i / 8);
    let d0 = Math.max(...free.slice(0, 4)) + gap;
    d0 = Math.max(d0, place === 'back' || place === 'low back' ? deep * 0.95 + 0.02 : 0);
    // A head on the belt with its handle below: the whole of it as far out as the widest place needs.
    if (rings && place !== 'back') d0 = Math.max(...free) + gap;
    let d1 = d0;
    u.forEach((t, i) => { if (t > 0.3) d1 = Math.max(d1, (free[i] + gap - d0 * (1 - t)) / t); });
    d1 = Math.min(d1, d0 + 0.16 * Math.max(0.4, L));
    // A blade at the hip that points outward a little keeps that.
    const y0 = sub(y, mul(n, dot(y, n)));
    const tip = add(mul(y0, L - lo), mul(n, Math.max(d1 - d0, place === 'hip' && cover === 'sheath' ? 0.07 * L : 0)));
    y = norm(tip);
    at = add(sub(at, mul(n, dot(at, n))), mul(n, d0 + dot(y, n) * -lo));
    const flip = (v: Vec3): Vec3 => [v[0] * k, v[1], v[2]];
    return { entry, index, weapon, place, k, at: flip(at), y: flip(y), x: flip(norm(x)), out: flip(n), rings, inner: (x[1] * y[2] - x[2] * y[1]) * n[0] + (x[2] * y[0] - x[0] * y[2]) * n[1] + (x[0] * y[1] - x[1] * y[0]) * n[2] < 0 === k > 0 ? 1 : -1 };
  });
}

/** The trunk of somebody, and what is known of the rest. A fight asks with the trunk alone. */
export type Trunk = Pick<Pose, 'hips' | 'torsoTop' | 'torsoYaw' | 'squash' | 'build'> & Partial<Pick<Pose, 'hairLag' | 'legL' | 'legR' | 'footL' | 'footR' | 'root' | 'rest' | 'tumbling'>>;
/** The place of the cover, and of the weapon while it is in it, in the world. `floor` is the height of the ground. */
export function spotOf(h: Holster, p: Trunk, s: GearState = AT_REST, floor?: number): Spot {
  const F = torsoFrame(p as Pose);
  const dir = (v: Vec3): Vec3 => add(mul(F.x, v[0]), add(mul(F.y, v[1]), mul(F.z, v[2])));
  if (h.place === 'boot' && p.legL && p.legR) {
    // On the outside of the shin of the side that draws it.
    const leg = h.k > 0 ? p.legR : p.legL;
    const y = norm(sub(leg.end, leg.mid));
    const out = norm(sub(mul(F.x, -h.k), mul(y, dot(mul(F.x, -h.k), y))));
    return { at: add(add(lerpV(leg.mid, leg.end, 0.42), mul(out, 0.05)), mul(y, -0.02)), y, x: edgeFor(y, F.z) };
  }
  const loose = 1 - s.still;
  const lag = clamp(p.hairLag ?? 0, -0.5, 0.5) * loose;
  let y = norm(s.tilt ? dir(s.tilt) : dir(h.y));
  let x = dir(h.x);
  const hangs = h.place === 'hip' || h.place === 'thigh';
  const y1 = y;
  if (hangs) {
    // It hangs from the belt: gravity keeps it from following a bent trunk all the way, and it swings after every start and stop.
    if (h.place === 'thigh' || coverOf(h.weapon) !== 'sheath') {
      const leg = p.legL && p.legR && (h.k > 0 ? p.legR : p.legL);
      if (leg && loose > 0) { const down = norm(sub(leg.mid, leg.a)); const along = mul(down, dot(down, y) < 0 ? -1 : 1); y = norm(add(mul(y, 1 - 0.55 * loose), mul(along, 0.55 * loose))); }
    }
    if (lag) y = norm(add(y, mul(F.z, lag * 0.45)));
  } else if (lag && (h.place === 'back' || h.place === 'pouch')) y = norm(add(y, mul(F.z, lag * 0.06)));
  const L = h.weapon.long;
  let at = add(F.at, add(mul(F.x, h.at[0] * F.fat), add(mul(F.y, h.at[1] * F.tall), mul(F.z, h.at[2] * F.fat))));
  if (s.tilt) { // It turns about its mouth.
    const m = mouthOf(h.weapon); at = sub(add(at, mul(norm(dir(h.y)), m)), mul(y, m));
  }
  // It swings about the ring at the belt that holds it.
  else if (hangs && h.rings) at = sub(add(at, mul(y1, h.rings[0])), mul(y, h.rings[0]));
  if (s.shift) at = add(at, dir(s.shift));
  at = add(at, mul(y, s.slide));
  // Never in the ground: the far end comes up, and if that is not enough, the whole thing.
  if (floor !== undefined && !p.tumbling) {
    const low = floor + 0.03 + (h.weapon.bend?.(L) ?? 0) * Math.max(0, x[1]);
    const ends: [number, number] = coverOf(h.weapon) === 'sheath' || h.place === 'pouch' ? [0, L] : [-h.weapon.end, L];
    // Who sits has the scabbard level with the seat, beside it and not in it.
    const sits = p.legL && p.legR ? clamp(1 - (p.hips[1] - Math.max(p.legL.mid[1], p.legR.mid[1])) / (0.55 * (p.build.leg || 0.3)), 0, 1) : 0;
    const seat = hangs && loose > 0 && coverOf(h.weapon) === 'sheath' && sits > 0 && !p.rest ? lerp(low, Math.max(low, p.hips[1] - 0.02), sits * loose) : low;
    const far = Math.abs(ends[1]) > Math.abs(ends[0]) || y[1] < 0 ? ends[1] : ends[0];
    const e = at[1] + y[1] * far;
    if (e < seat && far) {
      const v = clamp((seat - at[1]) / far, -0.98, 0.98);
      const f = Math.hypot(y[0], y[2]);
      const flat: Vec3 = f > 0.05 ? [y[0] / f, 0, y[2] / f] : norm([-F.z[0], 0, -F.z[2]]);
      const w = Math.sqrt(1 - v * v);
      y = norm([flat[0] * w, v, flat[2] * w]);
    }
    const lowest = Math.min(at[1] + y[1] * ends[0], at[1] + y[1] * ends[1], at[1]);
    if (lowest < low) at = [at[0], at[1] + low - lowest, at[2]];
  }
  x = edgeFor(y, x);
  return { at, y, x };
}
/** The weapon when it has come `run` metres out of a scabbard that hangs at `s`. A curved blade follows its curve, so its grip swings a little. */
export function runOut(w: Weapon, s: Spot, run: number): Spot {
  if (!run) return s;
  const [b, L, m] = [w.bend, w.long, mouthOf(w)];
  if (!b) return { at: sub(s.at, mul(s.y, run)), y: s.y, x: s.x };
  // It passes through the mouth, and its tip still lies in the middle of the scabbard.
  const left = Math.max(1e-3, L - m - run);
  const r = L - m - left;
  const slope = (b(L) - b(L - r) - b(m + r) + b(m)) / left;
  const side = b(m + r) - b(m) - slope * (m + r);
  const y = norm(add(s.y, mul(s.x, slope)));
  return { at: add(sub(s.at, mul(s.y, run)), mul(s.x, side)), y, x: edgeFor(y, s.x) };
}
const lerpV = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** The floor under a finished pose. */
export const floorOf = (p: Pose): number => (p.carried ? -1e3 : Math.min(p.footL.floor ?? p.root[1], p.footR.floor ?? p.root[1]));

export interface GearItem { holster: Holster; state: GearState; spot: Spot; /** Away from the body, in the world. */ out: Vec3 }
/** Everything carried in one pose, for drawing it. */
export function gearIn(look: Look, p: Pose): GearItem[] {
  return holstersOf(look, p.build).map((holster, i) => {
    const state = p.gear?.[i] ?? { ...AT_REST, out: !!holster.entry.empty };
    const F = torsoFrame(p);
    const o = holster.out;
    return { holster, state, spot: spotOf(holster, p, state, floorOf(p)), out: norm(add(mul(F.x, o[0]), add(mul(F.y, o[1]), mul(F.z, o[2])))) };
  });
}
/** The colours of the weapon and of its cover. */
export const coverColors = (h: Holster) => ({ color: h.entry.cover ?? undefined, accent: h.entry.accent });
export const metalColors = (h: Holster) => ({ color: h.entry.color, accent: h.entry.accent });

// ---------------------------------------------------------------- straps
interface StrapInfo { k: number; color: string; accent: string; [q: string]: unknown }
/** Over the shoulder of the drawing hand, across the chest to the other side, and up the back again. */
const CROSS: PartDef = { sculpt: (s, info) => {
  const k = (info.options as StrapInfo).k;
  const line = (u: number): [number, number] => [lerp(0.8, -1.52, u), lerp(1.0, 0.16, u ** 0.85)];
  const face = (back: boolean, off: number) => (u: number, v: number): Vec3 => { const [a, h] = line(u); const az = (a + (v - 0.5) * 0.18) * -k; return info.on(back ? Math.PI - az : az, h + (v - 0.5) * 0.115, off); };
  // A cape hides what runs up the back.
  for (const back of info.options.cape ? [false] : [false, true]) s.slab(face(back, 0.027), face(back, 0.004), { color: info.color, ink: 0.7, shine: 0.2 }, 24, 3);
  s.slab((u, v) => info.on(lerp(-0.8, -2.34, u) * k, 1.0 - 0.09 * v, 0.027), (u, v) => info.on(lerp(-0.8, -2.34, u) * k, 1.0 - 0.09 * v, 0.004), { color: info.color, ink: 0.7, shine: 0.2 }, 12, 3);
  const [a, h] = line(0.42);
  s.ball(info.on(a * -k, h, 0.03), [0.018, 0.018, 0.008], { color: info.accent, ink: 0.5, shine: 0.9 }, { yaw: a * -k, detail: 14 });
} };
/** A narrow belt for whatever hangs at the waist. */
const ROUND: PartDef = { sculpt: (s, info) => { tailor({ solid: s, info, look: info.look, layer: 5, place: 'body' }).belt(info.color, { h: 0.14, wide: 0.034, buckle: info.accent }); } };
/** The straps of a design, as parts that are worn: they fit the body and are drawn with it. */
/** `belted` says that the clothes have a belt of their own. */
export function strapsOf(look: Look, belted: () => boolean = () => false): { name: string; def: PartDef; options: Record<string, unknown> }[] {
  if (!look.carry?.length) return [];
  const list: { name: string; def: PartDef; options: Record<string, unknown> }[] = [];
  let backs = 0;
  let belt = false;
  const cape = !!look.wear?.some((w) => /cape|cloak/.test(w.style));
  for (const c of look.carry) {
    const w = weaponOf(c.weapon);
    const place = c.at ?? placeFor(w);
    if (place === 'boot') continue;
    const color = c.strap || '#5a3a28';
    const accent = '#d9b45a';
    if (place === 'back') { const k = c.hand === 'L' || (++backs === 2 && !c.hand) ? -1 : 1; if (c.strap !== false) list.push({ name: `carry strap ${list.length}`, def: CROSS, options: { color, accent, k, cape } }); } else if (!belt && c.strap !== false) { belt = true; if (!belted()) list.push({ name: 'carry belt', def: ROUND, options: { color, accent } }); }
  }
  return list;
}
/** The nearest that a line piece comes to a point, for checks. */
export const gapTo = (a: Vec3, b: Vec3, p: Vec3): number => { const d = sub(b, a); const t = clamp(dot(sub(p, a), d) / Math.max(1e-9, dot(d, d)), 0, 1); return len(sub(p, add(a, mul(d, t)))); };
