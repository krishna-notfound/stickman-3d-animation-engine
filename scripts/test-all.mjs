// npm test : runs every scripts/test-*.ts, two at a time. `npm test -- animals` runs only the matching ones.
// A new test file is found by itself; nobody has to enter it in a list.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const only = process.argv[2];
const queue = fs.readdirSync('scripts').filter((f) => /^test-.*\.ts$/.test(f) && (!only || f.includes(only)));
if (!queue.length) { console.error(`No test matches "${only}".`); process.exit(1); }
let failed = 0;
const one = (file) => new Promise((done) => {
  const began = Date.now(); let out = '';
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', `scripts/${file}`]);
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => {
    const passed = (out.match(/^(PASS|ok)\b/gm) ?? []).length;
    const bad = out.split('\n').filter((l) => /^FAIL\b/.test(l));
    // A file that ends well without a single check has not tested anything.
    const wrong = code || bad.length || !passed;
    if (wrong) failed++;
    console.log(`${wrong ? 'FAIL' : 'PASS'}  ${file.padEnd(20)} ${passed} checks, ${((Date.now() - began) / 1000).toFixed(1)} s`);
    if (wrong) console.log((bad.length ? bad : out.trim().split('\n').slice(-12)).map((l) => `      ${l.trim()}`).join('\n'));
    done();
  });
});
await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); }));
console.log(failed ? `\n${failed} test file(s) failed` : '\nAll tests passed');
process.exit(failed ? 1 : 0);
