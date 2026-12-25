/** Worn weapons in the ink drawing: sorted between body, head and arms by where they really are. */
import type { Pose } from '../actor.ts';
import { add, dot, mul, norm, sub, type Vec3 } from '../math.ts';
import { sketch } from '../shape.ts';
import { cross, Sculpt, tone } from '../solid/sculpt.ts';
import { bowSculpt, coverSculpt } from '../fight/blades/covers.ts';
import type { GearItem, Holster } from './places.ts';
import { coverColors, metalColors, runOut } from './places.ts';

const kept = new Map<string, Sculpt>();
const paint = (h: Holster, what: 'weapon' | 'cover') => { const c = what === 'cover' ? coverColors(h) : metalColors(h); return `${what}|${h.weapon.name}|${c.color}|${c.accent}|${what === 'cover' ? `${h.rings}${h.inner}` : ''}`; };
/** The shape of the weapon, or of what it is carried in. `coarse` is for the ink drawing. */
export function gearSculpt(h: Holster, what: 'weapon' | 'cover', coarse = false): Sculpt {
  const key = `${coarse}|${paint(h, what)}`;
  let s = kept.get(key);
  if (s) return s;
  const w = h.weapon;
  s = new Sculpt(w.scale ?? 1);
  if (coarse) [s.detail, s.sketch] = [0.6, true];
  if (what === 'cover') coverSculpt(s, w, coverColors(h), h.rings?.map((y) => y / (w.scale ?? 1)), h.inner);
  else {
    const c = metalColors(h);
    const color = c.color ?? w.color;
    const accent = c.accent ?? w.accent ?? tone(color, -0.3);
    w.sculpt(s, { color, accent });
    if (w.as === 'bow') bowSculpt(s, color, accent, 0);
  }
  kept.set(key, s);
  return s;
}
export const gearKey = paint;

export interface InkGear { ctx: CanvasRenderingContext2D; pose: Pose; items: GearItem[]; n: Vec3; px: (p: Vec3) => { x: number; y: number }; M: number; line: number; ink: string; lit: number; flat: boolean; shadow?: boolean }
/**
 * `behind` everything of it, before the body is drawn. `middle` what is nearer to us than the trunk, over the body and the head but under the
 * near arms. `over` what hangs on a back that is turned to us: it covers head and arms.
 */
export function inkGear(o: InkGear, layer: 'behind' | 'middle' | 'over'): void {
  const { ctx, pose, n } = o;
  const axis = norm(sub(pose.torsoTop, pose.hips));
  /** How much nearer than the middle of the body at the same height. */
  const near = (p: Vec3) => { const up = Math.max(0, dot(sub(p, pose.hips), axis)); return dot(sub(p, add(pose.hips, mul(axis, up))), n); };
  for (const g of o.items) {
    const { holster: h, spot, state } = g;
    const back = h.place === 'back' || h.place === 'low back';
    const facing = dot(g.out, n);
    let clip: [Vec3, Vec3] | null = null;
    if (layer === 'over') { if (!back || facing <= 0.12) continue; } else if (layer === 'middle') {
      if (back && facing > 0.12) continue;
      if (h.place === 'boot') { if (facing <= 0) continue; } else {
        const [a, b] = [add(spot.at, mul(spot.y, -h.weapon.end - (state.run ?? 0))), add(spot.at, mul(spot.y, h.weapon.long))];
        const [da, db] = [near(a), near(b)];
        if (da <= 0.004 && db <= 0.004) continue;
        if (da <= 0 || db <= 0) { const t = da / (da - db); const at = add(a, mul(sub(b, a), t)); clip = da > db ? [at, a] : [at, b]; }
      }
    }
    ctx.save();
    if (clip) {
      const [p, q] = [o.px(clip[0]), o.px(clip[1])];
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const [ux, uy] = [(q.x - p.x) / l, (q.y - p.y) / l];
      const F = 4 * o.M;
      ctx.beginPath();
      ctx.moveTo(p.x - uy * F, p.y + ux * F); ctx.lineTo(p.x + uy * F, p.y - ux * F); ctx.lineTo(p.x + uy * F + ux * F, p.y - ux * F + uy * F); ctx.lineTo(p.x - uy * F + ux * F, p.y + ux * F + uy * F);
      ctx.closePath();
      ctx.clip();
    }
    const z = cross(spot.x, spot.y);
    // While it runs, the weapon is further out along the same line.
    const run = state.run ?? 0;
    const far = runOut(h.weapon, spot, run);
    const z2 = run ? cross(far.x, far.y) : z;
    const project = (p: Vec3, by = 0) => { const [q, zz] = by ? [far, z2] : [spot, z]; const w = add(q.at, add(mul(q.x, p[0]), add(mul(q.y, p[1]), mul(zz, p[2])))); const s = o.px(w); return { x: s.x, y: s.y, z: dot(sub(w, pose.hips), n) * o.M }; };
    const one = (s: Sculpt, by = 0, asMade = false) => { if (!s.empty) sketch(ctx, s, { half: 'front', eps: Infinity, asMade, solid: o.shadow, line: o.line, ink: o.ink, lit: o.lit, flat: o.flat, project: (p) => project(p, by) }); };
    // The scabbard covers the blade inside it. Rings of leather go round the pole.
    if (!state.out || state.run !== undefined) one(gearSculpt(h, 'weapon', true), run);
    if (h.weapon.as !== 'bow') one(gearSculpt(h, 'cover', true), 0, true);
    ctx.restore();
  }
}
