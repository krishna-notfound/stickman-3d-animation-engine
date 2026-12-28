/**
 * Arms, legs, hands and feet of the 3D style. One mesh whose points are rewritten for each pose:
 * smooth tubes through the joints, with the same curve as the 2D ink lines.
 */
import * as THREE from 'three';
import type { Pose, Side } from '../actor.ts';
import { INK, type Art, type LimbCloth } from '../draw.ts';
import { add, clamp, dot, lerp, len, mul, norm, sub, type Vec3 } from '../math.ts';
import { cross, smooth } from './sculpt.ts';
import { beanOf, limbFrame, torsoFrame, type Bean, type Frame } from '../shape.ts';
import { ARM, dressLimb, LEG, limbPath, SLEEVE, TROUSER, type Dressed } from '../bands.ts';

const SIDES = 14;
const STEPS = 22;

/** Move a point out of the torso and head, so arms lie on the body instead of passing through it. */
function outside(p: Vec3, pose: Pose, F: Frame, B: Bean, gap: number, head: boolean): Vec3 {
  const d = sub(p, F.at);
  let x = dot(d, F.x);
  const y = dot(d, F.y);
  let z = dot(d, F.z);
  const ahead = B.ahead(clamp(y / F.tall, B.y0, B.y1)) * F.fat;
  z -= ahead;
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

/** The arm of the solid figure as a curve from the shoulder to the hand, resting on the body. */
export function solidArm(pose: Pose, side: Side, limb = 1): Vec3[] {
  const arm = side === 'L' ? pose.armL : pose.armR;
  const [F, B] = [torsoFrame(pose), beanOf(pose.build)];
  const path = limbPath(arm, STEPS).map((p, i) => {
    const t = i / STEPS;
    // The shoulder sinks into the body; further down the arm rests on it.
    return outside(p, pose, F, B, lerp(-0.012, ARM * limb + 0.004, smooth(t, 0, 0.3)), t > 0.4);
  });
  path[STEPS] = solidHand(pose, side);
  // Resting on the body can leave small corners. Ease them out.
  for (let k = 0; k < 3; k++) for (let i = 1; i < STEPS; i++) path[i] = add(mul(path[i], 0.5), mul(add(path[i - 1], path[i + 1]), 0.25));
  return path;
}

type Ring = { c: Vec3; a: Vec3; b: Vec3 };
const RINGS_ARM = 3 + STEPS + 1 + 3;
const RINGS_LEG = RINGS_ARM;
const RINGS_HAND = 9;
const RINGS_THUMB = 7;
const RINGS_FOOT = 12;
const RINGS_CLOTH = 3 + 14 + 1 + 3;
const BAND_STEPS = 7;
/** Closed at the bottom, up the outside, over the edge and a little way down inside. */
const RINGS_BAND = 3 + BAND_STEPS + 1 + 3;
const BASE = [RINGS_ARM, RINGS_HAND, RINGS_THUMB, RINGS_ARM, RINGS_HAND, RINGS_THUMB, RINGS_LEG, RINGS_FOOT, RINGS_LEG, RINGS_FOOT];

/** Colour of each piece in LAYOUT, and whether it needs an outline of its own. */
export function limbColors(art: Art): { color: string; ink: number; shine?: number }[] {
  const line = art.inkColor ?? INK;
  const arm = art.arms || line;
  const leg = art.legs || line;
  const hand = art.hands ?? arm;
  const foot = art.feet ?? leg;
  const bare: { color: string; ink: number; shine?: number }[] = [arm, hand, hand, arm, hand, hand, leg, foot, leg, foot].map((color) => ({ color, ink: color === line ? 0 : 0.85 }));
  for (const [c, on] of [[art.sleeves, art.arms !== false], [art.trousers, art.legs !== false]] as const) if (c && on) bare.push({ color: c.color, ink: 0.85 }, { color: c.color, ink: 0.85 });
  // Each cuff twice, left and right.
  for (const c of cuffsOf(art)) for (let i = 0; i < 2; i++) bare.push({ color: c.color, ink: c.on === 'foot' && art.tuck === false ? 0.3 : 0.7, shine: c.shine });
  return bare;
}

const BASE_RINGS = BASE.reduce((s, n) => s + n, 0);
const ARM_RINGS = 2 * (RINGS_ARM + RINGS_HAND + RINGS_THUMB);

/** Cuffs that have a limb to sit on, those of the hands first. */
const cuffsOf = (art: Art) => (['hand', 'foot'] as const).flatMap((on) => ((on === 'hand' ? art.arms : art.legs) === false ? [] : (art.cuffs ?? []).filter((c) => c.on === on)));
/** Sleeves and trousers are extra pieces after the bare limbs, then cuffs and shafts. */
const layoutFor = (art: Art): number[] => [...BASE, ...(art.sleeves && art.arms !== false ? [RINGS_CLOTH, RINGS_CLOTH] : []), ...(art.trousers && art.legs !== false ? [RINGS_CLOTH, RINGS_CLOTH] : []), ...cuffsOf(art).flatMap(() => [RINGS_BAND, RINGS_BAND])];

export function makeLimbs(art: Art = {}): THREE.BufferGeometry {
  const LAYOUT = layoutFor(art);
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
  const color = new Float32Array(rings * SIDES * 3);
  const ink = new Float32Array(rings * SIDES);
  const shine = new Float32Array(rings * SIDES);
  let v = 0;
  limbColors(art).forEach((p, i) => {
    const c = new THREE.Color(p.color);
    for (let k = 0; k < LAYOUT[i] * SIDES; k++, v++) {
      color.set([c.r, c.g, c.b], v * 3);
      ink[v] = p.ink;
      shine[v] = p.shine ?? 0;
    }
  });
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('ink', new THREE.BufferAttribute(ink, 1));
  g.setAttribute('shine', new THREE.BufferAttribute(shine, 1));
  g.setIndex(idx);
  // Rings of every piece, for checks.
  g.userData.rings = LAYOUT;
  g.boundingSphere = new THREE.Sphere();
  return g;
}

/** Rings for a tube with round ends. */
function tube(path: Vec3[], r: (t: number) => number, out: Ring[], hint: Vec3, round = 1): void {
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
  for (const k of [0.45, 0.8, 1]) ring(add(path[L], mul(d1, r(1) * k * round)), d1, r(1) * Math.sqrt(Math.max(0, 1 - k * k)));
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
export function poseLimbs(g: THREE.BufferGeometry, pose: Pose, art: Art = {}): void {
  const thick = art.limb ?? 1;
  const armR = ARM * thick;
  const legR = LEG * thick;
  const palm = (art.handSize ?? 1) * Math.max(1, thick * 0.85);
  const shoe = (art.footSize ?? 1) * Math.max(1, thick * 0.8);
  const legs: { path: Vec3[]; on: Dressed }[] = [];
  const hidden = [art.arms === false, art.legs === false];
  const F = torsoFrame(pose);
  const out: Ring[] = [];
  const LAYOUT = layoutFor(art);
  const cloth: Ring[] = [];
  /** Cloth round a limb: wider than the limb, and a little wider still at its open end. */
  const wrap = (path: Vec3[], c: LimbCloth, r: number, hint: Vec3, on: Dressed) => {
    const to = Math.min(clamp(c.length ?? 0.9, 0.05, 1) * 0.96, on.stop ?? 1) * (path.length - 1);
    const pts = Array.from({ length: 15 }, (_, i): Vec3 => {
      const t = (to * i) / 14;
      const k = Math.min(path.length - 2, Math.floor(t));
      return add(mul(path[k], 1 - (t - k)), mul(path[k + 1], t - k));
    });
    const R = r * (c.wide ?? 1) * Math.max(1, thick);
    tube(pts, (t) => Math.max(R * (0.92 + 0.12 * t), (on.bell ?? 0) * smooth(t, 0.55, 0.85)), cloth, hint, 0.35);
  };
  const cuffs = { hand: [] as Ring[][], foot: [] as Ring[][] };
  /** Boot shafts, cuffs and bangles: closed rings that follow the limb, with a rolled upper edge. */
  const bands = (path: Vec3[], where: 'hand' | 'foot', hint: Vec3): Dressed => {
    const on = dressLimb(path, where, art);
    // In the order of the design, which is the order of the colours.
    const list = art.cuffs?.filter((c) => c.on === where) ?? [];
    for (const c of list) {
      const b = on.bands.find((q) => q.cuff === c)!;
      const n = b.at.length - 1;
      const at = (u: number): { c: Vec3; r: number } => { const k = Math.min(n - 1, Math.floor(u * n)); const f = u * n - k; return { c: add(mul(b.at[k], 1 - f), mul(b.at[k + 1], f)), r: lerp(b.r[k], b.r[k + 1], f) }; };
      const rings: Ring[] = [];
      let side = hint;
      const ring = (u: number, r: number, slide = 0) => {
        const dir = norm(sub(at(Math.min(1, u + 0.05)).c, at(Math.max(0, u - 0.05)).c));
        side = sub(side, mul(dir, dot(side, dir)));
        side = len(side) < 1e-3 ? norm(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])) : norm(side);
        rings.push({ c: add(at(u).c, mul(dir, slide)), a: mul(side, r), b: mul(cross(dir, side), r) });
      };
      const [lo, hi] = [at(0).r, at(1).r];
      const sole = where === 'foot' && list[0] === c;
      // The heel end of a boot is round, a cuff is straight.
      ring(0, 0, sole ? -lo * 0.56 : 0.003);
      ring(0, sole ? lo * 0.66 : b.inner * 0.9, sole ? -lo * 0.44 : 0.002);
      ring(0, sole ? lo * 0.93 : lo - 0.002, sole ? -lo * 0.24 : -0.0005);
      for (let i = 0; i <= BAND_STEPS; i++) ring(i / BAND_STEPS, at(i / BAND_STEPS).r);
      ring(1, hi - 0.0022, 0.0022);
      ring(1, Math.min(hi - 0.004, b.inner + 0.0012), -0.005);
      ring(1, 0, -0.006);
      cuffs[where].push(rings);
    }
    return on;
  };
  // Same curve as the 2D style: one smooth line that passes near the joint.
  const bend = (a: Vec3, mid: Vec3, end: Vec3) => limbPath({ a, mid, end }, STEPS);
  for (const s of ['L', 'R'] as const) {
    const path = solidArm(pose, s, thick);
    const hand = path[STEPS];
    tube(path, () => armR, out, F.z);
    const worn = hidden[0] ? { bands: [] } : bands(path, 'hand', F.z);
    if (art.sleeves && !hidden[0]) wrap(path, art.sleeves, SLEEVE, F.z, worn);
    const dir = norm(sub(hand, path[STEPS - 3]));
    // Thumb side: forward and a little inward.
    let up = add(mul(F.z, 1), mul(F.x, s === 'L' ? -0.5 : 0.5));
    up = sub(up, mul(dir, dot(up, dir)));
    up = len(up) < 1e-3 ? F.x : norm(up);
    const flat = cross(dir, up);
    const h = palm;
    const c = add(hand, mul(dir, 0.01 * h));
    egg(c, dir, mul(up, 0.0375 * h), mul(flat, 0.032 * h), 0.043 * h, RINGS_HAND, out);
    const root = add(c, add(mul(up, 0.022 * h), mul(dir, -0.008 * h)));
    egg(add(root, add(mul(up, 0.014 * h), mul(dir, 0.009 * h))), norm(add(up, mul(dir, 0.55))), mul(norm(sub(dir, mul(up, 0.55))), 0.0135 * h), mul(flat, -0.0135 * h), 0.027 * h, RINGS_THUMB, out);
  }
  for (const s of ['L', 'R'] as const) {
    const leg = s === 'L' ? pose.legL : pose.legR;
    const foot = s === 'L' ? pose.footL : pose.footR;
    const up = limbFrame(pose, 'foot', s).y;
    // In a shoe the leg gets thin and stops above the sole, on the upper side of the foot however it is turned.
    const path = bend(leg.a, leg.mid, add(leg.end, art.feet ? mul(up, 0.007 * shoe) : [0, Math.max(0, legR - LEG), 0]));
    tube(path, art.feet ? (t) => legR * (1 - 0.5 * smooth(t, 0.93, 1)) : () => legR, out, F.x);
    if (!hidden[1]) legs.push({ path, on: bands(path, 'foot', F.x) });
    const along = sub(foot.toe, foot.ankle);
    const size = len(along);
    const f = norm(along);
    const side = cross(up, f);
    // A soft shoe: narrow at the heel, wide and round at the toe, flat on the floor.
    const mid = add(foot.ankle, add(mul(f, size * 0.5), mul(up, 0.0035 + 0.0255 * (shoe - 1))));
    egg(mid, f, mul(side, 0.0375 * shoe), mul(up, 0.0255 * shoe), size * 0.5 + 0.03 * shoe, RINGS_FOOT, out, (t) => 0.78 + 0.3 * smooth(t, 0.25, 0.8));
  }

  if (art.trousers) for (const p of legs) wrap(p.path, art.trousers, TROUSER, F.x, p.on);
  out.push(...cloth);
  // Left and right of each cuff follow one another, as in `limbColors`.
  for (const where of ['hand', 'foot'] as const) {
    const half = cuffs[where].length / 2;
    for (let i = 0; i < half; i++) out.push(...cuffs[where][i], ...cuffs[where][i + half]);
  }

  const P = g.getAttribute('position') as THREE.BufferAttribute;
  const N = g.getAttribute('normal') as THREE.BufferAttribute;
  const p = P.array as Float32Array;
  const n = N.array as Float32Array;
  let o = 0;
  out.forEach(({ c, a, b }, k) => { for (let i = 0; i < SIDES; i++) {
    // Limbs that are switched off shrink to nothing.
    const off = k < BASE_RINGS && hidden[k < ARM_RINGS ? 0 : 1];
    const u = off ? 0 : COS[i];
    const v = off ? 0 : SIN[i];
    if (off) c = pose.hips;
    p[o] = c[0] + a[0] * u + b[0] * v;
    p[o + 1] = c[1] + a[1] * u + b[1] * v;
    p[o + 2] = c[2] + a[2] * u + b[2] * v;
    o += 3;
  } });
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

export function normals(p: Float32Array, n: Float32Array, idx: ArrayLike<number>): void {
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
