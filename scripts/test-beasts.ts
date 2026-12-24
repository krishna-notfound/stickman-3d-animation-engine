/** Checks of the looks of all animals. Run with `npm test`, or alone: `node scripts/test-beasts.ts`. */
import { ANIMAL_MOODS, type Creature } from '../src/engine/animals/creature.ts';
import { gearNames } from '../src/engine/animals/gear.ts';
import { ANIMALS, animal } from '../src/engine/animals/kinds/index.ts';
import { paintedHorns } from '../src/engine/animals/kinds/cattle.ts';
import type { Cobra, Snake } from '../src/engine/animals/kinds/legless.ts';
import type { Elephant } from '../src/engine/animals/kinds/elephant.ts';
import type { Peacock } from '../src/engine/animals/kinds/more-birds.ts';
import { Loft } from '../src/engine/animals/loft.ts';
import type { AnimalPose } from '../src/engine/animals/pose.ts';
import { coatPixels, drawAnimal } from '../src/engine/animals/skin.ts';
import { dist, type Vec3 } from '../src/engine/math.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  beasts: ${name}: ${detail}`);
};
const mm = (m: number) => `${(m * 1000).toFixed(1)} mm`;
const names = Object.keys(ANIMALS);
const draw = (a: Creature, frames: number[], detail = 1): Loft => {
  const o = new Loft();
  o.detail = detail;
  for (const f of frames) drawAnimal(o, a.pose(f), a.look, { hands: null });
  return o;
};
const index = (o: Loft): ArrayLike<number> => o.geometry().getIndex()!.array;

/** Edges that do not join two triangles, and the volume. Points in the same place count as one. */
function holes(o: Loft): { open: number; volume: number } {
  const [p, idx] = [o.pos, index(o)];
  const same = new Map<string, number>();
  const id = Array.from({ length: p.length / 3 }, (_, i) => {
    const key = `${Math.round(p[i * 3] * 1e6)},${Math.round(p[i * 3 + 1] * 1e6)},${Math.round(p[i * 3 + 2] * 1e6)}`;
    if (!same.has(key)) same.set(key, i);
    return same.get(key)!;
  });
  const edges = new Map<string, number>();
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const t = [id[idx[i]], id[idx[i + 1]], id[idx[i + 2]]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    // Every edge has to be walked once in each direction.
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[k], t[(k + 1) % 3]];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
    }
    const [a, b, c] = t.map((q) => [p[q * 3], p[q * 3 + 1], p[q * 3 + 2]]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return { open: [...edges.values()].filter((n) => n !== 0).length, volume };
}
{
  const bad: string[] = [];
  let most = ['', 0] as [string, number];
  for (const n of names) {
    const o = draw(animal(n), [0]);
    const h = holes(o);
    if (h.open || h.volume <= 0 || !o.pos.every(Number.isFinite)) bad.push(`${n} (${h.open} open edges)`);
    if (o.triangles > most[1]) most = [n, o.triangles];
  }
  check('every kind is closed and right side out', !bad.length, bad.join(', ') || `${names.length} kinds`);
  check('no kind is heavy', most[1] < 16000, `most triangles: ${most[0]}, ${most[1]}`);
}
{
  // The same number of points in every mood, asleep, calling and blinking, or the mesh breaks in the middle of a film.
  const bad: string[] = [];
  for (const n of names) for (const detail of [1, 0.5]) {
    const a = animal(n);
    let t = 0;
    for (const m of Object.keys(ANIMAL_MOODS)) a.mood(m, (t += 12));
    a.call(t + 10);
    try { draw(a, Array.from({ length: 30 }, (_, i) => i * 7), detail); } catch (e) { bad.push(`${n}: ${String((e as Error).message).slice(0, 60)}`); }
  }
  check('every kind has every mood', !bad.length, bad.join('; ') || `${Object.keys(ANIMAL_MOODS).length} moods`);
}
{
  const faces = ['calm', 'happy', 'scared', 'angry', 'sleepy', 'hungry', 'sly', 'shocked'];
  const bad: string[] = [];
  for (const n of names) {
    // Compared in the frame of the head, so that a lower neck does not count as a face.
    const seen = faces.map((m) => { const p = animal(n, { mood: m, still: true, seed: 2 }).pose(20); return JSON.stringify([p.face.eyes, p.face.mouth, p.jaw.toFixed(2), p.ears.L.map((x) => x.toFixed(2))]); });
    if (new Set(seen).size < faces.length) bad.push(n);
  }
  check('eight moods are eight different faces', !bad.length, bad.join(', ') || faces.join(', '));
}

