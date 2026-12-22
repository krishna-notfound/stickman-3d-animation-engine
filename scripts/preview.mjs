// npm run preview -- Crowd [width] [fps] : renders a composition as a small GIF in docs/previews. Needs FFmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';

const [id, width = '480', fps = '15', colors = '128'] = process.argv.slice(2);
if (!id) {
  console.error('Usage: npm run preview -- Crowd 480 15');
  process.exit(1);
}
const gl = { chromiumOptions: { gl: 'angle' }, logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
const composition = await selectComposition({ serveUrl, id, ...gl });
const dir = path.resolve('out/preview', id);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync('docs/previews', { recursive: true });
const step = Math.max(1, Math.round(composition.fps / Number(fps)));
await renderFrames({ serveUrl, composition, inputProps: {}, outputDir: dir, imageFormat: 'png', everyNthFrame: step, concurrency: 2, muted: true, onStart: () => {}, onFrameUpdate: () => {}, scale: Math.min(1, (Number(width) * 1.5) / composition.width), ...gl });
const files = fs.readdirSync(dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
files.forEach((f, i) => fs.renameSync(path.join(dir, f), path.join(dir, `p${String(i).padStart(4, '0')}.png`)));
const out = `docs/previews/${id}.gif`;
const s = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(composition.fps / step), '-i', path.join(dir, 'p%04d.png'), '-vf', `scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, out], { encoding: 'utf8' });
if (s.status) console.error(s.stderr);
else console.log(`${out}: ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(0);
