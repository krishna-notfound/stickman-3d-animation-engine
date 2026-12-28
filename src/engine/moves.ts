/**
 * Movements for little space: rooms, aisles, cabins, tents. Each has a clear start and end, begins and ends in the usual stance, and says how
 * much room it needs. Who goes where, and whether there is room, is decided by whoever calls (`src/inside`).
 */
import type { Actor, Carrier, FootPose, Side } from './actor.ts';
import { widthOf } from './bodies.ts';
import { climbBy } from './climb.ts';
import { add, clamp, dist, dot, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, sub, wrapPi, type Vec3 } from './math.ts';
import { clothBeside, hemRadius } from './seat.ts';
import { partSculpt, wornParts } from './shape.ts';

export type Move = 'stand' | 'walk' | 'squeeze' | 'pass' | 'turn' | 'duck' | 'stepOver' | 'stepBack' | 'sit' | 'seated' | 'slide' | 'legsIn' | 'reach' | 'door' | 'drawer';
/** Metres: `wide` across the way they look, `deep` along it, `high` over the floor. `low` is what trunk and legs need under the height of the head: a table edge or an arm rest may come that near. */
export interface Room { wide: number; deep: number; high: number; low: { wide: number; deep: number } }

/** Radius of the head with hair and hat, and how high it all goes over its middle. */
function headRoom(a: Actor): { r: number; over: number } {
  const b = a.build; let [r, over] = [b.head * Math.max(1, b.headWide ?? 1), b.head * (b.headTall ?? 1) + 0.02];
  for (const w of wornParts(a.look, b)) if (w.on === 'head') { const e = partSculpt(w, b, true)?.extent(); if (e) { r = Math.max(r, e.wide * b.head); over = Math.max(over, e.high * b.head); } }
  return { r, over };
}
/** How much room a body needs for a movement, with its clothes, hair and hat. */
export function roomOf(a: Actor, move: Move = 'stand'): Room {
  const b = a.build; const { r, over } = headRoom(a); const tall = b.hip + b.torso + b.head * 0.84 + over; const thick = 2 * b.depth * (b.waist / 0.165); const cloth = 2 * clothBeside(a.look, b); const hem = 2 * hemRadius(a.look, b);
  const hang = cloth + 0.1; const head = 2 * r; const at = (wide: number, deep: number, high: number, lw: number, ld: number): Room => ({ wide: Math.max(wide, lw, head), deep: Math.max(deep, ld, head), high, low: { wide: lw, deep: ld } });
  const legs = b.leg / 0.345;
  switch (move) {
    case 'stand': return at(hang, thick, tall, hang, Math.max(thick, b.foot + 0.1));
    case 'walk': return at(hang + 0.14, 0.62 * legs + 0.2, tall + 0.03, hang + 0.14, 0.62 * legs + 0.2);
    // Sideways: `wide` is along the way, `deep` the gap they fit through.
    case 'squeeze': return at(hang + 0.3 * legs, thick + 0.04, tall + 0.01, hang + 0.3 * legs, Math.max(thick, Math.min(hem, thick + 0.12)) + 0.04);
    case 'pass': return { wide: Math.max(head, hang + 0.3 * legs), deep: Math.max(2 * thick + 0.1, 2 * head), high: tall + 0.01, low: { wide: hang + 0.3 * legs, deep: 2 * thick + 0.1 } };
    case 'turn': return at(hang + 0.04, hang + 0.04, tall + 0.01, hang + 0.04, hang + 0.04);
    case 'duck': return at(hang, 0.62, tall * 0.68, hang, 0.62);
    case 'stepOver': return at(hang + 0.06, 0.85 * legs, tall + 0.03, hang + 0.06, 0.85 * legs);
    case 'stepBack': return at(hang + 0.06, thick + 0.34 * legs, tall + 0.01, hang + 0.06, thick + 0.34 * legs);
    // From the heels in front of the seat to the back rest; the head leans over the knees on the way.
    case 'sit': return at(hang + 0.06, 0.3 + b.leg * 1.1 + 0.3, tall + 0.01, hang + 0.06, 0.3 + b.leg * 1.1);
    case 'seated': return at(hang, 0.2 + b.leg + 0.14, tall - b.hip + 0.5, cloth, 0.2 + b.leg + 0.14);
    case 'slide': return at(hang + 0.2, 0.2 + b.leg + 0.14, tall - b.hip + 0.55, cloth, 0.2 + b.leg + 0.14);
    case 'legsIn': return at(2 * b.leg + 0.2, 2 * b.leg + 0.2, tall - b.hip + 0.55, 2 * b.leg + 0.2, 2 * b.leg + 0.2);
    case 'reach': return at(hang, thick / 2 + 2 * b.arm, tall + 0.06, hang, thick / 2 + b.arm);
    case 'door': return at(hang + 0.3, 0.75, tall + 0.03, hang + 0.3, 0.75);
    case 'drawer': return at(hang, 0.8, tall, hang, 0.8);
  }
}

