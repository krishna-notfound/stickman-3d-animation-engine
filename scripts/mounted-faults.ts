// node scripts/mounted-faults.ts troop 1 6 [step] : what is wrong, seed by seed.
import { SCENES } from './mounted-scenes.ts';
import { measureMounted } from '../src/engine/fight/mounted/check.ts';
const [name, a = '1', b = a] = process.argv.slice(2);
for (const n of name.split(',')) for (let k = +a; k <= +b; k++) {
  try {
    const s = SCENES[n](k); const m = measureMounted(s, 0, s.end);
    console.log(n, k, `${s.riders.length}/${s.foes.length}`, 'end', s.end, Object.entries(m).filter(([, v]) => v.worst > 0.0125).map(([q, v]) => `${q} ${v.worst.toFixed(3)}@${v.frame} ${v.what}`).join(' | ') || 'clean', '|', s.actors.flatMap((x) => x.problems).slice(0, 2).join(';'), s.horses.flatMap((x) => x.problems).slice(0, 2).join(';'));
  } catch (e) { console.log(n, k, 'ERROR', (e as Error).stack!.split('\n').slice(0, 4).join(' ')); }
}
