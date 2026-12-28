/** Head and body shapes shared by both styles, and drawing solid parts as 2D ink. */
import type { Build, Pose } from './actor.ts';
import { strapsOf } from './carry/places.ts';
import { custom, type PartDef, type PartInfo } from './custom.ts';
import type { Look } from './draw.ts';
import { overSaddle, saddleOf, trailing, type Trail } from './held/saddle.ts';
import { openOver, wearing } from './wear.ts';
import { clamp, dot, forwardOf, lerp, lerp3, len, norm, sub, type Vec3 } from './math.ts';
import { Sculpt, smooth, tone } from './solid/sculpt.ts';

/** A point on the round head. `r` is 1 on the skin. */
export function skull(az: number, el: number, r = 1): Vec3 {
  const s = Math.sin(el);
  // Slightly narrower at the chin than at the brow.
  const w = Math.cos(el) * (0.985 + 0.045 * s - 0.03 * s * s) * r;
  return [Math.sin(az) * w, s * r, Math.cos(az) * w];
}

/** How far a direction must move out to turn a ball into a rounded box. */
export function boxy(d: Vec3, square: number): number {
  if (square <= 0) return 1;
  const n = 2 / (1 - clamp(square, 0, 1) * 0.82);
  const u = norm(d);
  return Math.min(1.45, (Math.abs(u[0]) ** n + Math.abs(u[1]) ** n + Math.abs(u[2]) ** n) ** (-1 / n));
}
/** Bends anything built on the round head onto this character's own head shape. */
export const headWarp = (b: Build) => {
  const [w, t, q] = [b.headWide ?? 1, b.headTall ?? 1, b.headSquare ?? 0];
  if (w === 1 && t === 1 && q === 0) return undefined;
  return (p: Vec3): Vec3 => {
    const k = boxy(p, q);
    return [p[0] * k * w, p[1] * k * t, p[2] * k * w];
  };
};

/** The bean: half-width, half-depth and height, from waist (0) to neck (1). Heights are for squash 1. */
export function bean(b: Build) {
  const wide = [b.waist, b.chest];
  const deep = [b.depth * (b.waist / 0.165) * 1.12, b.depth * 0.86];
  const y0 = -0.035;
  const y1 = b.torso + 0.02;
  const q = clamp(b.bodySquare ?? 0, 0, 1);
  const outline: [number, number, number][] = [];
  const quad = (a: number, c: number, d: number, t: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * d;
  const cubic = (a: number, c: number, d: number, e: number, t: number) => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * c + 3 * t * t * (1 - t) * d + t ** 3 * e;
  const r = 0.62 * (1 - q * 0.75);
  const yr = Math.min(b.waist * r, b.torso * 0.4);
  // Blend weights of the waist and chest sizes, so width and depth share one outline.
  for (let i = 0; i <= 8; i++) outline.push([quad(1 - r, 1, 1, i / 8), 0, quad(y0, y0, y0 + yr, i / 8)]);
  const neck = Math.min(b.chest * 0.6, b.torso * 0.3) * (1 - q * 0.7);
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    outline.push([cubic(1, 1, 0.92, 0, t), cubic(0, 0, 0, 1, t), cubic(y0 + yr, Math.max(y0 + yr, b.torso * 0.3), y1 - b.torso * 0.5, y1 - neck, t)]);
  }
  for (let i = 1; i <= 8; i++) outline.push([0, quad(1, lerp(0.95, 1, q), 0.02, i / 8), quad(y1 - neck, y1, y1, i / 8)]);
  /** A belly comes to a third of the height of the body most, and is gone at the hips and the neck. */
  const bulge = b.belly ? (y: number): number => b.belly! * Math.sin(Math.PI * clamp((y - y0) / (y1 - y0), 0, 1) ** 0.68) : () => 0;
  /** It stands out ahead, not behind: the middle of the body moves forward there. */
  const ahead = (y: number): number => bulge(y) * 0.55;
  const at = (y: number): [number, number] => {
    let i = 0;
    while (i < outline.length - 2 && outline[i + 1][2] < y) i++;
    const p = outline[i];
    const n = outline[i + 1];
    const t = clamp((y - p[2]) / Math.max(1e-6, n[2] - p[2]), 0, 1);
    const k0 = lerp(p[0], n[0], t);
    const k1 = lerp(p[1], n[1], t);
    return [k0 * wide[0] + k1 * wide[1] + bulge(y), k0 * deep[0] + k1 * deep[1] + ahead(y)];
  };
  /** How much a body with flat sides sticks out at an angle. */
  const side = (az: number) => boxy([Math.sin(az), 0, Math.cos(az)], q * 0.8);
  /** A point on the clothes. `off` lifts it from the surface, in metres. */
  const spot = (az: number, h: number, off = 0): Vec3 => {
    const y = lerp(y0, y1, h);
    const [w, d] = at(y);
    const k = side(az);
    return [Math.sin(az) * (w * k + off), y, Math.cos(az) * (d * k + off) + ahead(y)];
  };
  return { outline, y0, y1, wide, deep, at, side, spot, bulge, ahead };
}
export type Bean = ReturnType<typeof bean>;

