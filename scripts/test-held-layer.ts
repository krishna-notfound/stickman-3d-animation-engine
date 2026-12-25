/** Checks for what people hold: before the body or behind it, always together with the arm, never over the face from the far hand. node scripts/test-held-layer.ts */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
// @ts-ignore: the character engine has no types for it
import { renderToStaticMarkup } from 'react-dom/server';
import { actor, type Actor, type Side } from '../src/engine/actor.ts';
import { armInFront, cameraView, cardOffset, heldBehind, heldOffset } from '../src/engine/draw.ts';
import { add, dist, dot, mul, norm, sub, type Vec3 } from '../src/engine/math.ts';

const dir = 'out/test-held-layer';
fs.mkdirSync(dir, { recursive: true });
await (await import('esbuild')).build({ stdin: { contents: "export * from './src/engine/hands'; export { StageContext } from './src/engine/Character';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: `${dir}/m.mjs`, logLevel: 'error', jsx: 'automatic' });
const H = await import(new URL(`../${dir}/m.mjs`, import.meta.url).href);

let bad = 0;
const test = (name: string, fn: () => string | void) => { try { const say = fn(); console.log(`PASS  ${name}${say ? `: ${say}` : ''}`); } catch (e) { bad++; console.log(`FAIL  ${name}: ${String((e as Error).message).split('\n')[0]}`); } };

/** The real component, drawn without a screen: where its outermost group stands. */
const placed = (what: unknown, props: object, camera: Vec3, style: '2d' | '3d' = '2d'): { at: Vec3; scale: number } => {
  const html = renderToStaticMarkup(h(H.StageContext.Provider, { value: { camera, light: [-0.5, 1, 0.6], tint: '#ffffff', style } }, h(what as never, props as never, h('i'))) as ReactElement);
  const at = /<group[^>]*? position="([^"]+)"/.exec(html);
  assert.ok(at, `nothing placed: ${html.slice(0, 120)}`);
  return { at: at[1].split(',').map(Number) as Vec3, scale: Number(/<group[^>]*? scale="([^"]+)"/.exec(html)?.[1] ?? 1) };
};
const toward = (a: Actor, f: number, camera: Vec3): Vec3 => { const r = a.pose(f).root; return norm([camera[0] - r[0], 0, camera[2] - r[2]]); };
/** Is this point farther from the camera than the card on which the person is drawn? */
const hidden = (a: Actor, f: number, camera: Vec3, at: Vec3): boolean => dot(sub(at, a.pose(f).root), toward(a, f, camera)) < cardOffset(a.pose(f)) - 0.05;
/** How far two points lie apart as the camera sees them, as an angle. */
const beside = (camera: Vec3, a: Vec3, b: Vec3) => dist(norm(sub(a, camera)), norm(sub(b, camera)));

const CAMERAS: Record<string, Vec3> = { front: [0, 1.4, 4], left: [-3.4, 1.7, 2.2], low: [2.6, 0.4, 2.8], high: [0.8, 4, 3.4], back: [0.6, 1.5, -3.6] };
const HEIGHTS = { low: { right: 0.24, up: 0, forward: 0.2 }, chest: { right: 0.2, up: 0.4, forward: 0.3 }, face: { right: 0.12, up: 0.72, forward: 0.3 }, raised: { right: 0.3, up: 0.95, forward: 0.12 }, wide: { right: 0.42, up: 0.7, forward: 0.02 } };
const SIDES: Side[] = ['L', 'R'];
const person = (turn: number) => actor({ at: [0.3, -0.2], facing: (turn * Math.PI) / 4, seed: 1 });
const every = (fn: (a: Actor, s: Side, camera: Vec3, where: string) => void) => {
  for (const [height, t] of Object.entries(HEIGHTS)) for (const s of SIDES) for (let turn = 0; turn < 8; turn++) {
    const a = person(turn).hand(s, 0, { ...t, right: s === 'R' ? t.right : -t.right });
    for (const [c, camera] of Object.entries(CAMERAS)) fn(a, s, camera, `${height}, hand ${s}, turned ${turn * 45}, camera ${c}`);
  }
};
const F = 40;

test('the drawing of an arm and the thing in its hand ask the same rule', () => {
  assert.match(fs.readFileSync('src/engine/draw.ts', 'utf8'), /const handFront = \(s: 'L' \| 'R'\) => armInFront\(pose, s, view\.n\)/);
  assert.match(fs.readFileSync('src/engine/fight/blades/DrawWeapons.tsx', 'utf8'), /where\.kind === 'hand' && heldBehind\(/);
});
test('a thing in one hand is behind the body exactly when its arm is, at the same place in the picture', () => {
  let [n, back] = [0, 0];
  every((a, s, camera, where) => {
    const p = placed(H.InHand, { actor: a, frame: F, side: s, grip: false }, camera);
    const arm = armInFront(a.pose(F), s, toward(a, F, camera));
    assert.equal(hidden(a, F, camera, p.at), !arm, where);
    assert.ok(beside(camera, p.at, a.handPoint(F, s)) < 1e-4, `${where}: moved in the picture`);
    n++; if (!arm) back++;
  });
  assert.ok(back > n * 0.3 && back < n * 0.7, `${back} of ${n} behind`);
  return `${n} cases, ${back} behind`;
});
test('a thing in the far hand never lies on the face', () => {
  let n = 0;
  every((a, s, camera, where) => {
    const p = a.pose(F); const v = cameraView(p.root, camera); const hand = a.handPoint(F, s);
    const [q, c] = [v.project(hand), v.project(p.headCenter)];
    // The far hand: on the far shoulder, or more than half a head behind the middle of the head. A near arm bent past the ear stays in front.
    const [own, other] = s === 'L' ? [p.armL, p.armR] : [p.armR, p.armL];
    const deep = dot(sub(hand, p.headCenter), v.n);
    if (Math.hypot(q.x - c.x, q.y - c.y) > p.build.head + 0.12 || !(deep < -p.build.head / 2 || (deep < -0.02 && dot(sub(own.a, other.a), v.n) < -0.02))) return;
    n++;
    assert.ok(hidden(a, F, camera, placed(H.InHand, { actor: a, frame: F, side: s, grip: false }, camera).at), where);
  });
  assert.ok(n > 40, `only ${n} cases`);
  return `${n} cases`;
});
test('what a scene says about the layer wins', () => every((a, s, camera, where) => {
  for (const layer of ['front', 'behind'] as const) assert.equal(hidden(a, F, camera, placed(H.InHand, { actor: a, frame: F, side: s, grip: false, layer }, camera).at), layer === 'behind', `${where}, ${layer}`);
}));
test('a tool, a throw, a thing handed over and a box follow the same rule', () => {
  for (let turn = 0; turn < 8; turn++) for (const [c, camera] of Object.entries(CAMERAS)) {
    const where = `turned ${turn * 45}, camera ${c}`;
    const n = (a: Actor, f: number, s: Side) => !armInFront(a.pose(f), s, toward(a, f, camera));
    const y = (turn * Math.PI) / 4; const ahead = (d: number, up: number): Vec3 => [0.3 + Math.sin(y) * d, up, -0.2 + Math.cos(y) * d];
    const a = person(turn); const strike = a.strike(ahead(0.7, 0.8), 4, { side: 'R', tool: 0.4 });
    for (let f = 4; f < strike.end; f += 2) assert.equal(hidden(a, f, camera, placed(H.HeldTool, { actor: a, frame: f, strike, grip: false }, camera).at), n(a, f, 'R'), `tool, ${where}, frame ${f}`);
    const b = person(turn); const toss = b.throwAt(ahead(4, 0.5), 4, { side: 'L' });
    for (let f = 4; f <= toss.release; f += 2) assert.equal(hidden(b, f, camera, placed(H.Thrown, { actor: b, frame: f, toss }, camera).at), n(b, f, 'L'), `throw, ${where}, frame ${f}`);
    const g = person(turn); const to = actor({ at: [ahead(1, 0)[0], ahead(1, 0)[2]], facing: y + Math.PI, seed: 2 }); const give = g.give(to, 4);
    for (let f = 4; f < give.end; f += 2) { const [who, s] = f < give.take ? [g, give.from] : [to, give.side]; assert.equal(hidden(who, f, camera, placed(H.Handed, { from: g, to, frame: f, give }, camera).at), n(who, f, s), `handed over, ${where}, frame ${f}`); }
    const k = person(turn).carry(0, { width: 0.4 }); const box = placed(H.Carried, { actor: k, frame: F, grip: false }, camera);
    assert.equal(hidden(k, F, camera, box.at), n(k, F, 'L') && n(k, F, 'R'), `box, ${where}`);
  }
});
test('a box before the chest, seen from the back, does not come through the back', () => {
  const k = person(4).carry(0, { width: 0.5 }); const camera = CAMERAS.front;
  const deep = cardOffset(k.pose(F)) - dot(sub(placed(H.Carried, { actor: k, frame: F, grip: false }, camera).at, k.pose(F).root), toward(k, F, camera));
  assert.ok(deep > 0.4, `${deep.toFixed(2)} m behind the card`);
  return `${deep.toFixed(2)} m behind the card`;
});
test('when a body turns, arm and thing change on the same frame and nothing jumps in the picture', () => {
  let flips = 0; let most = 0;
  for (const s of SIDES) {
    const a = actor({ at: [0, 0], facing: 0, seed: 1 }).hand(s, -20, { right: s === 'R' ? 0.22 : -0.22, up: 0.5, forward: 0.28 });
    a.turnTo(Math.PI * 0.9, 5, 60);
    const camera = CAMERAS.front; let last: { back: boolean; at: Vec3; hand: Vec3; size: number } | null = null;
    for (let f = 0; f < 80; f++) {
      const p = placed(H.InHand, { actor: a, frame: f, side: s, grip: false }, camera); const hand = a.handPoint(f, s);
      const now = { back: hidden(a, f, camera, p.at), at: p.at, hand, size: p.scale / dot(sub(camera, p.at), toward(a, f, camera)) };
      assert.equal(now.back, !armInFront(a.pose(f), s, toward(a, f, camera)), `frame ${f}`);
      if (last) {
        const own = beside(camera, now.hand, last.hand); const drawn = beside(camera, now.at, last.at);
        most = Math.max(most, Math.abs(drawn - own)); assert.ok(Math.abs(now.size / last.size - 1) < 0.04, `the size jumps at frame ${f}: ${(now.size / last.size).toFixed(3)}`);
        if (now.back !== last.back) flips++;
      }
      last = now;
    }
  }
  assert.ok(flips >= 1 && flips <= 3, `${flips} changes`); assert.ok(most < 1e-4, `${most}`);
  return `${flips} changes of layer`;
});
test('a rider and a person under a blanket keep what they hold on the right side of their card', () => {
  const p = person(2).hand('L', 0, HEIGHTS.chest).pose(F); const camera = CAMERAS.front; const point = add(p.root, mul(norm([0, 0, 1]), -0.1));
  for (const q of [{ ...p, carried: true }, { ...p, nearer: 0.3 }] as unknown as (typeof p)[]) { assert.ok(heldOffset(q, camera, point, true) < cardOffset(q) - 0.1); assert.ok(heldOffset(q, camera, point, false) > cardOffset(q) + 0.05); }
  const under = { ...p, blanket: {} } as unknown as typeof p; assert.equal(heldBehind(under, ['L', 'R'], camera), false); assert.ok(heldOffset(under, camera, point, false) > cardOffset(under));
});
test('a solid figure holds things in its real hand, whatever the layer says', () => every((a, s, camera, where) => {
  const [p, q] = ['front', 'behind'].map((layer) => placed(H.InHand, { actor: a, frame: F, side: s, grip: false, layer }, camera, '3d').at);
  assert.ok(dist(p, q) < 1e-9 && dist(p, H.handAt(a, F, s, '3d')) < 1e-9, where);
}));

// Only the full engine has the checker of scenes.
if (fs.existsSync('src/world/check.ts')) {
  const { checkScene } = await import(new URL('../src/world/check.ts', import.meta.url).href);
  const camera: Vec3 = [0, 1.4, 3];
  const says = (a: Actor) => (checkScene({ actors: { hero: a }, camera: () => ({ pos: camera, look: [0, 1.2, 0] }), shots: [{ at: 0, size: 'medium', on: [a] }] as never, frames: 90 }) as string[]).filter((m) => /before the face/.test(m));
  const man = (facing = 0) => actor({ at: [0, 0], facing, seed: 1 });
  const up = { right: 0.04, up: 0.74, forward: 0.3 };
  test('the checker says when a held thing covers the face of its holder', () => { const m = says(man().hand('R', 10, up)); assert.equal(m.length, 1, `${m.length} findings`); return m[0]; });
  test('and is silent for a lower hand, a short moment, somebody who drinks, and a hand behind the head', () => {
    assert.deepEqual(says(man().hand('R', 10, { right: 0.36, up: 0.4, forward: 0.25 })), [], 'lower');
    assert.deepEqual(says(man().hand('R', 10, up, { frames: 4, until: 18, out: 4 })), [], 'short');
    const d = man(); d.drink(10, 'R', 40); assert.deepEqual(says(d), [], 'drinks');
    assert.deepEqual(says(man().hand('R', 10, () => [0.04, 1.35, 0.35])), [], 'a hand that follows a thing of the world');
    assert.deepEqual(says(man(Math.PI).hand('R', 10, up)), [], 'from behind');
  });
}
console.log(bad ? `\n${bad} failed` : '\nAll passed');
process.exit(bad ? 1 : 0);