export type Spot = [number, number];
/** Free, and on the feet: whoever sits gets up first. */
const onFeet = (a: Actor, t: number): number => a.standUp(a.freeAt(t));
const spotOf = (a: Actor, t: number): Vec3 => a.middle(t).root;
const yawTo = (p: Vec3, q: Spot): number => Math.atan2(q[0] - p[0], q[1] - p[2]);
const thickOf = (a: Actor): number => 2 * a.build.depth * (a.build.waist / 0.165);

/** Turns on the spot with as many small steps as the angle needs: two for a quarter, four for a half. Takes 10 to 22 frames. `a.turnTo(yaw, t)` always takes ten. */
export function turnRound(a: Actor, yaw: number, t: number): number {
  t = onFeet(a, t); const angle = Math.abs(wrapPi(yaw - a.channel('yaw', t)));
  return a.turnTo(yaw, t, (angle < 1.8 ? 10 : 5.5 * Math.ceil(angle / 0.8)) / a.trait('quickness'));
}

export interface SqueezeOptions { /** Which way the chest looks. Left out: across the way, on the side they look at now. */ face?: number; /** Ends looking this way. Left out: stays as it is. */ then?: number; /** Leans forward, away from the heads of those who sit behind them. */ lean?: number; via?: Spot[]; frames?: number }
/**
 * Sideways through a gap: between table and wall, along a row of knees, past somebody. The arms are close, the belly is in, the face looks
 * where they go. Returns the frame when they stand there.
 */
export function squeezeTo(a: Actor, to: Spot, t: number, o: SqueezeOptions = {}): number {
  t = onFeet(a, t); const p = spotOf(a, t); const way = yawTo(p, o.via?.[0] ?? to); const now = a.channel('yaw', t);
  const face = o.face ?? (Math.abs(wrapPi(way + Math.PI / 2 - now)) < Math.abs(wrapPi(way - Math.PI / 2 - now)) ? way + Math.PI / 2 : way - Math.PI / 2);
  const from = turnRound(a, face, t);
  const end = a.walkTo(to, from, { style: 'sidle', turn: false, via: o.via, frames: o.frames });
  const n = Math.max(1, end - from - 14); const ahead = wrapPi(way - face);
  a.pulse('headYaw', from - 3, clamp(ahead, -1, 1) * 0.95, 8, Math.max(0, n - 6), 12).pulse('squash', from, 0.025, 7, n, 9);
  if (o.lean) a.pulse('lean', from, o.lean, 9, n - 2, 10);
  return o.then === undefined ? end : turnRound(a, o.then, end);
}

/**
 * Two who meet where only one has room: both turn aside, lean back and go past each other, breast to breast, and walk on. Stand them on one
 * line, looking at each other, at least 0.7 m apart. `side`: 1, `a` goes past on the own right hand. Each ends where the other one stood,
 * a little further. Returns the frame when both are free.
 */
export function letPass(a: Actor, b: Actor, t: number, o: { side?: 1 | -1; beyond?: number } = {}): number {
  t = Math.max(onFeet(a, t), onFeet(b, t)); const [p, q] = [spotOf(a, t), spotOf(b, t)]; const way = yawTo(p, [q[0], q[2]]); const [u, r] = [forwardOf(way), mul(rightOf(way), o.side ?? 1)]; const far = o.beyond ?? 0.3;
  let end = t;
  for (const [me, from, to, dir, k] of [[a, p, q, u, 1], [b, q, p, mul(u, -1), -1]] as [Actor, Vec3, Vec3, Vec3, number][]) {
    const off = mul(r, k * (thickOf(me) / 2 + 0.035)); const at = (v: Vec3, m: number): Spot => { const w = add(add(v, off), mul(dir, m)); return [w[0], w[2]]; };
    const goal = add(to, mul(dir, far)); const face = Math.atan2(-off[0], -off[2]);
    const s = me.turnTo(face, t); const L = dist(from, goal);
    const e = me.walkTo([goal[0], goal[2]], s, { style: 'sidle', turn: false, via: [at(from, L * 0.08), at(from, L * 0.8)] });
    // Heads are wider than trunks: both lean back while they are side by side.
    const heads = headRoom(a).r + headRoom(b).r + 0.05 - (thickOf(a) + thickOf(b)) / 2 - 0.07; const back = clamp(heads / 2 / (me.build.torso + me.build.head * 0.55), 0.12, 0.5);
    me.pulse('lean', s - 4, -back, 14, (e - s) * 0.62 - 10, (e - s) * 0.26).pulse('squash', s, 0.02, 7, Math.max(1, e - s - 14), 9);
    me.lookAt((f: number) => (me === a ? b : a).headPoint(f), t - 2, { soft: true }).lookAt(null, s + (e - s) * 0.7);
    end = Math.max(end, me.turnTo(Math.atan2(dir[0], dir[2]), e));
  }
  return end;
}

