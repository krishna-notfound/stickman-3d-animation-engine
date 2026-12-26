/**
 * node scripts/fight-beats.ts "monk" "viking" '{"seconds":14,"seed":3,"fighters":["master","basic"]}' file.jpg
 * Writes a fight of two ready roles and draws every beat as plain figures: the wind-up and the contact beside each other. Prints the reasons.
 */
import { FACE } from '../src/engine/actor.ts';
import { fight, type FightOptions } from '../src/engine/fight/script.ts';
import { role, type RoleName } from '../src/engine/presets/roles.ts';
import { sheet } from './fight/sheet.ts';

const [x = 'monk', y = 'viking', json = '{}', file = 'out/fight/beats.jpg'] = process.argv.slice(2);
const o = JSON.parse(json) as Partial<FightOptions>;
const a = role(x as RoleName, { at: [-1.1, 0], facing: FACE.right, seed: 1 }); const b = role(y as RoleName, { at: [1.1, 0], facing: FACE.left, seed: 2 });
const f = fight(a, b, { from: 8, seconds: 14, stakes: 'serious', ...o });
for (const q of f.beats) { console.log(String(q.frame).padStart(4), q.text); for (const w of f.why) if (w.frame >= q.frame && w.frame < (f.beats[f.beats.indexOf(q) + 1]?.frame ?? 1e9)) console.log('       ', `${w.by} [${w.rule}] ${w.text}`); }
console.log(`${(f.end / 30).toFixed(1)} s, winner ${f.winner}${f.gone ? ', the other one does not get up' : ''}`);
const frames = f.beats.flatMap((q) => (q.hit ? [Math.round(Math.max(q.frame, q.hit - 4)), q.hit, q.hit + 8] : [Math.round((q.frame + q.end) / 2)])); frames.push(f.end - 4);
const N = 9; const rows = Array.from({ length: Math.ceil(frames.length / N) }, (_, i) => ({ actors: [a, b], frames: frames.slice(i * N, i * N + N) }));
sheet(file, rows, { cell: [220, 180], wide: 3.6 }); console.log(file);
