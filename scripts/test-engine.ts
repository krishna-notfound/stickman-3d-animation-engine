/** Movement checks. Run with `npm test`. Each check measures a rule the engine promises to keep. */
import { BUILDS, character, extra } from '../src/engine/cast.ts';
import { actor, FACE, GAITS, toolAngle, type FootPose, type Pose, type WalkStyle } from '../src/engine/actor.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
};
const mm = (m: number) => `${(m * 1000).toFixed(1)} mm`;
const joints = (p: Pose): Vec3[] => [p.hips, p.torsoTop, p.headCenter, p.armL.mid, p.armL.end, p.armR.mid, p.armR.end, p.legL.mid, p.legL.end, p.legR.mid, p.legR.end];

for (const style of Object.keys(GAITS) as WalkStyle[]) {
  const a = actor({ at: [-2, 0], facing: FACE.right });
  const end = a.walkTo([1.2, 0.5], 10, { style });
  let slide = 0;
  let gap = 0;
  let jump = 0;
  let lo = 9;
  let hi = 0;
  for (let f = 0; f <= end + 20; f++) {
    const p = a.pose(f);
    const q = a.pose(f + 1);
    for (const k of ['footL', 'footR'] as const) {
      const u: FootPose = p[k];
      const v: FootPose = q[k];
      // A planted foot pivots on its heel or toe, so the more stable of the two must not move.
      if (u.planted && v.planted) slide = Math.max(slide, Math.min(dist(u.ankle, v.ankle), dist(u.toe, v.toe)));
    }
    gap = Math.max(gap, dist(p.legL.end, p.footL.ankle), dist(p.legR.end, p.footR.ankle));
    const A = joints(p);
    joints(q).forEach((j, i) => (jump = Math.max(jump, dist(A[i], j))));
    if (f > 30 && f < end - 20) {
      lo = Math.min(lo, p.hips[1]);
      hi = Math.max(hi, p.hips[1]);
    }
  }
  const p = a.pose(end + 20);
  check(`${style}: planted feet do not slide`, slide < 0.0005, `worst ${mm(slide)}`);
  check(`${style}: legs reach the feet`, gap < 0.002, `worst gap ${mm(gap)}`);
  check(`${style}: no sudden jumps`, jump < (style === 'run' ? 0.45 : 0.26), `fastest joint ${mm(jump)} per frame`);
  check(`${style}: arrives`, dist(p.root, [1.2, 0, 0.5]) < 0.01, `off by ${mm(dist(p.root, [1.2, 0, 0.5]))}, body rises ${mm(hi - lo)}`);
}

{
  const coin: Vec3 = [1, 0.03, 0];
  const a = actor({ at: [-1, 0], facing: FACE.right });
  const there = a.walkTo(a.standNear(coin, 0), 0);
  const g = a.pickUp(coin, there + 6);
  const miss = dist(a.handPoint(g.grab, g.side), coin);
  check('pickUp: hand touches an object on the floor', miss < 0.005, `misses by ${mm(miss)}`);
}
{
  const nail: Vec3 = [0.5, 1.15, 0.05];
  const a = actor({ at: [0, 0], facing: FACE.right });
  const s = a.strike(nail, 10);
  const miss = dist(a.handPoint(s.hit, 'L'), nail) < dist(a.handPoint(s.hit, 'R'), nail) ? dist(a.handPoint(s.hit, 'L'), nail) : dist(a.handPoint(s.hit, 'R'), nail);
  check('strike: lands on the exact frame', miss < 0.005, `misses by ${mm(miss)}`);
}
{
  const a = actor({ at: [0, 0] });
  a.turnTo(FACE.right, 10);
  let slide = 0;
  for (let f = 0; f < 40; f++) for (const k of ['footL', 'footR'] as const) {
    const u = a.pose(f)[k];
    const v = a.pose(f + 1)[k];
    if (u.planted && v.planted) slide = Math.max(slide, Math.min(dist(u.ankle, v.ankle), dist(u.toe, v.toe)));
  }
  check('turnTo: feet step instead of sliding', slide < 0.0005, `worst ${mm(slide)}`);
}
{
  const make = () => {
    const a = actor({ at: [-1, 0], facing: FACE.right, seed: 4 });
    a.talk(5, 60);
    a.lookAt([0, 1, 2], 20);
    a.walkTo([1, 0], 10);
    return a;
  };
  const x = make();
  const y = make();
  const order = [50, 3, 77, 21, 40];
  const first = order.map((f) => JSON.stringify(x.pose(f)));
  const same = [...order].reverse().map((f) => JSON.stringify(y.pose(f))).reverse();
  check('frames can render in any order', first.every((s, i) => s === same[i]), `${order.length} frames compared`);
}

{
  const nail: Vec3 = [0.65, 1.0, 0];
  const a = actor({ at: [0, 0], facing: FACE.right });
  const s = a.strike(nail, 10, { tool: 0.3 });
  const h = a.handPoint(s.hit, s.side);
  const lean = toolAngle(s, s.hit);
  const tip: Vec3 = [h[0] + Math.sin(lean) * 0.3, h[1] + Math.cos(lean) * 0.3, h[2]];
  check('strike with a tool: the tip lands on the target', dist(tip, nail) < 0.01, `misses by ${mm(dist(tip, nail))}`);
}
for (const [name, build] of Object.entries(BUILDS)) {
  const a = actor({ at: [-1, 0], facing: FACE.right, build });
  const coin: Vec3 = [0.6, 0.03, 0];
  const g = a.pickUp(coin, a.walkTo(a.standNear(coin, 0, 0.3), 0) + 4);
  const miss = dist(a.handPoint(g.grab, g.side), coin);
  check(`build "${name}" can walk and pick up from the floor`, miss < 0.01, `misses by ${mm(miss)}`);
}
{
  const a = actor({ at: [-0.5, 0], facing: FACE.cameraRight });
  const b = actor({ at: [0.5, 0], facing: FACE.cameraLeft });
  const g = a.give(b, 10);
  const miss = dist(a.handPoint(g.take, g.from), b.handPoint(g.take, g.side));
  check('give: both hands meet on the take frame', miss < 0.01, `${mm(miss)} apart`);
  let message = '';
  try {
    character({ outfit: { style: 'tuxedo' as never, color: 'red' } });
  } catch (e) {
    message = (e as Error).message;
  }
  check('character maker explains mistakes', message.includes('Use one of') && message.includes('six-digit'), message.split('\n')[1] ?? 'no error');
  const looks = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(extra(i))));
  check('background people all look different', looks.size === 40, `${looks.size} of 40 unique`);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