/** Steps back to give room: a door that opens, somebody who comes. The eyes stay ahead. */
export const stepBack = (a: Actor, t: number, o: { metres?: number } = {}): number => { t = onFeet(a, t); const p = spotOf(a, t); const f = forwardOf(a.channel('yaw', t)); const m = o.metres ?? 0.35; return a.walkTo([p[0] - f[0] * m, p[2] - f[2] * m], t, { turn: false, style: 'walk' }); };

/** How deep somebody has to bend so that head and hat stay under a height: first the back, then the knees. */
export function duckFor(a: Actor, under: number): { lean: number; crouch: number; top: number } {
  const b = a.build; const { over } = headRoom(a); const R = b.head * 0.84; let best = { lean: 0, crouch: 0, top: b.hip + b.torso + R + over }; let cost = best.top > under ? Infinity : 0; let least = best;
  for (let lean = 0; lean <= 1.05; lean += 0.05) for (let crouch = 0; crouch <= b.leg * 0.95; crouch += 0.02) { const top = b.hip - crouch + b.torso * Math.cos(lean) + R * Math.cos(lean * 0.55) + over * 0.96; const c = lean * 0.6 + (crouch / b.leg) * 0.9; if (top < least.top) least = { lean, crouch, top }; if (top <= under - 0.075 && c < cost) { cost = c; best = { lean, crouch, top }; } }
  return cost === Infinity ? least : best;
}
/** Walks with the head under something: a low door, a wing, a pipe, a tent. `under` is its height over the floor. Bends first, then goes, stands up at the end. */
export function duckTo(a: Actor, to: Spot, t: number, o: { under: number; style?: string }): number {
  t = onFeet(a, t); const low = o.under - spotOf(a, t)[1]; const { lean, crouch, top } = duckFor(a, low); if (top > low) a.problems.push(`duckTo at frame ${Math.round(t)}: bent as low as they can they are still ${top.toFixed(2)} m high, and it is ${low.toFixed(2)} m. Let them crawl, or raise it.`); if (!lean && !crouch) return a.walkTo(to, t, { style: o.style });
  const k = clamp(1 - crouch / (a.build.leg * 1.6), 0.55, 1); const yaw = yawTo(spotOf(a, t), to); const s = turnRound(a, yaw, t);
  // Bent legs take shorter and quicker steps.
  const p = spotOf(a, s); const D = Math.hypot(to[0] - p[0], to[1] - p[2]); const steps = Math.max(1, Math.round(D / (0.46 * k * (a.build.leg / 0.345))));
  const done = a.begin(); const go = s + 7; const end = a.walkTo(to, go, { style: o.style ?? 'ducked', steps, frames: 11 / a.trait('quickness'), armSwing: 0.35 });
  const own = o.style === undefined ? { lean: 0.3, crouch: 0.1 } : { lean: 0, crouch: 0 };
  a.pulse('lean', s, lean, 10, end - s - 8, 11).pulse('crouch', s, crouch, 10, end - s - 8, 11).pulse('lean', go - 2, -own.lean, 7, end - go - 9, 9).pulse('crouch', go - 2, -own.crouch, 9, end - go - 10, 10);
  a.pulse('headPitch', s + 2, -lean * 0.3, 9, end - s - 8, 10);
  // Whoever is under something comes out of it before they do anything else.
  done(s, end + 10); return end + 10;
}

/** Over something low: a sill, a case, a leg, a rope. `high` is its height; it lies halfway to `to`, which is at most 0.7 m away for a grown body, or they walk near first. */
export function stepOver(a: Actor, to: Spot, t: number, o: { high?: number } = {}): number {
  t = onFeet(a, t); const most = 0.62 * (a.build.leg / 0.345); const p = spotOf(a, t); const D = Math.hypot(to[0] - p[0], to[1] - p[2]); const yaw = yawTo(p, to); const u = forwardOf(yaw);
  if (D > most + 0.05) t = a.walkTo([to[0] - u[0] * most, to[1] - u[2] * most], t); else t = turnRound(a, yaw, t);
  const y = a.groundAt(to[0], to[1]);
  return climbBy(a, t, { to: [to[0], y, to[1]], over: (o.high ?? 0.2) + 0.03, frames: (15 + 14 * (o.high ?? 0.2)) / a.trait('quickness'), room: 0 });
}

