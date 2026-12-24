import { SCENES } from './mounted-scenes.ts';
const s = SCENES[process.argv[2] ?? 'joust'](Number(process.argv[3] ?? 1));
console.log(s.beats.map((b) => `${b.frame}-${b.end} ${b.text}`).join('\n'));
for (const h of s.hits) console.log(h.frame, h.kind, h.power.toFixed(2), h.at.map((v) => v.toFixed(2)).join(','), h.by, h.on, h.missed ? 'missed' : '');
console.log('end', s.end);
import { measureMounted } from '../src/engine/fight/mounted/check.ts';
if (process.argv[4] !== 'no') { const m = measureMounted(s, 0, s.end); for (const [k, v] of Object.entries(m)) console.log(k.padEnd(8), v.worst.toFixed(3), 'frame', v.frame, v.what); }
