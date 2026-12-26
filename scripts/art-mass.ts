/** node scripts/art-mass.ts out.png [--level master] [--foes 6] [--seconds 16] [--from 0 --to 400 --n 24] : the scene of the mass hero as plain figures, and what happens when. */
import { panels } from './art-strip.ts';
import { actor } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import { massFight } from '../src/engine/fight/arts/masshero.ts';

const [file, ...rest] = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : rest[i + 1]; };
const N = Number(opt('foes', '6'));
const hero = actor({ at: [Number(opt('x', '0')), 0.3], facing: 0.6, look: character({ sunglasses: true } as never), seed: 1 });
const foes = Array.from({ length: N }, (_, i) => actor({ at: [(i % 2 ? 1 : -1) * (3.2 + 0.5 * i), -0.4 * i], facing: i % 2 ? -1.5 : 1.5, look: character({ build: ['normal', 'tall', 'round', 'thin', 'short', 'boss'][i % 6] } as never), seed: i + 2 }));
const m = massFight(hero, foes, { from: 0, at: [0, 0], seconds: Number(opt('seconds', '16')), hero: `${opt('level', 'master')} mass hero`, seed: Number(opt('seed', '1')) });
console.log(m.beats.map((b) => `${b.frame}-${b.end} ${b.text}${b.hit ? ` (${b.hit})` : ''}`).join('\n'), '\nend', m.end);
const [from, to, n] = [Number(opt('from', '0')), Number(opt('to', String(m.end))), Number(opt('n', '24'))];
panels(file, Array.from({ length: n }, (_, i) => Math.round(from + ((to - from) * i) / (n - 1))).map((t) => ({ actors: [hero, ...foes], frame: t, at: [0, 0] })), { cols: Number(opt('cols', '4')), scale: Number(opt('scale', '62')), cell: [430, 200], up: Number(opt('up', '8')) });
