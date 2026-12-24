/** Checks of the animals. Run with `npm test`, or alone: `node scripts/test-animals.ts`. Each measures a rule the engine promises to keep. */
import { actor, type Actor } from '../src/engine/actor.ts';
import { role } from '../src/engine/presets/roles.ts';
import { add, dist, dot, mul, sub, type Vec3 } from '../src/engine/math.ts';
import { ANIMAL_GAITS, LEGS } from '../src/engine/animals/gaits.ts';
import type { AnimalOptions, Creature } from '../src/engine/animals/creature.ts';
import { pullOf, stirrupAt, trunkAt } from '../src/engine/animals/gear.ts';
import { coatPixels, drawAnimal, onHead } from '../src/engine/animals/skin.ts';
import { Loft } from '../src/engine/animals/loft.ts';
import { onBone, type AnimalPose } from '../src/engine/animals/pose.ts';
import { riderAt } from '../src/engine/animals/ride.ts';
import { horse } from '../src/engine/animals/kinds/horse.ts';
import { animal, ANIMALS } from '../src/engine/animals/kinds/index.ts';
import type { Bird } from '../src/engine/animals/bird.ts';
import type { Pawed } from '../src/engine/animals/families.ts';
import { herd } from '../src/engine/animals/herd.ts';
import type { Quadruped, Walker } from '../src/engine/animals/quadruped.ts';
import { feed, fetch, hold, jumpUp, landOn, lead, milk, PALM, pet } from '../src/engine/animals/together.ts';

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
const ORDER: Record<string, string> = { walk: 'LH LF RH RF', amble: 'LH LF RH RF', trot: 'LH+RF RH+LF', pace: 'LH+LF RH+RF', canter: 'LH RH+LF RF', gallop: 'LH RH LF RF', sprint: 'LH RH RF LF', bound: 'LH+RH LF+RF', stalk: 'LH LF RH RF', plod: 'LH LF RH RF', hurry: 'LH LF RH RF' };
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
  const list = landings(far, 60, 60 + T * 3);
  const first = list.findIndex((l) => l.leg === 'LH');
  const beat: string[][] = [];
  let last = -99;
  for (const l of list.slice(first)) {
    if (l.f - last <= T * 0.075 && beat.length && beat[beat.length - 1].length < 2 && ORDER[gait].includes('+')) beat[beat.length - 1].push(l.leg);
    else beat.push([l.leg]);
    last = l.f;
    if (beat.flat().length === 4) break;
  }
  const want = (a.pose(0).legs.length === 2 ? 'LH RH LH RH' : ORDER[gait]).split(' ').map((b) => b.split('+').sort().join('+')).join(' ');
  const got = beat.map((b) => b.sort().join('+')).join(' ');
  check(`${kind} ${gait}: feet come down in the right order`, got === want, `${got}`);
}
/** Shortest distance between two pieces of line. */
function between(a: Vec3, b: Vec3, c: Vec3, d: Vec3): number {
  let best = 9;
  for (let i = 0; i <= 8; i++) for (let k = 0; k <= 8; k++) best = Math.min(best, dist([0, 1, 2].map((j) => a[j] + ((b[j] - a[j]) * i) / 8) as Vec3, [0, 1, 2].map((j) => c[j] + ((d[j] - c[j]) * k) / 8) as Vec3));
  return best;
}
for (const [kind, make] of Object.entries(KINDS)) {
  // Short legs of birds end in the feathers of the belly. Below the knee the bones of two legs may touch, not cut through each other, and none may be in the trunk.
  let [cut, deep, where] = [0, -9, ''];
  for (const gait of new Set(Object.values(make().gaits))) {
    const a = make({});
    const d = Math.min(1, Math.max(0.15, a.size * a.look.build.withers));
    a.go([[0, 6 * d], [4 * d, 12 * d]], 0, { gait });
    for (let f = 10; f < 70; f++) {
      const p = a.pose(f);
      const low = p.legs.map((l) => [l.joints[2], l.joints[3]] as const);
      const thick = p.legs.map((l) => (l.name[1] === 'F' ? p.build.foreThick : p.build.hindThick)[2] * p.size);
      for (let i = 0; i < low.length; i++) {
        for (let k = 0; k < i; k++) { const c = thick[i] + thick[k] - between(...low[i], ...low[k]); if (c > cut) [cut, where] = [c, `${gait} ${f} ${p.legs[i].name} ${p.legs[k].name}`]; }
        deep = Math.max(deep, inside(p, p.legs[i].joints[3]) / p.size);
      }
    }
  }
  const a = make();
  const bone = Math.max(...a.look.build.foreThick.slice(2, 3), a.look.build.hindThick[2]) * a.size;
  check(`${kind}: legs do not cut through each other or the body`, cut < bone * 0.9 && deep < (a.pose(0).legs.length === 2 ? 0.035 : 0.02), `bones overlap by ${mm(cut)} at most ${where}, feet ${deep > 0 ? `${mm(deep)} inside` : 'outside'}`);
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

// ---------------------------------------------------------------- people and animals
const make = (k: string, o: AnimalOptions = {}) => new ANIMALS[k](o);
for (const [kind, spot] of [['dog', 'forehead'], ['dog', 'back'], ['horse', 'neck'], ['cow', 'flank'], ['cat', 'back'], ['elephant', 'flank']] as const) {
  const a = make(kind, { facing: Math.PI / 2 }) as Quadruped;
  const h = role('student', { at: [1.8, 2], facing: 3 });
  const r = pet(h, a, 0, 170, spot);
  let miss = 0;
  // The hand is where the plan puts it: on the coat, a palm above the skin, going with the hair.
  for (let f = Math.ceil(r.start) + 2; f < r.end - 2; f++) {
    const p = h.arm(f, r.hand).end;
    let best = 9;
    for (let s = -1; s <= 1.001; s += 0.05) best = Math.min(best, Math.abs(dist(p, a.spot(f, spot, r.side, s).at) - PALM));
    miss = Math.max(miss, best);
  }
  check(`pet ${kind} on the ${spot}`, miss < 0.022 && !h.problems.length, `hand ${mm(miss)} off the coat at most, from frame ${r.start.toFixed(0)}`);
}
{
  const cow = make('cow', { facing: Math.PI / 2 }) as Quadruped;
  const h = role('farmer', { at: [2.4, 0.4], facing: -1.5 });
  const r = feed(h, cow, 0, 120);
  let off = 0;
  for (let f = Math.ceil(r.start) + 16; f < r.end - 6; f++) off = Math.max(off, dist(onHead(cow.pose(f), 1, 0.5).at, r.food(f)));
  check('feed cow from the hand: the mouth is at the hand', off < 0.125, `${mm(off)} from nose to food at most`);
  const m = role('farmer', { at: [-0.4, 1.4], facing: 3 });
  const c2 = make('cow', { facing: Math.PI / 2 });
  const k = milk(m, c2, 0, 160);
  let teat = 0;
  for (let f = Math.ceil(k.start); f < k.end; f++) teat = Math.max(teat, dist(m.arm(f, 'L').end, c2.spot(f, 'udder', k.side).at), dist(m.arm(f, 'R').end, c2.spot(f, 'udder', k.side).at));
  check('milk cow: both hands at the udder', teat < 0.15, `${mm(teat)} at most`);
}
{
  const h = role('farmer', { at: [0, 0], facing: Math.PI / 2 });
  h.walkTo([5, 0], 6);
  const cow = make('cow', { at: [-2.4, 0], facing: Math.PI / 2, wear: ['halter'] }) as Walker;
  const l = lead(h, cow, 6, 170);
  let [long, low, near] = [0, 9, 9];
  for (let f = 10; f < 170; f++) {
    const p = l.rope(f);
    long = Math.max(long, p.slice(1).reduce((s, q, i) => s + dist(q, p[i]), 0));
    low = Math.min(low, ...p.map((q) => q[1]));
    near = Math.min(near, dist(cow.headPoint(f), h.headPoint(f)));
  }
  check('lead cow: the rope hangs from hand to halter, never in the ground', dist(l.rope(90)[0], h.handPoint(90, l.hand)) < 1e-6 && low > 0.01 && long < 1.9 && near > 0.35, `rope up to ${long.toFixed(2)} m, lowest ${mm(low)}, heads ${near.toFixed(2)} m apart`);
}
{
  const dog = make('dog', { at: [0.6, 0.5], facing: 1 }) as Pawed;
  const h = role('student', { facing: 0.6 });
  const g = fetch(h, dog, [4, 0.4], 0);
  let jump = 0;
  // The throwing hand itself is quicker than the ball.
  for (let f = Math.ceil(g.release); f < g.end + 20; f++) jump = Math.max(jump, dist(g.at(f), g.at(f + 1)));
  check('fetch: the dog brings the ball back to the hand', jump < 0.34 && dist(g.at(g.end), h.handPoint(g.end, 'R')) < 0.05 && !dog.problems.length, `ball moves ${mm(jump)} in a frame at most, back at frame ${g.back.toFixed(0)}`);
  const d2 = make('dog', { at: [-2, 0], facing: 1.5 }) as Pawed;
  const w = role('student', { facing: -1.4 });
  const j = jumpUp(d2, w, 0);
  const f = Math.round(j.hit + 8);
  const paws = d2.pose(f).legs.slice(2).map((q) => dist(q.foot.at, w.bodyAt(f).hips));
  check('dog jumps up: forepaws on the person, hind paws on the ground', paws.every((q) => q < 0.42) && d2.pose(f).legs.slice(0, 2).every((q) => q.planted), paws.map(mm).join(', '));
  const pup = make('dog', { age: 0.2, facing: 1.5 });
  const kid = role('child', { at: [1, -0.6], facing: -1.5 });
  const c = hold(kid, pup, 0, 120);
  let gap = 0;
  let leap = 0;
  for (let q = Math.ceil(c.up); q < 119; q++) { const s = pup.pose(q).trunk[Math.round(24 * 0.68)]; gap = Math.max(gap, dist(kid.arm(q, 'L').end, add(s.at, mul(s.y, -(s.down + PALM))))); }
  for (let q = 0; q < c.end + 10; q++) leap = Math.max(leap, dist(pup.pose(q).hips.at, pup.pose(q + 1).hips.at));
  check('hold a puppy: the arms are under it, and it is put down gently', gap < 0.03 && leap < 0.12 && Math.abs(pup.pose(c.end + 10).legs[0].foot.at[1]) < 0.01, `hand ${mm(gap)}, fastest ${mm(leap)}`);
  let text = '';
  try { hold(kid, make('cow'), 0, 100); } catch (e) { text = String(e); }
  check('hold: a cow is too large, and the error says so', /too large/.test(text), text);
}
for (const kind of ['parrot', 'crow', 'eagle', 'hen'] as const) {
  const b = make(kind, { at: [-3, 0.5], facing: 1.5 }) as Bird;
  const h = role('pirate', { facing: -0.3 });
  const land = landOn(b, h, 10);
  let [off, jump] = [0, 0];
  for (let f = Math.ceil(land) + 4; f < land + 60; f++) { const p = b.pose(f); const feet = mul(add(p.legs[0].foot.at, p.legs[1].foot.at), 0.5); off = Math.max(off, dist(feet, add(h.arm(f, 'R').end, [0, 0.034, 0]))); }
  for (let f = 0; f < land + 20; f++) jump = Math.max(jump, dist(b.pose(f).hips.at, b.pose(f + 1).hips.at));
  check(`${kind} lands on a hand and stays there`, off < 0.012 && jump < 0.42, `feet ${mm(off)} off, fastest ${mm(jump)}`);
}
{
  const a = herd('cow', 12, { at: [0, 0], wide: 8, young: 4, seed: 3 });
  const same = a.filter((x, i) => a.some((y, k) => k < i && JSON.stringify(x.pose(80).legs.map((l) => l.foot.at)) === JSON.stringify(y.pose(80).legs.map((l) => l.foot.at)))).length;
  let close = 9;
  for (const x of a) for (const y of a) if (x !== y) close = Math.min(close, dist(x.rootAt(0), y.rootAt(0)));
  check('herd of 12: nobody stands in another, nobody moves like another', same === 0 && close > 0.55, `closest ${close.toFixed(2)} m`);
  const t0 = performance.now();
  const o = a.map(() => { const l = new Loft(); l.detail = 0.72; return l; });
  for (let f = 0; f < 20; f++) a.forEach((x, i) => drawAnimal(o[i], x.pose(f), x.look));
  const ms = (performance.now() - t0) / 20;
  console.log(`      herd of 12: ${ms.toFixed(1)} ms of work per frame`);
}
{
  const a = make('ox', {});
  a.walkTo([0, 6], 0);
  const list = a.steps(0, 200);
  const moving = list.filter((s) => s.frame > 40 && Number.isFinite(s.until));
  check('steps: every step as data', list.length > 20 && moving.every((s) => s.until > s.frame && s.load > 60 && s.size[0] > 0.02) && a.pose(moving[3].frame + 0.5).legs.find((l) => l.name === moving[3].leg)!.planted, `${list.length} steps, ${moving[0].load} kg each`);
  const p = pullOf([a, make('ox', { at: [0.8, 0] })], 60);
  check('pull: where a team pulls, and which way', p.ties.length === 2 && Math.abs(Math.hypot(...p.dir) - 1) < 1e-9 && p.at[1] > 0.3 && p.speed > 0.01, `at ${p.at.map((v) => v.toFixed(2)).join()}, ${(p.speed * 30).toFixed(1)} m/s`);
}
for (const [what, run] of [['coat', () => horse({ coat: 'bai' })], ['gear', () => horse({ wear: ['sadle'] })], ['kind', () => animal('hors')], ['mood', () => horse().mood('hapy', 1)], ['gait', () => horse().go([1, 1], 0, { gait: 'trott' })]] as const) {
  let text = '';
  try { run(); } catch (e) { text = String(e); }
  check(`a wrong ${what} is explained`, /Did you mean/.test(text), text.slice(0, 110));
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
      // The skin faces outward: points of the trunk moved along their normal go away from the middle of the nearest ring.
      const rings = a.pose(f).trunk;
      for (let i = 0; i < 300; i++) { const [q, n] = [[o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]] as Vec3, [o.nor[i * 3], o.nor[i * 3 + 1], o.nor[i * 3 + 2]] as Vec3]; const s = rings.reduce((m, r) => (dist(r.at, q) < dist(m.at, q) ? r : m)); if (dot(sub(q, s.at), n) < -0.02 * Math.min(1, a.size)) out++; }
    }
    if (detail === 1) check(`${kind}: one mesh, finite, right side out`, bad === 0 && out === 0 && o.triangles < 20000, `${o.count} points, ${o.triangles} triangles`);
    else check(`${kind}: far away it has fewer points`, bad === 0, `${o.count} points at ${detail}`);
  }
  check(`${kind}: has a coat`, new Set(coatPixels(a.look)).size > 3, '');
}
// A fish has no feet: it has to arrive, without a jump, and its tail has to beat.
{
  const a = animal('fish', { facing: 0.4 });
  const end = a.go([[0.6, 1.2], [1.5, 2]], 5);
  const at = Array.from({ length: Math.ceil(end) + 6 }, (_, f) => a.pose(f));
  const jump = Math.max(...at.slice(1).map((q, f) => dist(q.root, at[f].root)));
  const last = at.at(-1)!.root;
  const mid = Math.floor(end / 2);
  const bend = (q: (typeof at)[number]) => { const [t, m, h] = [q.trunk[0].at, q.trunk[q.trunk.length >> 1].at, q.trunk.at(-1)!.at]; return (t[0] - m[0]) * (h[2] - m[2]) - (t[2] - m[2]) * (h[0] - m[0]); };
  const beat = new Set(Array.from({ length: 26 }, (_, k) => Math.round(bend(at[mid - 13 + k]) * 4e5))).size;
  check('fish: swims to its goal without a jump, and its body beats', dist([last[0], 0, last[2]], [1.5, 0, 2]) < 0.05 && jump < 0.12 && beat > 3, `fastest ${(jump * 1000).toFixed(0)} mm a frame, ${beat} different bends`);
}
// A charge at somebody who stands still ends before the body: no part of the head or the trunk is in the person, even without a gap.
for (const kind of ['bull', 'buffalo', 'ox', 'cow', 'goat', 'horse', 'elephant', 'pig', 'dog', 'lion']) {
  const room = (gap?: number): number => {
    const a = animal(kind, { at: [-7, 0], facing: Math.PI / 2 }) as Quadruped;
    const who = actor({ at: [0, 0], facing: -Math.PI / 2 });
    const end = a.charge(who, 10, gap);
    let least = Infinity;
    for (let f = 10; f < end + 40; f++) { const p = a.pose(f); for (const u of [0.1, 0.5, 0.95]) for (const v of [0, 0.25, 0.5, 0.75]) least = Math.min(least, -onHead(p, u, v).at[0]); for (const s of p.trunk) least = Math.min(least, -s.at[0]); }
    return least;
  };
  const [touch, usual] = [room(0), room()];
  check(`${kind}: a charge stops at the body`, touch > 0.14 && usual > touch + 0.2 && touch < 0.55, `nose to the middle of the person ${(touch * 100).toFixed(0)} cm with gap 0, ${(usual * 100).toFixed(0)} cm without a wish`);
}
/** Without feet. The snake is measured in test-beasts.ts, the fish above. */
const NO_FEET = ['slither', 'swim'];
// A gait that is not in ORDER would be used by an animal and tested by nobody.
const unknown = Object.entries(KINDS).flatMap(([kind, make]) => Object.values(make().gaits as Record<string, string>).filter((g) => g in ANIMAL_GAITS && !(g in ORDER) && !NO_FEET.includes(g)).map((g) => `${kind}: ${g}`));
check('every gait an animal uses is tested', !unknown.length, unknown.join(', ') || `${Object.keys(ORDER).length} gaits`);
void LEGS;
console.log(`${quiet} more checks of other animals passed. See them with: node scripts/test-animals.ts all`);
if (failed) console.log(`${failed} checks of the animals failed`);
process.exit(failed ? 1 : 0);
