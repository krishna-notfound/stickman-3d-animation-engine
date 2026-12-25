// npm run shot -- Hello 20,45 [scale] : full-size pictures of chosen frames, in out/shots.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';

const [ids, frames = '20', scale = '1', tag = ''] = process.argv.slice(2);
if (!ids) {
  console.error('Usage: npm run shot -- Hello 20,45 0.5     frames 20 and 45 of Hello at half size, saved in out/shots');
  process.exit(1);
}
// A port of its own, so several renders can run on one computer.
const gl = { chromiumOptions: { gl: process.env.RENDER_GL ?? 'angle' }, chromeMode: process.env.RENDER_CHROME ?? 'headless-shell', logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
// Errors, and what the engine itself finds wrong. Each sentence once.
const said = new Set();
const heard = (l) => { if ((l.type === 'error' || /^SCENE CHECK/.test(l.text)) && !said.has(l.text)) { said.add(l.text); console.log(l.text); } };
const browser = await openBrowser('chrome', gl);
fs.mkdirSync('out/shots', { recursive: true });
for (const id of ids.split(',')) {
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance: browser, ...gl });
  for (const f of frames.split(',')) {
    const output = `out/shots/${id}${tag}_${f}.png`;
    await renderStill({ serveUrl, composition, frame: Number(f), output, scale: Number(scale), puppeteerInstance: browser, onBrowserLog: heard, ...gl });
    console.log(output);
  }
}
process.exit(0);
