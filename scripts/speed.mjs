// npm run speed : time per frame at 1080x1920 with 1, 10 and 30 characters in each style, and ten who handle clothes, one frame at a time.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderFrames, selectComposition } from '@remotion/renderer';

const gl = { chromiumOptions: { gl: 'angle' }, logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
const browser = await openBrowser('chrome', gl);
const only = process.argv[2];
const list = [1, 10, 30].flatMap((count) => ['2d', '3d'].map((style) => ({ id: `Speed-${count}-${style}`, name: `${String(count).padStart(2)} characters, ${style}` })));
// Twelve animals may not cost more than twelve people.
for (const [what, name] of [['people-12', '12 people walking'], ['herd-1', ' 1 cow'], ['herd-12', '12 cows trotting'], ['held', '10 people handling clothes']]) for (const style of ['2d', '3d']) list.push({ id: `Speed-${what}-${style}`, name: `${name}, ${style}` });
for (const { id, name } of list) {
  if (only && !id.includes(only)) continue;
  const composition = await selectComposition({ serveUrl, id, puppeteerInstance: browser, ...gl });
  const outputDir = path.resolve('out/speed');
  fs.mkdirSync(outputDir, { recursive: true });
  const times = [];
  let last = 0;
  await renderFrames({
    serveUrl, composition, inputProps: {}, outputDir, imageFormat: 'jpeg', frameRange: [0, 29], concurrency: 1, muted: true, puppeteerInstance: browser, onStart: () => {}, ...gl,
    onFrameUpdate: () => { const now = performance.now(); if (last) times.push(now - last); last = now; },
  });
  times.splice(0, 4);
  times.sort((a, b) => a - b);
  console.log(`${name}: ${(times[times.length >> 1] / 1000).toFixed(3)} s per frame`);
  fs.rmSync(outputDir, { recursive: true, force: true });
}
process.exit(0);
