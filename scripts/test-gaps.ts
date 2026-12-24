/** Checks of people with animals, of clothes on a bent body and of reins. Run: node scripts/test-gaps.ts. Each fails without its repair. */
import { actor, FACE, type Actor } from '../src/engine/actor.ts';
import { dist, dot, forwardOf, norm, sub, wrapPi, type Vec3 } from '../src/engine/math.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { horse } from '../src/engine/animals/kinds/horse.ts';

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

console.log(failed ? `\n${failed} failed` : '\nAll checks of the gaps passed');
process.exit(failed ? 1 : 0);
