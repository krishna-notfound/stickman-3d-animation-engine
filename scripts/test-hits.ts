// Shots and hits: does a mark lie on its thing and go along, does the gun stay in the hand, does the one who is hit react, and does the check find what is wrong?
import assert from 'node:assert/strict';
import '../src/engine/fight/all.ts';
import { Actor, FACE } from '../src/engine/actor.ts';
import { dist, dot, len, sub, type Vec3 } from '../src/engine/math.ts';
import { checkShots, moved } from '../src/engine/fight/shots/check.ts';
import { casesOf, missileAt } from '../src/engine/fight/shots/fly.ts';
import { gunNames, gunOf, missileOf } from '../src/engine/fight/shots/guns.ts';
import { markShape, mouth, paintAt } from '../src/engine/fight/shots/marks.ts';
import { HIT_ANSWERS, scare, takeHit } from '../src/engine/fight/shots/react.ts';
import { hitThing, placeOf, shot } from '../src/engine/fight/shots/shot.ts';
import { stuffNames, stuffOf } from '../src/engine/fight/shots/stuff.ts';
import { target } from '../src/engine/fight/shots/target.ts';
import { Sculpt } from '../src/engine/solid/sculpt.ts';
import { character } from '../src/engine/design.ts';
import { cameraView, drawCharacter, poseArea } from '../src/engine/draw.ts';
import { gearSculpt } from '../src/engine/carry/ink.ts';
import { defineGun, drumSculpt, gunColors, sizedGun, wornColors } from '../src/engine/carry/guns.ts';

let bad = 0;
const test = (name: string, fn: () => void) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { bad++; console.log(`FAIL  ${name}: ${String((e as Error).message).split('\n')[0]}`); } };
const man = (x = 0, facing = FACE.right, seed = 1) => new Actor({ at: [x, 0], facing, seed });

