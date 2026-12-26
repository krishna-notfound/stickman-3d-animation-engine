/**
 * What is wrong with the way people answer something, in plain words: all on one frame, all in one pose, everybody looks at the viewer,
 * an arm goes through a face. `src/world/check.ts` asks for it in every scene; it runs in Node too.
 */
import type { Actor, Pose } from './actor.ts';
import { occasionsOf } from './reaction.ts';
import { beyondNeck, neckOf } from './neck.ts';
import { add, dot, mul, sub, wrapPi, type Vec3 } from './math.ts';

export interface ReactionView { frames: number; camera?: (f: number) => { pos: Vec3 }; shown?: (name: string, f: number) => boolean }
const SUDDEN = /^(startle|react|reacts:|jump|face "(shock|alarmed|afraid|agape|worried|cry|weeping)")/;
/** The nearest a line from a to b comes to a point, and how far along. */
const near = (p: Vec3, a: Vec3, b: Vec3): number => { const d = sub(b, a); const k = Math.max(0, Math.min(1, dot(sub(p, a), d) / Math.max(1e-9, dot(d, d)))); return Math.hypot(...sub(p, add(a, mul(d, k)))); };
/** How deep an arm goes into a head: 1 touches the skin, 0 goes through the middle. */
export function armInHead(arm: Pose, head: Pose): number {
  const c = head.headCenter; const R = head.build.head * Math.min(head.build.headWide ?? 1, head.build.headTall ?? 1); let least = 9;
  for (const l of [arm.armL, arm.armR]) least = Math.min(least, near(c, l.a, l.mid) / R, near(c, l.mid, l.end) / R); return least;
}
/** The same as the viewer sees it: an arm before the face of somebody else, between the eyes and the mouth. */
export function armOverFace(arm: Pose, head: Pose, cam: Vec3): boolean {
  const c = head.headCenter; const view = sub(c, cam); const far = Math.hypot(...view); const n = mul(view, 1 / far); if (Math.cos(head.headYaw - Math.atan2(-n[0], -n[2])) < -0.2) return false;
  const flat = (p: Vec3): { q: Vec3; d: number } => { const d = sub(p, cam); const deep = dot(d, n); return { q: mul(sub(d, mul(n, deep)), far / Math.max(0.1, deep)), d: deep }; };
  return [arm.armL, arm.armR].some((l) => [[l.a, l.mid], [l.mid, l.end]].some(([a, b]) => { const [x, y] = [flat(a), flat(b)]; if (Math.min(x.d, y.d) > far) return false; for (let k = 0; k <= 8; k++) { const q = add(x.q, mul(sub(y.q, x.q), k / 8)); const d = x.d + ((y.d - x.d) * k) / 8; if (d < far && Math.hypot(...q) < head.build.head * 0.62) return true; } return false; }));
}
/** How somebody holds the body, seen from the own hips: for comparing two people. */
const shapeOf = (p: Pose): number[] => { const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)]; const own = (v: Vec3): number[] => { const d = sub(v, p.hips); const z = p.build.arm / 0.265; return [(-d[0] * c + d[2] * s) / z, d[1] / z, (d[0] * s + d[2] * c) / z]; }; return [...own(p.armL.end), ...own(p.armR.end), wrapPi(p.headYaw - p.yaw) * 0.25, p.headPitch * 0.25]; };
const list = (names: string[]): string => (names.length > 5 ? `${names.slice(0, 5).join(', ')} and ${names.length - 5} more` : names.join(', '));

/** Heads that stand on the trunk as no neck allows, for longer than a moment: nod 20 degrees, back 22, aside 16, turn 65. Who lies, falls or fights is left out. */
export function neckFaults(actors: Record<string, Actor>, o: ReactionView): string[] {
  const DEG = 180 / Math.PI; const out: string[] = [];
  for (const [name, a] of Object.entries(actors)) {
    let run = 0, most = 0, at = 0; let worst: string | null = null; let far = 0;
    for (let f = 0; f <= o.frames; f += 2) {
      const own = f < o.frames && (o.shown?.(name, f) ?? true) && !a['performed'](f); const p = own ? a.pose(f) : null; const d = p && !p.rest && !p.tumbling && !(p.tipped && !a.rides.some((r) => r.on(f))) ? beyondNeck(p) * DEG : 0;
      if (d > 4) { run++; if (d > most) { most = d; at = f; } continue; } if (run >= 5 && most > far) { far = most; const n = neckOf(a.pose(at)); worst = `${name}: the head is bent further than a neck can, worst at frame ${at} (nods ${Math.round(n.pitch * DEG)} degrees, tilts ${Math.round(n.roll * DEG)}, turns ${Math.round(n.yaw * DEG)}; a neck: 20, 16, 65). Bend or turn the trunk instead (lean, twist, turnTo), or keepNeck(${name}, from, until).`; } run = 0; most = 0;
    }
    if (worst) out.push(worst);
  }
  return out;
}

