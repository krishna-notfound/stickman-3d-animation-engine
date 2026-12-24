// npm run setup : installs everything this project needs, on a new computer, in one go. Safe to run again: what is there is left alone.
//   npm run setup -- --plan        only says what is there, what is missing and how it would be installed
//   npm run setup -- --no-system   leaves programs of the computer (FFmpeg, Python) alone and only names the commands
// No Node on this computer yet? Windows: setup.cmd     Mac, Linux: bash setup.sh
// This file uses nothing but Node itself, because at this moment nothing else is installed.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WIN = process.platform === 'win32';
/** How each system installs a program. */
export const SYSTEM = {
  win32: { with: 'winget', ffmpeg: ['winget', ['install', '--id', 'Gyan.FFmpeg', '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements']], python: ['winget', ['install', '--id', 'Python.Python.3.13', '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements']] },
  darwin: { with: 'brew', ffmpeg: ['brew', ['install', 'ffmpeg']], python: ['brew', ['install', 'python']] },
  linux: { with: 'apt-get', ffmpeg: ['sudo', ['-n', 'apt-get', 'install', '-y', 'ffmpeg']], python: ['sudo', ['-n', 'apt-get', 'install', '-y', 'python3', 'python3-pip']] },
};
export const NODE = [22, 18];
export const nodeOk = (v) => { const [a, b] = v.replace(/^v/, '').split('.').map(Number); return a > NODE[0] || (a === NODE[0] && b >= NODE[1]); };
const missingOnPurpose = (process.env.SETUP_PRETEND_MISSING ?? '').split(',');
const run = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', ...o });
const works = (cmd, args) => run(cmd, args).status === 0;

