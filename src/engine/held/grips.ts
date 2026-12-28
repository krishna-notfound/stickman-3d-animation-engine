/** Shapes of hands that hold something: measuring the thing, and the fingers and thumb that go round it. */
import * as THREE from 'three';
import type { Pose, Side } from '../actor.ts';
import { INK } from '../draw.ts';
import { add, lerp, mul, norm, rightOf, sub, type Vec3 } from '../math.ts';
import { Sculpt } from '../solid/sculpt.ts';

/**
 * How a hand takes hold. Without a name it looks at the thing itself: how thick it is where the hand is.
 * `handle` and `rope` close to a fist, `thick` goes round a cup or bottle, `flat` holds a phone or book between fingers and thumb,
 * `sides` lays both hands on a box (used by `<Carried>`), `rim` hooks over the upper edge of a plate or bucket, `cloth` pinches. `false` draws no fingers.
 * `palm` is the open hand: small things lie on it, coins, seeds, a key. Build them flat, as on a table, with their underside at y = 0.
 */
export type GripKind = 'auto' | 'sides' | 'handle' | 'thick' | 'flat' | 'rim' | 'rope' | 'cloth' | 'palm' | false;

/** Half sizes and middle of a thing at the height of the hand. */
export interface Size { x: number; z: number; cx: number; cz: number; top: number }
export const THIN: Size = { x: 0.012, z: 0.012, cx: 0, cz: 0, top: 0 };

/** The box round everything that is drawn in a group, in the space of the group. */
export function boxOf(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const [back, box, one] = [root.matrixWorld.clone().invert(), new THREE.Box3(), new THREE.Box3()];
  root.traverse((o) => {
    const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null;
    if (!g?.getAttribute('position')) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(one.copy(g.boundingBox!).applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld)));
  });
  return box;
}

/** Cuts the thing at the height of the hand and measures the cut. */
export function sizeAt(root: THREE.Object3D, half = 0.022): Size | null {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: -Infinity };
  const put = (x: number, z: number) => { box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.z0 = Math.min(box.z0, z); box.z1 = Math.max(box.z1, z); };
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    const p = g?.getAttribute?.('position');
    if (!(o as THREE.Mesh).isMesh || !p) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const n = g!.index ? g!.index.count : p.count;
    const at = (i: number) => (g!.index ? g!.index.getX(i) : i);
    if (n > 60000) return;
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(p as THREE.BufferAttribute, at(i + k)).applyMatrix4(m); box.top = Math.max(box.top, v[k].y); }
      for (let k = 0; k < 3; k++) {
        const [a, b] = [v[k], v[(k + 1) % 3]];
        // The part of this edge that lies in the band of the hand.
        const d = b.y - a.y;
        let [s, t] = [0, 1];
        if (Math.abs(d) < 1e-9) { if (Math.abs(a.y) > half) continue; } else {
          const [q, r] = [(-half - a.y) / d, (half - a.y) / d];
          [s, t] = [Math.max(0, Math.min(q, r)), Math.min(1, Math.max(q, r))];
          if (s > t) continue;
        }
        put(lerp(a.x, b.x, s), lerp(a.z, b.z, s));
        put(lerp(a.x, b.x, t), lerp(a.z, b.z, t));
      }
    }
  });
  if (box.x0 > box.x1) return null;
  return { x: (box.x1 - box.x0) / 2, z: (box.z1 - box.z0) / 2, cx: (box.x0 + box.x1) / 2, cz: (box.z0 + box.z1) / 2, top: box.top };
}

