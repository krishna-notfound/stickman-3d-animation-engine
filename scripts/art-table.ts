/** node scripts/art-table.ts "leaping strike,boar charge" [--all] : measures moves with every answer that suits them, with six bodies and both leads when --all. Prints only what is worse than the limits. */
import '../src/engine/fight/all.ts';
import { actor } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import { measure } from '../src/engine/fight/check.ts';
import { moveOf } from '../src/engine/fight/moves.ts';
import { fight } from '../src/engine/fight/script.ts';

const [names, ...rest] = process.argv.slice(2);
const all = rest.includes('--all');
const opt = (k: string) => { const i = rest.indexOf(`--${k}`); return i < 0 ? undefined : rest[i + 1]; };
const B = opt('build')?.split(',') ?? (all ? ['normal', 'tall', 'short', 'round', 'kid', 'boss'] : ['normal']);
const w = opt('weapons')?.split('/');
const gaps = (opt('gap') ?? '1.6').split(',').map(Number);
let n = 0; let bad = 0;
const cm = (x: number) => (x * 100).toFixed(1);
for (const name of names.split(',')) {
  const m = moveOf(name);
  const worst = { reach: 0, through: 0, slide: 0, jump: 0, sunk: -9 };
  for (const gap of gaps) for (const x of B) for (const y of B) for (const flip of all ? [false, true] : [false]) for (const ans of opt('answer')?.split(',') ?? [...new Set([...m.answers.hit, ...m.answers.avoid])]) {
    const s = flip ? -1 : 1;
    const a = actor({ at: [-0.5 * gap * s, 0], facing: (Math.PI / 2) * s, look: character({ build: x } as never) });
    const b = actor({ at: [0.5 * gap * s, 0], facing: (-Math.PI / 2) * s, look: character({ build: y } as never) });
    const f = fight(a, b, { from: 0, beats: [`a ${m.name} > b ${ans}`], ...(opt('stance') ? { stances: [opt('stance'), 'street'] as never } : {}), ...(w ? { weapons: [w[0] === '-' ? null : w[0], (w[1] ?? w[0]) === '-' ? null : w[1] ?? w[0]] as never } : {}) });
    const hit = f.beats[0].hit!;
    const c = measure(f.a, f.b, f.hits.filter((h) => h.frame === hit || h.kind !== 'block'), 8, f.end + 8, m.holds || ans === 'catch' ? (q) => q >= hit - 14 && q < hit + 90 : undefined);
    n++;
    worst.reach = Math.max(worst.reach, c.reach.worst); worst.through = Math.max(worst.through, c.through.worst); worst.slide = Math.max(worst.slide, c.slide.worst); worst.jump = Math.max(worst.jump, c.jump.worst); worst.sunk = Math.max(worst.sunk, c.sunk.worst);
    if (c.reach.worst > 0.03 || c.through.worst > 0.05 || c.slide.worst > 0.006 || c.jump.worst > 0.62 || c.sunk.worst > 0.02) { bad++; if (!rest.includes('--short')) console.log(`${m.name} > ${ans} ${x}/${y}${flip ? ' R' : ''} ${gap}: reach ${cm(c.reach.worst)}@${c.reach.frame - hit} through ${cm(c.through.worst)}@${c.through.frame - hit} ${c.through.what} slide ${cm(c.slide.worst)}@${c.slide.frame - hit} jump ${cm(c.jump.worst)}@${c.jump.frame - hit} ${c.jump.what} sunk ${cm(c.sunk.worst)}@${c.sunk.frame - hit}`); }
  }
  console.log(`${m.name}: reach ${cm(worst.reach)} through ${cm(worst.through)} slide ${cm(worst.slide)} jump ${cm(worst.jump)} sunk ${cm(worst.sunk)}`);
}
console.log(`${n} fights, ${bad} with something to look at`);