export interface SeatSpot { /** Where the hips rest: the top of the seat. */ at: Vec3; /** Which way one looks from it, as `actor` counts. */ facing: number; /** Metres from the hips to the feet, and to the front edge. */ back?: number; front?: number; /** There is a back rest to lean on. */ rest?: boolean; /** Arm rests: how high over the floor, how far from the middle. */ arms?: { y: number; out: number } }
/**
 * Goes before the seat, turns round and sits down. `close`: there are neighbours or arm rests on both sides: hands and elbows stay before the
 * own body. `along`: comes sideways past the knees of others, looking the way the seat looks. Returns the frame when they sit.
 */
export function sitDown(a: Actor, seat: SeatSpot, t: number, o: { close?: boolean; along?: boolean; style?: string } = {}): number {
  t = onFeet(a, t); const f = forwardOf(seat.facing); const back = seat.back ?? 0.3 * clamp(a.build.leg / 0.345, 0.7, 1.05); const feet: Spot = [seat.at[0] + f[0] * back, seat.at[2] + f[2] * back]; const p = spotOf(a, t);
  if (Math.hypot(feet[0] - p[0], feet[1] - p[2]) > 0.04) t = o.along ? squeezeTo(a, feet, t, { face: seat.facing, lean: 0.2 }) : a.walkTo(feet, t, { style: o.style });
  t = turnRound(a, seat.facing, t); const done = a.begin();
  a.sit(t, { height: seat.at[1] - a.groundAt(feet[0], feet[1]), back, front: seat.front, still: seat.rest, close: o.close, frames: 18 });
  if (seat.arms) { const r = rightOf(seat.facing); const y = a.groundAt(feet[0], feet[1]) + seat.arms.y + 0.03; for (const s of ['L', 'R'] as const) { const q = add(add(seat.at, mul(f, 0.16)), mul(r, (s === 'R' ? 1 : -1) * seat.arms.out)); a.hand(s, t + 5, [q[0], y, q[2]], { frames: 12 }); } }
  done(t, t + 18);
  return t + 18;
}

/**
 * Sits down beside somebody who sits there already (or will), on the same bench or step, as near as the two bodies and their heads allow and no nearer. `side` is the
 * own side of the other one. Returns the frame when they sit. The one who sits first gets the own commands first.
 */
export function sitBeside(a: Actor, other: Actor, t: number, o: { side?: Side; gap?: number; style?: string } = {}): number {
  t = onFeet(a, t); const seat = other.seatOf(t + 60) ?? other.seatOf(1e6); if (!seat) { a.problems.push(`sitBeside at frame ${Math.round(t)}: the other one does not sit. Give them sit(...) first.`); return t; }
  // Along the bench, not along the look of the other one; on the side they come from, so that nobody crosses in front of anybody.
  const r = rightOf(seat.facing); const p = spotOf(a, t); const near = dot(sub(p, seat.at), r) >= 0 ? 1 : -1; const [mine, theirs] = [widthOf(a).wide, widthOf(other).wide]; const far = Math.max(mine + theirs + (o.gap ?? 0.06), o.gap === undefined ? (a.build.head + other.build.head) * 0.96 : 0);
  /** How far the bench is too short on a side, or somebody else sits there already. Hips and half of the body need wood below them. */
  const short = (side: number): number => { let room = seat.room(side); for (const x of a.company?.beings ?? []) { if ((x as unknown) === a || (x as unknown) === other) continue; const d = sub(x.rootAt(t + 40), seat.at); const s = dot(d, r) * side; if (s > 0.05 && Math.abs(dot(d, forwardOf(seat.facing))) < 0.6) room = Math.min(room, s - widthOf(x).wide + mine * 0.4); } return Math.max(0, far + mine * 0.6 - room); };
  let k = o.side ? (o.side === 'R' ? 1 : -1) : near; if (!o.side && short(k) > 0.02 && short(-k) <= 0.02) k = -k;
  if (short(k) > 0.02) a.problems.push(`sitBeside at frame ${Math.round(t)}: there is no room beside the other one, ${Math.round(short(k) * 100)} cm are missing. Let the other one sit that much further away, or take a longer bench.`);
  return sitDown(a, { at: add(seat.at, mul(r, k * far)), facing: seat.facing, back: seat.back * clamp(a.build.leg / other.build.leg, 0.8, 1.3) }, t, { close: true, style: o.style });
}

