/**
 * Rows of plain pictures of single beats, drawn in Node in a second: `node scripts/street-strip.ts out.jpg "a jab > b slip@-8,-4,-1,0,2,5,9,14"`.
 * One argument is one row: beats, then the frames round the contact of the last blow. `look:tall/kid`, `style:boxing`, `lead:R`, `gap:1.2` before the beats change the row.
 */
import '../src/engine/fight/all.ts';
import { actor, FACE } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import type { Vec3 } from '../src/engine/math.ts';
import { ROLES } from '../src/engine/presets/roles.ts';
import { fight } from '../src/engine/fight/script.ts';
import { filmStrip } from './fight/film-strip.ts';

const [file, ...rows] = process.argv.slice(2);
const X = 40;
const plays = rows.map((row, i) => {
  const [text, at] = row.split('@');
  const opts = Object.fromEntries([...text.matchAll(/(\w+):([^\s,;>]+)\s*/g)].map((m) => [m[1], m[2]]));
  const beats = text.replace(/(\w+):([^\s,;>]+)\s*/g, '').split('|').map((s) => s.trim()).filter(Boolean);
  const [p, q] = (opts.look ?? 'normal/normal').split('/');
  const look = (n: string) => (n === 'normal' ? {} : { look: (ROLES as Record<string, unknown>)[n] as never ?? character({ build: n as never }) });
  const a = actor({ at: [i * X - 0.8, 0], facing: FACE.right, ...look(p), seed: 1 }); const b = actor({ at: [i * X + 0.8, 0], facing: FACE.left, ...look(q), seed: 2 });
  const stances = opts.stance ? (opts.stance.replace(/_/g, ' ').split('/') as [string, string]) : undefined;
  const f = fight(a, b, { from: 0, style: (opts.style ?? 'street').replace(/_/g, ' '), stances: stances && [stances[0], stances[1] ?? stances[0]], beats, view: opts.lead === 'R' ? [0, 0, -1] : undefined });
  const hit = [...f.beats].reverse().find((x) => x.hit !== undefined)?.hit ?? f.beats[f.beats.length - 1].frame;
  const frames = (at ?? '-10,-6,-3,-1,0,2,5,9,14,20').split(',').map((s) => hit + Number(s));
  console.log(`${i}: hit ${hit}, end ${f.end}, ${f.script.join(' | ')}`);
  return { a, b, f, hit, frames, side: opts.lead === 'R' ? -1 : 1, top: Boolean(opts.top), zoom: Number(opts.zoom ?? 1) };
});
const cols = Math.max(...plays.map((p) => p.frames.length));
const films = plays.flatMap((p, i) => Array.from({ length: cols }, (_, k) => i * 1000 + Math.max(0, p.frames[k] ?? p.frames[p.frames.length - 1])));
filmStrip(file, plays.flatMap((p) => [p.a, p.b]), (film) => {
  const p = plays[Math.floor(film / 1000)]; const f = film % 1000;
  const [u, v] = [p.a.rootAt(f), p.b.rootAt(f)];
  const c: Vec3 = [(u[0] + v[0]) / 2, 0.85, (u[2] + v[2]) / 2];
  return p.top ? { pos: [c[0], 14, c[2] + 0.01], look: c, fov: 11 / p.zoom, roll: 0 } : { pos: [c[0], 1.5, c[2] + 13 * p.side], look: c, fov: 11 / p.zoom, roll: 0 };
}, films, { cell: [230, 230], cols, tempo: (film) => film % 1000 });
