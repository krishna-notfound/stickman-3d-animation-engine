// npm run wear -- boots "leather jacket" : things worn together, in thirteen poses, one picture for each style in out/wear.
// Add hand, foot or head to come close, and a number for the turn in radians: npm run wear -- boots foot 2.4
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: npm run wear -- boots            in every pose\n       npm run wear -- boots foot 2.4   close to the foot, from behind');
  process.exit(1);
}
const near = args.find((a) => ['hand', 'foot', 'head'].includes(a));
const yaw = Number(args.find((a) => /^-?[\d.]+$/.test(a)) ?? 0.7);
const names = args.filter((a) => a !== near && !/^-?[\d.]+$/.test(a));
const rows = [[{ style: 'tshirt' }, { style: 'trousers' }, ...names.map((style) => ({ style }))]];
const jobs = ['2d', '3d'].map((style) => ({ out: `out/wear/${names.join('-').replace(/\W+/g, '_')}-${style}.jpg`, width: 2100, height: near ? 600 : 900, props: { style, cols: 7, yaw, near, span: near ? 0.62 : 2.2, look: 0.8, rows } }));
fs.mkdirSync('out/wear', { recursive: true });
fs.writeFileSync('out/wear/jobs.json', JSON.stringify(jobs));
process.exit(spawnSync(process.execPath, ['scripts/wear-look.mjs', 'out/wear/jobs.json'], { stdio: 'inherit' }).status ?? 1);
