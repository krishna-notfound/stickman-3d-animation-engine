// One scene with one seed, every second frame: under a second of work. node scripts/mounted-quick.ts charge 2
import { SCENES } from './mounted-scenes.ts';
import { measureMounted } from '../src/engine/fight/mounted/check.ts';
const [n, k = '1'] = process.argv.slice(2);
const s = SCENES[n](+k);
const m = measureMounted(s, 0, s.end, 2);
console.log(n, k, Object.entries(m).filter(([, v]) => v.worst > 0.0125).map(([q, v]) => `${q} ${v.worst.toFixed(3)}@${v.frame} ${v.what}`).join(' | ') || 'clean', s.actors.flatMap((a) => a.problems).join(';'));
