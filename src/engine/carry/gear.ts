/**
 * Drawing a worn weapon and putting it away. The blade runs out along the line of its scabbard and nowhere else: the other hand turns the
 * scabbard to the pull and slides it back when the arm alone is too short. The same path is used by a walking actor and by a fighter.
 */
import type { Actor, Pose, Side } from '../actor.ts';
import { add, clamp, dot, forwardOf, lerp3, mul, norm, ramp, rightOf, sub, type Vec3 } from '../math.ts';
import { limbPath } from '../bands.ts';
import { beanOf, torsoFrame } from '../shape.ts';
import type { Fighter } from '../fight/rig.ts';
import { carried, quatOf, slerp, spun, type Spot } from '../fight/blades/space.ts';
import { coverOf, mouthOf } from '../fight/blades/covers.ts';
import { Tool, type Way } from '../fight/blades/tool.ts';
import { throwStars, type StarThrow } from './throws.ts';
import { floorOf, runOut, spotOf, holstersOf, type GearState, type Holster, type Trunk } from './places.ts';

/** One pull or push along the scabbard. `w` runs from 0 (in it) to 1 (free) or back. */
export interface Pull { grab: number; free: number; out: boolean; /** The last piece slowly, as a master does. */ slow?: boolean }
export interface Path { /** Way of the scabbard while the blade runs, how far it moves on the trunk and slides along itself. */ y: Vec3; shift: Vec3; slide: number; /** How far the hand travels. */ far: number; /** Lifted straight off instead: loops and pouches. */ off?: Vec3 }

const paths = new WeakMap<Holster, Path>();
/** The straightest way for this arm, on this body, that keeps clear of the trunk. */
export function pathOf(h: Holster, b: Pose['build']): Path {
  const had = paths.get(h);
  if (had) return had;
  const m = mouthOf(h.weapon);
  const L = h.weapon.long;
  const cover = coverOf(h.weapon);
  let made: Path;
  if (cover === 'loops' || cover === 'pouch') made = { y: h.y, shift: [0, 0, 0], slide: 0, far: cover === 'pouch' ? 0.07 : h.place === 'back' ? 0.2 * Math.min(1, b.arm / 0.265) : 0.13, off: h.out };
  else {
    const S: Vec3 = [-h.k * b.chest * 0.92, b.shoulder, 0];
    const R = b.arm * 2 * 0.965;
    const M0 = add(h.at, mul(h.y, m));
    const along = (M: Vec3, y: Vec3): number => { const v = sub(M, S); const d = dot(v, y); const q = d * d - (dot(v, v) - R * R); return q <= 0 ? 0 : Math.sqrt(q) - d; };
    if (h.place === 'hip' && L > 0.3 * (h.weapon.scale ?? 1)) {
      // Across the body: the pull goes before the belly to the other side.
      const B = beanOf(b);
      const clear = (a: Vec3, z: Vec3) => { for (let i = 0; i <= 16; i++) { const p = lerp3(a, z, i / 16); const [w, d] = B.at(p[1]); if ((p[0] / (w + 0.035)) ** 2 + (p[2] / (d + 0.035)) ** 2 < 1 && p[2] > -0.05) return false; } return true; };
      let best: Path | null = null;
      for (let f = 0; f <= 0.3 && !best; f += 0.03) for (const g of [0.7, 0.85, 1.05, 1.3, 1.7]) {
        const H = add(S, mul(norm([-h.k * 0.6, 0.14, g]), R));
        const M = add(M0, [0, 0.02, f]);
        const v = sub(M, H);
        const D = Math.hypot(...v);
        if (!clear(M, H) && !(f > 0.29 && g > 1.6)) continue;
        best = { y: norm(v), shift: sub(M, M0), slide: Math.max(0, L - D), far: L - m };
        break;
      }
      made = best!;
    } else {
      const slideFor = (y: Vec3) => (h.place === 'boot' ? 0 : Math.max(0, L - along(M0, mul(y, -1))));
      let y = h.y;
      // A very long one is turned level first, or its end would be pushed into the ground.
      const low = (w: Vec3) => b.hip + M0[1] + w[1] * (slideFor(w) + L - m) - (h.weapon.bend?.(L) ?? 0) * Math.abs(w[0]);
      if (h.place === 'back') for (let a = Math.atan2(Math.abs(h.y[0]), -h.y[1]); a < 1.45 && low(y) < 0.1; a += 0.04) y = norm([Math.sin(a) * h.k, -Math.cos(a), h.y[2]]);
      made = { y, shift: [0, 0, 0], slide: slideFor(y), far: L - m };
    }
  }
  paths.set(h, made);
  return made;
}

