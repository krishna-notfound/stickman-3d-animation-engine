/** node scripts/mob-strip.ts out.jpg '{"seconds":14,"seed":1}' [foes] [from to step] [view] */
import '../src/engine/fight/all.ts';
import { actor } from '../src/engine/actor.ts';
import { measure } from '../src/engine/fight/check.ts';
import { measureBlades } from '../src/engine/fight/blades/check.ts';
import { moveOf } from '../src/engine/fight/moves.ts';
import { mob } from '../src/engine/fight/mob.ts';
import { span, strip, weaponLines } from './strip.ts';
const [file, opts, n, from, to, step, view] = process.argv.slice(2);
const count = Number(n ?? 4);
const hero = actor({ at: [0, 0], facing: 0.3, seed: Number(process.env.HERO ?? 1) });
const foes = Array.from({ length: count }, (_, i) => actor({ at: [(i % 2 ? -1 : 1) * (4 + i * 0.6), -0.6 * (i % 3) + 0.2], facing: i % 2 ? Math.PI / 2 : -Math.PI / 2, seed: i + 2 }));
const r = mob(hero, foes, { from: 0, ...JSON.parse(opts ?? '{}') });
for (const b of r.beats) console.log(`${b.frame.toFixed(0)}-${b.end.toFixed(0)} hit ${b.hit ?? ''}: ${b.text}`);
console.log('end', r.end, (r.end / 30).toFixed(1), 's');
let worst = { through: 0, crowd: -9, slide: 0, jump: 0 } as Record<string, number>;
const where: Record<string, string> = {};
const held = r.beats.filter((q) => q.move && (moveOf(q.move).holds || q.answer === 'catch' || q.text.includes('each other')));
const skip = (f: number) => held.some((q) => f >= q.frame && f <= q.end);
r.foes.forEach((f) => { const c = measure(r.hero, f, r.hits.filter((h) => (h.by === r.hero.name && h.on === f.name) || (h.by === f.name && h.on === r.hero.name)), 0, r.end, skip); for (const k of ['through', 'crowd', 'slide', 'jump', 'reach'] as const) if (c[k].worst > (worst[k] ?? 0)) { worst[k] = c[k].worst; where[k] = `${f.name} @${c[k].frame} ${[...r.beats].reverse().find((b) => b.frame <= c[k].frame)?.text}`; } });
r.foes.forEach((f, i) => r.foes.slice(i + 1).forEach((g) => { const c = measure(f, g, [], 0, r.end, skip); if (c.crowd.worst > (worst.foes ?? -9)) { worst.foes = c.crowd.worst; where.foes = `${f.name} ${g.name} @${c.crowd.frame}`; } }));
console.log(Object.entries(worst).map(([k, v]) => `${k} ${(v * 100).toFixed(1)} ${where[k] ?? ''}`).join(' | '));
if (r.arms.length) { const b = measureBlades([r.hero, ...r.foes], r.arms, r.hits, 0, r.end + 10); console.log(['meet', 'cut', 'blunt', 'self', 'second', 'ground'].map((k) => { const v = b[k as 'meet']; return `${k} ${(v.worst * 100).toFixed(1)}@${v.frame} ${v.what}`; }).join(' | '), 'through', b.through.count, b.through.frames.slice(0, 8)); }
if (file !== '-') strip(file, [hero, ...foes], span(Number(from ?? 0), Number(to ?? r.end), Number(step ?? 6)), { view: Number(view ?? 0), marks: r.hits, lines: weaponLines(r.arms), span: 7, cell: [340, 190], cols: 5, center: [0, 0], up: 1.4 });
