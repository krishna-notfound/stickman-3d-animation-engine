/** npm run setup: names what is missing and how each system gets it, and installs nothing when it is only asked. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
let failed = 0;
const check = (name: string, ok: boolean, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };
const { SYSTEM, nodeOk } = await import('./setup.mjs' as string);
const plan = (missing: string) => spawnSync(process.execPath, ['scripts/setup.mjs', '--plan'], { encoding: 'utf8', env: { ...process.env, SETUP_PRETEND_MISSING: missing } });
const few = plan('ffmpeg,packages,browser');
check('missing things are named, with their purpose and their command', few.status === 1 && /MISSING {2}FFmpeg/.test(few.stdout) && /joins pictures/.test(few.stdout) && /MISSING {2}npm packages: .*remotion/.test(few.stdout) && /MISSING {2}a small browser/.test(few.stdout), few.stdout.slice(0, 400));
check('a plan installs nothing', !/^> /m.test(few.stdout));
check('every system knows a way', ['win32', 'darwin', 'linux'].every((s) => SYSTEM[s].ffmpeg[1].join(' ').toLowerCase().includes('ffmpeg') && SYSTEM[s].python[1].join(' ').toLowerCase().includes('python')));
check('winget asks no questions', SYSTEM.win32.ffmpeg[1].includes('--accept-package-agreements') && SYSTEM.win32.python[1].includes('--accept-source-agreements'));
check('old Node versions are refused', !nodeOk('v20.11.0') && !nodeOk('v22.17.9') && nodeOk('v22.18.0') && nodeOk('v24.1.0'));
const imports = [...fs.readFileSync('scripts/setup.mjs', 'utf8').matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
check('it runs before anything is installed: only parts of Node itself', imports.length > 0 && imports.every((i) => i.startsWith('node:')), imports.join(', '));
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
check('one command, also for a computer without Node', pkg.scripts.setup === 'node scripts/setup.mjs' && fs.existsSync('setup.cmd') && fs.existsSync('setup.sh') && fs.readFileSync('AGENTS.md', 'utf8').includes('npm run setup'));
process.exit(failed ? 1 : 0);
