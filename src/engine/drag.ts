/**
 * Somebody holds a rope and is dragged by whatever pulls it: `farmer.draggedBy(ox, 40, 190)`. The hands lie on the end of the rope,
 * which stays as long as it is, so they follow the one who pulls like a trailer. The body hangs on the hands: first it runs with
 * steps that are too big, then the heels are dug in, then it slides on the belly or the seat. Lets go or is saved, and gets up.
 * What it does to the ground comes back as data: `steps`, `slides` and `hits`.
 */
import type { Actor, Side, Somebody } from './actor.ts';
import { stationAt, type AnimalPose, type Station } from './animals/pose.ts';
import { getUp, lies } from './fight/falls.ts';
import { Fighter, type FootAt, type Half } from './fight/rig.ts';
import { guard } from './fight/stances.ts';
import { plant } from './fight/steps.ts';
import { add, clamp, dist, dot, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, seeded, sub, wrapPi, type Vec3 } from './math.ts';

export const DRAG_WAYS = ['run', 'slide', 'belly', 'skis'] as const;
export type DragWay = (typeof DRAG_WAYS)[number];
export interface DragOptions {
  /** What they hold. */
  hold?: 'rope';
  /**
   * How it ends up. `belly` (usual) is the whole gag: big steps, heels dug in, then flat on the belly. `slide` ends on the seat,
   * `skis` stays on the heels, `run` keeps running.
   */
  way?: DragWay;
  /** Length of the rope in metres. Without it: as long as the way to the animal is now, and long enough to stay behind its legs. */
  rope?: number;
  /** `letGo`: the hands open at `until`. `saved`: they hold on until it stops. Without it: `letGo` when the other one still moves. */
  end?: 'letGo' | 'saved';
  /** Pulls at the rope from this frame on, with all their weight, before it is torn away. `from` is then when the pulling begins. */
  tug?: boolean;
  /** Get up at the end. Off: stays lying. */
  up?: boolean;
  /** Give faces: effort, shock, dizzy. Off: you choose them. */
  faces?: boolean;
}
/** One foot on the ground, in the shape of the steps of an animal. */
export interface DragStep { leg: Side; frame: number; until: number; at: Vec3; dir: Vec3; load: number; size: [halfLength: number, halfWidth: number]; kind: 'shoe' }
/** Something that slides over the ground on one frame: for grooves and dust. `width` in metres, `power` 0 to 1 grows with the speed. */
export interface DragSlide { frame: number; at: Vec3; dir: Vec3; width: number; power: number; kind: 'heel' | 'seat' | 'belly'; side?: Side }
export interface DragHit { frame: number; at: Vec3; dir: Vec3; power: number; kind: 'fall' }
export interface Drag {
  /** Frames: the rope goes tight, the heels are dug in, the body is down, the hands open, it lies still, it stands again. */
  tight: number; skis: number; down: number; letGo: number; still: number; end: number;
  /** Points of the rope: `<Rope points={drag.rope(f)} />`. Always the same number. */
  rope: (f: number) => Vec3[];
  /** Length of the rope between the knot and the first hand. */
  long: number;
  /** Every step, every slide mark (one for each frame and each heel), and every bump and fall. */
  steps: DragStep[]; slides: DragSlide[]; hits: DragHit[];
}
/** What can pull: somebody, or a point that moves. An animal says where a rope is tied to it. */
export type Puller = Somebody | ((f: number) => Vec3) | Vec3;
interface Tied { tieAt(t: number, side: Side): Vec3; pose(t: number): AnimalPose }
const isTied = (p: Puller): p is Somebody & Tied => typeof (p as Partial<Tied>).tieAt === 'function';
const isActor = (p: Puller): p is Actor => typeof (p as Partial<Actor>).handPoint === 'function';

const HALVES: Half[] = ['front', 'back'];
const ROPE_POINTS = 18;
const DT = 0.5;

