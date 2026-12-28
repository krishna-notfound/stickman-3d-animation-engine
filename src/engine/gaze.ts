/**
 * What matters in a scene on a frame, so that whoever watches can look at it. Nobody has to say it: a fight counts most, then
 * somebody who comes in, then who speaks, then who does something big. Only geometry, no drawing; it runs in Node too.
 * `src/crowd/watch.ts` turns it into eyes, heads and shoulders. Orders of a scene always win over what is found here.
 */
import type { Actor } from './actor.ts';
import { occasionsOf } from './reaction.ts';
import { add, clamp, lerp3, mul, ramp, type Vec3 } from './math.ts';

interface Blow { frame: number; at: Vec3; power: number; kind: string; by?: string; on?: string; missed?: boolean }
interface Step { frame: number; end: number; hit?: number; by: string }
/** One fight as those see it who stand around. `fight()` and `mob()` note it; a scene can note its own. */
export interface Bout {
  from: number; end: number; /** The two, or the hero and then all the others. */ who: Actor[]; names: string[]; hits: Blow[]; beats: Step[];
  /** Frame of the blow that decides it, and when the loser lies. */ decided?: number; landed?: number; winner?: Actor; fallen?: Actor;
}
const bouts = new WeakMap<Actor, Bout[]>();
/** Says that these people fight, so that others look there by themselves. */
export function noteBout(b: Bout): Bout { for (const a of b.who) bouts.set(a, [...(bouts.get(a) ?? []).filter((q) => q.from !== b.from || q.who[1] !== b.who[1]), b]); return b; }
export const boutsOf = (actors: Iterable<Actor>): Bout[] => [...new Set([...actors].flatMap((a) => bouts.get(a) ?? []))].sort((a, b) => a.from - b.from);
/** When it was decided, out of the blows: the last one that landed on the loser, and where the loser met the ground. */
export function decision(hits: Blow[], loser: string): { decided: number; landed: number } | null {
  const on = hits.filter((h) => h.on === loser && !h.missed); const fell = on.filter((h) => h.kind === 'fall').at(-1); const hit = on.filter((h) => !['fall', 'block', 'clash'].includes(h.kind) && h.frame <= (fell?.frame ?? Infinity)).at(-1);
  const decided = hit?.frame ?? (fell ? fell.frame - 14 : undefined); return decided === undefined ? null : { decided, landed: Math.max(decided, fell?.frame ?? decided + 20) };
}

/** Something worth looking at. `at(f, own)`: where it is; `own` is 0 to 1, a number of the watcher, so that not everybody looks at the same button. */
export interface Matter { why: 'event' | 'fight' | 'entrance' | 'speech' | 'deed' | 'walk'; from: number; until: number; rank: number; at: (f: number, own: number) => Vec3; who: Actor[]; name: string; bout?: Bout }

/** Heads are asked for by everybody around, so each place is worked out once for a frame. */
const heads = new WeakMap<Actor, Map<number, Vec3>>();
const headAt = (a: Actor, f: number): Vec3 => { let m = heads.get(a); if (!m) heads.set(a, (m = new Map())); let p = m.get(f); if (!p) { if (m.size > 2000) m.clear(); m.set(f, (p = a.headPoint(f))); } return p; };

/** The fight: both of them, a little more the one who strikes; the blow itself; then the one who fell, then the winner. */
function fightPoint(b: Bout, f: number, own: number): Vec3 {
  let p: Vec3;
  if (b.who.length === 2) {
    let acts = 0; for (const q of b.beats) acts += (q.by === b.names[0] ? -1 : 1) * ramp(f, q.frame - 2, q.frame + 7) * (1 - ramp(f, q.hit ?? q.end, (q.hit ?? q.end) + 10));
    p = lerp3(headAt(b.who[0], f), headAt(b.who[1], f), 0.5 + 0.2 * clamp(acts, -1, 1) + (own - 0.5) * 0.2);
  } else p = headAt(b.who[0], f);
  for (const h of b.hits) if (h.kind !== 'fall' && h.power > 0.25 && f > h.frame - 6 && f < h.frame + 15) p = lerp3(p, b.who[0].world(h.at, f), 0.85 * ramp(f, h.frame - 6, h.frame - 1) * (1 - ramp(f, h.frame + 5, h.frame + 15)));
  if (b.fallen && b.decided !== undefined && f > b.decided + 3) {
    p = lerp3(p, headAt(b.fallen, f), ramp(f, b.decided + 3, b.decided + 13));
    // Later they look up to the winner, one after the other. Some stay with the one on the ground.
    const up = (b.landed ?? b.decided) + 26 + own * 40; if (b.winner && own < 0.65) p = lerp3(p, headAt(b.winner, f), ramp(f, up, up + 11));
  }
  return p;
}
const BIG = new Set(['jump', 'fallOver', 'strike', 'throwAt', 'startle', 'fly', 'powerUp', 'powerDown', 'laugh', 'cry', 'dance', 'highFive', 'climb']);

