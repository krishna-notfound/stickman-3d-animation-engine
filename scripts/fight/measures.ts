/** What can be counted in a written fight. Shared by the test and by whoever tunes the levels. */
import { FACE, type Pose } from '../../src/engine/actor.ts';
import { measure } from '../../src/engine/fight/check.ts';
import { lerp3, type Vec3 } from '../../src/engine/math.ts';
import { answerOf, moveOf } from '../../src/engine/fight/moves.ts';
import { fight, type Fight, type FightOptions } from '../../src/engine/fight/script.ts';
import { clearance } from '../../src/engine/fight/skill/manner.ts';
import { role, type RoleName } from '../../src/engine/presets/roles.ts';

export const pair = (x: RoleName = 'athlete', y: RoleName = 'thief', gap = 1.1) => [role(x, { at: [-gap, 0], facing: FACE.right, seed: 1 }), role(y, { at: [gap, 0], facing: FACE.left, seed: 2 })] as const;
export const bout = (o: Partial<FightOptions>, who: [RoleName, RoleName] = ['athlete', 'thief']): Fight => { const [a, b] = pair(...who); return fight(a, b, { from: 8, seconds: 12, ...o }); };
export interface Counted { blows: number; taken: number; stopped: number; evaded: number; missed: number; wind: number; metres: number; room: number }
/** For one of the two: his own blows, and what he did with those of the other one. */
export function count(f: Fight, name: 'a' | 'b'): Counted {
  const me = name === 'a' ? f.a : f.b; const foe = name === 'a' ? f.b : f.a;
  const c: Counted = { blows: 0, taken: 0, stopped: 0, evaded: 0, missed: 0, wind: 0, metres: 0, room: 0 }; const rooms: number[] = []; const ways: number[] = []; let runs = 0;
  for (const q of f.beats) {
    if (!q.move || q.hit === undefined || !q.answer) continue; const m = moveOf(q.move); const a = answerOf(q.answer);
    if (q.by === name) { c.blows++; const run = m.runUp ? 1 : 0; runs += run; if (!run) c.wind += (q.hit - q.frame) / m.frames.wind; // a run up to him is a way and no wind-up
      if (['wide', 'short'].includes(a.name)) c.missed++; continue; }
    if (['wide', 'short'].includes(a.name)) continue;
    if (!a.avoids) c.taken++; else if (a.kind) c.stopped++; else { c.evaded++; if (!m.with && !m.holds && !m.start) { rooms.push(clearance(foe, me, q.hit, m)); const [p, r] = [me.headAt(q.hit - 8), me.headAt(q.hit)]; ways.push(Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2])); } }
  }
  const mean = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
  c.wind /= Math.max(1, c.blows - runs); c.metres = mean(ways); c.room = mean(rooms); return c;
}
export interface Shape { seconds: number; blows: number; streak: number; twice: number; leads: number; stills: number; before: number; spread: number; rules: Set<string> }
/** The rhythm of a fight: rows of one attacker, repeated pairs, changes of the lead, still moments. */
export function shape(f: Fight): Shape {
  const hits = f.beats.filter((q) => q.hit !== undefined && q.move).sort((x, y) => x.hit! - y.hit!);
  let streak = 0; let run = 0; let last = ''; for (const q of hits) { run = q.by === last ? run + 1 : 1; last = q.by; streak = Math.max(streak, run); }
  const seen = new Map<string, number>(); for (const q of hits) { const k = `${q.by} ${q.move} ${q.answer}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
  // The lead: what has landed lately. Older blows fade, and it has to be held for a moment.
  const lands = hits.filter((q) => !answerOf(q.answer!).avoids); let leads = 0; let who = ''; let sum = 0; let at = 0;
  for (const q of lands) { sum = sum * Math.exp(-(q.hit! - at) / 90) + (q.by === 'a' ? 1 : -1) * (q.power ?? 0.5); at = q.hit!; const now = sum > 0.12 ? 'a' : sum < -0.12 ? 'b' : who; if (who && now !== who) leads++; who = now; }
  const gaps = hits.slice(1).map((q, i) => q.hit! - hits[i].hit!); const stills = gaps.filter((g) => g >= 28).length;
  return { seconds: f.end / 30, blows: hits.length, streak, twice: Math.max(0, ...seen.values()), leads, stills, before: gaps[gaps.length - 1] ?? 0, spread: gaps.length ? Math.max(...gaps) / Math.max(1, Math.min(...gaps)) : 0, rules: new Set(f.why.map((w) => w.rule)) };
}
/** Bodies, hands and feet of the finished fight. Frames in which they hold each other are left out. */
export function bodies(f: Fight) {
  const held = f.beats.filter((q) => (q.move && moveOf(q.move).holds) || ['catch', 'leads past', 'taken down'].includes(q.answer ?? '') || !!(q.answer && answerOf(q.answer).holdsBoth) || q.move === 'bind');
  return measure(f.a, f.b, f.hits, 16, f.end, (t) => held.some((q) => t >= (q.hit ?? q.frame) - 14 && t <= q.end + 8));
}
/** What the viewer sees of somebody from the side: points along the edge of head and trunk and along every limb, from the middle of the hips. A child is measured as large as everybody. */
export function outline(p: Pose): [number, number][] {
  const out: number[][] = []; const b = p.build; const d = [p.torsoTop[0] - p.hips[0], p.torsoTop[1] - p.hips[1]]; const long = Math.hypot(d[0], d[1]) || 1;
  for (let i = 0; i < 40; i++) out.push([p.headCenter[0] + b.head * Math.cos((i * Math.PI) / 20), p.headCenter[1] + b.head * Math.sin((i * Math.PI) / 20)]);
  for (let u = 0; u < 1.01; u += 0.06) for (const s of [-1, 1]) { const w = (s * (b.waist * 0.8 * (1 - u) + b.chest * u)) / long; out.push([p.hips[0] + d[0] * u - d[1] * w, p.hips[1] + d[1] * u + d[0] * w]); }
  for (const l of [p.armL, p.armR, p.legL, p.legR]) { const c = lerp3(l.mid, lerp3(l.a, l.end, 0.5), -0.4); for (let t = 0; t < 1.01; t += 0.05) out.push([0, 1].map((i) => l.a[i] * (1 - t) ** 2 + c[i] * 2 * t * (1 - t) + l.end[i] * t * t)); }
  for (const f of [p.footL, p.footR]) for (const u of [0, 0.5, 1]) out.push(lerp3(f.ankle, f.toe, u) as Vec3);
  const k = 0.67 / b.hip; return out.map((q) => [(q[0] - p.hips[0]) * k, q[1] * k]);
}
/** Share of two outlines that lies where the other one has nothing within 7 cm: 0 is the same picture, a quarter is seen at first glance. */
export function elsewhere(a: [number, number][], b: [number, number][]): number {
  const one = (x: [number, number][], y: [number, number][]) => x.filter((q) => y.every((r) => Math.hypot(q[0] - r[0], q[1] - r[1]) > 0.07)).length / x.length;
  return (one(a, b) + one(b, a)) / 2;
}
