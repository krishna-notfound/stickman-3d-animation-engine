/** Movement checks. Run with `npm test`. Each check measures a rule the engine promises to keep. */
import fs from 'node:fs';
import { BUILDS, character, defineBuild, designOf, extra, type DesignChanges } from '../src/engine/cast.ts';
import { actor, defineExpression, defineWalk, FACE, GAITS, stairs, toolAngle, type Actor, type Dance, type FootPose, type Pose, type WalkStyle } from '../src/engine/actor.ts';
import { CAST } from '../src/engine/presets/legacy.ts';
import { defineAction, defineHat, defineOutfit, definePart, defineWearable } from '../src/engine/custom.ts';
import { cameraView, drawCharacter, HAIRS, HATS, OUTFITS, poseArea } from '../src/engine/draw.ts';
import { dist, flight, forwardOf, sub, dot, type Vec3 } from '../src/engine/math.ts';
import { mouthTrack } from '../src/engine/mouth.ts';
import { findRoles, role, roleClass, ROLE_INFO, ROLES, type RoleName } from '../src/engine/presets/roles.ts';
import { dressedArt } from '../src/engine/wear.ts';
import { wardrobeList } from '../src/engine/wardrobe.ts';
import { Animal, fur, Person, Robot } from '../src/engine/person.ts';
import { canFly, carriesBag } from '../src/engine/traits.ts';
import { beanOf, drape, limbFrame, partSculpt, sketch, turn3, torsoFrame, wornParts } from '../src/engine/shape.ts';
import { buildGear, buildSkull, buildTail } from '../src/engine/solid/head.ts';
import { makeLimbs, poseLimbs, solidHand } from '../src/engine/solid/limbs.ts';
import { buildOutfit, buildTorso } from '../src/engine/solid/torso.ts';
import { dressLimb, limbPath } from '../src/engine/bands.ts';
import { SLOTS } from '../src/engine/custom.ts';
import { held } from '../src/engine/held/held.ts';
import { gripShape, kindOf } from '../src/engine/held/grips.ts';
import { HELD_ACTS } from '../src/sheets/held-acts.ts';
import { WEAR_POSES } from '../src/sheets/wear-poses.ts';
import { COVERS, headAngles, headFrame, headSeen, type Berth } from '../src/engine/rest.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
};
const mm = (m: number) => `${(m * 1000).toFixed(1)} mm`;
const limbFrameOf = (p: Pose, s: 'L' | 'R'): Vec3 => limbFrame(p, 'foot', s).y;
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
  check(`${style}: no sudden jumps`, jump < ((GAITS[style]?.air ?? 0) > 0 ? 0.45 : 0.26), `fastest joint ${mm(jump)} per frame`);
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

/** Worst slide of a planted foot, and fastest joint, over a range of frames. */
const motion = (a: Actor, from: number, to: number) => {
  let slide = 0;
  let jump = 0;
  let sunk = 0;
  for (let f = from; f < to; f++) {
    const p = a.pose(f);
    const q = a.pose(f + 1);
    for (const k of ['footL', 'footR'] as const) if (p[k].planted && q[k].planted) slide = Math.max(slide, Math.min(dist(p[k].ankle, q[k].ankle), dist(p[k].toe, q[k].toe)));
    const A = joints(p);
    joints(q).forEach((j, i) => (jump = Math.max(jump, dist(A[i], j))));
    for (const j of A) sunk = Math.min(sunk, j[1]);
  }
  return { slide, jump, sunk };
};

for (const way of ['back', 'forward'] as const) {
  const a = actor({ facing: FACE.right });
  const r = a.fallOver(10, { way, until: 60 });
  const p = a.pose(40);
  const m = motion(a, 0, r.end + 20);
  const flat = Math.abs(p.torsoTop[1] - p.hips[1]);
  const up = a.pose(r.end + 15);
  check(`fallOver ${way}: lies flat on the floor`, flat < 0.09 && p.hips[1] < 0.25 && m.sunk > -0.01, `torso tilt ${mm(flat)}, lowest joint ${mm(m.sunk)}`);
  // Flailing hands are the fastest part, and may move as fast as in a run.
  check(`fallOver ${way}: moves smoothly and stands up again`, m.jump < 0.36 && Math.abs(up.hips[1] - a.pose(0).hips[1]) < 0.03, `fastest joint ${mm(m.jump)} per frame`);
}
{
  const a = actor({});
  const r = a.lieDown(10);
  a.sleep(r.down + 4);
  const p = a.pose(r.down + 40);
  check('lieDown and sleep: on the back, face up, eyes shut', p.hips[1] < 0.25 && p.headPitch < -1.2 && p.face.eyes === 'closed', `hips at ${mm(p.hips[1])}, head pitch ${p.headPitch.toFixed(2)}`);
}
for (const down of [false, true]) {
  const st = stairs({ at: [0, 0], facing: FACE.right, count: 5 });
  const a = actor({ at: down ? [1.45, 0] : [-0.4, 0], facing: down ? FACE.left : FACE.right, ground: st.ground });
  const end = a.climb(st, 10, { down });
  const m = motion(a, 0, end + 20);
  let through = 0;
  for (let f = 0; f < end + 20; f++) for (const k of ['footL', 'footR'] as const) { const q = a.pose(f)[k].ankle; through = Math.max(through, st.ground(q[0], q[2]) - q[1]); }
  const p = a.pose(end + 10);
  check(`climb ${down ? 'down' : 'up'}: feet land on the steps, no jumps`, m.slide < 0.0005 && m.jump < 0.26 && through < 0.02 && Math.abs(p.root[1] - (down ? 0 : st.top)) < 0.03, `slide ${mm(m.slide)}, foot in step ${mm(Math.max(0, through))}, fastest ${mm(m.jump)}`);
}
for (const style of ['bounce', 'disco', 'twist', 'bhangra'] as Dance[]) {
  const a = actor({}).dance(10, 150, { style });
  const m = motion(a, 0, 180);
  check(`dance ${style}: feet stay planted, ends where it began`, m.slide < 0.0005 && m.jump < 0.3 && dist(a.pose(0).footL.ankle, a.pose(175).footL.ankle) < 0.01, `fastest joint ${mm(m.jump)}`);
}
for (const [name, build] of Object.entries(BUILDS)) {
  const a = actor({ facing: FACE.right, build });
  const box: Vec3 = [0.42, 0.15, 0];
  const g = a.liftUp(box, 5, { width: 0.3 });
  const p = a.pose(g.grab);
  const there = a.walkTo([1.4, 0], g.end + 2, { armSwing: 0 });
  let spread = 0;
  for (let f = g.end; f < there; f++) spread = Math.max(spread, Math.abs(dist(a.handPoint(f, 'L'), a.handPoint(f, 'R')) - 0.36));
  const miss = Math.max(dist(p.armL.end, [0.42, 0.15, -0.18]), dist(p.armR.end, [0.42, 0.15, 0.18]));
  check(`build "${name}" lifts a box with both hands and carries it`, miss < 0.02 && spread < 0.02, `hands miss by ${mm(miss)}, grip varies ${mm(spread)}`);
}
{
  const a = actor({ at: [-1, 0], facing: FACE.right });
  const b = actor({ at: [1, 0], facing: FACE.left, seed: 2 });
  const t = a.throwAt(b, 10);
  const c = b.receive(t);
  check('throwAt and receive: leaves one hand, lands in the other', dist(t.at(t.release), a.handPoint(t.release, t.side)) < 0.001 && dist(t.at(t.land), b.handPoint(c.catch, c.side)) < 0.02, `caught ${mm(dist(t.at(t.land), b.handPoint(c.catch, c.side)))} from the hand`);
}
{
  const p = flight([0, 1, 0], [1, 0.1, 0], 10, 30);
  check('flight: starts in the hand, rises, and stays where it lands', dist(p(5), [0, 1, 0]) < 1e-9 && p(20)[1] > 0.55 + 0.4 && dist(p(99), [1, 0.1, 0]) < 1e-9, `top at ${p(16)[1].toFixed(2)} m`);
}
{
  const a = actor({ at: [-0.45, 0], facing: FACE.right });
  const b = actor({ at: [0.45, 0], facing: FACE.left, look: ROLES.child });
  const h = a.highFive(b, 10);
  const gap = Math.min(...(['L', 'R'] as const).flatMap((s) => (['L', 'R'] as const).map((r) => dist(a.handPoint(h.hit, s), b.handPoint(h.hit, r)))));
  check('highFive: hands meet on the hit frame, even with a child', gap < 0.03, `${mm(gap)} apart`);
}
{
  const a = actor({ at: [-0.25, 0], facing: FACE.right });
  const b = actor({ at: [0.25, 0], facing: FACE.left, seed: 2 });
  const h = a.hug(b, 10);
  const p = b.pose(h.close + 15);
  const behind = (['L', 'R'] as const).map((s) => dot(sub(a.handPoint(h.close + 15, s), p.hips), forwardOf(p.yaw)));
  // One hand lies low on the back, the other at the shoulder: that one is less far behind.
  check('hug: both hands reach round the back', Math.min(...behind) < -0.05 && behind.every((d) => d < -0.025) && !a.problems.length, `hands ${behind.map((d) => mm(-d)).join(' and ')} behind`);
}
{
  const keys: Vec3 = [0, 0.75, 0.42];
  const a = actor({}).sit(0, { height: 0.42 }).type(16, 90, { at: keys });
  let far = 0;
  for (let f = 30; f < 85; f++) for (const s of ['L', 'R'] as const) far = Math.max(far, dist(a.handPoint(f, s), keys));
  check('sit and type: hands stay on the keyboard', far < 0.17, `furthest ${mm(far)}`);
  const c = actor({}).cry(5, 60);
  check('cry: tears run, then stop with the next face', (c.pose(30).face.tears ?? 0) > 0.5 && (c.face('smile', 70).pose(80).face.tears ?? 0) === 0, `tears ${c.pose(30).face.tears}`);
}