/** How far a pull has come on a frame: 0 in the scabbard, 1 free. */
export function pulled(p: Pull, t: number): number {
  const u = clamp((t - p.grab) / Math.max(1e-6, p.free - p.grab), 0, 1);
  // First it comes loose, then it flies out. Back in it goes evenly, and a master gives the last hand's breadth its own time.
  if (p.out) return u * u * (1.6 - 0.6 * u);
  if (p.slow) return 1 - (u < 0.5 ? ramp(u, 0, 0.5) * 0.8 : 0.8 + 0.2 * ramp(u, 0.6, 1));
  return 1 - ramp(u, 0, 1);
}
/** What the scabbard does on a frame. */
export function stateOf(h: Holster, b: Pose['build'], pulls: readonly Pull[], t: number, out: boolean): GearState {
  let s: GearState = { out, slide: 0, still: 0 };
  for (const p of pulls) {
    const [a, z] = p.out ? [p.grab - 5, p.free + 10] : [p.grab - 10, p.free + 6];
    if (t <= a || t >= z) continue;
    const path = pathOf(h, b);
    // It is turned while the hand closes on the grip, and hangs back afterwards.
    const w = Math.min(ramp(t, a, p.grab), 1 - ramp(t, p.free, z));
    const turn = p.out ? ramp(pulled(p, t), 0, 0.3) * (1 - ramp(t, p.free + 1, z)) : ramp(t, a, p.grab) * ramp(pulled(p, t), 0, 0.3);
    if (w < s.still) continue;
    const y = turn > 0 ? spun(slerp(quatOf(h.y, perp(h.y)), quatOf(path.y, perp(path.y, perp(h.y))), turn), [0, 1, 0]) : undefined;
    // It slides just as fast as the blade runs, so that the hand always goes the same way.
    const slid = pulled(p, t) * (p.out ? 1 - ramp(t, p.free + 1, z) : ramp(t, a, p.grab));
    const runs = !path.off && t >= p.grab - 1e-6 && t <= p.free + 1e-6;
    s = { out, run: runs ? path.far * pulled(p, t) : undefined, slide: path.slide * slid, shift: mul(path.shift, turn), tilt: y, still: w };
  }
  return s;
}
const perp = (y: Vec3, x: Vec3 = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]): Vec3 => norm(sub(x, mul(y, dot(x, y))));

/** The hand on the grip while it runs: `s` is the place of the scabbard now. */
export const gripOn = (h: Holster, b: Pose['build'], s: Spot, w: number, trunk: Trunk): Vec3 => {
  const path = pathOf(h, b);
  if (!path.off) return runOut(h.weapon, s, path.far * w).at;
  const x = rightOf(trunk.torsoYaw); const f = forwardOf(trunk.torsoYaw);
  return add(s.at, add(mul(x, -path.off[0] * path.far * w), mul(f, path.off[2] * path.far * w)));
};

// ---------------------------------------------------------------- actors
/** How a drawn weapon is held: `ready` before the body, `low` beside the leg, `high` over the shoulder, `out` pointing at somebody, `back` a reverse grip along the forearm. */
export type Hold = 'ready' | 'low' | 'high' | 'out' | 'back';
const HOLDS: Record<Hold, { hand: { right: number; up: number; forward: number } | null; way: Way; both?: boolean }> = {
  ready: { hand: { right: 0.1, up: 0.2, forward: 0.34 }, way: { y: [-0.1, 0.76, 0.64] }, both: true },
  low: { hand: null, way: { y: [0.3, -0.62, 0.72], x: [0, -0.7, -0.6] } },
  high: { hand: { right: 0.24, up: 0.8, forward: 0.06 }, way: { y: [-0.1, 0.72, -0.68] }, both: true },
  out: { hand: { right: 0.16, up: 0.4, forward: 0.46 }, way: { y: [-0.04, 0.06, 1], x: [0, 1, 0] } },
  back: { hand: { right: 0.24, up: 0.24, forward: 0.2 }, way: { y: [0.35, -0.2, -0.9], x: [0, -1, 0.2] } },
};
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');