const beans = new Map<string, Bean>();
export function beanOf(b: Build): Bean {
  const k = `${b.waist},${b.chest},${b.depth},${b.torso},${b.bodySquare ?? 0},${b.belly ?? 0}`;
  let v = beans.get(k);
  if (!v) beans.set(k, (v = bean(b)));
  return v;
}

/** Where the torso is and how it is turned. */
export interface Frame { at: Vec3; x: Vec3; y: Vec3; z: Vec3; fat: number; tall: number }
export function torsoFrame(p: Pose): Frame {
  const y = norm(sub(p.torsoTop, p.hips));
  // Turn first, then tip over the shortest way, so a body lying flat still knows where its chest points.
  const c = y[1];
  const k = 1 / Math.max(1e-4, 1 + c);
  const turn = (v: Vec3): Vec3 => {
    // Rotation that takes straight up to `y`, applied to a flat vector.
    const d = y[0] * v[0] + y[2] * v[2];
    return [v[0] - k * d * y[0], -d, v[2] - k * d * y[2]];
  };
  const f = forwardOf(p.torsoYaw);
  return { at: p.hips, x: turn([f[2], 0, -f[0]]), y, z: turn(f), fat: 1 / Math.sqrt(p.squash), tall: len(sub(p.torsoTop, p.hips)) / p.build.torso };
}

/**
 * Cloth that hangs below the waist. Each level of a skirt is a ring round both legs: it bends over the lap
 * when sitting, hangs straight when the body leans, stretches with a stride, and never goes through the floor.
 * `legs` is the radius of trousers below it.
 */