test('every stuff makes a mark that lies on its surface', () => {
  for (const s of stuffNames()) for (const how of ['bullet', 'stick', 'cut', 'notch', 'bash', 'graze'] as const) {
    const m = markShape(stuffOf(s), how, 2);
    for (let i = 2; i < m.flat.pos.length; i += 3) assert.equal(m.flat.pos[i], 0, `${s} ${how} floats`);
    assert.ok([...m.flat.pos, ...m.flat.col, ...m.relief.flatMap((t) => t.p.flat())].every(Number.isFinite));
    assert.ok(m.flat.idx.every((v) => v < m.flat.pos.length / 3));
  }
});
test('every gun has a shape', () => { for (const g of gunNames()) { const s = new Sculpt(1); const q = gunOf(g); q.body(s, { metal: '#333333', grip: '#664422', light: '#888888' }); assert.ok(!s.empty || q.missile, g); } for (const m of ['arrow', 'bolt', 'star', 'knife', 'stone'] as const) { const s = new Sculpt(1); missileOf(m).body(s); assert.ok(!s.empty); } assert.throws(() => gunOf('pistl'), /pistol/); assert.throws(() => stuffOf('glas'), /glass/); });
test('box, ball, drum and ground are met on their skin, also turned', () => {
  for (const o of [{ box: [1, 1, 0.1] as Vec3, at: [3, 1, 0] as Vec3, turn: -1.2 }, { ball: 0.4, at: [3, 1, 0] as Vec3 }, { drum: [0.3, 1] as [number, number], on: [3, 0.5, 0] as Vec3 }, { ground: true, at: [0, 0, 0] as Vec3 }]) {
    const t = target({ stuff: 'metal', ...o });
    const s = shot({ from: [0, 1.3, 0.2], to: t, at: 5, aim: 'ground' in o ? [2, 0, 0] : [0, 0.1, 0] });
    const l = s.landings[0];
    assert.ok(!l.lost && t.away(t.toLocal(l.at, l.frame)) < 1e-6, JSON.stringify(o));
    assert.ok(dot(l.normal, l.dir) < 0);
    assert.deepEqual(checkShots(s), []);
  }
});
test('a mark goes along with a thing that moves and turns', () => {
  const t = target({ stuff: 'metal', box: [2, 1, 0.1], move: (f) => ({ at: [f * 0.1, 1, 0], turn: f * 0.02 }) });
  const s = shot({ from: [0, 1.2, 5], to: t, at: 10, aim: [0.3, 0.1, 0] });
  const l = s.landings[0];
  for (const f of [l.frame, 40, 90]) assert.ok(t.away(t.toLocal(placeOf(l, f).at, f)) < 1e-6);
  assert.ok(dist(placeOf(l, 90).at, placeOf(l, l.frame).at) > 5);
});
test('the hand is up and the barrel looks at the target on the frame of the shot; then it kicks and comes back', () => {
  for (const gun of ['pistol', 'revolver', 'rifle', 'shotgun', 'machine gun', 'crossbow']) {
    const a = man();
    const to: Vec3 = [4, 1.1, 0.3];
    const s = shot({ from: a, to, on: 'wood', at: 40, gun });
    const g = s.gunner!;
    const m = g.muzzleAt(40); const spot = g.gunAt(40);
    const d = sub(to, m);
    assert.ok(dot(d, spot.x) / len(d) > 0.985, `${gun} looks past: ${dot(d, spot.x) / len(d)}`);
    assert.ok(dist(a.handPoint(40, 'R'), g.handAt('R', 40)) < 0.06, `${gun}: hand ${dist(a.handPoint(40, 'R'), g.handAt('R', 40))}`);
    assert.ok(g.gunAt(42).x[1] > spot.x[1] + 0.02, `${gun} does not kick`);
    assert.ok(Math.abs(g.gunAt(55).x[1] - spot.x[1]) < 0.06, `${gun} stays up`);
    assert.deepEqual(checkShots(s), [], gun);
  }
});
test('a heavier gun moves the body more', () => { const of = (gun: string) => { const a = man(); shot({ from: a, to: [4, 1.1, 0], on: 'wood', at: 40, gun }); return dist(a.pose(40).torsoTop, a.pose(43).torsoTop); }; assert.ok(of('shotgun') > of('pistol') * 1.4); });
test('cases fall, lie still on the ground and stay', () => {
  const s = shot({ from: man(), to: [4, 1.1, 0], on: 'wood', at: 40, times: 3, every: 6 });
  const at = (f: number) => casesOf(s, f, (r, t) => r.gunner!.gunAt(t));
  assert.equal(at(40).length, 0); assert.equal(at(60).length, 3);
  assert.deepEqual(at(160)[0].at.map((v) => v.toFixed(3)), at(190)[0].at.map((v) => v.toFixed(3)));
  assert.ok(at(160).every((c) => c.at[1] < 0.02 && c.at[1] > 0));
});
test('arrows stay stuck, tremble and rest; from steel they fall down', () => {
  const t = target({ stuff: 'wood', box: [1, 1, 0.1], at: [4, 1, 0], turn: -Math.PI / 2 });
  const r = shot({ from: man(), to: t, at: 40, gun: 'bow' }).rounds[0];
  const w = (f: number) => missileAt(r, f, () => 0).way;
  assert.ok(dist(w(r.arrive + 2), w(r.arrive + 60)) > 0.03 && dist(w(r.arrive + 60), w(r.arrive + 90)) < 1e-3);
  const q = shot({ from: man(), to: [4, 1, 0], on: 'steel', at: 40, gun: 'star' }).rounds[0];
  assert.ok(missileAt(q, q.arrive + 60, () => 0).at[1] < 0.05);
});
test('a pane falls after its last shot, a barrel runs empty, a lamp goes out', () => {
  const g = target({ stuff: 'glass', box: [1, 1, 0.02], at: [0, 1, 0] });
  const s = shot({ from: [0, 1, 4], to: g, at: 10, times: 3, every: 10 });
  assert.equal(g.falls, s.last); assert.ok(s.sounds.some((v) => v.sound === 'glass falls'));
  const b = target({ stuff: 'barrel', drum: [0.3, 0.8], on: [0, 0, 0] });
  shot({ from: [0, 0.6, 4], to: b, at: 10 }); assert.equal(b.left(5), 1); assert.ok(b.left(100) < 1); assert.equal(b.left(400), 0);
  const l = target({ stuff: 'lamp', ball: 0.1, at: [0, 2, 0] });
  shot({ from: [0, 1, 4], to: l, at: 10 }); assert.equal(l.light(5), 1); assert.equal(l.light(40), 0);
});
test('who is hit moves on that frame, without a jump before, and every answer ends well', () => {
  for (const answer of HIT_ANSWERS) for (const part of ['left shoulder', 'leg', 'hand', 'belly', 'hat']) {
    if (answer === 'none') continue;
    const a = man(0, FACE.left);
    const s = shot({ from: [-4, 1.2, 0.4], to: a, at: 40, part, answer });
    const k = s.struck!;
    assert.ok(dist(a.pose(k.frame - 2).torsoTop, a.pose(k.frame).torsoTop) < 0.02, `${answer} ${part} jumps before the hit`);
    assert.ok(moved(s) > 0.03, `${answer} ${part}: ${moved(s)}`);
    for (let f = 40; f < 160; f += 3) { const p = a.pose(f); assert.ok([...p.torsoTop, ...p.armL.end, ...p.footR.ankle].every(Number.isFinite)); assert.ok(p.hips[1] > 0.03, `${answer} ${part} is in the ground at ${f}`); }
    assert.deepEqual(checkShots(s), [], `${answer} ${part}`);
  }
});
test('nothing jumps: only the blow itself is quick', () => {
  for (const answer of HIT_ANSWERS) for (const part of ['left shoulder', 'leg', 'chest', 'hat']) {
    if (answer === 'none') continue;
    const a = man(0, FACE.left); const s = shot({ from: [-4, 1.2, 0.4], to: a, at: 40, part, answer, until: ['kneel', 'hold'].includes(answer) ? 130 : undefined });
    for (let f = 20; f < 230; f++) { const [p, q] = [a.pose(f), a.pose(f + 1)]; const blow = f >= s.hit - 1 && f < s.hit + 5; const w = [dist(p.hips, q.hips), dist(p.headCenter, q.headCenter), dist(p.armL.end, q.armL.end), dist(p.armR.end, q.armR.end)]; assert.ok(w[0] < 0.13 && w[1] < 0.22 && Math.max(w[2], w[3]) < (blow ? 0.5 : 0.3), `${answer} ${part} jumps at ${f}: ${w.map((v) => v.toFixed(2))}`); }
  }
});
test('the push goes the way of the shot, and a fall ends on the ground', () => {
  const a = man(0, FACE.left); shot({ from: [-4, 1.2, 0], to: a, at: 40, part: 'chest', answer: 'fall', power: 0.8 });
  assert.ok(a.pose(120).torsoTop[0] > 0.3 && a.pose(120).torsoTop[1] < 0.35);
  const b = man(0, FACE.left); shot({ from: [-4, 1.2, 0], to: b, at: 40, part: 'leg' });
  assert.ok(b.pose(100).hips[1] < 0.5 && b.pose(100).torsoTop[1] > 0.6);
});
test('the gun falls out of a hand that is hit', () => {
  const a = man(0, FACE.left); const own = shot({ from: a, to: [-4, 1, 0], on: 'nothing', at: 20 });
  shot({ from: [-4, 1.2, 0], to: a, at: 44, part: 'right hand', answer: 'stagger' });
  assert.ok(own.gunner!.gunAt(110).at[1] < 0.06);
});
test('a hat that is hit flies off and lies on the ground', () => { const a = new Actor({ look: { hat: { style: 'cowboy' } }, at: [0, 0], facing: FACE.left }); shot({ from: [-4, 1.5, 0], to: a, at: 40, part: 'hat' }); const h = a.held[0]; assert.ok(h.isWorn(30) && !h.isWorn(60)); const [p, q] = [h.hatAt(90).at, h.hatAt(120).at]; assert.ok(p[0] > 0.5 && p[1] < 0.1 && dist(p, q) < 0.01, p.join()); });
test('others duck, not all on one frame', () => { const list = [man(1), man(2, 0, 2), man(6, 0, 3), man(9, 0, 4)]; const s = shot({ from: [0, 1, 0], to: [0, 1, 8], on: 'stone', at: 20 }); const r = scare(list, s); assert.ok(new Set(r.map((v) => v.at)).size > 1); assert.ok(list[0].pose(40).headCenter[1] < list[0].pose(10).headCenter[1] - 0.05); });
test('a blow with a sword or a club leaves its own mark', () => { const t = target({ stuff: 'wood', box: [1, 1, 0.1], at: [0, 1, 0] }); const s = hitThing({ from: [0, 1, 2], to: t, at: 9, with: 'sword' }); assert.equal(s.landings[0].how, 'cut'); assert.deepEqual(checkShots(s), []); assert.equal(hitThing({ from: [0, 1, 2], to: t, at: 9, with: 'club' }).landings[0].how, 'bash'); });

