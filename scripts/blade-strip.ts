/** node scripts/blade-strip.ts out.jpg "a cut > b parry;b thrust > a parry" [from to step] [view] : quick strips of a fight with weapons. FIGHT='{"weapons":["talwar","staff"]}' */
import '../src/engine/fight/all.ts';
import { actor } from '../src/engine/actor.ts';
import { fight } from '../src/engine/fight/script.ts';
import { add, mul, type Vec3 } from '../src/engine/math.ts';
import { span, strip } from './strip.ts';

const [file, text, from, to, step, view, gap] = process.argv.slice(2);
const g = Number(gap ?? 2);
const a = actor({ at: [-g / 2, 0], facing: Math.PI / 2, seed: 1 });
const b = actor({ at: [g / 2, 0], facing: -Math.PI / 2, seed: 2 });
const opts = JSON.parse(process.env.FIGHT ?? '{}');
const r = fight(a, b, { from: 0, style: 'sword', ...(text.startsWith('auto') ? {} : { beats: text.split(';') }), ...opts });
if (!process.env.QUIET) for (const x of r.beats) console.log(`${x.frame}-${x.end} hit ${x.hit ?? ''}: ${x.text}`);
for (const h of r.hits) if (!process.env.QUIET) console.log(`  hit ${h.frame} ${h.kind} ${h.by}>${h.on} p${h.power.toFixed(2)}${h.missed ? ' missed' : ''} at ${h.at.map((v) => v.toFixed(2))}`);
type Line = { a: Vec3; b: Vec3; color?: [number, number, number]; r?: number };
const lines = (f: number): Line[] => r.arms.flatMap((w): Line[] => {
  const s = w.at(f);
  const out: Line[] = [];
  const at = (y: number, x = 0): Vec3 => add(s.at, add(mul(s.y, y), mul(s.x, x)));
  if (w.weapon.face) { const [x, y] = w.weapon.face; for (const k of [-1, 1]) out.push({ a: at(-y, k * x * 0.7), b: at(y, k * x * 0.7), color: [180, 60, 50] }); out.push({ a: at(0, -x), b: at(0, x), color: [180, 60, 50] }); return out; }
  if (w.whereAt(f).kind === 'gone') return out;
  if (w.weapon.as === 'bow') { const n = -0.11 - 0.44 * w.pull(f); out.push({ a: at(0.55, -0.1), b: at(0, n), color: [120, 120, 120], r: 0.004 }, { a: at(-0.55, -0.1), b: at(0, n), color: [120, 120, 120], r: 0.004 }, { a: at(0.55, -0.1), b: at(0.05), color: [138, 75, 40] }, { a: at(-0.55, -0.1), b: at(-0.05), color: [138, 75, 40] }); return out; }
  if (w.lash) { const l = w.lash(f); for (let i = 1; i < l.length; i++) out.push({ a: l[i - 1], b: l[i], color: [138, 90, 54], r: 0.008 }); }
  out.push({ a: at(-w.weapon.end), b: at(0.05), color: [230, 170, 40], r: 0.018 }, { a: at(0.05), b: at(w.weapon.long), color: w.weapon.blunt ? [150, 95, 50] : [95, 125, 165], r: 0.013 });
  if (w.worn) { const q = w.sheathAt(f); out.push({ a: add(q.at, mul(q.y, 0.06)), b: add(q.at, mul(q.y, w.weapon.long)), color: [110, 45, 40], r: 0.02 }); }
  const t = w.trail(f);
  for (let i = 1; i < t.length; i++) out.push({ a: t[i - 1].tip, b: t[i].tip, color: [150, 200, 240], r: 0.006 });
  return out;
});
strip(file, [a, b], span(Number(from ?? 0), Number(to ?? r.end), Number(step ?? 1)), { view: Number(view ?? 0), marks: r.hits, lines, span: Number(process.env.SPAN ?? 3.2), cols: Number(process.env.COLS ?? 8), cell: (process.env.CELL ?? '230,220').split(',').map(Number) as [number, number] });
