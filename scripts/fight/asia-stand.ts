/** node scripts/fight/asia-stand.ts [file] : how each art stands and waits, as plain figures. */
import { FACE, actor } from '../../src/engine/actor.ts';
import { fight } from '../../src/engine/fight/script.ts';
import { sheet, type Row } from './sheet.ts';
const arts = (process.argv[3] ?? 'karate,taekwondo,tiger,crane,monkey,drunken,wing chun,judo,martial').split(',');
const rows: Row[] = arts.map((s, i) => {
  const a = actor({ at: [process.argv[4] ? -1.3 : -0.8, 0], facing: FACE.right, seed: 1 + i });
  const b = actor({ at: [process.argv[4] ? 1.3 : 0.8, 0], facing: FACE.left, seed: 9 });
  fight(a, b, { from: 0, stances: [s, s], beats: process.argv[4] ? ['a closes in 0.9', 'a waits'] : ['a waits', 'a waits', 'a waits', 'a waits', 'a waits'] });
  return { actors: [a, b], at: 0, frames: process.argv[4] ? [20, 23, 26, 29, 32, 35, 38, 42] : [22, 30, 38, 46, 54, 62, 70, 78] };
});
sheet(process.argv[2] ?? 'out/asia/stand.jpg', rows, { cell: [240, 170], wide: 2.6 });
