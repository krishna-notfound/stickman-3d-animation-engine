/** Checks of clothes on riders, of cloth in the hands, and of people with animals. Run: node scripts/test-polish.ts. Each fails without its repair. */
import { actor, type Actor } from '../src/engine/actor.ts';
import type { Wear } from '../src/engine/draw.ts';
import { dist, dot, sub, type Vec3 } from '../src/engine/math.ts';
import type { AnimalPose } from '../src/engine/animals/pose.ts';
import { horse } from '../src/engine/animals/kinds/horse.ts';
import { drape, partSculpt, torsoFrame, trailOf, wornParts } from '../src/engine/shape.ts';
import '../src/engine/wardrobe.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  polish: ${name}: ${detail}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
const person = (wear: Wear[], o = {}): Actor => actor({ look: { hair: { style: 'short', color: '#4a2c1d' }, hat: { style: 'none' }, outfit: { style: 'plain', color: '#dfe6f0' }, wear }, ...o } as never);

/** How deep a point lies inside the trunk, in metres. Below zero it is outside. */
function inside(p: AnimalPose, q: Vec3): number {
  let worst = -Infinity;
  for (const s of p.trunk) {
    const d = sub(q, s.at);
    if (Math.abs(dot(d, s.z)) > 0.04 * p.size) continue;
    const [x, y] = [dot(d, s.x), dot(d, s.y)];
    worst = Math.max(worst, (1 - Math.hypot(x / s.half, y / (y > 0 ? s.up : s.down))) * Math.min(s.half, y > 0 ? s.up : s.down));
  }
  return worst;
}
/** All loose points of what somebody wears, in the world, with their place in the pattern. */
function loose(who: Actor, f: number): { at: Vec3; own: Vec3 }[] {
  const p = who.pose(f);
  const F = torsoFrame(p);
  const [hang, trail] = [drape(p, F), trailOf(p, F)];
  const out: { at: Vec3; own: Vec3 }[] = [];
  for (const w of wornParts(who.look, p.build)) {
    const s = partSculpt(w, p.build, true);
    if (!s) continue;
    const { pos, pieces } = s.mesh();
    for (const q of pieces) if (q.hang || q.trail) {
      const put = q.hang ? (v: Vec3) => hang(v).at : trail ? trail(q.trail!) : (v: Vec3): Vec3 => [0, 1, 2].map((k) => F.at[k] + F.x[k] * v[0] + F.y[k] * v[1] + F.z[k] * v[2]) as Vec3;
      for (let i = q.v0; i < q.v1; i++) { const own: Vec3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; out.push({ own, at: put(own) }); }
    }
  }
  return out;
}

// ---------------------------------------------------------------- a. clothes of a rider
const RIDERS: [string, Wear[]][] = [['gown', [{ style: 'gown' }]], ['long kurta', [{ style: 'long kurta' }]], ['trench coat', [{ style: 'trench coat' }]], ['cape', [{ style: 'cape' }]]];
const hem: Record<string, number> = {};
for (const [name, wear] of RIDERS) for (const gait of ['stand', 'trot', 'gallop']) {
  const h = horse({ wear: ['saddle', 'bridle'] });
  const who = person(wear);
  if (gait !== 'stand') h.go([[0, 9], [0, 60]], 0, { gait });
  who.ride(h, 0);
  let [deep, left, right, back, jump, tip] = [-9, 9, 9, 0, 0, 9];
  let before: Vec3[] = [];
  for (let f = 60; f < 84; f++) {
    const a = h.pose(f);
    const s = h.seat(f);
    const all = loose(who, f);
    for (const { at } of all) {
      deep = Math.max(deep, inside(a, at));
      const d = sub(at, s.at);
      if (dot(d, a.hips.x) > 0.12) left = Math.min(left, d[1]); else if (dot(d, a.hips.x) < -0.12) right = Math.min(right, d[1]);
      back = Math.max(back, -dot(d, s.dir));
      tip = Math.min(tip, d[1]);
    }
    // Seen from the rider, cloth never jumps from one frame to the next.
    const now = all.map((q) => sub(q.at, s.at));
    if (before.length) now.forEach((q, i) => { jump = Math.max(jump, dist(q, before[i])); });
    before = now;
  }
  hem[`${name} ${gait}`] = name === 'cape' ? tip : back;
  check(`${name} on a rider, ${gait}: lies on the animal, not in it`, deep < 0.004, `deepest ${cm(deep)}`);
  if (name !== 'cape') check(`${name} on a rider, ${gait}: falls to both sides`, left < -0.12 && right < -0.12 && Math.abs(left - right) < 0.09, `${cm(-left)} and ${cm(-right)} below the seat`);
  check(`${name} on a rider, ${gait}: moves softly`, jump < (name === 'cape' ? 0.12 : 0.09), `at most ${cm(jump)} in one frame`);
}
for (const [name] of RIDERS.slice(0, 3)) check(`${name}: blows back in a gallop`, hem[`${name} gallop`] > hem[`${name} stand`] + 0.05, `reaches ${cm(hem[`${name} stand`])} behind the seat standing, ${cm(hem[`${name} gallop`])} in a gallop`);
check('cape: lies on the croup standing, flies free in a gallop', hem['cape stand'] < -0.15 && hem['cape gallop'] > -0.1, `its lowest point ${cm(hem['cape stand'])} and ${cm(hem['cape gallop'])} above the seat`);
{
  // The end of a scarf: before the chest at a stand, behind the neck in a gallop.
  const ends = ['stand', 'gallop'].map((gait) => {
    const h = horse({ wear: ['saddle'] });
    const who = person([{ style: 'scarf' }]);
    if (gait !== 'stand') h.go([[0, 9], [0, 60]], 0, { gait });
    who.ride(h, 0);
    const p = who.pose(70);
    const all = loose(who, 70);
    const low = Math.min(...all.map((q) => q.own[1]));
    const tip = all.filter((q) => q.own[1] < low + 0.02);
    return tip.reduce((m, q) => m + dot(sub(q.at, p.torsoTop), h.seat(70).dir), 0) / tip.length;
  });
  check('scarf of a rider: its end flies behind the neck in a gallop', ends[0] > 0 && ends[1] < -0.08, `${cm(ends[0])} before the neck standing, ${cm(-ends[1])} behind it in a gallop`);
}
{
  const h = horse({ wear: ['saddle'] });
  const who = person([{ style: 'gown' }]);
  who.ride(h, 0);
  const p = who.pose(10);
  const all = loose(who, 10);
  // Beside every point of the thigh there is cloth further out, on both sides.
  let bare = 0;
  for (const [k, l] of [[1, p.legL], [-1, p.legR]] as const) for (const t of [0.3, 0.6, 0.9]) {
    const q = [0, 1, 2].map((i) => l.a[i] + (l.mid[i] - l.a[i]) * t) as Vec3;
    const x = h.pose(10).hips.x;
    const near = all.filter((c) => Math.hypot(...sub(c.at, q)) < 0.14).map((c) => dot(sub(c.at, q), x) * k);
    if (!near.length || Math.max(...near) < 0.02) bare++;
  }
  check('gown on a rider covers both thighs', bare === 0, `${bare} of 6 places bare`);
}

console.log(failed ? `${failed} checks failed` : 'All polish checks passed');
process.exit(failed ? 1 : 0);