/** A walk round the thing at the height of the hand, `s` metres from the side where the palm is. */
export function around(w: Size, from: number, room: number): (s: number) => { p: Vec3; out: Vec3 } {
  const n = 96;
  const pts: Vec3[] = [];
  // Round things are round, flat ones have corners.
  const e = Math.max(w.x, w.z) / Math.max(1e-4, Math.min(w.x, w.z)) > 1.7 ? 0.45 : 0.85;
  const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i <= n; i++) {
    const a = from + (i / n) * Math.PI * 2;
    pts.push([w.cx + pw(Math.sin(a)) * (w.x + room), 0, w.cz + pw(Math.cos(a)) * (w.z + room)]);
  }
  const long = [0];
  for (let i = 1; i <= n; i++) long.push(long[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  return (s) => {
    const all = long[n];
    const q = ((s % all) + all) % all;
    let i = 0;
    while (i < n - 1 && long[i + 1] < q) i++;
    const t = (q - long[i]) / Math.max(1e-6, long[i + 1] - long[i]);
    const p: Vec3 = [lerp(pts[i][0], pts[i + 1][0], t), 0, lerp(pts[i][2], pts[i + 1][2], t)];
    return { p, out: norm([p[0] - w.cx, 0, p[2] - w.cz]) };
  };
}

/** The hold that suits a thing of this size. */
export function kindOf(kind: Exclude<GripKind, false | 'palm'>, w: Size): Exclude<GripKind, false | 'auto' | 'palm'> {
  if (kind !== 'auto') return kind;
  const [a, b] = [Math.min(w.x, w.z), Math.max(w.x, w.z)];
  return b < 0.03 ? 'handle' : b > 0.12 ? 'rim' : a < 0.022 && b > 0.04 ? 'flat' : 'thick';
}
/** Things that were built with the hand at their edge are held there. */
export const atEdge = (w: Size) => Math.hypot(w.cx, w.cz) > 0.4 * Math.max(w.x, w.z);

/** The open hand tips this far to the viewer, in radians, so that one sees what lies on it. */
export const PALM_TIP = 0.72;
/** The open hand itself, in the colour and size of the closed one, with a lighter inside, a little hollow: `ahead` is where the fingers point, level; `thumb` is 1 when the thumb is on the left of them. The palm is at the origin. */
export function openPalm(ahead: Vec3, thumb: 1 | -1, color: string, inside: string, big = 1): THREE.BufferGeometry {
  const s = new Sculpt(1);
  const paint = { color, ink: color === INK ? 0 : 0.6 };
  const [f, l]: Vec3[] = [ahead, [ahead[2] * thumb, 0, -ahead[0] * thumb]];
  const at = (a: number, b: number, y: number): Vec3 => mul(add(add(mul(f, a), mul(l, b)), [0, y, 0]), big);
  s.ball(at(0, 0, -0.013), [0.05 * big, 0.012 * big, 0.054 * big], paint, { yaw: Math.atan2(f[0], f[2]), detail: 20 });
  s.ball(at(0.004, -0.001, -0.006), [0.039 * big, 0.007 * big, 0.043 * big], { color: inside, ink: 0 }, { yaw: Math.atan2(f[0], f[2]), detail: 20 });
  [-0.039, -0.0135, 0.0125, 0.037].forEach((b, i) => { const long = [0.036, 0.05, 0.053, 0.044][i]; s.tube(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return at(0.036 + long * t, b * (1 + 0.32 * t), -0.011 + 0.017 * t * t); }), 0.0125 * big, paint, { sides: 9 }); });
  s.tube(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return at(-0.012 + 0.05 * t, 0.04 + 0.036 * Math.sin(t * 1.7), -0.01 + 0.016 * t); }), 0.0135 * big, paint, { sides: 9 });
  return s.build();
}

