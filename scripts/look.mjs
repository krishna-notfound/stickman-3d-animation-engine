// npm run look -- Hello [from to] : checks the types and makes one contact sheet of a demo.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderFrames, selectComposition } from '@remotion/renderer';

const [id, from, to] = process.argv.slice(2);
if (!id) {
  console.error('Usage: npm run look -- Hello        whole demo in 20 pictures\n       npm run look -- Hello 40 60  every frame from 40 to 60, larger');
  process.exit(1);
}
const zoom = from !== undefined && to !== undefined;
const stop = (msg) => {
  console.error(msg);
  process.exit(1);
};

const types = new Promise((done) => {
  let out = '';
  const p = spawn(process.execPath, [path.join('node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '--pretty', 'false']);
  p.stdout.on('data', (d) => (out += d));
  p.on('close', (code) => done(code ? out : ''));
});
const [errors, serveUrl] = await Promise.all([
  types,
  bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} }).catch((e) => stop(`Build failed:\n${String(e.message).slice(0, 1500)}`)),
]);
if (errors) stop(`Fix these code errors first:\n${errors.split('\n').slice(0, 15).join('\n')}`);

// A port of its own, so several renders can run on one computer.
const gl = { chromiumOptions: { gl: 'angle' }, logLevel: 'error', port: 20000 + (process.pid % 20000) };
const reason = (e) => String(e.stack ?? e.message ?? e).split('\n').filter((l) => l.trim() && !/node_modules|remotion-studio/.test(l)).slice(0, 14).join('\n');
// What the engine itself finds wrong, such as a shot that meets nothing. Each sentence once.
const said = new Set();
const heard = (l) => { if (/^SCENE CHECK/.test(l.text) && !said.has(l.text)) { said.add(l.text); console.log(l.text); } };
const comp = await selectComposition({ serveUrl, id, ...gl }).catch((e) => stop(reason(e)));

// Small canvas instead of a shrunken large one: far fewer pixels to draw.
const wide = comp.width > comp.height;
const width = (zoom ? 432 : 324) * (wide ? 1.6 : 1);
const composition = { ...comp, width: Math.round(width / 2) * 2, height: Math.round((width * comp.height) / comp.width / 2) * 2 };
const last = comp.durationInFrames - 1;
const a = zoom ? Math.max(0, Number(from)) : 0;
const b = zoom ? Math.min(last, Number(to)) : last;
const step = Math.max(1, Math.ceil((b - a + 1) / (zoom ? 24 : 20)));
const dir = path.resolve('out/look', `${id}_frames`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
await renderFrames({
  serveUrl, composition, inputProps: {}, outputDir: dir, imageFormat: 'jpeg', frameRange: [a, b], everyNthFrame: step,
  concurrency: 2, muted: true, onStart: () => {}, onFrameUpdate: () => {}, onBrowserLog: heard, ...gl,
}).catch((e) => stop(`Drawing failed:\n${reason(e)}`));

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jpeg')).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
files.forEach((f, i) => fs.renameSync(path.join(dir, f), path.join(dir, `p${String(i).padStart(4, '0')}.jpeg`)));
const cols = Math.min(files.length, wide ? 5 : zoom ? 8 : 10);
const sheet = `out/look/${id}${zoom ? `_${a}-${b}` : ''}.jpg`;
const font = process.platform === 'win32' ? ":fontfile='C\\:/Windows/Fonts/arialbd.ttf'" : '';
const filter = `scale=${wide ? 380 : zoom ? 230 : 190}:-2,drawtext=text='%{eif\\:n*${step}+${a}\\:d}':x=6:y=6:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.6${font},tile=${cols}x${Math.ceil(files.length / cols)}:padding=3`;
const s = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, 'p%04d.jpeg'), '-vf', filter, '-frames:v', '1', sheet], { encoding: 'utf8' });
if (s.error || s.status) console.error(`No contact sheet, because FFmpeg failed. The pictures are in ${dir}`);
else fs.rmSync(dir, { recursive: true, force: true });
console.log(`Picture: ${sheet} (one every ${step} frame${step > 1 ? 's' : ''})`);
process.exit(0);