/** A program that was installed a moment ago is not on the path of this window yet. */
function freshPath() {
  if (!WIN) return;
  const r = run('powershell', ['-NoProfile', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"]);
  if (r.status === 0 && r.stdout.trim()) process.env.PATH = `${r.stdout.trim()};${process.env.PATH}`;
}
export const pythonOf = () => (missingOnPurpose.includes('python') ? null : (WIN ? ['python', 'py'] : ['python3', 'python']).find((c) => works(c, ['--version'])) ?? null);
const has = {
  ffmpeg: () => !missingOnPurpose.includes('ffmpeg') && works('ffmpeg', ['-version']) && works('ffprobe', ['-version']),
  python: () => Boolean(pythonOf()),
  sound: () => { const p = pythonOf(); return Boolean(p) && works(p, ['-c', 'import numpy, scipy']); },
  packages: (list) => !missingOnPurpose.includes('packages') && list.every((p) => fs.existsSync(path.join('node_modules', p, 'package.json'))),
  browser: () => { const d = path.join('node_modules', '.remotion', process.platform === 'linux' && fs.existsSync('scripts/doctor.mjs') ? 'chrome-for-testing' : 'chrome-headless-shell'); return !missingOnPurpose.includes('browser') && fs.existsSync(d) && fs.readdirSync(d).length > 0; },
};

/** What this project needs, in the order in which it is installed. */
export function needs() {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const list = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  const system = SYSTEM[process.platform] ?? SYSTEM.linux;
  const say = ([c, a]) => [c, ...a.filter((x) => x !== '-n')].join(' ');
  const withSound = fs.existsSync('scripts/mix.py');
  return [
    { name: `Node ${NODE.join('.')} or newer`, why: 'runs everything', there: nodeOk(process.version), how: WIN ? 'setup.cmd' : 'bash setup.sh' },
    { name: 'FFmpeg', why: 'joins pictures and sound into films', there: has.ffmpeg(), how: say(system.ffmpeg), system: 'ffmpeg' },
    ...(withSound ? [{ name: 'Python 3', why: 'mixes the sound', there: has.python(), how: say(system.python), system: 'python' }, { name: 'numpy and scipy', why: 'the mathematics of the sound', there: has.sound(), how: 'python -m pip install --user numpy scipy', pip: true }] : []),
    { name: `npm packages: ${list.filter((p) => !p.startsWith('@types/')).join(', ')}`, why: 'drawing, 3D and the types', there: has.packages(list), how: 'npm ci', packages: true },
    { name: 'a small browser for drawing, about 100 MB', why: 'draws every picture, unseen', there: has.browser(), how: 'npx remotion browser ensure', browser: true },
  ];
}
const show = (list) => list.forEach((n) => console.log(`  ${n.there ? 'ok      ' : 'MISSING '} ${n.name}${n.there ? '' : `\n           for: ${n.why}. Installed with: ${n.how}`}`));

export function main(args = process.argv.slice(2)) {
  const began = Date.now();
  if (!fs.existsSync('package.json')) { console.error('Run this in the folder of the project, where package.json lies.'); return 1; }
  let list = needs();
  console.log('What this project needs:\n'); show(list);
  if (args.includes('--plan')) return list.every((n) => n.there) ? 0 : 1;
  if (!list[0].there) { console.error(`\nNode ${process.version} is too old. ${WIN ? 'Run setup.cmd' : 'Run bash setup.sh'}, it brings a newer one.`); return 1; }
  const step = (text, cmd, a, o) => { console.log(`\n> ${text}`); return run(cmd, a, { stdio: 'inherit', ...o }).status === 0; };
  const system = SYSTEM[process.platform] ?? SYSTEM.linux;
  for (const n of list.filter((x) => x.system && !x.there)) {
    if (args.includes('--no-system')) continue;
    if (!step(`${n.name}, a program for the whole computer: ${n.how}`, ...system[n.system])) console.log(`  This did not work by itself. Do it by hand: ${n.how}`);
    freshPath();
  }
  if (list.some((n) => n.pip && !n.there)) {
    const p = pythonOf();
    if (p) step('numpy and scipy', p, ['-m', 'pip', 'install', '-q', '--user', 'numpy', 'scipy']) || step('numpy and scipy, once more for a system that guards its Python', p, ['-m', 'pip', 'install', '-q', '--user', '--break-system-packages', 'numpy', 'scipy']);
  }
  if (list.some((n) => n.packages && !n.there)) {
    // A linked folder belongs to another copy of the project; installing here would empty it.
    if (fs.existsSync('node_modules') && fs.lstatSync('node_modules').isSymbolicLink()) console.log('\n  node_modules is a link to another folder, so nothing was installed. Run npm ci there.');
    else step('npm packages, one to three minutes', 'npm', [fs.existsSync('package-lock.json') ? 'ci' : 'install', '--no-audit', '--no-fund'], { shell: WIN });
  }
  list = needs();
  if (list.some((n) => n.browser && !n.there) && list.some((n) => n.packages && n.there)) step('the browser for drawing', 'npx', ['remotion', 'browser', 'ensure', ...(process.platform === 'linux' && fs.existsSync('scripts/doctor.mjs') ? ['--chrome-mode=chrome-for-testing'] : [])], { shell: WIN });
  list = needs();
  console.log('\nAfter the setup:\n'); show(list);
  const missing = list.filter((n) => !n.there);
  if (missing.length) { console.log(`\nNOT READY: ${missing.length} missing. Do what stands beside it, then run npm run setup again.${missing.some((n) => n.system) ? ' A new terminal may be needed after installing a program.' : ''}`); return 1; }
  // Everything is there. Does it work? One real picture.
  const doctor = fs.existsSync('scripts/doctor.mjs');
  const drawn = doctor ? step('A test: the whole chain with one picture', process.execPath, ['scripts/doctor.mjs']) : step('A test: one example drawn', process.execPath, ['scripts/look.mjs', 'Hello']);
  const s = Math.round((Date.now() - began) / 1000);
  console.log(drawn ? `\nREADY after ${s} s. ${fs.existsSync('AGENTS.md') ? 'An AI goes on with AGENTS.md. ' : ''}` : '\nEverything is installed, but the test picture failed. The message above says why.');
  return drawn ? 0 : 1;
}
if (process.argv[1] && import.meta.filename === fs.realpathSync(path.resolve(process.argv[1]))) process.exit(main());
