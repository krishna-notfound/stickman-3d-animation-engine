/** Strips of somebody dragged by a rope, and their numbers: node scripts/drag-strip.ts [belly|slide|skis|run] */
import { actor, FACE, type Pose } from '../src/engine/actor.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { runaway } from '../src/engine/animals/together.ts';
import type { DragWay } from '../src/engine/drag.ts';
import { span, strip } from './strip.ts';
const way = (process.argv[2] ?? 'belly') as DragWay;
const who = actor({ at: [-2.2, 0], facing: FACE.right });
const ox = animal('ox', { at: [0, 0], facing: FACE.right, wear: ['halter'] });
const d = runaway(who, ox as never, 0, { to: [24, 0], way });
console.log(way, JSON.stringify({ bolt: d.bolt, tight: d.tight, skis: d.skis, down: d.down, letGo: d.letGo, still: d.still, end: d.end, long: d.long }), 'steps', d.steps.length, 'slides', d.slides.length, 'hits', d.hits.map((h) => h.frame).join());
const parts = ['hips', 'headCenter', 'armL', 'armR', 'legL', 'legR'] as const;
const at = (p: Pose, k: (typeof parts)[number]): Vec3 => (k === 'hips' || k === 'headCenter' ? p[k] : p[k].end);
const worst: Record<string, [number, number]> = {};
let [low, arm, rope] = [[Infinity, 0], [0, 0], [0, 0]];
for (let f = 1; f < d.end + 20; f++) {
  const [a, b, c] = [who.pose(f - 1), who.pose(f), who.pose(f + 1)];
  for (const k of parts) { const j = Math.hypot(...[0, 1, 2].map((i) => at(c, k)[i] - 2 * at(b, k)[i] + at(a, k)[i])); if (j > (worst[k]?.[0] ?? 0)) worst[k] = [Number(j.toFixed(3)), f]; }
  const y = Math.min(b.hips[1] - 0.1, b.torsoTop[1] - 0.06, b.footL.ankle[1], b.footR.ankle[1], b.footL.toe[1], b.footR.toe[1], b.headCenter[1] - b.build.head * 0.95, b.armL.end[1] - 0.03, b.armR.end[1] - 0.03);
  if (y < low[0]) low = [y, f];
  if (f > d.tight + 6 && f < d.letGo) { const l = Math.max(dist(b.armL.a, b.armL.end), dist(b.armR.a, b.armR.end)) / (2 * b.build.arm); if (l > arm[0]) arm = [l, f]; const r = d.rope(f).slice(0, 18); const n = r.slice(1).reduce((s, p, i) => s + dist(p, r[i]), 0); if (Math.abs(n - d.long) > Math.abs(rope[0])) rope = [n - d.long, f]; }
}
console.log('jerk (m, frame)', JSON.stringify(worst), 'lowest', low, 'arm', arm, 'rope off', rope);
const fr = [...span(0, d.bolt, 18), ...span(d.tight, d.tight + 27, 3), ...span(d.skis, d.skis + 20, 5), ...span(Number.isFinite(d.down) ? d.down - 12 : d.skis + 25, (Number.isFinite(d.down) ? d.down : d.skis + 25) + 12, 3), ...span((Number.isFinite(d.down) ? d.down : d.skis) + 20, d.end + 8, 9)];
if (process.argv[3] === 'draw') strip(`out/drag-${way}.jpg`, [who], fr.map(Math.round), { cell: [190, 170], cols: 10, span: 2.6, lines: (f) => { const r = d.rope(f); return r.slice(1).map((p, i) => ({ a: r[i], b: p, color: [150, 110, 60] as [number, number, number], r: 0.01 })); } });