// ---------------------------------------------------------------- sizes
/** Height of the back at the withers and length from chest to rump in metres: real animals, with room for a cartoon. */
const TRUE: Record<string, [low: number, high: number]> = {
  cow: [1.15, 1.5], zebu: [1.1, 1.5], ox: [1.2, 1.6], bull: [1.25, 1.75], buffalo: [1.2, 1.6], calf: [0.6, 1], horse: [1.1, 1.7], donkey: [0.85, 1.25], camel: [1.5, 2.1], elephant: [2.2, 2.9], 'african elephant': [2.5, 3.4],
  'elephant calf': [0.9, 1.6], goat: [0.55, 0.9], sheep: [0.55, 0.95], pig: [0.55, 0.95], deer: [0.75, 1.15], dog: [0.42, 0.68], shepherd: [0.55, 0.78], dachshund: [0.18, 0.34], puppy: [0.2, 0.42], cat: [0.22, 0.36], kitten: [0.1, 0.22],
  tiger: [0.8, 1.15], lion: [0.85, 1.25], bear: [0.8, 1.3], monkey: [0.38, 0.68], rabbit: [0.12, 0.26], mouse: [0.04, 0.12], hen: [0.18, 0.4], rooster: [0.2, 0.45], duck: [0.14, 0.32], peacock: [0.32, 0.65], crow: [0.13, 0.32], eagle: [0.35, 0.75], owl: [0.2, 0.45],
};
const back = (p: AnimalPose) => Math.max(...p.trunk.slice(-9).map((s) => s.at[1] + s.up * s.y[1]));
{
  const bad: string[] = [];
  for (const [n, [lo, hi]] of Object.entries(TRUE)) {
    const h = back(animal(n).pose(0));
    if (h < lo || h > hi) bad.push(`${n} ${h.toFixed(2)} m, not ${lo} to ${hi}`);
  }
  check('sizes are true beside a person of 1.7 m', !bad.length, bad.join('; ') || `${Object.keys(TRUE).length} kinds`);
}
{
  const bad: string[] = [];
  let worst = 0;
  for (const n of names) {
    const a = animal(n);
    const walks = a.pose(0).legs.length > 0;
    const o = draw(a, [0]);
    let low = Infinity;
    for (let i = 1; i < o.pos.length; i += 3) low = Math.min(low, o.pos[i]);
    if (n === 'fish') { if (low < 0.1) bad.push(n); continue; }
    if (walks) worst = Math.max(worst, Math.abs(low));
    if (low < -0.004 || low > 0.01 * a.size + 0.004) bad.push(`${n} ${mm(low)}`);
  }
  check('everybody stands on the ground, not in it or over it', !bad.length, bad.join(', ') || `worst ${mm(worst)}`);
}
{
  // Bones of an elephant are columns; others may stand with bent hocks, but nobody crouches.
  const bend = (n: string) => Math.max(...animal(n).pose(0).legs.map((l) => { const j = l.joints; let s = 0; for (let i = 1; i < j.length; i++) s += dist(j[i - 1], j[i]); return s / dist(j[0], j[3]) - 1; }));
  check('an elephant stands on straight legs', bend('elephant') < 0.02, `${(bend('elephant') * 100).toFixed(1)}% longer than the way`);
  const bad = names.filter((n) => animal(n).pose(0).legs.length === 4 && bend(n) > 0.22);
  check('nobody crouches at rest', !bad.length, bad.map((n) => `${n} ${(bend(n) * 100).toFixed(0)}%`).join(', '));
}

// ---------------------------------------------------------------- gear
{
  /** How far the nearest point of the body is from each point of the gear. */
  const wearers = ['cow', 'ox', 'elephant', 'camel', 'donkey', 'dog', 'goat', 'tiger'];
  const far: string[] = [];
  let worst = 0;
  const slack: Record<string, number> = { howdah: 9, saddle: 0.62, bridle: 0.5, yoke: 1.2, packs: 0.3, train: 9 };
  for (const g of gearNames()) for (const n of wearers) {
    if (g === 'train') continue;
    const [bare, worn] = [draw(animal(n), [10], 0.72), draw(animal(n, { wear: [g] }), [10], 0.72)];
    const m = bare.pos.length;
    const S = animal(n).size * animal(n).look.build.withers;
    let near = Infinity;
    let most = 0;
    for (let i = m; i < worn.pos.length; i += 9) {
      let d = Infinity;
      for (let k = 0; k < m; k += 3) d = Math.min(d, (worn.pos[i] - bare.pos[k]) ** 2 + (worn.pos[i + 1] - bare.pos[k + 1]) ** 2 + (worn.pos[i + 2] - bare.pos[k + 2]) ** 2);
      near = Math.min(near, d);
      most = Math.max(most, d);
    }
    [near, most] = [Math.sqrt(near), Math.sqrt(most)];
    worst = Math.max(worst, near / S);
    if (near > 0.05 * S || most > (slack[g] ?? 0.24) * S) far.push(`${g} on ${n}: nearest ${mm(near)}, farthest ${mm(most)}`);
  }
  check('gear touches the body everywhere it is worn', !far.length, far.join('; ') || `${gearNames().length} pieces on ${wearers.length} kinds, widest gap ${(worst * 100).toFixed(1)}% of the height`);
}
{
  const plain = draw(animal('ox'), [0]);
  const fair = draw(animal('ox', { look: paintedHorns() }), [0]);
  check('painted horns carry tassels', fair.triangles > plain.triangles + 100, `${fair.triangles - plain.triangles} more triangles`);
  const c = coatPixels(animal('cow').look);
  const d = coatPixels(animal('cow', { coat: '#8a5630' }).look);
  check('a coat colour changes the coat', c.some((v, i) => v !== d[i]), '');
}

