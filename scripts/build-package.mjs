// npm run build : turns src/engine into dist, plain JavaScript with types, which is what `npm install` brings.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const begun = Date.now();
const tsc = path.join(path.dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
const made = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json'], { stdio: 'inherit' });
if (made.status) process.exit(made.status ?? 1);
// The sources leave the ending of a file away (`./math`). Browsers and Node need it (`./math.js`, `./carry/index.js`).
let files = 0, lines = 0; const lost = [], old = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const f = path.join(d, e.name); if (e.isDirectory()) return walk(f);
  if (fs.statSync(f).mtimeMs < begun - 2000) old.push(f);
  if (!/\.(js|d\.ts)$/.test(f)) return; files++;
  const full = (to) => {
    if (/\.(js|json)$/.test(to)) return to;
    const at = path.join(path.dirname(f), to.replace(/\.tsx?$/, ''));
    if (fs.existsSync(`${at}.js`)) return `${to.replace(/\.tsx?$/, '')}.js`;
    if (fs.existsSync(path.join(at, 'index.js'))) return `${to.replace(/\/$/, '')}/index.js`;
    lost.push(`${f}: ${to}`); return to;
  };
  const was = fs.readFileSync(f, 'utf8'), t = was.replace(/((?:from|import)\s*\(?\s*['"])(\.{1,2}\/[^'"]*|\.{1,2})(['"])/g, (_, a, to, b) => { const n = full(to); if (n !== to) lines++; return a + n + b; });
  if (t !== was) fs.writeFileSync(f, t);
});
walk('dist');
if (lost.length) { console.error(`These imports lead nowhere:\n${lost.slice(0, 10).join('\n')}`); process.exit(1); }
if (old.length) { console.error(`dist has ${old.length} files that no source makes any more. Move them away before you publish:\n${old.slice(0, 10).join('\n')}`); process.exit(1); }
console.log(`dist: ${files} files, ${lines} imports with their full name`);
