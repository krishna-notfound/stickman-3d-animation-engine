/** The pose of an animal on one frame: everything needed to draw it, in world metres. */
import type { AnimalBuild, AnimalFaceState } from './design.ts';
import type { LegName } from './gaits.ts';
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../math.ts';

/** A place with a direction: +x its left, +y up, +z to the front. */
export interface Bone { at: Vec3; x: Vec3; y: Vec3; z: Vec3 }
/** One ring of a body part. */
export interface Station extends Bone { half: number; up: number; down: number }

export interface AnimalLeg {
  name: LegName;
  /** From the body down: hip (or withers), stifle (or elbow), hock (or knee), and the joint above the foot. */
  joints: Vec3[];
  /** Where the foot touches the ground, and how it is turned. */
  foot: Bone;
  planted: boolean;
  /** Height of the ground below. */
  floor: number;
}
export interface AnimalPose {
  frame: number; build: AnimalBuild; size: number;
  /** Point on the ground below the middle of the body, and its direction. */
  root: Vec3; yaw: number;
  /** Body frame at the hip and at the withers. */
  hips: Bone; withers: Bone;
  trunk: Station[]; neck: Station[]; head: Bone;
  /** Opening of the mouth in radians. */
  jaw: number;
  /** Turn of each ear: forward and back, and out, in radians from its rest. */
  ears: { L: [number, number]; R: [number, number] };
  legs: AnimalLeg[];
  tail: Vec3[]; nose?: Vec3[];
  /** Wings of a bird: shoulder, elbow, wrist and tip, and how far they are folded, 0 to 1. */
  wings?: { L: Vec3[]; R: Vec3[]; fold: number };
  /** How the last movement still pulls at loose things: left, up and forward, in metres. */
  lag: Vec3;
  face: AnimalFaceState;
}

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A bone at a place that looks along `z`, with its back toward `up`. */
export function boneAt(at: Vec3, z: Vec3, up: Vec3): Bone {
  const f = norm(z);
  let y = sub(up, mul(f, dot(up, f)));
  if (dot(y, y) < 1e-8) y = Math.abs(f[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  y = norm(sub(y, mul(f, dot(y, f))));
  return { at, x: cross(y, f), y, z: f };
}
/** A point given in the frame of a bone. */
export const onBone = (b: Bone, x: number, y: number, z: number): Vec3 => [
  b.at[0] + b.x[0] * x + b.y[0] * y + b.z[0] * z,
  b.at[1] + b.x[1] * x + b.y[1] * y + b.z[1] * z,
  b.at[2] + b.x[2] * x + b.y[2] * y + b.z[2] * z,
];
/** Turn a vector about an axis. */
export function spin(v: Vec3, axis: Vec3, a: number): Vec3 {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)));
}
/** Turn a bone: nose down (`pitch`), to its left (`yaw`) and over to its left side (`roll`). */
export function turnBone(b: Bone, pitch: number, yaw = 0, roll = 0): Bone {
  let { x, y, z } = b;
  if (yaw) [x, z] = [spin(x, y, yaw), spin(z, y, yaw)];
  if (pitch) [y, z] = [spin(y, x, pitch), spin(z, x, pitch)];
  if (roll) [x, y] = [spin(x, z, -roll), spin(y, z, -roll)];
  return { at: b.at, x, y, z };
}

/** The ring of a part at a place between two of its rings, `k` counted in rings. */
export function stationAt(list: Station[], k: number): Station {
  const i = clamp(Math.floor(k), 0, list.length - 2);
  const t = clamp(k - i, 0, 1);
  const [a, b] = [list[i], list[i + 1]];
  const m = (p: Vec3, q: Vec3): Vec3 => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
  return { ...boneAt(m(a.at, b.at), m(a.z, b.z), m(a.y, b.y)), half: lerp(a.half, b.half, t), up: lerp(a.up, b.up, t), down: lerp(a.down, b.down, t) };
}
/** A spot on the skin and its direction out. `v` runs round: 0 below, 0.25 left, 0.5 on top, 0.75 right. `off` lifts it. */
export function skinAt(s: Station, v: number, off = 0): { at: Vec3; out: Vec3 } {
  const a = v * 2 * Math.PI;
  const [sn, cs] = [Math.sin(a), -Math.cos(a)];
  const tall = cs > 0 ? s.up : s.down;
  const out = norm(add(mul(s.x, sn / Math.max(1e-4, s.half)), mul(s.y, cs / Math.max(1e-4, tall))));
  return { at: add(add(s.at, add(mul(s.x, sn * s.half), mul(s.y, cs * tall))), mul(out, off)), out };
}