// ---------------------------------------------------------------- what only some can do
{
  const a = animal('elephant') as Elephant;
  const log: Vec3 = [0.1, 0.12, 2.25];
  const g = a.take(log, 10);
  check('trunk: the tip reaches what it takes', dist(a.noseTip(g.grab), log) < 0.08, `misses by ${mm(dist(a.noseTip(g.grab), log))}`);
  const b = animal('elephant') as Elephant;
  b.take([0, 0.1, 4], 10);
  check('trunk: says when a thing is too far', !a.problems.length && b.problems.length === 1, b.problems[0] ?? 'silent');
  let jump = 0;
  let stretch = 0;
  a.trumpet(90);
  for (let f = 0; f < 150; f++) {
    const [p, q] = [a.pose(f).nose!, a.pose(f + 1).nose!];
    p.forEach((v, i) => (jump = Math.max(jump, dist(v, q[i]))));
    let len = 0;
    for (let i = 1; i < p.length; i++) len += dist(p[i - 1], p[i]);
    stretch = Math.max(stretch, Math.abs(len / (a.look.build.nose!.length * a.size) - 1));
  }
  check('trunk: moves without jumps and keeps its length', jump < 0.3 && stretch < 0.06, `fastest ${mm(jump)} a frame, length changes by ${(stretch * 100).toFixed(1)}%`);
  check('trunk: over the head when it trumpets', a.noseTip(112)[1] > a.pose(112).head.at[1], `tip at ${a.noseTip(112)[1].toFixed(2)} m, head at ${a.pose(112).head.at[1].toFixed(2)} m`);
}
{
  const a = animal('snake') as Snake;
  const end = a.walkTo([0, 6], 0);
  let off = 0;
  // Where a part of the body is now, a part further back will be later: so the waves stand still on the ground.
  for (let f = 90; f < Math.min(150, end - 60); f += 5) {
    const spot = a.pose(f).trunk[18].at;
    let best = Infinity;
    for (let g = f; g < f + 60; g++) for (const s of a.pose(g).trunk.slice(6, 14)) best = Math.min(best, dist(spot, s.at));
    off = Math.max(off, best);
  }
  check('snake: the body follows the track of its head', off < 0.035, `worst ${mm(off)}`);
  let jump = 0;
  for (let f = 0; f < end + 20; f++) { const [p, q] = [a.pose(f), a.pose(f + 1)]; p.trunk.forEach((s, i) => (jump = Math.max(jump, dist(s.at, q.trunk[i].at)))); }
  check('snake: no sudden jumps', jump < 0.12, `fastest ${mm(jump)} a frame`);
  const c = animal('cobra') as Cobra;
  check('cobra: holds its head high', c.pose(0).head.at[1] > 0.25, `${c.pose(0).head.at[1].toFixed(2)} m`);
}
{
  const a = animal('peacock') as Peacock;
  const high = (f: number) => { const o = draw(a, [f]); let y = 0; for (let i = 1; i < o.pos.length; i += 3) y = Math.max(y, o.pos[i]); return y; };
  const shut = high(0);
  a.display(10, 120);
  check('peacock: the train opens and closes', high(70) > shut * 1.35 && Math.abs(high(160) - shut) < 0.05, `${shut.toFixed(2)} m closed, ${high(70).toFixed(2)} m open`);
}
{
  const a = animal('monkey') as Creature & { standUp: (t: number, until: number) => number };
  const low = a.pose(0).head.at[1];
  a.standUp(10, 90);
  const p = a.pose(60);
  check('monkey: stands upright on its hind feet', p.head.at[1] > low * 1.25 && p.legs.filter((l) => l.name[1] === 'H').every((l) => l.planted), `head from ${low.toFixed(2)} m to ${p.head.at[1].toFixed(2)} m`);
}
{
  // Time to draw one, without the graphics card. A picture of 12 costs 12 times this.
  const cost = names.map((n): [string, number] => {
    const a = animal(n);
    const o = draw(a, [0, 1, 2]);
    const t0 = performance.now();
    for (let f = 3; f < 23; f++) drawAnimal(o, a.pose(f), a.look, { hands: null });
    return [n, (performance.now() - t0) / 20];
  }).sort((x, y) => y[1] - x[1]);
  check('every kind is quick to draw', cost[0][1] < 25, `slowest: ${cost.slice(0, 4).map(([n, t]) => `${n} ${t.toFixed(1)} ms`).join(', ')}; middle ${cost[cost.length >> 1][1].toFixed(1)} ms`);
}
console.log(failed ? `\n${failed} checks of the looks failed` : '\nAll checks of the looks passed');
process.exitCode = failed ? 1 : 0;
