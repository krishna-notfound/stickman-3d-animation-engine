/** node scripts/fight-ladder.ts [move] [answer, - for the one that fits] [file] : the same blow at every level, one below the other, as plain figures. */
import { FACE } from '../src/engine/actor.ts';
import { fight } from '../src/engine/fight/script.ts';
import { LADDER } from '../src/engine/fight/skill/levels.ts';
import { role } from '../src/engine/presets/roles.ts';
import { sheet } from './fight/sheet.ts';

const [move = 'cross', answer = 'flinch', file = 'out/fight/ladder.jpg'] = process.argv.slice(2);
const rows = [...LADDER, 'godlike power'].map((level) => {
  const a = role('athlete', { at: [-0.85, 0], facing: FACE.right, seed: 1 }); const b = role('thief', { at: [0.85, 0], facing: FACE.left, seed: 2 });
  const attack = process.argv[5] !== 'defend';
  const p = level === 'godlike power' ? { level: 'godlike', godlike: 'power' as const } : { level };
  const f = fight(a, b, { from: 0, fighters: attack ? [p, 'trained'] : ['trained', p], beats: ['a waits', answer === '-' ? `a ${move}` : `a ${move} > b ${answer}`, 'a waits'] });
  const hit = f.beats[1].hit!;
  return { actors: [a, b], frames: [f.beats[1].frame - 2, hit - 5, hit - 3, hit - 1, hit, hit + 2, hit + 5, hit + 10, hit + 18] };
});
sheet(file, rows); console.log(file);
