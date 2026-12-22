/**
 * Arms, legs, hands and feet of the 3D style. One mesh whose points are rewritten for each pose:
 * smooth tubes through the joints, with the same curve as the 2D ink lines.
 */
import * as THREE from 'three';
import type { Build, Pose, Side } from '../actor.ts';
import { add, clamp, dot, forwardOf, lerp, len, mul, norm, sub, type Vec3 } from '../math.ts';
import { cross, smooth } from './sculpt.ts';
import { bean, type Bean } from './torso.ts';

const SIDES = 14;
const ARM = 0.0205;
const LEG = 0.0215;
const STEPS = 16;

/** Where the torso is and how it is turned. */
export interface Frame { at: Vec3; x: Vec3; y: Vec3; z: Vec3; fat: number; tall: number }
export function torsoFrame(p: Pose): Frame {
  const y = norm(sub(p.torsoTop, p.hips));
  // Turn first, then tip over, so a body lying flat still knows which way its chest points.
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...y));
  const turn = (v: Vec3) => new THREE.Vector3(...v).applyQuaternion(q).toArray() as Vec3;
  const f = forwardOf(p.torsoYaw);
  return { at: p.hips, x: turn([f[2], 0, -f[0]]), y, z: turn(f), fat: 1 / Math.sqrt(p.squash), tall: len(sub(p.torsoTop, p.hips)) / p.build.torso };
}

const beans = new Map<string, Bean>();
export function beanOf(b: Build): Bean {
  const k = `${b.waist},${b.chest},${b.depth},${b.torso}`;
  let v = beans.get(k);
  if (!v) beans.set(k, (v = bean(b)));
  return v;
}

/** Move a point out of the torso and head, so arms lie on the body instead of passing through it. */
function outside(p: Vec3, pose: Pose, F: Frame, B: Bean, gap: number, head: boolean): Vec3 {
  const d = sub(p, F.at);
  let x = dot(d, F.x);
  const y = dot(d, F.y);
  let z = dot(d, F.z);
  const h = y / F.tall;
  let out = p;
  if (h > B.y0 - gap && h < B.y1 + gap) {
    const [w, dp] = B.at(clamp(h, B.y0, B.y1));
    const a = w * F.fat + gap;
    const c = dp * F.fat + gap;
    const k = Math.hypot(x / a, z / c);
    if (k < 1) {
      if (k < 0.05) z = c;
      const s = 1 / Math.max(k, 0.05);
      const nx = k < 0.05 ? 0 : x * s;
      const nz = k < 0.05 ? c : z * s;
      x = nx - x;
      z = nz - (k < 0.05 ? 0 : z);
      out = add(p, add(mul(F.x, x), mul(F.z, z)));
    }
  }
  if (head) {
    const e = sub(out, pose.headCenter);
    const r = pose.build.head * (1 + Math.max(0, pose.headPop)) + gap;
    const l = len(e);
    if (l < r && l > 1e-4) out = add(pose.headCenter, mul(e, r / l));
  }
  return out;
}

/** The hand of the solid figure: where the pose puts it, unless that is inside the body. */
export function solidHand(pose: Pose, side: Side): Vec3 {
  const a = side === 'L' ? pose.armL : pose.armR;
  return outside(a.end, pose, torsoFrame(pose), beanOf(pose.build), 0.03, true);
}

type Ring = { c: Vec3; a: Vec3; b: Vec3 };
const RINGS_ARM = 3 + STEPS + 1 + 3;
const RINGS_LEG = RINGS_ARM;
const RINGS_HAND = 9;
const RINGS_THUMB = 7;
const RINGS_FOOT = 12;
const LAYOUT = [RINGS_ARM, RINGS_HAND, RINGS_THUMB, RINGS_ARM, RINGS_HAND, RINGS_THUMB, RINGS_LEG, RINGS_FOOT, RINGS_LEG, RINGS_FOOT];