{
  let worst = 0;
  let outside = false;
  let shut = 1;
  for (let seed = 1; seed < 9; seed++) for (const speed of [0.8, 1, 1.4]) {
    const a = actor({ seed, speech: { speed } }).face('happy', 0);
    a.talk(10, 80);
    for (let f = 0; f < 95; f++) {
      const [p, q] = [a.pose(f).face, a.pose(f + 1).face];
      worst = Math.max(worst, Math.abs(p.mouthOpen - q.mouthOpen));
      if (!!p.talking !== (f >= 10 && f < 80)) outside = true;
    }
    shut = Math.min(shut, 1 - a.pose(80).face.mouthOpen);
  }
  check('talk: the jaw glides, shuts at the end, and "talking" is set only during the line', worst < 0.45 && !outside && shut === 1, `largest change ${worst.toFixed(2)} per frame`);
}

// ---------------------------------------------------------------- 3D style
{
  const finite = (g: { getAttribute: (n: string) => { array: ArrayLike<number> } } | null) => !g || Array.from(g.getAttribute('position').array).every(Number.isFinite);
  const b = actor({}).build;
  let made = 0;
  const bad: string[] = [];
  const t0 = performance.now();
  for (const hair of HAIRS) for (const hat of HATS) {
    const look = character({ hair: { style: hair, color: '#3a2620' }, hat: { style: hat, color: '#c94b32' }, outfit: { style: 'plain', color: '#1f9d8f' }, glasses: true, beard: '#3a2620', moustache: '#3a2620' });
    made++;
    if (!finite(buildGear(look, b)) || !finite(buildTail(look, b))) bad.push(`${hair}+${hat}`);
  }
  for (const outfit of OUTFITS) for (const [n, build] of Object.entries(BUILDS)) {
    made++;
    if (!finite(buildOutfit(character({ outfit: { style: outfit, color: '#1f9d8f' } }), { ...b, ...build }))) bad.push(`${outfit}+${n}`);
  }
  if (!finite(buildSkull(b)) || !finite(buildTorso(b))) bad.push('skull or torso');
  check('every hair, hat and outfit has a 3D shape', !bad.length, bad.join(', ') || `${made} combinations, ${((performance.now() - t0) / made).toFixed(1)} ms each`);
}
{
  let deepest = 0;
  let ends = 0;
  for (const [, build] of Object.entries(BUILDS)) {
    const a = actor({ build, facing: 0.4 }).laugh(5, 60).handsOnHips(70, 100).think(110, 140);
    const g = makeLimbs();
    for (const f of [20, 40, 85, 125]) {
      const p = a.pose(f);
      const F = torsoFrame(p);
      for (const s of ['L', 'R'] as const) {
        const d = sub(solidHand(p, s), F.at);
        const [w, dp] = beanOf(p.build).at(dot(d, F.y) / F.tall);
        deepest = Math.max(deepest, 1 - Math.hypot(dot(d, F.x) / (w * F.fat), dot(d, F.z) / (dp * F.fat)));
      }
      poseLimbs(g, p);
      if (!Array.from(g.getAttribute('position').array).every(Number.isFinite)) ends++;
    }
  }
  // Every limb piece must face outward, or it shows as a hole. Volume is positive when it does.
  const g = makeLimbs();
  poseLimbs(g, actor({}).pose(0));
  const [P, I] = [g.getAttribute('position').array, g.index!.array];
  const at = (i: number): Vec3 => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const volume = new Map<number, number>();
  const root = Array.from({ length: P.length / 3 }, (_, i) => i);
  const top = (i: number): number => (root[i] === i ? i : (root[i] = top(root[i])));
  for (let i = 0; i < I.length; i += 3) root[top(I[i + 1])] = top(I[i]), root[top(I[i + 2])] = top(I[i]);
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [at(I[i]), at(I[i + 1]), at(I[i + 2])];
    volume.set(top(I[i]), (volume.get(top(I[i])) ?? 0) + a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]));
  }
  check('3D limbs: every piece faces outward', volume.size === 10 && [...volume.values()].every((v) => v > 0), `${volume.size} pieces`);
  check('3D hands rest on the body, never inside it', deepest <= 0 && !ends, `closest ${(-deepest * 100).toFixed(0)}% outside`);
}

