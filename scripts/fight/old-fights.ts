/** A battery of fights as they were written before levels existed, and the sum of every pose in them. `test-fight-levels` compares it with the numbers kept in `old-fights.json`. */
import { createHash } from 'node:crypto';
type Any = any;
/** `E` are the parts of the engine: `{ role, FACE, fight, mob }`. */
export function oldFights(E: { role: Any; FACE: Any; fight: Any; mob: Any }): Record<string, string> {
  const { role, FACE, fight, mob } = E;
  const out: Record<string, string> = {};
  const print = (name: string, actors: Any[], f: Any) => {
    const h = createHash('sha1');
    const put = (v: Any): void => { if (typeof v === 'number') h.update(`${Math.round(v * 1000) + 0},`); else if (typeof v === 'string' || typeof v === 'boolean') h.update(`${v};`); else if (Array.isArray(v)) v.forEach(put); else if (v && typeof v === 'object') for (const k of Object.keys(v).sort()) if (typeof v[k] !== 'function') { h.update(k); put(v[k]); } };
    put(f.script); put(f.hits.map((x: Any) => [x.frame, x.at, x.dir, x.power, x.kind, x.by, x.on, !!x.missed])); put(f.end);
    for (let t = 0; t <= f.end + 20; t += 3) for (const a of actors) { const p = a.pose(t); for (const k of ['root', 'yaw', 'hips', 'torsoTop', 'torsoYaw', 'headCenter', 'headYaw', 'headPitch', 'headRoll', 'armL', 'armR', 'legL', 'legR', 'footL', 'footR', 'face']) put(p[k]); }
    for (const w of f.arms ?? []) for (let t = 0; t <= f.end; t += 7) { const s = w.at(t); put([s.at, s.y, s.x]); }
    out[name] = h.digest('hex').slice(0, 16);
  };
  const two = (x: string, y: string, gap = 1.1): Any[] => [role(x, { at: [-gap, 0], facing: FACE.right, seed: 1 }), role(y, { at: [gap, 0], facing: FACE.left, seed: 2 })];
  const jobs: [string, () => void][] = [
    ...['street', 'boxing', 'martial', 'hero', 'mass'].flatMap((style, i) => [1, 2].map((seed): [string, () => void] => [`${style} ${seed}`, () => { const p = two(['athlete', 'ninja', 'thief', 'hero', 'viking'][i], ['thief', 'warrior', 'child', 'king', 'farmer'][i]); print(`${style} ${seed}`, p, fight(p[0], p[1], { style, from: 20, seconds: 8 + seed * 3, winner: seed % 2 ? 'a' : 'b', seed: seed * 7 + i })); }])),
    ['sword', () => { const p = two('warrior', 'viking', 1.4); print('sword', p, fight(p[0], p[1], { style: 'sword', from: 4, seconds: 18, winner: 'a', seed: 3 })); }],
    ['worn', () => { const p = two('ninja', 'ninja leader', 1.4); print('worn', p, fight(p[0], p[1], { style: 'sword', weapons: ['ninja sword', 'ninja sword'], from: 4, seconds: 12, winner: 'none', seed: 5 })); }],
    ['staff', () => { const p = two('monk', 'pirate', 1.4); print('staff', p, fight(p[0], p[1], { style: 'sword', weapons: ['staff', 'sword and shield'], from: 4, seconds: 14, winner: 'b', seed: 9 })); }],
    ['beats', () => { const p = two('athlete', 'thief'); print('beats', p, fight(p[0], p[1], { from: 20, rise: true, beats: ['a taunts', 'a jab > b blocks', 'b hook > a ducks', 'a body blow > b fold', 'b swing > a catches', 'b shoulder throw', 'a springs up', 'b round kick? > a leans back', 'a uppercut!! > b flies', 'a dusts hands'] })); }],
    ['comic', () => { const p = two('clown', 'tycoon'); print('comic', p, fight(p[0], p[1], { from: 10, mood: 'comic', seconds: 9, seed: 4 })); }],
    ['mob', () => { const H = role('hero', { at: [0, 0], facing: 0.3 }); const F = [-4, 4, -5, 5].map((x, i) => role('thief', { at: [x, -0.4 * i], facing: x < 0 ? FACE.right : FACE.left, seed: i + 2 })); print('mob', [H, ...F], mob(H, F, { from: 0, seconds: 14, seed: 2, finish: 'ground punch' })); }],
    ['mob staff', () => { const H = role('monk', { at: [0, 0], facing: 0.3 }); const F = [-4, 4, -5].map((x, i) => role('pirate', { at: [x, -0.4 * i], facing: x < 0 ? FACE.right : FACE.left, seed: i + 2 })); print('mob staff', [H, ...F], mob(H, F, { from: 0, seconds: 13, seed: 2, weapons: { hero: 'staff', foes: ['talwar', 'stick', 'axe'] } })); }],
  ];
  for (const [, go] of jobs) go();
  return out;
}
