/** A fingerprint of fights that existed before there were arts: every joint of both on every frame. The same numbers mean the same pictures. */
import '../src/engine/fight/all.ts';
import { createHash } from 'node:crypto';
import { actor, FACE } from '../src/engine/actor.ts';
import { fight } from '../src/engine/fight/script.ts';
import { mob } from '../src/engine/fight/mob.ts';

const two = () => [actor({ at: [-1, 0], facing: FACE.right, seed: 1 }), actor({ at: [1, 0], facing: FACE.left, seed: 2 })] as const;
const print = (list: { pose: (f: number) => object }[], end: number) => {
  const h = createHash('sha1');
  for (let f = 0; f <= end + 20; f += 2) for (const a of list) { const p = a.pose(f) as Record<string, unknown>; h.update(JSON.stringify([p.hips, p.torsoTop, p.headCenter, p.armL, p.armR, p.legL, p.legR, p.footL, p.footR, p.headYaw, p.headPitch], (_k, v) => (typeof v === 'number' ? Math.round(v * 1e6) : v))); }
  return h.digest('hex').slice(0, 10);
};
export function oldFights(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const style of ['street', 'boxing', 'martial', 'hero', 'mass', 'sword']) for (const seed of [1, 2]) { const [a, b] = two(); const f = fight(a, b, { style, from: 10, seconds: 9, seed, winner: seed === 1 ? 'a' : 'b', mood: seed === 1 ? 'serious' : 'comic' }); out[`${style} ${seed}`] = print([a, b], f.end); }
  const [a, b] = two(); const f = fight(a, b, { from: 0, beats: ['a taunts', 'a jab > b parry', 'b hook > a duck', 'a tackle > b sidestep', 'b sweep > a trip', 'a springs up', 'a uppercut!! > b fly', 'a cheers'] }); out.beats = print([a, b], f.end);
  const hero = actor({ at: [0, 0], facing: 0.3 }); const foes = [-3, 3, -4].map((x, i) => actor({ at: [x, -0.4 * i], facing: x < 0 ? FACE.right : FACE.left, seed: i + 2 })); const m = mob(hero, foes, { from: 0, seconds: 10, seed: 2 }); out.mob = print([hero, ...foes], m.end);
  return out;
}
if (process.argv[1]?.endsWith('street-print.ts')) console.log(JSON.stringify(oldFights(), null, 1));
