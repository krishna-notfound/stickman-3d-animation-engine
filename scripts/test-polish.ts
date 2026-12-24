/** Checks of clothes on riders, of cloth in the hands, and of people with animals. Run: node scripts/test-polish.ts. Each fails without its repair. */
import { actor, type Actor } from '../src/engine/actor.ts';
import type { Wear } from '../src/engine/draw.ts';
import { dist, dot, sub, type Vec3 } from '../src/engine/math.ts';
import type { AnimalPose } from '../src/engine/animals/pose.ts';
import type { Walker } from '../src/engine/animals/quadruped.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { lead } from '../src/engine/animals/together.ts';
import { horse } from '../src/engine/animals/kinds/horse.ts';
import { drape, partSculpt, torsoFrame, trailOf, wornParts } from '../src/engine/shape.ts';
import '../src/engine/wardrobe.ts';
import { cameraView } from '../src/engine/draw.ts';
import { held } from '../src/engine/held/held.ts';
import { drawPieces, pieces } from '../src/engine/held/ink.ts';
import { surfaces } from '../src/engine/held/mesh.ts';
import { sketch } from '../src/engine/shape.ts';
import { HELD_ACTS } from '../src/sheets/held-acts.ts';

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

// ---------------------------------------------------------------- b. thrown over the shoulder
for (const what of ['leather jacket', 'trench coat']) for (const side of ['L', 'R'] as const) {
  const who = person([]);
  const thing = held(who, what);
  const up = thing.holdUp(2);
  const end = thing.throwOver(up.end + 8, { side }).end;
  who.walkTo([0, 2.5], end + 30);
  let [ahead, up0, narrow, gap] = [-9, 9, 9, 0];
  for (let f = end + 4; f < end + 70; f += 3) {
    const { pattern, x } = thing.at(f, '3d');
    const p = who.pose(f);
    const F = torsoFrame(p);
    const at = (i: number): Vec3 => [x[i * 3], x[i * 3 + 1], x[i * 3 + 2]];
    for (const t of pattern.tubes) {
      // Sleeves hang down behind him.
      for (let i = 1; i < t.n; i++) ahead = Math.max(ahead, dot(sub(at(t.first + i), p.hips), F.z));
      up0 = Math.min(up0, (at(t.first)[1] - at(t.first + t.n - 1)[1]) / ((t.n - 1) * dist(at(t.first), at(t.first + 1))));
    }
    const s = pattern.sheet!;
    const row = s.h.findIndex((v) => v > 0.35);
    const xs = Array.from({ length: s.nu }, (_, i) => dot(sub(at(row * s.nu + i), p.hips), F.x));
    narrow = Math.min(narrow, (Math.max(...xs) - Math.min(...xs)) / (2 * p.build.waist));
    gap = Math.max(gap, thing.misses(f, '3d'));
  }
  check(`${what} over the ${side} shoulder hangs in shape`, ahead < 0.02 && up0 > 0.7 && narrow > 0.7 && gap < 0.03, `sleeves reach ${cm(ahead)} before the middle of the body and hang down by ${(up0 * 100).toFixed(0)} % of their length, back ${(narrow * 100).toFixed(0)} % as wide as worn, hand ${cm(gap)} from the collar`);
}

