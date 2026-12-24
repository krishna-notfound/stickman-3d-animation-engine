// node scripts/fight-look.mjs out.jpg 2d|3d "20,24,28" '{"options":{"beats":["a jab"]},"angle":0.7}' [cols] : chosen frames of a fight in one picture.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';

const [out, styles, list, props = '{}', cols = '6', size = '480'] = process.argv.slice(2);
const frames = list.includes('..') ? (() => { const [a, b, s] = list.split(/\.\.|x/).map(Number); return Array.from({ length: Math.floor((b - a) / (s || 1)) + 1 }, (_, i) => a + i * (s || 1)); })() : list.split(',').map(Number);
const gl = { chromiumOptions: { gl: 'angle' }, logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
const inputProps = JSON.parse(props);
const puppeteerInstance = await openBrowser('chrome', gl);
for (const style of styles.split(',')) {
  const composition = await selectComposition({ serveUrl, id: `${inputProps.count ? 'Mob' : 'Fight'}-${style}`, inputProps, puppeteerInstance, ...gl });
  const dir = path.resolve('out/look', `f${process.pid}-${style}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const [i, frame] of frames.entries()) await renderStill({ serveUrl, composition, frame, inputProps, puppeteerInstance, output: path.join(dir, `p${String(i).padStart(4, '0')}.jpeg`), imageFormat: 'jpeg', scale: Number(size) / 960, ...gl });
  const file = out.replace(/(\.\w+)$/, `-${style}$1`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const font = process.platform === 'win32' ? ":fontfile='C\\:/Windows/Fonts/arialbd.ttf'" : '';
  const text = `drawtext=text='%{n}':x=6:y=6:fontsize=1`;
  void text;
  const s = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, 'p%04d.jpeg'), '-vf', `tile=${Math.min(frames.length, Number(cols))}x${Math.ceil(frames.length / Number(cols))}:padding=3`, '-frames:v', '1', '-q:v', '3', file], { encoding: 'utf8' });
  void font;
  console.log(s.status ? s.stderr : `Picture: ${file} (frames ${frames.join(' ')})`);
}
process.exit(0);