/** What one actor carries, over time. A fight writes into the same book, so a scabbard is never full while its sword is in the hand. */
export class Gear {
  readonly actor: Actor;
  readonly tools: { from: number; tool: Tool }[][] = [];
  private stand: Fighter;
  private n = 0;
  constructor(actor: Actor) {
    this.actor = actor;
    const at = (t: number) => { const c = actor.bodyAt(t); return { r: rightOf(c.torsoYaw), u: [0, 1, 0] as Vec3, f: forwardOf(c.torsoYaw) }; };
    // Something in a boot goes with the shin. The hand asks for it in the middle of its own pose, so the second question leaves the hand out.
    let asking = false;
    const legs = (t: number) => { if (asking || !this.holsters.some((h) => h.place === 'boot')) return null; asking = true; try { const p = actor.pose(t); return { legL: p.legL, legR: p.legR }; } finally { asking = false; } };
    // A tool asks its owner for the body. An actor outside of a fight answers with its own.
    this.stand = {
      actor, build: actor.build, along: [], after: [], others: [], gear: {}, stance: 'sword', m: 1, down: false,
      changed: () => { this.n++; return this.stand; }, version: () => this.n + actor.edits * 1e4,
      bones: (t: number) => ({ body: at(t) }), body: (t: number) => actor.pose(t), core: (t: number) => ({ ...actor.bodyAt(t), ...legs(t) }),
    } as unknown as Fighter;
  }
  get holsters(): Holster[] { return holstersOf(this.actor.look, this.actor.build); }
  /** Which one is meant by a name, a place or a number. Without a word, the first. */
  find(what?: string | number): number {
    const list = this.holsters;
    const i = what === undefined ? 0 : typeof what === 'number' ? what : list.findIndex((h) => h.entry.weapon === what || h.weapon.name.split('*')[0] === what || h.place === what || h.weapon.words?.includes(what));
    if (!list[i]) throw new Error(list.length ? `"${what}" is not carried. Carried: ${list.map((h) => h.entry.weapon).join(', ')}` : `Nobody can draw what they do not carry. Write carry: [{ weapon: 'katana', at: 'hip' }] in the design.`);
    return i;
  }
  /** The tool of a place on a frame. */
  at(i: number, t: number): Tool | undefined { return [...(this.tools[i] ?? [])].reverse().find((q) => t >= q.from)?.tool ?? this.tools[i]?.[0]?.tool; }
  /** Another owner, such as a fight, moves this one from a frame on. */
  lend(i: number, tool: Tool, from: number): void { (this.tools[i] ??= []).push({ from, tool }); this.actor.changed(); }
  /** The tool that this actor moves by itself. What a fight has moved until now is taken over as it is held on that frame. */
  own(i: number, t = -Infinity): Tool {
    const last = this.tools[i]?.[this.tools[i].length - 1]?.tool;
    if (last && last.owner === this.stand) return last;
    const h = this.holsters[i];
    if (last) {
      const [held, was] = [last.inHand(t) && last.ownerAt(t).actor === this.actor, last.at(t)];
      const next = new Tool(this.stand, h.weapon, { hand: last.hand, worn: last.worn, place: h, drawn: held, colors: last.colors });
      if (held) next.turn(t - 2, t - 1, () => ({ y: was.y, x: was.x })); else if (last.whereAt(t).kind !== 'worn') next.hide(-1e6);
      if (held) last.hide(t);
      this.tools[i].push({ from: t, tool: next });
      return next;
    }
    const tool = new Tool(this.stand, h.weapon, { hand: h.k > 0 ? 'R' : 'L', worn: h.place === 'back' ? 'back' : 'belt', place: h, colors: { color: h.entry.color, accent: h.entry.accent } });
    if (h.entry.empty) tool.hide(-1e6);
    (this.tools[i] ??= []).push({ from: -Infinity, tool });
    return tool;
  }
  /** For the pose: what is out, and how each scabbard hangs. */
  states(t: number): GearState[] {
    return this.holsters.map((h, i) => {
      const tool = this.at(i, t);
      return tool ? tool.coverState(t) : { out: !!h.entry.empty, slide: 0, still: 0 };
    });
  }
  /** Called at the end of every pose: hands that hold something close round it, and a hanging arm goes round what hangs beside it. */
  after(p: Pose, t: number, free: (s: Side) => boolean): void {
    const states = this.states(t);
    for (const s of ['L', 'R'] as const) if (free(s)) this.round(s === 'L' ? p.armL : p.armR, s, p, states);
    for (const fn of this.stand.after) fn(p, t);
  }
  private round(arm: Pose['armL'], side: Side, p: Pose, states: GearState[]): void {
    const F = torsoFrame(p);
    const out = mul(F.x, side === 'L' ? 1 : -1);
    const things = this.holsters.flatMap((h, i) => (h.place === 'back' || h.place === 'low back' || h.place === 'boot' || states[i].still > 0.98 ? [] : [{ h, s: spotOf(h, p, states[i], floorOf(p)), w: 1 - states[i].still }]));
    // The elbow and the hand move outward together until the whole curve of the arm is free.
    for (let n = 0; n < 3 && things.length; n++) {
      let go = 0;
      const path = limbPath(arm);
      for (const { h, s, w } of things) {
        const pouch = coverOf(h.weapon) === 'pouch';
        const need = (coverOf(h.weapon) === 'sheath' ? 0.038 : 0.05) * w;
        for (let i = 6; i < path.length; i++) {
          const t = i / (path.length - 1);
          const q = path[i];
          const c = add(s.at, mul(s.y, clamp(dot(sub(q, s.at), s.y), pouch ? 0 : -h.weapon.end, pouch ? 0.001 : h.weapon.long)));
          const v = sub(q, c);
          const beside = dot(v, out);
          const off = Math.hypot(...sub(v, mul(out, beside)));
          if (off >= need) continue;
          const far = Math.sqrt(need * need - off * off) - beside;
          if (far > 0 && far < 0.16) go = Math.max(go, far / Math.max(0.45, 1 - (1 - t) ** 2 + 0.4 * t * (1 - t)));
        }
      }
      if (go < 0.001) break;
      arm.mid = add(arm.mid, mul(out, go)); arm.end = add(arm.end, mul(out, go));
    }
  }
  /** Things that left the body for good, such as thrown stars. */
  readonly loose: Tool[] = [];
  /** Where something hangs on a frame, asked with the trunk alone. */
  spot(i: number, t: number): Vec3 { const h = this.holsters[i]; const p = trunk(this.actor, t); return spotOf(h, p, undefined, this.actor.groundAt(p.hips[0], p.hips[2])).at; }
  stars(target: Vec3 | ((n: number) => Vec3), t: number, o?: Parameters<typeof throwStars>[5]): StarThrow[] { return throwStars(this.actor, this, this.stand, target, t, o); }
  /** What is in the hands, in the air or in a wall, and has to be drawn on this frame. */
  shown(t: number): Tool[] {
    return [...this.loose.filter((q) => q.whereAt(t).kind !== 'gone'), ...this.tools.flatMap((_, i) => { const tool = this.at(i, t); return tool && tool.owner === this.stand && !tool.takenAt(t) && tool.whereAt(t).kind !== 'worn' && tool.whereAt(t).kind !== 'gone' ? [tool] : []; })];
  }
}
export interface DrawOptions {
  /** Which one, if several are worn: its name or place. */
  weapon?: string | number;
  /** `fast` 9 frames, `normal` 21, `slow` 45. */
  speed?: 'fast' | 'normal' | 'slow';
  /** How it is held afterwards. Default `ready`. */
  hold?: Hold;
  /** Putting away: a short look at the mouth of the scabbard, or the last hand's breadth slowly without looking. Default `look`. */
  as?: 'look' | 'master';
}
const PACE = { fast: [3, 3, 4], normal: [8, 7, 8], slow: [16, 18, 13] } as const;

