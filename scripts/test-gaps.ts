/** Checks of people with animals, of clothes on a bent body and of reins. Run: node scripts/test-gaps.ts. Each fails without its repair. */
import { actor, FACE, type Actor } from '../src/engine/actor.ts';
import { dist, dot, forwardOf, norm, sub, wrapPi, type Vec3 } from '../src/engine/math.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { horse } from '../src/engine/animals/kinds/horse.ts';
import { runaway } from '../src/engine/animals/together.ts';
import type { Walker } from '../src/engine/animals/quadruped.ts';
import type { DragWay } from '../src/engine/drag.ts';
import { headFrame } from '../src/engine/rest.ts';
import { bodies, hangOf } from './hang-kit.ts';
import { MOUNTS, reinsOf } from './rein-kit.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  gaps: ${name}: ${detail}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;

// ---------------------------------------------------------------- a. people and animals look at, turn to, point at and walk up to each other
{
  const h = horse({ at: [3, 1], facing: FACE.left });
  h.walkTo([-3, 1.5], 40);
  const to = (use: (a: Actor) => void) => { const a = actor({ seed: 2 }); use(a); return a; };
  const same = (a: Actor, b: Actor, f: number) => { const [p, q] = [a.pose(f), b.pose(f)]; return Math.abs(p.headYaw - q.headYaw) + Math.abs(p.yaw - q.yaw) + dist(p.armR.end, q.armR.end) + dist(p.armL.end, q.armL.end); };
  const head = (f: number) => h.headPoint(f);
  let off = 0;
  for (const f of [20, 60, 140, 200]) {
    off = Math.max(off, same(to((a) => a.lookAt(h, 5)), to((a) => a.lookAt(head, 5)), f), same(to((a) => a.point(h, 5, 300)), to((a) => a.point(head, 5, 300, a.nearSide(head(5), 5))), f));
  }
  check('lookAt and point follow an animal like a person', off < 1e-9, `differs by ${off.toFixed(4)} from its head`);
  const a = actor();
  a.turnToward(h, 0, { open: 0 });
  const way = sub(h.rootAt(0), a.rootAt(0));
  check('turnToward an animal', Math.abs(wrapPi(a.pose(20).yaw - Math.atan2(way[0], way[2]))) < 0.05, `${(a.pose(20).yaw).toFixed(2)} rad`);
  for (const side of [0, Math.PI / 2, 2.4]) {
    const w = actor({ at: [-3, 0] });
    const cow = animal('cow', { at: [1, 0], facing: side });
    const there = w.walkTo(cow, 0);
    const left = dist(w.rootAt(there), cow.rootAt(there)) - cow.roomFor(w.rootAt(there), there);
    check(`walkTo a cow that looks ${side.toFixed(1)}`, there > 20 && left > 0.4 && left < 0.6 && w.problems.length === 0, `stops ${cm(left)} from its body`);
  }
  const dog = animal('dog', { at: [2, 0], facing: FACE.left });
  const boy = actor({ at: [-2, 0], facing: FACE.right });
  dog.lookAt(boy, 0);
  const there = dog.trotTo(boy, 0);
  const d = dog.head(there + 10);
  const gap = dist([d.at[0], 0, d.at[2]], [boy.rootAt(there)[0], 0, boy.rootAt(there)[2]]);
  check('an animal looks at a person and goes up to them', gap > 0.25 && gap < 0.9 && dot(d.dir, norm(sub(boy.headPoint(there), d.at))) > 0.75, `nose ${cm(gap)} before the feet`);
}

