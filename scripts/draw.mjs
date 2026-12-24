// node scripts/draw.mjs Beasts 0,10 0.5 '{"style":"3d"}' tag : pictures of one composition with settings of your own, in out/shots.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';

const [id, frames = '0', scale = '1', props = '{}', tag = ''] = process.argv.slice(2);
if (!id) {
  console.error('Usage: node scripts/draw.mjs Strip 0 1 \'{"gait":"trot","style":"2d"}\' trot');
  process.exit(1);
}
const gl = { chromiumOptions: { gl: process.env.RENDER_GL ?? 'angle' }, chromeMode: process.env.RENDER_CHROME ?? 'headless-shell', logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
const browser = await openBrowser('chrome', gl);
fs.mkdirSync('out/shots', { recursive: true });
const list = JSON.parse(props);
for (const inputProps of Array.isArray(list) ? list : [list]) {
  const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, ...gl });
  for (const f of frames.split(',')) {
    const output = `out/shots/${id}${tag || inputProps.tag ? `-${inputProps.tag ?? tag}` : ''}_${f}.jpg`;
    await renderStill({ serveUrl, composition, inputProps, frame: Number(f), output, imageFormat: 'jpeg', jpegQuality: 88, scale: Number(scale), puppeteerInstance: browser, onBrowserLog: (l) => { if (l.type === 'error') console.log(l.text); }, ...gl });
    console.log(output);
  }
}
process.exit(0);
