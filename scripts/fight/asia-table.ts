/** node scripts/fight/asia-table.ts [art] : every move of the Asian arts with every answer named for it, measured; only what is over a limit is printed, and a sum. `--all` prints everything. `--bodies` takes six bodies. */
import '../../src/engine/fight/all.ts';
import { actor, FACE } from '../../src/engine/actor.ts';
import { character } from '../../src/engine/design.ts';
import { measure } from '../../src/engine/fight/check.ts';
import { allMoves } from '../../src/engine/fight/moves.ts';
import { fight } from '../../src/engine/fight/script.ts';
const ARTS = ['karate', 'taekwondo', 'tiger', 'crane', 'monkey', 'drunken', 'wing chun', 'judo'];
const args = process.argv.slice(2);
const flag = (n: string) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const [all, bodies] = [flag('--all'), flag('--bodies')];
const only = args.length ? args : ARTS;
const cm = (x: number) => (x * 100).toFixed(1).padStart(6);
const B = bodies ? ['normal', 'kid', 'tall', 'round', 'thin', 'boss'] : ['normal'];
let [n, bad] = [0, 0];
const worst: Record<string, [number, string]> = {};
for (const m of allMoves()) {
  if (!m.styles.some((s) => only.includes(s) || only.includes(m.name))) continue;
  for (const ans of bodies ? [m.answers.hit[m.answers.hit.length - 1], m.answers.avoid[0]].filter(Boolean) : [...new Set([...m.answers.hit, ...m.answers.avoid])]) for (const x of B) for (const y of B) {
    const make = (i: 0 | 1, k: string) => actor({ at: [i ? 0.85 : -0.85, 0], facing: i ? FACE.left : FACE.right, seed: 1 + i, look: character({ build: k as 'kid', outfit: { style: 'plain', color: '#7f9bc4' } }) });
    const [a, b] = [make(0, x), make(1, y)];
    const name = `${m.name} > ${ans}${bodies ? ` (${x}, ${y})` : ''}`;
    n++;
    try {
      const r = fight(a, b, { from: 0, stances: [m.styles[0], 'street'], beats: [`a ${m.name} > b ${ans}`, 'a waits'] });
      const h = r.beats[0].hit!;
      const c = measure(r.a, r.b, r.hits, 8, r.end);
      const over: string[] = [];
      const lim = (k: string, v: number, max: number, at: number) => { if (!worst[k] || v > worst[k][0]) worst[k] = [v, name]; if (v > max) over.push(`${k}${cm(v)}@${at - h}`); };
      const tight = m.holds;
      lim('reach', c.reach.worst, 0.02, c.reach.frame); lim('through', c.through.worst, tight ? 0.2 : 0.06, c.through.frame); lim('crowd', c.crowd.worst, tight ? 0.18 : 0.05, c.crowd.frame); lim('slide', c.slide.worst, 0.005, c.slide.frame); lim('jump', c.jump.worst, 0.8, c.jump.frame); lim('sunk', c.sunk.worst, 0.01, c.sunk.frame);
      if (c.miss.least < 9) lim('miss', -c.miss.least, -0.01, c.miss.frame);
      if (over.length) bad++;
      if (over.length || all) console.log(name.padEnd(bodies ? 52 : 36), over.join('  '));
    } catch (e) { bad++; console.log(name, 'STOPPED', String((e as Error).message).slice(0, 120)); }
  }
}
console.log(`${n} pairs, ${bad} over a limit. Worst: ${Object.entries(worst).map(([k, v]) => `${k}${cm(v[0])} (${v[1]})`).join('; ')}`);
