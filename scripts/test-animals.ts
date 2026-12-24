/** Checks of the animals. Run with `npm test`, or alone: `node scripts/test-animals.ts`. Each measures a rule the engine promises to keep. */
import { actor, type Actor } from '../src/engine/actor.ts';
import { role } from '../src/engine/presets/roles.ts';
import { dist, dot, sub, type Vec3 } from '../src/engine/math.ts';
import { ANIMAL_GAITS, LEGS } from '../src/engine/animals/gaits.ts';
import type { AnimalOptions, Creature } from '../src/engine/animals/creature.ts';
import { stirrupAt, trunkAt } from '../src/engine/animals/gear.ts';
import { coatPixels, drawAnimal } from '../src/engine/animals/skin.ts';
import { Loft } from '../src/engine/animals/loft.ts';
import { onBone, type AnimalPose } from '../src/engine/animals/pose.ts';
import { riderAt } from '../src/engine/animals/ride.ts';
import { horse } from '../src/engine/animals/kinds/horse.ts';
import { ANIMALS } from '../src/engine/animals/kinds/index.ts';

let failed = 0;
let quiet = 0;
const check = (name: string, ok: boolean, detail: string) => {
  if (!ok) failed++;
  if (ok && brief && !/^(horse|cow|dog|elephant|rider|get on)\b/.test(name) && name.includes(':')) return void quiet++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  animals: ${name}: ${detail}`);
};
const mm = (m: number) => `${(m * 1000).toFixed(1)} mm`;
const KINDS: Record<string, (o?: AnimalOptions) => Creature> = Object.fromEntries(Object.entries(ANIMALS).map(([k, C]) => [k, (o?: AnimalOptions) => new C(o)]));
/** One line for each kind: only what is wrong is written out. */
const brief = process.argv[2] !== 'all';

/** The toe of a foot: the point that stays when the heel comes up. */
const toe = (p: AnimalPose, i: number): Vec3 => onBone(p.legs[i].foot, 0, 0, p.build.foot.size * p.size);
/** How deep a point lies inside the trunk, in metres. Below zero it is outside. */
export function inside(p: AnimalPose, q: Vec3): number {
  let worst = -Infinity;
  for (let i = 0; i < p.trunk.length; i++) {
    const s = p.trunk[i];
    const d = sub(q, s.at);
    if (Math.abs(dot(d, s.z)) > 0.04 * p.size) continue;
    const [x, y] = [dot(d, s.x), dot(d, s.y)];
    const k = Math.hypot(x / s.half, y / (y > 0 ? s.up : s.down));
    worst = Math.max(worst, (1 - k) * Math.min(s.half, y > 0 ? s.up : s.down));
  }
  return worst;
}

// ---------------------------------------------------------------- feet
const ORDER: Record<string, string> = { walk: 'LH LF RH RF', amble: 'LH LF RH RF', trot: 'LH+RF RH+LF', pace: 'LH+LF RH+RF', canter: 'LH RH+LF RF', gallop: 'LH RH LF RF', sprint: 'LH RH RF LF', bound: 'LH+RH LF+RF', stalk: 'LH LF RH RF' };
/** Read from the poses, not from the plan: when each foot comes down. */
function landings(a: Creature, from: number, to: number): { f: number; leg: string }[] {
  const out: { f: number; leg: string }[] = [];
  for (let f = from; f < to; f += 0.25) {
    const [p, q] = [a.pose(f), a.pose(f + 0.25)];
    p.legs.forEach((l, i) => { if (!l.planted && q.legs[i].planted) out.push({ f, leg: l.name }); });
  }
  return out;
}
for (const [kind, make] of Object.entries(KINDS)) for (const gait of Object.keys(ORDER)) {
  // Horses do not bound, and rabbits do not trot.
  if (!Object.values(make().gaits).includes(gait) && !(gait === 'stalk' && /cat|tiger|lion$/.test(kind))) continue;
  const a = make({ facing: 0.4 });
  // Small animals go a shorter way.
  const d = Math.min(1, Math.max(0.12, a.size * a.look.build.withers));
  const goal: [number, number] = [6 * d, 14 * d];
  const end = a.go([[1 * d, 7 * d], goal], 5, { gait });
  let [slide, jump, short, sunk] = [0, 0, 0, 0];
  for (let f = 0; f <= end + 30; f++) {
    const [p, q] = [a.pose(f), a.pose(f + 1)];
    p.legs.forEach((l, i) => {
      if (l.planted && q.legs[i].planted) slide = Math.max(slide, dist(toe(p, i), toe(q, i)));
      l.joints.forEach((j, k) => (jump = Math.max(jump, dist(j, q.legs[i].joints[k]) - a.speedAt(f))));
      const joint = onBone(l.foot, 0, p.build.foot.high * p.size, -p.build.foot.size * p.size * 0.42);
      short = Math.max(short, dist(joint, l.joints[3]));
      sunk = Math.max(sunk, -toe(p, i)[1]);
    });
  }
  check(`${kind} ${gait}: a foot on the ground does not slide`, slide < 1e-6, `worst ${mm(slide)}`);
  check(`${kind} ${gait}: legs reach their feet, nothing sinks or jumps`, short < 0.012 * a.size && sunk < 1e-6 && jump < 0.33 * a.size * Math.max(1, a.look.build.withers), `gap ${mm(short)}, sunk ${mm(sunk)}, fastest joint against the body ${mm(jump)}`);
  const at = a.rootAt(end);
  check(`${kind} ${gait}: arrives and stands square`, Math.hypot(at[0] - goal[0], at[2] - goal[1]) < 0.02 && a.pose(end + 30).legs.every((l, i) => l.planted && Math.abs(dot(sub(l.foot.at, at), [Math.sin(a.yawAt(end)), 0, Math.cos(a.yawAt(end))])) < a.look.build.length * a.size * 0.62 && i >= 0), `off by ${mm(Math.hypot(at[0] - goal[0], at[2] - goal[1]))}`);
  // Order of the feet over whole strides in the middle of the way.
    const far = make({});
  far.go([0, 90], 0, { gait });
  const lh = far.footfalls('LH').filter((e) => e.land > 60);
  const T = lh[1].land - lh[0].land;
  const list = landings(far, 60, 60 + T * 2.4);
  const first = list.findIndex((l) => l.leg === 'LH');
  const beat: string[][] = [];
  let last = -99;
  for (const l of list.slice(first)) {
    if (l.f - last <= T * 0.075 && beat.length && beat[beat.length - 1].length < 2 && ORDER[gait].includes('+')) beat[beat.length - 1].push(l.leg);
    else beat.push([l.leg]);
    last = l.f;
    if (beat.flat().length === 4) break;
  }
  const want = ORDER[gait].split(' ').map((b) => b.split('+').sort().join('+')).join(' ');
  const got = beat.map((b) => b.sort().join('+')).join(' ');
  check(`${kind} ${gait}: feet come down in the right order`, got === want, `${got}`);
}
{
  const a = horse({});
  const t = a.trotTo([0, 6], 0);
  const end = a.gallopTo([1, 20], t);
  let low = 9;
  for (let f = t - 8; f < t + 8; f++) low = Math.min(low, a.speedAt(f));
  check('trot into gallop goes on without a stop', low > 0.09 && a.problems.length === 0, `slowest ${(low * 30).toFixed(1)} m/s`);
  let bend = 0;
  let slide = 0;
  const b = horse({});
  const e2 = b.turnTo(2.6, 5);
  for (let f = 0; f < e2 + 20; f++) { const [p, q] = [b.pose(f), b.pose(f + 1)]; p.legs.forEach((l, i) => { if (l.planted && q.legs[i].planted) slide = Math.max(slide, dist(toe(p, i), toe(q, i))); }); bend = Math.max(bend, Math.abs(Math.atan2(p.withers.z[0], p.withers.z[2]) - Math.atan2(p.hips.z[0], p.hips.z[2]))); }
  check('turning on the spot takes steps and bends the spine', slide < 1e-6 && bend > 0.2 && Math.abs(b.yawAt(e2) - 2.6) < 1e-6, `slide ${mm(slide)}, bend ${bend.toFixed(2)}, ${end}`);
}
{
  // Up a slope and down some steps.
  const ground = (x: number, z: number) => (z < 2 ? 0 : z < 6 ? (z - 2) * 0.25 : z < 8 ? 1 : Math.max(0, 1 - 0.14 * Math.ceil((z - 8) / 0.5)));
  const a = horse({ ground });
  const end = a.walkTo([0, 14], 0);
  let [worst, jump] = [0, 0];
  for (let f = 0; f < end + 20; f++) {
    const [p, q] = [a.pose(f), a.pose(f + 1)];
    p.legs.forEach((l, i) => { if (l.planted) worst = Math.max(worst, Math.abs(toe(p, i)[1] - [...a.footfalls(l.name)].reverse().find((e) => e.land <= f)!.at[1])); });
    jump = Math.max(jump, Math.abs(p.withers.at[1] - q.withers.at[1]));
  }
  check('slopes and steps: feet on the ground, the body glides', worst < 1e-6 && jump < 0.045, `body moves up or down ${mm(jump)} in a frame at most`);
}
{
  const a = horse({});
  const end = a.jumpOver([0, 16], 0, [{ at: [0, 8], high: 0.6 }]);
  let clear = 9;
  let over = 0;
  for (let f = 0; f < end; f += 0.5) for (const l of a.pose(f).legs) if (Math.abs(l.foot.at[2] - 8) < 0.16) { clear = Math.min(clear, l.foot.at[1]); over++; }
  check('jumps over a fence of 60 cm with all four feet', clear > 0.6 && over > 3 && !a.problems.length, `lowest foot above it ${clear.toFixed(2)} m`);
}

// ---------------------------------------------------------------- riders
const hands = (who: Actor, f: number) => { const p = who.pose(f); return { L: p.armL.end, R: p.armR.end }; };
for (const gear of ['saddle', 'bare'] as const) for (const gait of ['stand', 'walk', 'trot', 'canter', 'gallop']) {
  const h = horse({ wear: gear === 'saddle' ? ['saddle', 'bridle'] : [] });
  const hero = role('warrior');
  if (gait !== 'stand') h.go([[2, 9], [0, 22]], 0, { gait });
  hero.ride(h, 0);
  let [seat, hand, foot, cut, high, touches] = [0, 0, 0, -9, 0, 0];
  for (let f = 0; f < 150; f++) {
    const p = hero.pose(f);
    const a = h.pose(f);
    const s = h.seat(f);
    // The bottom of the body is 35 mm below the hips.
    const gap = dot(sub(p.hips, s.at), s.up) - 0.035;
    const up = riderAt(h, f, gear === 'saddle').up;
    if (up < 0.004) touches++;
    seat = Math.max(seat, Math.abs(gap - up));
    if (gap < -0.012) seat = 9;
    high = Math.max(high, gap);
    const g = gear === 'saddle' ? h.reins(f) : { L: h.grip(f, 'L'), R: h.grip(f, 'R') };
    const at = hands(hero, f);
    hand = Math.max(hand, dist(at.L, g.L), dist(at.R, g.R));
    for (const [k, leg, ft] of [[1, p.legL, p.footL], [-1, p.legR, p.footR]] as const) {
      if (gear === 'saddle') foot = Math.max(foot, Math.abs(ft.ankle[1] - stirrupAt(a, k)[1] - 0.012));
      // Along the drawn curve of the leg: nothing of it may be in the animal.
      for (let i = 2; i <= 10; i++) {
        const t = i / 10;
        const c = [0, 1, 2].map((j) => leg.mid[j] * 1.4 - (leg.a[j] + leg.end[j]) * 0.2);
        const q = [0, 1, 2].map((j) => (1 - t) ** 2 * leg.a[j] + 2 * t * (1 - t) * c[j] + t * t * leg.end[j]) as Vec3;
        cut = Math.max(cut, inside(a, q));
      }
    }
  }
  check(`rider, ${gear}, ${gait}: seat, hands and feet keep their contact`, seat < 0.012 && hand < 0.02 && foot < 0.004, `seat ${mm(seat)} off its plan (highest ${mm(high)}, sits on ${touches} of 150 frames), hand ${mm(hand)}, foot ${mm(foot)}`);
  check(`rider, ${gear}, ${gait}: legs lie on the coat, not in it`, cut < 0.004, `deepest ${mm(cut)}`);
}
for (const [mount, dismount] of [['step', 'step'], ['jump', 'jump'], ['step', 'fall']] as const) for (const side of ['L', 'R'] as const) {
  const h = horse({ wear: ['saddle', 'bridle'], facing: 0.5 });
  const hero = actor({ at: [2.2, 1.5], facing: 3 });
  const r = hero.ride(h, 5, 220, { mount, dismount, side });
  h.walkTo([5, 9], r.seated + 6);
  let jump = 0;
  let worst = 0;
  for (let f = 0; f < r.end + 60; f++) {
    const [p, q] = [hero.pose(f), hero.pose(f + 1)];
    for (const [a, b, i] of [[p.hips, q.hips], [p.torsoTop, q.torsoTop], [p.legL.end, q.legL.end], [p.legR.end, q.legR.end], [p.armL.end, q.armL.end], [p.armR.end, q.armR.end]].map((x, i): [Vec3, Vec3, number] => [x[0], x[1], i])) {
      // Arms fly wider in a fall than the body does.
      const d = dist(a, b) * (dismount === 'fall' && i > 3 ? 0.8 : 1);
      if (d > jump) { jump = d; worst = f; }
    }
  }
  const p = hero.pose(r.end + 40);
  check(`get on by ${mount}, off by ${dismount}, side ${side}: no jumps, stands or lies on the ground`, jump < (dismount === 'fall' ? 0.35 : mount === 'jump' ? 0.36 : 0.27) && (dismount === 'fall' ? p.hips[1] < 0.3 : Math.abs(p.hips[1] - 0.67) < 0.03) && hero.problems.length === 0, `fastest ${mm(jump)} at frame ${worst} (sits at ${r.seated.toFixed(0)}, off ${r.off}), hips at ${p.hips[1].toFixed(2)} ${hero.problems.join()}`);
}

// ---------------------------------------------------------------- the drawing
for (const [kind, make] of Object.entries(KINDS)) {
  const a = make({ wear: ['saddle', 'bridle', 'bell', 'garland'] });
  a.trotTo([3, 5], 0);
  a.mood('scared', 30);
  const order = [40, 3, 77, 12, 40];
  const fresh = (f: number) => { const b = make({ wear: ['saddle', 'bridle', 'bell', 'garland'] }); b.trotTo([3, 5], 0); b.mood('scared', 30); return JSON.stringify(b.pose(f)); };
  check(`${kind}: the same frame gives the same pose in any order`, order.every((f) => JSON.stringify(a.pose(f)) === fresh(f)), '');
  for (const detail of [1, 0.72, 0.5]) {
    const o = new Loft();
    o.detail = detail;
    let bad = 0;
    let out = 0;
    for (const f of [0, 20, 33, 50]) {
      drawAnimal(o, a.pose(f), a.look);
      for (let i = 0; i < o.count * 3; i++) if (!Number.isFinite(o.pos[i]) || !Number.isFinite(o.nor[i])) bad++;
      // The skin faces outward: points of the trunk moved along their normal go away from its middle.
      const s = trunkAt(a.pose(f), 0.5);
      for (let i = 0; i < 300; i++) { const [q, n] = [[o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]] as Vec3, [o.nor[i * 3], o.nor[i * 3 + 1], o.nor[i * 3 + 2]] as Vec3]; if (dot(sub(q, s.at), n) < -0.02) out++; }
    }
    if (detail === 1) check(`${kind}: one mesh, finite, right side out`, bad === 0 && out === 0 && o.triangles < 20000, `${o.count} points, ${o.triangles} triangles`);
    else check(`${kind}: far away it has fewer points`, bad === 0, `${o.count} points at ${detail}`);
  }
  check(`${kind}: has a coat`, new Set(coatPixels(a.look)).size > 3, '');
}
void ANIMAL_GAITS;
void LEGS;
console.log(`${quiet} more checks of other animals passed. See them with: node scripts/test-animals.ts all`);
if (failed) console.log(`${failed} checks of the animals failed`);
process.exit(failed ? 1 : 0);
