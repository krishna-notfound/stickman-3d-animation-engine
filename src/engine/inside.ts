/** Keeps somebody inside a thing with a roof: a car, a cockpit, a hut. The room itself, and who fits in it, is in `room.ts`. */
import type { Actor, Pose } from './actor.ts';
import type { Vec3 } from './math.ts';
import { bowed, bowFor, headIn, headOutline, heldInside, stoodAt, type Bow, type Room, type Stood } from './room.ts';

export const from0 = (f: number | undefined): number => (f === undefined || !Number.isFinite(f) ? 0 : f);
/**
 * Keeps somebody in a room, in its metres. Who is too tall bends a little, once and for all; who does not fit even so is told to the author.
 * `hold` shortens every movement so that the head stops softly before the roof.
 */
const WEIGHT = [1, 0.85, 0.55, 0.2]; const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export function insideOf(a: Actor, whole: Room, first = 0, within: (f: number) => boolean = () => true): { asks: (p: Pose) => boolean; bend: (p: Pose) => void; hold: (p: Pose, was: Stood, f: number) => void; left: () => number } {
  let set: { room: Room; bow: Bow; dir: Vec3; left: number } | null = null; const done = new Map<number, number[]>(); let beside = false; const outline = (p: Pose) => headOutline(a.look, p.build);
  let asking: { seen: Pose | null } | null = null;
  // Always worked out from the same frame, whichever is drawn first.
  const know = () => { if (set) return set; const q: { seen: Pose | null } = { seen: null }; asking = q; a.pose(first); const p = q.seen; asking = null; if (!p) return (set = { room: whole, bow: { down: 0, ahead: 0 }, dir: [1, 0, 0], left: 0 }); const o = outline(p); const room = whole; const dir: Vec3 = [Math.sin(p.torsoYaw), 0, Math.cos(p.torsoYaw)]; const { bow, left } = bowFor(room, o, p.headCenter, { headYaw: p.torsoYaw, headPitch: 0, headRoll: 0 }, dir); set = { room, bow, dir, left }; const q2: Pose = { ...p, armL: { ...p.armL }, armR: { ...p.armR } }; bowed(q2, bow, dir); heldInside(q2, stoodAt(q2), room, o); if (left < 0 && headIn(room, o, q2.headCenter, q2).deep > 0) a.problems.push(`does not fit in here: the head is ${Math.round(-left * 100)} cm in ${headIn(room, o, p.headCenter, p).name}. Make the room higher or the seat lower, or take a lower hat.`); return set; };
  return {
    asks: (p) => { if (!asking) return false; asking.seen ??= p; return true; },
    bend: (p) => { const s = know(); bowed(p, s.bow, s.dir); }, left: () => set?.left ?? 0,
    hold: (p, was, f) => {
      const s = know(); const o = outline(p); const flat = (q: Pose, w: Stood): number[] => [...sub3(q.headCenter, w.headCenter), ...sub3(q.torsoTop, w.torsoTop), ...sub3(q.hips, w.hips), ...[q.armL, q.armR].flatMap((l, n) => [...sub3(l.a, w.arms[n * 3]), ...sub3(l.mid, w.arms[n * 3 + 1]), ...sub3(l.end, w.arms[n * 3 + 2])])];
      const own = (): number[] => { let d = done.get(f); if (!d) { const q = { ...p, armL: { ...p.armL }, armR: { ...p.armR } }; heldInside(q, was, s.room, o); d = flat(q, was); if (done.size > 1500) done.clear(); done.set(f, d); } return d; };
      const mine = own(); if (beside) return;
      // Softly in time too: the mean over a few frames. Between two places with room there is room.
      const sum = mine.map((v) => v * WEIGHT[0]); let w = WEIGHT[0]; beside = true; try { for (let n = 1; n < WEIGHT.length; n++) for (const g of [f - n, f + n]) { if (!done.has(g) && within(g)) a.pose(g); const d = done.get(g); if (d) { d.forEach((v, c) => { sum[c] += v * WEIGHT[n]; }); w += WEIGHT[n]; } } } finally { beside = false; }
      const at = (base: Vec3, c: number): Vec3 => [base[0] + sum[c] / w, base[1] + sum[c + 1] / w, base[2] + sum[c + 2] / w]; p.headCenter = at(was.headCenter, 0); p.torsoTop = at(was.torsoTop, 3); p.hips = at(was.hips, 6); [p.armL, p.armR].forEach((l, n) => { l.a = at(was.arms[n * 3], 9 + n * 9); l.mid = at(was.arms[n * 3 + 1], 12 + n * 9); l.end = at(was.arms[n * 3 + 2], 15 + n * 9); });
      heldInside(p, stoodAt(p), s.room, o);
    },
  };
}

/** The same when the room is not known at once: as soon as somebody says which vehicle it is, they are held in it. */
export function heldIn(a: Actor, room: () => Room | null, first = 0, within: (f: number) => boolean = () => true): () => ReturnType<typeof insideOf> | null {
  let was: Room | null = null; let kept: ReturnType<typeof insideOf> | null = null; return () => { const r = room(); if (r !== was) { was = r; kept = r ? insideOf(a, r, first, within) : null; } return kept; };
}