export function drape(p: Pose, F: Frame, legs = 0): (q: Vec3) => { at: Vec3; core: Vec3 } {
  const curve = (l: { a: Vec3; mid: Vec3; end: Vec3 }) => (t: number): Vec3 => [0, 1, 2].map((i) => {
    const c = l.mid[i] * 1.4 - (l.a[i] + l.end[i]) * 0.2;
    return (1 - t) ** 2 * l.a[i] + 2 * t * (1 - t) * c + t * t * l.end[i];
  }) as Vec3;
  const [L, R] = [curve(p.legL), curve(p.legR)];
  const floor = Math.min(p.footL.floor ?? p.root[1], p.footR.floor ?? p.root[1]) + 0.012;
  // In a boat or a plane that leans, the floor leans too: there cloth is lifted square to it.
  const deck = [p.footL.plane, p.footR.plane].filter((q) => q !== undefined);
  const lay = (at: Vec3): void => {
    if (!deck.length) { at[1] = Math.max(at[1], floor); return; }
    const up = deck[0].up;
    const less = 0.012 - Math.max(...deck.map((q) => dot(sub(at, q.at), up)));
    if (less > 0) for (let i = 0; i < 3; i++) at[i] += up[i] * less;
  };
  const levels = new Map<number, { c: Vec3; x: Vec3; z: Vec3; half: Vec3; w: number; level: number; flat: number; inner: Vec3; room: number }>();
  // How level the thighs are, and with them the cloth on them: in a chair, squatting, on the ground, bent deep.
  const thigh = norm(sub([0, 1, 2].map((i) => p.legL.mid[i] + p.legR.mid[i]) as Vec3, [0, 1, 2].map((i) => p.legL.a[i] + p.legR.a[i]) as Vec3));
  const shin = norm(sub([0, 1, 2].map((i) => p.legL.end[i] + p.legR.end[i]) as Vec3, [0, 1, 2].map((i) => p.legL.mid[i] + p.legR.mid[i]) as Vec3));
  const levelOf = (y: number) => clamp((0.86 - Math.abs(y)) / 0.36, 0, 1);
  const [laps, shins] = [levelOf(thigh[1]), levelOf(shin[1])];
  const level = (y: number) => {
    const key = Math.round(y * 2000);
    let v = levels.get(key);
    if (v) return v;
    const t = clamp(-y / p.build.hip, 0, 1);
    const w = clamp(-y / 0.14, 0, 1);
    const [l, r] = [L(t), R(t)];
    const mid = (k: number): Vec3 => { const [a, b] = [L(k), R(k)]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
    const along = norm(sub(mid(Math.max(0, t - 0.3)), mid(Math.min(1, t + 0.3))));
    const up = norm([0, 1, 2].map((i) => lerp(F.y[i], along[i], w * w * (3 - 2 * w))) as Vec3);
    const flat = (a: Vec3, n: Vec3): Vec3 => { const d = dot(a, n); return norm([a[0] - n[0] * d, a[1] - n[1] * d, a[2] - n[2] * d]); };
    const x = flat(F.x, up);
    const z: Vec3 = [x[1] * up[2] - x[2] * up[1], x[2] * up[0] - x[0] * up[2], x[0] * up[1] - x[1] * up[0]];
    // Where the thighs leave the trunk at an angle the cloth turns with them, right at the hips: it does not go on behind the seat.
    const turn = Math.acos(clamp(dot(F.y, along), -1, 1));
    const rigid: Vec3 = [0, 1, 2].map((i) => F.at[i] + F.y[i] * y * F.tall * (1 - 0.85 * laps * smooth(turn, 0.5, 1.2))) as Vec3;
    const m = mid(t);
    v = { c: [0, 1, 2].map((i) => lerp(rigid[i], m[i], w)) as Vec3, x, z, half: [(l[0] - r[0]) / 2, (l[1] - r[1]) / 2, (l[2] - r[2]) / 2], w, level: clamp((0.8 - Math.abs(up[1])) / 0.5, 0, 1),
      // Over the thighs the cloth lies flat as far as the knees, and opens again where it falls down before the shins.
      flat: laps * smooth(-y, 0.04, 0.15) * (1 - smooth(t, 0.56, 0.8) * (1 - shins)),
      // Between the belly and the thighs there is only so much room for the folds of the lap.
      inner: norm(sub(F.y, along)), room: 0.13 / Math.max(0.05, turn) };
    levels.set(key, v);
    return v;
  };
  const B = beanOf(p.build);
  const lying = Math.max(0.036, legs + 0.012);
  // On an animal it lies over the saddle and falls to both sides.
  const S = saddleOf(p);
  const ring = B.at(0);
  const astride = S && S.sits > 0 ? overSaddle(p, S, [ring[0] * F.fat, ring[1] * F.fat]) : null;
  const lies = clamp((0.75 - Math.abs(F.y[1])) / 0.45, 0, 1);
  return (q) => {
    const v = level(Math.min(0, q[1]));
    const d = Math.hypot(q[0], q[2]);
    const [ux, uz] = d > 1e-5 ? [q[0] / d, q[2] / d] : [0, 0];
    const dir: Vec3 = [0, 1, 2].map((i) => v.x[i] * ux + v.z[i] * uz) as Vec3;
    // Reach round whichever leg is on this side.
    const tight = (Math.abs(dot(v.half, dir)) + 0.05) * v.w;
    const full = Math.max(d * F.fat, tight);
    // Over level thighs the cloth lies down: it rests on the legs and does not stand open like a bell.
    let reach = lerp(full, Math.max(tight, full * 0.3), q[1] < 0 ? v.level * Math.abs(dir[1]) * (dir[1] > 0 ? 1 : 0.55) : 0);
    // It falls down beside level thighs and lies on the seat: no flap stands out at the sides or hangs under them.
    if (q[1] < 0 && v.level > 0) {
      const lap = Math.abs(dot(v.half, v.x)) + 0.075;
      const thick = 0.062;
      const side = Math.hypot(ux / lap, uz / thick);
      const round = 1 / Math.max(1e-6, side);
      reach = lerp(reach, Math.min(reach, round), v.level * smooth(-q[1], 0.05, 0.16));
    }
    if (q[1] < 0 && v.flat > 0) {
      const lap = Math.abs(dot(v.half, v.x)) + 0.055;
      // What is worn on top stays on top.
      const over = 0.18 * Math.max(0, d * F.fat - 0.12);
      reach = lerp(reach, Math.min(reach, 1 / Math.max(1e-6, Math.hypot(ux / lap, uz / lying)) + over), v.flat);
    }
    if (q[1] < 0) {
      const into = clamp(dot(dir, v.inner) * 1.4, 0, 1) * laps;
      if (into > 0) reach = lerp(reach, Math.min(reach, Math.max(v.room, lying, tight * 0.7) + 0.18 * Math.max(0, d * F.fat - 0.12)), into);
    }
    if (q[1] >= 0 && lies > 0 && dir[1] > 0) {
      // Cloth round a chest that lies down rests on it.
      const [bw, bd] = B.at(q[1]);
      reach = lerp(reach, Math.min(reach, Math.hypot(bw * ux, bd * uz) * F.fat + 0.014), lies * Math.min(1, dir[1] * 1.6));
    }
    const at: Vec3 = [v.c[0] + dir[0] * reach, v.c[1] + dir[1] * reach, v.c[2] + dir[2] * reach];
    if (q[1] > 0) for (let i = 0; i < 3; i++) at[i] += F.y[i] * q[1] * F.tall;
    if (astride && q[1] < 0) {
      const w = S!.sits * smooth(-q[1], 0, 0.09);
      const there = astride(ux, uz, d * F.fat, -q[1] * F.tall);
      for (let i = 0; i < 3; i++) at[i] = lerp(at[i], there[i], w);
      lay(at);
      return { at, core: lerp3(v.c, p.hips, S!.sits) };
    }
    if (p.flow && q[1] < 0) { const by = p.flow(at, v.c, clamp(-q[1] / p.build.hip, 0, 1)); for (let i = 0; i < 3; i++) at[i] += by[i]; }
    lay(at);
    return { at, core: v.c };
  };
}

/** The ends of a scarf on somebody who walks: they swing off the chest and to the side with every step. A cape turns as a whole, see `sway` of tailor.ts. */
function walked(p: Pose, F: Frame): (t: Trail) => (q: Vec3) => Vec3 {
  const side = Math.sin(p.torsoYaw - p.yaw) * 1.1;
  return (t) => (q) => {
    const down = Math.max(0, t.top - q[1]);
    const out = t.way === 'cape' ? -1 : Math.cos(t.az) < 0 ? -1 : 1;
    const a = Math.min(0.9, Math.max(0, p.stride! * 1.7)) * Math.min(1, down * 6);
    const v: Vec3 = [q[0] + down * side, q[1] + down * (1 - Math.cos(a)), q[2] + out * down * Math.sin(a)];
    return [0, 1, 2].map((k) => F.at[k] + F.x[k] * v[0] * F.fat + F.y[k] * v[1] * F.tall + F.z[k] * v[2] * F.fat) as Vec3;
  };
}

/** Capes and scarf ends of a rider, or of somebody who walks; null for everybody else: they hang and swing as they always do. */
export function trailOf(p: Pose, F: Frame = torsoFrame(p)): ((t: Trail) => (q: Vec3) => Vec3) | null {
  const S = saddleOf(p);
  if (p.stride !== undefined && !S) return walked(p, F);
  if (!S || S.sits <= 0) return null;
  const free = trailing(p, F, S);
  const w = S.sits;
  return (t) => {
    const put = free(t);
    return (q) => {
      const at = put(q);
      return w >= 1 ? at : ([0, 1, 2].map((k) => lerp(F.at[k] + F.x[k] * q[0] * F.fat + F.y[k] * q[1] * F.tall + F.z[k] * q[2] * F.fat, at[k], w)) as Vec3);
    };
  };
}

/** The end of a limb: hands point along the forearm (-y), feet along the toes (+z). */
export function limbFrame(p: Pose, on: 'hand' | 'foot', s: 'L' | 'R', hand?: Vec3): { at: Vec3; x: Vec3; y: Vec3; z: Vec3 } {
  const F = torsoFrame(p);
  const flat = (v: Vec3, n: Vec3): Vec3 => { const d = dot(v, n); return norm([v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d]); };
  const X = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  if (on === 'hand') {
    const arm = s === 'L' ? p.armL : p.armR;
    const at = hand ?? arm.end;
    const y = norm(sub(arm.mid, at));
    const z = Math.abs(dot(F.z, y)) > 0.97 ? flat(F.x, y) : flat(F.z, y);
    return { at, x: X(y, z), y, z };
  }
  const foot = s === 'L' ? p.footL : p.footR;
  const leg = s === 'L' ? p.legL : p.legR;
  const z = norm(sub(foot.toe, foot.ankle));
  const up = norm(sub(leg.mid, foot.ankle));
  // A foot stretched out along its shin still knows its upper side: the front of the body.
  const line = clamp((Math.abs(dot(up, z)) - 0.9) / 0.09, 0, 1);
  const y = flat([0, 1, 2].map((i) => up[i] + (F.z[i] + F.y[i] * 0.5) * line) as Vec3, z);
  return { at: foot.ankle, x: X(y, z), y, z };
}

// ------------------------------------------------------------------ custom parts

export type WornPart = { name: string; def: PartDef; on: Place; info: PartInfo; /** Covered by a jacket, except this far round the front. */ open?: number };
export type Place = 'head' | 'body' | 'hand' | 'foot';
/** Every custom part a character wears, with its options. */
export function wornParts(look: Look, b: Build): WornPart[] {
  let known = worn.get(look);
  if (!known) worn.set(look, (known = new WeakMap()));
  let list = known.get(b);
  if (!list) known.set(b, (list = findParts(look, b)));
  return list;
}
const worn = new WeakMap<Look, WeakMap<Build, WornPart[]>>();
function findParts(look: Look, b: Build): WornPart[] {
  const out: WornPart[] = [];
  const add = (def: PartDef | undefined, name: string, on: Place, o: Record<string, unknown>) => {
    if (!def) return;
    const color = (o.color as string | undefined) ?? '#c9ccd6';
    const B = beanOf(b);
    out.push({ name, def, on, info: { color, accent: (o.accent as string | undefined) ?? tone(color, -0.35), look, options: o, on: on === 'head' ? skull : on === 'body' ? B.spot : (az, h, off = 0) => [Math.sin(az) * off, h, Math.cos(az) * off] } });
  };
  add(custom('hair', look.hair.style), look.hair.style, 'head', look.hair);
  add(custom('hat', look.hat.style), look.hat.style, 'head', look.hat);
  for (const p of look.parts ?? []) add(custom('part', p.style), p.style, p.on ?? 'head', p);
  for (const w of wearing(look)) if (w.part) {
    add(w.part, w.name, w.on, w.options);
    if (w.def.slot === 'torso') out[out.length - 1].open = openOver(look, w.name);
  }
  const outfit = custom('outfit', look.outfit.style);
  if (outfit?.sculpt) add({ sculpt: outfit.sculpt }, look.outfit.style, 'body', look.outfit);
  // Straps go over everything, because they are put on last.
  for (const s of strapsOf(look, () => belted(out, b))) add(s.def, s.name, 'body', s.options);
  return out;
}

/** Has something that goes all the way round the waist, as a belt does? */
function belted(list: WornPart[], b: Build): boolean {
  return list.some((w) => {
    if (w.on !== 'body') return false;
    const s = partSculpt(w, b, true);
    if (!s) return false;
    const { pos, pieces } = s.mesh();
    return pieces.some((p, i) => {
      if (!s.round[i] || p.hang) return false;
      let [low, high] = [Infinity, -Infinity];
      for (let k = p.v0; k < p.v1; k++) { low = Math.min(low, pos[k * 3 + 1]); high = Math.max(high, pos[k * 3 + 1]); }
      return high - low < 0.12 && low > -0.02 && high < b.torso * 0.36;
    });
  });
}

const meshes = new WeakMap<object, Map<string, Sculpt>>();
const fine = new WeakMap<WornPart, Sculpt>();
const rough = new WeakMap<WornPart, Sculpt>();
/** The sculpted shape of a part, built once for each design. Head parts are in head radii, body parts in metres. */
export function partSculpt(p: WornPart, b: Build, coarse = false): Sculpt | null {
  if (!p.def.sculpt) return null;
  const mine = coarse ? rough : fine;
  const hit = mine.get(p);
  if (hit) return hit;
  const key = JSON.stringify([coarse, p.open, p.info.look.art?.ink, p.info.look.art?.inkColor, p.info.options, p.info.color, p.info.accent, p.on, b.head, b.headWide, b.headTall, b.headSquare, b.waist, b.chest, b.depth, b.torso, b.bodySquare]);
  let m = meshes.get(p.def.sculpt);
  if (!m) meshes.set(p.def.sculpt, (m = new Map()));
  let s = m.get(key);
  if (!s) {
    s = new Sculpt(p.on === 'head' ? b.head : 1, p.on === 'head' ? headWarp(b) : undefined, p.info.look.art);
    // The 2D sketch needs far fewer triangles than the solid figure.
    if (coarse) [s.detail, s.sketch] = [0.55, true];
    if (p.open !== undefined) {
      // Pockets and badges of the shirt do not show through the jacket. Its collar does.
      const high = beanOf(b).spot(0, 0.82)[1];
      s.keep = ([x, y, z]) => y > high || Math.hypot(x, z) < 0.03 || Math.abs(Math.atan2(x, z)) < p.open! + 0.12;
    }
    p.def.sculpt(s, p.info);
    m.set(key, s);
  }
  mine.set(p, s);
  return s;
}

/** Turn a point by x, then y, then z. */
export function turn3(p: Vec3, r: Vec3): Vec3 {
  let [x, y, z] = p;
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1]), Math.cos(r[2]), Math.sin(r[2])];
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  return [x, y, z];
}