// ---------------------------------------------------------------- c. ink of cloth in the hands
/** A picture without a browser: fills and lines, enough for the cloth of the ink style. */
class Canvas {
  img: Float32Array; n: number; paths: number[][] = []; fillStyle = '#000000'; strokeStyle = '#000000'; lineWidth = 1; lineJoin = ''; lineCap = '';
  constructor(n: number) { this.n = n; this.img = new Float32Array(n * n * 3).fill(-1); }
  /** How often the brush was set down. */
  strokes = 0;
  beginPath() { this.paths = []; this.strokes++; }
  moveTo(x: number, y: number) { this.paths.push([x, y]); }
  lineTo(x: number, y: number) { this.paths[this.paths.length - 1].push(x, y); }
  closePath() { /* every path is filled as closed */ }
  private poly(p: number[], color: string) {
    const v = parseInt(color.slice(1), 16);
    const c = [v >> 16, (v >> 8) & 255, v & 255];
    let [y0, y1] = [Infinity, -Infinity];
    for (let i = 1; i < p.length; i += 2) { y0 = Math.min(y0, p[i]); y1 = Math.max(y1, p[i]); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.n - 1, y1); y++) {
      const xs: number[] = [];
      for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; if (p[i + 1] <= y + 0.5 !== p[j + 1] <= y + 0.5) xs.push(p[i] + ((y + 0.5 - p[i + 1]) / (p[j + 1] - p[i + 1])) * (p[j] - p[i])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x + 0.5 <= xs[k + 1] && x < this.n; x++) this.img.set(c, (y * this.n + x) * 3);
    }
  }
  fill() { for (const p of this.paths) this.poly(p, this.fillStyle); }
  stroke() {
    for (const p of this.paths) for (let i = 0; i + 3 < p.length; i += 2) {
      const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1e-6;
      const [a, b] = [((p[i + 1] - p[i + 3]) / l) * this.lineWidth * 0.5, ((p[i + 2] - p[i]) / l) * this.lineWidth * 0.5];
      this.poly([p[i] + a, p[i + 1] + b, p[i + 2] + a, p[i + 3] + b, p[i + 2] - a, p[i + 3] - b, p[i] - a, p[i + 1] - b], this.strokeStyle);
    }
  }
}
const INK = '#20161a';
/** The cloth of an act on a frame, 300 pixels high and wide round a place, `m` pixels for a metre. */
function inked(act: ReturnType<(typeof HELD_ACTS)[string]>, f: number, m: number, high: number, worn = false): Canvas {
  const c = new Canvas(300);
  const p = act.who.pose(f);
  const F = torsoFrame(p);
  const v = cameraView(p.root, [p.hips[0], 1.3, p.hips[2] + 6]);
  const eye = v.toEye!(p.hips);
  const project = (q: Vec3) => { const s = v.project(q); return { x: 150 + s.x * m, y: 150 - (s.y - high) * m, z: dot(sub(q, p.hips), eye) * m }; };
  const ctx = c as unknown as CanvasRenderingContext2D;
  if (worn) {
    const w = wornParts(act.thing.dressOf(act.who.look, f, true), p.build).find((q) => q.name === act.thing.name)!;
    sketch(ctx, partSculpt(w, p.build, true)!, { half: 'front', eps: 0.02 * m, near: true, around: 0.12 * m, line: 0.0135 * m, ink: INK, lit: -1, project: (q) => project([0, 1, 2].map((k) => F.at[k] + F.x[k] * q[0] * F.fat + F.y[k] * q[1] * F.tall + F.z[k] * q[2] * F.fat) as Vec3) });
  } else drawPieces(ctx, pieces(ctx, surfaces(act.thing, f, '2d', F.z), { project, nearer: (d) => dot(d, eye) > 0, m, line: 0.0135 * m, ink: INK, lit: -1, shade: 1, soft: 1 - 0.75 * act.thing.at(f, '2d').worn }));
  return c;
}
{
  // Black inside the cloth, not at its edge: ink with cloth or ink all round it.
  const act = HELD_ACTS['jacket on']({ facing: 0.5, style: '2d' });
  let [dark, all] = [0, 0];
  for (let f = 46; f <= 58; f += 2) {
    const { img, n } = inked(act, f, 420, 1.05);
    for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 8; x++) {
      const at = (dx: number, dy: number) => img[((y + dy) * n + x + dx) * 3];
      if (at(0, 0) < 0 || [[8, 0], [-8, 0], [0, 8], [0, -8]].some(([a, b]) => at(a, b) < 0)) continue;
      all++;
      if (at(0, 0) === 32) dark++;
    }
  }
  check('jacket on: the collar stays readable where a fist bunches it', dark / all < 0.215, `${((100 * dark) / all).toFixed(1)} % ink inside the cloth, frames 46 to 58`);
}
{
  const act = HELD_ACTS['scarf on']({ facing: 0.5, style: '2d' });
  const last = act.marks.on - 1;
  const [a, b] = [inked(act, last, 700, 1.0), inked(act, last, 700, 1.0, true)];
  // The colours of the hanging end, held and worn.
  let [sum, n] = [0, 0];
  for (let i = 0; i < a.img.length; i += 3) {
    if (a.img[i] < 0 || b.img[i] < 0 || a.img[i] === 32 || b.img[i] === 32) continue;
    sum += Math.abs(a.img[i] - b.img[i]) + Math.abs(a.img[i + 1] - b.img[i + 1]) + Math.abs(a.img[i + 2] - b.img[i + 2]);
    n++;
  }
  check('scarf on: shaded alike before and after it changes to the worn one', sum / n / 3 < 10, `colours differ by ${(sum / n / 3).toFixed(1)} of 255 on ${n} pixels`);
}