/** The fingers and thumb as one shape, in the space of the thing. `palm` points from the thing to the wrist, `turn` is 1 when the fingers go round to the left of it. */
export function gripShape(kind: Exclude<GripKind, false | 'palm'>, w: Size, palm: Vec3, turn: 1 | -1, color: string, big = 1): THREE.BufferGeometry | null {
  const s = new Sculpt(1);
  const paint = { color, ink: color === INK ? 0 : 0.55 };
  const F = 0.0118 * big;
  kind = kindOf(kind, w);
  const from = kind === 'rim' && atEdge(w) ? Math.atan2(-w.cx, -w.cz) : Math.atan2(palm[0], palm[2]);
  if (kind === 'handle' || kind === 'rope' || kind === 'cloth') {
    // Closed: four fingers side by side, the thumb over them.
    const ring = around({ ...w, x: Math.max(0.009, Math.min(w.x, 0.03)), z: Math.max(0.009, Math.min(w.z, 0.03)) }, from, F * 0.9);
    const all = 2 * Math.PI * (Math.max(0.009, Math.min(Math.max(w.x, w.z), 0.03)) + F);
    const row = kind === 'cloth' ? [-0.4, 0.55] : [-1.35, -0.45, 0.45, 1.35];
    for (const y of row) s.tube(Array.from({ length: 9 }, (_, i) => add(ring(turn * lerp(0.05, 0.86, i / 8) * all).p, [0, y * F * 2.02, 0])), F, paint, { sides: 8 });
    s.tube(Array.from({ length: 7 }, (_, i) => { const q = ring(-turn * lerp(0.05, 0.5, i / 6) * all); return add(add(q.p, mul(q.out, F * 0.5 * (i / 6))), [0, (kind === 'cloth' ? 0.1 : 1.0 + 0.7 * (i / 6)) * F * 1.6, 0]); }), F * 1.1, paint, { sides: 8 });
    return s.build();
  }
  if (kind === 'rim') {
    // Over the edge on the side of the wrist: the thumb outside, the fingers inside, or the other way for a plate from below.
    const edge = around(w, from, 0)(0);
    const across: Vec3 = [edge.out[2], 0, -edge.out[0]];
    for (const k of [-1.35, -0.45, 0.45, 1.35]) {
      const c = add(edge.p, mul(across, k * F * 1.75));
      s.tube([add(c, add(mul(edge.out, F * 1.5), [0, -0.012, 0])), add(c, add(mul(edge.out, F * 0.9), [0, F * 1.1, 0])), add(c, add(mul(edge.out, -F * 1.2), [0, F * 1.6, 0])), add(c, add(mul(edge.out, -F * 3), [0, F * 1.1, 0]))], F, paint, { sides: 8 });
    }
    s.tube([add(edge.p, add(mul(edge.out, F * 1.5), mul(across, -turn * F * 1.5))), add(edge.p, add(mul(edge.out, F * 1.2), add(mul(across, -turn * F * 2.2), [0, -F * 2.2, 0]))), add(edge.p, add(mul(edge.out, -F * 1.4), add(mul(across, -turn * F * 2.4), [0, -F * 3, 0])))], F * 1.1, paint, { sides: 8 });
    return s.build();
  }
  const ring = around(w, from, F * 0.85);
  const reach = 0.088 * big;
  const row = kind === 'flat' ? [-1.2, -0.2, 0.8] : [-1.4, -0.45, 0.5, 1.4];
  // A palm between the thing and the wrist.
  const heel = ring(0);
  s.ball(add(heel.p, mul(heel.out, 0.006)), [0.03 * big, 0.033 * big, 0.017 * big], paint, { yaw: Math.atan2(heel.out[0], heel.out[2]), detail: 14 });
  row.forEach((y, k) => s.tube(Array.from({ length: 9 }, (_, i) => add(ring(turn * lerp(0.008, reach * (k === 0 || k === row.length - 1 ? 0.88 : 1), i / 8)).p, [0, y * F * 2.02, 0])), F, paint, { sides: 8 }));
  s.tube(Array.from({ length: 7 }, (_, i) => add(ring(-turn * lerp(0.006, reach * 0.72, i / 6)).p, [0, (0.3 + 1.5 * (i / 6)) * F * 1.3, 0])), F * 1.12, paint, { sides: 8 });
  return s.build();
}

/** Direction from the held thing to the palm, level with the ground: a little toward the wrist, mostly to the outer side of the body. */
export function palmSide(pose: Pose, side: Side, hand: Vec3): Vec3 {
  const arm = side === 'L' ? pose.armL : pose.armR;
  const back = norm(sub(arm.mid, hand));
  const out = mul(rightOf(pose.torsoYaw), side === 'R' ? 1 : -1);
  return norm([back[0] * 0.6 + out[0] * 0.85, 0, back[2] * 0.6 + out[2] * 0.85]);
}

/** Two hands flat on the sides of a box, the fingers forward. */
export function sidesShape(w: Size, color: string, big = 1): THREE.BufferGeometry {
  const s = new Sculpt(1);
  const paint = { color, ink: color === INK ? 0 : 0.55 };
  const F = 0.0118 * big;
  const long = Math.min(0.075 * big, w.z + 0.03);
  for (const k of [-1, 1]) {
    const x = w.cx + k * (w.x + F * 0.7);
    for (const [i, y] of [-1.5, -0.5, 0.5, 1.5].entries()) s.tube([[x, y * F * 2.02, w.cz - 0.03], [x, y * F * 2.02 + 0.004, w.cz + long * 0.5], [x, y * F * 2.02 + 0.006, w.cz + long * (i % 3 ? 1 : 0.86)]], F, paint, { sides: 8 });
    s.tube([[x, F * 2.4, w.cz - 0.035], [x, F * 5, w.cz - 0.012], [x, F * 5.6, w.cz + 0.014]], F * 1.1, paint, { sides: 8 });
  }
  return s.build();
}

