/** node scripts/fight/asia-odds.ts : who wins, in numbers only: every Asian art against every art at the same level, and one step better. Limits as in test-fight-levels: 28 to 72 %, 60 to 97 %. */
import '../../src/engine/fight/all.ts';
import { actor } from '../../src/engine/actor.ts';
import { ableOf } from '../../src/engine/fight/skill/able.ts';
import { artNames } from '../../src/engine/fight/skill/arts.ts';
import { spar } from '../../src/engine/fight/skill/mind.ts';
const p = actor({ at: [0, 0] }); const mine = ['karate', 'taekwondo', 'tiger', 'crane', 'monkey', 'drunken', 'wing chun', 'judo'];
const win = (x: string, y: string, n = 200) => { const [a, b] = [ableOf(p, x), ableOf(p, y)]; let k = 0; for (let s = 1; s <= n; s++) if (spar(a, b, s).winner === 0) k++; return Math.round((100 * k) / n); };
const arts = artNames().filter((a) => a !== 'sword' && a !== 'test art'); let bad = 0;
console.log(`${''.padEnd(10)}${arts.map((a) => a.slice(0, 7).padStart(8)).join('')}   mean`);
for (const a of mine) { const l = arts.map((b) => win(`trained ${a}`, `trained ${b}`)); const u = arts.map((b) => win(`expert ${a}`, `trained ${b}`)); const v = arts.map((b) => win(`expert ${b}`, `trained ${a}`)); const mark = (w: number, lo: number, hi: number) => { const o = w < lo || w > hi; if (o) bad++; return `${w}${o ? '!' : ' '}`.padStart(8); };
  console.log(`${a.padEnd(10)}${l.map((w) => mark(w, 28, 72)).join('')}   ${Math.round(l.reduce((s, x) => s + x, 0) / l.length)}`); console.log(`${'  better'.padEnd(10)}${u.map((w) => mark(w, 60, 97)).join('')}`); console.log(`${'  worse'.padEnd(10)}${v.map((w) => mark(w, 60, 97)).join('')}`); }
console.log(bad ? `${bad} outside the limits` : 'all inside the limits');
