/** node scripts/fight-table.ts [move] : every move with every answer that suits it, measured. */
import '../src/engine/fight/strikes.ts';
import '../src/engine/fight/answers.ts';
import '../src/engine/fight/acts.ts';
import '../src/engine/fight/leaps.ts';
import '../src/engine/fight/throws.ts';
import { actor } from '../src/engine/actor.ts';
import { measure } from '../src/engine/fight/check.ts';
import { allMoves } from '../src/engine/fight/moves.ts';
import { fight } from '../src/engine/fight/script.ts';

const only = process.argv[2];
const cm = (x: number) => (x * 100).toFixed(1).padStart(6);
console.log('move > answer                 reach  through            crowd        slide  jump               sunk  miss');
for (const m of allMoves()) {
  if (only && m.name !== only) continue;
  for (const ans of [...new Set([...m.answers.hit, ...m.answers.avoid])]) {
    const a = actor({ at: [-0.7, 0], facing: Math.PI / 2 });
    const b = actor({ at: [0.7, 0], facing: -Math.PI / 2 });
    const r = fight(a, b, { from: 0, beats: [`a ${m.name} > b ${ans}`] });
    const hold = r.beats[0];
    const c = measure(r.a, r.b, r.hits, 10, r.end + 10, m.holds || ans === 'catch' ? (f) => f >= hold.hit! - 14 && f < hold.hit! + 60 : undefined);
    console.log(`${`${m.name} > ${ans}`.padEnd(28)}${cm(c.reach.worst)} ${cm(c.through.worst)}@${String(c.through.frame - hold.hit!).padEnd(4)}${c.through.what.padEnd(7)}${cm(c.crowd.worst)}@${String(c.crowd.frame - hold.hit!).padEnd(4)}${cm(c.slide.worst)}${cm(c.jump.worst)}@${String(c.jump.frame - hold.hit!).padEnd(4)}${c.jump.what.padEnd(8)}${cm(c.sunk.worst)}${c.miss.least < 9 ? cm(c.miss.least) : ''}`);
  }
}