// ---------------------------------------------------------------- d. skirts of people who sit
for (const style of ['dress', 'long kurta', 'tunic']) for (const facing of [0, 0.5]) {
  const who = person([{ style }], { facing });
  who.sit(0, { height: 0.45 });
  const p = who.pose(40);
  const F = torsoFrame(p);
  const c = new Canvas(300);
  const v = cameraView(p.root, [0, 1.2, 6]);
  const eye = v.toEye!(p.hips);
  const m = 420;
  const deep = (q: Vec3) => dot(sub(q, p.hips), eye) * m;
  const flat = (q: Vec3) => { const s = v.project(q); return { x: 150 + s.x * m, y: 150 - (s.y - 0.45) * m }; };
  const hang = drape(p, F);
  const w = wornParts(who.look, p.build).find((q) => q.name === style)!;
  for (const half of ['behind', 'front'] as const) sketch(c as unknown as CanvasRenderingContext2D, partSculpt(w, p.build, true)!, {
    half, eps: 0.02 * m, near: half === 'front', around: 0.12 * m, line: 0.0135 * m, ink: INK, lit: -1,
    project: (q) => { const e = [0, 1, 2].map((k) => F.at[k] + F.x[k] * q[0] + F.y[k] * q[1] + F.z[k] * q[2]) as Vec3; return { ...flat(e), z: deep(e) }; },
    hang: (q) => { const e = hang(q); return { ...flat(e.at), z: deep(e.at) - deep(e.core), deep: deep(e.at), core: deep(e.core) }; },
  });
  // The lower edge of the cloth, column by column: a hem that goes all the way round is lowest in the middle, not at both ends.
  const low: number[] = [];
  for (let x = 0; x < 300; x++) { let y = -1; for (let i = 0; i < 300; i++) if (c.img[(i * 300 + x) * 3] >= 0) y = i; if (y >= 0) low.push(y); }
  const n = low.length;
  const [ends, middle] = [Math.max(...low.slice(0, n * 0.2), ...low.slice(n * 0.8)), Math.max(...low.slice(n * 0.4, n * 0.6))];
  check(`${style} of somebody who sits, turned ${facing}: the hem is closed, no flaps`, ends - middle < 0.025 * m, `ends of the hem ${cm((ends - middle) / m)} below its middle`);
}

// ---------------------------------------------------------------- e. a stubborn animal on a rope
for (const kind of ['donkey', 'goat', 'cow'] as const) for (const way of ['walks before it', 'looks at it'] as const) {
  const a = animal(kind, { at: [-1.6, 0], facing: Math.PI / 2 }) as Walker;
  const who = person([], { at: [way === 'looks at it' ? 0.35 : 0, 0], facing: way === 'looks at it' ? -Math.PI / 2 : Math.PI / 2 });
  if (way !== 'looks at it') who.walkTo([1.5, 0], 10);
  const [s0, s1] = way === 'looks at it' ? [4, 80] : [80, 140];
  const l = lead(who, a, 2, 220, { stubborn: [s0, s1] });
  let [sag, slack, leans, jump, off] = [0, 0, 0, 0, 0];
  for (let f = 2; f < 210; f++) {
    const r = l.rope(f);
    jump = Math.max(jump, dist(who.handPoint(f, l.hand), who.handPoint(f - 1, l.hand)));
    off = Math.max(off, dist(r[0], who.handPoint(f, l.hand)));
    if (f < s0 + 14 || f > s1 - 2) continue;
    const [p, q] = [r[0], r[r.length - 1]];
    r.forEach((c, i) => { sag = Math.max(sag, p[1] + ((q[1] - p[1]) * i) / (r.length - 1) - c[1]); });
    slack = Math.max(slack, r.slice(1).reduce((m, c, i) => m + dist(c, r[i]), 0) / dist(p, q) - 1);
    const b = who.bodyAt(f);
    const d = sub(a.rootAt(f), who.rootAt(f));
    leans += -((b.torsoTop[0] - b.hips[0]) * d[0] + (b.torsoTop[2] - b.hips[2]) * d[2]) / Math.hypot(d[0], d[2]) / (s1 - 2 - s0 - 14);
  }
  check(`stubborn ${kind}, somebody ${way}: the rope is tight and they lean away`, sag < 0.02 && slack < 0.01 && leans > 0.1 && jump < 0.12 && off < 1e-6, `sags ${cm(sag)}, ${(slack * 100).toFixed(1)} % longer than the way, body ${cm(leans)} away from the animal, hand at most ${cm(jump)} a frame`);
}