/**
 * Draw a sculpted part as ink art: soft flat colour with an outline round every piece.
 * This is how one 3D definition also appears on the 2D figure.
 */
export function sketch(ctx: CanvasRenderingContext2D, s: Sculpt, o: { project: (p: Vec3) => { x: number; y: number; z: number }; /** For cloth that hangs: `z` measured from the middle of the skirt. */ trail?: (t: Trail) => (p: Vec3) => { x: number; y: number; z: number }; hang?: (p: Vec3) => { x: number; y: number; z: number; /** Depth of the point itself and of the middle of its ring, both from the hips. */ deep?: number; core?: number }; line: number; ink: string; lit: number; half: 'behind' | 'front'; eps?: number; /** Pieces deeper than this, in pixels, that go round the wearer are split into a far and a near side. */ around?: number; /** Leave out faces on the far side: the inside of a belt or skirt behind the body. */ near?: boolean; /** The pieces keep the order in which they were made. */ asMade?: boolean; flat?: boolean; /** For shadows: the outline shape only. */ solid?: boolean; /** Only the loose cloth on the left (1) or right (-1) of a rider, for the card on that side of the animal. */ side?: 1 | -1 | 0; /** Only what is nearer than this, in pixels. */ beyond?: number }): void {
  const { pos, idx, pieces, edges } = s.mesh();
  const n = pos.length / 3;
  const q = new Float32Array(n * 3);
  let deep: Float32Array | undefined;
  let [low0, high0] = [Infinity, -Infinity];
  for (const piece of pieces) {
    const put = (piece.hang && o.hang) || (piece.trail && o.trail?.(piece.trail)) || o.project;
    for (let i = piece.v0; i < piece.v1; i++) {
      const p = put([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
      q[i * 3] = p.x;
      q[i * 3 + 1] = p.y;
      q[i * 3 + 2] = p.z;
      const { deep: own, core } = p as ReturnType<NonNullable<typeof o.hang>>;
      if (piece.hang && own !== undefined && core !== undefined) {
        (deep ??= new Float32Array(n))[i] = own;
        [low0, high0] = [Math.min(low0, core), Math.max(high0, core)];
      }
    }
  }
  // Somebody sits or kneels: the skirt runs toward us or away. Its far side lies behind the legs, and what is nearer covers the rest.
  const bent = !!deep && !!o.around && o.side === undefined && high0 - low0 > o.around;
  const front = new Uint8Array(idx.length);
  const only = o.side !== undefined;
  const own = only ? pieces.filter((p) => p.hang || p.trail) : pieces;
  const order = own.map((p) => {
    const at = pieces.indexOf(p);
    let z = 0;
    let [low, high] = [Infinity, -Infinity];
    for (let i = p.from; i < p.to; i++) { const v = q[idx[i] * 3 + 2]; z += v; low = Math.min(low, v); high = Math.max(high, v); }
    const hangs = !!(p.hang && o.hang);
    // Something that goes all the way round, such as a poncho, a belt or a brim: its far side lies behind the wearer, its near side in front.
const round = !hangs && !!o.around && s.round[at] && high - low > o.around;
    // A skirt always goes in front of the legs inside it.
    return { p, at, round, span: high - low, z: hangs ? 0 : z / Math.max(1, p.to - p.from) };
  }).filter((e) => e.round || only || (o.half === 'behind' ? e.z < -(o.eps ?? 0) : e.z >= -(o.eps ?? 0))).sort((a, b) => (o.asMade ? a.at - b.at : a.z - b.z));
  // Two rounds of nearly the same depth keep the order in which they were put on, or a ribbon would come and go on its hat.
  for (let n = 0; n < order.length; n++) for (let i = 1; i < order.length; i++) {
    const [a, b] = [order[i - 1], order[i]];
    if (o.around && s.round[a.at] && s.round[b.at] && a.at > b.at && b.z - a.z < Math.min(0.3 * Math.min(a.span, b.span), 0.16 * Math.max(a.span, b.span))) [order[i - 1], order[i]] = [b, a];
  }
  ctx.lineJoin = 'round';
  let folded = false;
  if (bent && o.half === 'behind') bentSkirt(ctx, s, q, deep!, o), folded = true;
  for (const { p, at, round } of order) {
    if (bent && p.hang) {
      if (!folded) bentSkirt(ctx, s, q, deep!, o);
      folded = true;
      continue;
    }
    const tri: { i: number; z: number; tone: number }[] = [];
    ctx.beginPath();
    for (let i = p.from; i < p.to; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      const ux = q[b] - q[a];
      const uy = q[b + 1] - q[a + 1];
      const uz = q[b + 2] - q[a + 2];
      const vx = q[c] - q[a];
      const vy = q[c + 1] - q[a + 1];
      const vz = q[c + 2] - q[a + 2];
      // Canvas y runs down, so the sign is flipped for faces that look at us.
      const nz = -(ux * vy - uy * vx);
      if (nz <= 0) continue;
      if (only && ((pos[a] + pos[b] + pos[c]) * o.side! < -1e-4 || (o.beyond !== undefined && q[a + 2] + q[b + 2] + q[c + 2] < 3 * o.beyond))) { front[i] = 2; continue; }
      // What the other half draws is no edge.
      if (round) front[i] = 2;
      if (round && o.half === 'behind' && q[a + 2] + q[b + 2] + q[c + 2] >= -3 * (o.eps ?? 0)) continue;
      if (o.near && q[a + 2] + q[b + 2] + q[c + 2] < -3 * (o.eps ?? 0)) continue;
      const nx = -(uy * vz - uz * vy);
      const ny = -(uz * vx - ux * vz);
      const l = Math.hypot(nx, ny, nz) || 1;
      const light = (nx * o.lit * 0.6 - ny * 0.55 + nz * 0.5) / l;
      front[i] = 1;
      tri.push({ i, z: q[a + 2] + q[b + 2] + q[c + 2], tone: o.flat ? 6 : Math.round(clamp((light + 0.15) / 0.95, 0, 1) * 10) });
      ctx.moveTo(q[a], q[a + 1]);
      ctx.lineTo(q[b], q[b + 1]);
      ctx.lineTo(q[c], q[c + 1]);
      ctx.closePath();
    }
    // One flat coat first. The tones go on top, so no gaps show between them.
    ctx.fillStyle = o.solid ? o.ink : p.color;
    ctx.fill();
    if (p.ink > 0 && o.line > 0.01) {
      // Only the edges where the shape turns away from us.
      const E = edges[at];
      // Where a card holds only the nearer part of a skirt, its folds would end in stray lines: the hem alone is drawn.
      let [low, high] = [-Infinity, Infinity];
      if (o.beyond !== undefined && p.hang) {
        [low, high] = [Infinity, -Infinity];
        for (let i = p.v0; i < p.v1; i++) { low = Math.min(low, pos[i * 3 + 1]); high = Math.max(high, pos[i * 3 + 1]); }
        low += 0.004;
        high -= 0.004;
      }
      ctx.beginPath();
      for (let e = 0; e < E.length; e += 4) {
        const [a, b] = [E[e] * 3, E[e + 1] * 3];
        if (o.beyond !== undefined && p.hang && !(Math.max(pos[a + 1], pos[b + 1]) < low || Math.min(pos[a + 1], pos[b + 1]) > high)) continue;
        const [f1, f2] = [front[E[e + 2]], E[e + 3] < 0 ? 0 : front[E[e + 3]]];
        if (f1 === f2 || (f1 && f2)) continue;
        if (f1 + f2 === 2) continue;
        ctx.moveTo(q[a], q[a + 1]);
        ctx.lineTo(q[b], q[b + 1]);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = o.ink;
      ctx.lineWidth = o.line * 1.5 * p.ink;
      ctx.stroke();
    }
    if (o.solid) continue;
    tri.sort((a, b) => a.z - b.z);
    // Eleven close steps, so shading turns smoothly instead of in blocks.
    const tones = Array.from({ length: 11 }, (_, i) => (i <= 6 ? tone(p.color, -0.27 * (1 - i / 6) ** 1.2) : tone(p.color, (0.12 + 0.4 * p.shine) * ((i - 6) / 4))));
    // Far to near in a few layers, with every triangle of one tone in one path. Drawing them one by one is many times slower.
    const layers = tri.length > 60 ? 4 : 2;
    for (let l = 0; l < layers; l++) {
      const from = Math.floor((tri.length * l) / layers);
      const to = Math.floor((tri.length * (l + 1)) / layers);
      for (let k = 0; k < 11; k++) {
        let any = false;
        for (let j = from; j < to; j++) {
          const t = tri[j];
          if (t.tone !== k) continue;
          if (!any) ctx.beginPath();
          any = true;
          const [a, b, c] = [idx[t.i] * 3, idx[t.i + 1] * 3, idx[t.i + 2] * 3];
          ctx.moveTo(q[a], q[a + 1]);
          ctx.lineTo(q[b], q[b + 1]);
          ctx.lineTo(q[c], q[c + 1]);
          ctx.closePath();
        }
        if (!any) continue;
        ctx.fillStyle = tones[k];
        ctx.fill();
      }
    }
  }
}

/** Shades of a colour from dark to light, as `sketch` lays them on. */
const elevenOf = (color: string, shine: number) => Array.from({ length: 11 }, (_, i) => (i <= 6 ? tone(color, -0.27 * (1 - i / 6) ** 1.2) : tone(color, (0.12 + 0.4 * shine) * ((i - 6) / 4))));
/** All pieces of a skirt that runs toward us or away, together from far to near, each layer with its outline. */
function bentSkirt(ctx: CanvasRenderingContext2D, s: Sculpt, q: Float32Array, deep: Float32Array, o: Parameters<typeof sketch>[2]): void {
  const { pos, idx, pieces, edges } = s.mesh();
  const all: { i: number; z: number; tone: number; piece: number }[] = [];
  const front = new Uint8Array(idx.length);
  pieces.forEach((p, n) => {
    if (!p.hang) return;
    for (let i = p.from; i < p.to; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      const [ux, uy, uz] = [q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2]];
      const [vx, vy, vz] = [q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]];
      const nz = -(ux * vy - uy * vx);
      if (nz <= 0) continue;
      const far = q[a + 2] + q[b + 2] + q[c + 2] < -3 * (o.eps ?? 0);
      // What the other half draws is no edge.
      front[i] = 2;
      if (far !== (o.half === 'behind')) continue;
      front[i] = 1;
      const [nx, ny] = [-(uy * vz - uz * vy), -(uz * vx - ux * vz)];
      const light = (nx * o.lit * 0.6 - ny * 0.55 + nz * 0.5) / (Math.hypot(nx, ny, nz) || 1);
      all.push({ i, z: deep[a / 3] + deep[b / 3] + deep[c / 3], tone: o.flat ? 6 : Math.round(clamp((light + 0.15) / 0.95, 0, 1) * 10), piece: n });
    }
  });
  if (!all.length) return;
  all.sort((a, b) => a.z - b.z);
  const trace = (i: number) => {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    ctx.moveTo(q[a], q[a + 1]);
    ctx.lineTo(q[b], q[b + 1]);
    ctx.lineTo(q[c], q[c + 1]);
    ctx.closePath();
  };
  const coat = (from: number, to: number) => pieces.forEach((p, n) => {
    if (!p.hang) return;
    ctx.beginPath();
    for (let j = from; j < to; j++) if (all[j].piece === n) trace(all[j].i);
    ctx.fillStyle = o.solid ? o.ink : p.color;
    ctx.fill();
  });
  const layers = o.solid ? 1 : 12;
  const cut = (l: number) => Math.floor((all.length * l) / layers);
  const layer = new Int8Array(idx.length).fill(-1);
  for (let l = 0; l < layers; l++) for (let j = cut(l); j < cut(l + 1); j++) layer[all[j].i] = l;
  // The nearest layer round each point, also of the neighbour a hem is sewn to.
  const place = new Map<string, number>();
  const at = (v: number) => `${Math.round(pos[v * 3] * 500)},${Math.round(pos[v * 3 + 1] * 500)},${Math.round(pos[v * 3 + 2] * 500)}`;
  const near = new Int8Array(pos.length / 3).fill(-1);
  for (const t of all) for (let k = 0; k < 3; k++) near[idx[t.i + k]] = Math.max(near[idx[t.i + k]], layer[t.i]);
  for (const p of pieces) if (p.hang) for (let v = p.v0; v < p.v1; v++) { const k = at(v); place.set(k, Math.max(place.get(k) ?? -1, near[v])); }
  for (const p of pieces) if (p.hang) for (let v = p.v0; v < p.v1; v++) near[v] = place.get(at(v))!;
  const lines: { a: number; b: number; l: number; ink: number }[] = [];
  if (o.line > 0.01) pieces.forEach((p, n) => {
    if (!p.hang || p.ink <= 0) return;
    const E = edges[n];
    let [low, high] = [Infinity, -Infinity];
    for (let i = p.v0; i < p.v1; i++) { low = Math.min(low, pos[i * 3 + 1]); high = Math.max(high, pos[i * 3 + 1]); }
    for (let e = 0; e < E.length; e += 4) {
      const [f1, f2] = [front[E[e + 2]], E[e + 3] < 0 ? 0 : front[E[e + 3]]];
      if (f1 + f2 !== 1) continue;
      // The hem keeps its line over what lies behind it. All other lines only go round the whole.
      const [y1, y2] = [pos[E[e] * 3 + 1], pos[E[e + 1] * 3 + 1]];
      const hem = Math.max(y1, y2) < low + 0.004 || Math.min(y1, y2) > high - 0.004;
      lines.push({ a: E[e] * 3, b: E[e + 1] * 3, l: hem ? Math.max(near[E[e]], near[E[e + 1]]) : -1, ink: p.ink });
    }
  });
  const rule = (l: number, width: number) => {
    ctx.beginPath();
    let ink = 0;
    for (const e of lines) if (e.l === l) { ctx.moveTo(q[e.a], q[e.a + 1]); ctx.lineTo(q[e.b], q[e.b + 1]); ink = Math.max(ink, e.ink); }
    if (ink) { ctx.lineCap = 'round'; ctx.strokeStyle = o.ink; ctx.lineWidth = o.line * width * ink; ctx.stroke(); }
  };
  coat(0, all.length);
  rule(-1, 1.5);
  for (let l = 0; l < layers; l++) {
    if (o.solid) { rule(l, 1.5); continue; }
    coat(cut(l), cut(l + 1));
    pieces.forEach((p, n) => {
      if (!p.hang) return;
      const tones = elevenOf(p.color, p.shine);
      for (let k = 0; k < 11; k++) {
        let any = false;
        for (let j = cut(l); j < cut(l + 1); j++) {
          if (all[j].piece !== n || all[j].tone !== k) continue;
          if (!any) ctx.beginPath();
          any = true;
          trace(all[j].i);
        }
        if (!any) continue;
        ctx.fillStyle = tones[k];
        ctx.fill();
      }
    });
    // Over the cloth, and half as wide: of other lines the inner half is hidden.
    rule(l, 0.9);
  }
}
