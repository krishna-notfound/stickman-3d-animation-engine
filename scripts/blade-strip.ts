/** node scripts/blade-strip.ts out.jpg "a cut > b parry;b thrust > a parry" [from to step] [view] : quick strips of a fight with weapons. FIGHT='{"weapons":["talwar","staff"]}' */
import '../src/engine/fight/all.ts';
import { actor } from '../src/engine/actor.ts';
import { fight } from '../src/engine/fight/script.ts';
import { span, strip, weaponLines } from './strip.ts';

const [file, text, from, to, step, view, gap] = process.argv.slice(2);
const g = Number(gap ?? 2);
const a = actor({ at: [-g / 2, 0], facing: Math.PI / 2, seed: 1 });
const b = actor({ at: [g / 2, 0], facing: -Math.PI / 2, seed: 2 });
const opts = JSON.parse(process.env.FIGHT ?? '{}');
const r = fight(a, b, { from: 0, style: 'sword', ...(text.startsWith('auto') ? {} : { beats: text.split(';') }), ...opts });
if (!process.env.QUIET) for (const x of r.beats) console.log(`${x.frame}-${x.end} hit ${x.hit ?? ''}: ${x.text}`);
for (const h of r.hits) if (!process.env.QUIET) console.log(`  hit ${h.frame} ${h.kind} ${h.by}>${h.on} p${h.power.toFixed(2)}${h.missed ? ' missed' : ''} at ${h.at.map((v) => v.toFixed(2))}`);
strip(file, [a, b], span(Number(from ?? 0), Number(to ?? r.end), Number(step ?? 1)), { view: Number(view ?? 0), marks: r.hits, lines: weaponLines(r.arms), span: Number(process.env.SPAN ?? 3.2), cols: Number(process.env.COLS ?? 8), cell: (process.env.CELL ?? '230,220').split(',').map(Number) as [number, number] });
