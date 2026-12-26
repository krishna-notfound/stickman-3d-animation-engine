/**
 * node scripts/fight/asia-moves.ts "crane kick > fly" "tiger claw" [--at -14,-8,-4,-2,0,2,5,10,18,28] [--file x.jpg] [--level master] [--swap] [--who monk,thief]
 * Moves of the Asian arts frame by frame, large enough to judge, with the measured numbers.
 */
import { actor, FACE } from '../../src/engine/actor.ts';
import { measure } from '../../src/engine/fight/check.ts';
import { findMove } from '../../src/engine/fight/moves.ts';
import { answerFor, fight } from '../../src/engine/fight/script.ts';
import { role } from '../../src/engine/presets/roles.ts';
import { sheet, type Row } from './sheet.ts';

const args = process.argv.slice(2);
const opt = (n: string, d: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const at = opt('at', '-14,-9,-5,-2,0,2,5,10,18,28').split(',').map(Number);
const file = opt('file', 'D:/caches/tmp/asia-moves.jpg');
const level = opt('level', '');
const who = opt('who', '');
const cell = opt('cell', '240,190').split(',').map(Number) as [number, number];
const wide = Number(opt('wide', '2.7'));
const stance = opt('stance', '');
const mid = opt('mid', '0.3');
const seed = args.includes('--swap') ? (args.splice(args.indexOf('--swap'), 1), true) : false;
const cm = (x: number) => (x * 100).toFixed(1).padStart(6);
console.log('move                              reach through             crowd        slide        jump              sunk');
const rows: Row[] = args.map((text) => {
  const [mv, an] = text.split('>').map((s) => s.trim());
  const m = findMove(mv); if (!m) throw new Error(`no move ${mv}`);
  const ans = an || answerFor(m, m.power);
  const make = (i: 0 | 1) => { const o = { at: [i ? 0.85 : -0.85, 0] as [number, number], facing: i ? FACE.left : FACE.right, seed: 1 + i * 3 }; const w = who.split(','); return who ? role(w[i] as 'monk', o) : actor(o); };
  const [a, b] = [make(0), make(1)];
  const st = stance || m.styles[0];
  const n = seed ? ['b', 'a'] : ['a', 'b'];
  const f = fight(a, b, { from: 0, stances: seed ? ['street', st] : [st, 'street'], ...(level ? { fighters: [{ level }, 'trained'] } : {}), beats: [`${n[0]} ${m.name} > ${n[1]} ${ans}`, 'a waits'] } as never);
  const beat = f.beats[0]; const hit = beat.hit!;
  const c = measure(f.a, f.b, f.hits, 8, f.end);
  console.log(`${`${m.name} > ${ans}`.padEnd(32)}${cm(c.reach.worst)} ${cm(c.through.worst)}@${String(c.through.frame - hit).padEnd(4)}${c.through.what.padEnd(7)}${cm(c.crowd.worst)}@${String(c.crowd.frame - hit).padEnd(4)}${cm(c.slide.worst)}@${String(c.slide.frame - hit).padEnd(4)}${cm(c.jump.worst)}@${String(c.jump.frame - hit).padEnd(4)}${c.jump.what.padEnd(8)}${cm(c.sunk.worst)}  frames ${beat.frame - hit}..${beat.end - hit}`);
  return { at: Number(mid), actors: [a, b], frames: at.map((k) => hit + k), points: (t: number) => f.hits.filter((h) => h.frame === t).map((h) => h.at) };
});
sheet(file, rows, { cell, wide });
