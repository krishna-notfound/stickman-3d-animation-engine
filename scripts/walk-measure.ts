/** Measures walks against how people walk: `node --disable-warning=ExperimentalWarning scripts/walk-measure.ts [style ...]`. test-walk.ts holds the limits. */
import { actor, GAITS, type Actor, type Pose, type WalkStyle } from '../src/engine/actor.ts';
import { dist, dot, forwardOf, sub, wrapPi, type Vec3 } from '../src/engine/math.ts';

export interface Measured { elbow: number; hand: number; behind: number; before: number; knee: number; foot: number; bob: number; side: number; turn: number; head: number; both: number; none: number; slide: number; sink: number; jump: number; stretch: number }
const bent = (a: Vec3, m: Vec3, b: Vec3) => { const [u, v] = [sub(m, a), sub(b, m)]; return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (dist(a, m) * dist(m, b))))) * 180) / Math.PI; };
const deg = (r: number) => (r * 180) / Math.PI;
/** What a body does between two frames of a steady walk. Angles in degrees, lengths in metres; heights of hand and foot as part of the way from the ground to the shoulder. */
export function measure(a: Actor, from: number, to: number): Measured {
  const all: Pose[] = []; for (let f = from; f <= to; f++) all.push(a.pose(f));
  const most = (v: (p: Pose, i: number) => number) => Math.max(...all.map(v));
  const least = (v: (p: Pose, i: number) => number) => Math.min(...all.map(v));
  const floor = (p: Pose) => p.root[1];
  const reach = (p: Pose, s: 'L' | 'R') => dot(sub(p[`arm${s}`].end, p[`arm${s}`].a), forwardOf(p.yaw));
  const line = (p: Pose) => dot(sub(p.hips, p.root), [-Math.cos(p.yaw), 0, Math.sin(p.yaw)]);
  let [slide, jump, both, none] = [0, 0, 0, 0];
  all.forEach((p, i) => {
    if (p.footL.planted && p.footR.planted) both++; else if (!p.footL.planted && !p.footR.planted) none++;
    const q = all[i + 1]; if (!q) return;
    for (const k of ['footL', 'footR'] as const) if (p[k].planted && q[k].planted) slide = Math.max(slide, Math.min(dist(p[k].ankle, q[k].ankle), dist(p[k].toe, q[k].toe)));
    for (const k of ['armL', 'armR'] as const) jump = Math.max(jump, dist(sub(p[k].end, p.hips), sub(q[k].end, q.hips)));
  });
  return {
    elbow: most((p) => Math.max(bent(p.armL.a, p.armL.mid, p.armL.end), bent(p.armR.a, p.armR.mid, p.armR.end))),
    hand: most((p) => Math.max((p.armL.end[1] - floor(p)) / (p.armL.a[1] - floor(p)), (p.armR.end[1] - floor(p)) / (p.armR.a[1] - floor(p)))),
    before: most((p) => Math.max(reach(p, 'L'), reach(p, 'R'))), behind: -least((p) => Math.min(reach(p, 'L'), reach(p, 'R'))),
    knee: most((p) => Math.max(bent(p.legL.a, p.legL.mid, p.legL.end), bent(p.legR.a, p.legR.mid, p.legR.end))),
    foot: most((p) => Math.max(p.footL.ankle[1], p.footR.ankle[1]) - floor(p)), bob: most((p) => p.hips[1] - floor(p)) - least((p) => p.hips[1] - floor(p)),
    side: most(line) - least(line), turn: deg(most((p) => wrapPi(p.torsoYaw - p.yaw)) - least((p) => wrapPi(p.torsoYaw - p.yaw))),
    head: deg(most((p) => wrapPi(p.headYaw - p.yaw)) - least((p) => wrapPi(p.headYaw - p.yaw))),
    both: both / all.length, none: none / all.length, slide, jump, sink: -least((p) => Math.min(p.footL.toe[1] - (p.footL.floor ?? 0), p.footR.toe[1] - (p.footR.floor ?? 0), p.footL.ankle[1] - (p.footL.floor ?? 0), p.footR.ankle[1] - (p.footR.floor ?? 0))),
    stretch: most((p) => Math.max(...[p.legL, p.legR].map((l) => (dist(l.a, l.mid) + dist(l.mid, l.end)) / (2 * a.build.leg)))),
  };
}
if (process.argv[1]?.endsWith('walk-measure.ts')) {
  const styles = process.argv.slice(2); const rows: Record<string, Record<string, string>> = {};
  for (const style of styles.length ? styles : Object.keys(GAITS)) {
    const a = actor({ at: [0, 0], facing: Math.PI / 2 }); a.walkTo([12, 0], 0, { style: style as WalkStyle }); const F = GAITS[style].frames;
    rows[style] = Object.fromEntries(Object.entries(measure(a, Math.round(F * 4), Math.round(F * 8))).map(([k, v]) => [k, v.toFixed(Math.abs(v) >= 10 ? 0 : 3)]));
  }
  console.table(rows);
}
