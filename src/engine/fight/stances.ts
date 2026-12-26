/** How a fighter stands ready. A stance is data: feet, height, turn of the hips, and where the hands wait. */
import type { Fighter, Part } from './rig.ts';
import type { StanceName } from './moves.ts';
import type { Vec3 } from '../math.ts';

/** All places are for a left lead: right, and forward or [right, up, forward], in metres. */
export interface Stance {
  /** Front and back foot: [right, forward, turn to the right in radians, heel up in radians]. */
  front: [number, number, number, number];
  back: [number, number, number, number];
  /** Hips lower than standing straight, their turn to the right, lean, and the chest over the hips. */
  low: number; turn: number; lean: number; twist?: number;
  hands: { front: Vec3; back: Vec3 };
  elbows?: { front?: Vec3; back?: Vec3 };
  /** How lively it is while waiting, 0 to 1. */
  alive: number;
  /** What the body does while it waits, on top of the guard and instead of the small bounce of everybody: hopping, nodding, one leg in the air. A blow or a step takes it away by itself. */
  idle?: (t: number, seed: number) => Idle;
  /** How the feet go when he moves in the guard: how high they are lifted, and how deep the body dips (negative: it bounces up). */
  glide?: { height?: number; dip?: number };
  /** How he comes closer, goes back and circles in this stance: written instead of the usual glide. Returns when both feet stand in their places. */
  goes?: (a: Fighter, t: number, to: [number, number], F: number, o: { yaw: number; from: [number, number] }) => number;
}
/** A moment of waiting. Everything is added to the guard, for a left lead. */
export interface Idle {
  body?: Partial<Record<Part, number>>;
  /** Both feet off the ground, metres. */
  hop?: number;
  /** A hand away from its place in the guard: [right, up, forward]. */
  front?: Vec3; back?: Vec3;
  /** One foot held in the air instead of standing: [outward, up, forward] of the hips, where the toes point, and the knee. */
  leg?: { which: 'front' | 'back'; at: Vec3; toe: Vec3; knee: Vec3 };
  /** Standing feet: [lifted in metres, heel up in radians], for somebody on his toes or with a tapping foot. */
  feet?: { front?: [number, number]; back?: [number, number] };
}
const STANCES = new Map<string, Stance>(Object.entries({
  boxer: { front: [-0.08, 0.17, 0.35, 0], back: [0.11, -0.17, 0.95, 0.55], low: 0.07, turn: 0.5, lean: 0.13, twist: 0.1, hands: { front: [-0.1, 0.5, 0.37], back: [0.15, 0.47, 0.25] }, alive: 1 },
  street: { front: [-0.1, 0.18, 0.3, 0], back: [0.12, -0.18, 0.85, 0.25], low: 0.06, turn: 0.45, lean: 0.1, hands: { front: [-0.13, 0.43, 0.38], back: [0.17, 0.36, 0.26] }, alive: 0.7 },
  martial: { front: [-0.03, 0.25, 0.1, 0], back: [0.06, -0.21, 1.2, 0], low: 0.13, turn: 0.8, lean: 0.02, twist: 0.1, hands: { front: [-0.12, 0.44, 0.45], back: [0.08, 0.24, 0.24] }, alive: 0.45 },
  swordsman: { front: [0.08, 0.2, 0.1, 0], back: [-0.08, -0.2, 0.7, 0.2], low: 0.09, turn: 0.2, lean: 0.08, hands: { front: [-0.04, 0.2, 0.34], back: [0.08, 0.24, 0.32] }, alive: 0.4 },
  hero: { front: [-0.15, 0.1, -0.15, 0], back: [0.15, -0.1, 0.55, 0], low: 0.03, turn: 0.2, lean: -0.03, hands: { front: [-0.26, 0.06, 0.12], back: [0.26, 0.06, 0.08] }, alive: 0.3 },
  calm: { front: [-0.1, 0.03, -0.3, 0], back: [0.1, -0.03, 0.35, 0], low: 0.005, turn: 0.1, lean: -0.02, hands: { front: [-0.19, 0.0, 0.07], back: [0.19, 0.0, 0.05] }, alive: 0.25 },
} satisfies Record<string, Stance>));

export function defineStance(name: string, s: Stance): string { STANCES.set(name, s); return name; }
export const stanceNames = (): string[] => [...STANCES.keys()];
export function stanceOf(name: StanceName): Stance {
  const s = STANCES.get(name);
  if (!s) throw new Error(`Unknown stance "${name}". Use one of: ${stanceNames().join(', ')}. Or make your own with defineStance('${name}', ...).`);
  return s;
}
/** The stance somebody is in now, as his level stands in it. */
export const standing = (a: Fighter): Stance => {
  const s = stanceOf(a.stance);
  if (!a.ways) return s;
  const q = a.ways.stand(s);
  // Whoever still stands like this also waits and goes like this; who is afraid, or far above it, does not.
  const far = Math.hypot(...s.hands.front.map((v, i) => v - q.hands.front[i]));
  return (s.idle || s.goes) && far < 0.2 ? { ...q, idle: s.idle ?? q.idle, goes: s.goes } : q;
};
/** Hands and trunk go back to the guard. Feet are left alone: see `plant` in steps.ts. */
export function guard(a: Fighter, t0: number, t1: number, o: { only?: 'hands' | 'body' } = {}): void {
  const s = standing(a);
  const F = t1 - t0;
  a.waits(t0, s.alive > 0 ? s.idle : undefined, s.alive);
  if (o.only !== 'hands') {
    // Hips come back first, the chest and the head follow.
    a.set(t0, t0 + F * 0.8, { hip: -s.turn, h: a.build.hip - s.low * (a.build.hip / 0.67), shiftF: 0, shiftR: 0 });
    a.set(t0 + F * 0.12, t1, { twist: s.twist ?? 0, lean: s.lean, sway: 0, alive: s.alive });
    a.set(t0, t1, { neckF: 0, neckR: 0, headYaw: 0, headPitch: 0, headRoll: 0, flip: 0, tilt: 0, spin: 0, look: 1, squash: 1 });
  }
  if (o.only !== 'body') for (const h of ['front', 'back'] as const) {
    const [right, up, forward] = s.hands[h];
    a.hand(h, t0 + (h === 'front' ? 0 : F * 0.1), t1, { right, up, forward }, { elbow: s.elbows?.[h] });
  }
  if (o.only !== 'body') for (const k of a.along) k.guard?.(t0, t1);
}
