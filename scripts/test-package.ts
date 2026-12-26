// What `npm install` brings: it is built, a stranger can load it, everything the README names is in it, and nothing private is.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let failed = 0;
const check = (name: string, ok: boolean, more: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || more === '' ? '' : `: ${more}`}`); };
const built = spawnSync(process.execPath, ['scripts/build-package.mjs'], { encoding: 'utf8' });
check('the package can be built', built.status === 0, (built.stdout + built.stderr).slice(-400));
const j = JSON.parse(fs.readFileSync('package.json', 'utf8'));
check('its entry and its types exist', [j.main, j.types, j.exports['.'].types, j.exports['.'].default].every((f: string) => fs.existsSync(f)));
check('only what is built is sent', j.files.length === 1 && j.files[0] === 'dist' && !j.private);
const S = await import(pathToFileURL(path.resolve(j.main)).href) as Record<string, unknown>;
const readme = fs.readFileSync('README.md', 'utf8');
const named = [...readme.matchAll(/import \{([^}]+)\} from 'stickman-3d-animation-engine'/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('type ')));
check(`all ${named.length} things the README imports are in it`, named.length > 0 && named.every((n) => n in S), named.filter((n) => !(n in S)).join(', '));
const used = ['actor', 'role', 'character', 'Figure', 'fight', 'held', 'horse', 'defineWearable', 'FACE', 'ROLES'];
check('the main tools are in it', used.every((n) => n in S), used.filter((n) => !(n in S)).join(', '));
const a = (S.role as (n: string, o: object) => { walkTo(p: number[], t: number): number; pose(t: number): Record<string, unknown> })('hero', { at: [0, 0] }); a.walkTo([3, 0], 0);
const at = (t: number) => JSON.stringify(a.pose(t));
check('somebody walks', at(5) !== at(30));
const texts: string[] = []; const walk = (d: string): void => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|ts)$/.test(p)) texts.push(p); }); walk('dist');
const secret = texts.filter((f) => /[A-Z]:[\\/](Users|caches)|@gmail\.com|AIza[\w-]{20}/.test(fs.readFileSync(f, 'utf8')));
check(`nothing private in ${texts.length} files`, !secret.length, secret.slice(0, 3).join(', '));
const outside = new Set(texts.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^.'"][^'"]*)['"]/g)].map((m) => m[1].split('/').slice(0, m[1].startsWith('@') ? 2 : 1).join('/'))));
const known = new Set([...Object.keys(j.peerDependencies ?? {}), ...Object.keys(j.dependencies ?? {})]);
check('it asks for no library that it does not name', [...outside].every((o) => known.has(o)), [...outside].filter((o) => !known.has(o)).join(', '));
process.exit(failed ? 1 : 0);
