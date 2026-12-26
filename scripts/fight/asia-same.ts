/** node scripts/fight/asia-same.ts <other repo> : are the old fights here still the same as over there, pose for pose? */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { oldFights } from './old-fights.ts';
const of = async (root: string) => { const at = (p: string) => import(pathToFileURL(path.join(root, 'src/engine', p)).href); const [r, a, s, m] = await Promise.all([at('presets/roles.ts'), at('actor.ts'), at('fight/script.ts'), at('fight/mob.ts')]); return oldFights({ role: r.role, FACE: a.FACE, fight: s.fight, mob: m.mob }); };
const [x, y] = [await of(process.cwd()), await of(process.argv[2])];
const bad = Object.keys(x).filter((k) => x[k] !== y[k]);
console.log(bad.length ? `CHANGED: ${bad.join(', ')}` : `${Object.keys(x).length} old fights are the same`);
process.exit(bad.length ? 1 : 0);