export function makeLimbs(): THREE.BufferGeometry {
  const rings = LAYOUT.reduce((s, n) => s + n, 0);
  const idx: number[] = [];
  let r0 = 0;
  for (const n of LAYOUT) {
    for (let r = 0; r < n - 1; r++) for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const a = (r0 + r) * SIDES;
      const b = a + SIDES;
      idx.push(a + i, a + j, b + i, a + j, b + j, b + i);
    }
    r0 += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rings * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rings * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere();
  return g;
}

/** Rings for a tube with round ends. */
function tube(path: Vec3[], r: (t: number) => number, out: Ring[], hint: Vec3): void {
  const L = path.length - 1;
  let side = hint;
  const ring = (c: Vec3, dir: Vec3, k: number) => {
    let s = sub(side, mul(dir, dot(side, dir)));
    if (len(s) < 1e-3) s = cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
    side = norm(s);
    out.push({ c, a: mul(side, k), b: mul(cross(dir, side), k) });
  };
  const dirAt = (i: number) => norm(sub(path[Math.min(L, i + 1)], path[Math.max(0, i - 1)]));
  const d0 = dirAt(0);
  for (const k of [1, 0.8, 0.45]) ring(add(path[0], mul(d0, -r(0) * k)), d0, r(0) * Math.sqrt(Math.max(0, 1 - k * k)));
  path.forEach((p, i) => ring(p, dirAt(i), r(i / L)));
  const d1 = dirAt(L);
  for (const k of [0.45, 0.8, 1]) ring(add(path[L], mul(d1, r(1) * k)), d1, r(1) * Math.sqrt(Math.max(0, 1 - k * k)));
}
/** Rings for an egg along `dir`. */
function egg(c: Vec3, dir: Vec3, a: Vec3, b: Vec3, half: number, n: number, out: Ring[], fat: (t: number) => number = () => 1): void {
  for (let i = 0; i < n; i++) {
    const t = -Math.cos((Math.PI * i) / (n - 1));
    const k = Math.sqrt(Math.max(0, 1 - t * t)) * fat((t + 1) / 2);
    out.push({ c: add(c, mul(dir, half * t)), a: mul(a, k), b: mul(b, k) });
  }
}