// One gun: worn, drawn, shooting, lying and put back it is the same thing.
const armed = (carry: { weapon: string; at?: string; color?: string; accent?: string; size?: number; hand?: 'L' | 'R' }[], build?: string) => new Actor({ at: [0, 0], facing: FACE.right, look: character({ carry, ...(build ? { build } : {}) } as never) as never });
/** Every corner of one shape has its twin in the other one: same place to a hundredth of a millimetre, same colour. */
const corners = (s: Sculpt, map: (p: Vec3) => Vec3 = (p) => p) => { const g = s.build(); const [p, c] = [g.getAttribute('position'), g.getAttribute('color')]; return Array.from({ length: p.count }, (_, i) => [...map([p.getX(i), p.getY(i), p.getZ(i)]), c.getX(i), c.getY(i), c.getZ(i)]); };
const same = (a: number[][], b: number[][], what: string) => { assert.equal(a.length, b.length, `${what}: ${a.length} and ${b.length} corners`); a.forEach((p, i) => { const far = Math.hypot(...p.map((v, k) => v - b[i][k])); assert.ok(far < 1e-5, `${what}: corner ${i} differs by ${far.toFixed(4)}: ${p.map((v) => v.toFixed(3))} / ${b[i].map((v) => v.toFixed(3))}`); }); };
defineGun('blunderbuss', { ...gunOf('pistol'), words: [], metal: '#b08a3c', body: (s, c) => { gunOf('pistol').body(s, c); s.ball([0.2, 0.062, 0], 0.03, { color: c.metal }); } });
test('the gun in the holster is the gun that shoots: every corner, every colour, every size', () => {
  for (const [weapon, build] of [['pistol'], ['revolver'], ['rifle'], ['shotgun'], ['machine gun'], ['crossbow'], ['blunderbuss'], ['pistol', 'kid'], ['rifle', 'kid']]) for (const color of [undefined, '#c7ccd4']) {
    const a = armed([{ weapon, color }], build); const h = a.wears().holsters[0];
    const s = shot({ from: a, to: [6, 1, 0], on: 'wood', at: 80 }); const g = s.gunner!;
    assert.equal(g.gun.name, weapon); assert.equal(g.gun.size ?? 1, h.weapon.scale ?? 1);
    const q = new Sculpt(g.gun.size ?? 1); g.gun.body(q, g.colors); g.gun.slide?.(q, g.colors); if (g.gun.drum) drumSculpt(q, g.gun.drum, g.colors, g.gun.drum.at);
    same(corners(q, (p) => [p[1], p[0], -p[2]]), corners(gearSculpt(h, 'weapon')), `${weapon} ${color}`);
  }
  assert.deepEqual(gunColors(gunOf('pistol'), wornColors(gunOf('pistol'), {})), gunColors(gunOf('pistol'))); assert.equal(sizedGun(gunOf('pistol'), 1), gunOf('pistol'));
});
test('the star of the pouch and the dagger of the belt are the ones that fly', () => {
  for (const [weapon, gun] of [['throwing star', 'star'], ['dagger', 'knife']]) {
    const a = armed([{ weapon, color: '#aa3322' }]); const s = shot({ from: a, to: [6, 1, 0], on: 'wood', at: 80, gun }); const m = s.gunner!.missile!; const h = a.wears().holsters[0];
    const q = new Sculpt(1); m.body(q); same(corners(q, (p) => [p[1], p[0] + m.grip, -p[2]]), corners(gearSculpt(h, 'weapon')), weapon);
  }
});
test('it leaves the holster, the holster is empty, and it comes back: always one gun, never a jump', () => {
  for (const [weapon, at] of [['pistol', undefined], ['revolver', 'hip'], ['rifle', 'back'], ['shotgun', 'back'], ['blunderbuss', undefined]] as const) for (const hand of ['R', 'L'] as const) {
    const a = armed([{ weapon, at, hand }]); const s = shot({ from: a, to: [6, 1, 0.3], on: 'wood', at: 80, times: 2, every: 24 }); const g = s.gunner!; const back = a.sheathes(150);
    const gear = a.wears(); let last: Vec3 | null = null; let ways: Vec3 | null = null; let [taken, home] = [-1, -1];
    for (let f = 1; f < back.end + 30; f++) {
      const st = gear.states(f)[0]; const byShots = g.has(f); const byHand = gear.shown(f).length;
      assert.equal(Number(!st.out) + Number(byShots) + byHand, 1, `${weapon} ${hand}: ${Number(!st.out)} in the holster, ${Number(byShots)} shooting, ${byHand} in the hand at ${f}`);
      if (st.out && taken < 0) taken = f; if (!st.out && taken > 0 && home < 0) home = f;
      const p = gear.at(0, f)!.at(f);
      if (st.out) { const hold = dist(p.at, a.handPoint(f, g.side)); assert.ok(hold < 0.03, `${weapon} ${hand}: ${hold.toFixed(3)} m beside the hand at ${f}`); }
      if (last) assert.ok(dist(last, p.at) < 0.24 && dot(ways!, p.y) > 0.6, `${weapon} ${hand} jumps at ${f}: ${dist(last, p.at).toFixed(2)} m, turn ${dot(ways!, p.y).toFixed(2)}`);
      last = p.at; ways = p.y;
    }
    assert.ok(taken > 30 && taken < 80 && home > 150, `${weapon}: ${taken} ${home}`); assert.deepEqual(checkShots(s), [], weapon);
  }
});
test('a gun that is worn and falls leaves its holster empty', () => { const a = armed([{ weapon: 'pistol' }]); const own = shot({ from: a, to: [6, 1, 0], on: 'nothing', at: 50 }); shot({ from: [6, 1.2, 0], to: a, at: 80, part: 'right hand', answer: 'stagger' }); assert.ok(own.gunner!.gunAt(140).at[1] < 0.08 && own.gunner!.has(140) && a.wears().states(140)[0].out && !a.wears().shown(140).length); });
test('somebody without a holster shoots as before', () => { const s = shot({ from: man(), to: [6, 1, 0], on: 'wood', at: 40 }); assert.equal(s.gunner!.holster, null); assert.ok(s.gunner!.has(0)); });
// Glass: nothing may be painted where the hole is.
test('one looks through a hole in glass, by shot and by blow', () => {
  for (const how of ['bullet', 'bash'] as const) for (const stuff of ['glass', 'lamp']) for (let seed = 1; seed <= 7; seed++) {
    const m = markShape(stuffOf(stuff), how, seed);
    for (let i = 0; i < 24; i++) for (const k of [0, 0.4, 0.8, 0.97]) { const a = (i / 24) * 6.2832; const r = mouth(a, 1.0, m.open?.s ?? 0) * k; assert.equal(paintAt(m, Math.cos(a) * r, Math.sin(a) * r), null, `${stuff} ${how} ${seed}: painted at ${r.toFixed(2)}`); }
    // And no dark disc round it.
    let dark = 0; for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.2832; const p = paintAt(m, Math.cos(a) * 1.7, Math.sin(a) * 1.7); if (p && p.alpha > 0.5 && p.light < 0.12) dark++; } assert.ok(dark < 9, `${stuff} ${how} ${seed}: ${dark} of 60 dark`);
  }
});
test('thin cloth and boards have real holes, thick ones stay closed', () => { for (const s of ['cloth', 'wood', 'metal', 'plaster']) { assert.equal(paintAt(markShape(stuffOf(s), 'bullet', 2, { open: true }), 0, 0), null); assert.ok(paintAt(markShape(stuffOf(s), 'bullet', 2), 0, 0)); } assert.ok(target({ stuff: 'cloth', box: [1, 1, 0.01] }).thin && !target({ stuff: 'wood', box: [1, 1, 0.08] }).thin); });