const trunk = (a: Actor, t: number): Trunk => { const c = a.bodyAt(t); return { hips: c.hips, torsoTop: c.torsoTop, torsoYaw: c.torsoYaw, squash: c.squash, build: a.build }; };
/** Which way the weapon points while it runs. */
export const alongIt = (h: Holster, a: Actor, s: Spot, w: number): Spot => { const p = pathOf(h, a.build); return p.off ? s : runOut(h.weapon, s, p.far * w); };
/** The hand of the scabbard: near its mouth, or lower down when it hangs on the back. */
export const keeps = (h: Holster, s: Spot): Vec3 => add(s.at, mul(s.y, (h.place === 'back' ? 0.42 : 0.115) * Math.min(1, h.weapon.long / 0.8)));

/** Hand to the grip, the blade out along the scabbard, a short arc, and then as `hold` says. Returns the frames of the grab, of the free tip and of the end. */
export function drawIt(a: Actor, t: number, o: DrawOptions = {}): { grab: number; free: number; end: number } {
  const gear = a.wears();
  const i = gear.find(o.weapon);
  const h = gear.holsters[i];
  const tool = gear.own(i, t);
  if (tool.whereAt(t).kind !== 'worn') return { grab: t, free: t, end: t };
  const via = viaOf(h);
  const [n1, n2, last] = PACE[o.speed ?? 'normal'];
  const n3 = Math.round(last * (via?.long ?? 1));
  const [grab, free] = [t + n1, t + n1 + n2];
  const end = free + n3;
  const side = tool.hand;
  const pull: Pull = { grab, free, out: true };
  tool.pulls.push(pull);
  const cover = coverOf(h.weapon);
  const both = cover === 'sheath' && h.place !== 'boot';
  if (h.place === 'boot') { a.pulse('crouch', t, 0.24 * (a.build.hip / 0.67), n1, n2 - 1, n3 + 6).pulse('lean', t, 0.62, n1, n2 - 1, n3 + 6); }
  else if (h.place === 'hip') a.pulse('twist', t, 0.16 * h.k, n1, 1, n2 + n3).pulse('crouch', t, 0.03, n1, n2, n3);
  else if (h.place === 'back') a.pulse('lean', t, 0.07, n1, 2, n2 + n3);
  const place = (q: number) => tool.sheathAt(q);
  const blade = (q: number) => alongIt(h, a, place(q), q <= grab ? 0 : pulled(pull, q));
  // The free hand first, as the list of moves of each hand has to run forward in time.
  if (both) a.hand(other(side), t, (q) => keeps(h, place(q)), { frames: n1, until: free + 1, out: 9 });
  a.hand(side, t, (q) => (q < free ? gripOn(h, a.build, place(q), q <= grab ? 0 : pulled(pull, q), trunk(a, q)) : gripOn(h, a.build, tool.sheathAt(free), 1, trunk(a, free))), { frames: n1 });
  tool.take(grab, side);
  tool.guided.push({ t0: grab, t1: free });
  tool.turn(grab - 0.02, grab - 0.01, blade, 'linear');
  wield(a, tool, free, o.hold ?? 'ready', n3, via);
  return { grab, free, end };
}
/** Between the scabbard and the hold: a blade from the back goes round behind the shoulder and over it, a pole from the back past the side. */
interface Via { hand: { right: number; up: number; forward: number }; ways: Vec3[]; /** How much longer it takes. */ long: number; /** The hand waits behind the back until the pole has turned. */ late?: boolean }
export const viaOf = (h: Holster): Via | null => {
  if (h.place === 'low back') return { hand: { right: 0.44, up: 0.2, forward: 0.02 }, ways: [[0.1, -0.12, -0.98], [0.75, 0.2, -0.6]], long: 1.3 };
  if (h.place !== 'back') return null;
  if (coverOf(h.weapon) === 'sheath') return { hand: { right: 0.56, up: 0.74, forward: -0.08 }, ways: [[-0.1, -0.3, -0.95], [0.3, 0.9, -0.3]], long: 1.7 };
  return { hand: { right: 0.46, up: 0.2, forward: -0.2 }, ways: [[0.34, 0.86, -0.38], [0.36, 0.92, 0.02]], long: 1.9, late: true };
};
/** A way of the body in the world, its edge carried along from the scabbard without a roll. */
export function carriedWay(a: Actor, tool: Tool, list: Vec3[], q0: number, body?: (t: number) => { r: Vec3; f: Vec3 }): (t: number) => { y: Vec3; x: Vec3 } {
  return (t) => {
    const c = body ? null : a.bodyAt(t);
    const own = body?.(t);
    const r = mul(own ? own.r : rightOf(c!.torsoYaw), tool.k); const f = own ? own.f : forwardOf(c!.torsoYaw);
    const s = tool.sheathAt(q0);
    let [y, x] = [s.y, s.x];
    for (const w of list) { const n = norm(add(mul(r, w[0]), add([0, w[1], 0], mul(f, w[2])))); x = carried(x, y, n); y = n; }
    return { y, x };
  };
}
const handAt = (a: Actor, k: number, h: { right: number; up: number; forward: number }) => { const tall = a.build.torso / 0.5; const size = Math.min(1, tall); return { right: h.right * k * size, up: h.up * tall, forward: h.forward * size }; };
function wield(a: Actor, tool: Tool, t: number, hold: Hold, n: number, via: Via | null = null): void {
  const w = HOLDS[hold];
  if (!w) throw new Error(`hold "${hold}" does not exist. Use one of: ${Object.keys(HOLDS).join(', ')}`);
  const small = tool.weapon.as === 'dagger' || tool.weapon.long < 0.25;
  let from = t;
  if (via) {
    from = t + n * 0.55;
    a.hand(tool.hand, t, handAt(a, tool.k, via.hand), { frames: n * 0.5, ease: via.late ? 'in' : 'out' });
    tool.turn(t, t + n * 0.28, carriedWay(a, tool, via.ways.slice(0, 1), t), via.late ? 'inOut' : 'in').turn(t + n * 0.28, from, carriedWay(a, tool, via.ways, t), 'linear');
  }
  const N = t + n - from;
  if (w.hand) a.hand(tool.hand, from, handAt(a, tool.k, w.hand), { frames: N, ease: 'inOut' });
  else a.releaseHand(tool.hand, from, N);
  // First the point goes where it belongs, then the edge turns: both at once would throw the tip about.
  tool.turn(from, t + n * 0.9, carriedWay(a, tool, [...(via?.ways ?? []), w.way.y], t), 'inOut').turn(from + N * 0.45, t + n + 3, w.way, 'inOut');
  tool.both(from + N * 0.5, t + n + 4, w.both && !small && tool.weapon.grip2 !== undefined ? 1 : 0);
}
/** Another way to hold what is drawn already. */
export function holdIt(a: Actor, t: number, hold: Hold, o: { weapon?: string | number; frames?: number } = {}): number {
  const gear = a.wears();
  const tool = gear.own(gear.find(o.weapon), t);
  tool.giveBack(t);
  if (tool.whereAt(t).kind === 'hand') wield(a, tool, t, hold, o.frames ?? 9);
  return t + (o.frames ?? 9);
}
/** The same way back. Returns the frames when the tip finds the mouth, when it is in, and when the hands are free. */
export function putBack(a: Actor, t: number, o: DrawOptions = {}): { found: number; in: number; end: number } {
  const gear = a.wears();
  const i = gear.find(o.weapon);
  const h = gear.holsters[i];
  const tool = gear.own(i, t);
  if (tool.whereAt(t).kind !== 'hand') return { found: t, in: t, end: t };
  // The one who has just shot with it gives it back to the hand.
  tool.giveBack(t);
  const speed = o.speed ?? 'normal';
  const master = o.as === 'master';
  const via = viaOf(h);
  const found = t + Math.round({ fast: 7, normal: 13, slow: 20 }[speed] * (via ? 1.35 : 1));
  const inn = found + (master ? { fast: 16, normal: 30, slow: 44 } : { fast: 5, normal: 11, slow: 22 })[speed];
  const side = tool.hand;
  const pull: Pull = { grab: found, free: inn, out: false, slow: master };
  tool.both(t, t + 4, 0);
  tool.pulls.push(pull);
  tool.guided.push({ t0: found, t1: inn });
  const place = (q: number) => tool.sheathAt(q);
  const blade = (q: number) => alongIt(h, a, place(q), q <= found ? 1 : pulled(pull, q));
  if (coverOf(h.weapon) === 'sheath' && h.place !== 'boot') a.hand(other(side), t, (q) => keeps(h, place(q)), { frames: found - t - 2, until: inn + 2, out: 10 });
  if (h.place === 'boot') a.pulse('crouch', t, 0.24 * (a.build.hip / 0.67), found - t, inn - found, 12).pulse('lean', t, 0.62, found - t, inn - found, 12);
  const F = found - t;
  const turn = via ? t + Math.round(F * 0.5) : t;
  if (via) a.hand(side, t, handAt(a, tool.k, via.hand), { frames: turn - t, ease: 'in' });
  a.hand(side, turn, (q) => gripOn(h, a.build, place(q), q <= found ? 1 : pulled(pull, q), trunk(a, q)), { frames: found - turn, until: inn + 1, out: 10, ease: via ? 'out' : 'inOut' });
  if (via) tool.turn(t, turn, carriedWay(a, tool, via.ways, found), 'in').turn(turn, t + F * 0.76, carriedWay(a, tool, via.ways.slice(0, 1), found), 'linear').turn(t + F * 0.76, found, blade, 'out');
  else tool.turn(t, t + F * 0.75, blade, 'inOut');
  tool.sheathe(inn);
  if (!master && h.place !== 'back' && h.place !== 'low back') a.pulse('headPitch', t + 2, 0.26, 7, Math.max(1, inn - t - 12), 7).pulse('headYaw', t + 2, h.place === 'thigh' ? -0.35 * h.k : 0.35 * h.k, 7, Math.max(1, inn - t - 12), 7);
  if (master) a.pulse('headPitch', inn - 4, 0.1, 6, 6, 9);
  return { found, in: inn, end: inn + 11 };
}
