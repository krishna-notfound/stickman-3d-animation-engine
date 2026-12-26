/** node scripts/fight-art.ts "boxing" [level] [file] : checks an art, measures every move of it, and draws them as plain figures, one move a line. */
import { FACE } from '../src/engine/actor.ts';
import { measure } from '../src/engine/fight/check.ts';
import { answerFor } from '../src/engine/fight/script.ts';
import { fight } from '../src/engine/fight/script.ts';
import { artNames, artOf, artProblems, movesOfArt } from '../src/engine/fight/skill/arts.ts';
import { role } from '../src/engine/presets/roles.ts';
import { sheet, type Row } from './fight/sheet.ts';

const [name, level = 'trained', file = `out/fight/art-${(name ?? '').replace(/\W+/g, '-')}.jpg`] = process.argv.slice(2);
if (!name) { console.log(`Arts: ${artNames().join(', ')}`); process.exit(0); }
const art = artOf(name);
const bad = artProblems(art);
const cm = (x: number) => (x * 100).toFixed(1).padStart(6);
console.log(`${art.name} at level ${level}: ${art.about}`);
console.log('move                 weight  reach through  slide   jump   sunk   (centimetres; reach under 3, through under 4, slide under 0.5)');
const rows: Row[] = [];
for (const { move, weight } of movesOfArt(art)) {
  const pair = () => [role('athlete', { at: [-0.9, 0], facing: FACE.right, seed: 1 }), role('thief', { at: [0.9, 0], facing: FACE.left, seed: 2 })];
  const [a, b] = pair();
  const f = fight(a, b, { from: 0, ...(move.with ? { weapons: move.with[0] } : {}), fighters: [{ arts: [art.name], level }, { level: 'trained' }], beats: [`a ${move.name} > b ${answerFor(move, move.power)}`, 'a waits'] });
  const beat = f.beats[0]; const hit = beat.hit!;
  const m = measure(f.a, f.b, f.hits, 8, f.end, move.holds ? (t) => t >= hit - 14 && t < hit + 70 : undefined);
  console.log(`${move.name.padEnd(20)} ${weight.toFixed(1).padStart(6)} ${cm(m.reach.worst)} ${cm(m.through.worst)} ${cm(m.slide.worst)} ${cm(m.jump.worst)} ${cm(m.sunk.worst)}`);
  for (const [w, v, most] of [['reach', m.reach.worst, 0.05], ['slide', m.slide.worst, 0.012]] as const) if (v > most) bad.push(`${art.name}, ${move.name}: ${w} ${(v * 100).toFixed(1)} cm`);
  rows.push({ actors: [a, b], frames: [beat.frame, Math.round((beat.frame + hit) / 2), hit - 2, hit, hit + 3, hit + 9, hit + 20] });
}
sheet(file, rows, { cell: [220, 190] });
console.log(bad.length ? bad.map((b) => `FAULT ${b}`).join('\n') : 'no faults', `\n${file}`);
process.exit(bad.length ? 1 : 0);