// ---------------------------------------------------------------- b. dragged by a rope
for (const way of ['belly', 'slide', 'skis', 'run'] as DragWay[]) {
  const who = actor({ at: [-2.2, 0], facing: FACE.right });
  const ox = animal('ox', { at: [0, 0], facing: FACE.right, wear: ['halter'] }) as Walker;
  const d = runaway(who, ox, 0, { to: [24, 0], way });
  let [low, arm, rope, jump, face, near] = [Infinity, 0, 0, 0, Infinity, Infinity];
  for (let f = 1; f < d.end + 15; f++) {
    const [a, p, c] = [who.pose(f - 1), who.pose(f), who.pose(f + 1)];
    low = Math.min(low, p.hips[1] - 0.1, p.footL.ankle[1], p.footR.ankle[1], p.footL.toe[1], p.footR.toe[1], p.headCenter[1] - p.build.head * 0.95);
    jump = Math.max(jump, Math.hypot(...[0, 1, 2].map((i) => c.hips[i] - 2 * p.hips[i] + a.hips[i])));
    near = Math.min(near, dist([p.headCenter[0], 0, p.headCenter[2]], [ox.rootAt(f)[0], 0, ox.rootAt(f)[2]]));
    if (f > d.tight + 6 && f < d.letGo) {
      arm = Math.max(arm, dist(p.armL.a, p.armL.end) / (2 * p.build.arm), dist(p.armR.a, p.armR.end) / (2 * p.build.arm));
      const r = d.rope(f).slice(0, 18);
      rope = Math.max(rope, Math.abs(r.slice(1).reduce((n, q, i) => n + dist(q, r[i]), 0) - d.long), dist(r[17], p.armL.end) < dist(r[17], p.armR.end) ? dist(r[17], p.armL.end) : dist(r[17], p.armR.end));
      if (f > d.down + 4) face = Math.min(face, headFrame(p.headYaw, p.headPitch, p.headRoll).F[1]);
    }
  }
  check(`dragged, ${way}: the body stays on the ground, nothing jumps`, low > -0.005 && jump < 0.14, `lowest ${cm(low)}, worst change of speed of the hips ${cm(jump)} a frame`);
  check(`dragged, ${way}: the rope keeps its length and stays in the hands, arms stretched`, rope < 0.1 && arm > 0.93 && arm < 1.03, `off by ${cm(rope)}, arms at ${(arm * 100).toFixed(0)} %`);
  check(`dragged, ${way}: stays behind the ox and stands again`, near > 1 && Math.abs(who.pose(d.end + 15).hips[1] - who.build.hip) < 0.06, `nearest ${near.toFixed(2)} m`);
  // Feet that stand do not slide, and every step and groove lies on the ground.
  let slip = 0;
  for (const s of d.steps) for (let f = Math.max(0, Math.ceil(s.frame) + 1); f < Math.min(s.until - 5, d.end); f++) { const p = who.pose(f); const foot = s.leg === 'L' ? p.footL : p.footR; if (foot.planted) slip = Math.max(slip, dist(foot.toe, [s.at[0], foot.toe[1], s.at[2]])); }
  check(`dragged, ${way}: standing feet stay in their place`, slip < 0.03 && d.steps.length > 4, `${d.steps.length} steps, ${cm(slip)}`);
  const kinds = [...new Set(d.slides.map((s) => s.kind))].join();
  check(`dragged, ${way}: says what slides over the ground`, kinds === { belly: 'heel,belly', slide: 'heel,seat', skis: 'heel', run: '' }[way] && d.slides.every((s) => s.width > 0.03 && Math.abs(s.at[1]) < 1e-6), `${kinds || 'only steps'}, ${d.slides.length} marks`);
  if (way === 'belly') check('dragged on the belly, the face is not in the ground', face > -0.45, `looks down by ${face.toFixed(2)}`);
}
{
  let said = '';
  try { actor().draggedBy(animal('ox', { at: [2, 0] }), 0, 100, { way: 'crawl' as never }); } catch (e) { said = String(e); }
  let still = '';
  try { actor().draggedBy(animal('ox', { at: [2, 0] }), 0, 100); } catch (e) { still = String(e); }
  check('dragged: mistakes say what to write', /belly/.test(said) && /gallopTo/.test(still), still.slice(0, 90));
}

// ---------------------------------------------------------------- c. dhoti, kurta and skirts on a bent body
for (const g of ['dhoti', 'long kurta', 'skirt', 'dress']) for (const b of bodies()) if (['bend', 'dig', 'squat', 'chair', 'low stool', 'ground'].includes(b.name)) {
  const h = hangOf(g, b);
  const most = b.name === 'dig' ? 0.12 : 0.055;
  check(`${g}, ${b.name}: lies on the body, nothing stiff stands out`, h.off < most && h.stiff.length === 0 && h.open < 0.145, `${cm(h.off)} off the body, hem open ${cm(h.open)}${h.stiff.length ? `, stiff: ${h.stiff}` : ''}`);
}

// ---------------------------------------------------------------- d. reins in the hands on every mount
for (const kind of MOUNTS) {
  const all = (['stand', 'walk', 'trot', 'canter', 'gallop'] as const).map((g) => ({ g, ...reinsOf(kind, g) }));
  const worst = all.reduce((a, b) => (b.arm > a.arm ? b : a));
  check(`reins on a ${kind}: held with whole arms in every gait`, worst.arm < 0.99 && all.every((r) => r.off < 0.02), `arm at ${(worst.arm * 100).toFixed(0)} % in ${worst.g}, hand ${cm(Math.max(...all.map((r) => r.off)))} from the rein`);
}

console.log(failed ? `\n${failed} failed` : '\nAll checks of the gaps passed');
process.exit(failed ? 1 : 0);