/** Rewrite the limb mesh for a pose. */
export function poseLimbs(g: THREE.BufferGeometry, pose: Pose): void {
  const F = torsoFrame(pose);
  const B = beanOf(pose.build);
  const out: Ring[] = [];
  const bend = (a: Vec3, m: Vec3, e: Vec3) => {
    // Same curve as the 2D style: one smooth line that passes near the joint.
    const c: Vec3 = [0, 1, 2].map((i) => m[i] * 1.4 - (a[i] + e[i]) * 0.2) as Vec3;
    return Array.from({ length: STEPS + 1 }, (_, i): Vec3 => {
      const t = i / STEPS;
      return add(mul(a, (1 - t) ** 2), add(mul(c, 2 * t * (1 - t)), mul(e, t * t)));
    });
  };
  for (const s of ['L', 'R'] as const) {
    const arm = s === 'L' ? pose.armL : pose.armR;
    const path = bend(arm.a, arm.mid, arm.end).map((p, i) => {
      const t = i / STEPS;
      // The shoulder sinks into the body; further down the arm rests on it.
      return outside(p, pose, F, B, lerp(-0.012, ARM + 0.004, smooth(t, 0, 0.3)), t > 0.4);
    });
    const hand = outside(arm.end, pose, F, B, 0.03, true);
    path[STEPS] = hand;
    path[STEPS - 1] = add(mul(path[STEPS - 1], 0.6), mul(add(path[STEPS - 2], hand), 0.2));
    tube(path, () => ARM, out, F.z);
    const dir = norm(sub(hand, path[STEPS - 3]));
    // Thumb side: forward and a little inward.
    let up = add(mul(F.z, 1), mul(F.x, s === 'L' ? -0.5 : 0.5));
    up = sub(up, mul(dir, dot(up, dir)));
    up = len(up) < 1e-3 ? F.x : norm(up);
    const flat = cross(dir, up);
    const c = add(hand, mul(dir, 0.01));
    egg(c, dir, mul(up, 0.0375), mul(flat, 0.032), 0.043, RINGS_HAND, out);
    const root = add(c, add(mul(up, 0.022), mul(dir, -0.008)));
    egg(add(root, add(mul(up, 0.014), mul(dir, 0.009))), norm(add(up, mul(dir, 0.55))), mul(norm(sub(dir, mul(up, 0.55))), 0.0135), mul(flat, 0.0135), 0.027, RINGS_THUMB, out);
  }
  for (const s of ['L', 'R'] as const) {
    const leg = s === 'L' ? pose.legL : pose.legR;
    const foot = s === 'L' ? pose.footL : pose.footR;
    const path = bend(leg.a, leg.mid, leg.end);
    tube(path, () => LEG, out, F.x);
    const along = sub(foot.toe, foot.ankle);
    const size = len(along);
    const f = norm(along);
    let up = sub(leg.mid, foot.ankle);
    up = sub(up, mul(f, dot(up, f)));
    up = len(up) < 0.02 ? norm(cross(f, [1, 0, 0])) : norm(up);
    const side = cross(up, f);
    // A soft shoe: narrow at the heel, wide and round at the toe, flat on the floor.
    const mid = add(foot.ankle, add(mul(f, size * 0.5), mul(up, 0.0035)));
    egg(mid, f, mul(side, 0.0375), mul(up, 0.0255), size * 0.5 + 0.03, RINGS_FOOT, out, (t) => 0.78 + 0.3 * smooth(t, 0.25, 0.8));
  }

  const P = g.getAttribute('position') as THREE.BufferAttribute;
  const N = g.getAttribute('normal') as THREE.BufferAttribute;
  const p = P.array as Float32Array;
  const n = N.array as Float32Array;
  let o = 0;
  for (const { c, a, b } of out) for (let i = 0; i < SIDES; i++) {
    const u = COS[i];
    const v = SIN[i];
    p[o] = c[0] + a[0] * u + b[0] * v;
    p[o + 1] = c[1] + a[1] * u + b[1] * v;
    p[o + 2] = c[2] + a[2] * u + b[2] * v;
    o += 3;
  }
  normals(p, n, (g.index as THREE.BufferAttribute).array);
  // The tip of a rounded end is one point shared by a whole ring: give it one direction.
  let r0 = 0;
  for (const k of LAYOUT) {
    for (const r of [r0, r0 + k - 1]) {
      const m: Vec3 = [0, 0, 0];
      for (let i = 0; i < SIDES * 3; i++) m[i % 3] += n[r * SIDES * 3 + i];
      const l = Math.max(1e-9, len(m));
      for (let i = 0; i < SIDES * 3; i++) n[r * SIDES * 3 + i] = m[i % 3] / l;
    }
    r0 += k;
  }
  P.needsUpdate = N.needsUpdate = true;
  g.boundingSphere!.center.set(pose.hips[0], pose.hips[1], pose.hips[2]);
  g.boundingSphere!.radius = 1.6;
}
const COS = Array.from({ length: SIDES }, (_, i) => Math.cos((i / SIDES) * Math.PI * 2));
const SIN = Array.from({ length: SIDES }, (_, i) => Math.sin((i / SIDES) * Math.PI * 2));

function normals(p: Float32Array, n: Float32Array, idx: ArrayLike<number>): void {
  n.fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3;
    const b = idx[i + 1] * 3;
    const c = idx[i + 2] * 3;
    const ux = p[b] - p[a];
    const uy = p[b + 1] - p[a + 1];
    const uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a];
    const vy = p[c + 1] - p[a + 1];
    const vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      n[k] += x;
      n[k + 1] += y;
      n[k + 2] += z;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
}
