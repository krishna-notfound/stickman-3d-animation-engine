/**
 * A sample of things that animals pull: a cart and a plough. Vehicles are not part of the engine, which gives only the harness and
 * the pull (`pullOf`). Copy this file, or hang your own cart on the same points.
 */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { add, bitAt, boneAt, cross, FACE, Figure, FigureSettings, horse, lerp, lerp3, LoftMesh, mul, norm, onBone, role, sub, thread, tone, type Bone, type Hoop, type Loft, type LoftPaint, type Vec3 } from '../engine';
import { Stage, usePlay } from '../demo/Stage';
import { cart, type Cart, type Plough } from './cart';

const box = (o: Loft, b: Bone, x: [number, number], y: [number, number], z: [number, number], paint: LoftPaint) => o.sheet((u, v) => onBone(b, lerp(...x, u), y[1], lerp(...z, v)), (u, v) => onBone(b, lerp(...x, u), y[0], lerp(...z, v)), 2, 2, paint);
const beam = (o: Loft, a: Vec3, b: Vec3, r: number, paint: LoftPaint) => thread(o, [a, lerp3(a, b, 0.33), lerp3(a, b, 0.67), b], r, paint);

/** The cart of `cart()`, with its shafts, wheels that roll, and reins to the driver. */
export const CartFigure: React.FC<{ cart: Cart; frame: number }> = ({ cart: c, frame }) => (
  <LoftMesh draw={(o) => {
    const { wheel, wide, long, color, accent } = c.o;
    const b = c.body(frame);
    const wood = { color };
    const dark = { color: tone(color, -0.32) };
    const W = wide / 2 - 0.09;
    box(o, b, [-W, W], [0.1, 0.15], [-long / 2, long / 2 + 0.12], wood);
    for (const k of [1, -1]) {
      box(o, b, [k * W - 0.018, k * W + 0.018], [0.13, 0.36], [-long / 2, long / 2], { color: accent });
      box(o, b, [k * W - 0.025, k * W + 0.025], [0.35, 0.385], [-long / 2 - 0.03, long / 2 + 0.03], dark);
    }
    box(o, b, [-W, W], [0.13, 0.36], [-long / 2 - 0.018, -long / 2 + 0.018], { color: accent });
    box(o, b, [-W - 0.02, W + 0.02], [0.3, 0.355], [0.16, 0.44], dark);
    box(o, b, [-W, W], [0.02, 0.07], [long / 2 + 0.06, long / 2 + 0.36], wood);
    beam(o, onBone(b, -wide / 2 - 0.05, 0, 0), onBone(b, wide / 2 + 0.05, 0, 0), 0.028, dark);
    // Two shafts to a single animal, one pole between two.
    const ties = b.ties;
    if (ties.length === 1) for (const [k, t] of [[1, ties[0].L], [-1, ties[0].R]] as const) beam(o, onBone(b, k * W * 0.8, 0.09, long * 0.2), add(t, mul(b.z, 0.34)), 0.022, dark);
    else beam(o, onBone(b, 0, 0.09, 0), add(lerp3(ties[0].R, ties[ties.length - 1].L, 0.5), mul(b.z, 0.7)), 0.028, dark);
    for (const w of c.wheels(frame)) {
      const H: Bone = { at: w.hub, x: b.x, y: [0, 1, 0], z: norm(cross(b.x, [0, 1, 0])) };
      const ray = (a: number): Vec3 => add(mul(H.y, Math.cos(a)), mul(H.z, Math.sin(a)));
      const rim = Array.from({ length: 25 }, (_, i): Hoop => { const r = ray((i / 24) * Math.PI * 2); return { c: add(w.hub, mul(r, wheel - 0.024)), x: mul(H.x, w.wide), u: mul(r, 0.024) }; });
      o.tube(rim, 6, dark);
      for (let i = 0; i < 8; i++) { const r = ray(w.turn + (i / 8) * Math.PI * 2); beam(o, add(w.hub, mul(r, 0.03)), add(w.hub, mul(r, wheel - 0.04)), 0.013, wood); }
      o.ball({ ...H, z: H.x, x: H.z }, 0.05, 0.05, 0.06, dark, 9, 5);
    }
    // Reins from the hands of the driver over the back to the bit.
    const hands = c.driver(frame);
    c.team.forEach((a) => {
      const p = a.pose(frame);
      for (const k of [1, -1] as const) {
        const end = bitAt(p, k);
        const from = hands ? hands[k > 0 ? 'L' : 'R'] : onBone(b, k * 0.1, 0.16, long / 2);
        const over = add(p.withers.at, add(mul(p.withers.y, 0.3 * p.size), mul(p.withers.x, k * 0.16 * p.size)));
        const pts = [...Array.from({ length: 7 }, (_, i) => { const u = i / 7; const q = lerp3(from, over, u); q[1] -= 0.16 * u * (1 - u); return q; }), ...Array.from({ length: 6 }, (_, i) => { const u = i / 5; return add(lerp3(over, end, u), mul(p.withers.x, k * 0.12 * p.size * u * (1 - u))); })];
        thread(o, pts, 0.007, { color: '#4a2a1c', ink: 0.4 });
      }
    });
  }} />
);
/** The plough of `plough()`: beam, share and handles. */
export const PloughFigure: React.FC<{ plough: Plough; frame: number }> = ({ plough: c, frame }) => (
  <LoftMesh draw={(o) => {
    const s = c.share(frame);
    const wood = { color: '#9a6a3c' };
    const tip = s.at;
    const ties = c.ties(frame).flatMap((t) => [t.L, t.R]);
    const mid = mul(ties.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / ties.length);
    const knee = add(tip, add(mul(s.dir, -0.16), [0, 0.34, 0]));
    thread(o, [knee, add(lerp3(knee, mid, 0.4), [0, 0.05, 0]), mid], 0.026, wood);
    for (const k of ['L', 'R'] as const) { const h = c.handle(frame, k); thread(o, [add(tip, [0, 0.05, 0]), knee, lerp3(knee, h, 0.6), h, add(h, mul(s.dir, -0.09))], 0.02, wood); }
    const B = boneAt(tip, norm(add(s.dir, [0, -0.25, 0])), [0, 1, 0]);
    o.tube([[-0.2, 0.012, 0.1], [-0.08, 0.075, 0.08], [0.04, 0.05, 0.04], [0.13, 0.008, 0.008]].map(([z, x, y]): Hoop => ({ c: onBone(B, 0, y * 0.4, z), x: mul(B.x, x), u: mul(B.y, y) })), 8, { color: '#9aa1ad', shine: 0.8 });
  }} />
);

export const HorseCart: React.FC = () => {
  const f = useCurrentFrame();
  const s = usePlay(() => {
    const h = horse({ at: [-4, 0], facing: FACE.right, wear: ['harness', 'bridle'] });
    h.trotTo([5, 0.4], 4);
    const c = cart(h);
    const driver = role('farmer', {});
    driver.ride(c, 0);
    const child = role('child', {});
    child.ride(c, 0, Infinity, { seat: 1 });
    child.wave(30, 5);
    return { h, c, driver, child };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [0, 1.7, 9.5], look: [0, 0.9, 0] }]} span={7}>
        {[s.h, s.driver, s.child].map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <CartFigure cart={s.c} frame={f} />
      </Stage>
    </FigureSettings>
  );
};
export const demo = { id: 'HorseCart', width: 1280, height: 720, frames: 120, component: HorseCart };