export interface ReachOptions { hand?: Side; /** The hand stays until this frame. Left out: 10 frames. */ until?: number; frames?: number; /** `false`: stays where they are, only the back bends. */ step?: boolean; /** Goes on with the hand by itself: it is not taken back at `until`. */ keep?: boolean }
/**
 * A hand arrives exactly at a point: a step first when it is too far, the back bends, they go on their toes for a high shelf. Standing or
 * sitting. The point may move, a function of the frame. Returns when the hand is there, when all is over, and which hand.
 */
export function reachTo(a: Actor, point: Vec3 | ((t: number) => Vec3), t: number, o: ReachOptions = {}): { there: number; end: number; side: Side; miss: number } {
  t = a.freeAt(t); const at = (f: number): Vec3 => (typeof point === 'function' ? point(f) : point); const sits = a.sitsAt(t); const b = a.build; const k = b.arm / 0.265; let p = at(t);
  if (!sits && o.step !== false) {
    const me = spotOf(a, t); const far = Math.hypot(p[0] - me[0], p[2] - me[2]); const yaw = yawTo(me, [p[0], p[2]]); const high = p[1] - (me[1] + b.hip + b.shoulder); const long = b.arm * 1.86;
    // Near enough for an arm that is a little bent. What is low or high is taken from nearer.
    const gap = clamp(Math.sqrt(Math.max(0, long ** 2 - Math.min(long, Math.abs(high)) ** 2)) * 0.85, 0.27 * k, 0.42 * k) + 0.03;
    if (far > gap + 0.1) { t = a.walkTo([p[0] - Math.sin(yaw) * gap, p[2] - Math.cos(yaw) * gap], t); p = at(t); }
    if (Math.abs(wrapPi(yaw - a.channel('yaw', t))) > 0.6) t = turnRound(a, yaw, t);
  }
  const side = o.hand ?? a.nearSide(p, t); const F = o.frames ?? 13; const there = t + F; p = at(there); const done = a.begin();
  const need = a.reachFor(p, t, side, 0, !sits); let miss = Math.max(0, need.miss); const until = Math.max(o.until ?? there + 10, there); const stay = until - there + 1;
  if (miss > 0.004 && !sits && p[1] > a.middle(t).root[1] + b.hip + b.shoulder) { const toes = Math.asin(clamp((miss + 0.03) / (b.foot * 0.85), 0, 0.85)); a.pulse('tiptoe', t + 1, toes, F - 2, stay, 11); miss = Math.max(0, miss - Math.sin(toes) * b.foot * 0.85); }
  // An arm is drawn a little longer before a hand lets go of its goal.
  if (miss > b.arm * 0.24) a.problems.push(`reachTo at frame ${Math.round(t)}: ${Math.round(miss * 100)} cm are missing${sits ? ' for somebody who sits. Let them stand up first' : ''}.`);
  a.lookAt(point, t - 4, { aboard: true, soft: true });
  if (need.lean) a.pulse('lean', t, need.lean, F - 1, stay, 13); if (need.crouch) a.pulse('crouch', t, need.crouch, F - 1, stay, 13);
  a.hand(side, t + 1, point, { frames: F - 1, arc: 0.03, ...(o.keep ? {} : { until, out: miss > 0 ? 18 : 13 }) });
  if (!o.keep) a.lookAt(null, until + 4);
  // Whatever comes next waits until the hand is back; asked for earlier, the hand lets go at once.
  const from = t; const end = until + 14;
  if (!o.keep) done(t, end, 1, (n) => reachTo(a, point, from, { ...o, hand: side, step: false, until: Math.max(there, from + n) }).end);
  return { there, end, side, miss };
}

/** Along a bench, sitting: small hops of the hips, the feet come after. `metres` to the own right, below 0 to the left. */
export function slideAlong(a: Actor, t: number, metres: number): number {
  t = a.freeAt(t); if (!a.sitsAt(t) || Math.abs(metres) < 0.02) return t; const done = a.begin(); const from = t; const k = a.build.leg / 0.345; const n = Math.max(1, Math.ceil(Math.abs(metres) / (0.19 * k))); const F = 13 / a.trait('quickness'); const yaw = a.channel('yaw', t); const r = mul(rightOf(yaw), metres / n);
  const lead: Side = metres > 0 ? 'R' : 'L'; const other: Side = lead === 'R' ? 'L' : 'R'; const feet = { L: a.footAt(t, 'L'), R: a.footAt(t, 'R') }; const start = a.middle(t).root;
  for (let i = 1; i <= n; i++) {
    const by = mul(r, i); a.step(lead, t + 0.5, t + F * 0.5, add(feet[lead].ankle, by), toesOf(feet[lead]), 0.035, 0.2).step(other, t + F * 0.5, t + F * 0.96, add(feet[other].ankle, by), toesOf(feet[other]), 0.035, 0.2);
    a.pulse('crouch', t + 1, -0.035 * k, F * 0.35, 0, F * 0.45).pulse('sway', t, Math.sign(metres) * 0.09, F * 0.45, 0, F * 0.5); a.glideTo([start[0] + by[0], start[2] + by[2]], t + F * 0.2, t + F * 0.85); t += F;
  }
  a.note('slide', from, t); done(from, t); return t;
}
const toesOf = (p: FootPose): number => Math.atan2(p.toe[0] - p.ankle[0], p.toe[2] - p.ankle[2]);

