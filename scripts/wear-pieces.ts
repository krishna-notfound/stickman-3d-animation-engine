/** Every piece of the wardrobe in numbers: a part that touches neither the body nor another part floats; a part that is wholly under the skin is never seen. */
import { BUILDS, character, DEFAULT_BUILD, wearNames } from '../src/engine/design.ts';
import '../src/engine/presets/roles.ts';
import { beanOf, boxy, partSculpt, wornParts, type WornPart } from '../src/engine/shape.ts';
import type { Build } from '../src/engine/actor.ts';

export interface Fault { piece: string; build: string; what: 'floats' | 'hidden' | 'broken'; by: number; part: number }
/** Metres off the skin (minus: under it). */
function off(w: WornPart, b: Build, p: [number, number, number]): number {
  if (w.on === 'head') { const [wide, tall] = [b.headWide ?? 1, b.headTall ?? 1]; const q = [p[0] / wide, p[1] / tall, p[2] / wide]; const l = Math.hypot(...q) || 1e-6; const k = b.head * boxy([q[0] / l, q[1] / l, q[2] / l], b.headSquare ?? 0); return l - k; }
  if (w.on === 'body') { const B = beanOf(b); const y = Math.min(B.y1 - 0.002, Math.max(B.y0 + 0.002, p[1])); const [rx, rz] = B.at(y); const k = Math.hypot(p[0] / Math.max(0.01, rx), p[2] / Math.max(0.01, rz)); const d = (k - 1) * Math.min(rx, rz); const over = Math.abs(p[1] - y); return over > 1e-6 ? Math.max(d, over - 0.002) : d; }
  // Hands and feet: round their middle.
  return Math.hypot(p[0], w.on === 'foot' ? p[1] : p[1], w.on === 'foot' ? Math.max(0, p[2] - 0.09, -p[2]) : p[2]) - 0.034;
}
export function pieceFaults(name: string, build: string, more: object = {}): Fault[] {
  const look = character({ build, wear: [{ style: name, ...more }] } as never);
  const b = { ...DEFAULT_BUILD, ...(BUILDS as Record<string, Partial<Build>>)[build] } as Build;
  const out: Fault[] = [];
  for (const w of wornParts(look, b)) {
    if (w.name !== name) continue;
    const s = partSculpt(w, b);
    if (!s) continue;
    const { pos, pieces } = s.mesh();
    const box = pieces.map((p) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; let near = Infinity, far = -Infinity; for (let i = p.v0; i < p.v1; i++) { const q = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]] as [number, number, number]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } const d = off(w, b, q); near = Math.min(near, d); far = Math.max(far, d); } return { lo, hi, near, far, ok: pos.slice(p.v0 * 3, p.v1 * 3).every(Number.isFinite) }; });
    // Joined to the body directly, or by way of other parts.
    // A helmet stands off all round: whatever encloses the head is held by it.
    const held = box.map((q) => q.near < 0.02 || (w.on === 'head' && q.near < 0.06 && [0, 2].every((k) => q.lo[k] < -0.05 && q.hi[k] > 0.05)));
    for (let n = 0; n < pieces.length; n++) for (let i = 0; i < pieces.length; i++) if (!held[i]) for (let j = 0; j < pieces.length; j++) if (held[j] && touch(pos, pieces[i], pieces[j], box[i], box[j])) { held[i] = true; break; }
    box.forEach((q, i) => {
      if (!q.ok) out.push({ piece: name, build, what: 'broken', by: 0, part: i });
      else if (!held[i]) out.push({ piece: name, build, what: 'floats', by: q.near, part: i });
      else if (q.far < -0.004 && pieces[i].color !== 'ink') out.push({ piece: name, build, what: 'hidden', by: q.far, part: i });
    });
  }
  return out;
}
type Box = { lo: number[]; hi: number[] };
type P = { v0: number; v1: number };
function touch(pos: Float32Array, a: P, b: P, A: Box, B: Box): boolean {
  const g = 0.012;
  for (let k = 0; k < 3; k++) if (A.lo[k] > B.hi[k] + g || B.lo[k] > A.hi[k] + g) return false;
  const [sa, sb] = [Math.max(1, Math.floor((a.v1 - a.v0) / 160)), Math.max(1, Math.floor((b.v1 - b.v0) / 400))];
  for (let i = a.v0; i < a.v1; i += sa) for (let j = b.v0; j < b.v1; j += sb) if (Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]) < 0.03) return true;
  // Balls and tubes pushed into each other: the middle of one lies in the other.
  const inside = (x: Box, y: Box) => [0, 1, 2].every((k) => (x.lo[k] + x.hi[k]) / 2 > y.lo[k] && (x.lo[k] + x.hi[k]) / 2 < y.hi[k]);
  return inside(A, B) || inside(B, A);
}
if (process.argv[1]?.endsWith('wear-pieces.ts')) {
  const all = new Map<string, Fault>();
  for (const n of wearNames()) for (const b of Object.keys(BUILDS)) for (const f of pieceFaults(n, b)) { const k = `${f.piece} ${f.what}`; const had = all.get(k); if (!had || Math.abs(had.by) < Math.abs(f.by)) all.set(k, f); }
  for (const f of all.values()) console.log(`${f.piece.padEnd(18)} ${f.what.padEnd(7)} ${(f.by * 1000).toFixed(0)} mm  part ${f.part} on ${f.build}`);
  console.log(all.size, 'faults');
}
