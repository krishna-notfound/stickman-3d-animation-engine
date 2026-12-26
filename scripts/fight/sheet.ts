/** Several fights below each other as plain figures, drawn in Node without a browser: to compare the same moment of different people. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Actor } from '../../src/engine/actor.ts';
import type { Vec3 } from '../../src/engine/math.ts';
import { filmStrip } from './film-strip.ts';

export interface Row { actors: Actor[]; frames: number[]; /** Middle of the picture, metres. */ at?: number; points?: (f: number) => Vec3[] }
export function sheet(file: string, rows: Row[], o: { cell?: [number, number]; wide?: number } = {}): void {
  const cell = o.cell ?? [200, 190];
  const dir = path.join(os.tmpdir(), `sheet-${process.pid}`);
  fs.mkdirSync(dir, { recursive: true });
  const files = rows.map((r, i) => {
    const f = path.join(dir, `${i}.jpg`);
    const mid = (t: number) => r.at ?? r.actors.reduce((s, a) => s + a.rootAt(t)[0], 0) / r.actors.length;
    const far = (o.wide ?? 3.2) * 1.55;
    filmStrip(f, r.actors, (t) => ({ pos: [mid(t), 1.05, far], look: [mid(t), 0.86, 0], fov: 2 * Math.atan(((o.wide ?? 3.2) * cell[1]) / cell[0] / 2 / far) * 180 / Math.PI, roll: 0 }), r.frames, { cell, cols: r.frames.length, points: r.points });
    return f;
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const w = Math.max(...rows.map((r) => r.frames.length)) * cell[0];
  const q = spawnSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', files.length > 1 ? `${files.map((_, i) => `[${i}]pad=${w}:ih:0:0:white[p${i}]`).join(';')};${files.map((_, i) => `[p${i}]`).join('')}vstack=inputs=${files.length}` : 'null', '-q:v', '3', file], { encoding: 'buffer' });
  if (q.status) console.error(String(q.stderr));
  for (const f of files) fs.unlinkSync(f);
  fs.rmdirSync(dir);
}