/** Everything that matters in one scene. */
export class Attention {
  readonly actors: Record<string, Actor>; private found: Matter[] | null = null; private shown?: (name: string, f: number) => boolean;
  constructor(actors: Record<string, Actor> = {}, shown?: (name: string, f: number) => boolean) { this.actors = actors; this.shown = shown; for (const a of Object.values(actors)) heads.delete(a); }
  get matters(): Matter[] {
    if (this.found) return this.found; const out: Matter[] = []; const list = Object.entries(this.actors).filter(([, a]) => !a.background); const nameOf = (a: Actor) => list.find(([, b]) => b === a)?.[0] ?? '?';
    const all = boutsOf(Object.values(this.actors)); const busy = (a: Actor, t: number) => all.some((b) => b.who.includes(a) && t > b.from - 5 && t < b.end);
    for (const b of all) {
      const name = b.who.length === 2 ? `the fight of ${nameOf(b.who[0])} and ${nameOf(b.who[1])}` : `the fight of ${nameOf(b.who[0])} against ${b.who.length - 1}`; const m = { why: 'fight' as const, at: (f: number, own: number) => fightPoint(b, f, own), who: b.who, name, bout: b };
      // Everybody feels a moment before that it begins; and what happened stays the most important thing for a while, until something new comes.
      const over = b.landed !== undefined ? b.landed + 75 : b.end + 20; out.push({ ...m, from: b.from <= 60 ? -Infinity : b.from - 45, until: over, rank: 6 }, { ...m, from: over, until: Infinity, rank: 1 });
    }
    for (const [name, a] of list) {
      const at = (f: number) => headAt(a, f); const one = { at, who: [a], name };
      for (const e of a.log) {
        if (busy(a, e.t)) continue;
        if (e.kind === 'talk') out.push({ ...one, why: 'speech', from: e.t - 3, until: e.until + 12, rank: 3 });
        else if (BIG.has(e.kind)) out.push({ ...one, why: 'deed', from: e.t, until: Math.min(e.until + 12, e.t + 100), rank: 2 });
        else if (e.kind === 'walk') {
          const [p, q] = [a.rootAt(e.t), a.rootAt(e.until)]; const long = Math.hypot(q[0] - p[0], q[2] - p[2]); if (long < 1.5) continue;
          // Who comes nearer to the others is new here; who only crosses the place is worth a look while nothing else happens.
          const others = list.filter(([, b]) => b !== a).map(([, b]) => b.rootAt(e.t)); const near = (v: Vec3) => Math.min(...others.map((o) => Math.hypot(o[0] - v[0], o[2] - v[2])));
          const comes = !others.length || near(q) < near(p) - 1; if (comes) out.push({ ...one, why: 'entrance', from: e.t, until: Math.min(e.until + 10, e.t + 60), rank: 4 }); out.push({ ...one, why: 'walk', from: e.t, until: e.until + 10, rank: 1.5 });
        }
      }
    }
    // Something happened that people of this scene answered: whoever stands around looks there too.
    for (const { e, place } of occasionsOf(Object.values(this.actors))) out.push({ why: 'event', from: e.at + 2, until: e.at + (e.long ?? 110), rank: 4.5 + (e.strength ?? 0.6) * 2, at: (f) => place(f), who: [], name: `the ${e.kind}` });
    const seen = (m: Matter) => m.who.every((a) => !this.shown || Object.entries(this.actors).every(([n, b]) => b !== a || this.shown!(n, Math.max(0, Math.round(m.from)))));
    return (this.found = out.filter(seen).sort((a, b) => b.rank - a.rank || b.from - a.from));
  }
  /** What matters most on a frame, or null when nothing special happens. */
  top(f: number): Matter | null { return this.matters.find((m) => f >= m.from && f < m.until) ?? null; }
  get bouts(): Bout[] { return [...new Set(this.matters.flatMap((m) => (m.bout ? [m.bout] : [])))]; }
}

/** People made by hand for the background who have nothing to look at watch the fight. `lookAt` of the scene always wins. */
export function watchFights(actors: Record<string, Actor>): void {
  const all = boutsOf(Object.values(actors)); if (!all.length) return; const it = new Attention(actors); const idle = Object.values(actors).filter((a) => a.background && !a.looksAround && !all.some((b) => b.who.includes(a)));
  idle.forEach((a, i) => { const own = ((i * 0.618) % 1 + 1) % 1; const late = Math.round(own * 7); for (const b of all) { const m = it.matters.find((q) => q.bout === b)!; a.lookAt((f) => m.at(Math.round(f) - 1 - late, own), Number.isFinite(m.from) ? m.from + late : -60); } });
}
/** Metres over the ground from a place to somebody who lies, and the way out. */
export function fromBody(p: Vec3, pose: { headCenter: Vec3; hips: Vec3; footL: { ankle: Vec3 }; footR: { ankle: Vec3 } }): { d: number; out: [number, number] } {
  const feet = mul(add(pose.footL.ankle, pose.footR.ankle), 0.5); let best = { d: Infinity, out: [0, 1] as [number, number] };
  for (const [a, b] of [[pose.headCenter, pose.hips], [pose.hips, feet]]) { const [dx, dz] = [b[0] - a[0], b[2] - a[2]]; const u = clamp(((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1); const [x, z] = [p[0] - a[0] - dx * u, p[2] - a[2] - dz * u]; const d = Math.hypot(x, z); if (d < best.d) best = { d, out: d > 1e-3 ? [x / d, z / d] : [0, 1] }; }
  return best;
}
