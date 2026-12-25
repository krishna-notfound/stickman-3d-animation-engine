/** Looks at shots without drawing: does something answer, does the mark lie on the surface, does the one who is hit react? Advice, not a stop. */
import { dot, len, norm, sub } from '../../math.ts';
import { rightOf, forwardOf } from '../../math.ts';
import type { Shot } from './shot.ts';

/** Metres that a body has moved between two frames, at the shoulders, the head and the hands. */
export function moved(s: Shot): number {
  const k = s.struck;
  if (!k) return Infinity;
  const [a, b] = [k.who.pose(k.frame - 1), k.who.pose(k.frame + 4)];
  return Math.max(...([['torsoTop'], ['hips'], ['headCenter']] as const).map(([p]) => len(sub(a[p], b[p]))), len(sub(a.armL.a, b.armL.a)), len(sub(a.armR.a, b.armR.a)));
}
/** Faults in plain words, each with what to do. An empty list is good. */
export function checkShots(list: Shot | Shot[], o: { /** Last frame of the scene. */ until?: number } = {}): string[] {
  const out: string[] = [];
  for (const s of Array.isArray(list) ? list : [list]) {
    const name = `the ${s.rounds.length ? 'shot' : 'blow'} at frame ${Math.round(s.fire)}`;
    if (!s.landings.length && s.asked.on !== 'nothing') out.push(`${name} hits nothing that answers: say what is there with on: 'metal', 'wood', 'stone', 'sand' ..., or on: 'nothing' when it shall miss.`);
    if (s.landings.length && s.landings.every((l) => l.lost)) out.push(`${name} goes past "${s.landings[0].on?.name}": no mark, no sparks. Move "aim" onto it, or turn the thing toward the gun.`);
    for (const l of s.landings) {
      if (l.lost || l.who || !l.on || !l.on.shaped || l.on.measured) continue;
      const far = l.on.away(l.on.toLocal(l.at, l.frame));
      if (far > 0.02) { out.push(`${name}: the mark is ${Math.round(far * 100)} cm away from the surface of "${l.on.name}" and hangs in the air.`); break; }
    }
    for (const l of s.landings) if (!l.who && dot(norm(l.normal), l.dir) > 0.02) { out.push(`${name}: the surface looks away from the gun, so the mark is on the far side. Set normal: [x, y, z] toward the gun.`); break; }
    if (s.struck && moved(s) < 0.03) out.push(`${name} hits a person who does not react. Leave out answer: 'none', and give no other order to the body between frame ${s.struck.frame} and ${s.struck.frame + 20}.`);
    const g = s.gunner;
    if (g && g.gun.hold !== 'mount') {
      const c = g.actor.bodyAt(s.fire);
      const to = sub(s.landings[0]?.at ?? s.rounds[0].past!, c.torsoTop);
      const f = forwardOf(c.torsoYaw);
      const r = rightOf(c.torsoYaw);
      const [x, z] = [to[0] * r[0] + to[2] * r[2], to[0] * f[0] + to[2] * f[2]];
      if (Math.abs(Math.atan2(x, z)) > 1.75) out.push(`${name}: who shoots has the back to it. Turn them first: turnTo(...) or facing: FACE.right.`);
      const off = len(sub(g.actor.handPoint(s.fire, g.side), g.handAt(g.side, s.fire)));
      if (off > 0.12) out.push(`${name}: the arm is not up on the frame of the shot. Another order holds the hand; end it ${Math.round(12)} frames before.`);
    }
    if (o.until !== undefined && s.last > o.until) out.push(`${name} arrives at frame ${Math.round(s.last)}, after the end of the scene.`);
  }
  return out;
}