/**
 * Turns on the seat and swings the legs over its edge: into a car and out of it, onto a bunk, behind a table with a bench. `facing` is where
 * they look afterwards. `over`: how high the feet have to go over the seat, for a sill or an arm rest. Returns the frame when they sit so.
 */
export function legsIn(a: Actor, facing: number, t: number, o: { over?: number; frames?: number; back?: number; front?: number } = {}): number {
  t = a.freeAt(t); if (!a.sitsAt(t)) return t; const done = a.begin(); const now = a.channel('yaw', t); const turn = wrapPi(facing - now); const F = o.frames ?? 26 / a.trait('quickness'); const end = t + F; const mid = t + F / 2; const c0 = a.middle(t); const H = c0.hips; const f1 = forwardOf(now + turn); const back = o.back ?? 0.3 * clamp(a.build.leg / 0.345, 0.7, 1.05);
  const drawn = (f: number) => { const p = a.pose(f); const own = (q: FootPose, s: Side): FootPose => ({ ...q, ankle: a.mine(q.ankle, f), toe: a.mine(q.toe, f), floor: a.footAt(f, s).floor }); return { L: own(p.footL, 'L'), R: own(p.footR, 'R'), knees: { L: a.mine(p.legL.mid, f), R: a.mine(p.legR.mid, f) }, hands: { L: a.arm(f, 'L').end, R: a.arm(f, 'R').end } }; };
  const p0 = drawn(t); a.sitsAnew(mid, [H[0] + f1[0] * back, H[2] + f1[2] * back], now + turn, { back, front: o.front, calm: end + 1 });
  const p1 = drawn(end + 1); const c1 = a.middle(end + 1); const H1 = c1.hips; const lead: Side = turn > 0 ? 'L' : 'R'; const top = Math.max(p0.L.ankle[1], H[1] - 0.05) + (o.over ?? 0.05); const at = (f: number) => ramp(f, t, end);
  const round = (v: Vec3, k: number): Vec3 => [v[0] * Math.cos(k) + v[2] * Math.sin(k), v[1], v[2] * Math.cos(k) - v[0] * Math.sin(k)];
  const carrier: Carrier = {
    from: t, until: end - 0.02, wide: 0,
    body: (f, own) => { const u = at(f); const k = wrapPi(now + turn * u - own.yaw); const chest = now + turn * u + lerp(wrapPi(c0.torsoYaw - c0.yaw), wrapPi(c1.torsoYaw - c1.yaw), u); const q = wrapPi(chest - own.torsoYaw); const h = lerp3(H, H1, u); const go = (p: Vec3) => add(h, round(sub(p, own.hips), k)); return { ...own, root: go(own.root), hips: h, torsoTop: go(own.torsoTop), headBase: go(own.headBase), yaw: own.yaw + k, torsoYaw: own.torsoYaw + q, front: round(own.front, q), side: round(own.side, q), axis: round(own.axis, k) }; },
    foot: (f, s): FootPose => {
      const u = ramp(f, t + F * (s === lead ? 0 : 0.26), t + F * (s === lead ? 0.74 : 1)); const [p, q] = [p0[s], p1[s]]; const lift = ramp(u, 0, 0.42) * (1 - ramp(u, 0.58, 1)); const h = lerp3(H, H1, at(f));
      // Round the hips, not straight through the seat.
      const [v, w] = [sub(p.ankle, H), sub(q.ankle, H1)]; const [a0, a1] = [Math.atan2(v[0], v[2]), Math.atan2(w[0], w[2])]; const ang = a0 + wrapPi(a1 - a0 - turn) * u + turn * u; const rad = lerp(Math.hypot(v[0], v[2]), Math.hypot(w[0], w[2]), u) * (1 - 0.06 * lift); const y = lerp(p.ankle[1], q.ankle[1], u);
      const ankle: Vec3 = [h[0] + Math.sin(ang) * rad, lerp(y, Math.max(y, top), lift), h[2] + Math.cos(ang) * rad]; const yaw = toesOf(p) + wrapPi(toesOf(q) - toesOf(p) - turn) * u + turn * u; const tilt = (v: FootPose) => Math.asin(clamp((v.toe[1] - v.ankle[1]) / Math.max(1e-4, dist(v.ankle, v.toe)), -1, 1)); const up = lerp(tilt(p), tilt(q), u) + 0.35 * lift; const long = dist(p.ankle, p.toe);
      return { ankle, toe: add(ankle, add(mul(forwardOf(yaw), long * Math.cos(up)), [0, long * Math.sin(up), 0])), planted: u <= 0 || u >= 1, floor: lerp(p.floor ?? 0, q.floor ?? 0, u) };
    },
    knee: (f, s) => { const u = at(f); const lift = Math.sin(Math.PI * u); return norm(add(add(forwardOf(now + turn * u), mul(rightOf(now + turn * u), (s === 'R' ? 1 : -1) * 0.22)), [0, lift * 0.8, 0])); },
    // Hands that rest stay on the seat beside the body and turn with it.
    hand: (f, s) => { const u = at(f); return add(lerp3(H, H1, u), round(lerp3(sub(p0.hands[s], H), round(sub(p1.hands[s], H1), -turn), u), turn * u)); },
    // A knee before the edge of a seat is drawn a little further out: it begins and ends there.
    bend: (f, s, leg) => { const u = at(f); const out = Math.max(1 - ramp(f, t, t + F * 0.35), ramp(f, end - F * 0.35, end)); if (out <= 0) return leg; const [from0, k] = u < 0.5 ? [sub(p0.knees[s], H), turn * u] : [sub(p1.knees[s], H1), turn * (u - 1)]; return { ...leg, mid: lerp3(leg.mid, add(lerp3(H, H1, u), round(from0, k)), out) }; },
  };
  a.pulse('lean', t, -0.22, F * 0.4, F * 0.12, F * 0.42); a.carriedBy(carrier); a.note('legs in', t, end); done(t, end); return end;
}