// ---------------------------------------------------------------- your own parts and moves
{
  defineHat('halo', { line: 9, sculpt: (s, p) => { s.ball(p.on(0, 1.5, 1.4), 0.2, { color: p.color }); } });
  definePart('horns', { sculpt: (s, p) => { s.ball(p.on(0.5, 1, 1.1), 0.1, { color: p.color }); } });
  defineOutfit('dress', { paint: (c) => c.band(0, 0.2, c.accent) });
  defineBuild('giraffe', { torso: 0.9, shoulder: 0.8, headTall: 1.3 });
  const look = character({ build: 'giraffe', hat: { style: 'halo', color: '#ffd23f' }, outfit: { style: 'dress', color: '#d65a86' }, parts: [{ style: 'horns', color: '#ffffff' }] });
  const a = actor({ look });
  const worn = wornParts(look, a.build);
  check('custom hat, part, outfit and build are accepted', worn.length === 2 && worn.every((w) => partSculpt(w, a.build)!.mesh().idx.length > 0) && a.build.torso === 0.9, `${worn.map((w) => w.name).join(', ')}`);
  defineWalk('moonwalk', { step: 0.3, sway: 0.1 });
  defineExpression('proud', { eyes: 'closed', mouth: 'smile', brow: 0.8 });
  defineAction<{ times?: number }>('double jump', (x, t, { times = 2 }) => { for (let i = 0; i < times; i++) x.jump(t + i * 30, 0.2); return t + times * 30; });
  const there = a.walkTo([1, 0], 0, { style: 'moonwalk' });
  const end = a.face('proud', 5).act('double jump', there + 2);
  check('custom walk, expression and action play', motion(a, 0, there).slide < 0.0005 && a.pose(20).face.mouth === 'smile' && end === there + 62, `ends at ${end}`);
  const say = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as Error).message; } };
  const typo = say(() => character({ hat: { style: 'hallo', color: '#ffffff' }, outfit: { style: 'plain', color: '#ffffff' } }));
  check('a typo suggests the closest name, custom ones included', typo.includes('Did you mean "halo"') && typo.includes('defineHat'), typo.split('\n')[1]?.slice(0, 60) ?? 'no error');
  check('unknown walks, faces and actions explain themselves', [() => a.walkTo([9, 0], 200, { style: 'snek' }), () => a.face('hapy', 1), () => a.act('double jmp', 1)].every((f) => say(f).includes('Did you mean')), say(() => a.face('hapy', 1)).slice(0, 60));
}
// ---------------------------------------------------------------- classes, inheritance and traits
{
  const say = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as Error).message; } };
  const pose = (a: Actor, f = 40) => JSON.stringify(a.pose(f));
  class Guard extends Person {
    static design: DesignChanges = { hat: { style: 'police', color: '#33405f', accent: '#1b2236' }, outfit: { style: 'uniform', color: '#c4a36a', accent: '#f2c33d' } };
    walkStyle = 'strut';
    restFace = 'bored';
    restHands = { R: { right: 0.1, up: 0.12, forward: -0.16 } };
    voice = { name: 'deep', pitch: 0.9 };
    salute(t: number): number {
      this.hand('R', t, (f) => this.bodyPoint(f, 0.2, 0.8, 0.2), { frames: 6, until: t + 24 });
      return t + 34;
    }
  }
  class Captain extends Guard {
    static design: DesignChanges = { hat: { color: '#7a1f2b' }, moustache: '#33272a', build: 'boss' };
    energy = 0.5;
    startle(t: number): this {
      super.startle(t);
      return this.face('bored', t + 10);
    }
  }
  class Chief extends Captain {
    static design: DesignChanges = { hat: { accent: '#f2c33d' }, parts: [{ style: 'backpack', on: 'body', color: '#4f8a4a' }] };
    voice = { ...new Captain().voice, pitch: 0.7 };
  }
  const chief = new Chief({ at: [0, 0], facing: FACE.right });
  const hat = chief.look.hat;
  check('classes: a grandchild merges every level of the design', hat.style === 'police' && hat.color === '#7a1f2b' && hat.accent === '#f2c33d' && chief.look.outfit.style === 'uniform' && !!chief.look.moustache && chief.build.head === BUILDS.boss.head, `hat ${JSON.stringify(hat)}`);
  check('classes: personality and actions are inherited', chief.trait('walkStyle') === 'strut' && chief.trait('energy') === 0.5 && chief.pose(0).face.eyes === 'squint' && chief.salute(10) === 44 && chief.voice.name === 'deep' && chief.voice.pitch === 0.7, `walks "${chief.trait('walkStyle')}", rests "${chief.trait('restFace')}"`);
  const calm = new Captain({ facing: 0.3 });
  calm.startle(20);
  const loud = new Guard({ facing: 0.3, look: { build: 'boss' } }).startle(20);
  const rise = (a: Actor) => a.pose(23).hips[1] - a.pose(0).hips[1];
  check('classes: an override can call super', calm.pose(23).face.eyes === 'wide' && calm.pose(35).face.eyes === 'squint' && rise(calm) < rise(loud) * 0.7, `hops ${mm(rise(calm))} instead of ${mm(rise(loud))}`);

  const before = Guard.design;
  Guard.design = { ...before, outfit: { style: 'uniform', color: '#2c4a86' } };
  const changed = new Chief().look.outfit.color;
  Guard.design = before;
  check('classes: changing a parent changes its children', changed === '#2c4a86' && new Chief().look.outfit.color === '#c4a36a', `outfit became ${changed}`);

  const odd = new Chief({ look: { hat: { color: '#ffffff' }, moustache: null }, build: { hip: 0.5 }, walkStyle: 'sneak', restFace: 'happy' });
  check('classes: one instance can differ without touching its class', odd.look.hat.color === '#ffffff' && odd.look.hat.style === 'police' && !odd.look.moustache && odd.build.hip === 0.5 && odd.trait('walkStyle') === 'sneak' && odd.pose(0).face.eyes === 'happy' && new Chief().look.hat.color === '#7a1f2b' && !!new Chief().look.moustache, 'hat, moustache, build, walk and face');

  const script = (a: Actor) => { const n = a.walkTo([1, 0.3], 0); a.turnTo(0, n + 1); a.startle(n + 14).wave(n + 44); a.talk(n + 50, n + 90); return a; };
  const short = script(actor({ look: designOf(Guard), walkStyle: 'strut', restFace: 'bored', restHands: { R: { right: 0.1, up: 0.12, forward: -0.16 } }, facing: FACE.right }));
  const full = script(new Guard({ facing: FACE.right }));
  check('classes and the short form give identical results', JSON.stringify(short.look) === JSON.stringify(full.look) && Array.from({ length: 150 }, (_, f) => f).every((f) => pose(short, f) === pose(full, f)), '150 frames compared');
  check('extend: the original design is untouched', ROLES.officer.extend({ hat: { color: '#ffffff' }, glasses: true }).hat.style === 'police' && ROLES.officer.hat.color === '#33405f' && !ROLES.officer.glasses && ROLES.student.extend({ hat: null }).hat.style === 'none', 'nested change, new key and removal');
  const plain = actor({ look: ROLES.officer });
  check('a base Person looks like the default actor', JSON.stringify(new Person().look) === JSON.stringify(character({ outfit: { style: 'plain', color: '#6d7a92' } })) && pose(new Person()) === pose(actor()) && plain.constructor.name === 'Actor', 'same look and pose');

  class Wrong extends Captain { static design: DesignChanges = { hat: { style: 'polise' }, outfit: { color: 'red' } }; }
  class Child extends Wrong {}
  const oops = say(() => new Child());
  check('errors name the class and the part', oops.includes('Wrong.design') && oops.includes('parent of Child') && oops.includes('Did you mean "police"') && oops.includes('outfit.color'), oops.split('\n').slice(0, 2).join(' ').slice(0, 90));
  check('a wearable used as a hat is explained', say(() => character({ hat: { style: 'wizard hat', color: '#ffffff' } })).includes('wear: [{ style: "wizard hat" }]'), 'points to wear');
  check('errors catch a misspelt part of a design', say(() => ROLES.king.extend({ hatt: { color: '#ffffff' } } as never)).includes('Did you mean "hat"'), 'hatt');

  class Hound extends Animal { static design: DesignChanges = fur('#8a6a4a'); }
  class SkyHound extends carriesBag(canFly(Hound)) { static design: DesignChanges = { parts: [{ style: 'backpack', color: '#c23b32' }, { style: 'snout', remove: true }] }; }
  const dog = new SkyHound({ facing: 0.4 });
  const landed = dog.fly(10, 90);
  const took = dog.takeOut(landed + 4);
  const parts = dog.look.parts!.map((p) => p.style);
  check('traits: a flying, bag-carrying animal has every ability and part', dog.pose(50).root[1] === 0 && dog.pose(50).footL.ankle[1] > 0.3 && motion(dog, 0, took.end + 20).slide < 0.0005 && parts.includes('wing left') && parts.includes('ears') && !parts.includes('snout') && dog.look.parts!.find((p) => p.style === 'backpack')!.color === '#c23b32', parts.join(', '));
  check('traits: the class they were added to is unchanged', !new Hound().look.parts!.some((p) => p.style === 'wing left') && !('fly' in new Hound()), new Hound().look.parts!.map((p) => p.style).join(', '));

  let slide = 0;
  let smooth = 0;
  for (const a of [new Chief({ facing: FACE.right }), new Robot({ facing: FACE.right }), new SkyHound({ facing: FACE.right })]) {
    a.idle(0, 80);
    const n = a.walkTo([1.5, 0], 90);
    a.act('double jump', n + 4);
    const m = motion(a, 0, n + 80);
    slide = Math.max(slide, m.slide);
    smooth = Math.max(smooth, m.jump);
  }
  check('classes: idling, walking and custom actions keep planted feet still', slide < 0.0005 && smooth < 0.5, `worst slide ${mm(slide)}, fastest joint ${mm(smooth)}`);

  // Both styles draw from the same look, build and pose, so check that each can build every level.
  const styles = [new Guard(), new Chief(), new Robot(), dog].every((a) => {
    const flat = wornParts(a.look, a.build).every((w) => partSculpt(w, a.build)!.mesh().idx.length > 0);
    const g = makeLimbs(a.look.art);
    poseLimbs(g, a.pose(30), a.look.art);
    return flat && Array.from(g.getAttribute('position').array).every(Number.isFinite) && buildSkull(a.build).getAttribute('position').count > 100 && (buildGear(a.look, a.build)?.getAttribute('position').count ?? 1) > 0;
  });
  check('classes: every level builds in 2D and 3D', styles && new Guard({ style: '3d' }).style === '3d', 'guard, chief, robot, flying dog');
  check('old CAST names still work', CAST.raju === ROLES.student && CAST.kid === ROLES.child && CAST.chaiwala.outfit.style === 'apron', `${Object.keys(CAST).length} names`);
  const core = ['actor', 'draw', 'cast', 'design', 'person', 'traits', 'shape', 'custom'].map((f) => `src/engine/${f}.ts`).concat(['Character', 'Character3D', 'Figure', 'hands'].map((f) => `src/engine/${f}.tsx`));
  check('the core knows no ready-made characters', core.every((f) => !/presets|ROLES|CAST/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''))), `${core.length} files`);
}
// ---------------------------------------------------------------- wardrobe and library
/** A stand-in for a canvas that notices broken numbers. Draws the character from one side in 2D. */
let broken = 0;
const note = (v: unknown) => { if (typeof v === 'number' && !Number.isFinite(v)) broken++; };
(globalThis as Record<string, unknown>).Path2D ??= new Proxy(class {}, { construct: () => new Proxy({}, { get: () => (...a: unknown[]) => a.forEach(note) }) });
const paper = () => new Proxy({ canvas: { width: 300, height: 500 } } as Record<string, unknown>, {
  get: (t, k: string) => (k in t ? t[k] : (...a: unknown[]) => { a.forEach(note); return k.includes('Gradient') ? { addColorStop: note } : undefined; }),
  set: (t, k: string, v) => { note(v); t[k] = v; return true; },
}) as unknown as CanvasRenderingContext2D;
const draws2D = (a: Actor, f: number) => {
  const p = a.pose(f);
  const view = cameraView(p.root, [1, 1.4, 5]);
  const area = poseArea(p, view, a.look);
  broken = 0;
  drawCharacter(paper(), p, a.look, view, area, { lightFrom: -1 });
  return broken === 0 && Object.values(area).every(Number.isFinite);
};
const builds3D = (a: Actor, f: number) => {
  const p = a.pose(f);
  const g = makeLimbs(dressedArt(a.look));
  poseLimbs(g, p, dressedArt(a.look));
  const ok = (x: { getAttribute: (n: string) => { array: ArrayLike<number> } } | null) => !x || Array.from(x.getAttribute('position').array).every(Number.isFinite);
  const hang = drape(p, torsoFrame(p));
  return ok(g) && ok(buildGear(a.look, a.build)) && ok(buildOutfit(a.look, a.build)) && wornParts(a.look, a.build).every((w) => {
    const m = partSculpt(w, a.build)?.mesh();
    return !m || (Array.from(m.pos).every(Number.isFinite) && m.pieces.every((q) => !q.hang || hang([m.pos[q.v0 * 3], m.pos[q.v0 * 3 + 1], m.pos[q.v0 * 3 + 2]]).at.every(Number.isFinite)));
  });
};
{
  const bad: string[] = [];
  let n = 0;
  for (const item of wardrobeList()) for (const [name, build] of Object.entries(BUILDS)) {
    const a = actor({ look: character({ build, wear: [{ style: item.id }] }), facing: n % 5 }).sit(0, { height: 0.3 });
    n++;
    if (!draws2D(a, 30) || !builds3D(a, 30)) bad.push(`${item.id} on ${name}`);
  }
  check('every wearable fits every build, in 2D and 3D', !bad.length, bad.slice(0, 5).join(', ') || `${wardrobeList().length} pieces, ${n} fittings`);
}
{
  const bad: string[] = [];
  const names = Object.keys(ROLES) as RoleName[];
  for (const name of names) for (const f of [0, 25, 60]) {
    const a = role(name, { facing: f / 12 });
    a.walkTo([1, 0], 0);
    a.idle(50, 100);
    if (!draws2D(a, f) || !builds3D(a, f)) bad.push(`${name} at ${f}`);
  }
  const kinds = new Set(names.map((n) => JSON.stringify(ROLES[n])));
  const told = names.every((n) => ROLE_INFO[n].about.length > 10 && ROLE_INFO[n].tags.length >= 3);
  check('every ready-made character draws and builds, standing and walking', !bad.length && kinds.size === names.length && told, bad.slice(0, 5).join(', ') || `${names.length} characters`);
  const shades = names.every((n) => { const [a, b] = [ROLES[n], ROLES[n].extend({ outfit: { color: '#123456' } })]; return b.outfit.color === '#123456' && a.outfit.color !== '#123456' && JSON.stringify(a.wear) === JSON.stringify(b.wear) && JSON.stringify(a.hair) === JSON.stringify(b.hair); });
  check('recolouring one thing changes nothing else', shades, 'outfit colour, on every character');
}
{
  const d = character({ wear: [{ style: 'tshirt', color: '#e4573f', logo: 'star' }, { style: 'scarf' }, { style: 'trousers', color: '#3f4a63' }, { style: 'sunglasses' }, { style: 'cap', color: '#2c4a86' }] });
  const e = d.extend({ wear: [{ style: 'sweater' }, { style: 'scarf', color: '#ffffff' }, { style: 'wizard hat' }, { style: 'glasses' }, { style: 'trousers', remove: true }] });
  const worn = e.wear!.map((w) => w.style).sort().join();
  check('wearables: a new piece takes its slot and leaves the rest', worn === 'scarf,sweater,wizard hat' && e.wear!.find((w) => w.style === 'scarf')!.color === '#ffffff' && e.hat.style === 'none' && !!e.glasses && !e.sunglasses && d.hat.style === 'cap' && d.wear!.length === 3, worn);
  const layers = character({ wear: [{ style: 'scarf' }, { style: 'blazer' }, { style: 'checked shirt' }, { style: 'school bag' }, { style: 'flower' }] });
  const art = dressedArt(layers);
  check('wearables: shirt, jacket, scarf, bag and flower together', layers.wear!.length === 5 && art.sleeves?.color === '#26324f' && draws2D(actor({ look: layers }), 5) && builds3D(actor({ look: layers }), 5), 'the jacket sleeve is on top');
  defineWearable('test apron', { slot: 'over', color: '#ffffff', make: (t) => { t.panel(-0.9, 0.9, 0, 0.7, t.color).pocket(0, 0.3).text('HI', { h: 0.55 }).stripes(3).belt('#4a3226').skirt(t.color, { to: -0.3 }); } });
  const own = actor({ look: ROLES.student.extend({ wear: [{ style: 'test apron' }] }) });
  check('wearables: a new one made with the tailor works in both styles', draws2D(own, 3) && builds3D(own, 3) && wornParts(own.look, own.build).some((w) => (partSculpt(w, own.build)?.mesh().idx.length ?? 0) > 100), 'panel, pocket, text, stripes, belt and skirt');
  let typo = '';
  try { character({ wear: [{ style: 'scraf' }] }); } catch (x) { typo = (x as Error).message; }
  check('wearables: a typo is explained', typo.includes('Did you mean "scarf"') && typo.includes('defineWearable'), typo.split('\n')[1]?.slice(0, 60) ?? '');
}
{
  // Skirts: every point stays above the floor, and both legs stay inside.
  let low = 1;
  let out = 0;
  for (const pose of ['walk', 'sit', 'bow'] as const) {
    const a = role('princess', { facing: 0.4 });
    if (pose === 'walk') a.walkTo([1.5, 0.5], 0);
    if (pose === 'sit') a.sit(0, { height: 0.4 });
    if (pose === 'bow') a.bow(0, 60);
    const gown = wornParts(a.look, a.build).find((w) => w.name === 'gown')!;
    const m = partSculpt(gown, a.build)!.mesh();
    for (let f = 5; f < 40; f += 5) {
      const p = a.pose(f);
      const put = drape(p, torsoFrame(p));
      for (const q of m.pieces) if (q.hang) for (let i = q.v0; i < q.v1; i += 7) low = Math.min(low, put([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]).at[1]);
      // The ring at knee height must reach past each knee.
      const y = -a.build.hip * 0.5;
      const ring = Array.from({ length: 24 }, (_, i) => put([Math.sin((i / 24) * Math.PI * 2) * 0.2, y, Math.cos((i / 24) * Math.PI * 2) * 0.2]));
      for (const leg of [p.legL, p.legR]) {
        const knee = [0, 1, 2].map((i) => leg.mid[i] * 0.7 + (leg.a[i] + leg.end[i]) * 0.15) as Vec3;
        const d = sub(knee, ring[0].core);
        const best = Math.max(...ring.map((v) => { const r2 = sub(v.at, v.core); const l = Math.hypot(...r2); return l - dot(d, r2) / l; }));
        out = Math.max(out, -best);
      }
    }
  }
  check('skirts stay above the floor and around the legs', low > 0 && out <= 0, `lowest point ${mm(low)}`);
}
{
  const names = (q: string) => findRoles(q).map((x) => x.name);
  check('findRoles: search by place, age and mood', names('india old').includes('grandmother') && names('villain')[0] !== undefined && names('space').includes('astronaut') && names('wizard')[0] === 'wizard' && !names('qwertyuiop').length, names('india old').join(', '));
  const shaved = role('wizard', { look: ROLES.wizard.extend({ beard: null }) });
  check('role: a finished design replaces the look, changes are laid over it', !shaved.look.beard && !!role('wizard', { look: { skin: '#ffe0c0' } }).look.beard && shaved.trait('restFace') === 'curious', 'the beard stays off');
  class Witch extends roleClass('wizard') { static design: DesignChanges = { beard: null, moustache: null, wear: [{ style: 'robe', color: '#2f7f4b' }] }; walkStyle = 'strut'; }
  const w = new Witch({ facing: 0.5 });
  const plain = role('wizard');
  check('roleClass: a class built on a ready-made character', !w.look.beard && w.look.wear!.length === 2 && w.look.wear!.find((x) => x.style === 'robe')!.stars === true && w.trait('walkStyle') === 'strut' && w.trait('restFace') === 'curious' && !!plain.look.beard && w.greet(plain, 5) > 20, 'keeps the hat and stars, changes the colour');
}
{
  const files = fs.readdirSync('src/engine', { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
  const bad = files.flatMap((f) => [...fs.readFileSync(`src/engine/${f}`, 'utf8').matchAll(/from '([^.'][^']*)'/g)].map((m) => m[1]).filter((m) => !['react', 'three', '@react-three/fiber'].includes(m)).map((m) => `${f}: ${m}`));
  const impure = files.filter((f) => /Math\.random\(|Date\.now\(|useFrame\(/.test(fs.readFileSync(`src/engine/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')));
  check('the engine imports only three, react and @react-three/fiber, and has no clocks or random numbers', !bad.length && !impure.length, [...bad, ...impure].join(', ') || `${files.length} files`);
}

{
  // Speech from text: the lips meet for b and m, round for oo, and rest outside the line.
  const words = ['bhaiya', 'mujhe', 'ooh', 'chai'].map((text, k) => ({ text, from: k * 14, to: k * 14 + 12 }));
  const track = mouthTrack({ frames: 56, words });
  const lips = (sound: string) => track.sounds.filter((q) => q.sound === sound).map((q) => Math.min(...[-2, -1, 0, 1, 2].map((d) => track.at(Math.round(q.from) + d).jaw)));
  const shut = [...lips('b'), ...lips('bh'), ...lips('m')];
  check('speech: lips close for b and m', shut.length >= 2 && shut.every((j) => j < 0.06), `${shut.length} sounds, widest ${Math.max(...shut).toFixed(3)}`);
  const round = Math.max(...Array.from({ length: 12 }, (_, k) => track.at(28 + k).round));
  check('speech: lips round for oo', round > 0.6, `roundness ${round.toFixed(2)}`);
  let jump = 0;
  for (let f = 0; f < 60; f++) jump = Math.max(jump, Math.abs(track.at(f + 1).jaw - track.at(f).jaw));
  check('speech: the jaw glides', jump < 0.62, `largest step ${jump.toFixed(2)}`);
  const a = actor({ seed: 2 });
  a.talk(10, 66, Object.assign((t: number) => track.at(t - 10).jaw, { mouth: (t: number) => track.at(t - 10) }));
  check('speech: shapes only while talking', !a.pose(2).face.lips && !!a.pose(30).face.lips && !a.pose(80).face.lips, 'silent before and after the line');
  const y = actor({ seed: 2 }).say('Namaste! Mera naam robot hai.', 10, 90);
  const shapes = new Set(Array.from({ length: 80 }, (_, k) => JSON.stringify(y.pose(10 + k).face.lips)));
  check('say: words give many different shapes', shapes.size > 20, `${shapes.size} shapes in 80 frames`);
  const n = actor({ seed: 2 });
  n.talk(10, 66, () => 0.5);
  check('speech: loudness-only talk still works', n.pose(30).face.talking === true && n.pose(30).face.mouthOpen > 0.3 && !n.pose(30).face.lips, `open ${n.pose(30).face.mouthOpen.toFixed(2)}`);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
{
  // Whatever the seed, nobody blinks in the first moment of a shock. Everybody still blinks in a calm face.
  let early = 0;
  let calm = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const a = actor({ look: ROLES.student, at: [0, 0], seed });
    a.face('smile', 0).face('shock', 60).lookAt([3, 1, 0], 70);
    for (let f = 0; f < 60; f++) if (a.pose(f).face.blink) calm++;
    for (let f = 60; f < 105; f++) if (a.pose(f).face.blink) early++;
  }
  check('eyes stay open in a shock', early === 0 && calm > 0, `${early} blinks in the shock, ${calm} before it`);
}
// ---- lying in and on things
const hospital: Berth = { head: [-0.98, 0.655, 0], foot: [0.97, 0.655, 0], pillow: [-0.76, 0.93, 0], rise: 0.5, width: 0.92, sling: true, hang: 0.07 };
const home: Berth = { head: [0, 0.525, -0.95], foot: [0, 0.525, 0.95], pillow: [0, 0.61, -0.74], width: 1.09, hang: 0.2 };
const bench: Berth = { head: [-0.75, 0.45, 0], foot: [0.75, 0.45, 0], width: 0.45, either: true };
const toViewer = (p: Pose) => headFrame(p.headYaw, p.headPitch, p.headRoll).F;
for (const [name, bed] of Object.entries({ hospital, home, bench })) for (const [size, build] of [['usual', undefined], ...Object.entries(BUILDS)] as const) {
  const a = actor({ at: [3, 1], build });
  a.lieOn(0, bed);
  const p = a.pose(0);
  const top = bed.foot[1];
  const r = p.build.head * Math.max(p.build.headTall ?? 1, p.build.headWide ?? 1);
  const lowest = Math.min(...[p.hips, p.torsoTop].map((q) => q[1] - 0.09), p.legL.mid[1], p.legR.mid[1], p.footL.ankle[1], p.footR.ankle[1], p.armL.end[1], p.armR.end[1]);
  const rests = bed.pillow ? dist(p.headCenter, bed.pillow) : p.headCenter[1] - top;
  check(`${name} bed, ${size}: the body is on the mattress, the head on the pillow`, lowest > top - 0.005 && rests > r * 0.8 && rests < r * 1.05, `lowest ${mm(lowest - top)} over it, head ${mm(rests)} from the pillow, radius ${mm(r)}`);
  check(`${name} bed, ${size}: the face can be read by the viewer`, toViewer(p)[2] > 0.6 && toViewer(p)[2] < 0.97, `${toViewer(p).map((v) => v.toFixed(2))}`);
}
{
  const still = actor({ at: [4, 4] });
  still.lieOn(0, hospital, { leg: 'up', cast: true });
  const p = still.pose(0);
  check('leg up: one foot hangs high, the other lies', Math.max(p.footL.ankle[1], p.footR.ankle[1]) > 1.05 && Math.min(p.footL.ankle[1], p.footR.ankle[1]) < 0.72, `${mm(p.footL.ankle[1])}, ${mm(p.footR.ankle[1])}`);
  check('leg up: a hospital bed has a sling, a cushion can be asked for', p.bed?.hold === 'sling' && (() => { const b = actor({}); b.lieOn(0, bench, { leg: 'up' }); return b.pose(0).bed?.hold === 'cushion'; })(), '');
  const way = (o: object) => { const a = actor({}); a.lieOn(0, bench, o); return a.pose(0).headCenter[0] - a.pose(0).hips[0]; };
  check('the head lies left, or right when asked', way({}) < -0.5 && way({ head: 'right' }) > 0.5, `${way({}).toFixed(2)}, ${way({ head: 'right' }).toFixed(2)}`);
  const wrong = actor({}); wrong.lieOn(0, hospital, { head: 'right' });
  check('a head on the side without a pillow is reported', /pillow/.test(wrong.problems.join()), wrong.problems.join());
  still.lookAt([2, 1.4, 1], 5).point([1.5, 1.4, 1], 20, 20);
  check('somebody who lies can look and point', toViewer(still.pose(40))[0] > toViewer(p)[0] + 0.1 && dist(still.handPoint(34, 'R'), p.armR.end) > 0.2, `${toViewer(still.pose(40)).map((v) => v.toFixed(2))}`);
}
{
  const a = actor({ at: [1.6, 1.4], facing: FACE.camera });
  const { down, end } = a.lieOn(10, hospital, { until: 160 });
  const again = a.walkTo([2, 1.4], end);
  let [jump, slide] = [0, 0];
  for (let f = 0; f < again + 10; f++) {
    const [p, q] = [a.pose(f), a.pose(f + 1)];
    joints(q).forEach((j, i) => (jump = Math.max(jump, dist(joints(p)[i], j))));
    for (const k of ['footL', 'footR'] as const) if (p[k].planted && q[k].planted) slide = Math.max(slide, Math.min(dist(p[k].ankle, q[k].ankle), dist(p[k].toe, q[k].toe)));
  }
  check('to bed and up again: no jumps, no sliding feet', jump < 0.26 && slide < 0.0005, `fastest joint ${mm(jump)}, slide ${mm(slide)}`);
  check('to bed and up again: lies, then stands on the floor', Math.abs(a.pose(down).hips[1] - 0.655) < 0.2 && Math.abs(a.pose(end).hips[1] - 0.67) < 0.03 && a.pose(end).footL.ankle[1] < 0.03, `${mm(a.pose(end).hips[1])}`);
  check('nothing to complain about', !a.problems.length, a.problems.join());
}
{
  const a = actor({});
  a.lieOn(0, home);
  a.blanket('chest', 0).blanket('over', 30);
  const cover = (f: number) => {
    const p = a.pose(f);
    const { pos } = p.blanket!.sheet;
    /** How far the cloth is above a point, or null where there is none. */
    return (q: Vec3) => { let best = 0.05; let y: number | null = null; for (let i = 0; i < pos.length; i += 3) { const d = Math.hypot(pos[i] - q[0], pos[i + 2] - q[2]); if (d < best) { best = d; y = pos[i + 1] - q[1]; } } return y; };
  };
  const [p, q] = [a.pose(10), a.pose(80)];
  const over = (f: number, pose: Pose, list: Vec3[]) => list.map((v) => cover(f)(v));
  const body = over(10, p, [p.legL.mid, p.legR.mid, p.footL.toe, p.footR.toe, p.hips]);
  check('blanket to the chest: over legs, toes and hips, not over the face', body.every((y) => y !== null && y > 0) && cover(10)(p.headCenter) === null && !p.blanket!.hides, body.map((y) => (y === null ? 'none' : mm(y))).join(', '));
  const face = cover(80)(q.headCenter);
  check('blanket over the face: the head is under it', face !== null && face > q.build.head && q.blanket!.hides, `${face === null ? 'none' : mm(face)}`);
  const edge = (f: number) => { const { sheet } = a.pose(f).blanket!; const z = (i: number) => sheet.pos[i * 3 + 2]; return z(Math.floor(sheet.cols / 2)); };
  check('it comes up with the hands', edge(42) > edge(50) && edge(50) > edge(58) && a.pose(50).blanket!.under.L === 'fist' && Math.abs(a.handPoint(50, 'L')[2] - edge(50)) < 0.12, `edge ${edge(42).toFixed(2)} ${edge(50).toFixed(2)} ${edge(58).toFixed(2)}, hand ${a.handPoint(50, 'L')[2].toFixed(2)}`);
  check('the same frame gives the same cloth', JSON.stringify([...a.pose(47).blanket!.sheet.pos]) === JSON.stringify([...a.pose(47).blanket!.sheet.pos]), '');
  const s = actor({}); s.sit(-20, { height: 0.46 }); s.blanket('chin', 0);
  const c = s.pose(0);
  check('somebody who sits has it over the lap', Boolean(c.blanket) && Math.max(...Array.from(c.blanket!.sheet.pos).filter((_, i) => i % 3 === 1)) < c.headCenter[1], '');
  let message = '';
  try { a.blanket('nase' as never, 90); } catch (e) { message = String(e); }
  check('a wrong place for the edge is explained', Object.keys(COVERS).every((k) => message.includes(k)), message);
}
{
  let worst = 0;
  for (const [y, p, r] of [[0.4, -0.3, 1.2], [-1, 0.5, -2], [2.5, 0.2, 0.4]]) { const b = headAngles(headFrame(y, p, r)); worst = Math.max(worst, Math.abs(b.yaw - y), Math.abs(b.pitch - p), Math.abs(b.roll - r)); }
  const seen = headSeen(0.3, 0.2, 0, 0.3);
  check('angles of a tipped head go both ways', worst < 1e-9 && Math.abs(seen.turn) < 1e-9 && Math.abs(seen.nod - 0.2) < 1e-9 && Math.abs(seen.tip) < 1e-9, `${worst}`);
}
// ---- edges
{
  const a = actor({ at: [-1, 0], facing: FACE.right, ground: (x) => (x < 0.5 ? 0.6 : 0) });
  const end = a.walkTo([2, 0], 0);
  let jump = 0;
  let inside = 0;
  for (let f = 0; f < end + 10; f++) {
    const [p, q] = [a.pose(f), a.pose(f + 1)];
    joints(q).forEach((j, i) => (jump = Math.max(jump, dist(joints(p)[i], j))));
    for (const foot of [p.footL, p.footR]) inside = Math.max(inside, (foot.floor ?? 0) - foot.ankle[1]);
  }
  check('over the edge of a platform: a jump, no fall through it', a.log.some((e) => e.kind === 'jump') && jump < 0.3 && inside < 0.02 && Math.abs(a.rootAt(end + 10)[1]) < 1e-6 && Math.abs(a.rootAt(5)[1] - 0.6) < 0.02, `fastest joint ${mm(jump)}, ${mm(inside)} inside`);
}
{
  // The face turns to the viewer while they lie down. It has to turn, not to jump there.
  const face = (p: Pose) => headFrame(p.headYaw, p.headPitch, p.headRoll).F;
  const most = (go: (a: Actor) => void) => { const a = actor({ facing: FACE.cameraRight }); go(a); let worst = 0; for (let f = 1; f < 140; f++) { const [u, v] = [face(a.pose(f - 1)), face(a.pose(f))]; worst = Math.max(worst, Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))); } return (worst * 180) / Math.PI; };
  const [down, asleep] = [most((a) => { a.lieDown(10, { until: 90 }); }), most((a) => { const r = a.lieDown(10); a.sleep(r.down + 4); })];
  check('lying down and falling asleep: the face turns without a jump', down < 7 && asleep < 7, `${down.toFixed(1)} and ${asleep.toFixed(1)} degrees in one frame at most`);
}
// ---- worn things
/** Is a point inside a closed mesh? Counts how often a ray to the outside goes through it. */
const insideOf = (P: ArrayLike<number>, tris: number[], p: Vec3): boolean => {
  const d: Vec3 = [0.5773, 0.6011, 0.5526];
  let hits = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k): Vec3 => [P[tris[i + k] * 3], P[tris[i + k] * 3 + 1], P[tris[i + k] * 3 + 2]]);
    const [e, g] = [sub(b, a), sub(c, a)];
    const h: Vec3 = [d[1] * g[2] - d[2] * g[1], d[2] * g[0] - d[0] * g[2], d[0] * g[1] - d[1] * g[0]];
    const det = dot(e, h);
    if (Math.abs(det) < 1e-14) continue;
    const s = sub(p, a);
    const u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q: Vec3 = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]];
    const v = dot(d, q) / det;
    if (v >= 0 && u + v <= 1 && dot(g, q) / det > 0) hits++;
  }
  return hits % 2 === 1;
};
{
  // Everything with shoes, in every pose: no part of the foot, leg or trouser may come out of the shoe or its shaft.
  const shoes = wardrobeList().filter((w) => dressedArt(character({ wear: [{ style: w.id }] })).feet).map((w) => w.id);
  let out = 0;
  let worst = '';
  let seen = 0;
  let loose = 0;
  let askew = 0;
  for (const id of shoes) for (const legs of [{ style: 'trousers' }, { style: 'shorts' }, { style: 'trousers', wide: 1.9 }]) {
    const look = character({ wear: [...(SLOTS[wardrobeList().find((w) => w.id === id)!.slot].on === 'foot' ? [legs] : []), { style: id }] });
    const art = dressedArt(look);
    const g = makeLimbs(art);
    for (const w of WEAR_POSES) {
      const { who, frame } = w.make({ look, facing: 0.6 });
      const p = who.pose(frame);
      poseLimbs(g, p, art);
      const P = g.getAttribute('position').array;
      const I = g.index!.array;
      const rings: number[][] = [];
      for (const n of g.userData.rings as number[]) { const from = rings.at(-1)?.[1] ?? 0; rings.push([from, from + (n - 1) * 14 * 6]); }
      const piece = (k: number) => Array.from(I.slice(rings[k][0], rings[k][1]));
      const cuffs = (art.cuffs ?? []).filter((c) => c.on === 'foot').length;
      const total = rings.length;
      for (const [s, foot, leg, shoe, limb] of [['L', p.footL, 6, 7, p.legL], ['R', p.footR, 8, 9, p.legR]] as const) {
        const up = limbFrameOf(p, s);
        const shaft = Array.from({ length: cuffs }, (_, i) => piece(total - cuffs * 2 + i * 2 + (s === 'L' ? 0 : 1)));
        const solid = [piece(shoe), ...shaft];
        const fit = dressLimb(limbPath(limb), 'foot', art);
        const tall = fit.bands.length ? fit.bands[0] : undefined;
        for (const v of new Set(piece(leg))) {
          const q: Vec3 = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
          const under = dot(sub(q, foot.ankle), up) < 0 && dist(q, foot.ankle) < 0.05;
          const within = tall && !tall.under && dist(q, tall.at[0]) < dist(tall.at[0], tall.at[tall.at.length - 1]) * 0.9;
          if (!under && !within) continue;
          seen++;
          if (!solid.some((t) => insideOf(P, t, q))) { out++; worst = `${id} with ${legs.style}, ${w.name}`; }
        }
        for (const b of fit.bands) {
          loose = Math.max(loose, ...b.r.map((r) => r - b.inner));
          const path = limbPath(limb);
          const [a, c] = [sub(b.at[b.at.length - 1], b.at[0]), sub(path[path.length - 4], path[path.length - 1])];
          askew = Math.max(askew, Math.acos(Math.min(1, dot(a, c) / Math.hypot(...a) / Math.hypot(...c))));
        }
      }
    }
  }
  check('feet stay inside their shoes, legs inside their boots, in every pose', shoes.length >= 5 && seen > 5000 && !out, `${out} of ${seen} points come out of ${shoes.length} kinds in ${WEAR_POSES.length} poses ${worst}`);
  check('boot shafts and cuffs fit the leg and bend with the shin', loose < 0.0145 && askew < 0.45, `at most ${mm(loose)} of room, ${((askew * 180) / Math.PI).toFixed(0)} degrees off a bent shin`);
}
{
  // Clothes in the hands: they hang from the hands, stay out of the body, never jump, and end exactly as the worn ones.
  let miss = 0;
  let missAt = '';
  let inside = 0;
  let insideAt = '';
  let fast = 0;
  let fastAt = '';
  let end = 0;
  let endAt = '';
  const wrong: string[] = [];
  const t0 = performance.now();
  let frames = 0;
  for (const [name, act] of Object.entries(HELD_ACTS)) for (const style of ['2d', '3d'] as const) {
    const a = act({ facing: 0.5, style });
    const on = a.marks.on;
    if (on !== undefined) {
      const has = (f: number) => JSON.stringify(a.thing.dressOf(a.who.look, f)).includes(`"${a.thing.name}"`);
      if (has(on - 1) || !has(on) || a.thing.shows(on) || !a.thing.shows(on - 1)) wrong.push(name);
    }
    if (a.thing.kind === 'hat') {
      if (on === undefined) continue;
      const p = a.who.pose(on);
      const h = a.thing.hatAt(on, p);
      const d = dist(h.at, p.headCenter) + Math.hypot(...h.turn);
      if (d > end) [end, endAt] = [d, name];
      continue;
    }
    let last: Float32Array | undefined;
    for (let f = 0; f < a.end; f++) {
      if (!a.thing.shows(f)) { last = undefined; continue; }
      frames++;
      const { x, pattern } = a.thing.at(f, style);
      const m = a.thing.misses(f, style);
      if (m > miss) [miss, missAt] = [m, `${name} ${f}`];
      if (last) for (let j = 0; j < x.length; j += 3) { const v = Math.hypot(x[j] - last[j], x[j + 1] - last[j + 1], x[j + 2] - last[j + 2]); if (!(v <= fast)) [fast, fastAt] = [v, `${name} ${f}`]; }
      last = Float32Array.from(x);
      const p = a.who.pose(f);
      const F = torsoFrame(p);
      const B = beanOf(p.build);
      let deep = 0;
      for (let j = 0; j < x.length; j += 3) {
        const d = sub([x[j], x[j + 1], x[j + 2]], F.at);
        const h = dot(d, F.y) / F.tall;
        if (h < 0.02 || h > B.y1 - 0.08) continue;
        const [w, dp] = B.at(h);
        if (Math.hypot(dot(d, F.x) / (w * F.fat), dot(d, F.z) / (dp * F.fat)) < 0.9) deep++;
      }
      if (deep / pattern.cloth.n > inside) [inside, insideAt] = [deep / pattern.cloth.n, `${name} ${f}`];
    }
    if (on !== undefined) { const d = a.thing.offBody(on, style); if (d > end) [end, endAt] = [d, `${name} ${style}`]; }
  }
  check('held cloth hangs from the hands', miss < 0.005, `at most ${mm(miss)} away (${missAt})`);
  check('held cloth stays outside the body', inside < 0.08, `at most ${(inside * 100).toFixed(0)}% of its points inside (${insideAt})`);
  check('held cloth never jumps', fast < 0.3, `fastest point ${mm(fast)} in one frame (${fastAt}); ${((performance.now() - t0) / frames).toFixed(1)} ms a frame`);
  check('putOn ends exactly as the worn garment, and only then it is worn', end < 0.004 && !wrong.length, `${mm(end)} off (${endAt}) ${wrong.join()}`);
  const [u, v] = [HELD_ACTS['jacket on']({}), HELD_ACTS['jacket on']({})];
  const late = u.thing.at(70, '2d').x;
  v.thing.at(20, '2d');
  const same = [70, 33, 70].every((f) => { const q = v.thing.at(f, '2d').x; return f !== 70 || q.every((n, i) => n === late[i]); });
  check('held cloth is the same in any order of frames', same, 'frame 70 asked first and last');
  let said = '';
  try { held(actor({}), 'boots'); } catch (e) { said = (e as Error).message; }
  check('what cannot be held is refused in plain words', /hand or foot/.test(said), said);
}
{
  // Fingers go round what they hold: on both sides of it, and not through it.
  const bad: string[] = [];
  let deepest = 0;
  for (const [name, x, z] of [['stick', 0.012, 0.012], ['bat', 0.024, 0.024], ['cup', 0.05, 0.05], ['bottle', 0.042, 0.042], ['phone', 0.045, 0.007]] as const) {
    const w = { x, z, cx: 0, cz: 0, top: 0.1 };
    for (const a of [0, 0.8, 2.4]) {
      const P = gripShape('auto', w, [Math.sin(a), 0, Math.cos(a)], 1, '#e8b84a')!.getAttribute('position');
      const side = [0, 0, 0, 0];
      for (let i = 0; i < P.count; i++) {
        const [px, pz] = [P.getX(i), P.getZ(i)];
        const flat = name === 'phone';
        const d = flat ? Math.max(Math.abs(px) - x, Math.abs(pz) - z) : Math.hypot(px, pz) - x;
        deepest = Math.max(deepest, -d);
        side[Math.floor((((Math.atan2(px, pz) - a) / (Math.PI * 2) + 1.125) % 1) * 4)]++;
      }
      const need = kindOf('auto', w) === 'handle' ? 4 : 3;
      if (side.filter((n) => n > 20).length < need) bad.push(`${name} ${side.join('/')}`);
    }
  }
  check('fingers and thumb close round what a hand holds', !bad.length && deepest < 0.02, bad.join(', ') || `from both sides, at most ${mm(deepest)} into it`);
}
{
  // Seen from any side, a ribbon stays on its hat and a poncho or belt on its wearer: nothing comes and goes in 2D.
  const b = actor({}).build;
  const lost: string[] = [];
  for (const [id, color, size] of [['straw hat', '#ff0001', b.head], ['party hat', '#ff0001', b.head], ['poncho', '#ff0001', 1], ['belt', '#ff0001', 1]] as const) {
    const wear = id === 'belt' ? { style: id, color } : { style: id, accent: color };
    const part = wornParts(character({ wear: [wear] }), b).find((w) => w.name === id)!;
    const s = partSculpt(part, b, true)!;
    for (let yaw = 0; yaw < 6.2; yaw += 0.26) for (const pitch of [-0.25, 0, 0.25]) {
      const seen: string[] = [];
      let style = '';
      const ctx = new Proxy({}, { get: (_, k) => (k === 'fill' ? () => seen.push(style) : () => {}), set: (_, k, v) => { if (k === 'fillStyle') style = String(v); return true; } }) as CanvasRenderingContext2D;
      sketch(ctx, s, { half: 'front', near: true, eps: 2, around: size < 1 ? 40 : 12, line: 2, ink: '#000000', lit: 1, flat: true, project: (p) => { const q = turn3(turn3(p, [pitch, 0, 0]), [0, yaw, 0]); return { x: q[0] * (100 / size), y: -q[1] * (100 / size), z: q[2] * (100 / size) }; } });
      const at = seen.lastIndexOf(color);
      const under = seen.indexOf(part.info.color);
      if (at < 0 || (id !== 'belt' && at < under)) { lost.push(`${id} at ${yaw.toFixed(1)}`); break; }
    }
  }
  check('ribbons, belts and ponchos never vanish as the wearer turns (2D)', !lost.length, lost.slice(0, 4).join(', ') || 'four kinds from 72 sides');
}
{
  // Folded hands: palms together before the chest as long as asked, and apart again afterwards.
  const a = actor({ look: ROLES.farmer }); a.foldHands(10, { until: 70, begging: true });
  const gap = (f: number) => { const p = a.pose(f); return dist(p.armL.end, p.armR.end); };
  const held = Array.from({ length: 44 }, (_, k) => gap(22 + k));
  check('folded hands stay together, then part', Math.max(...held) < 0.09 && gap(95) > 0.2 && gap(0) > 0.2, `together ${(Math.max(...held) * 100).toFixed(1)} cm, after ${(gap(95) * 100).toFixed(0)} cm`);
}
{
  // A push is written down in the log of the one who pushes, like every other act: from when to when, and what.
  const a = actor({ at: [0, 0] });
  const place = (t: number): Vec3 => [0, 0.8, 0.5 + t * 0.01];
  a.push(place, 12, 60, 'cart').push(place, 80, 100);
  const l = a.log.filter((e) => e.kind === 'push');
  check('a push stands in the log', l.length === 2 && l[0].t === 12 && l[0].until === 60 && l[0].what === 'cart' && l[0].at?.(20)[2] === place(20)[2] && l[1].what === undefined, JSON.stringify(l));
}
process.exit(failed ? 1 : 0);
