/** node scripts/fight/asia-levels.ts [file] : how each Asian art stands and waits at every level, from beginner to godlike. */
import { actor, FACE } from '../../src/engine/actor.ts';
import { fight } from '../../src/engine/fight/script.ts';
import { sheet, type Row } from './sheet.ts';
const LEVELS = ['beginner', 'basic', 'trained', 'expert', 'master', 'legend', 'godlike'];
const arts = (process.argv[3] ?? 'karate,taekwondo,tiger,crane,monkey,drunken,wing chun,judo').split(',');
const files: Row[] = [];
for (const art of arts) {
  const cast = LEVELS.map((level, i) => { const a = actor({ at: [i * 1.35, 0], facing: FACE.right, seed: 1 }); const b = actor({ at: [i * 1.35 + 1.6, 0], facing: FACE.left, seed: 9 }); fight(a, b, { from: 0, fighters: [`${art} ${level}`, 'boxing trained'], beats: ['a waits', 'a waits', 'a waits', 'a waits', 'a waits', 'a waits'], stances: undefined } as never); return a; });
  files.push({ actors: cast, frames: [42, 60], at: undefined });
}
sheet(process.argv[2] ?? 'out/asia/levels.jpg', files, { cell: [1000, 190], wide: 9.8 });