/** The same points as `Opens` of src/inside: a leaf that turns round the upright line through `hinge`, and the place of its handle while it is shut. */
export interface Door { hinge: Vec3; handle: Vec3; /** The angle it has now, and the one it shall have: `from: 0, to: 1.4`. To shut it, the other way round. The sign says to which side. */ from?: number; to: number }
export interface DoorUse { /** The angle of the leaf on every frame: draw it with this. */ angle: (f: number) => number; /** The hand is on the handle; the leaf stands at its new angle; they are free. */ there: number; /** From here on the hand lets go. */ lets: number; moved: number; end: number; side: Side; pulls: boolean }
/**
 * Opens or shuts a door, a hatch, a cupboard: goes before the handle, takes it, and the body goes along: back when the leaf comes toward
 * them, forward when it goes away. The hand stays on the handle as long as an arm can. Walk through from `end`.
 */
export function useDoor(a: Actor, door: Door, t: number, o: { hand?: Side; frames?: number } = {}): DoorUse {
  const { hinge } = door; const [w0, w1] = [door.from ?? 0, door.to]; const k = a.build.arm / 0.265; t = onFeet(a, t); const me = spotOf(a, t); const high = door.handle[1]; const long = Math.hypot(door.handle[0] - hinge[0], door.handle[2] - hinge[2]); const yaw = yawTo(hinge, [door.handle[0], door.handle[2]]);
  const handle = (w: number, out = 0): Vec3 => { const d = forwardOf(yaw + w); const n = rightOf(yaw + w); return [hinge[0] + d[0] * long + n[0] * out, high, hinge[2] + d[2] * long + n[2] * out]; };
  const n = rightOf(yaw + w0); const d = forwardOf(yaw + w0); const mine = Math.sign((me[0] - hinge[0]) * n[0] + (me[2] - hinge[2]) * n[2]) || 1; const h0 = handle(w0); const h1 = handle(w1); const pulls = ((h1[0] - h0[0]) * n[0] + (h1[2] - h0[2]) * n[2]) * mine > 0;
  const gap = Math.max(0.4 * k, a.build.head + 0.18); const aside = pulls ? 0.16 : -0.06; const s0: Spot = [h0[0] + n[0] * mine * gap + d[0] * aside, h0[2] + n[2] * mine * gap + d[2] * aside]; const face = Math.atan2(-n[0] * mine, -n[2] * mine);
  if (Math.hypot(s0[0] - me[0], s0[1] - me[2]) > 0.05) t = a.walkTo(s0, t); t = turnRound(a, face, t); const done = a.begin(); const start = t;
  const F = o.frames ?? 26; const there = t + 11; const moved = there + 2 + F; const angle = (f: number): number => lerp(w0, w1, ramp(f, there + 2, moved)); const side = o.hand ?? a.nearSide(h0, t);
  // The hand holds on as long as the arm is long enough: until about 55 degrees.
  const hold = Math.min(1, 0.95 / Math.abs(w1 - w0)); let gone = there + 2; while (gone < moved && Math.abs(angle(gone) - w0) < Math.abs(w1 - w0) * hold) gone += 0.5;
  const need = a.reachFor(h0, t, side); if (need.lean) a.pulse('lean', t, need.lean, 10, 3, F * 0.6); if (need.crouch) a.pulse('crouch', t, need.crouch, 10, F * 0.5, F * 0.5);
  const hold1 = handle(lerp(w0, w1, hold)); const dn = (hold1[0] - h0[0]) * n[0] + (hold1[2] - h0[2]) * n[2]; const dd = (hold1[0] - h0[0]) * d[0] + (hold1[2] - h0[2]) * d[2];
  // The body goes the way the handle goes, a little less far, and out of the way of the leaf.
  const [bn, bd] = pulls ? [dn * 0.72, Math.max(0, -dd * 0) + 0.16] : [dn * 0.72, dd * 0.55]; const s1: Spot = [s0[0] + n[0] * bn + d[0] * bd, s0[1] + n[2] * bn + d[2] * bd]; const way = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
  a.pulse('twist', there, (side === 'R' ? -1 : 1) * (pulls ? 0.18 : -0.12), 9, F * 0.4, 14);
  const steps = Math.max(1, Math.round(way / (0.34 * k))); const e = a.walkTo(s1, there + 1, { turn: false, style: 'walk', steps, frames: (F * 0.95) / (steps + 1), armSwing: 0.2 });
  // Sooner, when the leaf runs away from the arm.
  for (let f = there + 2; f < gone; f += 0.5) if (dist(a.arm(f, side).a, handle(angle(f), mine * 0.03)) > a.build.arm * 2.25) { gone = Math.max(there + 4, f - 0.5); break; }
  a.lookAt((f: number) => handle(angle(f), mine * 0.03), t - 3, { aboard: true, soft: true }).hand(side, t, (f) => handle(angle(f), mine * 0.03), { frames: 11, until: gone, out: 12 }).lookAt(null, gone - 4);
  const end = Math.max(e, gone + 8); a.note('door', start, moved); done(start, end); return { angle, there, lets: gone, moved, end, side, pulls };
}