/** A tight rope from `a` to `b` round the outside of an animal: the shortest way that does not go through it. */
function roundBody(a: Vec3, b: Vec3, p: AnimalPose, side: Side): Vec3[] {
  const k = side === 'L' ? 1 : -1;
  const out = Array.from({ length: ROPE_POINTS }, (_, i) => lerp3(a, b, i / (ROPE_POINTS - 1)));
  const push = (q: Vec3, list: Station[]): Vec3 => {
    for (let i = 0; i < list.length - 1; i++) {
      const [d0, d1] = [dot(sub(q, list[i].at), list[i].z), dot(sub(q, list[i + 1].at), list[i + 1].z)];
      if (d0 < 0 !== d1 >= 0 || d0 === d1) continue;
      const s = stationAt(list, i + clamp(d0 / (d0 - d1), 0, 1));
      const d = sub(q, s.at);
      const [x, y] = [dot(d, s.x), dot(d, s.y)];
      const [w, h] = [s.half + 0.02, (y > 0 ? s.up : s.down) + 0.02];
      const rho = Math.hypot(x / w, y / h);
      if (rho >= 1) continue;
      // Out by the side, never over the back or under the belly.
      const goal = k * w * Math.sqrt(Math.max(0.1, 1 - (y / h) ** 2));
      q = add(q, mul(s.x, goal - x));
    }
    return q;
  };
  for (let n = 0; n < 40; n++) for (let i = 1; i < ROPE_POINTS - 1; i++) out[i] = push(lerp3(out[i], lerp3(out[i - 1], out[i + 1], 0.5), 0.9), p.trunk);
  return out;
}