test('a time worked out from a walk is no whole number: the shot falls on a whole frame all the same', () => {
  const s = shot({ from: man(-4), to: [2, 1, 0], on: 'wood', at: 59.13 + 20, times: 3, every: 7.5 });
  assert.deepEqual(s.rounds.map((r) => r.frame), [79, 87, 95]);
});

test('a hat that was shot off lies flat on the ground, in the drawn style too, from every side', () => {
  (globalThis as Record<string, unknown>).Path2D ??= class { constructor() { return new Proxy({}, { get: () => () => {} }); } };
  const a = new Actor({ look: character({ hat: { style: 'beanie', color: '#3c4152' } }), at: [0, 0], facing: FACE.left, seed: 2 });
  const hit = shot({ from: [-4, 1.3, 0], to: a, at: 10, part: 'hat' }); const p = a.pose(hit.end + 20); assert.ok(p.held?.length, 'the hat is still there');
  for (let i = 0; i < 12; i++) {
    const w = (i / 12) * Math.PI * 2; const view = cameraView(p.root, [Math.sin(w) * 5, 1.3, Math.cos(w) * 5]); const area = poseArea(p, view, a.look); const turns: number[] = [];
    const ctx = new Proxy({ canvas: { width: 300, height: 500 } } as Record<string, unknown>, { get: (o, k) => (k === 'rotate' ? (r: number) => turns.push(r) : k in o ? o[k as string] : () => new Proxy({}, { get: () => () => {} })), set: (o, k, v) => { o[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
    drawCharacter(ctx, p, a.look, view, area, { lightFrom: -1 });
    // The hat is drawn after the head: every turn of a head or a hat is near a whole one.
    const worst = Math.max(...turns.map((r) => Math.abs(Math.atan2(Math.sin(r), Math.cos(r))))); assert.ok(turns.length > 0 && worst < 0.35, `turned by ${worst.toFixed(2)} from side ${i}`);
  }
});

// The check must find what is wrong.
test('CHECK: a shot that nothing answers', () => { assert.match(checkShots(shot({ from: [0, 1, 0], to: [4, 1, 0], at: 10 }))[0], /nothing that answers/); assert.deepEqual(checkShots(shot({ from: [0, 1, 0], to: [4, 1, 0], at: 10, on: 'nothing' })), []); });
test('CHECK: a shot past the thing, and a mark in the air', () => {
  const t = target({ stuff: 'metal', box: [1, 1, 0.1], at: [0, 1, 0] });
  assert.match(checkShots(shot({ from: [0, 1, 5], to: t, at: 10, aim: [3, 0, 0] }))[0], /goes past/);
  const s = shot({ from: [0, 1, 5], to: target({ stuff: 'metal', box: [1, 1, 0.1], at: [0, 1, 0] }), at: 10 }); s.landings[0].at = [0, 1, 0.6];
  assert.match(checkShots(s)[0], /hangs in the air/);
});
test('CHECK: a person who does not react', () => { assert.match(checkShots(shot({ from: [-4, 1, 0], to: man(0, FACE.left), at: 30, answer: 'none' }))[0], /does not react/); });
test('CHECK: the back to the target', () => { assert.match(checkShots(shot({ from: man(0, FACE.left), to: [4, 1, 0], on: 'wood', at: 30 })).join(), /has the back to it/); });
console.log(bad ? `\n${bad} failed` : '\nAll passed');
process.exit(bad ? 1 : 0);
