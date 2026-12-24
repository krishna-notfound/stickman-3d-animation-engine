// node scripts/draw.mjs RideCam 60-88:2:7 0.5 '{"gait":"trot"}' : frames 60 to 88, every second one, 7 in a row, in one picture.
// node scripts/draw.mjs Beasts 0,10 0.5 '{"style":"3d"}' tag : pictures of one composition with settings of your own, in out/shots.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';

const [id, frames = '0', scale = '1', props = '{}', tag = ''] = process.argv.slice(2);
if (!id) {
  console.error('Usage: node scripts/draw.mjs Strip 0 1 \'{"gait":"trot","style":"2d"}\' trot');
  process.exit(1);
}
const gl = { chromiumOptions: { gl: process.env.RENDER_GL ?? 'angle' }, chromeMode: process.env.RENDER_CHROME ?? 'headless-shell', logLevel: 'error', port: 20000 + (process.pid % 20000) };
// Always the same folder, so that drawing often does not fill the disk. One drawing at a time.
const outDir = path.resolve(process.env.RENDER_TMP ?? 'out', 'character-sheets');
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), outDir, onProgress: () => {} });
const browser = await openBrowser('chrome', gl);
fs.mkdirSync('out/shots', { recursive: true });
const list = JSON.parse(props);
for (const inputProps of Array.isArray(list) ? list : [list]) {
  const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, ...gl });
  const name = `out/shots/${id}${tag || inputProps.tag ? `-${inputProps.tag ?? tag}` : ''}`;
  const range = /^(\d+)-(\d+)(?::(\d+))?(?::(\d+))?$/.exec(frames);
  const step = Number(range?.[3] ?? 1);
  const all = range ? Array.from({ length: Math.floor((range[2] - range[1]) / step) + 1 }, (_, i) => Number(range[1]) + i * step) : frames.split(',');
  const files = [];
  for (const f of all) {
    const output = range ? `out/shots/cells/${path.basename(name)}_${f}.jpg` : `${name}_${f}.jpg`;
    if (range) fs.mkdirSync('out/shots/cells', { recursive: true });
    files.push(output);
    await renderStill({ serveUrl, composition, inputProps, frame: Number(f), output, imageFormat: 'jpeg', jpegQuality: 88, scale: Number(scale), puppeteerInstance: browser, onBrowserLog: (l) => { if (l.type === 'error') console.log(l.text); }, ...gl });
    if (!range) console.log(output);
  }
  if (range) {
    const cols = Math.min(files.length, Number(range[4] ?? 6));
    const rows = Math.ceil(files.length / cols);
    const cells = files.map((_, i) => `${i % cols ? Array.from({ length: i % cols }, (_, k) => `w${k}`).join('+') : 0}_${Math.floor(i / cols) ? Array.from({ length: Math.floor(i / cols) }, (_, k) => `h${k * cols}`).join('+') : 0}`).join('|');
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', files.length > 1 ? `xstack=inputs=${files.length}:layout=${cells}:fill=black` : 'null', '-q:v', '3', `${name}.jpg`], { encoding: 'utf8' });
    console.log(r.status ? r.stderr : `${name}.jpg : ${cols} x ${rows}, frames ${all.join(' ')}`);
  }
}
process.exit(0);
