/** What the cloth below the waist does on bodies that bend, squat, kneel and sit. */
import type { Pose } from '../src/engine/actor.ts';
import { add, clamp, dist, dot, forwardOf, lerp3, mul, rightOf, sub, type Vec3 } from '../src/engine/math.ts';
import { trouserRadius } from '../src/engine/bands.ts';
import { dressedArt } from '../src/engine/wear.ts';
import { drape, partSculpt, torsoFrame, wornParts } from '../src/engine/shape.ts';
import { bodies, type Body } from '../src/sheets/bent-poses.ts';
import '../src/engine/wardrobe.ts';

export { bodies };
export const GARMENTS = ['dhoti', 'lungi', 'sari', 'long kurta', 'skirt', 'dress', 'gown', 'tunic', 'trench coat', 'apron'];
/** Distance from a point to the trunk or a leg, less their thickness. */
export function offBody(p: Pose, q: Vec3): number {
  const line = (a: Vec3, b: Vec3, r: number) => { const d = sub(b, a); return dist(q, add(a, mul(d, clamp(dot(sub(q, a), d) / Math.max(1e-9, dot(d, d)), 0, 1)))) - r; };
  const b = p.build;
  let near = line(p.hips, p.torsoTop, b.waist);
  for (const l of [p.legL, p.legR]) near = Math.min(near, line(l.a, l.mid, 0.03), line(l.mid, l.end, 0.03));
  // Between the legs cloth spans from one to the other.
  for (let i = 0; i <= 10; i++) near = Math.min(near, line(lerp3(p.legL.a, p.legL.mid, i / 10), lerp3(p.legR.a, p.legR.mid, i / 10), 0.03), line(lerp3(p.legL.mid, p.legL.end, i / 10), lerp3(p.legR.mid, p.legR.end, i / 10), 0.03));
  return near;
}
export interface Hang { off: number; open: number; back: number; squeeze: number; stiff: string[]; at: Vec3 }
export function hangOf(garment: string, body: Body): Hang {
  const who = body.who([{ style: garment }]);
  const p = who.pose(body.frame);
  const F = torsoFrame(p);
  const put = drape(p, F, trouserRadius(dressedArt(who.look)));
  const out: Hang = { off: 0, open: 0, back: 0, squeeze: 1, stiff: [], at: [0, 0, 0] };
  for (const w of wornParts(who.look, p.build)) {
    const s = partSculpt(w, p.build, true);
    if (!s) continue;
    const { pos, pieces } = s.mesh();
    let stiff = 0;
    const strips = new Map<string, { y: number; at: Vec3 }[]>();
    for (const piece of pieces) for (let i = piece.v0; i < piece.v1; i++) {
      const own: Vec3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      if (own[1] > -0.02) continue;
      if (!piece.hang) stiff = Math.max(stiff, -own[1]);
      const at = piece.hang ? put(own).at : ([0, 1, 2].map((k) => F.at[k] + F.x[k] * own[0] + F.y[k] * own[1] * F.tall + F.z[k] * own[2]) as Vec3);
      const d = offBody(p, at);
      if (d > out.off) [out.off, out.at] = [d, at];
      if (piece.hang) { const key = (Math.round((Math.atan2(own[0], own[2]) / Math.PI) * 12)).toString(); (strips.get(key) ?? strips.set(key, []).get(key)!).push({ y: own[1], at }); }
    }
    if (stiff > 0.12) out.stiff.push(`${w.name} ${(stiff * 100).toFixed(0)}`);
    // The ring of the hem: how far it stands open between its upper and its lower side, where the thighs are level.
    const low = Math.min(...[...strips.values()].flat().map((v) => v.y));
    if (!Number.isFinite(low)) continue;
    const hem = [...strips.values()].flat().filter((v) => v.y < low + 0.012).map((v) => v.at);
    const f = forwardOf(p.yaw);
    const r = rightOf(p.yaw);
    for (let c = -3; c <= 3; c++) {
      const near = hem.filter((v) => Math.abs(dot(sub(v, p.hips), r) - c * 0.035) < 0.02);
      if (near.length < 2) continue;
      const ys = near.map((v) => v[1]);
      const zs = near.map((v) => dot(sub(v, p.hips), f));
      // A hole is only seen from the front when the ring stands upright.
      if (Math.max(...zs) - Math.min(...zs) < Math.max(...ys) - Math.min(...ys)) out.open = Math.max(out.open, Math.max(...ys) - Math.min(...ys));
    }
    for (const list of strips.values()) {
      const rows = [...new Map(list.sort((a, b) => b.y - a.y).map((v) => [Math.round(v.y * 60), v])).values()];
      let long = 0;
      for (let i = 1; i < rows.length; i++) {
        long += dist(rows[i].at, rows[i - 1].at);
        if (i > 1) { const [a, b] = [sub(rows[i - 1].at, rows[i - 2].at), sub(rows[i].at, rows[i - 1].at)]; if (dot(a, b) < -0.3 * Math.hypot(...a) * Math.hypot(...b) && Math.hypot(...b) > 0.008) out.back++; }
      }
      if (rows.length > 3) out.squeeze = Math.min(out.squeeze, long / (rows[0].y - rows[rows.length - 1].y));
    }
  }
  return out;
}
