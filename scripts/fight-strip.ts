/** node scripts/fight-strip.ts out.jpg "a jab > b block;a cross" [from to step] [view] : a quick strip of beats. */
import '../src/engine/fight/strikes.ts';
import '../src/engine/fight/answers.ts';
import '../src/engine/fight/acts.ts';
import '../src/engine/fight/leaps.ts';
import '../src/engine/fight/throws.ts';
import { actor } from '../src/engine/actor.ts';
import { fight } from '../src/engine/fight/script.ts';
import { span, strip } from './strip.ts';

const [file, text, from, to, step, view, gap, style] = process.argv.slice(2);
const g = Number(gap ?? 1.3);
const a = actor({ at: [-g / 2, 0], facing: Math.PI / 2, seed: 1 });
const b = actor({ at: [g / 2, 0], facing: -Math.PI / 2, seed: 2 });
const opts = JSON.parse(process.env.FIGHT ?? '{}');
const r = fight(a, b, { from: 0, style, ...(text.startsWith('auto') ? {} : { beats: text.split(';') }), ...opts });
for (const x of r.beats) console.log(`${x.frame}-${x.end} hit ${x.hit ?? ''}: ${x.text}`);
for (const h of r.hits) console.log(`  hit ${h.frame} ${h.kind} ${h.by}>${h.on} p${h.power.toFixed(2)}${h.missed ? ' missed' : ''} at ${h.at.map((v) => v.toFixed(2))}`);
strip(file, [a, b], span(Number(from ?? 0), Number(to ?? r.end), Number(step ?? 1)), { view: Number(view ?? 0), marks: r.hits, span: Number(process.env.SPAN ?? 2.9), cols: Number(process.env.COLS ?? 8), cell: (process.env.CELL ?? '220,200').split(',').map(Number) as [number, number] });
