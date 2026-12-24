/** node scripts/blade-table.ts [seeds] [weapons as JSON] : whole fights with weapons, measured. Or one list of beats: BEATS="a cut > b parry;..." */
import '../src/engine/fight/all.ts';
import { actor } from '../src/engine/actor.ts';
import { measureBlades } from '../src/engine/fight/blades/check.ts';
import { measure } from '../src/engine/fight/check.ts';
import { fight } from '../src/engine/fight/script.ts';
const seeds = Number(process.argv[2] ?? 6);
const weapons = JSON.parse(process.argv[3] ?? '["sword","talwar"]');
const cm = (v: number) => (v * 100).toFixed(1).padStart(6);
console.log('seed   len   meet     cut      blunt    self     second   wrist     turn      through  ground  feet  joint');
for (let seed = 1; seed <= seeds; seed++) {
  const a = actor({ at: [-1, 0], facing: Math.PI / 2, seed });
  const b = actor({ at: [1, 0], facing: -Math.PI / 2, seed: seed + 5 });
  const r = fight(a, b, { from: 0, style: 'sword', weapons, seed, seconds: Number(process.env.SECONDS ?? 20), winner: seed % 2 ? 'a' : 'b', ...(process.env.BEATS ? { beats: process.env.BEATS.split(';') } : {}) });
  const m = measureBlades([r.a, r.b], r.arms, r.hits, 0, r.end + 20);
  const c = measure(r.a, r.b, [], 0, r.end + 20);
  const p = (x: { worst: number; frame: number }, k = cm) => `${k(x.worst)}@${String(x.frame).padEnd(4)}`;
  const deg = (v: number) => v.toFixed(0).padStart(4);
  console.log(`${String(seed).padEnd(4)} ${(r.end / 30).toFixed(1).padStart(5)} ${p(m.meet)}${p(m.cut)}${p(m.blunt)}${p(m.self)}${p(m.second)}${p(m.wrist, deg)}${p(m.turn, deg)} ${m.through.count} [${m.through.frames.slice(0, 6)}] ${cm(m.ground.worst)}${cm(c.slide.worst)} ${cm(c.jump.worst)}@${c.jump.frame} ${c.jump.what}`);
}