// ---------------------------------------------------------------- f. people and animals
for (const gait of ['stand', 'trot', 'gallop']) for (const size of ['child', 'man'] as const) {
  const h = horse({ wear: ['saddle', 'bridle'] });
  if (gait !== 'stand') h.go([[0, 9], [0, 60]], 0, { gait });
  const [a, b] = [person([]), person([], size === 'child' ? { build: { hip: 0.42, leg: 0.22, torso: 0.36, shoulder: 0.3, arm: 0.19, waist: 0.13, chest: 0.09, depth: 0.09, head: 0.24 } } : {})];
  a.ride(h, 0);
  b.ride(h, 0, Infinity, { seat: 1 });
  let [head, arm] = [9, 0];
  for (let f = 40; f < 90; f++) {
    const [p, q] = [a.pose(f), b.pose(f)];
    // The head behind and the middle line of the back before it.
    for (let u = 0; u <= 1; u += 0.1) head = Math.min(head, dist(q.headCenter, [0, 1, 2].map((i) => p.hips[i] + (p.torsoTop[i] - p.hips[i]) * u) as Vec3) - q.build.head);
    for (const l of [q.armL, q.armR]) arm = Math.max(arm, dist(l.a, l.end) / (2 * q.build.arm));
  }
  check(`two riders, ${gait}, a ${size} behind: the head keeps off the back, the arms are not pulled long`, head > 0.1 && arm < 1.01, `head ${cm(head)} from the middle of the back, arms ${(arm * 100).toFixed(0)} % of their length`);
}
{
  // Raising something in a gallop: steady over the body, and the other hand keeps its rein.
  const h = horse({ wear: ['saddle', 'bridle'] });
  h.go([[0, 9], [0, 60]], 0, { gait: 'gallop' });
  const who = person([]);
  who.ride(h, 0);
  who.hand('R', 30, { right: 0.35, up: 0.95, forward: 0.1 }, { frames: 10 });
  let [shake, rein, high] = [0, 0, 9];
  for (let f = 45; f < 90; f++) {
    const at = (t: number) => sub(who.handPoint(t, 'R'), who.pose(t).hips);
    shake = Math.max(shake, dist(at(f), at(f - 1)));
    rein = Math.max(rein, dist(who.handPoint(f, 'L'), h.reins(f).L));
    high = Math.min(high, who.handPoint(f, 'R')[1] - who.pose(f).torsoTop[1]);
  }
  check('a sword or flag held up in a gallop stays steady and up, the other hand on the rein', shake < 0.03 && rein < 0.01 && high > 0.1, `moves ${cm(shake)} a frame, ${cm(high)} above the shoulders, rein ${cm(rein)}`);
}

// ---------------------------------------------------------------- g. the same picture with fewer strokes of the brush
{
  const act = HELD_ACTS['jacket on']({ facing: 0.5, style: '2d' });
  let [differ, all, one, many] = [0, 0, 0, 0];
  for (const f of [20, 44, 60, 80]) {
    const p = act.who.pose(f);
    const v = cameraView(p.root, [0, 1.3, 6]);
    const eye = v.toEye!(p.hips);
    const m = 420;
    const project = (q: Vec3) => { const s = v.project(q); return { x: 300 + s.x * m, y: 300 - (s.y - 0.9) * m, z: dot(sub(q, p.hips), eye) * m }; };
    const pictures = [true, false].map((alone) => {
      const c = new Canvas(600);
      const ctx = c as unknown as CanvasRenderingContext2D;
      const list = pieces(ctx, surfaces(act.thing, f, '2d', torsoFrame(p).z), { project, nearer: (d) => dot(d, eye) > 0, m, line: 0.0135 * m, ink: INK, lit: -1, shade: 1, soft: 1 });
      // Every piece by itself, from far to near, is what the picture has to be.
      if (alone) for (const q of list) drawPieces(ctx, [q]); else drawPieces(ctx, list);
      return c;
    });
    one += pictures[0].strokes;
    many += pictures[1].strokes;
    for (let i = 0; i < pictures[0].img.length; i += 3) { if (pictures[0].img[i] < 0 && pictures[1].img[i] < 0) continue; all++; if ([0, 1, 2].some((k) => pictures[0].img[i + k] !== pictures[1].img[i + k])) differ++; }
  }
  check('held cloth in ink: the same picture with far fewer strokes', differ / all < 0.0005 && many < one * 0.45, `${differ} of ${all} pixels differ, ${many} strokes instead of ${one}`);
}

console.log(failed ? `${failed} checks failed` : 'All polish checks passed');
process.exit(failed ? 1 : 0);