/** Called by `actor.draggedBy()`. */
export function draggedBy(who: Actor, puller: Puller, from: number, until: number, o: DragOptions = {}): Drag {
  const way = o.way ?? 'belly';
  if (!DRAG_WAYS.includes(way)) throw new Error(`draggedBy: there is no way "${String(way)}". Use one of: ${DRAG_WAYS.join(', ')}. Example: who.draggedBy(ox, 40, 190, { way: 'belly' }).`);
  if (o.hold !== undefined && o.hold !== 'rope') throw new Error(`draggedBy: hold "${String(o.hold)}" is not possible. Write { hold: 'rope' }, or leave it out.`);
  if (!Number.isFinite(until) || until < from + 20) throw new Error(`draggedBy: from frame ${from} until ${until} is too short or has no end. Write who.draggedBy(ox, from, until) with at least 20 frames between them, usually 120.`);
  const b = who.build;
  const start = who.rootAt(from);
  const ground = (p: Vec3) => who.groundAt(p[0], p[2]);

  // ---------------------------------------------------------------- the one who pulls
  const middle = (f: number): Vec3 => (typeof puller === 'function' ? puller(f) : Array.isArray(puller) ? puller : puller.rootAt(f));
  const away = sub(middle(from), start);
  // Seen from behind the animal, the rope lies on the side of the viewer.
  const side: Side = rightOf(Math.atan2(away[0], away[2]))[2] >= 0 ? 'R' : 'L';
  if (isActor(puller)) {
    // Whoever pulls has the rope in the hand behind the back.
    const k = side === 'R' ? 1 : -1;
    puller.hand(side, from - 8, { right: 0.24 * k, up: puller.build.shoulder * 0.6, forward: -0.3 }, { frames: 8 });
  }
  const cache = new Map<number, Vec3>();
  const tie = (f: number): Vec3 => {
    let p = cache.get(f);
    if (!p) cache.set(f, (p = isTied(puller) ? puller.tieAt(f, side) : isActor(puller) ? puller.handPoint(f, side) : middle(f)));
    return p;
  };

  // ---------------------------------------------------------------- the plan of the body, not yet its place
  const a = new Fighter(who, from, { stance: 'calm', lead: 'L', seed: 3 });
  // Whoever holds the rope from the first picture on is already in place there.
  const begin = from <= 0 ? from - 12 : from;
  a.set(begin - 1, begin - 0.9, { alive: 0, look: 0 });
  const mid = b.hip + b.torso * 0.32;
  /** Height of the hands over the ground, as moves in time. */
  const high: [number, number, number][] = [[from - 2, from - 1, mid]];
  const highAt = (f: number) => high.reduce((v, [t0, t1, to]) => lerp(v, to, ramp(f, t0, t1)), mid);
  /** How far the arms are pulled out: a little bent while they only hold. */
  const stretch: [number, number, number][] = [];
  const stretchAt = (f: number) => stretch.reduce((v, [t0, t1, to]) => lerp(v, to, ramp(f, t0, t1, 'out')), o.tug ? 0.9 : 0.62);
  /** Middle of the hips behind the hands, over the ground: the arms are exactly as long as they are. */
  const behind = (f: number): number => {
    const [lean, h] = [a.value('lean', f) + a.value('flip', f), a.value('h', f)];
    const sh = b.shoulder * a.value('squash', f);
    const reach = b.arm * 2 * stretchAt(f);
    const up = h + Math.cos(lean) * sh - highAt(f);
    return Math.sqrt(Math.max(0.0025, reach * reach - up * up - (b.chest * 0.9) ** 2)) + Math.sin(lean) * sh;
  };

  // ---------------------------------------------------------------- the end of the rope
  const yaw0 = Math.atan2(away[0], away[2]);
  const reach0 = behind(from);
  const hand0: Vec3 = [start[0] + Math.sin(yaw0) * reach0, 0, start[2] + Math.cos(yaw0) * reach0];
  const over = (p: Vec3, y: number): Vec3 => [p[0], ground(p) + y, p[2]];
  const now = dist(tie(from), over(hand0, highAt(from)));
  const room = isTied(puller) ? dist([tie(from)[0], 0, tie(from)[2]], (() => { const p = puller.pose(from); const z = forwardOf(p.yaw); return add([p.root[0], 0, p.root[2]], mul(z, -p.build.length * p.size * 0.62)); })()) + 0.55 : 0.6;
  const long = o.rope ?? (o.tug ? now : Math.max(room, now * 1.03));
  if (now > long * 1.02) who.problems.push(`draggedBy at frame ${Math.round(from)}: the rope is ${long.toFixed(1)} m long, but the way to its knot is ${now.toFixed(1)} m. Leave out "rope", or go nearer first.`);

  const stops = Math.ceil(until) + 260;
  interface Spot { at: Vec3; v: Vec3; yaw: number }
  /** The way of the hands. After `open` nothing holds them any more, and friction ends it. */
  const run = (last: number, open: number, brake: (f: number) => number): { way: Spot[]; tight: number } => {
    const list: Spot[] = [{ at: [hand0[0], 0, hand0[2]], v: [0, 0, 0], yaw: yaw0 }];
    let tight = Infinity;
    for (let i = 1; from + i * DT <= last; i++) {
      const f = from + i * DT;
      const p = list[i - 1];
      const speed = Math.hypot(p.v[0], p.v[2]);
      const v = mul(p.v, speed < 1e-6 ? 0 : Math.max(0, speed - brake(f) * DT) / speed);
      let at = add(p.at, mul(v, DT));
      let [vel, yaw] = [v, p.yaw];
      if (f <= open) {
        const t = tie(f);
        const y = t[1] - ground(at) - highAt(f);
        const most = Math.sqrt(Math.max(0.05, long * long - y * y));
        const d: Vec3 = [t[0] - at[0], 0, t[2] - at[2]];
        const l = Math.hypot(d[0], d[2]);
        if (l > most) {
          if (l - most > 0.004 && !Number.isFinite(tight)) tight = f;
          at = [t[0] - (d[0] / l) * most, 0, t[2] - (d[2] / l) * most];
          vel = mul(sub(at, p.at), 1 / DT);
        }
        // The body turns after the rope, never in one frame.
        if (l > 0.3) yaw += clamp(wrapPi(Math.atan2(d[0], d[2]) - yaw), -0.16 * DT, 0.16 * DT) * ramp(l, 0.3, 0.8);
      }
      list.push({ at, v: vel, yaw });
    }
    return { way: list, tight };
  };
  const first = run(until, until, () => 0.008);
  if (!Number.isFinite(first.tight)) throw new Error(`draggedBy: the rope never goes tight between frame ${from} and ${until}. Give the one who pulls its way first, for example ox.gallopTo([12, 0], ${Math.round(from) + 10}), then who.draggedBy(ox, ...).`);
  const tight = Math.floor(first.tight);
  const T = until - tight;
  // Shares of the time: three to five steps, then the heels, then down.
  const skis = way === 'run' ? Infinity : Math.round(tight + clamp(T * 0.26, 10, 34));
  const down = way === 'run' || way === 'skis' ? Infinity : Math.round(skis + clamp(T * 0.3, 12, 46));
  const F = 13;
  const rnd = seeded(Math.round(from * 7 + T * 13) + 5);
  if (o.tug) a.set(begin, begin + 8, { lean: -0.42, h: b.hip * 0.8 });
  // ---------------------------------------------------------------- heights and angles, phase by phase
  high.push([tight, tight + 5, b.hip + b.torso * 0.34]);
  stretch.push([tight - 1, tight + 6, 0.985]);
  // The face a little to the viewer all the way, or nobody could read it.
  const seen = side === 'R' ? -1 : 1;
  a.set(tight, tight + 9, { headYaw: 0.35 * seen });
  a.set(tight, tight + 7, { lean: 0.52, h: b.hip * 0.9 }, 'inOut');
  const lowSeat = lies(a);
  if (Number.isFinite(skis)) {
    high.push([skis - 3, skis + 9, b.hip * 0.98]);
    a.set(skis - 3, skis + 10, { lean: -0.52, h: b.hip * 0.62 }, 'inOut');
    // Wobbles on the heels, to one side and the other.
    for (let f = skis + 9, k = 1; f < Math.min(down, until) - 6; f += 11, k = -k) a.pulse('sway', f, 0.16 * k, 5, 0, 6, 'inOut');
  }
  const lands = down + F;
  if (Number.isFinite(down)) {
    high.push([down, lands, way === 'belly' ? 0.13 : b.hip * 0.62]);
    if (way === 'belly') {
      a.set(down, lands, { flip: Math.PI / 2 }, 'fall').set(down, lands - 2, { lean: 0 }).key('h', down, lands, lowSeat, 'fall');
      a.set(lands - 5, lands + 2, { neckF: -1.05, headPitch: -0.95, headYaw: 0.6 * seen });
    } else a.set(down, lands, { h: lowSeat, lean: 0.12, flip: -0.62, neckF: 0.25 }, 'fall');
  }
  // Leaning moves the hips over the feet in `Fighter`; here the hands say where they are.
  a.key('shiftF', begin - 1, begin - 0.9, (f) => { const l = a.value('lean', f); return 0.17 * clamp(l, -0.5, 1.2) * (1 - 0.3 * Math.abs(l)); }, 'linear');

  // ---------------------------------------------------------------- the real way
  const flatOut = (f: number) => ramp(f, down, lands);
  const brake = (f: number) => (f < tight ? 1 : lerp(f > until && !Number.isFinite(down) ? 0.007 : 0.0035, 0.0058, flatOut(f)));
  const moving = dist(first.way[first.way.length - 1].at, first.way[Math.max(0, first.way.length - 5)].at) / (4 * DT);
  const end = o.end ?? (moving > 0.02 ? 'letGo' : 'saved');
  if (end !== 'letGo' && end !== 'saved') throw new Error(`draggedBy: there is no end "${String(end)}". Use 'letGo' or 'saved'.`);
  const letGo = end === 'letGo' ? until : Infinity;
  const { way: path } = run(stops, letGo, brake);
  const at = (f: number): Spot => {
    const x = clamp((f - from) / DT, 0, path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(x));
    const [p, q] = [path[i], path[i + 1]];
    return { at: lerp3(p.at, q.at, x - i), v: lerp3(p.v, q.v, x - i), yaw: lerp(p.yaw, q.yaw, x - i) };
  };
  const speed = (f: number) => { const v = at(f).v; return Math.hypot(v[0], v[2]); };
  let rests = Math.round(until);
  while (rests < stops - 2 && speed(rests) > 0.004) rests++;
  if (rests >= stops - 2 && end === 'saved') who.problems.push(`draggedBy: with end 'saved' the one who pulls has to stop near frame ${Math.round(until)}. Let it stop there, or write end: 'letGo'.`);
  const still = rests + (Number.isFinite(down) ? 14 : 4);

  a.key('yaw', begin, begin + 8, (f) => at(f).yaw);
  const root = (f: number): [number, number] => { const s = at(f); const k = behind(f); return [s.at[0] - Math.sin(s.yaw) * k, s.at[2] - Math.cos(s.yaw) * k]; };
  a.go(begin - 1, begin - 0.9, root, 'linear');
  const heading = (f: number) => forwardOf(at(f).yaw);

  // ---------------------------------------------------------------- hands
  const grip = (h: Half) => (f: number): Vec3 => {
    const s = at(f);
    const p = over(s.at, highAt(f));
    // One hand before the other on the same rope.
    const t = f <= letGo ? tie(f) : p;
    return h === 'front' || f > letGo ? p : add(p, mul(norm(sub(p, t)), 0.075));
  };
  for (const h of HALVES) a.hand(h, begin, begin + 8, grip(h), { elbow: [0.5, -0.8, -0.3] });

  // ---------------------------------------------------------------- feet
  const steps: DragStep[] = [];
  const slides: DragSlide[] = [];
  const hits: DragHit[] = [];
  const kg = 65 * (b.hip / 0.67) ** 2;
  const shoe: [number, number] = [b.foot * 0.62, 0.035];
  const stood: Record<Half, { land: number; at: Vec3; yaw: number }> = { front: { land: begin, at: start, yaw: yaw0 }, back: { land: begin, at: start, yaw: yaw0 } };
  const lat = (h: Half) => (a.side(h) === 'R' ? 1 : -1);
  const stepTo = (h: Half, lift: number, land: number, p: [number, number], yaw: number, height: number) => {
    a.step(h, lift, land, p, yaw, { height });
    const q = stood[h];
    if (q.land > begin) steps.push({ leg: a.side(h), frame: q.land, until: lift, at: q.at, dir: forwardOf(q.yaw), load: Math.round(kg * 1.6), size: shoe, kind: 'shoe' });
    stood[h] = { land, at: [p[0], who.groundAt(p[0], p[1]), p[1]], yaw };
  };
  // Braced: one foot before the other, wide enough to lean against the rope.
  {
    const f = forwardOf(yaw0);
    const r = rightOf(yaw0);
    const R = root(begin + 9);
    for (const [i, h] of HALVES.entries()) {
      const [x, z] = [o.tug ? (h === 'front' ? 0.42 : 0.16) : h === 'front' ? 0.14 : -0.08, 0.1 * lat(h)];
      stepTo(h, begin + 1 + i * 4, begin + 5 + i * 4, [R[0] + f[0] * x + r[0] * z, R[1] + f[2] * x + r[2] * z], yaw0 - 0.25 * lat(h), 0.05);
    }
  }
  if (o.tug) for (let f = from + 16; f < tight - 10; f += 21) a.pulse('lean', f, -0.13, 5, 2, 9, 'inOut').pulse('h', f, -0.05, 5, 2, 9, 'inOut');
  /** Steps under a body that is pulled along, from a frame until another. */
  const stumble = (t0: number, t1: number) => {
    let h: Half = 'back';
    let t = t0;
    for (let n = 0; t < t1 - 5 && n < 200; n++) {
      const R0 = root(t);
      const R1 = root(t + 4);
      const v = Math.max(speed(t + 3), Math.hypot(R1[0] - R0[0], R1[1] - R0[1]) / 4);
      if (v < 0.012) { t += 3; continue; }
      const stride = clamp(0.5 + v * 3.4, 0.42, 1.25) * (b.leg / 0.345);
      const Fs = clamp(stride / v, 4.2, 12);
      const land = t + Fs;
      const yaw = at(land).yaw;
      // Lands ahead of the hips, but never further than a leg reaches.
      const ahead = Math.min(v * Fs * 0.62, 0.4 * (b.leg / 0.345));
      const p = root(land).map((x, i) => x + forwardOf(yaw)[i * 2] * ahead);
      const r = rightOf(yaw);
      const wide = (0.07 + 0.05 * rnd()) * lat(h);
      stepTo(h, Math.max(stood[h].land + 0.5, land - Fs * 1.5), land, [p[0] + r[0] * wide, p[1] + r[2] * wide], yaw, 0.1 + 0.08 * Math.min(1, v / 0.15));
      a.pulse('sway', land - Fs, -0.1 * lat(h), Fs * 0.6, 0, Fs * 0.7, 'inOut').pulse('h', land - Fs * 0.5, 0.05 * Math.min(1, v / 0.15), Fs * 0.35, 0, Fs * 0.45);
      h = h === 'front' ? 'back' : 'front';
      t = land;
    }
  };
  stumble(tight + 1, Math.min(skis, until));
  // A leg in the air belongs to the skis: both heels go before the body, toes up.
  const heel = (h: Half) => (f: number): FootAt => {
    const R = root(f);
    const [u, r] = [heading(f), rightOf(at(f).yaw)];
    const ahead = 0.33 * (b.leg / 0.345) + (h === 'front' ? 0.06 : -0.03);
    const p = over([R[0] + u[0] * ahead + r[0] * 0.115 * lat(h), 0, R[1] + u[2] * ahead + r[2] * 0.115 * lat(h)], 0.024);
    const d = norm(add(mul(u, Math.cos(0.62)), [0, Math.sin(0.62), 0]));
    return { p: add(p, mul(d, b.foot)), d, g: 0 };
  };
  if (Number.isFinite(skis)) HALVES.forEach((h, i) => {
    const q = stood[h];
    if (q.land > begin) steps.push({ leg: a.side(h), frame: q.land, until: skis - 2 + i * 2, at: q.at, dir: forwardOf(q.yaw), load: Math.round(kg * 1.6), size: shoe, kind: 'shoe' });
    a.foot(h, skis - 2 + i * 2, skis + 7 + i * 2, heel(h), { arc: 0.07, knee: [0.35, 0.35, 1] });
  });
  if (Number.isFinite(down)) HALVES.forEach((h, i) => {
    if (way === 'belly') {
      // Pulled out behind, and kicking.
      const kick = (f: number) => Math.max(0, Math.sin(f * 0.42 + i * Math.PI)) * ramp(speed(f), 0.02, 0.12);
      a.foot(h, down + 1 + i, lands + 2 + i, (f) => a.legAt(h, 0.13, -0.6 * (b.leg / 0.345) + 0.1 * kick(f), 0.03 - 0.26 * kick(f), [0.3, -1, 0.25])(f), { arc: 0.03, knee: [0.35, 0, 1] });
    } else a.foot(h, down + i, lands + i, (f) => {
      const [R, u, r] = [root(f), heading(f), rightOf(at(f).yaw)];
      const ahead = (0.5 + 0.05 * i) * (b.leg / 0.345);
      const p = over([R[0] + u[0] * ahead + r[0] * 0.13 * lat(h), 0, R[1] + u[2] * ahead + r[2] * 0.13 * lat(h)], 0.024 + Math.max(0, a.bones(f).hips[1] - a.bones(f).root[1] - lowSeat) * 1.2);
      const d = norm(add(mul(u, 0.55), [0, 0.83, 0]));
      return { p: add(p, mul(d, b.foot)), d, g: 0 };
    }, { knee: [0.4, 0.6, 1] });
  });

  // ---------------------------------------------------------------- bumps, and what the ground sees
  const middleOf = (f: number): Vec3 => { const R = root(f); return over([R[0], 0, R[1]], 0); };
  const bump = (f: number, up: number, N: number, power: number) => {
    a.pulse('h', f, up, N * 0.5, 0, N * 0.5).pulse('squash', f + N - 0.5, -0.07 * power - 0.03, 1.5, 1, 5);
    if (way === 'belly' && f >= down) a.pulse('flip', f, -0.16, N * 0.45, 0, N * 0.6, 'inOut').pulse('neckF', f + N - 1, 0.22, 2, 0, 5);
    hits.push({ frame: f + N, at: middleOf(f + N), dir: norm(add(heading(f + N), [0, -1, 0])), power, kind: 'fall' });
  };
  if (Number.isFinite(down)) {
    hits.push({ frame: lands, at: middleOf(lands), dir: norm(add(heading(lands), [0, -1, 0])), power: clamp(0.4 + speed(lands) * 1.8, 0.4, 0.85), kind: 'fall' });
    a.pulse('squash', lands - 0.5, -0.12, 1.5, 1, 6);
    for (let f = lands + 2; ; ) {
      const v = speed(f);
      if (f > rests - 4 || v < 0.045) break;
      const N = Math.round(6 + 5 * Math.min(1, v / 0.2) * (0.6 + 0.4 * rnd()));
      bump(f, 0.0045 * N * N * 0.3 * Math.min(1, v / 0.14), N, clamp(v * 1.6, 0.12, 0.6));
      f += N + 4 + Math.round(rnd() * 12);
    }
  }
  const from2 = Number.isFinite(skis) ? skis + 9 : Infinity;
  for (let f = from2; f <= rests; f++) {
    const v = speed(f);
    if (v < 0.006) continue;
    const power = clamp(v / 0.22, 0.1, 1);
    const dir = norm([at(f).v[0], 0, at(f).v[2]]);
    if (f < down) for (const h of HALVES) { const q = heel(h)(f); const p = sub(q.p, mul(q.d, b.foot)); slides.push({ frame: f, at: over(p, 0), dir, width: 0.06, power, kind: 'heel', side: a.side(h) }); }
    else if (f >= lands) {
      const c = a.bones(f);
      if (c.hips[1] - c.root[1] > lowSeat + 0.02) continue;
      const p = way === 'belly' ? add(c.hips, mul(c.trunk.u, b.torso * 0.5)) : c.hips;
      slides.push({ frame: f, at: over(p, 0), dir, width: (way === 'belly' ? b.chest + b.waist : b.waist * 2) * 0.85, power, kind: way === 'belly' ? 'belly' : 'seat' });
    }
  }

  // ---------------------------------------------------------------- the end
  if (Number.isFinite(letGo)) {
    // The hands open and fly out; on the belly they fall flat beside the head.
    HALVES.forEach((h, i) => {
      const k = h === 'front' ? -1 : 1;
      if (way === 'belly') a.hand(h, until, until + 4 + i, { right: 0.3 * k, up: b.torso + 0.14, forward: -0.16 }, { ease: 'out' }).hand(h, until + 5, until + 11 + i, { right: 0.34 * k, up: b.torso + 0.06, forward: 0.1 }, { ease: 'in' });
      else a.hand(h, until, until + 5 + i, { right: 0.36 * k, up: 0.66, forward: 0.24 }, { ease: 'out' });
    });
  }
  const feels = o.faces ?? true;
  if (feels) {
    if (o.tug) a.face('effort', from + 4);
    a.face('shock', tight + 1);
    if (Number.isFinite(skis)) a.face('effort', skis + 5);
    if (Number.isFinite(down)) a.face('shock', down + 2).face('worried', lands + 10).face('dizzy', Math.max(rests - 6, lands + 12));
  }
  let stands = still;
  if (!Number.isFinite(down)) {
    // Still on the feet: runs or slides out, and closes up.
    if (way === 'run') stumble(Math.max(until, stood.front.land, stood.back.land), rests);
    a.go(rests - 1, rests + 10, root(rests));
    guard(a, rests - 2, rests + 12, end === 'saved' ? { only: 'body' } : {});
    stands = Math.max(rests + 13, plant(a, rests, 12, { at: root(rests), yaw: at(rests).yaw }) + 1);
  } else if (o.up !== false) {
    a.go(still - 1, still, root(still - 1)).key('yaw', still - 1, still, at(still).yaw);
    a.set(still - 6, still, { neckF: way === 'belly' ? -0.6 : 0.1 });
    stands = getUp(a, still, 'slow') + 1;
    if (feels) a.face('sad', stands - 6);
  }
  const last = o.up === false && Number.isFinite(down) ? 1e6 : stands;
  who.lookAt(typeof puller === 'object' && !Array.isArray(puller) ? puller : (f: number) => tie(Math.round(f)), from - 2);
  a.hold(last, { in: from <= 0 ? 0 : 7 });
  who.note('dragged', from, Number.isFinite(last) && last < 1e6 ? last : still);
  if (end === 'saved' && last < 1e6) who.hand('R', last - 1, { right: 0.2, up: 0.24, forward: 0.2 }, { frames: 10 });
  const front = a.side('front');
  for (const h of HALVES) if (!Number.isFinite(skis) && stood[h].land > begin) steps.push({ leg: a.side(h), frame: stood[h].land, until: rests, at: stood[h].at, dir: forwardOf(stood[h].yaw), load: Math.round(kg), size: shoe, kind: 'shoe' });
  // A step that the skis interrupt in the air never touches the ground.
  const landed = steps.filter((q) => q.until > q.frame + 0.5).sort((p, q) => p.frame - q.frame);

  // ---------------------------------------------------------------- the rope
  /** After the hands have opened, its end falls and is dragged along. */
  const loose: Vec3[] = [];
  const looseAt = (f: number): Vec3 => {
    if (!loose.length) loose.push(over(at(letGo).at, highAt(letGo)));
    const x = Math.max(0, f - letGo) / DT;
    while (loose.length <= x + 1) {
      const q = loose[loose.length - 1];
      const n = loose.length;
      const t = tie(letGo + n * DT);
      const p: Vec3 = [q[0], Math.max(ground(q) + 0.014, loose[0][1] - 0.0045 * (n * DT) ** 2), q[2]];
      const y = t[1] - p[1];
      const most = Math.sqrt(Math.max(0.01, long * long - y * y));
      const d = Math.hypot(t[0] - p[0], t[2] - p[2]);
      if (d > most) { p[0] = t[0] - ((t[0] - p[0]) / d) * most; p[2] = t[2] - ((t[2] - p[2]) / d) * most; }
      loose.push(p);
    }
    const i = Math.floor(x);
    return lerp3(loose[i], loose[i + 1], x - i);
  };
  const ropes = new Map<number, Vec3[]>();
  const rope = (f: number): Vec3[] => {
    const had = ropes.get(f);
    if (had) return had;
    const t = tie(f);
    const free = f > letGo;
    const pose = free ? null : who.pose(f);
    const held = end === 'saved' && f > last - 1;
    const hand = pose ? (held || front === 'R' ? pose.armR.end : pose.armL.end) : looseAt(f);
    const line = isTied(puller) ? roundBody(t, hand, puller.pose(f), side) : Array.from({ length: ROPE_POINTS }, (_, i) => lerp3(t, hand, i / (ROPE_POINTS - 1)));
    // A rope with room in it hangs.
    const d = dist(t, hand);
    const sag = Math.sqrt(Math.max(0, long * long - d * d)) * 0.42 * ramp(long - d, 0.01, 0.12);
    const out = line.map((p, i): Vec3 => { const u = i / (ROPE_POINTS - 1); return [p[0], Math.max(ground(p) + 0.014, p[1] - sag * 4 * u * (1 - u)), p[2]]; });
    // What is left over hangs from the hands, or lies at the end.
    const back = pose && !held ? (front === 'R' ? pose.armL.end : pose.armR.end) : hand;
    const u = norm(sub([hand[0], 0, hand[2]], [t[0], 0, t[2]]));
    for (let i = 1; i <= 5; i++) { const p = add(back, mul(u, 0.05 * i)); out.push([p[0], Math.max(ground(p) + 0.014, back[1] - 0.02 * i * i), p[2]]); }
    if (ropes.size > 400) ropes.clear();
    ropes.set(f, out);
    return out;
  };
  return { tight, skis, down: Number.isFinite(down) ? lands : Infinity, letGo, still, end: last < 1e6 ? last : still, rope, long, steps: landed, slides, hits };
}
