// node scripts/wear-look.mjs jobs.json : draws wear sheets. Each job: { out, width, height, frame, props }. `id` chooses the sheet, default WearSheet.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';

const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const gl = { chromiumOptions: { gl: process.env.RENDER_GL ?? 'angle' }, chromeMode: process.env.RENDER_CHROME ?? 'headless-shell', logLevel: 'error', port: 20000 + (process.pid % 20000) };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), onProgress: () => {} });
const browser = await openBrowser('chrome', gl);
for (const j of jobs) {
  const inputProps = j.props ?? {};
  const c = await selectComposition({ serveUrl, id: j.id ?? 'WearSheet', inputProps, puppeteerInstance: browser, ...gl });
  const composition = { ...c, width: j.width ?? c.width, height: j.height ?? c.height };
  fs.mkdirSync(path.dirname(j.out), { recursive: true });
  for (const frame of [].concat(j.frame ?? 0)) {
    const output = Array.isArray(j.frame) ? j.out.replace(/(\.\w+)$/, `_${String(frame).padStart(4, '0')}$1`) : j.out;
    await renderStill({ serveUrl, composition, inputProps, frame, output, imageFormat: output.endsWith('.png') ? 'png' : 'jpeg', puppeteerInstance: browser, onBrowserLog: (l) => { if (l.type === 'error') console.log(l.text); }, ...gl });
    console.log(output);
  }
}
process.exit(0);