export interface Drawer { /** The handle while it is shut. */ handle: Vec3; /** Which way it comes out. */ out: Vec3; /** How many metres it is out now, and shall be. */ from?: number; to: number }
/** Pulls a drawer, a tray, an oven door on rails, or shuts it. `out(f)`: metres it is out on every frame. */
export function useDrawer(a: Actor, drawer: Drawer, t: number, o: { hand?: Side; frames?: number } = {}): { out: (f: number) => number; there: number; moved: number; end: number; side: Side } {
  t = onFeet(a, t); const facing = Math.atan2(drawer.out[0], drawer.out[2]); const f = forwardOf(facing); const [w0, w1] = [drawer.from ?? 0, drawer.to]; const k = a.build.arm / 0.265; const at = (w: number): Vec3 => add(drawer.handle, mul(f, w + 0.02)); const far = Math.max(w0, w1) + 0.27 * k; const me = spotOf(a, t); const s0: Spot = [drawer.handle[0] + f[0] * far, drawer.handle[2] + f[2] * far];
  if (Math.hypot(s0[0] - me[0], s0[1] - me[2]) > 0.06) t = a.walkTo(s0, t); t = turnRound(a, facing + Math.PI, t); const done = a.begin(); const start = t; const F = o.frames ?? 18; const there = t + 14; const moved = there + 2 + F; const out = (g: number) => lerp(w0, w1, ramp(g, there + 2, moved)); const side = o.hand ?? a.nearSide(at(w0), t);
  const [n0, n1] = [a.reachFor(at(w0), t, side), a.reachFor(at(w1), t, side)]; const all = F + 5;
  for (const ch of ['lean', 'crouch'] as const) { const less = Math.min(n0[ch], n1[ch]); a.pulse(ch, t, less, 13, all, 14); if (n0[ch] > less) a.pulse(ch, t, n0[ch] - less, 13, 3, F); else if (n1[ch] > less) a.pulse(ch, there + 2, n1[ch] - less, F, 2, 14); }
  a.lookAt((g: number) => at(out(g)), t - 3, { aboard: true, soft: true }).hand(side, t, (g) => at(out(g)), { frames: 14, until: moved + 3, out: 13 }).lookAt(null, moved + 10); if (n0.miss > a.build.arm * 0.24) a.problems.push(`useDrawer at frame ${Math.round(start)}: the handle is ${Math.round(n0.miss * 100)} cm too far.`);
  const end = moved + 17; a.note('drawer', start, moved); done(start, end); return { out, there, moved, end, side };
}
