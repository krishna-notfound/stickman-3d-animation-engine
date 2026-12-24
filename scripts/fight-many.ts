/** node scripts/fight-many.ts [seeds] : whole fights in all styles, measured. */
import '../src/engine/fight/all.ts';
import { actor } from '../src/engine/actor.ts';
import { measure } from '../src/engine/fight/check.ts';
import { fight } from '../src/engine/fight/script.ts';
import { allMoves, moveOf } from '../src/engine/fight/moves.ts';

const n = Number(process.argv[2] ?? 6);
const cm = (x: number) => (x * 100).toFixed(1).padStart(6);
const styles = (process.argv[3] ?? 'street,boxing,martial,hero,mass').split(',');
for (const style of styles) for (let seed = 1; seed <= n; seed++) {
  if (!allMoves().some((m) => m.styles.includes(style))) continue;
  const a = actor({ at: [-1, 0], facing: Math.PI / 2, seed });
  const b = actor({ at: [1, 0], facing: -Math.PI / 2, seed: seed + 5 });
  const t = performance.now();
  const r = fight(a, b, { style, from: 0, seconds: 10, seed, winner: seed % 2 ? 'a' : 'b', mood: seed % 3 ? 'serious' : 'comic' });
  const made = performance.now() - t;
  const held = r.beats.filter((q) => q.move && (moveOf(q.move).holds || q.answer === 'catch' || q.answer === 'taken down'));
  const c = measure(r.a, r.b, r.hits, 0, r.end + 10, (f) => held.some((q) => f >= q.frame && f <= q.end));
  const at = (f: number) => { const q = [...r.beats].reverse().find((x) => x.frame <= f && x.hit !== undefined) ?? r.beats[0]; const i = r.beats.indexOf(q); return `@${f} ${q.text}${q.hit ? ` ${f - q.hit}` : ''}   (before: ${r.beats[i - 1]?.text} ${f - (r.beats[i - 1]?.hit ?? 0)}, next ${r.beats[i + 1]?.text} ${f - (r.beats[i + 1]?.hit ?? r.beats[i + 1]?.frame ?? 0)})`; };
  console.log(`${style} ${seed}: ${r.beats.length} beats, ${(r.end / 30).toFixed(1)} s, ${made.toFixed(0)} ms | reach${cm(c.reach.worst)} slide${cm(c.slide.worst)} sunk${cm(c.sunk.worst)} miss${cm(c.miss.least)}`);
  if (c.reach.worst > 0.05) console.log(`   reach ${at(c.reach.frame)}`);
  if (c.through.worst > 0.05) console.log(`   through${cm(c.through.worst)} ${c.through.what} ${at(c.through.frame)}`);
  if (c.crowd.worst > 0.03) console.log(`   crowd${cm(c.crowd.worst)} ${at(c.crowd.frame)}`);
  if (c.jump.worst > 0.9) console.log(`   jump${cm(c.jump.worst)} ${c.jump.what} ${at(c.jump.frame)}`);
  if (c.slide.worst > 0.006) console.log(`   slide ${at(c.slide.frame)}`);
}