export function reactionFaults(actors: Record<string, Actor>, o: ReactionView): string[] {
  const out: string[] = []; const all = Object.entries(actors); const drawn = (n: string, f: number) => o.shown?.(n, f) ?? true; const poses = new Map<string, Pose>(); const poseOf = (n: string, a: Actor, f: number): Pose => { const k = `${n} ${f}`; let p = poses.get(k); if (!p) poses.set(k, (p = a.pose(f))); return p; };
  // ---- the same moment, and the same pose
  const starts = all.flatMap(([name, a]) => { const t = a.log.filter((e) => SUDDEN.test(e.kind) && e.t > 3 && e.t < o.frames && drawn(name, Math.round(e.t))).map((e) => e.t); return t.map((x) => ({ name, a, t: x })); }).sort((x, y) => x.t - y.t); let told = -Infinity;
  for (const s of starts) {
    if (s.t < told + 20) continue; const together = [...new Map(starts.filter((x) => x.t >= s.t && x.t < s.t + 1.5).map((x) => [x.name, x])).values()]; if (together.length < 3) continue; told = s.t; const f = Math.round(s.t); const names = together.map((x) => x.name);
    const fix = `reactTo({ ${names.slice(0, 4).join(', ')} }, { at: ${f}, place: [x, y, z], kind: 'danger' }) gives each an own moment, an own act and something to look at.`; const at = Math.min(o.frames - 1, f + 9); const shapes = together.map((x) => shapeOf(poseOf(x.name, x.a, at)));
    const same = shapes.filter((q, i) => shapes.some((r, k) => k !== i && Math.hypot(...q.map((v, j) => v - r[j])) < 0.09)).length; const rest = shapes.every((q) => q[1] < 0.05 && q[4] < 0.05);
    out.push(same >= 3 && !rest ? `${list(names)} react on the same frame ${f} and all in the same pose, like puppets on one string. ${fix}` : `${list(names)} react on the same frame ${f}. ${fix}`);
  }
  // ---- everybody looks at the viewer while something happens elsewhere
  if (o.camera) for (const { t, who, place } of [...occasionsOf(actors ? Object.values(actors) : []).map((x) => ({ t: x.e.at, who: all, place: x.place as ((f: number) => Vec3) | null })), ...[...new Set(starts.map((s) => Math.round(s.t)))].filter((t) => starts.filter((s) => Math.abs(s.t - t) < 12).length >= 3).slice(0, 6).map((t) => ({ t, who: all.filter(([n]) => starts.some((s) => s.name === n && Math.abs(s.t - t) < 12)), place: null }))]) {
    const f = Math.min(o.frames - 1, Math.round(t + 26)); const cam = o.camera(f).pos; if (f < t + 12) continue; const seen = who.filter(([n]) => drawn(n, f)); if (seen.length < 3) continue; if (place) { const p = place(f); const mid = seen[0][1].headPoint(f); const [u, v] = [sub(p, mid), sub(cam, mid)]; if (dot(u, v) / (Math.hypot(...u) * Math.hypot(...v) || 1) > 0.93) continue; }
    const ours = seen.filter(([n, a]) => { const p = poseOf(n, a, f); const c = p.headCenter; return Math.abs(wrapPi(Math.atan2(cam[0] - c[0], cam[2] - c[2]) - p.headYaw - p.face.gazeX * 0.55)) < 0.2 && Math.abs(p.face.gazeY) < 0.45; });
    if (ours.length >= 3 && ours.length >= seen.length * 0.7) { out.push(`${list(ours.map(([n]) => n))} look at the viewer at frame ${f}, and not at what happens. Say where it is: place in reactTo, or lookAt([x, y, z], ${Math.round(t)}).`); break; }
  }
  // ---- an arm through a face, the own or that of somebody near
  const said = new Set<string>();
  for (let f = 0; f < o.frames; f += 6) for (const [n, a] of all) {
    if (!drawn(n, f)) continue; const p = poseOf(n, a, f); if (p.tumbling || p.tipped) continue;
    for (const [m, b] of all) {
      if (said.has(`${n} ${m}`) || !drawn(m, f)) continue; const [r, q] = [a.rootAt(f), b.rootAt(f)]; if (Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]) > 1) continue; const other = poseOf(m, b, f); const deep = armInHead(p, other); const over = n !== m && deep >= 0.72 && o.camera && armOverFace(p, other, o.camera(f).pos) && armOverFace(poseOf(n, a, Math.min(o.frames - 1, f + 8)), poseOf(m, b, Math.min(o.frames - 1, f + 8)), o.camera(Math.min(o.frames - 1, f + 8)).pos);
      if (deep < (n === m ? 0.5 : 0.72) || over) { said.add(`${n} ${m}`); out.push(`An arm of ${n} goes ${over ? 'across' : 'through'} the ${n === m ? 'own face' : `face of ${m}`} at frame ${f}. ${n === m ? 'Put the hand further forward or to the side' : `Lower the hand to the back or the shoulder of ${m}, move them apart, or film from the other side`}.`); }
    }
  }
  poses.clear(); return out;
}
