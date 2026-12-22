// npm run shot -- Cast 20,45 [scale] [style] : full-size pictures of chosen frames, in out/shots.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';

const [ids, frames = '0', scale = '1', tag = ''] = process.argv.slice(2);
if (!ids) {
  console.error('Usage: npm run shot -- Cast 20,45 0.5     frames 20 and 45 of Cast at half size, saved in out/shots');
  process.exit(1);
}
// A port of its own, so several renders can run on one computer.
const gl = { chromiumOptions: { gl: 'angle' }, logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
const browser = await openBrowser('chrome', gl);
fs.mkdirSync('out/shots', { recursive: true });
for (const id of ids.split(',')) {
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance: browser, ...gl });
  for (const f of frames.split(',')) {
    const output = `out/shots/${id}${tag}_${f}.png`;
    await renderStill({ serveUrl, composition, frame: Number(f), output, scale: Number(scale), puppeteerInstance: browser, onBrowserLog: (l) => { if (l.type === 'error' || /STAT/.test(l.text)) console.log(l.text); }, ...gl });
    console.log(output);
  }
}
process.exit(0);
